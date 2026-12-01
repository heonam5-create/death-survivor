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
    lose: ['lose', .8], curse: ['curse', .6], emote: ['emote', .55], join: ['join', .6], tick: ['tick', .4], relic: ['relic', .6], jackpot: ['jackpot', .6], riffle: ['riffle', .5],
    groan1: ['groan1', .8], groan2: ['groan2', .8], groan3: ['groan3', .8], pain1: ['pain1', .75], pain2: ['pain2', .75], pain3: ['pain3', .75],
    hitheavy1: ['hitheavy1', 1], hitheavy2: ['hitheavy2', 1], hitheavy3: ['hitheavy3', 1], hitmed1: ['hitmed1', .9], hitmed2: ['hitmed2', .9], hitmed3: ['hitmed3', .9],
    metalheavy: ['metalheavy', .6], woodheavy: ['woodheavy', .9], plateheavy: ['plateheavy', .6], bell: ['bell', .7], glass: ['glass', .7], softland: ['softland', .7],
    sword1: ['sword1', .85], sword2: ['sword2', .85], shieldblock1: ['shieldblock1', .85], shieldblock2: ['shieldblock2', .85],
    magicproj1: ['magicproj1', .8], magicproj2: ['magicproj2', .8], thunk1: ['thunk1', .7], thunk2: ['thunk2', .7], whoosh: ['whoosh', .6], slash2: ['slash2', .7], smash: ['smash', .9],
    carddraw: ['carddraw', .7], cardflip: ['cardflip', .7], decksq: ['decksq', .7], cardhover: ['cardhover', .55], cardsel: ['cardsel', .9], invalid: ['invalid', .7],
    click: ['click', .6], drop: ['drop', .6], confirm: ['confirm', .55], fireball: ['fireball', .7], lightning: ['lightning', .55]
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
    tap: function () { p('click'); },
    sel: function () { p('cardsel', 0, 1, 0.97 + Math.random() * .06); },
    card: function () { p('cardflip'); p('slide', .05, .5); },
    fly: function () { p('carddraw', 0, .8, 0.9 + Math.random() * .2); },
    land: function () { p('softland', 0, .8); p('place', .01, .5); },
    whoosh: function () { p('whoosh', 0, 1, 0.9 + Math.random() * .25); },
    impact: function (big) { var r = 1 + ((Math.random() * 3) | 0); p((big ? 'hitheavy' : 'hitmed') + r, 0, 1, 0.94 + Math.random() * .12); p('hit', .01, .55); if (big) { p('thump', .02, .9); p('metalheavy', .03, .5, .8); } },
    pain: function (rate) { p('pain' + (1 + ((Math.random() * 3) | 0)), 0, 1, (rate || 1) * (0.93 + Math.random() * .14)); },
    groan: function (rate) { p('groan' + (1 + ((Math.random() * 3) | 0)), 0, 1, (rate || 1) * (0.95 + Math.random() * .1)); },
    weapon: function (s) { if (s === 'S') p(Math.random() < .5 ? 'sword1' : 'sword2'); else if (s === 'C') { p('woodheavy'); p('smash', .02, .6); } else if (s === 'D') { p('magicproj1', 0, .8); p('fireball', .05, .8, 1.15); } else { p('magicproj2', 0, .8); p('lightning', .05, .5, 1.25); } },
    hit: function (big) { p('hit'); if (big) p('thump', .02); },
    slash: function () { p('double'); },
    heal: function () { p('shuffle', 0, .6); p('decksq', .7, .7); p('heal', .2); },
    draw: function (n) { for (var i = 0; i < Math.min(n || 1, 8); i++) p('carddraw', i * .11, .8, 0.92 + Math.random() * .16); },
    shield: function () { p(Math.random() < .5 ? 'shieldblock1' : 'shieldblock2'); p('shield', .05, .6); },
    blocked: function () { p('glass'); p('blocked', .04, .8); },
    jester: function () { p('shine'); p('jester', .1); },
    roar: function () { p('attack'); },
    kill: function () { p('plateheavy'); p('burn', .05); p('kill', .4); },
    exact: function () { p('bell'); p('exact', .1); p('heal', .3, .6); },
    reveal: function () { p('cardflip'); p('flip', .05); p('reveal', .1); },
    turn: function () { p('turn'); p('confirm', .1, .5); },
    yield: function () { p('yield'); },
    discard: function () { p('slide'); p('carddraw', .1, .6, .8); },
    deal: function () { p('shuffle'); p('decksq', 1.0, .8); for (var i = 0; i < 8; i++) p('carddraw', 1.2 + i * .1, .7, 0.9 + Math.random() * .2); },
    solojester: function () { p('shuffle'); p('decksq', .8); p('jester', .3); },
    win: function () { p('win'); p('jackpot', 1.2, .7); },
    relic: function () { p('relic'); },
    lose: function () { p('lose'); p('curse', .4); },
    emote: function () { p('emote'); },
    join: function () { p('join'); },
    bad: function () { p('invalid'); }
  };
  return {
    init: init,
    play: function (k, a) { if (!on) return; init(); try { (cues[k] || function () { p(k); })(a); } catch (e) { } },
    get on() { return on; }, set on(v) { on = v; lsSet('rg_sfx', v ? '1' : '0'); },
    get vol() { return vol; }, set vol(v) { vol = v; if (master) master.gain.value = v; lsSet('rg_vol', v); }
  };
})();
function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { } }

