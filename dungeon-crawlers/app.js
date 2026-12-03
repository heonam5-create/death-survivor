// ===== 화면 · 네트워크 =====
'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let MODE='solo',ME='host',PREFIX='hldc-kr-';
const CS=120;

// ---------- 소리 ----------
// ===== 사운드 매니저: 우선순위 · 반복 방지 · 배경음 덕킹 · 모바일 압축 =====
// [볼륨, 우선순위(0~3), 최소 간격ms, 변형 목록]
const SFX={click:[.32,1,60],toggle:[.4,1,80],
 step:[.55,1,90,['step1','step2']],mstep:[.6,1,110,['mstep1','mstep2']],place:[.55,1,80],discover:[.7,2,300],turn:[.45,1,300],phase:[.5,1,500],
 draw:[.7,1,90],rare:[.85,2,300],legend:[1,3,500],give:[.6,1,120],drop:[.55,1,90],use:[.7,1,90],shuffle:[.6,1,500],deal:[.6,1,200],tick:[.28,0,45],
 dshake:[.8,2,300],dthrow:[.8,2,200],droll:[.9,2,300],drollq:[.85,2,200],dstop:[.6,1,80],
 warp:[.75,2,200],freeze:[.75,2,200],page:[.6,1,150],evade:[.85,2,150],phasewall:[.7,2,200],boom:[1,3,200],
 treasure:[1,3,600],trap:[.95,2,300],monster:[.95,2,400],boss:[1,3,800],alert:[.9,3,600],collapse:[1,3,500],coin:[.75,2,500],
 fight:[.9,2,400],swing:[.8,1,60],hit:[1,2,40],hitfist:[1,2,40],hitblade:[1,2,40],hitblunt:[1,2,40],hitbig:[1,3,40],crit:[1,3,80],block:[.95,2,150],hurt:[1,2,80],
 kill:[1,2,100],diesm:[.9,2,100],diebig:[1,3,100],shatter:[1,3,200],combo:[.8,2,500],ko:[1,3,300],
 fwin:[.85,3,500],flose:[.85,3,500],reward:[.85,2,400],victory:[1,3,1000],defeat:[1,3,1000]};
let VOL=+(localStorage.hl_vol??0.8),BGV=+(localStorage.hl_bgv??0.35),BGT=+(localStorage.hl_bgt??1),bgm=null;
const BGM_NAMES=['','던전 1','던전 2','던전 3','던전 4','던전 5'];
let AC=null,MASTER=null;const BUF={},LAST={},LASTV={},LOADING={};let duckUntil=0;
// 항목별 효과음 선택 (1 = 기본, 2~ = snd/alt/항목_번호.mp3)
let SNDSEL={};try{SNDSEL=JSON.parse(localStorage.hl_sndsel||'{}');if(localStorage.hl_sndv!=='2'){delete SNDSEL.droll;delete SNDSEL.dstop;localStorage.hl_sndsel=JSON.stringify(SNDSEL);localStorage.hl_sndv='2'}}catch(e){}
const SNDDEF={phase:2};let SNDMENU=null;fetch('snd/alt/menu.json').then(r=>r.json()).then(j=>SNDMENU=j).catch(()=>{});
const CAT_OF={hitfist:'hit',hitblade:'hit',hitblunt:'hit',hit:'hit',hitbig:'hit',diesm:'kill',kill:'kill',diebig:'kill',drollq:'droll'};
function selOf(cat){return SNDSEL[cat]??SNDDEF[cat]??1}
function getBuf(file){if(BUF[file]||!AC)return BUF[file];if(!LOADING[file]){LOADING[file]=1;fetch('snd/'+file+'.mp3'+(/^d(roll|rollq|shake|stop|throw)$/.test(file)?'?v=2':'')).then(r=>r.arrayBuffer()).then(b=>new Promise((res,rej)=>AC.decodeAudioData(b,res,rej))).then(buf=>BUF[file]=buf).catch(()=>{})}return null}
function sndFiles(){const f=new Set();for(const [k,v] of Object.entries(SFX))(v[3]||[k]).forEach(x=>f.add(x));return [...f]}
function acInit(){if(AC)return;try{AC=new (window.AudioContext||window.webkitAudioContext)();const comp=AC.createDynamicsCompressor();comp.threshold.value=-14;comp.knee.value=8;comp.ratio.value=4;comp.attack.value=.003;comp.release.value=.15;MASTER=AC.createGain();MASTER.connect(comp);comp.connect(AC.destination);
 sndFiles().forEach(n=>getBuf(n));Object.keys(SFX).forEach(k=>{const c=CAT_OF[k]||k,v=selOf(c);if(v>1)getBuf('alt/'+c+'_'+v)})}catch(e){AC=null}}
['pointerdown','touchstart','keydown'].forEach(ev=>document.addEventListener(ev,()=>{acInit();if(AC&&AC.state==='suspended')AC.resume();if(bgm&&bgm.paused&&BGV>0&&BGT>0)bgm.play().catch(()=>{})},{passive:true}));
document.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!b.closest('#fightM .fact')&&!b.classList.contains('mk'))sfx('click')},true);
function sfx(n,v=1){
 if(!VOL)return;const d=SFX[n]||[.8,1,60];const now=performance.now();
 if(LAST[n]&&now-LAST[n]<d[2])return;LAST[n]=now;
 let file=n;const cat=CAT_OF[n]||n,ch=selOf(cat);
 if(ch>1)file='alt/'+cat+'_'+ch;else if(d[3]){const opts=d[3].filter(x=>x!==LASTV[n]);file=opts[Math.floor(Math.random()*opts.length)];LASTV[n]=file}
 if(d[1]===0&&now<duckUntil)return;
 let vol=d[0]*v*VOL;if(d[1]<=1&&now<duckUntil)vol*=.45;
 const buf=getBuf(file);
 if(d[1]>=3){const dur=buf?buf.duration*1000:900;duckUntil=now+dur*.8;duckBgm(dur)}
 if(AC&&buf){try{const src=AC.createBufferSource();src.buffer=buf;if(d[1]<=1)src.playbackRate.value=.94+Math.random()*.12;const g=AC.createGain();g.gain.value=Math.min(1.4,vol);src.connect(g);g.connect(MASTER);src.start()}catch(e){}return}
 try{const a=new Audio('snd/'+file+'.mp3');a.volume=Math.min(1,vol);a.play().catch(()=>{})}catch(e){}
}
let duckT=null;function duckBgm(ms){if(!bgm||bgm.paused)return;bgm.volume=BGV*.35;clearTimeout(duckT);duckT=setTimeout(()=>{if(bgm)bgm.volume=BGV},ms)}
function startBgm(){const src='snd/bgm'+BGT+'.mp3';if(!bgm||!bgm.src.endsWith(src)){if(bgm)bgm.pause();bgm=new Audio(src);bgm.loop=true}bgm.volume=BGV;if(BGV>0&&BGT>0)bgm.play().catch(()=>{});else bgm.pause()}

// ---------- 카드 그림 (PDF에서 잘라내기) ----------
const ART={},ARTBLOB={};let artReady=false;
function setArt(id,blob){ARTBLOB[id]=blob;if(ART[id])URL.revokeObjectURL(ART[id]);ART[id]=URL.createObjectURL(blob)}
const A=id=>ART[id]?`url(${ART[id]})`:'none';
const DBN='hldc_art_v2';
function idb(){return new Promise((res,rej)=>{try{const r=indexedDB.open(DBN,1);r.onupgradeneeded=()=>r.result.createObjectStore('a');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}catch(e){rej(e)}})}
async function idbAll(){const db=await idb();return new Promise(res=>{const out={};const st=db.transaction('a').objectStore('a');const rq=st.openCursor();rq.onsuccess=()=>{const c=rq.result;if(c){out[c.key]=c.value;c.continue()}else res(out)};rq.onerror=()=>res(out)})}
async function idbPut(map){const db=await idb();return new Promise(res=>{const tx=db.transaction('a','readwrite');const st=tx.objectStore('a');for(const[k,v]of Object.entries(map))st.put(v,k);tx.oncomplete=()=>res();tx.onerror=()=>res()})}
async function idbClear(){try{const db=await idb();db.transaction('a','readwrite').objectStore('a').clear()}catch(e){}}
async function loadCachedArt(){try{const all=await idbAll();const need=Object.keys(MANIFEST.art);let n=0;for(const id of need)if(all[id]){setArt(id,all[id]);n++}if(n>=need.length){artReady=true;return true}}catch(e){}return false}
function loadScript(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=rej;document.head.appendChild(s)})}
async function importPdf(file,onp){
 if(!window.pdfjsLib)await loadScript('lib/pdf.min.js');
 pdfjsLib.GlobalWorkerOptions.workerSrc='lib/pdf.worker.min.js';
 const data=new Uint8Array(await file.arrayBuffer());
 const doc=await pdfjsLib.getDocument({data}).promise;
 if(doc.numPages<69)throw new Error('페이지 수가 달라요. HLDC_Print_and_Play PDF가 맞는지 확인해 주세요.');
 const byPage={};for(const[id,v]of Object.entries(MANIFEST.art))(byPage[v[0]]=byPage[v[0]]||[]).push(id);
 const pages=Object.keys(byPage).map(Number);const store={};let done=0;const tot=Object.keys(MANIFEST.art).length;
 for(const pn of pages){
  const ids=byPage[pn];const sc=Math.max(...ids.map(id=>MANIFEST.art[id][5]/MANIFEST.art[id][3]))*1.15;
  const page=await doc.getPage(pn);const vp=page.getViewport({scale:sc});
  const cv=document.createElement('canvas');cv.width=Math.ceil(vp.width);cv.height=Math.ceil(vp.height);
  const nt=ids.some(id=>MANIFEST.art[id][6]);const CP=CanvasRenderingContext2D.prototype,oF=CP.fillText,oS=CP.strokeText;
  if(nt){CP.fillText=function(){};CP.strokeText=function(){}}
  try{await page.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise}finally{CP.fillText=oF;CP.strokeText=oS}
  for(const id of ids){const [,x,y,w,h,ow]=MANIFEST.art[id];const oh=Math.round(ow*h/w);
   const c2=document.createElement('canvas');c2.width=ow;c2.height=oh;const g=c2.getContext('2d');g.imageSmoothingQuality='high';
   g.drawImage(cv,x*sc,y*sc,w*sc,h*sc,0,0,ow,oh);
   const b=await new Promise(r=>c2.toBlob(r,'image/jpeg',.88));store[id]=b;setArt(id,b);done++;onp&&onp(done/tot)}
  page.cleanup();cv.width=cv.height=0;await sleep(0);
 }
 await idbPut(store);artReady=true;doc.destroy();
}
function renderArtBox(){
 const box=$('#artBox');
 if(artReady){box.innerHTML=`<b style="color:var(--grn)">✔ 카드 자료 준비 완료</b><div class="small">이 폰에 저장돼 있어요. 방을 만들면 친구에게 자동으로 전달돼요.</div><button id="artRe" style="min-height:32px;font-size:12px;margin-top:6px">PDF 다시 불러오기</button>`;$('#artRe').onclick=()=>$('#pdfIn').click();
  $('#tcover').style.backgroundImage=A('cover');$('#tcover').classList.add('img');$('#bgl').style.backgroundImage=A('cover');$('#bgl').classList.add('on')}
 else box.innerHTML=`<b>처음 한 번만: 카드 자료 불러오기</b><div class="small">받은 <b>HLDC_Print_and_Play.pdf</b> 파일을 선택하면 카드·타일 그림을 잘라 이 폰에 저장해요. (친구는 링크만 누르면 방장에게서 그림을 받아요)<br><b style="color:var(--gold)">※ 카드가 고화질 한글 카드로 바뀌어서, 전에 불러왔더라도 한 번 더 불러와 주세요.</b></div><button class="bY" id="artGo" style="margin-top:6px;width:100%">PDF 선택</button><div class="prog" id="artProg" style="display:none"><i></i></div>`,$('#artGo').onclick=()=>$('#pdfIn').click();
}
$('#pdfIn').onchange=async e=>{const f=e.target.files[0];if(!f)return;const box=$('#artBox');box.innerHTML=`<b>카드 그림을 자르는 중…</b><div class="prog"><i id="apI"></i></div><div class="small">1분 정도 걸릴 수 있어요. 화면을 끄지 마세요.</div>`;
 try{await idbClear();await importPdf(f,p=>{$('#apI').style.width=Math.round(p*100)+'%'});sfx('shuffle');toast('카드 자료 준비 완료!')}catch(err){toast('불러오기 실패: '+(err.message||err),4000)}
 renderArtBox();e.target.value=''};

// ---------- 공통 UI ----------
function show(id){$$('.scr').forEach(s=>s.classList.toggle('on',s.id===id))}
function toast(t,ms=2600){const d=document.createElement('div');d.className='toast';d.textContent=t;document.body.appendChild(d);setTimeout(()=>d.remove(),ms)}
function modal(html){$('#mbox').innerHTML=html;$('#modal').classList.add('on')}
function closeModal(){$('#modal').classList.remove('on')}
$('#modal').onclick=e=>{if(e.target.id==='modal')closeModal()};
function cardImg(k){return 'c_'+k}
function itemHtml(it,w=58){return kc(cardImg(it.k),w,{attr:`data-it="${it.id}"`})}
function bigW(){return Math.min(270,Math.round(window.innerWidth*.64))}
function tokenStyle(kind,k){
 if(kind==='p')return `background-image:${A('a_'+k)};background-size:230%;background-position:50% 20%`;
 if(kind==='boss')return `background-image:${A('whale')};background-size:210%;background-position:45% 40%`;
 return `background-image:${A('c_'+k)};background-size:250%;background-position:50% 21%`;
}
function cardInfo(kind,k,actions=''){
 let img,name,txt;
 if(kind==='item'){img=cardImg(k);name=ITEMS[k].n;const d=ITEMS[k];txt=`<b>${d.c==='w'?'무기':d.c==='c'?'부적':'1회용 아이템'}</b> — ${esc(d.tx)}`}
 else if(kind==='mon'){const M=MONS[k];img='c_'+k;name=M.n;txt=`<b>${M.tier==='L'?'하급':M.tier==='M'?'중급':'상급'} 몬스터</b> · 공격력 ${M.atk} · 주사위 ${M.dice.map(d=>'D'+d).join('+')}<br>유리한 지형: ${M.ty.map(t=>TERR_KO[t]).join('/')||'없음'}${M.tb?` (+${M.tb})`:''}<br>보상: 아이템 ${M.loot[0]}${M.loot[1]!==M.loot[0]?` (유리한 지형이면 ${M.loot[1]})`:''}${M.tx?'<br>'+esc(M.tx):''}`}
 else if(kind==='ani'){const a=ANIMALS[k];img='a_'+k;name=a.n;txt=`<b>${a.type}</b> · 목숨 ${a.hp} · 공격력 ${a.atk} · 이동 ${a.mv}<br><b>${esc(a.ab)}</b>: ${esc(a.tx)}`}
 else if(kind==='boss'){img='whale';name=BOSS.n;txt=`<b>보스</b> · 목숨 ${BOSS.hp} · 공격력 ${BOSS.atk} · 이동 0 · 주사위 D6<br>${esc(BOSS.tx)}${S&&S.diff?'<br><i>(순한맛: 인원 1명마다 +5)</i>':''}`}
 else if(kind==='room'){const r=S.rooms[k];img=S.cells[r.x+','+r.y].tile;name=ROOMK[r.kind].n;txt=(r.terr?`지형: <b>${TERR_KO[r.terr]}</b><br>`:'')+(ROOMK[r.kind].tx||'')+(r.kind==='collapse'?`<br>지나간 횟수: ${r.cross}/3`:'')+(r.dead?'<br><b style="color:var(--red)">부서져서 지나갈 수 없다</b>':'')}
 modal(`${img.startsWith('t_')?(ART[img]?`<img class="bigcard" src="${ART[img]}">`:''):`<div class="bigk">${kc(img,bigW())}</div>`}<h2>${esc(name)}</h2><p>${txt}</p>${actions}<div class="mrow"><button onclick="closeModal()">닫기</button></div>`);
}

// ---------- 내 자리 ----------
function mine(i){if(!S||!S.seats[i])return false;const o=S.seats[i].own;if(MODE==='client')return o===ME;return o==='host'||!o||!conns.has(o)}
function myTurnSeat(){return S&&S.ph==='move'&&mine(S.cur)?S.cur:-1}
let focus=0;
function send(a){
 if(MODE==='client'){if(hostConn&&hostConn.open)try{hostConn.send({t:'act',a})}catch(e){}return}
 apply(a.seat,a);
}

