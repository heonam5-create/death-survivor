// AI 모듈 — 실제 물리 시뮬레이션으로 후보 샷을 미리 굴려보고 평가한다.
// 보드 위치, 충돌 가능성, 낙하 위험을 모두 시뮬레이션 결과로 판단 (숫자만 정하는 방식이 아님).
import { Physics, mulberry32, flatQuat } from './physics.js';
import { edgeDistance } from './board.js';

const LEVELS = {
  easy:   { cands: 4,  noiseA: 0.14, noiseP: 0.13, oppW: 0.0, safety: 0, targeted: false, robust: 0, think: [500, 900] },
  normal: { cands: 14, noiseA: 0.055, noiseP: 0.06, oppW: 0.6, safety: 0.2, targeted: false, robust: 0, think: [700, 1200] },
  hard:   { cands: 24, noiseA: 0.022, noiseP: 0.025, oppW: 1.0, safety: 0.45, targeted: true, robust: 2, think: [800, 1400] },
};

let simCache = {};
function getSim(board) { if (!simCache[board.id]) simCache[board.id] = new Physics(board, { detect: false }); return simCache[board.id]; }

const yieldFrame = () => new Promise(r => setTimeout(r, 0));

// diceStates: [{id, owner, x,y,z,qx,qy,qz,qw, out}]
export async function planShot({ board, diceStates, seat, nPlayers, level = 'normal', seed = Date.now() }) {
  const L = LEVELS[level] || LEVELS.normal;
  const rand = mulberry32(seed);
  const sim = getSim(board);
  const t0 = performance.now();

  const evaluate = (input) => {
    sim.clearDice();
    for (const d of diceStates) { if (d.out) continue; sim.addDie(d.id, d.owner); sim.setDieState(d.id, d); }
    sim.addDie('_ai', seat);
    sim.launch('_ai', input);
    let s = 0;
    while (s < 900) { sim.step(); s++; if (s > 40 && (sim.quietCheck() || (s % 6 === 0 && sim.isSettled()))) break; }
    const res = sim.evaluate();
    let own = 0, opp = 0, risk = 0;
    for (const [id, r] of Object.entries(res)) {
      let pts = r.points;
      if (id === '_ai') pts = r.out ? 0 : r.mult * 3.5;  // 자기 새 주사위 눈은 기대값으로
      if (r.owner === seat) {
        own += pts;
        if (!r.out && L.safety > 0) {
          const b = sim.dice.get(id).position;
          const ed = edgeDistance(board, b.x, b.z);
          if (ed < 1.0) risk += pts * (1 - ed) * L.safety;
        }
      } else opp += pts;
    }
    return { own, opp, risk, res };
  };

  // 기준선: 현재 상태 점수
  let baseOwn = 0, baseOpp = 0;
  for (const d of diceStates) { if (d.out) continue; const pts = (d.points || 0); if (d.owner === seat) baseOwn += pts; else baseOpp += pts; }

  const cands = [];
  const mk = (sx, ang, p) => ({ sx: Math.max(0, Math.min(1, sx)), dx: Math.sin(ang), dz: Math.cos(ang), p: Math.max(0.05, Math.min(1, p)), spin: [rand() - 0.5, rand() - 0.5, rand() - 0.5], q0: flatQuat(rand), _a: ang });
  if (level === 'easy') {
    for (let i = 0; i < L.cands; i++) cands.push(mk(rand(), (rand() - 0.5) * 0.6, 0.35 + rand() * 0.45));
  } else {
    const pw = level === 'hard' ? [0.42, 0.5, 0.58, 0.66, 0.74] : [0.45, 0.55, 0.65, 0.75];
    const an = level === 'hard' ? [-0.22, -0.08, 0.08, 0.22] : [-0.18, 0, 0.18];
    for (const p of pw) for (const a of an) cands.push(mk(0.5 + (rand() - 0.5) * 0.6, a + (rand() - 0.5) * 0.05, p + (rand() - 0.5) * 0.03));
    while (cands.length > L.cands) cands.splice(Math.floor(rand() * cands.length), 1);
  }
  // 어려움: 상대 고득점 주사위를 겨냥한 샷 추가
  if (L.targeted) {
    const st = board.start;
    const targets = diceStates.filter(d => !d.out && d.owner !== seat && (d.points || 0) >= 6).sort((a, b) => (b.points || 0) - (a.points || 0)).slice(0, 3);
    for (const t of targets) {
      for (const sx of [0.3, 0.5, 0.7]) {
        const x = st.x1 + (st.x0 - st.x1) * sx;
        const ang = Math.atan2(t.x - x, t.z - st.z);
        if (Math.abs(ang) > 0.7) continue;
        const dist = Math.hypot(t.x - x, t.z - st.z);
        const pEst = Math.min(0.95, 0.2 + dist / 30);
        for (const dp of [0.0, 0.07, 0.14]) cands.push(mk(sx, ang, pEst + dp));
      }
    }
  }

  let best = null;
  const scored = [];
  for (let i = 0; i < cands.length; i++) {
    const c = cands[i];
    const r = evaluate(c);
    const value = (r.own - baseOwn) + L.oppW * (baseOpp - r.opp) - r.risk;
    scored.push({ c, value, r });
    await yieldFrame(); // 매 시뮬레이션마다 화면에 양보 → 끊김 방지
  }
  scored.sort((a, b) => b.value - a.value);
  // 어려움: 상위 후보를 작은 오차로 재시뮬레이션해 안정적인 샷 선택
  if (L.robust > 0) {
    for (const s of scored.slice(0, 3)) {
      let acc = s.value;
      for (let k = 0; k < L.robust; k++) {
        const c2 = { ...s.c, dx: Math.sin(s.c._a + (rand() - 0.5) * L.noiseA * 2), p: s.c.p + (rand() - 0.5) * L.noiseP * 2 };
        c2.dz = Math.cos(Math.asin(Math.max(-1, Math.min(1, c2.dx))));
        const r = evaluate(c2);
        acc += (r.own - baseOwn) + L.oppW * (baseOpp - r.opp) - r.risk;
      }
      s.robustValue = acc / (L.robust + 1);
      await yieldFrame();
    }
    scored.slice(0, 3).sort((a, b) => b.robustValue - a.robustValue);
    const top = scored.slice(0, 3).reduce((a, b) => (b.robustValue > a.robustValue ? b : a));
    best = top;
  } else if (level === 'easy') {
    best = rand() < 0.5 ? scored[0] : scored[Math.floor(rand() * scored.length)];
  } else best = scored[0];

  // 실행 오차 (사람처럼)
  const c = best.c;
  const ang = c._a + (rand() - 0.5) * 2 * L.noiseA;
  const out = { sx: c.sx, dx: Math.sin(ang), dz: Math.cos(ang), p: Math.max(0.05, Math.min(1, c.p + (rand() - 0.5) * 2 * L.noiseP)), spin: c.spin, q0: c.q0 };
  const elapsed = performance.now() - t0;
  const think = L.think[0] + rand() * (L.think[1] - L.think[0]);
  return { input: out, waitMs: Math.max(0, think - elapsed), debug: { cands: cands.length, best: best.value, ms: Math.round(elapsed) } };
}
