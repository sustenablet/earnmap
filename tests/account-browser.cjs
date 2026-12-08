const {chromium,devices}=require("playwright");
const C=require("/tmp/routebook-render/node_modules/@sparticuz/chromium/build/index.js").default;
const a=require("node:assert/strict");
(async()=>{
 const b=await chromium.launch({executablePath:await C.executablePath(),args:[...C.args.filter(x=>x!=="--disable-web-security"),"--no-sandbox"]});
 const ctx=()=>b.newContext({...devices["iPhone 13"],defaultBrowserType:"chromium"});
 const one=await ctx(),p=await one.newPage();p.setDefaultTimeout(5000);
 const errors=[];p.on("pageerror",e=>errors.push(e.message));
 const url='http://localhost:8761/';
 await p.goto(url);
 const uid='browser'+Date.now(), password='Fresh-account-732!';
 function page(x){
  const d=x.getByRole("dialog"), button=(name)=>d.getByRole("button",{name,exact:true});
  return {d,button,click:(name)=>button(name).click(),wallet:()=>x.getByRole("button",{name:"Open wallet"}).click()};
 }
 const f=page(p);
 await p.getByRole("button",{name:"+ Add an account"}).first().click();
 await f.d.getByLabel("Account name").fill("Saved Checking");await f.d.locator('select[name=type]').selectOption("Checking");await f.d.getByLabel("Current balance ($)").fill("123.45");await f.click("Add account");await f.d.waitFor({state:"hidden"});
 await f.wallet();await f.d.getByRole("button",{name:/Earnmap account/}).click();await f.click("Create account");
 await f.d.getByLabel("Username").fill(uid);await f.d.getByLabel("Password").fill(password);await f.click("Create account");
 await f.d.getByRole("heading",{name:"Save your recovery key"}).waitFor();a.equal((await f.d.locator("#earnmap-recovery").innerText()).length,32);await f.click("Done");
 await f.click("Move this device’s entries");await f.click("Move and back up");await f.d.getByText("Saved to your account",{exact:true}).waitFor();
 await f.click("Close");await p.locator('.bankbalance').filter({hasText:"$123.45"}).waitFor();
 await p.getByRole("button",{name:"Add Income",exact:true}).click();await f.d.getByLabel("Income source").fill("Test income");
 await f.d.getByLabel("Amount ($)",{exact:true}).fill("20");await f.click("Save Income");await f.d.waitFor({state:"hidden"});await p.locator('.bankbalance').filter({hasText:"$143.45"}).waitFor();
 await f.wallet();await f.d.getByText("Saved to your account",{exact:true}).waitFor();await f.click("Close");
 const two=await ctx(),q=await two.newPage();q.setDefaultTimeout(5000);const g=page(q);
 await q.goto(url);a.equal(await q.getByText("Saved Checking",{exact:true}).count(),0);
 await g.wallet();await g.d.getByRole("button",{name:/Earnmap account/}).click();await g.click("Sign in");
 await g.d.getByLabel("Username").fill(uid);await g.d.getByLabel("Password").fill(password);await g.click("Sign in");
 await g.d.getByText("Saved to your account",{exact:true}).waitFor();await g.click("Close");
 await q.locator('.bankbalance').filter({hasText:"$143.45"}).waitFor();
 await g.wallet();await g.d.getByRole("button",{name:new RegExp(uid)}).click();await g.click("Sign out");await g.d.waitFor({state:"hidden"});
 a.equal(await q.getByText("Saved Checking",{exact:true}).count(),0);
 a.deepEqual(errors,[]);
 await b.close();console.log("Browser: create, recovery key, move device data, cloud income, clean-browser restore, sign-out isolation.");
})().catch(e=>{console.error(e);process.exit(1)})