// ---------- 보드 ----------
let view={x:0,y:0,z:1},tsel=null,lastFx=0;const tileEls={},tokEls={};
function roomCenter(id){
 const r=S.rooms[id];const c=S.cells[r.x+','+r.y];let ox=0,oy=0;
 if(r.halves>1){let v=r.h===0?[-.24,-.24]:[.24,.24];for(let k=0;k<c.rot;k++)v=[-v[1],v[0]];ox=v[0]*CS;oy=v[1]*CS}
 return [r.x*CS+CS/2+ox,r.y*CS+CS/2+oy];
}
function applyView(){const vp=$('#vp');$('#world').style.transform=`translate(${vp.clientWidth/2-view.x*view.z}px,${vp.clientHeight/2-view.y*view.z}px) scale(${view.z})`}
function centerOn(id){if(!S||!S.rooms[id])return;const [x,y]=roomCenter(id);view.x=x;view.y=y;applyView()}
(function pan(){
 const vp=$('#vp');const pts=new Map();let st=null,moved=0;
 vp.addEventListener('pointerdown',e=>{pts.set(e.pointerId,[e.clientX,e.clientY]);st={x:view.x,y:view.y,z:view.z,pts:new Map(pts),d:pd()};moved=0});
 vp.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId)||!st)return;pts.set(e.pointerId,[e.clientX,e.clientY]);
  if(pts.size===1){const [a]=[...pts.values()];const [b]=[...st.pts.values()];const dx=a[0]-b[0],dy=a[1]-b[1];if(Math.abs(dx)+Math.abs(dy)>6)moved=1;if(moved){$('#world').classList.add('drag');view.x=st.x-dx/view.z;view.y=st.y-dy/view.z;applyView()}}
  else if(pts.size===2&&st.d){moved=1;$('#world').classList.add('drag');view.z=Math.max(.35,Math.min(2.2,st.z*pd()/st.d));applyView()}});
 const up=e=>{pts.delete(e.pointerId);if(!pts.size){$('#world').classList.remove('drag')}st=pts.size?{x:view.x,y:view.y,z:view.z,pts:new Map(pts),d:pd()}:null};
 vp.addEventListener('pointerup',up);vp.addEventListener('pointercancel',up);
 vp.addEventListener('click',e=>{if(moved){e.stopPropagation();e.preventDefault();moved=0}},true);
 vp.addEventListener('wheel',e=>{e.preventDefault();view.z=Math.max(.35,Math.min(2.2,view.z*(e.deltaY<0?1.1:.9)));applyView()},{passive:false});
 function pd(){const v=[...pts.values()];return v.length===2?Math.hypot(v[0][0]-v[1][0],v[0][1]-v[1][1]):0}
})();
$('#vp').addEventListener('click',e=>{if(!S||e.target.closest('.mk,.tk,.tile,.ip,button,#mguide'))return;const [x,y]=worldXY(e);tapCell(Math.floor(x/CS)+','+Math.floor(y/CS),e)});
$('#zIn').onclick=()=>{view.z=Math.min(2.2,view.z*1.25);applyView()};
$('#zOut').onclick=()=>{view.z=Math.max(.35,view.z/1.25);applyView()};
$('#zMe').onclick=()=>{const i=S.ph==='move'?S.cur:focus;centerOn(S.P[i].room)};
window.addEventListener('resize',()=>{if(S)applyView()});

function renderBoard(){
 const W=$('#world');
 for(const key in S.cells){const c=S.cells[key];let el=tileEls[key];
  if(!el){el=document.createElement('div');el.className='tile newt';el.style.left=c.x*CS+'px';el.style.top=c.y*CS+'px';el.style.setProperty('--r',c.rot);el.style.transform=`rotate(${c.rot*90}deg)`;
   el.onclick=ev=>{ev.stopPropagation();if(tapCell(key,ev))return;if(tsel)return;cardInfo('room',c.rooms[0])};if(c.rooms.length>1)el.innerHTML='<svg class="swall" viewBox="0 0 120 120"><line x1="112" y1="8" x2="8" y2="112"/><line class="in" x1="112" y1="8" x2="8" y2="112"/></svg>';W.appendChild(el);tileEls[key]=el;setTimeout(()=>el.classList.remove('newt'),700)}
  el.style.backgroundImage=A(c.tile);el.classList.toggle('dead',c.rooms.every(id=>S.rooms[id].dead));}
 for(const key in tileEls)if(!S.cells[key]){tileEls[key].remove();delete tileEls[key]}
 // 말 배치
 const groups={};const add=(room,o)=>{(groups[room]=groups[room]||[]).push(o)};
 S.P.forEach((p,i)=>{if(p.alive)add(p.room,{key:'p'+i,kind:'p',k:p.an,i})});
 S.mons.forEach(m=>{if(m.room)add(m.room,{key:'m'+m.id,kind:'m',k:m.k,m})});
 if(S.boss.placed&&!S.boss.dead)add(S.boss.room,{key:'boss',kind:'boss'});
 const seen=new Set();
 for(const room in groups){const g=groups[room];const [cx,cy]=roomCenter(room);const n=g.length;
  g.forEach((o,j)=>{seen.add(o.key);let el=tokEls[o.key];const sz=o.kind==='boss'?52:o.kind==='m'?36:40;
   if(!el){el=document.createElement('div');el.className='tk '+o.kind;el.style.left=cx-sz/2+'px';el.style.top=cy-sz/2+'px';W.appendChild(el);tokEls[o.key]=el}
   el.setAttribute('style',tokenStyle(o.kind,o.k)+`;left:${el.style.left};top:${el.style.top}`);
   let px,py;const R=S.rooms[room];
   if(R&&R.halves>1&&n>1){const c=S.cells[R.x+','+R.y];let w=[1,-1];for(let k=0;k<c.rot;k++)w=[-w[1],w[0]];const L=Math.hypot(...w);const sp=Math.min(28,78/(n-1||1));const o=(j-(n-1)/2)*sp;px=cx+w[0]/L*o;py=cy+w[1]/L*o}
   else{const ang=n>1?(j/n)*Math.PI*2-Math.PI/2:0,rad=n>1?Math.min(34,14+n*5):0;px=cx+Math.cos(ang)*rad;py=cy+Math.sin(ang)*rad}
   requestAnimationFrame(()=>{el.style.left=(px-sz/2)+'px';el.style.top=(py-sz/2)+'px'});
   el.innerHTML=o.kind==='p'?`<span class="o">${S.P[o.i].ord}</span>`:'';
   el.classList.toggle('cur',o.kind==='p'&&S.ph==='move'&&S.cur===o.i);
   el.classList.toggle('frz',o.kind==='m'&&!!o.m.frozen);
   const pickable=tsel&&((tsel.want==='mon'&&o.kind==='m'&&tsel.cand.includes(o.m.id)));
   el.classList.toggle('pick',!!pickable);
   el.onclick=e=>{e.stopPropagation();if(pickable){tselPick({m:o.m.id});return}if(tapRoom(room))return;if(o.kind==='p')cardInfo('ani',o.k);else if(o.kind==='boss')cardInfo('boss');else cardInfo('mon',o.k)};
  })}
 for(const k in tokEls)if(!seen.has(k)){tokEls[k].remove();delete tokEls[k]}
 // 아이템 더미 · 표시
 $$('#world .ip').forEach(e=>e.remove());const MK=[];
 for(const id in S.rooms){const r=S.rooms[id];if(!r.items.length||r.dead)continue;const [cx,cy]=roomCenter(id);const d=document.createElement('div');d.className='ip';d.style.left=cx+22+'px';d.style.top=cy+14+'px';d.style.backgroundImage=A('b_item');d.innerHTML=`<b>${r.items.length}</b>`;
  d.onclick=e=>{e.stopPropagation();modal(`<h2>${esc(ROOMK[r.kind].n)}에 있는 아이템</h2><div class="choice">${r.items.map(it=>itemHtml(it,92)).join('')}</div><div class="mrow"><button onclick="closeModal()">닫기</button></div>`);$$('#mbox [data-it]').forEach(c=>c.onclick=()=>{const it=r.items.find(x=>x.id==c.dataset.it);if(it)cardInfo('item',it.k)})};W.appendChild(d)}
 if(S.nr){const need=S.P.length>=2?2:3;for(const id in S.rooms){const r=S.rooms[id];if(r.kind!=='spawn'||r.dead)continue;const [cx,cy]=roomCenter(id);const d=document.createElement('div');d.className='ip sg';d.style.left=cx-26+'px';d.style.top=cy-50+'px';d.innerHTML='🕳'+'●'.repeat(Math.min(need,r.gauge||0))+'○'.repeat(Math.max(0,need-(r.gauge||0)));d.title='소환 게이지';d.onclick=e=>{e.stopPropagation();toast(`소환 게이지 ${r.gauge||0}/${need} — 다 차면 몬스터 1마리 (최대 3마리)`)};W.appendChild(d)}}
 // 이동 표시
 const me=myTurnSeat();
 if(tsel&&tsel.want==='room'){tsel.cand.forEach(id=>mark(roomCenter(id),'sel','여기',()=>tselPick({to:id}),id))}
 else if(tsel&&tsel.want==='dir'){const p=S.P[tsel.seat];edges(p.room).filter(e=>e.free).forEach(e=>mark([e.x*CS+CS/2,e.y*CS+CS/2],'sel','여기에 놓기',()=>tselPick({d:e.d}),null,e.x+','+e.y))}
 else if(me>=0&&!S.pend&&!S.busy){const p=S.P[me];const locked=enemyIn(p.room)&&!p.phase;
  if(!locked&&(p.mv>0||p.phase))edges(p.room).forEach(e=>{
   if(e.to)mark(roomCenter(e.to),'go',p.phase?'통과':'이동',()=>{sfx('click');send({t:'go',seat:me,d:e.d,to:e.to})},e.to);
   else if(e.free&&p.mv>0&&!p.phase&&S.deck.expl.length)mark([e.x*CS+CS/2,e.y*CS+CS/2],'ex','탐험',()=>{sfx('click');send({t:'go',seat:me,d:e.d})},null,e.x+','+e.y);
  })}
 function mark([x,y],cls,txt,fn,room,cell){MK.push({x,y,cls,txt,fn,room,cell})}
 // 이동 가능한 방·칸: 표시를 눌러도, 그 방 타일이나 그 방의 말을 눌러도 이동
 TAP={rooms:{},cells:{}};MK.forEach(m=>{if(m.room)TAP.rooms[m.room]=m.fn;if(m.cell)TAP.cells[m.cell]=m.fn});
 // 표시가 그대로면 다시 만들지 않음 (누르는 도중에 버튼이 사라지는 문제 방지)
 const sig=MK.map(m=>[m.x,m.y,m.cls,m.txt].join(',')).join('|');
 if(sig!==renderBoard.sig){renderBoard.sig=sig;$$('#world .mk').forEach(e=>e.remove());
  MK.forEach(m=>{const b=document.createElement('button');b.className='mk '+m.cls;b.style.left=m.x+'px';b.style.top=m.y+'px';b.textContent=m.txt;b.dataset.k=m.room||m.cell||'';W.appendChild(b)})}
 $$('#world .mk').forEach((b,k)=>{const m=MK[k];if(m)b.onclick=e=>{e.stopPropagation();m.fn()}});
}
let TAP={rooms:{},cells:{}};
function tapRoom(id){const f=TAP.rooms[id];if(f){f();return true}return false}
function tapCell(key,ev){
 const c=S.cells[key];if(c){const hit=c.rooms.filter(id=>TAP.rooms[id]);
  if(hit.length===1){TAP.rooms[hit[0]]();return true}
  if(hit.length>1&&ev){const w=worldXY(ev);hit.sort((a,b)=>{const [ax,ay]=roomCenter(a),[bx,by]=roomCenter(b);return Math.hypot(ax-w[0],ay-w[1])-Math.hypot(bx-w[0],by-w[1])});TAP.rooms[hit[0]]();return true}
  return false}
 const f=TAP.cells[key];if(f){f();return true}return false;
}
function worldXY(ev){const vp=$('#vp');const r=vp.getBoundingClientRect();return [(ev.clientX-r.left-(vp.clientWidth/2-view.x*view.z))/view.z,(ev.clientY-r.top-(vp.clientHeight/2-view.y*view.z))/view.z]}
function tselPick(v){const t=tsel;tsel=null;if(!t)return;
 if(t.item==='omega'&&v.m!=null&&!t.m){const cand=Object.keys(S.rooms).filter(id=>monOk(id));tsel={...t,m:v.m,want:'room',cand,msg:'옮길 방을 고르세요'};render();return}
 const a={t:t.act||'use',seat:t.seat,id:t.id,...v};if(t.m)a.m=t.m;send(a);render()}

