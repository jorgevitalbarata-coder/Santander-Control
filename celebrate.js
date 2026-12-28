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
function showParty(v){
  $('#milestone').classList.remove('show');$('#partyAmount').textContent=money(balance(v.id));$('#partyName').textContent=v.name;const box=$('#party');box.classList.remove('open');void box.offsetWidth;box.classList.add('open');box.setAttribute('aria-hidden','false');$('#partyClose').focus({preventScroll:true});
  setTimeout(()=>{if(box.classList.contains('open'))confetti(170,innerWidth/2,innerHeight*.42,1)},calmMotion.matches?0:850);
}
function closeParty(){$('#party').classList.remove('open');$('#party').setAttribute('aria-hidden','true');confettiRun++;$('#confetti').hidden=true}
$('#partyClose').onclick=closeParty;$('#partySee').onclick=()=>{closeParty();navigate('cofres')};$('#party').addEventListener('click',e=>{if(e.target.id==='party')closeParty()});$('#milestone').onclick=()=>{$('#milestone').classList.remove('show');navigate('cofres')};
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeParty()});
/* Papelinhos: rebentam a partir de um ponto e caem. Sem animação para quem a desligou no sistema. */
function confetti(count,x,y,power){
  if(calmMotion.matches)return;const c=$('#confetti'),ctx=c.getContext('2d'),r=Math.min(devicePixelRatio||1,2),run=++confettiRun,W=innerWidth,H=innerHeight,colors=['#ec0000','#ffb020','#14a46c','#ffffff','#ff7a7a','#7c6cf0'];c.width=W*r;c.height=H*r;c.hidden=false;ctx.scale(r,r);
  const bits=Array.from({length:count},()=>{const a=-Math.PI/2+(Math.random()-.5)*Math.PI*1.15,s=(260+Math.random()*620)*power;return {x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,w:6+Math.random()*6,h:4+Math.random()*7,spin:Math.random()*6,turn:(Math.random()-.5)*12,color:colors[Math.random()*colors.length|0]}});let last=performance.now(),age=0;
  requestAnimationFrame(function frame(t){if(run!==confettiRun)return;const d=Math.min(.04,Math.max(0,(t-last)/1000));last=t;age+=d;ctx.clearRect(0,0,W,H);let alive=0;
    bits.forEach(b=>{b.vx*=1-1.1*d;b.vy=b.vy*(1-1.1*d)+900*d;b.x+=b.vx*d;b.y+=b.vy*d;b.spin+=b.turn*d;if(b.y>H+20)return;alive++;ctx.save();ctx.globalAlpha=Math.max(0,Math.min(1,(4.2-age)*1.5));ctx.translate(b.x,b.y);ctx.rotate(b.spin);ctx.fillStyle=b.color;ctx.fillRect(-b.w/2,-b.h/2*Math.abs(Math.cos(b.spin*1.7)),b.w,b.h*Math.abs(Math.cos(b.spin*1.7))+.5);ctx.restore()});
    if(alive&&age<4.2)requestAnimationFrame(frame);else c.hidden=true});
}
