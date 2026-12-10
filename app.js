"use strict";
const $=id=>document.getElementById(id),view=$("view"),sheet=$("sheet"),body=$("sheetbody"),key="routebook.v2",oldKey="routebook.v1";
const billPresets=["Car payment","Car insurance","Phone","Internet","Electricity","Rent"];const types=["Checking","Savings","Cash","Investments","Other"], uuid=()=>crypto.randomUUID(), usd=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"});
const m=n=>usd.format(n/100), signed=n=>(n>0?"+":"")+m(n), cash=n=>Math.round(Number(n)*100), esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const date=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-"), today=()=>date(new Date()), display=d=>new Date(d+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"});
const okDate=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s+"T00:00Z").toISOString().slice(0,10)===s;
const max=1e10, isInt=(n,l=-max,h=max)=>Number.isSafeInteger(n)&&n>=l&&n<=h, named=s=>typeof s==="string"&&s.trim().length>0&&s.length<=70, safeId=s=>typeof s==="string"&&/^[a-zA-Z0-9_-]{1,60}$/.test(s);
const isList=(l,fn,n=15000)=>Array.isArray(l)&&l.length<=n&&l.every(fn), unique=l=>new Set(l.map(x=>x.id)).size===l.length;
const base=()=>({version:2,accounts:[],flex:null,routes:[],plans:[],tx:[],bills:[],legacy:[],preset:[]});
function dropUnusedPresets(s){
 const preset={checking:"Bank of America Checking",savings:"Bank of America Savings"};
 const accounts=s.accounts.filter(a=>!(Object.hasOwn(preset,a.id)&&a.name===preset[a.id]&&a.opening===null
 &&!s.routes.some(r=>r.account===a.id)
 &&!s.plans.some(p=>p.from===a.id||p.parts.some(v=>v.to===a.id))
 &&!s.tx.some(t=>t.account===a.id||t.to===a.id)));
 return {...s,accounts,flex:accounts.some(a=>a.id===s.flex)?s.flex:null};
}
const validStartTime=t=>typeof t==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
const oldRoute=r=>r&&safeId(r.id)&&okDate(r.date)&&isInt(r.pay,0)&&typeof r.minutes==="number"&&r.minutes>0&&r.minutes<=1440;
const oldPlan=p=>p&&safeId(p.id)&&okDate(p.date)&&named(p.source)&&isInt(p.amount,1)&&isList(p.parts,a=>a&&named(a.name)&&isInt(a.amount,0)&&typeof a.done==="boolean",12);
function migrate(v){if(!v||!isList(v.routes,oldRoute)||!unique(v.routes)||!isList(v.paydays,oldPlan)||!unique(v.paydays))throw Error("Backup is not valid.");return {...base(),routes:v.routes.map(r=>({id:r.id,date:r.date,pay:r.pay,minutes:r.minutes,account:null,...(typeof r.miles==="number"?{miles:r.miles}:{}),...(isInt(r.cost,0)?{cost:r.cost}:{})})),legacy:v.paydays,preset:Array.isArray(v.split)?v.split.filter(p=>p&&named(p.name)&&isInt(p.percent,1,100)).map(p=>({name:p.name,percent:p.percent})):[]}}
const validProfile=p=>p==null||(
 typeof p==="object"&&!Array.isArray(p)&&typeof p.name==="string"&&p.name.length<=36&&
 (p.photo===null||(typeof p.photo==="string"&&p.photo.length<=70000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(p.photo)))
);
const validPaycheck=p=>p==null||(typeof p==="object"&&!Array.isArray(p)&&safeId(p.id)&&p.id.length<=40&&named(p.name)&&isInt(p.estimate,1)&&okDate(p.first)&&(p.frequency===undefined||["weekly","biweekly","monthly"].includes(p.frequency)));
function valid(d){if(d?.version!==2||!validPaycheck(d.paycheck)||!validProfile(d.profile)||!isList(d.accounts,a=>a&&safeId(a.id)&&named(a.name)&&types.includes(a.type)&&(a.opening===null||isInt(a.opening)),100)||!unique(d.accounts))return false;
 const scheduledIds=new Set(Array.isArray(d.scheduled)?d.scheduled.map(x=>x?.id):[]);
 const ids=new Set(d.accounts.map(a=>a.id)), has=id=>ids.has(id), record=o=>o&&safeId(o.id)&&okDate(o.date);
 return (d.flex===null||has(d.flex))&&isList(d.routes,r=>oldRoute(r)&&(r.account===null||has(r.account)))&&unique(d.routes)
 &&(d.scheduled===undefined||(isList(d.scheduled,r=>oldRoute(r)&&r.account===undefined&&(r.startTime===undefined||validStartTime(r.startTime)),1500)&&unique(d.scheduled)&&!d.routes.some(r=>scheduledIds.has(r.id))))
 &&isList(d.plans,p=>record(p)&&named(p.source)&&(p.recordedOnSave===undefined||(p.recordedOnSave===true&&p.kind==="flex"&&Array.isArray(p.parts)&&p.parts.every(a=>a&&okDate(a.moved))))&&(p.direct===undefined||(p.direct===true&&p.kind==="income"&&Array.isArray(p.parts)&&p.parts.length>0&&p.parts.every(a=>a&&a.moved===p.date)&&p.parts.reduce((n,a)=>n+a.amount,0)<p.amount))&&has(p.from)&&["income","flex"].includes(p.kind)&&isInt(p.amount,1)&&isList(p.parts,a=>a&&has(a.to)&&a.to!==p.from&&isInt(a.amount,1)&&(a.moved===null||okDate(a.moved)),100)&&new Set(p.parts.map(a=>a.to)).size===p.parts.length&&p.parts.reduce((n,a)=>n+a.amount,0)<=p.amount)&&unique(d.plans)
 &&isList(d.tx,t=>record(t)&&named(t.label)&&has(t.account)&&isInt(t.amount)&&(t.to===null||has(t.to)&&t.to!==t.account&&t.amount>0)&&(t.bill===null||safeId(t.bill))&&(t.occ===undefined||safeId(t.bill)&&okDate(t.occ))&&(t.type===undefined||["adjustment","spending","bill","transfer"].includes(t.type)))&&unique(d.tx)
 &&isList(d.bills,b=>record(b)&&named(b.name)&&isInt(b.amount,1)&&(b.repeat===undefined||["once","monthly"].includes(b.repeat)))&&unique(d.bills)
 &&isList(d.legacy,oldPlan)&&unique(d.legacy)&&isList(d.preset,p=>p&&named(p.name)&&isInt(p.percent,1,100),12);}
