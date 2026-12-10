// 물리 엔진 모듈 (cannon-es). 보드 충돌체, 주사위, 충돌/충격량 감지, 궤적 기록.
import * as CANNON from '../lib/cannon-es.js';
import { zoneAt, overBoard } from './board.js';

export const GRAVITY = 55;      // 주사위 1변 = 1 단위 기준. 무게감 있으면서 눈으로 읽히는 낙하 속도
export const DT = 1 / 120;      // 고정 물리 스텝 (터널링 방지)
export const HALF = 0.5;
export const MAX_POWER = 34;
export const REC_EVERY = 4;     // 4스텝(=30fps)마다 궤적 프레임 기록

// 면 배치: BoxGeometry 재질 순서 [+x,-x,+y,-y,+z,-z] → 마주보는 면 합 7
export const FACE_VALUES = [3, 4, 1, 6, 2, 5];

const _q = new CANNON.Quaternion(), _v = new CANNON.Vec3();

export function topFace(q) {
  // 월드 위쪽 벡터를 주사위 로컬 좌표로 변환
  _q.set(-q.x, -q.y, -q.z, q.w);
  _q.vmult(new CANNON.Vec3(0, 1, 0), _v);
  const ax = [_v.x, -_v.x, _v.y, -_v.y, _v.z, -_v.z];
  let bi = 0;
  for (let i = 1; i < 6; i++) if (ax[i] > ax[bi]) bi = i;
  return { value: FACE_VALUES[bi], dot: ax[bi] };
}

function makePrism(poly, tops, bottom) {
  const n = poly.length;
  const verts = [];
  for (let i = 0; i < n; i++) verts.push(new CANNON.Vec3(poly[i][0], bottom, poly[i][1]));
  for (let i = 0; i < n; i++) verts.push(new CANNON.Vec3(poly[i][0], tops[i], poly[i][1]));
  let cx = 0, cy = 0, cz = 0;
  for (const v of verts) { cx += v.x; cy += v.y; cz += v.z; }
  cx /= verts.length; cy /= verts.length; cz /= verts.length;
  const faces = [];
  faces.push([...Array(n).keys()].map(i => n + i));     // top
  faces.push([...Array(n).keys()].map(i => i).reverse()); // bottom
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([i, j, n + j, n + i]); }
  // 모든 면이 바깥을 향하도록 정렬
  for (let f = 0; f < faces.length; f++) {
    const F = faces[f];
    let nx = 0, ny = 0, nz = 0, fx = 0, fy = 0, fz = 0;
    for (let k = 0; k < F.length; k++) {
      const a = verts[F[k]], b = verts[F[(k + 1) % F.length]];
      nx += (a.y - b.y) * (a.z + b.z); ny += (a.z - b.z) * (a.x + b.x); nz += (a.x - b.x) * (a.y + b.y);
      fx += a.x; fy += a.y; fz += a.z;
    }
    fx /= F.length; fy /= F.length; fz /= F.length;
    if (nx * (fx - cx) + ny * (fy - cy) + nz * (fz - cz) < 0) F.reverse();
  }
  // cannon 은 로컬 원점이 도형 내부에 있어야 하므로 중심 기준으로 옮기고 오프셋으로 배치
  for (const v of verts) { v.x -= cx; v.y -= cy; v.z -= cz; }
  const shape = new CANNON.ConvexPolyhedron({ vertices: verts, faces });
  shape.offset = new CANNON.Vec3(cx, cy, cz);
  return shape;
}

