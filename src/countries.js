import { feature } from 'topojson-client';
import { geoContains, geoCentroid } from 'd3-geo';
import countries from 'i18n-iso-countries';
import en from 'i18n-iso-countries/langs/en.json';
import topo from 'world-atlas/countries-110m.json';

countries.registerLocale(en);

export const world = feature(topo, topo.objects.countries);

for (const f of world.features) {
  f.properties.cc = f.id ? countries.numericToAlpha2(f.id) || '' : '';
  f.properties.centroid = geoCentroid(f);
}

export function countryAt(lat, lng) {
  const point = [lng, lat];
  const hit = world.features.find((f) => geoContains(f, point));
  if (!hit) return null;
  return { cc: hit.properties.cc, name: countryName(hit.properties.cc) || hit.properties.name };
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
