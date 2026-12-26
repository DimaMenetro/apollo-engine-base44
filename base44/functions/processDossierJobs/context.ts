import { NARRATIVE_SECTIONS } from './contract.ts';
import { isSmeAssessed, smeStatusLabel, SME_CRITERIA, NOT_ASSESSED_NOTE } from '../../shared/smeValidation.ts';

// ─── SYNTHESIS CONTEXT (identical full DSP + ESP context for every stage) ────
// Phase 9 adds — never removes — context: a deterministic SOURCE INTEGRITY
// block for every stage, and (stages 7–9) the evidence basis, the completed
// sections and the validated convergence map. No trimming, no slicing.

// ── EVIDENCE-ADAPTIVE MODEL SELECTION (Phase 5, unchanged) ──────────────────
const DENSE_EVIDENCE_CHARS = 12000;

export function pickSynthesisModel(subject) {
  const size = (buildDSPSummary(subject.dsp || {}) + buildEsotericSummary(subject.esoteric_profile || {})).length;
  return size >= DENSE_EVIDENCE_CHARS ? 'claude_opus_4_8' : 'claude-sonnet-5';
}

export function buildSynthesisContext(subject) {
  const dspSummary = buildDSPSummary(subject.dsp);
  const espSummary = buildEsotericSummary(subject.esoteric_profile);
  const subjectName = subject.name || 'Unknown Subject';

  const systemContext = `You are a senior integrative analyst. You have two independent assessments of the same subject on your desk:

1. DEFINITIVE SUBJECT PROFILE (DSP) — Empirical, data-driven psychological portrait derived from multimodal behavioral analysis (text, audio, video, behavioral data, handwriting).
2. ESOTERIC INTELLIGENCE PROFILE (ESP) — Symbolic, archetypal portrait derived from astrological and numerological analysis.

Your task is NOT to summarize them separately or concatenate them. Your task is to SYNTHESIZE them into a single unified document written in ONE authoritative voice, as if you had access to both knowledge domains simultaneously.

CRITICAL RULES:
- Write as one analyst who sees through both lenses, not as a reporter quoting two sources
- When the two lenses agree, state the finding with strengthened confidence and note that convergence
- When they diverge, declare the tension explicitly and explain what the disagreement reveals
- PRESERVE all quantitative data: Big Five scores, probability percentages, CI ranges, transit names, numerological values, personal year numbers
- Every section must weave empirical and symbolic insights together, not present them sequentially
- The tone should be analytical, authoritative, and psychologically sophisticated
- A contradiction INSIDE one source (for example two different Moon signs, Ascendant degrees or numerology numbers in the ESP) is a data-quality limitation, never a personality finding: do not interpret it psychologically, do not build a convergence, divergence or prediction on either value, and name it as a limitation
- Agreement counts as corroboration only when the two lenses reached it independently; never count the same underlying observation twice
- If identifying details (names, birth data) differ between sources, that is an unresolved identity question for the operator: never interpret it psychologically and never silently correct it

${buildSourceIntegrity(subject.esoteric_profile)}

SUBJECT: ${subjectName}`;

  return { systemContext, dspSummary, espSummary };
}

// Full DSP+ESP data block appended verbatim to every stage prompt.
export function dataBlock(dspSummary, espSummary) {
  return `

DSP DATA:
${dspSummary}

ESOTERIC DATA:
${espSummary}`;
}

// ── SOURCE INTEGRITY (deterministic) ────────────────────────────────────────
const SIGN_RE = 'Aries|Taurus|Gemini|Cancer|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces';
const ESP_TEXT = ['inquiry_frame', 'astrological_interpretation', 'numerological_interpretation', 'unified_emotional_synthesis', 'threshold_assessment', 'strategic_translation', 'limitation_statement'];
const NOT_NATAL = /(progress\w*|transit\w*|solar arc|return)\s*$/i;

const fmtDeg = (d) => `${Math.floor(d)}°${String(Math.round((d % 1) * 60)).padStart(2, '0')}′`;

function sentenceWindow(text, from, len) {
  const slice = text.slice(from, from + len);
  const stop = slice.search(/\.\s+[A-Z]|;|\n/);
  return stop >= 0 ? slice.slice(0, stop) : slice;
}