// ---------- 패널 ----------
function render(){
 if(!S)return;
 if(S.ph==='setup'&&!Object.keys(S.cells).length){return}
 show('game');
 renderTop();renderBoard();renderPanel();playFx();renderFight();setTimeout(lvCheck,300);
 const last=S.log[S.log.length-1]||'';$('#ticker').textContent=last;
 if(S.pend&&S.pend.t==='fore'&&mine(S.pend.i))foreModal();
 if(S.over&&!render.overShown){render.overShown=1;setTimeout(overModal,1800)}
}
function lvCheck(){
 if(!S||S.fight||S.over||$('#modal').classList.contains('on')||msgOpen())return;
 const i=S.P.findIndex((p,j)=>p.alive&&p.lvPend>0&&mine(j));if(i<0)return;const p=S.P[i];
 modal(`<h2>⭐ ${esc(ANIMALS[p.an].n)} 레벨 ${p.lv}!</h2><p style="text-align:center">몬스터를 3마리 처치했어요. 보상을 하나 고르세요.</p>
  <div class="mrow"><button class="bR big" id="lvA">⚔ 공격력 +1<br><small>(${patk(p)} → ${patk(p)+1})</small></button><button class="bG big" id="lvH" ${p.hp>=3?'disabled':''}>♥ 목숨 +1<br><small>${p.hp>=3?'(최대 3개)':`(${p.hp} → ${p.hp+1})`}</small></button></div>`);
 sfx('legend');$('#lvA').onclick=()=>{closeModal();send({t:'lvup',seat:i,k:'atk'})};$('#lvH').onclick=()=>{closeModal();send({t:'lvup',seat:i,k:'hp'})};
}
function renderTop(){
 const ph={move:'이동',mmove:'몬스터 이동',bmove:'보스 이동',spawn:'몬스터 소환',fight:'전투',over:'끝',setup:'준비'}[S.ph]||S.ph;
 $('#tInfo').innerHTML=`<b>${S.round}라운드</b> · ${ph} 단계${S.ph==='move'?` · ${esc(pname(S.cur))}`:''}<br><span class="small">탐험 ${S.deck.expl.length} · 아이템 ${S.deck.item.length} · 몬스터 ${S.deck.mon.length}${S.boss.placed?` · 🐋 ${S.boss.dead?'처치':'등장'}`:''}</span>`;
 const mm=$('#meterMini');mm.style.backgroundImage=A('meter');mm.innerHTML=`<b>${S.meter}</b>`;mm.onclick=meterModal;
 $('#pstrip').innerHTML=orderList().map(i=>{const p=S.P[i];return `<div class="pc ${S.ph==='move'&&S.cur===i?'cur':''} ${p.alive?'':'dead'}" data-i="${i}"><div class="tk p" style="position:relative;${tokenStyle('p',p.an)}"></div><span>${p.ord}. ${esc(ANIMALS[p.an].n)}${mine(i)?' (나)':''}<br>${p.alive?`<span class="hearts">${'♥'.repeat(Math.max(0,p.hp))}</span> ⚔${patk(p)} 🎲${pdice(p).map(d=>'D'+d).join('+')}${S.nr?` <b class="lvb">Lv${p.lv||1}</b>`:''}`:(S.nr&&p.rev?`💫 부활까지 ${Math.max(0,p.rev-S.round)}라운드`:'💀 쓰러짐')}</span></div>`}).join('');
 $$('#pstrip .pc').forEach(e=>e.onclick=()=>{focus=+e.dataset.i;centerOn(S.P[focus].room);renderPanel()});
}
function meterModal(){
 modal(`<div class="bigk">${kc('meter',bigW())}</div><h2>보스 미터: ${S.meter}단계</h2><p class="small">탐험 카드의 '!! 보스 경보 !!'가 나오면 1단계씩 올라가요.</p><div class="mrow"><button onclick="closeModal()">닫기</button></div>`);
}
function renderPanel(){
 const P=$('#panel');
 const me=myTurnSeat();
 let i=me>=0?me:(mine(focus)?focus:S.P.findIndex((p,j)=>mine(j)));if(i<0)i=focus;
 const p=S.P[i];const r=S.rooms[p.room];const a=ANIMALS[p.an];
 let h=`<div class="ph">${kc('a_'+p.an,40,{mini:1,attr:'id="pAc"'})}<div class="st"><b>${p.ord}. ${esc(a.n)}</b> ${mine(i)?'<span class="small">(내 동물)</span>':''}<br><span class="hearts">${'♥'.repeat(Math.max(0,p.hp))}</span> 목숨 ${p.hp} · 공격력 ${patk(p)} · 주사위 ${pdice(p).map(d=>'D'+d).join('+')}${S.nr?`<br>⭐ 레벨 ${p.lv||1} · 다음 레벨까지 ${3-(p.xp||0)}마리${p.lvPend?' <b style="color:var(--gold)">(보상 고르기!)</b>':''}`:''}<br>📍 ${esc(rname(p.room))}${r.terr?` (${TERR_KO[r.terr]})`:''}${(()=>{const o=otherHalf(p.room);return o&&enemyIn(o)?'<br><span style="color:#ffcf6b">🧱 대각선 벽 너머에 몬스터가 있어요 (벽에 막혀 싸우지 않아요)</span>':''})()}${S.ph==='move'&&S.cur===i?` · 남은 이동 <b style="color:var(--gold)">${p.mv}</b>${p.phase?' · 벽 통과 중':''}`:''}${p.stuck?' · 갇힘':''}</div></div>`;
 h+=`<div class="crow"><div class="cg"><div class="lbl">장비 (무기 ${p.w.length}/${wslots(p)} · 아이템 ${p.items.length}/${cap(p)})</div><div class="cards" id="pCards">${p.w.map(x=>itemHtml(x,42)).join('')}${p.ch?itemHtml(p.ch,42):''}${p.items.map(x=>itemHtml(x,42)).join('')}${itemCount(p)?'':'<span class="small">아직 장비가 없어요</span>'}</div></div>`;
 if(r.items.length)h+=`<div class="cg rg"><div class="lbl">💎 이 방 아이템 (눌러서 줍기)</div><div class="cards" id="rCards">${r.items.map(x=>itemHtml(x,42)).join('')}</div></div>`;
 h+='</div>';
 if(tsel)h+=`<div class="acts"><button class="bY" style="flex:3">${esc(tsel.msg)}</button><button id="tsX">취소</button></div>`;
 else if(me===i&&!S.busy){
  const kunai=p.w.some(w=>w.k==='kunai')&&!p.used.kunai;
  h+=`<div class="acts">${kunai?'<button id="aKunai">쿠나이 사슬</button>':''}<button class="bR" id="aEnd">차례 끝내기</button></div>`;
  let tip;const locked=enemyIn(p.room)&&!p.phase;
  if(S.pend)tip='🔮 예지력: 놓을 방 카드를 고르세요.';
  else if(locked)tip='⚔ <b>몬스터와 같은 방이에요!</b> 더 못 움직여요. 이동 단계가 끝나면 전투가 시작돼요. 동료가 이 방으로 오면 함께 싸울 수 있어요. 준비되면 <b>차례 끝내기</b>.';
  else if(p.mv>0||p.phase)tip=`👉 지도의 <b class="tg">이동</b>을 누르면 옆 방으로 가요 (이동력 1 사용). <b class="ty">탐험</b>을 누르면 새 방 카드를 뒤집고 그 자리에서 멈춰요.${r.items.length&&!enemyIn(p.room)?' 💎 이 방에 아이템이 있어요. 아래 카드를 눌러 주우세요.':''}`;
  else tip=`✅ 이동을 다 했어요.${r.items.length&&!enemyIn(p.room)?' 💎 이 방의 아이템을 주울 수 있어요.':''} 장비 카드를 눌러 아이템을 쓰거나 동료에게 줄 수 있어요. 다 했으면 <b>차례 끝내기</b>.`;
  if(S.round<=1||locked||S.pend)h+=`<div class="tipbox">${tip}</div>`;
 }else if(S.ph==='move')h+=`<div class="wait">⏳ ${esc(pname(S.cur))}의 차례를 기다리는 중…</div>`;
 else if(S.ph!=='fight'&&!S.over)h+=`<div class="wait">⏳ ${({mmove:'몬스터가 움직이는 중…',bmove:'보스가 움직이는 중…',spawn:'몬스터 소환 중…'})[S.ph]||'진행 중…'}</div>`;
 P.innerHTML=h;
 $('#pAc').onclick=()=>cardInfo('ani',p.an);
 const myT=me===i&&!S.busy&&!tsel;
 $$('#pCards [data-it]').forEach(c=>c.onclick=()=>itemMenu(i,+c.dataset.it,myT));
 $$('#rCards [data-it]').forEach(c=>c.onclick=()=>{const it=r.items.find(x=>x.id==c.dataset.it);if(!it)return;
  const can=myT&&!enemyIn(p.room);cardInfo('item',it.k,can?`<div class="mrow"><button class="bG" id="mPick">줍기</button></div>`:'');if(can)$('#mPick').onclick=()=>{closeModal();send({t:'pick',seat:i,id:it.id})}});
 if($('#tsX'))$('#tsX').onclick=()=>{tsel=null;render()};
 if($('#aEnd'))$('#aEnd').onclick=()=>{sfx('turn');send({t:'end',seat:i})};
 if($('#aKunai'))$('#aKunai').onclick=()=>{const cand=S.mons.filter(m=>!MONS[m.k].nomove&&edges(p.room).some(e=>e.to===m.room)).map(m=>m.id);if(!cand.length){toast('옆 방에 끌어올 적이 없어요');return}tsel={seat:i,act:'kunai',want:'mon',cand,msg:'끌어올 몬스터를 누르세요'};render()};
}
function itemMenu(i,id,myT){
 const p=S.P[i];const it=hasItem(i,id);if(!it)return;const d=ITEMS[it.k];let acts='';
 const allies=S.P.map((q,j)=>j).filter(j=>j!==i&&S.P[j].alive);
 if(myT){
  if(d.field)acts+=`<button class="bG" id="mUse">사용하기</button>`;
  acts+=`<button id="mDrop">이 방에 내려놓기</button>`;
  const near=allies.filter(j=>S.P[j].room===p.room&&!enemyIn(p.room));const bag=p.ch&&p.ch.k==='bag'&&!p.used.bag?allies:[];
  const tg=[...new Set(near.concat(bag))];
  tg.forEach(j=>acts+=`<button data-give="${j}">${esc(ANIMALS[S.P[j].an].n)}에게 주기${near.includes(j)?'':' (가방 전송)'}</button>`);
 }
 cardInfo('item',it.k,acts?`<div class="mrow">${acts}</div>`:(d.fight&&mine(i)?'<p class="small">전투 중에 쓸 수 있어요.</p>':''));
 if($('#mDrop'))$('#mDrop').onclick=()=>{closeModal();send({t:'drop',seat:i,id})};
 $$('[data-give]').forEach(b=>b.onclick=()=>{closeModal();send({t:'give',seat:i,id,to:+b.dataset.give})});
 if($('#mUse'))$('#mUse').onclick=()=>{closeModal();startUse(i,it)};
}
function startUse(i,it){
 const p=S.P[i];const f=ITEMS[it.k].field;const base={seat:i,id:it.id,item:it.k};
 const movable=S.mons.filter(m=>m.room&&!MONS[m.k].nomove).map(m=>m.id);
 if(f==='warp'||f==='omega'||f==='freeze'){const cand=f==='freeze'?S.mons.filter(m=>m.room).map(m=>m.id):movable;if(!cand.length){toast('대상 몬스터가 없어요');return}tsel={...base,want:'mon',cand,msg:'대상 몬스터를 누르세요'};render();return}
 if(f==='allywarp'){const al=S.P.map((q,j)=>j).filter(j=>j!==i&&S.P[j].alive);if(!al.length){toast('데려올 동료가 없어요');return}
  modal(`<h2>누구를 데려올까요?</h2><div class="mrow">${al.map(j=>`<button data-a="${j}">${esc(pname(j))}</button>`).join('')}</div>`);$$('[data-a]').forEach(b=>b.onclick=()=>{closeModal();send({t:'use',seat:i,id:it.id,to:+b.dataset.a})});return}
 if(f==='trekker'){const r=S.rooms[p.room];if(!r.terr){toast('지형 방(절벽·어둠·물·진흙)에서만 쓸 수 있어요');return}const cand=Object.values(S.rooms).filter(x=>x.terr===r.terr&&x.id!==r.id&&!x.dead).map(x=>x.id);if(!cand.length){toast('같은 지형의 다른 방이 없어요');return}tsel={...base,want:'room',cand,msg:'같은 지형의 방을 고르세요'};render();return}
 if(f==='binoculars'){if(!edges(p.room).some(e=>e.free)){toast('내 방 옆에 빈 자리가 없어요');return}if(!S.deck.expl.length){toast('탐험 카드가 없어요');return}tsel={...base,want:'dir',cand:[],msg:'새 방을 놓을 자리를 고르세요'};render();return}
 send({t:'use',seat:i,id:it.id});
}
function foreModal(){
 if(foreModal.open===S.pend.cards.length+S.pend.dir)return;foreModal.open=S.pend.cards.length+S.pend.dir;
 modal(`<h2>예지력: 놓을 방을 고르세요</h2><div class="choice">${S.pend.cards.map((c,k)=>kc(c.img,100,{attr:`data-k="${k}"`})).join('')}</div>`);
 $$('#mbox [data-k]').forEach(c=>c.onclick=()=>{closeModal();foreModal.open=0;send({t:'forepick',seat:S.pend.i,k:+c.dataset.k})});
}
function overModal(){
 const w=S.over==='win';
 modal(`${w?`<div class="bigk">${kc('whale',bigW())}</div>`:''}<h2>${w?'🎉 승리! 우주 고래를 물리쳤다!':'패배… 모두 쓰러졌어요'}</h2><p>${S.round}라운드 동안 방 ${Object.keys(S.cells).length}개를 탐험했어요.</p><div class="mrow"><button class="bG" onclick="location.href=location.pathname">처음 화면으로</button><button onclick="closeModal()">보드 보기</button></div>`);
}

// ---------- 전투 화면 (하스스톤식 카드 대결) ----------
let fsel=null;
// 주사위 그림 (첨부한 주사위 시트)
function dspPos(v,s,vr,k){if(s===6||s===4)return `${-(vr*48*k)}px ${-((v-1)*48*k)}px`;return `${-(vr*48*k)}px 0px`}
function dspStyle(v,s,vr,k){const pip=s===6||s===4;return `background-image:url(ui/${pip?'dice':'dice_blank'}.png);background-size:${192*k}px ${(pip?288:48)*k}px;background-position:${dspPos(v,s,vr,k)}`}
function hashv(k){let h=0;for(const c of String(k))h=(h*31+c.charCodeAt(0))|0;return Math.abs(h)%4}
function dieEl(d,key,side,who,idx,pick){
 const vr=hashv(key),pip=d.s===6||d.s===4,k=36/48;
 if(d.v==null)return `<span class="dz idle"><span class="dsp" style="${dspStyle(1,d.s,vr,k)}"></span><span class="dq">?</span><i>D${d.s}</i></span>`;
 return `<span class="dz done ${d.x?'x':''} ${pick?'pickable':''}" data-s="${side}" data-w="${who}" data-x="${idx}"><span class="dsp" style="${dspStyle(d.v,d.s,vr,k)}"></span>${pip?'':`<span class="dnum">${d.v}</span>`}<i>D${d.s}</i></span>`;
}
// ===== 큰 화면 주사위 던지기 =====
let THROW=null,D3FAIL=false;const THQ=[];
// ===== 3D 물리 주사위 던지기 (실패하면 2D로) =====
function showDiceThrow(e){
 if(THROW&&THROW.collecting&&e.side&&THROW.side===e.side){THROW.dice.push(...e.dice);return}
 if(THROW){THQ.push(e);return}
 if(D3FAIL||!Dice3D.canGL())return showDiceThrow2D(e);
 const quick=!!e.quick,fast=quick||!!e.fast;
 const ov=document.createElement('div');ov.id='dthrow';ov.className=(e.side==='m'?'em':e.side==='p'?'pl':'nt')+' d3'+(S&&S.ph!=='fight'?' dock':'');
 ov.innerHTML=`<div class="tray3"><div class="tcv"></div><div class="tlab">🎲 ${esc(e.lbl||'주사위')}${e.side==='p'?' 주사위':e.side==='m'?'의 주사위':''}</div><div class="tmarks"></div><div class="tsum"></div><div class="thint">${e.hint?esc(e.hint):e.side==='p'?'손에서 주사위를 던집니다!':''}</div><button class="xcl" onclick="endThrow()">✕</button></div>`;
 document.body.appendChild(ov);placeFightDice(ov,'.tray3');requestAnimationFrame(()=>ov.classList.add('on'));
 const T=THROW={side:e.side,dice:e.dice.slice(),collecting:true,ov,fast,quick};
 sfx('dshake',.7);
 setTimeout(()=>{T.collecting=false;sfx(quick||fast?'drollq':'droll');
  const box=ov.querySelector('.tcv');
  Dice3D.throwDice(box,T.dice,{side:e.side==='m'?'m':e.side==='p'?'p':'n',dur:quick?1100:fast?1400:2000})
  .then(r=>{T.res=r;sfx('dstop');r.marks.forEach(m=>{if(m.top!==m.v)console.error('DICE MISMATCH',m.v,m.top)});window.__lastMarks=r.marks;const mk=ov.querySelector('.tmarks');
   mk.innerHTML=r.marks.map((m,i)=>`<div class="tbadge" style="left:${m.x}px;top:${m.y}px;animation-delay:${i*70}ms">${m.v}</div>`).join('');
   const sum=T.dice.reduce((a,b)=>a+b.v,0);const ts=ov.querySelector('.tsum');ts.innerHTML=T.dice.length>1?`합계 <b>${sum}</b>`:`<b>${sum}</b>`;ts.classList.add('on');if(!e.hint)ov.querySelector('.thint').textContent='';
   T.timer=setTimeout(endThrow,(quick?600:fast?850:1300)+(ov.classList.contains('dock')?2000:0))})
  .catch(()=>{D3FAIL=true;ov.remove();THROW=null;showDiceThrow2D(e)});
 },e.side==='p'?320:200);
}
function placeFightDice(ov,sel){
 if(!S||S.ph!=='fight')return;const sc=document.querySelector('#fightM.on .fscore');if(!sc)return;
 const r=sc.getBoundingClientRect();const w=Math.min(window.innerWidth*.8,300),h=Math.max(r.height,104);
 ov.classList.add('fdock');ov.style.cssText=`left:${Math.round(r.left+r.width/2-w/2)}px;top:${Math.round(r.top+r.height/2-h/2)}px`;
 const t=ov.querySelector(sel);if(t){t.style.width=w+'px';t.style.height=h+'px'}
}
function endThrow(){const T=THROW;if(!T)return;T.ov.classList.remove('on');setTimeout(()=>{if(T.res)T.res.dispose();T.ov.remove()},300);THROW=null;if(THQ.length)setTimeout(()=>showDiceThrow(THQ.shift()),300);else fightGate()}
let THROW2=null;const throwing=()=>THROW||THROW2;

