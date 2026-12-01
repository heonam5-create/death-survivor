// ===== AI 동료 (자기 손패 + 공개 정보만 사용, 유저를 돕는 방향으로 판단) =====
'use strict';
var AI = {};

// 낼 수 있는 모든 조합
AI.options = function (st, seat) {
  var h = st.players[seat].hand, out = [], seen = {};
  function add(c) { var k = c.slice().sort().join(','); if (seen[k]) return; seen[k] = 1; if (Engine.validate(st, seat, c).ok) out.push(c); }
  for (var i = 0; i < h.length; i++) {
    add([h[i]]);
    for (var j = i + 1; j < h.length; j++) {
      add([h[i], h[j]]);
      for (var k = j + 1; k < h.length; k++) {
        add([h[i], h[j], h[k]]);
        for (var l = k + 1; l < h.length; l++) add([h[i], h[j], h[k], h[l]]);
      }
    }
  }
  return out;
};

AI.scorePlay = function (st, seat, ids) {
  var p = Engine.preview(st, seat, ids);
  if (!p.ok) return null;
  var es = Engine.eStat(st), remHP = es.hp - st.dmg, s = 0;
  var cost = sum(ids, function (c) { return isJester(c) ? 0 : cVal(c); });
  if (p.jester) return { p: p, s: -9999 }; // 광대는 따로 판단
  var myDraw = 0;
  if (p.draw) { // 시계방향으로 나눠 받는 내 몫 대략
    myDraw = Math.min(st.maxHand - (st.players[seat].hand.length - ids.length), Math.ceil(p.draw / st.n));
  }
  if (p.kill) {
    s += 120 + (p.exact ? 45 : 0);
    s -= (p.hit - remHP) * 1.6; // 낭비된 피해
    if (st.castle.length === 0) s += 500; // 마지막 킹
  } else {
    s += p.hit * 1.8;
    var after = p.restSum + myDraw * 5;
    if (after < p.atkAfter) s -= 400; // 반격을 못 버팀
    else s -= p.atkAfter * 0.9;
    if (p.left <= 6) s += 8; // 다음 사람이 마무리하기 좋음
  }
  if (p.heal) s += p.heal * (st.tavern.length < 8 ? 1.6 : 0.7);
  if (p.draw) s += p.draw * 4.5;
  if (p.shieldAdd && !p.kill) s += Math.min(p.shieldAdd, Engine.enemyAtk(st)) * 2.4 * Math.min(1, (remHP - p.hit) / 15 + 0.4);
  s -= cost * 1.1;
  ids.forEach(function (c) { if (isRoyal(c)) s -= 4; });
  p.blocked.forEach(function () { s -= 3; });
  return { p: p, s: s };
};

// 내 차례 판단 → {t:'play', c:[..]} | {t:'yield'}
AI.decide = function (st, seat) {
  var pl = st.players[seat], best = null;
  AI.options(st, seat).forEach(function (c) {
    if (c.length === 1 && isJester(c[0])) return;
    var r = AI.scorePlay(st, seat, c);
    if (r && (!best || r.s > best.s)) best = { t: 'play', c: c, s: r.s };
  });
  // 양보
  if (Engine.canYield(st)) {
    var atk = Engine.enemyAtk(st), hs = Engine.handSum(pl.hand);
    var ys = hs < atk ? -1000 : (atk === 0 ? -6 : -25 - atk * 1.3);
    // 유저 바로 앞에서 양보 줄이 끝나면 유저가 양보를 못 하게 되므로 조심
    if (st.yieldStreak + 1 >= st.n - 1) ys -= 25;
    if (!best || ys > best.s) best = { t: 'yield', s: ys };
  }
  // 광대: 위험하거나 면역 때문에 손패가 묶일 때
  var jk = pl.hand.filter(isJester)[0];
  if (jk) {
    var es = Engine.eSuit(st), stuck = pl.hand.filter(function (c) { return cSuit(c) === es; }).length;
    var js = -40;
    if (!best || best.s < -150) js = 200; // 다른 방법으로는 위험 → 반격을 건너뛰는 광대
    else if (!st.cancelled && stuck >= 2 && (es === 'D' || es === 'S' || es === 'H')) js = best.s + 5;
    if (st.cancelled) js = -200;
    if (!best || js > best.s) best = { t: 'play', c: [jk], s: js };
  }
  if (!best) return pl.hand.length ? { t: 'play', c: [pl.hand[0]] } : { t: 'yield' };
  return best;
};

// 반격 막기: 합이 필요량 이상 중 최소, 같으면 쓸모가 적은 카드부터 버림
AI.defend = function (st, seat) {
  var h = st.players[seat].hand, need = st.need, n = Math.min(h.length, 12), best = null, bs = 1e9, bu = 1e9;
  function util(c) {
    if (isJester(c)) return 30;
    var s = cSuit(c), u = cVal(c) * 0.3;
    if (s === 'D') u += 2.5; if (s === 'H') u += st.tavern.length < 8 ? 2 : 1; if (s === 'S') u += 1.5;
    if (isAce(c)) u += 1.5;
    if (s === Engine.eSuit(st) && !st.cancelled) u -= 2; // 지금 적에게 면역이라 쓸모 적음
    return u;
  }
  for (var m = 1; m < (1 << n); m++) {
    var s = 0, u = 0;
    for (var i = 0; i < n; i++) if (m & (1 << i)) { s += cVal(h[i]); u += util(h[i]); }
    if (s < need) continue;
    var waste = s - need;
    if (waste < bs - 0.01 || (Math.abs(waste - bs) < 0.01 && u < bu)) { bs = waste; bu = u; best = m; }
  }
  if (best == null) return null;
  return h.filter(function (_, i) { return best & (1 << i); });
};

// 이 좌석이 지금 낼 수 있는 가장 좋은 수의 점수 (광대 신호용 — 손패 공개 없이 "좋다/부담된다"만 표현)
AI.readiness = function (st, seat) {
  var best = -999;
  AI.options(st, seat).forEach(function (c) {
    if (c.length === 1 && isJester(c[0])) return;
    var r = AI.scorePlay(st, seat, c); if (r && r.s > best) best = r.s;
  });
  return best;
};

// 광대를 낸 AI가 다음 차례를 고름: 유저 신호 우선
AI.chooseNext = function (st, seat, signals) {
  var userSeats = st.players.map(function (p, i) { return p.ai ? -1 : i; }).filter(function (i) { return i >= 0; });
  for (var k = 0; k < userSeats.length; k++) if (signals[st.players[userSeats[k]].id] === 'good') return userSeats[k];
  var best = -1, bs = -1e9;
  st.players.forEach(function (p, i) {
    var sc;
    if (p.ai) sc = AI.readiness(st, i);
    else sc = signals[p.id] === 'bad' ? -500 : 40 + p.hand.length * 4; // 신호 없으면 손패가 많은 유저에게 기회
    if (sc > bs) { bs = sc; best = i; }
  });
  return best < 0 ? seat : best;
};

AI.NAMES = ['로웬', '미라', '카엘'];
