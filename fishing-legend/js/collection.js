/* FISHING LEGEND — 도감·기록·업적·레벨 */
FL.Coll = (function () {
  const D = FL.DATA;

  function xpNeed(lvl) { return Math.round(25 * Math.pow(lvl, 1.55)); }
  function addXP(n) {
    const s = FL.S; s.xp += Math.round(n); let ups = 0;
    while (s.xp >= xpNeed(s.level) && s.level < 60) { s.xp -= xpNeed(s.level); s.level++; ups++; }
    if (ups) { FL.Audio.sfx('levelup'); FL.UI.toast(`레벨 업! Lv.${s.level}`, 'gold'); const nu = FL.World.checkUnlocks(); nu.forEach(r => announceUnlock(r)); }
    return ups;
  }
  function announceUnlock(r) { FL.Audio.sfx('unlock'); FL.UI.toast(`새 낚시터 해금: ${r.name}`, 'gold'); const p = FL.S.pendingUnlock || (FL.S.pendingUnlock = []); if (p.indexOf(r.id) < 0) p.push(r.id); FL.UI.flushUnlocks(); }
  function xpFor(f) { const sp = D.FISH[f.id], reg = FL.World.region(sp.region); return (8 + 10 * Math.min(1.6, f.size || 0.5)) * D.RARITY[f.r].xp * (1 + reg.tier * 0.65); }

  function register(f) {
    const s = FL.S;
    let d = s.dex[f.id];
    const res = { newSpecies: false, recW: false, recL: false };
    if (!d) { d = s.dex[f.id] = { count: 0, maxW: 0, maxL: 0, variants: {}, first: Date.now(), recUid: 0, bestR: 0 }; res.newSpecies = true; }
    d.count++;
    if (f.w > d.maxW) { d.maxW = f.w; d.recUid = f.uid; res.recW = true; }
    if (f.l > d.maxL) { d.maxL = f.l; res.recL = true; }
    d.bestR = Math.max(d.bestR, f.r);
    if (f.v) { d.variants[f.v] = (d.variants[f.v] || 0) + 1; s.stats.variants++; }
    s.stats.caught++;
    s.stats.maxWeight = Math.max(s.stats.maxWeight, f.w);
    s.stats.maxRarity = Math.max(s.stats.maxRarity, f.r);
    FL.Rank.submit(f);
    return res;
  }
  function discoveredCount() { return Object.keys(FL.S.dex).length; }
  function checkAchievements() {
    const s = FL.S; const got = [];
    D.ACHIEVEMENTS.forEach(a => {
      if (s.achievements[a.id]) return;
      let ok = false; try { ok = a.check(s); } catch (e) { ok = false; }
      if (ok) { s.achievements[a.id] = Date.now(); s.gold += a.gold; got.push(a); }
    });
    got.forEach((a, i) => setTimeout(() => { FL.Audio.sfx('achieve'); FL.UI.toast(`업적 달성: ${a.name}` + (a.gold ? ` (+${FL.Eco.fmt(a.gold)}G)` : ''), 'gold'); }, i * 900));
    return got;
  }
  return { xpNeed, addXP, xpFor, register, discoveredCount, checkAchievements, announceUnlock };
})();
