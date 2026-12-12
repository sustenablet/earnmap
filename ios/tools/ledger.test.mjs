import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const c=vm.createContext({});
for(const f of ['SharedCore','Ledger'])vm.runInContext(fs.readFileSync('ios/EarnMap/'+f+'.js','utf8'),c);
const today=vm.runInContext('today()',c);
let seq=0;
function edit(s,kind,input){return c.change(s,{kind,date:today,newID:'record'+(++seq),...input})}
function fixture(){let s=c.blankLedger();for(const name of ['Checking','Savings'])s=edit(s,'account',{name,type:name,amount:10000});return s}
test('signed ledger, split deposits, account totals and transfer neutrality',()=>{
 let s=fixture(),[a,b]=s.accounts.map(x=>x.id);
 s=edit(s,'route',{account:a,amount:2850,minutes:90});
 s=edit(s,'income',{name:'Pay',amount:10000,account:a,parts:{[b]:2500}});
 s=edit(s,'transfer',{account:a,to:b,amount:400});
 s=edit(s,'expense',{account:b,amount:300,name:'Lunch'});
 const m=c.readModel(s,'week',0);
 assert.equal(m.accounts[0].balance,19950);assert.equal(m.accounts[1].balance,12600);assert.equal(m.month.net,12550);
 assert.equal(c.mergeEarnmapBackup(s,s).added.tx,0);
});
test('concurrent route and bill survive, repeated import does not duplicate',()=>{
 const s=fixture(),a=s.accounts[0].id;
 const phone=edit(s,'bill',{name:'Gym',amount:900,date:'2024-01-31',frequency:'monthly'});
 const web=edit(s,'route',{account:a,minutes:90,amount:2500});
 const joined=c.reconcile(s,phone,web);
 assert.equal(joined.bills.length,1);assert.equal(joined.routes.length,1);
 const payment=edit(joined,'payment',{id:joined.bills[0].id,account:a,amount:900,occ:'2024-01-31'});
 assert.equal(c.readModel(payment,'week',0).bills[0].due,'2024-02-29');
 assert.throws(()=>edit(payment,'payment',{id:joined.bills[0].id,account:a,amount:900,occ:'2024-01-31'}));
 assert.equal(c.mergeEarnmapBackup(payment,joined).state.bills.length,1);
 assert.throws(()=>c.reconcile(joined,payment,edit(joined,'payment',{id:joined.bills[0].id,account:a,amount:900,occ:'2024-01-31'})));
});
test('manual paycheck frequency and duplicate confirmation',()=>{
 let s=edit(fixture(),'paycheck',{name:'Job',amount:15000,frequency:'biweekly'});
 const f={occ:today,account:s.accounts[0].id,amount:15000};
 s=edit(s,'receive',f);assert.throws(()=>edit(s,'receive',f));assert.equal(c.readModel(s,'month',0).month.net,15000);
});
