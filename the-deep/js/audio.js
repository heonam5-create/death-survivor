// 오디오: 효과음(Kenney CC0 가공 + 자체 합성) / 배경음(Web Audio 실시간 생성 앰비언트)
import { settings, saveSettings } from './store.js';

const SFX = {
  select: 0.5, click: 0.5, play: 0.9, draw: 0.6, dive: 0.8, discover: 0.6, catch: 0.8,
  legend: 0.9, buy: 0.7, coin: 0.8, turn: 0.6, error: 0.5, scrap: 0.7, win: 0.8, lose: 0.7, deal: 0.75, shuffle: 0.8, sell: 0.6,
};
let ctx = null, sfxGain, bgmGain, buffers = {}, unlocked = false, bgm = null, bgmBuf = null, bgmLoading = null;
const BGM_FILE = `assets/bgm/kaitei-no-iseki.mp3`;
const lastPlay = {};

export function initAudio() {
  const unlock = () => {
    if (unlocked) return;
    unlocked = true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      sfxGain = ctx.createGain(); sfxGain.connect(ctx.destination);
      bgmGain = ctx.createGain(); bgmGain.connect(ctx.destination);
      applyVolumes();
      loadAll();
      if (settings.bgmOn) startBgm();
    } catch (e) { console.warn('오디오 사용 불가', e); }
  };
  // 모바일: 첫 터치 후에만 오디오 시작
  ['pointerdown', 'touchend', 'keydown'].forEach((ev) => window.addEventListener(ev, unlock, { once: false, passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend(); else ctx.resume();
  });
}

async function loadAll() {
  await Promise.all(Object.keys(SFX).map(async (k) => {
    try {
      const r = await fetch(`assets/sfx/${k}.mp3`);
      buffers[k] = await ctx.decodeAudioData(await r.arrayBuffer());
    } catch (e) { /* 파일이 없으면 무음 */ }
  }));
}

// 디버그/점검용
window.__deepAudio = () => ({ ctx: ctx?.state, bgm: !!bgm && !bgm.pending, bgmFile: !!bgmBuf, bgmGain: bgmGain?.gain.value, sfx: Object.keys(buffers) });

export function applyVolumes() {
  if (!ctx) return;
  sfxGain.gain.value = settings.sfxOn ? settings.sfxVol : 0;
  bgmGain.gain.setTargetAtTime(settings.bgmOn ? settings.bgmVol : 0, ctx.currentTime, 0.4);
  if (settings.bgmOn && !bgm) startBgm();
}

export function sfx(name, { rate = 1, gain = 1 } = {}) {
  if (!ctx || !settings.sfxOn || !buffers[name]) return;
  const now = ctx.currentTime;
  // 같은 소리가 너무 겹치지 않도록 (40ms 안 중복 무시)
  if (lastPlay[name] && now - lastPlay[name] < 0.04) return;
  lastPlay[name] = now;
  const src = ctx.createBufferSource();
  src.buffer = buffers[name];
  src.playbackRate.value = rate * (0.97 + Math.random() * 0.06);
  const g = ctx.createGain(); g.gain.value = (SFX[name] ?? 0.7) * gain;
  src.connect(g); g.connect(sfxGain);
  src.start();
}

// ----- 배경음: 첨부 음악(kaitei-no-iseki) 무한 반복. 불러오지 못하면 아래의 생성 앰비언트 사용 -----
function startBgm() {
  if (!ctx || bgm) return;
  bgm = { pending: true };
  if (!bgmLoading) bgmLoading = fetch(BGM_FILE).then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).then((b) => (bgmBuf = b)).catch(() => null);
  bgmLoading.then((buf) => {
    if (!bgm || !bgm.pending) return; // 그사이 꺼짐
    if (!buf) { bgm = null; return startAmbient(); }
    const out = ctx.createGain(); out.gain.value = 0; out.connect(bgmGain);
    out.gain.setTargetAtTime(1, ctx.currentTime, 1.2);
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(out); src.start();
    bgm = { out, voices: [src], ns: null };
  });
}

// ----- (예비) 생성 배경음: 낮은 드론 + 느린 필터 물결 + 가끔 먼 소나 핑 (반복 이음매 없음) -----
function startAmbient() {
  if (!ctx || bgm) return;
  const out = ctx.createGain(); out.gain.value = 0; out.connect(bgmGain);
  out.gain.setTargetAtTime(0.5, ctx.currentTime, 3);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.7; lp.connect(out);
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.035;
  const lfoG = ctx.createGain(); lfoG.gain.value = 180; lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start();
  const voices = [];
  // D 단조풍 지속음
  [[36.7, 0.30], [55, 0.22], [73.4, 0.16], [110, 0.07], [130.8, 0.045]].forEach(([f, a], i) => {
    const o = ctx.createOscillator(); o.type = i < 2 ? 'sine' : 'triangle'; o.frequency.value = f;
    const det = ctx.createOscillator(); det.frequency.value = 0.05 + i * 0.023;
    const dg = ctx.createGain(); dg.gain.value = f * 0.004; det.connect(dg); dg.connect(o.frequency); det.start();
    const g = ctx.createGain(); g.gain.value = a; o.connect(g); g.connect(lp); o.start();
    voices.push(o, det);
  });
  // 물결 노이즈
  const len = ctx.sampleRate * 4; const nb = ctx.createBuffer(1, len, ctx.sampleRate); const d = nb.getChannelData(0);
  let last = 0; for (let i = 0; i < len; i++) { last = last * 0.985 + (Math.random() * 2 - 1) * 0.015; d[i] = last * 4; }
  const ns = ctx.createBufferSource(); ns.buffer = nb; ns.loop = true;
  const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 300; nf.Q.value = 0.5;
  const ng = ctx.createGain(); ng.gain.value = 0.25;
  const nl = ctx.createOscillator(); nl.frequency.value = 0.07; const nlg = ctx.createGain(); nlg.gain.value = 0.15; nl.connect(nlg); nlg.connect(ng.gain); nl.start();
  ns.connect(nf); nf.connect(ng); ng.connect(out); ns.start();
  // 먼 핑 (소나)
  const delay = ctx.createDelay(2); delay.delayTime.value = 0.9; const fb = ctx.createGain(); fb.gain.value = 0.42;
  delay.connect(fb); fb.connect(delay); const wet = ctx.createGain(); wet.gain.value = 0.5; delay.connect(wet); wet.connect(out);
  const ping = () => {
    if (!bgm) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = [587.3, 440, 659.3, 392][Math.floor(Math.random() * 4)];
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.5);
    o.connect(g); g.connect(delay); g.connect(out); o.start(t); o.stop(t + 2.6);
    bgm.timer = setTimeout(ping, 9000 + Math.random() * 14000);
  };
  bgm = { out, voices, ns, timer: setTimeout(ping, 6000) };
}
function stopBgm() {
  if (!bgm) return;
  const b = bgm; bgm = null; if (b.pending) return; clearTimeout(b.timer);
  b.out.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
  setTimeout(() => { try { b.voices.forEach((v) => v.stop()); b.ns?.stop(); b.out.disconnect(); } catch (e) {} }, 2500);
}
export function setBgm(on) { settings.bgmOn = on; saveSettings(); if (!ctx) return; if (on) startBgm(); else stopBgm(); applyVolumes(); }
export function setSfx(on) { settings.sfxOn = on; saveSettings(); applyVolumes(); }
