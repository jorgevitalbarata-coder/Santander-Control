/* Regras de categoria, modelos, etiquetas e património */
const fold=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();

/* ---------- Regras ----------
   Se a descrição contém o texto da regra, a categoria é escolhida sozinha. Ganha a regra com o texto mais comprido. */
let categoryByHand=false,rulePick='';
const findRule=(description,type)=>{const d=fold(description);return state.rules.filter(r=>r.type===type&&d.includes(fold(r.text))).sort((a,b)=>b.text.length-a.text.length)[0]};
function chooseCategory(name){if(!categoriesOf(activeType).includes(name))return;$('#category').value=name;renderCategoryPicker()}
function updateRuleHint(){
  const text=$('#description').value.trim(),cat=$('#category').value,show=activeType!=='transfer'&&!splitRows&&editing?.mode!=='rec'&&fold(text).length>=3&&!!cat&&findRule(text,activeType)?.category!==cat;
  $('#ruleField').hidden=!show;if(!show)$('#ruleRemember').checked=false;else $('#ruleText').textContent='Usar sempre '+cat+' para "'+text+'"';
}
$('#description').addEventListener('input',()=>{if(!editing&&!categoryByHand&&activeType!=='transfer'){const r=findRule($('#description').value,activeType);if(r)chooseCategory(r.category)}updateRuleHint()});
$('#categoryPicker').addEventListener('click',e=>{if(e.target.closest('[data-category]')){categoryByHand=true;setTimeout(updateRuleHint,0)}}); /* depois de a categoria mudar */
function saveRule(text,type,category){const old=state.rules.find(r=>r.type===type&&fold(r.text)===fold(text));if(old)old.category=category;else state.rules.push({id:crypto.randomUUID(),text,type,category})}
/* Chamado ao guardar o movimento, antes de gravar */
function movementSaved(t){if(t.type!=='transfer'&&!$('#ruleField').hidden&&$('#ruleRemember').checked)saveRule(t.description.trim(),t.type,t.category)}
/* Chamado quando a janela abre ou muda de tipo */
function resetSmartFields(){categoryByHand=false;$('#ruleRemember').checked=false;if(!editing&&activeType!=='transfer'){const r=findRule($('#description').value,activeType);if(r)chooseCategory(r.category)}updateRuleHint()}
const ruleMatches=r=>state.transactions.filter(t=>t.type===r.type&&!t.splits&&t.category!==r.category&&findRule(t.description,t.type)===r);
function drawRuleCategories(){rulePick='';pickButtons($('#ruleCategories'),categoriesOf($('#ruleType').value),'',v=>rulePick=v,true)}
$('#addRule').onclick=()=>{$('#ruleForm').reset();drawRuleCategories();openDialog('ruleBackdrop');$('#ruleInput').focus()};$('#ruleType').onchange=drawRuleCategories;
$('#ruleForm').addEventListener('submit',e=>{e.preventDefault();const text=$('#ruleInput').value.trim();if(fold(text).length<2){notify('Escreve pelo menos 2 letras.');return}if(!rulePick){notify('Escolhe uma categoria.');return}saveRule(text,$('#ruleType').value,rulePick);save();closeDialogs();notify('Regra guardada.')});
function renderRules(){
  $('#ruleList').innerHTML=[...state.rules].sort((a,b)=>a.text.localeCompare(b.text)).map(r=>{const n=ruleMatches(r).length;return '<div class="rec-row"><span class="movement-icon">'+icon(catIcon(r.category))+'</span><div class="rec-text"><b>'+esc(r.text)+'</b><small>'+(r.type==='income'?'Ganho':'Despesa')+' · vai para '+esc(r.category)+'</small></div><div class="rec-actions">'+(n?'<button class="small-action" data-rule-apply="'+r.id+'">Aplicar a '+plural(n,'antigo','antigos')+'</button>':'')+'<button class="icon-action" data-rule-delete="'+r.id+'" aria-label="Remover regra">'+icon('trash-2')+'</button></div></div>'}).join('')||'<div class="empty-small">Ainda não tens regras. Podes criar uma aqui ou ao registar um movimento.</div>';
}

