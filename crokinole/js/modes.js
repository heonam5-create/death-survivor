// ===== 게임 모드 정의 — 모드마다 규칙을 따로 관리 (새 모드는 여기에 추가) =====
'use strict';
// 원반 색상(플레이어가 고름). 검정·빨강 값은 첨부 checkers.glb의 재질 값, 자연색은 밝은 오크 텍스처.
var DISC_COLORS = [
  { id: 'black',   name: '검정',   css: '#1b1e24', base: [0.0497, 0.0578, 0.0723], wood: false },
  { id: 'natural', name: '자연색', css: '#d8b48a', base: [1, 0.93, 0.86], wood: true },
  { id: 'red',     name: '빨강',   css: '#c8402f', base: [0.768, 0.147, 0.112], wood: true },
  { id: 'blue',    name: '파랑',   css: '#2f5fb3', base: [0.06, 0.16, 0.48], wood: true },
  { id: 'green',   name: '초록',   css: '#2e8a4a', base: [0.05, 0.3, 0.1], wood: true }
];
function colorById(id) { for (var i = 0; i < DISC_COLORS.length; i++) if (DISC_COLORS[i].id === id) return DISC_COLORS[i]; return DISC_COLORS[0]; }

var MODES = {
  duel: {
    id: 'duel', name: '2인전', ready: true, players: 2, discs: 12,
    seatAng: [270, 90],                 // 아래 → 위 (마주 보기)
    teams: null,
    freeShotRule: 'in15',               // 상대 원반이 없을 때: 15점 원 안에 들어가야 유효 (표준 2인 규칙)
    scoring: 'cancel', target: 100, maxRounds: 30,
    short: '12개씩 · 상쇄 점수 · 100점 선취',
    rules: [
      '각자 원반 12개, 번갈아 발사합니다.',
      '상대 원반이 보드에 있으면 반드시 맞혀야 합니다. 못 맞히면 발사한 원반과 건드린 내 원반이 빠집니다.',
      '상대 원반이 없으면 15점 원 안(선에 닿기 포함)에 들어가야 유효합니다.',
      '라운드가 끝나면 두 사람 점수 차이만큼만 높은 쪽이 가져갑니다(상쇄).',
      '먼저 100점에 도달하면 승리합니다.'
    ]
  },
  ffa3: {
    id: 'ffa3', name: '3인 개인전', ready: true, players: 3, discs: 8,
    seatAng: [270, 180, 90],            // 아래 → 왼쪽 → 위 : 위에서 내려다볼 때 시계 방향
    teams: null,
    freeShotRule: 'free',               // 상대 원반이 없으면 자유 발사
    scoring: 'rankPoints', rankTable: [2, 1, 0], rounds: 4,
    short: '8개씩 · 승점 2/1/0 · 4라운드',
    rules: [
      '3명이 각자 다른 색 원반 8개씩(총 24개)을 가집니다.',
      '자기 발사 구역(아래·왼쪽·위)에서 시계 방향 순서로 발사합니다.',
      '보드에 상대 원반이 있으면 두 상대 중 누구의 원반이든 맞히면 유효합니다(간접 충돌 포함).',
      '못 맞히면 무효 — 발사한 원반과 건드린 내 원반이 빠집니다.',
      '상대 원반이 하나도 없으면 자유 발사입니다.',
      '점수: 중앙 홀 20 · 안쪽 원 15 · 중간 원 10 · 바깥 원 5 · 보드 밖 0 (선에 걸치면 낮은 점수).',
      '라운드마다 점수 순위로 승점 1위 2점 · 2위 1점 · 3위 0점 (동점은 같은 순위 승점).',
      '4라운드 뒤 승점 합계가 가장 높은 사람이 우승 (승점이 같으면 총점으로 가림).'
    ]
  },
  team3: {
    id: 'team3', name: '3인 팀전', ready: false, players: 3, discs: 8,
    seatAng: [270, 180, 90], teams: [0, 1, 1],
    freeShotRule: 'free', scoring: 'team', rounds: 4,
    short: '준비 중',
    rules: ['팀 구성과 점수 규칙을 정한 뒤 열릴 예정입니다.']
  }
};
var MODE_ORDER = ['duel', 'ffa3', 'team3'];

function isOpp(mode, a, b) { if (mode.teams) return mode.teams[a] !== mode.teams[b]; return a !== b; }

// 공동 순위: 나보다 점수가 높은 사람 수 + 1 이 내 순위 (예: 30,30,10 → 1,1,3위)
function rankPoints(scores, table) {
  return scores.map(function (s) {
    var rank = 0; for (var j = 0; j < scores.length; j++) if (scores[j] > s) rank++;
    return table[rank] || 0;
  });
}
function ranksOf(scores) {
  return scores.map(function (s) { var r = 1; for (var j = 0; j < scores.length; j++) if (scores[j] > s) r++; return r; });
}

// 라운드 종료 처리: st.total(누적 점수), st.mp(승점) 갱신, 경기 종료 여부 반환
function settleRound(mode, st, roundScores) {
  var rec = { round: st.round, scores: roundScores.slice() };
  if (mode.scoring === 'cancel') {
    var a = roundScores[0], b = roundScores[1];
    var gain = [Math.max(0, a - b), Math.max(0, b - a)];
    st.total[0] += gain[0]; st.total[1] += gain[1]; rec.gain = gain;
    var over = (st.total[0] >= mode.target || st.total[1] >= mode.target) && st.total[0] !== st.total[1];
    if (st.round >= mode.maxRounds) over = true;
    return { rec: rec, over: over };
  }
  if (mode.scoring === 'rankPoints') {
    var rp = rankPoints(roundScores, mode.rankTable);
    for (var i = 0; i < mode.players; i++) { st.mp[i] += rp[i]; st.total[i] += roundScores[i]; }
    rec.rp = rp;
    return { rec: rec, over: st.round >= mode.rounds };
  }
  return { rec: rec, over: true };
}
// 최종 순위: [{seat, rank}] (2인: 누적점수 / 3인: 승점 → 총점)
function finalStandings(mode, st) {
  var key = function (i) { return mode.scoring === 'rankPoints' ? st.mp[i] * 10000 + st.total[i] : st.total[i]; };
  var keys = []; for (var i = 0; i < mode.players; i++) keys.push(key(i));
  var rk = ranksOf(keys);
  return keys.map(function (k, i) { return { seat: i, rank: rk[i] }; }).sort(function (x, y) { return x.rank - y.rank; });
}
