/* =========================================================
   CARROM - AI (쉬움/보통/어려움)
   후보 샷을 기하학적으로 생성 → 물리엔진으로 실제 시뮬레이션 → 평가
   난이도별 후보 수, 쿠션 사용, 방해 전략, 퀸 전략, 조준 오차가 다름
   제너레이터 형태로 프레임마다 조금씩 계산(화면 멈춤 없음)
   ========================================================= */
(function (G) {
  'use strict';
  const P = G.CarromPhysics;
  const AI = {};
  const PROFILE = {
    easy:   { samples: 7,  maxCut: 0.80, top: 10, powers: [1.05],             cushion: false, posW: 0.15, oppW: 0,   angErr: 0.032, powErr: 0.14, pickTop: 4, queenPlan: false, defend: false },
    normal: { samples: 11, maxCut: 1.05, top: 24, powers: [0.95, 1.2],        cushion: true,  posW: 0.45, oppW: 0.2, angErr: 0.017, powErr: 0.08, pickTop: 2, queenPlan: true,  defend: false },
    hard:   { samples: 17, maxCut: 1.22, top: 44, powers: [0.9, 1.08, 1.32],  cushion: true,  posW: 0.9,  oppW: 0.8, angErr: 0.009, powErr: 0.04, pickTop: 1, queenPlan: true, defend: true }
  };
  AI.PROFILE = PROFILE;

  function gauss(rng) { let u = 0, v = 0; while (u === 0) u = rng(); v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  function pathClear(bodies, x1, y1, x2, y2, rad, skip) {
    const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy;
    if (L2 < 1) return true;
    for (const b of bodies) {
      if (skip.indexOf(b.id) >= 0) continue;
      let t = ((b.x - x1) * dx + (b.y - y1) * dy) / L2;
      if (t < 0 || t > 1) continue;
      const px = x1 + dx * t - b.x, py = y1 + dy * t - b.y;
      const R = rad + b.r - 0.5;
      if (px * px + py * py < R * R) return false;
    }
    return true;
  }

  function nearestPocketDist(x, y) {
    let best = 1e9;
    for (const p of P.POCKETS) { const dx = x - p[0], dy = y - p[1]; const d = Math.sqrt(dx * dx + dy * dy); if (d < best) best = d; }
    return best;
  }

  // 남은 원반 배치의 유리함 (포켓에 가까운 원반이 많을수록 높음)
  function positionValue(world, myType, oppType) {
    let mine = 0, theirs = 0;
    for (const b of world.bodies) {
      if (!b.active || b.fall) continue;
      if (b.type === myType) mine += 60 / (1 + nearestPocketDist(b.x, b.y) / 70);
      else if (b.type === oppType) theirs += 60 / (1 + nearestPocketDist(b.x, b.y) / 70);
    }
    return [mine, theirs];
  }

  /* ctx: { pos, team, diff, queen:{state,team,seat}, pendingMine:bool, onBoard:[w,b], rng } */
  AI.plan = function* (world, ctx) {
    const prof = PROFILE[ctx.diff] || PROFILE.normal;
    const rng = ctx.rng || Math.random;
    const myType = ctx.team === 0 ? 'white' : 'black';
    const oppType = ctx.team === 0 ? 'black' : 'white';
    const frame = P.seatFrame(ctx.pos);
    const Rs = P.STRIKER_R;
    const live = world.bodies.filter(b => b.active && !b.fall && b.type !== 'striker');
    const striker = world.bodies[19];
    const ownLeft = ctx.onBoard[ctx.team];
    const queenOnBoard = ctx.queen.state === 'board';
    const pendingMine = ctx.pendingMine;

    let targets = live.filter(b => b.type === myType);
    if (!pendingMine && queenOnBoard) {
      const q = live.find(b => b.type === 'queen');
      if (q && (prof.queenPlan || ownLeft <= 4)) targets.push(q);
    }
    // 커버 전 마지막 원반은 노리지 않음(퀸 먼저)
    if (queenOnBoard && ownLeft === 1 && !pendingMine) targets = targets.filter(b => b.type === 'queen');
    if (!targets.length) targets = live.filter(b => b.type === myType);

    const cands = [];
    const H = P.HALF - Rs;
    for (let i = 0; i < prof.samples; i++) {
      const u = -P.BASE_HALF + (2 * P.BASE_HALF) * (i / (prof.samples - 1));
      const sx = frame.ox + frame.ux * u, sy = frame.oy + frame.uy * u;
      if (P.overlapsAny(world, sx, sy, Rs, 19)) continue;
      for (const t of targets) {
        for (let pk = 0; pk < 4; pk++) {
          const px = P.POCKETS[pk][0], py = P.POCKETS[pk][1];
          let cx = px - t.x, cy = py - t.y; const cd = Math.sqrt(cx * cx + cy * cy); if (cd < 1) continue;
          cx /= cd; cy /= cd;
          const gx = t.x - cx * (Rs + t.r), gy = t.y - cy * (Rs + t.r);
          if (!pathClear(live, t.x, t.y, px, py, t.r, [t.id])) continue;
          // 직접 샷
          let ax = gx - sx, ay = gy - sy; const L = Math.sqrt(ax * ax + ay * ay);
          ax /= L; ay /= L;
          const fwd = ax * frame.fx + ay * frame.fy;
          const cosCut = ax * cx + ay * cy;
          if (fwd > 0.06 && cosCut > Math.cos(prof.maxCut) && pathClear(live, sx, sy, gx, gy, Rs, [t.id])) {
            const vc = P.speedFor(cd + 40);
            const vsHit = vc / (Math.max(0.25, cosCut) * (1 + P.E_DISC) * P.STRIKER_M / (P.STRIKER_M + t.m));
            const v0 = P.speedFor(L + P.travel(vsHit));
            const geo = cosCut * 2 - (L + cd) / 900 + (t.type === 'queen' ? 0.2 : 0);
            cands.push({ u, sx, sy, dx: ax, dy: ay, v: Math.min(P.VMAX, v0), geo, target: t.type });
          }
          // 쿠션(한 번 반사) 샷
          if (prof.cushion) {
            const walls = [[1, 0, H], [-1, 0, H], [0, 1, H], [0, -1, H]];
            for (const wl of walls) {
              let mx = gx, my = gy;
              if (wl[0]) mx = wl[0] * 2 * wl[2] - gx; else my = wl[1] * 2 * wl[2] - gy;
              let bx = mx - sx, by = my - sy; const BL = Math.sqrt(bx * bx + by * by);
              bx /= BL; by /= BL;
              if (bx * frame.fx + by * frame.fy < 0.06) continue;
              // 벽 접점
              let tw;
              if (wl[0]) { if (bx * wl[0] <= 0) continue; tw = (wl[0] * wl[2] - sx) / bx; }
              else { if (by * wl[1] <= 0) continue; tw = (wl[1] * wl[2] - sy) / by; }
              const wx = sx + bx * tw, wy = sy + by * tw;
              if (Math.abs(wx) > H + 0.1 || Math.abs(wy) > H + 0.1) continue;
              if (nearestPocketDist(wx, wy) < 60) continue;
              let rx = gx - wx, ry = gy - wy; const RL = Math.sqrt(rx * rx + ry * ry); rx /= RL; ry /= RL;
              const cc = rx * cx + ry * cy;
              if (cc < Math.cos(prof.maxCut * 0.85)) continue;
              if (!pathClear(live, sx, sy, wx, wy, Rs, [t.id]) || !pathClear(live, wx, wy, gx, gy, Rs, [t.id])) continue;
              const vc = P.speedFor(cd + 40);
              const vsHit = vc / (Math.max(0.3, cc) * 1.39);
              const v0 = P.speedFor(BL + P.travel(vsHit / P.E_WALL));
              cands.push({ u, sx, sy, dx: bx, dy: by, v: Math.min(P.VMAX, v0), geo: cc * 1.6 - BL / 900 - 0.35, target: t.type, bank: true });
            }
          }
        }
      }
    }
    // 방해/브레이크 샷: 모여 있는 원반 무리를 흩거나 상대 원반을 포켓에서 멀리
    const extra = [];
    const addPush = (b, power) => {
      for (let i = 0; i < 5; i++) {
        const u = -P.BASE_HALF + (2 * P.BASE_HALF) * (i / 4);
        const sx = frame.ox + frame.ux * u, sy = frame.oy + frame.uy * u;
        if (P.overlapsAny(world, sx, sy, Rs, 19)) continue;
        let dx = b.x - sx, dy = b.y - sy; const L = Math.sqrt(dx * dx + dy * dy); dx /= L; dy /= L;
        if (dx * frame.fx + dy * frame.fy < 0.1) continue;
        extra.push({ u, sx, sy, dx, dy, v: power, geo: -1, target: 'push' });
      }
    };
    if (prof.defend) {
      live.filter(b => b.type === oppType && nearestPocketDist(b.x, b.y) < 160).slice(0, 3).forEach(b => addPush(b, 2600));
    }
    addPush({ x: 0, y: 0 }, ctx.diff === 'easy' ? 3000 : 3600);

    cands.sort((a, b) => b.geo - a.geo);
    const pool = cands.slice(0, prof.top).concat(extra);
    const scored = [];
    let done = 0;
    for (const c of pool) {
      for (const mul of (c.target === 'push' ? [1] : prof.powers)) {
        const w2 = P.clone(world);
        const s2 = w2.bodies[19];
        s2.active = true; s2.fall = null; s2.x = c.sx; s2.y = c.sy;
        const v = Math.min(P.VMAX, c.v * mul);
        s2.vx = c.dx * v; s2.vy = c.dy * v;
        const r = P.simulate(w2);
        const own = r.pocketed.filter(x => x === myType).length;
        const opp = r.pocketed.filter(x => x === oppType).length;
        const qIn = r.pocketed.indexOf('queen') >= 0;
        const sIn = r.pocketed.indexOf('striker') >= 0;
        let s = 0;
        if (sIn) s -= 160 + own * 60;
        else {
          s += own * 100;
          s -= opp * 75;
          if (pendingMine) s += own > 0 ? 420 : -140;
          if (qIn) s += own > 0 ? 320 : (prof.queenPlan ? 70 : 20);
          const queenCovered = ctx.queen.state === 'covered' || (qIn && own > 0) || (pendingMine && own > 0);
          if (own > 0 && ownLeft - own <= 0 && !queenCovered) s -= 420;
          if (opp > 0 && ctx.onBoard[1 - ctx.team] - opp <= 0) s -= 300;
        }
        const pv = positionValue(w2, myType, oppType);
        s += pv[0] * prof.posW - pv[1] * prof.oppW * 0.6;
        s += c.geo * 3;
        scored.push({ c, v, s });
        done++;
        yield done;
      }
    }
    let pick;
    if (!scored.length) {
      // 최후의 수단: 앞쪽 중앙으로 강하게
      const sx = frame.ox, sy = frame.oy;
      pick = { c: { u: 0, sx, sy, dx: frame.fx, dy: frame.fy }, v: 3000, s: 0 };
    } else {
      scored.sort((a, b) => b.s - a.s);
      const k = Math.min(prof.pickTop, scored.length);
      pick = scored[Math.floor(rng() * k)];
      if (ctx.diff === 'easy' && rng() < 0.2) pick = scored[Math.floor(rng() * Math.min(8, scored.length))];
    }
    // 난이도별 조준 오차 / 힘 오차 (실제 사람처럼)
    const ang = gauss(rng) * prof.angErr;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let dx = pick.c.dx * ca - pick.c.dy * sa, dy = pick.c.dx * sa + pick.c.dy * ca;
    if (dx * frame.fx + dy * frame.fy < 0.05) { dx = pick.c.dx; dy = pick.c.dy; }
    const v = Math.max(P.VMIN, Math.min(P.VMAX, pick.v * (1 + gauss(rng) * prof.powErr)));
    return { u: pick.c.u, x: pick.c.sx, y: pick.c.sy, dx, dy, v, score: pick.s, evaluated: done, target: pick.c.target };
  };

  AI.planSync = function (world, ctx) {
    const g = AI.plan(world, ctx); let r;
    do { r = g.next(); } while (!r.done);
    return r.value;
  };

  G.CarromAI = AI;
})(typeof window !== 'undefined' ? window : globalThis);
