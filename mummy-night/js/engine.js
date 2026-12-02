// 게임 진행(권한) 엔진 — 방장 기기(또는 혼자 하기)에서만 돌아갑니다.
// io.info(pi, msg)  : 플레이어별 메시지 (fx=연출, k=지식, log=기록)
// io.ask(pi, prompt, ms): 결정 요청 → Promise<answer>
// io.sync(pi, view) : 화면 상태
import { GUESTS, gname, mysteryCount, shuffle } from './data.js?v=5';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const HIDE_ALWAYS = ['mummy', 'sarc', 'anubis', 'phantom', 'dorian'];

export class Engine {
  constructor(cfg, io) {
    this.io = io;
    this.n = cfg.players.length;
    this.guests = cfg.guests.slice();
    this.players = cfg.players.map((p, i) => ({ name: p.name, bot: !!p.bot, guest: null, revealed: false, archUsed: false, i }));
    this.mys = [];
    this.turn = cfg.first != null ? cfg.first : Math.floor(Math.random() * this.n);
    this.winner = null;
    this.round = 0;
    this.logs = this.players.map(() => []);
    this.stopped = false;
  }
  // ───────── 도우미
  g(i) { return this.players[i].guest; }
  nm(i, viewer) { return i === viewer ? '나' : this.players[i].name; }
  rev(i) { return this.players[i].revealed; }
  isNeighbor(a, b) { const n = this.n; return a !== b && ((a + 1) % n === b || (b + 1) % n === a); }
  faceDown() { return this.mys.map((m, s) => (m.revealed ? -1 : s)).filter(s => s >= 0); }
  inqTargets(p) { return this.players.filter(q => q.i !== p && !q.revealed).map(q => q.i); }
  danceTargets(p) { return this.inqTargets(p); }
  canRequestDance(p) { return !this.rev(p) && !['mirror', 'dorian'].includes(this.g(p)) && this.danceTargets(p).length > 0; }
  // 고발 때 쓸 수 있는 카드: 정체가 드러난 사람·공개된 수수께끼·나 자신을 제외
  accChoices(p) {
    const used = new Set();
    this.players.forEach(q => { if (q.revealed || q.i === p) used.add(q.guest); });
    this.mys.forEach(m => { if (m.revealed) used.add(m.guest); });
    return this.guests.filter(k => !used.has(k));
  }
  all(fn) { for (let i = 0; i < this.n; i++) { const m = fn(i); if (m) this.io.info(i, m); } }
  log(fn, cls) { for (let i = 0; i < this.n; i++) { const t = typeof fn === 'function' ? fn(i) : fn; if (t) { this.logs[i].push({ t, c: cls || '' }); if (this.logs[i].length > 120) this.logs[i].shift(); } } }
  plog(i, t, cls) { this.logs[i].push({ t, c: cls || 'pv' }); }
  view(i) {
    const me = this.players[i];
    return {
      me: i, n: this.n, turn: this.turn, round: this.round, guests: this.guests,
      players: this.players.map(q => ({ name: q.name, bot: q.bot, revealed: q.revealed, guest: (q.revealed || q.i === i) ? q.guest : null, archUsed: q.i === i ? q.archUsed : undefined })),
      mys: this.mys.map(m => ({ revealed: m.revealed, guest: m.revealed ? m.guest : null })),
      myGuest: me.guest, winner: this.winner, log: this.logs[i].slice(-60),
      canDance: this.canRequestDance(i),
    };
  }
  sync() { for (let i = 0; i < this.n; i++) this.io.sync(i, this.view(i)); }

