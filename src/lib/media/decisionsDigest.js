import { clock, num } from './format';

// ─── AUDIO DECISIONS DIGEST ──────────────────────────────────────────────────
// Combines answers across ≤ 5-min parts: duration-weighted mean = the overall
// level; strongest part = whether it happened at all. Hume semantics: a noul
// value is the estimated share of human raters answering yes, and 0.50 means
// raters would split, NOT that the model is unsure.

function combineOne(q, entries) {
  const wsum = entries.reduce((s, e) => s + e.w, 0) || 1;
  const mean = (get) => entries.reduce((s, e) => s + get(e.a) * e.w, 0) / wsum;
  const top = (get) => entries.reduce((b, e) => (get(e.a) > get(b.a) ? e : b));
  if (q.type === 'noul') return { type: 'noul', value: mean((a) => a.noul), max: top((a) => a.noul).a.noul };
  if (q.type === 'score') return { type: 'score', value: mean((a) => a.score), max: top((a) => a.score).a.score, legend: entries[0].a.legend };
  if (q.type === 'choice') {
    const probabilities = {};
    for (const e of entries) for (const [k, p] of Object.entries(e.a.probabilities)) probabilities[k] = (probabilities[k] || 0) + (p * e.w) / wsum;
    return { type: 'choice', probabilities, choice: Object.entries(probabilities).sort((a, b) => b[1] - a[1])[0][0] };
  }
  if (q.type === 'span') {
    return { type: 'span', spans: entries.flatMap((e) => e.a.spans.map((s) => ({ start: e.offset + s.audio_start_ms, p: s.probability }))) };
  }
  return null;
}

// Phase 9: Hume's "main speaker" is whoever talks most in a part, so a part's
// answers belong to that part's dominant transcript speaker. Parts are combined
// only within one speaker. A part with no speaker-labelled speech, or no clear
// majority (< 60% of its speech), is reported on its own as unresolved: never
// attributed, never averaged into anyone's profile.
const DOMINANCE = 0.6;

export function dominantSpeaker(part, segments) {
  const start = part.offset_ms;
  const end = part.offset_ms + part.duration_ms;
  const time = new Map();
  let total = 0;
  for (const s of segments) {
    const o = Math.min(end, s.end) - Math.max(start, s.start);
    if (o > 0 && s.speaker != null) { time.set(s.speaker, (time.get(s.speaker) || 0) + o); total += o; }
  }
  if (!total) return { speaker: null, reason: 'no speaker-labelled transcript speech in this part' };
  const [speaker, ms] = [...time.entries()].sort((a, b) => b[1] - a[1])[0];
  const share = ms / total;
  return share >= DOMINANCE
    ? { speaker, share }
    : { speaker: null, share, reason: `no dominant speaker (Speaker ${speaker} has ${Math.round(share * 100)}% of the speech)` };
}

function combineParts(questions, parts) {
  const combined = {};
  for (const [id, q] of Object.entries(questions)) {
    const entries = parts
      .map((p) => ({ a: p.decisions.answers[id], w: p.duration_ms, offset: p.offset_ms }))
      .filter((e) => e.a && e.a.type === q.type);
    if (entries.length) combined[id] = combineOne(q, entries);
  }
  return combined;
}

export function combineDecisions(parts, segments = []) {
  const answered = parts.filter((p) => p.decisions);
  if (!answered.length) return null;
  const { questions, question_set } = answered[0].decisions;
  const bySpeaker = new Map();
  const unresolved = [];
  for (const p of answered) {
    const who = dominantSpeaker(p, segments);
    if (who.speaker == null) unresolved.push({ part: p, reason: who.reason });
    else bySpeaker.set(who.speaker, [...(bySpeaker.get(who.speaker) || []), p]);
  }
  return {
    question_set, questions, answeredParts: answered.length,
    speakers: [...bySpeaker.entries()].map(([speaker, ps]) => ({ speaker, parts: ps.length, combined: combineParts(questions, ps) })),
    unresolved: unresolved.map(({ part, reason }) => ({ offset_ms: part.offset_ms, duration_ms: part.duration_ms, reason, combined: combineParts(questions, [part]) })),
  };
}

function answerLines(questions, combined, multi) {
  const lines = [];
  for (const [id, q] of Object.entries(questions)) {
    const c = combined[id];
    if (!c) continue;
    if (c.type === 'noul') lines.push(`- ${q.instructions} ${num(c.value)}${multi ? ` (strongest part ${num(c.max)})` : ''}`);
    if (c.type === 'score') lines.push(`- ${q.instructions} ${num(c.value)} on 0–${Object.keys(c.legend).length - 1} (≈ ${c.legend[String(Math.round(c.value))]})${multi ? `, strongest part ${num(c.max)}` : ''}`);
    if (c.type === 'choice') lines.push(`- ${q.instructions} ${Object.entries(c.probabilities).sort((a, b) => b[1] - a[1]).map(([k, p]) => `${k} ${num(p)}`).join(' · ')}`);
    if (c.type === 'span') lines.push(`- ${q.instructions} ${c.spans.length ? c.spans.map((s) => `${clock(s.start)} (${num(s.p)})`).join(', ') : 'none found'}`);
  }
  return lines;
}

export function decisionsSection(dec, partCount) {
  if (!dec) return null;
  const lines = [
    `AUDIO DECISIONS (Hume · question set ${dec.question_set} · ${dec.answeredParts} of ${partCount} part${partCount > 1 ? 's' : ''} answered)`,
    'Values = estimated share of human listeners who would answer yes (0.50 = listeners split, not model uncertainty). "Main speaker" = whoever talks most in that part; answers are grouped by that part\'s dominant transcript speaker and never averaged across speakers.',
  ];
  for (const g of dec.speakers) {
    lines.push(`MAIN SPEAKER = Speaker ${g.speaker} (${g.parts} part${g.parts > 1 ? 's' : ''})`, ...answerLines(dec.questions, g.combined, g.parts > 1));
  }
  for (const u of dec.unresolved) {
    lines.push(`UNRESOLVED PART ${clock(u.offset_ms)}–${clock(u.offset_ms + u.duration_ms)}: ${u.reason}; not attributed to anyone and not averaged`, ...answerLines(dec.questions, u.combined, false));
  }
  return lines.join('\n');
}

// Compact numbers kept with the stored result (Hume: keep answers with the
// question set that produced them, so they can be re-read later).
const compactAnswers = (combined) => Object.fromEntries(Object.entries(combined).map(([id, c]) => [id,
  c.type === 'choice' ? `${c.choice} ${num(c.probabilities[c.choice])}`
    : c.type === 'span' ? c.spans.map((s) => Math.round(s.start / 1000))
      : +num(c.value)]));

export function compactDecisions(dec) {
  if (!dec) return null;
  return {
    by_speaker: Object.fromEntries(dec.speakers.map((g) => [g.speaker, compactAnswers(g.combined)])),
    unresolved: dec.unresolved.map((u) => ({ at_s: Math.round(u.offset_ms / 1000), reason: u.reason, answers: compactAnswers(u.combined) })),
  };
}