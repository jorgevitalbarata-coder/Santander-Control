/* Recorrentes, edição, comparação de meses, categorias, instalação e PIN */
const PICK_ICONS=["coffee", "dumbbell", "plane", "dog", "cat", "baby", "gamepad-2", "music", "guitar", "tv", "smartphone", "wifi", "fuel", "bus", "bike", "shirt", "book-open", "pill", "scissors", "wrench", "sofa", "pizza", "beer", "ticket", "shopping-cart", "credit-card", "hand-heart", "sprout", "tag"];
const PICK_COLORS=['#e5484d','#e8730c','#d19a00','#3f9a4a','#12908a','#2f7de1','#6a5ae0','#a144c9','#d6409f','#7d8590'];

/* ---------- Editar movimento ---------- */
function fillModal(t){
  setType(t.type);
  $('#description').value=t.description;$('#amount').value=t.amount;
  if(t.type==='transfer'){
    $('#transferKind').value=isDeposit(t)?'deposit':'transfer';updateTransferKind();
    if(!isDeposit(t))$('#fromPlace').value=t.from;
    $('#toPlace').value=t.to;
  }else{
    if(!categoriesOf(t.type).includes(t.category))$('#category').add(new Option(t.category));
    $('#category').value=t.category;
    const inVault=state.vaults.some(v=>v.id===t.account);
    $('#account').value=inVault?'vault':t.account;fillVaultChoice(inVault?t.account:'');
  }
}
function editMovement(id){
  const t=state.transactions.find(m=>m.id===id);if(!t)return;
  if(t.voided){notify('Este movimento está anulado. Repõe-o primeiro para o editar.');return}
  if(!(t.type==='transfer'?[t.from,t.to]:[t.account]).every(placeExists)){notify('Não dá para editar: o cofre já foi removido.');return}
  openModal();fillModal(t);editing={mode:'tx',id};
  $('#date').value=t.date;$('#repeatField').hidden=true;$('#modalTitle').textContent='Editar movimento';$('#movementSave').textContent='Guardar alterações';
}