  // ───────── 준비
  async setup() {
    const pool = this.guests.filter(k => k !== 'mummy');
    shuffle(pool);
    const mc = mysteryCount(this.n);
    this.mys = pool.splice(0, mc).map(guest => ({ guest, revealed: false }));
    const deal = shuffle(pool.concat(['mummy']));
    this.players.forEach((p, i) => { p.guest = deal[i]; });
    this.log('🎭 가면무도회가 시작되었습니다! 손님: ' + this.guests.map(gname).join(', '), 'sys');
    this.sync();
    this.all(i => ({ fx: { type: 'deal', mys: mc, first: this.turn } }));
    await sleep(600 + this.n * 260 + mc * 260);
    this.all(i => ({ k: { k: 'own', guest: this.g(i) }, fx: { type: 'own', guest: this.g(i) } }));
    this.players.forEach((p, i) => this.plog(i, `내 손님 카드는 「${gname(p.guest)}」입니다.`));
    this.all(i => ({ k: { k: 'start', guests: this.guests, n: this.n, mys: mc } }));
    this.sync();
    await sleep(1400);
  }

  async run() {
    await this.setup();
    let guard = 0;
    while (!this.winner && !this.stopped && guard++ < 400) {
      await this.takeTurn(this.turn);
      if (this.winner || this.stopped) break;
      this.turn = (this.turn + 1) % this.n;
      if (this.turn === 0) this.round++;
    }
    this.sync();
    return this.winner;
  }

  async ask(i, prompt, ms) {
    this.sync();
    const a = await this.io.ask(i, prompt, ms);
    return a || {};
  }

  // ───────── 차례
  async takeTurn(p) {
    this.turn = p;
    this.all(i => ({ fx: { type: 'turn', p } }));
    this.sync();
    await sleep(500);
    const opts = {
      type: 'turn', inq: this.inqTargets(p), dance: this.canRequestDance(p) ? this.danceTargets(p) : [],
      acc: this.accChoices(p), accTargets: this.inqTargets(p), arch: this.g(p) === 'arch' && !this.players[p].archUsed,
    };
    let a = await this.ask(p, opts, 75000);
    if (a.act === 'inq' && opts.inq.includes(a.target) && this.guests.includes(a.guest)) return this.inquiry(p, a.target, a.guest);
    if (a.act === 'dance' && opts.dance.includes(a.target)) return this.dance(p, a.target);
    if (a.act === 'accuse') return this.accuse(p, a);
    // 잘못된 응답 → 무작위 질문
    const t = opts.inq[Math.floor(Math.random() * opts.inq.length)];
    if (t != null) return this.inquiry(p, t, this.guests[Math.floor(Math.random() * this.guests.length)]);
  }

  // ───────── 질문
  async inquiry(p, t, x) {
    this.log(i => `🗣 ${this.nm(p, i)} → ${this.nm(t, i)}: "혹시 「${gname(x)}」인가요?"`);
    this.all(i => ({ fx: { type: 'ask', from: p, to: t, guest: x }, k: { k: 'asked', from: p, to: t, guest: x } }));
    this.sync();
    await sleep(1500);
    let ans = this.g(t) === x;
    if (this.g(t) === 'mummy') ans = false;
    if (this.g(t) === 'sarc') ans = true;
    this.all(i => ({ fx: { type: 'whisper', from: t, to: p, ans: i === p ? ans : undefined, forced: i === t ? (this.g(t) === 'mummy' || this.g(t) === 'sarc') : undefined, mine: i === t ? ans : undefined } }));
    this.io.info(p, { k: { k: 'inq', target: t, guest: x, ans } });
    this.plog(p, `🤫 ${this.players[t].name}의 속삭임: 「${ans ? '네' : '아니요'}」`, ans ? 'pv yes' : 'pv no');
    this.plog(t, `🤫 ${this.players[p].name}에게 「${ans ? '네' : '아니요'}」라고 속삭였습니다.`);
    this.sync();
    await sleep(2300);
    if (!ans && this.g(t) === 'phantom' && !this.rev(t)) {
      const a = await this.ask(t, { type: 'phantom', target: p, acc: this.accChoices(t) }, 15000);
      if (a.yes && this.guests.includes(a.guest)) await this.single(t, p, a.guest, 'phantom');
    }
  }

