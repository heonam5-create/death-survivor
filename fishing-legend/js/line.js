/* FISHING LEGEND — 낚싯줄 물리(Verlet 로프)와 단일 경로 렌더링
   - 줄은 마디(node)로 이루어진 로프이며 시작점은 낚싯대 끝, 끝점은 찌·미끼·물고기 입에 매 프레임 고정됩니다.
   - 공기 중에서는 중력으로 처지고, 물속에서는 저항이 커서 물고기가 움직이면 그 방향으로 휘어집니다.
   - 줄 길이(= 장력)가 짧으면 팽팽한 직선, 길면 처진 곡선이 됩니다.
   - 렌더링은 고해상도 오버레이 캔버스에 매끄러운 곡선 경로 1개(stroke 1회)로 그립니다. */
FL.Line = (function () {
  class Rope {
    constructor(n) {
      this.n = n; this.x = new Float32Array(n); this.y = new Float32Array(n);
      this.px = new Float32Array(n); this.py = new Float32Array(n);
      this.ok = false; this.free = false; this.len = 0;
    }
    place(ax, ay, bx, by, sag) {
      const n = this.n;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        this.x[i] = this.px[i] = ax + (bx - ax) * t;
        this.y[i] = this.py[i] = ay + (by - ay) * t + Math.sin(t * Math.PI) * (sag || 0);
      }
      this.ok = true;
    }
    // A: 고정 시작점, B: 고정 끝점(free 이면 무시), len: 줄 전체 길이(px)
    step(dt, ax, ay, bx, by, len, o) {
      const n = this.n; o = o || {};
      if (!this.ok) this.place(ax, ay, bx, by, 0);
      this.len = len;
      const surf = o.surface, jit = o.jitter || 0, wind = (o.wind || 0) * (0.7 + 0.3 * Math.sin(performance.now() / 700));
      const dA = Math.pow(0.985, dt * 60), dW = Math.pow(0.80, dt * 60);
      const last = this.free ? n : n - 1;
      for (let i = 1; i < last; i++) {
        const w = this.y[i] > surf;
        const damp = w ? dW : dA, g = w ? 30 : 330;
        const vx = (this.x[i] - this.px[i]) * damp, vy = (this.y[i] - this.py[i]) * damp;
        this.px[i] = this.x[i]; this.py[i] = this.y[i];
        this.x[i] += vx + (w ? -wind * 4 : -wind * 60) * dt * dt; this.y[i] += vy + g * dt * dt;
        if (jit && i < n - 1) { this.x[i] += (Math.random() - 0.5) * jit; this.y[i] += (Math.random() - 0.5) * jit * 0.4; }
      }
      const seg = len / (n - 1);
      const it = n > 20 ? 36 : 24;
      for (let k = 0; k < it; k++) {
        this.x[0] = ax; this.y[0] = ay;
        if (!this.free) { this.x[n - 1] = bx; this.y[n - 1] = by; }
        for (let i = 0; i < n - 1; i++) {
          const dx = this.x[i + 1] - this.x[i], dy = this.y[i + 1] - this.y[i];
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d <= seg || d === 0) continue;   // 줄은 늘어나지 않고 처질 수만 있다
          let w0 = i === 0 ? 0 : 1, w1 = (i + 1 === n - 1 && !this.free) ? 0 : 1;
          const s = w0 + w1; if (!s) continue; w0 /= s; w1 /= s;
          const c = (d - seg) / d;
          this.x[i] += dx * c * w0; this.y[i] += dy * c * w0;
          this.x[i + 1] -= dx * c * w1; this.y[i + 1] -= dy * c * w1;
        }
      }
      this.x[0] = ax; this.y[0] = ay;
      if (!this.free) { this.x[n - 1] = bx; this.y[n - 1] = by; }
    }
    // 매 렌더 프레임에 끝점을 정확히 다시 고정 (물리 스텝과 렌더 사이의 오차 제거)
    pin(ax, ay, bx, by) { this.x[0] = ax; this.y[0] = ay; if (!this.free && bx != null) { this.x[this.n - 1] = bx; this.y[this.n - 1] = by; } }
    end() { return { x: this.x[this.n - 1], y: this.y[this.n - 1] }; }
    kick(vx, vy) { const n = this.n; for (let i = 1; i < n; i++) { const k = i / (n - 1); this.px[i] = this.x[i] - vx * k; this.py[i] = this.y[i] - vy * k; } }
    // 수면을 통과하는 지점의 x 좌표
    crossing(surf) {
      for (let i = 0; i < this.n - 1; i++) {
        const a = this.y[i] - surf, b = this.y[i + 1] - surf;
        if ((a <= 0 && b > 0) || (a > 0 && b <= 0)) { const t = a / (a - b); return this.x[i] + (this.x[i + 1] - this.x[i]) * t; }
      }
      return null;
    }
  }

  // 여러 로프 조각(찌로 이어진 위·아래 구간)을 하나의 경로로 그린다
  function draw(ctx, ropes, cy, color, width, jit) {
    jit = jit || 0;
    ctx.beginPath();
    for (const r of ropes) {
      if (!r || !r.ok) continue;
      const n = r.n;
      ctx.moveTo(r.x[0], r.y[0] - cy);
      // 떨림(입질·고장력)은 화면에만 적용 → 물리 상태에 에너지가 쌓이지 않는다
      const jx = i => (i > 0 && i < n - 1 && jit) ? (Math.random() - 0.5) * jit * Math.sin(i / (n - 1) * Math.PI) : 0;
      for (let i = 1; i < n - 1; i++) {
        const x1 = r.x[i] + jx(i), x2 = r.x[i + 1] + jx(i + 1);
        const mx = (x1 + x2) / 2, my = (r.y[i] + r.y[i + 1]) / 2 - cy;
        ctx.quadraticCurveTo(x1, r.y[i] - cy, mx, my);
      }
      ctx.lineTo(r.x[n - 1], r.y[n - 1] - cy);
    }
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.stroke();
  }
  return { Rope, draw };
})();
