const billPresets=["Car payment","Car insurance","Phone","Internet","Electricity","Rent"];const types=["Checking","Savings","Cash","Investments","Other"], uuid=()=>crypto.randomUUID(), usd=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"});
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
const oldRoute=r=>r&&safeId(r.id)&&okDate(r.date)&&isInt(r.pay,0)&&typeof r.minutes==="number"&&r.minutes>0&&r.minutes<=1440;
const oldPlan=p=>p&&safeId(p.id)&&okDate(p.date)&&named(p.source)&&isInt(p.amount,1)&&isList(p.parts,a=>a&&named(a.name)&&isInt(a.amount,0)&&typeof a.done==="boolean",12);
function migrate(v){if(!v||!isList(v.routes,oldRoute)||!unique(v.routes)||!isList(v.paydays,oldPlan)||!unique(v.paydays))throw Error("Backup is not valid.");return {...base(),routes:v.routes.map(r=>({id:r.id,date:r.date,pay:r.pay,minutes:r.minutes,account:null,...(typeof r.miles==="number"?{miles:r.miles}:{}),...(isInt(r.cost,0)?{cost:r.cost}:{})})),legacy:v.paydays,preset:Array.isArray(v.split)?v.split.filter(p=>p&&named(p.name)&&isInt(p.percent,1,100)).map(p=>({name:p.name,percent:p.percent})):[]}}
const validProfile=p=>p==null||(
 typeof p==="object"&&!Array.isArray(p)&&typeof p.name==="string"&&p.name.length<=36&&
 (p.photo===null||(typeof p.photo==="string"&&p.photo.length<=70000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(p.photo)))
);
const validPaycheck=p=>p==null||(typeof p==="object"&&!Array.isArray(p)&&safeId(p.id)&&p.id.length<=40&&named(p.name)&&isInt(p.estimate,1)&&okDate(p.first)&&(p.frequency===undefined||["weekly","biweekly","monthly"].includes(p.frequency)));
function valid(d){if(d?.version!==2||!validPaycheck(d.paycheck)||!validProfile(d.profile)||!isList(d.accounts,a=>a&&safeId(a.id)&&named(a.name)&&types.includes(a.type)&&(a.opening===null||isInt(a.opening)),100)||!unique(d.accounts))return false;
 const ids=new Set(d.accounts.map(a=>a.id)), has=id=>ids.has(id), record=o=>o&&safeId(o.id)&&okDate(o.date);
 return (d.flex===null||has(d.flex))&&isList(d.routes,r=>oldRoute(r)&&(r.account===null||has(r.account)))&&unique(d.routes)
 &&isList(d.plans,p=>record(p)&&named(p.source)&&(p.recordedOnSave===undefined||(p.recordedOnSave===true&&p.kind==="flex"&&Array.isArray(p.parts)&&p.parts.every(a=>a&&okDate(a.moved))))&&(p.direct===undefined||(p.direct===true&&p.kind==="income"&&Array.isArray(p.parts)&&p.parts.length>0&&p.parts.every(a=>a&&a.moved===p.date)&&p.parts.reduce((n,a)=>n+a.amount,0)<p.amount))&&has(p.from)&&["income","flex"].includes(p.kind)&&isInt(p.amount,1)&&isList(p.parts,a=>a&&has(a.to)&&a.to!==p.from&&isInt(a.amount,1)&&(a.moved===null||okDate(a.moved)),100)&&new Set(p.parts.map(a=>a.to)).size===p.parts.length&&p.parts.reduce((n,a)=>n+a.amount,0)<=p.amount)&&unique(d.plans)
 &&isList(d.tx,t=>record(t)&&named(t.label)&&has(t.account)&&isInt(t.amount)&&(t.to===null||has(t.to)&&t.to!==t.account&&t.amount>0)&&(t.bill===null||safeId(t.bill))&&(t.occ===undefined||safeId(t.bill)&&okDate(t.occ))&&(t.type===undefined||["adjustment","spending","bill","transfer"].includes(t.type)))&&unique(d.tx)
 &&isList(d.bills,b=>record(b)&&named(b.name)&&isInt(b.amount,1)&&(b.repeat===undefined||["once","monthly"].includes(b.repeat)))&&unique(d.bills)
 &&isList(d.legacy,oldPlan)&&unique(d.legacy)&&isList(d.preset,p=>p&&named(p.name)&&isInt(p.percent,1,100),12);}

