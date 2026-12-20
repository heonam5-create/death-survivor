/* FISHING LEGEND — 사운드
   모든 효과음과 배경음은 Web Audio API 로 실시간 합성합니다(외부 음원 없음, 라이선스 문제 없음).
   assets/sounds/ 에 같은 이름의 .ogg/.mp3 파일을 넣고 FL.Audio.SLOTS 에 등록하면 합성음 대신 재생됩니다. */
FL.Audio = (function () {
  let ctx = null, master, musicG, sfxG, noiseBuf;
  const SLOTS = { menu: 'assets/sounds/click.wav' }; // 메뉴 버튼 클릭음: Kenney 'switch-7' (CC0). 다른 슬롯도 같은 방식으로 등록
  const buffers = {};
  let music = null, musicId = null;
  let reelNext = 0, reelRate = 0, tensionOsc = null, tensionG = null;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 24; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.18;
    master.connect(comp); comp.connect(ctx.destination);
    musicG = ctx.createGain(); musicG.connect(master);
    sfxG = ctx.createGain(); sfxG.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applySettings();
    if (location.protocol !== 'file:') Object.keys(SLOTS).forEach(k => fetch(SLOTS[k]).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(buf => { buffers[k] = buf; }).catch(() => {}));
    if (musicId) { const id = musicId; musicId = null; playMusic(id); }
  }
  function applySettings() {
    if (!ctx || !FL.S) return; const st = FL.S.settings;
    musicG.gain.value = st.muteMusic ? 0 : st.music * 0.5;
    sfxG.gain.value = st.muteSfx ? 0 : st.sfx;
  }
  const T = () => ctx.currentTime;
  function env(g, t, a, peak, dcy) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy); }
  function tone(type, f0, f1, dur, vol, t, out) {
    t = t || T(); const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, 0.005, vol, dur); o.connect(g); g.connect(out || sfxG); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, ftype, f0, f1, t, q, out) {
    t = t || T(); const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = ftype || 'bandpass'; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur); f.Q.value = q || 1;
    const g = ctx.createGain(); env(g, t, 0.01, vol, dur);
    s.connect(f); f.connect(g); g.connect(out || sfxG); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  function playBuf(name) { const s = ctx.createBufferSource(); s.buffer = buffers[name]; s.connect(sfxG); s.start(); }

  const SFX = {
    click() { tone('square', 880, 660, 0.05, 0.08); },
    menu() { tone('square', 880, 660, 0.05, 0.08); },   // click.wav 로드 전/실패 시 대체음
    lineOut() { noise(0.04, 0.12, 'highpass', 3000, null, null, 0.7); },
    reelTick() { const r = reelRate; tone('square', 1500 + r * 900 + Math.random() * 220, 1100 + r * 500, 0.018, 0.04 + r * 0.03); noise(0.02, 0.05, 'highpass', 5000); },
    nibble() { noise(0.12, 0.25, 'lowpass', 900, 300, null, 2); tone('sine', 420, 220, 0.1, 0.12); },
    bite() { const t = T(); noise(0.35, 0.5, 'lowpass', 1600, 200, t, 1.5); tone('triangle', 1320, 0, 0.12, 0.25, t); tone('triangle', 1760, 0, 0.18, 0.25, t + 0.1); },
    hook() { const t = T(); noise(0.18, 0.4, 'bandpass', 600, 3000, t, 1.2); tone('sawtooth', 160, 80, 0.15, 0.2, t + 0.05); },
    perfect() { const t = T(); [1046, 1318, 1568, 2093].forEach((f, i) => tone('triangle', f, 0, 0.18, 0.18, t + i * 0.05)); },
    splash() { const t = T(); noise(0.5, 0.6, 'lowpass', 2400, 300, t, 0.8); noise(0.25, 0.3, 'highpass', 2000, null, t + 0.05, 0.5); },
    thrash() { const t = T(); for (let i = 0; i < 3; i++) noise(0.15, 0.3, 'lowpass', 1800, 400, t + i * 0.09, 1); },
    snap() { const t = T(); noise(0.08, 0.9, 'highpass', 2500, null, t, 0.5); tone('sawtooth', 1400, 90, 0.35, 0.3, t); tone('sine', 300, 60, 0.5, 0.2, t + 0.02); },
    escape() { const t = T(); tone('triangle', 520, 260, 0.3, 0.2, t); tone('triangle', 390, 180, 0.4, 0.2, t + 0.15); },
    catch() { const t = T(); [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(i % 2 ? 'square' : 'triangle', f, 0, 0.22, 0.12, t + i * 0.09)); noise(0.4, 0.25, 'lowpass', 2000, 400, t, 1); },
    sell() { const t = T(); tone('square', 1568, 0, 0.08, 0.12, t); tone('square', 2093, 0, 0.18, 0.12, t + 0.07); },
    buy() { const t = T(); tone('triangle', 784, 0, 0.1, 0.18, t); tone('triangle', 1175, 0, 0.1, 0.18, t + 0.08); tone('triangle', 1568, 0, 0.2, 0.18, t + 0.16); },
    levelup() { const t = T(); [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone('square', f, 0, 0.25, 0.1, t + i * 0.08)); },
    achieve() { const t = T(); [784, 988, 1175, 1568].forEach((f, i) => tone('triangle', f, 0, 0.3, 0.15, t + i * 0.1)); },
    unlock() { const t = T(); [392, 523, 659, 784, 1046].forEach((f, i) => tone('sawtooth', f, 0, 0.4, 0.07, t + i * 0.12)); noise(1.2, 0.08, 'bandpass', 3000, 6000, t, 3); },
    action() { const t = T(); tone('square', 660, 1320, 0.08, 0.15, t); },
    actionOk() { const t = T(); tone('triangle', 988, 0, 0.1, 0.2, t); tone('triangle', 1480, 0, 0.16, 0.2, t + 0.06); },
    fail() { tone('sawtooth', 220, 110, 0.3, 0.15); },
    tension() { tone('sine', 2400, 2200, 0.05, 0.05); },
    surface() { noise(0.3, 0.45, 'lowpass', 2600, 500, null, 1); },
    castCharge() { noise(0.5, 0.1, 'bandpass', 500, 2400, null, 2.5); },
    cast() { const t = T(); noise(0.32, 0.4, 'bandpass', 900, 3400, t, 1.4); noise(0.4, 0.35, 'lowpass', 2000, 350, t + 0.18, 0.9); },
    castPerfect() { const t = T(); noise(0.3, 0.45, 'bandpass', 900, 4200, t, 1.6); [1318, 1760, 2349].forEach((f, i) => tone('triangle', f, 0, 0.16, 0.14, t + 0.16 + i * 0.06)); noise(0.5, 0.4, 'lowpass', 2600, 300, t + 0.2, 0.8); },
    combo() { const t = T(); tone('triangle', 1175, 0, 0.1, 0.16, t); tone('triangle', 1568, 0, 0.14, 0.16, t + 0.07); noise(0.16, 0.14, 'highpass', 4200, null, t, 0.7); },
    jump() { const t = T(); noise(0.45, 0.55, 'lowpass', 3000, 400, t, 0.8); tone('sine', 300, 720, 0.22, 0.12, t); },
    jumpOk() { const t = T(); [988, 1318, 1760].forEach((f, i) => tone('triangle', f, 0, 0.14, 0.16, t + i * 0.05)); noise(0.3, 0.3, 'lowpass', 2200, 400, t, 0.9); },
    creak() { const t = T(); tone('sawtooth', 180 + Math.random() * 160, 120, 0.09, 0.045, t); noise(0.06, 0.05, 'bandpass', 1400, 900, t, 6); },
  };
  function sfx(name) {
    if (!ctx || (FL.S && FL.S.settings.muteSfx)) return;
    try { if (buffers[name]) playBuf(name); else if (SFX[name]) SFX[name](); } catch (e) { /* 오디오 오류 무시 */ }
  }
  // 릴 감기 연속음 (rate: 0~1)
  function reel(rate, dt) {
    if (!ctx || rate <= 0) return; reelRate = rate;
    reelNext -= dt;
    if (reelNext <= 0) { sfx('reelTick'); reelNext = 0.11 - rate * 0.07; }
  }
  function lineOut(rate, dt) { if (!ctx || rate <= 0) return; reelNext -= dt; if (reelNext <= 0) { sfx('lineOut'); reelNext = 0.07 - rate * 0.04; } }
  // 장력에 따라 줄이 팽팽해지는 소리
  function tension(level) {
    if (!ctx) return;
    if (!tensionOsc) {
      tensionOsc = ctx.createOscillator(); tensionOsc.type = 'sawtooth'; tensionG = ctx.createGain(); tensionG.gain.value = 0;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 8;
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 23; lg.gain.value = 40; lfo.connect(lg); lg.connect(tensionOsc.frequency); lfo.start();
      tensionOsc.connect(f); f.connect(tensionG); tensionG.connect(sfxG); tensionOsc.start();
    }
    const v = level > 0.55 ? Math.min(0.12, (level - 0.55) * 0.3) : 0;
    if (level > 0.8 && Math.random() < 0.05) sfx('creak');   // 줄이 끊어지기 직전 삐걱이는 소리
    tensionG.gain.setTargetAtTime(v, T(), 0.05);
    tensionOsc.frequency.setTargetAtTime(500 + level * 900, T(), 0.05);
  }

  // ───── 배경음 (생성형 루프) ─────
  const SCALES = { maj: [0, 2, 4, 7, 9], min: [0, 3, 5, 7, 10], dor: [0, 2, 3, 7, 9], lyd: [0, 2, 4, 6, 7, 9, 11], jap: [0, 1, 5, 7, 8], ion: [0, 2, 4, 5, 7, 9, 11] };
  const MUSIC = {
    title: { root: 57, scale: 'maj', bpm: 72, lead: 'triangle', pad: 'sine', amb: 0.04, density: 0.5 },
    lake: { root: 60, scale: 'maj', bpm: 76, lead: 'triangle', pad: 'sine', amb: 0.05, density: 0.45 },
    valley: { root: 62, scale: 'dor', bpm: 84, lead: 'triangle', pad: 'triangle', amb: 0.07, density: 0.55 },
    harbor: { root: 55, scale: 'ion', bpm: 96, lead: 'square', pad: 'sine', amb: 0.06, density: 0.55 },
    tropical: { root: 65, scale: 'lyd', bpm: 104, lead: 'square', pad: 'triangle', amb: 0.05, density: 0.65 },
    glacier: { root: 59, scale: 'min', bpm: 64, lead: 'sine', pad: 'sine', amb: 0.06, density: 0.35 },
    canyon: { root: 50, scale: 'jap', bpm: 56, lead: 'sine', pad: 'sawtooth', amb: 0.05, density: 0.3 },
    golden: { root: 62, scale: 'lyd', bpm: 88, lead: 'triangle', pad: 'triangle', amb: 0.04, density: 0.6 },
    fight: { root: 57, scale: 'min', bpm: 132, lead: 'square', pad: 'sawtooth', amb: 0.03, density: 0.8, drum: 1 },
  };
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  function playMusic(id) {
    if (musicId === id) return; musicId = id;
    if (!ctx) return;
    stopMusic(true);
    const cfg = MUSIC[id] || MUSIC.lake;
    const out = ctx.createGain(); out.gain.value = 0; out.connect(musicG); out.gain.linearRampToValueAtTime(1, T() + 1.5);
    // 물결 앰비언스
    const ns = ctx.createBufferSource(); ns.buffer = noiseBuf; ns.loop = true; const nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 500;
    const ng = ctx.createGain(); ng.gain.value = cfg.amb; const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.12; lg.gain.value = cfg.amb * 0.8; lfo.connect(lg); lg.connect(ng.gain); lfo.start();
    ns.connect(nf); nf.connect(ng); ng.connect(out); ns.start();
    const sc = SCALES[cfg.scale]; let seed = id.length * 97 + 13;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const prog = [0, 3, 4, 2].map(i => sc[i % sc.length]);
    const beat = 60 / cfg.bpm / 2; let step = 0, next = T() + 0.1, note = 2;
    const mel = []; for (let i = 0; i < 32; i++) { note = Math.max(0, Math.min(sc.length * 2 - 1, note + Math.round((rnd() - 0.5) * 3))); mel.push(rnd() < cfg.density ? note : -1); }
    const m = { out, ns, lfo, timer: 0, stop: false };
    function schedule() {
      if (m.stop) return;
      while (next < T() + 0.25) {
        const bar = Math.floor(step / 8) % 4, ch = cfg.root - 12 + prog[bar];
        if (step % 8 === 0) { // 패드 화음
          [0, 4, 7].forEach((iv, k) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = cfg.pad; o.frequency.value = mtof(ch + (k ? sc[(k * 2) % sc.length] : 0)); g.gain.setValueAtTime(0.0001, next); g.gain.linearRampToValueAtTime(0.035, next + beat * 2); g.gain.linearRampToValueAtTime(0.0001, next + beat * 8); o.connect(g); g.connect(out); o.start(next); o.stop(next + beat * 8.1); });
          tone('triangle', mtof(ch - 12), 0, beat * 3, 0.09, next, out);
        }
        const n = mel[step % 32];
        if (n >= 0) { const mi = cfg.root + Math.floor(n / sc.length) * 12 + sc[n % sc.length]; tone(cfg.lead, mtof(mi), 0, beat * 1.6, cfg.lead === 'square' ? 0.03 : 0.06, next, out); }
        if (cfg.drum && step % 2 === 0) { noise(0.05, step % 4 === 0 ? 0.12 : 0.05, step % 4 === 0 ? 'lowpass' : 'highpass', step % 4 === 0 ? 150 : 6000, null, next, 1, out); }
        step++; next += beat;
      }
      m.timer = setTimeout(schedule, 80);
    }
    schedule();
    music = m;
  }
  function stopMusic(fade) {
    if (!music) return; const m = music; music = null; m.stop = true; clearTimeout(m.timer);
    try { m.out.gain.cancelScheduledValues(T()); m.out.gain.setValueAtTime(m.out.gain.value, T()); m.out.gain.linearRampToValueAtTime(0, T() + (fade ? 0.8 : 0.05)); setTimeout(() => { try { m.ns.stop(); m.lfo.stop(); m.out.disconnect(); } catch (e) {} }, 1000); } catch (e) {}
  }
  // ───── 날씨 환경음 (끊김 없이 크로스페이드되는 연속 레이어) ─────
  let amb = null, birdNext = 0;
  function makeAmb() {
    const out = ctx.createGain(); out.gain.value = 1; out.connect(sfxG);
    const layer = (type, freq, q) => {
      const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true; src.start(0, Math.random() * 1.5);
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7;
      const g = ctx.createGain(); g.gain.value = 0; src.connect(f); f.connect(g); g.connect(out);
      return { src, f, g };
    };
    amb = {
      out,
      wind: layer('bandpass', 420, 0.6),       // 바람
      rain: layer('highpass', 2600, 0.5),      // 빗소리(고음)
      rainLow: layer('lowpass', 700, 0.6),     // 굵은 빗소리
      surf: layer('lowpass', 380, 0.8),        // 파도
      howl: layer('bandpass', 900, 9),         // 눈보라 휘파람
      v: { wind: 0, rain: 0, surf: 0, birds: 0, blizzard: 0 },
    };
  }
  function ambience(p) {
    if (!ctx) return;
    if (!amb) makeAmb();
    const t = T(), tc = 1.6; // 시간 상수: 부드러운 전환
    amb.v = p;
    const sv = (node, v) => node.g.gain.setTargetAtTime(v, t, tc);
    const wob = Math.sin(t * 0.35) * 0.5 + 0.5;
    sv(amb.wind, p.wind * 0.22 * (0.7 + 0.3 * wob));
    amb.wind.f.frequency.setTargetAtTime(300 + p.wind * 500 + wob * 200, t, 0.8);
    sv(amb.rain, p.rain * 0.16);
    sv(amb.rainLow, Math.max(0, p.rain - 0.5) * 0.3);
    sv(amb.surf, p.surf * 0.22 * (0.6 + 0.4 * Math.sin(t * 0.5)));
    sv(amb.howl, p.blizzard * 0.06);
    amb.howl.f.frequency.setTargetAtTime(700 + Math.sin(t * 0.7) * 300, t, 0.5);
    // 새소리 (맑은 낮)
    if (p.birds > 0.3 && t > birdNext && !(FL.S && FL.S.settings.muteSfx)) {
      birdNext = t + 2 + Math.random() * 5;
      const base = 2400 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) tone('sine', base * (1 + Math.random() * 0.2), base * 0.8, 0.07, 0.02 * p.birds, t + i * 0.11, amb.out);
    }
  }
  // 천둥: 번개보다 늦게(거리만큼) 도착, 멀수록 낮고 작게
  function thunder(vol, delay) {
    if (!ctx || (FL.S && FL.S.settings.muteSfx)) return;
    const t = T() + delay, v = Math.max(0.15, Math.min(1, vol));
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900 * v + 200, t); f.frequency.exponentialRampToValueAtTime(90, t + 2.5);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55 * v, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.25 * v, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
    s.connect(f); f.connect(g); g.connect(sfxG); s.start(t, Math.random()); s.stop(t + 3.3);
    if (v > 0.6) noise(0.12, 0.3 * v, 'highpass', 1800, null, t, 0.6);   // 가까운 번개의 날카로운 소리
  }
  function vibrate(ms) { if (FL.S && FL.S.settings.vibrate && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} }
  return { ambience, thunder, init, sfx, reel, lineOut, tension, playMusic, stopMusic, applySettings, vibrate, SLOTS, get ready() { return !!ctx; } };
})();
