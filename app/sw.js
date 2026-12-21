// Angebots-Radar Service-Worker v1.1.2: App-Dateien offline, daten.json immer frisch (Netz zuerst)
const P='angebots-radar-',C=P+'1.1.6';const F=['./','index.html','app.css?v=1.1.6','app.js?v=1.1.6','icon.svg','apple-touch-icon.png','icon-192.png','icon-512.png','manifest.json'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>(x.startsWith(P)||/^radar-\d/.test(x))&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;const u=new URL(e.request.url);if(u.origin!==location.origin)return;
 if(u.pathname.endsWith('daten.json')){const k=new Request(u.origin+u.pathname);
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(k,c))}return r}).catch(()=>caches.match(k)));return}
 e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(n=>{if(n.ok&&e.request.mode==='navigate'){const c=n.clone();caches.open(C).then(x=>x.put(e.request,c))}return n})))});
