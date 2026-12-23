// V2 renderer for the calculator's level / enabled / step interface.
// A shield cancel collapses at the old button while 150% is already selected.
// Use the factory name expected by the shared UI, including cached V1 clients.
window.AuraSmoke = function AuraSphere(canvas, {source}) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return {ok:false,level(){},enabled(){},step(){}};
    const core = createVortex(canvas);
    // Stand-ins keep the aura running on a page that lacks these layers (an old cached copy)
    const halo = document.querySelector('.halo') || document.createElement('div');
    const ink = document.querySelector('.ink') || document.createElement('img');
    let cut = '';
    const flames = createAuraFlames();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const {sin,cos,PI,pow,min,max} = Math, tau = 2*PI;
    // The first three buttons charge. The last one ends the charge.
    const CANCEL_LEVEL=3, CANCEL_SECONDS=10/60;
    const buttons=document.querySelectorAll('#pct button');
    const tiers = [
        { radius:.34, power:1/3, spin:1.05, rate:.52, rim:.13, gold:0 },
        { radius:.515, power:2/3, spin:1.8, rate:.77, rim:.26, gold:0 },
        { radius:.59, power:1, spin:2.55, rate:1, rim:.39, gold:.86 }
    ];
    let closing=null;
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
        const sector=tau/count, base=r*(gold?1.065:1.095);
        const rate=(gold?5.6:4.1)*speed;
        const phase=t*tau*rate;
        const valley=i=>sector*(i+(gold?.1:.44)+.14*sin(3*sector*i+phase*.43));
        const fill=ctx.createRadialGradient(0,0,r,0,0,r*(gold?1.76:1.48));
        fill.addColorStop(0,'#fff');
        fill.addColorStop(.31,gold?'#fffbd2':'#ffffff');
        fill.addColorStop(.65,gold?'#fff48b':'#d8ffff');
        fill.addColorStop(1,gold?'#ffdc53':'#87e6ff');
        ctx.save();
        ctx.fillStyle=fill;
        ctx.shadowColor=gold?'#ffbd3b':'#85edff';
        ctx.shadowBlur=dpr*r*(gold?.17:.12);
        ctx.beginPath();
        ctx.moveTo(base*cos(valley(0)),base*sin(valley(0)));
        for(let i=0;i<count;i++) {
            const seed=i+(gold?71:9);
            const phi=phase*(.82+.34*rand(seed))+seed*2.47;
            const pulse=pow(.5+.5*cos(phi),gold?2.6:1.75);
            const a=valley(i), b=valley(i+1);
            const tipAngle=a+(b-a)*(.5+.15*sin(phi*.63+seed));
            const rise=amplitude*(.05+.95*pulse)*(.73+.43*rand(seed+8));
            const tip=base+r*rise;
            const shoulder=(b-a)*.27;
            ctx.quadraticCurveTo(base*cos(a+shoulder),base*sin(a+shoulder),
                tip*cos(tipAngle),tip*sin(tipAngle));
            ctx.quadraticCurveTo(base*cos(b-shoulder),base*sin(b-shoulder),
                base*cos(b),base*sin(b));
        }
        ctx.closePath();
        ctx.fill();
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

    function draw() {
        ctx.clearRect(0,0,w,h);
        const rect=closing ? closing.button.getBoundingClientRect() : source();
        const x=rect.left+rect.width/2, y=rect.top+rect.height/2;
        const index=closing ? closing.from : level;
        const tier=tiers[index], full=index===2, t=elapsed;
        // Reel in the outer strokes first. The core holds its size for two
        // frames, then pinches down to a point at its original center.
        const u=closing ? closing.age/CANCEL_SECONDS : 0;
        const pinch=max(0,(u-.2)/.8);
        const scale=1-pinch*pinch*(3-2*pinch);
        const pull=(1-u)**2;
        const charge=min(1,attack/.29);
        const snap=sin(PI*charge)*sin(PI*(charge-.38));
        const radius=rect.width*tier.radius;
        // The mountains' black lies over the aura except right around the sphere. Ignores the
        // breathing and the flare, so the mask only changes when the sphere moves or resizes.
        hole(x,y,radius*1.6*scale);
        const r=radius*(1+.012*sin(17*t)+.21*snap)*scale;
        // Close the old button face around the shrinking orb.
        if(closing) closing.button.style.setProperty('--opening', rect.width*.7*scale+'px');
        const flare=sin(PI*charge)**4;
        ctx.save();
        ctx.translate(x,y);
        // The soft halo is its own element, behind the mountains' black (see style.css).
        halo.hidden=false;
        halo.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%) scale('+r*2.3/200+')';
        if (flare>.01) {
            ctx.globalAlpha=flare*.86;
            glow(3.8*r,[[0,'#fff'],[.23,'#ecffff'],[.45,'#57e9ff91'],[1,'#0791ff00']]);
            ctx.globalAlpha=1;
        }
        ctx.globalAlpha=1-u;
        if(index>=1) drawAuraWind(ctx,attack,radius*pull,full,max(w,h));
        if(full) {
            flames(ctx,t,r*pull,attack);
            drawAuraLightning(ctx,t,r*pull,attack);
        }
        ctx.globalAlpha=1;
        glow(r*1.82,[[0,'#008fff'],[.51,'#e5ffff'],[.57,'#6ffaff'],[.67,'#08c5ffa1'],[1,'#1562ff00']]);
        if(full) corona(r,t,true,tier.gold*(1+.4*snap)*pull,tier.rate);
        corona(r,t,false,tier.rim*(1+.5*snap)*pull,tier.rate);
        if(!core?.draw(x,y,r,t,tier.power,tier.spin)) fallback(r,t,tier);
        ctx.restore();
    }

    function hole(x,y,r){
        const mask=r ? 'radial-gradient(circle at '+Math.round(x)+'px '+Math.round(y)+'px,transparent '+
            Math.round(r)+'px,#000 '+Math.round(r*1.2)+'px)' : '';
        if(mask!==cut) ink.style.maskImage=cut=mask;
    }
    function endCancel(){
        if(!closing) return;
        closing.button.classList.remove('releasing');
        closing.button.style.removeProperty('--opening');
        closing=null;
    }
    function clear(){
        ctx.clearRect(0,0,w,h);
        core?.hide();
        halo.hidden=true;
        hole(0,0,0);
    }
    function advance(dt){
        if(closing){
            closing.age+=dt;
            if(closing.age>=CANCEL_SECONDS){
                endCancel();
                clear();
                return;
            }
        }
        elapsed+=dt;
        // Don't start fresh gusts or restart a tap flare during a cancel.
        if(!closing) attack+=dt;
        draw();
    }
    function tick(now) {
        const dt=(now-last)/1000;
        // Avoid redrawing a full-size background at 120 Hz for the idle orb.
        if(dt>=(level===0 && attack>.32 ? 1/32 : 1/125)) {
            last=now;
            advance(closing ? dt : min(dt,.065));
        }
        if(level!==CANCEL_LEVEL || closing) raf=requestAnimationFrame(tick);
    }
    function refresh(){
        cancelAnimationFrame(raf);
        if(!enabled || reduced.matches || document.hidden) endCancel();
        const active=enabled && level>=0 && level!==CANCEL_LEVEL;
        document.body.classList.toggle('has-sphere',active);
        if((!active && !closing) || document.hidden) {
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
    function resize(){
        w=innerWidth;h=innerHeight;
        dpr=min(devicePixelRatio,1.75,2020/max(w,h));
        canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
        ctx.setTransform(dpr,0,0,dpr,0,0);
        refresh();
    }
    function reposition(){if(reduced.matches) refresh();}
    addEventListener('resize',resize);
    addEventListener('scroll',reposition,{passive:true});
    document.addEventListener('visibilitychange',refresh);
    document.getElementById('adv').addEventListener('toggle',reposition);
    const observer=new ResizeObserver(reposition);
    observer.observe(document.querySelector('main'));
    observer.observe(document.querySelector('.controls'));
    observer.observe(document.querySelector('.results'));
    document.fonts.ready.then(reposition);
    reduced.addEventListener('change',refresh);
    resize();
    return {
        ok:true,
        get staticOnly(){return level===CANCEL_LEVEL;},
        level(n,burst){
            if(burst && n===CANCEL_LEVEL && level===n) return;
            endCancel();
            if(n===CANCEL_LEVEL && burst && enabled && !reduced.matches && tiers[level]){
                closing={from:level,button:buttons[level],age:0};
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
            if(enabled && (tiers[level] || closing)) advance(frames/60);
        }
    };
};
