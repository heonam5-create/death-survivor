/* FISHING LEGEND — 시간·날씨·지역 해금·어종 출현 */
FL.World = (function () {
  const D = FL.DATA;
  const MIN_PER_SEC = 1; // 실제 1초 = 게임 1분 (하루 24분)

  function tick(dt) {
    const s = FL.S; const before = s.gameTime;
    s.gameTime += dt * MIN_PER_SEC;
    if (s.gameTime >= 1440) { s.gameTime -= 1440; s.day++; if (FL.Tour) FL.Tour.onNewDay(); }
    if (Math.floor(before / 60) !== Math.floor(s.gameTime / 60)) { FL.Store.save(); if (FL.Tour) FL.Tour.ensure(); }
  }
  function hour() { return FL.S.gameTime / 60; }
  function slot() { const h = hour(); if (h >= 5 && h < 9) return 'morning'; if (h >= 9 && h < 17) return 'day'; if (h >= 17 && h < 20) return 'evening'; return 'night'; }
  function slotName() { return D.TIMES.find(t => t.id === slot()).name; }
  function clock() { const m = Math.floor(FL.S.gameTime); let h = Math.floor(m / 60), mm = m % 60; const ap = h < 12 ? '오전' : '오후'; let hh = h % 12; if (hh === 0) hh = 12; return `${ap} ${hh}:${String(mm).padStart(2, '0')}`; }

  // ───── 계절·날씨 ─────
  // 계절: 게임 내 7일마다 봄 → 여름 → 가을 → 겨울 순환
  function seasonIdx() { return Math.floor((FL.S.day - 1) / 7) % 4; }
  function season() { return D.SEASONS[seasonIdx()]; }
  const SEASON_MUL = [
    { rain: 1.2, mist: 1.5, snow: 0, blizzard: 0, thunder: 0.5 },                 // 봄
    { thunder: 3, shower: 1.8, snow: 0, blizzard: 0, mist: 0.7, fog: 0.7 },        // 여름
    { fog: 1.5, wind: 1.4, snow: 0.2, blizzard: 0.6, thunder: 0.4 },              // 가을
    { snow: 1, blizzard: 1.4, thunder: 0.1, shower: 0.3, rain: 0.6, mist: 1.2 },   // 겨울
  ];
  const RAINY = { rain: 1, shower: 1, storm: 1, thunder: 1 };
  function rollWeather(r, prev, hist) {
    const si = seasonIdx(), sm = SEASON_MUL[si], h = hour();
    const ws = {};
    for (const t in r.weather) {
      let w = r.weather[t] * (sm[t] != null ? sm[t] : 1);
      if ((t === 'snow' || t === 'blizzard') && r.id === 'glacier') w = r.weather[t] * (si === 1 ? (t === 'snow' ? 0.5 : 0) : si === 3 ? 1.5 : 1);
      if (t === 'rain' && r.id === 'glacier' && si !== 1) w = 0;
      if (t === 'mist' && !(h >= 4 && h < 8)) w = 0;                 // 새벽에만 물안개
      if (t === prev && t !== 'clear') w *= 0.15;                    // 같은 날씨 연속 제한
      else if (hist.indexOf(t) >= 0 && t !== 'clear') w *= 0.5;
      if (w > 0) ws[t] = w;
    }
    const tot = Object.values(ws).reduce((a, b) => a + b, 0);
    let k = Math.random() * tot;
    for (const t in ws) { k -= ws[t]; if (k <= 0) return t; }
    return 'clear';
  }
  function weather(regionId) {
    const s = FL.S; const r = D.REGIONS.find(x => x.id === regionId);
    let w = s.weather[regionId];
    const now = s.day * 1440 + s.gameTime;
    const h = hour();
    const expired = !w || now >= w.until || now < w.from - 10 || !D.WEATHERS[w.type];
    const mistOver = w && w.type === 'mist' && h >= 9 && h < 20;   // 해가 뜨면 물안개가 걷힘
    if (expired || mistOver) {
      const prev = w && D.WEATHERS[w.type] ? w.type : 'clear';
      s.weatherHist = s.weatherHist || {}; const hist = s.weatherHist[regionId] || (s.weatherHist[regionId] = []);
      let type;
      // 비가 그친 뒤 해가 나면 일정 확률로 무지개
      if (RAINY[prev] && slot() !== 'night' && Math.random() < 0.3) type = 'rainbow';
      else type = rollWeather(r, prev, hist);
      const special = type === 'thunder' || type === 'blizzard' || type === 'rainbow';
      const dur = type === 'rainbow' ? 25 + Math.random() * 20 : special ? 45 + Math.random() * 50 : 80 + Math.random() * 130;
      w = { type, from: now, until: now + dur, seed: Math.random(), prev };
      s.weather[regionId] = w;
      hist.push(type); if (hist.length > 3) hist.shift();
    }
    return w.type;
  }
  function forceWeather(regionId, type) { const s = FL.S; const now = s.day * 1440 + s.gameTime; s.weather[regionId] = { type, from: now, until: now + 180, seed: Math.random(), prev: (s.weather[regionId] || {}).type }; }
  // 기온·풍속 (표시용 + 연출 강도)
  const BASE_TEMP = { lake: 15, valley: 10, harbor: 16, tropical: 29, glacier: -6, canyon: 12, golden: 24 };
  function climate(regionId) {
    const s = FL.S, wid = weather(regionId), W = D.WEATHERS[wid], w = s.weather[regionId];
    const si = seasonIdx(), trop = regionId === 'tropical' || regionId === 'golden';
    let t = BASE_TEMP[regionId] + [0, 8, 0, -10][si] * (trop ? 0.3 : 1) + { morning: -2, day: 3, evening: 0, night: -4 }[slot()];
    if (RAINY[wid]) t -= 2; if (wid === 'wind') t -= 1;
    if (wid === 'snow' || wid === 'blizzard') t = Math.min(t, wid === 'blizzard' ? -8 : -1);
    const ws = W.wind[0] + (W.wind[1] - W.wind[0]) * ((w && w.seed) || 0.5);
    return { wid, temp: Math.round(t), wind: Math.round(ws), season: season() };
  }
  function wpref(sp, wid) { const W = D.WEATHERS[wid]; return sp.weather[wid] || (W.base && sp.weather[W.base]) || 1; }
  function region(id) { return D.REGIONS.find(r => r.id === id); }
  function unlockStatus(r) {
    const s = FL.S; const reasons = [];
    if (s.level < r.lvl) reasons.push(`레벨 ${r.lvl} 필요 (현재 ${s.level})`);
    const q = r.req;
    for (const slot of ['rod', 'reel', 'line', 'hook', 'suit']) if (q[slot] && s.equip[slot] < q[slot]) reasons.push(`${D.EQUIP[slot].name} Lv.${q[slot]} 필요`);
    if (q.boat && s.boat < q.boat) reasons.push(`${D.BOATS[q.boat].name} 필요`);
    if (q.quest && !(s.quests[q.quest] && s.quests[q.quest].done)) { const qq = D.QUESTS.find(x => x.id === q.quest); reasons.push(`퀘스트 「${qq.name}」 완료 필요`); }
    return { ok: reasons.length === 0, reasons };
  }
  function checkUnlocks() {
    const s = FL.S; const newly = [];
    D.REGIONS.forEach(r => { if (!s.unlocked[r.id] && unlockStatus(r).ok) { s.unlocked[r.id] = true; newly.push(r); } });
    return newly;
  }
  // 낚시터 체감 난이도: 지역 주력 어종(희귀 이하)의 평균 힘 대비 현재 장비 수용력
  function challenge(r) {
    const st = FL.Equip.stats();
    const list = D.FISH_LIST.filter(f => f.region === r.id && f.rarity <= 2);
    const ref = list.reduce((a, f) => a + f.force, 0) / list.length;
    const ratio = (ref * 0.85 + st.power * 0.22) / (st.limit * st.absorb);
    if (ratio < 0.5) return { k: 0, name: '여유', color: '#62d36a', ratio };
    if (ratio < 0.8) return { k: 1, name: '적정', color: '#9ae06a', ratio };
    if (ratio < 1.05) return { k: 2, name: '도전', color: '#ffc040', ratio };
    return { k: 3, name: '위험', color: '#ff6a5a', ratio };
  }
  function pointAvailable(r, idx) { return FL.S.boat >= r.points[idx].boat; }

  // 출현 가중치
  function speciesWeight(sp, ctx) {
    let w = D.SPAWN_W[sp.rarity] * (sp.legendRate || 1);
    w *= sp.times[ctx.time] || (ctx.time === 'night' && !sp.times.night ? 0.8 : 1);
    const W = D.WEATHERS[ctx.weather] || D.WEATHERS.clear;
    let pref = wpref(sp, ctx.weather); if (W.prefBoost && pref > 1) pref *= W.prefBoost;
    w *= pref;
    if (W.mid && (sp.rarity === 1 || sp.rarity === 2)) w *= W.mid;
    if (W.surface) w *= sp.depth[0] < 4 ? W.surface : W.deep;
    if (W.big) w *= sp.sprite >= 50 ? W.big : sp.sprite < 26 ? W.small : 1;
    if (W.stealth && D.STEALTH.indexOf(sp.id) >= 0) w *= W.stealth;
    if (W.dawn && (sp.times.morning || 0) > 1) w *= W.dawn;
    if (W.cold && D.COLD.indexOf(sp.id) >= 0) w *= (W.coldRare && sp.rarity >= 2) ? W.coldRare : W.cold;
    // 희귀 보너스: 미끼 연구, 포인트, 미끼
    if (sp.rarity >= 2) w *= 1 + ctx.rare * (sp.rarity - 1) * 0.5;
    if (ctx.night && sp.times.night) w *= 1 + ctx.night;
    return w;
  }
  function context(regionId, pointIdx) {
    const s = FL.S, r = region(regionId), st = FL.Equip.stats();
    const bait = D.BAITS.find(b => b.id === s.currentBait) || D.BAITS[0];
    const wid = weather(regionId);
    return { region: r, point: r.points[pointIdx], time: slot(), weather: wid, rare: st.rare + bait.rare + r.points[pointIdx].rare + (D.WEATHERS[wid].rare || 0), bait: bait.id, night: st.night };
  }
  function baitAffinity(sp, baitId) {
    const i = sp.baits.indexOf(baitId);
    if (i === 0) return 2.4; if (i > 0) return 1.6;
    if (baitId === 'golden' && sp.region === 'golden') return 1.0;
    if (baitId === 'worm') return 0.45;
    return 0.3;
  }
  // 수심을 고려해 출현할 어종 선택
  function pickSpecies(ctx, depthHint) {
    const list = D.FISH_LIST.filter(f => f.region === ctx.region.id && f.depth[0] <= ctx.point.depth);
    const ws = list.map(f => {
      let w = speciesWeight(f, ctx);
      if (depthHint != null) { const inR = depthHint >= f.depth[0] - 1 && depthHint <= f.depth[1] + 1; w *= inR ? 2.5 : 0.5; }
      w *= 0.5 + baitAffinity(f, ctx.bait) * 0.6;
      return w;
    });
    const tot = ws.reduce((a, b) => a + b, 0); let k = Math.random() * tot;
    for (let i = 0; i < list.length; i++) { k -= ws[i]; if (k <= 0) return list[i]; }
    return list[0];
  }
  // 개체 생성: 크기·무게·등급·변종
  function rollIndividual(sp, ctx) {
    const skew = 1.6 + sp.rarity * 0.25;
    let r = Math.pow(Math.random(), skew);
    let variant = '';
    const vr = Math.random(); let acc = 0;
    const vb = 1 + (ctx ? ctx.rare * 0.8 : 0);
    for (const k in D.VARIANTS) { acc += D.VARIANTS[k].rate * vb * (k === 'glow' && ctx && ctx.time === 'night' ? 2 : 1); if (vr < acc) { variant = k; break; } }
    if (sp.look.gold && variant === 'golden') variant = 'glow';
    if (variant === 'giant') r = 1 + Math.random() * 0.35;
    const len = sp.len[0] + (sp.len[1] - sp.len[0]) * r;
    const lt = (len - sp.len[0]) / (sp.len[1] - sp.len[0]);
    const wt = (sp.wt[0] + (sp.wt[1] - sp.wt[0]) * Math.pow(Math.max(0, Math.min(1, lt)), 2.6) * (0.9 + Math.random() * 0.2)) * (lt > 1 ? 1 + (lt - 1) * 1.5 : 1);
    let rar = sp.rarity;
    if (r > 0.85) rar++;
    if (variant) rar += D.VARIANTS[variant].rarity;
    rar = Math.min(5, rar);
    return { id: sp.id, l: Math.round(len * 10) / 10, w: Math.round(Math.max(sp.wt[0] * 0.7, wt) * 1000) / 1000, r: rar, v: variant, size: r };
  }
  return { season, seasonIdx, climate, wpref, challenge, tick, hour, slot, slotName, clock, weather, forceWeather, region, unlockStatus, checkUnlocks, pointAvailable, context, pickSpecies, rollIndividual, baitAffinity, speciesWeight };
})();
