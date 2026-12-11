/* FISHING LEGEND — 다이나믹 날씨 연출
   · 날씨마다 목표 연출값(VIS)이 있고, 현재값이 몇 초에 걸쳐 서서히 따라가므로 날씨가 자연스럽게 전환됩니다.
   · 기존 배경(scenery.js)은 그대로 두고, 그 위에 구름·강수·안개·번개·무지개·탁도를 덧입힙니다. */
FL.Weather = (function () {
  const P = FL.Pix;
  // cloud: 구름 덮임, dark: 어두움, rain/snow: 강수 강도, fog: 안개, mist: 물안개, wind: 바람, light: 수중 빛줄기, murk: 수중 탁도, bolt: 번개 빈도, rainbow, cold: 차가운 색조, haze: 시야 흐림
  const VIS = {
    clear: { cloud: 0.1, wind: 0.15, light: 1 },
    cloudy: { cloud: 0.7, dark: 0.15, wind: 0.35, light: 0.55, murk: 0.03 },
    rain: { cloud: 0.8, dark: 0.25, rain: 0.35, wind: 0.3, light: 0.4, murk: 0.06 },
    shower: { cloud: 1, dark: 0.38, rain: 1, wind: 0.5, light: 0.28, murk: 0.14, haze: 0.22 },
    wind: { cloud: 0.5, dark: 0.08, wind: 1, light: 0.7, murk: 0.08 },
    storm: { cloud: 1, dark: 0.55, rain: 0.85, wind: 0.9, light: 0.15, murk: 0.2, bolt: 0.22, haze: 0.12 },
    thunder: { cloud: 1, dark: 0.5, rain: 0.6, wind: 0.7, light: 0.2, murk: 0.15, bolt: 1 },
    fog: { cloud: 0.4, dark: 0.08, fog: 1, wind: 0.05, light: 0.45, murk: 0.1 },
    mist: { cloud: 0.2, mist: 1, wind: 0.05, light: 0.8, cold: 0.15 },
    snow: { cloud: 0.8, dark: 0.12, snow: 0.6, wind: 0.25, light: 0.5, cold: 0.55 },
    blizzard: { cloud: 1, dark: 0.3, snow: 1, wind: 1, fog: 0.5, light: 0.25, cold: 0.8, murk: 0.1, haze: 0.2 },
    rainbow: { cloud: 0.25, wind: 0.15, light: 1.1, rainbow: 1 },
  };
  const KEYS = ['cloud', 'dark', 'rain', 'snow', 'fog', 'mist', 'wind', 'light', 'murk', 'bolt', 'rainbow', 'cold', 'haze'];
  const X = {}; KEYS.forEach(k => { X[k] = 0; }); X.light = 1;
  let inited = false;
  const parts = [];           // 강수 입자 (고정 상한)
  const MAX_P = 320;
  let bolt = null, boltCD = 4, snowAcc = 0, gust = 0;
  const clouds = [];
  let cloudSpr = null;

  function target(wid) { return VIS[wid] || VIS.clear; }
  function snapTo(wid) { const t = target(wid); KEYS.forEach(k => { X[k] = t[k] || 0; }); if (t.light == null) X.light = 1; parts.length = 0; inited = true; }

  // 픽셀 구름 스프라이트 (밝은 것/어두운 것)
  function makeClouds() {
    cloudSpr = [];
    for (let i = 0; i < 4; i++) {
      const w = 36 + i * 12, h = 12 + i * 3, B = new P.Buf(w, h), B2 = new P.Buf(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = (x - w / 2) / (w / 2), dy = (y - h * 0.65) / (h * 0.65);
        const n = P.fbm(x * 0.12, y * 0.2, 50 + i, 3);
        const v = 1 - (dx * dx + dy * dy * 1.6) + (n - 0.5) * 0.9;
        if (v <= 0.15) continue;
        const top = y < h * 0.45 ? 1.0 : 0.86;
        const a = Math.min(1, (v - 0.15) * 3);
        if (P.bayer(x, y) > a + 0.2) continue;
        B.set(x, y, P.quant(P.shade([236, 240, 246], top), x, y, 8), 235);
        B2.set(x, y, P.quant(P.shade([70, 76, 92], top), x, y, 8), 240);
      }
      cloudSpr.push({ light: B.canvas(), dark: B2.canvas() });
    }
  }
  function ensureClouds(W, shoreY) {
    if (!cloudSpr) makeClouds();
    if (clouds.length) return;
    for (let i = 0; i < 7; i++) clouds.push({ x: Math.random() * (W + 80) - 40, y: 4 + Math.random() * Math.max(10, shoreY * 0.55), s: i % 4, k: 0.6 + Math.random() * 0.8 });
  }
  // 배경의 나무·산·지붕 윗면을 찾아 눈 쌓임 마스크를 만든다
  function snowMask(bg, W, shoreY) {
    if (bg.snowMask) return bg.snowMask;
    const g = bg.canvas.getContext('2d'), y0 = Math.max(1, shoreY - 80);
    const im = g.getImageData(0, y0 - 1, W, shoreY - y0 + 1).data;
    const B = new P.Buf(W, shoreY);
    const px = (x, y) => { const i = ((y - y0 + 1) * W + x) * 4; return [im[i], im[i + 1], im[i + 2]]; };
    for (let x = 0; x < W; x++) {
      let found = 0;
      for (let y = y0; y < shoreY - 1 && found < 2; y++) {
        const a = px(x, y - 1), b = px(x, y);
        const d = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
        const lb = b[0] + b[1] + b[2], la = a[0] + a[1] + a[2];
        if (d > 70 && lb < la) { B.set(x, y, [248, 252, 255], 235); if (P.bayer(x, y) < 0.6) B.set(x, y + 1, [228, 236, 246], 200); found++; y += 6; }
      }
    }
    bg.snowMask = B.canvas();
    return bg.snowMask;
  }

  function update(dt, S) {
    const wid = S.weather;
    if (!inited) snapTo(wid);
    const t = target(wid), k = Math.min(1, dt / 5);          // 약 5초에 걸친 부드러운 전환
    KEYS.forEach(key => { const tv = t[key] != null ? t[key] : (key === 'light' ? 1 : 0); X[key] += (tv - X[key]) * k; });
    // 소나기·천둥 등은 비가 강해졌다 약해졌다 한다
    gust = 0.5 + 0.5 * Math.sin(S.t * 0.23) * Math.sin(S.t * 0.071 + 1.3);
    const rainNow = X.rain * (wid === 'shower' || wid === 'thunder' ? 0.55 + 0.45 * gust : 0.85 + 0.15 * gust);
    X.rainNow = rainNow;
    const windNow = X.wind * (0.75 + 0.35 * Math.sin(S.t * 0.9) * Math.sin(S.t * 0.37));
    X.windNow = windNow;
    // 강수 입자 생성
    const cy = S.camY, W = S.W;
    const rainN = rainNow * 190 * dt, snowN = X.snow * (wid === 'blizzard' ? 170 : 55) * dt;
    for (let i = 0; i < rainN * (0.6 + Math.random() * 0.8) && parts.length < MAX_P; i++) parts.push({ r: 1, x: Math.random() * (W + 60) - 30 + windNow * 30, y: cy - 4 - Math.random() * 20, vx: -windNow * 70 - 15, vy: 230 + rainNow * 110, l: 3 + Math.round(rainNow * 4) });
    for (let i = 0; i < snowN * (0.6 + Math.random() * 0.8) && parts.length < MAX_P; i++) parts.push({ r: 0, x: Math.random() * (W + 120) - 20 + windNow * 60, y: cy - 4 - Math.random() * 10, vx: -windNow * 90 - 4, vy: 16 + Math.random() * 14 + X.snow * 10, s: Math.random() < 0.35 ? 2 : 1, ph: Math.random() * 6, bz: wid === 'blizzard' });
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      if (p.r) { p.x += p.vx * dt; p.y += p.vy * dt; }
      else { p.ph += dt * 2; p.x += (p.vx + Math.sin(p.ph) * 6) * dt; p.y += p.vy * dt; }
      if (p.y >= S.surfaceY || p.y > cy + S.H + 4 || p.x < -40) {
        if (p.r && p.y >= S.surfaceY && Math.random() < 0.35) S.ripple(p.x, X.rainNow > 0.6);
        parts.splice(i, 1);
      }
    }
    // 번개
    if (X.bolt > 0.05) {
      boltCD -= dt;
      if (boltCD <= 0) {
        boltCD = (4 + Math.random() * 10) / Math.max(0.2, X.bolt);
        const dist = 0.25 + Math.random() * 0.75;
        bolt = { t: 0, x: 15 + Math.random() * (W - 30), dist, seed: Math.random() * 999, pulses: 1 + Math.floor(Math.random() * 3) };
        FL.Audio.thunder(1.25 - dist, 0.35 + dist * 2.6);
        if (S.approacher && Math.random() < 0.5 && S.approacher.state === 'approach') S.approacher.loseInterest();   // 번개에 놀람
      }
    }
    if (bolt) { bolt.t += dt; if (bolt.t > 0.55) bolt = null; }
    // 눈 쌓임
    if (X.snow > 0.2) snowAcc = Math.min(1, snowAcc + dt * 0.02 * X.snow); else snowAcc = Math.max(0, snowAcc - dt * 0.004);
    // 구름 이동
    for (const c of clouds) { c.x -= (2 + X.windNow * 22) * c.k * dt; const w = cloudSpr ? cloudSpr[c.s].light.width : 60; if (c.x < -w - 10) { c.x = W + 10 + Math.random() * 40; c.y = 4 + Math.random() * Math.max(10, S.shoreY * 0.55); } }
    // 환경음
    FL.Audio.ambience({
      wind: Math.min(1, X.windNow * 0.9 + X.snow * (wid === 'blizzard' ? 0.6 : 0.1)),
      rain: Math.min(1, rainNow), surf: Math.min(1, X.wind * 0.5 + X.dark * 0.6),
      birds: S.time === 'night' ? 0 : Math.max(0, 1 - X.cloud * 1.2 - X.rain * 2 - X.snow * 2 - X.fog) * (S.region.id === 'canyon' ? 0 : 1),
      blizzard: wid === 'blizzard' ? X.snow : 0,
    });
  }
  // 번개의 순간 밝기 (깜빡임 포함)
  function boltLight() {
    if (!bolt) return 0;
    const t = bolt.t; let v = 0;
    for (let i = 0; i < bolt.pulses; i++) { const c = i * 0.12; if (t >= c && t < c + 0.08) v = Math.max(v, 1 - (t - c) / 0.08); }
    if (t < 0.5) v = Math.max(v, 0.25 * (1 - t / 0.5));
    return v * (1.2 - bolt.dist);
  }

  // ───── 배경 위 (하늘·원경) ─────
  function back(g, S, bg, cy) {
    const W = S.W, sy = S.surfaceY - cy, shY = S.shoreY - cy, night = S.time === 'night';
    ensureClouds(W, S.shoreY);
    // 하늘 조명: 구름이 덮이면 차분하게, 폭풍이면 어둡게
    if (sy > 0) {
      const a = X.cloud * 0.16 + X.dark * 0.42;
      if (a > 0.01) { g.fillStyle = night ? `rgba(8,12,24,${a})` : `rgba(${Math.round(120 - X.dark * 80)},${Math.round(128 - X.dark * 80)},${Math.round(142 - X.dark * 70)},${a})`; g.fillRect(0, 0, W, sy); }
      if (X.cold > 0.02) { g.fillStyle = `rgba(150,190,240,${X.cold * 0.12})`; g.fillRect(0, 0, W, sy); }
      // 무지개
      if (X.rainbow > 0.02 && !night) drawRainbow(g, S, cy);
      // 번개 줄기와 하늘 조명
      const bl = boltLight();
      if (bolt && bolt.t < 0.3 && bl > 0.15) drawBolt(g, S, cy);
      if (bl > 0.01) {
        g.globalCompositeOperation = 'lighter';
        const gr = g.createRadialGradient(bolt.x, shY - 40, 5, bolt.x, shY - 40, 170);
        gr.addColorStop(0, `rgba(190,205,255,${bl * (night ? 0.55 : 0.32)})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(0, 0, W, sy + 2);
        g.fillStyle = `rgba(200,215,255,${bl * 0.35})`;   // 수면 반사
        for (let y = Math.max(shY, 0); y < sy; y += 2) g.fillRect(bolt.x - 3 + Math.sin(y * 0.8) * 2, y, 6, 1);
        g.globalCompositeOperation = 'source-over';
      }
      // 흐르는 구름
      const ca = Math.min(1, X.cloud * 1.1);
      if (ca > 0.05) {
        for (let i = 0; i < clouds.length; i++) {
          if (i / clouds.length > ca + 0.1) continue;
          const c = clouds[i], sp = cloudSpr[c.s];
          if (c.y - cy > shY) continue;
          g.globalAlpha = Math.min(1, ca) * (night ? 0.55 : 0.9) * (1 - X.dark * 0.6);
          g.drawImage(sp.light, Math.round(c.x), Math.round(c.y - cy));
          if (X.dark > 0.05) { g.globalAlpha = Math.min(0.95, X.dark * 1.5); g.drawImage(sp.dark, Math.round(c.x), Math.round(c.y - cy)); }
        }
        g.globalAlpha = 1;
      }
      // 바람에 흔들리는 나무와 풀 (배경의 숲 띠를 줄 단위로 흔든다)
      if (X.windNow > 0.12) {
        const top = S.shoreY - 30, amp = X.windNow * 1.6;
        for (let y = top; y < S.shoreY - 1; y++) {
          const k = 1 - (y - top) / 30;
          const off = Math.round(Math.sin(S.t * (2.2 + X.windNow * 2) + y * 0.35) * amp * k + amp * 0.5 * k);
          if (off) g.drawImage(bg.canvas, 0, y, W, 1, off, y - cy, W, 1);
        }
      }
      // 눈 쌓임
      if (snowAcc > 0.02) { g.globalAlpha = Math.min(1, snowAcc * 1.2); g.drawImage(snowMask(bg, W, S.shoreY), 0, -cy); g.globalAlpha = 1; }
      // 먼 배경 안개
      if (X.fog > 0.02) {
        const f = X.fog * (0.8 + 0.2 * Math.sin(S.t * 0.05));
        const gr = g.createLinearGradient(0, shY - 70, 0, sy);
        const fc = night ? '90,100,120' : '214,220,228';
        gr.addColorStop(0, `rgba(${fc},0)`); gr.addColorStop(0.45, `rgba(${fc},${0.55 * f})`); gr.addColorStop(1, `rgba(${fc},${0.35 * f})`);
        g.fillStyle = gr; g.fillRect(0, shY - 70, W, sy - shY + 70);
      }
    }
  }
  function drawBolt(g, S, cy) {
    const b = bolt; let x = b.x, y = 6 - cy; const yEnd = S.shoreY - 2 - cy;
    let r = b.seed;
    const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    g.fillStyle = 'rgba(235,240,255,0.95)';
    while (y < yEnd) {
      const nx = x + (rnd() - 0.5) * 6, ny = y + 2 + rnd() * 4;
      const n = Math.max(Math.abs(nx - x), ny - y);
      for (let i = 0; i <= n; i++) g.fillRect(Math.round(x + (nx - x) * i / n), Math.round(y + (ny - y) * i / n), 1, 1);
      if (rnd() < 0.12) { let bx = nx, byy = ny; for (let j = 0; j < 6; j++) { bx += (rnd() - 0.3) * 3; byy += 2; g.fillRect(Math.round(bx), Math.round(byy), 1, 1); } }
      x = nx; y = ny;
    }
  }
  function drawRainbow(g, S, cy) {
    const cols = ['#ff5a5a', '#ffa040', '#ffe060', '#70e070', '#50a0ff', '#8070e0'];
    const cx = S.W * 0.62, cyy = S.shoreY + 30 - cy, R = S.W * 0.55;
    const a = X.rainbow * 0.32;
    for (let b = 0; b < cols.length; b++) {
      g.fillStyle = cols[b]; g.globalAlpha = a;
      const r = R - b * 2;
      for (let ang = Math.PI * 1.05; ang < Math.PI * 1.95; ang += 0.006) {
        const x = Math.round(cx + Math.cos(ang) * r), y = Math.round(cyy + Math.sin(ang) * r * 0.75);
        if (y < S.shoreY - cy - 1 && P.bayer(x, y) < 0.85) g.fillRect(x, y, 1, 2);
      }
    }
    g.globalAlpha = 1;
  }
  // ───── 수중 ─────
  function rayMul() { return X.light; }
  function underwater(g, S, cy) {
    const W = S.W, sy = Math.max(0, S.surfaceY - cy);
    if (X.murk > 0.01) {
      const gr = g.createLinearGradient(0, sy, 0, S.H);
      gr.addColorStop(0, `rgba(70,80,60,${X.murk * 0.9})`); gr.addColorStop(1, `rgba(20,30,30,${X.murk * 0.6})`);
      g.fillStyle = gr; g.fillRect(0, sy, W, S.H - sy);
    }
    // 빗방울이 수면을 때리며 생기는 수중 빛 흔들림
    if (X.rainNow > 0.05 && S.surfaceY - cy > -10) {
      g.fillStyle = `rgba(220,240,255,${0.12 + X.rainNow * 0.2})`;
      const n = Math.round(X.rainNow * 14);
      for (let i = 0; i < n; i++) g.fillRect(Math.floor(Math.random() * W), Math.round(S.surfaceY - cy + 1 + Math.random() * 7), 1 + (Math.random() < 0.3 ? 1 : 0), 1);
    }
    const bl = boltLight();
    if (bl > 0.05) { g.globalCompositeOperation = 'lighter'; const gr = g.createLinearGradient(0, sy, 0, sy + 70); gr.addColorStop(0, `rgba(160,180,230,${bl * 0.14})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, sy, W, 70); g.globalCompositeOperation = 'source-over'; }
  }
  // ───── 전경 (강수·안개·물안개) ─────
  function front(g, S, cy) {
    const W = S.W, H = S.H, sy = S.surfaceY - cy, night = S.time === 'night';
    // 강수
    if (parts.length) {
      g.fillStyle = night ? 'rgba(150,165,190,0.6)' : 'rgba(178,196,220,0.78)';
      for (const p of parts) {
        if (!p.r) continue;
        const x = p.x, y = p.y - cy, dx = p.vx / p.vy;
        for (let i = 0; i < p.l; i++) g.fillRect(Math.round(x - dx * i), Math.round(y - i), 1, 1);
      }
      g.fillStyle = night ? 'rgba(220,228,240,0.8)' : 'rgba(255,255,255,0.92)';
      for (const p of parts) { if (p.r) continue; const x = Math.round(p.x), y = Math.round(p.y - cy); if (p.bz) g.fillRect(x, y, 3, 1); else { g.fillRect(x, y, p.s, p.s); } }
    }
    // 수면 위 물안개 (새벽)
    if (X.mist > 0.02 && sy > -20) {
      const m = X.mist;
      g.fillStyle = `rgba(210,228,245,${0.18 * m})`; g.fillRect(0, S.shoreY - cy - 6, W, sy - (S.shoreY - cy) + 8);
      for (let i = 0; i < 6; i++) {
        const y = sy - 4 - i * 4 + Math.sin(S.t * 0.4 + i) * 1.5, x = ((S.t * (3 + i) + i * 50) % (W + 80)) - 80;
        g.fillStyle = `rgba(232,242,252,${(0.22 - i * 0.025) * m})`;
        g.fillRect(Math.round(x), Math.round(y), 80 + i * 10, 2); g.fillRect(Math.round(x + W * 0.6), Math.round(y + 1), 60, 2);
      }
      if (S.time === 'morning') { g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(W * 0.22, S.shoreY * 0.62 - cy, 4, W * 0.22, S.shoreY * 0.62 - cy, 90); gr.addColorStop(0, `rgba(255,236,200,${0.22 * m})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, Math.max(0, sy)); g.globalCompositeOperation = 'source-over'; }
    }
    // 수면 가까이 깔리는 안개
    if (X.fog > 0.02 && sy > -30) {
      const f = X.fog * (0.75 + 0.25 * Math.sin(S.t * 0.07));
      const fc = night ? '110,120,140' : '226,230,236';
      for (let i = 0; i < 5; i++) { const y = sy - 22 + i * 7 + Math.sin(S.t * 0.3 + i) * 2; g.fillStyle = `rgba(${fc},${(0.12 + (i % 2) * 0.05) * f})`; g.fillRect(0, Math.round(y), W, 6); }
      g.fillStyle = `rgba(${fc},${0.1 * f})`; g.fillRect(0, Math.max(0, sy), W, H);
    }
    // 소나기·폭설 시야 흐림
    if (X.haze > 0.01) { g.fillStyle = night ? `rgba(40,48,64,${X.haze * 0.6})` : `rgba(200,210,224,${X.haze * 0.55})`; g.fillRect(0, 0, W, H); }
    if (X.dark > 0.3) { g.fillStyle = `rgba(10,14,30,${(X.dark - 0.3) * 0.35})`; g.fillRect(0, 0, W, H); }
    if (X.cold > 0.3) { g.fillStyle = `rgba(150,190,255,${(X.cold - 0.3) * 0.1})`; g.fillRect(0, 0, W, H); }
  }
  function waveAmp() { return 1 + X.windNow * 1.4 + X.dark * 0.8; }
  function strike(S) { boltCD = 0; X.bolt = Math.max(X.bolt, 0.5); }
  return { strike, X, VIS, update, back, underwater, front, rayMul, waveAmp, snapTo, get snow() { return snowAcc; }, get wind() { return X.windNow || 0; }, boltLight };
})();
