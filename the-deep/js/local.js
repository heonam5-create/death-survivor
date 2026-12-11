// 로컬 게임 컨트롤러 (AI 대전 / 같은 기기 대전) — 규칙은 engine.js가 판정
import * as E from './engine.js';
import { aiAction } from './ai.js';
import { settings, addRecord } from './store.js';

const SAVE_KEY = 'thedeep.local.v1';

export class LocalController {
  constructor({ players, seed = (Math.random() * 2 ** 32) >>> 0, startPlayer, hotseat = false, rig, solo = false, restore = null, onExit, onUi }) {
    this.state = restore || E.createGame({ players, seed, startPlayer, rig, solo });
    this.hotseat = hotseat || (restore?.hotseat ?? false);
    this.state.hotseat = this.hotseat;
    this.subs = new Set();
    this.onExit = onExit; this.onUi = onUi;
    this.mode = 'local';
    const humans = this.state.players.map((p, i) => (p.ai ? -1 : i)).filter((i) => i >= 0);
    this.viewSeat = humans.includes(this.state.current) ? this.state.current : humans[0] ?? -1;
    this.timer = null;
    this.saveable = !solo;
  }
  viewer() { return this.viewSeat; }
  view() { return E.viewFor(this.state, this.viewSeat); }
  canAct() { const p = this.state.players[this.state.current]; return !p.ai && this.state.current === this.viewSeat; }
  subscribe(fn) {
    this.subs.add(fn); fn(this.view());
    this.kick();
    return () => { this.subs.delete(fn); clearTimeout(this.timer); this.dead = true; };
  }
  notify() { const v = this.view(); for (const f of this.subs) f(v); }
  attach(gv) { this.gv = gv; }

  async send(a) {
    try {
      E.applyAction(this.state, a);
    } catch (e) {
      if (e instanceof E.RuleError) return { error: e.message };
      console.error(e); return { error: '오류가 발생했습니다.' };
    }
    this.afterChange();
    return {};
  }
  afterChange() {
    this.save();
    // 같은 기기 대전: 사람 차례가 바뀌면 가림막
    const cur = this.state.players[this.state.current];
    if (this.hotseat && !cur.ai && this.state.current !== this.viewSeat && !this.state.gameOver) {
      this.viewSeat = this.state.current;
      this.notify();
      this.gv?.setCover(this.state.current);
    } else this.notify();
    this.kick();
  }
  kick() {
    clearTimeout(this.timer);
    if (this.dead || this.state.gameOver) return;
    const pi = this.state.current;
    const p = this.state.players[pi];
    if (!p.ai) return;
    const a = aiAction(this.state, pi, p.level || 'normal');
    const base = { play: 330, dive: 650, catch: 1000, legend: 1300, endCatch: 600, buy: 850, scrap: 800, endTurn: 900, playAll: 400 }[a.type] || 600;
    this.timer = setTimeout(async () => {
      if (this.dead) return;
      const r = await this.send(a);
      if (r.error) { console.warn('AI 행동 거부(안전 처리):', r.error, a); try { E.applyAction(this.state, { type: this.state.phase === 'play' ? 'playAll' : 'endTurn', p: pi }); } catch (e) {} this.afterChange(); }
    }, base / (settings.animSpeed || 1));
  }
  save() {
    if (!this.saveable) return;
    try {
      if (this.state.gameOver) localStorage.removeItem(SAVE_KEY);
      else localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
    } catch (e) {}
  }
  onGameOver(v) {
    if (this.recorded) return; this.recorded = true;
    if (!this.saveable) return;
    const me = this.viewSeat;
    addRecord({ mode: this.hotseat ? '같은 기기' : 'AI 대전', players: v.players.map((p) => p.name + (p.ai ? `(AI·${{ easy: '초보', normal: '일반', hard: '고급' }[p.level]})` : '')),
      winners: v.result.winners.map((i) => v.players[i].name), legends: v.players.map((p) => p.legends.length), win: v.result.winners.includes(me), rounds: v.round });
  }
  exit() { clearTimeout(this.timer); this.dead = true; this.onExit?.(); }
  ui(k) { this.onUi?.(k); }
  static saved() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && !s.gameOver ? s : null; } catch (e) { return null; } }
  static clearSaved() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }
}
