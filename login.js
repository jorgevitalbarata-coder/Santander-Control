/* Ecrã de entrada: primeiro a conta, só depois a app. Entra-se com o Google ou com um link enviado por email, sem palavras-passe.
   Com o ficheiro aberto no computador (sem endereço https) não há login, por isso a app abre logo. */
let mailTimer=null;
const authReturn=(()=>{const q=new URLSearchParams(location.search),h=new URLSearchParams(location.hash.slice(1));return q.has('code')?'code':q.has('error')||h.has('error')?'error':''})();
function loginStatus(text,kind=''){const el=$('#loginStatus');el.textContent=text;el.className='login-status '+kind}
function loginBusy(on){$('#loginScreen').classList.toggle('busy',on);['loginGoogle','loginSend','loginEmail'].forEach(id=>$('#'+id).disabled=on)}
function updateGate(){
  const out=online&&!user,root=document.documentElement,was=root.classList.contains('signed-out');root.classList.toggle('signed-out',out);document.title=out?'Entrar · Control':'Santander Control';
  if(!out){loginBusy(false);loginStatus('');return}
  if(!was)showLoginForm();
  let guest=null;try{guest=JSON.parse(localStorage.getItem(GUEST_KEY))}catch{}
  $('#loginGuest').hidden=!guest?.transactions?.length;
}
function showLoginForm(){clearInterval(mailTimer);$('#loginForm').hidden=false;$('#loginSent').hidden=true;loginBusy(false)}
const cleanUrl=()=>history.replaceState(null,'',location.pathname);
const loginOffline=()=>{if(navigator.onLine)return false;loginStatus('Sem internet. Liga-te para entrares.','bad');return true};
$('#loginGoogle').onclick=async()=>{
  if(loginOffline())return;loginBusy(true);loginStatus('A abrir o Google…');
  try{await authReady;const {error}=await authClient.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname}});if(error)throw error}
  catch{loginBusy(false);loginStatus('Não foi possível abrir o Google. Verifica a ligação e tenta outra vez.','bad')}
};
function mailError(e){
  if(e?.code==='email_address_not_authorized')return 'Ainda não é possível enviar o link para este email. Entra com o Google.';
  if(e?.code==='over_email_send_rate_limit'||e?.status===429)return 'Já foram enviados vários emails. Tenta mais tarde ou entra com o Google.';
  if(e?.code==='email_address_invalid'||e?.code==='validation_failed')return 'Este email não parece estar certo.';
  return 'Não foi possível enviar o email. Tenta outra vez ou entra com o Google.';
}
async function sendLink(email){
  if(loginOffline())return;loginBusy(true);loginStatus('A enviar…');
  try{
    await authReady;const {error}=await authClient.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+location.pathname}});if(error)throw error;
    loginBusy(false);loginStatus('');$('#loginForm').hidden=true;$('#loginSent').hidden=false;$('#loginSentTo').textContent=email;
    let left=60;const again=$('#loginAgain'),tick=()=>{again.disabled=left>0;again.textContent=left>0?'Enviar outra vez ('+left+' s)':'Enviar outra vez';if(left--<=0)clearInterval(mailTimer)};clearInterval(mailTimer);tick();mailTimer=setInterval(tick,1000);
  }catch(e){loginBusy(false);loginStatus(mailError(e),'bad')}
}
$('#loginForm').addEventListener('submit',e=>{e.preventDefault();const email=$('#loginEmail').value.trim();if(email)sendLink(email)});
$('#loginAgain').onclick=()=>sendLink($('#loginSentTo').textContent);$('#loginOther').onclick=()=>{showLoginForm();loginStatus('');$('#loginEmail').focus()};
$('#loginTheme').onclick=()=>{darkMode=!darkMode;applyTheme()};
/* Volta do Google ou do link do email */
if(online){
  if(authReturn==='error'){cleanUrl();loginStatus('O login não foi concluído, ou o link já não é válido. Tenta outra vez.','bad')}
  if(authReturn==='code'&&!user){loginBusy(true);loginStatus('A entrar…');
    authReady.then(()=>authClient.auth.getSession()).then(({data})=>{if(data.session)return;cleanUrl();loginBusy(false);loginStatus('Não foi possível entrar. Se usaste um link do email, abre-o no mesmo navegador onde o pediste.','bad')}).catch(()=>{loginBusy(false);loginStatus('Não foi possível entrar. Verifica a ligação.','bad')});
  }
}
updateGate();
