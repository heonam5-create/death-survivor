// ===== 효과음 — 첨부한 Kenney 효과음(mp3 변환본) =====
'use strict';
var SFX = (function () {
  var ctx = null, master = null, bufs = {}, last = {}, started = false;
  function lsg(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lss(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  var on = lsg('ck_sfx', '1') !== '0';
  // 기본값: 배경음 16%, 효과음(원반 충돌음) 80%
  var sfxVol = +lsg('ck_sfxVol', '0.8'), bgmVol = +lsg('ck_bgmVol', '0.16');
  // 원반 충돌음은 크게, 원반 미끄러지는 소리는 작게 (설정에서 따로 조절)
  var hitVol = +lsg('ck_hitVol', '1.0'), slideVol = +lsg('ck_slideVol', '0.45');
  var hitBus = null, slideBus = null;
  var musicBus = null, duck = null, musicEq = null, out = null, clickBuf = null;
  var FILES = ['wl1', 'wl2', 'wm1', 'wm2', 'wm3', 'wm4', 'wm5', 'wh1', 'wh2', 'wh3', 'wh4', 'hit1', 'hit2', 'hit3', 'peg1', 'peg2', 'hole', 'ditch', 'place', 'click', 'confirm', 'foul', 'select', 'win', 'drop', 'shoot'];
  function init() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        out = ctx.createGain(); out.gain.value = on ? 1 : 0; out.connect(ctx.destination);
        master = ctx.createGain(); master.gain.value = sfxVol; master.connect(out);          // 효과음 버스
        hitBus = ctx.createGain(); hitBus.gain.value = hitVol * 1.3; hitBus.connect(out);   // 충돌음 버스(+부스트)
        slideBus = ctx.createGain(); slideBus.gain.value = slideVol; slideBus.connect(out); // 미끄러짐 버스
        // 음악 버스: 충돌음 대역(2~5kHz)을 살짝 비우고, 충돌 순간 잠깐 덕킹 → 효과음이 항상 선명
        musicEq = ctx.createBiquadFilter(); musicEq.type = 'peaking'; musicEq.frequency.value = 3200; musicEq.Q.value = 0.8; musicEq.gain.value = -5;
        duck = ctx.createGain(); duck.gain.value = 1;
        musicBus = ctx.createGain(); musicBus.gain.value = 0;
        musicEq.connect(duck); duck.connect(musicBus); musicBus.connect(out);
        // '딱' 하는 경쾌한 어택용 짧은 클릭(8ms 감쇠 노이즈)
        var n = Math.floor(ctx.sampleRate * 0.012); clickBuf = ctx.createBuffer(1, n, ctx.sampleRate); var cd = clickBuf.getChannelData(0);
        for (var i = 0; i < n; i++) cd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.0018));
      } catch (e) { return; }
    }
    if (ctx.state === 'suspended') ctx.resume();
    if (started) return; started = true;
    FILES.forEach(function (f) {
      fetch('assets/sfx/' + f + '.mp3').then(function (r) { return r.arrayBuffer(); })
        .then(function (ab) { return new Promise(function (res, rej) { ctx.decodeAudioData(ab, res, rej); }); })
        .then(function (b) { bufs[f] = b; }).catch(function () { });
    });
    // 원반끼리 '딱' (첨부 stonehit1/2에서 잘라 낸 단발 클립, 지연 없는 wav)
    ['stone_l1', 'stone_l2', 'stone_l3', 'stone_m1', 'stone_m2', 'stone_m3', 'stone_h1', 'stone_h2'].forEach(function (f) {
      fetch('assets/sfx/' + f + '.wav').then(function (r) { return r.arrayBuffer(); })
        .then(function (ab) { return new Promise(function (res, rej) { ctx.decodeAudioData(ab, res, rej); }); })
        .then(function (b) { bufs[f] = b; }).catch(function () { });
    });
    // 원반 미끄러짐 루프(첨부 wav 편집본, 이음새 없는 루프를 위해 wav)
    fetch('assets/sfx/slide_loop.wav').then(function (r) { return r.arrayBuffer(); })
      .then(function (ab) { return new Promise(function (res, rej) { ctx.decodeAudioData(ab, res, rej); }); })
      .then(function (b) { bufs.slide = b; }).catch(function () { });
  }
  function play(name, vol, rate, gap) {
    if (!on || !ctx || !bufs[name]) return;
    var now = ctx.currentTime; if (last[name] && now - last[name] < (gap || 0.03)) return; last[name] = now;
    var s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = bufs[name]; s.playbackRate.value = rate || 1; g.gain.value = vol == null ? 1 : vol;
    s.connect(g); g.connect(master); s.start();
  }
  // 원반끼리 충돌: 상대 속도(cm/s)로 약함/보통/강함 3단계, 음량은 연속적으로
  var voices = 0, lastImp = 0, lastImpVol = 0, MAXV = 5;
  var TIER = { l: ['stone_l1', 'stone_l2', 'stone_l3'], m: ['stone_m1', 'stone_m2', 'stone_m3'], h: ['stone_h1', 'stone_h2'] }, rr = { l: 0, m: 0, h: 0 };
  function impact(rv) {
    if (!on || !ctx || rv < 4) return;
    var tier = rv < 28 ? 'l' : rv < 75 ? 'm' : 'h';
    var vol = Math.min(1, Math.pow((rv - 3) / 110, 0.75)) * (tier === 'l' ? 1.15 : 1);
    vol = Math.max(0.07, vol);
    var now = ctx.currentTime;
    // 너무 촘촘한 연속 충돌은 더 센 소리만 통과 (겹침 방지)
    if (now - lastImp < 0.028 && vol < lastImpVol * 1.4) return;
    if (voices >= MAXV) return;
    var list = TIER[tier], name = list[rr[tier]++ % list.length], b = bufs[name];
    if (!b) return;
    lastImp = now; lastImpVol = vol;
    var src = ctx.createBufferSource(), g = ctx.createGain();
    // 약함은 살짝 낮고 부드럽게, 강함은 또렷하게 — 클립 자체가 40~50ms의 깔끔한 '딱'
    src.buffer = b; src.playbackRate.value = (tier === 'l' ? 0.97 : tier === 'm' ? 1.03 : 1.08) + Math.random() * 0.06;
    g.gain.value = vol; src.connect(g); g.connect(hitBus); voices++; src.onended = function () { voices--; };
    src.start(now);
    // 음악 덕킹
    if (duck) { duck.gain.cancelScheduledValues(now); duck.gain.setTargetAtTime(1 - Math.min(0.45, vol * 0.5), now, 0.008); duck.gain.setTargetAtTime(1, now + 0.12, 0.12); }
  }
  // 스르륵: 움직이는 원반 속도에 따라 음량·음높이가 바뀌는 루프
  var sl = null;
  function slide(level, speed) {
    if (!ctx || !bufs.slide) return;
    var now = ctx.currentTime;
    if (!on) level = 0;
    if (!sl && level > 0.01) {
      var src = ctx.createBufferSource(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
      src.buffer = bufs.slide; src.loop = true; lp.type = 'lowpass'; lp.frequency.value = 2500;
      g.gain.value = 0; src.connect(lp); lp.connect(g); g.connect(slideBus);
      src.start(now, Math.random() * bufs.slide.duration); sl = { src: src, g: g, lp: lp };
    }
    if (!sl) return;
    sl.g.gain.setTargetAtTime(level, now, level > sl.g.gain.value ? 0.015 : 0.06);
    sl.src.playbackRate.setTargetAtTime(0.8 + Math.min(1, speed / 120) * 0.45, now, 0.05);
    sl.lp.frequency.setTargetAtTime(1400 + Math.min(1, speed / 120) * 3200, now, 0.05);
    if (level <= 0.01) { var s0 = sl; sl = null; s0.g.gain.setTargetAtTime(0, now, 0.04); s0.src.stop(now + 0.3); }
  }
  // 배경음: 첨부한 first_light_particles — 끝 3초를 다음 반복의 시작과 겹쳐 자연스럽게 반복
  var music = { want: false, loading: false, buf: null, cur: null, timer: 0 };
  function loadMusic() {
    if (music.loading || !ctx) return; music.loading = true;
    fetch('assets/bgm/first_light_particles.mp3').then(function (r) { return r.arrayBuffer(); })
      .then(function (ab) { return new Promise(function (res, rej) { ctx.decodeAudioData(ab, res, rej); }); })
      .then(function (b) { music.buf = b; if (music.want) startLoop(ctx.currentTime + 0.05, true); }).catch(function () { music.loading = false; });
  }
  var XF = 3.0;
  function startLoop(t, first) {
    if (!music.buf || !music.want) return;
    var src = ctx.createBufferSource(), g = ctx.createGain(), D = music.buf.duration;
    src.buffer = music.buf; src.connect(g); g.connect(musicEq);
    if (first) g.gain.setValueAtTime(1, t); else { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + XF); }
    g.gain.setValueAtTime(1, t + D - XF); g.gain.linearRampToValueAtTime(0.0001, t + D);
    src.start(t); src.stop(t + D + 0.05);
    music.cur = { src: src, g: g };
    var next = t + D - XF; clearTimeout(music.timer);
    music.timer = setTimeout(function () { startLoop(next, false); }, Math.max(0, (next - ctx.currentTime - 1.5) * 1000));
  }
  function musicStart() { // 게임 시작 시 부드럽게 페이드인
    if (!ctx) init(); if (!ctx) return;
    var now = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(now); musicBus.gain.setValueAtTime(musicBus.gain.value, now);
    musicBus.gain.linearRampToValueAtTime(bgmVol, now + 3.5);
    if (music.want) return; music.want = true;
    if (music.buf) startLoop(now + 0.05, true); else loadMusic();
  }
  return {
    init: init, play: play, impact: impact, slide: slide, musicStart: musicStart, _ctx: function () { return ctx; },
    get sfxVol() { return sfxVol; }, get bgmVol() { return bgmVol; }, get hitVol() { return hitVol; }, get slideVol() { return slideVol; },
    setHitVol: function (v) { hitVol = v; lss('ck_hitVol', v); if (hitBus) hitBus.gain.setTargetAtTime(v * 1.3, ctx.currentTime, 0.03); },
    setSlideVol: function (v) { slideVol = v; lss('ck_slideVol', v); if (slideBus) slideBus.gain.setTargetAtTime(v, ctx.currentTime, 0.03); },
    setSfxVol: function (v) { sfxVol = v; lss('ck_sfxVol', v); if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.03); },
    setBgmVol: function (v) { bgmVol = v; lss('ck_bgmVol', v); if (musicBus && music.want) musicBus.gain.setTargetAtTime(v, ctx.currentTime, 0.05); },
    get on() { return on; },
    toggle: function () { on = !on; lss('ck_sfx', on ? '1' : '0'); if (out) out.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.05); return on; }
  };
})();
['pointerdown', 'touchstart', 'keydown'].forEach(function (e) { window.addEventListener(e, function () { SFX.init(); }, { passive: true }); });
// 앱을 내리면 소리 멈춤, 돌아오면 이어서
document.addEventListener('visibilitychange', function () { try { var c = SFX._ctx && SFX._ctx(); if (!c) return; if (document.hidden) c.suspend(); else c.resume(); } catch (e) { } });
