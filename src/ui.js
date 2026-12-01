import { animate } from 'animejs';
import { stationsForSpot, stationsByLanguage, searchStations, stationByUuid } from '@/api';
import { countryAt, countryName, randomCountry, allCountryNames, loadDetailedCountries } from '@/countries';
import { createPlayer } from '@/player';
import { createPassport, createFavourites, escapeHtml, TOTAL_COUNTRIES } from '@/passport';
import { createSheet } from '@/sheet';
import { toast, reducedMotion, copyText } from '@/fx';

const LANG_HOMES = {
  telugu: { lat: 17.2, lng: 79.6, region: 'Andhra Pradesh & Telangana' },
  hindi: { lat: 26.8, lng: 79.0, region: 'the Hindi heartland' },
  tamil: { lat: 11.1, lng: 78.6, region: 'Tamil Nadu' },
  kannada: { lat: 14.5, lng: 75.8, region: 'Karnataka' },
  malayalam: { lat: 10.4, lng: 76.4, region: 'Kerala' },
  marathi: { lat: 19.4, lng: 75.6, region: 'Maharashtra' },
  bengali: { lat: 23.0, lng: 87.9, region: 'West Bengal' },
  gujarati: { lat: 22.6, lng: 71.6, region: 'Gujarat' },
  punjabi: { lat: 30.9, lng: 75.6, region: 'Punjab' },
  odia: { lat: 20.5, lng: 84.6, region: 'Odisha' },
  urdu: { lat: 26.85, lng: 80.95, region: 'Lucknow & beyond' },
};

const PLACEHOLDER = '<svg viewBox="0 0 48 48" aria-hidden="true"><use href="#i-radio"/></svg>';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const desktopMQ = window.matchMedia('(min-width: 960px)');

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

function hasWebGL() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

function artMarkup(station) {
  return station?.favicon
    ? `<img src="${escapeHtml(station.favicon)}" alt="" loading="lazy" referrerpolicy="no-referrer" />`
    : PLACEHOLDER;
}

