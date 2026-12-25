// ─── SOURCE REVISION IDENTITY (browser mirror, Phase 9) ─────────────────────
// MIRROR of base44/shared/sourceRevision.ts (the browser cannot import base44/).
// Both copies must canonicalize identically, or staleness would be misreported.
// A revision is a SHA-256 of the canonical JSON of the source content, so any
// content change — same day or not — changes it. Null-valued keys are omitted
// like missing keys (the platform null-fills declared-but-absent keys).

const ESP_NON_CONTENT = ['include_in_dsp'];

export function canonicalJson(value) {
  if (value === undefined) return 'null';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const keys = Object.keys(value).filter((k) => value[k] !== undefined && value[k] !== null).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
}

async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function dspRevision(dsp) {
  if (!dsp) return null;
  return `sha256:${(await sha256(canonicalJson(dsp))).slice(0, 32)}`;
}

export async function espRevision(esp) {
  if (!esp) return null;
  const content = Object.fromEntries(Object.entries(esp).filter(([k]) => !ESP_NON_CONTENT.includes(k)));
  return `sha256:${(await sha256(canonicalJson(content))).slice(0, 32)}`;
}