// ===== 화면 · 연출 · 진행 =====
'use strict';
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PCOL = ['#f0c75e', '#7fc8f8', '#f59ab0', '#9be08a'];
const UIM = n => 'img/ui/' + n + '.webp';
const ico = (n, cls) => `<img class="ico ${cls || ''}" src="${UIM(n)}" alt="">`;
function rid(n) { const a = 'abcdefghijkmnopqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < (n || 10); i++) s += a[(Math.random() * a.length) | 0]; return s; }
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }

const G = {
  mode: null, st: null, me: lsGet('rg_id', ''), name: lsGet('rg_name', ''), room: null, code: '', b: -1, lobby: null,
  busy: false, q: [], lastFx: 0, sel: [], selKey: '', seen: {}, signals: {}, sigKey: '', sort: lsGet('rg_sort', 'suit'),
  aiTimer: null, aiKey: '', enemyShown: null, prevHand: [], prevTurnKey: '', netOk: true, joinTimer: null, cfg: null, endShown: ''
};
if (!G.me) { G.me = 'u' + rid(9); lsSet('rg_id', G.me); }
if (!G.name) { G.name = '모험가' + (10 + ((Math.random() * 89) | 0)); }

// ---------- 공통 UI ----------
function toast(m) { const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = m; $('#app').appendChild(t); setTimeout(() => t.remove(), 2700); }
function sheet(html, opt) {
  opt = opt || {};
  const p = $('#panel'); p.className = 'panel' + (opt.center ? ' center' : ''); p.innerHTML = html; p.scrollTop = 0;
  $('#sheet').classList.add('on'); G.sheetLock = !!opt.lock;
  $$('[data-close]', p).forEach(b => b.onclick = () => { SFX.play('tap'); closeSheet(); });
  if (opt.onOpen) opt.onOpen(p);
}
function closeSheet() { $('#sheet').classList.remove('on'); $('#panel').innerHTML = ''; G.sheetLock = false; }
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet' && !G.sheetLock) closeSheet(); });
function show(id) { $$('.screen').forEach(s => s.classList.toggle('on', s.id === id)); }
function confirmSheet(msg, yes, no, onYes) {
  sheet(`<h2>잠깐만요</h2><p>${msg}</p><div class="row" style="margin-top:12px"><button class="btn" data-close>${no || '취소'}</button><button class="btn red" id="cfy">${yes || '확인'}</button></div>`, { center: true, onOpen: p => { $('#cfy', p).onclick = () => { closeSheet(); onYes(); }; } });
}

function cardHTML(id, o) {
  o = o || {};
  if (o.back || !id) return `<div class="card back ${o.cls || ''}" ${o.attr || ''}><div class="crest">♛</div></div>`;
  const s = cSuit(id), col = s ? SUIT[s].color : '#7a9a3a', r = cRank(id);
  const v = isJester(id) ? '광대' : (r === 'A' ? '1' : ROYAL[r] ? cVal(id) : r);
  const sy = s ? SUIT[s].sym : '';
  const cls = (isRoyal(id) ? ' royal' : '') + (isJester(id) ? ' jester' : '') + ' ' + (o.cls || '');
  return `<div class="card${cls}" data-id="${id}" style="--sc:${col};${o.style || ''}" ${o.attr || ''}><div class="art" style="background-image:url(${cImg(id)})"></div>` +
    (o.nobadge ? '' : `<div class="bd">${v}<i>${sy}</i></div>`) + (o.noname ? '' : `<div class="nm">${esc(cName(id))}</div>`) + `</div>`;
}

// ---------- 타이틀 ----------
function renderTitle() {
  const hasLocal = !!loadLocal();
  const hasRoom = (() => { try { return JSON.parse(sessionStorage.getItem('rg_room') || 'null'); } catch (e) { return null; } })();
  $('#title').innerHTML = `
    <div class="logo-cards">${['KS', 'KH', 'KD', 'KC'].map((k, i) => cardHTML(k, { cls: 'shine', noname: true, style: `margin-left:${(i - 1.5) * 52 - 43}px;transform:rotate(${(i - 1.5) * 12}deg) translateY(${Math.abs(i - 1.5) * 8}px);animation-delay:${i * .4}s` })).join('')}</div>
    <div class="ribbon"><h1 class="logo serif">레지사이드</h1></div>
    <p class="sub">타락한 열두 왕족을 함께 무너뜨려라!<br>1~4명 협동 카드게임 · 한글판</p>
    <div class="menu">
      ${hasLocal ? '<button class="btn pri" id="bCont">▶ 이어하기</button>' : ''}
      ${hasRoom ? '<button class="btn pri" id="bRe">🔗 진행 중인 방으로 돌아가기</button>' : ''}
      <button class="btn ${hasLocal || hasRoom ? '' : 'pri'}" id="bAI">🤝 AI 동료와 함께 <small>2~4인</small></button>
      <button class="btn" id="bOn">💬 친구와 온라인 <small>카카오톡 초대</small></button>
      <button class="btn" id="bSolo">🗡 혼자 도전 <small>공식 1인 규칙</small></button>
      <button class="btn ghost" id="bHow">📖 게임 방법 1분 요약</button>
      <div class="row"><button class="btn ghost sm" id="bRule">${ico('book')} 규칙</button><button class="btn ghost sm" id="bGal">${ico('scroll')} 카드 도감</button><button class="btn ghost sm" id="bSet">${ico('cog')} 설정</button></div>
    </div>
    <p class="foot">원작: Regicide (Badgers From Mars) · 디자인 Paul Abrahams, Luke Badger, Andy Richdale · 그림 Sketchgoblin<br>비상업 팬 한글판 · 친구끼리 즐기는 용도</p>`;
  const go = f => () => { SFX.init(); BGM.start(); SFX.play('tap'); f(); };
  if ($('#bCont')) $('#bCont').onclick = go(resumeLocal);
  if ($('#bRe')) $('#bRe').onclick = go(() => joinRoom(hasRoom.code, hasRoom.b));
  $('#bAI').onclick = go(aiSetupSheet);
  $('#bOn').onclick = go(onlineSheet);
  $('#bSolo').onclick = go(() => { const s = () => withHowTo(() => startLocal('solo', 1)); if (loadLocal()) confirmSheet('진행 중인 게임이 있어요. 새로 시작하면 사라져요.', '새로 시작', '취소', s); else s(); });
  $('#bHow').onclick = go(() => howToSheet());
  $('#bRule').onclick = go(rulesSheet);
  $('#bGal').onclick = go(gallerySheet);
  $('#bSet').onclick = go(settingsSheet);
}

function aiSetupSheet() {
  sheet(`<h2>AI 동료와 함께</h2><p class="lead">AI 동료는 자기 손패와 공개된 정보만 보고 판단해요. 광대가 나오면 여러분의 신호("좋은 수가 있어요/부담돼요")를 먼저 듣고 차례를 넘겨요.</p>
  <div class="field-in"><label>내 이름</label><input id="nm" maxlength="8" value="${esc(G.name)}"></div>
  <div class="col">
    <button class="btn" data-n="2">나 + AI 1명 <small>(2인 · 손패 7장)</small></button>
    <button class="btn pri" data-n="3">나 + AI 2명 <small>(3인 · 손패 6장 · 광대 1)</small></button>
    <button class="btn" data-n="4">나 + AI 3명 <small>(4인 · 손패 5장 · 광대 2)</small></button>
  </div><button class="btn ghost" style="width:100%;margin-top:10px" data-close>닫기</button>`, {
    onOpen: p => $$('[data-n]', p).forEach(b => b.onclick = () => {
      setName($('#nm', p).value); closeSheet();
      const n = +b.dataset.n, go = () => withHowTo(() => startLocal('ai', n));
      if (loadLocal()) confirmSheet('진행 중인 게임이 있어요. 새로 시작하면 사라져요.', '새로 시작', '취소', go); else go();
    })
  });
}
function setName(v) { v = (v || '').trim().slice(0, 8); if (v) { G.name = v; lsSet('rg_name', v); } }


// ---------- 게임 방법 요약 (시작 전) ----------
const HOWTO = [
  { t: '목표: 열두 왕족을 무너뜨려라', b: () => `<div class="hw-cards">${['JS', 'QH', 'KD'].map(c => cardHTML(c, { noname: true })).join('')}</div><p>모두가 한 팀! 성에서 <b>잭 4 → 퀸 4 → 킹 4</b>가 차례로 나와요.<br>마지막 킹까지 쓰러뜨리면 <b>모두 승리</b>, 누구 한 명이라도 반격을 못 막으면 <b>모두 패배</b>예요.</p><div class="hw-tbl"><span>잭</span><span>${ico('sword')}10</span><span>체력 20</span><span>퀸</span><span>${ico('sword')}15</span><span>체력 30</span><span>킹</span><span>${ico('sword')}20</span><span>체력 40</span></div>` },
  { t: '① 카드를 내서 공격', b: () => `<div class="hw-cards">${['7C', '5H'].map(c => cardHTML(c)).join('')}</div><p>손패에서 카드를 <b>눌러 고르고</b> [공격]을 눌러요. 숫자가 곧 피해예요.<br>무늬마다 능력이 함께 터져요:</p>${['H', 'D', 'S', 'C'].map(s => `<div class="suitrow"><div class="sy" style="background:${SUIT[s].color}">${SUIT[s].sym}</div><div><b>${SUIT[s].pow}</b> — ${SUIT[s].desc.split(': ')[1]}</div></div>`).join('')}<p class="hw-note">⚠ 적은 <b>자기와 같은 무늬 능력</b>에는 면역이에요. (숫자 피해는 들어가요)</p>` },
  { t: '② 못 쓰러뜨리면 반격!', b: () => `<div class="hw-big">${ico('skull')}</div><p>적을 못 쓰러뜨리면 적이 공격해요. <b>공격력만큼 손패 합</b>을 버려서 막아야 해요.<br>예) 공격 15 → 9 + 6 버리기 ✔</p><p>♠ 스페이드 방패가 쌓일수록 반격이 약해져요.<br>막을 카드가 모자라면 <b>그대로 패배</b>! 그래서 무작정 공격하기보다 손패를 아끼는 게 중요해요.</p><p class="hw-note">화면 아래 안내판이 "처치!", "⚠ 반격을 못 막아요" 등 결과를 미리 알려 줘요.</p>` },
  { t: '③ 알아 두면 좋은 기술', b: () => `<ul class="hw-list"><li><b>콤보</b> — 같은 숫자 2~4장을 합 10 이하로 한 번에! (예: 3·3·3) 모든 무늬 능력이 합계로 터져요.</li><li><b>동물 동료(A)</b> — 값 1. 다른 카드 1장과 함께 낼 수 있어요.</li><li><b>딱 맞춤 = 정화 ✨</b> — 남은 체력과 피해가 정확히 같으면, 그 왕족이 아군이 되어 덱 맨 위로! 손에 들어오면 잭10·퀸15·킹20 카드가 돼요.</li><li><b>🃏 광대</b> — 면역을 없애고, 반격 없이 다음 차례를 지목해요.</li><li><b>양보</b> — 공격하지 않고 반격만 받아요. 모두가 연달아 양보할 수는 없어요.</li><li><b>대화 규칙</b> — 손패 내용은 말하면 안 돼요! 응원과 공개 정보만 OK.</li></ul>` }
];
function howToSheet(onDone, page) {
  page = page || 0; const pg = HOWTO[page], last = page === HOWTO.length - 1;
  sheet(`<div class="hw"><div class="hw-dots">${HOWTO.map((_, i) => `<i class="${i === page ? 'on' : ''}"></i>`).join('')}</div><h2>${pg.t}</h2>${pg.b()}
    <div class="row" style="margin-top:14px">${page ? '<button class="btn" id="hP">← 이전</button>' : `<button class="btn ghost" id="hS">${onDone ? '건너뛰고 시작' : '닫기'}</button>`}<button class="btn pri" id="hN">${last ? (onDone ? '⚔ 게임 시작!' : '알겠어요') : '다음 →'}</button></div>
    ${onDone && last ? `<label class="hw-skip"><input type="checkbox" id="hX"> 다음부터 바로 시작</label>` : ''}</div>`, {
    lock: !!onDone, onOpen: p => {
      const fin = () => { if ($('#hX', p) && $('#hX', p).checked) lsSet('rg_howto', 'skip'); closeSheet(); if (onDone) onDone(); };
      if ($('#hP', p)) $('#hP', p).onclick = () => { SFX.play('tap'); howToSheet(onDone, page - 1); };
      if ($('#hS', p)) $('#hS', p).onclick = () => { SFX.play('tap'); if (onDone) fin(); else closeSheet(); };
      $('#hN', p).onclick = () => { SFX.play('tap'); if (last) fin(); else howToSheet(onDone, page + 1); };
    }
  });
}
function withHowTo(f) { if (lsGet('rg_howto', '') === 'skip') f(); else howToSheet(f); }

