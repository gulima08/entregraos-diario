/* ===================== Firebase (app instalável) =====================
   Só entra em ação quando a página traz o Firebase (versão do GitHub). No claude.ai nada disto roda. */
const FBX={ fs:null, user:null, pend:{}, sincronizado:false, iniciou:false };
const fbModo = () => !!(window.firebase && window.FB_CONFIG && location.protocol!=='file:');
const fbTS = () => firebase.firestore.FieldValue.serverTimestamp();
function fbMs(v){ return v && typeof v.toMillis==='function' ? v.toMillis() : 0; }
/* Banco com a mesma "cara" do banco do claude.ai. Apagar vira "lápide" (_del) para os outros aparelhos saberem. */
function fbDb(fs){
  const limpa = raw => { if(!raw) return raw; const {_ts,...d}=raw; return d; };
  const ref = r => ({ id:r.id,
    set:d=>r.set({...marcaMod(d),_ts:fbTS()}),
    update:p=>r.update({...marcaMod(p),_ts:fbTS()}),
    delete:()=>r.set({_del:true,_mod:Date.now(),_ts:fbTS()}),
    onSnapshot:(cb,er)=>r.onSnapshot(sn=>{ const raw=sn.exists?sn.data({serverTimestamps:'estimate'}):null; const vivo=!!raw&&!raw._del;
      cb({exists:vivo, id:sn.id, data:()=>vivo?limpa(raw):undefined}); }, er||(()=>{}))
  });
  return { collection:c=>{ const C=fs.collection(c); return { doc:id=>ref(id?C.doc(id):C.doc()), onSnapshot:(cb,er)=>fbAssinar(c) }; },
           doc:p=>ref(fs.doc(p)) };
}
function fbPosCarga(col){
  if(col==='tarefas' && S.tarefaAberta && !S.tarefas.has(S.tarefaAberta)) fecharDrawer();
  agendarRender();
  if(col==='tarefas') setTimeout(verificarAlarmes,500);
  if(col==='tarefas'||col==='produtores') gcalAgendar();
  if(col==='vendas') setTimeout(()=>{ try{ migrarStatusImportados(); migrarComissoesAuto(); migrarNomeContrato(); }catch(e){} },1500);
}
/* Abre pela cópia do aparelho e depois busca no Firebase só o que mudou desde então. */
async function fbAssinar(col){
  const C=FBX.fs.collection(col); const m=new Map(); let maxTs=0;
  const aplicar = d => { const raw=d.data({serverTimestamps:'estimate'})||{}; const ts=fbMs(raw._ts); if(ts>maxTs) maxTs=ts;
    if(raw._del){ m.delete(d.id); return; } const {_ts,...r}=raw; m.set(d.id,{id:d.id,...r}); };
  try{ const sn=await C.get({source:'cache'}); sn.docs.forEach(aplicar); }catch(e){}
  if(m.size){ S[col]=new Map(m); S.carregado[col]=true; clearTimeout(timerLento); S.lento=false; fbPosCarga(col); }
  const q = maxTs ? C.where('_ts','>',firebase.firestore.Timestamp.fromMillis(maxTs-15*60000)) : C;
  q.onSnapshot({includeMetadataChanges:true}, snap=>{
    snap.docChanges().forEach(ch=>{ if(ch.type!=='removed') aplicar(ch.doc); });
    FBX.pend[col]=snap.metadata.hasPendingWrites;
    if(!snap.metadata.fromCache){ FBX.sincronizado=true; clearTimeout(timerLento); S.lento=false; }
    S[col]=new Map(m); S.carregado[col]=true; fbSyncPill(); fbPosCarga(col);
  }, err=>{ console.error(col,err); S.carregado[col]=true;
    if(err&&err.code==='permission-denied') toast('Sem permissão para ler os dados. Entre com a conta gustavoazevedo76@gmail.com.','erro');
    else toast('Problema ao carregar '+col+' ('+(err&&err.code)+')','erro');
    render(); });
}
/* Sinal de sincronização: ✓ salvo na nuvem / ⏳ aguardando internet */
function fbSyncPill(){
  if(!S.fb) return; let el=document.getElementById('syncpill');
  if(!el){ el=document.createElement('div'); el.id='syncpill'; el.addEventListener('click',()=>toast(el.title,'info')); document.body.appendChild(el); }
  const pend=Object.values(FBX.pend).some(Boolean), on=navigator.onLine!==false;
  let cls,txt,tit;
  if(pend && !on){ cls='esp'; txt='⏳ Sem internet · alterações guardadas'; tit='Sem internet. O que você fez está guardado neste aparelho e vai para a nuvem sozinho quando a internet voltar.'; }
  else if(pend){ cls='sinc'; txt='↻ Enviando…'; tit='Enviando as alterações para a nuvem.'; }
  else if(!on){ cls='off'; txt='📴 Sem internet'; tit='Sem internet. Você pode usar normalmente; o que fizer vai para a nuvem quando a internet voltar.'; }
  else { cls='ok'; txt='✓ Salvo na nuvem'; tit='Tudo salvo na nuvem (Firebase).'; }
  el.className=cls; el.textContent=txt; el.title=tit;
}
window.addEventListener('online',()=>fbSyncPill()); window.addEventListener('offline',()=>fbSyncPill());
/* Tela de entrada com a conta Google — botão oficial do Google (não depende do endereço firebaseapp.com) */
function fbCarregarGis(){ return new Promise((ok,er)=>{ if(window.google&&google.accounts&&google.accounts.id) return ok();
  const sc=document.createElement('script'); sc.src='https://accounts.google.com/gsi/client'; sc.async=true; sc.onload=()=>ok(); sc.onerror=()=>er(new Error('gis')); document.head.appendChild(sc); }); }
