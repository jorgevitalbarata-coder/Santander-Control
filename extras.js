/* Recorrentes, edição, comparação de meses, categorias, instalação e PIN */
const PICK_ICONS=["coffee", "dumbbell", "plane", "dog", "cat", "baby", "gamepad-2", "music", "guitar", "tv", "smartphone", "wifi", "fuel", "bus", "bike", "shirt", "book-open", "pill", "scissors", "wrench", "sofa", "pizza", "beer", "ticket", "shopping-cart", "credit-card", "hand-heart", "sprout", "tag"];

/* ---------- Editar movimento ---------- */
function fillModal(t){
  setType(t.type);
  $('#description').value=t.description;$('#amount').value=t.amount;setTags(t.tags);
  if(t.type==='transfer'){
    $('#transferKind').value=t.kind||'transfer';updateTransferKind();
    if(!isDeposit(t))$('#fromPlace').value=t.from;
    if(!isWithdraw(t))$('#toPlace').value=t.to;
  }else{
    if(!categoriesOf(t.type).includes(t.category))$('#category').add(new Option(t.category));
    $('#category').value=t.category;renderCategoryPicker();
    /* Se a categoria do movimento estiver escondida, abre logo a lista toda */
    if($('#categoryPicker .cat-option.on')?.hidden){categoriesOpen=true;layoutCategories()}
    const inVault=state.vaults.some(v=>v.id===t.account);
    $('#account').value=inVault?'vault':t.account;fillVaultChoice(inVault?t.account:'');
  }
  setSplits(t.splits);setRefund(t.refundExpected);updatePotPreview();
  updateRuleHint();
}
function editMovement(id){
  const t=state.transactions.find(m=>m.id===id);if(!t)return;
  if(t.voided){notify('Este movimento está anulado. Repõe-o primeiro para o editar.');return}
  if(!(t.type==='transfer'?[t.from,t.to]:[t.account]).every(placeExists)){notify('Não dá para editar: o cofre já foi removido.');return}
  openModal();fillModal(t);editing={mode:'tx',id};$('#modalTemplates').hidden=true;updateRuleHint();updateRefundField();updatePotPreview();
  $('#date').value=t.date;$('#repeatField').hidden=true;$('#modalTitle').textContent='Editar movimento';$('#movementSave').textContent='Guardar alterações';
}

$('#categoryPicker').addEventListener('click',e=>{const b=e.target.closest('[data-category]');if(!b)return;$('#category').value=b.dataset.category;$$('#categoryPicker .cat-option').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});layoutCategories()});
$('#categoryMore').onclick=()=>{categoriesOpen=!categoriesOpen;layoutCategories()};
smallScreen.addEventListener('change',layoutCategories);

