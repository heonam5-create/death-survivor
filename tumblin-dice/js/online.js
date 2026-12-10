// 온라인 멀티플레이 모듈 — Firebase Realtime Database + 익명 로그인.
// 설계: 차례인 플레이어의 기기가 물리를 계산하고 궤적·충돌 이벤트·최종 상태를 업로드,
//       나머지는 같은 궤적을 재생 → 모든 화면에서 결과가 동일.
//       보안 규칙(database.rules.json)이 '차례인 사람만, 순서번호(seq)가 정확히 +1 일 때만' 기록을 허용 → 서버 검증.
import { firebaseConfig } from './firebase-config.js';

const FB = '10.12.2';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function isConfigured() { return !!(firebaseConfig.apiKey && firebaseConfig.databaseURL); }

// ───────── Firebase 어댑터 ─────────
class FirebaseAdapter {
  async init() {
    const appM = await import(`https://www.gstatic.com/firebasejs/${FB}/firebase-app.js`);
    const authM = await import(`https://www.gstatic.com/firebasejs/${FB}/firebase-auth.js`);
    const dbM = this.m = await import(`https://www.gstatic.com/firebasejs/${FB}/firebase-database.js`);
    const app = appM.initializeApp(firebaseConfig);
    const auth = authM.getAuth(app);
    this.db = dbM.getDatabase(app);
    const user = await new Promise((res, rej) => {
      const un = authM.onAuthStateChanged(auth, (u) => { if (u) { un(); res(u); } });
      authM.signInAnonymously(auth).catch(rej);
    });
    this.uid = user.uid;
    // 서버 시간 보정
    dbM.onValue(dbM.ref(this.db, '.info/serverTimeOffset'), s => { this.offset = s.val() || 0; });
    return this.uid;
  }
  r(p) { return this.m.ref(this.db, p); }
  async get(p) { const s = await this.m.get(this.r(p)); return s.val(); }
  set(p, v) { return this.m.set(this.r(p), v); }
  update(p, v) { return this.m.update(this.r(p), v); }
  remove(p) { return this.m.remove(this.r(p)); }
  on(p, cb) { return this.m.onValue(this.r(p), s => cb(s.val())); }
  async tx(p, fn) { const r = await this.m.runTransaction(this.r(p), fn, { applyLocally: false }); return { committed: r.committed, value: r.snapshot.val() }; }
  onDisconnectSet(p, v) { return this.m.onDisconnect(this.r(p)).set(v); }
  onConnected(cb) { return this.m.onValue(this.r('.info/connected'), s => cb(!!s.val())); }
  now() { return Date.now() + (this.offset || 0); }
}

// ───────── 로컬 어댑터 (같은 브라우저 여러 탭 테스트용: ?backend=local) ─────────
class LocalAdapter {
  async init() {
    this.key = 'td_local_db';
    this.bc = new BroadcastChannel('td_local');
    this.subs = [];
    this.bc.onmessage = () => setTimeout(() => this.fire(), 30);
    window.addEventListener('storage', (e) => { if (e.key === this.key) this.fire(); }); // localStorage 반영 후 확실히 갱신
    let uid = sessionStorage.getItem('td_local_uid');
    if (!uid) { uid = 'L' + Math.random().toString(36).slice(2, 9); sessionStorage.setItem('td_local_uid', uid); }
    this.uid = uid;
    this.disc = [];
    window.addEventListener('pagehide', () => { for (const [p, v] of this.disc) this.setSync(p, v); });
    return uid;
  }
  tree() { try { return JSON.parse(localStorage.getItem(this.key) || '{}'); } catch { return {}; } }
  save(t) { localStorage.setItem(this.key, JSON.stringify(t)); this.bc.postMessage(1); setTimeout(() => this.fire(), 0); }
  path(p) { return p.split('/').filter(Boolean); }
  read(t, p) { let o = t; for (const k of this.path(p)) { if (o == null) return null; o = o[k]; } return o ?? null; }
  write(t, p, v) { const ks = this.path(p); let o = t; for (let i = 0; i < ks.length - 1; i++) { if (typeof o[ks[i]] !== 'object' || o[ks[i]] === null) o[ks[i]] = {}; o = o[ks[i]]; } if (v === null || v === undefined) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = JSON.parse(JSON.stringify(v)); }
  async get(p) { return this.read(this.tree(), p); }
  setSync(p, v) { const t = this.tree(); this.write(t, p, v); this.save(t); }
  async set(p, v) { this.setSync(p, v); }
  async update(p, obj) { const t = this.tree(); for (const [k, v] of Object.entries(obj)) this.write(t, p + '/' + k, v); this.save(t); }
  async remove(p) { this.setSync(p, null); }
  on(p, cb) { const s = { p, cb, last: undefined }; this.subs.push(s); setTimeout(() => this.fire(), 0); return () => { this.subs = this.subs.filter(x => x !== s); }; }
  fire() { const t = this.tree(); for (const s of this.subs) { const v = JSON.stringify(this.read(t, s.p)); if (v !== s.last) { s.last = v; s.cb(JSON.parse(v)); } } }
  async tx(p, fn) { const t = this.tree(); const cur = this.read(t, p); const nv = fn(cur === null ? null : JSON.parse(JSON.stringify(cur))); if (nv === undefined) return { committed: false, value: cur }; this.write(t, p, nv); this.save(t); return { committed: true, value: nv }; }
  onDisconnectSet(p, v) { this.disc.push([p, v]); }
  onConnected(cb) { cb(true); return () => { }; }
  now() { return Date.now(); }
}

