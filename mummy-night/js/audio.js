// 사운드 — 효과음·결과음 선택, 항목별 볼륨, 내 휴대폰 음악 추가(기기에만 저장)
// 상황별 효과음 — [파일, 이름] 목록 (첫 번째가 기본값)
export const SLOTS = [
  ['deal', '카드 나눠주기', [['cg_deal', '카드 튕기기'], ['tt_drawfast', '빠르게 뽑기'], ['tt_flick', '가볍게 튕기기'], ['ck_draw', '한 장 뽑기'], ['tt_deal3', '세 장 돌리기'], ['tt_deal', '여러 장 돌리기']]],
  ['flip', '카드 뒤집기', [['tt_flip', '카드 뒤집기'], ['cg_flip', '짧게 뒤집기'], ['tt_reveal', '천천히 펼치기'], ['tt_corner', '모서리 톡'], ['ck_tap', '카드 톡']]],
  ['place', '카드 내려놓기', [['tt_place', '테이블에 놓기'], ['cg_place', '살짝 놓기'], ['ck_play', '카드 내기'], ['tt_discard', '던져 놓기'], ['tt_square', '카드 정리']]],
  ['shuffle', '카드 섞기', [['tt_riffle', '리플 셔플 (짧게)'], ['cg_riffle', '리플 셔플'], ['tt_shuffle', '덱 섞기'], ['tt_overhand', '손으로 섞기'], ['cg_overhand', '손으로 섞기 2'], ['ck_shuffle', '빠른 섞기']]],
  ['slide', '속삭임 카드 건네기', [['cg_slide', '테이블 위로 밀기'], ['tt_slidelong', '길게 밀기'], ['tt_draw', '살짝 건네기'], ['tt_drawslow', '천천히 건네기'], ['tt_flick', '툭 건네기']]],
  ['reveal', '정체 공개', [['tt_reveal', '카드 펼치기'], ['cg_shine', '반짝 공개'], ['tt_fan', '카드 부채 펼치기'], ['tt_flip', '카드 뒤집기']]],
  ['turn', '차례 알림', [['ck_pass', '차례 넘김'], ['ck_stage', '알림 톡'], ['cg_decktap', '덱 두드리기'], ['tt_chip', '칩 소리'], ['none', '소리 없음']]],
  ['click', '버튼·카드 클릭', [['k_switch29', '딸깍 스위치'], ['k_switch7', '묵직한 스위치'], ['confirmsel', '선택 확인음'], ['cg_select', '카드 선택'], ['cg_hover', '가벼운 톡'], ['tt_corner', '카드 모서리'], ['none', '소리 없음']]],
  ['yes', '「네」 카드', [['cg_shine', '반짝'], ['cg_chip', '맑은 칩'], ['tt_chip', '칩 하나'], ['ck_stage', '알림 톡']]],
  ['no', '「아니요」 카드', [['tt_heavy', '묵직하게 탁'], ['tt_wood', '나무 탁'], ['ck_error', '실패음'], ['tt_place', '카드 놓기']]],
  ['result', '승리·고발 성공', [['achievement', '업적 달성'], ['chest', '보물상자 열림'], ['cg_win', '승리'], ['cg_j1', '승리 징글 1'], ['cg_j2', '승리 징글 2'], ['cg_j3', '승리 징글 3'], ['cg_j4', '승리 징글 4'], ['cg_j5', '승리 징글 5']]],
  ['lose', '패배', [['cg_lose', '아쉬운 패배'], ['ck_error', '짧은 실패음'], ['tt_heavy', '탁'], ['none', '소리 없음']]],
];
// 게임 코드에서 쓰는 이름 → 상황
const ALIAS = { deal: 'deal', draw: 'deal', flip: 'flip', place: 'place', landing: 'place', shuffle: 'shuffle', slide: 'slide', reveal: 'reveal', bell: 'turn', turn: 'turn', click: 'click', shine: 'yes', thud: 'no', result: 'result', victory: 'result', win2: 'result', achieve: 'result', lose2: 'lose' };
// 기타 효과(깔끔한 소리로 고정) — '기타 효과음' 볼륨을 따름
const MISC = { pluck: 'cg_select', select: 'tt_corner', confirm: 'cg_decktap', invalid: 'tt_wood', hover: 'cg_hover', chips: 'tt_square', square: 'tt_square', error: 'ck_error', magic: 'cg_shine' };
const SFX = [...new Set(SLOTS.flatMap(s => s[2].map(o => o[0])).concat(Object.values(MISC)))].filter(x => x !== 'none');
const BGM = {
  lobby: 'assets/bgm/lobby.mp3', night1: 'assets/bgm/night1.mp3', night2: 'assets/bgm/night2.mp3', tension: 'assets/bgm/tension.mp3',
  hall: 'assets/bgm/hall.mp3', crypt: 'assets/bgm/crypt.mp3', curse: 'assets/bgm/curse.mp3',
};
export const TRACKS = [['auto', '자동'], ['lobby', '박물관의 밤'], ['night1', '가면무도회 (dungeon1)'], ['hall', '달빛 회랑 (dungeon2)'], ['night2', '어둠의 전시실 (dungeon3)'], ['crypt', '지하 묘실 (dungeon4)'], ['curse', '파라오의 분노 (dungeon5)'], ['tension', '저주의 시간 (boss)'], ['mine', '내 음악 전체'], ['off', '끄기']];

