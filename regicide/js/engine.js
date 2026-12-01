// ===== 레지사이드 규칙 엔진 (공식 룰북 기준) =====
'use strict';
function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function sum(arr, f) { var s = 0; for (var i = 0; i < arr.length; i++) s += f ? f(arr[i]) : arr[i]; return s; }

var Engine = {};

Engine.newGame = function (seats, firstSeat) {
  var n = seats.length;
  var royals = function (r) { return shuffle(SUITS.map(function (s) { return r + s; })); };
  var castle = royals('J').concat(royals('Q'), royals('K')); // 앞쪽이 맨 위
  var tavern = [];
  SUITS.forEach(function (s) { ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10'].forEach(function (r) { tavern.push(r + s); }); });
  for (var j = 1; j <= JESTERS[n]; j++) tavern.push('JK' + j);
  shuffle(tavern);
  var st = {
    v: 1, phase: 'play', n: n, maxHand: HAND_SIZE[n],
    players: seats.map(function (s) { return { id: s.id, name: s.name, hand: [], ctl: null, ai: !!s.ai }; }),
    castle: castle, tavern: tavern, discard: [],
    enemy: null, dmg: 0, cancelled: false, plays: [],
    cur: firstSeat == null ? (Math.random() * n) | 0 : firstSeat,
    step: 'play', need: 0, yieldStreak: 0,
    solo: n === 1 ? { left: 2, used: 0 } : null,
    defeated: [], stats: { turns: 1, start: Date.now(), end: 0, dealt: 0 },
    log: [], fx: [], fxId: 0, result: null, reason: ''
  };
  // 한 장씩 돌아가며 최대 손패까지 나눠주기
  for (var k = 0; k < st.maxHand; k++) st.players.forEach(function (p) { if (st.tavern.length) p.hand.push(st.tavern.shift()); });
  st.enemy = st.castle.shift();
  st.fx = [{ k: 'start' }, { k: 'reveal', e: st.enemy }];
  st.fxId = 1;
  Engine.log(st, '⚔ 모험 시작! 첫 적 ' + cTitle(st.enemy) + ' ' + cName(st.enemy) + ' 등장');
  Engine.log(st, st.players[st.cur].name + ' 님이 먼저 시작해요');
  return st;
};

Engine.log = function (st, t) { st.log.push(t); if (st.log.length > 40) st.log.splice(0, st.log.length - 40); };
Engine.eSuit = function (st) { return cSuit(st.enemy); };
Engine.eStat = function (st) { return ROYAL[cRank(st.enemy)]; };
Engine.immune = function (st, suit) { return suit === Engine.eSuit(st) && !st.cancelled; };
Engine.shield = function (st) {
  // 스페이드 적이면 광대로 면역이 풀린 뒤에야(이전 스페이드 포함) 방패가 적용
  if (Engine.eSuit(st) === 'S' && !st.cancelled) return 0;
  return sum(st.plays, function (p) { return p.suits && p.suits.indexOf('S') >= 0 ? p.v : 0; });
};
Engine.enemyAtk = function (st) { return Math.max(0, Engine.eStat(st).atk - Engine.shield(st)); };
Engine.handSum = function (hand) { return sum(hand, cVal); };
Engine.canYield = function (st) { return st.n === 1 ? true : st.yieldStreak < st.n - 1; };

// 낼 수 있는 조합인지 검사
Engine.validate = function (st, seat, ids) {
  var hand = st.players[seat].hand;
  if (!ids.length) return { ok: false, msg: '낼 카드를 골라 주세요' };
  for (var i = 0; i < ids.length; i++) if (hand.indexOf(ids[i]) < 0) return { ok: false, msg: '손에 없는 카드예요' };
  var n = ids.length, v = sum(ids, cVal);
  var suits = [];
  ids.forEach(function (id) { var s = cSuit(id); if (s && suits.indexOf(s) < 0) suits.push(s); });
  if (n === 1) return { ok: true, v: v, suits: suits, jester: isJester(ids[0]) };
  if (ids.some(isJester)) return { ok: false, msg: '광대는 항상 혼자서만 낼 수 있어요' };
  var aces = ids.filter(isAce).length;
  if (aces) {
    if (n === 2) return { ok: true, v: v, suits: suits, pet: true };
    return { ok: false, msg: '동물 동료(A)는 다른 카드 딱 1장과만 함께 낼 수 있어요' };
  }
  var r = cRank(ids[0]);
  if (!ids.every(function (id) { return cRank(id) === r; })) return { ok: false, msg: '콤보는 같은 숫자끼리만 묶을 수 있어요' };
  if (ROYAL[r]) return { ok: false, msg: '왕족 카드는 콤보로 묶을 수 없어요' };
  if (n > 4) return { ok: false, msg: '콤보는 최대 4장까지예요' };
  if (v > 10) return { ok: false, msg: '콤보 합이 10을 넘을 수 없어요 (지금 ' + v + ')' };
  return { ok: true, v: v, suits: suits, combo: true };
};

// 미리보기: 이 카드를 내면 어떻게 되는지
Engine.preview = function (st, seat, ids) {
  var val = Engine.validate(st, seat, ids);
  if (!val.ok) return val;
  var p = { ok: true, v: val.v, suits: val.suits, jester: val.jester, eff: [], blocked: [] };
  if (val.jester) return p;
  var order = ['H', 'D', 'S', 'C'];
  var dbl = false, heal = 0, draw = 0, shieldAdd = 0;
  order.forEach(function (s) {
    if (val.suits.indexOf(s) < 0) return;
    if (Engine.immune(st, s)) { p.blocked.push(s); return; }
    if (s === 'H') heal = Math.min(val.v, st.discard.length);
    if (s === 'D') {
      var room = 0; st.players.forEach(function (pl, i) { room += st.maxHand - (pl.hand.length - (i === seat ? ids.length : 0)); });
      draw = Math.min(val.v, st.tavern.length + heal, room);
    }
    if (s === 'S') shieldAdd = val.v;
    if (s === 'C') dbl = true;
  });
  var hit = dbl ? val.v * 2 : val.v;
  var hp = Engine.eStat(st).hp;
  p.dbl = dbl; p.heal = heal; p.draw = draw; p.shieldAdd = shieldAdd; p.hit = hit;
  p.kill = st.dmg + hit >= hp; p.exact = st.dmg + hit === hp; p.left = Math.max(0, hp - st.dmg - hit);
  p.atkAfter = Math.max(0, Engine.eStat(st).atk - Engine.shield(st) - shieldAdd);
  var rest = st.players[seat].hand.filter(function (c) { return ids.indexOf(c) < 0; });
  p.restSum = Engine.handSum(rest);
  p.danger = !p.kill && p.restSum < p.atkAfter && !(st.solo && st.solo.left > 0) && !(val.suits.indexOf('D') >= 0 && draw > 0);
  return p;
};

function fxPush(st, f) { st.fx.push(f); }
function beginAction(st) { st = clone(st); st.fx = []; st.fxId = (st.fxId || 0) + 1; return st; }

Engine.play = function (st0, ids) {
  var st = beginAction(st0), seat = st.cur, pl = st.players[seat];
  var val = Engine.validate(st, seat, ids);
  if (!val.ok || st.step !== 'play' || st.phase !== 'play') return null;
  pl.hand = pl.hand.filter(function (c) { return ids.indexOf(c) < 0; });
  pl.ctl = null;
  st.yieldStreak = 0;
  if (val.jester) {
    st.cancelled = true;
    st.plays.push({ s: seat, c: ids.slice(), v: 0, suits: [], j: 1 });
    fxPush(st, { k: 'play', s: seat, c: ids.slice() });
    fxPush(st, { k: 'jester', s: seat, e: Engine.eSuit(st) });
    Engine.log(st, '🃏 ' + pl.name + ' 님이 광대를 냈어요 — ' + SUIT[Engine.eSuit(st)].ko + ' 면역 해제! 다음 차례를 고르는 중');
    st.step = 'jester';
    return st;
  }
  var v = val.v;
  st.plays.push({ s: seat, c: ids.slice(), v: v, suits: val.suits.slice() });
  fxPush(st, { k: 'play', s: seat, c: ids.slice(), v: v });
  var txt = pl.name + ' 님 ' + ids.map(function (c) { return SUIT[cSuit(c)].sym + cRank(c); }).join('+') + ' (공격 ' + v + ')';
  var dbl = false;
  ['H', 'D', 'S', 'C'].forEach(function (s) {
    if (val.suits.indexOf(s) < 0) return;
    if (Engine.immune(st, s)) { fxPush(st, { k: 'blocked', suit: s }); txt += ' · ' + SUIT[s].sym + ' 면역'; return; }
    if (s === 'H') {
      shuffle(st.discard);
      var mv = st.discard.splice(0, Math.min(v, st.discard.length));
      st.tavern = st.tavern.concat(mv);
      fxPush(st, { k: 'heal', n: mv.length });
      txt += ' · 치유 ' + mv.length + '장';
    }
    if (s === 'D') {
      var drawn = 0, skip = 0, i = seat, got = st.players.map(function () { return 0; });
      while (drawn < v && st.tavern.length) {
        var p = st.players[i];
        if (p.hand.length < st.maxHand) { p.hand.push(st.tavern.shift()); got[i]++; drawn++; skip = 0; }
        else { skip++; if (skip >= st.n) break; }
        i = (i + 1) % st.n;
      }
      fxPush(st, { k: 'draw', n: drawn, got: got });
      txt += ' · 보급 ' + drawn + '장';
    }
    if (s === 'S') { fxPush(st, { k: 'shield', n: v, total: Engine.shield(st) }); txt += ' · 방패 ' + v; }
    if (s === 'C') { dbl = true; txt += ' · 2배'; }
  });
  var hit = dbl ? v * 2 : v;
  var hp = Engine.eStat(st).hp;
  st.dmg += hit;
  fxPush(st, { k: 'hit', n: hit, dbl: dbl, dmg: Math.min(st.dmg, hp), hp: hp });
  Engine.log(st, txt + ' → ' + hit + ' 피해');
  if (st.dmg >= hp) return Engine._kill(st);
  return Engine._startDefend(st);
};

Engine._kill = function (st) {
  var hp = Engine.eStat(st).hp, exact = st.dmg === hp, e = st.enemy;
  st.plays.forEach(function (p) { st.discard = st.discard.concat(p.c); });
  if (exact) st.tavern.unshift(e); else st.discard.push(e);
  st.defeated.push({ e: e, exact: exact });
  fxPush(st, { k: 'kill', e: e, exact: exact });
  Engine.log(st, (exact ? '✨ 정화! ' : '💥 격파! ') + cTitle(e) + ' ' + cName(e) + (exact ? ' — 딱 맞춰 쓰러뜨려 선술집 덱 맨 위로 합류' : ' 쓰러짐'));
  st.plays = []; st.dmg = 0; st.cancelled = false; st.yieldStreak = 0;
  if (!st.castle.length) {
    st.phase = 'over'; st.result = 'win'; st.step = 'over'; st.stats.end = Date.now();
    fxPush(st, { k: 'win' });
    Engine.log(st, '👑 마지막 킹을 무너뜨렸어요! 승리!');
    return st;
  }
  st.enemy = st.castle.shift();
  fxPush(st, { k: 'reveal', e: st.enemy });
  Engine.log(st, '새 적 ' + cTitle(st.enemy) + ' ' + cName(st.enemy) + ' 등장 — ' + st.players[st.cur].name + ' 님이 이어서 공격');
  st.step = 'play';
  return Engine._checkStart(st);
};

Engine._startDefend = function (st) {
  var atk = Engine.enemyAtk(st), pl = st.players[st.cur];
  if (atk <= 0) {
    fxPush(st, { k: 'atk', s: st.cur, n: 0 });
    Engine.log(st, '🛡 방패가 적의 공격을 모두 막았어요');
    return Engine._next(st, (st.cur + 1) % st.n);
  }
  st.step = 'defend'; st.need = atk;
  fxPush(st, { k: 'atk', s: st.cur, n: atk });
  if (Engine.handSum(pl.hand) < atk && !(st.solo && st.solo.left > 0)) return Engine._lose(st, pl.name + ' 님이 반격 ' + atk + '을(를) 막지 못했어요 (손패 합 ' + Engine.handSum(pl.hand) + ')');
  return st;
};

Engine.defend = function (st0, ids) {
  var st = beginAction(st0), pl = st.players[st.cur];
  if (st.step !== 'defend') return null;
  for (var i = 0; i < ids.length; i++) if (pl.hand.indexOf(ids[i]) < 0) return null;
  var s = sum(ids, cVal);
  if (s < st.need) return null;
  pl.hand = pl.hand.filter(function (c) { return ids.indexOf(c) < 0; });
  pl.ctl = null;
  st.discard = st.discard.concat(ids);
  fxPush(st, { k: 'discard', s: st.cur, c: ids.slice() });
  Engine.log(st, pl.name + ' 님이 ' + ids.length + '장(합 ' + s + ')을 버려 반격 ' + st.need + '을(를) 버텼어요');
  st.need = 0;
  return Engine._next(st, (st.cur + 1) % st.n);
};

Engine.yieldTurn = function (st0) {
  var st = beginAction(st0), pl = st.players[st.cur];
  if (st.step !== 'play' || !Engine.canYield(st)) return null;
  pl.ctl = null;
  st.yieldStreak++;
  fxPush(st, { k: 'yield', s: st.cur });
  Engine.log(st, '🏳 ' + pl.name + ' 님이 공격을 넘겼어요 (양보)');
  return Engine._startDefend(st);
};

Engine.chooseNext = function (st0, seat) {
  var st = beginAction(st0);
  if (st.step !== 'jester') return null;
  st.players[st.cur].ctl = null;
  fxPush(st, { k: 'choose', s: st.cur, to: seat });
  Engine.log(st, '👉 다음 차례: ' + st.players[seat].name + ' 님');
  return Engine._next(st, seat);
};

// 1인 전용: 광대 능력 — 손패를 모두 버리고 8장까지 새로 받기
Engine.soloJester = function (st0) {
  var st = beginAction(st0), pl = st.players[0];
  if (!st.solo || st.solo.left <= 0 || (st.step !== 'play' && st.step !== 'defend')) return null;
  st.solo.left--; st.solo.used++;
  st.discard = st.discard.concat(pl.hand); pl.hand = [];
  while (pl.hand.length < st.maxHand && st.tavern.length) pl.hand.push(st.tavern.shift());
  fxPush(st, { k: 'solojester', n: pl.hand.length });
  Engine.log(st, '🃏 광대의 힘! 손패를 모두 버리고 ' + pl.hand.length + '장을 새로 받았어요 (남은 광대 ' + st.solo.left + ')');
  if (st.step === 'defend' && Engine.handSum(pl.hand) < st.need && st.solo.left <= 0) return Engine._lose(st, '새 손패로도 반격 ' + st.need + '을(를) 막지 못했어요');
  if (st.step === 'play') return Engine._checkStart(st);
  return st;
};

Engine._next = function (st, seat) {
  st.cur = seat; st.step = 'play'; st.need = 0; st.stats.turns++;
  return Engine._checkStart(st);
};
Engine._checkStart = function (st) {
  var pl = st.players[st.cur];
  if (!pl.hand.length) {
    if (st.solo) { if (st.solo.left <= 0) return Engine._lose(st, '손패가 바닥났고 남은 광대도 없어요'); }
    else if (!Engine.canYield(st)) return Engine._lose(st, pl.name + ' 님이 낼 카드도 없고 양보도 할 수 없어요');
  }
  return st;
};
Engine._lose = function (st, why) {
  st.phase = 'over'; st.result = 'lose'; st.step = 'over'; st.reason = why; st.stats.end = Date.now();
  fxPush(st, { k: 'lose' });
  Engine.log(st, '☠ ' + why);
  return st;
};

// 반격을 막을 추천 조합: 합이 필요량 이상 중 가장 작게, 같으면 장수 적게
Engine.suggestDefend = function (hand, need) {
  var n = hand.length, best = null, bs = 1e9, bc = 99;
  if (n > 12) n = 12;
  for (var m = 1; m < (1 << n); m++) {
    var s = 0, c = 0;
    for (var i = 0; i < n; i++) if (m & (1 << i)) { s += cVal(hand[i]); c++; }
    if (s >= need && (s < bs || (s === bs && c < bc))) { bs = s; bc = c; best = m; }
  }
  if (best == null) return null;
  return hand.filter(function (_, i) { return best & (1 << i); });
};
