const C='omaecchi-v18-wideroom';
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','manifest.json','art.js','icon-192.png'].map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('omaecchi-')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('message',e=>{if(e.data?.type==='SKIP_WAITING')e.waitUntil(self.skipWaiting());});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==self.location.origin||u.pathname.startsWith('/api/')||u.pathname.endsWith('/push-test.html')||u.searchParams.has('__update_probe'))return;
  const root=new URL(self.registration.scope);
  const shell=e.request.mode==='navigate'&&(u.pathname===root.pathname||u.pathname===root.pathname+'index.html');
  const cacheKey=shell?new URL('index.html',root).href:e.request;
  e.respondWith((async()=>{const c=await caches.open(C);try{
    const r=await fetch(e.request,{cache:'no-store'});if(r.ok){try{await c.put(cacheKey,r.clone());}catch{}}return r;
  }catch{const cached=await c.match(cacheKey);return cached||Response.error();}})());
});
self.addEventListener('push',e=>{
  let message={};try{message=e.data?e.data.json():{};}catch{}
  if(message.tag?.startsWith('pet-')&&message.title==='眠くなってきたかも')return;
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
