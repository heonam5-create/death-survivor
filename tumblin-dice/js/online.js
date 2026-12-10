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


// ───────── 공개 MQTT 중계 어댑터 (설정 없이 바로 온라인 대전, 기본값) ─────────
// 각 노드(meta, players/uid, state, shots/id, aim)를 retain 메시지로 저장 → 늦게 들어오거나 새로고침해도 최신 상태 복구.
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const TEST_BROKER = new URLSearchParams(location.search).get('testbroker'); // 개발 테스트용 로컬 중계
if (TEST_BROKER) BROKERS.unshift(TEST_BROKER);
const TOPIC = 'hntumblindice1/';
const enc = new TextEncoder(), dec = new TextDecoder();
const mqStr = (s) => { const b = enc.encode(s); const o = new Uint8Array(b.length + 2); o[0] = b.length >> 8; o[1] = b.length & 255; o.set(b, 2); return o; };
const mqLen = (n) => { const o = []; do { let x = n % 128; n = Math.floor(n / 128); if (n > 0) x |= 128; o.push(x); } while (n > 0); return o; };
const mqPacket = (head, parts) => { let len = 0; parts.forEach(p => len += p.length); const L = mqLen(len), out = new Uint8Array(1 + L.length + len); let i = 0; out[i++] = head; L.forEach(x => out[i++] = x); parts.forEach(p => { out.set(p, i); i += p.length; }); return out; };

class MQ {
  constructor(url) { this.url = url; this.buf = new Uint8Array(0); this.handlers = []; this.pid = 1; }
  connect(clientId) {
    return new Promise((res, rej) => {
      let done = false, ws;
      try { ws = new WebSocket(this.url, ['mqtt']); } catch (e) { rej(e); return; }
      this.ws = ws; ws.binaryType = 'arraybuffer';
      const to = setTimeout(() => { if (!done) { done = true; try { ws.close(); } catch { } rej(new Error('timeout')); } }, 6000);
      ws.onopen = () => ws.send(mqPacket(0x10, [new Uint8Array([0, 4, 77, 81, 84, 84, 4, 2, 0, 60]), mqStr(clientId)]));
      ws.onmessage = (ev) => {
        const d = new Uint8Array(ev.data), nb = new Uint8Array(this.buf.length + d.length); nb.set(this.buf); nb.set(d, this.buf.length); this.buf = nb;
        this.parse(() => { if (!done) { done = true; clearTimeout(to); this.pt = setInterval(() => this.send(new Uint8Array([0xC0, 0])), 25000); res(this); } });
      };
      ws.onerror = () => { if (!done) { done = true; clearTimeout(to); rej(new Error('ws')); } };
      ws.onclose = () => { clearInterval(this.pt); if (!done) { done = true; clearTimeout(to); rej(new Error('closed')); } else this.onclose?.(); };
    });
  }
  send(u8) { if (this.ws && this.ws.readyState === 1) this.ws.send(u8); }
  parse(onConnack) {
    for (;;) {
      const b = this.buf; if (b.length < 2) return;
      let mul = 1, len = 0, i = 1, x;
      do { if (i >= b.length) return; x = b[i++]; len += (x & 127) * mul; mul *= 128; } while (x & 128);
      if (b.length < i + len) return;
      const type = b[0] >> 4, body = b.subarray(i, i + len);
      this.buf = b.slice(i + len);
      if (type === 2) { if (body[1] === 0) onConnack(); }
      else if (type === 3) {
        const tl = (body[0] << 8) | body[1], topic = dec.decode(body.subarray(2, 2 + tl)); let off = 2 + tl;
        if ((b[0] >> 1) & 3) off += 2;
        const payload = dec.decode(body.subarray(off));
        for (const h of this.handlers) try { h(topic, payload); } catch (e) { console.error(e); }
      }
    }
  }
  subscribe(topic) { const id = this.pid++; this.send(mqPacket(0x82, [new Uint8Array([id >> 8, id & 255]), mqStr(topic), new Uint8Array([0])])); }
  publish(topic, msg, retain) { this.send(mqPacket(0x30 | (retain ? 1 : 0), [mqStr(topic), enc.encode(msg)])); }
  close() { this.onclose = null; try { this.ws.close(); } catch { } }
}

