// Service worker for CeruLedgetrapping and the Lucario and Marth kill planners: keeps their files on the device so the installed apps
// open with no connection. Serves the saved copy at once and refreshes it in the background when online, so an
// update shows up the second time an app is opened. Other pages in this folder are left alone.
const CACHE = 'kill-planner-v4';
const ASSETS = ['killplanner.html', 'killplanner.webmanifest', 'marthplanner.html', 'marthplanner.webmanifest', 'js/formulas.js',
	'js/knockback.js', 'js/killplanner-data.js', 'js/killplanner-core.js', 'js/killplanner-chart.js', 'js/killplanner.js',
	'js/marthplanner.js', 'img/killplanner-180.png', 'img/killplanner-512.png', 'img/marthplanner-180.png', 'img/marthplanner-512.png',
	'ceruledgetrapping.html', 'ceruledgetrapping.webmanifest', 'js/ceruledgetrapping-core.js', 'js/ceruledgetrapping-table.js', 'js/aura.js',
	'js/ceruledgetrapping.js', 'img/ceruledgetrapping-180.png', 'img/ceruledgetrapping-512.png'];
ASSETS.push('ceruledgetrapping-v1.html', 'ceruledgetrapping-v1.webmanifest', 'img/characters/lucario.png',
	...['cinzel.woff2', 'barlow-500.woff2', 'barlow-600.woff2', 'barlow-700.woff2', 'aurora.webp', 'style.css',
		'app.js', 'charge.js', 'wind.js', 'vortex.js', 'lightning.js', 'flames.js', 'crest-180.png', 'crest-512.png'].map(path => 'v2/' + path));
importScripts('js/killplanner-data.js');
for (const {name} of KP_DATA.characters) {
	ASSETS.push('v2/fighters/' + name.toLowerCase().replaceAll('.', '').replace(' & ', ' ') + '.webp');
}
const urls = new Set(ASSETS.map(a => new URL(a, self.registration.scope).href));

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll([...urls])).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
	// Drop older caches (e.g. kill-planner-v1) so stale planner files never come back
	e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('kill-planner-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
	const url = e.request.url.split('?')[0];
	if (e.request.method !== 'GET' || !urls.has(url)) return;
	e.respondWith(caches.open(CACHE).then(async cache => {
		const saved = await cache.match(url);
		const fresh = fetch(url, { cache: 'no-cache' }).then(r => { if (r.ok) cache.put(url, r.clone()); return r; });
		if (saved) { fresh.catch(() => { }); return saved; }
		return fresh;
	}));
});
