/* Service worker: offline app shell + cached samples.
   Bump VERSION when files change so users get the new version. */
const VERSION = 'pbn-v8';
const SHELL = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/style.css",
  "js/i18n.js",
  "js/ui.js",
  "js/samples.js",
  "js/guide.js",
  "js/paints.js",
  "js/app.js",
  "js/engine.worker.js",
  "vendor/mixbox/mixbox.js",
  "img/glass-pill-map.png",
  "img/icon-192.png",
  "img/icon-512.png",
  "img/icon-180.png",
  "docs/band-painting-hero.jpg",
  "docs/band-painting-houses.jpg",
  "docs/band-photo-dome.jpg",
  "docs/band-photo-arch.jpg",
  "docs/bologna-photo.jpg",
  "docs/bologna-numbers.jpg",
  "docs/bologna-painted.jpg",
  "samples/thumb-blue-marble.jpg",
  "samples/thumb-cafe-terrace.jpg",
  "samples/thumb-great-wave.jpg",
  "samples/thumb-impression-sunrise.jpg",
  "samples/thumb-mondrian.jpg",
  "samples/thumb-pearl-earring.jpg",
  "samples/thumb-red-fuji.jpg",
  "samples/thumb-starry-night.jpg",
  "samples/thumb-sunflowers.jpg",
  "samples/thumb-the-kiss.jpg",
  "samples/thumb-water-lilies.jpg",
  "samples/thumb-wheatfield-crows.jpg"
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // pages: network first so a new version shows up; offline falls back to the cached page
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put('./', copy)); return r; })
      .catch(() => caches.match('./')));
    return;
  }
  // files: cache first and refresh in the background; full-size samples are cached on first use
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => {
    const net = fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
