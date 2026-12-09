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
  const old=current[key]??[], ids=byId(old), counts=new Map(), rows=[...old];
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
 if(current.scheduled!==undefined||incoming.scheduled!==undefined){
  const completed=new Set([...routes,...incoming.routes].map(r=>r.id));
  added.scheduled=0;
  state.scheduled=mergeRows("scheduled",(incoming.scheduled??[]).filter(r=>!completed.has(r.id)),r=>JSON.stringify([routeKey(r),r.startTime??""])).filter(r=>!completed.has(r.id));
 }
 if(!state.profile&&incoming.profile) state.profile=incoming.profile;
 if(state.paycheck===undefined&&incoming.paycheck) state.paycheck=incoming.paycheck;
 if(!state.preset.length&&incoming.preset.length) state.preset=incoming.preset;
 if(!valid(state)) throw Error("This import would exceed Earnmap’s limits or create conflicting records.");
 return {state,added,skipped};
}
