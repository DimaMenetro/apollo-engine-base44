import { clock } from './format';
import { flattenSpeech, speechSection } from './speechDigest';
import { combineDecisions, decisionsSection, compactDecisions } from './decisionsDigest';
import { faceSection } from './faceDigest';
import { timelineSection } from './timeline';

// ─── MEDIA DIGEST ────────────────────────────────────────────────────────────
// Turns one source's raw measurements into the text the analysis model reads
// (never raw JSON) plus a compact record stored with the result for audit.

const MARK = { ok: '✓', partial: '◐', skipped: '–', empty: '–', failed: '✗' };
const LABEL = { transcript: 'transcript', speech: 'speech expression', decisions: 'audio decisions', faces: 'facial expression' };

export const channelLine = (channels) => Object.entries(channels)
  .map(([k, c]) => `${LABEL[k]} ${MARK[c.status]}${c.note ? ` (${c.note})` : ''}`)
  .join(' · ');

function timelineSegments(transcript, utterances, durationMs, hasFaces) {
  if (transcript?.segments?.length) {
    return transcript.segments.map((s) => ({ start: s.start, end: s.end, label: `${s.speaker ? `${s.speaker}: ` : ''}"${s.text}"` }));
  }
  if (utterances.length) return utterances.map((u) => ({ ...u, label: '(speech, no transcript)' }));
  if (!hasFaces || durationMs <= 0) return [];
  const width = Math.max(10000, Math.ceil(durationMs / 40));
  return Array.from({ length: Math.ceil(durationMs / width) }, (_, i) => ({ start: i * width, end: Math.min(durationMs, (i + 1) * width), label: '(no speech)' }));
}

export function buildMediaDigest({ name, isVideo, durationMs, transcript, speechParts, faceBatches, sampling, channels, engine }) {
  const { measurements, utterances } = flattenSpeech(speechParts);
  const speech = speechSection(speechParts, transcript?.segments || [], durationMs);
  const decisions = combineDecisions(speechParts, transcript?.segments || []);
  const faces = faceBatches.length ? faceSection(faceBatches, sampling) : null;
  const timeline = timelineSection({ segments: timelineSegments(transcript, utterances, durationMs, !!faces), measurements, faceAt: faces?.faceAt });

  const body = [
    `MEDIA SOURCE: ${name} (${isVideo ? 'video' : 'audio'}, ${clock(durationMs)})`,
    `Channels: ${channelLine(channels)}`,
    transcript?.text ? `TRANSCRIPT: ${transcript.text}` : null,
    decisionsSection(decisions, speechParts.length),
    speechParts.some((p) => p.expression) ? speech.text : null,
    faces?.text,
    timeline,
  ].filter(Boolean).join('\n\n');

  const digest = {
    kind: isVideo ? 'video' : 'audio',
    duration_ms: durationMs,
    channels: Object.fromEntries(Object.entries(channels).map(([k, c]) => [k, c.note ? `${c.status} (${c.note})` : c.status])),
    question_set: decisions?.question_set || null,
    hume_run_ids: [...speechParts.flatMap((p) => [p.expression?.run_id, p.decisions?.run_id]), ...faceBatches.map((b) => b.run_id)].filter(Boolean),
    speakers: transcript?.speakers ?? null,
    browser_engine: engine || null,
    speech_ms: speech.speechMs,
    voice_top: speech.top,
    decisions: compactDecisions(decisions),
    faces: faces?.compact || null,
  };

  return { body, digest };
}