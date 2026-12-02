// 미라의 밤 — 타이틀 · 대기실 · 온라인 연결
import { GUESTS, ORDER, BOT_NAMES, guestCount, mysteryCount, randomSet, validSet, shuffle, img, gname } from './data.js?v=5';
import { Engine } from './engine.js?v=5';
import { Brain } from './ai.js?v=5';
import { Host, Client, makeCode } from './net.js?v=5';
import { GameUI, toast, modal, closeModal, zoomCard } from './ui.js?v=5';
import * as Audio from './audio.js?v=5';

const $ = s => document.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const show = id => { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id)); };
const { sfx } = Audio;

let mode = null;          // 'solo' | 'host' | 'client'
let host = null, client = null, engine = null, io = null;
let room = null;          // 방장: { players:[{name,bot,peer}], setMode, pick:[] }
let lobbyView = null;     // 참가자가 보는 대기실 상태
let lastWinner = null;
const myName = () => ($('#nameInput').value.trim() || '손님').slice(0, 8);

const ui = new GameUI((id, a) => {
  if (mode === 'client') client && client.send({ t: 'ans', id, a });
  else io && io.answer(id, a, 'local');
});

// ═════════ 방장 IO (엔진 ↔ 각 좌석)
class HostIO {
  constructor(seats) { this.seats = seats; this.brains = seats.map((s, i) => new Brain(i)); this.waits = new Map(); this.seq = 0; }
  info(i, m) {
    if (m.k) this.brains[i].onInfo(m.k);
    const s = this.seats[i];
    if (s.kind === 'local') ui.onInfo(m);
    else if (s.kind === 'remote') host && host.send(s.peer, { t: 'info', m });
  }
  sync(i, v) {
    const s = this.seats[i];
    if (s.kind === 'local') ui.onView(v);
    else if (s.kind === 'remote') host && host.send(s.peer, { t: 'view', v });
  }
  ask(i, p, ms) {
    const s = this.seats[i];
    const fb = () => this.brains[i].decide(p);
    if (s.kind === 'bot') {
      const d = p.type === 'turn' ? 1500 + Math.random() * 1700 : 700 + Math.random() * 1100;
      return sleep(d).then(fb);
    }
    return new Promise(res => {
      const id = ++this.seq;
      const timer = setTimeout(() => { this.waits.delete(id); res(fb()); }, (ms || 60000) + 800);
      this.waits.set(id, { res, timer, i, fb });
      if (s.kind === 'local') ui.onAsk(id, p, ms);
      else host && host.send(s.peer, { t: 'ask', id, p, ms });
    });
  }
  answer(id, a, from) {
    const w = this.waits.get(id); if (!w) return;
    const s = this.seats[w.i];
    if (from === 'local' ? s.kind !== 'local' : s.peer !== from) return;
    clearTimeout(w.timer); this.waits.delete(id); w.res(a || {});
  }
  toBot(i) {
    this.seats[i].kind = 'bot';
    for (const [id, w] of this.waits) if (w.i === i) { clearTimeout(w.timer); this.waits.delete(id); w.res(w.fb()); }
  }
}

// ═════════ 타이틀
function initTitle() {
  try { $('#nameInput').value = localStorage.getItem('mummy-name') || ''; } catch (e) {}
  $('#nameInput').onchange = () => { try { localStorage.setItem('mummy-name', myName()); } catch (e) {} };
  const first = () => { Audio.unlock(); $('#tapMusic').style.display = 'none'; };
  document.addEventListener('pointerdown', first, { once: false, passive: true });
  document.addEventListener('click', e => { if (e.target.closest('.pv, .slots')) return; if (e.target.closest('button, .card, .sc, .seat, .gp, .mslot, .accrow, .pk, label.btn')) sfx('click'); }, true);
  $('#btnSolo').onclick = () => openRoom('solo');
  $('#btnHost').onclick = () => openRoom('host');
  $('#btnJoinOpen').onclick = () => { $('#mainMenu').classList.add('hidden'); $('#joinMenu').classList.remove('hidden'); $('#codeInput').focus(); };
  $('#btnJoinBack').onclick = () => { $('#joinMenu').classList.add('hidden'); $('#mainMenu').classList.remove('hidden'); };
  $('#btnJoin').onclick = () => { const c = $('#codeInput').value.trim().toUpperCase(); if (c.length !== 5) return toast('5글자 코드를 입력하세요'); joinRoom(c); };
  $('#btnRules').onclick = showRules; $('#tbRules').onclick = showRules;
  $('#btnSound').onclick = showSound; $('#tbMenu').onclick = () => showSound(true);
  $('#tbNotes').onclick = () => ui.openNotes();
  $('#tbLog').onclick = () => ui.openLog();
  $('#mclose').onclick = closeModal;
  $('#modal').onclick = e => { if (e.target.id === 'modal') closeModal(); };
  const rc = new URLSearchParams(location.search).get('room');
  if (rc) {
    $('#mainMenu').classList.add('hidden'); $('#joinMenu').classList.remove('hidden');
    $('#codeInput').value = rc.toUpperCase();
    $('#btnJoin').textContent = '초대받은 방에 입장하기';
    toast('🎟 초대장이 도착했습니다! 이름을 쓰고 입장하세요', 2600);
  }
}

