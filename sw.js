const C='omaecchi-v5-push';
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','manifest.json','icon-192.png'])).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('omaecchi-')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==self.location.origin||u.pathname.startsWith('/api/')||u.pathname.endsWith('/push-test.html'))return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp)).catch(()=>{});}return r;}).catch(()=>caches.match(e.request)));
});
self.addEventListener('push',e=>{
  let message={};try{message=e.data?e.data.json():{};}catch{}
  e.waitUntil(self.registration.showNotification(message.title||'おまえっち',{
    body:message.body||'おまえっちからお知らせ！',icon:'./icon-192.png',badge:'./icon-192.png',
    tag:message.tag||'omaecchi-test',data:{url:self.registration.scope}
  }));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil((async()=>{
    const target=self.registration.scope;
    const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for(const c of clients){if(c.url.startsWith(target)){if(c.url!==target&&'navigate'in c)await c.navigate(target);return c.focus();}}
    return self.clients.openWindow(target);
  })());
});
