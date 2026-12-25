import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { waitUntil } from 'base44:runtime';
import { CONVERGENCE_MAP_SCHEMA, validateConvergenceMap, finalizeConvergenceMap, describeErrors } from '../../shared/convergenceContract.ts';
import { dspRevision, espRevision } from '../../shared/sourceRevision.ts';
import {
  CONTRACT_VERSION, StageError, stageSchema, narrativeProperty, validateNarrative, validateConfidence,
  assertValid, assertDependencies, validateForPromotion,
} from './contract.ts';
import * as context from './context.ts';

/**
 * processDossierJobs — The queue worker (FIVE-STAGE Opus pipeline).
 *
 * TWO ENTRY MODES:
 *   1. Immediate kick from enqueueDossierSynthesis / the previous stage with
 *      { job_id } — processes that one job right away.
 *   2. Scheduled tick with no payload — the safety net. Scans for queued jobs
 *      (and stale-running jobs whose worker died) and processes a small batch.
 *
 * WHY FIVE STAGES:
 *   A single Opus synthesis call on the full DSP+ESP context runs ~180s, which
 *   exceeds the deterministic 120s proxy read timeout. Retry-grinding is NOT a
 *   solution — the wall is deterministic, so reliability requires each single
 *   Opus call to finish BELOW it. Opus generation time scales with OUTPUT
 *   length, and each dense woven section is ~6k chars; three per call measured
 *   ~123s (still over the wall). So we split to ONE output unit per call —
 *   nine sequential passes:
 *
 *     identity               → section 1 (unified identity portrait)
 *     psychodynamic          → section 2 (psychodynamic architecture)
 *     personality            → section 3 (personality & archetypal resonance)
 *     behavioral             → section 4 (behavioral topology)
 *     predictive             → section 5 (predictive convergence model)
 *     drivers                → section 6 (core drivers & shadow material)
 *     convergence_map        → convergence/divergence analysis
 *     final_assessment       → the single-voice definitive portrait
 *     confidence_methodology → synthesis confidence + methodology note; COMPLETE
 *
 *   FIDELITY IS PRESERVED ABSOLUTELY: every stage receives the identical full
 *   context (systemContext + dspSummary + espSummary). No summarization, no
 *   trimming, no schema simplification. Model is EVIDENCE-ADAPTIVE: Opus 4.8
 *   for dense subjects, Sonnet for light ones (see pickSynthesisModel).
 *
 * EXECUTION MODEL:
 *   Runs as service-role. Ownership was enforced at enqueue time; this worker
 *   trusts the queue and does NOT re-check RLS (operator constraint #1).
 *
 *   Race-safe claim (constraint #3): a job is processed only if this worker
 *   transitions it queued -> running. We re-read immediately before flipping
 *   and skip any job already claimed by another tick.
 *
 *   Each stage persists ONLY its own fields into Subject.unified_dossier_draft
 *   (merged over a fresh re-read so no stage clobbers a prior stage's output),
 *   then advances job.stage and requeues with a fresh attempt budget. The final
 *   stage promotes the complete draft and sets dossier_status = 'complete'.
 *
 * CONTRACT (Phase 9 — "the schema IS the contract"):
 *   • Every stage schema is fully required; every output is validated BEFORE it
 *     is written. A successful API response alone never advances a stage.
 *   • A failed validation names the stage, field paths and reasons, keeps the
 *     draft's completed stages, and retries only that stage (attempts cap).
 *   • The job carries the DSP/ESP revisions the operator asked to synthesize;
 *     the draft is bound to the job and those revisions at stage 1; every stage
 *     and the promotion re-verify them (same-day revisions included). Revision
 *     or binding mismatches fail immediately — retries cannot fix them.
 *   • Stages 8–9 consume the validated sections 1–6 and convergence map.
 *   • Promotion re-validates the complete dossier; the live dossier is never
 *     replaced by an invalid draft and is untouched by any failure.
 */

const STALE_RUNNING_MS = 5 * 60 * 1000; // running longer than this = presumed-dead worker, reclaimable

// Ordered pipeline — ONE Opus output unit per stage. Each stage advances to the
// next; the last stage completes.
const STAGE_ORDER = [
  'identity',
  'psychodynamic',
  'personality',
  'behavioral',
  'predictive',
  'drivers',
  'convergence_map',
  'final_assessment',
  'confidence_methodology',
];

// Platform handler contract: `export default async function (req)`. The queue
// logic stays in handleRequest, unchanged in structure.
export default async function (req) {
  return handleRequest(req);
}