let accountReturn={page:"accounts",y:0}, dialogFocus=null, reloadPending=false, currentBalance="", monthOpen=false, monthOffset=0, monthBack="budget", reportView="overview", reportPeriod="week", reportOffset=0, projectionOffset=0, reportScroll=NaN, reportSpendOpen=false;let data=base(), readError=false, page="home",focusAccount="",routeMode="recent",period="week",offset=0,timer;
try{const raw=localStorage.getItem(key);if(raw){const s=JSON.parse(raw);if(!valid(s))throw Error();data=dropUnusedPresets(s)}else{const old=localStorage.getItem(oldKey);if(old)data=migrate(JSON.parse(old))}}catch{readError=true}
const ac=id=>data.accounts.find(a=>a.id===id), label=id=>ac(id)?.name??"Account", displayName=id=>esc(label(id));
const sum=(rows,fn)=>rows.reduce((s,x)=>s+fn(x),0), remaining=p=>sum(p.parts,x=>x.moved?0:x.amount);
const unplanned=(id,src=data)=>sum(src.routes.filter(r=>r.account===id),r=>r.pay)-sum(src.plans.filter(p=>p.kind==="flex"&&p.from===id),p=>p.amount);
function ledger(id){
 const out=[];
 for(const r of data.routes)if(r.account===id)out.push({id:r.id,kind:"route",label:"Amazon Flex",date:r.date,amount:r.pay,meta:hours(r.minutes)});
 for(const p of data.plans){
  if(p.direct){
   const amount=p.from===id?p.amount-sum(p.parts,a=>a.amount):p.parts.find(a=>a.to===id)?.amount;
   if(amount)out.push({id:p.id,kind:"plan",label:p.source,date:p.date,amount,meta:"Income"});
   continue;
  }
  if(p.from===id&&p.kind==="income")out.push({id:p.id,kind:"plan",label:p.source,date:p.date,amount:p.amount,meta:"Income"});
  for(const a of p.parts)if(a.moved&&(a.to===id||p.from===id))out.push({id:p.id,kind:"plan",label:a.to===id?label(p.from):label(a.to),date:a.moved,amount:a.to===id?a.amount:-a.amount,meta:a.to===id?"Transfer in":"Transfer out"});
 }
 for(const t of data.tx){
  if(t.account===id)out.push({id:t.id,kind:"tx",label:t.to?label(t.to):t.label,date:t.date,amount:t.to?-t.amount:t.amount,meta:t.to?"Transfer out":t.amount<0?"Spending":"Adjustment"});
  if(t.to===id)out.push({id:t.id,kind:"tx",label:label(t.account),date:t.date,amount:t.amount,meta:"Transfer in"});
 }
 return out.sort((a,b)=>b.date.localeCompare(a.date));
}
const balance=(id,entries=ledger(id))=>(ac(id)?.opening??0)+sum(entries,t=>t.amount);
const balanceText=(id,entries=ledger(id))=>ac(id)?.opening===null&&!entries.length?"—":m(balance(id,entries));
function flash(s){$("toast").textContent=s;clearTimeout(timer);timer=setTimeout(()=>$("toast").textContent="",2800)}
function save(next,msg){try{if(readError||!valid(next))throw Error();if(typeof cloudWrite==="function"&&cloud.account)return cloudWrite(next,msg);localStorage.setItem(key,JSON.stringify(next));data=next;render();if(msg)flash(msg);return true}catch{flash("Couldn’t save. Check device storage.");return false}}
const hours=n=>new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(n/60)+" h";
function dates(mode,step=0){const d=new Date();d.setHours(12,0,0,0);if(mode==="all")return ["0000","9999-12-31","All time"];if(mode==="month"){const a=new Date(d.getFullYear(),d.getMonth()+step,1),b=new Date(a.getFullYear(),a.getMonth()+1,0);return [date(a),date(b),a.toLocaleDateString("en-US",{month:"long",year:"numeric"})]}d.setDate(d.getDate()-(d.getDay()+6)%7+step*7);const a=date(d);d.setDate(d.getDate()+6);return [a,date(d),display(a)+" to "+display(date(d))]}
function inRange(a,b){return data.routes.filter(r=>r.date>=a&&r.date<=b).slice().reverse().sort((a,b)=>b.date.localeCompare(a.date))}
const titles={home:"Home",routes:"Routes",budget:"Budget",analytics:"Analytics",accounts:"Accounts"};
const button=(text,action,cls="secondary",id="")=>'<button type="button" class="'+cls+'" data-act="'+action+'"'+(id?' data-id="'+esc(id)+'"':'')+'>'+text+'</button>';
const heading=(s,tag="")=>'<div class="pagehead"><h1>'+s+'</h1>'+tag+'</div>';
const section=(name,extra="")=>'<div class="sectionhead"><h2>'+name+'</h2>'+extra+'</div>';
const nothing=s=>'<p class="empty">'+s+'</p>';
const icon=(p)=>'<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+p+'"/></svg>';
const qbutton=(title,act,path,id="")=>button('<span>'+icon(path)+'</span><strong>'+title+'</strong>',act,"quick",id);
const glyph=(sym)=>'<span class="rowglyph" aria-hidden="true">'+sym+'</span>';
const item=(title,sub,value,act,id,symbol="")=>'<button type="button" class="item" data-act="'+act+'" data-id="'+esc(id)+'">'+(symbol?glyph(symbol):'')+'<span class="itemcopy"><b>'+title+'</b>'+(sub?'<small>'+sub+'</small>':"")+'</span><span class="amount">'+value+' <span class="chev" aria-hidden="true">›</span></span></button>';
function netWorthRow(){
 const tracked=data.accounts.filter(a=>a.opening!==null);
 const total=tracked.length?m(sum(tracked,a=>balance(a.id))):"—";
 return '<div class="net-worth-row"><span>Total net worth'+
 (tracked.length<data.accounts.length?'<small>Excludes accounts with unset balances</small>':"")+
 '</span><strong>'+total+'</strong></div>';
}
function accountsList(showNetWorth=false){if(!data.accounts.length)return '<div class="panel account-empty">'+nothing("No accounts yet")+button("+ Add an account","newaccount","secondary")+'</div>';return '<div class="panel account-list">'+(showNetWorth?netWorthRow():"")+data.accounts.map(a=>item(esc(a.name),esc(a.type)+(a.opening===null?" · Starting balance not set":a.id===data.flex?" · Flex deposits":""),balanceText(a.id),"account",a.id,a.type==="Savings"?"◎":a.type==="Investments"?"↗":"$")).join("")+'</div>'}
const billPaid=(b,occ=b.date)=>data.tx.some(t=>t.bill===b.id&&(t.occ??b.date)===occ);
function occurrenceAt(b,i){
 const [y,m0,day]=b.date.split("-").map(Number),index=y*12+m0-1+i,year=Math.floor(index/12),month=index%12+1;
 if(i<0||year>9999)return null;
 const leap=year%4===0&&(year%100!==0||year%400===0),last=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][month-1];
 return String(year).padStart(4,"0")+"-"+String(month).padStart(2,"0")+"-"+String(Math.min(day,last)).padStart(2,"0");
}
const paymentsFor=b=>new Set(data.tx.filter(t=>t.bill===b.id).map(t=>t.occ??b.date));
function billDue(b){
 if(b.repeat!=="monthly")return b.date;
 const paid=paymentsFor(b);
 for(let i=0;i<=paid.size;i++){const due=occurrenceAt(b,i);if(!due||!paid.has(due))return due}
 return null;
}
function monthsFrom(a,b){return (Number(b.slice(0,4))-Number(a.slice(0,4)))*12+Number(b.slice(5,7))-Number(a.slice(5,7))}
function owedThrough(b,end){
 if(!end||b.date>end)return 0;
 if(b.repeat!=="monthly")return billPaid(b)?0:1;
 const last=monthsFrom(b.date,end);let count=last+1;
 if(occurrenceAt(b,last)>end)count--;
 for(const paid of paymentsFor(b))if(paid>=b.date&&paid<=end&&occurrenceAt(b,monthsFrom(b.date,paid))===paid)count--;
 return Math.max(0,count);
}
function billsOpen(){return data.bills.map(b=>({bill:b,due:billDue(b)})).filter(x=>x.due&&!billPaid(x.bill,x.due)).sort((a,b)=>a.due.localeCompare(b.due))}
function billRows(){
 const rows=data.bills.map(b=>({b,due:billDue(b)})).sort((a,b)=>(a.due??"9999").localeCompare(b.due??"9999"));
 return rows.map(({b,due})=>item(esc(b.name),(due?display(due):"")+(b.repeat==="monthly"?" · Monthly":"")+(due&&billPaid(b,due)?" · Paid":""),m(b.amount),"bill",b.id,"◷")).join("");
}
function balanceViews(){
 const accounts=data.accounts, checking=accounts.find(a=>a.id===data.flex&&a.type==="Checking")??accounts.find(a=>a.type==="Checking");
 const others=accounts.filter(a=>a.id!==checking?.id);
 const views=[...(checking?[checking]:[]),...others.filter(a=>a.type==="Savings"),...others.filter(a=>a.type!=="Savings")].map(a=>({key:a.id,title:a.name,account:a}));
 return views.length?[...views,{key:null,title:"All accounts"}]:views;
}
function visibleBalance(views=balanceViews()){const n=views.findIndex(s=>s.key===currentBalance);return n<0?0:n}
const plus="M12 5v14M5 12h14", move="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4", block="M5 17h5a3 3 0 0 0 3-3v-4a3 3 0 0 1 3-3h3m-3-3 3 3-3 3";
function balanceCard(){
 const views=balanceViews(),idx=visibleBalance(views);
 if(!views.length)return '<section class="bankhero balance-carousel" aria-label="Account balances"><div class="banklabel">Accounts</div><div class="bankbalance">—</div>'+button("+ Add an account","newaccount","secondary")+'</section>';
 const amounts=views.slice(0,-1).map(({account})=>{
  const entries=ledger(account.id), known=account.opening!==null||entries.length>0;
  return known?balance(account.id,entries):null;
 });
 const known=amounts.filter(value=>value!==null);
 const body=views.map((v,i)=>{
  const a=v.account,key=a?.id??"",savings=a?.type==="Savings", investments=a?.type==="Investments";
  const summary='<div class="balance-summary"><div class="banklabel">'+esc(v.title)+'</div><div class="bankbalance">'+
   (a?(amounts[i]===null?"—":m(amounts[i])):(known.length?m(sum(known,n=>n)):"—"))+
   '</div>'+(!a&&known.length>0&&known.length<amounts.length?'<span class="balance-partial">Known balances only</span>':"")+'</div>';
  const breakdown=()=>'<dl class="balance-breakdown" aria-label="Individual account balances"'+(amounts.length>4?' tabindex="0"':'')+'>'+
   views.slice(0,-1).map((entry,n)=>'<div><dt>'+esc(entry.title)+'</dt><dd>'+(amounts[n]===null?'<span aria-label="Balance not set">—</span>':m(amounts[n]))+'</dd></div>').join("")+'</dl>';
  const quick=()=>savings?qbutton("Add to Savings","transfer-in",plus,key)+qbutton("Move Out","transfer",move,key)+qbutton("Activity","account","M5 18h14M7 14v-3m5 3V6m5 8V9",key):
    qbutton("Add Income","income",plus,key)+qbutton("Transfer","transfer",move,key)+(investments?"":qbutton("Log Block","route",block))+qbutton("Spending","spend","M5 12h14",key);
  return '<div class="balance-slide'+(a?'':' balance-all')+'" role="group" aria-roledescription="slide" aria-label="'+esc(v.title)+', '+(i+1)+' of '+views.length+'" data-balance-index="'+i+'"'+(i===idx?'':' inert aria-hidden="true"')+'>'+summary+(a?'<div class="quickbar'+(savings?" is-savings":investments?" is-investments":"")+'">'+quick()+'</div>':breakdown())+'</div>';
 }).join("");
 const dots=views.length>1?'<div class="balance-dots" aria-label="Switch balance view">'+views.map((v,i)=>'<button type="button" data-act="balance-jump" data-id="'+i+'" aria-label="Show '+esc(v.title)+'"'+(i===idx?' aria-current="true"':'')+'><span></span></button>').join("")+'</div>':"";
 return '<section class="bankhero balance-carousel'+(views.length>1?" has-pages":"")+'" aria-label="Account balances"'+(views.length>1?' aria-roledescription="carousel"':'')+'><div id="balance-track" class="balance-track"'+(views.length>1?' tabindex="0" aria-label="Swipe or use the arrow keys to switch balances"':'')+'>'+body+'</div>'+dots+'</section>';
}
let balanceHeightObserver=null;
function updateSlide(track,index){
 const slides=[...track.children],i=Math.min(Math.max(0,index),slides.length-1);
 if(track.dataset.active===String(i))return;
 const v=balanceViews()[i];if(!v)return;
 track.dataset.active=String(i);currentBalance=v.key;
 const activeSlide=slides[i];
 const size=()=>{if(activeSlide.isConnected&&track.dataset.active===String(i))track.style.height=activeSlide.offsetHeight+"px";};
 size();
 if(typeof ResizeObserver!=="undefined"){balanceHeightObserver?.disconnect();balanceHeightObserver=new ResizeObserver(size);balanceHeightObserver.observe(activeSlide);}
 for(const [n,s] of slides.entries()){
  s.inert=n!==i;
  if(n===i)s.removeAttribute("aria-hidden");else s.setAttribute("aria-hidden","true");
 }
 const buttons=track.parentElement.querySelectorAll(".balance-dots button");
 for(const [n,b] of buttons.entries()){if(n===i)b.setAttribute("aria-current","true");else b.removeAttribute("aria-current")}
 const dots=track.parentElement.querySelector(".balance-dots"), active=buttons[i];if(dots&&active&&dots.scrollWidth>dots.clientWidth){const offset=active.offsetLeft-dots.offsetLeft;if(offset<dots.scrollLeft||offset+active.offsetWidth>dots.scrollLeft+dots.clientWidth)dots.scrollLeft=offset-dots.clientWidth/2;}
}
function jumpBalance(index,animate=true){
 const track=$("balance-track");if(!track||!Number.isInteger(index)||index<0||index>=track.children.length)return;
 if(!animate||window.matchMedia("(prefers-reduced-motion: reduce)").matches){track.scrollLeft=index*track.clientWidth;updateSlide(track,index)}
 else track.scrollTo({left:index*track.clientWidth,behavior:"smooth"});
}
function captureCarousel(){
 const track=$("balance-track");if(!track)return;const i=visibleBalance();
 track.scrollLeft=track.clientWidth*i;updateSlide(track,i);
 track.addEventListener("scroll",()=>{if(track.clientWidth)updateSlide(track,Math.round(track.scrollLeft/track.clientWidth));},{passive:true});
 track.addEventListener("keydown",e=>{if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight")return;e.preventDefault();const n=visibleBalance()+(e.key==="ArrowRight"?1:-1);jumpBalance(n,false)});
}
let timelineDate="";
function homeTimeline(){
 const end=today(), start=shiftDate(end,-6), range=cashFlow(start,end);
 const days=Array.from({length:7},(_,i)=>{
  const d=shiftDate(start,i), incoming=range.incoming.filter(x=>x.date===d), bill=range.bill.filter(x=>x.date===d);
  return {d,incoming,bill,up:sum(incoming,x=>x.amount),down:sum(bill,x=>x.amount)};
 });
 const focus=Math.max(0,days.findIndex(x=>x.d===(timelineDate>=start&&timelineDate<=end?timelineDate:end)));
 const picked=days[focus], ceiling=Math.max(1,...days.map(x=>Math.max(x.up,x.down)));
 const xpos=i=>25+i*50, ypos=n=>Math.round(90-76*n/ceiling);
 const coords=k=>days.map((d,i)=>xpos(i)+","+ypos(d[k])).join(" ");
 const plot='<svg viewBox="0 0 350 100" preserveAspectRatio="none" aria-hidden="true" class="home-plot"><path class="home-plot-grid" d="M0 14H350M0 52H350M0 90H350"/><line class="home-marker" x1="'+xpos(focus)+'" x2="'+xpos(focus)+'" y1="8" y2="96"/>'+
  (days.some(d=>d.down>0)?'<polyline class="home-bill-line" points="'+coords("down")+'"/>':'')+
  '<polyline class="home-income-line" points="'+coords("up")+'"/><circle class="home-income-dot" cx="'+xpos(focus)+'" cy="'+ypos(picked.up)+'" r="3"/>'+
  (picked.down>0?'<circle class="home-bill-dot" cx="'+xpos(focus)+'" cy="'+ypos(picked.down)+'" r="3"/>':'')+'</svg>';
 const choices=days.map((x,i)=>{
  const dt=new Date(x.d+"T12:00:00"), label=dt.toLocaleDateString("en-US",{weekday:"short"});
  return '<button type="button" data-act="home-day" data-id="'+x.d+'" aria-pressed="'+(i===focus)+'" aria-label="'+esc(display(x.d)+": "+m(x.up)+" income, "+m(x.down)+" bills paid")+'"><span>'+label+'</span></button>';
 }).join("");
 const summary=(title,amount,key,rows)=>'<button type="button" class="home-day-total" data-act="home-day-detail" data-id="'+key+'"'+(rows.length?"":" disabled")+'><span><i aria-hidden="true" class="'+key+'"></i>'+title+'</span><b>'+m(amount)+'</b></button>';
 const paid=picked.bill.length?'<p class="home-paid-names">'+picked.bill.slice(0,2).map(x=>esc(x.label)).join(" · ")+(picked.bill.length>2?" · +"+(picked.bill.length-2):"")+'</p>':"";
 return '<div class="home-chart-head"><h2 id="home-chart-title">Last 7 days</h2><button type="button" class="home-activity-expand" data-act="home-activity-details" aria-label="Expand activity details" aria-haspopup="dialog">'+icon("M14 4h6v6m0-6-7 7M10 20H4v-6m0 6 7-7")+'</button></div><div class="home-plot-wrap">'+plot+'<div class="home-chart-days" aria-label="Select a day">'+choices+'</div></div>'+
  '<div class="home-day-readout" aria-live="polite"><b>'+esc(picked.d===end?"Today":new Date(picked.d+"T12:00:00").toLocaleDateString("en-US",{weekday:"long",month:"short",day:"numeric"}))+'</b><div>'+
  summary("Income",picked.up,"incoming",picked.incoming)+summary("Bills paid",picked.down,"bill",picked.bill)+'</div>'+paid+'</div>';
}
function selectHomeDay(id){
 if(!okDate(id)||id<shiftDate(today(),-6)||id>today())return;
 const card=$("home-chart");if(!card)return;timelineDate=id;card.innerHTML=homeTimeline();
 card.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
}
function homeDayDetails(key){
 if(key!=="incoming"&&key!=="bill")return;
 const end=today(), selected=timelineDate>=shiftDate(end,-6)&&timelineDate<=end?timelineDate:end;
 const rows=cashFlow(selected,selected)[key];
 open(key==="incoming"?"Income":"Bills paid",'<p class="note">'+display(selected)+'</p><div class="report-detail">'+rows.map(x=>'<div class="item"><span class="itemcopy"><b>'+esc(x.label)+'</b><small>'+esc(x.detail)+'</small></span><span class="amount">'+m(x.amount)+'</span></div>').join("")+'</div>');
}

let activityRange={mode:"week",offset:0,months:"3",from:"",to:"",sort:"newest",focus:"",spend:""};
const activityMonths=[["3","Last 3 months"],["6","Last 6 months"],["12","Last 12 months"],["custom","Custom months"]];
const activityMonthLabel=(d,year=false)=>new Date(d+"T12:00:00").toLocaleDateString("en-US",{month:"short",...(year?{year:"numeric"}:{})});
function activityBounds(s=activityRange){
 const now=today();
 if(s.mode==="week"){const b=shiftDate(now,s.offset*7);return {a:shiftDate(b,-6),b};}
 if(s.mode==="month"){const [a,b]=dates("month",s.offset);return {a,b:b>now?now:b};}
 if(s.months==="custom"&&s.from&&s.to){
  const a=s.from+"-01", end=occurrenceAt({date:s.to+"-01"},1), b=shiftDate(end,-1);
  return {a,b:b>now?now:b};
 }
 const n=s.months==="custom"?3:Number(s.months),[a]=dates("month",s.offset*n-(n-1)),[,end]=dates("month",s.offset*n);
 return {a,b:end>now?now:end};
}
function activityModel(){
 const {a,b}=activityBounds(),flow=cashFlow(a,b),daily=new Map();
 const add=(rows,key)=>{for(const row of rows){const z=daily.get(row.date)??{in:0,out:0,count:0};z[key]+=row.amount;z.count++;daily.set(row.date,z);}};
 add(flow.incoming,"in");add(flow.outgoing,"out");
 const series=[];let running=0;
 for(let d=a;d<=b;){
  let end;
  if(activityRange.mode==="week")end=d;
  else if(activityRange.mode==="month")end=shiftDate(d,6);
  else end=shiftDate(occurrenceAt({date:d},1),-1);
  end=end>b?b:end;
  let incoming=0,outgoing=0;
  for(let day=d;day<=end;day=shiftDate(day,1)){
   const row=daily.get(day);incoming+=row?.in??0;outgoing+=row?.out??0;
  }
  const label=activityRange.mode==="months"?activityMonthLabel(d):shortDate(d);
  running+=incoming-outgoing;series.push({d,end,label,incoming,outgoing,running});
  d=shiftDate(end,1);
 }
 const income=sum(flow.incoming,x=>x.amount),bills=sum(flow.bill,x=>x.amount),spending=sum(flow.spending,x=>x.amount);
 return {a,b,series,daily,income,bills,spending,out:bills+spending,net:income-bills-spending,billRows:flow.bill,spendRows:flow.spending};
}
function activityBucketLabel(z){
 return z.d===z.end?display(z.d):shortDate(z.d)+" – "+display(z.end);
}
function activityFocusButton(z,i,source,chosen,text,inside){
 const active=chosen?.d===z.d, act="activity-point-"+source;
 return '<button type="button" class="activity-point '+source+'" data-act="'+act+'" data-id="'+i+'" aria-label="'+esc(activityBucketLabel(z)+": "+text)+'" aria-pressed="'+active+'">'+inside+'</button>';
}
function activityBars(series,chosen){
 const peak=Math.max(0,...series.flatMap(z=>[z.incoming,z.outgoing])),max=peak||1;
 const spacing=Math.ceil(series.length/7);
 return '<div class="activity-graph-scroll" data-graph="bars"><div class="activity-graph-wide" style="--cols:'+series.length+'">'+
  '<div class="activity-plot-scale"><span>'+m(peak)+'</span><div></div></div><ol class="activity-bars" aria-label="Choose a date on the income and spending chart">'+
  series.map((z,i)=>'<li>'+activityFocusButton(z,i,"bars",chosen,m(z.incoming)+" in, "+m(z.outgoing)+" out",
   '<span class="activity-bars-pair" aria-hidden="true"><i style="--size:'+100*z.incoming/max+'%"></i><i style="--size:'+100*z.outgoing/max+'%"></i></span><small aria-hidden="true">'+
   (i%spacing===0||chosen?.d===z.d?z.label:"")+'</small>')+'</li>').join("")+'</ol></div></div>';
}
function activityNetLine(series,chosen){
 const values=[0,...series.map(x=>x.running)], lo=Math.min(0,...values),hi=Math.max(0,...values);
 const y=n=>hi===lo?43:8+66*(hi-n)/(hi-lo), n=series.length;
 const x=i=>326*(i+.5)/n, xy=(i,z)=>x(i).toFixed(2)+","+y(z.running).toFixed(2);
 const coords="0,"+y(0)+" "+series.map((z,i)=>xy(i,z)).join(" ")+" 326,"+y(values.at(-1));
 const pivot=chosen?series.findIndex(z=>z.d===chosen.d):-1;
 return '<div class="activity-graph-scroll" data-graph="net"><div class="activity-graph-wide" style="--cols:'+n+'"><div class="activity-net-wrap">'+
  '<svg viewBox="0 0 326 84" preserveAspectRatio="none" class="activity-net-line" aria-hidden="true">'+
  '<path class="activity-net-area" d="M'+coords+' L326,'+y(0)+' L0,'+y(0)+' Z"/><line x1="0" x2="326" y1="'+y(0)+'" y2="'+y(0)+'"/><polyline points="'+coords+'"/>'+
  (pivot<0?"":'<line class="activity-net-marker" x1="'+x(pivot)+'" x2="'+x(pivot)+'" y1="3" y2="81"/>')+'</svg>'+
  '<div class="activity-net-targets" aria-label="Choose a date on the cash flow chart">'+series.map((z,i)=>activityFocusButton(z,i,"net",chosen,"Running net "+signed(z.running),
   '<i class="activity-net-dot" style="--dot:'+100*y(z.running)/84+'%" aria-hidden="true"></i>')).join("")+'</div></div>'+
  '<div class="activity-net-dates"><span>'+shortDate(series[0].d)+'</span><span>'+shortDate(series.at(-1).end)+'</span></div></div></div>';
}
function activitySpending(z){
 const picked=activityRange.spend, parts=[{id:"bills",label:"Bills paid",amount:z.bills,rows:z.billRows},{id:"other",label:"Other spending",amount:z.spending,rows:z.spendRows}];
 const selected=parts.find(x=>x.id===picked);
 let start=0;
 const arcs=parts.filter(v=>v.amount>0).map(v=>{
  const arc=100*v.amount/z.out, offset=start;start+=arc;
  const gap=arc===100?0:Math.min(1.25,arc/5);
  return '<circle class="activity-slice '+v.id+(picked&&picked!==v.id?' is-dim':'')+'" cx="53" cy="53" r="43" pathLength="100" transform="rotate(-90 53 53)" stroke-dasharray="'+(arc-gap)+' '+(100-arc+gap)+'" stroke-dashoffset="'+(-offset-gap/2)+'" data-act="activity-spend" data-id="'+v.id+'"/>';
 }).join("");
 const info=parts.map(v=>'<button type="button" class="activity-spend-key '+v.id+'" data-act="activity-spend" data-id="'+v.id+'" aria-pressed="'+(picked===v.id)+'"><i aria-hidden="true"></i><span>'+v.label+'<b>'+m(v.amount)+'</b></span><span class="activity-key-chevron" aria-hidden="true">›</span></button>').join("");
 let breakdown="";
 if(selected){
  const items=new Map();
  for(const r of selected.rows){const entry=items.get(r.label)??{name:r.label,amount:0};entry.amount+=r.amount;items.set(r.label,entry);}
  const rows=[...items.values()].sort((a,b)=>b.amount-a.amount||a.name.localeCompare(b.name));
  breakdown='<div class="activity-spend-breakdown" aria-live="polite"><h4>'+selected.label+'</h4>'+
   (rows.length?'<ul aria-label="'+selected.label+' breakdown">'+rows.map(r=>'<li><span>'+esc(r.name)+'</span><b>'+m(r.amount)+'</b></li>').join("")+'</ul>':'<p>No recorded spending here.</p>')+'</div>';
 }
 return '<section class="activity-panel activity-spend-panel"><h3>Where money went</h3><div class="activity-spend-visual">'+
  '<div class="activity-spend-donut"><svg viewBox="0 0 106 106" aria-hidden="true"><circle class="activity-spend-track" cx="53" cy="53" r="43"/>'+arcs+'</svg><div class="activity-spend-center"><small>'+(selected?Math.round(z.out?selected.amount/z.out*100:0)+"% of spend":"Total spent")+'</small><b>'+m(selected?.amount??z.out)+'</b></div></div>'+
  '<div class="activity-spend-keys">'+info+'</div></div>'+breakdown+'</section>';
}
function activitySortControl(){
 const options=[["newest","Newest first"],["oldest","Oldest first"]];
 return '<div class="activity-sort-wrap"><button type="button" id="activity-sort-button" class="secondary activity-sort-button" aria-label="Sort by date" aria-expanded="false" aria-controls="activity-sort-options" data-act="activity-sort-toggle">'+
  icon("M5 6h14M5 11h10M5 16h6")+'</button><div id="activity-sort-options" class="activity-sort-options" role="group" aria-label="Date order" hidden>'+
  options.map(([value,label])=>'<button type="button" data-act="activity-sort-choice" data-id="'+value+'" aria-pressed="'+(activityRange.sort===value)+'"><span>'+label+'</span><span aria-hidden="true">'+(activityRange.sort===value?"✓":"")+'</span></button>').join("")+'</div></div>';
}
function activityDetailsMarkup(z){
 const s=activityRange, custom=s.mode==="months"&&s.months==="custom";
 const dateLabel=z.a.slice(0,4)===z.b.slice(0,4)?shortDate(z.a)+' – '+display(z.b):display(z.a)+' – '+display(z.b);
 const arrow=(n,name,disabled,glyph)=>'<button type="button" class="secondary activity-arrow" data-act="activity-step" data-id="'+n+'" aria-label="'+name+'"'+(disabled?' disabled':'')+'>'+glyph+'</button>';
 const nextId=s.offset>=0, startMonth=dates("month",-2)[0].slice(0,7), endMonth=today().slice(0,7);
 const range=segments([["week","Week"],["month","Month"],["months","Multi-month"]],s.mode,"activity-mode")+
  (s.mode==="months"?'<label class="activity-preset"><span id="activity-month-label">Months</span><select id="activity-months" aria-labelledby="activity-month-label">'+activityMonths.map(([v,name])=>'<option value="'+v+'"'+(v===s.months?' selected':'')+'>'+name+'</option>').join("")+'</select></label>':"")+
  (custom?'<form class="activity-custom" id="activity-month-form"><label>From month<input type="month" name="from" placeholder="YYYY-MM" max="'+endMonth+'" value="'+esc(s.from||startMonth)+'" required></label>'+
   '<label>Through month<input type="month" name="to" placeholder="YYYY-MM" max="'+endMonth+'" value="'+esc(s.to||endMonth)+'" required></label><button type="submit" class="secondary">Apply months</button><p role="alert" class="error" id="activity-range-error"></p></form>':"")+
  '<div class="activity-period'+(custom?' is-custom':'')+'">'+(custom?'':arrow(-1,"Previous period",s.offset<=-120,"‹"))+'<b aria-live="polite">'+esc(dateLabel)+'</b>'+(custom?'':arrow(1,"Next period",nextId,"›"))+'</div>';
 const chosen=z.series.find(v=>v.d===s.focus);
 const lastScope=chosen?activityBucketLabel(chosen):"Selected range";
 const legend=(a,av,cl,b,bv,cl2)=>'<div class="activity-legend"><div><span><i class="'+cl+'"></i>'+a+'</span><b>'+m(av)+'</b></div><div><span><i class="'+cl2+'"></i>'+b+'</span><b>'+m(bv)+'</b></div></div>';
 const within=key=>!chosen||(key>=chosen.d&&key<=chosen.end);
 const billRows=z.billRows.filter(x=>within(x.date)),spendRows=z.spendRows.filter(x=>within(x.date));
 const bills=sum(billRows,x=>x.amount),spending=sum(spendRows,x=>x.amount);
 const dateRows=[...z.daily.entries()].filter(([d])=>within(d)).sort(([a],[b])=>s.sort==="oldest"?a.localeCompare(b):b.localeCompare(a));
 const activity=dateRows.length?'<ul class="activity-ledger" aria-label="Activity by date">'+dateRows.map(([d,v])=>'<li data-activity-day="'+d+'"><span><b>'+display(d)+'</b><small>'+v.count+' '+(v.count===1?"entry":"entries")+'</small></span><span><small>In</small><b>'+m(v.in)+'</b></span><span><small>Out</small><b>'+m(v.out)+'</b></span></li>').join("")+'</ul>':nothing("No recorded activity in this period");
 const clear=chosen?'<button type="button" class="activity-clear" data-act="activity-clear" aria-label="Show full date range"><span aria-hidden="true">×</span></button>':"";
 return '<div class="activity-expanded">'+range+
  '<section class="activity-panel"><div class="activity-panel-head"><h3>Money in vs. out</h3>'+clear+'</div><p class="activity-chart-scope" aria-live="polite">'+esc(lastScope)+'</p>'+
   legend("Income",chosen?.incoming??z.income,"in","Spending",chosen?.outgoing??z.out,"out")+activityBars(z.series,chosen)+'</section>'+
  '<section class="activity-panel"><div class="activity-panel-head"><h3>Net cash flow</h3><strong aria-live="polite">'+signed(chosen?.running??z.net)+'</strong></div>'+
   '<p class="activity-chart-scope">'+(chosen?'Through '+esc(display(chosen.end)):'Running total for the range')+'</p>'+activityNetLine(z.series,chosen)+'</section>'+
  activitySpending({out:bills+spending,bills,spending,billRows,spendRows})+
  '<section class="activity-date-view"><div class="activity-panel-head"><h3>Activity by date</h3>'+activitySortControl()+'</div>'+activity+'</section></div>';
}
function activitySort(open,focus=false){
 const menu=$("activity-sort-options"), button=$("activity-sort-button");if(!menu||!button)return;
 menu.hidden=!open;button.setAttribute("aria-expanded",String(open));
 if(open){menu.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});menu.scrollIntoView({block:"nearest"});}
 else if(focus)button.focus({preventScroll:true});
}
function showActivityDetails(focus=""){
 const scroll=sheet.open?sheet.scrollTop:0, offsets=new Map([...body.querySelectorAll("[data-graph]")].map(el=>[el.dataset.graph,el.scrollLeft]));
 open("Activity details",activityDetailsMarkup(activityModel()));
 sheet.scrollTop=scroll;
 body.querySelectorAll("[data-graph]").forEach(el=>{el.scrollLeft=offsets.get(el.dataset.graph)??0;});
 if(focus)body.querySelector(focus)?.focus({preventScroll:true});
 const months=$("activity-months"), custom=$("activity-month-form"), sortButton=$("activity-sort-button"), choices=$("activity-sort-options");
 if(months)months.onchange=()=>{activityRange.months=months.value;activityRange.offset=0;activityRange.focus="";activityRange.spend="";showActivityDetails("#activity-months");};
 choices.onkeydown=e=>{if(e.key==="Escape"){e.stopPropagation();e.preventDefault();activitySort(false,true);}};
 sortButton.onkeydown=e=>{if(e.key==="Escape"&&!choices.hidden){e.stopPropagation();e.preventDefault();activitySort(false,true);}};
 if(custom)custom.onsubmit=e=>{
  e.preventDefault();const data=new FormData(custom), from=data.get("from"), to=data.get("to");
  if(!okDate(from+"-01")||!okDate(to+"-01")||from<"1900-01"||from>to||to>today().slice(0,7)||monthsFrom(from+"-01",to+"-01")>=24){
   $("activity-range-error").textContent="Choose a range of up to 24 months, ending no later than this month.";return;
  }
  activityRange.from=from;activityRange.to=to;activityRange.focus="";activityRange.spend="";showActivityDetails("#activity-month-form button");
 };
}

const walletIcons={
 avatar:"M12 12a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8zm-6.5 6.2c.8-2.8 3.3-4 6.5-4s5.7 1.2 6.5 4",
 eye:"M2.5 12s3.5-5 9.5-5 9.5 5 9.5 5-3.5 5-9.5 5-9.5-5-9.5-5zm9.5-2a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
 masked:"m4 4 16 16M8.5 7.6A11 11 0 0 1 12 7c6 0 9.5 5 9.5 5a13 13 0 0 1-2.9 2.7M15.5 16.4A11 11 0 0 1 12 17c-6 0-9.5-5-9.5-5a13 13 0 0 1 2.9-2.7",
 settings:"M9.8 4.5l.65-1.1h3.1l.65 1.1.35 1.8 1.2.7 1.75-.55 1.3.1 1.55 2.7-.65 1.1-1.4 1.2v1.4l1.4 1.2.65 1.1-1.55 2.7-1.3.1-1.75-.55-1.2.7-.35 1.8-.65 1.1h-3.1l-.65-1.1-.35-1.8-1.2-.7-1.75.55-1.3-.1-1.55-2.7.65-1.1 1.4-1.2v-1.4l-1.4-1.2-.65-1.1 1.55-2.7 1.3-.1 1.75.55 1.2-.7zm2.2 4.8a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4z"
};
let walletPrivate=false,walletExpanded="";
function profileName(){
 return data.profile?.name||(typeof cloudWrite==="function"?cloud.account?.username:"")||"";
}
function homeGreeting(now=new Date()){
 const hour=now.getHours(), timed=hour<12?"Good morning":hour<17?"Good afternoon":"Good evening";
 const slot=(now.getDate()+Math.floor(hour/4))%5;
 const greeting=slot===1?"Hi":slot===3?"Welcome back":slot===4?"Hey":timed;
 const name=profileName();
 return name?greeting+", "+name:greeting;
}
function refreshGreeting(){
 const title=$("home-greeting");if(title)title.textContent=homeGreeting();
}
function profileAvatarImage(photo=data.profile?.photo){
 return photo?'<img src="'+esc(photo)+'" alt="" decoding="async">':icon(walletIcons.avatar);
}
function walletAvatar(){
 return '<div class="wallet-home-head"><h1 class="wallet-sr">Home</h1><button type="button" class="wallet-avatar" data-act="wallet" aria-label="Open wallet" aria-haspopup="dialog">'+profileAvatarImage()+'</button><p id="home-greeting">'+esc(homeGreeting())+'</p></div>';
}
function walletProfile(){
 return '<div class="wallet-profile-row"><span class="wallet-profile-thumbnail">'+profileAvatarImage()+'</span><b>'+esc(profileName()||"Your profile")+'</b>'+button("Edit profile","profile-edit","secondary wallet-profile-edit")+'</div>';
}
async function prepareAvatar(file){
 if(!file||!file.size||file.size>15*1024*1024)throw Error("Choose a photo under 15 MB.");
 if(!/^(image\/(jpeg|jpg|png|webp|gif|avif|heic|heif|bmp))$/i.test(file.type)&&
   (file.type||!/\.(jpe?g|png|webp|gif|avif|hei[cf]|bmp)$/i.test(file.name)))throw Error("Choose a photo such as a JPEG or PNG.");
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;
  try{await img.decode()}catch{throw Error("That photo couldn’t be opened. Try a JPEG or PNG.")}
  const w=img.naturalWidth,h=img.naturalHeight,edge=Math.min(w,h);
  if(!edge||w*h>120000000)throw Error("That photo is too large. Try a smaller one.");
  const cvs=document.createElement("canvas");cvs.width=cvs.height=256;
  const ctx=cvs.getContext("2d",{alpha:false});
  if(!ctx)throw Error("This device couldn’t prepare the photo.");
  ctx.fillStyle="#f3f3ed";ctx.fillRect(0,0,256,256);
  ctx.drawImage(img,(w-edge)/2,(h-edge)/2,edge,edge,0,0,256,256);
  for(const quality of [.84,.7,.52]){const out=cvs.toDataURL("image/jpeg",quality);if(validProfile({name:"",photo:out}))return out;}
  throw Error("That photo couldn’t be resized. Try a different one.");
 }finally{URL.revokeObjectURL(url)}
}
function editProfile(){
 let photo=data.profile?.photo??null,ticket=0;
 form("Edit profile",'<div class="profile-edit-top"><span id="profile-photo-preview" class="wallet-profile-thumbnail profile-photo-preview">'+profileAvatarImage(photo)+'</span><div><button type="button" id="choose-profile-photo" class="secondary">Choose photo</button><button type="button" id="remove-profile-photo" class="screen-btn"'+(photo?"":" hidden")+'>Remove photo</button><input type="file" id="profile-photo-file" accept="image/*" hidden></div></div>'+
  '<label>Display name<input type="text" name="displayName" maxlength="36" autocomplete="nickname" placeholder="Your name" value="'+esc(data.profile?.name??"")+'"></label>'+button("‹ Wallet","wallet","screen-btn"),"Save profile",f=>{
   const name=String(f.get("displayName")??"").trim();
   const next={...data};
   if(name||photo)next.profile={name,photo};else delete next.profile;
   return save(next,"Profile saved");
 });
 const editor=$("editor"), file=$("profile-photo-file"), remove=$("remove-profile-photo"), submit=editor.querySelector('[type="submit"]');
 function show(){
  $("profile-photo-preview").innerHTML=profileAvatarImage(photo);
  remove.hidden=!photo;
 }
 $("choose-profile-photo").onclick=()=>file.click();
 remove.onclick=()=>{ticket++;photo=null;file.value="";submit.disabled=false;err("");show()};
 file.onchange=async()=>{
  const chosen=file.files[0];if(!chosen)return;
  const n=++ticket;file.value="";submit.disabled=true;err("");
  try{const next=await prepareAvatar(chosen);if(editor.isConnected&&n===ticket){photo=next;show()}}
  catch(e){if(editor.isConnected&&n===ticket)err(e.message)}
  finally{if(editor.isConnected&&n===ticket)submit.disabled=false}
 };
}
function walletAmount(amount){
 return walletPrivate?'<span aria-label="Amount hidden">••••</span>':esc(amount);
}
function walletAccounts(){
 if(!data.accounts.length)return nothing("No accounts yet");
 return '<div class="wallet-group">'+data.accounts.map(a=>{
  const expanded=a.id===walletExpanded, safe=esc(a.id), rows=expanded?ledger(a.id).slice(0,3):[];
  const body=rows.length?'<ul class="wallet-activity">'+rows.map(t=>'<li><span><b>'+esc(t.label)+'</b><small>'+esc(shortDate(t.date)+" · "+t.meta)+'</small></span><b class="wallet-amount">'+walletAmount(signed(t.amount))+'</b></li>').join("")+'</ul>':nothing("No activity yet");
  const mark=a.type==="Savings"?"M4 9h16v10H4zm4 0V7a4 4 0 0 1 8 0v2":a.type==="Investments"?"M4 19h16M6 15l4-4 3 2 5-6m-4 0h4v4":"M3.5 6.5h17v11h-17zM4 10h16m-13 4h4";
  return '<section class="wallet-account"><button type="button" class="wallet-account-row" data-act="wallet-account" data-id="'+safe+'" aria-expanded="'+expanded+'" aria-controls="wallet-activity-'+safe+'"><span class="wallet-account-icon">'+icon(mark)+'</span><span class="wallet-account-name"><b>'+esc(a.name)+'</b><small>'+esc(a.type)+'</small></span><span class="wallet-amount">'+walletAmount(balanceText(a.id))+'</span><span class="wallet-expand" aria-hidden="true">'+icon("m7 10 5 5 5-5")+'</span></button><div id="wallet-activity-'+safe+'" class="wallet-activity-wrap"'+(expanded?'':' hidden')+'>'+ (expanded?'<h3>Recent activity</h3>'+body:"")+'</div></section>';
 }).join("")+'</div>';
}
function walletRefresh(){
 const pane=$("wallet-pane"), toggle=$("wallet-privacy");
 if(!pane||!toggle)return;
 pane.dataset.private=String(walletPrivate);toggle.innerHTML=icon(walletPrivate?walletIcons.masked:walletIcons.eye);
 toggle.setAttribute("aria-label",walletPrivate?"Show amounts":"Hide amounts");
 $("wallet-accounts").innerHTML=walletAccounts();
}
function openWallet(){
 const wasOpen=sheet.open;
 open("Wallet",'<div id="wallet-pane" data-private="false">'+walletProfile()+'<div class="wallet-section-title">Accounts</div><div id="wallet-accounts"></div>'+(typeof cloudWalletLink==="function"?cloudWalletLink():"")+'</div>');
 const tools='<div class="wallet-tools"><button type="button" id="wallet-privacy" class="wallet-tool" data-act="wallet-privacy" aria-label="Hide amounts"></button><button type="button" class="wallet-tool" data-act="wallet-settings" aria-label="Settings">'+icon(walletIcons.settings)+'</button></div>';
 $("close").insertAdjacentHTML("beforebegin",tools);
 $("close").parentElement.classList.add("wallet-sheet-head");
 walletRefresh();
 if(wasOpen)$("wallet-privacy").focus({preventScroll:true});
 sheet.scrollTop=0;
}

