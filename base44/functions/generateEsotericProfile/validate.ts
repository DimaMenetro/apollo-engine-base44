import { validateText } from '../../shared/convergenceContract.ts';

// ─── ESP OUTPUT CONTRACT (Phase 9 / P7) ──────────────────────────────────────
// The four generation schemas are fully required; outputs are still validated
// deterministically before anything is persisted (structured output enforces
// shape, not substance). Minimums sit far below the requested lengths.

const NARRATIVE = ['inquiry_frame', 'astrological_interpretation', 'numerological_interpretation', 'unified_emotional_synthesis', 'threshold_assessment', 'strategic_translation'];
const CHECKS = ['astrology_governed_timing', 'numerology_governed_structure', 'emotional_depth_prioritized', 'practical_translation_achieved', 'generic_horoscope_drift_avoided'];
export const EXECUTION_STATUSES = ['COMPLIANT', 'NONCOMPLIANT'];

export function validateGeneratedProfile(profile) {
  const errors = NARRATIVE.flatMap((k) => validateText(k, profile[k], 300, 45));
  errors.push(...validateText('limitation_statement', profile.limitation_statement, 120, 18));
  const sme = profile.sme_validation;
  if (!sme || typeof sme !== 'object') {
    errors.push({ path: 'sme_validation', reason: sme === null ? 'null' : 'missing' });
    return errors;
  }
  for (const k of CHECKS) if (typeof sme[k] !== 'boolean') errors.push({ path: `sme_validation.${k}`, reason: 'boolean required' });
  if (!EXECUTION_STATUSES.includes(sme.execution_status)) {
    errors.push({ path: 'sme_validation.execution_status', reason: `invalid enumeration ${JSON.stringify(sme.execution_status)}` });
  }
  return errors;
}