export class Physics {
  constructor(board, { detect = true } = {}) {
    this.board = board;
    this.detect = detect;
    const w = this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -GRAVITY, 0) });
    w.broadphase = new CANNON.NaiveBroadphase();
    w.solver.iterations = 14;
    w.allowSleep = true;
    w.defaultContactMaterial.contactEquationStiffness = 2e7;
    w.defaultContactMaterial.contactEquationRelaxation = 3;

    this.mDie = new CANNON.Material('die');
    this.mWood = new CANNON.Material('wood');
    this.mPeg = new CANNON.Material('peg');
    this.mFloor = new CANNON.Material('floor');
    const cm = (a, b, friction, restitution) => w.addContactMaterial(new CANNON.ContactMaterial(a, b, { friction, restitution, contactEquationStiffness: 2e7, contactEquationRelaxation: 3 }));
    cm(this.mDie, this.mWood, 0.3, 0.36);
    cm(this.mDie, this.mDie, 0.06, 0.9);   // 단단한 플라스틱 주사위끼리: 높은 반발 → 강하게 밀어냄
    cm(this.mDie, this.mPeg, 0.12, 0.62);
    cm(this.mDie, this.mFloor, 0.55, 0.22);

    // 보드: 조각마다 볼록 프리즘 (높이 0 부터 윗면까지 쌓인 합판)
    const bb = this.boardBody = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
    for (const p of board.solids) {
      const s = makePrism(p.poly, p.tops, 0.02);
      s.material = this.mWood; s.tag = 'board';
      bb.addShape(s, s.offset);
    }
    for (const g of board.pegs) {
      const cyl = new CANNON.Cylinder(0.26, 0.3, 1.25, 10);
      cyl.material = this.mPeg; cyl.tag = 'peg';
      bb.addShape(cyl, new CANNON.Vec3(g.x, g.y + 0.6, g.z));
      const cap = new CANNON.Sphere(0.4);
      cap.material = this.mPeg; cap.tag = 'peg';
      bb.addShape(cap, new CANNON.Vec3(g.x, g.y + 1.25, g.z));
    }
    bb.tag = 'board';
    w.addBody(bb);

    const floor = this.floor = new CANNON.Body({ mass: 0 });
    const fs = new CANNON.Plane(); fs.material = this.mFloor; fs.tag = 'floor';
    floor.addShape(fs);
    floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    floor.tag = 'floor';
    w.addBody(floor);
    // 테이블 끝 보이지 않는 벽 (주사위가 무한히 굴러가지 않도록)
    const wall = (x, z, rotY) => {
      const b = new CANNON.Body({ mass: 0 }); const s = new CANNON.Plane(); s.material = this.mFloor; s.tag = 'wall';
      b.addShape(s); b.position.set(x, 0, z); b.quaternion.setFromEuler(0, rotY, 0); b.tag = 'wall'; w.addBody(b);
    };
    const B = board.bounds;
    wall(B.minX - 9, 0, Math.PI / 2); wall(B.maxX + 9, 0, -Math.PI / 2);
    wall(0, B.minZ - 9, 0); wall(0, B.maxZ + 9, Math.PI);

    this.dice = new Map();   // id -> body
    this.stepIndex = 0;
    this.events = [];
    this.pairsPrev = new Set();
    this.recorder = null;
  }

  addDie(id, owner) {
    const b = new CANNON.Body({ mass: 1, material: this.mDie, linearDamping: 0.06, angularDamping: 0.08, allowSleep: true, sleepSpeedLimit: 0.12, sleepTimeLimit: 0.35 });
    const s = new CANNON.Box(new CANNON.Vec3(HALF, HALF, HALF)); s.material = this.mDie; s.tag = 'die';
    b.addShape(s);
    b.tag = 'die'; b.dieId = id; b.owner = owner;
    b.vPrev = new CANNON.Vec3();
    b.st = { landed: true, out: false, fell: false, onFloor: false, rolling: 0, rollPeak: 0, lastEv: {}, airSpin: 0 };
    this.world.addBody(b);
    this.dice.set(id, b);
    return b;
  }

  removeDie(id) { const b = this.dice.get(id); if (b) { this.world.removeBody(b); this.dice.delete(id); } }
  clearDice() { for (const id of [...this.dice.keys()]) this.removeDie(id); }

  setDieState(id, s) {
    const b = this.dice.get(id); if (!b) return;
    b.position.set(s.x, s.y, s.z);
    b.quaternion.set(s.qx, s.qy, s.qz, s.qw);
    b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);
    b.st.out = !!s.out; b.st.fell = !!s.out; b.st.landed = true; b.st.onFloor = !!s.out;
    b.sleep();
  }

  getDieState(id) {
    const b = this.dice.get(id);
    return { x: b.position.x, y: b.position.y, z: b.position.z, qx: b.quaternion.x, qy: b.quaternion.y, qz: b.quaternion.z, qw: b.quaternion.w, out: b.st.out };
  }

  // 발사: input = { sx(0..1 출발 위치), dx, dz (단위 방향), p (0..1 힘), spin: [ax,ay,az], q0: [x,y,z,w] }
  launch(id, input) {
    const st = this.board.start;
    const b = this.dice.get(id);
    const x = st.x1 + (st.x0 - st.x1) * input.sx;   // 화면 오른쪽 = -x
    b.position.set(x, st.y + HALF + 0.18, st.z);
    b.quaternion.set(...input.q0); b.quaternion.normalize();
    const pw = 4 + input.p * (MAX_POWER - 4);
    b.velocity.set(input.dx * pw, 2.2 + pw * 0.09, input.dz * pw);
    // 손가락으로 튕긴 방향으로 자연스럽게 앞구르기만 준다 (임의의 옆회전·궤도 변형 없음 → 이후 움직임은 100% 물리 계산)
    const ax = input.dz, az = -input.dx; // up × dir
    const spin = 0.4 * pw;
    b.angularVelocity.set(ax * spin, 0, az * spin);
    b.wakeUp();
    b.st.landed = false; b.st.armT = this.stepIndex + 10; b.st.out = false; b.st.fell = false; b.st.rolling = 0; b.st.rollPeak = 0;
    this.launchedId = id;
    this.resetQuiet();
    this.emit('launch', id, pw / MAX_POWER, x);
  }

  emit(type, id, v, x) {
    if (!this.detect) return;
    const ev = { t: this.stepIndex, type, id, v: Math.round(v * 1000) / 1000, x: Math.round(x * 100) / 100 };
    this.events.push(ev);
    if (this.recorder) this.recorder.events.push(ev);
  }

  step() {
    const w = this.world;
    for (const b of this.dice.values()) b.vPrev.copy(b.velocity);
    w.step(DT);
    this.stepIndex++;
    if (this.detect) this.detectImpacts();
    else this.cheapOutCheck();
    if (this.recorder && this.stepIndex % REC_EVERY === 0) this.recordFrame();
  }

  cheapOutCheck() {
    for (const b of this.dice.values()) if (!b.st.out && b.position.y < this.board.minTop - 0.2) b.st.out = true;
  }

  detectImpacts() {
    const pairs = new Set();
    const contactInfo = new Map();
    for (const eq of this.world.contacts) {
      const A = eq.bi, B = eq.bj;
      const ta = A.tag === 'die', tb = B.tag === 'die';
      if (!ta && !tb) continue;
      const n = eq.ni;
      if (ta && tb) {
        const key = A.dieId < B.dieId ? A.dieId + '|' + B.dieId : B.dieId + '|' + A.dieId;
        if (pairs.has(key)) continue;
        pairs.add(key);
        const rel = (A.vPrev.x - B.vPrev.x) * n.x + (A.vPrev.y - B.vPrev.y) * n.y + (A.vPrev.z - B.vPrev.z) * n.z;
        if (!this.pairsPrev.has(key)) this.dieEvent(A, 'clack', Math.abs(rel), B);
        for (const D of [A, B]) { const ci = contactInfo.get(D) || {}; ci.die = true; contactInfo.set(D, ci); }
      } else {
        const D = ta ? A : B, S = ta ? eq.sj : eq.si;
        const tag = S.tag || 'board';
        const key = D.dieId + '|' + tag;
        const ci = contactInfo.get(D) || {}; ci[tag] = true; contactInfo.set(D, ci);
        if (pairs.has(key)) continue;
        pairs.add(key);
        const vn = Math.abs(D.vPrev.x * n.x + D.vPrev.y * n.y + D.vPrev.z * n.z);
        if (!this.pairsPrev.has(key)) this.staticImpact(D, tag, vn);
      }
    }
    for (const D of this.dice.values()) {
      const ci = contactInfo.get(D);
      const st = D.st;
      const sp = D.velocity.length(), wsp = D.angularVelocity.length();
      // 접촉이 유지된 상태에서 갑작스런 속도 변화 = 구르며 면이 바닥을 치는 순간
      const dvx = D.velocity.x - D.vPrev.x, dvy = D.velocity.y - D.vPrev.y + GRAVITY * DT, dvz = D.velocity.z - D.vPrev.z;
      const dv = Math.sqrt(dvx * dvx + dvy * dvy + dvz * dvz);
      if (ci && !ci.die && (ci.board || ci.floor) && dv > 2.0 && st.lastAny !== this.stepIndex) this.dieEvent(D, ci.board ? 'bounce' : 'floorTick', dv);
      // 공중 회전량
      st.airSpin = ci ? 0 : (D.sleepState === 2 ? 0 : wsp);
      // 굴림 상태 추적 → 감속 후 굴림 꼬리 소리
      if (ci && ci.board && sp > 1.1 && wsp > 2.5) { st.rolling += DT; st.rollPeak = Math.max(st.rollPeak, sp); }
      else if (st.rolling > 0 && sp < 0.9) {
        if (st.rolling > 0.18 && ci && ci.board) this.emit('rollout', D.dieId, Math.min(1, st.rollPeak / 14), D.position.x);
        st.rolling = 0; st.rollPeak = 0;
      }
      // 보드 밖 낙하 (소리용): 보드에 닿아 있던 높이보다 확실히 아래로 떨어질 때만
      if (ci && ci.board) { const zz = zoneAt(this.board, D.position.x, D.position.y, D.position.z); if (zz) st.lastTop = zz.top; }
      if (!st.fell) {
        const over = overBoard(this.board, D.position.x, D.position.z);
        const below = D.position.y < (st.lastTop ?? this.board.minTop) + HALF - 0.35;
        if ((!over && !ci && D.velocity.y < -0.5 && below) || D.position.y < this.board.minTop - 0.15) {
          st.fell = true;
          this.emit('fall', D.dieId, Math.min(1, sp / 20), D.position.x);
        }
      }
    }
    this.pairsPrev = pairs;
  }

  staticImpact(D, tag, vn) {
    const st = D.st;
    if (tag === 'board') {
      if (st.armT && this.stepIndex < st.armT) return; // 발사 직후 출발대 접촉은 발사음에 포함
      if (!st.landed) { st.landed = true; this.dieEvent(D, 'land', vn); }
      else this.dieEvent(D, 'bounce', vn);
    } else if (tag === 'peg') this.dieEvent(D, 'peg', vn);
    else if (tag === 'floor') {
      if (!st.onFloor) { st.onFloor = true; this.dieEvent(D, 'floor', vn); }
      else this.dieEvent(D, 'floorTick', vn);
    } else if (tag === 'wall') this.dieEvent(D, 'floorTick', vn);
  }

  dieEvent(D, type, speed, other) {
    const MIN = { clack: 0.6, land: 0.8, bounce: 0.9, peg: 0.6, floor: 0.8, floorTick: 1.0 };
    const MAX = { clack: 16, land: 20, bounce: 11, peg: 14, floor: 22, floorTick: 10 };
    if (speed < MIN[type]) return;
    // 같은 주사위·같은 종류 소리는 40ms 이내 재발생 금지
    const last = D.st.lastEv[type] ?? -1e9;
    if (this.stepIndex - last < 5) return;
    D.st.lastEv[type] = this.stepIndex; D.st.lastAny = this.stepIndex;
    if (other) other.st.lastEv[type] = this.stepIndex;
    const v = Math.min(1, (speed - MIN[type]) / (MAX[type] - MIN[type]));
    this.emit(type, D.dieId, v, D.position.x);
  }

  airSpinLevel() {
    let s = 0;
    for (const b of this.dice.values()) s = Math.max(s, b.st.airSpin);
    return Math.min(1, s / 40);
  }

  isSettled() {
    for (const b of this.dice.values()) {
      if (b.sleepState === CANNON.Body.SLEEPING) continue;
      if (b.velocity.lengthSquared() > 0.01 || b.angularVelocity.lengthSquared() > 0.03) return false;
    }
    return true;
  }

  // 미세 떨림(서로 기대거나 쌓인 주사위)까지 고려한 정지 판정: 0.125초 간격 위치·회전 변화량으로 판단
  resetQuiet() { this._qs = 0; this._quiet = 0; for (const b of this.dice.values()) b._lp = null; }
  quietCheck() {
    this._qs = (this._qs || 0) + 1;
    if (this._qs % 15) return false;
    let move = 0;
    for (const b of this.dice.values()) {
      const P = b.position, Q = b.quaternion;
      if (b.st.out && P.y < this.board.minTop - 0.3) { b._lp = null; continue; } // 바닥에 떨어진 주사위는 점수와 무관
      const l = b._lp;
      if (l) {
        const d = Math.hypot(P.x - l[0], P.y - l[1], P.z - l[2]);
        const dq = 1 - Math.abs(Q.x * l[3] + Q.y * l[4] + Q.z * l[5] + Q.w * l[6]);
        move = Math.max(move, d, dq * 40);
      } else move = 1;
      b._lp = [P.x, P.y, P.z, Q.x, Q.y, Q.z, Q.w];
    }
    this._quiet = move < 0.012 ? (this._quiet || 0) + 1 : 0;
    return this._quiet >= 2;
  }

  forceStop() { for (const b of this.dice.values()) { b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); b.sleep(); } }

  // 기울어져 걸친 주사위는 살짝 흔들어 다시 안착
  nudgeCocked(rand) {
    let n = 0;
    for (const b of this.dice.values()) {
      if (b.st.out) continue;
      const f = topFace(b.quaternion);
      if (f.dot < 0.92) {
        b.wakeUp();
        b.velocity.set((rand() - 0.5) * 1.2, 2.4, (rand() - 0.5) * 1.2);
        b.angularVelocity.set((rand() - 0.5) * 6, (rand() - 0.5) * 2, (rand() - 0.5) * 6);
        n++;
        this.resetQuiet();
      }
    }
    return n;
  }

  // 정지 후 결과 판정
  evaluate() {
    const res = {};
    for (const [id, b] of this.dice) {
      const p = b.position;
      // 탈락 여부는 '최종 위치'로만 판정 (가장자리에서 튀었다가 보드로 돌아온 주사위는 살아있음)
      let out = p.y < this.board.minTop - 0.1;
      let mult = 0, zone = 'out';
      if (!out) {
        const z = zoneAt(this.board, p.x, p.y - HALF + 0.08, p.z);
        if (!z) out = true; else { mult = z.mult; zone = z.zone; }
      }
      b.st.out = out; if (!out) b.st.fell = false;
      const f = topFace(b.quaternion);
      res[id] = { value: f.value, mult: out ? 0 : mult, zone, out, owner: b.owner, points: out ? 0 : f.value * mult };
    }
    return res;
  }

  // ── 궤적 기록 (온라인 재생용) ──
  startRecording() { this.recorder = { frames: [], events: [], last: new Map(), start: this.stepIndex }; this.recordFrame(); }
  recordFrame() {
    const r = this.recorder, f = [this.stepIndex - r.start];
    for (const [id, b] of this.dice) {
      const v = [b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w].map((n, i) => Math.round(n * (i < 3 ? 1000 : 10000)));
      const prev = r.last.get(id);
      if (prev && prev.every((n, i) => n === v[i])) continue;
      r.last.set(id, v);
      f.push(id, ...v);
    }
    if (f.length > 1 || r.frames.length === 0) r.frames.push(f);
  }
  stopRecording() {
    const r = this.recorder; this.recorder = null;
    if (!r) return null;
    this.recordFrameFinal(r);
    return {
      frames: r.frames.map(f => f.join(',')).join(';'),
      events: r.events.map(e => [e.t - r.start, e.type, e.id, e.v, e.x].join(',')).join(';'),
      steps: this.stepIndex - r.start,
    };
  }
  recordFrameFinal(r) {
    const f = [this.stepIndex - r.start];
    for (const [id, b] of this.dice) {
      const v = [b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w].map((n, i) => Math.round(n * (i < 3 ? 1000 : 10000)));
      f.push(id, ...v);
    }
    r.frames.push(f);
  }
}

