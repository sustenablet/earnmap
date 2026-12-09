import a from 'node:assert/strict';
const origin='http://localhost:8761',url=origin+'/api/account';
const uid='test'+Date.now();
async function post(action,field={},cookie='',over={}){
 const r=await fetch(url,{method:'POST',headers:{origin,cookie,'content-type':'application/json',...over},body:JSON.stringify({action,...field})});
 const j=await r.json();return {s:r.status,j,cookie:r.headers.get('set-cookie')?.split(';')[0],headers:r.headers}
}
const p='Purple grape 7910?';
a.equal((await post('load')).s,401);
a.equal((await post('signup',{username:uid,password:p},'',{origin:'https://elsewhere.invalid'})).s,403);
const user=await post('signup',{username:uid,password:p});a.equal(user.s,200);
a.match(user.headers.get('set-cookie'),/Secure; HttpOnly; SameSite=Strict/);a.equal(user.j.recovery.length,32);
const payload={version:2,accounts:[{id:'checking',name:'Test Checking',type:'Checking',opening:17500}],flex:null,routes:[],plans:[],tx:[],bills:[],legacy:[],preset:[]};
a.equal((await post('save',{revision:0,state:{bad:true}},user.cookie)).s,400);
a.equal((await post('save',{revision:0,state:payload},user.cookie)).j.revision,1);
a.equal((await post('save',{revision:0,state:payload},user.cookie)).s,409);
const b=await post('signup',{username:uid+'b',password:p});a.equal(b.s,200);a.equal((await post('load',{},b.cookie)).j.state,null);
const signedIn=await post('signin',{username:uid,password:p});a.deepEqual((await post('load',{},signedIn.cookie)).j.state,payload);
a.equal((await post('signin',{username:uid,password:'wrong password 78'})).s,401);
const reset=await post('recover',{username:uid,password:'New long password 39',recovery:user.j.recovery});a.equal(reset.s,200);
a.notEqual(reset.j.recovery,user.j.recovery);a.equal((await post('load',{},signedIn.cookie)).s,401);
a.deepEqual((await post('load',{},reset.cookie)).j.state,payload);
const planned={id:'scheduled',date:'2026-12-11',pay:9200,minutes:240,startTime:'17:30'};
const scheduled={...payload,scheduled:[planned]};
a.equal((await post('save',{revision:1,state:scheduled},reset.cookie)).j.revision,2);
a.deepEqual((await post('load',{},reset.cookie)).j.state,scheduled);
const completed={...planned,account:'checking'};
a.equal((await post('save',{revision:2,state:{...scheduled,routes:[completed]}},reset.cookie)).s,400);
a.equal((await post('save',{revision:2,state:{...scheduled,scheduled:[],routes:[completed]}},reset.cookie)).j.revision,3);
a.equal((await post('signout',{},reset.cookie)).s,200);a.equal((await post('load',{},reset.cookie)).s,401);
console.log('API: signed-out rejection, cross-origin rejection, account isolation, conflict protection, recovery-key rotation, old sessions revoked, signout.');
