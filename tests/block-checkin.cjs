const {chromium,devices}=require("playwright"),assert=require("node:assert/strict");
(async()=>{
 const binary=process.env.EARNMAP_CHROMIUM_MODULE?require(process.env.EARNMAP_CHROMIUM_MODULE):null,portable=binary?.default??binary;
 const browser=await chromium.launch(portable?{executablePath:await portable.executablePath(),args:portable.args.filter(x=>x!=="--disable-web-security")}:{});
 try{
  const page=await browser.newPage({...devices["iPhone 13"],defaultBrowserType:"chromium",timezoneId:"America/New_York"});
  page.setDefaultTimeout(8000);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.clock.install({time:new Date("2026-12-09T15:59:40Z")});
  await page.clock.pauseAt(new Date("2026-12-09T15:59:50Z"));
  let state={version:2,accounts:[{id:"checking",name:"Checking",type:"Checking",opening:10000}],flex:"checking",routes:[],plans:[],tx:[],bills:[],legacy:[],preset:[],scheduled:[
   {id:"legacy",date:"2026-12-08",pay:5000,minutes:120},
   {id:"pending",date:"2026-12-09",startTime:"08:00",pay:9200,minutes:180},
   {id:"skip",date:"2026-12-09",startTime:"08:45",pay:3000,minutes:180}
  ]},rev=1;
  await page.route("**/api/account",async route=>{
   const req=route.request();
   if(req.method()==="GET")return route.fulfill({json:{account:{id:"test",username:"checkin"}}});
   const payload=req.postDataJSON();
   if(payload.action==="save"){state=payload.state;return route.fulfill({json:{revision:++rev}});}
   return route.fulfill({json:{state,revision:rev}});
  });
  const d=page.getByRole("dialog"),c=page.getByRole("region",{name:"Block check-in",exact:true}),press=name=>d.getByRole("button",{name,exact:true}).click();
  const tab=id=>page.locator("nav #"+id).click();
  await page.goto("http://localhost:8761/");
  await tab("routes");
  await page.getByRole("button",{name:"+ Log a block",exact:true}).click();
  assert.equal(await d.locator('input[type="date"],input[type="time"]').count(),0);
  await press("Close");await tab("home");
  assert.equal(await c.count(),0);
  await page.clock.runFor(69000);
  assert.equal(await c.count(),0);
  await page.clock.runFor(1000);
  assert.equal(await c.count(),1);
  await c.getByRole("button",{name:"Not finished",exact:true}).click();
  await press("Still working");assert.equal(await c.count(),0);
  assert.equal(state.scheduled.length,3);assert.equal(state.routes.length,0);
  assert.equal(await page.locator(".bankbalance").first().innerText(),"$100.00");
  await page.clock.fastForward(15*60000);
  await c.getByRole("button",{name:"Completed",exact:true}).click();
  assert.equal(await d.getByLabel("Pay",{exact:true}).inputValue(),"$92.00");
  assert.equal(await page.locator(".bankbalance").first().innerText(),"$100.00");
  await press("Save block");await d.waitFor({state:"hidden"});
  assert.equal(await page.locator(".bankbalance").first().innerText(),"$192.00");
  assert.equal(state.routes.length,1);assert.equal(state.scheduled.some(x=>x.id==="pending"),false);
  await page.clock.setSystemTime(new Date("2026-12-09T16:46:00Z"));await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await c.getByRole("button",{name:"Not finished",exact:true}).click();await press("Didn’t do it");await press("Cancel block");
  await d.waitFor({state:"hidden"});
  assert.equal(await c.count(),0);assert.equal(state.scheduled.length,1);
  assert.equal(await page.locator(".bankbalance").first().innerText(),"$192.00");assert.deepEqual(errors,[]);
  console.log("PASS: exactly end + 1 minute, no prompt for legacy untimed blocks, snooze, confirmation, cancellation, quick log unchanged");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
