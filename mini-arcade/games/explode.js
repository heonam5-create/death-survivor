'use strict';
(function(){
const X0=22,X1=338,Y0=110,Y1=520,DT=1/60,TURN=7;
const KIND={N:{r:62,c:'#ff9a3c'},B:{r:98,c:'#ff5b3c'},C:{r:54,c:'#ffd23f'},M:{r:70,c:'#a679ff'},X:{r:58,c:'#3ee6ee'},D:{r:0,c:'#667'}};
class Field{constructor(seed){const r=RNG(seed);this.f=0;this.bombs=[];this.ex=[];this.chain=0;this.mult=1;this.done=false;this.fired=false;this.quiet=0;const n=24+Math.floor(r()*8);
 for(let i=0;i<n;i++){const k=r(),kind=k<.62?'N':k<.72?'B':k<.8?'C':k<.87?'M':k<.92?'X':'D',a=r()*6.283,v=25+r()*55;this.bombs.push({id:i,kind,x:X0+20+r()*(X1-X0-40),y:Y0+20+r()*(Y1-Y0-40),vx:Math.cos(a)*v,vy:Math.sin(a)*v,st:0,fuse:0,depth:0})}}
 clone(){const c=Object.create(Field.prototype);c.f=this.f;c.chain=this.chain;c.mult=this.mult;c.done=this.done;c.fired=this.fired;c.quiet=this.quiet;c.bombs=this.bombs.map(b=>({...b}));c.ex=this.ex.map(e=>({...e}));c.ev=null;return c}
 ignite(b,depth){if(b.st!==0)return;if(b.kind==='D'){b.st=3;this.ev&&this.ev('dud',b);return}b.st=1;b.fuse=b.kind==='M'?.4:.11;b.depth=depth;this.ev&&this.ev('ign',b)}
 fire(id){const b=this.bombs[id];if(!b||b.st!==0||this.fired)return false;this.fired=true;this.ignite(b,0);return true}
 boom(b){b.st=2;this.chain++;if(b.kind==='X')this.mult*=2;const R=KIND[b.kind].r;this.ex.push({x:b.x,y:b.y,r:0,R,life:.32,d:b.depth});
  if(b.kind==='C')for(const [dx,dy] of [[60,0],[-60,0],[0,60],[0,-60]])this.ex.push({x:b.x+dx,y:b.y+dy,r:0,R:44,life:.32,d:b.depth,delay:.15});
  this.ev&&this.ev('boom',b)}
 step(){this.f++;
  for(const b of this.bombs){if(b.st===2||b.st===3)continue;if(b.st===1){b.fuse-=DT;if(b.kind==='M')for(const o of this.bombs)if(o.st===0&&o!==b){const dx=b.x-o.x,dy=b.y-o.y,d=Math.hypot(dx,dy);if(d<130&&d>1){o.x+=dx/d*90*DT;o.y+=dy/d*90*DT}}if(b.fuse<=0)this.boom(b);continue}
   b.x+=b.vx*DT;b.y+=b.vy*DT;if(b.x<X0+12||b.x>X1-12){b.vx*=-1;b.x=clamp(b.x,X0+12,X1-12)}if(b.y<Y0+12||b.y>Y1-12){b.vy*=-1;b.y=clamp(b.y,Y0+12,Y1-12)}}
  for(const e of this.ex){if(e.delay>0){e.delay-=DT;continue}e.life-=DT;e.r=Math.min(e.R,e.r+e.R*DT/.12);
   for(const b of this.bombs)if(b.st===0&&(b.x-e.x)**2+(b.y-e.y)**2<(e.r+10)**2)this.ignite(b,e.d+1)}
  this.ex=this.ex.filter(e=>e.life>0);
  if(this.fired&&!this.done){const act=this.ex.length||this.bombs.some(b=>b.st===1);this.quiet=act?0:this.quiet+1;if(this.quiet>20)this.done=true}}
 score(){return this.chain?Math.floor(20*Math.pow(1.38,this.chain-1)*this.mult):0}}
function evalShot(F,id,delay){const c=F.clone();for(let i=0;i<delay;i++)c.step();if(!c.fire(id))return -1;for(let i=0;i<600&&!c.done;i++)c.step();return c.score()}
function aiPlan(F,d){const offs=[[0],[0,12],[0,10,20,30],[0,8,16,24,32,40,50,60]][d],cands=[];const alive=F.bombs.filter(b=>b.st===0&&b.kind!=='D');
 const pool=d===0?alive.sort(()=>Math.random()-.5).slice(0,6):alive;for(const b of pool)for(const o of offs){const v=evalShot(F,b.id,o);cands.push({id:b.id,delay:o,v})}
 cands.sort((a,b)=>b.v-a.v);if(!cands.length)return null;const k=d===0?Math.floor(Math.random()*Math.min(4,cands.length)):d===1&&Math.random()<.35?1:0;return cands[Math.min(k,cands.length-1)]}
function makeEF(){const id='explode',vs=S.mode!=='solo',me=S.role,seed0=S.online?S.seed:(Math.random()*1e9)|0,ROUNDS=vs?4:5;
 const st={ph:'intro',T:1.3,round:0,sub:0,tot:[0,0],F:null,turnT:TURN,shooter:0,pend:null,aiPlan:null,res:0,log:[],resT:0,best:0};
 hud.innerHTML=topBar('EXPLODE FACTORY 자폭 공장',modeLabel())+`<div class="hbot"><div class="tip" id="efTip">움직이는 폭탄 하나를 탭해서 연쇄 폭발! 한 라운드에 한 번만</div></div>`;bindX();
 const isMine=()=>!vs||st.shooter===me,isAI=()=>S.mode==='ai'&&st.shooter===1;
 const ev=(k,b)=>{if(k==='boom'){const c=st.F.chain;sfx(c%3===0?'boomc':'bomb',.9+Math.min(c,30)*.02,.55+Math.min(c,10)*.03);sfx('pin',Math.pow(2,Math.min(c,24)/12)*.8,.5);burst(b.x,b.y,KIND[b.kind].c,10+Math.min(c,20),220,3);if(c%5===0){hitstop();shake(4+Math.min(c,20)*.4)}if(c===10||c===20)flash(.2,'#ffc93c')}
  else if(k==='dud'){sfx('absorb');burst(b.x,b.y,'#889',10,100)}};
 function startField(){st.F=new Field((seed0+st.round*7919)>>>0);st.F.ev=ev;st.turnT=TURN;st.ph='aim';st.aiPlan=null;st.pend=null;
  ftext(180,300,vs?(isMine()?'내 차례!':S.opp+' 차례'):`SHOT ${st.round+1}/${ROUNDS}`,isMine()?'#3ee6ee':'#ff6f9a',22);sfx('open');if(st.round===ROUNDS-1&&st.sub===0)sfx('vo_final_round')}
 function shoot(id){if(st.ph!=='aim'||!st.F.fire(id))return false;st.ph='chain';sfx('stop');shake(6);hitstop();if(S.online&&isMine())send({t:'eT',r:st.round,s:st.sub,f:st.F.f,id});return true}
 function endShot(){const sc=st.F.score();st.tot[st.shooter]+=sc;st.ph='res';st.resT=1.8;st.log.push(sc);if(st.F.chain>=8){sfx('jackpot');starBurst(180,300,10)}else sfx(sc>0?'slot':'rlose');
  ftext(180,280,`${st.F.chain} CHAIN${st.F.mult>1?' x'+st.F.mult:''}`,'#ffc93c',30);ftext(180,320,'+'+sc,'#fff',22);if(isMine())st.best=Math.max(st.best,st.F.chain)}
 function next(){if(vs){if(st.sub===0){st.sub=1;st.shooter=1}else{st.sub=0;st.shooter=0;st.round++}}else st.round++;
  if(st.round>=ROUNDS){st.ph='end';const ms=st.tot[vs?me:0],os=vs?st.tot[1-me]:0;if(st.best>=15)unlock(id,'연쇄 장인 (15연쇄)');
   if(!vs)endRun(id,{score:ms,detail:`총점 ${ms}\n샷별 ${st.log.join(' · ')}\n최대 연쇄 ${st.best}`});else endRun(id,{score:ms,win:ms>os,detail:`${ms} : ${os}\n최대 연쇄 ${st.best}`});return}
  startField()}
 return{
 update(dt){if(st.ph==='intro'){st.T-=dt;if(st.T<=0)startField();return}
  if(st.ph==='aim'){st.F.step();if(isMine()||isAI()){st.turnT-=dt;if(st.turnT<=0){const al=st.F.bombs.filter(b=>b.st===0&&b.kind!=='D');shoot(al.length?al[0].id:0)}}
   if(isAI()){if(!st.aiPlan&&st.F.f>20){st.aiPlan=aiPlan(st.F,S.diff);if(st.aiPlan)st.aiPlan.at=st.F.f+st.aiPlan.delay}if(st.aiPlan&&st.F.f>=st.aiPlan.at)shoot(st.aiPlan.id)}
   if(st.pend&&st.pend.r===st.round&&st.pend.s===st.sub){const p=st.pend;st.pend=null;if(st.F.f>p.f){const nf=new Field((seed0+st.round*7919)>>>0);nf.ev=null;while(nf.f<p.f)nf.step();nf.ev=ev;st.F=nf}else while(st.F.f<p.f)st.F.step();shoot(p.id)}}
  else if(st.ph==='chain'){st.F.step();if(st.F.done)endShot()}
  else if(st.ph==='res'){st.resT-=dt;if(st.resT<=0)next()}},
 net(m){if(m.t==='eT')st.pend=m},dbg:()=>({round:st.round,sub:st.sub,tot:st.tot.slice(),ph:st.ph}),
 down(p){if(st.ph!=='aim'||!isMine())return;let best=null,bd=30;for(const b of st.F.bombs)if(b.st===0){const d=Math.hypot(b.x-p.x,b.y-p.y);if(d<bd){bd=d;best=b}}if(best)shoot(best.id)},
 render(){bgGrid('255,154,60');ctx.fillStyle='rgba(8,4,2,.5)';ctx.fillRect(X0,Y0,X1-X0,Y1-Y0);
  for(let y=Y0;y<Y1;y+=62){drawImg('narrowS',X0-6,y+31,10,62,0,.8);drawImg('narrowS',X1+6,y+31,10,62,0,.8)}for(let x=X0;x<X1;x+=62){drawImg('narrowS',x+31,Y0-6,10,62,1.5708,.8);drawImg('narrowS',x+31,Y1+6,10,62,1.5708,.8)}
  const F=st.F;if(F){for(const e of F.ex){if(e.delay>0)continue;ctx.save();ctx.globalCompositeOperation='lighter';const g=ctx.createRadialGradient(e.x,e.y,0,e.x,e.y,e.r+1);g.addColorStop(0,'rgba(255,240,200,.9)');g.addColorStop(.5,`rgba(255,${120+e.d*6},60,.5)`);g.addColorStop(1,'rgba(255,60,30,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(e.x,e.y,e.r+1,0,6.283);ctx.fill();ctx.restore()}
   for(const b of F.bombs){if(b.st===2)continue;const s=b.kind==='B'?32:24,pul=b.st===1?1+Math.sin(TIME*60)*.15:1;
    if(b.kind==='D')drawImg('lockS',b.x,b.y,20,20,0,b.st===3?.35:.9);else{drawImg('bomb',b.x,b.y,s*pul,s*pul,b.id+TIME*.5);ctx.save();ctx.strokeStyle=KIND[b.kind].c;ctx.lineWidth=2;ctx.shadowColor=KIND[b.kind].c;ctx.shadowBlur=8;ctx.beginPath();ctx.arc(b.x,b.y,s/2+3,0,6.283);ctx.stroke();ctx.restore();
     if(b.kind==='C')drawImg('star',b.x,b.y,11,11);if(b.kind==='X')txt('x2',b.x,b.y,9,'#fff','center',0,900,ORB);if(b.kind==='M')drawImg('xhair',b.x,b.y,14,14,TIME*3);if(b.kind==='B')txt('B',b.x,b.y,10,'#fff','center',0,900,ORB)}}
   if(F.chain>1&&st.ph!=='aim')txt(F.chain+' CHAIN',180,Y0+30,22+Math.min(F.chain,25),'#ffc93c','center',16,900,ORB)}
  if(vs){scorePill(14,82,'ME',st.tot[me],'#3ee6ee');scorePill(346,82,S.online?'FRIEND':'AI',st.tot[1-me],'#ff6f9a','right');txt(`ROUND ${Math.min(st.round+1,ROUNDS)}/${ROUNDS}`,180,82,11,'#ffc93c','center',0,800,ORB)}
  else{scorePill(14,82,'SCORE',st.tot[0],'#fff');txt(`SHOT ${Math.min(st.round+1,ROUNDS)}/${ROUNDS}`,346,82,11,'#ffc93c','right',0,800,ORB)}
  if(st.ph==='aim'){const mine=isMine();txt(mine?`탭하여 기폭 · ${Math.ceil(st.turnT)}`:`${S.opp} 조준 중…`,180,Y1+26,14,mine?'#3ee6ee':'#ff6f9a','center',8);bar(110,Y1+40,140,10,st.turnT/TURN,mine?'barB':'barR')}
  if(st.ph==='intro')txt('EXPLODE FACTORY',180,300,24,'#fff','center',20,900,ORB)}}}
window._T=window._T||{};_T.explode={Field,aiPlan,evalShot};
GAMES.explode={n:'EXPLODE FACTORY · 자폭 공장',e:'',sub:'한 번의 기폭, 끝없는 연쇄',card:'cardR',on:1,isNew:1,bgm:'bgm_action',make:makeEF,desc:'공장 안을 폭탄들이 돌아다닙니다. 단 하나를 골라 터뜨리면 폭발 범위 안의 폭탄이 연쇄로 터져요.\n연쇄 수가 늘수록 점수가 기하급수적으로 증가합니다.\n특수 폭탄: B 대형 범위 · 별 클러스터(십자 4방향) · 조준 자석(주변을 끌어당김) · x2 배율 · 자물쇠 불발탄(연쇄 차단).\n솔로 5샷 합산. 온라인/AI 대전: 같은 배치를 번갈아 기폭해 4라운드 합산 점수 대결.'};
})();
