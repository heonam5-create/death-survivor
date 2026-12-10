'use strict';
(function(){
const X0=22,X1=338,Y0=110,Y1=500,FR=96,DT=1/60,TT=14;
function rn(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296}
function spot(s){return{x:X0+30+rn(s)*(X1-X0-60),y:Y0+30+rn(s)*(Y1-Y0-60)}}
function vel(s,v){const a=rn(s)*6.283;return{vx:Math.cos(a)*v,vy:Math.sin(a)*v}}
function newState(seed,vs,stage){const s={seed:seed>>>0||7,o:[],sc:[0,0],nid:0};const add=(k,own,r,v)=>{const p=spot(s),q=vel(s,v);s.o.push({id:s.nid++,k,own,x:p.x,y:p.y,vx:q.vx,vy:q.vy,r,last:-1})};
 add('core',0,13,70);if(vs)add('core',1,13,70);const ne=vs?5:3+Math.min(stage,5);for(let i=0;i<ne;i++)add('enemy',-1,12,60+stage*6);for(let i=0;i<4;i++)add('gem',-1,9,40);
 s.holes=[{x:X0+70+rn(s)*60,y:Y0+80+rn(s)*(Y1-Y0-160),r:20},{x:X1-70-rn(s)*60,y:Y0+80+rn(s)*(Y1-Y0-160),r:20}];return s}
function clone(s){return{seed:s.seed,o:s.o.map(o=>({...o})),sc:s.sc.slice(),nid:s.nid,holes:s.holes}}
function swap(s,a,b,who){const A=s.o.find(o=>o.id===a),B=s.o.find(o=>o.id===b);if(!A||!B||A===B)return false;for(const k of['x','y','vx','vy'])[A[k],B[k]]=[B[k],A[k]];A.last=B.last=who;return true}
function respawn(s,o){const p=spot(s),q=vel(s,o.k==='core'?70:o.k==='gem'?40:65);Object.assign(o,p,q)}
function sim(s,ev){for(let f=0;f<FR;f++)oneFrame(s,ev)}
function evalS(s,me){let v=(s.sc[me]-s.sc[1-me])*100;for(const c of s.o.filter(o=>o.k==='core')){let g=1e9,e=1e9;for(const o of s.o){const d=Math.hypot(o.x-c.x,o.y-c.y);if(o.k==='gem')g=Math.min(g,d);if(o.k==='enemy')e=Math.min(e,d)}const sg=c.own===me?1:-1;v+=sg*(-g*.08+Math.min(e,120)*.05)}return v}
function pairs(s){const ids=s.o.map(o=>o.id),P=[];for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++)P.push([ids[i],ids[j]]);return P}
function aiMove(s,me,d){const P=pairs(s);let sc=P.map(p=>{const c=clone(s);swap(c,p[0],p[1],me);sim(c);return{p,v:evalS(c,me),c}}).sort((a,b)=>b.v-a.v);
 if(d===0)return sc[Math.floor(Math.random()*Math.max(1,sc.length*.6))].p;if(d===1)return(Math.random()<.25?sc[1]||sc[0]:sc[0]).p;
 const top=sc.slice(0,d===2?6:12);for(const t of top){let worst=1e9;const RP=d===2?pairs(t.c).sort(()=>Math.random()-.5).slice(0,25):pairs(t.c);for(const q of RP){const c=clone(t.c);swap(c,q[0],q[1],1-me);sim(c);worst=Math.min(worst,evalS(c,me))}t.v2=worst}
 return top.sort((a,b)=>b.v2-a.v2)[0].p}
function makeFS(){const id='fate',vs=S.mode!=='solo',me=S.role,seed0=S.online?S.seed:(Math.random()*1e9)|0,SW=vs?7:6,GOAL=vs?8:3;
 const st={ph:'intro',T:1.3,s:newState(seed0,vs,0),turn:0,sel:null,simF:0,used:[0,0],stage:0,stageGems:0,total:0,aiT:0,turnT:TT,swapFx:null,snap:null};
 hud.innerHTML=topBar('FATE SWITCH 운명의 교환',modeLabel())+`<div class="hbot"><div class="tip">물체 두 개를 차례로 탭 → 위치·속도 교환 · 적을 블랙홀로, 내 구슬을 보석으로</div></div>`;bindX();
 const who=()=>vs?st.turn%2:0,isMine=()=>!vs||who()===me,isAI=()=>S.mode==='ai'&&who()===1;
 const ev=(k,o,w)=>{if(k==='gem'){sfx('gem',1,.8);burst(o.x,o.y,'#ffc93c',14,180,2.5);hitstop();ftext(o.x,o.y-14,'+1',w===0?'#3ee6ee':'#ff6f9a',16);if(!vs)st.stageGems++}
  else if(k==='hit'){sfx('hit');shake(10);hitstop();flash(.25,'#ff3d7f');burst(o.x,o.y,'#ff3d7f',22,220);ftext(o.x,o.y-14,'-1','#ff3d7f',16)}
  else if(k==='hole'){sfx('absorb');burst(o.x,o.y,'#a679ff',20,200);if(w>=0){ftext(o.x,o.y-14,'처치 +1',w===0?'#3ee6ee':'#ff6f9a',14);sfx('combo',1.2,.5)}}
  else if(k==='fall'){sfx('core');shake(12);hitstop(.06);flash(.3,'#a679ff');ftext(o.x,o.y-14,'추락 -2','#ff3d7f',16)}else if(k==='lost')burst(o.x,o.y,'#888',8,90)};
 function doSwap(a,b,remote){if(st.ph!=='pick')return;const w=who();const A=st.s.o.find(o=>o.id===a),B=st.s.o.find(o=>o.id===b);if(!A||!B)return;st.swapFx={ax:A.x,ay:A.y,bx:B.x,by:B.y,t:.35};
  swap(st.s,a,b,w);st.used[w]++;st.sel=null;sfx('swap');sfx('card',1,.6);hitstop();shake(4);burst(A.x,A.y,'#e8c27a',10,150);burst(B.x,B.y,'#e8c27a',10,150);
  if(S.online&&!remote)send({t:'fs',a,b,n:st.turn});st.ph='sim';st.simF=0}
 function afterSim(){if(!vs){if(st.stageGems>=GOAL){st.total+=GOAL*100+(SW-st.used[0])*150+st.stage*200;st.stage++;st.stageGems=0;st.used=[0,0];sfx('vo_mission_completed');starBurst(180,300,12);ftext(180,290,`STAGE ${st.stage} CLEAR`,'#ffc93c',26);
    if(st.stage>=3)unlock(id,'운명 조작자 (스테이지 3)');st.s=newState((seed0+st.stage*104729)>>>0,false,st.stage)}
   else if(st.used[0]>=SW){st.ph='end';const sc=st.total+st.stageGems*100;endRun(id,{score:sc,detail:`도달 STAGE ${st.stage+1}\n이번 스테이지 보석 ${st.stageGems}/${GOAL}`});return}}
  else{const a=st.s.sc[me],b=st.s.sc[1-me];if(a>=GOAL||b>=GOAL||st.used[0]>=SW&&st.used[1]>=SW){st.ph='end';if(a===b){toast('동점! 마지막 교환 1회씩 추가');st.used=[SW-1,SW-1]}else{endRun(id,{score:a*100,win:a>b,detail:`${a} : ${b}`});return}}st.turn++}
  st.ph='pick';st.turnT=TT;st.aiT=.9+Math.random()*.6;if(vs)ftext(180,300,isMine()?'내 차례':S.opp+' 차례',isMine()?'#3ee6ee':'#ff6f9a',20)}
 return{
 update(dt){if(st.swapFx){st.swapFx.t-=dt;if(st.swapFx.t<=0)st.swapFx=null}
  if(st.ph==='intro'){st.T-=dt;if(st.T<=0){st.ph='pick';sfx('vo_ready')}return}
  if(st.ph==='pick'){if(isMine()||isAI()){st.turnT-=dt;if(st.turnT<=0){const o=st.s.o;doSwap(o[o.length-1].id,o[o.length-2].id)}}
   if(isAI()){st.aiT-=dt;if(st.aiT<=0){const p=aiMove(st.s,1,S.diff);doSwap(p[0],p[1])}}
   if(st.pend&&st.pend.n===st.turn){const p=st.pend;st.pend=null;doSwap(p.a,p.b,true)}}
  else if(st.ph==='sim'){const n=dt>0?2:0;for(let i=0;i<n&&st.simF<FR;i++){oneFrame(st.s,ev);st.simF++}if(st.simF>=FR)afterSim()}},
 net(m){if(m.t==='fs')st.pend=m},dbg:()=>({turn:st.turn,sc:st.s.sc.slice(),ph:st.ph}),
 down(p){if(st.ph!=='pick'||!isMine())return;let b=null,bd=26;for(const o of st.s.o){const d=Math.hypot(o.x-p.x,o.y-p.y);if(d<bd){bd=d;b=o}}if(!b){st.sel=null;return}
  if(st.sel==null){st.sel=b.id;sfx('select',1,.6)}else if(st.sel===b.id){st.sel=null;sfx('back',1,.5)}else doSwap(st.sel,b.id)},
 render(){bgGrid('232,194,122');ctx.fillStyle='rgba(6,5,12,.5)';ctx.fillRect(X0,Y0,X1-X0,Y1-Y0);
  for(let y=Y0;y<Y1;y+=62){drawImg('narrowS',X0-6,y+31,10,62,0,.8);drawImg('narrowS',X1+6,y+31,10,62,0,.8)}for(let x=X0;x<X1;x+=62){drawImg('narrowS',x+31,Y0-6,10,62,1.5708,.8);drawImg('narrowS',x+31,Y1+6,10,62,1.5708,.8)}
  for(const h of st.s.holes){ctx.save();ctx.fillStyle='rgba(166,121,255,.18)';ctx.beginPath();ctx.arc(h.x,h.y,h.r+10+Math.sin(TIME*3)*3,0,6.283);ctx.fill();ctx.restore();drawImg('hole',h.x,h.y,h.r*2.4,h.r*2.4,TIME)}
  const pick=st.ph==='pick';for(const o of st.s.o){if(pick){ctx.strokeStyle='rgba(255,255,255,.25)';ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(o.x,o.y);ctx.lineTo(o.x+o.vx*.9,o.y+o.vy*.9);ctx.stroke();ctx.setLineDash([])}
   if(o.k==='core')drawImg(o.own===me||!vs?'ballB':'ballR',o.x,o.y,o.r*2+3,o.r*2+3);else if(o.k==='enemy'){ctx.save();ctx.shadowColor='#ff3d7f';ctx.shadowBlur=10;drawImg('tileOp',o.x,o.y,o.r*2+2,o.r*2+2,TIME*2+o.id);ctx.restore()}else drawImg('star',o.x,o.y,o.r*2+3,o.r*2+3,TIME*2);
   if(st.sel===o.id)drawImg('xhair',o.x,o.y,o.r*2+16,o.r*2+16,TIME*3)}
  if(st.swapFx){const f=st.swapFx;ctx.save();ctx.strokeStyle=`rgba(232,194,122,${f.t/.35})`;ctx.lineWidth=3;ctx.shadowColor='#e8c27a';ctx.shadowBlur=14;ctx.beginPath();ctx.moveTo(f.ax,f.ay);ctx.lineTo(f.bx,f.by);ctx.stroke();ctx.restore()}
  if(vs){scorePill(14,82,'ME',st.s.sc[me],'#3ee6ee');scorePill(346,82,S.online?'FRIEND':'AI',st.s.sc[1-me],'#ff6f9a','right');txt(`목표 ${GOAL}점 · 교환 ${SW-st.used[me]}/${SW}`,180,82,11,'#e8c27a','center',0,800)}
  else{scorePill(14,82,'SCORE',st.total+st.stageGems*100,'#fff');txt(`STAGE ${st.stage+1} · 보석 ${st.stageGems}/${GOAL} · 교환 ${SW-st.used[0]}`,346,82,11,'#e8c27a','right',0,800)}
  if(pick){const m=isMine();txt(m?(st.sel==null?'교환할 첫 번째 물체 선택':'두 번째 물체 선택'):`${S.opp} 고민 중…`,180,Y1+26,14,m?'#3ee6ee':'#ff6f9a','center',8);if(m||isAI())bar(110,Y1+40,140,10,st.turnT/TT,m?'barB':'barR')}
  if(st.ph==='intro')txt('FATE SWITCH',180,300,26,'#fff','center',20,900,ORB)}};
}
function oneFrame(s,ev){const o=s.o;for(const a of o){a.x+=a.vx*DT;a.y+=a.vy*DT;if(a.x<X0+a.r||a.x>X1-a.r){a.vx*=-1;a.x=clamp(a.x,X0+a.r,X1-a.r)}if(a.y<Y0+a.r||a.y>Y1-a.r){a.vy*=-1;a.y=clamp(a.y,Y0+a.r,Y1-a.r)}}
 for(const a of o)for(const h of s.holes)if(Math.hypot(a.x-h.x,a.y-h.y)<h.r){if(a.k==='enemy'){if(a.last>=0){s.sc[a.last]+=1;ev&&ev('hole',a,a.last)}else ev&&ev('hole',a,-1)}else if(a.k==='core'){s.sc[a.own]=Math.max(0,s.sc[a.own]-2);ev&&ev('fall',a)}else ev&&ev('lost',a);respawn(s,a)}
 for(const c of o){if(c.k!=='core')continue;for(const b of o){if(b===c)continue;const d=Math.hypot(b.x-c.x,b.y-c.y);if(d>=b.r+c.r)continue;
  if(b.k==='gem'){s.sc[c.own]+=1;ev&&ev('gem',b,c.own);respawn(s,b)}else if(b.k==='enemy'){s.sc[c.own]=Math.max(0,s.sc[c.own]-1);ev&&ev('hit',c,c.own);respawn(s,b)}
  else if(b.k==='core'){const nx=(b.x-c.x)/d,ny=(b.y-c.y)/d;[c.vx,b.vx]=[b.vx,c.vx];[c.vy,b.vy]=[b.vy,c.vy];b.x+=nx*2;b.y+=ny*2}}}}
window._T=window._T||{};_T.fate={newState,aiMove,sim,swap,clone,evalS};
GAMES.fate={n:'FATE SWITCH · 운명의 교환',e:'',sub:'두 물체의 운명을 맞바꾸는 전략전',card:'cardX',on:1,isNew:1,bgm:'bgm_tension',make:makeFS,desc:'구슬·적·보석이 각자 궤적대로 움직입니다(점선 = 진행 방향). 두 물체를 차례로 탭하면 위치와 속도가 서로 바뀌고, 1.6초 동안 운명이 진행됩니다.\n분홍 사각형이 적입니다. 내 구슬이 보석에 닿으면 +1, 적에 닿으면 -1, 블랙홀에 빠지면 -2. 적을 블랙홀로 보내면 교환한 사람 +1.\n솔로: 제한된 교환으로 스테이지마다 보석 3개 확보. 온라인/AI 대전: 번갈아 교환하며 먼저 8점.'};
})();
