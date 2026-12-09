import { createCipheriv,createDecipheriv,createHmac,randomBytes,scrypt,timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { get,put,del,BlobNotFoundError,BlobPreconditionFailedError } from '@vercel/blob';

const derivePassword=promisify(scrypt);
const cookieName='__Host-earnmap';
const ttl=30*86400;
const origins=new Set(['https://earnmap.vercel.app','https://routebook-rust.vercel.app']);
const maxBody=3*1024*1024;
const random=n=>randomBytes(n).toString('base64url');
class AppError extends Error{constructor(status,message){super(message);this.status=status}}
const fail=(status,message)=>{throw new AppError(status,message)};
const key=()=>{const s=process.env.EARNMAP_AUTH_SECRET;if(!s||s.length<40)throw Error('Missing account secret');return s};
const hash=(purpose,value)=>createHmac('sha256',key()).update(purpose+'\0'+value).digest('base64url');
const encryptionKey=()=>createHmac('sha256',key()).update('account-storage-v1').digest();
const equal=(a,b)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)};
function seal(path,data){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',encryptionKey(),iv);cipher.setAAD(Buffer.from(path));
 return Buffer.concat([iv,cipher.update(JSON.stringify(data),'utf8'),cipher.final(),cipher.getAuthTag()]);
}
function unseal(path,raw){
 if(raw.length<29)throw Error('Corrupt account data');
 const cipher=createDecipheriv('aes-256-gcm',encryptionKey(),raw.subarray(0,12));cipher.setAAD(Buffer.from(path));cipher.setAuthTag(raw.subarray(-16));
 return JSON.parse(Buffer.concat([cipher.update(raw.subarray(12,-16)),cipher.final()]).toString('utf8'));
}
const prefix='earnmap/v1/';
const credentialPath=u=>prefix+'accounts/'+hash('username',u);
const ledgerPath=id=>prefix+'ledgers/'+id;
const sessionPath=t=>prefix+'sessions/'+hash('session',t);
const duplicate=e=>e instanceof BlobPreconditionFailedError||/already exists|precondition/i.test(e?.message??'');
function blobStore(){
 return {
  async read(path){
   try{
    const r=await get(path,{access:'private',useCache:false});if(!r)return null;
    if(r.statusCode!==200||!r.stream||!r.blob.etag)throw Error('Unexpected storage response');
    const raw=Buffer.from(await new Response(r.stream).arrayBuffer());
    return {value:unseal(path,raw),etag:r.blob.etag};
   }catch(e){if(e instanceof BlobNotFoundError)return null;throw e}
  },
  async write(path,data,etag){
   try{await put(path,seal(path,data),{access:'private',contentType:'application/octet-stream',addRandomSuffix:false,allowOverwrite:!!etag,...(etag?{ifMatch:etag}:{})});return true;}
   catch(e){if(duplicate(e))return false;throw e}
  },
  async remove(path){await del(path)}
 };
}
function credentials(input){
 const name=typeof input.username==='string'?input.username.trim().toLowerCase():'';
 const password=typeof input.password==='string'?input.password:'';
 if(!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(name))fail(400,'Use 3–30 characters: letters, numbers, periods, dashes or underscores.');
 if(password.length<12||password.length>128)fail(400,'Use a password with 12–128 characters.');
 return {name,password};
}
const passwordHash=async(password,salt)=>Buffer.from(await derivePassword(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024})).toString('base64url');
async function limit(store,kind,input,n,ms){
 const p=prefix+'limits/'+hash(kind,input), now=Date.now();
 for(let retry=0;retry<5;retry++){
  const old=await store.read(p), entry=old?.value;
  const next=entry&&entry.until>now?{n:entry.n+1,until:entry.until}:{n:1,until:now+ms};
  if(next.n>n)fail(429,'Too many attempts. Try again later.');
  if(await store.write(p,next,old?.etag))return;
 }
 fail(429,'Too many attempts. Try again later.');
}
const tokenFrom=header=>(header??'').split(/;\s*/).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
const cookie=(token,age)=>cookieName+'='+token+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Strict';
async function readSession(store,req){
 const tok=tokenFrom(req.headers.cookie);
 if(!tok||!/^[-_a-zA-Z0-9]{43}$/.test(tok))return null;
 const path=sessionPath(tok), s=(await store.read(path))?.value;
 if(!s)return null;
 if(s.expires<=Date.now()){await store.remove(path);return null}
 const acc=await store.read(credentialPath(s.name));
 if(!acc||acc.value.id!==s.id||acc.value.epoch!==s.epoch)return null;
 return {path,...acc.value};
}
async function loginSession(store,res,account){
 const token=random(32);
 if(!await store.write(sessionPath(token),{name:account.name,id:account.id,epoch:account.epoch,expires:Date.now()+ttl*1000}))throw Error('Could not create session');
 res.setHeader('Set-Cookie',cookie(token,ttl));
}
async function body(req){
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))fail(415,'Expected JSON.');
 const length=Number(req.headers['content-length']??0);if(length>maxBody)fail(413,'This backup is too large to sync.');
 if(req.body!==undefined){
  const text=typeof req.body==='string'?req.body:Buffer.isBuffer(req.body)?req.body.toString('utf8'):JSON.stringify(req.body);
  if(typeof text!=='string'||Buffer.byteLength(text)>maxBody)fail(413,'This backup is too large to sync.');
  try{const data=JSON.parse(text);if(!data||Array.isArray(data)||typeof data!=='object')throw Error();return data}catch{fail(400,'Invalid request.')}
 }
 let size=0;const chunks=[];
 for await(const chunk of req){size+=chunk.length;if(size>maxBody)fail(413,'This backup is too large to sync.');chunks.push(chunk)}
 try{const data=JSON.parse(Buffer.concat(chunks));if(!data||Array.isArray(data)||typeof data!=='object')throw Error();return data}catch{fail(400,'Invalid request.')}
}
const send=(res,status,payload)=>{res.statusCode=status;res.end(JSON.stringify(payload))};
function allowedOrigin(req){
 const o=req.headers.origin;
 return origins.has(o)||(process.env.EARNMAP_TEST_ORIGIN&&o===process.env.EARNMAP_TEST_ORIGIN);
}
const ipOf=req=>String(req.headers['x-vercel-forwarded-for']??req.socket?.remoteAddress??'unknown').split(',')[0].trim().slice(0,64);
const invalidSignIn=()=>fail(401,'Username or password is incorrect.');
function sessionPublic(a){return a?{id:a.id,username:a.name}:null}
export function accountHandler(storage=blobStore()){
 return async function handler(req,res){
  res.setHeader('Cache-Control','no-store, private');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options','nosniff');
  try{
   if(req.method==='GET'){
    const a=await readSession(storage,req);return send(res,200,{account:sessionPublic(a)});
   }
   if(req.method!=='POST'){res.setHeader('Allow','GET, POST');fail(405,'Method not allowed.')}
   if(!allowedOrigin(req))fail(403,'Open Earnmap directly to continue.');
   const input=await body(req), action=input.action, ip=ipOf(req);
   if(action==='signup'||action==='signin'||action==='recover'){
    const {name,password}=credentials(input);const p=credentialPath(name);
    await limit(storage,'ip-'+action,ip,action==='signup'?4:22,action==='signup'?3600000:900000);
    if(action!=='signup')await limit(storage,'account-'+action,name,action==='recover'?6:12,900000);
    const old=await storage.read(p);let account,recovery;
    if(action==='signup'){
     if(old)fail(409,'That username is taken.');
     const salt=random(18);recovery=random(24);
     account={id:random(18),name,salt,pass:await passwordHash(password,salt),recovery:hash('recovery',recovery),epoch:0};
     if(!await storage.write(p,account))fail(409,'That username is taken.');
    }else if(action==='signin'){
     const found=old?.value;
     const h=await passwordHash(password,found?.salt??'earnmap-empty-account-salt');
     if(!found||!equal(h,found.pass))invalidSignIn();
     account=found;
    }else{
     const found=old?.value,r=typeof input.recovery==='string'?input.recovery.trim():'';
     if(!found||!/^[-_a-zA-Z0-9]{32}$/.test(r)||!equal(hash('recovery',r),found.recovery))fail(401,'Username or recovery key is incorrect.');
     const salt=random(18);recovery=random(24);
     account={...found,salt,pass:await passwordHash(password,salt),recovery:hash('recovery',recovery),epoch:found.epoch+1};
     if(!await storage.write(p,account,old.etag))fail(409,'Account changed. Try again.');
    }
    await loginSession(storage,res,account);
    return send(res,200,{account:sessionPublic(account),...(recovery?{recovery}:{})});
   }
   const a=await readSession(storage,req);
   if(action==='signout'){
    if(a)await storage.remove(a.path);
    res.setHeader('Set-Cookie',cookie('',0));return send(res,200,{ok:true});
   }
   if(!a)fail(401,'Sign in to use cloud saves.');
   const p=ledgerPath(a.id);
   if(action==='load'){
    const curr=await storage.read(p);return send(res,200,{revision:curr?.value.revision??0,state:curr?.value.state??null});
   }
   if(action==='save'){
    if(!Number.isSafeInteger(input.revision)||input.revision<0||!valid(input.state))fail(400,'This backup could not be saved.');
    const curr=await storage.read(p), rev=curr?.value.revision??0;
    if(rev!==input.revision)fail(409,'Another device saved first.');
    if(!await storage.write(p,{revision:rev+1,state:input.state},curr?.etag))fail(409,'Another device saved first.');
    return send(res,200,{revision:rev+1});
   }
   fail(400,'Unknown action.');
  }catch(e){
   if(e instanceof AppError)return send(res,e.status,{error:e.message});
   return send(res,503,{error:'Cloud storage is unavailable. Try again shortly.'});
  }
 };
}
export default accountHandler();

