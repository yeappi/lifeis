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
endpoint.searchParams.set('action','claim-v2');
const messages={hun:['おなかがすいたかも','そろそろごはんをあげてね。'],cln:['お部屋が汚れてきたかも','そうじしてあげよう。'],eng:['眠くなってきたかも','おやすみさせてあげよう。'],mood:['さみしがっているかも','少し遊んであげてね。'],pre_dying:['おまえっちが危ない！','このままだと瀕死になるかも。'],dying:['たすけて！','瀕死になっている可能性があります。応急処置をしてね。'],pre_death:['もう時間がないかも！','今すぐ様子を確認してね。'],death:['おまえっちの様子が心配','命の危険、または最期のときを迎えた可能性があります。'],hatch:['たまごがかえったかも！','新しいおまえっちの様子を見よう。'],omen:['進化の気配…','そろそろ変化がありそう。'],evolve:['進化の時間だよ','おまえっちの成長を見届けよう。'],outing:['おかえりの時間！','おでかけから帰ってきたかも。'],event:['なにか起きたかも','人生の分岐イベントを確認してね。'],visitor:['だれか来たみたい','おまえっちの部屋に来訪者が来ているよ。']};
webpush.setVapidDetails(endpoint.origin,keys.publicKey,keys.privateKey);
async function tick(){
  const r=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+process.env.PUSH_WORKER_TOKEN,'X-Worker-Version':'2'},signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('queue HTTP '+r.status);
  const {jobs}=await r.json();
  for(const j of jobs){
    try{
      const m=messages[j.kind];const payload=m?{title:m[0],body:m[1],tag:'pet-'+j.tag}:{title:'おまえっちからお知らせ！',body:j.delay_seconds?'1分前に予約した通知だよ。':'LIFEBOOKからのテスト通知だよ。',tag:j.delay_seconds?'omaecchi-test-later':'omaecchi-test-now'};
      await webpush.sendNotification(j.subscription,JSON.stringify(payload),{TTL:m?900:300,timeout:10000});
      console.log('push accepted');
    }catch(e){console.error('push failed',e.statusCode||e.name);}
  }
}
(async()=>{console.log('worker ready');while(true){let delay=15000;try{await tick();}catch(e){console.error('queue poll failed',e.message);delay=60000;}await new Promise(r=>setTimeout(r,delay));}})();
