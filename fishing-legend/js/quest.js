/* FISHING LEGEND — 낚시터별 단계 퀘스트
   · 각 낚시터는 해금되는 순간 고유 퀘스트 4~6개가 열립니다.
   · core(핵심) 퀘스트는 다음 낚시터의 해금 조건입니다.
   · 포획 퀘스트는 어종·등급·무게뿐 아니라 장력 관리, 완벽한 챔질, 타이밍 액션, 시간대·날씨 같은
     "손맛 조건"을 검사합니다(전투 정보는 fishing.js 가 info 로 넘겨 줌). */
FL.Quest = (function () {
  const D = FL.DATA;
  function st(id) { const s = FL.S; return s.quests[id] || (s.quests[id] = { p: 0, done: false, claimed: false }); }
  function available(q) {
    if (q.region === 'common') return true;
    return !!FL.S.unlocked[q.region];
  }
  function list() { return D.QUESTS.filter(available).map(q => ({ q, s: st(q.id) })); }
  function byRegion(rid) { return D.QUESTS.filter(q => q.region === rid).map(q => ({ q, s: st(q.id) })); }
  function target(q) { return q.n || 1; }
  function progress(q) {
    const s = st(q.id);
    if (q.t === 'upgrade') return [Math.min(FL.S.equip[q.slot], q.lvl), q.lvl];
    if (q.t === 'boat') return [Math.min(FL.S.boat, q.lvl), q.lvl];
    if (q.t === 'species') return [Math.min(FL.Coll.discoveredCount(), q.n), q.n];
    if (q.t === 'distinct') return [Math.min((s.set || []).length, q.n), q.n];
    return [Math.min(s.p, target(q)), target(q)];
  }
  function progressText(q) { const p = progress(q); return `${p[0]} / ${p[1]}`; }
  function ratio(q) { const p = progress(q); return Math.min(1, p[0] / p[1]); }
  // 포획 조건 검사
  function match(q, f, info) {
    const sp = D.FISH[f.id];
    if (q.region !== 'common' && sp.region !== q.region) return false;
    if (q.fish && f.id !== q.fish) return false;
    if (q.fishIn && q.fishIn.indexOf(f.id) < 0) return false;
    if (q.minR != null && f.r < q.minR) return false;
    if (q.minKg && f.w < q.minKg) return false;
    if (q.maxT && info.maxT > q.maxT) return false;
    if (q.perfect && info.quality !== 'perfect') return false;
    if (q.slot && q.slot.indexOf(info.slot) < 0) return false;
    if (q.weather && q.weather.indexOf(info.weather) < 0) return false;
    if (q.bait && info.bait !== q.bait) return false;
    if (q.minActs && (info.acts || 0) < q.minActs) return false;
    if (q.minTime && (info.time || 0) < q.minTime) return false;
    return true;
  }
  function complete(q, qs) {
    qs.done = true;
    FL.Audio.sfx('achieve'); FL.Audio.vibrate([20, 30, 20]);
    FL.UI.toast(`${q.core ? '핵심 ' : ''}퀘스트 완료: ${q.name} — 보상을 수령하세요`, 'gold');
    if (FL.UI.current === 'fish') FL.UI.float(`퀘스트 완료! ${q.name}`, 'gold', 2);
  }
  function event(type, data) {
    const s = FL.S; let changed = false;
    D.QUESTS.forEach(q => {
      if (!available(q)) return;
      const qs = st(q.id); if (qs.done) return;
      let ok = false, stepped = false;
      if (type === 'catch') {
        const f = data.fish, info = data.info || {};
        if (q.t === 'catch' && match(q, f, info)) { qs.p++; stepped = true; ok = qs.p >= target(q); }
        if (q.t === 'distinct' && D.FISH[f.id].region === q.region) {
          qs.set = qs.set || []; if (qs.set.indexOf(f.id) < 0) { qs.set.push(f.id); stepped = true; } ok = qs.set.length >= q.n;
        }
      }
      if (q.t === 'upgrade' && s.equip[q.slot] >= q.lvl) ok = true;
      if (q.t === 'boat' && s.boat >= q.lvl) ok = true;
      if (q.t === 'species' && FL.Coll.discoveredCount() >= q.n) ok = true;
      if (ok) { complete(q, qs); changed = true; }
      else if (stepped) FL.UI.toast(`목표 진행: ${q.name} (${progressText(q)})`);
    });
    if (changed) { FL.World.checkUnlocks().forEach(r => FL.Coll.announceUnlock(r)); }
    FL.Store.save();
  }
  function claim(id) {
    const q = D.QUESTS.find(x => x.id === id); if (!q) return false;
    const qs = st(id);
    if (!qs.done || qs.claimed) return false;
    qs.claimed = true; FL.S.gold += q.gold;
    if (q.rb) for (const b in q.rb) FL.S.baits[b] = (FL.S.baits[b] || 0) + q.rb[b];
    FL.Coll.addXP(q.xp);
    FL.Audio.sfx('sell'); FL.Store.save(true);
    return true;
  }
  function rewardText(q) {
    const parts = [`${FL.Eco.fmt(q.gold)}G`, `경험치 ${FL.Eco.fmt(q.xp)}`];
    if (q.rb) for (const b in q.rb) parts.push(`${D.BAITS.find(x => x.id === b).name} ${q.rb[b]}개`);
    return parts.join(' · ');
  }
  function unclaimed() { return list().filter(x => x.s.done && !x.s.claimed).length; }
  // 낚시 화면 추적기: 이 낚시터에서 아직 끝나지 않은 목표 (핵심 퀘스트 우선이 아닌, 진행 순서대로)
  function tracker(rid) {
    const items = byRegion(rid).filter(x => !x.s.done);
    if (!items.length) return null;
    return items[0];
  }
  function mastery(rid) {
    const items = byRegion(rid); const done = items.filter(x => x.s.done).length;
    const fish = D.FISH_LIST.filter(f => f.region === rid); const found = fish.filter(f => FL.S.dex[f.id]).length;
    return { done, total: items.length, found, fishTotal: fish.length, core: items.find(x => x.q.core) };
  }
  return { list, byRegion, event, claim, progressText, ratio, unclaimed, available, rewardText, tracker, mastery, match };
})();
