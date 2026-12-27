const prefix="college-tasks:"+self.registration.scope+":";
const cacheName=prefix+"v1";
const files=["./","./index.html","./app.js","./model.js","./style.css","./manifest.webmanifest","./icon-192.png","./icon-512.png"];
self.addEventListener("install",event=>event.waitUntil((async()=>{const cache=await caches.open(cacheName);await cache.addAll(files);await self.skipWaiting();})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cacheName)await caches.delete(k);await self.clients.claim();})()));
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET"||!event.request.url.startsWith(self.registration.scope))return;
  event.respondWith((async()=>{const cache=await caches.open(cacheName);return await cache.match(event.request)||(event.request.mode==="navigate"?await cache.match("./index.html"):null)||fetch(event.request);})());
});
