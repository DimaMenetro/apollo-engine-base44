import { num, pct } from './format';
import { profile } from './speechDigest';

// ─── FACIAL EXPRESSION DIGEST ────────────────────────────────────────────────
// Hume semantics: an expression score is the chance a rater would name it on
// that face; a description is the chance the facial action is present.
// face_id follows a face across frames (largest first) but never identifies a
// person — verified live: two different people alternating shared track 0.

function flattenFaces(batches) {
  const frames = [];
  for (const b of batches) for (const m of b.measurements) frames.push({ t: b.times[m.frame_id] ?? 0, faces: m.faces || [] });
  return frames.sort((a, b) => a.t - b.t);
}

function tracksOf(frames) {
  const tracks = new Map();
  for (const f of frames) {
    for (const face of f.faces) {
      if (face.face_id == null) continue; // detected but not measured
      if (!tracks.has(face.face_id)) tracks.set(face.face_id, []);
      tracks.get(face.face_id).push({ start: f.t, expressions: face.expressions || [], descriptions: face.descriptions || [] });
    }
  }
  return [...tracks.entries()].map(([id, items]) => ({ id, items })).sort((a, b) => b.items.length - a.items.length);
}

const brief = (stats) => stats.map((s) => `${s.name} ${num(s.mean)} (${pct(s.presence)})`).join(', ') || 'none registered';

export function faceSection(batches, sampling) {
  const frames = flattenFaces(batches);
  const total = Math.max(1, frames.length);
  const withFaces = frames.filter((f) => f.faces.some((x) => x.face_id != null)).length;
  const lines = [
    `FACIAL EXPRESSION (Hume · ${frames.length} frames, one every ${(sampling.interval_ms / 1000).toFixed(1)} s across the full video · measurable face in ${withFaces})`,
    "Chance a rater would name each expression on the face; presence = share of that face's frames. Face tracks follow a face across frames but do not identify a person; people who alternate on camera can share a track.",
  ];
  const compact = [];
  for (const tr of tracksOf(frames).slice(0, 3)) {
    const expr = profile(tr.items, 'expressions', 8);
    lines.push(`- Face track ${tr.id}, visible in ${pct(tr.items.length / total)} of frames. Expressions: ${brief(expr)}. Facial actions: ${brief(profile(tr.items, 'descriptions', 5))}.`);
    compact.push({ track: tr.id, visible: +(tr.items.length / total).toFixed(2), top: expr.slice(0, 3).map((s) => [s.name, +s.mean.toFixed(2)]) });
  }
  if (!compact.length) lines.push('- No measurable face in any sampled frame.');

  // Timeline lookup: strongest expressions of the largest measured face in a window.
  const faceAt = (start, end) => {
    let pool = frames.filter((f) => f.t >= start && f.t <= end);
    if (!pool.length) {
      const nearest = frames.reduce((b, f) => (Math.abs(f.t - start) < Math.abs(b.t - start) ? f : b));
      if (Math.abs(nearest.t - start) > 2 * sampling.interval_ms) return null;
      pool = [nearest];
    }
    const items = [];
    let id = null;
    for (const f of pool) {
      const face = f.faces.find((x) => x.face_id != null);
      if (face) { items.push({ start: f.t, expressions: face.expressions || [] }); id = id ?? face.face_id; }
    }
    if (!items.length) return 'face: none visible';
    return `face ${id}: ${profile(items, 'expressions', 2).map((s) => `${s.name} ${num(s.mean)}`).join(', ') || 'no expression registered'}`;
  };

  return { text: lines.join('\n'), compact, faceAt: frames.length ? faceAt : null };
}