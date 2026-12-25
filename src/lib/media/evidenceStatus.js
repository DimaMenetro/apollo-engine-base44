// ─── MEDIA EVIDENCE ACCOUNTING (Phase 9 / P8) ────────────────────────────────
// Keeps four things separate that a single `confidence` used to blur:
//   processing success   → evidence_coverage dispositions (unchanged)
//   measurement status   → evidence_status + measurement_availability
//   subject attribution  → subject_attribution
//   substantive finding  → confidence (null when nothing was measurable; the
//                          model's certainty about the absence moves to
//                          absence_confidence and can never raise DSP
//                          confidence or trigger a conflict flag)
// MIRRORED by affectiveStatus() in base44/functions/processDossierJobs/context.ts.

const mediaRecords = (result) => (result?.evidence_coverage?.source_dispositions || [])
  .filter((d) => d.kind === 'media' && d.measurements);

export function measurementAvailability(result) {
  const media = mediaRecords(result);
  return {
    media_sources: media.length,
    voice_measured: media.filter((d) => (d.measurements.speech_ms || 0) > 0).length,
    faces_measured: media.filter((d) => (d.measurements.faces || []).length > 0).length,
    decisions_answered: media.filter((d) => d.measurements.decisions && Object.keys(d.measurements.decisions).length > 0).length,
    transcripts: media.filter((d) => /^ok/.test(d.measurements.channels?.transcript || '')).length,
  };
}

// 'measured' | 'transcript_only' | 'no_measurable_signal' | null (no media records)
export function evidenceStatus(result) {
  if (result?.evidence_status) return result.evidence_status;
  const a = measurementAvailability(result);
  if (!a.media_sources) return null;
  if (a.voice_measured || a.faces_measured || a.decisions_answered) return 'measured';
  return a.transcripts ? 'transcript_only' : 'no_measurable_signal';
}

export function subjectAttribution(result) {
  const media = mediaRecords(result);
  const multi = media.filter((d) => (d.measurements.speakers || 0) > 1).length;
  const single = media.filter((d) => d.measurements.speakers === 1).length;
  return {
    status: multi ? 'requires_identification' : single ? 'single_voice' : 'no_voice',
    multi_speaker_sources: multi,
    note: multi ? 'Several voices are present: signals belong to the subject only where the analysis identified which speaker is the subject.' : null,
  };
}

export function annotateMediaResult(result) {
  if (!result || !mediaRecords(result).length) return result;
  const status = evidenceStatus(result);
  const out = { ...result, evidence_status: status, measurement_availability: measurementAvailability(result), subject_attribution: subjectAttribution(result) };
  if (status === 'no_measurable_signal' && typeof result.confidence === 'number') {
    out.absence_confidence = result.confidence;
    out.confidence = null;
  }
  return out;
}

// What the DSP generator reads. Older stored results are annotated on the fly.
export function dspContextView(results) {
  return Object.fromEntries(Object.entries(results || {}).filter(([, v]) => v != null).map(([key, value]) => {
    const r = annotateMediaResult(value);
    if (r.evidence_status !== 'no_measurable_signal') return [key, r];
    return [key, { ...r, evidence_note: 'NO MEASURABLE SIGNAL: this module contributes no psychological evidence. absence_confidence is certainty that nothing was measurable, not confidence in any finding about the subject, and must not raise DSP confidence.' }];
  }));
}