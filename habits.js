/* Selecionar vários movimentos, lista de desejos e dias sem gastar */

/* ---------- Selecionar vários ---------- */
let selecting=false,picked=new Set(),bulkCategory='';
const pickedMovements=()=>state.transactions.filter(t=>picked.has(t.id));
function stopSelecting(){if(!selecting)return;selecting=false;picked.clear();render()}
function renderSelection(){
  /* Só ficam escolhidos os movimentos à vista, para nunca mexer em algo escondido por um filtro */
  const rows=$$('#allRows [data-movement]'),shown=new Set([...rows].map(r=>r.dataset.movement));
  picked=new Set([...picked].filter(id=>shown.has(id)));if(!shown.size)selecting=false;
  document.body.classList.toggle('selecting',selecting);$('#selectMode').hidden=selecting||!shown.size;$('#selectBar').hidden=!selecting;if(!selecting)return;
  rows.forEach(r=>{const on=picked.has(r.dataset.movement),name=r.querySelector('.movement-title');r.classList.toggle('picked',on);const box=document.createElement('input');box.type='checkbox';box.className='row-check';box.checked=on;box.setAttribute('aria-label','Selecionar '+name.textContent);r.querySelector('.movement-name').prepend(box)});
  updateSelectBar();
}
function updateSelectBar(){
  const list=pickedMovements(),n=list.length;$('#selectCount').textContent=n===1?'1 selecionado':n+' selecionados';$('#selectAll').textContent=n===$$('#allRows [data-movement]').length?'Nenhum':'Todos';
  $('#bulkVoid span:last-child').textContent=n&&list.every(t=>t.voided)?'Repor':'Anular';['bulkCategoryOpen','bulkTagOpen','bulkVoid','bulkDelete'].forEach(id=>$('#'+id).disabled=!n);
}
function togglePick(id){picked.has(id)?picked.delete(id):picked.add(id);const r=[...$$('#allRows [data-movement]')].find(x=>x.dataset.movement===id),on=picked.has(id);r?.classList.toggle('picked',on);if(r)r.querySelector('.row-check').checked=on;updateSelectBar()}
/* Em modo de seleção, tocar numa linha escolhe-a. Corre antes dos outros cliques da linha. */
document.addEventListener('click',e=>{if(!selecting)return;const r=e.target.closest('#allRows [data-movement]');if(!r)return;e.stopPropagation();const box=e.target.closest('.row-check');if(!box)e.preventDefault();togglePick(r.dataset.movement)},true);
$('#selectMode').onclick=()=>{selecting=true;render()};$('#selectCancel').onclick=stopSelecting;
$('#selectAll').onclick=()=>{const all=[...$$('#allRows [data-movement]')].map(r=>r.dataset.movement);picked=picked.size===all.length?new Set():new Set(all);render()};
/* Junta aos escolhidos os movimentos ligados a cofres já removidos, para as contas baterem certo */
const withLinked=list=>[...new Set(list.flatMap(linkedMovements))];
const extraNote=(all,list)=>all.length>list.length?'\n\nInclui mais '+(all.length-list.length)+' ligados a um cofre já removido.':'';
const plural=(n,one,many)=>n+' '+(n===1?one:many);
$('#bulkDelete').onclick=()=>{
  const list=pickedMovements(),all=withLinked(list);if(!list.length||!confirm('Eliminar '+plural(list.length,'movimento','movimentos')+'? O saldo é corrigido e não dá para desfazer.'+extraNote(all,list)))return;
  const gone=new Set(all);state.transactions=state.transactions.filter(t=>!gone.has(t));stopSelecting();save();notify(plural(all.length,'movimento eliminado','movimentos eliminados')+'.'+vaultWarning(all));
};
$('#bulkVoid').onclick=()=>{
  const list=pickedMovements();if(!list.length)return;let changed=[];
  if(list.every(t=>t.voided)){
    changed=withLinked(list).filter(t=>t.group||(t.type==='transfer'?[t.from,t.to]:[t.account]).every(placeExists));const lost=list.filter(t=>!changed.includes(t)).length;
    changed.forEach(t=>{t.voided=false;t.group=undefined});stopSelecting();save();notify(plural(changed.length,'movimento reposto','movimentos repostos')+'.'+(lost?' '+lost+' não, porque o cofre já foi removido.':'')+vaultWarning(changed));return;
  }
  const live=list.filter(t=>!t.voided),all=withLinked(live);if(!confirm('Anular '+plural(live.length,'movimento','movimentos')+'? Podes repô-los depois.'+extraNote(all,live)))return;
  live.forEach(t=>{if(t.voided)return;const set=linkedMovements(t),group=set.length>1?crypto.randomUUID():undefined;set.forEach(m=>{m.voided=true;m.group=group})});
  stopSelecting();save();notify(plural(all.length,'movimento anulado','movimentos anulados')+'.'+vaultWarning(all));
};
$('#bulkCategoryOpen').onclick=()=>{
  const list=pickedMovements(),types=new Set(list.map(t=>t.type));
  if(types.has('transfer')){notify('Transferências, depósitos e levantamentos não têm categoria para mudar.');return}
  if(types.size>1){notify('Escolhe só despesas ou só ganhos para mudar a categoria.');return}
  bulkCategory='';$('#bulkHint').textContent=plural(list.length,'movimento','movimentos');pickButtons($('#bulkCategories'),categoriesOf([...types][0]),'',v=>bulkCategory=v,true);openDialog('bulkBackdrop');
};
$('#bulkForm').addEventListener('submit',e=>{e.preventDefault();if(!bulkCategory){notify('Escolhe uma categoria.');return}const list=pickedMovements();list.forEach(t=>{t.category=bulkCategory;delete t.splits});closeDialogs();stopSelecting();save();notify(plural(list.length,'movimento passou','movimentos passaram')+' para '+bulkCategory+'.')});

