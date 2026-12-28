// Offline cache for the PWA: everything the game needs, cached on install.
// CACHE is stamped by a pre-commit hook (git short hash), so every commit
// that touches cached files automatically busts the cache on next deploy.
const CACHE = 'match3-1798465645';
const FILES = [
  '.',
  'index.html',
  'game.js',
  'style.css',
  'pixi.min.js',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Cache-first: the game is fully static, so never hit the network offline.
self.addEventListener('fetch', e => {
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
// bump
