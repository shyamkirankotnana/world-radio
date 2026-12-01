import { animate } from 'animejs';

export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const CONFETTI_COLORS = ['#FF3D81', '#FF7A1A', '#FFC93C', '#00C9A7', '#3FA9F5', '#FFF3DC'];

export function confetti(x, y, count = 44) {
  if (reducedMotion) return;
  const layer = document.createElement('div');
  layer.className = 'confetti-layer';
  document.body.appendChild(layer);
  for (let i = 0; i < count; i++) {
    const bit = document.createElement('span');
    bit.className = 'confetti-bit';
    bit.style.left = `${x}px`;
    bit.style.top = `${y}px`;
    bit.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    if (i % 3 === 0) bit.style.borderRadius = '50%';
    layer.appendChild(bit);
    const angle = Math.random() * Math.PI * 2;
    const dist = 90 + Math.random() * 200;
    animate(bit, {
      translateX: Math.cos(angle) * dist,
      translateY: [0, Math.sin(angle) * dist - 60, Math.sin(angle) * dist + 220],
      rotate: Math.random() * 720 - 360,
      opacity: [1, 1, 0],
      duration: 1300 + Math.random() * 500,
      ease: 'outQuad',
    });
  }
  setTimeout(() => layer.remove(), 2000);
}

let toastTimer;
export function toast(message, tone = 'info') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.dataset.tone = tone;
  el.classList.add('is-visible');
  if (!reducedMotion) {
    animate(el, { translateY: [40, 0], rotate: [-6, -2], duration: 600, ease: 'outElastic(1, .6)' });
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 3200);
}

export function enableArcadeKeys(root = document) {
  if (reducedMotion) return;
  root.addEventListener('pointerdown', (e) => {
    const key = e.target.closest('.key, .chip');
    if (!key) return;
    animate(key, { scale: 0.94, duration: 90, ease: 'outQuad' });
    const release = () => {
      animate(key, { scale: 1, duration: 650, ease: 'outElastic(1, .45)' });
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
  });
}

export function tickNumber(el, to) {
  const from = Number(el.textContent) || 0;
  if (reducedMotion || from === to) {
    el.textContent = String(to);
    return;
  }
  const obj = { v: from };
  animate(obj, {
    v: to,
    duration: 900,
    ease: 'outExpo',
    onUpdate: () => {
      el.textContent = String(Math.round(obj.v));
    },
  });
  animate(el, { scale: [1.5, 1], rotate: [-8, 0], duration: 700, ease: 'outElastic(1, .5)' });
}

export function copyText(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  return new Promise((resolve, reject) => {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (ok) resolve();
    else reject(new Error('copy failed'));
  });
}
