// 게임 화면 (로컬·AI·튜토리얼·온라인 공용). 오직 공개 뷰(viewFor 결과)만 사용해 그린다.
import * as E from './engine.js';
import { cardEl, backEl, ic, bigCardHTML, zoneOf, baitText, cardInner } from './cards-ui.js';
import { snapshotRects, flip, ghost, popText, toast, glowOnce } from './fx.js';
import { openModal, confirmBox, closeAllModals } from './modal.js';
import { sfx } from './audio.js';
import { settings } from './store.js';

const PHASES = [
  { k: 'play', n: 'PLAY', ko: '카드 내기', help: '손에 든 카드를 <b>모두</b> 냅니다. 카드마다 적힌 깊이·줄 힘·코인을 더해요. 카드 뽑기 아이콘이 있으면 그만큼 더 뽑고, 뽑은 카드도 냅니다. 미끼 카드는 미끼 보너스만 줍니다.' },
  { k: 'dive', n: 'DIVE', ko: '잠수', help: '모은 <b>깊이</b>로 닿는 가장 깊은 해역까지 내려갑니다. 그 해역과 그보다 얕은 모든 해역에서 낚시할 수 있어요.' },
  { k: 'catch', n: 'CATCH', ko: '잡기', help: '닿는 해역에서 앞면 생물 <b>1장</b> 또는 전설 1장을 잡습니다. 줄 힘이 생물의 힘 이상이어야 해요. 생물은 <b>팔거나</b>(코인 획득) 미끼 보너스가 있으면 <b>미끼로 보관</b>(내 덱에 추가)할 수 있어요. 그물을 냈다면 햇빛·황혼 구역에서 한 번 더 잡을 수 있어요.' },
  { k: 'buy', n: 'BUY', ko: '구매', help: '코인으로 기본 장비와 시장의 장비를 원하는 만큼 삽니다. 산 카드는 버림 더미로 갑니다. 하나라도 샀다면 이번 턴에 낸 <b>시작 카드 1장</b>을 게임에서 제거할 수 있어요(덱이 강해져요).' },
  { k: 'cleanup', n: 'CLEAN UP', ko: '정리', help: '낸 카드를 모두 버리고 새로 5장을 뽑습니다. 쓰지 않은 코인은 사라져요. 시장 맨 왼쪽 장비가 장비 덱 아래로 가고, 나머지가 왼쪽으로 밀린 뒤 새 장비가 채워집니다.' },
];

export class GameView {
  constructor(root, ctrl, opts = {}) {
    this.root = root; this.ctrl = ctrl; this.opts = opts;
    this.els = new Map();
    this.lastSeq = 0;
    this.coverSeat = null;
    this.build();
    this.unsub = ctrl.subscribe((v) => this.update(v));

  }
  destroy() { this.unsub?.(); closeAllModals(); this.root.innerHTML = ''; }

  build() {
    this.root.innerHTML = `
    <div class="game">
      <header class="g-top">
        <button class="icon-btn" data-ui="menu" aria-label="메뉴">☰</button>
        <div class="logo-sm">THE DEEP</div>
        <div class="g-info"><span>라운드 <b id="g-round">1</b></span><span class="sep">·</span><span id="g-goal"></span></div>
        <button class="icon-btn" data-ui="codex" aria-label="도감">도감</button>
      </header>
      <div class="g-players" id="g-players"></div>
      <main class="g-board" id="g-board">
        <section class="g-legends">
          <div class="sec-label">${ic('legend')} 전설 <button class="q" data-help="legend">?</button></div>
          <div class="row" id="g-legend-row"></div>
        </section>
        <section class="g-ocean" id="g-ocean"></section>
        <section class="g-market">
          <div class="sec-label">${ic('coin')} 장비 시장 <button class="q" data-help="market">?</button></div>
          <div class="row"><div class="basic" id="g-basic"></div><div class="mkt" id="g-mkt"></div><div class="gdeck" id="g-gdeck"></div></div>
        </section>
      </main>
      <footer class="g-me">
        <div class="g-status" id="g-tray"><span id="g-actor"></span>
          <div class="stats"><span class="st" id="st-depth">${ic('depth')}<b>0</b></span><span class="st" id="st-line">${ic('line')}<b>0</b></span><span class="st" id="st-coins">${ic('coin')}<b>0</b></span><span class="badges" id="st-badges"></span></div>
        </div>
        <div class="g-phase" id="g-phase"></div>
        <div class="g-hint" id="g-hint"></div>
        <div class="g-handrow">
          <div class="pile" id="my-deck"></div>
          <div class="g-hand" id="g-hand"></div>
          <div class="pile" id="my-discard"></div>
        </div>
        <div class="g-actions" id="g-actions"></div>
      </footer>
      <div class="g-cover hidden" id="g-cover"></div>
    </div>`;
    const $ = (s) => this.root.querySelector(s);
    this.$ = $;
    // 이벤트 위임
    this.root.addEventListener('click', (e) => this.onClick(e));
    let pressT = null, pressEl = null, pressed = false;
    this.root.addEventListener('pointerdown', (e) => {
      const c = e.target.closest('.card[data-def]'); if (!c) return;
      pressEl = c; pressed = false;
      pressT = setTimeout(() => { pressed = true; this.preview(c.dataset.def); }, 480);
    });
    const cancel = () => { clearTimeout(pressT); };
    ['pointerup', 'pointerleave', 'pointercancel', 'scroll'].forEach((ev) => this.root.addEventListener(ev, cancel, true));
    this.root.addEventListener('click', (e) => { if (pressed) { e.stopPropagation(); e.preventDefault(); pressed = false; } }, true);
    this.root.addEventListener('contextmenu', (e) => { if (e.target.closest('.card')) e.preventDefault(); });
    // 단계 표시
    $('#g-phase').innerHTML = PHASES.map((p, i) => `<div class="ph" data-ph="${p.k}"><span class="num">${i + 1}</span><span class="nm">${p.ko}</span><button class="q" data-help="ph-${p.k}" aria-label="${p.ko} 도움말">?</button></div>`).join('');
  }