/* ---------- Movimentos recorrentes ---------- */
function nextMonth(iso,day){
  const [y,m]=iso.split('-').map(Number),last=new Date(y,m+1,0).getDate();
  return isoDate(new Date(y,m,Math.min(day,last)));
}
function runRecurring(){
  let made=0,changed=false;const failed=[];
  state.recurring.forEach(r=>{
    if(r.paused)return;
    while(r.next<=today()){
      const {day,next,paused,failed:_,...data}=r,id=r.id+':'+r.next;
      if(!state.transactions.some(t=>t.id===id)){
        if(vaultShort(data)){failed.push(r.description);r.failed=r.next}
        else{state.transactions.push({...data,id,date:r.next,recurring:r.id});made++;delete r.failed}
      }
      r.next=nextMonth(r.next,r.day);changed=true;
    }
  });
  if(!changed)return;
  save();
  if(failed.length)notify('Sem saldo no cofre para: '+[...new Set(failed)].join(', ')+'.');
  else if(made)notify(made===1?'1 movimento recorrente registado.':made+' movimentos recorrentes registados.');
}
function renderRecurring(){
  const on=state.recurring.filter(r=>!r.paused),sum=type=>on.filter(r=>r.type===type).reduce((s,r)=>s+r.amount,0);
  $('#recurringSummary').innerHTML='<article class="summary-card"><span class="muted">Ganhos por mês</span><div class="money dark">'+money(sum('income'))+'</div></article><article class="summary-card"><span class="muted">Despesas por mês</span><div class="money dark">'+money(sum('expense'))+'</div></article><article class="summary-card"><span class="muted">Fica por mês</span><div class="money dark">'+money(sum('income')-sum('expense'))+'</div></article>';
  $('#recurringList').innerHTML=[...state.recurring].sort((a,b)=>a.paused-b.paused||a.next.localeCompare(b.next)).map(r=>'<div class="rec-row'+(r.paused?' paused':'')+'"><span class="movement-icon'+(r.type==='income'||isDeposit(r)?' income':r.type==='transfer'?' transfer':'')+'"'+catStyle(r.category)+'>'+icon(movementIcon(r))+'</span><div class="rec-text"><b>'+esc(r.description)+'</b><small>'+esc(accountLabel(r))+' · '+(r.paused?'Em pausa':'Dia '+r.day+' · Próximo: '+fmtDate(r.next))+'</small>'+(r.failed?'<small class="rec-failed">Falhou em '+fmtDate(r.failed)+' por falta de saldo no cofre.</small>':'')+'</div><span class="rec-amount '+(r.type==='income'||isDeposit(r)?'amount-income':'amount-expense')+'">'+signedMoney(r)+'</span><div class="rec-actions"><button class="icon-action" data-rec-toggle="'+r.id+'" aria-label="'+(r.paused?'Retomar':'Pausar')+'">'+icon(r.paused?'play':'pause')+'</button><button class="icon-action" data-rec-edit="'+r.id+'" aria-label="Editar">'+icon('pencil')+'</button><button class="icon-action" data-rec-delete="'+r.id+'" aria-label="Remover">'+icon('trash-2')+'</button></div></div>').join('')||'<div class="empty-small">Ainda não tens movimentos recorrentes. Adiciona o salário, a renda ou uma subscrição.</div>';
}
$('#addRecurring').onclick=()=>{openModal();$('#repeat').checked=true};
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-rec-toggle],[data-rec-edit],[data-rec-delete]');if(!el)return;
  const d=el.dataset,r=state.recurring.find(x=>x.id===(d.recToggle||d.recEdit||d.recDelete));if(!r)return;
  if(d.recToggle){r.paused=!r.paused;if(!r.paused)while(r.next<today())r.next=nextMonth(r.next,r.day);save();notify(r.paused?'Recorrente em pausa.':'Recorrente retomado.');runRecurring()}
  if(d.recEdit){openModal();fillModal(r);editing={mode:'rec',id:r.id};$('#date').value=r.next;$('#dateLabel').textContent='Próxima data';$('#repeatField').hidden=true;$('#modalTitle').textContent='Editar recorrente';$('#movementSave').textContent='Guardar alterações'}
  if(d.recDelete&&confirm('Remover este recorrente? Os movimentos já registados ficam como estão.')){state.recurring=state.recurring.filter(x=>x!==r);save();notify('Recorrente removido.')}
});

/* ---------- Comparar meses ---------- */
const monthName=m=>new Date(m+'-02T12:00:00').toLocaleDateString('pt-PT',{month:'long',year:'numeric'});
const prevMonth=m=>{const [y,n]=m.split('-').map(Number);return isoDate(new Date(y,n-2,1)).slice(0,7)};
function renderCompare(){
  const now=today().slice(0,7),months=[...new Set([now,prevMonth(now),...state.transactions.map(t=>t.date.slice(0,7))])].filter(m=>m<=now).sort().reverse(),A=$('#compareA'),B=$('#compareB'),oldA=A.value,oldB=B.value;
  A.innerHTML=B.innerHTML=months.map(m=>'<option value="'+m+'">'+new Date(m+'-02T12:00:00').toLocaleDateString('pt-PT',{month:'short',year:'2-digit'})+'</option>').join('');
  A.value=months.includes(oldA)?oldA:now;B.value=months.includes(oldB)?oldB:prevMonth(now);
  const a=A.value,b=B.value,partial=a===now||b===now,limit=partial?today().slice(8):'31';
  const pick=m=>active().filter(t=>t.date.slice(0,7)===m&&t.date.slice(8)<=limit),ta=pick(a),tb=pick(b);
  const sum=(l,type,cat)=>l.filter(t=>t.type===type&&(!cat||t.category===cat)).reduce((s,t)=>s+t.amount,0);
  $('#compareNote').textContent=a===b?'Escolhe dois meses diferentes.':partial?'O mês atual ainda não acabou, por isso comparo só até ao dia '+Number(limit)+' nos dois meses.':'Comparação dos meses completos.';
  const line=(name,type,cat)=>{const x=sum(ta,type,cat),y=sum(tb,type,cat),d=cents(x)-cents(y),good=type==='income'?d>0:d<0;return {name,cat,d,html:'<tr'+(cat?'':' class="compare-total"')+'><td>'+(cat?'<span class="compare-cat"><span class="movement-icon"'+catStyle(cat)+'>'+icon(catIcon(cat))+'</span>'+esc(name)+'</span>':name)+'</td><td class="right">'+money(x)+'</td><td class="right">'+money(y)+'</td><td class="right '+(d===0?'':good?'positive':'negative')+'">'+(d===0?'=':(d>0?'+':'−')+money(Math.abs(d)/100))+'</td></tr>'}};
  const cats=[...new Set([...ta,...tb].filter(t=>t.type==='expense').map(t=>t.category))].map(c=>line(c,'expense',c)).sort((x,y)=>Math.abs(y.d)-Math.abs(x.d)),total=line('Despesas','expense'),up=cats.filter(c=>c.d>0)[0];
  $('#compareText').innerHTML=a===b||!(ta.length||tb.length)?'Ainda não há movimentos suficientes para comparar.':(total.d===0?'Gastaste o mesmo nos dois meses.':'Em '+monthName(a)+' gastaste <b>'+money(Math.abs(total.d)/100)+(total.d>0?' a mais':' a menos')+'</b> do que em '+monthName(b)+'.')+(up?' A maior subida foi em <b>'+esc(up.name)+'</b>: +'+money(up.d/100)+'.':'');
  $('#compareHeadA').textContent=monthName(a).toUpperCase();$('#compareHeadB').textContent=monthName(b).toUpperCase();
  $('#compareRows').innerHTML=line('Ganhos','income').html+total.html+cats.map(c=>c.html).join('');
}
$('#compareA').onchange=renderCompare;$('#compareB').onchange=renderCompare;