const handleRequest = (async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // ── AUTHORIZATION GATE (CWE-306 fix) ──────────────────────────────────
    // This worker mutates job state and runs high-cost Opus calls. It must
    // never be triggerable by an anonymous caller. Two authorized paths:
    //   (a) a valid pre-shared worker secret (internal invokes + scheduler), or
    //   (b) an authenticated admin (manual operator kick).
    // Everyone else is rejected BEFORE any candidate is gathered or claimed.
    const workerSecret = Deno.env.get('WORKER_SECRET');
    const providedSecret = req.headers.get('X-Worker-Secret');
    const secretOk = !!workerSecret && providedSecret === workerSecret;

    let adminOk = false;
    if (!secretOk) {
      try {
        const caller = await base44.auth.me();
        adminOk = caller?.role === 'admin';
      } catch (_) {
        adminOk = false;
      }
    }

    if (!secretOk && !adminOk) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let job_id = null;
    try {
      const body = await req.json();
      job_id = body?.job_id ?? null;
    } catch (_) {
      job_id = null; // scheduled tick has no body
    }

    const svc = base44.asServiceRole;
    const processed = [];

    // ── Gather candidate jobs ─────────────────────────────────────────────
    let candidates = [];
    if (job_id) {
      const j = await svc.entities.DossierJob.filter({ id: job_id });
      if (j?.[0]) candidates = [j[0]];
    } else {
      const queued = await svc.entities.DossierJob.filter({ status: 'queued' });
      const running = await svc.entities.DossierJob.filter({ status: 'running' });
      // Reclaim running jobs whose worker died (started too long ago).
      const now = Date.now();
      const stale = (running || []).filter(j => {
        const started = j.started_at ? new Date(j.started_at).getTime() : 0;
        return started && (now - started) > STALE_RUNNING_MS;
      });
      candidates = [...(queued || []), ...stale].slice(0, 3); // small batch
    }

    for (const candidate of candidates) {
      // ── RACE-SAFE CLAIM: re-read, verify still claimable, then flip. ────
      const fresh = (await svc.entities.DossierJob.filter({ id: candidate.id }))?.[0];
      if (!fresh) continue;

      const isClaimable =
        fresh.status === 'queued' ||
        (fresh.status === 'running' &&
          fresh.started_at &&
          (Date.now() - new Date(fresh.started_at).getTime()) > STALE_RUNNING_MS);

      if (!isClaimable) continue; // another worker already took it

      // ── ATTEMPTS CAP AT CLAIM (zombie-loop fix) ─────────────────────────
      // A worker killed mid-flight never reaches the catch block, so the cap
      // must also be enforced HERE — otherwise a deterministically-failing
      // stage gets reclaimed forever and the Subject shows 'running' eternally.
      if ((fresh.attempts || 0) >= (fresh.max_attempts || 5)) {
        const capMsg = `Synthesis stopped at stage '${fresh.stage}' after ${fresh.attempts} attempts — the worker died or timed out repeatedly at this stage.`;
        await svc.entities.DossierJob.update(fresh.id, {
          status: 'failed',
          completed_at: new Date().toISOString(),
          error: capMsg,
        });
        await svc.entities.Subject.update(fresh.subject_id, {
          dossier_status: 'failed',
          dossier_error: capMsg,
        });
        processed.push({ job_id: fresh.id, result: 'failed_attempts_cap', stage: fresh.stage });
        continue;
      }

      const stage = STAGE_ORDER.includes(fresh.stage) ? fresh.stage : 'identity';

      const claimed = await svc.entities.DossierJob.update(fresh.id, {
        status: 'running',
        attempts: (fresh.attempts || 0) + 1,
        started_at: new Date().toISOString(),
        error: '',
      });

      // Persist "work has started" BEFORE the expensive LLM synthesis begins.
      // If this worker dies mid-flight, the Subject stays at 'running' — the UI
      // and logs then show exactly where it stopped. job.started_at (above) is
      // the authoritative forensic anchor for stale-worker reclaim.
      await svc.entities.Subject.update(claimed.subject_id, {
        dossier_status: 'running',
        dossier_error: '',
      });

      // ── Execute ONE stage (one Opus call, well under 120s) ─────────────
      try {
        const subject = (await svc.entities.Subject.filter({ id: claimed.subject_id }))?.[0];
        if (!subject) throw new StageError('Subject not found for job', false);

        await runStage(svc, claimed, subject, stage);

        const nextIndex = STAGE_ORDER.indexOf(stage) + 1;
        const isFinal = nextIndex >= STAGE_ORDER.length;

        if (isFinal) {
          // Last stage (confidence_methodology) already set dossier_status='complete'.
          await svc.entities.DossierJob.update(claimed.id, {
            status: 'complete',
            completed_at: new Date().toISOString(),
            error: '',
          });
          processed.push({ job_id: claimed.id, result: 'complete', stage });
        } else {
          const nextStage = STAGE_ORDER[nextIndex];
          await svc.entities.DossierJob.update(claimed.id, {
            status: 'queued',
            stage: nextStage,
            attempts: 0, // fresh attempt budget per stage
            error: '',
          });
          // Subject stays 'running' — synthesis is still in progress.
          // Re-kick immediately so the next stage starts within seconds.
          // waitUntil keeps the worker alive until the kick is sent; a failed
          // kick is harmless — the safety-net tick claims the queued stage.
          waitUntil(Promise.resolve()
            .then(() => svc.functions.invoke('processDossierJobs', { job_id: claimed.id }, { headers: { 'X-Worker-Secret': Deno.env.get('WORKER_SECRET') || '' } }))
            .catch(() => { /* safety-net tick covers this */ }));
          processed.push({ job_id: claimed.id, result: `${stage}_done_queued_${nextStage}` });
        }

      } catch (err) {
        const attempts = claimed.attempts || 1;
        const maxAttempts = claimed.max_attempts || 5;
        // Non-retryable (source revision changed, draft bound to another job,
        // required earlier output missing): fail now instead of burning retries.
        const terminal = err?.retryable === false;
        const message = `[stage: ${stage}] ${err.message || 'Synthesis failed'}${terminal ? ' (not retried: a retry cannot fix this)' : ''}`;

        if (terminal || attempts >= maxAttempts) {
          await svc.entities.DossierJob.update(claimed.id, {
            status: 'failed',
            completed_at: new Date().toISOString(),
            error: message,
          });
          await svc.entities.Subject.update(claimed.subject_id, {
            dossier_status: 'failed',
            dossier_error: message,
          });
          processed.push({ job_id: claimed.id, result: 'failed', stage, error: message });
        } else {
          // Return to queue for a later scheduled retry — the CURRENT stage retries,
          // preserving all fields already persisted by earlier stages.
          await svc.entities.DossierJob.update(claimed.id, {
            status: 'queued',
            error: message,
          });
          await svc.entities.Subject.update(claimed.subject_id, {
            dossier_status: 'queued',
            dossier_error: '',
          });
          processed.push({ job_id: claimed.id, result: 'retry_queued', stage, attempts, error: message });
        }
      }
    }

    return Response.json({ processed_count: processed.length, processed });

  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});