class MqttAdapter {
  async init() {
    let uid = null; try { uid = localStorage.getItem('td_uid'); } catch { }
    if (!uid) { uid = 'u' + Math.random().toString(36).slice(2, 10); try { localStorage.setItem('td_uid', uid); } catch { } }
    if (new URLSearchParams(location.search).get('backend') === 'mqtt2') uid += sessionStorage.getItem('td_tab') || (sessionStorage.setItem('td_tab', Math.random().toString(36).slice(2, 5)), sessionStorage.getItem('td_tab'));
    this.uid = uid; this.cache = {}; this.subs = []; this.hb = {}; this.room = null; this.connCbs = [];
    const bi = +(new URLSearchParams(location.search).get('b') ?? -1);
    const all = BROKERS.map((_, i) => i);
    this.order = bi >= 0 && bi < BROKERS.length ? [bi, ...all.filter(i => i !== bi)] : all;
    await this.connect();
    return uid;
  }
  async connect() {
    let lastErr;
    for (const k of this.order) {
      const mq = new MQ(BROKERS[k]);
      try {
        await mq.connect('td' + this.uid.slice(0, 8) + Math.random().toString(36).slice(2, 7));
        this.mq = mq; this.broker = k;
        mq.handlers.push((t, p) => this.recv(t, p));
        mq.onclose = () => { this.connCbs.forEach(c => c(false)); setTimeout(() => this.connect().then(() => { if (this.room) this.watchRoom(this.room); this.connCbs.forEach(c => c(true)); }).catch(() => { }), 1500); };
        clearInterval(this.hbT);
        this.hbT = setInterval(() => { if (this.room) this.mq.publish(TOPIC + 'hb/' + this.room + '/' + this.uid, '1', false); }, 4000);
        return;
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('중계 서버에 연결할 수 없습니다');
  }
  // 노드 경로: rooms/C/meta | rooms/C/state | rooms/C/aim | rooms/C/players/uid | rooms/C/shots/id
  node(path) { const k = path.split('/').filter(Boolean); const n = (k[2] === 'players' || k[2] === 'shots') ? 4 : 3; return { node: k.slice(0, n).join('/'), rest: k.slice(n) }; }
  async watchRoom(code) {
    if (this.room !== code) { this.room = code; }
    this.mq.subscribe(TOPIC + 'rooms/' + code + '/#');
    this.mq.subscribe(TOPIC + 'hb/' + code + '/#');
    this.mq.publish(TOPIC + 'hb/' + code + '/' + this.uid, '1', false);
    await new Promise(r => setTimeout(r, 1300)); // retain 메시지 수신 대기
  }
  recv(topic, payload) {
    const t = topic.slice(TOPIC.length);
    if (t.startsWith('hb/')) { const uid = t.split('/')[2]; const was = this.hb[uid]; this.hb[uid] = Date.now(); if (!was || Date.now() - was > 12000) this.fire(); return; }
    let v = null; if (payload) try { v = JSON.parse(payload); } catch { return; }
    if (v === null) delete this.cache[t]; else this.cache[t] = v;
    this.fire();
  }
  readPath(path) {
    const k = path.split('/').filter(Boolean);
    if (k.length === 3 && (k[2] === 'players' || k[2] === 'shots')) {
      const pre = k.join('/') + '/', out = {};
      for (const [key, v] of Object.entries(this.cache)) if (key.startsWith(pre)) {
        const val = JSON.parse(JSON.stringify(v));
        if (k[2] === 'players') { const id = key.slice(pre.length); const seen = this.hb[id]; val.online = id === this.uid || (seen ? Date.now() - seen < 13000 : val.online !== false && Date.now() - (val.joined || 0) < 15000); }
        out[key.slice(pre.length)] = val;
      }
      return Object.keys(out).length ? out : null;
    }
    const { node, rest } = this.node(path);
    let o = this.cache[node]; for (const r of rest) { if (o == null) return null; o = o[r]; }
    return o ?? null;
  }
  async get(p) { const k = p.split('/'); if (k[0] === 'rooms' && k[1] && this.room !== k[1]) await this.watchRoom(k[1]); return JSON.parse(JSON.stringify(this.readPath(p))); }
  write(path, v) {
    const { node, rest } = this.node(path);
    let nv;
    if (!rest.length) nv = v;
    else { nv = JSON.parse(JSON.stringify(this.cache[node] || {})); let o = nv; for (let i = 0; i < rest.length - 1; i++) { if (typeof o[rest[i]] !== 'object' || !o[rest[i]]) o[rest[i]] = {}; o = o[rest[i]]; } if (v === null) delete o[rest[rest.length - 1]]; else o[rest[rest.length - 1]] = v; }
    if (nv === null || nv === undefined) delete this.cache[node]; else this.cache[node] = JSON.parse(JSON.stringify(nv));
    this.mq.publish(TOPIC + node, nv == null ? '' : JSON.stringify(nv), true);
    this.fire();
  }
  async set(p, v) { const k = p.split('/'); if (k[0] === 'rooms' && k[1] && this.room !== k[1]) await this.watchRoom(k[1]); this.write(p, v); }
  async update(p, obj) { for (const [k, v] of Object.entries(obj)) this.write(p + '/' + k, v); }
  async remove(p) { this.write(p, null); }
  on(p, cb) { const s = { p, cb, last: undefined }; this.subs.push(s); setTimeout(() => this.fire(), 0); if (!this.tick) this.tick = setInterval(() => this.fire(), 3000); return () => { this.subs = this.subs.filter(x => x !== s); }; }
  fire() { for (const s of this.subs) { const v = JSON.stringify(this.readPath(s.p)); if (v !== s.last) { s.last = v; s.cb(JSON.parse(v)); } } }
  async tx(p, fn) { const k = p.split('/'); if (k[0] === 'rooms' && k[1] && this.room !== k[1]) await this.watchRoom(k[1]); const cur = this.readPath(p); const nv = fn(cur === null ? null : JSON.parse(JSON.stringify(cur))); if (nv === undefined) return { committed: false, value: cur }; this.write(p, nv); return { committed: true, value: nv }; }
  onDisconnectSet() { }
  onConnected(cb) { this.connCbs.push(cb); cb(true); return () => { this.connCbs = this.connCbs.filter(c => c !== cb); }; }
  now() { return Date.now(); }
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
    const q = new URLSearchParams(location.search).get('backend');
    // 기본: 설정 없이 쓰는 공개 MQTT 중계. js/firebase-config.js 를 채우면 Firebase 사용.
    this.backend = q === 'local' ? new LocalAdapter() : (isConfigured() && q !== 'mqtt' && q !== 'mqtt2') ? new FirebaseAdapter() : new MqttAdapter();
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

  async getShot(gameId, seq) {
    for (let i = 0; i < 30; i++) { const v = await this.backend.get(`rooms/${this.code}/shots/g${gameId}_${seq}`); if (v) return v; await new Promise(r => setTimeout(r, 200)); }
    return null;
  }
  brokerParam() { return this.backend && this.backend.broker != null ? `&b=${this.backend.broker}` : ''; }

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
