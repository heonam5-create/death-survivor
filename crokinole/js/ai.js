// ===== 크로키놀 AI — 실제 물리 시뮬레이션으로 후보 샷을 비교 =====
'use strict';
var AI_LEVELS = {
  easy:   { name: '쉬움',   samples: 40,  angNoise: 2.6, powNoise: 0.075 },
  normal: { name: '보통',   samples: 110, angNoise: 1.1, powNoise: 0.035 },
  hard:   { name: '어려움', samples: 240, angNoise: 0.35, powNoise: 0.012 }
};
function aiRand(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// 목표 지점에 멈추는 데 필요한 속도 (감속식 역산, 근사)
function speedFor(dist) {
  // v' = -(A + B v) 를 적분: dist = v/B - A/B² ln(1 + B v / A)
  var lo = 0, hi = CK.VMAX;
  for (var it = 0; it < 30; it++) {
    var v = (lo + hi) / 2, s = v / CK.FRIC_B - CK.FRIC_A / (CK.FRIC_B * CK.FRIC_B) * Math.log(1 + CK.FRIC_B * v / CK.FRIC_A);
    if (s < dist) lo = v; else hi = v;
  }
  return (lo + hi) / 2;
}

function aiEvaluate(mode, seat, res) {
  var n = mode.players, s = boardScores(res.board, n);
  var mine = s[seat] + res.twenty[seat] * 20;
  var opp = 0, oppMax = 0;
  for (var k = 0; k < n; k++) if (isOpp(mode, seat, k)) { var v = s[k] + res.twenty[k] * 20; opp += v; if (v > oppMax) oppMax = v; }
  var val = n === 2 ? mine - opp : mine - 0.45 * opp - 0.3 * oppMax;
  // 기둥 뒤에 숨은 원반 보너스(방어)
  for (var i = 0; i < res.board.length; i++) {
    var b = res.board[i]; if (b.o !== seat) continue;
    var r = Math.sqrt(b.x * b.x + b.y * b.y);
    if (r > CK.R15 && r < CK.R15 + 4.5) {
      var t = Math.atan2(b.y, b.x);
      for (var j = 0; j < CK.N_PEG; j++) {
        var pt = Math.atan2(CK.PEGS[j].y, CK.PEGS[j].x), da = Math.abs(((t - pt + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        if (da < 0.12) val += 2.5;
      }
    }
  }
  if (res.foul) val -= 6;
  return val;
}

function aiChooseShot(mode, board, seat, level, seed) {
  var L = AI_LEVELS[level] || AI_LEVELS.normal, rnd = aiRand(seed || (Date.now() & 0xffffff));
  var arc = seatArc(mode, seat), cands = [], ISO = function (a, b) { return isOpp(mode, a, b); };
  var opps = board.filter(function (b) { return isOpp(mode, seat, b.o); });
  function addTarget(px, py, tx, ty, extra, kind) {
    var dx = tx - px, dy = ty - py, L0 = Math.sqrt(dx * dx + dy * dy); if (L0 < 0.1) return;
    var v = Math.min(CK.VMAX, speedFor(L0 + extra));
    cands.push({ x: px, y: py, vx: dx / L0 * v, vy: dy / L0 * v, kind: kind });
  }
  var nPos = 9;
  for (var p = 0; p < nPos; p++) {
    var deg = arc.lo + (arc.hi - arc.lo) * (p + 0.5) / nPos, P = arcPos(deg);
    if (placeBlocked(board, P.x, P.y)) continue;
    // 20점 노리기
    addTarget(P.x, P.y, 0, 0, 0, 'hole');
    addTarget(P.x, P.y, 0, 0, -1.5, 'hole');
    // 15점 원 안 쉬운 위치
    addTarget(P.x, P.y, P.x * 0.18, P.y * 0.18, 0, 'in15');
    // 상대 원반 쳐내기 (정면/살짝 비껴)
    for (var i = 0; i < opps.length; i++) {
      var o = opps[i];
      for (var off = -1; off <= 1; off++) {
        var dx = o.x - P.x, dy = o.y - P.y, d0 = Math.sqrt(dx * dx + dy * dy), nx = -dy / d0, ny = dx / d0;
        var tx = o.x + nx * off * CK.DISC * 0.9, ty = o.y + ny * off * CK.DISC * 0.9;
        addTarget(P.x, P.y, tx, ty, 14 + rnd() * 30, 'take');
        if (off === 0) addTarget(P.x, P.y, tx, ty, 3, 'tap');
      }
    }
  }
  // 무작위 후보
  while (cands.length < L.samples) {
    var dg = arc.lo + (arc.hi - arc.lo) * rnd(), Q = arcPos(dg);
    if (placeBlocked(board, Q.x, Q.y)) continue;
    var ang = Math.atan2(-Q.y, -Q.x) + (rnd() - 0.5) * 0.9, v2 = CK.VMAX * (0.3 + rnd() * 0.7);
    cands.push({ x: Q.x, y: Q.y, vx: Math.cos(ang) * v2, vy: Math.sin(ang) * v2, kind: 'rnd' });
  }
  // 상한
  if (cands.length > L.samples) {
    for (var s = cands.length - 1; s > 0; s--) { var r = (rnd() * (s + 1)) | 0, tmp = cands[s]; cands[s] = cands[r]; cands[r] = tmp; }
    cands.length = L.samples;
  }
  var best = null, bestV = -1e9;
  for (var c = 0; c < cands.length; c++) {
    var sh = cands[c];
    var sim = new Sim(board, { x: sh.x, y: sh.y, vx: sh.vx, vy: sh.vy, o: seat }, ISO).runAll();
    var res = resolveShot(mode, board, seat, sim), val = aiEvaluate(mode, seat, res);
    // 튼튼함: 살짝 흔들어 한 번 더 확인 (보통·어려움)
    if (level !== 'easy' && val > bestV - 5) {
      var a2 = 0.012, cs = Math.cos(a2), sn = Math.sin(a2);
      var sim2 = new Sim(board, { x: sh.x, y: sh.y, vx: (sh.vx * cs - sh.vy * sn) * 0.985, vy: (sh.vx * sn + sh.vy * cs) * 0.985, o: seat }, ISO).runAll();
      val = (val + aiEvaluate(mode, seat, resolveShot(mode, board, seat, sim2))) / 2;
    }
    if (val > bestV) { bestV = val; best = sh; }
  }
  if (!best) { var P0 = arcPos(arc.c); best = { x: P0.x, y: P0.y, vx: -P0.x / CK.R5 * 60, vy: -P0.y / CK.R5 * 60 }; }
  // 사람처럼 약간의 실수
  var an = (rnd() - 0.5) * 2 * L.angNoise * Math.PI / 180, pn = 1 + (rnd() - 0.5) * 2 * L.powNoise;
  var cs2 = Math.cos(an), sn2 = Math.sin(an);
  return { x: best.x, y: best.y, vx: (best.vx * cs2 - best.vy * sn2) * pn, vy: (best.vx * sn2 + best.vy * cs2) * pn };
}
