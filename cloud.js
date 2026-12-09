"use strict";
const cloud={account:null,revision:0,hasSnapshot:false,status:"",flight:null,dirty:false,conflict:false,connecting:false};
let guestData=data,guestError=readError,accountView=false;
const guestHasData=()=>!!guestData.profile||["accounts","routes","scheduled","plans","tx","bills","legacy"].some(k=>guestData[k]?.length);
const draftKey=id=>"earnmap.pending."+id;
const accountStatus=()=>cloud.account?(cloud.status||(cloud.hasSnapshot?"Saved to your account":"Ready to save")):"On this device";
function cloudStatus(value){
 cloud.status=value;const el=$("earnmap-save-status");if(el)el.textContent=accountStatus();
 const wallet=$("earnmap-wallet-status");if(wallet)wallet.textContent=accountStatus();
}
function cloudWalletLink(){
 return '<div class="earnmap-wallet-link">'+button('<span>'+esc(cloud.account?cloud.account.username:"Earnmap account")+'<small id="earnmap-wallet-status">'+esc(accountStatus())+'</small></span><span aria-hidden="true">›</span>',"cloud-account","wallet-cloud-btn")+'</div>';
}
async function cloudRequest(action,payload={}){
 const options={cache:"no-store",credentials:"same-origin"};
 if(action)Object.assign(options,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...payload})});
 let res, j;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),18000);
 try{res=await fetch("/api/account",{...options,signal:controller.signal});j=await res.json();}
 catch{throw Error("Can’t reach Earnmap. Check your connection and try again.")}
 finally{clearTimeout(timer)}
 if(!res.ok){const ex=Error(j.error??"Couldn’t connect to your account.");ex.status=res.status;throw ex;}
 return j;
}
function readDraft(id){
 try{const d=JSON.parse(localStorage.getItem(draftKey(id))??"null");return d&&Number.isSafeInteger(d.revision)&&valid(d.state)?d:null;}
 catch{return null;}
}
function stashDraft(){
 try{localStorage.setItem(draftKey(cloud.account.id),JSON.stringify({revision:cloud.revision,state:data}));return true}
 catch{return false}
}
function dropDraft(id){try{localStorage.removeItem(draftKey(id))}catch{}}
function installCloudState(result,a,discard=false){
 if(result.state!==null&&!valid(result.state))throw Error("Cloud data couldn’t be read. Nothing was overwritten.");
 if(!cloud.account){guestData=data;guestError=readError;}
 const draft=discard?null:readDraft(a.id);
 cloud.account=a;cloud.revision=result.revision;cloud.hasSnapshot=result.state!==null;cloud.conflict=false;cloud.dirty=false;
 if(discard)dropDraft(a.id);
 if(draft&&JSON.stringify(draft.state)!==JSON.stringify(result.state)){
  data=draft.state;cloud.dirty=true;cloud.conflict=draft.revision!==result.revision;cloud.revision=draft.revision;
 }else{data=result.state??base();if(draft)dropDraft(a.id)}
 readError=false;
 cloudStatus(cloud.conflict?"Sync paused: another device saved first":cloud.dirty?"Waiting to sync":"");
 render();
 if($("wallet-pane"))openWallet();
 if(cloud.dirty&&!cloud.conflict)flushCloud();
}
async function activateAccount(a){
 const result=await cloudRequest("load");
 installCloudState(result,a);
}
function forgetGuestAfterUpload(){
 try{localStorage.removeItem(oldKey);localStorage.removeItem(key)}catch{}
 guestData=base();guestError=false;
}
function saveBackup(state){
 const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:"application/json"}));const link=document.createElement("a");link.href=url;link.download="earnmap-"+today()+".json";link.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function cloudWrite(next,msg){
 if(cloud.moving||cloud.signingOut){flash("Wait for the account action to finish.");return false;}
 data=next;cloud.dirty=true;const stored=stashDraft();
 render();
 cloudStatus(cloud.conflict?"Sync paused: another device saved first":"Saving to your account…");
 if(msg)flash(stored?"Saved on this device · syncing…":"Saving… keep the app open");
 flushCloud();
 return true;
}
function flushCloud(){
 if(cloud.flight)return cloud.flight;
 if(!cloud.account||cloud.conflict||!cloud.dirty)return Promise.resolve(!cloud.dirty);
 const sent=data, revision=cloud.revision, identity=cloud.account.id;
 cloud.flight=(async()=>{
  try{
   const next=await cloudRequest("save",{revision,state:sent});
   if(cloud.account?.id!==identity)return false;
   cloud.revision=next.revision;cloud.hasSnapshot=true;
   if(data===sent){
    cloud.dirty=false;dropDraft(identity);
    cloudStatus("");return true;
   }
   stashDraft();return false;
  }catch(e){
   if(e.status===409){
    try{
     const live=await cloudRequest("load");
     if(live.state&&JSON.stringify(live.state)===JSON.stringify(sent)){
      cloud.revision=live.revision;cloud.hasSnapshot=true;
      if(data===sent){cloud.dirty=false;dropDraft(identity);cloudStatus("");return true}
      stashDraft();return false;
     }
    }catch{}
    cloud.conflict=true;
   }
   cloudStatus(cloud.conflict?"Sync paused: another device saved first":e.status===401?"Sign in again to sync":"Not yet backed up");
   if(e.status===401&&typeof lockGate==="function")lockGate("signin","Sign in again to sync your changes.",cloud.account?.username??"");
   return false;
  }finally{cloud.flight=null;if(cloud.dirty&&!cloud.conflict&&cloud.revision>revision)setTimeout(flushCloud,0);}
 })();
 return cloud.flight;
}
function accountButton(text,label,style="secondary"){return button(text,label,style)}
function openCloudAccount(){
 accountView=true;
 if(!cloud.account){lockGate("signin");return;}
 const canMove=!cloud.hasSnapshot&&!cloud.dirty&&!guestError&&guestHasData();
 open("Earnmap account",'<div class="cloud-account-summary"><b>'+esc(cloud.account.username)+'</b><span id="earnmap-save-status" role="status">'+esc(accountStatus())+'</span></div><div class="stack">'+
  (canMove?accountButton("Move this device’s entries","cloud-move","primary"):"")+
  (cloud.conflict?accountButton("Export this device’s changes","cloud-export")+accountButton("Use cloud copy","cloud-use-remote","secondary"):cloud.dirty?accountButton("Retry cloud save","cloud-retry"): "")+
  (cloud.status==="Sign in again to sync"?accountButton("Sign in again","cloud-signin","primary"):"")+
  accountButton("Sign out","cloud-signout","secondary")+'</div>');
}
function moveGuest(){
 if(!cloud.account||cloud.hasSnapshot||cloud.dirty||!guestHasData()||guestError)return;
 open("Move entries to your account?",'<p class="note">Earnmap will save your entries to your private account. They’ll stop showing in guest mode once the cloud save succeeds.</p><p class="error" id="formerror" role="alert"></p><button type="button" class="primary" id="earnmap-move-confirm">Move and back up</button>');
 const b=$("earnmap-move-confirm");
 b.onclick=async()=>{
  if(b.disabled||cloud.moving)return;b.disabled=true;cloud.moving=true;
  try{
   if(cloud.hasSnapshot||cloud.dirty)throw Error("This account already has changes. Export a backup before replacing anything.");
   const next=await cloudRequest("save",{revision:cloud.revision,state:guestData});
   cloud.revision=next.revision;cloud.hasSnapshot=true;data=guestData;
   forgetGuestAfterUpload();cloudStatus("");render();if(b.isConnected)openCloudAccount();flash("Entries backed up");
  }catch(e){if(b.isConnected)err(e.status===409?"This account already has saved data. No entries were moved.":e.message);else flash(e.message)}
  finally{b.disabled=false;cloud.moving=false}
 };
}
async function cloudSignOut(){
 if(!cloud.account||cloud.signingOut)return;
 if(cloud.moving){flash("Wait for your entries to finish moving.");return;}
 cloud.signingOut=true;
 try{
  if(cloud.dirty&&(!await flushCloud()||cloud.dirty)){flash("Back up or sync your unsaved changes before signing out.");return;}
  await cloudRequest("signout");
  cloud.account=null;cloud.revision=0;cloud.hasSnapshot=false;cloud.conflict=false;cloud.dirty=false;
  data=guestData;readError=guestError;cloudStatus("");authSignedOut();
 }catch(e){flash(e.message)}finally{cloud.signingOut=false}
}
function cloudAction(action){
 if(action==="cloud-account")openCloudAccount();
 else if(action==="cloud-signin")lockGate("signin","",cloud.account?.username??"");
 else if(action==="cloud-move")moveGuest();
 else if(action==="cloud-signout")cloudSignOut();
 else if(action==="cloud-export")saveBackup(data);
 else if(action==="cloud-retry"){cloudStatus("Saving to your account…");flushCloud().then(ok=>{if(ok&&sheet.open&&accountView)openCloudAccount()});}
 else if(action==="cloud-use-remote"){
  approve("Use the cloud copy?","This replaces this device’s unsynced changes. Export a backup first if you want to keep them.","Use cloud copy",()=>{
   cloudRequest("load").then(r=>{installCloudState(r,cloud.account,true);openCloudAccount();flash("Cloud copy loaded")}).catch(e=>flash(e.message));return false;
  });
 }
}
window.addEventListener("online",()=>{if(cloud.dirty)flushCloud()});
sheet.addEventListener("close",()=>{accountView=false});
