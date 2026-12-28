/* Evolução do saldo total. Parte do saldo de hoje e anda para trás, desfazendo os movimentos.
   O saldo inicial das contas não tem data, por isso conta desde o início. */
let evolutionRange='',evolutionData=[];
/* Quanto um movimento muda o saldo total. Transferências entre contas ou cofres não mudam nada. */
const balanceEffect=t=>t.type==='income'||isDeposit(t)?cents(t.amount):t.type==='expense'||isWithdraw(t)?-cents(t.amount):0;
function balancePoints(range){
  const list=active(),total=cents(totals().balance);if(!list.length)return [];
  const first=list.reduce((m,t)=>t.date<m?t.date:m,'9999'),now=today(),at=date=>total-list.reduce((s,t)=>t.date>date?s+balanceEffect(t):s,0),[y,m,d]=now.split('-').map(Number),points=[];
  if(range==='30d'){
    for(let i=29;i>=0;i--){const day=isoDate(new Date(y,m-1,d-i)),next=isoDate(new Date(y,m-1,d-i+1));if(next<first)continue;points.push({date:day,value:at(day),label:new Date(day+'T12:00').toLocaleDateString('pt-PT',{day:'numeric',month:'short'})})}
  }else{
    const months=range==='6m'?6:range==='1a'?12:Infinity;
    for(let i=0;i<months;i++){const start=new Date(y,m-1-i,1),key=isoDate(start).slice(0,7);if(key<first.slice(0,7)||i>600)break;points.unshift({date:key,value:at(isoDate(new Date(y,m-i,0))),label:i?start.toLocaleDateString('pt-PT',{month:'short',year:'2-digit'}):'Hoje'})}
  }
  if(points.length)Object.assign(points.at(-1),{value:total,label:'Hoje'});
  return points;
}
function niceTicks(min,max){
  if(min>=0&&min<max*.5)min=0;if(max<=0&&max>min*.5)max=0;if(min===max){min-=1000;max+=1000}
  const raw=(max-min)/4,p=10**Math.floor(Math.log10(raw)),step=[1,2,2.5,5,10].find(k=>k*p>=raw)*p,ticks=[];
  for(let v=Math.floor(min/step)*step;v<max+step*.999;v+=step)ticks.push(Math.round(v));
  return ticks;
}
function renderEvolution(){
  const list=active(),box=$('#evolutionChart');
  if(!evolutionRange&&list.length){const first=list.reduce((m,t)=>t.date<m?t.date:m,'9999');evolutionRange=balancePoints('todo').length>2&&first<today()?'6m':'30d'}
  const range=evolutionRange||'30d',data=evolutionData=balancePoints(range);
  $$('[data-range]').forEach(b=>{const on=b.dataset.range===range;b.classList.toggle('selected',on);b.setAttribute('aria-pressed',on)});
  $('#evolutionNow').textContent=money(totals().balance);$('#evolutionTip').hidden=true;
  const few=data.length<2;$('#evolutionTable').hidden=few;box.hidden=few;$('#evolutionEmpty').hidden=!few;
  if(few){$('#evolutionEmpty').textContent=data.length?'Ainda só tens movimentos de um mês. Vê a evolução em 30 dias.':'Regista movimentos para veres o teu saldo a evoluir.';$('#evolutionChange').textContent='';return}
  const diff=data.at(-1).value-data[0].value,since=range==='30d'?data[0].label:'o fim de '+monthName(data[0].date);
  $('#evolutionChange').innerHTML=diff?'<span class="'+(diff>0?'positive':'negative')+'">'+icon(diff>0?'trending-up':'trending-down')+(diff>0?'+':'−')+money(Math.abs(diff)/100)+'</span> desde '+since:'Igual desde '+since;
  $('#evolutionRows').innerHTML=[...data].reverse().map(p=>'<tr><td>'+(p.date.length===7?monthName(p.date)+(p.label==='Hoje'?' (até hoje)':''):fmtDate(p.date))+'</td><td class="right">'+money(p.value/100)+'</td></tr>').join('');
  const W=box.clientWidth,H=240;if(!W)return; /* página escondida: o ResizeObserver volta a desenhar */
  const ticks=niceTicks(Math.min(...data.map(p=>p.value)),Math.max(...data.map(p=>p.value))),lo=ticks[0],hi=ticks.at(-1),digits=ticks.some(t=>t%100)?2:0,text=v=>(v/100).toLocaleString('pt-PT',{minimumFractionDigits:digits,maximumFractionDigits:digits,useGrouping:true});
  const left=Math.max(...ticks.map(t=>text(t).length))*6.6+12,right=16,top=12,bottom=28,x=i=>left+(W-left-right)*i/(data.length-1),y=v=>top+(H-top-bottom)*(hi-v)/(hi-lo),line=data.map((p,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(p.value).toFixed(1)).join(''),base=y(Math.max(lo,Math.min(hi,0))),every=Math.max(1,Math.ceil(data.length/Math.max(2,Math.floor((W-left)/64)))),last=data.length-1;
  data.forEach((p,i)=>{p.x=x(i);p.y=y(p.value)});
  box.innerHTML='<svg width="'+W+'" height="'+H+'" aria-hidden="true">'+ticks.map(t=>'<line class="'+(t===0?'evo-zero':'evo-grid')+'" x1="'+left+'" x2="'+(W-right)+'" y1="'+y(t)+'" y2="'+y(t)+'"/><text class="evo-text" x="'+(left-8)+'" y="'+(y(t)+4)+'" text-anchor="end">'+text(t)+'</text>').join('')+data.map((p,i)=>(last-i)%every?'':'<text class="evo-text" x="'+x(i)+'" y="'+(H-8)+'" text-anchor="'+(i===last?'end':i===0?'start':'middle')+'"'+(i===last?' dx="8"':'')+'>'+esc(p.label)+'</text>').join('')+'<path class="evo-area" d="'+line+'L'+x(last)+' '+base+'L'+left+' '+base+'Z"/><path class="evo-line" d="'+line+'"/><line class="evo-cross" id="evoCross" y1="'+top+'" y2="'+(H-bottom)+'" visibility="hidden"/><circle class="evo-dot" id="evoDot" r="5" cx="'+x(last)+'" cy="'+y(data[last].value)+'"/></svg>';
  box.setAttribute('aria-label','Saldo total: '+money(data[0].value/100)+' no início e '+money(data[last].value/100)+' hoje. Usa as setas para ver cada ponto.');
}
let evolutionIndex=-1;
function showPoint(i){
  const data=evolutionData,p=data[i],tip=$('#evolutionTip');if(!p||p.x===undefined||!$('#evoDot'))return;evolutionIndex=i;
  $('#evoCross').setAttribute('x1',p.x);$('#evoCross').setAttribute('x2',p.x);$('#evoCross').setAttribute('visibility','visible');$('#evoDot').setAttribute('cx',p.x);$('#evoDot').setAttribute('cy',p.y);
  const d=i?p.value-data[i-1].value:0;tip.hidden=false;tip.innerHTML='<b>'+money(p.value/100)+'</b><span>'+(p.date.length===7?monthName(p.date):fmtDate(p.date))+'</span>'+(i?'<span>'+(d?(d>0?'+':'−')+money(Math.abs(d)/100):'Sem mudança')+(p.date.length===7?' no mês':' no dia')+'</span>':'');
  const W=$('#evolutionChart').clientWidth,w=tip.offsetWidth;tip.style.left=(p.x+w+16>W?Math.max(0,p.x-w-12):p.x+12)+'px';tip.style.top=Math.max(0,Math.min(p.y-tip.offsetHeight/2,212-tip.offsetHeight))+'px';
}
function hidePoint(){const p=evolutionData.at(-1);$('#evolutionTip').hidden=true;evolutionIndex=-1;$('#evoCross')?.setAttribute('visibility','hidden');if(p?.x!==undefined&&$('#evoDot')){$('#evoDot').setAttribute('cx',p.x);$('#evoDot').setAttribute('cy',p.y)}}
{
  const box=$('#evolutionChart'),pick=e=>{if(!evolutionData.length)return;const x=e.clientX-box.getBoundingClientRect().left;showPoint(evolutionData.reduce((b,p,i)=>Math.abs(p.x-x)<Math.abs(evolutionData[b].x-x)?i:b,0))};
  box.addEventListener('pointermove',pick);box.addEventListener('pointerdown',pick);box.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')hidePoint()});box.addEventListener('blur',hidePoint);
  box.addEventListener('keydown',e=>{const n=evolutionData.length-1,i=evolutionIndex<0?n:evolutionIndex,to={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:n}[e.key];if(to===undefined)return;e.preventDefault();showPoint(Math.max(0,Math.min(n,evolutionIndex<0&&e.key==='ArrowLeft'?n:to)))});
  $$('[data-range]').forEach(b=>b.onclick=()=>{evolutionRange=b.dataset.range;renderEvolution()});
  appLoaded.then(()=>new ResizeObserver(()=>renderEvolution()).observe($('#page-estatisticas')));
}