  // ---------- 상태 ----------
  get v() { return this.view; }
  viewer() { return this.ctrl.viewer(); }
  isMyTurn() { const v = this.view; return v && !v.gameOver && this.ctrl.canAct() && v.current === this.viewer(); }
  defOf(uid) { return E.def(this.view.cards[uid]); }

  getEl(uid) {
    const id = this.view.cards[uid];
    let el = this.els.get(uid);
    if (!el || el.dataset.def !== id) { el = cardEl(id, uid); this.els.set(uid, el); }
    el.className = el.className.split(' ').filter((c) => c === 'card' || c.startsWith('k-')).join(' ');
    return el;
  }

  update(view) {
    const prev = this.view;
    this.view = view;
    const evs = view.events.filter((e) => e.id > this.lastSeq);
    this.lastSeq = view.seq;
    const before = snapshotRects(document.body);
    const origins = {}; const flipIn = new Set();
    this.render(origins, flipIn, evs, prev);
    this.fit();
    flip(document.body, before, { origins, flipIn });
    // 사라진 카드 → 유령
    for (const [uid, { r, el }] of before) {
      if (el.isConnected && this.root.contains(el)) continue;
      const ev = evs.slice().reverse().find((e) => e.uid === uid);
      if (ev?.t === 'sell') ghost(el, r, this.$('#st-coins'));
      else if (ev?.t === 'scrap') ghost(el, r, null, 'dissolve');
      else if (ev?.t === 'marketMove') ghost(el, r, this.$('#g-gdeck'));
      else {
        const owner = view.players.findIndex((p) => p.discard.includes(uid));
        const target = owner === this.viewer() ? this.$('#my-discard') : this.$(`.pchip[data-seat="${owner}"]`);
        ghost(el, r, target);
      }
    }
    this.playEvents(evs, prev);
    this.ctrl.afterRender?.(this);
  }

