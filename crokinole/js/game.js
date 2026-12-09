// ===== 경기 진행(상태 전이) — 화면과 분리된 순수 로직, 온라인 동기화 대상 =====
'use strict';
function newMatch(modeId, seats) {
  var mode = MODES[modeId], n = mode.players;
  var st = {
    v: 1, mode: modeId, phase: 'play', seats: seats, round: 0, starter: 0, turn: 0, shotNo: 0,
    left: zeros(n), twenty: zeros(n), board: [], ditch: [], total: zeros(n), mp: zeros(n),
    history: [], last: null, startedAt: Date.now(), matchId: Math.random().toString(36).slice(2, 10)
  };
  return startRound(st);
}
function startRound(st) {
  var mode = MODES[st.mode], n = mode.players;
  st.round += 1;
  st.starter = (st.round - 1) % n;          // 라운드마다 첫 발사자를 시계 방향으로 넘김
  st.turn = st.starter;
  st.left = zeros(n).map(function () { return mode.discs; });
  st.twenty = zeros(n); st.board = []; st.ditch = []; st.last = null;
  st.phase = 'play';
  return st;
}
function nextTurn(st) {
  var n = MODES[st.mode].players;
  for (var k = 1; k <= n; k++) { var t = (st.turn + k) % n; if (st.left[t] > 0) { st.turn = t; return true; } }
  return false;
}
function roundScores(st) {
  var n = MODES[st.mode].players, s = boardScores(st.board, n);
  for (var i = 0; i < n; i++) s[i] += st.twenty[i] * 20;
  return s;
}
// 발사 결과 반영. sim은 끝까지 진행된 Sim. 새 상태(복사본) 반환
function applyShot(st0, shot, sim) {
  var st = JSON.parse(JSON.stringify(st0)), mode = MODES[st.mode], seat = st.turn;
  var res = resolveShot(mode, st0.board, seat, sim);
  st.left[seat] -= 1;
  for (var i = 0; i < res.twenty.length; i++) st.twenty[i] += res.twenty[i];
  st.board = res.board;
  res.ditch.forEach(function (k) { var a = sim.d[k]; st.ditch.push({ a: +Math.atan2(a.y, a.x).toFixed(3), o: a.o }); });
  st.shotNo += 1;
  st.last = { seat: seat, valid: res.valid, foul: res.foul, hole: res.hole.length ? sim.d[res.hole[0]].o : -1, holeN: res.hole.length, shot: shot };
  if (!nextTurn(st)) {
    var rs = roundScores(st), out = settleRound(mode, st, rs);
    st.history.push(out.rec);
    st.phase = out.over ? 'over' : 'roundEnd';
    if (out.over) st.standings = finalStandings(mode, st);
  }
  return { st: st, res: res };
}
function continueRound(st0) { var st = JSON.parse(JSON.stringify(st0)); return startRound(st); }
