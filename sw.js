// Offline cache for the PWA: everything the game needs, cached on install.
// Bump CACHE when shipping an update so phones pick up the new version.
const CACHE = 'match3-v1';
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
