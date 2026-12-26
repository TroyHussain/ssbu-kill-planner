// A separate scope and cache keep upgrades independent of the original planner.
const VERSION = '0c7203e41d', PREFIX = 'ceru-v2-', CACHE = PREFIX + VERSION;
const assets = ['index.html','app.webmanifest','cinzel.woff2','anton.woff2','barlow-500.woff2','barlow-600.woff2','barlow-700.woff2','aurora-hdr.jpg','aurora-black.png','aura-white.jpg','aura-silver.jpg','aura-gold.jpg','aurora-ice.jpg','aurora-plasma.jpg','aurora-arc.jpg','ui-ink.jpg','accents.js','style.css','ledge.css','dial.css','app.js','ledge.js','morph.js','wind.js','vortex.js','lightning.js','flames.js',
    '../img/characters/lucario.png','dormant.webp', 'helmet.png', 'helmet-180.png', 'helmet-192.png','helmet-512.png',
    ...['formulas','knockback','killplanner-data','killplanner-core','ceruledgetrapping-core',
        'ceruledgetrapping-table','ceruledgetrapping','ceruledgetrapping-worker'].map(name=>'../js/'+name+'.js')];
importScripts('../js/killplanner-data.js');
for(const {name} of KP_DATA.characters) assets.push('fighters/'+name.toLowerCase().replaceAll('.', '').replace(' & ',' ')+'.webp');
const urls = new Set(assets.map(path=>new URL(path,self.location.href).href));
// The version in the address skips the browser's and GitHub's 10-minute caches, which could hand back old files
const save = async (cache, url) => {
	const r = await fetch(url + '?v=' + VERSION, { cache: 'reload' });
	if (!r.ok) throw new Error(url);
	await cache.put(url, r);
};
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all([...urls].map(u => save(c, u)))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
	e.waitUntil((async () => {
		const old = (await caches.keys()).filter(k => k.startsWith(PREFIX) && k !== CACHE);
		await Promise.all(old.map(k => caches.delete(k)));
		await self.clients.claim();
		// Not awaited: the reload needs this worker, which can't answer until it has finished activating
		if (old.length) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => { });
	})());
});
self.addEventListener('fetch',event=>{
    let url = event.request.url.split('?')[0];
    if(url===self.registration.scope) url+='index.html';
    if(event.request.method!=='GET'||!urls.has(url))return;
    event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(url))||fetch(event.request)));
});
