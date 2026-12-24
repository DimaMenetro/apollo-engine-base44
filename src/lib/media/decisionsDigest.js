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

export function combineDecisions(parts) {
  const answered = parts.filter((p) => p.decisions);
  if (!answered.length) return null;
  const { questions, question_set } = answered[0].decisions;
  const combined = {};
  for (const [id, q] of Object.entries(questions)) {
    const entries = answered
      .map((p) => ({ a: p.decisions.answers[id], w: p.duration_ms, offset: p.offset_ms }))
      .filter((e) => e.a && e.a.type === q.type);
    if (entries.length) combined[id] = combineOne(q, entries);
  }
  return { question_set, questions, combined, answeredParts: answered.length };
}

export function decisionsSection(dec, partCount) {
  if (!dec) return null;
  const multi = dec.answeredParts > 1;
  const lines = [
    `AUDIO DECISIONS (Hume · question set ${dec.question_set} · ${dec.answeredParts} of ${partCount} part${partCount > 1 ? 's' : ''} answered)`,
    'Values = estimated share of human listeners who would answer yes (0.50 = listeners split, not model uncertainty). "Main speaker" = whoever talks most in that part.',
  ];
  for (const [id, q] of Object.entries(dec.questions)) {
    const c = dec.combined[id];
    if (!c) continue;
    if (c.type === 'noul') lines.push(`- ${q.instructions} ${num(c.value)}${multi ? ` (strongest part ${num(c.max)})` : ''}`);
    if (c.type === 'score') lines.push(`- ${q.instructions} ${num(c.value)} on 0–${Object.keys(c.legend).length - 1} (≈ ${c.legend[String(Math.round(c.value))]})${multi ? `, strongest part ${num(c.max)}` : ''}`);
    if (c.type === 'choice') lines.push(`- ${q.instructions} ${Object.entries(c.probabilities).sort((a, b) => b[1] - a[1]).map(([k, p]) => `${k} ${num(p)}`).join(' · ')}`);
    if (c.type === 'span') lines.push(`- ${q.instructions} ${c.spans.length ? c.spans.map((s) => `${clock(s.start)} (${num(s.p)})`).join(', ') : 'none found'}`);
  }
  return lines.join('\n');
}

// Compact numbers kept with the stored result (Hume: keep answers with the
// question set that produced them, so they can be re-read later).
export function compactDecisions(dec) {
  if (!dec) return null;
  return Object.fromEntries(Object.entries(dec.combined).map(([id, c]) => [id,
    c.type === 'choice' ? `${c.choice} ${num(c.probabilities[c.choice])}`
      : c.type === 'span' ? c.spans.map((s) => Math.round(s.start / 1000))
        : +num(c.value)]));
}