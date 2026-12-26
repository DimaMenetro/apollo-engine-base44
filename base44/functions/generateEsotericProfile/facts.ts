import { natalPositions, position } from './astronomy.ts';
import { numerology } from './numerology.ts';
import { parseBirthDate, parseBirthTime, geocodePlace, localToUtc } from './birthMoment.ts';

// ─── COMPUTED FACTS (Phase 9 / P7) ───────────────────────────────────────────
// Computed ONCE per execution and injected identically into all four calls.
// Other bodies, house cusps beyond the angles, transits and progressions stay
// model estimates and must be labelled approximate.

export const GENERATOR_VERSION = 'esp-generator-v3'; // v3: SME validation assessed against the generated reading

const METHOD = 'Tropical zodiac; apparent geocentric longitudes (Meeus, Astronomical Algorithms: Sun ch. 25, Moon ch. 47); Ascendant and Midheaven from apparent sidereal time and true obliquity; birthplace via Open-Meteo geocoding; historical UTC offset from the IANA time zone database; Pythagorean numerology with master numbers 11/22/33 (Y as consonant).';

const pad = (n) => String(n).padStart(2, '0');

export async function computeFacts(inputs, now) {
  const unavailable = [];
  const birth = parseBirthDate(inputs.date_of_birth);
  const time = parseBirthTime(inputs.time_of_birth);
  if (!birth) unavailable.push(`date of birth "${inputs.date_of_birth}" could not be parsed — Sun, Moon, Life Path and Personal Year unavailable`);
  if (inputs.time_of_birth && !time) unavailable.push(`time of birth "${inputs.time_of_birth}" could not be parsed`);

  let place = null;
  try { place = await geocodePlace(inputs.place_of_birth); } catch (e) { unavailable.push(`birthplace lookup failed (${e.message})`); }
  if (!place) unavailable.push(`birthplace "${inputs.place_of_birth}" could not be resolved unambiguously — Moon degree, Ascendant and Midheaven unavailable`);

  const facts = { method: METHOD, numerology: numerology(inputs.full_birth_name, birth, now.getUTCFullYear()), unavailable };
  if (birth && place) {
    const t = time || { hour: 12, minute: 0 };
    const { utcMs, utcOffset } = localToUtc(place.timezone, birth, t);
    facts.birth = {
      ...place, utc_offset: utcOffset,
      local_datetime: `${birth.year}-${pad(birth.month)}-${pad(birth.day)}T${pad(t.hour)}:${pad(t.minute)}${time ? '' : ' (time unknown; local noon used for the Sun only)'}`,
      utc_datetime: new Date(utcMs).toISOString(),
    };
    const p = natalPositions(utcMs, place.latitude, place.longitude);
    facts.sun = position(p.sun);
    if (time) {
      facts.moon = position(p.moon);
      facts.ascendant = position(p.ascendant);
      facts.midheaven = position(p.midheaven);
    } else {
      facts.moon = moonRange(place.timezone, birth);
      unavailable.push('no birth time — Ascendant and Midheaven unavailable; Moon given as its range over the birth day');
    }
  } else if (birth) {
    facts.sun = position(natalPositions(Date.UTC(birth.year, birth.month - 1, birth.day, 12)).sun);
    facts.sun.formatted += ' (±0.5°: birthplace unresolved, UTC noon used)';
  }
  if (birth) facts.numerology.worksheet = `Date read as ${birth.year}-${pad(birth.month)}-${pad(birth.day)} (${birth.interpretation}). ${facts.numerology.worksheet}`;
  return facts;
}

function moonRange(timeZone, birth) {
  const start = position(natalPositions(localToUtc(timeZone, birth, { hour: 0, minute: 0 }).utcMs).moon);
  const end = position(natalPositions(localToUtc(timeZone, birth, { hour: 23, minute: 59 }).utcMs).moon);
  const same = start.sign === end.sign;
  return { sign: same ? start.sign : undefined, formatted: `${start.formatted} – ${end.formatted} (birth time unknown${same ? '' : '; sign undetermined'})` };
}

export function factsPromptBlock(f) {
  const lines = ['DETERMINISTIC FACTS (computed once by Apollo — authoritative: restate exactly, never recalculate, never contradict):'];
  if (f.birth) lines.push(`- Birth moment: ${f.birth.local_datetime} ${f.birth.timezone} (UTC${f.birth.utc_offset}) = ${f.birth.utc_datetime}; birthplace resolved as ${f.birth.place_resolved} (${f.birth.latitude}, ${f.birth.longitude})`);
  for (const [label, key] of [['Sun', 'sun'], ['Moon', 'moon'], ['Ascendant', 'ascendant'], ['Midheaven', 'midheaven']]) {
    if (f[key]?.formatted) lines.push(`- ${label}: ${f[key].formatted}`);
  }
  const n = f.numerology || {};
  const nums = [['Life Path', n.life_path], ['Expression', n.expression], ['Soul Urge', n.soul_urge], [`Personal Year ${n.personal_year_for}`, n.personal_year]].filter(([, v]) => v != null);
  if (nums.length) lines.push(`- ${nums.map(([k, v]) => `${k} ${v}`).join(' · ')}`, `- Worksheet: ${n.worksheet}`);
  if (f.unavailable.length) lines.push(`- UNAVAILABLE (say so explicitly; do not invent values): ${f.unavailable.join('; ')}`);
  lines.push('All other placements (Mercury through Pluto, nodes, house cusps other than the Ascendant and Midheaven) and every transit or progression are model estimates: label each one approximate.');
  return lines.join('\n');
}