/* ---------- Categorias ---------- */
let editingCategory=null,catPickIcon='tag',catPickColor=PICK_COLORS[5];
function renderCustomCategories(){
  $('#categoryList').innerHTML=state.categories.map(c=>'<div class="rec-row"><span class="movement-icon"'+catStyle(c.name)+'>'+icon(c.icon)+'</span><div class="rec-text"><b>'+esc(c.name)+'</b><small>'+(c.type==='income'?'Ganho':'Despesa')+'</small></div><div class="rec-actions"><button class="icon-action" data-cat-edit="'+c.id+'" aria-label="Editar categoria">'+icon('pencil')+'</button><button class="icon-action" data-cat-delete="'+c.id+'" aria-label="Remover categoria">'+icon('trash-2')+'</button></div></div>').join('')||'<div class="empty-small">Ainda não criaste categorias.</div>';
}
function renderPickers(){
  $('#iconPicker').innerHTML=PICK_ICONS.map(n=>'<button type="button" class="pick'+(n===catPickIcon?' on':'')+'" data-pick-icon="'+n+'" aria-label="'+n+'" aria-pressed="'+(n===catPickIcon)+'">'+icon(n)+'</button>').join('');
  $('#colorPicker').innerHTML=PICK_COLORS.map(c=>'<button type="button" class="pick color'+(c===catPickColor?' on':'')+'" data-pick-color="'+c+'" style="--c:'+c+'" aria-label="Cor '+c+'" aria-pressed="'+(c===catPickColor)+'"></button>').join('');
  $('#categoryForm').style.setProperty('--pick',catPickColor);
}
function openCategory(id){
  const c=state.categories.find(x=>x.id===id);editingCategory=c?.id||null;$('#categoryForm').reset();
  $('#categoryTitle').textContent=c?'Editar categoria':'Nova categoria';$('#categoryType').disabled=!!c;
  $('#categoryName').value=c?.name||'';$('#categoryType').value=c?.type||'expense';catPickIcon=c?.icon||'tag';catPickColor=c?.color||PICK_COLORS[5];renderPickers();
  $('#categoryBackdrop').classList.add('open');$('#categoryBackdrop').setAttribute('aria-hidden','false');$('#categoryName').focus();
}
function closeCategory(){$('#categoryBackdrop').classList.remove('open');$('#categoryBackdrop').setAttribute('aria-hidden','true')}
$('#addCategory').onclick=()=>openCategory();$('#closeCategory').onclick=closeCategory;$('#cancelCategory').onclick=closeCategory;
$('#categoryBackdrop').addEventListener('click',e=>{
  if(e.target.id==='categoryBackdrop')closeCategory();
  const b=e.target.closest('[data-pick-icon],[data-pick-color]');if(!b)return;
  if(b.dataset.pickIcon)catPickIcon=b.dataset.pickIcon;else catPickColor=b.dataset.pickColor;renderPickers();
});
$('#categoryForm').addEventListener('submit',e=>{
  e.preventDefault();const name=$('#categoryName').value.trim(),old=state.categories.find(c=>c.id===editingCategory);if(!name)return;
  const taken=[...CATEGORIES.expense,...CATEGORIES.income,'Transferência','Depósito',...state.categories.filter(c=>c!==old).map(c=>c.name)];
  if(taken.some(n=>n.toLowerCase()===name.toLowerCase())){notify('Já existe uma categoria com esse nome.');return}
  if(old){[...state.transactions,...state.recurring,...state.budgets].forEach(t=>{if(t.category===old.name)t.category=name});Object.assign(old,{name,icon:catPickIcon,color:catPickColor})}
  else state.categories.push({id:crypto.randomUUID(),type:$('#categoryType').value,name,icon:catPickIcon,color:catPickColor});
  save();closeCategory();notify(old?'Categoria atualizada.':'Categoria criada.');
});
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-cat-edit],[data-cat-delete]');if(!el)return;
  if(el.dataset.catEdit){openCategory(el.dataset.catEdit);return}
  const c=state.categories.find(x=>x.id===el.dataset.catDelete);
  if(c&&confirm('Remover a categoria '+c.name+'? Os movimentos que a usam mantêm o nome, mas perdem a cor e o símbolo.')){state.categories=state.categories.filter(x=>x!==c);save();notify('Categoria removida.')}
});