let data=base(), reportPeriod="week";
const ac=id=>data.accounts.find(a=>a.id===id), label=id=>ac(id)?.name??"Account", displayName=id=>esc(label(id));
const sum=(rows,fn)=>rows.reduce((s,x)=>s+fn(x),0), remaining=p=>sum(p.parts,x=>x.moved?0:x.amount);
const unplanned=(id,src=data)=>sum(src.routes.filter(r=>r.account===id),r=>r.pay)-sum(src.plans.filter(p=>p.kind==="flex"&&p.from===id),p=>p.amount);
function ledger(id){
 const out=[];
 for(const r of data.routes)if(r.account===id)out.push({id:r.id,kind:"route",label:"Amazon Flex",date:r.date,amount:r.pay,meta:hours(r.minutes)});
 for(const p of data.plans){
  if(p.direct){
   const amount=p.from===id?p.amount-sum(p.parts,a=>a.amount):p.parts.find(a=>a.to===id)?.amount;
   if(amount)out.push({id:p.id,kind:"plan",label:p.source,date:p.date,amount,meta:"Income"});
   continue;
  }
  if(p.from===id&&p.kind==="income")out.push({id:p.id,kind:"plan",label:p.source,date:p.date,amount:p.amount,meta:"Income"});
  for(const a of p.parts)if(a.moved&&(a.to===id||p.from===id))out.push({id:p.id,kind:"plan",label:a.to===id?label(p.from):label(a.to),date:a.moved,amount:a.to===id?a.amount:-a.amount,meta:a.to===id?"Transfer in":"Transfer out"});
 }
 for(const t of data.tx){
  if(t.account===id)out.push({id:t.id,kind:"tx",label:t.to?label(t.to):t.label,date:t.date,amount:t.to?-t.amount:t.amount,meta:t.to?"Transfer out":t.amount<0?"Spending":"Adjustment"});
  if(t.to===id)out.push({id:t.id,kind:"tx",label:label(t.account),date:t.date,amount:t.amount,meta:"Transfer in"});
 }
 return out.sort((a,b)=>b.date.localeCompare(a.date));
}
const balance=id=>(ac(id)?.opening??0)+sum(ledger(id),t=>t.amount);
const balanceText=id=>ac(id)?.opening===null&&!ledger(id).length?"—":m(balance(id));

const hours=n=>new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(n/60)+" h";
function dates(mode,step=0){const d=new Date();d.setHours(12,0,0,0);if(mode==="all")return ["0000","9999-12-31","All time"];if(mode==="month"){const a=new Date(d.getFullYear(),d.getMonth()+step,1),b=new Date(a.getFullYear(),a.getMonth()+1,0);return [date(a),date(b),a.toLocaleDateString("en-US",{month:"long",year:"numeric"})]}d.setDate(d.getDate()-(d.getDay()+6)%7+step*7);const a=date(d);d.setDate(d.getDate()+6);return [a,date(d),display(a)+" to "+display(date(d))]}
function inRange(a,b){return data.routes.filter(r=>r.date>=a&&r.date<=b).slice().reverse().sort((a,b)=>b.date.localeCompare(a.date))}

