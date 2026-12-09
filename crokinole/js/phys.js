// ===== 크로키놀 2D 물리 + 규칙 (렌더링과 무관, AI·온라인 공용) =====
// 단위: cm. 실제 규격(NCA) 기준: 경기면 지름 66cm, 15선 지름 8", 10선 16", 5선(발사선) 24".
'use strict';
var CK = {
  R_PLAY: 33.0,          // 경기면 반지름
  R5: 30.48,             // 발사선(5점 외곽선)
  R10: 20.32,            // 10점 / 5점 경계
  R15: 10.16,            // 15점 / 10점 경계 = 기둥 원
  HOLE: 1.75,            // 20점 구멍 반지름
  DISC: 1.59,            // 원반 반지름 (지름 3.18cm)
  DISC_H: 0.9,           // 원반 두께
  PEG_R: 0.8,            // 기둥 반지름 (충돌 판정 = 외형 반지름)
  PEG_H: 1.3,            // 기둥 높이
  PEG_RING: 10.16,       // 기둥이 놓이는 원
  N_PEG: 8,
  VMAX: 135,             // 최대 발사 속도 cm/s
  FRIC_A: 52,            // 일정 감속 (cm/s²)
  FRIC_B: 0.34,          // 속도 비례 감속 (1/s)
  E_DISC: 0.9,           // 원반끼리 반발계수
  E_PEG: 0.72,           // 기둥 반발계수
  DT: 1 / 240            // 고정 물리 스텝
};
CK.PEGS = (function () {
  var a = [];
  for (var k = 0; k < CK.N_PEG; k++) {
    var t = (22.5 + 45 * k) * Math.PI / 180;
    a.push({ x: CK.PEG_RING * Math.cos(t), y: CK.PEG_RING * Math.sin(t) });
  }
  return a;
})();

// 좌석의 발사 가능 각도 범위(도) — 좌석 각도는 모드(modes.js)가 정한다
function seatArc(mode, seat) {
  var c = mode.seatAng[seat];
  return { c: c, lo: c - 45 + 4.2, hi: c + 45 - 4.2 };
}
function arcPos(deg) { var t = deg * Math.PI / 180; return { x: CK.R5 * Math.cos(t), y: CK.R5 * Math.sin(t) }; }

// ---- 시뮬레이터 ----
// discs: [{x,y,o}] (보드 위 원반), shot: {x,y,vx,vy,o}
function Sim(discs, shot, isOpp) {
  this.isOpp = isOpp || function (a, b) { return a !== b; };
  this.d = [];
  for (var i = 0; i < discs.length; i++) this.d.push({ x: discs[i].x, y: discs[i].y, vx: 0, vy: 0, o: discs[i].o, st: 0, chain: false, idx: i });
  this.shotIdx = this.d.length;
  this.d.push({ x: shot.x, y: shot.y, vx: shot.vx, vy: shot.vy, o: shot.o, st: 0, chain: true, idx: -1 });
  this.t = 0; this.acc = 0; this.done = false;
  this.hitOpp = false;          // 발사 원반의 연쇄가 상대 원반에 닿았는가
  this.events = [];             // 이번 프레임 이벤트(렌더링용)
  this.moving = true;
}
// st: 0 보드 위, 1 20점 구멍, 2 도랑(탈락)
Sim.prototype.step = function () {
  var d = this.d, n = d.length, dt = CK.DT, i, j, a, b, any = false;
  for (i = 0; i < n; i++) {
    a = d[i]; if (a.st) continue;
    var sp = Math.sqrt(a.vx * a.vx + a.vy * a.vy);
    if (sp > 0) {
      var dec = (CK.FRIC_A + CK.FRIC_B * sp) * dt, ns = sp - dec;
      if (ns <= 0.35) { a.vx = 0; a.vy = 0; }
      else { var k = ns / sp; a.vx *= k; a.vy *= k; a.x += a.vx * dt; a.y += a.vy * dt; any = true; }
    }
    var r = Math.sqrt(a.x * a.x + a.y * a.y);
    var spd = Math.sqrt(a.vx * a.vx + a.vy * a.vy);
    // 20점 구멍: 중심이 거의 구멍 위에서 느려지면 떨어진다
    if ((r < 0.95 && spd < 38) || (r < 0.4 && spd < 85)) {
      a.st = 1; a.vx = a.vy = 0; this.events.push({ t: 'hole', i: i });
      continue;
    }
    // 도랑: 원반 중심이 경기면 가장자리를 넘으면 떨어진다
    if (r > CK.R_PLAY - CK.DISC * 0.15) {
      a.st = 2; this.events.push({ t: 'ditch', i: i, x: a.x, y: a.y, vx: a.vx, vy: a.vy });
      a.vx = a.vy = 0; continue;
    }
  }
  // 원반-기둥 (고정 원형 충돌)
  var rr = CK.DISC + CK.PEG_R;
  for (i = 0; i < n; i++) {
    a = d[i]; if (a.st) continue;
    for (j = 0; j < CK.N_PEG; j++) {
      var p = CK.PEGS[j], dx = a.x - p.x, dy = a.y - p.y, q = dx * dx + dy * dy;
      if (q < rr * rr && q > 1e-9) {
        var L = Math.sqrt(q), nx = dx / L, ny = dy / L;
        a.x = p.x + nx * rr; a.y = p.y + ny * rr;
        var vn = a.vx * nx + a.vy * ny;
        if (vn < 0) {
          var J = -(1 + CK.E_PEG) * vn;
          a.vx += J * nx; a.vy += J * ny;
          this.events.push({ t: 'peg', i: i, j: j, J: J, nx: nx, ny: ny });
        }
      }
    }
  }
  // 원반-원반 (같은 질량, 탄성 충돌)
  var R2 = CK.DISC * 2;
  for (i = 0; i < n; i++) {
    a = d[i]; if (a.st) continue;
    for (j = i + 1; j < n; j++) {
      b = d[j]; if (b.st) continue;
      var ex = b.x - a.x, ey = b.y - a.y, qq = ex * ex + ey * ey;
      if (qq < R2 * R2 && qq > 1e-9) {
        var LL = Math.sqrt(qq), mx = ex / LL, my = ey / LL, ov = (R2 - LL) / 2;
        a.x -= mx * ov; a.y -= my * ov; b.x += mx * ov; b.y += my * ov;
        var rv = (b.vx - a.vx) * mx + (b.vy - a.vy) * my;
        if (rv < 0) {
          var JJ = -(1 + CK.E_DISC) * rv / 2;
          a.vx -= JJ * mx; a.vy -= JJ * my; b.vx += JJ * mx; b.vy += JJ * my;
          var tv = (b.vx - a.vx) * -my + (b.vy - a.vy) * mx;
          this.events.push({ t: 'hit', i: i, j: j, J: JJ, nx: mx, ny: my, tv: tv });
          // 발사 원반에서 시작된 연쇄 충돌이 상대 원반에 닿으면 유효(직접·간접 모두)
          if (a.chain || b.chain) {
            var me = d[this.shotIdx].o;
            if (a.chain && !b.chain) b.chain = true;
            else if (b.chain && !a.chain) a.chain = true;
            if (this.isOpp(me, a.o) || this.isOpp(me, b.o)) this.hitOpp = true;
          }
        }
        any = true;
      }
    }
  }
  this.t += dt;
  this.moving = any;
  if (!any || this.t > 25) this.done = true;
};
// 실시간 진행 (렌더 프레임용)
Sim.prototype.advance = function (sec) {
  this.events = [];
  this.acc += Math.min(sec, 0.1);
  while (this.acc >= CK.DT && !this.done) { this.step(); this.acc -= CK.DT; }
  return this.events;
};
Sim.prototype.runAll = function () { while (!this.done) { this.events.length = 0; this.step(); } return this; };

