'use strict';
(function(){
const X0=22,X1=338,Y0=102,Y1=528,PR=10;
const UPS=[{id:'gauge',n:'시간 저장고',d:'시간 게이지 최대치 +30',max:3},{id:'eff',n:'정지 효율',d:'정지 중 게이지 소모 -20%',max:3},{id:'speed',n:'질주',d:'이동 속도 +15%',max:3},{id:'magnet',n:'보석 자석',d:'보석 흡수 범위 +30',max:3},{id:'shield',n:'보호막',d:'피격 1회 무효',max:4},
 {id:'rewind',n:'시간 역류',d:'희귀 · 매 정지마다 처음 0.5초 무료',rare:1,max:1},{id:'pulse',n:'정지 파동',d:'희귀 · 시간을 멈추면 주변 적을 밀어냄',rare:1,max:1}];
class TW{constructor(seed){Object.assign(this,{rng:RNG(seed),rng2:RNG(seed^0x5bd1e995),t:0,x:180,y:430,a:-Math.PI/2,sp:118,stopped:false,stopT:0,gauge:100,gmax:100,drain:32,lives:3,inv:1.2,shield:0,score:0,gemsN:0,need:5,prevNeed:0,combo:0,lastGem:-9,en:[],bul:[],gems:[],spawnT:2.2,ups:{},magnet:0,dead:false,aim:null,ev:null})}
 pos(){return{x:this.x,y:this.y}}
 applyUp(u){this.ups[u.id]=(this.ups[u.id]||0)+1;if(u.id==='gauge'){this.gmax+=30;this.gauge+=30}if(u.id==='eff')this.drain*=.8;if(u.id==='speed')this.sp*=1.15;if(u.id==='magnet')this.magnet+=30;if(u.id==='shield')this.shield++}
 stopStart(){if(this.stopped||this.dead||this.gauge<=2)return false;this.stopped=true;this.stopT=0;this.ev&&this.ev('stop');
  if(this.ups.pulse)for(const e of this.en){const dx=e.x-this.x,dy=e.y-this.y,d=Math.hypot(dx,dy);if(d<90&&d>0){e.x+=dx/d*40;e.y+=dy/d*40}}return true}
 stopEnd(a){if(!this.stopped)return;this.stopped=false;if(a!=null)this.a=a;this.ev&&this.ev('go')}
 spawn(){const r=this.rng,k=r(),side=Math.floor(r()*4),px=side%2?X0+r()*(X1-X0):(side?X1-12:X0+12),py=side%2?(side===1?Y0+12:Y1-12):Y0+r()*(Y1-Y0);
  if(Math.hypot(px-this.x,py-this.y)<110)return;const d=Math.min(1,this.t/120);
  if(k<.5){const a=r()*6.283,v=70+r()*50+d*50;this.en.push({k:'d',x:px,y:py,vx:Math.cos(a)*v,vy:Math.sin(a)*v,r:11})}
  else if(k<.8)this.en.push({k:'s',x:px,y:py,vx:0,vy:0,r:9,max:55+d*45});
  else if(this.en.filter(e=>e.k==='t').length<3+d*3)this.en.push({k:'t',x:px,y:py,vx:0,vy:0,r:12,ft:1+r(),ang:0});
  this.ev&&this.ev('spawn')}
 hit(){if(this.inv>0)return;if(this.shield>0){this.shield--;this.inv=.9;this.ev&&this.ev('shield');return}this.lives--;this.combo=0;this.inv=1.4;if(this.lives<=0){this.dead=true;this.ev&&this.ev('dead')}else this.ev&&this.ev('hit')}
 step(dt){if(this.dead)return;
  if(this.stopped){this.stopT+=dt;const free=this.ups.rewind&&this.stopT<.5;if(!free)this.gauge-=this.drain*dt;if(this.gauge<=0){this.gauge=0;this.stopEnd(this.aim)}return}
  this.t+=dt;this.inv-=dt;const d=Math.min(1,this.t/120);
  this.x+=Math.cos(this.a)*this.sp*dt;this.y+=Math.sin(this.a)*this.sp*dt;
  if(this.x<X0+PR){this.x=X0+PR;this.a=Math.PI-this.a;this.ev&&this.ev('wall')}if(this.x>X1-PR){this.x=X1-PR;this.a=Math.PI-this.a;this.ev&&this.ev('wall')}
  if(this.y<Y0+PR){this.y=Y0+PR;this.a=-this.a;this.ev&&this.ev('wall')}if(this.y>Y1-PR){this.y=Y1-PR;this.a=-this.a;this.ev&&this.ev('wall')}
  this.spawnT-=dt;if(this.spawnT<=0){this.spawnT=Math.max(.9,2.6-d*1.6)*(.7+this.rng()*.6);if(this.en.length<8+d*10)this.spawn()}
  while(this.gems.length<3){const gx=X0+20+this.rng()*(X1-X0-40),gy=Y0+20+this.rng()*(Y1-Y0-40);this.gems.push({x:gx,y:gy})}
  for(const e of this.en){if(e.k==='s'){const dx=this.x-e.x,dy=this.y-e.y,l=Math.hypot(dx,dy)||1;e.vx+=dx/l*90*dt;e.vy+=dy/l*90*dt;const v=Math.hypot(e.vx,e.vy);if(v>e.max){e.vx*=e.max/v;e.vy*=e.max/v}}
   if(e.k==='t'){e.ang=Math.atan2(this.y-e.y,this.x-e.x);e.ft-=dt;if(e.ft<=0){e.ft=Math.max(1.1,2.3-d);const v=130+d*60;this.bul.push({x:e.x,y:e.y,vx:Math.cos(e.ang)*v,vy:Math.sin(e.ang)*v});this.ev&&this.ev('shot',e)}}
   e.x+=e.vx*dt;e.y+=e.vy*dt;if(e.x<X0+e.r||e.x>X1-e.r){e.vx*=-1;e.x=clamp(e.x,X0+e.r,X1-e.r)}if(e.y<Y0+e.r||e.y>Y1-e.r){e.vy*=-1;e.y=clamp(e.y,Y0+e.r,Y1-e.r)}
   if(Math.hypot(e.x-this.x,e.y-this.y)<e.r+PR-2)this.hit()}
  for(const b of this.bul){b.x+=b.vx*dt;b.y+=b.vy*dt;if(b.x<X0||b.x>X1||b.y<Y0||b.y>Y1)b.gone=1;else if(Math.hypot(b.x-this.x,b.y-this.y)<PR+3){b.gone=1;this.hit()}}
  this.bul=this.bul.filter(b=>!b.gone);
  for(const g of this.gems){const dx=g.x-this.x,dy=g.y-this.y,l=Math.hypot(dx,dy);if(this.magnet&&l<20+this.magnet){g.x-=dx*5*dt;g.y-=dy*5*dt}
   if(l<PR+11){g.got=1;this.combo=this.t-this.lastGem<3?this.combo+1:1;this.lastGem=this.t;this.gemsN++;this.gauge=Math.min(this.gmax,this.gauge+24);this.score+=100*Math.min(this.combo,8);this.ev&&this.ev('gem',g);
    if(this.gemsN>=this.need){this.prevNeed=this.need;this.need+=4+Math.floor(this.need/4);this.lvlPending=true}}}
  this.gems=this.gems.filter(g=>!g.got);this.score+=dt*10}}
function evalDir(w,a,hor){let x=w.x,y=w.y,ca=Math.cos(a)*w.sp,sa=Math.sin(a)*w.sp,v=0;const E=w.en.map(e=>({...e})),B=w.bul.map(b=>({...b})),gs=w.gems.map(g=>({...g}));const dt=.05;
 for(let t=0;t<hor;t+=dt){x+=ca*dt;y+=sa*dt;if(x<X0+PR||x>X1-PR){ca=-ca;x=clamp(x,X0+PR,X1-PR)}if(y<Y0+PR||y>Y1-PR){sa=-sa;y=clamp(y,Y0+PR,Y1-PR)}
  for(const e of E){if(e.k==='s'){const dx=x-e.x,dy=y-e.y,l=Math.hypot(dx,dy)||1;e.vx+=dx/l*90*dt;e.vy+=dy/l*90*dt}e.x+=e.vx*dt;e.y+=e.vy*dt;if(Math.hypot(e.x-x,e.y-y)<e.r+PR+6)return v-1000+t*300}
  for(const b of B){b.x+=b.vx*dt;b.y+=b.vy*dt;if(Math.hypot(b.x-x,b.y-y)<PR+8)return v-1000+t*300}
  for(const g of gs)if(!g.got&&Math.hypot(g.x-x,g.y-y)<PR+11+w.magnet*.5){g.got=1;v+=160-t*20}}
 let nd=1e9;for(const g of gs)if(!g.got)nd=Math.min(nd,Math.hypot(g.x-x,g.y-y));return v-nd*.25+(w.gauge<30?0:0)}
function ai(w,d,dt){if(w.stopped){w.aiHold-=dt;if(w.aiHold<=0)w.stopEnd(w.aiA);return}
 w.aiT=(w.aiT||0)-dt;if(w.aiT>0)return;w.aiT=[.5,.3,.18,.1][d];const hor=[.7,1.1,1.5,2][d],n=[6,8,12,16][d];
 const cur=evalDir(w,w.a,hor);let best=cur,ba=w.a;for(let i=0;i<n;i++){const a=i/n*6.283+(d<2?Math.random()*.3:0),v=evalDir(w,a,hor);if(v>best){best=v;ba=a}}
 const margin=[140,90,60,40][d]*(w.gauge<35?2.2:1);if(best>cur+margin&&w.gauge>12&&Math.random()>[.25,.1,.03,0][d]){if(w.stopStart()){w.aiA=ba;w.aiHold=[.45,.32,.2,.12][d]}}}
function aiPick(opts){const pr={rewind:8,shield:6,eff:5,gauge:5,pulse:4,magnet:3,speed:1};return opts.slice().sort((a,b)=>(pr[b.id]||0)-(pr[a.id]||0))[0]}
function makeTT(){let me;const ev=(k,g)=>{const x=me.x,y=me.y;
  if(k==='stop'){sfx('tstop',1,.8);flash(.15,'#3ee6ee')}else if(k==='go')sfx('tgo',1,.7);
  else if(k==='gem'){sfx('gem',1+Math.min(me.combo,8)*.05,.8);hitstop();burst(g.x,g.y,'#ffc93c',14,180,2.5);ftext(g.x,g.y-16,`+${100*Math.min(me.combo,8)}${me.combo>1?' x'+me.combo:''}`,'#ffc93c',13);if(me.combo>2)sfx('combo',1+me.combo*.04,.5)}
  else if(k==='shield'){sfx('shield');shake(6);hitstop();burst(x,y,'#3ee6ee',20,200)}
  else if(k==='hit'||k==='dead'){sfx(k==='dead'?'core':'hit');shake(14);hitstop(.06);flash(.35,'#ff3d7f');burst(x,y,'#ff3d7f',30,260,3.5)}
  else if(k==='spawn')sfx('spawn',1,.35);else if(k==='shot')sfx('shot',1.3,.25);else if(k==='wall'){sfx('click',.7,.3);burst(x,y,'#8fa0ff',3,60,1.5)}};
 return raceGame('timethief',{title:'TIME THIEF 시간을 훔치는 자',ups:UPS,aiPick,ai,
  World:class extends TW{constructor(s){super(s);if(!me){me=this;this.ev=ev}}},
  hud:`<div class="hbot"><div class="tip">누르고 있는 동안 시간 정지 · 손가락 쪽으로 방향 결정 · 떼면 출발</div></div>`,
  down(w,p){if(w.stopStart())w.aim=Math.atan2(p.y-w.y,p.x-w.x)},move(w,p){if(w.stopped)w.aim=Math.atan2(p.y-w.y,p.x-w.x)},up(w){if(w.stopped)w.stopEnd(w.aim)},
  key(w,c,d){const m={ArrowLeft:Math.PI,ArrowRight:0,ArrowUp:-Math.PI/2,ArrowDown:Math.PI/2}[c];if(d&&m!=null&&w.gauge>6){w.gauge-=6;w.a=m;sfx('tgo',1.2,.5)}},
  extra:w=>`보석 ${w.gemsN}개`,
  draw(w,o){bgGrid('62,230,238');ctx.fillStyle='rgba(3,6,14,.5)';ctx.fillRect(X0,Y0,X1-X0,Y1-Y0);
   for(let y=Y0;y<Y1;y+=62){drawImg('narrowS',X0-6,y+31,10,62,0,.85);drawImg('narrowS',X1+6,y+31,10,62,0,.85)}for(let x=X0;x<X1;x+=62){drawImg('narrowS',x+31,Y0-6,10,62,1.5708,.85);drawImg('narrowS',x+31,Y1+6,10,62,1.5708,.85)}
   for(const g of w.gems)drawImg('star',g.x,g.y,20,20,TIME*2);
   for(const e of w.en){if(e.k==='d')drawImg('bomb',e.x,e.y,e.r*2.2,e.r*2.2,TIME*3);else if(e.k==='s'){ctx.save();ctx.shadowColor='#ff3d7f';ctx.shadowBlur=12;drawImg('ballRs',e.x,e.y,e.r*2.4,e.r*2.4);ctx.restore()}else drawImg('shooter',e.x,e.y,e.r*2,e.r*2.1,e.ang+1.5708)}
   ctx.save();ctx.fillStyle='#ffb347';ctx.shadowColor='#ff7a2d';ctx.shadowBlur=10;for(const b of w.bul){ctx.beginPath();ctx.arc(b.x,b.y,3.5,0,6.283);ctx.fill()}ctx.restore();
   const gh=o.ghost;if(gh&&!(o.remote?gh.d:gh.dead))drawImg('ballR',gh.x,gh.y,PR*2,PR*2,0,.35);
   if(!w.dead){if(!(w.inv>0&&Math.floor(w.inv*14)%2))drawImg('ballB',w.x,w.y,PR*2+4,PR*2+4);
    const a=w.stopped&&w.aim!=null?w.aim:w.a;ctx.save();ctx.translate(w.x,w.y);ctx.rotate(a);ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(PR+12,0);ctx.lineTo(PR+3,-5);ctx.lineTo(PR+3,5);ctx.fill();ctx.restore();
    if(w.shield>0){ctx.save();ctx.strokeStyle='#3ee6ee';ctx.lineWidth=2;ctx.beginPath();ctx.arc(w.x,w.y,PR+7,0,6.283);ctx.stroke();ctx.restore()}}
   if(w.stopped){ctx.fillStyle='rgba(40,80,120,.28)';ctx.fillRect(0,0,W,H);ctx.save();ctx.strokeStyle='#3ee6ee';ctx.lineWidth=3;ctx.shadowColor='#3ee6ee';ctx.shadowBlur=14;ctx.beginPath();ctx.arc(w.x,w.y,26,-1.571,-1.571+w.gauge/w.gmax*6.283);ctx.stroke();
    if(w.aim!=null){ctx.setLineDash([5,7]);ctx.globalAlpha=.7;ctx.beginPath();ctx.moveTo(w.x,w.y);ctx.lineTo(w.x+Math.cos(w.aim)*90,w.y+Math.sin(w.aim)*90);ctx.stroke()}ctx.restore();txt('TIME STOP',180,Y0+24,16,'#3ee6ee','center',12,900,ORB)}
   const hy=550;for(let i=0;i<Math.max(0,w.lives);i++)drawImg('ballB',22+i*18,hy,13,13);for(let i=0;i<w.shield;i++)drawImg('xhair',22+(w.lives+i)*18,hy,14,14,TIME);
   txt('TIME',110,hy,10,'#3ee6ee','left',0,800,ORB);bar(144,hy-8,150,16,w.gauge/w.gmax,'barB');bar(300,hy-5,46,10,(w.gemsN-w.prevNeed)/(w.need-w.prevNeed),'barR')}})}
window._T=window._T||{};_T.timethief={W:TW,ai};GAMES.timethief={n:'TIME THIEF · 시간을 훔치는 자',e:'',sub:'멈춘 시간만큼 대가를 치르는 생존',card:'cardY',on:1,isNew:1,bgm:'bgm_mystery',make:makeTT,desc:'구슬은 멈추지 않고 직진합니다. 화면을 누르고 있으면 시간이 정지하고, 그동안 손가락 방향으로 새 진로를 정합니다.\n정지한 시간만큼 시간 게이지가 줄고, 보석을 먹어야 회복됩니다. 게이지가 0이면 방향을 바꿀 수 없어요.\n적·포탑·탄환을 피하며 오래 버티세요. 보석 연속 획득은 콤보 배율.\n온라인/AI 대전: 같은 스테이지 시드에서 시간 관리 점수 경쟁.'};
})();
