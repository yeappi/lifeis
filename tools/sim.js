#!/usr/bin/env node
// 進化判定の調整用シミュレーション。index.html の ENGINE 区間をそのまま読み込んで使う。
//   node tools/sim.js            … 全界隈について「狙って育てた場合」の的中率と、放置・ランダムの分布
//   node tools/sim.js --n 400    … 1界隈あたりの試行回数
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm');
const src=fs.readFileSync(process.env.ENGINE_SRC||path.join(__dirname,'..','index.html'),'utf8');
const a=src.indexOf('// ===================== ENGINE START'),b=src.indexOf('// ===================== ENGINE END');
if(a<0||b<0)throw Error('ENGINE block not found');
const ctx={Math,Object,console};vm.createContext(ctx);
vm.runInContext(src.slice(a,b)+'\n;this.E={ENG,GENRE_IDS,TOYS,TOY,TEEN,YOUTH,SYS,SCENE,SCENE_BY,probTeen,probYouth,probSys,probScene,toyGain,nudge,engDecay,engFeatures,lottery};',ctx);
const E=ctx.E;
const N=+(process.argv[process.argv.indexOf('--n')+1])||300;

let seed=12345;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff;};
const AX=['soc','app','reb','grt'];
// 1段階ぶんの生活。plan = {toys:[{id,grade}], ax:{soc:+1..}, aff, nig, spend}
function live(p,hours,plan){
  const awake=hours*14/24;const plays=Math.round(awake*1.5*(1+Math.max(0,(60-plan.aff)/100)));
  const perDay={};
  for(let i=0;i<plays;i++){if(!plan.toys.length)break;
    // 置いたおもちゃは基本均等。ハマりの差で少しだけ偏る
    const ws=plan.toys.map(t=>1+.08*(p.hm[E.TOY[t.id].g]||0)/10);const z=ws.reduce((x,y)=>x+y);let r=rnd()*z,k=0;while(r>ws[k]){r-=ws[k];k++;}
    const t=plan.toys[k];const day=Math.floor(i/(plays/(hours/24)))+'|'+t.id;perDay[day]=(perDay[day]||0)+1;
    const g=E.toyGain(perDay[day]-1,t.grade);p.hm[E.TOY[t.id].g]=(p.hm[E.TOY[t.id].g]||0)+g;p.toyPlay[t.id]=(p.toyPlay[t.id]||0)+g;}
  for(const a of AX){const d=(plan.ax[a]||0)*.5;for(let h=0;h<awake;h++)p.tm[a]=E.nudge(p.tm[a],d);}
  // 選択イベント（段階あたり2回）。狙いがあればそちらへ、なければランダム
  for(let e=0;e<2;e++)for(const a of AX){const want=plan.ax[a]||0;p.tm[a]=E.nudge(p.tm[a],want?Math.sign(want)*4:(rnd()<.5?-1:1)*2*(rnd()<.3));}
  p.affection=plan.aff;p.nig=plan.nig;p.spentW=(p.spentW||0)+plan.spend;
}
function fresh(){return{hm:{},toyPlay:{},tm:{soc:0,app:0,reb:0,grt:0},nig:50,affection:60,spentW:0,form:{}};}
function pick(list){return E.lottery(list,rnd());}

// ある⑦を狙う育て方
function planFor(scene){
  const sys=E.SYS.find(s=>s.id===scene.sys);const w={...sys.w};for(const k in scene.w)w[k]=(w[k]||0)+scene.w[k];
  const p=planFor2(w,scene.w,sys.w);if((scene.w.quiet||0)>0||(sys.w.quiet||0)>1)p.toys.length=0;return p;}
function randomPlan(){const toys=[];const k=1+Math.floor(rnd()*3);while(toys.length<k){const t=E.TOYS[Math.floor(rnd()*24)];if(!toys.some(x=>x.id===t.id))toys.push({id:t.id,grade:1});}
  const ax={};for(const a of AX)if(rnd()<.35)ax[a]=rnd()<.5?-1:1;return{toys,ax,aff:30+rnd()*60,nig:25+rnd()*50,spend:rnd()*900};}
function nonePlan(){return{toys:[{id:E.TOYS[Math.floor(rnd()*24)].id,grade:1}],ax:{},aff:55+rnd()*30,nig:50,spend:200};}

// ④→⑤→⑥→⑦を通しで育てる。形態はそれぞれ「ひとつ前の期間」の育て方で決まる（index.html の evolve と同じ）
// planChild: ④小学生(1日)  planTeen: ⑤思春期(2日)  planYouth: ⑥青年期(4日)
function runLife(planChild,planTeen,planYouth){const p=fresh();
  live(p,24,planChild);p.form.high=pick(E.probTeen(p)).id;E.engDecay(p);
  live(p,48,planTeen);p.form.kai=pick(E.probYouth(p)).id;E.engDecay(p);
  live(p,96,planYouth);
  const sys=pick(E.probSys(p));const inner=E.probScene(p).filter(o=>o.x.sys===sys.id);const z=inner.reduce((s,o)=>s+o.p,0);inner.forEach(o=>o.p/=z);
  return{teen:p.form.high,youth:p.form.kai,sys:sys.id,scene:pick(inner).id};}

