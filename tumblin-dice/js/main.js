// TUMBLIN' DICE — 앱/게임 흐름 컨트롤러
import { Scene3D, PLAYER_COLORS } from './scene.js';
import { getBoard } from './board.js';
import { Physics, DT, mulberry32, flatQuat, parseTrajectory, HALF } from './physics.js';
import { audio } from './audio.js';
import * as R from './rules.js';
import { planShot } from './ai.js';
import { online, isConfigured } from './online.js';
import { KAKAO_JS_KEY, SHARE_BASE_URL } from './firebase-config.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('td_' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('td_' + k, JSON.stringify(v)); } catch { } },
};

const app = {
  scene: null, board: null, physics: null,
  boardId: store.get('board', 'A'),
  mode: null,           // 'ai' | 'practice' | 'online'
  state: null,          // rules state
  phase: 'idle',        // idle | aim | ai | wait | rolling | replay | post | summary | ended
  shot: null,
  cfg: null,
  pendingDie: null,
  startPos: 0.5,
  myUid: null,
  roomPlayers: {},
  roomMeta: null,
  stateQueue: [],
  busy: false,
  test: { shots: [] },
};
window.__td = app; // 디버그/테스트용

// ───────────────────────── 화면 전환 ─────────────────────────
const nav = [];
function show(id, { push = true } = {}) {
  document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
  if (id) { $(id).classList.remove('hidden'); if (push && nav[nav.length - 1] !== id) nav.push(id); }
}
function back() {
  nav.pop();
  const prev = nav[nav.length - 1];
  if (prev) show(prev, { push: false });
  else show(null);
}
function hideAll() { nav.length = 0; show(null); }
function inGame() { return !!app.state; }

let toastT;
function toast(msg, ms = 2200) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }
function banner(main, sub = '', ms = 1400) {
  const b = $('turnBanner'); b.innerHTML = `${esc(main)}${sub ? `<small>${esc(sub)}</small>` : ''}`; b.classList.add('show');
  clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('show'), ms);
}
function hint(msg) { const h = $('hint'); if (msg) { h.textContent = msg; h.classList.add('show'); } else h.classList.remove('show'); }
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ───────────────────────── 부팅 ─────────────────────────
async function boot() {
  app.scene = new Scene3D($('stage'));
  await app.scene.loadTextures();
  audio.init();
  setBoard(app.boardId);
  demoDrop();
  wireUI();
  requestAnimationFrame(loop);
  $('loading').classList.add('done');
  setTimeout(() => $('loading').remove(), 600);
  // 초대 링크로 들어온 경우
  const room = new URLSearchParams(location.search).get('room');
  if (room) openOnline(room.toUpperCase());
  else show('scrMenu');
}

function setBoard(id) {
  app.boardId = id; store.set('board', id);
  app.board = getBoard(id);
  app.physics = new Physics(app.board);
  app.scene.clearDice();
  app.scene.buildBoard(app.board);
  $('menuBoardName').textContent = id === 'A' ? 'A형 곡선' : 'B형 계단';
  document.querySelectorAll('.board-card').forEach(c => c.classList.toggle('on', c.dataset.board === id));
  ['aiBoard', 'onBoard'].forEach(s => segSet(s, id));
}

// 메뉴 배경: 주사위 몇 개를 실제 물리로 떨어뜨려 보여준다
function demoDrop() {
  const rand = mulberry32(7 + app.boardId.charCodeAt(0));
  const spots = app.boardId === 'A' ? [[0, 9], [-3, 12.5], [2.5, 14.5], [-1, 17.5], [0, 20.5], [5, 15.5]] : [[0, 10], [-2, 15], [2, 19], [-1, 22], [-8.5, 22], [3, 12.5]];
  spots.forEach(([x, z], i) => {
    const id = 'demo' + i;
    app.physics.addDie(id, i % 4);
    const b = app.physics.dice.get(id);
    b.position.set(x + (rand() - 0.5), 7 + i * 0.6, z);
    const q = flatQuat(rand); b.quaternion.set(q[0] + 0.3, q[1], q[2], q[3]); b.quaternion.normalize();
    b.angularVelocity.set((rand() - 0.5) * 8, (rand() - 0.5) * 8, (rand() - 0.5) * 8);
    b.st.landed = false;
    app.scene.addDie(id, i % 4);
  });
  app.phase = 'demo';
  app.shot = { demo: true, t: 0, settle: 0 };
}

// ───────────────────────── 메인 루프 ─────────────────────────
let lastT = performance.now(), accum = 0;
function loop(t) {
  const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
  if (app.phase === 'rolling' || app.phase === 'demo') simulate(dt);
  else if (app.phase === 'replay') replayTick(dt);
  if (app.aimJitter && app.pendingDie) {
    const m = app.scene.diceMeshes.get(app.pendingDie.id);
    if (m) { const j = app.aimJitter; m.position.x = app.pendingDie.pos.x + (Math.random() - 0.5) * j; m.position.z = app.pendingDie.pos.z + (Math.random() - 0.5) * j; m.rotation.y += (Math.random() - 0.5) * j * 0.6; }
  }
  app.scene.idle = !app.state;
  app.scene.render(dt);
  requestAnimationFrame(loop);
}