/* ---------- Lista de desejos ---------- */
let editingWish=null;
const addDays=(iso,n)=>{const [y,m,d]=iso.split('-').map(Number);return isoDate(new Date(y,m-1,d+n))};
const dayDiff=(a,b)=>{const u=s=>{const [y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d)};return Math.round((u(b)-u(a))/864e5)};
const wishReady=w=>addDays(w.date,w.days)<=today();
const wishResult={bought:'Compraste',dropped:'Não compraste',vault:'Passou a cofre'};
function openWish(id){
  const w=state.wishes.find(x=>x.id===id);editingWish=w?.id||null;$('#wishForm').reset();$('#wishTitle').textContent=w?'Editar desejo':'Novo desejo';
  $('#wishName').value=w?.name||'';$('#wishPrice').value=w?.price||'';$('#wishNote').value=w?.note||'';const days=String(w?.days||7);if(![...$('#wishDays').options].some(o=>o.value===days))$('#wishDays').add(new Option(days+' dias',days));$('#wishDays').value=days;openDialog('wishBackdrop');$('#wishName').focus();
}
$('#addWish').onclick=()=>openWish();
$('#wishForm').addEventListener('submit',e=>{
  e.preventDefault();const name=$('#wishName').value.trim(),price=Number($('#wishPrice').value),note=$('#wishNote').value.trim(),days=Number($('#wishDays').value),w=state.wishes.find(x=>x.id===editingWish);if(!name||!(price>0))return;
  if(w)Object.assign(w,{name,price,note,days});else state.wishes.push({id:crypto.randomUUID(),name,price,note,days,date:today(),status:'waiting'});
  save();closeDialogs();notify(w?'Desejo atualizado.':'Guardado. Decides a '+fmtDate(addDays(today(),days))+'.');
});
const finishWish=(w,status)=>{w.status=status;w.decided=today()};
/* Chamado quando o movimento aberto por "Comprei" fica guardado */
function wishBought(id){const w=state.wishes.find(x=>x.id===id);if(w)finishWish(w,'bought')}
function wishCard(w){
  const passed=Math.max(0,Math.min(w.days,dayDiff(w.date,today()))),left=w.days-passed,ready=left<=0,after=cents(totals().balance)-cents(w.price);
  return '<article class="goal-card vault-card'+(ready?' wish-ready':'')+'"><div class="account-top"><span>'+(ready?'JÁ PODES DECIDIR':left===1?'FALTA 1 DIA':'FALTAM '+left+' DIAS')+'</span><span class="account-symbol">'+icon(ready?'heart':'hourglass')+'</span></div><h3>'+esc(w.name)+'</h3><p>'+esc(w.note||'Sem nota')+'</p><div class="goal-amount">'+money(w.price)+'</div><div class="progress"><span style="width:'+passed/w.days*100+'%;background:'+(ready?'#14845b':'#9298a0')+'"></span></div><p class="vault-plan'+(after<0?' late':'')+'">'+icon('wallet')+'<span>'+(after<0?'Não chega: faltam '+money(-after/100)+' no teu saldo.':'Se comprares, ficas com '+money(after/100)+'.')+'</span></p><div class="vault-actions wish-actions">'+(ready?'<button class="primary-button" data-wish-buy="'+w.id+'">Comprei</button><button class="outline-button" data-wish-vault="'+w.id+'">Passar a cofre</button>':'')+'<button class="outline-button" data-wish-drop="'+w.id+'">Já não quero</button><span class="spacer"></span><button class="icon-action" data-wish-edit="'+w.id+'" aria-label="Editar desejo">'+icon('pencil')+'</button></div></article>';
}
function renderWishes(){
  const wait=state.wishes.filter(w=>w.status==='waiting').sort((a,b)=>addDays(a.date,a.days).localeCompare(addDays(b.date,b.days))),ready=wait.filter(wishReady),done=state.wishes.filter(w=>w.status!=='waiting').sort((a,b)=>(b.decided||'').localeCompare(a.decided||'')),sum=l=>money(l.reduce((s,w)=>s+cents(w.price),0)/100);
  $('#wishSummary').innerHTML=[['Total na lista',sum(wait)],['Prontos a decidir',ready.length],['Que não gastaste',sum(done.filter(w=>w.status==='dropped'))]].map(([n,v])=>'<article class="summary-card"><span class="muted">'+n+'</span><div class="money dark">'+v+'</div></article>').join('');
  $('#wishGrid').innerHTML=wait.map(wishCard).join('')||'<div class="empty-small">A lista está vazia. Junta aqui o que te apetece comprar e decide com calma.</div>';
  $('#wishDone').hidden=!done.length;$('#wishDoneList').innerHTML=done.map(w=>'<div class="rec-row"><div class="rec-text"><b>'+esc(w.name)+'</b><small>'+wishResult[w.status]+' · '+fmtDate(w.decided||w.date)+'</small></div><span class="rec-amount">'+money(w.price)+'</span><div class="rec-actions"><button class="icon-action" data-wish-back="'+w.id+'" aria-label="Voltar a pôr na lista">'+icon('undo-2')+'</button><button class="icon-action" data-wish-delete="'+w.id+'" aria-label="Remover">'+icon('trash-2')+'</button></div></div>').join('');
  $('#wishAlert').innerHTML=ready.length?'<button class="budget-alert calm" data-go-wishes>'+icon('heart')+'<span>'+(ready.length===1?'Já podes decidir sobre '+esc(ready[0].name)+'. Ainda queres?':'Já podes decidir sobre '+ready.length+' desejos.')+'</span></button>':'';
}
document.addEventListener('click',e=>{
  if(e.target.closest('[data-go-wishes]')){navigate('desejos');return}
  const el=e.target.closest('[data-wish-buy],[data-wish-vault],[data-wish-drop],[data-wish-edit],[data-wish-back],[data-wish-delete]');if(!el)return;const d=el.dataset,w=state.wishes.find(x=>x.id===Object.values(d)[0]);if(!w)return;
  if(d.wishEdit)openWish(w.id);
  if(d.wishBuy){openModal();if(!$('#modalBackdrop').classList.contains('open'))return;pendingWish=w.id;$('#description').value=w.name;$('#amount').value=w.price;$('#repeatField').hidden=true;if(categoriesOf('expense').includes('Compras')){$('#category').value='Compras';renderCategoryPicker()}}
  if(d.wishVault){state.vaults.push({id:crypto.randomUUID(),name:w.name.slice(0,40),description:(w.note||'').slice(0,120),target:w.price,deadline:''});finishWish(w,'vault');save();navigate('cofres');notify('Cofre criado. Já podes começar a juntar.')}
  if(d.wishDrop){finishWish(w,'dropped');save();notify('Menos '+money(w.price)+' gastos.')}
  if(d.wishBack){w.status='waiting';delete w.decided;save();notify('Voltou à lista.')}
  if(d.wishDelete&&confirm('Remover '+w.name+' do histórico?')){state.wishes=state.wishes.filter(x=>x!==w);save();notify('Removido.')}
});

