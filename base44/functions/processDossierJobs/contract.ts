import {
  validateConvergenceMap, validateText, validateInteger, describeErrors,
} from '../../shared/convergenceContract.ts';

// ─── DOSSIER STAGE CONTRACT (Phase 9) ────────────────────────────────────────
// A successful API response alone never advances a stage: every stage output is
// validated before it is written to the draft, and the complete draft is
// validated again before atomic promotion.

export const CONTRACT_VERSION = 'dossier-contract-v2';

// retryable=false → the stage fails immediately instead of consuming retries
// (source revision changed, draft belongs to another job, input missing).
export class StageError extends Error {
  constructor(message, retryable = true) {
    super(message);
    this.retryable = retryable;
  }
}

export const NARRATIVE_SECTIONS = [
  ['unified_identity_portrait', 'UNIFIED IDENTITY PORTRAIT'],
  ['psychodynamic_architecture', 'PSYCHODYNAMIC ARCHITECTURE'],
  ['personality_archetypal_resonance', 'PERSONALITY & ARCHETYPAL RESONANCE'],
  ['behavioral_topology', 'BEHAVIORAL TOPOLOGY'],
  ['predictive_convergence_model', 'PREDICTIVE CONVERGENCE MODEL'],
  ['core_drivers_shadow', 'CORE DRIVERS & SHADOW MATERIAL'],
];

// Minimums sit far below the requested lengths (3–6 dense paragraphs ≈ 5–9k
// chars); they reject empty, placeholder and truncated outputs, not style.
const LIMITS = {
  section: [800, 120],
  final_unified_assessment: [1200, 180],
  synthesis_methodology_note: [120, 18],
};

// Every stage schema: all properties required, nothing undeclared.
export function stageSchema(properties) {
  return { type: 'object', additionalProperties: false, required: Object.keys(properties), properties };
}

export function narrativeProperty(field) {
  const [min] = LIMITS[field] || LIMITS.section;
  return { [field]: { type: 'string', minLength: min } };
}

export function validateNarrative(field, value) {
  const [min, words] = LIMITS[field] || LIMITS.section;
  return validateText(field, value, min, words);
}

export function validateConfidence(value) {
  return validateInteger('synthesis_confidence', value, 0, 100);
}

// Throws a retryable StageError naming the stage, field paths and reasons.
export function assertValid(stage, errors) {
  if (errors.length) {
    console.warn(`[stage: ${stage}] contract validation failed: ${errors.length} issue(s) — ${errors.map((e) => e.path).slice(0, 12).join(', ')}`);
    throw new StageError(`contract validation failed (${errors.length} issue${errors.length > 1 ? 's' : ''}): ${describeErrors(errors)}`);
  }
}

// Stages 8–9 depend on the completed sections and the validated map. If the
// draft does not hold them, a retry cannot help — fail with the exact gap.
export function assertDependencies(stage, draft, { needFinal = false } = {}) {
  const errors = [];
  for (const [key] of NARRATIVE_SECTIONS) errors.push(...validateNarrative(key, draft[key]));
  errors.push(...validateConvergenceMap(draft.convergence_map).errors);
  if (needFinal) errors.push(...validateNarrative('final_unified_assessment', draft.final_unified_assessment));
  if (errors.length) {
    throw new StageError(`required inputs from earlier stages are missing or invalid in the draft: ${describeErrors(errors)}`, false);
  }
}

// Complete-draft validation immediately before promotion.
export function validateForPromotion(dossier) {
  const errors = [];
  for (const [key] of NARRATIVE_SECTIONS) errors.push(...validateNarrative(key, dossier[key]));
  errors.push(...validateConvergenceMap(dossier.convergence_map).errors);
  errors.push(...validateNarrative('final_unified_assessment', dossier.final_unified_assessment));
  errors.push(...validateConfidence(dossier.synthesis_confidence));
  errors.push(...validateNarrative('synthesis_methodology_note', dossier.synthesis_methodology_note));
  return errors;
}