function simulate(dt) {
  const ph = app.physics, sh = app.shot;
  accum += dt;
  let n = 0;
  while (accum >= DT && n < 10) {
    ph.step(); accum -= DT; n++;
    sh.t += DT;
    for (const ev of ph.events) handlePhysEvent(ev);
    ph.events.length = 0;
    if (ph.isSettled()) sh.settle += DT; else sh.settle = 0;
    if ((sh.settle > 0.3 && sh.t > 0.4) || sh.t > 11) { accum = 0; finishShot(); return; }
  }
  if (n === 10) accum = 0; // 느린 기기: 따라잡기 대신 슬로모션
  // 메시 동기화 + 탈락 표시
  for (const [id, b] of ph.dice) {
    app.scene.syncDie(id, { x: b.position.x, y: b.position.y, z: b.position.z, qx: b.quaternion.x, qy: b.quaternion.y, qz: b.quaternion.z, qw: b.quaternion.w });
    if (b.st.out) app.scene.setDieOut(id, true);
  }
  audio.setAirSpin(ph.airSpinLevel());
  if (!sh.demo) cameraFollowPhysics();
}

function cameraFollowPhysics() {
  const ph = app.physics, sh = app.shot;
  const main = ph.dice.get(sh.id);
  // 낙하 중인 주사위가 있으면 추적
  let falling = null;
  for (const b of ph.dice.values()) if (b.st.fell && b.position.y > 0.55 && b.velocity.length() > 1) { falling = b; break; }
  if (falling) app.scene.follow(falling.position, 0.62);
  else if (main) {
    const sp = main.velocity.length();
    app.scene.follow(main.position, sp > 2 ? 0.48 : 0.25);
  }
}

function handlePhysEvent(ev) {
  audio.physEvent(ev);
  if (app.shot?.demo) return;
  if ((ev.type === 'land' && ev.v > 0.45) || (ev.type === 'clack' && ev.v > 0.5)) app.scene.shake(0.06 + ev.v * 0.14);
  if (ev.type === 'floor' && ev.v > 0.4) app.scene.shake(0.05);
  if (ev.type === 'fall') {
    app.scene.setDieOut(ev.id, true);
    const m = app.scene.diceMeshes.get(ev.id);
    if (m) floatAt(m.position, '탈락!', 'out');
    if (navigator.vibrate) try { navigator.vibrate(18); } catch { }
  }
  if (ev.type === 'clack' && ev.v > 0.55 && navigator.vibrate) try { navigator.vibrate(8); } catch { }
}

// ───────────────────────── 경기 시작 ─────────────────────────
function startLocalMatch(cfg) {
  app.mode = cfg.mode;
  app.cfg = cfg;
  if (cfg.board !== app.boardId || app.phase === 'demo') setBoard(cfg.board);
  const players = [];
  players.push({ name: cfg.name || '나', color: 0, kind: cfg.allAI ? 'ai' : 'human', level: cfg.allAI ? cfg.level : null });
  for (let i = 1; i < cfg.count; i++) players.push({ name: `AI ${['', '이반', '루카', '마테오'][i]}`, color: i, kind: 'ai', level: cfg.level });
  const st = R.newMatch({ players, board: cfg.board, rounds: cfg.rounds, dicePerPlayer: cfg.mode === 'practice' ? 6 : R.DICE_PER_PLAYER, gameId: (app.state?.gameId || 0) + 1 });
  app.mySeat = 0;
  enterMatch(R.withCurrent(st));
}

function enterMatch(state) {
  app.state = state;
  app.physics.clearDice(); app.scene.clearDice();
  rebuildDiceFromState(state);
  hideAll();
  $('hud').classList.remove('hidden');
  app.scene.follow(null);
  updateHUD();
  if (!store.get('tut', false) && app.mode !== 'online') { showTutorial(() => startTurn()); return; }
  startTurn();
}

function rebuildDiceFromState(state) {
  app.physics.clearDice(); app.scene.clearDice();
  for (const [id, d] of Object.entries(state.dice || {})) {
    app.physics.addDie(id, d.o);
    app.physics.setDieState(id, d);
    app.scene.addDie(id, state.players[d.o].color);
    app.scene.syncDie(id, d);
    app.scene.setDieOut(id, !!d.out);
  }
  app.pendingDie = null;
}

function isMine(seat) {
  const p = app.state.players[seat];
  if (app.mode === 'online') return p.uid === app.myUid;
  return p.kind === 'human';
}

async function startTurn() {
  const st = app.state;
  if (!st) return;
  rebuildDiceFromState(st); // 물리/화면을 상태와 정확히 일치시킴 (온라인·로컬 공통)
  updateHUD();
  if (st.phase === 'ended') { showResults(); return; }
  const seat = R.seatOf(st), p = st.players[seat];
  const id = R.nextDieId(st);
  // 출발대 위 대기 주사위
  const rand = mulberry32(hash(id + st.gameId));
  const q0 = flatQuat(rand);
  const sx = isMine(seat) ? app.startPos : 0.5;
  placePending(id, seat, q0, sx);
  app.scene.follow(null);
  const turnNo = R.thrownBy(st, seat) + 1;
  if (isMine(seat)) {
    app.phase = 'aim';
    banner(st.players.length > 1 ? '내 차례' : `${turnNo}번째 주사위`, `라운드 ${st.round} · ${turnNo}/${st.dpp}번째 주사위`);
    hint('화면을 누르고 던질 방향으로 끌었다 놓으세요');
    $('posCtl').classList.remove('hidden');
  } else if (p.kind === 'ai') {
    app.phase = 'ai';
    banner(`${p.name} 차례`, 'AI가 샷을 계산하는 중…', 1200);
    hint(''); $('posCtl').classList.add('hidden');
    runAI(seat, id, q0);
  } else {
    app.phase = 'wait';
    banner(`${p.name} 차례`, '상대의 샷을 기다리는 중', 1400);
    hint(''); $('posCtl').classList.add('hidden');
  }
}

function placePending(id, seat, q0, sx) {
  const st = app.board.start;
  if (!app.scene.diceMeshes.has(id)) app.scene.addDie(id, app.state.players[seat].color);
  const x = st.x1 + (st.x0 - st.x1) * sx;
  const pos = { x, y: st.y + HALF + 0.01, z: st.z };
  app.pendingDie = { id, seat, q0, sx, pos };
  app.scene.syncDie(id, { ...pos, qx: q0[0], qy: q0[1], qz: q0[2], qw: q0[3] });
}

