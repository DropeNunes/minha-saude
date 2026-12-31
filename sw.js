// Mudou qualquer arquivo? Aumente o número: é ele que faz o iPhone baixar a versão nova.
const V='minha-saude-v2';
const ARQ=['./','index.html','nuvem.js','manifest.webmanifest','icons/apple-touch-icon.png','icons/icon-192.png','icons/icon-512.png','lib/jspdf/2.5.1/jspdf.umd.min.js','lib/pdf.js/3.11.174/pdf.min.js','lib/pdf.js/3.11.174/pdf.worker.min.js'];
const baixa=()=>caches.open(V).then(c=>c.addAll(ARQ.map(u=>new Request(u,{cache:'reload'}))));
self.addEventListener('install',e=>e.waitUntil(baixa().then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('minha-saude-')&&x!=V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!='GET'||u.origin!=location.origin)return;
  e.respondWith((async()=>{const c=await caches.open(V),r=await c.match(e.request.mode=='navigate'?'index.html':e.request,{ignoreSearch:true});
    if(r)return r;if(e.request.mode=='navigate')e.waitUntil(baixa().catch(()=>{}));return fetch(e.request)})())});
