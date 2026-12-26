// Service worker for CeruLedgetrapping and the Lucario and Marth kill planners: keeps their files on the device so the installed apps
// open with no connection. Serves the saved copy at once. An update downloads as one complete set, then
// any open page reloads itself into it. Other pages in this folder are left alone.
// tools/build_site.py replaces 'dev' with a hash of the site's files, so every publish is a new version
const VERSION = '0c7203e41d', PREFIX = 'kill-planner-', CACHE = PREFIX + VERSION;
const ASSETS = ['killplanner.html', 'killplanner.webmanifest', 'marthplanner.html', 'marthplanner.webmanifest', 'js/formulas.js',
	'js/knockback.js', 'js/killplanner-data.js', 'js/killplanner-core.js', 'js/killplanner-chart.js', 'js/killplanner.js',
	'js/marthplanner.js', 'img/killplanner-180.png', 'img/killplanner-512.png', 'img/marthplanner-180.png', 'img/marthplanner-512.png',
	'ceruledgetrapping.html', 'ceruledgetrapping.webmanifest', 'js/ceruledgetrapping-core.js', 'js/ceruledgetrapping-table.js', 'js/aura.js',
	'js/ceruledgetrapping.js', 'js/ceruledgetrapping-worker.js', 'img/ceruledgetrapping-180.png', 'img/ceruledgetrapping-512.png'];
ASSETS.push('ceruledgetrapping-v1.html', 'ceruledgetrapping-v1.webmanifest', 'ceruledgetrapping-30-160.html', 'ceruledgetrapping-0-150.html', 'ceruledgetrapping-0-150.webmanifest', 'img/characters/lucario.png',
	...['cinzel.woff2','anton.woff2', 'barlow-500.woff2', 'barlow-600.woff2', 'barlow-700.woff2', 'aurora-hdr.jpg', 'aurora-black.png', 'aura-white.jpg','aura-silver.jpg','aura-gold.jpg','aurora-ice.jpg','aurora-plasma.jpg','aurora-arc.jpg','ui-ink.jpg','accents.js', 'style.css', 'ledge.css', 'dial.css', 'morph.js',
		'app.js', 'ledge.js', 'charge.js', 'wind.js', 'vortex.js', 'lightning.js', 'flames.js', 'dormant.webp', 'helmet.png', 'helmet-180.png', 'helmet-192.png', 'helmet-512.png'].map(path => 'v2/' + path));
importScripts('js/killplanner-data.js');
for (const {name} of KP_DATA.characters) {
	ASSETS.push('v2/fighters/' + name.toLowerCase().replaceAll('.', '').replace(' & ', ' ') + '.webp');
}
const urls = new Set(ASSETS.map(a => new URL(a, self.registration.scope).href));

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
self.addEventListener('fetch', e => {
	const url = e.request.url.split('?')[0];
	if (e.request.method !== 'GET' || !urls.has(url)) return;
	e.respondWith(caches.open(CACHE).then(async cache => (await cache.match(url)) || fetch(e.request)));
});
