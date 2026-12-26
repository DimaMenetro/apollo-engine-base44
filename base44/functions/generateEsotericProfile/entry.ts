import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { describeErrors } from '../../shared/convergenceContract.ts';
import { computeFacts, factsPromptBlock, GENERATOR_VERSION } from './facts.ts';
import { validateGeneratedProfile } from './validate.ts';
import { assessReading } from './sme.ts';

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { subject_id, revalidate } = await req.json().catch(() => ({}));
    if (!subject_id) return Response.json({ error: 'subject_id required' }, { status: 400 });

    const subjects = await base44.asServiceRole.entities.Subject.filter({ id: subject_id });
    const subject = subjects?.[0];
    if (!subject) return Response.json({ error: 'Subject not found' }, { status: 404 });

    // ── Ownership guard: enforce RLS boundary manually since we use asServiceRole ──
    // Only the creator or an admin may read/regenerate this subject's esoteric profile.
    if (subject.created_by_id !== user.id && user.role !== 'admin') {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Re-assess the stored reading only, without regenerating it. Limited to
    // readings generated from birth data alone with computed facts (Phase 9 or
    // later); older readings must be regenerated.
    if (revalidate) {
      const stored = subject.esoteric_profile;
      if (!stored?.computed_facts || stored.dsp_conditioned !== false) {
        return Response.json({ error: 'Only a profile generated from birth data alone (Phase 9 or later) can be re-assessed. Regenerate this profile instead.' }, { status: 409 });
      }
      const sme_validation = await assessReading(base44, stored);
      const esotericProfile = { ...stored, sme_validation, execution_status: sme_validation.execution_status };
      await base44.asServiceRole.entities.Subject.update(subject_id, { esoteric_profile: esotericProfile });
      return Response.json({ success: true, esoteric_profile: esotericProfile });
    }

    const inputs = subject.esoteric_inputs || {};
    const { full_birth_name, date_of_birth, place_of_birth, time_of_birth, timeframe, mode, focus } = inputs;

    if (!full_birth_name || !date_of_birth || !place_of_birth) {
      return Response.json({
        error: 'HALTED: Missing required inputs. Required: full birth name, date of birth, place of birth.',
        missing: { full_birth_name: !full_birth_name, date_of_birth: !date_of_birth, place_of_birth: !place_of_birth }
      }, { status: 400 });
    }

    const fidelityState = time_of_birth ? 'FULL' : 'REDUCED-FIDELITY';
    const subjectName = subject.name || 'Unknown Subject';
    const executionMode = mode || 'PRESENT-STATE';

    // Phase 9: generated from birth data only. The DSP is no longer placed in
    // the prompts (it was silently truncated to 600 chars and made DSP–ESP
    // agreement non-independent). Natal and numerological facts are computed
    // once, deterministically, and shared by all four calls.
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    const facts = await computeFacts(inputs, now);

    const baseParams = `Subject: ${subjectName}
Full Birth Name: ${full_birth_name}
Date of Birth: ${date_of_birth}
Time of Birth: ${time_of_birth || 'Not provided — Reduced-Fidelity'}
Place of Birth: ${place_of_birth}
Mode: ${executionMode}
CURRENT DATE: ${today} — Year: ${currentYear}, Month: ${currentMonth}. Use ONLY this date for all transit and progression estimates. Do NOT use any other year.${timeframe ? `\nTimeframe: ${timeframe}` : ''}${focus ? `\nFocus: ${focus}` : ''}\n\n${factsPromptBlock(facts)}`;

    const llm = (prompt, schema) => base44.asServiceRole.integrations.Core.InvokeLLM({
      model: 'gemini_3_flash',
      prompt,
      response_json_schema: { type: 'object', additionalProperties: false, required: Object.keys(schema), properties: schema }
    });

    // ── ALL 4 CALLS in a SINGLE parallel batch ──
    // The four calls are mutually independent (they only share baseParams), so running
    // them in one Promise.all makes total wall-time ≈ the slowest single call instead of
    // slowest(A,B) + slowest(C,D). This halves execution time and keeps the synchronous
    // request comfortably under the gateway timeout that was causing 504 errors.
    const [rA, rB, rC, rD] = await Promise.all([

      // A: Inquiry Frame + Calculations
      llm(`CP-012 PHASE I–II\n${baseParams}\n\nINSTRUCTION: Proceed immediately. Do NOT ask clarifying questions. Use the tropical zodiac, Placidus houses and Pythagorean numerology.\n\nPHASE I: Open the inquiry frame with a short "Natal facts" paragraph that restates the Sun, Moon, Ascendant, Midheaven and numerology values exactly as given in DETERMINISTIC FACTS (never recalculate or alter them; do not reproduce these instructions, the subject header or the current-date line). For placements not listed there, give your best estimates and label each one approximate.\n\nPHASE II — Inquiry Frame: Answer these 3 questions with analytical depth (2 paragraphs each):\n1. What emotional pattern / developmental task is currently activated?\n2. Is subject in rupture, reintegration, plateau, or threshold transit?\n3. Which relational/identity pattern is repeating and what mechanism drives it now?\nNo vague symbolic language. Every claim anchored to a specific planetary or numerological mechanism.`,
        { inquiry_frame: { type: 'string' } }),

      // B: Astrological + Numerological Interpretation
      llm(`CP-012 PHASE III–IV\n${baseParams}\n\nINSTRUCTION: Proceed immediately. Do NOT ask clarifying questions. The DETERMINISTIC FACTS above are authoritative: use them exactly and never contradict them. Transits, progressions and unlisted placements are model estimates: label them approximate.\n\nPHASE III — Astrological Interpretation (Node Alpha): Time-governed psychodynamic map. Current transits and progressions that are active now. Reference specific degrees and aspects. 3 tight paragraphs.\n\nPHASE IV — Numerological Interpretation (Node Beta): Structural cycle architecture. Life Path lesson, current pinnacle/challenge, personal year meaning. 2 tight paragraphs.\n\nNo vague language. Every claim mechanistically grounded.`,
        { astrological_interpretation: { type: 'string' }, numerological_interpretation: { type: 'string' } }),

      // C: Synthesis + Threshold + Strategic
      llm(`CP-012 PHASE V–VII\n${baseParams}\n\nINSTRUCTION: Proceed immediately. Do NOT ask clarifying questions. Use standard astrological and numerological assumptions.\n\nPHASE V–VI — Unified Emotional Synthesis: Reconcile astrology (timing) and numerology (structure) into one subject model. Dominant emotional pattern, core defense, relational pattern, current threshold state. If divergent, declare tension explicitly. 3 paragraphs.\n\nPHASE VI — Threshold Assessment: Current phase (rupture/reintegration/plateau/threshold transit). What is being crossed, what this period demands. 2 paragraphs.\n\nPHASE VII — Strategic Translation: Concrete behavioral, relational, and developmental implications. Specific and practical. 2 paragraphs.`,
        { unified_emotional_synthesis: { type: 'string' }, threshold_assessment: { type: 'string' }, strategic_translation: { type: 'string' } }),

      // D: Limitation Statement. The SME validation is not generated here: this
      // call never sees the reading. It is assessed after generation (sme.ts).
      llm(`CP-012 PHASE VIII\n${baseParams}\n\nINSTRUCTION: Proceed immediately. Do NOT ask clarifying questions.\n\nLIMITATION STATEMENT: In 1 paragraph, describe the material constraints affecting confidence in this reading — missing TOB impact, calculation approximations, fidelity caveats. State which values were computed deterministically and which are model estimates.`,
        { limitation_statement: { type: 'string' } }),
    ]);

    const unwrap = (r) => r?.response ?? r;
    const [a, b, c, d] = [unwrap(rA), unwrap(rB), unwrap(rC), unwrap(rD)];

    // Validate before persisting: a successful response alone is not a profile.
    // On failure nothing is written, so the previous profile stays intact.
    const generated = { ...a, ...b, ...c, ...d };
    const problems = validateGeneratedProfile(generated);
    if (problems.length) {
      return Response.json({ error: `Esoteric Profile generation failed validation; nothing was saved: ${describeErrors(problems)}` }, { status: 502 });
    }

    // CP-012 §4.20 judged on the reading itself, after generation. If the
    // assessment fails, nothing is saved and the previous profile stays intact.
    const sme_validation = await assessReading(base44, { ...generated, computed_facts: facts });

    const esotericProfile = {
      ...generated,
      sme_validation,
      input_fidelity: fidelityState,
      execution_status: sme_validation.execution_status,
      date_executed: new Date().toISOString().split('T')[0],
      include_in_dsp: subject.esoteric_profile?.include_in_dsp || false,
      generator_version: GENERATOR_VERSION,
      dsp_conditioned: false,
      computed_facts: facts,
    };

    await base44.asServiceRole.entities.Subject.update(subject_id, {
      esoteric_profile: esotericProfile
    });

    return Response.json({ success: true, esoteric_profile: esotericProfile });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}