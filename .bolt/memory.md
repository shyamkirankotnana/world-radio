# Project memory

## Product intent & audience

- 3D interactive globe web tool: tap anywhere on Earth to stream live radio stations (global + Indian local-language).
- Gamified "radio passport" tracks visited/listened countries/stations.
- Audience includes users on weak GPUs (Intel laptops, phones), so robust fallbacks matter.
- Deployed at `shyamkotnana.com/tools/world-radio/`.

## Brand personality & voice

- Retro cartoon art style, playful and inviting.
- Sticker-style UI labels (e.g., flat-map mode notice, self-test results).
- UI copy is casual, concise, human.

## Visual design & UX direction

- Globe: cel-shaded land, ink outlines, lagoon-teal sea with halftone dots; 2048px texture on all devices.
- Flat-map fallback mirrors the globe palette: SVG via `d3-geo geoNaturalEarth1`, same land/sea treatment, ink outlines, halftone.
- Pin bounce animation on country tap; radio card opens with station list.
- Flat map interactions: drag pan, +/- zoom buttons (GSAP viewBox tween), pinch-zoom on touch.
- Small sticker notices replace long error messages.
- Icons from `lucide-react`.

## Decisions, constraints & rationale

- **WebGL resilience:** if WebGL unavailable or `webglcontextlost` fires, swap to flat SVG map; `?flat=1` forces it for testing.
- **Globe performance:** 2048px texture (not 4096), `powerPreference: 'default'`, pixel ratio max 2 (1.5 phones), pause rendering on tab-hidden / IntersectionObserver out-of-view, dispose renderer on `pagehide`.
- **Country lookup (`countryAt`):** draw with world-atlas 110m; lazy-load 50m after first paint and use only inside `countryAt()` for small-country precision (Singapore, Bahrain, Malta). Kosovo mapped to `"XK"` (Radio Browser identifier). Nearest-coastline fallback within ~30 km for coastal cities (New York, Manama) that fall outside atlas polygons.
- **Self-test (`?selftest=1`):** runs 9 checks post-load, shows result in sticker `id="selftest"` + console. Includes real chip-click for Telugu (requests language "telugu"), `normalize()` rejects stations whose `url_resolved` starts with `http://`, and geographic lookups for IN/GB/AU/US/SG/XK/null.
- **Share image:** `og:image` and `twitter:image` both point to the user-provided `https://shyamskotnana.com/tools/world-radio/og.png`; no placeholder created.
- **Stack:** React JSX + Tailwind, `@/` path alias to `src/`, Three.js for globe, d3-geo + topojson for maps, GSAP for tweens. No extra UI/theme packages.
- Build must pass at end of each change round.

## Open questions & assumptions

- Flat-map fallback and self-test were not browser-tested in the dev environment; first manual checks recommended with `?selftest=1` then `?flat=1`.
- 50m atlas is assumed sufficient for all small-country taps; additional micro-states may still need future overrides.
- Nearest-coastline 30 km tolerance is a heuristic; may need tuning for edge cases.