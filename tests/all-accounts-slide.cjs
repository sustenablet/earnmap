const {chromium,devices}=require("playwright"), assert=require("node:assert/strict");
(async()=>{
 const binary=process.env.EARNMAP_CHROMIUM_MODULE?require(process.env.EARNMAP_CHROMIUM_MODULE):null, portable=binary?.default??binary;
 const browser=await chromium.launch(portable?{executablePath:await portable.executablePath(),args:portable.args.filter(x=>x!=="--disable-web-security")}:{});
 try{
  const p=await browser.newPage({...devices["iPhone 13"],defaultBrowserType:"chromium",timezoneId:"America/New_York",reducedMotion:"reduce"});
  const errors=[]; p.on("pageerror",e=>errors.push(e.message));
  const accounts=[["check","Checking","Checking",12300],["rain","Rainy day","Savings",7600],["invest","Long-term investments","Investments",273100],["other","Other","Other",null],["reserve","Reserve","Savings",-1100]].map(([id,name,type,opening])=>({id,name,type,opening}));
  const state={version:2,accounts,flex:"check",routes:[],scheduled:[],plans:[],tx:[],bills:[],legacy:[],preset:[]};
  await p.route("**/api/account",route=>route.fulfill({json:route.request().method()==="GET"?{account:{id:"test",username:"home"}}:{state,revision:1}}));
  await p.goto("http://localhost:8761/");
  const track=p.locator("#balance-track"), slide=track.locator(".balance-all"), dot=p.getByRole("button",{name:"Show All accounts",exact:true});
  await dot.waitFor();
  assert.equal(await track.locator(".balance-slide:not([inert]) .banklabel").innerText(),"Checking");
  assert.equal(await track.locator(".balance-slide").count(),6);
  await dot.click();
  assert.equal(await slide.getAttribute("inert"),null);
  assert.equal(await slide.locator(".bankbalance").innerText(),"$2,919.00");
  assert.equal(await slide.getByRole("button").count(),0);
  assert.deepEqual(await slide.locator("dt").allTextContents(),["Checking","Rainy day","Reserve","Long-term investments","Other"]);
  assert.deepEqual(await slide.locator("dd").allTextContents(),["$123.00","$76.00","-$11.00","$2,731.00","—"]);
  assert.equal(await slide.locator(".balance-partial").innerText(),"Known balances only");
  const list=slide.locator(".balance-breakdown");
  assert.ok(await list.evaluate(el=>el.scrollHeight>el.clientHeight));
  await list.evaluate(el=>{el.scrollTop=el.scrollHeight});
  assert.ok(await list.evaluate(el=>el.scrollTop>0));
  await track.press("ArrowLeft");
  assert.equal(await track.locator(".balance-slide:not([inert]) .banklabel").innerText(),"Other");
  await track.press("ArrowRight");
  assert.equal(await dot.getAttribute("aria-current"),"true");
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log("PASS: final Home slide, combined and per-account balances, unknown and negative balances, scrollable list, no action buttons, and carousel navigation");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
