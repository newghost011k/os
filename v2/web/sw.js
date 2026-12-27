const prefix = 'study-v2:' + self.registration.scope + ':';
const name = prefix + '6';
const files = ['./','index.html','app.js','core.js','supabase.js','storage.js','style.css','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(name);
  await cache.addAll(files.map(f => new Request(new URL(f,self.registration.scope),{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(prefix) && k!==name) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const r = event.request;
  if (r.method==='GET' && r.url.startsWith(self.registration.scope))
    event.respondWith(caches.open(name).then(async c => await c.match(r) || fetch(r)));
});