// ═════════ 대기실
function openRoom(m) {
  Audio.unlock();
  try { localStorage.setItem('mummy-name', myName()); } catch (e) {}
  mode = m;
  room = { players: [{ name: myName(), bot: false, peer: null }], setMode: 'basic', pick: [] };
  if (m === 'solo') { for (let k = 0; k < 4; k++) addBot(); }
  show('room');
  $('#roomTitle').textContent = m === 'solo' ? '혼자 하기' : '친구 초대';
  $('#hostCtrl').classList.remove('hidden');
  $('#waitMsg').textContent = '';
  $('#codeBox').classList.toggle('hidden', m === 'solo');
  $('#shareBox').classList.toggle('hidden', m === 'solo');
  if (m === 'host') startHost();
  renderRoom();
}
function addBot() {
  if (room.players.length >= 8) return toast('최대 8명까지 가능합니다');
  const used = new Set(room.players.map(p => p.name));
  const name = shuffle(BOT_NAMES.slice()).find(n => !used.has(n)) || ('AI' + room.players.length);
  room.players.push({ name, bot: true, peer: null });
}
function startHost() {
  const code = makeCode();
  $('#roomCode').textContent = code;
  const link = `${location.origin}${location.pathname}?room=${code}`;
  $('#shareLink').value = link;
  host = new Host(code, {
    onOpen: () => toast('방이 열렸습니다! 친구를 초대하세요'),
    onError: (msg, retry) => { toast(msg); if (retry) { host.close(); startHost(); } },
    onMessage: (peer, msg) => onHostMsg(peer, msg),
    onLeave: peer => onPeerLeave(peer),
  });
  $('#btnShare').onclick = async () => {
    const data = { title: '미라의 밤 — 가면무도회 추리 게임', text: `🏺 미라의 밤에 초대합니다! 누르면 바로 입장 (코드 ${code})`, url: link };
    if (navigator.share) { try { await navigator.share(data); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    copy(link); toast('링크를 복사했어요! 카카오톡 대화방에 붙여넣으세요');
  };
  $('#btnCopy').onclick = () => { copy(link); toast('링크를 복사했습니다!'); };
}
function copy(t) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).catch(() => { const i = $('#shareLink'); i.select(); document.execCommand('copy'); }); }

