// ===== 효과음 (첨부 효과음 파일 사용 · 실패 시 합성음) + 배경음 =====
'use strict';
function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }

var SFX = (function () {
  var ctx = null, master = null, on = lsGet('rg_sfx', '1') !== '0', vol = +lsGet('rg_vol', '0.8');
  var bufs = {}, loading = false;
  // 효과음 이름 → [파일, 음량]
  var FILES = {
    select: ['select', .45], hover: ['hover', .35], place: ['place', .8], slide: ['slide', .55], draw: ['draw', .6], deal: ['deal', .55],
    shuffle: ['shuffle', .6], heal: ['heal', .75], shield: ['shield', .9], double: ['double', .75], hit: ['hit', .85], thump: ['thump', .7],
    blocked: ['blocked', .8], jester: ['jester', .8], shine: ['shine', .5], reveal: ['reveal', .7], flip: ['flip', .6], attack: ['attack', .8],
    burn: ['burn', .7], kill: ['kill', .7], exact: ['exact', .85], turn: ['turn', .55], yield: ['yield', .6], win: ['win', .85],
    lose: ['lose', .8], curse: ['curse', .6], emote: ['emote', .55], join: ['join', .6], tick: ['tick', .4], relic: ['relic', .6], jackpot: ['jackpot', .6], riffle: ['riffle', .5]
  };
  function init() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = vol; master.connect(ctx.destination); } catch (e) { ctx = null; return; }
    }
    if (ctx.state === 'suspended') ctx.resume();
    if (!loading) { loading = true; Object.keys(FILES).forEach(load); }
  }
  function load(k) {
    var f = FILES[k][0];
    fetch('audio/' + f + '.mp3').then(function (r) { return r.arrayBuffer(); }).then(function (ab) {
      return new Promise(function (res, rej) { ctx.decodeAudioData(ab, res, rej); });
    }).then(function (b) { bufs[k] = b; }).catch(function () { });
  }
  function sample(k, delay, gain, rate) {
    var b = bufs[k]; if (!b || !ctx) return false;
    var s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = b; if (rate) s.playbackRate.value = rate;
    g.gain.value = (FILES[k][1]) * (gain == null ? 1 : gain);
    s.connect(g); g.connect(master); s.start(ctx.currentTime + (delay || 0));
    return true;
  }
  // 합성음 (파일을 못 불러왔을 때 대비)
  function tone(f, t0, dur, type, g, f2) {
    if (!ctx) return;
    var o = ctx.createOscillator(), a = ctx.createGain(), t = ctx.currentTime + (t0 || 0);
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(g || 0.2, t + 0.012); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(a); a.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  var synth = {
    hit: function () { tone(140, 0, 0.3, 'sawtooth', 0.25, 50); }, heal: function () { [660, 880, 1320].forEach(function (f, i) { tone(f, i * .07, .4, 'sine', .12); }); },
    shield: function () { tone(880, 0, .5, 'triangle', .15); }, kill: function () { [392, 523, 659, 784].forEach(function (f, i) { tone(f, i * .09, .5, 'triangle', .14); }); },
    win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * .14, .5, 'triangle', .16); }); }, lose: function () { [392, 349, 311, 262].forEach(function (f, i) { tone(f, i * .25, .6, 'sawtooth', .1); }); },
    attack: function () { tone(90, 0, .6, 'sawtooth', .3, 45); }, reveal: function () { tone(70, 0, 1, 'sawtooth', .18, 55); }
  };
  function p(k, d, g, r) { if (!sample(k, d, g, r) && synth[k]) synth[k](); }
  // 게임 상황별 조합
  var cues = {
    tap: function () { p('select'); },
    sel: function () { p('hover'); },
    card: function () { p('place'); p('slide', .05, .6); },
    hit: function (big) { p('hit'); if (big) p('thump', .02); },
    slash: function () { p('double'); },
    heal: function () { p('shuffle', 0, .5); p('heal', .15); },
    draw: function (n) { for (var i = 0; i < Math.min(n || 1, 6); i++) p('draw', i * .09, .9, 0.95 + Math.random() * .12); },
    shield: function () { p('shield'); },
    blocked: function () { p('blocked'); },
    jester: function () { p('shine'); p('jester', .1); },
    roar: function () { p('attack'); },
    kill: function () { p('burn'); p('kill', .35); },
    exact: function () { p('exact'); p('heal', .2, .6); },
    reveal: function () { p('flip'); p('reveal', .1); },
    turn: function () { p('turn'); },
    yield: function () { p('yield'); },
    discard: function () { p('slide'); },
    deal: function () { p('shuffle'); for (var i = 0; i < 5; i++) p('deal', .9 + i * .12, .7); },
    solojester: function () { p('shuffle'); p('jester', .3); },
    win: function () { p('win'); p('jackpot', 1.2, .7); },
    relic: function () { p('relic'); },
    lose: function () { p('lose'); p('curse', .4); },
    emote: function () { p('emote'); },
    join: function () { p('join'); },
    bad: function () { p('tick', 0, 1, .7); }
  };
  return {
    init: init,
    play: function (k, a) { if (!on) return; init(); try { (cues[k] || function () { p(k); })(a); } catch (e) { } },
    get on() { return on; }, set on(v) { on = v; lsSet('rg_sfx', v ? '1' : '0'); },
    get vol() { return vol; }, set vol(v) { vol = v; if (master) master.gain.value = v; lsSet('rg_vol', v); }
  };
})();
function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { } }

// ===== 배경음: 기본 곡 + 내 폰에 저장된 음악(최대 4곡)을 골라 재생 =====
var BGM = (function () {
  var el = new Audio(); el.loop = true; el.preload = 'auto';
  var on = lsGet('rg_bgm', '1') !== '0', vol = +lsGet('rg_bgmvol', '0.35'), cur = lsGet('rg_bgmcur', 'tavern');
  var tracks = [{ id: 'tavern', name: '선술집의 밤 (기본 분위기음)', src: 'audio/bgm/tavern.mp3' }];
  var started = false, urls = {}, db = null;
  el.volume = vol;
  // 저장소 폴더에 audio/bgm/bgm1~4.mp3를 넣어 두면 자동으로 목록에 추가
  [1, 2, 3, 4].forEach(function (i) {
    var src = 'audio/bgm/bgm' + i + '.mp3';
    fetch(src, { method: 'HEAD' }).then(function (r) { if (r.ok) { tracks.push({ id: 'b' + i, name: '배경음 ' + i, src: src }); if (cur === 'b' + i && started) play(); } }).catch(function () { });
  });
  function openDB() {
    return new Promise(function (res, rej) {
      if (db) return res(db);
      try {
        var rq = indexedDB.open('regicide_bgm', 1);
        rq.onupgradeneeded = function () { rq.result.createObjectStore('songs', { keyPath: 'id' }); };
        rq.onsuccess = function () { db = rq.result; res(db); }; rq.onerror = function () { rej(rq.error); };
      } catch (e) { rej(e); }
    });
  }
  function loadMine() {
    return openDB().then(function (d) {
      return new Promise(function (res) {
        var out = [], tx = d.transaction('songs', 'readonly'), cur2 = tx.objectStore('songs').openCursor();
        cur2.onsuccess = function () { var c = cur2.result; if (c) { out.push(c.value); c.continue(); } else res(out); };
        cur2.onerror = function () { res(out); };
      });
    }).then(function (songs) {
      tracks = tracks.filter(function (t) { return !t.mine; });
      songs.sort(function (a, b) { return a.t - b.t; }).forEach(function (s) {
        if (!urls[s.id]) urls[s.id] = URL.createObjectURL(s.blob);
        tracks.push({ id: s.id, name: s.name, src: urls[s.id], mine: true });
      });
      return tracks;
    }).catch(function () { return tracks; });
  }
  function find(id) { for (var i = 0; i < tracks.length; i++) if (tracks[i].id === id) return tracks[i]; return null; }
  function play() {
    if (!on) { el.pause(); return; }
    var t = find(cur) || tracks[0]; cur = t.id;
    if (el.dataset.id !== t.id) { el.src = t.src; el.dataset.id = t.id; }
    var pr = el.play(); if (pr && pr.catch) pr.catch(function () { });
  }
  var ready = loadMine();
  document.addEventListener('visibilitychange', function () { if (document.hidden) el.pause(); else if (on && started) play(); });
  return {
    get tracks() { return tracks; }, get cur() { return cur; }, get on() { return on; }, get vol() { return vol; },
    start: function () { if (started) { if (on && el.paused) play(); return; } started = true; ready.then(play); },
    select: function (id) { cur = id; lsSet('rg_bgmcur', id); on = true; lsSet('rg_bgm', '1'); started = true; play(); },
    setOn: function (v) { on = v; lsSet('rg_bgm', v ? '1' : '0'); if (v) { started = true; play(); } else el.pause(); },
    setVol: function (v) { vol = v; el.volume = v; lsSet('rg_bgmvol', v); },
    duck: function (d) { el.volume = d ? vol * 0.35 : vol; },
    add: function (files) {
      var list = Array.prototype.slice.call(files || []);
      return openDB().then(function (d) {
        return loadMine().then(function () {
          var mine = tracks.filter(function (t) { return t.mine; });
          var room = 4 - mine.length, added = [];
          list.slice(0, Math.max(0, room)).forEach(function (f, i) {
            var id = 'm' + Date.now() + i, name = (f.name || '내 음악').replace(/\.[^.]+$/, '').slice(0, 30);
            added.push(id);
            d.transaction('songs', 'readwrite').objectStore('songs').put({ id: id, name: name, blob: f, t: Date.now() + i });
          });
          return new Promise(function (r) { setTimeout(r, 250); }).then(loadMine).then(function () { return { added: added.length, skipped: list.length - added.length }; });
        });
      });
    },
    remove: function (id) {
      return openDB().then(function (d) {
        d.transaction('songs', 'readwrite').objectStore('songs').delete(id);
        if (urls[id]) { URL.revokeObjectURL(urls[id]); delete urls[id]; }
        if (cur === id) { cur = 'tavern'; lsSet('rg_bgmcur', cur); if (on && started) play(); }
        return new Promise(function (r) { setTimeout(r, 200); }).then(loadMine);
      });
    },
    shuffle: function () { var t = tracks[(Math.random() * tracks.length) | 0]; this.select(t.id); return t; },
    refresh: function () { return loadMine(); }
  };
})();
