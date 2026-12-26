// Short, paired brush strokes pulled into the sphere. This renderer has no
// particle history: the same charge time gives the same pose at any frame rate.
const drawAuraWind = (() => {
    const {PI, sin, cos, min, max, floor, hypot, abs} = Math;
    const smooth = x => { x = max(0,min(1,x)); return x*x*(3-2*x); };

    // Each path is a cubic from (1,0) in the air to (0,0) in the orb.
    // These handles describe the silhouette in the plane of the incoming gust.
    const hook   = [1.07, .62, .16, .58]; // wraps around the far side
    const bow    = [ .78, .43, .30, .32];
    const curl   = [1.05, .51, .39,-.22]; // blue crest folding back over itself
    const wave   = [ .66,-.44, .51, .34];
    const scythe = [ .90, .65, .38, .04];
    const slash  = [ .73, .19, .35, .045];
    const whip   = [ .46,-.24, .36, .23];

    // Stroke recipes. Each row describes a separate tine of the brush:
    // start/end along the gust, offset at each end, bow, half-width, color slot.
    const plume = [
        [.04,1, -.52,0, .48,.83,0],
        [  0,.91,1.14,0,-.26,.43,0],
        [.17,1,-1.56,0, .49,.28,0],
        [.17,1,  .65,0,-.29,.42,1],
        [.27,.98,-1.31,0, .36,.21,1],
        [.05,.74,1.56,.22,-.15,.082,2],
        [.12,.83,-2.02,-.26,.52,.092,0]
    ];
    const surge = [
        [.02,1,  .5,0,-.24,.75,0],
        [.19,.88,-1.33,0,.41,.54,0],
        [.12,1, 1.70,0,-.53,.19,0],
        [  0,.94,-.62,.12,.63,.34,1],
        [.23,.96,-1.98,0,.50,.11,1],
        [.29,1,  1.66,0,-.61,.09,2]
    ];
    const fork = [
        [  0,1, -.92,0, .39,.78,0],
        [.12,.94,1.39,0,-.60,.46,0],
        [.28,1, 1.94,0,-.12,.15,1],
        [.03,.76,-1.58,-.31, .18,.085,1]
    ];
    const blade = [
        [.04,1, -.32,0, .21,.88,0],
        [  0,.88,1.42,0,-.04,.25,1],
        [.37,1,-1.24,0,-.12,.13,1]
    ];
    const thread = [[0,1,0,0,0,1,0]];

    // Follow the centerline's normal, so forks stay swept back even on a
    // hairpin. Share the sampled centerline between all the tines of a gust.
    const N=40;
    const axis = new Float32Array((N+1)*4);
    function trace(path, reach, tail, head, bend) {
        const [x1,y1,x2,y2]=path;
        for(let i=0;i<=N;i++){
            const u=tail+(head-tail)*i/N, v=1-u;
            const x=v*(v*v+3*u*(v*x1+u*x2));
            const y=3*u*v*(v*y1+u*y2)*bend;
            const dx=v*v*(x1-1)+2*u*v*(x2-x1)-u*u*x2;
            const dy=(v*v*y1+2*u*v*(y2-y1)-u*u*y2)*bend;
            const length=max(.0001,hypot(dx,dy));
            const k=i*4;
            axis[k]=reach*x; axis[k+1]=reach*y;
            axis[k+2]=-dy/length; axis[k+3]=dx/length;
        }
    }
    function paint(ctx,recipe,width,palette,drift,accents) {
        const blue=recipe===plume || recipe===surge;
        for(const stroke of recipe){
            const [from,to,back,front,bow,size,ink]=stroke;
            // Cover the whole leading brush with the gain map. A second,
            // narrower strip reads as a hard seam against the bright peaks.
            const wash=stroke===recipe[0] && recipe!==thread && width>1 ? [] : null;
            const first=Math.round(from*N), last=Math.round(to*N);
            ctx.beginPath();
            for(const side of [1,-1]){
                for(let j=0;j<=last-first;j++){
                    const i=side>0?first+j:last-j;
                    const u=(i-first)/(last-first), v=1-u;
                    // Let the cobalt edge ripple forward through the brush.
                    // Each split has a different phase, and meets at the tip.
                    const wave=blue ? .68*sin(8*u-drift+back)*v : 0;
                    const mid=back*v+front*u+bow*4*u*v+.34*wave;
                    // Weight the outer third. Give the leading edge a long point.
                    const profile=recipe===thread ? 4*u*v : 6.75*u*v*v;
                    const offset=width*(mid+side*size*profile*(1+.32*wave));
                    const k=i*4;
                    const x=axis[k]+offset*axis[k+2], y=axis[k+1]+offset*axis[k+3];
                    ctx.lineTo(x,y);
                    if(wash && (j%2===0 || j===last-first)) wash.push(x,y);
                }
            }
            ctx.closePath();
            if(wash){
                accents.polygon(ctx,blue?'plasma':'ice',wash);
                if(!blue) accents.head(ctx,axis,4*N);
            }
            ctx.fillStyle=palette[ink];
            ctx.fill();
        }
    }

    function gust(ctx,age,path,brush,angle,bend,reach,width,alpha,blur,accents) {
        if(age<=0 || age>=1) return;
        // The head accelerates into the core first. The trailing edge hangs
        // in midair, then snaps through the rim. No permanent line to the orb.
        const head=min(1,age*(1.27+age*1.1));
        const tail=max(0,(age-.12)/.88)**2.62;
        const open=smooth(age/.24)*(1-smooth((age-.68)/.32));
        trace(path,reach,tail,head,bend);
        const extent=hypot(axis[0]-axis[4*N],axis[1]-axis[4*N+1]);
        ctx.save();
        ctx.rotate(angle);
        ctx.globalAlpha*=alpha*smooth(age/.18);
        const blue=brush===plume || brush===surge, thin=brush===thread;
        const g=ctx.createLinearGradient(axis[0],axis[1],axis[4*N],axis[4*N+1]);
        g.addColorStop(0,thin?'#53f6ff00':blue?'#304eed44':'#95bfff33');
        g.addColorStop(.26,thin?'#35ffeebb':blue?'#2479fffa':'#b9ddffda');
        g.addColorStop(.72,thin?'#67fff7':blue?'#21ceff':'#f2fcff');
        g.addColorStop(1,thin?'#83ffff22':blue?'#75efff':'#ffffff');
        // A localized glow follows the head as it is swallowed. Keep
        // its light behind the rim, clear of the percentage label.
        if(!thin && age>.39 && age<.79){
            const x=axis[30*4],y=axis[30*4+1];
            const glow=ctx.createRadialGradient(x,y,0,x,y,width*3.4);
            glow.addColorStop(0,blue?'#15dbffab':'#defdffa6');
            glow.addColorStop(1,'#008fff00');
            ctx.save();
            ctx.globalAlpha*=sin(PI*(age-.39)/.4);
            ctx.fillStyle=glow;
            ctx.fillRect(x-width*3.4,y-width*3.4,width*6.8,width*6.8);
            ctx.restore();
        }
        ctx.shadowBlur=blur;
        ctx.shadowColor=thin?'#28ffeca6':blue?'#0053ffcc':'#49b5ff88';
        let highlight='#e3f6ffd6';
        if(blue){
            highlight=ctx.createLinearGradient(axis[0],axis[1],axis[4*N],axis[4*N+1]);
            highlight.addColorStop(0,'#0040ff22');
            highlight.addColorStop(.44,'#39bdffdd');
            highlight.addColorStop(.82,'#6de6ff');
            highlight.addColorStop(1,'#93faff');
        }
        paint(ctx,brush,min(width*open,extent*.133),[g,highlight,'#2979ffca'],age*9+angle,accents);
        ctx.restore();
    }

    // Interleave paired pulls across the core with detached curls. The two
    // sides of a pair arrive a few frames apart and turn together. Successive
    // pairs strike on different axes instead of spinning a fixed set of rays.
    const bluePaths=[wave,curl,scythe,whip,curl,bow];
    const whitePaths=[slash,hook,bow,slash,scythe,hook,slash];
    // Keep the natural cadence for seven frames. Then close the emitter
    // and let even the slowest plume finish its entire flight at full reach.
    const cutoff=7/60, releaseDuration=30/60;
    // share (0 to 1) is how many of this charge's strokes to draw. The dial mixes two charges by handing over their
    // strokes one at a time; a stroke at the margin is drawn slimmer and fainter.
    function draw(ctx,seconds,r,index,viewport,accents,release=0,share=1) {
        const amount=(id,kind)=>share>=1 ? 1 : smooth((share*1.3-abs(sin(id*12.99+kind*4.1)*437.5)%1)/.3);
        const full=index===2, light=index===0;
        const rate=full ? 1 : light ? .67 : .78, time=(seconds+min(release,cutoff))*rate;
        const coastTime=max(0,release-cutoff);
        const progress=coastTime/(releaseDuration-cutoff);
        const travel=coastTime*rate*(1-progress)+.375*progress*progress;
        function coast(age,life) {
            return age<=0 ? age : age+travel/life;
        }
        const reach=full ? min(8.65*r,max(6.9*r,viewport*.52)) : (light?4.6:4.65)*r;
        const scale=r*(full ? 1 : light ? .51 : .72);
        const blur=ctx.getTransform().a*scale;
        const onset=1+.32*(1-smooth(time/.33));
        const opacity=full ? 1 : .98;

        // Positive canvas y points down. Spread the breeze across the open
        // half of the wheel and let a few strokes skim above the horizontal.
        // The light breeze walks its strokes clockwise through that fan, the way the core spins.
        function bearing(angle,id,turn=0){
            if(light) return PI*.5+1.84*(2*(angle/(2*PI)%1)-1)+turn;
            angle+=turn;
            if(!full && id%3===0 && sin(angle)<0) return -angle;
            return angle;
        }
        function curve(angle,bend){
            return light ? Math.abs(bend) : bend;
        }
        function pair(id,age,life,path,style,angle,bend,length,size,part) {
            for(let side=0;side<(light?1:2);side++){
                const u=coast(age-side*.067,life);
                const turn=.37*u*bend;
                const direction=bearing(angle+side*(PI+.09*sin(id*4.8)),id,light ? Math.abs(turn) : turn);
                gust(ctx,u,path,style,direction,curve(direction,bend*(1+.12*side)),reach*length*(1-.09*side),
                    scale*size*onset*part,opacity*part,blur*(style===plume || style===surge ? .18 : .12),accents);
            }
        }
        // Curved teal filaments skim the outside of the much wider pulls.
        const fine=full || light ? .16 : .2;
        for(let i=floor(time/fine);i>=0 && time-i*fine<.4;i--){
            const age=(time-i*fine)/.36, part=amount(i,1);
            if(!part) continue;
            const angle=bearing(3.04+i*2.31,i,.36*coast(age,.36));
            gust(ctx,coast(age,.36),i%2?hook:bow,thread,angle,curve(angle,1.22),reach*.86,scale*.033*part,.96*part,blur*.09,accents);
            if(full) gust(ctx,coast(age-.09,.36),bow,thread,angle+PI,1,reach*.79,scale*.026*part,.9*part,blur*.09,accents);
        }
        const blue=full ? .159 : light ? .27 : .195;
        for(let i=floor(time/blue);i>=0 && time-i*blue<.44;i--){
            const life=.337+.036*cos(i*3.3), age=(time-i*blue)/life, part=amount(i,2);
            if(part) pair(i,age,life,bluePaths[i%bluePaths.length],i%2 ? surge : plume,3.06+i*.87+.23*sin(i*2.8),
                .93+.25*sin(i*3.9),.8+.145*cos(i*2.6),.48+.12*cos(i*3.1),part);
        }
        // A deep blue hook turns through the gap left by each second pair.
        if(full){
            const spacing=.252;
            for(let i=floor(time/spacing);i>=0 && time-i*spacing<.42;i--){
                const age=(time-i*spacing)/.334-.16, part=amount(i,3);
                if(!part) continue;
                const a=3.36+.66*sin(i*1.96)-.39*coast(age,.334);
                gust(ctx,coast(age,.334),hook,surge,a,-1.05,reach*.68,scale*.35*part,.96*part,blur*.16,accents);
                gust(ctx,coast(age-.07,.334),hook,thread,a-.05,-1.22,reach*.73,scale*.031*part,.9*part,blur*.075,accents);
            }
        }
        const white=full ? .115 : light ? .105 : .15;
        for(let i=floor(time/white);i>=0 && time-i*white<.41;i--){
            const life=(light?.295:.266)+.046*sin(i*2.7), age=(time-i*white)/life, part=amount(i,4);
            if(!part) continue;
            const path=whitePaths[i%whitePaths.length], wide=!light && (path===slash || path===scythe);
            pair(i,age,life,path,wide?fork:blade,3.64+i*1.18+.26*sin(i*.95),
                i%3===1?-1:1,.96+.19*sin(i*3.8),wide ? .265 : light ? .19 : .151,part);
            // A shorter cut crosses the previous blue pull diagonally, then
            // folds across its own partner. The two sides are slightly offset.
            if(full && i%3!==2){
                const tilt=3.32+.61*sin(i*2.15);
                const lag=age-.21;
                gust(ctx,coast(lag,life),wide?bow:whip,blade,tilt-.26*coast(lag,life),-.94,reach*.72,scale*.139*part,.98*part,blur*.1,accents);
                gust(ctx,coast(lag-.04,life),wide?bow:whip,blade,tilt+PI-.21*coast(lag,life),-1.14,reach*.63,scale*.11*part,.9*part,blur*.1,accents);
            }
        }
        // A final offset pair takes the open diagonals past the selectors.
        // Stagger their arrivals so the last curve reads after the core closes,
        // even when the tap lands between two widely spaced 50% gusts.
        if(release>0){
            const a=(release-5/60)/(releaseDuration-8/60);
            const b=(release-cutoff)/(releaseDuration-cutoff);
            gust(ctx,a,scythe,blade,(light?-.19:5.58)+.36*a,-.9,reach*.77,scale*.18,.98,blur*.11,accents);
            gust(ctx,b,bow,surge,2.77+.36*b,-1,reach*.78,scale*.31,1,blur*.16,accents);
        }
    }
    draw.releaseDuration=releaseDuration;
    return draw;
})();
