// THE DEEP 규칙 엔진 자동화 테스트 — 실행: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../js/engine.js';
import { aiAction } from '../js/ai.js';

const data = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url)));
E.registerCards(data);

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
const newGame = (n = 3, seed = 1) => E.createGame({ players: P(n), seed, startPlayer: 0 });

// 현재 플레이어 손패를 지정 카드로 교체 (테스트용)
function setHand(s, ids) {
  const p = E.curPlayer(s);
  p.deck.push(...p.hand); p.hand = [];
  for (const id of ids) { const uid = 'c' + s.nextUid++; s.cards[uid] = id; p.hand.push(uid); }
}
function putTop(s, z, id) { const uid = 'c' + s.nextUid++; s.cards[uid] = id; s.zones[z].deck.unshift(uid); return uid; }
const act = (s, a) => E.applyAction(s, { p: s.current, ...a });
const total = (s) => {
  // 카드 보존: 모든 uid는 정확히 한 장소에만 있어야 한다
  const where = [];
  s.zones.forEach((z) => where.push(...z.deck));
  where.push(...s.legends.faceUp.filter(Boolean), ...s.legends.deck, ...s.gearDeck, ...s.market.filter(Boolean));
  Object.values(s.basic).forEach((a) => where.push(...a));
  s.players.forEach((p) => where.push(...p.deck, ...p.hand, ...p.discard, ...p.play, ...p.legends, ...p.scrapped));
  return where;
};

test('카드 데이터: 룰북의 구성품 수와 일치', () => {
  assert.equal(data.zones.length, 5);
  assert.equal(data.catches.reduce((a, c) => a + c.count, 0), 40);
  assert.equal(data.legends.length, 6);
  assert.equal(data.starters.reduce((a, c) => a + c.countPerPlayer, 0) * 4, 40);
  assert.equal(data.basicGear.reduce((a, c) => a + c.count, 0), 24);
  assert.equal(data.specialGear.reduce((a, c) => a + c.count, 0), 24);
  assert.deepEqual(data.zones.map((z) => z.depth), [0, 2, 4, 6, 8]);
  const L = Object.fromEntries(data.legends.map((l) => [l.id, [l.zone, l.strength, l.depth]]));
  assert.deepEqual(L.sea_serpent, [1, 9, 2]); assert.deepEqual(L.kraken, [2, 7, 4]); assert.deepEqual(L.lantern_queen, [2, 7, 4]);
  assert.deepEqual(L.glass_giant, [3, 5, 6]); assert.deepEqual(L.old_ironjaw, [3, 6, 6]); assert.deepEqual(L.leviathan, [4, 4, 8]);
  const cost = Object.fromEntries([...data.basicGear, ...data.specialGear].map((g) => [g.id, g.cost]));
  assert.deepEqual(cost, { lead_weights: 2, strong_line: 2, tackle_box: 3, deckhand: 3, ice_box: 3, motorboat: 4, braided_line: 4, research_grant: 4, sonar: 5, net: 5, harpoon: 6, floodlight: 6, bathysphere: 9, submarine: 10 });
});

test('준비: 해역 더미·전설·시장·시작 덱', () => {
  const s = newGame(3);
  assert.deepEqual(s.zones.map((z) => z.deck.length), [10, 8, 8, 8, 6]);
  assert.equal(s.legends.faceUp.length, 3); assert.equal(s.legends.deck.length, 3);
  assert.equal(s.basic.lead_weights.length, 12); assert.equal(s.basic.strong_line.length, 12);
  assert.equal(s.market.filter(Boolean).length, 5); assert.equal(s.gearDeck.length, 19);
  for (const p of s.players) {
    assert.equal(p.hand.length, 5); assert.equal(p.deck.length, 5);
    const ids = [...p.hand, ...p.deck].map((u) => s.cards[u]).sort();
    assert.equal(ids.filter((x) => x === 'oars').length, 4);
    assert.equal(ids.filter((x) => x === 'hand_line').length, 4);
    assert.equal(ids.filter((x) => x === 'spare_change').length, 2);
  }
  assert.equal(s.phase, 'play'); assert.equal(s.current, 0);
});