const billPaid=(b,occ=b.date)=>data.tx.some(t=>t.bill===b.id&&(t.occ??b.date)===occ);
function occurrenceAt(b,i){
 const [y,m0,day]=b.date.split("-").map(Number),index=y*12+m0-1+i,year=Math.floor(index/12),month=index%12+1;
 if(i<0||year>9999)return null;
 const leap=year%4===0&&(year%100!==0||year%400===0),last=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][month-1];
 return String(year).padStart(4,"0")+"-"+String(month).padStart(2,"0")+"-"+String(Math.min(day,last)).padStart(2,"0");
}
const paymentsFor=b=>new Set(data.tx.filter(t=>t.bill===b.id).map(t=>t.occ??b.date));
function billDue(b){
 if(b.repeat!=="monthly")return b.date;
 const paid=paymentsFor(b);
 for(let i=0;i<=paid.size;i++){const due=occurrenceAt(b,i);if(!due||!paid.has(due))return due}
 return null;
}
function monthsFrom(a,b){return (Number(b.slice(0,4))-Number(a.slice(0,4)))*12+Number(b.slice(5,7))-Number(a.slice(5,7))}
function owedThrough(b,end){
 if(!end||b.date>end)return 0;
 if(b.repeat!=="monthly")return billPaid(b)?0:1;
 const last=monthsFrom(b.date,end);let count=last+1;
 if(occurrenceAt(b,last)>end)count--;
 for(const paid of paymentsFor(b))if(paid>=b.date&&paid<=end&&occurrenceAt(b,monthsFrom(b.date,paid))===paid)count--;
 return Math.max(0,count);
}
function billsOpen(){return data.bills.map(b=>({bill:b,due:billDue(b)})).filter(x=>x.due&&!billPaid(x.bill,x.due)).sort((a,b)=>a.due.localeCompare(b.due))}

function homeBreakdownData(){
 const [a,b]=dates("month"), current=cashFlow(a,b,today());
 const due=data.bills.flatMap(bill=>{
  const d=bill.repeat==="monthly"?occurrenceAt(bill,monthsFrom(bill.date,b)):bill.date;
  return d&&d>=a&&d<=b&&!billPaid(bill,d)?[{label:bill.name,date:d,amount:bill.amount,detail:"Scheduled"}]:[];
 }).sort((l,r)=>l.date.localeCompare(r.date));
 return {flex:current.flex,other:current.other,paid:current.bill,due};
}

function cashFlow(start,end,finish=end){
 const inPeriod=x=>x.date>=start&&x.date<=finish;
 // Imported history contributes to earnings, not to any account’s balance.
 const flex=data.routes.filter(inPeriod).map(r=>({date:r.date,label:"Amazon Flex",amount:r.pay,detail:r.account?label(r.account):"No balance change"}));
 const other=[];
 for(const p of data.plans)if(p.kind==="income"&&inPeriod(p)){
  const row={date:p.date,label:p.source,amount:p.amount,detail:p.direct?"Split across accounts":label(p.from)};
  (isFlexSource(p.source)?flex:other).push(row);
 }
 const expenses=data.tx.filter(t=>inPeriod(t)&&!t.to&&t.amount<0&&(t.type?t.type!=="adjustment":t.bill||t.label!=="Balance correction"));
 const txRows=items=>items.map(t=>({date:t.date,label:t.label,amount:-t.amount,detail:label(t.account)}));
 const bill=txRows(expenses.filter(t=>t.bill||t.type==="bill")), spending=txRows(expenses.filter(t=>!t.bill&&t.type!=="bill"));
 const incoming=[...flex,...other], outgoing=[...bill,...spending];
 return {start,end,finish,flex,other,bill,spending,incoming,outgoing,net:sum(incoming,x=>x.amount)-sum(outgoing,x=>x.amount)};
}
function monthFigures(step){const [a,b,name]=dates("month",step);return {...cashFlow(a,b,step===0?today():b),name}}
function forecast(fig){
 const previous=new Date(fig.start+"T12:00:00");previous.setDate(previous.getDate()-1);
 const prior=date(previous), due=data.bills.map(b=>({b,next:billDue(b),count:owedThrough(b,fig.end),late:owedThrough(b,prior)})).filter(x=>x.count>0).sort((a,b)=>(a.next??"9999").localeCompare(b.next??"9999"));
 const reserve=sum(due,x=>x.count*x.b.amount);
 const cashAccounts=data.accounts.filter(a=>a.type==="Checking"||a.type==="Cash"), total=cashAccounts.length&&cashAccounts.every(a=>a.opening!==null)?sum(cashAccounts,a=>balance(a.id)):null;
 return {due,reserve,total,left:total===null?null:total-reserve};
}