  // ---------- 그리기 ----------
  render(origins, flipIn, evs, prev) {
    const v = this.view, $ = this.$;
    const me = this.viewer();
    const actor = v.current;
    const t = v.turn || {};
    const myTurn = this.isMyTurn();
    const need = E.legendsToEnd(v.players.length);
    $('#g-round').textContent = v.round;
    $('#g-goal').innerHTML = v.solo ? '연습 모드' : `${ic('legend')} 전설 <b>${need}</b>장 → 종료${v.endTriggered ? ' <em class="last">마지막 라운드</em>' : ''}`;

    // 플레이어
    const pw = $('#g-players');
    const chips = v.players.map((p, i) => {
      let chip = pw.querySelector(`.pchip[data-seat="${i}"]`);
      if (!chip) { chip = document.createElement('div'); chip.className = 'pchip'; chip.dataset.seat = i; chip.innerHTML = `<div class="av"></div><div class="pi"><div class="nm"></div><div class="sub"></div></div><div class="legs"></div>`; }
      chip.classList.toggle('turn', i === actor && !v.gameOver);
      chip.classList.toggle('me', i === me);
      const pres = this.ctrl.presence?.(i);
      chip.classList.toggle('offline', pres === false);
      chip.querySelector('.av').textContent = p.ai ? 'AI' : (p.name || '?').slice(0, 1);
      chip.querySelector('.av').style.setProperty('--h', (i * 83 + 190) % 360);
      chip.querySelector('.nm').innerHTML = `${esc(p.name)}${i === me ? ' <small>(나)</small>' : ''}${i === v.startPlayer ? ' <small class="first" title="선 플레이어">선</small>' : ''}`;
      chip.querySelector('.sub').textContent = `덱 ${p.deckCount} · 손 ${p.handCount} · 버림 ${p.discard.length}`;
      const legs = chip.querySelector('.legs');
      legs.replaceChildren(...p.legends.map((u) => { const el = this.getEl(u); el.classList.add('mini'); return el; }));
      if (!p.legends.length) legs.innerHTML = `<span class="nolegs">${ic('legend')}0</span>`;
      return chip;
    });
    pw.replaceChildren(...chips);

    // 전설
    const lr = $('#g-legend-row');
    const lslots = v.legends.faceUp.map((u, slot) => {
      const box = document.createElement('div'); box.className = 'slot legend-slot'; box.dataset.slot = slot;
      if (u) {
        const el = this.getEl(u); el.classList.add('md');
        if (myTurn && v.phase === 'catch') { const ok = E.legendCheck(v, slot).ok; el.classList.toggle('can', ok); el.classList.toggle('dim', !ok); }
        box.appendChild(el);
      } else box.innerHTML = '<div class="empty">비어 있음</div>';
      return box;
    });
    const ld = document.createElement('div'); ld.className = 'slot deck-slot'; ld.id = 'g-legend-deck';
    ld.appendChild(backEl('legend', v.legends.deckCount, 'md'));
    lr.replaceChildren(...lslots, ld);
    for (const e of evs) if (e.t === 'legend' && e.next) { origins[e.next] = ld; flipIn.add(e.next); }

    // 해역
    const oc = $('#g-ocean');
    const showDepth = v.phase !== 'play' || t.depth > 0;
    const deepest = E.deepestZone(t.depth || 0);
    const cols = v.zones.map((z, i) => {
      const zd = zoneOf(i);
      let col = oc.querySelector(`.zone-col[data-z="${i}"]`);
      if (!col) {
        col = document.createElement('div'); col.className = 'zone-col'; col.dataset.z = i;
        col.innerHTML = `<div class="zone-head" style="--zc:${zd.color}"><img src="assets/art/${zd.id}.webp" alt=""><span class="zn">${zd.name}</span><span class="zdp">${ic('depth')}${zd.depth}</span></div><div class="zone-slot"></div><div class="zone-cnt"></div>`;
      }
      const reach = (t.depth || 0) >= zd.depth;
      col.classList.toggle('reach', showDepth && reach);
      col.classList.toggle('dark', showDepth && !reach);
      col.classList.toggle('deepest', showDepth && i === deepest);
      const slot = col.querySelector('.zone-slot');
      if (z.top) {
        const el = this.getEl(z.top); el.classList.add('md');
        if (myTurn && v.phase === 'catch') { const ok = E.catchCheck(v, i).ok; el.classList.toggle('can', ok); el.classList.toggle('dim', !ok); }
        slot.replaceChildren(el);
      } else slot.innerHTML = '<div class="empty depleted">소진</div>';
      col.querySelector('.zone-cnt').textContent = z.count ? `남은 ${z.count}장` : '없음';
      return col;
    });
    oc.replaceChildren(...cols);
    for (const e of evs) if (e.t === 'reveal') origins[e.uid] = oc.querySelector(`.zone-col[data-z="${e.zone}"] .zone-cnt`);

    // 시장
    const bw = $('#g-basic');
    bw.replaceChildren(...Object.entries(v.basic).map(([id, b]) => {
      const box = document.createElement('div'); box.className = 'slot basic-slot'; box.dataset.basic = id;
      if (b.top) {
        const el = this.getEl(b.top); el.classList.add('sm');
        if (myTurn && v.phase === 'buy') { const ok = E.buyCheck(v, 'basic', id).ok; el.classList.toggle('can', ok); el.classList.toggle('dim', !ok); }
        box.appendChild(el);
      } else box.innerHTML = '<div class="empty">품절</div>';
      box.insertAdjacentHTML('beforeend', `<span class="cnt">${b.count}</span>`);
      return box;
    }));
    const mw = $('#g-mkt');
    mw.replaceChildren(...v.market.map((u, i) => {
      const box = document.createElement('div'); box.className = 'slot mkt-slot'; box.dataset.mkt = i;
      if (u) {
        const el = this.getEl(u); el.classList.add('sm');
        if (myTurn && v.phase === 'buy') { const ok = E.buyCheck(v, 'market', i).ok; el.classList.toggle('can', ok); el.classList.toggle('dim', !ok); }
        box.appendChild(el);
      } else box.innerHTML = '<div class="empty"></div>';
      return box;
    }));
    const gd = $('#g-gdeck'); gd.replaceChildren(backEl('catch', v.gearDeckCount, 'sm'));
    v.market.forEach((u) => { if (u && prev && !prev.market.includes(u)) origins[u] = gd; });
    Object.values(v.basic).forEach((b) => { if (b.top && prev && !Object.values(prev.basic).some((x) => x.top === b.top)) origins[b.top] = bw; });

    // 트레이: 행동 중인 플레이어
    const ap = v.players[actor];
    $('#g-actor').innerHTML = v.gameOver ? '게임 종료' : `<b>${esc(ap.name)}</b>${actor === me ? '의 차례 (나)' : '의 차례'}`;
    this.setStat('#st-depth', t.depth || 0); this.setStat('#st-line', t.line || 0); this.setStat('#st-coins', t.coins || 0);
    const badges = [];
    if (t.icebox) badges.push(`<span class="bdg" title="아이스박스">아이스박스 ×${t.icebox}</span>`);
    if (t.nets) badges.push(`<span class="bdg" title="그물">그물 ${t.nets - t.netUsed}/${t.nets}</span>`);
    $('#st-badges').innerHTML = badges.join('');
    // 손패 줄: 내 차례면 [손패 | 낸 카드], 남의 차례면 그 사람이 낸 카드
    for (const e of evs) if (e.t === 'play' && e.p !== me) origins[e.uid] = pw.querySelector(`.pchip[data-seat="${e.p}"]`);
    const hand = $('#g-hand');
    const mine = me >= 0 ? v.players[me] : null;
    const covered = this.coverSeat !== null;
    const row = [];
    const showMine = mine && mine.hand && !covered && actor === me && !v.gameOver;
    if (showMine) for (const u of mine.hand) { const el = this.getEl(u); el.classList.add('hd'); if (myTurn && v.phase === 'play') el.classList.add('can'); row.push(el); }
    if (!covered) {
      if (row.length && ap.play.length) { const sep = document.createElement('div'); sep.className = 'hsep'; row.push(sep); }
      for (const u of ap.play) {
        const el = this.getEl(u); el.classList.add('hd', 'played');
        if (myTurn && v.phase === 'buy' && E.scrapCheck(v, u).ok) el.classList.add('can-scrap');
        row.push(el);
      }
    }
    if (!row.length) { const d = document.createElement('div'); d.className = 'empty-line'; d.textContent = v.gameOver ? '' : actor === me ? '' : '낸 카드가 여기에 놓입니다'; row.push(d); }
    hand.replaceChildren(...row);
    hand.style.setProperty('--n', row.length);
    this.handCount = row.length;
    if (mine) {
      $('#my-deck').replaceChildren(backEl('catch', mine.deckCount, 'pile-card'));
      $('#my-deck').insertAdjacentHTML('beforeend', `<span class="pl">${actor !== me && mine.hand?.length ? `덱 · <b class="peek">손 ${mine.hand.length}</b>` : '덱'}</span>`);
      const dt = mine.discard[mine.discard.length - 1];
      const dw = $('#my-discard');
      if (dt) { const el = this.getEl(dt); el.classList.add('pile-card'); dw.replaceChildren(el); } else dw.innerHTML = '<div class="card pile-card empty"></div>';
      dw.insertAdjacentHTML('beforeend', `<span class="pl">버림 ${mine.discard.length}</span>`);
      // 새로 손에 들어온 카드는 덱에서
      if (prev && prev.players[me]?.hand) for (const u of mine.hand) if (!prev.players[me].hand.includes(u) && !prev.players[me].play.includes(u)) origins[u] = $('#my-deck');
    }

    // 단계
    const phIdx = { play: 0, catch: 2, buy: 3, over: 4 }[v.phase] ?? 0;
    this.root.querySelectorAll('.ph').forEach((el, i) => {
      el.classList.toggle('on', !v.gameOver && i === phIdx);
      el.classList.toggle('done', !v.gameOver && (i < phIdx || (i === 1 && v.phase !== 'play')));
    });
    this.renderHint();
    this.renderActions();
    this.renderCover();
  }

