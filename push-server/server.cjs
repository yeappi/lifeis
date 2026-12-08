'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const webpush=require('web-push');
const root=path.resolve(__dirname,'..');
const dir=process.env.DATA_DIR||'/data';
const origin=new URL(process.env.PUBLIC_ORIGIN).origin;
if(!origin.startsWith('https://'))throw Error('PUBLIC_ORIGIN must use HTTPS');
fs.mkdirSync(dir,{recursive:true});
function load(name,fallback){const p=path.join(dir,name);return fs.existsSync(p)?JSON.parse(fs.readFileSync(p,'utf8')):fallback();}
function store(name,value){const p=path.join(dir,name);fs.writeFileSync(p+'.tmp',JSON.stringify(value),{mode:0o600});fs.renameSync(p+'.tmp',p);}
const keys=load('vapid.json',()=>{const k=webpush.generateVAPIDKeys();store('vapid.json',k);return k;});
webpush.setVapidDetails(origin,keys.publicKey,keys.privateKey);
let jobs=load('jobs.json',()=>[]);
function saveJobs(){store('jobs.json',jobs);}
const files={'/':'index.html','/index.html':'index.html','/manifest.json':'manifest.json','/sw.js':'sw.js','/push-test.html':'push-test.html','/icon-180.png':'icon-180.png','/icon-192.png':'icon-192.png','/icon-512.png':'icon-512.png'};
const mime={'.html':'text/html; charset=utf-8','.json':'application/json','.js':'text/javascript; charset=utf-8','.png':'image/png'};
function reply(res,status,data){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
function subscription(s){
  if(!s||typeof s.endpoint!=='string'||s.endpoint.length>2048||!s.keys)throw Error('invalid subscription');
  const u=new URL(s.endpoint);
  const allowed=u.hostname==='web.push.apple.com'||u.hostname.endsWith('.web.push.apple.com')||u.hostname==='fcm.googleapis.com'||u.hostname==='updates.push.services.mozilla.com';
  if(!allowed||u.protocol!=='https:'||u.username||u.password||u.port||u.hash)throw Error('unsupported endpoint');
  for(const k of ['p256dh','auth'])if(typeof s.keys[k]!=='string'||! /^[A-Za-z0-9_-]{16,128}$/.test(s.keys[k]))throw Error('invalid keys');
  return {endpoint:u.href,keys:{p256dh:s.keys.p256dh,auth:s.keys.auth}};
}
async function send(s,delay){await webpush.sendNotification(s,JSON.stringify({title:'おまえっちからお知らせ！',body:delay?'1分前に予約した通知だよ。':'LIFEBOOKからのテスト通知だよ。',tag:delay?'omaecchi-test-later':'omaecchi-test-now'}),{TTL:300,timeout:10000});}
let busy=false;
async function tick(){
  if(busy)return;busy=true;
  try{while(true){const i=jobs.findIndex(j=>j.due<=Date.now());if(i<0)break;
    const j=jobs[i];jobs.splice(i,1);saveJobs();if(Date.now()-j.due>300000)continue;
    try{await send(j.sub,60);console.log('scheduled push accepted');}catch(e){console.error('scheduled push failed',e.statusCode||e.name);}
  }}finally{busy=false;}
}
setInterval(()=>tick().catch(e=>console.error('scheduler error',e.name)),1000);
const rate=new Map();
async function body(req){let n=0;const chunks=[];for await(const c of req){n+=c.length;if(n>8192)throw Error('request too large');chunks.push(c);}return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
http.createServer(async(req,res)=>{
  try{
    const p=new URL(req.url,'http://localhost').pathname;
    if(req.method==='GET'&&p==='/api/push/key')return reply(res,200,{publicKey:keys.publicKey});
    if(req.method==='POST'&&['/api/push/test','/api/push/cancel'].includes(p)){
      if(req.headers.origin!==origin)return reply(res,403,{error:'origin'});
      let b,s;try{b=await body(req);s=subscription(b.subscription);}catch{return reply(res,400,{error:'invalid request'});}
      if(p.endsWith('/cancel')){jobs=jobs.filter(j=>j.sub.endpoint!==s.endpoint);saveJobs();return reply(res,200,{ok:true});}
      if(![0,60].includes(b.delay))return reply(res,400,{error:'delay'});
      const now=Date.now();
      for(const [k,v] of rate)if(now-v>60000)rate.delete(k);
      if(rate.size>=100||now-(rate.get(s.endpoint)||0)<3000)return reply(res,429,{error:'rate limit'});
      rate.set(s.endpoint,now);
      if(b.delay===60){if(jobs.length>=100&&!jobs.some(j=>j.sub.endpoint===s.endpoint))return reply(res,429,{error:'queue full'});jobs=jobs.filter(j=>j.sub.endpoint!==s.endpoint);jobs.push({due:now+60000,sub:s});saveJobs();return reply(res,200,{ok:true,scheduled:true});}
      try{await send(s,0);return reply(res,200,{ok:true});}catch(e){console.error('immediate push failed',e.statusCode||e.name);return reply(res,502,{error:'push rejected'});}
    }
    if(req.method==='GET'&&Object.hasOwn(files,p)){const f=files[p];res.writeHead(200,{'Content-Type':mime[path.extname(f)],'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});return fs.createReadStream(path.join(root,f)).pipe(res);}
    reply(res,404,{error:'not found'});
  }catch(e){console.error('request error',e.name);if(!res.headersSent)reply(res,500,{error:'server error'});else res.end();}
}).listen(8080,'0.0.0.0',()=>console.log('omaecchi push test ready'));
