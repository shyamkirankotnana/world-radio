const MIRRORS = [
  'https://de1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
];

let preferred = 0;

async function fetchJSON(path, timeoutMs = 9000) {
  let lastError;
  for (let i = 0; i < MIRRORS.length; i++) {
    const idx = (preferred + i) % MIRRORS.length;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(MIRRORS[idx] + path, { signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      preferred = idx;
      return data;
    } catch (err) {
      lastError = err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError || new Error('All radio mirrors failed');
}

const COMMON = 'hidebroken=true&is_https=true&order=clickcount&reverse=true';

function haversineKm(lat1, lng1, lat2, lng2) {
  const r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r;
  const dLng = (lng2 - lng1) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function normalize(raw, origin) {
  if (!raw || typeof raw !== 'object' || !raw.stationuuid) return null;
  const url = String(raw.url_resolved || '');
  if (!url.startsWith('https://')) return null;
  const lat = typeof raw.geo_lat === 'number' ? raw.geo_lat : null;
  const lng = typeof raw.geo_long === 'number' ? raw.geo_long : null;
  const favicon = String(raw.favicon || '');
  return {
    uuid: raw.stationuuid,
    name: String(raw.name || 'Unnamed station').trim() || 'Unnamed station',
    url,
    favicon: favicon.startsWith('https://') ? favicon : '',
    language: String(raw.language || '').split(',')[0].trim(),
    tags: String(raw.tags || '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 3),
    country: String(raw.country || ''),
    cc: String(raw.countrycode || '').toUpperCase(),
    state: String(raw.state || '').trim(),
    lat,
    lng,
    hls: raw.hls === 1 || /\.m3u8(\?|$)/i.test(url),
    clicks: Number(raw.clickcount) || 0,
    distance: origin && lat !== null && lng !== null ? haversineKm(origin.lat, origin.lng, lat, lng) : null,
  };
}

function mergeStations(lists, origin) {
  const seen = new Set();
  const out = [];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const raw of list) {
      const s = normalize(raw, origin);
      if (!s || seen.has(s.uuid)) continue;
      seen.add(s.uuid);
      out.push(s);
    }
  }
  return out;
}

export async function stationsNear(lat, lng) {
  const near = (dist) =>
    fetchJSON(`/json/stations/search?geo_lat=${lat}&geo_long=${lng}&geo_distance=${dist}&has_geo_info=true&${COMMON}&limit=30`);
  let list = await near(250000);
  let radiusKm = 250;
  if (!Array.isArray(list) || list.filter((s) => String(s.url_resolved || '').startsWith('https://')).length < 5) {
    list = await near(1000000);
    radiusKm = 1000;
  }
  return { stations: mergeStations([list], { lat, lng }), radiusKm };
}

export async function stationsByCountry(cc, origin) {
  const list = await fetchJSON(`/json/stations/search?countrycode=${encodeURIComponent(cc)}&${COMMON}&limit=60`);
  return mergeStations([list], origin);
}

export async function stationsForSpot(lat, lng, cc) {
  const origin = { lat, lng };
  const [nearRes, countryRes] = await Promise.allSettled([
    stationsNear(lat, lng),
    cc ? stationsByCountry(cc, origin) : Promise.resolve([]),
  ]);
  if (nearRes.status === 'rejected' && countryRes.status === 'rejected') throw nearRes.reason;
  const nearby = nearRes.status === 'fulfilled' ? nearRes.value.stations : [];
  const national = countryRes.status === 'fulfilled' ? countryRes.value : [];
  nearby.sort((a, b) => b.clicks - a.clicks);
  return {
    nearby,
    stations: mergeStations([nearby, national]),
    radiusKm: nearRes.status === 'fulfilled' ? nearRes.value.radiusKm : null,
  };
}

export function languageSearchPath(language) {
  return `/json/stations/search?language=${encodeURIComponent(language)}&countrycode=IN&${COMMON}&limit=60`;
}

export async function stationsByLanguage(language) {
  const list = await fetchJSON(languageSearchPath(language));
  return mergeStations([list]);
}

export async function searchStations(query) {
  const q = encodeURIComponent(query);
  const results = await Promise.allSettled([
    fetchJSON(`/json/stations/search?name=${q}&${COMMON}&limit=40`),
    fetchJSON(`/json/stations/search?country=${q}&${COMMON}&limit=30`),
    fetchJSON(`/json/stations/search?language=${q}&${COMMON}&limit=30`),
  ]);
  if (results.every((r) => r.status === 'rejected')) throw results[0].reason;
  return mergeStations(results.map((r) => (r.status === 'fulfilled' ? r.value : [])));
}

export async function stationByUuid(uuid) {
  const list = await fetchJSON(`/json/stations/byuuid?uuids=${encodeURIComponent(uuid)}`);
  return mergeStations([list])[0] || null;
}

export function countClick(uuid) {
  fetchJSON(`/json/url/${encodeURIComponent(uuid)}`, 6000).catch(() => {});
}
