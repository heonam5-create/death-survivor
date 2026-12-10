'use strict';
function RNG(seed){let a=seed>>>0||1;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
Object.assign(SFXMAP,{flip_up:['n_flip_up'],flip_dn:['n_flip_dn'],gem:['n_gem_a','n_gem_b'],hit:['n_hit'],shield:['n_shield'],lvlup:['n_lvlup'],near:['n_near'],tstop:['n_tstop'],tgo:['n_tgo'],spawn:['n_spawn'],ghost:['n_ghost'],gclash:['n_gclash'],boss:['n_boss'],dash:['n_dash'],pick:['n_pick'],combo:['n_combo'],shot:['n_shot'],card:['n_card_a','n_card_b'],swap:['n_swap'],boomc:['n_boom_c'],absorb:['n_absorb'],split:['n_split'],line:['n_line'],claim:['n_claim'],cut:['n_cut']});
['level_up','new_highscore','game_over','hurry_up','time_over','mission_completed'].forEach(v=>SFXMAP['vo_'+v]=['vo_'+v]);
const AIN=['쉬움','보통','어려움','최상급'];
function startAI4(k,d){S.game=k;S.online=false;S.role=0;S.diff=d;S.mode='ai';S.opp='AI '+AIN[d];launch()}
function openNew(k){const g=GAMES[k],gs=GS(k);$('#shT').textContent=g.n;$('#shD').textContent=g.desc;
 $('#shD').insertAdjacentHTML('beforeend',`<div class="meta">플레이 ${gs.p||0}회 · 최고 ${gs.best||0}점${gs.bestT?` · 최장 ${gs.bestT.toFixed(1)}s`:''} · AI/온라인 ${gs.w}승 ${gs.l}패${gs.ow||gs.ol?` (온라인 ${gs.ow||0}승 ${gs.ol||0}패)`:''}${gs.unl&&gs.unl.length?`<br>해금: ${gs.unl.join(', ')}`:''}</div>`);
 $('#shB').innerHTML=`<div class="lbl">SOLO</div><button class="btn gr big" data-m="solo">게임 시작</button><div class="lbl">AI 대전</div><div class="row">${AIN.map((n,i)=>`<button class="btn ${['gr','cy','yl','pk'][i]}" style="font-size:1.3rem" data-ai="${i}">${n}</button>`).join('')}</div>`+(g.on?`<div class="lbl">ONLINE 1:1</div><button class="btn kakao big" data-m="host">카카오톡 친구와 온라인 대전</button>`:'');
 $('#shB').querySelectorAll('[data-ai]').forEach(b=>b.onclick=()=>{closeSheet();startAI4(k,+b.dataset.ai)});
 $('#shB').querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{closeSheet();b.dataset.m==='host'?hostRoom(k):startSolo(k,'solo')});
 $('#sheet').classList.add('on')}
function unlock(k,name){const g=GS(k);g.unl=g.unl||[];if(!g.unl.includes(name)){g.unl.push(name);saveST();toast('해금: '+name,1600);sfx('vo_level_up')}}
function endRun(k,o){const g=GS(k);g.p=(g.p||0)+1;const nb=o.score>(g.best||0);if(nb)g.best=o.score;if(o.time&&o.time>(g.bestT||0))g.bestT=o.time;saveST();
 const st=`최고 ${g.best}점${g.bestT?` · 최장 ${g.bestT.toFixed(1)}s`:''} · 플레이 ${g.p}회`;
 if(S.mode==='solo'){finish(nb,o.detail,{rec:false,title:nb?'NEW RECORD':'GAME OVER',col:nb?'var(--gold)':'var(--pk)',re:'재도전',stat:st});if(nb)setTimeout(()=>sfx('vo_new_highscore'),1300)}
 else finish(o.win,o.detail,{stat:st+`\n${GS(k).w+(o.win?1:0)}승 ${GS(k).l+(o.win?0:1)}패`})}
function pickUp(opts,cb){const d=document.createElement('div');d.className='ov on';d.style.alignItems='center';d.style.zIndex=18;d.style.pointerEvents='auto';
 d.innerHTML=`<div class="sh" style="width:92%;animation:pop .3s"><h2 style="font-family:var(--orb);letter-spacing:.3rem;text-align:center;color:var(--gold)">LEVEL UP</h2><p style="text-align:center">능력 하나를 선택하세요</p>${opts.map((o,i)=>`<button class="btn ${o.rare?'yl':'cy'}" data-i="${i}" style="text-align:left;padding:0 .4rem"><b style="font-size:1.5rem">${o.n}</b><br><span style="font-size:1.1rem;font-weight:700;color:#dfe6ff">${o.d}</span></button>`).join('')}</div>`;
 hud.appendChild(d);sfx('lvlup');d.querySelectorAll('[data-i]').forEach(b=>b.onclick=e=>{e.stopPropagation();sfx('confirm');d.remove();cb(opts[+b.dataset.i])})}
