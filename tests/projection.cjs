const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const fixture={routes:[{date:'2026-12-09',pay:9200,account:'checking'}],plans:[{id:'manual',date:'2026-12-09',amount:3400,kind:'income',source:'Other',from:'checking'},{id:'split',date:'2026-12-09',amount:9200,kind:'flex',source:'Flex',from:'checking'}],
tx:[{date:'2026-12-09',amount:-3000,account:'checking',to:null,bill:'phone',occ:'2026-12-12',type:'bill'},{date:'2026-12-09',amount:-900,account:'checking',to:null,type:'spending'},{date:'2026-12-09',amount:50000,account:'checking',to:'savings',type:'transfer'}],
bills:[{id:'phone',name:'Phone',amount:3000,date:'2026-12-12'},{id:'internet',name:'Internet',amount:6000,date:'2026-12-13'},{id:'rent',name:'Rent',amount:45000,date:'2026-12-31',repeat:'monthly'}],
paycheck:{id:'employer',name:'Cortag',first:'2026-12-11',estimate:125000,frequency:'biweekly'}};
const code=['function occurrenceAt','function cashFlow','function shiftDate','function analyticsProjection','const paycheckId'].map((start,i)=>app.slice(app.indexOf(start),app.indexOf(['function billRows','function monthFigures','function reportBounds','function projectionCard','function nextPaycheck'][i],app.indexOf(start)))).join('\n');
const c=vm.createContext({data:fixture,sum:(items,fn)=>items.reduce((n,x)=>n+fn(x),0),label:String,isFlexSource:s=>s==='Flex',date:d=>d.toISOString().slice(0,10)});
const run=(a,b,asOf)=>JSON.parse(vm.runInContext('JSON.stringify(analyticsProjection('+JSON.stringify({a,b})+','+JSON.stringify(asOf)+'))',c));
vm.runInContext(code,c);
const initial=JSON.stringify(fixture);
let z=run('2026-12-07','2026-12-13','2026-12-09');
assert.deepEqual([z.received,z.anticipated,z.paid,z.outstanding,z.income,z.afterBills],[12600,125000,3000,6000,137600,128600]);
assert.equal(JSON.stringify(fixture),initial);
fixture.plans.push({id:'payday-employer-2026-12-11',date:'2026-12-11',amount:120000,kind:'income',source:'Cortag',from:'checking'});
z=run('2026-12-07','2026-12-13','2026-12-11');
assert.deepEqual([z.received,z.anticipated,z.income],[132600,0,132600]);
z=run('2027-02-01','2027-02-28','2026-12-11');
assert.equal(z.received,0);assert.deepEqual(z.due.map(x=>x.date),['2027-02-28']);assert.equal(z.expected.length,2);
fixture.paycheck=null;
z=run('2026-12-14','2026-12-20','2026-12-11');
assert.deepEqual([z.income,z.outstanding,z.afterBills],[0,0,0]);
console.log('PASS: midweek projection, confirmation de-duplication, transfer exclusion, February recurrence, no ledger writes');