test('PLAY: 깊이·줄 힘·코인 합산, 손을 모두 내야 잠수', () => {
  const s = newGame();
  setHand(s, ['oars', 'oars', 'hand_line', 'motorboat', 'mackerel']); // 고등어 = 미끼(+2 줄)
  act(s, { type: 'play', uid: E.curPlayer(s).hand[0] });
  assert.throws(() => act(s, { type: 'dive' }), /모두 내야/);
  act(s, { type: 'playAll' });
  assert.equal(s.turn.depth, 5); assert.equal(s.turn.line, 3); assert.equal(s.turn.coins, 0);
  act(s, { type: 'dive' });
  assert.equal(s.phase, 'catch');
  assert.equal(E.deepestZone(5), 2); // 룰북 예시: 깊이 5 → 자정 구역
});

test('PLAY: 카드 뽑기 아이콘(갑판원)으로 뽑은 카드도 내야 한다', () => {
  const s = newGame();
  const p = E.curPlayer(s);
  setHand(s, ['deckhand']);
  const before = p.deck.length;
  act(s, { type: 'play', uid: p.hand[0] });
  assert.equal(p.hand.length, 2); assert.equal(p.deck.length, before - 2);
  assert.throws(() => act(s, { type: 'dive' }));
  act(s, { type: 'playAll' }); act(s, { type: 'dive' });
});

test('CATCH: 깊이·줄 힘 조건, 판매 시 코인과 더미 맨 아래, 다음 카드 공개', () => {
  const s = newGame();
  setHand(s, ['oars', 'oars', 'hand_line', 'hand_line', 'hand_line']);
  act(s, { type: 'playAll' }); act(s, { type: 'dive' });
  const viper = putTop(s, 2, 'viperfish'); // 자정(깊이4) → 깊이 2로는 불가
  assert.equal(E.catchCheck(s, 2).ok, false);
  const hatch = putTop(s, 1, 'hatchetfish'); // 힘 3 ≤ 줄 3
  const second = s.zones[1].deck[1];
  assert.equal(E.catchCheck(s, 1).ok, true);
  act(s, { type: 'catch', zone: 1, mode: 'sell' });
  assert.equal(s.turn.coins, 3);
  assert.equal(s.zones[1].deck.at(-1), hatch);
  assert.equal(s.zones[1].deck[0], second);
  // 한 턴에 한 번만
  assert.equal(E.catchCheck(s, 0).ok, false);
  assert.throws(() => act(s, { type: 'catch', zone: 0, mode: 'sell' }));
  void viper;
});

test('CATCH: 줄 힘이 부족하면 잡을 수 없다', () => {
  const s = newGame();
  setHand(s, ['oars', 'oars', 'hand_line', 'spare_change', 'spare_change']);
  act(s, { type: 'playAll' }); act(s, { type: 'dive' });
  putTop(s, 1, 'firefly_squid');
  const c = E.catchCheck(s, 1);
  assert.equal(c.ok, false); assert.match(c.reason, /줄 힘 3/);
});

test('미끼: 보너스 있는 생물만, 버림 더미로, 낼 때 보너스만 준다', () => {
  const s = newGame();
  setHand(s, ['hand_line', 'hand_line', 'oars', 'oars', 'spare_change']);
  act(s, { type: 'playAll' }); act(s, { type: 'dive' });
  putTop(s, 0, 'mahi_mahi');
  assert.throws(() => act(s, { type: 'catch', zone: 0, mode: 'bait' }), /미끼/);
  const lan = putTop(s, 1, 'lanternfish');
  const p = E.curPlayer(s);
  act(s, { type: 'catch', zone: 1, mode: 'bait' });
  assert.ok(p.discard.includes(lan));
  assert.equal(s.turn.coins, 1); // 미끼로 보관하면 판매 가치 없음
  assert.ok(!s.zones[1].deck.includes(lan));
  // 다음에 낼 때: +1 깊이 +2 줄, 코인/힘 없음
  const g = E.cardGives(s, lan);
  assert.deepEqual([g.depth, g.line, g.coins], [1, 2, 0]);
});

