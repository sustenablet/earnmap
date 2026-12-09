const {chromium,devices}=require("playwright"),assert=require("node:assert/strict");
(async()=>{
 const binary=process.env.EARNMAP_CHROMIUM_MODULE?require(process.env.EARNMAP_CHROMIUM_MODULE):null,portable=binary?.default??binary;
 const browser=await chromium.launch(portable?{executablePath:await portable.executablePath(),args:portable.args.filter(x=>x!=="--disable-web-security")}:{});
 try {
  const page=await browser.newPage({...devices["iPhone 13"],defaultBrowserType:"chromium",timezoneId:"America/New_York"});
  page.setDefaultTimeout(8000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date('2026-12-09T18:00:00Z'));
  const seed={version:2,accounts:[{id:"checking",name:"Checking",type:"Checking",opening:20000}],flex:"checking",routes:[{id:"route",date:"2026-12-09",pay:9200,minutes:240,account:"checking"}],plans:[],tx:[],bills:[{id:"internet",name:"Internet",amount:6000,date:"2026-12-13",repeat:"monthly"}],legacy:[],preset:[],paycheck:{id:"employer",name:"Example employer",estimate:125000,first:"2026-12-11",frequency:"biweekly"}};
  await page.route("**/api/account",route=>route.fulfill({json:route.request().method()==="GET"?{account:{id:"test",username:"projection"}}:{revision:1,state:seed}}));
  await page.goto("http://localhost:8761/");
  await page.locator("nav #analytics").click();
  const card=page.getByRole('region',{name:'Projection',exact:true}),total=card.locator('.projection-total strong');
  assert.equal(await page.locator(".report-top button").count(),2);
  assert.equal(await page.locator("#report-rail").count(),1);
  assert.equal(await total.innerText(),'$1,282.00');
  await card.getByText("View breakdown",{exact:true}).click();
  assert.match(await card.locator("details[open]").innerText(),/Internet/);
  await page.getByRole("group",{name:"Analytics views"}).getByRole("button",{name:"Income",exact:true}).click();
  assert.equal(await total.innerText(),'$1,342.00');
  assert.equal(await page.locator('#report-rail').count(),0);
  await card.getByRole("button",{name:"Next projection week",exact:true}).click();
  assert.equal(await total.innerText(),'$0.00');
  await page.getByRole("button",{name:"Month",exact:true}).click();
  assert.equal(await total.innerText(),'$2,592.00');
  const fits=await card.evaluate(el=>el.getBoundingClientRect().right<=window.innerWidth);
  assert.equal(fits,true);
  assert.deepEqual(errors,[]);
  console.log("PASS: iPhone viewport, Overview and Income totals, detail rows, future-week arrows and current-month reset");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
