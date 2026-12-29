/* Contas, orçamentos, dívidas e passagem dos antigos objetivos para cofres */
const DIALOGS=['accountBackdrop','budgetBackdrop','debtBackdrop','settleBackdrop','wishBackdrop','boughtBackdrop','bulkBackdrop','tagBackdrop','ruleBackdrop','assetBackdrop','refundBackdrop','potBackdrop'];
const openDialog=id=>{$('#'+id).classList.add('open');$('#'+id).setAttribute('aria-hidden','false')};
function closeDialogs(){DIALOGS.forEach(id=>{$('#'+id).classList.remove('open');$('#'+id).setAttribute('aria-hidden','true')})}
document.addEventListener('click',e=>{if(e.target.closest('[data-close-dialog]')||DIALOGS.includes(e.target.id))closeDialogs()});
/* Botões de símbolo: onPick recebe o valor escolhido */
function pickButtons(box,values,chosen,onPick,label){
  box.innerHTML=values.map(v=>label?'<button type="button" class="cat-option'+(v===chosen?' on':'')+'" data-v="'+esc(v)+'" aria-pressed="'+(v===chosen)+'">'+icon(catIcon(v,'shapes',label==='income'?'income':'expense'))+'<span>'+esc(v)+'</span></button>':'<button type="button" class="pick'+(v===chosen?' on':'')+'" data-pick-icon data-v="'+v+'" aria-label="'+v+'" aria-pressed="'+(v===chosen)+'">'+icon(v)+'</button>').join('');
  box.onclick=e=>{const b=e.target.closest('[data-v]');if(b){onPick(b.dataset.v);pickButtons(box,values,b.dataset.v,onPick,label)}};
}

/* ---------- Contas ---------- */
const ACCOUNT_ICONS=['landmark','piggy-bank','wallet','banknote','credit-card','smartphone','briefcase-business','hand-coins','house','car','plane','gift'];
let editingAccount=null,accountPick='landmark';
function openAccount(id){
  const a=state.accounts.find(x=>x.id===id);editingAccount=a?.id||null;$('#accountForm').reset();
  $('#accountTitle').textContent=a?'Editar conta':'Nova conta';$('#accountNameInput').value=a?.name||'';$('#accountOpening').value=a?a.opening||0:'';
  accountPick=a?accountIcon(a):'landmark';pickButtons($('#accountIcons'),ACCOUNT_ICONS,accountPick,v=>accountPick=v);openDialog('accountBackdrop');$('#accountNameInput').focus();
}
$('#addAccount').onclick=()=>openAccount();
$('#accountForm').addEventListener('submit',e=>{
  e.preventDefault();const name=$('#accountNameInput').value.trim(),opening=Number($('#accountOpening').value||0),a=state.accounts.find(x=>x.id===editingAccount);if(!name||!Number.isFinite(opening))return;
  if(a)Object.assign(a,{name,opening,icon:accountPick});else state.accounts.push({id:crypto.randomUUID(),name,type:'Conta pessoal',opening,icon:accountPick});
  save();closeDialogs();notify(a?'Conta atualizada.':'Conta adicionada.');
});

