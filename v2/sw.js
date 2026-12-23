// A separate scope and cache keep upgrades independent of the original planner.
const cacheName = 'ceru-v2-17';
const assets = ['index.html','app.webmanifest','cinzel.woff2','barlow-500.woff2','barlow-600.woff2','barlow-700.woff2','aurora.webp','style.css','app.js','charge.js','wind.js','vortex.js','lightning.js','flames.js',
    '../img/characters/lucario.png','crest-180.png','crest-512.png',
    ...['formulas','knockback','killplanner-data','killplanner-core','ceruledgetrapping-core',
        'ceruledgetrapping-table','ceruledgetrapping'].map(name=>'../js/'+name+'.js')];
importScripts('../js/killplanner-data.js');
for(const {name} of KP_DATA.characters) assets.push('fighters/'+name.toLowerCase().replaceAll('.', '').replace(' & ',' ')+'.webp');
const urls = new Set(assets.map(path=>new URL(path,self.location.href).href));
self.addEventListener('install',event=>{
    event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll([...urls])).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
    event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('ceru-v2-') && key!==cacheName)
        .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
    let url = event.request.url.split('?')[0];
    if(url===self.registration.scope) url+='index.html';
    if(event.request.method!=='GET'||!urls.has(url))return;
    event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(url))||fetch(event.request)));
});