// ---------- 로컬 게임 (AI · 솔로) ----------
function saveLocal(st) { try { if (st.phase === 'over') localStorage.removeItem('rg_local'); else localStorage.setItem('rg_local', JSON.stringify({ mode: G.mode, st })); } catch (e) { } }
function loadLocal() { try { const d = JSON.parse(localStorage.getItem('rg_local') || 'null'); return d && d.st && d.st.phase === 'play' ? d : null; } catch (e) { return null; } }
function resetView() { G.pend = null; G.st = null; G.q = []; G.busy = false; G.lastFx = 0; G.sel = []; G.enemyShown = null; G.prevHand = []; G.prevTurnKey = ''; G.signals = {}; G.endShown = ''; clearTimeout(G.aiTimer); $('#fx').innerHTML = ''; }
function startLocal(mode, n) {
  netStop(); resetView(); G.mode = mode; G.cfg = { mode, n };
  const seats = [{ id: G.me, name: G.name }];
  for (let i = 1; i < n; i++) seats.push({ id: 'ai' + i, name: AI.NAMES[i - 1], ai: true });
  const st = Engine.newGame(seats, mode === 'ai' ? 0 : null);
  st.gid = rid(8); st.mode = mode;
  show('game'); enqueue(st); saveLocal(st);
}
function resumeLocal() {
  const d = loadLocal(); if (!d) return;
  netStop(); resetView(); G.mode = d.mode; G.cfg = { mode: d.mode, n: d.st.n };
  show('game'); G.st = d.st; G.lastFx = d.st.fxId; renderGame(); afterRender();
}
function commit(ns) {
  if (!ns) { SFX.play('bad'); return; }
  G.sel = [];
  if (G.mode === 'online') { if (G.room) G.room.setState(ns); }
  else { saveLocal(ns); enqueue(ns); }
}

// ---------- 상태 큐 · 연출 실행 ----------
function enqueue(ns) { G.q.push(ns); pump(); }
async function pump() {
  if (G.busy || !G.q.length) return;
  const ns = G.q.shift();
  if (ns.phase === 'lobby') { G.lobby = ns; G.st = null; renderLobby(); return pump(); }
  G.lobby = null;
  if (!$('#game').classList.contains('on')) show('game');
  G.busy = true;
  try {
    if (!G.st || G.st.gid !== ns.gid) {
      G.st = ns; G.lastFx = ns.fxId; G.enemyShown = null; G.prevHand = []; G.endShown = '';
      const fresh = ns.fx && ns.fx[0] && ns.fx[0].k === 'start';
      renderGame({ deal: fresh });
      if (fresh) await fxStart(ns);
    } else if (ns.fxId > G.lastFx) {
      await runFx(G.st, ns);
      G.st = ns; G.lastFx = ns.fxId; renderGame();
    } else { G.st = ns; renderGame(); }
  } catch (e) { console.error(e); G.st = ns; renderGame(); }
  G.busy = false;
  afterRender();
  pump();
}

// ---------- 시점 ----------
function mySeat(st) { st = st || G.st; return st ? st.players.findIndex(p => p.id === G.me) : -1; }
function canAct(st) {
  st = st || G.st; if (!st || st.phase !== 'play') return false;
  const p = st.players[st.cur];
  if (G.mode !== 'online') return !p.ai;
  return p.id === G.me || p.ctl === G.me;
}
function viewSeat(st) { st = st || G.st; const m = mySeat(st); if (canAct(st) && st.players[st.cur].id !== G.me) return st.cur; return m; }
function isOnline(id) { if (id === G.me || G.mode !== 'online') return true; const t = G.seen[id]; return t && Date.now() - t < 25000; }
function seatName(st, i) { return st.players[i].id === G.me ? '나' : st.players[i].name; }

// ---------- 그리기 ----------
function renderGame(o) {
  o = o || {};
  const st = G.st; if (!st) return;
  const key = st.gid + ':' + st.fxId + ':' + st.cur + ':' + st.step;
  if (key !== G.selKey) { G.sel = []; G.selKey = key; }
  renderTop(st); renderCastle(st); renderSeats(st, o); renderEnemy(st, o); renderPiles(st); renderField(st);
  renderStatus(st); renderHand(st, o); renderActions(st);
  BGM.setBoss(st.phase === 'play' && cRank(st.enemy) === 'K');
  requestAnimationFrame(placeMarker);
}
function renderTop(st) {
  let chip;
  if (G.mode === 'online') chip = `<span class="chip"><span class="net-dot ${G.netOk ? '' : 'off'}"></span>방 <b>${esc(G.code)}</b></span>`;
  else if (G.mode === 'solo') chip = `<span class="chip">혼자 도전 · 🃏 ${st.solo ? st.solo.left : 0}/2</span>`;
  else chip = `<span class="chip">🤝 AI 협력 · ${st.n}인</span>`;
  $('#topbar').innerHTML = `<button class="ib" id="tMenu">${ico('back')}</button>${chip}<span class="grow"></span>
    <button class="ib" id="tBgm">${ico('music')}</button><button class="ib" id="tLog">${ico('scroll')}</button><button class="ib" id="tRule">${ico('book')}</button>`;
  $('#tMenu').onclick = () => { SFX.play('tap'); menuSheet(); };
  $('#tBgm').onclick = () => { SFX.play('tap'); bgmSheet(); };
  $('#tLog').onclick = () => { SFX.play('tap'); logSheet(); };
  $('#tRule').onclick = () => { SFX.play('tap'); rulesSheet(); };
}
function renderCastle(st) {
  const all = st.defeated.map(d => ({ e: d.e, done: 1, ex: d.exact }));
  if (st.phase === 'play' || (st.phase === 'over' && st.result === 'lose')) all.push({ e: st.enemy, now: st.phase === 'play' });
  st.castle.forEach(e => all.push({ e: null, r: cRank(e) }));
  const lab = { J: 'J', Q: 'Q', K: 'K' };
  $('#castle').innerHTML = all.slice(0, 12).map((s, i) => {
    const gap = i === 4 || i === 8 ? ' gap' : '';
    if (s.done) return `<div class="slot done${s.ex ? ' ex' : ''}${gap}" style="background-image:url(${cImg(s.e)})"></div>`;
    if (s.now) return `<div class="slot now${gap}" style="background-image:url(${cImg(s.e)});background-size:140% auto;background-position:50% 30%"></div>`;
    if (s.e) return `<div class="slot${gap}">${cRank(s.e)}</div>`;
    return `<div class="slot${gap}">${lab[s.r]}</div>`;
  }).join('');
}
function renderSeats(st, o) {
  const me = mySeat(st), n = st.n;
  let order = [];
  if (me < 0) order = st.players.map((_, i) => i); else for (let k = 1; k < n; k++) order.push((me + k) % n);
  if (!order.length) { $('#players').innerHTML = ''; $('#players').style.display = 'none'; return; }
  $('#players').style.display = '';
  $('#players').innerHTML = order.map((i, k) => {
    const p = st.players[i], cnt = p.hand.length, f = Math.min(cnt, 8);
    const tilt = order.length === 1 ? 0 : order.length === 2 ? (k ? 4 : -4) : (k - 1) * 5;
    let fan = '';
    for (let c = 0; c < f; c++) { const a = (c - (f - 1) / 2) * 9; fan += `<div class="card back mini" style="transform:rotate(${a}deg) translateY(${Math.abs(c - (f - 1) / 2) * 1.5}px);${o.deal ? `animation:dealIn .4s ${.25 + c * .1 + k * .05}s both` : ''}"><div class="crest">♛</div></div>`; }
    const cur = st.cur === i && st.phase === 'play';
    return `<div class="seat2${cur ? ' cur' : ''}" id="seat-${i}" style="--pc:${PCOL[i]};--tilt:${tilt}deg">
      <div class="fan">${fan}</div>
      <div class="who"><div class="av"><span>${esc(p.name[0])}</span>${G.mode === 'online' ? `<i class="dot ${isOnline(p.id) ? '' : 'off'}"></i>` : ''}</div>
      <div class="info"><div class="nmx">${esc(p.name)}${p.ai ? ' <em>AI</em>' : ''}</div><div class="hc">손패 <b>${cnt}</b>/${st.maxHand}</div></div></div>
      ${cur ? '<div class="think"><i></i><i></i><i></i></div>' : ''}</div>`;
  }).join('');
}
function enemyAtkView(st) { return Engine.enemyAtk(st); }
function renderEnemy(st, o) {
  const box = $('#enemy');
  const e = st.enemy, es = Engine.eStat(st), suit = cSuit(e), sc = SUIT[suit].color;
  if (G.enemyShown !== e || !$('.ecard-wrap', box)) {
    let emb = ''; for (let i = 0; i < 9; i++) emb += `<i class="ember" style="left:${10 + i * 10}%;--dx:${(i % 3 - 1) * 18}px;animation-delay:${(i * .37) % 3}s;--ec:${sc}"></i>`;
    box.innerHTML = `<div class="ecard-wrap" style="--ac:${sc}88"><div class="aura"></div>${cardHTML(e, { cls: 'enemy-card' + (o.deal ? ' flipin' : '') })}<div class="embers">${emb}</div></div>
      <div class="hp" id="hp"><img src="${UIM('health_bar_frame')}" alt=""><img class="full" src="${UIM('health_bar_full')}" alt=""><div class="txt"></div></div>
      <div class="estat" id="estat"></div>`;
    G.enemyShown = e;
    $('.ecard-wrap', box).onclick = () => detailSheet(e, true);
  }
  setHp(st.dmg, es.hp);
  const sh = Engine.shield(st), atk = Engine.enemyAtk(st);
  $('#estat').innerHTML = `<span class="stat atk">${ico('sword')}<b>${atk}</b>${sh ? `<s>${es.atk}</s>` : ''}</span>` +
    (sh ? `<span class="stat shd">${ico('shield')}${sh}</span>` : '') +
    `<span class="stat imm ${st.cancelled ? 'off' : ''}" style="--sc:${sc}"><span style="color:${sc}">${SUIT[suit].sym}</span>${st.cancelled ? '면역 해제' : SUIT[suit].ko + ' 면역'}</span>`;
}
function setHp(dmg, hp) {
  const el = $('#hp'); if (!el) return;
  const left = Math.max(0, hp - dmg), fr = left / hp;
  $('.full', el).style.clipPath = `inset(0 ${(100 - (5 + 90 * fr)).toFixed(1)}% 0 0)`;
  $('.txt', el).textContent = `체력 ${left} / ${hp}`;
}
function renderPiles(st) {
  const tv = st.tavern.length, dc = st.discard.length;
  $('#pTavern').innerHTML = `<div class="stack" id="tavernStack">${tv ? cardHTML(null, { back: true }) + (tv > 1 ? cardHTML(null, { back: true }) : '') + (tv > 2 ? cardHTML(null, { back: true }) : '') : '<div class="empty"></div>'}</div><div><span class="cnt">${tv}</span><br>선술집 덱</div>`;
  const top = st.discard[st.discard.length - 1];
  $('#pDiscard').innerHTML = `<div class="stack" id="discardStack">${dc ? cardHTML(top, { noname: true, cls: 'tilt' }) : '<div class="empty"></div>'}</div><div><span class="cnt">${dc}</span><br>버린 더미</div>`;
  $('#pTavern').onclick = () => toast(`선술집 덱 ${tv}장 — 카드를 뽑는 더미예요.<br>하트로 버린 카드를 맨 아래에 되돌릴 수 있어요.`);
  $('#pDiscard').onclick = () => toast(`버린 더미 ${dc}장 — 하트 능력이 여기서 카드를 되살려요.`);
}
function fieldGroupHTML(pl, c, idx) {
  return `<div class="grp" style="--r:${(hash(c.join()) % 13) - 6}deg"><div class="who" style="--pc:${PCOL[pl]}">${idx}</div>${c.map(id => cardHTML(id, { noname: true })).join('')}</div>`;
}
function renderField(st) {
  const f = $('#field');
  if (!st.plays.length) { f.innerHTML = `<span class="hint">이번 적에게 낸 카드가 여기에 쌓여요</span>`; return; }
  f.innerHTML = st.plays.map(p => fieldGroupHTML(p.s, p.c, st.players[p.s].name[0])).join('');
}
function renderStatus(st) {
  const el = $('#status'), act = canAct(st), cp = st.players[st.cur];
  let line = '', cls = '', tags = '';
  if (st.phase === 'over') line = st.result === 'win' ? '👑 승리! 마지막 킹을 무너뜨렸어요' : '☠ 패배… ' + esc(st.reason);
  else if (st.step === 'play') {
    if (act) {
      cls = 'mine';
      line = st.players[st.cur].id !== G.me ? `<span class="em">${esc(cp.name)}</span> 님 대신 진행 중 — 카드를 골라 공격하세요` : '<span class="em">내 차례!</span> 카드를 골라 공격하세요';
      const pv = G.sel.length ? Engine.preview(st, st.cur, G.sel) : null;
      tags = previewTags(st, pv);
    } else {
      line = `${esc(cp.name)} 님이 공격을 고르는 중…`;
      tags = `<span class="tag">${ico('sword')}적 반격 ${Engine.enemyAtk(st)}</span><span class="tag">남은 체력 ${Engine.eStat(st).hp - st.dmg}</span>`;
    }
  } else if (st.step === 'defend') {
    if (act) {
      const hs = Engine.handSum(st.players[st.cur].hand), s = sum(G.sel, cVal);
      cls = hs < st.need ? 'danger' : 'mine';
      line = `${ico('skull')}<span class="em">반격 ${st.need}!</span> 버릴 카드를 골라 합 ${st.need} 이상을 맞추세요`;
      tags = `<span class="tag ${s >= st.need ? 'kill' : 'dmg'}">선택 합 ${s} / ${st.need}</span><span class="tag">손패 합 ${hs}</span>` + (hs < st.need && st.solo ? '<span class="tag warn">광대 능력으로 손패를 바꿔 보세요!</span>' : '');
    } else line = `${esc(cp.name)} 님이 반격 ${st.need}을(를) 막는 중…`;
  } else if (st.step === 'jester') {
    if (act) { cls = 'mine'; line = '🃏 광대 효과! 다음에 행동할 사람을 고르세요'; }
    else line = `🃏 ${esc(cp.name)} 님이 다음 차례를 고르는 중 — 지금은 "좋은 수가 있어요 / 부담돼요"를 알릴 수 있어요`;
  }
  el.className = 'status ' + cls;
  el.innerHTML = `<div class="sl">${line}</div>${tags ? `<div class="tags">${tags}</div>` : ''}`;
}
function previewTags(st, pv) {
  const atk = Engine.enemyAtk(st), hs = Engine.handSum(st.players[st.cur].hand);
  if (!pv) {
    return `<span class="tag">${ico('sword')}적 반격 ${atk}</span><span class="tag">내 손패 합 ${hs}</span>` + (hs < atk ? '<span class="tag warn">이번에 못 쓰러뜨리면 위험!</span>' : '') + (!Engine.canYield(st) ? '<span class="tag x">양보 불가</span>' : '');
  }
  if (!pv.ok) return `<span class="tag warn">${esc(pv.msg)}</span>`;
  if (pv.jester) return `<span class="tag kill">🃏 ${SUIT[Engine.eSuit(st)].ko} 면역 해제 · 반격 없음 · 다음 차례 지목</span>`;
  let t = `<span class="tag dmg">공격 ${pv.v}${pv.dbl ? ' ×2 = ' + pv.hit : ''}</span>`;
  pv.suits.forEach(s => {
    if (pv.blocked.indexOf(s) >= 0) { t += `<span class="tag x">${SUIT[s].sym} 면역</span>`; return; }
    if (s === 'H') t += `<span class="tag H">♥ 치유 ${pv.heal}장</span>`;
    if (s === 'D') t += `<span class="tag D">♦ 보급 ${pv.draw}장</span>`;
    if (s === 'S') t += `<span class="tag S">♠ 방패 +${pv.shieldAdd}</span>`;
    if (s === 'C') t += `<span class="tag C">♣ 2배</span>`;
  });
  if (pv.kill) t += `<span class="tag kill">${pv.exact ? '✨ 딱 맞춤! 정화되어 아군 합류' : '💥 처치!'}</span>`;
  else { t += `<span class="tag">남은 체력 ${pv.left} · 반격 ${pv.atkAfter}</span>`; if (pv.danger) t += `<span class="tag warn">⚠ 남은 손패로 반격을 못 막아요</span>`; }
  return t;
}

