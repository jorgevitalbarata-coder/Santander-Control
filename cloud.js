/* Dados iguais em todos os dispositivos com a mesma conta.
   Cada conta tem uma linha na tabela santander_control_data, e a base de dados só a mostra ao próprio.
   O dispositivo guarda uma cópia para a app funcionar sem internet; ao terminar sessão essa cópia é apagada.
   META guarda a última versão comum aos dois lados, para juntar alterações feitas em dispositivos diferentes. */
const META_KEY=id=>'santanderControlSync:'+id;
let cloudJob=null,cloudAgain=false,cloudTimer=null,cloudReadyFor=null;
const plain=s=>{const {dark,...rest}=s;return JSON.parse(JSON.stringify(rest))};
const canon=o=>JSON.stringify(o,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(x=>[x,v[x]])):v);
const same=(a,b)=>canon(a)===canon(b);
const readMeta=id=>{try{return JSON.parse(store.getItem(META_KEY(id)))}catch{return null}};
const writeMeta=(id,version,base)=>store.setItem(META_KEY(id),JSON.stringify({version,base}));
const cloudPending=()=>!!user&&online&&navigator.onLine&&cloudReadyFor!==user.id;

/* Junta duas listas a partir da versão comum. Uma alteração ganha a uma remoção, para não se perder nada. */
function mergeList(base=[],local=[],remote=[],preferRemote){
  const map=l=>new Map(l.map(x=>[x.id,x])),B=map(base),L=map(local),R=map(remote),out=[];
  for(const id of new Set([...R.keys(),...L.keys()])){
    const b=B.get(id),l=L.get(id),r=R.get(id);let v;
    if(same(l??null,r??null))v=r;else if(same(l??null,b??null))v=r;else if(same(r??null,b??null))v=l;
    else if(!l||!r)v=l||r;
    else{v=preferRemote?r:l;if(l.payments&&r.payments)v={...v,payments:mergeList(b?.payments,l.payments,r.payments,preferRemote)}}
    if(v)out.push(v);
  }
  return out;
}
function mergeStates(base,local,remote,preferRemote){
  const out={...remote};
  for(const k of ['transactions','accounts','vaults','recurring','categories','budgets','goals','debts','wishes','rules','templates','assets','pots'])out[k]=mergeList(base[k],local[k],remote[k],preferRemote);
  out.currency=local.currency!==base.currency&&!preferRemote?local.currency:remote.currency||local.currency;
  /* Tema, PIN e distribuição automática são da conta: valem em todos os dispositivos */
  for(const k of ['theme','pin','autoSplit']){const b=base[k],l=local[k],r=remote[k],v=same(l,b)?r:same(r,b)?l:preferRemote?r??l:l;if(v===undefined)delete out[k];else out[k]=v}
  out.removed={...remote.removed,...local.removed};out.v=Math.max(local.v||2,remote.v||2);
  /* Uma conta apagada num lado mas usada no outro volta a aparecer */
  const used=new Set([...out.transactions,...out.recurring].flatMap(t=>[t.account,t.from,t.to,...(t.pots||[]).map(p=>p.id)]));
  for(const a of [...remote.accounts,...local.accounts,...(base.accounts||[])])if(used.has(a.id)&&!out.accounts.some(x=>x.id===a.id))out.accounts.push(a);
  /* Um pote retirado num lado mas com dinheiro novo no outro volta, sem percentagem, para o total não passar dos 100% */
  for(const p of [...(remote.pots||[]),...(local.pots||[]),...(base.pots||[])])if(used.has(p.id)&&!out.pots.some(x=>x.id===p.id))out.pots.push({...p,pct:0});
  if(!out.accounts.length)out.accounts=remote.accounts.length?remote.accounts:local.accounts;
  return out;
}
function showCloud(status){
  $('#syncText').textContent=demo?'Demonstração: nada é guardado.':!user?'Guardados neste dispositivo.':{wait:'A guardar na tua conta…',ok:'Guardados na tua conta.',offline:'Sem internet. Guarda quando voltar.',error:'Ainda não ficou guardado na conta.'}[status]||'A ligar à tua conta…';
  $('#footerText').textContent=demo?'Modo demonstração, com dados inventados.':user?'Os dados ficam guardados na tua conta.':'Os dados ficam guardados localmente neste dispositivo.';
}
/* Passa o tema e o PIN da conta para este dispositivo. pin null quer dizer desativado; undefined, nunca definido. */
function adoptSettings(){
  if(state.theme)darkMode=state.theme==='dark';
  const mine=readPin();
  if(state.pin&&state.pin.hash!==mine?.hash)writePin({...state.pin,fails:0});
  else if(state.pin===null&&mine){store.removeItem(PIN_KEY);if(pinMode==='unlock')hidePin()}
  renderPinSetting();
}
const PIN_RESET='santanderControlPinReset'; /* conta que se esqueceu do PIN: é retirado depois de entrar com o Google */
function applyCloud(next){
  state={...newSeed(),...next};budgetLevels=null;cheerLevels=null;adoptSettings();store.setItem(dataKey(),JSON.stringify(state));setupMonth();render();
}
async function cloudRun(id){
  await appLoaded;await authReady;const table=()=>authClient.from('santander_control_data');
  for(let i=0;i<5;i++){
    const {data:{session}}=await authClient.auth.getSession();if(session?.user.id!==id)throw new Error('sessão');
    const meta=readMeta(id),head=await table().select('version').eq('user_id',id).maybeSingle();if(head.error)throw head.error;
    let row=head.data,remote=null;
    if(row&&row.version!==meta?.version){
      const full=await table().select('version,data').eq('user_id',id).maybeSingle();if(full.error)throw full.error;row=full.data;
      if(row){if(!Array.isArray(row.data?.transactions)||!Array.isArray(row.data?.accounts))throw new Error('dados inválidos');remote=plain({...newSeed(),...row.data})}
    }
    if(user?.id!==id)return;
    const seed=plain(newSeed()),account=remote||(row?meta?.base:null),reset=store.getItem(PIN_RESET)===id,mine=readPin();
    if(state.pin===undefined&&account?.pin===undefined&&mine&&!reset)state.pin={salt:mine.salt,hash:mine.hash};
    if(!row&&!meta&&same(plain(state),seed)){store.removeItem(PIN_RESET);return}
    if(!state.theme&&!account?.theme)state.theme=darkMode?'dark':'light';
    store.setItem(dataKey(),JSON.stringify(state));
    const local=plain(state);let next=remote?mergeStates(meta?.base||seed,local,remote,!meta):local;
    if(reset)next={...next,pin:null};
    if(!same(next,local)){applyCloud(next);if(remote&&!meta)notify('Dados da tua conta carregados.')}
    const known=remote||(row?meta.base:null);
    if(known&&same(next,known)){writeMeta(id,row.version,known);if(reset)store.removeItem(PIN_RESET);return}
    showCloud('wait');
    const res=row?await table().update({data:next,version:row.version+1,updated_at:new Date().toISOString()}).eq('user_id',id).eq('version',row.version).select('version'):await table().insert({user_id:id,data:next,version:1}).select('version');
    if(res.error){if(res.error.code==='23505')continue;throw res.error}
    if(!res.data.length)continue; /* outro dispositivo guardou primeiro: volta a ler e a juntar */
    writeMeta(id,res.data[0].version,next);if(reset)store.removeItem(PIN_RESET);
    if(user?.id!==id||same(plain(state),next))return;
  }
  throw new Error('demasiadas tentativas');
}
/* Devolve true se a conta ficou com tudo o que está no ecrã */
function cloudSync(){
  if(!user||!online)return Promise.resolve(false);
  if(cloudJob){cloudAgain=true;return cloudJob}
  const id=user.id;clearTimeout(cloudTimer);
  cloudJob=(async()=>{
    let ok=false;
    try{if(!navigator.onLine)throw new Error('offline');do{cloudAgain=false;await cloudRun(id)}while(cloudAgain&&user?.id===id);ok=true}catch{}
    await appLoaded;cloudJob=null;if(user?.id!==id)return ok;
    showCloud(ok?'ok':navigator.onLine?'error':'offline');
    if(cloudReadyFor!==id){cloudReadyFor=id;runRecurring()}
    return ok;
  })();
  return cloudJob;
}
function cloudChanged(){if(!user)return;clearTimeout(cloudTimer);cloudTimer=setTimeout(cloudSync,700)}
/* Ao trocar de conta. O setTimeout evita chamar o Supabase dentro do aviso de início de sessão. */
function cloudStart(){cloudReadyFor=null;showCloud();if(user)setTimeout(cloudSync,0)}
/* Apaga a cópia do dispositivo, só depois de estar guardada na conta */
function forgetDevice(id){store.removeItem(GUEST_KEY+':'+id);store.removeItem(META_KEY(id))}
addEventListener('online',cloudSync);addEventListener('focus',cloudSync);
addEventListener('offline',()=>{if(user)showCloud('offline')});
document.addEventListener('visibilitychange',cloudSync);
setInterval(()=>{if(!document.hidden)cloudSync()},20000);
showCloud();
if(user)setTimeout(cloudSync,0);
