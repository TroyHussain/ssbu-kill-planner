// Lucario's aura as live smoke: a small fluid simulation on the GPU (WebGL2), drawn over the page.
//
// Each frame the smoke's velocity field is carried along by itself, spun up (vorticity), pushed by heat and gusts,
// and made incompressible; the smoke is then carried through it. That is what makes it curl and tear into wisps
// rather than loop. The dye holds r = density, g = heat (fades faster, so smoke cools from white-cyan through blue
// to violet as it ages) and b = how violet it was born.
//
//   const aura = AuraSmoke(canvas, { source: () => rect });
//   aura.level(0..3, burst)     aura.enabled(bool)
// source: where wisps leave the page's active button. The canvas belongs behind the page's text.
function AuraSmoke(canvas, opts) {
	'use strict';
	const none = { ok: false, level() { }, enabled() { }, step() { } };
	const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: !!opts.hold, powerPreference: 'high-performance' });
	if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return none;
	const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');

	// ---------- Shaders ----------
	const VERT = `#version 300 es
	in vec2 p; out vec2 uv; void main(){ uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
	const HEAD = `#version 300 es
	precision highp float; precision highp sampler2D; in vec2 uv; out vec4 o; uniform vec2 texel; uniform float aspect, dt, time;`;
	const NOISE = `
	float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
	float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
		return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }`;
	const SRC = {
		advectV: `uniform sampler2D vel; uniform float drag;
			void main(){ vec2 v = texture(vel, uv).xy; o = vec4(texture(vel, uv - dt * v / vec2(aspect, 1.)).xy * drag, 0., 1.); }`,
		// Catmull-Rom sampling keeps thin filaments that plain bilinear would blur away within a second
		advectD: `uniform sampler2D vel, dye; uniform vec2 dtexel; uniform vec3 fade;
			vec4 cubic(vec2 c){ vec2 s = c / dtexel, t = floor(s - .5) + .5, f = s - t;
				vec2 w0 = f*(-.5+f*(1.-.5*f)), w1 = 1.+f*f*(-2.5+1.5*f), w2 = f*(.5+f*(2.-1.5*f)), w3 = f*f*(-.5+.5*f), w12 = w1+w2;
				vec2 a = (t-1.)*dtexel, b = (t+w2/w12)*dtexel, d = (t+2.)*dtexel;
				vec4 r = texture(dye, vec2(b.x,a.y))*w12.x*w0.y + texture(dye, vec2(a.x,b.y))*w0.x*w12.y + texture(dye, b)*w12.x*w12.y
					+ texture(dye, vec2(d.x,b.y))*w3.x*w12.y + texture(dye, vec2(b.x,d.y))*w12.x*w3.y;
				return r / (w12.x*w0.y + w0.x*w12.y + w12.x*w12.y + w3.x*w12.y + w12.x*w3.y); }
			void main(){ vec2 h = texel * .5;   // averaging neighbouring cells hides the solver's grid, which showed as ripples
				vec2 v = .25 * (texture(vel, uv+h).xy + texture(vel, uv-h).xy + texture(vel, uv+vec2(h.x,-h.y)).xy + texture(vel, uv+vec2(-h.x,h.y)).xy);
				vec2 c = uv - dt * v / vec2(aspect, 1.);
				vec2 in2 = step(vec2(0.), c) * step(c, vec2(1.));   // nothing flows in from off screen
				vec3 d = max(cubic(c).rgb, 0.) * fade * in2.x * in2.y; d.r = max(d.r - .012 * dt, 0.); o = vec4(d, 1.); }`,
		curl: `uniform sampler2D vel;
			void main(){ float l = texture(vel, uv-vec2(texel.x,0)).y, r = texture(vel, uv+vec2(texel.x,0)).y, b = texture(vel, uv-vec2(0,texel.y)).x, t = texture(vel, uv+vec2(0,texel.y)).x;
				o = vec4(.5*(r-l-t+b), 0., 0., 1.); }`,
		// Vorticity confinement + heat rising + drifting gusts
		force: NOISE + `uniform sampler2D vel, crl, dye; uniform float spin, lift, gust;
			void main(){ vec2 v = texture(vel, uv).xy;
				float l = abs(texture(crl, uv-vec2(texel.x,0)).x), r = abs(texture(crl, uv+vec2(texel.x,0)).x), b = abs(texture(crl, uv-vec2(0,texel.y)).x), t = abs(texture(crl, uv+vec2(0,texel.y)).x), c = texture(crl, uv).x;
				vec2 n = vec2(t-b, l-r); n /= length(n) + 1e-4; v += clamp(n * c * spin * dt, -.4, .4);
				vec3 d = texture(dye, uv).rgb; float s = min(d.r, 1.5); v.y += (lift * (.35*s + min(d.g, 1.5))) * dt;
				vec2 q = uv * vec2(aspect, 1.);
				float e = .02; vec2 k = q*3.2 + vec2(time*.17, -time*.45), m = q*8. + vec2(-time*.5, -time*1.1);
				vec2 g = vec2(noise(k+vec2(0,e))-noise(k-vec2(0,e)), noise(k-vec2(e,0))-noise(k+vec2(e,0))) / (2.*e);
				g += .55*vec2(noise(m+vec2(0,e))-noise(m-vec2(0,e)), noise(m-vec2(e,0))-noise(m+vec2(e,0))) / (2.*e);
				v += g * gust * (.25 + min(s, 1.)) * dt;
				vec2 w = smoothstep(vec2(0.), vec2(.02), uv) * smoothstep(vec2(0.), vec2(.02), 1.-uv);
				o = vec4(v * mix(.9, 1., w.x*w.y), 0., 1.); }`,
		diverge: `uniform sampler2D vel;
			void main(){ float l = texture(vel, uv-vec2(texel.x,0)).x, r = texture(vel, uv+vec2(texel.x,0)).x, b = texture(vel, uv-vec2(0,texel.y)).y, t = texture(vel, uv+vec2(0,texel.y)).y;
				o = vec4(.5*(r-l+t-b), 0., 0., 1.); }`,
		pressure: `uniform sampler2D prs, dvg;
			void main(){ float s = texture(prs, uv-vec2(texel.x,0)).x + texture(prs, uv+vec2(texel.x,0)).x + texture(prs, uv-vec2(0,texel.y)).x + texture(prs, uv+vec2(0,texel.y)).x;
				o = vec4((s - texture(dvg, uv).x) * .25, 0., 0., 1.); }`,
		project: `uniform sampler2D prs, vel;
			void main(){ float l = texture(prs, uv-vec2(texel.x,0)).x, r = texture(prs, uv+vec2(texel.x,0)).x, b = texture(prs, uv-vec2(0,texel.y)).x, t = texture(prs, uv+vec2(0,texel.y)).x;
				o = vec4(texture(vel, uv).xy - .5*vec2(r-l, t-b), 0., 1.); }`,
		// Emitters are short strokes (a -> b), so fast ones leave a ribbon and not a string of dots
		splatV: `uniform sampler2D src; uniform int n; uniform vec4 seg[16]; uniform vec4 psh[16];
			void main(){ vec2 q = uv*vec2(aspect,1.), v = texture(src, uv).xy;
				for(int i=0;i<n;i++){ vec2 a = seg[i].xy, d = seg[i].zw-a; float h = clamp(dot(q-a,d)/(dot(d,d)+1e-7),0.,1.); vec2 e = q-a-d*h;
					v = mix(v, psh[i].xy, min(1., psh[i].w * exp(-dot(e,e)/(psh[i].z*psh[i].z)))); }
				o = vec4(v, 0., 1.); }`,
		splatD: NOISE + `uniform sampler2D src; uniform int n; uniform vec4 seg[16]; uniform vec4 ink[16];
			void main(){ vec2 q = uv*vec2(aspect,1.); vec3 c = texture(src, uv).rgb;
				float f = noise(q*vec2(52.,34.)+vec2(time*1.7,-time*1.1)) * .65 + noise(q*115.+vec2(-time*2.3,time*1.9)) * .35; f = pow(smoothstep(.3, .85, f), 1.6);
				// Fade ink in from the screen edge: a hard edge there gets carried inward one step per frame, as ripples
				vec2 rim = smoothstep(vec2(0.), vec2(.03/aspect, .045), uv) * smoothstep(vec2(0.), vec2(.03/aspect, .045), 1.-uv); float fadeIn = rim.x * rim.y;
				for(int i=0;i<n;i++){ vec2 a = seg[i].xy, d = seg[i].zw-a; float len = length(d), raw = dot(q-a,d)/(len*len+1e-7), h = clamp(raw,0.,1.); vec2 e = q-a-d*h;
					// Long strokes get square ends, so one frame's stroke doesn't double up on the next and leave beads
					float ends = mix(1., step(0., raw) * step(raw, 1.), step(ink[i].x * .8, len));
					float w = fadeIn * ends * exp(-dot(e,e)/(ink[i].x*ink[i].x)) * ink[i].y * mix(.03, 1.5, f); c += vec3(w, w*ink[i].z, w*ink[i].w); }
				o = vec4(min(c, vec3(3.)), 1.); }`,
		// A soft halo plus the filaments themselves, coloured by how hot the smoke still is
		show: NOISE + `uniform sampler2D dye; uniform vec2 dtexel; uniform float gain;
			vec3 at(float x, float y, float k){ return texture(dye, uv + vec2(x,y)*dtexel*k).rgb; }
			void main(){ vec3 d = at(0.,0.,1.);
				vec3 l = at(-1.,0.,2.), r = at(1.,0.,2.), b = at(0.,-1.,2.), t = at(0.,1.,2.), near = (l+r+b+t)*.25;
				vec3 far = (at(-.7,-.7,9.)+at(.7,-.7,9.)+at(-.7,.7,9.)+at(.7,.7,9.)+at(-1.,0.,16.)+at(1.,0.,16.)+at(0.,-1.,16.)+at(0.,1.,16.))*.125;
				vec3 m = d*.45 + near*.35 + far*.2;
				float body = max(m.r + (d.r - near.r)*.35, 0.), heat = clamp(m.g/(m.r+.015), 0., 1.), vio = clamp(m.b/(m.r+.015), 0., 1.);
				vec3 cold = mix(vec3(.17,.16,.80), vec3(.50,.15,.82), vio), mid = mix(vec3(.07,.40,1.), vec3(.47,.30,1.), vio*.8), hot = mix(vec3(.33,.80,1.), vec3(.72,.66,1.), vio*.7);
				vec3 c = mix(cold, mid, smoothstep(.05, .42, heat)); c = mix(c, hot, smoothstep(.4, .92, heat));
				float a = 1. - exp(-pow(body, 1.25) * 2.1);
				c = mix(c, vec3(.80,.95,1.), smoothstep(.6, 1., a) * smoothstep(.5, .95, heat) * .8);
				vec3 nrm = normalize(vec3((l.r-r.r)*.9, (b.r-t.r)*.9, 1.)); c *= .8 + .3 * max(dot(nrm, normalize(vec3(-.35,.75,.55))), 0.);
				c = clamp(c * a * gain + (hash(gl_FragCoord.xy + fract(time)) - .5) / 255. * step(.002, a), 0., .92);
				o = vec4(c, max(c.r, max(c.g, c.b))); }`
	};
	const compile = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
	let prog, tri;
	function build() {
		prog = {};
		const vs = compile(gl.VERTEX_SHADER, VERT);
		for (const name in SRC) {
			const p = gl.createProgram();
			gl.attachShader(p, vs); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, HEAD + SRC[name]));
			gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
			const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
			for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[nm] = gl.getUniformLocation(p, nm); }
			prog[name] = { p, u };
		}
		tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tri);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
		gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
	}

	// ---------- Textures ----------
	function target(w, h, internal, format) {
		const tex = gl.createTexture(), fb = gl.createFramebuffer();
		gl.bindTexture(gl.TEXTURE_2D, tex);
		for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
		gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, gl.HALF_FLOAT, null);
		gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
		gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
		gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
		return { tex, fb, w, h };
	}
	const pair = (...a) => { let x = target(...a), y = target(...a); return { get read() { return x; }, get write() { return y; }, swap() { [x, y] = [y, x]; }, all: () => [x, y] }; };
	const free = t => (t.all ? t.all() : [t]).forEach(k => { gl.deleteTexture(k.tex); gl.deleteFramebuffer(k.fb); });
	let tx = null, W = 0, H = 0, asp = 1, quality = 1;
	function resize() {
		const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
		if (!w || !h) return;
		const sameShape = tx && Math.abs(w - W) < 2 && Math.abs(h - H) < 120;   // phone toolbars sliding in and out
		W = w; H = h; asp = w / h;
		if (sameShape) return;
		allocate();
	}
	function allocate() {
		if (tx) Object.values(tx).forEach(free);
		const dims = short => asp > 1 ? [Math.round(short * asp), short] : [short, Math.round(short / asp)];
		const [sw, sh] = dims(Math.round((W < 600 ? 104 : 144) * Math.sqrt(quality))), [dw, dh] = dims(Math.round(Math.min(720, Math.max(480, Math.min(W, H))) * quality));
		tx = {
			vel: pair(sw, sh, gl.RG16F, gl.RG), prs: pair(sw, sh, gl.R16F, gl.RED), dvg: target(sw, sh, gl.R16F, gl.RED), crl: target(sw, sh, gl.R16F, gl.RED),
			dye: pair(dw, dh, gl.RGBA16F, gl.RGBA)
		};
		canvas.width = dw; canvas.height = dh;
	}
	function pass(name, out, set) {
		const { p, u } = prog[name]; gl.useProgram(p);
		gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fb : null);
		gl.viewport(0, 0, out ? out.w : canvas.width, out ? out.h : canvas.height);
		if (u.texel) gl.uniform2f(u.texel, 1 / tx.dvg.w, 1 / tx.dvg.h);
		if (u.dtexel) gl.uniform2f(u.dtexel, 1 / tx.dye.read.w, 1 / tx.dye.read.h);
		if (u.aspect) gl.uniform1f(u.aspect, asp);
		if (u.dt) gl.uniform1f(u.dt, stepDt);
		if (u.time) gl.uniform1f(u.time, clock % 1000);
		let unit = 0;
		for (const k in set) {
			const v = set[k]; if (!u[k]) continue;
			if (v && v.tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.tex); gl.uniform1i(u[k], unit++); }
			else if (k === 'n') gl.uniform1i(u[k], v);
			else if (typeof v === 'number') gl.uniform1f(u[k], v);
			else if (v.length === 3) gl.uniform3fv(u[k], v);
			else gl.uniform4fv(u[k], v);
		}
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	}

	// ---------- Emitters (positions in screen heights, y up) ----------
	// Level 1 is a few slow threads, 2 a steady burn along the floor and sides, 3 adds whips that lash across.
	const LEVELS = [
		{ floor: 0, ink: 0, lift: .4, gust: .15, spin: 5, gain: .9, life: .8 },
		{ floor: 4, ink: .62, lift: .42, gust: .3, spin: 6, gain: .9, life: 2.4 },
		{ floor: 7, ink: 1.0, lift: .7, gust: .6, spin: 8, gain: 1, life: 2.1 },
		{ floor: 9, ink: 1.5, lift: 1.05, gust: 1.05, spin: 10, gain: 1.1, life: 1.7 }
	];
	const wander = (t, s) => Math.sin(t * .9 + s * 7.3) * .5 + Math.sin(t * 1.7 + s * 3.1) * .32 + Math.sin(t * 3.1 + s * 11.7) * .18;
	const rnd = (a, b) => a + Math.random() * (b - a);
	let lvl = 0, on = true, clock = rnd(0, 100), stepDt = 1 / 60, whips = [], nextWhip = 0, bursts = [], pointer = null, prev = new Map(), quiet = 0;
	const mix = { ...LEVELS[0] };
	const toField = (x, y) => [x / H, 1 - y / H];

	function whip() {
		const side = Math.random() < .5 ? 0 : 1, y0 = rnd(.05, .75), y1 = rnd(.25, .98), a = [side ? asp + .04 : -.04, y0], b = [side ? -.04 : asp + .04, y1];
		const bow = rnd(-.3, .38);
		return { t: 0, dur: rnd(.42, .75) * Math.max(.75, Math.min(1.25, asp)), a, b, c1: [a[0] + (b[0] - a[0]) * .33, y0 + bow], c2: [a[0] + (b[0] - a[0]) * .7, y1 - bow * .8], w: rnd(.008, .017), v: Math.random() < .4 ? rnd(.4, .9) : rnd(0, .2) };
	}
	const bez = (w, t) => { const s = 1 - t; return [0, 1].map(i => s * s * s * w.a[i] + 3 * s * s * t * w.c1[i] + 3 * s * t * t * w.c2[i] + t * t * t * w.b[i]); };

	function emit(dt) {
		const list = [];   // { a, b, r, push:[vx,vy], pr, pk, ink, heat, vio }
		const L = LEVELS[lvl], str = L.ink;
		const track = (key, p) => { const q = prev.get(key) || p; prev.set(key, p); return q; };
		if (on && lvl > 0) {
			for (let i = 0; i < L.floor; i++) {
				const s = i * 1.618 + lvl, puff = Math.pow(Math.max(0, .3 + .9 * wander(clock * 2.6, s + 4)), 1.3) * 1.9, base = (i + .5) / L.floor;
				let p, dir;
				if (lvl > 1 && i % 4 === 3) { const left = i % 8 === 3; p = [left ? .02 : asp - .02, .12 + .3 * (wander(clock * .4, s) * .5 + .5)]; dir = [(left ? 1 : -1) * .3, .3]; }
				else { p = [asp * (base + wander(clock * .8, s) * 1.1 / L.floor), .03]; dir = [wander(clock * 2.7, s + 9) * (.3 + .16 * lvl), .22 + .1 * lvl]; }
				list.push({ a: track('f' + i, p), b: p, r: .009 + .004 * lvl, push: dir, pr: .04, pk: .3, ink: str * puff * dt * 11, heat: .95, vio: i % 3 === 1 ? .85 : .12 });
			}
			// Wisps licking off the active percent button
			const src = opts.source && opts.source();
			if (src && src.width) for (let i = 0; i < 2; i++) {
				const k = .5 + .46 * Math.sin(clock * (1.7 + i * .8) + i * 2.6), p = toField(src.left + src.width * k, src.top + 2);
				list.push({ a: track('s' + i, p), b: p, r: .008 + .003 * lvl, push: [wander(clock * 2.3, i) * .25, .22 + .1 * lvl], pr: .025, pk: .2, ink: str * dt * 8, heat: 1, vio: i ? .6 : 0 });
			}
			if (lvl === 3) {
				nextWhip -= dt;
				if (nextWhip <= 0 && whips.length < 3) { whips.push(whip()); nextWhip = rnd(.25, .8); }
			}
		}
		whips = whips.filter(w => {
			const a = bez(w, w.t); w.t = Math.min(1, w.t + dt / w.dur); const b = bez(w, w.t), v = [(b[0] - a[0]) / dt, (b[1] - a[1]) / dt];
			const taper = Math.sin(Math.PI * Math.min(1, w.t * .92 + .08));
			list.push({ a, b, r: w.w * (.5 + .7 * taper), push: [v[0] * .55, v[1] * .55], pr: w.w * 2.2, pk: .75, ink: .9 + .9 * taper, heat: 1, vio: w.v });
			return w.t < 1;
		});
		bursts = bursts.filter(b => {
			b.t += dt;
			for (let i = 0; i < 6; i++) {
				const ang = Math.PI * (.08 + .84 * i / 5) + wander(b.t * 9, i) * .25, d0 = .015 + b.t * .55, d1 = d0 + dt * .7, at = d => [b.p[0] + Math.cos(ang) * d * b.wide, b.p[1] + Math.sin(ang) * d];
				list.push({ a: at(d0), b: at(d1), r: .011, push: [Math.cos(ang) * b.pow, Math.sin(ang) * b.pow], pr: .03, pk: .55, ink: .34 * b.str, heat: 1, vio: i % 2 ? .55 : 0 });
			}
			return b.t < .16;
		});
		if (pointer && on && lvl > 0) {
			const d = [pointer.b[0] - pointer.a[0], pointer.b[1] - pointer.a[1]], cap = v => Math.max(-2.2, Math.min(2.2, v / dt * .6));
			list.push({ a: pointer.a, b: pointer.b, r: .01, push: [cap(d[0]), cap(d[1])], pr: .035, pk: .5, ink: Math.min(.12, Math.hypot(...d) * 2.5) * lvl, heat: .9, vio: .3 });
			pointer = null;
		}
		return list.slice(0, 16);
	}

	function step(dt) {
		stepDt = dt; clock += dt;
		const L = LEVELS[on ? lvl : 0], ease = 1 - Math.exp(-dt * 3);
		for (const k in mix) mix[k] += (L[k] - mix[k]) * ease;
		const list = emit(dt), n = list.length;
		quiet = n ? 0 : quiet + dt;
		if (n) {
			const seg = new Float32Array(64), psh = new Float32Array(64), ink = new Float32Array(64);
			list.forEach((e, i) => { seg.set([...e.a, ...e.b], i * 4); psh.set([...e.push, e.pr, e.pk], i * 4); ink.set([e.r, e.ink, e.heat, e.vio], i * 4); });
			pass('splatV', tx.vel.write, { src: tx.vel.read, n, seg, psh }); tx.vel.swap();
			pass('splatD', tx.dye.write, { src: tx.dye.read, n, seg, ink }); tx.dye.swap();
		}
		pass('curl', tx.crl, { vel: tx.vel.read });
		pass('force', tx.vel.write, { vel: tx.vel.read, crl: tx.crl, dye: tx.dye.read, spin: mix.spin, lift: mix.lift, gust: mix.gust }); tx.vel.swap();
		pass('diverge', tx.dvg, { vel: tx.vel.read });
		for (let i = 0; i < 18; i++) { pass('pressure', tx.prs.write, { prs: tx.prs.read, dvg: tx.dvg }); tx.prs.swap(); }
		pass('project', tx.vel.write, { prs: tx.prs.read, vel: tx.vel.read }); tx.vel.swap();
		pass('advectV', tx.vel.write, { vel: tx.vel.read, drag: Math.exp(-dt * .55) }); tx.vel.swap();
		const f = Math.exp(-dt / mix.life);
		pass('advectD', tx.dye.write, { vel: tx.vel.read, dye: tx.dye.read, fade: [f, f * Math.exp(-dt * .75), f] }); tx.dye.swap();
	}
	function draw() {
		pass('show', null, { dye: tx.dye.read, gain: mix.gain });
	}

	// ---------- Loop: runs only while there is smoke to show ----------
	let raf = 0, last = 0, slow = 0, seen = 0;
	function frame(now) {
		raf = 0;
		const gap = now - last;
		if (gap < 11) { raf = requestAnimationFrame(frame); return; }   // 120 Hz screens: every other frame is plenty
		last = now;
		if (gap < 200) {   // drop the resolution if this device can't keep up
			seen++; slow += gap > 26 ? 1 : 0;
			if (seen >= 60) { if (slow > 30 && quality > .5) { quality *= .75; allocate(); } seen = slow = 0; }
		}
		step(Math.min(gap, 33) / 1000); draw();
		if ((lvl === 0 || !on) && quiet > 4) { clear(); return; }
		raf = requestAnimationFrame(frame);
	}
	function clear() { for (const t of [...tx.dye.all(), ...tx.vel.all(), ...tx.prs.all()]) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } draw(); }
	function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
	function start() {
		if (raf || document.hidden || gl.isContextLost()) return;
		if (calm && calm.matches) { still(); return; }
		last = performance.now(); seen = slow = 0; raf = requestAnimationFrame(frame);
	}
	// Reduced motion: one settled picture of the smoke instead of an animation
	function still() { stop(); bursts = []; clear(); if (on && lvl) for (let i = 0; i < 150; i++) step(1 / 60); whips = []; draw(); }

	try { build(); resize(); } catch (e) { console.warn('Aura smoke is off:', e.message); return none; }
	if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return none;
	addEventListener('resize', () => { resize(); if (calm && calm.matches) still(); });
	document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else if (lvl) start(); });
	canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stop(); });
	canvas.addEventListener('webglcontextrestored', () => { tx = null; build(); allocate(); if (lvl) start(); });
	if (calm && calm.addEventListener) calm.addEventListener('change', () => { stop(); clear(); start(); });
	let lastPt = null;
	addEventListener('pointermove', e => { const p = toField(e.clientX, e.clientY); if (lastPt && e.timeStamp - lastPt.t < 80) pointer = { a: pointer ? pointer.a : lastPt.p, b: p }; lastPt = { p, t: e.timeStamp }; }, { passive: true });

	return {
		ok: true,
		level(n, burst) {
			lvl = n; prev.clear(); nextWhip = .15; if (n < 3) whips = [];
			const src = burst && on && n > 0 && opts.source && opts.source();
			if (src) { const p = toField(src.left + src.width / 2, src.top + src.height * .5); bursts = [{ t: 0, p, str: .5 + .3 * n, pow: .5 + .35 * n, wide: 1.15 }]; }
			start();
		},
		enabled(v) { on = v; whips = []; if (!v) { stop(); clear(); } else start(); },
		// Testing: advance by hand and draw (used when the page is in a hidden tab, where frames don't run)
		step(n) { stop(); for (let i = 0; i < n; i++) step(1 / 60); draw(); },
		get info() { return { W, H, quality, dye: [tx.dye.read.w, tx.dye.read.h], sim: [tx.dvg.w, tx.dvg.h], running: !!raf }; }
	};
}
