// 온라인 대전 (Supabase) — 클라이언트는 읽기 전용 구독 + Edge Function 호출만 한다.
import { CONFIG } from './config.js';
import { settings, saveSettings, addRecord } from './store.js';
import { toast } from './fx.js';
import { sfx } from './audio.js';
import { esc } from './game-view.js';
import { openModal, confirmBox } from './modal.js';

const ROOM_KEY = 'thedeep.online.room';
let sb = null;

export const onlineConfigured = () => !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);

function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('스크립트를 불러오지 못했습니다: ' + src)); document.head.appendChild(s); });
}
async function client() {
  if (sb) return sb;
  if (!window.supabase) await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js');
  sb = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, { auth: { persistSession: true, storageKey: 'thedeep.auth' } });
  const { data } = await sb.auth.getSession();
  if (!data.session) {
    const { error } = await sb.auth.signInAnonymously();
    if (error) throw new Error('익명 로그인 실패: Supabase 대시보드 → Authentication → Sign In / Providers 에서 "Anonymous sign-ins"를 켜 주세요. (' + error.message + ')');
  }
  return sb;
}
async function userId() { const { data } = await (await client()).auth.getUser(); return data.user?.id; }

async function call(op, body = {}) {
  const c = await client();
  const { data, error } = await c.functions.invoke(CONFIG.EDGE_FUNCTION, { body: { op, ...body } });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); if (j?.error) msg = j.error; } catch (e) {}
    if (/Failed to send|fetch/i.test(msg)) msg = '서버에 연결하지 못했습니다. 인터넷 연결을 확인하세요.';
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'a' + Math.random().toString(36).slice(2) + Date.now());

export function inviteLink(code) {
  const u = new URL(location.href);
  u.search = ''; u.hash = '';
  u.searchParams.set('room', code);
  return u.toString();
}

