// ─── NATAL ASTRONOMY (Phase 9 / P7) ──────────────────────────────────────────
// Deterministic tropical positions so the four ESP generation calls can no
// longer recompute — and contradict — the natal facts (Caden, F9: Moon in
// Pisces vs Aries, Ascendant 24°22′ vs 18°, from parallel LLM recomputation).
//   • Sun: Meeus, Astronomical Algorithms (2nd ed.), ch. 25 (≈0.01°).
//   • Moon: Meeus ch. 47, periodic terms of Table 47.A (≈0.003°).
//   • Ascendant / Midheaven: apparent sidereal time (ch. 12) and true
//     obliquity (ch. 22). Geocentric apparent longitudes; ΔT per Espenak–Meeus.

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
export const norm = (d) => ((d % 360) + 360) % 360;
export const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];

// Sign from the exact longitude; degrees and minutes truncated (no rollover).
export function position(longitude) {
  const l = norm(longitude);
  const within = l % 30;
  const d = Math.floor(within);
  const m = Math.floor((within - d) * 60);
  const sign = SIGNS[Math.floor(l / 30)];
  return { longitude: Math.round(l * 10000) / 10000, sign, formatted: `${sign} ${d}°${String(m).padStart(2, '0')}′` };
}

export function deltaTSeconds(year) {
  if (year >= 2005) { const t = year - 2000; return 62.92 + 0.32217 * t + 0.005589 * t * t; }
  if (year >= 1986) { const t = year - 2000; return 63.86 + 0.3345 * t - 0.060374 * t ** 2 + 0.0017275 * t ** 3 + 0.000651814 * t ** 4 + 0.00002373599 * t ** 5; }
  if (year >= 1961) { const t = year - 1975; return 45.45 + 1.067 * t - t * t / 260 - t ** 3 / 718; }
  if (year >= 1941) { const t = year - 1950; return 29.07 + 0.407 * t - t * t / 233 + t ** 3 / 2547; }
  if (year >= 1920) { const t = year - 1920; return 21.2 + 0.84493 * t - 0.0761 * t * t + 0.0020936 * t ** 3; }
  return 20;
}

export const julianDayUT = (utcMs) => utcMs / 86400000 + 2440587.5;
const centuriesTT = (jdUT, year) => (jdUT + deltaTSeconds(year) / 86400 - 2451545.0) / 36525;

function nutation(T) {
  const om = rad(125.04452 - 1934.136261 * T);
  const L = rad(280.4665 + 36000.7698 * T);
  const Lp = rad(218.3165 + 481267.8813 * T);
  return {
    dpsi: (-17.2 * Math.sin(om) - 1.32 * Math.sin(2 * L) - 0.23 * Math.sin(2 * Lp) + 0.21 * Math.sin(2 * om)) / 3600,
    deps: (9.2 * Math.cos(om) + 0.57 * Math.cos(2 * L) + 0.1 * Math.cos(2 * Lp) - 0.09 * Math.cos(2 * om)) / 3600,
  };
}

const meanObliquity = (T) => 23 + 26 / 60 + 21.448 / 3600 - (46.815 * T + 0.00059 * T * T - 0.001813 * T ** 3) / 3600;

export function sunLongitude(T) {
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = rad(357.52911 + 35999.05029 * T - 0.0001537 * T * T);
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M) + (0.019993 - 0.000101 * T) * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M);
  return norm(L0 + C - 0.00569 - 0.00478 * Math.sin(rad(125.04 - 1934.136 * T)));
}

