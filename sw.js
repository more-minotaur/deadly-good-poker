// Keeps a copy so the game still opens with no connection. It always tries the network first, so updates arrive straight away.
const NAME = 'dgp', FILES = ['./', 'index.html', 'css/style.css', 'js/core.js', 'js/night.js', 'js/extra.js', 'js/art.js', 'js/ui.js', 'manifest.json', 'icon.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(NAME).then(x => x.put(e.request, c))); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
