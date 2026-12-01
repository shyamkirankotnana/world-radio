import { animate } from 'animejs';

export const INK = '#170B26';
export const OCEAN = '#00C9A7';

const REGION_TONES = {
  northAmerica: ['#FF3D81', '#FF6FA0', '#FF5592'],
  southAmerica: ['#FF7A1A', '#FF9A4A', '#FF8A30'],
  europe: ['#FFC93C', '#FFD866', '#FFBE1F'],
  africa: ['#FF9A4A', '#FFB04D', '#FF7A1A'],
  asia: ['#FFC93C', '#FFB347', '#FFD866'],
  oceania: ['#FF6FA0', '#FF3D81', '#FF8AB3'],
  india: ['#FF7A1A'],
  polar: ['#FFF3DC'],
};

function regionOf(f) {
  const [lng, lat] = f.properties.centroid;
  if (f.properties.cc === 'IN') return 'india';
  if (lat < -58 || f.properties.cc === 'GL') return 'polar';
  if (lng < -30) return lat > 12 ? 'northAmerica' : 'southAmerica';
  if (lng > 110 && lat < 0) return 'oceania';
  if (lng < 60 && lat > 36) return 'europe';
  if (lng < 52 && lat <= 36 && !(lng > 34 && lat > 12)) return 'africa';
  return 'asia';
}

export function toneFor(f, i) {
  const tones = REGION_TONES[regionOf(f)];
  return tones[(Number(f.id) || i) % tones.length];
}

export function pinElement() {
  const wrap = document.createElement('div');
  wrap.className = 'globe-pin';
  wrap.innerHTML = `
    <span class="globe-pin__ring"></span>
    <span class="globe-pin__body">
      <svg viewBox="0 0 48 64" width="40" height="54" aria-hidden="true">
        <path d="M24 61 C24 61 4 37 4 22 A20 20 0 0 1 44 22 C44 37 24 61 24 61 Z" fill="#FF3D81" stroke="#170B26" stroke-width="4" stroke-linejoin="round"/>
        <circle cx="24" cy="22" r="8" fill="#FFC93C" stroke="#170B26" stroke-width="4"/>
        <path d="M13 16 A12 12 0 0 1 19 10" stroke="#FFF3DC" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      </svg>
    </span>`;
  return wrap;
}

export function animatePinDrop(el, reducedMotion) {
  if (reducedMotion) return;
  animate(el.querySelector('.globe-pin__body'), {
    translateY: [-140, 0],
    scaleY: [1.3, 1],
    duration: 900,
    ease: 'outBounce',
  });
  animate(el.querySelector('.globe-pin__ring'), {
    scale: [0.2, 2.4],
    opacity: [0.9, 0],
    duration: 900,
    delay: 450,
    ease: 'outQuad',
  });
}