// ── STAGE DISPATCH ──────────────────────────────────────────────────────────
// Source revisions and job/draft binding are verified BEFORE any LLM call, so a
// mismatch costs nothing and can never reach the draft or the live dossier.
async function runStage(svc, job, subject, stage) {
  await verifySources(svc, job, subject, stage);
  switch (stage) {
    case 'identity':               return runIdentity(svc, job, subject);
    case 'psychodynamic':          return runPsychodynamic(svc, job, subject);
    case 'personality':            return runPersonality(svc, job, subject);
    case 'behavioral':             return runBehavioral(svc, job, subject);
    case 'predictive':             return runPredictive(svc, job, subject);
    case 'drivers':                return runDrivers(svc, job, subject);
    case 'convergence_map':        return runConvergenceMap(svc, job, subject);
    case 'final_assessment':       return runFinalAssessment(svc, job, subject);
    case 'confidence_methodology': return runConfidenceMethodology(svc, job, subject);
    default: throw new StageError(`Unknown stage: ${stage}`, false);
  }
}

// ── SOURCE REVISION + JOB BINDING (Phase 9) ─────────────────────────────────
async function verifySources(svc, job, subject, stage) {
  if (!subject.dsp?.executive_summary || !subject.esoteric_profile?.execution_status) {
    throw new StageError('the DSP or the Esoteric Profile is missing on the subject', false);
  }
  const current = { dsp: await dspRevision(subject.dsp), esp: await espRevision(subject.esoteric_profile) };
  if (!job.dsp_revision || !job.esp_revision) {
    if (stage !== 'identity') throw new StageError('this job carries no source revision (it predates Phase 9); re-request synthesis', false);
    await svc.entities.DossierJob.update(job.id, { dsp_revision: current.dsp, esp_revision: current.esp });
    job.dsp_revision = current.dsp;
    job.esp_revision = current.esp;
  }
  if (current.dsp !== job.dsp_revision) {
    throw new StageError(`the DSP changed after this synthesis was requested (requested ${job.dsp_revision}, now ${current.dsp}); nothing was promoted — re-synthesize`, false);
  }
  if (current.esp !== job.esp_revision) {
    throw new StageError(`the Esoteric Profile changed after this synthesis was requested (requested ${job.esp_revision}, now ${current.esp}); nothing was promoted — re-synthesize`, false);
  }
  if (stage !== 'identity') {
    const draft = subject.unified_dossier_draft || {};
    if (draft.job_id !== job.id) {
      throw new StageError(`the staged draft belongs to ${draft.job_id ? `job ${draft.job_id}` : 'no job'}, not this job; restart synthesis`, false);
    }
    if (draft.source_revision?.dsp !== job.dsp_revision || draft.source_revision?.esp !== job.esp_revision) {
      throw new StageError('the staged draft was built from different source revisions; restart synthesis', false);
    }
  }
}


