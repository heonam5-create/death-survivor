// 사운드 엔진 — 첨부 효과음을 분석·분할한 클립을 물리 이벤트(충돌 속도/충격량)에 맞춰 재생한다.
//
// 원본 3개 파일 분석 결과 → 클립 매핑 (sounds/sfx/)
//  · dice-roll-201898.mp3 (밝은 4kHz대 단단한 표면 굴림, 10회 던짐)  → bounce_1~6(개별 튕김), rollout_1~4(감쇠 굴림 꼬리)
//  · shaking-and-rolling-dice-69018.mp3 (컵 흔들기, 저역 450Hz 몸통 + 6kHz 플라스틱 딸깍) → launch, air_spin_loop, land_thump, clack_1~3
//  · impact-dice-roll-15.wav (중역 2kHz 충돌 + 짧은 굴림)            → land_hit, floor_drop(저역 강조·피치 다운)
//
// 파일이 없거나 로드에 실패해도 합성음으로 대체되어 오류 없이 동작한다.

const SFX = {
  launch: ['launch'],
  landThump: ['land_thump'],
  landHit: ['land_hit'],
  bounce: ['bounce_1', 'bounce_2', 'bounce_3', 'bounce_4', 'bounce_5', 'bounce_6'],
  clack: ['clack_1', 'clack_2', 'clack_3', 'clack_4'],
  rollout: ['rollout_1', 'rollout_2', 'rollout_3', 'rollout_4'],
  floor: ['floor_drop'],
  air: ['air_spin_loop'],
};