export function initUI({ scroll }) {
  const el = {
    card: $('radio-card'),
    title: $('card-title'),
    kicker: $('card-kicker'),
    meta: $('card-meta'),
    list: $('station-list'),
    radio: $('radio'),
    marquee: $('marquee-text'),
    needle: $('radio-needle'),
    knob: $('radio-knob'),
    play: $('btn-play'),
    miniPlay: $('mini-play'),
    miniName: $('mini-name'),
    miniArt: $('mini-art'),
    fav: $('btn-fav'),
    hint: $('hint'),
    tuning: $('tuning'),
    tuningText: $('tuning-text'),
    countStations: $('count-stations'),
    countFavs: $('count-favs'),
    globeWrap: document.querySelector('.globe-wrap'),
  };

  let globe = null;
  let pendingFly = null;
  let requestToken = 0;
  let currentList = [];
  let tab = 'stations';
  let mapMode = null;
  let lastSpot = null;
  let surpriseBusy = false;

  const player = createPlayer();
  const favourites = createFavourites();
  const passport = createPassport({
    counterEls: document.querySelectorAll('[data-passport-count]'),
    grid: $('passport-grid'),
    onStamp: (cc, n) => toast(`Stamp! ${countryName(cc) || cc} added. ${n} / ${TOTAL_COUNTRIES} countries`, 'good'),
  });
  $('tuned-count').textContent = String(passport.tuned());

  let sheetView = { state: 'hidden', visible: 0 };
  const sheet = createSheet(el.card, {
    dragZones: [$('sheet-handle'), $('mini-row'), document.querySelector('.radio-card__head')],
    measureHalf: () => {
      const tabs = el.card.querySelector('.tabs');
      return tabs.offsetTop + tabs.offsetHeight + 84;
    },
    onChange: (state, visible) => {
      sheetView = { state, visible };
      applyOffset();
    },
  });

  function applyOffset() {
    if (!globe) return;
    const { state, visible } = sheetView;
    if (desktopMQ.matches) {
      globe.setOffset(state === 'hidden' ? 0 : -220, 0);
      return;
    }
    const rect = el.globeWrap.getBoundingClientRect();
    const overlap = Math.max(0, rect.bottom - (window.innerHeight - visible));
    globe.setOffset(0, state === 'half' ? -Math.min(overlap * 0.6, rect.height * 0.3) : 0);
  }

  /* ---------- Globe ---------- */
  function flyTo(lat, lng, pin = true) {
    if (!globe) {
      pendingFly = { lat, lng, pin };
      return Promise.resolve();
    }
    if (pin) lastSpot = { lat, lng, pin };
    if (pin) globe.dropPin(lat, lng);
    return globe.flyTo(lat, lng);
  }

  const mapOptions = {
    onTap: (lat, lng) => tuneSpot(lat, lng),
    onContextLost: () => switchToFlat(),
    reducedMotion,
  };

  function mountMap(instance) {
    globe = instance;
    $('globe-loading').classList.add('is-done');
    applyOffset();
    if (currentList.length) globe.setStations(currentList);
    const spot = pendingFly || lastSpot;
    pendingFly = null;
    if (spot) flyTo(spot.lat, spot.lng, spot.pin);
  }

  function loadFlat() {
    mapMode = 'flat';
    $('flat-sticker').hidden = false;
    return import('@/flatmap')
      .then(({ createFlatMap }) => {
        if (mapMode === 'flat') mountMap(createFlatMap($('globe'), mapOptions));
      })
      .catch(() => {
        $('globe-loading').querySelector('span').textContent = 'The map could not load. Language chips, search and Surprise me still work.';
      });
  }

  function switchToFlat() {
    if (mapMode === 'flat') return;
    globe?.destroy();
    globe = null;
    $('globe').replaceChildren();
    loadFlat();
  }

  function loadMap() {
    if (params.get('flat') === '1' || !hasWebGL()) return loadFlat();
    mapMode = 'globe';
    return import('@/globe')
      .then(({ createGlobe }) => {
        if (mapMode !== 'globe') return;
        mountMap(createGlobe($('globe'), mapOptions));
      })
      .catch(switchToFlat);
  }

  window.addEventListener('pagehide', () => {
    globe?.destroy();
    globe = null;
    mapMode = null;
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && !mapMode) loadMap();
  });

  /* ---------- Card + list ---------- */
  function setHeader({ kicker, title, meta }) {
    el.kicker.textContent = kicker;
    el.title.textContent = title;
    el.meta.textContent = meta || '';
    if (!reducedMotion) animate(el.title, { scale: [1.12, 1], rotate: [-3, 0], duration: 600, ease: 'outElastic(1, .6)' });
  }

  function stationRow(s, i) {
    const bits = [];
    if (s.language) bits.push(cap(s.language));
    if (s.distance !== null && s.distance !== undefined) bits.push(`${Math.round(s.distance)} km away`);
    else if (s.state || s.country) bits.push(s.state || s.country);
    const isFav = favourites.has(s.uuid);
    const isCurrent = player.station?.uuid === s.uuid;
    return `<li class="station${isCurrent ? ' is-current' : ''}" data-i="${i}">
      <span class="station__art">${artMarkup(s)}</span>
      <span class="station__info">
        <span class="station__name">${escapeHtml(s.name)}</span>
        <span class="station__meta">${escapeHtml(bits.join(' · ') || 'Live radio')}</span>
        ${s.tags.length ? `<span class="station__tags">${s.tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join('')}</span>` : ''}
      </span>
      <button class="station__fav" type="button" aria-pressed="${isFav}" aria-label="${isFav ? 'Remove from' : 'Add to'} favourites">
        <svg class="ico" aria-hidden="true"><use href="#i-heart"/></svg>
      </button>
    </li>`;
  }

  function visibleList() {
    return tab === 'favs' ? favourites.all() : currentList;
  }

  function renderList() {
    const list = visibleList();
    el.countStations.textContent = String(currentList.length);
    el.countFavs.textContent = String(favourites.all().length);
    if (!list.length) {
      el.list.innerHTML =
        tab === 'favs'
          ? '<li class="list-empty"><b>No favourites yet</b>Tap the heart on any station and it will wait for you here.</li>'
          : '<li class="list-empty"><b>Only waves here</b>No live stations found nearby. Try a spot with more people, or hit Surprise me.</li>';
      return;
    }
    el.list.innerHTML = list.map(stationRow).join('');
    if (!reducedMotion) {
      animate(el.list.querySelectorAll('.station'), {
        opacity: [0, 1],
        translateY: [16, 0],
        delay: (_t, i) => Math.min(i, 10) * 35,
        duration: 380,
        ease: 'outQuad',
      });
    }
  }

  function setTab(next) {
    tab = next;
    document.querySelectorAll('.tab').forEach((t) => {
      const on = t.dataset.tab === next;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
    renderList();
  }

  function showStations(stations, header, autoplayIndex = 0) {
    currentList = stations;
    globe?.setStations(stations);
    setHeader(header);
    setTab('stations');
    sheet.reveal();
    if (stations.length && autoplayIndex !== null) player.load(stations, autoplayIndex);
    el.list.scrollTop = 0;
  }

  el.list.addEventListener('error', (e) => {
    if (e.target.tagName === 'IMG') e.target.outerHTML = PLACEHOLDER;
  }, true);

  el.list.addEventListener('click', (e) => {
    const row = e.target.closest('.station');
    if (!row) return;
    const list = visibleList();
    const station = list[Number(row.dataset.i)];
    if (!station) return;
    if (e.target.closest('.station__fav')) {
      toggleFav(station, e.target.closest('.station__fav'));
      return;
    }
    if (player.station?.uuid === station.uuid) player.toggle();
    else player.load(list, Number(row.dataset.i));
  });

  function toggleFav(station, button) {
    const added = favourites.toggle(station);
    toast(added ? `Saved ${station.name} to favourites` : 'Removed from favourites', added ? 'good' : 'info');
    if (button && !reducedMotion) animate(button, { scale: [1.6, 1], rotate: [-15, 0], duration: 600, ease: 'outElastic(1, .5)' });
    syncFavButton();
    renderList();
  }

  function syncFavButton() {
    const on = !!player.station && favourites.has(player.station.uuid);
    el.fav.setAttribute('aria-pressed', String(on));
    el.fav.setAttribute('aria-label', on ? 'Remove from favourites' : 'Add to favourites');
  }

  /* ---------- Tuning flows ---------- */
  function setTuning(text) {
    el.tuning.hidden = !text;
    if (text) el.tuningText.textContent = text;
  }

  function placeName(lat, lng, country, stations) {
    const close = stations
      .filter((s) => s.distance !== null && s.distance < 150 && s.state && (!country || s.cc === country.cc))
      .sort((a, b) => a.distance - b.distance)[0];
    const nation = country?.name || (close && (countryName(close.cc) || close.country));
    if (close && nation && close.state.toLowerCase() !== nation.toLowerCase()) return `${close.state}, ${nation}`;
    if (nation) return nation;
    const nearest = stations.find((s) => s.distance !== null);
    if (nearest) return `Near ${countryName(nearest.cc) || nearest.country || 'somewhere'}`;
    return 'The open sea';
  }

  async function tuneSpot(lat, lng, { fromSurprise = false } = {}) {
    const token = ++requestToken;
    el.hint.classList.add('is-faded');
    document.querySelectorAll('.chip.is-active').forEach((c) => c.classList.remove('is-active'));
    flyTo(lat, lng);
    setTuning('Scanning the airwaves...');
    const country = countryAt(lat, lng);
    try {
      const res = await stationsForSpot(lat, lng, country?.cc);
      if (token !== requestToken) return 0;
      setTuning('');
      if (!res.stations.length) {
        if (!fromSurprise) toast('Only waves out here. Try a spot with more people!');
        if (sheet.state !== 'hidden') {
          showStations([], { kicker: 'Static only', title: country?.name || 'The open sea', meta: 'No live stations nearby' }, null);
        }
        return 0;
      }
      const nearCount = res.nearby.length;
      const meta = `${res.stations.length} stations${nearCount && res.radiusKm ? ` · ${nearCount} within ${res.radiusKm.toLocaleString('en-IN')} km` : ''}`;
      showStations(res.stations, { kicker: 'Now exploring', title: placeName(lat, lng, country, res.stations), meta });
      return res.stations.length;
    } catch {
      if (token !== requestToken) return 0;
      setTuning('');
      toast('The radio directory is not answering. Give it a moment and try again.', 'error');
      return 0;
    }
  }

  async function tuneLanguage(lang, chip) {
    const home = LANG_HOMES[lang];
    const token = ++requestToken;
    document.querySelectorAll('.chip').forEach((c) => c.classList.toggle('is-active', c === chip));
    el.hint.classList.add('is-faded');
    flyTo(home.lat, home.lng);
    setTuning(`Finding ${cap(lang)} stations...`);
    try {
      const stations = await stationsByLanguage(lang);
      if (token !== requestToken) return;
      setTuning('');
      if (!stations.length) {
        toast(`No ${cap(lang)} stations are on air right now. Try again later!`);
        return;
      }
      showStations(stations, { kicker: 'Indian languages', title: `${cap(lang)} radio`, meta: `${stations.length} stations · from ${home.region}` });
    } catch {
      if (token !== requestToken) return;
      setTuning('');
      toast('Could not reach the radio directory. Try again in a bit.', 'error');
    }
  }

  async function runSearch(query) {
    const q = query.trim();
    if (q.length < 2) {
      toast('Type at least two letters to search.');
      return;
    }
    const token = ++requestToken;
    setTuning(`Searching "${q}"...`);
    try {
      const stations = await searchStations(q);
      if (token !== requestToken) return;
      setTuning('');
      if (!stations.length) {
        toast(`Nothing matched "${q}". Try a city, country or language.`);
        return;
      }
      stations.sort((a, b) => b.clicks - a.clicks);
      const first = stations.find((s) => s.lat !== null);
      if (first) flyTo(first.lat, first.lng);
      showStations(stations, { kicker: 'Search results', title: `"${q}"`, meta: `${stations.length} stations found` });
    } catch {
      if (token !== requestToken) return;
      setTuning('');
      toast('Search hit some static. Please try again.', 'error');
    }
  }

  async function surprise(trigger) {
    if (surpriseBusy) return;
    surpriseBusy = true;
    const icon = trigger?.querySelector('.ico');
    if (icon && !reducedMotion) animate(icon, { rotate: '+=720', duration: 1400, ease: 'outExpo' });
    const names = allCountryNames();
    sheet.reveal();
    el.kicker.textContent = 'Spinning...';
    el.meta.textContent = '';
    let reel = null;
    if (!reducedMotion) {
      reel = setInterval(() => {
        el.title.textContent = names[Math.floor(Math.random() * names.length)];
      }, 70);
    }
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const pick = randomCountry();
        if (globe && attempt === 0) await globe.spinTo(pick.lat, pick.lng);
        clearInterval(reel);
        const found = await tuneSpot(pick.lat, pick.lng, { fromSurprise: true });
        if (found) return;
      }
      toast('The slot machine jammed. Spin again!');
    } finally {
      clearInterval(reel);
      surpriseBusy = false;
    }
  }

  /* ---------- Player wiring ---------- */
  function setPlayIcon(playing) {
    const href = playing ? '#i-pause' : '#i-play';
    [el.play, el.miniPlay].forEach((b) => {
      b.querySelector('use').setAttribute('href', href);
      b.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    });
  }

  player.on('station', ({ station, index }) => {
    el.marquee.textContent = station.name;
    el.miniName.textContent = station.name;
    el.miniArt.innerHTML = `<span class="station__art">${artMarkup(station)}</span>`;
    el.miniArt.querySelector('img')?.addEventListener('error', (e) => (e.target.outerHTML = PLACEHOLDER));
    el.list.querySelectorAll('.station').forEach((row) => {
      const s = visibleList()[Number(row.dataset.i)];
      row.classList.toggle('is-current', s?.uuid === station.uuid);
    });
    syncFavButton();
    const pos = ((index * 37) % 130) + 4;
    if (reducedMotion) {
      el.needle.style.transform = `translateX(${pos}px)`;
    } else {
      animate(el.needle, { translateX: pos, duration: 900, ease: 'outElastic(1, .5)' });
      animate(el.knob, { rotate: '+=300', duration: 900, ease: 'outBack(1.6)' });
    }
  });

  player.on('state', (state) => {
    el.radio.classList.toggle('is-playing', state === 'playing');
    el.radio.classList.toggle('is-loading', state === 'loading');
    setPlayIcon(state === 'playing' || state === 'loading');
    if (state === 'blocked') toast('Your browser wants a tap first. Hit play!');
  });

  player.on('fail', ({ giveUp }) => {
    toast(giveUp ? 'Every station here is napping. Try another spot!' : 'This station is napping, trying the next one...', giveUp ? 'error' : 'info');
  });

  player.on('tuned', () => {
    passport.noteTuned();
    $('tuned-count').textContent = String(passport.tuned());
  });

  player.on('tick', (station) => passport.listen(station));

  el.play.addEventListener('click', () => player.toggle());
  el.miniPlay.addEventListener('click', () => player.toggle());
  $('btn-next').addEventListener('click', () => player.next());
  $('btn-prev').addEventListener('click', () => player.prev());
  $('btn-surprise').addEventListener('click', (e) => surprise(e.currentTarget));
  $('surprise-hero').addEventListener('click', (e) => surprise(e.currentTarget));
  el.fav.addEventListener('click', () => {
    if (player.station) toggleFav(player.station, el.fav);
    else toast('Play a station first, then heart it.');
  });

  $('btn-share').addEventListener('click', async () => {
    const s = player.station;
    if (!s) {
      toast('Tune in to something first, then share it.');
      return;
    }
    const url = `${location.origin}${location.pathname}?station=${encodeURIComponent(s.uuid)}`;
    try {
      await copyText(url);
      toast('Link copied! Send it to someone far away.', 'good');
    } catch {
      toast('Could not copy the link on this browser.', 'error');
    }
  });

  const volume = $('volume');
  const syncVolume = () => {
    player.setVolume(Number(volume.value));
    volume.style.setProperty('--vol', `${Math.round(volume.value * 100)}%`);
  };
  volume.addEventListener('input', syncVolume);
  syncVolume();

  /* ---------- Sheet + tabs ---------- */
  $('card-min').addEventListener('click', () => sheet.set('mini'));
  $('mini-expand').addEventListener('click', () => sheet.set('half'));
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => setTab(t.dataset.tab)));

  $('open-favs').addEventListener('click', () => {
    if (sheet.state === 'hidden') setHeader({ kicker: 'Your collection', title: 'Favourites', meta: 'Saved on this device' });
    sheet.set('half');
    setTab('favs');
  });

  /* ---------- Hero controls ---------- */
  document.querySelectorAll('#language-chips .chip').forEach((chip) =>
    chip.addEventListener('click', () => tuneLanguage(chip.dataset.lang, chip)),
  );
  $('search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('search-input');
    input.blur();
    runSearch(input.value);
  });
  $('zoom-in').addEventListener('click', () => globe?.zoom(0.7));
  $('zoom-out').addEventListener('click', () => globe?.zoom(1.4));

  /* ---------- Passport modal ---------- */
  const modal = $('passport-modal');
  let lastFocus = null;
  function openPassport() {
    lastFocus = document.activeElement;
    modal.hidden = false;
    scroll.stop();
    modal.querySelector('.modal__close').focus();
    if (!reducedMotion) animate(modal.querySelector('.modal__panel'), { scale: [0.85, 1], rotate: [-4, 0], opacity: [0, 1], duration: 550, ease: 'outElastic(1, .7)' });
  }
  function closePassport() {
    modal.hidden = true;
    scroll.start();
    lastFocus?.focus?.();
  }
  $('open-passport').addEventListener('click', openPassport);
  modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closePassport));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closePassport();
  });

  /* ---------- Hero visibility ---------- */
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && (sheet.state === 'half' || sheet.state === 'full')) sheet.set('mini');
  }, { threshold: 0.05 }).observe(document.querySelector('.hero'));

  document.addEventListener('pointerdown', () => player.unlock(), { once: true, capture: true });

  /* ---------- Shared station link ---------- */
  async function openShared(uuid) {
    const overlay = $('share-play');
    overlay.hidden = false;
    try {
      const station = await stationByUuid(uuid);
      if (!station) throw new Error('missing');
      $('share-play-name').textContent = station.name;
      $('share-play-place').textContent = [station.state, countryName(station.cc) || station.country].filter(Boolean).join(', ');
      if (station.lat !== null) flyTo(station.lat, station.lng);
      $('share-play-btn').onclick = () => {
        overlay.hidden = true;
        el.hint.classList.add('is-faded');
        showStations([station], { kicker: 'Shared with you', title: countryName(station.cc) || station.country || 'Somewhere lovely', meta: station.name });
      };
    } catch {
      overlay.hidden = true;
      toast("That shared station has gone off air. Spin the globe instead!", 'error');
    }
    $('share-play-skip').onclick = () => {
      overlay.hidden = true;
    };
  }

  const sharedUuid = params.get('station');
  if (sharedUuid && UUID_RE.test(sharedUuid)) openShared(sharedUuid);

  const afterPaint = (fn, timeout) => {
    if ('requestIdleCallback' in window) requestIdleCallback(fn, { timeout });
    else setTimeout(fn, 200);
  };
  afterPaint(loadMap, 600);
  afterPaint(loadDetailedCountries, 2500);

  if (params.get('selftest') === '1') {
    const run = () => import('@/selftest').then(({ runSelfTest }) => runSelfTest());
    if (document.readyState === 'complete') run();
    else window.addEventListener('load', run, { once: true });
  }
}
