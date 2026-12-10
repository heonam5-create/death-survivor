/* =========================================================
   CARROM - 2D 원반 물리엔진 (고정 타임스텝, 결정론적)
   단위: mm (보드 플레이 영역 740 x 740, 중심 원점)
   - 원반 질량/마찰/관성/반발/회전(스핀)/쿠션/포켓 판정
   - 고정 스텝(1/480초)으로 프레임 속도와 무관한 동일 결과
   - 삼각함수/hypot 미사용 → 기기 간 온라인 동기화 안정
   ========================================================= */
(function (G) {
  'use strict';
  const P = {};
  P.HALF = 370;               // 플레이 영역 반폭
  P.FRAME = 58;               // 원목 프레임 두께(그래픽)
  P.POCKET_R = 22.25;         // 포켓 반지름 (지름 44.5mm)
  P.POCKET_C = 370 - 22.25;   // 포켓 중심 좌표
  P.COIN_R = 15.9;            // 캐롬맨 반지름 (지름 31.8mm)
  P.STRIKER_R = 20.6;         // 스트라이커 반지름 (지름 41.3mm)
  P.COIN_M = 5.5;             // g
  P.STRIKER_M = 15;           // g
  P.BASE_MID = 370 - 117.4;   // 발사선(두 줄 사이 중앙) 위치
  P.BASE_HALF = 235;          // 발사선 반길이
  P.DT = 1 / 480;
  P.FRIC = 500;               // 쿨롱 마찰 감속 (mm/s²)
  P.DAMP = 0.65;              // 속도 비례 감속 (1/s)
  P.E_DISC = 0.9;             // 원반 간 반발계수
  P.E_WALL = 0.72;            // 쿠션 반발계수
  P.MU_DISC = 0.12;           // 원반 접촉 마찰(스핀 전달)
  P.MU_WALL = 0.18;
  P.SPIN_DAMP = 1 - 2.2 * P.DT;
  P.STOP = 4;                 // 정지 임계 속도
  P.VMIN = 120;
  P.VMAX = 4300;              // 최대 발사 속도 (mm/s)
  P.FALL_TIME = 0.32;
  const c = P.POCKET_C;
  P.POCKETS = [[-c, -c], [c, -c], [c, c], [-c, c]];

  // 좌석(0:아래 1:오른쪽 2:위 3:왼쪽) 회전표 - 정확한 정수값 사용
  const ROT = [[1, 0], [0, -1], [-1, 0], [0, 1]]; // [cos, sin] for -pos*90°
  function rot(x, y, pos) { const r = ROT[pos]; return [x * r[0] - y * r[1], x * r[1] + y * r[0]]; }
  P.rot = rot;
  P.seatFrame = function (pos) {
    const o = rot(0, P.BASE_MID, pos), u = rot(1, 0, pos), f = rot(0, -1, pos);
    return { ox: o[0], oy: o[1], ux: u[0], uy: u[1], fx: f[0], fy: f[1], pos };
  };
  P.seatPoint = function (pos, u) { const s = P.seatFrame(pos); return [s.ox + s.ux * u, s.oy + s.uy * u]; };

  P.makeBody = function (id, type, x, y) {
    const st = type === 'striker';
    return { id, type, x, y, vx: 0, vy: 0, a: 0, w: 0, r: st ? P.STRIKER_R : P.COIN_R,
      m: st ? P.STRIKER_M : P.COIN_M, active: true, fall: null };
  };

  P.createWorld = function () {
    const w = { bodies: [], events: [], steps: 0 };
    // id 0..8 white, 9..17 black, 18 queen, 19 striker
    for (let i = 0; i < 9; i++) w.bodies.push(P.makeBody(i, 'white', 0, 0));
    for (let i = 0; i < 9; i++) w.bodies.push(P.makeBody(9 + i, 'black', 0, 0));
    w.bodies.push(P.makeBody(18, 'queen', 0, 0));
    w.bodies.push(P.makeBody(19, 'striker', 0, P.BASE_MID));
    P.rack(w);
    return w;
  };

  // 전통 배치: 중앙 퀸, 안쪽 6개 교차, 바깥 12개 (흰 9 / 검 9)
  P.rack = function (w, angleOffsetIdx) {
    const d = 2 * P.COIN_R + 0.4;
    // 60도 간격 방향 단위벡터 (정확값 근사 상수)
    const S3 = 0.8660254037844386;
    const dirs = [[1, 0], [0.5, S3], [-0.5, S3], [-1, 0], [-0.5, -S3], [0.5, -S3]];
    const mids = [[S3, 0.5], [0, 1], [-S3, 0.5], [-S3, -0.5], [0, -1], [S3, -0.5]];
    const whites = w.bodies.filter(b => b.type === 'white');
    const blacks = w.bodies.filter(b => b.type === 'black');
    let wi = 0, bi = 0;
    const put = (b, x, y) => { b.x = x; b.y = y; b.vx = b.vy = b.w = 0; b.a = 0; b.active = true; b.fall = null; };
    const take = (isW) => isW ? whites[wi++] : blacks[bi++];
    for (let k = 0; k < 6; k++) { const isW = k % 2 === 0; put(take(isW), dirs[k][0] * d, dirs[k][1] * d); }
    for (let k = 0; k < 6; k++) { const isW = k % 2 === 0; put(take(isW), dirs[k][0] * 2 * d, dirs[k][1] * 2 * d); }
    for (let k = 0; k < 6; k++) { const isW = k % 2 === 1; put(take(isW), mids[k][0] * S3 * 2 * d, mids[k][1] * S3 * 2 * d); }
    const q = w.bodies[18]; put(q, 0, 0);
    // 원반마다 나뭇결 각도를 다르게(그래픽용)
    w.bodies.forEach((b, i) => { b.a = (i * 2.399) % 6.283; });
  };

  P.striker = function (w) { return w.bodies[19]; };

  P.isMoving = function (w) {
    const B = w.bodies;
    for (let i = 0; i < B.length; i++) {
      const b = B[i];
      if (!b.active) continue;
      if (b.fall) return true;
      if (b.vx !== 0 || b.vy !== 0) return true;
    }
    return false;
  };

  P.overlapsAny = function (w, x, y, r, exceptId) {
    for (const b of w.bodies) {
      if (!b.active || b.fall || b.id === exceptId) continue;
      const dx = b.x - x, dy = b.y - y, R = b.r + r;
      if (dx * dx + dy * dy < R * R) return b;
    }
    return null;
  };

  // 중앙 근처 빈 자리 찾기 (원반 복귀용)
  P.findFreeSpot = function (w, r, exceptId) {
    if (!P.overlapsAny(w, 0, 0, r + 0.5, exceptId)) return [0, 0];
    for (let ring = 1; ring < 40; ring++) {
      const rad = ring * 6;
      const n = Math.max(8, Math.floor(ring * 6));
      for (let k = 0; k < n; k++) {
        // 결정론적 원형 탐색 (cos/sin 대신 회전 반복)
        const t = (k / n) * Math.PI * 2;
        const x = Math.round(Math.cos(t) * rad * 100) / 100, y = Math.round(Math.sin(t) * rad * 100) / 100;
        if (!P.overlapsAny(w, x, y, r + 0.5, exceptId)) return [x, y];
      }
    }
    return [0, 0];
  };

  function wallCollide(b, nx, ny, events) {
    // n: 벽 바깥 방향, t = (-ny, nx)
    const vn = b.vx * nx + b.vy * ny;
    if (vn <= 0) return;
    const tx = -ny, ty = nx, im = 1 / b.m;
    const jn = (1 + P.E_WALL) * vn / im;
    b.vx -= jn * im * nx; b.vy -= jn * im * ny;
    const vt = b.vx * tx + b.vy * ty + b.w * b.r;
    let jt = -vt / (3 * im);
    const lim = P.MU_WALL * jn;
    if (jt > lim) jt = lim; else if (jt < -lim) jt = -lim;
    b.vx += jt * im * tx; b.vy += jt * im * ty;
    b.w += 2 * jt * im / b.r;
    events.push({ k: 'wall', id: b.id, s: vn });
  }

  P.step = function (w) {
    const B = w.bodies, dt = P.DT, H = P.HALF, ev = w.events;
    const n = B.length;
    // 1) 적분 + 마찰
    for (let i = 0; i < n; i++) {
      const b = B[i];
      if (!b.active) continue;
      if (b.fall) {
        const f = b.fall; f.t += dt;
        const k = f.t / P.FALL_TIME;
        const e = k >= 1 ? 1 : 1 - (1 - k) * (1 - k);
        b.x = f.sx + (f.px - f.sx) * e; b.y = f.sy + (f.py - f.sy) * e;
        b.a += b.w * dt;
        if (f.t >= P.FALL_TIME) { b.active = false; b.fall = null; }
        continue;
      }
      if (b.vx !== 0 || b.vy !== 0) {
        b.x += b.vx * dt; b.y += b.vy * dt;
        const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        const nv = v - (P.FRIC + P.DAMP * v) * dt;
        if (nv <= P.STOP) { b.vx = 0; b.vy = 0; }
        else { const s = nv / v; b.vx *= s; b.vy *= s; }
      }
      if (b.w !== 0) {
        b.a += b.w * dt;
        b.w *= (b.vx === 0 && b.vy === 0) ? (1 - 6 * dt) : P.SPIN_DAMP;
        if (b.w < 0.05 && b.w > -0.05) b.w = 0;
      }
    }
    // 2) 원반 충돌 (2회 반복으로 연쇄 충돌 안정화)
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < n; i++) {
        const a = B[i];
        if (!a.active || a.fall) continue;
        const aMov = a.vx !== 0 || a.vy !== 0;
        for (let j = i + 1; j < n; j++) {
          const b = B[j];
          if (!b.active || b.fall) continue;
          if (!aMov && b.vx === 0 && b.vy === 0) continue;
          const dx = b.x - a.x, dy = b.y - a.y, R = a.r + b.r;
          const d2 = dx * dx + dy * dy;
          if (d2 >= R * R) continue;
          const d = Math.sqrt(d2) || 1e-6;
          const nx = dx / d, ny = dy / d;
          const ima = 1 / a.m, imb = 1 / b.m, ims = ima + imb;
          const corr = (R - d) / ims;
          a.x -= nx * corr * ima; a.y -= ny * corr * ima;
          b.x += nx * corr * imb; b.y += ny * corr * imb;
          const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
          const vn = rvx * nx + rvy * ny;
          if (vn >= 0) continue;
          const jn = -(1 + P.E_DISC) * vn / ims;
          a.vx -= jn * ima * nx; a.vy -= jn * ima * ny;
          b.vx += jn * imb * nx; b.vy += jn * imb * ny;
          // 접선 마찰 → 회전(스핀) 전달
          const tx = -ny, ty = nx;
          const vt = (rvx * tx + rvy * ty) - (a.w * a.r + b.w * b.r);
          let jt = -vt / (3 * ims);
          const lim = P.MU_DISC * jn;
          if (jt > lim) jt = lim; else if (jt < -lim) jt = -lim;
          a.vx -= jt * ima * tx; a.vy -= jt * ima * ty;
          b.vx += jt * imb * tx; b.vy += jt * imb * ty;
          a.w -= 2 * jt * ima / a.r; b.w -= 2 * jt * imb / b.r;
          ev.push({ k: 'hit', a: a.id, b: b.id, s: -vn, x: a.x + nx * a.r, y: a.y + ny * a.r });
        }
      }
    }
    // 3) 쿠션(벽)
    for (let i = 0; i < n; i++) {
      const b = B[i];
      if (!b.active || b.fall) continue;
      const r = b.r;
      if (b.x + r > H) { b.x = H - r; wallCollide(b, 1, 0, ev); }
      else if (b.x - r < -H) { b.x = -H + r; wallCollide(b, -1, 0, ev); }
      if (b.y + r > H) { b.y = H - r; wallCollide(b, 0, 1, ev); }
      else if (b.y - r < -H) { b.y = -H + r; wallCollide(b, 0, -1, ev); }
    }
    // 4) 포켓 판정
    const PR = P.POCKET_R - 0.5, PR2 = PR * PR;
    for (let i = 0; i < n; i++) {
      const b = B[i];
      if (!b.active || b.fall) continue;
      for (let p = 0; p < 4; p++) {
        const dx = b.x - P.POCKETS[p][0], dy = b.y - P.POCKETS[p][1];
        if (dx * dx + dy * dy < PR2) {
          const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
          b.fall = { t: 0, sx: b.x, sy: b.y, px: P.POCKETS[p][0], py: P.POCKETS[p][1], sp };
          b.w += sp * 0.004;
          b.vx = 0; b.vy = 0;
          ev.push({ k: 'pocket', id: b.id, type: b.type, p });
          break;
        }
      }
    }
    w.steps++;
  };

  // 정지할 때까지 시뮬레이션 (AI 예측/테스트용)
  P.simulate = function (w, maxSteps) {
    maxSteps = maxSteps || 480 * 14;
    const pocketed = [];
    let s = 0;
    w.events.length = 0;
    while (s < maxSteps && P.isMoving(w)) {
      P.step(w); s++;
      if (w.events.length) {
        for (const e of w.events) if (e.k === 'pocket') pocketed.push(e.type);
        w.events.length = 0;
      }
    }
    // 시간 초과 시 강제 정지
    if (P.isMoving(w)) for (const b of w.bodies) { b.vx = b.vy = 0; if (b.fall) { b.active = false; b.fall = null; } }
    return { pocketed, steps: s };
  };

  P.clone = function (w) {
    return { bodies: w.bodies.map(b => ({ id: b.id, type: b.type, x: b.x, y: b.y, vx: b.vx, vy: b.vy, a: b.a, w: b.w, r: b.r, m: b.m, active: b.active, fall: b.fall ? Object.assign({}, b.fall) : null })), events: [], steps: 0 };
  };

  P.snapshot = function (w) {
    return w.bodies.map(b => [b.id, b.active ? 1 : 0, b.x, b.y, b.a]);
  };
  P.restore = function (w, snap) {
    for (const s of snap) {
      const b = w.bodies[s[0]];
      b.active = !!s[1]; b.x = s[2]; b.y = s[3]; b.a = s[4];
      b.vx = b.vy = b.w = 0; b.fall = null;
    }
  };

  // 감속 모델에 따른 이동 거리 / 필요한 초기 속도
  P.travel = function (v) { const a = P.FRIC, k = P.DAMP; return (v - (a / k) * Math.log(1 + k * v / a)) / k; };
  P.speedFor = function (dist) {
    let lo = 0, hi = P.VMAX * 2;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (P.travel(m) < dist) lo = m; else hi = m; }
    return (lo + hi) / 2;
  };
  P.powerToSpeed = function (p) { p = Math.max(0, Math.min(1, p)); return P.VMIN + Math.pow(p, 1.35) * (P.VMAX - P.VMIN); };
  P.speedToPower = function (v) { return Math.pow(Math.max(0, Math.min(1, (v - P.VMIN) / (P.VMAX - P.VMIN))), 1 / 1.35); };

  // 조준 예측: 광선(원 스윕) - 원반/쿠션/포켓, 최대 bounce회 반사
  P.predict = function (w, sx, sy, dx, dy, bounces) {
    const R0 = P.STRIKER_R, H = P.HALF - R0;
    const segs = [];
    let ox = sx, oy = sy, hit = null, pocket = -1;
    for (let k = 0; k <= bounces; k++) {
      let best = Infinity, bestBody = null;
      for (const b of w.bodies) {
        if (!b.active || b.fall || b.type === 'striker') continue;
        const R = R0 + b.r;
        const fx = ox - b.x, fy = oy - b.y;
        const bq = fx * dx + fy * dy, cq = fx * fx + fy * fy - R * R;
        const disc = bq * bq - cq;
        if (disc < 0) continue;
        const t = -bq - Math.sqrt(disc);
        if (t > 0.01 && t < best) { best = t; bestBody = b; }
      }
      // 포켓 통과
      let pT = Infinity, pIdx = -1;
      for (let p = 0; p < 4; p++) {
        const fx = ox - P.POCKETS[p][0], fy = oy - P.POCKETS[p][1];
        const R = P.POCKET_R - 0.5;
        const bq = fx * dx + fy * dy, cq = fx * fx + fy * fy - R * R;
        const disc = bq * bq - cq;
        if (disc < 0) continue;
        const t = -bq - Math.sqrt(disc);
        if (t > 0.01 && t < pT) { pT = t; pIdx = p; }
      }
      let wt = Infinity, wn = null;
      if (dx > 0) { const t = (H - ox) / dx; if (t < wt) { wt = t; wn = [1, 0]; } }
      if (dx < 0) { const t = (-H - ox) / dx; if (t < wt) { wt = t; wn = [1, 0]; } }
      if (dy > 0) { const t = (H - oy) / dy; if (t < wt) { wt = t; wn = [0, 1]; } }
      if (dy < 0) { const t = (-H - oy) / dy; if (t < wt) { wt = t; wn = [0, 1]; } }
      const tmin = Math.min(best, pT, wt);
      const ex = ox + dx * tmin, ey = oy + dy * tmin;
      segs.push([ox, oy, ex, ey]);
      if (tmin === best && bestBody) {
        const nx = (bestBody.x - ex) / (R0 + bestBody.r), ny = (bestBody.y - ey) / (R0 + bestBody.r);
        hit = { x: ex, y: ey, body: bestBody, nx, ny };
        break;
      }
      if (tmin === pT) { pocket = pIdx; break; }
      // 반사
      if (wn[0]) dx = -dx; else dy = -dy;
      ox = ex; oy = ey;
    }
    return { segs, hit, pocket };
  };

  G.CarromPhysics = P;
})(typeof window !== 'undefined' ? window : globalThis);