const pct=x=>(x*100).toFixed(0).padStart(3)+'%';
console.log('■ ⑦を狙って育てた場合（④⑤はランダム、⑥の4日間だけ狙う）');
let worst=[];const hitAll=[];
for(const sc of E.SCENE){const plan=planFor(sc);let sysHit=0,hit=0;
  for(let i=0;i<N;i++){const r=runLife(randomPlan(),randomPlan(),plan);if(r.sys===sc.sys)sysHit++;if(r.scene===sc.id)hit++;}
  hitAll.push(hit/N);worst.push([hit/N,sc]);
  console.log(`${(sc.name||sc.f).padEnd(10,'　')} 系統${pct(sysHit/N)}  界隈${pct(hit/N)}  toys=${plan.toys.map(t=>t.id).join(',')||'なし'} ax=${JSON.stringify(plan.ax)}`);}
const avg=hitAll.reduce((x,y)=>x+y)/hitAll.length;
console.log(`平均の的中率 ${pct(avg)} / 最低 ${pct(Math.min(...hitAll))}`);
for(const [name,mk] of [['放置（おもちゃ1つだけ・気質いじらない）',()=>nonePlan()],['ランダムな育て方',()=>randomPlan()]]){
  const cnt={},sysCnt={},M=N*20;for(let i=0;i<M;i++){const r=runLife(mk(),mk(),mk());cnt[r.scene]=(cnt[r.scene]||0)+1;sysCnt[r.sys]=(sysCnt[r.sys]||0)+1;}
  const top=Object.entries(cnt).sort((x,y)=>y[1]-x[1]);
  console.log(`\n■ ${name}：出た界隈 ${top.length}/${E.SCENE.length}種、最多 ${E.SCENE_BY[top[0][0]].name||E.SCENE_BY[top[0][0]].f} ${pct(top[0][1]/M)}、最少 ${pct(top[top.length-1][1]/M)}`);
  console.log('  系統：'+Object.entries(sysCnt).sort((x,y)=>y[1]-x[1]).map(([k,v])=>`${E.SYS.find(s=>s.id===k).name}${pct(v/M)}`).join(' '));}
// ⑤⑥を狙った場合
function planFor2(w,inner={},sysw=null){const toys=[];
  // 遊ばせるおもちゃ：細かい種類の指定 → 界隈そのものの好み → 系統の好み、の順に強いものから
  const subs=Object.keys(w).filter(k=>k.startsWith('sub:')&&w[k]>0).map(k=>k.slice(4));
  for(const s of subs){const t=E.TOYS.find(t=>t.sub===s&&!t.gacha);if(t)toys.push({id:t.id,grade:1});}
  const subG=new Set(subs.map(s=>E.TOYS.find(t=>t.sub===s).g));
  const rank=g=>sysw?(sysw[g]||0)*2+(inner[g]||0):(w[g]||0);
  const gs=E.GENRE_IDS.filter(g=>w[g]>=.5&&!subG.has(g)).sort((x,y)=>rank(y)-rank(x));
  for(const g of gs){for(const t of E.TOYS.filter(t=>t.g===g&&!t.gacha).slice(0,toys.length?1:2))if(toys.length<3)toys.push({id:t.id,grade:1});}
  if(!toys.length){const g=E.GENRE_IDS.filter(g=>w[g]>0).sort((x,y)=>rank(y)-rank(x))[0];if(g)for(const t of E.TOYS.filter(t=>t.g===g&&!t.gacha).slice(0,2))toys.push({id:t.id,grade:1});}
  if((w.spread||0)>0){toys.length=0;for(const g of ['study','play','love','occult','subcul'])toys.push({id:E.TOYS.find(t=>t.g===g).id,grade:1});}
  if((w.quiet||0)>0&&!E.GENRE_IDS.some(g=>w[g]>0))toys.length=0;
  const ax={};for(const a of AX)if(w[a])ax[a]=Math.sign(w[a])*Math.min(2,Math.ceil(Math.abs(w[a])));
  return{toys,ax,aff:(w.lone||0)>0?25:(w.lone||0)<0?90:70,nig:(w.nig||0)>0?85:(w.nig||0)<0?20:50,spend:(w.spend||0)>0?1600:(w.spend||0)<0?0:300};}
for(const [lab,list,fn,h] of [['⑤',E.TEEN,'probTeen',24],['⑥',E.YOUTH,'probYouth',48]]){const out=[];
  // ⑤は④（1日）、⑥は⑤（2日）の育て方で決まる
  for(const f of list){const plan=planFor2(f.w);let hit=0;for(let i=0;i<N;i++){const p=fresh();if(lab==='⑥'){live(p,24,randomPlan());E.engDecay(p);}live(p,h,plan);if(pick(E[fn](p)).id===f.id)hit++;}out.push(`${f.name}${pct(hit/N)}`);}
  console.log(`\n■ ${lab}を狙った場合：`+out.join(' '));}
// ⑤⑥の分布
for(const [lab,list,fn] of [['⑤',E.TEEN,'probTeen'],['⑥',E.YOUTH,'probYouth']]){const cnt={},M=N*10;
  for(let i=0;i<M;i++){const p=fresh();live(p,lab==='⑤'?24:48,randomPlan());const id=pick(E[fn](p)).id;cnt[id]=(cnt[id]||0)+1;}
  console.log(`\n■ ${lab}（ランダムな育て方）：`+list.map(x=>`${x.name}${pct((cnt[x.id]||0)/M)}`).join(' '));}
