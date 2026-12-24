import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { secrets } from 'base44:runtime';
import { measureSpeech, decideAudio, measureFaces } from './hume.ts';
import { storageUrlError, startTranscript, getTranscript } from './assembly.ts';

// ─── analyzeMedia — Phase 8 media intelligence relay ─────────────────────────
// The operator's browser decodes recordings (Hume accepts only 16 kHz mono PCM
// WAV and JPEG frames; functions cannot run ffmpeg) and sends the prepared
// bytes here. This function holds the keys and relays to Hume / AssemblyAI.
//
//   multipart  action=measure_speech  audio=<WAV ≤ 5 min> [active_ms]
//   multipart  action=measure_faces   frame_0..frame_N=<JPEG> [face_state]
//   JSON       {action:'transcribe_start',  file_url}
//   JSON       {action:'transcribe_status', transcript_id}
//
// Admin-only: subjects can only be created by admins, and every call spends
// Hume / AssemblyAI credit.

const MAX_AUDIO_BYTES = 25_000_000;      // Audio Decisions hard limit
const MAX_FRAME_BYTES = 2 * 1024 * 1024; // Hume per-image limit
const MAX_FRAMES = 60;
const MIN_SPEECH_MS = 1000;              // Audio Decisions minimum + silence gate
const MAX_DECISION_MS = 300000;          // Audio Decisions maximum (5 min)

const bad = (error) => Response.json({ error }, { status: 400 });

async function wavError(file) {
  if (file.size < 44 + 32000) return 'audio must be at least 1 second of WAV';
  const v = new DataView(await file.slice(0, 44).arrayBuffer());
  const tag = (o) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  const ok = tag(0) === 'RIFF' && tag(8) === 'WAVE' && v.getUint16(20, true) === 1 &&
    v.getUint16(22, true) === 1 && v.getUint32(24, true) === 16000 && v.getUint16(34, true) === 16;
  return ok ? null : 'audio must be 16 kHz mono 16-bit PCM WAV';
}

async function handleSpeech(form, key) {
  const audio = form.get('audio');
  if (!(audio instanceof File)) return bad('audio (WAV file) is required');
  if (audio.size > MAX_AUDIO_BYTES) return bad(`audio part is ${audio.size} bytes; the limit is ${MAX_AUDIO_BYTES}`);
  const invalid = await wavError(audio);
  if (invalid) return bad(invalid);

  const durationMs = Math.round(((audio.size - 44) / 32000) * 1000);
  const activeMs = Number(form.get('active_ms')) || 0;
  const out = { duration_ms: durationMs, expression: null, expression_error: null, decisions: null, decisions_skipped: null, decisions_error: null };

  try { out.expression = await measureSpeech(key, audio); } catch (e) { out.expression_error = e.message; }

  // Hume: "Skip silent or nearly silent files — the model can answer silence
  // with high confidence." Gate on Hume's own speech detection when available,
  // else on the browser's energy measurement.
  const speechMs = out.expression
    ? out.expression.utterances.reduce((s, u) => s + Math.max(0, u.audio_end_ms - u.audio_start_ms), 0)
    : null;
  const audible = speechMs !== null ? speechMs >= MIN_SPEECH_MS : activeMs >= MIN_SPEECH_MS;

  if (durationMs < MIN_SPEECH_MS || durationMs > MAX_DECISION_MS) {
    out.decisions_skipped = `part length ${durationMs} ms is outside the 1 s–5 min range`;
  } else if (!audible) {
    out.decisions_skipped = speechMs !== null ? `no speech detected (${speechMs} ms)` : 'no audible signal detected';
  } else {
    try { out.decisions = await decideAudio(key, audio); } catch (e) { out.decisions_error = e.message; }
  }

  console.log(`measure_speech: ${audio.size} B, ${durationMs} ms, speech ${speechMs} ms, expression ${out.expression ? 'ok' : 'failed'}, decisions ${out.decisions ? 'ok' : (out.decisions_skipped ? 'skipped' : 'failed')}`);
  return Response.json(out);
}

async function handleFaces(form, key) {
  const frames = [];
  for (const [name, value] of form.entries()) {
    const m = /^frame_(\d+)$/.exec(name);
    if (m && value instanceof File) frames.push({ index: Number(m[1]), file: value });
  }
  frames.sort((a, b) => a.index - b.index);
  if (frames.length === 0) return bad('at least one frame_N JPEG is required');
  if (frames.length > MAX_FRAMES) return bad(`${frames.length} frames sent; the limit per request is ${MAX_FRAMES}`);
  for (const f of frames) {
    if (f.file.size > MAX_FRAME_BYTES) return bad(`frame_${f.index} exceeds 2 MB`);
    const sig = new Uint8Array(await f.file.slice(0, 3).arrayBuffer());
    if (sig[0] !== 0xff || sig[1] !== 0xd8 || sig[2] !== 0xff) return bad(`frame_${f.index} is not a JPEG`);
  }
  const faceState = form.get('face_state');
  try {
    const result = await measureFaces(key, frames.map((f) => f.file), typeof faceState === 'string' && faceState ? faceState : null);
    console.log(`measure_faces: ${frames.length} frames, ${result.measurements.reduce((s, m) => s + m.faces.length, 0)} faces`);
    return Response.json(result);
  } catch (e) {
    return Response.json({ error: e.message }, { status: 502 });
  }
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden: admin only' }, { status: 403 });

    if ((req.headers.get('content-type') || '').includes('multipart/form-data')) {
      const form = await req.formData().catch(() => null);
      if (!form) return bad('Unreadable multipart body');
      const humeKey = secrets.get('HUME_API_KEY');
      if (!humeKey) return Response.json({ error: 'HUME_API_KEY is not configured' }, { status: 500 });
      const action = String(form.get('action') || '');
      if (action === 'measure_speech') return await handleSpeech(form, humeKey);
      if (action === 'measure_faces') return await handleFaces(form, humeKey);
      return bad(`Unknown action: ${action}`);
    }

    const body = await req.json().catch(() => ({}));
    const assemblyKey = secrets.get('ASSEMBLYAI_API_KEY');
    if (!assemblyKey) return Response.json({ error: 'ASSEMBLYAI_API_KEY is not configured' }, { status: 500 });

    if (body.action === 'transcribe_start') {
      const urlError = storageUrlError(body.file_url);
      if (urlError) return bad(urlError);
      return Response.json({ transcript_id: await startTranscript(assemblyKey, body.file_url) });
    }
    if (body.action === 'transcribe_status') {
      if (!/^[A-Za-z0-9-]{6,64}$/.test(String(body.transcript_id || ''))) return bad('valid transcript_id is required');
      return Response.json(await getTranscript(assemblyKey, body.transcript_id));
    }
    return bad(`Unknown action: ${body.action}`);
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}