test('아이스박스: 판매한 생물마다 +1 (2장이면 +2), 미끼는 제외', () => {
  const s = newGame();
  setHand(s, ['ice_box', 'ice_box', 'net', 'hand_line', 'hand_line']);
  act(s, { type: 'playAll' }); act(s, { type: 'dive' });
  assert.equal(s.turn.coins, 2); // 아이스박스 각 +1 코인
  putTop(s, 0, 'mackerel');
  act(s, { type: 'catch', zone: 0, mode: 'sell' }); // 2 + 2
  assert.equal(s.turn.coins, 6);
  putTop(s, 0, 'sardine');
  act(s, { type: 'catch', zone: 0, mode: 'bait' });
  assert.equal(s.turn.coins, 6);
});

test('그물: 햇빛/황혼에서 추가 잡기, 2장이면 2번, 전설은 불가', () => {
  const s = newGame();
  setHand(s, ['net', 'net', 'harpoon', 'braided_line', 'lead_weights']); // 줄 1+1+4+3=9, 깊이 2
  act(s, { type: 'playAll' }); act(s, { type: 'dive' });
  assert.equal(s.turn.nets, 2); assert.equal(s.turn.line, 9);
  // 바다뱀을 공개 전설에 둔다
  const ss = Object.keys(s.cards).find((u) => s.cards[u] === 'sea_serpent');
  const where = s.legends.faceUp.indexOf(ss);
  if (where < 0) { const i = s.legends.deck.indexOf(ss); s.legends.deck[i] = s.legends.faceUp[0]; s.legends.faceUp[0] = ss; }
  const slot = s.legends.faceUp.indexOf(ss);
  act(s, { type: 'catch', zone: 0, mode: 'sell' });
  act(s, { type: 'catch', zone: 1, mode: 'sell' });
  assert.equal(s.turn.netUsed, 2); assert.equal(s.turn.mainUsed, false);
  assert.ok(E.legendCheck(s, slot).ok); // 본 잡기는 아직 남음
  act(s, { type: 'legend', slot });
  assert.equal(E.curPlayer(s).legends.length, 1);
  assert.equal(E.catchCheck(s, 0).ok, false);
  // 반대로: 전설을 먼저 잡아도 그물 잡기는 가능
  const s2 = newGame(3, 7);
  setHand(s2, ['net', 'harpoon', 'braided_line', 'strong_line', 'lead_weights']);
  act(s2, { type: 'playAll' }); act(s2, { type: 'dive' });
  const s2ss = Object.keys(s2.cards).find((u) => s2.cards[u] === 'sea_serpent');
  if (!s2.legends.faceUp.includes(s2ss)) { const i = s2.legends.deck.indexOf(s2ss); s2.legends.deck[i] = s2.legends.faceUp[1]; s2.legends.faceUp[1] = s2ss; }
  act(s2, { type: 'legend', slot: s2.legends.faceUp.indexOf(s2ss) });
  assert.ok(E.catchCheck(s2, 1).ok);
  assert.equal(E.catchCheck(s2, 1).slot, 'net');
});

test('그물 잡기는 깊은 해역에 쓸 수 없다', () => {
  const s = newGame();
  setHand(s, ['net', 'motorboat', 'oars', 'harpoon', 'hand_line']); // 깊이 4, 줄 6
  act(s, { type: 'playAll' }); act(s, { type: 'dive' });
  putTop(s, 2, 'viperfish');
  act(s, { type: 'catch', zone: 2, mode: 'sell' }); // 본 잡기
  putTop(s, 2, 'viperfish');
  assert.equal(E.catchCheck(s, 2).ok, false);
  assert.equal(E.catchCheck(s, 0).ok, true);
});

