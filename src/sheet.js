const desktopMQ = window.matchMedia('(min-width: 960px)');
const MINI_VISIBLE = 96;

export function createSheet(card, { dragZones, measureHalf, onChange }) {
  let state = 'hidden';
  let drag = null;
  let suppressClick = false;

  const isDesktop = () => desktopMQ.matches;

  function offsets() {
    const h = card.offsetHeight;
    const half = Math.min(window.innerHeight * 0.72, Math.max(320, measureHalf()));
    return {
      hidden: h + 24,
      mini: h - MINI_VISIBLE,
      half: Math.max(0, h - half),
      full: 0,
    };
  }

  function visibleFor(s) {
    if (isDesktop()) return s === 'hidden' ? 0 : card.offsetHeight;
    return card.offsetHeight - offsets()[s];
  }

  function apply() {
    card.dataset.state = state;
    if (isDesktop()) card.style.removeProperty('--sheet-y');
    else card.style.setProperty('--sheet-y', `${offsets()[state]}px`);
    onChange?.(state, visibleFor(state));
  }

  function set(next) {
    if (next === state) return;
    state = next;
    apply();
  }

  function onDown(e) {
    if (isDesktop() || state === 'hidden') return;
    drag = { startY: e.clientY, start: offsets()[state], moved: false, lastY: e.clientY, lastT: performance.now(), v: 0, id: e.pointerId, el: e.currentTarget };
  }

  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.abs(dy) < 6) return;
      drag.moved = true;
      card.classList.add('is-dragging');
      drag.el.setPointerCapture?.(e.pointerId);
    }
    const now = performance.now();
    drag.v = (e.clientY - drag.lastY) / Math.max(1, now - drag.lastT);
    drag.lastY = e.clientY;
    drag.lastT = now;
    const o = offsets();
    const y = Math.min(o.mini + 40, Math.max(-20, drag.start + dy));
    card.style.setProperty('--sheet-y', `${y}px`);
  }

  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const wasDrag = drag.moved;
    const current = drag.start + (e.clientY - drag.startY);
    const v = drag.v;
    drag = null;
    card.classList.remove('is-dragging');
    if (!wasDrag) return;
    suppressClick = true;
    setTimeout(() => (suppressClick = false), 50);
    const o = offsets();
    const order = ['full', 'half', 'mini'];
    let target;
    if (Math.abs(v) > 0.6) {
      const idx = order.indexOf(state);
      target = v > 0 ? order[Math.min(2, idx + 1)] : order[Math.max(0, idx - 1)];
    } else {
      target = order.reduce((best, s) => (Math.abs(o[s] - current) < Math.abs(o[best] - current) ? s : best), 'half');
    }
    state = target;
    apply();
  }

  dragZones.forEach((zone) => {
    zone.addEventListener('pointerdown', onDown);
    zone.addEventListener('pointermove', onMove);
    zone.addEventListener('pointerup', onUp);
    zone.addEventListener('pointercancel', onUp);
    zone.addEventListener('click', (e) => {
      if (!suppressClick) return;
      e.stopPropagation();
      e.preventDefault();
    }, true);
  });

  window.addEventListener('resize', apply);
  desktopMQ.addEventListener('change', apply);
  apply();

  return {
    get state() {
      return state;
    },
    set,
    reveal() {
      if (state === 'hidden' || state === 'mini') set('half');
    },
  };
}
