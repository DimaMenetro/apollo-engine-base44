// Shared, deterministic formatting for media digests (no LLM involvement).

export const clock = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

export const num = (x) => (Math.round(x * 100) / 100).toFixed(2);

export const pct = (x) => `${Math.round(x * 100)}%`;