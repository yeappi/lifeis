'use strict';
const fs=require('node:fs');
const path=require('node:path');
const webpush=require('web-push');
const dir=process.env.DATA_DIR||'/data';
fs.mkdirSync(dir,{recursive:true});
const keyfile=path.join(dir,'vapid.json');
if(!fs.existsSync(keyfile))fs.writeFileSync(keyfile,JSON.stringify(webpush.generateVAPIDKeys()),{mode:0o600,flag:'wx'});
const keys=JSON.parse(fs.readFileSync(keyfile,'utf8'));
if(process.argv.includes('--key')){console.log(keys.publicKey);process.exit(0);}
const endpoint=new URL(process.env.PUSH_API_URL);
if(endpoint.protocol!=='https:'||!process.env.PUSH_WORKER_TOKEN)throw Error('missing worker config');
endpoint.searchParams.set('action','claim');
webpush.setVapidDetails(endpoint.origin,keys.publicKey,keys.privateKey);
async function tick(){
  const r=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+process.env.PUSH_WORKER_TOKEN},signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('queue HTTP '+r.status);
  const {jobs}=await r.json();
  for(const j of jobs){
    try{
      await webpush.sendNotification(j.subscription,JSON.stringify({title:'おまえっちからお知らせ！',body:j.delay_seconds?'1分前に予約した通知だよ。':'LIFEBOOKからのテスト通知だよ。',tag:j.delay_seconds?'omaecchi-test-later':'omaecchi-test-now'}),{TTL:300,timeout:10000});
      console.log('push accepted');
    }catch(e){console.error('push failed',e.statusCode||e.name);}
  }
}
(async()=>{console.log('worker ready');while(true){let delay=15000;try{await tick();}catch(e){console.error('queue poll failed',e.message);delay=60000;}await new Promise(r=>setTimeout(r,delay));}})();
