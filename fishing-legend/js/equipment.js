/* FISHING LEGEND — 장비 능력치·강화 (전투 밸런스 값은 data.js 의 EQUIP 정의에서 관리) */
FL.Equip = (function () {
  const D = FL.DATA;
  const SLOTS = ['rod', 'reel', 'line', 'hook', 'bait', 'suit'];
  const REQ_LVL = [0, 1, 3, 5, 8, 11, 15, 19, 24, 29]; // 장비 Lv.n 강화에 필요한 플레이어 레벨

  function grade(lvl) { return Math.min(4, Math.floor((lvl - 1) / 2)); }
  function name(slot, lvl) { const e = D.EQUIP[slot]; return e.names[grade(lvl)] + ((lvl - 1) % 2 ? ' +1' : ''); }
  function slotStats(slot, lvl) { return D.EQUIP[slot].stats(lvl); }
  function stats() {
    const s = FL.S.equip, o = {};
    SLOTS.forEach(k => Object.assign(o, slotStats(k, s[k])));
    return o;
  }
  // 비용 곡선: 단계마다 약 2.1~2.3배 → 각 낚시터 수입(약 2.5~4배씩 증가)과 맞물려 '그 낚시터에서 10마리 안팎 + 퀘스트 보상'이면 한 단계를 올릴 수 있게 설계
  function cost(slot, lvl) { return Math.round(D.EQUIP[slot].base * Math.pow(2.0, lvl - 1) * (1 + 0.1 * (lvl - 1)) / 10) * 10; }
  function canUpgrade(slot) {
    const s = FL.S, lvl = s.equip[slot];
    if (lvl >= D.EQUIP_MAX) return { ok: false, why: '최대 단계' };
    const need = REQ_LVL[lvl];
    if (s.level < need) return { ok: false, why: `레벨 ${need} 필요` };
    const c = cost(slot, lvl);
    if (s.gold < c) return { ok: false, why: '골드 부족', cost: c };
    return { ok: true, cost: c };
  }
  function upgrade(slot) {
    const chk = canUpgrade(slot);
    if (!chk.ok) return chk;
    FL.S.gold -= chk.cost; FL.S.equip[slot]++;
    FL.Quest.event('upgrade', { slot, lvl: FL.S.equip[slot] });
    FL.Store.save(true);
    return { ok: true, lvl: FL.S.equip[slot] };
  }
  return { SLOTS, REQ_LVL, grade, name, slotStats, stats, cost, canUpgrade, upgrade };
})();
