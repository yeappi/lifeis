const crypto = require('node:crypto');
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&b.length>0&&crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(),crypto.createHash('sha256').update(b).digest());
function validSub(s){
  if(!s||typeof s.endpoint!=='string'||s.endpoint.length>2048||!s.keys)throw Error('subscription');
  const u=new URL(s.endpoint);
  const allowed=u.hostname==='web.push.apple.com'||u.hostname.endsWith('.web.push.apple.com')||u.hostname==='fcm.googleapis.com'||u.hostname==='updates.push.services.mozilla.com';
  if(!allowed||u.protocol!=='https:'||u.username||u.password||u.port||u.hash)throw Error('endpoint');
  for(const [k,len] of [['p256dh',65],['auth',16]]){const v=s.keys[k];if(typeof v!=='string'||! /^[A-Za-z0-9_-]+$/.test(v))throw Error('keys');const raw=Buffer.from(v,'base64url');if(raw.length!==len||raw.toString('base64url')!==v)throw Error('keys');}
  crypto.ECDH.convertKey(Buffer.from(s.keys.p256dh,'base64url'),'prime256v1',undefined,undefined,'uncompressed');
  return {endpoint:u.href,keys:{p256dh:s.keys.p256dh,auth:s.keys.auth}};
}
function deviceToken(s){return 'dev1.'+crypto.createHmac('sha256',process.env.PUSH_WORKER_TOKEN).update('lifeis-device-v1\0').update(JSON.stringify(s)).digest('base64url');}
async function rpc(name,args){
  const r=await fetch(process.env.PUSH_DB_URL.replace(/\/$/,'')+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:process.env.PUSH_DB_SERVICE_KEY,Authorization:'Bearer '+process.env.PUSH_DB_SERVICE_KEY,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('database '+r.status);
  return r.json();
}
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  const action=req.query.action;
  if(!process.env.PUSH_PUBLIC_KEY||!process.env.PUSH_DB_URL||!process.env.PUSH_DB_SERVICE_KEY||!process.env.PUSH_WORKER_TOKEN)return res.status(503).json({error:'not configured'});
  if(req.method==='GET'&&action==='key')return res.json({publicKey:process.env.PUSH_PUBLIC_KEY});
  if(req.method!=='POST')return res.status(405).json({error:'method'});
  const auth=req.headers.authorization||'';
  try{
    if(action==='claim'||action==='claim-v2'){
      if(!eq(auth,'Bearer '+process.env.PUSH_WORKER_TOKEN))return res.status(401).json({error:'auth'});
      const jobs=await rpc('lifeis_push_claim',{});
      if(action==='claim-v2')jobs.push(...await rpc('lifeis_push_claim_plans',{}));
      const v2=String(req.headers['x-worker-version']||'')>='2';
      return res.json({jobs:jobs.filter(j=>j.kind!=='eng').map(j=>j.kind==='visitor'&&!v2?{...j,kind:'event'}:j)});
    }
    if(!['register','plan'].includes(action))return res.status(404).json({error:'action'});
    const allowed=(process.env.PUSH_ALLOWED_ORIGINS||'').split(',').map(s=>s.trim());
    if(!allowed.includes(req.headers.origin))return res.status(403).json({error:'origin'});
    let b,s;try{b=typeof req.body==='string'?JSON.parse(req.body):req.body;if(JSON.stringify(b).length>8192)throw Error('size');s=validSub(b.subscription);}catch{return res.status(400).json({error:'request'});}
    const token=deviceToken(s);
    if(action==='register')return res.json({token});
    if(!eq(auth,'Bearer '+token))return res.status(401).json({error:'auth'});
    const id=crypto.createHash('sha256').update(s.endpoint).digest('hex');
    if(action==='plan'){
      const kinds=['hun','cln','mood','pre_dying','dying','pre_death','death','hatch','omen','evolve','outing','event','visitor'];
      const now=Date.now();
      if(!Number.isSafeInteger(b.revision)||Math.abs(b.revision-now)>300000||!Array.isArray(b.jobs)||b.jobs.length>16)return res.status(400).json({error:'plan'});
      const seen=new Set();const jobs=[];
      for(const j of b.jobs){if(j?.kind==='eng')continue;if(!j||typeof j.key!=='string'||! /^[A-Za-z0-9:_-]{1,100}$/.test(j.key)||seen.has(j.key)||!kinds.includes(j.kind)||!Number.isSafeInteger(j.due)||j.due<now-60000||j.due>now+49*3600000)return res.status(400).json({error:'job'});seen.add(j.key);jobs.push({key:j.key,kind:j.kind,due:j.due});}
      const ok=await rpc('lifeis_push_replace_plan',{p_id:id,p_sub:s,p_revision:b.revision,p_jobs:jobs});
      return ok?res.json({ok:true}):res.status(429).json({error:'plan rejected'});
    }
    return res.status(404).json({error:'action'});
  }catch(e){console.error('push api:',e.message);return res.status(502).json({error:'backend'});}
};
