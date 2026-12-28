/* Dividir um movimento por categorias, reembolsos e descobertas nos relatórios */

/* ---------- Dividir ---------- */
let splitRows=null; /* null: não está dividido */
const amountCents=()=>{const v=Number($('#amount').value);return v>0?cents(v):0};
function drawSplits(){
  const on=!!splitRows&&activeType!=='transfer';$('#standardFields').classList.toggle('splitting',on);$('#splitBox').hidden=!on;$('#splitToggle').textContent=on?'Usar só uma categoria':'Dividir por várias categorias';if(!on)return;
  const cats=[...new Set([...categoriesOf(activeType),...splitRows.map(r=>r.category)])];
  $('#splitRows').innerHTML=splitRows.map((r,i)=>'<div class="split-row"><select data-split-cat="'+i+'" aria-label="Categoria '+(i+1)+'">'+cats.map(c=>'<option'+(c===r.category?' selected':'')+'>'+esc(c)+'</option>').join('')+'</select><input data-split-amount="'+i+'" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0,00" aria-label="Valor '+(i+1)+'" value="'+(r.amount||'')+'"><button type="button" class="icon-action" data-split-remove="'+i+'" aria-label="Retirar"'+(splitRows.length<3?' disabled':'')+'>'+icon('x')+'</button></div>').join('');$('#splitAdd').hidden=splitRows.length>=6;splitStatus();
}
function splitStatus(){if(!splitRows)return;const left=amountCents()-splitRows.reduce((s,r)=>s+cents(r.amount||0),0),el=$('#splitLeft');el.textContent=!amountCents()?'Escreve primeiro o valor total.':left===0?'Está tudo distribuído.':left>0?'Falta distribuir '+money(left/100)+'.':'Passa '+money(-left/100)+' do total.';el.classList.toggle('bad',left!==0)}
/* Com duas categorias, a outra fica com o que sobra */
function balanceTwo(changed){if(splitRows?.length!==2||!amountCents())return;const o=1-changed,rest=amountCents()-cents(splitRows[changed].amount||0);if(rest>0){splitRows[o].amount=rest/100;const el=$('[data-split-amount="'+o+'"]');if(el)el.value=(rest/100).toFixed(2)}}
function setSplits(list){splitRows=list?.length>1?list.map(x=>({...x})):null;drawSplits()}
$('#splitToggle').onclick=()=>{if(splitRows)splitRows=null;else{const first=$('#category').value,other=categoriesOf(activeType).find(c=>c!==first)||first;splitRows=[{category:first,amount:''},{category:other,amount:''}]}drawSplits();updateRuleHint()};
$('#splitAdd').onclick=()=>{const used=splitRows.map(r=>r.category);splitRows.push({category:categoriesOf(activeType).find(c=>!used.includes(c))||used[0],amount:''});drawSplits()};
$('#splitRows').addEventListener('input',e=>{const d=e.target.dataset;if(d.splitCat!==undefined)splitRows[d.splitCat].category=e.target.value;if(d.splitAmount!==undefined){splitRows[d.splitAmount].amount=Number(e.target.value)||'';balanceTwo(Number(d.splitAmount))}splitStatus()});
$('#splitRows').addEventListener('click',e=>{const b=e.target.closest('[data-split-remove]');if(b&&splitRows.length>2){splitRows.splice(Number(b.dataset.splitRemove),1);drawSplits()}});
$('#amount').addEventListener('input',()=>{if(splitRows?.[0]?.amount)balanceTwo(0);splitStatus();updateRefundField()});
/* Junta a divisão ao movimento lido da janela. Devolve null se as contas não baterem certo. */
function applySplits(data){
  if(!data||data.type==='transfer'||!splitRows)return data;const m=new Map();let sum=0;
  for(const r of splitRows){const c=cents(r.amount||0);if(c<=0){notify('Põe um valor em cada categoria.');return null}m.set(r.category,(m.get(r.category)||0)+c);sum+=c}
  if(sum!==cents(data.amount)){notify('A divisão não dá o total de '+money(data.amount)+'.');return null}
  const list=[...m].map(([category,c])=>({category,amount:c/100})),main=[...list].sort((a,b)=>b.amount-a.amount)[0].category;return list.length>1?{...data,category:main,splits:list}:{...data,category:main};
}

/* ---------- Reembolsos ----------
   A despesa guarda quanto se espera receber (refundExpected). O dinheiro que chega é um depósito com refundOf,
   por isso o saldo sobe e a despesa desce, sem contar como ganho. */