function showDiceThrow2D(e){
 if(THROW2&&THROW2.side===e.side&&e.side&&Date.now()-THROW2.start<500){addThrowDice2D(e);return}
 if(THROW2){THQ.push(e);return}
 const fast=!!e.fast;const ov=document.createElement('div');ov.id='dthrow';ov.className=(e.side==='m'?'em':e.side==='p'?'pl':'nt')+(S&&S.ph!=='fight'?' dock':'');
 ov.innerHTML=`<div class="tray"><div class="tlab">🎲 ${esc(e.lbl||'주사위')}${e.side==='p'?' 주사위':e.side==='m'?'의 주사위':''}</div><div class="tfield"></div><div class="tsum"></div>${e.hint?`<div class="thint">${esc(e.hint)}</div>`:''}<button class="xcl" onclick="endThrow2D()">✕</button></div>`;placeFightDice(ov,'.tray');
 document.body.appendChild(ov);requestAnimationFrame(()=>ov.classList.add('on'));
 THROW2={side:e.side,start:Date.now(),ov,dice:[],fast,landed:0};
 if(e.side==='p')sfx('dshake');setTimeout(()=>sfx('dthrow'),e.side==='p'?380:60);
 addThrowDice2D(e);
 const life=(fast?1500:2300)+(ov.classList.contains('dock')?2000:0);
 THROW2.timer=setTimeout(endThrow2D,life);
}
function addThrowDice2D(e){
 const T=THROW2;const field=T.ov.querySelector('.tfield');const K=T.fast?2:2.5,SZ=48*K;
 e.dice.forEach(d=>{
  const i=T.dice.length;T.dice.push(d);const n=T.dice.length;
  const el=document.createElement('div');el.className='tdie';el.style.width=el.style.height=SZ+'px';
  const vr=Math.floor(Math.random()*4),pip=d.s===6||d.s===4;
  el.innerHTML=`<div class="tsh"></div><div class="tsp" style="${dspStyle(pip?1+Math.floor(Math.random()*6):1,d.s,vr,K)}"></div>${pip?'':`<div class="tnum" style="font-size:${K*15}px;top:${K*8}px">?</div>`}<div class="tval">${d.v}</div>`;
  field.appendChild(el);
  // 위치: 가로로 나란히
  const fw=field.clientWidth||300;
  const ex=(fw/2)+(i-(e.dice.length-1)/2)*(SZ*0.95)+(Math.random()*20-10),ey=40+Math.random()*30;
  const from=T.side==='m'?-420:420;const sx=ex+(Math.random()*200-100);
  const r1=(Math.random()<.5?-1:1)*(360+Math.random()*360);
  const dur=T.fast?900:1150;
  el.animate([
   {transform:`translate(${sx-SZ/2}px,${ey+from}px) rotate(0deg) scale(.7)`},
   {transform:`translate(${ex-SZ/2+30}px,${ey}px) rotate(${r1*.6}deg) scale(1.1)`,offset:.45},
   {transform:`translate(${ex-SZ/2-12}px,${ey-55}px) rotate(${r1*.85}deg) scale(1)`,offset:.62},
   {transform:`translate(${ex-SZ/2+6}px,${ey}px) rotate(${r1*.96}deg) scale(1.04)`,offset:.78},
   {transform:`translate(${ex-SZ/2}px,${ey-14}px) rotate(${r1*.99}deg)`,offset:.88},
   {transform:`translate(${ex-SZ/2}px,${ey}px) rotate(${r1}deg) scale(1)`}],{duration:dur,easing:'cubic-bezier(.25,.7,.35,1)',fill:'forwards'});
  const sp=el.querySelector('.tsp'),num=el.querySelector('.tnum');
  const iv=setInterval(()=>{const v=1+Math.floor(Math.random()*d.s);sp.style.backgroundPosition=dspPos(pip?Math.min(6,v):1,d.s,Math.floor(Math.random()*4),K);if(num)num.textContent=v},75);
  setTimeout(()=>sfx('dhit',.6),dur*.45);
  setTimeout(()=>{clearInterval(iv);sp.style.backgroundPosition=dspPos(d.v,d.s,vr,K);if(num)num.textContent=d.v;el.classList.add('landed');sfx('dstop');
   T.landed++;if(T.landed===T.dice.length){const sum=T.dice.reduce((a,b)=>a+b.v,0);T.ov.querySelector('.tsum').innerHTML=T.dice.length>1?`합계 <b>${sum}</b>`:`<b>${sum}</b>`;T.ov.querySelector('.tsum').classList.add('on')}},dur);
 });
 clearTimeout(T.timer);T.timer=setTimeout(endThrow2D,(T.fast?1500:2300));
}
function endThrow2D(){const T=THROW2;if(!T)return;T.ov.classList.remove('on');setTimeout(()=>T.ov.remove(),300);THROW2=null;if(THQ.length)setTimeout(()=>showDiceThrow(THQ.shift()),320);else fightGate()}

function chip(t,c=''){return `<span class="chp ${c}">${t}</span>`}
function fightHelp(){modal(`<h2>⚔ 전투는 이렇게 해요</h2>
<p><b>① 우리 팀이 먼저 주사위를 굴려요.</b> 부적이 없으면 D4(1~4), 부적이 있으면 더 큰 주사위를 굴려요.</p>
<p><b>② 적이 주사위를 굴려요.</b> 몬스터 카드에 적힌 주사위예요.</p>
<p><b>③ 아이템을 쓸지 정해요.</b> '병 속의 번개'는 주사위를 하나 더 굴리고, '조작된 주사위'는 마음에 안 드는 주사위를 다시 굴려요.</p>
<p><b>④ '공격!'을 누르면 대결!</b> 적 카드 아래에 <b>빨간 HP 게이지</b>가 생겨요. 우리 동물들이 차례로 달려들어 <b>공격 숫자만큼 HP를 깎아요.</b> HP를 0으로 만들고 공격이 남으면 승리! HP가 남으면 적이 반격해서 싸운 동물 모두 목숨 ♥ 1개를 잃어요. 딱 0에서 멈추면 ${S&&S.nr?'동점이지만 새 규칙에선 우리 승리!':'동점이라 다시 굴려요.'}</p>
<h3>숫자 계산</h3>
<p><b>적 HP</b> = ${S&&S.nr?'몬스터 공격력 + 추가 동물 1마리당 공격력의 절반':'몬스터 공격력 × 싸우는 동물 수'} + 지형 보너스 + 특수 능력 + 적 주사위<br><b>우리 공격</b> = 각 동물의 (공격력 + 무기 + 주사위)를 모두 더한 값</p>
<p>${S&&S.nr?`${chip('공격 2 + 추가 1명×절반')} 함께 싸우는 동물이 늘어도 몬스터 공격력의 절반씩만 늘어요 (모여 싸우면 유리해요)`:`${chip('2 × 동물 1명')} 몬스터 공격력 × 싸우는 동물 수 (여럿이 덤비면 적 HP도 늘어요)`}<br>${chip('지형 보너스 +5','t')} 몬스터가 좋아하는 지형(절벽·어둠·물·진흙)에서 싸우면 HP 추가<br>${chip('특수 능력 +5','a')} 카드에 적힌 특별 능력</p>
<div class="mrow"><button onclick="closeModal()">알겠어요</button></div>`)}
let DUEL=null;
function msgOpen(){
 const pop=$('#pop');if(pop&&pop.innerHTML.trim())return true;if(MQ.length)return true;
 const g=$('#mguide');if(g&&g.classList.contains('on'))return true;
 if(THROW&&THROW.ov.classList.contains('dock'))return true;if(THROW2&&THROW2.ov.classList.contains('dock'))return true;
 return !!$('#coinOv');
}
let FSHOWN=null;
function fightGate(){if(S&&S.fight&&S.ph==='fight'&&FSHOWN!==S.fight.id)setTimeout(()=>{if(S)renderFight()},60)}
function renderFight(){
 const box=$('#fightM');const F=S&&S.fight;
 if(!F||S.ph!=='fight'){box.classList.remove('on');box.dataset.sig='';fsel=null;DUEL=null;const c=$('#fwait');if(c)c.remove();return}
 if(FSHOWN!==F.id){
  if(msgOpen()){let c=$('#fwait');if(!c){c=document.createElement('div');c.id='fwait';c.innerHTML='⚔ 메시지를 닫으면 전투가 시작돼요';$('#vp').appendChild(c)}
   clearTimeout(renderFight.w);renderFight.w=setTimeout(()=>{if(S)renderFight()},400);return}
  FSHOWN=F.id;const c=$('#fwait');if(c)c.remove();
 }
 box.classList.add('on');
 const dk=F.id+'.'+F.rr;
 if(F.res&&!F.res.quiet){if(!DUEL||DUEL.key!==dk)runDuel(F,dk);return}
 if(DUEL&&DUEL.key===dk)return;
 const T=fightTotals(F);const fl=fightFlags(F);const r=S.rooms[F.room];const st=F.stage;
 const vw=Math.min(window.innerWidth,520);const key=dk;
 const pick=fsel&&fsel.want==='die';
 const enemies=F.mons.map(id=>({id,m:S.mons.find(x=>x.id===id)})).filter(e=>e.m);
 const nE=enemies.length+(F.boss?1:0),nP=F.pl.length;
 const vh=window.innerHeight;const busyBar=st==='items'?(F.pl.filter(j=>mine(j)).length>1?240:190):150;
 const rollSt=['proll','mwait','mroll'].includes(st);const cwH=Math.floor((vh-(250+busyBar+(rollSt?56:0)))/2/KR);
 const cwE=Math.max(58,Math.min(132,cwH,Math.floor((vw-28-(nE-1)*8)/nE))),cwP=Math.max(58,Math.min(124,cwH,Math.floor((vw-28-(nP-1)*8)/nP)));
 const pDone=F.pl.every(j=>F.rolled[j]);const mDone=['mroll','items','res'].includes(st)&&!throwing();
 let h=`<div class="fbox"><div class="fh"><span>⚔ 전투! <small>${esc(ROOMK[r.kind].n)}${r.terr?` · ${TERR_KO[r.terr]} 지형`:''}</small></span><button id="fHelp" class="hbtn">? 전투 방법</button></div>`;
 const myIn=F.pl.filter(j=>mine(j)&&S.P[j].alive);
 let guide='';
 if(st==='proll')guide=myIn.some(j=>!F.rolled[j])?'<b>① 우리 팀 차례!</b> 아래 <b>🎲 주사위 굴리기</b>를 누르세요':'<b>①</b> 친구가 주사위를 굴리는 중…';
 else if(st==='mwait'||st==='mroll'||!mDone)guide='<b>② 적의 차례!</b> 적이 주사위를 굴립니다…';
 else if(st==='items'){const d=T.pt-T.mt;guide=d>0?`<b>③ 우리 공격이 적 HP보다 ${d} 많아요!</b> <b>⚔ 공격!</b>을 누르면 이겨요`:d===0?(S.nr?`<b>③ 공격과 적 HP가 똑같아요!</b> 새 규칙에선 동점이면 우리 승리! <b>⚔ 공격!</b>`:`<b>③ 공격과 적 HP가 똑같아요!</b> 공격하면 주사위를 다시 굴려요`):`<b>③ 공격이 ${-d} 부족해요.</b> `+(fl.noItem?'슬라임 때문에 아이템을 못 써요. 각오하고 공격!':'아이템으로 주사위를 더하거나 다시 굴려 보세요. 그냥 공격하면 져요')}
 h+=`<div class="fguide">${guide}</div>`;
 const ik='intro.'+F.id;if(!renderFight.intro||renderFight.intro.k!==ik)renderFight.intro={k:ik,t:Date.now()};const intro=Date.now()-renderFight.intro.t<900?' intro':'';
 h+=`<div class="frow enemy${intro}">`;
 const eCard=(id,k,dice,dk2,pt,isBoss)=>{const mp=fsel&&fsel.want==='mon'&&!isBoss;
  return `<div class="fc ${mp?'pickable':''}" data-m="${isBoss?'':id}" data-boss="${isBoss?1:''}"><div class="fcard">${kc(k,cwE)}</div>
   <div class="fcalc">${chip(isBoss||!S.nr?(isBoss?BOSS.atk:MONS[S.mons.find(x=>x.id===id).k].atk)+' × 동물 '+T.cnt+'명':(()=>{const k=MONS[S.mons.find(x=>x.id===id).k].atk;return '공격 '+k+(T.cnt>1?' + 추가 '+(T.cnt-1)+'명×절반':'')})())}${pt.tb?chip('지형 보너스 +'+pt.tb,'t'):pt.adv?chip('지형 보너스 없음','n'):''}${pt.ab?chip('특수 능력 +'+pt.ab,'a'):''}</div>
   <div class="ftray">${dice.map((d,ix)=>dieEl(mDone?d:{s:d.s,v:null},dk2+'.'+ix,isBoss?'b':'m',isBoss?0:id,ix,pick&&fsel.any)).join('')}<span class="fsum">${mDone?'= '+pt.t:''}</span></div></div>`};
 enemies.forEach(e=>{const pt=T.parts.find(p=>p.id===e.id)||{};h+=eCard(e.id,'c_'+e.m.k,F.md[e.id]||[],key+'.m.'+e.id,pt,false)});
 if(F.boss){const pt=T.parts.find(p=>p.boss);h+=eCard(0,'whale',F.bd,key+'.b.0',pt,true)}
 h+=`</div>`;
 const showP=pDone&&!(throwing()&&throwing().side==='p');
 h+=`<div class="fscore${rollSt?' roll':''}"><div class="sc e"><i>적 HP</i><b>${mDone?T.mt:'?'}</b></div><div class="vs2">VS</div><div class="sc p"><i>우리 공격</i><b>${showP?T.pt:'?'}</b></div></div>`;
 h+=`<div class="frow player${intro}">`;
 F.pl.forEach(j=>{const p=S.P[j];const pp=T.pp.find(x=>x.i===j)||{t:0};const wA=p.w.reduce((s,w)=>s+ITEMS[w.k].atk,0);
  h+=`<div class="fc"><div class="fcard">${kc('a_'+p.an,cwP)}${F.ready[j]&&st==='items'?'<div class="rdy">준비 완료</div>':''}</div>
   <div class="fcalc">${chip('공격력 '+ANIMALS[p.an].atk)}${wA?chip('무기 +'+wA,'a'):''}</div>
   <div class="ftray">${(F.pd[j]||[]).map((d,ix2)=>dieEl(showP||F.rolled[j]&&!throwing()?d:{s:d.s,v:null},key+'.p.'+j+'.'+ix2,'p',j,ix2,pick&&(fsel.any||fsel.own))).join('')}<span class="fsum">${showP?'= '+pp.t:''}</span></div></div>`});
 h+=`</div><div class="fbar">`;
 if(F.res&&F.res.quiet)h+=`<div class="fres w">전투 끝!</div>`;
 else{
  if(fl.noItem)h+=`<p class="fwarn">🟢 슬라임이 있어서 아이템을 쓸 수 없어요</p>`;
  if(fl.noExtra)h+=`<p class="fwarn">🐐 비명 염소: 주사위를 더 굴리거나 다시 굴릴 수 없어요</p>`;
  if(fsel)h+=`<div class="fact"><button class="bY" style="flex:3">${esc(fsel.msg)}</button><button id="fsX">취소</button></div>`;
  else if(st==='proll'){
   const todo=myIn.filter(j=>!F.rolled[j]);
   if(todo.length)h+=`<div class="fact"><button class="bG big rollbtn" id="fRoll">🎲 주사위 굴리기${todo.length>1?` (${todo.length}명)`:''}</button></div>`;
   myIn.forEach(j=>{const p=S.P[j];if(p.an==='deer'&&!p.used.deer)h+=`<div class="fact"><button data-esc="${j}">🦌 아기 사슴: 도망치기 (D6, 5 이상 성공)</button></div>`});
  }else if(st==='items'&&mDone){
   myIn.forEach(j=>{const p=S.P[j];const btn=[];
    if(!fl.noItem)p.items.forEach(it=>{const d=ITEMS[it.k];if(!d.fight||d.fight==='radio')return;if(fl.noExtra&&['add','mother','reroll'].includes(d.fight))return;if(d.fight==='mother'&&p.hp<=1)return;if(d.fight==='kill'&&!F.mons.length)return;
     const tip={add:`+D${d.die}`,mother:'목숨-1, +D20',reroll:'다시 굴리기',kill:'즉시 처치',flee:'도망'}[d.fight]||'';btn.push(`<button data-fu="${j}:${it.id}">${esc(d.n)} <small>(${tip})</small></button>`)});
    if(!fl.noItem&&!fl.noExtra&&p.w.some(w=>w.k==='cane')&&!p.used.cane)btn.push(`<button data-cane="${j}">주사위 지팡이 <small>(최고 숫자로)</small></button>`);
    if(p.an==='deer'&&!p.used.deer)btn.push(`<button data-esc="${j}">🦌 도망치기 <small>(D6)</small></button>`);
    if(btn.length)h+=`<div class="lbl">${esc(ANIMALS[p.an].n)}가 쓸 수 있는 것</div><div class="fact">${btn.join('')}</div>`});
   const notReady=myIn.filter(j=>!F.ready[j]);
   if(notReady.length)h+=`<div class="fact"><button class="bR big atkbtn" id="fAtk">⚔ 공격!</button></div>`;
   else h+=`<p class="wait" style="text-align:center">⏳ 친구가 공격 준비하는 중…</p>`;
  }
  if(st==='items'&&mDone)S.P.forEach((p,j)=>{if(!mine(j)||!p.alive||F.pl.includes(j))return;const rd=p.items.find(x=>x.k==='radio');if(rd)h+=`<div class="fact"><button class="bY" data-radio="${j}:${rd.id}">📻 ${esc(ANIMALS[p.an].n)}: 무전기로 전투에 합류</button></div>`});
  if(!myIn.length)h+=`<p class="wait" style="text-align:center">⏳ 싸우는 동물들이 진행하는 중…</p>`;
 }
 h+='</div></div>';
 const sig=JSON.stringify([key,st,F.pd,F.md,F.bd,F.ready,F.rolled,F.pl,F.mons,fsel&&fsel.msg,pDone,mDone,showP,!!intro,S.P.map(p=>[p.items.length,p.hp,p.used])]);
 if(throwing()||intro)setTimeout(()=>{if(S&&S.fight===F){renderFight()}},throwing()?400:950);
 if(box.dataset.sig===sig)return;box.dataset.sig=sig;
 const sc=box.scrollTop;box.innerHTML=h;box.scrollTop=sc;
 $('#fHelp').onclick=fightHelp;
 if($('#fRoll'))$('#fRoll').onclick=()=>{myIn.filter(j=>!F.rolled[j]).forEach(j=>send({t:'roll',seat:j}))};
 if($('#fAtk'))$('#fAtk').onclick=()=>{sfx('click');myIn.filter(j=>!F.ready[j]).forEach(j=>send({t:'ready',seat:j}))};
 $$('[data-esc]').forEach(b=>b.onclick=()=>send({t:'escape',seat:+b.dataset.esc}));
 $$('[data-radio]').forEach(b=>b.onclick=()=>{const [j,id]=b.dataset.radio.split(':').map(Number);send({t:'cuse',seat:j,id})});
 $$('[data-cane]').forEach(b=>b.onclick=()=>{fsel={seat:+b.dataset.cane,act:'cane',want:'die',own:1,msg:'최고 숫자로 바꿀 우리 팀 주사위를 누르세요'};box.dataset.sig='';renderFight()});
 $$('[data-fu]').forEach(b=>b.onclick=()=>{const [j,id]=b.dataset.fu.split(':').map(Number);const it=S.P[j].items.find(x=>x.id===id);const d=ITEMS[it.k];
  if(d.fight==='reroll'){fsel={seat:j,id,act:'cuse',want:'die',any:1,msg:'다시 굴릴 주사위를 누르세요'};box.dataset.sig='';renderFight();return}
  if(d.fight==='kill'){fsel={seat:j,id,act:'cuse',want:'mon',msg:'날려버릴 몬스터 카드를 누르세요'};box.dataset.sig='';renderFight();return}
  send({t:'cuse',seat:j,id})});
 if($('#fsX'))$('#fsX').onclick=()=>{fsel=null;box.dataset.sig='';renderFight()};
 $$('#fightM .dz.pickable').forEach(d=>d.onclick=()=>{const f=fsel;fsel=null;box.dataset.sig='';
  if(f.act==='cane'){if(d.dataset.s!=='p')return;send({t:'cane',seat:f.seat,who:+d.dataset.w,idx:+d.dataset.x})}
  else send({t:'cuse',seat:f.seat,id:f.id,side:d.dataset.s,who:+d.dataset.w,idx:+d.dataset.x})});
 $$('#fightM .fc.pickable').forEach(e=>e.onclick=()=>{const f=fsel;fsel=null;box.dataset.sig='';send({t:'cuse',seat:f.seat,id:f.id,m:+e.dataset.m})});
 $$('#fightM .fc:not(.pickable) .kc').forEach(c=>{const fc=c.closest('.fc');c.onclick=()=>{if(fc.dataset.boss)cardInfo('boss');else if(fc.dataset.m){const m=S.mons.find(x=>x.id==fc.dataset.m);if(m)cardInfo('mon',m.k)}else{const i=F.pl[[...fc.parentElement.children].indexOf(fc)];if(i!=null)cardInfo('ani',S.P[i].an)}}});
}

