// Buzzstride Team Board service worker: offline shell + push reminders
const C='bz-v2';
const SHELL=['./','./index.html','./config.js','./manifest.json','./logo.png','./logo-round.png','./icon-192.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)).catch(()=>{}));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp))}return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('./index.html'))))});
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(x){d={data:{title:'Buzzstride',body:e.data?e.data.text():''}}}
  const n=d.notification||{},x=d.data||{};
  e.waitUntil(self.registration.showNotification(x.title||n.title||'Buzzstride',{body:x.body||n.body||'',icon:'icon-192.png',badge:'icon-192.png',tag:x.tag||undefined,renotify:!!x.tag,data:{url:'./#mine'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{for(const c of cs){if('focus' in c)return c.focus()}return self.clients.openWindow('./#mine')}))});
