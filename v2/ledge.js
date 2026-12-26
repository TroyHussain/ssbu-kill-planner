// The dial (or, on the 0 / 50 / 100 / 150 page, the four-orb cylinder) slides along the stage. Its percents orbit the hub upright.
// Ground slopes come from the stage data. The hidden range input keeps the value, the keyboard and screen readers.
(() => {
    // The frame, in game units: air past the ledge, ground below it, and Lucario's full hop (37.62) plus some headroom.
    // Height is drawn squashed so the view stays short.
    // A page can widen the frame (data-frame) to fit a bigger wheel at both ends.
    const [AIR,RIGHT]=(document.body.dataset.frame || '7 53').split(' ').map(Number);
    const REACH=Number(document.body.dataset.reach), TOP=43, GROUND=10;
    // Chart distances, converted once for both the stage cuts and the pointer detent.
    const ROLL_UNITS = 10;
    const rolls = [
        [4.35, ['Lucario']],
        [4.05, ['Ganondorf','Wii Fit Trainer','Donkey Kong','Peach','Daisy','Little Mac']],
        [3.9, ['Bowser','Zero Suit Samus','King K. Rool','Diddy Kong','Bayonetta']],
        [3.8, ['Link','Falco','Mewtwo','Roy','Chrom','Mr. Game & Watch','Meta Knight','Charizard','King Dedede','Shulk','Incineroar']],
        [3.7, ['Pikachu','Luigi','Jigglypuff','Marth','Lucina','Mega Man','Rosalina & Luma','PAC-MAN',
            'Ridley','Mario','Captain Falcon','Sheik','Dr. Mario','R.O.B','Piranha Plant']],
        [3.6, ['Samus','Dark Samus','Kirby','Zelda','Snake','Ivysaur','Sonic','Robin','Ryu','Ken','Corrin']],
        [3.525, ['Pichu','Yoshi','Pit','Dark Pit','Olimar','Greninja','Mii Gunner']],
        [3.425, ['Ness','Lucas','Ike','Palutena','Duck Hunt','Inkling','Joker']],
        [3.25, ['Wario','Wolf','Cloud','Bowser Jr.','Mii Brawler','Simon','Richter','Mii Swordfighter']],
        [3.025, ['Toon Link','Fox','Villager','Isabelle']],
        [2.75, ['Ice Climbers','Young Link','Squirtle']]
    ];
    const rollByName=new Map();
    for(const [value,names] of rolls){
        for(const name of names) rollByName.set(name,Math.round(value*ROLL_UNITS));
    }
    const notches=[...new Set(rollByName.values())];
    // Hazards off, so nothing moves. Platforms near the right ledge, from Data/Stages/ssbustagedata.json: left end x,y, right end x,y.
    // Left out because they end before the frame starts or sit above it: Battlefield's and Yoshi's top ones, Hollow
    // Bastion's, Lylat's middle one and Town & City's center one.
    const PLATFORMS = {
        Battlefield: [[24.8,24.1,59.4,24.1]],
        'Small Battlefield': [[22.7,24.1,57.3,24.1]],
        // With hazards off this one rests over the middle. The data only has its size and height.
        Smashville: [[-23.8,28.8,23.8,28.8]],
        // Town's layout. City's resting spots aren't in the data.
        'Town & City': [[60.6,41.5,99.1,41.5]],
        'Pokémon Stadium 2': [[25.2,27.1,56.1,27.1]],
        'Kalos Pokémon League': [[62.2,30,97.2,30]],
        "Yoshi's Story": [[34,28.5,72.2,28.5]],
        'Lylat Cruise': [[40,23.6,65.8,20.4]],
        'Northern Cave': [[58,24.1,93,24.1]]
    };
    // Stages whose side is a wall instead of an overhang: its face as distance in from the ledge, height
    const WALLS = {
        'Kalos Pokémon League': [[0,-99]],
        "Yoshi's Story": [[0,-8.5],[2.8,-14.9],[2.8,-99]]
    };
    const view=document.getElementById('ledge'), dist=document.getElementById('dist');
    const opponent=document.getElementById('opp'), output=document.getElementById('dOut');
    const stage=document.getElementById('stage'), spot=view.querySelector('.spot');
    const wheel=document.getElementById('pct'), buttons=[...wheel.querySelectorAll('button')];
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const width=AIR+RIGHT;
    const across=d=>(d+AIR)/width*100;
    let floor, height, drawn='', roll, ordinary=output.textContent;

    view.insertAdjacentHTML('afterbegin','<svg class="reach-scene" preserveAspectRatio="none" aria-hidden="true"></svg>'+
        '<div class="reach-marks" aria-hidden="true"></div>');
    const scene=view.querySelector('.reach-scene'), marks=view.querySelector('.reach-marks');

    function drawStage(){
        const name=stage.value, {ledgeX,floorY}=KPCore.stage(name);
        // Every corner of the ground in view, as distance from the ledge
        const corners=[0,RIGHT];
        for(const [a,,b] of KP_DATA.stages[name].floors) for(const x of [a,b]){
            const d=ledgeX-x;
            if(d>.1 && d<RIGHT) corners.push(d);
        }
        corners.sort((a,b)=>a-b);
        floor=d=>floorY(ledgeX-d);
        const bottom=Math.min(...corners.map(floor))-GROUND;
        height=TOP-bottom;
        // SVG y grows downward
        const x=d=>(d+AIR).toFixed(2), y=v=>(TOP-v).toFixed(2);
        const line=(list,drop)=>list.map(d=>x(d)+' '+y(floor(d)-drop));
        // Cut the same Vs out of both the plain and illuminated slab. Sample
        // each lip separately where a slope changes inside the notch.
        const rim=corners.filter(d=>!notches.some(n=>Math.abs(n-d)<=.52)).map(d=>[d,0]);
        const point=([d,drop])=>x(d)+' '+y(floor(d)-drop);
        let light='';
        for(const d of notches){
            const active=d===roll, half=active ? .52 : .36, depth=active ? 1.55 : .82;
            const cut=[[d-half,0],[d,depth],[d+half,0]];
            rim.push(...cut);
            if(active) light='<path class="reach-cut" d="M'+cut.map(point).join('L')+'"/>';
        }
        rim.sort(([a],[b])=>a-b);
        const slab=[...rim.map(point),...line([...corners].reverse(),1.7)].join('L');
        const inner=corners.filter(d=>d>2);
        const wall=WALLS[name]?.map(([d,v])=>[d,Math.max(v,bottom)]);
        const under=wall ? [x(0)+' '+y(floor(0)-1.7),x(RIGHT)+' '+y(floor(RIGHT)-1.7),x(RIGHT)+' '+y(bottom),
            ...wall.map(([d,v])=>x(d)+' '+y(v)).reverse()].join('L') : [x(1.4)+' '+y(floor(1.4)-1.7),...line(inner,1.7),x(RIGHT)+' '+y(bottom),x(9)+' '+y(bottom)].join('L');
        // A wall catches the light down its whole face
        const facet=wall ? [...line(corners,1.7),x(RIGHT)+' '+y(floor(RIGHT)-4.4),x(wall.at(-1)[0]+3)+' '+y(floor(9)-4.4),x(wall.at(-1)[0]+3)+' '+y(bottom),
            ...wall.map(([d,v])=>x(d)+' '+y(v)).reverse()].join('L') : [x(4)+' '+y(floor(4)-1.7),...line(inner.filter(d=>d>4),1.7),x(RIGHT)+' '+y(floor(RIGHT)-3.6),x(13)+' '+y(bottom+2.4)].join('L');
        marks.replaceChildren();
        let plats='';
        for(const [x1,y1,x2,y2] of PLATFORMS[name]||[]){
            const near=ledgeX-x2, far=ledgeX-x1;
            const points=[[near,y2],[far,y1],[far,y1-1.7],[near,y2-1.7]].map(([d,v])=>x(d)+' '+y(v)).join('L');
            plats+='<path class="reach-plat" d="M'+points+'Z"/>';
        }
        for(const d of [10,20,30,40]) mark(d,d,bottom,'reach-tick');
        if(roll!==undefined) mark('ROLL',roll,floor(roll)-1.7,'reach-roll');
        scene.setAttribute('viewBox','0 0 '+width+' '+height);
        scene.innerHTML='<defs><clipPath id="reachDone"><rect x="0" y="0" height="'+height+'"/></clipPath></defs>'+
            '<path fill="#16348c" d="M'+under+'Z"/><path fill="#2a5fc4" d="M'+facet+'Z"/>'+plats+
            '<path fill="#4a86c9" d="M'+slab+'Z"/><path class="reach-done" clip-path="url(#reachDone)" d="M'+slab+'Z"/>'+light;
        drawn=name;
    }
    function mark(text,d,v,kind){
        const el=document.createElement('span');
        el.className=kind;
        el.textContent=text;
        el.style.left=across(d)+'%';
        el.style.top=(TOP-v)/height*100+'%';
        marks.append(el);
    }
    function place(d){
        const sky=(TOP-floor(d))/height;
        spot.style.left=across(d)+'%';
        spot.style.top=sky*100+'%';
        // Leave room above the rim when the ground rises on Lylat and Yoshi's.
        spot.style.setProperty('--room',sky*123+'cqh');
        scene.querySelector('#reachDone rect').setAttribute('width',d+AIR);
        view.classList.toggle('at-edge',d<=0);
        view.classList.toggle('at-end',d>=REACH);
        if(reduced.matches) view.dispatchEvent(new Event('wheelplace'));
    }
    let drag=null;
    function sync(){
        const next=rollByName.get(opponent.value);
        if(drawn!==stage.value || roll!==next){
            roll=next;
            drawStage();
        }
        const parked=+dist.value===roll;
        view.classList.toggle('at-roll',parked);
        const text=parked?roll+' units · ledge roll':ordinary;
        if(output.textContent!==text) output.textContent=text;
        dist.setAttribute('aria-valuetext',text);
        if(drag?.axis!=='slide') place(+dist.value);
    }
    function choose(d){
        const value=String(Math.round(d));
        if(value===dist.value) return;
        dist.value=value;
        dist.dispatchEvent(new Event('input',{bubbles:true}));
    }
    function reached(e){
        const box=view.getBoundingClientRect();
        const d=(e.clientX-drag.grip-box.left-view.clientLeft)/view.clientWidth*width-AIR;
        if(roll!==undefined && roll<=REACH && Math.abs(d-roll)<=.9+1e-9) return roll;
        return Math.min(REACH,Math.max(0,d));
    }

    // Angles start at six o'clock and increase clockwise. One step is one chamber.
    const count=buttons.length, step=2*Math.PI/count;
    // The one-ball page: the ball stays in the slot at six o'clock, and the percents ride the ring through it.
    const dial=document.getElementById('ball');
    if(dial) wheel.querySelector('.cuts').innerHTML=buttons.map(()=>'<path d="M47.3 100.3 50 95.2 52.7 100.3Z"/>').join('');
    const cuts=dial && [...wheel.querySelectorAll('.cuts path')];
    // The ball needs more room than a number, so the others bunch up: one step away sits at 60 degrees, then every 40.
    const spread=u=>u+.21066*Math.sin(u)+.08727*Math.sin(2*u)+.03613*Math.sin(3*u);
    function unspread(b){
        let u=b;
        for(let i=0;i<6;i++) u-=(spread(u)-b)/(1+.21066*Math.cos(u)+.17453*Math.cos(2*u)+.10839*Math.cos(3*u));
        return u;
    }
    // The orb always comes to rest in the slot; the shared controller sets the percent.
    function stop(index){
        load(index);
        wheel.dispatchEvent(new CustomEvent('chamber',{detail:{index}}));
    }
    const selected=()=>buttons.findIndex(b=>b.matches('[aria-pressed=true]'));
    const shortest=a=>Math.atan2(Math.sin(a),Math.cos(a));
    let angle=-selected()*step, frame=0;
    function pose(a){
        angle=a;
        wheel.style.setProperty('--turn',a+'rad');
        if(dial){
            poseDial(a);
            return;
        }
        buttons.forEach((button,i)=>{
            const phase=a+i*step, x=-Math.sin(phase), y=Math.cos(phase);
            const scale=.72+.28*Math.max(0,y);
            // Orbit = 30% of the cylinder, or 75% of a full button.
            button.style.transform='translate(-50%,-50%) translate('+x*75+'%,'+y*75+'%) scale('+scale+')';
            const center=(50+x*30)+'% '+(50+y*30)+'%';
            if(button.matches('[aria-pressed=true]')) wheel.style.setProperty('--light',center);
        });
    }
    const wrap=i=>(i%count+count)%count;
    function poseDial(a){
        const at=-a/step, near=wrap(Math.round(at));
        buttons.forEach((button,i)=>{
            const off=shortest(a+i*step), place=spread(off);
            // 0 out on the ring, 1 inside the ball
            const part=Math.max(0,1-Math.abs(off)/step), into=part*part*(3-2*part), orbit=93-16*into;
            button.style.transform='translate(-50%,-50%) translate('+-Math.sin(place)*orbit+'%,'+Math.cos(place)*orbit+'%) scale('+(.54+.46*into)+')';
            button.style.setProperty('--in',into);
            button.classList.toggle('near',i===near);
            cuts[i].classList.toggle('near',i===near);
            cuts[i].setAttribute('transform','rotate('+place*180/Math.PI+' 50 50)');
        });
        // The ball's shape follows the exact position. The numbers change as each percent passes the middle.
        wheel.dispatchEvent(new CustomEvent('dialturn',{detail:wrap(at)}));
        if(drag?.axis==='spin' && near!==selected()) wheel.dispatchEvent(new CustomEvent('chamber',{detail:{index:near}}));
    }
    // Turning sticks a little at each stop, the way a notched dial does.
    function goal(){
        if(!dial) return drag.target;
        const at=drag.target/step, stop=Math.round(at), off=at-stop;
        return (stop+Math.sign(off)*.5*Math.abs(2*off)**1.7)*step;
    }
    function load(i){
        cancelAnimationFrame(frame);
        const start=angle, delta=shortest(-i*step-start);
        if(reduced.matches || Math.abs(delta)<.001){
            pose(-i*step);
            return;
        }
        const begin=performance.now(), duration=dial ? 200+90*Math.abs(delta/step) : 280;
        function tick(now){
            const t=Math.min(1,(now-begin)/duration);
            pose(start+delta*(1-(1-t)**3));
            if(t<1 && !reduced.matches) frame=requestAnimationFrame(tick);
            else pose(-i*step);
        }
        frame=requestAnimationFrame(tick);
    }
    let suppress=false;
    view.addEventListener('click',e=>{
        // Keyboard activation and the snap's own button.click() have zero detail.
        if(suppress && e.detail){
            e.stopPropagation();
            e.preventDefault();
        }
    },true);
    wheel.addEventListener('click',e=>{
        const i=buttons.indexOf(e.target.closest('button'));
        if(dial && i<0){
            // The ball replays its pulse. Anywhere on the wheel counts as the closest percent.
            if(dial.contains(e.target)) wheel.dispatchEvent(new Event('dialtap'));
            else{
                const box=wheel.getBoundingClientRect();
                const a=Math.atan2(box.left+box.width/2-e.clientX,e.clientY-box.top-box.height/2);
                buttons[wrap(Math.round((unspread(a)-angle)/step))].click();
            }
            return;
        }
        if(i<0) return;
        wheel.classList.add('used');
        load(i);
    });

    function bearing(e){
        if(Math.hypot(e.clientX-drag.cx,e.clientY-drag.cy)<drag.deadZone) return null;
        const at=Math.atan2(drag.cx-e.clientX,e.clientY-drag.cy);
        // Undo the bunching, so a percent stays under the finger that turns it.
        return dial ? unspread(at) : at;
    }
    function follow(){
        frame=0;
        const to=goal(), delta=shortest(to-angle);
        if(Math.abs(delta)<.001 || reduced.matches){
            pose(to);
            return;
        }
        pose(angle+delta*.28);
        frame=requestAnimationFrame(follow);
    }
    function axis(dx,dy){
        if(!drag.held) return dx>=dy?'slide':'scroll';
        if(drag.chamber==='top') return 'spin';
        if(drag.chamber==='ball') return 'slide';
        if(drag.chamber==='side') return dx>2*dy?'slide':'spin';
        return dx>=dy?'slide':'spin';
    }
    view.addEventListener('pointerdown',e=>{
        if(e.button || drag || !e.isPrimary) return;
        suppress=false;
        const held=wheel.contains(e.target), box=wheel.getBoundingClientRect();
        const cx=box.left+box.width/2, cy=box.top+box.height/2;
        const i=buttons.indexOf(e.target.closest('button'));
        // Use the chamber's current position, even during a tap animation.
        const y=i<0?1:Math.cos(angle+i*step);
        const chamber=dial ? Math.hypot(e.clientX-cx,e.clientY-cy-box.height*.3)>box.width*.2 ? 'top' : 'ball' : y<-Math.SQRT1_2?'top':y<Math.SQRT1_2?'side':'loaded';
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx,cy,held,chamber,
            grip:held?e.clientX-cx:0,deadZone:box.width/8};
        drag.last=bearing(e);
        // Keep native button clicks for taps. Capture the stage even if the mouse leaves it.
        if(!held) view.setPointerCapture(e.pointerId);
    });
    function move(e){
        if(drag?.id!==e.pointerId) return;
        if(!drag.axis){
            const dx=Math.abs(e.clientX-drag.x), dy=Math.abs(e.clientY-drag.y);
            if(Math.hypot(dx,dy)<8) return;
            drag.axis=axis(dx,dy);
            suppress=true;
            if(drag.axis==='scroll') return;
            if(e.type==='pointermove') view.setPointerCapture(e.pointerId);
            view.classList.add('dragging');
            wheel.classList.add('used');
            if(drag.axis==='spin'){
                view.classList.add('spinning');
                cancelAnimationFrame(frame);
                frame=0;
                drag.target=angle;
            }
        }
        if(drag.axis==='slide'){
            const d=reached(e);
            place(d);
            choose(d);
        }else if(drag.axis==='spin'){
            const next=bearing(e);
            if(next===null) return;
            if(drag.last!==null) drag.target+=shortest(next-drag.last);
            drag.last=next;
            if(reduced.matches) pose(goal());
            else if(!frame) frame=requestAnimationFrame(follow);
        }
    }
    function end(e){
        if(drag?.id!==e.pointerId) return;
        if(e.type==='pointerup' && drag.axis!=='scroll') move(e);
        const {axis,held,target}=drag;
        if(e.type==='pointerup' && !axis && !held) choose(reached(e));
        drag=null;
        view.classList.remove('dragging','spinning');
        if(axis==='spin'){
            if(e.type==='pointerup'){
                // A fast release can be a chamber or two ahead of the animation.
                const index=wrap(Math.round(-target/step)), loaded=buttons[index];
                stop(index);
                if(e.pointerType==='mouse') loaded.focus({preventScroll:true,focusVisible:false});
            }else load(selected());
        }else if(axis==='slide' || (!held && !axis)){
            if(e.pointerType==='mouse') dist.focus({preventScroll:true,focusVisible:false});
            sync();
        }
    }
    view.addEventListener('pointermove',move);
    view.addEventListener('pointerup',end);
    view.addEventListener('pointercancel',end);
    // Touch also reports lost capture on the original button when the view takes over.
    view.addEventListener('lostpointercapture',e=>{ if(e.target===view) end(e); });

    // The shared controller supplies the ordinary distance wording on each range change.
    document.addEventListener('spotchange',()=>{
        ordinary=output.textContent;
        sync();
    });
    opponent.addEventListener('change',sync);
    if(dial) wheel.addEventListener('keydown',e=>{
        const by={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];
        if(!by) return;
        e.preventDefault();
        const next=buttons[wrap(selected()+by)];
        next.click();
        next.focus({preventScroll:true});
    });
    pose(angle);
    sync();
})();
