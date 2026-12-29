/* Distribuição automática: o dinheiro que entra divide-se por potes, cada um com cor, nome e percentagem.
   A divisão fica guardada no próprio movimento (t.pots), por isso editar, anular ou eliminar acerta os potes sozinho.
   O dinheiro do pote sai da conta onde entrou; o que não foi distribuído fica nessa conta. */
const POT_COLORS=['#2f6fed','#14845b','#d98a00','#8b5cf6','#e0457b','#0e9aa7','#c2571a','#5b6b82','#7a9a01','#b02a37'],MAX_POTS=POT_COLORS.length;
const potColor=p=>/^#[0-9a-f]{6}$/i.test(p?.color||'')?p.color:'#5b6b82',potPct=list=>list.reduce((s,p)=>s+(p.pct||0),0);
/* Parte um valor pelas percentagens, ao cêntimo. Os cêntimos que sobram do arredondamento vão para as maiores frações. */
function shareOut(amount,list){
  const total=cents(amount),base=Math.max(100,potPct(list)),rows=list.map(p=>{const raw=total*p.pct,c=Math.floor(raw/base);return {id:p.id,pct:p.pct,c,rest:raw-c*base}});
  let left=Math.floor(total*potPct(list)/base)-rows.reduce((s,r)=>s+r.c,0);[...rows].sort((a,b)=>b.rest-a.rest).forEach(r=>{if(left>0){r.c++;left--}});
  const out=rows.filter(r=>r.c>0).map(r=>({id:r.id,pct:r.pct,amount:r.c/100}));return out.length?out:undefined;
}
/* Só conta dinheiro novo que entra numa conta: ganhos e depósitos. Reembolsos, empréstimos e transferências ficam de fora. */
const potEligible=t=>!!t&&!t.refundOf&&(t.type==='income'||isDeposit(t)&&t.category==='Depósito')&&state.accounts.some(a=>a.id===(t.account??t.to));
/* Ao editar um ganho mantém-se a divisão que ele tinha, com as percentagens desse dia */
function potShares(t,old){
  if(!potEligible(t))return undefined;
  if(potEligible(old))return old.pots?shareOut(t.amount,old.pots.filter(p=>state.pots.some(x=>x.id===p.id))):undefined;
  return state.autoSplit?shareOut(t.amount,state.pots):undefined;
}
function withPots(t,old){const {pots,...rest}=t,s=potShares(rest,old);return s?{...rest,pots:s}:rest}
const potById=id=>state.pots.find(p=>p.id===id),potDot=p=>'<i class="pot-dot" style="background:'+potColor(p)+'"></i>';
const potSplitText=t=>t.pots?.length?' Distribuído por '+(t.pots.length===1?'1 pote':t.pots.length+' potes')+'.':'';
function potBadge(t){return t.pots?.length?'<span class="pot-badge" title="'+esc(t.pots.map(p=>(potById(p.id)?.name||'Pote')+': '+money(p.amount)).join(' · '))+'">'+t.pots.map(p=>potDot(potById(p.id))).join('')+'</span>':''}
function potLines(t){
  if(!t.pots?.length)return '';const rest=cents(t.amount)-t.pots.reduce((s,p)=>s+cents(p.amount),0);
  return t.pots.map(p=>'<div>'+potDot(potById(p.id))+'<span>'+esc(potById(p.id)?.name||'Pote')+'</span><b>'+money(p.amount)+'</b></div>').join('')+(rest?'<div><i class="pot-dot rest"></i><span>Fica em '+esc(placeName(t.account??t.to))+'</span><b>'+money(rest/100)+'</b></div>':'');
}
/* Na janela de movimento, mostra para onde vai o dinheiro */
function updatePotPreview(){
  const amount=Number($('#amount').value),deposit=activeType==='transfer'&&$('#transferKind').value==='deposit',old=editing?.mode==='tx'?state.transactions.find(t=>t.id===editing.id):null;
  const t=deposit?{type:'transfer',kind:'deposit',category:old?.kind==='deposit'?old.category:'Depósito',refundOf:old?.refundOf,from:null,to:$('#toPlace').value,amount}:{type:activeType,account:$('#account').value,amount};
  const lines=amount>0?potLines(withPots(t,old)):'';$('#potPreview').hidden=!lines;$('#potPreview').innerHTML=lines?'<b class="pot-preview-title">Distribuição automática</b>'+lines:'';
}
$('#movementForm').addEventListener('input',updatePotPreview);$('#movementForm').addEventListener('change',updatePotPreview);

