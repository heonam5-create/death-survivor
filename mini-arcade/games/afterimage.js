'use strict';
(function(){
const X0=22,X1=338,Y0=102,Y1=528,PR=10,SR=30;
const UPS=[{id:'short',n:'잔상 수명 단축',d:'내 잔상 지속 시간 -15%',max:3},{id:'split',n:'잔상 분열',d:'잔상끼리 부딪히면 보석 2개로 분열',max:1},{id:'bonus',n:'충돌 보너스',d:'잔상 충돌 보너스 x1.5',max:3},{id:'dash',n:'특수 이동: 대시',d:'더블탭(또는 Space)으로 무적 대시',max:1},{id:'shield',n:'보호막',d:'피격 1회 무효',max:4},{id:'speed',n:'가속',d:'이동 속도 +12%',max:3},
 {id:'warp',n:'시간 왜곡',d:'희귀 · 모든 잔상 속도 -20%',rare:1,max:1},{id:'immune',n:'자기 동조',d:'희귀 · 내 잔상에게 피해받지 않음',rare:1,max:1}];
function mkP(i,x,y){return{i,x,y,tx:x,ty:y,sp:185,hp:3,shield:0,inv:1.5,dead:false,path:[],acc:0,score:0,orbs:0,need:5,prevNeed:0,ups:{},bonus:1,lifeMul:1,dashCD:0,dashT:0,spawnT:4.5,bossT:35,remote:false}}
function makeAI(){
 const id='afterimage',shared=S.mode!=='solo',rng=RNG(S.online?S.seed:(Math.random()*1e9)|0),rng2=RNG((Math.random()*1e9)|0);
 const P=[mkP(0,S.online&&S.role===1?240:120,440)];if(shared)P.push(mkP(1,S.online&&S.role===1?120:240,440));if(S.online){P[1].remote=true}
 const st={ph:'intro',T:1.4,t:0,gh:[],orbs:[],paused:false,done:false,sendT:0,ff:false,lastTap:0,warp:1};
 hud.innerHTML=topBar('AFTERIMAGE 잔상 수집가',modeLabel())+`<div class="hbot"><div class="ctl" id="dashW" style="display:none"><button id="dashB" class="k1" style="height:4.6rem;font-size:1.5rem">DASH</button></div><div class="tip">드래그로 이동 · 과거의 나(잔상)를 피하고 잔상끼리 부딪히게 유도</div></div>`;bindX();
 $('#dashB').addEventListener('pointerdown',e=>{e.preventDefault();dash(P[0])});
 const me=P[0],op=P[1];
 function ev(k,x,y,p){if(p&&p.i!==0&&k!=='gclash')return;
  if(k==='orb'){sfx('gem',1+Math.random()*.1,.7);burst(x,y,'#ffc93c',12,160,2.5);hitstop()}
  else if(k==='gclash'){sfx('gclash',1,.8);hitstop();shake(6);burst(x,y,'#e8f4ff',26,240,3)}
  else if(k==='hit'||k==='dead'){sfx(k==='dead'?'core':'hit');shake(14);hitstop(.06);flash(.35,'#ff3d7f');burst(x,y,'#ff3d7f',30,260,3.5)}
  else if(k==='shield'){sfx('shield');shake(6);hitstop();burst(x,y,'#3ee6ee',20,200)}
  else if(k==='spawn')sfx('ghost',1,.45);else if(k==='boss'){sfx('boss');sfx('vo_hurry_up');shake(10);flash(.2,'#a679ff')}else if(k==='dash'){sfx('dash');burst(x,y,'#3ee6ee',14,200)}}
 function apply(p,u){p.ups[u.id]=(p.ups[u.id]||0)+1;if(u.id==='short')p.lifeMul*=.85;if(u.id==='bonus')p.bonus*=1.5;if(u.id==='shield')p.shield++;if(u.id==='speed')p.sp*=1.12;if(u.id==='warp')st.warp*=.8;if(p===me&&u.id==='dash')$('#dashW').style.display=''}
 function lvl(p){if(p.orbs<p.need)return;p.prevNeed=p.need;p.need+=5+Math.floor(p.need/4);const opts=choose3(UPS,rng2,p.ups);if(!opts.length)return;
  if(p!==me){const pr={shield:6,immune:7,warp:5,short:4,speed:3,bonus:2,split:2,dash:1};apply(p,opts.sort((a,b)=>(pr[b.id]||0)-(pr[a.id]||0))[0]);return}
  st.paused=true;pickUp(opts,u=>{apply(p,u);st.paused=false;if(u.rare)unlock(id,u.n)})}
 function dash(p){if(!p.ups.dash||p.dashCD>0||p.dead)return;const dx=p.tx-p.x,dy=p.ty-p.y,l=Math.hypot(dx,dy)||1;p.x=clamp(p.x+dx/l*90,X0+PR,X1-PR);p.y=clamp(p.y+dy/l*90,Y0+PR,Y1-PR);p.dashT=.35;p.dashCD=2.5;ev('dash',p.x,p.y,p)}
 function hit(p){if(p.inv>0||p.dashT>0||p.dead||p.remote)return;if(p.shield>0){p.shield--;p.inv=.9;ev('shield',p.x,p.y,p);return}p.hp--;p.inv=1.5;if(p.hp<=0){p.dead=true;ev('dead',p.x,p.y,p)}else ev('hit',p.x,p.y,p)}
 function rate(){return(1+Math.min(.7,st.t/150))*st.warp}
 function spawnGhost(p,boss){const n=p.path.length;if(n<SR)return;const life=(boss?14:6)*(boss?1:p.lifeMul),back=Math.min(n-1,Math.floor(life*SR*.85));st.gh.push({o:p.i,p,start:n-1-back,i:n-1-back,life,age:0,r:boss?22:PR,boss});ev(boss?'boss':'spawn',0,0,p)}
 function gpos(g){const a=g.p.path,i=Math.min(g.i,a.length-1),k=Math.floor(i),f=i-k,A=a[k],B=a[Math.min(k+1,a.length-1)];return{x:A.x+(B.x-A.x)*f,y:A.y+(B.y-A.y)*f}}
 function stepP(p,dt){if(p.dead)return;p.inv-=dt;p.dashT-=dt;p.dashCD-=dt;
  if(!p.remote){const dx=p.tx-p.x,dy=p.ty-p.y,l=Math.hypot(dx,dy);if(l>2){const v=Math.min(l,p.sp*dt);p.x=clamp(p.x+dx/l*v,X0+PR,X1-PR);p.y=clamp(p.y+dy/l*v,Y0+PR,Y1-PR)}
   p.score+=dt*10}
  p.acc+=dt;while(p.acc>=1/SR){p.acc-=1/SR;p.path.push({x:p.x,y:p.y})}
  p.spawnT-=dt;if(p.spawnT<=0){p.spawnT=Math.max(1.5,4.6-st.t*.035);spawnGhost(p,false)}
  p.bossT-=dt;if(p.bossT<=0){p.bossT=38;spawnGhost(p,true)}
  if(p.remote)return;
  for(const o of st.orbs)if(!o.got&&Math.hypot(o.x-p.x,o.y-p.y)<PR+11){o.got=1;p.orbs++;p.score+=60;ev('orb',o.x,o.y,p);lvl(p)}}
 function aiThink(p,dt){p.aiT=(p.aiT||0)-dt;if(p.aiT>0)return;const d=S.diff;p.aiT=[.4,.25,.14,.07][d];const hor=[.5,.8,1.1,1.5][d],n=[6,8,12,16][d];let best=-1e9,bx=p.x,by=p.y;
  for(let k=0;k<=n;k++){const a=k/n*6.283,dx=k===n?0:Math.cos(a),dy=k===n?0:Math.sin(a);let v=0,x=p.x,y=p.y;
   for(let t=.1;t<=hor;t+=.1){x=clamp(x+dx*p.sp*.1,X0+PR,X1-PR);y=clamp(y+dy*p.sp*.1,Y0+PR,Y1-PR);
    for(const g of st.gh){if(p.ups.immune&&g.o===p.i)continue;const gi=g.i+rate()*SR*t,a=g.p.path;if(g.age+t>g.life)continue;const q=a[Math.min(Math.floor(gi),a.length-1)];if(q&&Math.hypot(q.x-x,q.y-y)<g.r+PR+8){v-=(1000-t*400);break}}
    if(d>=2)v-=Math.max(0,40-Math.min(x-X0,X1-x,y-Y0,Y1-y))*.8}
   let nd=1e9;for(const o of st.orbs)if(!o.got)nd=Math.min(nd,Math.hypot(o.x-x,o.y-y));v-=nd*.3;if(d>=2&&op===p&&!me.dead)v+=Math.min(160,Math.hypot(me.x-x,me.y-y))*.15;
   v+=Math.random()*[60,25,8,0][d];if(v>best){best=v;bx=x;by=y}}
  p.tx=bx;p.ty=by;if(p.ups.dash&&best<-500&&d>=2)dash(p)}
 function decide(){if(st.done)return;const ms=Math.floor(me.score);if(!shared){st.done=true;endRun(id,{score:ms,time:st.t,detail:`점수 ${ms} · 생존 ${st.t.toFixed(1)}s · 보석 ${me.orbs}`});return}
  const os=Math.floor(op.score);if(me.dead&&(op.dead||os>ms)){st.done=true;endRun(id,{score:ms,time:st.t,win:ms>os,detail:`${ms} : ${os}\n생존 ${st.t.toFixed(1)}s`})}}
 return{
 update(dt){if(st.ph==='intro'){st.T-=dt;if(st.T<=0){st.ph='play';sfx('vo_go')}return}if(st.done||st.paused)return;
  const reps=st.ff?8:1;for(let r=0;r<reps;r++){st.t+=dt;
   for(const p of P){if(p===op&&S.mode==='ai'&&!p.dead)aiThink(p,dt);stepP(p,dt)}
   const rt=rate();for(const g of st.gh){g.age+=dt;g.i+=rt*SR*dt;if(g.age>g.life||g.i>=g.p.path.length-1&&g.p.dead)g.gone=1}
   for(const g of st.gh){if(g.gone||g.age<.5)continue;const q=gpos(g);g.x=q.x;g.y=q.y;
    for(const p of P)if(!p.dead&&!(p.ups.immune&&g.o===p.i)&&Math.hypot(q.x-p.x,q.y-p.y)<g.r+PR-2)hit(p)}
   const L=st.gh.filter(g=>!g.gone&&g.age>=.5);for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j];if(a.gone||b.gone||a.x==null||b.x==null)continue;if(Math.hypot(a.x-b.x,a.y-b.y)<a.r+b.r-2){
    if(a.boss&&b.boss)continue;const mx=(a.x+b.x)/2,my=(a.y+b.y)/2;if(!a.boss)a.gone=1;if(!b.boss)b.gone=1;
    for(const g of [a,b]){const p=P[g.o];if(p&&!p.dead&&!p.remote){const v=Math.floor(150*p.bonus);p.score+=v;if(p===me)ftext(mx,my-10,'잔상 충돌 +'+v,'#e8f4ff',14)}}
    if((P[a.o]&&P[a.o].ups.split)||(P[b.o]&&P[b.o].ups.split))for(let k=0;k<2;k++)st.orbs.push({x:clamp(mx+(rng()-.5)*50,X0+15,X1-15),y:clamp(my+(rng()-.5)*50,Y0+15,Y1-15)});
    ev('gclash',mx,my,null)}}
   st.gh=st.gh.filter(g=>!g.gone);st.orbs=st.orbs.filter(o=>!o.got);while(st.orbs.length<4)st.orbs.push({x:X0+20+rng()*(X1-X0-40),y:Y0+20+rng()*(Y1-Y0-40)});
   if(me.dead&&op&&!op.dead&&S.mode==='ai'&&op.score<=me.score)st.ff=true;if(op&&op.score>me.score&&me.dead)break}
  if(S.online){st.sendT-=dt;if(st.sendT<=0){st.sendT=.066;send({t:'ap',x:Math.round(me.x),y:Math.round(me.y),s:Math.floor(me.score),d:me.dead,h:me.hp})}}
  if(me.dead)decide()},
 dbg:()=>({me:Math.floor(me.score),op:op?Math.floor(op.score):0}),net(m){if(m.t==='ap'&&op){op.x=m.x;op.y=m.y;op.score=m.s;op.dead=m.d;op.hp=m.h}},
 down(p){if(st.ph!=='play'||st.paused)return;if(TIME-st.lastTap<.28)dash(me);st.lastTap=TIME;me.tx=p.x;me.ty=p.y},move(p){me.tx=clamp(p.x,X0,X1);me.ty=clamp(p.y,Y0,Y1)},
 key(c,d){if(!d)return;const k={ArrowLeft:[-60,0],ArrowRight:[60,0],ArrowUp:[0,-60],ArrowDown:[0,60]}[c];if(k){me.tx=clamp(me.x+k[0],X0,X1);me.ty=clamp(me.y+k[1],Y0,Y1)}if(c==='Space')dash(me)},
 render(){bgGrid('166,121,255');ctx.fillStyle='rgba(6,3,16,.5)';ctx.fillRect(X0,Y0,X1-X0,Y1-Y0);
  for(let y=Y0;y<Y1;y+=62){drawImg('narrowS',X0-6,y+31,10,62,0,.8);drawImg('narrowS',X1+6,y+31,10,62,0,.8)}for(let x=X0;x<X1;x+=62){drawImg('narrowS',x+31,Y0-6,10,62,1.5708,.8);drawImg('narrowS',x+31,Y1+6,10,62,1.5708,.8)}
  for(const o of st.orbs)drawImg('star',o.x,o.y,18,18,TIME*2);
  const rt=rate();for(const g of st.gh){const a=g.p.path;ctx.fillStyle=g.o===0?'rgba(62,230,238,.22)':'rgba(255,61,127,.22)';for(let t=.15;t<1.2;t+=.15){const q=a[Math.min(Math.floor(g.i+rt*SR*t),a.length-1)];if(q)ctx.fillRect(q.x-1.5,q.y-1.5,3,3)}}
  for(const g of st.gh){if(g.x==null){const q=gpos(g);g.x=q.x;g.y=q.y}const al=g.age<.5?.2+g.age:.62,fade=Math.min(1,(g.life-g.age)*2);
   if(g.boss){ctx.save();ctx.globalAlpha=.35*fade;ctx.fillStyle='#a679ff';ctx.shadowColor='#a679ff';ctx.shadowBlur=30;ctx.beginPath();ctx.arc(g.x,g.y,g.r+8+Math.sin(TIME*8)*3,0,6.283);ctx.fill();ctx.restore();drawImg('bomb',g.x,g.y,g.r*2.2,g.r*2.2,TIME*2,fade)}
   else{ctx.save();ctx.globalCompositeOperation='lighter';drawImg(g.o===0?'ballB':'ballR',g.x,g.y,g.r*2+2,g.r*2+2,0,al*fade);ctx.restore()}
   if(g.age<.5){ctx.strokeStyle='rgba(255,255,255,.5)';ctx.beginPath();ctx.arc(g.x,g.y,g.r+10-g.age*16,0,6.283);ctx.stroke()}}
  for(const p of P){if(p.dead)continue;const n=p.path.length;ctx.save();ctx.globalCompositeOperation='lighter';for(let k=1;k<8;k++){const q=p.path[n-1-k*2];if(q)drawImg(p.i===0?'ballB':'ballR',q.x,q.y,PR*2-k,PR*2-k,0,.1*(8-k)/7)}ctx.restore();
   if(!(p.inv>0&&Math.floor(p.inv*14)%2))drawImg(p.i===0?'ballB':'ballR',p.x,p.y,PR*2+5,PR*2+5);if(p.shield>0){ctx.strokeStyle=p.i?'#ff6f9a':'#3ee6ee';ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,PR+7,0,6.283);ctx.stroke();ctx.lineWidth=1}if(p.dashT>0){ctx.strokeStyle='#fff';ctx.beginPath();ctx.arc(p.x,p.y,PR+10,0,6.283);ctx.stroke()}}
  scorePill(14,82,'SCORE',Math.floor(me.score),'#fff');if(op)scorePill(346,82,S.online?'FRIEND':'AI',Math.floor(op.score)+(op.dead?' ✕':''),'#ff6f9a','right');
  const hy=548;for(let i=0;i<Math.max(0,me.hp);i++)drawImg('ballB',22+i*18,hy,13,13);for(let i=0;i<me.shield;i++)drawImg('xhair',22+(me.hp+i)*18,hy,14,14,TIME);
  txt(st.t.toFixed(1)+'s',180,hy,14,'#fff','center',0,800,ORB);bar(250,hy-7,96,14,(me.orbs-me.prevNeed)/(me.need-me.prevNeed),'barB');
  if(st.ph==='intro')txt('AFTERIMAGE',180,300,28,'#fff','center',20,900,ORB);if(me.dead&&!st.done)txt('상대 결과 대기…',180,320,16,'#ffd23f','center',10)}}}
GAMES.afterimage={n:'AFTERIMAGE · 잔상 수집가',e:'',sub:'과거의 내가 나를 쫓는다',card:'cardG',on:1,isNew:1,bgm:'bgm_mystery',make:makeAI,desc:'드래그한 곳으로 빛나는 구슬이 이동합니다. 몇 초마다 내가 지나온 경로를 그대로 따라오는 잔상이 생겨요.\n잔상에 닿으면 체력이 줄고, 잔상끼리 부딪히면 둘 다 사라지며 보너스 점수.\n시간이 지날수록 잔상이 빨라지고 많아지며, 주기적으로 거대한 보스 잔상이 등장합니다.\n보석을 모아 능력 선택. 온라인/AI 대전: 같은 공간에서 서로의 잔상을 피하며 생존 점수 경쟁.'};
})();
