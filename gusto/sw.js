/* Gusto – Offline-Modus. Bei jeder neuen Version VERSION erhöhen.
   Achtung: Die Lern-Apps im gleichen Repo löschen beim Aktualisieren alle fremden Speicher.
   Darum füllt Gusto seinen Speicher bei jedem Start wieder auf (Nachricht «fuellen»). */
const VERSION = 'gusto-v1';
const DATEIEN = ['./', 'gusto.css', 'daten.js', 'logik.js', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'schrift/gelasio-400.woff2', 'schrift/gelasio-400i.woff2', 'schrift/gelasio-700.woff2'];
const hole = f => new Request(f, { cache: 'reload' });
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(DATEIEN.map(hole))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('gusto-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('message', e => {
  if (e.data !== 'fuellen') return;
  // Fehlt etwas, alles zusammen neu holen, damit nie alte und neue Dateien gemischt sind.
  e.waitUntil(caches.open(VERSION).then(async c => { const da = await Promise.all(DATEIEN.map(f => c.match(f))); if (da.some(x => !x)) await c.addAll(DATEIEN.map(hole)); }).catch(() => {}));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const was = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(VERSION).then(c => c.match(was, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
