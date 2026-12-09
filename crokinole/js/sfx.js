// ===== 효과음 — 첨부한 Kenney 효과음(mp3 변환본) =====
'use strict';
var SFX = (function () {
  var ctx = null, master = null, bufs = {}, last = {}, started = false;
  var on = (function () { try { return localStorage.getItem('ck_sfx') !== '0'; } catch (e) { return true; } })();
  var FILES = ['wl1', 'wl2', 'wm1', 'wm2', 'wm3', 'wm4', 'wm5', 'wh1', 'wh2', 'wh3', 'wh4', 'hit1', 'hit2', 'hit3', 'peg1', 'peg2', 'hole', 'ditch', 'place', 'click', 'confirm', 'foul', 'select', 'win', 'drop', 'shoot'];
  function init() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination); } catch (e) { return; }
    }
    if (ctx.state === 'suspended') ctx.resume();
    if (started) return; started = true;
    FILES.forEach(function (f) {
      fetch('assets/sfx/' + f + '.mp3').then(function (r) { return r.arrayBuffer(); })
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
  var TIER = { l: ['wl1', 'wl2'], m: ['wm1', 'wm2', 'wm3', 'wm4', 'wm5'], h: ['wh1', 'wh2', 'wh3', 'wh4'] }, rr = { l: 0, m: 0, h: 0 };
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
    src.buffer = b; src.playbackRate.value = 1.06 + Math.random() * 0.12; // 작은 원반 → 살짝 높고 단단하게
    g.gain.setValueAtTime(vol, now); g.gain.setTargetAtTime(0, now + 0.16, 0.045); // 짧게 끊기
    src.connect(g); g.connect(master); voices++; src.onended = function () { voices--; };
    src.start(now); src.stop(now + 0.34);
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
      g.gain.value = 0; src.connect(lp); lp.connect(g); g.connect(master);
      src.start(now, Math.random() * bufs.slide.duration); sl = { src: src, g: g, lp: lp };
    }
    if (!sl) return;
    sl.g.gain.setTargetAtTime(level, now, level > sl.g.gain.value ? 0.015 : 0.06);
    sl.src.playbackRate.setTargetAtTime(0.8 + Math.min(1, speed / 120) * 0.45, now, 0.05);
    sl.lp.frequency.setTargetAtTime(1400 + Math.min(1, speed / 120) * 3200, now, 0.05);
    if (level <= 0.01) { var s0 = sl; sl = null; s0.g.gain.setTargetAtTime(0, now, 0.04); s0.src.stop(now + 0.3); }
  }
  return {
    init: init, play: play, impact: impact, slide: slide,
    get on() { return on; },
    toggle: function () { on = !on; try { localStorage.setItem('ck_sfx', on ? '1' : '0'); } catch (e) { } return on; }
  };
})();
['pointerdown', 'touchstart', 'keydown'].forEach(function (e) { window.addEventListener(e, function () { SFX.init(); }, { passive: true }); });
