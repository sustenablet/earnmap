import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {accountHandler} from '../api/account.mjs';
let serial=0;
const values=new Map();
const api=accountHandler({
 async read(path){const x=values.get(path);return x?structuredClone(x):null},
 async write(path,value,etag){const old=values.get(path);if(old?.etag!==etag)return false;values.set(path,{value:structuredClone(value),etag:String(++serial)});return true},
 async remove(path){values.delete(path)}
});
process.env.EARNMAP_AUTH_SECRET='local-test-secret-not-for-production-use-'.repeat(2);
process.env.EARNMAP_TEST_ORIGIN='http://localhost:8761';
const publicFiles=new Set(['index.html','style.css','app.js','cloud.js','gate.js','import-merge.js','app.webmanifest','sw.js','earnmap-180.png','earnmap-192.png','earnmap-512.png']);
const types={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json'};
createServer(async(req,res)=>{
 const url=new URL(req.url,process.env.EARNMAP_TEST_ORIGIN);
 if(url.pathname==='/api/account')return api(req,res);
 const f=url.pathname==='/'?'index.html':url.pathname.slice(1);
 if(!publicFiles.has(f)){res.statusCode=404;return res.end();}
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Content-Type',types[f.split('.').at(-1)]);
 res.end(await readFile(new URL('../'+f,import.meta.url)));
}).listen(8761,'::',()=>console.log('test server ready'));