function movePending(sx) {
  if (!app.pendingDie) return;
  const st = app.board.start, pd = app.pendingDie;
  pd.sx = sx; pd.pos.x = st.x1 + (st.x0 - st.x1) * sx;
  app.scene.syncDie(pd.id, { ...pd.pos, qx: pd.q0[0], qy: pd.q0[1], qz: pd.q0[2], qw: pd.q0[3] });
}

// ───────────────────────── 입력 (드래그 발사) ─────────────────────────
const drag = { on: false };
function wireInput() {
  const cv = app.scene.renderer.domElement;
  cv.addEventListener('pointerdown', (e) => {
    audio.unlock();
    if (app.phase !== 'aim' || !app.pendingDie) return;
    cv.setPointerCapture?.(e.pointerId);
    const y = app.pendingDie.pos.y;
    const w = app.scene.screenToPlane(e.clientX, e.clientY, y);
    if (!w) return;
    Object.assign(drag, { on: true, id: e.pointerId, sx: e.clientX, sy: e.clientY, w0: w, p: 0, dir: null });
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag.on || e.pointerId !== drag.id) return;
    const pd = app.pendingDie; if (!pd) return;
    const w = app.scene.screenToPlane(e.clientX, e.clientY, pd.pos.y); if (!w) return;
    let dx = w.x - drag.w0.x, dz = w.z - drag.w0.z;
    const pix = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);
    const minDim = Math.min(innerWidth, innerHeight);
    let p = Math.min(1, Math.max(0, (pix - 8) / (minDim * 0.42)));
    if (dz < 0.15 * Math.hypot(dx, dz) || Math.hypot(dx, dz) < 0.05) { // 뒤로 끌면 취소
      drag.p = 0; drag.dir = null;
      app.scene.hideAim(); setPower(0); app.aimJitter = 0; hint('앞쪽(위)으로 끌어야 던질 수 있어요 · 놓으면 취소');
      sendAim(null); return;
    }
    let ang = Math.atan2(dx, dz);
    ang = Math.max(-0.8, Math.min(0.8, ang));
    drag.dir = { x: Math.sin(ang), z: Math.cos(ang) }; drag.p = p;
    app.scene.showAim(pd.pos, drag.dir, p, PLAYER_COLORS[app.state.players[pd.seat].color].css);
    setPower(p); app.aimJitter = 0.012 + p * 0.05; hint('');
    sendAim({ sx: pd.sx, dx: drag.dir.x, dz: drag.dir.z, p });
  });
  const end = (e) => {
    if (!drag.on || e.pointerId !== drag.id) return;
    drag.on = false; app.aimJitter = 0; setPower(0); app.scene.hideAim();
    const pd = app.pendingDie;
    if (app.phase !== 'aim' || !pd) return;
    if (!drag.dir || drag.p < 0.05) { movePending(pd.sx); sendAim(null); hint('끌었다 놓아서 던지세요'); return; }
    const rand = mulberry32(hash(pd.id) ^ (Date.now() & 0xffff));
    launchShot({ sx: pd.sx, dx: drag.dir.x, dz: drag.dir.z, p: drag.p, spin: [rand() - 0.5, rand() - 0.5, rand() - 0.5], q0: pd.q0 });
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', (e) => { if (drag.on) { drag.on = false; app.aimJitter = 0; setPower(0); app.scene.hideAim(); } });
  $('startPos').addEventListener('input', (e) => { app.startPos = +e.target.value; if (app.phase === 'aim') movePending(app.startPos); });
}
function setPower(p) { $('powerMeter').classList.toggle('show', p > 0); $('powerMeter').querySelector('.fill').style.width = (p * 100).toFixed(0) + '%'; }
function sendAim(a) { if (app.mode === 'online' && online.code) online.sendAim(a); }

// ───────────────────────── 발사 / 정착 ─────────────────────────
function launchShot(input) {
  const pd = app.pendingDie; if (!pd) return;
  hint(''); $('posCtl').classList.add('hidden');
  sendAim(null);
  const ph = app.physics;
  ph.events.length = 0;
  if (!ph.dice.has(pd.id)) ph.addDie(pd.id, pd.seat);
  ph.startRecording();
  ph.launch(pd.id, input);
  app.shot = { id: pd.id, seat: pd.seat, input, t: 0, settle: 0, nudges: 0, rand: mulberry32(hash(pd.id) + 99), prevState: app.state };
  app.pendingDie = null;
  accum = 0;
  app.phase = 'rolling';
  if (navigator.vibrate) try { navigator.vibrate(14); } catch { }
}

function finishShot() {
  const ph = app.physics, sh = app.shot;
  if (sh.demo) { ph.forceStop(); app.phase = 'idle'; app.shot = null; audio.setAirSpin(0); return; }
  // 걸쳐서 기울어진 주사위는 살짝 흔들어 다시 안착 (최대 2회)
  if (sh.nudges < 2 && sh.t < 10.5) {
    const n = ph.nudgeCocked(sh.rand);
    if (n) { sh.nudges++; sh.settle = 0; return; }
  }
  ph.forceStop();
  audio.setAirSpin(0);
  const res = ph.evaluate();
  const finals = {};
  for (const id of ph.dice.keys()) finals[id] = ph.getDieState(id);
  const traj = ph.stopRecording();
  const prev = app.state;
  const next = R.applyShot(prev, res, finals);
  app.test.shots.push({ id: sh.id, input: sh.input, res: res[sh.id], t: sh.t });
  if (app.mode === 'online') {
    app.ownSeq = next.seq;
    online.submitShot(prev.seq, { by: app.myUid, id: sh.id, seat: sh.seat, input: sh.input, traj, gameId: prev.gameId }, next).catch(err => { console.warn(err); toast('동기화 오류 — 상태를 다시 불러옵니다'); });
  }
  afterShot(prev, next, sh.id);
}

