// V2 renderer for the calculator's level / enabled / step interface.
// A shield cancel collapses in the wheel's active slot, on the last button as it loads.
// Use the factory name expected by the shared UI, including cached V1 clients.
window.AuraSmoke = function AuraSphere(canvas, {source}) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return {ok:false,level(){},enabled(){},step(){}};
    const core = createVortex(canvas);
    // Stand-ins keep the aura running on a page that lacks these layers (an old cached copy)
    const halo = document.querySelector('.halo') || document.createElement('div');
    const ink = document.querySelector('.ink') || document.createElement('img');
    let cut = '';
    // A normal canvas stops at SDR white. Keep the gain-map JPEG in the
    // compositor, below the vortex but above the canvas that draws its glow.
    const heat = document.createElement('img');
    heat.className='sphere-heat';
    heat.alt='';
    heat.hidden=true;
    heat.src=new URL('aura-white.jpg',assetBase).href;
    canvas.after(heat);
    const silver=new URL('aura-silver.jpg',assetBase).href;
    function lining(opacity){
        const img=document.createElement('img');
        img.className='sphere-silver';
        img.hidden=true;
        img.alt='';
        img.src=silver;
        img.style.opacity=opacity;
        heat.after(img);
        return img;
    }
    const edge=lining(1), falloff=lining(.45);
    const buttons=document.querySelectorAll('#pct button');
    const wheel=document.querySelector('#pct .steel')?.parentElement;
    const fire=wheel && document.createElement('div');
    const body=fire && document.createElement('canvas').getContext('2d');
    if(fire){
        fire.className='aura-fire';
        fire.hidden=true;
        fire.setAttribute('aria-hidden','true');
        fire.append(body.canvas);
        buttons[0].before(fire);
    }
    const accents = createAuraAccents(canvas,silver,fire);
    // Add light only to exposed gold on touch displays. The existing canvas
    // still supplies its glow, and remains the fallback until the image loads.
    const touch=matchMedia('(pointer: coarse)');
    const goldLayer=document.createElement('div');
    const goldFill=document.createElement('img');
    goldLayer.className='sphere-gold';
    goldLayer.hidden=true;
    goldFill.alt='';
    goldFill.src=new URL('aura-gold.jpg',assetBase).href;
    goldLayer.append(goldFill);
    heat.before(goldLayer);
    const shade=document.createElement('div');
    shade.className='wind-shade';
    shade.hidden=true;
    halo.before(shade);
    // A slightly coarser wind pass lets the browser feather the brush edges
    // on upsampling. Never blur the core, flames, text or background.
    const wind=document.createElement('canvas').getContext('2d');
    const flames = createAuraFlames();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const {sin,cos,PI,pow,min,max} = Math, tau = 2*PI;
    // The first three buttons charge. The last one ends the charge.
    const CANCEL_LEVEL=3, CANCEL_SECONDS=20/60;
    const tiers = [
        { radius:.41, power:1/3, spin:1.38, rate:.64, rim:.19, gold:0 },
        { radius:.56, power:2/3, spin:1.8, rate:.86, rim:.31, gold:0 },
        { radius:.59, power:1, spin:2.55, rate:1, rim:.39, gold:.86 }
    ];
    let closing=null;
    // Three quick taps on the last button: one sphere as wide as the screen, in front of everything.
    let giant=null, taps=0, tapped=0;
    const GIANT_SECONDS=3.4;
    let w, h, dpr, level=-1, enabled=true, raf=0, last=0, elapsed=0, attack=1;
    const frac = x => x-Math.floor(x);
    const rand = seed => frac(sin(seed*54.46+4.1)*43972.45);

    function glow(radius, colors) {
        const g=ctx.createRadialGradient(0,0,0,0,0,radius);
        for (const [point,color] of colors) g.addColorStop(point,color);
        ctx.fillStyle=g;
        ctx.fillRect(-radius,-radius,2*radius,2*radius);
    }

    // Broad gold petals behind a blue-white rim. A lobe grows, leans to
    // one side and falls back into the rim on its own continuous clock.
    function corona(r,t,gold,amplitude,speed) {
        const count=gold ? 11 : 19;
        // One outline for the canvas edge and the HDR clipping path.
        // Both use a 400px square with a 100px core centered at (200,200).
        const sector=tau/count, base=gold?106.5:109.5;
        const point=(d,a)=>(200+d*cos(a)).toFixed(2)+' '+(200+d*sin(a)).toFixed(2);
        const rate=(gold?5.6:4.1)*speed;
        const phase=t*tau*rate;
        const valley=i=>sector*(i+(gold?.1:.44)+.14*sin(3*sector*i+phase*.43));
        const fill=ctx.createRadialGradient(200,200,100,200,200,gold?176:148);
        fill.addColorStop(0,'#fff');
        fill.addColorStop(.31,gold?'#fffbd2':'#ffffff');
        fill.addColorStop(.65,gold?'#fff48b':'#f6ffff');
        fill.addColorStop(1,gold?'#ffdc53':'#b4f6ff');
        ctx.save();
        ctx.translate(-2*r,-2*r);
        ctx.scale(r/100,r/100);
        ctx.fillStyle=fill;
        ctx.shadowColor=gold?'#ffbd3b':'#85edff';
        ctx.shadowBlur=dpr*r*(gold?.17:.12);
        // Pull the same quadratic controls inward in CSS pixels. Where the
        // light dies both paths coincide, so even the soft band disappears.
        const light=.76*t+.33*sin(1.13*t);
        const inset=min(100/r,9);
        let path='', inner='', soft='';
        function vertex(cmd,d,a,glint=0){
            path+=cmd+point(d,a);
            if(gold) return;
            const ripple=.32*sin(3*a-1.6*t)+.24*cos(7*a+1.9*t);
            const lit=max(0,cos(a-light)+ripple);
            const width=min(3.5,lit*(2.45+glint))*inset;
            inner+=cmd+point(d-width,a);
            soft+=cmd+point(d-2.35*width,a);
        }
        vertex('M',base,valley(0));
        for(let i=0;i<count;i++) {
            const seed=i+(gold?71:9);
            const phi=phase*(.82+.34*rand(seed))+seed*2.47;
            const pulse=pow(.5+.5*cos(phi),gold?2.6:1.75);
            const a=valley(i), b=valley(i+1);
            const tipAngle=a+(b-a)*(.5+.15*sin(phi*.63+seed));
            const rise=amplitude*(.05+.95*pulse)*(.73+.43*rand(seed+8));
            const tip=base+100*rise;
            const shoulder=(b-a)*.27;
            const glint=rise*5*max(0,-sin(phi));
            vertex('Q',base,a+shoulder);
            vertex(' ',tip,tipAngle,glint);
            vertex('Q',base,b-shoulder);
            vertex(' ',base,b);
        }
        path+='Z';
        ctx.fill(new Path2D(path));
        if(!gold){
            heat.style.clipPath='path("'+path+'")';
            edge.style.clipPath='path(evenodd, "'+path+inner+'Z")';
            falloff.style.clipPath='path(evenodd, "'+path+soft+'Z")';
        }
        if(!goldLayer.hidden){
            // Subtract the exact moving white silhouette, including its tips.
            if(gold) goldFill.style.clipPath='path("'+path+'")';
            else goldLayer.style.clipPath='path(evenodd, "M0 0H400V400H0Z'+path+'")';
        }
        ctx.restore();
    }

    // The fallback uses the same angular velocities as the GPU core.
    function fallback(r,t,{power,spin}) {
        ctx.save();
        const phase=t*tau*spin;
        ctx.beginPath();
        ctx.arc(0,0,r,0,tau);
        ctx.clip();
        glow(r,[[0,'#fff'],[.3,'#62faff'],[.61,'#0749ca'],[.79,'#082596'],[.94,'#1decff'],[1,'#fff']]);
        ctx.globalCompositeOperation='lighter';
        // Taper both ends and pull each arc inward as it fades. The
        // slower arcs linger in the gaps between faster white streaks.
        for(let i=0;i<20;i++){
            const u=frac(phase*(.18+.11*rand(i))+rand(i+7));
            const size=r*(.93-.41*u+.06*sin(phase+i));
            const a=phase*(.61+rand(i)*.58)+i*2.4;
            const width=r*(.043+.33*rand(i+3)**3)*sin(PI*u);
            const span=.61+rand(i+6)*2.36;
            ctx.beginPath();
            for(let k=0;k<=40;k++){
                const f=k<=20?k/20:(40-k)/20;
                const angle=a+span*f;
                const taper=sin(PI*f)*(.85+.15*sin(21*f+i+phase));
                const dist=size-r*.23*f+width*taper*(k<=20?.5:-.5);
                ctx.lineTo(dist*cos(angle),dist*sin(angle));
            }
            ctx.fillStyle=i%3?'#20adff':'#d5ffff';
            ctx.globalAlpha=min(1,.5+.42*power)*sin(PI*u);
            ctx.fill();
        }
        ctx.globalAlpha=1;
        ctx.translate(r*.09*cos(phase),r*.08*sin(phase*1.4));
        glow(r*(.52+.1*sin(phase*1.6)),[[0,'white'],[.38,'#bcffff'],[1,'#00eaff00']]);
        ctx.restore();
    }

    // iOS may report a transient innerWidth/Height during rotation. Measure
    // the fixed drawing surface in the same CSS coordinates as the button.
    function fitSurface(bounds){
        w=bounds.width;
        h=bounds.height;
        dpr=min(devicePixelRatio,1.75,2020/max(w,h));
        const width=Math.round(w*dpr), height=Math.round(h*dpr);
        if(canvas.width!==width) canvas.width=width;
        if(canvas.height!==height) canvas.height=height;
        ctx.setTransform(dpr,0,0,dpr,0,0);
    }
    // The wheel translates with the stage. Subtract its live origin from
    // the very same button box used for the fixed sphere, including on release.
    function fitFire(rect,r,radius){
        const box=wheel.getBoundingClientRect();
        // Size for the unscaled chamber so a spin doesn't reallocate every frame.
        const unit=box.width*.4*radius;
        const width=Math.ceil(6*unit*dpr), height=Math.ceil(7*unit*dpr);
        const sheet=body.canvas;
        if(sheet.width!==width) sheet.width=width;
        if(sheet.height!==height) sheet.height=height;
        const x=width/(2*dpr), y=height/dpr-1.35*unit;
        const left=rect.left+rect.width/2-box.left-x, top=rect.top+rect.height/2-box.top-y;
        fire.style.width=width/dpr+'px';
        fire.style.height=height/dpr+'px';
        fire.style.transform='translate3d('+left+'px,'+top+'px,0)';
        fire.style.maskImage='radial-gradient(circle at '+x+'px '+y+'px,transparent '+r*1.04+'px,black '+r*1.25+'px)';
        body.setTransform(dpr,0,0,dpr,0,0);
        body.clearRect(0,0,width/dpr,height/dpr);
        body.translate(x,y);
    }
    // The active slot sits still at six o'clock while the last button turns into it.
    function slot(){
        if(!wheel) return closing.button.getBoundingClientRect();
        const box=wheel.getBoundingClientRect(), size=box.width*.4;
        return {left:box.left+box.width*.5-size/2,top:box.top+box.height*.8-size/2,width:size,height:size};
    }
    const ease=v=>{ v=min(1,max(0,v)); return v*v*(3-2*v); };
    function drawGiant(){
        const bounds=canvas.getBoundingClientRect();
        if(!bounds.width || !bounds.height) return;
        fitSurface(bounds);
        ctx.clearRect(0,0,w,h);
        const age=giant.age, t=elapsed, tier=tiers[2];
        const grow=reduced.matches ? 1 : ease(age/.75), fade=reduced.matches ? 1 : 1-ease((age-GIANT_SECONDS+.6)/.6);
        const from=giant.button.getBoundingClientRect();
        const x0=from.left-bounds.left+from.width/2, y0=from.top-bounds.top+from.height/2;
        // It leaves the active slot, fills the screen, then falls back into the slot.
        const out=grow*fade, x=x0+(w/2-x0)*out, y=y0+(h/2-y0)*out;
        const r=max(.5,min(w,h)*.5*out*(1+.012*sin(11*t)));
        ctx.save();
        ctx.translate(x,y);
        glow(r*1.82,[[0,'#008fff'],[.51,'#e5ffff'],[.57,'#6ffaff'],[.67,'#08c5ffa1'],[1,'#1562ff00']]);
        corona(r,t,true,tier.gold,tier.rate);
        corona(r,t,false,tier.rim,tier.rate);
        core?.resize(min(1024,Math.ceil(min(w,h)*dpr)));
        const shaded=core?.draw(x,y,r,t,tier.power,tier.spin);
        if(!shaded) fallback(r,t,tier);
        edge.hidden=falloff.hidden=heat.hidden=false;
        goldLayer.hidden=!touch.matches;
        heat.classList.toggle('ring-only',!shaded);
        heat.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%) scale('+r/100+')';
        edge.style.transform=falloff.style.transform=goldLayer.style.transform=heat.style.transform;
        ctx.restore();
    }
    function endGiant(){
        if(!giant) return;
        clearTimeout(giant.timer);
        giant=null;
        document.body.classList.remove('giant-aura');
        core?.resize();
        clear();
    }
    function startGiant(){
        if(!enabled || giant || level!==CANCEL_LEVEL) return;
        endCancel();
        clear();
        giant={age:0,button:buttons[CANCEL_LEVEL]};
        document.body.classList.add('giant-aura');
        if(reduced.matches) giant.timer=setTimeout(endGiant,1800);
        refresh();
    }
    buttons[CANCEL_LEVEL]?.addEventListener('click',()=>{
        const now=performance.now();
        taps=now-tapped<600 ? taps+1 : 1;
        tapped=now;
        if(taps===3){ taps=0; startGiant(); }
    });
    function draw() {
        if(giant) return drawGiant();
        const bounds=canvas.getBoundingClientRect();
        if(!bounds.width || !bounds.height) return;
        fitSurface(bounds);
        const rect=closing ? slot() : source();
        const x=rect.left-bounds.left+rect.width/2, y=rect.top-bounds.top+rect.height/2;
        ctx.clearRect(0,0,w,h);
        const index=closing ? closing.from : level;
        const tier=tiers[index], full=index===2, t=elapsed;
        // Keep a target for the last gusts. The core stays open for six
        // frames, then closes smoothly in the active slot.
        const u=closing ? min(1,closing.age/CANCEL_SECONDS) : 0;
        const pinch=max(0,(u-.3)/.7);
        const scale=1-pinch*pinch*(3-2*pinch);
        const pull=(1-u)**2;
        const charge=min(1,attack/.29);
        const snap=sin(PI*charge)*sin(PI*(charge-.38));
        const radius=rect.width*tier.radius;
        // Reveal the soft halo through the mountains near the core. Keep the
        // opening steady while the orb breathes, then close it on cancel.
        hole(x,y,radius*1.6*scale);
        const r=radius*(1+.012*sin(17*t)+.21*snap)*scale;
        // Once the button is back, only the wind still targets its center.
        if(closing && u<1) closing.button.style.setProperty('--opening', rect.width*.7*scale+'px');
        // A local blue falloff behind the gusts separates them from the
        // snow without putting a wash over the black foreground or UI.
        shade.hidden=u===1;
        if(!shade.hidden){
            shade.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%) scale('+radius*(full?8:index?5.5:4.2)/200+')';
            shade.style.opacity=(full?.74:index?.61:.42)*(1-u*u*(3-2*u));
        }
        goldLayer.hidden=!full || u===1 || !touch.matches;
        const flare=sin(PI*charge)**4;
        ctx.save();
        ctx.translate(x,y);
        const release=closing ? closing.age : 0;
        // The soft halo is its own element, behind the mountains' black (see style.css).
        halo.hidden=u===1;
        halo.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%) scale('+r*(full?2.3:2.6)/200+')';
        if (r>0 && flare>.01) {
            ctx.globalAlpha=flare*.86;
            glow(3.8*r,[[0,'#fff'],[.23,'#ecffff'],[.45,'#57e9ff91'],[1,'#0791ff00']]);
            ctx.globalAlpha=1;
        }
        // All three charges keep their resting wind paths through frame 30.
        const density=min(dpr,.76);
        const width=Math.ceil(w*density), height=Math.ceil(h*density);
        if(wind.canvas.width!==width) wind.canvas.width=width;
        if(wind.canvas.height!==height) wind.canvas.height=height;
        wind.setTransform(density,0,0,density,0,0);
        wind.clearRect(0,0,width/density,height/density);
        wind.translate(x,y);
        accents.begin(density);
        drawAuraWind(wind,attack,radius,index,max(w,h),accents,release);
        ctx.drawImage(wind.canvas,-x,-y,width/density,height/density);
        if(fire) fire.hidden=index<1 || u===1;
        if(index>=1 && u<1) {
            if(fire) fitFire(rect,r,tier.radius);
            accents.begin(dpr);
            const brush=body || ctx;
            brush.globalAlpha=1-u*u;
            flames(brush,t,radius,attack,accents,release,full,!!fire);
            if(full){
                ctx.globalAlpha=(1-u*u)*accents.arcOpacity;
                drawAuraLightning(ctx,t,radius,attack,accents,release);
            }
            ctx.globalAlpha=1;
        }
        accents.finish(x,y,r);
        if(u===1){
            core?.hide();
            edge.hidden=falloff.hidden=heat.hidden=true;
            ctx.restore();
            return;
        }
        glow(r*1.82,[[0,'#008fff'],[.51,'#e5ffff'],[.57,'#6ffaff'],[.67,'#08c5ffa1'],[1,'#1562ff00']]);
        if(full) corona(r,t,true,tier.gold*(1+.4*snap)*pull,tier.rate);
        corona(r,t,false,tier.rim*(1+.5*snap)*pull,tier.rate);
        const shaded=core?.draw(x,y,r,t,tier.power,tier.spin);
        if(!shaded) fallback(r,t,tier);
        edge.hidden=falloff.hidden=heat.hidden=false;
        heat.classList.toggle('ring-only',!shaded);
        heat.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%) scale('+r/100+')';
        edge.style.transform=falloff.style.transform=heat.style.transform;
        if(!goldLayer.hidden) goldLayer.style.transform=heat.style.transform;
        ctx.restore();
    }

    function hole(x,y,r){
        const mask=r ? 'radial-gradient(circle at '+Math.round(x)+'px '+Math.round(y)+'px,transparent '+
            Math.round(r)+'px,#000 '+Math.round(r*1.2)+'px)' : '';
        if(mask!==cut) ink.style.maskImage=cut=mask;
    }
    function restoreButton(){
        closing.button.classList.remove('releasing');
        closing.button.style.removeProperty('--opening');
    }
    function endCancel(){
        if(!closing) return;
        restoreButton();
        closing=null;
    }
    function clear(){
        ctx.clearRect(0,0,w,h);
        core?.hide();
        accents.clear();
        if(fire) fire.hidden=true;
        shade.hidden=goldLayer.hidden=halo.hidden=edge.hidden=falloff.hidden=heat.hidden=true;
        hole(0,0,0);
    }
    function advance(dt){
        if(giant){
            giant.age+=dt;
            elapsed+=dt;
            if(giant.age>=GIANT_SECONDS) endGiant();
            else draw();
            return;
        }
        if(closing){
            const previous=closing.age;
            closing.age+=dt;
            if(closing.age+1e-9>=closing.duration){
                endCancel();
                clear();
                return;
            }
            if(previous<CANCEL_SECONDS && closing.age+1e-9>=CANCEL_SECONDS){
                closing.age=max(closing.age,CANCEL_SECONDS);
                restoreButton();
            }
        }
        elapsed+=dt;
        // The wind runs its own release clock. Freeze the tap flare.
        if(!closing) attack+=dt;
        draw();
    }
    function tick(now) {
        const dt=(now-last)/1000;
        // Spin is time-based. Render every display frame even at 0%.
        if(dt>0) {
            last=now;
            advance(closing ? dt : min(dt,.065));
        }
        if(level!==CANCEL_LEVEL || closing || giant) raf=requestAnimationFrame(tick);
    }
    function refresh(){
        cancelAnimationFrame(raf);
        if(!enabled || reduced.matches || document.hidden) endCancel();
        if(!enabled || document.hidden) endGiant();
        const active=enabled && level>=0 && level!==CANCEL_LEVEL;
        document.body.classList.toggle('has-sphere',active);
        if((!active && !closing && !giant) || document.hidden) {
            clear();
            return;
        }
        if(reduced.matches){ elapsed=2.36;attack=1; }
        draw();
        if(!reduced.matches) {
            last=performance.now();
            raf=requestAnimationFrame(tick);
        }
    }
    // Animated poses track layout every frame. Static poses need an explicit
    // redraw after rotation, browser chrome changes or a restored page.
    function reposition(){if(reduced.matches) refresh();}
    // A distance change moves the wheel without resizing the page.
    document.getElementById('ledge')?.addEventListener('wheelplace',reposition);
    addEventListener('resize',reposition);
    window.visualViewport?.addEventListener('resize',reposition);
    window.visualViewport?.addEventListener('scroll',reposition);
    addEventListener('pageshow',refresh);
    addEventListener('scroll',reposition,{passive:true});
    document.addEventListener('visibilitychange',refresh);
    document.getElementById('adv').addEventListener('toggle',reposition);
    const observer=new ResizeObserver(reposition);
    observer.observe(canvas);
    observer.observe(document.querySelector('main'));
    observer.observe(document.querySelector('.controls'));
    observer.observe(document.querySelector('.results'));
    document.fonts.ready.then(reposition);
    touch.addEventListener('change',reposition);
    reduced.addEventListener('change',refresh);
    fitSurface(canvas.getBoundingClientRect());
    return {
        ok:true,
        get staticOnly(){return level===CANCEL_LEVEL;},
        level(n,burst){
            if(burst && n===CANCEL_LEVEL && level===n) return;
            endGiant();
            endCancel();
            if(n===CANCEL_LEVEL && burst && enabled && !reduced.matches && tiers[level]){
                closing={from:level,button:buttons[n],age:0,
                    duration:drawAuraWind.releaseDuration};
                closing.button.classList.add('releasing');
            }else{
                attack=burst?0:1;
            }
            level=n;
            refresh();
        },
        enabled(value){enabled=value;refresh();},
        step(frames){
            cancelAnimationFrame(raf);
            if(enabled && (tiers[level] || closing || giant)) advance(frames/60);
        }
    };
};
