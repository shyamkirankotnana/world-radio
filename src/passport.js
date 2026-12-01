import { animate } from 'animejs';
import { confetti, reducedMotion, tickNumber } from '@/fx';
import { countryName } from '@/countries';

const PASSPORT_KEY = 'world-radio:passport';
const FAV_KEY = 'world-radio:favourites';
const STATS_KEY = 'world-radio:stats';
export const TOTAL_COUNTRIES = 195;
export const STAMP_SECONDS = 20;

const STAMP_COLORS = ['#FF3D81', '#FF7A1A', '#00C9A7', '#3FA9F5', '#5B2A86', '#2B0F4C'];
const STAMP_SHAPES = ['circle', 'rect', 'star'];

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const val = JSON.parse(raw);
    return val && typeof val === 'object' ? val : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or blocked: keep working in memory
  }
}

function hash(str) {
  let h = 0;
  for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

function stampMarkup(cc, entry) {
  const h = hash(cc);
  const color = STAMP_COLORS[h % STAMP_COLORS.length];
  const shape = STAMP_SHAPES[h % STAMP_SHAPES.length];
  const rot = (h % 17) - 8;
  const name = entry.name || countryName(cc) || cc;
  const date = new Date(entry.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' });
  return `<div class="stamp stamp--${shape}" style="--stamp:${color};--rot:${rot}deg" title="${escapeHtml(name)}">
    <span class="stamp__cc">${escapeHtml(cc)}</span>
    <span class="stamp__name">${escapeHtml(name)}</span>
    <span class="stamp__date">${escapeHtml(date)}</span>
  </div>`;
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function createPassport({ counterEls, grid, onStamp }) {
  const stamps = read(PASSPORT_KEY, {});
  const stats = read(STATS_KEY, { tuned: 0 });
  const listened = new Map();

  function render() {
    const entries = Object.entries(stamps).sort((a, b) => b[1].date - a[1].date);
    grid.innerHTML = entries.length
      ? entries.map(([cc, e]) => stampMarkup(cc, e)).join('')
      : `<p class="passport__empty">No stamps yet. Listen to any country for ${STAMP_SECONDS} seconds and we'll slam one in here.</p>`;
  }

  function updateCounters(animateIt) {
    const n = Object.keys(stamps).length;
    counterEls.forEach((el) => (animateIt ? tickNumber(el, n) : (el.textContent = String(n))));
  }

  function slam(cc) {
    const overlay = document.getElementById('stamp-slam');
    overlay.innerHTML = stampMarkup(cc, stamps[cc]) + `<p class="stamp-slam__label">New stamp!</p>`;
    overlay.classList.add('is-visible');
    const stamp = overlay.querySelector('.stamp');
    const rect = overlay.getBoundingClientRect();
    if (reducedMotion) {
      setTimeout(() => overlay.classList.remove('is-visible'), 1800);
      return;
    }
    animate(stamp, {
      scale: [3.2, 1],
      rotate: [-30, (hash(cc) % 17) - 8],
      opacity: [0, 1],
      duration: 420,
      ease: 'inQuad',
      onComplete: () => {
        confetti(rect.left + rect.width / 2, rect.top + rect.height / 2);
        animate(overlay, { translateX: [0, -8, 6, -4, 0], duration: 280, ease: 'linear' });
      },
    });
    setTimeout(() => {
      animate(overlay, {
        opacity: [1, 0],
        duration: 350,
        ease: 'outQuad',
        onComplete: () => {
          overlay.classList.remove('is-visible');
          overlay.style.opacity = '';
        },
      });
    }, 2200);
  }

  render();
  updateCounters(false);

  return {
    count: () => Object.keys(stamps).length,
    tuned: () => stats.tuned,
    noteTuned() {
      stats.tuned += 1;
      write(STATS_KEY, stats);
    },
    listen(station) {
      const cc = station.cc;
      if (!cc || stamps[cc]) return;
      const secs = (listened.get(cc) || 0) + 1;
      listened.set(cc, secs);
      if (secs < STAMP_SECONDS) return;
      stamps[cc] = { name: countryName(cc) || station.country || cc, date: Date.now() };
      write(PASSPORT_KEY, stamps);
      render();
      updateCounters(true);
      slam(cc);
      onStamp?.(cc, Object.keys(stamps).length);
    },
  };
}

export function createFavourites() {
  let list = read(FAV_KEY, []);
  if (!Array.isArray(list)) list = [];
  list = list.filter((s) => s && s.uuid && typeof s.url === 'string');
  return {
    all: () => list.slice(),
    has: (uuid) => list.some((s) => s.uuid === uuid),
    toggle(station) {
      const exists = list.some((s) => s.uuid === station.uuid);
      list = exists ? list.filter((s) => s.uuid !== station.uuid) : [{ ...station, distance: null }, ...list];
      write(FAV_KEY, list);
      return !exists;
    },
  };
}
