// Keep the gain maps in the same CSS coordinates as the canvas strokes.
function createAuraAccents(canvas,silver,foreground) {
    const arcOpacity=.8;
    // The cyan fire patch reaches 2.65×. Over SDR blue, a 29% blend
    // keeps even its strongest channel below paper white.
    const opacity={plasma:.29,ice:1,arc:arcOpacity};
    const group=document.createElement('div');
    group.className='aura-accent';
    group.hidden=true;
    group.setAttribute('aria-hidden','true');
    canvas.after(group);
    const clips = {};
    const layers = {};
    for (const name of ['plasma','ice','arc']) {
        const img=document.createElement('img');
        img.className='aura-ridge';
        img.style.opacity=opacity[name];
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
    // Pool soft spots on one ice image. Clip them to the full brush faces
    // so the heads reach paper white without a second stripe.
    const heads=[];
    function head(ctx,axis,end){
        const {a,b,c,d,e,f}=ctx.getTransform();
        const dx=axis[end]-axis[0], dy=axis[end+1]-axis[1];
        const k=4*Math.round(.7*(end/4));
        const x=axis[k], y=axis[k+1];
        const radius=.69*Math.hypot(dx,dy);
        heads.push('radial-gradient(circle '+radius.toFixed(1)+'px at '+
            ((a*x+c*y+e)/dpr).toFixed(1)+'px '+((b*x+d*y+f)/dpr).toFixed(1)+'px,#000 48%,transparent)');
    }
    // Reuse the flame atlas as a soft alpha mask on the cyan gain map.
    // A transformed 64px tile covers the same bounds as drawImage.
    const fire=[];
    let used=0;
    let spark, lit=false;
    function flame(ctx,mask,frame,frames,width,hot=0){
        let img=hot?spark:fire[used];
        if(!img){
            img=document.createElement('img');
            img.alt='';
            img.src=hot?silver:layers.plasma.src;
            img.className='aura-ember';
            img.style.maskImage='url('+mask+')';
            img.style.maskSize=frames*100+'% 100%';
            (foreground || group).append(img);
            if(hot) spark=img;
            else fire.push(img);
        }
        if(hot) lit=true;
        else used++;
        const transform=ctx.getTransform().translate(-width*.5,-width*.65).scale(width/64,width*1.3/64);
        const {a,b,c,d,e,f}=transform;
        img.hidden=false;
        img.style.opacity=ctx.globalAlpha*(hot || 1);
        img.style.transform='matrix('+[a,b,c,d,e,f].map(n=>n/dpr).join(',')+')';
        img.style.maskPosition=100*frame/(frames-1)+'% 0';
    }
    function clear(){
        group.hidden=true;
        lit=false;
        heads.length=0;
        for(const name in layers) clips[name]='';
        used=0;
    }
    function finish(x,y,r,top) {
        if(spark) spark.hidden=!lit;
        lit=false;
        if(heads.length) layers.ice.style.maskImage=heads.join(',');
        heads.length=0;
        for(let i=used;i<fire.length;i++) fire[i].hidden=true;
        let visible=!foreground && used>0;
        for(const name in layers){
            const img=layers[name], path=clips[name];
            img.hidden=!path;
            if(!path) continue;
            visible=true;
            img.style.clipPath='path("'+path+'")';
            clips[name]='';
        }
        group.hidden=!visible;
        // The group is a screen-sized sheet that travels with the canvas.
        group.style.transform='translateY('+top+'px)';
        if(visible) group.style.maskImage='radial-gradient(circle at '+x+'px '+y+'px,transparent '+r*1.095+'px,black '+r*1.21+'px)';
        used=0;
    }
    return {arcOpacity,begin(scale){dpr=scale;},polygon,head,flame,finish,clear};
}
