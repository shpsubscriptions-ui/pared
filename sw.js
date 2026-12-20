// Funcionamiento sin conexión: la app se guarda en caché y se actualiza sola cuando hay red.
const CACHE='pared-20261220h',PREFIX='pared-',SKIP=["pared-beta-"];
const FILES=['./','index.html','manifest.webmanifest','casa.js','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==CACHE&&n.startsWith(PREFIX)&&!SKIP.some(s=>n.startsWith(s))).map(n=>caches.delete(n)))).then(()=>self.clients.claim()))});
// Pared no toca /beta/ ni /espacio/ (Espacio tiene su propio service worker y su propia caché)
const own=u=>{const p=new URL(u).pathname,base=new URL(self.registration.scope).pathname;return!['beta/','espacio/'].some(d=>p.startsWith(base+d))};
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin||!own(r.url))return;
  if(r.mode==='navigate'){e.respondWith(fetch(r).then(res=>{const cp=res.clone();caches.open(CACHE).then(c=>c.put('index.html',cp));return res}).catch(()=>caches.match('index.html')));return}
  e.respondWith(caches.match(r).then(m=>m||fetch(r)))});