  // ───────── 춤
  async dance(p, t) {
    this.log(i => `💃 ${this.nm(p, i)} → ${this.nm(t, i)}: "저와 춤추시겠어요?"`);
    this.all(i => ({ fx: { type: 'danceReq', from: p, to: t }, k: { k: 'danceReq', from: p, to: t } }));
    this.sync();
    await sleep(900);
    const forced = ['arch', 'sarc'].includes(this.g(t));
    const a = await this.ask(t, { type: 'danceResp', from: p, forced }, 25000);
    const accept = forced ? true : !!a.accept;
    this.log(i => accept ? `🙆 ${this.nm(t, i)}: "기꺼이요!"` : `🙅 ${this.nm(t, i)}: "사양할게요."`);
    this.all(i => ({ fx: { type: 'danceResp', from: p, to: t, accept }, k: { k: 'danceResp', from: p, to: t, accept } }));
    this.sync();
    await sleep(1100);
    if (accept) return this.runDance([p, t]);
    if (this.g(p) === 'anubis') return this.anubis(p);
    const targets = this.inqTargets(p).filter(x => x !== t);
    if (!targets.length) { this.log('질문할 수 있는 사람이 없어 차례가 끝납니다.', 'sys'); return; }
    const b = await this.ask(p, { type: 'inqAfter', inq: targets }, 60000);
    if (targets.includes(b.target) && this.guests.includes(b.guest)) return this.inquiry(p, b.target, b.guest);
    return this.inquiry(p, targets[0], this.guests[Math.floor(Math.random() * this.guests.length)]);
  }

  hides(x, D, mirrorIn) {
    if (mirrorIn) return false;
    const gx = this.g(x);
    if (HIDE_ALWAYS.includes(gx)) return true;
    if (gx === 'sasq') return !D.some(y => y !== x && this.isNeighbor(x, y));
    return false;
  }

