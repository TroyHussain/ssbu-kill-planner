// At the two higher charges, tongues of plasma tear away from the rim. Bake a short
// sequence of distorted density fields once so each burst is just a blit.
function createAuraFlames() {
    const size = 64, frames = 36;
    const {sin, cos, floor, min, max} = Math;
    let atlas, heatMask, silverMask;
    function bake() {
        const sheet = document.createElement('canvas');
        sheet.width = size * frames;
        sheet.height = size;
        const ctx = sheet.getContext('2d');
        const pixels = ctx.createImageData(sheet.width, size);
        const mask = ctx.createImageData(sheet.width, size);
        const core = ctx.createImageData(sheet.width, size);

        // A tile of turbulence shared by the moving flame front and its curls.
        const tile = new Float32Array(128 * 128);
        let seed = 2831;
        for (let i = 0; i < tile.length; i++) {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            tile[i] = seed / 4294967296 - .5;
        }
        function sample(x,y) {
            const i = floor(x), j = floor(y);
            const left = i & 127, right = (i+1) & 127;
            const top = (j & 127) * 128, bottom = ((j+1) & 127) * 128;
            const u = x-i, v = y-j;
            return (tile[top+left]*(1-u) + tile[top+right]*u)*(1-v)
                 + (tile[bottom+left]*(1-u) + tile[bottom+right]*u)*v;
        }
        for (let frame = 0; frame < frames; frame++) {
            const age = frame / (frames-1);
            for (let j = 0; j < size; j++) {
                const y = 2*j/size-1;
                for (let i = 0; i < size; i++) {
                    const x = 2*i/size-1, d = x*x + y*y;
                    if (d >= 1) continue;
                    const u = 4*x, v = 4*y + 6*age;
                    const dx = sample(u+34, v+21);
                    const dy = sample(u+12, v+49);
                    // Shear the contour as it rises, opening gaps as it cools.
                    const swirl = sample(u+dx*1.9, v+dy*1.9-age*3)
                                + .53*sample(2*u+dy,2*v+dx)
                                + .22*sample(4*u,4*v);
                    const heat = max(0, 1 - 1.9*d - age*1.02 + swirl*.91);
                    const pos = 4*(j*sheet.width + frame*size + i);
                    mask.data[pos+3]=min(1,3*(1-d))*max(0,heat-.17)*500;
                    core.data[pos+3]=max(0,heat-.72)*1500;
                    // Indigo folds make the hottest turquoise tongues legible
                    // even where the northern lights run through the flame.
                    pixels.data[pos]   = 8 + max(0,heat-.75)*245;
                    pixels.data[pos+1] = 41 + heat*330 + heat*heat*100;
                    pixels.data[pos+2] = 176 + heat*360;
                    pixels.data[pos+3] = min(1,3*(1-d)) * min(255,heat*960 + 53*(1-d)*(1-age));
                }
            }
        }
        ctx.putImageData(core,0,0);
        silverMask=sheet.toDataURL();
        ctx.putImageData(mask,0,0);
        heatMask=sheet.toDataURL();
        ctx.putImageData(pixels,0,0);
        return sheet;
    }

    // full is true or false for a whole charge. The dial passes a number between 0 and 1 (and the lift that suits its
    // centered ball): the extra tongues fade in while the others keep their places and grow.
    return function drawFlames(ctx,t,r,attack,accents,release,full,wheel,lifted=1) {
        const between=typeof full==='number', grow=between ? full : full?1:0;
        if (!atlas) atlas = bake();
        // Deterministic birth times keep the reduced-motion pose reproducible.
        const time = t * 9.6, newest=floor((t-release)*9.6);
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        const strength = ctx.globalAlpha;
        for (let i = 0; i < 5; i++) {
            const id = newest-i;
            const a = (time-id)/5;
            if ((!full && id%2) || a>=1 || attack+release < a*5/9.6) continue;
            const sweep = !wheel && id%3 === 0;
            const side = sweep || (between ? (id>>1)%2 : id%(wheel && !full ? 4 : 2))===0 ? -1 : 1;
            const lean = .55 + .49*sin(id*3.79);
            let x,y;
            if(wheel){
                // From the bottom chamber the hub is 1.34 radii up. Splay
                // the tips either side of the top orb as they climb past it.
                x = side*(.25+lean*a*1.45+.18*sin(9*a+id));
                // Let the highest tongues linger above the steel as they cool.
                const lift = 2.72+grow*(2.23-1.55*a*a);
                y = -1-a*lifted*(lift+.65*cos(id*6.92));
            }else{
                x = sweep ? -.6 - 4.4*a : side*((.75 + a*2.65)*lean + a*.33*sin(a*9+id));
                y = sweep ? -.69 - .9*a - a*a*.86 + .13*sin(11*a+id) : -.58 - a*(3.66+.66*cos(id*6.92));
            }
            const width = r*(.78+.22*grow)*(1.7+.32*sin(id*4.23)+.51*sin(a*Math.PI));
            const frame = min(frames-1,floor(a*frames));
            ctx.save();
            ctx.translate(x*r,y*r);
            ctx.rotate(sweep ? -1.13 : side*(lean*(wheel?.32:.69)+.26*cos(id+a*8)));
            ctx.scale(side,1);
            ctx.globalAlpha = strength*(between && id%2 ? full : 1)*min(1,8*a,5*(1-a));
            ctx.drawImage(atlas,frame*size,0,size,size,-width*.5,-width*.65,width,width*1.3);
            // A fifth of a lifetime is one birth interval. Only one young
            // tongue can expose its hottest flecks at a time.
            if(a>.08 && a<.28) accents.flame(ctx,silverMask,frame,frames,width,sin((a-.08)*5*Math.PI));
            if(a<.8) accents.flame(ctx,heatMask,frame,frames,width);
            // A trailing tongue lingers near the source while the head
            // rises. Its connection thins and disappears before the tip.
            if (a < .64) {
                const tail = min(frames-1,frame+5);
                ctx.globalAlpha *= .8*(1-a/.64);
                ctx.drawImage(atlas,tail*size,0,size,size,
                    width*(-.35+.11*sin(id)),width*.06,width*.68,width*1.22);
            }
            ctx.restore();
        }
        ctx.restore();
    };
}