function sortHand(h) {
  const so = { S: 0, H: 1, D: 2, C: 3, '': 4 };
  return h.slice().sort((a, b) => G.sort === 'suit' ? (so[cSuit(a)] - so[cSuit(b)] || cVal(a) - cVal(b)) : (cVal(a) - cVal(b) || so[cSuit(a)] - so[cSuit(b)]));
}
function renderHand(st, o) {
  const vs = viewSeat(st), el = $('#hand'), info = $('#handinfo');
  if (vs < 0) { el.innerHTML = '<div class="empty-hand">관전 중이에요</div>'; info.innerHTML = ''; return; }
  const p = st.players[vs], hand = sortHand(p.hand), act = canAct(st);
  // 새로 들어온 왕족 알림
  const newIds = hand.filter(c => G.prevHand.indexOf(c) < 0);
  if (G.prevHand.length && newIds.some(isRoyal) && !o.deal) { const r = newIds.filter(isRoyal)[0]; SFX.play('relic'); toast(`👑 ${cTitle(r)} ${cName(r)}이(가) 손에 들어왔어요! 값 ${cVal(r)}`); }
  info.innerHTML = `<span><i class="pdot" style="background:${PCOL[vs]}"></i><b>${esc(p.name)}</b> · 손패 <b>${hand.length}</b>/${st.maxHand} · 합 <b>${Engine.handSum(hand)}</b></span><button class="sortb" id="sortB">${G.sort === 'suit' ? '무늬순' : '숫자순'} ⇅</button>`;
  $('#sortB').onclick = () => { G.sort = G.sort === 'suit' ? 'num' : 'suit'; lsSet('rg_sort', G.sort); SFX.play('tap'); renderHand(G.st, {}); };
  if (!hand.length) { el.innerHTML = '<div class="empty-hand">손패가 없어요</div>'; G.prevHand = []; return; }
  const W = (el.clientWidth || 360) * .9 - 10, n = hand.length, maxH = Math.max(86, Math.min(180, window.innerHeight * (window.innerHeight < 760 ? .16 : .2)));
  const cw = Math.min(92, (maxH - 26) * 118 / 165, W / (1 + (n - 1) * (n >= 7 ? .64 : .74)));
  el.style.height = Math.round(cw * 165 / 118 + 28) + 'px';
  const ov = n * cw + (n - 1) * 4 > W ? (n * cw - W) / (n - 1) : -4;
  let canSel = {};
  if (act && st.step === 'play') hand.forEach(c => { canSel[c] = G.sel.indexOf(c) >= 0 || Engine.validate(st, vs, G.sel.concat([c])).ok; });
  el.innerHTML = hand.map((c, i) => {
    const mid = (n - 1) / 2, rot = (i - mid) * (n > 6 ? 1.4 : 2), dy = Math.pow(Math.abs(i - mid), 2) * .8;
    const sel = G.sel.indexOf(c) >= 0, no = act && st.step === 'play' && !canSel[c] && G.sel.length;
    const isNew = !o.deal && G.prevHand.length && G.prevHand.indexOf(c) < 0;
    const style = `width:${cw}px;margin-left:${i ? -ov : 0}px;--rot:${rot}deg;--dy:${dy}px;${o.deal ? `animation-delay:${.2 + i * .09}s` : isNew ? 'animation-delay:.05s' : ''}`;
    return cardHTML(c, { cls: 'hc' + (sel ? ' sel' : '') + (no ? ' no' : '') + (o.deal || isNew ? ' deal' : ''), style: style });
  }).join('');
  G.prevHand = hand.slice();
  $$('.card', el).forEach(c => bindHandCard(c));
}
function bindHandCard(el) {
  let t = null, long = false;
  const id = el.dataset.id;
  el.addEventListener('pointerdown', () => { long = false; t = setTimeout(() => { long = true; SFX.play('sel'); detailSheet(id); }, 430); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => el.addEventListener(ev, () => clearTimeout(t)));
  el.addEventListener('click', () => { if (long) return; tapCard(id); });
  el.addEventListener('contextmenu', e => e.preventDefault());
}
function tapCard(id) {
  const st = G.st; if (!st || G.busy) return;
  if (!canAct(st) || (st.step !== 'play' && st.step !== 'defend')) { detailSheet(id); return; }
  const i = G.sel.indexOf(id);
  if (i >= 0) G.sel.splice(i, 1);
  else if (st.step === 'play' && G.sel.length && !Engine.validate(st, st.cur, G.sel.concat([id])).ok) G.sel = [id];
  else G.sel.push(id);
  SFX.play('sel');
  renderHand(st, {}); renderStatus(st); renderActions(st);
}

function renderActions(st) {
  const el = $('#actions'), act = canAct(st);
  let h = '';
  if (st.phase === 'over') h = `<button class="btn" id="aRes">결과 보기</button><button class="btn pri grow2" id="aAgain">다시 하기</button>`;
  else if (act && st.step === 'play') {
    const pv = G.sel.length ? Engine.preview(st, st.cur, G.sel) : null;
    let lab = '카드를 고르세요', cls = 'pri', dis = true;
    if (pv && pv.ok) { dis = false; lab = pv.jester ? '🃏 광대 내기' : pv.kill ? (pv.exact ? `✨ 정화하기 ${pv.hit}` : `💥 처치하기 ${pv.hit}`) : `⚔ 공격 ${pv.hit}`; if (pv.danger) cls = 'red'; }
    else if (pv) lab = '낼 수 없는 조합';
    const cy = Engine.canYield(st);
    h = (st.solo ? `<button class="btn sm jbtn" id="aSJ" ${st.solo.left ? '' : 'disabled'}>🃏<small>${st.solo.left}</small></button>` : '') +
      `<button class="btn" id="aYield" ${cy ? '' : 'disabled'}>${cy ? '🏳 양보' : '양보 불가'}</button><button class="btn ${cls} grow2" id="aPlay" ${dis ? 'disabled' : ''}>${lab}</button>`;
  } else if (act && st.step === 'defend') {
    const s = sum(G.sel, cVal);
    h = (st.solo ? `<button class="btn sm jbtn" id="aSJ" ${st.solo.left ? '' : 'disabled'}>🃏<small>${st.solo.left}</small></button>` : '') +
      `<button class="btn" id="aSug">추천 선택</button><button class="btn pri grow2" id="aDef" ${s >= st.need ? '' : 'disabled'}>🛡 버티기 ${s}/${st.need}</button>`;
  } else if (act && st.step === 'jester') h = `<button class="btn pri grow2" id="aChoose">👉 다음 차례 고르기</button>`;
  else if (st.step === 'jester' && mySeat(st) >= 0) h = `<button class="btn" id="aGood">✋ 좋은 수가 있어요</button><button class="btn" id="aBad">🙅 다음은 부담돼요</button>`;
  else {
    h = (G.mode !== 'solo' ? `<button class="btn" id="aEmo">💬 응원·신호</button>` : '') + `<button class="btn" id="aLog2">📜 진행 기록</button>`;
    const cp = st.players[st.cur];
    if (G.mode === 'online' && !isOnline(cp.id) && mySeat(st) >= 0) h += `<button class="btn red" id="aTake">대신 진행</button>`;
  }
  el.innerHTML = h;
  const on = (id, f) => { const b = $('#' + id); if (b) b.onclick = () => { if (G.busy) return; SFX.play('tap'); f(); }; };
  on('aRes', endSheet); on('aAgain', playAgain);
  on('aPlay', doPlay); on('aYield', doYield); on('aSJ', () => confirmSheet('광대의 힘: 손패를 모두 버리고 8장을 새로 받아요. (남은 ' + st.solo.left + '번)', '사용하기', '취소', () => commit(Engine.soloJester(G.st))));
  on('aSug', () => { const s = AI.defend(G.st, G.st.cur); if (s) { G.sel = s; renderHand(G.st, {}); renderStatus(G.st); renderActions(G.st); } else toast('막을 수 있는 조합이 없어요'); });
  on('aDef', () => commit(Engine.defend(G.st, G.sel)));
  on('aChoose', chooseSheet);
  on('aGood', () => sendSignal('good')); on('aBad', () => sendSignal('bad'));
  on('aEmo', emoteSheet); on('aLog2', logSheet);
  on('aTake', () => { const ns = clone(G.st); ns.players[ns.cur].ctl = G.me; G.room.setState(ns); toast('연결이 끊긴 동료 대신 진행해요'); });
}
function doPlay() {
  const st = G.st, pv = Engine.preview(st, st.cur, G.sel);
  if (!pv.ok) return;
  if (pv.danger) confirmSheet('이 카드를 내면 남은 손패로 적의 반격(' + pv.atkAfter + ')을 막지 못해 <b>패배</b>할 수 있어요. 그래도 낼까요?', '그래도 내기', '다시 고르기', () => commit(Engine.play(G.st, G.sel)));
  else commit(Engine.play(st, G.sel));
}
function doYield() {
  const st = G.st, atk = Engine.enemyAtk(st), hs = Engine.handSum(st.players[st.cur].hand);
  if (hs < atk && !(st.solo && st.solo.left)) confirmSheet(`양보하면 반격 ${atk}을(를) 받아야 하는데 손패 합이 ${hs}뿐이라 <b>패배</b>해요.`, '그래도 양보', '취소', () => commit(Engine.yieldTurn(G.st)));
  else confirmSheet(`이번 차례는 공격하지 않고 넘길까요? 적의 반격 <b>${atk}</b>을(를) 받아요.`, '양보하기', '취소', () => commit(Engine.yieldTurn(G.st)));
}

// ---------- 차례 표시 마커 ----------
function placeMarker() {
  const st = G.st, m = $('#marker') || (() => { const d = document.createElement('div'); d.id = 'marker'; d.innerHTML = `<img src="${UIM('quest_marker')}" alt="">`; $('#game').appendChild(d); return d; })();
  if (!st || st.phase !== 'play') { m.style.opacity = 0; return; }
  const vs = viewSeat(st);
  const anchor = st.cur === vs ? $('#handinfo') : $('#seat-' + st.cur);
  if (!anchor) { m.style.opacity = 0; return; }
  const r = rectOf(anchor), gr = rectOf($('#game'));
  m.style.opacity = 1;
  if (st.cur === vs) { m.style.left = (r.x + r.w * .62 - 14 - gr.x) + 'px'; m.style.top = (r.y - 12 - gr.y) + 'px'; }
  else { m.style.left = (r.x + r.w / 2 - 14 - gr.x) + 'px'; m.style.top = (r.y - 8 - gr.y) + 'px'; }
}
window.addEventListener('resize', () => { if (G.st && !G.busy) renderGame(); });

// ---------- 차례 후처리 (AI·알림) ----------
function afterRender() {
  const st = G.st; if (!st) return;
  if (st.phase === 'over') {
    if (G.endShown !== st.gid) { G.endShown = st.gid; SFX.play(st.result === 'win' ? 'win' : 'lose'); setTimeout(endSheet, 900); }
    return;
  }
  const tk = st.gid + ':' + st.cur + ':' + st.step + ':' + st.fxId;
  if (canAct(st) && tk !== G.prevTurnKey) {
    if (st.step === 'play' && st.cur !== (G.prevTurnKey.split(':')[1] | 0) || G.prevTurnKey === '') { SFX.play('turn'); buzz(40); }
    if (st.step === 'jester') setTimeout(() => { if (G.st === st) chooseSheet(); }, 500);
  }
  G.prevTurnKey = tk;
  // 광대 창이 열리면 신호 초기화 + AI 동료 신호
  if (st.step === 'jester') {
    const sk = st.gid + ':' + st.fxId;
    if (G.sigKey !== sk) {
      G.sigKey = sk; G.signals = {};
      if (G.mode === 'ai') st.players.forEach((p, i) => {
        if (!p.ai || i === st.cur) return;
        const r = AI.readiness(st, i);
        setTimeout(() => { if (G.st !== st) return; G.signals[p.id] = r > 40 ? 'good' : r < -50 ? 'bad' : ''; if (G.signals[p.id]) { seatBubble(i, r > 40 ? '✋ 좋은 수가 있어요' : '🙅 다음은 부담돼요'); SFX.play('emote'); if ($('#sheet.on .choose')) chooseSheet(); } }, 500 + i * 450);
      });
    }
  }
  if (G.mode === 'ai') scheduleAI();
}
function scheduleAI() {
  const st = G.st; if (!st || st.phase !== 'play') return;
  const p = st.players[st.cur]; if (!p.ai) return;
  const key = st.gid + ':' + st.fxId + ':' + st.step;
  if (G.aiKey === key) return;
  G.aiKey = key; clearTimeout(G.aiTimer);
  const delay = st.step === 'jester' ? 2600 : st.step === 'defend' ? 1100 : 1300 + Math.random() * 700;
  G.aiTimer = setTimeout(() => {
    if (G.st !== st || G.busy) { G.aiKey = ''; if (!G.busy) scheduleAI(); return; }
    let ns = null;
    if (st.step === 'play') { const d = AI.decide(st, st.cur); ns = d.t === 'yield' ? Engine.yieldTurn(st) : Engine.play(st, d.c); }
    else if (st.step === 'defend') { const c = AI.defend(st, st.cur); ns = c ? Engine.defend(st, c) : null; }
    else if (st.step === 'jester') ns = Engine.chooseNext(st, AI.chooseNext(st, st.cur, G.signals));
    if (ns) commit(ns);
  }, delay);
}
function sendSignal(k) {
  const st = G.st; const txt = k === 'good' ? '✋ 좋은 수가 있어요' : '🙅 다음은 부담돼요';
  G.signals[G.me] = k; seatBubble(mySeat(st), txt); SFX.play('emote');
  if (G.mode === 'online' && G.room) G.room.send({ t: 'sig', id: G.me, k: k });
  else toast('AI 동료에게 알렸어요');
}

// ---------- 연출 ----------
function rectOf(el) { if (!el) return null; const a = $('#app').getBoundingClientRect(), r = el.getBoundingClientRect(); return { x: r.left - a.left, y: r.top - a.top, w: r.width, h: r.height }; }
function cen(r) { return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }
function seatAnchor(i) { const st = G.st; if (i === viewSeat(st)) return $('#hand'); return $('#seat-' + i) || $('#players'); }
function seatPoint(i) { const r = rectOf(seatAnchor(i)); if (!r) return { x: 180, y: 120 }; if (i === viewSeat(G.st)) return { x: r.x + r.w / 2, y: r.y + r.h * .55 }; return cen(r); }
function cardRectAt(p, w) { const h = w * 165 / 118; return { x: p.x - w / 2, y: p.y - h / 2, w: w, h: h }; }
function flyCard(html, from, to, o) {
  o = o || {};
  const d = document.createElement('div'); d.className = 'fly'; d.innerHTML = html;
  d.style.left = from.x + 'px'; d.style.top = from.y + 'px'; d.style.width = from.w + 'px';
  d.style.transitionDuration = (o.dur || 450) + 'ms'; if (o.ease) d.style.transitionTimingFunction = o.ease;
  if (o.rot0) d.style.transform = `rotate(${o.rot0}deg)`;
  $('#fx').appendChild(d);
  return new Promise(res => setTimeout(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      d.style.transform = `translate(${to.x - from.x}px,${to.y - from.y}px) scale(${to.w / from.w}) rotate(${o.rot || 0}deg)`;
      if (o.fade) d.style.opacity = '0';
    }));
    setTimeout(() => { if (!o.keep) d.remove(); res(d); }, (o.dur || 450) + 40);
  }, o.delay || 0));
}
function floatText(txt, p, cls) { const d = document.createElement('div'); d.className = 'floatnum ' + (cls || ''); d.style.left = p.x + 'px'; d.style.top = p.y + 'px'; d.innerHTML = txt; $('#fx').appendChild(d); setTimeout(() => d.remove(), 1300); }
function ring(p, col) { const d = document.createElement('div'); d.className = 'ring'; d.style.left = p.x + 'px'; d.style.top = p.y + 'px'; d.style.setProperty('--rc', col); $('#fx').appendChild(d); setTimeout(() => d.remove(), 900); }
function particles(p, ch, n, col, spread) {
  for (let i = 0; i < n; i++) {
    const d = document.createElement('div'); d.className = 'particle'; d.textContent = ch; d.style.color = col;
    d.style.left = p.x + 'px'; d.style.top = p.y + 'px'; const a = Math.random() * Math.PI * 2, r = (spread || 70) * (.5 + Math.random() * .7);
    d.style.setProperty('--dx', Math.cos(a) * r + 'px'); d.style.setProperty('--dy', Math.sin(a) * r - 20 + 'px'); d.style.animationDelay = (i * 25) + 'ms';
    $('#fx').appendChild(d); setTimeout(() => d.remove(), 1300);
  }
}
function travel(ch, from, to, n, col, gap) {
  for (let i = 0; i < n; i++) {
    const d = document.createElement('div'); d.className = 'traveler'; d.textContent = ch; d.style.color = col;
    d.style.left = from.x + 'px'; d.style.top = from.y + 'px'; $('#fx').appendChild(d);
    setTimeout(() => { d.style.transform = `translate(${to.x - from.x + (Math.random() * 20 - 10)}px,${to.y - from.y + (Math.random() * 20 - 10)}px) scale(.6)`; d.style.opacity = '.2'; }, 30 + i * (gap || 60));
    setTimeout(() => d.remove(), 900 + i * (gap || 60));
  }
}
function banner(t1, t2, cls, ms) { const d = document.createElement('div'); d.className = 'banner ' + (cls || ''); d.innerHTML = `<span class="b1">${t1}</span>${t2 ? `<span class="b2">${t2}</span>` : ''}`; if (ms) d.style.animationDuration = ms + 'ms'; $('#fx').appendChild(d); setTimeout(() => d.remove(), ms || 1500); }
function flash(cls) { const d = document.createElement('div'); d.className = cls; $('#fx').appendChild(d); setTimeout(() => d.remove(), 1200); }
function jolt(el, cls) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), 800); }
function seatBubble(i, txt) {
  const a = i === viewSeat(G.st) ? $('#handinfo') : $('#seat-' + i); if (!a) return;
  const b = document.createElement('div'); b.className = 'bubble'; b.textContent = txt;
  const r = rectOf(a); b.style.left = (r.x + r.w / 2) + 'px'; b.style.top = (i === viewSeat(G.st) ? r.y - 40 : r.y + r.h) + 'px';
  $('#fx').appendChild(b); setTimeout(() => b.remove(), 3300);
}