  async runDance(D) {
    const t0 = Date.now();
    this.log(i => `🎶 ${D.map(x => this.nm(x, i)).join(' & ')}의 비공개 춤 — 다른 손님 화면은 블라인드 처리됩니다.`);
    this.all(i => ({ fx: { type: 'danceStart', dancers: D.slice(), inDance: D.includes(i) } }));
    this.sync();
    await sleep(1200);
    // 가고일 끼어들기
    const gp = this.players.findIndex((q, i) => q.guest === 'garg' && !D.includes(i) && !q.revealed);
    if (gp >= 0) {
      const a = await this.ask(gp, { type: 'garg', dancers: D.slice() }, 12000);
      if (a.join) {
        D.push(gp);
        for (const x of D) this.io.info(x, { fx: { type: 'gargJoin', who: gp } });
        await sleep(900);
      }
    }
    const mirrorIn = D.some(x => this.g(x) === 'mirror');
    const shown = {};
    for (const x of D) shown[x] = this.hides(x, D, mirrorIn) ? 'back' : this.g(x);
    if (gp >= 0 && D.includes(gp)) shown[gp] = 'garg';
    for (const x of D) {
      this.io.info(x, { fx: { type: 'danceShow', dancers: D.slice(), shown: { ...shown }, mirror: mirrorIn }, k: { k: 'see', dancers: D.slice(), shown: { ...shown } } });
      for (const y of D) if (y !== x) this.plog(x, shown[y] === 'back' ? `🎭 ${this.players[y].name}는(은) 얼굴을 가렸습니다 (카드 뒷면).` : `👁 ${this.players[y].name}의 정체: 「${gname(shown[y])}」`);
    }
    await sleep(3200);
    const order = D.slice().sort((a, b) => ((a - this.turn + this.n) % this.n) - ((b - this.turn + this.n) % this.n));
    const showedLater = new Set();
    for (const x of order) {
      if (this.g(x) === 'sasq' && shown[x] !== 'back' && this.faceDown().length) {
        const slots = this.faceDown();
        const a = await this.ask(x, { type: 'sasq', slots }, 15000);
        const s = slots.includes(a.slot) ? a.slot : null;
        if (s != null) {
          this.io.info(x, { fx: { type: 'peek', slot: s, guest: this.mys[s].guest }, k: { k: 'peek', slot: s, guest: this.mys[s].guest } });
          this.plog(x, `🔍 수수께끼 손님 ${s + 1}번은 「${gname(this.mys[s].guest)}」입니다.`);
          await sleep(1800);
        }
      }
      if (this.g(x) === 'dorian' && this.faceDown().length) {
        const slots = this.faceDown();
        const a = await this.ask(x, { type: 'dorian', slots }, 15000);
        const s = slots.includes(a.slot) ? a.slot : null;
        if (s != null) {
          const old = this.mys[s].guest;
          this.mys[s].guest = 'dorian';
          this.players[x].guest = old;
          showedLater.add(x);
          for (const y of D) {
            if (y === x) this.io.info(y, { fx: { type: 'newGuest', slot: s, guest: old }, k: { k: 'swapSelf', slot: s, guest: old } });
            else this.io.info(y, { fx: { type: 'dorianSwap', who: x, slot: s }, k: { k: 'swapSeen', who: x, slot: s } });
          }
          this.plog(x, `🖼 수수께끼 손님 ${s + 1}번과 카드를 바꿨습니다. 이제 나는 「${gname(old)}」입니다!`);
          D.filter(y => y !== x).forEach(y => this.plog(y, `🖼 ${this.players[x].name}는(은) 「도리언 그레이의 초상」이었고, 수수께끼 손님 ${s + 1}번과 카드를 바꿨습니다!`));
          await sleep(2200);
        }
      }
    }
    const wait = 5200 - (Date.now() - t0);
    if (wait > 0) await sleep(wait);
    this.all(i => ({ fx: { type: 'danceEnd', dancers: D.slice() } }));
    this.log('🎶 춤이 끝났습니다. 블라인드가 걷힙니다.', 'sys');
    this.sync();
    await sleep(900);
    for (const x of order) {
      if (this.g(x) === 'cat' && !this.rev(x)) {
        const el = D.filter(y => y !== x && shown[y] === 'back' && !showedLater.has(y));
        if (!el.length) continue;
        const a = await this.ask(x, { type: 'cat', targets: el, acc: this.accChoices(x) }, 15000);
        if (el.includes(a.target) && this.guests.includes(a.guest)) { await this.single(x, a.target, a.guest, 'cat'); if (this.winner) return; }
      }
    }
  }

  async anubis(p) {
    this.log(i => `🐺 ${this.nm(p, i)}의 춤 신청이 거절당했습니다… 아누비스의 저주!`);
    const slots = this.faceDown();
    if (slots.length) {
      const a = await this.ask(p, { type: 'anubisMys', slots }, 20000);
      const s = slots.includes(a.slot) ? a.slot : slots[0];
      this.mys[s].revealed = true;
      this.log(i => `🃏 수수께끼 손님 ${s + 1}번 공개: 「${gname(this.mys[s].guest)}」`, 'sys');
      this.all(i => ({ fx: { type: 'mysReveal', slot: s, guest: this.mys[s].guest }, k: { k: 'mysReveal', slot: s, guest: this.mys[s].guest } }));
      this.sync();
      await sleep(2000);
    }
    const opts = { type: 'turn', forced: 'accuse', inq: [], dance: [], acc: this.accChoices(p), accTargets: this.inqTargets(p), arch: false };
    const a = await this.ask(p, opts, 90000);
    return this.accuse(p, a.act === 'accuse' ? a : {});
  }

  revealSelf(p) {
    if (this.rev(p)) return;
    this.players[p].revealed = true;
    this.log(i => `🃏 ${this.nm(p, i)}의 정체 공개: 「${gname(this.g(p))}」`, 'sys');
    this.all(i => ({ fx: { type: 'reveal', who: p, guest: this.g(p) }, k: { k: 'reveal', who: p, guest: this.g(p) } }));
  }

