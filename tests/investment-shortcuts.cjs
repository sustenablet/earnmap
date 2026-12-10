const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const start=app.indexOf("function balanceViews(){"),end=app.indexOf("function updateSlide(",start);
assert(start>0&&end>start);
const data={accounts:[{id:"checking",name:"Checking",type:"Checking"},{id:"schwab",name:"Brokerage",type:"Investments"}],flex:"checking"};
const output=vm.runInNewContext(app.slice(start,end)+";balanceCard()",{
 data,currentBalance:"schwab",ledger:()=>[],balance:()=>0,m:()=>"$0.00",sum:(rows,f)=>rows.reduce((n,r)=>n+f(r),0),esc:String,
 qbutton:(title,act)=>`<button data-act="${act}">${title}</button>`
});
const checking=output.slice(output.indexOf('aria-label="Checking,'),output.indexOf('aria-label="Brokerage,'));
const investments=output.slice(output.indexOf('aria-label="Brokerage,'),output.indexOf('class="balance-dots"'));
assert.match(checking,/>Log Block</);
assert.match(investments,/quickbar is-investments/);
assert.doesNotMatch(investments,/>Log Block</);
assert.deepEqual([...investments.matchAll(/data-act="([^"]+)"/g)].map(m=>m[1]),["income","transfer","spend"]);
assert.match(app,/button\("\+ Log a block","route"/);
console.log("PASS: investment cards keep three shortcuts; block logging remains on checking and Routes");
