'use strict';
(function(){
const CX=180,CY=318,DR=158,MAXL=10;
const rad=l=>7+l*4.2;
const UPS=[{id:'absorb',n:'흡수 범위',d:'야생 세포 흡수 범위 +25%',max:3},{id:'cd',n:'분열 속도',d:'분열 쿨타임 -25%',max:3},{id:'eff',n:'에너지 효율',d:'분열 비용 -20%',max:3},{id:'regen',n:'광합성',d:'에너지 재생 +50%',max:3},{id:'special',n:'특수 세포',d:'분열 시 30% 확률로 2단계 세포',max:1},
 {id:'mutant',n:'희귀 돌연변이',d:'희귀 · 가끔 어떤 단계와도 합쳐지는 변이 세포 생성',rare:1,max:1},{id:'shell',n:'세포벽',d:'희귀 · 야생 세포에게 한 번 먹혀도 살아남음',rare:1,max:1}];
class CW{constructor(seed){Object.assign(this,{rng:RNG(seed),rng2:RNG(seed^0x27d4eb2d),t:0,score:0,dead:false,en:60,emax:100,splits:0,cd:0,cdMax:.45,cost:8,regen:6,absorbR:1,cells:[],nid:1,ups:{},lvlPending:false,best:3,need:400,prevNeed:0,crisis:0,wildT:4,ev:null,shell:0});
  this.cells.push({id:0,x:CX,y:CY,vx:0,vy:0,lv:3,core:1,mine:1})}
 pos(){const c=this.cells[0];return{x:c.x,y:c.y}}
 applyUp(u){this.ups[u.id]=(this.ups[u.id]||0)+1;if(u.id==='absorb')this.absorbR*=1.25;if(u.id==='cd')this.cdMax*=.75;if(u.id==='eff')this.cost*=.8;if(u.id==='regen')this.regen*=1.5;if(u.id==='shell')this.shell++}
 splitCost(){return this.cost*(1+this.splits*.035)}
 zap(x,y){if(this.dead||this.en<15)return false;for(const c of this.cells)if(!c.mine&&Math.hypot(c.x-x,c.y-y)<rad(c.lv)+6){this.en-=15;const k=this.cells[0],dx=c.x-k.x,dy=c.y-k.y,l=Math.hypot(dx,dy)||1;c.vx=dx/l*420;c.vy=dy/l*420;if(c.lv>1)c.lv--;this.ev&&this.ev('zap',c);return true}return false}
 split(x,y){if(this.dead||this.cd>0)return false;const c=this.cells[0],k=this.splitCost();if(this.en<k){this.ev&&this.ev('noen');return false}this.en-=k;this.splits++;this.cd=this.cdMax;
  const dx=x-c.x,dy=y-c.y,l=Math.hypot(dx,dy)||1,lv=this.ups.special&&this.rng()<.3?2:1,mut=this.ups.mutant&&this.rng()<.12;
  this.cells.push({id:this.nid++,x:c.x+dx/l*(rad(c.lv)+rad(lv)+2),y:c.y+dy/l*(rad(c.lv)+rad(lv)+2),vx:dx/l*230,vy:dy/l*230,lv,mine:1,mut});this.ev&&this.ev('split',c);return true}
 area(){let a=0;for(const c of this.cells)a+=rad(c.lv)**2;return a/(DR*DR)}
 step(dt){if(this.dead)return;this.t+=dt;this.cd-=dt;this.en=Math.min(this.emax,this.en+this.regen*dt);const C=this.cells;
  this.wildT-=dt;if(this.wildT<=0){this.wildT=Math.max(.8,4.2-this.t*.028)*(.7+this.rng()*.6);const a=this.rng()*6.283,cl=this.cells[0].lv,big=this.rng()<Math.min(.55,Math.max(0,(this.t-20)/140)),lv=big?Math.min(MAXL,cl+1+(this.t>100&&this.rng()<.4?1:0)):1+Math.floor(this.rng()*cl);C.push({id:this.nid++,x:CX+Math.cos(a)*(DR-rad(lv)),y:CY+Math.sin(a)*(DR-rad(lv)),vx:-Math.cos(a)*40,vy:-Math.sin(a)*40,lv,mine:0});this.ev&&this.ev('wild')}
  for(const c of C){if(!c.core){c.vx+=(CX-c.x)*.25*dt;c.vy+=(CY-c.y)*.25*dt}c.vx*=Math.pow(.25,dt);c.vy*=Math.pow(.25,dt);c.x+=c.vx*dt;c.y+=c.vy*dt;const r=rad(c.lv),dx=c.x-CX,dy=c.y-CY,d=Math.hypot(dx,dy);if(d>DR-r){c.x=CX+dx/d*(DR-r);c.y=CY+dy/d*(DR-r);c.vx*=-.4;c.vy*=-.4}}
  for(let i=0;i<C.length;i++)for(let j=i+1;j<C.length;j++){const a=C[i],b=C[j];if(a.dead||b.dead)continue;const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||.01,ra=rad(a.lv),rb=rad(b.lv);if(d>=ra+rb)continue;
   if(a.mine&&b.mine&&!a.core&&!b.core&&(a.lv===b.lv||a.mut||b.mut)&&a.lv<MAXL){const nl=Math.max(a.lv,b.lv)+1;a.x=(a.x+b.x)/2;a.y=(a.y+b.y)/2;a.lv=nl;a.mut=false;b.dead=1;const v=10*Math.pow(2,nl);this.score+=v;this.en=Math.min(this.emax,this.en+4+nl);this.best=Math.max(this.best,nl);const core=this.cells[0];if(core.core&&nl-1>core.lv){core.lv=Math.min(MAXL,nl-1);this.ev&&this.ev('coreup',core)}this.ev&&this.ev('merge',a,v);continue}
   if(a.mine!==b.mine){const M=a.mine?a:b,X=a.mine?b:a,mr=rad(M.lv)*this.absorbR;if(M.lv>X.lv&&d<mr+rad(X.lv)){X.dead=1;const v=15*Math.pow(2,X.lv);this.score+=v;this.en=Math.min(this.emax,this.en+6+X.lv*2);this.ev&&this.ev('absorb',M,v);continue}
    if(X.lv>M.lv){if(M.core){if(this.shell>0){this.shell--;M.vx=-dx/d*300*(a===M?1:-1);M.vy=-dy/d*300*(a===M?1:-1);this.ev&&this.ev('shell',M);X.dead=1}else{this.dead=true;this.ev&&this.ev('dead',M)}}else{M.dead=1;this.ev&&this.ev('eaten',M)}continue}}
   const ov=(ra+rb-d)/2,nx=dx/d,ny=dy/d;a.x-=nx*ov;a.y-=ny*ov;b.x+=nx*ov;b.y+=ny*ov}
  this.cells=C.filter(c=>!c.dead);const ar=this.area();if(ar>.72){this.crisis+=dt;if(this.crisis>3){this.dead=true;this.ev&&this.ev('crowd')}}else this.crisis=Math.max(0,this.crisis-dt*2);
  this.score+=dt*3;if(this.score>=this.need){this.prevNeed=this.need;this.need=Math.floor(this.need*1.9);this.lvlPending=true}}}
function ai(w,d,dt){w.aiT=(w.aiT||0)-dt;if(w.aiT>0)return;w.aiT=[1.1,.7,.45,.3][d];const core=w.cells[0];if(w.area()>[.66,.62,.58,.54][d])return;
 const ones=w.cells.filter(c=>c.mine&&!c.core&&c.lv<=(w.ups.special?2:1));let tx,ty;
 const danger=w.cells.filter(c=>!c.mine&&c.lv>=core.lv);if(d>=1)for(const g of danger)if(Math.hypot(g.x-core.x,g.y-core.y)<rad(g.lv)+rad(core.lv)+[0,30,50,70][d]&&w.zap(g.x,g.y))return;
 if(ones.length&&Math.random()>[.5,.25,.1,0][d]){let best=null,bd=1e9;for(const o of ones){const dd=Math.hypot(o.x-core.x,o.y-core.y);if(dd<bd){bd=dd;best=o}}tx=best.x;ty=best.y}
 else{const a=Math.random()*6.283;tx=core.x+Math.cos(a)*50;ty=core.y+Math.sin(a)*50}
 if(d>=2)for(const g of danger){if(Math.hypot(g.x-tx,g.y-ty)<rad(g.lv)+30){const a=Math.atan2(core.y-g.y,core.x-g.x);tx=core.x+Math.cos(a)*50;ty=core.y+Math.sin(a)*50}}
 if(d>=1){const small=w.cells.filter(c=>!c.mine&&c.lv<core.lv);if(small.length&&d>=2){const s=small[0];core.vx+=(s.x-core.x)*.6;core.vy+=(s.y-core.y)*.6}}
 if(w.en<w.splitCost()+[0,4,10,16][d])return;w.split(tx,ty)}
function aiPick(opts){const pr={shell:8,mutant:7,eff:5,regen:5,cd:3,absorb:4,special:3};return opts.slice().sort((a,b)=>(pr[b.id]||0)-(pr[a.id]||0))[0]}
function makeCell(){let me;const ev=(k,c,v)=>{if(k==='split'){sfx('split',1,.6);burst(c.x,c.y,'#3ee6ee',6,120,2)}else if(k==='merge'){sfx('pin',Math.pow(2,Math.min(c.lv,14)/7)*.7,.8);sfx('absorb',1,.5);hitstop();shake(2+c.lv*.6);burst(c.x,c.y,'#3ee6ee',10+c.lv*3,180,3);ftext(c.x,c.y-18,`진화 Lv.${c.lv} +${v}`,'#3ee6ee',13);if(c.lv>=7)starBurst(c.x,c.y,6)}
  else if(k==='absorb'){sfx('gem',1,.7);burst(c.x,c.y,'#ffc93c',12,160);ftext(c.x,c.y-18,'흡수 +'+v,'#ffc93c',12);hitstop()}else if(k==='eaten'){sfx('hit',1.2,.6);shake(6);burst(c.x,c.y,'#ff3d7f',14,180)}
  else if(k==='dead'||k==='crowd'){sfx('core');shake(14);hitstop(.06);flash(.35,'#ff3d7f');burst(c?c.x:CX,c?c.y:CY,'#ff3d7f',30,260);if(k==='crowd')ftext(CX,CY,'공간 포화!','#ff3d7f',22)}
  else if(k==='coreup'){sfx('lvlup',1,.6);ftext(c.x,c.y-30,'핵 진화 Lv.'+c.lv,'#43f08f',16);flash(.15,'#43f08f')}else if(k==='zap'){sfx('shot',1,.7);shake(5);hitstop();burst(c.x,c.y,'#ffc93c',16,220)}else if(k==='shell'){sfx('shield');shake(8)}else if(k==='wild')sfx('spawn',.8,.3);else if(k==='noen')sfx('error',1,.4)};
 return raceGame('cell',{title:'INFINITE CELL 우주 증식',ups:UPS,aiPick,ai,
  World:class extends CW{constructor(s){super(s);if(!me){me=this;this.ev=ev}}},
  hud:`<div class="hbot"><div class="tip">탭한 방향으로 분열 · 같은 단계끼리 합쳐 진화 · 큰 야생 세포는 탭해서 밀어내기</div></div>`,
  down(w,p){if(!w.zap(p.x,p.y))w.split(p.x,p.y)},extra:w=>`최고 진화 Lv.${w.best} · 분열 ${w.splits}회`,
  draw(w,o){bgGrid('67,240,143');ctx.save();const g=ctx.createRadialGradient(CX,CY,20,CX,CY,DR);g.addColorStop(0,'rgba(20,50,40,.55)');g.addColorStop(1,'rgba(6,14,12,.85)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(CX,CY,DR,0,6.283);ctx.fill();
   const ar=w.area();ctx.strokeStyle=ar>.72?`rgba(255,61,127,${.6+.4*Math.sin(TIME*12)})`:'rgba(67,240,143,.55)';ctx.lineWidth=4;ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=16;ctx.beginPath();ctx.arc(CX,CY,DR+2,0,6.283);ctx.stroke();ctx.restore();
   for(let a=0;a<24;a++)drawImg('peg',CX+Math.cos(a/24*6.283+TIME*.05)*(DR+10),CY+Math.sin(a/24*6.283+TIME*.05)*(DR+10),7,7,0,.6);
   for(const c of w.cells){const r=rad(c.lv);if(c.mine){ctx.save();if(c.core){ctx.shadowColor='#43f08f';ctx.shadowBlur=22}drawImg(c.core?'ballB':'ballB',c.x,c.y,r*2,r*2,0,c.core?1:.92);ctx.restore();if(c.mut)drawImg('star',c.x,c.y,r,r,TIME*3);else if(c.lv<=9)drawImg('n'+c.lv,c.x,c.y,r*.55,r*.85,0,.95);if(c.core){ctx.strokeStyle='#43f08f';ctx.lineWidth=2;ctx.beginPath();ctx.arc(c.x,c.y,r+4,-1.571,-1.571+w.en/w.emax*6.283);ctx.stroke()}}
    else{drawImg('ballR',c.x,c.y,r*2,r*2,0,.85);if(c.lv<=9)drawImg('n'+c.lv,c.x,c.y,r*.5,r*.8,0,.8)}}
   const gh=o.ghost;if(gh&&o.ai)txt(`AI 최고 Lv.${gh.best}`,346,100,10,'#ff6f9a','right',0,700);
   const hy=548;txt('ENERGY',14,hy,9,'#43f08f','left',0,800,ORB);bar(68,hy-7,120,14,w.en/w.emax,'barB');txt('분열 '+Math.ceil(w.splitCost()),196,hy,10,'#aab','left',0,700);
   txt('공간 '+Math.round(w.area()*100)+'%',346,hy,11,w.area()>.6?'#ff3d7f':'#aab','right',0,800);bar(250,hy+10,96,8,(w.score-w.prevNeed)/(w.need-w.prevNeed),'barR');txt('Lv.'+w.best,180,96,12,'#43f08f','center',8,900,ORB)}})}
window._T=window._T||{};_T.cell={W:CW,ai};
GAMES.cell={n:'INFINITE CELL · 우주 증식',e:'',sub:'분열하고 합치고 진화하라',card:'cardG',on:1,isNew:1,bgm:'bgm_menu',make:makeCell,desc:'핵 세포를 기준으로 탭한 방향에 새 세포가 분열해 나갑니다. 분열할수록 에너지 비용이 커져요.\n같은 단계의 세포끼리 닿으면 합쳐져 한 단계 진화하고 점수가 두 배씩 커집니다.\n바깥에서 들어오는 야생 세포는 더 작으면 흡수, 더 크면 내 세포를 먹어 치웁니다. 핵보다 큰 야생 세포를 탭하면 에너지 15로 밀어내고 약화시킵니다. 핵이 먹히면 끝.\n접시가 72% 이상 차면 위기, 3초 지속되면 실패. 온라인/AI 대전: 같은 시드에서 진화 점수 경쟁.'};
})();
