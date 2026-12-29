/* Faz a app abrir sem internet. Com internet usa sempre a versão mais recente do site. */
const CACHE='control-v14';
const FILES=['./','style.css','config.js','game.js','planning.js','cloud.js','evolution.js','habits.js','smart.js','demo.js','details.js','potes.js','celebrate.js','login.js','icons/google.svg','extras.js','manifest.webmanifest','manifest-light.webmanifest','santander-control-logo.png','santander-control-logo-dark.png','icons/icon-192.png','icons/light-192.png'];
const LIBS=['https://cdn.jsdelivr.net','https://fonts.googleapis.com','https://fonts.gstatic.com'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll([...new Set(FILES)])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
  if(u.origin===location.origin){
    /* A página guarda-se sempre como './', para nunca ficar em cache um endereço de login */
    const key=r.mode==='navigate'?new URL('./',self.registration.scope).href:u.origin+u.pathname;
    e.respondWith(fetch(r.mode==='navigate'?r:new Request(r,{cache:'no-cache'})).then(res=>{if(res.ok){const copy=res.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(key,copy)))}return res}).catch(async()=>(await caches.match(key))||Response.error()));
  }else if(LIBS.includes(u.origin)){
    e.respondWith(caches.match(r).then(hit=>hit||fetch(r).then(res=>{if(res.ok){const copy=res.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(r,copy)))}return res})));
  }
});
