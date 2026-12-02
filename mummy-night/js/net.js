// 온라인 대결 — PeerJS(WebRTC) P2P. 방장이 게임을 진행하고 참가자는 행동만 보냅니다.
const PREFIX = 'mummy-night-kr-';
export const makeCode = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
const OPTS = { debug: 1, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }] } };

export class Host {
  constructor(code, h) {
    this.code = code; this.h = h; this.conns = new Map();
    this.peer = new window.Peer(PREFIX + code, OPTS);
    this.peer.on('open', () => h.onOpen && h.onOpen(code));
    this.peer.on('error', e => {
      if (e.type === 'unavailable-id') h.onError && h.onError('방 코드가 이미 사용 중입니다. 다시 시도하세요.', true);
      else if (e.type !== 'peer-unavailable') h.onError && h.onError('연결 오류: ' + e.type);
    });
    this.peer.on('connection', conn => {
      conn.on('open', () => { this.conns.set(conn.peer, conn); });
      conn.on('data', msg => h.onMessage && h.onMessage(conn.peer, msg));
      conn.on('close', () => { this.conns.delete(conn.peer); h.onLeave && h.onLeave(conn.peer); });
      conn.on('error', () => {});
    });
    this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch (e) {} });
  }
  send(id, msg) { const c = this.conns.get(id); if (c && c.open) try { c.send(msg); } catch (e) {} }
  close() { try { this.peer.destroy(); } catch (e) {} }
}

export class Client {
  constructor(code, name, h) {
    this.h = h;
    this.peer = new window.Peer(OPTS);
    this.peer.on('open', () => {
      this.conn = this.peer.connect(PREFIX + code.toUpperCase(), { reliable: true });
      this.conn.on('open', () => { this.conn.send({ t: 'hello', name }); h.onOpen && h.onOpen(); });
      this.conn.on('data', msg => h.onMessage && h.onMessage(msg));
      this.conn.on('close', () => h.onClose && h.onClose());
      this.conn.on('error', () => h.onError && h.onError('방에 연결할 수 없습니다.'));
    });
    this.peer.on('error', e => h.onError && h.onError(e.type === 'peer-unavailable' ? '방을 찾을 수 없습니다. 코드를 확인하세요.' : '연결 오류: ' + e.type));
    this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch (e) {} });
  }
  send(msg) { if (this.conn && this.conn.open) try { this.conn.send(msg); } catch (e) {} }
  close() { try { this.peer.destroy(); } catch (e) {} }
}