test('전설: 해역 깊이와 줄 힘 모두 필요, 빈 자리는 뒷면 더미에서 공개', () => {
  const s = newGame();
  const lev = Object.keys(s.cards).find((u) => s.cards[u] === 'leviathan');
  if (!s.legends.faceUp.includes(lev)) { const i = s.legends.deck.indexOf(lev); s.legends.deck[i] = s.legends.faceUp[2]; s.legends.faceUp[2] = lev; }
  const slot = s.legends.faceUp.indexOf(lev);
  setHand(s, ['bathysphere', 'motorboat', 'harpoon', 'spare_change', 'spare_change']); // 깊이 8, 줄 4
  act(s, { type: 'playAll' }); act(s, { type: 'dive' });
  assert.ok(E.legendCheck(s, slot).ok);
  const nextTop = s.legends.deck[0];
  act(s, { type: 'legend', slot });
  assert.equal(s.legends.faceUp[slot], nextTop);
  assert.equal(s.legends.deck.length, 2);
  // 깊이 부족
  const s2 = newGame();
  const lev2 = Object.keys(s2.cards).find((u) => s2.cards[u] === 'leviathan');
  if (!s2.legends.faceUp.includes(lev2)) { const i = s2.legends.deck.indexOf(lev2); s2.legends.deck[i] = s2.legends.faceUp[0]; s2.legends.faceUp[0] = lev2; }
  setHand(s2, ['bathysphere', 'oars', 'harpoon', 'braided_line', 'spare_change']); // 깊이 6
  act(s2, { type: 'playAll' }); act(s2, { type: 'dive' });
  assert.equal(E.legendCheck(s2, s2.legends.faceUp.indexOf(lev2)).ok, false);
});

test('BUY: 가격, 여러 장 구매, 버림 더미로, 시장 빈자리는 구매 후 당김', () => {
  const s = newGame();
  setHand(s, ['research_grant', 'research_grant', 'spare_change', 'oars', 'hand_line']); // 7 코인
  act(s, { type: 'playAll' }); act(s, { type: 'dive' }); act(s, { type: 'endCatch' });
  const p = E.curPlayer(s);
  act(s, { type: 'buy', source: 'basic', id: 'lead_weights' });
  assert.equal(s.turn.coins, 5); assert.equal(s.basic.lead_weights.length, 11);
  const idx = s.market.findIndex((u) => u && E.cardDef(s, u).cost <= 5);
  if (idx >= 0) {
    const u = s.market[idx];
    act(s, { type: 'buy', source: 'market', index: idx });
    assert.equal(s.market[idx], null);
    assert.ok(p.discard.includes(u));
  }
  while (s.turn.coins >= 2) act(s, { type: 'buy', source: 'basic', id: 'strong_line' });
  assert.throws(() => act(s, { type: 'buy', source: 'basic', id: 'strong_line' }), /코인/);
});

test('시작 카드 제거: 구매한 턴에만, 이번 턴 낸 시작 카드 1장만', () => {
  const s = newGame();
  setHand(s, ['spare_change', 'spare_change', 'oars', 'hand_line', 'motorboat']);
  act(s, { type: 'playAll' }); act(s, { type: 'dive' }); act(s, { type: 'endCatch' });
  const p = E.curPlayer(s);
  const oar = p.play.find((u) => s.cards[u] === 'oars');
  const boat = p.play.find((u) => s.cards[u] === 'motorboat');
  assert.equal(E.scrapCheck(s, oar).ok, false); // 아직 안 삼
  act(s, { type: 'buy', source: 'basic', id: 'strong_line' });
  assert.equal(E.scrapCheck(s, boat).ok, false); // 시작 카드 아님
  act(s, { type: 'scrap', uid: oar });
  assert.ok(p.scrapped.includes(oar)); assert.ok(!p.play.includes(oar));
  const hl = p.play.find((u) => s.cards[u] === 'hand_line');
  assert.equal(E.scrapCheck(s, hl).ok, false); // 한 장만
  act(s, { type: 'endTurn' });
  assert.ok(![...p.deck, ...p.hand, ...p.discard].includes(oar));
});

test('정리: 버리고 5장, 코인 소멸, 시장이 흘러간다', () => {
  const s = newGame();
  const m0 = [...s.market];
  const deckTop = s.gearDeck[0];
  setHand(s, ['oars', 'oars', 'oars', 'hand_line', 'spare_change']);
  act(s, { type: 'playAll' }); act(s, { type: 'dive' }); act(s, { type: 'endTurn' });
  const p = s.players[0];
  assert.equal(p.hand.length, 5); assert.equal(p.play.length, 0);
  assert.deepEqual(s.market, [...m0.slice(1), deckTop]);
  assert.equal(s.gearDeck.at(-1), m0[0]);
  assert.equal(s.current, 1); assert.equal(s.turn.coins, 0);
});