/* ---------- Comprei o que estava no cofre ----------
   Regista a despesa a partir do cofre. O que sobra volta para a conta principal e o que falta sai de lá, para o cofre ficar a zero. */
let buyingVault=null;
const vaultRecurring=id=>state.recurring.filter(r=>!r.paused&&[r.account,r.from,r.to].includes(id));
function openBought(id){
  const v=state.vaults.find(x=>x.id===id);if(!v)return;buyingVault=id;$('#boughtForm').reset();$('#boughtTitle').textContent=v.name;
  const list=categoriesOf('expense');$('#boughtCategory').innerHTML=list.map(c=>'<option>'+esc(c)+'</option>').join('');if(list.includes('Compras'))$('#boughtCategory').value='Compras';
  $('#boughtPrice').value='';boughtHint();openDialog('boughtBackdrop');$('#boughtPrice').focus();
}
function boughtHint(){
  const v=state.vaults.find(x=>x.id===buyingVault),price=cents(Number($('#boughtPrice').value)),main=state.accounts[0];if(!v)return;
  const saved=cents(balance(v.id)),left=saved-price,recs=vaultRecurring(v.id).length,name=main?.name||'a conta';
  $('#boughtHint').textContent=(!(price>0)?'Tens '+money(saved/100)+' neste cofre.':!left?'É exatamente o que tens no cofre.':left>0?'Sobram '+money(left/100)+', que voltam para '+name+'.':'Faltam '+money(-left/100)+', que saem de '+name+'.'+(main&&cents(balance(main.id))+left<0?' Essa conta fica com saldo negativo.':''))+(recs?' Os movimentos recorrentes deste cofre ficam em pausa.':'');
}
$('#boughtPrice').oninput=boughtHint;
$('#boughtForm').addEventListener('submit',e=>{
  e.preventDefault();const v=state.vaults.find(x=>x.id===buyingVault),price=cents(Number($('#boughtPrice').value)),main=state.accounts[0];if(!v||!(price>0))return;
  const left=cents(balance(v.id))-price,tx={id:crypto.randomUUID(),description:v.name,amount:price/100,date:today(),type:'expense',category:$('#boughtCategory').value,account:v.id};let extra;
  if(left){if(!main){notify('Adiciona primeiro uma conta.');return}
    extra={id:crypto.randomUUID(),description:(left>0?'Sobra do cofre ':'Falta no cofre ')+v.name,amount:Math.abs(left)/100,date:today(),type:'transfer',category:'Transferência',from:left>0?v.id:main.id,to:left>0?main.id:v.id};state.transactions.push(extra)}
  state.transactions.push(tx);vaultRecurring(v.id).forEach(r=>r.paused=true);v.bought={tx:tx.id,...(extra&&{extra:extra.id})};
  save();closeDialogs();notify('Compra registada: '+money(price/100)+'.');
});
function renderBought(){
  const list=state.vaults.filter(isBought).map(v=>({v,t:state.transactions.find(t=>t.id===v.bought.tx)})).sort((a,b)=>b.t.date.localeCompare(a.t.date));
  $('#vaultDone').hidden=!list.length;$('#vaultDoneList').innerHTML=list.map(({v,t})=>'<div class="rec-row"><div class="rec-text"><b>'+esc(v.name)+'</b><small>Compraste · '+fmtDate(t.date)+' · Meta '+money(v.target)+'</small></div><span class="rec-amount">'+money(t.amount)+'</span><div class="rec-actions"><button class="icon-action" data-vault-unbuy="'+v.id+'" aria-label="Desfazer compra">'+icon('undo-2')+'</button><button class="icon-action" data-vault-delete="'+v.id+'" aria-label="Remover cofre">'+icon('trash-2')+'</button></div></div>').join('');
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-vault-buy],[data-vault-unbuy]');if(!el)return;if(el.dataset.vaultBuy){openBought(el.dataset.vaultBuy);return}
  const v=state.vaults.find(x=>x.id===el.dataset.vaultUnbuy);if(!v?.bought||!confirm('Desfazer a compra de '+v.name+'? A despesa é eliminada e o dinheiro volta ao cofre.'))return;
  const {tx,extra}=v.bought;state.transactions=state.transactions.filter(t=>t.id!==tx&&t.id!==extra);delete v.bought;cheerLevels=null;save();notify('Compra desfeita. O dinheiro voltou ao cofre.');
});