let refunding=null;
const refundLeft=t=>t.refundExpected?Math.max(0,cents(t.refundExpected)-refundedCents(t)):0;
function updateRefundField(){const show=activeType==='expense'&&editing?.mode!=='rec',on=show&&$('#refundOn').checked;$('#refundField').hidden=!show;$('#refundAmountField').hidden=!on;if(on&&!$('#refundAmount').dataset.hand)$('#refundAmount').value=$('#amount').value}
$('#refundOn').onchange=updateRefundField;$('#refundAmount').addEventListener('input',()=>{$('#refundAmount').dataset.hand='1'});
function setRefund(expected){$('#refundOn').checked=!!expected;if(expected){$('#refundAmount').value=expected;$('#refundAmount').dataset.hand='1'}else{$('#refundAmount').value='';delete $('#refundAmount').dataset.hand}updateRefundField()}
/* Campos que não vêm da leitura normal da janela */
function extraFields(data,old){const out={};if(data.type==='expense'&&$('#refundOn').checked){const v=Number($('#refundAmount').value);if(v>0)out.refundExpected=Math.min(v,data.amount)}if(old?.refundOf&&data.kind==='deposit')out.refundOf=old.refundOf;return out}
function resetDetails(){splitRows=null;drawSplits();setRefund(0)}
function openRefund(id){
  const t=state.transactions.find(x=>x.id===id);if(!t)return;const max=cents(t.amount)-refundedCents(t);if(max<=0){notify('Já recebeste tudo desta despesa.');return}
  refunding=id;$('#refundForm').reset();$('#refundTitle').textContent='Reembolso de '+t.description;$('#refundHint').textContent='Da despesa de '+money(t.amount)+(refundedCents(t)?', já recebeste '+money(refundedCents(t)/100):'')+'.';$('#refundGot').value=((refundLeft(t)||max)/100).toFixed(2);$('#refundDate').value=today();$('#refundPlace').innerHTML=placeOptions(false);if(placeExists(t.account))$('#refundPlace').value=t.account;openDialog('refundBackdrop');$('#refundGot').focus();
}
$('#refundForm').addEventListener('submit',e=>{
  e.preventDefault();const t=state.transactions.find(x=>x.id===refunding),amount=Number($('#refundGot').value),date=$('#refundDate').value,to=$('#refundPlace').value;if(!t||!(amount>0)||!date||!placeExists(to))return;const max=cents(t.amount)-refundedCents(t);
  if(cents(amount)>max){notify('No máximo podes receber '+money(max/100)+'.');return}
  state.transactions.push({id:crypto.randomUUID(),description:('Reembolso: '+t.description).slice(0,200),amount,date,type:'transfer',kind:'deposit',category:'Reembolso',from:null,to,refundOf:t.id});save();closeDialogs();notify(refundLeft(t)?'Registado. Ainda faltam '+money(refundLeft(t)/100)+'.':'Reembolso registado. Já abateu na despesa.');
});
function refundBadge(t){if(t.type!=='expense')return '';const got=refundedCents(t),left=refundLeft(t);return (got?'<span class="tag refund">Reembolsado '+money(got/100)+'</span>':'')+(left&&!t.voided?'<span class="tag wait">À espera de '+money(left/100)+'</span>':'')}
function renderRefunds(){
  const list=active().filter(t=>t.type==='expense'&&refundLeft(t)).sort((a,b)=>a.date.localeCompare(b.date));$('#refundPanel').hidden=!list.length;$('#refundTotal').textContent='Faltam receber '+money(list.reduce((s,t)=>s+refundLeft(t),0)/100);
  $('#refundList').innerHTML=list.map(t=>'<div class="rec-row"><span class="movement-icon">'+icon(movementIcon(t))+'</span><div class="rec-text"><b>'+esc(t.description)+'</b><small>'+fmtDate(t.date)+' · despesa de '+money(t.amount)+'</small></div><span class="rec-amount">'+money(refundLeft(t)/100)+'</span><div class="rec-actions"><button class="small-action" data-refund-got="'+t.id+'">Recebi</button><button class="small-action" data-refund-drop="'+t.id+'">Já não vem</button></div></div>').join('');
}
$('#menuRefund').onclick=()=>{const id=menuId;closeMovementMenu();openRefund(id)};
document.addEventListener('click',e=>{const el=e.target.closest('[data-refund-got],[data-refund-drop],[data-go-reports]');if(!el)return;if('goReports' in el.dataset){navigate('estatisticas');return}if(el.dataset.refundGot)openRefund(el.dataset.refundGot);if(el.dataset.refundDrop&&confirm('Deixar de esperar por este reembolso?')){const t=state.transactions.find(x=>x.id===el.dataset.refundDrop);if(t){delete t.refundExpected;save();notify('Deixou de estar à espera.')}}});