test('정리: 구매로 빈 시장 자리 → 당긴 뒤 다시 흘러감', () => {
  const s = newGame();
  setHand(s, ['research_grant', 'research_grant', 'research_grant', 'oars', 'oars']); // 9 코인
  act(s, { type: 'playAll' }); act(s, { type: 'dive' }); act(s, { type: 'endCatch' });
  const m = [...s.market];
  const cheap = m.findIndex((u) => E.cardDef(s, u).cost <= 9);
  act(s, { type: 'buy', source: 'market', index: cheap });
  const g0 = s.gearDeck[0], g1 = s.gearDeck[1];
  act(s, { type: 'endTurn' });
  const rest = m.filter((_, i) => i !== cheap);
  // 구매 후 당김: [rest..., g0] → 흘러감: 왼쪽 제거 → [rest[1..], g0, g1]
  assert.deepEqual(s.market, [...rest.slice(1), g0, g1]);
  assert.equal(s.gearDeck.at(-1), rest[0]);
});

test('덱이 떨어지면 버림 더미를 섞어 새 덱', () => {
  const s = newGame();
  const p = E.curPlayer(s);
  act(s, { type: 'playAll' }); act(s, { type: 'dive' }); act(s, { type: 'endTurn' });
  assert.equal(p.deck.length, 0); assert.equal(p.discard.length, 5);
  // 다른 플레이어 턴 진행
  for (let k = 0; k < 2; k++) { act(s, { type: 'playAll' }); act(s, { type: 'dive' }); act(s, { type: 'endTurn' }); }
  act(s, { type: 'playAll' }); act(s, { type: 'dive' }); act(s, { type: 'endTurn' });
  assert.equal(p.hand.length, 5);
  assert.equal(p.deck.length + p.discard.length + p.hand.length, 10);
});

function forceLegend(s, slotPick = 0) {
  // 현재 플레이어가 공개 전설 하나를 바로 얻는다(테스트용 단축)
  setHand(s, ['submarine', 'bathysphere', 'harpoon', 'braided_line', 'strong_line']);
  act(s, { type: 'playAll' }); act(s, { type: 'dive' });
  let slot = s.legends.faceUp.findIndex((u, i) => u && i >= slotPick && E.legendCheck(s, i).ok);
  if (slot < 0) slot = s.legends.faceUp.findIndex((u, i) => u && E.legendCheck(s, i).ok);
  act(s, { type: 'legend', slot });
  act(s, { type: 'endTurn' });
}
function passTurn(s) { act(s, { type: 'playAll' }); act(s, { type: 'dive' }); act(s, { type: 'endTurn' }); }

test('종료(3인): 2번째 전설 → 라운드를 마저 끝내고 종료', () => {
  const s = newGame(3);
  forceLegend(s); passTurn(s); passTurn(s); // 라운드 1
  forceLegend(s); // P0 2장 → 트리거
  assert.equal(s.endTriggered, true); assert.equal(s.gameOver, false);
  passTurn(s); // P1
  assert.equal(s.gameOver, false);
  passTurn(s); // P2 → 라운드 끝
  assert.equal(s.gameOver, true);
  assert.deepEqual(s.result.winners, [0]);
});

test('종료(2인)는 전설 3장, (4인)은 2장', () => {
  const s = newGame(2);
  forceLegend(s); passTurn(s); forceLegend(s); passTurn(s);
  assert.equal(s.endTriggered, false);
  forceLegend(s); assert.equal(s.endTriggered, true);
  passTurn(s); assert.equal(s.gameOver, true);
  const s4 = newGame(4);
  forceLegend(s4); passTurn(s4); passTurn(s4); passTurn(s4); forceLegend(s4);
  assert.equal(s4.endTriggered, true);
});

test('마지막 플레이어가 트리거하면 즉시(그 라운드 끝) 종료', () => {
  const s = newGame(3);
  passTurn(s); passTurn(s); forceLegend(s); // P2 1장
  passTurn(s); passTurn(s); forceLegend(s); // P2 2장, P2가 라운드 마지막
  assert.equal(s.gameOver, true);
});

