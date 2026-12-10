// Red primero (siempre la última versión con conexión) y copia en caché para jugar sin conexión.
// Todos los juegos comparten dominio: cada uno usa su propia caché (ordena-vN) y no toca las de los demás.
const CACHE = 'ordena-v13';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'index.html', 'shell.css', 'game.css', 'shell.js', 'engine.js', 'worlds.js', 'game.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png']))) });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)) } return r })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./'))));
});