/* ---------- Descobertas ---------- */
const MONTH_WORDS=/\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\b/g;
/* "Luz dezembro 2026" e "luz" são a mesma coisa */
const sameName=s=>fold(s).replace(MONTH_WORDS,' ').replace(/[\d/.,#-]+/g,' ').replace(/\s+/g,' ').trim()||fold(s);
function smallSpends(){
  const from=addDays(today(),-365),m=new Map();active().forEach(t=>{if(t.type!=='expense'||t.recurring||t.date<=from||t.date>today())return;const k=sameName(t.description),g=m.get(k)||{name:t.description,category:t.category,n:0,total:0};g.n++;g.total+=netCents(t);m.set(k,g)});
  return [...m.values()].filter(g=>g.n>=4&&g.total>0&&g.total/g.n<=1000).sort((a,b)=>b.total-a.total).slice(0,5);
}
/* Contas pagas uma vez por mês: compara a última com a mediana das anteriores (até 6 meses) */
function priceRises(){
  const now=today().slice(0,7),m=new Map();active().forEach(t=>{if(t.type!=='expense'||t.date>today())return;const k=sameName(t.description),g=m.get(k)||{name:t.description,category:t.category,months:{}};(g.months[t.date.slice(0,7)]??=[]).push(netCents(t));m.set(k,g)});
  const out=[];m.forEach(g=>{const keys=Object.keys(g.months).sort(),last=keys.at(-1);if(last<prevMonth(now))return;let k=last;const before=[];for(let i=0;i<6;i++){k=prevMonth(k);if(g.months[k])before.push(g.months[k])}
    if(g.months[last].length!==1||before.length<2||before.some(x=>x.length!==1))return;const v=before.map(x=>x[0]).sort((a,b)=>a-b),h=v.length>>1,usual=v.length%2?v[h]:Math.round((v[h-1]+v[h])/2),value=g.months[last][0],diff=value-usual;/* só contas regulares: um jantar que varia muito de mês para mês não é uma subida */
    if(usual>0&&v[0]>=usual*.65&&v.at(-1)<=usual*1.35&&diff>=200&&diff>=usual*.1)out.push({...g,month:last,value,usual,diff})});
  return out.sort((a,b)=>b.diff-a.diff);
}
function runway(){
  const out=active().filter(t=>t.date<=today()&&(t.type==='expense'||(isWithdraw(t)&&t.category!=='Acertos')));if(!active().length)return null;
  const first=active().reduce((m,t)=>t.date<m?t.date:m,today()),start=first>addDays(today(),-89)?first:addDays(today(),-89),days=dayDiff(start,today())+1;if(days<14)return {wait:14-days};
  const spent=out.filter(t=>t.date>=start).reduce((s,t)=>s+(t.type==='expense'?netCents(t):cents(t.amount)),0),have=cents(totals().balance);return {days,month:Math.round(spent/days*30),left:have<=0?0:spent?Math.floor(have/(spent/days)):Infinity};
}
function spanText(d){if(d>1825)return 'Mais de 5 anos';const y=Math.floor(d/365),m=Math.floor(d%365/30),r=d%365%30,parts=[y&&plural(y,'ano','anos'),m&&plural(m,'mês','meses'),!y&&r&&plural(r,'dia','dias')].filter(Boolean);return parts.join(' e ')||'Menos de 1 dia'}
function renderInsights(){
  const w=runway();$('#runwayValue').textContent=!w?'—':w.wait?'Ainda é cedo':w.left===0?'Sem folga':spanText(w.left);$('#runwayText').textContent=!w?'Regista movimentos para eu fazer a conta.':w.wait?'Preciso de mais '+plural(w.wait,'dia','dias')+' de movimentos para fazer a conta.':w.month?'Sem nenhum ganho, a gastar cerca de '+money(w.month/100)+' por mês, como nos últimos '+w.days+' dias.':'Não tens despesas nos últimos '+w.days+' dias.';
  const rises=priceRises(),small=smallSpends(),line=(ic,name,note,value,cls)=>'<div class="rec-row"><span class="movement-icon">'+icon(ic)+'</span><div class="rec-text"><b>'+esc(name)+'</b><small>'+note+'</small></div><span class="rec-amount '+cls+'">'+value+'</span></div>';
  $('#riseList').innerHTML=rises.slice(0,5).map(r=>line(catIcon(r.category),r.name,'Costuma ser '+money(r.usual/100)+'. Em '+monthName(r.month)+' foi '+money(r.value/100)+'.','+'+money(r.diff/100),'negative')).join('')||'<div class="empty-small">Nenhuma conta mensal subiu. Preciso de pelo menos 3 meses de cada uma para comparar.</div>';
  $('#smallList').innerHTML=small.map(g=>line(catIcon(g.category),g.name,g.n+' vezes · '+money(Math.round(g.total/g.n)/100)+' de cada vez',money(g.total/100),'')).join('')||'<div class="empty-small">Ainda não há gastos pequenos repetidos.</div>';
  const now=rises.filter(r=>r.month===today().slice(0,7))[0];$('#riseAlert').innerHTML=now?'<button class="budget-alert" data-go-reports>'+icon('trending-up')+'<span>'+esc(now.name)+' subiu '+money(now.diff/100)+' face ao costume.</span></button>':'';
}

/* ---------- Modo demonstração ---------- */
$('#demoStart').onclick=()=>{if(demo){stopDemo();return}if(!startDemo())notify('Este navegador não deixa abrir a demonstração.')};$('#demoExit').onclick=stopDemo;
if(demo){document.body.classList.add('demo');$('#demoBar').hidden=false;$('#demoStart').textContent='Sair da demonstração';$('#demoInfo').textContent='Está ligado. Os dados são inventados e desaparecem ao saíres.'}
function renderDetails(){renderRefunds();renderInsights();checkCheers()}