  setStat(sel, val) {
    const el = this.$(sel).querySelector('b');
    const old = +el.textContent;
    el.textContent = val;
    if (val !== old && this.view.seq > 1) glowOnce(this.$(sel), 'bump', 500);
  }

  // ---------- 안내 ----------
  summary() {
    const v = this.view, t = v.turn;
    const zones = getZones().filter((z) => t.depth >= z.depth);
    const catchable = [0, 1, 2, 3, 4].filter((z) => E.catchCheck(v, z).ok).length;
    const legendOk = v.legends.faceUp.filter((u, i) => u && E.legendCheck(v, i).ok).length;
    return { zones, catchable, legendOk };
  }
  renderHint() {
    const v = this.view, t = v.turn, h = this.$('#g-hint');
    const me = this.viewer();
    let html = '';
    if (v.gameOver) html = '게임이 끝났습니다.';
    else if (!this.isMyTurn()) {
      const ap = v.players[v.current];
      html = this.ctrl.waitingText?.(v) || `<b>${esc(ap.name)}</b>의 차례를 기다리는 중…${me >= 0 ? ' 다음 내 손패를 미리 볼 수 있어요.' : ''}`;
    } else {
      const zname = zoneOf(E.deepestZone(t.depth)).name;
      const mine = v.players[me];
      if (v.phase === 'play') {
        html = mine.hand.length
          ? `손의 카드를 눌러 내세요 (<b>${mine.hand.length}장</b> 남음). ${t.depth ? `현재 깊이 <b>${t.depth}</b> → <b>${zname}</b>까지.` : ''}`
          : `현재 깊이 <b>${t.depth}</b>입니다. <b>${zname}</b>까지 잠수할 수 있어요. <b>잠수하기</b>를 누르세요.`;
      } else if (v.phase === 'catch') {
        const s = this.summary();
        const slots = (t.mainUsed ? 0 : 1) + (t.nets - t.netUsed);
        if (s.legendOk) html = `<b>전설을 잡을 수 있어요!</b> 빛나는 전설 카드를 누르세요.`;
        else if (s.catchable) html = `잡을 수 있는 생물 <b>${s.catchable}</b>마리 (빛나는 카드). 카드를 눌러 팔거나 미끼로 보관하세요.${t.nets ? ` 남은 잡기 ${slots}번.` : ''}`;
        else html = t.caught.length ? '더 잡을 수 있는 생물이 없습니다. <b>구매 단계로</b> 넘어가세요.' : `줄 힘 ${t.line}(으)로 잡을 수 있는 생물이 없어요. 어두운 카드를 누르면 이유를 볼 수 있어요.`;
      } else if (v.phase === 'buy') {
        const affordable = this.affordable().length;
        if (t.bought.length && !t.scrapped && v.players[me].play.some((u) => E.scrapCheck(v, u).ok)) html = `이번 턴에 낸 <b>시작 카드</b>를 눌러 게임에서 제거할 수 있어요. (선택)`;
        else if (affordable) html = `코인 <b>${t.coins}</b>개로 살 수 있는 장비 <b>${affordable}</b>종 (빛나는 카드).`;
        else html = t.coins ? `코인 ${t.coins}개로는 살 수 있는 장비가 없어요. 남은 코인은 사라집니다.` : '살 수 있는 장비가 없어요. <b>턴 종료</b>를 누르세요.';
      }
    }
    // 요약 줄
    let sum = '';
    if (!v.gameOver && v.phase !== 'play' && this.isMyTurn()) {
      const s = this.summary();
      sum = `<div class="sum">닿는 해역: ${s.zones[0].name}~${s.zones[s.zones.length - 1].name} · 잡을 수 있는 생물 ${s.catchable} · 전설 ${s.legendOk} · 살 수 있는 장비 ${v.phase === 'buy' ? this.affordable().length : '-'}</div>`;
    }
    h.innerHTML = html + sum;
  }
  affordable() {
    const v = this.view; const out = [];
    for (const id of Object.keys(v.basic)) if (E.buyCheck(v, 'basic', id).ok) out.push(id);
    v.market.forEach((u, i) => { if (u && E.buyCheck(v, 'market', i).ok) out.push(u); });
    return out;
  }

