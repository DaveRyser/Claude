// Ref-App für alle: liegt nach dem ersten Öffnen ganz auf dem Handy und geht auch am Spielfeld ohne Empfang. Den Stand und die Liste der Dateien setzt build.mjs ein.
const NAME='ref-app-8cc222523b',DATEIEN=["./","archivo.woff2","manifest.webmanifest","icon-192.png","icon-512.png","icon-maskable-512.png","icon-180.png"];
self.addEventListener('install',e=>e.waitUntil(caches.open(NAME).then(c=>c.addAll(DATEIEN.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
// Unter der gleichen Adresse liegen noch andere Apps. Aufräumen darf diese hier nur bei sich selbst.
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('ref-app-')&&n!==NAME).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!=='GET'||!u.href.startsWith(self.registration.scope))return;
  const seite=e.request.mode==='navigate';
  // Zuerst vom Handy, dann aus dem Netz. Hat der Browser den Speicher geleert, füllt er sich beim nächsten Öffnen mit Internet wieder.
  e.respondWith(caches.open(NAME).then(async c=>{
    const da=await c.match(seite?'./':e.request,{ignoreSearch:true});if(da)return da;
    const r=await fetch(e.request);if(r.ok)c.put(seite?'./':e.request,r.clone()).catch(()=>{});return r;
  }));
});