export async function shareInvite(code) {
  const link = inviteLink(code);
  const text = `THE DEEP 심해 탐험 한 판 할래요? 방 코드 ${code}`;
  if (CONFIG.KAKAO_JS_KEY) {
    try {
      if (!window.Kakao) await loadScript('https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js');
      if (!window.Kakao.isInitialized()) window.Kakao.init(CONFIG.KAKAO_JS_KEY);
      window.Kakao.Share.sendDefault({
        objectType: 'feed',
        content: { title: 'THE DEEP — 심해 낚시 보드게임', description: `방 코드 ${code} · 링크를 누르면 바로 입장해요`, imageUrl: CONFIG.SHARE_IMAGE, link: { mobileWebUrl: link, webUrl: link } },
        buttons: [{ title: '게임방 입장', link: { mobileWebUrl: link, webUrl: link } }],
      });
      return;
    } catch (e) { console.warn('카카오 공유 실패, 기본 공유 사용', e); }
  }
  if (navigator.share) {
    try { await navigator.share({ title: 'THE DEEP', text, url: link }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  await copyText(`${text}\n${link}`);
  toast('초대 문구와 링크를 복사했어요. 카카오톡에 붙여 넣으세요.');
}
export async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {
    const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e2) {} ta.remove(); return true;
  }
}

// ---------------- 방 (대기실 + 게임 컨트롤러) ----------------
export class OnlineRoom {
  constructor(app) {
    this.app = app; this.mode = 'online';
    this.room = null; this.players = []; this.priv = null; this.subs = new Set();
    this.online = new Map(); this.pending = false; this.dead = false;
  }
  static saved() { try { return JSON.parse(localStorage.getItem(ROOM_KEY)); } catch (e) { return null; } }
  static forget() { try { localStorage.removeItem(ROOM_KEY); } catch (e) {} }

  async create(maxPlayers) { const r = await call('create', { nickname: settings.nickname, avatar: settings.avatar, maxPlayers }); await this.enter(r); }
  async join(code) { const r = await call('join', { code, nickname: settings.nickname, avatar: settings.avatar }); await this.enter(r); if (r.rejoined) toast('게임방에 다시 들어왔습니다.'); }

  async enter({ roomId, code, seat }) {
    this.roomId = roomId; this.code = code; this.seat = seat;
    this.me = await userId();
    try { localStorage.setItem(ROOM_KEY, JSON.stringify({ roomId, code })); } catch (e) {}
    history.replaceState(null, '', inviteLink(code));
    await this.connect();
    await this.refresh();
    this.hb = setInterval(() => call('heartbeat', { roomId }).catch(() => {}), 20000);
    this.vis = () => { if (!document.hidden) this.refresh(); };
    document.addEventListener('visibilitychange', this.vis);
    this.tick = setInterval(() => this.notify(), 5000); // 접속 끊김 표시 갱신
  }

  async connect() {
    const c = await client();
    const f = `room_id=eq.${this.roomId}`;
    this.ch = c.channel('room-' + this.roomId, { config: { presence: { key: this.me } } })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${this.roomId}` }, (p) => { if (p.eventType === 'DELETE') return this.closed(); this.room = p.new; this.onData(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_players', filter: f }, () => this.loadPlayers())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'player_private', filter: f }, (p) => { if (p.new?.user_id === this.me) { this.priv = p.new; this.onData(); } })
      .on('presence', { event: 'sync' }, () => {
        const st = this.ch.presenceState();
        const now = Date.now();
        const ids = new Set(Object.keys(st));
        for (const id of ids) this.online.set(id, now);
        for (const [id] of this.online) if (!ids.has(id)) this.online.set(id, -now);
        this.notify();
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') { await this.ch.track({ seat: this.seat, at: Date.now() }); if (this.wasDown) { this.wasDown = false; this.refresh(); } }
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') { this.wasDown = true; if (!this.dead) this.app.netStatus?.(false); }
        else this.app.netStatus?.(true);
      });
  }
  async loadPlayers() {
    const c = await client();
    const { data } = await c.from('room_players').select('*').eq('room_id', this.roomId).order('seat');
    this.players = data || [];
    const me = this.players.find((p) => p.user_id === this.me);
    if (me) this.seat = me.seat;
    else if (this.room?.status === 'lobby') return this.closed('방에서 나왔습니다.');
    this.onData();
  }
  async refresh() {
    const c = await client();
    const [r, p, pv] = await Promise.all([
      c.from('rooms').select('*').eq('id', this.roomId).maybeSingle(),
      c.from('room_players').select('*').eq('room_id', this.roomId).order('seat'),
      c.from('player_private').select('*').eq('room_id', this.roomId).eq('user_id', this.me).maybeSingle(),
    ]);
    if (!r.data) return this.closed('방이 사라졌습니다.');
    this.room = r.data; this.players = p.data || []; this.priv = pv.data || null;
    const me = this.players.find((x) => x.user_id === this.me); if (me) this.seat = me.seat;
    this.onData();
  }
  onData() {
    if (!this.room) return;
    // 공개 상태와 내 손패의 버전이 맞을 때만 그린다(잠깐 어긋나면 다시 읽기)
    if (this.room.status !== 'lobby' && (!this.priv || this.priv.version < this.room.version)) {
      clearTimeout(this.fixT); this.fixT = setTimeout(() => this.refresh(), 700);
      return;
    }
    this.app.onRoom(this);
    this.notify();
  }
  closed(msg = '방이 닫혔습니다.') { if (this.dead) return; toast(msg); OnlineRoom.forget(); this.leaveLocal(); this.app.toMenu(); }
  leaveLocal() {
    this.dead = true; clearInterval(this.hb); clearInterval(this.tick); clearTimeout(this.fixT);
    document.removeEventListener('visibilitychange', this.vis);
    try { this.ch?.unsubscribe(); } catch (e) {}
    history.replaceState(null, '', location.pathname);
  }

  // ----- 대기실 동작 -----
  async setReady(r) { await call('ready', { roomId: this.roomId, ready: r }); }
  async start(sp) { await call('start', { roomId: this.roomId, startPlayer: sp }); }
  async leave() { try { await call('leave', { roomId: this.roomId }); } catch (e) { toast(e.message); return false; } OnlineRoom.forget(); this.leaveLocal(); return true; }

  // ----- GameView 컨트롤러 인터페이스 -----
  viewer() { return this.seat; }
  view() {
    const v = JSON.parse(JSON.stringify(this.room.public_state));
    if (this.priv && v.players[this.seat]) { v.players[this.seat].hand = this.priv.hand; Object.assign(v.cards, this.priv.cards); }
    return v;
  }
  canAct() { return !this.pending; }
  subscribe(fn) {
    this.subs.add(fn);
    if (this.room?.public_state) fn(this.view());
    return () => this.subs.delete(fn);
  }
  notify() { if (!this.room?.public_state || this.room.status === 'lobby') return; const v = this.view(); for (const f of this.subs) f(v); }
  presence(seat) {
    const p = this.players.find((x) => x.seat === seat); if (!p) return null;
    const t = this.online.get(p.user_id);
    return t === undefined ? null : t > 0;
  }
  offlineFor(seat) {
    const p = this.players.find((x) => x.seat === seat); if (!p) return 0;
    const t = this.online.get(p.user_id);
    const seen = new Date(p.last_seen).getTime();
    if (t > 0) return 0;
    return Date.now() - Math.max(seen, t ? -t : 0);
  }
  async send(action) {
    if (this.pending) return { error: '처리 중입니다…' };
    this.pending = true; this.notify();
    try {
      const a = { ...action }; delete a.p;
      await call('action', { roomId: this.roomId, action: a, actionId: uuid() });
      return {};
    } catch (e) { return { error: e.message }; }
    finally { this.pending = false; setTimeout(() => this.notify(), 50); }
  }
  waitingText(v) {
    const ap = v.players[v.current];
    const off = this.offlineFor(v.current);
    if (off > 60000) return `<b>${esc(ap.name)}</b>의 연결이 끊겼습니다. <button class="btn small" data-ui="skip">이번 차례 자동 진행</button>`;
    if (this.presence(v.current) === false) return `<b>${esc(ap.name)}</b>의 연결이 불안정합니다… 기다리는 중`;
    return `<b>${esc(ap.name)}</b>의 차례를 기다리는 중…`;
  }
  async ui(k) {
    if (k === 'skip') {
      const ok = await confirmBox('<p>연결이 끊긴 플레이어의 이번 차례를 규칙에 따라 자동으로 진행할까요?</p>', '자동 진행');
      if (ok) try { await call('skip', { roomId: this.roomId }); } catch (e) { toast(e.message, 'err'); }
      return;
    }
    this.app.gameUi?.(k, this);
  }
  onGameOver(v) {
    if (this.recorded) return; this.recorded = true;
    addRecord({ mode: '온라인', players: v.players.map((p) => p.name), winners: v.result.winners.map((i) => v.players[i].name), legends: v.players.map((p) => p.legends.length), win: v.result.winners.includes(this.seat), rounds: v.round });
    OnlineRoom.forget();
  }
  exit() { this.leaveLocal(); OnlineRoom.forget(); this.app.toMenu(); }
}

// 대기실 화면
export function renderLobby(root, room, app) {
  const r = room.room;
  const isHost = r.host === room.me;
  const meP = room.players.find((p) => p.user_id === room.me);
  const all = room.players;
  const canStart = isHost && all.length >= 2 && all.every((p) => p.user_id === r.host || p.ready);
  const link = inviteLink(room.code);
  root.innerHTML = `<div class="page lobby">
    <header class="page-head"><button class="btn ghost" data-lb="leave">← 나가기</button><h2>게임방</h2></header>
    <div class="code-box"><div class="muted small">방 코드</div><div class="code">${room.code}</div>
      <div class="share-row"><button class="btn primary" data-lb="share">카카오톡으로 초대</button><button class="btn" data-lb="copy">링크 복사</button></div>
      <div class="link small muted">${esc(link)}</div></div>
    <h3>참가자 ${all.length} / ${r.max_players} <small class="muted">(추천 3명)</small></h3>
    <ul class="plist">${Array.from({ length: r.max_players }, (_, i) => {
      const p = all.find((x) => x.seat === i) || all[i];
      if (!p) return `<li class="empty">빈 자리 — 초대 링크를 보내세요</li>`;
      const on = room.presence(p.seat);
      return `<li class="${p.user_id === room.me ? 'me' : ''}"><span class="dot ${on === false ? 'off' : 'on'}"></span><span class="av" style="--h:${(p.seat * 83 + 190) % 360}">${esc(p.nickname.slice(0, 1))}</span><b>${esc(p.nickname)}</b>${p.user_id === r.host ? ' <span class="tag">방장</span>' : ''}<span class="rd ${p.ready || p.user_id === r.host ? 'ok' : ''}">${p.user_id === r.host ? '' : p.ready ? '준비 완료' : '대기 중'}</span></li>`;
    }).join('')}</ul>
    <div class="lobby-actions">
      ${isHost ? `<label class="sp">선 플레이어 <select data-lb="sp"><option value="random">무작위 (가장 최근에 바다에 간 사람)</option>${all.map((p) => `<option value="${p.seat}">${esc(p.nickname)}</option>`).join('')}</select></label>
        <button class="btn primary big" data-lb="start" ${canStart ? '' : 'disabled'}>게임 시작</button>
        ${canStart ? '' : `<p class="muted small">${all.length < 2 ? '2명 이상 모이면 시작할 수 있어요.' : '모두 준비하면 시작할 수 있어요.'}</p>`}`
      : `<button class="btn primary big" data-lb="ready">${meP?.ready ? '준비 취소' : '준비 완료'}</button><p class="muted small">방장이 게임을 시작합니다.</p>`}
    </div></div>`;
  root.onclick = async (e) => {
    const b = e.target.closest('[data-lb]'); if (!b || b.tagName === 'SELECT') return;
    sfx('click');
    const k = b.dataset.lb;
    try {
      if (k === 'share') await shareInvite(room.code);
      if (k === 'copy') { await copyText(link); toast('링크를 복사했어요.'); }
      if (k === 'ready') await room.setReady(!meP?.ready);
      if (k === 'start') { b.disabled = true; const sp = root.querySelector('[data-lb="sp"]').value; await room.start(sp === 'random' ? 'random' : +sp); }
      if (k === 'leave') { if (await confirmBox('<p>게임방에서 나갈까요?</p>', '나가기')) { if (await room.leave()) app.toMenu(); } }
    } catch (err) { toast(err.message, 'err'); b.disabled = false; }
  };
}

// 온라인 메뉴 (방 만들기 / 참가)
export function renderOnlineMenu(root, app, presetCode = '') {
  if (!onlineConfigured()) {
    root.innerHTML = `<div class="page"><header class="page-head"><button class="btn ghost" data-back>← 메뉴</button><h2>온라인 대전</h2></header>
    <div class="notice"><p><b>온라인 서버가 아직 설정되지 않았습니다.</b></p><p>배포한 사람이 <code>js/config.js</code>에 Supabase 주소와 anon 키를 넣고, <code>supabase/schema.sql</code>과 Edge Function을 배포하면 친구와 온라인으로 즐길 수 있어요. 자세한 방법은 README.md의 "온라인 설정"을 보세요.</p>
    <p>그동안 <b>AI 대전</b>이나 <b>같은 기기 대전</b>으로 즐겨 보세요.</p></div></div>`;
    root.onclick = (e) => { if (e.target.closest('[data-back]')) app.toMenu(); };
    return;
  }
  root.innerHTML = `<div class="page online">
    <header class="page-head"><button class="btn ghost" data-back>← 메뉴</button><h2>온라인 대전</h2></header>
    <label class="field">닉네임<input id="on-nick" maxlength="12" value="${esc(settings.nickname)}" placeholder="예: 심해선장"></label>
    <section class="card-box"><h3>방 만들기</h3><div class="seg" id="on-n">${[2, 3, 4].map((n) => `<button class="${n === 3 ? 'on' : ''}" data-n="${n}">${n}명${n === 3 ? ' (추천)' : ''}</button>`).join('')}</div>
      <button class="btn primary big" data-on="create">방 만들기</button></section>
    <section class="card-box"><h3>코드로 참가</h3><input id="on-code" class="code-in" maxlength="5" placeholder="ABCDE" value="${esc(presetCode)}" autocapitalize="characters">
      <button class="btn big" data-on="join">참가하기</button></section>
    <p class="muted small">같은 브라우저로 다시 열면 진행 중인 방으로 돌아옵니다.</p></div>`;
  let n = 3;
  root.onclick = async (e) => {
    if (e.target.closest('[data-back]')) return app.toMenu();
    const nb = e.target.closest('[data-n]'); if (nb) { n = +nb.dataset.n; root.querySelectorAll('[data-n]').forEach((x) => x.classList.toggle('on', x === nb)); return; }
    const b = e.target.closest('[data-on]'); if (!b) return;
    const nick = root.querySelector('#on-nick').value.trim();
    if (!nick) { toast('닉네임을 입력하세요.'); root.querySelector('#on-nick').focus(); return; }
    settings.nickname = nick; saveSettings();
    b.disabled = true; const old = b.textContent; b.textContent = '연결 중…';
    try {
      const room = new OnlineRoom(app);
      app.currentRoom = room;
      if (b.dataset.on === 'create') await room.create(n);
      else { const code = root.querySelector('#on-code').value.trim().toUpperCase(); if (code.length < 5) throw new Error('방 코드 5자리를 입력하세요.'); await room.join(code); }
    } catch (err) { toast(err.message, 'err'); b.disabled = false; b.textContent = old; app.currentRoom = null; }
  };
  if (presetCode) setTimeout(() => root.querySelector('#on-nick').focus(), 100);
}

export async function resumeOnline(app, code) {
  const room = new OnlineRoom(app);
  app.currentRoom = room;
  await room.join(code);
  return room;
}
export { openModal };
