// 보드 정의 (순수 데이터) — 물리, 렌더링, AI, 점수 판정이 모두 이 정의를 공유한다.
// 좌표계: x = 좌우, y = 위, z = 플레이어에서 멀어지는 방향(보드 진행 방향). 주사위 한 변 = 1.

const TAU = Math.PI * 2;

function stripRegion({ xa, xb, zlo, zhi, top, n, mult, zone, fill }) {
  // x 방향 띠로 분할한 볼록 사각형 조각들 (zlo, zhi 는 x 의 함수)
  const pieces = [];
  for (let i = 0; i < n; i++) {
    const x0 = xa + (xb - xa) * i / n, x1 = xa + (xb - xa) * (i + 1) / n;
    const poly = [[x0, zlo(x0)], [x1, zlo(x1)], [x1, zhi(x1)], [x0, zhi(x0)]];
    pieces.push({ poly, tops: poly.map(() => top), mult, zone, fill });
  }
  // 외곽선(그림용)
  const outline = [];
  const N = 48;
  for (let i = 0; i <= N; i++) { const x = xa + (xb - xa) * i / N; outline.push([x, zlo(x)]); }
  for (let i = N; i >= 0; i--) { const x = xa + (xb - xa) * i / N; outline.push([x, zhi(x)]); }
  return { pieces, outline };
}

function polarRegion({ C, th0, th1, r0, r1, h0, h1, n, mult, zone, fill }) {
  // 부채꼴(극좌표) 조각. 높이는 반지름 방향으로 선형(경사/오르막 표현)
  const P = (r, t) => [C[0] + r * Math.sin(t), C[1] + r * Math.cos(t)];
  const pieces = [];
  for (let i = 0; i < n; i++) {
    const t0 = th0 + (th1 - th0) * i / n, t1 = th0 + (th1 - th0) * (i + 1) / n;
    const poly = [P(r0, t0), P(r0, t1), P(r1, t1), P(r1, t0)];
    pieces.push({ poly, tops: [h0, h0, h1, h1], mult, zone, fill });
  }
  const outline = [];
  const N = 40;
  for (let i = 0; i <= N; i++) outline.push(P(r0, th0 + (th1 - th0) * i / N));
  for (let i = N; i >= 0; i--) outline.push(P(r1, th0 + (th1 - th0) * i / N));
  return { pieces, outline };
}

function roundedRect(cx, cz, hw, hd, r, seg = 4) {
  const pts = [];
  const corners = [[cx + hw - r, cz + hd - r, 0], [cx - hw + r, cz + hd - r, 1], [cx - hw + r, cz - hd + r, 2], [cx + hw - r, cz - hd + r, 3]];
  for (const [x, z, k] of corners) {
    for (let i = 0; i <= seg; i++) {
      const a = (k * 90 + 90 * i / seg) * Math.PI / 180;
      pts.push([x + r * Math.cos(a), z + r * Math.sin(a)]);
    }
  }
  return pts;
}