/* ---------- Movimentos recorrentes ---------- */
function nextMonth(iso,day){
  const [y,m]=iso.split('-').map(Number),last=new Date(y,m+1,0).getDate();
  return isoDate(new Date(y,m,Math.min(day,last)));
}
function runRecurring(){
  if(cloudPending())return; /* espera pelos dados da conta, para não repetir o que outro dispositivo já registou */
  convertGoals();
  let made=0,changed=false;const failed=[];
  state.recurring.forEach(r=>{
    if(r.paused)return;
    while(r.next<=today()){
      const {day,next,paused,failed:_,...data}=r,id=r.id+':'+r.next;
      if(!state.transactions.some(t=>t.id===id)){
        if(vaultShort(data)){failed.push(r.description);r.failed=r.next}
        else{state.transactions.push(withPots({...data,id,date:r.next,recurring:r.id}));made++;delete r.failed}
      }
      r.next=nextMonth(r.next,r.day);changed=true;
    }
  });
  if(!changed)return;
  save();
  if(failed.length)notify('Sem saldo no cofre ou pote para: '+[...new Set(failed)].join(', ')+'.');
  else if(made)notify(made===1?'1 movimento recorrente registado.':made+' movimentos recorrentes registados.');
}
function renderRecurring(){
  const on=state.recurring.filter(r=>!r.paused),sum=type=>on.filter(r=>r.type===type).reduce((s,r)=>s+r.amount,0);
  $('#recurringSummary').innerHTML='<article class="summary-card"><span class="muted">Ganhos por mês</span><div class="money dark">'+money(sum('income'))+'</div></article><article class="summary-card"><span class="muted">Despesas por mês</span><div class="money dark">'+money(sum('expense'))+'</div></article><article class="summary-card"><span class="muted">Fica por mês</span><div class="money dark">'+money(sum('income')-sum('expense'))+'</div></article>';
  $('#recurringList').innerHTML=[...state.recurring].sort((a,b)=>a.paused-b.paused||a.next.localeCompare(b.next)).map(r=>'<div class="rec-row'+(r.paused?' paused':'')+'"><span class="movement-icon'+(r.type==='income'||isDeposit(r)?' income':r.type==='transfer'?' transfer':'')+'">'+icon(movementIcon(r))+'</span><div class="rec-text"><b>'+esc(r.description)+'</b><small>'+esc(accountLabel(r))+' · '+(r.paused?'Em pausa':'Dia '+r.day+' · Próximo: '+fmtDate(r.next))+'</small>'+(r.failed?'<small class="rec-failed">Falhou em '+fmtDate(r.failed)+' por falta de saldo.</small>':'')+'</div><span class="rec-amount '+(r.type==='income'||isDeposit(r)?'amount-income':'amount-expense')+'">'+signedMoney(r)+'</span><div class="rec-actions"><button class="icon-action" data-rec-toggle="'+r.id+'" aria-label="'+(r.paused?'Retomar':'Pausar')+'">'+icon(r.paused?'play':'pause')+'</button><button class="icon-action" data-rec-edit="'+r.id+'" aria-label="Editar">'+icon('pencil')+'</button><button class="icon-action" data-rec-delete="'+r.id+'" aria-label="Remover">'+icon('trash-2')+'</button></div></div>').join('')||'<div class="empty-small">Ainda não tens movimentos recorrentes. Adiciona o salário, a renda ou uma subscrição.</div>';
}
$('#addRecurring').onclick=()=>{openModal();$('#repeat').checked=true};
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-rec-toggle],[data-rec-edit],[data-rec-delete]');if(!el)return;
  const d=el.dataset,r=state.recurring.find(x=>x.id===(d.recToggle||d.recEdit||d.recDelete));if(!r)return;
  if(d.recToggle){r.paused=!r.paused;if(!r.paused)while(r.next<today())r.next=nextMonth(r.next,r.day);save();notify(r.paused?'Recorrente em pausa.':'Recorrente retomado.');runRecurring()}
  if(d.recEdit){openModal();fillModal(r);editing={mode:'rec',id:r.id};$('#modalTemplates').hidden=true;updateRuleHint();updateRefundField();$('#date').value=r.next;$('#dateLabel').textContent='Próxima data';$('#repeatField').hidden=true;$('#modalTitle').textContent='Editar recorrente';$('#movementSave').textContent='Guardar alterações'}
  if(d.recDelete&&confirm('Remover este recorrente? Os movimentos já registados ficam como estão.')){state.recurring=state.recurring.filter(x=>x!==r);save();notify('Recorrente removido.')}
});