let homeBreakdownView="income";
function homeBreakdownData(){
 const [a,b]=dates("month"), current=cashFlow(a,b,today());
 const due=data.bills.flatMap(bill=>{
  const d=bill.repeat==="monthly"?occurrenceAt(bill,monthsFrom(bill.date,b)):bill.date;
  return d&&d>=a&&d<=b&&!billPaid(bill,d)?[{label:bill.name,date:d,amount:bill.amount,detail:"Scheduled"}]:[];
 }).sort((l,r)=>l.date.localeCompare(r.date));
 return {flex:current.flex,other:current.other,paid:current.bill,due};
}
const homeBreakdownMeta={flex:["Amazon Flex","flex"],other:["Other income","other"],paid:["Bills paid","flex"],due:["Still due","other"]};
function homeBreakdown(){
 const billView=homeBreakdownView==="bills", figures=homeBreakdownData(), keys=billView?["paid","due"]:["flex","other"];
 const parts=keys.map(key=>({key,color:homeBreakdownMeta[key][1],value:sum(figures[key],x=>x.amount)})), total=sum(parts,x=>x.value);
 const controls='<div class="segments home-breakdown-switch" role="group" aria-label="Monthly breakdown views">'+[["income","Income"],["bills","Bills"]].map(([key,label])=>'<button type="button" data-act="home-breakdown-view" data-id="'+key+'" aria-pressed="'+(key===homeBreakdownView)+'">'+label+'</button>').join("")+'</div>';
 const plot='<div class="income-donut-plot home-breakdown-plot"><svg viewBox="0 0 150 150" aria-hidden="true"><circle class="income-donut-track" cx="75" cy="75" r="60"/>'+donutArcs(parts,"home-breakdown-detail")+'</svg><div class="income-donut-center"><span>'+ (billView?"Still due":"Income")+'</span><b>'+m(billView?parts[1].value:total)+'</b></div></div>';
 const legend='<div class="income-donut-legend home-breakdown-legend">'+parts.map(({key,color,value})=>'<button type="button" data-act="home-breakdown-detail" data-id="'+key+'"><i class="'+color+'" aria-hidden="true"></i><span>'+homeBreakdownMeta[key][0]+'</span><b>'+m(value)+'</b><span aria-hidden="true">›</span></button>').join("")+'</div>';
 return '<div class="home-chart-head"><h2 id="home-breakdown-title">Monthly breakdown</h2><span>'+esc(new Date().toLocaleDateString("en-US",{month:"long"}))+'</span></div>'+controls+'<div class="home-breakdown-body">'+plot+legend+'</div>';
}
function selectHomeBreakdown(key){
 if(!["income","bills"].includes(key))return;
 const card=$("home-breakdown");if(!card)return;
 homeBreakdownView=key;card.innerHTML=homeBreakdown();
 card.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
}
function homeBreakdownDetails(key){
 if(!Object.hasOwn(homeBreakdownMeta,key))return;
 const rows=homeBreakdownData()[key];
 const content=(key==="due"?rows:[...rows].sort((a,b)=>b.date.localeCompare(a.date))).map(x=>'<div class="item"><span class="itemcopy"><b>'+esc(x.label)+'</b><small>'+display(x.date)+' · '+esc(x.detail)+'</small></span><span class="amount">'+m(x.amount)+'</span></div>').join("");
 open(homeBreakdownMeta[key][0],'<p class="note">This month</p>'+(rows.length?'<div class="report-detail">'+content+'</div>':nothing("No entries this month")));
}

