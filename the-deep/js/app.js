// THE DEEP — 앱 셸 (메뉴, 화면 전환, 설정, 기록)
import { registerCards, getData } from './engine.js';
import { GameView, esc } from './game-view.js';
import { LocalController } from './local.js';
import { TutorialController } from './tutorial.js';
import { renderCodex } from './codex.js';
import { initAudio, sfx, setBgm, setSfx, applyVolumes } from './audio.js';
import { settings, saveSettings, getRecords, clearRecords } from './store.js';
import { startParticles, toast } from './fx.js';
import { openModal, confirmBox, closeAllModals } from './modal.js';
import { OnlineRoom, renderLobby, renderOnlineMenu, onlineConfigured, resumeOnline } from './online.js';
import { cardEl } from './cards-ui.js';

const $ = (s) => document.querySelector(s);
const LEVEL_KO = { easy: '초보', normal: '일반', hard: '고급' };
const AI_NAMES = ['노틸러스', '코랄', '마리아나', '아비스', '케이프'];

const app = {
  game: null, currentRoom: null,
  show(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === id));
    window.scrollTo(0, 0);
  },
  toMenu() {
    closeAllModals();
    this.game?.destroy(); this.game = null;
    if (this.currentRoom && !this.currentRoom.dead) this.currentRoom.leaveLocal();
    this.currentRoom = null;
    $('#net-banner').classList.add('hidden');
    renderMenu(); this.show('screen-menu');
  },
  startGame(ctrl, opts) {
    this.game?.destroy();
    $('#screen-game').innerHTML = '';
    this.game = new GameView($('#screen-game'), ctrl, opts);
    ctrl.attach?.(this.game);
    this.show('screen-game');
    syncViewport(true);
    document.fonts?.ready.then(() => this.game?.fit());
    setTimeout(() => this.game?.fit(), 400);
  },
  onRoom(room) {
    if (room !== this.currentRoom || room.dead) return;
    if (room.room.status === 'lobby') {
      if (this.game) { this.game.destroy(); this.game = null; }
      renderLobby($('#screen-page'), room, this);
      this.show('screen-page');
    } else if (!this.game || this.game.ctrl !== room) {
      this.startGame(room);
    }
  },
  netStatus(ok) { $('#net-banner').classList.toggle('hidden', ok); },
  gameUi(k, ctrl) { gameMenu(k, ctrl); },
};

// ---------------- 메뉴 ----------------
function renderMenu() {
  const saved = LocalController.saved();
  const savedOnline = OnlineRoom.saved();
  $('#screen-menu').innerHTML = `
  <div class="menu">
    <div class="hero">
      <img class="hero-art" src="assets/hero.webp" alt="">
      <h1 class="logo">THE&nbsp;&nbsp;DEEP</h1>
      <div class="orn"><span></span><i></i><span></span></div>
      <p class="tag">어둠 속에 사는 것을 낚아라. 전설을 끌어올려라.</p>
    </div>
    <nav class="menu-list">
      ${savedOnline && onlineConfigured() ? `<button class="mbtn resume" data-m="resumeOnline">진행 중인 온라인 게임으로 <small>방 ${esc(savedOnline.code)}</small></button>` : ''}
      ${saved ? `<button class="mbtn resume" data-m="resume">이어하기 <small>라운드 ${saved.round} · ${saved.hotseat ? '같은 기기' : 'AI 대전'}</small></button>` : ''}
      <button class="mbtn" data-m="online"><b>온라인 대전</b><small>친구 2~4명 · 카카오톡 초대</small></button>
      <button class="mbtn" data-m="ai"><b>AI 대전</b><small>혼자서 AI 1~3명과</small></button>
      <button class="mbtn ${settings.tutorialSeen ? '' : 'glow'}" data-m="tutorial"><b>튜토리얼</b><small>5분 만에 배우기</small></button>
      <button class="mbtn" data-m="codex"><b>게임 규칙 및 카드 도감</b></button>
      <button class="mbtn half" data-m="records">게임 기록</button>
      <button class="mbtn half" data-m="settings">설정</button>
    </nav>
    <footer class="credit"><button class="link" data-m="credits">원작 THE DEEP · Decklab · CC BY-NC 4.0 · 크레딧</button></footer>
  </div>`;
}

