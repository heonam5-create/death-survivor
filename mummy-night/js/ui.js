// 게임 화면 — 렌더링 · 카드 연출 · 선택창
import { GUESTS, gname, img } from './data.js?v=5';
import { sfx, playBgm, nextNight } from './audio.js?v=5';

const $ = s => document.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 카드 뒤집기 — 2D 방식(좌우 반전 없이 항상 바르게 보임)
function flipC(el, down) {
  if (!el || el.classList.contains('down') === down) return;
  const a = el.animate([{ scale: '1 1' }, { scale: '0.02 1' }], { duration: 140, easing: 'ease-in' });
  a.onfinish = () => { el.classList.toggle('down', down); el.animate([{ scale: '0.02 1' }, { scale: '1.06 1' }, { scale: '1 1' }], { duration: 230, easing: 'ease-out' }); };
}
export function toast(t, ms = 1800) { const el = $('#toast'); el.innerHTML = t; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), ms); }
export function modal(html) { $('#mbody').innerHTML = html; $('#modal').classList.add('on'); }
export function closeModal() { $('#modal').classList.remove('on'); }
export function zoomCard(k, mode = 'guest') {
  const g = GUESTS[k]; if (!g) return;
  sfx('click'); sfx('flip', { vol: .5 });
  modal(`<div class="zoom"><div class="card" style="background-image:url(${img[mode](k)})"></div><h2>${g.name}${g.adv ? ' <small style="font-size:13px;color:#b9a98a">(고급)</small>' : ''}</h2><div class="desc">${esc(g.desc)}</div></div>`);
}

export class GameUI {
  constructor(send) {
    this.send = send; // (answer) => void
    this.v = null; this.q = []; this.busy = false; this.pending = null; this.notes = {}; this.peeked = {}; this.accTags = {};
    this.lastTurn = -1; this.mode = null;
    $('#myCard').onclick = () => { if (this.v && this.v.myGuest) zoomCard(this.v.myGuest); };
    $('#pickCancel').onclick = () => this.cancelPick();
    $('#actInq').onclick = () => this.startInq(this.pending && this.pending.p.inq);
    $('#actDance').onclick = () => this.startDance();
    $('#actAcc').onclick = () => this.openAccuse(false);
    window.addEventListener('resize', () => this.v && this.render());
  }
  reset() { this.q = []; this.busy = false; this.pending = null; this.notes = {}; this.peeked = {}; this.accTags = {}; this.v = null; this.closeSheet(); $('#ov').className = 'ov'; $('#ov').innerHTML = ''; $('#fly').innerHTML = ''; $('#bubbles').innerHTML = ''; }

  // ───────── 메시지 큐 (연출을 순서대로)
  onView(v) { this.q.push({ v }); this.pump(); }
  onInfo(m) { if (m.fx) { this.q.push({ fx: m.fx }); this.pump(); } }
  onAsk(id, p, ms) { this.q.push({ ask: { id, p, ms, at: Date.now() } }); this.pump(); }
  async pump() {
    if (this.busy) return; this.busy = true;
    while (this.q.length) {
      const it = this.q.shift();
      try {
        if (it.v) { this.v = it.v; this.render(); }
        else if (it.fx) { const fast = this.q.filter(x => x.fx).length > 5; await this.fx(it.fx, fast); }
        else if (it.ask) { const left = it.ask.ms ? it.ask.ms - (Date.now() - it.ask.at) : 0; this.prompt(it.ask.id, it.ask.p, left); }
      } catch (e) { console.warn(e); }
    }
    this.busy = false;
  }

