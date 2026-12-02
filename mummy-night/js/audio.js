// 사운드 — 효과음·결과음 선택, 항목별 볼륨, 내 휴대폰 음악 추가(기기에만 저장)
const SFX = ['flip', 'draw', 'deal', 'place', 'shuffle', 'slide', 'reveal', 'chips', 'turn', 'bell', 'click', 'select', 'confirm', 'error',
  'victory', 'win2', 'lose2', 'magic', 'shine', 'hover', 'pluck', 'square', 'thud', 'landing', 'achieve', 'invalid',
  'k_switch29', 'k_switch7', 'confirmsel', 'achievement', 'chest'];
const BGM = {
  lobby: 'assets/bgm/lobby.mp3', night1: 'assets/bgm/night1.mp3', night2: 'assets/bgm/night2.mp3', tension: 'assets/bgm/tension.mp3',
  hall: 'assets/bgm/hall.mp3', crypt: 'assets/bgm/crypt.mp3', curse: 'assets/bgm/curse.mp3',
};
export const TRACKS = [['auto', '자동'], ['lobby', '박물관의 밤'], ['night1', '가면무도회'], ['night2', '어둠의 전시실'], ['hall', '달빛 회랑'], ['crypt', '지하 묘실'], ['tension', '저주의 시간'], ['curse', '파라오의 분노'], ['mine', '내 음악 전체'], ['off', '끄기']];
export const CLICKS = [['k_switch29', '딸깍 스위치'], ['k_switch7', '묵직한 스위치'], ['confirmsel', '선택 확인음'], ['click', '기본 클릭'], ['flip', '카드 넘기기'], ['none', '소리 없음']];
export const RESULTS = [['achievement', '업적 달성'], ['chest', '보물상자 열림'], ['victory', '승리 팡파르'], ['win2', '짧은 승리음'], ['shine', '반짝임']];

const KEY = 'mummy-audio2';
let prefs = { bgm: 0.4, sfx: 0.8, clickVol: 0.8, resultVol: 0.9, click: 'k_switch29', result: 'achievement', track: 'auto' };
try { Object.assign(prefs, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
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

// 이름 'click' → 선택한 클릭음, 'result' → 선택한 결과음
export function sfx(name, { vol = 1, rate = 1, jitter = 0.05, delay = 0 } = {}) {
  let cat = prefs.sfx;
  if (name === 'click') { if (prefs.click === 'none') return; name = prefs.click; cat = prefs.clickVol; jitter = 0.02; }
  else if (name === 'result') { name = prefs.result; cat = prefs.resultVol; jitter = 0; }
  if (!ctx || !buf[name] || cat <= 0) return;
  const now = performance.now(); if (last[name] && now - last[name] < 35 && !delay) return; last[name] = now;
  const s = ctx.createBufferSource(); s.buffer = buf[name];
  s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jitter);
  const g = ctx.createGain(); g.gain.value = vol * cat; s.connect(g); g.connect(sfxGain);
  s.start(ctx.currentTime + delay / 1000);
}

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
export function preview(name) { sfx(name); }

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