// ─────────────────────────────── A형: 클래식 곡선형 보드 ───────────────────────────────
function buildA() {
  const C = [0, -6], W = 8;
  const arc = (r) => (x) => C[1] + Math.sqrt(Math.max(0, r * r - x * x));
  const zones = [];
  const reg0 = stripRegion({ xa: -W, xb: W, zlo: () => 0, zhi: () => 6.5, top: 3.0, n: 1, mult: 0, zone: 'x0', fill: 'birch' });
  const reg1 = stripRegion({ xa: -W, xb: W, zlo: () => 6.5, zhi: arc(18), top: 3.0, n: 14, mult: 1, zone: 'x1', fill: 'birch' });
  const reg2 = stripRegion({ xa: -W, xb: W, zlo: arc(18), zhi: arc(22), top: 2.4, n: 16, mult: 2, zone: 'x2', fill: 'gold' });
  const reg3 = stripRegion({ xa: -W, xb: W, zlo: arc(22), zhi: arc(25.5), top: 1.8, n: 18, mult: 3, zone: 'x3', fill: 'birch' });
  const solid0 = stripRegion({ xa: -W, xb: W, zlo: () => 0, zhi: arc(18), top: 3.0, n: 14, mult: 1, zone: 'x1', fill: 'birch' });
  zones.push({ ...reg0, mult: 0, label: '×0', labelAt: [4.6, 4.6], key: 'x0' });
  zones.push({ ...reg1, mult: 1, label: '×1', labelAt: [-0.6, 9.4], key: 'x1' });
  zones.push({ ...reg2, mult: 2, label: '×2', labelAt: [0, 14.3], key: 'x2' });
  zones.push({ ...reg3, mult: 3, label: '×3', labelAt: [-3.6, 17.3], key: 'x3' });
  // ×4 혀 모양 판 3개 (반지름 방향, 가장 낮은 층)
  const pegs = [];
  const tongues = [-0.27, 0, 0.27];
  tongues.forEach((a, k) => {
    const d = [Math.sin(a), Math.cos(a)], p = [Math.cos(a), -Math.sin(a)], hw = 1.45;
    const at = (r, s) => [C[0] + d[0] * r + p[0] * s, C[1] + d[1] * r + p[1] * s];
    const poly = [at(25.1, -hw), at(25.1, hw), at(29.4, hw), at(29.4, -hw)];
    zones.push({ pieces: [{ poly, tops: [1.2, 1.2, 1.2, 1.2], mult: 4, zone: 'x4', fill: k === 1 ? 'gold' : 'birch' }], outline: [at(25.5, -hw), at(25.5, hw), at(29.4, hw), at(29.4, -hw), at(25.5, -hw)], mult: 4, label: '×4', labelAt: at(27.0, 0), key: 'x4' });
    const e1 = at(28.75, -0.85), e2 = at(28.75, 0.85);
    pegs.push({ x: e1[0], z: e1[1], y: 1.2 }, { x: e2[0], z: e2[1], y: 1.2 });
  });
  // ×3 띠 바깥 가장자리 말뚝
  for (const a of [-0.29, -0.1, 0.1, 0.29]) {
    const r = 24.75; pegs.push({ x: C[0] + r * Math.sin(a), z: C[1] + r * Math.cos(a), y: 1.8 });
  }
  // 출발대 (살짝 솟은 둥근 받침)
  const pad = roundedRect(0, 2.1, 3.3, 1.7, 0.9);
  zones.push({ pieces: [{ poly: pad, tops: pad.map(() => 3.45), mult: 0, zone: 'pad', fill: 'pad' }], outline: [...pad, pad[0]], mult: 0, label: '', key: 'pad', isPad: true });

  const solids = [...solid0.pieces, ...reg2.pieces, ...reg3.pieces, ...zones.filter(z => z.key === 'x4' || z.key === 'pad').flatMap(z => z.pieces)];
  return {
    id: 'A', solids, name: 'A형 · 클래식 곡선', desc: '원목 다층 곡선 판과 말뚝. 바깥쪽 혀 모양 ×4 판이 승부처.',
    zones, pegs,
    start: { x0: -2.6, x1: 2.6, z: 1.45, y: 3.45 },
    launchLine: { z: 3.8 },
    bounds: { minX: -9.5, maxX: 9.5, minZ: -1.5, maxZ: 24.5 },
    floorY: 0,
    cam: { look: [0, 1.2, 12.5], pos: [0, 25, -12] },
    title: { at: [-5.4, 3.0], rot: -Math.PI / 2 },
    deco: 'A',
  };
}