async function afterShot(prev, next, thrownId) {
  app.phase = 'post';
  app.state = next;
  app.scene.follow(null);
  // 점수 팝업
  const last = next.lastRound && next.lastRound !== prev.lastRound && next.lastRound.round === prev.round ? next.lastRound : null;
  const diceNow = last ? Object.fromEntries(last.dice.map(d => [d.id, d])) : next.dice;
  const t = diceNow[thrownId];
  if (t) {
    const m = app.scene.diceMeshes.get(thrownId);
    if (m) {
      if (t.out) floatAt(m.position, '탈락', 'out');
      else floatAt(m.position, `${t.value} × ${t.mult} = ${t.points}`, t.points >= 12 ? 'big' : '');
    }
    audio.score(t.out ? 0 : t.points);
  }
  // 이번 샷으로 떨어진 다른 주사위
  for (const [id, d] of Object.entries(diceNow)) {
    if (id === thrownId) continue;
    const pd = prev.dice[id];
    if (pd && !pd.out && d.out) { const m = app.scene.diceMeshes.get(id); if (m) floatAt(m.position, `${prev.players[d.o].name} 주사위 탈락!`, 'out'); }
  }
  for (const [id, d] of Object.entries(diceNow)) app.scene.setDieOut(id, !!d.out);
  updateHUD();
  await sleep(1300);
  if (app.state !== next) return; // 이미 다른 상태로 넘어감
  if (last) { showRoundSummary(next, last); return; }
  startTurn();
}

// ───────────────────────── AI ─────────────────────────
async function runAI(seat, id, q0) {
  const st = app.state;
  const diceStates = Object.entries(st.dice).map(([did, d]) => ({ id: did, owner: d.o, ...d }));
  const p = st.players[seat];
  const plan = await planShot({ board: app.board, diceStates, seat, nPlayers: st.players.length, level: p.level || 'normal', seed: hash(id) });
  await sleep(plan.waitMs);
  if (app.state !== st || app.phase !== 'ai') return;
  const input = { ...plan.input, q0 };
  // 실제로 조준하는 연출: 위치 이동 → 화살표가 차오르며 흔들림 → 발사
  movePending(input.sx);
  const pd = app.pendingDie;
  const dur = 650, t0 = performance.now();
  await new Promise(res => {
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / dur);
      const e = 1 - Math.pow(1 - k, 2);
      app.scene.showAim(pd.pos, { x: input.dx, z: input.dz }, input.p * e, PLAYER_COLORS[p.color].css);
      app.aimJitter = 0.01 + input.p * e * 0.05;
      if (k < 1) requestAnimationFrame(tick); else res();
    };
    tick();
  });
  await sleep(180);
  app.aimJitter = 0; app.scene.hideAim();
  if (app.state !== st) return;
  launchShot(input);
}

// ───────────────────────── 온라인 재생 ─────────────────────────
function startReplay(shot, prev, next) {
  const tr = parseTrajectory(shot.traj);
  const id = shot.id;
  if (!app.scene.diceMeshes.has(id)) app.scene.addDie(id, prev.players[shot.seat].color);
  const tracks = new Map();
  for (const f of tr.frames) for (const d of f.dice) { if (!tracks.has(d.id)) tracks.set(d.id, []); tracks.get(d.id).push({ t: f.t * DT, ...d }); }
  app.replay = { tracks, events: tr.events.map(e => ({ ...e, time: e.t * DT })), evi: 0, t: 0, end: tr.steps * DT, prev, next, id, shotSeat: shot.seat };
  app.pendingDie = null;
  app.scene.hideAim();
  app.phase = 'replay';
}

function replayTick(dt) {
  const rp = app.replay; rp.t += dt;
  while (rp.evi < rp.events.length && rp.events[rp.evi].time <= rp.t) { handlePhysEvent(rp.events[rp.evi]); rp.evi++; }
  let air = 0, follow = null, falling = null;
  for (const [id, tr] of rp.tracks) {
    let i = 0; while (i < tr.length - 1 && tr[i + 1].t <= rp.t) i++;
    const a = tr[i], b = tr[Math.min(i + 1, tr.length - 1)];
    const k = b.t > a.t ? Math.max(0, Math.min(1, (rp.t - a.t) / (b.t - a.t))) : 0;
    const s = lerpState(a, b, k);
    if (rp.t >= a.t || i > 0) app.scene.syncDie(id, s);
    if (id === rp.id) { follow = s; if (b !== a) air = Math.max(air, Math.min(1, Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / Math.max(1e-3, b.t - a.t) / 30)); }
    if (s.y < 2.5 && s.y > 0.6 && app.scene.diceMeshes.get(id)?.userData.out) falling = s;
  }
  app.scene.follow(falling || follow, falling ? 0.6 : 0.42);
  if (rp.t > rp.end + 0.15) {
    app.phase = 'post';
    // 기록된 마지막 프레임(모든 주사위 최종 위치)으로 정확히 맞춤 → 모든 화면 동일
    for (const [id, tr] of rp.tracks) {
      const l = tr[tr.length - 1];
      const owner = rp.next.dice[id]?.o ?? rp.prev.dice[id]?.o ?? rp.shotSeat;
      if (!app.physics.dice.has(id)) app.physics.addDie(id, owner);
      app.physics.setDieState(id, l); app.scene.syncDie(id, l);
    }
    for (const [id, d] of Object.entries(rp.next.dice)) { if (app.physics.dice.has(id)) { app.physics.setDieState(id, d); app.scene.syncDie(id, d); } }
    audio.setAirSpin(0);
    afterShot(rp.prev, rp.next, rp.id);
  }
}
function lerpState(a, b, k) {
  let { qx, qy, qz, qw } = b;
  let dot = a.qx * qx + a.qy * qy + a.qz * qz + a.qw * qw;
  if (dot < 0) { qx = -qx; qy = -qy; qz = -qz; qw = -qw; }
  const o = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, qx: a.qx + (qx - a.qx) * k, qy: a.qy + (qy - a.qy) * k, qz: a.qz + (qz - a.qz) * k, qw: a.qw + (qw - a.qw) * k };
  const L = Math.hypot(o.qx, o.qy, o.qz, o.qw) || 1; o.qx /= L; o.qy /= L; o.qz /= L; o.qw /= L;
  return o;
}

