// THE DEEP — 규칙 엔진 (순수 함수, 브라우저/Node/Supabase Edge 공용)
// 기준: THE DEEP rulebook booklet (Decklab, CC BY-NC 4.0)
// 상태(state)는 JSON 직렬화 가능한 객체이며, 모든 행동은 applyAction()으로만 바뀐다.

let DATA = null;
let DEFS = {};

export function registerCards(data) {
  DATA = data;
  DEFS = {};
  for (const z of data.zones) DEFS[z.id] = { ...z, type: 'zone' };
  for (const c of data.catches) DEFS[c.id] = { ...c, type: 'catch' };
  for (const l of data.legends) DEFS[l.id] = { ...l, type: 'legend' };
  for (const s of data.starters) DEFS[s.id] = { ...s, type: 'starter' };
  for (const g of data.basicGear) DEFS[g.id] = { ...g, type: 'basic' };
  for (const g of data.specialGear) DEFS[g.id] = { ...g, type: 'special' };
  return DEFS;
}
export const getData = () => DATA;
export const def = (id) => DEFS[id];
export const cardDef = (state, uid) => DEFS[state.cards[uid]];

// ---------- 시드 난수 (mulberry32) ----------
function rand(state) {
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle(state, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand(state) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export class RuleError extends Error {
  constructor(code, msg) { super(msg); this.code = code; }
}
const fail = (code, msg) => { throw new RuleError(code, msg); };

// ---------- 게임 생성 ----------
// opts: { players:[{id,name,ai?,level?}], seed, startPlayer?, rig? }
export function createGame(opts) {
  if (!DATA) throw new Error('registerCards() 먼저 호출');
  const n = opts.players.length;
  if (n < 2 && !opts.solo) fail('players', '2~4명이 필요합니다.');
  if (n > 4) fail('players', '최대 4명입니다.');
  const state = {
    v: 1,
    seed: opts.seed >>> 0,
    rng: opts.seed >>> 0,
    cards: {},
    nextUid: 1,
    players: [],
    zones: [],
    legends: { faceUp: [], deck: [] },
    basic: {},
    market: [],
    gearDeck: [],
    current: 0,
    startPlayer: 0,
    round: 1,
    phase: 'play',
    turn: null,
    endTriggered: false,
    gameOver: false,
    result: null,
    seq: 0,
    events: [],
    solo: !!opts.solo,
  };
  const mk = (id) => { const uid = 'c' + state.nextUid++; state.cards[uid] = id; return uid; };

  // 해역 + 생물 더미
  for (const z of DATA.zones) {
    const deck = [];
    for (const c of DATA.catches.filter((c) => c.zone === z.zone)) for (let i = 0; i < c.count; i++) deck.push(mk(c.id));
    shuffle(state, deck);
    state.zones.push({ id: z.id, deck });
  }
  // 전설: 섞어서 3장 공개, 나머지 뒷면
  const leg = shuffle(state, DATA.legends.map((l) => mk(l.id)));
  state.legends.faceUp = leg.slice(0, DATA.legendsFaceUp);
  state.legends.deck = leg.slice(DATA.legendsFaceUp);
  // 기본 장비 더미
  for (const g of DATA.basicGear) { state.basic[g.id] = []; for (let i = 0; i < g.count; i++) state.basic[g.id].push(mk(g.id)); }
  // 특수 장비 덱 + 시장 5장 (덱의 맨 위 = index 0)
  const gd = [];
  for (const g of DATA.specialGear) for (let i = 0; i < g.count; i++) gd.push(mk(g.id));
  shuffle(state, gd);
  state.gearDeck = gd;
  for (let i = 0; i < DATA.marketSize; i++) state.market.push(state.gearDeck.length ? state.gearDeck.shift() : null);

  // 플레이어 시작 덱
  for (const p of opts.players) {
    const deck = [];
    for (const s of DATA.starters) for (let i = 0; i < s.countPerPlayer; i++) deck.push(mk(s.id));
    shuffle(state, deck);
    state.players.push({ id: p.id, name: p.name, ai: !!p.ai, level: p.level || null,
      deck, hand: [], discard: [], play: [], legends: [], scrapped: [] });
  }
  if (opts.rig) opts.rig(state, mk); // 튜토리얼 등 연습용 배치
  for (const p of state.players) draw(state, p, DATA.handSize);
  state.startPlayer = state.current = (opts.startPlayer ?? Math.floor(rand(state) * n)) % n;
  startTurn(state);
  emit(state, { t: 'start', p: state.current });
  return state;
}

function emit(state, ev) {
  ev.id = ++state.seq;
  state.events.push(ev);
  if (state.events.length > 60) state.events.splice(0, state.events.length - 60);
}

function draw(state, p, n, reason = 'draw') {
  const got = [];
  for (let i = 0; i < n; i++) {
    if (!p.deck.length) {
      if (!p.discard.length) break;
      p.deck = shuffle(state, p.discard);
      p.discard = [];
      emit(state, { t: 'reshuffle', p: state.players.indexOf(p) });
    }
    const uid = p.deck.pop();
    p.hand.push(uid);
    got.push(uid);
  }
  return got;
}

function startTurn(state) {
  state.phase = 'play';
  state.turn = { depth: 0, line: 0, coins: 0, icebox: 0, nets: 0, mainUsed: false, netUsed: 0,
    bought: [], scrapped: null, caught: [] };
}

// ---------- 조회 도우미 ----------
export const curPlayer = (s) => s.players[s.current];
// 전체 상태와 공개 뷰 모두에서 동작
export const zoneTop = (s, z) => (s.zones[z].deck ? s.zones[z].deck[0] : s.zones[z].top) || null;
const pileTop = (pile) => (Array.isArray(pile) ? pile[pile.length - 1] : pile?.top) || null;
export const reachable = (s, z) => s.turn.depth >= DATA.zones[z].depth;
export const deepestZone = (depth) => { let d = 0; for (const z of DATA.zones) if (depth >= z.depth) d = z.zone; return d; };
export const legendsToEnd = (n) => DATA.endLegends[String(n)] ?? 2;

// 이 생물을 지금 잡을 수 있는가 → { ok, slot, reason }
export function catchCheck(s, z) {
  if (s.phase !== 'catch') return { ok: false, reason: '잡기 단계가 아닙니다.' };
  const top = zoneTop(s, z);
  if (!top) return { ok: false, reason: '이 해역의 생물 더미가 비었습니다.' };
  const d = cardDef(s, top);
  if (!reachable(s, z)) return { ok: false, reason: `깊이 ${DATA.zones[z].depth}이(가) 필요합니다. (현재 ${s.turn.depth})` };
  if (s.turn.line < d.strength) return { ok: false, reason: `줄 힘 ${d.strength}이(가) 필요합니다. (현재 ${s.turn.line})` };
  const t = s.turn;
  // 그물 추가 잡기는 햇빛/황혼 생물에만 쓰인다 → 쓸 수 있으면 먼저 사용(본 잡기는 더 넓게 쓸 수 있으므로)
  if (z <= 1 && t.netUsed < t.nets) return { ok: true, slot: 'net' };
  if (!t.mainUsed) return { ok: true, slot: 'main' };
  return { ok: false, reason: t.nets ? '이번 턴에 할 수 있는 잡기를 모두 했습니다.' : '이번 턴에는 이미 한 번 잡았습니다.' };
}
export function legendCheck(s, slot) {
  if (s.phase !== 'catch') return { ok: false, reason: '잡기 단계가 아닙니다.' };
  const uid = s.legends.faceUp[slot];
  if (!uid) return { ok: false, reason: '이 자리에 전설이 없습니다.' };
  const d = cardDef(s, uid);
  if (s.turn.mainUsed) return { ok: false, reason: '이번 턴에는 이미 한 번 잡았습니다. (그물로는 전설을 잡을 수 없음)' };
  if (s.turn.depth < d.depth) return { ok: false, reason: `${d.name}의 해역까지 깊이 ${d.depth}이(가) 필요합니다. (현재 ${s.turn.depth})` };
  if (s.turn.line < d.strength) return { ok: false, reason: `줄 힘 ${d.strength}이(가) 필요합니다. (현재 ${s.turn.line})` };
  return { ok: true };
}
export function buyCheck(s, source, key) {
  if (s.phase !== 'buy') return { ok: false, reason: '구매 단계가 아닙니다.' };
  let uid;
  if (source === 'basic') { uid = pileTop(s.basic[key]); if (!uid) return { ok: false, reason: '더미가 비었습니다.' }; }
  else { uid = s.market[key]; if (!uid) return { ok: false, reason: '빈 자리입니다.' }; }
  const d = cardDef(s, uid);
  if (s.turn.coins < d.cost) return { ok: false, reason: `코인 ${d.cost}개가 필요합니다. (현재 ${s.turn.coins})` };
  return { ok: true, uid };
}
export function scrapCheck(s, uid) {
  if (s.phase !== 'buy') return { ok: false, reason: '구매 단계에서만 제거할 수 있습니다.' };
  if (!s.turn.bought.length) return { ok: false, reason: '장비를 하나 이상 사야 시작 카드를 제거할 수 있습니다.' };
  if (s.turn.scrapped) return { ok: false, reason: '시작 카드는 한 턴에 한 장만 제거할 수 있습니다.' };
  const p = curPlayer(s);
  if (!p.play.includes(uid)) return { ok: false, reason: '이번 턴에 낸 카드만 제거할 수 있습니다.' };
  if (cardDef(s, uid).type !== 'starter') return { ok: false, reason: '시작 카드만 제거할 수 있습니다.' };
  return { ok: true };
}

// 카드 한 장을 냈을 때 주는 값
export function cardGives(s, uid) {
  const d = cardDef(s, uid);
  if (d.type === 'catch') return { depth: d.bait?.depth || 0, line: d.bait?.line || 0, coins: 0, draw: 0, bait: true };
  return { depth: d.depth || 0, line: d.line || 0, coins: d.coins || 0, draw: d.draw || 0, rule: d.rule || null };
}

// ---------- 행동 적용 ----------
// action.p 는 행동하는 플레이어 인덱스(서버/로컬이 검증)
export function applyAction(s, a) {
  if (s.gameOver) fail('over', '게임이 끝났습니다.');
  if (a.p !== s.current) fail('turn', '지금은 당신의 차례가 아닙니다.');
  const p = curPlayer(s);
  const t = s.turn;
  switch (a.type) {
    case 'play': {
      if (s.phase !== 'play') fail('phase', '카드 내기 단계가 아닙니다.');
      const i = p.hand.indexOf(a.uid);
      if (i < 0) fail('card', '손에 없는 카드입니다.');
      playOne(s, p, a.uid);
      break;
    }
    case 'playAll': {
      if (s.phase !== 'play') fail('phase', '카드 내기 단계가 아닙니다.');
      let guard = 0;
      while (p.hand.length && guard++ < 100) playOne(s, p, p.hand[0]);
      break;
    }
    case 'dive': {
      if (s.phase !== 'play') fail('phase', '이미 잠수했습니다.');
      if (p.hand.length) fail('hand', '손의 카드를 모두 내야 잠수할 수 있습니다.');
      s.phase = 'catch';
      emit(s, { t: 'dive', p: s.current, depth: t.depth, zone: deepestZone(t.depth) });
      break;
    }
    case 'catch': {
      const z = a.zone | 0;
      if (z < 0 || z > 4) fail('zone', '잘못된 해역');
      const chk = catchCheck(s, z);
      if (!chk.ok) fail('catch', chk.reason);
      const uid = zoneTop(s, z);
      const d = cardDef(s, uid);
      const mode = a.mode === 'bait' ? 'bait' : 'sell';
      if (mode === 'bait' && !d.bait) fail('bait', '미끼 보너스가 없는 생물은 미끼로 보관할 수 없습니다.');
      s.zones[z].deck.shift();
      if (mode === 'sell') {
        const gain = d.value + t.icebox;
        t.coins += gain;
        s.zones[z].deck.push(uid); // 판 생물은 해역 더미 맨 아래로
        emit(s, { t: 'sell', p: s.current, uid, zone: z, coins: gain });
      } else {
        p.discard.push(uid); // 미끼는 버림 더미로 → 내 덱의 카드가 됨
        emit(s, { t: 'bait', p: s.current, uid, zone: z });
      }
      if (chk.slot === 'net') t.netUsed++; else t.mainUsed = true;
      t.caught.push({ uid, zone: z, mode, slot: chk.slot });
      if (!s.zones[z].deck.length) emit(s, { t: 'zoneEmpty', zone: z });
      else emit(s, { t: 'reveal', zone: z, uid: s.zones[z].deck[0] });
      break;
    }
    case 'legend': {
      const slot = a.slot | 0;
      const chk = legendCheck(s, slot);
      if (!chk.ok) fail('legend', chk.reason);
      const uid = s.legends.faceUp[slot];
      p.legends.push(uid);
      t.mainUsed = true;
      t.caught.push({ uid, legend: true });
      s.legends.faceUp[slot] = s.legends.deck.length ? s.legends.deck.shift() : null;
      emit(s, { t: 'legend', p: s.current, uid, slot, next: s.legends.faceUp[slot] });
      checkEndTrigger(s);
      break;
    }
    case 'endCatch': {
      if (s.phase !== 'catch') fail('phase', '잡기 단계가 아닙니다.');
      s.phase = 'buy';
      emit(s, { t: 'phase', p: s.current, phase: 'buy' });
      break;
    }
    case 'buy': {
      const chk = buyCheck(s, a.source, a.source === 'basic' ? a.id : a.index | 0);
      if (!chk.ok) fail('buy', chk.reason);
      const d = cardDef(s, chk.uid);
      if (a.source === 'basic') s.basic[a.id].pop(); else s.market[a.index | 0] = null; // 시장은 구매가 끝난 뒤에 당긴다
      t.coins -= d.cost;
      p.discard.push(chk.uid);
      t.bought.push(chk.uid);
      emit(s, { t: 'buy', p: s.current, uid: chk.uid, source: a.source, index: a.index, cost: d.cost });
      break;
    }
    case 'scrap': {
      const chk = scrapCheck(s, a.uid);
      if (!chk.ok) fail('scrap', chk.reason);
      p.play.splice(p.play.indexOf(a.uid), 1);
      p.scrapped.push(a.uid);
      t.scrapped = a.uid;
      emit(s, { t: 'scrap', p: s.current, uid: a.uid });
      break;
    }
    case 'endTurn': {
      if (s.phase === 'play') fail('phase', '먼저 카드를 모두 내고 잠수하세요.');
      endTurn(s);
      break;
    }
    default:
      fail('unknown', '알 수 없는 행동');
  }
  return s;
}

function playOne(s, p, uid) {
  const t = s.turn;
  p.hand.splice(p.hand.indexOf(uid), 1);
  p.play.push(uid);
  const g = cardGives(s, uid);
  t.depth += g.depth; t.line += g.line; t.coins += g.coins;
  if (g.rule === 'icebox') t.icebox++;
  if (g.rule === 'net') t.nets++;
  emit(s, { t: 'play', p: s.current, uid, gives: g });
  if (g.draw) {
    const got = draw(s, p, g.draw);
    emit(s, { t: 'draw', p: s.current, n: got.length, reason: 'card' });
  }
}

function checkEndTrigger(s) {
  const need = legendsToEnd(s.players.length);
  const p = curPlayer(s);
  const allGone = !s.legends.faceUp.some(Boolean) && !s.legends.deck.length;
  if (!s.endTriggered && (p.legends.length >= need || allGone)) {
    s.endTriggered = true;
    emit(s, { t: 'endTrigger', p: s.current, reason: allGone ? 'allLanded' : 'legends' });
  }
}

function compactMarket(s) {
  const kept = s.market.filter(Boolean);
  while (kept.length < DATA.marketSize && s.gearDeck.length) kept.push(s.gearDeck.shift());
  while (kept.length < DATA.marketSize) kept.push(null);
  s.market = kept;
}

function endTurn(s) {
  const p = curPlayer(s);
  // 구매 후 시장 당기고 채우기
  compactMarket(s);
  // 정리: 낸 카드와 남은 손패를 버리고 5장 뽑기, 남은 코인은 사라짐
  p.discard.push(...p.play, ...p.hand);
  p.play = []; p.hand = [];
  draw(s, p, DATA.handSize);
  // 시장이 흘러간다: 맨 왼쪽 카드를 장비 덱 맨 아래로, 당기고 채우기
  if (s.market[0]) {
    const left = s.market[0];
    s.market[0] = null;
    s.gearDeck.push(left);
    emit(s, { t: 'marketMove', uid: left });
  }
  compactMarket(s);
  emit(s, { t: 'endTurn', p: s.current });
  // 다음 플레이어
  const n = s.players.length;
  const next = (s.current + 1) % n;
  if (s.endTriggered && next === s.startPlayer) { finish(s); return; }
  if (next === s.startPlayer) s.round++;
  s.current = next;
  startTurn(s);
  emit(s, { t: 'turn', p: s.current, round: s.round });
}

export function deepestLegendZone(s, p) {
  return p.legends.reduce((m, uid) => Math.max(m, cardDef(s, uid).zone), -1);
}

function finish(s) {
  s.gameOver = true;
  s.phase = 'over';
  const score = s.players.map((p, i) => ({ i, legends: p.legends.length, deepest: deepestLegendZone(s, p) }));
  const most = Math.max(...score.map((x) => x.legends));
  let tied = score.filter((x) => x.legends === most);
  if (tied.length > 1) {
    const deep = Math.max(...tied.map((x) => x.deepest));
    tied = tied.filter((x) => x.deepest === deep);
  }
  s.result = { winners: tied.map((x) => x.i), score, shared: tied.length > 1 };
  emit(s, { t: 'gameOver', winners: s.result.winners });
}

// ---------- 공개 정보 뷰 (비공개 정보 제거) ----------
// viewer: 보는 플레이어 인덱스(관전자는 -1)
export function viewFor(s, viewer) {
  const v = {
    v: s.v, current: s.current, startPlayer: s.startPlayer, round: s.round, phase: s.phase,
    turn: s.turn, endTriggered: s.endTriggered, gameOver: s.gameOver, result: s.result, seq: s.seq,
    events: s.events, solo: s.solo, cards: {},
    zones: s.zones.map((z) => ({ id: z.id, top: z.deck[0] || null, count: z.deck.length })),
    legends: { faceUp: s.legends.faceUp, deckCount: s.legends.deck.length },
    basic: Object.fromEntries(Object.entries(s.basic).map(([k, a]) => [k, { count: a.length, top: a[a.length - 1] || null }])),
    market: s.market, gearDeckCount: s.gearDeck.length,
    players: s.players.map((p, i) => ({
      id: p.id, name: p.name, ai: p.ai, level: p.level,
      deckCount: p.deck.length, handCount: p.hand.length,
      hand: i === viewer ? p.hand : null,
      discard: p.discard, play: p.play, legends: p.legends, scrapped: p.scrapped,
    })),
  };
  // 보이는 카드의 정체만 알려준다
  const show = (u) => { if (u) v.cards[u] = s.cards[u]; };
  v.zones.forEach((z) => show(z.top));
  v.legends.faceUp.forEach(show);
  Object.values(v.basic).forEach((b) => show(b.top));
  v.market.forEach(show);
  v.players.forEach((p) => { (p.hand || []).forEach(show); p.discard.forEach(show); p.play.forEach(show); p.legends.forEach(show); p.scrapped.forEach(show); });
  for (const e of s.events) { if (e.uid) show(e.uid); if (e.next) show(e.next); }
  // 다른 사람이 뽑은 카드(이벤트)는 uid만 노출되지 않도록 draw 이벤트에는 uid를 넣지 않는다.
  return v;
}

// 플레이어가 덱에 가진 모든 카드(통계용 — 본인만)
export function ownedCards(s, i) {
  const p = s.players[i];
  return [...p.deck, ...p.hand, ...p.discard, ...p.play];
}