  renderActions() {
    const v = this.view, a = this.$('#g-actions');
    const my = this.isMyTurn();
    const mine = v.players[this.viewer()];
    const btn = (act, label, cls = '', dis = false) => `<button class="btn ${cls}" data-act="${act}" ${dis ? 'disabled' : ''}>${label}</button>`;
    let html = '';
    if (v.gameOver) html = btn('result', '결과 보기', 'primary') + btn('exit', '나가기');
    else if (!my) html = `<div class="wait-dots"><span></span><span></span><span></span></div>`;
    else if (v.phase === 'play') {
      html = mine.hand.length ? btn('playAll', '모두 내기', 'primary') + btn('dive', '잠수하기', '', true)
        : btn('dive', `잠수하기 ${ic('depth')}${v.turn.depth}`, 'primary pulse');
    } else if (v.phase === 'catch') {
      const s = this.summary();
      html = btn('endCatch', s.catchable || s.legendOk ? '잡지 않고 구매로' : '구매 단계로 →', s.catchable || s.legendOk ? '' : 'primary');
    } else if (v.phase === 'buy') {
      html = btn('endTurn', '턴 종료', this.affordable().length ? '' : 'primary');
    }
    a.innerHTML = html;
  }

  renderCover() {
    const c = this.$('#g-cover');
    if (this.coverSeat === null) { c.classList.add('hidden'); return; }
    const p = this.view.players[this.coverSeat];
    c.classList.remove('hidden');
    c.innerHTML = `<div class="cover-box"><div class="logo-sm">THE DEEP</div><p><b>${esc(p.name)}</b>의 차례입니다.</p><p class="muted">다른 사람은 화면을 보지 마세요.</p><button class="btn primary" data-act="uncover">준비됐어요</button></div>`;
  }
  setCover(seat) { this.coverSeat = seat; if (this.view) this.update(this.view); }

  // ---------- 이벤트 효과 ----------
  playEvents(evs) {
    const me = this.viewer();
    for (const e of evs) {
      switch (e.t) {
        case 'play': sfx('play'); if (e.gives?.coins) setTimeout(() => sfx('coin', { gain: 0.6 }), 120); break;
        case 'draw': sfx('draw'); break;
        case 'dive': sfx('dive'); this.diveFx(e.depth); break;
        case 'sell': sfx('catch'); setTimeout(() => sfx('coin'), 380); popText(this.$('#st-coins'), `+${e.coins}`, 'coin'); break;
        case 'bait': sfx('catch'); popText(e.p === me ? this.$('#my-discard') : this.$('#g-hand'), '미끼 보관', 'bait'); break;
        case 'reveal': setTimeout(() => sfx('discover', { gain: 0.6 }), 250); break;
        case 'zoneEmpty': { const col = this.$(`.zone-col[data-z="${e.zone}"]`); glowOnce(col, 'emptied', 1400); toast(`${zoneOf(e.zone).name}의 생물이 모두 사라졌습니다.`); break; }
        case 'legend': {
          sfx('legend');
          const chip = this.$(`.pchip[data-seat="${e.p}"]`);
          setTimeout(() => { const el = this.els.get(e.uid); glowOnce(el, 'legend-glow', 2200); glowOnce(chip, 'chip-glow', 2200); }, 60);
          toast(`${this.view.players[e.p].name}: 전설 「${E.def(this.view.cards[e.uid]).name}」 획득!`, 'gold');
          break;
        }
        case 'buy': sfx('buy'); break;
        case 'scrap': sfx('scrap'); break;
        case 'endTrigger': setTimeout(() => toast(e.reason === 'allLanded' ? '마지막 전설이 잡혔습니다! 이번 라운드가 마지막입니다.' : `${this.view.players[e.p].name}이(가) 종료 조건 달성! 이번 라운드가 마지막입니다.`, 'gold'), 1200); break;
        case 'turn': sfx('turn'); glowOnce(this.$(`.pchip[data-seat="${e.p}"]`), 'chip-turn', 1200); if (e.p === me && this.ctrl.canAct() && !this.view.solo) setTimeout(() => toast('내 차례입니다'), 300); break;
        case 'reshuffle': if (e.p === me) { sfx('shuffle'); toast('덱을 다 써서 버림 더미를 섞었습니다.'); } break;
        case 'endTurn': if (e.p === me) setTimeout(() => sfx('deal'), 250); break;
        case 'gameOver': setTimeout(() => this.showResult(), 900); break;
      }
    }
  }
  diveFx(depth) {
    const oc = this.$('#g-ocean');
    const beam = document.createElement('div'); beam.className = 'dive-beam';
    const z = E.deepestZone(depth);
    beam.style.setProperty('--w', ((z + 1) / 5) * 100 + '%');
    oc.appendChild(beam);
    setTimeout(() => beam.remove(), 1600);
  }

