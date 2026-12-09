const {chromium,devices}=require("playwright"), assert=require("node:assert/strict");
(async()=>{
 const binary=process.env.EARNMAP_CHROMIUM_MODULE?require(process.env.EARNMAP_CHROMIUM_MODULE):null,portable=binary?.default??binary;
 const browser=await chromium.launch(portable?{executablePath:await portable.executablePath(),args:portable.args.filter(x=>x!=="--disable-web-security")}:{});
 try{
  const page=await browser.newPage({...devices["iPhone 13"],defaultBrowserType:"chromium",timezoneId:"America/New_York"});
  page.setDefaultTimeout(8000);
  const errors=[]; page.on("pageerror",e=>errors.push(e.message));
  const day=d=>page.clock.setFixedTime(new Date(d+"T18:00:00Z"));
  await day("2026-12-09");
  let state={version:2,accounts:[{id:"checking",name:"Checking",type:"Checking",opening:10000}],flex:"checking",routes:[],plans:[],tx:[],bills:[{id:"phone",name:"Phone",amount:2000,date:"2026-12-13"}],legacy:[],preset:[]},rev=1;
  await page.route("**/api/account",async route=>{
   const req=route.request();
   if(req.method()==="GET")return route.fulfill({json:{account:{id:"test",username:"projection"}}});
   const payload=req.postDataJSON();
   if(payload.action==="save"){state=payload.state;return route.fulfill({json:{revision:++rev}});}
   return route.fulfill({json:{state,revision:rev}});
  });
  await page.goto("http://localhost:8761/");
  const tab=id=>page.locator("nav #"+id).click(), d=page.getByRole("dialog"), press=name=>d.getByRole("button",{name,exact:true}).click();
  const upcoming=page.getByRole("region",{name:"Upcoming blocks",exact:true}), card=page.getByRole("region",{name:"Projection",exact:true}), total=card.locator(".projection-total strong");
  const overviewIncome=()=>page.getByRole("group",{name:"Analytics views"}).getByRole("button",{name:"Income",exact:true}).click();
  const quarters=async name=>{
   const wheel=d.getByRole("spinbutton",{name,exact:true});
   assert.deepEqual(await wheel.locator("[data-value]").evaluateAll(rows=>rows.map(row=>row.dataset.value)),["0","15","30","45"]);
   await wheel.press("ArrowDown");
   assert.equal(await wheel.getAttribute("aria-valuenow"),"15");
  };
  const add=async(date,pay)=>{
   await page.getByRole("button",{name:"Schedule block",exact:true}).click();
   await d.getByLabel("Block date").fill(date);await d.getByLabel("Start time").fill("10:00");await d.getByLabel("Expected pay").fill(pay);
   await d.getByRole("spinbutton",{name:"Scheduled hours",exact:true}).press("ArrowDown");
   await quarters("Scheduled minutes");
   const cents=Number(pay);
   assert.equal(await d.locator("#block-rate").innerText(),"$"+(cents/125).toFixed(2)+"/hr");
   await press("Save schedule");await d.waitFor({state:"hidden"});
  };
  await tab("routes");
  await page.getByRole("button",{name:"+ Log a block",exact:true}).click();
  await quarters("Minutes worked");
  assert.equal(await d.getByLabel("Start time").count(),0);
  await press("Close");
  await add("2026-12-11","9200");
  await upcoming.getByRole("button",{name:/Dec 11/}).click();
  assert.equal(await d.getByRole("button",{name:"Log as completed"}).count(),0);
  assert.match(await d.locator(".scheduled-summary").innerText(),/Estimated hourly pay · \$73\.60\/hr/);
  await press("Edit schedule");await d.getByLabel("Expected pay").fill("9500");await press("Save schedule");
  await add("2026-12-14","5000");
  await upcoming.getByRole("button",{name:/Dec 14/}).click();await press("Cancel scheduled block");await press("Cancel block");
  await d.waitFor({state:"hidden"});
  assert.equal(await upcoming.getByRole("button").count(),1);
  await tab("home"); assert.equal(await page.locator(".bankbalance").first().innerText(),"$100.00");
  await tab("analytics"); assert.equal(await total.innerText(),"$75.00");
  await overviewIncome();assert.equal(await total.innerText(),"$95.00");
  assert.equal(await page.locator(".report-row").filter({hasText:"Total Income"}).locator(".report-row-value").innerText(),"$0.00");
  await card.getByText("View breakdown",{exact:true}).click();
  await card.getByRole("button",{name:/Dec 11/}).click();await press("Close");
  await day("2026-12-11");await tab("routes");await upcoming.getByRole("button",{name:/Dec 11/}).click();
  await press("Log as completed");await d.getByLabel("Pay",{exact:true}).fill("9000");await press("Save block");await d.waitFor({state:"hidden"});
  assert.equal(await upcoming.getByRole("button").count(),0);
  await page.getByRole("button",{name:"History",exact:true}).click();
  await page.getByRole("region",{name:"Selected period"}).getByRole("button",{name:/Route #1/}).click();
  assert.equal(await d.locator("#block-rate").innerText(),"$72.00/hr");
  await d.getByRole("spinbutton",{name:"Minutes worked",exact:true}).press("ArrowDown");
  assert.equal(await d.locator("#block-rate").innerText(),"$60.00/hr");
  await press("Close");
  await tab("home");assert.equal(await page.locator(".bankbalance").first().innerText(),"$190.00");
  await tab("analytics");await overviewIncome();assert.equal(await total.innerText(),"$90.00");
  assert.match(await card.locator(".projection-rows").innerText(),/Scheduled Flex\s+\$0\.00/);
  assert.equal(state.routes.length,1);assert.equal(state.routes[0].minutes,75);assert.equal(state.scheduled.length,0);
  assert.deepEqual(errors,[]);
  console.log("PASS: schedule, edit, cancel, both forecasts, actuals, completion and one balance credit");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
