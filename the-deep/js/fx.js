// 시각 효과: FLIP 카드 이동, 유령 카드, 팝업, 토스트, 심해 입자
import { settings } from './store.js';

const dur = (ms) => ms / (settings.animSpeed || 1);
export const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function snapshotRects(root) {
  const m = new Map();
  root.querySelectorAll('[data-uid]').forEach((el) => {
    if (!el.isConnected) return;
    const r = el.getBoundingClientRect();
    if (r.width) m.set(el.dataset.uid, { r, el });
  });
  return m;
}

// before: snapshotRects 결과, origins: uid → 출발 요소(새로 나타난 카드)
export function flip(root, before, { origins = {}, flipIn = new Set() } = {}) {
  if (reduceMotion()) return;
  root.querySelectorAll('[data-uid]').forEach((el) => {
    const uid = el.dataset.uid;
    const nr = el.getBoundingClientRect();
    if (!nr.width) return;
    let from = before.get(uid)?.r;
    let fade = false;
    if (!from && origins[uid]) { const o = origins[uid]; from = o.getBoundingClientRect ? o.getBoundingClientRect() : o; fade = true; }
    if (!from || !from.width) return;
    const dx = from.left + from.width / 2 - (nr.left + nr.width / 2);
    const dy = from.top + from.height / 2 - (nr.top + nr.height / 2);
    const s = from.width / nr.width;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(s - 1) < 0.02) return;
    const dist = Math.hypot(dx, dy);
    const kf = [
      { transform: `translate(${dx}px,${dy}px) scale(${s})${flipIn.has(uid) ? ' rotateY(180deg)' : ''}`, opacity: fade ? 0.2 : 1 },
      { transform: 'translate(0,0) scale(1) rotateY(0deg)', opacity: 1 },
    ];
    el.style.zIndex = 50;
    const a = el.animate(kf, { duration: dur(Math.min(720, 330 + dist * 0.45)), easing: 'cubic-bezier(.2,.75,.25,1)' });
    a.onfinish = a.oncancel = () => { el.style.zIndex = ''; };
  });
}

// 사라진 카드: 목표 지점으로 날아가며 흐려지거나, 제자리에서 사라짐
export function ghost(oldEl, rect, target, mode = 'fly') {
  if (reduceMotion() || !rect) return;
  const g = oldEl.cloneNode(true);
  g.removeAttribute('data-uid');
  g.classList.add('ghost');
  Object.assign(g.style, { position: 'fixed', left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px', margin: 0, zIndex: 80, pointerEvents: 'none' });
  document.body.appendChild(g);
  let kf;
  if (mode === 'dissolve') {
    kf = [{ opacity: 1, filter: 'brightness(1) blur(0)', transform: 'scale(1)' },
      { opacity: 0.8, filter: 'brightness(1.8) sepia(1) blur(0)', transform: 'scale(1.04)', offset: 0.35 },
      { opacity: 0, filter: 'brightness(0.4) blur(6px)', transform: 'scale(0.85) translateY(-14px)' }];
  } else {
    const t = target?.getBoundingClientRect ? target.getBoundingClientRect() : target;
    const dx = t ? t.left + t.width / 2 - (rect.left + rect.width / 2) : 0;
    const dy = t ? t.top + t.height / 2 - (rect.top + rect.height / 2) : 30;
    kf = [{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) scale(0.35)`, opacity: 0 }];
  }
  const a = g.animate(kf, { duration: dur(mode === 'dissolve' ? 900 : 620), easing: 'cubic-bezier(.4,.1,.3,1)' });
  a.onfinish = () => g.remove();
  setTimeout(() => g.remove(), 2500);
}

export function popText(anchor, text, cls = '') {
  if (!anchor) return;
  const r = anchor.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'pop ' + cls;
  el.textContent = text;
  Object.assign(el.style, { left: r.left + r.width / 2 + 'px', top: r.top + 'px' });
  document.body.appendChild(el);
  el.animate([{ transform: 'translate(-50%,0)', opacity: 0 }, { transform: 'translate(-50%,-14px)', opacity: 1, offset: 0.2 }, { transform: 'translate(-50%,-44px)', opacity: 0 }],
    { duration: dur(1300), easing: 'ease-out' }).onfinish = () => el.remove();
}

let toastTimer;
export function toast(msg, kind = '') {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.className = 'show ' + kind;
  el.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, 2600);
}

export function glowOnce(el, cls = 'glow-once', ms = 1600) {
  if (!el) return;
  el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), dur(ms));
}

// 배경: 떠오르는 입자(마린 스노우) — 캔버스 하나, 저부하
export function startParticles(canvas) {
  const c = canvas.getContext('2d');
  let w, h, dpr, parts = [];
  let lastKey = '';
  const resize = () => {
    const de = document.documentElement;
    if ((window.visualViewport?.scale || 1) > 1.01 || de.classList.contains('pinching')) return; // 핀치 확대 중 무시
    const cw = de.clientWidth, ch = de.clientHeight;
    if (cw + 'x' + ch === lastKey) return; lastKey = cw + 'x' + ch;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.width = cw * dpr; h = canvas.height = ch * dpr;
    const n = Math.round((cw * ch) / 9000);
    parts = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, r: (0.4 + Math.random() * 1.6) * dpr, v: (0.05 + Math.random() * 0.25) * dpr, a: 0.08 + Math.random() * 0.35, p: Math.random() * 6 }));
  };
  resize(); addEventListener('resize', resize);
  let last = 0;
  const tick = (t) => {
    if (document.hidden || reduceMotion() || document.documentElement.classList.contains('pinching')) { requestAnimationFrame(tick); return; }
    if (t - last > 33) {
      last = t;
      c.clearRect(0, 0, w, h);
      for (const p of parts) {
        p.y -= p.v; p.x += Math.sin(t / 3000 + p.p) * 0.15 * dpr;
        if (p.y < -5) { p.y = h + 5; p.x = Math.random() * w; }
        c.globalAlpha = p.a * (0.6 + 0.4 * Math.sin(t / 1400 + p.p));
        c.fillStyle = '#bfe6e0';
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.283); c.fill();
      }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
