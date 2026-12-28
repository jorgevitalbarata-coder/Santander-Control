/* Festejar os cofres: aviso animado aos 25%, 50% e 75%, e festa aos 100%.
   Só conta quando o saldo do cofre sobe aqui. Abrir a app, trocar de conta ou receber dados de outro dispositivo não festeja. */
let cheerLevels=null,cheerOwner=null,cheerTimer=null,confettiRun=0;
const calmMotion=matchMedia('(prefers-reduced-motion: reduce)');
const cheerLevel=v=>Math.max(0,Math.min(4,Math.floor(cents(balance(v.id))*4/cents(v.target))));
function checkCheers(){
  const owner=dataKey(),now=new Map(state.vaults.map(v=>[v.id,{level:cheerLevel(v),saved:cents(balance(v.id))}])),before=cheerOwner===owner?cheerLevels:null;cheerLevels=now;cheerOwner=owner;if(!before)return;
  const up=state.vaults.filter(v=>{const a=before.get(v.id)||{level:0,saved:0},b=now.get(v.id);return b.level>a.level&&b.saved>a.saved}).sort((a,b)=>now.get(b.id).level-now.get(a.id).level)[0];
  if(up)queueCheer(up.id,now.get(up.id).level);
}
/* Espera que a janela feche e, se houver PIN, que a app esteja aberta */
function queueCheer(id,level){clearTimeout(cheerTimer);const go=()=>{if(document.documentElement.classList.contains('locked')){cheerTimer=setTimeout(go,500);return}const v=state.vaults.find(x=>x.id===id);if(!v||cheerLevel(v)<level)return;level===4?showParty(v):showMilestone(v,level)};cheerTimer=setTimeout(go,300)}
let milestoneTimer=null;
function showMilestone(v,level){
  const pct=level*25,left=cents(v.target)-cents(balance(v.id)),el=$('#milestone');$('#milestoneTitle').textContent={1:'Bom começo!',2:'Já vais a meio!',3:'Está quase!'}[level];$('#milestoneText').textContent=v.name+' chegou aos '+pct+'%. Faltam '+money(left/100)+'.';$('#milestonePct').textContent=pct+'%';
  el.classList.remove('show');el.style.setProperty('--from',(level-1)*25);el.style.setProperty('--to',pct);void el.offsetWidth;el.classList.add('show');clearTimeout(milestoneTimer);milestoneTimer=setTimeout(()=>el.classList.remove('show'),4500);confetti(28,innerWidth/2,90,.55);
}
const OPEN_AT=1.7; /* segundos até a porta abrir e rebentar a luz */
let partyRun=0;
function showParty(v){
  $('#milestone').classList.remove('show');$('#confetti').hidden=true;confettiRun++;const total=cents(balance(v.id)),box=$('#party');$('#partyName').textContent=v.name;box.classList.remove('open');void box.offsetWidth;box.classList.add('open');box.setAttribute('aria-hidden','false');$('#partyClose').focus({preventScroll:true});
  if(calmMotion.matches){$('#partyAmount').textContent=money(total/100);partyScene(total,true);return}
  $('#partyAmount').textContent=money(0);partyScene(total,false);setTimeout(()=>{if(box.classList.contains('open'))navigator.vibrate?.([40,60,40,60,140])},OPEN_AT*1000);
}
function closeParty(){$('#party').classList.remove('open');$('#party').setAttribute('aria-hidden','true');partyRun++}
/* Cenário: anéis de luz, ondas, bolhas, brilhos, fitas e papelinhos. Fica atrás do texto. */
function partyScene(total,still){
  const run=++partyRun,c=$('#partyCanvas'),ctx=c.getContext('2d'),R=Math.random,TAU=Math.PI*2,cool=['#7fe9ff','#58b7ff','#a58bff','#ffd257','#ff8fa3','#6ff0c8'];let W,H,cx,cy,U;
  const size=()=>{const r=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;c.width=W*r;c.height=H*r;ctx.setTransform(r,0,0,r,0,0);const b=$('.party-vault').getBoundingClientRect();cx=b.left+b.width/2;cy=b.top+b.height/2;U=Math.max(420,Math.min(W,H*1.3))};size();
  const small=W<760,stars=Array.from({length:small?26:46},()=>({x:R(),y:R(),s:3+R()*9,p:R()*TAU,v:1.2+R()*2,gold:R()<.55})),bubbles=Array.from({length:small?16:28},()=>({x:(R()-.5)*.34,y:R(),r:2+R()*7,v:.05+R()*.08,p:R()*TAU}));
  const shot=(far)=>{const a=R()*TAU,s=(.35+R()*.95)*U*far;return {x:0,y:0,vx:Math.cos(a)*s,vy:Math.sin(a)*s-U*.32,spin:R()*TAU,turn:(R()-.5)*7,color:cool[R()*cool.length|0]}},ribbons=Array.from({length:small?16:28},()=>({...shot(1.15),len:44+R()*46,w:4+R()*3,k:2+R()*1.6,p:R()*TAU})),bits=Array.from({length:small?80:150},()=>({...shot(1.35),w:5+R()*6,h:4+R()*6}));
  const ease=x=>1-(1-Math.min(1,Math.max(0,x)))**3;let start=null,last=0;
  function draw(t,d){
    const after=Math.max(0,t-OPEN_AT),lit=ease(t/1.1),blast=ease(after/.9);ctx.clearRect(0,0,W,H);ctx.globalCompositeOperation='lighter';
    /* clarão atrás do cofre */
    const g=ctx.createRadialGradient(cx,cy,0,cx,cy,U*(.34+.2*blast));g.addColorStop(0,'rgba('+(after?'255,214,110':'70,190,255')+','+(.22*lit+.5*Math.exp(-after*2)*(after?1:0)+.12*blast)+')');g.addColorStop(.45,'rgba(60,160,255,'+.16*lit+')');g.addColorStop(1,'rgba(30,80,200,0)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    /* raios quando a porta abre */
    if(after){ctx.save();ctx.translate(cx,cy);ctx.rotate(t*.12);for(let i=0;i<14;i++){ctx.rotate(TAU/14);const q=ctx.createLinearGradient(0,0,U*.75*blast+1,0);q.addColorStop(.1,'rgba(255,220,130,.15)');q.addColorStop(1,'rgba(255,220,130,0)');ctx.fillStyle=q;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(U*.75*blast+1,-U*.045);ctx.lineTo(U*.75*blast+1,U*.045);ctx.fill()}ctx.restore()}
    /* anéis que se abrem sem parar */
    for(let i=0;i<6;i++){const f=((t*.16+i/6)%1),r=U*(.2+f*.62),a=Math.sin(f*Math.PI)*.55*lit;ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.strokeStyle='rgba(70,180,255,'+a*.28+')';ctx.lineWidth=13;ctx.stroke();ctx.strokeStyle='rgba(140,230,255,'+a+')';ctx.lineWidth=2;ctx.stroke()}
    for(let i=0;i<3;i++){const f=(after-i*.16)/1.3;if(f>0&&f<1){ctx.beginPath();ctx.arc(cx,cy,U*ease(f)*1.2,0,TAU);ctx.strokeStyle='rgba(255,226,150,'+(1-f)*.7+')';ctx.lineWidth=9*(1-f)+1;ctx.stroke()}}
    /* ondas que correm dos lados para o cofre */
    for(let i=0;i<5;i++){ctx.beginPath();for(let x=-10;x<=W+10;x+=9){const k=Math.min(1,Math.abs(x-cx)/(W*.5)),y=cy+U*.05+Math.sin(x*.0058+t*(1+i*.13)+i*1.15)*(24+i*13)*k*lit;x<0?ctx.moveTo(x,y):ctx.lineTo(x,y)}ctx.strokeStyle='rgba(70,190,255,'+.1*lit+')';ctx.lineWidth=9;ctx.stroke();ctx.strokeStyle='rgba(130,232,255,'+(.62-i*.09)*lit+')';ctx.lineWidth=1.7;ctx.stroke()}
    bubbles.forEach(b=>{const y=1-((b.y+t*b.v)%1),px=cx+b.x*U+Math.sin(t*1.4+b.p)*9,py=cy+y*(H-cy)+20;ctx.beginPath();ctx.arc(px,py,b.r,0,TAU);ctx.strokeStyle='rgba(150,235,255,'+.55*Math.sin(y*Math.PI)*lit+')';ctx.lineWidth=1.3;ctx.stroke()});
    stars.forEach(s=>{const a=(.35+.65*Math.sin(t*s.v+s.p)**2)*lit*(.45+.55*blast),r=s.s*(.6+.6*a),x=s.x*W,y=s.y*H;ctx.fillStyle=s.gold?'rgba(255,216,120,'+a+')':'rgba(150,235,255,'+a+')';ctx.beginPath();for(let i=0;i<8;i++){const q=i*TAU/8,l=i%2?r*.2:r;ctx.lineTo(x+Math.cos(q)*l,y+Math.sin(q)*l)}ctx.fill()});
    ctx.globalCompositeOperation='source-over';
    if(after){
      const fall=b=>{b.vx*=1-1.5*d;b.vy=b.vy*(1-1.5*d)+U*.42*d;b.x+=b.vx*d;b.y+=b.vy*d;b.spin+=b.turn*d;return cy+b.y<H+90},fade=Math.max(0,Math.min(1,(7-after)/1.5));ctx.globalAlpha=fade;
      if(fade)bits.forEach(b=>{if(!fall(b))return;const s=Math.abs(Math.cos(b.spin*1.6));ctx.save();ctx.translate(cx+b.x,cy+b.y);ctx.rotate(b.spin);ctx.fillStyle=b.color;ctx.fillRect(-b.w/2,-b.h*s/2,b.w,b.h*s+.6);ctx.restore()});
      if(fade)ribbons.forEach(b=>{if(!fall(b))return;ctx.save();ctx.translate(cx+b.x,cy+b.y);ctx.rotate(b.spin*.35);ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();for(let i=0;i<=18;i++){const f=i/18;ctx.lineTo((f-.5)*b.len,Math.sin(f*TAU*b.k/1.5+t*5+b.p)*8)}ctx.strokeStyle=b.color;ctx.lineWidth=b.w;ctx.stroke();ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=b.w*.3;ctx.stroke();ctx.restore()});ctx.globalAlpha=1;
    }
  }
  if(still){draw(9,0);return}
  const count=t=>{const f=ease((t-OPEN_AT)/1.3);$('#partyAmount').textContent=money(Math.round(total*f)/100);return f>=1};let counted=false;
  const onResize=()=>{if(run===partyRun)size();else removeEventListener('resize',onResize)};addEventListener('resize',onResize);
  requestAnimationFrame(function frame(now){if(run!==partyRun)return;start??=now;const t=(now-start)/1000,d=Math.min(.04,Math.max(0,t-last));last=t;draw(t,d);if(!counted)counted=count(t);requestAnimationFrame(frame)});
}
$('#partyClose').onclick=closeParty;$('#partySee').onclick=()=>{closeParty();navigate('cofres')};$('#party').addEventListener('click',e=>{if(e.target.id==='party'||e.target.id==='partyCanvas')closeParty()});$('#milestone').onclick=()=>{$('#milestone').classList.remove('show');navigate('cofres')};
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeParty()});
/* Papelinhos: rebentam a partir de um ponto e caem. Sem animação para quem a desligou no sistema. */
function confetti(count,x,y,power){
  if(calmMotion.matches)return;const c=$('#confetti'),ctx=c.getContext('2d'),r=Math.min(devicePixelRatio||1,2),run=++confettiRun,W=innerWidth,H=innerHeight,colors=['#ec0000','#ffb020','#14a46c','#ffffff','#ff7a7a','#7c6cf0'];c.width=W*r;c.height=H*r;c.hidden=false;ctx.scale(r,r);
  const bits=Array.from({length:count},()=>{const a=-Math.PI/2+(Math.random()-.5)*Math.PI*1.15,s=(260+Math.random()*620)*power;return {x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,w:6+Math.random()*6,h:4+Math.random()*7,spin:Math.random()*6,turn:(Math.random()-.5)*12,color:colors[Math.random()*colors.length|0]}});let last=performance.now(),age=0;
  requestAnimationFrame(function frame(t){if(run!==confettiRun)return;const d=Math.min(.04,Math.max(0,(t-last)/1000));last=t;age+=d;ctx.clearRect(0,0,W,H);let alive=0;
    bits.forEach(b=>{b.vx*=1-1.1*d;b.vy=b.vy*(1-1.1*d)+900*d;b.x+=b.vx*d;b.y+=b.vy*d;b.spin+=b.turn*d;if(b.y>H+20)return;alive++;ctx.save();ctx.globalAlpha=Math.max(0,Math.min(1,(4.2-age)*1.5));ctx.translate(b.x,b.y);ctx.rotate(b.spin);ctx.fillStyle=b.color;ctx.fillRect(-b.w/2,-b.h/2*Math.abs(Math.cos(b.spin*1.7)),b.w,b.h*Math.abs(Math.cos(b.spin*1.7))+.5);ctx.restore()});
    if(alive&&age<4.2)requestAnimationFrame(frame);else c.hidden=true});
}
