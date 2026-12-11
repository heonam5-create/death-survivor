// 온라인 권위 서버 로직 테스트 (메모리 저장소 — Supabase와 같은 커밋 의미)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../js/engine.js';
import { handle, memoryStore } from '../server/core.js';
import { aiAction } from '../js/ai.js';

E.registerCards(JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url))));
const call = (st, u, body) => handle(st, u, body);

async function setup3() {
  const st = memoryStore();
  const r = await call(st, 'A', { op: 'create', nickname: '방장', maxPlayers: 3 });
  await call(st, 'B', { op: 'join', code: r.code, nickname: '둘' });
  await call(st, 'C', { op: 'join', code: r.code.toLowerCase(), nickname: '셋' });
  return { st, roomId: r.roomId, code: r.code };
}

test('방 만들기 / 코드로 참가 / 가득 참 / 재접속', async () => {
  const { st, roomId, code } = await setup3();
  const players = await st.getPlayers(roomId);
  assert.equal(players.length, 3);
  assert.deepEqual(players.map((p) => p.seat).sort(), [0, 1, 2]);
  await assert.rejects(call(st, 'D', { op: 'join', code, nickname: '넷' }), /가득/);
  const again = await call(st, 'B', { op: 'join', code, nickname: '둘' });
  assert.equal(again.rejoined, true); assert.equal(again.seat, 1);
  await assert.rejects(call(st, 'X', { op: 'join', code: 'ZZZZZ' }), /찾을 수 없/);
});

test('준비 안 된 참가자가 있으면 시작 불가, 방장만 시작', async () => {
  const { st, roomId } = await setup3();
  await assert.rejects(call(st, 'B', { op: 'start', roomId }), /방장만/);
  await assert.rejects(call(st, 'A', { op: 'start', roomId }), /준비/);
  await call(st, 'B', { op: 'ready', roomId, ready: true });
  await call(st, 'C', { op: 'ready', roomId, ready: true });
  await call(st, 'A', { op: 'start', roomId, startPlayer: 0 });
  const room = await st.getRoom(roomId);
  assert.equal(room.status, 'playing');
  await assert.rejects(call(st, 'D', { op: 'join', code: room.code }), /시작된/);
});

async function started() {
  const s = await setup3();
  await call(s.st, 'B', { op: 'ready', roomId: s.roomId, ready: true });
  await call(s.st, 'C', { op: 'ready', roomId: s.roomId, ready: true });
  await call(s.st, 'A', { op: 'start', roomId: s.roomId, startPlayer: 0 });
  return s;
}
const users = ['A', 'B', 'C'];

test('3명 모두 같은 공개 상태, 손패는 본인만', async () => {
  const { st, roomId } = await started();
  const room = await st.getRoom(roomId);
  const pub = room.public_state;
  assert.ok(pub.players.every((p) => p.hand === null), '공개 상태에 손패 없음');
  const secret = await st.getSecret(roomId);
  const json = JSON.stringify(pub);
  for (const p of secret.players) for (const u of [...p.hand, ...p.deck]) assert.ok(!(u in pub.cards));
  for (const z of secret.zones) for (const u of z.deck.slice(1)) assert.ok(!json.includes(`"${u}"`));
  for (let i = 0; i < 3; i++) {
    const priv = await st.readPrivate(roomId, users[i]);
    assert.deepEqual(priv.hand, secret.players[i].hand);
    assert.equal(priv.version, room.version);
  }
});

test('턴 소유권은 서버가 확인, 클라이언트가 보낸 p는 무시', async () => {
  const { st, roomId } = await started();
  await assert.rejects(call(st, 'B', { op: 'action', roomId, action: { type: 'playAll', p: 0 } }), /차례/);
  await assert.rejects(call(st, 'Z', { op: 'action', roomId, action: { type: 'playAll' } }), /참가자/);
  const r = await call(st, 'A', { op: 'action', roomId, action: { type: 'playAll', p: 2 }, actionId: 'a1' });
  assert.equal(r.ok, true);
});

