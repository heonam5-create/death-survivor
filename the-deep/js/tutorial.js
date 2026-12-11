// 첫 게임 가이드: 정해진 손패로 직접 눌러 보며 배우는 연습 모드
import { LocalController } from './local.js';
import { settings, saveSettings } from './store.js';

function moveToFront(state, arr, id) {
  const i = arr.findIndex((u) => state.cards[u] === id);
  if (i > 0) { const [u] = arr.splice(i, 1); arr.unshift(u); }
}
function rig(state, mk) {
  const p = state.players[0];
  const t1 = ['oars', 'oars', 'hand_line', 'hand_line', 'spare_change'];
  const t2 = ['lanternfish', 'motorboat', 'hand_line', 'oars', 'spare_change'];
  const t3 = ['harpoon', 'braided_line', 'strong_line', 'oars', 'oars'];
  // 시작 덱 대신 연습용 덱 (덱의 맨 위 = 배열 끝)
  for (const u of p.deck) delete state.cards[u];
  p.deck = [...t3, ...t2, ...t1].map((id) => mk(id));
  moveToFront(state, state.zones[1].deck, 'lanternfish');
  moveToFront(state, state.zones[0].deck, 'mackerel');
  // 바다뱀을 첫 번째 공개 전설로
  const all = [...state.legends.faceUp, ...state.legends.deck];
  const ss = all.find((u) => state.cards[u] === 'sea_serpent');
  const rest = all.filter((u) => u !== ss);
  state.legends.faceUp = [ss, rest[0], rest[1]];
  state.legends.deck = rest.slice(2);
}