/* ---------- Dias sem gastar ----------
   Conta despesas feitas por ti. Recorrentes, acertos, transferências e levantamentos não interrompem a contagem. */
function noSpend(){
  const now=today(),mine=active().filter(t=>t.date<=now);if(!mine.length)return null;
  const start=mine.reduce((m,t)=>t.date<m?t.date:m,now),spent=new Set(mine.filter(t=>t.type==='expense'&&!t.recurring).map(t=>t.date)),days=[...spent].sort();
  let best=0,from=start;days.forEach(d=>{best=Math.max(best,dayDiff(from,d));from=addDays(d,1)});
  const current=dayDiff(from,now)+1;return {start,spent,current,best:Math.max(best,current)};
}
function renderNoSpend(){
  const n=noSpend();$('#noSpendPanel').hidden=!n;if(!n)return;const now=today(),[y,m]=now.split('-').map(Number),last=new Date(y,m,0).getDate(),lead=(new Date(y,m-1,1).getDay()+6)%7;let good=0,cells='';
  for(let d=1;d<=last;d++){const day=isoDate(new Date(y,m-1,d)),kind=day>now||day<n.start?'none':n.spent.has(day)?'spent':'free';if(kind==='free')good++;cells+='<span class="day '+kind+(day===now?' now':'')+'">'+d+'</span>'}
  $('#noSpendNow').textContent=n.current;$('#noSpendText').textContent=n.current===1?'dia seguido sem gastar':'dias seguidos sem gastar';$('#noSpendNote').textContent=n.current?(n.current>=n.best&&n.current>1?'É o teu recorde. Continua!':'Recorde: '+plural(n.best,'dia','dias')+'.'):'Hoje já gastaste. Recorde: '+plural(n.best,'dia','dias')+'.';
  $('#noSpendMonth').textContent=plural(good,'dia','dias')+' sem gastar em '+new Date(y,m-1,1).toLocaleDateString('pt-PT',{month:'long'});
  $('#noSpendDays').innerHTML='STQQSSD'.split('').map(l=>'<i>'+l+'</i>').join('')+'<b style="grid-column:span '+lead+'"'+(lead?'':' hidden')+'></b>'+cells;
}
function renderHabits(){renderSelection();renderWishes();renderNoSpend()}
