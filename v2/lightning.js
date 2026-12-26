// Short discharges rooted at the rim. t and attack are in seconds.
// The same arc bends, extends and breaks apart throughout its lifetime.
// share (0 to 1) is how many of the discharges to draw. The dial brings them in one by one.
function drawAuraLightning(ctx, t, r, attack, accents, release, share=1) {
    const { sin, cos, PI, floor, min, max } = Math;
    const smooth = v => {
        const u = min(1, max(0, v));
        return u*u*(3-2*u);
    };
    const spacing = .101;
    const clock = t + .07;
    const newest = floor((clock-release) / spacing);
    // Favor the open space above and to the left of the 100% button.
    const bearings = [3.51, 2.84, 4.29, 3.66, 5.15, 2.71, 1.96, 3.46, 4.8];
    const blur = ctx.getTransform().a * r;
    ctx.save();
    ctx.scale(r, r);
    ctx.globalAlpha *= smooth(attack / .12);
    for (let id = max(0, newest - 2); id <= newest; id++) {
        const seed = id * 2.39996;
        const age = (clock - id * spacing) / (.244 + .034 * sin(seed));
        if (age >= 1) continue;
        const part = share>=1 ? 1 : smooth((share*1.3 - Math.abs(sin(id*12.99+1.7)*437.5)%1)/.3);
        if (!part) continue;
        const intensity = part * smooth(age / .25) * smooth((1 - age) / .53);
        const extent = 3.6 + .84 * sin(seed * 2.1);
        const bend = .35 * cos(seed * 1.7);
        const head = .08 + .92 * smooth(age / .68);
        const tail = .76 * smooth((age - .34) / .66);
        ctx.save();
        ctx.rotate(bearings[id % bearings.length] + .115*sin(seed) + (age-.5)*bend);
        ctx.globalAlpha *= intensity;

        // A broad bow with a few shifting elbows. The intermediate controls
        // travel continuously rather than picking a new path on every frame.
        const nodes = [];
        for (let k = 0; k <= 7; k++) {
            const u = k / 7;
            const wave = 1.64*k + seed - age*4.8;
            const x = .85 + extent*u + .09*sin(wave);
            const y = sin(u*PI)*bend + .29*sin(wave) + .095*cos(k*3.1 + seed + age*6);
            nodes.push({x, y});
        }
        const points = [];
        for (let k = 0; k < 7; k++) {
            const a = nodes[k], b = nodes[k+1];
            for (let j = 0; j < 5; j++) {
                const f = j/5, u = (k+f)/7;
                const taper = smooth((head-u)/.18) * smooth((u-tail)/.12);
                // As the root fades a small fragment tears off near the tip.
                const split = smooth((age-.4)/.2) * smooth(1-Math.abs(u-.73)/.1);
                const width = (.085 + .037*sin(19*u+seed-9*age)) * taper * (1-split);
                points.push({x:a.x+(b.x-a.x)*f, y:a.y+(b.y-a.y)*f, width});
            }
        }
        points.push({...nodes[7], width:0});

        function ribbon(size, color) {
            ctx.beginPath();
            for (const sign of [-1, 1]) {
                for (let i = 0; i < points.length; i++) {
                    const k = sign < 0 ? i : points.length - 1 - i;
                    const p = points[k], next = points[k-sign] || p;
                    const y = p.y + sign*size*p.width;
                    ctx.quadraticCurveTo(p.x, y, (p.x+next.x)/2, (y+next.y+sign*size*next.width)/2);
                }
            }
            ctx.closePath();
            ctx.fillStyle = color;
            ctx.fill();
        }
        ctx.shadowColor = '#5b0aff';
        ctx.shadowBlur = blur * .26;
        ribbon(1.82, '#5a12e6ce');
        ctx.shadowColor = '#d54aff';
        ctx.shadowBlur = blur * .11;
        ribbon(1.14, '#d560fffe');
        ctx.shadowBlur = 0;
        ribbon(.58, '#ffd7ff');
        const core=[];
        for(const side of [-1,1]){
            for(let i=0;i<points.length;i++){
                const p=points[side<0 ? i : points.length-1-i];
                core.push(p.x,p.y+side*.44*p.width*ctx.globalAlpha);
            }
        }
        accents.polygon(ctx,'arc',core);
        ctx.restore();
    }
    ctx.restore();
}