test('같은 행동 중복 전송(더블 클릭/재전송)은 한 번만 적용', async () => {
  const { st, roomId } = await started();
  await call(st, 'A', { op: 'action', roomId, action: { type: 'playAll' }, actionId: 'x1' });
  await call(st, 'A', { op: 'action', roomId, action: { type: 'dive' }, actionId: 'x2' });
  await call(st, 'A', { op: 'action', roomId, action: { type: 'endCatch' }, actionId: 'x3' });
  const before = await st.getSecret(roomId);
  await call(st, 'A', { op: 'action', roomId, action: { type: 'buy', source: 'basic', id: 'lead_weights' }, actionId: 'buy1' }).catch(() => {});
  const mid = await st.getSecret(roomId);
  const dup = await call(st, 'A', { op: 'action', roomId, action: { type: 'buy', source: 'basic', id: 'lead_weights' }, actionId: 'buy1' }).catch((e) => ({ e }));
  const after = await st.getSecret(roomId);
  if (mid.turn.bought.length) { assert.equal(dup.duplicate, true); assert.equal(after.turn.bought.length, 1); }
  assert.ok(before.turn.coins >= after.turn.coins);
  // 동시에 두 요청: 하나만 성공하거나 둘 다 순서대로 적용되며 상태가 깨지지 않음
  const res = await Promise.allSettled([
    call(st, 'A', { op: 'action', roomId, action: { type: 'endTurn' }, actionId: 'e1' }),
    call(st, 'A', { op: 'action', roomId, action: { type: 'endTurn' }, actionId: 'e1' }),
  ]);
  const s = await st.getSecret(roomId);
  assert.equal(s.current, 1, '턴이 한 번만 넘어감');
  assert.ok(res.some((r) => r.status === 'fulfilled'));
});

test('규칙 위반 행동은 거부되고 상태 불변', async () => {
  const { st, roomId } = await started();
  const v0 = (await st.getRoom(roomId)).version;
  await assert.rejects(call(st, 'A', { op: 'action', roomId, action: { type: 'dive' } }), /모두 내야/);
  await assert.rejects(call(st, 'A', { op: 'action', roomId, action: { type: 'buy', source: 'basic', id: 'lead_weights' } }), /구매 단계/);
  await assert.rejects(call(st, 'A', { op: 'action', roomId, action: { type: 'hack', coins: 99 } }), /알 수 없는/);
  assert.equal((await st.getRoom(roomId)).version, v0);
});

test('온라인 3인 한 판을 끝까지 (AI가 각 사람 대신 서버 API로만 행동)', async () => {
  const { st, roomId } = await started();
  let guard = 0;
  for (;;) {
    const room = await st.getRoom(roomId);
    if (room.status === 'over') break;
    const secret = await st.getSecret(roomId); // 테스트 편의상 AI 결정에만 사용
    const seat = secret.current;
    const a = aiAction(secret, seat, 'normal');
    delete a.p;
    await call(st, users[seat], { op: 'action', roomId, action: a, actionId: 'g' + guard });
    // 매 단계 모든 사람의 비공개 손패 = 실제 손패
    if (guard % 25 === 0) {
      const s2 = await st.getSecret(roomId);
      for (let i = 0; i < 3; i++) assert.deepEqual((await st.readPrivate(roomId, users[i])).hand, s2.players[i].hand);
    }
    if (++guard > 5000) assert.fail('안 끝남');
  }
  const room = await st.getRoom(roomId);
  assert.ok(room.public_state.gameOver);
  assert.ok(room.public_state.result.winners.length >= 1);
  await assert.rejects(call(st, 'A', { op: 'action', roomId, action: { type: 'playAll' } }), /끝났/);
});

test('접속 끊김: 60초 지나면 다른 사람이 대신 진행(자동) 가능', async () => {
  const { st, roomId } = await started();
  await assert.rejects(call(st, 'B', { op: 'skip', roomId }), /접속 중/);
  const ps = await st.getPlayers(roomId);
  const a = ps.find((p) => p.user_id === 'A');
  await st.upsertPlayer({ ...a, last_seen: new Date(Date.now() - 120000).toISOString() });
  const r = await call(st, 'B', { op: 'skip', roomId });
  assert.equal(r.skipped, 0);
  assert.equal((await st.getSecret(roomId)).current, 1);
});

test('대기실에서 나가기, 방장 위임, 마지막 사람이 나가면 방 삭제', async () => {
  const { st, roomId } = await setup3();
  await call(st, 'A', { op: 'leave', roomId });
  assert.equal((await st.getRoom(roomId)).host, 'B');
  await call(st, 'B', { op: 'leave', roomId });
  await call(st, 'C', { op: 'leave', roomId });
  assert.equal(await st.getRoom(roomId), null);
});