const KEY = 'mummy-audio3';
let prefs = { bgm: 0.4, master: 0.9, misc: 0.6, track: 'auto', s: {} };
try { const old = JSON.parse(localStorage.getItem('mummy-audio2') || 'null'); if (old) { prefs.bgm = old.bgm; prefs.track = old.track; } } catch (e) {}
try { Object.assign(prefs, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
for (const [k, , opts] of SLOTS) if (!prefs.s[k] || !opts.some(o => o[0] === prefs.s[k].f)) prefs.s[k] = { f: opts[0][0], v: k === 'turn' ? 0.6 : 0.8 };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) {} };

let ctx = null, sfxGain = null; const buf = {}; const last = {};
let A = null, B = null, cur = null, curName = null, scene = 'lobby', flip = 0, primed = false;
let mine = []; // [{id,name,url}]
let mineIdx = 0;
const mk = () => { const a = new Audio(); a.preload = 'auto'; a.volume = 0; a.setAttribute('playsinline', ''); return a; };

export function unlock() {
  if (!A) { A = mk(); B = mk(); }
  if (!primed) { primed = true; for (const a of [A, B]) { try { a.muted = true; const p = a.play(); if (p) p.then(() => { if (a !== cur) a.pause(); a.muted = false; }).catch(() => { a.muted = false; }); } catch (e) { a.muted = false; } } }
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    sfxGain = ctx.createGain(); sfxGain.gain.value = 1; sfxGain.connect(ctx.destination);
    SFX.forEach(load);
  } catch (e) {}
  setTimeout(() => playBgm(scene), 50);
}
async function load(n) { try { const r = await fetch(`assets/sfx/${n}.mp3`); const ab = await r.arrayBuffer(); buf[n] = await new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej)); } catch (e) {} }

export function sfx(name, { vol = 1, rate = 1, jitter = 0.03, delay = 0 } = {}) {
  let file, cat;
  const slot = ALIAS[name];
  if (slot) { const p = prefs.s[slot]; file = p.f; cat = p.v; if (slot === 'result' || slot === 'lose') jitter = 0; if (name === 'turn') vol *= 0.6; }
  else { file = MISC[name] || name; cat = prefs.misc; }
  play(file, vol * cat * prefs.master, rate, jitter, delay);
}
function play(file, gain, rate = 1, jitter = 0, delay = 0) {
  if (!ctx || file === 'none' || !buf[file] || gain <= 0) return;
  const now = performance.now(); if (last[file] && now - last[file] < 35 && !delay) return; last[file] = now;
  const s = ctx.createBufferSource(); s.buffer = buf[file];
  s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jitter);
  const g = ctx.createGain(); const t0 = ctx.currentTime + delay / 1000; const dur = buf[file].duration / s.playbackRate.value;
  // 끝부분을 한 번 더 부드럽게 줄여서 '치-' 하는 잔음 방지
  g.gain.setValueAtTime(gain, t0); g.gain.setValueAtTime(gain, t0 + Math.max(0, dur - 0.06)); g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
  s.connect(g); g.connect(sfxGain); s.start(t0);
}
export function previewSlot(slot) { const p = prefs.s[slot]; play(p.f, p.v * prefs.master); }
export function setSlot(slot, key, val) { prefs.s[slot][key] = val; save(); }

