// ===== 규칙 엔진 (방장이 실행) =====
'use strict';
const DIRS=['N','E','S','W'],DXY={N:[0,-1],E:[1,0],S:[0,1],W:[-1,0]},OPP={N:'S',S:'N',E:'W',W:'E'};
const DIR_KO={N:'위',E:'오른쪽',S:'아래',W:'왼쪽'};
const rnd=n=>Math.floor(Math.random()*n);
const roll=s=>1+rnd(s);
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=rnd(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const rotD=(d,r)=>DIRS[(DIRS.indexOf(d)+r)%4];
let S=null;

function log(t){if(!S)return;S.log.push(t);if(S.log.length>60)S.log.shift()}
function fx(e){if(!S)return;e.n=++S.fxn;S.fx.push(e);if(S.fx.length>25)S.fx.shift()}

// ---------- 생성 ----------
function newGame(seats,diff,nr){
 const deck=MANIFEST.deck;let iid=0;
 const items=[],expl=[],low=[],mid=[],high=[];
 deck.forEach(k=>{
  if(k.startsWith('e_')){const [,kind,mod]=k.split('_');expl.push({k:kind,m:mod||'',img:'c_'+k})}
  else if(MONS[k]){(MONS[k].tier==='L'?low:MONS[k].tier==='M'?mid:high).push(k)}
  else if(ITEMS[k])items.push({id:++iid,k});
 });
 S={v:1,fxn:0,fx:[],log:[],diff,nr:nr===undefined?1:(nr?1:0),round:1,ph:'setup',cur:0,meter:1,mid:0,
  seats:seats.map(s=>({own:s.own})),
  P:seats.map((s,i)=>({an:s.an,hp:ANIMALS[s.an].hp,room:'0,0',items:[],w:[],ch:null,alive:true,stuck:0,ord:0,mv:0,used:{},phase:0,fore:0,lv:1,xp:0,lvPend:0,bonus:0,rev:0})),
  cells:{},rooms:{},mons:[],boss:{placed:false,room:null,hp:BOSS.hp,dead:false,destroyed:0},
  deck:{item:shuffle(items),expl:shuffle(expl),mon:shuffle(low),mid:shuffle(mid),high:shuffle(high)},
  fight:null,fq:[],after:null,pend:null,over:null,busy:false};
 return S;
}
function drawItem(){return S.deck.item.shift()||null}
function drawMon(){const k=S.deck.mon.shift();if(!k)return null;const m={id:++S.mid,k,room:null,frozen:0,charged:0};S.mons.push(m);return m}
function iname(it){return ITEMS[it.k].n}
function pname(i){return `${ANIMALS[S.P[i].an].n}(${S.P[i].ord}번)`}
function halfName(r){const k=Object.keys(r.ex);const v=k.includes('N')?'위':'아래',h=k.includes('W')?'왼쪽':'오른쪽';return h+' '+v+' 칸'}
function otherHalf(id){const r=S.rooms[id];if(!r||r.halves<2)return null;return S.cells[r.x+','+r.y].rooms.find(x=>x!==id)}
function rname(id){const r=S.rooms[id];return r?ROOMK[r.kind].n+(r.halves>1?`(${halfName(r)})`:''):'?'}

// ---------- 방/타일 ----------
function repairRooms(){
 if(!S||!S.rooms)return;let fixed=0;
 for(const id of Object.keys(S.rooms)){const r=S.rooms[id];const c=S.cells[r.x+','+r.y];if(c&&c.rooms.includes(id))continue;
  const to=c?c.rooms[0]:'0,0';S.mons.forEach(m=>{if(m.room===id)m.room=to});S.P.forEach(p=>{if(p.room===id)p.room=to});
  if(S.rooms[to])S.rooms[to].items.push(...r.items);if(S.boss&&S.boss.room===id)S.boss.room=to;delete S.rooms[id];fixed++}
 if(fixed)log(`숨어 있던 겹친 방 ${fixed}개를 정리했어요`);return fixed;
}
function cellRooms(x,y){const c=S.cells[x+','+y];return c?c.rooms:null}
function placeTile(x,y,kind,fromDir,tileId){
 if(S.cells[x+','+y])return null; // 이미 방이 있는 칸엔 절대 겹쳐 놓지 않음
 // fromDir: 새 칸에서 원래 방 쪽 방향 (없으면 null)
 const opts=ROOMK[kind].tiles;tileId=tileId||opts[rnd(opts.length)];
 const base=TILES[tileId];let best=[],bs=-99;
 for(let r=0;r<4;r++){
  const ex=base.map(h=>{const o={};for(const d in h)o[rotD(d,r)]=h[d];return o});
  if(fromDir&&!ex.some(h=>h[fromDir]))continue;
  let sc=0;ex.forEach(h=>{for(const d in h){if(d===fromDir)continue;const [dx,dy]=DXY[d];const n=cellRooms(x+dx,y+dy);if(!n)sc+=1;else if(n.some(id=>S.rooms[id].ex[OPP[d]]))sc+=2;else sc-=1}});
  if(sc>bs){bs=sc;best=[{r,ex}]}else if(sc===bs)best.push({r,ex});
 }
 if(!best.length)return null;
 const pick=best[rnd(best.length)];const key=x+','+y;
 const ids=pick.ex.map((h,i)=>base.length>1?key+'#'+i:key);
 S.cells[key]={x,y,tile:tileId,rot:pick.r,kind,rooms:ids};
 pick.ex.forEach((h,i)=>{S.rooms[ids[i]]={id:ids[i],x,y,h:i,kind,terr:ROOMK[kind].terr||null,ex:h,items:[],cross:0,dead:false,halves:base.length}});
 if(!fromDir)return ids[0];
 return ids.find(id=>S.rooms[id].ex[fromDir]);
}
function edges(id){
 const r=S.rooms[id];const out=[];if(!r||r.dead)return out;
 for(const d in r.ex){const [dx,dy]=DXY[d];const n=cellRooms(r.x+dx,r.y+dy);
  if(!n){out.push({d,free:true,x:r.x+dx,y:r.y+dy});continue}
  const to=n.find(t=>S.rooms[t].ex[OPP[d]]);if(to&&!S.rooms[to].dead)out.push({d,to});}
 return out;
}
const monOk=id=>{const r=S.rooms[id];return r&&!r.dead&&r.kind!=='start'&&r.kind!=='boss'};
function playersIn(id){return S.P.map((p,i)=>i).filter(i=>S.P[i].alive&&S.P[i].room===id)}
function monsIn(id){return S.mons.filter(m=>m.room===id)}
function enemyIn(id){return monsIn(id).length>0||(S.boss.placed&&!S.boss.dead&&S.boss.room===id)}
function frontier(){const out=[];for(const id in S.rooms){const r=S.rooms[id];if(r.dead)continue;edges(id).forEach(e=>{if(e.free&&!out.some(o=>o.x===e.x&&o.y===e.y))out.push({x:e.x,y:e.y,from:id,d:e.d})})}return out}
function dist(fromId){const D={[fromId]:0},q=[fromId];while(q.length){const c=q.shift();edges(c).forEach(e=>{if(e.to&&D[e.to]==null){D[e.to]=D[c]+1;q.push(e.to)}})}return D}

// ---------- 아이템 보유 ----------
function cap(p){return p.ch&&p.ch.k==='bag'?6:p.an==='doggy'?4:3}
function wslots(p){return p.ch&&p.ch.k==='dual'?2:1}
function pdice(p){return p.ch?ITEMS[p.ch.k].die.slice():[4]}
function patk(p){return ANIMALS[p.an].atk+(p.bonus||0)+p.w.reduce((s,w)=>s+ITEMS[w.k].atk,0)}
function giveItem(i,it,roomFallback){
 const p=S.P[i];const d=ITEMS[it.k];
 if(d.c==='w'){if(p.w.length>=wslots(p)){const old=p.w.shift();S.rooms[p.room].items.push(old);log(`${pname(i)}: ${iname(old)}을(를) 내려놓음`)}p.w.push(it)}
 else if(d.c==='c'){if(p.ch){S.rooms[p.room].items.push(p.ch);log(`${pname(i)}: ${iname(p.ch)}을(를) 내려놓음`)}p.ch=it;fixCap(i)}
 else{if(p.items.length>=cap(p)){S.rooms[roomFallback||p.room].items.push(it);log(`${pname(i)}: 가방이 꽉 차서 ${iname(it)}을(를) 방에 둠`);return false}p.items.push(it)}
 return true;
}
function fixCap(i){const p=S.P[i];const r=S.rooms[p.room];while(p.w.length>wslots(p))r.items.push(p.w.pop());while(p.items.length>cap(p))r.items.push(p.items.pop())}
function takeItem(i,id){const p=S.P[i];for(const arr of [p.items,p.w]){const j=arr.findIndex(x=>x.id===id);if(j>=0)return arr.splice(j,1)[0]}if(p.ch&&p.ch.id===id){const c=p.ch;p.ch=null;fixCap(i);return c}return null}
function hasItem(i,id){const p=S.P[i];return p.items.find(x=>x.id===id)||p.w.find(x=>x.id===id)||(p.ch&&p.ch.id===id?p.ch:null)}
function itemCount(p){return p.items.length+p.w.length+(p.ch?1:0)}

// ---------- 보스 미터 ----------
function meterUp(src){
 if(S.meter>=8){log('보스 미터는 이미 최고 단계!');return}
 S.meter++;fx({t:'meter',lv:S.meter});log(`⚠ 보스 경보! 보스 미터 ${S.meter}단계 — ${METER_KO[S.meter].slice(3)}`);
 const L=S.meter;
 if(L===2||L===4||L===7)addSpecial('spawn');
 if(L===3){S.deck.mon=shuffle(S.deck.mon.concat(S.deck.mid));S.deck.mid=[];log('중급 몬스터가 몬스터 더미에 섞였다')}
 if(L===5){S.deck.mon=shuffle(S.deck.mon.concat(S.deck.high));S.deck.high=[];log('상급 몬스터가 몬스터 더미에 섞였다')}
 if(L===6)addSpecial('boss');
 if(L===8)log('우주 고래가 움직이기 시작한다! 매 라운드 방 하나를 부순다.');
}
function addSpecial(kind){
 const fr=frontier().filter(f=>S.rooms[f.from].kind!=='boss');if(!fr.length){log('새 방을 놓을 빈 자리가 없다');return}
 let f;
 if(kind==='boss'){const D=dist('0,0');fr.forEach(f=>f.dd=(D[f.from]??0)+Math.random()*0.5);fr.sort((a,b)=>b.dd-a.dd);f=fr[0]}
 else f=fr[rnd(fr.length)];
 const id=placeTile(f.x,f.y,kind,OPP[f.d]);if(!id)return;
 fx({t:'tile',cell:f.x+','+f.y});
 if(kind==='boss'){S.boss.placed=true;S.boss.room=id;fx({t:'boss'});log('보스 방이 나타났다! 우주 고래가 기다린다.')}
 else log('새 몬스터 소환 방이 나타났다');
}

// ---------- 탐험 ----------
function applyExplore(card,id,opt){
 const r=S.rooms[id];const k=card.k,m=card.m;
 if(k==='loot'){fx({t:'chest'});for(let n=0;n<3;n++){const it=drawItem();if(it)r.items.push(it)}log('보물 방! 아이템 3개가 생겼다')}
 if(k==='collapse'){const it=drawItem();if(it)r.items.push(it)}
 if(m==='LO'){const it=drawItem();if(it){r.items.push(it);log('방 털기! 아이템 1개')}}
 if(m==='GI'){const it=drawItem();if(it){S.rooms['0,0'].items.push(it);log('낯선 이의 선물! 시작 방에 아이템 1개')}}
 if(m==='AM'){const mo=drawMon();if(mo){mo.room=id;fx({t:'mon',id:mo.id});log(`기습! ${MONS[mo.k].n}이(가) 나타났다`)}}
 if(m==='BA'&&!(opt&&opt.noBA))meterUp();
}
function explore(i,dir,cardIdx){
 const p=S.P[i];const r=S.rooms[p.room];const [dx,dy]=DXY[dir];const x=r.x+dx,y=r.y+dy;
 let card;
 if(cardIdx!=null&&S.pend&&S.pend.t==='fore'){card=S.pend.cards.splice(cardIdx,1)[0];S.deck.expl=shuffle(S.pend.cards).concat(S.deck.expl);S.pend=null}
 else card=S.deck.expl.shift();
 if(!card)return false;
 const id=placeTile(x,y,card.k,OPP[dir]);
 if(!id){S.deck.expl.push(card);log('그 방향에는 방을 놓을 수 없다');return false}
 fx({t:'explore',img:card.img,cell:x+','+y});
 log(`${pname(i)} 탐험: ${ROOMK[card.k].n}${card.m?' · '+MOD_KO[card.m]:''}`);
 moveP(i,id,true);
 applyExplore(card,id);
 p.mv=0;
 return true;
}
function moveP(i,id,noCost){
 const p=S.P[i];p.room=id;const r=S.rooms[id];fx({t:'step'});
 if(!noCost)p.mv--;
 if(enemyIn(id)&&!p.phase){p.mv=0;log(`${pname(i)}: 적과 마주쳐 전투에 묶였다!`)}
 else{const o=otherHalf(id);if(o&&enemyIn(o))log(`${pname(i)}: 갈림 방 대각선 벽 너머에 몬스터가 있어요. 벽에 막혀 있어서 싸우지 않아요`)}
 if(r.kind==='trap'){fx({t:'trap'});p.stuck=1;p.mv=0;log(`${pname(i)}: 슬라임 함정에 갇혔다! 다음 차례도 못 움직인다`)}
 if(r.kind==='collapse'){r.cross++;if(r.cross>=3)collapse(id)}
}
function sendStart(i){S.P[i].room='0,0'}
const NR_CAP=3,NR_XP=3,NR_REV=2,NR_HPMAX=3;
function gainXp(i,n){if(!S.nr||!n)return;const p=S.P[i];if(!p.alive)return;p.xp=(p.xp||0)+n;
 while(p.xp>=NR_XP){p.xp-=NR_XP;p.lv=(p.lv||1)+1;p.lvPend=(p.lvPend||0)+1;fx({t:'lvup',i,lv:p.lv});log(`⭐ ${pname(i)} 레벨 ${p.lv}! 공격력 +1 또는 목숨 +1을 고르세요`)}}
function doRevive(){if(!S.nr)return;S.P.forEach((p,i)=>{if(!p.alive&&p.rev&&S.round>=p.rev){p.alive=true;p.hp=1;p.room='0,0';p.rev=0;p.stuck=0;fx({t:'revive',i});log(`💫 ${pname(i)}이(가) 시작 방에서 부활했다! (목숨 1) — 대가로 보스 미터 +1`);meterUp()}})}
function hurt(i,why){
 const p=S.P[i];p.hp--;fx({t:'hurt',i});
 if(p.hp<=0){p.alive=false;const r=S.rooms[p.room]&&!S.rooms[p.room].dead?S.rooms[p.room]:S.rooms['0,0'];
  r.items.push(...p.items,...p.w);if(p.ch)r.items.push(p.ch);p.items=[];p.w=[];p.ch=null;log(`💀 ${pname(i)}이(가) 쓰러졌다… 가진 물건은 ${ROOMK[r.kind].n}에 남았다`);if(S.nr){p.rev=S.round+NR_REV;log(`${pname(i)}은(는) ${NR_REV}라운드 뒤 시작 방에서 부활해요 (보스 미터 +1)`)}fx({t:'dead',i});checkOver();return false}
 return true;
}
function collapse(id){
 const r=S.rooms[id];r.dead=true;r.items=[];fx({t:'collapse',cell:r.x+','+r.y});log(`${ROOMK[r.kind].n}이(가) 무너졌다!`);
 S.mons=S.mons.filter(m=>m.room!==id);
 playersIn(id).forEach(i=>{if(hurt(i))sendStart(i)});
}
function checkOver(){
 if(S.over)return true;
 if(S.boss.dead){S.over='win';S.ph='over';fx({t:'win'});log('🎉 모든 보스를 물리쳤다! 승리!');return true}
 if(S.P.every(p=>!p.alive)){S.over='lose';S.ph='over';fx({t:'lose'});log('모두 쓰러졌다… 패배');return true}
 return false;
}

// ---------- 준비 ----------
async function setupGame(){
 // 1. 순서 정하기 (D4)
 let rolls,g=0;do{rolls=S.P.map(()=>roll(4))}while(hasTie(rolls)&&g++<200);
 const order=S.P.map((p,i)=>i).sort((a,b)=>rolls[b]-rolls[a]||a-b);
 order.forEach((pi,k)=>S.P[pi].ord=k+1);
 fx({t:'orderroll',rolls});log('D4를 굴려 순서를 정했다: '+order.map(i=>`${ANIMALS[S.P[i].an].n} ${rolls[i]}`).join(', '));
 // 2. 시작 방 + 탐험 4장
 placeTile(0,0,'start',null,'t_start');
 commit();await sleep(900);
 for(const d of shuffle(DIRS.slice())){
  const card=S.deck.expl.shift();const id=placeTile(DXY[d][0],DXY[d][1],card.k,OPP[d]);
  if(!id){S.deck.expl.push(card);continue}
  fx({t:'explore',img:card.img,cell:S.rooms[id].x+','+S.rooms[id].y});log(`준비: ${ROOMK[card.k].n}${card.m?' · '+MOD_KO[card.m]:''}`);
  applyExplore(card,id);commit();await sleep(1100);
 }
 {const ba=S.log.filter(l=>l.startsWith('준비:')&&l.includes('보스 경보')).length;fx({t:'setupsum',ba,lv:S.meter});if(ba)log(`준비 카드 4장 중 보스 경보 ${ba}장 → 보스 미터 ${S.meter}단계에서 시작`)}
 // 3. 아이템
 S.P.forEach((p,i)=>{const n=p.an==='panda'?2:1;for(let k=0;k<n;k++){const it=drawItem();if(it){giveItem(i,it);log(`${pname(i)}: ${iname(it)} 획득`)}}});
 fx({t:'deal'});
 log('보스 카드 3장을 뒤집어 놓았다 (보스 미터 6에 등장)');
 S.ph='move';S.cur=firstAlive();beginTurn();commit();
}
function hasTie(r){return new Set(r).size<r.length}
function orderList(){return S.P.map((p,i)=>i).sort((a,b)=>S.P[a].ord-S.P[b].ord)}
function firstAlive(){return orderList().find(i=>S.P[i].alive)}
function beginTurn(){
 const i=S.cur;const p=S.P[i];p.mv=ANIMALS[p.an].mv;p.phase=0;p.fore=0;
 if(p.stuck){p.stuck=0;p.mv=0;log(`${pname(i)}: 함정에 갇혀 이번 차례 못 움직인다`)}
 fx({t:'turn',i});log(`▶ ${pname(i)}의 이동 차례`);
}

// ---------- 행동 처리 ----------
function apply(seat,a){
 if(!S||S.over||S.busy&&a.t!=='ready'&&!S.fight)return;
 const i=seat;const p=S.P[i];if(!p)return;
 if(a.t==='lvup'){if(!(p.lvPend>0)||!p.alive)return;p.lvPend--;let k=a.k;if(k==='hp'&&p.hp>=NR_HPMAX)k='atk';
  if(k==='hp'){p.hp++;log(`⭐ ${pname(i)}: 목숨 +1 (♥${p.hp})`)}else{p.bonus=(p.bonus||0)+1;log(`⭐ ${pname(i)}: 공격력 +1 (⚔${patk(p)})`)}fx({t:'lvpick',i,k});commit();return}
 // 전투 행동
 if(S.ph==='fight'&&S.fight){fightAct(i,a);commit();return}
 if(a.t==='forepick'&&S.pend&&S.pend.t==='fore'&&S.pend.i===i){explore(i,S.pend.dir,a.k);commit();return}
 if(S.ph!=='move'||S.cur!==i)return;
 if(!p.alive){endTurn();return}
 const room=S.rooms[p.room];
 switch(a.t){
 case 'go':{
  if(S.pend)return;
  const e=edges(p.room).find(e=>e.d===a.d&&!e.free&&e.to===a.to)||edges(p.room).find(e=>e.to===a.to);
  if(e&&e.to){if(enemyIn(p.room)&&!p.phase)return;if(p.mv<1&&!p.phase)return;moveP(i,e.to,!!p.phase);if(p.phase)log(`${pname(i)}: 벽 통과기로 ${rname(e.to)}(으)로`);else log(`${pname(i)} → ${rname(e.to)}`)}
  else{const f=edges(p.room).find(e=>e.free&&e.d===a.d);if(!f||p.mv<1||enemyIn(p.room))return;
   if(!S.deck.expl.length){log('탐험 카드가 다 떨어졌다');break}
   if(p.fore){p.fore=0;S.pend={t:'fore',i,dir:a.d,cards:S.deck.expl.splice(0,4)};log(`${pname(i)}: 예지력! 탐험 카드 4장 중 1장을 고른다`);break}
   explore(i,a.d)}
  break}
 case 'pick':{if(enemyIn(p.room))return;const j=room.items.findIndex(x=>x.id===a.id);if(j<0)return;const it=room.items[j];
  if(ITEMS[it.k].c==='o'&&p.items.length>=cap(p)){log('가방이 꽉 찼다');break}
  room.items.splice(j,1);giveItem(i,it);fx({t:'pick',k:it.k});log(`${pname(i)}: ${iname(it)} 주움`);break}
 case 'drop':{const it=takeItem(i,a.id);if(!it)return;room.items.push(it);fx({t:'drop'});log(`${pname(i)}: ${iname(it)} 내려놓음`);break}
 case 'give':{const j=a.to;const q=S.P[j];if(!q||!q.alive||j===i)return;const it=hasItem(i,a.id);if(!it)return;
  const near=q.room===p.room&&!enemyIn(p.room);const bag=p.ch&&p.ch.k==='bag'&&!p.used.bag;
  if(!near&&!bag)return;if(!near)p.used.bag=1;
  takeItem(i,a.id);giveItem(j,it);fx({t:'give',k:it.k});log(`${pname(i)} → ${pname(j)}: ${iname(it)} ${near?'건네줌':'(무한 가방으로 전송)'}`);break}
 case 'kunai':{if(p.used.kunai||!p.w.some(w=>w.k==='kunai'))return;const m=S.mons.find(m=>m.id===a.m);if(!m||MONS[m.k].nomove)return;
  if(!edges(p.room).some(e=>e.to===m.room))return;m.room=p.room;p.used.kunai=1;p.mv=0;fx({t:'mstep'});log(`${pname(i)}: 쿠나이 사슬로 ${MONS[m.k].n}을(를) 끌어왔다!`);break}
 case 'use':useField(i,a);break;
 case 'end':endTurn();return;
 }
 if(S.ph==='move'&&!S.P[S.cur].alive&&!S.over){endTurn();return}
 commit();
}
function useField(i,a){
 const p=S.P[i];const it=p.items.find(x=>x.id===a.id);if(!it)return;const d=ITEMS[it.k];if(!d.field)return;
 const done=()=>{takeItem(i,it.id);fx({t:'use',k:it.k});};
 switch(d.field){
 case 'warp':{const m=S.mons.find(m=>m.id===a.m);if(!m||MONS[m.k].nomove)return;done();const v=roll(4);fx({t:'throw',dice:[{s:4,v}],lbl:'워프오매틱 방향',fast:1});
  const dir=Object.keys(S.rooms[m.room].ex).find(k=>S.rooms[m.room].ex[k].includes(v));const e=dir&&edges(m.room).find(e=>e.d===dir&&e.to&&monOk(e.to));
  if(e){m.room=e.to;fx({t:'mstep'});log(`워프오매틱 D4=${v}: ${MONS[m.k].n}이(가) ${rname(e.to)}(으)로 이동`)}else log(`워프오매틱 D4=${v}: 그쪽으로는 못 간다`);break}
 case 'omega':{const m=S.mons.find(m=>m.id===a.m);if(!m||MONS[m.k].nomove||!monOk(a.to))return;done();m.room=a.to;fx({t:'mstep'});log(`오메가 워프: ${MONS[m.k].n} → ${rname(a.to)}`);break}
 case 'allywarp':{const j=a.to;const q=S.P[j];if(!q||!q.alive||j===i)return;done();q.room=p.room;fx({t:'step'});log(`동료 워프: ${pname(j)}이(가) 왔다`);break}
 case 'teamwarp':{done();S.P.forEach((q,j)=>{if(q.alive&&j!==i)q.room=p.room});fx({t:'step'});log('팀 워프: 모두 모였다!');break}
 case 'phaser':{done();p.phase=1;log(`${pname(i)}: 벽 통과기 작동! 이번 차례 자유롭게 지나간다`);break}
 case 'trekker':{const r=S.rooms[p.room];const t=S.rooms[a.to];if(!r.terr||!t||t.dead||t.terr!==r.terr||t.id===r.id)return;done();moveP(i,t.id,true);log(`지형 탐험가: ${TERR_KO[r.terr]} 지형으로 순간이동`);break}
 case 'foresight':{done();p.fore=1;log(`${pname(i)}: 예지력 준비! 다음 탐험 때 카드를 골라 놓는다`);break}
 case 'freeze':{const m=S.mons.find(m=>m.id===a.m);if(!m)return;done();m.frozen=1;fx({t:'freeze'});log(`얼음 가루: ${MONS[m.k].n}이(가) 얼어붙었다`);break}
 case 'binoculars':{const f=edges(p.room).find(e=>e.free&&e.d===a.d);if(!f)return;const card=S.deck.expl.shift();if(!card)return;
  const id=placeTile(f.x,f.y,card.k,OPP[a.d]);if(!id){S.deck.expl.unshift(card);return}done();fx({t:'explore',img:card.img,cell:f.x+','+f.y});
  log(`쌍안경: ${ROOMK[card.k].n}${card.m?' · '+MOD_KO[card.m]:''} 을(를) 미리 놓았다`);applyExplore(card,id,{noBA:1});break}
 }
}
function endTurn(){
 const ol=orderList();let k=ol.indexOf(S.cur);fx({t:'endturn'});
 for(k=k+1;k<ol.length;k++)if(S.P[ol[k]].alive)break;
 if(k<ol.length){S.cur=ol[k];beginTurn();commit();return}
 startFights('mmove');
}

// ---------- 전투 ----------
function findFights(){
 const ids=[];orderList().forEach(i=>{const p=S.P[i];if(p.alive&&enemyIn(p.room)&&!ids.includes(p.room))ids.push(p.room)});return ids;
}
function startFights(next){S.after=next;S.fq=findFights();nextFight()}
function nextFight(){
 if(checkOver()){commit();return}
 while(S.fq.length){const id=S.fq.shift();if(playersIn(id).length&&enemyIn(id)){beginFight(id);return}}
 S.fight=null;goPhase(S.after);
}
function beginFight(id){
 S.ph='fight';
 S.fseq=(S.fseq||0)+1;
 const F={id:S.fseq,rr:0,room:id,pl:playersIn(id),mons:monsIn(id).map(m=>m.id),boss:S.boss.placed&&!S.boss.dead&&S.boss.room===id,pd:{},md:{},bd:null,ready:{},rolled:{},res:null,stage:'proll',deer:{}};
 F.pl.forEach(i=>F.pd[i]=pdice(S.P[i]).map(s=>({s,v:null})));
 F.mons.forEach(mid=>{const m=S.mons.find(x=>x.id===mid);let dz=MONS[m.k].dice.slice();if(m.k==='minotaur'&&m.charged){dz=[6,6,6];m.charged=0}if(m.k==='mimic'&&S.meter>=6)dz=[10];F.md[mid]=dz.map(s=>({s,v:null}))});
 if(F.boss)F.bd=BOSS.dice.map(s=>({s,v:null}));
 S.fight=F;fx({t:'fight',room:id});
 log(`⚔ 전투! ${rname(id)}에서 ${F.pl.map(pname).join(', ')} vs ${F.mons.map(m=>MONS[S.mons.find(x=>x.id===m).k].n).concat(F.boss?[BOSS.n]:[]).join(', ')}`);
 commit();
}
function fightFlags(F){
 const ks=F.mons.map(id=>S.mons.find(m=>m.id===id)).filter(Boolean).map(m=>m.k);
 return {noItem:ks.includes('slime'),noExtra:ks.includes('goat')};
}
function fightTotals(F){
 const r=S.rooms[F.room];const pl=F.pl.filter(i=>S.P[i].alive);
 const cnt=Math.max(1,pl.filter(i=>S.P[i].an!=='hedgehog').length);
 const nul=pl.map(i=>ANIMALS[S.P[i].an].nul).filter(Boolean);
 const enemies=F.mons.length+(F.boss?1:0);
 const parts=[];let mt=0;
 F.mons.forEach(id=>{const m=S.mons.find(x=>x.id===id);if(!m)return;const M=MONS[m.k];
  let base=S.nr?M.atk+Math.floor(M.atk*(cnt-1)/2):M.atk*cnt,tb=0,ab=0; // 새 규칙: 추가 동물은 공격력의 절반만 더함
  const adv=r.terr&&M.ty.includes(r.terr);if(adv&&!(M.tier!=='H'&&nul.includes(r.terr)))tb=M.tb;
  if(m.k==='ninja'&&enemies>1)ab+=5;
  if(m.k==='rat')ab+=5*pl.filter(i=>S.P[i].items.length>=3).length;
  if(m.k==='mimic')ab+=pl.reduce((s,i)=>s+itemCount(S.P[i]),0);
  const dv=(F.md[id]||[]).reduce((s,d)=>s+(d.v||0),0);const t=base+tb+ab+dv;mt+=t;
  parts.push({id,k:m.k,base,tb,ab,dv,t,adv});});
 if(F.boss){const base=BOSS.atk*cnt,ab=(S.diff?5:10)*cnt+S.boss.destroyed;const dv=F.bd.reduce((s,d)=>s+(d.v||0),0);const t=base+ab+dv;mt+=t;parts.push({boss:1,base,tb:0,ab,dv,t})}
 let pt=0;const pp=[];
 pl.forEach(i=>{const p=S.P[i];const a=patk(p);const dv=(F.pd[i]||[]).reduce((s,d)=>s+(d.v||0),0);pt+=a+dv;pp.push({i,a,dv,t:a+dv})});
 return {pt,mt,parts,pp,cnt};
}
function fightAct(i,a){
 const F=S.fight;if(!F||F.res)return;const inF=F.pl.includes(i);const p=S.P[i];const fl=fightFlags(F);
 if(a.t==='roll'){if(!inF||F.stage!=='proll'||F.rolled[i])return;F.rolled[i]=1;const vals=F.pd[i].map(d=>(d.v=roll(d.s)));fx({t:'throw',side:'p',dice:F.pd[i].map(d=>({s:d.s,v:d.v})),lbl:ANIMALS[S.P[i].an].n});
  log(`🎲 ${pname(i)} 주사위: ${vals.join('+')}`);if(F.pl.every(j=>F.rolled[j]||!S.P[j].alive))enemyRoll();return}
 if(a.t!=='escape'&&F.stage!=='items')return;
 if(a.t==='ready'){if(!inF)return;F.ready[i]=1;if(F.pl.every(j=>F.ready[j]||!S.P[j].alive))resolveFight();return}
 if(a.t==='escape'){if(!inF||p.an!=='deer'||p.used.deer)return;p.used.deer=1;const v=roll(6);fx({t:'throw',dice:[{s:6,v}],lbl:'아기 사슴 도망 (5 이상 성공)',fast:1});
  if(v>4){const opts=edges(F.room).filter(e=>e.to&&!enemyIn(e.to));if(opts.length){fx({t:'evade'});leaveFight(i,opts[rnd(opts.length)].to);log(`아기 사슴 D6=${v}: 도망쳤다!`)}else log(`아기 사슴 D6=${v}: 도망칠 곳이 없다`)}
  else log(`아기 사슴 D6=${v}: 도망 실패`);return}
 if(a.t==='cane'){if(!inF||p.used.cane||!p.w.some(w=>w.k==='cane')||fl.noItem||fl.noExtra)return;const d=(F.pd[a.who]||[])[a.idx];if(!d||!F.pl.includes(a.who))return;p.used.cane=1;d.v=d.s;fx({t:'use',k:'cane'});log(`주사위 지팡이: ${pname(a.who)}의 주사위를 ${d.s}(으)로!`);return}
 if(a.t==='cuse'){
  const it=p.items.find(x=>x.id===a.id);if(!it)return;const d=ITEMS[it.k];if(!d.fight)return;
  if(d.fight==='radio'){if(inF||!p.alive)return;takeItem(i,it.id);F.pl.push(i);F.rolled[i]=1;F.pd[i]=pdice(p).map(s=>({s,v:roll(s)}));fx({t:'use',k:it.k});log(`${pname(i)}: 무전기로 전투에 합류!`);return}
  if(!inF)return;
  if(fl.noItem){log('슬라임 앞에서는 아이템을 쓸 수 없다!');fx({t:'err'});return}
  if(d.fight==='add'||d.fight==='mother'){if(fl.noExtra){log('비명 염소 앞에서는 주사위를 더 굴릴 수 없다!');fx({t:'err'});return}
   if(d.fight==='mother'){if(p.hp<=1)return;takeItem(i,it.id);hurt(i)}else takeItem(i,it.id);
   const v=roll(d.die);F.pd[i].push({s:d.die,v,x:1});fx({t:'throw',side:'p',dice:[{s:d.die,v}],lbl:d.n,fast:1});log(`${pname(i)}: ${d.n}! D${d.die}=${v}`);return}
  if(d.fight==='reroll'){if(fl.noExtra){log('비명 염소 앞에서는 다시 굴릴 수 없다!');fx({t:'err'});return}
   const arr=a.side==='p'?F.pd[a.who]:a.side==='m'?F.md[a.who]:F.bd;const dd=arr&&arr[a.idx];if(!dd)return;takeItem(i,it.id);dd.v=roll(dd.s);fx({t:'throw',dice:[{s:dd.s,v:dd.v}],lbl:'다시 굴리기',fast:1});log(`조작된 주사위: 다시 굴려 ${dd.v}!`);return}
  if(d.fight==='kill'){const mid=a.m;const j=F.mons.indexOf(mid);if(j<0)return;takeItem(i,it.id);fx({t:'use',k:'mushroom'});
   const m=S.mons.find(x=>x.id===mid);F.mons.splice(j,1);delete F.md[mid];S.mons=S.mons.filter(x=>x.id!==mid);fx({t:'burn'});log(`버섯 폭탄! ${MONS[m.k].n}을(를) 날려버렸다 (보상 없음)`);gainXp(i,1);
   if(hurt(i)===false){F.pl=F.pl.filter(x=>x!==i)}
   if(!F.mons.length&&!F.boss){F.res={win:true,quiet:1};log('적이 모두 사라졌다');endFightSoon();}else if(!F.pl.some(x=>S.P[x].alive)){F.res={win:false,quiet:1};endFightSoon()}
   return}
  if(d.fight==='flee'){const opts=edges(F.room).filter(e=>e.to&&!enemyIn(e.to));takeItem(i,it.id);fx({t:'use',k:'pacifier'});
   const to=opts.length?opts[rnd(opts.length)].to:'0,0';leaveFight(i,to);log(`${pname(i)}: 쪽쪽이로 전투를 피해 ${rname(to)}(으)로!`);return}
 }
}
function enemyRoll(){
 const F=S.fight;F.stage='mwait';commit();
 setTimeout(()=>{if(S.fight!==F||F.res)return;const vals=[],dice=[];
  Object.values(F.md).concat(F.bd?[F.bd]:[]).forEach(arr=>arr.forEach(d=>{d.v=roll(d.s);vals.push(d.v);dice.push({s:d.s,v:d.v})}));
  F.stage='mroll';fx({t:'throw',side:'m',dice,lbl:'적'});log(`🎲 적 주사위: ${vals.join(', ')}`);commit();
  setTimeout(()=>{if(S.fight!==F||F.res)return;F.stage='items';commit()},3900)},4000);
}
function leaveFight(i,to){const F=S.fight;S.P[i].room=to;F.pl=F.pl.filter(x=>x!==i);delete F.pd[i];delete F.ready[i];fx({t:'step'});
 if(!F.pl.length){F.res={win:null,quiet:1};endFightSoon()}else if(F.stage==='proll'&&F.pl.every(j=>F.rolled[j]))enemyRoll();else if(F.stage==='items'&&F.pl.every(j=>F.ready[j]))resolveFight()}
function endFightSoon(){commit();setTimeout(()=>{if(S&&S.fight&&S.fight.res){S.fight=null;nextFight()}},1600)}
// 대결 연출 시간 (화면 연출과 같은 계산)
function duelMs(F,kind){const nP=F.pl.length,nE=F.mons.length+(F.boss?1:0);return 1600+nP*700+(kind==='lose'?nE*650+900:kind==='tie'?1000:1200)+2200}
function resolveFight(){
 const F=S.fight;const T=fightTotals(F);
 if(T.pt===T.mt&&!S.nr){log(`동점 (우리 공격 ${T.pt} = 적 HP ${T.mt})! 주사위를 모두 다시 굴린다`);
  F.res={tie:true,pt:T.pt,mt:T.mt,pp:T.pp.map(x=>x.t),mp:T.parts.map(x=>x.t)};F.stage='res';S.busy=true;commit();
  setTimeout(()=>{if(S.fight!==F)return;S.busy=false;F.res=null;
  Object.values(F.pd).concat(Object.values(F.md)).concat(F.bd?[F.bd]:[]).forEach(arr=>arr.forEach(d=>{d.v=null}));F.pl.forEach(j=>{F.pd[j]=F.pd[j].filter(d=>!d.x)});F.ready={};F.rolled={};F.rr++;F.stage='proll';commit()},duelMs(F,'tie'));return}
 const win=T.pt>T.mt||(S.nr&&T.pt===T.mt); // 새 규칙: 동점이면 우리 승리
 F.res={win,pt:T.pt,mt:T.mt,pp:T.pp.map(x=>x.t),mp:T.parts.map(x=>x.t)};F.stage='res';
 const r=S.rooms[F.room];
 if(win){
  let loot=0;
  F.mons.forEach(id=>{const m=S.mons.find(x=>x.id===id);const M=MONS[m.k];const adv=r.terr&&M.ty.includes(r.terr);let l=adv?M.loot[1]:M.loot[0];if(m.k==='mimic'&&S.meter>=5)l=3;loot+=l});
  F.kill=F.mons.slice();F.pl.forEach(i=>gainXp(i,F.mons.length));
  if(F.boss){S.boss.hp--;loot+=F.pl.length;if(S.boss.hp<=0){S.boss.dead=true;log(`🐋 ${BOSS.n}을(를) 쓰러뜨렸다!`)}}
  for(let n=0;n<loot;n++){const it=drawItem();if(it)r.items.push(it)}
  fx({t:'fwin'});if(loot)fx({t:'loot'});log(`승리! (우리 공격 ${T.pt} vs 적 HP ${T.mt}) 적을 물리치고 아이템 ${loot}개가 방에 떨어졌다`);
 }else{
  fx({t:'flose'});log(`패배… (우리 공격 ${T.pt} vs 적 HP ${T.mt}) 모두 목숨 ♥ 1개를 잃고 시작 방으로`);
  F.pl.forEach(i=>{if(hurt(i))sendStart(i)});
 }
 F.pl.forEach(i=>{const p=S.P[i];if(p.alive&&p.an==='doggy'){const it=drawItem();if(it){giveItem(i,it);log(`강아지: ${iname(it)}을(를) 챙겼다`)}}});
 S.busy=true;commit();
 setTimeout(()=>{S.busy=false;if(F.kill)S.mons=S.mons.filter(m=>!F.kill.includes(m.id));S.fight=null;if(checkOver()){commit();return}nextFight()},duelMs(F,win?'win':'lose'));
}

// ---------- 몬스터 · 보스 · 소환 ----------
async function goPhase(ph){
 repairRooms();
 if(checkOver()){commit();return}
 S.busy=true;
 if(ph==='mmove'){S.ph='mmove';fx({t:'phase',ph});log('— 몬스터 이동 단계 —');commit();await sleep(900);await monsterMove();S.busy=false;startFights('bmove');return}
 if(ph==='bmove'){S.ph='bmove';if(S.boss.placed&&!S.boss.dead&&S.meter>=8){fx({t:'phase',ph});log('— 보스 이동 단계 —');commit();await sleep(900);bossMove();commit();await sleep(1200)}S.busy=false;startFights('spawn');return}
 if(ph==='spawn'){S.ph='spawn';fx({t:'phase',ph});log('— 몬스터 소환 단계 —');commit();await sleep(800);await spawnPhase();S.busy=false;startFights('round');return}
 if(ph==='round'){S.round++;S.P.forEach(p=>p.used={});doRevive();S.ph='move';S.busy=false;fx({t:'phase',ph:'move'});log(`===== ${S.round}라운드 =====`);S.cur=firstAlive();beginTurn();commit();return}
}
async function monsterMove(){
 if(S.nr)return monsterMoveNR();
 S.mons.forEach(m=>{if(!playersIn(m.room).length)m.charged=0});
 const movers=S.mons.filter(m=>m.room&&!m.frozen&&!playersIn(m.room).length);
 const roam=movers.filter(m=>!MONS[m.k].ch);
 const ch=movers.filter(m=>MONS[m.k].ch);
 const held=S.mons.filter(m=>m.room&&playersIn(m.room).length).length,frz=S.mons.filter(m=>m.room&&m.frozen&&!playersIn(m.room).length).length;
 // 이번 몬스터 차례 요약 안내
 fx({t:'mplan',roam:roam.map(m=>m.k),chase:ch.map(m=>m.k),held,frz,np:S.P.length});if(roam.length||ch.length)fx({t:'mmsg'});commit();if(roam.length||ch.length)await sleep(1500);
 const gap=n=>n>4?750:1150;
 if(roam.length){const v=roll(4);log(`떠돌이 몬스터 이동 방향: ${v}번 출구`);commit();await sleep(300);
  for(const m of roam){
   const from=m.room;const r=S.rooms[m.room];const dir=Object.keys(r.ex).find(k=>r.ex[k].includes(v));
   let why='';const e=dir&&edges(m.room).find(e=>e.d===dir&&e.to&&monOk(e.to));
   if(!dir)why=`이 방엔 ${v}번 출구가 없어요`;
   else if(!e){const e2=edges(m.room).find(x=>x.d===dir);why=!e2||e2.free?`${v}번 출구 너머가 아직 탐험 전이에요`:`${v}번 출구 너머는 몬스터가 못 가는 방이에요`}
   if(e){m.room=e.to;
    if(m.k==='minotaur'){let guard=0;while(!playersIn(m.room).length&&guard++<20){const n=edges(m.room).find(x=>x.d===dir&&x.to&&monOk(x.to));if(!n)break;m.room=n.to}
     if(playersIn(m.room).length){m.charged=1;log('미노타우로스가 돌진해 들이받았다! (3D6)')}}
    log(`${MONS[m.k].n}: ${v}번 출구 → ${rname(m.room)}`);fx({t:'mstep'})}
   else log(`${MONS[m.k].n}: 제자리 (${why})`);
   fx({t:'mmv',id:m.id,k:m.k,mode:'roam',v,from,to:m.room!==from?m.room:null,why,hit:playersIn(m.room).length>0,charge:!!m.charged});
   commit();await sleep(gap(roam.length));
  }}
 for(const m of ch){
  const v=roll(4);const t=S.P.findIndex(p=>p.ord===v);
  
  const from=m.room;let why='',tn=t>=0?pname(t):null;
  if(t<0)why=`${v}번 동물이 없어요`;else if(!S.P[t].alive)why=`${v}번 동물은 쓰러졌어요`;else if(S.P[t].an==='axolotl')why='아홀로틀은 쫓지 않아요';
  if(why){log(`${MONS[m.k].n}(쫓을 번호 ${v}): 쫓을 대상이 없어 가만히 있다 (${why})`)}
  else{const goal=S.P[t].room;const step=pathStep(m.room,goal);
   if(step){m.room=step;fx({t:'mstep'});log(`${MONS[m.k].n}(쫓을 번호 ${v}): ${tn}을(를) 쫓아 ${rname(step)}(으)로`)}
   else{why=!monOk(goal)&&edges(goal).some(e=>e.to===m.room)?`${tn}이(가) 시작 방에 숨어 있어 문 앞에서 기다려요`:`${tn}에게 가는 길이 막혀 있어요 (몬스터는 시작 방을 못 지나가요)`;log(`${MONS[m.k].n}(쫓을 번호 ${v}): ${why}`)}}
  fx({t:'mmv',id:m.id,k:m.k,mode:'chase',v,tn,from,to:m.room!==from?m.room:null,why,hit:playersIn(m.room).length>0});
  commit();await sleep(gap(ch.length));
 }
 S.mons.forEach(m=>m.frozen=0);
}
function monRoom(id){return !S.nr||monsIn(id).length<NR_CAP}
function monDist(from){const D={[from]:0},q=[from];while(q.length){const c=q.shift();for(const x of edges(c)){if(!x.to||D[x.to]!=null||!monOk(x.to)||!monRoom(x.to))continue;D[x.to]=D[c]+1;q.push(x.to)}}return D}
function distTo(goal){if(monOk(goal))return monDist(goal);const D={},q=[];edges(goal).forEach(x=>{if(x.to&&monOk(x.to)){D[x.to]=1;q.push(x.to)}});while(q.length){const c=q.shift();for(const x of edges(c)){if(!x.to||D[x.to]!=null||!monOk(x.to))continue;D[x.to]=D[c]+1;q.push(x.to)}}return D}
function nearestTarget(m){const D=monDist(m.room);let best=-1,bd=1e9;
 S.P.forEach((p,i)=>{if(!p.alive||p.an==='axolotl')return;let d=D[p.room];if(d==null&&!monOk(p.room)){const adj=edges(p.room).map(x=>x.to&&D[x.to]).filter(v=>v!=null);if(adj.length)d=Math.min(...adj)+1}
  if(d==null)d=500;d+=Math.random()*.1;if(d<bd){bd=d;best=i}});return best}
async function chaseStep(m,label){
 // 쫓을 번호(D4) → 없거나 못 쫓는 번호면 가장 가까운 동물
 const v=roll(4);let t=S.P.findIndex(p=>p.ord===v&&p.alive&&p.an!=='axolotl');let how=`쫓을 번호 ${v}`;
 if(t<0){t=nearestTarget(m);how=`번호 ${v}번이 없어 가장 가까운 동물`}
 const from=m.room;let why='';const tn=t>=0?pname(t):null;
 if(t<0)why='쫓을 동물이 없어요';
 else{const goal=S.P[t].room;const step=pathStep(m.room,goal);
  if(step){m.room=step;
   if(m.k==='minotaur'){const dir=edges(from).find(x=>x.to===step).d;let g=0;
    while(!playersIn(m.room).length&&g++<20){const n=edges(m.room).find(x=>x.d===dir&&x.to&&monOk(x.to)&&monRoom(x.to));if(!n)break;
     // 목표에 더 가까워지는 곧은 길일 때만 돌진
     const Dg=distTo(goal);if(!(Dg[n.to]!=null&&Dg[m.room]!=null&&Dg[n.to]<Dg[m.room]))break;m.room=n.to}
    if(playersIn(m.room).length){m.charged=1;log('미노타우로스가 돌진해 들이받았다! (3D6)')}}
   fx({t:'mstep'});log(`${MONS[m.k].n}${label||''}: ${how} → ${tn} 쫓아 ${rname(m.room)}(으)로`)}
  else{why=!monOk(goal)&&edges(goal).some(x=>x.to===m.room)?`${tn}이(가) 시작 방에 숨어 있어 문 앞에서 기다려요`:`${tn}에게 가는 길이 막혀 있어요 (시작 방·몬스터 3마리 찬 방은 못 지나가요)`;log(`${MONS[m.k].n}: ${why}`)}}
 if(!tn)log(`${MONS[m.k].n}: ${why}`);
 fx({t:'mmv',id:m.id,k:m.k,mode:'chase',v,tn,from,to:m.room!==from?m.room:null,why,hit:playersIn(m.room).length>0,charge:!!m.charged});
}
async function monsterMoveNR(){
 S.mons.forEach(m=>{if(!playersIn(m.room).length)m.charged=0});
 const movers=S.mons.filter(m=>m.room&&!m.frozen&&!playersIn(m.room).length);
 const held=S.mons.filter(m=>m.room&&playersIn(m.room).length).length,frz=S.mons.filter(m=>m.room&&m.frozen&&!playersIn(m.room).length).length;
 fx({t:'mplan',roam:[],chase:movers.map(m=>m.k),held,frz,np:S.P.length,nr:1});if(movers.length)fx({t:'mmsg'});commit();if(movers.length)await sleep(1500);
 for(const m of movers){if(playersIn(m.room).length)continue;await chaseStep(m);commit();await sleep(movers.length>4?750:1150)}
 S.mons.forEach(m=>m.frozen=0);
}
function pathStep(from,goal){
 // 목표 방까지 1칸. 목표가 시작 방처럼 몬스터가 못 들어가는 곳이면, 그 바로 옆 방까지 다가간다.
 if(from===goal)return null;
 const ok=monOk(goal)&&monRoom(goal);const targets=new Set(ok?[goal]:edges(goal).filter(e=>e.to&&monOk(e.to)&&monRoom(e.to)).map(e=>e.to));
 if(targets.has(from))return null;
 const prev={[from]:null},q=[from];let hit=null;
 while(q.length&&!hit){const c=q.shift();for(const e of edges(c)){if(!e.to||prev[e.to]!==undefined||!monOk(e.to)||!monRoom(e.to))continue;prev[e.to]=c;if(targets.has(e.to)){hit=e.to;break}q.push(e.to)}}
 if(!hit)return null;let c=hit;while(prev[c]!==from)c=prev[c];return c;
}
function bossMove(){
 const cand=Object.values(S.rooms).filter(r=>!r.dead&&r.kind!=='start'&&r.kind!=='boss');if(!cand.length)return;
 const safe=cand.filter(r=>{const ids=S.cells[r.x+','+r.y].rooms;ids.forEach(id=>S.rooms[id].dead=true);const D=dist('0,0');const ok=D[S.boss.room]!=null&&S.P.every(p=>!p.alive||ids.includes(p.room)||D[p.room]!=null);ids.forEach(id=>S.rooms[id].dead=false);return ok});
 if(!safe.length){log('🐋 우주 고래가 부술 방을 찾지 못했다');return}
 const empty=safe.filter(r=>!playersIn(r.id).length);const pool=empty.length?empty:safe;const r0=pool[rnd(pool.length)];
 const ids=S.cells[r0.x+','+r0.y].rooms;S.boss.destroyed++;fx({t:'collapse',cell:r0.x+','+r0.y,boss:1});
 log(`🐋 우주 고래가 ${ROOMK[r0.kind].n}을(를) 부숴버렸다! (공격력 +1, 총 ${S.boss.destroyed})`);
 ids.forEach(id=>{const r=S.rooms[id];r.dead=true;r.items=[];S.mons=S.mons.filter(m=>m.room!==id);playersIn(id).forEach(i=>{if(hurt(i))sendStart(i)})});
}
async function spawnPhaseNR(){
 const sp=Object.values(S.rooms).filter(r=>r.kind==='spawn'&&!r.dead);
 if(!sp.length){log('소환 방이 없다');return}
 const need=S.P.length>=2?2:3;
 for(const r of sp){
  if(playersIn(r.id).length){log(`${rname(r.id)}: 동물이 지키고 있어 소환 게이지가 멈췄다`);continue}
  r.gauge=(r.gauge||0)+1;
  if(r.gauge<need){fx({t:'gauge',room:r.id,g:r.gauge,need});log(`${rname(r.id)}: 소환 게이지 ${r.gauge}/${need}`);commit();await sleep(900);continue}
  r.gauge=0;
  if(monsIn(r.id).length>=NR_CAP){fx({t:'gauge',room:r.id,g:need,need,full:1});log(`${rname(r.id)}: 몬스터가 ${NR_CAP}마리 꽉 차서 더 나오지 않는다`);commit();await sleep(900)}
  else{const m=drawMon();if(m){m.room=r.id;fx({t:'mon',id:m.id,room:r.id,spawn:1});log(`소환 게이지가 다 찼다! ${MONS[m.k].n}이(가) ${rname(r.id)}에 소환됐다`);commit();await sleep(2600)}else{log('몬스터 더미가 비어 더 나오지 않는다');commit();await sleep(500)}}
 }
 // 소환 방에 3마리 이상이면 1마리가 밖으로 출동
 for(const r of sp){const ms=monsIn(r.id);if(ms.length>=NR_CAP&&!playersIn(r.id).length){const m=ms[ms.length-1];fx({t:'mout',room:r.id,k:m.k});log(`${rname(r.id)}이(가) 북적여서 ${MONS[m.k].n}이(가) 밖으로 나왔다!`);commit();await sleep(900);await chaseStep(m,' (출동)');commit();await sleep(1150)}}
}
async function spawnPhase(){
 if(S.nr)return spawnPhaseNR();
 const sp=Object.values(S.rooms).filter(r=>r.kind==='spawn'&&!r.dead);
 if(!sp.length){log('소환 방이 없다');return}
 for(const r of sp){
  if(playersIn(r.id).length){log('소환 방에 동물이 있어 아무 일도 없다');continue}
  const h=Math.random()<0.5;fx({t:'coin',h,room:r.id});commit();await sleep(3500);
  if(h){const m=drawMon();if(m){m.room=r.id;fx({t:'mon',id:m.id,room:r.id,spawn:1});log(`동전 앞면! ${MONS[m.k].n}이(가) ${rname(r.id)}에 소환됐다`);commit();await sleep(3400)}else{log('앞면! 하지만 몬스터 더미가 비었다');commit();await sleep(600)}}
  else{log('동전 뒷면. 아무 일도 없다');commit();await sleep(700)}
 }
}
