// ─── BIRTH MOMENT RESOLUTION (Phase 9 / P7) ──────────────────────────────────
// Parses the operator's free-text birth date and time, resolves the birthplace
// (Open-Meteo geocoding, no key) and converts local time to UTC with the
// historical offset from the IANA time zone database (Intl). Nothing is guessed:
// an unparseable or unresolvable input makes the dependent facts unavailable.

const MONTH_RE = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const US_STATES = { al: 'alabama', ak: 'alaska', az: 'arizona', ar: 'arkansas', ca: 'california', co: 'colorado', ct: 'connecticut', de: 'delaware', dc: 'district of columbia', fl: 'florida', ga: 'georgia', hi: 'hawaii', id: 'idaho', il: 'illinois', in: 'indiana', ia: 'iowa', ks: 'kansas', ky: 'kentucky', la: 'louisiana', me: 'maine', md: 'maryland', ma: 'massachusetts', mi: 'michigan', mn: 'minnesota', ms: 'mississippi', mo: 'missouri', mt: 'montana', ne: 'nebraska', nv: 'nevada', nh: 'new hampshire', nj: 'new jersey', nm: 'new mexico', ny: 'new york', nc: 'north carolina', nd: 'north dakota', oh: 'ohio', ok: 'oklahoma', or: 'oregon', pa: 'pennsylvania', ri: 'rhode island', sc: 'south carolina', sd: 'south dakota', tn: 'tennessee', tx: 'texas', ut: 'utah', vt: 'vermont', va: 'virginia', wa: 'washington', wv: 'west virginia', wi: 'wisconsin', wy: 'wyoming' };

function validDate(year, month, day, interpretation) {
  const t = new Date(Date.UTC(year, month - 1, day));
  if (t.getUTCFullYear() !== year || t.getUTCMonth() !== month - 1 || t.getUTCDate() !== day) return null;
  return { year, month, day, interpretation };
}

export function parseBirthDate(text) {
  const s = String(text || '').trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, '$1');
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return validDate(+m[1], +m[2], +m[3], 'year-month-day');
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return +m[1] > 12 ? validDate(+m[3], +m[2], +m[1], 'day/month/year') : validDate(+m[3], +m[1], +m[2], 'month/day/year (US convention)');
  const month = s.match(MONTH_RE);
  const year = s.match(/\b(\d{4})\b/);
  const day = s.replace(MONTH_RE, ' ').replace(/\b\d{4}\b/, ' ').match(/\b(\d{1,2})\b/);
  if (month && year && day) return validDate(+year[1], MONTHS.indexOf(month[1].slice(0, 3)) + 1, +day[1], 'named month');
  return null;
}

export function parseBirthTime(text) {
  const s = String(text || '').trim().toLowerCase();
  if (!s) return null;
  if (s === 'noon') return { hour: 12, minute: 0 };
  if (s === 'midnight') return { hour: 0, minute: 0 };
  const m = s.match(/^(\d{1,2})(?:[:h.]?(\d{2}))?(?::\d{2})?\s*(a\.?\s?m\.?|p\.?\s?m\.?)?$/);
  if (!m) return null;
  let hour = +m[1];
  const minute = m[2] ? +m[2] : 0;
  const meridiem = m[3]?.[0];
  if (minute > 59 || hour > 23 || (meridiem && (hour < 1 || hour > 12))) return null;
  if (meridiem === 'p' && hour !== 12) hour += 12;
  if (meridiem === 'a' && hour === 12) hour = 0;
  return { hour, minute };
}

export async function geocodePlace(place) {
  const parts = String(place || '').split(',').map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return null;
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(parts[0])}&count=10&language=en&format=json`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`geocoding HTTP ${res.status}`);
  const results = (await res.json()).results || [];
  const qualifiers = parts.slice(1).map((q) => US_STATES[q.toLowerCase()] || q.toLowerCase());
  const matches = (r) => qualifiers.filter((q) => [r.admin1, r.admin2, r.country, r.country_code]
    .some((v) => v && (v.toLowerCase().includes(q) || q.includes(v.toLowerCase())))).length;
  const ranked = results.map((r) => ({ r, s: matches(r) })).sort((a, b) => b.s - a.s || (b.r.population || 0) - (a.r.population || 0));
  const best = ranked[0];
  if (!best || (qualifiers.length && best.s === 0) || !best.r.timezone) return null;
  return {
    place_resolved: [best.r.name, best.r.admin1, best.r.country].filter(Boolean).join(', '),
    latitude: best.r.latitude,
    longitude: best.r.longitude,
    timezone: best.r.timezone,
  };
}

function offsetMinutes(timeZone, utcMs) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const p = Object.fromEntries(f.formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]));
  return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - utcMs) / 60000);
}

export function localToUtc(timeZone, date, time) {
  const naive = Date.UTC(date.year, date.month - 1, date.day, time.hour, time.minute);
  let utcMs = naive - offsetMinutes(timeZone, naive) * 60000;
  utcMs = naive - offsetMinutes(timeZone, utcMs) * 60000; // second pass settles DST edges
  const off = offsetMinutes(timeZone, utcMs);
  const sign = off < 0 ? '-' : '+';
  const abs = Math.abs(off);
  return { utcMs, utcOffset: `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}` };
}