const shortDate=s=>new Date(s+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric"});
function shiftDate(s,n){const d=new Date(s+"T12:00:00");d.setDate(d.getDate()+n);return date(d)}
function reportBounds(step){
 const d=new Date(),y=d.getFullYear(),mo=d.getMonth();
 let a,b,name;
 if(reportPeriod==="week"){[a,b]=dates("week",step);name=shortDate(a)}
 else if(reportPeriod==="month"){[a,b]=dates("month",step);name=new Date(a+"T12:00:00").toLocaleDateString("en-US",{month:"short"})}
 else if(reportPeriod==="quarter"){const start=new Date(y,Math.floor(mo/3)*3+step*3,1);a=date(start);b=date(new Date(start.getFullYear(),start.getMonth()+3,0));name="Q"+(Math.floor(start.getMonth()/3)+1)+" ’"+String(start.getFullYear()).slice(-2)}
 else{a=date(new Date(y+step,0,1));b=date(new Date(y+step,11,31));name=String(y+step)}
 return {a,b,name,finish:step===0?today():b};
}
const reportRange=x=>shortDate(x.a)+" – "+display(x.b);
function reportData(step){const d=reportBounds(step);return {...d,...cashFlow(d.a,d.b,d.finish)}}

const isFlexSource=source=>/^(amazon\s+)?flex$/i.test(source.trim());

const paycheckId=(p,d)=>"payday-"+p.id+"-"+d;
const paycheckFrequencies={weekly:"Weekly",biweekly:"Biweekly",monthly:"Monthly"};
function paycheckOccurrence(p,index){
 if(index<0)return null;
 return p.frequency==="monthly"?occurrenceAt({date:p.first},index):shiftDate(p.first,index*(p.frequency==="weekly"?7:14));
}
function paycheckIndex(p,asOf){
 if(asOf<p.first)return -1;
 if(p.frequency==="monthly"){
  const months=monthsFrom(p.first,asOf);
  return paycheckOccurrence(p,months)>asOf?months-1:months;
 }
 return Math.floor((Date.parse(asOf)-Date.parse(p.first))/86400000/(p.frequency==="weekly"?7:14));
}
function nextPaycheck(p,due){return paycheckOccurrence(p,paycheckIndex(p,due)+1)}
function paycheckDue(p,asOf=today()){
 if(!p)return null;
 const due=paycheckOccurrence(p,paycheckIndex(p,asOf));
 return !due||data.plans.some(x=>x.id===paycheckId(p,due))?null:due;
}

function paycheckBillOptions(p,due){
 const cutoff=shiftDate(nextPaycheck(p,due),-1);
 return data.bills.flatMap(b=>{
  const count=owedThrough(b,cutoff),first=count?billDue(b):null;
  return first?[{id:b.id,name:b.name,first,count,amount:b.amount*count}]:[];
 }).sort((a,b)=>a.first.localeCompare(b.first));
}

"use strict";

/**
 * Preview an additive backup import. Current records always win; this function
 * does not write storage or change either input.
 */
function mergeEarnmapBackup(current, incoming) {
 if (!valid(current)||!valid(incoming)) throw Error("This isn’t a valid Earnmap backup.");
 const added={accounts:0,routes:0,plans:0,tx:0,bills:0,legacy:0};
 let skipped=0;
 const identity=new Map(), billIdentity=new Map();
 const partsKey=parts=>parts.map(p=>[p.to,p.amount]).sort((a,b)=>a[0].localeCompare(b[0]));
 const labelKey=s=>s.normalize("NFKC").trim().toLowerCase();
 const accountKey=a=>JSON.stringify([labelKey(a.name),a.type]);
 const billKey=b=>JSON.stringify([labelKey(b.name),b.repeat??"once",b.date,b.amount]);
 const billSchedule=b=>JSON.stringify([labelKey(b.name),b.repeat??"once",b.repeat==="monthly"?"":b.date]);
 const byId=items=>new Map(items.map(item=>[item.id,item]));
 const groupBy=(items,fn)=>{
  const result=new Map();
  for(const item of items){const k=fn(item);if(!result.has(k))result.set(k,[]);result.get(k).push(item);}
  return result;
 };
 const oldAccounts=byId(current.accounts), names=groupBy(current.accounts,accountKey);
 const accounts=[...current.accounts], claimedAccounts=new Set();
 for(const item of incoming.accounts){
  const exact=oldAccounts.get(item.id), matching=names.get(accountKey(item))??[];
  if(matching.length>1&&!matching.some(a=>a.id===item.id))throw Error("More than one account matches "+item.name+". Rename one before importing.");
  const match=matching.length===1?matching[0]:matching.find(a=>a.id===item.id);
  if(exact&&(exact.type!==item.type||(match&&match.id!==exact.id)))throw Error("The backup has a conflicting account for "+item.name+". Rename or check the account before importing.");
  const target=exact??match;
  if(target&&claimedAccounts.has(target.id))throw Error("Two accounts in this backup match "+target.name+". Check the account names before importing.");
  if(target){identity.set(item.id,target.id);claimedAccounts.add(target.id);skipped++;continue}
  identity.set(item.id,item.id);accounts.push(item);added.accounts++;
 }
 // Distinct accounts with the same name and type in one imported file are not
 // safely distinguishable on a second import.
 for(const group of groupBy(incoming.accounts,accountKey).values())
  if(group.length>1&&!group.every(a=>oldAccounts.has(a.id)))throw Error("The backup contains accounts with the same name and type. Check the account names before importing.");

 const oldBills=byId(current.bills), billMatches=groupBy(current.bills,billKey), schedules=groupBy(current.bills,billSchedule);
 const bills=[...current.bills], claimedBills=new Set();
 for(const item of incoming.bills){
  const exact=oldBills.get(item.id), candidates=billMatches.get(billKey(item))??[];
  if(!exact&&candidates.length>1)throw Error("More than one bill matches "+item.name+". Check the bills before importing.");
  const match=candidates.length===1?candidates[0]:null;
  if(exact&&match&&exact.id!==match.id)throw Error("The backup has a conflicting bill for "+item.name+". Check the bills before importing.");
  const target=exact??match;
  if(target&&claimedBills.has(target.id))throw Error("Two bills in the backup match "+target.name+". Check the bills before importing.");
  if(target){billIdentity.set(item.id,target.id);claimedBills.add(target.id);skipped++;continue}
  if(schedules.has(billSchedule(item)))throw Error("The backup’s schedule for "+item.name+" differs from an existing bill. Check the bill before importing.");
  billIdentity.set(item.id,item.id);bills.push(item);added.bills++;
 }

 // Match exact IDs first, reserving their record fingerprint so different IDs
 // can consume only the remaining copies. Preserve genuine repeated entries.
 function mergeRows(key, mapped, fingerprint, allow=()=>true){
  const old=current[key], ids=byId(old), counts=new Map(), rows=[...old];
  for(const r of old){const k=fingerprint(r);counts.set(k,(counts.get(k)??0)+1);}
  function match(k){const n=counts.get(k)??0;if(n>0){counts.set(k,n-1);return true}return false}
  for(const r of mapped)if(ids.has(r.id)){match(fingerprint(ids.get(r.id)));skipped++;}
  for(const r of mapped){
   if(ids.has(r.id))continue;
   if(match(fingerprint(r))||!allow(r)){skipped++;continue}
   rows.push(r);added[key]++;
  }
  return rows;
 }
 const routeKey=r=>JSON.stringify([r.date,r.pay,Math.round(r.minutes*100)/100]);
 const routes=mergeRows("routes",incoming.routes.map(r=>({...r,account:r.account===null?null:identity.get(r.account)})),routeKey);
 const flexAvailable=new Map();
 for(const r of routes)if(r.account)flexAvailable.set(r.account,(flexAvailable.get(r.account)??0)+r.pay);
 for(const p of current.plans)if(p.kind==="flex")flexAvailable.set(p.from,(flexAvailable.get(p.from)??0)-p.amount);
 const planKey=p=>JSON.stringify([p.kind,labelKey(p.source),p.date,p.amount,p.from,!!p.direct,partsKey(p.parts)]);
 const plans=mergeRows("plans",incoming.plans.map(p=>({...p,from:identity.get(p.from),parts:p.parts.map(x=>({...x,to:identity.get(x.to)}))})),planKey,p=>{
  if(p.kind!=="flex")return true;
  const available=flexAvailable.get(p.from)??0;
  if(p.amount>available)return false;
  flexAvailable.set(p.from,available-p.amount);
  return true;
 });

 const incomingBills=byId(incoming.bills), outputBills=byId(bills);
 // Imported payment records may use an implicit occurrence date from an old
 // backup. Keep that date when merging into a bill whose schedule was edited.
 function mapTx(t){
  const tx={...t,account:identity.get(t.account),to:t.to===null?null:identity.get(t.to)};
  if(!t.bill)return tx;
  const bill=incomingBills.get(t.bill), b=outputBills.get(billIdentity.get(t.bill));
  if(bill&&b)return {...tx,bill:b.id,occ:t.occ??bill.date};
  // A deleted bill's ledger record is still valid; don't relink it to some
  // unrelated current bill just because the identifiers happen to match.
  if(outputBills.has(t.bill))return null;
  return tx;
 }
 const mappedTx=incoming.tx.map(mapTx);
 skipped+=mappedTx.filter(x=>x===null).length;
 const occKey=t=>{
  if(!t.bill)return null;
  const b=outputBills.get(t.bill);
  if(!b)return null;
  return JSON.stringify([t.bill,b.repeat==="monthly"?(t.occ??b.date):"one-time"]);
 };
 const paid=new Set(current.tx.map(occKey).filter(Boolean));
 const txKey=t=>{
  const type=t.type??(t.bill?"bill":t.to?"transfer":t.label==="Balance correction"?"adjustment":"spending");
  return JSON.stringify([t.date,t.account,t.to,labelKey(t.label),t.amount,t.bill,occKey(t)??t.occ??null,type]);
 };
 const tx=mergeRows("tx",mappedTx.filter(Boolean),txKey,t=>{
  const k=occKey(t);
  if(!k)return true;
  if(paid.has(k))return false;
  paid.add(k);return true;
 });
 const legacy=mergeRows("legacy",incoming.legacy,p=>JSON.stringify([p.date,labelKey(p.source),p.amount,p.parts.map(v=>[labelKey(v.name),v.amount]).sort()]));
 const state={...current,accounts,routes,plans,tx,bills,legacy,flex:current.flex??(incoming.flex===null?null:identity.get(incoming.flex))};
 if(!state.profile&&incoming.profile) state.profile=incoming.profile;
 if(state.paycheck===undefined&&incoming.paycheck) state.paycheck=incoming.paycheck;
 if(!state.preset.length&&incoming.preset.length) state.preset=incoming.preset;
 if(!valid(state)) throw Error("This import would exceed Earnmap’s limits or create conflicting records.");
 return {state,added,skipped};
}
