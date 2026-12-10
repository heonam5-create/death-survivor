/* =========================================================
   CARROM - 메인: 렌더링 / 입력 / 턴 상태 머신 / 메뉴 / 온라인 동기화
   ========================================================= */
(function () {
  'use strict';
  const P = window.CarromPhysics, R = window.CarromRules, AI = window.CarromAI, SM = window.Sound, Net = window.Net;
  const $ = id => document.getElementById(id);
  const TAU = Math.PI * 2;
  const POS_KO = ['아래', '오른쪽', '위', '왼쪽'];
  const DIFF_KO = { easy: '쉬움', normal: '보통', hard: '어려움' };
  const MAX_PULL = 230;          // 최대 힘이 되는 당김 거리(보드 단위 mm)

  // ---------- 설정 ----------
  const settings = { guide: true, autoRotate: true };
  try { Object.assign(settings, JSON.parse(localStorage.getItem('carrom_settings') || '{}')); } catch (e) {}
  const saveSettings = () => { try { localStorage.setItem('carrom_settings', JSON.stringify(settings)); } catch (e) {} };

  // 온라인 대전 중에는 방장이 시작 전에 정한 조준 가이드 설정을 모두가 따름
  function guideLocked() { return !!(S.online && S.match && S.config && typeof S.config.guide === 'boolean'); }
  function guideOn() { return guideLocked() ? S.config.guide : settings.guide; }
  // 방장은 버튼으로 모든 플레이어의 조준 가이드를 바꿀 수 있음(손님은 불가)
  function hostSetGuide(on) {
    S.config.guide = on;
    Net.broadcast({ t: 'guide', on });
    try { lobby.guide = on; } catch (e) {}
    refreshBar();
    toast('조준 가이드 ' + (on ? 'ON' : 'OFF') + ' · 모든 플레이어에게 적용', 'info');
  }
  // ---------- 상태 ----------
  const S = {
    config: null, match: null, world: P.createWorld(), ctrl: [], phase: 'idle',
    online: false, view: 0, viewTarget: 0, strikerU: 0, lastU: {},
    aim: null, ai: null, remoteAim: null, shot: null, paused: false, acc: 0, lastT: 0,
    fx: [], pops: [], pendingSync: null, syncWait: 0, offlineSince: {}, proxyAI: false, kind: 'ai'
  };
  window.__carrom = S;

  // =========================================================
  //  캔버스 / 레이아웃
  // =========================================================
  const cv = $('cv'), ctx = cv.getContext('2d');
  const boardC = document.createElement('canvas');
  let SIZE = 300, DPR = 1, K = 1;  // K: px per mm (CSS px)
  const sprites = {};

  function layout() {
    const st = $('stage');
    const vw = Math.min(window.innerWidth, document.documentElement.clientWidth || window.innerWidth);
    const w = Math.min(st.clientWidth, vw - 12), h = st.clientHeight;
    const size = Math.max(160, Math.floor(Math.min(w, h)));
    DPR = Math.min(window.devicePixelRatio || 1, 2.5);
    if (size === SIZE && cv.width === Math.round(size * DPR)) return;
    SIZE = size;
    cv.style.width = cv.style.height = size + 'px';
    cv.width = cv.height = Math.round(size * DPR);
    K = size / (2 * (P.HALF + P.FRAME));
    buildBoard();
    buildSprites();
  }
  new ResizeObserver(() => layout()).observe($('stage'));
  window.addEventListener('resize', () => layout());
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => layout());
  window.addEventListener('orientationchange', () => setTimeout(layout, 250));

  function rng32(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // ---------- 보드 프리렌더 ----------
  function buildBoard() {
    const px = Math.round(SIZE * DPR);
    boardC.width = boardC.height = px;
    const g = boardC.getContext('2d');
    const T = P.HALF + P.FRAME, H = P.HALF;
    const k = px / (2 * T);
    g.setTransform(k, 0, 0, k, px / 2, px / 2);
    const rnd = rng32(1931);

    // 원목 프레임 (마이터 이음 4조각, 결 방향 다르게)
    const pieces = [
      [[-T, -T], [T, -T], [H, -H], [-H, -H], 'h'],
      [[T, -T], [T, T], [H, H], [H, -H], 'v'],
      [[T, T], [-T, T], [-H, H], [H, H], 'h'],
      [[-T, T], [-T, -T], [-H, -H], [-H, H], 'v']
    ];
    pieces.forEach((pc, idx) => {
      g.save();
      g.beginPath(); g.moveTo(pc[0][0], pc[0][1]); for (let i = 1; i < 4; i++) g.lineTo(pc[i][0], pc[i][1]); g.closePath();
      g.clip();
      const gr = g.createLinearGradient(pc[4] === 'h' ? 0 : -T, pc[4] === 'h' ? -T : 0, pc[4] === 'h' ? 0 : T, pc[4] === 'h' ? T : 0);
      gr.addColorStop(0, '#2b1a10'); gr.addColorStop(0.5, '#3b2414'); gr.addColorStop(1, '#22140b');
      g.fillStyle = gr; g.fillRect(-T, -T, 2 * T, 2 * T);
      for (let i = 0; i < 90; i++) {
        const off = -T + rnd() * 2 * T, amp = 1 + rnd() * 3, fr = 0.004 + rnd() * 0.01, ph = rnd() * 6;
        g.strokeStyle = rnd() < 0.5 ? 'rgba(0,0,0,' + (0.12 + rnd() * 0.15) + ')' : 'rgba(150,95,55,' + (0.06 + rnd() * 0.1) + ')';
        g.lineWidth = 0.4 + rnd() * 1.6;
        g.beginPath();
        for (let t = -T; t <= T; t += 8) {
          const a = off + Math.sin(t * fr + ph) * amp;
          if (pc[4] === 'h') { if (t === -T) g.moveTo(t, a); else g.lineTo(t, a); }
          else { if (t === -T) g.moveTo(a, t); else g.lineTo(a, t); }
        }
        g.stroke();
      }
      // 광택
      const sh = g.createLinearGradient(-T, -T, T, T);
      sh.addColorStop(0, 'rgba(255,220,170,' + (idx === 0 || idx === 3 ? 0.1 : 0.03) + ')'); sh.addColorStop(1, 'rgba(0,0,0,0.12)');
      g.fillStyle = sh; g.fillRect(-T, -T, 2 * T, 2 * T);
      g.restore();
    });
    // 마이터 선 / 외곽 하이라이트
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 1;
    [[-T, -T, -H, -H], [T, -T, H, -H], [T, T, H, H], [-T, T, -H, H]].forEach(l => { g.beginPath(); g.moveTo(l[0], l[1]); g.lineTo(l[2], l[3]); g.stroke(); });
    g.strokeStyle = 'rgba(255,215,160,.16)'; g.lineWidth = 2; g.strokeRect(-T + 2, -T + 2, 2 * T - 4, 2 * T - 4);

    // 플레이 면 (메이플)
    g.save();
    g.beginPath(); g.rect(-H, -H, 2 * H, 2 * H); g.clip();
    const base = g.createRadialGradient(-60, -80, 40, 0, 0, H * 1.45);
    base.addColorStop(0, '#f4e3c0'); base.addColorStop(0.6, '#ebd2a4'); base.addColorStop(1, '#ddbf8c');
    g.fillStyle = base; g.fillRect(-H, -H, 2 * H, 2 * H);
    // 결
    for (let i = 0; i < 260; i++) {
      const x0 = -H + rnd() * 2 * H, amp = 2 + rnd() * 9, fr = 0.003 + rnd() * 0.008, ph = rnd() * 6;
      g.strokeStyle = 'rgba(' + (150 + rnd() * 30 | 0) + ',' + (100 + rnd() * 25 | 0) + ',55,' + (0.03 + rnd() * 0.07) + ')';
      g.lineWidth = 0.4 + rnd() * 2.2;
      g.beginPath();
      for (let y = -H; y <= H; y += 10) { const x = x0 + Math.sin(y * fr + ph) * amp + Math.sin(y * 0.02 + i) * 0.8; if (y === -H) g.moveTo(x, y); else g.lineTo(x, y); }
      g.stroke();
    }
    for (let i = 0; i < 7; i++) {
      const x = -H + rnd() * 2 * H, y = -H + rnd() * 2 * H, r = 30 + rnd() * 70;
      const fg = g.createRadialGradient(x, y, 0, x, y, r);
      fg.addColorStop(0, 'rgba(170,115,60,.07)'); fg.addColorStop(1, 'rgba(170,115,60,0)');
      g.fillStyle = fg; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    drawMarkings(g);
    // 쿠션 안쪽 그림자
    const ins = 22;
    [[0, -H, 0, -H + ins], [0, H, 0, H - ins], [-H, 0, -H + ins, 0], [H, 0, H - ins, 0]].forEach(s => {
      const lg = g.createLinearGradient(s[0], s[1], s[2], s[3]);
      lg.addColorStop(0, 'rgba(50,28,12,.42)'); lg.addColorStop(1, 'rgba(50,28,12,0)');
      g.fillStyle = lg; g.fillRect(-H, -H, 2 * H, 2 * H);
    });
    g.restore();

    // 포켓
    for (const p of P.POCKETS) {
      const [x, y] = p, r = P.POCKET_R;
      g.save();
      g.beginPath(); g.arc(x, y, r + 3.5, 0, TAU); g.fillStyle = '#2a1a10'; g.fill();
      const pg = g.createRadialGradient(x - r * 0.25, y - r * 0.25, 1, x, y, r);
      pg.addColorStop(0, '#000'); pg.addColorStop(0.7, '#0b0604'); pg.addColorStop(1, '#2b1b10');
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = pg; g.fill();
      g.strokeStyle = 'rgba(255,230,190,.08)'; g.lineWidth = 0.7;
      for (let i = 1; i < 4; i++) { g.beginPath(); g.arc(x, y, r * i / 4.2, 0, TAU); g.stroke(); }
      g.beginPath(); g.arc(x, y, r + 1.5, Math.PI * 0.9, Math.PI * 1.6); g.strokeStyle = 'rgba(255,225,180,.25)'; g.lineWidth = 1.4; g.stroke();
      g.restore();
    }
  }

  function drawMarkings(g) {
    const ink = '#2a1a12', red = '#c4302a', H = P.HALF;
    g.lineCap = 'round';
    for (let pos = 0; pos < 4; pos++) {
      g.save();
      g.rotate(-pos * Math.PI / 2);
      const yo = H - 101.5, yi = H - 133.3, yc = P.BASE_MID, L = P.BASE_HALF;
      g.strokeStyle = ink;
      g.lineWidth = 3.2; g.beginPath(); g.moveTo(-L, yo); g.lineTo(L, yo); g.stroke();
      g.lineWidth = 1.1; g.beginPath(); g.moveTo(-L, yi); g.lineTo(L, yi); g.stroke();
      for (const sx of [-L, L]) {
        g.beginPath(); g.arc(sx, yc, P.COIN_R, 0, TAU); g.fillStyle = '#f3e4c4'; g.fill();
        g.lineWidth = 1.3; g.strokeStyle = ink; g.stroke();
        g.beginPath(); g.arc(sx, yc, P.COIN_R - 3.2, 0, TAU); g.fillStyle = red; g.fill();
      }
      g.restore();
    }
    // 대각선 화살표 + 회전 화살표
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const inner = 128, outer = 318;
      const x1 = sx * inner, y1 = sy * inner, x2 = sx * outer, y2 = sy * outer;
      g.strokeStyle = ink; g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      const ang = Math.atan2(sy, sx);
      arrowHead(g, x2, y2, ang, 9);
      const r = 32, cx = sx * (inner + 22), cy = sy * (inner + 22);
      const a0 = ang + Math.PI * 0.62, a1 = ang + Math.PI * 1.38;
      g.beginPath(); g.arc(cx, cy, r, a0, a1, false); g.stroke();
      arrowHead(g, cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, a1 + Math.PI / 2, 6);
      const b0 = ang - Math.PI * 0.62, b1 = ang - Math.PI * 1.38;
      g.beginPath(); g.arc(cx, cy, r, b1, b0, false); g.stroke();
      arrowHead(g, cx + Math.cos(b1) * r, cy + Math.sin(b1) * r, b1 - Math.PI / 2, 6);
    }
    // 중앙 별 문양
    g.lineWidth = 1.1; g.strokeStyle = ink;
    g.beginPath(); g.arc(0, 0, 85, 0, TAU); g.stroke();
    g.beginPath(); g.arc(0, 0, 88.5, 0, TAU); g.lineWidth = 0.6; g.stroke();
    starPattern(g, 1, red, ink);
    g.beginPath(); g.arc(0, 0, P.COIN_R + 1, 0, TAU); g.fillStyle = '#f3e4c4'; g.fill(); g.lineWidth = 1.2; g.stroke();
    g.beginPath(); g.arc(0, 0, P.COIN_R - 2.5, 0, TAU); g.fillStyle = red; g.fill();
    // 글자
    g.fillStyle = 'rgba(42,26,18,.55)'; g.font = 'italic 600 17px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(-200, 0); g.rotate(-Math.PI / 2); g.fillText('Carrom', 0, 0); g.restore();
    g.save(); g.translate(200, 0); g.rotate(Math.PI / 2); g.fillText('Carrom', 0, 0); g.restore();
  }
  function starPattern(g, s, red, ink) {
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 - Math.PI / 2;
      const card = i % 2 === 0;
      const L = (card ? 80 : 62) * s, w = (card ? 9.5 : 8) * s;
      const tx = Math.cos(a) * L, ty = Math.sin(a) * L;
      const px = -Math.sin(a) * w, py = Math.cos(a) * w;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(tx, ty); g.lineTo(px, py); g.closePath();
      g.fillStyle = card ? red : ink; g.fill();
      g.beginPath(); g.moveTo(0, 0); g.lineTo(tx, ty); g.lineTo(-px, -py); g.closePath();
      g.fillStyle = '#f6e9cd'; g.fill(); g.lineWidth = 0.8 * s; g.strokeStyle = ink; g.stroke();
    }
  }
  function arrowHead(g, x, y, ang, s) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-s, -s * 0.45); g.lineTo(-s * 0.7, 0); g.lineTo(-s, s * 0.45); g.closePath();
    g.fillStyle = '#2a1a12'; g.fill(); g.restore();
  }

  // ---------- 원반 스프라이트 ----------
  const DISC = {
    white: { c: ['#f8ebcd', '#e5c894', '#b78f58'], groove: 'rgba(130,85,40,.5)', lite: 'rgba(255,248,226,.6)', grain: 'rgba(150,100,50,.16)' },
    black: { c: ['#5a4436', '#2c1e15', '#0f0805'], groove: 'rgba(0,0,0,.6)', lite: 'rgba(255,225,190,.14)', grain: 'rgba(0,0,0,.25)' },
    queen: { c: ['#f06b5e', '#b8281f', '#661009'], groove: 'rgba(60,5,2,.55)', lite: 'rgba(255,200,190,.35)', grain: 'rgba(80,0,0,.18)' }
  };
  function buildSprites() {
    for (const type of ['white', 'black', 'queen', 'striker']) {
      const r = type === 'striker' ? P.STRIKER_R : P.COIN_R;
      const R0 = r * K * DPR, pad = 2, s = Math.ceil(R0 * 2 + pad * 2);
      const c = document.createElement('canvas'); c.width = c.height = s;
      const g = c.getContext('2d'); g.translate(s / 2, s / 2);
      const rnd = rng32(type.length * 97 + 3);
      if (type === 'striker') {
        const bg = g.createRadialGradient(-R0 * 0.3, -R0 * 0.35, R0 * 0.1, 0, 0, R0);
        bg.addColorStop(0, '#fffef9'); bg.addColorStop(0.7, '#efe6d1'); bg.addColorStop(1, '#bca984');
        g.beginPath(); g.arc(0, 0, R0, 0, TAU); g.fillStyle = bg; g.fill();
        g.lineWidth = R0 * 0.07; g.strokeStyle = 'rgba(120,95,60,.55)'; g.beginPath(); g.arc(0, 0, R0 * 0.93, 0, TAU); g.stroke();
        g.lineWidth = R0 * 0.03; g.strokeStyle = 'rgba(150,120,80,.5)'; g.beginPath(); g.arc(0, 0, R0 * 0.78, 0, TAU); g.stroke();
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          g.save(); g.rotate(a);
          g.beginPath(); g.ellipse(0, -R0 * 0.38, R0 * 0.13, R0 * 0.3, 0, 0, TAU);
          g.fillStyle = i % 2 ? 'rgba(138,42,42,.85)' : 'rgba(42,98,104,.85)'; g.fill();
          g.restore();
        }
        g.beginPath(); g.arc(0, 0, R0 * 0.16, 0, TAU); g.fillStyle = '#c39a4a'; g.fill();
        g.beginPath(); g.arc(0, 0, R0 * 0.6, 0, TAU); g.lineWidth = R0 * 0.025; g.strokeStyle = 'rgba(120,90,50,.4)'; g.stroke();
      } else {
        const d = DISC[type];
        const bg = g.createRadialGradient(-R0 * 0.3, -R0 * 0.35, R0 * 0.1, 0, 0, R0);
        bg.addColorStop(0, d.c[0]); bg.addColorStop(0.68, d.c[1]); bg.addColorStop(1, d.c[2]);
        g.beginPath(); g.arc(0, 0, R0, 0, TAU); g.fillStyle = bg; g.fill();
        // 나뭇결 (회전이 보이도록)
        g.save(); g.beginPath(); g.arc(0, 0, R0 * 0.98, 0, TAU); g.clip();
        for (let i = 0; i < 9; i++) {
          const y0 = -R0 + rnd() * 2 * R0;
          g.beginPath(); g.moveTo(-R0, y0);
          g.bezierCurveTo(-R0 * 0.3, y0 + (rnd() - 0.5) * R0 * 0.5, R0 * 0.3, y0 + (rnd() - 0.5) * R0 * 0.5, R0, y0 + (rnd() - 0.5) * R0 * 0.3);
          g.strokeStyle = d.grain; g.lineWidth = R0 * (0.02 + rnd() * 0.05); g.stroke();
        }
        g.restore();
        for (const rr of [0.84, 0.6, 0.33]) {
          g.beginPath(); g.arc(0, 0, R0 * rr, 0, TAU); g.lineWidth = R0 * 0.05; g.strokeStyle = d.groove; g.stroke();
          g.beginPath(); g.arc(R0 * 0.02, R0 * 0.03, R0 * rr + R0 * 0.045, 0, TAU); g.lineWidth = R0 * 0.025; g.strokeStyle = d.lite; g.stroke();
        }
        g.beginPath(); g.arc(0, 0, R0 * 0.97, 0, TAU); g.lineWidth = R0 * 0.06; g.strokeStyle = 'rgba(0,0,0,.28)'; g.stroke();
      }
      sprites[type] = { c, size: s / (K * DPR) };
    }
    // 광택
    const gs = Math.ceil(P.STRIKER_R * K * DPR * 2) + 4;
    const gc = document.createElement('canvas'); gc.width = gc.height = gs;
    const gg = gc.getContext('2d'); gg.translate(gs / 2, gs / 2);
    const R1 = gs / 2 - 2;
    const lg = gg.createRadialGradient(-R1 * 0.38, -R1 * 0.42, 0, -R1 * 0.2, -R1 * 0.2, R1 * 1.05);
    lg.addColorStop(0, 'rgba(255,255,255,.55)'); lg.addColorStop(0.35, 'rgba(255,255,255,.12)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
    gg.beginPath(); gg.arc(0, 0, R1, 0, TAU); gg.fillStyle = lg; gg.fill();
    const rim = gg.createRadialGradient(0, 0, R1 * 0.82, 0, 0, R1);
    rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(1, 'rgba(0,0,0,.25)');
    gg.fillStyle = rim; gg.beginPath(); gg.arc(0, 0, R1, 0, TAU); gg.fill();
    sprites.gloss = { c: gc };
    // 그림자
    const sc = document.createElement('canvas'); const ss = Math.ceil(P.STRIKER_R * K * DPR * 3); sc.width = sc.height = ss;
    const sg = sc.getContext('2d'); const shg = sg.createRadialGradient(ss / 2, ss / 2, 0, ss / 2, ss / 2, ss / 2);
    shg.addColorStop(0, 'rgba(30,15,5,.5)'); shg.addColorStop(0.55, 'rgba(30,15,5,.32)'); shg.addColorStop(1, 'rgba(30,15,5,0)');
    sg.fillStyle = shg; sg.fillRect(0, 0, ss, ss);
    sprites.shadow = { c: sc };
  }

  // =========================================================
  //  렌더링
  // =========================================================
  function toWorld(cx, cy) {
    const x = (cx - SIZE / 2) / K, y = (cy - SIZE / 2) / K;
    const c = Math.cos(-S.view), s = Math.sin(-S.view);
    return [x * c - y * s, x * s + y * c];
  }

  function drawDisc(b, alpha, scale) {
    const sp = sprites[b.type]; if (!sp) return;
    const r = b.r * scale;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(b.x, b.y);
    ctx.save(); ctx.rotate(b.a);
    const sz = sp.size * scale;
    ctx.drawImage(sp.c, -sz / 2, -sz / 2, sz, sz);
    ctx.restore();
    ctx.rotate(-S.view);
    ctx.drawImage(sprites.gloss.c, -r, -r, 2 * r, 2 * r);
    ctx.restore();
  }

  function render(now) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.translate(SIZE / 2, SIZE / 2);
    ctx.rotate(S.view);
    ctx.scale(K, K);
    const T = P.HALF + P.FRAME;
    ctx.drawImage(boardC, -T, -T, 2 * T, 2 * T);
    const W = S.world, B = W.bodies;
    const showStriker = S.phase !== 'idle';
    // 그림자 (화면 기준 좌상단 조명)
    const so = 3.2, sc = Math.cos(-S.view), ss = Math.sin(-S.view);
    const sox = so * sc - so * ss, soy = so * ss + so * sc;
    for (const b of B) {
      if (!b.active || (b.type === 'striker' && !showStriker)) continue;
      let sc2 = 1, al = 1;
      if (b.fall) { const k = b.fall.t / P.FALL_TIME; sc2 = 1 - 0.5 * k; al = 1 - k; }
      const r = b.r * 1.35 * sc2;
      ctx.globalAlpha = al;
      ctx.drawImage(sprites.shadow.c, b.x + sox - r, b.y + soy - r, 2 * r, 2 * r);
    }
    ctx.globalAlpha = 1;
    // 원반 (빠르게 움직일 땐 잔상)
    for (const b of B) {
      if (!b.active || b.type === 'striker') continue;
      paintBody(b);
    }
    // 스트라이커
    const st = B[19];
    if (st.active && showStriker) {
      const placing = S.phase === 'place';
      if (placing) {
        const valid = placementValid(st.x, st.y);
        const pulse = 0.5 + 0.5 * Math.sin(now / 260);
        ctx.beginPath(); ctx.arc(st.x, st.y, st.r + 4 + pulse * 2, 0, TAU);
        ctx.strokeStyle = valid ? 'rgba(255,236,180,' + (0.35 + pulse * 0.35) + ')' : 'rgba(230,70,50,.85)';
        ctx.lineWidth = 2.2; ctx.stroke();
      }
      paintBody(st);
      if (placing && !placementValid(st.x, st.y)) {
        ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, TAU); ctx.fillStyle = 'rgba(200,40,30,.35)'; ctx.fill();
      }
    }
    drawAim(now);
    // 충돌 반응 링
    for (let i = S.fx.length - 1; i >= 0; i--) {
      const f = S.fx[i]; const k = (now - f.t) / 150;
      if (k >= 1) { S.fx.splice(i, 1); continue; }
      ctx.beginPath(); ctx.arc(f.x, f.y, 3 + k * f.r, 0, TAU);
      ctx.strokeStyle = 'rgba(255,248,225,' + (0.45 * (1 - k)) + ')'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    // 득점 팝업
    for (let i = S.pops.length - 1; i >= 0; i--) {
      const p = S.pops[i]; const k = (now - p.t) / 1100;
      if (k >= 1) { S.pops.splice(i, 1); continue; }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(-S.view); ctx.translate(0, -18 - k * 34);
      ctx.globalAlpha = k < 0.75 ? 1 : (1 - k) / 0.25;
      ctx.font = '700 22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,10,5,.75)'; ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.color; ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }
  }

  function paintBody(b) {
    if (b.fall) {
      const k = b.fall.t / P.FALL_TIME;
      drawDisc(b, 1 - k * 0.85, 1 - 0.45 * k);
      return;
    }
    const sp2 = b.vx * b.vx + b.vy * b.vy;
    if (sp2 > 1500 * 1500) {
      const ox = b.x, oy = b.y;
      for (let i = 2; i >= 1; i--) {
        b.x = ox - b.vx * 0.008 * i; b.y = oy - b.vy * 0.008 * i;
        drawDisc(b, 0.12, 1);
      }
      b.x = ox; b.y = oy;
    }
    drawDisc(b, 1, 1);
  }

  // ---------- 조준 표시 ----------
  function currentAim() {
    if (S.phase !== 'place') return null;
    if (S.aim && S.aim.mode === 'aim' && S.aim.p > 0) return S.aim;
    if (S.ai && S.ai.stage === 'aim') return S.ai.aimView;
    if (S.remoteAim && S.ctrl[S.match.turn] !== 'local' && S.remoteAim.p > 0) return S.remoteAim;
    return null;
  }
  function drawAim(now) {
    const a = currentAim(); if (!a) return;
    const st = S.world.bodies[19];
    const own = !!(S.aim && a === S.aim);
    const invalid = own && !a.valid;
    const alpha = own ? 1 : 0.7;
    ctx.save();
    ctx.globalAlpha = alpha;
    // 당김 표시 (힘 원호)
    const pr = st.r + 8;
    ctx.beginPath(); ctx.arc(st.x, st.y, pr, -Math.PI / 2, -Math.PI / 2 + TAU * a.p);
    ctx.strokeStyle = invalid ? 'rgba(220,70,50,.9)' : powerColor(a.p); ctx.lineWidth = 4; ctx.stroke();
    if (own && S.aim.pull) {
      ctx.beginPath(); ctx.moveTo(st.x, st.y); ctx.lineTo(st.x - a.dx * a.p * MAX_PULL * 0.55, st.y - a.dy * a.p * MAX_PULL * 0.55);
      ctx.strokeStyle = 'rgba(40,25,15,.35)'; ctx.lineWidth = 2; ctx.setLineDash([3, 4]); ctx.stroke(); ctx.setLineDash([]);
    }
    if (invalid) { ctx.restore(); return; }
    if (guideOn()) {
      const pred = P.predict(S.world, st.x, st.y, a.dx, a.dy, 2);
      ctx.setLineDash([7, 7]); ctx.lineDashOffset = -now / 40;
      pred.segs.forEach((sg, i) => {
        ctx.beginPath(); ctx.moveTo(sg[0], sg[1]); ctx.lineTo(sg[2], sg[3]);
        ctx.strokeStyle = i === 0 ? 'rgba(255,250,235,.9)' : 'rgba(255,240,200,' + (0.55 - i * 0.15) + ')';
        ctx.lineWidth = i === 0 ? 2 : 1.6; ctx.stroke();
      });
      ctx.setLineDash([]);
      if (pred.hit) {
        const h = pred.hit;
        ctx.beginPath(); ctx.arc(h.x, h.y, P.STRIKER_R, 0, TAU); ctx.strokeStyle = 'rgba(255,250,235,.85)'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(h.body.x, h.body.y); ctx.lineTo(h.body.x + h.nx * 70, h.body.y + h.ny * 70);
        ctx.strokeStyle = h.body.type === 'queen' ? 'rgba(255,120,100,.95)' : 'rgba(255,215,120,.95)'; ctx.lineWidth = 2.4; ctx.stroke();
        arrowHeadColor(h.body.x + h.nx * 70, h.body.y + h.ny * 70, Math.atan2(h.ny, h.nx), ctx.strokeStyle);
      }
      if (pred.pocket >= 0 && !pred.hit) {
        const p = P.POCKETS[pred.pocket];
        ctx.beginPath(); ctx.arc(p[0], p[1], P.POCKET_R + 4, 0, TAU); ctx.strokeStyle = 'rgba(230,80,60,.9)'; ctx.lineWidth = 2; ctx.stroke();
      }
    } else {
      const L = 40 + a.p * 70;
      ctx.beginPath(); ctx.moveTo(st.x + a.dx * (st.r + 4), st.y + a.dy * (st.r + 4)); ctx.lineTo(st.x + a.dx * (st.r + L), st.y + a.dy * (st.r + L));
      ctx.strokeStyle = 'rgba(255,248,230,.85)'; ctx.lineWidth = 2.2; ctx.stroke();
      arrowHeadColor(st.x + a.dx * (st.r + L), st.y + a.dy * (st.r + L), Math.atan2(a.dy, a.dx), 'rgba(255,248,230,.9)');
    }
    ctx.restore();
  }
  function arrowHeadColor(x, y, ang, col) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(-7, -5); ctx.lineTo(-7, 5); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.restore();
  }
  function powerColor(p) { return p < 0.5 ? 'rgba(' + (143 + p * 180 | 0) + ',' + (191 - p * 20 | 0) + ',110,.95)' : 'rgba(' + (233 - (p - 0.5) * 20 | 0) + ',' + (199 - (p - 0.5) * 220 | 0) + ',' + (102 - (p - 0.5) * 80 | 0) + ',.95)'; }

  // =========================================================
  //  메인 루프
  // =========================================================
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - (S.lastT || now)) / 1000);
    S.lastT = now;
    // 보드 회전 애니메이션
    let dv = S.viewTarget - S.view;
    while (dv > Math.PI) dv -= TAU; while (dv < -Math.PI) dv += TAU;
    if (Math.abs(dv) > 0.001) { S.view += dv * Math.min(1, dt * 7); } else S.view = S.viewTarget;
    if (!S.paused) {
      if (S.phase === 'moving') {
        S.acc += dt;
        let n = 0;
        while (S.acc >= P.DT && n < 40) { P.step(S.world); S.acc -= P.DT; n++; }
        if (n >= 40) S.acc = 0;
        handleEvents(now);
        if (!P.isMoving(S.world)) { S.acc = 0; onSettled(); }
      }
      if (S.ai) runAI(now);
      if (S.phase === 'waitSync') {
        S.syncWait += dt;
        if (S.pendingSync) { const m = S.pendingSync; S.pendingSync = null; applySync(m); }
      }
      if (S.online && Net.isHost) hostWatchdog(now);
    }
    render(now);
  }

  function handleEvents(now) {
    const ev = S.world.events;
    for (const e of ev) {
      if (e.k === 'hit') {
        const s = e.s;
        if (s > 900) SM.play('hitHard', Math.min(1, 0.35 + s / 2800), 0.95 + Math.random() * 0.1);
        else if (s > 35) SM.play('hitLight', Math.min(1, 0.15 + s / 900), 0.95 + Math.random() * 0.12);
        if (s > 140) S.fx.push({ x: e.x, y: e.y, t: now, r: Math.min(16, 6 + s / 300) });
      } else if (e.k === 'wall') {
        if (e.s > 60) SM.play('cushion', Math.min(1, 0.2 + e.s / 2400), 0.95 + Math.random() * 0.1);
      } else if (e.k === 'pocket') {
        SM.play('pocket', 1);
        S.shot.pocketed.push(e.type);
        const p = P.POCKETS[e.p];
        const txt = { white: '+1 흰색', black: '+1 검은색', queen: '퀸!', striker: '파울' }[e.type];
        const col = { white: '#fff1d0', black: '#e9d6bd', queen: '#ff9c8c', striker: '#ffab98' }[e.type];
        S.pops.push({ x: p[0] * 0.82, y: p[1] * 0.82, text: txt, color: col, t: now });
      }
    }
    ev.length = 0;
  }

  // =========================================================
  //  턴 진행
  // =========================================================
  function seatCtrl(i) { return S.ctrl[i]; }
  function isLocalTurn() { return S.match && S.phase === 'place' && S.ctrl[S.match.turn] === 'local' && !S.paused; }
  function turnKey() { return S.match.round + ':' + S.match.shotNo; }

  function viewPosFor() {
    const m = S.match; if (!m) return 0;
    const locals = m.seats.map((s, i) => i).filter(i => S.ctrl[i] === 'local');
    if (S.online) return locals.length ? m.seats[locals[0]].pos : 0;
    if (locals.length === 1) return m.seats[locals[0]].pos;
    if (locals.length > 1 && settings.autoRotate) {
      if (S.ctrl[m.turn] === 'local') return m.seats[m.turn].pos;
      return S.lastViewPos || 0;
    }
    return 0;
  }

  function placementValid(x, y) { return !P.overlapsAny(S.world, x, y, P.STRIKER_R, 19); }

  function setStrikerU(u) {
    const m = S.match; if (!m) return;
    u = Math.max(-P.BASE_HALF, Math.min(P.BASE_HALF, u));
    S.strikerU = u;
    const pos = m.seats[m.turn].pos;
    const pt = P.seatPoint(pos, u);
    const st = S.world.bodies[19];
    st.x = pt[0]; st.y = pt[1];
    syncSlider();
  }
  function nearestValidU(u) {
    const pos = S.match.seats[S.match.turn].pos;
    for (let d = 0; d <= 2 * P.BASE_HALF; d += 2) {
      for (const sg of [1, -1]) {
        const uu = u + d * sg; if (uu < -P.BASE_HALF || uu > P.BASE_HALF) continue;
        const pt = P.seatPoint(pos, uu);
        if (placementValid(pt[0], pt[1])) return uu;
      }
    }
    return u;
  }

  function beginTurn() {
    const m = S.match;
    if (!m || m.over) return;
    const seat = m.seats[m.turn];
    const st = S.world.bodies[19];
    st.active = true; st.fall = null; st.vx = st.vy = 0; st.w = 0;
    S.aim = null; S.remoteAim = null; S.ai = null;
    S.phase = 'place';
    const u0 = S.lastU[m.turn] != null ? S.lastU[m.turn] : 0;
    setStrikerU(u0);
    if (!placementValid(st.x, st.y)) setStrikerU(nearestValidU(u0));
    const vp = viewPosFor(); S.lastViewPos = vp;
    S.viewTarget = vp * Math.PI / 2;
    if (S.view === 0 && S.viewTarget !== 0 && !S._viewInit) { S.view = S.viewTarget; }
    S._viewInit = true;
    updateHUD();
    const c = S.ctrl[m.turn];
    if (c === 'ai') startAI(seat.diff || 'normal');
    if (S.pendingShot) {
      const d = S.pendingShot; S.pendingShot = null;
      if (!Net.isHost && c === 'net' && d.key === turnKey()) remoteFire(d);
    }
  }

  function fireShot(x, y, vx, vy, fromNet) {
    const m = S.match;
    const st = S.world.bodies[19];
    st.active = true; st.fall = null; st.x = x; st.y = y; st.vx = vx; st.vy = vy; st.w = 0;
    S.lastU[m.turn] = S.strikerU;
    S.aim = null; S.ai = null; S.remoteAim = null;
    S.shot = { pocketed: [], key: turnKey() };
    S.phase = 'moving'; S.acc = 0;
    S.world.events.length = 0;
    const v = Math.sqrt(vx * vx + vy * vy);
    SM.play('shot', Math.min(1, 0.35 + v / P.VMAX));
    showPower(false);
    if (S.online && !fromNet) {
      const msg = { t: 'shot', key: turnKey(), x, y, vx, vy };
      if (Net.isHost) Net.broadcast(msg); else Net.send(msg);
    }
    updateHUD();
  }

  function onSettled() {
    const m = S.match;
    if (S.online && !Net.isHost) { S.phase = 'waitSync'; S.syncWait = 0; updateHUD(); return; }
    const pocketed = S.shot.pocketed.filter(t => t !== 'striker');
    const strikerIn = S.shot.pocketed.indexOf('striker') >= 0;
    const seatIdx = m.turn;
    const res = R.evaluate(m, { pocketed, strikerIn });
    applyReturns(res);
    const pub = { msgs: res.msgs, sounds: res.sounds, roundWinner: res.roundWinner, matchOver: res.matchOver, cont: res.cont, foul: res.foul, points: res.points || 0, seat: seatIdx };
    if (S.online && Net.isHost) {
      Net.broadcast({ t: 'sync', snap: P.snapshot(S.world), match: m, res: pub });
    }
    afterResolve(pub);
  }

  function applyReturns(res) {
    const W = S.world;
    const back = (type, n) => {
      for (let i = 0; i < n; i++) {
        const b = W.bodies.find(x => x.type === type && !x.active);
        if (!b) return;
        const sp = P.findFreeSpot(W, b.r, b.id);
        b.x = sp[0]; b.y = sp[1]; b.vx = b.vy = b.w = 0; b.fall = null; b.active = true;
      }
    };
    if (res.queenBack) back('queen', 1);
    back('white', res.ret[0]); back('black', res.ret[1]);
  }

  function afterResolve(pub) {
    const m = S.match;
    let delay = 0;
    pub.sounds.forEach((s, i) => setTimeout(() => SM.play(s), 120 + i * 220));
    pub.msgs.forEach(msg => { toast(msg[0], msg[1]); });
    bumpCounts();
    if (pub.roundWinner >= 0) {
      S.phase = 'roundover';
      updateHUD();
      setTimeout(() => showResult(pub), 1100);
      return;
    }
    if (pub.cont && !pub.msgs.length) toast('추가 샷!', 'info');
    S.phase = 'between';
    updateHUD();
    setTimeout(() => { if (S.phase === 'between' && S.match === m) beginTurn(); }, 700 + delay);
  }

  // =========================================================
  //  AI 실행 (프레임 분할)
  // =========================================================
  function startAI(diff) {
    const m = S.match, seat = m.seats[m.turn];
    const w = P.clone(S.world);
    const gen = AI.plan(w, {
      pos: seat.pos, team: seat.team, diff, queen: m.queen,
      pendingMine: m.queen.state === 'pending' && m.queen.seat === m.turn,
      onBoard: m.onBoard.slice()
    });
    S.ai = { gen, stage: 'think', t0: performance.now(), key: turnKey(), result: null };
    updateHUD();
  }
  function runAI(now) {
    const a = S.ai;
    if (S.phase !== 'place' || a.key !== turnKey()) { S.ai = null; return; }
    if (a.stage === 'think') {
      const t0 = performance.now();
      while (!a.result && performance.now() - t0 < 7) {
        const r = a.gen.next();
        if (r.done) { a.result = r.value; break; }
      }
      if (a.result && now - a.t0 > 650) {
        a.stage = 'move'; a.t1 = now; a.u0 = S.strikerU;
      }
    } else if (a.stage === 'move') {
      const k = Math.min(1, (now - a.t1) / 550);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      setStrikerU(a.u0 + (a.result.u - a.u0) * e);
      if (S.online && Net.isHost) sendAim(0, 0, 0);
      if (k >= 1) { a.stage = 'aim'; a.t2 = now; a.aimView = { dx: a.result.dx, dy: a.result.dy, p: 0, valid: true }; }
    } else if (a.stage === 'aim') {
      const k = Math.min(1, (now - a.t2) / 750);
      a.aimView.p = P.speedToPower(a.result.v) * Math.min(1, k * 1.25);
      if (S.online && Net.isHost) sendAim(a.result.dx, a.result.dy, a.aimView.p);
      if (k >= 1) {
        const r = a.result;
        const st = S.world.bodies[19];
        fireShot(st.x, st.y, r.dx * r.v, r.dy * r.v, false);
      }
    }
  }

  // =========================================================
  //  입력
  // =========================================================
  function pointerWorld(e) {
    const rect = cv.getBoundingClientRect();
    return toWorld(e.clientX - rect.left, e.clientY - rect.top);
  }
  cv.addEventListener('pointerdown', e => {
    SM.unlock();
    if (!isLocalTurn()) return;
    e.preventDefault();
    const [wx, wy] = pointerWorld(e);
    const m = S.match, fr = P.seatFrame(m.seats[m.turn].pos);
    const st = S.world.bodies[19];
    const dx = wx - st.x, dy = wy - st.y, d = Math.sqrt(dx * dx + dy * dy);
    const lu = (wx - fr.ox) * fr.ux + (wy - fr.oy) * fr.uy;
    const lf = (wx - fr.ox) * fr.fx + (wy - fr.oy) * fr.fy;
    try { cv.setPointerCapture(e.pointerId); } catch (er) {}
    if (d < P.STRIKER_R * 2.3) S.aim = { mode: 'aim', id: e.pointerId, ax: st.x, ay: st.y, p: 0, dx: fr.fx, dy: fr.fy, valid: true, pull: true };
    else if (Math.abs(lf) < 42 && Math.abs(lu) < P.BASE_HALF + 45) { S.aim = { mode: 'move', id: e.pointerId, off: S.strikerU - lu }; setStrikerU(lu + 0); S.aim.off = 0; sendAim(0, 0, 0); }
    else S.aim = { mode: 'aim', id: e.pointerId, ax: wx, ay: wy, p: 0, dx: fr.fx, dy: fr.fy, valid: true, pull: false };
  });
  cv.addEventListener('pointermove', e => {
    const a = S.aim; if (!a || a.id !== e.pointerId || !isLocalTurn()) return;
    e.preventDefault();
    const [wx, wy] = pointerWorld(e);
    const m = S.match, fr = P.seatFrame(m.seats[m.turn].pos);
    if (a.mode === 'move') {
      const lu = (wx - fr.ox) * fr.ux + (wy - fr.oy) * fr.uy;
      setStrikerU(lu + a.off);
      sendAim(0, 0, 0);
      return;
    }
    const vx = a.ax - wx, vy = a.ay - wy, L = Math.sqrt(vx * vx + vy * vy);
    if (L < 6) { a.p = 0; showPower(false); sendAim(0, 0, 0); return; }
    a.dx = vx / L; a.dy = vy / L;
    a.p = Math.min(1, L / MAX_PULL);
    const st = S.world.bodies[19];
    a.valid = (a.dx * fr.fx + a.dy * fr.fy) > 0.04 && placementValid(st.x, st.y);
    showPower(true, a.p, a.valid);
    sendAim(a.dx, a.dy, a.p);
  });
  const endPointer = e => {
    const a = S.aim; if (!a || a.id !== e.pointerId) return;
    S.aim = null;
    showPower(false);
    if (!isLocalTurn()) return;
    if (a.mode === 'aim') {
      const st = S.world.bodies[19];
      if (a.p > 0.03 && a.valid) {
        const v = P.powerToSpeed(a.p);
        fireShot(st.x, st.y, a.dx * v, a.dy * v, false);
      } else {
        sendAim(0, 0, 0);
        if (a.p > 0.03 && !a.valid) toast(placementValid(st.x, st.y) ? '뒤쪽으로는 쏠 수 없습니다' : '스트라이커가 원반과 겹칩니다', 'warn');
      }
    }
  };
  cv.addEventListener('pointerup', endPointer);
  cv.addEventListener('pointercancel', e => { if (S.aim && S.aim.id === e.pointerId) { S.aim = null; showPower(false); sendAim(0, 0, 0); } });

  // 슬라이더
  const slider = $('slider');
  function sliderSign() {
    const m = S.match; if (!m) return 1;
    const fr = P.seatFrame(m.seats[m.turn].pos);
    const c = Math.cos(S.viewTarget), s = Math.sin(S.viewTarget);
    const sx = fr.ux * c - fr.uy * s, sy = fr.ux * s + fr.uy * c;
    return Math.abs(sx) > 0.5 ? Math.sign(sx) : Math.sign(sy) || 1;
  }
  function syncSlider() { if (document.activeElement !== slider || !S.sliding) slider.value = Math.round(S.strikerU / P.BASE_HALF * 1000 * sliderSign()); }
  slider.addEventListener('input', () => {
    if (!isLocalTurn()) { syncSlider(); return; }
    S.sliding = true;
    setStrikerU(slider.value / 1000 * P.BASE_HALF * sliderSign());
    sendAim(0, 0, 0);
  });
  slider.addEventListener('change', () => { S.sliding = false; });
  window.addEventListener('keydown', e => {
    if (!isLocalTurn()) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const d = (e.key === 'ArrowRight' ? 1 : -1) * sliderSign() * (e.shiftKey ? 12 : 3);
      setStrikerU(S.strikerU + d); sendAim(0, 0, 0); e.preventDefault();
    }
  });

  function showPower(on, p, valid) {
    $('power').classList.toggle('on', !!on); $('powerTxt').classList.toggle('on', !!on);
    if (on) {
      $('power').firstElementChild.style.width = Math.round(p * 100) + '%';
      $('power').firstElementChild.style.filter = valid ? '' : 'grayscale(1) brightness(.7)';
      $('powerTxt').textContent = valid ? '힘 ' + Math.round(p * 100) + '%' : '발사 불가 방향';
    }
  }

  // =========================================================
  //  HUD / 토스트
  // =========================================================
  function updateHUD() {
    const m = S.match;
    if (!m) return;
    const seat = m.seats[m.turn];
    const c = S.ctrl[m.turn];
    $('turnChip').className = 'chip big ' + R.COLORS[seat.team];
    $('turnName').textContent = seat.name + (m.mode === '4p' ? ' · ' + (seat.team === 0 ? '흰색 팀' : '검은색 팀') : '');
    let sub = '<b>' + R.COLOR_KO[seat.team] + '</b> · ' + POS_KO[seat.pos] + ' 발사선';
    if (m.extra) sub += ' · <b>추가 샷</b>';
    if (m.queen.state === 'pending' && m.queen.seat === m.turn) sub += ' · <b>퀸 커버 필요</b>';
    if (S.phase === 'moving') sub += ' · 진행 중';
    else if (c === 'ai' && S.phase === 'place') sub += ' · AI(' + DIFF_KO[seat.diff || 'normal'] + ') 생각 중';
    else if (c === 'net' && S.phase === 'place') sub += isSeatOffline(m.turn) ? ' · 연결 끊김' : ' · 상대 차례';
    $('turnSub').innerHTML = sub;
    $('turnCard').classList.toggle('active', c === 'local');
    $('cntW').textContent = m.onBoard[0];
    $('cntB').textContent = m.onBoard[1];
    $('queenTxt').textContent = R.queenText(m);
    $('roundTxt').textContent = '라운드 ' + m.round + (m.roundsToWin > 1 ? ' · ' + m.roundWins[0] + ':' + m.roundWins[1] : '');
    $('placer').classList.toggle('disabled', !(S.phase === 'place' && c === 'local'));
    let hint = '';
    if (S.phase === 'place') {
      if (c === 'local') hint = m.shotNo === 0 ? '좌우로 위치를 잡고, 뒤로 당겼다 놓아 발사' : (S.online || hasMultipleLocals() ? seat.name + ' 차례' : '내 차례');
      else if (c === 'ai') hint = 'AI 생각 중…';
      else hint = seat.name + ' 차례';
    } else if (S.phase === 'waitSync') hint = '결과 확인 중…';
    setHint(hint);
  }
  function hasMultipleLocals() { return S.ctrl.filter(c => c === 'local').length > 1; }
  let hintTimer = null;
  function setHint(t) {
    const h = $('hint');
    if (!t) { h.classList.remove('on'); return; }
    h.textContent = t; h.classList.add('on');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => h.classList.remove('on'), 2600);
  }
  let lastCounts = [9, 9];
  function bumpCounts() {
    const m = S.match; if (!m) return;
    [['cntW', 0], ['cntB', 1]].forEach(([id, i]) => {
      if (m.onBoard[i] !== lastCounts[i]) { const el = $(id); el.classList.add('bump'); setTimeout(() => el.classList.remove('bump'), 320); }
    });
    lastCounts = m.onBoard.slice();
  }
  function toast(text, kind) {
    const box = $('toasts');
    while (box.children.length >= 3) box.removeChild(box.firstChild);
    const el = document.createElement('div'); el.className = 'toast ' + (kind || '');
    el.textContent = text; box.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 380); }, 1700);
  }

  // =========================================================
  //  화면/메뉴
  // =========================================================
  const overlays = ['ovMenu', 'ovSetup', 'ovOnline', 'ovLobby', 'ovRules', 'ovSettings', 'ovPause', 'ovResult', 'ovConfirm'];
  const stack = [];
  function show(id, push) {
    overlays.forEach(o => { if (o !== id) $(o).classList.remove('show'); });
    if (id) $(id).classList.add('show');
    if (push) stack.push(push);
  }
  function back() {
    const prev = stack.pop();
    if (prev) show(prev); else show(S.match ? null : 'ovMenu');
    if (!prev && S.match) setPaused(false);
  }
  document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', back));
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
    const g = b.dataset.go;
    if (g === 'ai' || g === 'local') openSetup(g);
    else if (g === 'online') openOnline();
    else if (g === 'rules') show('ovRules', 'ovMenu');
    else if (g === 'settings') openSettings('ovMenu');
  }));

  // 메뉴 별 문양
  (function () {
    let s = '';
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 - Math.PI / 2, card = i % 2 === 0, L = card ? 24 : 18, w = card ? 3.6 : 3;
      const tx = Math.cos(a) * L, ty = Math.sin(a) * L, px = -Math.sin(a) * w, py = Math.cos(a) * w;
      s += '<path d="M0 0L' + tx.toFixed(2) + ' ' + ty.toFixed(2) + 'L' + px.toFixed(2) + ' ' + py.toFixed(2) + 'Z" fill="' + (card ? '#c8322a' : '#1b110b') + '"/>';
      s += '<path d="M0 0L' + tx.toFixed(2) + ' ' + ty.toFixed(2) + 'L' + (-px).toFixed(2) + ' ' + (-py).toFixed(2) + 'Z" fill="#f3e4c4" stroke="#2a1a12" stroke-width=".5"/>';
    }
    $('ornStar').innerHTML = s;
  })();
  // 규칙 텍스트
  $('rulesList').innerHTML = R.rulesText.map(r => '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>').join('');

  // ---------- 오프라인 설정 화면 ----------
  const setup = { kind: 'ai', mode: '2p', diff: 'normal', rounds: 1, seats: [] };
  function seg(id, val, cb) {
    const el = $(id);
    el.querySelectorAll('button').forEach(b => {
      b.classList.toggle('on', b.dataset.v === String(val));
      b.onclick = () => { el.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); cb(b.dataset.v); };
    });
  }
  function defaultSeats(kind, mode) {
    const positions = mode === '4p' ? [0, 1, 2, 3] : [0, 2];
    return positions.map((pos, i) => {
      const team = mode === '4p' ? i % 2 : i;
      let ctrl = 'local';
      if (kind === 'ai') ctrl = i === 0 ? 'local' : 'ai';
      const name = ctrl === 'ai' ? 'AI ' + (i) : (mode === '4p' ? '플레이어 ' + (i + 1) : '플레이어 ' + (i + 1));
      return { pos, team, ctrl, name };
    });
  }
  function openSetup(kind) {
    setup.kind = kind; setup.seats = defaultSeats(kind, setup.mode);
    $('setupTitle').textContent = kind === 'ai' ? 'AI 대전 설정' : '한 기기 대전 설정';
    seg('segMode', setup.mode, v => { setup.mode = v; setup.seats = defaultSeats(setup.kind, v); renderSeats(); });
    seg('segDiff', setup.diff, v => { setup.diff = v; });
    seg('segRounds', setup.rounds, v => { setup.rounds = +v; });
    renderSeats();
    show('ovSetup', 'ovMenu');
  }
  function renderSeats() {
    const box = $('seatList');
    box.innerHTML = '<div class="lbl">플레이어 ' + (setup.mode === '4p' ? '(파트너는 마주 앉음)' : '') + '</div>';
    setup.seats.forEach((s, i) => {
      const row = document.createElement('div'); row.className = 'seat';
      row.innerHTML = '<div><span class="chip ' + R.COLORS[s.team] + '"></span></div>' +
        '<div><input maxlength="10" value="' + s.name + '"><div class="pos">' + POS_KO[s.pos] + ' · ' + R.COLOR_KO[s.team] + (setup.mode === '4p' ? (s.team === 0 ? ' 팀' : ' 팀') : '') + '</div></div>' +
        '<select><option value="local">사람</option><option value="ai">AI</option></select>';
      const inp = row.querySelector('input'), sel = row.querySelector('select');
      sel.value = s.ctrl;
      inp.oninput = () => { s.name = inp.value.trim() || ('플레이어 ' + (i + 1)); };
      sel.onchange = () => { s.ctrl = sel.value; if (s.ctrl === 'ai' && /^플레이어/.test(s.name)) { s.name = 'AI ' + i; inp.value = s.name; } else if (s.ctrl === 'local' && /^AI/.test(s.name)) { s.name = '플레이어 ' + (i + 1); inp.value = s.name; } };
      box.appendChild(row);
    });
  }
  $('btnStart').onclick = () => {
    SM.unlock();
    const seats = setup.seats.map(s => ({ pos: s.pos, team: s.team, name: s.name, diff: setup.diff }));
    const ctrl = setup.seats.map(s => s.ctrl);
    if (ctrl.every(c => c === 'ai')) { ctrl[0] = 'local'; }
    startLocal({ mode: setup.mode, seats, roundsToWin: setup.rounds }, ctrl);
  };

  function startLocal(config, ctrl) {
    if (S.online) { Net.leave(true); S.online = false; }
    S.kind = 'local';
    S.config = config; S.ctrlBase = ctrl.slice();
    startMatchWith(config, ctrl);
    show(null); stack.length = 0;
  }
  function startMatchWith(config, ctrl, matchObj, snap) {
    S.match = matchObj || R.createMatch(config);
    S.ctrl = ctrl.slice();
    S.lastU = {}; S._viewInit = false; S.paused = false; S.pendingSync = null;
    if (snap) P.restore(S.world, snap); else P.rack(S.world);
    S.fx = []; S.pops = [];
    lastCounts = S.match.onBoard.slice();
    SM.playBgm('game');
    refreshBar();
    beginTurn();
    updateHUD();
  }

  // ---------- 결과 ----------
  function showResult(pub) {
    const m = S.match;
    const T = pub.roundWinner;
    const myTeams = m.seats.filter((s, i) => S.ctrl[i] === 'local').map(s => s.team);
    const iWin = myTeams.indexOf(T) >= 0;
    const allLocal = S.ctrl.every(c => c === 'local');
    SM.duckBgm(true);
    SM.play(allLocal || iWin ? 'win' : 'lose');
    setTimeout(() => SM.duckBgm(false), 5000);
    const name = R.teamName(m, T);
    $('resTitle').textContent = (m.over ? '최종 승리 · ' : '라운드 승리 · ') + name;
    $('resSub').textContent = myTeams.length && !allLocal ? (iWin ? '축하합니다! 승리했습니다.' : '아쉽게 패배했습니다.') : '';
    $('resW').textContent = m.roundWins[0]; $('resB').textContent = m.roundWins[1];
    $('resWn').textContent = R.teamName(m, 0); $('resBn').textContent = R.teamName(m, 1);
    $('resPts').textContent = '이번 라운드 ' + pub.points + '점 (남은 상대 원반 + 퀸 보너스) · 누적 ' + m.points[0] + ' : ' + m.points[1];
    const canControl = !S.online || Net.isHost;
    const nb = $('btnResNext');
    nb.style.display = canControl ? '' : 'none';
    nb.textContent = m.over ? '다시 하기' : '다음 라운드';
    if (!canControl) $('resSub').textContent += (m.over ? ' 방장이 새 게임을 시작할 수 있습니다.' : ' 방장이 다음 라운드를 시작합니다.');
    show('ovResult');
  }
  $('btnResNext').onclick = () => {
    const m = S.match;
    if (S.online && !Net.isHost) return;
    if (m.over) { restartMatch(); return; }
    R.nextRound(m);
    P.rack(S.world);
    S.lastU = {};
    lastCounts = m.onBoard.slice();
    show(null);
    if (S.online) Net.broadcast(fullState());
    beginTurn();
  };
  $('btnResMenu').onclick = () => toMenu();

  function restartMatch() {
    if (S.online) {
      if (!Net.isHost) { toast('방장만 재시작할 수 있습니다', 'warn'); return; }
      const cfg = S.config;
      S.match = R.createMatch(cfg);
      startMatchWith(cfg, S.ctrl, S.match);
      Net.broadcast(fullState());
      show(null); stack.length = 0;
      return;
    }
    startLocal(S.config, S.ctrlBase);
  }

  function toMenu() {
    if (S.online) { Net.leave(true); S.online = false; }
    S.match = null; S.phase = 'idle'; S.ai = null; S.paused = false;
    P.rack(S.world);
    S.viewTarget = 0;
    stack.length = 0;
    $('turnName').textContent = 'CARROM'; $('turnSub').textContent = '게임을 시작하세요';
    show('ovMenu');
    refreshBar();
    SM.playBgm('menu');
  }

  // ---------- 하단 버튼 ----------
  function refreshBar() {
    const g = guideOn(), lock = guideLocked();
    const guestLock = lock && !Net.isHost;
    $('sGuide').textContent = (g ? 'ON' : 'OFF') + (guestLock ? ' (방장)' : '');
    $('bGuide').classList.toggle('off', !g);
    $('bGuide').classList.toggle('locked', guestLock);
    const snd = SM.sfxOn || SM.bgmOn;
    $('sSound').textContent = snd ? 'ON' : 'OFF';
    $('bSound').classList.toggle('off', !snd);
  }
  $('bGuide').onclick = () => {
    if (guideLocked()) {
      if (Net.isHost) { hostSetGuide(!S.config.guide); return; }
      toast('조준 가이드는 방장만 바꿀 수 있습니다 (현재 ' + (S.config.guide ? 'ON' : 'OFF') + ')', 'info'); return;
    }
    settings.guide = !settings.guide; saveSettings(); refreshBar();
  };
  $('bSound').onclick = () => { SM.unlock(); const on = !(SM.sfxOn || SM.bgmOn); SM.setSfx(on); SM.setBgm(on); refreshBar(); };
  $('bPause').onclick = () => { if (!S.match) return; setPaused(true); $('pauseTitle').textContent = S.online ? '메뉴 (온라인 게임은 계속 진행됩니다)' : '일시정지'; show('ovPause'); };
  $('bRules').onclick = () => { if (S.match) setPaused(!S.online); show('ovRules', S.match ? null : 'ovMenu'); };
  $('bRestart').onclick = () => {
    if (!S.match) return;
    if (S.online && !Net.isHost) { toast('방장만 재시작할 수 있습니다', 'warn'); return; }
    confirmBox('재시작', '현재 게임을 처음부터 다시 시작할까요?', () => restartMatch());
  };
  $('btnResume').onclick = () => { setPaused(false); show(null); };
  $('btnPauseRules').onclick = () => show('ovRules', 'ovPause');
  $('btnPauseSettings').onclick = () => openSettings('ovPause');
  $('btnToMenu').onclick = () => confirmBox('메인 메뉴', S.online ? '온라인 방에서 나갑니다.' : '진행 중인 게임이 종료됩니다.', () => toMenu());
  function setPaused(p) {
    if (S.online) p = false;
    S.paused = p;
  }
  function confirmBox(title, text, yes) {
    $('cfTitle').textContent = title; $('cfText').textContent = text;
    const prevOpen = overlays.find(o => $(o).classList.contains('show'));
    show('ovConfirm');
    $('cfYes').onclick = () => { show(null); yes(); };
    $('cfNo').onclick = () => { show(prevOpen || null); if (!prevOpen) setPaused(false); };
  }
  function openSettings(from) {
    document.querySelectorAll('[data-set]').forEach(sw => {
      const k = sw.dataset.set;
      const val = () => k === 'bgm' ? SM.bgmOn : k === 'sfx' ? SM.sfxOn : settings[k];
      sw.classList.toggle('on', !!val());
      const locked = k === 'guide' && guideLocked() && !Net.isHost;
      sw.classList.toggle('locked', locked);
      if (k === 'guide') sw.classList.toggle('on', guideOn());
      sw.onclick = () => {
        SM.unlock();
        if (k === 'guide' && guideLocked()) {
          if (Net.isHost) { hostSetGuide(!S.config.guide); sw.classList.toggle('on', guideOn()); return; }
          toast('조준 가이드는 방장만 바꿀 수 있습니다', 'info'); return;
        }
        if (k === 'bgm') SM.setBgm(!SM.bgmOn); else if (k === 'sfx') SM.setSfx(!SM.sfxOn);
        else { settings[k] = !settings[k]; saveSettings(); if (k === 'autoRotate' && S.match) { S.viewTarget = viewPosFor() * Math.PI / 2; } }
        sw.classList.toggle('on', k === 'guide' ? guideOn() : !!val()); refreshBar();
      };
    });
    show('ovSettings', from);
  }

  // =========================================================
  //  온라인 대결
  // =========================================================
  const lobby = { mode: '2p', diff: 'normal', rounds: 1, guide: true, players: [], assign: [], started: false };
  function seatLayout(mode) { return mode === '4p' ? [[0, 0], [1, 1], [2, 0], [3, 1]] : [[0, 0], [2, 1]]; }

  function openOnline() {
    if (!Net.available()) { $('onStatus').textContent = '온라인 모듈을 불러오지 못했습니다. 인터넷 연결을 확인하세요.'; $('onStatus').className = 'status err'; }
    else { $('onStatus').textContent = ''; $('onStatus').className = 'status'; }
    let nick = ''; try { nick = localStorage.getItem('carrom_nick') || ''; } catch (e) {}
    $('nick').value = nick || ('플레이어' + Math.floor(Math.random() * 90 + 10));
    let last = null; try { last = JSON.parse(localStorage.getItem('carrom_last') || 'null'); } catch (e) {}
    const rj = $('btnRejoin');
    if (last && Date.now() - last.t < 3 * 3600 * 1000 && !last.host) { rj.style.display = ''; rj.textContent = '이전 방 다시 입장 (' + last.code + ')'; rj.onclick = () => doJoin(last.code); }
    else rj.style.display = 'none';
    show('ovOnline', 'ovMenu');
  }
  function nick() { const n = ($('nick').value || '').trim().slice(0, 10) || '플레이어'; try { localStorage.setItem('carrom_nick', n); } catch (e) {} return n; }
  function onStatus(t, err) { $('onStatus').textContent = t; $('onStatus').className = 'status' + (err ? ' err' : ''); }
  function errText(err) {
    const t = err && err.type;
    if (t === 'peer-unavailable') return '방을 찾을 수 없습니다. 코드를 확인하세요.';
    if (t === 'network' || t === 'server-error' || t === 'socket-error') return '연결 서버에 접속할 수 없습니다. 잠시 후 다시 시도하세요.';
    if (t === 'browser-incompatible') return '이 브라우저는 온라인 대결을 지원하지 않습니다.';
    if (err && err.message === 'timeout') return '연결 시간이 초과되었습니다.';
    return '연결에 실패했습니다. (' + (t || '오류') + ')';
  }

  $('btnHost').onclick = () => {
    SM.unlock();
    if (!Net.available()) return;
    const name = nick();
    onStatus('방을 만드는 중…');
    $('btnHost').disabled = true;
    Net.host(name, (err, code) => {
      $('btnHost').disabled = false;
      if (err) { onStatus(errText(err), true); return; }
      S.online = true; Net.isHost = true;
      lobby.players = [{ cid: Net.myCid(), name, online: true, host: true }];
      lobby.started = false;
      setLobbyMode(lobby.mode);
      try { localStorage.setItem('carrom_last', JSON.stringify({ code, t: Date.now(), host: true })); } catch (e) {}
      openLobby();
    });
  };
  $('btnJoin').onclick = () => doJoin($('joinCode').value);
  function doJoin(code) {
    SM.unlock();
    if (!Net.available()) return;
    code = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 5) { onStatus('5자리 방 코드를 입력하세요.', true); return; }
    const name = nick();
    onStatus('입장하는 중…');
    Net.join(code, name, (err) => {
      if (err) { onStatus(errText(err), true); return; }
      S.online = true; Net.isHost = false;
      try { localStorage.setItem('carrom_last', JSON.stringify({ code, t: Date.now(), host: false })); } catch (e) {}
      Net.send({ t: 'hello', name, cid: Net.myCid() });
      onStatus('');
      openLobby();
    });
  }

  function setLobbyMode(mode) {
    lobby.mode = mode;
    const L = seatLayout(mode);
    const old = lobby.assign.slice();
    lobby.assign = L.map(() => null);
    // 사람 우선 재배치
    const humans = lobby.players.filter(p => p.online || old.indexOf(p.cid) >= 0).map(p => p.cid);
    humans.slice(0, L.length).forEach((cid, i) => { lobby.assign[i] = cid; });
  }
  function autoAssign(cid) {
    if (lobby.assign.indexOf(cid) >= 0) return;
    const i = lobby.assign.findIndex(a => a === null || a === 'AI');
    if (i >= 0) lobby.assign[i] = cid;
  }
  function openLobby() {
    $('lbCode').textContent = Net.code;
    const host = Net.isHost;
    $('lbHostOpts').style.display = host ? '' : 'none';
    $('lbHostOpts2').style.display = host ? '' : 'none';
    $('lbSeatHelp').style.display = host ? '' : 'none';
    $('btnLbStart').style.display = host ? '' : 'none';
    if (host) {
      seg('lbMode', lobby.mode, v => { setLobbyMode(v); pushLobby(); });
      seg('lbDiff', lobby.diff, v => { lobby.diff = v; pushLobby(); });
      seg('lbRounds', lobby.rounds, v => { lobby.rounds = +v; pushLobby(); });
      seg('lbGuide', lobby.guide ? 'on' : 'off', v => { lobby.guide = v === 'on'; pushLobby(); });
    }
    renderLobby();
    show('ovLobby');
    stack.length = 0;
  }
  function renderLobby() {
    const box = $('lbSeats'); box.innerHTML = '';
    const L = seatLayout(lobby.mode);
    L.forEach(([pos, team], i) => {
      const a = lobby.assign[i];
      const p = lobby.players.find(x => x.cid === a);
      const row = document.createElement('div');
      row.className = 'lseat' + (Net.isHost ? ' click' : '');
      const nm = p ? p.name + (p.cid === Net.myCid() ? ' (나)' : '') : (a === 'AI' || a == null ? 'AI · ' + DIFF_KO[lobby.diff] : '?');
      const tag = p ? (p.host ? '방장' : (p.online ? '접속 중' : '연결 끊김')) : (a == null ? '빈 자리 → AI' : 'AI');
      row.innerHTML = '<span class="chip ' + R.COLORS[team] + '"></span><span class="nm">' + escapeHtml(nm) + '</span><span class="tag">' + POS_KO[pos] + ' · ' + tag + '</span>';
      if (Net.isHost) row.onclick = () => cycleSeat(i);
      box.appendChild(row);
    });
    const waiting = lobby.players.filter(p => lobby.assign.indexOf(p.cid) < 0 && p.online);
    let st = '접속 ' + lobby.players.filter(p => p.online).length + '명';
    if (waiting.length) st += ' · 관전: ' + waiting.map(p => p.name).join(', ');
    if (!Net.isHost) st += ' · 방장이 시작하기를 기다리는 중';
    $('lbGuideInfo').textContent = '조준 가이드: ' + (lobby.guide ? 'ON' : 'OFF') + (Net.isHost ? '' : ' (방장이 설정)');
    $('lbStatus').textContent = st;
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function cycleSeat(i) {
    const opts = ['AI'].concat(lobby.players.filter(p => p.online).map(p => p.cid));
    const cur = lobby.assign[i] == null ? 'AI' : lobby.assign[i];
    let k = opts.indexOf(cur);
    for (let n = 0; n < opts.length; n++) {
      k = (k + 1) % opts.length;
      const o = opts[k];
      if (o === 'AI' || lobby.assign.indexOf(o) < 0 || lobby.assign[i] === o) break;
    }
    const nv = opts[k];
    // 다른 자리에 있던 사람을 옮기면 그 자리는 AI
    const j = lobby.assign.indexOf(nv);
    if (nv !== 'AI' && j >= 0 && j !== i) lobby.assign[j] = 'AI';
    lobby.assign[i] = nv;
    pushLobby();
  }
  function pushLobby() { renderLobby(); Net.broadcast({ t: 'lobby', lobby: lobbyPublic() }); }
  function lobbyPublic() { return { mode: lobby.mode, diff: lobby.diff, rounds: lobby.rounds, guide: lobby.guide, players: lobby.players, assign: lobby.assign, started: lobby.started }; }

  $('btnShare').onclick = () => {
    const url = location.origin + location.pathname + '?room=' + Net.code;
    const text = 'CARROM 캐롬 한 판 할래요? 방 코드 ' + Net.code;
    if (navigator.share) navigator.share({ title: 'CARROM 온라인 대결', text, url }).catch(() => {});
    else copyText(text + '\n' + url, '초대 링크를 복사했습니다');
  };
  $('btnCopy').onclick = () => copyText(Net.code, '방 코드를 복사했습니다');
  function copyText(t, okMsg) {
    const done = () => { $('lbStatus').textContent = okMsg; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, () => fallbackCopy(t, done));
    else fallbackCopy(t, done);
  }
  function fallbackCopy(t, done) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) {} ta.remove(); }
  $('btnLbLeave').onclick = () => { Net.leave(true); S.online = false; try { localStorage.removeItem('carrom_last'); } catch (e) {} show('ovMenu'); };

  $('btnLbStart').onclick = () => {
    if (!Net.isHost) return;
    const L = seatLayout(lobby.mode);
    const seats = L.map(([pos, team], i) => {
      const a = lobby.assign[i];
      const p = lobby.players.find(x => x.cid === a);
      return p ? { pos, team, name: p.name, cid: p.cid, diff: lobby.diff } : { pos, team, name: 'AI ' + (i + 1), cid: 'AI', diff: lobby.diff };
    });
    lobby.started = true;
    S.config = { mode: lobby.mode, seats, roundsToWin: lobby.rounds, guide: !!lobby.guide };
    S.kind = 'online';
    const ctrl = seats.map(s => s.cid === Net.myCid() ? 'local' : (s.cid === 'AI' ? 'ai' : 'net'));
    startMatchWith(S.config, ctrl);
    Net.broadcast(fullState());
    show(null); stack.length = 0;
  };

  function fullState() {
    return { t: 'full', config: S.config, match: S.match, snap: P.snapshot(S.world), phase: S.phase, lobby: lobbyPublic() };
  }
  function ctrlForGuest(seats) { return seats.map(s => s.cid === Net.myCid() ? 'local' : 'net'); }
  function isSeatOffline(i) {
    const s = S.match && S.match.seats[i]; if (!s || !s.cid || s.cid === 'AI') return false;
    const p = lobby.players.find(x => x.cid === s.cid);
    return !p || !p.online;
  }

  let aimSentAt = 0;
  function sendAim(dx, dy, p) {
    if (!S.online || !S.match) return;
    const now = performance.now();
    if (now - aimSentAt < 70 && p > 0) return;
    aimSentAt = now;
    const st = S.world.bodies[19];
    const msg = { t: 'aim', key: turnKey(), x: st.x, y: st.y, u: S.strikerU, dx, dy, p };
    if (Net.isHost) Net.broadcast(msg); else Net.send(msg);
  }

  // 방장: 끊긴 플레이어 차례는 잠시 후 AI가 대신 진행
  function hostWatchdog(now) {
    const m = S.match; if (!m || S.phase !== 'place') return;
    const i = m.turn;
    if (S.ctrl[i] !== 'net' || S.ai) { S.offT = 0; return; }
    if (isSeatOffline(i)) {
      if (!S.offT) S.offT = now;
      if (now - S.offT > 9000) { S.offT = 0; toast(m.seats[i].name + ' 연결 끊김 · AI가 대신 진행', 'warn'); startAI('normal'); }
    } else S.offT = 0;
  }

  // ---- 네트워크 이벤트 ----
  Net.on('join', (cid, name) => {
    let p = lobby.players.find(x => x.cid === cid);
    if (p) { p.online = true; p.name = name || p.name; }
    else { p = { cid, name: name || '손님', online: true }; lobby.players.push(p); }
    if (!lobby.started) { autoAssign(cid); pushLobby(); }
    else {
      renderLobby();
      Net.sendTo(cid, fullState());
      Net.broadcast({ t: 'lobby', lobby: lobbyPublic() });
      const seatIdx = S.match.seats.findIndex(s => s.cid === cid);
      toast(name + (seatIdx >= 0 ? ' 재접속' : ' 관전 입장'), 'info');
      updateHUD();
    }
  });
  Net.on('leave', cid => {
    const p = lobby.players.find(x => x.cid === cid);
    if (!p) return;
    p.online = false;
    if (!lobby.started) {
      lobby.players = lobby.players.filter(x => x.cid !== cid);
      const i = lobby.assign.indexOf(cid); if (i >= 0) lobby.assign[i] = null;
      pushLobby();
    } else {
      Net.broadcast({ t: 'lobby', lobby: lobbyPublic() });
      toast(p.name + ' 연결 끊김', 'warn');
      updateHUD();
    }
  });
  Net.on('hostLost', () => {
    if (!S.online) return;
    S.online = false;
    Net.leave(true);
    toast('방장과의 연결이 끊어졌습니다', 'foul');
    setTimeout(() => { if (!S.online) { S.match = null; S.phase = 'idle'; show('ovOnline', 'ovMenu'); onStatus('방장과의 연결이 끊어졌습니다. 같은 코드로 다시 입장할 수 있습니다.', true); openOnline(); } }, 1200);
  });
  Net.on('msg', (d, from) => {
    if (!d || typeof d !== 'object') return;
    if (Net.isHost) hostMsg(d, from); else guestMsg(d);
  });

  function hostMsg(d, cid) {
    const m = S.match;
    if (d.t === 'hello') {
      const p = lobby.players.find(x => x.cid === cid); if (p && d.name) { p.name = String(d.name).slice(0, 10); }
      if (!lobby.started) pushLobby();
      return;
    }
    if (!m) return;
    const i = m.turn, seat = m.seats[i];
    if (d.t === 'aim') {
      if (seat.cid !== cid || S.phase !== 'place' || d.key !== turnKey()) return;
      applyRemoteAim(d);
      Net.broadcast(d, cid);
    } else if (d.t === 'shot') {
      if (seat.cid !== cid || S.phase !== 'place' || d.key !== turnKey() || S.ctrl[i] !== 'net') return;
      if (![d.x, d.y, d.vx, d.vy].every(Number.isFinite)) return;
      Net.broadcast(d, cid);
      remoteFire(d);
    }
  }
  function applyRemoteAim(d) {
    S.remoteAim = { dx: d.dx, dy: d.dy, p: d.p, valid: true };
    if (Number.isFinite(d.u) && S.ctrl[S.match.turn] !== 'local') setStrikerU(d.u);
  }
  function remoteFire(d) {
    const v2 = d.vx * d.vx + d.vy * d.vy;
    if (v2 > P.VMAX * P.VMAX * 1.01) { const s = P.VMAX / Math.sqrt(v2); d.vx *= s; d.vy *= s; }
    if (Number.isFinite(d.u)) S.strikerU = d.u;
    fireShot(d.x, d.y, d.vx, d.vy, true);
  }

  function guestMsg(d) {
    if (d.t === 'lobby') {
      Object.assign(lobby, d.lobby);
      if (!S.match) renderLobby();
      if (S.match) updateHUD();
    } else if (d.t === 'full') {
      Object.assign(lobby, d.lobby || {});
      S.config = d.config; S.kind = 'online';
      S.ai = null;
      startMatchWith(d.config, ctrlForGuest(d.config.seats), d.match, d.snap);
      show(null); stack.length = 0;
    } else if (d.t === 'guide') {
      if (S.config) { S.config.guide = !!d.on; refreshBar(); toast('방장이 조준 가이드를 ' + (d.on ? '켰습니다' : '껐습니다'), 'info'); }
    } else if (d.t === 'aim') {
      if (!S.match || S.phase !== 'place' || d.key !== turnKey()) return;
      if (S.ctrl[S.match.turn] === 'local') return;
      applyRemoteAim(d);
    } else if (d.t === 'shot') {
      if (!S.match) return;
      if (d.key !== turnKey() || S.phase !== 'place') { S.pendingShot = d; return; }
      if (S.ctrl[S.match.turn] === 'local') return;
      remoteFire(d);
    } else if (d.t === 'sync') {
      if (!S.match) return;
      if (S.phase === 'moving') { S.pendingSync = d; return; }
      applySync(d);
    }
  }
  function applySync(d) {
    P.restore(S.world, d.snap);
    const st = S.world.bodies[19]; st.active = true;
    S.match = d.match;
    S.phase = 'resolving';
    afterResolve(d.res);
  }

  // ---------- URL 초대 ----------
  (function () {
    const q = new URLSearchParams(location.search).get('room');
    if (q) {
      setTimeout(() => {
        openOnline();
        $('joinCode').value = q.toUpperCase().slice(0, 5);
        onStatus('닉네임을 확인하고 입장을 누르세요.');
      }, 60);
    }
  })();

  // =========================================================
  //  시작
  // =========================================================
  SM.init();
  refreshBar();
  layout();
  SM.playBgm('menu');
  requestAnimationFrame(loop);
})();