function moveFly(d, to, o) {
  const c = d.firstElementChild, r = rectOf(c); const html = d.innerHTML; d.remove();
  return flyCard(html, { x: r.x, y: r.y, w: r.w }, to, o);
}
async function settlePending(ns) {
  const P = G.pend; if (!P) return; G.pend = null;
  const field = rectOf($('#field')); const fw = Math.min(42, field.h * .62);
  const base = { x: field.x + field.w / 2 - fw / 2 + Math.min($$('#field .grp').length * 22, 90), y: field.y + 12 };
  await Promise.all(P.els.map((d, k) => moveFly(d, { x: base.x + k * fw * .55, y: base.y, w: fw }, { dur: 300, rot: (hash(P.c[k]) % 13) - 6 })));
  SFX.play('land');
  const grp = document.createElement('div'); grp.innerHTML = fieldGroupHTML(P.s, P.c, P.name);
  const fe = $('#field'); if ($('.hint', fe)) fe.innerHTML = ''; fe.appendChild(grp.firstElementChild);
}
function sprite(n, p, size, col, rot, cls) {
  const d = document.createElement('img'); d.src = 'img/fx/' + n + '.webp'; d.className = 'spr ' + (cls || '');
  d.style.left = p.x + 'px'; d.style.top = p.y + 'px'; d.style.width = size + 'px'; d.style.setProperty('--rot', (rot || 0) + 'deg');
  d.style.filter = `drop-shadow(0 0 6px ${col}) drop-shadow(0 0 12px ${col})`;
  $('#fx').appendChild(d); setTimeout(() => d.remove(), 700);
}
function impactBurst(p, col, sc) {
  const d = document.createElement('div'); d.className = 'impact'; d.style.left = p.x + 'px'; d.style.top = p.y + 'px'; d.style.setProperty('--ic', col); d.style.setProperty('--is', sc || 1);
  d.innerHTML = '<i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>'; $('#fx').appendChild(d); setTimeout(() => d.remove(), 700);
  sprite('spark' + (1 + ((Math.random() * 3) | 0)), p, 170 * (sc || 1), col, Math.random() * 360);
  sprite('circle1', p, 120 * (sc || 1), col, 0, 'grow');
}
// 적 무늬에 어울리는 무기 효과: ♠ 검격, ♥ 성스러운 저주의 빛, ♦ 화염구, ♣ 곤봉 강타
function weaponFx(s, p) {
  const fx = $('#fx');
  if (s === 'S') {
    sprite('slash4', p, 240, '#9fd0ff', -30, 'swipe'); setTimeout(() => sprite('slash4', p, 240, '#9fd0ff', 40, 'swipe'), 90);
    for (let k = 0; k < 3; k++) { const d = document.createElement('div'); d.className = 'slash steel'; d.style.left = (p.x - 110) + 'px'; d.style.top = (p.y - 3 + (k - 1) * 14) + 'px'; d.style.transform = `rotate(${[-28, 30, -8][k]}deg)`; d.style.animationDelay = k * 70 + 'ms'; fx.appendChild(d); setTimeout(() => d.remove(), 800); }
    impactBurst(p, '#d8ecff', 1.1);
  } else if (s === 'H') {
    const d = document.createElement('div'); d.className = 'pillar'; d.style.left = p.x + 'px'; d.style.top = p.y + 'px'; fx.appendChild(d); setTimeout(() => d.remove(), 900);
    particles(p, '✚', 10, '#ff8fa3', 100); impactBurst(p, '#ff9aa8', 1);
  } else if (s === 'D') {
    const d = document.createElement('div'); d.className = 'fireball'; d.style.left = p.x + 'px'; d.style.top = p.y + 'px'; fx.appendChild(d); setTimeout(() => d.remove(), 900);
    particles(p, '🔥', 9, '#ffa040', 110); impactBurst(p, '#ffb347', 1.3);
  } else {
    const d = document.createElement('div'); d.className = 'quake'; d.style.left = p.x + 'px'; d.style.top = p.y + 'px'; fx.appendChild(d); setTimeout(() => d.remove(), 900);
    particles(p, '✸', 10, '#d9a56a', 120); impactBurst(p, '#e0b07a', 1.4);
  }
}
// ---------- 적의 도발 대사 (가끔씩) ----------
const TAUNT = {
  reveal: { J: ['감히 내 성에 발을 들이다니!', '꼬맹이들이 겁도 없구나.', '한 놈씩 짓밟아 주마!', '여기서 돌아가라. 마지막 경고다.'], Q: ['무릎 꿇어라, 하찮은 것들.', '왕비의 분노를 맛보게 해 주지!', '잭들을 쓰러뜨렸다고 우쭐하지 마라.', '내 앞에선 숨소리도 조심해라.'], K: ['왕의 앞이다. 고개를 숙여라!', '여기가 너희의 무덤이다.', '내 왕좌는 피로 지켜진다!', '감히 왕에게 칼끝을 겨누는가!'] },
  weak: ['그게 공격이냐?', '간지럽구나.', '하품이 나오는군.', '모기가 무는 줄 알았다.'],
  hit: ['크윽…!', '건방진 것!', '이 정도로는 안 쓰러진다!', '제법이군…'],
  ouch: ['크아악! 이, 이럴 수가!', '아프잖아!!', '네 이놈…!', '크헉… 제법이구나!'],
  low: ['아직… 끝나지 않았다…', '이 몸이 쓰러질 리 없어!', '물러서지 않겠다…!'],
  immune: ['후후, 그 힘은 내게 통하지 않는다!', '내 문장 앞에선 무력하지.', '헛수고로군!'],
  attack: ['받아라!', '엎드려라!', '이것이 왕족의 힘이다!', '부서져라!', '도망칠 곳은 없다!'],
  blockedAll: ['방패 뒤에 숨어 봐야…!', '쳇, 단단하군.'],
  survived: ['운이 좋았군.', '다음엔 못 버틸걸?', '버티는 것도 거기까지다.'],
  yield: ['겁쟁이 녀석!', '도망치는 거냐?', '벌써 지친 건가?'],
  jester: ['광대 따위가 감히!', '이, 이 우스꽝스러운 놈이…!', '내 문장을 더럽히다니!'],
  kill: ['말도 안 돼… 내가…', '이 몸이… 쓰러지다니…', '크윽… 기억해 두마…'],
  exact: ['빛이… 따뜻하구나…', '저주가… 풀린다…', '고맙다… 이제 함께 싸우마.'],
  lose: ['하하하! 이 왕국은 영원히 내 것이다!', '어리석은 것들. 처음부터 승산은 없었다.']
};
function taunt(kind, enemy, chance) {
  if (chance != null && Math.random() > chance) return;
  const now = Date.now(); if (kind !== 'kill' && kind !== 'exact' && kind !== 'lose' && kind !== 'reveal' && now - (G.lastTaunt || 0) < 6000) return;
  let list = TAUNT[kind]; if (!list) return; if (!Array.isArray(list)) list = list[cRank(enemy)] || list.J;
  G.lastTaunt = now;
  const w = $('#enemy .ecard-wrap'); const r = w ? rectOf(w) : null; if (!r) return;
  const b = document.createElement('div'); b.className = 'ebubble'; b.textContent = list[(Math.random() * list.length) | 0];
  b.style.left = (r.x + r.w / 2) + 'px'; b.style.top = (r.y + 6) + 'px';
  $('#fx').appendChild(b); setTimeout(() => b.remove(), 2600);
}