function onHostMsg(peer, msg) {
  if (msg.t === 'hello') {
    if (engine && !engine.winner) { host.send(peer, { t: 'full', msg: '이미 게임이 진행 중입니다.' }); return; }
    if (room.players.length >= 8) {
      const bi = room.players.findIndex(p => p.bot);
      if (bi < 0) { host.send(peer, { t: 'full', msg: '방이 가득 찼습니다 (최대 8명).' }); return; }
      room.players.splice(bi, 1);
    }
    let name = String(msg.name || '손님').slice(0, 8);
    while (room.players.some(p => p.name === name)) name += '2';
    room.players.push({ name, bot: false, peer });
    sfx('chips'); toast(`🎭 ${esc(name)}님이 입장했습니다`);
    renderRoom();
  } else if (msg.t === 'ans') io && io.answer(msg.id, msg.a, peer);
}
function onPeerLeave(peer) {
  const i = room ? room.players.findIndex(p => p.peer === peer) : -1;
  if (i < 0) return;
  const nm = room.players[i].name;
  if (engine && !engine.winner && io) {
    const si = io.seats.findIndex(s => s.peer === peer);
    if (si >= 0) { io.toBot(si); engine.players[si].bot = true; engine.players[si].name = nm + '(AI)'; engine.sync(); }
    toast(`${esc(nm)}님의 연결이 끊겨 AI가 대신합니다`);
    room.players[i].bot = true; room.players[i].peer = null;
  } else { room.players.splice(i, 1); toast(`${esc(nm)}님이 나갔습니다`); renderRoom(); }
}
function broadcastLobby() {
  if (!host || !room) return;
  room.players.forEach((p, i) => { if (p.peer) host.send(p.peer, { t: 'lobby', players: room.players.map(q => ({ name: q.name, bot: q.bot })), you: i, setMode: room.setMode, count: room.players.length }); });
}
function currentSet() {
  const n = room.players.length;
  if (room.setMode === 'pick') return room.pick;
  return null;
}
function renderRoom() {
  if (mode === 'client') return renderClientRoom();
  const n = room.players.length;
  const list = room.players.map((p, i) => `<div class="seat-item${i === 0 ? ' me' : ''}"><div class="av"></div>${esc(p.name)}<span class="tag">${i === 0 ? (mode === 'host' ? '방장' : '나') : p.bot ? 'AI' : '친구'}</span></div>`);
  for (let k = n; k < 8; k++) list.push(`<div class="seat-item empty"><div class="av"></div>빈 자리</div>`);
  $('#seatList').innerHTML = list.join('');
  document.querySelectorAll('#setMode button').forEach(b => { b.classList.toggle('on', b.dataset.v === room.setMode); b.onclick = () => { room.setMode = b.dataset.v; if (b.dataset.v === 'pick' && !room.pick.length) room.pick = n >= 4 ? randomSet(n, false) : ['mummy']; renderRoom(); }; });
  $('#btnAddBot').onclick = () => { addBot(); renderRoom(); };
  $('#btnDelBot').onclick = () => { for (let i = room.players.length - 1; i > 0; i--) if (room.players[i].bot) { room.players.splice(i, 1); break; } renderRoom(); };
  const pg = $('#pickGrid');
  let hint = '';
  if (n < 4) hint = `⚠ 최소 4명이 필요합니다. (현재 ${n}명) — 친구를 초대하거나 AI를 추가하세요.`;
  else hint = `${n}명 → 손님 카드 ${guestCount(n)}장 (수수께끼 손님 ${mysteryCount(n)}장)`;
  if (room.setMode === 'pick') {
    pg.classList.remove('hidden');
    pg.innerHTML = ORDER.map(k => `<div class="pk${room.pick.includes(k) ? ' on' : ''}${k === 'mummy' ? ' lock' : ''}" data-k="${k}" style="background-image:url(${img.acc(k)})"></div>`).join('');
    pg.querySelectorAll('.pk').forEach(el => el.onclick = () => { const k = el.dataset.k; if (k === 'mummy') return; const i = room.pick.indexOf(k); if (i >= 0) room.pick.splice(i, 1); else room.pick.push(k); room.pick = ORDER.filter(x => room.pick.includes(x)); renderRoom(); });
    if (n >= 4) { const err = validSet(room.pick, n); hint += err ? `<br>⚠ ${err} (선택 ${room.pick.length}장)` : `<br>✔ 선택 완료 (${room.pick.map(gname).join(', ')})`; }
  } else { pg.classList.add('hidden'); if (room.setMode === 'basic') hint += '<br>입문용: 고급 손님(마법 거울·유령·도리언) 제외' + (n >= 7 ? ' — 7~8명은 고급 손님이 일부 섞입니다' : ''); else hint += '<br>고급 손님까지 무작위로 섞습니다'; }
  $('#setHint').innerHTML = hint;
  $('#btnStart').disabled = n < 4 || (room.setMode === 'pick' && !!validSet(room.pick, n));
  $('#btnStart').onclick = startGame;
  $('#btnLeave').onclick = leave;
  broadcastLobby();
}
function renderClientRoom() {
  const lv = lobbyView; if (!lv) return;
  const list = lv.players.map((p, i) => `<div class="seat-item${i === lv.you ? ' me' : ''}"><div class="av"></div>${esc(p.name)}<span class="tag">${i === 0 ? '방장' : p.bot ? 'AI' : i === lv.you ? '나' : '친구'}</span></div>`);
  for (let k = lv.players.length; k < 8; k++) list.push(`<div class="seat-item empty"><div class="av"></div>빈 자리</div>`);
  $('#seatList').innerHTML = list.join('');
  $('#waitMsg').innerHTML = `방장이 게임을 시작하기를 기다리는 중… (${lv.count}명)<br>손님 구성: ${{ basic: '기본', adv: '고급 포함', pick: '직접 고르기' }[lv.setMode]}`;
  $('#btnLeave').onclick = leave;
}

