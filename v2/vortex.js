const assetBase = new URL('.', document.currentScript.src);
// Only shade the small disc. The long wind trails and corona live on the
// full-screen 2D layer beneath it, which also draws a core if WebGL is lost.
function createVortex(underlay) {
    const canvas = document.createElement('canvas');
    canvas.className = 'sphere-core';
    canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl', { antialias:false, depth:false, powerPreference:'low-power' });
    if (!gl) return null;
    const fragment = `
    precision highp float;
    uniform float time, power, spin;
    varying vec2 p;

    mat2 rot(float a) {
        float c=cos(a), s=sin(a);
        return mat2(c,s,-s,c);
    }
    float hash(vec2 v) {
        vec3 q=fract(vec3(v.xyx)*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
    }
    float noise(vec2 v) {
        vec2 i=floor(v), f=fract(v);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    // Soft masses and just enough short scales to fray the edge of each one.
    float billow(vec2 p) {
        mat2 m=mat2(1.72,1.18,-1.18,1.72);
        return .6*noise(p)+.28*noise(m*p+7.3)+.12*noise(m*m*p-3.1);
    }

    void main() {
        float radius=length(p);
        if(radius>1.){gl_FragColor=vec4(0.); return;}
        float t=time*spin;
        float phase=6.2831853*t;
        // The point of ignition shifts slightly while the outer shell stays put.
        vec2 center=vec2(.106*cos(phase*.79),.088*sin(phase*1.17));
        vec2 v=p-center*(1.-radius);
        float r=length(v);
        vec2 axis=v/max(.001,r);

        // Independently advect the diffuse body and the fast surface. Shear
        // changes with depth so the highlights stretch, break and reform.
        float turn=phase+.32*sin(phase*1.34);
        vec2 slow=rot(.58*turn+2.45*r)*v;
        float gas=billow(2.73*slow+vec2(.42*t,-.64*t));
        float warp=.91*(gas-.5);
        vec2 fast=rot(turn+3.6*r+warp)*v;
        float foam=billow(fast*4.32+vec2(-.7*t,.86*t));
        // The short scales rotate more loosely. Breaking up the brush edges
        // here prevents them from turning into smooth concentric bands.
        vec2 flake=rot(.86*phase+1.24*r)*v;
        float chips=noise(15.*flake+vec2(t,-t)+gas*2.);
        // A cross-current catches the front from behind. Only its steepest
        // ridges turn white, so flashes travel locally, even across the shadow.
        vec2 slip=rot(-.49*phase+5.1*r+.32*foam)*v;
        float shear=billow(5.4*slip+vec2(1.3*t,.19*t));
        float grit=.23*(chips-.5)+.61*(foam-.5)+.32*(gas-.5);
        float cut=(shear-.5)*min(1.,.3+.62*power);
        vec2 arc=rot(turn+2.62*r+warp)*axis;
        vec2 wake=rot(.67*phase+4.44*r+.7*foam)*axis;

        vec3 deep=vec3(.055,.125,.53);
        vec3 blue=vec3(.055,.35,1.);
        vec3 cyan=vec3(.08,.91,1.);
        vec3 hot=vec3(1.);
        float light=.48+.20*arc.y+.18*wake.x+grit+.42*cut;
        vec3 c=mix(deep,blue,smoothstep(.17,.54,light));
        c=mix(c,cyan,smoothstep(.49,.78,light));

        // A bright broken front crosses a slower cobalt pocket. Locally
        // compress it to a glint and let it spread sideways as it unwinds.
        float front=r+.32*grit-.12*wake.y+.082*cut;
        float lobe=.40*arc.y+.20*wake.x+1.18*grit+.84*cut;
        float flash=smoothstep(.19,.56,lobe+.15*sin(phase*1.39))
                   *(1.-smoothstep(.66,.87,front));
        c=mix(c,hot,flash*min(1.,.55+.46*power));

        // Fine luminous fragments follow the rim for only part of a turn.
        float shell=r+.095*(foam-.5)+.044*wake.x;
        float streak=abs(shell-.73-.08*arc.x);
        float shards=smoothstep(.44,.68,foam+.19*arc.x+.12*chips);
        c+=vec3(.39,.8,1.)*shards*(1.-smoothstep(.012,.071,streak));
        c+=vec3(.42,.81,.98)*smoothstep(.61,.83,foam+.25*grit)*power;
        float sparks=smoothstep(.62,.83,shear+.16*grit+.13*chips);
        c+=vec3(.51,.88,1.)*sparks*smoothstep(.28,.56,r)*power;

        // An irregular star of white light, hidden in part by the number.
        float tip=dot(axis,vec2(cos(phase*.46),sin(phase*.46)));
        float spoke=pow(abs(tip),21.)*(1.+.46*tip);
        float core=r+.51*grit-.24*spoke-.061*sin(phase*1.58);
        c=mix(c,cyan,1.-smoothstep(.18,.47,core));
        c=mix(c,hot,1.-smoothstep(.15,.29,core));
        float rim=radius+.051*wake.y+.084*grit+.046*cut;
        c=mix(c,cyan,smoothstep(.78,.96,rim));
        c=mix(c,hot,smoothstep(.915,1.,radius+.023*grit));

        // Reveal real HDR white underneath only where all three channels
        // are bright. This keeps the saturated blue pockets and cyan edges.
        float white=smoothstep(.55,.97,min(c.r,min(c.g,c.b)));
        float a=(1.-white)*(1.-smoothstep(.97,1.,radius));
        gl_FragColor=vec4(c*a,a);
    }
`;
    let time, power, spin;
    function compile(type,src) {
        const shader=gl.createShader(type);
        gl.shaderSource(shader,src);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        return shader;
    }
    function init() {
        gl.viewport(0,0,canvas.width,canvas.height);
        const program=gl.createProgram();
        gl.attachShader(program,compile(gl.VERTEX_SHADER,
            'attribute vec2 pos; varying vec2 p; void main(){p=pos; gl_Position=vec4(pos,0.,1.);}'));
        gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
        gl.useProgram(program);
        const pos=gl.getAttribLocation(program,'pos');
        gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
        gl.enableVertexAttribArray(pos);
        gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
        time=gl.getUniformLocation(program,'time');
        power=gl.getUniformLocation(program,'power');
        spin=gl.getUniformLocation(program,'spin');
    }
    canvas.width=canvas.height=288;
    try { init(); } catch (err) { console.warn('Using 2D vortex',err); return null; }
    canvas.hidden=true;
    underlay.after(canvas);
    // An HDR ring on the sphere's edge: a paper-white picture that CSS masks into the ring
    const rim = document.createElement('img');
    rim.className = 'sphere-rim';
    rim.alt = '';
    rim.src = new URL('aura-white.jpg', assetBase).href;
    rim.hidden = true;
    canvas.after(rim);
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();canvas.hidden=rim.hidden=true;});
    canvas.addEventListener('webglcontextrestored',init);
    return {
        // The giant sphere needs more pixels than the one on the wheel.
        resize(size=288){
            if(canvas.width===size) return;
            canvas.width=canvas.height=size;
            gl.viewport(0,0,size,size);
        },
        hide(){ canvas.hidden=rim.hidden=true; },
        draw(x,y,r,t,strength,turns) {
            if (gl.isContextLost()) return false;
            canvas.hidden=rim.hidden=false;
            const at='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%) scale(';
            canvas.style.transform=at+2*r/canvas.width+')';
            rim.style.transform=at+r/95+')';   // the ring sits 95px out in the unscaled element
            gl.uniform1f(time,t);
            gl.uniform1f(power,strength);
            gl.uniform1f(spin,turns);
            gl.drawArrays(gl.TRIANGLES,0,3);
            return true;
        }
    };
}
