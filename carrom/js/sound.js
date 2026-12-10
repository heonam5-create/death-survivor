/* =========================================================
   CARROM - 사운드 관리 모듈
   ▶ 음원 교체: 아래 SOUND_CONFIG의 파일 이름만 바꾸면 됩니다.
   ▶ 파일이 없거나 재생이 막혀도 게임은 오류 없이 진행됩니다.
   ▶ 브라우저 자동재생 정책: 첫 터치/클릭 때 오디오를 초기화합니다.
   ========================================================= */
(function (G) {
  'use strict';
  const SOUND_CONFIG = {
    basePath: 'sounds/',
    bgm: {
      menu: { file: 'bgm_menu.mp3', volume: 0.42 },   // 원본: Peaceful Garden (healing light piano)
      game: { file: 'bgm_game.mp3', volume: 0.32 }    // 원본: First Light Particles
    },
    sfx: {                                             // 원본: wooden crokinole disc sliding & clashing 편집
      shot:        { file: 'shot.mp3',         volume: 0.85 },
      hitLight:    { file: 'hit_light.mp3',    volume: 0.75 },
      hitHard:     { file: 'hit_hard.mp3',     volume: 0.95 },
      cushion:     { file: 'cushion.mp3',      volume: 0.8 },
      pocket:      { file: 'pocket.mp3',       volume: 0.9 },
      queenPocket: { file: 'queen_pocket.mp3', volume: 0.95 },
      queenCover:  { file: 'queen_cover.mp3',  volume: 0.7 },
      foul:        { file: 'foul.mp3',         volume: 0.85 },
      win:         { file: 'win.mp3',          volume: 0.75 },
      lose:        { file: 'lose.mp3',         volume: 0.75 }
    }
  };

  const SM = {
    config: SOUND_CONFIG,
    ctx: null, buffers: {}, elems: {}, bgmEl: null, bgmName: null,
    sfxOn: true, bgmOn: true, unlocked: false, lastPlay: {},

    init() {
      try {
        const st = JSON.parse(localStorage.getItem('carrom_sound') || '{}');
        if (st.sfxOn === false) this.sfxOn = false;
        if (st.bgmOn === false) this.bgmOn = false;
      } catch (e) {}
      const unlock = () => this.unlock();
      ['pointerdown', 'touchend', 'keydown'].forEach(ev => window.addEventListener(ev, unlock, { passive: true }));
    },
    save() { try { localStorage.setItem('carrom_sound', JSON.stringify({ sfxOn: this.sfxOn, bgmOn: this.bgmOn })); } catch (e) {} },

    unlock() {
      if (this.unlocked) { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
      this.unlocked = true;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) { this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination); }
      } catch (e) { this.ctx = null; }
      this.loadAll();
      if (this.bgmName) this.playBgm(this.bgmName, true);
    },

    loadAll() {
      const base = SOUND_CONFIG.basePath;
      Object.keys(SOUND_CONFIG.sfx).forEach(name => {
        const url = base + SOUND_CONFIG.sfx[name].file;
        // HTMLAudio 폴백(파일 직접 실행 시 fetch가 막히는 경우)
        try { const a = new Audio(); a.src = url; a.preload = 'auto'; a.onerror = () => { delete this.elems[name]; }; this.elems[name] = a; } catch (e) {}
        if (!this.ctx || !window.fetch) return;
        fetch(url).then(r => { if (!r.ok) throw new Error('missing'); return r.arrayBuffer(); })
          .then(ab => new Promise((res, rej) => this.ctx.decodeAudioData(ab, res, rej)))
          .then(buf => { this.buffers[name] = buf; })
          .catch(() => {});
      });
    },

    // vol: 0~1 (충돌 강도 등), rate: 재생 속도
    play(name, vol, rate) {
      if (!this.sfxOn || !this.unlocked) return;
      const cfg = SOUND_CONFIG.sfx[name]; if (!cfg) return;
      vol = (vol == null ? 1 : vol) * cfg.volume;
      if (vol <= 0.01) return;
      const now = performance.now();
      if (this.lastPlay[name] && now - this.lastPlay[name] < 28) return; // 과도한 중첩 방지
      this.lastPlay[name] = now;
      try {
        const buf = this.buffers[name];
        if (buf && this.ctx) {
          const src = this.ctx.createBufferSource(); src.buffer = buf;
          src.playbackRate.value = rate || 1;
          const g = this.ctx.createGain(); g.gain.value = Math.min(1, vol);
          src.connect(g); g.connect(this.master); src.start();
          return;
        }
        const el = this.elems[name];
        if (el) { const c = el.cloneNode(); c.volume = Math.min(1, vol); c.playbackRate = rate || 1; const p = c.play(); if (p && p.catch) p.catch(() => {}); }
      } catch (e) {}
    },

    playBgm(name, force) {
      if (this.bgmName === name && this.bgmEl && !force && !this.bgmEl.paused) return;
      this.bgmName = name;
      const cfg = SOUND_CONFIG.bgm[name];
      if (!cfg || !this.unlocked) return;
      try {
        if (this.bgmEl) { this.bgmEl.pause(); }
        const el = new Audio(SOUND_CONFIG.basePath + cfg.file);
        el.loop = true; el.volume = cfg.volume;
        el.onerror = () => {};
        this.bgmEl = el;
        if (this.bgmOn) { const p = el.play(); if (p && p.catch) p.catch(() => {}); }
      } catch (e) {}
    },
    duckBgm(on) { if (this.bgmEl && this.bgmName) { const cfg = SOUND_CONFIG.bgm[this.bgmName]; this.bgmEl.volume = cfg.volume * (on ? 0.35 : 1); } },
    setBgm(on) {
      this.bgmOn = on; this.save();
      if (!this.bgmEl) { if (on && this.bgmName) this.playBgm(this.bgmName, true); return; }
      if (on) { const p = this.bgmEl.play(); if (p && p.catch) p.catch(() => {}); } else this.bgmEl.pause();
    },
    setSfx(on) { this.sfxOn = on; this.save(); },
    pauseAll(p) { if (this.bgmEl) { if (p) this.bgmEl.pause(); else if (this.bgmOn) this.bgmEl.play().catch(() => {}); } }
  };

  document.addEventListener('visibilitychange', () => SM.pauseAll(document.hidden));
  G.SOUND_CONFIG = SOUND_CONFIG;
  G.Sound = SM;
})(window);