/* ---------- Modelos ---------- */
const templateReady=t=>(t.type==='transfer'?[t.from,t.to]:[t.account]).every(placeExists);
const templateChip=(t,attr)=>'<button type="button" class="template-chip" '+attr+'="'+t.id+'">'+icon(movementIcon(t))+'<span>'+esc(t.description)+'</span><b>'+signedMoney(t)+'</b></button>';
function saveTemplate(id){
  const t=state.transactions.find(m=>m.id===id);if(!t)return;if(!templateReady(t)){notify('Não dá: o cofre deste movimento já foi removido.');return}
  const {id:_,date,voided,group,recurring,refundOf,refundExpected,...data}=t;if(state.templates.some(x=>{const {id:y,...rest}=x;return same(rest,data)})){notify('Já tens este modelo.');return}
  state.templates.push({...data,id:crypto.randomUUID()});save();notify('Modelo guardado. Está na Visão geral.');
}
/* Aviso com botão para desfazer */
function notifyUndo(text,undo){notify(text);const el=$('#toast'),b=document.createElement('button');b.type='button';b.textContent='Desfazer';b.onclick=()=>{el.classList.remove('show','action');undo()};el.append(b);el.classList.add('action');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show','action'),6000)}
function useTemplate(id){
  const m=state.templates.find(x=>x.id===id);if(!m)return;if(!templateReady(m)){notify('A conta ou o cofre deste modelo já não existe.');return}
  const short=vaultShort(m);if(short){notify('O cofre '+short.name+' só tem '+money(balance(short.id))+'.');return}
  const t={...m,id:crypto.randomUUID(),date:today()};state.transactions.push(t);save();
  setTimeout(()=>notifyUndo(m.description+' registado: '+signedMoney(m)+'.',()=>{state.transactions=state.transactions.filter(x=>x.id!==t.id);save();notify('Desfeito.')}),0);
}
function renderTemplates(){
  $('#quickPanel').hidden=!state.templates.length;$('#quickChips').innerHTML=state.templates.map(t=>templateChip(t,'data-template-use')).join('');$('#modalTemplates').innerHTML=state.templates.map(t=>templateChip(t,'data-template-fill')).join('');
  $('#templateList').innerHTML=state.templates.map(t=>'<div class="rec-row"><span class="movement-icon">'+icon(movementIcon(t))+'</span><div class="rec-text"><b>'+esc(t.description)+'</b><small>'+esc(t.category)+' · '+esc(accountLabel(t))+'</small></div><span class="rec-amount">'+signedMoney(t)+'</span><div class="rec-actions"><button class="icon-action" data-template-delete="'+t.id+'" aria-label="Remover modelo">'+icon('trash-2')+'</button></div></div>').join('')||'<div class="empty-small">Ainda não tens modelos. Nos Movimentos, usa o botão direito ou mantém premido e escolhe "Guardar como modelo".</div>';
}

/* ---------- Etiquetas ---------- */
const MAX_TAGS=5;
function tagList(){const m=new Map();state.transactions.forEach(t=>(t.tags||[]).forEach(x=>m.set(x,(m.get(x)||0)+1)));return [...m].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(x=>x[0])}
/* "férias, #Algarve" passa a ["férias","Algarve"]; usa a escrita que já existir */
function parseTags(text){const known=tagList(),out=[];text.split(/[,;\n]/).forEach(p=>{let x=p.replace(/#/g,'').trim().replace(/\s+/g,' ').slice(0,24).trim();if(!x)return;x=known.find(k=>fold(k)===fold(x))||x;if(!out.some(o=>fold(o)===fold(x)))out.push(x)});return out.slice(0,MAX_TAGS)}
function drawTagChips(box,input){const on=parseTags(input.value).map(fold);box.innerHTML=tagList().slice(0,8).map(x=>'<button type="button" class="tag-chip'+(on.includes(fold(x))?' on':'')+'" data-tag="'+esc(x)+'" aria-pressed="'+on.includes(fold(x))+'">#'+esc(x)+'</button>').join('')}
function bindTags(boxId,inputId){
  const box=$('#'+boxId),input=$('#'+inputId);input.addEventListener('input',()=>drawTagChips(box,input));
  box.addEventListener('click',e=>{const b=e.target.closest('[data-tag]');if(!b)return;const x=b.dataset.tag,now=parseTags(input.value);input.value=(now.some(t=>fold(t)===fold(x))?now.filter(t=>fold(t)!==fold(x)):[...now,x]).join(', ');drawTagChips(box,input)});
}
bindTags('tagChips','tags');bindTags('bulkTagChips','bulkTagInput');
function setTags(list){$('#tags').value=(list||[]).join(', ');drawTagChips($('#tagChips'),$('#tags'))}
$('#bulkTagOpen').onclick=()=>{const n=pickedMovements().length;if(!n)return;$('#bulkTagInput').value='';drawTagChips($('#bulkTagChips'),$('#bulkTagInput'));$('#bulkTagHint').textContent='Junta a '+plural(n,'movimento','movimentos')+'. As que já têm ficam.';openDialog('tagBackdrop');$('#bulkTagInput').focus()};
$('#tagForm').addEventListener('submit',e=>{e.preventDefault();const add=parseTags($('#bulkTagInput').value);if(!add.length){notify('Escreve uma etiqueta.');return}const list=pickedMovements();let full=0;list.forEach(t=>{const now=parseTags([...(t.tags||[]),...add].join(','));if([...(t.tags||[]),...add].filter((x,i,a)=>a.findIndex(y=>fold(y)===fold(x))===i).length>MAX_TAGS)full++;t.tags=now});closeDialogs();stopSelecting();save();notify('Etiqueta posta em '+plural(list.length,'movimento','movimentos')+'.'+(full?' '+full+' já tinham o máximo de '+MAX_TAGS+'.':''))});
function fillTagFilter(){const f=$('#tagFilter'),old=f.value,all=tagList();f.innerHTML='<option value="">Todas as etiquetas</option>'+all.map(x=>'<option value="'+esc(x)+'">#'+esc(x)+'</option>').join('');f.value=all.includes(old)?old:'';f.hidden=!all.length}
$('#tagFilter').onchange=render;
function renderTagReport(){
  const tags=tagList();$('#tagPanel').hidden=!tags.length;
  $('#tagRows').innerHTML=tags.map(x=>{const l=active().filter(t=>t.tags?.includes(x)),dates=l.map(t=>t.date).sort(),sum=type=>l.filter(t=>t.type===type).reduce((s,t)=>s+netCents(t),0)/100,inc=sum('income');return '<div class="rec-row"><div class="rec-text"><b>#'+esc(x)+'</b><small>'+plural(l.length,'movimento','movimentos')+(l.length?' · '+(dates[0]===dates.at(-1)?fmtDate(dates[0]):fmtDate(dates[0])+' a '+fmtDate(dates.at(-1))):'')+(inc?' · Ganhos: '+money(inc):'')+'</small></div><span class="rec-amount">'+money(sum('expense'))+'</span><div class="rec-actions"><button class="small-action" data-tag-show="'+esc(x)+'">Ver</button><button class="icon-action" data-tag-delete="'+esc(x)+'" aria-label="Remover etiqueta '+esc(x)+'">'+icon('trash-2')+'</button></div></div>'}).join('');
}

/* ---------- Património ---------- */
const ASSET_ICONS=['car','house','building','chart-line','gem','bike','smartphone','guitar','graduation-cap','credit-card','landmark','shapes'];
let editingAsset=null,assetPick='shapes';
function openAsset(id){
  const a=state.assets.find(x=>x.id===id);editingAsset=a?.id||null;$('#assetForm').reset();$('#assetTitle').textContent=a?'Editar':'Novo bem ou dívida';$('#assetName').value=a?.name||'';$('#assetKind').value=a?.kind||'asset';$('#assetValue').value=a?a.value:'';
  assetPick=a?.icon||'shapes';pickButtons($('#assetIcons'),ASSET_ICONS,assetPick,v=>assetPick=v);openDialog('assetBackdrop');$('#assetName').focus();
}
$('#addAsset').onclick=()=>openAsset();
$('#assetForm').addEventListener('submit',e=>{
  e.preventDefault();const name=$('#assetName').value.trim(),value=Number($('#assetValue').value),kind=$('#assetKind').value,a=state.assets.find(x=>x.id===editingAsset);if(!name||!(value>=0)||$('#assetValue').value==='')return;
  const data={name,value,kind,icon:assetPick,updated:today()};if(a)Object.assign(a,data);else state.assets.push({id:crypto.randomUUID(),...data});save();closeDialogs();notify(a?'Valor atualizado.':'Adicionado ao património.');
});
function renderWorth(){
  const debts=dir=>state.debts.filter(d=>d.dir===dir).reduce((s,d)=>s+cents(debtLeft(d)),0),items=kind=>state.assets.filter(a=>a.kind===kind),sum=l=>l.reduce((s,a)=>s+cents(a.value),0);
  const accounts=state.accounts.reduce((s,a)=>s+cents(balance(a.id)),0),vaults=cents(vaultTotal()),owed=debts('owed'),owe=debts('owe'),assets=sum(items('asset')),loans=sum(items('liability')),have=accounts+vaults+owed+assets,less=owe+loans;
  $('#worthTotal').textContent=money((have-less)/100);$('#worthTotal').classList.toggle('negative',have<less);
  const line=(ic,name,v,minus)=>'<div class="worth-line">'+icon(ic)+'<span>'+name+'</span><b>'+(minus&&v?'−':'')+money(v/100)+'</b></div>',item=a=>'<div class="worth-line item">'+icon(a.icon)+'<span>'+esc(a.name)+'<small>Valor de '+fmtDate(a.updated)+'</small></span><b>'+(a.kind==='liability'?'−':'')+money(a.value)+'</b><button class="icon-action" data-asset-edit="'+a.id+'" aria-label="Editar '+esc(a.name)+'">'+icon('pencil')+'</button><button class="icon-action" data-asset-delete="'+a.id+'" aria-label="Remover '+esc(a.name)+'">'+icon('trash-2')+'</button></div>';
  $('#worthHave').innerHTML='<h3>O que tens <b>'+money(have/100)+'</b></h3>'+line('landmark','Contas',accounts)+line('vault','Cofres',vaults)+line('handshake','Devem-me',owed)+items('asset').map(item).join('');
  $('#worthOwe').innerHTML='<h3>O que deves <b>'+money(less/100)+'</b></h3>'+line('handshake','Eu devo',owe,true)+items('liability').map(item).join('');
}

document.addEventListener('click',e=>{
  const el=e.target.closest('[data-rule-apply],[data-rule-delete],[data-template-use],[data-template-fill],[data-template-delete],[data-tag-show],[data-tag-delete],[data-asset-edit],[data-asset-delete]');if(!el)return;const d=el.dataset;
  if(d.ruleApply){const r=state.rules.find(x=>x.id===d.ruleApply),l=r?ruleMatches(r):[];if(l.length&&confirm('Passar '+plural(l.length,'movimento antigo','movimentos antigos')+' com "'+r.text+'" para '+r.category+'?')){l.forEach(t=>t.category=r.category);save();notify('Categorias atualizadas.')}}
  if(d.ruleDelete){state.rules=state.rules.filter(r=>r.id!==d.ruleDelete);save();notify('Regra removida.')}
  if(d.templateUse)useTemplate(d.templateUse);
  if(d.templateFill){const t=state.templates.find(x=>x.id===d.templateFill);if(!t)return;if(!templateReady(t)){notify('A conta ou o cofre deste modelo já não existe.');return}fillModal(t);categoryByHand=true;updateRuleHint();$('#amount').focus()}
  if(d.templateDelete&&confirm('Remover este modelo? Os movimentos já registados ficam.')){state.templates=state.templates.filter(t=>t.id!==d.templateDelete);save();notify('Modelo removido.')}
  if(d.tagShow){$('#movementSearch').value='';$('#typeFilter').value='all';$('#categoryFilter').value='all';$('#tagFilter').value=d.tagShow;render();navigate('movimentos')}
  if(d.tagDelete&&confirm('Remover a etiqueta #'+d.tagDelete+' de todos os movimentos? Os movimentos ficam.')){[...state.transactions,...state.recurring,...state.templates].forEach(t=>{if(t.tags){t.tags=t.tags.filter(x=>x!==d.tagDelete);if(!t.tags.length)delete t.tags}});save();notify('Etiqueta removida.')}
  if(d.assetEdit)openAsset(d.assetEdit);
  if(d.assetDelete&&confirm('Remover do património?')){state.assets=state.assets.filter(a=>a.id!==d.assetDelete);save();notify('Removido.')}
});
$('#menuTemplate').onclick=()=>{const id=menuId;closeMovementMenu();saveTemplate(id)};
function renderSmart(){renderRules();renderTemplates();renderTagReport();renderWorth()}
