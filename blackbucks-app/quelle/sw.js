// Blackbucks App: Hintergrund-Teil für Push-Nachrichten. Er speichert nichts zwischen und fängt keine Anfragen ab,
// er zeigt nur die Nachrichten an und öffnet die App, wenn man darauf tippt.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('push',e=>{
  let d={};try{d=e.data?e.data.json():{};}catch(x){d={body:e.data?e.data.text():''};}
  // Jede Nachricht wird angezeigt. Das verlangen Apple und Google, sonst sperren sie die Push-Nachrichten.
  e.waitUntil(self.registration.showNotification(d.title||'Blackbucks App',{body:d.body||'',icon:'icon-192.png',badge:'badge-96.png',tag:d.tag||undefined,data:{url:d.url||'./'}}));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil((async()=>{
    const all=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    // nur ein Fenster dieser App, nicht eine andere Seite auf derselben Adresse
    for(const c of all)if(c.url.startsWith(self.registration.scope)&&'focus'in c)return c.focus();
    return self.clients.openWindow('./');
  })());
});