  // ───────── 고발
  async accuse(p, a) {
    const isArch = this.g(p) === 'arch' && !this.players[p].archUsed;
    if (isArch) {
      this.players[p].archUsed = true;
      const targets = this.inqTargets(p);
      const t = targets.includes(a.target) ? a.target : targets[0];
      this.revealSelf(p); this.sync();
      await sleep(1500);
      if (t == null) return;
      return this.single(p, t, 'mummy', 'arch', true);
    }
    this.revealSelf(p); this.sync();
    await sleep(1500);
    const targets = this.inqTargets(p);
    const choices = this.accChoices(p);
    // 응답 검증: 대상마다 서로 다른 카드
    let assign = {};
    const used = new Set(); let ok = a && a.assign && typeof a.assign === 'object';
    if (ok) for (const t of targets) { const k = a.assign[t]; if (!choices.includes(k) || used.has(k)) { ok = false; break; } used.add(k); assign[t] = k; }
    if (!ok) { assign = {}; const pool = shuffle(choices.slice()); targets.forEach((t, j) => { assign[t] = pool[j]; }); }
    this.log(i => `⚖ ${this.nm(p, i)}의 고발! ` + targets.map(t => `${this.nm(t, i)}=「${gname(assign[t])}」`).join(', '));
    this.all(i => ({ fx: { type: 'accuse', who: p, assign } }));
    this.sync();
    await sleep(900 + targets.length * 380);
    const answers = shuffle(targets.map(t => this.g(t) === assign[t]));
    const yes = answers.filter(Boolean).length, no = answers.length - yes;
    this.all(i => ({ fx: { type: 'accResult', who: p, cards: answers, mine: targets.includes(i) ? this.g(i) === assign[i] : undefined }, k: { k: 'accuse', who: p, assign, yes } }));
    await sleep(1600 + answers.length * 700);
    if (no === 0) return this.win(p, 'accuse');
    this.log(i => `❌ 고발 실패 — 「네」 ${yes}장, 「아니요」 ${no}장. 게임은 계속됩니다.`, 'bad');
    this.all(i => ({ fx: { type: 'reshuffle' } }));
    this.sync();
    await sleep(1000);
  }

  // 한 명만 고발 (고양이 도둑 · 유령 · 고고학자 첫 고발)
  async single(p, t, guest, why, alreadyRevealed) {
    if (!alreadyRevealed) { this.revealSelf(p); this.sync(); await sleep(1400); }
    const label = { cat: '고양이 도둑의 한 방', phantom: '유령의 역습', arch: '고고학자의 발굴' }[why] || '고발';
    this.log(i => `⚖ ${label}! ${this.nm(p, i)} → ${this.nm(t, i)}=「${gname(guest)}」`);
    this.all(i => ({ fx: { type: 'accuse', who: p, assign: { [t]: guest }, why } }));
    this.sync();
    await sleep(1400);
    const ans = this.g(t) === guest;
    this.all(i => ({ fx: { type: 'accResult', who: p, cards: [ans], mine: i === t ? ans : undefined }, k: { k: 'accuse', who: p, assign: { [t]: guest }, yes: ans ? 1 : 0 } }));
    await sleep(2400);
    if (ans) return this.win(p, why);
    this.log(i => `❌ 틀렸습니다! 게임은 계속됩니다.`, 'bad');
    this.all(i => ({ fx: { type: 'reshuffle' } }));
    this.sync();
    await sleep(900);
  }

  win(p, why) {
    this.winner = { p, why, guest: this.g(p), all: this.players.map(q => q.guest), mys: this.mys.map(m => m.guest) };
    const w = { accuse: '모든 손님의 정체를 맞혔습니다', cat: '고양이 도둑의 고발이 적중했습니다', phantom: '박물관의 유령의 고발이 적중했습니다', arch: '고고학자가 미라를 찾아냈습니다' }[why];
    this.log(i => `🏆 ${this.nm(p, i)} 승리! ${w}.`, 'win');
    this.all(i => ({ fx: { type: 'win', ...this.winner } }));
    this.sync();
  }
}
