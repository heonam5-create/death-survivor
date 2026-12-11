/* FISHING LEGEND — 지역별 픽셀아트 배경 생성기 (물 위 + 수중 단면) */
FL.Scenery = (function () {
  const P = FL.Pix;
  const H = P.hex, mix = P.mix, shade = P.shade, quant = P.quant, fbm = P.fbm, hash = P.hash, vnoise = P.vnoise;

  const SKY = {
    morning: [['#4f6fae', 0], ['#c690a6', 0.55], ['#f6d2a0', 1]],
    day: [['#2f6fc8', 0], ['#6fa8e6', 0.55], ['#c6e2f4', 1]],
    evening: [['#252654', 0], ['#b8506a', 0.5], ['#f8a444', 1]],
    night: [['#03061a', 0], ['#0c1636', 0.6], ['#1c2a52', 1]],
  };
  const LIGHT = {
    morning: { m: 0.95, tint: [255, 190, 150], ta: 0.12 },
    day: { m: 1.0, tint: [255, 255, 255], ta: 0 },
    evening: { m: 0.78, tint: [255, 120, 60], ta: 0.2 },
    night: { m: 0.34, tint: [40, 60, 130], ta: 0.3 },
  };
  const WATER = {
    lake: { top: '#3c7c6a', deep: '#0e302c', plane: '#4f8c88', floor: '#3a3424', floor2: '#5a4c30' },
    valley: { top: '#4fa0b2', deep: '#123a48', plane: '#6ab0c0', floor: '#5a5a52', floor2: '#8a8a7a' },
    harbor: { top: '#2c6c8c', deep: '#08263c', plane: '#3e7ea2', floor: '#6a6450', floor2: '#9a9070' },
    tropical: { top: '#36c2d2', deep: '#0a3e74', plane: '#48d0e0', floor: '#e0d0a0', floor2: '#f0e4b8' },
    glacier: { top: '#3a6c8c', deep: '#06142a', plane: '#5a8aa8', floor: '#3a4048', floor2: '#5a6470' },
    canyon: { top: '#1c4a6a', deep: '#000207', plane: '#2a5a7a', floor: '#2a2630', floor2: '#3a3442' },
    golden: { top: '#d8a040', deep: '#2e1606', plane: '#f0c060', floor: '#c89838', floor2: '#f0d070' },
  };
  const SKY_MOD = {
    golden: { day: [['#e8a030', 0], ['#f8d070', 0.55], ['#fff0c0', 1]], evening: [['#6a2a3a', 0], ['#e87030', 0.5], ['#ffd060', 1]], morning: [['#c87040', 0], ['#f0b060', 0.5], ['#fff0c0', 1]] },
    tropical: { day: [['#1a78d8', 0], ['#58b8f0', 0.55], ['#c8f0ff', 1]] },
    canyon: { day: [['#3a4a62', 0], ['#6a7a92', 0.6], ['#a0aabb', 1]], morning: [['#3a4060', 0], ['#8a7a8a', 0.6], ['#c0a8a0', 1]] },
    glacier: { day: [['#5a8ac8', 0], ['#a0c4e8', 0.55], ['#e8f4ff', 1]] },
  };

  function grad(stops, t) {
    for (let i = 1; i < stops.length; i++) if (t <= stops[i][1]) { const a = stops[i - 1], b = stops[i]; return mix(H(a[0]), H(b[0]), (t - a[1]) / (b[1] - a[1])); }
    return H(stops[stops.length - 1][0]);
  }

  function build(regionId, pointIdx, time, W, worldH, surfaceY, pxPerM, opt) {
    opt = opt || {};
    const B = new P.Buf(W, worldH);
    const L = LIGHT[time];
    const lit = c => { const m = [c[0] * L.m, c[1] * L.m, c[2] * L.m]; return mix(m, L.tint, L.ta); };
    const seed = regionId.length * 31 + pointIdx * 7;
    const shoreY = Math.round(surfaceY - Math.max(22, surfaceY * 0.24));
    const wc = WATER[regionId];
    const sky = (SKY_MOD[regionId] && SKY_MOD[regionId][time]) || SKY[time];

    // ── 하늘 ──
    for (let y = 0; y < shoreY; y++) {
      const c0 = grad(sky, y / shoreY);
      for (let x = 0; x < W; x++) B.set(x, y, quant(c0, x, y, 7));
    }
    if (time === 'night') {
      for (let i = 0; i < W * shoreY / 40; i++) { const x = (hash(i, 1, seed) * W) | 0, y = (hash(i, 2, seed) * shoreY * 0.9) | 0; const b = 150 + hash(i, 3, seed) * 105; B.set(x, y, [b, b, b + 10]); }
      if (regionId === 'glacier' || regionId === 'golden') { // 오로라
        const ac = regionId === 'golden' ? [255, 200, 90] : [80, 255, 160];
        for (let x = 0; x < W; x++) { const yc = shoreY * 0.3 + Math.sin(x * 0.05) * 10 + vnoise(x * 0.04, 0, 5) * 14; for (let k = 0; k < 18; k++) { const y = Math.round(yc + k); const a = (1 - k / 18) * 0.5 * (0.6 + 0.4 * Math.sin(x * 0.2)); if (P.bayer(x, y) < a) B.blend(x, y, ac, 0.55); } }
      }
    }
    // 해/달
    const sunPos = { morning: [W * 0.22, shoreY * 0.62, 7, '#ffe8b0'], day: [W * 0.8, shoreY * 0.22, 6, '#fffbe8'], evening: [W * 0.5, shoreY * 0.8, 11, '#ffb040'], night: [W * 0.78, shoreY * 0.2, 6, '#f0ecd4'] }[time];
    if (regionId !== 'canyon' || time === 'night') {
      const [sx, sy, sr, scol] = sunPos; const sc = H(scol);
      for (let y = -sr * 3; y <= sr * 3; y++) for (let x = -sr * 3; x <= sr * 3; x++) { const d = Math.sqrt(x * x + y * y); if (d < sr) B.set(sx + x, sy + y, d > sr - 1.2 ? shade(sc, 0.92) : sc); else if (d < sr * 3 && sy + y < shoreY) { const a = (1 - d / (sr * 3)) * 0.35; if (P.bayer(sx + x, sy + y) < a * 1.6) B.blend(sx + x, sy + y, sc, 0.4); } }
      if (time === 'night') { B.set(sx - 2, sy - 1, shade(sc, 0.85)); B.set(sx + 1, sy + 2, shade(sc, 0.85)); }
    }
    // 구름
    const cloudC = { morning: [250, 200, 190], day: [250, 252, 255], evening: [250, 150, 110], night: [60, 70, 100] }[time];
    const cloudAmt = { lake: 0.55, valley: 0.55, harbor: 0.52, tropical: 0.6, glacier: 0.5, canyon: 0.42, golden: 0.55 }[regionId];
    for (let y = 0; y < shoreY * 0.75; y++) for (let x = 0; x < W; x++) {
      const n = fbm(x * 0.025, y * 0.07, seed + 3, 4) - (1 - y / (shoreY * 0.75)) * 0.12;
      if (n > cloudAmt) { const k = Math.min(1, (n - cloudAmt) * 6); const shd = (fbm(x * 0.025, (y - 2) * 0.07, seed + 3, 4) > n) ? 0.85 : 1.04; if (P.bayer(x, y) < k + 0.25) B.set(x, y, quant(shade(cloudC, shd), x, y, 7)); }
    }

    // ── 먼 지형 ──
    const ridge = (x, base, amp, f, s) => base - fbm(x * f, 0, s, 3) * amp - vnoise(x * f * 6, 1, s) * amp * 0.06;
    const fillRidge = (base, amp, f, s, cTop, cBot, snow) => {
      for (let x = 0; x < W; x++) {
        const ry = Math.round(ridge(x, base, amp, f, s));
        for (let y = ry; y < shoreY; y++) {
          const t = (y - ry) / Math.max(1, shoreY - ry);
          let c = mix(H(cTop), H(cBot), t);
          const slope = ridge(x + 3, base, amp, f, s) - ridge(x - 3, base, amp, f, s);
          if (slope > 1.2) c = shade(c, 1.1); else if (slope < -1.2) c = shade(c, 0.86);
          if (snow && y - ry < snow * (0.6 + vnoise(x * 0.2, 0, s) * 0.8)) c = mix(H('#f0f4f8'), H('#c0d0e0'), slope < 0 ? 0.6 : 0);
          B.set(x, y, quant(lit(c), x, y, 7));
        }
      }
    };
    const pine = (px, by, h, c) => {
      const cc = H(c);
      for (let j = 0; j < h; j++) { const w = Math.round((j / h) * h * 0.38 * (1 + ((j % 4) === 3 ? 0.25 : 0))); for (let i = -w; i <= w; i++) { const sh = i < 0 ? 0.82 : 1.05; B.set(px + i, by - h + j, quant(lit(shade(cc, sh * (j % 4 === 0 ? 0.9 : 1))), px + i, j, 7)); } }
      B.rect(px, by, 1, 2, lit(H('#3a2618')));
    };
    const palm = (px, by, h, lean) => {
      let x = px, y = by;
      for (let j = 0; j < h; j++) { x += lean * (j / h); y -= 1; B.set(x, y, lit(H(j % 3 ? '#8a6a3a' : '#6a4a2a'))); B.set(x + 1, y, lit(H('#a07a48'))); }
      for (let k = 0; k < 6; k++) { const a = -Math.PI + k * Math.PI / 5 + 0.15; for (let i = 0; i < h * 0.45; i++) { const fx = x + Math.cos(a) * i, fy = y + Math.sin(a) * i * 0.5 + i * i * 0.012; B.set(fx, fy, lit(H(i % 2 ? '#2a8a3a' : '#3aa048'))); B.set(fx, fy + 1, lit(H('#1a6a2a'))); } }
    };

    const fb = shoreY;
    if (regionId === 'lake') {
      fillRidge(fb - 18, 30, 0.018, seed, '#7080b0', '#9aa8c8');
      fillRidge(fb - 6, 18, 0.03, seed + 5, '#3e5a5a', '#5a7a6a');
      for (let x = -2; x < W + 4; x += 5) pine(x + ((hash(x, 0, 9) * 3) | 0), fb, 8 + ((hash(x, 1, 9) * 9) | 0), hash(x, 2, 9) > 0.5 ? '#2a4a34' : '#345a3e');
      // 오두막
      const cx = Math.round(W * 0.68), cyb = fb - 1; B.rect(cx, cyb - 8, 16, 8, lit(H('#6a4428'))); for (let j = 0; j < 6; j++) B.rect(cx - 2 + j, cyb - 9 - j, 20 - j * 2, 1, lit(H('#5a2a20'))); B.rect(cx + 6, cyb - 5, 3, 5, lit(H('#3a2414'))); B.rect(cx + 11, cyb - 6, 3, 2, time === 'night' || time === 'evening' ? H('#ffd070') : lit(H('#8ab0c8')));
    } else if (regionId === 'valley') {
      fillRidge(fb - 40, 30, 0.02, seed, '#5a7088', '#6a8a8a', 6);
      for (let x = 0; x < W; x++) { // 양쪽 절벽
        const lh = Math.round(shoreY * (0.95 - x / (W * 0.32)) + fbm(x * 0.1, 0, 4, 3) * 10), rh = Math.round(shoreY * (0.95 - (W - x) / (W * 0.3)) + fbm(x * 0.1, 0, 6, 3) * 10);
        const top = Math.max(0, shoreY - Math.max(lh, rh));
        for (let y = top; y < shoreY && (lh > 0 || rh > 0); y++) { const n = fbm(x * 0.12, y * 0.12, 8, 3); let c = mix(H('#3a4234'), H('#6a6e5a'), n); if (n > 0.6) c = H('#2e5a2e'); B.set(x, y, quant(lit(c), x, y, 7)); }
      }
      for (let x = 2; x < W * 0.3; x += 4) pine(x, Math.round(shoreY - shoreY * (0.95 - x / (W * 0.32)) * 0.98) + 2, 7 + ((hash(x, 4, 2) * 6) | 0), '#28482e');
      for (let x = Math.round(W * 0.72); x < W; x += 4) pine(x, Math.round(shoreY - shoreY * (0.95 - (W - x) / (W * 0.3)) * 0.98) + 2, 7 + ((hash(x, 4, 3) * 6) | 0), '#28482e');
      const wx = Math.round(W * 0.48); for (let y = Math.round(shoreY * 0.25); y < shoreY; y++) for (let x = wx - 7; x < wx + 7; x++) B.set(x, y, quant(lit(mix(H('#e8f4ff'), H('#9ac8e0'), hash(x, y >> 2, 1))), x, y, 7));
      for (let x = wx - 7; x < wx + 7; x++) B.set(x, Math.round(shoreY * 0.25) - 1, lit(H('#4a4a3a')));
    } else if (regionId === 'harbor') {
      fillRidge(fb - 6, 14, 0.02, seed, '#6a7a90', '#8090a4');
      for (let x = 4; x < W * 0.45; x += 6) { const h = 4 + ((hash(x, 3, 3) * 6) | 0); B.rect(x, fb - h - 2, 5, h, lit(H(['#d8c8b0', '#c8a890', '#e0e0d8', '#b8b0a0'][x % 4]))); B.rect(x, fb - h - 3, 5, 1, lit(H(['#a04030', '#305080', '#606060'][x % 3]))); if (time === 'night' || time === 'evening') B.set(x + 2, fb - h, H('#ffd070')); }
      // 등대
      const lx = Math.round(W * 0.84);
      for (let y = 0; y < 14; y++) B.rect(lx - 10 + y, fb - 14 + y, W - lx + 12, 1, lit(H('#4a4a42')));
      for (let y = 0; y < 26; y++) { const w = 3 + Math.round(y / 10); B.rect(lx - w, fb - 40 + y, w * 2, 1, lit(H(((y / 5) | 0) % 2 ? '#c83a2a' : '#f0f0e8'))); }
      B.rect(lx - 3, fb - 44, 6, 4, H(time === 'night' || time === 'evening' ? '#fff0a0' : '#c0d0d8')); B.rect(lx - 4, fb - 45, 8, 1, lit(H('#303030')));
      if (time === 'night' || time === 'evening') for (let i = 1; i < 30; i++) { B.blend(lx - 3 - i, fb - 43 + Math.round(i * 0.1), [255, 240, 160], 0.4 * (1 - i / 30)); B.blend(lx - 3 - i, fb - 42 + Math.round(i * 0.1), [255, 240, 160], 0.3 * (1 - i / 30)); }
    } else if (regionId === 'tropical') {
      const ix = Math.round(W * 0.72);
      for (let x = ix - 30; x < ix + 30; x++) { const h = Math.round(Math.max(0, 8 * Math.cos((x - ix) / 30 * Math.PI / 2))); for (let y = fb - h; y < fb; y++) B.set(x, y, quant(lit(H(y > fb - 3 ? '#f0e0a8' : '#3a9a4a')), x, y, 7)); }
      palm(ix - 6, fb - 6, 16, 0.5); palm(ix + 8, fb - 5, 13, -0.4);
    } else if (regionId === 'glacier') {
      fillRidge(fb - 24, 34, 0.022, seed, '#d8e4f0', '#90a8c0', 40);
      for (let k = 0; k < 4; k++) { const bx = Math.round(W * (0.15 + k * 0.25 + hash(k, 1, 5) * 0.1)), bw = 10 + ((hash(k, 2, 5) * 14) | 0), bh = 6 + ((hash(k, 3, 5) * 10) | 0); for (let x = -bw; x <= bw; x++) { const h = Math.round(bh * (1 - Math.abs(x) / bw) * (0.7 + vnoise(x * 0.3, k, 4) * 0.5)); for (let y = 0; y < h; y++) B.set(bx + x, fb - 1 - y, quant(lit(H(x < 0 ? '#c8dcf0' : '#f4faff')), x, y, 7)); } }
    } else if (regionId === 'canyon') {
      for (let k = 0; k < 3; k++) { const bx = Math.round(W * (0.2 + k * 0.32)); for (let x = -6; x <= 6; x++) { const h = Math.round((14 + k * 6) * (1 - Math.abs(x) / 7) + hash(x, k, 1) * 3); for (let y = 0; y < h; y++) B.set(bx + x, fb - 1 - y, quant(lit(H(x < 0 ? '#2a2a34' : '#3a3a48')), x, y, 7)); } }
    } else if (regionId === 'golden') {
      for (let k = 0; k < 3; k++) { // 떠 있는 섬과 신전 기둥
        const bx = Math.round(W * (0.18 + k * 0.33)), by = Math.round(fb - 20 - k % 2 * 14), bw = 12 + k * 3;
        for (let x = -bw; x <= bw; x++) { const d = Math.round((bw - Math.abs(x)) * 0.6); for (let y = 0; y < d; y++) B.set(bx + x, by + y, quant(lit(H('#8a6a3a')), x, y, 7)); B.set(bx + x, by - 1, lit(H('#4aa050'))); }
        for (let p = -1; p <= 1; p++) { B.rect(bx + p * 6 - 1, by - 10, 3, 10, lit(H('#f0e0b0'))); B.rect(bx + p * 6 - 1, by - 10, 1, 10, lit(H('#c8b070'))); }
        B.rect(bx - 9, by - 12, 19, 2, lit(H('#fff0c8')));
      }
    }
    // 수평선 실루엣 띠
    for (let x = 0; x < W; x++) B.set(x, shoreY - 1, quant(lit(shade(grad(sky, 1), 0.8)), x, 0, 7));

    // ── 먼 수면 (반사) ──
    const plane = H(wc.plane);
    for (let y = shoreY; y < surfaceY; y++) {
      const t = (y - shoreY) / (surfaceY - shoreY);
      const ry = shoreY - 1 - Math.round((y - shoreY) * 1.6);
      for (let x = 0; x < W; x++) {
        const rx = x + Math.round(Math.sin(y * 0.9 + x * 0.05) * (1 + t * 2));
        const rc = ry >= 0 ? B.get(Math.max(0, Math.min(W - 1, rx)), ry) : null;
        let c = mix(lit(plane), rc ? [rc[0], rc[1], rc[2]] : lit(plane), 0.55 - t * 0.35);
        c = shade(c, 0.92 - t * 0.12);
        if (((y + (x >> 3)) % 5 === 0) && hash(x >> 2, y, 3) > 0.55) c = shade(c, 1.18);
        B.set(x, y, quant(c, x, y, 7));
      }
    }
    // 해·달 빛길
    if (regionId !== 'canyon' || time === 'night') {
      const sx = sunPos[0];
      for (let y = shoreY; y < surfaceY; y++) for (let x = sx - 5 - (y - shoreY) * 0.2; x < sx + 5 + (y - shoreY) * 0.2; x++) if (hash(x | 0, y, 9) > 0.55 && (y & 1)) B.blend(x, y, H(sunPos[3]), 0.55);
    }

    // ── 수중 ──
    const top = H(wc.top), deep = H(wc.deep);
    const waterH = worldH - surfaceY;
    const nightK = time === 'night' ? 0.5 : time === 'evening' ? 0.8 : 1;
    for (let y = surfaceY; y < worldH; y++) {
      const d = (y - surfaceY) / waterH;
      let c = mix(top, deep, Math.pow(d, 0.7));
      c = shade(c, nightK + (1 - nightK) * d * 0.5);
      if (time !== 'night') c = mix(c, L.tint, L.ta * 0.4 * (1 - d));
      for (let x = 0; x < W; x++) B.set(x, y, quant(c, x, y, 6));
    }
    // 원경 수중 지형 실루엣 (깊이감)
    for (let layer = 0; layer < 2; layer++) {
      const amp = waterH * (layer ? 0.22 : 0.38), base = worldH - 4;
      for (let x = 0; x < W; x++) {
        const ry = Math.round(base - fbm(x * (0.012 + layer * 0.01), layer * 3, seed + 40 + layer, 4) * amp - amp * 0.25);
        for (let y = Math.max(surfaceY, ry); y < worldH; y++) {
          const d = (y - surfaceY) / waterH; const bg = mix(top, deep, Math.pow(d, 0.7));
          let c = mix(bg, layer ? shade(deep, 0.75) : mix(top, deep, 0.5), layer ? 0.45 : 0.28);
          if (y - ry < 2) c = shade(c, 1.12);
          B.set(x, y, quant(shade(c, nightK + (1 - nightK) * d * 0.5), x, y, 6));
        }
      }
    }
    // 바닥
    const floorY = worldH - 1;
    const fA = H(wc.floor), fB = H(wc.floor2);
    const groundAt = x => Math.round(floorY - 10 - fbm(x * 0.03, 0, seed + 11, 4) * 22 - (x < W * 0.3 ? (W * 0.3 - x) * 0.2 : 0));
    const dK = y => nightK * (1 - Math.max(0, (y - surfaceY) / waterH) * 0.55);
    for (let x = 0; x < W; x++) {
      const gy = groundAt(x);
      for (let y = gy; y < worldH; y++) {
        const n = fbm(x * 0.15, y * 0.2, seed + 13, 3);
        let c = mix(fA, fB, n);
        if (y === gy) c = shade(c, 1.2);
        if (hash(x, y, 4) < 0.06) c = shade(c, 0.75);
        const k = dK(y);
        B.set(x, y, quant(mix(shade(c, k), deep, 0.25), x, y, 7));
      }
    }
    // 바위
    const rockC = regionId === 'golden' ? '#a07830' : regionId === 'glacier' ? '#4a5260' : regionId === 'tropical' ? '#8a8070' : '#4a4a44';
    for (let k = 0; k < 7; k++) {
      const rx = Math.round(hash(k, 7, seed) * W), rw = 5 + ((hash(k, 8, seed) * 12) | 0), rh = 4 + ((hash(k, 9, seed) * 8) | 0), ry = groundAt(rx) + 2;
      for (let y = -rh; y <= 0; y++) for (let x = -rw; x <= rw; x++) { const e = x * x / (rw * rw) + y * y / (rh * rh); if (e > 1 + vnoise(x * 0.4, y * 0.4, k) * 0.3) continue; let c = shade(H(rockC), x < 0 ? 1.15 : 0.9); if (y > -2) c = shade(c, 0.75); if (vnoise(x * 0.5, y * 0.5, k + 3) > 0.62) c = shade(c, regionId === 'tropical' ? 1 : 0.8); B.set(rx + x, ry + y, quant(mix(shade(c, dK(ry)), deep, 0.2), x, y, 7)); }
    }
    // 지역별 수중 장식
    const plant = (px, py, h, col, curl) => { for (let j = 0; j < h; j++) { const x = px + Math.round(Math.sin(j * 0.35 + px) * curl), y = py - j; B.set(x, y, quant(shade(H(col), dK(y) * (j % 3 ? 1 : 0.85)), x, y, 7)); if (j % 3 === 0) B.set(x + (j % 6 ? 1 : -1), y, quant(shade(H(col), dK(y) * 1.1), x, y, 7)); } };
    if (regionId === 'lake' || regionId === 'valley' || regionId === 'harbor') {
      for (let k = 0; k < 26; k++) { const px = Math.round(hash(k, 1, seed + 2) * W); plant(px, groundAt(px), 8 + ((hash(k, 2, seed) * (regionId === 'valley' ? 10 : 26)) | 0), regionId === 'harbor' ? (k % 2 ? '#6a5a2a' : '#4a6a3a') : (k % 2 ? '#3a6a2a' : '#4a7a3a'), 1.5); }
    }
    if (regionId === 'valley') for (let k = 0; k < 40; k++) { const px = Math.round(hash(k, 3, 1) * W), py = groundAt(px) - 1; B.circle(px, py, 1 + ((hash(k, 4, 1) * 2) | 0), quant(shade(H(['#8a8a80', '#6a6a60', '#a09a88'][k % 3]), dK(py)), px, py, 7)); }
    if (regionId === 'tropical' || regionId === 'golden') {
      const cols = regionId === 'golden' ? ['#f0c040', '#e09020', '#fff0a0'] : ['#e85a7a', '#f0a040', '#a060d0', '#40c0b0', '#f06040'];
      for (let k = 0; k < 18; k++) { // 가지 산호
        const px = Math.round(hash(k, 5, seed) * W), py = groundAt(px), col = H(cols[k % cols.length]);
        const br = (x, y, len, a, d) => { for (let i = 0; i < len; i++) { x += Math.cos(a); y += Math.sin(a); B.set(x, y, quant(shade(col, dK(y) * (i % 2 ? 1 : 0.85)), x | 0, y | 0, 7)); B.set(x + 1, y, quant(shade(col, dK(y) * 0.75), x | 0, y | 0, 7)); } if (d > 0) { br(x, y, len * 0.7, a - 0.5, d - 1); br(x, y, len * 0.7, a + 0.5, d - 1); } };
        br(px, py, 4 + hash(k, 6, 1) * 4, -Math.PI / 2, 3);
      }
    }
    if (regionId === 'glacier') { for (let x = 0; x < W; x++) { const h = Math.round(6 + fbm(x * 0.06, 1, 4, 3) * 24); for (let y = surfaceY; y < surfaceY + h && x < W * 0.4; y++) B.set(x, y, quant(mix(H('#c8e0f0'), H('#6a9ac0'), (y - surfaceY) / h), x, y, 7)); } }
    if (regionId === 'canyon') {
      for (let y = surfaceY + 20; y < worldH; y++) { const d = (y - surfaceY) / waterH; const lw = Math.round(8 + d * W * 0.22 + fbm(y * 0.03, 0, 2, 4) * 26), rw = Math.round(8 + d * W * 0.2 + fbm(y * 0.03, 5, 2, 4) * 26); for (let x = 0; x < lw; x++) B.set(x, y, quant(shade(mix(H('#2a2a38'), H('#14141c'), d), x > lw - 2 ? 1.25 : (vnoise(x * 0.3, y * 0.3, 1) > 0.6 ? 0.8 : 1)), x, y, 7)); for (let x = W - rw; x < W; x++) B.set(x, y, quant(shade(mix(H('#2a2a38'), H('#14141c'), d), x < W - rw + 2 ? 1.2 : 1), x, y, 7)); }
      for (let k = 0; k < 60; k++) { const x = Math.round(hash(k, 1, 77) * W), y = Math.round(surfaceY + waterH * (0.35 + hash(k, 2, 77) * 0.65)); const a = B.get(x, y); if (a) B.set(x, y, H(['#40f0d0', '#80a0ff', '#f060f0'][k % 3])); }
      const vx = Math.round(W * 0.58), vy = groundAt(vx); for (let j = 0; j < 14; j++) B.rect(vx - 3 + (j >> 2), vy - j, 6 - (j >> 1), 1, quant(H('#2a2420'), vx, j, 7));
    }
    if (regionId === 'golden') {
      for (let k = 0; k < 3; k++) { const px = Math.round(W * (0.25 + k * 0.28)), py = groundAt(px); const h = 18 + k * 8 - (k === 1 ? 12 : 0); B.rect(px - 3, py - h, 7, h, quant(shade(H('#e8d8a0'), dK(py)), px, py, 7)); B.rect(px - 3, py - h, 2, h, quant(shade(H('#b8a060'), dK(py)), px, py, 7)); B.rect(px - 5, py - h - 2, 11, 2, quant(shade(H('#fff0c0'), dK(py)), px, py, 7)); }
      for (let k = 0; k < 25; k++) { const px = Math.round(hash(k, 9, 3) * W), py = groundAt(px) - 1; B.set(px, py, H('#fff4b0')); B.set(px + 1, py, H('#f0c040')); }
    }
    // 선착장/방파제 기둥(연안 포인트)
    if (opt.shore) {
      const postC = regionId === 'harbor' ? '#7a7a72' : regionId === 'valley' ? '#5a5a50' : regionId === 'glacier' ? '#d0e4f4' : '#5a3e24';
      if (regionId === 'lake' || regionId === 'golden') for (const px of [8, 30, 52]) for (let y = surfaceY - 6; y < groundAt(px) + 2; y++) { B.rect(px, y, 4, 1, quant(y > surfaceY ? shade(H(postC), dK(y) * 0.9) : lit(H(postC)), px, y, 7)); B.set(px, y, shade(H(postC), 0.6)); B.set(px + 3, y, shade(H(postC), 1.2)); }
      if (regionId === 'harbor') for (let x = 0; x < 70; x++) { const top = surfaceY - 10 + Math.round(x * 0.05); for (let y = top; y < groundAt(x) + 1; y++) { const n = vnoise(x * 0.3, y * 0.3, 2); B.set(x, y, quant(shade(H(postC), (y > surfaceY ? dK(y) : 1) * (n > 0.6 ? 0.8 : 1) * (x > 66 ? 0.7 : 1)), x, y, 7)); } }
      if (regionId === 'valley') for (let x = 0; x < 62; x++) { const top = surfaceY - 12 + Math.round(Math.pow(x / 62, 2) * 8); const bot = surfaceY + Math.round(20 * (1 - x / 62)); for (let y = top; y < bot; y++) B.set(x, y, quant(shade(H('#6a6858'), (vnoise(x * 0.25, y * 0.25, 4) > 0.55 ? 0.8 : 1) * (y > surfaceY ? dK(y) : 1)), x, y, 7)); }
    }
    return { canvas: B.canvas(), shoreY, groundAt };
  }

  return { build, WATER };
})();