export function parseTrajectory(rec) {
  const frames = rec.frames.split(';').map(s => {
    const a = s.split(',');
    const t = +a[0], dice = [];
    for (let i = 1; i < a.length; i += 8) dice.push({ id: a[i], x: a[i + 1] / 1000, y: a[i + 2] / 1000, z: a[i + 3] / 1000, qx: a[i + 4] / 10000, qy: a[i + 5] / 10000, qz: a[i + 6] / 10000, qw: a[i + 7] / 10000 });
    return { t, dice };
  });
  const events = rec.events ? rec.events.split(';').filter(Boolean).map(s => { const a = s.split(','); return { t: +a[0], type: a[1], id: a[2], v: +a[3], x: +a[4] }; }) : [];
  return { frames, events, steps: rec.steps };
}

// 결정적 난수 (시드)
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// 출발대 위에 평평하게 놓인 주사위 자세 (무작위 윗면 + 무작위 방향)
export function flatQuat(rand) {
  const ups = [[0, 0, 0], [Math.PI / 2, 0, 0], [-Math.PI / 2, 0, 0], [Math.PI, 0, 0], [0, 0, Math.PI / 2], [0, 0, -Math.PI / 2]];
  const e = ups[Math.floor(rand() * 6) % 6];
  const q1 = new CANNON.Quaternion(); q1.setFromEuler(e[0], e[1], e[2]);
  const q2 = new CANNON.Quaternion(); q2.setFromEuler(0, rand() * Math.PI * 2, 0);
  const q = q2.mult(q1);
  return [q.x, q.y, q.z, q.w];
}

export function randomQuat(rand) {
  const u1 = rand(), u2 = rand() * Math.PI * 2, u3 = rand() * Math.PI * 2;
  const a = Math.sqrt(1 - u1), b = Math.sqrt(u1);
  return [a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3), b * Math.cos(u3)];
}
