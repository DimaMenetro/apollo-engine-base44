import { clock, num, pct } from './format';

// ─── SPEECH EXPRESSION DIGEST ────────────────────────────────────────────────
// Deterministic aggregation of Hume speech measurements across ≤ 5-min parts.
// Hume semantics: a score is how strongly the VOICE conveys an expression to
// listeners (not felt emotion); each list holds only what registered; names
// are never hardcoded.

export function flattenSpeech(parts) {
  const measurements = [];
  const utterances = [];
  for (const p of parts) {
    if (!p.expression) continue;
    for (const u of p.expression.utterances) utterances.push({ start: p.offset_ms + u.audio_start_ms, end: p.offset_ms + u.audio_end_ms });
    for (const m of p.expression.measurements) {
      measurements.push({ start: p.offset_ms + m.audio_start_ms, end: p.offset_ms + m.audio_end_ms, expressions: m.expressions || [], voice: m.voice_attributes || [] });
    }
  }
  return { measurements, utterances };
}

// presence = share of items where the name registered; mean = average when present.
export function profile(items, field, limit) {
  const stats = new Map();
  for (const item of items) {
    for (const { name, probability } of item[field]) {
      const s = stats.get(name) || { name, count: 0, sum: 0, peak: 0, peakAt: 0 };
      s.count++;
      s.sum += probability;
      if (probability > s.peak) { s.peak = probability; s.peakAt = item.start; }
      stats.set(name, s);
    }
  }
  const n = Math.max(1, items.length);
  return [...stats.values()]
    .map((s) => ({ ...s, presence: s.count / n, mean: s.sum / s.count }))
    .sort((a, b) => b.presence * b.mean - a.presence * a.mean)
    .slice(0, limit);
}

const line = (s) => `- ${s.name}: present ${pct(s.presence)}, mean ${num(s.mean)}, peak ${num(s.peak)} @ ${clock(s.peakAt)}`;

// Attribute each measurement to the transcript speaker it overlaps most. Phase 9:
// with several voices this is the only profile given, at full depth per speaker;
// measurements overlapping no transcript speech stay unattributed.
function bySpeaker(measurements, segments) {
  const groups = new Map();
  let unattributed = 0;
  for (const m of measurements) {
    let speaker = null;
    let overlap = 0;
    for (const s of segments) {
      const o = Math.min(m.end, s.end) - Math.max(m.start, s.start);
      if (o > overlap) { overlap = o; speaker = s.speaker; }
    }
    if (speaker == null) { unattributed++; continue; }
    if (!groups.has(speaker)) groups.set(speaker, []);
    groups.get(speaker).push(m);
  }
  const lines = [];
  for (const [speaker, ms] of groups) {
    lines.push(`SPEAKER ${speaker} (${ms.length} measurements)`, ...profile(ms, 'expressions', 12).map(line), `Speaker ${speaker} voice attributes:`, ...profile(ms, 'voice', 10).map(line));
  }
  if (unattributed) lines.push(`UNATTRIBUTED: ${unattributed} measurement${unattributed > 1 ? 's' : ''} overlap no transcript speech and are not assigned to any speaker`);
  return lines;
}

export function speechSection(parts, segments, durationMs) {
  const { measurements, utterances } = flattenSpeech(parts);
  const speechMs = utterances.reduce((s, u) => s + (u.end - u.start), 0);
  if (!measurements.length) {
    return { text: `SPEECH EXPRESSION (Hume): no speech detected in ${clock(durationMs)} of audio.`, speechMs, top: [] };
  }
  const header = [
    `SPEECH EXPRESSION (Hume · ${measurements.length} measurements over ${clock(speechMs)} of speech in ${clock(durationMs)} of audio)`,
    'How strongly the voice conveys each expression to listeners; present = share of measurements where it registered.',
  ];
  // Phase 9: several voices → no pooled profile; scores of different people are
  // never averaged into one subject profile.
  if (new Set(segments.map((s) => s.speaker).filter(Boolean)).size > 1) {
    const lines = [...header, 'BY SPEAKER (each measurement attributed to the transcript speaker it overlaps most; no pooled profile is given because several voices are present)', ...bySpeaker(measurements, segments)];
    return { text: lines.join('\n'), speechMs, top: null };
  }
  const expr = profile(measurements, 'expressions', 12);
  const lines = [
    ...header,
    ...expr.map(line),
    'VOICE ATTRIBUTES (how strongly listeners would hear each vocal quality)',
    ...profile(measurements, 'voice', 10).map(line),
  ];
  return { text: lines.join('\n'), speechMs, top: expr.slice(0, 6).map((s) => [s.name, +s.presence.toFixed(2), +s.mean.toFixed(2)]) };
}