/* ---------- Mostrar ---------- */
const potBar=list=>'<div class="pot-bar" aria-hidden="true">'+list.filter(p=>p.pct>0).map(p=>'<span style="flex:'+p.pct+' 0 0;background:'+potColor(p)+'"></span>').join('')+(potPct(list)<100?'<span class="rest" style="flex:'+(100-potPct(list))+' 0 0"></span>':'')+'</div>';
function renderPots(){
  const list=state.pots,left=100-potPct(list),on=state.autoSplit&&list.length>0;
  $('#potToggle').classList.toggle('on',on);$('#potToggle').setAttribute('aria-checked',on);
  $('#potInfo').textContent=!list.length?'Divide sozinho o dinheiro que entra por potes à tua escolha.':on?'Ligada. Cada ganho ou depósito numa conta é dividido ao guardar.':'Desligada. O dinheiro que entra fica todo na conta.';
  $('#potEdit').innerHTML='<span data-icon>'+icon(list.length?'pencil':'plus')+'</span>'+(list.length?'Configurar potes':'Criar potes');
  $('#potSummary').innerHTML=list.length?potBar(list)+'<div class="pot-legend">'+list.map(p=>'<div>'+potDot(p)+'<span>'+esc(p.name)+'</span><b>'+p.pct+'%</b></div>').join('')+(left>0?'<div><i class="pot-dot rest"></i><span>Fica na conta</span><b>'+left+'%</b></div>':'')+'</div>':'';
  $('#potSection').hidden=!list.length;
  $('#potGrid').innerHTML=list.map(p=>{const b=balance(p.id);return '<article class="account-card pot-card" style="--pot:'+potColor(p)+'"><div class="account-top"><span>'+p.pct+'% do que entra</span><span class="account-symbol">'+icon('amphora')+'</span></div><h3>'+esc(p.name)+'</h3><p>Disponível</p><div class="account-balance'+(cents(b)<0?' negative':'')+'">'+money(b)+'</div><div class="card-actions"><button class="small-action" data-pot-spend="'+p.id+'">Gastar</button><button class="small-action" data-pot-move="'+p.id+'">Transferir</button></div></article>'}).join('');
}
$('#potToggle').onclick=()=>{if(!state.pots.length){openPots();return}state.autoSplit=!state.autoSplit;save();notify(state.autoSplit?'Distribuição automática ligada.':'Distribuição desligada. O dinheiro dos potes fica onde está.')};
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-pot-spend],[data-pot-move],[data-pot-config]');if(!el)return;
  if(el.dataset.potConfig!==undefined)openPots();
  if(el.dataset.potSpend){openModal();$('#account').value=el.dataset.potSpend;updateVaultChoice()}
  if(el.dataset.potMove)openTransfer(el.dataset.potMove,state.accounts[0].id);
});

