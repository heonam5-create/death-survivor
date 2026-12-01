// ===== 온라인 통신 (공개 MQTT 중계 서버 · WebSocket, 서버 없이 무료) =====
'use strict';
var BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
var TOPIC = 'hnregicide1/room/';
function utf8(s) { return new TextEncoder().encode(s); }
function mqStr(s) { var b = utf8(s); var o = new Uint8Array(b.length + 2); o[0] = b.length >> 8; o[1] = b.length & 255; o.set(b, 2); return o; }
function mqLen(n) { var o = []; do { var x = n % 128; n = Math.floor(n / 128); if (n > 0) x |= 128; o.push(x); } while (n > 0); return o; }
function mqPacket(head, parts) {
  var len = 0; parts.forEach(function (p) { len += p.length; });
  var L = mqLen(len), out = new Uint8Array(1 + L.length + len), i = 0;
  out[i++] = head; L.forEach(function (x) { out[i++] = x; });
  parts.forEach(function (p) { out.set(p, i); i += p.length; });
  return out;
}
function MQ(url) { this.url = url; this.ws = null; this.buf = new Uint8Array(0); this.handlers = []; this.pid = 1; this.ok = false; this.onclose = null; }
MQ.prototype.connect = function (clientId) {
  var self = this;
  return new Promise(function (res, rej) {
    var done = false, ws;
    try { ws = new WebSocket(self.url, ['mqtt']); } catch (e) { rej(e); return; }
    self.ws = ws; ws.binaryType = 'arraybuffer';
    var to = setTimeout(function () { if (!done) { done = true; try { ws.close(); } catch (e) { } rej(new Error('timeout')); } }, 6000);
    ws.onopen = function () {
      var vh = new Uint8Array([0, 4, 77, 81, 84, 84, 4, 2, 0, 45]);
      ws.send(mqPacket(0x10, [vh, mqStr(clientId)]));
    };
    ws.onmessage = function (ev) {
      var d = new Uint8Array(ev.data), nb = new Uint8Array(self.buf.length + d.length);
      nb.set(self.buf); nb.set(d, self.buf.length); self.buf = nb;
      self._parse(function () { if (!done) { done = true; clearTimeout(to); self.ok = true; self._ping(); res(self); } });
    };
    ws.onerror = function () { if (!done) { done = true; clearTimeout(to); rej(new Error('ws')); } };
    ws.onclose = function () { self.ok = false; clearInterval(self.pt); if (!done) { done = true; clearTimeout(to); rej(new Error('closed')); } else if (self.onclose) self.onclose(); };
  });
};
MQ.prototype._ping = function () { var self = this; this.pt = setInterval(function () { self._send(new Uint8Array([0xC0, 0])); }, 25000); };
MQ.prototype._send = function (u8) { if (this.ws && this.ws.readyState === 1) this.ws.send(u8); };
MQ.prototype._parse = function (onConnack) {
  for (;;) {
    var b = this.buf; if (b.length < 2) return;
    var mul = 1, len = 0, i = 1, x;
    do { if (i >= b.length) return; x = b[i++]; len += (x & 127) * mul; mul *= 128; } while (x & 128);
    if (b.length < i + len) return;
    var type = b[0] >> 4, body = b.subarray(i, i + len);
    this.buf = b.slice(i + len);
    if (type === 2) { if (body[1] === 0) onConnack(); }
    else if (type === 3) {
      var tl = (body[0] << 8) | body[1], topic = new TextDecoder().decode(body.subarray(2, 2 + tl)), off = 2 + tl;
      if ((b[0] >> 1) & 3) off += 2;
      var payload = new TextDecoder().decode(body.subarray(off));
      for (var h = 0; h < this.handlers.length; h++) try { this.handlers[h](topic, payload); } catch (e) { console.error(e); }
    }
  }
};
MQ.prototype.subscribe = function (topic) {
  var id = this.pid++; this._send(mqPacket(0x82, [new Uint8Array([id >> 8, id & 255]), mqStr(topic), new Uint8Array([0])]));
};
MQ.prototype.publish = function (topic, msg, retain) {
  this._send(mqPacket(0x30 | (retain ? 1 : 0), [mqStr(topic), utf8(msg)]));
};
MQ.prototype.close = function () { this.onclose = null; try { this.ws.close(); } catch (e) { } };

// 방(대국실): 전체 상태를 통째로 주고받는다(retain). 늦게 들어와도 최신 상태를 받는다.
function Room(code, brokerIdx, myId, onState, onEvent) {
  this.code = code; this.b = brokerIdx; this.id = myId; this.onState = onState; this.onEvent = onEvent;
  this.mq = null; this.state = null; this.lastSeen = 0; this.closed = false;
}
Room.prototype.start = function () {
  var self = this;
  var tryIdx = function (k) {
    var mq = new MQ(BROKERS[k]);
    return mq.connect('rg' + self.id.slice(0, 8) + Math.random().toString(36).slice(2, 8)).then(function () {
      self.mq = mq; self.b = k;
      mq.handlers.push(function (t, p) { self._recv(t, p); });
      mq.subscribe(TOPIC + self.code + '/#');
      mq.onclose = function () { if (!self.closed) { self.onEvent({ t: 'net', ok: false }); setTimeout(function () { self.start(); }, 2000); } };
      self.onEvent({ t: 'net', ok: true });
      clearInterval(self.hb);
      self.hb = setInterval(function () { self.send({ t: 'hb', id: self.id }); }, 8000);
      self.send({ t: 'hb', id: self.id });
      return k;
    });
  };
  if (this.b != null && this.b >= 0) return tryIdx(this.b);
  return tryIdx(0).catch(function () { return tryIdx(1); }).catch(function () { return tryIdx(2); });
};
Room.prototype._recv = function (topic, payload) {
  var msg; try { msg = JSON.parse(payload); } catch (e) { return; }
  if (topic.slice(-6) === '/state') {
    if (!this.state || msg.seq > this.state.seq) { this.state = msg; this.onState(msg); }
  } else if (msg.id !== this.id) { if (msg.t === 'hb') this.lastSeen = Date.now(); this.onEvent(msg); }
};
Room.prototype.setState = function (st) {
  st.seq = (this.state ? this.state.seq : 0) + 1; this.state = st;
  if (this.mq) this.mq.publish(TOPIC + this.code + '/state', JSON.stringify(st), true);
  this.onState(st);
};
Room.prototype.send = function (ev) { if (this.mq) this.mq.publish(TOPIC + this.code + '/ev', JSON.stringify(ev), false); };
Room.prototype.stop = function () { this.closed = true; clearInterval(this.hb); if (this.mq) this.mq.close(); };
function newRoomCode() { var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = ''; for (var i = 0; i < 6; i++) s += a[(Math.random() * a.length) | 0]; return s; }
