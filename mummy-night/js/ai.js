// AI 손님 — 들은 정보로 가능한 정체 조합을 계산해서 추리합니다.
import { HIDERS } from './data.js?v=5';

const HIDE_ALWAYS = ['mummy', 'sarc', 'anubis', 'phantom', 'dorian'];
const rnd = a => a[Math.floor(Math.random() * a.length)];

export class Brain {
  constructor(me, level = 2) { this.me = me; this.level = level; this.reset(); }
  reset() { this.guests = []; this.n = 0; this.mc = 0; this.own = null; this.facts = []; this.cons = []; this.rev = {}; this.mrev = {}; this.turns = 0; }
  // 위치: 0..n-1 = 플레이어, n.. = 수수께끼
  init() {
    const P = this.n + this.mc;
    this.cand = [];
    for (let i = 0; i < P; i++) {
      let s = new Set(this.guests);
      if (i >= this.n) s.delete('mummy');
      this.cand.push(s);
    }
    this.fix(this.me, this.own);
  }
  fix(pos, g) { if (!this.cand || g == null) return; this.cand[pos] = new Set([g]); }
  restrict(pos, allowed) {
    if (!this.cand) return;
    const s = new Set([...this.cand[pos]].filter(x => allowed.includes(x)));
    if (s.size) this.cand[pos] = s; // 모순이면(도리언 교체 등) 무시
  }
  remove(pos, list) { this.restrict(pos, [...this.cand[pos]].filter(x => !list.includes(x))); }
  neighbors(a, b) { const n = this.n; return a !== b && ((a + 1) % n === b || (b + 1) % n === a); }

  onInfo(k) {
    switch (k.k) {
      case 'start': this.guests = k.guests; this.n = k.n; this.mc = k.mys; this.init(); for (const [p, g] of Object.entries(this.rev)) this.fix(+p, g); break;
      case 'own': this.own = k.guest; if (this.cand) this.fix(this.me, k.guest); break;
      case 'inq': {
        const has = g => this.guests.includes(g);
        if (k.ans) { let al = [k.guest]; if (has('sarc')) al.push('sarc'); al = al.filter(x => x !== 'mummy'); this.restrict(k.target, al); }
        else { const rm = ['sarc']; if (k.guest !== 'mummy') rm.push(k.guest); this.remove(k.target, rm); }
        break;
      }
      case 'danceReq': this.remove(k.from, ['mirror', 'dorian']); break;
      case 'danceResp': if (!k.accept) this.remove(k.to, ['arch', 'sarc']); break;
      case 'see': {
        for (const [ps, sh] of Object.entries(k.shown)) {
          const p = +ps; if (p === this.me) continue;
          if (sh !== 'back') this.fix(p, sh);
          else {
            const nb = k.dancers.some(y => y !== p && this.neighbors(p, y));
            const al = HIDE_ALWAYS.slice(); if (!nb) al.push('sasq');
            this.restrict(p, al);
          }
        }
        break;
      }
      case 'peek': this.fix(this.n + k.slot, k.guest); break;
      case 'swapSelf': this.own = k.guest; this.fix(this.me, k.guest); this.fix(this.n + k.slot, 'dorian'); this.cons = []; break;
      case 'swapSeen': {
        // 그 사람은 이제 수수께끼에 있던 손님 → 해당 수수께끼의 후보를 넘겨받음
        const ms = this.n + k.slot; const prev = new Set(this.cand[ms]); prev.delete('dorian');
        this.cand[k.who] = prev.size ? prev : new Set(this.guests.filter(g => g !== 'dorian' && g !== 'mummy'));
        this.fix(ms, 'dorian'); this.cons = []; break;
      }
      case 'reveal': this.rev[k.who] = k.guest; this.fix(k.who, k.guest); break;
      case 'mysReveal': this.mrev[k.slot] = k.guest; this.fix(this.n + k.slot, k.guest); break;
      case 'accuse': this.cons.push({ assign: k.assign, yes: k.yes }); if (this.cons.length > 6) this.cons.shift(); break;
    }
  }

  // 가능한 정체 조합(완전 매칭)을 셉니다
  solve(cap = 4000) {
    if (!this.cand) return { sols: [], total: 0 };
    const P = this.cand.length;
    const order = [...Array(P).keys()].sort((a, b) => this.cand[a].size - this.cand[b].size);
    const used = new Set(); const cur = new Array(P); const sols = [];
    const self = this;
    function ok() {
      for (const c of self.cons) {
        let y = 0; for (const [t, g] of Object.entries(c.assign)) if (cur[+t] === g) y++;
        if (y !== c.yes) return false;
      }
      return true;
    }
    function rec(d) {
      if (sols.length >= cap) return;
      if (d === P) { if (ok()) sols.push(cur.slice()); return; }
      const pos = order[d];
      const arr = [...self.cand[pos]]; for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
      for (const g of arr) { if (used.has(g)) continue; used.add(g); cur[pos] = g; rec(d + 1); used.delete(g); }
    }
    rec(0);
    if (!sols.length && this.cons.length) { this.cons = []; return this.solve(cap); }
    return { sols };
  }
  marg(sols) {
    const P = this.cand.length; const m = [...Array(P)].map(() => ({}));
    for (const s of sols) s.forEach((g, p) => { m[p][g] = (m[p][g] || 0) + 1; });
    const N = sols.length || 1;
    m.forEach(o => { for (const g in o) o[g] /= N; });
    return m;
  }
  best(o) { let bg = null, bp = -1; for (const g in o) if (o[g] > bp) { bp = o[g]; bg = g; } return [bg, bp]; }
  entropy(o) { let h = 0; for (const g in o) { const p = o[g]; if (p > 0) h -= p * Math.log2(p); } return h; }

