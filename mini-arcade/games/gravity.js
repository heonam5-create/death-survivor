'use strict';
(function(){
const CEIL=118,FLOOR=522,R=11,PX=92;
const UPS=[{id:'gpow',n:'중력 가속',d:'중력 전환 속도 +25%',max:3},{id:'shield',n:'보호막',d:'충돌 1회 무효',max:5},{id:'life',n:'추가 생명',d:'라이프 +1',max:2},{id:'bonus',n:'보너스 배율',d:'연속 회피 배율 +0.5',max:4},{id:'magnet',n:'보석 자석',d:'보석 흡수 범위 +36',max:3},
 {id:'phase',n:'위상 전환',d:'희귀 · 전환 직후 0.3초 무적',rare:1,max:1},{id:'slow',n:'불릿 타임',d:'희귀 · 충돌 직전 자동 감속 (쿨 9초)',rare:1,max:1}];
class GW{constructor(seed){Object.assign(this,{rng:RNG(seed),rng2:RNG(seed^0x9e3779b9),t:0,dist:0,speed:175,y:FLOOR-R,vy:0,g:1,score:0,mult:1,streak:0,lives:2,shield:0,inv:1,dead:false,obs:[],gems:[],nextX:520,gemsN:0,need:6,prevNeed:0,ups:{},lvlPending:false,gpow:1,bonus:0,magnet:0,lastFlip:-9,slowT:0,slowCD:0,ev:null,passed:0})}
 pos(){return{x:PX,y:this.y}}
 flip(){if(this.dead)return;this.g*=-1;this.vy=this.g*-60;this.lastFlip=this.t;this.ev&&this.ev(this.g>0?'dn':'up')}
 applyUp(u){this.ups[u.id]=(this.ups[u.id]||0)+1;if(u.id==='gpow')this.gpow+=.25;if(u.id==='shield')this.shield++;if(u.id==='life')this.lives++;if(u.id==='bonus')this.bonus+=.5;if(u.id==='magnet')this.magnet+=36}
 gen(){const r=this.rng,d=Math.min(1,this.t/100);while(this.nextX<this.dist+700){const x=this.nextX,k=r(),hMax=110+d*120;
   if(k<.34)this.obs.push({x,w:28,y0:FLOOR-(70+r()*hMax),y1:FLOOR});
   else if(k<.68)this.obs.push({x,w:28,y0:CEIL,y1:CEIL+70+r()*hMax});
   else if(k<.86){const h=60+r()*60,mid=(CEIL+FLOOR)/2+(r()-.5)*80;this.obs.push({x,w:70+r()*60,y0:mid-h/2,y1:mid+h/2,mid:1})}
   else{const gap=150-d*40+r()*40,top=CEIL+40+r()*(FLOOR-CEIL-80-gap);this.obs.push({x,w:28,y0:CEIL,y1:top});this.obs.push({x:x+90+r()*60,w:28,y0:top+gap,y1:FLOOR})}
   const last=this.obs[this.obs.length-1],gy=last.y0<=CEIL+1?FLOOR-R-4:last.y1>=FLOOR-1?CEIL+R+4:(r()<.5?CEIL+R+4:FLOOR-R-4);
   for(let i=0;i<(r()<.35?3:1);i++)this.gems.push({x:last.x+10+i*26,y:gy,a:0});
   this.nextX=x+last.w+Math.max(150,270-d*110)+r()*90}}
 hit(ob){if(this.inv>0)return;if(this.ups.phase&&this.t-this.lastFlip<.3)return;
  if(this.shield>0){this.shield--;this.inv=.8;this.ev&&this.ev('shield');return}
  this.lives--;this.streak=0;this.inv=1.3;if(this.lives<=0){this.dead=true;this.ev&&this.ev('dead')}else this.ev&&this.ev('hit')}
 step(dt){if(this.dead)return;if(this.slowT>0)this.slowT-=dt;this.slowCD-=dt;const dw=dt*(this.slowT>0?.4:1);this.t+=dw;this.inv-=dw;
  this.speed=Math.min(430,175+this.t*3.2);this.dist+=this.speed*dw;this.gen();
  this.vy+=2700*this.gpow*this.g*dw;this.vy=clamp(this.vy,-900,900);this.y+=this.vy*dw;
  if(this.y>FLOOR-R){this.y=FLOOR-R;if(this.vy>300)this.ev&&this.ev('land');this.vy=0}if(this.y<CEIL+R){this.y=CEIL+R;if(this.vy<-300)this.ev&&this.ev('land');this.vy=0}
  const px=this.dist+PX;
  for(const o of this.obs){if(o.gone)continue;const sx=o.x,ex=o.x+o.w;
   if(this.ups.slow&&this.slowCD<=0&&sx-px<70&&sx-px>0&&this.y+R>o.y0&&this.y-R<o.y1&&this.inv<=0){this.slowT=.8;this.slowCD=9;this.ev&&this.ev('slow')}
   const cx=clamp(px,sx,ex),cy=clamp(this.y,o.y0,o.y1);if((px-cx)**2+(this.y-cy)**2<R*R){this.hit(o);o.gone=true;continue}
   if(!o.passed&&ex<px-R){o.passed=true;this.passed++;this.streak++;const gap=Math.min(Math.abs(this.y-o.y0),Math.abs(this.y-o.y1))-R;
    if(gap<14&&this.y>o.y0-40&&this.y<o.y1+40){this.score+=60*this.multi();this.ev&&this.ev('near')}
    if(this.streak%5===0)this.ev&&this.ev('streak')}}
  for(const g of this.gems){if(g.got)continue;const dx=g.x-px,dy=g.y-this.y,rr=18+this.magnet;if(this.magnet&&dx*dx+dy*dy<rr*rr&&dx*dx+dy*dy>18*18){g.x-=dx*6*dw;g.y-=dy*6*dw}
   if(dx*dx+dy*dy<(R+10)**2){g.got=true;this.gemsN++;this.score+=50*this.multi();this.ev&&this.ev('gem',g);if(this.gemsN>=this.need){this.prevNeed=this.need;this.need+=4+Math.floor(this.need/3);this.lvlPending=true}}}
  this.obs=this.obs.filter(o=>o.x+o.w>this.dist-40);this.gems=this.gems.filter(g=>g.x>this.dist-40&&!g.got);
  this.score+=this.speed*dw*.05*this.multi()}
 multi(){return Math.min(6,1+Math.floor(this.streak/5)*.5+this.bonus)}}
function sim(w,flipAt,hor){let y=w.y,vy=w.vy,g=w.g,t=0,gems=0,flipped=flipAt<0;const dt=1/60,px0=w.dist+PX;let x=px0;const sp=w.speed;
 while(t<hor){if(!flipped&&t>=flipAt){g*=-1;vy=g*-60;flipped=true}vy+=2700*w.gpow*g*dt;vy=clamp(vy,-900,900);y+=vy*dt;if(y>FLOOR-R){y=FLOOR-R;vy=0}if(y<CEIL+R){y=CEIL+R;vy=0}x+=sp*dt;t+=dt;
  for(const o of w.obs){if(o.gone||o.x>x+R||o.x+o.w<x-R)continue;const cx=clamp(x,o.x,o.x+o.w),cy=clamp(y,o.y0,o.y1);if((x-cx)**2+(y-cy)**2<(R+2)**2)return{t,gems}}
  for(const gm of w.gems)if(!gm.got&&Math.abs(gm.x-x)<R+10&&Math.abs(gm.y-y)<R+10)gems+=1/(1+gems)}
 return{t:hor+1,gems}}
function ai(w,d,dt){w.aiT=(w.aiT||0)-dt;if(w.aiT>0)return;w.aiT=[.24,.14,.07,.03][d];const hor=[.5,.65,.95,1.3][d];
 const a=sim(w,-1,hor),b=sim(w,0,hor);let va=a.t*10+a.gems*(d>=2?2:.5),vb=b.t*10+b.gems*(d>=2?2:.5);
 if(d===3&&a.t<=hor){for(let k=.1;k<hor;k+=.1){const c=sim(w,k,hor);if(c.t>hor)va=Math.max(va,c.t*10+c.gems*2-.1)}}
 if(Math.random()<[.05,.03,.01,0][d])return;if(vb>va+.5)w.flip()}
function aiPick(opts){const pr={shield:5,life:6,phase:7,slow:6,gpow:4,bonus:3,magnet:2};return opts.slice().sort((a,b)=>(pr[b.id]||0)-(pr[a.id]||0))[0]}
function makeGravity(){let me;const ev=(k,g)=>{const y=me.y;
  if(k==='up'||k==='dn'){sfx(k==='up'?'flip_up':'flip_dn',1,.7);burst(PX,y,'#a679ff',8,120,2)}
  else if(k==='gem'){sfx('gem',1+Math.min(me.multi(),6)*.04,.75);burst(PX+8,g.y,'#ffc93c',10,160,2.5);hitstop(.04);ftext(PX+30,g.y-14,'+'+Math.floor(50*me.multi()),'#ffc93c',13)}
  else if(k==='near'){sfx('near',1,.6);ftext(PX+40,y-20,'위험 구간 +'+Math.floor(60*me.multi()),'#3ee6ee',12)}
  else if(k==='streak'){sfx('combo',1+Math.min(me.streak,40)/60,.6);ftext(180,250,`${me.streak} 연속 회피 · x${me.multi().toFixed(1)}`,'#ffc93c',18)}
  else if(k==='shield'){sfx('shield');shake(6);hitstop();burst(PX,y,'#3ee6ee',20,200)}
  else if(k==='hit'||k==='dead'){sfx(k==='dead'?'core':'hit');shake(14);hitstop(.06);flash(.35,'#ff3d7f');burst(PX,y,'#ff3d7f',30,260,3.5)}
  else if(k==='slow'){sfx('tstop',1.3,.6);flash(.12,'#a679ff')}
  else if(k==='land')burst(PX,y+(me.g>0?R:-R),'#8fa0ff',4,60,1.6)};
 const G=raceGame('gravity',{title:'GRAVITY 중력 도박사',ups:UPS,aiPick,ai,
  World:class extends GW{constructor(s){super(s);if(!me){me=this;this.ev=ev}}},
  hud:`<div class="hbot"><div class="tip">화면 아무 곳이나 탭 = 중력 반전 · 보석 6개마다 능력 선택</div></div>`,
  down(w){w.flip()},key(w,c,d){if(d&&(c==='Space'||c==='ArrowUp'||c==='ArrowDown'))w.flip()},
  extra:w=>`보석 ${w.gemsN}개 · 회피 ${w.passed}회`,
  draw(w,o){bgGrid('166,121,255');const off=w.dist;
   for(let x=-((off*.5)%64);x<W;x+=64){drawImg('narrowS',x+32,CEIL-6,12,64,1.5708,.9);drawImg('narrowS',x+32,FLOOR+6,12,64,1.5708,.9)}
   ctx.save();ctx.strokeStyle='rgba(166,121,255,.6)';ctx.shadowColor='#a679ff';ctx.shadowBlur=12;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,CEIL);ctx.lineTo(W,CEIL);ctx.moveTo(0,FLOOR);ctx.lineTo(W,FLOOR);ctx.stroke();ctx.restore();
   for(const ob of w.obs){if(ob.gone)continue;const sx=ob.x-off+PX-PX;const X=ob.x-w.dist;if(X>W+40||X+ob.w<-40)continue;
    if(ob.mid){drawImg('narrowS',X+ob.w/2,(ob.y0+ob.y1)/2,ob.y1-ob.y0,ob.w,1.5708)}else{for(let y=ob.y0;y<ob.y1-1;y+=26){const h=Math.min(26,ob.y1-y);drawImg('tileOp',X+ob.w/2,y+h/2,ob.w,h)}}
    ctx.save();ctx.strokeStyle='rgba(255,61,127,.55)';ctx.shadowColor='#ff3d7f';ctx.shadowBlur=10;ctx.strokeRect(X,ob.y0,ob.w,ob.y1-ob.y0);ctx.restore()}
   for(const g of w.gems)drawImg('star',g.x-w.dist,g.y+Math.sin(TIME*5+g.x)*2,18,18,TIME*2);
   const gh=o.ghost;if(gh){const gy=o.remote?gh.y:gh.y;if(!(o.remote?gh.d:gh.dead))drawImg('ballR',PX-14,gy,R*2+2,R*2+2,0,.4)}
   if(!w.dead){ctx.save();ctx.globalCompositeOperation='lighter';for(let i=1;i<7;i++){ctx.globalAlpha=.12*(7-i)/6;drawImg('ballB',PX-i*9,w.y-w.vy*.008*i,R*2,R*2)}ctx.restore();
    if(!(w.inv>0&&Math.floor(w.inv*14)%2))drawImg('ballB',PX,w.y,R*2+3,R*2+3);
    if(w.shield>0){ctx.save();ctx.strokeStyle='#3ee6ee';ctx.shadowColor='#3ee6ee';ctx.shadowBlur=12;ctx.lineWidth=2;ctx.beginPath();ctx.arc(PX,w.y,R+6,0,6.283);ctx.stroke();ctx.restore()}
    ctx.fillStyle='rgba(255,255,255,.7)';ctx.beginPath();const ay=w.y+(w.g>0?R+8:-R-8);ctx.moveTo(PX,ay+w.g*6);ctx.lineTo(PX-5,ay);ctx.lineTo(PX+5,ay);ctx.fill()}
   if(w.slowT>0){ctx.fillStyle='rgba(166,121,255,.12)';ctx.fillRect(0,0,W,H)}
   const hy=548;for(let i=0;i<Math.max(w.lives,0);i++)drawImg('ballB',22+i*20,hy,14,14);for(let i=0;i<w.shield;i++)drawImg('xhair',22+(w.lives+i)*20,hy,15,15,TIME);
   txt('x'+w.multi().toFixed(1),180,hy,15,'#ffc93c','center',8,900,ORB);bar(250,hy-8,96,16,(w.gemsN-w.prevNeed)/(w.need-w.prevNeed),'barB');txt(Math.floor(w.speed)+' km/h',300,hy+16,9,'#8f9bc2','center',0,700,ORB)}});
 return G}
window._T=window._T||{};_T.gravity={W:GW,ai};GAMES.gravity={n:'GRAVITY · 중력 도박사',e:'',sub:'탭 한 번으로 중력 반전 · 무한 생존',card:'cardB',on:1,isNew:1,bgm:'bgm_drive',make:makeGravity,desc:'화면을 탭할 때마다 위아래 중력이 바뀝니다. 장애물을 피하고 보석을 모으세요.\n5회 연속 회피마다 점수 배율 상승, 장애물을 아슬아슬하게 스치면 위험 구간 보너스.\n속도는 생존 시간에 따라 계속 빨라집니다. 보석을 모으면 능력을 선택해 성장합니다.\n온라인/AI 대전: 같은 장애물 패턴에서 누가 더 높은 점수로 오래 버티는지 경쟁.'};
})();