  async showResult() {
    const v = this.view; if (!v.result) return;
    const me = this.viewer();
    const win = v.result.winners.includes(me);
    sfx(me < 0 || win ? 'win' : 'lose');
    const rows = v.players.map((p, i) => ({ p, i, s: v.result.score[i] })).sort((a, b) => b.s.legends - a.s.legends || b.s.deepest - a.s.deepest);
    const html = `<div class="result ${win ? 'win' : ''}"><div class="logo-sm">THE DEEP</div>
      <h2>${v.result.winners.length > 1 ? '공동 승리!' : `${esc(v.players[v.result.winners[0]].name)} 승리!`}</h2>
      <p class="muted">${win ? '심해의 전설을 손에 넣었습니다.' : me >= 0 ? '다음 잠수에서는 더 깊이…' : ''}</p>
      <table class="rt"><tr><th>플레이어</th><th>전설</th><th>가장 깊은 전설</th></tr>
      ${rows.map(({ p, i, s }) => `<tr class="${v.result.winners.includes(i) ? 'w' : ''}"><td>${esc(p.name)}</td><td>${s.legends}</td><td>${s.deepest >= 0 ? zoneOf(s.deepest).name : '-'}</td></tr>`).join('')}</table>
      <div class="rlegs">${v.players.map((p) => p.legends.map((u) => `<img src="assets/art/${v.cards[u]}.webp" alt="" title="${E.def(v.cards[u]).name}">`).join('')).join('')}</div>
      <p class="muted small">동점이면 가장 깊은 해역의 전설을 가진 사람이 이기고, 그래도 같으면 함께 승리합니다.</p></div>`;
    this.ctrl.onGameOver?.(v);
    const r = await openModal({ html, buttons: [{ label: '보드 보기', value: 'stay' }, { label: '나가기', value: 'exit', cls: 'primary' }] });
    if (r === 'exit') this.ctrl.exit();
  }

  // ---------- 입력 ----------
  async send(action) {
    const gate = this.ctrl.gate?.(action);
    if (gate) { sfx('error'); toast(gate); return false; }
    const r = await this.ctrl.send({ ...action, p: this.view.current });
    if (r && r.error) { sfx('error'); toast(r.error, 'err'); return false; }
    return true;
  }

  async onClick(e) {
    const v = this.view; if (!v) return;
    const help = e.target.closest('[data-help]');
    if (help) { e.stopPropagation(); return this.showHelp(help.dataset.help); }
    const ui = e.target.closest('[data-ui]');
    if (ui) { sfx('click'); return this.ctrl.ui?.(ui.dataset.ui); }
    const actBtn = e.target.closest('[data-act]');
    if (actBtn && !actBtn.disabled) { sfx('click'); return this.onAction(actBtn.dataset.act); }
    if (e.target.closest('#my-deck')) return this.peekHand();
    const card = e.target.closest('.card[data-uid]');
    if (!card) return;
    const uid = card.dataset.uid;
    const my = this.isMyTurn();
    const mine = v.players[this.viewer()];
    // 손패: 내기
    if (my && v.phase === 'play' && mine?.hand?.includes(uid)) { sfx('select'); return this.send({ type: 'play', uid }); }
    // 해역 생물
    const zcol = card.closest('.zone-col');
    if (zcol) return this.onZone(+zcol.dataset.z, uid);
    const ls = card.closest('.legend-slot');
    if (ls) return this.onLegend(+ls.dataset.slot, uid);
    const bs = card.closest('.basic-slot');
    if (bs) return this.onBuy('basic', bs.dataset.basic, uid);
    const ms = card.closest('.mkt-slot');
    if (ms) return this.onBuy('market', +ms.dataset.mkt, uid);
    if (my && v.phase === 'buy' && card.classList.contains('can-scrap')) return this.onScrap(uid);
    this.preview(v.cards[uid]);
  }