// ───────────────────────── 라운드/결과 ─────────────────────────
function showRoundSummary(next, log) {
  app.phase = 'summary';
  const st = next;
  $('roundTitle').textContent = `라운드 ${log.round} 결과`;
  const rows = st.players.map((p, i) => {
    const chips = log.dice.filter(d => d.o === i).map(d => `<span class="dchip ${d.out ? 'out' : ''}">${d.out ? '탈락' : `${d.value}×${d.mult}=${d.points}`}</span>`).join('');
    return `<tr><td><div class="who"><span class="sw" style="background:${PLAYER_COLORS[p.color].css}"></span>${esc(p.name)}</div><div class="dchips">${chips}</div></td><td class="num">+${log.perPlayer[i]}</td><td class="num" style="font-size:16px;color:var(--muted)">${st.scores[i]}</td></tr>`;
  }).join('');
  $('roundTable').innerHTML = `<table class="score"><tr><th>플레이어 · 주사위</th><th style="text-align:right">이번</th><th style="text-align:right">합계</th></tr>${rows}</table>`;
  $('btnNextRound').textContent = st.phase === 'ended' ? '최종 결과 보기' : '다음 라운드';
  show('scrRound');
  log.dice.filter(d => !d.out && d.points > 0).forEach((d, i) => setTimeout(() => audio.score(d.points), 120 * i));
  clearTimeout(app.summaryT);
  app.summaryT = setTimeout(() => { if (app.phase === 'summary') continueAfterSummary(); }, 9000);
}
function continueAfterSummary() {
  clearTimeout(app.summaryT);
  if (app.phase !== 'summary') return;
  hideAll();
  rebuildDiceFromState(app.state);
  updateHUD();
  if (app.state.phase === 'ended') showResults(); else startTurn();
}

function showResults() {
  app.phase = 'ended';
  const st = app.state;
  const order = R.standings(st);
  const top = order[0].score;
  const winners = order.filter(o => o.score === top);
  const bd = R.bestDie(st);
  const single = st.players.length === 1;
  $('resultHead').innerHTML = single
    ? `<div class="crown">PRACTICE</div><div class="wn">${top}점</div><div class="ws">연습 기록${store.get('best_' + st.board, 0) < top ? ' · 최고 기록 갱신!' : ` · 최고 ${store.get('best_' + st.board, 0)}점`}</div>`
    : `<div class="crown">WINNER</div><div class="wn">${winners.map(w => esc(w.name)).join(' · ')}</div><div class="ws">${winners.length > 1 ? '공동 우승' : `${top}점으로 승리`}</div>`;
  if (single && store.get('best_' + st.board, 0) < top) store.set('best_' + st.board, top);
  const rows = order.map((o, rank) => {
    const chips = st.rounds_log.map(r => r.dice.filter(d => d.o === o.i).map(d => `<span class="dchip ${d.out ? 'out' : ''} ${bd && !d.out && d.id === bd.id ? 'best' : ''}">${d.out ? '탈락' : `R${r.round} ${d.value}×${d.mult}=${d.points}`}</span>`).join('')).join('');
    return `<tr class="${o.score === top ? 'win' : ''}"><td><div class="who">${rank + 1}. <span class="sw" style="background:${PLAYER_COLORS[o.color].css}"></span>${esc(o.name)}${o.score === top && !single ? ' 🏆' : ''}</div><div class="dchips">${chips}</div></td><td class="num">${o.score}</td></tr>`;
  }).join('');
  $('resultTable').innerHTML = `<table class="score"><tr><th>순위 · 주사위별 점수</th><th style="text-align:right">합계</th></tr>${rows}</table>`;
  $('bestDie').innerHTML = bd ? `최고 득점 주사위 — <b>${esc(st.players[bd.o].name)}</b> · 라운드 ${bd.round} · <b>${bd.value} × ${bd.mult} = ${bd.points}점</b>` : '살아남은 주사위가 없었습니다';
  show('scrResult');
  const meSeat = app.mode === 'online' ? st.players.findIndex(p => p.uid === app.myUid) : 0;
  if (single || winners.some(w => w.i === meSeat)) audio.win(); else audio.lose();
}