$('#screen-menu').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-m]'); if (!b) return;
  sfx('click');
  const k = b.dataset.m;
  if (k === 'online') { renderOnlineMenu($('#screen-page'), app); app.show('screen-page'); }
  if (k === 'ai') renderAiSetup();
  if (k === 'tutorial') startTutorial();
  if (k === 'codex') { renderCodex($('#screen-page'), () => app.toMenu()); app.show('screen-page'); }
  if (k === 'records') renderRecords();
  if (k === 'settings') renderSettings();
  if (k === 'credits') showCredits();
  if (k === 'resume') { const s = LocalController.saved(); if (s) startLocal({ restore: s }); }
  if (k === 'resumeOnline') {
    const s = OnlineRoom.saved();
    try { b.disabled = true; await resumeOnline(app, s.code); } catch (err) { toast(err.message, 'err'); OnlineRoom.forget(); renderMenu(); }
  }
});

// ---------------- AI 대전 설정 ----------------
function renderAiSetup() {
  const root = $('#screen-page');
  const st = { n: 2, level: 'normal', first: 'random', hot: false, humans: 2 };
  const draw = () => {
    root.innerHTML = `<div class="page setup">
      <header class="page-head"><button class="btn ghost" data-back>← 메뉴</button><h2>${st.hot ? '같은 기기 대전' : 'AI 대전'}</h2></header>
      <div class="seg wide">${['AI 대전', '같은 기기 대전'].map((t, i) => `<button class="${(i === 1) === st.hot ? 'on' : ''}" data-hot="${i}">${t}</button>`).join('')}</div>
      <label class="field">내 닉네임<input id="nick" maxlength="12" value="${esc(settings.nickname)}" placeholder="선장"></label>
      ${st.hot ? `
        <div class="field">사람 수<div class="seg">${[2, 3, 4].map((n) => `<button class="${st.humans === n ? 'on' : ''}" data-h="${n}">${n}명</button>`).join('')}</div></div>
        <div class="field">이름 ${Array.from({ length: st.humans }, (_, i) => `<input class="hname" maxlength="12" value="${i === 0 ? esc(settings.nickname || '선장 1') : `선장 ${i + 1}`}">`).join('')}</div>
        <p class="muted small">한 기기를 돌려 가며 플레이합니다. 차례가 바뀔 때 화면이 가려져 손패가 보이지 않아요.</p>`
      : `
        <div class="field">AI 상대 수 <small class="muted">(3인 게임 추천)</small><div class="seg">${[1, 2, 3].map((n) => `<button class="${st.n === n ? 'on' : ''}" data-n="${n}">${n}명${n === 2 ? ' · 3인' : ''}</button>`).join('')}</div></div>
        <div class="field">난이도<div class="seg">${Object.entries(LEVEL_KO).map(([k, v]) => `<button class="${st.level === k ? 'on' : ''}" data-l="${k}">${v}</button>`).join('')}</div>
        <p class="muted small">${{ easy: '초보: 기본 규칙대로, 비싼 장비를 고르는 단순한 상대', normal: '일반: 노리는 전설에 맞춰 깊이와 줄 힘을 조합', hard: '고급: 덱 구성·시작 카드 제거·전설 경쟁까지 고려' }[st.level]}</p></div>`}
      <div class="field">선 플레이어<div class="seg">${[['random', '무작위'], ['me', st.hot ? '첫 번째 사람' : '나']].map(([k, v]) => `<button class="${st.first === k ? 'on' : ''}" data-f="${k}">${v}</button>`).join('')}</div></div>
      <p class="muted small">종료 조건: 전설 ${{ 2: 3, 3: 2, 4: 2 }[st.hot ? st.humans : st.n + 1]}장 (${st.hot ? st.humans : st.n + 1}인 게임)</p>
      <button class="btn primary big" data-go>게임 시작</button></div>`;
  };
  draw();
  app.show('screen-page');
  root.onclick = (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.back !== undefined) return app.toMenu();
    const nick = root.querySelector('#nick')?.value.trim();
    if (nick !== undefined) { settings.nickname = nick; saveSettings(); }
    if (t.dataset.hot !== undefined) { st.hot = t.dataset.hot === '1'; draw(); }
    if (t.dataset.n) { st.n = +t.dataset.n; draw(); }
    if (t.dataset.h) { st.humans = +t.dataset.h; draw(); }
    if (t.dataset.l) { st.level = t.dataset.l; draw(); }
    if (t.dataset.f) { st.first = t.dataset.f; draw(); }
    if (t.dataset.go !== undefined) {
      sfx('click');
      let players;
      if (st.hot) players = [...root.querySelectorAll('.hname')].map((i, k) => ({ id: 'h' + k, name: i.value.trim() || `선장 ${k + 1}` }));
      else {
        const names = AI_NAMES.slice().sort(() => Math.random() - 0.5);
        players = [{ id: 'me', name: settings.nickname || '나' }, ...Array.from({ length: st.n }, (_, i) => ({ id: 'ai' + i, name: names[i], ai: true, level: st.level }))];
      }
      startLocal({ players, startPlayer: st.first === 'me' ? 0 : undefined, hotseat: st.hot });
    }
  };
}