/* ---------- Configurar ---------- */
let potDraft=[],potPalette=-1;
const newPot=()=>({id:crypto.randomUUID(),name:'',color:POT_COLORS.find(c=>!potDraft.some(p=>p.color===c))||POT_COLORS[0],pct:0});
function openPots(){
  potDraft=state.pots.map(p=>({...p}));potPalette=-1;if(!potDraft.length)for(let i=0;i<3;i++)potDraft.push(newPot());
  drawPots();openDialog('potBackdrop');
}
function potStatus(){
  const sum=potPct(potDraft),el=$('#potLeft');$('#potBar').innerHTML=potBar(potDraft);el.classList.toggle('bad',sum>100);$('#potSave').disabled=sum>100;
  el.textContent=sum>100?'Passa '+(sum-100)+'% do máximo de 100%. Baixa algum pote.':sum===100?'100% distribuído. Não fica nada na conta.':sum+'% distribuído. '+(100-sum)+'% fica na conta.';
}
function drawPots(){
  $('#potCount').textContent=potDraft.length;$('#potLess').disabled=potDraft.length<2;$('#potMore').disabled=potDraft.length>=MAX_POTS;
  $('#potRows').innerHTML=potDraft.map((p,i)=>'<div class="pot-row"><button type="button" class="pot-swatch" data-pot-color="'+i+'" style="background:'+potColor(p)+'" aria-label="Cor do pote '+(i+1)+'" aria-expanded="'+(potPalette===i)+'"></button><input data-pot-name="'+i+'" maxlength="30" placeholder="Nome do pote" aria-label="Nome do pote '+(i+1)+'" value="'+esc(p.name)+'" autocomplete="off"><span class="pot-pct"><input data-pot-pct="'+i+'" type="number" min="0" max="100" step="1" inputmode="numeric" placeholder="0" aria-label="Percentagem do pote '+(i+1)+'" value="'+(p.pct||'')+'"><i>%</i></span><button type="button" class="icon-action" data-pot-remove="'+i+'" aria-label="Retirar pote"'+(potDraft.length<2?' disabled':'')+'>'+icon('trash-2')+'</button></div>'+(potPalette===i?'<div class="pot-palette">'+POT_COLORS.map(c=>{const taken=potDraft.some((x,j)=>j!==i&&x.color===c);return '<button type="button" data-pot-pick="'+c+'" style="background:'+c+'" aria-label="Cor '+c+(taken?', já usada':'')+'" aria-pressed="'+(p.color===c)+'"'+(taken?' disabled':'')+'></button>'}).join('')+'</div>':'')).join('');potStatus();
}
$('#potEdit').onclick=openPots;
$('#potMore').onclick=()=>{if(potDraft.length<MAX_POTS)potDraft.push(newPot());potPalette=-1;drawPots()};
$('#potLess').onclick=()=>{if(potDraft.length>1)potDraft.pop();potPalette=-1;drawPots()};
$('#potEven').onclick=()=>{const n=potDraft.length,base=Math.floor(100/n);potDraft.forEach((p,i)=>p.pct=base+(i<100-base*n?1:0));drawPots()};
$('#potRows').addEventListener('input',e=>{const d=e.target.dataset;if(d.potName!==undefined)potDraft[d.potName].name=e.target.value;if(d.potPct!==undefined){const v=Math.min(100,Math.max(0,Math.trunc(Number(e.target.value)||0)));if(e.target.value!==''&&String(v)!==e.target.value)e.target.value=v;potDraft[d.potPct].pct=v;potStatus()}});
$('#potRows').addEventListener('click',e=>{
  const b=e.target.closest('[data-pot-color],[data-pot-pick],[data-pot-remove]');if(!b)return;const d=b.dataset;
  if(d.potColor!==undefined)potPalette=potPalette===Number(d.potColor)?-1:Number(d.potColor);
  if(d.potPick){potDraft[potPalette].color=d.potPick;potPalette=-1}
  if(d.potRemove!==undefined){potDraft.splice(Number(d.potRemove),1);potPalette=-1}
  drawPots();
});
/* Retira potes sem perder dinheiro: as entradas voltam à conta onde caíram, e o que foi pago ou transferido passa para a conta principal */
function dropPots(ids){
  const gone=new Set(ids),main=state.accounts[0].id,swap=x=>gone.has(x)?main:x;
  const fix=t=>{const o={...t};if(o.pots){o.pots=o.pots.filter(p=>!gone.has(p.id));if(!o.pots.length)delete o.pots}if(o.type==='transfer'){o.from=swap(o.from);o.to=swap(o.to)}else o.account=swap(o.account);return o},real=t=>t.type!=='transfer'||t.from!==t.to;
  for(const k of ['transactions','recurring','templates'])state[k]=state[k].map(fix).filter(real);
}
$('#potForm').addEventListener('submit',e=>{
  e.preventDefault();const list=potDraft.map(p=>({...p,name:p.name.trim()})),names=list.map(p=>fold(p.name));
  if(names.some(n=>!n)){notify('Dá um nome a cada pote.');$$('[data-pot-name]')[names.findIndex(n=>!n)].focus();return}
  if(new Set(names).size!==names.length){notify('Há dois potes com o mesmo nome.');return}
  if(potPct(list)>100){notify('As percentagens passam dos 100%.');return}if(!potPct(list)){notify('Põe uma percentagem em pelo menos um pote.');return}
  const gone=state.pots.filter(p=>!list.some(x=>x.id===p.id)),used=gone.filter(p=>[...state.transactions,...state.recurring].some(t=>[t.account,t.from,t.to].includes(p.id)||t.pots?.some(x=>x.id===p.id)));
  if(used.length&&!confirm('Retirar '+used.map(p=>p.name+' ('+money(balance(p.id))+')').join(', ')+'?\n\nO dinheiro volta para a conta, e o que pagaste com '+(used.length===1?'esse pote passa':'esses potes passa')+' a contar como pago por '+state.accounts[0].name+'.'))return;
  const first=!state.pots.length;if(gone.length)dropPots(gone.map(p=>p.id));state.pots=list;if(first)state.autoSplit=true;
  save();closeDialogs();notify(first?'Distribuição automática ligada. O próximo ganho já é dividido.':'Potes atualizados.');
});