/* ---------- Orçamentos ---------- */
let editingBudget=null,budgetPick='',budgetLevels=null,budgetOwner=null;
const budgetUsed=b=>active().filter(t=>t.type==='expense'&&inCategory(t,b.category)&&t.date.startsWith(today().slice(0,7))).flatMap(parts).filter(p=>p.category===b.category).reduce((s,p)=>s+cents(p.amount),0)/100;
const budgetLevel=b=>{const u=cents(budgetUsed(b)),l=cents(b.limit);return u>=l?2:u>=l*.8?1:0};
const budgetText=(b,level)=>{const over=cents(budgetUsed(b))-cents(b.limit);return level===2?(over>0?'Passaste o orçamento de '+b.category+' em '+money(over/100)+'.':'Chegaste ao limite do orçamento de '+b.category+'.'):'Já gastaste '+Math.floor(budgetUsed(b)/b.limit*100)+'% do orçamento de '+b.category+'. Restam '+money(-over/100)+'.'};
function openBudget(id){
  const b=state.budgets.find(x=>x.id===id),all=categoriesOf('expense'),free=all.filter(c=>c===b?.category||!state.budgets.some(x=>x.category===c));
  if(!free.length){notify('Todas as categorias já têm orçamento.');return}
  editingBudget=b?.id||null;$('#budgetForm').reset();$('#budgetTitle').textContent=b?'Editar orçamento':'Novo orçamento';$('#budgetLimit').value=b?.limit||'';
  budgetPick=free.includes(b?.category)?b.category:'';pickButtons($('#budgetCategories'),free,budgetPick,v=>budgetPick=v,true);openDialog('budgetBackdrop');
}
$('#addBudget').onclick=()=>openBudget();
$('#budgetForm').addEventListener('submit',e=>{
  e.preventDefault();const limit=Number($('#budgetLimit').value),b=state.budgets.find(x=>x.id===editingBudget);if(!(limit>0))return;if(!budgetPick){notify('Escolhe uma categoria.');return}
  if(b)Object.assign(b,{category:budgetPick,limit});else state.budgets.push({id:crypto.randomUUID(),category:budgetPick,limit});
  save();closeDialogs();notify(b?'Orçamento atualizado.':'Orçamento criado.');
});
function renderBudgets(){
  const known=categoriesOf('expense');
  $('#budgetGrid').innerHTML=state.budgets.map(b=>{const used=budgetUsed(b),level=budgetLevel(b),pct=used/b.limit*100,left=cents(b.limit)-cents(used),lost=!known.includes(b.category);
    return '<article class="budget-card"><div class="account-top"><span>ORÇAMENTO MENSAL</span><span class="account-symbol">'+icon(catIcon(b.category,'chart-pie'))+'</span></div><h3>'+esc(b.category)+'</h3><p>'+(lost?'Esta categoria não existe. Edita para escolher outra.':'Limite deste mês')+'</p><div class="goal-amount">'+money(used)+' <small>de '+money(b.limit)+'</small></div><div class="progress"><span style="width:'+Math.min(100,pct)+'%;background:'+['#14845b','#d98a00','#ec0000'][level]+'"></span></div><div class="budget-meta"><span>'+Math.floor(pct)+'% usado</span><span class="'+(left<0?'negative':'')+'">'+(left<0?money(-left/100)+' a mais':money(left/100)+' por gastar')+'</span></div><div class="card-actions"><button class="small-action" data-budget-edit="'+b.id+'">Editar</button><button class="small-action" data-budget-delete="'+b.id+'">Remover</button></div></article>'}).join('')||'<div class="empty-small">Ainda não definiste orçamentos.</div>';
  const list=state.budgets.map(b=>[b,budgetLevel(b)]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]);
  $('#budgetAlerts').innerHTML=list.map(([b,l])=>'<button class="budget-alert'+(l===2?' over':'')+'" data-budget-alert>'+icon('triangle-alert')+'<span>'+esc(budgetText(b,l))+'</span></button>').join('');
  /* Avisa só quando um orçamento sobe de nível, e não ao abrir a app ou trocar de conta */
  const now=Object.fromEntries(state.budgets.map(b=>[b.id,budgetLevel(b)])),owner=dataKey();
  if(budgetOwner===owner&&budgetLevels){const up=state.budgets.filter(b=>b.id in budgetLevels&&now[b.id]>budgetLevels[b.id]).sort((a,b)=>now[b.id]-now[a.id])[0];if(up)setTimeout(()=>notify(budgetText(up,now[up.id])),0)}
  budgetLevels=now;budgetOwner=owner;
}

/* ---------- Acertos: eu devo e devem-me ----------
   Um pagamento ligado a um movimento (tx) vale o que o movimento valer: se for editado, anulado ou eliminado, a dívida acompanha. */