function startLocal(opts) {
  LocalController.clearSaved();
  const ctrl = new LocalController({ ...opts, onExit: () => app.toMenu(), onUi: (k) => gameMenu(k, ctrl) });
  app.startGame(ctrl);
  if (ctrl.hotseat) app.game.setCover(ctrl.state.current);
}

function startTutorial() {
  const ctrl = new TutorialController({ onExit: () => app.toMenu(), onUi: (k) => gameMenu(k, ctrl), onFinish: () => { app.toMenu(); renderAiSetup(); } });
  app.startGame(ctrl, { remindScrap: false });
}

// ---------------- 게임 중 메뉴 ----------------
async function gameMenu(k, ctrl) {
  if (k === 'codex') return openCodexOverlay();
  if (k !== 'menu') return;
  const r = await openModal({
    html: `<h3>메뉴</h3><div class="menu-grid">
      <button class="btn" data-modal-value="codex">규칙 & 카드 도감</button>
      <button class="btn" data-modal-value="audio">소리 설정</button>
      <button class="btn danger" data-modal-value="exit">${ctrl.mode === 'online' ? '메뉴로 (방은 유지)' : '게임 나가기'}</button></div>`,
    buttons: [{ label: '계속하기', value: null, cls: 'primary' }],
  });
  if (r === 'codex') openCodexOverlay();
  if (r === 'audio') audioModal();
  if (r === 'exit') {
    const msg = ctrl.mode === 'online' ? '<p>메뉴로 갑니다. 같은 브라우저로 다시 열면 이 방으로 돌아올 수 있어요.</p>' : ctrl.mode === 'tutorial' ? '<p>튜토리얼을 그만둘까요?</p>' : '<p>게임을 나갈까요? 진행 상황은 저장되어 메뉴의 "이어하기"로 돌아올 수 있어요.</p>';
    if (await confirmBox(msg, '나가기')) {
      if (ctrl.mode === 'online') { ctrl.leaveLocal(); app.currentRoom = null; app.toMenu(); }
      else ctrl.exit();
    }
  }
}
function openCodexOverlay() {
  const ov = document.createElement('div'); ov.className = 'overlay-page';
  document.body.appendChild(ov);
  renderCodex(ov, () => ov.remove());
}
function audioModal() {
  openModal({ html: audioControls(), buttons: [{ label: '닫기', value: null, cls: 'primary' }] });
  bindAudio(document.querySelector('.modal'));
}
function audioControls() {
  return `<h3>소리</h3>
  <label class="row-set"><span>배경음</span><input type="checkbox" data-a="bgmOn" ${settings.bgmOn ? 'checked' : ''}><input type="range" min="0" max="1" step="0.01" data-a="bgmVol" value="${settings.bgmVol}"><output data-o="bgmVol">${Math.round(settings.bgmVol * 100)}</output></label>
  <label class="row-set"><span>효과음</span><input type="checkbox" data-a="sfxOn" ${settings.sfxOn ? 'checked' : ''}><input type="range" min="0" max="1" step="0.01" data-a="sfxVol" value="${settings.sfxVol}"><output data-o="sfxVol">${Math.round(settings.sfxVol * 100)}</output></label>`;
}
function bindAudio(root) {
  root.querySelectorAll('[data-a]').forEach((el) => {
    el.addEventListener('input', () => {
      const k = el.dataset.a;
      if (k === 'bgmOn') setBgm(el.checked);
      else if (k === 'sfxOn') setSfx(el.checked);
      else { settings[k] = +el.value; saveSettings(); applyVolumes(); const o = root.querySelector(`[data-o="${k}"]`); if (o) o.textContent = Math.round(settings[k] * 100); if (k === 'sfxVol') sfx('click'); }
    });
  });
}