function srcOf(t) {
  if (t.startsWith('u:')) { const m = mine.find(x => 'u:' + x.id === t); return m ? m.url : null; }
  return BGM[t] || null;
}
export function playBgm(name) {
  scene = name;
  if (!A) return;
  let t = name;
  if (prefs.track === 'off') return fadeTo(null);
  if (prefs.track === 'mine') { if (mine.length) { if (curName && curName.startsWith('u:')) return; t = 'u:' + mine[mineIdx % mine.length].id; } else t = name; }
  else if (prefs.track !== 'auto') t = prefs.track;
  if (t === 'night') t = (flip % 2) ? 'night2' : 'night1';
  if (t === curName) return;
  fadeTo(t);
}
export function nextNight() { flip++; if (scene === 'night' && prefs.track === 'auto') { curName = null; playBgm('night'); } }
function fadeTo(t) {
  const prev = cur; let next = null;
  const src = t ? srcOf(t) : null;
  if (src) {
    next = prev === A ? B : A; next.src = src; next.currentTime = 0; next.volume = 0;
    next.loop = prefs.track !== 'mine';
    next.onended = () => { if (prefs.track === 'mine' && mine.length) { mineIdx++; curName = null; playBgm(scene); } };
    const p = next.play(); if (p) p.catch(() => {});
  }
  cur = next; curName = src ? t : null;
  const st = performance.now();
  const step = () => {
    const k = Math.min(1, (performance.now() - st) / 1200);
    if (next) next.volume = prefs.bgm * k;
    if (prev && prev !== next) prev.volume = Math.max(0, prev.volume * (1 - k));
    if (k < 1) requestAnimationFrame(step); else if (prev && prev !== next) prev.pause();
  };
  step();
}
export const getPrefs = () => prefs;
export function setPref(k, v) {
  prefs[k] = v; save();
  if (k === 'bgm' && cur) cur.volume = v;
  if (k === 'track') { curName = null; mineIdx = 0; playBgm(scene); }
}

// ───────── 내 음악 (IndexedDB — 이 휴대폰에만 저장, 서버로 올라가지 않음)
function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('mummy-music', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
export async function loadMine() {
  try {
    const d = await db();
    const rows = await new Promise((res, rej) => { const q = d.transaction('songs').objectStore('songs').getAll(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    mine.forEach(m => URL.revokeObjectURL(m.url));
    mine = rows.sort((a, b) => a.id - b.id).map(r => ({ id: r.id, name: r.name, url: URL.createObjectURL(r.blob) }));
  } catch (e) { mine = []; }
  return mine;
}
export const getMine = () => mine;
export async function addMine(files) {
  const d = await db(); let n = 0;
  for (const f of files) {
    if (!f.type.startsWith('audio') && !/\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(f.name)) continue;
    await new Promise((res, rej) => { const tx = d.transaction('songs', 'readwrite'); tx.objectStore('songs').put({ id: Date.now() + n, name: f.name.replace(/\.[^.]+$/, ''), blob: f }); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    n++;
  }
  await loadMine();
  return n;
}
export async function delMine(id) {
  const d = await db();
  await new Promise(res => { const tx = d.transaction('songs', 'readwrite'); tx.objectStore('songs').delete(id); tx.oncomplete = res; tx.onerror = res; });
  if (curName === 'u:' + id) { curName = null; if (prefs.track === 'u:' + id) prefs.track = 'auto'; save(); }
  await loadMine(); playBgm(scene);
}
loadMine();
