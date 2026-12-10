/* =========================================================
   CARROM - 온라인 대결 (PeerJS / WebRTC P2P)
   GitHub Pages 같은 정적 호스팅에서 서버 없이 동작
   방장(Host)이 규칙 판정의 기준이 되고, 샷 입력만 주고받습니다.
   ========================================================= */
(function (G) {
  'use strict';
  const PREFIX = 'hncarrom26-';
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const Net = {
    peer: null, isHost: false, code: null, conns: {}, hostConn: null,
    cid: null, name: '', handlers: {}, open: false, closing: false,

    available() { return typeof G.Peer === 'function'; },
    myCid() {
      if (this.cid) return this.cid;
      let c = null;
      try { c = sessionStorage.getItem('carrom_cid'); } catch (e) {}
      if (!c) { c = 'c' + Math.random().toString(36).slice(2, 10); try { sessionStorage.setItem('carrom_cid', c); } catch (e) {} }
      this.cid = c; return c;
    },
    on(ev, fn) { this.handlers[ev] = fn; },
    emit(ev, a, b) { const f = this.handlers[ev]; if (f) try { f(a, b); } catch (e) { console.error(e); } },
    genCode() { let s = ''; for (let i = 0; i < 5; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return s; },

    host(name, cb, tries) {
      tries = tries || 0;
      this.leave(true);
      this.closing = false;
      this.isHost = true; this.name = name; this.myCid();
      const code = this.genCode();
      const peer = new G.Peer(PREFIX + code, { debug: 0 });
      this.peer = peer;
      peer.on('open', () => { this.code = code; this.open = true; cb(null, code); });
      peer.on('connection', conn => this._hostConn(conn));
      peer.on('disconnected', () => { if (!this.closing) { try { peer.reconnect(); } catch (e) {} } });
      peer.on('error', err => {
        if (err && err.type === 'unavailable-id' && tries < 4) { this.host(name, cb, tries + 1); return; }
        if (!this.open) cb(err || new Error('peer'));
        else this.emit('error', err);
      });
    },

    _hostConn(conn) {
      const meta = conn.metadata || {};
      const cid = meta.cid || conn.peer;
      conn.on('open', () => {
        const old = this.conns[cid];
        if (old && old !== conn) { try { old.close(); } catch (e) {} }
        this.conns[cid] = conn;
        this.emit('join', cid, meta.name || '손님');
      });
      conn.on('data', d => this.emit('msg', d, cid));
      const gone = () => { if (this.conns[cid] === conn) { delete this.conns[cid]; this.emit('leave', cid); } };
      conn.on('close', gone);
      conn.on('error', gone);
    },

    join(code, name, cb) {
      this.leave(true);
      this.closing = false;
      this.isHost = false; this.name = name; this.myCid();
      code = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const peer = new G.Peer({ debug: 0 });
      this.peer = peer;
      let done = false;
      const timer = setTimeout(() => { if (!done) { done = true; cb(new Error('timeout')); } }, 15000);
      peer.on('open', () => {
        const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json', metadata: { cid: this.cid, name } });
        this.hostConn = conn;
        conn.on('open', () => { if (done) return; done = true; clearTimeout(timer); this.code = code; this.open = true; cb(null, code); });
        conn.on('data', d => this.emit('msg', d, 'host'));
        conn.on('close', () => { if (!this.closing) this.emit('hostLost'); });
        conn.on('error', () => {});
      });
      peer.on('disconnected', () => { if (!this.closing) { try { peer.reconnect(); } catch (e) {} } });
      peer.on('error', err => {
        if (!done) { done = true; clearTimeout(timer); cb(err); return; }
        if (err && (err.type === 'peer-unavailable' || err.type === 'network')) this.emit('hostLost');
      });
    },

    send(msg) { // 손님 → 방장
      if (this.hostConn && this.hostConn.open) try { this.hostConn.send(msg); } catch (e) {}
    },
    sendTo(cid, msg) { const c = this.conns[cid]; if (c && c.open) try { c.send(msg); } catch (e) {} },
    broadcast(msg, except) {
      for (const cid in this.conns) { if (cid === except) continue; this.sendTo(cid, msg); }
    },
    leave(silent) {
      this.closing = true;
      try { for (const k in this.conns) this.conns[k].close(); } catch (e) {}
      try { if (this.hostConn) this.hostConn.close(); } catch (e) {}
      try { if (this.peer) this.peer.destroy(); } catch (e) {}
      this.peer = null; this.conns = {}; this.hostConn = null; this.open = false; this.code = null;
      if (!silent) this.emit('left');
    }
  };
  G.Net = Net;
})(window);
