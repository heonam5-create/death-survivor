/* FISHING LEGEND — 낚시 장면: 렌더링, 줄 조작, 입질·챔질, 장력 전투 */
FL.Fishing = (function () {
  const D = FL.DATA, P = FL.Pix, AI = FL.FishAI;
  const S = {
    W: 216, H: 384, surfaceY: 130, ppm: 10, worldH: 600, maxDepth: 8, camY: 0, camYT: 0,
    region: null, point: 0, mode: 'demo', time: 'day',
    bg: {}, bgFrom: null, bgFade: 1, ground: null, shoreY: 90,
    fishes: [], parts: [], hookDepth: 0, locked: false, reelDown: false,
    phase: 'wait', approacher: null, biteFish: null, biteT: 0, biteWin: 1,
    fight: null, landing: null, failT: 0, t: 0, spawnT: 0, biteMult: 1,
    flashT: 0, cast: null, castBonus: 1, castBonusT: 0, plunge: 0, hitstop: 0, bobber: { dip: 0, vy: 0, twitch: 0, sway: 0 }, ropeA: null, ropeB: null, loose: false, lineJit: 0, rodLoad: 0, castT: 0, weather: 'clear', shake: 0, actCD: 0, hudT: 0, tutorial: null,
  };
  let canvas, g, lc, lg;

  function init(cv) { canvas = cv; g = cv.getContext('2d'); g.imageSmoothingEnabled = false; lc = document.getElementById('lineFx'); lg = lc ? lc.getContext('2d') : null; resize(); }
  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    const asp = Math.max(1.2, Math.min(2.3, r.height / Math.max(1, r.width)));
    S.W = 216; S.H = Math.round(216 * asp);
    canvas.width = S.W; canvas.height = S.H;
    if (lc) { const dpr = Math.min(3, window.devicePixelRatio || 1); lc.width = Math.round(r.width * dpr); lc.height = Math.round(r.height * dpr); S.dpr = dpr; }
    g.imageSmoothingEnabled = false;
    if (S.region) layout();
  }
  function layout() {
    const pt = S.region.points[S.point];
    S.maxDepth = pt.depth;
    S.surfaceY = Math.round(S.H * 0.34);
    const avail = S.H - S.surfaceY - 26;
    S.ppm = Math.max(avail / S.maxDepth, 3.6);
    S.worldH = Math.round(S.surfaceY + S.maxDepth * S.ppm + 26);
    S.bg = {}; S.bgFrom = null;
    S.standY = standY();
  }
  function standY() {
    const pt = S.region.points[S.point];
    if (pt.boat > 0 || FL.S.boat > 0 && S.mode === 'demo' && pt.boat > 0) return null;
    return S.surfaceY - ({ lake: 8, valley: 12, harbor: 10, glacier: 5, golden: 8 }[S.region.id] || 8);
  }
  function getBg(time) {
    if (!S.bg[time]) S.bg[time] = FL.Scenery.build(S.region.id, S.point, time, S.W, S.worldH, S.surfaceY, S.ppm, { shore: S.region.points[S.point].boat === 0 });
    return S.bg[time];
  }
  function setRegion(id, pointIdx, mode) {
    S.region = FL.World.region(id); S.point = pointIdx || 0; S.mode = mode || 'demo';
    layout();
    S.time = FL.World.slot(); getBg(S.time); S.ground = S.bg[S.time].groundAt; S.shoreY = S.bg[S.time].shoreY;
    S.fishes.length = 0; S.parts.length = 0; S.approacher = null; S.biteFish = null; S.fight = null; S.landing = null;
    S.hookDepth = 0; S.locked = false; S.phase = 'wait'; S.camY = S.camYT = 0; S.spawnT = 0; S.cast = null; S.plunge = 0; S.castBonus = 1; S.castBonusT = 0;
    S.ropeA = new FL.Line.Rope(18); S.ropeB = new FL.Line.Rope(14); S.loose = false; S.lineJit = 0; S.rodLoad = 0;
    S.weather = FL.World.weather(id); FL.Weather.snapTo(S.weather);
    for (let i = 0; i < 4; i++) spawn(true);
  }

  // ───── 좌표 ─────
  const depthY = d => S.surfaceY + d * S.ppm;
  const yDepth = y => (y - S.surfaceY) / S.ppm;
  // 상황에 맞는 낚시꾼 자세 (대기·던지기·릴 감기·힘겨루기·끌려감·들어올리기·확인)
  function manPose() {
    const breathe = Math.floor(S.t * 1.2) % 2;
    if (S.mode !== 'play') return P.angler('idle', 0, 0, breathe);
    if (S.castT > 0) return P.angler('cast', null, 0, 0, 1 - S.castT / 0.45);
    if (S.landing) return S.landing.stage === 'hold' ? P.angler('inspect', 1, 0, breathe) : (S.landing.stage === 'rise' ? P.angler('fight', -2.5, S.t * 9, 0) : P.angler('lift', -3 + S.landing.lift, 0, 0));
    if (S.fight) {
      const T = S.fight.T;
      if (T > 0.78) return P.angler('pulled', 2 + (T - 0.78) * 6, 0, 0);          // 큰 물고기에 끌려가는 상체
      return P.angler('fight', -1 - T * 2.5, S.reelDown ? 0 : S.t * 10, 0);
    }
    if (S.phase === 'bite') return P.angler('idle', 1, 0, 0);
    if (S.phase === 'wait' && !S.reelDown && !S.locked && S.hookDepth > 0) return P.angler('reel', 0, S.t * 7, breathe);
    return P.angler('idle', 0, 0, breathe);
  }
  function rodTip() {
    const fm = fishermanPos(); const man = manPose();
    const hx = fm.x - 2 + man.hand[0], hy = fm.y + 34 - 36 + man.hand[1];
    const T = S.rodLoad;
    let a = -0.95 + T * 0.55 + (S.phase === 'bite' ? 0.18 + Math.sin(S.t * 30) * 0.06 : 0) + S.bobber.twitch * 0.12;
    if (S.fight) a += Math.sin(S.t * 40) * T * 0.04;
    if (S.landing) a -= S.landing.lift * 0.5;
    a += Math.sin(S.t * 2.7) * FL.Weather.wind * 0.03;   // 바람에 낚싯대가 미세하게 흔들림
    const len = 40;
    return { hx, hy, x: hx + Math.cos(a) * len, y: hy + Math.sin(a) * len, a };
  }
  function fishermanPos() {
    const pt = S.region.points[S.point];
    if (S.standY != null) return { x: 30, y: S.standY - 34, boat: null };
    const lvl = Math.max(1, FL.S.boat), b = P.boat(lvl);
    const bob = Math.sin(S.t * 1.6) * (0.8 + FL.Weather.wind * 1.6);
    const bx = 4, by = S.surfaceY - b.deckY - 1 + bob;
    return { x: bx + Math.round(b.width * 0.62) - 6, y: by + b.deckY - 33, boat: b, bx, by };
  }
  function entryX() {
    const tip = rodTip();
    if (S.fight) { const fx = S.fight.fish.x; return Math.max(tip.x + 2, Math.min(S.W - 4, tip.x + 6 + (fx - tip.x) * 0.35)); }
    return Math.round(tip.x + 6 + S.bobber.sway);
  }
  function hookPos() { return { x: entryX() + 0.5 + Math.sin(S.t * 0.7) * 2.5 * Math.min(1, S.hookDepth / 2), y: depthY(S.hookDepth) }; }
  function baitAvailable() { return S.mode === 'play' && S.phase === 'wait' && S.hookDepth > 0.3; }
  function canAttract(f) { return baitAvailable() && !S.approacher; }

  // ───── 스폰 ─────
  function spawn(initial) {
    if (!S.region) return;
    const ctx = FL.World.context(S.region.id, S.point);
    const hint = S.mode === 'play' && S.hookDepth > 0.5 ? S.hookDepth : null;
    const sp = FL.World.pickSpecies(ctx, hint);
    const inst = FL.World.rollIndividual(sp, ctx);
    const d0 = Math.max(0.5, sp.depth[0]), d1 = Math.min(S.maxDepth - 0.5, sp.depth[1]);
    let d = d0 + Math.random() * Math.max(0, d1 - d0);
    if (hint != null) d = Math.max(d0, Math.min(d1, hint + (Math.random() - 0.5) * 6));
    else if (S.mode === 'demo') d = Math.max(d0, Math.min(d1, yDepth(S.camY + S.surfaceY + Math.random() * (S.H - S.surfaceY))));
    const side = Math.random() < 0.5 ? 1 : -1;
    const f = new AI.Fish(S, sp, inst, side, Math.max(0.5, d));
    if (initial) f.x = 20 + Math.random() * (S.W - 40);
    S.fishes.push(f);
  }

  // ───── 파티클 ─────
  function part(type, x, y, vx, vy, life, c) {
    if (S.parts.length > 320) S.parts.shift();
    S.parts.push({ type, x, y, vx, vy, life, max: life, c });
  }
  function splash(x, y, n, big) {
    for (let i = 0; i < n; i++) part('drop', x + (Math.random() - 0.5) * 6, y, (Math.random() - 0.5) * (big ? 60 : 30), -20 - Math.random() * (big ? 90 : 45), 0.6 + Math.random() * 0.5);
    part('ring', x, S.surfaceY, 0, 0, 1.0); part('ring', x, S.surfaceY, 0, 0, 1.4);
  }

  function ripple(x, big) { part('ring', x, S.surfaceY, 0, 0, big ? 0.7 : 0.45); if (big && Math.random() < 0.3) part('drop', x, S.surfaceY - 1, (Math.random() - 0.5) * 12, -18 - Math.random() * 14, 0.3); }
  // ───── 입력 ─────
  function setReel(down) {
    const was = S.reelDown; S.reelDown = down;
    if (S.mode !== 'play' || S.phase !== 'wait') return;
    if (down && !was && S.hookDepth < 0.1 && !S.cast) {
      // 캐스팅 차지 시작: 게이지가 왕복하고, 손을 떼는 순간 던진다
      S.cast = { power: 0, dir: 1, t: 0 }; S.locked = false; FL.Audio.sfx('castCharge');
    } else if (!down && was && S.cast) doCast();
    else if (down) S.locked = false;
  }
  function doCast() {
    const p = S.cast ? S.cast.power : 50; S.cast = null; S.castT = 0.45; S.rodLoad = 0;
    const perfect = p >= 68 && p <= 92, good = p >= 40 && p < 98;
    S.castBonus = perfect ? 1.35 : good ? 1.15 : 1;
    S.castBonusT = perfect ? 20 : good ? 15 : 0;
    S.plunge = 1.2 + p / 100 * 2.6; S.locked = true;   // 캐스팅 후 자동 고정 (액션 버튼으로 해제, 릴 누르면 더 내림)   // 파워만큼 미끼가 빠르게 가라앉는다
    S.bobber.sway = (p - 60) / 14;
    splash(entryX(), S.surfaceY, perfect ? 16 : 8, perfect);
    FL.Audio.sfx(perfect ? 'castPerfect' : 'cast'); FL.Audio.vibrate(perfect ? [25, 30, 45] : 20);
    if (perfect) { S.flashT = 0.16; S.shake = Math.max(S.shake, 1.2); for (let i = 0; i < 14; i++) part('spark', entryX(), S.surfaceY - 4, (Math.random() - 0.5) * 70, -30 - Math.random() * 60, 0.5); }
    FL.UI.float(perfect ? '퍼펙트 캐스팅! 입질 확률 UP' : good ? '좋은 캐스팅!' : '캐스팅…', perfect ? 'gold' : good ? 'good' : 'info');
  }
  function action() {
    if (S.mode !== 'play') return;
    // 챔질·타이밍 액션은 쿨다운에 막히면 안 된다 (짧은 판정 창을 놓침)
    const urgent = S.phase === 'bite' || (S.phase === 'fight' && S.fight && S.fight.window);
    if (S.actCD > 0 && !urgent) return;
    S.actCD = 0.25;
    if (S.phase === 'wait') {
      if (S.approacher && S.approacher.state === 'nibble') { // 너무 이른 챔질
        const f = S.approacher; f.flee(); FL.UI.float('너무 일찍 챔질했습니다!', 'bad'); FL.Audio.sfx('fail'); return;
      }
      if (S.hookDepth > 0.2) { S.locked = !S.locked; FL.Audio.sfx('click'); FL.UI.float(S.locked ? '줄 고정' : '고정 해제', 'info'); }
      return;
    }
    if (S.phase === 'bite') return strike();
    if (S.phase === 'fight') return fightAction();
  }

  // ───── 입질·챔질 ─────
  function onNibble(f) {
    S.bobber.dip = 2.5; S.bobber.twitch = 1; S.lineJit = Math.max(S.lineJit, 0.7); FL.Audio.sfx('nibble'); FL.Audio.vibrate(15);
    part('ring', entryX(), S.surfaceY, 0, 0, 0.8);
  }
  function onBite(f) {
    S.phase = 'bite'; S.biteFish = f; S.biteT = 0;
    S.biteWin = Math.max(0.55, Math.min(1.15, 1.15 - f.sp.rarity * 0.07 - f.sp.speed * 0.05)) * FL.Equip.stats().focus;
    S.bobber.dip = 8; S.lineJit = 1.4; FL.Audio.sfx('bite'); FL.Audio.vibrate([60, 40, 60]);
    splash(entryX(), S.surfaceY, 6, false);
    FL.Eco.useBait();
  }
  function strike() {
    const f = S.biteFish; const q = S.biteT / S.biteWin;
    let quality, hold, label;
    if (q < 0.32) { quality = 'perfect'; hold = 100; label = '완벽한 챔질!'; FL.S.stats.perfect++; FL.Audio.sfx('perfect'); }
    else if (q < 0.7) { quality = 'good'; hold = 85; label = '챔질 성공'; }
    else { quality = 'late'; hold = 58; label = '늦은 챔질'; }
    FL.Audio.sfx('hook'); FL.Audio.vibrate(40);
    if (quality === 'perfect') { S.hitstop = 0.13; S.flashT = 0.2; S.shake = Math.max(S.shake, 2); splash(entryX(), S.surfaceY, 18, true); for (let i = 0; i < 18; i++) part('spark', entryX(), S.surfaceY - 2, (Math.random() - 0.5) * 90, -20 - Math.random() * 80, 0.55); }
    else if (quality === 'good') splash(entryX(), S.surfaceY, 8, false);
    FL.UI.float(label, quality === 'perfect' ? 'gold' : quality === 'late' ? 'warn' : 'good');
    startFight(f, quality, hold);
  }
  function missBite(reason) {
    const f = S.biteFish; S.biteFish = null; S.approacher = null;
    FL.Audio.sfx('fail'); FL.Audio.vibrate(60);
    if (f) f.flee();
    fail('miss', reason || '입질을 놓쳤습니다');
  }

  // ───── 전투 ─────
  function startFight(fish, quality, hold) {
    S.phase = 'fight'; S.biteFish = null; S.approacher = null;
    fish.state = 'hooked';
    const sp = fish.sp, inst = fish.inst;
    fish.sizeK = Math.max(0.5, Math.min(2.3, Math.pow(inst.w / FL.Eco.midWeight(sp), 0.42))) * (inst.v === 'giant' ? 1.25 : 1);
    const ex = entryX();
    const F = {
      fish, quality, hold, T: 0.3, S: quality === 'perfect' ? 0.9 : 1, over: 0, slack: 0, time: 0,
      mx: (fish.x - ex) / S.ppm, my: Math.max(0.5, S.hookDepth), D: 0, startD: 0,
      beh: null, prev: null, window: null, lastDone: false, jump: 0, pool: 1 + Math.pow(sp.force * fish.sizeK, 0.8) * 0.13,
      fatigue: 0, oppCD: 3, maxT: 0, acts: 0, combo: 0, comboT: 0, jumpCD: 2.5,
    };
    F.D = Math.hypot(F.mx, F.my); F.startD = F.D;
    F.beh = AI.nextBehavior(F); if (F.beh.type === 'last') F.lastDone = false;
    S.fight = F; FL.S.stats.fights++;
    FL.Audio.playMusic('fight');
    if (F.beh.tele) openWindow(F, F.beh.tele, 0.9);
  }
  function openWindow(F, kind, dur) {
    const st = FL.Equip.stats();
    F.window = { kind, t: dur * st.focus, max: dur * st.focus };
    F.fish.flash = dur;
    FL.Audio.sfx('action');
    FL.UI.float(AI.TELE_TEXT[kind], 'tele');
  }
  function fightAction() {
    const F = S.fight; if (!F) return;
    const w = F.window;
    if (!w) { F.T = Math.min(1.2, F.T + 0.08); FL.UI.float('헛손질!', 'bad'); return; }
    F.window = null; F.acts++; FL.Audio.sfx('actionOk'); FL.Audio.vibrate(25);
    if (w.kind === 'release') { F.beh.f *= 0.4; F.T = Math.max(0, F.T - 0.25); F.S -= 0.04; FL.UI.float('줄 풀기 성공!', 'good'); }
    else if (w.kind === 'counter') { F.S -= 0.1; F.hold = Math.min(100, F.hold + 10); F.beh.t = Math.min(F.beh.t, 0.4); FL.UI.float('완벽한 대응!', 'good'); }
    else if (w.kind === 'focus') { F.beh.f *= 0.5; F.S -= 0.05; FL.UI.float('집중! 버텨냈다', 'gold'); }
    else if (w.kind === 'reel') { const pull = Math.min(F.D * 0.18, 8); const k = (F.D - pull) / F.D; F.mx *= k; F.my *= k; F.S -= 0.03; FL.UI.float('릴 회수 보너스!', 'gold'); }
    else if (w.kind === 'jump') { F.S -= 0.06; F.hold = Math.min(100, F.hold + 6); FL.Audio.sfx('jumpOk'); FL.UI.float('점프 대응 성공!', 'gold'); splash(F.fish.x, S.surfaceY, 12, true); }
    F.fish.flash = 0;
  }
  function updateFight(dt) {
    const F = S.fight, fish = F.fish, sp = fish.sp, st = FL.Equip.stats();
    F.time += dt;
    const reeling = !S.reelDown;
    // 행동 갱신
    F.beh.t -= dt;
    if (F.window) {
      F.window.t -= dt;
      if (F.window.t <= 0) {
        const k = F.window.kind; F.window = null;
        if (k === 'release' && reeling) { F.T += 0.28; FL.UI.float('몸부림에 줄이 당겨진다!', 'bad'); }
        if (k === 'focus' && reeling) F.T += 0.18;
        if (k === 'jump') { F.hold -= 8; S.shake = Math.max(S.shake, 2); FL.UI.float('점프에 바늘이 흔들린다!', 'bad'); }
      }
    }
    if (F.beh.t <= 0) {
      F.prev = F.beh.type; F.beh = AI.nextBehavior(F);
      if (F.beh.tele) openWindow(F, F.beh.tele, F.beh.tele === 'focus' ? 1.1 : 0.9);
      if (F.beh.type === 'rest' && F.S < 0.32 && F.oppCD <= 0) { openWindow(F, 'reel', 1.3); F.oppCD = 4; }
      if (F.beh.type !== 'rest') FL.Audio.sfx('thrash');
    }
    F.oppCD -= dt;
    // 힘 계산
    const wk = D.WEATHERS[S.weather].force - (D.WEATHERS[S.weather].rough ? st.storm : 0);
    // 2분 이상 끌면 물고기 힘이 서서히 빠진다 (장비 부족 시 교착 방지)
    const tired = F.time > 120 ? Math.max(0.12, 1 - (F.time - 120) / 90) : 1;
    const Fz = sp.force * fish.sizeK * F.beh.f * (0.3 + 0.7 * Math.max(0, F.S)) * wk * tired;
    F.fatigue = Math.min(0.3, F.time / 220) * (1 - st.fatigue * 1.4);
    const Pw = st.power * (1 - Math.max(0, F.fatigue));
    const C = st.limit * st.absorb;
    // 이동
    const v = AI.swimVector(F, F.beh, dt);
    const spdK = 0.9 + Math.min(0.6, (fish.sizeK - 1) * 0.3);
    if (reeling) {
      const free = Math.max(0.08, Math.min(0.92, Fz / (Fz + Pw)));
      F.mx += v[0] * spdK * free * dt; F.my += v[1] * spdK * free * dt;
      const pull = st.speed * Math.max(0.14, Math.min(1, 1 - Fz / (2.2 * Pw)));
      const d = Math.hypot(F.mx, F.my) || 1;
      const step = Math.min(d, pull * dt);
      F.mx -= F.mx / d * step; F.my -= F.my / d * step * 0.9;
      FL.Audio.reel(Math.min(1, pull / 3), dt);
    } else {
      F.mx += v[0] * spdK * dt; F.my += v[1] * spdK * dt;
      FL.Audio.lineOut(0.6, dt);
    }
    const lim = (S.W - entryX()) / S.ppm;
    F.my = Math.max(0.2, Math.min(S.maxDepth - 0.3, F.my));
    F.D = Math.hypot(F.mx, F.my);
    // 장력
    let target = reeling ? (Fz * 0.85 + Pw * 0.22) / C : (Fz * 0.12) / C;
    if (F.beh.type === 'rest' && reeling) target *= 0.7;
    F.T += (target - F.T) * Math.min(1, dt * 5);
    F.T += (Math.random() - 0.5) * 0.02 * F.beh.f;
    F.T = Math.max(0, F.T);
    if (F.time > 0.4) F.maxT = Math.max(F.maxT, Math.min(1.2, F.T));
    if (F.T >= 1) { F.over += dt; S.shake = 1.5; if (F.over > st.grace) return lose('snap'); }
    else F.over = Math.max(0, F.over - dt * 2);
    if (F.T < 0.07) { F.slack += dt; if (F.slack > 0.5) F.hold -= dt * 60 / st.slack; } else F.slack = 0;
    if (F.D > st.length * 0.85) F.hold -= dt * 14;
    if (F.D >= st.length) return lose('escape');
    if (F.beh.type === 'burst' || F.beh.type === 'turn' || F.beh.type === 'last') F.hold -= dt * 3.2 / st.hold;
    if (F.hold <= 0) return lose('hook');
    // 텐션 컨트롤 콤보: 장력을 스위트존(0.45~0.75)에 유지하며 감으면 보너스
    if (reeling && F.T >= 0.45 && F.T <= 0.75 && F.beh.type !== 'rest') {
      F.comboT += dt;
      if (Math.random() < dt * 8) part('spark', fish.x, fish.y - 4, (Math.random() - 0.5) * 30, -14 - Math.random() * 20, 0.4);
      if (F.comboT >= 2.2) {
        F.comboT = 0; F.combo++; F.S -= 0.045; F.hold = Math.min(100, F.hold + 3);
        FL.Audio.sfx('combo'); FL.Audio.vibrate(20);
        FL.UI.float(F.combo > 1 ? `텐션 컨트롤 x${F.combo}!` : '텐션 컨트롤!', 'gold');
      }
    } else F.comboT = Math.max(0, F.comboT - dt * 1.2);
    F.jumpCD -= dt;
    // 체력 (2분 이상 끌면 물고기가 지쳐 점점 빨리 닳는다 — 교착 방지)
    const exhaust = F.time > 120 ? 1 + Math.min(2.5, (F.time - 120) / 45) : 1;
    F.S -= dt * 0.3 * (0.3 + F.T * 1.4) * st.resist * (reeling ? 1.2 : 0.45) * exhaust / F.pool;
    if (F.beh.type === 'rest' && !reeling) F.S += dt * 0.02;
    F.S = Math.max(0, Math.min(1, F.S));
    FL.Audio.tension(F.T);
    // 물고기 화면 위치
    const ex = entryX();
    const mg = Math.min(S.W * 0.3, fish.L * 0.35);
    const tx = ex + Math.max(-ex + mg, Math.min(S.W - ex - mg, F.mx * S.ppm));
    const ty = depthY(F.my);
    // 수면 위 점프 연출
    const canJump = AI.JUMPERS[sp.id] || sp.rarity >= 2 || fish.sizeK > 1.15;
    if (F.my < 2.2 && F.beh.type === 'burst' && canJump && F.jump <= 0 && F.jumpCD <= 0) {
      F.jump = 1; F.jumpCD = 5 + Math.random() * 4; FL.Audio.sfx('jump'); splash(tx, S.surfaceY, 14, true); S.shake = Math.max(S.shake, 1.4);
      if (!F.window) openWindow(F, 'jump', 1.0);
    }
    if (F.beh.type === 'burst' && Math.random() < dt * 14) part('foam', fish.x - fish.dir * fish.L * 0.4, fish.y, -fish.dir * 22, (Math.random() - 0.5) * 10, 0.7);
    let jy = 0;
    if (F.jump > 0) { F.jump -= dt * 1.4; jy = -Math.sin((1 - Math.max(0, F.jump)) * Math.PI) * 26; if (F.jump <= 0) splash(tx, S.surfaceY, 12, true); }
    fish.x += (tx - fish.x) * Math.min(1, dt * 8); fish.y += (ty + jy - fish.y) * Math.min(1, dt * 8);
    const mvx = v[0] * (reeling ? 0.5 : 1) - (reeling ? F.mx * 0.1 : 0);
    fish.dirCD = (fish.dirCD || 0) - dt;
    if (Math.abs(mvx) > 0.5 && fish.dirCD <= 0 && (mvx > 0 ? 1 : -1) !== fish.dir) { fish.dir = mvx > 0 ? 1 : -1; fish.dirCD = 0.7; }
    fish.face += (fish.dir - fish.face) * Math.min(1, dt * 8);
    fish.angle = jy ? -fish.face * 0.6 * Math.cos((1 - F.jump) * Math.PI) : Math.max(-0.6, Math.min(0.6, v[1] * 0.15)) * fish.face + Math.sin(S.t * (8 + F.beh.f * 10)) * 0.08 * F.beh.f;
    fish.phase += dt * (6 + F.beh.f * 8); fish.depth = F.my;
    if (Math.random() < dt * 3 * F.beh.f) part('bubble', fish.x, fish.y, (Math.random() - 0.5) * 5, -8, 1.5);
    // 포획
    if (F.D < 1.0) land();
  }
  function lose(kind) {
    const F = S.fight, fish = F.fish; S.fight = null;
    FL.Audio.tension(0);
    const s = FL.S;
    const msg = { snap: '줄이 끊어졌습니다! (장력 초과)', hook: '바늘이 빠졌습니다! (줄이 느슨함/몸부림)', escape: '물고기가 도주했습니다! (줄이 모두 풀림)' }[kind];
    if (kind === 'snap') { s.stats.snaps++; FL.Audio.sfx('snap'); S.shake = 4; FL.Audio.vibrate(120); }
    else { kind === 'hook' ? s.stats.hookLost++ : s.stats.escapes++; FL.Audio.sfx('escape'); }
    fish.state = 'flee'; fish.dir = fish.x < S.W / 2 ? -1 : 1;
    // 줄이 물고기에서 분리: 끝이 자유로워진다. 끊어지면 낚싯대 쪽으로 튕겨 돌아온다.
    S.loose = true; S.ropeA.free = true; S.rodLoad = 0;
    if (kind === 'snap') { const tp = rodTip(), e = S.ropeA.end(); S.ropeA.kick((tp.x - e.x) * 0.12, (tp.y - e.y) * 0.12); }
    fail(kind, msg);
  }
  function fail(kind, msg) {
    S.phase = 'fail'; S.failT = 1.8; S.failKind = kind;
    FL.UI.float(msg, 'bad', 2.2);
    FL.UI.failReason(msg);
    FL.Audio.playMusic(S.region.music);
  }
  function land() {
    const F = S.fight; S.fight = null; FL.Audio.tension(0);
    S.phase = 'landing';
    const fish = F.fish;
    // 무게감: 작은 물고기는 가볍게, 큰 물고기는 무겁게 버티며 올라온다
    const heavy = Math.max(0.45, Math.min(2.4, (fish.sizeK || 1) * 0.45 + fish.L / 120 + Math.log10(1 + fish.inst.w) * 0.35));
    S.landing = { fish, F, stage: 'rise', t: 0, airT: 0, heavy, lift: 0, theta: 0, omega: 0, len: 0, splashed: false };
  }
  // 물고기 입(바늘 위치)을 기준으로 몸통 위치·각도를 정한다 → 줄과 물고기가 절대 분리되지 않음
  function placeByMouth(f, mx, my, ux, uy, wig) {
    const spr = f.sprite(0), dx = spr.mouthX - spr.ax;
    let a = f.face >= 0 ? Math.atan2(uy, ux) : Math.atan2(-uy, -ux);
    a += wig || 0;
    f.angle = a;
    f.x = mx - dx * f.face * Math.cos(a); f.y = my - dx * f.face * Math.sin(a);
  }
  function updateLanding(dt) {
    const L = S.landing, f = L.fish, tip = rodTip();
    L.t += dt; f.phase += dt * (8 + 10 / L.heavy);
    f.face += ((f.face >= 0 ? 1 : -1) - f.face) * Math.min(1, dt * 8);
    if (L.stage === 'rise') {
      // 수면을 향해 실제로 헤엄쳐 올라온다 (줄은 같은 프레임에서 짧아짐)
      const m = f.mouth();
      const tx = Math.max(10, Math.min(S.W - 10, tip.x + 8)), ty = S.surfaceY;
      const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy) || 1;
      const sp = 75 / L.heavy;
      const step = Math.min(d, sp * dt);
      const nx = m.x + dx / d * step + Math.sin(L.t * (9 / L.heavy)) * 0.6 / L.heavy, ny = m.y + dy / d * step;
      placeByMouth(f, nx, ny, dx / d, dy / d, Math.sin(L.t * (12 / L.heavy)) * 0.25 / L.heavy);
      S.rodLoad += (Math.min(0.85, 0.3 + L.heavy * 0.25) - S.rodLoad) * Math.min(1, dt * 4);
      if (Math.random() < dt * 6) part('bubble', f.x, f.y, (Math.random() - 0.5) * 6, -10, 1.2);
      if (ny <= S.surfaceY + 0.5 || L.t > 6) {
        // 수면 돌파: 물보라 + 진자 운동 시작
        L.stage = 'air';
        splash(nx, S.surfaceY, Math.round(10 + L.heavy * 8), true); FL.Audio.sfx('splash');
        const rx = nx - tip.x, ry = ny - tip.y;
        L.len = Math.hypot(rx, ry); L.theta = Math.atan2(rx, ry); L.omega = (Math.random() < 0.5 ? -1 : 1) * 0.8 / L.heavy;
      }
    } else {
      // 공중: 낚싯대 끝에 매달린 진자. 릴을 감아 줄이 짧아지고 낚싯대가 들어 올려진다
      L.airT += dt;
      const g = 460, lmin = 10 + f.L * 0.18;
      const thrash = L.stage === 'air' ? (16 / L.heavy) : 2;
      L.omega += (-(g / L.len) * Math.sin(L.theta) - 1.6 * L.omega) * dt + (Math.random() - 0.5) * thrash * dt;
      L.theta += L.omega * dt;
      if (L.stage === 'air') {
        L.len = Math.max(lmin, L.len - dt * (70 / L.heavy));
        if (L.airT > 0.35) L.lift = Math.min(1, L.lift + dt * (0.85 / L.heavy));
      }
      const mx = tip.x + Math.sin(L.theta) * L.len, my = Math.min(tip.y + Math.cos(L.theta) * L.len, S.surfaceY - 1);
      const ux = tip.x - mx, uy = tip.y - my, ud = Math.hypot(ux, uy) || 1;
      const wig = Math.sin(L.t * (16 / L.heavy)) * (L.stage === 'air' ? 0.45 : 0.15) / L.heavy;
      placeByMouth(f, mx, my, ux / ud, uy / ud, wig);
      S.rodLoad += (Math.min(1, 0.35 + L.heavy * 0.3) * (1 - L.lift * 0.4) - S.rodLoad) * Math.min(1, dt * 4);
      if (L.stage === 'air' && Math.random() < dt * 10) part('drop', f.x + (Math.random() - 0.5) * f.L * 0.4, f.y, (Math.random() - 0.5) * 10, 0, 0.8);
      if (L.stage === 'air' && L.len <= lmin + 0.5 && L.lift >= 1 && L.airT > 0.9) { L.stage = 'hold'; finishLanding(); }
    }
  }
  function finishLanding() {
    const L = S.landing;
    const fish = L.fish, F = L.F, inst = fish.inst, s = FL.S;
    const f = Object.assign({}, inst);
    f.uid = s.uid++;
    f.cond = F.quality === 'perfect' && F.hold > 70 ? 0 : F.hold < 40 || F.time > 120 ? 2 : 1;
    f.price = FL.Eco.price(f);
    f.ts = Date.now(); f.weather = S.weather;
    delete f.size;
    const res = FL.Coll.register(f);
    const xp = FL.Coll.xpFor(Object.assign({ size: inst.size }, f));
    if (D.WEATHERS[S.weather].rough && f.r >= 3) s.stats.stormEpic++;
    const info = { maxT: F.maxT, quality: F.quality, acts: F.acts, time: F.time, bait: FL.S.currentBait, slot: FL.World.slot(), weather: S.weather };
    // 신종 발견 보너스: 같은 낚시터에서 한 어종만 반복하기보다 새 어종을 찾아 나서도록 유도
    if (res.newSpecies) { const bonus = Math.max(50, Math.round(f.price * 0.8)); s.gold += bonus; s.stats.earned += bonus; res.bonus = bonus; }
    FL.Quest.event('catch', { fish: f, info });
    FL.Tour.onCatch(f);
    FL.Audio.sfx('catch'); FL.Audio.vibrate([30, 30, 80]);
    S.phase = 'result';
    FL.Audio.playMusic(S.region.music);
    FL.UI.showResult(f, res, xp, () => { FL.Coll.addXP(xp); FL.Coll.checkAchievements(); FL.Store.save(true); resetLine(); });
  }
  // 포획 완료·실패 후 줄 정리: 물고기를 거두고 줄을 찌 상태로 되돌린다
  function resetLine() {
    if (S.landing) { const i = S.fishes.indexOf(S.landing.fish); if (i >= 0) S.fishes.splice(i, 1); S.landing = null; }
    S.phase = 'wait'; S.hookDepth = 0; S.locked = false; S.biteFish = null; S.approacher = null; S.cast = null; S.plunge = 0;
    S.loose = false; if (S.ropeA) { S.ropeA.free = false; S.ropeA.ok = false; S.ropeB.ok = false; }
    S.rodLoad = 0; S.lineJit = 0;
  }

  // ───── 업데이트 ─────
  function update(dt) {
    if (!S.region) return;
    S.t += dt; S.actCD -= dt; if (S.castT > 0) S.castT = Math.max(0, S.castT - dt);
    // 시간대 변화 → 배경 크로스페이드
    const slot = FL.World.slot();
    if (slot !== S.time) { S.bgFrom = getBg(S.time); S.time = slot; getBg(slot); S.bgFade = 0; }
    if (S.bgFade < 1) S.bgFade = Math.min(1, S.bgFade + dt / 3);
    const w = FL.World.weather(S.region.id); if (w !== S.weather) S.weather = w;
    if (S.castBonusT > 0) S.castBonusT -= dt; else S.castBonus = 1;
    S.biteMult = FL.Equip.stats().bite * D.WEATHERS[S.weather].bite * S.castBonus;
    if (S.flashT > 0) S.flashT -= dt;
    if (S.hitstop > 0) { S.hitstop -= dt; dt *= 0.12; }   // 챔질 히트스톱: 순간 슬로모션

    if (S.mode === 'play') {
      if (S.phase === 'wait') {
        if (S.cast) {
          const c = S.cast; c.t += dt; c.power += c.dir * dt * 135;
          if (c.power >= 100) { c.power = 100; c.dir = -1; } if (c.power <= 0) { c.power = 0; c.dir = 1; }
          S.rodLoad = c.power / 100 * 0.55; S.castT = 0.45;
          if (c.t > 2.4) doCast();   // 너무 오래 누르면 자동 캐스팅
        } else if (S.plunge > 0 && S.hookDepth < S.maxDepth - 0.3) {
          S.hookDepth = Math.min(S.maxDepth - 0.3, S.hookDepth + S.plunge * dt); S.plunge *= Math.pow(0.25, dt); if (S.plunge < 0.15) S.plunge = 0;
        } else if (S.reelDown) {
          const sp = 2.6 + S.maxDepth / 25;
          if (S.hookDepth < S.maxDepth - 0.3) { S.hookDepth = Math.min(S.maxDepth - 0.3, S.hookDepth + sp * dt); FL.Audio.lineOut(0.5, dt); if (S.hookDepth < 0.3) part('ring', entryX(), S.surfaceY, 0, 0, 0.6); }
        } else if (!S.locked && S.hookDepth > 0) {
          const rs = FL.Equip.stats().speed * 0.75;
          S.hookDepth = Math.max(0, S.hookDepth - rs * dt); FL.Audio.reel(0.4, dt);
          if (S.approacher && S.approacher.state === 'approach' && Math.random() < dt * 0.3) S.approacher.loseInterest();
        }
      } else if (S.phase === 'bite') {
        S.biteT += dt;
        if (S.biteT > S.biteWin) missBite('입질을 놓쳤습니다 (챔질 타이밍 초과)');
      } else if (S.phase === 'fight') updateFight(dt);
      else if (S.phase === 'landing') updateLanding(dt);
      else if (S.phase === 'fail') { S.failT -= dt; if (S.failT <= 0) resetLine(); }
    }
    // 물고기
    for (const f of S.fishes) if (f !== (S.landing && S.landing.fish)) f.update(dt);
    if (S.fight) S.rodLoad += (S.fight.T - S.rodLoad) * Math.min(1, dt * 10);
    else if (!S.landing) S.rodLoad *= Math.pow(0.05, dt);
    for (let i = S.fishes.length - 1; i >= 0; i--) if (S.fishes[i].dead || Math.abs(S.fishes[i].y - (S.camY + S.H / 2)) > S.H * 2.2) { if (S.approacher === S.fishes[i]) S.approacher = null; S.fishes.splice(i, 1); }
    S.spawnT -= dt;
    const want = S.mode === 'play' ? 5 : 5;
    if (S.spawnT <= 0 && S.fishes.length < want) { spawn(false); S.spawnT = 1.2 + Math.random() * 1.5; }
    // 찌
    const bb = S.bobber; bb.twitch *= Math.pow(0.02, dt);
    // 입질: 톡톡 흔들리다가(nibble) 본신(bite)에서 물속으로 쏙 잠긴다
    const tgt = S.phase === 'bite' ? 9 + Math.sin(S.t * 22) * 1.5 : 0;
    bb.dip += (tgt - bb.dip) * Math.min(1, dt * (S.phase === 'bite' ? 14 : 6));
    bb.sway = (S.phase === 'bite' ? Math.sin(S.t * 31) * 1.2 : bb.twitch * Math.sin(S.t * 40) * 1.0) + Math.sin(S.t * 1.9) * FL.Weather.wind * 1.6;
    S.lineJit = S.phase === 'bite' ? 1.2 : S.lineJit * Math.pow(0.05, dt);
    FL.Weather.update(dt, S);
    updateLine(dt);
    // 카메라
    let focus = S.surfaceY;
    if (S.mode === 'play') { if (S.fight) focus = S.fight.fish.y; else if (S.landing) focus = Math.max(S.surfaceY, S.landing.fish.y); else if (S.phase === 'wait' || S.phase === 'bite') focus = depthY(S.hookDepth); }
    else focus = S.surfaceY + Math.sin(S.t * 0.05) * 30 + 40;
    S.camYT = Math.max(0, Math.min(S.worldH - S.H, focus - S.H * 0.55));
    S.camY += (S.camYT - S.camY) * Math.min(1, dt * 3);
    // 파티클
    for (let i = S.parts.length - 1; i >= 0; i--) {
      const p = S.parts[i]; p.life -= dt;
      if (p.life <= 0) { S.parts.splice(i, 1); continue; }
      if (p.type === 'drop') { p.vy += 220 * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.y > S.surfaceY && p.vy > 0) { p.life = 0; } }
      else if (p.type === 'bubble') { p.y += p.vy * dt; p.x += Math.sin(S.t * 4 + p.max * 10) * 6 * dt; if (p.y < S.surfaceY) p.life = 0; }
      else if (p.type === 'rain') { p.x += p.vx * dt; p.y += p.vy * dt; if (p.y >= S.surfaceY) { p.life = 0; if (Math.random() < 0.3) part('ring', p.x, S.surfaceY, 0, 0, 0.5); } }
      else { if (p.type === 'spark') p.vy += 160 * dt; if (p.type === 'foam') { p.vx *= Math.pow(0.1, dt); p.vy *= Math.pow(0.1, dt); } p.x += p.vx * dt; p.y += p.vy * dt; }
    }
    if (Math.random() < dt * 4) part('mote', Math.random() * S.W, S.camY + S.surfaceY + Math.random() * S.H, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, 6);
    if (Math.random() < dt * 1.5) part('bubble', Math.random() * S.W, S.worldH - 20 - Math.random() * 10, 0, -6 - Math.random() * 6, 20);
    S.shake = Math.max(0, S.shake - dt * 6);
    // HUD
    S.hudT -= dt; if (S.hudT <= 0 && S.mode === 'play') { S.hudT = 0.08; FL.UI.fishHud(hudData()); }
  }

  function hudData() {
    const st = FL.Equip.stats(), F = S.fight;
    const d = { phase: S.phase, depth: S.hookDepth, maxDepth: S.maxDepth, locked: S.locked, weather: S.weather, clim: FL.World.climate(S.region.id), castPower: S.cast ? S.cast.power : null, castBonusT: S.castBonusT, biteQ: S.phase === 'bite' ? Math.min(1, S.biteT / S.biteWin) : null, combo: F ? F.combo : 0, comboK: F ? Math.min(1, F.comboT / 2.2) : 0 };
    if (S.phase === 'wait') {
      d.status = S.cast ? '파워 게이지가 황금 구간일 때 손을 떼세요!' : S.hookDepth <= 0.05 ? '릴 버튼을 눌렀다 떼면 캐스팅! 이후 누르고 있으면 줄이 내려갑니다' : S.approacher ? (S.approacher.state === 'nibble' ? '톡톡… 입질이 온다! 아직 기다리세요' : '물고기가 미끼에 다가옵니다…') : (S.locked ? '줄 고정됨 · 입질을 기다리는 중' : '손을 떼면 릴이 감깁니다');
      d.action = S.hookDepth > 0.2 ? (S.locked ? 'unlock' : 'lock') : null; d.actHot = false;
    } else if (S.phase === 'bite') { d.status = '입질! 지금 챔질하세요!'; d.action = 'strike'; d.actHot = true; d.win = 1 - S.biteT / S.biteWin; }
    else if (S.phase === 'fight') {
      const sp = F.fish.sp, known = !!FL.S.dex[sp.id];
      d.status = AI.BEH[F.beh.type].name + (S.reelDown ? ' · 줄 푸는 중' : ' · 릴 감는 중');
      d.T = F.T; d.S = F.S; d.hold = F.hold; d.dist = F.D; d.lineMax = st.length; d.fatigue = F.fatigue;
      d.fish = { name: known ? sp.name : '??? (미확인 어종)', r: F.fish.inst.r, w: F.fish.inst.w, beh: AI.BEH[F.beh.type].name };
      if (F.window) { d.action = F.window.kind; d.actHot = true; d.win = F.window.t / F.window.max; } else { d.action = null; }
    } else if (S.phase === 'landing') d.status = '끌어올리는 중!';
    else if (S.phase === 'fail') d.status = '다시 도전하세요';
    else d.status = '';
    return d;
  }

  // ───── 낚싯줄 (단일 로프 시스템) ─────
  function tipPoint() { const t = rodTip(); return { x: Math.round(t.x) + 0.5, y: Math.round(t.y) + 0.5 }; }
  function bobberY() { return S.surfaceY + Math.round(S.bobber.dip * (S.phase === 'bite' ? 1 : 0.5)); }
  // 줄의 끝점 구성: 'float' = 낚싯대→찌→미끼, 'fish' = 낚싯대→물고기 입, 'loose' = 끝이 풀린 줄
  function lineMode() {
    if (S.mode !== 'play') return 'float';
    if (S.loose) return 'loose';
    if (S.fight || S.landing) return 'fish';
    return 'float';
  }
  function lineEnds() {
    const A = tipPoint(), m = lineMode();
    if (m === 'fish') { const f = S.fight ? S.fight.fish : S.landing.fish; return { m, A, B: f.mouth() }; }
    if (m === 'loose') return { m, A };
    const bx = entryX() + 0.5, by = bobberY();
    const top = { x: bx, y: by - 7 }, bot = { x: bx, y: by + 2 };
    const deep = S.mode === 'play' && S.hookDepth > 0.08;
    return { m, A, top, bot, bait: deep ? hookPos() : null };
  }
  function updateLine(dt) {
    if (!S.ropeA) return;
    const e = lineEnds(), surf = S.surfaceY, rA = S.ropeA;
    const jit = S.lineJit;
    if (e.m === 'fish') {
      if (rA.n !== 30) { const old = rA; S.ropeA = new FL.Line.Rope(30); S.ropeA.place(e.A.x, e.A.y, e.B.x, e.B.y, 0); }
      const d = Math.hypot(e.B.x - e.A.x, e.B.y - e.A.y);
      const T = S.fight ? S.fight.T : 0.6;
      // 장력이 낮을수록 줄이 길어져(느슨) 처지고, 높을수록 팽팽한 직선이 된다
      const slack = T < 0.3 ? (0.3 - T) * 0.5 : 0;
      S.ropeA.step(dt, e.A.x, e.A.y, e.B.x, e.B.y, d * (1 + slack) * 0.995, { surface: surf, wind: FL.Weather.wind });
      // 줄이 수면을 통과하는 지점에 잔물결
      S.ringT = (S.ringT || 0) - dt; const cx = S.ropeA.crossing(surf); if (cx != null && S.ringT <= 0) { part('ring', cx, surf, 0, 0, 0.7); S.ringT = S.fight && S.fight.beh.f > 1 ? 0.15 : 0.4; }
    } else if (e.m === 'loose') {
      S.ropeA.step(dt, e.A.x, e.A.y, 0, 0, S.ropeA.len, { surface: surf, wind: FL.Weather.wind });
    } else {
      if (rA.n !== 18) { S.ropeA = new FL.Line.Rope(18); }
      const d = Math.hypot(e.top.x - e.A.x, e.top.y - e.A.y);
      S.ropeA.step(dt, e.A.x, e.A.y, e.top.x, e.top.y, d * 1.04 + 2 + FL.Weather.wind * 3, { surface: surf, wind: FL.Weather.wind });
      if (e.bait) S.ropeB.step(dt, e.bot.x, e.bot.y, e.bait.x, e.bait.y, Math.hypot(e.bait.x - e.bot.x, e.bait.y - e.bot.y) + 0.5, { surface: surf });
      else S.ropeB.ok = false;
    }
  }
  function renderLine(cy) {
    if (!lg || !S.ropeA) return;
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, lc.width, lc.height);
    const sx = lc.width / S.W, sy = lc.height / S.H;
    lg.setTransform(sx, 0, 0, sy, 0, 0);
    drawAngler(cy);
    if (S.mode === 'play' && S.phase === 'fail' && S.failKind === 'snap' && S.failT < 0.9) return;
    // 렌더 프레임 기준으로 끝점을 다시 고정 (낚싯대 끝·찌·물고기 입과 항상 일치)
    const e = lineEnds();
    if (e.m === 'fish') S.ropeA.pin(e.A.x, e.A.y, e.B.x, e.B.y);
    else if (e.m === 'loose') S.ropeA.pin(e.A.x, e.A.y);
    else { S.ropeA.pin(e.A.x, e.A.y, e.top.x, e.top.y); if (e.bait && S.ropeB.ok) S.ropeB.pin(e.bot.x, e.bot.y, e.bait.x, e.bait.y); }
    const T = S.fight ? S.fight.T : 0;
    const col = T > 0.6 ? P.css(P.mix([232, 238, 245], [255, 70, 55], Math.min(1, (T - 0.6) / 0.4)), 0.95) : 'rgba(232,238,245,0.92)';
    lg.shadowColor = 'rgba(0,0,0,0.45)'; lg.shadowBlur = 1.5 * (S.dpr || 1);
    const ropes = e.m === 'float' ? [S.ropeA, e.bait ? S.ropeB : null] : [S.ropeA];
    const jit = S.lineJit + (S.fight && T > 0.75 ? (T - 0.75) * 3 : 0);
    FL.Line.draw(lg, ropes, cy, col, (1.5 * (S.dpr || 1)) / sx, jit);
    lg.shadowBlur = 0;
  }

  // 낚시꾼은 고밀도 스프라이트라 오버레이 캔버스(2배 해상도)에 그린다. 시간·날씨 조명을 같이 입힌다
  let tintCv = null;
  function drawAngler(cy) {
    const fm = fishermanPos(), man = manPose();
    const X = FL.Weather.X;
    const light = ({ morning: 0.95, day: 1, evening: 0.8, night: 0.5 }[S.time] || 1) * (1 - (X.dark || 0) * 0.45);
    if (!tintCv) tintCv = document.createElement('canvas');
    if (tintCv.width !== man.width || tintCv.height !== man.height) { tintCv.width = man.width; tintCv.height = man.height; }
    const t = tintCv.getContext('2d'); t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, man.width, man.height); t.drawImage(man, 0, 0);
    t.globalCompositeOperation = 'source-atop';
    if (light < 0.99) { t.fillStyle = S.time === 'evening' ? `rgba(70,30,20,${1 - light})` : `rgba(12,18,42,${1 - light})`; t.fillRect(0, 0, man.width, man.height); }
    const haze = (X.fog || 0) * 0.25 + (X.haze || 0) * 0.6 + (X.mist || 0) * 0.12;
    if (haze > 0.01) { t.fillStyle = `rgba(205,214,226,${haze})`; t.fillRect(0, 0, man.width, man.height); }
    const bl = FL.Weather.boltLight(); if (bl > 0.05) { t.fillStyle = `rgba(200,215,255,${bl * 0.3})`; t.fillRect(0, 0, man.width, man.height); }
    lg.imageSmoothingEnabled = false;
    lg.drawImage(tintCv, Math.round((fm.x - 2) * 2) / 2, Math.round((fm.y + 34 - 36 - cy) * 2) / 2, man.width / 2, man.height / 2);
  }

  // ───── 렌더링 ─────
  function render() {
    if (!S.region) return;
    const W = S.W, H = S.H, cy = Math.round(S.camY + (S.shake ? (Math.random() - 0.5) * S.shake : 0));
    const sy = S.surfaceY - cy;
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    const cur = getBg(S.time);
    g.drawImage(cur.canvas, 0, -cy);
    if (S.bgFrom && S.bgFade < 1) { g.globalAlpha = 1 - S.bgFade; g.drawImage(S.bgFrom.canvas, 0, -cy); g.globalAlpha = 1; }
    const night = S.time === 'night';
    // 날씨: 하늘 조명·구름 이동·번개·무지개·나무 흔들림·눈 쌓임·먼 안개
    FL.Weather.back(g, S, cur, cy);
    // 먼 수면 반짝임
    if (sy > 0) {
      g.fillStyle = night ? 'rgba(200,210,255,0.35)' : 'rgba(255,255,255,0.45)';
      for (let i = 0; i < 14; i++) { const y = S.shoreY + 2 + ((i * 7) % Math.max(4, S.surfaceY - S.shoreY - 3)); const x = ((i * 53 + S.t * (8 + i) * (1 + FL.Weather.wind * 2)) % (W + 20)) - 10; g.fillRect(Math.round(x), y - cy, 3 + (i % 3), 1); }
      if (S.region.id === 'valley') { g.fillStyle = 'rgba(255,255,255,0.6)'; for (let i = 0; i < 16; i++) { const x = Math.round(W * 0.48) - 6 + (i * 5) % 12; const y = S.shoreY * 0.25 + ((S.t * 40 + i * 13) % (S.shoreY * 0.75)); g.fillRect(x, Math.round(y) - cy, 1, 3); } }
    }
    // 수중 빛줄기
    if (!night && S.region.id !== 'canyon' && FL.Weather.rayMul() > 0.12) {
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const x = ((i * 67 + Math.sin(S.t * 0.2 + i) * 18) % (W + 40)) - 20, len = 140 + i * 30;
        const gr = g.createLinearGradient(0, sy, 0, sy + len); const rm = FL.Weather.rayMul(); gr.addColorStop(0, S.region.id === 'golden' ? `rgba(255,220,140,${0.16 * rm})` : `rgba(220,255,240,${0.11 * rm})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(x, sy); g.lineTo(x + 10, sy); g.lineTo(x + 34, sy + len); g.lineTo(x + 18, sy + len); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
    // 파티클 (뒤쪽)
    for (const p of S.parts) {
      const py = Math.round(p.y - cy), px = Math.round(p.x);
      if (p.type === 'mote') { g.fillStyle = S.region.id === 'canyon' ? 'rgba(140,255,230,0.55)' : 'rgba(220,240,230,0.35)'; g.fillRect(px, py, 1, 1); }
      else if (p.type === 'bubble') { g.fillStyle = 'rgba(220,245,255,0.7)'; g.fillRect(px, py, 1, 1); if (p.max > 5) { g.fillRect(px + 1, py - 1, 1, 1); } }
    }
    // 물고기
    const sorted = S.fishes.slice().sort((a, b) => a.L - b.L);
    for (const f of sorted) if (!S.landing || f !== S.landing.fish) f.draw(g, cy);
    // 심해 어둠 (손전등·발광 미끼 주변만 밝음)
    const deepDark = S.region.id === 'canyon' || (S.region.id === 'golden' && S.point === 1) || night;
    if (deepDark) {
      const hp = S.fight ? { x: S.fight.fish.x, y: S.fight.fish.y } : hookPos();
      const depthK = S.region.id === 'canyon' ? Math.min(0.72, 0.25 + yDepth(cy + H / 2) / 160) : night ? 0.35 : 0.3;
      const gr = g.createRadialGradient(hp.x, hp.y - cy, 10, hp.x, hp.y - cy, 110);
      gr.addColorStop(0, 'rgba(0,0,8,0)'); gr.addColorStop(1, `rgba(0,0,8,${depthK})`);
      g.fillStyle = gr; g.fillRect(0, Math.max(0, sy), W, H);
      if (FL.S.currentBait === 'glow' || S.region.id === 'canyon') { g.globalCompositeOperation = 'lighter'; const g2 = g.createRadialGradient(hp.x, hp.y - cy, 1, hp.x, hp.y - cy, 26); g2.addColorStop(0, 'rgba(90,255,220,0.35)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = g2; g.fillRect(hp.x - 30, hp.y - cy - 30, 60, 60); g.globalCompositeOperation = 'source-over'; }
    }
    FL.Weather.underwater(g, S, cy);
    // 선착장/얼음 (연안)
    if (S.standY != null) {
      const yy = S.standY - cy;
      if (S.region.id === 'lake' || S.region.id === 'golden') { for (let x = 0; x < 62; x++) { g.fillStyle = x % 8 === 0 ? '#3a2614' : (x % 8 < 4 ? '#7a5434' : '#6a4628'); g.fillRect(x, yy, 1, 3); } g.fillStyle = '#2a1a0c'; g.fillRect(0, yy + 3, 62, 1); }
      if (FL.Weather.snow > 0.05 && S.region.id !== 'glacier') { g.globalAlpha = Math.min(1, FL.Weather.snow); g.fillStyle = '#f4f8ff'; g.fillRect(0, yy - 1, 62, 1); g.fillStyle = '#dde8f4'; for (let x = 0; x < 62; x += 2) g.fillRect(x, yy, 1, 1); g.globalAlpha = 1; }
      if (S.region.id === 'glacier') { g.fillStyle = '#e8f4ff'; g.fillRect(0, yy, 80, 5); g.fillStyle = '#b8d4ec'; g.fillRect(0, yy + 3, 80, 2); g.fillStyle = '#ffffff'; g.fillRect(0, yy, 80, 1); }
    }
    // 낚시꾼·배
    const fm = fishermanPos();
    if (fm.boat) g.drawImage(fm.boat, Math.round(fm.bx), Math.round(fm.by - cy));
    if (night || S.time === 'evening') { // 랜턴
      const lx = fm.x - 4, ly = fm.y + 22 - cy;
      g.fillStyle = '#3a2a1a'; g.fillRect(lx, ly, 3, 4); g.fillStyle = '#ffd070'; g.fillRect(lx + 1, ly + 1, 1, 2);
      g.globalCompositeOperation = 'lighter'; const lg = g.createRadialGradient(lx + 1, ly + 2, 1, lx + 1, ly + 2, 30); lg.addColorStop(0, 'rgba(255,190,90,0.35)'); lg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = lg; g.fillRect(lx - 30, ly - 30, 62, 62); g.globalCompositeOperation = 'source-over';
    }
    // 낚싯대
    const tip = rodTip();
    drawRod(tip, cy);
    // 찌·미끼 (낚싯줄 자체는 renderLine()에서 한 번만 그린다)
    const e = lineEnds();
    if (e.m === 'float') {
      if (e.bait && S.phase !== 'bite' && S.ropeB.ok) { const be = S.ropeB.end(); drawBait(Math.round(be.x - 0.5), Math.round(be.y - cy)); }
      drawBobber(Math.round(e.top.x - 0.5), Math.round(e.bot.y - 2 - cy), S.phase === 'bite');
    } else if (e.m === 'loose' && S.ropeA.ok) { const le = S.ropeA.end(); g.fillStyle = '#c0c8d0'; g.fillRect(Math.round(le.x), Math.round(le.y - cy), 1, 3); }
    if (S.landing) S.landing.fish.draw(g, cy);
    // 수면 경계선
    if (sy > -4 && sy < H) {
      const amp = FL.Weather.waveAmp();
      for (let x = 0; x < W; x++) { const y = sy + Math.round(Math.sin(x * 0.18 + S.t * 2.2) * amp * 0.8 + Math.sin(x * 0.05 - S.t) * amp * 0.6); g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(x, y, 1, 1); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x, y + 1, 1, 2); }
    }
    // 파티클 (앞쪽)
    for (const p of S.parts) {
      const py = Math.round(p.y - cy), px = Math.round(p.x);
      if (p.type === 'drop') { g.fillStyle = 'rgba(230,248,255,0.9)'; g.fillRect(px, py, 1, 2); }
      else if (p.type === 'ring') { const k = 1 - p.life / p.max; const r = Math.round(2 + k * 12); g.fillStyle = `rgba(255,255,255,${0.6 * (1 - k)})`; g.fillRect(px - r, py, r * 2, 1); g.fillRect(px - r + 2, py - 1, r * 2 - 4, 1); }
      else if (p.type === 'rain') { g.fillStyle = p.c ? 'rgba(255,255,255,0.85)' : 'rgba(190,210,235,0.55)'; if (p.c) g.fillRect(px, py, 1, 1); else g.fillRect(px, py, 1, 3); }
      else if (p.type === 'spark') { g.fillStyle = `rgba(255,226,120,${Math.max(0, p.life / p.max)})`; g.fillRect(px, py, 2, 2); }
      else if (p.type === 'foam') { g.fillStyle = `rgba(235,250,255,${0.75 * Math.max(0, p.life / p.max)})`; g.fillRect(px, py, 2, 1); }
    }
    // 전투 표시: 물고기 방향 화살표와 예고 표시
    if (S.fight) drawFightMarks(cy);
    // 날씨 전경: 비·눈·물안개·수면 안개·시야 흐림
    FL.Weather.front(g, S, cy);
    // 깊이 눈금
    if (S.mode === 'play') drawDepthRuler(cy);
    renderLine(cy);
    // 비네트 + 임팩트 플래시
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, H * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(2,6,16,0.34)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    if (S.flashT > 0) { g.fillStyle = `rgba(255,246,210,${Math.min(0.55, S.flashT * 2.6)})`; g.fillRect(0, 0, W, H); }
  }
  function drawRod(tip, cy) {
    const x0 = tip.hx, y0 = tip.hy - cy, x1 = tip.x, y1 = tip.y - cy;
    const bend = 2 + S.rodLoad * 10;
    const mx = (x0 + x1) / 2 + bend * 0.6, my = (y0 + y1) / 2 - 2 + bend * 0.3;
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * x1, y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * my + t * t * y1;
      g.fillStyle = t < 0.2 ? '#2a1a10' : t < 0.25 ? '#c8a050' : '#5a3a22'; g.fillRect(Math.round(x), Math.round(y), 1, 1);
      if (t < 0.6) { g.fillStyle = t < 0.2 ? '#4a3020' : '#8a5a32'; g.fillRect(Math.round(x), Math.round(y) + 1, 1, 1); }
    }
    // 릴
    const rx = Math.round(x0 + (x1 - x0) * 0.06), ry = Math.round(y0 + (y1 - y0) * 0.06) + 2;
    g.fillStyle = '#20242a'; g.fillRect(rx - 1, ry - 1, 4, 4); g.fillStyle = '#8a98a6'; g.fillRect(rx, ry, 2, 2); g.fillStyle = '#d0dae2'; g.fillRect(rx, ry, 1, 1);
    if (S.mode === 'play' && (S.fight ? !S.reelDown : !S.reelDown && S.hookDepth > 0 && !S.locked)) { g.fillStyle = '#e8c060'; const a = S.t * 20; g.fillRect(rx + Math.round(Math.cos(a) * 2), ry + 1 + Math.round(Math.sin(a) * 2), 1, 1); }
  }
  function drawBobber(x, y, sub) {
    if (sub && S.bobber.dip > 6) g.globalAlpha = 0.55;   // 물속으로 잠긴 찌
    g.fillStyle = '#1a1a1a'; g.fillRect(x - 1, y - 6, 3, 8);
    g.fillStyle = '#e83a2a'; g.fillRect(x, y - 5, 1, 3); g.fillStyle = '#ff8a6a'; g.fillRect(x, y - 5, 1, 1);
    g.fillStyle = '#f0f0e8'; g.fillRect(x, y - 2, 1, 3);
    g.fillStyle = '#ffe060'; g.fillRect(x, y - 7, 1, 1);
    g.globalAlpha = 1;
  }
  function drawBait(x, y) {
    const b = FL.S.currentBait;
    const col = { worm: '#d8707a', paste: '#c8b080', shrimp: '#f0a080', lure: '#e0e8f0', squid: '#f0e0d0', sardine: '#a8c0d8', glow: '#60ffd8', golden: '#ffd040' }[b];
    g.fillStyle = '#c0c8d0'; g.fillRect(x, y, 1, 3); g.fillRect(x - 1, y + 3, 1, 1); g.fillRect(x - 2, y + 2, 1, 1);
    g.fillStyle = col; g.fillRect(x - 1, y + 1, 3, 2); g.fillRect(x + Math.round(Math.sin(S.t * 6)), y + 3, 1, 1);
    if (b === 'lure' || b === 'golden') { g.fillStyle = '#ffffff'; if (Math.floor(S.t * 4) % 2) g.fillRect(x, y + 1, 1, 1); }
  }
  function drawFightMarks(cy) {
    const F = S.fight, f = F.fish, spr = f.sprite(0);
    const x = Math.round(f.x), y = Math.round(f.y - cy - spr.height / 2 - 6);
    // 예고 동작: 느낌표
    if (F.window && Math.floor(S.t * 8) % 2 === 0) {
      g.fillStyle = F.window.kind === 'reel' ? '#60ff80' : '#ffd040';
      g.fillRect(x - 1, y - 8, 3, 6); g.fillRect(x - 1, y, 3, 2);
      g.fillStyle = '#000'; g.fillRect(x - 2, y - 9, 5, 1);
    }
    // 이동 방향 화살표
    const beh = F.beh.type;
    if (beh !== 'rest') {
      const dir = f.dir, ax = Math.round(f.x + dir * (spr.width / 2 + 6)), ay = Math.round(f.y - cy);
      g.fillStyle = F.beh.f > 1.4 ? 'rgba(255,90,70,0.9)' : 'rgba(255,230,120,0.85)';
      const len = 4 + Math.round(F.beh.f * 3);
      for (let i = 0; i < len; i++) g.fillRect(ax + dir * i, ay, 1, 1);
      for (let i = 0; i < 3; i++) { g.fillRect(ax + dir * (len - 1 - i), ay - i - 1, 1, 1); g.fillRect(ax + dir * (len - 1 - i), ay + i + 1, 1, 1); }
      if (beh === 'dive') { for (let i = 0; i < 5; i++) g.fillRect(Math.round(f.x), ay + spr.height / 2 + 2 + i, 1, 1); g.fillRect(Math.round(f.x) - 1, ay + spr.height / 2 + 5, 3, 1); }
    }
    // 화면 밖 거리 표시
    const ex = entryX(); const ox = ex + F.mx * S.ppm;
    if (ox < 0 || ox > S.W) { g.fillStyle = '#ffd040'; const sx = ox < 0 ? 2 : S.W - 4; g.fillRect(sx, Math.round(f.y - cy) - 3, 2, 7); }
  }
  function drawDepthRuler(cy) {
    const x = S.W - 3;
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x - 1, 0, 4, S.H);
    const step = S.maxDepth > 60 ? 20 : S.maxDepth > 20 ? 5 : 1;
    g.fillStyle = 'rgba(255,230,150,0.7)';
    for (let d = 0; d <= S.maxDepth; d += step) { const y = Math.round(depthY(d) - cy); if (y >= 0 && y < S.H) g.fillRect(x - (d % (step * 5) === 0 ? 2 : 0), y, d % (step * 5) === 0 ? 4 : 2, 1); }
    const hy = Math.round(depthY(S.fight ? S.fight.my : S.hookDepth) - cy);
    g.fillStyle = '#ff5a40'; g.fillRect(x - 3, hy - 1, 4, 3);
  }

  return {
    S, ripple, init, resize, setRegion, update, render, setReel, action, spawn,
    depthY, yDepth, hookPos, baitAvailable, canAttract, onNibble, onBite, entryX, resetLine,
    get W() { return S.W; }, get H() { return S.H; },
  };
})();
// Fish 클래스가 장면 속성(W, surfaceY 등)에 직접 접근하도록 연결
(function () {
  const F = FL.Fishing, S = F.S;
  ['depthY', 'yDepth', 'hookPos', 'baitAvailable', 'canAttract', 'onNibble', 'onBite', 'ripple'].forEach(k => { S[k] = F[k]; });
})();
