// Increment this version whenever the application assets change.
const CACHE = 'azimut-procenty-1.0.3';
const ASSETS = ['./', './index.html', './styles.css', './app.js', './engine.js', './voice.js',
  './manifest.webmanifest', './icons/azimut-v2-64.png', './icons/azimut-v2-180.png',
  './icons/azimut-v2-192.png', './icons/azimut-v2-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(names
    .filter(name => name.startsWith('azimut-procenty-') && name !== CACHE)
    .map(name => caches.delete(name)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(request, { ignoreSearch: request.mode === 'navigate' });
    if (cached) return cached;
    if (request.mode === 'navigate') {
      const page = await cache.match('./index.html');
      if (page) return page;
    }
    return fetch(request);
  }));
});
