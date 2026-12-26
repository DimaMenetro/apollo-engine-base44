// Mirrors base44/shared/smeValidation.ts (the browser cannot import base44/).
// A CP-012 §4.20 label is an assessment only when it carries the question set
// that judged the generated reading. Labels recorded before the 2026-12-26
// correction came from a step that never saw the reading, so they are shown as
// not assessed rather than as a verdict.

export const NOT_ASSESSED = 'NOT ASSESSED';

export const isSmeAssessed = (v) => typeof v?.question_set === 'string' && v.question_set.length > 0;

export const smeStatusLabel = (profile) => (isSmeAssessed(profile?.sme_validation) ? profile.execution_status : NOT_ASSESSED);