// ── LLM CALL — every stage schema is fully required (Phase 9) ───────────────
// Full DSP+ESP context, summaries and model selection live in ./context.ts
// (moved verbatim; context is only ever added to, never trimmed).
const llmSynth = (svc, subject, prompt, properties) => svc.integrations.Core.InvokeLLM({
  model: context.pickSynthesisModel(subject),
  prompt,
  response_json_schema: stageSchema(properties),
});

const unwrapLLM = (r) => r?.response ?? r;

// STAGING BUFFER: stages write to unified_dossier_draft, NEVER the live
// unified_dossier. The live dossier is replaced only by the final stage's
// atomic promotion — a failed or partial run can never corrupt or mix into a
// previously complete dossier. reset=true (first stage) starts a clean draft.
// Write-side binding (Phase 9): a stage writes only into its own job's draft, so
// a superseded run can never mix its output into a newer run's draft.
async function mergeDossier(svc, job, subjectId, fields, reset = false) {
  const current = reset ? {} : ((await svc.entities.Subject.filter({ id: subjectId }))?.[0]?.unified_dossier_draft || {});
  if (!reset && current.job_id !== job.id) {
    throw new StageError(`the staged draft now belongs to ${current.job_id ? `job ${current.job_id}` : 'no job'}; this stage's output was discarded`, false);
  }
  await svc.entities.Subject.update(subjectId, {
    unified_dossier_draft: { ...current, ...fields },
    dossier_error: '',
  });
}

// Every narrative stage shares this preamble — one section per Opus call.
function narrativePrompt(subject, sectionInstruction) {
  const { systemContext, dspSummary, espSummary } = context.buildSynthesisContext(subject);
  return `${systemContext}${context.dataBlock(dspSummary, espSummary)}

Produce the following unified section. It must integrate BOTH lenses into a single woven narrative:

${sectionInstruction}`;
}

// Generate → validate → write. Nothing reaches the draft unless it passes.
async function runNarrativeStage(svc, job, subject, stage, field, instruction, extra = {}) {
  const out = unwrapLLM(await llmSynth(svc, subject, narrativePrompt(subject, instruction), narrativeProperty(field)));
  assertValid(stage, validateNarrative(field, out?.[field]));
  await mergeDossier(svc, job, subject.id, { ...extra, [field]: out[field] }, stage === 'identity');
}

// ── STAGE 1 — identity: unified identity portrait (binds the draft) ─────────
async function runIdentity(svc, job, subject) {
  await runNarrativeStage(svc, job, subject, 'identity', 'unified_identity_portrait',
    `UNIFIED IDENTITY PORTRAIT (4-5 paragraphs): Merge the DSP executive summary with the esoteric inquiry frame and unified emotional synthesis. Who IS this person when seen through both lenses simultaneously?`,
    {
      job_id: job.id,
      source_revision: { dsp: job.dsp_revision, esp: job.esp_revision },
      contract_version: CONTRACT_VERSION,
      date_synthesized: new Date().toISOString().split('T')[0],
      dsp_source_date: subject.dsp.date_of_synthesis || '',
      esoteric_source_date: subject.esoteric_profile.date_executed || '',
    });
}