let editingDebt=null,settling=null;
const paymentAmount=p=>{if(!p.tx)return p.amount;const t=state.transactions.find(x=>x.id===p.tx);return t&&!t.voided?t.amount:0};
const debtPaid=d=>d.payments.reduce((s,p)=>s+cents(paymentAmount(p)),0),debtLeft=d=>Math.max(0,cents(d.amount)-debtPaid(d))/100;
function placeOptions(none){return (none?'<option value="">Não mexer no saldo</option>':'')+'<optgroup label="Contas">'+state.accounts.map(a=>'<option value="'+a.id+'">'+esc(a.name)+'</option>').join('')+'</optgroup>'+(state.vaults.length?'<optgroup label="Cofres">'+state.vaults.map(v=>'<option value="'+v.id+'">'+esc(vaultLabel(v))+'</option>').join('')+'</optgroup>':'')+(state.pots.length?'<optgroup label="Potes">'+state.pots.map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join('')+'</optgroup>':'')}
/* Cria o movimento de dinheiro de uma dívida. Não conta como ganho nem despesa. Devolve null se o cofre não chega. */
function debtMovement(place,moneyIn,amount,date,description){
  const t={id:crypto.randomUUID(),description:description.slice(0,200),amount,date,type:'transfer',kind:moneyIn?'deposit':'withdraw',category:'Acertos',from:moneyIn?null:place,to:moneyIn?place:null},short=vaultShort(t);
  if(short){notify(bagName(short)+' só tem '+money(balance(short.id))+'.');return null}
  state.transactions.push(t);return t;
}
function updateDebtHint(){const owe=$('#debtDir').value==='owe';$('#debtPersonLabel').textContent=owe?'A quem deves?':'Quem te deve?';$('#debtPlaceLabel').textContent=owe?'Onde entrou o dinheiro que te emprestaram?':'De onde saiu o dinheiro que emprestaste?'}
function openDebt(id,dir='owe'){
  const d=state.debts.find(x=>x.id===id);editingDebt=d?.id||null;$('#debtForm').reset();$('#debtTitle').textContent=d?'Editar acerto':'Novo acerto';
  $('#debtDir').value=d?.dir||dir;$('#debtDir').disabled=!!d;$('#debtPerson').value=d?.person||'';$('#debtDescription').value=d?.description||'';$('#debtAmount').value=d?.amount||'';$('#debtDate').value=d?.date||today();$('#debtDue').value=d?.due||'';
  $('#debtPlace').innerHTML=placeOptions(true);$('#debtPlaceField').hidden=!!d;updateDebtHint();openDialog('debtBackdrop');$('#debtPerson').focus();
}
$('#addDebt').onclick=()=>openDebt();$('#debtDir').onchange=updateDebtHint;
$('#debtForm').addEventListener('submit',e=>{
  e.preventDefault();const person=$('#debtPerson').value.trim(),amount=Number($('#debtAmount').value),date=$('#debtDate').value,due=$('#debtDue').value,description=$('#debtDescription').value.trim(),dir=$('#debtDir').value,d=state.debts.find(x=>x.id===editingDebt),place=$('#debtPlace').value;
  if(!person||!(amount>0)||!date)return;
  if(d&&cents(amount)<debtPaid(d)){notify('Já foram pagos '+money(debtPaid(d)/100)+'. O valor não pode ser menor.');return}
  if(!d&&place&&!debtMovement(place,dir==='owe',amount,date,(dir==='owe'?'Emprestado por ':'Emprestado a ')+person))return;
  if(d)Object.assign(d,{person,amount,date,due,description});else state.debts.push({id:crypto.randomUUID(),dir,person,description,amount,date,due,payments:[]});
  save();closeDialogs();notify(d?'Acerto atualizado.':'Acerto guardado.');
});
function openSettle(id){
  const d=state.debts.find(x=>x.id===id);if(!d)return;settling=id;$('#settleForm').reset();const owe=d.dir==='owe';
  $('#settleTitle').textContent=owe?'Pagar a '+d.person:'Receber de '+d.person;$('#settleHint').textContent='Falta '+money(debtLeft(d))+'. Podes pôr só uma parte.';$('#settleAmount').value=debtLeft(d).toFixed(2);$('#settleDate').value=today();
  $('#settlePlaceLabel').textContent=owe?'De onde sai o dinheiro?':'Onde entra o dinheiro?';$('#settlePlace').innerHTML=placeOptions(true);$('#settlePlace').value=state.accounts[0].id;openDialog('settleBackdrop');$('#settleAmount').focus();
}
$('#settleForm').addEventListener('submit',e=>{
  e.preventDefault();const d=state.debts.find(x=>x.id===settling),amount=Number($('#settleAmount').value),date=$('#settleDate').value,place=$('#settlePlace').value;if(!d||!(amount>0)||!date)return;
  if(cents(amount)>cents(debtLeft(d))){notify('Só falta '+money(debtLeft(d))+'.');return}
  let tx;if(place){tx=debtMovement(place,d.dir==='owed',amount,date,(d.dir==='owe'?'Pago a ':'Recebido de ')+d.person);if(!tx)return}
  d.payments.push({id:crypto.randomUUID(),date,amount,...(tx&&{tx:tx.id})});save();closeDialogs();notify(debtLeft(d)?'Registado. Ainda falta '+money(debtLeft(d))+'.':'Contas acertadas.');
});
function debtCard(d){
  const left=debtLeft(d),done=!left,pct=Math.min(100,debtPaid(d)/cents(d.amount)*100),late=!done&&d.due&&d.due<today(),payments=d.payments.filter(p=>paymentAmount(p));
  return '<article class="debt-card'+(done?' done':'')+'"><div class="debt-top"><span class="avatar">'+esc([...d.person][0].toUpperCase())+'</span><div class="rec-text"><b>'+esc(d.person)+'</b><small>'+esc(d.description||'Sem descrição')+'</small></div><strong>'+(done?icon('check'):money(left))+'</strong></div>'+(payments.length||done?'<div class="progress"><span style="width:'+pct+'%;background:#14845b"></span></div>':'')+'<div class="budget-meta"><span>'+(done?'Acertado':payments.length?'Pago '+money(debtPaid(d)/100)+' de '+money(d.amount):'Desde '+fmtDate(d.date))+'</span><span class="'+(late?'negative':'')+'">'+(done?money(d.amount):d.due?(late?'Atrasado: ':'Até ')+fmtDate(d.due):'Sem prazo')+'</span></div>'+payments.map(p=>'<div class="debt-payment"><span>'+fmtDate(state.transactions.find(t=>t.id===p.tx)?.date||p.date)+'</span><span>'+money(paymentAmount(p))+'</span><button class="icon-action" data-payment-delete="'+d.id+' '+p.id+'" aria-label="Desfazer pagamento">'+icon('undo-2')+'</button></div>').join('')+'<div class="vault-actions">'+(done?'':'<button class="primary-button" data-debt-settle="'+d.id+'">'+(d.dir==='owe'?'Pagar':'Receber')+'</button>')+'<span class="spacer"></span><button class="icon-action" data-debt-edit="'+d.id+'" aria-label="Editar acerto">'+icon('pencil')+'</button><button class="icon-action" data-debt-delete="'+d.id+'" aria-label="Remover acerto">'+icon('trash-2')+'</button></div></article>';
}
function renderDebts(){
  const total=dir=>state.debts.filter(d=>d.dir===dir).reduce((s,d)=>s+cents(debtLeft(d)),0),owe=total('owe'),owed=total('owed'),net=owed-owe;
  $('#debtSummary').innerHTML=[['Eu devo',owe,owe?'negative':''],['Devem-me',owed,owed?'positive':''],['Diferença',net,'']].map(([n,v,c])=>'<article class="summary-card"><span class="muted">'+n+'</span><div class="money dark '+c+'">'+money(v/100)+'</div></article>').join('');
  [['owe','#oweList','Não deves nada a ninguém.'],['owed','#owedList','Ninguém te deve nada.']].forEach(([dir,box,empty])=>{$(box).innerHTML=state.debts.filter(d=>d.dir===dir).sort((a,b)=>!debtLeft(a)-!debtLeft(b)||(a.due||'9').localeCompare(b.due||'9')).map(debtCard).join('')||'<div class="empty-small">'+empty+'</div>'});
}
document.addEventListener('click',e=>{
  if(e.target.closest('[data-budget-alert]'))navigate('orcamentos');
  const el=e.target.closest('[data-account-edit],[data-budget-edit],[data-debt-settle],[data-debt-edit],[data-debt-delete],[data-payment-delete],[data-new-debt]');if(!el)return;const d=el.dataset;
  if(d.accountEdit)openAccount(d.accountEdit);if(d.budgetEdit)openBudget(d.budgetEdit);if(d.newDebt)openDebt(null,d.newDebt);if(d.debtSettle)openSettle(d.debtSettle);if(d.debtEdit)openDebt(d.debtEdit);
  if(d.debtDelete&&confirm('Remover este acerto? Os movimentos já registados nas contas ficam como estão.')){state.debts=state.debts.filter(x=>x.id!==d.debtDelete);save();notify('Acerto removido.')}
  if(d.paymentDelete){const [id,pid]=d.paymentDelete.split(' '),debt=state.debts.find(x=>x.id===id),p=debt?.payments.find(x=>x.id===pid);if(!p)return;if(p.tx)deleteMovement(p.tx);else if(confirm('Desfazer este pagamento?')){debt.payments=debt.payments.filter(x=>x!==p);save();notify('Pagamento desfeito.')}}
});