// ═════════ 게임 시작 (방장/혼자)
function startGame() {
  const n = room.players.length;
  if (n < 4) return;
  const guests = room.setMode === 'pick' ? room.pick.slice() : randomSet(n, room.setMode === 'adv');
  const order = room.players.map((p, i) => i);
  const seats = order.map(i => { const p = room.players[i]; return { kind: i === 0 ? 'local' : p.bot ? 'bot' : 'remote', peer: p.peer, name: p.name }; });
  io = new HostIO(seats);
  const first = lastWinner != null && lastWinner < n ? lastWinner : null;
  engine = new Engine({ players: seats.map(s => ({ name: s.name, bot: s.kind === 'bot' })), guests, first }, io);
  seats.forEach((s, i) => { if (s.kind === 'remote') host.send(s.peer, { t: 'start', me: i }); });
  enterGame();
  ui.onWin = f => afterWin(f);
  engine.run().then(w => { if (w) lastWinner = w.p; });
}
function enterGame() {
  ui.reset();
  show('game');
  Audio.playBgm('night');
}
function afterWin(f) {
  setTimeout(() => {
    const box = $('#winBtns'); if (!box) return;
    if (mode === 'client') { box.innerHTML = `<button class="btn" id="wbLeave">나가기</button><div class="hint center" style="flex:2">방장이 다음 게임을 준비합니다…</div>`; }
    else box.innerHTML = `<button class="btn gold" id="wbAgain">다시 하기</button><button class="btn" id="wbRoom">대기실로</button>`;
    if ($('#wbAgain')) $('#wbAgain').onclick = () => { $('#ov').className = 'ov'; $('#ov').innerHTML = ''; if (host) room.players.forEach(p => p.peer && host.send(p.peer, { t: 'again' })); startGame(); };
    if ($('#wbRoom')) $('#wbRoom').onclick = () => { $('#ov').className = 'ov'; engine = null; io = null; if (host) room.players.forEach(p => p.peer && host.send(p.peer, { t: 'toRoom' })); show('room'); Audio.playBgm('lobby'); renderRoom(); };
    if ($('#wbLeave')) $('#wbLeave').onclick = leave;
  }, 1200);
}

// ═════════ 참가자
function joinRoom(code) {
  Audio.unlock();
  try { localStorage.setItem('mummy-name', myName()); } catch (e) {}
  mode = 'client';
  toast('방에 연결하는 중…', 4000);
  client = new Client(code, myName(), {
    onOpen: () => { show('room'); $('#roomTitle').textContent = '대기실'; $('#hostCtrl').classList.add('hidden'); $('#codeBox').classList.remove('hidden'); $('#roomCode').textContent = code; $('#shareBox').classList.add('hidden'); $('#waitMsg').textContent = '연결되었습니다!'; toast('입장했습니다! 🎭'); sfx('chips'); history.replaceState(null, '', location.pathname); },
    onMessage: msg => onClientMsg(msg),
    onClose: () => { if (mode === 'client') { toast('방과의 연결이 끊어졌습니다'); backToTitle(); } },
    onError: m => { toast(m, 3000); },
  });
}
function onClientMsg(msg) {
  switch (msg.t) {
    case 'lobby': lobbyView = msg; if (!$('#game').classList.contains('active')) { show('room'); renderClientRoom(); } break;
    case 'full': toast(msg.msg, 3000); backToTitle(); break;
    case 'start': enterGame(); ui.onWin = f => afterWin(f); break;
    case 'again': $('#ov').className = 'ov'; break;
    case 'toRoom': $('#ov').className = 'ov'; show('room'); Audio.playBgm('lobby'); renderClientRoom(); break;
    case 'view': ui.onView(msg.v); break;
    case 'info': ui.onInfo(msg.m); break;
    case 'ask': ui.onAsk(msg.id, msg.p, msg.ms); break;
  }
}
function leave() {
  modal(`<h2>나가기</h2><p>정말 게임에서 나갈까요?</p><div class="row2"><button class="btn gold" id="lvY">나가기</button><button class="btn" id="lvN">계속하기</button></div>`);
  $('#lvY').onclick = () => { closeModal(); backToTitle(); };
  $('#lvN').onclick = closeModal;
}
function backToTitle() {
  if (engine) engine.stopped = true;
  try { host && host.close(); } catch (e) {} try { client && client.close(); } catch (e) {}
  host = client = engine = io = null; room = null; mode = null; lobbyView = null;
  ui.reset(); closeModal();
  $('#joinMenu').classList.add('hidden'); $('#mainMenu').classList.remove('hidden');
  show('title'); Audio.playBgm('lobby');
}

