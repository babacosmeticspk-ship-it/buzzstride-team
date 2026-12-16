// Buzzstride Team Board service worker: offline shell + push reminders
const C='bz-v7';
const ACK='https://script.google.com/macros/s/AKfycbzAVlvCF3FABdRJidqCLYzvPY5ynfnY8rRpD75QtMRZ5_xjoy1HXB0c-fhpq2xZ6xnMcw/exec';
const SHELL=['./','./index.html','./config.js','./manifest.json','./logo-round.png','./icon-192.png','./favicon.svg','./badge-96.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)).catch(()=>{}));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
const put=(req,res)=>{if(res&&res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(req,cp))}return res};
self.addEventListener('fetch',e=>{const req=e.request,u=new URL(req.url);if(req.method!=='GET'||u.origin!==location.origin)return;
  // Pictures and icons: show the saved copy at once, refresh it in the background
  if(/\.(png|jpe?g|webp|svg|json)$/.test(u.pathname)){e.respondWith(caches.match(req).then(hit=>{const net=fetch(req).then(r=>put(req,r)).catch(()=>hit);return hit||net}));return}
  // The app itself: newest version from the internet, but never wait more than 3 seconds on a slow line
  e.respondWith(new Promise(res=>{let done=false;const fb=()=>caches.match(req).then(r=>r||caches.match('./index.html'));
    const t=setTimeout(()=>{fb().then(r=>{if(r&&!done){done=true;res(r)}})},3000);
    fetch(req).then(r=>{put(req,r);if(!done){done=true;clearTimeout(t);res(r)}}).catch(()=>{if(!done){done=true;clearTimeout(t);fb().then(res)}})}))});
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(x){d={data:{title:'Buzzstride Tasks',body:e.data?e.data.text():''}}}
  const n=d.notification||{},x=d.data||{};
  // receipt: tell the team board this phone got the notification
  const ack=x.k&&x.u?fetch(ACK,{method:'POST',mode:'no-cors',body:JSON.stringify({op:'ack',u:x.u,id:x.id,k:x.k,via:'web'})}).catch(()=>{}):Promise.resolve();
  e.waitUntil(Promise.all([ack,self.registration.showNotification(x.title||n.title||'Buzzstride Tasks',{body:x.body||n.body||'',icon:'icon-192.png',badge:'badge-96.png',tag:x.tag||undefined,renotify:true,requireInteraction:true,vibrate:[700,150,700,150,700,150,1200],data:{url:'./#mine'}})]))}); // hooter: long siren-like buzz, stays on screen until tapped
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{for(const c of cs){if('focus' in c)return c.focus()}return self.clients.openWindow('./#mine')}))});
