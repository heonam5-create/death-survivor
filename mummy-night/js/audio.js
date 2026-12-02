// 사운드 — 사용자 효과음/배경음 파일 사용 (WebAudio 효과음 + 크로스페이드 배경음)
const SFX = ['flip', 'draw', 'deal', 'place', 'shuffle', 'slide', 'reveal', 'chips', 'turn', 'bell', 'click', 'select', 'confirm', 'error',
  'victory', 'win2', 'lose2', 'magic', 'shine', 'hover', 'pluck', 'square', 'thud', 'landing', 'achieve', 'invalid'];
const BGM = { lobby: 'assets/bgm/lobby.mp3', night1: 'assets/bgm/night1.mp3', night2: 'assets/bgm/night2.mp3', tension: 'assets/bgm/tension.mp3' };
export const TRACKS = [['auto', '자동'], ['lobby', '박물관의 밤'], ['night1', '가면무도회'], ['night2', '어둠의 전시실'], ['tension', '저주의 시간'], ['off', '끄기']];
const KEY = 'mummy-audio';
let prefs = { sfx: 0.8, bgm: 0.4, track: 'auto' };
try { Object.assign(prefs, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) {} };
let ctx = null, sfxGain = null; const buf = {}; const last = {};
let A = null, B = null, cur = null, curName = null, want = 'lobby', scene = 'lobby', flip = 0, primed = false;
const mk = () => { const a = new Audio(); a.loop = true; a.preload = 'auto'; a.volume = 0; a.setAttribute('playsinline', ''); return a; };
export function unlock() {
  if (!A) { A = mk(); B = mk(); }
  if (!primed) { primed = true; for (const a of [A, B]) { try { a.muted = true; const p = a.play(); if (p) p.then(() => { if (a !== cur) a.pause(); a.muted = false; }).catch(() => { a.muted = false; }); } catch (e) { a.muted = false; } } }
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    sfxGain = ctx.createGain(); sfxGain.gain.value = prefs.sfx; sfxGain.connect(ctx.destination);
    SFX.forEach(load);
  } catch (e) {}
  setTimeout(() => playBgm(scene), 50);
}
async function load(n) { try { const r = await fetch(`assets/sfx/${n}.mp3`); const ab = await r.arrayBuffer(); buf[n] = await new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej)); } catch (e) {} }
export function sfx(name, { vol = 1, rate = 1, jitter = 0.05, delay = 0 } = {}) {
  if (!ctx || !buf[name] || prefs.sfx <= 0) return;
  const now = performance.now(); if (last[name] && now - last[name] < 35 && !delay) return; last[name] = now;
  const s = ctx.createBufferSource(); s.buffer = buf[name];
  s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jitter);
  const g = ctx.createGain(); g.gain.value = vol; s.connect(g); g.connect(sfxGain);
  s.start(ctx.currentTime + delay / 1000);
}
export function playBgm(name) {
  scene = name;
  if (!A) return;
  let t = name;
  if (prefs.track === 'off') return fadeTo(null);
  if (prefs.track !== 'auto') t = prefs.track;
  else if (name === 'night') t = (flip % 2) ? 'night2' : 'night1';
  if (t === curName) return;
  fadeTo(t);
}
export function nextNight() { flip++; if (scene === 'night' && prefs.track === 'auto') { curName = null; playBgm('night'); } }
function fadeTo(t) {
  const prev = cur; let next = null;
  if (t) { next = prev === A ? B : A; next.src = BGM[t]; next.currentTime = 0; next.volume = 0; const p = next.play(); if (p) p.catch(() => {}); next.onended = null; }
  cur = next; curName = t;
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
export function setPref(k, v) { prefs[k] = v; save(); if (k === 'sfx' && sfxGain) sfxGain.gain.value = v; if (k === 'bgm' && cur) cur.volume = v; if (k === 'track') { curName = null; playBgm(scene); } }
