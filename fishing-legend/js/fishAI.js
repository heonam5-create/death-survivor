/* FISHING LEGEND — 물고기 AI (자유 유영 + 미끼 접근 + 전투 행동 패턴) */
FL.FishAI = (function () {
  const D = FL.DATA;
  const JUMPERS = { bass: 1, mullet: 1, sailfish: 1, bluemarlin: 1, mahimahi: 1, salmon: 1, tuna: 1, goldsail: 1, trout: 1, snakehead: 1, barracuda: 1, golddragon: 1 };

  // 전투 행동 정의: f=힘 배율, s=속도 배율, tele=예고 동작(타이밍 액션)
  const BEH = {
    rest: { name: '휴식', f: 0.22, s: 0.15, dur: [1.2, 2.4] },
    run: { name: '좌우 도주', f: 1.0, s: 1.0, dur: [1.4, 2.8] },
    dive: { name: '급강하', f: 1.15, s: 0.9, dur: [1.2, 2.4] },
    circle: { name: '원형 회전', f: 0.85, s: 1.0, dur: [2.0, 3.4], tele: 'counter' },
    burst: { name: '순간 가속', f: 1.8, s: 2.3, dur: [0.6, 1.0], tele: 'release' },
    long: { name: '긴 저항', f: 1.3, s: 0.5, dur: [3.0, 5.0] },
    turn: { name: '방향 전환', f: 1.45, s: 1.6, dur: [0.7, 1.1], tele: 'counter' },
    last: { name: '마지막 탈출', f: 1.95, s: 1.7, dur: [2.2, 2.8], tele: 'focus' },
  };
  const TELE_TEXT = { release: '강한 몸부림 직전! 줄 풀기', counter: '회전 직전! 대응', focus: '마지막 저항! 집중', reel: '지쳤다! 릴 회수', jump: '물고기가 점프한다! 대응' };
  const ACT_LABEL = { release: '줄 풀기', counter: '대응', focus: '집중', reel: '릴 회수', jump: '점프 대응', strike: '챔질!', lock: '줄 고정', unlock: '고정 해제' };

  let uidc = 0;
  class Fish {
    constructor(scene, sp, inst, side, depth) {
      this.id = ++uidc;
      this.scene = scene; this.sp = sp; this.inst = inst;
      const sizeT = Math.max(0, Math.min(1.6, (inst.l - sp.len[0]) / (sp.len[1] - sp.len[0])));
      this.L = Math.round(sp.sprite * (0.66 + 0.4 * Math.min(1, sizeT)) * (inst.v === 'giant' ? 1.25 : 1));
      this.depth = depth;
      this.x = side > 0 ? -this.L : scene.W + this.L;
      this.y = scene.depthY(depth);
      this.dir = side; this.face = side;
      this.vx = 0; this.vy = 0;
      this.state = 'wander'; this.t = 0; this.tx = this.x; this.ty = this.y;
      this.phase = Math.random() * 6; this.anim = 1;
      this.base = (6 + sp.speed * 7) * (0.8 + Math.random() * 0.3);
      this.angle = 0; this.flash = 0; this.alpha = 1; this.dead = false;
      this.nibbles = 0; this.interestCD = 1 + Math.random() * 2;
      this.newTarget();
    }
    newTarget() {
      const s = this.scene, sp = this.sp;
      const d0 = Math.max(0.4, sp.depth[0]), d1 = Math.min(s.maxDepth - 0.4, sp.depth[1]);
      this.tx = this.dir > 0 ? this.x + 40 + Math.random() * 90 : this.x - 40 - Math.random() * 90;
      if (Math.random() < 0.25) { this.dir *= -1; this.tx = this.x + this.dir * (30 + Math.random() * 60); }
      const dd = Math.max(d0, Math.min(d1, this.depth + (Math.random() - 0.5) * 3));
      this.ty = s.depthY(dd);
      this.t = 1.5 + Math.random() * 2.5;
    }
    mouth() { const spr = this.sprite(0), d = (spr.mouthX - spr.ax) * this.face; return { x: this.x + d * Math.cos(this.angle), y: this.y + d * Math.sin(this.angle) }; }
    sprite(fr) { return FL.Pix.fishSprite(this.sp, this.inst.v, this.L, fr); }
    steer(tx, ty, speed, dt, k) {
      const dx = tx - this.x, dy = ty - this.y;
      if (Math.abs(dx) > 2) this.dir = dx > 0 ? 1 : -1;
      const want = Math.sign(dx) * Math.min(speed, Math.abs(dx) * 2);
      this.vx += (want - this.vx) * Math.min(1, dt * (k || 2));
      this.vy += (Math.max(-speed * 0.5, Math.min(speed * 0.5, dy * 1.5)) - this.vy) * Math.min(1, dt * 2);
    }
    update(dt) {
      const s = this.scene;
      this.t -= dt;
      switch (this.state) {
        case 'wander': {
          this.steer(this.tx, this.ty, this.base, dt);
          if (this.t <= 0 || Math.abs(this.tx - this.x) < 4) {
            const r = Math.random();
            if (r < 0.18) { this.state = 'dash'; this.t = 0.5 + Math.random() * 0.4; }
            else if (r < 0.36) { this.state = 'stop'; this.t = 0.8 + Math.random() * 1.6; }
            else this.newTarget();
          }
          this.interestCD -= dt;
          if (this.interestCD <= 0) { this.interestCD = 0.6; this.checkBait(); }
          break;
        }
        case 'dash': this.vx += (this.dir * this.base * 2.8 - this.vx) * Math.min(1, dt * 6); this.vy *= 0.9; this.anim = 2.5; if (this.t <= 0) { this.state = 'wander'; this.newTarget(); } break;
        case 'stop': this.vx *= Math.pow(0.02, dt); this.vy *= Math.pow(0.05, dt); this.anim = 0.4; if (this.t <= 0) { this.state = 'wander'; this.newTarget(); } break;
        case 'approach': {
          const h = s.hookPos(); const m = this.mouth();
          const tx = this.x + (h.x - m.x) - this.dir * 3, ty = this.y + (h.y - m.y);
          const dist = Math.hypot(h.x - m.x, h.y - m.y);
          this.steer(tx, ty, this.base * (dist > 30 ? 1.1 : 0.5), dt, 3);
          if (dist < 4) { this.state = 'nibble'; this.nibbles = 1 + Math.floor(Math.random() * 3 * (1 - this.sp.rarity * 0.12)); this.t = 0.5; this.nibblePh = 0; }
          if (!s.baitAvailable() || this.t < -12) this.loseInterest();
          break;
        }
        case 'nibble': {
          const h = s.hookPos();
          this.nibblePh += dt * 7;
          const off = (Math.sin(this.nibblePh) * 0.5 + 0.5) * 5;
          const m = this.mouth();
          this.x += (h.x - m.x - this.face * off) * Math.min(1, dt * 10); this.y += (h.y - m.y) * Math.min(1, dt * 10);
          this.vx = 0; this.vy = 0; this.anim = 1.5;
          if (this.t <= 0) {
            if (this.nibbles > 0) { this.nibbles--; this.t = 0.45 + Math.random() * 0.6; s.onNibble(this); }
            else { this.state = 'biting'; s.onBite(this); }
          }
          if (!s.baitAvailable()) this.loseInterest();
          break;
        }
        case 'biting': {
          const h = s.hookPos(); const m = this.mouth();
          this.x += (h.x - m.x) * Math.min(1, dt * 14); this.y += (h.y - m.y) * Math.min(1, dt * 14);
          this.angle = Math.sin(performance.now() / 50) * 0.12; this.anim = 3; this.vx = this.vy = 0;
          break;
        }
        case 'flee': this.vx += (this.dir * this.base * 3.5 - this.vx) * Math.min(1, dt * 5); this.vy += (-2 - this.vy) * dt; this.anim = 3; if (this.x < -this.L * 2 || this.x > s.W + this.L * 2) this.dead = true; break;
        case 'hooked': return; // 전투 중에는 Fishing 모듈이 위치를 제어
        case 'leave': this.steer(this.dir > 0 ? s.W + 200 : -200, this.y, this.base, dt); if (this.x < -this.L * 2 || this.x > s.W + this.L * 2) this.dead = true; break;
      }
      this.x += this.vx * dt; this.y += this.vy * dt;
      const yMin = s.surfaceY + 3, yMax = s.depthY(s.maxDepth) - 2;
      if (this.y < yMin) { this.y = yMin; this.vy = Math.abs(this.vy); }
      if (this.y > yMax) { this.y = yMax; this.vy = -Math.abs(this.vy); }
      this.depth = s.yDepth(this.y);
      if (this.state !== 'biting') this.angle += (Math.max(-0.5, Math.min(0.5, this.vy / (Math.abs(this.vx) + 6))) * this.face - this.angle) * Math.min(1, dt * 4);
      this.face += (this.dir - this.face) * Math.min(1, dt * 7);
      this.phase += dt * (4 + Math.abs(this.vx) * 0.25) * this.anim;
      if (this.state === 'wander') this.anim += (1 - this.anim) * dt * 2;
      if (this.flash > 0) this.flash -= dt;
      if (this.state === 'wander' && (this.x < -this.L * 3 || this.x > s.W + this.L * 3)) this.dead = true;
    }
    checkBait() {
      const s = this.scene; if (!s.canAttract(this)) return;
      const h = s.hookPos(); const m = this.mouth();
      const d = Math.hypot(h.x - m.x, h.y - m.y);
      const hd = s.hookDepth;
      if (hd < this.sp.depth[0] - 1.5 || hd > this.sp.depth[1] + 1.5) return;
      const notice = 70 + 30 * this.sp.speed;
      if (d > notice) return;
      const aff = FL.World.baitAffinity(this.sp, FL.S.currentBait);
      const p = 0.55 * aff * s.biteMult;
      if (Math.random() < p) { this.state = 'approach'; this.t = 0; s.approacher = this; }
    }
    loseInterest() { if (this.scene.approacher === this) this.scene.approacher = null; this.state = 'leave'; }
    flee() { if (this.scene.approacher === this) this.scene.approacher = null; this.state = 'flee'; const h = this.scene.hookPos(); this.dir = this.x < h.x ? -1 : 1; }
    draw(g, camY, extra) {
      const fr = Math.floor(this.phase) % 6;
      const spr = this.sprite(fr);
      const sx = Math.round(this.x), sy = Math.round(this.y - camY);
      if (sy < -spr.height || sy > this.scene.H + spr.height) return;
      g.save();
      g.translate(sx, sy); g.rotate(this.angle); g.scale(Math.abs(this.face) < 0.12 ? 0.12 * Math.sign(this.face || 1) : this.face, 1);
      g.globalAlpha = this.alpha;
      if (spr.glow || this.inst.r >= 4) {
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.18 + Math.sin(performance.now() / 300) * 0.08;
        g.drawImage(spr, -spr.ax - 1, -spr.ay); g.drawImage(spr, -spr.ax + 1, -spr.ay); g.drawImage(spr, -spr.ax, -spr.ay - 1); g.drawImage(spr, -spr.ax, -spr.ay + 1);
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = this.alpha;
      }
      g.drawImage(spr, -spr.ax, -spr.ay);
      if (this.flash > 0 && Math.floor(this.flash * 12) % 2 === 0) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.6; g.drawImage(spr, -spr.ax, -spr.ay); }
      g.restore();
    }
  }

  // ───── 전투 행동 선택 ─────
  function aggression(fish) { const sp = fish.sp; return Math.min(1.2, sp.escape + Math.max(0, fish.sizeK - 1) * 0.25 + sp.rarity * 0.05); }
  function nextBehavior(fight) {
    const fish = fight.fish, sp = fish.sp, a = aggression(fish);
    const w = {};
    for (const k in sp.pat) w[k] = sp.pat[k];
    w.rest = (w.rest || 0.5) * (1.5 - a * 0.8) * (1 + (1 - fight.S) * 2.2);
    ['burst', 'turn', 'circle'].forEach(k => { if (w[k]) w[k] *= 0.5 + a; });
    if (fight.prev && w[fight.prev] && fight.prev !== 'rest') w[fight.prev] *= 0.4;
    // 체력이 떨어지고 가까워지면 마지막 탈출
    if (!fight.lastDone && fight.S < 0.22 && (fight.D < fight.startD * 0.45 || fight.D < 6) && sp.force >= 5) { fight.lastDone = true; return make('last', fight); }
    let tot = 0; for (const k in w) tot += w[k];
    let r = Math.random() * tot;
    for (const k in w) { r -= w[k]; if (r <= 0) return make(k, fight); }
    return make('rest', fight);
  }
  function make(type, fight) {
    const b = BEH[type], fish = fight.fish;
    const dur = b.dur[0] + Math.random() * (b.dur[1] - b.dur[0]);
    const o = { type, t: dur, dur, f: b.f, s: b.s, dirX: Math.random() < 0.5 ? -1 : 1, ang: Math.random() * Math.PI * 2 };
    // 작은 물고기는 예고 동작이 없거나 짧다
    if (b.tele && (fish.sp.force >= 5 || fish.sp.rarity >= 2)) o.tele = b.tele;
    if (type === 'turn') o.dirX = -Math.sign(fight.mx || 1);
    return o;
  }
  // 행동에 따른 유영 벡터 (m/s)
  function swimVector(fight, beh, dt) {
    const fish = fight.fish, spd = (1.2 + fish.sp.speed * 1.6) * beh.s;
    const rx = fight.mx / (fight.D || 1), ry = fight.my / (fight.D || 1);
    switch (beh.type) {
      case 'rest': return [Math.sin(performance.now() / 600) * 0.2, 0.05];
      case 'run': return [beh.dirX * spd, (Math.random() - 0.5) * 0.4];
      case 'dive': return [beh.dirX * spd * 0.25, spd];
      case 'circle': beh.ang += dt * 2.2; return [Math.cos(beh.ang) * spd, Math.sin(beh.ang) * spd * 0.8];
      case 'burst': return [beh.dirX * spd * 0.8 + rx * spd * 0.5, ry * spd * 0.4 + (Math.random() - 0.5)];
      case 'long': return [rx * spd + beh.dirX * 0.3, ry * spd];
      case 'turn': return [beh.dirX * spd, 0];
      case 'last': return [rx * spd + beh.dirX * spd * 0.5, ry * spd + 0.4];
    }
    return [0, 0];
  }
  return { Fish, BEH, TELE_TEXT, ACT_LABEL, JUMPERS, nextBehavior, swimVector, aggression };
})();