// ---------------- 기록 / 설정 / 크레딧 ----------------
function renderRecords() {
  const root = $('#screen-page');
  const list = getRecords();
  const wins = list.filter((r) => r.win).length;
  root.innerHTML = `<div class="page records"><header class="page-head"><button class="btn ghost" data-back>← 메뉴</button><h2>게임 기록</h2></header>
    <div class="stat-row"><div><b>${list.length}</b><span>게임</span></div><div><b>${wins}</b><span>승리</span></div><div><b>${list.length ? Math.round((wins / list.length) * 100) : 0}%</b><span>승률</span></div></div>
    ${list.length ? `<ul class="rec-list">${list.map((r) => `<li class="${r.win ? 'win' : ''}"><div class="rh"><span class="mode">${esc(r.mode)}</span><span class="date">${new Date(r.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></div>
      <div class="rb">${r.players.map((p, i) => `${esc(p)} <b>${r.legends[i]}</b>`).join(' · ')}</div><div class="rr">${r.win ? '승리' : '패배'} · 승자 ${esc(r.winners.join(', '))} · ${r.rounds}라운드</div></li>`).join('')}</ul>
      <button class="btn ghost small" data-clear>기록 지우기</button>` : '<p class="muted">아직 기록이 없어요. 첫 잠수를 시작해 보세요!</p>'}</div>`;
  app.show('screen-page');
  root.onclick = async (e) => {
    if (e.target.closest('[data-back]')) return app.toMenu();
    if (e.target.closest('[data-clear]') && (await confirmBox('<p>모든 기록을 지울까요?</p>', '지우기'))) { clearRecords(); renderRecords(); }
  };
}

function renderSettings() {
  const root = $('#screen-page');
  root.innerHTML = `<div class="page settings"><header class="page-head"><button class="btn ghost" data-back>← 메뉴</button><h2>설정</h2></header>
    <label class="field">닉네임<input id="s-nick" maxlength="12" value="${esc(settings.nickname)}" placeholder="선장"></label>
    <section class="card-box">${audioControls()}</section>
    <section class="card-box"><h3>게임</h3>
      <div class="row-set"><span>애니메이션 속도</span><div class="seg">${[[1, '보통'], [1.6, '빠르게'], [2.5, '매우 빠르게']].map(([v, t]) => `<button class="${settings.animSpeed === v ? 'on' : ''}" data-speed="${v}">${t}</button>`).join('')}</div></div>
      <label class="row-set"><span>장비 구매 전 확인창</span><input type="checkbox" id="s-confirm" ${settings.confirmBuy ? 'checked' : ''}></label>
      <button class="btn small" data-tut>튜토리얼 다시 보기</button></section>
    <section class="card-box"><h3>정보</h3><button class="btn small" data-credits>크레딧 & 라이선스</button></section></div>`;
  app.show('screen-page');
  bindAudio(root);
  root.querySelector('#s-nick').addEventListener('change', (e) => { settings.nickname = e.target.value.trim(); saveSettings(); toast('저장했어요.'); });
  root.querySelector('#s-confirm').addEventListener('change', (e) => { settings.confirmBuy = e.target.checked; saveSettings(); });
  root.onclick = (e) => {
    if (e.target.closest('[data-back]')) return app.toMenu();
    const sp = e.target.closest('[data-speed]'); if (sp) { settings.animSpeed = +sp.dataset.speed; saveSettings(); renderSettings(); }
    if (e.target.closest('[data-tut]')) startTutorial();
    if (e.target.closest('[data-credits]')) showCredits();
  };
}

function showCredits() {
  openModal({ html: `<div class="credits"><h3>크레딧 & 라이선스</h3>
    <p><b>THE DEEP</b> — 게임 디자인 <b>Decklab</b> (decklab.ai)<br>원작 라이선스: <b>CC BY-NC 4.0</b> — 출처를 밝히면 비상업적 용도로 인쇄·복사·공유할 수 있습니다.<br>이 디지털판은 원작 규칙과 카드 자료를 한국어로 옮긴 <b>비상업 팬 제작판</b>입니다. 상업적 배포·수익화는 권리자의 별도 허가 없이는 하지 않습니다.</p>
    <p><b>카드 일러스트</b>: 원작 PnP의 AI 생성 아트 (원작 표기 그대로).</p>
    <p><b>아이콘</b>: game-icons.net, CC BY 3.0 — Lorc (닻, 낚싯바늘, 파도), Delapouite (낚시 미끼, 크라켄 촉수, 동전 두 개), Faithtoken (카드 뽑기).</p>
    <p><b>효과음</b>: Kenney "Interface Sounds", "Impact Sounds" (CC0, kenney.nl)를 편집해 사용 + 일부 자체 합성음. <b>배경음</b>: Web Audio로 실시간 생성한 자체 앰비언트.</p>
    <p class="muted small">글꼴: Cinzel, Noto Serif KR (SIL Open Font License, Google Fonts)</p></div>`,
    buttons: [{ label: '닫기', value: null, cls: 'primary' }] });
}

