import { countryAt, loadDetailedCountries } from '@/countries';
import { normalize } from '@/api';

function ccAt(lat, lng) {
  return countryAt(lat, lng)?.cc ?? null;
}

function teluguChipRequest() {
  const chip = document.querySelector('#language-chips .chip[data-lang="telugu"]');
  if (!chip) return 'Telugu chip not found';
  const urls = [];
  const realFetch = window.fetch;
  window.fetch = (input, init) => {
    urls.push(String(input?.url || input));
    return realFetch.call(window, input, init);
  };
  try {
    chip.click();
  } finally {
    window.fetch = realFetch;
  }
  const hit = urls.find((u) => /[?&]language=telugu(&|$)/.test(u));
  return hit ? true : `requested ${urls[0] || 'nothing'}`;
}

function show(text, pass) {
  let el = document.getElementById('selftest');
  if (!el) {
    el = document.createElement('p');
    el.id = 'selftest';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.className = `sticker selftest ${pass ? 'selftest--pass' : 'selftest--fail'}`;
  el.textContent = text;
}

export async function runSelfTest() {
  show('SELFTEST running...', true);
  const detailedReady = await loadDetailedCountries();

  const checks = [
    ['Hyderabad is IN', () => ccAt(17.385, 78.4867) === 'IN' || ccAt(17.385, 78.4867)],
    ['London is GB', () => ccAt(51.5072, -0.1276) === 'GB' || ccAt(51.5072, -0.1276)],
    ['Sydney is AU', () => ccAt(-33.8688, 151.2093) === 'AU' || ccAt(-33.8688, 151.2093)],
    ['New York is US', () => ccAt(40.7128, -74.006) === 'US' || ccAt(40.7128, -74.006)],
    ['Singapore is SG (detailed map)', () => (detailedReady ? ccAt(1.3521, 103.8198) === 'SG' || ccAt(1.3521, 103.8198) : 'detailed map did not load')],
    ['Pristina is XK', () => ccAt(42.6629, 21.1655) === 'XK' || ccAt(42.6629, 21.1655)],
    ['Mid-Atlantic is open sea', () => countryAt(0, -30) === null || ccAt(0, -30)],
    ['normalize drops http:// streams', () =>
      normalize({ stationuuid: 'selftest', name: 'Plain HTTP', url_resolved: 'http://example.com/stream' }) === null || 'kept it'],
    ['Telugu chip requests language "telugu"', teluguChipRequest],
  ];

  const failures = [];
  for (const [name, fn] of checks) {
    let outcome;
    try {
      outcome = fn();
    } catch (err) {
      outcome = err?.message || 'threw';
    }
    if (outcome !== true) failures.push(`${name} (got ${outcome})`);
  }

  const passed = checks.length - failures.length;
  const summary = failures.length
    ? `SELFTEST FAIL ${passed}/${checks.length}: ${failures.join('; ')}`
    : `SELFTEST PASS ${passed}/${checks.length}`;
  show(summary, !failures.length);
  (failures.length ? console.error : console.log)(summary);
  return { passed, total: checks.length, failures };
}
