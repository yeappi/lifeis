const crypto=require('node:crypto');
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='POST')return res.status(405).json({error:'method'});
  const allowed=(process.env.PUSH_ALLOWED_ORIGINS||'').split(',').map(s=>s.trim());
  if(!allowed.includes(req.headers.origin))return res.status(403).json({error:'origin'});
  if(!process.env.PUSH_DB_URL||!process.env.PUSH_DB_SERVICE_KEY||!process.env.PUSH_WORKER_TOKEN)return res.status(503).json({error:'configuration'});
  let b;
  try{b=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!b||JSON.stringify(b).length>12000||typeof b.message!=='string'||!b.message.trim()||b.message.length>2000||typeof b.id!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(b.id))throw Error('validation');}catch{return res.status(400).json({error:'request'});}
  // Store a keyed, daily-changing rate bucket instead of the raw IP.
  const ip=String(req.headers['x-real-ip']||req.headers['x-forwarded-for']||'unknown').split(',')[0].trim().slice(0,128);
  const bucket=crypto.createHmac('sha256',process.env.PUSH_WORKER_TOKEN).update('lifeis-feedback:'+new Date().toISOString().slice(0,10)+':'+ip).digest('hex');
  try{
    const r=await fetch(process.env.PUSH_DB_URL.replace(/\/$/,'')+'/rest/v1/rpc/lifeis_submit_feedback',{method:'POST',headers:{apikey:process.env.PUSH_DB_SERVICE_KEY,Authorization:'Bearer '+process.env.PUSH_DB_SERVICE_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_id:b.id,p_message:b.message.trim(),p_bucket:bucket}),signal:AbortSignal.timeout(10000)});
    if(!r.ok)throw Error('database '+r.status);
    const result=await r.json();return result===true?res.json({ok:true}):res.status(429).json({error:'rate'});
  }catch(e){console.error('feedback:',e.message);return res.status(502).json({error:'backend'});}
};