const enemyCard = () => $('#enemy .enemy-card');
const enemyPt = () => { const r = rectOf($('#enemy .ecard-wrap')); return r ? cen(r) : { x: 180, y: 250 }; };

async function fxStart(st) {
  SFX.play('deal'); BGM.setBoss(false);
  setTimeout(() => taunt('reveal', st.enemy, 1), 2200);
  banner('모험 시작', `첫 상대: ${ROYAL[cRank(st.enemy)].ko} ${cName(st.enemy)}`, '', 1800);
  const tv = rectOf($('#tavernStack'));
  if (tv) for (let i = 0; i < st.n; i++) {
    if (i === viewSeat(st)) continue;
    for (let k = 0; k < 3; k++) flyCard(cardHTML(null, { back: true }), tv, cardRectAt(seatPoint(i), 24), { delay: k * 120 + i * 60, dur: 380, rot: 10 });
  }
  await sleep(700); SFX.play('reveal'); await sleep(900);
}

async function runFx(old, ns) {
  const vsOld = viewSeat(old);
  for (const f of ns.fx) {
    const h = FX[f.k];
    if (h) await h(f, old, ns, vsOld);
  }
  if (G.pend) await settlePending(ns);
}
const FX = {
  start: async () => { },
  play: async (f, old, ns, vs) => {
    SFX.play('card');
    const arena = rectOf($('#arena')), ew = rectOf($('#enemy .ecard-wrap')), n = f.c.length;
    const ep = enemyPt(), hw = Math.min(70, (ew ? ew.w : 150) * .42);
    const mine = f.s === vs;
    const els = await Promise.all(f.c.map(async (id, k) => {
      let from; const hc = mine ? $(`#hand .card[data-id="${id}"]`) : null;
      if (hc) { from = rectOf(hc); hc.style.visibility = 'hidden'; } else from = cardRectAt(seatPoint(f.s), 30);
      // 적 카드 앞에서 공격 대기(하스스톤처럼 들어 올린 상태)
      const hold = cardRectAt({ x: ep.x + (k - (n - 1) / 2) * hw * .6, y: ep.y + (ew ? ew.h * .42 : 80) }, hw);
      if (!mine) {
        const show = cardRectAt({ x: arena.x + arena.w / 2 + (k - (n - 1) / 2) * 70, y: arena.y + arena.h * .45 }, Math.min(92, arena.h * .4));
        const d = await flyCard(cardHTML(id), from, show, { dur: 380, rot: (k - (n - 1) / 2) * 5, keep: true, delay: k * 80 });
        SFX.play('fly'); await sleep(600);
        return moveFly(d, hold, { dur: 260, rot: (k - (n - 1) / 2) * 8 });
      }
      SFX.play('fly');
      return flyCard(cardHTML(id), from, hold, { dur: 360, rot: (k - (n - 1) / 2) * 8, delay: k * 70, keep: true });
    }));
    G.pend = { s: f.s, c: f.c, els: els, name: ns.players[f.s].name[0] };
    await sleep(140);
  },
  jester: async (f, old, ns) => {
    await settlePending(ns);
    SFX.play('jester'); flash('goldflash'); setTimeout(() => taunt('jester', ns.enemy, .75), 600);
    const p = enemyPt(); ring(p, '#c9ff7a'); particles(p, '✦', 14, '#d9ff9a', 110);
    banner('🃏 광대 등장!', `${SUIT[f.e].ko} 면역이 풀렸어요 · 반격 없음 · 다음 차례를 지목해요`, '', 1700);
    const im = $('#estat .imm'); if (im) { im.classList.add('off', 'crack'); im.lastChild.textContent = '면역 해제'; }
    await sleep(1300);
  },
  blocked: async (f, old, ns) => {
    SFX.play('blocked'); taunt('immune', ns.enemy, .6);
    const p = enemyPt(); floatText(`${SUIT[f.suit].sym} 면역!`, { x: p.x, y: p.y + 30 }, 'sm grey');
    jolt($('#estat .imm'), 'shake'); await sleep(600);
  },
  heal: async (f) => {
    SFX.play('heal');
    const d = rectOf($('#discardStack')), t = rectOf($('#tavernStack'));
    if (f.n && d && t) { travel('♥', cen(d), cen(t), Math.min(f.n, 10), '#ff7f98', 55); floatText(`♥ +${f.n}장 회복`, { x: cen(t).x + 10, y: t.y - 6 }, 'heal'); }
    if (!f.n) floatText('♥ 되살릴 버린 카드가 없어요', { x: enemyPt().x, y: enemyPt().y + 40 }, 'sm heal');
    await sleep(800);
    const tc = $('#pTavern .cnt'); if (tc) tc.textContent = (+tc.textContent || 0) + f.n;
  },
  draw: async (f, old, ns) => {
    if (!f.n) { floatText('뽑을 카드가 없어요', enemyPt(), 'sm'); await sleep(500); return; }
    SFX.play('draw', f.n);
    const t = rectOf($('#tavernStack')); if (!t) return;
    let k = 0; const jobs = [];
    // 시계 방향으로 한 장씩 나눠 주는 모습
    const got = f.got.slice(), order = [];
    let i = old.cur, left = f.n, guard = 0;
    while (left > 0 && guard++ < 100) { if (got[i] > 0) { order.push(i); got[i]--; left--; } i = (i + 1) % ns.n; }
    order.forEach(s => { jobs.push(flyCard(cardHTML(null, { back: true }), t, cardRectAt(seatPoint(s), s === viewSeat(ns) ? 50 : 26), { delay: k * 110, dur: 380, rot: 8 - Math.random() * 16, fade: s !== viewSeat(ns) })); k++; });
    floatText(`♦ ${f.n}장 보급`, { x: cen(t).x + 20, y: t.y - 6 }, 'gold');
    await Promise.all(jobs);
  },
  shield: async (f, old, ns) => {
    SFX.play('shield');
    const s = $('#estat .atk'); const r = rectOf(s);
    if (r) { ring(cen(r), '#8fc4ff'); floatText(`🛡 방패 +${f.n}`, { x: cen(r).x, y: r.y - 8 }, 'blue'); }
    const ep = enemyPt(); particles(ep, '◆', 8, '#9cd0ff', 90);
    const base = Engine.eStat(ns).atk, atk = Math.max(0, base - f.total);
    if (s) { s.innerHTML = `${ico('sword')}<b>${atk}</b><s>${base}</s>`; jolt(s, 'pop2'); }
    await sleep(750);
  },
  hit: async (f, old, ns) => {
    const ec = enemyCard(), wrap = $('#enemy .ecard-wrap'), p = enemyPt(), big = f.n >= 15;
    const P = G.pend;
    // 1) 들어 올린 카드가 적에게 내리꽂힘
    if (P && P.els.length) {
      SFX.play('whoosh');
      const er = rectOf(ec);
      await Promise.all(P.els.map((d, k) => moveFly(d, cardRectAt({ x: p.x + (k - (P.els.length - 1) / 2) * 18, y: p.y }, er ? er.w * .55 : 80), { dur: 150, rot: 0, keep: true, ease: 'cubic-bezier(.6,0,.9,.4)' })))
        .then(arr => { P.els = arr; });
    }
    // 2) 임팩트: 히트스톱 + 섬광 + 흔들림 + 퍽 + 신음
    SFX.play('impact', big); buzz(big ? [40, 30, 60] : 35);
    if (f.dbl) {
      SFX.play('slash');
      for (let k = 0; k < 2; k++) { const d = document.createElement('div'); d.className = 'slash'; d.style.left = (p.x - 110) + 'px'; d.style.top = (p.y - 3) + 'px'; d.style.transform = `rotate(${k ? -35 : 35}deg)`; d.style.animationDelay = k * 90 + 'ms'; $('#fx').appendChild(d); setTimeout(() => d.remove(), 700); }
    }
    impactBurst(p, big ? '#fff1c4' : '#ffe2b0', big ? 1.4 : 1);
    sprite('slash' + [1, 3, 4][(Math.random() * 3) | 0], p, big ? 260 : 200, '#ffd27a', Math.random() * 360, 'swipe');
    jolt(wrap, big ? 'hitbig' : 'hitstop'); jolt(ec, 'hitflash');
    if (big) jolt($('#app'), 'appshake');
    setTimeout(() => SFX.play('pain', ROYAL[cRank(ns.enemy)] ? 1.08 - (cVal(ns.enemy) - 10) * .012 : 1), 110);
    floatText(`-${f.n}${f.dbl ? '<small>×2</small>' : ''}`, { x: p.x, y: p.y - 10 }, (f.dbl ? 'x2' : '') + (big ? ' huge' : ''));
    particles(p, '✶', big ? 16 : 8, f.dbl ? '#b9ff9e' : '#ffcf8a', big ? 130 : 90);
    setHp(f.dmg, f.hp);
    // 3) 카드는 튕겨 나와 탁자로
    await sleep(260);
    await settlePending(ns);
    const left = f.hp - f.dmg;
    if (left > 0) {
      if (left <= f.hp * .25 && G.lowSaid !== ns.enemy) { G.lowSaid = ns.enemy; taunt('low', ns.enemy, 1); }
      else taunt(f.n <= 5 ? 'weak' : big ? 'ouch' : 'hit', ns.enemy, f.n <= 5 ? .5 : big ? .55 : .3);
    }
    await sleep(380);
  },
  kill: async (f) => {
    const ec = enemyCard(), wrap = $('#enemy .ecard-wrap'), p = enemyPt();
    if (G.pend) await settlePending(null);
    taunt(f.exact ? 'exact' : 'kill', f.e, 1); SFX.play('pain', .8);
    await sleep(500);
    if (wrap) wrap.classList.add('dying');
    if (f.exact) {
      SFX.play('exact'); flash('goldflash'); particles(p, '✦', 22, '#ffe08a', 140);
      banner('✨ 정화!', `${ROYAL[cRank(f.e)].ko} ${cName(f.e)}이(가) 아군이 되어 선술집 덱 맨 위로`, '', 1800);
      const t = rectOf($('#tavernStack'));
      if (ec && t) { const er = rectOf(ec); ec.style.visibility = 'hidden'; flyCard(cardHTML(f.e), er, t, { dur: 900, rot: -15, delay: 500 }); }
    } else {
      SFX.play('kill'); particles(p, '✸', 18, '#ff9a6a', 150);
      if (ec) ec.classList.add('dissolve');
      banner('💥 격파!', `${ROYAL[cRank(f.e)].ko} ${cName(f.e)}을(를) 무너뜨렸어요`, '', 1600);
    }
    await sleep(700);
    // 탁자 위 카드 정리 → 버린 더미
    const d = rectOf($('#discardStack'));
    $$('#field .card').forEach((c, k) => { const r = rectOf(c); c.style.visibility = 'hidden'; if (d) { flyCard(c.outerHTML, r, d, { dur: 420, delay: k * 60, rot: 20, fade: true }); if (k < 6) setTimeout(() => SFX.play('fly'), k * 60); } });
    if (!f.exact && d) { const er = rectOf(ec); if (er) flyCard(cardHTML(f.e), er, d, { dur: 500, fade: true }); }
    await sleep(800);
  },
  reveal: async (f, old, ns) => {
    const box = $('#enemy');
    const tmp = clone(ns); tmp.enemy = f.e; tmp.dmg = 0; tmp.cancelled = false; tmp.plays = [];
    G.enemyShown = null; renderEnemy(tmp, { deal: true });
    $('#field').innerHTML = '<span class="hint">이번 적에게 낸 카드가 여기에 쌓여요</span>';
    renderCastle(tmp);
    SFX.play('reveal'); buzz(30);
    const es = ROYAL[cRank(f.e)], s = cSuit(f.e);
    BGM.setBoss(cRank(f.e) === 'K');
    banner(`${SUIT[s].sym} ${es.ko} ${cName(f.e)}`, `공격 ${es.atk} · 체력 ${es.hp} · ${SUIT[s].ko} 면역`, 'red', 1900);
    setTimeout(() => taunt('reveal', f.e, cRank(f.e) === 'J' ? .7 : 1), 1100);
    particles(enemyPt(), '✹', 12, SUIT[s].color, 120);
    await sleep(1500);
  },
  atk: async (f, old, ns, vs) => {
    const p = seatPoint(f.s), e = ns.enemy;
    if (!f.n) { SFX.play('shield'); banner('🛡 완벽 방어!', '방패가 적의 공격을 모두 막았어요', 'blue', 1300); ring(enemyPt(), '#8fc4ff'); taunt('blockedAll', e, .6); await sleep(1000); return; }
    const wrap = $('#enemy .ecard-wrap'), er = rectOf(wrap);
    taunt('attack', e, .45);
    SFX.play('roar');
    if (!er) { await sleep(300); }
    else {
      // 하스스톤처럼 적 카드가 대상에게 날아와 들이받음
      wrap.style.visibility = 'hidden';
      let d = await flyCard(cardHTML(e, { cls: 'atkcard' }), er, { x: er.x, y: er.y - 14, w: er.w * 1.06 }, { dur: 200, rot: -5, keep: true });
      const tx = er.x + er.w / 2 + (p.x - (er.x + er.w / 2)) * .68, ty = er.y + er.h / 2 + (p.y - (er.y + er.h / 2)) * .68;
      SFX.play('whoosh');
      d = await moveFly(d, cardRectAt({ x: tx, y: ty }, er.w * .7), { dur: 190, rot: 6, keep: true, ease: 'cubic-bezier(.7,0,.9,.5)' });
      // 무기 효과 + 퍽 + 신음
      weaponFx(cSuit(e), p);
      SFX.play('weapon', cSuit(e)); SFX.play('impact', f.n >= 15);
      setTimeout(() => SFX.play('groan', [1, 1.12, 1.32, .9][f.s % 4]), 120);
      if (f.s === vs) { flash('redflash'); buzz([90, 40, 140]); jolt($('#hand'), 'shake'); jolt($('#app'), 'appshake'); }
      else jolt($('#seat-' + f.s), 'shake');
      floatText(`⚔ ${f.n}`, { x: p.x, y: p.y - 26 }, 'red');
      await sleep(330);
      await moveFly(d, er, { dur: 300, rot: 0 });
      wrap.style.visibility = '';
    }
    await sleep(250);
  },
  discard: async (f, old, ns, vs) => {
    SFX.play('discard');
    const d = rectOf($('#discardStack')); const mine = f.s === vs;
    await Promise.all(f.c.map((id, k) => {
      let from; const hc = mine ? $(`#hand .card[data-id="${id}"]`) : null;
      if (hc) { from = rectOf(hc); hc.style.visibility = 'hidden'; } else from = cardRectAt(seatPoint(f.s), 30);
      setTimeout(() => SFX.play('fly'), k * 80);
      return flyCard(cardHTML(id, { noname: true }), from, d || from, { dur: 420, delay: k * 80, rot: 25 });
    }));
    floatText(`버팀! -${sum(f.c, cVal)}`, seatPoint(f.s), 'sm'); taunt('survived', ns.enemy, .3);
    await sleep(200);
  },
  yield: async (f, old, ns) => { SFX.play('yield'); seatBubble(f.s, '🏳 양보할게요'); setTimeout(() => taunt('yield', ns.enemy, .5), 500); await sleep(800); },
  choose: async (f, old, ns) => { SFX.play('tap'); seatBubble(f.s, f.to === mySeat(ns) ? '👉 다음은 당신!' : `👉 다음은 ${ns.players[f.to].name} 님!`); await sleep(800); },
  solojester: async (f, old) => {
    SFX.play('solojester'); flash('goldflash'); banner('🃏 광대의 힘!', '손패를 모두 버리고 새로 받아요', '', 1500);
    const d = rectOf($('#discardStack'));
    $$('#hand .card').forEach((c, k) => { const r = rectOf(c); c.style.visibility = 'hidden'; flyCard(c.outerHTML, r, d || r, { dur: 400, delay: k * 50, rot: 30, fade: true }); });
    await sleep(900);
  },
  win: async () => { flash('goldflash'); banner('👑 승리!', '열두 왕족을 모두 무너뜨렸어요', '', 2200); await sleep(1200); },
  lose: async (f, old, ns) => { taunt('lose', ns.enemy, 1); flash('redflash'); banner('☠ 패배', '', 'red', 1800); await sleep(1400); }
};

