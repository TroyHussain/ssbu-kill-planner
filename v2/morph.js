// The dial's renderer: one ball that morphs as the ring turns. Same drawing code and tuning as charge.js, but the charge
// is any position between two stops instead of one of four. charge.js still draws the 0 / 50 / 100 / 150 page.
window.AuraSmoke = function AuraDial(canvas, {source}) {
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
    const wheel=document.getElementById('pct'), ball=document.getElementById('ball');
    const fire=document.createElement('div');
    const body=document.createElement('canvas').getContext('2d');
    fire.className='aura-fire';
    fire.hidden=true;
    fire.setAttribute('aria-hidden','true');
    fire.append(body.canvas);
    ball.before(fire);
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
    const smooth = v => { v=min(1,max(0,v)); return v*v*(3-2*v); };
    // One column per stop. 30, 70 and 120% are charge.js's three charges; the rest sit between them, 140% peaks, and the
    // ball is empty glass at 0 and 160%. breeze, gale and storm are the shares of the three charges' wind.
    const LOOK = {
        //          0    30   50    70   90    120  140   160
        on:     [   0,   1,   1,    1,   1,    1,   1,    0],
        radius: [ .41, .41, .49,  .56, .575, .59, .62,  .62],
        power:  [ .33, .33, .5,   .67, .83,  1,   1.1,  1.1],
        spin:   [1.38,1.38,1.6,  1.8, 2.15, 2.55,2.95, 3.3],
        rate:   [ .64, .64, .75,  .86, .93,  1,   1.1,  1.2],
        rim:    [ .28, .28, .295, .31, .35,  .39, .43,  .43],
        gold:   [   0,   0, .36,  .72, .79,  .86, .98,  .98],
        breeze: [   1,   1, .5,     0,   0,    0,   0,    0],
        gale:   [   0,   0, .5,     1,  .5,    0,   0,    0],
        storm:  [   0,   0,   0,    0,  .5,    1,   1,    1],
        fire:   [   0,   0, .6,     1,   1,    1,   1,    1],
        blaze:  [   0,   0,   0,    0,  .5,    1,   1,    1],
        bolts:  [   0,   0,   0,    0,  .45,   1,   1,    1],
        shade:  [ 4.2, 4.2, 4.8,  5.5, 6.7,    8, 8.4,  8.4],
        dark:   [ .42, .42, .5,   .61, .67,  .74, .78,  .78],
        halo:   [ 2.6, 2.6, 2.6,  2.6, 2.45, 2.3, 2.3,  2.3]
    };
    const stops=LOOK.on.length, widest=max(...LOOK.radius), look={};
    let position=0, opened=false;
    function blend(){
        const from=Math.floor(position)%stops, to=(from+1)%stops, f=position-Math.floor(position);
        for(const key in LOOK) look[key]=LOOK[key][from]+(LOOK[key][to]-LOOK[key][from])*f;
        look.on=smooth(look.on);
    }
    // turns and flicker advance at the current look's speed, so changing speed never makes the vortex jump.
    let w, h, dpr, top=0, enabled=true, raf=0, last=0, elapsed=2.36, turns=0, flicker=0, kick=1;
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
    function corona(r,t,gold,amplitude,clock) {
        const count=gold ? 11 : 19;
        // One outline for the canvas edge and the HDR clipping path.
        // Both use a 400px square with a 100px core centered at (200,200).
        const sector=tau/count, base=gold?106.5:109.5;
        const point=(d,a)=>(200+d*cos(a)).toFixed(2)+' '+(200+d*sin(a)).toFixed(2);
        const phase=clock*tau*(gold?5.6:4.1);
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
    function fallback(r,turns,power) {
        ctx.save();
        const phase=turns*tau;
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
    // The aura scrolls with the page, so it can't trail the wheel while the browser scrolls ahead of this script.
    // Slide the screen-sized canvas back over the screen, within the page. Returns its top edge on screen.
    function followPage(bounds){
        const to=max(0,min(document.body.clientHeight-h,top-bounds.top)), moved=to-top;
        if(Math.abs(moved)>.01) canvas.style.transform='translateY('+(top=to)+'px)';
        return bounds.top+moved;
    }
    // The fire layer moves with the dial, so place it from the ball's box within the dial's.
    function fitFire(rect,r){
        const box=wheel.getBoundingClientRect();
        // Room for the widest look, so turning the dial never reallocates it.
        const unit=rect.width*widest;
        const width=Math.ceil(6*unit*dpr), height=Math.ceil(7*unit*dpr);
        const sheet=body.canvas;
        if(sheet.width!==width) sheet.width=width;
        if(sheet.height!==height) sheet.height=height;
        const x=width/(2*dpr), y=height/dpr-1.35*unit;
        fire.style.width=width/dpr+'px';
        fire.style.height=height/dpr+'px';
        fire.style.transform='translate3d('+(rect.left+rect.width/2-box.left-x)+'px,'+(rect.top+rect.height/2-box.top-y)+'px,0)';
        fire.style.maskImage='radial-gradient(circle at '+x+'px '+y+'px,transparent '+r*1.04+'px,black '+r*1.25+'px)';
        body.setTransform(dpr,0,0,dpr,0,0);
        body.clearRect(0,0,width/dpr,height/dpr);
        body.translate(x,y);
    }
    function draw() {
        const bounds=canvas.getBoundingClientRect();
        if(!bounds.width || !bounds.height) return;
        fitSurface(bounds);
        const rect=source(), t=elapsed, {on}=look;
        // x,y on the canvas. Every other layer sits on the page, at x,down.
        const x=rect.left-bounds.left+rect.width/2, y=rect.top-followPage(bounds)+rect.height/2, down=y+top;
        ctx.clearRect(0,0,w,h);
        const charge=min(1,kick/.29);
        const snap=sin(PI*charge)*sin(PI*(charge-.38)), flare=sin(PI*charge)**4;
        const radius=rect.width*look.radius;
        const r=radius*(1+.012*sin(17*t)+.21*snap)*on;
        hole(x,rect.top+rect.height/2,radius*1.6*on);
        // The glass closes over the sphere as it shrinks toward 0 or 160%.
        ball.style.setProperty('--glass',1-smooth(on*1.6));
        shade.hidden=halo.hidden=edge.hidden=falloff.hidden=heat.hidden=false;
        shade.style.transform='translate3d('+x+'px,'+down+'px,0) translate(-50%,-50%) scale('+radius*look.shade/200+')';
        shade.style.opacity=look.dark*on;
        halo.style.transform='translate3d('+x+'px,'+down+'px,0) translate(-50%,-50%) scale('+r*look.halo/200+')';
        goldLayer.hidden=look.gold<.01 || !touch.matches;
        ctx.save();
        ctx.translate(x,y);
        if(flare>.01){
            ctx.globalAlpha=flare*.86;
            glow(3.8*r,[[0,'#fff'],[.23,'#ecffff'],[.45,'#57e9ff91'],[1,'#0791ff00']]);
            ctx.globalAlpha=1;
        }
        const density=min(dpr,.76);
        const width=Math.ceil(w*density), height=Math.ceil(h*density);
        if(wind.canvas.width!==width) wind.canvas.width=width;
        if(wind.canvas.height!==height) wind.canvas.height=height;
        wind.setTransform(density,0,0,density,0,0);
        wind.clearRect(0,0,width/density,height/density);
        wind.translate(x,y);
        accents.begin(density);
        [look.breeze,look.gale,look.storm].forEach((share,index)=>{
            if(share*on>.01) drawAuraWind(wind,t,radius,index,max(w,h),accents,0,share*on);
        });
        ctx.drawImage(wind.canvas,-x,-y,width/density,height/density);
        fire.hidden=look.fire*on<.01;
        accents.begin(dpr);
        if(!fire.hidden){
            fitFire(rect,r);
            body.globalAlpha=look.fire*on;
            flames(body,t,radius,1,accents,0,look.blaze,true);
            body.globalAlpha=1;
        }
        if(look.bolts*on>.01){
            ctx.globalAlpha=accents.arcOpacity;
            drawAuraLightning(ctx,t,radius,1,accents,0,look.bolts*on);
            ctx.globalAlpha=1;
        }
        accents.finish(x,y,r,top);
        glow(r*1.82,[[0,'#008fff'],[.51,'#e5ffff'],[.57,'#6ffaff'],[.67,'#08c5ffa1'],[1,'#1562ff00']]);
        if(look.gold>=.01) corona(r,t,true,look.gold*(1+.4*snap),flicker);
        corona(r,t,false,look.rim*(1+.5*snap),flicker);
        const shaded=core?.draw(x,down,r,turns,look.power,1);
        if(!shaded) fallback(r,turns,look.power);
        heat.classList.toggle('ring-only',!shaded);
        heat.style.transform='translate3d('+x+'px,'+down+'px,0) translate(-50%,-50%) scale('+r/100+')';
        edge.style.transform=falloff.style.transform=heat.style.transform;
        if(!goldLayer.hidden) goldLayer.style.transform=heat.style.transform;
        ctx.restore();
    }

    function hole(x,y,r){
        const mask=r ? 'radial-gradient(circle at '+Math.round(x)+'px '+Math.round(y)+'px,transparent '+
            Math.round(r)+'px,#000 '+Math.round(r*1.2)+'px)' : '';
        if(mask!==cut) ink.style.maskImage=cut=mask;
    }
    function clear(){
        ctx.clearRect(0,0,w,h);
        core?.hide();
        accents.clear();
        fire.hidden=shade.hidden=goldLayer.hidden=halo.hidden=edge.hidden=falloff.hidden=heat.hidden=true;
        hole(0,0,0);
        ball.style.setProperty('--glass',1);
    }
    function advance(dt){
        elapsed+=dt;
        turns+=dt*look.spin;
        flicker+=dt*look.rate;
        kick+=dt;
        draw();
    }
    const live=()=>enabled && look.on>.001 && !document.hidden;
    function tick(now) {
        const dt=(now-last)/1000;
        if(dt>0) {
            last=now;
            advance(min(dt,.065));
        }
        raf=requestAnimationFrame(tick);
    }
    function refresh(){
        cancelAnimationFrame(raf);
        raf=0;
        blend();
        if(!live()){
            clear();
            return;
        }
        if(reduced.matches){ elapsed=2.36;turns=4.25;flicker=2.03;kick=1; }
        draw();
        if(!reduced.matches){
            last=performance.now();
            raf=requestAnimationFrame(tick);
        }
    }
    // While the aura runs, the next frame picks up the new position. At either end it stops or starts.
    function turn(to){
        position=to;
        if(reduced.matches || !raf) refresh();
        else{
            blend();
            if(!live()) refresh();
        }
    }
    wheel.addEventListener('dialturn',e=>turn(e.detail));
    wheel.addEventListener('dialtap',()=>{ kick=0; });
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
        staticOnly:false,
        // The dial reports its own position from here on. This is where it opens.
        level(n){
            if(opened) return;
            opened=true;
            turn(n);
        },
        enabled(value){enabled=value;refresh();},
        step(frames){
            cancelAnimationFrame(raf);
            raf=0;
            if(live()) advance(frames/60);
        },
        look:()=>({position,...look})
    };
};