  // ───────── 렌더
  seatPos(i) {
    const v = this.v, n = v.n, k = (i - v.me + n) % n;
    const a = (90 + 360 * k / n) * Math.PI / 180;
    return { x: 50 + 42 * Math.cos(a), y: 47 + 40 * Math.sin(a) };
  }
  seatEl(i) { return i === this.v.me ? $('#myCard') : document.querySelector(`.seat[data-i="${i}"] .card`); }
  render() {
    const v = this.v; if (!v) return;
    // 상단
    const tp = v.players[v.turn];
    $('#turnInfo').innerHTML = v.winner ? '<b>게임 종료</b>' : `<b>${v.turn === v.me ? '내 차례' : esc(tp.name) + '의 차례'}</b><br>${v.n}명 · 수수께끼 ${v.mys.length}장`;
    // 고발 카드 진열
    const outSet = new Set(v.players.filter(p => p.revealed).map(p => p.guest).concat(v.mys.filter(m => m.revealed).map(m => m.guest)));
    $('#strip').innerHTML = v.guests.map(k => `<div class="sc${outSet.has(k) ? ' out' : ''}" data-k="${k}" style="background-image:url(${img.acc(k)})" title="${gname(k)}"></div>`).join('');
    $('#strip').querySelectorAll('.sc').forEach(el => el.onclick = () => zoomCard(el.dataset.k));
    // 좌석
    let html = '';
    v.players.forEach((p, i) => {
      if (i === v.me) return;
      const pos = this.seatPos(i);
      const face = p.revealed ? `style="background-image:url(${img.guest(p.guest)})"` : '';
      const tag = this.accTags[i] ? `<div class="card acctag" style="background-image:url(${img.acc(this.accTags[i])})"></div>` : '';
      html += `<div class="seat${i === v.turn && !v.winner ? ' turn' : ''}" data-i="${i}" style="left:${pos.x}%;top:${pos.y}%">
        <div class="card${p.revealed ? '' : ' back'}" ${face}></div>${tag}
        <div class="nm">${p.bot ? '<i>AI</i>' : ''}${esc(p.name)}</div></div>`;
    });
    $('#seats').innerHTML = html;
    $('#seats').querySelectorAll('.seat').forEach(el => el.onclick = () => this.seatClick(+el.dataset.i));
    // 수수께끼
    $('#center').innerHTML = v.mys.map((m, s) => {
      const k = m.revealed ? m.guest : null;
      const pk = !k && this.peeked[s] ? `<div class="peek">봄</div>` : '';
      return `<div class="mslot" data-s="${s}"><div class="card${k ? '' : ' back'}" ${k ? `style="background-image:url(${img.guest(k)})"` : ''}>${pk}</div><span>수수께끼 ${s + 1}</span></div>`;
    }).join('');
    $('#center').querySelectorAll('.mslot').forEach(el => el.onclick = () => { const s = +el.dataset.s; const m = v.mys[s]; if (m.revealed) zoomCard(m.guest); else if (this.peeked[s]) { zoomCard(this.peeked[s]); } else toast('뒷면인 수수께끼 손님입니다'); });
    // 내 카드
    const me = v.players[v.me];
    $('#myCard').style.backgroundImage = v.myGuest ? `url(${img.guest(v.myGuest)})` : `url(${img.back})`;
    $('#myLabel').innerHTML = v.myGuest ? `내 손님: <b style="color:var(--gold2)">${gname(v.myGuest)}</b>${me.revealed ? ' (공개됨)' : ''}` : '내 손님';
    // 기록
    $('#ticker').innerHTML = v.log.slice(-2).map(l => `<div class="${l.c}">${esc(l.t)}</div>`).join('');
    this.renderActions();
  }
  renderActions() {
    const v = this.v; const st = $('#status');
    const myTurn = this.pending && this.pending.p.type === 'turn' && !this.pending.p.forced;
    $('#actInq').disabled = !myTurn || !this.pending.p.inq.length;
    $('#actDance').disabled = !myTurn || !this.pending.p.dance.length;
    $('#actAcc').disabled = !myTurn;
    if (myTurn) { st.classList.add('hide'); return; }
    st.classList.remove('hide');
    if (!v) { st.innerHTML = ''; return; }
    let h;
    if (v.winner) h = '<b>게임이 끝났습니다</b>';
    else if (v.turn === v.me) h = '<b>내 차례</b> — 진행 중…';
    else h = `<b>${esc(v.players[v.turn].name)}</b>의 차례입니다<br><small>카드를 눌러 능력을 확인할 수 있어요</small>`;
    st.innerHTML = `<div>${h}</div>`;
  }

  // ───────── 말풍선
  bubble(i, text, cls = '', ms = 2200) {
    const el = this.seatEl(i); if (!el) return;
    const r = el.getBoundingClientRect(), R = $('#game').getBoundingClientRect();
    const b = document.createElement('div'); b.className = 'bub ' + cls; b.textContent = text;
    b.style.left = (r.left + r.width / 2 - R.left) + 'px'; b.style.top = (r.top - R.top - 4) + 'px';
    if (i === this.v.me) { b.style.top = (r.top - R.top - 4) + 'px'; }
    $('#bubbles').appendChild(b);
    // 화면 밖으로 나가지 않게
    setTimeout(() => { const br = b.getBoundingClientRect(); if (br.left < 4) b.style.left = (parseFloat(b.style.left) + (4 - br.left)) + 'px'; if (br.right > R.width - 4) b.style.left = (parseFloat(b.style.left) - (br.right - R.width + 4)) + 'px'; if (br.top < R.top + 4) b.style.top = (r.bottom - R.top + br.height + 6) + 'px'; }, 280);
    setTimeout(() => b.remove(), ms);
  }

