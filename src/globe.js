import Globe from 'globe.gl';
import { CanvasTexture, MeshBasicMaterial, SRGBColorSpace } from 'three';
import { geoEquirectangular, geoPath } from 'd3-geo';
import gsap from 'gsap';
import { animate } from 'animejs';
import { world } from '@/countries';

const INK = '#170B26';
const OCEAN = '#00C9A7';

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

function toneFor(f, i) {
  const tones = REGION_TONES[regionOf(f)];
  return tones[(Number(f.id) || i) % tones.length];
}

function drawTexture(width) {
  const height = width / 2;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const s = width / 2048;

  ctx.fillStyle = OCEAN;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  const step = 14 * s;
  for (let y = 0; y < height; y += step) {
    for (let x = (y / step) % 2 ? step / 2 : 0; x < width; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 1.6 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.strokeStyle = 'rgba(255,243,220,0.35)';
  ctx.lineWidth = 2 * s;
  ctx.lineCap = 'round';
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * width;
    const y = height * 0.1 + Math.random() * height * 0.8;
    ctx.beginPath();
    ctx.arc(x, y, 9 * s, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }

  const projection = geoEquirectangular().scale(width / (2 * Math.PI)).translate([width / 2, height / 2]);
  const path = geoPath(projection, ctx);

  ctx.save();
  ctx.translate(4 * s, 4 * s);
  ctx.fillStyle = 'rgba(23,11,38,0.35)';
  for (const f of world.features) {
    ctx.beginPath();
    path(f);
    ctx.fill();
  }
  ctx.restore();

  world.features.forEach((f, i) => {
    ctx.beginPath();
    path(f);
    ctx.fillStyle = toneFor(f, i);
    ctx.fill();
  });

  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.2 * s;
  for (const f of world.features) {
    ctx.beginPath();
    path(f);
    ctx.stroke();
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function pinElement() {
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

function shortestLng(from, to) {
  let d = ((to - from) % 360 + 540) % 360 - 180;
  return from + d;
}

export function createGlobe(container, { onTap, reducedMotion }) {
  const mobile = window.matchMedia('(max-width: 959px)').matches;
  const globe = new Globe(container, {
    rendererConfig: { antialias: !mobile, alpha: true, powerPreference: 'high-performance' },
  });

  globe.renderer().setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  globe
    .backgroundColor('rgba(0,0,0,0)')
    .globeMaterial(new MeshBasicMaterial({ map: drawTexture(mobile ? 2048 : 4096) }))
    .showAtmosphere(true)
    .atmosphereColor('#FFC93C')
    .atmosphereAltitude(0.18)
    .showGraticules(false)
    .pointsData([])
    .pointLat('lat')
    .pointLng('lng')
    .pointColor(() => '#FFF3DC')
    .pointAltitude(0.012)
    .pointRadius(0.32)
    .pointsMerge(true)
    .pointsTransitionDuration(0)
    .htmlElementsData([])
    .htmlLat('lat')
    .htmlLng('lng')
    .htmlAltitude(0.005)
    .htmlElement((d) => d.el)
    .htmlTransitionDuration(0)
    .onGlobeClick(({ lat, lng }) => onTap(lat, lng))
    .onPointClick((d) => onTap(d.lat, d.lng));

  const controls = globe.controls();
  controls.autoRotate = !reducedMotion;
  controls.autoRotateSpeed = 0.45;
  controls.enableDamping = true;
  controls.minDistance = 135;
  controls.maxDistance = 480;
  controls.addEventListener('start', () => {
    controls.autoRotate = false;
  });

  container.addEventListener('wheel', () => { controls.enableZoom = false; }, { capture: true, passive: true });
  container.addEventListener('pointerdown', (e) => { controls.enableZoom = e.pointerType === 'touch'; }, { capture: true });

  globe.pointOfView({ lat: 21, lng: 79, altitude: mobile ? 2.5 : 2.1 }, 0);

  const resize = () => {
    globe.width(container.clientWidth).height(container.clientHeight);
  };
  resize();
  new ResizeObserver(resize).observe(container);

  let povTween;
  function tweenPov(target, duration, ease) {
    povTween?.kill();
    controls.autoRotate = false;
    const pov = globe.pointOfView();
    if (reducedMotion) {
      globe.pointOfView(target, 0);
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      povTween = gsap.to(pov, {
        ...target,
        duration,
        ease,
        onUpdate: () => globe.pointOfView(pov, 0),
        onComplete: resolve,
      });
    });
  }

  return {
    flyTo(lat, lng, altitude = mobile ? 1.7 : 1.45) {
      const pov = globe.pointOfView();
      return tweenPov({ lat, lng: shortestLng(pov.lng, lng), altitude }, 1.4, 'power3.inOut');
    },
    spinTo(lat, lng) {
      const pov = globe.pointOfView();
      const target = shortestLng(pov.lng, lng) + 720;
      return tweenPov({ lat, lng: target, altitude: mobile ? 1.8 : 1.6 }, 2.4, 'expo.inOut');
    },
    zoom(factor) {
      const pov = globe.pointOfView();
      const altitude = Math.min(3.6, Math.max(0.5, pov.altitude * factor));
      return tweenPov({ altitude }, 0.5, 'power2.out');
    },
    dropPin(lat, lng) {
      const el = pinElement();
      globe.htmlElementsData([{ lat, lng, el }]);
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
    },
    setStations(list) {
      globe.pointsData(list.filter((s) => s.lat !== null && s.lng !== null));
    },
    setOffset(x, y) {
      globe.globeOffset([x, y]);
    },
    pauseRendering(paused) {
      if (paused) globe.pauseAnimation();
      else globe.resumeAnimation();
    },
  };
}
