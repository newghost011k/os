const prefix="college-tasks:"+self.registration.scope+":";
// The phone asset test prints the required ID whenever the files change.
const cacheName=prefix+"shell-c6228b3e07290845";
const files=["./","./index.html","./app.js","./model.js","./style.css","./manifest.webmanifest","./icon-192.png","./icon-512.png"];
self.addEventListener("install", event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName);
  // Fetch fresh assets as one batch. A failed request prevents activation.
  await cache.addAll(files.map(path => new Request(new URL(path, self.registration.scope), {
    cache: "reload"
  })));
  await self.skipWaiting();
})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cacheName)await caches.delete(k);await self.clients.claim();})()));
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET"||!event.request.url.startsWith(self.registration.scope))return;
  event.respondWith((async()=>{const cache=await caches.open(cacheName);return await cache.match(event.request)||(event.request.mode==="navigate"?await cache.match("./index.html"):null)||fetch(event.request);})());
});