// ───────── 방 / 대전 API ─────────
export class Online {
  constructor() { this.unsubs = []; this.code = null; this.uid = null; this.backend = null; }

  async init() {
    if (this.uid) return this.uid;
    const local = new URLSearchParams(location.search).get('backend') === 'local';
    if (!local && !isConfigured()) throw new Error('NOT_CONFIGURED');
    this.backend = local ? new LocalAdapter() : new FirebaseAdapter();
    this.uid = await this.backend.init();
    return this.uid;
  }

  genCode() { let s = ''; for (let i = 0; i < 5; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return s; }

  async createRoom({ name, board, rounds }) {
    const b = this.backend;
    for (let k = 0; k < 6; k++) {
      const code = this.genCode();
      const res = await b.tx(`rooms/${code}/meta`, cur => cur ? undefined : { host: this.uid, board, rounds, status: 'lobby', created: b.now(), ver: 1 });
      if (res.committed) { await this.joinRoom(code, name); return code; }
    }
    throw new Error('방 코드를 만들지 못했습니다');
  }

  async joinRoom(code, name) {
    const b = this.backend;
    code = code.toUpperCase().trim();
    const meta = await b.get(`rooms/${code}/meta`);
    if (!meta) throw new Error('존재하지 않는 방입니다');
    const players = (await b.get(`rooms/${code}/players`)) || {};
    if (!players[this.uid]) {
      if (meta.status !== 'lobby') throw new Error('이미 게임이 진행 중인 방입니다');
      const n = Object.keys(players).length;
      if (n >= 4) throw new Error('방이 가득 찼습니다 (최대 4명)');
      const used = new Set(Object.values(players).map(p => p.seat));
      let seat = 0; while (used.has(seat)) seat++;
      await b.set(`rooms/${code}/players/${this.uid}`, { name, seat, online: true, joined: b.now() });
    } else {
      await b.update(`rooms/${code}/players/${this.uid}`, { online: true, name: players[this.uid].name || name });
    }
    this.code = code;
    b.onDisconnectSet(`rooms/${code}/players/${this.uid}/online`, false);
    b.onDisconnectSet(`rooms/${code}/players/${this.uid}/lastSeen`, Date.now());
    this.unsubs.push(b.onConnected(c => { if (c && this.code) { b.set(`rooms/${code}/players/${this.uid}/online`, true); b.onDisconnectSet(`rooms/${code}/players/${this.uid}/online`, false); } }));
    return { code, meta };
  }

  watch({ onMeta, onPlayers, onState, onAim }) {
    const b = this.backend, c = this.code;
    if (onMeta) this.unsubs.push(b.on(`rooms/${c}/meta`, onMeta));
    if (onPlayers) this.unsubs.push(b.on(`rooms/${c}/players`, onPlayers));
    if (onState) this.unsubs.push(b.on(`rooms/${c}/state`, onState));
    if (onAim) this.unsubs.push(b.on(`rooms/${c}/aim`, onAim));
  }

  async startGame(state) {
    const b = this.backend;
    await b.set(`rooms/${this.code}/state`, state);
    await b.update(`rooms/${this.code}/meta`, { status: 'playing' });
  }

  // 샷 업로드: 기록 → 상태 전이(트랜잭션, 순서번호 검증)
  async submitShot(prevSeq, shot, newState) {
    const b = this.backend, c = this.code;
    await b.set(`rooms/${c}/shots/g${newState.gameId}_${prevSeq}`, shot);
    const res = await b.tx(`rooms/${c}/state`, cur => {
      if (!cur || cur.seq !== prevSeq || cur.gameId !== newState.gameId) return undefined; // 중복/경합 거부
      return newState;
    });
    if (!res.committed) throw new Error('턴 동기화 충돌');
    if (newState.phase === 'ended') await b.update(`rooms/${c}/meta`, { status: 'ended' });
  }

  getShot(gameId, seq) { return this.backend.get(`rooms/${this.code}/shots/g${gameId}_${seq}`); }

  sendAim(aim) {
    const now = performance.now();
    if (aim && this._aimT && now - this._aimT < 110) return;
    this._aimT = now;
    this.backend.set(`rooms/${this.code}/aim`, aim ? { ...aim, by: this.uid } : null);
  }

  async setStatus(status) { await this.backend.update(`rooms/${this.code}/meta`, { status }); }

  async leave() {
    for (const u of this.unsubs) try { u(); } catch { }
    this.unsubs = [];
    if (this.code && this.backend) { try { await this.backend.set(`rooms/${this.code}/players/${this.uid}/online`, false); } catch { } }
    this.code = null;
  }
}

export const online = new Online();
