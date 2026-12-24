import { QUESTION_SET } from './questions.ts';

// ─── HUME PLATFORM CLIENT ─────────────────────────────────────────────────────
// Contract verified live 2026-12-24 (see IMPLEMENTATION_PLAN Phase 8).
// Retry policy per Hume docs: retry 500; honour Retry-After on 429/503;
// never retry 401/402/403 (they need a human: key, credit, permission).

const HUME = 'https://api.cloud.hume.ai';
const RETRYABLE = [429, 500, 502, 503, 504];
const BACKOFF_MS = [1500, 4000];

function describe(status, text, label) {
  let detail = '';
  try {
    const j = JSON.parse(text);
    detail = [j.code, j.message].filter(Boolean).join(': ') || j.type || '';
  } catch {
    detail = String(text || '').slice(0, 200);
  }
  if (status === 401) return `${label}: Hume rejected the API key${detail ? ` (${detail})` : ''}. Create one on the Hume Platform (cloud.hume.ai).`;
  if (status === 402) return `${label}: the Hume account is out of prepaid credit.`;
  if (status === 403) return `${label}: the Hume key lacks permission for this API${detail ? ` (${detail})` : ''}.`;
  return `${label} failed (HTTP ${status})${detail ? `: ${detail}` : ''}`;
}

async function humePost(key, path, buildBody, label, timeoutMs) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${HUME}${path}`, {
      method: 'POST',
      headers: { 'X-Hume-Api-Key': key },
      body: buildBody(),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) return await res.json();
    const text = await res.text();
    if (!RETRYABLE.includes(res.status) || attempt >= BACKOFF_MS.length) {
      throw new Error(describe(res.status, text, label));
    }
    const retryAfter = Number(res.headers.get('retry-after'));
    const wait = retryAfter > 0 ? Math.min(retryAfter * 1000, 15000) : BACKOFF_MS[attempt];
    console.warn(`${label}: HTTP ${res.status}, retrying in ${wait} ms`);
    await new Promise((r) => setTimeout(r, wait));
  }
}

// Expression Measurement — speech. Input MUST be 16 kHz mono s16le WAV.
export async function measureSpeech(key, wav) {
  const j = await humePost(key, '/v1/expression/audio/file', () => {
    const fd = new FormData();
    fd.append('file', wav, wav.name || 'speech.wav');
    return fd;
  }, 'Speech expression measurement', 120000);
  return {
    run_id: j.run_id,
    request_id: j.request_id,
    audio_duration_ms: j.received?.audio_duration_ms ?? null,
    utterances: j.utterances || [],
    measurements: j.measurements || [],
  };
}

// Audio Decisions — the fixed question set. `request` part MUST precede `file`.
export async function decideAudio(key, wav) {
  const j = await humePost(key, '/v0/decisions/file', () => {
    const fd = new FormData();
    fd.append('request', JSON.stringify({ context: QUESTION_SET.context, questions: QUESTION_SET.questions }));
    fd.append('file', wav, wav.name || 'speech.wav');
    return fd;
  }, 'Audio Decisions', 90000);
  return {
    question_set: QUESTION_SET.id,
    run_id: j.run_id,
    input_tokens: j.received?.input_tokens ?? null,
    answers: j.answers || {},
    questions: QUESTION_SET.questions,
  };
}

// Expression Measurement — faces in JPEG frames. `face_state` carries face-track
// numbering across batches of the same video (accepted for 24 h).
export async function measureFaces(key, frames, faceState) {
  const j = await humePost(key, '/v1/expression/video/file', () => {
    const fd = new FormData();
    frames.forEach((f, i) => fd.append('file', f, f.name || `frame_${i}.jpg`));
    fd.append('config', JSON.stringify({ face: { return_face_state: true }, ...(faceState ? { face_state: faceState } : {}) }));
    return fd;
  }, 'Facial expression measurement', 120000);
  return {
    run_id: j.run_id,
    request_id: j.request_id,
    frames: j.received?.frames ?? frames.length,
    measurements: j.measurements || [],
    face_state: j.face_state || null,
  };
}