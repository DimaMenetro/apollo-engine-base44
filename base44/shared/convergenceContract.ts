// ─── CONVERGENCE MAP CONTRACT (Phase 9, IP-001 §PHASE 9) ─────────────────────
// The schema IS the contract — never leave a nested section as a bare object.
//
// Verified 2026-12-24:
//   • The historical contract (`items: { type: 'object' }`) makes current models
//     emit `{}` for every entry; promotion then null-fills the declared keys
//     (Caden: 5 + 3 entries, 40 nulls, alignment 72).
//   • Providers accept this schema (required, additionalProperties:false,
//     integer/enum, bounds, maxItems). They enforce structure, enums, integer
//     bounds and max counts — but NOT substance: minLength was met by padding,
//     and "Domain" / "x" / "General" passed. Deterministic validation below is
//     therefore mandatory before persistence and again before promotion.
//   • No minimum item counts in the grammar: forcing 4/2 entries would force
//     fabrication. Fewer entries are legal only with an explicit shortfall basis.
//
// Shared by processDossierJobs (stage 7 + promotion) and exportDSP.

export const CONVERGENCE_CONTRACT_VERSION = 'convergence-contract-v2';
export const CONVERGENCE_TARGET = { min: 4, max: 6 };
export const DIVERGENCE_TARGET = { min: 2, max: 4 };
export const TENSION_VALUES = ['low', 'medium', 'high'];

const text = (minLength) => ({ type: 'string', minLength });

export const CONVERGENCE_MAP_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['convergence_points', 'divergence_points', 'overall_alignment_score', 'convergence_shortfall', 'divergence_shortfall'],
  properties: {
    convergence_points: {
      type: 'array',
      maxItems: CONVERGENCE_TARGET.max,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['domain', 'dsp_evidence', 'esoteric_evidence', 'significance', 'confidence'],
        properties: {
          domain: text(3),
          dsp_evidence: text(40),
          esoteric_evidence: text(40),
          significance: text(40),
          confidence: { type: 'integer', minimum: 0, maximum: 100 },
        },
      },
    },
    divergence_points: {
      type: 'array',
      maxItems: DIVERGENCE_TARGET.max,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['domain', 'dsp_position', 'esoteric_position', 'arbitration', 'tension_value'],
        properties: {
          domain: text(3),
          dsp_position: text(40),
          esoteric_position: text(40),
          arbitration: text(40),
          tension_value: { type: 'string', enum: TENSION_VALUES },
        },
      },
    },
    overall_alignment_score: { type: 'integer', minimum: 0, maximum: 100 },
    convergence_shortfall: { type: 'string' },
    divergence_shortfall: { type: 'string' },
  },
};

const CONVERGENCE_TEXT = ['dsp_evidence', 'esoteric_evidence', 'significance'];
const DIVERGENCE_TEXT = ['dsp_position', 'esoteric_position', 'arbitration'];

// Values that carry no information. Compared after lower-casing and removing
// punctuation, so "Domain", "N/A", "n.a." and "  domain  " all match.
const PLACEHOLDERS = new Set([
  '', 'domain', 'na', 'none', 'null', 'nil', 'undefined', 'tbd', 'todo', 'placeholder', 'unknown',
  'string', 'text', 'value', 'example', 'sample', 'test', 'lorem ipsum', 'general', 'various', 'misc',
  'miscellaneous', 'other', 'not available', 'not applicable', 'not specified', 'no data',
  'dsp evidence', 'esoteric evidence', 'significance', 'dsp position', 'esoteric position', 'arbitration',
  'tension value', 'confidence', 'what the dsp shows', 'what the esp shows', 'what dsp says', 'what esp says',
]);

const STOP = new Set(['the', 'and', 'of', 'to', 'a', 'an', 'in', 'is', 'are', 'that', 'for', 'with', 'as', 'on', 'by',
  'his', 'her', 'their', 'its', 'this', 'these', 'those', 'both', 'from', 'at', 'be', 'or', 'not', 'but', 'into', 'than',
  'which', 'who', 'what', 'when', 'where', 'how', 'it', 'he', 'she', 'they', 'was', 'were', 'has', 'have', 'had']);

const collapse = (s) => s.replace(/\s+/g, ' ').trim();
const normalize = (s) => collapse(s).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
const wordCount = (s) => normalize(s).split(' ').filter(Boolean).length;

export function isPlaceholder(value) {
  if (typeof value !== 'string') return false;
  const n = normalize(value);
  const compact = collapse(value).replace(/\s/g, '');
  return PLACEHOLDERS.has(n) || (compact.length > 0 && /^(.)\1*$/u.test(compact));
}

