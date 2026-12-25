// ─── CONVERGENCE MAP DISPLAY CHECK (Phase 9) ────────────────────────────────
// The authoritative validator is base44/shared/convergenceContract.ts (worker
// stage 7 + promotion). Dossiers promoted before that contract can hold hollow
// entries (Caden: 5 + 3 entries, 40 nulls, score 72) or the manufactured
// {[], [], 0} fallback (Kenneth Espree). This check stops the UI from rendering
// such records as findings. Placeholder list mirrors the server validator.

const PLACEHOLDERS = new Set([
  '', 'domain', 'na', 'none', 'null', 'nil', 'undefined', 'tbd', 'todo', 'placeholder', 'unknown',
  'string', 'text', 'value', 'example', 'sample', 'test', 'lorem ipsum', 'general', 'various', 'misc',
  'miscellaneous', 'other', 'not available', 'not applicable', 'not specified', 'no data',
  'dsp evidence', 'esoteric evidence', 'significance', 'dsp position', 'esoteric position', 'arbitration',
  'tension value', 'confidence', 'what the dsp shows', 'what the esp shows', 'what dsp says', 'what esp says',
]);
const TENSIONS = ['low', 'medium', 'high'];
const CONVERGENCE_FIELDS = ['domain', 'dsp_evidence', 'esoteric_evidence', 'significance'];
const DIVERGENCE_FIELDS = ['domain', 'dsp_position', 'esoteric_position', 'arbitration'];

const normalize = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
const repeatedChar = (v) => { const c = v.replace(/\s/g, ''); return c.length > 0 && /^(.)\1*$/u.test(c); };
const isHollow = (v) => typeof v !== 'string' || PLACEHOLDERS.has(normalize(v)) || repeatedChar(v);
export const isScore = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100;

// → { state: 'valid' | 'invalid', problems: string[], notes: string[] }
export function convergenceMapStatus(map) {
  if (!map || typeof map !== 'object') return { state: 'invalid', problems: ['the convergence map is missing'], notes: [] };
  const problems = [];
  const notes = [];
  const cp = Array.isArray(map.convergence_points) ? map.convergence_points : null;
  const dp = Array.isArray(map.divergence_points) ? map.divergence_points : null;
  if (!cp) problems.push('convergence points are missing');
  if (!dp) problems.push('divergence points are missing');

  let hollow = 0;
  let total = 0;
  (cp || []).forEach((p) => {
    CONVERGENCE_FIELDS.forEach((f) => { total++; if (isHollow(p?.[f])) hollow++; });
    total++; if (!isScore(p?.confidence)) hollow++;
  });
  (dp || []).forEach((p) => {
    DIVERGENCE_FIELDS.forEach((f) => { total++; if (isHollow(p?.[f])) hollow++; });
    total++; if (!TENSIONS.includes(p?.tension_value)) hollow++;
  });
  if (hollow) problems.push(`${hollow} of ${total} entry values are empty, placeholder or invalid`);
  if (!isScore(map.overall_alignment_score)) problems.push('the overall alignment score is missing or invalid');

  const convergenceBasis = typeof map.convergence_shortfall === 'string' && map.convergence_shortfall.trim();
  const divergenceBasis = typeof map.divergence_shortfall === 'string' && map.divergence_shortfall.trim();
  if (cp && dp && !cp.length && !dp.length && !convergenceBasis && !divergenceBasis) {
    problems.push('no convergence or divergence entries and no recorded shortfall basis');
  }
  if (cp && cp.length < 4 && !convergenceBasis && cp.length) notes.push(`${cp.length} convergence point${cp.length > 1 ? 's' : ''} (target 4–6); this dossier predates recorded shortfall bases`);
  if (dp && dp.length < 2 && !divergenceBasis && dp.length) notes.push(`${dp.length} divergence point (target 2–4); this dossier predates recorded shortfall bases`);

  return { state: problems.length ? 'invalid' : 'valid', problems, notes };
}