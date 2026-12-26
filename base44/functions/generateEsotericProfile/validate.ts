import { validateText } from '../../shared/convergenceContract.ts';

// ─── ESP OUTPUT CONTRACT (Phase 9 / P7) ──────────────────────────────────────
// The four generation schemas are fully required; outputs are still validated
// deterministically before anything is persisted (structured output enforces
// shape, not substance). Minimums sit far below the requested lengths.

const NARRATIVE = ['inquiry_frame', 'astrological_interpretation', 'numerological_interpretation', 'unified_emotional_synthesis', 'threshold_assessment', 'strategic_translation'];
// The SME validation is not generated: it is assessed after generation, on the
// reading itself (sme.ts).
export function validateGeneratedProfile(profile) {
  const errors = NARRATIVE.flatMap((k) => validateText(k, profile[k], 300, 45));
  errors.push(...validateText('limitation_statement', profile.limitation_statement, 120, 18));
  return errors;
}