function checkText(errors, path, value, minChars, minWords) {
  if (value === undefined) return errors.push({ path, reason: 'missing' });
  if (value === null) return errors.push({ path, reason: 'null' });
  if (typeof value !== 'string') return errors.push({ path, reason: `invalid type (${typeof value}); string required` });
  const c = collapse(value);
  if (!c) return errors.push({ path, reason: value.length ? 'whitespace only' : 'blank' });
  if (isPlaceholder(value)) return errors.push({ path, reason: `placeholder value "${c.slice(0, 40)}"` });
  const words = wordCount(value);
  if (c.length < minChars || words < minWords) {
    errors.push({ path, reason: `not substantive (${c.length} chars, ${words} words; at least ${minChars} chars and ${minWords} words required)`, kind: 'substance' });
  }
}

// Error kinds: none = structural (missing, null, type, blank, whitespace,
// placeholder, range, enumeration). 'substance' | 'format' | 'count' |
// 'redundancy' are generation-time requirements: the worker rejects them, but
// display contexts still show older populated maps (with notes) instead of
// hiding real content.

function checkInteger(errors, path, value, min, max) {
  if (value === undefined) return errors.push({ path, reason: 'missing' });
  if (value === null) return errors.push({ path, reason: 'null' });
  if (typeof value !== 'number' || !Number.isFinite(value)) return errors.push({ path, reason: `invalid type (${typeof value}); integer required` });
  if (!Number.isInteger(value)) return errors.push({ path, reason: `not an integer (${value})`, kind: 'format' });
  if (value < min || value > max) errors.push({ path, reason: `out of range (${value}); ${min}–${max} required` });
}

const tokens = (s) => new Set(normalize(s).split(' ').filter((w) => w.length > 2 && !STOP.has(w)));
function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared / (a.size + b.size - shared);
}

// Duplicate / redundancy / double-counting checks within one array.
function checkRedundancy(errors, path, entries, textFields, reuseFields) {
  const usable = entries
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => e && typeof e.domain === 'string' && textFields.every((f) => typeof e[f] === 'string'));
  for (let x = 0; x < usable.length; x++) {
    for (let y = x + 1; y < usable.length; y++) {
      const a = usable[x], b = usable[y];
      if (normalize(a.e.domain) && normalize(a.e.domain) === normalize(b.e.domain)) {
        errors.push({ path: `${path}[${b.i}].domain`, reason: `duplicates the domain of ${path}[${a.i}]`, kind: 'redundancy' });
        continue;
      }
      const whole = jaccard(tokens([a.e.domain, ...textFields.map((f) => a.e[f])].join(' ')), tokens([b.e.domain, ...textFields.map((f) => b.e[f])].join(' ')));
      if (whole >= 0.8) {
        errors.push({ path: `${path}[${b.i}]`, reason: `substantively redundant with ${path}[${a.i}] (token overlap ${whole.toFixed(2)})`, kind: 'redundancy' });
        continue;
      }
      for (const f of reuseFields) {
        const o = jaccard(tokens(a.e[f]), tokens(b.e[f]));
        if (o >= 0.85) errors.push({ path: `${path}[${b.i}].${f}`, reason: `reuses the observation cited in ${path}[${a.i}].${f} (overlap ${o.toFixed(2)}); one observation cannot corroborate twice`, kind: 'redundancy' });
      }
    }
  }
}

function checkCount(errors, shortfalls, path, list, target, shortfallKey, shortfallValue) {
  if (list === undefined) return errors.push({ path, reason: 'missing' });
  if (list === null) return errors.push({ path, reason: 'null' });
  if (!Array.isArray(list)) return errors.push({ path, reason: `invalid type (${typeof list}); array required` });
  if (list.length > target.max) errors.push({ path, reason: `unsupported count ${list.length}; at most ${target.max}`, kind: 'count' });
  if (list.length < target.min) {
    const before = errors.length;
    checkText(errors, `convergence_map.${shortfallKey}`, shortfallValue, 60, 10);
    if (errors.length > before) {
      errors[errors.length - 1].reason += ` — required because only ${list.length} of ${target.min}–${target.max} entries were provided`;
      errors[errors.length - 1].kind = 'count';
    } else {
      shortfalls.push({ path, provided: list.length, target: `${target.min}–${target.max}`, basis: collapse(shortfallValue) });
    }
  }
}

