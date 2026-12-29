/* Onde a app guarda os dados. Em modo demonstração usa um armazém à parte, só deste separador:
   o verdadeiro (localStorage) nunca é lido nem escrito, e não há ligação à conta. Todo o código usa "store". */
const DEMO_KEY='controlDemo',DEMO_DATA='controlDemoData';
const demo=(()=>{try{return sessionStorage.getItem(DEMO_KEY)==='1'}catch{return false}})();
const store=demo?(()=>{
  let data;try{data=JSON.parse(sessionStorage.getItem(DEMO_DATA))||{}}catch{data={}}
  const keep=()=>{try{sessionStorage.setItem(DEMO_DATA,JSON.stringify(data))}catch{}};
  return {getItem:k=>Object.hasOwn(data,k)?data[k]:null,setItem(k,v){data[k]=String(v);keep()},removeItem(k){delete data[k];keep()},keys:()=>Object.keys(data)};
})():{getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k),keys:()=>Object.keys(localStorage)};
function startDemo(){try{sessionStorage.setItem(DEMO_KEY,'1');sessionStorage.setItem(DEMO_DATA,JSON.stringify({santanderControlTheme:localStorage.getItem('santanderControlTheme')||'light'}))}catch{return false}location.reload();return true}
function stopDemo(){sessionStorage.removeItem(DEMO_KEY);sessionStorage.removeItem(DEMO_DATA);location.reload()}
/* Dados inventados, sempre com datas à volta de hoje */
function demoData(){
  const pad=n=>String(n).padStart(2,'0'),iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),now=new Date(),Y=now.getFullYear(),M=now.getMonth(),today=iso(now),tx=[];
  let seed=20261,n=0;const rnd=()=>(seed=seed*16807%2147483647)/2147483647,r2=v=>Math.round(v*100)/100,id=()=>'demo-'+(++n);
  const day=(back,d)=>iso(new Date(Y,M-back,Math.min(d,new Date(Y,M-back+1,0).getDate()))),ago=k=>iso(new Date(Y,M,now.getDate()-k));
  const add=(description,amount,date,category,o={})=>{if(date>today)return null;const t={id:id(),description,amount:r2(amount),date,type:'expense',category,account:'bank',...o};tx.push(t);return t};
  const move=(description,amount,date,from,to,o={})=>{if(date<=today)tx.push({id:id(),description,amount:r2(amount),date,type:'transfer',category:'Transferência',from,to,...o})};
  for(let b=7;b>=0;b--){
    add('Salário',1240,day(b,1),'Salário',{type:'income',recurring:'demo-r1'});add('Renda',420,day(b,2),'Casa',{recurring:'demo-r2'});add('Ginásio',29.9,day(b,3),'Ginásio',{recurring:'demo-r3'});
    add('Luz',b<2?57.4:41+rnd()*4,day(b,5),'Serviços');add('Internet',34.99,day(b,6),'Serviços');add('Streaming',8.99,day(b,7),'Lazer',{recurring:'demo-r4'});
    [4,11,18,25].forEach(d=>add('Supermercado',38+rnd()*30,day(b,d),'Alimentação'));[2,5,9,12,16,19,23,26].forEach(d=>add('Café',1.2+(rnd()>.6?1.1:0),day(b,d),'Alimentação'));
    add('Gasolina',45+rnd()*12,day(b,10),'Transportes');add('Jantar fora',18+rnd()*17,day(b,14),'Lazer');if(rnd()>.4)add('Roupa',25+rnd()*40,day(b,21),'Compras');
    move('Poupança do mês',100,day(b,2),'bank','savings');move('Para as férias',60,day(b,3),'bank','demo-v1');
  }
  add('Voo',138,ago(40),'Lazer',{tags:['Férias']});add('Hotel',210,ago(33),'Lazer',{tags:['Férias']});add('Restaurante',46.5,ago(32),'Alimentação',{tags:['Férias']});
  add('Hipermercado',62,ago(6),'Alimentação',{splits:[{category:'Alimentação',amount:44},{category:'Casa',amount:18}]});
  const dinner=add('Jantar de anos',80,ago(9),'Lazer',{refundExpected:60});move('Reembolso: Jantar de anos',20,ago(5),null,'bank',{kind:'deposit',category:'Reembolso',refundOf:dinner.id});
  const next=d=>{const x=new Date(Y,M,d);return iso(x>now?x:new Date(Y,M+1,d))},rec=(i,description,amount,d,o)=>({id:'demo-r'+i,description,amount,type:'expense',category:'Casa',account:'bank',day:d,next:next(d),paused:false,...o});
  return {v:2,currency:'EUR',removed:{},goals:[],transactions:tx,
    accounts:[{id:'bank',name:'Conta',type:'Conta à ordem',opening:640},{id:'savings',name:'Poupança',type:'Poupança',opening:900}],
    vaults:[{id:'demo-v1',name:'Férias',description:'Uma semana na praia',target:800,deadline:iso(new Date(Y,M+6,15))},{id:'demo-v2',name:'Bicicleta',description:'',target:350,deadline:''}],
    recurring:[rec(1,'Salário',1240,1,{type:'income',category:'Salário'}),rec(2,'Renda',420,2),rec(3,'Ginásio',29.9,3,{category:'Ginásio'}),rec(4,'Streaming',8.99,7,{category:'Lazer'})],
    categories:[{id:'demo-c1',type:'expense',name:'Ginásio',icon:'dumbbell'}],budgets:[{id:'demo-b1',category:'Alimentação',limit:260},{id:'demo-b2',category:'Lazer',limit:120},{id:'demo-b3',category:'Transportes',limit:60}],
    debts:[{id:'demo-d1',dir:'owed',person:'Marta',description:'Bilhetes do concerto',amount:35,date:ago(12),due:'',payments:[]},{id:'demo-d2',dir:'owe',person:'Tiago',description:'Almoço',amount:12.5,date:ago(4),due:iso(new Date(Y,M,now.getDate()+6)),payments:[]}],
    pots:[{id:'demo-p1',name:'Casa',color:'#2f6fed',pct:40},{id:'demo-p2',name:'Lazer',color:'#8b5cf6',pct:10},{id:'demo-p3',name:'Futuro',color:'#14845b',pct:20}],autoSplit:true,
    wishes:[{id:'demo-w1',name:'Auscultadores',price:79,note:'Os antigos falham',days:7,date:ago(8),status:'waiting'},{id:'demo-w2',name:'Ténis',price:95,note:'',days:14,date:ago(3),status:'waiting'}],
    rules:[{id:'demo-x1',text:'Gasolina',type:'expense',category:'Transportes'}],templates:[{id:'demo-t1',description:'Café',amount:1.2,type:'expense',category:'Alimentação',account:'bank'},{id:'demo-t2',description:'Bilhete de autocarro',amount:2,type:'expense',category:'Transportes',account:'bank'}],
    assets:[{id:'demo-a1',name:'Carro',value:6500,kind:'asset',icon:'car',updated:ago(20)},{id:'demo-a2',name:'Crédito do carro',value:2100,kind:'liability',icon:'landmark',updated:ago(20)}]};
}