  // ───────── 결정
  decide(p) {
    try { return this._decide(p); } catch (e) { console.warn(e); return this.fallback(p); }
  }
  fallback(p) {
    if (p.type === 'turn') { const t = rnd(p.inq.length ? p.inq : p.accTargets); if (p.forced === 'accuse' || !p.inq.length) return { act: 'accuse', assign: {}, target: t }; return { act: 'inq', target: t, guest: rnd(this.guests) }; }
    if (p.type === 'inqAfter') return { target: rnd(p.inq), guest: rnd(this.guests) };
    if (p.type === 'danceResp') return { accept: Math.random() < 0.5 };
    return {};
  }
  _decide(p) {
    if (!this.cand) this.init();
    const { sols } = this.solve();
    const m = this.marg(sols);
    switch (p.type) {
      case 'turn': return this.turn(p, sols, m);
      case 'inqAfter': return this.pickInq(p.inq, m);
      case 'danceResp': {
        const hideMe = HIDERS.includes(this.own);
        let pr = hideMe ? 0.75 : 0.5;
        if (this.own === 'mirror') pr = 0.85;
        if (this.own === 'cat') pr = 0.7;
        return { accept: Math.random() < pr };
      }
      case 'garg': return { join: Math.random() < 0.6 };
      case 'sasq': return { slot: rnd(p.slots.filter(s => this.cand[this.n + s].size > 1).concat(p.slots)) };
      case 'dorian': return Math.random() < 0.35 ? { slot: rnd(p.slots) } : { slot: null };
      case 'anubisMys': return { slot: rnd(p.slots) };
      case 'cat': {
        let bt = null, bg = null, bp = 0;
        for (const t of p.targets) { const [g, pr] = this.best(m[t]); if (pr > bp && p.acc.includes(g)) { bp = pr; bg = g; bt = t; } }
        return bp >= 0.5 ? { target: bt, guest: bg } : { target: null };
      }
      case 'phantom': { const [g, pr] = this.best(m[p.target]); return pr >= 0.55 && p.acc.includes(g) ? { yes: true, guest: g } : { yes: false }; }
    }
    return {};
  }
  bestAssign(sols, targets) {
    const cnt = new Map();
    for (const s of sols) { const key = targets.map(t => s[t]).join('|'); cnt.set(key, (cnt.get(key) || 0) + 1); }
    let bk = null, bc = 0; for (const [k, c] of cnt) if (c > bc) { bc = c; bk = k; }
    if (!bk) return { assign: null, conf: 0 };
    const gs = bk.split('|'); const assign = {}; targets.forEach((t, j) => { assign[t] = gs[j]; });
    return { assign, conf: bc / (sols.length || 1) };
  }
  turn(p, sols, m) {
    this.turns++;
    const targets = p.accTargets;
    if (p.arch) {
      let bt = null, bp = 0; for (const t of targets) { const pr = (m[t] && m[t].mummy) || 0; if (pr > bp) { bp = pr; bt = t; } }
      if (p.forced === 'accuse' || bp >= (this.turns > 4 ? 0.5 : 0.66)) return { act: 'accuse', target: bt != null ? bt : targets[0] };
    }
    const { assign, conf } = this.bestAssign(sols, targets);
    const valid = assign && targets.every(t => p.acc.includes(assign[t]));
    const urge = Math.min(0.45, this.turns * 0.03);
    if (p.forced === 'accuse' || (valid && (conf >= 0.999 || (conf >= 0.5 && Math.random() < conf * 0.4 + urge) || (this.turns > 14 && conf > 0.25)))) {
      return { act: 'accuse', assign: valid ? assign : {} };
    }
    // 정보 모으기: 불확실성이 큰 상대를 고름
    const pool = (p.dance.length ? p.dance : p.inq);
    const sorted = pool.slice().sort((a, b) => this.entropy(m[b]) - this.entropy(m[a]));
    const tgt = sorted[0];
    let wantDance = p.dance.length > 0 && Math.random() < (this.own === 'anubis' ? 0.2 : 0.55);
    if (wantDance && tgt != null) {
      // 상대가 얼굴을 가릴 확률이 높으면 질문이 나을 수 있음
      let hp = 0; for (const g in m[tgt]) if (HIDE_ALWAYS.includes(g)) hp += m[tgt][g];
      if (hp > 0.7 && this.own !== 'mirror' && this.own !== 'cat') wantDance = false;
      if (wantDance) return { act: 'dance', target: tgt };
    }
    return { act: 'inq', ...this.pickInq(p.inq, m) };
  }
  pickInq(inq, m) {
    const t = inq.slice().sort((a, b) => this.entropy(m[b]) - this.entropy(m[a]))[0];
    const o = m[t] || {};
    // "석관/미라"는 답이 고정이라 정보가 적음 → 가능하면 다른 후보를 물어봄
    const opts = Object.entries(o).sort((a, b) => b[1] - a[1]).map(e => e[0]);
    let g = opts.find(x => x !== 'sarc' && x !== 'mummy') || opts[0] || rnd(this.guests);
    if (Math.random() < 0.25 && opts.length > 1) g = rnd(opts.slice(0, 3));
    return { target: t, guest: g };
  }
}
