// The three gain-map images share the canvas strokes' coordinates. Only the
// narrow ridges use HDR. The saturated edges and soft shadows stay on canvas.
function createAuraAccents(canvas) {
    // Soften the canvas brushes and their HDR ridges together. The flame
    // masks share the plasma image but keep their own brightness.
    const windOpacity=.78, arcOpacity=.8;
    const group=document.createElement('div');
    group.className='aura-accent';
    group.hidden=true;
    group.setAttribute('aria-hidden','true');
    canvas.after(group);
    const clips = {};
    const layers = {};
    for (const name of ['ice','plasma','arc']) {
        const img=document.createElement('img');
        img.className='aura-ridge';
        img.style.opacity=name==='arc' ? arcOpacity : windOpacity;
        img.alt='';
        img.hidden=true;
        img.src=new URL('aurora-'+name+'.jpg',assetBase).href;
        group.append(img);
        layers[name]=img;
        clips[name]='';
    }

    // Collect each colour in a single path, even when several waves overlap.
    // Project the local coordinates through the same rotation as the brush.
    let dpr=1;
    function polygon(ctx,name,points) {
        if (points.length<6) return;
        const {a,b,c,d,e,f}=ctx.getTransform();
        let path='M';
        for(let i=0;i<points.length;i+=2){
            const x=points[i],y=points[i+1];
            path+=((a*x+c*y+e)/dpr).toFixed(1)+' '+((b*x+d*y+f)/dpr).toFixed(1)+' ';
        }
        clips[name]+=path+'Z';
    }
    // Reuse the flame atlas as a soft alpha mask on the cyan gain map.
    // A transformed 64px tile covers the same bounds as drawImage.
    const fire=[];
    let used=0;
    function flame(ctx,mask,frame,frames,width) {
        if(!fire[used]){
            const img=document.createElement('img');
            img.alt='';
            img.src=layers.plasma.src;
            img.className='aura-ember';
            img.style.maskImage='url('+mask+')';
            img.style.maskSize=frames*100+'% 100%';
            group.append(img);
            fire.push(img);
        }
        const img=fire[used++];
        const transform=ctx.getTransform().translate(-width*.5,-width*.65).scale(width/64,width*1.3/64);
        const {a,b,c,d,e,f}=transform;
        img.hidden=false;
        img.style.opacity=ctx.globalAlpha;
        img.style.transform='matrix('+[a,b,c,d,e,f].map(n=>n/dpr).join(',')+')';
        img.style.maskPosition=100*frame/(frames-1)+'% 0';
    }
    function clear(){
        group.hidden=true;
        for(const name in layers) clips[name]='';
        used=0;
    }
    function finish(x,y,r) {
        // Leave the original vortex, white rim and spike tips unobstructed.
        for(let i=used;i<fire.length;i++) fire[i].hidden=true;
        let visible=used>0;
        for(const name in layers){
            const img=layers[name], path=clips[name];
            img.hidden=!path;
            if(!path) continue;
            visible=true;
            img.style.clipPath='path("'+path+'")';
            clips[name]='';
        }
        group.hidden=!visible;
        if(visible) group.style.maskImage='radial-gradient(circle at '+x+'px '+y+'px,transparent '+r*1.6+'px,black '+r*2.1+'px)';
        used=0;
    }
    return {windOpacity,arcOpacity,begin(scale){dpr=scale;},polygon,flame,finish,clear};
}
