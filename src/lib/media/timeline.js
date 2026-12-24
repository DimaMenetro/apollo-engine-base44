import { clock, num } from './format';

// ─── TIMELINE: what was said × how the voice conveyed it × how the face looked ──
// Sentence-level transcript segments are paired with the Hume measurements that
// overlap them. Long recordings are grouped into ≤ MAX_LINES time windows; no
// transcript text is ever dropped.

const MAX_LINES = 80;

function group(segments) {
  if (segments.length <= MAX_LINES) return segments;
  const width = Math.ceil((segments[segments.length - 1].end - segments[0].start) / MAX_LINES);
  const groups = [];
  for (const s of segments) {
    const g = groups[groups.length - 1];
    if (g && s.start < g.windowEnd) { g.end = Math.max(g.end, s.end); g.labels.push(s.label); }
    else groups.push({ start: s.start, end: s.end, windowEnd: s.start + width, labels: [s.label] });
  }
  return groups.map((g) => ({ start: g.start, end: g.end, label: g.labels.join(' / ') }));
}

function strongest(measurements, field, start, end, limit) {
  const best = new Map();
  for (const m of measurements) {
    if (m.end <= start || m.start >= end) continue;
    for (const { name, probability } of m[field]) if (probability > (best.get(name) || 0)) best.set(name, probability);
  }
  return [...best.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

export function timelineSection({ segments, measurements, faceAt }) {
  if (!segments.length) return null;
  const lines = ['TIMELINE (what was said · strongest vocal expressions and qualities · face)'];
  for (const s of group(segments)) {
    const voice = strongest(measurements, 'expressions', s.start, s.end, 3).map(([n, p]) => `${n} ${num(p)}`).join(', ');
    const attrs = strongest(measurements, 'voice', s.start, s.end, 2).map(([n]) => n).join(', ');
    const face = faceAt?.(s.start, s.end);
    lines.push(`[${clock(s.start)}–${clock(s.end)}] ${s.label}${voice ? ` | voice: ${voice}${attrs ? ` · ${attrs}` : ''}` : ''}${face ? ` | ${face}` : ''}`);
  }
  return lines.join('\n');
}