/* ---------- Instalar como app ---------- */
let installEvent=null;const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
function renderInstall(){
  const ios=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  $('#installApp').hidden=standalone||!installEvent;
  $('#installInfo').textContent=standalone?'Já está instalada e funciona sem internet.':installEvent?'Fica com ícone próprio e funciona sem internet.':ios?'No Safari, toca em Partilhar e depois em "Adicionar ao ecrã principal".':'No menu do navegador, escolhe "Instalar app" ou "Adicionar ao ecrã principal".';
}
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;renderInstall()});
addEventListener('appinstalled',()=>{installEvent=null;renderInstall();notify('App instalada.')});
$('#installApp').onclick=async()=>{if(!installEvent)return;installEvent.prompt();await installEvent.userChoice;installEvent=null;renderInstall()};
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});

/* ---------- PIN ----------
   Só tapa o ecrã a quem pegar no dispositivo. Os dados continuam guardados no navegador sem cifra. */
const PIN_KEY='santanderControlPin';let pinMode='',pinDigits='',pinFirst='',pinBusy=false,pinTimer=null,hiddenAt=0;
const readPin=()=>{try{return JSON.parse(localStorage.getItem(PIN_KEY))}catch{return null}},writePin=p=>localStorage.setItem(PIN_KEY,JSON.stringify(p));
async function pinHash(pin,salt){
  const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveBits']);
  return [...new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(salt),iterations:200000,hash:'SHA-256'},key,256))].map(b=>b.toString(16).padStart(2,'0')).join('');
}
function drawPin(message){if(message!==undefined)$('#pinMessage').textContent=message;$('#pinDots').innerHTML='<i></i>'.repeat(4);$$('#pinDots i').forEach((d,i)=>d.classList.toggle('on',i<pinDigits.length))}
function showPin(mode){
  pinMode=mode;pinDigits='';pinFirst='';document.documentElement.classList.add('locked');
  $('#pinTitle').textContent={unlock:'Introduz o PIN',create:'Cria um PIN',disable:'Confirma o PIN atual'}[mode];
  $('#pinCancel').hidden=mode==='unlock';$('#pinForgot').hidden=mode!=='unlock';drawPin(mode==='create'?'Escolhe 4 algarismos.':'');pinWait();
  document.activeElement?.blur();
}
function hidePin(){pinMode='';pinDigits='';document.documentElement.classList.remove('locked');renderPinSetting()}
function pinWait(){
  clearTimeout(pinTimer);const left=Math.ceil(((readPin()?.until||0)-Date.now())/1000);
  if(pinMode==='create'||left<=0){if($('#pinMessage').dataset.wait){delete $('#pinMessage').dataset.wait;drawPin('')}return false}
  $('#pinMessage').dataset.wait='1';drawPin('Demasiadas tentativas. Espera '+left+' s.');pinTimer=setTimeout(pinWait,1000);return true;
}
async function pinInput(k){
  if(!pinMode||pinBusy||pinWait())return;
  if(k==='del'){pinDigits=pinDigits.slice(0,-1);drawPin();return}
  if(pinDigits.length>=4)return;pinDigits+=k;drawPin('');if(pinDigits.length<4)return;
  pinBusy=true;const pin=pinDigits;
  try{
    if(pinMode==='create'){
      if(!pinFirst){pinFirst=pin;pinDigits='';$('#pinTitle').textContent='Repete o PIN';drawPin('');return}
      if(pinFirst!==pin){pinFirst='';pinDigits='';$('#pinTitle').textContent='Cria um PIN';drawPin('Os PIN não são iguais. Tenta outra vez.');return}
      const salt=crypto.randomUUID();writePin({salt,hash:await pinHash(pin,salt),fails:0});hidePin();notify('PIN ativado.');return;
    }
    const saved=readPin();
    if(!saved||await pinHash(pin,saved.salt)===saved.hash){
      if(pinMode==='disable'){localStorage.removeItem(PIN_KEY);hidePin();notify('PIN desativado.')}
      else{if(saved)writePin({...saved,fails:0,until:0});hidePin()}
      return;
    }
    const fails=(saved.fails||0)+1;writePin({...saved,fails,until:fails%5===0?Date.now()+30000:0});pinDigits='';drawPin('PIN errado.');pinWait();
  }catch{pinDigits='';drawPin('Não foi possível verificar o PIN neste navegador.')}
  finally{pinBusy=false}
}
function renderPinSetting(){const on=!!readPin();$('#pinSetting').textContent=on?'Desativar PIN':'Ativar PIN';$('#pinInfo').textContent=on?'Ativo. É pedido ao abrir e depois de 1 minuto fora da app.':'Pede 4 algarismos ao abrir. Afasta curiosos, mas não cifra os dados.'}
$('#pinSetting').onclick=()=>showPin(readPin()?'disable':'create');$('#pinCancel').onclick=hidePin;
$('#pinPad').innerHTML=['1','2','3','4','5','6','7','8','9','','0','del'].map(k=>k?'<button type="button" data-key="'+k+'"'+(k==='del'?' aria-label="Apagar">'+icon('delete'):'>'+k)+'</button>':'<span></span>').join('');
$('#pinPad').addEventListener('click',e=>{const b=e.target.closest('[data-key]');if(b)pinInput(b.dataset.key)});
document.addEventListener('keydown',e=>{if(!pinMode)return;if(/^\d$/.test(e.key))pinInput(e.key);else if(e.key==='Backspace')pinInput('del');else if(e.key==='Escape'&&pinMode!=='unlock')hidePin();if(e.key!=='Tab'&&e.key!=='Enter'&&e.key!==' '){e.preventDefault();e.stopImmediatePropagation()}},true);
$('#pinForgot').onclick=()=>{
  if(!confirm('O PIN não pode ser recuperado. A única forma de entrar é apagar todos os dados guardados neste navegador: movimentos, contas e cofres.\n\nQueres continuar?'))return;
  if((prompt('Esta ação não pode ser desfeita. Escreve APAGAR para confirmar.')||'').trim().toUpperCase()!=='APAGAR')return;
  localStorage.removeItem('santanderControl');localStorage.removeItem(PIN_KEY);state=newSeed();setupMonth();render();hidePin();notify('Dados apagados.');
};
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){hiddenAt=Date.now();return}
  if(readPin()&&!pinMode&&hiddenAt&&Date.now()-hiddenAt>60000)showPin('unlock');
  runRecurring();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeCategory()});

function renderExtras(){renderRecurring();renderCompare();renderCustomCategories()}
render();renderInstall();renderPinSetting();if(readPin())showPin('unlock');runRecurring();
