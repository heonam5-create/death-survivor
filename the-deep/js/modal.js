// 간단한 모달/확인창
import { sfx } from './audio.js';

let stack = [];
export function openModal({ html, buttons = [{ label: '닫기', value: null }], cls = '', dismissable = true }) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap ' + cls;
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div class="m-body">${html}</div><div class="m-btns"></div></div>`;
    const btns = wrap.querySelector('.m-btns');
    const close = (v) => { wrap.classList.add('out'); setTimeout(() => wrap.remove(), 180); stack = stack.filter((x) => x !== close); resolve(v); };
    for (const b of buttons) {
      const el = document.createElement('button');
      el.className = 'btn ' + (b.cls || '');
      el.innerHTML = b.label;
      if (b.disabled) { el.disabled = true; if (b.title) el.title = b.title; }
      el.onclick = () => { sfx('click'); close(b.value); };
      btns.appendChild(el);
    }
    if (!buttons.length) btns.remove();
    if (dismissable) wrap.addEventListener('click', (e) => { if (e.target === wrap) close(null); });
    wrap.addEventListener('click', (e) => {
      const t = e.target.closest('[data-modal-value]');
      if (t) close(t.dataset.modalValue);
    });
    document.body.appendChild(wrap);
    stack.push(close);
    requestAnimationFrame(() => wrap.classList.add('in'));
    wrap._close = close;
  });
}
export const confirmBox = (html, ok = '확인', cancel = '취소') =>
  openModal({ html, buttons: [{ label: cancel, value: false }, { label: ok, value: true, cls: 'primary' }] });
export function closeAllModals() { [...stack].forEach((c) => c(null)); }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && stack.length) stack[stack.length - 1](null); });