function degreeIn(s) {
  const m = s.match(/(\d{1,2})\s*(?:°|º|degrees?)\s*(?:(\d{1,2})\s*(?:'|′|minutes?))?/i);
  return m ? Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0) : null;
}

function natalSigns(text, body) {
  const found = new Set();
  const patterns = [
    new RegExp(`\\b${body}(?:\\s+(?:in|at)|:)\\s+(?:\\(?[\\d°º'′\\s]*\\)?\\s*)?(${SIGN_RE})`, 'g'),
    new RegExp(`\\b(${SIGN_RE})\\s+${body}\\b`, 'g'),
  ];
  for (const re of patterns) {
    for (const m of text.matchAll(re)) {
      if (!NOT_NATAL.test(text.slice(Math.max(0, m.index - 25), m.index))) found.add(m[1]);
    }
  }
  return [...found];
}

function ascendants(text) {
  const out = [];
  for (const m of text.matchAll(/\b(?:Ascendant|Rising)\b/g)) {
    const before = text.slice(Math.max(0, m.index - 30), m.index);
    const prior = before.match(new RegExp(`(${SIGN_RE})\\s+$`));
    if (prior) { out.push({ sign: prior[1], deg: null }); continue; }
    const after = sentenceWindow(text, m.index + m[0].length, 70);
    const next = after.match(new RegExp(`^[^A-Z]{0,40}?(${SIGN_RE})`));
    if (next) out.push({ sign: next[1], deg: degreeIn(after) });
  }
  return out;
}

function namedNumbers(text, label) {
  const found = new Set();
  for (const m of text.matchAll(new RegExp(`\\b${label}(?:\\s+[Nn]umber)?\\s*(?:of|is|=|:|\\()?\\s*(\\d{1,2})\\b`, 'g'))) found.add(Number(m[1]));
  for (const m of text.matchAll(new RegExp(`\\b(\\d{1,2})\\s+${label}\\b`, 'g'))) found.add(Number(m[1]));
  return [...found];
}

export function detectEspInconsistencies(esp) {
  if (!esp) return [];
  const text = ESP_TEXT.map((k) => esp[k] || '').join('\n');
  const issues = [];
  for (const body of ['Sun', 'Moon']) {
    const signs = natalSigns(text, body);
    if (signs.length > 1) issues.push(`natal ${body} sign stated as ${signs.join(' and ')}`);
  }
  const asc = ascendants(text);
  const ascSigns = [...new Set(asc.map((a) => a.sign))];
  const degs = asc.map((a) => a.deg).filter((d) => d != null);
  if (ascSigns.length > 1) issues.push(`Ascendant sign stated as ${ascSigns.join(' and ')}`);
  else if (degs.length > 1 && Math.max(...degs) - Math.min(...degs) > 2) issues.push(`Ascendant degree stated as ${[...new Set(degs.map(fmtDeg))].join(' and ')}`);
  for (const [label, name] of [['Expression', 'Expression number'], ['Life Path', 'Life Path number'], ['Soul Urge', 'Soul Urge number']]) {
    const values = namedNumbers(text, label);
    if (values.length > 1) issues.push(`${name} stated as ${values.join(' and ')}`);
  }
  const f = esp.computed_facts;
  if (f) {
    const check = (label, stated, computed) => {
      if (computed && stated.some((s) => s !== computed)) issues.push(`ESP text names the ${label} as ${stated.join(' and ')}; computed value: ${computed}`);
    };
    check('Sun sign', natalSigns(text, 'Sun'), f.sun?.sign);
    check('Moon sign', natalSigns(text, 'Moon'), f.moon?.sign);
    check('Ascendant sign', ascSigns, f.ascendant?.sign);
    check('Expression number', namedNumbers(text, 'Expression').map(String), f.numerology?.expression != null ? String(f.numerology.expression) : null);
    check('Life Path number', namedNumbers(text, 'Life Path').map(String), f.numerology?.life_path != null ? String(f.numerology.life_path) : null);
  }
  return issues;
}

function factsLine(f) {
  const pos = (label, p) => (p?.formatted ? `${label} ${p.formatted}` : null);
  const n = f.numerology || {};
  return [
    pos('Sun', f.sun), pos('Moon', f.moon), pos('Ascendant', f.ascendant), pos('Midheaven', f.midheaven),
    n.life_path != null ? `Life Path ${n.life_path}` : null,
    n.expression != null ? `Expression ${n.expression}` : null,
    n.soul_urge != null ? `Soul Urge ${n.soul_urge}` : null,
  ].filter(Boolean).join(' · ');
}

export function buildSourceIntegrity(esp) {
  const lines = ['SOURCE INTEGRITY (deterministic checks — data-quality facts, never personality findings):'];
  lines.push(esp?.dsp_conditioned === false
    ? '- ESP independence: the ESP was generated from birth data only, without access to the DSP.'
    : '- ESP independence: this ESP was produced by a generator version that placed up to the first 600 characters of the DSP executive summary into its prompts. Agreement on themes present in that summary is NOT independent corroboration and must not be presented as convergence.');
  const issues = detectEspInconsistencies(esp);
  lines.push(issues.length
    ? `- ESP internal inconsistencies: ${issues.join('; ')}. Do not build any convergence or divergence point, personality inference or prediction on these values; name them as limitations.`
    : '- ESP internal inconsistencies: none detected by the deterministic checks.');
  lines.push(isSmeAssessed(esp?.sme_validation)
    ? `- ESP SME validation: assessed against the generated reading (${esp.sme_validation.question_set}) — ${esp.execution_status}.`
    : `- ESP SME validation: NOT ASSESSED — ${NOT_ASSESSED_NOTE}. Never cite the ESP's compliance label, in either direction, as evidence about its quality.`);
  if (esp?.computed_facts) lines.push(`- Deterministically computed ESP facts (authoritative wherever the ESP text disagrees): ${factsLine(esp.computed_facts)}.`);
  return lines.join('\n');
}

// ── EVIDENCE BASIS (deterministic; stages 7–9) ──────────────────────────────
const MODULE_LABELS = {
  stylometric_fingerprint: 'Stylometric Fingerprint',
  cognitive_architecture: 'Cognitive Architecture',
  psychomotor_state: 'Psychomotor State',
  affective_state: 'Affective State',
  behavioral_loop: 'Behavioral Loop',
};

// Mirrors src/lib/media/evidenceStatus.js (the worker cannot import src/).
function affectiveStatus(result) {
  if (result.evidence_status) return result.evidence_status;
  const media = (result.evidence_coverage?.source_dispositions || []).filter((d) => d.kind === 'media' && d.measurements);
  if (!media.length) return null;
  const measured = media.some((d) => (d.measurements.speech_ms || 0) > 0 || (d.measurements.faces || []).length > 0 ||
    (d.measurements.decisions && Object.keys(d.measurements.decisions).length > 0));
  if (measured) return 'measured';
  return media.some((d) => /^ok/.test(d.measurements.channels?.transcript || '')) ? 'transcript_only' : 'no_measurable_signal';
}

export function buildEvidenceBasis(subject) {
  const results = subject.analysis_results || {};
  const lines = Object.entries(MODULE_LABELS).map(([key, label]) => {
    const r = results[key];
    if (!r) return `- ${label}: no result (no evidence of this kind was analyzed)`;
    const c = r.evidence_coverage;
    const coverage = c
      ? `${c.processed_count}/${c.total_sources} sources analyzed${c.partial_count ? ` (${c.partial_count} partial)` : ''}${c.failed_count ? `, ${c.failed_count} failed` : ''}`
      : 'coverage not recorded (result predates coverage accounting)';
    const status = key === 'affective_state' ? affectiveStatus(r) : null;
    if (status === 'no_measurable_signal') {
      return `- ${label}: ${coverage}; NO MEASURABLE SIGNAL — contributes no psychological evidence; any certainty it states concerns the absence of signal, not the subject`;
    }
    const confidence = typeof r.confidence === 'number' ? `module confidence ${r.confidence}` : 'module confidence not stated';
    return `- ${label}: ${coverage}; ${confidence}${status === 'transcript_only' ? '; transcript only — no measured vocal or facial signal' : ''}`;
  });
  return `EVIDENCE BASIS (deterministic summary of the analysis modules that fed the DSP):\n${lines.join('\n')}`;
}

// ── COMPLETED SYNTHESIS (stages 8–9 consume earlier validated outputs) ──────
export function formatConvergenceMap(map) {
  const lines = [`Overall lens alignment: ${map.overall_alignment_score}/100`];
  lines.push(`Convergence points (${map.convergence_points.length}):`);
  map.convergence_points.forEach((p, i) => lines.push(`${i + 1}. [${p.domain}] confidence ${p.confidence}/100 — DSP: ${p.dsp_evidence} | ESP: ${p.esoteric_evidence} | Significance: ${p.significance}`));
  if (map.convergence_shortfall) lines.push(`Convergence shortfall basis: ${map.convergence_shortfall}`);
  lines.push(`Divergence points (${map.divergence_points.length}) — unresolved tensions the assessment must account for:`);
  map.divergence_points.forEach((p, i) => lines.push(`${i + 1}. [${p.domain}] tension ${p.tension_value} — DSP: ${p.dsp_position} | ESP: ${p.esoteric_position} | Arbitration: ${p.arbitration}`));
  if (map.divergence_shortfall) lines.push(`Divergence shortfall basis: ${map.divergence_shortfall}`);
  return lines.join('\n');
}

export function completedSynthesisBlock(draft, { includeFinal = false } = {}) {
  const sections = NARRATIVE_SECTIONS.map(([key, title]) => `${title}:\n${draft[key]}`).join('\n\n');
  return `

COMPLETED SYNTHESIS — validated outputs of the earlier stages (build on them; do not contradict them silently):

${sections}

VALIDATED CONVERGENCE MAP:
${formatConvergenceMap(draft.convergence_map)}${includeFinal ? `

FINAL UNIFIED ASSESSMENT:
${draft.final_unified_assessment}` : ''}`;
}

// ── HELPER: Build structured DSP summary (moved verbatim from entry.ts) ─────
export function buildDSPSummary(dsp) {
  const parts = [];

  parts.push(`CLASSIFICATION: ${dsp.classification || 'Not classified'}`);
  parts.push(`CONFIDENCE: ${Number.isFinite(dsp.confidence_score) ? `${dsp.confidence_score}%` : 'not stated'} — ${dsp.confidence_justification || 'No justification'}`);

  if (dsp.executive_summary) {
    parts.push(`\nEXECUTIVE SUMMARY:\n${dsp.executive_summary}`);
  }

  if (dsp.personality_matrix) {
    const traits = ['openness', 'conscientiousness', 'extraversion', 'agreeableness', 'neuroticism'];
    const traitLines = traits.map(tr => {
      const d = dsp.personality_matrix[tr];
      if (!d) return null;
      return `  ${tr.toUpperCase()}: ${d.score}/100 (${d.label}) — ${d.evidence || 'No evidence'}`;
    }).filter(Boolean);
    if (traitLines.length) {
      parts.push(`\nPERSONALITY MATRIX (Big Five):\n${traitLines.join('\n')}`);
    }
  }

  if (dsp.cognitive_architecture) {
    const ca = dsp.cognitive_architecture;
    const caLines = [];
    if (ca.thinking_style) caLines.push(`  Thinking Style: ${ca.thinking_style}`);
    if (ca.epistemic_requirements) caLines.push(`  Epistemic Requirements: ${ca.epistemic_requirements}`);
    if (ca.defense_mechanisms) caLines.push(`  Defense Mechanisms: ${ca.defense_mechanisms}`);
    if (ca.sub_sections?.length) {
      ca.sub_sections.forEach(s => caLines.push(`  ${s.title}: ${s.content}`));
    }
    if (caLines.length) parts.push(`\nCOGNITIVE ARCHITECTURE:\n${caLines.join('\n')}`);
  }

  if (dsp.behavioral_patterns?.length) {
    const bpLines = dsp.behavioral_patterns.map(p => `  [${p.label}] ${p.description} (Context: ${p.context})`);
    parts.push(`\nBEHAVIORAL PATTERNS:\n${bpLines.join('\n')}`);
  }

  if (dsp.action_response_matrix?.length) {
    // Full subject-simulation fidelity: the trajectory SEQUENCE is the product,
    // not the probability. Reducing these to "trigger → outcome → 82%" would
    // discard the architecture-derived forward model the DSP just built.
    const armLines = dsp.action_response_matrix.map((p, i) => {
      const lines = [];
      const prob = p.probability ? `${p.probability}%` : '?';
      const ci = p.confidence_interval ? ` [range: ${p.confidence_interval.lower}-${p.confidence_interval.upper}]` : '';
      lines.push(`  SIMULATION ${i + 1} — SCENARIO: ${p.trigger || p.scenario || '?'}`);
      if (p.inference_class) lines.push(`    Inference class: ${p.inference_class}`);
      if (p.context) lines.push(`    Context: ${p.context}`);
      if (p.observed_basis) lines.push(`    Observed basis (mechanism source): ${p.observed_basis}`);
      if (p.architecture_mechanism) lines.push(`    Architecture mechanism: ${p.architecture_mechanism}`);
      if (p.trajectory?.length) {
        lines.push(`    Predicted trajectory:`);
        p.trajectory.forEach((step, si) => lines.push(`      ${si + 1}. ${step}`));
      }
      if (p.branches?.length) {
        lines.push(`    Alternative branches:`);
        p.branches.forEach(b => lines.push(`      IF ${b.condition} → ${b.path}`));
      }
      if (p.accelerants) lines.push(`    Accelerants: ${p.accelerants}`);
      if (p.interrupters) lines.push(`    Interrupters: ${p.interrupters}`);
      if (p.least_certain) lines.push(`    Least certain: ${p.least_certain}`);
      lines.push(`    Headline outcome: ${p.predicted_behavior || p.response || '?'} (P=${prob}${ci})`);
      if (p.temporal_factors) lines.push(`    Temporal factors: ${p.temporal_factors}`);
      return lines.join('\n');
    });
    parts.push(`\nSUBJECT SIMULATIONS (architecture run forward — the sequence is the product, probability is supporting information):\n${armLines.join('\n')}`);
  }

  if (dsp.motivations?.length) parts.push(`\nMOTIVATIONS: ${dsp.motivations.join('; ')}`);
  if (dsp.fears?.length) parts.push(`FEARS: ${dsp.fears.join('; ')}`);

  if (dsp.final_assessment) {
    parts.push(`\nFINAL ASSESSMENT:\n${dsp.final_assessment}`);
  }

  return parts.join('\n');
}

// ── HELPER: Build structured Esoteric summary (moved verbatim from entry.ts) ─
export function buildEsotericSummary(esp) {
  const parts = [];

  parts.push(`FIDELITY: ${esp.input_fidelity || 'UNKNOWN'}`);
  parts.push(`EXECUTION STATUS: ${smeStatusLabel(esp)}`);
  parts.push(`DATE: ${esp.date_executed || 'Unknown'}`);

  if (esp.inquiry_frame) parts.push(`\nINQUIRY FRAME:\n${esp.inquiry_frame}`);
  if (esp.astrological_interpretation) parts.push(`\nASTROLOGICAL INTERPRETATION (Node Alpha):\n${esp.astrological_interpretation}`);
  if (esp.numerological_interpretation) parts.push(`\nNUMEROLOGICAL INTERPRETATION (Node Beta):\n${esp.numerological_interpretation}`);
  if (esp.unified_emotional_synthesis) parts.push(`\nUNIFIED EMOTIONAL SYNTHESIS:\n${esp.unified_emotional_synthesis}`);
  if (esp.threshold_assessment) parts.push(`\nTHRESHOLD ASSESSMENT:\n${esp.threshold_assessment}`);
  if (esp.strategic_translation) parts.push(`\nSTRATEGIC TRANSLATION:\n${esp.strategic_translation}`);
  if (esp.limitation_statement) parts.push(`\nLIMITATION STATEMENT:\n${esp.limitation_statement}`);

  const v = esp.sme_validation;
  if (isSmeAssessed(v)) {
    const checks = SME_CRITERIA.map(([key, label]) =>
      `${label}: ${v[key] ? 'PASS' : 'FAIL'}${typeof v.probabilities?.[key] === 'number' ? ` (P=${v.probabilities[key]})` : ''}`);
    parts.push(`\nSME VALIDATION (${v.question_set}, assessed against this reading): ${v.execution_status}\n  ${checks.join('\n  ')}`);
  } else if (v) {
    parts.push('\nSME VALIDATION: NOT ASSESSED (see SOURCE INTEGRITY)');
  }

  return parts.join('\n');
}