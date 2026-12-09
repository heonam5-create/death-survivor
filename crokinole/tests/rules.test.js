// 실행: node crokinole/tests/rules.test.js  — 3인 개인전/2인전 규칙 실제 검증
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { console, Date, Math, JSON }; vm.createContext(ctx);
['phys.js', 'modes.js', 'ai.js', 'game.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'), ctx));
vm.runInContext(`
var pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('  ✗ ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' (기대 ' + JSON.stringify(b) + ', 실제 ' + JSON.stringify(a) + ')'); }
var M3 = MODES.ffa3, M2 = MODES.duel;
function shoot(mode, board, seat, from, to, speed) {
  var dx = to.x - from.x, dy = to.y - from.y, L = Math.hypot(dx, dy);
  var sh = { x: from.x, y: from.y, vx: dx / L * speed, vy: dy / L * speed, o: seat };
  var sim = new Sim(board, sh, function (a, b) { return isOpp(mode, a, b); }).runAll();
  return { sim: sim, res: resolveShot(mode, board, seat, sim) };
}
console.log('[1] 점수 구역');
eq(discScore(0, 5), 15, '안쪽 원 15'); eq(discScore(0, CK.R15 - CK.DISC + 0.01), 10, '15선에 걸치면 10');
eq(discScore(0, 15), 10, '중간 원 10'); eq(discScore(0, 25), 5, '바깥 원 5'); eq(discScore(0, CK.R5 + CK.DISC + 0.1), 0, '보드 밖 0');
console.log('[2] 3인 유효 샷 판정');
var S0 = arcPos(270);
// 상대(2번) 원반이 정면에 있을 때 직접 맞힘 → 유효
var b1 = [{ x: 0, y: -16, o: 2 }];
var r = shoot(M3, b1, 0, S0, { x: 0, y: -16 }, 90);
ok(r.sim.hitOpp && r.res.valid, '두 상대 중 2번 원반을 맞히면 유효');
// 1번 상대 원반을 맞혀도 유효
r = shoot(M3, [{ x: 0, y: -16, o: 1 }], 0, S0, { x: 0, y: -16 }, 90);
ok(r.res.valid, '1번 상대 원반을 맞혀도 유효');
// 상대 원반이 있지만 비껴감 → 무효, 발사 원반 제거
r = shoot(M3, [{ x: 12, y: 12, o: 1 }], 0, S0, { x: -6, y: 0 }, 70);
ok(!r.res.valid, '상대 원반을 못 맞히면 무효');
eq(r.res.board.filter(d => d.o === 0).length, 0, '무효 샷의 발사 원반은 제거');
eq(r.res.board.filter(d => d.o === 1).length, 1, '상대 원반은 그대로');
// 내 원반만 맞힘 → 무효, 건드린 내 원반도 제거
r = shoot(M3, [{ x: 0, y: -18, o: 0 }, { x: 14, y: 14, o: 2 }], 0, S0, { x: 0, y: -18 }, 55);
ok(!r.res.valid, '내 원반만 맞히면 무효'); eq(r.res.board.filter(d => d.o === 0).length, 0, '건드린 내 원반도 제거');
// 내 원반을 밀어 상대 원반을 맞힘(간접) → 유효
r = shoot(M3, [{ x: 0, y: -18, o: 0 }, { x: 0, y: -10.5, o: 1 }], 0, S0, { x: 0, y: -18 }, 85);
ok(r.res.valid, '내 원반을 통해 간접적으로 상대 원반을 맞히면 유효');
// 상대 원반이 없으면 자유 발사(3인) — 15점 원 밖에 멈춰도 유효
r = shoot(M3, [], 0, S0, { x: 0, y: 0 }, 40);
ok(r.res.valid && r.res.board.length === 1, '3인: 상대 원반 없으면 자유 발사 (멈춘 곳 ' + (r.res.board[0] ? discScore(r.res.board[0].x, r.res.board[0].y) : '-') + '점)');
// 2인전은 별도 규칙: 같은 샷이 15점 원 밖이면 무효
var r2 = shoot(M2, [], 0, S0, { x: 0, y: 0 }, 40);
ok(!r2.res.valid && r2.res.board.length === 0, '2인: 상대 원반 없을 때 15점 원 밖이면 무효(모드별 규칙 분리)');
console.log('[3] 20점 홀');
r = shoot(M3, [], 1, arcPos(180), { x: 0, y: 0 }, speedFor(CK.R5));
eq(r.res.twenty, [0, 1, 0], '홀에 들어가면 그 주인(1번)에게 20점');
r = shoot(M3, [{ x: 20, y: 20, o: 2 }], 0, S0, { x: 0, y: 0 }, speedFor(CK.R5));
eq(r.res.twenty, [0, 0, 0], '상대 원반을 안 맞히고 홀에 넣으면 무효(20점 없음)');
console.log('[4] 승점(공동 순위)');
eq(rankPoints([40, 25, 10], [2, 1, 0]), [2, 1, 0], '1·2·3위'); eq(rankPoints([30, 30, 10], [2, 1, 0]), [2, 2, 0], '공동 1위');
eq(rankPoints([40, 20, 20], [2, 1, 0]), [2, 1, 1], '공동 2위'); eq(rankPoints([10, 10, 10], [2, 1, 0]), [2, 2, 2], '세 명 동점');
console.log('[5] 라운드 점수 개별 계산');
var st = newMatch('ffa3', [{}, {}, {}]);
st.board = [{ x: 0, y: 3, o: 0 }, { x: 0, y: 15, o: 1 }, { x: 25, y: 0, o: 2 }, { x: 0, y: -25, o: 2 }]; st.twenty = [0, 1, 0];
eq(roundScores(st), [15, 30, 10], '플레이어별 점수 (1번은 10+20)');
console.log('[6] 3인 AI 전체 경기 (4라운드 × 24발)');
var g = newMatch('ffa3', [{}, {}, {}]), order = [], rounds = 0, shotsPerRound = [], cnt = 0, seed = 1;
while (g.phase !== 'over') {
  if (g.phase === 'roundEnd') { shotsPerRound.push(cnt); cnt = 0; g = continueRound(g); continue; }
  if (g.round === 1) order.push(g.turn);
  var sh = aiChooseShot(MODES.ffa3, g.board, g.turn, 'easy', seed++); sh.o = g.turn;
  var sim = new Sim(g.board, sh, function (a, b) { return isOpp(MODES.ffa3, a, b); }).runAll();
  g = applyShot(g, sh, sim).st; cnt++;
  ok(g.board.every(function (d) { return d.o >= 0 && d.o < 3; }), 'owner 추적');
}
shotsPerRound.push(cnt);
eq(shotsPerRound, [24, 24, 24, 24], '라운드마다 24발');
eq(order.slice(0, 6), [0, 1, 2, 0, 1, 2], '시계 방향 순서(아래→왼쪽→위)');
eq(g.history.length, 4, '4라운드 후 종료');
var mpSum = g.history.reduce(function (s, h) { return s.map(function (v, i) { return v + h.rp[i]; }); }, [0, 0, 0]);
eq(mpSum, g.mp, '승점 누적 일치');
console.log('    결과 — 라운드 점수:', JSON.stringify(g.history.map(function (h) { return h.scores; })), '승점:', JSON.stringify(g.mp), '순위:', JSON.stringify(g.standings));
console.log('[7] 2인전 상쇄 점수');
var d = newMatch('duel', [{}, {}]); var o = settleRound(MODES.duel, d, [45, 20]);
eq(d.total, [25, 0], '45:20 → 25점만 가져감'); eq(MODES.duel.discs, 12, '2인 원반 12개'); eq(MODES.ffa3.discs * 3, 24, '3인 총 24개');
console.log('\\n통과 ' + pass + ' / 실패 ' + fail);
if (fail) throw new Error('테스트 실패');
`, ctx);
