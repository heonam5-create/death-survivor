// 온라인 대전 권위 서버 로직 (Supabase Edge Function에서 실행, 테스트에서는 메모리 저장소로 실행)
// 클라이언트는 상태를 직접 쓰지 못하고, 이 로직을 거친 행동만 반영된다.
import { createGame, applyAction, viewFor, RuleError, legendsToEnd } from '../js/engine.js';
import { aiAction } from '../js/ai.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const OFFLINE_MS = 60000;
export class ServerError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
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

export const ops = {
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

export async function handle(store, user, body) {
  if (!user) err('로그인이 필요합니다.', 401);
  const op = ops[body?.op];
  if (!op) err('알 수 없는 요청', 400);
  return op(store, user, body || {});
}

// 테스트·로컬 개발용 메모리 저장소 (Supabase와 같은 의미)
export function memoryStore() {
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
export { legendsToEnd };
