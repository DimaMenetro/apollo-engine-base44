// ─── VIDEO FRAME SAMPLING FOR HUME FACIAL EXPRESSION ─────────────────────────
// One frame per second; videos longer than MAX_FRAMES seconds get MAX_FRAMES
// frames spread evenly over the FULL duration (never only the opening minutes).
// Frames are handed off in batches, so at most one batch of JPEGs is in memory.

const MAX_FRAMES = 300;
const MAX_SIDE = 1280;   // faces stay far above Hume's 60 px minimum; JPEGs ≈ 0.1–0.3 MB
const QUALITY = 0.85;

function waitFor(video, event) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => done(new Error(`video ${event} timed out`)), 30000);
    const onEvent = () => done();
    const onError = () => done(new Error('the browser cannot decode this video'));
    function done(error) {
      clearTimeout(timer);
      video.removeEventListener(event, onEvent);
      video.removeEventListener('error', onError);
      if (error) reject(error); else resolve();
    }
    video.addEventListener(event, onEvent);
    video.addEventListener('error', onError);
  });
}

const toJpeg = (canvas) => new Promise((resolve, reject) =>
  canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('frame encoding failed'))), 'image/jpeg', QUALITY));

export async function sampleFrames(blob, { batchSize, onBatch, onProgress }) {
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  try {
    const loaded = waitFor(video, 'loadeddata');
    video.src = url;
    video.play()?.catch(() => {}); // muted inline playback makes iOS load frames
    await loaded;
    video.pause();
    const duration = video.duration;
    if (!video.videoWidth || !Number.isFinite(duration) || duration <= 0) throw new Error('no readable video track');

    const count = Math.max(1, Math.min(MAX_FRAMES, Math.floor(duration)));
    const step = duration / count;
    const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');

    let batch = [];
    for (let i = 0; i < count; i++) {
      const t = Math.max(0, Math.min(duration - 0.05, (i + 0.5) * step));
      const seeked = waitFor(video, 'seeked');
      video.currentTime = t;
      await seeked;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      batch.push({ t_ms: Math.round(t * 1000), file: new File([await toJpeg(canvas)], `frame_${i}.jpg`, { type: 'image/jpeg' }) });
      onProgress?.(i + 1, count);
      if (batch.length === batchSize || i === count - 1) {
        await onBatch(batch);
        batch = [];
      }
    }
    return { frames: count, interval_ms: Math.round(step * 1000), duration_ms: Math.round(duration * 1000) };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}