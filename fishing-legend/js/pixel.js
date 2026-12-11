/* FISHING LEGEND — 픽셀아트 스프라이트 생성 엔진
   모든 그래픽은 런타임에 픽셀 단위로 생성됩니다(외부 이미지 불필요). */
FL.Pix = (function () {
  const cache = new Map();

  // ───── 색상 유틸 ─────
  function hex(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(a, b, t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function shade(c, f) { if (f > 1) return mix(c, [255, 255, 255], f - 1); return [c[0] * f, c[1] * f, c[2] * f]; }
  function css(c, a) { return a == null ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; }
  function hash(x, y, s) { let h = (x | 0) * 374761393 + (y | 0) * 668265263 + (s | 0) * 1442695041; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, s, oct) { let t = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < (oct || 3); i++) { t += vnoise(x * f, y * f, s + i * 17) * a; n += a; a *= 0.5; f *= 2; } return t / n; }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function bayer(x, y) { return BAYER[(y & 3) * 4 + (x & 3)] / 16; }
  // 디더링 + 포스터라이즈: 픽셀아트 질감의 핵심
  function quant(c, x, y, step) { step = step || 10; const d = (bayer(x, y) - 0.5) * step; return [Math.round((c[0] + d) / step) * step, Math.round((c[1] + d) / step) * step, Math.round((c[2] + d) / step) * step]; }

  // ───── 픽셀 버퍼 ─────
  class Buf {
    constructor(w, h) { this.w = w | 0; this.h = h | 0; this.d = new Uint8ClampedArray(this.w * this.h * 4); }
    set(x, y, c, a) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = (y * this.w + x) * 4; this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = a == null ? 255 : a; }
    blend(x, y, c, a) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = (y * this.w + x) * 4, d = this.d; const ea = d[i + 3] / 255; if (ea === 0) { this.set(x, y, c, a * 255); return; } d[i] += (c[0] - d[i]) * a; d[i + 1] += (c[1] - d[i + 1]) * a; d[i + 2] += (c[2] - d[i + 2]) * a; d[i + 3] = Math.max(d[i + 3], a * 255); }
    get(x, y) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null; const i = (y * this.w + x) * 4; return [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]]; }
    a(x, y) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0; return this.d[(y * this.w + x) * 4 + 3]; }
    rect(x, y, w, h, c, a) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, a); }
    circle(cx, cy, r, c, a) { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) this.set(cx + x, cy + y, c, a); }
    line(x0, y0, x1, y1, c, a) { x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0; const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy; for (let n = 0; n < 2000; n++) { this.set(x0, y0, c, a); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } } }
    outline(f, only) {
      const w = this.w, h = this.h, src = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) src[i] = this.d[i * 4 + 3] > 40 ? 1 : 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!src[y * w + x]) continue;
        const e = (x === 0 || !src[y * w + x - 1]) || (x === w - 1 || !src[y * w + x + 1]) || (y === 0 || !src[(y - 1) * w + x]) || (y === h - 1 || !src[(y + 1) * w + x]);
        if (e) { const i = (y * w + x) * 4; const c = only || [this.d[i] * f, this.d[i + 1] * f, this.d[i + 2] * f]; this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = 255; }
      }
    }
    canvas() { const c = document.createElement('canvas'); c.width = this.w; c.height = this.h; const g = c.getContext('2d'); const im = g.createImageData(this.w, this.h); im.data.set(this.d); g.putImageData(im, 0, 0); return c; }
  }

  // ───── 물고기 체형 정의 ─────
  const SHAPES = {
    fusi: { h: 0.24, a: 0.75, b: 0.45, tail: 0.19, fork: 0.55, top: 1.0, dors: [0.38, 0.66, 0.42], anal: [0.18, 0.32, 0.3], eye: 0.86 },
    long: { h: 0.16, a: 0.6, b: 0.35, tail: 0.14, fork: 0.35, top: 1.0, dors: [0.2, 0.72, 0.32], anal: [0.12, 0.4, 0.3], eye: 0.88, teeth: 1 },
    deep: { h: 0.42, a: 0.62, b: 0.52, tail: 0.17, fork: 0.35, top: 1.08, dors: [0.28, 0.72, 0.34], anal: [0.18, 0.42, 0.34], eye: 0.83 },
    torp: { h: 0.28, a: 1.0, b: 0.55, tail: 0.22, fork: 1.0, top: 1.0, dors: [0.52, 0.64, 0.6], anal: [0.32, 0.42, 0.45], eye: 0.88, tailH: 1.7 },
    cat: { h: 0.2, a: 0.42, b: 0.2, tail: 0.15, fork: -1, top: 0.8, dors: [0.62, 0.7, 0.4], anal: [0.05, 0.5, 0.25], eye: 0.92 },
    eel: { h: 0.075, eel: 1, tail: 0, eye: 0.93 },
    ribbon: { h: 0.085, eel: 1, tail: 0, eye: 0.94, silver: 1 },
    dragon: { h: 0.11, eel: 1, tail: 0, eye: 0.93 },
    flat: { h: 0.55, a: 0.55, b: 0.58, tail: 0.13, fork: -1, top: 1.0, fringe: 1, eye: 0.82 },
    bill: { h: 0.2, a: 0.95, b: 0.6, tail: 0.2, fork: 1.0, top: 1.0, dors: [0.55, 0.68, 0.7], anal: [0.3, 0.4, 0.5], eye: 0.9, bill: 0.3, tailH: 1.8 },
    shark: { h: 0.2, a: 0.85, b: 0.5, tail: 0.22, fork: 'shark', top: 1.0, dors: [0.46, 0.6, 1.1], anal: [0.25, 0.3, 0.3], eye: 0.86, pect: 1.6 },
    dorado: { h: 0.3, a: 0.55, b: 0.12, tail: 0.18, fork: 0.95, top: 1.1, dors: [0.12, 0.96, 0.28], anal: [0.1, 0.5, 0.25], eye: 0.86, tailH: 1.5 },
    cod: { h: 0.27, a: 0.65, b: 0.38, tail: 0.15, fork: 0, top: 1.0, dors: [0.3, 0.75, 0.3], anal: [0.15, 0.45, 0.28], eye: 0.86 },
    angler: { h: 0.5, a: 0.38, b: 0.14, tail: 0.14, fork: -1, top: 1.0, dors: [0.2, 0.4, 0.25], anal: [0.1, 0.25, 0.25], eye: 0.72 },
    lantern: { h: 0.26, a: 0.7, b: 0.35, tail: 0.2, fork: 0.6, top: 1.0, dors: [0.4, 0.6, 0.3], anal: [0.15, 0.35, 0.3], eye: 0.86, bigEye: 1 },
    coel: { h: 0.3, a: 0.6, b: 0.42, tail: 0.2, fork: 'lobe', top: 1.0, dors: [0.55, 0.68, 0.5], anal: [0.2, 0.3, 0.4], eye: 0.87, lobed: 1 },
  };

  const VPAL = {
    golden: ['#9a6208', '#f0c040', '#fff2b0', '#e0a020', '#ffffff'],
    albino: ['#e6cccc', '#f8ecec', '#ffffff', '#f0c0c0', '#ffc8c8'],
  };

  function palette(sp, variant) {
    let c = (variant === 'golden' || variant === 'albino') ? VPAL[variant] : sp.look.c;
    c = c.map(hex);
    if (variant === 'glow') c = c.map((x, i) => i === 4 ? [120, 255, 230] : mix(shade(x, 1.15), [120, 230, 255], 0.25));
    return c;
  }

  // ───── 물고기 스프라이트 ─────
  function fishSprite(sp, variant, L, frame) {
    L = Math.max(10, Math.round(L / 2) * 2);
    const key = sp.id + '|' + (variant || '') + '|' + L + '|' + frame;
    let c = cache.get(key);
    if (c) return c;
    const shape = sp.look.shape;
    if (shape === 'squid') c = drawSquid(sp, variant, L, frame);
    else if (shape === 'crab') c = drawCrab(sp, variant, L, frame);
    else if (shape === 'blob') c = drawBlob(sp, variant, L, frame);
    else c = drawFish(sp, variant, L, frame);
    if (cache.size > 1600) cache.clear();
    cache.set(key, c);
    return c;
  }

  function drawFish(sp, variant, L, frame) {
    const S = SHAPES[sp.look.shape] || SHAPES.fusi;
    const look = sp.look, P = palette(sp, variant);
    const [cBack, cSide, cBelly, cFin, cAcc] = P;
    const ph = frame / 6 * Math.PI * 2;
    const billL = S.bill ? Math.round(L * S.bill) : 0;
    const bodyTot = L - billL;
    const tailLen = Math.round(bodyTot * S.tail);
    const bodyL = bodyTot - tailLen;
    const hh = Math.max(2, L * S.h / 2);
    const sail = look.sail ? hh * (look.sail === 2 ? 1.5 : 2.4) : 0;
    const crest = look.crest ? hh * 1.3 : 0;
    const mane = sp.look.shape === 'dragon' ? hh * 1.0 : 0;
    const finRoom = Math.max(hh * 0.9, sail, crest, mane) + 3;
    const tailSpread = hh * (S.tailH || 1.1) * (S.fork === 'shark' ? 1.3 : 1);
    const W = L + 4 + (look.whisk ? Math.round(hh * 1.2) : 0);
    const below = Math.max(hh * 1.6, tailSpread + 2) + (S.eel ? hh * 2.5 : 0) + 4;
    const above = Math.max(finRoom + hh, tailSpread + 2) + (S.eel ? hh * 2.5 : 0);
    const H = Math.ceil(above + below);
    const cy = Math.round(above);
    const B = new Buf(W, H);
    const x0 = 2;
    const amp = S.eel ? hh * 1.1 : hh * 0.35;
    const off = t => S.eel ? amp * Math.sin(ph - t * Math.PI * 2.4) * (0.35 + 0.65 * (1 - t)) : amp * Math.sin(ph) * Math.pow(1 - t, 2.2);
    const prof = t => {
      if (S.eel) { let v = Math.pow(Math.min(1, t / 0.22), 0.7) * Math.pow(Math.min(1, (1 - t) / 0.08), 0.5); if (sp.look.shape === 'dragon' && t > 0.8) v *= 1 + (t - 0.8) * 2.2; return v; }
      const m = S.a / (S.a + S.b), nm = Math.pow(m, S.a) * Math.pow(1 - m, S.b);
      return Math.max(0.16, Math.pow(t, S.a) * Math.pow(1 - t, S.b) / nm);
    };
    const geo = []; // x별 몸통 상하 경계
    const nBars = look.pat === 'parr' ? 8 : 7;

    function bodyColor(v, x, y, t) {
      let col = v < 0.42 ? mix(cBack, cSide, Math.pow(v / 0.42, 1.2)) : mix(cSide, cBelly, (v - 0.42) / 0.58);
      if (S.silver) col = mix(col, [255, 255, 255], 0.15 * Math.sin(x * 0.7 + ph) + 0.1);
      if (v > 0.07 && v < 0.2) col = shade(col, 1.16);
      if (v > 0.86) col = shade(col, 0.82);
      const p = look.pat;
      const hs = hash(x, y, 7);
      if (p === 'spots' && hs < 0.09 && v < 0.66) col = mix(col, shade(cBack, 0.5), 0.8);
      else if (p === 'dots' && hs < 0.07 && v < 0.55) col = [26, 26, 30];
      else if (p === 'paledots' && hs < 0.08 && v < 0.6) col = cAcc;
      else if (p === 'bluedots' && hs < 0.07 && v < 0.72) col = cAcc;
      else if (p === 'whitespots' && hs < 0.06) col = [230, 236, 250];
      else if ((p === 'bars' || p === 'faintbars') && Math.floor(t * nBars) % 2 === 0 && v < 0.74 && t > 0.08 && t < 0.78) col = shade(col, p === 'bars' ? 0.7 : 0.86);
      else if (p === 'parr') { const bt = (t * nBars) % 1; if (bt > 0.3 && bt < 0.7 && v > 0.28 && v < 0.66 && t < 0.8) col = mix(col, cAcc, 0.55); if (hs < 0.04 && v < 0.4) col = [30, 30, 30]; }
      else if (p === 'rainbow') { if (v > 0.4 && v < 0.56) col = mix(col, cAcc, 0.65); if (hs < 0.08 && v < 0.75) col = shade(cBack, 0.45); }
      else if (p === 'blotch') { if (v > 0.32 && v < 0.6 && vnoise(x * 0.45, 0, 3) > 0.42) col = mix(col, cAcc, 0.7); }
      else if (p === 'mottled') { const n = vnoise(x * 0.32, y * 0.32, 11); if (n > 0.6 && v < 0.82) col = shade(col, 0.68); else if (n < 0.28) col = shade(col, 1.08); }
      else if (p === 'leopard') { if (vnoise(x * 0.55, y * 0.55, 5) > 0.63 && v < 0.85) col = mix(col, cAcc, 0.75); }
      else if (p === 'snake') { if (vnoise(x * 0.38, y * 0.5, 9) > 0.56 && v < 0.82) col = mix(col, cAcc, 0.7); }
      else if (p === 'lines') { if (Math.round(v * 9) % 2 === 0 && v < 0.6) col = shade(col, 0.88); }
      // 비늘 격자
      if (v > 0.12 && v < 0.84 && !S.eel && look.shape !== 'shark') {
        const sx = (x + ((y >> 1) & 1) * 2) & 3;
        if ((y & 1) === 0 && sx === 0) col = shade(col, p === 'scales' ? 0.82 : 0.9);
        else if (p === 'scales' && (y & 1) === 1 && sx === 1) col = shade(col, 1.08);
      }
      // 옆줄
      if (!S.eel && Math.abs(v - 0.44) < 0.04 && (x & 1) && t > 0.1 && t < 0.78) col = shade(col, 1.12);
      if (variant === 'golden' && hash(x, y, frame + 31) < 0.012) col = [255, 255, 240];
      return quant(col, x, y, 9);
    }

    // 몸통
    for (let x = 0; x < bodyL; x++) {
      const t = x / bodyL, X = x0 + tailLen + x;
      const h = prof(t) * hh;
      const topH = h * (S.top || 1), botH = h * (2 - (S.top || 1));
      const c = cy + off(t);
      const yt = Math.round(c - topH), yb = Math.round(c + botH);
      geo[X] = { yt, yb, c, t };
      for (let y = yt; y <= yb; y++) {
        const v = (y - yt) / Math.max(1, yb - yt);
        B.set(X, y, bodyColor(v, X, y, t));
      }
    }
    const finC = cFin;
    function finPx(x, y, k) { const c = quant(shade(finC, k || 1), x, y, 9); if (B.a(x, y) === 0) B.set(x, y, c, 235); }

    // 꼬리
    if (!S.eel && tailLen > 0) {
      const base = geo[x0 + tailLen] || { c: cy };
      const baseH = Math.max(1, hh * 0.22);
      const swing = Math.sin(ph) * hh * 0.7;
      for (let x = 0; x < tailLen; x++) {
        const X = x0 + tailLen - 1 - x, u = (x + 1) / tailLen;
        const cT = base.c + swing * u;
        let up, dn, inU = 0, inD = 0;
        const f = S.fork;
        if (f === 'shark') { up = baseH + tailSpread * 1.15 * Math.pow(u, 0.9); dn = baseH + tailSpread * 0.55 * Math.pow(u, 1.1); if (u > 0.5) inD = dn * (u - 0.5) * 1.6; }
        else if (f === 'lobe') { up = baseH + tailSpread * 0.8 * Math.sin(Math.min(1, u * 1.3) * Math.PI / 2); dn = up; if (u > 0.55) { up *= 1 - (u - 0.55) * 1.4; dn = up; } }
        else if (f === -1) { const r = baseH + tailSpread * 0.7 * Math.sin(Math.min(1, u * 1.4) * Math.PI / 2); const e = u > 0.65 ? Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.65) / 0.35, 2))) : 1; up = dn = Math.max(1, r * e); }
        else if (f === 0) { up = dn = baseH + (tailSpread * 0.8 - baseH) * u; }
        else { up = dn = baseH + (tailSpread - baseH) * Math.pow(u, 0.75); const st = 1 - f * 0.85; if (u > st) inU = inD = up * (u - st) / (1 - st) * 0.82; }
        for (let y = Math.round(cT - up); y <= Math.round(cT - inU); y++) finPx(X, y, ((y - Math.round(cT)) & 1) ? 0.86 : 1);
        for (let y = Math.round(cT + inD); y <= Math.round(cT + dn); y++) finPx(X, y, ((y - Math.round(cT)) & 1) ? 0.86 : 1);
        if (S.lobed && u > 0.5) { finPx(X, Math.round(cT)); finPx(X, Math.round(cT) - 1); }
      }
    }

    // 지느러미
    const geoAt = t => geo[x0 + tailLen + Math.min(bodyL - 1, Math.max(0, Math.round(t * bodyL)))];
    if (S.dors && !look.sail) {
      const [d0, d1, dh] = S.dors;
      for (let x = Math.round(d0 * bodyL); x <= Math.round(d1 * bodyL); x++) {
        const s = (x / bodyL - d0) / (d1 - d0), g = geo[x0 + tailLen + x]; if (!g) continue;
        const f = s < 0.25 ? s / 0.25 : 1 - (s - 0.25) / 0.75 * 0.7;
        const fh = Math.round(hh * dh * f * (sp.look.shape === 'shark' ? 1.4 : 1.1));
        for (let k = 1; k <= fh; k++) finPx(x0 + tailLen + x, g.yt - k, (look.spiny && (x & 1)) ? 0.7 : 1);
        if (look.spiny && (x & 1) && fh > 0) B.set(x0 + tailLen + x, g.yt - fh - 1, shade(finC, 0.55));
      }
      if (S.dors[0] < 0.5 && sp.look.shape !== 'dorado' && sp.look.shape !== 'cat') {
        // 두 번째 등지느러미
        for (let x = Math.round(0.08 * bodyL); x <= Math.round(0.18 * bodyL); x++) { const g = geo[x0 + tailLen + x]; if (g) for (let k = 1; k <= Math.round(hh * 0.25); k++) finPx(x0 + tailLen + x, g.yt - k, 0.9); }
      }
    }
    if (look.sail) {
      const d0 = 0.2, d1 = 0.8;
      for (let x = Math.round(d0 * bodyL); x <= Math.round(d1 * bodyL); x++) {
        const s = (x / bodyL - d0) / (d1 - d0), g = geo[x0 + tailLen + x]; if (!g) continue;
        const f = Math.pow(Math.sin(Math.min(1, s * 1.15) * Math.PI), 0.6) * (1 - s * 0.35);
        const fh = Math.round(sail * f);
        for (let k = 1; k <= fh; k++) {
          const X = x0 + tailLen + x, Y = g.yt - k;
          let c = shade(finC, (x % 3 === 0) ? 0.78 : 1);
          if (hash(X, Y, 3) < 0.07) c = cAcc;
          if (k === fh) c = shade(finC, 0.6);
          B.set(X, Y, quant(c, X, Y, 9), 240);
        }
      }
    }
    if (crest || mane) {
      for (let x = 0; x < bodyL; x++) {
        const g = geo[x0 + tailLen + x]; if (!g) continue;
        const t = x / bodyL; let fh;
        if (crest) fh = (t > 0.92) ? Math.round(crest * 1.6 * (1 - (t - 0.92) * 6)) : Math.round(hh * 0.5 + (x % 4 === 0 ? 1 : 0));
        else fh = Math.round(mane * (0.4 + 0.6 * ((x % 6) / 6)) * Math.min(1, t * 4));
        for (let k = 1; k <= fh; k++) { const X = x0 + tailLen + x, Y = g.yt - k; B.set(X, Y, quant(shade(mane ? (k > fh * 0.6 ? cAcc : finC) : finC, (x & 1) ? 0.85 : 1), X, Y, 9), 245); }
      }
    }
    if (S.eel && !crest) {
      for (let x = 0; x < bodyL; x++) { const g = geo[x0 + tailLen + x]; if (!g) continue; const t = x / bodyL; if (t < 0.75) { finPx(x0 + tailLen + x, g.yt - 1, 0.9); if (t > 0.05 && t < 0.55) finPx(x0 + tailLen + x, g.yb + 1, 0.9); } }
    }
    if (S.anal && !S.fringe) {
      const [a0, a1, ah] = S.anal;
      for (let x = Math.round(a0 * bodyL); x <= Math.round(a1 * bodyL); x++) {
        const s = (x / bodyL - a0) / (a1 - a0), g = geo[x0 + tailLen + x]; if (!g) continue;
        const fh = Math.round(hh * ah * (s < 0.3 ? s / 0.3 : 1 - (s - 0.3) * 0.9));
        for (let k = 1; k <= fh; k++) finPx(x0 + tailLen + x, g.yb + k, 0.92);
      }
    }
    if (S.fringe) {
      for (let x = Math.round(0.04 * bodyL); x <= Math.round(0.8 * bodyL); x++) {
        const g = geo[x0 + tailLen + x]; if (!g) continue; const fh = Math.max(1, Math.round(hh * 0.18 + ((x + frame) % 3 === 0 ? 1 : 0)));
        for (let k = 1; k <= fh; k++) { finPx(x0 + tailLen + x, g.yt - k, 0.9); finPx(x0 + tailLen + x, g.yb + k, 0.9); }
      }
    }
    if (look.finlets) {
      for (let x = Math.round(0.03 * bodyL); x < Math.round(0.3 * bodyL); x += 3) { const g = geo[x0 + tailLen + x]; if (!g) continue; B.set(x0 + tailLen + x, g.yt - 1, cFin); B.set(x0 + tailLen + x, g.yb + 1, cFin); }
    }
    // 가슴·배지느러미
    if (!S.eel) {
      const g = geoAt(S.eye - 0.12); const flap = Math.round(Math.sin(ph * 2) * 1);
      if (g) {
        const pl = Math.max(2, Math.round(hh * 0.55 * (S.pect || 1)));
        const px = x0 + tailLen + Math.round((S.eye - 0.12) * bodyL), py = Math.round(g.c + (g.yb - g.c) * 0.35);
        for (let i = 0; i < pl; i++) for (let j = 0; j <= Math.round(i * 0.5); j++) {
          const X = px - i, Y = py + j + flap + (S.pect ? Math.round(i * 0.6) : 0);
          if (B.a(X, Y)) B.set(X, Y, quant(shade(finC, 0.8 + (j === 0 ? 0.15 : 0)), X, Y, 9)); else finPx(X, Y, 0.85);
        }
      }
      const g2 = geoAt(0.55);
      if (g2 && !S.fringe && sp.look.shape !== 'shark') for (let i = 0; i < Math.max(1, Math.round(hh * 0.35)); i++) finPx(x0 + tailLen + Math.round(0.55 * bodyL) - i, g2.yb + 1 + (i >> 1), 0.85);
      if (S.lobed) { const g3 = geoAt(0.3); if (g3) for (let i = 0; i < hh * 0.6; i++) { finPx(x0 + tailLen + Math.round(0.3 * bodyL) - (i >> 1), g3.yb + 1 + i, 0.8); finPx(x0 + tailLen + Math.round(0.6 * bodyL) - (i >> 1), g3.yt - 1 - i, 0.8); } }
    }

    // 주둥이(새치류)
    const gHead = geo[x0 + tailLen + bodyL - 1];
    if (billL && gHead) {
      const by = Math.round(gHead.c - hh * 0.15);
      for (let i = 0; i < billL; i++) { const X = x0 + tailLen + bodyL + i; const th = i < billL * 0.35 ? 1 : 0; B.set(X, by - Math.round(i * 0.04), quant(shade(cBack, 0.85), X, by, 9)); if (th) B.set(X, by + 1, quant(shade(cBack, 0.7), X, by + 1, 9)); }
    }
    // 수염
    if (look.whisk && gHead) {
      const n = look.whisk; const wl = Math.round(hh * (0.7 + n * 0.35));
      for (let k = 0; k < Math.min(2, n); k++) {
        let X = x0 + tailLen + bodyL - 2, Y = Math.round(gHead.c + hh * 0.25) + k;
        for (let i = 0; i < wl; i++) { X += 1; Y += (i % 3 === 0 ? 1 : 0); const wy = Y + Math.round(Math.sin(ph + i * 0.5) * 0.6); B.set(X - Math.round(i * 0.35 * k), wy, shade(cBack, 0.55)); }
      }
    }
    if (look.barbel && gHead) { const X = x0 + tailLen + bodyL - 3, Y = gHead.yb; B.set(X, Y + 1, shade(cBack, 0.6)); B.set(X, Y + 2, shade(cBack, 0.6)); }
    if (sp.look.shape === 'dragon' && gHead) {
      // 뿔과 긴 수염
      const X = x0 + tailLen + bodyL - 4;
      for (let i = 0; i < hh * 1.4; i++) B.set(X - Math.round(i * 0.7), gHead.yt - 1 - i, quant(cAcc, X, i, 9));
      for (let i = 0; i < hh * 3; i++) { B.set(X + 3 + i, Math.round(gHead.c + hh * 0.4 + Math.sin(ph + i * 0.3) * 2 + i * 0.25), shade(cFin, 1.0)); }
      // 발톱
      [0.25, 0.7].forEach(tt => { const g = geoAt(tt); if (!g) return; const fx = x0 + tailLen + Math.round(tt * bodyL); for (let i = 0; i < hh * 0.9; i++) B.set(fx - (i >> 1), g.yb + i, quant(shade(cBack, 0.9), fx, i, 9)); B.set(fx - 1, g.yb + Math.round(hh * 0.9), cAcc); B.set(fx + 1, g.yb + Math.round(hh * 0.9), cAcc); });
    }

    // 아가미, 입
    if (!S.eel || sp.look.shape === 'dragon') {
      const gt = sp.look.shape === 'cat' ? 0.8 : S.eye - 0.1;
      const g = geoAt(gt);
      if (g) for (let y = g.yt + Math.round((g.yb - g.yt) * 0.15); y <= g.yb - Math.round((g.yb - g.yt) * 0.15); y++) {
        const v = (y - g.yt) / Math.max(1, g.yb - g.yt); const X = x0 + tailLen + Math.round(gt * bodyL) - Math.round(Math.sin(v * Math.PI) * 1.5);
        const cc = B.get(X, y); if (cc && cc[3]) B.set(X, y, shade(cc, 0.68));
      }
    }
    if (gHead) {
      const my = Math.round(gHead.c + (gHead.yb - gHead.c) * (sp.look.shape === 'angler' ? -0.1 : 0.3));
      const ml = sp.look.shape === 'angler' ? Math.round(bodyL * 0.3) : Math.max(1, Math.round(hh * 0.4));
      for (let i = 0; i < ml; i++) { const X = x0 + tailLen + bodyL - 1 - i; if (B.a(X, my)) B.set(X, my, shade(cBack, 0.35)); }
      if (sp.look.shape === 'angler' || S.teeth) for (let i = 1; i < ml; i += 2) { const X = x0 + tailLen + bodyL - 1 - i; B.set(X, my - 1, [240, 236, 220]); B.set(X, my + 1, [240, 236, 220]); }
    }
    // 눈
    const gE = geoAt(S.eye);
    let eyePos = null;
    if (gE) {
      const r = Math.max(1, Math.round(hh * (S.bigEye ? 0.32 : sp.look.shape === 'deep' ? 0.14 : 0.17)));
      const ex = x0 + tailLen + Math.round(S.eye * bodyL), ey = Math.round(gE.c - (gE.c - gE.yt) * 0.35);
      eyePos = [ex, ey];
      const iris = look.redEye || variant === 'albino' ? [210, 40, 40] : sp.look.shape === 'shark' ? [20, 20, 24] : (look.gold ? [255, 240, 200] : [222, 205, 130]);
      if (r === 1) { B.set(ex, ey, iris); B.set(ex + 1, ey, [10, 10, 10]); }
      else {
        B.circle(ex, ey, r, shade(cBack, 0.4));
        B.circle(ex, ey, r - 1, iris);
        B.circle(ex, ey, Math.max(0, Math.round((r - 1) * 0.55)), [12, 12, 14]);
        B.set(ex - Math.ceil(r * 0.3), ey - Math.ceil(r * 0.3), [255, 255, 255]);
      }
      if (sp.look.shape === 'shark' || (variant === 'glow')) B.set(ex, ey, cAcc);
      if (look.ear === 1) B.rect(ex - r - 3, ey + 1, 2, 2, [20, 24, 40]);
      if (look.ear === 2) B.rect(ex - r - 3, ey + 1, 2, 2, [40, 110, 180]);
    }
    // 아귀 유인등, 발광기
    if (sp.look.shape === 'angler' && gHead) {
      const sx = x0 + tailLen + Math.round(bodyL * 0.75), sy = gHead.yt;
      let X = sx, Y = geoAt(0.75) ? geoAt(0.75).yt : sy;
      for (let i = 0; i < hh * 1.1; i++) { Y -= 1; if (i > hh * 0.5) X += 1; B.set(X, Y, shade(cBack, 0.8)); }
      B.rect(X, Y - 1, 2, 2, cAcc); B.set(X + 2, Y, cAcc);
    }
    if (sp.look.shape === 'lantern') {
      for (let x = Math.round(0.1 * bodyL); x < Math.round(0.85 * bodyL); x += 3) { const g = geo[x0 + tailLen + x]; if (!g) continue; B.set(x0 + tailLen + x, g.yb - 1, cAcc); if (x % 6 === 0) B.set(x0 + tailLen + x, Math.round(g.c + 1), cAcc); }
    }

    B.outline(0.42);
    if (eyePos && hh >= 4) { B.set(eyePos[0] - 1, eyePos[1] - 1, [255, 255, 255]); }
    const cv = B.canvas();
    cv.ax = x0 + tailLen + bodyL * 0.5; cv.ay = cy; cv.mouthX = x0 + tailLen + bodyL - 1; cv.glow = variant === 'glow' || sp.look.shape === 'angler' || sp.look.shape === 'lantern';
    return cv;
  }

  function drawSquid(sp, variant, L, frame) {
    const P = palette(sp, variant); const [cB, cS, cBel, cF, cA] = P;
    const ph = frame / 6 * Math.PI * 2;
    const hh = Math.max(3, L * 0.075);
    const H = Math.ceil(hh * 8), W = L + 4, cy = Math.round(H / 2);
    const B = new Buf(W, H);
    const m0 = Math.round(L * 0.5), m1 = L; // 외투막
    const pulse = 1 + Math.sin(ph) * 0.06;
    for (let x = m0; x < m1; x++) {
      const t = (x - m0) / (m1 - m0);
      const h = hh * pulse * (t < 0.15 ? 0.8 + t : Math.pow(1 - (t - 0.15) / 0.85, 0.7) + 0.05);
      for (let y = Math.round(cy - h); y <= Math.round(cy + h); y++) {
        const v = (y - (cy - h)) / (2 * h);
        let c = v < 0.5 ? mix(cB, cS, v * 2) : mix(cS, cBel, (v - 0.5) * 2);
        if (hash(x, y, 5) < 0.12) c = shade(c, 0.72);
        if (v > 0.12 && v < 0.24) c = shade(c, 1.12);
        B.set(x + 2, y, quant(c, x, y, 9));
      }
    }
    // 지느러미
    for (let i = 0; i < L * 0.14; i++) { const X = m1 - 2 - i, f = Math.round(hh * 1.4 * (1 - i / (L * 0.14))); for (let k = 0; k < f; k++) { B.set(X + 2, cy - Math.round(hh * 0.4) - k, quant(shade(cF, 1.05), X, k, 9)); B.set(X + 2, cy + Math.round(hh * 0.4) + k, quant(shade(cF, 0.95), X, k, 9)); } }
    // 머리
    const h0 = Math.round(L * 0.42);
    for (let x = h0; x < m0; x++) for (let y = Math.round(cy - hh * 0.7); y <= Math.round(cy + hh * 0.7); y++) B.set(x + 2, y, quant(mix(cS, cBel, (y - cy + hh) / (2 * hh)), x, y, 9));
    const ex = h0 + 2 + Math.round(L * 0.04), r = Math.max(1, Math.round(hh * 0.45));
    B.circle(ex, cy - 1, r, [20, 20, 20]); B.circle(ex, cy - 1, Math.max(0, r - 1), cA); B.set(ex, cy - 1, [0, 0, 0]);
    B.outline(0.45);
    // 팔
    for (let k = 0; k < 8; k++) {
      const y0 = cy + (k - 3.5) * hh * 0.18;
      const len = L * (0.32 + (k % 3) * 0.02);
      for (let i = 0; i < len; i++) {
        const s = i / len, X = h0 - i;
        const Y = y0 + Math.sin(ph + s * 5 + k) * hh * 0.9 * s + (k - 3.5) * s * hh * 0.25;
        const c = quant(shade(cS, 0.9 - s * 0.2), X, Y, 9);
        B.set(X + 2, Y, c); if (s < 0.5) B.set(X + 2, Y + 1, shade(c, 0.7));
        if (i % 4 === 0) B.set(X + 2, Y + 1, cBel);
      }
    }
    for (let k = 0; k < 2; k++) { // 촉완
      const y0 = cy + (k ? 1 : -1) * hh * 0.25, len = h0 - 1;
      for (let i = 0; i < len; i++) { const s = i / len, X = h0 - i, Y = y0 + Math.sin(ph * 0.8 + s * 4 + k * 2) * hh * 1.4 * s; B.set(X + 2, Y, quant(cS, X, Y, 9)); if (s > 0.88) { B.set(X + 2, Y - 1, cS); B.set(X + 2, Y + 1, cS); } }
    }
    const cv = B.canvas(); cv.ax = L * 0.55; cv.ay = cy; cv.mouthX = h0; return cv;
  }

  function drawCrab(sp, variant, L, frame) {
    const P = palette(sp, variant); const [cB, cS, cBel, cF, cA] = P;
    const ph = frame / 6 * Math.PI * 2;
    const W = L + 4, H = Math.ceil(L * 0.75), cx = Math.round(W / 2), cy = Math.round(H * 0.42);
    const B = new Buf(W, H);
    const bw = L * 0.22, bh = L * 0.15;
    // 다리
    for (let s = -1; s <= 1; s += 2) for (let k = 0; k < 3; k++) {
      const lift = Math.sin(ph + k * 2 + (s > 0 ? Math.PI : 0)) * 2;
      let X = cx + s * bw * 0.6, Y = cy + bh * 0.2 + k * 2;
      const kx = X + s * L * (0.16 + k * 0.03), ky = Y - L * 0.1 + lift;
      const fx = kx + s * L * (0.08 + k * 0.02), fy = cy + L * 0.28;
      for (let w = 0; w < 2; w++) { B.line(X, Y + w, kx, ky + w, quant(cS, X, Y, 9)); B.line(kx, ky + w, fx, fy, quant(shade(cS, 0.9), kx, ky, 9)); }
      B.set(kx, ky - 1, cA);
    }
    // 집게
    for (let s = -1; s <= 1; s += 2) {
      const X = cx + s * bw * 0.5, Y = cy + bh * 0.4, kx = cx + s * bw * 1.15, ky = cy + bh * 1.4;
      for (let w = 0; w < 2; w++) B.line(X, Y + w, kx, ky + w, quant(cS, X, Y, 9));
      B.circle(kx + s * 2, ky + 1, Math.max(2, Math.round(L * 0.04)), quant(cS, kx, ky, 9));
      B.set(kx + s * 4, ky - 1, cA);
    }
    // 등딱지
    for (let y = -bh; y <= bh; y++) for (let x = -bw; x <= bw; x++) {
      const e = (x * x) / (bw * bw) + (y * y) / (bh * bh); if (e > 1) continue;
      const v = (y + bh) / (2 * bh);
      let c = mix(shade(cS, 1.1), cB, v);
      if (hash(x + cx, y + cy, 2) < 0.1) c = cA;
      if (e > 0.75) c = shade(c, 0.8);
      B.set(cx + x, cy + y, quant(c, x, y, 9));
    }
    B.set(cx - 2, cy - bh - 1, [10, 10, 10]); B.set(cx + 2, cy - bh - 1, [10, 10, 10]);
    B.outline(0.45);
    const cv = B.canvas(); cv.ax = cx; cv.ay = cy; cv.mouthX = cx; return cv;
  }

  function drawBlob(sp, variant, L, frame) {
    const P = palette(sp, variant); const [cB, cS, cBel, cF] = P;
    const ph = frame / 6 * Math.PI * 2;
    const W = L + 6, H = Math.ceil(L * 0.8), cx = Math.round(W * 0.48), cy = Math.round(H * 0.5);
    const B = new Buf(W, H);
    const r = L * 0.36;
    for (let y = -r; y <= r; y++) for (let x = -r * 1.25; x <= r * 1.25; x++) {
      const jig = 1 + Math.sin(ph + y * 0.3) * 0.04;
      const e = (x * x) / (r * r * 1.5 * jig) + (y * y) / (r * r); if (e > 1) continue;
      const v = (y + r) / (2 * r); let c = mix(cS, cBel, v);
      if (v < 0.25) c = shade(c, 1.08); if (e > 0.8) c = shade(c, 0.86);
      B.set(cx + x, cy + y, quant(c, x, y, 8));
    }
    // 축 늘어진 코
    for (let i = 0; i < r * 0.7; i++) for (let j = 0; j < r * 0.35; j++) B.set(cx + r * 0.9 + j * 0.5, cy + i * 0.6 + j * 0.3, quant(shade(cS, 0.95), i, j, 8));
    B.set(cx + r * 0.6, cy - r * 0.25, [20, 20, 20]); B.set(cx + r * 0.6 + 1, cy - r * 0.25, [20, 20, 20]);
    for (let i = 0; i < 3; i++) B.set(cx + r * 0.6 + i, cy + r * 0.35, shade(cB, 0.6));
    for (let i = 0; i < r * 0.5; i++) B.set(cx - r * 1.2 - (i >> 1), cy + i * 0.4 - 2, shade(cF, 0.9));
    B.outline(0.6);
    const cv = B.canvas(); cv.ax = cx; cv.ay = cy; cv.mouthX = cx + r; return cv;
  }

  // 실루엣 (도감 미발견)
  function silhouette(src) {
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const g = c.getContext('2d'); g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#26365a'; g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  // ───── 낚시꾼 ─────
  function fisherman(frame) {
    const key = 'man|' + frame; let c = cache.get(key); if (c) return c;
    const B = new Buf(20, 34);
    const skin = hex('#e2aa7a'), skinD = hex('#b47a52'), hat = hex('#8e6c3a'), hatD = hex('#5e4626'), vest = hex('#4a5c38'), vestD = hex('#33402a'), shirt = hex('#c8bea4'), pants = hex('#38445a'), pantsD = hex('#283244'), boot = hex('#3a2a1c');
    const breathe = frame % 2;
    B.rect(4, 30, 4, 3, boot); B.rect(9, 30, 5, 3, boot);
    B.rect(4, 21, 4, 9, pants); B.rect(9, 21, 4, 9, pants); B.rect(5, 23, 1, 6, pantsD); B.rect(10, 23, 1, 6, pantsD);
    B.rect(3, 12 + breathe, 11, 10 - breathe, shirt);
    B.rect(3, 12 + breathe, 4, 10 - breathe, vest); B.rect(10, 12 + breathe, 4, 10 - breathe, vest);
    B.rect(3, 16, 3, 2, vestD); B.rect(11, 16, 3, 2, vestD); B.rect(3, 19, 11, 1, vestD);
    B.rect(12, 13 + breathe, 5, 3, vest); B.rect(16, 13 + breathe, 3, 3, skin); B.set(18, 15 + breathe, skinD);
    B.rect(5, 5, 7, 7, skin); B.rect(5, 9, 7, 3, hex('#6a4a34')); B.rect(6, 10, 5, 1, skinD);
    B.set(10, 7, [24, 20, 18]); B.rect(11, 7, 1, 2, skinD);
    B.rect(5, 1, 7, 4, hat); B.rect(2, 4, 13, 2, hatD); B.rect(5, 3, 7, 1, hex('#3a2a18'));
    B.outline(0.35);
    c = B.canvas(); c.hand = [18, 14 + breathe]; cache.set(key, c); return c;
  }

  // ───── 낚시꾼 (고밀도 픽셀: 게임 픽셀의 2배 해상도, 2관절 IK 팔) ─────
  // pose: idle | reel | cast | fight | pulled | lift | inspect, lean: 상체 기울기(+앞/-뒤), ph: 릴 회전 위상
  const ANG = {
    skin: hex('#dfa47a'), skinD: hex('#b07048'), skinL: hex('#f2c49c'), hair: hex('#3a2a1c'), beard: hex('#8a5e40'),
    hat: hex('#7d6c44'), hatD: hex('#5a4c2e'), hatL: hex('#a08e60'), band: hex('#3a3020'),
    shirt: hex('#6a88a8'), shirtD: hex('#4a6688'), shirtL: hex('#8aa8c4'),
    vest: hex('#5c6c3a'), vestD: hex('#3c4826'), vestL: hex('#7a8a50'), strap: hex('#2e2a1e'),
    pants: hex('#6c604a'), pantsD: hex('#4c4232'), pantsL: hex('#887a5e'),
    boot: hex('#2f3c2a'), bootD: hex('#1d2718'), bootL: hex('#4a5a40'), sole: hex('#151515'),
    glove: hex('#4c5054'), gloveD: hex('#2e3236'), gloveL: hex('#6c7278'), belt: hex('#3a2616'), buckle: hex('#d8b050'),
  };
  function ik(sx, sy, hx, hy, L1, L2) {
    let dx = hx - sx, dy = hy - sy, d = Math.hypot(dx, dy);
    const mx = L1 + L2 - 0.3; if (d > mx) { hx = sx + dx / d * mx; hy = sy + dy / d * mx; dx = hx - sx; dy = hy - sy; d = mx; }
    const a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d || 1))));
    const base = Math.atan2(dy, dx);
    let e1 = [sx + Math.cos(base + a) * L1, sy + Math.sin(base + a) * L1], e2 = [sx + Math.cos(base - a) * L1, sy + Math.sin(base - a) * L1];
    const e = e1[1] > e2[1] ? e1 : e2;          // 팔꿈치는 아래쪽으로
    return { e, h: [hx, hy] };
  }
  function capsule(B, x0, y0, x1, y1, r, col, colD, colL) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2) + 1;
    for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) { if (xx * xx + yy * yy > r * r + 0.5) continue; let c = col; if (colD && (xx < -r * 0.35 || yy > r * 0.5)) c = colD; if (colL && xx > r * 0.3 && yy < 0) c = colL; B.set(Math.round(x + xx), Math.round(y + yy), c); } }
  }
  const POSES = {
    idle: { h1: [35, 31], h2: [27, 37], lean: 0 },
    reel: { h1: [35, 31], h2: [27, 37], lean: 0, spin: 1 },
    cast: { h1: [35, 30], h2: [27, 36], lean: 1 },
    fight: { h1: [37, 31], h2: [28, 36], lean: -2, spin: 1 },
    pulled: { h1: [40, 34], h2: [32, 37], lean: 3 },
    lift: { h1: [34, 21], h2: [29, 26], lean: -3 },
    inspect: { h1: [33, 27], h2: [29, 30], lean: 1, look: 1 },
  };
  function angler(pose, lean, ph, breathe, castK) {
    const P0 = POSES[pose] || POSES.idle;
    lean = Math.round((lean != null ? lean : P0.lean) * 2) / 2;
    const phI = P0.spin ? Math.round(((ph || 0) % (Math.PI * 2)) / (Math.PI / 4)) % 8 : 0;
    const ck = pose === 'cast' ? Math.round((castK || 0) * 8) / 8 : 0;
    const key = 'ang|' + pose + '|' + lean + '|' + phI + '|' + (breathe ? 1 : 0) + '|' + ck;
    let c = cache.get(key); if (c) return c;
    const W = 48, H = 72, B = new Buf(W, H), A = ANG;
    const hipY = 41, topY = 4;
    const ox = y => Math.round(lean * Math.max(0, Math.min(1, (hipY - y) / (hipY - topY))));
    const by = breathe ? 1 : 0;   // 숨쉬기: 상체가 1단위 오르내림
    // 손 위치
    let h1 = P0.h1.slice(), h2 = P0.h2.slice();
    if (P0.spin) { const a = phI * Math.PI / 4; h2 = [h2[0] + Math.cos(a) * 2.5, h2[1] + Math.sin(a) * 2.5]; }
    if (pose === 'cast') { const t = ck; const a0 = -1.7, a1 = 0.2, a = a0 + (a1 - a0) * t; h1 = [24 + Math.cos(a) * 15, 21 + Math.sin(a) * 15]; h2 = [25 + Math.cos(a) * 8, 26 + Math.sin(a) * 8]; }
    const S1 = [25 + ox(23), 23 + by], S2 = [15 + ox(23), 23 + by];
    // 1) 뒤쪽 팔
    const k2 = ik(S2[0], S2[1], h2[0], h2[1], 9.5, 9);
    capsule(B, S2[0], S2[1], k2.e[0], k2.e[1], 2.6, A.shirtD, A.shirtD);
    capsule(B, k2.e[0], k2.e[1], k2.h[0], k2.h[1], 2.2, A.shirtD, A.shirtD);
    // 2) 다리 (뒤 → 앞)
    const legs = [[17, 15, 13], [23, 26, 27]];
    legs.forEach((L, i) => {
      const hx = L[0], kx = L[1] + (lean > 1 && i ? 1 : 0), ax = L[2];
      capsule(B, hx, hipY, kx, 52, 3, i ? A.pants : A.pantsD, A.pantsD, i ? A.pantsL : null);
      capsule(B, kx, 52, ax, 61, 2.8, i ? A.pants : A.pantsD, A.pantsD, null);
      // 장화
      for (let y = 55; y <= 66; y++) for (let x = -3; x <= 3; x++) { const cx = Math.round(kx + (ax - kx) * Math.min(1, (y - 52) / 9)); B.set(cx + x, y, x < -1 ? A.bootD : x > 1 && i ? A.bootL : A.boot); }
      for (let x = -3; x <= 6; x++) for (let y = 66; y <= 69; y++) B.set(ax + x, y, y === 69 ? A.sole : (x > 3 && y === 66 ? A.bootD : A.boot));
      B.rect(ax - 3, 56, 7, 1, A.bootL);    // 장화 윗단
      B.set(kx, 47, A.pantsD); B.set(kx + 1, 48, A.pantsD); // 무릎 주름
    });
    // 3) 몸통 (셔츠 + 조끼)
    for (let y = 20 + by; y <= hipY; y++) {
      const o = ox(y); const sh = y < 24 + by ? Math.round((24 + by - y) * 0.8) : 0;
      for (let x = 13 + sh; x <= 27 - sh; x++) {
        let c;
        const vx = x - o;
        if (vx >= 19 && vx <= 21) c = y < 26 + by ? A.shirtL : A.shirt;        // 앞섶 셔츠
        else c = vx < 15 ? A.vestD : vx > 25 ? A.vestL : A.vest;
        if ((vx === 16 || vx === 24) && y > 29 + by && y < 34 + by) c = A.vestD;  // 주머니
        if ((vx >= 15 && vx <= 17 || vx >= 23 && vx <= 25) && y === 29 + by) c = A.vestL;
        if (vx === 18 && y > 22 + by && y < hipY - 1) c = A.strap;
        B.set(x + o, y, c);
      }
    }
    for (let x = 13; x <= 27; x++) B.set(x + ox(hipY - 1), hipY - 1, A.belt);
    B.set(21 + ox(hipY - 1), hipY - 1, A.buckle); B.set(22 + ox(hipY - 1), hipY - 1, A.buckle);
    // 4) 목·머리
    const hy = by, hox = ox(12);
    B.rect(18 + ox(19), 17 + hy, 4, 4, A.skinD); B.rect(19 + ox(19), 17 + hy, 3, 3, A.skin);
    for (let y = -6; y <= 6; y++) for (let x = -5; x <= 5; x++) {
      if ((x * x) / 30 + (y * y) / 38 > 1) continue;
      let c = x < -2 ? A.skinD : x > 2 && y < 2 ? A.skinL : A.skin;
      if (y > 2 && x > -3) c = (hash(x, y, 9) < 0.45) ? A.beard : A.skinD;   // 수염
      B.set(20 + hox + x, 12 + hy + y, c);
    }
    const look = P0.look ? 1 : 0;
    B.set(26 + hox, 12 + hy + look, A.skin); B.set(26 + hox, 13 + hy + look, A.skinD);    // 코
    B.set(23 + hox, 11 + hy + look, hex('#1a1410')); B.set(22 + hox, 10 + hy + look, A.hair); B.set(23 + hox, 10 + hy + look, A.hair); // 눈·눈썹
    B.set(24 + hox, 15 + hy, A.skinD);                                                      // 입
    B.rect(16 + hox, 11 + hy, 1, 3, A.skinD); B.set(17 + hox, 12 + hy, A.skinD);            // 귀
    B.rect(15 + hox, 8 + hy, 2, 4, A.hair);                                                 // 뒷머리
    // 5) 모자 (버킷햇)
    const hoy = 3 + hy;
    for (let y = 0; y <= 5; y++) for (let x = -6; x <= 6; x++) { if (y < 2 && Math.abs(x) > 5 - y) continue; B.set(20 + hox + x, hoy + y, x < -3 ? A.hatD : x > 2 ? A.hatL : A.hat); }
    B.rect(14 + hox, hoy + 4, 13, 1, A.band);
    for (let x = -9; x <= 10; x++) { const yy = hoy + 6 + (Math.abs(x) > 7 ? 1 : 0); B.set(20 + hox + x, yy, x < -4 ? A.hatD : A.hat); if (Math.abs(x) < 8) B.set(20 + hox + x, yy - 1 + 1, A.hat); }
    // 6) 앞쪽 팔 (몸통 위)
    const k1 = ik(S1[0], S1[1], h1[0], h1[1], 9.5, 9.5);
    capsule(B, S1[0], S1[1], k1.e[0], k1.e[1], 2.7, A.shirt, A.shirtD, A.shirtL);
    capsule(B, k1.e[0], k1.e[1], k1.h[0], k1.h[1], 2.3, A.shirt, A.shirtD, A.shirtL);
    // 장갑 낀 손
    [k2.h, k1.h].forEach((h, i) => { capsule(B, h[0], h[1], h[0] + 0.5, h[1] + 0.5, 2.2, i ? A.glove : A.gloveD, A.gloveD, i ? A.gloveL : null); });
    B.outline(0.42);
    c = B.canvas();
    c.hand = [k1.h[0] / 2, k1.h[1] / 2];        // 게임 픽셀 기준 (낚싯대 손잡이)
    c.reel = [k2.h[0] / 2, k2.h[1] / 2];
    if (cache.size > 1600) cache.clear();
    cache.set(key, c); return c;
  }

  // ───── 배 ─────
  function boat(lvl) {
    const key = 'boat|' + lvl; let c = cache.get(key); if (c) return c;
    const W = [0, 46, 64, 84, 96, 104][lvl] || 46, H = lvl >= 2 ? 40 : 18;
    const B = new Buf(W, H);
    const hullC = hex(['#7a5230', '#7a5230', '#e8e4d8', '#2a4a7a', '#30343c', '#b8861c'][lvl]);
    const trim = hex(['#4a301c', '#4a301c', '#b83a2a', '#e8e4d8', '#e8a020', '#fff0a0'][lvl]);
    const hy = H - 12;
    for (let y = 0; y < 10; y++) { const inset = Math.round(y * 0.9); for (let x = inset; x < W - Math.round(y * 0.5) - (y < 3 ? 0 : 1); x++) B.set(x, hy + y, quant(shade(hullC, 1 - y * 0.04 - ((x & 3) === 0 && lvl <= 1 ? 0.06 : 0)), x, y, 8)); }
    B.rect(0, hy, W, 2, trim);
    if (lvl >= 2) {
      const cw = Math.round(W * 0.32), cx = Math.round(W * 0.42);
      B.rect(cx, hy - 14, cw, 14, hex(lvl === 5 ? '#f0d890' : '#e8e8e0'));
      B.rect(cx, hy - 16, cw + 2, 3, trim);
      for (let i = 0; i < 3; i++) B.rect(cx + 3 + i * Math.round(cw / 3), hy - 10, Math.max(2, Math.round(cw / 5)), 4, hex('#3a6a9a'));
      if (lvl >= 3) { B.rect(cx + Math.round(cw / 2), hy - 28, 2, 12, hex('#5a5a5a')); B.rect(cx + Math.round(cw / 2) - 4, hy - 24, 10, 1, hex('#5a5a5a')); }
      if (lvl >= 4) { B.rect(W - 18, hy - 12, 2, 12, hex('#e8a020')); B.rect(W - 26, hy - 13, 12, 2, hex('#e8a020')); }
      if (lvl === 5) { for (let i = 0; i < 18; i++) for (let j = 0; j <= i * 0.6; j++) B.set(cx - 6 + j, hy - 34 + i, hex('#fff4d0')); B.rect(cx - 7, hy - 36, 1, 36, hex('#7a5208')); }
    }
    B.outline(0.4);
    c = B.canvas(); c.deckY = hy; cache.set(key, c); return c;
  }

  // ───── UI 아이콘 (16x16) ─────
  function icon(name, size) {
    size = size || 16; const key = 'icon|' + name + '|' + size; let c = cache.get(key); if (c) return c;
    const B = new Buf(16, 16);
    const gold = hex('#f0c040'), goldD = hex('#b07a18'), wood = hex('#8a5a2a'), steel = hex('#a8b4c0'), steelD = hex('#5a6470');
    switch (name) {
      case 'coin': B.circle(8, 8, 6, goldD); B.circle(8, 8, 5, gold); B.rect(7, 5, 2, 6, goldD); B.set(5, 5, [255, 250, 220]); B.set(6, 4, [255, 250, 220]); break;
      case 'rod': for (let i = 0; i < 13; i++) { B.set(2 + i, 14 - i, i < 4 ? hex('#3a2a1a') : wood); B.set(3 + i, 14 - i, i < 4 ? hex('#5a3a22') : shade(wood, 1.2)); } B.circle(5, 12, 2, steel); B.line(15, 1, 15, 9, [220, 220, 220]); break;
      case 'reel': B.circle(8, 8, 6, steelD); B.circle(8, 8, 4, steel); B.circle(8, 8, 1, steelD); B.rect(12, 3, 3, 2, gold); B.rect(13, 3, 1, 5, steelD); break;
      case 'line': B.rect(4, 2, 8, 2, steelD); B.rect(4, 12, 8, 2, steelD); B.rect(5, 4, 6, 8, hex('#5ab0e0')); for (let y = 5; y < 12; y += 2) B.rect(5, y, 6, 1, hex('#3a80b0')); break;
      case 'hook': B.rect(9, 1, 2, 9, steel); for (let a = 0; a < Math.PI; a += 0.15) B.set(Math.round(7 + Math.cos(a) * 3.5), Math.round(10 + Math.sin(a) * 3.5), steel); B.set(4, 8, steel); B.set(5, 7, steel); B.circle(10, 1, 1, steelD); break;
      case 'bait': for (let x = 2; x < 14; x++) { const y = Math.round(8 + Math.sin(x * 0.8) * 3); B.set(x, y, hex('#d8707a')); B.set(x, y + 1, hex('#b0505a')); } break;
      case 'suit': B.rect(4, 3, 8, 11, hex('#4a5c38')); B.rect(7, 3, 2, 11, hex('#c8bea4')); B.rect(2, 4, 3, 6, hex('#4a5c38')); B.rect(11, 4, 3, 6, hex('#4a5c38')); B.rect(5, 8, 2, 2, hex('#33402a')); B.rect(9, 8, 2, 2, hex('#33402a')); break;
      case 'boat': for (let y = 0; y < 4; y++) B.rect(1 + y, 10 + y, 14 - y * 2, 1, wood); B.rect(7, 2, 1, 8, hex('#5a4a3a')); for (let i = 0; i < 7; i++) B.rect(8, 3 + i, Math.max(1, 6 - i), 1, hex('#f0ece0')); break;
      case 'trophy': B.rect(4, 2, 8, 6, gold); B.rect(5, 8, 6, 2, gold); B.rect(7, 10, 2, 2, goldD); B.rect(5, 12, 6, 2, goldD); B.rect(2, 3, 2, 3, goldD); B.rect(12, 3, 2, 3, goldD); B.set(5, 3, [255, 250, 220]); break;
      case 'book': B.rect(3, 2, 10, 12, hex('#2a5a8a')); B.rect(4, 3, 8, 10, hex('#3a70a8')); B.rect(3, 2, 2, 12, hex('#1a3a5a')); B.rect(6, 6, 5, 1, gold); B.rect(6, 8, 4, 1, gold); break;
      case 'scroll': B.rect(4, 3, 8, 10, hex('#e8d8a8')); B.rect(3, 2, 10, 2, hex('#b89858')); B.rect(3, 12, 10, 2, hex('#b89858')); for (let y = 5; y < 11; y += 2) B.rect(5, y, 6, 1, hex('#8a7048')); break;
      case 'star': [[8, 1], [7, 2], [8, 2], [9, 2], [7, 3], [8, 3], [9, 3]].forEach(p => B.set(p[0], p[1], gold)); for (let y = 4; y < 7; y++) B.rect(2 + (y - 4), y, 13 - (y - 4) * 2, 1, gold); B.rect(5, 7, 7, 2, gold); B.rect(4, 9, 3, 3, gold); B.rect(10, 9, 3, 3, gold); B.rect(3, 12, 2, 2, gold); B.rect(12, 12, 2, 2, gold); break;
      case 'gear': B.circle(8, 8, 5, steelD); for (let a = 0; a < 8; a++) B.rect(Math.round(7 + Math.cos(a * Math.PI / 4) * 6), Math.round(7 + Math.sin(a * Math.PI / 4) * 6), 2, 2, steelD); B.circle(8, 8, 4, steel); B.circle(8, 8, 2, steelD); break;
      case 'map': B.rect(2, 3, 12, 10, hex('#d8c890')); B.rect(6, 3, 1, 10, hex('#b8a870')); B.rect(10, 3, 1, 10, hex('#b8a870')); B.circle(9, 7, 1, hex('#c03030')); B.rect(3, 9, 3, 2, hex('#5aa060')); break;
      case 'fish': { const sp = FL.DATA.FISH.crucian; const s = fishSprite(sp, '', 16, 0); c = s; cache.set(key, c); return c; }
      case 'net': for (let i = 0; i < 12; i++) B.set(2 + i, 2 + i, wood); B.circle(11, 11, 4, steelD); B.circle(11, 11, 3, [0, 0, 0], 0); for (let y = 8; y < 15; y += 2) B.rect(8, y, 7, 1, hex('#a8a8a8')); break;
      case 'cup': B.rect(4, 3, 8, 7, gold); B.rect(6, 10, 4, 2, goldD); B.rect(4, 12, 8, 2, goldD); B.rect(3, 4, 1, 3, gold); B.rect(12, 4, 1, 3, gold); B.rect(7, 5, 2, 3, goldD); break;
      case 'lock': B.rect(4, 7, 8, 7, gold); B.rect(5, 3, 1, 4, steel); B.rect(10, 3, 1, 4, steel); B.rect(5, 2, 6, 1, steel); B.rect(7, 9, 2, 3, goldD); break;
      case 'sun': B.circle(8, 8, 3, hex('#ffd040')); for (let a = 0; a < 8; a++) B.set(Math.round(8 + Math.cos(a * Math.PI / 4) * 6), Math.round(8 + Math.sin(a * Math.PI / 4) * 6), hex('#ffb020')); break;
      case 'moon': B.circle(8, 8, 5, hex('#f0ecd0')); B.circle(10, 6, 4, [0, 0, 0], 0); break;
      case 'cloud': B.circle(6, 9, 3, hex('#d8dce4')); B.circle(10, 8, 4, hex('#e8ecf0')); B.rect(3, 9, 11, 3, hex('#d8dce4')); break;
      case 'rain': B.circle(6, 6, 3, hex('#9aa4b4')); B.circle(10, 5, 3, hex('#aab4c4')); B.rect(3, 6, 10, 3, hex('#9aa4b4')); for (let i = 0; i < 4; i++) B.set(4 + i * 3, 11 + (i & 1), hex('#60a8f0')), B.set(3 + i * 3, 13 + (i & 1), hex('#60a8f0')); break;
      case 'storm': B.circle(6, 5, 3, hex('#5a6070')); B.circle(10, 5, 4, hex('#6a7080')); B.rect(3, 5, 11, 3, hex('#5a6070')); [[8, 9], [7, 10], [8, 10], [6, 11], [7, 11], [8, 12], [7, 13]].forEach(p => B.set(p[0], p[1], hex('#ffe040'))); break;
      case 'fog': for (let y = 4; y < 14; y += 3) B.rect(2 + (y % 2), y, 12, 1, hex('#c8ccd4')); break;
      case 'mist': B.circle(11, 5, 3, hex('#ffd890')); for (let y = 8; y < 15; y += 3) B.rect(1 + (y % 2) * 2, y, 13, 1, hex('#d8e4f0')); break;
      case 'shower': B.circle(6, 5, 3, hex('#7a8494')); B.circle(10, 4, 4, hex('#8a94a4')); B.rect(3, 5, 11, 3, hex('#7a8494')); for (let i = 0; i < 5; i++) { B.set(3 + i * 2, 10, hex('#60a8f0')); B.set(2 + i * 2, 12, hex('#60a8f0')); B.set(3 + i * 2, 14, hex('#60a8f0')); } break;
      case 'wind': for (let i = 0; i < 3; i++) { const y = 4 + i * 4; B.rect(2, y, 9 - i * 2, 1, hex('#c8dcf0')); B.set(11 - i * 2, y - 1, hex('#c8dcf0')); B.set(12 - i * 2, y - 2, hex('#c8dcf0')); } break;
      case 'thunder': B.circle(6, 4, 3, hex('#4a5060')); B.circle(10, 4, 3, hex('#5a6070')); B.rect(3, 4, 10, 3, hex('#4a5060')); [[9, 7], [8, 8], [7, 9], [8, 9], [9, 9], [10, 9], [9, 10], [8, 11], [7, 12], [7, 13]].forEach(p => B.set(p[0], p[1], hex('#ffe040'))); break;
      case 'snow': for (let i = -5; i <= 5; i++) { B.set(8 + i, 8, hex('#e8f4ff')); B.set(8, 8 + i, hex('#e8f4ff')); if (Math.abs(i) < 4) { B.set(8 + i, 8 + i, hex('#c8e0ff')); B.set(8 + i, 8 - i, hex('#c8e0ff')); } } break;
      case 'blizzard': for (let i = -3; i <= 3; i++) { B.set(6 + i, 6, hex('#e8f4ff')); B.set(6, 6 + i, hex('#e8f4ff')); } for (let i = 0; i < 3; i++) B.rect(4 + i, 11 + i, 10 - i * 2, 1, hex('#a8c4e0')); B.set(12, 5, hex('#e8f4ff')); B.set(13, 8, hex('#e8f4ff')); break;
      case 'rainbow': ['#ff5a5a', '#ffb040', '#ffe060', '#60d070', '#50a0ff'].forEach((c, k) => { for (let a = Math.PI; a <= Math.PI * 2; a += 0.08) B.set(Math.round(8 + Math.cos(a) * (6 - k)), Math.round(12 + Math.sin(a) * (6 - k)), hex(c)); }); break;
    }
    B.outline(0.45);
    c = B.canvas(); cache.set(key, c); return c;
  }
  function iconURL(name) { const k = 'url|' + name; let u = cache.get(k); if (!u) { u = icon(name).toDataURL(); cache.set(k, u); } return u; }
  function fishURL(sp, variant, L, locked) {
    const k = 'furl|' + sp.id + (variant || '') + L + (locked ? 'L' : ''); let u = cache.get(k);
    if (!u) { const s = fishSprite(sp, variant, L, 1); u = (locked ? silhouette(s) : s).toDataURL(); cache.set(k, u); }
    return u;
  }

  return { angler, Buf, hex, mix, shade, css, hash, vnoise, fbm, bayer, quant, fishSprite, silhouette, fisherman, boat, icon, iconURL, fishURL, SHAPES };
})();