/* ---------- Objetivos antigos passam a cofres ----------
   O valor poupado sai da conta principal se lá houver que chegue. Se não, entra como depósito. */
function convertGoals(){
  /* Nome antigo da categoria destes movimentos */
  const renamed=state.transactions.filter(t=>t.kind&&t.category==='Dívidas');if(renamed.length){renamed.forEach(t=>t.category='Acertos');save()}
  if(!state.goals?.length)return;const main=state.accounts[0],n=state.goals.length;
  state.goals.forEach(g=>{
    if(!state.vaults.some(v=>v.id===g.id))state.vaults.push({id:g.id,name:g.name,description:'',target:g.target,deadline:/^\d{4}-\d{2}-\d{2}$/.test(g.deadline||'')?g.deadline:''});
    const id='goal:'+g.id;if(!(g.saved>0)||state.transactions.some(t=>t.id===id))return;const fromMain=cents(balance(main.id))>=cents(g.saved);
    state.transactions.push({id,description:('Objetivo '+g.name).slice(0,200),amount:g.saved,date:today(),type:'transfer',category:fromMain?'Transferência':'Depósito',...(!fromMain&&{kind:'deposit'}),from:fromMain?main.id:null,to:g.id});
  });
  state.goals=[];save();notify(n===1?'O teu objetivo passou para os Cofres.':'Os teus '+n+' objetivos passaram para os Cofres.');
}
function renderPlanning(){renderBudgets();renderDebts()}