const types=["Checking","Savings","Cash","Investments","Other"], uuid=()=>crypto.randomUUID(), usd=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"});
const m=n=>usd.format(n/100), signed=n=>(n>0?"+":"")+m(n), cash=n=>Math.round(Number(n)*100), esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const date=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-"), today=()=>date(new Date()), display=d=>new Date(d+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"});
const okDate=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s+"T00:00Z").toISOString().slice(0,10)===s;
const max=1e10, isInt=(n,l=-max,h=max)=>Number.isSafeInteger(n)&&n>=l&&n<=h, named=s=>typeof s==="string"&&s.trim().length>0&&s.length<=70, safeId=s=>typeof s==="string"&&/^[a-zA-Z0-9_-]{1,60}$/.test(s);
const isList=(l,fn,n=15000)=>Array.isArray(l)&&l.length<=n&&l.every(fn), unique=l=>new Set(l.map(x=>x.id)).size===l.length;
const base=()=>({version:2,accounts:[],flex:null,routes:[],plans:[],tx:[],bills:[],legacy:[],preset:[]});
function dropUnusedPresets(s){
 const preset={checking:"Bank of America Checking",savings:"Bank of America Savings"};
 const accounts=s.accounts.filter(a=>!(Object.hasOwn(preset,a.id)&&a.name===preset[a.id]&&a.opening===null
 &&!s.routes.some(r=>r.account===a.id)
 &&!s.plans.some(p=>p.from===a.id||p.parts.some(v=>v.to===a.id))
 &&!s.tx.some(t=>t.account===a.id||t.to===a.id)));
 return {...s,accounts,flex:accounts.some(a=>a.id===s.flex)?s.flex:null};
}
const validStartTime=t=>typeof t==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
const oldRoute=r=>r&&safeId(r.id)&&okDate(r.date)&&isInt(r.pay,0)&&typeof r.minutes==="number"&&r.minutes>0&&r.minutes<=1440;
const oldPlan=p=>p&&safeId(p.id)&&okDate(p.date)&&named(p.source)&&isInt(p.amount,1)&&isList(p.parts,a=>a&&named(a.name)&&isInt(a.amount,0)&&typeof a.done==="boolean",12);
function migrate(v){if(!v||!isList(v.routes,oldRoute)||!unique(v.routes)||!isList(v.paydays,oldPlan)||!unique(v.paydays))throw Error("Backup is not valid.");return {...base(),routes:v.routes.map(r=>({id:r.id,date:r.date,pay:r.pay,minutes:r.minutes,account:null,...(typeof r.miles==="number"?{miles:r.miles}:{}),...(isInt(r.cost,0)?{cost:r.cost}:{})})),legacy:v.paydays,preset:Array.isArray(v.split)?v.split.filter(p=>p&&named(p.name)&&isInt(p.percent,1,100)).map(p=>({name:p.name,percent:p.percent})):[]}}
const validProfile=p=>p==null||(
 typeof p==="object"&&!Array.isArray(p)&&typeof p.name==="string"&&p.name.length<=36&&
 (p.photo===null||(typeof p.photo==="string"&&p.photo.length<=70000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(p.photo)))
);
const validPaycheck=p=>p==null||(typeof p==="object"&&!Array.isArray(p)&&safeId(p.id)&&p.id.length<=40&&named(p.name)&&isInt(p.estimate,1)&&okDate(p.first)&&(p.frequency===undefined||["weekly","biweekly","monthly"].includes(p.frequency)));
function valid(d){if(d?.version!==2||!validPaycheck(d.paycheck)||!validProfile(d.profile)||!isList(d.accounts,a=>a&&safeId(a.id)&&named(a.name)&&types.includes(a.type)&&(a.opening===null||isInt(a.opening)),100)||!unique(d.accounts))return false;
 const scheduledIds=new Set(Array.isArray(d.scheduled)?d.scheduled.map(x=>x?.id):[]);
 const ids=new Set(d.accounts.map(a=>a.id)), has=id=>ids.has(id), record=o=>o&&safeId(o.id)&&okDate(o.date);
 return (d.flex===null||has(d.flex))&&isList(d.routes,r=>oldRoute(r)&&(r.account===null||has(r.account)))&&unique(d.routes)
 &&(d.scheduled===undefined||(isList(d.scheduled,r=>oldRoute(r)&&r.account===undefined&&(r.startTime===undefined||validStartTime(r.startTime)),1500)&&unique(d.scheduled)&&!d.routes.some(r=>scheduledIds.has(r.id))))
 &&isList(d.plans,p=>record(p)&&named(p.source)&&(p.recordedOnSave===undefined||(p.recordedOnSave===true&&p.kind==="flex"&&Array.isArray(p.parts)&&p.parts.every(a=>a&&okDate(a.moved))))&&(p.direct===undefined||(p.direct===true&&p.kind==="income"&&Array.isArray(p.parts)&&p.parts.length>0&&p.parts.every(a=>a&&a.moved===p.date)&&p.parts.reduce((n,a)=>n+a.amount,0)<p.amount))&&has(p.from)&&["income","flex"].includes(p.kind)&&isInt(p.amount,1)&&isList(p.parts,a=>a&&has(a.to)&&a.to!==p.from&&isInt(a.amount,1)&&(a.moved===null||okDate(a.moved)),100)&&new Set(p.parts.map(a=>a.to)).size===p.parts.length&&p.parts.reduce((n,a)=>n+a.amount,0)<=p.amount)&&unique(d.plans)
 &&isList(d.tx,t=>record(t)&&named(t.label)&&has(t.account)&&isInt(t.amount)&&(t.to===null||has(t.to)&&t.to!==t.account&&t.amount>0)&&(t.bill===null||safeId(t.bill))&&(t.occ===undefined||safeId(t.bill)&&okDate(t.occ))&&(t.type===undefined||["adjustment","spending","bill","transfer"].includes(t.type)))&&unique(d.tx)
 &&isList(d.bills,b=>record(b)&&named(b.name)&&isInt(b.amount,1)&&(b.repeat===undefined||["once","monthly"].includes(b.repeat)))&&unique(d.bills)
 &&isList(d.legacy,oldPlan)&&unique(d.legacy)&&isList(d.preset,p=>p&&named(p.name)&&isInt(p.percent,1,100),12);}