// ─────────────────────────────── B형: 계단형 부채 보드 ───────────────────────────────
function buildB() {
  const C = [0, -3.2], PHI = 0.43, n = 16;
  const zones = [];
  const r0 = polarRegion({ C, th0: -PHI, th1: PHI, r0: 3.4, r1: 8.6, h0: 3.6, h1: 3.6, n: 6, mult: 0, zone: 'start', fill: 'paintBlue' });
  const r0b = polarRegion({ C, th0: -PHI, th1: PHI, r0: 8.6, r1: 13.2, h0: 3.6, h1: 3.6, n: 10, mult: 0, zone: 'x0', fill: 'birch' });
  // ×1: 바깥쪽으로 내려가는 경사 단
  const r1 = polarRegion({ C, th0: -PHI, th1: PHI, r0: 13.2, r1: 17.0, h0: 3.0, h1: 2.5, n, mult: 1, zone: 'x1', fill: 'birch' });
  // ×2: 오르막 단 (주사위가 단을 타고 올라감)
  const r2 = polarRegion({ C, th0: -PHI, th1: PHI, r0: 17.0, r1: 20.8, h0: 1.85, h1: 2.4, n, mult: 2, zone: 'x2', fill: 'gold' });
  // ×3: 넓고 평평한 낮은 단
  const r3 = polarRegion({ C, th0: -PHI, th1: PHI, r0: 20.8, r1: 24.6, h0: 1.3, h1: 1.3, n: 18, mult: 3, zone: 'x3', fill: 'birch' });
  const solid0 = polarRegion({ C, th0: -PHI, th1: PHI, r0: 3.4, r1: 13.2, h0: 3.6, h1: 3.6, n: 12, mult: 0, zone: 'x0', fill: 'birch' });
  zones.push({ ...r0, mult: 0, label: '', key: 'start', isStart: true });
  zones.push({ ...r0b, mult: 0, label: '×0', labelAt: [2.6, 7.6], key: 'x0' });
  zones.push({ ...r1, mult: 1, label: '×1', labelAt: [0, 11.9], key: 'x1' });
  zones.push({ ...r2, mult: 2, label: '×2', labelAt: [0, 15.7], key: 'x2' });
  zones.push({ ...r3, mult: 3, label: '×3', labelAt: [0, 19.5], key: 'x3' });
  // ×4: 양쪽 모서리 끝의 작은 주머니 (가장 낮음)
  const pegs = [];
  for (const s of [-1, 1]) {
    const thA = s < 0 ? -PHI : PHI - 0.17, thB = s < 0 ? -PHI + 0.17 : PHI;
    const rz = polarRegion({ C, th0: thA, th1: thB, r0: 24.3, r1: 28.2, h0: 0.72, h1: 0.72, n: 3, mult: 4, zone: 'x4', fill: 'paintNavy' });
    const mid = (thA + thB) / 2;
    zones.push({ ...rz, mult: 4, label: '×4', labelAt: [C[0] + 26.3 * Math.sin(mid), C[1] + 26.3 * Math.cos(mid)], key: 'x4' });
    for (const t of [thA + 0.03, thB - 0.03]) pegs.push({ x: C[0] + 27.6 * Math.sin(t), z: C[1] + 27.6 * Math.cos(t), y: 0.72 });
  }
  const solids = [...solid0.pieces, ...r1.pieces, ...r2.pieces, ...r3.pieces, ...zones.filter(z => z.key === 'x4').flatMap(z => z.pieces)];
  return {
    id: 'B', solids, name: 'B형 · 계단 부채꼴', desc: '경사 내리막, 오르막 단, 깊은 낙차. 모서리 ×4 주머니를 노려라.',
    zones, pegs,
    start: { x0: -1.4, x1: 1.4, z: 2.6, y: 3.6 },
    launchLine: { arcR: 8.6, C },
    bounds: { minX: -12.8, maxX: 12.8, minZ: -0.5, maxZ: 25.5 },
    floorY: 0,
    cam: { look: [0, 1.0, 13.0], pos: [0, 26, -11.5] },
    title: { at: [-0.6, 9.0], rot: 0 },
    deco: 'B',
  };
}

export const BOARD_IDS = ['A', 'B'];
const cache = {};
export function getBoard(id) {
  if (!cache[id]) {
    const b = id === 'B' ? buildB() : buildA();
    b.pieces = [];
    for (const z of b.zones) for (const p of z.pieces) b.pieces.push(p);
    b.minTop = Math.min(...b.solids.flatMap(p => p.tops));
    cache[id] = b;
  }
  return cache[id];
}

// 점이 볼록 다각형 안에 있는지
export function inPoly(poly, x, z) {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length];
    const c = (bx - ax) * (z - az) - (bz - az) * (x - ax);
    if (Math.abs(c) < 1e-9) continue;
    const s = c > 0 ? 1 : -1;
    if (sign === 0) sign = s; else if (s !== sign) return false;
  }
  return true;
}

// 조각 윗면(평면)의 (x,z) 높이
export function topAt(piece, x, z) {
  const p = piece.poly, t = piece.tops;
  // 첫 3점으로 평면
  const [x0, z0] = p[0], [x1, z1] = p[1], [x2, z2] = p[2];
  const y0 = t[0], y1 = t[1], y2 = t[2];
  const ux = x1 - x0, uz = z1 - z0, uy = y1 - y0, vx = x2 - x0, vz = z2 - z0, vy = y2 - y0;
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  if (Math.abs(ny) < 1e-9) return y0;
  return y0 - (nx * (x - x0) + nz * (z - z0)) / ny;
}

// 주사위 중심 위치로 구역 판정: 아래쪽에서 가장 높은 윗면
export function zoneAt(board, x, y, z) {
  let best = null, bestTop = -Infinity;
  for (const p of board.pieces) {
    if (!inPoly(p.poly, x, z)) continue;
    const t = topAt(p, x, z);
    if (t <= y + 0.05 && t > bestTop) { bestTop = t; best = p; }
  }
  return best ? { piece: best, top: bestTop, mult: best.mult, zone: best.zone } : null;
}

export function overBoard(board, x, z) {
  for (const p of board.solids) if (inPoly(p.poly, x, z)) return true;
  return false;
}

// 보드 가장자리까지 거리(대략) — AI 안전도 계산용
export function edgeDistance(board, x, z) {
  let d = 0;
  const dirs = 12;
  let minD = Infinity;
  for (let k = 0; k < dirs; k++) {
    const a = k / dirs * TAU, dx = Math.cos(a), dz = Math.sin(a);
    for (d = 0.25; d < 4; d += 0.25) if (!overBoard(board, x + dx * d, z + dz * d)) break;
    minD = Math.min(minD, d);
  }
  return minD;
}