// ───────────────────────── HUD ─────────────────────────
function updateHUD(roundJustEndedPrev) {
  const st = app.state; if (!st) return;
  const cur = st.phase === 'ended' ? -1 : R.seatOf(st);
  const live = R.liveRoundPoints(roundJustEndedPrev ? { ...st, dice: {} } : st);
  $('players').innerHTML = st.players.map((p, i) => {
    const left = st.phase === 'ended' ? 0 : R.diceLeft(st, i);
    const pips = Array.from({ length: st.dpp }, (_, k) => `<i class="${k < st.dpp - left ? 'used' : ''}"></i>`).join('');
    const rp = app.roomPlayers && p.uid ? app.roomPlayers[p.uid] : null;
    const off = app.mode === 'online' && rp && rp.online === false;
    return `<div class="pchip ${i === cur ? 'turn' : ''}"><span class="sw" style="background:${PLAYER_COLORS[p.color].css}"></span><div><div class="nm">${esc(p.name)}${p.kind === 'ai' ? ' · AI' : ''}</div><div class="sub">${off ? '<span class="off">연결 끊김</span>' : `<span class="pips">${pips}</span>`}</div></div><div style="text-align:right"><div class="sc">${st.scores[i]}</div><div class="sub">${live[i] ? '+' + live[i] : ''}</div></div></div>`;
  }).join('');
  $('roundInfo').innerHTML = st.phase === 'ended' ? '경기 종료' : `라운드 <b>${st.round}</b> / ${st.rounds} · 남은 주사위 ${st.players.reduce((a, _, i) => a + R.diceLeft(st, i), 0)}개 · ${app.board.name}`;
  // 오프라인 플레이어 차례 넘기기
  const curP = cur >= 0 ? st.players[cur] : null;
  const offCur = app.mode === 'online' && curP && curP.uid !== app.myUid && app.roomPlayers[curP.uid]?.online === false;
  $('btnSkip').classList.toggle('hidden', !offCur);
}

function floatAt(pos, text, cls = '') {
  const s = app.scene.worldToScreen({ x: pos.x, y: pos.y + 0.9, z: pos.z });
  if (s.behind) return;
  const d = document.createElement('div'); d.className = 'floatTxt ' + cls; d.textContent = text;
  d.style.left = s.x + 'px'; d.style.top = s.y + 'px';
  $('floatLayer').appendChild(d); setTimeout(() => d.remove(), 1900);
}

// ───────────────────────── 튜토리얼 ─────────────────────────
function showTutorial(done) {
  let step = 0;
  const steps = document.querySelectorAll('.tut-step');
  const render = () => { steps.forEach(s => s.classList.toggle('hidden', +s.dataset.step !== step)); $('tutNext').textContent = step === steps.length - 1 ? '시작하기' : '다음'; };
  const finish = () => { store.set('tut', true); hideAll(); done && done(); };
  $('tutNext').onclick = () => { audio.click(); if (step < steps.length - 1) { step++; render(); } else finish(); };
  $('tutSkip').onclick = () => { audio.click(); finish(); };
  render(); show('scrTutorial');
}

// ───────────────────────── 온라인 ─────────────────────────
async function openOnline(code) {
  show('scrOnline');
  $('onName').value = store.get('name', '');
  if (code) { $('onCode').value = code; $('onCreateBox').classList.add('hidden'); $('onStatus').textContent = `초대받은 방 ${code} — 닉네임을 입력하고 입장하세요`; }
  else $('onCreateBox').classList.remove('hidden');
  if (!isConfigured() && new URLSearchParams(location.search).get('backend') !== 'local') {
    $('onStatus').innerHTML = '온라인 서버(Firebase)가 아직 설정되지 않았습니다.<br>README의 “Firebase 설정”을 따라 js/firebase-config.js 를 채워주세요.';
    return;
  }
  if (code && store.get('name', '')) joinRoom(code);
}

async function ensureOnline() {
  $('onStatus').textContent = '서버에 연결하는 중…';
  try { app.myUid = await online.init(); $('onStatus').textContent = ''; return true; }
  catch (e) {
    $('onStatus').innerHTML = e.message === 'NOT_CONFIGURED' ? 'Firebase 설정이 필요합니다 (README 참고)' : '연결 실패: ' + esc(e.message || e);
    return false;
  }
}

async function createRoom() {
  const name = $('onName').value.trim(); if (!name) { toast('닉네임을 입력하세요'); return; }
  store.set('name', name);
  if (!(await ensureOnline())) return;
  try {
    const code = await online.createRoom({ name, board: segGet('onBoard') || app.boardId, rounds: +segGet('onRounds') || 3 });
    enterLobby(code);
  } catch (e) { $('onStatus').textContent = e.message; }
}
async function joinRoom(code) {
  const name = $('onName').value.trim(); if (!name) { toast('닉네임을 입력하세요'); return; }
  code = (code || $('onCode').value).trim().toUpperCase(); if (!code) { toast('방 코드를 입력하세요'); return; }
  store.set('name', name);
  if (!(await ensureOnline())) return;
  try { await online.joinRoom(code, name); enterLobby(code); }
  catch (e) { $('onStatus').textContent = e.message; }
}

function enterLobby(code) {
  app.mode = 'online';
  history.replaceState(null, '', location.pathname + '?room=' + code + (new URLSearchParams(location.search).get('backend') === 'local' ? '&backend=local' : ''));
  $('lobbyCode').textContent = code;
  show('scrLobby');
  online.watch({
    onMeta: (m) => { app.roomMeta = m; renderLobby(); if (m && m.board && m.board !== app.boardId && !app.state) setBoard(m.board); },
    onPlayers: (p) => { app.roomPlayers = p || {}; renderLobby(); if (app.state) updateHUD(); },
    onState: (s) => onRemoteState(s),
    onAim: (a) => onRemoteAim(a),
  });
}

