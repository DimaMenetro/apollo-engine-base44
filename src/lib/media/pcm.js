// ─── BROWSER AUDIO PREPARATION FOR HUME ──────────────────────────────────────
// Hume Expression Measurement accepts ONLY 16 kHz mono 16-bit PCM WAV and
// rejects anything else rather than converting it; backend functions cannot run
// ffmpeg. So recordings are decoded here with Web Audio, downmixed, resampled
// with an anti-aliased windowed-sinc filter, and split into ≤ 5-min parts
// (the Audio Decisions limit) at the quietest moment near each boundary.
// The resampler + WAV encoder were verified against Hume live on 2026-12-24.

export const RATE = 16000;
const FRAME = 1600;              // 100 ms analysis frames
const AUDIBLE_RMS = 0.0056;      // ≈ −45 dBFS
const PART_MAX = 295 * RATE;     // Audio Decisions accepts ≤ 5 min per file
const PAUSE_WINDOW = 30 * RATE;  // cut at the quietest 100 ms in the last 30 s
const MIN_TAIL = 2 * RATE;       // a shorter final part merges into the previous one

function downmix(buffer) {
  if (buffer.numberOfChannels === 1) return buffer.getChannelData(0);
  const out = new Float32Array(buffer.length);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < out.length; i++) out[i] += data[i];
  }
  for (let i = 0; i < out.length; i++) out[i] /= buffer.numberOfChannels;
  return out;
}

// Blackman-windowed sinc, 12 zero crossings per side, 256-phase table.
// Cutoff 0.45 × the lower rate keeps everything above 7.2 kHz out of 16 kHz output.
export function resample(input, inRate, outRate) {
  const ratio = inRate / outRate;
  const fc = 0.45 * Math.min(1, outRate / inRate);
  const half = Math.ceil(12 / (2 * fc));
  const taps = 2 * half + 1;
  const PHASES = 256;
  const table = new Float32Array((PHASES + 1) * taps);
  for (let ph = 0; ph <= PHASES; ph++) {
    const row = ph * taps;
    let sum = 0;
    for (let j = -half; j <= half; j++) {
      const t = ph / PHASES - j;
      const x = 2 * fc * t;
      const u = t / (half + 1);
      const win = Math.abs(u) >= 1 ? 0 : 0.42 + 0.5 * Math.cos(Math.PI * u) + 0.08 * Math.cos(2 * Math.PI * u);
      const v = 2 * fc * (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * win;
      table[row + j + half] = v;
      sum += v;
    }
    for (let k = 0; k < taps; k++) table[row + k] /= sum; // unity gain per phase
  }
  const out = new Float32Array(Math.floor((input.length - 1) / ratio) + 1);
  const last = input.length - 1;
  for (let n = 0; n < out.length; n++) {
    const p = n * ratio;
    const i = Math.floor(p);
    const row = Math.round((p - i) * PHASES) * taps;
    let acc = 0;
    for (let j = Math.max(-half, -i), end = Math.min(half, last - i); j <= end; j++) acc += input[i + j] * table[row + j + half];
    out[n] = acc;
  }
  return out;
}

export async function decodeToMono16k(arrayBuffer) {
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Ctx) throw new Error('this browser has no Web Audio support');
  let ctx;
  try { ctx = new Ctx(1, 1, RATE); } catch { ctx = new Ctx(1, 1, 48000); } // older Safari: ≥ 44.1 kHz only
  let decoded;
  try {
    decoded = await new Promise((resolve, reject) => {
      const p = ctx.decodeAudioData(arrayBuffer, resolve, reject);
      if (p?.then) p.then(resolve, reject);
    });
  } catch {
    throw new Error('the browser could not decode an audio track in this file');
  }
  const mono = downmix(decoded);
  return decoded.sampleRate === RATE ? mono : resample(mono, decoded.sampleRate, RATE);
}

export function frameRms(samples) {
  const out = new Float32Array(Math.ceil(samples.length / FRAME));
  for (let f = 0; f < out.length; f++) {
    const s0 = f * FRAME;
    const s1 = Math.min(samples.length, s0 + FRAME);
    let sum = 0;
    for (let i = s0; i < s1; i++) sum += samples[i] * samples[i];
    out[f] = Math.sqrt(sum / Math.max(1, s1 - s0));
  }
  return out;
}

export function audibleMs(rms, start, end) {
  let frames = 0;
  for (let f = Math.floor(start / FRAME); f < Math.ceil(end / FRAME); f++) if (rms[f] > AUDIBLE_RMS) frames++;
  return frames * 100;
}

export function planParts(length, rms) {
  const parts = [];
  let start = 0;
  while (length - start > PART_MAX) {
    const limitFrame = Math.floor((start + PART_MAX) / FRAME);
    let best = limitFrame - 1;
    for (let f = Math.floor((start + PART_MAX - PAUSE_WINDOW) / FRAME); f < limitFrame; f++) if (rms[f] < rms[best]) best = f;
    const cut = best * FRAME + FRAME / 2;
    parts.push({ start, end: cut });
    start = cut;
  }
  parts.push({ start, end: length });
  if (parts.length > 1 && length - parts[parts.length - 1].start < MIN_TAIL) {
    parts.pop();
    parts[parts.length - 1].end = length;
  }
  return parts;
}

export function encodeWav(samples) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const tag = (o, s) => { for (let i = 0; i < 4; i++) view.setUint8(o + i, s.charCodeAt(i)); };
  tag(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); tag(8, 'WAVE');
  tag(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  tag(36, 'data'); view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, Math.round(s < 0 ? s * 32768 : s * 32767), true);
  }
  return new Blob([view.buffer], { type: 'audio/wav' });
}