/* ---------- Comparar meses ---------- */
function renderCompare(){
  const now=today().slice(0,7),months=[...new Set([now,prevMonth(now),...state.transactions.map(t=>t.date.slice(0,7))])].filter(m=>m<=now).sort().reverse(),A=$('#compareA'),B=$('#compareB'),oldA=A.value,oldB=B.value;
  A.innerHTML=B.innerHTML=months.map(m=>'<option value="'+m+'">'+new Date(m+'-02T12:00:00').toLocaleDateString('pt-PT',{month:'short',year:'2-digit'})+'</option>').join('');
  A.value=months.includes(oldA)?oldA:now;B.value=months.includes(oldB)?oldB:prevMonth(now);
  const a=A.value,b=B.value,partial=a===now||b===now,limit=partial?today().slice(8):'31';
  const pick=m=>active().filter(t=>t.date.slice(0,7)===m&&t.date.slice(8)<=limit),ta=pick(a),tb=pick(b);
  const sum=(l,type,cat)=>l.filter(t=>t.type===type).flatMap(parts).filter(p=>!cat||p.category===cat).reduce((s,p)=>s+cents(p.amount),0)/100;
  $('#compareNote').textContent=a===b?'Escolhe dois meses diferentes.':partial?'O mês atual ainda não acabou, por isso comparo só até ao dia '+Number(limit)+' nos dois meses.':'Comparação dos meses completos.';
  const line=(name,type,cat)=>{const x=sum(ta,type,cat),y=sum(tb,type,cat),d=cents(x)-cents(y),good=type==='income'?d>0:d<0;return {name,cat,d,html:'<tr'+(cat?'':' class="compare-total"')+'><td>'+(cat?'<span class="compare-cat"><span class="movement-icon">'+icon(catIcon(cat))+'</span>'+esc(name)+'</span>':name)+'</td><td class="right">'+money(x)+'</td><td class="right">'+money(y)+'</td><td class="right '+(d===0?'':good?'positive':'negative')+'">'+(d===0?'=':(d>0?'+':'−')+money(Math.abs(d)/100))+'</td></tr>'}};
  const cats=[...new Set([...ta,...tb].filter(t=>t.type==='expense').flatMap(parts).map(p=>p.category))].map(c=>line(c,'expense',c)).sort((x,y)=>Math.abs(y.d)-Math.abs(x.d)),total=line('Despesas','expense'),up=cats.filter(c=>c.d>0)[0];
  $('#compareText').innerHTML=a===b||!(ta.length||tb.length)?'Ainda não há movimentos suficientes para comparar.':(total.d===0?'Gastaste o mesmo nos dois meses.':'Em '+monthName(a)+' gastaste <b>'+money(Math.abs(total.d)/100)+(total.d>0?' a mais':' a menos')+'</b> do que em '+monthName(b)+'.')+(up?' A maior subida foi em <b>'+esc(up.name)+'</b>: +'+money(up.d/100)+'.':'');
  $('#compareHeadA').textContent=monthName(a).toUpperCase();$('#compareHeadB').textContent=monthName(b).toUpperCase();
  $('#compareRows').innerHTML=line('Ganhos','income').html+total.html+cats.map(c=>c.html).join('');
}
$('#compareA').onchange=renderCompare;$('#compareB').onchange=renderCompare;

/* ---------- Categorias ---------- */
let editingCategory=null,catPickIcon='tag';
function renderCustomCategories(){
  $('#categoryList').innerHTML=state.categories.map(c=>'<div class="rec-row"><span class="movement-icon">'+icon(c.icon)+'</span><div class="rec-text"><b>'+esc(c.name)+'</b><small>'+(c.type==='income'?'Ganho':'Despesa')+'</small></div><div class="rec-actions"><button class="icon-action" data-cat-edit="'+c.id+'" aria-label="Editar categoria">'+icon('pencil')+'</button><button class="icon-action" data-cat-delete="'+c.id+'" aria-label="Remover categoria">'+icon('trash-2')+'</button></div></div>').join('')||'<div class="empty-small">Ainda não criaste categorias.</div>';
}
function renderPickers(){
  $('#iconPicker').innerHTML=PICK_ICONS.map(n=>'<button type="button" class="pick'+(n===catPickIcon?' on':'')+'" data-pick-icon="'+n+'" aria-label="'+n+'" aria-pressed="'+(n===catPickIcon)+'">'+icon(n)+'</button>').join('');
}
function openCategory(id){
  const c=state.categories.find(x=>x.id===id);editingCategory=c?.id||null;$('#categoryForm').reset();
  $('#categoryTitle').textContent=c?'Editar categoria':'Nova categoria';$('#categoryType').disabled=!!c;
  $('#categoryName').value=c?.name||'';$('#categoryType').value=c?.type||'expense';catPickIcon=c?.icon||'tag';renderPickers();
  $('#categoryBackdrop').classList.add('open');$('#categoryBackdrop').setAttribute('aria-hidden','false');$('#categoryName').focus();
}
function closeCategory(){$('#categoryBackdrop').classList.remove('open');$('#categoryBackdrop').setAttribute('aria-hidden','true')}
$('#addCategory').onclick=()=>openCategory();$('#closeCategory').onclick=closeCategory;$('#cancelCategory').onclick=closeCategory;
$('#categoryBackdrop').addEventListener('click',e=>{
  if(e.target.id==='categoryBackdrop')closeCategory();
  const b=e.target.closest('[data-pick-icon]');if(!b)return;
  catPickIcon=b.dataset.pickIcon;renderPickers();
});
$('#categoryForm').addEventListener('submit',e=>{
  e.preventDefault();const name=$('#categoryName').value.trim(),old=state.categories.find(c=>c.id===editingCategory);if(!name)return;
  const type=old?.type||$('#categoryType').value,equal=n=>fold(n)===fold(name),kind=type==='income'?'ganho':'despesa';
  if(['Transferência','Depósito','Levantamento','Dívidas','Acertos','Reembolso'].some(equal)){notify('Esse nome é usado pela app. Escolhe outro.');return}
  if(CATEGORIES[type].some(equal)){notify('A app já traz essa categoria de '+kind+'. Podes usá-la.');return}
  if(state.categories.some(c=>c!==old&&c.type===type&&equal(c.name))){notify('Já criaste uma categoria de '+kind+' com esse nome.');return}
  if(old){[...state.transactions,...state.recurring,...state.budgets,...state.rules,...state.templates].forEach(t=>{if((t.type||'expense')!==old.type)return;if(t.category===old.name)t.category=name;t.splits?.forEach(p=>{if(p.category===old.name)p.category=name})});Object.assign(old,{name,icon:catPickIcon})}
  else state.categories.push({id:crypto.randomUUID(),type,name,icon:catPickIcon});
  save();closeCategory();notify(old?'Categoria atualizada.':'Categoria criada.');
});
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-cat-edit],[data-cat-delete]');if(!el)return;
  if(el.dataset.catEdit){openCategory(el.dataset.catEdit);return}
  const c=state.categories.find(x=>x.id===el.dataset.catDelete);
  if(c&&confirm('Remover a categoria '+c.name+'? Os movimentos que a usam mantêm o nome, mas perdem o símbolo.')){state.categories=state.categories.filter(x=>x!==c);save();notify('Categoria removida.')}
});

