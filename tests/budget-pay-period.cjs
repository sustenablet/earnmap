const {chromium,devices}=require("playwright"),A=require("node:assert/strict");
(async()=>{
 const binary=process.env.EARNMAP_CHROMIUM_MODULE?require(process.env.EARNMAP_CHROMIUM_MODULE):null,C=binary?.default??binary;
 const launch=async()=>chromium.launch(C?{executablePath:await C.executablePath(),args:C.args.filter(x=>x!=="--disable-web-security")}:{});
 let b=await launch();
 try{
  const opts={...devices["iPhone 13"],defaultBrowserType:"chromium",timezoneId:"America/New_York"};
  const bills=[
   ["car","Car payment",47000,"2026-12-05","monthly"],["electric","Electricity",10000,"2026-12-15","monthly"],["internet","Internet",11000,"2026-12-20","monthly"],
   ["phone","Phone + watch",16000,"2026-12-28","monthly"],["tire","Car tire",3700,"2026-12-28","monthly"],["auto","Car insurance",30000,"2026-12-29","monthly"]
  ].map(([id,name,amount,date,repeat])=>({id,name,amount,date,repeat}));
  const seed={version:2,accounts:[{id:"bank",name:"Checking",type:"Checking",opening:0}],flex:"bank",routes:[],scheduled:[],plans:[],bills,legacy:[],preset:[],paycheck:{id:"cortag",name:"Cortag",first:"2026-12-11",estimate:120000,frequency:"biweekly"},tx:[]};
  const payment=(id,label,date,occ,amount)=>({id:"paid-"+id,account:"bank",to:null,bill:id,type:"bill",label,date,occ,amount:-amount});
  seed.tx.push(payment("car","Car payment","2026-12-05","2026-12-05",47000));
  const newPage=async(state,date)=>{
   const p=await b.newPage(opts),errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(6500);
   await p.clock.setFixedTime(new Date(date+"T18:00:00Z"));
   await p.route("**/api/account",r=>r.fulfill({json:r.request().method()==="GET"?{account:{id:"test",username:"planner"}}:{state,revision:1}}));
   await p.goto("http://localhost:8761/");await p.locator("nav #budget").click();return {p,errors};
  };
  const {p,errors}=await newPage(seed,"2026-12-10"),card=p.locator("#budget-payday"),rows=p.locator(".budget-bill-row");
  const amt=async(n)=>A.equal(await card.locator(".budget-left b").innerText(),n);
  await card.locator(".budget-left b").getByText("$990.00",{exact:true}).waitFor();
  await amt("$990.00");
  await p.getByRole("button",{name:"Quick actions",exact:true}).click();
  await p.getByRole("dialog").waitFor();
  await p.getByRole("button",{name:"Close",exact:true}).click();
  A.equal(await card.locator(".budget-next-pay b").innerText(),"Dec 25, 2026");
  if(process.env.EARNMAP_BUDGET_SCREENSHOT)await p.screenshot({path:process.env.EARNMAP_BUDGET_SCREENSHOT});
  A.deepEqual(await rows.locator(".budget-bill-name b").allTextContents(),["Electricity","Internet"]);
  await p.getByRole("button",{name:"Next paycheck",exact:true}).click();
  await amt("$233.00");
  A.equal(await card.locator(".budget-next-pay b").innerText(),"Jan 8, 2027");
  A.deepEqual(await rows.locator(".budget-bill-name b").allTextContents(),["Phone + watch","Car tire","Car insurance","Car payment"]);
  await rows.last().click();
  await p.getByRole("dialog").getByText(/Jan 5, 2027/).waitFor();
  await p.getByRole("button",{name:"Close",exact:true}).click();
  await p.evaluate(()=>window.scrollTo(0,0));
  await card.scrollIntoViewIfNeeded();
  // Swipe backwards across the planner using real touch events.
  const cdp=await p.context().newCDPSession(p), box=await card.boundingBox(), y=box.y+100, x=box.x+75;
  await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
  await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x+140,y}]});
  await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  await card.locator(".budget-left b").getByText("$990.00",{exact:true}).waitFor();
  await amt("$990.00");
  await p.setViewportSize({width:320,height:720});
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await p.getByRole("button",{name:/This Month Money in and out/}).click();
  await p.getByRole("heading",{name:"Cash after bills"}).waitFor();
  A.deepEqual(errors,[]);await b.close();b=await launch();
  const received={...seed,plans:[{id:"payday-cortag-2026-12-11",kind:"income",source:"Cortag",amount:115000,date:"2026-12-11",from:"bank",parts:[]}],
   tx:[...seed.tx,payment("electric","Electricity","2026-12-15","2026-12-15",10000)],
   bills:[...bills,{id:"prior",name:"Overdue balance",amount:1800,date:"2026-12-09",repeat:"once"}]};
  const {p:q,errors:qe}=await newPage(received,"2026-12-18"),qc=q.locator("#budget-payday");
  A.equal(await qc.locator(".budget-left b").innerText(),"$922.00");
  A.match(await qc.locator(".budget-cycle-metrics").innerText(),/Received\s+\$1,150\.00/);
  A.match(await q.locator(".budget-bill-list").innerText(),/Overdue balance.*Overdue/s);
  A.doesNotMatch(await q.locator(".budget-bill-list").innerText(),/Electricity/);
  await q.getByRole("button",{name:"Paid · 1",exact:true}).click();
  await q.locator(".budget-bill-row").getByText("Electricity",{exact:true}).waitFor();
  A.equal(await qc.locator(".budget-left b").innerText(),"$922.00");
  A.deepEqual(qe,[]);
  console.log("PASS: December paycheck totals ($990/$233), exact due dates, swipe, iPhone layout, actual pay, overdue, paid filter, monthly breakdown");
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
