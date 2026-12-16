/* EntreGrãos Diário — funciona sem internet e se atualiza sozinho */
const CACHE='eg-2026-12-16b-fa6c14b921';
const ARQUIVOS=["./", "index.html", "manifest.webmanifest", "libs/docxtemplater.js", "libs/exceljs.min.js", "libs/pizzip.min.js", "libs/xlsx.full.min.js", "fb/firebase-app-compat.js", "fb/firebase-auth-compat.js", "fb/firebase-firestore-compat.js", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png"];
self.addEventListener('install',e=>{ e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ARQUIVOS)).then(()=>self.skipWaiting())); });
self.addEventListener('activate',e=>{ e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k.startsWith('eg-')).map(k=>caches.delete(k)))).then(()=>self.clients.claim())); });
self.addEventListener('fetch',e=>{
  const req=e.request; if(req.method!=='GET') return;
  const url=new URL(req.url);
  // fontes do Google: guardadas para funcionar sem internet
  if(url.host==='fonts.googleapis.com'||url.host==='fonts.gstatic.com'){
    e.respondWith(caches.open('eg-fontes').then(async c=>{ const hit=await c.match(req); if(hit) return hit; try{ const r=await fetch(req); if(r.ok||r.type==='opaque') c.put(req,r.clone()); return r; }catch(_){ return hit||Response.error(); } }));
    return;
  }
  if(url.origin!==location.origin) return; // Firebase e Google: direto pela rede
  // a página: tenta a versão nova na internet (até 4 s); sem internet usa a guardada
  if(req.mode==='navigate'||url.pathname.endsWith('/index.html')){
    e.respondWith((async()=>{
      const c=await caches.open(CACHE);
      try{
        const r=await Promise.race([fetch(req,{cache:'no-store'}),new Promise((_,rej)=>setTimeout(()=>rej('lento'),4000))]);
        if(r&&r.ok){ c.put('./index.html',r.clone()); return r; }
        throw 'erro';
      }catch(_){ return (await c.match('./index.html'))||(await c.match('./'))||Response.error(); }
    })());
    return;
  }
  // bibliotecas e ícones: guardados
  e.respondWith(caches.match(req).then(hit=>hit||fetch(req).then(r=>{ if(r.ok){ const cp=r.clone(); caches.open(CACHE).then(c=>c.put(req,cp)); } return r; })));
});
