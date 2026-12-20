/* FISHING LEGEND — 사용자 인터페이스 (메뉴·패널·HUD·모달) */
FL.UI = (function () {
  const D = FL.DATA, P = FL.Pix;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const fmt = n => FL.Eco.fmt(n), fmtW = w => FL.Eco.fmtW(w);
  const icon = n => `<img class="pix" src="${P.iconURL(n)}" alt="">`;
  const rarTag = r => `<span class="tag" style="background:${D.RARITY[r].color}">${D.RARITY[r].name}</span>`;
  const rarName = (r, t) => `<span class="rar" style="color:${D.RARITY[r].color}">${t}</span>`;
  let cur = 'title', root, sub = {};

  const SCREENS = ['title', 'hub', 'map', 'fish', 'equip', 'shop', 'dex', 'quest', 'ach', 'tour', 'boat', 'rank', 'settings', 'saves'];
  function init() {
    root = $('#screens');
    root.innerHTML = SCREENS.map(s => `<div class="scr" id="scr-${s}"></div>`).join('');
    buildFish();
    root.addEventListener('click', onClick);
    $('#modal').addEventListener('click', onClick);
  }
  function show(name, arg) {
    FL.Audio.init();
    const prev = cur; cur = name;
    $$('.scr').forEach(e => e.classList.remove('on'));
    const el = $('#scr-' + name);
    if (name !== 'fish') render(name, arg);
    el.classList.add('on');
    $('#dim').style.opacity = name === 'fish' ? 0 : name === 'title' ? 0.25 : 1;
    $('#app').classList.toggle('fishing', name === 'fish');
    if (name === 'fish') FL.Main.enterFishing();
    else if (prev === 'fish') FL.Main.leaveFishing();
    if (name === 'title') FL.Audio.playMusic('title');
    if (name !== 'fish' && name !== 'title') setTimeout(flushUnlocks, 350);
  }
  function refresh() { if (cur !== 'fish' && cur !== 'title') render(cur); }
  function render(name, arg) {
    const el = $('#scr-' + name);
    const fn = R[name]; if (!fn) return;
    const st = el.querySelector('.scroll'); const top = st ? st.scrollTop : 0;
    el.innerHTML = fn(arg);
    const st2 = el.querySelector('.scroll'); if (st2 && arg === undefined) st2.scrollTop = top;
    if (name === 'map') drawMapThumbs();
  }
  function topbar() {
    const s = FL.S;
    return `<div class="topbar">
      <div class="chip">Lv.${s.level}</div>
      <div class="chip grow">${icon(timeIcon())}<span class="ell">${FL.World.clock()} · ${D.WEATHERS[FL.World.weather(s.region)].name} ${FL.World.climate(s.region).temp}°C</span></div>
      <div class="chip">${icon('coin')}<span class="g gold-v">${fmt(s.gold)}</span></div></div>`;
  }
  function timeIcon() { const w = FL.World.weather(FL.S.region); const ic = D.WEATHERS[w].icon; return ic === 'sun' && FL.World.slot() === 'night' ? 'moon' : ic; }
  function panel(title, body, opts) {
    opts = opts || {};
    return `<div class="phead"><button class="btn" data-act="back"><i class="tri"></i>뒤로</button><span class="sp"></span><div class="chip">${icon('coin')}<span class="g gold-v">${fmt(FL.S.gold)}</span></div></div>
      <div class="panel-wrap"><div class="frame"><div class="title-tab">${title}</div>${opts.tabs || ''}<div class="scroll">${body}</div>${opts.foot || ''}</div></div>`;
  }

  // ───── 화면 렌더러 ─────
  const R = {
    title() {
      const has = FL.Store.hasSave();
      return `<div class="logo"><div class="l1">FISHING</div><div class="l2">LEGEND</div><div class="sub">THE ULTIMATE FISHING ADVENTURE</div></div>
        <div class="title-menu frame plain" style="padding:16px;background:rgba(8,16,36,.75)">
          ${has ? '<button class="btn gold" data-act="continue">계속하기</button>' : ''}
          <button class="btn" data-act="newgame">새 게임</button>
          ${FL.Store.anySlot() ? '<button class="btn" data-act="go" data-to="saves">불러오기</button>' : ''}
          <button class="btn" data-act="go" data-to="settings">설정</button>
        </div><div class="ver">v${FL.VERSION}</div>`;
    },
    hub() {
      const s = FL.S, r = FL.World.region(s.region), pt = r.points[s.point];
      const need = FL.Coll.xpNeed(s.level);
      const uq = FL.Quest.unclaimed();
      const tiles = [
        ['map', '낚시터 선택', 'map'], ['equip', '장비 창고', 'rod'], ['shop', '상점', 'coin'],
        ['dex', '물고기 도감', 'book'], ['quest', '퀘스트', 'scroll', uq], ['ach', '업적', 'star'],
        ['tour', '낚시 대회', 'cup', FL.S.tour.joined ? '참' : 0], ['boat', '배 관리', 'boat'], ['rank', '기록실', 'trophy'],
      ];
      return `${topbar()}
        <div class="hub-head frame plain"><div class="lv">Lv<b>${s.level}</b></div>
          <div style="flex:1;min-width:0"><div class="row"><b>낚시꾼</b><span class="sp"></span><span class="muted">${FL.World.season()} · ${s.day}일차</span></div>
          <div class="bar" style="margin:6px 0 4px"><i style="width:${Math.min(100, s.xp / need * 100)}%"></i></div>
          <div class="row muted"><span>경험치 ${fmt(s.xp)} / ${fmt(need)}</span><span class="sp"></span><span>도감 ${FL.Coll.discoveredCount()}/${D.FISH_LIST.length}</span></div></div></div>
        <div class="hub-region frame"><div class="title-tab">현재 낚시터</div>
          <h3>${r.name}</h3><p>${pt.name} · 최대 수심 ${pt.depth}m · 체감 ${chalTag(r)}</p>${goalLine(r)}
          <button class="btn gold" style="width:80%;font-size:20px;min-height:56px" data-act="fish">낚시 시작</button></div>
        <div class="hub-grid">${tiles.map(t => `<button class="btn tile" data-act="go" data-to="${t[0]}">${icon(t[2])}${t[1]}${t[3] ? `<span class="badge">${t[3]}</span>` : ''}</button>`).join('')}</div>
        <div style="display:flex;gap:10px;padding:0 12px"><button class="btn small" style="flex:1" data-act="go" data-to="shop" data-tab="sell">${''}어망 (${s.box.length}/${FL.Eco.boxCap()})</button><button class="btn small" style="flex:1" data-act="go" data-to="saves">저장 슬롯</button><button class="btn small" style="flex:1" data-act="go" data-to="settings">설정</button><button class="btn small" style="flex:1" data-act="totitle">타이틀</button></div>`;
    },
    map() {
      const s = FL.S;
      const body = D.REGIONS.map((r, i) => {
        const ok = s.unlocked[r.id]; const us = FL.World.unlockStatus(r);
        const pts = r.points.map((p, pi) => {
          const av = s.boat >= p.boat; const sel = s.region === r.id && s.point === pi;
          return `<button class="btn ${sel ? 'gold' : ''} ${!ok || !av ? 'off' : ''}" data-act="pickpt" data-r="${r.id}" data-p="${pi}">${p.name} ${p.depth}m${p.boat ? ` · ${av ? '' : '[잠김] '}${D.BOATS[p.boat].name}` : ''}</button>`;
        }).join('');
        return `<div class="card reg-card ${ok ? '' : 'lock'} ${s.region === r.id ? 'hl' : ''}">
          <canvas data-thumb="${r.id}" width="104" height="78"></canvas>
          <div class="info"><div class="row"><h4 style="margin:0">${r.name}</h4><span class="sp"></span><span class="lvtag">Lv.${r.lvl}~</span></div>
          <p>${r.desc}</p>
          ${ok ? (() => { const m = FL.Quest.mastery(r.id), boss = D.FISH[r.boss]; return `<p>체감 ${chalTag(r)} · 목표 ${m.done}/${m.total} · 도감 ${m.found}/${m.fishTotal}</p><p>숨은 대물: <b style="color:${D.RARITY[boss.rarity].color}">${s.dex[boss.id] ? boss.name : '??? (' + D.RARITY[boss.rarity].name + ')'}</b></p>`; })() : `<p style="color:#ff9a8a">[잠김] ${us.reasons.join(' · ')}</p><p>숨은 대물: ??? · ${r.tagline}</p>`}
          <div class="pts">${pts}</div></div></div>`;
      }).join('');
      return panel('낚시터 선택', body);
    },
    equip(arg) {
      const s = FL.S; const slot = sub.eq || 'rod';
      const st = FL.Equip.stats();
      const list = FL.Equip.SLOTS.map(k => `<button class="btn eq-slot ${k === slot ? 'sel' : ''}" data-act="eqsel" data-s="${k}">${icon(k === 'bait' ? 'bait' : k)}${D.EQUIP[k].name}<span class="stars" style="font-size:11px">Lv.${s.equip[k]}</span></button>`).join('');
      const lvl = s.equip[slot], e = D.EQUIP[slot], gr = FL.Equip.grade(lvl);
      const cs = e.stats(lvl), ns = lvl < D.EQUIP_MAX ? e.stats(lvl + 1) : null;
      const chk = FL.Equip.canUpgrade(slot);
      const detail = `<div class="card hl"><div class="row">${icon(slot === 'bait' ? 'bait' : slot)}<div><h4 class="grade-${gr}">${FL.Equip.name(slot, lvl)}</h4><div class="muted">${D.GRADE_NAMES[gr]} 등급 · Lv.${lvl}/${D.EQUIP_MAX}</div></div></div>
          <div class="stars" style="margin:6px 0">${'<i class="pip on"></i>'.repeat(lvl)}${'<i class="pip"></i>'.repeat(D.EQUIP_MAX - lvl)}</div>
          <div class="stat-line"><span>현재</span><span>${e.text(cs)}</span></div>
          ${ns ? `<div class="stat-line"><span>다음</span><b>${e.text(ns)}</b></div>` : '<div class="stat-line"><span>최대 강화 완료</span></div>'}
          ${ns ? `<div class="row" style="margin-top:10px"><div><div class="gold-t">${icon('coin')} ${fmt(FL.Equip.cost(slot, lvl))}</div><div class="muted">${chk.ok ? '강화 가능' : chk.why}</div></div><span class="sp"></span><button class="btn gold ${chk.ok ? '' : 'off'}" data-act="upgrade" data-s="${slot}">업그레이드</button></div>` : ''}
        </div>`;
      const sum = `<div class="card"><h4>종합 능력치</h4>
        <div class="stat-line"><span>줄 파손 한계 × 낚싯대 흡수</span><span>${Math.round(st.limit * st.absorb)}</span></div>
        <div class="stat-line"><span>릴 회수력 / 회수 속도</span><span>${Math.round(st.power)} / ${st.speed.toFixed(1)}m/s</span></div>
        <div class="stat-line"><span>줄 길이 / 초과 버팀</span><span>${st.length}m / ${st.grace.toFixed(2)}초</span></div>
        <div class="stat-line"><span>바늘 안정성 / 느슨함 허용</span><span>×${st.hold.toFixed(2)} / ${st.slack.toFixed(1)}초</span></div>
        <div class="stat-line"><span>희귀 유인 / 입질 보정</span><span>+${Math.round(st.rare * 100)}% / ×${st.bite.toFixed(2)}</span></div>
        <div class="stat-line"><span>타이밍 판정 / 피로 감소</span><span>×${st.focus.toFixed(2)} / ${Math.round(st.fatigue * 100)}%</span></div>
        <p style="margin-top:6px"><b class="gold-t">TIP</b> 대물 위주라면 낚싯줄·낚싯대, 빠른 회수는 릴, 몸부림이 심한 어종은 바늘·낚시복을 우선 강화하세요.</p></div>`;
      return panel('장비 창고', `<div class="eq-list">${list}</div>${detail}${sum}`);
    },
    shop(arg) {
      if (arg && arg.tab) sub.shop = arg.tab;
      const tab = sub.shop || 'bait', s = FL.S;
      const tabs = `<div class="tabs">${[['bait', '미끼'], ['sell', '물고기 판매'], ['gear', '장비·배']].map(t => `<button class="btn ${tab === t[0] ? 'sel' : ''}" data-act="shoptab" data-t="${t[0]}">${t[1]}</button>`).join('')}</div>`;
      let body = '';
      if (tab === 'bait') {
        body = D.BAITS.map(b => `<div class="card ${s.currentBait === b.id ? 'hl' : ''}"><div class="row"><div style="width:34px">${baitIcon(b.id)}</div><div class="sp"><h4>${b.name} <span class="muted">보유 ${b.id === 'worm' ? '무제한' : (s.baits[b.id] || 0)}</span></h4><p>${b.desc}${b.rare ? ` 희귀 유인 +${Math.round(b.rare * 100)}%` : ''}</p></div></div>
          <div class="row" style="margin-top:6px">${b.price ? `<span class="gold-t">${icon('coin')} ${fmt(b.price)} / ${b.pack}개</span>` : '<span class="muted">무료</span>'}<span class="sp"></span>
          ${b.price ? `<button class="btn small" data-act="buybait" data-b="${b.id}" data-n="1">1팩</button><button class="btn small" data-act="buybait" data-b="${b.id}" data-n="5">5팩</button>` : ''}
          <button class="btn small ${s.currentBait === b.id ? 'gold' : ''}" data-act="usebait" data-b="${b.id}">${s.currentBait === b.id ? '사용 중' : '장착'}</button></div></div>`).join('');
      } else if (tab === 'sell') {
        const selSet = sub.sel || (sub.sel = {});
        const box = s.box.slice().sort((a, b) => b.price - a.price);
        const selTotal = box.filter(f => selSet[f.uid]).reduce((a, f) => a + f.price, 0);
        body = `<p class="muted">보관함 ${s.box.length}/${FL.Eco.boxCap()} · 도감 최고 기록 물고기와 잠금 물고기는 판매되지 않습니다.</p>` + (box.length ? box.map(f => fishRow(f, selSet[f.uid])).join('') : '<div class="card"><p>보관 중인 물고기가 없습니다.</p></div>');
        sub.foot = `<div class="mbtns"><button class="btn ${selTotal ? 'gold' : 'off'}" data-act="sellsel">선택 판매 ${selTotal ? fmt(selTotal) + 'G' : ''}</button><button class="btn red" data-act="sellall">전체 판매</button></div>`;
        return panel('상점', body, { tabs, foot: sub.foot });
      } else {
        body = `<div class="card"><h4>장비 업그레이드</h4><p>낚싯대·릴·낚싯줄·바늘·미끼 연구·낚시복을 강화합니다.</p><button class="btn gold" data-act="go" data-to="equip">장비 창고로 이동</button></div>
          <div class="card"><h4>낚싯배</h4><p>현재: ${D.BOATS[s.boat].name}</p>${s.boat < 5 ? `<p>다음: ${D.BOATS[s.boat + 1].name} — ${fmt(D.BOATS[s.boat + 1].price)}G</p>` : ''}<button class="btn gold" data-act="go" data-to="boat">배 관리로 이동</button></div>`;
      }
      return panel('상점', body, { tabs });
    },
    dex() {
      const s = FL.S; const rf = sub.dexR || 'all';
      const tabs = `<div class="tabs">${[['all', '전체']].concat(D.REGIONS.map(r => [r.id, r.name.replace('초보자의 ', '').replace('산속 ', '').replace('해안 ', '').replace('북쪽 ', '').replace('심해 ', '')])).map(t => `<button class="btn ${rf === t[0] ? 'sel' : ''}" data-act="dexr" data-r="${t[0]}" style="flex:none;min-width:44px">${t[1]}</button>`).join('')}</div>`;
      const list = D.FISH_LIST.filter(f => rf === 'all' || f.region === rf);
      const body = `<p class="muted">발견 ${FL.Coll.discoveredCount()} / ${D.FISH_LIST.length}종</p><div class="dex-grid">${list.map(f => { const d = s.dex[f.id]; return `<div class="dex-cell ${d ? 'found' : ''}" data-act="dexinfo" data-f="${f.id}"><img src="${P.fishURL(f, '', Math.min(f.sprite, 48), !d)}"><span>${d ? f.name : '???'}</span><div class="rb" style="background:${d ? D.RARITY[f.rarity].color : '#223'}"></div></div>`; }).join('')}</div>`;
      return panel('물고기 도감', body, { tabs });
    },
    quest() {
      const groups = D.REGIONS.filter(r => FL.S.unlocked[r.id]).map(r => ({ id: r.id, name: r.name, r })).reverse().concat([{ id: 'common', name: '공통 · 수집' }]);
      const body = groups.map(gp => {
        const items = FL.Quest.byRegion(gp.id);
        const m = gp.r ? FL.Quest.mastery(gp.id) : null;
        return `<div class="qhead"><b>${gp.name}</b>${m ? `<span class="muted">목표 ${m.done}/${m.total} · 도감 ${m.found}/${m.fishTotal}</span>` : ''}</div>` + items.map(({ q, s }) => `<div class="card ${s.done && !s.claimed ? 'hl' : ''} ${q.core ? 'core' : ''}" style="${s.claimed ? 'opacity:.55' : ''}">
          <div class="row"><h4>${q.core ? '<span class="tag" style="background:#ffb22e">해금 핵심</span> ' : ''}${s.done ? (s.claimed ? '[완료] ' : '[달성] ') : ''}${q.name}</h4><span class="sp"></span><span class="muted">${FL.Quest.progressText(q)}</span></div>
          <p>${q.desc}</p>${q.tip && !s.done ? `<p class="muted"><b class="gold-t">TIP</b> ${q.tip}</p>` : ''}<div class="bar gold" style="margin:6px 0"><i style="width:${FL.Quest.ratio(q) * 100}%"></i></div>
          <div class="row"><span class="gold-t" style="font-size:13px">보상: ${FL.Quest.rewardText(q)}</span><span class="sp"></span>${s.done && !s.claimed ? `<button class="btn gold small" data-act="claim" data-q="${q.id}">수령</button>` : s.claimed ? '<span class="muted">완료</span>' : ''}</div>
          ${q.core && !s.done ? `<p class="muted">완료하면 다음 낚시터 해금 조건이 충족됩니다.</p>` : ''}</div>`).join('');
      }).join('');
      return panel('퀘스트', body);
    },
    ach() {
      const s = FL.S;
      const body = D.ACHIEVEMENTS.map(a => `<div class="card ${s.achievements[a.id] ? 'hl' : ''}" style="${s.achievements[a.id] ? '' : 'opacity:.6'}"><div class="row">${icon(s.achievements[a.id] ? 'star' : 'lock')}<div class="sp"><h4>${a.name}</h4><p>${a.desc}</p></div><span class="gold-t">${a.gold ? fmt(a.gold) + 'G' : ''}</span></div></div>`).join('');
      return panel(`업적 (${Object.keys(s.achievements).length}/${D.ACHIEVEMENTS.length})`, body);
    },
    tour() {
      const s = FL.S, st = FL.Tour.standings(), c = st.c;
      const remain = Math.max(0, Math.round((1 - c.progress) * 1440));
      const rows = st.list.map((x, i) => `<tr class="${x.me ? 'me' : ''}"><td>${i + 1}위</td><td>${x.name}</td><td style="text-align:right">${FL.Tour.fmtScore(c.type, x.score)}</td></tr>`).join('');
      const body = `<div class="card hl"><div class="row">${icon('cup')}<div class="sp"><h4>${c.type.name}</h4><p>지역: ${c.region.name} · ${c.day}일차 06:00 ~ ${c.day + 1}일차 06:00</p></div></div>
        <p>${c.type.desc}</p><p>남은 시간: 게임 내 ${Math.floor(remain / 60)}시간 ${remain % 60}분 (현실 약 ${Math.ceil(remain / 60)}분)</p>
        <div class="bar" style="margin:6px 0"><i style="width:${c.progress * 100}%"></i></div>
        <div class="row"><span class="gold-t">참가비 ${fmt(c.fee)}G</span><span class="sp"></span>${s.tour.joined ? '<span class="tag" style="background:#62d36a">참가 중</span>' : `<button class="btn gold" data-act="tourjoin">참가하기</button>`}</div></div>
        <div class="card"><h4>현재 순위 ${s.tour.joined ? `(나: ${st.rank}위)` : ''}</h4><table class="std">${rows}</table></div>
        <div class="card"><h4>보상</h4><p>1위 ${fmt(FL.Tour.rewardFor(1, c.fee))}G · 2위 ${fmt(FL.Tour.rewardFor(2, c.fee))}G · 3위 ${fmt(FL.Tour.rewardFor(3, c.fee))}G · 참가 ${fmt(FL.Tour.rewardFor(9, c.fee))}G</p><p>대회 지역에서 잡은 물고기만 기록됩니다. 대회는 매일 오전 6시에 종료·교체됩니다.</p></div>
        <div class="card"><h4>지난 대회 기록</h4>${s.tour.history.length ? `<table class="std">${s.tour.history.map(h => `<tr><td>${h.day}일</td><td>${h.region}<br><span class="muted">${h.type}</span></td><td>${h.rank}위</td><td class="gold-t">+${fmt(h.reward)}</td></tr>`).join('')}</table>` : '<p>아직 기록이 없습니다.</p>'}</div>`;
      return panel('낚시 대회', body);
    },
    boat() {
      const s = FL.S;
      const body = D.BOATS.slice(1).map(b => {
        const own = s.boat >= b.lvl, next = s.boat + 1 === b.lvl;
        return `<div class="card ${own ? 'hl' : ''}"><div class="row"><canvas data-boat="${b.lvl}" width="110" height="46" class="pix" style="width:110px;height:46px"></canvas><div class="sp"><h4>${b.name}</h4><p>${b.desc}</p></div></div>
          <div class="row" style="margin-top:6px"><span class="gold-t">${icon('coin')} ${fmt(b.price)}</span><span class="sp"></span>${own ? '<span class="tag" style="background:#62d36a">보유</span>' : next ? `<button class="btn gold ${s.gold >= b.price ? '' : 'off'}" data-act="buyboat" data-l="${b.lvl}">구매</button>` : '<span class="muted">이전 배 필요</span>'}</div></div>`;
      }).join('');
      const pts = D.REGIONS.map(r => r.points.filter(p => p.boat > 0).map(p => `${r.name} · ${p.name} (${D.BOATS[p.boat].name})${s.boat >= p.boat ? ' (이용 가능)' : ''}`)).flat();
      setTimeout(drawBoats, 0);
      return panel('배 관리', `<div class="card"><h4>현재 배: ${D.BOATS[s.boat].name}</h4><p>보관함 용량 ${FL.Eco.boxCap()}마리</p></div>${body}<div class="card"><h4>배로 갈 수 있는 포인트</h4>${pts.map(p => `<p>${p}</p>`).join('')}</div>`);
    },
    rank() {
      const r = FL.S.records;
      const tbl = (arr, key) => arr.length ? `<table class="std">${arr.slice(0, 10).map((e, i) => `<tr><td>${i + 1}</td><td>${rarName(e.r, D.FISH[e.id].name)}${e.v ? ` <span class="muted">${D.VARIANTS[e.v].name}</span>` : ''}</td><td style="text-align:right">${key === 'w' ? fmtW(e.w) : fmt(e.price) + 'G'}</td></tr>`).join('')}</table>` : '<p>기록 없음</p>';
      const best = r.weight[0];
      return panel('기록실', `<div class="card hl" style="text-align:center">${icon('trophy')}<h4>최대 무게 기록</h4>${best ? `<img class="pix" style="height:60px;image-rendering:pixelated" src="${P.fishURL(D.FISH[best.id], best.v, Math.min(D.FISH[best.id].sprite, 80))}"><p class="gold-t" style="font-size:20px">${D.FISH[best.id].name} ${fmtW(best.w)}</p>` : '<p>아직 기록이 없습니다</p>'}</div>
        <div class="card"><h4>무게 TOP 10</h4>${tbl(r.weight, 'w')}</div><div class="card"><h4>가치 TOP 10</h4>${tbl(r.value, 'p')}</div>
        <div class="card"><p>현재는 이 기기에 저장되는 로컬 기록입니다. 온라인 랭킹은 서버 연동 시 추가할 수 있도록 데이터 구조가 분리되어 있습니다(js/ranking.js).</p></div>`);
    },
    saves() {
      const inGame = FL.S && !FL.S._temp;
      const fmtT = sec => `${Math.floor(sec / 3600)}시간 ${Math.floor(sec / 60) % 60}분`;
      const fmtD = ts => { const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
      let body = `<p class="muted">진행 상황은 항상 자동 저장됩니다. 저장 슬롯에 따로 보관해 두면 언제든 그 시점으로 돌아갈 수 있습니다.</p>`;
      for (let n = 1; n <= FL.Store.SLOTS; n++) {
        const o = FL.Store.slotInfo(n), m = o && o.sum;
        body += `<div class="card ${o ? 'hl' : ''}"><div class="row"><h4>슬롯 ${n}</h4><span class="sp"></span><span class="muted">${o ? fmtD(o.ts) + ' 저장' : '비어 있음'}</span></div>
          ${o ? `<p>Lv.${m.level} · ${m.region} · ${m.day}일차</p><p>골드 ${fmt(m.gold)} · 도감 ${m.dex}/${D.FISH_LIST.length} · 포획 ${fmt(m.caught)}마리 · 플레이 ${fmtT(m.play)}</p>` : '<p>저장된 기록이 없습니다.</p>'}
          <div class="mbtns">${inGame ? `<button class="btn small gold" data-act="slotsave" data-n="${n}">여기에 저장</button>` : ''}<button class="btn small ${o ? '' : 'off'}" data-act="slotload" data-n="${n}">불러오기</button>${o ? `<button class="btn small red" data-act="slotdel" data-n="${n}">삭제</button>` : ''}</div></div>`;
      }
      return panel('저장 · 불러오기', body);
    },
    settings() {
      const st = FL.S ? FL.S.settings : FL.Store.newState().settings;
      const tg = (k, v) => `<div class="toggle ${v ? 'on' : ''}" data-act="toggle" data-k="${k}"></div>`;
      const inGame = FL.S && !FL.S._temp;
      return panel('설정', `
        <div class="set-row">배경음<span class="sp"></span><input type="range" min="0" max="1" step="0.05" value="${st.music}" data-set="music"></div>
        <div class="set-row">배경음 끄기<span class="sp"></span>${tg('muteMusic', st.muteMusic)}</div>
        <div class="set-row">효과음<span class="sp"></span><input type="range" min="0" max="1" step="0.05" value="${st.sfx}" data-set="sfx"></div>
        <div class="set-row">효과음 끄기<span class="sp"></span>${tg('muteSfx', st.muteSfx)}</div>
        <div class="set-row">진동<span class="sp"></span>${tg('vibrate', st.vibrate)}</div>
        <div class="set-row">디버그 모드<span class="sp"></span>${tg('debug', st.debug)}</div>
        <div class="card" style="margin-top:10px"><h4>조작법</h4><p>터치/마우스: 수면에서 릴 버튼을 눌렀다 떼면 캐스팅(파워 게이지 황금 구간에서 떼면 입질 확률 UP). 이후 누르고 있으면 줄이 내려가고, 떼면 릴이 감깁니다. 액션 버튼은 줄 고정/해제·챔질(타이밍 게이지)·전투 중 타이밍 액션에 사용합니다. 전투 중 장력을 노란 구간에 유지하면 텐션 컨트롤 보너스!</p><p>키보드: Space(누르고 있기) = 릴 버튼, Enter 또는 F = 액션, B = 미끼, Esc = 나가기</p></div>
        ${inGame ? `<div class="card"><h4>저장 데이터</h4><p>자동 저장됩니다 (버전 ${FL.Store.SAVE_VERSION}).</p><div class="mbtns"><button class="btn small" data-act="export">내보내기</button><button class="btn small" data-act="import">가져오기</button></div><textarea id="saveTxt" placeholder="내보낸 데이터를 붙여넣고 가져오기"></textarea>
        <button class="btn red" style="width:100%;margin-top:8px" data-act="reset">진행 상황 초기화</button></div>` : ''}
        <div class="card"><h4>사운드 출처·라이선스</h4><p>모든 효과음과 배경음은 Web Audio API로 게임 안에서 직접 합성한 자체 제작 음원이며 외부 음원을 사용하지 않습니다. 교체용 슬롯: assets/sounds/ (README 참고)</p><p>그래픽: 모든 픽셀아트는 코드로 생성한 자체 제작 에셋입니다.</p><p class="muted">FISHING LEGEND v${FL.VERSION}</p></div>`);
    },
  };
  function chalTag(r) { const c = FL.World.challenge(r); return `<span class="tag" style="background:${c.color}">${c.name}</span>`; }
  function goalLine(r) {
    const tr = FL.Quest.tracker(r.id), m = FL.Quest.mastery(r.id);
    if (!tr) return `<p class="gold-t">이 낚시터의 목표를 모두 달성했습니다! (도감 ${m.found}/${m.fishTotal})</p>`;
    return `<p style="color:var(--text)">${tr.q.core ? '<span class="tag" style="background:#ffb22e">해금 핵심</span> ' : '다음 목표: '}<b>${tr.q.name}</b> ${FL.Quest.progressText(tr.q)}<br><span class="muted">${tr.q.desc}</span></p>`;
  }
  // 새 낚시터 해금 연출 (결과창·전투 중에는 미뤘다가 보여 줌)
  function flushUnlocks() {
    const s = FL.S; if (!s || s._temp || !s.pendingUnlock || !s.pendingUnlock.length) return;
    if ($('#modal').classList.contains('on') || cur === 'fish' || cur === 'title') return;
    const r = FL.World.region(s.pendingUnlock.shift()); FL.Store.save();
    const boss = D.FISH[r.boss];
    const main = D.FISH_LIST.filter(f => f.region === r.id && f.rarity <= 2).slice(0, 5);
    FL.Audio.sfx('unlock');
    modal(`<div class="title-tab">새 낚시터 해금!</div>
      <canvas id="unlockThumb" width="216" height="120" class="pix" style="width:100%;border:2px solid var(--gold);margin-top:6px"></canvas>
      <div class="res-name" style="color:var(--gold2)">${r.name}</div><p style="text-align:center;margin:4px 0 8px">${r.tagline}</p>
      <div class="card"><h4>주력 어종</h4><div class="row" style="flex-wrap:wrap;gap:6px">${main.map(f => `<img class="pix" style="height:22px" src="${P.fishURL(f, '', Math.min(f.sprite, 40), !FL.S.dex[f.id])}">`).join('')}</div>
      <p style="margin-top:6px">숨은 대물: <b style="color:${D.RARITY[boss.rarity].color}">??? (${D.RARITY[boss.rarity].name})</b> — 장비를 맞추면 도전할 수 있습니다.</p>
      <p>체감 난이도: ${chalTag(r)} · 권장: ${Object.keys(r.req).filter(k => D.EQUIP[k]).map(k => D.EQUIP[k].name + ' Lv.' + r.req[k]).join(', ') || '기본 장비'}</p></div>
      <div class="mbtns"><button class="btn" data-act="mclose">나중에</button><button class="btn gold" data-act="gounlock" data-r="${r.id}">지금 출조</button></div>`);
    const cv = $('#unlockThumb'); if (cv) { const g = cv.getContext('2d'); g.imageSmoothingEnabled = false; const b = thumbCache[r.id] || (thumbCache[r.id] = FL.Scenery.build(r.id, 0, 'day', 216, 260, 110, 8, { shore: r.points[0].boat === 0 }).canvas); g.drawImage(b, 0, 30, 216, 120, 0, 0, 216, 120); }
  }
  function baitIcon(id) {
    const c = { worm: '#d8707a', paste: '#c8b080', shrimp: '#f0a080', lure: '#d0dae4', squid: '#f0e0d0', sardine: '#a8c0d8', glow: '#60ffd8', golden: '#ffd040' }[id];
    return `<div style="width:30px;height:30px;display:grid;place-items:center;background:#050a16;border:2px solid #3a4e7a"><div style="width:16px;height:8px;background:${c};box-shadow:0 0 0 2px rgba(0,0,0,.5)${id === 'glow' || id === 'golden' ? `,0 0 8px ${c}` : ''}"></div></div>`;
  }
  function fishRow(f, sel) {
    const sp = D.FISH[f.id], prot = FL.Eco.isProtected(f);
    return `<div class="card fish-row ${sel ? 'sel' : ''}" data-act="selfish" data-u="${f.uid}">
      <div class="chk">${prot ? '' : sel ? 'V' : ''}</div>
      <div class="pic"><img src="${P.fishURL(sp, f.v, Math.min(sp.sprite, 56))}"></div>
      <div class="sp" style="min-width:0"><div>${rarName(f.r, sp.name)}${f.v ? ` <span class="muted">${D.VARIANTS[f.v].name}</span>` : ''}</div><div class="muted">${fmtW(f.w)} · ${f.l}cm · ${FL.Eco.COND[f.cond].name}</div></div>
      <div style="text-align:right"><div class="gold-t">${fmt(f.price)}G</div><button class="btn small" style="min-height:30px;margin-top:3px" data-act="lockfish" data-u="${f.uid}">${prot ? (f.lock ? '잠금 해제' : '기록 보호') : '잠금'}</button></div></div>`;
  }
  function drawMapThumbs() {
    $$('canvas[data-thumb]').forEach(cv => {
      const id = cv.dataset.thumb, g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
      const b = thumbCache[id] || (thumbCache[id] = FL.Scenery.build(id, 0, 'day', 216, 260, 110, 8, { shore: FL.World.region(id).points[0].boat === 0 }).canvas);
      g.drawImage(b, 0, 40, 216, 162, 0, 0, 104, 78);
    });
  }
  const thumbCache = {};
  function drawBoats() { $$('canvas[data-boat]').forEach(cv => { const b = P.boat(+cv.dataset.boat); const g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#1a3a5a'; g.fillRect(0, 34, 110, 12); g.drawImage(b, Math.round((110 - b.width) / 2), 46 - b.height - 2); }); }

  // ───── 클릭 처리 ─────
  function onClick(e) {
    const t = e.target.closest('[data-act]'); if (!t) return;
    const a = t.dataset.act; const s = FL.S;
    if (a !== 'selfish') FL.Audio.sfx('menu');   // 메뉴 버튼: Kenney switch-7
    switch (a) {
      case 'back': show(FL.S && !FL.S._temp ? 'hub' : 'title'); break;
      case 'go': if (t.dataset.tab) sub.shop = t.dataset.tab; show(t.dataset.to); break;
      case 'continue': FL.Main.startGame(false); break;
      case 'newgame': if (FL.Store.hasSave()) confirmBox('새 게임을 시작하면 기존 진행 상황이 삭제됩니다. 계속할까요?', () => FL.Main.startGame(true)); else FL.Main.startGame(true); break;
      case 'totitle': FL.Store.save(true); show('title'); break;
      case 'fish': show('fish'); break;
      case 'pickpt': {
        const r = FL.World.region(t.dataset.r), pi = +t.dataset.p;
        if (!s.unlocked[r.id]) { toast('아직 해금되지 않은 지역입니다'); break; }
        if (s.boat < r.points[pi].boat) { toast(`${D.BOATS[r.points[pi].boat].name}이(가) 필요합니다`); break; }
        s.region = r.id; s.point = pi; FL.Store.save(true);
        FL.Main.demoRegion();
        render('map'); toast(`${r.name} · ${r.points[pi].name} 선택`);
        break;
      }
      case 'eqsel': sub.eq = t.dataset.s; render('equip'); break;
      case 'upgrade': { const r = FL.Equip.upgrade(t.dataset.s); if (r.ok) { FL.Audio.sfx('buy'); toast(`${FL.Equip.name(t.dataset.s, r.lvl)} 강화 완료!`, 'gold'); FL.World.checkUnlocks().forEach(x => FL.Coll.announceUnlock(x)); FL.Coll.checkAchievements(); } else toast(r.why); render(cur); break; }
      case 'shoptab': sub.shop = t.dataset.t; sub.sel = {}; render('shop'); break;
      case 'buybait': { const r = FL.Eco.buyBait(t.dataset.b, +t.dataset.n); toast(r.ok ? '구매 완료' : r.why); render('shop'); break; }
      case 'usebait': s.currentBait = t.dataset.b; if (s.currentBait !== 'worm' && !(s.baits[s.currentBait] > 0)) { toast('보유한 미끼가 없습니다. 먼저 구매하세요'); s.currentBait = 'worm'; } FL.Store.save(); if ($('#modal').classList.contains('on')) { closeModal(); toast(`미끼: ${D.BAITS.find(b => b.id === s.currentBait).name}`); } else render('shop'); break;
      case 'selfish': { if (e.target.closest('[data-act="lockfish"]')) break; const u = +t.dataset.u; const f = s.box.find(x => x.uid === u); if (!f || FL.Eco.isProtected(f)) { toast('보호된 물고기는 선택할 수 없습니다'); break; } sub.sel[u] = !sub.sel[u]; render('shop'); break; }
      case 'lockfish': { e.stopPropagation(); const f = s.box.find(x => x.uid === +t.dataset.u); if (!f) break; const d = s.dex[f.id]; if (d && d.recUid === f.uid && !f.lock) { toast('도감 최고 기록 물고기는 자동 보호됩니다'); break; } f.lock = !f.lock; delete sub.sel[f.uid]; FL.Store.save(); render('shop'); break; }
      case 'sellsel': { const u = Object.keys(sub.sel).filter(k => sub.sel[k]).map(Number); if (!u.length) break; const r = FL.Eco.sell(u); sub.sel = {}; toast(`${r.n}마리 판매 +${fmt(r.total)}G`, 'gold'); render('shop'); break; }
      case 'sellall': { const n = s.box.filter(f => !FL.Eco.isProtected(f)).length; if (!n) { toast('판매할 물고기가 없습니다'); break; } confirmBox(`보호되지 않은 물고기 ${n}마리를 모두 판매할까요?`, () => { const r = FL.Eco.sellAll(); sub.sel = {}; toast(`${r.n}마리 판매 +${fmt(r.total)}G`, 'gold'); render('shop'); }); break; }
      case 'dexr': sub.dexR = t.dataset.r; render('dex'); break;
      case 'dexinfo': dexModal(t.dataset.f); break;
      case 'claim': if (FL.Quest.claim(t.dataset.q)) toast('보상을 받았습니다', 'gold'); render('quest'); break;
      case 'tourjoin': { const r = FL.Tour.join(); toast(r.ok ? '대회에 참가했습니다! 대회 지역에서 낚시하세요' : r.why, r.ok ? 'gold' : ''); render('tour'); break; }
      case 'buyboat': { const r = FL.Eco.buyBoat(+t.dataset.l); if (r.ok) { toast(`${D.BOATS[+t.dataset.l].name} 구매!`, 'gold'); FL.World.checkUnlocks().forEach(x => FL.Coll.announceUnlock(x)); } else toast(r.why); render('boat'); break; }
      case 'toggle': { const st = FL.S ? FL.S.settings : null; if (!st) { toast('게임 시작 후 변경할 수 있습니다'); break; } st[t.dataset.k] = !st[t.dataset.k]; FL.Audio.applySettings(); FL.Main.applyDebug(); FL.Store.save(true); render('settings'); break; }
      case 'export': $('#saveTxt').value = FL.Store.exportStr(); $('#saveTxt').select(); toast('데이터를 복사해 보관하세요'); break;
      case 'import': try { FL.Store.importStr($('#saveTxt').value); toast('가져오기 완료'); FL.Main.startGame(false); } catch (err) { toast('올바르지 않은 데이터입니다'); } break;
      case 'reset': confirmBox('정말 모든 진행 상황을 삭제할까요? 되돌릴 수 없습니다.', () => confirmBox('마지막 확인: 초기화하시겠습니까?', () => { FL.Store.reset(); FL.S = null; location.reload(); })); break;
      case 'gounlock': { const r = FL.World.region(t.dataset.r); s.region = r.id; s.point = 0; FL.Store.save(true); closeModal(); show('fish'); break; }
      case 'slotsave': { const n = +t.dataset.n; const doSave = () => { FL.Store.save(true); if (FL.Store.saveSlot(n)) { FL.Audio.sfx('buy'); toast(`슬롯 ${n}에 저장했습니다`, 'gold'); } else toast('저장에 실패했습니다 (저장 공간 부족)'); render('saves'); }; if (FL.Store.slotInfo(n)) confirmBox(`슬롯 ${n}의 기존 기록을 덮어쓸까요?`, doSave); else doSave(); break; }
      case 'slotload': { const n = +t.dataset.n; if (!FL.Store.slotInfo(n)) break; confirmBox(`슬롯 ${n}을 불러올까요?<br><span class="muted">지금 진행 중인 자동 저장 기록은 슬롯 내용으로 바뀝니다. 필요하면 먼저 다른 슬롯에 저장하세요.</span>`, () => { if (FL.Store.loadSlot(n)) { FL.Main.startGame(false); toast(`슬롯 ${n}을 불러왔습니다`, 'gold'); } else toast('불러오기에 실패했습니다'); }); break; }
      case 'slotdel': { const n = +t.dataset.n; confirmBox(`슬롯 ${n}을 삭제할까요?`, () => { FL.Store.deleteSlot(n); render('saves'); }); break; }
      case 'mclose': { const c = modalCbCancel; closeModal(); if (c) c(); break; }
      case 'mok': { const cb = modalCb; closeModal(); if (cb) cb(); break; }
      case 'keep': case 'sellnow': case 'release': resultChoice(a); break;
      case 'f-bait': baitModal(); break;
      case 'f-mute': { const st = s.settings, off = !(st.muteSfx && st.muteMusic); st.muteSfx = off; st.muteMusic = off; FL.Audio.applySettings(); FL.Store.save(); if (!off) FL.Audio.sfx('click'); toast(off ? '소리를 껐습니다' : '소리를 켰습니다'); break; }
      case 'f-exit': if (FL.Fishing.S.phase === 'fight' || FL.Fishing.S.phase === 'landing') { confirmBox('지금 나가면 물고기를 놓칩니다. 나갈까요?', () => show('hub')); } else if (FL.Fishing.S.phase !== 'result') show('hub'); break;
    }
  }
  document.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.set; if (k && FL.S) { FL.S.settings[k] = +e.target.value; FL.Audio.applySettings(); FL.Store.save(); } });

  // ───── 모달 ─────
  let modalCb = null, modalCbCancel = null;
  function modal(html) { const m = $('#modal'); m.innerHTML = `<div class="mbox frame">${html}</div>`; m.classList.add('on'); }
  function closeModal() { $('#modal').classList.remove('on'); modalCb = null; modalCbCancel = null; setTimeout(flushUnlocks, 400); }
  function confirmBox(msg, cb) { modalCb = cb; modal(`<div class="title-tab">확인</div><p style="text-align:center;font-size:16px;line-height:1.5">${msg}</p><div class="mbtns"><button class="btn" data-act="mclose">취소</button><button class="btn gold" data-act="mok">확인</button></div>`); }
  function dexModal(id) {
    const sp = D.FISH[id], d = FL.S.dex[id];
    const times = Object.keys(sp.times).filter(k => sp.times[k] > 1).map(k => D.TIMES.find(t => t.id === k).name);
    const wth = Object.keys(sp.weather).filter(k => sp.weather[k] > 1).map(k => D.WEATHERS[k].name);
    modal(`<div class="title-tab">도감 No.${D.FISH_LIST.indexOf(sp) + 1}</div>
      <div class="res-pic ${d && sp.rarity >= 4 ? 'shine' : ''}"><img src="${P.fishURL(sp, '', Math.min(sp.sprite, 100), !d)}" style="width:${Math.min(240, Math.min(sp.sprite, 100) * 2.4)}px"></div>
      <div class="res-name">${d ? rarName(sp.rarity, sp.name) : '???'}</div><div class="res-tags">${rarTag(sp.rarity)}<span class="tag" style="background:#9fb0cc">${FL.World.region(sp.region).name}</span></div>
      ${d ? `<p style="text-align:center;color:var(--dim)">${sp.desc}</p>` : '<p style="text-align:center;color:var(--dim)">아직 발견하지 못한 어종입니다.</p>'}
      <div class="res-grid">
        <div>출현 수심<b>${sp.depth[0]}~${sp.depth[1]}m</b></div><div>크기 범위<b>${d ? `${sp.len[0]}~${sp.len[1]}cm` : '?'}</b></div>
        <div>최대 포획 무게<b>${d ? fmtW(d.maxW) : '-'}</b></div><div>최고 길이<b>${d ? d.maxL + 'cm' : '-'}</b></div>
        <div>출현 시간<b style="font-size:15px">${times.length ? times.join('·') : '항상'}</b></div><div>선호 미끼<b style="font-size:15px">${d ? sp.baits.map(b => D.BAITS.find(x => x.id === b).name).join('·') : '?'}</b></div>
        <div>잘 나오는 날씨<b style="font-size:15px">${wth.length ? wth.join('·') : '무관'}</b></div><div>포획 수<b>${d ? d.count : 0}</b></div>
      </div>${d && Object.keys(d.variants).length ? `<p style="text-align:center" class="gold-t">발견한 변종: ${Object.keys(d.variants).map(v => D.VARIANTS[v].name).join(', ')}</p>` : ''}
      <div class="mbtns"><button class="btn" data-act="mclose">닫기</button></div>`);
  }
  function baitModal() {
    const s = FL.S;
    modal(`<div class="title-tab">미끼 선택</div>${D.BAITS.filter(b => b.id === 'worm' || s.baits[b.id] > 0).map(b => `<div class="card ${s.currentBait === b.id ? 'hl' : ''} row" style="cursor:pointer" data-act="usebait" data-b="${b.id}">${baitIcon(b.id)}<div class="sp"><h4>${b.name}</h4><p>${b.id === 'worm' ? '무제한' : `${s.baits[b.id]}개 보유`}${b.rare ? ` · 희귀 +${Math.round(b.rare * 100)}%` : ''}</p></div>${s.currentBait === b.id ? '<span class="tag" style="background:var(--gold2)">사용 중</span>' : ''}</div>`).join('')}
      <p class="muted">지역 어종이 좋아하는 미끼일수록 입질이 잦아집니다. 미끼는 상점에서 구매하세요.</p><div class="mbtns"><button class="btn gold" data-act="mclose">확인</button></div>`);
  }
  let resultCtx = null;
  function showResult(f, res, xp, done) {
    const sp = D.FISH[f.id], full = FL.S.box.length >= FL.Eco.boxCap();
    resultCtx = { f, done, res, xp };
    FL.Fishing.S.reelDown = false;
    modal(`<div class="title-tab">포획 성공!</div>
      <div class="res-pic ${f.r >= 3 ? 'shine' : ''}"><img src="${P.fishURL(sp, f.v, Math.min(110, Math.max(30, sp.sprite)))}" style="width:${Math.min(250, Math.max(110, sp.sprite * 2.4))}px"></div>
      <div class="res-name">${rarName(f.r, sp.name)}</div>
      <div class="res-tags">${rarTag(f.r)}${f.v ? `<span class="tag" style="background:#ffe070">${D.VARIANTS[f.v].name}</span>` : ''}${res.newSpecies ? '<span class="tag" style="background:#ff8a7a">새로운 어종!</span>' : ''}</div>
      <div class="res-grid">
        <div>무게 ${res.recW && !res.newSpecies ? '<span class="newrec">최고 기록!</span>' : ''}<b>${fmtW(f.w)}</b></div>
        <div>길이 ${res.recL && !res.newSpecies ? '<span class="newrec">최고 기록!</span>' : ''}<b>${f.l}cm</b></div>
        <div>상태<b>${FL.Eco.COND[f.cond].name}</b></div><div>판매가<b>${fmt(f.price)}G</b></div>
      </div>${res.bonus ? `<p style="text-align:center" class="gold-t">신종 발견 보너스 +${fmt(res.bonus)}G</p>` : ''}<p style="text-align:center" class="muted">경험치 +${Math.round(xp)} · ${FL.World.region(sp.region).name}</p>
      ${full ? '<p style="text-align:center;color:#ff9a8a">보관함이 가득 찼습니다. 판매하거나 놓아주세요.</p>' : ''}
      ${FL.Eco.isProtected(f) ? '<p style="text-align:center" class="gold-t">도감 최고 기록 물고기입니다 (판매 보호)</p>' : ''}<div class="mbtns"><button class="btn ${full ? 'off' : ''}" data-act="keep">보관하기</button><button class="btn gold" data-act="sellnow">${FL.Eco.isProtected(f) ? '기록 포기하고 판매' : '바로 판매'}</button></div>
      ${full ? '<div class="mbtns"><button class="btn small" data-act="release">놓아주기</button></div>' : ''}`);
  }
  function resultChoice(a) {
    if (!resultCtx) return; const { f, done } = resultCtx;
    if (a === 'keep') { if (!FL.Eco.addToBox(f)) { toast('보관함이 가득 찼습니다'); return; } FL.Audio.sfx('click'); toast('보관함에 넣었습니다'); }
    else if (a === 'sellnow') {
      if (FL.Eco.isProtected(f) && !resultCtx.forced) { resultCtx.forced = true; const ctx = resultCtx; confirmBox('도감 최고 기록 물고기입니다. 판매해도 도감 기록(무게·길이)은 남지만 기록 물고기는 사라집니다. 판매할까요?', () => { resultCtx = ctx; const d = FL.S.dex[f.id]; if (d && d.recUid === f.uid) d.recUid = 0; resultChoice('sellnow'); }); modalCb && (modalCbCancel = () => { resultCtx = ctx; ctx.forced = false; showResult(f, ctx.res, ctx.xp, ctx.done); }); return; }
      FL.Eco.sellNow(f); toast(`판매 +${fmt(f.price)}G`, 'gold');
    }
    else { FL.Audio.sfx('splash'); toast('물고기를 놓아주었습니다'); }
    resultCtx = null; closeModal(); done();
  }

  // ───── 낚시 HUD ─────
  function buildFish() {
    $('#scr-fish').innerHTML = `
      <div class="f-top"><div class="topbar" style="padding:0">
        <div class="chip grow" id="h-region"></div><div class="chip" id="h-time"></div><div class="chip">${icon('coin')}<span class="g gold-v" id="h-gold"></span></div></div>
        <div class="f-status" id="h-status"></div></div>
      <div class="f-tools"><div class="chip qchip" id="h-quest"></div><div class="chip" id="h-depth">수심 0m</div>
        <div class="f-btns"><button class="btn" data-act="f-mute" id="h-mute">소리 켬</button><button class="btn" data-act="f-bait" id="h-bait">미끼</button><button class="btn" data-act="f-exit"><i class="tri"></i>나가기</button></div></div>
      <div class="f-fail frame" id="h-fail"></div>
      <div class="act-gauges">
        <div class="gauge" id="g-cast"><span class="g-lbl">캐스팅 파워</span><div class="g-bar"><div class="g-zone" style="left:68%;width:24%"></div><div class="g-fill" id="g-cast-fill"></div></div><span class="g-hint">황금 구간에서 떼기!</span></div>
        <div class="gauge" id="g-bite"><span class="g-lbl">챔질 타이밍</span><div class="g-bar"><div class="g-zone" style="left:0;width:32%"></div><div class="g-zone2" style="left:32%;width:38%"></div><div class="g-needle" id="g-bite-needle"></div></div><span class="g-hint">황금 구간에서 챔질!</span></div>
        <div class="gauge" id="g-combo"><span class="g-lbl" id="g-combo-lbl">텐션 컨트롤</span><div class="g-bar thin"><div class="g-fill combo" id="g-combo-fill"></div></div></div>
      </div>
      <div class="f-bottom frame plain">
        <div class="tension"><div class="lbl st-safe" id="h-tlbl">장력</div><div class="tgauge" id="h-tg"><div class="zones"></div><div class="fill" id="h-tfill"></div><div class="tick" style="left:50%"></div><div class="tick" style="left:75%"></div><div class="tick" style="left:92%"></div></div></div>
        <div class="f-row">
          <div class="reel-btn" id="btn-reel"><div class="cap" id="h-reelcap">누르면 줄 풀기</div></div>
          <div class="f-info" id="h-info"></div>
          <button class="btn act-btn" id="btn-act"><div class="ring"></div><span id="h-act">액션</span></button>
        </div></div>`;
    const reel = $('#btn-reel');
    const ptrs = new Set();
    const upd = () => { const d = ptrs.size > 0 || FL.Main.keyReel; FL.Fishing.setReel(d); reel.classList.toggle('down', d); };
    reel.addEventListener('pointerdown', e => { e.preventDefault(); FL.Audio.init(); ptrs.add(e.pointerId); try { reel.setPointerCapture(e.pointerId); } catch (x) {} upd(); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => reel.addEventListener(ev, e => { ptrs.delete(e.pointerId); upd(); }));
    FL.UI._reelUpd = upd; FL.UI._reelClear = () => { ptrs.clear(); upd(); };
    const act = $('#btn-act');
    act.addEventListener('pointerdown', e => { e.preventDefault(); FL.Audio.init(); act.classList.add('pressed'); FL.Fishing.action(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => act.addEventListener(ev, () => act.classList.remove('pressed')));
  }
  const last = {};
  function setT(id, v, html) { if (last[id] === v) return; last[id] = v; const e = document.getElementById(id); if (e) e[html ? 'innerHTML' : 'textContent'] = v; }
  function fishHud(d) {
    const s = FL.S, r = FL.World.region(s.region);
    setT('h-region', r.name);
    setT('h-time', `${icon(timeIcon())}<span class="ell">${FL.World.clock()} ${D.WEATHERS[d.weather].name}</span>`, true);
    setT('h-gold', fmt(s.gold));
    setT('h-status', d.status);
    const tr = FL.Quest.tracker(s.region);
    setT('h-quest', tr ? `${tr.q.core ? '[핵심] ' : '목표: '}${tr.q.name} ${FL.Quest.progressText(tr.q)}` : `${r.name} 목표 완료!`);
    setT('h-depth', `수심 ${(d.phase === 'fight' ? FL.Fishing.S.fight.my : d.depth).toFixed(1)}m / ${d.maxDepth}m`);
    setT('h-bait', `미끼: ${D.BAITS.find(b => b.id === s.currentBait).name}${s.currentBait === 'worm' ? '' : ' ' + (s.baits[s.currentBait] || 0)}`);
    setT('h-mute', (s.settings.muteSfx && s.settings.muteMusic) ? '소리 끔' : '소리 켬');
    const gc = $('#g-cast'); if (gc) { gc.classList.toggle('on', d.castPower != null); if (d.castPower != null) { const f = $('#g-cast-fill'); f.style.width = d.castPower + '%'; f.classList.toggle('sweet', d.castPower >= 68 && d.castPower <= 92); } }
    const gb = $('#g-bite'); if (gb) { gb.classList.toggle('on', d.biteQ != null); if (d.biteQ != null) $('#g-bite-needle').style.left = (d.biteQ * 100) + '%'; }
    const gk = $('#g-combo'); if (gk) { const showK = d.phase === 'fight' && (d.comboK > 0.02 || d.combo > 0); gk.classList.toggle('on', !!showK); if (showK) { $('#g-combo-fill').style.width = (d.comboK * 100) + '%'; setT('g-combo-lbl', d.combo > 0 ? `텐션 컨트롤 x${d.combo}` : '텐션 컨트롤'); } }
    const T = d.T || 0;
    let lab = '안전', cls = 'st-safe', col = '#3ad04a';
    if (d.phase === 'fight') { if (T >= 0.92) { lab = '파손 직전'; cls = 'st-crit'; col = '#ff2020'; } else if (T >= 0.75) { lab = '위험'; cls = 'st-danger'; col = '#ff7a20'; } else if (T >= 0.5) { lab = '주의'; cls = 'st-caution'; col = '#ffd030'; } }
    else { lab = '대기'; }
    setT('h-tlbl', lab);
    const tl = $('#h-tlbl'); if (tl.dataset.c !== cls) { tl.className = 'lbl ' + cls; tl.dataset.c = cls; }
    const tf = $('#h-tfill'); tf.style.width = Math.min(100, T * 100) + '%'; tf.style.background = `linear-gradient(${col}, ${col}aa)`;
    $('#h-tg').classList.toggle('crit', T >= 0.92);
    // 물고기 정보
    let info;
    if (d.phase === 'fight') {
      const f = d.fish;
      info = `<div class="nm" style="color:${D.RARITY[f.r].color}">${f.name}</div><div class="muted">약 ${fmtW(f.w)} · ${f.beh}</div>
        <div class="mini"><span>체력</span><div class="bar red"><i style="width:${d.S * 100}%"></i></div></div>
        <div class="mini"><span>바늘</span><div class="bar gold"><i style="width:${Math.max(0, d.hold)}%"></i></div></div>
        <div class="mini"><span>거리</span><div class="bar ${d.dist > d.lineMax * 0.8 ? 'red' : ''}"><i style="width:${Math.min(100, d.dist / d.lineMax * 100)}%"></i></div></div>
        <div class="muted">${d.dist.toFixed(1)}m / 줄 ${d.lineMax}m${d.fatigue > 0.05 ? ` · 피로 ${Math.round(d.fatigue * 100)}%` : ''}</div>`;
    } else {
      const st = FL.Equip.stats();
      info = `<div class="nm">${d.phase === 'bite' ? '입질!' : d.locked ? '줄 고정됨' : '대기 중'}</div>
        <div class="muted">줄 한계 ${Math.round(st.limit * st.absorb)} · 회수력 ${Math.round(st.power)}</div>
        <div class="muted">${r.points[s.point].name} · 보관함 ${s.box.length}/${FL.Eco.boxCap()}</div>
        <div class="muted">${d.clim.season} ${FL.World.slotName()} · ${d.clim.temp}°C · 바람 ${d.clim.wind}m/s</div>
        <div class="muted" style="color:#cfe0ff">${D.WEATHERS[d.weather].name}: ${D.WEATHERS[d.weather].desc}</div>`;
    }
    setT('h-info', info, true);
    const reelCap = d.phase === 'fight' ? (FL.Fishing.S.reelDown ? '줄 푸는 중' : '떼면 릴 감기') : '누르면 줄 내리기';
    setT('h-reelcap', reelCap);
    const reel = $('#btn-reel');
    reel.classList.toggle('spin', !FL.Fishing.S.reelDown && (d.phase === 'fight' || (d.depth > 0 && !d.locked && d.phase === 'wait')));
    reel.classList.toggle('rev', FL.Fishing.S.reelDown);
    const act = $('#btn-act');
    setT('h-act', d.action ? FL.FishAI.ACT_LABEL[d.action] : '—');
    act.classList.toggle('hot', !!d.actHot); act.classList.toggle('off', !d.action);
    act.style.setProperty('--p', d.win != null && d.actHot ? Math.max(0, d.win) : 0);
  }
  function float(text, cls, dur) {
    const e = document.createElement('div'); e.className = 'float shadow-t ' + (cls || ''); e.textContent = text;
    if (dur) e.style.animationDuration = dur + 's';
    $('#floats').appendChild(e); setTimeout(() => e.remove(), (dur || 1.4) * 1000 + 100);
  }
  function toast(text, cls) {
    const box = $('#toasts'); while (box.children.length > 3) box.firstChild.remove();
    const e = document.createElement('div'); e.className = 'toast ' + (cls || ''); e.textContent = text; box.appendChild(e); setTimeout(() => e.remove(), 3100);
  }
  function failReason(msg) { const e = $('#h-fail'); e.textContent = msg; e.style.display = 'block'; clearTimeout(failReason.t); failReason.t = setTimeout(() => { e.style.display = 'none'; }, 1900); }
  function updateGold() { $$('.gold-v').forEach(e => { e.textContent = fmt(FL.S.gold); }); }
  return { flushUnlocks, init, show, refresh, render, fishHud, float, toast, failReason, showResult, confirmBox, closeModal, baitModal, updateGold, get current() { return cur; }, get busy() { return !!resultCtx; } };
})();