// ── STAGE 2 — psychodynamic: psychodynamic architecture ─────────────────────
async function runPsychodynamic(svc, job, subject) {
  await runNarrativeStage(svc, job, subject, 'psychodynamic', 'psychodynamic_architecture',
    `PSYCHODYNAMIC ARCHITECTURE (3-4 paragraphs): Merge DSP cognitive architecture (thinking style, epistemic requirements, defense mechanisms) with the astrological interpretation. How do the subject's cognitive patterns align with or diverge from their planetary activations?`);
}

// ── STAGE 3 — personality: personality & archetypal resonance ───────────────
async function runPersonality(svc, job, subject) {
  await runNarrativeStage(svc, job, subject, 'personality', 'personality_archetypal_resonance',
    `PERSONALITY & ARCHETYPAL RESONANCE (3-4 paragraphs): Merge the Big Five personality matrix with the numerological interpretation. Reference specific scores alongside cycle positions. Where does the empirical personality confirm or challenge the archetypal structure?`);
}

// ── STAGE 4 — behavioral: behavioral topology ───────────────────────────────
async function runBehavioral(svc, job, subject) {
  await runNarrativeStage(svc, job, subject, 'behavioral', 'behavioral_topology',
    `BEHAVIORAL TOPOLOGY (3-4 paragraphs): Merge behavioral patterns with the threshold assessment. Is the subject's observed behavioral loop congruent with their esoteric phase? What does the combination reveal?`);
}

// ── STAGE 5 — predictive: predictive convergence model ──────────────────────
async function runPredictive(svc, job, subject) {
  await runNarrativeStage(svc, job, subject, 'predictive', 'predictive_convergence_model',
    `PREDICTIVE CONVERGENCE MODEL (3-4 paragraphs): Merge the SUBJECT SIMULATIONS with the esoteric strategic translation. CRITICAL: these simulations are the subject's cognitive architecture run forward, not restated history. Preserve that fidelity — carry through the multi-step behavioral TRAJECTORIES (the sequences, not just their headline outcomes), the architecture mechanisms that generate them, the branch conditions that would divert the subject onto an alternative path, and the accelerants/interrupters that would speed up or break each sequence. Do NOT collapse a simulation into "trigger → outcome → probability"; the sequence is the product and probability is only supporting information. Preserve the distinction between pattern_recurrence and forward_inference, and note where the model is least certain. Then: where do the architecture-derived trajectories and the esoteric guidance point in the same direction, and where do they diverge?`);
}

// ── STAGE 6 — drivers: core drivers & shadow material ───────────────────────
async function runDrivers(svc, job, subject) {
  await runNarrativeStage(svc, job, subject, 'drivers', 'core_drivers_shadow',
    `CORE DRIVERS & SHADOW MATERIAL (2-3 paragraphs): Merge motivations/fears with the limitation statement. What drives this person at the deepest level when both lenses are applied?`);
}

// ── STAGE 7 — convergence_map: fully typed, validated before persistence ────
async function runConvergenceMap(svc, job, subject) {
  const { systemContext, dspSummary, espSummary } = context.buildSynthesisContext(subject);

  const prompt = `${systemContext}${context.dataBlock(dspSummary, espSummary)}

${context.buildEvidenceBasis(subject)}

Produce the CONVERGENCE MAP — where the two lenses independently agree and where they disagree. Every field of every entry is required and must be substantive and specific; never output placeholders or generic labels.
   - convergence_points: 4-6 entries where the evidence supports them. Each has: domain (a specific analytical domain), dsp_evidence (the specific DSP finding, citing its values), esoteric_evidence (the specific ESP finding, citing its values), significance (why this independent agreement matters), confidence (integer 0-100: how strongly the agreement is supported).
   - divergence_points: 2-4 entries where the evidence supports them. Each has: domain, dsp_position (what the DSP says), esoteric_position (what the ESP says), arbitration (your integrative judgment on what the divergence reveals), tension_value (exactly one of: low, medium, high).
   - overall_alignment_score: Integer 0-100 representing how aligned the two lenses are overall. 0 is a legitimate value; never use it to mean "unknown".
   - convergence_shortfall: an empty string when you provide at least 4 convergence points; otherwise the explicit evidentiary basis for providing fewer.
   - divergence_shortfall: an empty string when you provide at least 2 divergence points; otherwise the explicit evidentiary basis for providing fewer.
Rules: never fabricate agreement or disagreement to reach a count. Each entry must rest on a different underlying observation — never cite the same DSP or ESP observation in two entries. Agreement the ESP could have absorbed from the DSP (see SOURCE INTEGRITY) is not independent convergence. Values listed under ESP internal inconsistencies may not be used in any entry.`;

  const out = unwrapLLM(await llmSynth(svc, subject, prompt, { convergence_map: CONVERGENCE_MAP_SCHEMA }));
  assertValid('convergence_map', validateConvergenceMap(out?.convergence_map).errors);

  await mergeDossier(svc, job, subject.id, {
    convergence_map: finalizeConvergenceMap(out.convergence_map),
  });
}

