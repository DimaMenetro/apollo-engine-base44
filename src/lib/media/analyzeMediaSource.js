import { transcribe, measureSpeech, measureFaces } from './mediaApi';
import { decodeToMono16k, frameRms, planParts, audibleMs, encodeWav, RATE } from './pcm';
import { sampleFrames } from './frames';
import { buildMediaDigest, channelLine } from './mediaDigest';

// ─── ONE MEDIA SOURCE → MEASURED, AUDITABLE EVIDENCE (Phase 8) ───────────────
// Channels: transcript (AssemblyAI, fetched server-side by URL), speech
// expression + Audio Decisions (Hume, per ≤ 5-min WAV part), facial expression
// (Hume, JPEG frame batches; video only). Each channel succeeds or fails on
// its own. The source is `processed` when every applicable channel worked,
// `partial` when some failed but evidence remains, and throws (→ `failed`)
// when nothing usable was produced.

const VIDEO_EXTS = ['mp4', 'mov', 'avi', 'webm', 'm4v'];
const FACE_BATCH = 24; // ≈ 5 MB per request — verified 2026-12-24, ~3 s round trip

const firstOf = (items, key) => items.find((x) => x[key])?.[key];

// Phase 9: every media error names the step that failed (download, read,
// decode, request, provider, server) and the browser engine is recorded, so a
// failure such as "The I/O read operation failed." can be placed exactly.
export function browserEngine() {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return 'WebKit (iOS)';
  if (/Firefox\//.test(ua)) return 'Gecko (Firefox)';
  if (/Edg\//.test(ua)) return 'Blink (Edge)';
  if (/Chrome\//.test(ua)) return 'Blink (Chrome)';
  if (/Safari\//.test(ua)) return 'WebKit (Safari)';
  return 'unknown engine';
}

async function download(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    if (blob.size === 0) throw new Error('file is empty (0 bytes), re-upload it');
    return blob;
  } catch (error) {
    throw new Error(`download: ${error.message}`);
  }
}

async function measureVoice(blob, stage) {
  stage('reading audio');
  let bytes;
  try { bytes = await blob.arrayBuffer(); } catch (error) { throw new Error(`read: ${error.message}`); }
  stage('decoding audio');
  let pcm;
  try { pcm = await decodeToMono16k(bytes); } catch (error) { throw new Error(`decode: ${error.message}`); }
  const rms = frameRms(pcm);
  const plan = planParts(pcm.length, rms);
  const parts = [];
  for (let i = 0; i < plan.length; i++) {
    stage(`voice ${i + 1}/${plan.length}`);
    const { start, end } = plan[i];
    const part = { offset_ms: Math.round(start / 16), duration_ms: Math.round((end - start) / 16) };
    try {
      Object.assign(part, await measureSpeech(encodeWav(pcm.subarray(start, end)), i, audibleMs(rms, start, end)));
      // Channel failures returned inside a successful relay response come from Hume.
      if (part.expression_error) part.expression_error = `provider: ${part.expression_error}`;
      if (part.decisions_error) part.decisions_error = `provider: ${part.decisions_error}`;
    } catch (error) {
      part.error = error.message; // step-labelled by mediaApi; one failed part never discards the others
    }
    parts.push(part);
  }
  return { parts, durationMs: Math.round((pcm.length / RATE) * 1000) };
}

async function measureFacesOf(blob, stage) {
  const out = { batches: [], failures: 0, lastError: null, sampling: null };
  let faceState = null;
  out.sampling = await sampleFrames(blob, {
    batchSize: FACE_BATCH,
    onProgress: (done, total) => stage(`faces ${done}/${total}`),
    onBatch: async (frames) => {
      try {
        const r = await measureFaces(frames, faceState);
        faceState = r.face_state || faceState;
        out.batches.push({ times: frames.map((f) => f.t_ms), measurements: r.measurements, run_id: r.run_id });
      } catch (error) {
        out.failures++;
        out.lastError = error.message;
      }
    },
  });
  return out;
}

function transcriptChannel(t) {
  if (t.error) return { status: 'failed', note: t.error };
  const v = t.value;
  if (!v.segments.length && !v.text) return { status: 'empty', note: 'no speech recognized' };
  return { status: 'ok', note: `${v.speech_model_used || 'AssemblyAI'}, ${v.language_code || 'language unknown'}, ${v.speakers} speaker${v.speakers === 1 ? '' : 's'}` };
}

function speechChannel(parts, error) {
  if (!parts.length) return { status: 'failed', note: error || 'no audio' };
  const ok = parts.filter((p) => p.expression).length;
  const why = firstOf(parts, 'expression_error') || firstOf(parts, 'error');
  if (ok === parts.length) return { status: 'ok', note: `${ok} part${ok > 1 ? 's' : ''}` };
  return ok ? { status: 'partial', note: `${ok}/${parts.length} parts; ${why}` } : { status: 'failed', note: why };
}

function decisionsChannel(parts, error) {
  if (!parts.length) return { status: 'failed', note: error || 'no audio' };
  const answered = parts.filter((p) => p.decisions).length;
  const failed = parts.filter((p) => p.decisions_error || (p.error && !p.decisions)).length;
  const why = firstOf(parts, 'decisions_error') || firstOf(parts, 'error');
  if (!failed) return answered ? { status: 'ok', note: `${answered}/${parts.length} parts` } : { status: 'skipped', note: firstOf(parts, 'decisions_skipped') };
  return answered ? { status: 'partial', note: `${answered}/${parts.length} parts; ${why}` } : { status: 'failed', note: why };
}

function facesChannel(faces, error) {
  if (!faces?.batches.length) return { status: 'failed', note: faces?.lastError || error || 'no frames measured' };
  const note = `${faces.sampling.frames} frames, every ${(faces.sampling.interval_ms / 1000).toFixed(1)} s`;
  return faces.failures ? { status: 'partial', note: `${note}; ${faces.failures} batch(es) failed: ${faces.lastError}` } : { status: 'ok', note };
}

export async function analyzeMediaSource(url, onStage) {
  const name = url.split('/').pop();
  const isVideo = VIDEO_EXTS.includes(name.toLowerCase().split('.').pop());
  const stage = (s) => onStage?.(`${name} · ${s}`);
  // AssemblyAI fetches the file itself, so the transcript runs in parallel.
  const transcriptJob = transcribe(url).then((value) => ({ value }), (error) => ({ error: error.message }));

  stage('downloading');
  let blob = null;
  let downloadError = null;
  try { blob = await download(url); } catch (error) { downloadError = error.message; }

  let voice = { parts: [], durationMs: 0 };
  let voiceError = downloadError;
  if (blob) { try { voice = await measureVoice(blob, stage); } catch (error) { voiceError = error.message; } }

  let faces = null;
  let facesError = downloadError;
  if (isVideo && blob) { try { faces = await measureFacesOf(blob, stage); } catch (error) { facesError = `decode: ${error.message}`; } }

  stage('transcript');
  const transcript = await transcriptJob;

  const channels = {
    transcript: transcriptChannel(transcript),
    speech: speechChannel(voice.parts, voiceError),
    decisions: decisionsChannel(voice.parts, voiceError),
    ...(isVideo ? { faces: facesChannel(faces, facesError) } : {}),
  };
  const engine = browserEngine();
  const detail = `${channelLine(channels)} · browser ${engine}`;
  const hasEvidence = channels.transcript.status === 'ok' ||
    ['speech', 'decisions', 'faces'].some((k) => ['ok', 'partial'].includes(channels[k]?.status));
  if (!hasEvidence) throw new Error(detail);

  const durationMs = voice.durationMs || faces?.sampling?.duration_ms || Math.round((transcript.value?.audio_duration || 0) * 1000);
  const { body, digest } = buildMediaDigest({
    name, isVideo, durationMs,
    transcript: transcript.value || null,
    speechParts: voice.parts,
    faceBatches: faces?.batches || [],
    sampling: faces?.sampling,
    channels,
    engine,
  });

  return {
    payload: { source: name, label: `${isVideo ? 'Video' : 'Audio'} measurements for ${name}`, body },
    disposition: Object.values(channels).some((c) => c.status === 'failed' || c.status === 'partial') ? 'partial' : 'processed',
    detail,
    measurements: digest,
  };
}