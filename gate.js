"use strict";
const gateBus=typeof BroadcastChannel==="function"?new BroadcastChannel("earnmap.session.v1"):null;
const gateDefault=()=>location.hash==="#create"?"signup":"signin";
let gateMode=gateDefault(), gateRun=0, gateBusy=false, gateSessionCheck=0;
const gateLabel=mode=>mode==="signup"?"Create account":mode==="recover"?"Reset password":"Sign in";
const locked=()=>document.body.dataset.auth!=="unlocked";
const gateBrand='<div class="auth-brand"><img src="/earnmap-180.png" width="62" height="62" alt=""><h1>Earnmap</h1></div>';
function gateContent(html){
 view.innerHTML='<section class="auth-gate">'+gateBrand+html+'</section>';
}
function gateLoading(){
 document.body.dataset.auth="locked";
 gateContent('<p class="auth-loading" role="status">Checking your sign-in…</p>');
}
function gateError(msg){
 gateContent('<div class="auth-copy"><h2>Can’t connect</h2><p role="status">'+esc(msg)+'</p></div><button class="primary auth-full" type="button" id="auth-retry">Try again</button>');
 $("auth-retry").onclick=bootGate;
}
function gateForm(mode=gateDefault(), username="", message=""){
 document.body.dataset.auth="locked";gateMode=mode;
 const recovery=mode==="recover",signup=mode==="signup",label=gateLabel(mode);
 const modes='<div class="auth-mode" role="group" aria-label="Account access">'+[["signin","Sign in"],["signup","Create account"]].map(([v,title])=>'<button type="button" data-gate-mode="'+v+'" aria-pressed="'+(v===mode)+'">'+title+'</button>').join("")+'</div>';
 const name='<label>Username<input name="username" type="text" autocapitalize="none" spellcheck="false" autocomplete="username" minlength="3" maxlength="30" required value="'+esc(username)+'"></label>';
 const recoveryField=recovery?'<label>Recovery key<input name="recovery" type="text" autocapitalize="none" spellcheck="false" autocomplete="off" maxlength="40" required></label>':"";
 const password='<div class="auth-password-field"><label for="auth-password-input">'+(recovery?"New password":"Password")+'</label><div class="auth-password"><input id="auth-password-input" name="password" type="password" autocomplete="'+(signup||recovery?"new-password":"current-password")+'" minlength="12" maxlength="128" required><button type="button" id="auth-password-visibility" aria-label="Show password">Show</button></div></div>';
 const subtitle=recovery?"Use the recovery key you saved when you created your account.":signup?"Keep your routes, bills, and balances backed up.":"Sign in to see your routes, bills, and balances.";
 gateContent('<div class="auth-copy">'+(recovery?'<h2>Reset password</h2>':"")+'<p>'+subtitle+'</p></div>'+(recovery?"":modes)+
  '<form id="auth-form" class="auth-form">'+name+recoveryField+password+(signup||recovery?'<small>Use at least 12 characters.</small>':"")+
  '<p id="auth-error" class="error" role="alert">'+esc(message)+'</p><button type="submit" class="primary auth-full">'+label+'</button>'+
  ((!signup||recovery)?'<button type="button" class="auth-text-button" data-gate-mode="'+(recovery?"signin":"recover")+'">'+(recovery?"Back to sign in":"Forgot password?")+'</button>':"")+'</form>');
 const frm=$("auth-form"),submit=frm.querySelector('[type="submit"]'),passwordInput=frm.elements.password;
 for(const t of view.querySelectorAll("[data-gate-mode]"))t.onclick=()=>{if(!gateBusy&&t.dataset.gateMode!==gateMode){const selected=t.dataset.gateMode,person=frm.elements.username.value;gateForm(selected,person);$("auth-form").elements.username.focus({preventScroll:true})}};
 $("auth-password-visibility").onclick=e=>{const show=passwordInput.type==="password";passwordInput.type=show?"text":"password";e.currentTarget.textContent=show?"Hide":"Show";e.currentTarget.setAttribute("aria-label",show?"Hide password":"Show password")};
 frm.onsubmit=async e=>{
  e.preventDefault();if(gateBusy)return;gateBusy=true;submit.disabled=true;$("auth-error").textContent="";
  const fields=new FormData(frm);const person=fields.get("username");
  submit.textContent=signup?"Creating account…":recovery?"Resetting password…":"Signing in…";
  try{
   const session=await cloudRequest(mode,{username:person,password:fields.get("password"),...(recovery?{recovery:fields.get("recovery")}:{})});
   frm.reset();
   if(session.recovery){gateRecovery(session);return;}
   await activateAccount(session.account);
   unlockGate(true);
  }catch(error){if(frm.isConnected)$("auth-error").textContent=error.message;}
  finally{gateBusy=false;submit.disabled=false;submit.textContent=label;}
 };
}
function gateRecovery(session){
 gateContent('<div class="auth-copy"><h2>Save your recovery key</h2><p>Keep this somewhere private. You’ll need it if you forget your password.</p></div><code id="earnmap-recovery" class="cloud-recovery">'+esc(session.recovery)+'</code><div class="auth-recovery-actions"><button type="button" id="copy-gate-key" class="secondary">Copy recovery key</button><p class="error" id="auth-recovery-error" role="alert"></p><button type="button" id="auth-continue" class="primary auth-full">Continue to Earnmap</button></div>');
 const cp=$("copy-gate-key"),btn=$("auth-continue");
 cp.onclick=async()=>{try{await navigator.clipboard.writeText(session.recovery);cp.textContent="Copied"}catch{cp.textContent="Select and copy the key"}};
 btn.onclick=async()=>{
  if(gateBusy)return;gateBusy=true;btn.disabled=true;btn.textContent="Opening Earnmap…";
  try{await activateAccount(session.account);unlockGate(true);}
  catch(e){$("auth-recovery-error").textContent=e.message;}
  finally{gateBusy=false;btn.disabled=false;btn.textContent="Continue to Earnmap";}
 };
}
function unlockGate(offerMove=false){
 document.body.dataset.auth="unlocked";gateSessionCheck=Date.now();
 if(location.hash==="#create")history.replaceState(null,"",location.pathname+location.search);
 if(sheet.open)sheet.close();
 page="home";monthOpen=false;focusAccount="";currentBalance="";render();window.scrollTo(0,0);
 if(offerMove&&!cloud.hasSnapshot&&!cloud.dirty&&!guestError&&guestHasData()){
  open("Keep your device entries?",'<p class="note">Move the entries already on this device into your Earnmap account.</p><div class="stack">'+
   accountButton("Move this device’s entries","cloud-move","primary")+'<button class="secondary" type="button" id="auth-move-later">Not now</button></div>');
  $("auth-move-later").onclick=()=>sheet.close();
 }
}
function lockGate(mode="signin",message="",username=""){
 gateRun++;
 if(sheet.open)sheet.close();
 document.body.dataset.auth="locked";document.body.removeAttribute("data-page");
 window.scrollTo(0,0);gateForm(mode,username,message);
}
function authSignedOut(notify=true){
 lockGate("signin");
 if(notify)gateBus?.postMessage({type:"signedout"});
}
async function bootGate(){
 if(!locked())return;
 const n=++gateRun;gateLoading();
 try{
  const r=await cloudRequest();if(n!==gateRun)return;
  if(!r.account){gateForm(gateDefault());return;}
  await activateAccount(r.account);if(n===gateRun)unlockGate();
 }catch(e){if(n===gateRun)gateError(e.message);}
}
if(gateBus)gateBus.onmessage=e=>{
 if(e.data?.type!=="signedout"||locked())return;
 cloud.account=null;cloud.status="";cloud.dirty=false;cloud.conflict=false;data=guestData;readError=guestError;
 authSignedOut(false);
};
document.addEventListener("visibilitychange",async()=>{
 if(document.hidden||locked()||Date.now()-gateSessionCheck<60000)return;
 gateSessionCheck=Date.now();
 const id=cloud.account?.id;
 try{
  const r=await cloudRequest();if(locked()||cloud.account?.id!==id)return;
  if(r.account?.id!==id){cloud.account=null;cloud.status="";cloud.dirty=false;cloud.conflict=false;data=guestData;readError=guestError;authSignedOut(false);}
 }catch{}
});
bootGate();
