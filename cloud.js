/* Dados iguais em todos os dispositivos com a mesma conta.
   Cada conta tem uma linha na tabela santander_control_data, e a base de dados só a mostra ao próprio.
   O dispositivo guarda uma cópia para a app funcionar sem internet; ao terminar sessão essa cópia é apagada.
   META guarda a última versão comum aos dois lados, para juntar alterações feitas em dispositivos diferentes. */
const META_KEY=id=>'santanderControlSync:'+id;
let cloudJob=null,cloudAgain=false,cloudTimer=null,cloudReadyFor=null;
const plain=s=>{const {dark,...rest}=s;return JSON.parse(JSON.stringify(rest))};
const canon=o=>JSON.stringify(o,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(x=>[x,v[x]])):v);
const same=(a,b)=>canon(a)===canon(b);
const readMeta=id=>{try{return JSON.parse(localStorage.getItem(META_KEY(id)))}catch{return null}};
const writeMeta=(id,version,base)=>localStorage.setItem(META_KEY(id),JSON.stringify({version,base}));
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
  for(const k of ['transactions','accounts','vaults','recurring','categories','budgets','goals','debts'])out[k]=mergeList(base[k],local[k],remote[k],preferRemote);
  out.currency=local.currency!==base.currency&&!preferRemote?local.currency:remote.currency||local.currency;
  out.removed={...remote.removed,...local.removed};out.v=Math.max(local.v||2,remote.v||2);
  /* Uma conta apagada num lado mas usada no outro volta a aparecer */
  const used=new Set([...out.transactions,...out.recurring].flatMap(t=>[t.account,t.from,t.to]));
  for(const a of [...remote.accounts,...local.accounts,...(base.accounts||[])])if(used.has(a.id)&&!out.accounts.some(x=>x.id===a.id))out.accounts.push(a);
  if(!out.accounts.length)out.accounts=remote.accounts.length?remote.accounts:local.accounts;
  return out;
}
function showCloud(status){
  $('#syncText').textContent=!user?'Guardados neste dispositivo.':{wait:'A guardar na tua conta…',ok:'Guardados na tua conta.',offline:'Sem internet. Guarda quando voltar.',error:'Ainda não ficou guardado na conta.'}[status]||'A ligar à tua conta…';
  $('#footerText').textContent=user?'Os dados ficam guardados na tua conta.':'Os dados ficam guardados localmente neste dispositivo.';
}
function applyCloud(next){
  state={...newSeed(),...next};budgetLevels=null;localStorage.setItem(dataKey(),JSON.stringify(state));setupMonth();render();
}
async function cloudRun(id){
  await authReady;const table=()=>authClient.from('santander_control_data');
  for(let i=0;i<5;i++){
    const {data:{session}}=await authClient.auth.getSession();if(session?.user.id!==id)throw new Error('sessão');
    const meta=readMeta(id),head=await table().select('version').eq('user_id',id).maybeSingle();if(head.error)throw head.error;
    let row=head.data,remote=null;
    if(row&&row.version!==meta?.version){
      const full=await table().select('version,data').eq('user_id',id).maybeSingle();if(full.error)throw full.error;row=full.data;
      if(row){if(!Array.isArray(row.data?.transactions)||!Array.isArray(row.data?.accounts))throw new Error('dados inválidos');remote=plain({...newSeed(),...row.data})}
    }
    if(user?.id!==id)return;
    const local=plain(state),seed=plain(newSeed());
    if(!row&&!meta&&same(local,seed))return;
    const next=remote?mergeStates(meta?.base||seed,local,remote,!meta):local;
    if(remote&&!same(next,local)){applyCloud(next);if(!meta)notify('Dados da tua conta carregados.')}
    const known=remote||(row?meta.base:null);
    if(known&&same(next,known)){writeMeta(id,row.version,known);return}
    showCloud('wait');
    const res=row?await table().update({data:next,version:row.version+1,updated_at:new Date().toISOString()}).eq('user_id',id).eq('version',row.version).select('version'):await table().insert({user_id:id,data:next,version:1}).select('version');
    if(res.error){if(res.error.code==='23505')continue;throw res.error}
    if(!res.data.length)continue; /* outro dispositivo guardou primeiro: volta a ler e a juntar */
    writeMeta(id,res.data[0].version,next);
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
    cloudJob=null;if(user?.id!==id)return ok;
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
function forgetDevice(id){localStorage.removeItem(GUEST_KEY+':'+id);localStorage.removeItem(META_KEY(id))}
addEventListener('online',cloudSync);addEventListener('focus',cloudSync);
addEventListener('offline',()=>{if(user)showCloud('offline')});
document.addEventListener('visibilitychange',cloudSync);
setInterval(()=>{if(!document.hidden)cloudSync()},20000);
showCloud();
if(user)setTimeout(cloudSync,0);
