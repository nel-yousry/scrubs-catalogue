/* كتالوج السكرابس — service worker
   الهدف: التطبيق يفتح من الشاشة الرئيسية، ويشتغل من غير نت بالبيانات اللي اتحملت قبل كده. */
const CACHE='scrubs-v1';
const SHELL=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png','care-poster.jpg'];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()).catch(()=>self.skipWaiting()));
});

self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});

self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET') return;
  const url=new URL(req.url);
  if(url.origin!==location.origin) return;

  /* الصفحة نفسها: هاتها من النت الأول، ولو النت واقف افتح النسخة المحفوظة */
  if(req.mode==='navigate'||url.pathname.endsWith('/index.html')||url.pathname.endsWith('/')){
    e.respondWith(
      fetch(req).then(res=>{
        const copy=res.clone();
        caches.open(CACHE).then(c=>c.put('index.html',copy)).catch(()=>{});
        return res;
      }).catch(()=>caches.match('index.html').then(r=>r||caches.match('./')))
    );
    return;
  }

  /* باقي الملفات: من الكاش فورًا، وفي نفس الوقت بنحدّثها في الخلفية */
  e.respondWith(
    caches.match(req).then(hit=>{
      const net=fetch(req).then(res=>{
        if(res&&res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put(req,copy)).catch(()=>{});}
        return res;
      }).catch(()=>hit);
      return hit||net;
    })
  );
});
