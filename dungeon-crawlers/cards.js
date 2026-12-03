// ===== 한글 카드 그래픽 (카드 틀: Mechanized Magic CC0 / 그림: HLDC PDF) =====
'use strict';
const TIER_KO={L:'하급',M:'중급',H:'상급'};
const EXPL_TX={loot:'아이템 3개를 만든다',collapse:'아이템 1개를 놓는다. 3번 지나가면 무너진다',trap:'들어온 동물은 한 차례 갇힌다',spawn:'몬스터가 소환되는 방'};
const KR=900/650; // 카드 세로/가로 비율
const ART_CROP={item:[.5,.315,.6,1.4],mon:[.5,.305,.58,1.4],ani:[.5,.30,.62,324/252],boss:[.5,.33,.62,328/270]};
function kcText(id){
 if(id.startsWith('c_e_')){const [,,k,m]=id.split('_');const R=ROOMK[k];
  return {t:'x',body:'b_green',gem:1,crop:'item',title:R.n,sub:R.terr?TERR_KO[R.terr]+' 지형':'탐험 카드',text:(EXPL_TX[k]?`<span>${EXPL_TX[k]}</span>`:'')+(m?`<b class="${m==='BA'?'ba':''}">${MOD_KO[m]}</b>`:'')+(!m&&!EXPL_TX[k]?'<span class="dim">특별한 일 없음</span>':'')}}
 if(id.startsWith('c_')){const k=id.slice(2);
  if(ITEMS[k]){const d=ITEMS[k];return {t:'i',body:d.c==='w'?'b_white':d.c==='c'?'b_purple':'b_gold',gem:d.c==='w'?6:d.c==='c'?5:4,crop:'item',title:d.n,sub:d.c==='w'?'무기':d.c==='c'?'부적':'1회용 아이템',text:`<span>${esc(d.tx)}</span>`}}
  if(MONS[k]){const M=MONS[k];const ab=(M.tx||'').replace(/^추적형\.\s*/,'');
   const die=M.dice.length>1&&M.dice.every(d=>d===M.dice[0])?M.dice.length+'D'+M.dice[0]:'D'+M.dice[0];
   return {t:'m',tier:M.tier,body:'b_purple',gem:M.tier==='L'?1:M.tier==='M'?2:3,crop:'mon',title:M.n,sub:'몬스터 · '+TIER_KO[M.tier],red:M.atk,green:die,
    text:`<b>${M.ty.length?M.ty.map(x=>TERR_KO[x]).join('·')+' 지형 +'+M.tb:'유리한 지형 없음'}</b>`+(M.ch?'<b class="ch">추적형</b>':'')+(ab?`<span>${esc(ab)}</span>`:'')+`<span class="rw">보상 아이템 ${M.loot[0]}${M.loot[1]!==M.loot[0]?' (유리한 지형 '+M.loot[1]+')':''}</span>`}}}
 if(id.startsWith('a_')){const a=ANIMALS[id.slice(2)];return {t:'a',body:'b_green',gem:7,crop:'ani',title:a.n,sub:`${a.type} · 이동 ${a.mv}`,red:a.atk,green:a.hp,text:`<b>${esc(a.ab)}</b><span>${esc(a.tx)}</span>`}}
 if(id==='whale')return {t:'w',body:'b_purple',gem:8,crop:'boss',title:BOSS.n,sub:'보스 · 이동 0',red:BOSS.atk,green:BOSS.hp,text:'<span>싸우는 인원 1명마다 공격력 +10</span><span>매 라운드 방 하나를 부순다</span><span>부순 방 1개마다 공격력 +1</span>'};
 if(id.startsWith('b_'))return {t:'b',img:{b_item:'back_item',b_expl:'back_expl',b_mon:'back_mon'}[id],label:{b_item:'아이템',b_expl:'탐험',b_mon:'몬스터'}[id]};
 if(id==='meter')return {t:'me',body:'b_purple'};
 return null;
}
function artStyle(id,crop,D){
 const [cx,cy,side,ratio]=ART_CROP[crop];const rw=D/side,rh=rw*ratio;
 return `background-image:${A(id)};background-size:${rw.toFixed(1)}px ${rh.toFixed(1)}px;background-position:${(D/2-cx*rw).toFixed(1)}px ${(D/2-cy*rh).toFixed(1)}px`;
}
// w: 카드 너비(px), opt.mini: 작은 카드
function kc(id,w,opt={}){
 const T=kcText(id);const h=Math.round(w*KR);const mini=opt.mini||w<76;
 const at=opt.attr||'';const base=`--w:${w}px;width:${w}px;height:${h}px`;
 if(!T)return `<div class="kc" style="${base};background-image:${A(id)}" ${at}></div>`;
 const cls=`kc k${T.t}${mini?' mini':''}${T.tier?' t'+T.tier:''}${opt.cls?' '+opt.cls:''}`;
 if(T.t==='b')return `<div class="${cls}" style="${base}" ${at}><div class="kbg" style="background-image:url(ui/${T.img}.webp)"></div><div class="kblab">${T.label}</div></div>`;
 if(T.t==='me'){const lv=opt.lv||(typeof S!=='undefined'&&S?S.meter:1);
  return `<div class="${cls}" style="${base}" ${at}><div class="kbg" style="background-image:url(ui/${T.body}.webp)"></div><div class="kmt">보스 미터</div><div class="kml">${METER_KO.slice(1).map((t,k)=>`<div class="${k+1===lv?'on':k+1<lv?'past':''}"><i>${k+1}</i>${t.slice(3)}</div>`).join('')}</div></div>`}
 const D=Math.round(w*(mini?.66:.54));const st=`${base};--d:${D}px`;
 let s=`<div class="kbg" style="background-image:url(ui/${T.body}.webp)"></div>`;
 s+=`<div class="kart" style="${artStyle(id,T.crop,D)}"></div><div class="kring"></div>`;
 if(mini)return `<div class="${cls}" style="${st}" ${at}>${s}<div class="kname">${esc(T.title)}</div></div>`;
 s+=`<div class="krib"></div><div class="ktitle">${esc(T.title)}</div><div class="kgem" style="background-image:url(ui/gem${T.gem}.webp)"></div>`;
 s+=`<div class="kbox"></div><div class="ktext">${T.text}</div><div class="kplate"></div><div class="ksub">${esc(T.sub)}</div>`;
 if(T.red!=null)s+=`<div class="khex r"><b>${T.red}</b><i>공격</i></div><div class="khex g"><b>${T.green}</b><i>${T.t==='m'?'주사위':'목숨'}</i></div>`;
 return `<div class="${cls}" style="${st}" ${at}>${s}</div>`;
}
