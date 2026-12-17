/* Blackbucks – Offline-Modus. Bei jeder neuen Version VERSION erhöhen. */
const VERSION = 'blackbucks-v2';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-gelb-192.png', 'icon-gelb-512.png', 'archivo.woff2', 'bilder/wordmark.png', 'bilder/head.png', 'bilder/head_gold.png', 'bilder/head_dark.png', 'bilder/horns.png', 'bilder/horns_grey.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('blackbucks-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const keep = res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)).catch(() => {}); return res; };
  // Die App-Seite immer zuerst frisch aus dem Netz holen, damit Updates sofort ankommen; offline aus dem Speicher.
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(keep).catch(() => caches.match(e.request, { ignoreSearch: true }).then(hit => hit || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(keep)));
});