// ---- 점수 ----
function discScore(x, y) {
  var r = Math.sqrt(x * x + y * y);
  if (r + CK.DISC <= CK.R15) return 15;   // 선에 닿으면 낮은 점수
  if (r + CK.DISC <= CK.R10) return 10;
  if (r - CK.DISC < CK.R5) return 5;
  return 0;
}

// ---- 규칙 적용: 시뮬 결과를 상태에 반영 ----
// 반환: {board, twenty(이번 샷으로 얻은 20점 개수 by owner), foul: 문자열|null, removed:[idx...]}
function resolveShot(mode, boardBefore, shooter, sim) {
  var d = sim.d, shot = d[sim.shotIdx];
  var oppBefore = boardBefore.some(function (b) { return isOpp(mode, shooter, b.o); });
  var foul = null, remove = {};
  if (oppBefore) {
    if (!sim.hitOpp) {
      foul = '상대 원반을 맞히지 못했어요 — 발사한 원반과 건드린 내 원반이 빠집니다';
      for (var i = 0; i < d.length; i++) if (d[i].chain && d[i].o === shooter) remove[i] = 1;
    }
  } else {
    var r = Math.sqrt(shot.x * shot.x + shot.y * shot.y);
    if (mode.freeShotRule === 'in15' && shot.st === 0 && r - CK.DISC > CK.R15) { foul = '보드에 상대 원반이 없으면 15점 원 안(선에 닿기 포함)에 들어가야 해요'; remove[sim.shotIdx] = 1; }
  }
  var board = [], twenty = zeros(mode.players), holeList = [], ditchList = [];
  for (var k = 0; k < d.length; k++) {
    var a = d[k];
    if (a.st === 1) { if (!remove[k]) { twenty[a.o]++; holeList.push(k); } continue; }
    if (a.st === 2) { ditchList.push(k); continue; }
    if (remove[k]) continue;
    var rr = Math.sqrt(a.x * a.x + a.y * a.y);
    if (rr - CK.DISC >= CK.R5) { ditchList.push(k); continue; } // 발사선 밖에 완전히 남은 원반 제거
    board.push({ x: +a.x.toFixed(3), y: +a.y.toFixed(3), o: a.o });
  }
  return { board: board, twenty: twenty, foul: foul, remove: remove, hole: holeList, ditch: ditchList, valid: !foul };
}
function zeros(n) { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }
function boardScores(board, n) {
  var s = zeros(n || 3);
  for (var i = 0; i < board.length; i++) s[board[i].o] += discScore(board[i].x, board[i].y);
  return s;
}
// 발사 위치가 다른 원반과 겹치는지
function placeBlocked(board, x, y) {
  for (var i = 0; i < board.length; i++) {
    var dx = board[i].x - x, dy = board[i].y - y;
    if (dx * dx + dy * dy < (CK.DISC * 2) * (CK.DISC * 2)) return true;
  }
  return false;
}