// ---------- 시트들 ----------
function detailSheet(id, enemy) {
  const r = cRank(id);
  const extra = enemy && G.st && G.st.enemy === id ? `<div class="tip">지금 적: 체력 ${Engine.eStat(G.st).hp - G.st.dmg}/${Engine.eStat(G.st).hp} · 공격 ${Engine.enemyAtk(G.st)}${Engine.shield(G.st) ? ` (방패 ${Engine.shield(G.st)} 적용)` : ''}${G.st.cancelled ? ' · 광대로 면역 해제됨' : ''}</div>` : '';
  sheet(`<div class="detail">${cardHTML(id, { cls: 'shine' })}<div class="ttl">${cTitle(id)} · ${esc(cName(id))} <small style="color:var(--mute);font-weight:500">${esc(NAMES[id] ? NAMES[id][1] : '')}</small></div><div class="eff">${cEffect(id)}</div>${extra}<button class="btn ghost" style="width:100%" data-close>닫기</button></div>`, { center: true });
}
function gallerySheet() {
  let h = '<h2>카드 도감 (54장)</h2><p class="lead">카드를 누르면 효과를 볼 수 있어요.</p>';
  SUITS.forEach(s => { h += `<h3 style="color:${SUIT[s].color}">${SUIT[s].sym} ${SUIT[s].ko} — ${SUIT[s].pow}</h3><div class="gal">${RANKS.map(r => cardHTML(r + s)).join('')}</div>`; });
  h += `<h3>🃏 광대</h3><div class="gal">${cardHTML('JK1')}${cardHTML('JK2')}</div><button class="btn ghost" style="width:100%;margin-top:14px" data-close>닫기</button>`;
  sheet(h, { onOpen: p => $$('.card', p).forEach(c => c.onclick = () => detailSheet(c.dataset.id)) });
}
function rulesSheet() {
  const sr = s => `<div class="suitrow"><div class="sy" style="background:${SUIT[s].color}">${SUIT[s].sym}</div><div><b>${SUIT[s].ko} · ${SUIT[s].pow}</b><br>${SUIT[s].desc}</div></div>`;
  sheet(`<h2>규칙 배우기</h2>
  <div class="tip"><b>3줄 요약</b><br>① 카드를 내서 적(잭→퀸→킹)을 쓰러뜨려요. ② 못 쓰러뜨리면 적이 반격 — 손패를 버려 막아요. ③ 킹 4명까지 모두 쓰러뜨리면 승리, 한 명이라도 못 막으면 모두 패배!</div>
  <h3>준비</h3><ul><li>성(적) 덱: 잭 4 → 퀸 4 → 킹 4 순서로 쌓고 맨 위 잭부터 등장해요.</li><li>선술집 덱: 숫자 2~10, 동물 동료(A) 4장, 그리고 인원에 따른 광대.</li><li>1인 8장 · 2인 7장 · 3인 6장(광대 1) · 4인 5장(광대 2)</li></ul>
  <h3>차례 4단계</h3><ul><li><b>1. 카드 내기 또는 양보</b></li><li><b>2. 무늬 능력 발동</b> (빨강은 바로, 검정은 다음 단계에)</li><li><b>3. 피해 주기</b> — 누적 피해가 체력 이상이면 처치! 처치한 사람이 바로 다음 적과 이어서 싸워요.</li><li><b>4. 반격 받기</b> — 적 공격력만큼 손패 합을 버려야 해요. 못 버리면 패배.</li></ul>
  <h3>무늬 능력</h3>${sr('H')}${sr('D')}${sr('S')}${sr('C')}
  <p>하트와 다이아가 같이 발동하면 하트(치유)를 먼저 해요.</p>
  <h3>적의 능력치와 면역</h3><ul><li>잭: 공격 10 · 체력 20 / 퀸: 공격 15 · 체력 30 / 킹: 공격 20 · 체력 40</li><li>적은 자기와 같은 무늬의 능력에 면역이에요 (숫자 피해는 그대로 들어가요).</li></ul>
  <h3>콤보와 동물 동료</h3><ul><li>같은 숫자 2~4장을 합 10 이하로 묶어 낼 수 있어요 (2·2·2·2, 3·3·3, 4·4, 5·5 등). 모든 무늬 능력이 합계 값으로 발동!</li><li>동물 동료(A, 값 1)는 다른 카드 1장과 함께 낼 수 있어요 (광대 제외). 같은 무늬면 능력은 한 번만.</li></ul>
  <h3>딱 맞춰 처치 = 정화</h3><p>피해가 체력과 <b>정확히 같으면</b> 적이 정화되어 선술집 덱 맨 위로 들어가요. 손에 들어온 왕족은 잭 10 · 퀸 15 · 킹 20짜리 강력한 카드가 돼요!</p>
  <h3>🃏 광대</h3><p>혼자서만 낼 수 있고 값은 0. 지금 적의 면역을 없애고, 피해도 반격도 없이 <b>다음 차례를 직접 지목</b>해요. 이때만 "좋은 수가 있어요 / 부담돼요" 정도로 의견을 말할 수 있어요. 스페이드 적에게 쓰면 앞서 낸 스페이드도 방패로 적용돼요.</p>
  <h3>양보</h3><p>카드를 내지 않고 바로 반격을 받을 수 있어요. 단, 다른 모든 사람이 직전 차례에 연달아 양보했다면 양보할 수 없어요.</p>
  <h3>대화 규칙</h3><p>손패 내용을 알려 주면 안 돼요. "손패 3장이에요", "덱이 얼마 안 남았어요" 같은 공개 정보만 OK. 그래서 이 게임의 신호 버튼도 공개 정보와 응원만 보낼 수 있어요.</p>
  <h3>혼자 도전 (공식 1인 규칙)</h3><p>손패 8장. 광대 2장은 따로 두고 "손패를 모두 버리고 8장 새로 받기" 능력으로 써요(공격 전 또는 반격 받기 전). 광대 0번 사용 승리 = 금, 1번 = 은, 2번 = 동!</p>
  <h3>조작 팁</h3><ul><li>카드를 눌러 고르고, <b>꾹 누르면</b> 카드 설명을 볼 수 있어요.</li><li>아래 안내판에 이번 공격의 결과(피해·처치·위험)가 미리 보여요.</li><li>반격 때는 [추천 선택]이 가장 적게 잃는 조합을 골라 줘요.</li></ul>
  <button class="btn ghost" style="width:100%;margin-top:12px" data-close>닫기</button>`);
}
function logSheet() {
  const st = G.st; if (!st) return;
  sheet(`<h2>진행 기록</h2><div class="log">${st.log.slice().reverse().map(l => `<div>${esc(l)}</div>`).join('')}</div><button class="btn ghost" style="width:100%;margin-top:12px" data-close>닫기</button>`);
}
function emoteSheet() {
  const st = G.st, me = mySeat(st); if (me < 0) return;
  const list = ['👍 좋아요!', '💪 힘내요!', '😅 아슬아슬해요', '🙏 고마워요', '🎉 멋져요!', '🤔 고민 중…', `🃏 손패 ${st.players[me].hand.length}장이에요`, `📦 덱이 ${st.tavern.length}장 남았어요`];
  sheet(`<h2>응원 · 신호</h2><p class="lead">레지사이드는 손패 내용을 말할 수 없어요. 공개 정보와 응원만 보낼 수 있어요.</p><div class="emotes">${list.map((t, i) => `<button class="btn" data-e="${i}">${t}</button>`).join('')}</div><button class="btn ghost" style="width:100%;margin-top:12px" data-close>닫기</button>`, {
    onOpen: p => $$('[data-e]', p).forEach(b => b.onclick = () => {
      const t = list[+b.dataset.e]; closeSheet(); SFX.play('emote'); seatBubble(me, t);
      if (G.mode === 'online' && G.room) G.room.send({ t: 'emote', id: G.me, txt: t });
      else if (G.mode === 'ai') setTimeout(() => { const ai = G.st.players.findIndex(p => p.ai); if (ai >= 0) seatBubble(ai, ['👍 좋아요!', '💪 같이 가요!', '🙂 믿어요!'][(Math.random() * 3) | 0]); }, 900);
    })
  });
}
function chooseSheet() {
  const st = G.st; if (!st || st.step !== 'jester' || !canAct(st)) return;
  const sig = id => G.signals[id] === 'good' ? '<span class="sig">✋ 좋은 수가 있대요</span>' : G.signals[id] === 'bad' ? '<span class="sig">🙅 부담된대요</span>' : '';
  sheet(`<h2>🃏 다음 차례 지목</h2><p class="lead">누가 다음에 공격할까요? 동료들의 신호를 참고하세요.</p><div class="choose">${st.players.map((p, i) => `<button class="btn" data-s="${i}"><span><i class="pdot" style="background:${PCOL[i]}"></i>${esc(p.id === G.me ? '나 (' + p.name + ')' : p.name)} ${sig(p.id)}</span><small>손패 ${p.hand.length}장</small></button>`).join('')}</div>`, {
    lock: true, onOpen: p => $$('[data-s]', p).forEach(b => b.onclick = () => { closeSheet(); commit(Engine.chooseNext(G.st, +b.dataset.s)); })
  });
}
function endSheet() {
  const st = G.st; if (!st || st.phase !== 'over') return;
  const win = st.result === 'win', t = Math.round(((st.stats.end || Date.now()) - st.stats.start) / 1000);
  const ex = st.defeated.filter(d => d.exact).length;
  let medal = '';
  if (win && st.solo) medal = ['🥇 금빛 승리', '🥈 은빛 승리', '🥉 동빛 승리'][st.solo.used] || '';
  sheet(`<div style="text-align:center"><img src="${UIM(win ? 'trophy' : 'skull')}" class="medal" alt=""><h2 style="font-size:24px;margin-top:6px">${win ? '왕국에 평화가 찾아왔어요!' : '모험이 끝났어요…'}</h2>
    ${medal ? `<p style="font-size:18px;font-weight:800;color:var(--gold)">${medal}</p>` : ''}
    ${win ? '' : `<p class="lead">${esc(st.reason)}</p>`}
    <div class="endstats"><div><b>${st.defeated.length}/12</b>쓰러뜨린 적</div><div><b>${ex}</b>정화</div><div><b>${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}</b>걸린 시간</div></div>
    <div class="defeated">${st.defeated.map(d => cardHTML(d.e, { noname: true, cls: d.exact ? 'royal' : '' })).join('')}</div>
    <div class="row"><button class="btn" id="eHome">처음으로</button><button class="btn pri" id="eAgain">다시 하기</button></div>
    <button class="btn ghost" style="width:100%;margin-top:8px" data-close>탁자 보기</button></div>`, {
    center: true, onOpen: p => { $('#eHome', p).onclick = () => { closeSheet(); goHome(); }; $('#eAgain', p).onclick = () => { closeSheet(); playAgain(); }; }
  });
}
function playAgain() {
  if (G.mode === 'online') {
    if (!G.room || !G.st) return;
    if (G.st.host === G.me) hostRestart(); else { G.room.send({ t: 'again', id: G.me }); toast('방장에게 다시 하기를 요청했어요'); }
    return;
  }
  const c = G.cfg || { mode: G.mode, n: G.st ? G.st.n : 1 }; startLocal(c.mode, c.n);
}
function goHome() { BGM.setBoss(false); netStop(); resetView(); G.mode = null; show('title'); renderTitle(); }
function menuSheet() {
  sheet(`<h2>메뉴</h2><div class="col">
    ${G.mode === 'online' ? '<button class="btn kakao" id="mInv">카카오톡으로 친구 초대</button>' : ''}
    <button class="btn" id="mHow">📖 게임 방법 1분 요약</button><button class="btn" id="mRule">${ico('book')} 규칙 자세히</button><button class="btn" id="mGal">${ico('scroll')} 카드 도감</button>
    <button class="btn" id="mSet">${ico('cog')} 소리 · 배경음 설정</button>
    <button class="btn red" id="mHome">처음 화면으로</button></div>
    <button class="btn ghost" style="width:100%;margin-top:10px" data-close>계속하기</button>`, {
    onOpen: p => {
      if ($('#mInv', p)) $('#mInv', p).onclick = () => { closeSheet(); invite(); };
      $('#mRule', p).onclick = rulesSheet; $('#mHow', p).onclick = () => howToSheet(); $('#mGal', p).onclick = gallerySheet; $('#mSet', p).onclick = settingsSheet;
      $('#mHome', p).onclick = () => { closeSheet(); if (G.mode === 'online') confirmSheet('방에서 나갈까요? 링크로 다시 들어올 수 있어요.', '나가기', '취소', () => { if (G.room) G.room.send({ t: 'leave', id: G.me }); try { sessionStorage.removeItem('rg_room'); } catch (e) { } goHome(); }); else goHome(); };
    }
  });
}
function sw(on, id) { return `<button class="switch ${on ? 'on' : ''}" id="${id}"></button>`; }
function settingsSheet() {
  sheet(`<h2>소리 설정</h2>
    <div class="opt"><span>${ico('speaker')} 효과음</span>${sw(SFX.on, 'oSfx')}</div>
    <div class="opt"><span>효과음 크기</span><input type="range" min="0" max="1" step="0.05" value="${SFX.vol}" id="oSv"></div>
    <div class="opt"><span>${ico('music')} 배경음</span>${sw(BGM.on, 'oBgm')}</div>
    <div class="opt"><span>배경음 크기</span><input type="range" min="0" max="1" step="0.05" value="${BGM.vol}" id="oBv"></div>
    <button class="btn" style="width:100%;margin-top:12px" id="oPick">🎵 배경음 고르기 · 내 폰 음악 추가</button>
    <button class="btn ghost" style="width:100%;margin-top:8px" data-close>닫기</button>`, {
    onOpen: p => {
      $('#oSfx', p).onclick = e => { SFX.on = !SFX.on; e.currentTarget.classList.toggle('on', SFX.on); SFX.play('tap'); };
      $('#oBgm', p).onclick = e => { BGM.setOn(!BGM.on); e.currentTarget.classList.toggle('on', BGM.on); };
      $('#oSv', p).oninput = e => { SFX.vol = +e.target.value; }; $('#oSv', p).onchange = () => SFX.play('card');
      $('#oBv', p).oninput = e => BGM.setVol(+e.target.value);
      $('#oPick', p).onclick = bgmSheet;
    }
  });
}
function bgmSheet() {
  BGM.refresh().then(tracks => {
    const mine = tracks.filter(t => t.mine).length;
    sheet(`<h2>${ico('music')} 배경음 고르기</h2><p class="lead">던전 BGM 5곡 중에서 골라 들을 수 있어요. <b>킹과 싸울 때는 보스전 음악</b>이 자동으로 나와요. 폰에 있는 음악도 최대 4곡까지 추가할 수 있어요(이 폰에만 저장).</p>
      <div class="col" id="trk">${tracks.map(t => `<div class="trk ${BGM.on && BGM.cur === t.id ? 'on' : ''}"><button class="btn" data-t="${t.id}" style="flex:1;justify-content:flex-start">${BGM.on && BGM.cur === t.id ? '🔊' : '▶'} ${esc(t.name)}</button>${t.mine ? `<button class="btn sm ghost" data-del="${t.id}">삭제</button>` : ''}</div>`).join('')}</div>
      <label class="btn pri" style="width:100%;margin-top:12px;${mine >= 4 ? 'opacity:.4;pointer-events:none' : ''}">📁 내 폰 음악 추가 (${mine}/4)<input type="file" accept="audio/*" multiple id="addm" style="display:none"></label>
      <div class="row" style="margin-top:8px"><button class="btn" id="bRnd">🔀 무작위</button><button class="btn" id="bOff">${BGM.on ? '🔇 끄기' : '🔈 켜기'}</button></div>
      <div class="opt"><span>배경음 크기</span><input type="range" min="0" max="1" step="0.05" value="${BGM.vol}" id="bv"></div>
      <button class="btn ghost" style="width:100%;margin-top:8px" data-close>닫기</button>`, {
      onOpen: p => {
        $$('[data-t]', p).forEach(b => b.onclick = () => { BGM.select(b.dataset.t); SFX.play('tap'); bgmSheet(); });
        $$('[data-del]', p).forEach(b => b.onclick = () => BGM.remove(b.dataset.del).then(bgmSheet));
        $('#addm', p).onchange = e => BGM.add(e.target.files).then(r => { toast(r.added ? `${r.added}곡을 넣었어요 🎵` : '더 넣을 수 없어요 (최대 4곡)'); if (r.skipped > 0 && r.added) toast(`${r.skipped}곡은 4곡 제한으로 빠졌어요`); bgmSheet(); }).catch(() => toast('음악을 저장하지 못했어요'));
        $('#bRnd', p).onclick = () => { const t = BGM.shuffle(); toast('🎵 ' + esc(t.name)); bgmSheet(); };
        $('#bOff', p).onclick = () => { BGM.setOn(!BGM.on); bgmSheet(); };
        $('#bv', p).oninput = e => BGM.setVol(+e.target.value);
      }
    });
  });
}