function renderLobby() {
  const m = app.roomMeta, ps = app.roomPlayers || {};
  if (!m) return;
  const list = Object.entries(ps).sort((a, b) => a[1].seat - b[1].seat);
  $('lobbyPlayers').innerHTML = list.map(([uid, p]) => `<li><span class="sw" style="background:${PLAYER_COLORS[p.seat % 4].css}"></span>${esc(p.name)}${uid === app.myUid ? ' (나)' : ''}<span class="tag">${uid === m.host ? '방장 · ' : ''}<span class="dot ${p.online === false ? 'off' : ''}"></span></span></li>`).join('');
  $('lobbyInfo').textContent = `${m.board === 'B' ? 'B형 계단 보드' : 'A형 곡선 보드'} · ${m.rounds}라운드 · ${list.length}/4명`;
  const host = m.host === app.myUid;
  $('btnLobbyStart').classList.toggle('hidden', !host);
  $('btnLobbyStart').disabled = list.length < 2;
  $('lobbyWait').textContent = host ? (list.length < 2 ? '친구를 초대하세요 (2명 이상이면 시작 가능)' : '') : '방장이 게임을 시작하기를 기다리는 중…';
}

async function hostStart(gameId = 1) {
  const m = app.roomMeta, ps = app.roomPlayers;
  const list = Object.entries(ps).filter(([, p]) => p.online !== false).sort((a, b) => a[1].seat - b[1].seat);
  if (list.length < 2) { toast('2명 이상 필요합니다'); return; }
  const players = list.map(([uid, p], i) => ({ name: p.name, color: i, kind: 'human', uid }));
  const st = R.withCurrent(R.newMatch({ players, board: m.board, rounds: m.rounds, gameId }));
  await online.startGame(st);
}

let remoteBusy = Promise.resolve();
function onRemoteState(s) {
  remoteBusy = remoteBusy.then(() => applyRemoteState(s)).catch(e => console.warn(e));
}
async function applyRemoteState(s) {
  if (!s) return;
  const cur = app.state;
  if (!cur || cur.gameId !== s.gameId || app.mode !== 'online' || !app.inOnlineMatch) {
    // 새 경기 시작 또는 재접속 복구
    app.inOnlineMatch = true;
    if (s.board !== app.boardId || app.phase === 'demo') setBoard(s.board);
    app.mode = 'online';
    enterMatch(s);
    if (s.phase === 'ended') showResults();
    return;
  }
  if (s.seq <= cur.seq) return;
  if (app.ownSeq === s.seq) return; // 내가 보낸 상태
  // 진행 중 애니메이션이 끝날 때까지 대기
  while (['rolling', 'replay', 'post', 'summary'].includes(app.phase)) await sleep(120);
  const base = app.state;
  if (s.seq !== base.seq + 1) { // 여러 수가 밀린 경우 → 바로 상태 복구
    enterMatch(s); return;
  }
  if (s.lastShot?.skipped) { app.state = s; toast(`${base.players[s.lastShot.seat].name}님 차례를 넘겼습니다`); if (s.lastRound && s.lastRound !== base.lastRound && s.lastRound.round === base.round) { showRoundSummary(s, s.lastRound); } else { rebuildDiceFromState(s); startTurn(); } return; }
  const shot = await online.getShot(base.gameId, base.seq);
  if (!shot || !shot.traj) { enterMatch(s); return; }
  app.scene.removeDie(app.pendingDie?.id);
  startReplay(shot, base, s);
}

function onRemoteAim(a) {
  if (!app.state || app.phase !== 'wait' || !app.pendingDie) return;
  if (!a || a.by === app.myUid) { app.scene.hideAim(); app.aimJitter = 0; return; }
  movePending(a.sx);
  app.scene.showAim(app.pendingDie.pos, { x: a.dx, z: a.dz }, a.p, PLAYER_COLORS[app.state.players[app.pendingDie.seat].color].css);
  app.aimJitter = 0.01 + a.p * 0.05;
}

async function skipCurrent() {
  const st = app.state; if (!st) return;
  const next = R.applyShot(st, {}, {}, { skipped: true });
  try {
    const res = await online.backend.tx(`rooms/${online.code}/state`, cur => (!cur || cur.seq !== st.seq) ? undefined : next);
    if (!res.committed) toast('이미 진행되었습니다');
  } catch (e) { toast('넘기기 실패: ' + e.message); }
}

