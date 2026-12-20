/* FISHING LEGEND — 저장 시스템 (LocalStorage, 버전 관리) */
FL.Store = (function () {
  const KEY = 'fishingLegend.save';
  const SAVE_VERSION = 4;
  let state = null;
  let dirty = false, lastSave = 0;

  function newState() {
    return {
      v: SAVE_VERSION, created: Date.now(), playTime: 0,
      gold: 300, xp: 0, level: 1,
      equip: { rod: 1, reel: 1, line: 1, hook: 1, bait: 1, suit: 1 },
      baits: { worm: 99, paste: 10 }, currentBait: 'worm',
      region: 'lake', point: 0, unlocked: { lake: true }, visited: {},
      boat: 0,
      dex: {}, box: [], uid: 1,
      quests: {}, achievements: {},
      stats: { caught: 0, perfect: 0, maxWeight: 0, maxRarity: -1, earned: 0, variants: 0, tourWins: 0, stormEpic: 0, snaps: 0, escapes: 0, hookLost: 0, fights: 0 },
      settings: { music: 0.5, sfx: 0.8, muteMusic: false, muteSfx: false, vibrate: true, tips: true, debug: false },
      tour: { day: 0, joined: false, score: 0, best: null, history: [] },
      records: { weight: [], value: [] },
      gameTime: 6 * 60, day: 1,
      weather: {},
      tutorial: false, intro: {}, pendingUnlock: [],
    };
  }

  // 구 버전 저장 데이터 마이그레이션
  function migrate(d) {
    const base = newState();
    if (!d || typeof d !== 'object') return base;
    if (!d.v || d.v < 2) { d.records = d.records || { weight: [], value: [] }; d.tour = d.tour || base.tour; }
    if (d.v < 4) { d.intro = d.intro || {}; for (const k in (d.visited || {})) d.intro[k] = true; d.pendingUnlock = []; }
    if (d.v < 3) { d.stats = Object.assign({}, base.stats, d.stats || {}); d.settings = Object.assign({}, base.settings, d.settings || {}); }
    // 누락 키 보충
    for (const k in base) if (d[k] === undefined) d[k] = base[k];
    d.equip = Object.assign({}, base.equip, d.equip);
    d.stats = Object.assign({}, base.stats, d.stats);
    d.settings = Object.assign({}, base.settings, d.settings);
    d.v = SAVE_VERSION;
    return d;
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      return migrate(JSON.parse(raw));
    } catch (e) { console.warn('저장 데이터 읽기 실패', e); return null; }
  }
  function hasSave() { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } }
  function start(fresh) {
    state = (!fresh && load()) || newState();
    FL.S = state;
    save(true);
    return state;
  }
  function save(now) {
    if (!state) return;
    dirty = true;
    const t = performance.now();
    if (!now && t - lastSave < 1500) return;
    try { localStorage.setItem(KEY, JSON.stringify(state)); dirty = false; lastSave = t; }
    catch (e) { console.warn('저장 실패', e); if (FL.UI) FL.UI.toast('저장 공간이 부족합니다'); }
  }
  function tick() { if (dirty && performance.now() - lastSave > 1500) save(true); }
  function reset() { try { localStorage.removeItem(KEY); } catch (e) {} state = null; }
  function exportStr() { return btoa(unescape(encodeURIComponent(JSON.stringify(state)))); }
  function importStr(s) { const d = migrate(JSON.parse(decodeURIComponent(escape(atob(s.trim()))))); localStorage.setItem(KEY, JSON.stringify(d)); return true; }

  // ───── 수동 저장 슬롯 (자동 저장과 별도, 3칸) ─────
  const SLOT_KEY = n => `fishingLegend.slot.${n}`;
  const SLOTS = 3;
  function slotInfo(n) {
    try { const raw = localStorage.getItem(SLOT_KEY(n)); if (!raw) return null; const o = JSON.parse(raw); return o && o.data ? o : null; } catch (e) { return null; }
  }
  function summary(d) {
    const r = FL.DATA.REGIONS.find(x => x.id === d.region) || FL.DATA.REGIONS[0];
    return { level: d.level, gold: d.gold, region: r.name, day: d.day, dex: Object.keys(d.dex || {}).length, play: Math.round(d.playTime || 0), caught: (d.stats && d.stats.caught) || 0 };
  }
  function saveSlot(n) {
    if (!state) return false;
    try { localStorage.setItem(SLOT_KEY(n), JSON.stringify({ ts: Date.now(), v: SAVE_VERSION, sum: summary(state), data: state })); return true; }
    catch (e) { console.warn('슬롯 저장 실패', e); return false; }
  }
  // 슬롯을 불러오면 자동 저장 데이터를 슬롯 내용으로 교체한 뒤 게임을 다시 시작한다
  function loadSlot(n) {
    const o = slotInfo(n); if (!o) return false;
    try { const d = migrate(JSON.parse(JSON.stringify(o.data))); delete d._temp; localStorage.setItem(KEY, JSON.stringify(d)); return true; }
    catch (e) { console.warn('슬롯 불러오기 실패', e); return false; }
  }
  function deleteSlot(n) { try { localStorage.removeItem(SLOT_KEY(n)); } catch (e) {} }
  function anySlot() { for (let i = 1; i <= SLOTS; i++) if (slotInfo(i)) return true; return false; }

  return { SLOTS, slotInfo, saveSlot, loadSlot, deleteSlot, anySlot, KEY, SAVE_VERSION, newState, load, hasSave, start, save, tick, reset, exportStr, importStr, get state() { return state; } };
})();
