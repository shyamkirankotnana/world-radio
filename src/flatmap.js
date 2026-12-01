import gsap from 'gsap';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { world } from '@/countries';
import { INK, OCEAN, toneFor, pinElement, animatePinDrop } from '@/mapArt';

const W = 960;
const H = 500;
const NS = 'http://www.w3.org/2000/svg';
const MIN_W = 60;
const TAP_SLOP = 7;
const DOT_PX = 3.4;

function waveArcs(count) {
  let out = '';
  for (let i = 0; i < count; i++) {
    const x = Math.random() * W;
    const y = H * 0.1 + Math.random() * H * 0.8;
    out += `<path d="M${(x - 4).toFixed(1)} ${y.toFixed(1)} q4 -4 8 0" />`;
  }
  return out;
}

export function createFlatMap(container, { onTap, reducedMotion }) {
  const mobile = window.matchMedia('(max-width: 959px)').matches;
  const projection = geoNaturalEarth1().fitExtent([[10, 10], [W - 10, H - 10]], { type: 'Sphere' });
  const path = geoPath(projection);
  const sphere = path({ type: 'Sphere' });

  const shapes = world.features.map((f, i) => ({ d: path(f), fill: toneFor(f, i) })).filter((s) => s.d);
  const shadows = shapes.map((s) => `<path d="${s.d}"/>`).join('');
  const lands = shapes
    .map((s) => `<path d="${s.d}" fill="${s.fill}" vector-effect="non-scaling-stroke"/>`)
    .join('');

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'flat-map');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Flat cartoon world map. Tap a country to tune in.');
  svg.innerHTML = `
    <defs>
      <pattern id="flat-sea-dots" width="7" height="7" patternUnits="userSpaceOnUse">
        <circle cx="1.75" cy="1.75" r="0.8" fill="rgba(255,255,255,0.2)"/>
        <circle cx="5.25" cy="5.25" r="0.8" fill="rgba(255,255,255,0.2)"/>
      </pattern>
      <clipPath id="flat-sea-clip"><path d="${sphere}"/></clipPath>
    </defs>
    <path d="${sphere}" fill="${INK}" transform="translate(6 6)"/>
    <path d="${sphere}" fill="${OCEAN}"/>
    <path d="${sphere}" fill="url(#flat-sea-dots)"/>
    <g clip-path="url(#flat-sea-clip)">
      <g fill="none" stroke="rgba(255,243,220,0.4)" stroke-width="1" stroke-linecap="round">${waveArcs(110)}</g>
      <g fill="rgba(23,11,38,0.35)" transform="translate(1.6 1.6)">${shadows}</g>
      <g stroke="${INK}" stroke-width="2" stroke-linejoin="round">${lands}</g>
    </g>
    <g class="flat-map__dots"></g>
    <path d="${sphere}" fill="none" stroke="${INK}" stroke-width="3" vector-effect="non-scaling-stroke"/>`;

  const dotLayer = svg.querySelector('.flat-map__dots');
  const pinLayer = document.createElement('div');
  pinLayer.className = 'flat-pins';
  container.append(svg, pinLayer);

  let cw = container.clientWidth || 1;
  let ch = container.clientHeight || 1;
  const [startX, startY] = projection([79, 21]);
  const vb = { cx: startX, cy: startY, w: mobile ? W / 2.1 : W / 1.25 };
  const offset = { x: 0, y: 0 };
  let pin = null;
  let dots = [];
  let tween = null;

  const heightFor = (w) => (w * ch) / cw;
  const maxW = () => Math.max(W, (H * cw) / ch) * 1.08;

  function clamp(v) {
    v.w = Math.min(maxW(), Math.max(MIN_W, v.w));
    const h = heightFor(v.w);
    const xLo = Math.min(v.w / 2, W / 2);
    const xHi = Math.max(W - v.w / 2, W / 2);
    const yLo = Math.min(h / 2, H / 2);
    const yHi = Math.max(H - h / 2, H / 2);
    v.cx = Math.min(xHi, Math.max(xLo, v.cx));
    v.cy = Math.min(yHi, Math.max(yLo, v.cy));
    return v;
  }

  function toScreen([x, y]) {
    const k = vb.w / cw;
    return [(x - (vb.cx - vb.w / 2)) / k, (y - (vb.cy - heightFor(vb.w) / 2)) / k];
  }

  function toMap(px, py) {
    const k = vb.w / cw;
    return [vb.cx - vb.w / 2 + px * k, vb.cy - heightFor(vb.w) / 2 + py * k];
  }

  function apply() {
    const h = heightFor(vb.w);
    svg.setAttribute('viewBox', `${vb.cx - vb.w / 2} ${vb.cy - h / 2} ${vb.w} ${h}`);
    const r = (DOT_PX * vb.w) / cw;
    for (const dot of dots) dot.setAttribute('r', r.toFixed(3));
    if (pin) {
      const [px, py] = toScreen(pin.xy);
      pin.wrap.style.transform = `translate(${px}px, ${py}px)`;
    }
  }

  function tweenTo(target, duration, ease) {
    tween?.kill();
    clamp(target);
    if (reducedMotion || duration === 0) {
      Object.assign(vb, target);
      apply();
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      tween = gsap.to(vb, { ...target, duration, ease, onUpdate: apply, onComplete: resolve });
    });
  }

  function centredOn(lat, lng, w) {
    const [x, y] = projection([lng, lat]);
    const k = w / cw;
    return { cx: x - offset.x * k, cy: y - offset.y * k, w };
  }

  function rect() {
    return container.getBoundingClientRect();
  }

  function tapAt(clientX, clientY) {
    const r = rect();
    const [x, y] = toMap(clientX - r.left, clientY - r.top);
    const ll = projection.invert([x, y]);
    if (!ll || !Number.isFinite(ll[0]) || !Number.isFinite(ll[1])) return;
    const [lng, lat] = ll;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return;
    const back = projection(ll);
    if (!back || Math.hypot(back[0] - x, back[1] - y) > 1) return;
    onTap(lat, lng);
  }

  const pointers = new Map();
  let gesture = null;

  function beginPan(p) {
    gesture = { type: 'pan', x: p.x, y: p.y, cx: vb.cx, cy: vb.cy, moved: gesture?.type === 'pinch' };
  }

  function beginPinch() {
    const [a, b] = [...pointers.values()];
    const r = rect();
    const mx = (a.x + b.x) / 2 - r.left;
    const my = (a.y + b.y) / 2 - r.top;
    gesture = {
      type: 'pinch',
      dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      w: vb.w,
      anchor: toMap(mx, my),
      moved: true,
    };
  }

  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    svg.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    tween?.kill();
    if (pointers.size === 1) beginPan(pointers.get(e.pointerId));
    else if (pointers.size === 2) beginPinch();
    svg.classList.add('is-dragging');
  });

  svg.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId) || !gesture) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const k = vb.w / cw;
    if (gesture.type === 'pan') {
      const dx = e.clientX - gesture.x;
      const dy = e.clientY - gesture.y;
      if (!gesture.moved && Math.hypot(dx, dy) < TAP_SLOP) return;
      gesture.moved = true;
      Object.assign(vb, clamp({ cx: gesture.cx - dx * k, cy: gesture.cy - dy * k, w: vb.w }));
      apply();
    } else if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const r = rect();
      const mx = (a.x + b.x) / 2 - r.left;
      const my = (a.y + b.y) / 2 - r.top;
      const w = Math.min(maxW(), Math.max(MIN_W, (gesture.w * gesture.dist) / (Math.hypot(a.x - b.x, a.y - b.y) || 1)));
      const nk = w / cw;
      const h = heightFor(w);
      Object.assign(vb, clamp({
        w,
        cx: gesture.anchor[0] - mx * nk + w / 2,
        cy: gesture.anchor[1] - my * nk + h / 2,
      }));
      apply();
    }
  });

  const endPointer = (e) => {
    if (!pointers.has(e.pointerId)) return;
    const wasTap = gesture?.type === 'pan' && !gesture.moved && pointers.size === 1 && e.type === 'pointerup';
    pointers.delete(e.pointerId);
    if (wasTap) tapAt(e.clientX, e.clientY);
    if (pointers.size === 1) beginPan([...pointers.values()][0]);
    else if (pointers.size === 0) {
      gesture = null;
      svg.classList.remove('is-dragging');
    }
  };
  svg.addEventListener('pointerup', endPointer);
  svg.addEventListener('pointercancel', endPointer);

  const resizeObserver = new ResizeObserver(() => {
    cw = container.clientWidth || 1;
    ch = container.clientHeight || 1;
    clamp(vb);
    apply();
  });
  resizeObserver.observe(container);

  clamp(vb);
  apply();

  return {
    flyTo(lat, lng) {
      const w = Math.min(vb.w, mobile ? W / 3 : W / 3.4);
      return tweenTo(centredOn(lat, lng, w), 1.2, 'power3.inOut');
    },
    async spinTo(lat, lng) {
      await tweenTo({ cx: W / 2, cy: H / 2, w: maxW() }, 0.8, 'power2.in');
      return tweenTo(centredOn(lat, lng, mobile ? W / 3 : W / 3.4), 1.3, 'expo.out');
    },
    zoom(factor) {
      return tweenTo({ cx: vb.cx, cy: vb.cy, w: vb.w * factor }, 0.5, 'power2.out');
    },
    dropPin(lat, lng) {
      pinLayer.replaceChildren();
      const wrap = document.createElement('div');
      wrap.className = 'flat-pin';
      const el = pinElement();
      wrap.append(el);
      pinLayer.append(wrap);
      pin = { wrap, xy: projection([lng, lat]) };
      apply();
      animatePinDrop(el, reducedMotion);
    },
    setStations(list) {
      dotLayer.replaceChildren();
      dots = list
        .filter((s) => s.lat !== null && s.lng !== null)
        .map((s) => {
          const [x, y] = projection([s.lng, s.lat]);
          const c = document.createElementNS(NS, 'circle');
          c.setAttribute('cx', x);
          c.setAttribute('cy', y);
          c.setAttribute('fill', '#FFF3DC');
          c.setAttribute('stroke', INK);
          c.setAttribute('stroke-width', '1.5');
          c.setAttribute('vector-effect', 'non-scaling-stroke');
          dotLayer.append(c);
          return c;
        });
      apply();
    },
    setOffset(x, y) {
      offset.x = x;
      offset.y = y;
    },
    destroy() {
      tween?.kill();
      resizeObserver.disconnect();
      container.replaceChildren();
    },
  };
}