// ===== 배경음: 던전 BGM 5곡 중 선택 + 킹(보스)전 자동 보스 음악 + 내 폰 음악(최대 4곡) =====
var BGM = (function () {
  var el = new Audio(), bossEl = new Audio(); el.loop = true; bossEl.loop = true; el.preload = 'auto'; bossEl.preload = 'none';
  bossEl.src = 'audio/bgm/boss.mp3';
  var on = lsGet('rg_bgm', '1') !== '0', vol = +lsGet('rg_bgmvol', '0.35'), cur = lsGet('rg_bgmcur', '');
  var tracks = [
    { id: 'd1', name: '던전 BGM 1', src: 'audio/bgm/dungeon1.mp3' }, { id: 'd2', name: '던전 BGM 2', src: 'audio/bgm/dungeon2.mp3' },
    { id: 'd3', name: '던전 BGM 3', src: 'audio/bgm/dungeon3.mp3' }, { id: 'd4', name: '던전 BGM 4', src: 'audio/bgm/dungeon4.mp3' },
    { id: 'd5', name: '던전 BGM 5', src: 'audio/bgm/dungeon5.mp3' }];
  if (!cur || cur === 'tavern') cur = tracks[(Math.random() * 5) | 0].id;
  var started = false, urls = {}, db = null, boss = false, fadeT = null;
  el.volume = vol; bossEl.volume = 0;
  function openDB() {
    return new Promise(function (res, rej) {
      if (db) return res(db);
      try { var rq = indexedDB.open('regicide_bgm', 1); rq.onupgradeneeded = function () { rq.result.createObjectStore('songs', { keyPath: 'id' }); }; rq.onsuccess = function () { db = rq.result; res(db); }; rq.onerror = function () { rej(rq.error); }; } catch (e) { rej(e); }
    });
  }
  function loadMine() {
    return openDB().then(function (d) {
      return new Promise(function (res) { var out = [], c = d.transaction('songs', 'readonly').objectStore('songs').openCursor(); c.onsuccess = function () { var x = c.result; if (x) { out.push(x.value); x.continue(); } else res(out); }; c.onerror = function () { res(out); }; });
    }).then(function (songs) {
      tracks = tracks.filter(function (t) { return !t.mine; });
      songs.sort(function (a, b) { return a.t - b.t; }).forEach(function (s) { if (!urls[s.id]) urls[s.id] = URL.createObjectURL(s.blob); tracks.push({ id: s.id, name: s.name, src: urls[s.id], mine: true }); });
      return tracks;
    }).catch(function () { return tracks; });
  }
  function find(id) { for (var i = 0; i < tracks.length; i++) if (tracks[i].id === id) return tracks[i]; return null; }
  function fade(a, to, ms, done) {
    var from = a.volume, t0 = Date.now();
    (function step() { var k = Math.min(1, (Date.now() - t0) / ms); a.volume = Math.max(0, Math.min(1, from + (to - from) * k)); if (k < 1) setTimeout(step, 40); else if (done) done(); })();
  }
  function safePlay(a) { var pr = a.play(); if (pr && pr.catch) pr.catch(function () { }); }
  function play() {
    if (!on) { el.pause(); bossEl.pause(); return; }
    var t = find(cur) || tracks[0]; cur = t.id;
    if (el.dataset.id !== t.id) { el.src = t.src; el.dataset.id = t.id; }
    if (boss) { el.pause(); bossEl.volume = vol; safePlay(bossEl); }
    else { bossEl.pause(); el.volume = vol; safePlay(el); }
  }
  var ready = loadMine();
  document.addEventListener('visibilitychange', function () { if (document.hidden) { el.pause(); bossEl.pause(); } else if (on && started) play(); });
  return {
    get tracks() { return tracks; }, get cur() { return cur; }, get on() { return on; }, get vol() { return vol; }, get boss() { return boss; },
    start: function () { if (started) { if (on && el.paused && bossEl.paused) play(); return; } started = true; ready.then(play); },
    select: function (id) { cur = id; lsSet('rg_bgmcur', id); on = true; lsSet('rg_bgm', '1'); started = true; play(); },
    setOn: function (v) { on = v; lsSet('rg_bgm', v ? '1' : '0'); if (v) { started = true; play(); } else { el.pause(); bossEl.pause(); } },
    setVol: function (v) { vol = v; (boss ? bossEl : el).volume = v; lsSet('rg_bgmvol', v); },
    // 킹(보스)전이면 보스 음악으로 부드럽게 전환
    setBoss: function (b) {
      if (b === boss) return; boss = b;
      if (!on || !started) return;
      if (b) { bossEl.currentTime = 0; bossEl.volume = 0; safePlay(bossEl); fade(el, 0, 900, function () { el.pause(); }); fade(bossEl, vol, 1200); }
      else { el.volume = 0; safePlay(el); fade(bossEl, 0, 900, function () { bossEl.pause(); }); fade(el, vol, 1200); }
    },
    add: function (files) {
      var list = Array.prototype.slice.call(files || []);
      return openDB().then(function (d) {
        return loadMine().then(function () {
          var room = 4 - tracks.filter(function (t) { return t.mine; }).length, added = 0;
          list.slice(0, Math.max(0, room)).forEach(function (f, i) { added++; d.transaction('songs', 'readwrite').objectStore('songs').put({ id: 'm' + Date.now() + i, name: (f.name || '내 음악').replace(/\.[^.]+$/, '').slice(0, 30), blob: f, t: Date.now() + i }); });
          return new Promise(function (r) { setTimeout(r, 250); }).then(loadMine).then(function () { return { added: added, skipped: list.length - added }; });
        });
      });
    },
    remove: function (id) {
      return openDB().then(function (d) {
        d.transaction('songs', 'readwrite').objectStore('songs').delete(id);
        if (urls[id]) { URL.revokeObjectURL(urls[id]); delete urls[id]; }
        if (cur === id) { cur = 'd1'; lsSet('rg_bgmcur', cur); if (on && started) play(); }
        return new Promise(function (r) { setTimeout(r, 200); }).then(loadMine);
      });
    },
    shuffle: function () { var t = tracks[(Math.random() * tracks.length) | 0]; this.select(t.id); return t; },
    refresh: function () { return loadMine(); }
  };
})();