  // ───────── 카드 날리기
  rectOf(el) { const R = $('#game').getBoundingClientRect(); const r = el.getBoundingClientRect(); return { x: r.left - R.left, y: r.top - R.top, w: r.width, h: r.height }; }
  centerRect() { const R = $('#game').getBoundingClientRect(); return { x: R.width / 2 - 25, y: R.height * 0.42, w: 50, h: 83 }; }
  async fly(from, to, { front = null, back = img.back, flip = false, w = 0, dur = 520, ratio = 997 / 602, keep = 0, sound = 'deal', land = 'place', arc = 40 } = {}) {
    const a = from.nodeType ? this.rectOf(from) : from, b = to.nodeType ? this.rectOf(to) : to;
    const W = w || b.w || 50, H = W * ratio;
    const el = document.createElement('div'); el.className = 'fly';
    el.style.width = W + 'px'; el.style.height = H + 'px';
    el.innerHTML = `<div class="c3${front ? '' : ' down'}" style="width:100%;height:100%;aspect-ratio:auto"><div class="f" style="background-image:url(${front || back})"></div><div class="b" style="background-image:url(${back})"></div></div>`;
    $('#fly').appendChild(el);
    const sx = a.x + a.w / 2 - W / 2, sy = a.y + a.h / 2 - H / 2, ex = b.x + b.w / 2 - W / 2, ey = b.y + b.h / 2 - H / 2;
    const s0 = (a.w || W) / W, rot = (Math.random() * 2 - 1) * 14;
    if (sound) sfx(sound, { vol: .7 });
    const an = el.animate([
      { transform: `translate(${sx}px,${sy}px) scale(${s0}) rotate(0deg)` },
      { transform: `translate(${(sx + ex) / 2}px,${(sy + ey) / 2 - arc}px) scale(1.12) rotate(${rot}deg)`, offset: .5 },
      { transform: `translate(${ex}px,${ey}px) scale(1) rotate(${rot / 4}deg)` },
    ], { duration: dur, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' });
    await an.finished.catch(() => {});
    if (land) sfx(land, { vol: .55 });
    if (flip) { const c = el.firstChild; flipC(c, !c.classList.contains('down')); sfx('flip', { vol: .7 }); await sleep(560); }
    if (keep) await sleep(keep);
    if (keep >= 0) el.remove();
    return el;
  }

  // ───────── 연출
  async fx(f, fast) {
    const v = this.v; const me = v ? v.me : -1; const nm = i => (i === me ? '나' : esc(v.players[i].name));
    const S = ms => sleep(fast ? ms * 0.35 : ms);
    switch (f.type) {
      case 'deal': {
        playBgm('night'); nextNight();
        sfx('shuffle', { vol: .9 }); await S(700);
        const c = this.centerRect();
        const order = []; for (let k = 1; k <= v.n; k++) order.push((v.me + k) % v.n);
        for (const i of order) { const el = this.seatEl(i); if (el) { this.fly(c, el, { dur: 420 }); await S(240); } }
        const ms = document.querySelectorAll('.mslot .card');
        for (const el of ms) { this.fly(c, el, { dur: 420 }); await S(240); }
        await S(500);
        break;
      }
      case 'own': {
        const ov = $('#ov'); ov.className = 'ov on dim';
        ov.innerHTML = `<div class="ttl">나의 손님 카드</div><div class="c3 down bigcard" id="ownc" style="width:min(56vw,240px)"><div class="f" style="background-image:url(${img.guest(f.guest)})"></div><div class="b"></div></div><div class="sub" style="margin-top:10px">다른 사람에게 들키지 마세요!<br><b style="color:var(--gold2)">${gname(f.guest)}</b> — ${esc(GUESTS[f.guest].short)}</div>`;
        await S(500); flipC($('#ownc'), false); sfx('flip'); sfx('magic', { vol: .4, delay: 200 });
        await S(2600); ov.className = 'ov'; ov.innerHTML = '';
        break;
      }
      case 'turn': {
        if (this.lastTurn !== f.p) { this.lastTurn = f.p; }
        if (f.p === me) { sfx('bell', { vol: .7 }); toast('🕯 내 차례입니다!'); if (navigator.vibrate) try { navigator.vibrate(60); } catch (e) {} }
        else sfx('turn', { vol: .35 });
        break;
      }
      case 'ask': {
        sfx('pluck', { vol: .6 });
        this.bubble(f.from, `${f.to === me ? '나' : v.players[f.to].name}님, 혹시 「${gname(f.guest)}」?`, '', 2600);
        await S(1100);
        break;
      }
      case 'whisper': {
        const from = this.seatEl(f.from), to = this.seatEl(f.to);
        if (!from || !to) break;
        if (f.from === me) {
          const wc = document.querySelectorAll('#myWhispers .wcard')[f.mine ? 0 : 1];
          if (wc) wc.style.transform = 'translateY(-30px) rotate(0deg)';
          this.bubble(me, f.forced ? `(능력) 무조건 「${f.mine ? '네' : '아니요'}」` : `「${f.mine ? '네' : '아니요'}」를 몰래 건넴`, f.mine ? 'ok' : 'no', 1800);
          await S(300); if (wc) wc.style.transform = '';
          await this.fly(wc || from, to, { back: img.back, ratio: 578 / 420, w: 40, sound: 'slide', land: 'place', arc: 20 });
        } else if (f.to === me) {
          await this.fly(from, $('#myWhispers'), { back: img.back, ratio: 578 / 420, w: 40, sound: 'slide', land: null, arc: 20 });
          const ov = $('#ov'); ov.className = 'ov on dim';
          ov.innerHTML = `<div class="sub">${nm(f.from)}의 속삭임…</div><div class="c3 w down bigcard" id="wc" style="width:min(48vw,200px)"><div class="f" style="background-image:url(${f.ans ? img.yes : img.no})"></div><div class="b"></div></div>`;
          await S(350); flipC($('#wc'), false); sfx('flip'); sfx(f.ans ? 'shine' : 'thud', { vol: .8, delay: 250 });
          await S(1500); ov.className = 'ov'; ov.innerHTML = '';
        } else {
          await this.fly(from, to, { back: img.back, ratio: 578 / 420, w: 30, sound: 'slide', land: 'place', arc: 20 });
        }
        break;
      }
      case 'danceReq': sfx('select', { vol: .6 }); this.bubble(f.from, `${f.to === me ? '나' : v.players[f.to].name}님, 저와 춤추실래요?`, '', 2000); await S(700); break;
      case 'danceResp': sfx(f.accept ? 'confirm' : 'invalid', { vol: .6 }); this.bubble(f.to, f.accept ? '기꺼이요! 💃' : '사양할게요.', f.accept ? 'ok' : 'no', 1800); await S(600); break;
      case 'danceStart': {
        const ov = $('#ov');
        this.dancers = f.dancers.slice();
        if (f.inDance) {
          ov.className = 'ov on dark';
          ov.innerHTML = `<div class="ttl">💃 춤을 춥니다</div><div class="sub">서로에게만 카드를 보여 줍니다</div><div class="dance-floor" id="df">${f.dancers.map(i => this.dancerHtml(i)).join('')}</div><div class="sub" id="dmsg"></div>`;
          sfx('chips', { vol: .5 });
        } else {
          ov.className = 'ov on dark';
          ov.className = 'ov on blind';
          ov.innerHTML = `<div class="cur l"></div><div class="cur r"></div><div class="blindbox"><div class="eyes"></div><div class="ttl">🔒 블라인드</div><div class="sub"><b style="color:var(--gold2)">${f.dancers.map(nm).join(' & ')}</b>가 비공개로 춤추는 중입니다.<br>춤추는 사람끼리만 카드를 볼 수 있어요.</div><div class="drum"><i></i><i></i><i></i></div><div class="sub" id="blindT" style="margin-top:8px;font-size:12px">잠시만 기다려 주세요…</div></div>`;
          sfx('slide', { vol: .6, rate: .7 });
          let sec = 0; this.drumT = setInterval(() => { sec++; const t = document.getElementById('blindT'); if (t) t.textContent = `비공개 춤 진행 중 · ${sec}초`; }, 1000);
        }
        await S(500);
        break;
      }
      case 'gargJoin': {
        if (!$('#df') && f.who === me) {
          clearInterval(this.drumT);
          const ov = $('#ov'); ov.className = 'ov on dark';
          ov.innerHTML = `<div class="ttl">🦇 춤에 끼어들었습니다</div><div class="sub">춤추는 사람끼리만 카드를 봅니다</div><div class="dance-floor" id="df">${(this.dancers || []).map(i => this.dancerHtml(i)).join('')}</div><div class="sub" id="dmsg"></div>`;
        }
        const df = $('#df'); if (df && !df.querySelector(`[data-d="${f.who}"]`)) { df.insertAdjacentHTML('beforeend', this.dancerHtml(f.who, 'garg')); }
        sfx('magic', { vol: .7 }); toast(f.who === me ? '가고일로 춤에 끼어들었습니다!' : `🦇 ${nm(f.who)}가 가고일로 끼어들었습니다!`);
        await S(800);
        break;
      }
      case 'danceShow': {
        const df = $('#df'); if (!df) break;
        if (f.mirror) toast('🪞 마법 거울! 모두 얼굴을 보여야 합니다');
        let k = 0;
        for (const d of f.dancers) {
          const box = df.querySelector(`[data-d="${d}"]`); if (!box) continue;
          const sh = f.shown[d];
          const c3 = box.querySelector('.c3');
          if (sh !== 'back') { box.querySelector('.f').style.backgroundImage = `url(${img.guest(sh)})`; await S(200); flipC(c3, false); sfx('flip', { delay: k * 60 }); }
          else { box.querySelector('.hidetag').innerHTML = `<img src="assets/art/hide.webp" alt="">얼굴을 가림`; sfx('pluck', { vol: .4 }); }
          k++;
        }
        const others = f.dancers.filter(d => d !== me);
        $('#dmsg').innerHTML = others.map(d => f.shown[d] === 'back' ? `${nm(d)}: 얼굴을 가렸어요 (뒷면)` : `${nm(d)}의 정체는 <b style="color:var(--gold2)">${gname(f.shown[d])}</b>!`).join('<br>');
        await S(1200);
        break;
      }
      case 'peek': { this.peeked[f.slot] = f.guest; const d = $('#dmsg'); if (d) d.innerHTML += `<br>🔍 수수께끼 ${f.slot + 1}번 = <b style="color:var(--gold2)">${gname(f.guest)}</b>`; sfx('reveal'); toast(`🔍 수수께끼 ${f.slot + 1}번: ${gname(f.guest)}`, 2200); await S(1000); break; }
      case 'dorianSwap': {
        const box = document.querySelector(`#df [data-d="${f.who}"]`);
        if (box) { box.querySelector('.f').style.backgroundImage = `url(${img.guest('dorian')})`; flipC(box.querySelector('.c3'), false); sfx('flip'); await S(900); flipC(box.querySelector('.c3'), true); }
        sfx('magic'); const d = $('#dmsg'); if (d) d.innerHTML += `<br>🖼 ${nm(f.who)}는 <b>도리언 그레이</b>였고, 수수께끼 ${f.slot + 1}번과 카드를 바꿨다!`;
        await S(1000); break;
      }
      case 'newGuest': {
        sfx('magic');
        const box = document.querySelector(`#df [data-d="${me}"]`);
        if (box) { const c3 = box.querySelector('.c3'); flipC(c3, true); await S(500); box.querySelector('.f').style.backgroundImage = `url(${img.guest(f.guest)})`; flipC(c3, false); sfx('flip'); }
        toast(`🖼 이제 나는 「${gname(f.guest)}」입니다!`, 2600);
        await S(1200); break;
      }
      case 'danceEnd': {
        clearInterval(this.drumT);
        const ov = $('#ov');
        if (ov.classList.contains('blind')) { ov.classList.add('opening'); sfx('slide', { vol: .5, rate: .8 }); await S(650); }
        ov.className = 'ov'; ov.innerHTML = '';
        sfx('hover', { vol: .5 }); break;
      }
      case 'mysReveal': {
        const el = document.querySelector(`.mslot[data-s="${f.slot}"] .card`);
        const ov = $('#ov'); ov.className = 'ov on dim';
        ov.innerHTML = `<div class="ttl">수수께끼 손님 공개!</div><div class="c3 down bigcard" id="mr"><div class="f" style="background-image:url(${img.guest(f.guest)})"></div><div class="b"></div></div>`;
        await S(400); flipC($('#mr'), false); sfx('reveal'); sfx('flip');
        await S(1600); ov.className = 'ov'; ov.innerHTML = '';
        if (el) { el.classList.remove('back'); el.style.backgroundImage = `url(${img.guest(f.guest)})`; }
        break;
      }
      case 'reveal': {
        const ov = $('#ov'); ov.className = 'ov on dim';
        ov.innerHTML = `<div class="ttl">${nm(f.who)}의 정체 공개!</div><div class="c3 down bigcard" id="rv"><div class="f" style="background-image:url(${img.guest(f.guest)})"></div><div class="b"></div></div><div class="sub" style="margin-top:8px">${gname(f.guest)}</div>`;
        await S(400); flipC($('#rv'), false); sfx('reveal'); sfx('flip');
        await S(1500); ov.className = 'ov'; ov.innerHTML = '';
        const el = this.seatEl(f.who); if (el && f.who !== me) { el.classList.remove('back'); el.style.backgroundImage = `url(${img.guest(f.guest)})`; }
        break;
      }
      case 'accuse': {
        playBgm('night');
        const ts = Object.keys(f.assign).map(Number);
        const ov = $('#ov'); ov.className = 'ov on dim';
        const label = { cat: '고양이 도둑의 고발!', phantom: '유령의 고발!', arch: '고고학자의 미라 찾기!' }[f.why] || '고발!';
        ov.innerHTML = `<div class="accv"><div class="ttl">⚖ ${nm(f.who)}의 ${label}</div><div class="sub">고발 카드를 각 손님 앞에 놓습니다</div><div class="rowa">${ts.map(t => `<div class="ac"><div class="card" style="background-image:url(${img.acc(f.assign[t])})"></div>${nm(t)}</div>`).join('')}</div></div>`;
        sfx('square', { vol: .6 });
        await S(900);
        ov.className = 'ov'; ov.innerHTML = '';
        const c = this.centerRect();
        for (const t of ts) { this.accTags[t] = f.assign[t]; const el = this.seatEl(t); if (el) { this.fly(c, el, { front: img.acc(f.assign[t]), w: 34, dur: 450 }); await S(320); } }
        await S(400);
        this.render();
        if (ts.includes(me)) toast(`내 앞에 「${gname(f.assign[me])}」 고발 카드가 놓였습니다`);
        break;
      }
      case 'accResult': {
        // 대상들이 속삭임 카드를 가운데로
        const ts = Object.keys(this.accTags).map(Number);
        const c = this.centerRect();
        for (const t of ts) { const el = this.seatEl(t); if (el) { this.fly(el, c, { back: img.back, ratio: 578 / 420, w: 30, sound: 'slide', land: null }); await S(160); } }
        await S(600); sfx('shuffle');
        const ov = $('#ov'); ov.className = 'ov on dim';
        ov.innerHTML = `<div class="ttl">속삭임 카드를 섞어서 공개!</div><div class="results">${f.cards.map((y, j) => `<div class="c3 w down" data-j="${j}"><div class="f" style="background-image:url(${y ? img.yes : img.no})"></div><div class="b"></div></div>`).join('')}</div><div class="sub" id="rmsg"></div>`;
        await S(500);
        const els = ov.querySelectorAll('.results .c3');
        let y = 0, n = 0;
        for (let j = 0; j < els.length; j++) { flipC(els[j], false); sfx('flip'); if (f.cards[j]) { y++; sfx('shine', { vol: .5, delay: 120 }); } else { n++; sfx('thud', { vol: .8, delay: 120 }); } $('#rmsg').innerHTML = `네 ${y} · 아니요 ${n}`; await S(600); }
        if (n === 0) sfx('result');
        $('#rmsg').innerHTML = n === 0 ? '<b style="color:#7dffb0;font-size:18px">전부 「네」!!</b>' : `<b style="color:#ff8f8f;font-size:18px">「아니요」가 ${n}장… 실패!</b>`;
        if (n) sfx('error', { vol: .5 });
        await S(1300);
        ov.className = 'ov'; ov.innerHTML = '';
        break;
      }
      case 'reshuffle': this.accTags = {}; sfx('shuffle', { vol: .5 }); this.render(); break;
      case 'win': {
        this.accTags = {};
        const iw = f.p === me;
        if (iw) sfx('result'); else sfx('lose2');
        playBgm('lobby');
        const why = { accuse: '모든 손님의 정체를 맞혔습니다!', cat: '고양이 도둑의 고발 적중!', phantom: '박물관의 유령의 고발 적중!', arch: '고고학자가 미라를 찾아냈습니다!' }[f.why];
        const ov = $('#ov'); ov.className = 'ov on dark';
        ov.innerHTML = `<div class="confetti" id="conf"></div><div class="ttl" style="font-size:34px">${iw ? '🏆 승리!' : '🏆 ' + nm(f.p) + ' 승리'}</div><div class="sub">${why}</div>
          <div class="win-list">${f.all.map((g, i) => `<div class="wl${i === f.p ? ' w' : ''}"><div class="card" style="background-image:url(${img.guest(g)})"></div>${nm(i)}</div>`).join('')}${f.mys.map((g, s) => `<div class="wl"><div class="card" style="background-image:url(${img.guest(g)});filter:brightness(.8)"></div>수수께끼${s + 1}</div>`).join('')}</div>
          <div class="row2" style="width:min(90vw,340px)" id="winBtns"></div>`;
        if (iw) this.confetti();
        if (this.onWin) this.onWin(f);
        break;
      }
    }
  }
  dancerHtml(i, forceGuest) {
    const v = this.v; const me = v.me;
    const front = forceGuest ? img.guest(forceGuest) : (i === me && v.myGuest ? img.guest(v.myGuest) : img.back);
    return `<div class="dc" data-d="${i}"><div class="c3${forceGuest ? '' : ' down'}"><div class="f" style="background-image:url(${front})"></div><div class="b"></div></div><span>${i === me ? '나' : esc(v.players[i].name)}</span><div class="hidetag"></div></div>`;
  }
  confetti() { const c = $('#conf'); if (!c) return; const cols = ['#e8bf5a', '#ffdf8a', '#c23b5b', '#7fe0ff', '#fff']; for (let k = 0; k < 70; k++) { const i = document.createElement('i'); i.style.left = Math.random() * 100 + '%'; i.style.background = cols[k % 5]; i.style.animationDuration = (2 + Math.random() * 2.5) + 's'; i.style.animationDelay = Math.random() * 1.2 + 's'; c.appendChild(i); } }

  // ───────── 선택창(프롬프트)
  answer(a) {
    if (!this.pending) return;
    const id = this.pending.id; this.pending = null;
    clearTimeout(this.ptimer);
    this.cancelPick(true); this.closeSheet(); this.renderActions();
    sfx('confirm', { vol: .5 });
    this.send(id, a);
  }
  timerBar(ms) { return ms > 0 ? `<div class="timer"><i style="animation-duration:${ms}ms"></i></div>` : ''; }
  openSheet(html) { $('#sheetIn').innerHTML = html; $('#sheet').classList.add('open'); }
  closeSheet() { $('#sheet').classList.remove('open'); }
  prompt(id, p, ms) {
    this.pending = { id, p };
    clearTimeout(this.ptimer);
    if (ms > 0) this.ptimer = setTimeout(() => { if (this.pending && this.pending.id === id) { this.pending = null; this.closeSheet(); this.cancelPick(true); this.renderActions(); toast('시간 초과 — 자동으로 진행합니다'); } }, ms + 300);
    const v = this.v; const nm = i => (i === v.me ? '나' : esc(v.players[i].name));
    const T = this.timerBar(ms);
    switch (p.type) {
      case 'turn':
        if (p.forced === 'accuse') { this.openAccuse(true); return; }
        this.renderActions();
        break;
      case 'inqAfter':
        toast('춤을 거절당했습니다. 다른 사람에게 질문하세요');
        this.startInq(p.inq, true);
        break;
      case 'danceResp':
        sfx('select');
        this.openSheet(`<h3>💃 ${nm(p.from)}의 춤 신청</h3>${T}<p>수락하면 둘만 서로의 카드를 봅니다.${p.forced ? '<br><b style="color:var(--gold2)">내 손님은 춤 신청을 거절할 수 없습니다.</b>' : ''}${GUESTS[v.myGuest] && GUESTS[v.myGuest].hide !== 'never' ? '<br>(내 손님은 춤출 때 얼굴을 가릴 수 있어요)' : ''}</p>
          <div class="btns"><button class="btn gold" id="pA">수락</button>${p.forced ? '' : '<button class="btn" id="pR">거절</button>'}</div>`);
        $('#pA').onclick = () => this.answer({ accept: true });
        if (!p.forced) $('#pR').onclick = () => this.answer({ accept: false });
        break;
      case 'garg':
        this.openSheet(`<h3>🦇 가고일의 기회</h3>${T}<p>${p.dancers.map(nm).join(' & ')}가 춤을 춥니다. 정체를 보여 주고 끼어들면 그들의 카드를 볼 수 있습니다.</p>
          <div class="btns"><button class="btn gold" id="pA">끼어들기</button><button class="btn" id="pR">그냥 두기</button></div>`);
        $('#pA').onclick = () => this.answer({ join: true }); $('#pR').onclick = () => this.answer({ join: false });
        break;
      case 'sasq': case 'dorian': case 'anubisMys': {
        const t = { sasq: ['🔍 사스콰치의 눈', '얼굴을 보여 준 춤입니다! 수수께끼 손님 1장을 몰래 볼 수 있습니다.', '보기'], dorian: ['🖼 도리언 그레이의 초상', '얼굴을 보여 주고 수수께끼 손님 카드와 바꿀 수 있습니다. (상대에게 도리언임이 드러납니다)', '바꾸기'], anubisMys: ['🐺 아누비스의 저주', '춤 신청을 거절당했습니다! 공개할 수수께끼 손님을 고르세요. 그다음 반드시 고발해야 합니다.', '공개'] }[p.type];
        let sel = p.slots[0];
        this.openSheet(`<h3>${t[0]}</h3>${T}<p>${t[1]}</p><div class="mpick">${p.slots.map(s => `<div class="card back${s === sel ? ' sel' : ''}" data-s="${s}"></div>`).join('')}</div>
          <div class="btns"><button class="btn gold" id="pA">${t[2]}</button>${p.type !== 'anubisMys' ? '<button class="btn" id="pR">안 함</button>' : ''}</div>`);
        $('#sheetIn').querySelectorAll('.mpick .card').forEach(el => el.onclick = () => { sel = +el.dataset.s; sfx('click', { vol: .5 }); $('#sheetIn').querySelectorAll('.mpick .card').forEach(e => e.classList.toggle('sel', +e.dataset.s === sel)); });
        $('#pA').onclick = () => this.answer({ slot: sel });
        if ($('#pR')) $('#pR').onclick = () => this.answer({ slot: null });
        break;
      }
      case 'cat': {
        let tgt = p.targets[0], g = null;
        const draw = () => {
          this.openSheet(`<h3>🐈‍⬛ 고양이 도둑의 한 방</h3>${T}<p>얼굴을 가린 상대와 춤을 췄습니다. 정체를 밝히고 ${p.targets.length > 1 ? '그중 한 명' : nm(tgt)}을(를) 고발할까요? 맞히면 바로 승리!</p>
            ${p.targets.length > 1 ? `<div class="seg" id="ct">${p.targets.map(t => `<button data-t="${t}" class="${t === tgt ? 'on' : ''}">${nm(t)}</button>`).join('')}</div><br>` : ''}
            ${this.gpickHtml(p.acc, g)}
            <div class="btns"><button class="btn gold" id="pA" ${g ? '' : 'disabled'}>고발!</button><button class="btn" id="pR">안 함</button></div>`);
          this.bindGpick(k => { g = k; draw(); });
          if ($('#ct')) $('#ct').querySelectorAll('button').forEach(b => b.onclick = () => { tgt = +b.dataset.t; draw(); });
          $('#pA').onclick = () => this.answer({ target: tgt, guest: g });
          $('#pR').onclick = () => this.answer({ target: null });
        };
        draw(); break;
      }
      case 'phantom': {
        let g = null;
        const draw = () => {
          this.openSheet(`<h3>👻 유령의 역습</h3>${T}<p>${nm(p.target)}에게 "아니요"라고 속삭였습니다. 정체를 밝히고 ${nm(p.target)}만 고발할까요? 맞히면 바로 승리!</p>
            ${this.gpickHtml(p.acc, g)}<div class="btns"><button class="btn gold" id="pA" ${g ? '' : 'disabled'}>고발!</button><button class="btn" id="pR">안 함</button></div>`);
          this.bindGpick(k => { g = k; draw(); });
          $('#pA').onclick = () => this.answer({ yes: true, guest: g });
          $('#pR').onclick = () => this.answer({ yes: false });
        };
        draw(); break;
      }
    }
  }
  gpickHtml(list, sel, dis = []) {
    return `<div class="gpick">${list.map(k => `<div class="gp${k === sel ? ' sel' : ''}${dis.includes(k) ? ' dis' : ''}" data-k="${k}"><div class="card" style="background-image:url(${img.acc(k)})"></div><span>${gname(k)}</span></div>`).join('')}</div>`;
  }
  bindGpick(fn) { $('#sheetIn').querySelectorAll('.gp').forEach(el => { el.onclick = () => { sfx('click', { vol: .5 }); fn(el.dataset.k); }; let t; el.oncontextmenu = e => { e.preventDefault(); zoomCard(el.dataset.k); }; el.ontouchstart = () => { t = setTimeout(() => zoomCard(el.dataset.k), 550); }; el.ontouchend = el.ontouchmove = () => clearTimeout(t); }); }

  // 좌석 고르기
  pickSeats(list, msg, cb, cancelable = true) {
    this.mode = { list, cb };
    $('#pickMsg').textContent = msg; $('#pickbar').classList.remove('hidden');
    $('#pickCancel').style.display = cancelable ? '' : 'none';
    document.querySelectorAll('.seat').forEach(el => { const i = +el.dataset.i; el.classList.toggle('pickable', list.includes(i)); el.classList.toggle('dim', !list.includes(i)); });
    $('#status').classList.remove('hide'); $('#status').innerHTML = `<div>${esc(msg)}</div>`;
  }
  cancelPick(silent) {
    this.mode = null; $('#pickbar').classList.add('hidden');
    document.querySelectorAll('.seat').forEach(el => el.classList.remove('pickable', 'dim'));
    if (!silent) { this.closeSheet(); this.renderActions(); }
  }
  seatClick(i) {
    if (this.mode && this.mode.list.includes(i)) { sfx('click'); const cb = this.mode.cb; this.cancelPick(true); cb(i); return; }
    const p = this.v.players[i];
    if (p.revealed) zoomCard(p.guest);
  }
  startInq(list, forced) {
    if (!list || !list.length) return;
    this.pickSeats(list, '누구에게 질문할까요?', t => {
      let g = null;
      const draw = () => {
        this.openSheet(`<h3>🗣 ${esc(this.v.players[t].name)}에게 질문</h3><p>"혹시 ○○인가요?" — 물어볼 손님을 고르세요. 상대는 「네/아니요」 카드로 나에게만 몰래 답합니다. <small>(카드를 길게 누르면 능력 보기)</small></p>
          ${this.gpickHtml(this.v.guests, g)}<div class="btns"><button class="btn gold" id="pA" ${g ? '' : 'disabled'}>질문하기</button><button class="btn" id="pR">${forced ? '다른 사람' : '취소'}</button></div>`);
        this.bindGpick(k => { g = k; draw(); });
        $('#pA').onclick = () => this.answer(forced ? { target: t, guest: g } : { act: 'inq', target: t, guest: g });
        $('#pR').onclick = () => { this.closeSheet(); if (forced) this.startInq(list, true); else this.renderActions(); };
      };
      draw();
    }, !forced);
  }
  startDance() {
    const p = this.pending && this.pending.p; if (!p) return;
    this.pickSeats(p.dance, '누구에게 춤을 신청할까요?', t => this.answer({ act: 'dance', target: t }));
  }
  openAccuse(forced) {
    const p = this.pending && this.pending.p; if (!p) return;
    const v = this.v; const nm = i => esc(v.players[i].name);
    if (p.arch) {
      this.pickSeats(p.accTargets, '고고학자의 첫 고발: 누가 미라일까요?', t => {
        this.openSheet(`<h3>🔎 고고학자의 첫 고발</h3><p>정체를 밝히고 <b>${nm(t)}</b> 앞에 「미라」 고발 카드를 놓습니다. 맞으면 바로 승리!</p><div class="mpick"><div class="card" style="background-image:url(${img.acc('mummy')})"></div></div>
          <div class="btns"><button class="btn gold" id="pA">고발!</button><button class="btn" id="pR">취소</button></div>`);
        $('#pA').onclick = () => this.answer({ act: 'accuse', target: t });
        $('#pR').onclick = () => { this.closeSheet(); this.renderActions(); };
      });
      return;
    }
    const ts = p.accTargets; const as = {}; let cur = ts[0];
    const draw = () => {
      const used = Object.values(as);
      const all = ts.every(t => as[t]);
      this.openSheet(`<h3>⚖ 고발하기${forced ? ' (필수)' : ''}</h3><p>내 정체를 공개하고, 아직 정체가 숨겨진 모든 손님에게 고발 카드를 놓습니다. <b>전부 맞혀야</b> 승리합니다. 남는 카드는 수수께끼 손님이라고 보는 것입니다.</p>
        <div class="acclist">${ts.map(t => `<div class="accrow${t === cur ? ' cur' : ''}" data-t="${t}"><div class="who">${nm(t)}</div><div class="gn">${as[t] ? gname(as[t]) : '선택…'}</div><div class="slot" style="${as[t] ? `background-image:url(${img.acc(as[t])});border-style:solid` : ''}"></div></div>`).join('')}</div>
        <p style="margin-top:10px">${cur != null ? `<b style="color:var(--gold2)">${nm(cur)}</b>의 정체는?` : ''}</p>
        ${this.gpickHtml(p.acc, as[cur], used.filter(k => k !== as[cur]))}
        <div class="btns"><button class="btn gold" id="pA" ${all ? '' : 'disabled'}>고발하기!</button>${forced ? '' : '<button class="btn" id="pR">취소</button>'}</div>`);
      $('#sheetIn').querySelectorAll('.accrow').forEach(el => el.onclick = () => { cur = +el.dataset.t; sfx('click', { vol: .4 }); draw(); });
      this.bindGpick(k => { as[cur] = k; const nx = ts.find(t => !as[t]); cur = nx != null ? nx : cur; draw(); });
      $('#pA').onclick = () => this.answer({ act: 'accuse', assign: { ...as } });
      if ($('#pR')) $('#pR').onclick = () => { this.closeSheet(); this.renderActions(); };
    };
    if (!ts.length) { this.openSheet(`<h3>⚖ 고발하기</h3><p>정체를 숨긴 손님이 없습니다. 고발하면 승리합니다!</p><div class="btns"><button class="btn gold" id="pA">고발하기!</button></div>`); $('#pA').onclick = () => this.answer({ act: 'accuse', assign: {} }); return; }
    draw();
  }

  // ───────── 추리 노트
  openNotes() {
    const v = this.v; if (!v) return;
    const rows = v.players.map((p, i) => ({ id: 'p' + i, name: i === v.me ? '나' : p.name, fixed: i === v.me ? v.myGuest : (p.revealed ? p.guest : null) }))
      .concat(v.mys.map((m, s) => ({ id: 'm' + s, name: '수수께끼' + (s + 1), fixed: m.revealed ? m.guest : (this.peeked[s] || null) })));
    const sym = { x: '✕', o: '○', q: '?' };
    const html = `<h2>추리 노트</h2><p style="font-size:12px;color:#b9a98a">칸을 누를 때마다 ✕(아님) → ○(맞음) → ?(의심) 순서로 바뀝니다. 금색 칸은 확실한 정보입니다.</p>
      <table class="notes"><tr><th></th>${v.guests.map(k => `<th class="g">${gname(k)}</th>`).join('')}</tr>
      ${rows.map(r => `<tr><td class="pn">${esc(r.name)}</td>${v.guests.map(k => { if (r.fixed) return `<td class="${r.fixed === k ? 'fixed' : 'x'}">${r.fixed === k ? '★' : '·'}</td>`; const s = this.notes[r.id + k] || ''; return `<td class="${s}" data-c="${r.id + k}">${sym[s] || ''}</td>`; }).join('')}</tr>`).join('')}</table>
      <h4>내가 알아낸 것</h4>${v.log.filter(l => l.c.includes('pv')).slice(-14).reverse().map(l => `<div class="logl ${l.c}">${esc(l.t)}</div>`).join('') || '<p>아직 없음</p>'}`;
    modal(html);
    document.querySelectorAll('.notes td[data-c]').forEach(td => td.onclick = () => { const c = td.dataset.c; const nx = { '': 'x', x: 'o', o: 'q', q: '' }[this.notes[c] || '']; this.notes[c] = nx; td.className = nx; td.textContent = sym[nx] || ''; sfx('click', { vol: .4 }); });
  }
  openLog() { const v = this.v; if (!v) return; modal(`<h2>게임 기록</h2>${v.log.slice().reverse().map(l => `<div class="logl ${l.c}">${esc(l.t)}</div>`).join('')}`); }
}