const S = (o) => o;
const STEPS = [
  S({ text: '<b>THE DEEP</b>에 오신 것을 환영합니다! 바다로 잠수해 생물을 잡고, 팔아서 장비를 사고, 깊은 곳의 <b>전설</b>을 잡는 게임이에요. 직접 눌러 보며 배워 봐요.', next: true }),
  S({ text: '바다는 <b>5개 해역</b>입니다. 오른쪽으로 갈수록 깊어요. 각 해역 위의 숫자(⚓)만큼 <b>깊이</b>가 있어야 닿을 수 있어요.', target: '#g-ocean', next: true }),
  S({ text: '아래 <b>손패</b> 카드를 눌러 하나씩 내 보세요. <b>노</b>는 깊이 +1, <b>손낚싯줄</b>은 줄 힘 +1, <b>잔돈</b>은 코인 +1. 손의 카드는 매 턴 <b>모두</b> 냅니다.', target: '#g-hand', allow: (a) => a.type === 'play' || a.type === 'playAll', until: (s) => s.players[0].hand.length === 0 }),
  S({ text: '합계를 보세요: <b>깊이 2 · 줄 힘 2 · 코인 1</b>. 깊이 2면 <b>황혼 구역</b>(깊이 2)까지 닿아요. 그보다 얕은 해역도 모두 낚시할 수 있어요.', target: '.g-status .stats', next: true }),
  S({ text: '<b>잠수하기</b>를 누르세요.', target: '[data-act="dive"]', allow: (a) => a.type === 'dive', until: (s) => s.phase === 'catch' }),
  S({ text: '빛나는 카드가 잡을 수 있는 생물이에요. 황혼 구역의 <b>샛비늘치</b>는 힘 2 — 줄 힘 2로 잡을 수 있어요. 눌러서 <b>팔기</b>를 고르세요.', target: '.zone-col[data-z="1"] .card', allow: (a) => a.type === 'catch' && a.zone === 1 && a.mode === 'sell', deny: '이번에는 황혼 구역의 샛비늘치를 눌러 "팔기"를 골라 주세요.', until: (s) => s.turn.caught.length === 1 }),
  S({ text: '판매 가치 <b>2코인</b>을 얻어 코인이 3개가 됐어요. 판 생물은 해역 더미 맨 아래로 가고, 다음 생물이 공개됩니다. 한 턴에 잡기는 <b>한 번</b>이에요.', target: '#st-coins', next: true }),
  S({ text: '<b>구매 단계로</b> 넘어가세요.', target: '[data-act="endCatch"]', allow: (a) => a.type === 'endCatch', until: (s) => s.phase === 'buy' }),
  S({ text: '왼쪽의 <b>튼튼한 줄</b>(2코인, 줄 힘 +2)을 눌러 사 보세요. 산 카드는 버림 더미로 들어가 나중에 뽑혀요.', target: '.basic-slot[data-basic="strong_line"]', allow: (a) => a.type === 'buy' && a.source === 'basic' && a.id === 'strong_line', deny: '튼튼한 줄을 눌러 사 보세요.', until: (s) => s.turn.bought.length === 1 }),
  S({ text: '장비를 산 턴에는 이번 턴에 낸 <b>시작 카드 1장을 제거</b>할 수 있어요. 덱이 얇아지면 좋은 카드를 더 자주 뽑아요. 낸 카드 중 하나(예: 잔돈)를 눌러 제거해 보세요.', target: '#g-hand .card.played', allow: (a) => a.type === 'scrap', until: (s) => !!s.turn.scrapped }),
  S({ text: '<b>턴 종료</b>를 누르세요. 낸 카드를 모두 버리고 새로 5장을 뽑아요. 쓰지 않은 코인은 사라집니다.', target: '[data-act="endTurn"]', allow: (a) => a.type === 'endTurn', until: (s) => s.round === 2 }),
  S({ text: '시장도 흘러갔어요: 맨 왼쪽 장비가 장비 덱 아래로 가고, 오른쪽에 새 장비가 채워졌어요. 이제 두 번째 턴입니다!', target: '#g-mkt', next: true }),
  S({ text: '이번 손에는 <b>미끼 카드</b>(샛비늘치)가 있어요. 미끼 카드는 낼 때 <b>미끼 보너스</b>(깊이 +1, 줄 힘 +2)만 줘요. <b>모두 내기</b>를 눌러 보세요.', target: '[data-act="playAll"]', allow: (a) => a.type === 'play' || a.type === 'playAll', until: (s) => s.players[0].hand.length === 0 }),
  S({ text: '<b>모터보트</b> 덕분에 깊이 5! 자정 구역까지 닿아요. 잠수하세요.', target: '[data-act="dive"]', allow: (a) => a.type === 'dive', until: (s) => s.phase === 'catch' }),
  S({ text: '이번엔 햇빛 구역의 <b>고등어</b>를 눌러 <b>미끼로 보관</b>해 보세요. 팔지 않는 대신 내 덱에 들어가, 앞으로 낼 때마다 줄 힘 +2를 줘요.', target: '.zone-col[data-z="0"] .card', allow: (a) => a.type === 'catch' && a.zone === 0 && a.mode === 'bait', deny: '햇빛 구역의 고등어를 눌러 "미끼로 보관"을 골라 주세요.', until: (s) => s.turn.caught.length === 1 }),
  S({ text: '좋아요! 이번엔 살 만한 코인이 없으니 구매 단계로 넘어가 <b>턴을 끝내세요</b>.', target: '#g-actions', allow: (a) => a.type === 'endCatch' || a.type === 'endTurn', until: (s) => s.round === 3 }),
  S({ text: '세 번째 턴. <b>작살</b>(+4)·<b>꼰 낚싯줄</b>(+3)·<b>튼튼한 줄</b>(+2)… 줄 힘이 아주 셉니다! 모두 내 보세요.', target: '[data-act="playAll"]', allow: (a) => a.type === 'play' || a.type === 'playAll', until: (s) => s.players[0].hand.length === 0 }),
  S({ text: '깊이 2 · 줄 힘 9. 잠수하세요.', target: '[data-act="dive"]', allow: (a) => a.type === 'dive', until: (s) => s.phase === 'catch' }),
  S({ text: '전설 <b>바다뱀</b>은 황혼 구역(깊이 2)에 살고 힘이 9예요. 깊이와 줄 힘을 <b>둘 다</b> 채웠으니 잡을 수 있어요! 빛나는 바다뱀을 누르세요.', target: '.legend-slot[data-slot="0"] .card', allow: (a) => a.type === 'legend', until: (s) => s.players[0].legends.length === 1 }),
  S({ text: '<b>전설 획득!</b> 3·4인 게임은 전설 <b>2장</b>(2인은 3장)을 먼저 모은 사람이 나오면 그 라운드를 마저 끝내고 종료해요. 전설이 가장 많은 사람이 이기고, 동점이면 <b>더 깊은 해역</b>의 전설을 가진 사람이 이깁니다. 이제 실전으로!', final: true }),
];