/* ---------- Cópia de segurança ---------- */
/* Reconstrói os dados campo a campo. Um ficheiro estragado ou alterado dá erro em vez de entrar na app. */
function cleanState(raw){
  const bad=()=>{throw new Error('cópia inválida')},text=(x,n=200)=>String(x??'').slice(0,n);
  const id=x=>typeof x==='string'&&/^[\w:.-]{1,80}$/.test(x)?x:bad(),num=x=>typeof x==='number'&&Number.isFinite(x)?x:bad();
  const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x))?x:bad(),one=(x,list)=>list.includes(x)?x:bad();
  const list=(x,f)=>x===undefined?[]:Array.isArray(x)&&x.length<=50000?x.map(f):bad();
  if(!raw||typeof raw!=='object'||!Array.isArray(raw.transactions)||!Array.isArray(raw.accounts))bad();
  const movement=t=>{const o={id:id(t.id),description:text(t.description),amount:num(t.amount),type:one(t.type,['income','expense','transfer']),category:text(t.category,60)};if(o.amount<=0)bad();
    if(o.type==='transfer'){if(t.kind)o.kind=one(t.kind,['deposit','withdraw']);o.from=t.kind==='deposit'?null:id(t.from);o.to=t.kind==='withdraw'?null:id(t.to)}else o.account=id(t.account);const tags=list(t.tags,x=>text(x,24)).filter(Boolean).slice(0,5);if(tags.length)o.tags=tags;if(t.splits&&o.type!=='transfer'){const s=list(t.splits,p=>({category:text(p.category,60),amount:num(p.amount)>0?p.amount:bad()}));if(s.length>1&&s.length<=6&&s.reduce((a,p)=>a+cents(p.amount),0)===cents(o.amount))o.splits=s}return o};
  const shares=t=>{if(!t.pots||t.type==='expense')return {};const s=list(t.pots,p=>({id:id(p.id),pct:Math.min(100,Math.max(0,Math.trunc(num(p.pct)))),amount:num(p.amount)>0?p.amount:bad()}));if(s.reduce((a,p)=>a+cents(p.amount),0)>cents(t.amount))bad();return s.length?{pots:s}:{}};
  return {...newSeed(),v:2,currency:one(raw.currency||'EUR',['EUR','USD','GBP']),
    transactions:list(raw.transactions,t=>({...movement(t),...shares(t),date:day(t.date),...(t.voided&&{voided:true}),...(t.group&&{group:id(t.group)}),...(t.recurring&&{recurring:id(t.recurring)}),...(t.refundOf&&{refundOf:id(t.refundOf)}),...(t.refundExpected&&{refundExpected:num(t.refundExpected)>0?t.refundExpected:bad()})})),
    accounts:list(raw.accounts,a=>({id:id(a.id),name:text(a.name,60),type:text(a.type,60),opening:num(a.opening??0),...(Object.hasOwn(icons,a.icon||'')&&{icon:a.icon})})),
    vaults:list(raw.vaults,v=>({id:id(v.id),name:text(v.name,60),description:text(v.description),target:num(v.target)>0?v.target:bad(),deadline:v.deadline?day(v.deadline):'',...(v.bought&&{bought:{tx:id(v.bought.tx),...(v.bought.extra&&{extra:id(v.bought.extra)})}})})),
    recurring:list(raw.recurring,r=>({...movement(r),day:Math.min(31,Math.max(1,Math.trunc(num(r.day)))),next:day(r.next),paused:!!r.paused,...(r.failed&&{failed:day(r.failed)})})),
    categories:list(raw.categories,c=>({id:id(c.id),type:one(c.type,['income','expense']),name:text(c.name,60),icon:Object.hasOwn(icons,c.icon)?c.icon:'tag'})),
    budgets:list(raw.budgets,b=>({id:id(b.id),category:text(b.category,60),limit:num(b.limit)})),
    goals:list(raw.goals,g=>({id:id(g.id),name:text(g.name,60),target:num(g.target),saved:num(g.saved??0)})),
    rules:list(raw.rules,r=>({id:id(r.id),text:text(r.text,60)||bad(),type:one(r.type,['income','expense']),category:text(r.category,60)})),
    templates:list(raw.templates,movement),
    pots:list(raw.pots,p=>({id:id(p.id),name:text(p.name,30),color:/^#[0-9a-f]{6}$/i.test(p.color)?p.color:'#5b6b82',pct:Math.min(100,Math.max(0,Math.trunc(num(p.pct))))})),autoSplit:!!raw.autoSplit,
    assets:list(raw.assets,a=>({id:id(a.id),name:text(a.name,60),value:num(a.value)>=0?a.value:bad(),kind:one(a.kind,['asset','liability']),icon:Object.hasOwn(icons,a.icon)?a.icon:'shapes',updated:day(a.updated)})),
    wishes:list(raw.wishes,w=>({id:id(w.id),name:text(w.name,60),price:num(w.price)>0?w.price:bad(),note:text(w.note),days:Number.isInteger(w.days)&&w.days>0&&w.days<=365?w.days:bad(),date:day(w.date),status:one(w.status,['waiting','bought','dropped','vault']),...(w.decided&&{decided:day(w.decided)})})),
    debts:list(raw.debts,d=>({id:id(d.id),dir:one(d.dir,['owe','owed']),person:text(d.person,60),description:text(d.description),amount:num(d.amount)>0?d.amount:bad(),date:day(d.date),due:d.due?day(d.due):'',payments:list(d.payments,p=>({id:id(p.id),date:day(p.date),amount:num(p.amount),...(p.tx&&{tx:id(p.tx)})}))})),
    removed:Object.fromEntries(Object.entries(raw.removed||{}).map(([k,v])=>[id(k),text(v,60)]))};
}
$('#backupSave').onclick=async()=>{
  const name='copia-control-'+today()+'.json',body=JSON.stringify({app:'santander-control',version:1,date:today(),data:{...state,pin:undefined}}),file=new File([body],name,{type:'application/json'});
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}}
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),10000);notify('Cópia guardada nas transferências.');
};
$('#backupLoad').onclick=()=>$('#backupFile').click();
$('#backupFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try{
    if(file.size>20000000)throw new Error('grande demais');
    const copy=JSON.parse(await file.text());if(copy?.app!=='santander-control')throw new Error('outro ficheiro');
    const next=cleanState(copy.data),count=(n,one,many)=>n+' '+(n===1?one:many),when=/^\d{4}-\d{2}-\d{2}$/.test(copy.date)?' de '+fmtDate(copy.date):'';
    if(!confirm('Repor a cópia'+when+'?\n\nTem '+count(next.transactions.length,'movimento','movimentos')+', '+count(next.accounts.length,'conta','contas')+' e '+count(next.vaults.length,'cofre','cofres')+'.\n\nOs dados que estão agora na app ('+count(state.transactions.length,'movimento','movimentos')+') são substituídos.'))return;
    state={...next,theme:state.theme,pin:state.pin};cheerLevels=null;save();notify('Cópia reposta.');runRecurring();
  }catch{notify('Este ficheiro não é uma cópia válida desta app.')}
};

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
const readPin=()=>{try{return JSON.parse(store.getItem(PIN_KEY))}catch{return null}},writePin=p=>store.setItem(PIN_KEY,JSON.stringify(p));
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
      const salt=crypto.randomUUID();const hash=await pinHash(pin,salt);writePin({salt,hash,fails:0});state.pin={salt,hash};save();hidePin();notify('PIN ativado.');return;
    }
    const saved=readPin();
    if(!saved||await pinHash(pin,saved.salt)===saved.hash){
      if(pinMode==='disable'){store.removeItem(PIN_KEY);state.pin=null;save();hidePin();notify('PIN desativado.')}
      else{if(saved)writePin({...saved,fails:0,until:0});hidePin()}
      return;
    }
    const fails=(saved.fails||0)+1;writePin({...saved,fails,until:fails%5===0?Date.now()+30000:0});pinDigits='';drawPin('PIN errado.');pinWait();
  }catch{pinDigits='';drawPin('Não foi possível verificar o PIN neste navegador.')}
  finally{pinBusy=false}
}
function renderPinSetting(){const on=!!readPin();$('#pinSetting').textContent=on?'Desativar PIN':'Ativar PIN';$('#pinInfo').textContent=(on?'Ativo. É pedido ao abrir e depois de 1 minuto fora da app':'Pede 4 algarismos ao abrir. Afasta curiosos, mas não cifra os dados')+(user?(on?', em todos os teus dispositivos.':'. Vale em todos os teus dispositivos.'):'.')}
$('#pinSetting').onclick=()=>showPin(readPin()?'disable':'create');$('#pinCancel').onclick=hidePin;
$('#pinPad').innerHTML=['1','2','3','4','5','6','7','8','9','','0','del'].map(k=>k?'<button type="button" data-key="'+k+'"'+(k==='del'?' aria-label="Apagar">'+icon('delete'):'>'+k)+'</button>':'<span></span>').join('');
$('#pinPad').addEventListener('click',e=>{const b=e.target.closest('[data-key]');if(b)pinInput(b.dataset.key)});
document.addEventListener('keydown',e=>{if(!pinMode)return;if(/^\d$/.test(e.key))pinInput(e.key);else if(e.key==='Backspace')pinInput('del');else if(e.key==='Escape'&&pinMode!=='unlock')hidePin();if(e.key!=='Tab'&&e.key!=='Enter'&&e.key!==' '){e.preventDefault();e.stopImmediatePropagation()}},true);
$('#pinForgot').onclick=()=>{
  if(!confirm('O PIN não pode ser recuperado. A única forma de entrar é limpar a app neste navegador e terminar a sessão.\n\nO que já está guardado na tua conta Google volta quando entrares, já sem PIN. O que registaste sem sessão, ou ainda não foi guardado, perde-se.\n\nQueres continuar?'))return;
  if((prompt('Esta ação não pode ser desfeita. Escreve APAGAR para confirmar.')||'').trim().toUpperCase()!=='APAGAR')return;
  store.keys().filter(k=>k===GUEST_KEY||k.startsWith(GUEST_KEY+':')||k.startsWith(META_KEY(''))).forEach(k=>store.removeItem(k));store.removeItem(PIN_KEY);if(user)store.setItem(PIN_RESET,user.id);dropSession();store.removeItem(USER_KEY);location.reload();
};
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){hiddenAt=Date.now();return}
  if(readPin()&&!pinMode&&hiddenAt&&Date.now()-hiddenAt>60000)showPin('unlock');
  runRecurring();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeCategory();closeDialogs()}});

function renderExtras(){renderHabits();renderSmart();renderDetails();renderPots();renderPlanning();renderRecurring();renderEvolution();renderCompare();renderCustomCategories()}
render();renderInstall();renderPinSetting();if(readPin())showPin('unlock');runRecurring();