// ---------------- 시작 ----------------
// 실제로 보이는 화면 높이(주소창·툴바 제외)에 맞춘다
// 손가락 확대·축소(핀치) 중에는 레이아웃을 다시 계산하지 않는다 → 부드러운 확대/축소
const isZoomed = () => (window.visualViewport?.scale || 1) > 1.01;
let lastVp = '';
function syncViewport(force) {
  if (isZoomed() || document.documentElement.classList.contains('pinching')) return;
  const de = document.documentElement;
  const w = de.clientWidth, h = de.clientHeight; // 레이아웃 뷰포트(핀치 확대에 영향 없음)
  const key = w + 'x' + h;
  if (key === lastVp && force !== true) return;
  lastVp = key;
  de.style.setProperty('--app-h', h + 'px');
  app.game?.fit();
}
let vpT;
window.addEventListener('resize', () => { clearTimeout(vpT); vpT = setTimeout(syncViewport, 150); });
// 두 손가락 제스처 동안 애니메이션 일시정지(다시 그리기 부담 줄임)
window.addEventListener('touchstart', (e) => { if (e.touches.length >= 2) document.documentElement.classList.add('pinching'); }, { passive: true });
const endPinch = (e) => { if (e.touches.length < 2 && document.documentElement.classList.contains('pinching')) { setTimeout(() => { document.documentElement.classList.remove('pinching'); syncViewport(); }, 120); } };
window.addEventListener('touchend', endPinch, { passive: true });
window.addEventListener('touchcancel', endPinch, { passive: true });
window.addEventListener('orientationchange', () => setTimeout(syncViewport, 250));

async function boot() {
  syncViewport();
  initAudio();
  // 모든 버튼에 클릭음 (같은 소리는 40ms 안에 한 번만 나므로 중복되지 않음)
  document.addEventListener('click', (e) => { if (e.target.closest('button, .seg button, .tab')) sfx('click'); }, true);
  startParticles($('#bg-particles'));
  try {
    const data = await (await fetch('data/cards.json')).json();
    registerCards(data);
  } catch (e) {
    document.body.insertAdjacentHTML('beforeend', '<p class="fatal">카드 데이터를 불러오지 못했습니다. 웹 서버(예: GitHub Pages)에서 열어 주세요.</p>');
    return;
  }
  // 이미지 미리 불러오기
  const D = getData();
  [...D.catches, ...D.legends, ...D.zones, ...D.starters, ...D.basicGear, ...D.specialGear].forEach((c) => { const i = new Image(); i.src = `assets/art/${c.id}.webp`; });
  const code = new URLSearchParams(location.search).get('room');
  renderMenu(); app.show('screen-menu');
  if (code) {
    if (!onlineConfigured()) { renderOnlineMenu($('#screen-page'), app); app.show('screen-page'); return; }
    if (settings.nickname) {
      try { await resumeOnline(app, code.toUpperCase()); return; } catch (e) { toast(e.message, 'err'); }
    }
    renderOnlineMenu($('#screen-page'), app, code.toUpperCase()); app.show('screen-page');
    return;
  }
  if (!settings.tutorialSeen && !LocalController.saved()) {
    const r = await openModal({ html: `<div class="welcome"><h3>심해에 오신 것을 환영합니다</h3><p>처음이라면 <b>튜토리얼</b>로 5분 만에 규칙을 익혀 보세요. 직접 카드를 눌러 보며 배웁니다.</p></div>`,
      buttons: [{ label: '나중에', value: false }, { label: '튜토리얼 시작', value: true, cls: 'primary' }] });
    if (r) startTutorial(); else { settings.tutorialSeen = true; saveSettings(); renderMenu(); }
  }
}
boot();
export { app };
