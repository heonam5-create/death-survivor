/* FISHING LEGEND — 낚시 대회 (게임 내 하루 단위 진행, NPC 경쟁자) */
FL.Tour = (function () {
  const D = FL.DATA;
  const TYPES = [
    { id: 'max', name: '최대 무게 대회', unit: 'kg', desc: '가장 무거운 한 마리로 겨룹니다.' },
    { id: 'total', name: '총 무게 대회', unit: 'kg', desc: '기간 중 잡은 물고기의 총 무게로 겨룹니다.' },
    { id: 'rare', name: '희귀 어종 대회', unit: '점', desc: '희귀 이상 등급 물고기 점수(희귀1·영웅2·전설4·신화8)로 겨룹니다.' },
  ];
  const RIVALS = ['바다사나이 김철수', '은빛낚시 이영희', '대물헌터 박준호', '새벽조사 최민지', '명인 정대감'];

  function rng(seed) { let x = seed * 9301 + 49297; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280; }; }
  function current() {
    const s = FL.S;
    const regs = D.REGIONS.filter(r => s.unlocked[r.id]);
    const day = s.day;
    const type = TYPES[day % 3];
    const region = regs[(day * 7 + 3) % regs.length];
    const fee = Math.round(100 * Math.pow(3.2, region.tier) / 10) * 10;
    // 진행도: 오전 6시에 시작해 다음 날 오전 6시에 종료
    const t = s.gameTime >= 360 ? (s.gameTime - 360) / 1440 : (s.gameTime + 1080) / 1440;
    return { day: s.gameTime >= 360 ? day : day - 1, type, region, fee, progress: t };
  }
  function refValue(type, region) {
    const fishes = D.FISH_LIST.filter(f => f.region === region.id);
    const avgMax = fishes.reduce((a, f) => a + f.wt[1], 0) / fishes.length;
    if (type.id === 'max') return avgMax * 0.42;
    if (type.id === 'total') return avgMax * 1.6;
    return 4 + region.tier * 0.5;
  }
  function rivals(c) {
    const r = rng(c.day * 13 + c.region.tier * 7 + 1);
    const ref = refValue(c.type, c.region);
    return RIVALS.map((n, i) => {
      const fin = ref * (0.35 + i * 0.16 + r() * 0.12);
      const p = Math.min(1, Math.pow(c.progress, 0.7) * (0.85 + r() * 0.3));
      let v = fin * (c.type.id === 'max' ? Math.min(1, 0.4 + p * 0.6) : p);
      if (c.type.id === 'rare') v = Math.floor(v);
      return { name: n, score: Math.round(v * 10) / 10 };
    });
  }
  function ensure() {
    const s = FL.S, c = current();
    if (s.tour.day !== c.day) { finalize(); s.tour.day = c.day; s.tour.joined = false; s.tour.score = 0; s.tour.best = null; s.tour.region = c.region.id; s.tour.type = c.type.id; }
    return c;
  }
  function join() {
    const s = FL.S, c = ensure();
    if (s.tour.joined) return { ok: false, why: '이미 참가 중입니다' };
    if (s.gold < c.fee) return { ok: false, why: '참가비가 부족합니다' };
    s.gold -= c.fee; s.tour.joined = true; s.tour.fee = c.fee; s.tour.region = c.region.id; s.tour.type = c.type.id;
    FL.Audio.sfx('buy'); FL.Store.save(true);
    return { ok: true };
  }
  function onCatch(f) {
    const s = FL.S; const c = ensure();
    if (!s.tour.joined || D.FISH[f.id].region !== c.region.id) return;
    if (c.type.id === 'max') { if (f.w > s.tour.score) { s.tour.score = f.w; s.tour.best = f.id; } }
    else if (c.type.id === 'total') s.tour.score += f.w;
    else if (f.r >= 2) s.tour.score += [0, 0, 1, 2, 4, 8][f.r];
    s.tour.score = Math.round(s.tour.score * 1000) / 1000;
    FL.UI.toast(`대회 기록 갱신: ${fmtScore(c.type, s.tour.score)}`);
  }
  function standings() {
    const s = FL.S, c = ensure();
    const list = rivals(c).concat([{ name: '나', score: s.tour.score, me: true }]);
    list.sort((a, b) => b.score - a.score);
    return { c, list, rank: list.findIndex(x => x.me) + 1 };
  }
  function fmtScore(type, v) { return type.id === 'rare' ? `${v}점` : FL.Eco.fmtW(v); }
  function rewardFor(rank, fee) { return rank === 1 ? fee * 12 : rank === 2 ? fee * 6 : rank === 3 ? fee * 3 : Math.round(fee * 0.4); }
  function finalize() {
    const s = FL.S; if (!s.tour.joined || !s.tour.region) return;
    // 종료 시점(진행도 100%) 기준 순위 계산
    const reg = D.REGIONS.find(r => r.id === s.tour.region), type = TYPES.find(t => t.id === s.tour.type);
    const c = { day: s.tour.day, region: reg, type, progress: 1, fee: s.tour.fee };
    const list = rivals(c).concat([{ name: '나', score: s.tour.score, me: true }]).sort((a, b) => b.score - a.score);
    const rank = list.findIndex(x => x.me) + 1;
    const reward = s.tour.score > 0 ? rewardFor(rank, s.tour.fee || c.fee) : 0;
    s.gold += reward; if (rank === 1 && s.tour.score > 0) s.stats.tourWins++;
    s.tour.history.unshift({ day: s.tour.day, region: reg.name, type: type.name, rank, score: s.tour.score, reward });
    s.tour.history = s.tour.history.slice(0, 20);
    s.tour.joined = false;
    if (FL.UI) setTimeout(() => FL.UI.toast(`대회 종료! ${rank}위 · 보상 ${FL.Eco.fmt(reward)}G`, 'gold'), 300);
    FL.Coll.checkAchievements();
  }
  function onNewDay() { /* 06:00 기준으로 ensure() 에서 처리 */ }
  return { TYPES, current, ensure, join, onCatch, standings, fmtScore, rewardFor, onNewDay, finalize };
})();