// Returns { ok, errors: [{path, reason}], shortfalls, counts }. Never mutates.
export function validateConvergenceMap(map) {
  const errors = [];
  const shortfalls = [];
  if (map === undefined) return { ok: false, errors: [{ path: 'convergence_map', reason: 'missing' }], shortfalls, counts: null };
  if (map === null || typeof map !== 'object' || Array.isArray(map)) {
    return { ok: false, errors: [{ path: 'convergence_map', reason: map === null ? 'null' : 'invalid type; object required' }], shortfalls, counts: null };
  }

  const cp = map.convergence_points;
  const dp = map.divergence_points;
  checkCount(errors, shortfalls, 'convergence_map.convergence_points', cp, CONVERGENCE_TARGET, 'convergence_shortfall', map.convergence_shortfall);
  checkCount(errors, shortfalls, 'convergence_map.divergence_points', dp, DIVERGENCE_TARGET, 'divergence_shortfall', map.divergence_shortfall);

  (Array.isArray(cp) ? cp : []).forEach((p, i) => {
    const base = `convergence_map.convergence_points[${i}]`;
    if (!p || typeof p !== 'object' || Array.isArray(p)) return errors.push({ path: base, reason: 'invalid entry; object required' });
    checkText(errors, `${base}.domain`, p.domain, 3, 1);
    CONVERGENCE_TEXT.forEach((f) => checkText(errors, `${base}.${f}`, p[f], 40, 8));
    checkInteger(errors, `${base}.confidence`, p.confidence, 0, 100);
  });
  (Array.isArray(dp) ? dp : []).forEach((p, i) => {
    const base = `convergence_map.divergence_points[${i}]`;
    if (!p || typeof p !== 'object' || Array.isArray(p)) return errors.push({ path: base, reason: 'invalid entry; object required' });
    checkText(errors, `${base}.domain`, p.domain, 3, 1);
    DIVERGENCE_TEXT.forEach((f) => checkText(errors, `${base}.${f}`, p[f], 40, 8));
    if (p.tension_value === undefined) errors.push({ path: `${base}.tension_value`, reason: 'missing' });
    else if (p.tension_value === null) errors.push({ path: `${base}.tension_value`, reason: 'null' });
    else if (!TENSION_VALUES.includes(p.tension_value)) errors.push({ path: `${base}.tension_value`, reason: `invalid enumeration ${JSON.stringify(p.tension_value)}; one of ${TENSION_VALUES.join(', ')} required` });
  });

  // A legitimate 0 is preserved; a missing score is never manufactured.
  checkInteger(errors, 'convergence_map.overall_alignment_score', map.overall_alignment_score, 0, 100);

  if (Array.isArray(cp)) checkRedundancy(errors, 'convergence_map.convergence_points', cp, CONVERGENCE_TEXT, ['dsp_evidence', 'esoteric_evidence']);
  if (Array.isArray(dp)) checkRedundancy(errors, 'convergence_map.divergence_points', dp, DIVERGENCE_TEXT, []);

  return {
    ok: errors.length === 0,
    errors,
    shortfalls,
    counts: { convergence: Array.isArray(cp) ? cp.length : null, divergence: Array.isArray(dp) ? dp.length : null },
  };
}

// Shortfall bases apply only below target; above it they are cleared so the
// stored record never carries a contradictory note.
export function finalizeConvergenceMap(map) {
  return {
    ...map,
    convergence_shortfall: map.convergence_points.length < CONVERGENCE_TARGET.min ? collapse(map.convergence_shortfall) : '',
    divergence_shortfall: map.divergence_points.length < DIVERGENCE_TARGET.min ? collapse(map.divergence_shortfall) : '',
  };
}

// Display contexts (PDF export; mirrored in src/lib/convergenceMapStatus.js)
// refuse a map whose entries are hollow, placeholder or invalid, or that matches
// the manufactured empty fallback ({[], [], 0} with no recorded basis).
export function displayBlockingErrors(map, result = validateConvergenceMap(map)) {
  const blocking = result.errors.filter((e) => !e.kind);
  const cp = map?.convergence_points;
  const dp = map?.divergence_points;
  const hasBasis = [map?.convergence_shortfall, map?.divergence_shortfall].some((s) => typeof s === 'string' && s.trim());
  if (Array.isArray(cp) && Array.isArray(dp) && !cp.length && !dp.length && !hasBasis) {
    blocking.push({ path: 'convergence_map', reason: 'no convergence or divergence entries and no recorded shortfall basis' });
  }
  return blocking;
}

// Generic substance checks reused by the dossier narrative stages.
export function validateText(path, value, minChars, minWords) {
  const errors = [];
  checkText(errors, path, value, minChars, minWords);
  return errors;
}

export function validateInteger(path, value, min, max) {
  const errors = [];
  checkInteger(errors, path, value, min, max);
  return errors;
}

export function describeErrors(errors, limit = 8) {
  const shown = errors.slice(0, limit).map((e) => `${e.path}: ${e.reason}`).join('; ');
  return errors.length > limit ? `${shown}; … ${errors.length - limit} more` : shown;
}