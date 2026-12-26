// ─── CP-012 §4.20 SME VALIDATION — how a stored label is read ───────────────
// Shared by generateEsotericProfile, processDossierJobs and exportDSP; mirrored
// for the browser in src/lib/espValidation.js.
//
// A label is an assessment only when it carries the question set that judged
// the generated reading. From 2026-03-23 until the 2026-12-26 correction the
// label came from a generation call that ran in parallel with the reading and
// never saw it (the same blind call passed every criterion before Phase 9 and
// failed them after), so a label without a question set is reported as
// NOT ASSESSED, never as a verdict in either direction.

export const SME_CRITERIA = [
  ['astrology_governed_timing', 'Astrology Governed Timing'],
  ['numerology_governed_structure', 'Numerology Governed Structure'],
  ['emotional_depth_prioritized', 'Emotional Depth Prioritized'],
  ['practical_translation_achieved', 'Practical Translation Achieved'],
  ['generic_horoscope_drift_avoided', 'Generic Horoscope Drift Avoided'],
];

export const NOT_ASSESSED = 'NOT ASSESSED';
export const NOT_ASSESSED_NOTE = 'the stored label was recorded by a generation call that never saw this reading, so it carries no information about the reading';

export const isSmeAssessed = (v) => typeof v?.question_set === 'string' && v.question_set.length > 0;
export const smeStatusLabel = (esp) => (isSmeAssessed(esp?.sme_validation) ? esp.execution_status : NOT_ASSESSED);