  async onAction(act) {
    const v = this.view;
    if (act === 'uncover') { this.coverSeat = null; this.ctrl.uncovered?.(); return this.update(this.view); }
    if (act === 'exit') return this.ctrl.exit();
    if (act === 'result') return this.showResult();
    if (act === 'playAll') { return this.send({ type: 'playAll' }); }
    if (act === 'dive') return this.send({ type: 'dive' });
    if (act === 'endCatch') {
      const s = this.summary();
      if ((s.catchable || s.legendOk) && !v.turn.caught.length) {
        const ok = await confirmBox(`<p>아직 잡을 수 있는 ${s.legendOk ? '<b>전설</b>' : '생물'}이 있어요.<br>잡지 않고 구매 단계로 넘어갈까요?</p>`, '넘어가기');
        if (!ok) return;
      }
      return this.send({ type: 'endCatch' });
    }
    if (act === 'endTurn') {
      const t = v.turn;
      const scrapAvail = t.bought.length && !t.scrapped && v.players[this.viewer()].play.some((u) => E.scrapCheck(v, u).ok);
      const msgs = [];
      if (t.coins > 0 && this.affordable().length) msgs.push(`코인 <b>${t.coins}</b>개가 남았어요. 쓰지 않으면 사라집니다.`);
      if (scrapAvail && this.opts.remindScrap !== false) msgs.push('시작 카드 1장을 제거할 수 있어요(선택).');
      if (msgs.length) { const ok = await confirmBox(`<p>${msgs.join('<br>')}</p><p>턴을 끝낼까요?</p>`, '턴 종료'); if (!ok) return; }
      return this.send({ type: 'endTurn' });
    }
  }

  async onZone(z, uid) {
    const v = this.view;
    const d = this.defOf(uid);
    if (!(this.isMyTurn() && v.phase === 'catch')) return this.preview(d.id, this.isMyTurn() && v.phase === 'play' ? '잠수한 뒤 잡기 단계에서 잡을 수 있어요.' : '');
    const chk = E.catchCheck(v, z);
    if (!chk.ok) return this.preview(d.id, chk.reason);
    const sell = d.value + v.turn.icebox;
    const r = await openModal({
      html: bigCardHTML(d.id) + `<p class="m-q">${d.name}을(를) 잡았습니다! ${chk.slot === 'net' ? '<span class="tag">그물 추가 잡기</span>' : ''}</p>`,
      cls: 'card-modal',
      buttons: [
        { label: '취소', value: null },
        { label: d.bait ? `미끼로 보관<br><small>${baitText(d.bait)}</small>` : '미끼 불가', value: 'bait', disabled: !d.bait },
        { label: `팔기<br><small>코인 +${sell}</small>`, value: 'sell', cls: 'primary' },
      ],
    });
    if (r) this.send({ type: 'catch', zone: z, mode: r });
  }
  async onLegend(slot, uid) {
    const v = this.view; const d = this.defOf(uid);
    if (!(this.isMyTurn() && v.phase === 'catch')) return this.preview(d.id);
    const chk = E.legendCheck(v, slot);
    if (!chk.ok) return this.preview(d.id, chk.reason);
    const r = await openModal({ html: bigCardHTML(d.id) + `<p class="m-q">전설 <b>${d.name}</b>을(를) 잡을까요?</p>`, cls: 'card-modal',
      buttons: [{ label: '취소', value: null }, { label: '전설 잡기', value: 'go', cls: 'primary gold' }] });
    if (r) this.send({ type: 'legend', slot });
  }
  async onBuy(source, key, uid) {
    const v = this.view; const d = this.defOf(uid);
    if (!(this.isMyTurn() && v.phase === 'buy')) return this.preview(d.id, this.isMyTurn() ? '구매 단계에서 살 수 있어요.' : '');
    const chk = E.buyCheck(v, source, key);
    if (!chk.ok) return this.preview(d.id, chk.reason);
    if (settings.confirmBuy) {
      const r = await openModal({ html: bigCardHTML(d.id) + `<p class="m-q">코인 ${d.cost}개로 구매할까요? (남는 코인 ${v.turn.coins - d.cost})</p>`, cls: 'card-modal',
        buttons: [{ label: '취소', value: null }, { label: `구매 ${ic('coin')}${d.cost}`, value: 'buy', cls: 'primary' }] });
      if (!r) return;
    }
    const ok = await this.send(source === 'basic' ? { type: 'buy', source, id: key } : { type: 'buy', source, index: key });
    if (ok && this.view.turn.bought.length === 1 && !this.view.turn.scrapped) setTimeout(() => toast('이번 턴에 낸 시작 카드 1장을 제거할 수 있어요.'), 500);
  }
  async onScrap(uid) {
    const d = this.defOf(uid);
    const ok = await confirmBox(`<p><b>${d.name}</b>을(를) 게임에서 <b>제거</b>할까요?<br><span class="muted">제거한 카드는 다시 쓰지 않아요. 덱이 얇아져 좋은 카드를 더 자주 뽑게 됩니다.</span></p>`, '제거');
    if (ok) this.send({ type: 'scrap', uid });
  }