test('동점: 가장 깊은 전설 → 그래도 같으면 공동 승리', () => {
  const s = newGame(3);
  const id = (u) => s.cards[u];
  const mk = (lid) => Object.keys(s.cards).find((u) => id(u) === lid);
  s.players[0].legends = [mk('sea_serpent'), mk('kraken')];
  s.players[1].legends = [mk('glass_giant'), mk('lantern_queen')];
  s.players[2].legends = [mk('leviathan')];
  s.endTriggered = true; s.current = 2; s.phase = 'buy';
  act(s, { type: 'endTurn' });
  assert.deepEqual(s.result.winners, [1]);
  const t = newGame(3);
  const mk2 = (lid) => Object.keys(t.cards).find((u) => t.cards[u] === lid);
  t.players[0].legends = [mk2('kraken'), mk2('sea_serpent')];
  t.players[1].legends = [mk2('lantern_queen'), mk2('sea_serpent')];
  t.endTriggered = true; t.current = 2; t.phase = 'buy';
  act(t, { type: 'endTurn' });
  assert.deepEqual(t.result.winners, [0, 1]); assert.equal(t.result.shared, true);
});

test('턴 소유권: 다른 사람 차례에는 행동 불가', () => {
  const s = newGame();
  assert.throws(() => E.applyAction(s, { p: 1, type: 'playAll' }), /차례/);
});

test('비공개 정보: 다른 사람 손패와 모든 덱 순서는 뷰에 없다', () => {
  const s = newGame();
  const v = E.viewFor(s, 1);
  assert.equal(v.players[0].hand, null); assert.ok(Array.isArray(v.players[1].hand));
  const json = JSON.stringify(v);
  for (const u of s.players[0].hand) assert.ok(!(u in v.cards), '상대 손패 정체 노출');
  for (const u of s.players[0].deck) assert.ok(!json.includes('"' + u + '"'), '덱 uid 노출');
  for (const z of s.zones) for (const u of z.deck.slice(1)) assert.ok(!json.includes('"' + u + '"'));
  for (const u of s.legends.deck) assert.ok(!json.includes('"' + u + '"'));
  for (const u of s.gearDeck) assert.ok(!json.includes('"' + u + '"'));
  assert.ok(!('rng' in v));
});

test('AI: 2~4인, 3단계 난이도로 수백 판을 불가능한 행동 없이 끝까지', () => {
  const levels = ['easy', 'normal', 'hard'];
  let games = 0, turns = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const n = 2 + (seed % 3);
    const players = Array.from({ length: n }, (_, i) => ({ id: 'a' + i, name: 'AI' + i, ai: true, level: levels[(seed + i) % 3] }));
    const s = E.createGame({ players, seed });
    const totalCards = Object.keys(s.cards).length;
    let steps = 0;
    while (!s.gameOver) {
      const lv = s.players[s.current].level;
      const a = aiAction(s, s.current, lv, () => 0.5);
      E.applyAction(s, a); // 불가능한 행동이면 여기서 예외 → 테스트 실패
      if (a.type === 'endTurn') turns++;
      if (++steps > 20000) assert.fail('게임이 끝나지 않음 seed=' + seed);
    }
    const all = total(s);
    assert.equal(all.length, totalCards, '카드 보존 seed=' + seed);
    assert.equal(new Set(all).size, totalCards, '중복 카드 seed=' + seed);
    const need = E.legendsToEnd(n);
    assert.ok(s.players.some((p) => p.legends.length >= need) || !s.legends.faceUp.some(Boolean));
    games++;
  }
  console.log(`  AI ${games}판 완료, 평균 ${(turns / games).toFixed(1)}턴`);
});

test('AI 난이도: 고급이 초보보다 더 자주 이긴다', () => {
  let hard = 0, easy = 0;
  for (let seed = 1000; seed < 1120; seed++) {
    const players = [{ id: 'h', name: 'H', ai: true, level: 'hard' }, { id: 'e', name: 'E', ai: true, level: 'easy' }];
    const s = E.createGame({ players, seed, startPlayer: seed % 2 });
    let r = 0;
    while (!s.gameOver) { E.applyAction(s, aiAction(s, s.current, s.players[s.current].level, () => ((r = (r * 9301 + 49297) % 233280) / 233280))); }
    if (s.result.winners.includes(0)) hard++;
    if (s.result.winners.includes(1)) easy++;
  }
  console.log(`  고급 ${hard}승 / 초보 ${easy}승`);
  assert.ok(hard > easy);
});
