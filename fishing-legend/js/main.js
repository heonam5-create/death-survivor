/* FISHING LEGEND — 부트스트랩, 게임 루프, 입력, 디버그 */
FL.Main = (function () {
  let lastT = 0, fps = 0, fpsAcc = 0, fpsN = 0, keyReel = false, playing = false;
  const DEBUG_URL = /[?&]debug=1/.test(location.search);

  function boot() {
    FL.UI.init();
    FL.Fishing.init(document.getElementById('game'));
    // 타이틀 배경용 임시 상태
    FL.S = FL.Store.load() || FL.Store.newState(); FL.S._temp = true;
    FL.Fishing.setRegion(FL.S.unlocked[FL.S.region] ? FL.S.region : 'lake', 0, 'demo');
    FL.UI.show('title');
    window.addEventListener('resize', onResize);
    document.addEventListener('contextmenu', e => e.preventDefault());   // 카카오톡 인앱: 길게 눌러도 메뉴가 뜨지 않게
    document.addEventListener('gesturestart', e => e.preventDefault());
    window.addEventListener('orientationchange', () => setTimeout(onResize, 200));
    document.addEventListener('visibilitychange', () => { if (document.hidden) { FL.Store.save(true); FL.Fishing.setReel(false); } });
    window.addEventListener('beforeunload', () => { if (FL.S && !FL.S._temp) FL.Store.save(true); });
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);
    window.addEventListener('blur', () => { keyReel = false; if (FL.UI._reelClear) FL.UI._reelClear(); });
    const ld = document.getElementById('loading'); if (ld) ld.remove();
    requestAnimationFrame(loop);
  }
  function onResize() { FL.Fishing.resize(); }
  function startGame(fresh) {
    FL.Store.start(fresh);
    if (fresh) { FL.S.tutorial = false; }
    FL.Audio.init(); FL.Audio.applySettings();
    applyDebug();
    FL.World.checkUnlocks();
    demoRegion();
    FL.Tour.ensure();
    FL.UI.show('hub');
    if (fresh) setTimeout(() => FL.UI.toast('초보자의 호수에 오신 것을 환영합니다! 「낚시 시작」을 눌러보세요', 'gold'), 400);
  }
  function demoRegion() { const s = FL.S; FL.Fishing.setRegion(s.region, s.point, 'demo'); FL.Audio.playMusic(FL.World.region(s.region).music); }
  function enterFishing() {
    const s = FL.S;
    if (!s.unlocked[s.region]) { s.region = 'lake'; s.point = 0; }
    if (s.boat < FL.World.region(s.region).points[s.point].boat) s.point = 0;
    FL.Fishing.setRegion(s.region, s.point, 'play');
    if (!s.visited[s.region]) { s.visited[s.region] = true; FL.Quest.event('visit', { region: s.region }); FL.Coll.checkAchievements(); }
    // 낚시터 첫 방문 연출
    if (!s.intro) s.intro = {};
    if (!s.intro[s.region]) {
      s.intro[s.region] = true; const r = FL.World.region(s.region), core = FL.Quest.byRegion(r.id).find(x => x.q.core);
      setTimeout(() => { FL.UI.float(r.name, 'gold', 2.6); setTimeout(() => FL.UI.float(r.tagline, 'info', 2.6), 900); if (core) FL.UI.toast(`핵심 목표: ${core.q.name} — ${core.q.desc}`, 'gold'); }, 500);
    }
    FL.Audio.playMusic(FL.World.region(s.region).music);
    playing = true;
    FL.Store.save(true);
    if (!s.tutorial) {
      s.tutorial = true;
      FL.UI.confirmBox('<b>낚시 방법</b><br><br>① <b>릴 버튼을 눌렀다 떼면 캐스팅!</b> 파워 게이지 황금 구간에서 떼면 입질 확률이 오릅니다.<br>② 캐스팅 후에는 줄이 자동 고정됩니다. <b>릴 버튼을 누르면</b> 더 깊이 내리고, <b>액션 버튼</b>으로 고정/해제(해제하면 릴이 감깁니다).<br>③ 찌가 크게 잠기면 타이밍 게이지 황금 구간에서 <b>「챔질!」</b><br>④ 전투 중에는 <b>떼면 감기, 누르면 줄 풀기</b>. 장력을 노란 구간에 유지하면 텐션 컨트롤 보너스!<br>⑤ 물고기가 몸부림·점프하기 직전 버튼이 빛나면 타이밍 액션!', () => {});
    } else FL.UI.baitModal();
  }
  function leaveFishing() { playing = false; FL.Fishing.setReel(false); demoRegion(); FL.Store.save(true); }

  function onKey(e) {
    if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT')) return;
    const down = e.type === 'keydown';
    if (e.code === 'Space') { e.preventDefault(); if (keyReel !== down) { keyReel = down; FL.Audio.init(); if (FL.UI._reelUpd) FL.UI._reelUpd(); } return; }
    if (!down || e.repeat) return;
    if (FL.UI.current === 'fish' && !document.getElementById('modal').classList.contains('on')) {
      if (e.code === 'Enter' || e.code === 'KeyF') { FL.Fishing.action(); const b = document.getElementById('btn-act'); b.classList.add('pressed'); setTimeout(() => b.classList.remove('pressed'), 100); }
      if (e.code === 'KeyB') FL.UI.baitModal();
      if (e.code === 'Escape') FL.UI.show('hub');
    } else if (e.code === 'Escape' && document.getElementById('modal').classList.contains('on') && !FL.UI.busy) FL.UI.closeModal();
  }

  function loop(t) {
    requestAnimationFrame(loop);
    let dt = (t - lastT) / 1000; lastT = t;
    if (!(dt > 0)) return; dt = Math.min(dt, 0.05);
    try {
      const modalOpen = document.getElementById('modal').classList.contains('on');
      if (FL.S && !FL.S._temp && !(modalOpen && FL.UI.current === 'fish')) { FL.World.tick(dt); FL.S.playTime += dt; }
      if (!(modalOpen && FL.UI.current === 'fish' && FL.Fishing.S.phase !== 'wait')) FL.Fishing.update(dt);
      FL.Fishing.render();
      FL.Store.tick();
      fpsAcc += dt; fpsN++;
      if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; if (FL.UI.current !== 'fish' && FL.UI.current !== 'title') { const g = document.querySelectorAll('.gold-v'); if (g.length) FL.UI.updateGold(); } debugInfo(); }
    } catch (err) { console.error(err); }
  }

  // ───── 디버그 ─────
  function applyDebug() {
    const on = DEBUG_URL || (FL.S && FL.S.settings.debug);
    document.getElementById('debug').style.display = on ? 'block' : 'none';
    let p = document.getElementById('dbgpanel');
    if (!p) { p = document.createElement('div'); p.id = 'dbgpanel'; document.getElementById('app').appendChild(p); p.innerHTML = DBG.map((d, i) => `<button class="btn" data-dbg="${i}">${d[0]}</button>`).join(''); p.addEventListener('click', e => { const b = e.target.closest('[data-dbg]'); if (b) { DBG[+b.dataset.dbg][1](); FL.UI.refresh(); } }); }
    p.style.display = on ? 'flex' : 'none';
  }
  function debugInfo() {
    const e = document.getElementById('debug'); if (e.style.display === 'none') return;
    const S = FL.Fishing.S;
    e.textContent = `v${FL.VERSION} FPS ${fps.toFixed(0)} | ${S.phase} fish:${S.fishes.length} parts:${S.parts.length} depth:${S.hookDepth.toFixed(1)}${S.fight ? ` T:${S.fight.T.toFixed(2)} S:${S.fight.S.toFixed(2)} D:${S.fight.D.toFixed(1)} ${S.fight.beh.type}` : ''}`;
  }
  const DBG = [
    ['+100만G', () => { FL.S.gold += 1000000; }],
    ['레벨+5', () => { FL.S.level += 5; FL.World.checkUnlocks(); }],
    ['장비 MAX', () => { FL.Equip.SLOTS.forEach(k => FL.S.equip[k] = 10); FL.S.boat = 5; FL.World.checkUnlocks(); }],
    ['퀘스트 완료', () => { FL.DATA.QUESTS.forEach(q => { FL.S.quests[q.id] = { p: q.n || 1, done: true, claimed: true }; }); FL.World.checkUnlocks(); }],
    ['시간+3h', () => { FL.S.gameTime = (FL.S.gameTime + 180) % 1440; }],
    ['날씨 변경', () => { const w = Object.keys(FL.DATA.WEATHERS); const c = FL.World.weather(FL.S.region); FL.World.forceWeather(FL.S.region, w[(w.indexOf(c) + 1) % w.length]); }],
    ['즉시 입질', () => debugBite()],
    ['황금용 소환', () => debugBite('golddragon')],
    ['전투 승리', () => { const F = FL.Fishing.S.fight; if (F) { F.mx = 0.2; F.my = 0.3; F.S = 0; } }],
  ];
  function debugBite(id) {
    const S = FL.Fishing.S; if (S.mode !== 'play' || S.phase !== 'wait') return;
    if (S.hookDepth < 1) S.hookDepth = Math.min(S.maxDepth - 0.5, 3);
    const ctx = FL.World.context(S.region.id, S.point);
    const sp = id ? FL.DATA.FISH[id] : FL.World.pickSpecies(ctx, S.hookDepth);
    const f = new FL.FishAI.Fish(S, sp, FL.World.rollIndividual(sp, ctx), 1, S.hookDepth);
    const h = FL.Fishing.hookPos(); f.x = h.x - 40; f.y = h.y;
    S.fishes.push(f); if (S.approacher) S.approacher.loseInterest(); f.state = 'approach'; f.t = 0; S.approacher = f;
  }
  return { boot, startGame, enterFishing, leaveFishing, demoRegion, applyDebug, debugBite, get keyReel() { return keyReel; } };
})();
window.addEventListener('load', () => {
  try { FL.Main.boot(); } catch (e) { console.error(e); document.getElementById('loading').textContent = '오류: ' + e.message; }
});