function choose3(pool,rng,taken){const av=pool.filter(u=>(taken[u.id]||0)<(u.max||9));const out=[];while(out.length<3&&av.length){let tot=av.reduce((a,u)=>a+(u.rare?1:4),0),r=rng()*tot,i=0;for(;i<av.length;i++){r-=av[i].rare?1:4;if(r<=0)break}out.push(av.splice(Math.min(i,av.length-1),1)[0])}return out}
function modeLabel(){return S.mode==='solo'?'솔로':S.online?'온라인 1:1 · vs 친구':'AI 대전 · '+S.opp}
function scorePill(x,y,label,val,col,al='left'){ctx.save();ctx.font=`800 10px ${ORB}`;ctx.textAlign=al;ctx.textBaseline='middle';ctx.fillStyle='rgba(255,255,255,.55)';ctx.fillText(label,x,y-9);ctx.font=`900 17px ${ORB}`;ctx.fillStyle=col;ctx.shadowColor=col;ctx.shadowBlur=10;ctx.fillText(val,x,y+7);ctx.restore()}

function raceGame(id,o){
 const seed=S.online?S.seed:(Math.random()*1e9)|0,me=new o.World(seed),ai=S.mode==='ai'?new o.World(seed):null,rem={s:0,d:false,x:0,y:0,on:S.online};
 const st={ph:'intro',T:1.4,paused:false,sendT:0,ff:false,done:false};
 hud.innerHTML=topBar(o.title,modeLabel())+(o.hud||'');bindX();
 function lvl(w,isAI){if(!w.lvlPending)return;w.lvlPending=false;const opts=choose3(o.ups,w.rng2,w.ups);if(!opts.length)return;if(isAI){w.applyUp(o.aiPick?o.aiPick(opts,w):opts[0]);return}st.paused=true;pickUp(opts,u=>{w.applyUp(u);st.paused=false;if(u.rare)unlock(id,u.n)})}
 function decide(){if(st.done)return;const ms=Math.floor(me.score);
  if(S.mode==='solo'){st.done=true;endRun(id,{score:ms,time:me.t,detail:`점수 ${ms} · 생존 ${me.t.toFixed(1)}s${o.extra?'\n'+o.extra(me):''}`});return}
  const os=Math.floor(ai?ai.score:rem.s),od=ai?ai.dead:rem.d;
  if(me.dead&&(od||os>ms)){st.done=true;endRun(id,{score:ms,time:me.t,win:ms>os,detail:`${ms} : ${os}\n생존 ${me.t.toFixed(1)}s`})}}
 return{
 update(dt){if(st.ph==='intro'){st.T-=dt;if(st.T<=0){st.ph='play';sfx('vo_go')}return}if(st.done)return;
  if(!st.paused&&!me.dead){me.step(dt);lvl(me,false);if(me.dead){sfx('vo_game_over');if(ai&&!ai.dead&&ai.score<=me.score)st.ff=true}}
  if(ai&&!ai.dead&&!st.paused){const n=st.ff?12:1;for(let i=0;i<n&&!ai.dead;i++){o.ai(ai,S.diff,dt);ai.step(dt,true);lvl(ai,true);if(st.ff&&ai.score>me.score)break}}
  if(S.online){st.sendT-=dt;if(st.sendT<=0){st.sendT=.1;const p=me.pos();send({t:'rs',s:Math.floor(me.score),d:me.dead,x:p.x,y:p.y})}}
  if(me.dead)decide()},
 net(m){if(m.t==='rs'){rem.s=m.s;rem.d=m.d;rem.x=m.x;rem.y=m.y}},dbg:()=>({me:Math.floor(me.score),rem:rem.s,dead:me.dead}),
 down(p){if(!st.paused&&st.ph==='play'&&!me.dead)o.down&&o.down(me,p)},move(p){o.move&&o.move(me,p)},up(p){o.up&&o.up(me,p)},
 key(c,d){if(!st.paused&&st.ph==='play')o.key&&o.key(me,c,d)},
 render(){o.draw(me,{ghost:ai||(S.online?rem:null),ai:!!ai,remote:S.online?rem:null});
  scorePill(14,82,'SCORE',Math.floor(me.score),'#fff');if(ai||S.online)scorePill(346,82,S.online?'FRIEND':'AI',Math.floor(ai?ai.score:rem.s)+((ai?ai.dead:rem.d)?' ✕':''),'#ff6f9a','right');
  if(st.ph==='intro')txt(o.title.split(' ')[0],180,300,30,'#fff','center',20,900,ORB);
  if(me.dead&&!st.done)txt('상대 결과 대기…',180,320,16,'#ffd23f','center',10)}}}
