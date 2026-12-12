"use strict";
function requireValue(condition, message) { if (!condition) throw Error(message); }
function replaceRow(list,row) {
 return list.some(x=>x.id===row.id)?list.map(x=>x.id===row.id?row:x):[...list,row];
}
function change(s, f) {
 data=s;
 const name=(f.name||"").trim(), amount=f.amount, day=f.date, id=f.id, account=f.account;
 const b=s.bills.find(x=>x.id===id), r=s.routes.find(x=>x.id===id);
 let next={...s};
 const must=(condition,message)=>requireValue(condition,message);
 const needAmount=()=>must(isInt(amount,1),"Enter a positive amount.");
 const needName=()=>must(named(name),"Enter a name (up to 70 characters).");
 const needAccount=()=>must(ac(account),"Choose an account.");
 const tx=(label,type,value,to=null,bill=null,extra={})=>({...extra,id:f.newID,date:day,account,label,type,amount:value,to,bill});
 switch(f.kind){
 case "profile": must(name.length<=36,"Use 36 characters or fewer."); next.profile={...s.profile,name,photo:f.photo??s.profile?.photo??null};break;
 case "account":
   needName();must(!s.accounts.some(a=>a.id!==id&&a.name.toLowerCase()===name.toLowerCase()),"Choose a unique account name.");
   next.accounts=replaceRow(s.accounts,id?{...ac(id),name}:{id:f.newID,name,type:f.type,opening:amount});break;
 case "balance":{
   needAccount();const delta=amount-balance(account);
   if(ac(account).opening===null)next.accounts=replaceRow(s.accounts,{...ac(account),opening:delta});
   else if(delta)next.tx=[...s.tx,tx("Balance correction","adjustment",delta)];break;}
 case "flex":needAccount(); next.flex=account;break;
 case "route":{
   const dest=r?r.account:account;if(!r)needAccount();
   next.routes=replaceRow(s.routes,{...r,id:r?.id??f.newID,date:day,pay:amount,minutes:f.minutes,account:dest});
   if(!r&&!s.flex)next.flex=dest;
   must(!dest||unplanned(dest,next)>=0,"Adjust the Flex distribution first.");break;}
 case "deleteRoute":
   next.routes=s.routes.filter(x=>x.id!==id);must(!r?.account||unplanned(r.account,next)>=0,"Adjust the Flex distribution first.");break;
 case "bill":
   needName();needAmount();next.bills=replaceRow(s.bills,{...b,id:id||f.newID,name,amount,date:day,repeat:f.frequency});
   if(b)next.tx=s.tx.map(t=>t.bill===id&&!t.occ?{...t,occ:b.date}:t);break;
 case "deleteBill":next.bills=s.bills.filter(x=>x.id!==id);break;
 case "payment":{
   needAccount();needAmount();const due=b&&billDue(b);
   must(due&&due===f.occ&&!billPaid(b,due),"This payment is no longer due.");
   next.tx=[...s.tx,tx(b.name,"bill",-amount,null,id,{occ:due})];break;}
 case "expense":needName();needAmount();needAccount();next.tx=[...s.tx,tx(name,"spending",-amount)];break;
 case "transfer":needAmount();needAccount();must(ac(f.to)&&account!==f.to,"Choose two different accounts.");next.tx=[...s.tx,tx("Transfer","transfer",amount,f.to)];break;
 case "paycheck":needName();needAmount();next.paycheck={id:s.paycheck?.id??f.newID,name,estimate:amount,first:day,frequency:f.frequency};break;
 case "income":case "receive":case "distribute":{
   needAccount();needAmount();const pay=s.paycheck, receive=f.kind==="receive", flex=f.kind==="distribute";
   if(receive)must(pay&&paycheckDue(pay)===f.occ,"This paycheck is no longer pending.");
   if(flex)must(amount<=unplanned(account),"Amount exceeds undistributed Flex pay.");
   if(!receive&&!flex)needName();
   const parts=Object.entries(f.parts??{}).filter(([to,n])=>to!==account&&n>0).map(([to,n])=>({to,amount:n,moved:day}));
   const assigned=sum(parts,x=>x.amount);
   must(flex?assigned===amount:assigned<amount,"Check the amounts assigned to each account.");
   next.plans=[...s.plans,{id:receive?paycheckId(pay,f.occ):f.newID,source:receive?pay.name:flex?"Amazon Flex":name,kind:flex?"flex":"income",from:account,amount,date:day,parts,...(flex?{recordedOnSave:true}:parts.length?{direct:true}:{})}];break;}
 case "move":{
   const p=s.plans.find(x=>x.id===id);must(p&&!p.direct&&!p.recordedOnSave,"This distribution is already recorded.");
   next.plans=replaceRow(s.plans,{...p,parts:p.parts.map(a=>a.to===f.to?{...a,moved:a.moved?null:day}:a)});break;}
 case "removePlan":next.plans=s.plans.filter(p=>p.id!==id);break;
 case "removeTx": next.tx=s.tx.filter(t=>t.id!==id);break;
 case "import":next=mergeEarnmapBackup(s,f.backup).state;break;
 default:throw Error("Unknown edit.");
 }
 must(valid(next),"Check the date, amounts and required fields.");
 return next;
}
function readModel(s,period,offset){
 data=s;reportPeriod=period;
 const now=today(),month=monthFigures(0),cash=forecast(month),p=s.paycheck,due=paycheckDue(p);
 const days=Array.from({length:7},(_,i)=>{const day=shiftDate(now,i-6),z=cashFlow(day,day);return {id:day,income:sum(z.incoming,x=>x.amount),bills:sum(z.bill,x=>x.amount)}});
 const report=reportData(offset);
 const history=Array.from({length:6},(_,i)=>{const step=offset+i-5,z=reportData(step);return {id:String(step),name:z.name,up:sum(z.incoming,x=>x.amount),down:sum(z.outgoing,x=>x.amount)}});
 const unpaid=s.bills.map(b=>({label:b.name,date:billDue(b)??b.date,amount:b.amount*(owedThrough(b,report.b)-owedThrough(b,shiftDate(report.a,-1)))})).filter(x=>x.amount>0);
 return {month,cash,days,report,history,unpaid,breakdown:homeBreakdownData(),
 accounts:s.accounts.map(a=>({...a,balance:balance(a.id),display:balanceText(a.id),available:unplanned(a.id),activity:ledger(a.id)})),
 bills:s.bills.map(b=>({...b,due:billDue(b),paid:billPaid(b,billDue(b))})).sort((a,b)=>(a.due??"9999").localeCompare(b.due??"9999")),
 due:due??"",next:p?(due??nextPaycheck(p,now)):"",coverage:due?paycheckBillOptions(p,due):[]};
}
// Three-way merge by stable record ID. A conflicting edit to the same record
// stays on-device. Distinct new records keep both IDs, even for identical amounts.
function reconcile(base,local,remote){
 const same=(a,b)=>JSON.stringify(a,(_,v)=>v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([x],[y])=>x.localeCompare(y))):v)===JSON.stringify(b,(_,v)=>v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([x],[y])=>x.localeCompare(y))):v);
 function pick(b,l,r){if(same(b,l))return r;if(same(b,r)||same(l,r))return l;throw Error("Both devices changed the same entry. Export your edits before loading the cloud copy.");}
 const out={};
 for(const key of new Set([...Object.keys(base),...Object.keys(local),...Object.keys(remote)])){
  if(["accounts","routes","bills","plans","tx","legacy"].includes(key)){
   const maps=[base,local,remote].map(s=>new Map(s[key].map(x=>[x.id,x])));
   out[key]=[...new Set([...maps[2].keys(),...maps[1].keys()])].map(id=>pick(...maps.map(m=>m.get(id)))).filter(Boolean);
  }else{const value=pick(base[key],local[key],remote[key]);if(value!==undefined)out[key]=value;}
 }
 requireValue(valid(out),"The combined edits need review.");
 data=out;
 for(const b of out.bills){const paid=out.tx.filter(t=>t.bill===b.id).map(t=>t.occ??b.date);requireValue(new Set(paid).size===paid.length,"Both devices recorded the same bill payment.");}
 for(const a of out.accounts)requireValue(unplanned(a.id)>=0,"Both devices distributed the same Flex earnings.");
 return out;
}
function blankLedger(){return base()}
