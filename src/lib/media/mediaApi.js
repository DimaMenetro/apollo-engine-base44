import { base44 } from '@/api/base44Client';

// Thin client for the analyzeMedia backend function. Surfaces the server's own
// message (e.g. "Hume rejected the API key") instead of axios's generic
// "Request failed with status code 502". Phase 9: each message names the step:
// request (no response, or input rejected), provider (Hume or AssemblyAI error
// relayed as HTTP 502) or server (the relay itself failed).
async function invoke(payload) {
  try {
    return (await base44.functions.invoke('analyzeMedia', payload)).data;
  } catch (error) {
    const status = error.response?.status;
    const step = !status ? 'request' : status === 502 ? 'provider' : status >= 500 ? 'server' : 'request';
    throw new Error(`${step}: ${error.response?.data?.error || error.message}`);
  }
}

const POLL_MS = 4000;
const TRANSCRIPT_DEADLINE_MS = 20 * 60 * 1000;

export async function transcribe(fileUrl) {
  const { transcript_id } = await invoke({ action: 'transcribe_start', file_url: fileUrl });
  const deadline = Date.now() + TRANSCRIPT_DEADLINE_MS;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, POLL_MS));
    const status = await invoke({ action: 'transcribe_status', transcript_id });
    if (status.status === 'completed') return status;
    if (status.status === 'error') throw new Error(`provider: ${status.error || 'transcription failed'}`);
  }
  throw new Error('transcription did not finish within 20 minutes');
}

// Never pass null values: the SDK would send the literal string "null".
export const measureSpeech = (wav, index, activeMs) =>
  invoke({ action: 'measure_speech', audio: new File([wav], `part_${index + 1}.wav`, { type: 'audio/wav' }), active_ms: activeMs });

export function measureFaces(frames, faceState) {
  const payload = { action: 'measure_faces' };
  frames.forEach((f, i) => { payload[`frame_${i}`] = f.file; });
  if (faceState) payload.face_state = faceState;
  return invoke(payload);
}