// ── STAGE 8 — final_assessment: consumes sections 1–6 + the validated map ───
async function runFinalAssessment(svc, job, subject) {
  const draft = subject.unified_dossier_draft || {};
  assertDependencies('final_assessment', draft);
  const { systemContext, dspSummary, espSummary } = context.buildSynthesisContext(subject);

  const prompt = `${systemContext}${context.dataBlock(dspSummary, espSummary)}

${context.buildEvidenceBasis(subject)}${context.completedSynthesisBlock(draft)}

Produce the FINAL UNIFIED ASSESSMENT (4-6 dense paragraphs): The single-voice definitive portrait of this subject. This is the culmination. It should read as if one brilliant analyst wrote it from complete knowledge. Reference specific data points from both domains naturally. This is the document that makes separate DSP and ESP reports unnecessary.
It must be consistent with the completed sections and the validated convergence map above: carry each convergence at its stated confidence, and account explicitly for every divergence point as an unresolved tension — what it leaves open and how it limits the portrait — rather than smoothing it over. Name any shortfall and any source inconsistency as a limitation, never as a trait.`;

  const out = unwrapLLM(await llmSynth(svc, subject, prompt, narrativeProperty('final_unified_assessment')));
  assertValid('final_assessment', validateNarrative('final_unified_assessment', out?.final_unified_assessment));

  await mergeDossier(svc, job, subject.id, {
    final_unified_assessment: out.final_unified_assessment,
  });
}

// ── STAGE 9 — confidence_methodology: consumes everything; ATOMIC PROMOTION ─
async function runConfidenceMethodology(svc, job, subject) {
  const draft = subject.unified_dossier_draft || {};
  assertDependencies('confidence_methodology', draft, { needFinal: true });
  const { systemContext, dspSummary, espSummary } = context.buildSynthesisContext(subject);

  const prompt = `${systemContext}${context.dataBlock(dspSummary, espSummary)}

${context.buildEvidenceBasis(subject)}${context.completedSynthesisBlock(draft, { includeFinal: true })}

Having synthesized this subject through both empirical and esoteric lenses, produce:

1. SYNTHESIS CONFIDENCE: Integer 0-100 — your confidence in this synthesis. Derive it from the evidence quality and coverage (EVIDENCE BASIS), the independence of the two lenses (SOURCE INTEGRITY), the number and tension of unresolved divergences, any shortfall, and any source inconsistency. Agreement between sources that are not independent must not raise it.

2. SYNTHESIS METHODOLOGY NOTE: 2-4 sentences on how the synthesis was conducted, what was prioritized, and the specific caveats that set the confidence (coverage gaps, independence limits, unresolved tensions, source inconsistencies).`;

  const out = unwrapLLM(await llmSynth(svc, subject, prompt, {
    synthesis_confidence: { type: 'integer', minimum: 0, maximum: 100 },
    ...narrativeProperty('synthesis_methodology_note'),
  }));
  assertValid('confidence_methodology', [
    ...validateConfidence(out?.synthesis_confidence),
    ...validateNarrative('synthesis_methodology_note', out?.synthesis_methodology_note),
  ]);

  // ATOMIC PROMOTION: fresh read → re-verify revisions and job binding →
  // validate the COMPLETE dossier → replace the live dossier in ONE write.
  // The prior dossier stays intact and visible until this exact moment.
  const fresh = (await svc.entities.Subject.filter({ id: subject.id }))?.[0];
  if (!fresh) throw new StageError('Subject not found at promotion', false);
  await verifySources(svc, job, fresh, 'confidence_methodology');

  const dossier = {
    ...fresh.unified_dossier_draft,
    synthesis_confidence: out.synthesis_confidence,
    synthesis_methodology_note: out.synthesis_methodology_note,
    contract_version: CONTRACT_VERSION,
    validated_at: new Date().toISOString(),
  };
  const errors = validateForPromotion(dossier);
  if (errors.length) throw new StageError(`promotion refused — the complete dossier failed validation: ${describeErrors(errors)}`, false);

  await svc.entities.Subject.update(subject.id, {
    unified_dossier: dossier,
    unified_dossier_draft: {},
    dossier_status: 'complete',
    dossier_error: '',
  });
}