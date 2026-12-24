// ─── ASSEMBLYAI TRANSCRIPTS ───────────────────────────────────────────────────
// universal-3-pro was deprecated 2026-11-17 (retires 2027-02-01). Migrated to
// assemblyai-stt-3-7 with universal-2 fallback for languages it lacks.
// Verified live 2026-12-24: 94 s voice message → 6 s, speaker-labelled utterances.
// Disfluencies are kept explicitly: hesitation markers are affective evidence.

const ASSEMBLY = 'https://api.assemblyai.com/v2';

// SSRF guard: AssemblyAI fetches the URL server-side, so only https URLs on
// Base44 / Google storage are accepted, never private or internal hosts.
function isPrivateHost(host) {
  const h = host.toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.internal') || h.endsWith('.local')) return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const a = parseInt(m[1]);
    const b = parseInt(m[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  if (h === '::1' || h.startsWith('[::1') || h.startsWith('[fe80') || h.startsWith('[fc') || h.startsWith('[fd')) return true;
  return false;
}

export function storageUrlError(fileUrl) {
  let u;
  try { u = new URL(fileUrl); } catch { return 'Invalid file_url'; }
  if (u.protocol !== 'https:') return 'file_url must use https';
  if (isPrivateHost(u.hostname)) return 'file_url host is not permitted';
  const host = u.hostname.toLowerCase();
  const allowed = /(^|\.)base44\.(app|com)$/.test(host) || /(^|\.)googleapis\.com$/.test(host);
  return allowed ? null : 'file_url host is not an allowed storage domain';
}

export async function startTranscript(key, fileUrl) {
  const res = await fetch(`${ASSEMBLY}/transcript`, {
    method: 'POST',
    headers: { Authorization: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audio_url: fileUrl,
      speech_models: ['assemblyai-stt-3-7', 'universal-2'],
      language_detection: true,
      speaker_labels: true,
      disfluencies: true,
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Transcript submit failed (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
  const { id } = await res.json();
  return id;
}

export async function getTranscript(key, id) {
  const res = await fetch(`${ASSEMBLY}/transcript/${encodeURIComponent(id)}`, {
    headers: { Authorization: key },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Transcript status failed (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
  const t = await res.json();
  if (t.status !== 'completed') return { status: t.status, error: t.error || null };

  // Sentence-level segments (speaker + ms timing, verified 2026-12-24) let the
  // timeline pair each sentence with the voice measured while it was spoken.
  // Word-level arrays are dropped to keep the payload small.
  let segments = [];
  const sres = await fetch(`${ASSEMBLY}/transcript/${encodeURIComponent(id)}/sentences`, {
    headers: { Authorization: key },
    signal: AbortSignal.timeout(20000),
  });
  if (sres.ok) segments = ((await sres.json()).sentences || []).map((s) => ({ speaker: s.speaker || null, start: s.start, end: s.end, text: s.text }));
  if (!segments.length) segments = (t.utterances || []).map((u) => ({ speaker: u.speaker || null, start: u.start, end: u.end, text: u.text }));

  return {
    status: 'completed',
    language_code: t.language_code || null,
    speech_model_used: t.speech_model_used || null,
    audio_duration: t.audio_duration ?? null,
    speakers: new Set((t.utterances || []).map((u) => u.speaker)).size,
    segments,
    text: segments.length ? null : (t.text || ''),
  };
}