// ═════════ 규칙 · 소리
function showRules() {
  modal(`<h2>미라의 밤 — 게임 규칙</h2>
  <p>미라의 저주로 박물관 전시물들이 살아나 가면무도회에 몰래 섞였습니다! 질문하고, 춤추고, <b>모든 손님의 정체를 가장 먼저 맞히는</b> 사람이 승리합니다.</p>
  <h4>준비</h4><ul><li>인원에 따라 손님 카드를 고릅니다: 4명 6장 · 5~6명 7장 · 7명 8장 · 8명 9장 (미라는 항상 포함)</li>
  <li>미라를 뺀 카드를 섞어 가운데에 뒷면으로 <b>수수께끼 손님</b>을 놓습니다 (4~5명: 2장, 6명 이상: 1장). 미라는 수수께끼 손님이 될 수 없습니다.</li>
  <li>남은 카드에 미라를 섞어 한 장씩 나눠 받습니다. 내 카드는 나만 볼 수 있습니다.</li>
  <li>모두 「네」「아니요」 속삭임 카드를 1장씩 가집니다.</li></ul>
  <h4>내 차례 — 셋 중 하나</h4>
  <ul><li><b>질문하기:</b> 한 사람에게 "혹시 ○○인가요?"라고 묻습니다. 상대는 속삭임 카드로 <b>나에게만</b> 정직하게 답합니다. (능력으로 거짓말하는 손님 제외)</li>
  <li><b>춤 신청:</b> 상대가 수락하면 다른 사람들의 화면은 블라인드(커튼)로 가려지고, 두 사람만 서로 카드를 봅니다. 얼굴을 가리는 손님은 카드 뒷면을 보여 줍니다. 거절당하면 그 사람을 뺀 다른 사람에게 질문해야 합니다.</li>
  <li><b>고발하기:</b> 내 카드를 공개하고, 정체가 숨겨진 모든 사람 앞에 고발 카드를 놓습니다. 모두 속삭임 카드를 내고 섞어서 공개합니다. <b>전부 「네」면 승리!</b> 하나라도 「아니요」면 게임은 계속됩니다.</li></ul>
  <h4>알아두기</h4><ul><li>정체가 공개된 손님은 춤을 신청하거나 받을 수 없고, 고발에 답하지 않습니다. 질문·고발과 능력은 계속 쓸 수 있습니다. 단, "정체를 밝히고 ~" 능력은 쓸 수 없습니다.</li>
  <li>수수께끼 손님에게는 질문하거나 춤을 신청할 수 없습니다.</li><li>이웃 = 내 양옆 자리의 사람입니다.</li><li>능력이 동시에 생기면 현재 차례인 사람부터 시계 방향으로 처리합니다.</li>
  <li>몇몇 손님은 다른 승리 방법이 있지만, 누구든 완벽한 고발로 승리할 수 있습니다.</li></ul>
  <h4>손님 능력</h4>${ORDER.map(k => `<p><b style="color:var(--gold2)">${GUESTS[k].name}</b>${GUESTS[k].adv ? ' (고급)' : ''} — ${esc(GUESTS[k].short)}</p>`).join('')}
  <h4>조작 팁</h4><ul><li>위쪽의 작은 카드 줄은 이번 게임에 나온 손님입니다. 누르면 능력을 볼 수 있습니다.</li><li>📒 <b>노트</b>에서 추리표에 표시하며 정리하세요. 내가 알아낸 정보도 모아 보여 줍니다.</li><li>선택창의 카드는 길게 누르면 크게 볼 수 있습니다.</li></ul>`);
}
function showSound(inGame) {
  const pr = Audio.getPrefs();
  const mine = Audio.getMine();
  const pct = v => Math.round(v * 100);
  const vol = (id, label, val) => `<div class="vol"><span style="min-width:74px">${label}</span><input type="range" min="0" max="1" step="0.05" id="${id}" value="${val}"><b id="${id}v" style="min-width:30px;text-align:right">${pct(val)}</b></div>`;
  modal(`<h2>소리 설정</h2>
    <h4>전체 볼륨</h4>
    ${vol('vB', '배경음악', pr.bgm)}${vol('vM', '효과음 전체', pr.master)}${vol('vX', '기타 효과음', pr.misc)}
    <h4>상황별 효과음</h4>
    <p style="font-size:12px;color:#b9a98a;margin:0 0 6px">상황마다 소리를 고르고 볼륨을 따로 맞출 수 있어요. ▶ 를 누르면 미리 들립니다.</p>
    <div class="slots">${Audio.SLOTS.map(([k, n, opts]) => `<div class="slot-row" data-s="${k}">
      <div class="slot-top"><b>${n}</b><select data-s="${k}">${opts.map(([f, l]) => `<option value="${f}" ${pr.s[k].f === f ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="pv" data-s="${k}">▶</button></div>
      <div class="vol" style="margin:2px 0 0"><input type="range" min="0" max="1" step="0.05" data-sv="${k}" value="${pr.s[k].v}"><b data-svv="${k}" style="min-width:30px;text-align:right">${pct(pr.s[k].v)}</b></div></div>`).join('')}</div>
    <h4>배경음악</h4><div class="tracks" id="trk">${Audio.TRACKS.map(([k, n]) => `<button data-k="${k}" class="${pr.track === k ? 'on' : ''}">${n}</button>`).join('')}${mine.map(s => `<button data-k="u:${s.id}" class="${pr.track === 'u:' + s.id ? 'on' : ''}">♪ ${esc(s.name)}</button>`).join('')}</div>
    <h4>내 휴대폰 음악 추가</h4>
    <p style="font-size:12px;color:#b9a98a;margin:2px 0 8px">휴대폰에 있는 음악 파일(mp3 등)을 골라 배경음악으로 쓸 수 있어요. 이 기기에만 저장되고 다른 사람에게는 들리지 않습니다.</p>
    <label class="btn small" style="display:inline-block;width:auto">＋ 음악 파일 고르기<input type="file" id="mf" accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac" multiple style="display:none"></label>
    <div id="mineList" style="margin-top:8px">${mine.map(s => `<div class="logl" style="display:flex;align-items:center;gap:8px"><span style="flex:1">♪ ${esc(s.name)}</span><button class="btn small ghost" data-del="${s.id}">삭제</button></div>`).join('') || '<p style="font-size:12px;color:#8d7d66">아직 추가한 음악이 없습니다.</p>'}</div>
    ${inGame === true ? '<br><button class="btn ghost" id="sLeave">게임 나가기</button>' : ''}`);
  let t = 0; const throttle = f => { const n = Date.now(); if (n - t > 200) { t = n; f(); } };
  const bindVol = (id, k, fn) => { $('#' + id).oninput = e => { Audio.setPref(k, +e.target.value); $('#' + id + 'v').textContent = pct(+e.target.value); fn && throttle(fn); }; };
  bindVol('vB', 'bgm'); bindVol('vM', 'master', () => Audio.previewSlot('flip')); bindVol('vX', 'misc', () => sfx('pluck'));
  document.querySelectorAll('.slots select').forEach(sel => sel.onchange = () => { Audio.setSlot(sel.dataset.s, 'f', sel.value); Audio.previewSlot(sel.dataset.s); });
  document.querySelectorAll('.slots .pv').forEach(b => b.onclick = e => { e.stopPropagation(); Audio.previewSlot(b.dataset.s); });
  document.querySelectorAll('.slots [data-sv]').forEach(r => r.oninput = () => { const k = r.dataset.sv; Audio.setSlot(k, 'v', +r.value); document.querySelector(`[data-svv="${k}"]`).textContent = pct(+r.value); throttle(() => Audio.previewSlot(k)); });
  document.querySelectorAll('#trk button').forEach(b => b.onclick = () => { Audio.setPref('track', b.dataset.k); document.querySelectorAll('#trk button').forEach(x => x.classList.toggle('on', x === b)); });
  $('#mf').onchange = async e => { const n = await Audio.addMine([...e.target.files]); toast(n ? `🎵 음악 ${n}곡을 추가했습니다` : '음악 파일이 아닙니다'); showSound(inGame); };
  document.querySelectorAll('#mineList [data-del]').forEach(b => b.onclick = async () => { await Audio.delMine(+b.dataset.del); showSound(inGame); });
  if ($('#sLeave')) $('#sLeave').onclick = () => { closeModal(); leave(); };
}

window.addEventListener('beforeunload', e => { if (engine && !engine.winner && mode === 'host') { e.preventDefault(); e.returnValue = ''; } });
initTitle();