const dashboardSlideNames=["Last 7 days","7-day progress","This month"];
let dashboardSlide=0, dashboardProgressDate="";
function dashboardProgress(){
 const end=today(), start=shiftDate(end,-6), range=cashFlow(start,end);
 const days=Array.from({length:7},(_,i)=>{
  const day=shiftDate(start,i);
  return {day,pay:sum(range.incoming.filter(x=>x.date===day),x=>x.amount)};
 });
 const selected=days.find(x=>x.day===dashboardProgressDate)??days[6];
 const earned=days.filter(x=>x.pay>0).length;
 const dateLabel=new Date(selected.day+"T12:00:00").toLocaleDateString("en-US",{weekday:"long",month:"short",day:"numeric"});
 return '<div class="home-chart-head"><h2>7-day progress</h2></div>'+
  '<div class="dashboard-progress-summary"><strong>'+m(sum(days,x=>x.pay))+'</strong><small>Total income · Earned on '+earned+' of 7 days</small></div>'+
  '<div class="dashboard-progress" role="group" aria-label="Daily income">'+days.map(({day,pay,planned})=>{
   const label=new Date(day+"T12:00:00").toLocaleDateString("en-US",{weekday:"short"});
   return '<button type="button" data-act="dashboard-progress-day" data-id="'+day+'" aria-pressed="'+(day===selected.day)+'" aria-label="'+display(day)+', '+m(pay)+' income"><span class="dashboard-progress-segment'+(pay>0?' earned':'')+'" aria-hidden="true"></span><span>'+label+'</span></button>';
  }).join("")+'</div>'+
  '<div class="dashboard-progress-day" aria-live="polite"><span>'+dateLabel+'</span><b>'+m(selected.pay)+'</b></div>';
}
function dashboardMonth(){
 const month=monthFigures(0);
 return '<div class="home-chart-head"><h2>This month</h2></div>'+
  '<div class="dashboard-month-net"><small>'+esc(month.name)+' · Net cash flow</small><strong>'+signed(month.net)+'</strong></div>'+
  '<dl class="dashboard-month-totals"><div><dt>Money in</dt><dd>'+m(sum(month.incoming,x=>x.amount))+'</dd></div><div><dt>Money out</dt><dd>'+m(sum(month.outgoing,x=>x.amount))+'</dd></div></dl>'+
  button("View monthly breakdown","open-month","secondary dashboard-month-link");
}
function dashboardCarousel(){
 const contents=[homeTimeline(),dashboardProgress(),dashboardMonth()];
 const slides=contents.map((html,i)=>'<div class="dashboard-slide" role="group" aria-roledescription="slide" aria-label="'+dashboardSlideNames[i]+'"'+(i===dashboardSlide?'':' inert aria-hidden="true"')+'>'+
  (i===0?'<section id="home-chart" class="home-chart" data-act="home-activity-details" aria-labelledby="home-chart-title">'+html+'</section>':'<section class="home-chart"'+(i===1?' id="dashboard-progress-card"':'')+'>'+html+'</section>')+'</div>').join("");
 return '<section class="dashboard-carousel" aria-label="Dashboard activity" aria-roledescription="carousel"><div id="dashboard-track" class="dashboard-track" tabindex="0" aria-label="Swipe or use the arrow keys to switch activity cards">'+slides+'</div>'+
  '<div class="balance-dots dashboard-dots" aria-label="Switch activity card">'+dashboardSlideNames.map((name,i)=>'<button type="button" data-act="dashboard-slide" data-id="'+i+'" aria-label="Show '+name+'"'+(i===dashboardSlide?' aria-current="true"':'')+'><span></span></button>').join("")+'</div></section>';
}
function captureDashboard(){
 const track=$("dashboard-track");
 track.scrollLeft=track.clientWidth*dashboardSlide;
 track.addEventListener("scroll",()=>{
  if(!track.clientWidth)return;
  dashboardSlide=Math.min(dashboardSlideNames.length-1,Math.max(0,Math.round(track.scrollLeft/track.clientWidth)));
  for(const [i,slide] of [...track.children].entries()){
   slide.inert=i!==dashboardSlide;
   if(slide.inert)slide.setAttribute("aria-hidden","true");else slide.removeAttribute("aria-hidden");
  }
  for(const [i,dot] of track.parentElement.querySelectorAll(".dashboard-dots button").entries()){
   if(i===dashboardSlide)dot.setAttribute("aria-current","true");else dot.removeAttribute("aria-current");
  }
 },{passive:true});
 track.addEventListener("keydown",e=>{
  if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight")return;
  e.preventDefault();
  jumpDashboard(dashboardSlide+(e.key==="ArrowRight"?1:-1));
 });
}
function jumpDashboard(index){
 const track=$("dashboard-track");
 if(!track||!Number.isInteger(index)||index<0||index>=dashboardSlideNames.length)return;
 track.scrollTo({left:index*track.clientWidth,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
}
function home(){
 const [a,b]=dates("week"), week=inRange(a,b), d=today(), t=inRange(d,d), upcoming=billsOpen()[0];
 return walletAvatar()+'<div id="block-checkins" aria-live="polite"></div>'+dashboardCarousel()+paycheckCard()+balanceCard()+'<section id="home-breakdown" class="home-breakdown" aria-labelledby="home-breakdown-title">'+homeBreakdown()+'</section>'+section("Accounts",button("See all","accounts","smallaction"))+accountsList()+section("Budget",button("Open","budget","smallaction"))+'<div class="panel">'+(upcoming?item(esc(upcoming.bill.name),display(upcoming.due),m(upcoming.bill.amount),"bill",upcoming.bill.id,"◷"):item("Next bill","No bills scheduled","Add","newbill","","◷"))+'</div>'+section("Amazon Flex",button("Open","routes","smallaction"))+'<div class="panel flexgrid"><div><small>Today</small><b>'+m(sum(t,r=>r.pay))+'</b><small>'+hours(sum(t,r=>r.minutes))+'</small></div><div><small>This week</small><b>'+m(sum(week,r=>r.pay))+'</b><small>'+hours(sum(week,r=>r.minutes))+'</small></div></div>';
}
function segments(opts,current,act){return '<div class="segments" role="group">'+opts.map(([v,s])=>'<button type="button" aria-pressed="'+(v===current)+'" data-act="'+act+'" data-id="'+v+'">'+s+'</button>').join("")+'</div>'}
let routeHistoryView="list", routeCalendarOffset=0, routeFilter="all";
const routeFilterLabels={all:"All blocks",upcoming:"Upcoming",completed:"Completed"};
const scheduledInRange=(a,b)=>scheduledRoutes().filter(r=>r.date>=a&&r.date<=b);
function historyBlocks(a,b){
 const actual=routeFilter==="upcoming"?[]:inRange(a,b);
 const upcoming=routeFilter==="completed"?[]:scheduledInRange(routeFilter==="upcoming"&&a<today()?today():a,b);
 return [...actual,...upcoming.map(r=>({...r,scheduled:true}))].sort((x,y)=>y.date.localeCompare(x.date));
}
function lastRoutePeriod(mode,ignoreFilter=false){
 const last=!ignoreFilter&&routeFilter==="completed"?today():scheduledRoutes().at(-1)?.date??today();
 if(last<=today())return 0;
 const [start]=dates(mode);
 if(mode==="month")return (Number(last.slice(0,4))-Number(start.slice(0,4)))*12+Number(last.slice(5,7))-Number(start.slice(5,7));
 return Math.floor((Date.parse(last)-Date.parse(start))/604800000);
}
function routeBlockItems(blocks){
 let n=0;
 return [...blocks.filter(r=>!r.scheduled).reverse(),...blocks.filter(r=>r.scheduled)].map(r=>r.scheduled?
  item("Scheduled block",scheduledTime(r)+hours(r.minutes)+(r.date<today()?" · Not logged":""),m(r.pay),"scheduled-block",r.id,"◷"):
  item("Route #"+(++n),hours(r.minutes),m(r.pay),"route",r.id)).join("");
}
function routePeriodNav(label,step,older="older",newer="newer",limit=0){
 return '<div class="period route-period"><button type="button" class="secondary" data-act="'+older+'" aria-label="Previous period">‹</button><b>'+esc(label)+'</b><button type="button" '+(step>=limit?"disabled ":"")+'class="secondary" data-act="'+newer+'" aria-label="Next period">›</button></div>';
}
function routeCalendar(start,end,rows,agenda=false){
 const all=period==="all", [a,b,label]=all?dates("month",routeCalendarOffset):[start,end];
 const counts=new Map();
 for(const row of rows){
  const day=counts.get(row.date)??{completed:0,scheduled:0};
  day[row.scheduled?"scheduled":"completed"]++;
  counts.set(row.date,day);
 }
 const cells=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(day=>'<span class="route-calendar-weekday">'+day+'</span>');
 const first=new Date(a+"T12:00:00"), leading=(first.getDay()+6)%7;
 for(let i=0;i<leading;i++)cells.push('<span class="route-calendar-padding" aria-hidden="true"></span>');
 for(let day=a;day<=b;day=shiftDate(day,1)){
  const {completed=0,scheduled=0}=counts.get(day)??{}, count=completed+scheduled, number=Number(day.slice(-2));
  const detail=[completed?completed+" completed":"",scheduled?scheduled+" scheduled":""].filter(Boolean).join(", ");
  const marks=agenda?'<span class="agenda-marks" aria-hidden="true">'+(completed?'<i class="done">'+completed+'</i>':"")+(scheduled?'<i class="planned">'+scheduled+'</i>':"")+'</span>':count?'<small>'+count+'</small>':"";
  cells.push(count||agenda?'<button type="button" class="'+(count?"has-blocks ":"")+(!completed&&scheduled?"only-scheduled":"")+'" data-act="route-calendar-day" data-id="'+day+'" aria-label="'+display(day)+', '+(detail||"no blocks")+'"'+(day===today()?' aria-current="date"':"")+'><b>'+number+'</b>'+marks+'</button>':'<span class="route-calendar-empty">'+number+'</span>');
 }
 if(agenda)while((cells.length-7)%7)cells.push('<span class="route-calendar-padding" aria-hidden="true"></span>');
 return '<div class="panel route-calendar'+(agenda?' route-agenda':'')+'">'+(all?routePeriodNav(label,routeCalendarOffset,"route-calendar-older","route-calendar-newer",lastRoutePeriod("month")):"")+
  '<div class="route-calendar-grid" aria-label="'+(agenda?"Full month agenda":"Block calendar")+'">'+cells.join("")+'</div>'+
  (agenda?'<div class="agenda-key"><span><i class="done"></i>Completed</span><span><i class="planned"></i>Scheduled</span></div>':"")+'</div>';
}
function routesOptions(){
 const views=[["list","List view"],["calendar","Calendar view"],...(period==="month"?[["agenda","Agenda view"]]:[])];
 const options=(pairs,key,act)=>pairs.map(([id,name])=>'<button type="button" class="secondary route-option" aria-pressed="'+(id===key)+'" data-act="'+act+'" data-id="'+id+'"><span>'+name+'</span><span aria-hidden="true">'+(id===key?"✓":"")+'</span></button>').join("");
 open("Block options",'<div class="stack route-options"><h3>Show blocks</h3>'+options(Object.entries(routeFilterLabels),routeFilter,"route-filter")+'<h3>View</h3>'+options(views,routeHistoryView,"route-history-view")+'</div>');
}
function scheduledMetrics(rows){
 if(!rows.length)return "";
 return '<div class="route-scheduled-stats"><b>Scheduled</b><span>'+m(sum(rows,r=>r.pay))+' expected · '+hours(sum(rows,r=>r.minutes))+' · '+rows.length+' '+(rows.length===1?"block":"blocks")+'</span></div>';
}
function routeEstimate(completedPay,scheduled){
 if(!scheduled.length)return "";
 return '<div class="route-scheduled-stats route-estimate"><b>Total est.</b><strong>'+m(completedPay+sum(scheduled,r=>r.pay))+'</strong></div>';
}
let routeHistoryRange="", routeHistoryOpen=new Set();
function routeDayGroups(rows,rangeKey){
 const days=new Map();
 for(const r of rows){
  if(!days.has(r.date))days.set(r.date,[]);
  days.get(r.date).push(r);
 }
 const key=rangeKey+":"+(rows[0]?.date??"");
 if(routeHistoryRange!==key){routeHistoryRange=key;routeHistoryOpen=new Set(rows.length?[rows[0].date]:[]);}
 return [...days].map(([d,blocks])=>{
  const day=new Date(d+"T12:00:00").toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric",year:"numeric"});
  const logged=blocks.filter(r=>!r.scheduled), scheduled=blocks.filter(r=>r.scheduled);
  const total=m(sum(blocks,r=>r.pay)), payLabel=scheduled.length?(logged.length?"Total est.":"Expected"):"";
  const work=(logged.length?logged.length+' '+(logged.length===1?"block":"blocks")+' · '+hours(sum(logged,r=>r.minutes)):"")+
   (scheduled.length?(logged.length?" · ":"")+scheduled.length+" scheduled"+(logged.length?"":" · "+hours(sum(scheduled,r=>r.minutes))):"");
  const entries=routeBlockItems(blocks);
  return '<details class="route-day" data-route-day="'+d+'"'+(routeHistoryOpen.has(d)?" open":"")+'><summary><span><b>'+esc(day)+'</b><small>'+work+'</small></span><b class="route-day-pay">'+total+(payLabel?'<small>'+payLabel+'</small>':"")+'</b><span class="route-day-chevron" aria-hidden="true">'+icon("m7 10 5 5 5-5")+'</span></summary><div class="route-day-entries">'+entries+'</div></details>';
 }).join("");
}
function routeWeekChart(start,todayDate,weekly,scheduled){
 const days=Array.from({length:7},(_,i)=>{
  const day=shiftDate(start,i);
  return {day,pay:sum(weekly.filter(r=>r.date===day),r=>r.pay),planned:sum(scheduled.filter(r=>r.date===day),r=>r.pay)};
 });
 const peak=Math.max(1,...days.map(x=>x.pay+x.planned));
 return '<ul class="route-week-chart" aria-label="Daily pay for selected week">'+days.map(({day,pay,planned})=>{
  const name=new Date(day+"T12:00:00").toLocaleDateString("en-US",{weekday:"short"});
  const amount=m(pay), description=name+": "+amount+" earned"+(planned?", "+m(planned)+" expected":"");
  return '<li'+(day===todayDate?' class="is-today" aria-current="date"':'')+'><span class="route-chart-label">'+description+'</span><div class="route-chart-track" aria-hidden="true"><i style="--fill:'+(pay+planned)/peak*100+'%"></i><i class="route-chart-earned" style="--fill:'+pay/peak*100+'%"></i></div><b aria-hidden="true">'+name+'</b></li>';
 }).join("")+'</ul>';
}
let routeWeekOffset=0;
function weekTitle(){return routeWeekOffset===0?"This week":routeWeekOffset===-1?"Last week":"Week of "+shortDate(dates("week",routeWeekOffset)[0])}
function weekContents(){
 const [start,end]=dates("week",routeWeekOffset), d=today(), through=routeWeekOffset===0?d:end, weekly=inRange(start,through);
 const scheduled=scheduledInRange(start,end), pay=sum(weekly,r=>r.pay), minutes=sum(weekly,r=>r.minutes);
 const hourly=minutes>0?m(pay*60/minutes)+"/hr":"—";
 return section(weekTitle(),'<small aria-live="polite">'+shortDate(start)+' – '+shortDate(end)+'</small>')+
  '<div class="routes-week-card"><dl class="routes-metrics"><div><dt>Pay</dt><dd>'+m(pay)+'</dd></div><div><dt>Hours</dt><dd>'+hours(minutes)+'</dd></div><div><dt>Blocks</dt><dd>'+weekly.length+'</dd></div></dl>'+
  scheduledMetrics(scheduled)+routeEstimate(pay,scheduled)+routeWeekChart(start,d,weekly,scheduled)+'<div class="route-week-footer"><div class="route-week-rate"><small>Avg hourly pay</small><strong>'+hourly+'</strong></div>'+button('View week details <span aria-hidden="true">›</span>',"route-week-details","route-week-details")+'</div></div>';
}
function bindRouteWeek(){
 const week=view.querySelector(".routes-week");if(!week)return;
 let gesture=null;
 function move(step){
  if(routeWeekOffset+step>lastRoutePeriod("week",true))return;
  routeWeekOffset+=step;
  const animate=!window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const chartBars=".route-chart-track i";
  const figures=".sectionhead h2,.sectionhead small,.routes-metrics dd,.route-week-rate strong";
  const oldHeights=animate?Array.from(week.querySelectorAll(chartBars),bar=>getComputedStyle(bar).height):[];
  const oldFigures=animate?Array.from(week.querySelectorAll(figures),el=>el.textContent):[];
  week.setAttribute("aria-label",weekTitle());
  week.innerHTML=weekContents();
  if(!animate)return;
  // Begin each bar at its on-screen height, including halfway through a fast second swipe.
  week.querySelectorAll(chartBars).forEach((bar,i)=>{
   const height=getComputedStyle(bar).height;
   if(height!==oldHeights[i])bar.animate([{height:oldHeights[i]},{height}],{duration:220,easing:"cubic-bezier(.2,.7,.25,1)"});
  });
  week.querySelectorAll(".route-week-chart li").forEach((tile,i)=>{
   const order=step<0?6-i:i;
   tile.animate([{opacity:.72,transform:"translateY(2px)"},{opacity:1,transform:"translateY(0)"}],
    {duration:165,delay:order*9,easing:"ease-out",fill:"backwards"});
  });
  week.querySelectorAll(figures).forEach((el,i)=>{
   if(el.textContent!==oldFigures[i])el.animate([{opacity:.68},{opacity:1}],{duration:160,easing:"ease-out"});
  });
 }
 week.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||e.target.closest("button")){gesture=null;return}
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY};
  week.setPointerCapture(e.pointerId);
 };
 week.onpointercancel=week.onlostpointercapture=()=>{gesture=null};
 week.onpointerup=e=>{
  if(!gesture||e.pointerId!==gesture.id)return;
  const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;gesture=null;
  if(Math.abs(dx)>=40&&Math.abs(dx)>Math.abs(dy)*1.5)move(dx>0?-1:1);
 };
 week.onkeydown=e=>{
  if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();move(e.key==="ArrowLeft"?-1:1)}
 };
}
function scheduledRoutes(){
 return (data.scheduled??[]).slice().sort((a,b)=>a.date.localeCompare(b.date)||(a.startTime??"").localeCompare(b.startTime??""));
}
function scheduledStart(r){
 if(!validStartTime(r.startTime))return NaN;
 const d=new Date(r.date+"T"+r.startTime+":00"), [h,m]=r.startTime.split(":").map(Number);
 return d.getHours()===h&&d.getMinutes()===m?d.getTime():NaN;
}
const scheduledTime=r=>Number.isFinite(scheduledStart(r))?new Date(scheduledStart(r)).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"})+" · ":"";
const blockCheckinAt=r=>scheduledStart(r)+(r.minutes+1)*60000;
const blockCheckinSnoozes=new Map();
let blockCheckinTimer;
function refreshBlockCheckins(){
 clearTimeout(blockCheckinTimer);
 const slot=$("block-checkins");
 if(!slot||document.body.dataset.auth!=="unlocked")return;
 const now=Date.now(), due=[], future=[];
 for(const r of scheduledRoutes()){
  const when=Math.max(blockCheckinAt(r),blockCheckinSnoozes.get(r.id)??0);
  if(!Number.isFinite(when))continue;
  if(when<=now)due.push(r);else future.push(when);
 }
 const markup=due.map(r=>{
  const info=shortDate(r.date)+' · '+scheduledTime(r)+hours(r.minutes)+' · '+m(r.pay);
  return '<section class="home-chart block-checkin" aria-label="Block check-in"><div><h2>Did you finish this block?</h2><small>'+info+'</small></div>'+
   '<div class="checkin-actions">'+button('<span aria-hidden="true">×</span> Not finished',"checkin-no","checkin-no",r.id)+
   button('<span aria-hidden="true">✓</span> Completed',"complete-block","checkin-yes",r.id)+'</div></section>';
 }).join("");
 if(slot.checkinMarkup!==markup){slot.checkinMarkup=markup;slot.innerHTML=markup;}
 if(future.length)blockCheckinTimer=setTimeout(refreshBlockCheckins,Math.max(1,Math.min(2147483647,Math.min(...future)-now)));
}
function blockNotFinished(id){
 if(!(data.scheduled??[]).some(r=>r.id===id))return;
 open("Block not finished?",'<div class="stack">'+button("Still working","checkin-later","primary",id)+button("Didn’t do it","cancel-scheduled","secondary",id)+'</div>');
}
function upcomingRoutes(){
 const rows=scheduledRoutes();
 return '<section class="routes-upcoming" aria-label="Upcoming blocks">'+section("Upcoming blocks")+
  (rows.length?'<div class="panel">'+rows.map(r=>item(shortDate(r.date),scheduledTime(r)+hours(r.minutes)+(r.date<today()?" · Not logged":" · Scheduled"),m(r.pay),"scheduled-block",r.id,"◷")).join("")+'</div>':nothing("No scheduled blocks"))+'</section>';
}
const blockRate=(pay,minutes)=>Number.isFinite(pay)&&minutes>0?m(pay*60/minutes)+"/hr":"—";
function scheduledBlock(id){
 const r=(data.scheduled??[]).find(x=>x.id===id);if(!r)return;
 open("Scheduled block",'<div class="scheduled-summary"><strong>'+m(r.pay)+'</strong><span>'+display(r.date)+' · '+scheduledTime(r)+hours(r.minutes)+'</span><span>Estimated hourly pay · '+blockRate(r.pay,r.minutes)+'</span></div><div class="stack">'+
  (r.date<=today()?button("Log as completed","complete-block","primary",id):"")+
  button("Edit schedule","edit-scheduled","secondary",id)+button("Cancel scheduled block","cancel-scheduled","screen-btn danger",id)+'</div>');
}
const routeSlideNames=["Today","Next block","Flex earnings summary"];
let routeSlide=0, routeSummaryPeriod="month";
function routeSummarySlide(){
 const weekly=routeSummaryPeriod==="week", [a,b]=dates(routeSummaryPeriod);
 const earned=sum(inRange(a,today()<b?today():b),r=>r.pay);
 const expected=sum(scheduledInRange(a,b),r=>r.pay);
 return '<div class="route-summary-head"><h2>'+(weekly?"This week":"This month")+'</h2>'+segments([["week","Week"],["month","Month"]],routeSummaryPeriod,"routes-summary-period")+'</div>'+
  '<dl class="route-summary-totals"><div><dt>Flex pay earned</dt><dd>'+m(earned)+'</dd></div><div><dt>Total est.</dt><dd>'+m(earned+expected)+'</dd></div></dl>';
}
function nextBlockSlide(d){
 const next=scheduledRoutes().filter(r=>r.date>=d&&(!Number.isFinite(scheduledStart(r))||scheduledStart(r)>=Date.now()))
  .sort((a,b)=>a.date.localeCompare(b.date)||(a.startTime??"99:99").localeCompare(b.startTime??"99:99"))[0];
 return '<h2>Next block</h2>'+(next?
  '<div class="routes-pay route-next-pay">'+m(next.pay)+'</div><div class="routes-today-hours route-next-info">'+shortDate(next.date)+' · '+(scheduledTime(next)||"Time not set · ")+hours(next.minutes)+' · '+blockRate(next.pay,next.minutes)+'</div>'+
  button('Block details <span aria-hidden="true">›</span>',"scheduled-block","route-slide-details",next.id):
  '<p class="routes-today-hours route-empty-slide">No upcoming blocks scheduled.</p>');
}
function routeDaySnapshot(d,daily=inRange(d,d)){
 const planned=scheduledInRange(d,d).sort((a,b)=>(a.startTime??"99:99").localeCompare(b.startTime??"99:99"));
 const earned=sum(daily,r=>r.pay),expected=sum(planned,r=>r.pay);
 return {d,daily,planned,earned,expected,total:earned+expected,worked:sum(daily,r=>r.minutes),scheduledMinutes:sum(planned,r=>r.minutes)};
}
function routeDayDetails(d){
 if(!okDate(d))return;
 const z=routeDaySnapshot(d), split=z.total?z.earned/z.total*100:0;
 const info=(label,pay,minutes,count,kind)=>'<div class="route-day-figure"><span><i class="'+kind+'" aria-hidden="true"></i>'+label+'</span><b>'+m(pay)+'</b><small>'+hours(minutes)+' · '+count+' '+(count===1?"block":"blocks")+'</small></div>';
 const sectionRows=(rows,isScheduled)=>rows.length?'<div class="route-day-detail-list">'+rows.map((r,i)=>item(
  isScheduled?"Scheduled block":"Block "+(i+1),(isScheduled?(scheduledTime(r)||"Time not set · "):"")+hours(r.minutes)+" · "+blockRate(r.pay,r.minutes),
  m(r.pay),isScheduled?"scheduled-block":"route",r.id,isScheduled?"◷":"✓")).join("")+'</div>':nothing(isScheduled?"No blocks scheduled":"No blocks logged");
 open(d===today()?"Today’s blocks":"Day details",
  '<section class="route-day-overview" aria-label="Daily earnings breakdown"><time datetime="'+d+'">'+display(d)+'</time><small>'+
   (z.planned.length?"Total estimated":"Total earned")+'</small><strong>'+m(z.total)+'</strong>'+
  '<div class="route-day-split'+(z.total?"":" is-empty")+'" aria-hidden="true"><span style="width:'+split+'%"></span></div>'+
  '<div class="route-day-figures">'+info("Earned",z.earned,z.worked,z.daily.length,"earned")+info("Scheduled",z.expected,z.scheduledMinutes,z.planned.length,"scheduled")+'</div></section>'+
  '<section class="route-day-detail-section">'+section("Completed")+sectionRows(z.daily.slice().reverse(),false)+'</section>'+
  '<section class="route-day-detail-section">'+section("Scheduled")+sectionRows(z.planned,true)+'</section>');
}
function routesCarousel(d,daily){
 const dayLabel=new Date(d+"T12:00:00").toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"});
 const z=routeDaySnapshot(d,daily);
 const todaySlide='<div class="routes-today-top"><h2>Today’s earnings</h2><time datetime="'+d+'">'+dayLabel+'</time></div>'+
  '<div class="routes-pay">'+m(z.total)+'</div><span class="routes-today-total-label">'+(z.planned.length?"Total estimated":"Total earned")+'</span>'+
  '<div class="routes-today-foot"><span><b>'+m(z.earned)+'</b> earned · '+hours(z.worked)+' worked</span><span>Day details <span aria-hidden="true">›</span></span></div>'+
  '<button type="button" class="routes-today-open" data-act="routes-day-details" data-id="'+d+'" aria-label="Day details for today’s blocks" aria-haspopup="dialog"></button>';
 const slides=[todaySlide,nextBlockSlide(d),routeSummarySlide()].map((html,i)=>
  '<div class="dashboard-slide routes-hero-slide" role="group" aria-roledescription="slide" aria-label="'+routeSlideNames[i]+'"'+(i===routeSlide?"":' inert aria-hidden="true"')+
  '><div class="routes-today'+(i===0?" is-day-overview":"")+'"'+(i===2?' id="routes-summary-slide"':"")+'>'+html+'</div></div>').join("");
 return '<section class="routes-hero" aria-label="Routes highlights" aria-roledescription="carousel">'+
  '<div id="routes-hero-track" class="dashboard-track" tabindex="0" aria-label="Swipe or use the arrow keys to switch Routes cards">'+slides+'</div>'+
  '<div class="routes-hero-dots" role="group" aria-label="Select Routes card">'+routeSlideNames.map((name,i)=>'<button type="button" data-act="routes-slide" data-id="'+i+'" aria-label="Show '+name+'"'+(i===routeSlide?' aria-current="true"':"")+'><span aria-hidden="true"></span></button>').join("")+'</div></section>';
}
function jumpRoutesSlide(index){
 const track=$("routes-hero-track");
 if(!track||!Number.isInteger(index)||index<0||index>=routeSlideNames.length)return;
 track.scrollTo({left:track.clientWidth*index,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
}
function bindRoutesSlides(){
 const track=$("routes-hero-track");if(!track)return;
 track.scrollLeft=track.clientWidth*routeSlide;
 track.addEventListener("scroll",()=>{
  if(!track.clientWidth)return;
  const current=Math.max(0,Math.min(routeSlideNames.length-1,Math.round(track.scrollLeft/track.clientWidth)));
  if(current===routeSlide)return;
  if(track.children[routeSlide]?.contains(document.activeElement))track.focus({preventScroll:true});
  routeSlide=current;
  [...track.children].forEach((slide,i)=>{
   slide.inert=i!==current;
   if(slide.inert)slide.setAttribute("aria-hidden","true");else slide.removeAttribute("aria-hidden");
  });
  track.parentElement.querySelectorAll(".routes-hero-dots button").forEach((dot,i)=>{
   if(i===current)dot.setAttribute("aria-current","true");else dot.removeAttribute("aria-current");
  });
 },{passive:true});
 track.addEventListener("keydown",e=>{
  if(e.target!==track||!["ArrowLeft","ArrowRight"].includes(e.key))return;
  e.preventDefault();jumpRoutesSlide(routeSlide+(e.key==="ArrowRight"?1:-1));
 });
}
function routes(){
 const history=routeMode==="history", next=history?"recent":"history";
 const title=heading("Routes",button(history?"Overview":"History","route-mode","title-action routes-switch",next));
 if(!history){
  const d=today(), daily=inRange(d,d);
  const entries=daily.slice().reverse().map((r,i)=>item("Route #"+(i+1),hours(r.minutes),m(r.pay),"route",r.id,"↗")).join("");
  return title+routesCarousel(d,daily)+
   '<div class="route-log-actions">'+button("+ Log a block","route","primary routes-log")+button("Schedule block","schedule-block","secondary routes-log")+'</div>'+upcomingRoutes()+
   '<section class="routes-week" aria-label="'+weekTitle()+'" tabindex="0">'+weekContents()+'</section>'+
   '<section class="routes-blocks" aria-label="Today’s blocks">'+section("Today’s blocks")+
   (entries?'<div class="panel">'+entries+'</div>':nothing("No blocks logged today"))+'</section>';
 }
 const [a,b,when]=dates(period,offset),rows=historyBlocks(a,b),logged=rows.filter(r=>!r.scheduled),scheduled=rows.filter(r=>r.scheduled);
 const weekLabel=period==="week"?(a.slice(0,4)===b.slice(0,4)?shortDate(a):display(a))+" – "+display(b):when;
 const controls=segments([["week","Week"],["month","Month"],["all","All time"]],period,"period")+
  (period==="all"?'<div class="route-all-label"><b>All time</b></div>':routePeriodNav(weekLabel,offset,"older","newer",lastRoutePeriod(period)));
 const stats=(routeFilter!=="upcoming"?'<dl class="routes-metrics route-history-totals"><div><dt>Pay</dt><dd>'+m(sum(logged,r=>r.pay))+'</dd></div><div><dt>Hours</dt><dd>'+hours(sum(logged,r=>r.minutes))+'</dd></div><div><dt>Blocks</dt><dd>'+logged.length+'</dd></div></dl>':"")+scheduledMetrics(scheduled)+routeEstimate(sum(inRange(a,b),r=>r.pay),scheduledInRange(a,b));
 const agenda=routeHistoryView==="agenda"&&period==="month";
 const switcher='<button type="button" class="secondary route-view-switch" data-act="routes-options" aria-haspopup="dialog">View &amp; filter</button>';
 const blocks=agenda||routeHistoryView==="calendar"?routeCalendar(a,b,rows,agenda):rows.length?'<div class="route-day-groups">'+routeDayGroups(rows,a+":"+b+":"+routeFilter)+'</div>':nothing("No "+(routeFilter==="upcoming"?"scheduled ":"")+"blocks in this period");
 const filter=routeFilter!=="all"?'<p class="route-active-filter">Showing '+routeFilterLabels[routeFilter].toLowerCase()+' blocks</p>':"";
 return title+'<div class="routes-history-controls">'+controls+stats+'</div><section class="routes-history" aria-label="Selected period">'+section("Blocks",switcher)+filter+blocks+'</section>';
}
function cashFlow(start,end,finish=end){
 const inPeriod=x=>x.date>=start&&x.date<=finish;
 // Imported history contributes to earnings, not to any account’s balance.
 const flex=data.routes.filter(inPeriod).map(r=>({date:r.date,label:"Amazon Flex",amount:r.pay,detail:r.account?label(r.account):"No balance change"}));
 const other=[];
 for(const p of data.plans)if(p.kind==="income"&&inPeriod(p)){
  const row={date:p.date,label:p.source,amount:p.amount,detail:p.direct?"Split across accounts":label(p.from)};
  (isFlexSource(p.source)?flex:other).push(row);
 }
 const expenses=data.tx.filter(t=>inPeriod(t)&&!t.to&&t.amount<0&&(t.type?t.type!=="adjustment":t.bill||t.label!=="Balance correction"));
 const txRows=items=>items.map(t=>({date:t.date,label:t.label,amount:-t.amount,detail:label(t.account)}));
 const bill=txRows(expenses.filter(t=>t.bill||t.type==="bill")), spending=txRows(expenses.filter(t=>!t.bill&&t.type!=="bill"));
 const incoming=[...flex,...other], outgoing=[...bill,...spending];
 return {start,end,finish,flex,other,bill,spending,incoming,outgoing,net:sum(incoming,x=>x.amount)-sum(outgoing,x=>x.amount)};
}
function monthFigures(step){const [a,b,name]=dates("month",step);return {...cashFlow(a,b,step===0?today():b),name}}
function forecast(fig){
 const previous=new Date(fig.start+"T12:00:00");previous.setDate(previous.getDate()-1);
 const prior=date(previous), due=data.bills.map(b=>({b,next:billDue(b),count:owedThrough(b,fig.end),late:owedThrough(b,prior)})).filter(x=>x.count>0).sort((a,b)=>(a.next??"9999").localeCompare(b.next??"9999"));
 const reserve=sum(due,x=>x.count*x.b.amount);
 const cashAccounts=data.accounts.filter(a=>a.type==="Checking"||a.type==="Cash"), total=cashAccounts.length&&cashAccounts.every(a=>a.opening!==null)?sum(cashAccounts,a=>balance(a.id)):null;
 return {due,reserve,total,left:total===null?null:total-reserve};
}
const totals={incoming:"Money in",outgoing:"Money out",flex:"Flex pay",other:"Other income",bill:"Bills paid",spending:"Other spending"};
const totalButton=(key,total)=>'<button type="button" class="smallaction" data-act="month-detail" data-id="'+key+'" aria-label="'+totals[key]+': '+m(total)+'">'+m(total)+' <span aria-hidden="true">›</span></button>';
const periodAmount=(name,rows,key)=>item(name,"",m(sum(rows,x=>x.amount)),"month-detail",key);
function changeMonth(step,focus=""){
 const n=monthOffset+step;if(n>0||n< -1200)return;monthOffset=n;render();
 if(focus)view.querySelector('[data-act="'+focus+'"]')?.focus({preventScroll:true});
}
function bindMonthSwipe(){
 const controls=view.querySelector(".month-controls");let start;
 controls?.addEventListener("touchstart",e=>{if(e.touches.length!==1){start=null;return;}const t=e.touches[0];start=[t.clientX,t.clientY];},{passive:true});
 controls?.addEventListener("touchend",e=>{if(!start||!e.changedTouches.length)return;const t=e.changedTouches[0],dx=t.clientX-start[0],dy=t.clientY-start[1];start=null;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.5)changeMonth(dx>0?-1:1);},{passive:true});
 controls?.addEventListener("touchcancel",()=>{start=null;},{passive:true});
}
function monthly(){
 const z=monthFigures(monthOffset), w=monthOffset===0?forecast(z):null;
 const controls='<div class="line month-controls"><button type="button" class="secondary" data-act="month-older" aria-label="Previous month">‹</button><b>'+esc(z.name)+'</b><button type="button" class="secondary" data-act="month-newer" aria-label="Next month" '+(monthOffset===0?"disabled":"")+'>›</button></div>';
 const cash=w?section("Cash after bills")+'<div class="panel forecast-panel"><div class="line forecast-main"><div><b>'+ (w.left===null?"—":m(w.left))+'</b><small>'+(w.left===null?"Set a checking or cash balance":"Checking and cash, minus unpaid bills")+'</small></div></div>'+item("Unpaid bills","Through "+display(z.end),m(w.reserve),"month-detail","unpaid")+'</div>':"";
 return button(monthBack==="home"?"‹ Home":"‹ Budget","close-month","toplink")+heading("Monthly money")+controls+
 '<section class="hero month-net"><div class="eyebrow">'+(monthOffset===0?"Net this month":"Net for the month")+'</div><div class="big">'+signed(z.net)+'</div><small>Income minus spending</small></section>'+
 '<div class="month-group">'+section("Money in",totalButton("incoming",sum(z.incoming,x=>x.amount)))+'<div class="panel">'+periodAmount("Flex pay",z.flex,"flex")+periodAmount("Other income",z.other,"other")+'</div></div>'+
 '<div class="month-group">'+section("Money out",totalButton("outgoing",sum(z.outgoing,x=>x.amount)))+'<div class="panel">'+periodAmount("Bills paid",z.bill,"bill")+periodAmount("Other spending",z.spending,"spending")+'</div></div>'+cash;
}
function monthDetails(id){
 const z=monthFigures(monthOffset);let title,rows;
 if(id==="unpaid"&&monthOffset===0){title="Unpaid bills";rows=forecast(z).due.map(({b,next,count,late})=>({label:b.name,date:next,amount:b.amount*count,detail:[count>1?count+" unpaid":"",late?late+" overdue":""].filter(Boolean).join(" · ")}))}
 else if(Object.hasOwn(totals,id)){title=totals[id];rows=[...z[id]].sort((a,b)=>b.date.localeCompare(a.date))}
 else return;
 open(esc(title),rows.length?'<div class="month-detail">'+rows.map(r=>'<div class="item">'+(z.spending.includes(r)?glyph(expenseIcon(r.label)):'')+'<span class="itemcopy"><b>'+esc(r.label)+'</b><small>'+[r.date?display(r.date):"",r.detail?esc(r.detail):""].filter(Boolean).join(" · ")+'</small></span><span class="amount">'+m(r.amount)+'</span></div>').join("")+'</div>':nothing("No entries"));
}
const reportPeriods=[["week","Week"],["month","Month"],["quarter","Quarter"],["year","Year"]];
const shortDate=s=>new Date(s+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric"});
function shiftDate(s,n){const d=new Date(s+"T12:00:00");d.setDate(d.getDate()+n);return date(d)}
function reportBounds(step){
 const d=new Date(),y=d.getFullYear(),mo=d.getMonth();
 let a,b,name;
 if(reportPeriod==="week"){[a,b]=dates("week",step);name=shortDate(a)}
 else if(reportPeriod==="month"){[a,b]=dates("month",step);name=new Date(a+"T12:00:00").toLocaleDateString("en-US",{month:"short"})}
 else if(reportPeriod==="quarter"){const start=new Date(y,Math.floor(mo/3)*3+step*3,1);a=date(start);b=date(new Date(start.getFullYear(),start.getMonth()+3,0));name="Q"+(Math.floor(start.getMonth()/3)+1)+" ’"+String(start.getFullYear()).slice(-2)}
 else{a=date(new Date(y+step,0,1));b=date(new Date(y+step,11,31));name=String(y+step)}
 return {a,b,name,finish:step===0?today():b};
}
const reportRange=x=>shortDate(x.a)+" – "+display(x.b);
function reportData(step){const d=reportBounds(step);return {...d,...cashFlow(d.a,d.b,d.finish)}}
function reportCompare(z){
 const prev=reportBounds(-1),days=Math.round((Date.parse(z.finish)-Date.parse(z.a))/86400000);
 const asOf=shiftDate(prev.a,days);return cashFlow(prev.a,prev.b,asOf<prev.b?asOf:prev.b);
}
function rail(columns){
 const incomingOnly=reportView==="income", max=Math.max(1,...columns.map(c=>Math.max(c.up,incomingOnly?0:c.down)));
 return '<div class="report-rail" id="report-rail" role="group" aria-label="Select a reporting period">'+columns.map(c=>{
  const inHeight=Math.round(c.up*100/max),outHeight=Math.round(c.down*100/max),tag=reportRange(c)+", income "+m(c.up)+(incomingOnly?"":", spending "+m(c.down));
  return '<button type="button" class="report-barcell" data-act="report-select" data-id="'+c.step+'" aria-label="'+esc(tag)+'" aria-pressed="'+(c.step===reportOffset)+'"><span class="report-bars" aria-hidden="true"><i class="report-in" style="--ht:'+inHeight+'%"></i>'+(incomingOnly?"":'<i class="report-out" style="--ht:'+outHeight+'%"></i>')+'</span><span class="report-barlabel">'+esc(c.name)+'</span></button>';
 }).join("")+'</div><div class="report-legend"><span><i class="report-in"></i>Income</span>'+(incomingOnly?"":'<span><i class="report-out"></i>Total Spend</span>')+'</div>';
}
function bindReportChart(){const r=$("report-rail");if(!r)return;r.scrollLeft=Number.isFinite(reportScroll)?reportScroll:r.scrollWidth}
const rIcons={income:"M7 7h10l-2 3 3 5a3 3 0 0 1-2.5 4h-7a3 3 0 0 1-2.5-4l3-5-2-3zm5 5v5m-1.6-2.5h3.2",spend:"M4 7h16v10H4zM8 11h.01M16 13h.01M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0z",net:"M5 12a7 7 0 1 0 14 0 7 7 0 0 0-14 0zm4-1.5h6m-6 3h6",budget:"M5 5h14v14H5zM9 9h2m-1-1v2m3 0h3m-6 4h.01m4 0h2m-2 2h2"};
function rRow(title,amount,action,id="",which="income",sub="",tail="›"){
 return button('<span class="report-row-icon">'+icon(rIcons[which]??rIcons.income)+'</span><span class="report-row-copy"><b>'+esc(title)+'</b>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</span><span class="report-row-value">'+amount+'</span><span class="report-row-tail" aria-hidden="true">'+tail+'</span>',action,"report-row",id);
}
function reportBillOverview(z){
 const prev=shiftDate(z.a,-1),todayStr=today(), recent=data.bills.map(b=>({b,next:billDue(b),count:owedThrough(b,z.b)-owedThrough(b,prev)})).filter(x=>x.count>0);
 const overdue=data.bills.map(b=>({b,count:owedThrough(b,shiftDate(todayStr,-1)),due:billDue(b)})).filter(x=>x.count>0);
 const days=Array.from({length:7},(_,i)=>shiftDate(todayStr,i)), until=days.at(-1),soon=[];
 for(const b of data.bills){
  if(b.repeat!=="monthly"){if(b.date>=todayStr&&b.date<=until&&!billPaid(b))soon.push({b,d:b.date});continue;}
  const paid=paymentsFor(b), start=Math.max(0,monthsFrom(b.date,todayStr)), end=monthsFrom(b.date,until);
  for(let i=start;i<=end;i++){const d=occurrenceAt(b,i);if(d&&d>=todayStr&&d<=until&&!paid.has(d))soon.push({b,d})}
 }
 soon.sort((x,y)=>x.d.localeCompare(y.d));
 const calendar='<div class="report-days" aria-label="Next seven days">'+days.map((d,i)=>{const time=new Date(d+"T12:00:00"),num=soon.filter(x=>x.d===d).length;return '<span class="'+(i===0?"is-today":"")+'" aria-label="'+display(d)+(num?", "+num+" bills due":"")+'"><small>'+time.toLocaleDateString("en-US",{weekday:"short"})+'</small><b>'+Number(d.slice(-2))+'</b><i '+(num?"":'class="off"')+'></i></span>'}).join("")+'</div>';
 const pastDue=overdue.length?'<div class="panel report-list">'+overdue.map(({b,count,due})=>item(esc(b.name),display(due)+(count>1?" · "+count+" unpaid":""),m(b.amount*count),"bill",b.id,"!")).join("")+'</div>':"";
 return section("Bills")+'<div class="report-group">'+rRow("Paid in period",m(sum(z.bill,x=>x.amount)),"report-detail","bill","spend")+rRow("Still due in period",m(sum(recent,x=>x.b.amount*x.count)),"report-detail","unpaid","spend")+'</div><div class="panel report-coming"><div class="line"><h2>Coming up</h2><b>'+m(sum(soon,x=>x.b.amount))+'</b></div><small>'+soon.length+' '+(soon.length===1?"bill":"bills")+' in the next 7 days</small>'+calendar+(soon.length?soon.map(({b,d})=>item(esc(b.name),shortDate(d),m(b.amount),"bill",b.id)).join(""):"")+'</div>'+(pastDue?section("Overdue now")+pastDue:"");
}
function reportAccounts(z){
 return section("Accounts")+'<div class="report-caption">Current balance · logged change for the selected period</div>'+(data.accounts.length?'<div class="panel report-list">'+data.accounts.map(a=>{
  const change=sum(ledger(a.id).filter(t=>t.date>=z.a&&t.date<=z.finish),t=>t.amount);
  return item(esc(a.name),signed(change)+" in period",balanceText(a.id),"account",a.id,a.type==="Savings"?"◎":"$");
 }).join("")+netWorthRow()+'</div>':nothing("No accounts yet"));
}
function reportFlex(z){
 const rows=inRange(z.a,z.finish),pay=sum(rows,r=>r.pay);
 return section("Flex",button("View blocks","report-detail","smallaction","routes"))+'<div class="panel report-flex"><div><small>Pay</small><b>'+m(pay)+'</b></div><div><small>Hours</small><b>'+hours(sum(rows,r=>r.minutes))+'</b></div><div><small>Blocks</small><b>'+rows.length+'</b></div></div>';
}
function donutArcs(parts,action){
 const total=sum(parts,x=>x.value), showParts=parts.filter(x=>x.value>0);
 let start=0;
 return showParts.map(({key,color,value})=>{
  const portion=100*value/total, gap=showParts.length>1?Math.min(1.1,portion/4):0, offset=-(start+gap/2);start+=portion;
  return '<circle class="income-donut-arc '+(color??key)+'" cx="75" cy="75" r="60" pathLength="100" transform="rotate(-90 75 75)" stroke-dasharray="'+(portion-gap)+' '+(100-portion+gap)+'" stroke-dashoffset="'+offset+'" data-act="'+action+'" data-id="'+key+'"/>';
 }).join("");
}
function incomeDonut(z){
 const parts=[{key:"flex",title:"Amazon Flex",value:sum(z.flex,x=>x.amount)},{key:"other",title:"Other income",value:sum(z.other,x=>x.amount)}];
 const total=sum(parts,x=>x.value),arcs=donutArcs(parts,"report-detail");
 const legend=parts.map(({key,title,value})=>'<button type="button" data-act="report-detail" data-id="'+key+'"><i class="'+key+'" aria-hidden="true"></i><span>'+title+'<small>'+(total?Math.round(value*100/total)+"%":"—")+'</small></span><b>'+m(value)+'</b><span aria-hidden="true">›</span></button>').join("");
 return '<section class="income-donut" aria-labelledby="income-breakdown-title"><h2 id="income-breakdown-title">Income breakdown</h2><div class="income-donut-plot"><svg viewBox="0 0 150 150" aria-hidden="true"><circle class="income-donut-track" cx="75" cy="75" r="60"/>'+arcs+'</svg><div class="income-donut-center"><span>Total income</span><b>'+m(total)+'</b></div></div><div class="income-donut-legend">'+legend+'</div></section>';
}

// Read-only forecast: recorded cash flow and scheduled occurrences stay separate.
function analyticsProjection(bounds, asOf=today()){
 const {a,b}=bounds, actual=cashFlow(a,b,asOf<b?asOf:b);
 const expected=[], due=[], p=data.paycheck;
 if(p){
  const confirmed=new Set(data.plans.filter(x=>x.kind==="income"&&x.date<=asOf).map(x=>x.id));
  for(let i=Math.max(0,paycheckIndex(p,shiftDate(a,-1))+1);;i++){
   const when=paycheckOccurrence(p,i);
   if(!when||when>b)break;
   if(!confirmed.has(paycheckId(p,when)))expected.push({label:p.name,date:when,amount:p.estimate});
  }
 }
 for(const bill of data.bills){
  const paid=paymentsFor(bill);
  const add=when=>{if(when&&when>=a&&when<=b&&!paid.has(when))due.push({label:bill.name,date:when,amount:bill.amount});};
  if(bill.repeat!=="monthly")add(bill.date);
  else for(let i=Math.max(0,monthsFrom(bill.date,a));i<=monthsFrom(bill.date,b);i++)add(occurrenceAt(bill,i));
 }
 due.sort((x,y)=>x.date.localeCompare(y.date));
 const received=sum(actual.incoming,x=>x.amount), anticipated=sum(expected,x=>x.amount);
 const paid=sum(actual.bill,x=>x.amount), outstanding=sum(due,x=>x.amount);
 const scheduled=(data.scheduled??[]).filter(r=>r.date>=a&&r.date<=b).slice().sort((x,y)=>x.date.localeCompare(y.date));
 const flexEstimate=sum(scheduled,r=>r.pay),income=received+anticipated+flexEstimate;
 return {received,anticipated,paid,outstanding,income,afterBills:income-paid-outstanding,expected,due,scheduled,flexEstimate};
}
function projectionCard(isIncome){
 const bounds=reportBounds(projectionOffset), z=analyticsProjection(bounds);
 const periodName=reportPeriods.find(([id])=>id===reportPeriod)?.[1]?.toLowerCase()??"week";
 const row=(label,value)=>'<div><dt>'+label+'</dt><dd>'+m(value)+'</dd></div>';
 const entries=(name,rows)=>rows.length?'<div class="projection-entries"><h3>'+name+'</h3>'+rows.map(x=>'<div><span>'+esc(x.label)+'<small>'+shortDate(x.date)+(x.date<today()?(name==="Unpaid bills"?" · Overdue":" · Unconfirmed"):"")+'</small></span><b>'+m(x.amount)+'</b></div>').join("")+'</div>':"";
 const controls='<div class="projection-nav"><button type="button" class="secondary" aria-label="Previous projection '+periodName+'" data-act="report-projection" data-id="-1" '+(projectionOffset===0?"disabled":"")+'>‹</button><span>'+esc(projectionOffset===0?"This "+periodName:projectionOffset===1?"Next "+periodName:reportRange(bounds))+'</span><button type="button" class="secondary" aria-label="Next projection '+periodName+'" data-act="report-projection" data-id="1" '+(projectionOffset===12?"disabled":"")+'>›</button></div>';
 const detail=entries("Expected paychecks",z.expected)+(z.scheduled.length?'<div class="projection-entries"><h3>Scheduled Flex</h3>'+z.scheduled.map(r=>item(shortDate(r.date),hours(r.minutes)+(r.date<today()?" · Not logged":""),m(r.pay),"scheduled-block",r.id)).join("")+'</div>':"")+(isIncome?"":entries("Unpaid bills",z.due));
 return '<section class="report-projection panel" aria-labelledby="projection-title"><div class="projection-head"><h2 id="projection-title">Projection</h2>'+controls+'</div>'+
 '<div class="projection-range">'+esc(reportRange(bounds))+'</div>'+
 '<div class="projection-total"><small>'+(isIncome?"Projected income":"Projected after bills")+'</small><strong>'+m(isIncome?z.income:z.afterBills)+'</strong></div>'+
 '<dl class="projection-rows">'+row("Received so far",z.received)+row("Expected paychecks",z.anticipated)+row("Scheduled Flex",z.flexEstimate)+(isIncome?"":row("Bills already paid",z.paid)+row("Unpaid bills",z.outstanding))+'</dl>'+
 (detail?'<details><summary>View breakdown</summary>'+detail+'</details>':"")+
 '<p class="projection-note">'+(isIncome?"Scheduled Flex is estimated until you log it. Estimates don’t change balances.":"Before other spending. This is not an account balance.")+'</p>'+
 (!data.paycheck?button("Set up a paycheck","paycheck-setup","smallaction"):"")+'</section>';
}
function analytics(){
 const columns=Array.from({length:18},(_,i)=>{const step=i-17,c=reportData(step);return {...c,step,up:sum(c.incoming,x=>x.amount),down:sum(c.outgoing,x=>x.amount)}});
 const z=columns[reportOffset+17], isIncome=reportView==="income",compare=reportOffset===0?reportCompare(z):null;
 const delta=compare?z.net-compare.net:0;
 const periodText=reportRange(z)+(reportOffset===0?" · to date":"");
 const header=heading("Analytics")+'<div class="report-top" role="group" aria-label="Analytics views">'+[["overview","Overview"],["income","Income"]].map(([key,title])=>'<button type="button" aria-pressed="'+(key===reportView)+'" data-act="report-view" data-id="'+key+'">'+title+'</button>').join("")+'</div>'+
 '<div class="report-periods" role="group" aria-label="Reporting interval">'+reportPeriods.map(([key,title])=>'<button type="button" aria-pressed="'+(key===reportPeriod)+'" data-act="report-period" data-id="'+key+'">'+title+'</button>').join("")+'</div>'+(isIncome?'':rail(columns))+'<div class="report-range">'+esc(periodText)+'</div>';
 if(isIncome)return header+projectionCard(true)+incomeDonut(z)+'<div class="report-group">'+rRow("Total Income",m(z.up),"report-detail","incoming","income")+rRow("Amazon Flex",m(sum(z.flex,x=>x.amount)),"report-detail","flex","income")+rRow("Other Income",m(sum(z.other,x=>x.amount)),"report-detail","other","income")+'</div>'+reportFlex(z);
 const breakdown=reportSpendOpen?'<div class="report-inner">'+rRow("Bills paid",m(sum(z.bill,x=>x.amount)),"report-detail","bill","spend")+rRow("Other spending",m(sum(z.spending,x=>x.amount)),"report-detail","spending","spend")+'</div>':"";
 return header+'<div class="report-group">'+rRow("Income",m(z.up),"report-view","income","income")+rRow("Total Spend",m(z.down),"report-spend","","spend","",reportSpendOpen?"⌃":"⌄")+breakdown+
 rRow("Net Income",signed(z.net),"report-detail","net","net",compare&&compare.incoming.length+compare.outgoing.length?signed(delta)+" vs prior period to date":"","ⓘ")+
 '<div class="report-budget-link">'+rRow("Open Budget","","budget","","budget","Bills and distributions")+'</div></div>'+projectionCard(false)+reportAccounts(z)+reportBillOverview(z)+reportFlex(z);
}
function reportDetails(id){
 const z=reportData(reportOffset);
 if(id==="net"){open("Net Income",'<div class="report-group report-detail">'+rRow("Income",m(sum(z.incoming,x=>x.amount)),"report-detail","incoming")+rRow("Total Spend",m(sum(z.outgoing,x=>x.amount)),"report-detail","outgoing","spend")+'</div><p class="note">Income minus spending. Transfers between your accounts aren’t counted.</p>');return}
 if(id==="routes"){
  const rs=inRange(z.a,z.finish);open("Flex blocks",rs.length?'<div class="report-detail">'+rs.map(r=>item(display(r.date),hours(r.minutes),m(r.pay),"route",r.id,"↗")).join("")+'</div>':nothing("No blocks logged"));return;
 }
 if(id==="unpaid"){
  const prev=shiftDate(z.a,-1),ids=data.bills.map(b=>({b,count:owedThrough(b,z.b)-owedThrough(b,prev)})).filter(x=>x.count>0);
  open("Still due in period",ids.length?'<div class="report-detail">'+ids.map(x=>item(esc(x.b.name),x.count>1?x.count+" payments":"",m(x.count*x.b.amount),"bill",x.b.id,"◷")).join("")+'</div>':nothing("No unpaid bills in this period"));return;
 }
 if(!Object.hasOwn(totals,id))return;
 const rows=[...z[id]].sort((a,b)=>b.date.localeCompare(a.date));
 open(esc(id==="flex"?"Amazon Flex":totals[id]),rows.length?'<div class="report-detail">'+rows.map(x=>'<div class="item">'+(z.spending.includes(x)?glyph(expenseIcon(x.label)):'')+'<span class="itemcopy"><b>'+esc(x.label)+'</b><small>'+display(x.date)+' · '+esc(x.detail)+'</small></span><span class="amount">'+m(x.amount)+'</span></div>').join("")+'</div>':nothing("No entries"));
}
function reportAction(a,id){
 const r=$("report-rail");if(r)reportScroll=r.scrollLeft;
 if(a==="report-detail"){reportDetails(id);return}
 if(a==="report-period"&&reportPeriods.some(x=>x[0]===id)){reportPeriod=id;reportOffset=0;projectionOffset=0;reportScroll=NaN;}
 else if(a==="report-projection"){if(!["-1","1"].includes(id))return;const next=projectionOffset+Number(id);if(next<0||next>12)return;projectionOffset=next;}
 else if(a==="report-view"&&["income","overview"].includes(id))reportView=id;
 else if(a==="report-select"){const n=Number(id);if(Number.isInteger(n)&&n>=-17&&n<=0)reportOffset=n;else return}
 else if(a==="report-spend")reportSpendOpen=!reportSpendOpen;
 else return;
 render();
 const selected=view.querySelector('[data-act="'+a+'"]'+(id?'[data-id="'+id+'"]':""));
 if(a!=="report-view"||selected)selected?.focus({preventScroll:true});
}
let budgetPayOffset=0, budgetBillView="due";
function budgetPayWindow(move=budgetPayOffset, asOf=today()){
 const p=data.paycheck;
 if(!p)return null;
 const current=Math.max(0,paycheckIndex(p,asOf)), i=Math.max(0,current+move);
 const start=paycheckOccurrence(p,i), next=paycheckOccurrence(p,i+1);
 if(!okDate(start)||!okDate(next))return null;
 const end=shiftDate(next,-1), actual=data.plans.find(x=>x.kind==="income"&&x.id===paycheckId(p,start)&&x.date<=asOf);
 const due=[], paid=[], billById=new Map(data.bills.map(b=>[b.id,b])), payments=new Map();
 for(const t of data.tx){
  const b=billById.get(t.bill);if(!b)continue;
  const when=t.occ??b.date;
  if(!payments.has(b.id))payments.set(b.id,new Set());
  payments.get(b.id).add(when);
  const fromThisPay=t.date>=start&&t.date<next;
  if(fromThisPay||(when>=start&&when<next))paid.push({b,when,amount:-t.amount,paidDate:t.date,fromThisPay});
 }
 for(const b of data.bills){
  const settled=payments.get(b.id);
  const add=when=>{if(when&&when>=start&&when<next&&!settled?.has(when))due.push({b,when,amount:b.amount});};
  if(i===current){
   const prior=owedThrough(b,shiftDate(start,-1));
   if(prior)due.push({b,when:billDue(b),amount:b.amount*prior,count:prior});
  }
  if(b.repeat!=="monthly")add(b.date);
  else for(let j=Math.max(0,monthsFrom(b.date,start));j<=monthsFrom(b.date,end);j++)add(occurrenceAt(b,j));
 }
 due.sort((a,b)=>a.when.localeCompare(b.when));
 paid.sort((a,b)=>b.paidDate.localeCompare(a.paidDate));
 const amount=actual?.amount??p.estimate, unpaid=sum(due,x=>x.amount), paidFromPay=sum(paid,x=>x.fromThisPay?x.amount:0);
 return {p,i,current,start,next,actual,amount,due,paid,unpaid,paidFromPay,left:amount-unpaid-paidFromPay,pending:paycheckDue(p,asOf)===start};
}
function budgetBillList(rows,paid=false){
 return rows.length?'<div class="budget-bill-list">'+rows.map(({b,when,amount,count,paidDate})=>{
  const overdue=!paid&&when<today(), caption=paid?'Paid '+shortDate(paidDate):'Due '+shortDate(when)+(count>1?' · '+count+' payments':'');
  return '<button type="button" class="budget-bill-row" data-act="budget-bill" data-id="'+b.id+':'+when+'">'+
   '<span class="budget-bill-icon" aria-hidden="true">'+icon(paid?"m5 12 4 4L19 6":"M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6")+'</span>'+
   '<span class="budget-bill-name"><b>'+esc(b.name)+'</b><small>'+caption+(overdue?' <span class="budget-overdue">· Overdue</span>':'')+'</small></span><strong>'+m(amount)+'</strong><span class="budget-chev" aria-hidden="true">›</span></button>';
 }).join("")+'</div>':nothing(paid?"No bills paid for this paycheck":"No unpaid bills for this paycheck");
}
function budgetPlanner(z){
 if(!z)return '<section class="budget-payday" aria-label="Paycheck planner"><div class="budget-cycle-top"><h2>Paycheck planner</h2></div><p>See which bills each paycheck needs to cover.</p>'+button("Set up paycheck","paycheck-setup","title-action")+'</section>';
 const parked=z.start>today(), label=z.left<0?"Shortfall after bills":"Left after bills";
 const title=(parked?"Upcoming paycheck":z.i===z.current?"Current paycheck":"Past paycheck");
 const nav=(side,name,disabled,arrow)=>'<button type="button" class="secondary budget-cycle-arrow" data-act="budget-pay-step" data-id="'+side+'" aria-label="'+name+'"'+(disabled?' disabled':'')+'>'+arrow+'</button>';
 return '<section class="budget-payday" aria-label="Paycheck planner" id="budget-payday" tabindex="0"><div class="budget-cycle-top"><h2>'+title+'</h2>'+button("Edit schedule","paycheck-setup","smallaction")+'</div>'+
  '<div class="budget-cycle-nav">'+nav(-1,"Previous paycheck",z.i===0||budgetPayOffset<=-12,"‹")+'<div aria-live="polite"><strong>'+display(z.start)+'</strong><span>'+esc(z.p.name)+'</span></div>'+nav(1,"Next paycheck",budgetPayOffset>=12||!okDate(paycheckOccurrence(z.p,z.i+2)),"›")+'</div>'+
  '<div class="budget-left'+(z.left<0?' is-short':'')+'"><small>'+label+'</small><b>'+m(Math.abs(z.left))+'</b></div>'+
  '<dl class="budget-cycle-metrics"><div><dt>'+(z.actual?"Received":"Estimated pay")+'</dt><dd>'+m(z.amount)+'</dd></div><div><dt>Bills to cover</dt><dd>'+m(z.unpaid)+'</dd></div>'+
  (z.paidFromPay?'<div><dt>Bills paid</dt><dd>'+m(z.paidFromPay)+'</dd></div>':'')+'</dl>'+
  '<div class="budget-next-pay"><span>Following payday</span><b>'+display(z.next)+'</b></div>'+
  (z.pending?button("Confirm paycheck","paycheck-receive","primary budget-confirm",z.start):'')+'</section>';
}
function budgetPageBills(z){
 const title=section("Bills",button("+ Add bill","newbill","smallaction"));
 if(!z){const due=billsOpen().map(({bill:b,due:when})=>({b,when,amount:b.amount}));return '<section class="budget-period-bills">'+title+budgetBillList(due)+budgetManageBills()+'</section>';}
 const filter=[["due","To cover",z.due.length],["paid","Paid",z.paid.length]].map(([k,name,n])=>[k,name+" · "+n]);
 return '<section class="budget-period-bills">'+title+segments(filter,budgetBillView,"budget-bill-view")+
  budgetBillList(budgetBillView==="paid"?z.paid:z.due,budgetBillView==="paid")+budgetManageBills()+'</section>';
}
function budgetManageBills(){
 if(!data.bills.length)return "";
 return '<details class="budget-fold"><summary>Manage all bills <span aria-hidden="true">›</span></summary><div class="panel">'+billRows()+'</div></details>';
}
function bindBudgetPay(){
 const card=$("budget-payday");if(!card)return;
 let point;
 card.addEventListener("touchstart",e=>{if(e.touches.length===1)point=[e.touches[0].clientX,e.touches[0].clientY];else point=null;},{passive:true});
 card.addEventListener("touchcancel",()=>{point=null;},{passive:true});
 card.addEventListener("touchend",e=>{
  if(!point||!e.changedTouches.length)return;
  const dx=e.changedTouches[0].clientX-point[0],dy=e.changedTouches[0].clientY-point[1];point=null;
  if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.6)changeBudgetPay(dx<0?1:-1);
 },{passive:true});
 card.addEventListener("keydown",e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();changeBudgetPay(e.key==="ArrowRight"?1:-1,true);}});
}
function changeBudgetPay(delta,focus=false){
 const n=budgetPayOffset+delta, z=budgetPayWindow();
 if(!z||n>12||n<-12||z.current+n<0||!budgetPayWindow(n))return;
 budgetPayOffset=n;budgetBillView="due";render();
 if(focus)$("budget-payday")?.focus({preventScroll:true});
}
function budget(){
 const canSplit=data.accounts.some(a=>unplanned(a.id)>0);
 const plans=data.plans.slice().reverse().sort((a,b)=>b.date.localeCompare(a.date));
 const z=budgetPayWindow();
 return heading("Budget",'<button type="button" class="round-action budget-quick" data-act="budget-quick" aria-label="Quick actions" aria-haspopup="dialog">'+icon(plus)+'</button>')+budgetPlanner(z)+budgetPageBills(z)+
  '<section class="budget-tools">'+section("Money activity")+'<div class="budget-actions">'+button("+ Add income","income","secondary budget-in")+button("− Add expense","expense","secondary budget-out")+'</div>'+
  '<button class="budget-month-link" type="button" data-act="open-month" aria-label="This Month Money in and out">Monthly breakdown <span aria-hidden="true">›</span></button>'+
  (canSplit?button("Split Flex pay","planflex","smallaction budget-split"):"")+
  '<details class="budget-fold budget-distribution"><summary>Distributions <span aria-hidden="true">›</span></summary>'+(plans.length?plans.map(p=>'<section class="entry plan"><div class="line"><b>'+esc(p.source)+'</b><b class="amount">'+m(p.amount)+'</b></div><small>'+display(p.date)+' · '+(p.direct?"Split deposit":displayName(p.from))+'</small>'+(p.direct?'<div class="line part"><span>'+displayName(p.from)+'<small>'+m(p.amount-sum(p.parts,a=>a.amount))+'</small></span></div>':"")+p.parts.map((a,i)=>'<div class="line part"><span>'+displayName(a.to)+'<small>'+m(a.amount)+(p.direct?"":' · '+(a.moved?"Moved":"Planned"))+'</small></span>'+((p.recordedOnSave||p.direct)?"":button(a.moved?"Undo":"Mark moved","move","",p.id+":"+i))+'</div>').join("")+(!p.direct&&p.parts.length&&p.amount>sum(p.parts,a=>a.amount)?'<small>'+displayName(p.from)+': '+m(p.amount-sum(p.parts,a=>a.amount))+'</small>':"")+button("Remove entry","remove-plan","screen-btn danger",p.id)+'</section>').join(""):nothing("No distributions yet"))+(data.legacy.length?section("Previous payout log")+data.legacy.map(p=>'<section class="entry plan"><div class="line"><b>'+esc(p.source)+'</b><b>'+m(p.amount)+'</b></div><small>'+display(p.date)+' · Not included in balances</small>'+p.parts.map((a,i)=>'<div class="line part"><span>'+esc(a.name)+'<small>'+m(a.amount)+'</small></span>'+button(a.done?"Undo":"Mark moved","move-old","",p.id+":"+i)+'</div>').join("")+'</section>').join(""):"")+'</details></section>';
}
function accountScreen(){
 const a=ac(focusAccount);if(!a)return heading("Accounts",'<div class="accounttools">'+button("+ Add","newaccount","title-action")+'<button type="button" class="round-action" data-act="settings" aria-label="Settings"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h8m4 0h4M4 12h3m4 0h9M4 17h11m4 0h1"/><circle cx="14" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/></svg></button></div>')+accountsList(true)+'<div class="actions">'+button("Transfer","transfer")+button("Record spending","spend")+'</div>';
 const l=ledger(a.id);return button(accountReturn.page==="home"?"‹ Home":accountReturn.page==="analytics"?"‹ Analytics":"‹ All accounts","account-back","toplink")+heading(esc(a.name),'<button type="button" class="round-action" data-act="edit-account" data-id="'+esc(a.id)+'" aria-label="Edit account" aria-haspopup="dialog">'+icon("m14 6 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z")+'</button>')+'<section class="hero account-card"><div class="eyebrow">'+esc(a.type)+' balance</div><div class="big">'+balanceText(a.id)+'</div><small>'+(a.opening===null?"Starting balance not set":"Tracked balance")+'</small></section><div class="actions">'+button(a.opening===null?"Set balance":"Correct balance","balance","secondary",a.id)+(a.id===data.flex?'<span class="secondary deposit-tag"><i aria-hidden="true"></i>Flex deposit account</span>':button("Set for Flex","flexaccount","secondary",a.id))+'</div>'+section("Activity")+(l.length?'<div class="panel">'+l.map(t=>item(esc(t.label),display(t.date)+" · "+esc(t.meta),signed(t.amount),t.kind,t.id,t.amount<0&&t.meta==="Spending"?expenseIcon(t.label):t.amount<0?"−":"+")).join("")+'</div>':nothing("No activity yet"));
}
function render(){if(document.body.dataset.auth!=="unlocked")return;balanceHeightObserver?.disconnect();for(const id of Object.keys(titles)){const b=$(id);if(!b)continue;if(page===id||(page==="accounts"&&id===(accountReturn.page==="analytics"?"analytics":"home")))b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")}document.body.dataset.page=page;view.innerHTML=(readError?'<p class="error">Saved data couldn’t be loaded. Nothing will be overwritten.</p>':"")+(page==="budget"&&monthOpen?monthly():({home,routes,budget,analytics,accounts:accountScreen}[page])());if(page==="home"){captureDashboard();captureCarousel()}refreshBlockCheckins();if(page==="budget"){if(monthOpen)bindMonthSwipe();else bindBudgetPay();}if(page==="routes"){bindRoutesSlides();bindRouteWeek()}if(page==="analytics")bindReportChart();}
function go(p,id=""){if(p==="budget"&&page!=="budget"){budgetPayOffset=0;budgetBillView="due";}page=p;focusAccount=id;monthOpen=false;render();window.scrollTo(0,0)}
function open(title,html){const wasOpen=sheet.open;if(!wasOpen)dialogFocus=document.activeElement;body.innerHTML='<div class="line"><h2 id="sheet-title">'+title+'</h2><button id="close" type="button" aria-label="Close">×</button></div>'+html;$("close").onclick=()=>sheet.close();if(!sheet.open){sheet.showModal();$("close").focus({preventScroll:true});}}
function err(s){const el=$("formerror");if(el)el.textContent=s;else flash(s)}
function form(title,fields,cta,run){open(title,'<form id="editor">'+fields+'<p class="error" role="alert" id="formerror"></p><button class="primary" type="submit">'+cta+'</button></form>');$("editor").onsubmit=e=>{e.preventDefault();try{if(run(new FormData(e.currentTarget)))sheet.close()}catch(ex){err(ex.message)}}}
const input=(name,title,o={})=>'<label>'+title+'<input type="'+(o.type??"text")+'" name="'+name+'" value="'+esc(o.value??"")+'" '+(o.type==="number"?'inputmode="decimal" step="'+(o.step??".01")+'" min="'+(o.min??"0")+'" max="'+(o.max??"100000000")+'" ':'')+(o.type==="text"||!o.type?'maxlength="70" ':'')+(o.placeholder?'placeholder="'+esc(o.placeholder)+'" ':'')+(o.optional?"":"required")+'></label>';
const select=(n,t,opts,hit)=>'<label>'+t+'<select name="'+n+'">'+opts.map(([key,text])=>'<option value="'+esc(key)+'"'+(key===hit?" selected":"")+'>'+esc(text)+'</option>').join("")+'</select></label>';
const opts=(omit="")=>data.accounts.filter(a=>a.id!==omit).map(a=>[a.id,a.name]);
const acct=(n,t,hit,omit="")=>select(n,t,opts(omit),hit);
const dateIn=(title="Date",value=today())=>input("date",title,{type:"date",value});
const amountIn=(title="Amount ($)",opts={})=>input("amount",title,{type:"number",min:".01",...opts});
const transactionAmountIn=(value="")=>'<label>Amount ($)<span class="income-money"><span aria-hidden="true">$</span><input name="amount" aria-label="Amount ($)" type="number" inputmode="decimal" min=".01" max="100000000" step=".01" placeholder="0.00" value="'+value+'" required></span></label>';
function checked(f){const d=f.get("date");if(!okDate(d)||d>today())throw Error("Use today or an earlier date.");return d}
function textVal(f,k){const t=String(f.get(k)??"").trim();if(!named(t))throw Error("Enter a name.");return t}
function moneyVal(f,k,min=1){const s=f.get(k),n=cash(s);if(s===null||s===""||!isInt(n,min))throw Error("Enter a valid amount.");return n}
function accountVal(f,k){const id=f.get(k);if(!ac(id))throw Error("Choose an account.");return id}
function approve(title,copy,cta,run){open(title,'<p class="note">'+copy+'</p><button id="confirm" class="primary">'+cta+'</button>');$("confirm").onclick=()=>{try{if(run())sheet.close()}catch(e){flash(e.message)}}}
// Each drum is one column of the same duration control. The center row is selected.
function durationDrum(label,values){
 return '<div class="duration-drum" role="spinbutton" tabindex="0" aria-label="'+label+'" aria-valuemin="'+values[0]+'" aria-valuemax="'+values.at(-1)+'">'+
  values.map(v=>'<div aria-hidden="true" data-value="'+v+'">'+Number(v.toFixed(6))+'</div>').join("")+'</div>';
}
function bindDrum(drum,initial,onChange=()=>{}){
 const rows=Array.from(drum.children),step=rows[0].offsetHeight;
 const index=()=>Math.max(0,Math.min(rows.length-1,Math.round(drum.scrollTop/step)));
 const choose=i=>{drum.scrollTop=Math.max(0,Math.min(rows.length-1,i))*step;update()};
 let previous;
 function update(){
  const row=rows[index()];previous?.classList.remove("picked");row.classList.add("picked");previous=row;
  drum.setAttribute("aria-valuenow",row.dataset.value);
  onChange();
 }
 drum.onscroll=update;
 drum.onclick=e=>{const i=rows.indexOf(e.target);if(i>=0)choose(i)};
 drum.onkeydown=e=>{
  const changes={ArrowUp:-1,ArrowDown:1,PageUp:-5,PageDown:5,Home:-rows.length,End:rows.length};
  if(Object.hasOwn(changes,e.key)){e.preventDefault();choose(index()+changes[e.key])}
 };
 choose(rows.findIndex(row=>Number(row.dataset.value)===initial));
 return ()=>Number(rows[index()].dataset.value);
}
function routeForm(id,mode="actual"){
 const scheduling=mode==="schedule",completing=mode==="complete";
 const scheduled=(data.scheduled??[]).find(x=>x.id===id),r=mode==="actual"?data.routes.find(x=>x.id===id):null;
 if(id&&!r&&!scheduled)return;
 if(completing&&(!scheduled||scheduled.date>today()))return;
 const reopen=()=>routeForm(id,mode);
 if(!scheduling&&!r&&!ac(data.flex)){if(!data.accounts.length)return accountForm(()=>flexForm(reopen));return flexForm(reopen);}
 const dest=r?r.account:data.flex, prior=r??scheduled;
 const del=r?button("Delete block","delete-route","danger",r.id):"";
 const initial=prior?.minutes??0, initialHour=Math.floor(initial/60), initialMinute=initial-initialHour*60;
 const minuteValues=[0,15,30,45];
 // Keep the original duration available when editing or completing an older block.
 if(!minuteValues.includes(initialMinute))minuteValues.push(initialMinute);
 minuteValues.sort((a,b)=>a-b);
 const payField='<label>'+(scheduling?"Expected pay":"Pay")+'<input class="block-pay" name="pay" type="text" inputmode="numeric" autocomplete="off" placeholder="$0.00" value="'+(prior?m(prior.pay):"")+'" required></label>';
 const duration='<fieldset class="block-time"><legend>Hours</legend><div class="duration-clock">'+
  durationDrum(scheduling?"Scheduled hours":"Hours worked",Array.from({length:25},(_,i)=>i))+'<span aria-hidden="true">hr</span>'+
  durationDrum(scheduling?"Scheduled minutes":"Minutes worked",minuteValues)+'<span aria-hidden="true">min</span></div></fieldset>';
 const fields=(scheduling||completing?dateIn("Block date",scheduled?.date??today()):"")+(scheduling?input("startTime","Start time",{type:"time",value:scheduled?.startTime}):"")+payField+duration;
 const title=scheduling?(scheduled?"Edit scheduled block":"Schedule block"):completing?"Log completed block":r?"Edit block":"Log a block";
 const note=scheduling?"Included in Projection until logged. Does not change balances.":dest?"Adds to "+displayName(dest):"Previous block · Does not change balances";
 const rate=scheduling||prior?'<p class="note">'+(scheduling?"Estimated hourly pay":"Hourly pay")+' · <output id="block-rate">'+(prior?blockRate(prior.pay,prior.minutes):"—")+'</output></p>':"";
 form(title,fields+rate+'<p class="note">'+note+'</p>'+del,scheduling?"Save schedule":r?"Save changes":"Save block",f=>{
  const pay=Number(f.get("pay").replace(/[^0-9]/g,"")), minutes=readHours()*60+readMinutes();
  if(!f.get("pay")||!isInt(pay,0))throw Error("Enter a valid block payment.");
  if(!(minutes>0&&minutes<=1440))throw Error("Choose a duration greater than zero and up to 24 hours.");
  const when=scheduling?f.get("date"):completing?checked(f):today(), pending=data.scheduled??[];
  if((scheduling||completing)&&scheduled&&!pending.some(x=>x.id===scheduled.id))throw Error("This block is no longer scheduled.");
  if(scheduling){
   if(!okDate(when)||(when<today()&&when!==scheduled?.date))throw Error("Choose today or a future date.");
   const entry={id:scheduled?.id??uuid(),date:when,pay,minutes,startTime:f.get("startTime")};
   if(!Number.isFinite(scheduledStart(entry)))throw Error("Choose a valid start time.");
   return save({...data,scheduled:scheduled?pending.map(x=>x.id===scheduled.id?entry:x):[...pending,entry]},"Block scheduled");
  }
  const next={...data,routes:r?data.routes.map(x=>x.id===r.id?{...x,pay,minutes}:x):[...data.routes,{id:completing?scheduled.id:uuid(),date:when,pay,minutes,account:dest}]};
  if(completing)next.scheduled=pending.filter(x=>x.id!==scheduled.id);
  if(dest&&unplanned(dest,next)<0)throw Error("Adjust the Flex distribution before lowering this block’s pay.");
  return save(next,"Block saved");
 });
 const editor=$("editor"), payInput=editor.elements.pay;
 const drums=editor.querySelectorAll(".duration-drum");
 const rateOutput=$("block-rate");
 let readHours,readMinutes;
 const refreshRate=()=>{
  if(rateOutput&&readHours&&readMinutes)rateOutput.value=blockRate(payInput.value?Number(payInput.value.replace(/[^0-9]/g,"")):NaN,readHours()*60+readMinutes());
 };
 readHours=bindDrum(drums[0],initialHour,refreshRate);
 readMinutes=bindDrum(drums[1],initialMinute,refreshRate);
 let last=payInput.value;
 payInput.oninput=()=>{
  const digits=payInput.value.replace(/[^0-9]/g,"");
  payInput.value=!digits?"":isInt(Number(digits),0)?m(Number(digits)):last;
  last=payInput.value;
  payInput.setSelectionRange(last.length,last.length);
  refreshRate();
 };
 payInput.onpaste=e=>{
  const text=e.clipboardData?.getData("text").trim();
  if(!text)return;
  const formatted=text.replace(/^\$/,"").replace(/,/g,"").match(/^(\d+)\.(\d{1,2})$/);
  if(formatted){
   e.preventDefault();
   const cents=Number(formatted[1])*100+Number(formatted[2].padEnd(2,"0"));
   if(isInt(cents,0)){payInput.value=last=m(cents);refreshRate();}
  }
 };
}
const accountFields=(a={})=>input("name","Account name",{value:a.name})+select("type","Type",[["","Choose a type"],...types.map(t=>[t,t])],a.type??"");
function accountForm(after){
 form("Add account",accountFields()+amountIn("Current balance ($)",{min:"-100000000"}),"Add account",f=>{
  const name=textVal(f,"name"),type=f.get("type"),opening=moneyVal(f,"amount",-max);
  if(!types.includes(type))throw Error("Choose an account type.");
  if(data.accounts.some(a=>a.name.toLowerCase()===name.toLowerCase()))throw Error("An account already has that name.");
  const saved=save({...data,accounts:[...data.accounts,{id:uuid(),name,type,opening}]},"Account added");
  if(saved&&after)setTimeout(after,20);return saved;
 })
}
function editAccount(id){
 const a=ac(id);if(!a)return;
 form("Edit account",accountFields(a),"Save changes",f=>{
  const name=textVal(f,"name"),type=f.get("type");
  if(!types.includes(type))throw Error("Choose an account type.");
  if(data.accounts.some(account=>account.id!==id&&account.name.toLowerCase()===name.toLowerCase()))throw Error("An account already has that name.");
  if(!ac(id))throw Error("This account no longer exists.");
  if(a.name===name&&a.type===type)return true;
  return save({...data,accounts:data.accounts.map(account=>account.id===id?{...account,name,type}:account)},"Account updated");
 });
}
function flexForm(after){
 if(!data.accounts.length)return accountForm(()=>flexForm(after));
 form("Flex deposit account",select("flex","Account",[["","Choose an account"],...opts()],data.flex??"")+'<p class="note">New blocks go here. Past blocks stay where you recorded them.</p>',"Save account",f=>{
  const saved=save({...data,flex:accountVal(f,"flex")},"Flex account saved");
  if(saved&&after)setTimeout(after,20);return saved;
 })
}
function balanceForm(id){const a=ac(id);if(!a)return;form(a.opening===null?"Set current balance":"Correct balance",amountIn("Current balance ($)",{min:"-100000000",value:a.opening===null?"":balance(id)/100})+'<p class="note">Enter what the account shows now, including money you’ve already logged.</p>',"Save balance",f=>{
 const target=moneyVal(f,"amount",-max),delta=target-balance(id);
 if(a.opening===null){const opening=target-sum(ledger(id),t=>t.amount);if(!isInt(opening))throw Error("Balance is too large.");return save({...data,accounts:data.accounts.map(x=>x.id===id?{...x,opening}:x)},"Balance saved")}
 if(delta===0)return true;if(!isInt(delta))throw Error("Adjustment is too large.");
 return save({...data,tx:[...data.tx,{id:uuid(),account:id,to:null,date:today(),label:"Balance correction",amount:delta,bill:null,type:"adjustment"}]},"Balance corrected");
})}
function quickActions(){
 open("Quick actions",'<div class="transaction-actions">'+
  button('<span aria-hidden="true">+</span>Add income',"income","transaction-action transaction-income")+
  button('<span aria-hidden="true">−</span>Add expense',"expense","transaction-action transaction-expense")+'</div>');
}
const expensePresets=new Map([
 ["Food","M4 3v5a3 3 0 0 0 6 0V3M7 3v18m12 0V3c-4 2-5 8-4 10h4"],
 ["Transportation","m4 10 2-5h12l2 5M3 10h18v8H3zM5 18v2m14-2v2M6 14h2m8 0h2"],
 ["Groceries","M2 4h3l3 12h11l3-9H6m3 13h1m7 0h1"],
 ["Shopping","M4 8h16l1 13H3zM8 9V7a4 4 0 0 1 8 0v2"],
 ["Health","M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"]
]);
function expenseIcon(name){
 return icon(expensePresets.get(name)??"M3 4h8l10 10-7 7L3 10zM7 7h.01");
}
function expenseChoices(){
 const choices=[...expensePresets.keys(),"custom"].map(name=>{
  const custom=name==="custom";
  return '<label><input type="radio" name="expenseChoice" value="'+name+'" required><span>'+
   (custom?icon("M12 5v14M5 12h14"):expenseIcon(name))+(custom?"Custom":name)+'</span></label>';
 });
 return '<fieldset class="expense-choices"><legend>Expense type</legend><div>'+choices.join("")+'</div></fieldset>'+
  '<div id="custom-expense" hidden><label>Expense name<input name="label" maxlength="70" required disabled></label></div>';
}
function selectedExpenseName(f){
 const choice=f.get("expenseChoice");
 if(choice==="custom")return textVal(f,"label");
 if(!expensePresets.has(choice))throw Error("Choose an expense type.");
 return choice;
}
function txForm(kind,billId="",fromHint="",toHint=""){
 const bill=data.bills.find(b=>b.id===billId), due=bill?billDue(bill):null, transferring=kind==="transfer", quickExpense=kind==="expense";
 if(!data.accounts.length)return accountForm(()=>txForm(kind,billId,fromHint,toHint));
 if(transferring&&data.accounts.length<2)return accountForm(()=>txForm(kind,billId,fromHint,toHint));
 const fallback=[focusAccount,data.flex,data.accounts.find(a=>a.type==="Checking")?.id,...data.accounts.map(a=>a.id)].find(id=>ac(id)&&id!==toHint);
 const checking=data.accounts.find(a=>a.type==="Checking")?.id;
 const from=quickExpense?(checking??fallback):ac(fromHint)&&fromHint!==toHint?fromHint:fallback, other=ac(toHint)&&toHint!==from?toHint:data.accounts.find(a=>a.id!==from)?.id;
 const expenseFields=quickExpense
  ?expenseChoices()+transactionAmountIn()+dateIn("Date paid")+acct("from","Paid from",from)
  :"";
 form(quickExpense?"Add expense":bill?"Record bill payment":transferring?(toHint?"Add to Savings":fromHint&&ac(fromHint)?.type==="Savings"?"Move Out":"Record transfer"):"Record spending",quickExpense?expenseFields:(transferring?"":bill?'<p class="note">'+esc(bill.name)+'</p>':expenseChoices())+acct("from",transferring?"From":"Account",from)+(transferring?acct("to","To",other):"")+amountIn("Amount ($)",{value:bill?bill.amount/100:""})+dateIn("Date"),quickExpense?"Save Expense":transferring?"Record transfer":bill?"Mark bill paid":"Record spending",f=>{
  if(bill&&(!due||billPaid(bill,due)||billDue(bill)!==due))throw Error("This bill already has a payment.");
  const d=checked(f),amount=moneyVal(f,"amount"),account=accountVal(f,"from"),to=transferring?accountVal(f,"to"):null;
  if(to===account)throw Error("Choose two different accounts.");
  return save({...data,tx:[...data.tx,{id:uuid(),account,to,date:d,label:bill?bill.name:to?"Transfer":selectedExpenseName(f),amount:to?amount:-amount,bill:bill?.id??null,type:bill?"bill":to?"transfer":"spending",...(due?{occ:due}:{})}]},"Saved");
 })
 if(!bill&&!transferring){
  const custom=$("custom-expense"),nameField=custom.querySelector("input");
  $("editor").querySelector(".expense-choices").onchange=e=>{
   const show=e.target.value==="custom";
   custom.hidden=!show;nameField.disabled=!show;
   if(show)nameField.focus();
  };
 }
}
function billPicker(){
 open("Add bill",'<div class="bill-presets">'+billPresets.map((n,i)=>button(esc(n)+' <span aria-hidden="true">›</span>',"bill-preset","preset-row",String(i))).join("")+'</div>'+button("+ Custom bill","bill-custom","primary bill-custom"));
}
function billForm(id,preset=""){
 const b=data.bills.find(b=>b.id===id);
 const dateLabel=b?.repeat==="monthly"?"First due date":"Due date";
 form(b?"Edit bill":"Add a bill",input("name","Bill name",{value:b?.name??preset})+amountIn("Amount ($)",{value:b?b.amount/100:""})+dateIn(dateLabel,b?.date??today())+select("repeat","Repeat",[["once","One-time"],["monthly","Monthly"]],b?.repeat??"once"),"Save bill",f=>{
  const name=textVal(f,"name"),amount=moneyVal(f,"amount"),d=f.get("date"),repeat=f.get("repeat");if(!okDate(d))throw Error("Enter a due date.");
  if(!["once","monthly"].includes(repeat))throw Error("Choose a repeat option.");
  const bill={id:b?.id??uuid(),name,amount,date:d,repeat};
  const tx=b?data.tx.map(t=>t.bill===b.id&&!t.occ?{...t,occ:b.date}:t):data.tx;
  return save({...data,tx,bills:b?data.bills.map(x=>x.id===id?bill:x):[...data.bills,bill]},"Bill saved");
 })
}
function billDetails(id,occ){
 const b=data.bills.find(x=>x.id===id);if(!b)return;
 const next=billDue(b),due=occ??next,paid=!due||billPaid(b,due), earlier=!!next&&due>next;
 const payment=paid&&due?data.tx.find(t=>t.bill===id&&(t.occ??b.date)===due):null;
 open(esc(b.name),'<p class="note">'+m(payment?-payment.amount:b.amount)+(due?' · '+display(due):'')+(b.repeat==="monthly"?' · Monthly':'')+(paid?" · Paid":"")+'</p>'+(!paid&&!earlier?button("Record payment","billpay","primary",id):!paid&&earlier?'<p class="note">Earlier payment due '+display(next)+'.</p>':"")+'<div class="actions">'+button("Edit bill","editbill","secondary",id)+button("Remove bill","deletebill","secondary danger",id)+'</div>');
}
function allocationFields(from){
 const to=opts(from), count=Math.min(5,to.length), list=Array.from({length:count},(_,i)=>'<div class="cols planinput">'+select("to"+i,i?"Account":"To account",[["","Choose…"],...to],"")+input("part"+i,"Amount ($)",{type:"number",min:".01",optional:true})+'</div>');
 return list[0]??"";
}
function addLine(from,i){
 return '<div class="cols planinput">'+select("to"+i,"To account",[["","Choose…"],...opts(from)],"")+input("part"+i,"Amount ($)",{type:"number",min:".01",optional:true})+'</div>';
}
const isFlexSource=source=>/^(amazon\s+)?flex$/i.test(source.trim());
function flexDepositOptions(source){
 if(!isFlexSource(source))return [];
 return data.accounts.filter(a=>unplanned(a.id)>0).sort((a,b)=>Number(b.id===data.flex)-Number(a.id===data.flex))
  .map(a=>["logged:"+a.id,"Already logged in "+a.name+" ("+m(unplanned(a.id))+")"]);
}
function saveFlexDistribution(from,amount,parts){
 if(amount>unplanned(from))throw Error("Only "+m(unplanned(from))+" of logged Flex pay is available here.");
 if(!parts.length)throw Error("Choose an account to transfer to.");
 const date=today();
 return save({...data,plans:[...data.plans,{id:uuid(),kind:"flex",from,source:"Amazon Flex",amount,date,parts:parts.map(a=>({...a,moved:date})),recordedOnSave:true}]},"Split recorded");
}
const paycheckId=(p,d)=>"payday-"+p.id+"-"+d;
const paycheckFrequencies={weekly:"Weekly",biweekly:"Biweekly",monthly:"Monthly"};
function paycheckOccurrence(p,index){
 if(index<0)return null;
 return p.frequency==="monthly"?occurrenceAt({date:p.first},index):shiftDate(p.first,index*(p.frequency==="weekly"?7:14));
}
function paycheckIndex(p,asOf){
 if(asOf<p.first)return -1;
 if(p.frequency==="monthly"){
  const months=monthsFrom(p.first,asOf);
  return paycheckOccurrence(p,months)>asOf?months-1:months;
 }
 return Math.floor((Date.parse(asOf)-Date.parse(p.first))/86400000/(p.frequency==="weekly"?7:14));
}
function nextPaycheck(p,due){return paycheckOccurrence(p,paycheckIndex(p,due)+1)}
function paycheckDue(p,asOf=today()){
 if(!p)return null;
 const due=paycheckOccurrence(p,paycheckIndex(p,asOf));
 return !due||data.plans.some(x=>x.id===paycheckId(p,due))?null:due;
}
function paycheckCard(){
 const p=data.paycheck,due=paycheckDue(p);
 if(!due)return "";
 return '<section class="home-chart paycheck-card" aria-label="Payday"><div class="home-chart-head"><h2>Did your paycheck arrive?</h2><span>'+shortDate(due)+'</span></div><div class="paycheck-amount"><div><b>'+m(p.estimate)+'</b><small>'+esc(p.name)+' · Estimated take-home</small></div>'+button("Review paycheck","paycheck-receive","secondary",due)+'</div></section>';
}
function paycheckSetup(){
 const p=data.paycheck;
 let frequency=p?(p.frequency??"biweekly"):"";
 const repeatIcon=icon("M20 7h-12a4 4 0 0 0-4 4m16-4-3-3m3 3-3 3M4 17h12a4 4 0 0 0 4-4M4 17l3-3m-3 3 3 3");
 const repeat='<div class="paycheck-repeat-row"><button type="button" class="secondary paycheck-repeat" id="paycheck-repeat" aria-label="Repeat frequency" aria-expanded="false" aria-controls="paycheck-frequency">'+repeatIcon+'<span id="paycheck-frequency-caption">'+(paycheckFrequencies[frequency]??"Choose repeat")+'</span></button></div><div id="paycheck-frequency" role="group" aria-label="Frequency options" hidden>'+Object.entries(paycheckFrequencies).map(([key,name])=>'<button type="button" class="secondary" data-frequency="'+key+'" aria-pressed="'+(frequency===key)+'">'+name+'</button>').join("")+'</div>';
 form("Recurring paycheck",input("name","Paycheck name",{value:p?.name,placeholder:"e.g. Cortag"})+transactionAmountIn(p?(p.estimate/100).toFixed(2):"")+dateIn("First payday",p?.first??today())+repeat+'<p class="note">Enter your estimated take-home pay.</p>',"Save schedule",f=>{
  if(!Object.hasOwn(paycheckFrequencies,frequency))throw Error("Choose a repeat frequency.");
  const first=f.get("date");if(!okDate(first)||!okDate(paycheckOccurrence({first,frequency},1)))throw Error("Enter a valid first payday.");
  const name=textVal(f,"name");if(isFlexSource(name))throw Error("Use Routes to track Amazon Flex pay.");
  return save({...data,paycheck:{id:p?.id??uuid(),name,estimate:moneyVal(f,"amount"),first,frequency}},"Paycheck schedule saved");
 });
 const toggle=$("paycheck-repeat"), options=$("paycheck-frequency");
 const expanded=open=>{options.hidden=!open;toggle.setAttribute("aria-expanded",String(open));};
 toggle.onclick=()=>expanded(options.hidden);
 for(const option of options.querySelectorAll("[data-frequency]"))option.onclick=()=>{
  frequency=option.dataset.frequency;$("paycheck-frequency-caption").textContent=paycheckFrequencies[frequency];
  for(const row of options.querySelectorAll("[data-frequency]"))row.setAttribute("aria-pressed",String(row===option));
  expanded(false);toggle.focus();err("");
 };
 if(p)$("editor").insertAdjacentHTML("beforeend",button("Remove schedule","paycheck-remove","screen-btn danger"));
}
function paycheckReceive(due,draft){
 const p=data.paycheck;if(!p||paycheckDue(p)!==due)throw Error("That paycheck is no longer pending.");
 form("Confirm paycheck",'<p class="note">'+esc(p.name)+' · Estimated '+m(p.estimate)+'</p>'+transactionAmountIn(((draft?.amount??p.estimate)/100).toFixed(2))+dateIn("Date received",draft?.received??today()),"Review bills",f=>{
  paycheckBills({...draft,p,due,amount:moneyVal(f,"amount"),received:checked(f)});return false;
 });
 $("editor").insertAdjacentHTML("beforeend",'<button type="button" class="screen-btn" id="paycheck-later">Not yet</button>');
 $("paycheck-later").onclick=()=>sheet.close();
}
function paycheckBillOptions(p,due){
 const cutoff=shiftDate(nextPaycheck(p,due),-1);
 return data.bills.flatMap(b=>{
  const count=owedThrough(b,cutoff),first=count?billDue(b):null;
  return first?[{id:b.id,name:b.name,first,count,amount:b.amount*count}]:[];
 }).sort((a,b)=>a.first.localeCompare(b.first));
}
function paycheckBills(d){
 const rows=paycheckBillOptions(d.p,d.due), next=nextPaycheck(d.p,d.due);
 const choices=rows.map(b=>'<label class="paycheck-bill"><input type="checkbox" name="bill" value="'+esc(b.id)+'"'+(d.selected?.includes(b.id)?" checked":"")+'><span><b>'+esc(b.name)+'</b><small>'+shortDate(b.first)+(b.first<today()?" · Overdue":"")+(b.count>1?" · "+b.count+" payments":"")+'</small></span><strong>'+m(b.amount)+'</strong></label>').join("");
 form("Bills before next payday",'<button type="button" id="paycheck-back" class="screen-btn">‹ Back</button><p class="note">Next payday: '+shortDate(next)+' · Select bills to set money aside.</p>'+(choices||nothing("No unpaid bills before then"))+'<div class="panel paycheck-summary"><span>Set aside <b id="paycheck-reserved">'+m(0)+'</b></span><span>Left to distribute <b id="paycheck-rest">'+m(d.amount)+'</b></span></div>',"Distribute paycheck",f=>{
  const selected=f.getAll("bill"),reserved=sum(rows.filter(b=>selected.includes(b.id)),b=>b.amount);
  if(reserved>d.amount)throw Error("Selected bills exceed this paycheck. Choose fewer bills.");
  paycheckDistribute({...d,selected,reserved});return false;
 });
 const editor=$("editor");
 function preview(){const selected=new FormData(editor).getAll("bill"),total=sum(rows.filter(b=>selected.includes(b.id)),b=>b.amount);$("paycheck-reserved").textContent=m(total);$("paycheck-rest").textContent=m(d.amount-total);}
 editor.oninput=preview;preview();$("paycheck-back").onclick=()=>paycheckReceive(d.due,d);
}
function paycheckDistribute(d){
 if(!data.accounts.length)return accountForm(()=>paycheckDistribute(d));
 const remainder=d.amount-d.reserved;
 const fallback=data.accounts.find(a=>a.type==="Checking")?.id??data.accounts[0].id;
 const distribution=data.accounts.length>1&&remainder>0;
 const fields=(d.reserved?acct("billAccount","Set aside "+m(d.reserved)+" in",fallback):"")+
  (remainder?'<div id="paycheck-one">'+acct("restAccount","Send "+m(remainder)+" to",fallback)+'</div>':"")+
  (distribution?'<button type="button" class="secondary" id="paycheck-split" aria-expanded="false">Split '+m(remainder)+' across accounts</button><div id="paycheck-split-fields" hidden>'+data.accounts.map(x=>input("split-"+x.id,esc(x.name)+" ($)",{type:"number",optional:true})).join("")+'</div>':"");
 let split=false;
 form("Distribute paycheck",'<button type="button" id="paycheck-back" class="screen-btn">‹ Back</button><p class="note">'+m(d.amount)+' received'+(d.reserved?' · Setting money aside does not mark bills paid.':'')+'</p>'+fields,"Save paycheck",f=>{
  if(!data.paycheck||data.paycheck.id!==d.p.id||data.paycheck.frequency!==d.p.frequency||data.paycheck.first!==d.p.first||paycheckDue(data.paycheck)!==d.due)throw Error("This paycheck is no longer pending.");
  if(sum(paycheckBillOptions(d.p,d.due).filter(b=>d.selected.includes(b.id)),b=>b.amount)!==d.reserved){paycheckBills(d);return false;}
  const amounts=new Map(),add=(id,n)=>{if(n>0)amounts.set(id,(amounts.get(id)??0)+n)};
  if(d.reserved)add(accountVal(f,"billAccount"),d.reserved);
  if(remainder&&!split)add(accountVal(f,"restAccount"),remainder);
  if(split){
   let total=0;
   for(const a of data.accounts){const raw=f.get("split-"+a.id),n=raw?moneyVal(f,"split-"+a.id,0):0;total+=n;add(a.id,n);}
   if(total!==remainder)throw Error("The split must add up to "+m(remainder)+".");
  }
  const [[from],...rest]=amounts;
  const parts=rest.map(([to,amount])=>({to,amount,moved:d.received}));
  const deposit={id:paycheckId(d.p,d.due),kind:"income",source:d.p.name,amount:d.amount,date:d.received,from,parts,...(parts.length?{direct:true}:{})};
  return save({...data,plans:[...data.plans,deposit]},"Paycheck saved");
 });
 $("paycheck-back").onclick=()=>paycheckBills(d);
 if(distribution)$("paycheck-split").onclick=()=>{
  split=!split;$("paycheck-split").setAttribute("aria-expanded",String(split));$("paycheck-one").hidden=split;$("paycheck-split-fields").hidden=!split;
 };
}

function incomeForm(fromHint="",draft=null,split={mode:"equal",selected:new Set(),percent:new Map()}){
 if(!data.accounts.length)return accountForm(()=>incomeForm(fromHint));
 const from=ac(draft?.from)?.id??ac(fromHint)?.id??ac(data.flex)?.id??data.accounts[0].id;
 const initial=draft?.delivery??"one";
 form("Add income",input("source","Income source",{value:draft?.source,placeholder:"e.g. Paycheck"})+
  transactionAmountIn(draft?(draft.amount/100).toFixed(2):"")+dateIn("Date received",draft?.date??today())+
  '<div class="income-choice"><span id="income-goes">Where should it go?</span><div class="segments income-delivery" role="group" aria-labelledby="income-goes"><button type="button" data-delivery="one" aria-pressed="true">One account</button><button type="button" data-delivery="split" aria-pressed="false"'+(data.accounts.length<2?' disabled title="Add another account to split income"':'')+'>Split across accounts</button></div></div>'+
  '<div id="income-account">'+acct("from","Deposit into",from)+'</div><div id="income-origin" hidden></div>',"Save Income",f=>{
  const source=textVal(f,"source"),amount=moneyVal(f,"amount"),date=checked(f);
  if(delivery==="split"){
   incomeDistribution({source,amount,date,delivery,from:editor.elements.from.value},split,fromHint);
   return false;
  }
  const to=accountVal(f,"from"), origin=f.get("flexEntry")??"new", logged=origin.startsWith("logged:")?origin.slice(7):null;
  if(logged){
   if(to===logged){if(amount>unplanned(logged))throw Error("Only "+m(unplanned(logged))+" of logged Flex pay is available here.");flash("That Flex pay is already in "+label(to)+".");return true;}
   return saveFlexDistribution(logged,amount,[{to,amount}]);
  }
  return save({...data,plans:[...data.plans,{id:uuid(),kind:"income",source,amount,date,from:to,parts:[]}]},"Income saved");
 });
 const editor=$("editor"), origin=$("income-origin");let delivery=initial, wasFlex=null;
 function update(reset=false){
  const source=editor.elements.source.value, options=flexDepositOptions(source), flex=isFlexSource(source), isOne=delivery==="one";
  if(reset||flex!==wasFlex){
   const chosen=editor.elements.flexEntry?.value??split.flexEntry??options[0]?.[0];
   origin.innerHTML=options.length?select("flexEntry","Flex pay",[...options,["new","Record a new deposit"]],chosen):flex?'<p class="note">Only record a new deposit if you haven’t logged the block.</p>':"";
   if(editor.elements.flexEntry)editor.elements.flexEntry.onchange=()=>{split.flexEntry=editor.elements.flexEntry.value;err("")};
   wasFlex=flex;
  }
  origin.hidden=!isOne||!flex;
  if(editor.elements.flexEntry)editor.elements.flexEntry.disabled=origin.hidden;
  $("income-account").hidden=!isOne;editor.elements.from.disabled=!isOne;
  editor.querySelector('[type="submit"]').textContent=isOne?"Save Income":"Next";
  for(const btn of editor.querySelectorAll("[data-delivery]"))btn.setAttribute("aria-pressed",String(delivery===btn.dataset.delivery));
 }
 for(const btn of editor.querySelectorAll("[data-delivery]"))btn.onclick=()=>{delivery=btn.dataset.delivery;err("");update()};
 editor.elements.source.oninput=()=>update();
 update(true);
 if(draft)editor.elements.source.focus({preventScroll:true});
}
function incomeParts(draft,split){
 if(split.mode==="none")return [];
 const selected=opts(draft.from).filter(([id])=>split.selected.has(id));
 if(!selected.length)throw Error("Select at least one destination.");
 if(split.mode==="equal"){
  const share=Math.floor(draft.amount/selected.length), extra=draft.amount%selected.length;
  return selected.map(([to],i)=>({to,amount:share+(i<extra?1:0)}));
 }
 const weighted=selected.map(([to])=>{
  const raw=split.percent.get(to)??"";
  if(!/^\d+(?:\.\d{0,2})?$|^\.\d{1,2}$/.test(raw)||Number(raw)<=0||Number(raw)>100)throw Error("Enter a percentage for each selected account.");
  const weight=Math.round(Number(raw)*100);
  return {to,weight,amount:Math.floor(draft.amount*weight/10000),remainder:(draft.amount*weight)%10000};
 });
 const weight=sum(weighted,a=>a.weight);
 if(weight>10000)throw Error("Percentages can’t total more than 100%.");
 const extra=Math.round(draft.amount*weight/10000)-sum(weighted,a=>a.amount);
 weighted.slice().sort((a,b)=>b.remainder-a.remainder).slice(0,extra).forEach(a=>a.amount++);
 return weighted.map(({to,amount})=>({to,amount}));
}
function incomeDistribution(draft,split,fromHint){
 const destinations=opts(), optionsFlex=flexDepositOptions(draft.source);
 const initial=optionsFlex.some(([id])=>id===split.flexEntry)||split.flexEntry==="new"?split.flexEntry:(optionsFlex[0]?.[0]??"new");
 const origin=optionsFlex.length?select("flexEntry","Flex pay",[...optionsFlex,["new","Record a new deposit"]],initial):isFlexSource(draft.source)?'<p class="note">Only record a new deposit if you haven’t logged the block.</p>':"";
 const tabs=[["equal","Equal split"],["custom","Custom %"]];
 const options=destinations.map(([id,name])=>'<div class="income-destination"><label><input type="checkbox" data-destination="'+esc(id)+'"'+(split.selected.has(id)?" checked":"")+'><span>'+esc(name)+'</span></label>'+
  '<label class="income-percent" hidden><span class="sr-only">Percent for '+esc(name)+'</span><input type="number" inputmode="decimal" min=".01" max="100" step=".01" data-percent="'+esc(id)+'" value="'+esc(split.percent.get(id)??"")+'"><span aria-hidden="true">%</span></label>'+
  '<output aria-label="Amount for '+esc(name)+'"></output></div>').join("");
 form("Distribution",'<div class="income-head"><button type="button" id="income-back" class="screen-btn">‹ Back</button><p class="income-step">Step 2 of 2</p></div><div class="income-summary"><b>'+m(draft.amount)+'</b><span>'+esc(draft.source)+'</span></div>'+
  origin+'<div class="income-modes income-two segments" role="group" aria-label="Distribution method">'+tabs.map(([id,title])=>'<button type="button" data-method="'+id+'" aria-pressed="'+(split.mode===id)+'">'+title+'</button>').join("")+'</div>'+
  '<fieldset class="income-destinations"><legend>Accounts to include</legend>'+options+'</fieldset><p id="income-keep" class="income-keep" aria-live="polite"></p>',"Save Income",()=>{
   const from=sourceAccount(), parts=incomeParts({...draft,from},split).filter(a=>a.amount>0);
   if(from)return saveFlexDistribution(from,draft.amount,parts);
   if(parts.length<2)throw Error("Split the payment between at least two accounts, or go back and choose One account.");
   if(sum(parts,a=>a.amount)!==draft.amount)throw Error("The split must add up to "+m(draft.amount)+".");
   const [first,...rest]=parts;
   return save({...data,plans:[...data.plans,{id:uuid(),kind:"income",source:draft.source,amount:draft.amount,date:draft.date,from:first.to,parts:rest.map(a=>({...a,moved:draft.date})),direct:true}]},"Income saved");
 });
 const editor=$("editor"), rows=[...editor.querySelectorAll(".income-destination")], choice=editor.elements.flexEntry;
 const sourceAccount=()=>choice?.value.startsWith("logged:")?choice.value.slice(7):"";
 if(choice)choice.onchange=()=>{split.flexEntry=choice.value;update()};
 function refresh(){
  const from=sourceAccount();
  editor.querySelector('[type="submit"]').textContent=from?"Save split":"Save Income";
  for(const b of editor.querySelectorAll("[data-method]"))b.setAttribute("aria-pressed",String(b.dataset.method===split.mode));
  let parts=null;try{parts=incomeParts({...draft,from},split)}catch{}
  for(const row of rows){
   const box=row.querySelector("[data-destination]"), id=box.dataset.destination, percent=row.querySelector("[data-percent]");
   row.hidden=id===from;box.disabled=row.hidden;
   percent.parentElement.hidden=row.hidden||split.mode!=="custom"||!box.checked;percent.disabled=percent.parentElement.hidden;
   row.querySelector("output").textContent=box.checked&&parts?m(parts.find(a=>a.to===id)?.amount??0):"";
  }
  const assigned=parts?sum(parts,a=>a.amount):0;
  $("income-keep").textContent=parts?(from?(assigned<draft.amount?label(from)+": "+m(draft.amount-assigned):""):"Split total: "+m(assigned)+" of "+m(draft.amount)):"";
 }
 function update(){err("");refresh()}
 for(const b of editor.querySelectorAll("[data-method]"))b.onclick=()=>{split.mode=b.dataset.method;update()};
 for(const box of editor.querySelectorAll("[data-destination]"))box.onchange=()=>{if(box.checked){split.selected.add(box.dataset.destination)}else{split.selected.delete(box.dataset.destination)}update()};
 for(const field of editor.querySelectorAll("[data-percent]"))field.oninput=()=>{split.percent.set(field.dataset.percent,field.value);update()};
 $("income-back").onclick=()=>incomeForm(fromHint,draft,split);
 sheet.scrollTop=0;$("sheet-title").tabIndex=-1;$("sheet-title").focus({preventScroll:true});refresh();
}
function planForm(kind,fromHint=""){
 if(kind==="flex"&&data.accounts.length===1&&unplanned(data.accounts[0].id)>0)return accountForm(()=>planForm(kind,fromHint));
 const flex=kind==="flex";if(!flex&&!data.accounts.length)return accountForm(()=>planForm(kind,fromHint));const eligible=flex?data.accounts.filter(a=>unplanned(a.id)>0):data.accounts;
 if(!eligible.length)return flash("No Flex blocks are ready to split.");
 const from=(eligible.find(a=>a.id===fromHint)??eligible.find(a=>a.id===data.flex)??eligible[0]).id;
 form(flex?"Split Flex pay":"Add income",(flex?"":input("source","Income source",{placeholder:"e.g. Paycheck"}))+select("from",flex?"Flex account":"Deposited into",eligible.map(a=>[a.id,a.name]),from)+amountIn("Amount ($)",{value:flex?unplanned(from)/100:""})+(flex?'<p class="note" id="available"></p>':dateIn("Date received"))+'<h2 class="alloc-title">Distribution</h2><div id="alloc"></div><button id="more" type="button" class="screen-btn">+ Another account</button><p class="note" id="keep"></p>',flex?"Save split":"Save income",f=>{
  const from=accountVal(f,"from"),amount=moneyVal(f,"amount"),date=flex?today():checked(f),source=flex?"Amazon Flex":textVal(f,"source"), parts=[];
  if(!flex&&/^(amazon\s+)?flex$/i.test(source))throw Error("Flex pay is added when you log a block. Use Split Flex pay.");if(flex&&amount>unplanned(from))throw Error("The split can’t exceed "+m(unplanned(from))+" for "+label(from)+".");
  for(let i=0;i<5;i++){const to=f.get("to"+i),raw=f.get("part"+i);if(!to&&!raw)continue;if(!to||!ac(to)||to===from||parts.some(x=>x.to===to))throw Error("Choose a different destination for each amount.");parts.push({to,amount:moneyVal(f,"part"+i),moved:flex?date:null})}
  if(sum(parts,a=>a.amount)>amount)throw Error("Distribution can’t exceed this amount.");
  if(flex&&!parts.length)throw Error("Add at least one destination.");
  return save({...data,plans:[...data.plans,{id:uuid(),kind,from,source,amount,date,parts,...(flex?{recordedOnSave:true}:{})}]},flex?"Split recorded":"Income recorded");
 });
 const frm=$("editor"), source=frm.elements.from, alloc=$("alloc"), more=$("more");
 let count=0;
 function refresh(){
  if(flex)$("available").textContent="Flex pay in "+label(source.value)+": "+m(unplanned(source.value));
  const amount=cash(frm.elements.amount.value), parts=Array.from({length:count},(_,i)=>cash(frm.elements["part"+i].value));
  const keep=amount-parts.reduce((s,n)=>s+(n||0),0);
  $("keep").textContent=keep>0?label(source.value)+": "+m(keep):keep<0?"The split exceeds the amount entered.":"";
  more.hidden=count>=Math.min(5,opts(source.value).length);
 }
 function reset(){alloc.innerHTML=allocationFields(source.value);count=opts(source.value).length?1:0;refresh()}
 more.onclick=()=>{if(count<5&&count<opts(source.value).length){alloc.insertAdjacentHTML("beforeend",addLine(source.value,count++));refresh()}};
 source.onchange=()=>{if(flex)frm.elements.amount.value=unplanned(source.value)/100;reset()};
 frm.addEventListener("input",refresh);reset();
}
function splitTag(id){const [pid,index]=id.split(":");return [pid,Number(index)]}
function togglePlan(id,old=false){
 const [pid,index]=splitTag(id),k=old?"legacy":"plans";
 const p=data[k].find(x=>x.id===pid);if(!p?.parts[index]||(!old&&(p.recordedOnSave||p.direct)))return;
 save({...data,[k]:data[k].map(x=>x.id!==pid?x:{...x,parts:x.parts.map((part,i)=>i!==index?part:old?{...part,done:!part.done}:{...part,moved:part.moved?null:today()})})},"Transfer updated");
}
function previewBackupImport(incoming){
 const snapshot=data, merged=mergeEarnmapBackup(snapshot,incoming);
 const amount=new TextEncoder().encode(JSON.stringify(merged.state)).length;
 if(amount>3*1024*1024-512)throw Error("This import is too large for cloud saves.");
 const labels={accounts:"Accounts",routes:"Flex blocks",scheduled:"Scheduled Flex blocks",plans:"Income and distributions",tx:"Transactions",bills:"Bills",legacy:"Earlier payouts"};
 const additions=Object.entries(merged.added).filter(([,n])=>n>0);
 const settingsChanged=merged.state.profile!==snapshot.profile||merged.state.flex!==snapshot.flex||merged.state.preset!==snapshot.preset||merged.state.paycheck!==snapshot.paycheck;
 if(!additions.length&&!settingsChanged){open("Nothing new to import",'<p class="note">There are no new entries to add. Your account hasn’t changed.</p>');return;}
 const balanceChange=merged.added.accounts||merged.added.plans||merged.added.tx||merged.state.routes.slice(snapshot.routes.length).some(r=>r.account);
 const rows=additions.map(([k,n])=>'<li><span>'+labels[k]+'</span><b>'+n+'</b></li>').join("");
 const text=balanceChange?"Existing entries stay in place. New transactions can change your balances.":merged.added.routes?"Flex pay is included in income totals. Account balances stay the same.":"Existing entries and balances stay in place.";
 open("Review import",'<p class="note">'+esc(text)+'</p><ul class="backup-preview">'+rows+(settingsChanged?'<li><span>Missing profile or settings</span><b>Added</b></li>':"")+'</ul>'+(merged.skipped?'<p class="backup-skipped">'+merged.skipped+' existing or conflicting '+(merged.skipped===1?"item":"items")+' skipped.</p>':"")+'<button type="button" id="confirm-import" class="primary">Import data</button>');
 $("confirm-import").onclick=()=>{
  if(data!==snapshot){try{previewBackupImport(incoming)}catch(e){flash(e.message)}return;}
  if(save(merged.state,"Import saved"))sheet.close();
 };
}
function settings(fromWallet=false){
 open("Settings",(fromWallet?button("‹ Wallet","wallet","screen-btn wallet-back"):"")+
  '<div class="stack settings-list"><button type="button" data-act="cloud-account">Earnmap account</button><button type="button" id="flexpref">Flex deposit account</button><button type="button" id="import">Import backup</button><button type="button" id="export">Export backup</button></div>'+
  '<button type="button" class="secondary settings-signout" data-act="cloud-signout">Sign out</button><input type="file" id="selectfile" hidden accept=".json,application/json">');
 if(fromWallet){body.querySelector(".wallet-back").focus({preventScroll:true});sheet.scrollTop=0;}
 $("flexpref").onclick=()=>flexForm();
 $("export").onclick=()=>saveBackup(data);
 const picker=$("selectfile");
 $("import").onclick=()=>picker.click();
 picker.onchange=async()=>{
  const f=picker.files[0];picker.value="";if(!f)return;
  if(f.size>12*1024*1024){flash("This backup is too large.");return;}
  let candidate;
  try{const raw=JSON.parse(await f.text());candidate=raw?.version===2?raw:migrate(raw);if(!valid(candidate))throw Error();}
  catch{flash("This file isn’t a valid Earnmap backup.");return;}
  if(!picker.isConnected)return;
  try{previewBackupImport(dropUnusedPresets(candidate))}catch(e){flash(e.message);}
 };
}
function act(a,id=""){
 if(document.body.dataset.auth!=="unlocked")return;
 if(a.startsWith("cloud-")&&typeof cloudAction==="function"){cloudAction(a);return;}
 if(Object.hasOwn(titles,a)){if(sheet.open)sheet.close();go(a);return}
 if(a==="profile-edit"){editProfile();return}
 if(a==="wallet"){openWallet();return}
 if(a==="wallet-settings"){settings(true);return}
 if(a==="wallet-privacy"){walletPrivate=!walletPrivate;walletRefresh();return}
 if(a==="wallet-account"){
  if(!ac(id))return;walletExpanded=walletExpanded===id?"":id;walletRefresh();
  document.querySelector('[data-act="wallet-account"][data-id="'+id+'"]')?.focus({preventScroll:true});return;
 }
 if(a==="home-breakdown-view"){selectHomeBreakdown(id);return}
 if(a==="home-breakdown-detail"){homeBreakdownDetails(id);return}
 if(a==="dashboard-progress-day"){
  const card=$("dashboard-progress-card");
  if(card&&okDate(id)){
   dashboardProgressDate=id;
   card.innerHTML=dashboardProgress();
   card.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  }
  return;
 }
 if(a==="routes-day-details"){routeDayDetails(id);return}
 if(a==="routes-slide"){jumpRoutesSlide(Number(id));return}
 if(a==="routes-summary-period"){
  const card=$("routes-summary-slide");if(!card||!["week","month"].includes(id)||id===routeSummaryPeriod)return;
  routeSummaryPeriod=id;card.innerHTML=routeSummarySlide();
  card.querySelector('[data-id="'+id+'"]')?.focus({preventScroll:true});return;
 }
 if(a==="dashboard-slide"){jumpDashboard(Number(id));return}
 if(a==="paycheck-setup"){paycheckSetup();return}
 if(a==="paycheck-receive"){paycheckReceive(id);return}
 if(a==="paycheck-remove"){approve("Remove paycheck schedule?","Recorded paychecks won’t change.","Remove schedule",()=>save({...data,paycheck:null},"Schedule removed"));return}
 if(a==="home-activity-details"){activityRange={mode:"week",offset:0,months:"3",from:"",to:"",sort:"newest",focus:"",spend:""};showActivityDetails();return}
 if(a==="activity-mode"){if(!["week","month","months"].includes(id))return;activityRange.mode=id;activityRange.offset=0;activityRange.focus="";activityRange.spend="";showActivityDetails('[data-act="activity-mode"][aria-pressed="true"]');return}
 if(a==="activity-step"){if(!["-1","1"].includes(id))return;const n=activityRange.offset+Number(id);if(n>0||n< -120)return;activityRange.offset=n;activityRange.focus="";activityRange.spend="";showActivityDetails('[data-act="activity-step"][data-id="'+id+'"]:not(:disabled)');return}
 if(a==="activity-point-bars"||a==="activity-point-net"){
  const n=Number(id),z=activityModel().series[n];if(!Number.isInteger(n)||!z)return;
  activityRange.focus=activityRange.focus===z.d?"":z.d;activityRange.spend="";
  showActivityDetails('[data-act="'+a+'"][data-id="'+n+'"]');return;
 }
 if(a==="activity-clear"){activityRange.focus="";activityRange.spend="";showActivityDetails('[data-act="activity-point-bars"]');return}
 if(a==="activity-spend"){
  if(!["bills","other"].includes(id))return;
  activityRange.spend=activityRange.spend===id?"":id;
  showActivityDetails('button[data-act="activity-spend"][data-id="'+id+'"]');return;
 }
 if(a==="activity-sort-toggle"){const menu=$("activity-sort-options");if(menu)activitySort(menu.hidden,!menu.hidden);return}
 if(a==="activity-sort-choice"){if(!["oldest","newest"].includes(id))return;activityRange.sort=id;showActivityDetails("#activity-sort-button");return}
 if(a==="home-day"){selectHomeDay(id);return}
 if(a==="home-day-detail"){homeDayDetails(id);return}
 if(a.startsWith("report-")){reportAction(a,id);return}
 if(a==="open-month"){monthBack=page;page="budget";monthOpen=true;monthOffset=0;render();window.scrollTo(0,0);return}
 if(a==="close-month"){go(monthBack);return}
 if(a==="month-older"||a==="month-newer"){changeMonth(a==="month-older"?-1:1,a);return}
 if(a==="budget-quick"){quickActions();return}
 if(a==="budget-pay-step"){if(id==="1"||id==="-1")changeBudgetPay(Number(id),true);return}
 if(a==="budget-bill-view"){if(!["due","paid"].includes(id))return;budgetBillView=id;render();view.querySelector('[data-act="budget-bill-view"][aria-pressed="true"]')?.focus({preventScroll:true});return}
 if(a==="budget-bill"){const [bid,due]=id.split(":");if(okDate(due))billDetails(bid,due);return}
 if(a==="budget-detail"){monthOffset=0;monthDetails(id);return}
 if(a==="month-detail"){monthDetails(id);return}
 if(a==="account"){accountReturn={page,y:window.scrollY};go("accounts",id);return}
 if(a==="account-back"){go(accountReturn.page);window.scrollTo(0,accountReturn.y);return}
 if(a==="settings"){settings();return}
 if(a==="scheduled-block"){scheduledBlock(id);return}
 if(a==="schedule-block"||a==="edit-scheduled"){routeForm(id,"schedule");return}
 if(a==="complete-block"){routeForm(id,"complete");return}
 if(a==="checkin-no"){blockNotFinished(id);return}
 if(a==="checkin-later"){
  if((data.scheduled??[]).some(r=>r.id===id))blockCheckinSnoozes.set(id,Date.now()+15*60000);
  sheet.close();refreshBlockCheckins();return;
 }
 if(a==="cancel-scheduled"){
  approve("Cancel scheduled block?","This removes the estimate. Your balances won’t change.","Cancel block",()=>save({...data,scheduled:(data.scheduled??[]).filter(x=>x.id!==id)},"Scheduled block removed"));return;
 }
 if(a==="route")routeForm(id);
 else if(a==="route-week-details"){
  routeMode="history";period="week";offset=routeWeekOffset;routeHistoryView="list";routeFilter="all";
  render();window.scrollTo(0,0);
  view.querySelector('[data-act="route-mode"]')?.focus({preventScroll:true});
 }
 else if(a==="routes-options")routesOptions()
 else if(a==="route-history-view"||a==="route-filter"){
  if(a==="route-history-view"&&(["list","calendar"].includes(id)||(id==="agenda"&&period==="month")))routeHistoryView=id;
  if(a==="route-filter"&&Object.hasOwn(routeFilterLabels,id))routeFilter=id;
  if(period!=="all")offset=Math.min(offset,lastRoutePeriod(period));
  routeCalendarOffset=Math.min(routeCalendarOffset,lastRoutePeriod("month"));
  if(sheet.open)sheet.close();render();
  view.querySelector('[data-act="routes-options"]')?.focus({preventScroll:true});
 }
 else if(a==="route-calendar-older"||a==="route-calendar-newer"){
  routeCalendarOffset=Math.min(lastRoutePeriod("month"),routeCalendarOffset+(a==="route-calendar-older"?-1:1));
  render();
  (view.querySelector('[data-act="'+a+'"]:not(:disabled)')??view.querySelector('[data-act="route-calendar-older"]'))?.focus({preventScroll:true});
 }
 else if(a==="route-calendar-day"){
  const blocks=historyBlocks(id,id);
  open(display(id),blocks.length?'<div class="panel">'+routeBlockItems(blocks)+'</div>':nothing("No blocks on this day"));
 }
 else if(a==="route-mode"){routeMode=id;render();view.querySelector('[data-act="route-mode"]')?.focus({preventScroll:true})}
 else if(a==="period"){period=id;offset=0;if(id!=="month"&&routeHistoryView==="agenda")routeHistoryView="calendar";render();view.querySelector('[data-act="period"][data-id="'+id+'"]')?.focus({preventScroll:true})}
 else if(a==="older"){offset--;render()}
 else if(a==="newer"&&offset<lastRoutePeriod(period)){offset++;render()}
 else if(a==="newaccount")accountForm();
 else if(a==="edit-account")editAccount(id);
 else if(a==="balance")balanceForm(id);
 else if(a==="transfer")txForm("transfer","",id);
 else if(a==="transfer-in")txForm("transfer","","",id);
 else if(a==="expense")txForm("expense");
 else if(a==="spend")txForm("spend","",id);
 else if(a==="income")incomeForm(id);
 else if(a==="balance-jump")jumpBalance(Number(id));
 else if(a==="planflex")planForm("flex");
 else if(a==="bill")billDetails(id);
 else if(a==="newbill")billPicker();
 else if(a==="editbill")billForm(id);
 else if(a==="bill-custom")billForm("");
 else if(a==="bill-preset"){const name=billPresets[Number(id)];if(name)billForm("",name);}
 else if(a==="billpay")txForm("spend",id);
 else if(a==="deletebill")approve("Remove bill?","Recorded payments stay in account activity.","Remove bill",()=>save({...data,bills:data.bills.filter(b=>b.id!==id)},"Bill removed"));
 else if(a==="move"||a==="move-old")togglePlan(id,a==="move-old");
 else if(a==="plan"){if(sheet.open)sheet.close();go("budget")}
 else if(a==="flexaccount"){
  if(data.flex===id){flash("This account already receives new Flex blocks.");return}
  save({...data,flex:id},"New Flex blocks go to "+label(id));
 }
 else if(a==="delete-route")approve("Delete this block?","The pay is also removed from its account.","Delete block",()=>{
  const r=data.routes.find(r=>r.id===id),next={...data,routes:data.routes.filter(r=>r.id!==id)};
  if(r?.account&&unplanned(r.account,next)<0)throw Error("Remove the related Flex split first.");return save(next,"Block removed");
 });
 else if(a==="remove-plan"){
  const p=data.plans.find(p=>p.id===id);if(!p)return;if(!p.recordedOnSave&&!p.direct&&p.parts.some(x=>x.moved)){flash("Undo moved amounts before removing this entry.");return}
  approve("Remove this entry?",p.direct?"This removes the income from every account in the split.":p.kind==="income"?"The income will be removed from its account.":p.recordedOnSave?"This reverses the split in Routebook. The original Flex pay stays recorded.":"The Flex pay stays in its account.","Remove entry",()=>save({...data,plans:data.plans.filter(p=>p.id!==id)},"Entry removed"));
 }
 else if(a==="tx"){
  const t=data.tx.find(t=>t.id===id);if(!t)return;
  approve("Remove activity?",esc(t.label)+" · "+display(t.date)+" · "+m(Math.abs(t.amount))+". The balance will update.","Remove activity",()=>save({...data,tx:data.tx.filter(t=>t.id!==id)},"Activity removed"));
 }
}
for(const k of Object.keys(titles)){const b=$(k);if(b)b.onclick=()=>{if(document.body.dataset.auth==="unlocked")go(k)}}
$("quick-actions").onclick=quickActions;
sheet.addEventListener("close",()=>{if(reloadPending){location.reload();return}if(dialogFocus?.isConnected)dialogFocus.focus({preventScroll:true});dialogFocus=null;});
view.addEventListener("toggle",e=>{
 const group=e.target;if(page!=="routes"||routeMode!=="history"||!group.isConnected||!group.matches("details[data-route-day]"))return;
 const d=group.dataset.routeDay;if(group.open)routeHistoryOpen.add(d);else routeHistoryOpen.delete(d);
},true);
for(const element of [view,body])element.onclick=e=>{if(element===body&&!e.target.closest(".activity-sort-wrap")&&$("activity-sort-options")&&!$("activity-sort-options").hidden)activitySort(false);const b=e.target.closest("[data-act]");if(b)act(b.dataset.act,b.dataset.id)};
render();
window.addEventListener("focus",()=>{refreshGreeting();refreshBlockCheckins()});
window.addEventListener("pageshow",refreshBlockCheckins);
document.addEventListener("visibilitychange",()=>{if(!document.hidden){refreshGreeting();refreshBlockCheckins()}});
setInterval(refreshGreeting,60000);
if("serviceWorker" in navigator){
  const hadController=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{if(!hadController)return;if(sheet.open)reloadPending=true;else location.reload();},{once:true});
  navigator.serviceWorker.register("/sw.js").catch(()=>{});
}
