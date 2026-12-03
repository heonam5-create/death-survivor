// ===== 한글 카드 그래픽 (PDF 원본 그림 + 한글 글자) =====
'use strict';
const TIER_KO={L:'하급',M:'중급',H:'상급'};
const EXPL_TX={loot:'아이템 3개를 만든다',collapse:'아이템 1개를 놓는다.<br>3번 지나가면 무너진다',trap:'들어온 동물은<br>한 차례 갇힌다',spawn:'몬스터가 소환되는 방'};
function kcText(id){
 if(id.startsWith('c_e_')){const [,,k,m]=id.split('_');const R=ROOMK[k];
  return {t:'x',title:R.n,sub:'탐험 카드',body:(EXPL_TX[k]?`<span>${EXPL_TX[k]}</span>`:'')+(m?`<b class="${m==='BA'?'ba':''}">${MOD_KO[m]}</b>`:'')}}
 if(id.startsWith('c_')){const k=id.slice(2);
  if(ITEMS[k]){const d=ITEMS[k];return {t:'i',title:d.n,sub:d.c==='w'?'무기':d.c==='c'?'부적':'아이템',body:esc(d.tx)}}
  if(MONS[k]){const M=MONS[k];const ab=(M.tx||'').replace(/^추적형\.\s*/,'');
   return {t:'m',title:M.n,sub:'몬스터 - '+TIER_KO[M.tier],type:'타입: '+(M.ty.length?M.ty.map(x=>TERR_KO[x]).join('/')+' +'+M.tb:'???'),atk:M.atk,die:M.dice.length>1&&M.dice.every(d=>d===M.dice[0])?M.dice.length+'D'+M.dice[0]:'D'+M.dice[0],
    body:(M.ch?'<b>추적형</b>':'')+(ab?`<span>${esc(ab)}</span>`:'')+`<span>보상: ${M.loot[0]}${M.loot[1]!==M.loot[0]?'('+M.loot[1]+')':''}</span>`}}}
 if(id.startsWith('a_')){const a=ANIMALS[id.slice(2)];return {t:'a',title:a.n,sub:a.type,hp:a.hp,atk:a.atk,mv:a.mv,body:`<b>${esc(a.ab)}</b><span>${esc(a.tx)}</span>`}}
 if(id==='whale')return {t:'w',title:BOSS.n,sub:'보스',hp:BOSS.hp,atk:BOSS.atk,mv:0,body:'<span>싸우는 인원 1명마다 공격력 +10</span><span>매 라운드 방 하나를 부숴 못 지나가게 한다</span><span>부순 방 1개마다 공격력 +1</span>'};
 if(id.startsWith('b_'))return {t:'b',label:{b_item:'아이템',b_expl:'탐험',b_mon:'몬스터'}[id]};
 if(id==='meter')return {t:'me'};
 return null;
}
// w: 카드 너비(px), opt.mini: 작은 카드(제목만)
function kc(id,w,opt={}){
 const T=kcText(id);const bg=A(id);const ratio=id.startsWith('a_')?324/252:id==='whale'?328/270:id==='meter'?558/432:252/180;
 const st=`--w:${w}px;width:${w}px;height:${Math.round(w*ratio)}px;background-image:${bg}`;
 const cls='kc k'+(T?T.t:'') +(opt.mini||w<70?' mini':'')+(opt.cls?' '+opt.cls:'');
 const at=opt.attr||'';
 if(!T)return `<div class="${cls}" style="${st}" ${at}></div>`;
 if(T.t==='b')return `<div class="${cls}" style="${st}" ${at}><div class="kb">${T.label}</div></div>`;
 if(T.t==='me'){const lv=opt.lv||(typeof S!=='undefined'&&S?S.meter:1);
  return `<div class="${cls}" style="${st}" ${at}><div class="kt">보스 미터</div><div class="kml">${METER_KO.slice(1).map((t,k)=>`<div class="${k+1===lv?'on':k+1<lv?'past':''}"><i>${k+1}</i>${t.slice(3)}</div>`).join('')}</div></div>`}
 let h=`<div class="kt">${esc(T.title)}</div><div class="ks">${esc(T.sub)}</div>`;
 if(T.t==='i'||T.t==='x')h+=`<div class="kbody">${T.body}</div>`;
 if(T.t==='m')h+=`<div class="ktype">${esc(T.type)}</div><div class="katk">${T.atk}</div><div class="kdie">${T.die}</div><div class="kbody">${T.body}</div>`;
 if(T.t==='a'||T.t==='w')h+=`<div class="kn n1">${T.hp}</div><div class="kn n2">${T.atk}</div><div class="kn n3">${T.mv}</div><div class="kbody">${T.body}</div>`;
 return `<div class="${cls}" style="${st}" ${at}>${h}</div>`;
}