// 동시 재생 제한 (빠른 연속 충돌 시 과도한 중첩 방지)
const MAX_VOICES = { land: 3, bounce: 5, clack: 5, peg: 3, rollout: 3, floor: 3, floorTick: 3, fall: 2, launch: 2, ui: 4 };
const GLOBAL_MAX = 14;
const MIN_GAP = { bounce: 0.022, clack: 0.018, floorTick: 0.03, peg: 0.03, land: 0.03, rollout: 0.06, floor: 0.05 };

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.buffers = {};
    this.voices = [];
    this.lastTime = {};
    this.sfxVol = this.load('td_sfx', 0.85);
    this.bgmVol = this.load('td_bgm2', 0.2); // 기본 20%
    this.muted = this.load('td_mute', 0) === 1;
    this.ready = false;
    this.unlocked = false;
    this.airLevel = 0;
    this.debugLog = [];
    this.bgmMode = 'none';
  }
  load(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : +v; } catch { return d; } }
  save(k, v) { try { localStorage.setItem(k, v); } catch { } }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { } // iOS 무음 스위치에서도 재생
    this.ctx = new AC({ latencyHint: 'interactive' });
    const c = this.ctx;
    this.master = c.createGain();
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.knee.value = 10; this.comp.ratio.value = 4;
    this.comp.attack.value = 0.002; this.comp.release.value = 0.12;
    this.sfxBus = c.createGain();
    this.bgmBus = c.createGain();
    this.sfxBus.connect(this.comp); this.comp.connect(this.master);
    this.bgmBus.connect(this.master);
    this.master.connect(c.destination);
    // 나무 보드 공명: 착지/튕김 버스에 저역 몸통감 추가
    this.woodBus = c.createBiquadFilter(); this.woodBus.type = 'peaking'; this.woodBus.frequency.value = 220; this.woodBus.Q.value = 1.1; this.woodBus.gain.value = 3.5;
    this.woodBus.connect(this.sfxBus);
    // 바닥(테이블 아래) 버스: 먹먹한 저역
    this.floorBus = c.createBiquadFilter(); this.floorBus.type = 'lowpass'; this.floorBus.frequency.value = 2600;
    this.floorBus.connect(this.sfxBus);
    this.applyVolumes();
    this.loadAll();
    const unlock = () => this.unlock();
    ['pointerdown', 'touchend', 'click', 'keydown'].forEach(e => window.addEventListener(e, unlock, { passive: true }));
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend?.(); else if (this.unlocked) this.ctx.resume?.();
    });
  }

  unlock() {
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    if (this.ctx.state !== 'running') this.ctx.resume?.();
    if (!this.unlocked) {
      // iOS: 사용자 제스처 안에서 무음 버퍼 1회 재생
      const b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource();
      s.buffer = b; s.connect(this.ctx.destination); s.start(0);
      this.unlocked = true;
      this.startBgm();
    }
  }

  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.02);
    this.sfxBus.gain.setTargetAtTime(this.sfxVol, t, 0.02);
    this.bgmBus.gain.setTargetAtTime(this.bgmVol, t, 0.05);
  }
  setSfx(v) { this.sfxVol = v; this.save('td_sfx', v); this.applyVolumes(); }
  setBgm(v) { this.bgmVol = v; this.save('td_bgm2', v); this.applyVolumes(); }
  setMuted(m) { this.muted = m; this.save('td_mute', m ? 1 : 0); this.applyVolumes(); }

  async loadAll() {
    const names = [...new Set(Object.values(SFX).flat())];
    await Promise.all(names.map(async n => {
      try {
        const r = await fetch(`sounds/sfx/${n}.wav`);
        if (!r.ok) throw new Error(r.status);
        const ab = await r.arrayBuffer();
        this.buffers[n] = await new Promise((res, rej) => this.ctx.decodeAudioData(ab, res, rej));
      } catch (e) {
        this.buffers[n] = this.synth(n);   // 대체 합성음
      }
    }));
    // 게임 결과 효과음 (sounds/ui/result.mp3)
    try {
      const r = await fetch('sounds/ui/result.mp3');
      if (r.ok) { const ab = await r.arrayBuffer(); this.buffers.result = await new Promise((res, rej) => this.ctx.decodeAudioData(ab, res, rej)); }
    } catch { }
    this.ready = true;
    this.startAirLoop();
  }

  // 파일 누락 시 대체 합성음
  synth(name) {
    const c = this.ctx, sr = c.sampleRate;
    const len = name.startsWith('air') ? 1.5 : name.startsWith('rollout') || name.startsWith('floor') ? 0.5 : 0.09;
    const b = c.createBuffer(1, Math.floor(sr * len), sr), d = b.getChannelData(0);
    const bright = name.startsWith('clack') ? 1 : name.startsWith('bounce') ? 0.6 : 0.25;
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, n = Math.random() * 2 - 1;
      lp += (n - lp) * bright;
      let env = Math.exp(-t * (name.startsWith('air') ? 0 : name.startsWith('rollout') ? 7 : 45));
      if (name.startsWith('air')) env = 0.25 * (0.5 + 0.5 * Math.sin(t * 60) * Math.random());
      if (name.startsWith('rollout')) env *= (Math.random() < 0.02 ? 3 : 0.4);
      d[i] = lp * env * 0.8 + (name.startsWith('land') || name.startsWith('floor') ? Math.sin(2 * Math.PI * 140 * t) * Math.exp(-t * 30) * 0.6 : 0);
    }
    return b;
  }

  pick(key) { const a = SFX[key]; return this.buffers[a[Math.floor(Math.random() * a.length)]]; }

  voice(cat, buf, { gain = 1, rate = 1, pan = 0, bus = this.sfxBus, when = 0, offset = 0 } = {}) {
    if (!this.ctx || !buf || this.muted) return null;
    const c = this.ctx, now = c.currentTime;
    // 오래된 보이스 정리
    this.voices = this.voices.filter(v => v.end > now);
    const same = this.voices.filter(v => v.cat === cat);
    if (same.length >= (MAX_VOICES[cat] || 4)) {
      // 가장 조용한 같은 종류보다 크지 않으면 생략, 크면 그것을 끊는다
      same.sort((a, b) => a.gain - b.gain);
      if (same[0].gain >= gain) return null;
      this.stopVoice(same[0]);
    }
    if (this.voices.length >= GLOBAL_MAX) {
      const q = [...this.voices].sort((a, b) => a.gain - b.gain)[0];
      if (q.gain >= gain) return null;
      this.stopVoice(q);
    }
    const src = c.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
    const g = c.createGain(); g.gain.value = gain;
    let node = g;
    src.connect(g);
    if (c.createStereoPanner && pan) { const p = c.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); g.connect(p); node = p; }
    node.connect(bus);
    const t0 = now + when;
    src.start(t0, offset);
    const v = { cat, gain, src, g, end: t0 + buf.duration / rate };
    this.voices.push(v);
    return v;
  }
  stopVoice(v) { try { v.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.008); v.src.stop(this.ctx.currentTime + 0.04); } catch { } v.end = 0; }

  gap(cat, v) {
    // 같은 종류가 MIN_GAP 이내 연속이면 더 큰 소리만 허용
    const now = this.ctx.currentTime, last = this.lastTime[cat];
    if (last && now - last.t < (MIN_GAP[cat] || 0) && v <= last.v * 1.6) return false;
    this.lastTime[cat] = { t: now, v };
    return true;
  }

  // 물리 이벤트 → 소리. v: 0..1 (충돌 속도 정규화), x: 좌우 위치
  physEvent(ev) {
    if (!this.ctx || !this.ready) return;
    const v = Math.max(0, Math.min(1, ev.v)), pan = -ev.x / 14; // 화면 오른쪽 = -x
    const rnd = (a, b) => a + Math.random() * (b - a);
    const curve = (x, p = 1.4) => Math.pow(x, p);
    if (this.debugLog.length < 500) this.debugLog.push({ type: ev.type, v: +v.toFixed(3), t: +this.ctx.currentTime.toFixed(3) });
    switch (ev.type) {
      case 'launch': // 1. 발사 순간: 짧고 강한 굴림 시작
        this.voice('launch', this.pick('launch'), { gain: 0.45 + 0.55 * v, rate: rnd(0.96, 1.08) + v * 0.06, pan });
        break;
      case 'land': { // 3. 나무 보드 첫 착지: 묵직한 몸통 + 타격
        if (!this.gap('land', v)) return;
        const g = 0.25 + 0.75 * curve(v, 1.1);
        this.voice('land', this.pick('landThump'), { gain: g, rate: rnd(0.86, 0.96), pan, bus: this.woodBus });
        this.voice('land', this.pick('landHit'), { gain: g * 0.85, rate: rnd(0.92, 1.02), pan, bus: this.woodBus });
        break;
      }
      case 'bounce': { // 4. 보드 위 튕김: 짧은 충돌음, 세기 비례
        if (!this.gap('bounce', v)) return;
        const g = 0.08 + 0.8 * curve(v, 1.3);
        this.voice('bounce', this.pick('bounce'), { gain: g, rate: rnd(0.88, 1.02) + v * 0.08, pan, bus: this.woodBus });
        if (v > 0.55) this.voice('land', this.pick('landThump'), { gain: g * 0.6, rate: rnd(1.0, 1.15), pan, bus: this.woodBus });
        break;
      }
      case 'clack': { // 5. 주사위끼리: 단단한 플라스틱 딸깍
        if (!this.gap('clack', v)) return;
        const g = 0.12 + 0.88 * curve(v, 1.2);
        this.voice('clack', this.pick('clack'), { gain: g, rate: rnd(0.94, 1.12) + (1 - v) * 0.1, pan });
        break;
      }
      case 'peg': // 나무 말뚝
        if (!this.gap('peg', v)) return;
        this.voice('peg', this.pick('landThump'), { gain: 0.2 + 0.7 * v, rate: rnd(1.35, 1.55), pan, bus: this.woodBus });
        this.voice('peg', this.pick('bounce'), { gain: 0.15 + 0.5 * v, rate: rnd(1.1, 1.25), pan });
        break;
      case 'rollout': // 6. 구르다 정지: 점점 작아지는 굴림 꼬리
        if (!this.gap('rollout', v)) return;
        this.voice('rollout', this.pick('rollout'), { gain: 0.12 + 0.6 * curve(v, 1.2), rate: rnd(0.95, 1.05), pan, bus: this.woodBus });
        break;
      case 'fall': // 7-a. 보드 밖 낙하 시작: 바람 가르는 소리
        this.whoosh(0.35 + 0.5 * v, pan);
        break;
      case 'floor': // 7-b. 바닥(테이블) 충돌
        if (!this.gap('floor', v)) return;
        this.voice('floor', this.pick('floor'), { gain: 0.3 + 0.7 * curve(v, 1.1), rate: rnd(0.9, 1.0), pan, bus: this.floorBus });
        break;
      case 'floorTick':
        if (!this.gap('floorTick', v)) return;
        this.voice('floorTick', this.pick('bounce'), { gain: 0.06 + 0.4 * v, rate: rnd(0.7, 0.82), pan, bus: this.floorBus });
        break;
    }
  }

  // 2. 공중 회전: 루프 음량을 공중 각속도에 연동
  startAirLoop() {
    if (!this.ctx || this.air) return;
    const src = this.ctx.createBufferSource(); src.buffer = this.buffers.air_spin_loop; src.loop = true;
    const g = this.ctx.createGain(); g.gain.value = 0;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.6;
    src.connect(f); f.connect(g); g.connect(this.sfxBus); src.start();
    this.air = { src, g, f };
  }
  setAirSpin(level) {
    if (!this.air || !this.ctx) return;
    const t = this.ctx.currentTime;
    const target = level < 0.05 ? 0 : 0.05 + 0.33 * level;
    this.air.g.gain.setTargetAtTime(target, t, level > this.airLevel ? 0.015 : 0.04);
    this.air.src.playbackRate.setTargetAtTime(0.85 + level * 0.5, t, 0.05);
    this.air.f.frequency.setTargetAtTime(1600 + level * 2600, t, 0.05);
    this.airLevel = level;
  }

  whoosh(gain, pan) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, sr = c.sampleRate, len = 0.45;
    const b = c.createBuffer(1, Math.floor(sr * len), sr), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1);
    const s = c.createBufferSource(); s.buffer = b;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4;
    const t = c.currentTime;
    f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(380, t + len);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * 0.35, t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(f); f.connect(g);
    let n = g; if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); g.connect(p); n = p; }
    n.connect(this.sfxBus); s.start(t);
  }

  // ── UI / 결과 효과음 (합성 + 첨부 클립 변형) ──
  click() { this.voice('ui', this.buffers.clack_4 || this.pick('clack'), { gain: 0.35, rate: 1.35 }); }
  tone(freq, t0, dur, gain, type = 'sine') {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g); g.connect(this.sfxBus); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  bell(freq, t0, gain = 0.12) { this.tone(freq, t0, 1.4, gain); this.tone(freq * 2.01, t0, 0.8, gain * 0.35); this.tone(freq * 3.02, t0, 0.4, gain * 0.12); }
  score(points, i = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + 0.01;
    this.voice('ui', this.pick('clack'), { gain: 0.4, rate: 1.1 + Math.min(points, 24) / 40, when: 0 });
    if (points > 0) this.bell(523.25 * Math.pow(2, Math.min(points, 24) / 24), t + 0.03, 0.06 + Math.min(points, 24) / 240);
  }
  // 결과 화면: 첨부 효과음, 없으면 합성 벨
  result(won) {
    if (this.buffers.result) { this.voice('ui', this.buffers.result, { gain: 0.9 }); return; }
    if (won) this.win(); else this.lose();
  }
  // 라운드 결과창 효과음 (첨부 level-complete)
  roundResult() {
    if (this.buffers.result) this.voice('ui', this.buffers.result, { gain: 0.85 });
    else this.bell(659.25, this.ctx.currentTime + 0.02, 0.1);
  }
  win() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + 0.05;
    [392, 523.25, 659.25, 783.99].forEach((f, i) => this.bell(f, t + i * 0.13, 0.11));
    this.bell(1046.5, t + 0.6, 0.08);
  }
  lose() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + 0.05;
    [440, 392, 329.63].forEach((f, i) => this.tone(f, t + i * 0.22, 0.9, 0.09, 'triangle'));
  }

  // ── 배경음악: sounds/bgm/bgm.mp3 가 있으면 사용, 없으면 잔잔한 합성 앰비언트 ──
  startBgm() {
    if (this.bgmStarted || !this.ctx) return;
    this.bgmStarted = true;
    // 긴 배경음악은 통째로 디코딩하지 않고 스트리밍 재생 (모바일 메모리 절약).
    // iOS 는 터치 직후 동기적으로 play() 해야 하므로 await 없이 바로 재생한다.
    const el = this.bgmEl = new Audio();
    el.loop = true; el.preload = 'auto'; el.setAttribute('playsinline', '');
    let fell = false;
    const fallback = () => { if (fell || this.bgmMode === 'file') return; fell = true; this.ambient(); };
    el.addEventListener('error', fallback);
    el.addEventListener('playing', () => { this.bgmMode = 'file'; });
    try { this.ctx.createMediaElementSource(el).connect(this.bgmBus); } catch { }
    el.src = 'sounds/bgm/bgm.mp3';
    const p = el.play(); if (p && p.catch) p.catch((e) => { if (e && e.name === 'NotSupportedError') fallback(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) el.pause(); else if (this.bgmMode === 'file') el.play().catch(() => { }); });
  }
  ambient() {
    // 낮은 재즈풍 코드 패드 (Fmaj7 – Em7 – Dm7 – Cmaj7), 매우 조용히
    this.bgmMode = 'ambient';
    const c = this.ctx;
    const chords = [[174.61, 220, 261.63, 329.63], [164.81, 196, 246.94, 293.66], [146.83, 174.61, 220, 261.63], [130.81, 164.81, 196, 246.94]];
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(this.bgmBus);
    let i = 0;
    const play = () => {
      if (!this.ctx) return;
      const t = c.currentTime + 0.05, dur = 6.5;
      for (const f of chords[i % 4]) {
        for (const det of [-3, 3]) {
          const o = c.createOscillator(), g = c.createGain();
          o.type = 'triangle'; o.frequency.value = f; o.detune.value = det;
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03, t + 1.8); g.gain.linearRampToValueAtTime(0.022, t + dur - 1.5); g.gain.linearRampToValueAtTime(0, t + dur + 0.6);
          o.connect(g); g.connect(lp); o.start(t); o.stop(t + dur + 0.7);
        }
      }
      i++;
      setTimeout(play, (dur - 0.4) * 1000);
    };
    play();
  }
}

export const audio = new AudioEngine();