export class TutorialController extends LocalController {
  constructor({ onExit, onUi, onFinish }) {
    super({ players: [{ id: 'me', name: settings.nickname || '나' }], seed: 20261211, startPlayer: 0, rig, solo: true, onExit, onUi });
    this.mode = 'tutorial';
    this.step = 0;
    this.onFinish = onFinish;
  }
  get cur() { return STEPS[this.step]; }
  gate(a) {
    const st = this.cur;
    if (!st) return null;
    if (st.next || st.final) return '먼저 안내를 읽고 "다음"을 눌러 주세요.';
    if (st.allow && !st.allow(a)) return st.deny || '튜토리얼: 안내된 행동을 해 보세요.';
    return null;
  }
  async send(a) {
    const g = this.gate(a);
    if (g) return { error: g };
    const r = await super.send(a);
    this.advance();
    return r;
  }
  advance() {
    let moved = false;
    while (this.cur && this.cur.until && this.cur.until(this.state)) { this.step++; moved = true; }
    if (moved) this.paint();
  }
  waitingText() { return ''; }
  afterRender(gv) { this.gv = gv; this.paint(); }
  paint() {
    const gv = this.gv; if (!gv) return;
    document.querySelectorAll('.coach-target').forEach((e) => e.classList.remove('coach-target'));
    let box = gv.root.querySelector('.coach');
    if (!box) {
      box = document.createElement('div'); box.className = 'coach';
            const game = gv.root.querySelector('.game');
      game.classList.add('coaching');
      const me = game.querySelector('.g-me');
      me.insertBefore(box, me.querySelector('.g-handrow')); // 안내 문구 자리(힌트 줄)를 대신 사용 → 보드를 가리지 않음
      box.addEventListener('click', (e) => this.onCoach(e));
    }
    const st = this.cur;
    if (!st) { box.remove(); gv.root.querySelector('.game')?.classList.remove('coaching'); gv.fit(); return; }
    const btns = st.final
      ? `<button class="btn" data-coach="menu">메뉴로</button><button class="btn primary" data-coach="ai">AI 대전 시작</button>`
      : st.next ? `<button class="btn primary" data-coach="next">다음</button>` : '';
    const prevH = box.offsetHeight;
    box.innerHTML = `<div class="coach-step">${this.step + 1} / ${STEPS.length}</div><div class="coach-text">${st.text}</div><div class="coach-btns"><button class="btn ghost small" data-coach="skip">건너뛰기</button>${btns}</div>`;
    if (box.offsetHeight !== prevH) gv.fit();
    const tok = (this.tok = (this.tok || 0) + 1);
    if (st.target) setTimeout(() => { if (tok !== this.tok) return; document.querySelectorAll('.coach-target').forEach((e) => e.classList.remove('coach-target')); const els = gv.root.querySelectorAll(st.target); els.forEach((e) => e.classList.add('coach-target'));
      // 안내 대상이 보드 안에서 가려져 있으면 보이도록 스크롤
      const t = els[0]; const board = gv.root.querySelector('#g-board');
      if (t && board && board.contains(t)) { const br = board.getBoundingClientRect(), tr = t.getBoundingClientRect(); if (tr.top < br.top || tr.bottom > br.bottom) board.scrollBy({ top: tr.top - br.top - (br.height - tr.height) / 2, behavior: 'smooth' }); }
    }, 60);
  }
  onCoach(e) {
    const b = e.target.closest('[data-coach]'); if (!b) return;
    const k = b.dataset.coach;
    if (k === 'next') { this.step++; this.advance(); this.paint(); }
    else if (k === 'skip' || k === 'menu') { settings.tutorialSeen = true; saveSettings(); this.exit(); }
    else if (k === 'ai') { settings.tutorialSeen = true; saveSettings(); this.dead = true; this.onFinish?.(); }
  }
}
