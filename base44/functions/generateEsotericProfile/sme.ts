import { experimental_evaluate as evaluate } from 'npm:ai@7.0.105';
import { createTypeSafeAi } from 'npm:@ai-sdk/typesafe-ai@3.0.4';
import { SME_CRITERIA } from '../../shared/smeValidation.ts';

// ─── CP-012 §4.20 SME VALIDATION (correction 2026-12-26) ────────────────────
// Judges the reading that was actually generated, after generation, with the
// platform's evaluation model. Until this correction the label came from a
// generation call that ran in parallel with the reading and never saw it.
// Fixed, versioned question set, so labels stay comparable across subjects.
// The status is derived here, deterministically; no model chooses it.

export const SME_QUESTION_SET = 'cp012-sme-v1';
const PASS_THRESHOLD = 0.5; // probability the criterion is met; at or above passes
const READING = ['inquiry_frame', 'astrological_interpretation', 'numerological_interpretation', 'unified_emotional_synthesis', 'threshold_assessment', 'strategic_translation', 'limitation_statement'];

const QUESTIONS = {
  astrology_governed_timing: {
    type: 'boolean',
    instructions: 'Does astrology govern the timing in this reading?',
    criteria: {
      true: 'Claims about what is active now, when it began and when it shifts are anchored to named astrological mechanisms (transits, progressions, returns or cycles) with degrees, aspects or dates.',
      false: 'Timing is asserted without an astrological mechanism, or astrology is used only to describe static character.',
    },
  },
  numerology_governed_structure: {
    type: 'boolean',
    instructions: 'Does numerology govern the structural analysis in this reading?',
    criteria: {
      true: "The life-path lesson, recurring structures and the current cycle position are derived from the subject's stated numbers (Life Path, Expression, Soul Urge, Personal Year, pinnacles or challenges).",
      false: 'Numbers are only listed, or the structure is asserted without being derived from them.',
    },
  },
  emotional_depth_prioritized: {
    type: 'boolean',
    instructions: 'Does this reading prioritize emotional and psychodynamic depth?',
    criteria: {
      true: "It centers the subject's emotional patterns, core defenses, developmental task and relational mechanisms, and explains how they operate.",
      false: 'It stays at surface traits, events or predictions without explaining the emotional mechanisms.',
    },
  },
  practical_translation_achieved: {
    type: 'boolean',
    instructions: 'Does this reading translate its findings into practical guidance?',
    criteria: {
      true: 'It gives concrete, specific behavioral, relational and developmental implications tied to its analysis.',
      false: 'Guidance is absent, vague or generic.',
    },
  },
  generic_horoscope_drift_avoided: {
    type: 'boolean',
    instructions: 'Does this reading avoid generic horoscope drift?',
    criteria: {
      true: "Its statements are specific to this subject's computed placements and numbers and would not fit almost anyone.",
      false: 'It relies on vague, flattering or universally applicable statements, or on sun-sign stereotypes.',
    },
  },
};

function readingState(profile) {
  const f = profile.computed_facts || {};
  const n = f.numerology || {};
  return {
    protocol: 'CP-012-O-D-ESP esoteric reading: astrology governs timing, numerology governs structure.',
    computed_facts: {
      sun: f.sun?.formatted ?? null, moon: f.moon?.formatted ?? null,
      ascendant: f.ascendant?.formatted ?? null, midheaven: f.midheaven?.formatted ?? null,
      life_path: n.life_path ?? null, expression: n.expression ?? null,
      soul_urge: n.soul_urge ?? null, personal_year: n.personal_year ?? null,
    },
    reading: Object.fromEntries(READING.map((k) => [k, profile[k] ?? ''])),
  };
}

export async function assessReading(base44, profile) {
  const { baseURL, token, headers } = base44.asServiceRole.aiGateway.connection({ provider: 'typesafe' });
  const typesafe = createTypeSafeAi({ baseURL, apiKey: token, headers });
  let result;
  try {
    result = await evaluate({
      model: typesafe.evaluationModel('jev'),
      maxRetries: 0, // never replay a billed request
      abortSignal: AbortSignal.timeout(90_000),
      state: readingState(profile),
      questions: QUESTIONS,
    });
  } catch (e) {
    throw new Error(`SME validation failed; nothing was saved: ${e.message}`);
  }

  const checks = {};
  const probabilities = {};
  for (const [key] of SME_CRITERIA) {
    const p = result?.answers?.[key]?.probability;
    if (typeof p !== 'number' || !(p >= 0 && p <= 1)) {
      throw new Error(`SME validation failed; nothing was saved: no probability returned for ${key}`);
    }
    probabilities[key] = Math.round(p * 100) / 100;
    checks[key] = probabilities[key] >= PASS_THRESHOLD;
  }
  return {
    ...checks,
    execution_status: Object.values(checks).every(Boolean) ? 'COMPLIANT' : 'NONCOMPLIANT',
    question_set: SME_QUESTION_SET,
    probabilities,
    assessed_at: new Date().toISOString(),
  };
}