  peekHand() {
    const me = this.viewer(); const p = this.view.players[me];
    if (!p?.hand?.length || this.coverSeat !== null) return;
    const html = `<h3>다음 차례 내 손패</h3><div class="peek-row">${p.hand.map((u) => `<div class="card k-${E.def(this.view.cards[u]).type} md" data-def="${this.view.cards[u]}">${cardInner(E.def(this.view.cards[u]))}</div>`).join('')}</div><p class="muted small">덱 ${p.deckCount}장 · 버림 ${p.discard.length}장</p>`;
    openModal({ html, buttons: [{ label: '닫기', value: null, cls: 'primary' }] });
  }

  // 휴대폰 한 화면에 모두 들어가도록 카드 크기를 화면 높이에 맞춰 계산
  fit() {
    const g = this.root.querySelector('.game'); if (!g || !this.view) return;
    if ((window.visualViewport?.scale || 1) > 1.01 || document.documentElement.classList.contains('pinching')) return; // 확대 중에는 그대로
    const W = g.clientWidth, H = g.clientHeight;
    // 같은 조건이면 다시 계산하지 않음
    const key = [W, H, this.handCount, this.root.querySelector('.coach')?.offsetHeight || 0, this.$('#g-hint').offsetHeight, this.$('#g-actions').offsetHeight, this.coverSeat].join('|');
    if (key === this.fitKey && !this.fitDirty) return;
    this.fitKey = key; this.fitDirty = false;
    if (document.documentElement.clientWidth >= 900) { g.classList.remove('tight', 'tiny'); ['--cw-md', '--cw-hd', '--cw-sm', '--cw-lg', '--cw-pile'].forEach((k) => g.style.removeProperty(k)); return; }
    const board = this.$('#g-board'), me = g.querySelector('.g-me');
    if (!H || !W) return;
    const n = Math.max(5, this.handCount || 5);
    const set = (u) => {
      const md = Math.min(u, (W - 26) / 5.3);
      const hd = Math.min(u * 0.9, (W - 112 - (n - 1) * 3) / n);
      const sm = Math.min(u * 0.66, (W - 44) / 8.4);
      g.style.setProperty('--cw-md', md.toFixed(1) + 'px');
      g.style.setProperty('--cw-lg', Math.min(md * 0.86, (W - 40) / 4.6).toFixed(1) + 'px');
      g.style.setProperty('--cw-hd', Math.max(30, hd).toFixed(1) + 'px');
      g.style.setProperty('--cw-sm', sm.toFixed(1) + 'px');
      g.style.setProperty('--cw-pile', Math.max(28, Math.min(40, u * 0.6)).toFixed(1) + 'px');
      g.classList.toggle('tight', md < 62);
      g.classList.toggle('tiny', H < 640);
    };
    // 이분 탐색: 보드가 넘치지 않는 가장 큰 카드 크기
    let lo = 30, hi = 96;
    for (let i = 0; i < 9; i++) {
      const mid = (lo + hi) / 2; set(mid);
      const over = board.scrollHeight - board.clientHeight > 1 || g.scrollHeight - H > 1 || me.scrollHeight - me.clientHeight > 1
        || [...g.querySelectorAll('.g-ocean, .g-market .row, .g-legends .row')].some((el) => el.scrollWidth - el.clientWidth > 1);
      if (over) hi = mid; else lo = mid;
    }
    set(lo);
  }

  preview(defId, reason = '') {
    sfx('select');
    const html = bigCardHTML(defId) + (reason ? `<p class="m-reason">${reason}</p>` : '');
    const wrap = openModal({ html, cls: 'card-modal', buttons: [{ label: '원본 카드', value: 'orig' }, { label: '닫기', value: null, cls: 'primary' }] });
    wrap.then((r) => { if (r === 'orig') openModal({ html: `<img class="orig-full" src="assets/full/${defId}.webp" alt="원본 카드">`, cls: 'card-modal' }); });
  }

  showHelp(key) {
    sfx('click');
    let html;
    if (key.startsWith('ph-')) { const p = PHASES.find((x) => 'ph-' + x.k === key); html = `<h3>${p.ko} <small>${p.n}</small></h3><p>${p.help}</p>`; }
    else if (key === 'legend') html = `<h3>전설</h3><p>전설은 해역 깊이와 줄 힘을 <b>둘 다</b> 만족해야 잡을 수 있어요. 잡기 단계의 한 번의 잡기로 잡으며, 그물의 추가 잡기로는 잡을 수 없습니다. 전설이 잡히면 뒷면 더미에서 새 전설이 공개됩니다.</p><p>2인은 3장, 3·4인은 2장을 먼저 모은 사람이 나오면 그 라운드를 마저 끝내고 게임이 끝나요.</p>`;
    else if (key === 'market') html = `<h3>장비 시장</h3><p>왼쪽 두 더미(납추·튼튼한 줄)는 항상 살 수 있는 <b>기본 장비</b>입니다. 오른쪽 5장은 <b>특수 장비 시장</b>이에요. 매 턴이 끝날 때 맨 왼쪽 장비가 장비 덱 아래로 가고, 새 장비가 오른쪽에 채워집니다.</p>`;
    openModal({ html, buttons: [{ label: '알겠어요', value: null, cls: 'primary' }] });
  }
}

function getZones() { return E.getData().zones; }
export function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
