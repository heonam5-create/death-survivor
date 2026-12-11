// @ts-nocheck
// THE DEEP — Supabase Edge Function (자동 생성 파일: node tools/build-edge.mjs)
// 원작: THE DEEP by Decklab (CC BY-NC 4.0)
import { createClient } from 'npm:@supabase/supabase-js@2';

const CARD_DATA = {"_meta":{"game":"THE DEEP","designer":"Decklab (decklab.ai)","license":"CC BY-NC 4.0","source":"THE DEEP - rulebook booklet (A4).pdf / print and play (A4, duplex).pdf","note":"수치·개수는 룰북 표와 PnP 카드 이미지를 대조해 확인함. 한국어 문구는 원문 번역."},"endLegends":{"2":3,"3":2,"4":2},"handSize":5,"marketSize":5,"legendsFaceUp":3,"zones":[{"id":"zone_sunlight","zone":0,"name":"햇빛 구역","en":"Sunlight zone","depth":0,"real":"0–200 m","reach":"언제나 닿을 수 있음","flavor":"식물이 자랄 만큼 햇빛이 드는 곳. 바다 생물 대부분이 여기 산다.","color":"#2f6fae"},{"id":"zone_twilight","zone":1,"name":"황혼 구역","en":"Twilight zone","depth":2,"real":"200–1,000 m","reach":"깊이 2로 도달","flavor":"희미한 푸른빛만 닿는 깊이. 많은 생물이 스스로 빛을 낸다.","color":"#2c4fa3"},{"id":"zone_midnight","zone":2,"name":"자정 구역","en":"Midnight zone","depth":4,"real":"1,000–4,000 m","reach":"깊이 4로 도달","flavor":"햇빛이 전혀 없다. 빛이라고는 생물들이 내는 빛뿐.","color":"#4a3a8c"},{"id":"zone_abyss","zone":3,"name":"심연","en":"Abyss","depth":6,"real":"4,000–6,000 m","reach":"깊이 6으로 도달","flavor":"얼어붙을 듯 차가운 물, 위에서 짓누르는 바다 전체의 무게.","color":"#5b2f78"},{"id":"zone_trenches","zone":4,"name":"해구","en":"Trenches","depth":8,"real":"6,000–11,000 m","reach":"깊이 8로 도달","flavor":"지구에서 가장 깊은 곳. 가장 깊은 곳은 거의 11km 아래다.","color":"#1d1626"}],"catches":[{"id":"sardine","zone":0,"name":"정어리","en":"Sardine","strength":1,"value":1,"bait":{"depth":1,"line":1},"count":3,"flavor":"안전을 위해 거대한 무리를 지어 헤엄친다."},{"id":"mackerel","zone":0,"name":"고등어","en":"Mackerel","strength":2,"value":2,"bait":{"line":2},"count":3,"flavor":"등에 물결무늬 줄이 있는 빠른 헤엄꾼."},{"id":"flying_fish","zone":0,"name":"날치","en":"Flying fish","strength":2,"value":2,"bait":{"depth":2},"count":2,"flavor":"지느러미를 펴고 수면 위를 200미터까지 활공할 수 있다."},{"id":"mahi_mahi","zone":0,"name":"만새기","en":"Mahi-mahi","strength":2,"value":3,"bait":null,"count":2,"flavor":"금빛, 초록빛, 푸른빛으로 번쩍인다."},{"id":"lanternfish","zone":1,"name":"샛비늘치","en":"Lanternfish","strength":2,"value":2,"bait":{"depth":1,"line":2},"count":3,"flavor":"지구에서 가장 흔한 물고기 중 하나."},{"id":"hatchetfish","zone":1,"name":"앨퉁이","en":"Hatchetfish","strength":3,"value":3,"bait":{"depth":2,"line":1},"count":2,"flavor":"배가 빛나서 아래의 사냥꾼이 그림자를 보지 못한다."},{"id":"firefly_squid","zone":1,"name":"반딧불오징어","en":"Firefly squid","strength":3,"value":3,"bait":{"line":3},"count":2,"flavor":"작은 발광기가 밝은 파란빛으로 빛난다."},{"id":"barreleye","zone":1,"name":"배럴아이","en":"Barreleye","strength":3,"value":4,"bait":null,"count":1,"flavor":"머리가 투명해서, 그 머리를 통해 위를 올려다본다."},{"id":"viperfish","zone":2,"name":"독사고기","en":"Viperfish","strength":3,"value":4,"bait":null,"count":2,"flavor":"이빨이 너무 길어 입 안에 다 들어가지 않는다."},{"id":"gulper_eel","zone":2,"name":"풍선장어","en":"Gulper eel","strength":4,"value":5,"bait":null,"count":2,"flavor":"주머니 같은 거대한 입 때문에 펠리컨장어라고도 불린다."},{"id":"anglerfish","zone":2,"name":"초롱아귀","en":"Anglerfish","strength":4,"value":6,"bait":null,"count":2,"flavor":"빛나는 미끼를 늘어뜨려 먹잇감을 유혹한다."},{"id":"fangtooth","zone":2,"name":"송곳니고기","en":"Fangtooth","strength":4,"value":5,"bait":null,"count":2,"flavor":"몸 크기에 비해 바다에서 가장 큰 이빨을 가졌다."},{"id":"grenadier","zone":3,"name":"꼬리민태","en":"Grenadier","strength":4,"value":6,"bait":null,"count":2,"flavor":"길고 가는 꼬리 때문에 '쥐꼬리'라고도 불린다."},{"id":"tripod_fish","zone":3,"name":"삼각대고기","en":"Tripod fish","strength":5,"value":7,"bait":null,"count":2,"flavor":"긴 지느러미 세 개로 해저에 서서 먹이가 떠내려오길 기다린다."},{"id":"dumbo_octopus","zone":3,"name":"덤보문어","en":"Dumbo octopus","strength":5,"value":8,"bait":null,"count":2,"flavor":"코끼리 귀처럼 생긴 지느러미를 펄럭이며 헤엄친다."},{"id":"cusk_eel","zone":3,"name":"첨치","en":"Cusk-eel","strength":5,"value":7,"bait":null,"count":2,"flavor":"어떤 첨치는 거의 모든 물고기보다 깊은 곳에 산다."},{"id":"supergiant_amphipod","zone":4,"name":"초거대 옆새우","en":"Supergiant amphipod","strength":4,"value":8,"bait":null,"count":3,"flavor":"손보다 긴, 새우를 닮은 생물."},{"id":"snailfish","zone":4,"name":"꼼치","en":"Snailfish","strength":5,"value":10,"bait":null,"count":3,"flavor":"수심 8km 아래에서 촬영됐다. 어떤 물고기보다 깊다."}],"legends":[{"id":"sea_serpent","zone":1,"name":"바다뱀","en":"Sea serpent","strength":9,"depth":2,"flavor":"선원들은 봤다고 맹세했다. 어떤 목격담은 8미터 넘게 자라는 산갈치였을지도 모른다."},{"id":"kraken","zone":2,"name":"크라켄","en":"Kraken","strength":7,"depth":4,"flavor":"섬으로 착각할 만큼 거대한 바다 괴물에 관한 선원들의 이야기에서."},{"id":"lantern_queen","zone":2,"name":"등불 여왕","en":"Lantern Queen","strength":7,"depth":4,"flavor":"미끼의 빛이 자정 구역 전체를 밝히는 거대한 초롱아귀."},{"id":"glass_giant","zone":3,"name":"유리 거인","en":"Glass Giant","strength":5,"depth":6,"flavor":"버스만 한 투명한 물고기. 오직 일렁임으로만 보인다."},{"id":"old_ironjaw","zone":3,"name":"늙은 무쇠턱","en":"Old Ironjaw","strength":6,"depth":6,"flavor":"쇠못 같은 이빨을 가진 태고의 상어."},{"id":"leviathan","zone":4,"name":"리바이어선","en":"Leviathan","strength":4,"depth":8,"flavor":"어떤 낚싯바늘로도 잡을 수 없었다는 고대 이야기 속 바다 괴물."}],"starters":[{"id":"oars","name":"노","en":"Oars","depth":1,"countPerPlayer":4},{"id":"hand_line","name":"손낚싯줄","en":"Hand line","line":1,"countPerPlayer":4},{"id":"spare_change","name":"잔돈","en":"Spare change","coins":1,"countPerPlayer":2}],"basicGear":[{"id":"lead_weights","name":"납추","en":"Lead weights","cost":2,"depth":2,"count":12},{"id":"strong_line","name":"튼튼한 줄","en":"Strong line","cost":2,"line":2,"count":12}],"specialGear":[{"id":"tackle_box","name":"태클 박스","en":"Tackle box","cost":3,"depth":1,"line":1,"coins":1,"count":2},{"id":"deckhand","name":"갑판원","en":"Deckhand","cost":3,"draw":2,"count":2},{"id":"ice_box","name":"아이스박스","en":"Ice box","cost":3,"coins":1,"rule":"icebox","ruleText":"이번 턴에 파는 생물마다 1코인을 더 받는다.","count":2},{"id":"motorboat","name":"모터보트","en":"Motorboat","cost":4,"depth":3,"count":2},{"id":"braided_line","name":"꼰 낚싯줄","en":"Braided line","cost":4,"line":3,"count":2},{"id":"research_grant","name":"연구 지원금","en":"Research grant","cost":4,"coins":3,"count":2},{"id":"sonar","name":"소나","en":"Sonar","cost":5,"depth":2,"draw":1,"count":2},{"id":"net","name":"그물","en":"Net","cost":5,"line":1,"rule":"net","ruleText":"이번 턴에 햇빛 또는 황혼 구역에서 생물을 한 번 더 잡을 수 있다.","count":2},{"id":"harpoon","name":"작살","en":"Harpoon","cost":6,"line":4,"count":2},{"id":"floodlight","name":"투광등","en":"Floodlight","cost":6,"depth":2,"line":2,"count":2},{"id":"bathysphere","name":"잠수구","en":"Bathysphere","cost":9,"depth":5,"count":2},{"id":"submarine","name":"잠수함","en":"Submarine","cost":10,"depth":4,"line":2,"count":2}]};

