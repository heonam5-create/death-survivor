// ===== 효과음 — 첨부한 Kenney 효과음(mp3 변환본) =====
'use strict';
var SFX = (function () {
  var ctx = null, master = null, bufs = {}, last = {}, started = false;
  var on = (function () { try { return localStorage.getItem('ck_sfx') !== '0'; } catch (e) { return true; } })();
  var FILES = ['hit1', 'hit2', 'hit3', 'peg1', 'peg2', 'hole', 'ditch', 'place', 'click', 'confirm', 'foul', 'select', 'win', 'drop', 'shoot'];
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
  }
  function play(name, vol, rate, gap) {
    if (!on || !ctx || !bufs[name]) return;
    var now = ctx.currentTime; if (last[name] && now - last[name] < (gap || 0.03)) return; last[name] = now;
    var s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = bufs[name]; s.playbackRate.value = rate || 1; g.gain.value = vol == null ? 1 : vol;
    s.connect(g); g.connect(master); s.start();
  }
  return {
    init: init, play: play,
    get on() { return on; },
    toggle: function () { on = !on; try { localStorage.setItem('ck_sfx', on ? '1' : '0'); } catch (e) { } return on; }
  };
})();
['pointerdown', 'touchstart', 'keydown'].forEach(function (e) { window.addEventListener(e, function () { SFX.init(); }, { passive: true }); });
