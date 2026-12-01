import { feature } from 'topojson-client';
import { geoContains, geoCentroid, geoBounds, geoDistance } from 'd3-geo';
import countries from 'i18n-iso-countries';
import en from 'i18n-iso-countries/langs/en.json';
import topo from 'world-atlas/countries-110m.json';

countries.registerLocale(en);

const NAME_CODES = { Kosovo: 'XK' };
const COAST_SNAP_RAD = 0.25 * (Math.PI / 180);

function codeFor(f) {
  if (f.id) return countries.numericToAlpha2(f.id) || '';
  return NAME_CODES[f.properties.name] || '';
}

export const world = feature(topo, topo.objects.countries);

for (const f of world.features) {
  f.properties.cc = codeFor(f);
  f.properties.centroid = geoCentroid(f);
}

let detailed = null;
let detailedPromise = null;

export function loadDetailedCountries() {
  if (!detailedPromise) {
    detailedPromise = import('world-atlas/countries-50m.json')
      .then((mod) => {
        const t = mod.default || mod;
        detailed = feature(t, t.objects.countries).features.map((f) => {
          f.properties.cc = codeFor(f);
          f.properties.bounds = geoBounds(f);
          return f;
        });
        return true;
      })
      .catch(() => {
        detailedPromise = null;
        return false;
      });
  }
  return detailedPromise;
}

function inBounds([[w, s], [e, n]], [lng, lat], pad) {
  if (lat < s - pad || lat > n + pad) return false;
  if (w <= e) return lng >= w - pad && lng <= e + pad;
  return lng >= w - pad || lng <= e + pad;
}

function eachVertex(geometry, fn) {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  for (const poly of polys) for (const ring of poly) for (const v of ring) fn(v);
}

function nearestCoast(point) {
  let best = null;
  let bestD = COAST_SNAP_RAD;
  for (const f of detailed) {
    if (!f.geometry || !inBounds(f.properties.bounds, point, 0.3)) continue;
    eachVertex(f.geometry, (v) => {
      const d = geoDistance(v, point);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    });
  }
  return best;
}

function result(f) {
  return { cc: f.properties.cc, name: countryName(f.properties.cc) || f.properties.name };
}

export function countryAt(lat, lng) {
  const point = [lng, lat];
  if (detailed) {
    const hit = detailed.find((f) => inBounds(f.properties.bounds, point, 0) && geoContains(f, point));
    if (hit) return result(hit);
  }
  const coarse = world.features.find((f) => geoContains(f, point));
  if (coarse) return result(coarse);
  const snapped = detailed && nearestCoast(point);
  return snapped ? result(snapped) : null;
}

export function countryName(cc) {
  return cc ? countries.getName(cc, 'en') || '' : '';
}

export function randomCountry() {
  const pool = world.features.filter((f) => f.properties.cc && f.properties.cc !== 'AQ');
  const f = pool[Math.floor(Math.random() * pool.length)];
  const [lng, lat] = f.properties.centroid;
  return { cc: f.properties.cc, name: countryName(f.properties.cc) || f.properties.name, lat, lng };
}

export function allCountryNames() {
  return world.features.map((f) => f.properties.name).filter(Boolean);
}
