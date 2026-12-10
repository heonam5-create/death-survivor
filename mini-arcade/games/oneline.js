'use strict';
(function(){
const GW=30,GH=40,CS=10,OX=30,OY=110,TICK=1/15,TOTAL=90*15,DELAY=3,DIRS=[[1,0],[0,1],[-1,0],[0,-1]];
function mkState(seed,np,hunters){const s={tick:0,seed:seed>>>0||9,own:new Int8Array(GW*GH),trail:new Int8Array(GW*GH),P:[],H:[]};
 const homes=[[7,30],[22,9]];for(let i=0;i<np;i++){const [hx,hy]=homes[i];for(let y=hy-2;y<=hy+2;y++)for(let x=hx-2;x<=hx+2;x++)s.own[y*GW+x]=i+1;s.P.push({x:hx,y:hy,d:i?1:3,stun:0,tr:[],hx,hy,cuts:0,lost:0})}
 for(let i=0;i<hunters;i++)s.H.push({x:5+i*9,y:4+(i%2)*6,d:i%4,t:0});return s}
function rn(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296}
const idx=(x,y)=>y*GW+x,inb=(x,y)=>x>=0&&y>=0&&x<GW&&y<GH;
function count(s,id){let n=0;for(let i=0;i<s.own.length;i++)if(s.own[i]===id)n++;return n}
function clearTrail(s,p,id){for(const c of p.tr)if(s.trail[c]===id)s.trail[c]=0;p.tr=[]}
function respawn(s,p,id){let best=-1,bd=1e9;for(let i=0;i<s.own.length;i++)if(s.own[i]===id){const d=Math.abs(i%GW-p.hx)+Math.abs((i/GW|0)-p.hy);if(d<bd){bd=d;best=i}}
 if(best<0){for(let y=p.hy-1;y<=p.hy+1;y++)for(let x=p.hx-1;x<=p.hx+1;x++)s.own[idx(x,y)]=id;best=idx(p.hx,p.hy)}p.x=best%GW;p.y=best/GW|0;p.stun=12}
function cut(s,pi,ev,by){const p=s.P[pi],id=pi+1;clearTrail(s,p,id);p.cuts++;const mine=[];for(let i=0;i<s.own.length;i++)if(s.own[i]===id)mine.push(i);const lose=Math.floor(mine.length*.15);
 for(let k=0;k<lose;k++){const j=Math.floor(rn(s)*mine.length);s.own[mine[j]]=0;mine.splice(j,1)}p.lost+=lose;respawn(s,p,id);ev&&ev('cut',pi,by,lose)}
function claim(s,pi,ev){const p=s.P[pi],id=pi+1;for(const c of p.tr){s.own[c]=id;s.trail[c]=0}p.tr=[];const seen=new Uint8Array(GW*GH),q=[];
 for(let x=0;x<GW;x++)for(const y of[0,GH-1]){const i=idx(x,y);if(s.own[i]!==id&&!seen[i]){seen[i]=1;q.push(i)}}for(let y=0;y<GH;y++)for(const x of[0,GW-1]){const i=idx(x,y);if(s.own[i]!==id&&!seen[i]){seen[i]=1;q.push(i)}}
 while(q.length){const i=q.pop(),x=i%GW,y=i/GW|0;for(const[dx,dy]of DIRS){const nx=x+dx,ny=y+dy;if(!inb(nx,ny))continue;const j=idx(nx,ny);if(!seen[j]&&s.own[j]!==id){seen[j]=1;q.push(j)}}}
 let gained=0;for(let i=0;i<s.own.length;i++)if(!seen[i]&&s.own[i]!==id){if(s.trail[i]){const o=s.trail[i];clearTrail(s,s.P[o-1],o);respawn(s,s.P[o-1],o)}s.own[i]=id;gained++}
 for(const h of s.H)if(s.own[idx(h.x,h.y)]===id&&!seen[idx(h.x,h.y)]){h.dead=1;ev&&ev('hunter',h)}s.H=s.H.filter(h=>!h.dead);ev&&ev('claim',pi,gained+0)}
function tick(s,dirs,ev){s.tick++;
 for(let i=0;i<s.P.length;i++){const p=s.P[i],id=i+1;if(p.stun>0){p.stun--;continue}const nd=dirs[i];if(nd!=null&&!(p.tr.length&&(nd+2)%4===p.d))p.d=nd;
  const nx=p.x+DIRS[p.d][0],ny=p.y+DIRS[p.d][1];if(!inb(nx,ny))continue;const j=idx(nx,ny);
  if(s.trail[j]===id){cut(s,i,ev,i);continue}if(s.trail[j]&&s.trail[j]!==id){const o=s.trail[j]-1;cut(s,o,ev,i)}
  p.x=nx;p.y=ny;if(s.own[j]!==id){s.trail[j]=id;p.tr.push(j);if(p.tr.length===1)ev&&ev('out',i)}else if(p.tr.length)claim(s,i,ev)}
 if(s.P.length>1){const a=s.P[0],b=s.P[1];if(a.x===b.x&&a.y===b.y&&(a.tr.length||b.tr.length)){if(a.tr.length)cut(s,0,ev,1);if(b.tr.length)cut(s,1,ev,0)}}
 for(const h of s.H){h.t++;if(h.t%2)continue;const p=s.P[0];let opts=[0,1,2,3].filter(d=>inb(h.x+DIRS[d][0],h.y+DIRS[d][1])&&s.own[idx(h.x+DIRS[d][0],h.y+DIRS[d][1])]!==1);if(!opts.length)opts=[0,1,2,3].filter(d=>inb(h.x+DIRS[d][0],h.y+DIRS[d][1]));
  let d=opts[Math.floor(rn(s)*opts.length)];if(p.tr.length&&rn(s)<.55){const tgt=p.tr[Math.floor(p.tr.length/2)],tx=tgt%GW,ty=tgt/GW|0;const g=opts.sort((u,v)=>(Math.abs(h.x+DIRS[u][0]-tx)+Math.abs(h.y+DIRS[u][1]-ty))-(Math.abs(h.x+DIRS[v][0]-tx)+Math.abs(h.y+DIRS[v][1]-ty)));d=g[0]}
  h.x+=DIRS[d][0];h.y+=DIRS[d][1];const j=idx(h.x,h.y);if(s.trail[j]===1||(p.x===h.x&&p.y===h.y&&p.tr.length))cut(s,0,ev,-1)}}
function aiDir(s,d){const me=s.P[1],op=s.P[0],id=2;me.plan=me.plan||{};const pl=me.plan,home=s.own[idx(me.x,me.y)]===id;
 const toHome=()=>{let best=null,bd=1e9;for(let k=0;k<4;k++){if(me.tr.length&&(k+2)%4===me.d)continue;const nx=me.x+DIRS[k][0],ny=me.y+DIRS[k][1];if(!inb(nx,ny)||s.trail[idx(nx,ny)]===id)continue;let m=1e9;for(let r=0;r<12&&m===1e9;r++)for(let yy=ny-r;yy<=ny+r;yy++)for(let xx=nx-r;xx<=nx+r;xx++)if(inb(xx,yy)&&s.own[idx(xx,yy)]===id)m=Math.min(m,Math.abs(xx-nx)+Math.abs(yy-ny));if(m<bd){bd=m;best=k}}return best==null?me.d:best};
 const opDist=Math.min(...me.tr.map(c=>Math.abs(c%GW-op.x)+Math.abs((c/GW|0)-op.y)),99);
 if(d>=2&&me.tr.length&&opDist<[0,0,6,9][d])return toHome();
 if(d>=3&&op.tr.length&&home){let tgt=null,bd=1e9;for(const c of op.tr){const dd=Math.abs(c%GW-me.x)+Math.abs((c/GW|0)-me.y),od=Math.min(...op.tr.slice(-1).map(()=>0))+ (op.tr.length>0?3:0);if(dd<bd&&dd<od+8){bd=dd;tgt=c}}
  if(tgt!=null){const tx=tgt%GW,ty=tgt/GW|0;const k=Math.abs(tx-me.x)>Math.abs(ty-me.y)?(tx>me.x?0:2):(ty>me.y?1:3);if(!(me.tr.length&&(k+2)%4===me.d))return k}}
 if(home&&!pl.legs){const L=[3,5,7,9][d]+Math.floor(Math.random()*4),k=Math.floor(Math.random()*4),turn=Math.random()<.5?1:3;pl.legs=[[k,L],[(k+turn)%4,L],[(k+2)%4,L+2]];pl.i=0;pl.n=0}
 if(pl.legs){if(me.tr.length>[14,20,28,36][d]){pl.legs=null;return toHome()}const leg=pl.legs[pl.i];if(!leg){pl.legs=null;return toHome()}let k=leg[0];const nx=me.x+DIRS[k][0],ny=me.y+DIRS[k][1];
  if(!inb(nx,ny)||s.trail[idx(nx,ny)]===id){pl.i++;pl.n=0;return toHome()}pl.n++;if(pl.n>=leg[1]){pl.i++;pl.n=0}if(pl.i>=pl.legs.length)pl.legs=null;if(!home&&me.tr.length===0)pl.legs=null;return k}
 return toHome()}
function makeOL(){const id='oneline',vs=S.mode!=='solo',me=S.online?S.role:0,np=vs?2:1,seed=S.online?S.seed:(Math.random()*1e9)|0;let s=mkState(seed,np,vs?0:3);
 const st={ph:'intro',T:1.3,acc:0,inp:[{},{}],want:null,sendQ:0,sw:null,done:false,addH:15*20};
 hud.innerHTML=topBar('ONE LINE 선 하나의 반란',modeLabel())+`<div class="hbot"><div class="ctl"><button data-d="2">◀</button><button data-d="3">▲</button><button data-d="1">▼</button><button data-d="0">▶</button></div><div class="tip">스와이프로 방향 · 내 영토 밖에서 선을 긋고 돌아오면 영토 확보</div></div>`;bindX();
 hud.querySelectorAll('[data-d]').forEach(b=>b.addEventListener('pointerdown',e=>{e.preventDefault();setDir(+b.dataset.d)}));
 const ev=(k,a,b,c)=>{if(k==='claim'){if(a===me){if(b>0){sfx('claim');sfx('pin',Math.pow(2,Math.min(b,120)/40)*.7,.6);hitstop();shake(3+Math.min(b,60)/10);ftext(OX+s.P[a].x*CS,OY+s.P[a].y*CS-14,'+'+b+'칸','#3ee6ee',14);burst(OX+s.P[a].x*CS,OY+s.P[a].y*CS,'#3ee6ee',10+Math.min(b,40),200)}}else if(b>0)sfx('claim',.8,.4)}
  else if(k==='cut'){const vic=s.P[a];sfx('cut');shake(a===me?14:6);hitstop(.05);if(a===me){flash(.3,'#ff3d7f');sfx('hit')}burst(OX+vic.x*CS,OY+vic.y*CS,a===0?'#3ee6ee':'#ff3d7f',30,240);ftext(180,300,a===me?`선 절단! 영토 -${c}`:b===me?`상대 선 절단! +`:'선 절단','#ff3d7f',18);if(b===me&&a!==me)sfx('combo')}
  else if(k==='out'&&a===me)sfx('line',1,.5);else if(k==='hunter'){sfx('gclash');burst(OX+a.x*CS,OY+a.y*CS,'#ffc93c',20,200);ftext(OX+a.x*CS,OY+a.y*CS,'헌터 포획','#ffc93c',13)}};
 function setDir(d){st.want=d;sfx('tick',1.4,.25)}
 function decide(){if(st.done)return;st.done=true;const a=count(s,me+1),tot=GW*GH,pa=Math.round(a/tot*1000)/10;
  if(!vs){const sc=Math.round(a/tot*10000);if(pa>=50)unlock(id,'반란 지도자 (50% 점령)');endRun(id,{score:sc,time:90,detail:`점령률 ${pa}% · 절단당함 ${s.P[0].cuts}회`});return}
  const b=count(s,2-me),pb=Math.round(b/tot*1000)/10;sfx('vo_time_over');endRun(id,{score:Math.round(a/tot*10000),win:a>b,detail:`${pa}% : ${pb}%`})}
 return{
 update(dt){if(st.ph==='intro'){st.T-=dt;if(st.T<=0){st.ph='play';sfx('vo_go')}return}if(st.done||dt===0)return;st.acc+=dt;let n=0;
  while(st.acc>=TICK&&n<4){const t=s.tick;
   if(S.online){if(st.inp[me][t+DELAY]===undefined){st.inp[me][t+DELAY]=st.want;send({t:'ol',n:t+DELAY,d:st.want})}if(t>=DELAY&&st.inp[1-me][t]===undefined)break}
   const dirs=[];if(S.online){dirs[me]=t<DELAY?null:st.inp[me][t];dirs[1-me]=t<DELAY?null:st.inp[1-me][t]}else{dirs[0]=st.want;if(vs)dirs[1]=aiDir(s,S.diff)}
   st.want=S.online?st.want:null;tick(s,dirs,ev);st.acc-=TICK;n++;
   if(!vs&&s.tick%st.addH===0&&s.H.length<7)s.H.push({x:Math.floor(rn(s)*GW),y:Math.floor(rn(s)*8),d:1,t:0});
   if(s.tick>=TOTAL){decide();return}if(s.tick===TOTAL-150)sfx('vo_hurry_up')}
  if(n===0&&st.acc>1)st.acc=1},
 net(m){if(m.t==='ol')st.inp[1-me][m.n]=m.d},dbg:()=>({tick:s.tick,a:count(s,1),b:count(s,2),pa:[s.P[0].x,s.P[0].y],pb:[s.P[1].x,s.P[1].y]}),
 down(p){st.sw={x:p.x,y:p.y}},move(p){const w=st.sw;if(!w)return;const dx=p.x-w.x,dy=p.y-w.y;if(Math.hypot(dx,dy)>16){setDir(Math.abs(dx)>Math.abs(dy)?(dx>0?0:2):(dy>0?1:3));st.sw={x:p.x,y:p.y}}},up(){st.sw=null},
 key(c,d){if(!d)return;const k={ArrowRight:0,KeyD:0,ArrowDown:1,KeyS:1,ArrowLeft:2,KeyA:2,ArrowUp:3,KeyW:3}[c];if(k!=null)setDir(k)},
 render(){bgGrid('255,61,127');ctx.fillStyle='rgba(5,4,12,.7)';ctx.fillRect(OX,OY,GW*CS,GH*CS);
  const C=[null,me===0?'rgba(62,230,238,':'rgba(255,61,127,',me===0?'rgba(255,61,127,':'rgba(62,230,238,'];
  for(let i=0;i<s.own.length;i++){const o=s.own[i];if(!o)continue;const x=OX+(i%GW)*CS,y=OY+(i/GW|0)*CS;ctx.fillStyle=C[o]+'.38)';ctx.fillRect(x,y,CS,CS)}
  for(let i=0;i<s.own.length;i++){const o=s.own[i];if(!o)continue;const x=i%GW,y=i/GW|0;if(x>0&&s.own[i-1]===o&&x<GW-1&&s.own[i+1]===o&&y>0&&s.own[i-GW]===o&&y<GH-1&&s.own[i+GW]===o)continue;ctx.fillStyle=C[o]+'.85)';ctx.fillRect(OX+x*CS+1,OY+y*CS+1,CS-2,CS-2)}
  for(let i=0;i<s.trail.length;i++){const t=s.trail[i];if(!t)continue;ctx.save();ctx.fillStyle=C[t]+'1)';ctx.shadowColor=C[t]+'1)';ctx.shadowBlur=8;ctx.fillRect(OX+(i%GW)*CS+2,OY+(i/GW|0)*CS+2,CS-4,CS-4);ctx.restore()}
  ctx.strokeStyle='rgba(255,255,255,.04)';ctx.beginPath();for(let x=0;x<=GW;x+=5){ctx.moveTo(OX+x*CS,OY);ctx.lineTo(OX+x*CS,OY+GH*CS)}for(let y=0;y<=GH;y+=5){ctx.moveTo(OX,OY+y*CS);ctx.lineTo(OX+GW*CS,OY+y*CS)}ctx.stroke();
  for(let y=OY;y<OY+GH*CS;y+=62){drawImg('narrowS',OX-6,y+31,10,62,0,.8);drawImg('narrowS',OX+GW*CS+6,y+31,10,62,0,.8)}for(let x=OX;x<OX+GW*CS;x+=62){drawImg('narrowS',x+31,OY-6,10,62,1.5708,.8);drawImg('narrowS',x+31,OY+GH*CS+6,10,62,1.5708,.8)}
  for(const h of s.H)drawImg('bomb',OX+h.x*CS+5,OY+h.y*CS+5,14,14,TIME*4);
  s.P.forEach((p,i)=>{const blink=p.stun>0&&Math.floor(TIME*12)%2;if(!blink)drawImg(i===me?'ballB':'ballR',OX+p.x*CS+5,OY+p.y*CS+5,16,16)});
  const tot=GW*GH,a=count(s,me+1);scorePill(14,82,'ME',(a/tot*100).toFixed(1)+'%','#3ee6ee');if(vs)scorePill(346,82,S.online?'FRIEND':'AI',(count(s,2-me)/tot*100).toFixed(1)+'%','#ff6f9a','right');
  txt(Math.max(0,Math.ceil((TOTAL-s.tick)/15))+'s',180,82,16,(TOTAL-s.tick)<150?'#ff3d7f':'#fff','center',8,900,ORB);
  if(st.ph==='intro')txt('ONE LINE',180,300,28,'#fff','center',20,900,ORB)}}}
window._T=window._T||{};_T.oneline={mkState,tick,aiDir,count};
GAMES.oneline={n:'ONE LINE · 선 하나의 반란',e:'',sub:'선 하나로 영토를 빼앗아라',card:'cardR',on:1,isNew:1,bgm:'bgm_action',make:makeOL,desc:'내 구슬은 쉬지 않고 움직입니다. 스와이프로 방향을 바꾸세요.\n내 영토 밖으로 나가면 선이 그어지고, 영토로 돌아오면 선으로 둘러싼 땅(상대 땅 포함)이 내 것이 됩니다.\n선이 그어진 동안 상대가 그 선을 밟으면 선이 끊기고 영토 15%를 잃은 채 집으로 돌아갑니다. 내 선을 스스로 밟아도 끊겨요.\n90초 뒤 더 넓은 영토를 가진 쪽이 승리. 솔로는 선을 노리는 헌터를 피하며 최대 점령.'};
})();