// ---------- 온라인 ----------
function onlineSheet() {
  sheet(`<h2>친구와 온라인</h2><p class="lead">방을 만들고 카카오톡으로 링크를 보내면, 친구는 링크 한 번 눌러 바로 들어와요. (2~4명)</p>
    <div class="field-in"><label>내 이름</label><input id="nm" maxlength="8" value="${esc(G.name)}"></div>
    <button class="btn pri" style="width:100%" id="mk">방 만들기</button>
    <div class="field-in" style="margin-top:16px"><label>받은 방 코드로 들어가기</label><input id="cd" class="code" maxlength="6" placeholder="ABC123"></div>
    <button class="btn" style="width:100%" id="jn">입장하기</button>
    <button class="btn ghost" style="width:100%;margin-top:8px" data-close>닫기</button>`, {
    onOpen: p => {
      $('#mk', p).onclick = () => { setName($('#nm', p).value); closeSheet(); createRoom(); };
      $('#jn', p).onclick = () => { setName($('#nm', p).value); const c = ($('#cd', p).value || '').trim().toUpperCase(); if (!/^[A-Z0-9]{6}$/.test(c)) { toast('방 코드 6자리를 넣어 주세요'); return; } closeSheet(); joinRoom(c, -1); };
    }
  });
}
function netStop() { clearInterval(G.joinTimer); if (G.room) G.room.stop(); G.room = null; }
function connecting(msg) { show('lobby'); $('#lobby').innerHTML = `<div style="margin:auto;text-align:center"><div class="spin"></div><p>${msg}</p><button class="btn ghost" id="cx">취소</button></div>`; $('#cx').onclick = goHome; }
function createRoom() {
  netStop(); resetView(); G.mode = 'online';
  const code = newRoomCode(); G.code = code;
  connecting('방을 여는 중…');
  G.room = new Room(code, -1, G.me, onNetState, onNetEvent);
  G.room.start().then(b => {
    G.b = b; saveRoom();
    G.room.setState({ phase: 'lobby', host: G.me, seats: [{ id: G.me, name: G.name }], code: code });
    setTimeout(invite, 400);
  }).catch(() => { toast('중계 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.'); goHome(); });
}
function joinRoom(code, b) {
  netStop(); resetView(); G.mode = 'online'; G.code = code;
  connecting(`방 ${code}에 들어가는 중…`);
  G.room = new Room(code, b, G.me, onNetState, onNetEvent);
  G.room.start().then(k => {
    G.b = k; saveRoom();
    const ask = () => { if (!G.room) return; const L = G.lobby; if (!L || !L.seats.some(s => s.id === G.me)) G.room.send({ t: 'join', id: G.me, name: G.name }); };
    ask(); clearInterval(G.joinTimer); G.joinTimer = setInterval(() => { if (G.lobby) ask(); else if (G.st) clearInterval(G.joinTimer); }, 2500);
    setTimeout(() => { if (G.room && !G.room.state) { $('#lobby').innerHTML = `<div style="margin:auto;text-align:center"><p>방을 찾지 못했어요.<br>코드를 확인하거나 링크를 다시 받아 주세요.</p><button class="btn" id="cx">처음으로</button></div>`; $('#cx').onclick = goHome; } }, 8000);
  }).catch(() => { toast('중계 서버에 연결하지 못했어요'); goHome(); });
}
function saveRoom() { try { sessionStorage.setItem('rg_room', JSON.stringify({ code: G.code, b: G.b })); } catch (e) { } }
function shareLink() { return location.origin + location.pathname + '?room=' + G.code + '&b=' + G.b; }
function invite() {
  const link = shareLink(), text = `레지사이드 한 판 같이 해요! 방 코드 ${G.code}\n${link}`;
  sheet(`<h2>친구 초대</h2><p class="lead">아래 버튼으로 카카오톡에 보내면, 친구는 링크만 누르면 바로 들어와요.</p><div class="codebox">${esc(G.code)}</div>
    <button class="btn kakao" style="width:100%" id="iK">카카오톡으로 보내기</button>
    <div class="row" style="margin-top:8px"><button class="btn" id="iS">다른 앱으로 공유</button><button class="btn" id="iC">링크 복사</button></div>
    <button class="btn ghost" style="width:100%;margin-top:8px" data-close>닫기</button>`, {
    onOpen: p => {
      $('#iK', p).onclick = () => { if (!kakaoShare(link)) { if (navigator.share) navigator.share({ title: '레지사이드 초대', text: `레지사이드 한 판 같이 해요! 방 코드 ${G.code}`, url: link }).catch(() => copyText(text)); else copyText(text); } };
      $('#iS', p).onclick = () => { if (navigator.share) navigator.share({ title: '레지사이드 초대', text: `레지사이드 한 판 같이 해요! 방 코드 ${G.code}`, url: link }).catch(() => { }); else copyText(text); };
      $('#iC', p).onclick = () => copyText(text);
    }
  });
}
function kakaoShare(link) {
  try {
    if (!(window.Kakao && Kakao.isInitialized && Kakao.isInitialized())) return false;
    const img = new URL('img/og.jpg', location.href.split('?')[0]).href;
    Kakao.Share.sendDefault({ objectType: 'feed', content: { title: '레지사이드 한글판 — 같이 왕을 무너뜨려요!', description: `방 코드 ${G.code} · 링크를 누르면 바로 입장`, imageUrl: img, link: { mobileWebUrl: link, webUrl: link } }, buttons: [{ title: '바로 입장하기', link: { mobileWebUrl: link, webUrl: link } }] });
    return true;
  } catch (e) { return false; }
}
function copyText(t) {
  const ok = () => toast('복사했어요! 카카오톡 대화창에 붙여넣어 보내세요.');
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok).catch(fb); else fb();
  function fb() { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); ok(); } catch (e) { toast(esc(t)); } a.remove(); }
}
function renderLobby() {
  const L = G.lobby; if (!L) return;
  show('lobby');
  const host = L.host === G.me, inRoom = L.seats.some(s => s.id === G.me);
  let seats = '';
  for (let i = 0; i < 4; i++) { const s = L.seats[i]; seats += s ? `<div class="seat full"><div class="av" style="--pc:${PCOL[i]}">${esc(s.name[0])}</div><div><b>${esc(s.name)}</b>${s.id === L.host ? ' 👑' : ''}${s.id === G.me ? ' <small style="color:var(--gold)">(나)</small>' : ''}<br><small style="color:var(--mute)">${isOnline(s.id) ? '준비 완료' : '연결 확인 중'}</small></div></div>` : `<div class="seat"><span class="wait">빈 자리 — 초대를 기다려요</span></div>`; }
  $('#lobby').innerHTML = `<div class="ribbon small"><h2 class="serif">함께할 모험가 모집</h2></div>
    <p class="lead" style="text-align:center;color:var(--mute)">방 코드</p><div class="codebox">${esc(G.code)}</div>
    <div class="seats">${seats}</div>
    <button class="btn kakao" id="lK">카카오톡으로 친구 초대</button>
    <div style="height:8px"></div>
    ${host ? `<button class="btn pri" id="lS">⚔ 모험 시작 (${L.seats.length}명)</button><p class="lead" style="text-align:center;font-size:12.5px;color:var(--mute)">${L.seats.length === 1 ? '혼자 시작하면 공식 1인 규칙으로 진행돼요' : '모두 들어오면 시작을 눌러 주세요'}</p>` : `<p class="lead" style="text-align:center">${inRoom ? '방장이 시작하기를 기다리는 중…' : '자리를 요청하는 중…'}</p>`}
    <button class="btn" id="lH">📖 기다리는 동안 게임 방법 보기</button>
    <button class="btn ghost" id="lX" style="margin-top:auto">나가기</button>`;
  $('#lK').onclick = () => { SFX.play('tap'); invite(); };
  if ($('#lS')) $('#lS').onclick = () => { SFX.play('tap'); hostStart(); };
  if ($('#lH')) $('#lH').onclick = () => { SFX.play('tap'); howToSheet(); };
  if (!G.howShown && lsGet('rg_howto', '') !== 'skip' && !host) { G.howShown = 1; setTimeout(() => { if (G.lobby && !$('#sheet.on')) howToSheet(); }, 600); }
  $('#lX').onclick = () => { if (G.room) G.room.send({ t: 'leave', id: G.me }); try { sessionStorage.removeItem('rg_room'); } catch (e) { } goHome(); };
}
function hostStart() {
  const L = G.lobby; if (!L || L.host !== G.me) return;
  const st = Engine.newGame(L.seats.map(s => ({ id: s.id, name: s.name })));
  st.gid = rid(8); st.host = G.me; st.mode = 'online';
  G.room.setState(st);
}
function hostRestart() {
  const o = G.st; if (!o) return;
  const st = Engine.newGame(o.players.map(p => ({ id: p.id, name: p.name })));
  st.gid = rid(8); st.host = o.host; st.mode = 'online';
  G.room.setState(st);
}
function onNetState(st) { enqueue(clone(st)); }
function onNetEvent(ev) {
  if (ev.t === 'net') { G.netOk = ev.ok; if (G.st) renderTop(G.st); if (!ev.ok) toast('연결이 잠시 끊겼어요. 다시 연결하는 중…'); return; }
  if (ev.id) G.seen[ev.id] = Date.now();
  const r = G.room; if (!r || !r.state) return;
  const S = r.state;
  if (ev.t === 'join' && S.phase === 'lobby' && S.host === G.me && !S.seats.some(s => s.id === ev.id)) {
    if (S.seats.length >= 4) return;
    const ns = clone(S); ns.seats.push({ id: ev.id, name: String(ev.name || '모험가').slice(0, 8) }); r.setState(ns); SFX.play('join'); toast(esc(ev.name) + ' 님이 들어왔어요');
  } else if (ev.t === 'leave' && S.phase === 'lobby' && S.host === G.me) {
    const ns = clone(S); ns.seats = ns.seats.filter(s => s.id !== ev.id || s.id === S.host); r.setState(ns);
  } else if (ev.t === 'emote' && G.st) { const i = G.st.players.findIndex(p => p.id === ev.id); if (i >= 0) { seatBubble(i, ev.txt); SFX.play('emote'); } }
  else if (ev.t === 'sig' && G.st) { G.signals[ev.id] = ev.k; const i = G.st.players.findIndex(p => p.id === ev.id); if (i >= 0) { seatBubble(i, ev.k === 'good' ? '✋ 좋은 수가 있어요' : '🙅 다음은 부담돼요'); SFX.play('emote'); } if ($('#sheet.on .choose')) chooseSheet(); }
  else if (ev.t === 'again' && S.phase === 'over' && S.host === G.me) hostRestart();
  else if (ev.t === 'hb' && G.lobby && S.phase === 'lobby') { /* 로비 표시 갱신 */ }
}
setInterval(() => { if (G.mode === 'online' && G.st && !G.busy) { renderSeats(G.st, {}); renderActions(G.st); placeMarker(); } else if (G.lobby) renderLobby(); }, 5000);

