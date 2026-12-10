// 게임 규칙/상태 — 로컬·AI·온라인 모두 동일한 순수 함수로 상태를 진행한다 (직렬화 가능한 JSON).

export const DICE_PER_PLAYER = 4;

export function newMatch({ players, board, rounds = 3, dicePerPlayer = DICE_PER_PLAYER, gameId = 1 }) {
  return {
    v: 1, gameId, board, rounds, dpp: dicePerPlayer,
    players: players.map((p, i) => ({ name: p.name, color: p.color ?? i, kind: p.kind || 'human', uid: p.uid || null, level: p.level || null })),
    round: 1, turn: 0, seq: 0,
    scores: players.map(() => 0),
    dice: {},          // id -> { o: owner, x,y,z,qx,qy,qz,qw, out, value, mult, points }
    rounds_log: [],    // [{ round, perPlayer:[pts], dice:[{o,value,mult,points,out}] }]
    lastRound: null,
    phase: 'aim',      // aim | ended
    current: null,
  };
}

export function seatOf(state) {
  const n = state.players.length;
  const start = (state.round - 1) % n;
  return (start + state.turn) % n;
}
export function withCurrent(state) { state.current = state.players[seatOf(state)].uid || String(seatOf(state)); return state; }

export function thrownBy(state, seat) {
  // 이번 라운드에서 seat 가 던진 개수
  const n = state.players.length, start = (state.round - 1) % n;
  let c = 0;
  for (let t = 0; t < state.turn; t++) if ((start + t) % n === seat) c++;
  return c;
}
export function diceLeft(state, seat) { return state.dpp - thrownBy(state, seat); }
export function nextDieId(state) { return `g${state.gameId}r${state.round}t${state.turn}`; }

// 라운드 진행 중 임시 점수 (현재 살아있는 주사위 기준)
export function liveRoundPoints(state) {
  const pts = state.players.map(() => 0);
  for (const d of Object.values(state.dice)) if (!d.out) pts[d.o] += d.points || 0;
  return pts;
}

// 샷 결과 반영. evalRes: physics.evaluate() 결과, finals: id -> 위치/회전
export function applyShot(prev, evalRes, finals, { skipped = false } = {}) {
  const s = JSON.parse(JSON.stringify(prev));
  for (const [id, r] of Object.entries(evalRes || {})) {
    const f = finals[id];
    s.dice[id] = { o: r.owner, x: r4(f.x), y: r4(f.y), z: r4(f.z), qx: r4(f.qx), qy: r4(f.qy), qz: r4(f.qz), qw: r4(f.qw), out: r.out, value: r.value, mult: r.mult, points: r.points };
  }
  s.seq += 1;
  s.turn += 1;
  s.lastShot = { seat: seatOf(prev), skipped };
  const total = s.players.length * s.dpp;
  if (s.turn >= total) {
    // 라운드 종료 → 점수 정산
    const per = s.players.map(() => 0), dice = [];
    for (const [id, d] of Object.entries(s.dice)) {
      if (!d.out) per[d.o] += d.points;
      dice.push({ id, o: d.o, value: d.value, mult: d.mult, points: d.out ? 0 : d.points, out: d.out });
    }
    per.forEach((p, i) => s.scores[i] += p);
    const log = { round: s.round, perPlayer: per, dice };
    s.rounds_log.push(log);
    s.lastRound = log;
    s.dice = {};
    if (s.round >= s.rounds) s.phase = 'ended';
    else { s.round += 1; s.turn = 0; }
  }
  return withCurrent(s);
}

export function standings(state) {
  return state.players.map((p, i) => ({ i, name: p.name, color: p.color, score: state.scores[i] })).sort((a, b) => b.score - a.score);
}

export function bestDie(state) {
  let best = null;
  for (const r of state.rounds_log) for (const d of r.dice) if (!d.out && (!best || d.points > best.points)) best = { ...d, round: r.round };
  return best;
}

const r4 = (n) => Math.round(n * 10000) / 10000;