// Table 47.A: multiples of D, M, M′, F and the Σl coefficient (1e-6 degree).
const MOON_TERMS = [
  [0, 0, 1, 0, 6288774], [2, 0, -1, 0, 1274027], [2, 0, 0, 0, 658314], [0, 0, 2, 0, 213618], [0, 1, 0, 0, -185116],
  [0, 0, 0, 2, -114332], [2, 0, -2, 0, 58793], [2, -1, -1, 0, 57066], [2, 0, 1, 0, 53322], [2, -1, 0, 0, 45758],
  [0, 1, -1, 0, -40923], [1, 0, 0, 0, -34720], [0, 1, 1, 0, -30383], [2, 0, 0, -2, 15327], [0, 0, 1, 2, -12528],
  [0, 0, 1, -2, 10980], [4, 0, -1, 0, 10675], [0, 0, 3, 0, 10034], [4, 0, -2, 0, 8548], [2, 1, -1, 0, -7888],
  [2, 1, 0, 0, -6766], [1, 0, -1, 0, -5163], [1, 1, 0, 0, 4987], [2, -1, 1, 0, 4036], [2, 0, 2, 0, 3994],
  [4, 0, 0, 0, 3861], [2, 0, -3, 0, 3665], [0, 1, -2, 0, -2689], [2, 0, -1, 2, -2602], [2, -1, -2, 0, 2390],
  [1, 0, 1, 0, -2348], [2, -2, 0, 0, 2236], [0, 1, 2, 0, -2120], [0, 2, 0, 0, -2069], [2, -2, -1, 0, 2048],
  [2, 0, 1, -2, -1773], [2, 0, 0, 2, -1595], [4, -1, -1, 0, 1215], [0, 0, 2, 2, -1110], [3, 0, -1, 0, -892],
  [2, 1, 1, 0, -810], [4, -1, -2, 0, 759], [0, 2, -1, 0, -713], [2, 2, -1, 0, -700], [2, 1, -2, 0, 691],
  [2, -1, 0, -2, 596], [4, 0, 1, 0, 549], [0, 0, 4, 0, 537], [4, -1, 0, 0, 520], [1, 0, -2, 0, -487],
  [2, 1, 0, -2, -399], [0, 0, 2, -2, -381], [1, 1, 1, 0, 351], [3, 0, -2, 0, -340], [4, 0, -3, 0, 330],
  [2, -1, 2, 0, 327], [0, 2, 1, 0, -323], [1, 1, -1, 0, 299], [2, 0, 3, 0, 294],
];

export function moonGeometricLongitude(T) {
  const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T ** 2 + T ** 3 / 538841 - T ** 4 / 65194000;
  const D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T ** 2 + T ** 3 / 545868 - T ** 4 / 113065000;
  const M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T ** 2 + T ** 3 / 24490000;
  const Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T ** 2 + T ** 3 / 69699 - T ** 4 / 14712000;
  const F = 93.272095 + 483202.0175233 * T - 0.0036539 * T ** 2 - T ** 3 / 3526000 + T ** 4 / 863310000;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  let sum = 0;
  for (const [d, m, mp, f, c] of MOON_TERMS) {
    const e = Math.abs(m) === 1 ? E : Math.abs(m) === 2 ? E * E : 1;
    sum += c * e * Math.sin(rad(d * D + m * M + mp * Mp + f * F));
  }
  sum += 3958 * Math.sin(rad(119.75 + 131.849 * T)) + 1962 * Math.sin(rad(Lp - F)) + 318 * Math.sin(rad(53.09 + 479264.29 * T));
  return { longitude: norm(Lp + sum / 1e6), sumL: sum };
}

// Apparent geocentric longitudes (and angles when a birthplace is known).
export function natalPositions(utcMs, latitude, longitudeEast) {
  const year = new Date(utcMs).getUTCFullYear();
  const jd = julianDayUT(utcMs);
  const T = centuriesTT(jd, year);
  const { dpsi, deps } = nutation(T);
  const out = {
    sun: sunLongitude(T),
    moon: norm(moonGeometricLongitude(T).longitude + dpsi),
  };
  if (Number.isFinite(latitude) && Number.isFinite(longitudeEast)) {
    const t = (jd - 2451545.0) / 36525;
    const eps = rad(meanObliquity(T) + deps);
    const gast = 280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * t * t - t ** 3 / 38710000 + dpsi * Math.cos(eps);
    const lst = rad(norm(gast + longitudeEast));
    const phi = rad(latitude);
    out.midheaven = norm(deg(Math.atan2(Math.sin(lst), Math.cos(lst) * Math.cos(eps))));
    out.ascendant = norm(deg(Math.atan2(Math.cos(lst), -(Math.sin(lst) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps)))));
  }
  return out;
}