function shieldSVG(){return `<svg class="shield" viewBox="0 0 100 116"><defs><linearGradient id="sw" x1="0" x2="1"><stop offset="0" stop-color="#7a4a22"/><stop offset=".5" stop-color="#9a6332"/><stop offset="1" stop-color="#6a3e1a"/></linearGradient>
<clipPath id="sc"><path d="M50 6 L90 16 Q91 70 50 110 Q9 70 10 16 Z"/></clipPath></defs>
<g class="sh l"><path d="M50 6 L90 16 Q91 70 50 110 Q9 70 10 16 Z" fill="url(#sw)"/><g clip-path="url(#sc)" stroke="#4a2a10" stroke-width="1.2" opacity=".7"><line x1="30" y1="0" x2="30" y2="116"/><line x1="50" y1="0" x2="50" y2="116"/><line x1="70" y1="0" x2="70" y2="116"/></g>
<path d="M50 6 L90 16 Q91 70 50 110 Q9 70 10 16 Z" fill="none" stroke="#a8b0b8" stroke-width="5"/><path d="M50 6 L90 16 Q91 70 50 110 Q9 70 10 16 Z" fill="none" stroke="#3a3f44" stroke-width="1"/>
<circle cx="50" cy="50" r="17" fill="#8f979e" stroke="#3a3f44" stroke-width="1.5"/><circle cx="46" cy="46" r="6" fill="#c9d0d6" opacity=".55"/>
${[[18,20],[82,20],[50,10],[24,62],[76,62],[50,100]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.6" fill="#c9d0d6" stroke="#3a3f44" stroke-width=".8"/>`).join('')}</g>
<g class="cracks" stroke="#1a0c04" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round">
<polyline class="c1" points="50,50 42,40 46,30 38,18"/><polyline class="c1" points="50,50 62,58 60,72 70,84"/>
<polyline class="c2" points="50,50 30,52 22,44 14,48"/><polyline class="c2" points="50,50 56,36 68,30 74,20"/>
<polyline class="c3" points="50,50 48,70 40,82 50,100"/><polyline class="c3" points="50,50 70,46 82,52 88,44"/></g></svg>`}
// ===== 대결 연출: 적 HP 게이지를 우리 동물이 차례로 깎아 냄 =====
function runDuel(F,dk){
 // 하스스톤식: 적 카드마다 HP 게이지(= 적의 힘). 우리 카드가 차례로 달려들어 공격력만큼 HP를 깎는다.
 const box=$('#fightM');const R=F.res;const vw=Math.min(window.innerWidth,520);
 const en=F.mons.map(id=>S.mons.find(x=>x.id===id)).filter(Boolean).map(m=>({k:'c_'+m.k,tier:MONS[m.k].tier,n:MONS[m.k].n}));if(F.boss)en.push({k:'whale',tier:'B',n:BOSS.n});
 const plIdx=F.pl.filter(i=>S.P[i]);const pl=plIdx.map(i=>S.P[i]);
 const wKind=p=>{const ks=p.w.map(w=>w.k);return ks.includes('boomstick')||ks.includes('cane')?'hitblunt':ks.some(k=>['pointy','sword','kunai'].includes(k))?'hitblade':'hitfist'};
 const isCrit=i=>(F.pd[plIdx[i]]||[]).some(d=>d.v===d.s&&d.s>=4);
 const eHit=e=>e.tier==='B'||e.tier==='H'?'hitbig':e.tier==='M'?'hitblade':'hitfist';
 const eDie=e=>e.tier==='B'?'crit':e.tier==='H'?'diebig':e.tier==='M'?'kill':'diesm';
 const nE=en.length,nP=Math.max(1,R.pp.length);
 const cwH=Math.floor((window.innerHeight-300)/2/KR);
 const cwE=Math.max(58,Math.min(126,cwH,Math.floor((vw-28-(nE-1)*8)/nE))),cwP=Math.max(58,Math.min(118,cwH,Math.floor((vw-28-(nP-1)*8)/nP)));
 const kind=R.tie?'tie':R.win?'win':'lose';const big=F.boss||en.some(e=>e.tier==='H');
 const hp0=en.map((e,i)=>Math.max(0,R.mp[i]||0));const hp=hp0.slice();
 const lifeBefore=pl.map(p=>kind==='lose'?p.hp+1:p.hp);
 DUEL={key:dk,timers:[]};const at=(ms,fn)=>DUEL.timers.push(setTimeout(()=>{if(DUEL&&DUEL.key===dk)fn()},ms));
 box.dataset.sig='';
 box.innerHTML=`<div class="fbox duel">
  <div class="fh"><span>⚔ 공격!</span><button class="hbtn" onclick="fightHelp()">? 전투 방법</button></div>
  <div class="frow enemy">${en.map((e,ix)=>`<div class="fc"><div class="fcard dE" data-i="${ix}">${kc(e.k,cwE)}<div class="fxhit"></div><div class="dmgpop"></div></div>
   <div class="hpw" data-i="${ix}"><div class="hpb"><i></i><u></u></div><b>HP <span>0</span></b></div></div>`).join('')}</div>
  <div class="dmid"><div class="dmsg">공격 준비!</div></div>
  <div class="frow player">${pl.map((p,ix)=>`<div class="fc"><div class="fcard dP" data-i="${ix}">${kc('a_'+p.an,cwP)}<div class="atk">⚔ <span>0</span></div><div class="fxhit"></div><div class="dmgpop"></div></div>
   <div class="lifew" data-i="${ix}">${'<i>♥</i>'.repeat(Math.max(0,lifeBefore[ix]))}</div></div>`).join('')}</div>
  <div class="dres"></div></div>`;
 const msg=t=>{const m=box.querySelector('.dmsg');m.innerHTML=t;m.classList.remove('pop');void m.offsetWidth;m.classList.add('pop')};
 const qk=()=>{const b=box.querySelector('.fbox');b.classList.remove('qk');void b.offsetWidth;b.classList.add('qk')};
 const cardE=i=>box.querySelector(`.dE[data-i="${i}"]`),cardP=i=>box.querySelector(`.dP[data-i="${i}"]`);
 const play=(el,cls)=>{el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls)};
 const pop=(el,txt,cls='')=>{const d=el.querySelector('.dmgpop');d.textContent=txt;d.className='dmgpop '+cls;void d.offsetWidth;d.classList.add('go')};
 const setHP=(i,v,anim)=>{const w=box.querySelector(`.hpw[data-i="${i}"]`);const pc=hp0[i]?Math.max(0,v)/hp0[i]*100:0;const bar=w.querySelector('i'),ghost=w.querySelector('u');
  bar.style.width=pc+'%';if(!anim)ghost.style.width=pc+'%';else setTimeout(()=>ghost.style.width=pc+'%',350);w.querySelector('span').textContent=Math.max(0,v)+' / '+hp0[i];w.classList.toggle('low',pc<=30&&pc>0);w.classList.toggle('zero',v<=0)};
 // 1) 준비: HP와 공격력 채우기
 const steps=12;for(let s=1;s<=steps;s++)at(150+s*60,()=>{const f=s/steps;
  en.forEach((e,i)=>setHP(i,Math.round(hp0[i]*f)));
  pl.forEach((p,i)=>{cardP(i).querySelector('.atk span').textContent=Math.round((R.pp[i]||0)*f)});
  if(s%2)sfx('tick',.7)});
 at(1050,()=>msg(`적 HP <b>${R.mt}</b> · 우리 공격 <b>${R.pt}</b>`));
 // 2) 우리 차례로 공격 → 공격력만큼 HP 감소
 const order=pl.map((p,i)=>i);
 order.forEach(i=>{const t0=1450+i*720;const dmg=R.pp[i]||0;
  at(t0,()=>{play(cardP(i),'lungeU');sfx('swing',.9)});
  at(t0+260,()=>{let left=dmg;let tgt=hp.findIndex(h=>h>0);if(tgt<0)tgt=nE-1;const first=tgt;
   while(left>0){let k=hp.findIndex(h=>h>0);if(k<0)break;const take=Math.min(left,hp[k]);hp[k]-=take;left-=take;setHP(k,hp[k],true)}
   const crit=isCrit(i);const c=cardE(first);play(c,'struck');pop(c,(crit?'치명타! ':'')+'-'+dmg,crit?'crit':'');
   sfx(crit?'crit':wKind(pl[i]));if(!crit&&dmg>=10)sfx('hitbig',.7);qk();
   if(crit){cardP(i).classList.add('critg');setTimeout(()=>cardP(i)&&cardP(i).classList.remove('critg'),700)}});
 });
 const T1=1450+nP*720;
 const resHTML=(cls,title,sub)=>`<div class="fres ${cls} go"><div>${title}</div><div class="fres2">${sub}</div></div>`;
 if(kind==='win'){
  at(T1,()=>{msg('💥 <b>적 HP 0!</b> 쓰러뜨렸어요');sfx('shatter');qk();if(nP>=3)sfx('combo',.7);
   en.forEach((e,i)=>at(220+i*160,()=>{const c=cardE(i);if(e.tier==='B'){play(c,'struck');pop(c,'목숨 -1','big')}else{pop(c,'처치!','big');play(c,'defeat')}sfx(eDie(e))}))});
  at(T1+1200,()=>{box.querySelector('.dres').innerHTML=resHTML('w','🎉 승리!',F.boss?'보스의 목숨을 깎았어요!':'적을 쓰러뜨렸어요! 보상 아이템이 방에 떨어졌어요');sfx('fwin');setTimeout(()=>sfx('reward'),600)});
 }else if(kind==='tie'){
  at(T1,()=>{msg('⚖ <b>공격과 적 HP가 똑같아요!</b> 다시 굴려요');sfx('block');en.forEach((e,i)=>setHP(i,hp0[i],true))});
  at(T1+1000,()=>{box.querySelector('.dres').innerHTML=resHTML('t','⚖ 동점!','주사위를 모두 다시 굴려요');sfx('turn')});
 }else{
  const remain=hp.reduce((a,b)=>a+b,0);
  at(T1,()=>{msg(`적 HP가 <b>${remain}</b> 남았어요… <b>적의 반격!</b>`);sfx('block')});
  en.forEach((e,i)=>{const t0=T1+350+i*650;
   at(t0,()=>{play(cardE(i),'lungeD');sfx('swing',.9)});
   at(t0+260,()=>{pl.forEach((p,k)=>{const c=cardP(k);play(c,'struck');if(i===0){pop(c,'-1 ♥','hurt');const lw=box.querySelector(`.lifew[data-i="${k}"]`);const hs=lw.querySelectorAll('i:not(.lost)');if(hs.length)hs[hs.length-1].classList.add('lost')}});sfx(eHit(e));if(i===0)setTimeout(()=>sfx('hurt'),90);qk()});
  });
  at(T1+nE*650+950,()=>{box.querySelector('.dres').innerHTML=resHTML('l','😵 패배…','싸운 동물 모두 목숨 ♥ 1개를 잃고 시작 방으로 돌아가요');sfx('flose')});
 }
}

// ---------- 효과 연출 ----------
// ===== 메시지 줄 세우기: 한 번에 하나씩, 안내창·주사위 창과 안 겹치는 자리에 =====
const MQ=[];let MQcur=null;
function mqTrim(){while(MQ.length>6){const k=MQ.findIndex(m=>!m.imp);if(k<0)break;MQ.splice(k,1)}}
function popCard(img,txt,ms=1500,imp){const same=m=>m&&m.img==img&&m.txt==txt;if(same(MQcur)||MQ.some(same))return;MQ.push({img,txt,ms:ms+2000,imp:!!imp});mqTrim();if(!MQcur)mqNext()}
function banner(t,sub,ms,noBlock){if(noBlock)return;const same=m=>m&&m.txt==t&&m.ban;if(same(MQcur)||MQ.some(same))return;MQ.push({img:null,txt:t,sub,ms:(ms||(sub?2200:1300))+2000,ban:1});mqTrim();if(!MQcur)mqNext()}
function popZone(){
 const vp=$('#vp').getBoundingClientRect();let top=vp.top+6,bot=vp.bottom-6;
 const g=$('#mguide');if(g&&g.classList.contains('on')){const r=g.getBoundingClientRect();top=Math.max(top,r.bottom+6)}
 ['#dthrow.dock .tray3','#dthrow.dock .tray','#coinOv .cbox'].forEach(q=>{const e=document.querySelector(q);if(e){const r=e.getBoundingClientRect();if(r.height)bot=Math.min(bot,r.top-6)}});
 const fw=$('#fwait');if(fw){const r=fw.getBoundingClientRect();bot=Math.min(bot,r.top-4)}
 return {top,bot,cx:vp.left+vp.width/2};
}
function mqNext(){
 const m=MQ.shift();const p=$('#pop');if(!m){MQcur=null;p.innerHTML='';fightGate();return}
 MQcur=m;const z=popZone();const avail=Math.max(90,z.bot-z.top);
 let html;
 if(m.img&&ART[m.img]){const w=Math.round(Math.max(70,Math.min(m.img==='meter'?200:170,(avail-(m.txt?44:8))/KR)));html=kc(m.img,w)}else html='';
 p.innerHTML=`<div class="pc2${m.ban?' ban':''}"><button class="xcl" onclick="closePop()">✕</button>${html}${m.txt?`<div class="t">${esc(m.txt)}${m.sub?`<small>${esc(m.sub)}</small>`:''}</div>`:''}</div>`;
 const h=p.firstChild.getBoundingClientRect().height;
 p.style.left=z.cx+'px';p.style.top=Math.round(z.top+Math.max(0,(avail-h)/2))+'px';
 clearTimeout(popCard.t);popCard.t=setTimeout(closePop,m.ms);
}
function closePop(){clearTimeout(popCard.t);$('#pop').innerHTML='';MQcur=null;if(MQ.length)setTimeout(mqNext,250);else{fightGate();setTimeout(lvCheck,300)}}
function closeBan(){closePop()}
const ITEM_TIER={sword:'r',cane:'r',kunai:'r',charm:'r',supercharm:'r',boombottle:'r',boomstick:'l',ultracharm:'l',dual:'l',bag:'l',omega:'l',teamwarp:'l',motherlode:'l'};
const USE_SND={warp:'warp',omega:'warp',allywarp:'warp',teamwarp:'warp',trekker:'warp',phaser:'phasewall',freeze:'freeze',foresight:'page',binoculars:'page',mushroom:'boom',pacifier:'evade',cane:'use',lightning:'use',boombottle:'use',motherlode:'use',loaded:'use',radio:'use'};
const PHASE_TX={mmove:['② 몬스터 이동','떠돌이는 주사위 방향으로, 추적형은 동물을 쫓아와요'],bmove:['③ 보스 이동','우주 고래가 방 하나를 부숴요'],spawn:['④ 몬스터 소환','빈 소환 방에서 동전을 던져요'],move:[null,'① 이동 단계: 순서대로 한 명씩 움직여요']};
function playFx(){
 if(!S)return;const list=S.fx.filter(e=>e.n>lastFx);if(!list.length)return;lastFx=Math.max(...list.map(e=>e.n));
 if(list.length>8)list.splice(0,list.length-8);
 const hasChest=list.some(e=>e.t==='chest'),hasMon=list.some(e=>e.t==='mon'),hasPhase=list.some(e=>e.t==='phase');
 list.forEach((e,k)=>(k?(f=>setTimeout(f,k*120)):(f=>f()))(()=>{
  switch(e.t){
  case 'step':sfx('step');break;case 'mstep':sfx('mstep');break;
  case 'explore':if(!hasChest&&!hasMon)sfx('discover');else sfx('place');if(S.ph!=='setup')popCard(e.img,'',1300);{const [x,y]=e.cell.split(',').map(Number);view.x=x*CS+CS/2;view.y=y*CS+CS/2;applyView()}break;
  case 'tile':sfx('place');break;
  case 'chest':setTimeout(()=>sfx('treasure'),250);break;
  case 'trap':sfx('trap');break;
  case 'mon':setTimeout(()=>sfx('monster'),200);{const m=S.mons.find(x=>x.id===e.id);if(m){const rm=e.room||m.room;if(rm&&S.rooms[rm]){centerOn(rm);roomPulse(rm,'spawn')}popCard('c_'+m.k,MONS[m.k].n+' 등장!'+(rm&&S.rooms[rm]?'  📍 '+rname(rm):''),e.spawn?1400:1600);if(e.spawn)mgAdd(`🪙 앞면! <b>${esc(MONS[m.k].n)}</b> 소환 → 📍 ${esc(rname(rm))}`)}}break;
  case 'mplan':mgPlan(e);break;
  case 'gauge':if(S.rooms[e.room]){roomPulse(e.room,'coinr',e.full?'꽉 참 (3마리)':`소환 게이지 ${e.g}/${e.need}`);sfx('tick',.8)}break;
  case 'mout':if(S.rooms[e.room]){centerOn(e.room);roomPulse(e.room,'spawn','북적북적! 1마리 출동');sfx('monster',.8)}break;
  case 'lvup':sfx('legend');break;
  case 'lvpick':sfx('reward');break;
  case 'revive':{const p=S.P[e.i];if(p){sfx('legend');centerOn('0,0');popCard('a_'+p.an,`💫 ${ANIMALS[p.an].n} 부활! (목숨 1 · 보스 미터 +1)`,1800,1)}}break;
  case 'mmv':mgMove(e);break;
  case 'mmsg':banner('👾 몬스터가 움직일 차례예요','',-200);break;
  case 'meter':sfx('alert');if(S.ph!=='setup')popCard('meter','보스 미터 '+e.lv+'단계! 위험해져요',1900,1);break;
  case 'setupsum':popCard('meter',e.ba?`준비 카드 4장 중 보스 경보 ${e.ba}장! → 보스 미터 ${e.lv}단계에서 시작`:'준비 완료! 보스 미터 1단계에서 시작',2600,1);break;
  case 'boss':sfx('boss');popCard('whale','보스 등장: 우주 고래!',2600,1);if(S.boss.room)centerOn(S.boss.room);break;
  case 'throw':showDiceThrow(e);break;
  case 'orderroll':sfx('dshake');banner('주사위로 순서를 정했어요');break;
  case 'coin':coinToss(e);break;
  case 'fight':sfx('fight');banner('⚔ 전투 시작!','',900,1);break;
  case 'win':sfx('victory');break;case 'lose':sfx('defeat');break;
  case 'hurt':if(S.ph!=='fight')sfx('hurt');break;case 'dead':sfx('ko');break;
  case 'collapse':sfx('collapse');banner(e.boss?'🐋 우주 고래가 방을 부쉈다!':'방이 무너졌다!');break;
  case 'pick':{const t=ITEM_TIER[e.k];sfx(t==='l'?'legend':t==='r'?'rare':'draw');if(t)popCard('c_'+e.k,(t==='l'?'✨ 전설 아이템! ':'💎 희귀 아이템! ')+ITEMS[e.k].n,1500)}break;
  case 'drop':sfx('drop');break;case 'give':sfx('give');break;
  case 'use':sfx(USE_SND[e.k]||'use');setTimeout(()=>sfx('use',.6),80);popCard('c_'+e.k,ITEMS[e.k]?ITEMS[e.k].n:'',1100);break;
  case 'freeze':sfx('freeze');break;case 'err':sfx('toggle');break;case 'evade':setTimeout(()=>sfx('evade'),1800);break;
  case 'turn':if(!hasPhase)sfx('turn');{const p=S.P[e.i];if(p&&p.alive){centerOn(p.room);if(mine(e.i)&&MODE!=='solo')banner('내 차례!');}}break;
  case 'deal':sfx('shuffle');setTimeout(()=>sfx('deal'),900);break;case 'shuffle':sfx('shuffle');break;
  case 'phase':{sfx('phase');
   if(e.ph==='move'){if(S.round<=1)mgShow(`🏁 ① 이동 단계`,'순서대로 한 명씩 움직여요. 한 차례에 이동력 2 · 탐험하면 그 자리에서 멈춰요.');else mgHide()}
   else if(e.ph==='bmove')mgShow('③ 보스 이동','🐋 우주 고래가 방 하나를 부숴요. 부술 때마다 보스 공격력 +1');
   else if(e.ph==='spawn'){const n=Object.values(S.rooms).filter(r=>r.kind==='spawn'&&!r.dead&&!S.P.some(p=>p.alive&&p.room===r.id)).length;if(n)mgShow('④ 몬스터 소환',n?(S.nr?`소환 방 <b>${n}곳</b>의 소환 게이지가 1칸씩 차요. 다 차면 몬스터 1마리!<br>한 방에 최대 3마리 · 3마리가 차면 1마리가 밖으로 나와요<br><small>소환 방 안에 동물이 있으면 게이지가 멈춰요</small>`:`소환 방 <b>${n}곳</b>에서 동전을 던져요.<br>앞면 = 몬스터 1마리 등장 · 뒷면 = 아무 일 없음<br><small>소환 방 안에 동물이 있으면 동전을 안 던져요</small>`):'아직 소환 방이 없어서 몬스터가 안 나와요')}}break;
  }}));
}


// ===== 몬스터 차례 안내판 · 이동 화살표 · 동전 =====
function mgEl(){let d=$('#mguide');if(!d){d=document.createElement('div');d.id='mguide';$('#vp').appendChild(d)}return d}
const MGSEEN=new Set();let MGACT=false;
function mgShow(title,body,key){key=key||title;if(MGSEEN.has(key)){MGACT=false;return}MGSEEN.add(key);MGACT=true;const d=mgEl();d.classList.remove('log');d.innerHTML=`<div class="mgt"><span>${title}</span><button class="mgok" onclick="mgHide()">확인</button></div><div class="mgb">${body}</div><div class="mgl"></div>`;d.classList.add('on')}
function mgAdd(html){const d=mgEl();if(!MGACT||!d.querySelector('.mgl'))return;d.classList.add('on','log');const l=d.querySelector('.mgl');const r=document.createElement('div');r.className='mgr';r.innerHTML=html;l.appendChild(r);while(l.children.length>3)l.firstChild.remove();l.scrollTop=1e4}
function mgHide(){const d=$('#mguide');if(d)d.classList.remove('on');fightGate();setTimeout(lvCheck,300)}
function mgPlan(e){
 if(!e.roam.length&&!e.chase.length)return;
 const nm=ks=>{const c={};ks.forEach(k=>c[MONS[k].n]=(c[MONS[k].n]||0)+1);return Object.entries(c).map(([n,v])=>v>1?n+'×'+v:n).join(', ')};
 let b='';
 if(e.roam.length)b+=`<div class="mgi"><b>👣 떠돌이 ${e.roam.length}마리</b> <small>${esc(nm(e.roam))}</small><br>방 출구마다 1~4 번호가 있어요. 매번 무작위로 정해진 <b>번호의 출구</b>로 다 같이 한 칸 움직여요. 그 출구가 없으면 제자리!</div>`;
 if(e.chase.length&&e.nr)b+=`<div class="mgi"><b>🎯 몬스터 ${e.chase.length}마리가 모두 쫓아와요</b> <small>${esc(nm(e.chase))}</small><br>각자 쫓을 동물 번호(1~4)를 정해요. 없는 번호면 <b>가장 가까운 동물</b>을 쫓아 한 칸 다가와요. 몬스터가 3마리 찬 방은 못 지나가요.</div>`;
 else if(e.chase.length)b+=`<div class="mgi"><b>🎯 추적형 ${e.chase.length}마리</b> <small>${esc(nm(e.chase))}</small><br>각자 무작위로 <b>쫓아갈 동물 번호</b>(1~4)를 정해요. 그 번호의 동물 쪽으로 한 칸 다가와요. 없는 번호면 쉬어요.</div>`;
 if(e.held)b+=`<div class="mgi">⚔ 동물과 같은 방에 있는 몬스터 ${e.held}마리는 움직이지 않아요</div>`;
 if(e.frz)b+=`<div class="mgi">❄ 얼어붙은 몬스터 ${e.frz}마리는 이번엔 쉬어요</div>`;
 if(!e.roam.length&&!e.chase.length)b+='<div class="mgi">이번엔 움직일 몬스터가 없어요</div>';
 b+='<div class="mgi"><small>몬스터는 탐험한 방으로만 다니고, 시작 방엔 못 들어와요</small></div>';
 mgShow('② 몬스터 이동',b);
}
function mgMove(e){
 const n=MONS[e.k]?MONS[e.k].n:'몬스터';const ic=e.mode==='chase'?'🎯':'🎲';
 let line=`${e.mode==='chase'?'🎯':'👣'} <b>${esc(n)}</b> `;
 if(e.mode==='chase'&&e.tn&&!(!e.to&&/없어요|쓰러졌|아홀로틀/.test(e.why||'')))line+=`<small>${esc(e.tn)} 쫓기</small> `;
 if(e.to){line+=`→ 📍${esc(rname(e.to))}`;if(e.charge)line+=' <b style="color:#ff9b6b">돌진!</b>';if(e.hit)line+=' <b style="color:#ff6b6b">⚔ 동물과 만남!</b>'}
 else line+=`제자리 <small>(${esc(e.why||'')})</small>`;
 mgAdd(line);
 const tgt=e.to||e.from;if(tgt&&S.rooms[tgt])centerOn(tgt);
 if(e.to&&S.rooms[e.from]&&S.rooms[e.to])mArrow(e.from,e.to,n);
 else if(e.from&&S.rooms[e.from])roomPulse(e.from,'stay',n+' 제자리');
}
function mArrow(a,b,lab){
 const [x1,y1]=roomCenter(a),[x2,y2]=roomCenter(b);const L=Math.hypot(x2-x1,y2-y1),ang=Math.atan2(y2-y1,x2-x1)*180/Math.PI;
 const d=document.createElement('div');d.className='marrow';d.style.cssText=`left:${x1}px;top:${y1}px;width:${L}px;transform:rotate(${ang}deg)`;
 d.innerHTML=`<i></i><b style="transform:translate(-50%,-50%) rotate(${-ang}deg)">${esc(lab)}</b>`;$('#world').appendChild(d);setTimeout(()=>d.remove(),2600);
}
function roomPulse(id,cls,lab){
 const [x,y]=roomCenter(id);const d=document.createElement('div');d.className='rpulse '+cls;d.style.left=x+'px';d.style.top=y+'px';d.innerHTML=lab?`<b>${esc(lab)}</b>`:'';$('#world').appendChild(d);setTimeout(()=>d.remove(),2600);
}
function coinToss(e){
 if(e.room&&S.rooms[e.room]){centerOn(e.room);roomPulse(e.room,'coinr')}
 const old=$('#coinOv');if(old)old.remove();
 const ov=document.createElement('div');ov.id='coinOv';ov.className='dock';
 ov.innerHTML=`<div class="cbox"><div class="clab">🪙 동전 던지기${e.room&&S.rooms[e.room]?` <small>📍${esc(rname(e.room))}</small>`:''}</div>
  <div class="cstage"><div class="cshadow"></div><div class="coin"><div class="cf f"><span>앞</span><small>몬스터</small></div><div class="cf b"><span>뒤</span><small>무사</small></div></div></div>
  <div class="cres">앞면 = 몬스터 등장 · 뒷면 = 무사</div></div>`;
 document.body.appendChild(ov);requestAnimationFrame(()=>ov.classList.add('on'));
 const coin=ov.querySelector('.coin');
 const F=e.h?2160:2340,D=1600;
 const k=(x,yy,s=1)=>({transform:`rotateX(${x}deg) rotateY(${yy}deg) scale(${s})`});
 // 제자리에서 빙글빙글 2초 → 점점 느려지며 기울어 쓰러짐 → 결과 면
 coin.animate([
  {offset:0,...k(0,0,.9)},{offset:.08,...k(0,260,1)},{offset:.35,...k(0,1000)},{offset:.6,...k(4,1600)},
  {offset:.76,...k(10,1960)},{offset:.82,...k(22,F-40)},{offset:.9,...k(68,F)},{offset:.95,...k(52,F)},{offset:1,...k(58,F)}
 ],{duration:D,fill:'forwards',easing:'linear'});
 sfx('coin');setTimeout(()=>sfx('drollq',.35),D*.1);setTimeout(()=>sfx('coin',.9),D*.9);
 ov.querySelector('.cbox').insertAdjacentHTML('beforeend','<button class="xcl" onclick="this.closest(\'#coinOv\').remove();fightGate()">✕</button>');
 setTimeout(()=>{const r=ov.querySelector('.cres');r.innerHTML=e.h?'<b class="h">앞면!</b> 몬스터 등장':'<b class="t">뒷면</b> 휴~ 무사';r.classList.add('go');if(!e.h)sfx('turn',.7);
  mgAdd(e.h?'🪙 <b>앞면</b>':`🪙 뒷면 — ${e.room&&S.rooms[e.room]?esc(rname(e.room))+'에서 ':''}아무 일 없음`)},D+60);
 setTimeout(()=>{ov.classList.remove('on');setTimeout(()=>ov.remove(),300)},D+2000);
}

// ---------- 저장 ----------
function commit(){
 render();
 if(MODE==='host'&&S)sendAll({t:'st',s:S});
 if(MODE!=='client'&&S)try{localStorage.hl_save=JSON.stringify({S,LOBBY,at:Date.now()})}catch(e){}
}

// ---------- 네트워크 ----------
const OPTS={debug:1,config:{iceServers:[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:global.stun.twilio.com:3478'}]}};
const makeCode=()=>Array.from({length:5},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[rnd(32)]).join('');
let peer=null,conns=new Map(),hostConn=null,netCode='',LOBBY={n:2,seats:[{an:'kitty',own:'host'},{an:'panda',own:''}],diff:0,nr:1},artRecv=0,artTotal=0;
function sendAll(m){conns.forEach(c=>{if(c.open)try{c.send(m)}catch(e){}})}
async function sendArt(c){const ids=Object.keys(ARTBLOB);try{c.send({t:'arthead',n:ids.length})}catch(e){return}
 for(const id of ids){if(!c.open)return;try{const ab=await ARTBLOB[id].arrayBuffer();c.send({t:'art',id,b:ab})}catch(e){}await sleep(12)}}
function hostOpen(){
 return new Promise(res=>{
  netCode=makeCode();MODE='host';ME='host';
  peer=new window.Peer(PREFIX+netCode,OPTS);let ok=false;
  peer.on('open',()=>{ok=true;res(true)});
  peer.on('error',e=>{if(e.type==='unavailable-id'){try{peer.destroy()}catch(x){}hostOpen().then(res)}else if(e.type!=='peer-unavailable'){toast('연결 오류: '+e.type);if(!ok)res(false)}});
  peer.on('connection',c=>{
   c.on('open',()=>{conns.set(c.peer,c);c.send({t:'lobby',l:LOBBY,code:netCode});if(S)c.send({t:'st',s:S});if(artReady)sendArt(c);renderLobby();toast('친구가 들어왔어요!')});
   c.on('data',m=>hostMsg(c.peer,m));
   c.on('close',()=>{conns.delete(c.peer);LOBBY.seats.forEach(s=>{if(s.own===c.peer)s.own=''});if(S){S.seats.forEach(s=>{if(s.own===c.peer)s.own=''});log('친구 연결이 끊겨 방장이 대신 조작합니다');commit()}pushLobby();renderLobby()});
   c.on('error',()=>{});
  });
  peer.on('disconnected',()=>{try{peer.reconnect()}catch(e){}});
  setTimeout(()=>{if(!ok)res(false)},15000);
 });
}
function hostMsg(pid,m){
 if(!m||typeof m!=='object')return;
 if(m.t==='claim'){const j=m.i;
  if(!S){const s=LOBBY.seats[j];if(s&&!s.own){LOBBY.seats.forEach(x=>{if(x.own===pid)x.own=''});s.own=pid}pushLobby();renderLobby()}
  else{const s=S.seats[j];if(s&&!s.own){S.seats.forEach(x=>{if(x.own===pid)x.own=''});s.own=pid;log(`${pname(j)} 자리에 친구가 들어왔다`);commit()}}return}
 if(m.t==='pickani'&&!S){const s=LOBBY.seats[m.i];if(s&&s.own===pid&&ANIMALS[m.an]&&!LOBBY.seats.some(x=>x!==s&&x.an===m.an)){s.an=m.an;pushLobby();renderLobby()}return}
 if(m.t==='act'&&S){const a=m.a;if(!a||typeof a!=='object')return;const seat=a.seat;if(S.seats[seat]&&S.seats[seat].own===pid)apply(seat,a)}
}
function pushLobby(){sendAll({t:'lobby',l:LOBBY,code:netCode})}
function joinRoom(code){
 return new Promise(res=>{
  netCode=code.toUpperCase();MODE='client';
  peer=new window.Peer(OPTS);let ok=false;
  peer.on('open',id=>{ME=id;hostConn=peer.connect(PREFIX+netCode,{reliable:true});
   hostConn.on('open',()=>{ok=true;res(true)});
   hostConn.on('data',clientMsg);
   hostConn.on('close',()=>toast('방장과 연결이 끊겼어요',4000));
   hostConn.on('error',()=>{if(!ok)res(false)});
  });
  peer.on('error',e=>{toast(e.type==='peer-unavailable'?'방을 찾을 수 없어요. 방장이 방을 열어 두었는지 확인하세요.':'연결 오류: '+e.type,4000);if(!ok)res(false)});
  peer.on('disconnected',()=>{try{peer.reconnect()}catch(e){}});
  setTimeout(()=>{if(!ok)res(false)},15000);
 });
}
function clientMsg(m){
 if(!m||typeof m!=='object')return;
 if(m.t==='lobby'){LOBBY=m.l;netCode=m.code||netCode;if(!S){show('lobby');renderLobby()}return}
 if(m.t==='arthead'){artTotal=m.n;artRecv=0;return}
 if(m.t==='art'){try{setArt(m.id,new Blob([m.b],{type:'image/jpeg'}));artRecv++;if(artRecv%15===0)toastOnce(`카드 그림 받는 중… ${Math.round(100*artRecv/artTotal)}%`);if(artRecv>=artTotal){artReady=true;toastOnce('카드 그림 도착!');idbPut(ARTBLOB).catch(()=>{});if(S){Object.keys(tileEls).forEach(k=>{tileEls[k].remove();delete tileEls[k]});Object.keys(tokEls).forEach(k=>{tokEls[k].remove();delete tokEls[k]});$('#fightM').dataset.sig='';render()}else renderLobby()}}catch(e){}return}
 if(m.t==='st'){const first=!S;S=m.s;if(first){setTimeout(()=>summaryModal(),600);lastFx=Math.max(0,S.fxn-2);setTimeout(()=>{const i=S.P.findIndex((p,j)=>mine(j));centerOn(S.P[i>=0?i:S.cur].room)},300)}render();return}
}
let tO=null;function toastOnce(t){let d=$('#tOnce');if(!d){d=document.createElement('div');d.id='tOnce';d.className='toast';document.body.appendChild(d)}d.textContent=t;clearTimeout(tO);tO=setTimeout(()=>d.remove(),1500)}
function shareLink(){return location.origin+location.pathname+'?room='+netCode}
function kakaoShare(){
 const link=shareLink();
 try{if(window.Kakao&&Kakao.isInitialized&&Kakao.isInitialized()){Kakao.Share.sendDefault({objectType:'feed',content:{title:'해피 리틀 던전 크롤러 — 같이 던전 탐험해요!',description:`방 코드 ${netCode} · 링크를 누르면 바로 입장해요`,imageUrl:location.origin+location.pathname+'og.jpg?v=1',imageWidth:1200,imageHeight:630,link:{mobileWebUrl:link,webUrl:link}},buttons:[{title:'바로 입장하기',link:{mobileWebUrl:link,webUrl:link}}]});return}}catch(e){}
 if(navigator.share)navigator.share({title:'던전 크롤러 초대',text:`던전 협동 보드게임 같이 해요! 방 코드 ${netCode}`,url:link}).catch(()=>copyText(link));else copyText(link);
}
function copyText(t){const ok=()=>toast('링크를 복사했어요! 카톡 대화창에 붙여넣으세요.');if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(ok).catch(fb);else fb();function fb(){const a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();try{document.execCommand('copy');ok()}catch(e){toast(t,6000)}a.remove()}}


function summaryHTML(){const NR=S?S.nr:(LOBBY.nr!==0);return `<div class="sum">
<div class="sumgoal"><b>🎯 목표</b> 던전을 탐험하며 아이템을 모으고, 보스 미터 6단계에 나타나는 <b>우주 고래</b>를 물리치면 모두 승리! 모든 동물이 쓰러지면 패배.</div>
<div class="sumh">한 라운드는 이렇게 돌아가요</div>
<div class="sumstep"><i>1</i><div><b>이동</b> — 순서대로 한 명씩. 옆 방으로 2칸까지 움직여요. <b>탐험</b>을 누르면 새 방 카드가 열리고 그 자리에서 멈춰요. 아이템 줍기·주기·사용도 이때!</div></div>
<div class="sumstep"><i>2</i><div><b>몬스터 이동</b> — ${NR?'<b>모든 몬스터가 동물을 쫓아와요.</b> 쫓을 번호가 없으면 가장 가까운 동물을 쫓아요.':'떠돌이는 D4 방향으로, <b>추적형</b>은 D4로 정한 동물을 쫓아와요.'}</div></div>
<div class="sumstep"><i>3</i><div><b>보스 이동</b> — 보스 미터 8단계부터 우주 고래가 매 라운드 방 하나를 부숴요.</div></div>
<div class="sumstep"><i>4</i><div><b>몬스터 소환</b> — ${NR?`소환 방마다 <b>소환 게이지</b>가 차고, 다 차면 1마리 (동물 1마리면 3라운드, 2마리 이상이면 2라운드마다)`:'빈 소환 방에서 동전 앞면이면 몬스터가 나와요.'}</div></div>${NR?`<div class="sumh">⭐ 새 규칙</div><ul class="sumtip"><li>한 방에 몬스터는 <b>최대 3마리</b>. 소환 방에 3마리가 차면 1마리가 밖으로 나와 쫓아와요</li><li>몬스터 <b>3마리 처치마다 레벨업</b> → 공격력 +1 또는 목숨 +1 (목숨 최대 3)</li><li>쓰러지면 <b>2라운드 뒤 시작 방에서 부활</b> (목숨 1) — 대신 보스 미터 +1</li><li>모두 동시에 쓰러지면 패배!</li></ul>`:''}
<div class="sumnote">⚔ 각 단계가 끝날 때마다, 동물과 적이 같은 방에 있으면 <b>전투</b>!</div>
<div class="sumh">전투 계산</div>
<div class="sumvs"><div class="e"><b>적 HP</b>${NR?'공격력 + 추가 동물 1마리당 공격력의 절반':'공격력 × 싸우는 동물 수'}<br>+ 지형 보너스<br>+ 특수 능력 + 주사위</div><div class="p"><b>우리 공격</b>동물 공격력 + 무기<br>+ 부적 주사위<br>(부적 없으면 D4)</div></div>
<div class="sumnote">우리 공격으로 적 HP를 0 아래로 깎으면 <b>승리</b> → 적이 사라지고 보상 아이템! 지면 모두 <b>목숨 1</b>을 잃고 시작 방으로. ${NR?'<b>동점이면 우리 승리!</b>':'동점이면 다시 굴려요.'}</div>
<div class="sumh">알아 두면 좋은 것</div>
<ul class="sumtip"><li>장비는 <b>무기 1 · 부적 1 · 1회용 아이템 3개</b>까지</li><li>같은 방에 모여 싸우면 공격이 합쳐져요</li><li>몬스터는 자기 지형(절벽·어둠·물·진흙)에서 더 세져요</li><li>탐험 카드의 <b style="color:#ff6b6b">!! 보스 경보 !!</b>가 나오면 보스 미터가 올라가요</li><li>카드를 누르면 자세한 한글 설명이 나와요</li></ul>
<div class="mrow"><button class="glossbtn" onclick="glossModal()">📘 용어 사전 보기</button></div>
</div>`}
function summaryModal(onOk){modal(`<h2>📖 게임 방법 한눈에 보기</h2>${summaryHTML()}<div class="mrow"><button class="bG big" id="sumOk">알겠어요, 시작!</button></div>`);$('#sumOk').onclick=()=>{closeModal();onOk&&onOk()}}


const GLOSS=[['라운드','모두 한 번씩 이동 → 몬스터 이동 → 보스 이동 → 몬스터 소환까지가 한 바퀴예요.'],
['D4 · D6 · D10 · D20','숫자가 1~4, 1~6, 1~10, 1~20까지 나오는 주사위예요. 2D6은 D6 두 개, 3D6은 세 개를 굴려 더해요.'],
['목숨 ♥','0이 되면 쓰러져요. 쓰러진 동물의 물건은 그 방에 떨어져요.'],
['공격력 ⚔','전투 때 주사위에 더하는 기본 공격 숫자예요. 무기를 들면 올라가요.'],
['적 HP','전투에서 적 카드 아래 빨간 게이지예요. 몬스터 공격력 × 싸우는 동물 수(새 규칙: 추가 동물 1마리당 공격력의 절반만 더해요) + 지형 보너스 + 특수 능력 + 적 주사위로 정해져요.'],
['우리 공격','싸우는 동물들의 공격력 + 무기 + 주사위를 모두 더한 숫자. 이만큼 적 HP를 깎아요. HP를 0 아래로 만들면 승리!'],
['이동력','내 차례에 움직일 수 있는 칸 수예요. 모든 동물은 2칸이에요.'],
['탐험','아직 아무것도 없는 곳으로 가서 새 방 카드를 뒤집는 것이에요. 탐험하면 그 자리에서 멈춰요.'],
['지형','절벽 · 어둠(연기 방) · 물 · 진흙 방. 그 지형을 좋아하는 몬스터는 거기서 더 세져요(지형 보너스).'],
['떠돌이 몬스터','몬스터 이동 때 D4 하나를 굴려, 방에 적힌 그 숫자 쪽으로 다 같이 움직여요.'],
['추적형 몬스터','각자 D4를 굴려 나온 순서 번호의 동물을 1칸씩 쫓아와요. (아홀로틀은 안 쫓아와요)'],
['시작 방','몬스터가 들어올 수 없는 안전한 곳이에요. 전투에서 지면 여기로 돌아와요.'],
['소환 방','붉은 구멍이 있는 방. 아무도 없으면 동전을 던져 앞면일 때 몬스터가 나와요.'],
['보스 미터','탐험 카드에서 "!! 보스 경보 !!"가 나오면 1칸 올라가요. 6칸에 보스 방이 생기고, 8칸부터 보스가 방을 부숴요.'],
['무기 · 부적','무기는 공격력을 올려 주고, 부적은 굴리는 주사위를 바꿔 줘요(기본 D4 → D6, D10…).'],
['1회용 아이템','한 번 쓰면 없어지는 아이템. 전투용(번개·조작된 주사위 등)과 이동용(워프·쌍안경 등)이 있어요. 3개까지 들 수 있어요.'],
['소환 게이지','(새 규칙) 소환 방 위의 ●○ 표시. 라운드마다 1칸씩 차고, 다 차면 몬스터 1마리가 나와요. 동물이 소환 방에 서 있으면 멈춰요.'],
['레벨업','(새 규칙) 전투에서 몬스터를 3마리 처치할 때마다 레벨이 올라요. 공격력 +1 또는 목숨 +1을 골라요.'],
['부활','(새 규칙) 쓰러진 동물은 2라운드 뒤 시작 방에서 목숨 1개로 돌아와요. 대신 보스 미터가 1칸 올라가요.'],
['갈림 방','점선 대각선 벽으로 나뉜 두 칸짜리 방이에요. 두 칸은 서로 다른 방이라, 벽 너머에 몬스터가 있어도 싸우지 않아요. 각 칸은 자기 쪽 출구로만 드나들어요.'],
['갇힘','슬라임 함정 방에 들어가면 다음 차례에 움직일 수 없어요.'],
['전투에 묶임','몬스터와 같은 방에 들어가면 더 못 움직이고, 단계가 끝나면 전투해요. 동료가 같은 방에 오면 함께 싸워요.']];
function glossHTML(){return `<div class="gloss">${GLOSS.map(([k,v])=>`<div><b>${k}</b><span>${v}</span></div>`).join('')}</div>`}
function glossModal(){modal(`<h2>📘 용어 사전</h2>${glossHTML()}<div class="mrow"><button onclick="closeModal()">닫기</button></div>`)}

// ---------- 대기실 ----------
const AKEYS=Object.keys(ANIMALS);let AW=80;
function renderLobby(){AW=Math.floor((Math.min(window.innerWidth,520)-24-20-26)/4);
 const host=MODE!=='client';
 $('#lCode').textContent=MODE==='solo'?'혼자 하기':netCode;
 $('#lInvite').innerHTML=MODE==='host'?`<div class="row"><button class="bK" id="lKakao">카카오톡으로 초대 보내기</button><button id="lCopy">링크 복사</button></div><p class="small">친구는 링크만 누르면 바로 들어와요. 빈 자리는 방장이 대신 조작해요. 들어온 친구 ${conns.size}명</p>`:MODE==='client'?`<p class="small">방장이 게임을 시작하면 바로 시작돼요. 원하는 자리를 고르세요.</p>${artReady?'':'<p class="small">카드 그림을 받는 중…</p>'}`:`<p class="small">한 폰으로 여러 동물을 번갈아 조작해요. 혼자 해도 되고, 친구와 폰을 넘겨 가며 해도 돼요.</p>`;
 if($('#lKakao')){$('#lKakao').onclick=kakaoShare;$('#lCopy').onclick=()=>copyText(shareLink())}
 $('#lRules').innerHTML=`<details class="ldet" ${renderLobby.closed?'':'open'}><summary>📖 게임 방법 요약 (시작 전에 꼭 읽어 보세요)</summary>${summaryHTML()}</details>`;$('#lRules details').ontoggle=e=>{renderLobby.closed=!e.target.open};
 $('#lOpt').innerHTML=host?`<span>인원</span><button id="nM">－</button><b style="font-size:20px">${LOBBY.n}</b><button id="nP">＋</button><span style="margin-left:8px">난이도</span><select id="dSel"><option value="0">원작 그대로</option><option value="1">순한맛 (보스 능력 절반)</option></select><span style="margin-left:8px">규칙</span><select id="rSel"><option value="1">새 규칙 (추천)</option><option value="0">원작 규칙</option></select>`:`<span>인원 ${LOBBY.n}명 · ${LOBBY.diff?'순한맛':'원작 그대로'} · ${LOBBY.nr===0?'원작 규칙':'새 규칙'}</span>`;
 if(host){$('#dSel').value=LOBBY.diff;$('#dSel').onchange=e=>{LOBBY.diff=+e.target.value;pushLobby()};$('#rSel').value=LOBBY.nr===0?'0':'1';$('#rSel').onchange=e=>{LOBBY.nr=+e.target.value;pushLobby();renderLobby()};
  $('#nM').onclick=()=>{if(LOBBY.n>1){LOBBY.n--;LOBBY.seats.length=LOBBY.n;pushLobby();renderLobby()}};
  $('#nP').onclick=()=>{if(LOBBY.n<4){LOBBY.n++;const free=AKEYS.find(k=>!LOBBY.seats.some(s=>s.an===k));LOBBY.seats.push({an:free,own:''});pushLobby();renderLobby()}}}
 $('#seats').innerHTML=LOBBY.seats.map((s,i)=>{
  const meS=MODE==='client'?s.own===ME:(s.own==='host'||!s.own);const who=s.own==='host'?'방장':s.own?(s.own===ME?'나':'친구'):'비어 있음 (방장이 조작)';
  const canPick=meS;
  return `<div class="seat ${s.own===ME||(!s.own&&MODE!=='client')||s.own==='host'&&MODE!=='client'?'me':''}"><h3><span>${i+1}번 자리 · ${esc(ANIMALS[s.an].n)}</span><span class="small">${who}</span></h3>
  ${MODE==='client'&&!s.own?`<button class="bG" data-claim="${i}" style="width:100%;margin-bottom:6px">이 자리로 할래요</button>`:''}
  <div class="anis">${AKEYS.map(k=>{const tk=LOBBY.seats.some((x,j)=>j!==i&&x.an===k);return `<button class="ani ${s.an===k?'sel':''} ${tk?'taken':''}" data-seat="${i}" data-an="${k}" ${canPick&&!tk?'':'disabled'}>${kc('a_'+k,AW,{mini:1})}</button>`}).join('')}</div>
  <p class="small" style="margin:5px 0 0">${esc(ANIMALS[s.an].ab)}: ${esc(ANIMALS[s.an].tx)}</p></div>`}).join('');
 $$('[data-claim]').forEach(b=>b.onclick=()=>hostConn&&hostConn.send({t:'claim',i:+b.dataset.claim}));
 $$('.ani[data-an]').forEach(b=>b.onclick=()=>{const i=+b.dataset.seat,an=b.dataset.an;sfx('click');if(MODE==='client')hostConn.send({t:'pickani',i,an});else{LOBBY.seats[i].an=an;pushLobby();renderLobby()}});
 $('#lFoot').innerHTML=host?`<button class="big bG" id="lStart">게임 시작!</button>`:`<div class="wait">⏳ 방장이 시작하기를 기다리는 중…</div>`;
 if($('#lStart'))$('#lStart').onclick=hostStart;
}
$('#lBack').onclick=()=>{if(peer)try{peer.destroy()}catch(e){}location.href=location.pathname};
async function hostStart(){
 if(!artReady){toast('먼저 카드 자료(PDF)를 불러와 주세요');return}
 if(!hostStart.ok){summaryModal(()=>{hostStart.ok=1;hostStart()});return}hostStart.ok=0;
 render.overShown=0;newGame(LOBBY.seats.map(s=>({an:s.an,own:s.own})),LOBBY.diff,LOBBY.nr===0?0:1);
 show('game');view={x:CS/2,y:CS/2,z:window.innerWidth<500?.8:1};applyView();startBgm();
 await setupGame();
}

// ---------- 타이틀 ----------
$('#bSolo').onclick=()=>{if(!artReady){toast('먼저 카드 자료(PDF)를 불러와 주세요');return}MODE='solo';LOBBY={n:1,seats:[{an:'kitty',own:'host'}],diff:0,nr:1};sfx('click');show('lobby');renderLobby();startBgm()};
$('#bHost').onclick=async()=>{if(!artReady){toast('먼저 카드 자료(PDF)를 불러와 주세요');return}sfx('click');toast('방을 여는 중…');const ok=await hostOpen();if(!ok){toast('방을 열지 못했어요. 인터넷 연결을 확인해 주세요.');return}LOBBY={n:2,seats:[{an:'kitty',own:'host'},{an:'panda',own:''}],diff:0,nr:1};show('lobby');renderLobby();startBgm()};
$('#bJoin').onclick=()=>doJoin($('#codeIn').value.trim());
async function doJoin(code){if(code.length<5){toast('방 코드 5글자를 넣어 주세요');return}toast('방에 들어가는 중…');const ok=await joinRoom(code);if(!ok){toast('입장하지 못했어요. 방 코드를 확인해 주세요.',4000);return}startBgm()}
$('#bRules').onclick=rulesModal;$('#gMenu').onclick=menuModal;
$('#gGl').onclick=glossModal;$('#gLog').onclick=()=>modal(`<h2>게임 기록</h2><div class="loglist">${S.log.slice().reverse().map(t=>`<div>${esc(t)}</div>`).join('')}</div><div class="mrow"><button onclick="closeModal()">닫기</button></div>`);
$('#bSnd').onclick=sndModal;
function sndModal(){modal(`<h2>소리 설정</h2>
<h3>배경음</h3><div class="bgms">${BGM_NAMES.map((n,k)=>`<button data-bg="${k}" class="${k===BGT?'bY':''}">${k?n:'끄기'}</button>`).join('')}</div>
<p>배경음 볼륨 <b id="vBt">${Math.round(BGV*100)}</b><input type="range" id="vB" min="0" max="1" step="0.05" value="${BGV}" class="rng"></p>
<h3>효과음</h3><p>효과음 볼륨 <b id="vSt">${Math.round(VOL*100)}</b><input type="range" id="vS" min="0" max="1" step="0.05" value="${VOL}" class="rng"></p>
<div class="mrow"><button class="bY" id="sPick" style="flex:1 1 100%">🎵 효과음 하나씩 고르기</button></div><div class="mrow"><button id="sTest">효과음 들어보기</button><button onclick="closeModal()">닫기</button></div>`);
 $$('[data-bg]').forEach(b=>b.onclick=()=>{BGT=+b.dataset.bg;localStorage.hl_bgt=BGT;startBgm();$$('[data-bg]').forEach(x=>x.classList.toggle('bY',+x.dataset.bg===BGT))});
 $('#vS').oninput=e=>{VOL=+e.target.value;localStorage.hl_vol=VOL;$('#vSt').textContent=Math.round(VOL*100)};$('#vS').onchange=()=>sfx('dice');
 $('#vB').oninput=e=>{BGV=+e.target.value;localStorage.hl_bgv=BGV;$('#vBt').textContent=Math.round(BGV*100);startBgm()};
 $('#sPick').onclick=sndPickModal;
 $('#sTest').onclick=()=>{const l=['flip','fight','dice2','pickw','fwin'];l.forEach((n,k)=>setTimeout(()=>sfx(n),k*450))}}
function previewSnd(k,v){const d=SFX[k];const file=v>1?'alt/'+k+'_'+v:(k==='hit'?'hitblade':d&&d[3]?d[3][0]:k);acInit();const buf=getBuf(file);
 if(AC&&buf){const src=AC.createBufferSource();src.buffer=buf;const g=AC.createGain();g.gain.value=VOL*(d?d[0]:.8);src.connect(g);g.connect(MASTER);src.start();return}
 try{const a=new Audio('snd/'+file+'.mp3');a.volume=Math.min(1,VOL);a.play().catch(()=>{})}catch(e){}}
function sndPickModal(){
 if(!SNDMENU){toast('효과음 목록을 불러오는 중이에요. 잠시 후 다시 눌러 주세요');return}
 modal(`<h2>🎵 효과음 고르기</h2><p class="small">번호를 누르면 소리를 들어 보고 바로 그 소리로 바뀌어요. 1번이 기본이고, 모두 보내 주신 효과음 파일로 만들었어요.</p><div class="spick">${Object.entries(SNDMENU).map(([k,[lab,n]])=>`<div class="sprow"><span>${esc(lab)}</span><div>${Array.from({length:n},(_,i)=>`<button data-sk="${k}" data-sv="${i+1}" class="${selOf(k)===i+1?'bY':''}">${i+1}</button>`).join('')}</div></div>`).join('')}</div><div class="mrow"><button id="spReset">모두 기본으로</button><button onclick="closeModal()">닫기</button></div>`);
 $$('[data-sk]').forEach(b=>b.onclick=e=>{e.stopPropagation();const k=b.dataset.sk,v=+b.dataset.sv;SNDSEL[k]=v;localStorage.hl_sndsel=JSON.stringify(SNDSEL);$$(`[data-sk="${k}"]`).forEach(x=>x.classList.toggle('bY',+x.dataset.sv===v));previewSnd(k,v)});
 $('#spReset').onclick=()=>{SNDSEL={};localStorage.hl_sndsel='{}';sndPickModal()};
}
function menuModal(){modal(`<h2>메뉴</h2><div class="mrow" style="flex-direction:column">${MODE==='host'?'<button class="bK" id="mInv">친구 초대 (카톡)</button>':''}${MODE==='client'?S.seats.map((s,i)=>!s.own?`<button data-cl="${i}">${esc(pname(i))} 자리 맡기</button>`:'').join(''):''}<button id="mRules">게임 방법</button><button id="mSnd">소리 설정</button><button class="bR" id="mQuit">처음 화면으로</button><button onclick="closeModal()">닫기</button></div>`);
 if($('#mInv'))$('#mInv').onclick=kakaoShare;$('#mRules').onclick=rulesModal;$('#mSnd').onclick=sndModal;$('#mQuit').onclick=()=>{if(confirmQuit())location.href=location.pathname};
 $$('[data-cl]').forEach(b=>b.onclick=()=>{hostConn.send({t:'claim',i:+b.dataset.cl});closeModal()})}
function confirmQuit(){return MODE==='client'||window.confirm('게임을 그만둘까요? (혼자 하기는 이어하기로 다시 불러올 수 있어요)')}
function rulesModal(){modal(`<h2>📖 게임 방법</h2>${summaryHTML()}<h3>📘 용어 사전</h3>${glossHTML()}<h3>자세한 규칙</h3>
<p>귀여운 동물이 되어 지하 던전을 탐험하고, 아이템을 모아 <b>보스(우주 고래)</b>를 물리치면 모두 승리! 모든 동물이 쓰러지면 패배예요.</p>
<h3>1. 이동 단계 (순서대로 한 명씩)</h3><p>이동력만큼 옆 방으로 움직여요. <b>탐험</b>을 누르면 새 방 카드를 뒤집어 놓고, 그 자리에서 멈춰요. 몬스터가 있는 방에 들어가면 전투에 묶여요. 아이템 줍기·내려놓기·동료에게 주기·아이템 사용도 이때 해요.</p>
<h3>2. 몬스터 이동</h3><p>떠돌이 몬스터는 D4 하나를 굴려, 지금 방의 그 숫자 방향으로 함께 움직여요. <b>추적형</b>은 각자 D4를 굴려 그 순서 번호의 동물을 쫓아가요. 몬스터는 시작 방·보스 방·아직 없는 방으로는 못 가요.</p>
<h3>3. 보스 이동</h3><p>보스 미터 8단계부터 우주 고래가 매 라운드 방 하나를 부숴요.</p>
<h3>4. 몬스터 소환</h3><p>소환 방에 아무도 없으면 동전을 던져 앞면이면 몬스터가 나와요.</p>
<h3>전투 (각 단계가 끝날 때마다)</h3><p><b>적 HP</b> = 공격력×싸우는 동물 수 + 지형 보너스 + 특수 능력 + 주사위<br><b>우리 공격</b> = 동물 공격력 + 무기 + 부적 주사위 (기본 D4)<br>우리 공격이 적 HP보다 크면 승리, 적이 사라지고 보상 아이템이 떨어져요. 지면 모두 목숨 1을 잃고 시작 방으로! 동점이면 다시 굴려요.</p>
<h3>보스 미터</h3><p>'!! 보스 경보 !!' 카드가 나오면 올라가요. 2·4·7단계 소환 방 추가, 3단계 중급, 5단계 상급 몬스터, 6단계 보스 방 등장, 8단계 보스가 움직여요.</p>
<h3>장비</h3><p>무기 1개(쌍검 부적이면 2개), 부적 1개, 1회용 아이템 3개(강아지 4개, 무한 가방 6개)까지 들 수 있어요. 카드를 누르면 한글 설명이 나와요.</p>
<p class="small">※ 인쇄용 자료에 보스 카드는 '우주 고래' 1장만 있어서 보스는 우주 고래 1마리로 진행해요. 추적형 몬스터의 이동 칸 수는 카드에 적혀 있지 않아 1칸으로 했어요.</p>
<div class="mrow"><button onclick="closeModal()">닫기</button></div>`)}

// ---------- 시작 ----------
(async function boot(){
 setTimeout(()=>{if(Dice3D.canGL())Dice3D.warm().catch(()=>{})},1200);
 await loadCachedArt();renderArtBox();
 const q=new URLSearchParams(location.search).get('room');
 if(q){$('#codeIn').value=q;doJoin(q)}
 else{try{const sv=JSON.parse(localStorage.hl_save||'null');if(sv&&sv.S&&!sv.S.over&&Date.now()-sv.at<3*864e5&&sv.S.seats.every(s=>s.own==='host'||!s.own)){
  const b=document.createElement('button');b.className='big';b.textContent='이어서 하기 ('+sv.S.round+'라운드)';$('.tbox').insertBefore(b,$('#bSolo'));
  b.onclick=()=>{if(!artReady){toast('먼저 카드 자료(PDF)를 불러와 주세요');return}MODE='solo';S=sv.S;S.busy=false;repairRooms();LOBBY=sv.LOBBY;show('game');lastFx=S.fxn;view={x:CS/2,y:CS/2,z:.9};applyView();startBgm();
   if(S.ph==='fight'&&!S.fight)S.ph='move';if(S.fight&&['mwait','mroll'].includes(S.fight.stage))enemyRoll();if(S.fight&&S.fight.res){S.fight=null;nextFight()}else if(['mmove','bmove','spawn'].includes(S.ph))goPhase(S.ph);commit();centerOn(S.P[S.cur].room)}}}catch(e){}}
})();
window.__hl={get S(){return S},apply,send,importPdf,get artReady(){return artReady},ART,commit,fightTotals,edges};
