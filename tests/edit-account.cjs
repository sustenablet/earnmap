const {chromium,devices}=require("playwright"), assert=require("node:assert/strict");
(async()=>{
 const modulePath=process.env.EARNMAP_CHROMIUM_MODULE,binary=modulePath?require(modulePath):null, portable=binary?.default??binary;
 const browser=await chromium.launch(portable?{executablePath:await portable.executablePath(),args:portable.args.filter(x=>x!=="--disable-web-security")}:{});
 try{
  const p=await browser.newPage({...devices["iPhone 13"],defaultBrowserType:"chromium",timezoneId:"America/New_York"});
  p.setDefaultTimeout(7000);await p.clock.setFixedTime(new Date("2026-12-09T18:00:00Z"));
  const account={id:"pay",name:"Pay account",type:"Other",opening:120000};
  const route={id:"done",date:"2026-12-09",pay:5000,minutes:120,account:"pay"};
  const tx={id:"purchase",date:"2026-12-09",label:"Lunch",amount:-2000,account:"pay",to:null,bill:null};
  let state={version:2,accounts:[account,{id:"backup",name:"Backup",type:"Savings",opening:5000}],flex:"pay",routes:[route],scheduled:[],plans:[],tx:[tx],bills:[{id:"phone",name:"Phone",amount:7000,date:"2026-12-15"}],legacy:[],preset:[]},revision=1,saves=0;
  await p.route("**/api/account",async r=>{
   const req=r.request();if(req.method()==="GET")return r.fulfill({json:{account:{id:"fixture",username:"editor"}}});
   const payload=req.postDataJSON();if(payload.action==="save"){state=payload.state;saves++;return r.fulfill({json:{revision:++revision}});}
   return r.fulfill({json:{state,revision}});
  });
  await p.goto("http://localhost:8761/");
  const openAccount=name=>p.locator(".account-list").getByRole("button",{name:new RegExp(name)}).click();
  const d=p.getByRole("dialog"),edit=()=>p.getByRole("button",{name:"Edit account",exact:true}).click();
  const name=d.getByLabel("Account name"), type=d.getByLabel("Type"), save=d.getByRole("button",{name:"Save changes"});
  await openAccount("Pay account");
  assert.equal(await p.locator(".account-card .big").innerText(),"$1,230.00");
  await edit();assert.equal(await name.inputValue(),"Pay account");assert.equal(await type.inputValue(),"Other");
  await name.fill("backup");await type.selectOption("Checking");await save.click();await d.getByText("An account already has that name.").waitFor();assert.equal(saves,0);
  await name.fill("Main checking");await save.click();await d.waitFor({state:"hidden"});
  await p.getByRole("heading",{name:"Main checking",exact:true}).waitFor();
  assert.equal(await p.locator(".account-card .big").innerText(),"$1,230.00");
  assert.match(await p.locator(".deposit-tag").innerText(),/Flex deposit account/);
  assert.equal(await p.getByText("Lunch",{exact:true}).count(),1);
  assert.deepEqual(state.accounts[0],{...account,name:"Main checking",type:"Checking"});
  assert.deepEqual(state.routes,[route]);assert.deepEqual(state.tx,[tx]);assert.equal(state.flex,"pay");
  await p.locator("nav #budget").click();
  assert.equal(await p.locator(".budget-cash-summary b").innerText(),"$1,160.00");
  await p.reload();await openAccount("Main checking");await edit();assert.equal(await type.inputValue(),"Checking");
  console.log("PASS: pencil, name and type edits, duplicate validation, preserved ledger, Budget recalculation and persisted account");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