// ---------- 시작 ----------
function boot() {
  renderTitle();
  document.addEventListener('pointerdown', () => { SFX.init(); BGM.start(); }, { once: true });
  const q = new URLSearchParams(location.search), room = (q.get('room') || '').toUpperCase(), b = q.get('b') == null ? -1 : +q.get('b');
  if (/^[A-Z0-9]{6}$/.test(room)) {
    sheet(`<h2>모험 초대장</h2><p class="lead">친구가 레지사이드 한 판에 초대했어요! 방 코드 <b>${esc(room)}</b></p><div class="field-in"><label>내 이름</label><input id="nm2" maxlength="8" value="${esc(G.name)}"></div><button class="btn pri" style="width:100%" id="go">입장하기</button><button class="btn ghost" style="width:100%;margin-top:8px" data-close>나중에</button>`, {
      onOpen: p => { $('#go', p).onclick = () => { SFX.init(); BGM.start(); setName($('#nm2', p).value); closeSheet(); history.replaceState(null, '', location.pathname); joinRoom(room, b); }; }
    });
  } else if (!lsGet('rg_tip', '')) {
    lsSet('rg_tip', '1');
    setTimeout(() => sheet(`<h2>환영해요, 모험가님!</h2><div class="tip">레지사이드는 모두가 한 팀이 되어 <b>타락한 왕족 12명</b>을 무너뜨리는 협동 카드게임이에요.<br><br>• 카드를 눌러 고르고, <b>꾹 누르면</b> 설명이 나와요.<br>• 아래 안내판이 이번 공격의 결과를 미리 알려 줘요.<br>• 적의 피해를 <b>딱 맞추면</b> 그 적이 아군이 돼요!</div><div class="row"><button class="btn" id="t1">규칙 자세히</button><button class="btn pri" data-close>시작하기</button></div>`, { center: true, onOpen: p => { $('#t1', p).onclick = rulesSheet; } }), 400);
  }
}
boot();
