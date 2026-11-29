/* 오목 한판 — 렌주룰(대회 공식 규칙) 판정
 * 판: 15x15, 0=빈칸 1=흑 2=백
 * 흑: 정확히 5개만 승리, 장목(6개 이상)·4-4·3-3 금수 / 백: 5개 이상이면 승리, 금수 없음
 * 흑이 정확히 5를 만들면 다른 금수 모양이 함께 생겨도 승리 */
(function (root) {
  'use strict';
  var N = 15;
  var DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];

  function inside(x, y) { return x >= 0 && y >= 0 && x < N && y < N; }
  function at(b, x, y) { return inside(x, y) ? b[y * N + x] : -1; }

  // (x,y)를 지나는 d방향 연속 돌 개수 [시작k, 끝k] (x,y에 c가 놓여 있다고 가정)
  function run(b, x, y, d, c) {
    var dx = DIRS[d][0], dy = DIRS[d][1], a = 0, e = 0;
    while (at(b, x - (a + 1) * dx, y - (a + 1) * dy) === c) a++;
    while (at(b, x + (e + 1) * dx, y + (e + 1) * dy) === c) e++;
    return [-a, e];
  }
  function runLen(b, x, y, d, c) { var r = run(b, x, y, d, c); return r[1] - r[0] + 1; }

  function isFiveDir(b, x, y, d, c) {
    var L = runLen(b, x, y, d, c);
    return c === 1 ? L === 5 : L >= 5;
  }
  function isFive(b, x, y, c) {
    for (var d = 0; d < 4; d++) if (isFiveDir(b, x, y, d, c)) return true;
    return false;
  }
  function isOverline(b, x, y) {
    for (var d = 0; d < 4; d++) if (runLen(b, x, y, d, 1) >= 6) return true;
    return false;
  }

  // (x,y)에 c가 놓인 상태에서, d방향으로 (x,y)를 포함하는 5를 완성하는 빈칸들(k값)
  function winPoints(b, x, y, d, c, mustK) {
    var dx = DIRS[d][0], dy = DIRS[d][1], out = [];
    for (var k = -4; k <= 4; k++) {
      if (!k) continue;
      var qx = x + k * dx, qy = y + k * dy;
      if (at(b, qx, qy) !== 0) continue;
      var i = qy * N + qx;
      b[i] = c;
      var r = run(b, qx, qy, d, c), L = r[1] - r[0] + 1;
      var ok = (c === 1 ? L === 5 : L >= 5);
      // 그 5가 (x,y)를 포함해야 함 (q 기준 상대위치 -k)
      if (ok && -k >= r[0] && -k <= r[1]) {
        if (mustK == null || (mustK - k >= r[0] && mustK - k <= r[1])) out.push(k);
      }
      b[i] = 0;
    }
    return out;
  }

  // d방향 4의 개수 (열린4는 1개로 셈)
  function foursDir(b, x, y, d, c) {
    var w = winPoints(b, x, y, d, c);
    if (w.length === 2 && Math.abs(w[0] - w[1]) === 5) return 1;
    return w.length;
  }

  // d방향이 '진짜 3'인지: 한 수 더 두면 금수가 아닌 열린4가 되는지
  function isThreeDir(b, x, y, d, depth) {
    var dx = DIRS[d][0], dy = DIRS[d][1];
    for (var k = -4; k <= 4; k++) {
      if (!k) continue;
      var qx = x + k * dx, qy = y + k * dy;
      if (at(b, qx, qy) !== 0) continue;
      var i = qy * N + qx;
      b[i] = 1;
      var w = winPoints(b, qx, qy, d, 1, -k);
      var straight = w.length === 2 && Math.abs(w[0] - w[1]) === 5;
      if (straight) {
        // 열린4의 양 끝이 모두 막힌 효과(장목 등)는 winPoints에서 이미 걸러짐
        b[i] = 0;
        if (!forbiddenAt(b, qx, qy, depth + 1)) return true;
        continue;
      }
      b[i] = 0;
    }
    return false;
  }

  // 흑이 (x,y)에 두는 것이 금수인지. 반환: '' | '장목' | '4-4' | '3-3'
  function forbiddenAt(b, x, y, depth) {
    depth = depth || 0;
    var i = y * N + x;
    if (b[i] !== 0) return '';
    b[i] = 1;
    var res = '';
    try {
      if (isFive(b, x, y, 1)) return '';
      if (isOverline(b, x, y)) { res = '장목'; return res; }
      var f = 0;
      for (var d = 0; d < 4; d++) f += foursDir(b, x, y, d, 1);
      if (f >= 2) { res = '4-4'; return res; }
      if (depth > 3) return '';
      var t = 0;
      for (d = 0; d < 4; d++) if (isThreeDir(b, x, y, d, depth)) { if (++t >= 2) { res = '3-3'; return res; } }
      return '';
    } finally { b[i] = 0; }
  }

  // 수를 둔 뒤 승리 확인: 승리선 좌표 배열 또는 null
  function winLine(b, x, y) {
    var c = b[y * N + x];
    if (!c) return null;
    for (var d = 0; d < 4; d++) {
      var r = run(b, x, y, d, c), L = r[1] - r[0] + 1;
      if (c === 1 ? L === 5 : L >= 5) {
        var pts = [];
        for (var k = r[0]; k <= r[1]; k++) pts.push([x + k * DIRS[d][0], y + k * DIRS[d][1]]);
        return pts;
      }
    }
    return null;
  }

  // c가 지금 두면 바로 이기는 자리들
  function winningMoves(b, c) {
    var out = [];
    for (var i = 0; i < N * N; i++) {
      if (b[i]) continue;
      var x = i % N, y = (i / N) | 0;
      b[i] = c;
      if (isFive(b, x, y, c)) out.push(i);
      b[i] = 0;
    }
    return out;
  }

  // 흑 차례에 둘 수 없는 자리 목록 {idx: 이유}
  function forbiddenMap(b) {
    var m = {};
    for (var i = 0; i < N * N; i++) {
      if (b[i]) continue;
      var x = i % N, y = (i / N) | 0;
      // 주변에 흑돌이 없으면 금수일 수 없음 (빠른 거르기)
      var near = false;
      for (var dy = -4; dy <= 4 && !near; dy++) for (var dx = -4; dx <= 4; dx++) if (at(b, x + dx, y + dy) === 1) { near = true; break; }
      if (!near) continue;
      var r = forbiddenAt(b, x, y, 0);
      if (r) m[i] = r;
    }
    return m;
  }

  root.Renju = { N: N, forbiddenAt: forbiddenAt, forbiddenMap: forbiddenMap, winLine: winLine, winningMoves: winningMoves, isFive: isFive };
})(typeof self !== 'undefined' ? self : this);