// ===== js/engine.js =====
// THE DEEP — 규칙 엔진 (순수 함수, 브라우저/Node/Supabase Edge 공용)
// 기준: THE DEEP rulebook booklet (Decklab, CC BY-NC 4.0)
// 상태(state)는 JSON 직렬화 가능한 객체이며, 모든 행동은 applyAction()으로만 바뀐다.

let DATA = null;
let DEFS = {};

function registerCards(data) {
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
const getData = () => DATA;
const def = (id) => DEFS[id];
const cardDef = (state, uid) => DEFS[state.cards[uid]];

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

class RuleError extends Error {
  constructor(code, msg) { super(msg); this.code = code; }
}
const fail = (code, msg) => { throw new RuleError(code, msg); };

// ---------- 게임 생성 ----------
// opts: { players:[{id,name,ai?,level?}], seed, startPlayer?, rig? }
function createGame(opts) {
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
const curPlayer = (s) => s.players[s.current];
// 전체 상태와 공개 뷰 모두에서 동작
const zoneTop = (s, z) => (s.zones[z].deck ? s.zones[z].deck[0] : s.zones[z].top) || null;
const pileTop = (pile) => (Array.isArray(pile) ? pile[pile.length - 1] : pile?.top) || null;
const reachable = (s, z) => s.turn.depth >= DATA.zones[z].depth;
const deepestZone = (depth) => { let d = 0; for (const z of DATA.zones) if (depth >= z.depth) d = z.zone; return d; };
const legendsToEnd = (n) => DATA.endLegends[String(n)] ?? 2;

// 이 생물을 지금 잡을 수 있는가 → { ok, slot, reason }
function catchCheck(s, z) {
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
function legendCheck(s, slot) {
  if (s.phase !== 'catch') return { ok: false, reason: '잡기 단계가 아닙니다.' };
  const uid = s.legends.faceUp[slot];
  if (!uid) return { ok: false, reason: '이 자리에 전설이 없습니다.' };
  const d = cardDef(s, uid);
  if (s.turn.mainUsed) return { ok: false, reason: '이번 턴에는 이미 한 번 잡았습니다. (그물로는 전설을 잡을 수 없음)' };
  if (s.turn.depth < d.depth) return { ok: false, reason: `${d.name}의 해역까지 깊이 ${d.depth}이(가) 필요합니다. (현재 ${s.turn.depth})` };
  if (s.turn.line < d.strength) return { ok: false, reason: `줄 힘 ${d.strength}이(가) 필요합니다. (현재 ${s.turn.line})` };
  return { ok: true };
}
function buyCheck(s, source, key) {
  if (s.phase !== 'buy') return { ok: false, reason: '구매 단계가 아닙니다.' };
  let uid;
  if (source === 'basic') { uid = pileTop(s.basic[key]); if (!uid) return { ok: false, reason: '더미가 비었습니다.' }; }
  else { uid = s.market[key]; if (!uid) return { ok: false, reason: '빈 자리입니다.' }; }
  const d = cardDef(s, uid);
  if (s.turn.coins < d.cost) return { ok: false, reason: `코인 ${d.cost}개가 필요합니다. (현재 ${s.turn.coins})` };
  return { ok: true, uid };
}
function scrapCheck(s, uid) {
  if (s.phase !== 'buy') return { ok: false, reason: '구매 단계에서만 제거할 수 있습니다.' };
  if (!s.turn.bought.length) return { ok: false, reason: '장비를 하나 이상 사야 시작 카드를 제거할 수 있습니다.' };
  if (s.turn.scrapped) return { ok: false, reason: '시작 카드는 한 턴에 한 장만 제거할 수 있습니다.' };
  const p = curPlayer(s);
  if (!p.play.includes(uid)) return { ok: false, reason: '이번 턴에 낸 카드만 제거할 수 있습니다.' };
  if (cardDef(s, uid).type !== 'starter') return { ok: false, reason: '시작 카드만 제거할 수 있습니다.' };
  return { ok: true };
}

// 카드 한 장을 냈을 때 주는 값
function cardGives(s, uid) {
  const d = cardDef(s, uid);
  if (d.type === 'catch') return { depth: d.bait?.depth || 0, line: d.bait?.line || 0, coins: 0, draw: 0, bait: true };
  return { depth: d.depth || 0, line: d.line || 0, coins: d.coins || 0, draw: d.draw || 0, rule: d.rule || null };
}

// ---------- 행동 적용 ----------
// action.p 는 행동하는 플레이어 인덱스(서버/로컬이 검증)
function applyAction(s, a) {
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

function deepestLegendZone(s, p) {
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
function viewFor(s, viewer) {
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
function ownedCards(s, i) {
  const p = s.players[i];
  return [...p.deck, ...p.hand, ...p.discard, ...p.play];
}

// ===== js/ai.js =====
const TUNE = { normal: { thr: 0.15, minDeck: 8, coinEarly: 1.0, coinMid: 0.75, defW: 0.55 }, hard: { thr: 0.2, minDeck: 8, coinEarly: 0.4, coinMid: 0.3, defW: 0 } };
// THE DEEP — AI (사람과 같은 규칙, 엔진의 검사 함수로만 행동을 고름)

// 내 덱 전체 통계 (자기 덱 구성은 실제 플레이어도 추적할 수 있는 정보)
function deckStats(s, pi) {
  const p = s.players[pi];
  const all = [...p.deck, ...p.hand, ...p.discard, ...p.play];
  const tot = { depth: 0, line: 0, coins: 0, draw: 0 };
  for (const u of all) {
    const d = cardDef(s, u);
    if (d.type === 'catch') { tot.depth += d.bait?.depth || 0; tot.line += d.bait?.line || 0; }
    else { tot.depth += d.depth || 0; tot.line += d.line || 0; tot.coins += d.coins || 0; tot.draw += d.draw || 0; }
  }
  return { tot, n: all.length };
}

// 노릴 전설과 가중치 계산
function weights(s, pi, level) {
  const P = TUNE[level] || TUNE.normal;
  const { tot, n } = deckStats(s, pi);
  const hand = 5;
  const exp = { depth: (tot.depth * hand) / n, line: (tot.line * hand) / n, coins: (tot.coins * hand) / n };
  const data = getData();
  const need = legendsToEnd(s.players.length);
  // 후보 전설: 공개된 전설
  let cands = s.legends.faceUp.filter(Boolean).map((u) => cardDef(s, u));
  if (!cands.length) cands = data.legends;
  // 고급: 상대가 거의 잡을 것 같은 전설은 피하고, 상대가 끝내기 직전이면 가까운 전설을 서두른다
  let best = null, bestGap = Infinity;
  for (const L of cands) {
    let gap = Math.max(0, L.depth - exp.depth) * 1.0 + Math.max(0, L.strength - exp.line) * 1.0;
    if (level === 'hard') gap += L.zone * 0.15; // 동률 시 더 깊은 전설이 유리하지만 어렵다 → 약하게 반영
    if (gap < bestGap) { bestGap = gap; best = L; }
  }
  const T = best || data.legends[0];
  const defD = Math.max(0, T.depth - exp.depth);
  const defL = Math.max(0, T.strength - exp.line);
  const myLegends = s.players[pi].legends.length;
  const oppMax = Math.max(0, ...s.players.filter((_, i) => i !== pi).map((p) => p.legends.length));
  // 시간 압박: 상대가 종료 직전이면 코인보다 즉시 깊이/줄 힘
  const late = s.endTriggered || oppMax >= need - 1 || myLegends >= need - 1;
  const w = {
    depth: 0.35 + defD * P.defW,
    line: 0.35 + defL * P.defW,
    coins: late ? 0.35 : (s.round <= 3 ? P.coinEarly : P.coinMid),
  };
  const avgCard = (tot.depth * w.depth + tot.line * w.line + tot.coins * w.coins) / n;
  w.draw = avgCard * 1.05;
  return { w, avg: avgCard, n, target: T, exp, late };
}

function cardValue(dfn, w, asBait = false) {
  if (dfn.type === 'catch' || asBait) {
    const b = dfn.bait || {};
    return (b.depth || 0) * w.depth + (b.line || 0) * w.line;
  }
  return (dfn.depth || 0) * w.depth + (dfn.line || 0) * w.line + (dfn.coins || 0) * w.coins + (dfn.draw || 0) * w.draw
    + (dfn.rule === 'icebox' ? 0.6 : 0) + (dfn.rule === 'net' ? 0.9 : 0);
}


function aiAction(s, pi, level = 'normal', rnd = Math.random) {
  const p = s.players[pi];
  if (s.phase === 'play') {
    if (p.hand.length) return { type: 'play', uid: p.hand[0], p: pi };
    return { type: 'dive', p: pi };
  }
  if (s.phase === 'catch') {
    // 1) 전설을 잡을 수 있으면 잡는다 (가장 깊은 해역의 전설 우선 — 동점 규칙에 유리)
    let bestL = -1, bestZ = -1;
    s.legends.faceUp.forEach((u, slot) => {
      if (u && legendCheck(s, slot).ok) { const z = cardDef(s, u).zone; if (z > bestZ) { bestZ = z; bestL = slot; } }
    });
    if (bestL >= 0) return { type: 'legend', slot: bestL, p: pi };
    // 2) 생물
    const W = level === 'easy' ? null : weights(s, pi, level);
    let best = null;
    for (let z = 0; z < 5; z++) {
      const chk = catchCheck(s, z);
      if (!chk.ok) continue;
      const d = cardDef(s, s.zones[z].deck[0]);
      const sell = d.value + s.turn.icebox;
      const sellScore = level === 'easy' ? sell : sell * (W.late ? 0.5 : 0.62);
      const opts = [{ mode: 'sell', score: sellScore }];
      if (d.bait && level !== 'easy') {
        // 미끼 가치: 덱 평균보다 얼마나 좋은가 × 앞으로 뽑힐 횟수(대략)
        const gain = cardValue(d, W.w, true) - W.avg;
        const futureDraws = W.late ? 0.6 : Math.max(1, 5 - s.round * 0.35);
        opts.push({ mode: 'bait', score: gain * futureDraws });
      }
      for (const o of opts) if (!best || o.score > best.score) best = { zone: z, mode: o.mode, score: o.score };
    }
    if (best) return { type: 'catch', zone: best.zone, mode: best.mode, p: pi };
    return { type: 'endCatch', p: pi };
  }
  if (s.phase === 'buy') {
    const coins = s.turn.coins;
    // 구매 후보
    const opts = [];
    for (const id of Object.keys(s.basic)) { const c = buyCheck(s, 'basic', id); if (c.ok) opts.push({ source: 'basic', id, d: def(id) }); }
    s.market.forEach((u, i) => { if (u) { const c = buyCheck(s, 'market', i); if (c.ok) opts.push({ source: 'market', index: i, d: cardDef(s, u) }); } });
    if (opts.length && coins > 0) {
      let pick = null;
      if (level === 'easy') {
        // 초보: 살 수 있는 것 중 가장 비싼 장비(무작위 동률)
        opts.sort((a, b) => b.d.cost - a.d.cost || rnd() - 0.5);
        if (rnd() < 0.85) pick = opts[0];
      } else {
        const W = weights(s, pi, level);
        const gain = (o) => cardValue(o.d, W.w) - W.avg;
        {
          let bg = (TUNE[level] || TUNE.normal).thr;
          for (const o of opts) { const g = gain(o) + o.d.cost * 0.01; if (g > bg) { bg = g; pick = o; } }
        }
      }
      if (pick) return pick.source === 'basic' ? { type: 'buy', source: 'basic', id: pick.id, p: pi } : { type: 'buy', source: 'market', index: pick.index, p: pi };
    }
    // 시작 카드 제거
    if (s.turn.bought.length && !s.turn.scrapped) {
      const starters = p.play.filter((u) => scrapCheck(s, u).ok);
      if (starters.length) {
        if (level === 'easy') {
          if (rnd() < 0.6) return { type: 'scrap', uid: starters[Math.floor(rnd() * starters.length)], p: pi };
        } else {
          const W = weights(s, pi, level);
          let worst = null, wv = Infinity;
          for (const u of starters) { const v = cardValue(cardDef(s, u), W.w); if (v < wv) { wv = v; worst = u; } }
          // 덱이 너무 얇아지지 않게 (8장 이하이면 제거하지 않음)
          if (worst && W.n > (TUNE[level] || TUNE.normal).minDeck) return { type: 'scrap', uid: worst, p: pi };
        }
      }
    }
    return { type: 'endTurn', p: pi };
  }
  return null;
}

// ===== server/core.js =====
// 온라인 대전 권위 서버 로직 (Supabase Edge Function에서 실행, 테스트에서는 메모리 저장소로 실행)
// 클라이언트는 상태를 직접 쓰지 못하고, 이 로직을 거친 행동만 반영된다.


const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const OFFLINE_MS = 60000;
class ServerError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
const err = (m, s) => { throw new ServerError(m, s); };
const cleanName = (s) => String(s || '').replace(/[<>]/g, '').trim().slice(0, 12) || '선원';

function publicOf(state) {
  const v = viewFor(state, -1);
  return v;
}
function privatesOf(state, players) {
  return players.map((rp) => {
    const p = state.players[rp.seat];
    return { user_id: rp.user_id, seat: rp.seat, hand: p ? p.hand : [], cards: p ? Object.fromEntries(p.hand.map((u) => [u, state.cards[u]])) : {} };
  });
}

async function memberOf(store, roomId, user) {
  const players = await store.getPlayers(roomId);
  const me = players.find((p) => p.user_id === user);
  return { players, me };
}

const ops = {
  async create(store, user, { nickname, maxPlayers = 3, avatar = 0 }) {
    maxPlayers = Math.min(4, Math.max(2, maxPlayers | 0));
    let code;
    for (let i = 0; i < 20; i++) {
      code = Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
      if (!(await store.getRoomByCode(code))) break;
    }
    const room = await store.insertRoom({ code, host: user, status: 'lobby', max_players: maxPlayers, version: 0, public_state: null });
    await store.upsertPlayer({ room_id: room.id, user_id: user, seat: 0, nickname: cleanName(nickname), avatar: avatar | 0, ready: true, last_seen: new Date().toISOString() });
    return { roomId: room.id, code, seat: 0 };
  },

  async join(store, user, { code, nickname, avatar = 0 }) {
    const room = await store.getRoomByCode(String(code || '').toUpperCase().trim());
    if (!room) err('방을 찾을 수 없습니다. 코드를 확인하세요.', 404);
    const { players, me } = await memberOf(store, room.id, user);
    if (me) { // 재접속
      await store.upsertPlayer({ ...me, nickname: me.nickname, last_seen: new Date().toISOString() });
      return { roomId: room.id, code: room.code, seat: me.seat, rejoined: true };
    }
    if (room.status !== 'lobby') err('이미 게임이 시작된 방입니다.', 409);
    if (players.length >= room.max_players) err('방이 가득 찼습니다.', 409);
    const used = new Set(players.map((p) => p.seat));
    let seat = 0; while (used.has(seat)) seat++;
    await store.upsertPlayer({ room_id: room.id, user_id: user, seat, nickname: cleanName(nickname), avatar: avatar | 0, ready: false, last_seen: new Date().toISOString() });
    await store.touchRoom(room.id);
    return { roomId: room.id, code: room.code, seat };
  },

  async ready(store, user, { roomId, ready }) {
    const room = await store.getRoom(roomId); if (!room) err('방이 없습니다.', 404);
    const { me } = await memberOf(store, roomId, user); if (!me) err('방의 참가자가 아닙니다.', 403);
    if (room.status !== 'lobby') err('이미 시작했습니다.');
    await store.upsertPlayer({ ...me, ready: !!ready, last_seen: new Date().toISOString() });
    await store.touchRoom(roomId);
    return { ok: true };
  },

  async leave(store, user, { roomId }) {
    const room = await store.getRoom(roomId); if (!room) return { ok: true };
    const { players, me } = await memberOf(store, roomId, user); if (!me) return { ok: true };
    if (room.status === 'playing') err('게임 중에는 나갈 수 없습니다. 창을 닫아도 나중에 다시 들어올 수 있어요.');
    await store.deletePlayer(roomId, user);
    const rest = players.filter((p) => p.user_id !== user);
    if (!rest.length) { await store.deleteRoom(roomId); return { ok: true, deleted: true }; }
    if (room.host === user) await store.setHost(roomId, rest.sort((a, b) => a.seat - b.seat)[0].user_id);
    await store.touchRoom(roomId);
    return { ok: true };
  },

  async start(store, user, { roomId, startPlayer = 'random' }) {
    const room = await store.getRoom(roomId); if (!room) err('방이 없습니다.', 404);
    if (room.host !== user) err('방장만 시작할 수 있습니다.', 403);
    if (room.status !== 'lobby') err('이미 시작했습니다.');
    const players = (await store.getPlayers(roomId)).sort((a, b) => a.seat - b.seat);
    if (players.length < 2) err('2명 이상이 필요합니다.');
    if (players.some((p) => p.user_id !== room.host && !p.ready)) err('모든 참가자가 준비해야 시작할 수 있습니다.');
    // 좌석 번호를 0..n-1로 정리
    players.forEach((p, i) => { p.seat = i; });
    for (const p of players) await store.upsertPlayer(p);
    const seed = (Math.random() * 2 ** 32) >>> 0;
    const sp = startPlayer === 'random' ? undefined : Math.max(0, Math.min(players.length - 1, startPlayer | 0));
    const state = createGame({ players: players.map((p) => ({ id: p.user_id, name: p.nickname })), seed, startPlayer: sp });
    state.seen = [];
    const ok = await store.commit(roomId, room.version, { state, public: publicOf(state), privates: privatesOf(state, players), status: 'playing' });
    if (!ok) err('동시에 다른 요청이 처리되었습니다. 다시 시도하세요.', 409);
    return { ok: true };
  },

  async action(store, user, { roomId, action, actionId }) {
    if (!action || typeof action.type !== 'string') err('잘못된 요청');
    for (let attempt = 0; attempt < 4; attempt++) {
      const room = await store.getRoom(roomId); if (!room) err('방이 없습니다.', 404);
      if (room.status !== 'playing') err(room.status === 'over' ? '게임이 끝났습니다.' : '게임이 아직 시작되지 않았습니다.');
      const { players, me } = await memberOf(store, roomId, user); if (!me) err('방의 참가자가 아닙니다.', 403);
      const state = await store.getSecret(roomId);
      if (!state) err('게임 상태가 없습니다.', 500);
      state.seen = state.seen || [];
      if (actionId && state.seen.includes(actionId)) return { ok: true, duplicate: true, version: room.version };
      if (state.current !== me.seat) err('지금은 당신의 차례가 아닙니다.', 403);
      // 허용된 필드만 사용 (p는 서버가 정함)
      const a = { type: action.type, p: me.seat };
      if ('uid' in action) a.uid = String(action.uid);
      if ('zone' in action) a.zone = action.zone | 0;
      if ('mode' in action) a.mode = action.mode === 'bait' ? 'bait' : 'sell';
      if ('slot' in action) a.slot = action.slot | 0;
      if ('source' in action) a.source = action.source === 'basic' ? 'basic' : 'market';
      if ('id' in action) a.id = String(action.id);
      if ('index' in action) a.index = action.index | 0;
      try { applyAction(state, a); } catch (e) { if (e instanceof RuleError) err(e.message, 422); throw e; }
      if (actionId) { state.seen.push(actionId); if (state.seen.length > 80) state.seen.splice(0, state.seen.length - 80); }
      await store.upsertPlayer({ ...me, last_seen: new Date().toISOString() });
      const ok = await store.commit(roomId, room.version, { state, public: publicOf(state), privates: privatesOf(state, players), status: state.gameOver ? 'over' : 'playing' });
      if (ok) return { ok: true, version: room.version + 1 };
      // 버전 충돌 → 다시 읽고 재시도 (중복 클릭은 seen으로 걸러짐)
    }
    err('요청이 몰려 처리하지 못했습니다. 다시 시도하세요.', 409);
  },

  async heartbeat(store, user, { roomId }) {
    const { me } = await memberOf(store, roomId, user); if (!me) err('방의 참가자가 아닙니다.', 403);
    await store.upsertPlayer({ ...me, last_seen: new Date().toISOString() });
    return { ok: true, now: Date.now() };
  },

  // 접속이 끊긴 사람의 차례를 대신 진행(일반 AI 규칙). 60초 이상 응답이 없을 때만.
  async skip(store, user, { roomId }) {
    const room = await store.getRoom(roomId); if (!room) err('방이 없습니다.', 404);
    if (room.status !== 'playing') err('진행 중이 아닙니다.');
    const { players, me } = await memberOf(store, roomId, user); if (!me) err('방의 참가자가 아닙니다.', 403);
    const state = await store.getSecret(roomId);
    const cur = players.find((p) => p.seat === state.current);
    if (cur.user_id === user) err('내 차례는 직접 진행하세요.');
    if (Date.now() - new Date(cur.last_seen).getTime() < OFFLINE_MS) err('아직 접속 중인 플레이어입니다. 잠시 기다려 주세요.');
    const seat = state.current; let guard = 0;
    while (state.current === seat && !state.gameOver && guard++ < 60) applyAction(state, aiAction(state, seat, 'normal'));
    const ok = await store.commit(roomId, room.version, { state, public: publicOf(state), privates: privatesOf(state, players), status: state.gameOver ? 'over' : 'playing' });
    if (!ok) err('동시에 다른 요청이 처리되었습니다.', 409);
    return { ok: true, skipped: seat };
  },
};

async function handle(store, user, body) {
  if (!user) err('로그인이 필요합니다.', 401);
  const op = ops[body?.op];
  if (!op) err('알 수 없는 요청', 400);
  return op(store, user, body || {});
}

// 테스트·로컬 개발용 메모리 저장소 (Supabase와 같은 의미)
function memoryStore() {
  const rooms = new Map(), players = new Map(), secrets = new Map(), privates = new Map();
  let n = 0;
  const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
  return {
    _dump: () => ({ rooms, players, secrets, privates }),
    async getRoomByCode(code) { return clone([...rooms.values()].find((r) => r.code === code) || null); },
    async getRoom(id) { return clone(rooms.get(id) || null); },
    async insertRoom(r) { const row = { ...r, id: 'room' + ++n }; rooms.set(row.id, row); return clone(row); },
    async touchRoom(id) { const r = rooms.get(id); if (r) r.updated_at = Date.now(); },
    async setHost(id, u) { rooms.get(id).host = u; },
    async deleteRoom(id) { rooms.delete(id); players.delete(id); secrets.delete(id); privates.delete(id); },
    async getPlayers(id) { return clone([...(players.get(id) || new Map()).values()]); },
    async upsertPlayer(p) { if (!players.has(p.room_id)) players.set(p.room_id, new Map()); players.get(p.room_id).set(p.user_id, clone(p)); },
    async deletePlayer(id, u) { players.get(id)?.delete(u); },
    async getSecret(id) { return clone(secrets.get(id) || null); },
    async commit(id, expected, { state, public: pub, privates: privs, status }) {
      const r = rooms.get(id);
      if (!r || r.version !== expected) return false;
      r.version++; r.public_state = clone(pub); r.status = status;
      secrets.set(id, clone(state));
      const m = new Map(); for (const p of privs) m.set(p.user_id, { ...clone(p), version: r.version }); privates.set(id, m);
      return true;
    },
    async readPrivate(id, u) { return clone(privates.get(id)?.get(u) || null); },
  };
}

// ===== server/edge-main.js =====
// ---- Supabase Edge Function 진입점 (build-edge.mjs가 엔진·AI·서버 로직과 합쳐 index.ts를 만든다) ----

registerCards(CARD_DATA);

const URL_ = Deno.env.get('SUPABASE_URL');
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const ANON = Deno.env.get('SUPABASE_ANON_KEY');
const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const store = {
  async getRoomByCode(code) { return must(await admin.from('rooms').select('*').eq('code', code).maybeSingle()); },
  async getRoom(id) { return must(await admin.from('rooms').select('*').eq('id', id).maybeSingle()); },
  async insertRoom(r) { return must(await admin.from('rooms').insert(r).select().single()); },
  async touchRoom(id) { must(await admin.from('rooms').update({ updated_at: new Date().toISOString() }).eq('id', id)); },
  async setHost(id, u) { must(await admin.from('rooms').update({ host: u }).eq('id', id)); },
  async deleteRoom(id) { must(await admin.from('rooms').delete().eq('id', id)); },
  async getPlayers(id) { return must(await admin.from('room_players').select('*').eq('room_id', id)); },
  async upsertPlayer(p) {
    const { error } = await admin.from('room_players').upsert(p, { onConflict: 'room_id,user_id' });
    if (error) throw new ServerError(error.code === '23505' ? '자리가 겹쳤습니다. 다시 시도하세요.' : error.message, 409);
  },
  async deletePlayer(id, u) { must(await admin.from('room_players').delete().eq('room_id', id).eq('user_id', u)); },
  async getSecret(id) { const r = must(await admin.from('game_secrets').select('state').eq('room_id', id).maybeSingle()); return r ? r.state : null; },
  async commit(id, expected, { state, public: pub, privates, status }) {
    return must(await admin.rpc('deep_commit', { p_room: id, p_expected: expected, p_state: state, p_public: pub, p_private: privates, p_status: status }));
  },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
    const userClient = createClient(URL_, ANON, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
    const { data: { user } } = await userClient.auth.getUser(token);
    const body = await req.json();
    const out = await handle(store, user?.id, body);
    return json(out);
  } catch (e) {
    const status = e instanceof ServerError ? e.status : 500;
    if (status === 500) console.error(e);
    return json({ error: e.message || '서버 오류' }, status);
  }
});