async function fbEntrarComToken(idToken){
  try{ await firebase.auth().signInWithCredential(firebase.auth.GoogleAuthProvider.credential(idToken)); }
  catch(e){ fbTelaLogin('Não consegui entrar ('+((e&&e.code)||'erro')+').'); }
}
function fbTelaLogin(msg){
  const el=travaEl(); el.classList.remove('off');
  el.innerHTML=`<div class="tbox"><div class="tlogo">🌾</div><h2>EntreGrãos DIÁRIO</h2>
    <p class="muted" style="font-size:13.5px;margin-top:-4px">Entre com a sua conta Google para abrir os seus dados.</p>
    <div class="terr">${esc(msg||'')}</div>
    <div id="fb-gbtn" style="display:flex;justify-content:center;min-height:44px;margin:6px 0"><span class="muted" style="font-size:13px">Carregando o botão do Google…</span></div>
    <p class="muted" style="font-size:11.5px;margin:12px 0 0">Só a conta ${esc(window.FB_EMAIL||'')} tem acesso.</p>
    <p style="margin:8px 0 0"><a href="#" id="fb-alt" style="font-size:11.5px">o botão não apareceu? tentar outro jeito</a></p></div>`;
  el.querySelector('#fb-alt').onclick=async ev=>{ ev.preventDefault();
    const p=new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({prompt:'select_account',login_hint:window.FB_EMAIL||''});
    try{ await firebase.auth().signInWithPopup(p); }catch(e){ const c=e&&e.code||''; if(c!=='auth/popup-closed-by-user'&&c!=='auth/cancelled-popup-request') fbTelaLogin('Não consegui entrar ('+c+').'); } };
  if(navigator.onLine===false){ el.querySelector('#fb-gbtn').innerHTML='<span class="terr">Sem internet. Na primeira vez é preciso estar conectado para entrar.</span>'; return; }
  fbCarregarGis().then(()=>{
    google.accounts.id.initialize({ client_id:window.GOOGLE_CLIENT_ID, callback:r=>{ if(r&&r.credential) fbEntrarComToken(r.credential); },
      login_hint:window.FB_EMAIL||undefined, auto_select:false, use_fedcm_for_button:true });
    const box=el.querySelector('#fb-gbtn'); if(!box) return; box.innerHTML='';
    google.accounts.id.renderButton(box,{theme:'filled_blue',size:'large',text:'signin_with',shape:'pill',locale:'pt-BR',width:280});
  }).catch(()=>{ const box=el.querySelector('#fb-gbtn'); if(box) box.innerHTML='<span class="terr">Não consegui carregar o botão do Google. Verifique a internet e recarregue.</span>'; });
}
async function iniciarFirebase(){
  S.fb=true; S.downloads=null; FBX.iniciou=true; document.body.classList.add('fb');
  firebase.initializeApp(window.FB_CONFIG);
  const fs=firebase.firestore();
  try{ fs.settings({ignoreUndefinedProperties:true}); }catch(e){}
  try{ await fs.enablePersistence({synchronizeTabs:true}); }catch(e){ console.warn('persistencia',e&&e.code); }
  FBX.fs=fs;
  firebase.auth().onAuthStateChanged(u=>{
    if(!u){ FBX.user=null; fbTelaLogin(); return; }
    if(window.FB_EMAIL && (u.email||'').toLowerCase()!==window.FB_EMAIL.toLowerCase()){ firebase.auth().signOut(); fbTelaLogin('A conta '+u.email+' não tem acesso ao EntreGrãos.'); return; }
    if(FBX.user) return; FBX.user=u; fbComecar();
  });
}
function fbComecar(){
  travaCarregando();
  S.db=fbDb(FBX.fs);
  ['tarefas','produtores','lotes','conversas'].concat(ehCelular()?[]:['vendas','compradores']).forEach(fbAssinar);
  if(ehCelular()){ S.carregado.vendas=true; S.carregado.compradores=true; }
  S.db.doc('config/geral').onSnapshot(sn=>{ S.cfg=sn.exists?{...sn.data()}:{}; S.carregado.cfg=true; agendarRender(); verificarTrava(); gcalAgendar(3000); setTimeout(migrarStatusImportados,1500); },
    err=>{ console.error('cfg',err); if(err&&err.code==='permission-denied') fbTelaLogin('Esta conta não tem permissão para os dados.'); });
  S.db.doc('config/listas').onSnapshot(sn=>{ S.listas=sn.exists?{...sn.data()}:{}; agendarRender(); });
  S.db.doc('config/backup').onSnapshot(sn=>{ S.config=sn.exists?{...sn.data()}:{}; S.carregado.config=true; renderSide(); setTimeout(verificarBackupDiario,1500); });
  S.db.doc('config/google').onSnapshot(sn=>{ GOO=sn.exists?{...sn.data()}:{}; gcalAgendar(3000); });
  fbSyncPill(); render();
}
function fbSair(){
  confirmar('Sair da conta Google neste aparelho?','Sair',async()=>{
    try{ await firebase.auth().signOut(); }catch(e){}
    try{ await FBX.fs.terminate(); await FBX.fs.clearPersistence(); }catch(e){}
    location.reload();
  });
}
/* Migração: copia um backup do sistema antigo (.json.gz) para o Firebase */
function fbModalImportar(){
  modal(`<h3>⇪ Trazer os dados do sistema antigo</h3><div class="mb">
    <p>Escolha o backup mais recente do sistema antigo (arquivo <code>EntreGraos_backup_….json.gz</code> da pasta <b>EntreGraos_Backups</b> do Drive).</p>
    <p class="muted" style="font-size:12.5px">Tudo o que está neste app é <b>substituído</b> pelo conteúdo do backup (o que não estiver no backup é apagado aqui). Precisa de internet.</p>
    <input type="file" id="fb-arq" accept=".gz,.json">
    <div id="fb-res" style="margin-top:10px"></div>
  </div><div class="mf"><button type="button" class="btn" data-cancel>Cancelar</button></div>`,()=>{});
  document.getElementById('fb-arq').addEventListener('change',async e=>{
    const f=e.target.files[0]; if(!f) return; const out=document.getElementById('fb-res');
    let bk; try{ bk=await lerArquivoBackup(f); }catch(er){ out.innerHTML=`<div class="banner">⚠ ${esc(er.message||'Arquivo não reconhecido')}</div>`; return; }
    const n=COLS_TODAS.map(c=>`${c}: <b>${(bk.colecoes[c]||[]).length}</b>`).join(' · ');
    out.innerHTML=`<p>Backup de <b>${esc(fmtQuando(bk.geradoEm))}</b><br><span style="font-size:12.5px">${n}</span></p>
      <button type="button" class="btn pri" id="fb-ok">Copiar para o app</button>`;
    document.getElementById('fb-ok').onclick=()=>fbImportar(bk);
  });
}
async function fbImportar(bk){
  if(navigator.onLine===false){ toast('Precisa de internet para copiar os dados.','erro'); return; }
  document.getElementById('modal-root').innerHTML='';
  const ops=[];
  for(const c of COLS_TODAS){
    const noBk=new Set();
    for(const o of (bk.colecoes[c]||[])){ if(!o||!o.id) continue; const {id,...d}=o; noBk.add(id); ops.push([FBX.fs.collection(c).doc(id),{...d,_mod:d._mod||Date.now()}]); }
    for(const id of (S[c]||new Map()).keys()) if(!noBk.has(id)) ops.push([FBX.fs.collection(c).doc(id),{_del:true,_mod:Date.now()}]);
  }
  for(const [p,d] of Object.entries(bk.docs||{})) if(d) ops.push([FBX.fs.doc(p),{...d}]);
  const prog=progresso('Copiando '+ops.length+' registros para a nuvem…');
  try{
    for(let i=0;i<ops.length;i+=400){
      const b=FBX.fs.batch(); ops.slice(i,i+400).forEach(([r,d])=>b.set(r,{...d,_ts:fbTS()}));
      await b.commit(); prog(Math.min(ops.length,i+400),ops.length);
    }
    await FBX.fs.doc('config/geral').set({fbMigradoEm:new Date().toISOString(),fbMigradoDe:bk.geradoEm||null,_ts:fbTS()},{merge:true});
    modal(`<h3>✅ Dados copiados</h3><div class="mb"><p>${ops.length} registros foram copiados do backup de <b>${esc(fmtQuando(bk.geradoEm))}</b>.</p>
      <p>${COLS_TODAS.map(c=>`${c}: <b>${(bk.colecoes[c]||[]).length}</b>`).join(' · ')}</p></div>
      <div class="mf"><button type="button" class="btn pri" data-cancel>OK</button></div>`,()=>{});
  }catch(e){ console.error(e); document.getElementById('modal-root').innerHTML=''; toast('A cópia parou ('+(e.code||'erro')+'). Pode tentar de novo: o que já foi copiado é só regravado.','erro'); }
}
/* ---------- Ligação com o Google (Agenda e Drive) pelo Apps Script do próprio Gustavo ---------- */
let GOO={};   // documento config/google: {url, chave, agendaLigada}
const gasOk = () => !!(S.fb && GOO.url && GOO.chave);
function gasProxy(){
  if(!gasOk()) return null;
  return {
    listTools:async()=>({fileArgs:false}),
    callTool:async(srv,tool,input)=>{
      let r; try{ r=await fetch(GOO.url,{method:'POST',body:JSON.stringify({chave:GOO.chave,srv,tool,input}),redirect:'follow'}); }
      catch(e){ throw {code:'upstream_error'}; }
      if(!r.ok) throw {code:'upstream_error'};
      let j; try{ j=await r.json(); }catch(e){ throw {code:'upstream_error'}; }
      if(!j.ok) throw {code:j.code||'tool_error',message:j.msg};
      return {payload:j.payload};
    }
  };
}
function modalGoogle(){
  modal(`<h3>🔗 Ligação com o Google (Agenda e Drive)</h3><div class="mb">
    <p style="margin-top:0">É o programinha que você instalou no <b>Google Apps Script</b>. Ele faz o backup na pasta <b>EntreGraos_Backups</b>, sincroniza a agenda “EntreGrãos…” e entrega os pedidos que você faz ao Claude.</p>
    <div class="fld"><label>Endereço do app da Web (termina em /exec)</label><input name="url" value="${esc(GOO.url||'')}" placeholder="https://script.google.com/macros/s/…/exec"></div>
    <div class="fld"><label>Chave</label><input name="chave" value="${esc(GOO.chave||'')}" placeholder="a chave que apareceu ao rodar “configurar”"></div>
    <div id="goo-res" class="muted" style="font-size:12.5px;margin-top:6px">${gasOk()?'Ligação salva. Clique em “Testar e salvar” para conferir.':''}</div>
  </div><div class="mf"><button type="button" class="btn" data-cancel>Fechar</button><button class="btn pri">Testar e salvar</button></div>`,fd=>{
    (async()=>{
      const out=document.getElementById('goo-res'); const url=(fd.url||'').trim(), chave=(fd.chave||'').trim();
      if(!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(url)){ out.innerHTML='<span style="color:#b33">O endereço precisa começar com https://script.google.com/macros/s/ e terminar em /exec.</span>'; return; }
      out.textContent='Testando…';
      const antes={...GOO}; GOO={...GOO,url,chave};
      try{
        const m=gasProxy(); const r=await m.callTool('Google Drive','search_files',{}); const n=((r.payload&&r.payload.files)||[]).length;
        const c=await m.callTool('Google Calendar','list_calendars',{}); const ag=((c.payload&&c.payload.calendars)||[]).filter(x=>/entregr/i.test(x.summary||'')).map(x=>x.summary);
        gravar('config','google',rf=>rf.set({...GOO})); D.parado=null; G.parado=null;
        out.innerHTML=`<span style="color:#1f6b3d">✓ Funcionando. Pasta com ${n} arquivo(s). Agendas “EntreGrãos”: ${esc(ag.join(', ')||'nenhuma')}.</span>`;
        renderSide();
      }catch(e){ GOO=antes; const c=(e&&e.code)||'erro';
        out.innerHTML='<span style="color:#b33">'+esc(c==='chave_invalida'?'A chave não confere. Copie de novo a CHAVE do registro do Apps Script.':c==='upstream_error'?'Não consegui falar com o Apps Script. Confira o endereço e se a implantação está como “Qualquer pessoa”.':'Erro: '+c+(e.message?' — '+e.message:''))+'</span>'; }
    })();
    return false;
  });
}
