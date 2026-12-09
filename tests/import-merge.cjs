"use strict";
const a=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
const merge=fs.readFileSync(path.join(root,"import-merge.js"),"utf8");
const stateRules=app.slice(app.indexOf("const billPresets="),app.indexOf("let accountReturn="));
const {base,valid,mergeEarnmapBackup}=new Function(stateRules+"\n"+merge+"\nreturn {base,valid,mergeEarnmapBackup};")();
const date="2026-12-07";
const route=(id,pay,minutes,account=null)=>({id,date,pay,minutes,account});
const account=(id,name,opening,type="Checking")=>({id,name,type,opening});
const bill=(id,name,amount,repeat="monthly")=>({id,name,date,amount,repeat});
const payment=(id,account,bill,amount,t=date,occ=date)=>({id,date:t,account,bill,to:null,amount:-amount,label:"Water",type:"bill",occ});
const spend=(id,account,amount)=>({id,date,account,bill:null,to:null,amount:-amount,label:"Cafe",type:"spending"});
const flexPlan=(id,from,to,amount)=>({id,date,from,source:"Amazon Flex",kind:"flex",amount,parts:[{to,amount,moved:date}],recordedOnSave:true});
const file=(fields)=>({...base(),...fields});

const current=file({
 accounts:[account("real","Checking",50000),account("save","Savings",7000,"Savings")],flex:"real",profile:{name:"Current profile",photo:null},
 routes:[route("logged",5000,120,"real"),route("same",4200,60,"real")],
 bills:[bill("water","Water",2500)],tx:[payment("water-paid","real","water",2500),spend("matched-spend","real",800)]
});
const incoming=file({
 accounts:[account("backup-checking","checking",99999),account("save","Rainy Day",1,"Savings"),account("cash","Cash",1500,"Cash")],flex:"backup-checking",profile:{name:"Backup profile",photo:null},
 routes:[route("summary",5000,120),route("repeat",5000,120),route("same",6000,100,"backup-checking"),route("new-route",7000,75,"backup-checking")],
 bills:[bill("old-water","Water",2500),bill("new-bill","Power",3200)],
 tx:[payment("water-dup","backup-checking","old-water",2600,date),spend("dup-spend","backup-checking",800),spend("second-identical","backup-checking",800),{...payment("power-paid","backup-checking","new-bill",3200),label:"Power"}],
 plans:[flexPlan("split","backup-checking","save",5000),flexPlan("unsupported","save","backup-checking",8000)]
});
a.ok(valid(current));a.ok(valid(incoming));
const before=structuredClone(current), beforeIncoming=structuredClone(incoming);
const preview=mergeEarnmapBackup(current,incoming);
a.ok(valid(preview.state));
a.deepEqual(preview.added,{accounts:1,routes:2,plans:1,tx:2,bills:1,legacy:0});
a.equal(preview.skipped,8);
a.deepEqual(current,before);a.deepEqual(incoming,beforeIncoming);
a.deepEqual(preview.state.routes.map(r=>[r.id,r.pay,r.account]),[["logged",5000,"real"],["same",4200,"real"],["repeat",5000,null],["new-route",7000,"real"]]);
a.equal(preview.state.accounts[0].opening,50000);
a.equal(preview.state.accounts[1].name,"Savings");
a.equal(preview.state.profile.name,"Current profile");
a.equal(preview.state.flex,"real");
a.equal(preview.state.plans[0].from,"real");
a.equal(preview.state.tx.find(r=>r.id==="power-paid").bill,"new-bill");
a.equal(preview.state.tx.filter(r=>r.bill==="water").length,1);
const repeat=mergeEarnmapBackup(preview.state,incoming);
a.deepEqual(repeat.state,preview.state);
a.equal(Object.values(repeat.added).reduce((n,v)=>n+v),0);

const routesOnly=file({routes:[route("another",5000,120),route("another-copy",5000,120),route("history-unique",900,30)]});
const mergedHistory=mergeEarnmapBackup(current,routesOnly);
a.deepEqual(mergedHistory.added,{accounts:0,routes:2,plans:0,tx:0,bills:0,legacy:0});
a.deepEqual(mergedHistory.state.routes.slice(2).map(r=>r.account),[null,null]);
a.equal(mergeEarnmapBackup(mergedHistory.state,routesOnly).added.routes,0);

const renamedBill={...bill("matched","Water",2500),date:"2026-11-15"};
const earlier={...bill("matched","Water",2500),date:"2026-10-15"};
const changed=mergeEarnmapBackup(file({accounts:[account("checking","Checking",5000)],bills:[renamedBill]}),
 file({accounts:[account("checking","Checking",5000)],bills:[earlier],tx:[{...payment("implicit","checking","matched",2500),occ:undefined}]}));
a.equal(changed.state.tx[0].occ,earlier.date);
a.equal(changed.state.bills[0].date,renamedBill.date);
a.throws(()=>mergeEarnmapBackup(current,file({accounts:[account("real","Savings",4,"Savings")]})),/conflicting account/);
a.throws(()=>mergeEarnmapBackup(current,file({bills:[{...bill("new-water","Water",2700),date:"2026-11-02"}]})),/schedule/);
a.throws(()=>mergeEarnmapBackup(current,{}),/valid Earnmap backup/);

console.log("PASS: additive state validation, history-only route multiset, import idempotency, duplicate bills/payments, ID conflicts, account remapping, non-destructive opening balances, prior schedule payment dates.");

const scheduledBlock={id:"pending",date,pay:9200,minutes:240};
const scheduledFile=file({scheduled:[scheduledBlock]});
const importedSchedule=mergeEarnmapBackup(file({}),scheduledFile);
a.equal(importedSchedule.added.scheduled,1);
a.deepEqual(importedSchedule.state.scheduled,[scheduledBlock]);
a.equal(mergeEarnmapBackup(importedSchedule.state,scheduledFile).added.scheduled,0);
const alreadyCompleted=file({routes:[route("pending",9000,240)]});
a.deepEqual(mergeEarnmapBackup(alreadyCompleted,scheduledFile).state.scheduled,[]);
a.deepEqual(mergeEarnmapBackup(scheduledFile,alreadyCompleted).state.scheduled,[]);
a.equal(valid(file({scheduled:[scheduledBlock],routes:alreadyCompleted.routes})),false);