// ───────────────────────── 공유 ─────────────────────────
function inviteUrl(code) {
  const base = SHARE_BASE_URL || (location.origin + location.pathname);
  const local = new URLSearchParams(location.search).get('backend') === 'local' ? '&backend=local' : '';
  return `${base}?room=${code}${local}`;
}
let kakaoReady = null;
function loadKakao() {
  if (!KAKAO_JS_KEY) return Promise.resolve(false);
  if (kakaoReady) return kakaoReady;
  kakaoReady = new Promise(res => {
    const s = document.createElement('script'); s.src = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.2/kakao.min.js'; s.crossOrigin = 'anonymous';
    s.onload = () => { try { if (!window.Kakao.isInitialized()) window.Kakao.init(KAKAO_JS_KEY); res(true); } catch { res(false); } };
    s.onerror = () => res(false);
    document.head.appendChild(s);
  });
  return kakaoReady;
}
async function share({ title, text, url }) {
  const ogImg = document.querySelector('meta[property="og:image"]').content;
  if (await loadKakao()) {
    try {
      window.Kakao.Share.sendDefault({ objectType: 'feed', content: { title, description: text, imageUrl: ogImg, link: { mobileWebUrl: url, webUrl: url } }, buttons: [{ title: '바로 플레이', link: { mobileWebUrl: url, webUrl: url } }] });
      return;
    } catch (e) { console.warn(e); }
  }
  if (navigator.share) { try { await navigator.share({ title, text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  copyText(url); toast('링크를 복사했어요. 카카오톡 채팅방에 붙여넣으세요');
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; }
  catch { const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch { } ta.remove(); return true; }
}

// ───────────────────────── UI 연결 ─────────────────────────
function segGet(id) { return document.querySelector(`#${id} button.on`)?.dataset.v; }
function segSet(id, v) { document.querySelectorAll(`#${id} button`).forEach(b => b.classList.toggle('on', b.dataset.v === String(v))); }

function wireUI() {
  wireInput();
  document.addEventListener('click', (e) => { if (e.target.closest('button')) audio.click(); }, true);
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => show(b.dataset.go)));
  document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', back));
  document.querySelectorAll('[data-action="online"]').forEach(b => b.addEventListener('click', () => openOnline()));
  document.querySelectorAll('[data-action="practice"]').forEach(b => b.addEventListener('click', () => startLocalMatch({ mode: 'practice', name: store.get('name', '나') || '나', count: 1, rounds: 1, board: app.boardId })));
  document.querySelectorAll('.seg').forEach(seg => seg.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    if (seg.id === 'aiBoard' || seg.id === 'onBoard') { setBoard(b.dataset.v); demoDrop(); }
  }));
  document.querySelectorAll('.board-card').forEach(c => c.addEventListener('click', () => { setBoard(c.dataset.board); demoDrop(); }));
  // AI
  $('aiName').value = store.get('name', '');
  const ai = store.get('ai', { count: '2', level: 'normal', rounds: '3' });
  segSet('aiCount', ai.count); segSet('aiLevel', ai.level); segSet('aiRounds', ai.rounds);
  $('btnStartAI').onclick = () => {
    const cfg = { mode: 'ai', name: $('aiName').value.trim() || '나', count: +segGet('aiCount'), level: segGet('aiLevel'), rounds: +segGet('aiRounds'), board: segGet('aiBoard') || app.boardId };
    store.set('name', $('aiName').value.trim()); store.set('ai', { count: String(cfg.count), level: cfg.level, rounds: String(cfg.rounds) });
    startLocalMatch(cfg);
  };
  // 사운드
  $('volSfx').value = audio.sfxVol; $('volBgm').value = audio.bgmVol; $('muteAll').checked = audio.muted;
  $('volSfx').oninput = (e) => audio.setSfx(+e.target.value);
  $('volBgm').oninput = (e) => audio.setBgm(+e.target.value);
  $('muteAll').onchange = (e) => audio.setMuted(e.target.checked);
  $('btnTestSound').onclick = async () => {
    audio.unlock();
    const seq = [['launch', 0.8], ['land', 0.9], ['bounce', 0.6], ['bounce', 0.35], ['clack', 0.85], ['bounce', 0.2], ['rollout', 0.5], ['fall', 0.6], ['floor', 0.8]];
    for (const [type, v] of seq) { audio.physEvent({ type, v, x: 0 }); await sleep(type === 'rollout' ? 500 : type === 'fall' ? 330 : 190); }
  };
  // HUD
  $('btnRules').onclick = () => show('scrRules');
  $('btnSoundHud').onclick = () => show('scrSound');
  $('btnPause').onclick = () => show('scrPause');
  $('btnResume').onclick = () => hideAll();
  $('btnQuit').onclick = () => quitToMenu();
  $('btnSkip').onclick = () => skipCurrent();
  $('btnNextRound').onclick = () => continueAfterSummary();
  $('btnToMenu').onclick = () => quitToMenu();
  $('btnRematch').onclick = () => rematch();
  $('btnShareResult').onclick = () => {
    const st = app.state; const o = st ? R.standings(st) : [];
    const url = app.mode === 'online' && online.code ? inviteUrl(online.code) : (SHARE_BASE_URL || location.origin + location.pathname);
    share({ title: "텀블링 다이스 결과", text: o.length ? `${o[0].name} ${o[0].score}점으로 승리! 다음 판 도전?` : '텀블링 다이스 한 판 어때요?', url });
  };
  // 온라인
  $('btnCreateRoom').onclick = () => createRoom();
  $('btnJoinRoom').onclick = () => joinRoom();
  $('btnLobbyStart').onclick = () => hostStart((app.state?.gameId || 0) + 1);
  $('btnCopyLink').onclick = async () => { await copyText(inviteUrl(online.code)); toast('초대 링크를 복사했어요'); };
  $('btnKakao').onclick = () => share({ title: "텀블링 다이스 초대", text: `방 코드 ${online.code} — 링크를 누르면 바로 입장합니다`, url: inviteUrl(online.code) });
  $('btnLeaveRoom').onclick = () => quitToMenu();
}

async function rematch() {
  if (app.mode === 'online') {
    const st = app.state;
    const next = R.withCurrent(R.newMatch({ players: st.players, board: st.board, rounds: st.rounds, gameId: st.gameId + 1 }));
    try {
      await online.backend.tx(`rooms/${online.code}/state`, cur => (!cur || cur.gameId !== st.gameId) ? undefined : next);
      await online.setStatus('playing');
    } catch (e) { toast('재대결 요청 실패'); }
    return;
  }
  startLocalMatch(app.cfg || { mode: 'ai', name: '나', count: 2, level: 'normal', rounds: 3, board: app.boardId });
}

async function quitToMenu() {
  if (app.mode === 'online') { await online.leave(); history.replaceState(null, '', location.pathname); app.inOnlineMatch = false; }
  app.state = null; app.mode = null; app.phase = 'idle'; app.pendingDie = null;
  clearTimeout(app.summaryT);
  $('hud').classList.add('hidden');
  app.physics.clearDice(); app.scene.clearDice(); app.scene.hideAim();
  hideAll(); show('scrMenu');
  demoDrop();
}

function hash(s) { s = String(s); let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

boot().catch(e => { console.error(e); const l = $('loading'); if (l) l.innerHTML = '<div>게임을 불러오지 못했습니다. 새로고침 해주세요.</div><small style="opacity:.6">' + esc(e.message) + '</small>'; });

// 자동 테스트용 훅 (게임 동작에는 영향 없음)
window.__tdApi = { online, startLocalMatch, launchShot, quitToMenu, setBoard, R, audio, get app() { return app; } };
