const {chromium,devices}=require("playwright");
const C=require("/tmp/routebook-render/node_modules/@sparticuz/chromium/build/index.js").default;
const a=require("node:assert/strict");
(async()=>{
const browser=await chromium.launch({executablePath:await C.executablePath(),args:[...C.args.filter(x=>x!=="--disable-web-security"),"--no-sandbox"]});
const ctx=await browser.newContext({...devices["iPhone 13"],defaultBrowserType:"chromium"});
const p=await ctx.newPage();p.setDefaultTimeout(6000);
const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.clock.setFixedTime(new Date("2026-12-08T17:00:00Z"));
await p.addInitScript(()=>{
 if(localStorage.getItem("routebook.v2"))return;
 const routes=[["old1","2026-11-30",2000,60],["old2","2026-12-01",3000,120],["excluded","2026-12-02",9900,360],["mon1","2026-12-07",3000,120],["mon2","2026-12-07",2000,60],["tue","2026-12-08",2850,90]].map(([id,date,pay,minutes])=>({id,date,pay,minutes,account:"check"}));
 localStorage.setItem("routebook.v2",JSON.stringify({version:2,accounts:[{id:"check",name:"Checking",type:"Checking",opening:0}],flex:"check",routes,plans:[],tx:[],bills:[],legacy:[],preset:[]}));
});
await p.goto(process.argv[2]??"http://localhost:8761/");
await p.getByRole('navigation').getByRole('button',{name:'Routes',exact:true}).click();
const week=p.getByRole("region",{name:"This week",exact:true});
await week.getByText("$78.50",{exact:true}).waitFor();await week.getByText("Through Tuesday",{exact:true}).waitFor();
await week.getByText("$50.00",{exact:true}).waitFor();await week.getByText("+$28.50",{exact:true}).waitFor();await week.getByText("+1.5 h",{exact:true}).waitFor();
await p.getByRole("button",{name:"History",exact:true}).click();
const days=p.locator(".route-day"), newest=days.nth(0), monday=days.nth(1);
a.equal(await days.count(),2);a.ok(await newest.evaluate(e=>e.open));a.equal(await monday.evaluate(e=>e.open),false);
await newest.getByRole("button",{name:/Route #1/}).waitFor();
await monday.locator("summary").getByText("$50.00",{exact:true}).waitFor();await monday.locator("summary").getByText("2 blocks · 3 h").waitFor();
await monday.locator('summary').click();
await monday.getByRole("button",{name:/Route #1.*30/}).waitFor();
await monday.getByRole("button",{name:/Route #2.*20/}).click();
const d=p.getByRole("dialog");await d.getByRole("heading",{name:"Edit block"}).waitFor();
a.equal(await d.locator("form input").count(),2);
await d.getByLabel("Hours worked").fill("1.5");await d.getByRole("button",{name:"Save changes"}).click();
await monday.locator("summary").getByText("2 blocks · 3.5 h").waitFor();
a.ok(await monday.evaluate(e=>e.open));
await p.getByRole("button",{name:"Previous period",exact:true}).click();
a.equal(await days.count(),3);await days.first().getByRole("button",{name:/Route #1.*99/}).waitFor();
a.deepEqual(errors,[]);await browser.close();
console.log("Passed grouped History, daily numbering, editing and expansion, same-weekday pay and hours comparison, week navigation.");
})().catch(e=>{console.error(e);process.exit(1)})
