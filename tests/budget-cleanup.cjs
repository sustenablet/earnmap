const {chromium,devices}=require("playwright");
const C=require("/tmp/routebook-render/node_modules/@sparticuz/chromium/build/index.js").default;
const a=require("node:assert/strict");
(async()=>{
const b=await chromium.launch({executablePath:await C.executablePath(),args:[...C.args.filter(x=>x!=="--disable-web-security"),"--no-sandbox"]});
const c=await b.newContext({...devices["iPhone 13"],defaultBrowserType:"chromium"});
const p=await c.newPage();p.setDefaultTimeout(6000);const errors=[];p.on("pageerror",e=>errors.push(e.message));
await p.addInitScript(()=>{if(!localStorage.getItem("routebook.v2"))localStorage.setItem("routebook.v2",JSON.stringify({version:2,accounts:[{id:"check",name:"Checking",type:"Checking",opening:0},{id:"save",name:"Savings",type:"Savings",opening:0}],flex:"check",routes:[{id:"computed",date:"2026-12-08",pay:2850,minutes:90,account:"check"}],plans:[],tx:[],bills:[],legacy:[],preset:[]}));});
await p.goto("http://localhost:8761/");
const nav=(name)=>p.getByRole("navigation").getByRole("button",{name,exact:true}).click(), d=p.getByRole("dialog");
const clean=async()=>{a.equal(await p.getByText(/unallocated|left to move|transfers still planned|pending from earlier/i).count(),0);};
await clean();
await nav("Budget");await clean();
const font=await p.getByRole("heading",{name:"Budget",exact:true}).evaluate(e=>parseFloat(getComputedStyle(e).fontSize));a.ok(font>=32&&font<36);
await p.getByRole("button",{name:"Split Flex pay",exact:true}).click();
await d.locator('[name=to0]').selectOption("save");await d.locator('[name=part0]').fill("28.50");
await d.getByRole("button",{name:"Save split",exact:true}).click();await d.waitFor({state:"hidden"});
await clean();a.equal(await p.getByRole("button",{name:"Split Flex pay",exact:true}).count(),0);
await p.getByRole("button",{name:/This Month Money in and out/}).click();await clean();await p.getByRole("heading",{name:"Cash after bills"}).waitFor();
await nav("Home");await clean();await p.getByRole("button",{name:"Show Savings",exact:true}).click();await p.locator(".balance-slide:not([inert])").getByText("$28.50",{exact:true}).waitFor();
a.deepEqual(errors,[]);await b.close();console.log("Passed smaller page headers, clean Home/Budget/monthly copy, still-functional exact Flex split, and no split prompt after distributing.");
})().catch(e=>{console.error(e);process.exit(1)})
