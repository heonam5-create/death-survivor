/* FISHING LEGEND — 경제: 가격 산정, 판매, 구매 */
FL.Eco = (function () {
  const D = FL.DATA;
  const COND = [{ name: '최상', m: 1.25 }, { name: '좋음', m: 1.0 }, { name: '보통', m: 0.85 }];

  function midWeight(sp) { return Math.sqrt(Math.max(0.001, sp.wt[0]) * sp.wt[1]); }
  function price(f) {
    const sp = D.FISH[f.id]; if (!sp) return 1;
    const reg = FL.World.region(sp.region);
    const w = Number.isFinite(f.w) && f.w > 0 ? f.w : midWeight(sp);
    const r = Math.max(0, Math.min(5, Math.floor(Number.isFinite(f.r) ? f.r : sp.rarity)));
    let p = sp.price * Math.pow(w / midWeight(sp), 0.8);
    p *= Math.pow(1.55, r - sp.rarity);
    if (f.v && D.VARIANTS[f.v]) p *= D.VARIANTS[f.v].price;
    p *= COND[Math.max(0, Math.min(2, f.cond == null ? 1 : f.cond))].m;
    p *= 1 + reg.tier * 0.04;
    return Math.max(1, Math.round(p));
  }
  function boxCap() { return 30 + D.BOATS[FL.S.boat].cap; }
  function isProtected(f) {
    const d = FL.S.dex[f.id];
    return !!(f.lock || (d && d.recUid === f.uid));
  }
  function sell(uids) {
    const s = FL.S; let total = 0, n = 0;
    s.box = s.box.filter(f => {
      if (uids.indexOf(f.uid) >= 0 && !isProtected(f)) { total += f.price; n++; return false; }
      return true;
    });
    if (n) { s.gold += total; s.stats.earned += total; FL.Audio.sfx('sell'); FL.Coll.checkAchievements(); FL.Store.save(true); }
    return { n, total };
  }
  function sellAll() { return sell(FL.S.box.filter(f => !isProtected(f)).map(f => f.uid)); }
  function addToBox(f) {
    const s = FL.S;
    if (s.box.length >= boxCap()) return false;
    s.box.push(f); return true;
  }
  function sellNow(f) { FL.S.gold += f.price; FL.S.stats.earned += f.price; FL.Audio.sfx('sell'); FL.Coll.checkAchievements(); FL.Store.save(true); }
  function buyBait(id, packs) {
    const b = D.BAITS.find(x => x.id === id); const c = b.price * packs;
    if (FL.S.gold < c) return { ok: false, why: '골드 부족' };
    FL.S.gold -= c; FL.S.baits[id] = (FL.S.baits[id] || 0) + b.pack * packs;
    FL.Audio.sfx('buy'); FL.Store.save(true);
    return { ok: true };
  }
  function useBait() {
    const s = FL.S; if (s.currentBait === 'worm') return true;
    if ((s.baits[s.currentBait] || 0) <= 0) { s.currentBait = 'worm'; return false; }
    s.baits[s.currentBait]--;
    if (s.baits[s.currentBait] <= 0) { s.currentBait = 'worm'; if (FL.UI) FL.UI.toast('미끼가 떨어져 지렁이로 교체했습니다'); }
    return true;
  }
  function buyBoat(lvl) {
    const s = FL.S, b = D.BOATS[lvl];
    if (lvl !== s.boat + 1) return { ok: false, why: '이전 단계의 배가 필요합니다' };
    if (s.gold < b.price) return { ok: false, why: '골드 부족' };
    s.gold -= b.price; s.boat = lvl;
    FL.Audio.sfx('buy'); FL.Quest.event('boat', { lvl });
    FL.Store.save(true);
    return { ok: true };
  }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function fmtW(w) { return w >= 1 ? w.toFixed(w >= 100 ? 1 : 2) + 'kg' : Math.round(w * 1000) + 'g'; }
  return { COND, price, sell, sellAll, sellNow, addToBox, boxCap, isProtected, buyBait, useBait, buyBoat, fmt, fmtW, midWeight };
})();
