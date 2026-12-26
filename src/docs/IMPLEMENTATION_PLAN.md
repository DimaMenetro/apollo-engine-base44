# Apollo Profiling Engine — Master Implementation Plan
## Document ID: IP-001-G-D-APL
## Last Updated: 2026-12-26
## Status: ACTIVE

---

## PHASE 9 — Dossier Contract Integrity & Analytical Dependency Repair ✅ BUILT 2026-12-25 · published 2026-12-26 · ✅ SME-label correction 2026-12-26 · ⏳ Caden dossier synthesis (operator) (planned 2026-12-24, before any code edit)

**Trigger (Daionae, persisted record):** Caden's 2026-12-24 dossier was marked complete with Lens Alignment 72/100, five convergence and three divergence objects, and all 40 constituent values null. App and PDF carry no substantive entries. The 2026-08-11 export page 2 showed 76% with three "Domain" placeholders under convergence and one under divergence.

Evidence classes used below: **[live]** read from Base44 or a live provider call · **[controlled]** reproduction with synthetic data · **[static]** code or git inspection · **[inference]** best-supported explanation, not reproduced.

### Verified findings

**F1 Generation contract [static, git].** Every version of `runConvergenceMap` since the worker was created (a338dd3, 2026-07-07 → a2f244e, 2026-08-11 → current) declares `convergence_points` and `divergence_points` as `items: { type: 'object' }` with no properties. The stage schema has no `required`. The worker substitutes `{ convergence_points: [], divergence_points: [], overall_alignment_score: 0 }` when the map is absent. The legacy `synthesizeDossier` carried the same contract from 2026-04-07. The 2026-08-11 lesson was applied to the DSP schema only; the dossier contracts were never swept for the same defect class.

**F2 First point of information loss [controlled].** The exact historical contract, sent with the historical prompt and a synthetic DSP/ESP fixture, returned `[{},{}]` / `[{},{}]` (claude_opus_4_8) and `[{}]` / `[{}]` (claude-sonnet-5), score 0, in about 2 s. The same prompt with a fully typed contract returned 4/3 (Opus 4.8, 18.7 s) and 5/4 (Sonnet 5, 26.5 s) fully populated entries. The prose named the fields, but the grammar permitted none. This is reproduction, not historical proof: the raw historical responses were never logged.

**F3 Storage boundary [live, temporary record created and deleted].** `unified_dossier_draft` (`additionalProperties: true`) stores `{}` items unchanged. Promotion into `unified_dossier` (declared item properties) fills every declared key with `null`. This produces exactly the 40-null pattern, and the score passes through untouched.

**F4 Boundary trace (Caden, 2026-12-24).** Raw response: `{}` items [controlled]. `unwrapLLM`: pass-through [static]. Worker normalization: pass-through, because an object was present [static]. Draft write and fresh draft read: `{}` [live, F3]. Promotion: platform null-fill [live, F3]. Fresh Subject read: 5 + 3 null objects, 72 [live]. App: "Convergence Points (5)" and "(3)" render as empty cards, with no score or tension badge and a 72 arc [static]. Radar: every entry skipped by `!pt.domain`, so it is hidden [static]. PDF: `cp.domain || 'Domain'` prints "Domain" eight times beside a 72% bar [static]. Draft after promotion: `{}`, cleared [live].

**F5 August 11 export [static + live job records].** The UI called `enqueueDossierSynthesis`, so the worker at a2f244e (bare contract) produced it. The export's `'Domain'` fallback has existed since 2026-05-24. Caden had three completed jobs that day (00:37, 04:23, 10:05 UTC). Entity version history is unavailable (`needs_upgrade`), so the Aug 11 record cannot be read. The cause is established as the same by code history plus reproduction, not by the historical record itself.

**F6 Second failure mode [live, read-only].** Kenneth Espree's dossier (2026-07-30) stores `{[], [], 0}`, identical to the manufactured fallback, and the app shows 0% alignment. Dossiers produced before 2026-07-10 (Opus 4.6) are populated under the same contract, so the defect was latent and model-dependent.

**F7 Analytical dependencies [static].** Stages 8 (final assessment) and 9 (confidence and methodology) receive only the DSP + ESP context, never the convergence map or sections 1–6. `synthesis_confidence || 0` and `|| ''` manufacture values.

**F8 Source revision identity [static + live].** Only dates are recorded (`dsp_source_date`, `esoteric_source_date`, day granularity), so same-day revisions are undetectable. Caden's dossier text cites the current DSP exactly (O74 C38 A55 N71, 87%, simulations 78/72/54/70/65), and the Subject was last written at promotion (21:17:22), so the saved sections were built from the current DSP revision.

**F9 ESP discrepancies [live read + independent calculation; Meeus Sun ch. 25, Moon ch. 47 full table, America/Chicago CST UTC−6].**

| Item | Inquiry frame (call A) | Node Alpha/Beta (call B) | Independent calculation | Class |
|---|---|---|---|---|
| Moon | Pisces 19°40′ | Aries ~14° | **Pisces 21°48′** | calculation errors during generation (B wrong sign; A degree off ~2°) |
| Ascendant | Aquarius 24°22′ | Aquarius ~18° | **Aquarius 18°24′** | calculation error during generation (A off ~6°) |
| Expression | 4 | 1 | **4** (85 → 13 → 4) | calculation error during generation (B) |
| Sun / Life Path / Soul Urge / Personal Year 2026 | Sag 20°15′ / 9 / 3 / 7 | — | Sag 20°06′ / 9 / 3 / 7 | consistent |
| Identity | subject record "Caden" | ESP birth name "Lorne Patrick Smith" | no other subject shares these inputs; DSP/analysis name "Caden" 103×, the birth name 0× | **conflicting inputs, unresolved — operator must confirm; not changed** |

The root cause of the calculation errors is structural: four parallel LLM calls each recompute natal and numerological facts, and only the Personal Year is pre-computed. These are not genuine disagreements between the empirical and symbolic lenses. The ESP generator also injects the first 600 characters of the DSP executive summary into every ESP call (silent truncation plus DSP→ESP conditioning), so DSP–ESP agreement on those themes is not independent corroboration. The dossier propagated the inconsistent values: "Pisces Moon (19°40′)", "Expression 1 or 4", "Ascendant 18°–24°22′", and Saturn-conjunct-Moon and Uranus-square-Moon claims built on the inconsistent Moon.

**F10 Phase 8 media for Caden.**

- **The file has an audio track, and it is silent [live, container inspection].** The track is AAC-LC, 44.1 kHz stereo, 143.476 s, 6,179 frames, every frame exactly 6 bytes (2.07 kbps), which is digital silence for the full duration. The video track is HEVC 1320×2868, 143.455 s. Movie duration is 143.438 s, which is the stored duration and came from the video element.
- **Neither audio operation reached Hume [live, analyzeMedia logs 21:05–21:08 UTC].** The logs show three transcript calls and six `measure_faces` requests (24, 24, 24, 24, 24 and 23 frames, 0 faces). There is no `measure_speech` request, so neither speech expression nor Audio Decisions reached Hume.
- **Failure point [inference].** `measureVoice` → `blob.arrayBuffer()` on the 176 MB blob. "The I/O read operation failed." is WebKit's NotReadableError wording. Decode errors would carry `decodeToMono16k`'s own message, and request errors surface axios or server text. Classification: browser read failure. It was not absent audio, codec, malformed media, request failure or provider failure. Because the audio is silent, a successful read would also have produced no speech. Not reproduced; that requires the operator's browser.
- **Confidence 0.99 [live + static].** It is the model's certainty that nothing was measurable. It did not raise the DSP: the justification cites the absence as a reduction. Nothing structural prevents misuse: `detectConflicts` compares raw confidences across possibly mixed scales, and the DSP context receives 0.99 unlabeled.
- **Old fabricated claims [live].** No surviving occurrence in DSP, simulations, dossier, ESP or conflicts. One lexical "micro-expression" in the dossier means graduated self-expression and is unrelated.
- **Multi-speaker [static].** `combineDecisions` averages Audio Decisions across parts by duration regardless of who the "main speaker" is in each part, and `speechSection` presents a profile pooled across all voices.

**F11 Pathway sweep [static + live, read-only].** The DSP passes are fully typed and required (top-level `||` defaults only). The evidence-processing `BATCH_SCHEMA` is typed and required. The ESP schemas lack `required`. Worker stages 1–9 lack `required`. `synthesizeDossier` (legacy) has the same defect, is unreachable from the UI, and is still invocable directly. Affected records: hollow map — Caden; manufactured zero map — Kenneth Espree; candidate ESP internal inconsistencies (pattern-detected, unverified) — Deon-Issa, Dima, BB, Kenneth Espree; no hollow DSPs; absence-only affective result — Caden only.

### Proposed changes
- **P1 `base44/shared/convergenceContract.ts` (new).** The strongest schema the providers accepted: required everywhere, `additionalProperties: false`, integer and enum constraints, bounds and max counts, and no minimum counts, so the grammar cannot force fabrication. Plus a deterministic validator that returns field paths and reasons for nulls, blanks, whitespace padding, placeholders, missing fields, types, ranges, enumerations, counts, shortfall basis, duplicates or redundancy, and reuse of the same observation.
- **P2 `base44/shared/sourceRevision.ts` (new).** Canonical-JSON SHA-256 revision identifiers for DSP and ESP. Mirrored in `src/lib/sourceRevision.js` for the staleness indicator.
- **P3 `processDossierJobs`.**
  - Every stage schema fully required.
  - Every stage output validated before the draft write; no manufactured defaults.
  - Stages 8–9 also receive the validated map, sections 1–6 and an evidence-basis block (additions only; the full DSP + ESP context is kept).
  - Intended source revisions are verified at every stage and at promotion, with job and draft binding. Revision or binding mismatches are non-retryable.
  - Promotion validates the complete draft.
  - A source-integrity block names deterministically detected ESP inconsistencies and states the independence status.
  - Export-default handler; `waitUntil` for the re-kick.
- **P4 `enqueueDossierSynthesis`.** Stamp the intended DSP/ESP revisions on the job.
- **P5 Entity schemas.** `DossierJob` gains `dsp_revision` and `esp_revision`. `Subject.unified_dossier` gains `source_revision`, `job_id`, `contract_version`, `validated_at`, and convergence shortfall bases. `Subject.esoteric_profile` gains `computed_facts`, `dsp_conditioned` and `generator_version`.
- **P6 Renderers.** `exportDSP`, `ConvergenceMap`, `ConvergenceRadar`, `StalenessIndicator`: no placeholders or fabricated defaults; an invalid map is shown as failed; a legitimate zero is preserved; staleness is revision-based when revisions exist.
- **P7 `generateEsotericProfile`.**
  - Deterministic numerology (Life Path, Expression, Soul Urge, Personal Year).
  - Deterministic Sun, Moon, Ascendant and Midheaven from a geocoded birthplace and its historical UTC offset, computed once and shared by all four calls.
  - DSP conditioning removed; schemas required; facts stored.
  - Other bodies and transits stay model-estimated and are labeled approximate.
- **P8 Evidence and media.**
  - Separate fields for evidence status (measured / transcript-only / no measurable signal), measurement availability and subject attribution.
  - The absence confidence is isolated from `confidence`; conflict detection and the DSP context are guarded.
  - Audio Decisions are grouped by each part's dominant transcript speaker; ambiguous or unlabeled parts are reported unresolved, never averaged.
  - No pooled voice profile when several voices are present.
  - Step-labelled media errors (read / decode / request / provider) and the browser engine are recorded.
- **P9 Legacy `synthesizeDossier`.** Retired (deleted). It is unreachable from the UI and wrote unvalidated output straight to the live dossier.

### Affected dependencies
`UnifiedDossier` page, `ConvergenceMap`, `ConvergenceRadar`, `StalenessIndicator`, `exportDSP` (merged mode), the safety-net workflow (unchanged; it calls the worker), `EsotericProfile` page (the invoke contract is unchanged), `Processing` (affective instruction, conflict detection), `SubjectReview` (DSP context), and the media digest modules.

### Preservation requirements
- Keep the durable queue, race-safe claim, attempts cap at claim, stale reclaim, immediate re-kick, five-minute safety net and atomic promotion.
- Every stage still receives the full DSP + ESP context; only additions.
- Model selection is unchanged. The DSP, simulation and evidence-processing contracts are not weakened.
- Phase 7 evidence accounting and Phase 8 channels are preserved.
- No bulk regeneration or deletion of records. No change to identifying information.

### Validation strategy
1. Validator tests: Caden's regression payload (40 nulls, alignment 72 must fail), a fully populated map, a valid zero, missing or malformed fields, unsupported counts, insufficient evidence with and without a shortfall basis, placeholders, whitespace padding, duplicates and evidence reuse.
2. A synthetic subject end-to-end through the real worker. Persisted values read back and compared field by field with the app's Convergence Map and Radar and the exported PDF; the final assessment and methodology checked against the validated map.
3. Failure injection: an invalid draft cannot be promoted and the live dossier stays unchanged; a same-day source revision mid-run gives a non-retryable failure with no promotion; a stale running job is reclaimed and resumes the same stage.
4. ESP calculations checked against independent astronomical events (eclipses).
5. Media digest multi-speaker tests.
6. Caden: read-only verification only; no billable regeneration until the identity input is confirmed.

### Built (2026-12-25)
- **P1** `base44/shared/convergenceContract.ts`: schema, validator, `displayBlockingErrors`. Error kinds separate structural defects (null, missing, blank, whitespace, placeholder, type, range, enumeration) from generation-time requirements (substance, integer format, count/shortfall basis, redundancy). The worker rejects every kind; display contexts refuse only structural defects and the manufactured empty map, so older populated maps stay visible with notes.
- **P2** `base44/shared/sourceRevision.ts` + mirror `src/lib/sourceRevision.js`. Null-valued keys are canonicalized like missing keys, so the platform's null-fill on write cannot change a revision without a content change.
- **P3** `processDossierJobs` (`entry.ts`, `contract.ts`, `context.ts`): every stage schema fully required; output validated before the draft write; `StageError(retryable=false)` for revision, binding and dependency failures; read-side and write-side job/draft binding; stages 8–9 receive sections 1–6, the validated map and the evidence basis; a deterministic SOURCE INTEGRITY block in every stage; promotion validates the complete dossier and stamps `contract_version`, `validated_at`, `job_id`, `source_revision`; export-default handler; `waitUntil` re-kick. Summaries moved verbatim (only change: a missing DSP confidence reads "not stated", not "0%").
- **P4** `enqueueDossierSynthesis`: revisions stamped; a job still queued at stage 1 is re-targeted; a stale in-flight job returns 409 with the reason.
- **P5** `DossierJob.dsp_revision/esp_revision`; `Subject.unified_dossier.source_revision/job_id/contract_version/validated_at`, convergence shortfall bases; `Subject.esoteric_profile.generator_version/dsp_conditioned/computed_facts`.
- **P6** `ConvergenceMap` (+ `ConvergenceMapFailure`, `ConvergenceShortfallNote`, `src/lib/convergenceMapStatus.js`), `ConvergenceRadar` (default agreement 70 and tension 40 removed), `StalenessIndicator` (+ `src/hooks/useSourceRevisions.js`, revision-based, labelled date-based fallback), `exportDSP` ("Domain" fallback removed, failure printed, legitimate zero confidence kept). `UnifiedDossier` and `EsotericProfile` now show the server's error text instead of "Request failed with status code N".
- **P7** `generateEsotericProfile` (+ `facts.ts`, `astronomy.ts`, `numerology.ts`, `birthMoment.ts`, `validate.ts`): Sun, Moon, Ascendant and Midheaven computed once from the geocoded birthplace and historical IANA offset; deterministic Life Path, Expression, Soul Urge and Personal Year; DSP conditioning removed; all four schemas required; outputs validated before persistence (nothing is saved on failure); `computed_facts`, `generator_version: esp-generator-v2`, `dsp_conditioned: false` stored; transits and other bodies labelled approximate.
- **P8** `src/lib/media/evidenceStatus.js` (evidence status, measurement availability, subject attribution; an absence result's certainty moves to `absence_confidence`); annotation in `evidenceProcessing`; `detectConflicts` compares only measured results on one confidence scale and never reads a missing value as 0; DSP context via `dspContextView`; Audio Decisions grouped by each part's dominant transcript speaker (≥ 60% of its speech), with other parts reported unresolved and never averaged; no pooled voice profile when several voices are present (full depth per speaker instead); step-labelled media errors (download, read, decode, request, provider, server) and the browser engine recorded; `dspGeneration` no longer turns a 0 confidence into 75.
- **P9** `synthesizeDossier` deleted (no references remained).

### Verification (2026-12-25)
- **[controlled]** Real modules in Node. 21 contract tests: Caden regression (40 nulls, alignment 72 → refused), populated map, valid zero, missing/malformed fields, unsupported counts, shortfall with/without basis, Kenneth `{[],[],0}` pattern, placeholders, whitespace padding, duplicates/redundancy/evidence reuse, fully required stage schemas, narrative and promotion validation, non-retryable dependency refusal, every map value reaching stages 8–9, revision invariants and browser-mirror parity, ESP inconsistency detection, summaries byte-identical to the pre-repair worker (a2f244e). 11 astronomy/numerology tests: Meeus Ex. 47.a Σl −1127527 and λ 133.162655° exactly; Ex. 25.a 199.90894° (published 199.90895°); Sun–Moon elongation at four eclipse syzygies (2017-08-21, 2024-04-08, 2022-11-08, 2025-03-14) within 0.004°; ascendant geometry; numerology; date/time parsing; IANA offsets including the January 1974 emergency DST; geocoding. 8 media tests: dominant-speaker grouping (A 0.90, B 0.05, where a pooled mean would read 0.51), 55/45 and unlabelled parts unresolved, no pooled profile with two voices, the absence 0.99 isolated and unable to raise a conflict on either scale, mixed scales never compared, digest end to end.
- **[live]** Synthetic subject *ZZ Phase 9 Synthetic Validation Subject* (`6b2dbae1823c49a18d4d22aa`) through the real queue: enqueue stamped revisions equal to the module-computed values; nine stages ran 00:40–00:45 UTC and promoted with all provenance fields; the persisted map (4 convergence at 88/85/83/80, 3 divergence at medium, alignment 70) passes validation; the deliberately inconsistent "Moon in Leo" was never used in the map and was named as a data-quality defect; the final assessment names all three divergences as open tensions; the methodology cites coverage, independence, tensions and the inconsistency; the draft was cleared. Domains, evidence, positions, significance, arbitration, confidence and tension values are identical in the persisted record, the app's Convergence Map and Radar (screenshots) and the exported PDF (extracted text). In-browser revision staleness read "current", then stale after an ESP regeneration.
- **[live]** Failure injection, each refused before any model call (0.4–0.7 s): hollow draft at stage 9 (live dossier hash unchanged, draft preserved); stale running job reclaimed and resumed at the same stage (attempts 1 → 2); draft built from other revisions; same-day DSP edit with an unchanged date (both revisions named); attempts cap at claim; enqueue 409 for a stale in-flight job.
- **[live, read-only]** Caden: the saved map fails with exactly 40 nulls and is now shown as failed in the app and PDF (0 "Domain"); sections 1–6 pass substance checks; ESP inconsistencies detected exactly as in F9. Recomputed facts: Sun Sagittarius 20°05′, Moon Pisces 21°47′, Ascendant Aquarius 18°23′, Midheaven Sagittarius 3°47′, Life Path 9, Expression 4, Soul Urge 3, Personal Year 7, within 1′ of the independent F9 values (truncation versus rounding).
- **[live]** ESP generator on the synthetic subject: facts stored, `dsp_conditioned: false`, zero detected inconsistencies, no DSP text, 16 approximate labels. A prompt echo in the first run was corrected; the second run opens with a clean "Natal facts" paragraph.

### Not verified / pending
- **Publish:** done 2026-12-26 05:46 UTC. The 2026-12-26 SME-label correction needs one more publish before the live app displays it.
- **[pending operator acceptance]** In-browser media changes (step labels, engine, speaker grouping) run only in the operator's browser; the Phase 8 acceptance run covers them.
- **[static + controlled]** A retryable validation failure (model returns invalid output) cannot be forced live; the path requeues the same stage and keeps the draft.

### Caden — status and next action
- **The saved dossier is not repaired.** The code is ready; the record is unchanged and now displays as failed.
- Sections 1–6 cannot be preserved safely: they present ESP calculation errors as findings ("Pisces Moon (19°40′)", "Expression 1 or 4", Saturn-conjunct-Moon) and were built from a DSP-conditioned ESP. The draft no longer exists (cleared at promotion).
- Smallest safe repair: regenerate the ESP, then run a full nine-stage synthesis. Every stage consumes the ESP, so a new ESP revision invalidates all sections; rerunning stages 7–9 alone would bind a valid map and assessment to sections carrying the inconsistent values.
- **Identity confirmed (operator, 2026-12-26):** Caden is the name he goes by; Lorne Patrick Smith is his birth name. Not a data conflict.
- **ESP regenerated by the operator 2026-12-26 05:47 UTC** (esp-generator-v2: computed facts, no DSP conditioning). Its NONCOMPLIANT label was a blind label (see Correction below). Re-assessed against the reading, without regeneration: **COMPLIANT** (timing 0.77, structure 0.97, depth 0.93, translation 0.97, specificity 0.70). Reading text untouched.
- **Next action (operator):** run the dossier synthesis. The saved 2026-12-24 dossier stays displayed as failed until the new one is promoted.
- No processing rerun or DSP regeneration is required for this repair: DSP-2aa50a is current and treats the media absence as a reduction. Optional: rerun Processing from a computer browser to record step-labelled media dispositions (the audio track is digitally silent, so no speech will be measured).

### Other affected records (read-only; nothing changed)
- Kenneth Espree: manufactured `{[], [], 0}` map, now shown as failed → re-synthesize (regenerate the ESP first if its candidate inconsistencies are confirmed).
- Candidate ESP inconsistencies (pattern-detected, unverified): Deon-Issa, Dima, BB, Kenneth Espree → regenerate the ESP before their next synthesis.
- Every pre-Phase-9 ESP is DSP-conditioned; the integrity block states that until each is regenerated.
- The synthetic validation subject and its test jobs remain for inspection and are safe to delete.

### Correction (2026-12-26) — ESP compliance labels were never assessments
**Trigger (operator):** Caden's regenerated ESP labelled itself NONCOMPLIANT before synthesis.

**Finding [live + static, git].**
- The CP-012 §4.20 label came from call D, which ran in parallel with calls A–C and received only the inputs (`${baseParams}`), never the reading. This holds for every generator version from 2026-03-23 (2b73014) on; all 12 stored ESPs date from 2026-03-26 or later.
- The same blind call passed all five criteria on all 10 pre-Phase-9 profiles (DSP excerpt in the prompt) and failed on both Phase 9 profiles (Caden FFFFF; the synthetic subject FFFFT, produced during the 2026-12-25 verification and not caught then). **[inference]** The flip follows the prompt change (DSP excerpt removed, deterministic-facts block added). It was not isolated to one line, and it is immaterial: neither label measured the reading.
- Every consumer presented the blind label as a verdict: ESP page (Fidelity meter, SME dashboard), Reports, PDF, and every dossier stage (EXECUTION STATUS + PASS/FAIL lines).

**Change.**
- `generateEsotericProfile/sme.ts` (new): the reading is judged after generation by the platform evaluation model (TypeSafe `jev`) with the fixed question set `cp012-sme-v1` (five boolean criteria, each with explicit met / not-met descriptions). The probability per criterion is stored; a criterion passes at ≥ 0.50; the status is derived deterministically (COMPLIANT only when all five pass). If the assessment fails, nothing is saved.
- `entry.ts`: call D produces only the limitation statement. `revalidate: true` re-assesses a stored Phase 9 reading without regenerating it (older readings → 409, regenerate instead). Export-default handler; SDK 0.8.54; `generator_version` → `esp-generator-v3`.
- `base44/shared/smeValidation.ts` (+ mirror `src/lib/espValidation.js`): a label without `question_set` reads NOT ASSESSED everywhere — dossier context (a SOURCE INTEGRITY line forbids citing it in either direction; no PASS/FAIL lines), PDF, Reports badge, Fidelity meter, SME dashboard (`SmeNotAssessed`). Assessed labels show per-criterion probabilities.
- `Subject.esoteric_profile.sme_validation` gains `question_set`, `probabilities`, `assessed_at`.

**Verification** (probabilities in the order timing / structure / depth / translation / specificity).
- **[controlled]** 5 tests: blind labels (both directions, and with null-filled keys) read NOT ASSESSED in the shared module and the browser mirror; no PASS/FAIL or COMPLIANT reaches a dossier stage from a blind label; assessed labels carry question set, status and probabilities; the generation contract no longer requires a generated label; the rest of the ESP summary is unchanged.
- **[live]** Discrimination: a generic Barnum-style reading → NONCOMPLIANT (0.30 / 0.41 / 0.24 / 0.14 / 0.04); the synthetic subject's real reading → COMPLIANT (0.86 / 0.95 / 0.91 / 0.96 / 0.74); the same reading with its strategic translation replaced by a platitude → translation 0.96 → 0.81 and specificity 0.74 → 0.57, still passing because its threshold assessment carries concrete guidance (criteria are judged on the whole reading). Probe records deleted.
- **[live]** Full generation on the synthetic subject: 9.1 s end to end, v3, COMPLIANT (0.69 / 0.95 / 0.89 / 0.97 / 0.74). Re-assessment alone ≈ 0.5–0.6 s. A pre-Phase-9 profile → 409, no write.
- **[live]** PDF: Caden prints "Status: COMPLIANT", per-criterion probabilities and the question set; Steven (pre-Phase-9) prints "Status: NOT ASSESSED" and the not-assessed note.

**Records.** Caden re-assessed → COMPLIANT (reading untouched). Synthetic subject re-assessed, then regenerated under v3. The 10 pre-Phase-9 profiles keep their stored labels, now displayed as NOT ASSESSED until each is regenerated (already recommended above).

---

## PHASE 8 — Media Intelligence Restoration on the Hume Platform ✅ BUILT 2026-12-24 · ⏳ operator acceptance run pending

**Problem (verified against live data 2026-12-24):**
- **Video analysis has produced nothing for months.** Every stored video attempt reads `Request failed with status code 500` (Thomas 2/2 MOV, Caden 1/1 MP4). Audio "worked" only partially via Imentiv, and pre-Phase-7 runs saw at most 3 sources (Michael: 3 of 15 media; Thomas: 1 audio + 2 of 7 videos).
- **Caden's stored Affective State is fabricated.** Its only source failed, yet a full narrative ("vocal pitch shifts", "facial micro-expressions") was persisted — pre-Phase-7 code ran the LLM with zero evidence. Phase 7's `analyzeModuleEvidence` throws when nothing is analyzable, so this cannot recur, but the record still exists, has fed DSP context, and would be PRESERVED by merge semantics if a rerun failed. **Cleared 2026-12-24 (operator decision):** `analysis_results.affective_state` is now `null`, the same empty state stored for the 13 subjects whose module never ran (the platform keeps declared nested keys as `null`, not missing). The other four modules were verified unchanged by content hash, and the MP4 is still attached for a real Phase 8 rerun. His DSP (2026-08-11) was written while the record existed → regenerate after the rerun.
- **Empty evidence file:** Kenny `PXL_20260124_074612892.mov` is 0 bytes (416 on a range request). Needs re-upload.
- **The 2026-07-06 "Hume sunset" was the LEGACY batch API** (`/v0/batch/jobs`, ended 2026-06-15). Hume relaunched on a new platform: Expression Measurement (limited release 2026-10-06) and Audio Decisions (launched 2026-11-02). Verified: the stored `HUME_API_KEY` returns 401 on both ("keys from app.hume.ai do not work here").
- **AssemblyAI `universal-3-pro` (our transcript model) was deprecated 2026-11-17, retires 2027-02-01.** Migrate to `assemblyai-stt-3-7` (+ `universal-2` fallback). Verified live: stt-3-7 + `speaker_labels` + `disfluencies` + `language_detection` transcribed a 94 s file in 6 s, returning speaker-labelled utterances with ms timestamps.
- Media storage serves `Access-Control-Allow-Origin: *` (verified on all 66 media files), so the browser may read the bytes. Largest files: 442, 361, 288, 175, 168 MB.

**Verified API contract (dev.hume.ai, read in full 2026-12-24).** Host `https://api.cloud.hume.ai`, header `X-Hume-Api-Key`, keys created on the Hume Platform (cloud.hume.ai) with the right permissions.

| Endpoint | Input | Limits | Output |
|---|---|---|---|
| `POST /v1/expression/audio/file` | multipart `file` = **16 kHz mono s16le WAV** (plain PCM header) or headerless; optional `config` `{measurement_timer_ms: 3000–10000}` | ≤ 25 MB body (~13 min). **No resampling**: MP3/M4A/MP4 → 415, wrong WAV format → `audio_decode_failed` | `utterances[]`; `measurements[]` every 3 s over ≤ 10 s windows, each with `expressions[]` (413 names + `neutral`) and `voice_attributes[]` (190 names, only ≥ 0.725) |
| `POST /v1/expression/video/file` | multipart: one or more `file` JPEG parts (≤ 2 MB, ≤ 3840×2160); optional `config` `{face:{threshold, min_size, return_face_state}, face_state}` | ≤ 25 MB body; one bad image fails the whole request | `measurements[]` one per image in part order; `faces[]` with `bbox`, `confidence` (detection only), `face_id`, `expressions[]` (48 names, > 0.1), `descriptions[]` (27 facial actions, > 0.1); largest 2 faces measured; `face_state` continues face IDs across requests (24 h) |
| `POST /v0/decisions/file` (Audio Decisions) | multipart `request` JSON (`questions`, `context` ≤ 1000) **then** `file` (MP3/WAV/raw mono PCM; M4A/WebM rejected) | 1 s–5 min, ≤ 25,000,000 bytes, ≤ 20 noul/choice/score + ≤ 5 span questions, instructions ≤ 500 chars | `answers` keyed by question id: `noul` = share of raters answering yes; `choice` = probabilities (sum 1) + `confidence`; `score` = probability-weighted mean level + `legend`; `span` (experimental) = spans ≥ 0.5 |

Semantics the analysis must respect: audio expressions = how strongly the voice *conveys* the expression to listeners; voice attributes = expected rater intensity; face expressions = chance a rater would name it; Audio Decisions = estimated share of human raters (0.5 means raters split, not model uncertainty). Scores are independent, missing names are absent, names must not be hardcoded, and **no score is a readout of felt emotion or proof of honesty**. All Audio Decisions questions are answered jointly, so the question set and order must be fixed; silent audio gets confident nonsense and must be skipped. Billing: speech by full audio length, images 1/3 s each, 10 s minimum per request; Audio Decisions $0.47 / 1M input tokens (~26k tokens per 5-min file). Rate limit 600 req/min/org. Retry 500; honour `Retry-After` on 429/503; never retry 401/402/403.

**Architecture decision — where media is decoded.** Hume accepts only 16 kHz mono PCM WAV (speech) and JPEG (faces); our recordings are M4A/MP3/MOV/MP4. Backend functions cannot run ffmpeg or load runtime WebAssembly, so the operator's browser, which already orchestrates Processing, decodes each recording: fetch once → Web Audio decode at 48 kHz (Safari rejects offline contexts below 44.1 kHz) → downmix + anti-aliased resample to 16 kHz in JS → WAV parts ≤ 5 min split at pauses; video → JPEG frames sampled across the FULL duration. A new admin-only backend function `analyzeMedia` holds the key and relays bytes to Hume. Consequence to tell the operator: very large videos are best processed from a computer.

**Per-source pipeline:**
1. **Transcript** (server, URL-based): AssemblyAI stt-3-7, speaker labels, disfluencies kept (hesitation markers are evidence).
2. **Speech expression + Audio Decisions** (server, per ≤ 5-min WAV part, in parallel). Fixed question set `apollo-affect-v1`: main speaker sounds angry / sad / nervous / happy / frustrated / contemptuous / sarcastic / hesitant, uses fillers, overlapping talk (noul); calm, tense, energetic, confident, warm, hostile (5-point score — calm/tense is Hume's recommended opposite-pair validity check); tone fits the words, spontaneous vs recited, pace, number of voices (choice); laughter, sighs, crying, raised voice (span). Context instructs raters to judge audible delivery only, never honesty or private feelings. Skipped on near-silent parts.
3. **Faces** (server, per JPEG batch, `face_state` carried between batches): 1 frame/s, or 300 frames spread evenly over the full duration for videos > 5 min. The interval is disclosed per source.
4. **Deterministic digest** (browser): speech expression profile (presence rate, mean, peak + time), per-speaker attribution by transcript overlap, voice attributes, Audio Decisions combined across parts (duration-weighted mean; max for occurrence), faces per `face_id`, and a speaker-turn timeline pairing what was said with how it sounded. The LLM reads this digest, not raw JSON. Hume run IDs + question-set version are kept with the stored result.
5. **Per-channel disposition**: `processed` (all channels) / `partial` (named channels failed, rest used) / `failed` (nothing usable).

**Retired:** Imentiv (its video path has failed for months; Hume covers voice and face). **Kept:** AssemblyAI (Hume returns no transcript).

**Built & verified (2026-12-24, after the operator installed the new Hume Platform key):**
- **Key verified on all three endpoints** (speech, faces, Audio Decisions → 200).
- **`analyzeMedia`** (admin-only; replaces `analyzeAudio`, deleted): `measure_speech`, `measure_faces`, `transcribe_start` / `transcribe_status`. Live through the platform: a 9.44 MB / 295 s WAV passed the function body limit → 88 speech measurements + Audio Decisions (31,437 tokens) in 7.8 s; a 24-frame 4.97 MB face batch in 3.2 s, the follow-up batch with `face_state` in 2.5 s; SSRF guard returns 400 on a metadata URL; transcripts return sentence-level segments with speakers.
- **Browser modules `src/lib/media/`**: `pcm` (decode, resample, pause-aware ≤ 5-min parts, WAV), `frames`, `mediaApi`, `speechDigest`, `decisionsDigest`, `faceDigest`, `timeline`, `mediaDigest`, `analyzeMediaSource`. Verified in Node against live Hume responses: resampler passband 0.0 dB, alias rejection −81.5 dB (10 kHz from 48 kHz) and −92.9 dB (12 kHz from 44.1 kHz); a 12-min signal split inside its pauses (294.95 / 294.9 / 130.15 s); tail merge (296 s → one part); combined Audio Decisions values hand-checked (duration-weighted means, span offsets).
- **Question set `apollo-affect-v1` validated semantically** on neutral read-aloud speech: read/recited 0.79, one voice 0.94, angry 0.01, fillers 0.008.
- **Live finding:** face tracks are positional — two different people alternating in frame shared track 0. The digest and the analysis instruction state that tracks are not identities.
- **Integration:** `evidenceProcessing` media branch → `analyzeMediaSource`; new `partial` disposition (counted as processed + `partial_count`, amber in the UI); the reduction prompt lists partial sources; media formats now cover everything intake accepts (+ aac, avi, webm); the Affective instruction carries measurement semantics, the subject-attribution rule (identify which speaker / face is the subject from transcript content before attributing signals) and `name: score` indicators (feeds the existing emotion radar); Processing shows the live media stage. Compact per-source measurement records (channels, Hume run IDs, question set, combined answers, top expressions, face tracks; ~1.3 KB) are stored in `evidence_coverage.source_dispositions[].measurements`.

**Not testable from the build environment:** in-browser decoding and frame capture of real files (Web Audio / video element). **Acceptance:** publish → run Processing on Dima (1 audio + 2 video) from a computer browser → verify Affective coverage and stored measurement records → rerun media-bearing subjects (Michael 15, Thomas 8, Kenneth, Steven, Caden…) → regenerate DSPs.

**Known limits:** the browser must support the codec (iPhone HEVC `.mov` frame capture can fail in Firefox → faces channel `partial`, reported honestly); whole files are held in memory, so very large videos belong on a computer; `IMENTIV_API_KEY` is now unused and can be removed from Secrets.

---

## PHASE 5 — Synthesis Pipeline Reliability & Integrity ✅ (2026-07-10)

Janus-ratified 5-fix package addressing partial dossiers, false "synthesizing" states, Frankenstein data-mixing on re-synthesis, and the drifting nav bar. **Context fidelity preserved absolutely — every stage still receives the full DSP+ESP context (context slicing declared a disallowed move).**

| Fix | Change | Files |
|-----|--------|-------|
| 1 — Staging buffer + atomic promotion | Stages write to new `Subject.unified_dossier_draft`; final stage promotes the complete draft to `unified_dossier` in ONE write. Stage 1 resets the draft. Prior complete dossier stays intact until full replacement exists — partial runs can never mix months or leave holes. | `entities/Subject.jsonc`, `functions/processDossierJobs` |
| 2 — Attempts cap at claim | Zombie-loop fix: a worker killed mid-flight never reaches the catch block, so the `max_attempts` cap is now also enforced at claim time — job fails honestly ("stopped at stage N after M attempts") instead of reclaiming forever. | `functions/processDossierJobs` |
| 3 — Timeout mitigation | `max_attempts` 3→5 (enqueue + worker fallbacks); final assessment prompt 5-7 → **4-6 dense paragraphs** (generation time scales with output length). Caught errors now prefixed `[stage: X]` for forensics. | `functions/enqueueDossierSynthesis`, `functions/processDossierJobs` |
| 3b — Evidence-adaptive models | `pickSynthesisModel()`: combined DSP+ESP summary ≥ 12,000 chars → `claude_opus_4_8`; lighter → `claude-sonnet-5` (no "Sonnet 4.8" exists; Sonnet 5 is the current top Sonnet). Replaces hard-coded `claude_opus_4_6`. Cuts credit burn on light subjects. | `functions/processDossierJobs` |
| 4 — Honest stage-level UI | `UnifiedDossier` polls the active `DossierJob` and publishes "Synthesizing N/9: {section}" + percent to the EXISTING `BottomAccessory` glass slab via `AccessoryContext.updateProgress` (no new component — per operator directive, reuse the accessory built for this). `BottomAccessory` now parses that string into a step-counter pill (`N/9`), the module name, a "Synthesizing · {subject}" subline, and a widened progress bar — granular per-stage rendering inside the same slab. Inline banner shows the same stage text. Failure messages carry the dying stage. | `pages/UnifiedDossier`, `components/ui/BottomAccessory` |
| 5 — Nav bar drift | Removed `whileInView` from the fixed `GlassTabBar` `<motion.nav>` — it re-fired the y:20→0 entrance during scroll on an always-in-view fixed element, yanking the bar mid-screen. | `components/ui/GlassTabBar` |

**Watchdog correction (for the record):** the scheduled safety-net worker ("Dossier Job Worker (safety net)", every 5 min) **does exist and runs** — the hangs came from the zombie loop (Fix 2), not a missing watchdog.

**⚠️ TESTING BLOCKED:** integration credits exhausted until 2026-07-30 (or tier upgrade) — full end-to-end synthesis verification (esp. whether 4-6 paragraphs clears the 120s wall on the densest subjects) must run after credits return. Queue mechanics deploy-validated only.

---

## PHASE 4 — DSP & Dossier Readability Refinement ✅ (2026-06-19)

Presentation-layer only. No backend / prompt / schema / export changes. Restructured the dense analytical middle of the DSP Report and Unified Dossier (legacy DSP section) into summary-first, expandable Apollo-glass components. Executive Summary, Final Assessment, and Predictive Model percentages left fully intact.

**New components (`components/dsp/`):**
- `Collapsible.jsx` — accessible expand/collapse primitive (aria-expanded/controls, reduced-motion aware)
- `summarize.js` — excerpt helpers (truncate-only, never rewrites generated text)
- `PersonalityMatrixOverview.jsx` — 5 traits compact (name/%/bar/1-line), expand → full evidence + indicators
- `CognitiveArchitectureView.jsx` — compact process flow from existing fields/sub_sections; expand nodes → full text; falls back to original layout when unparseable
- `BehavioralPatternsView.jsx` — summary-first pattern cards, expand → full description + context
- `DriversView.jsx` — pairs motivations↔fears by semantic axis when clear; unpaired remain standalone; expand → full wording
- `ConfidenceDetails.jsx` — long confidence justification tucked into expandable area; % stays prominent

**Wired into:** `pages/DSPReport`, `components/dossier/DossierDSPSection` (legacy fallback). Bottom padding increased (80→140) so nav/search never obscures final lines. Original editable `components/review/PersonalityMatrix` untouched (still used by SubjectReview).

---

## PHASE 6 — Predictive Model → Subject Simulation ("Tiny Chronologos") ✅ 2026-08-11

**Problem (operator-identified, Daionae-arbitrated):** The DSP predictive section restated observed behavior as "predictions" — Behavioral Patterns wearing a fake mustache. Historical patterns are not the enemy: they are the mechanism source. The failure was calling the pattern itself a prediction instead of running the architecture forward.

**Design principle:** Subject architecture + present state + anticipated situation → probable behavioral trajectory. The predicted SEQUENCE is the product; probability is supporting information. Subjects are "currently predictable within modeled regions of their behavioral state-space" — divergence from prediction is new information about the subject architecture, not merely a failed forecast.

**What was built:**
- DSP generation prompt (`pages/SubjectReview`) now mandates simulation: each prediction targets a FUTURE scenario, cites its `observed_basis` (known pattern used as mechanism), derives an `architecture_mechanism` (traits/loops → forecast), and produces a multi-step `trajectory` (3-6 ordered steps), `branches` (condition → alternative path), `accelerants`, `interrupters`, `least_certain`, and `inference_class` (pattern_recurrence vs forward_inference).
- Fully-typed response schema for all new fields (per 2026-08-11 hollow-sections incident lesson).
- `components/review/TrajectorySimulation` — renders inference-class badge, mechanism derivation, numbered trajectory sequence, branch cards, accelerant/interrupter grid, and uncertainty note. Wired into `ActionResponseMatrix` cards in both read-only and edit modes (simulation fields are regeneration-managed, displayed read-only).
- Backward compatible: legacy predictions without simulation fields render exactly as before.

### Phase 6b — Downstream Propagation ✅ 2026-08-11 (Daionae audit remediation)

Daionae's live-app audit approved the Phase 6 concept, core generation, UI component, and scope discipline, but found **downstream information loss**: Apollo derived observed basis → mechanism → trajectory → branches → modifiers, then handed the dossier engine `trigger → outcome → 82%`. Remediated:

- **`processDossierJobs` / `buildDSPSummary`** — the DSP context block now emits full simulation fidelity per prediction (inference class, observed basis, architecture mechanism, numbered trajectory, branches, accelerants, interrupters, least-certain), labelled "SUBJECT SIMULATIONS (architecture run forward)".
- **`processDossierJobs` / `runPredictive` prompt** — now explicitly forbids collapsing a simulation into "trigger → outcome → probability", requires carrying through trajectories, mechanisms, branch conditions, and modifiers, and preserves the pattern_recurrence / forward_inference distinction before merging with esoteric strategic translation.
- **`UnifiedTimeline`** — predicted nodes now render the actual ordered trajectory steps plus an inference-class badge, instead of only the headline behavior.
- **`exportDSP` PDF** — the predictive section is now "SUBJECT SIMULATION" and exports inference class, observed basis, architecture mechanism, numbered trajectory, branches, accelerants, interrupters, and least-certain; the headline field is relabelled accordingly.

### Phase 7 — Evidence-Processing Fidelity Repair ✅ 2026-08-11

**Defect (Daionae, confirmed by inspection):** `Processing.jsx::preprocessFiles()` contained `fileUrls.slice(0, 3)` — present since the March 26 build. Every source after the third was silently and POSITIONALLY excluded. Not introduced by Phase 6, Tiny Chronologos, or the schema repairs; Dima's corpus finally crossed the hidden threshold. There is nothing in the code justifying "3"; best inference is an early prototype token/latency guard.

**Documented proof before the fix** — Dima's stored `preprocessing_info`:
- Stylometric + Cognitive listed only 3 PDFs; `DimensionalIntelligence.pdf` was never analyzed.
- Psychomotor listed only 3 of 5 handwriting samples.

**Constraints verified empirically first** (real subject files, 2026-08-11) — the objective was explicitly NOT "raise 3 to 10", which would only relocate the hidden threshold:
| probe | result |
|---|---|
| 4 PDFs | accepted, all 4 genuinely read, 14s |
| 8 PDFs | accepted, all 8 genuinely read, 19s |
| 5 images | accepted, all 5 genuinely read, 8s |
| 12 images | accepted, all 12 genuinely read, 31s |

No three-file provider limit exists. But latency scales with attachment count, and the live corpus already holds subjects with 22 analog and 183 behavioral sources — so unbounded single-invocation submission is equally unsafe. Batch sizes are derived from these measurements with headroom for full-length analytical output: **6 documents / 8 images / 60k chars of preprocessed text per batch.**

**Implementation** (new `src/lib/evidenceProcessing.js`, `src/lib/analysisMerge.js`; `Processing.jsx` 379 → 339 lines):
1. **Complete-corpus processing** — all module evidence → bounded batches → per-batch analysis → module-wide synthesis → ONE canonical module result. Batch boundaries are a technical artifact, never an epistemic boundary; a 2-source and a 22-source subject traverse the same logical analysis. The five-module architecture and the module result contract (summary, key_patterns, indicators, confidence, flags, processing_notes, preprocessing_info) are unchanged — DSP and downstream consumers never see batching.
2. **Reduction is genuine synthesis**, not concatenation: replication across sources is stated as corpus-wide, contradictions are preserved with their supporting sources rather than averaged away, and failed sources are named as coverage gaps.
3. **Auditable disposition per source** — every source ends in exactly one of processed / failed / unsupported / skipped-with-reason. Order preserved for auditability, never affecting inclusion. XLSX conversion failure previously THREW and destroyed the whole module; it is now recorded and skipped, matching the July per-file media resilience.
4. **Prompt-discard bug fixed** — the old `preprocessedData.prompt || prompt` silently DISCARDED the module's analytical instruction whenever media/XLSX preprocessing produced an enhanced prompt, so media-bearing modules were never told what to analyze. Every request now carries instruction + source manifest + complete preprocessed payload.
5. **Preservation/merge semantics** — runs no longer start from an epistemically empty `results = {}`. Start from the subject's valid `analysis_results`; replace a module only on successful supersede; preserve modules not rerun; on failed refresh keep the prior valid result and tell the operator the refresh failed.
6. **Atomicity** — fresh module results are staged in memory and `Subject.analysis_results` is written exactly once at a coherent terminal state. No progressive partial writes.
7. **Conflict detection** now evaluates the final EFFECTIVE module set (preserved + refreshed), so preserving an older Behavioral Loop no longer skips a check that should still run.
8. **Coverage metadata**, generated programmatically (never LLM-invented): total/processed/failed/unsupported counts, per-source identity + disposition, batch counts, and a deterministic FNV-1a `source_set_fingerprint` so Apollo can distinguish "represents the current corpus" from "preserved older result."
9. **Operator truthfulness** — the existing module UI now shows `4/4 sources processed` (green) or `4/5 processed · 1 failed` (red) with per-source dispositions; no new dashboards. Progress denominator now counts multi-stream modules (Affective State), which the old expression under-counted.

Regression-protected: per-file media resilience, Imentiv + AssemblyAI dual processing, SSRF `validateFileUrl` on XLSX, module output shapes, accessory progress behavior.

**Acceptance test pending operator run** — Dima (`697e3fac`): 4 text, 5 analog, 1 audio + 2 video. All modules now plan to a single batch each at the verified-safe sizes, so full coverage with no reduction pass and no new latency exposure. DSP regeneration deliberately deferred until stored coverage is verified against the actual stream arrays.

### Phase 6c — Structured-Output Grammar Limit ✅ 2026-08-11

**Failure:** DSP generation returned a provider 400 at schema/grammar compilation time. Nothing was generated — the request was rejected before the model ran. The error establishes ONLY that the combined structured-output grammar is too large; it says nothing about the Tiny Chronologos design, Caden's output quality, or any need for a forecasting subsystem.

**Verification first (per Daionae, before any redesign):** inspected the live request path in `SubjectReview`. It contained a single `InvokeLLM` call with a single `response_json_schema` — no accidental duplicated schema or strict-tool payload. The combined fully-typed DSP + Phase-6 simulation grammar is therefore the real cause.

**Rejected remedies:** bare nested objects (reintroduces the hollow-DSP bug); dropping trajectory/mechanism/branches (deletes the feature); non-strict output + post-hoc validation (weakens the protection installed after the hollow-section incident).

**Fix:** the existing DSP generation operation is divided into **two structured-output calls solely because its combined grammar exceeds the provider limit. The logical DSP operation remains one operation.**
- New module `src/lib/dspGeneration.js` — `generateDSP()` owns both passes and the merge; `SubjectReview` dropped 612 → 455 lines.
- **Pass 1 (subject model):** summary, classification, confidence, personality matrix, cognitive architecture, behavioral patterns, motivations, fears, final assessment. Prompted to make loops mechanistically explicit since it becomes the simulation substrate.
- **Pass 2 (simulations):** predictions only, consuming the COMPLETED pass-1 model as substrate plus the original evidence for grounding. Simulations must be traceable to named structures in the model rather than extrapolated straight from raw evidence. *(This addresses the evidence → constructed subject → run-forward architecture as a benefit of the split, not as its justification.)*
- Both passes keep fully-typed strict schemas; no simulation field was removed.
- Merge-then-persist: a single write at the end, so a failed pass 2 cannot overwrite a good DSP.

**Open items carried forward (per Daionae, not blocking):**
1. **Phase-6 behavioral acceptance test still outstanding** — regenerate Caden and inspect whether trajectories genuinely derive from his synthesized architecture rather than recapitulating history. The grammar fix unblocks this test; it does not substitute for it.
2. **Epistemic naming** — `confidence_interval` / "CI:" are LLM-generated ranges, not statistically derived intervals. Rename to `uncertainty_range` eventually (cheap, cleaner epistemics).
3. **Continuity** — the live Base44 app is AHEAD of the GitHub repository. GitHub still reflects the earlier hollow-schema repair; Phase 6 and 6b exist only in Base44. Do not treat GitHub as synchronized.

**Deliberately deferred (instrumentation, not feature):** forecast ledgers, Brier scores, calibration plots, pastcasting, immutable prediction histories. These measure whether the tiny Chronologos is good; they are not what makes it useful.

---

## INCIDENT LOG

| Date | Incident | Root Cause | Resolution |
|------|----------|-----------|------------|
| 2026-06-13 | DSP creation failed silently / errored | Default LLM provider (OpenAI) tightened JSON-schema validation — now requires every `properties` key to be in a `required` array. The DSP schema had none, causing a 400 `invalid_json_schema`. | Switched DSP generation in `pages/SubjectReview` to `claude_sonnet_4_6` (consistent with synthesizeDossier). Also hardened response unwrapping to handle the `{ response: {...} }` wrapper so DSP fields populate correctly. |
| 2026-07-06 | Bio-signal analysis (`analyzeAudio`) dead — Hume Expression Measurement API sunset | Hume's Expression Measurement API was discontinued, breaking all audio/video emotion analysis in the Affective State module. | Migrated emotion analysis to **Imentiv AI** while keeping **AssemblyAI** for transcription (dual-API architecture). `analyzeAudio` now branches by file extension → `/v2/audios` or `/v2/videos`, submits via `media_url` multipart form (+ required `title`/`description`), polls `/v1/{audios\|videos}/{id}` to completion. **Auth is `X-API-Key` + non-empty `Referer` header** (NOT Bearer — Bearer routes to a JWT verifier and fails with "missing sub claim"). Response shape: `predictions.average_audio_emotions` + `predictions.segment_audio_emotions[]` (per-speaker timeline). Frontend contract `{ predictions, transcript }` unchanged — `Processing.jsx` consumes `predictions` generically, no shape coupling. |
| 2026-07-07 | Dossier synthesis froze subjects in an ambiguous state — "nothing changed" when a worker died | The queue worker set `Subject.dossier_status` only to a generic in-progress value and relied on the job entity alone for forensics; a worker dying mid-flight left no clear Subject-level marker of where it stopped. | Added a durable **`running`** state to the `Subject.dossier_status` enum. `processDossierJobs` now persists `Subject.dossier_status = 'running'` (alongside the job flip to `running` + `started_at`) **before** the expensive LLM synthesis begins. UI (`UnifiedDossier`) treats `running` and legacy `generating` identically as active synthesis (polling, busy state, banner, button). Verified live: Subject reaches `running` within ~2s of the worker kick, before any LLM call. NOTE: the underlying 120s Opus proxy-timeout (two parallel Opus calls exceed the single-invocation window) is a **separate open issue** — recommended fix is splitting the two Opus calls across worker passes. |
| 2026-07-07 | **SECURITY (high, CWE-306):** `processDossierJobs` queue worker was an unauthenticated HTTP endpoint — anyone could POST to force-trigger high-cost Opus synthesis and mutate job state (cost-exhaustion / DoS / financial loss). | Added a dual-gate authorization check at the top of the handler, **before** any job is gathered, claimed, or any LLM call runs. A request passes only if it (a) carries a valid `X-Worker-Secret` header matching the `WORKER_SECRET` env var (used by the internal enqueue kick + self re-kick invokes and any scheduled tick), or (b) comes from an authenticated **admin** (manual operator kick). All other callers get **401** immediately. Both internal `functions.invoke('processDossierJobs', …)` calls (in `enqueueDossierSynthesis` and the worker's own stage re-kick) now pass the `X-Worker-Secret` header. Verified: admin-context call returns 200 with empty queue; anonymous/no-secret path returns 401 before any state mutation. |
| 2026-07-08 | Bio-Signal (Affective State) module errored on multi-file subjects despite valid credits & working APIs. | **Two compounding causes.** (1) Imentiv intermittently returns transient `500`s during processing; combined with sequential per-file `analyzeAudio` invokes for subjects with multiple audio/video files, cumulative wall-time exceeded the timeout. (2) In `Processing.jsx` `preprocessFiles`, a single media file failing **threw**, aborting the entire module — so one flaky file discarded all the files that had already succeeded. | **(a) Backend patience/latency:** `analyzeAudio` Imentiv + AssemblyAI polls changed from `60 × 5s` → `100 × 3s` (300s budget, faster settle). **(b) Frontend per-file resilience:** the media branch in `preprocessFiles` now records a `SKIPPED` note and **continues** instead of throwing — surviving files still analyze; the module only fails if nothing survives. Verified: 98s voicemail (previously timing out) now completes 200. |
| 2026-08-11 | DSP generated with hollow structured sections — Personality Matrix traits all `null`, Cognitive Architecture strings empty, Behavioral Patterns `[{null,null,null}]`, Action/Response Matrix `[{}]` — while narrative fields (executive summary, final assessment, classification, motivations, fears) populated perfectly (subject: Caden). | The `response_json_schema` in `pages/SubjectReview` declared nested sections as bare `{type:"object"}` / `items:{type:"object"}` with **no declared properties**. Under structured-output enforcement, the model only emits declared properties — underspecified objects come back as nulls/empty shells. Fully-typed fields (strings, string arrays) worked; every loosely-typed one hollowed out. Prompt detail alone cannot override schema enforcement. | Fully specified the DSP schema: per-trait Big Five schema (score/label/evidence/indicators), cognitive_architecture (3 strings + typed sub_sections), behavioral_patterns items (label/description/context), predictions items (trigger/context/predicted_behavior/probability/confidence_interval{lower,upper}/temporal_factors), all with `required` arrays. Affected subjects need a one-click Regenerate. Lesson (echoes 2026-06-13): **the schema IS the contract — never leave a nested section as a bare object.** |
| 2026-07-06 | Esoteric profile (`generateEsotericProfile`) returned **504 Gateway Timeout** — "nothing changes" on execute | The function ran 4 dense `gemini_3_flash` LLM calls as **two serial `Promise.all` batches** (A+B, then C+D). Total wall-time = slowest(A,B) + slowest(C,D), which under concurrent LLM load exceeded the synchronous function gateway timeout (~150s). The gateway killed the request with a 504 **before** the `Subject.update` write executed → profile never persisted, UI showed no change. | The 4 calls are mutually independent (share only `baseParams`), so collapsed both batches into **one single `Promise.all` of all 4**. Total time now ≈ slowest single call. Verified: execution dropped **47.6s → 30.7s**, 200 OK, complete profile persisted. No schema/frontend/prompt-content change — pure concurrency restructuring. |
| 2026-12-24 | **Correction to 2026-07-06:** audio/video analysis effectively dead for months; operator regained Hume access | The July entry recorded a "Hume sunset". Only Hume's **legacy** batch API ended (2026-06-15). Hume relaunched Expression Measurement (2026-10-06) and Audio Decisions (2026-11-02) on a new platform with new keys, formats and endpoints. Meanwhile the Imentiv replacement returned 500 on every video, and one subject (Caden) stored a fabricated affective narrative from zero evidence. | See **Phase 8**. Old key verified invalid (401). Plan built from a full read of the new docs plus live probes of storage CORS, file sizes and the AssemblyAI model migration. |
| 2026-12-24 | **Hollow convergence map behind a "complete" dossier** (Caden: alignment 72, 5 + 3 entries, all 40 values null; the 2026-08-11 export showed 76% with "Domain" placeholders; Kenneth Espree stored a manufactured `{[], [], 0}`) | `runConvergenceMap` declared both arrays as bare `items: { type: 'object' }` with no `required` since 2026-07-07. Current models emit `{}` under that grammar; promotion null-filled the declared keys; the worker manufactured an empty map and zero score; renderers concealed the gap (`'Domain'` fallback, default agreement 70, tension 40, score 0). Stages 8–9 never received the map. The 2026-08-11 lesson had been applied to the DSP schema only. | See **Phase 9**: fully required contracts with deterministic validation before persistence and promotion, revision-bound jobs and drafts, stages 8–9 consuming validated outputs, renderers that show failures, deterministic ESP facts. Lesson: **a schema lesson applies to every generation contract of the same defect class — sweep them all before closing.** |
| 2026-12-26 | **ESP compliance label never assessed the reading** (Caden's regenerated ESP: NONCOMPLIANT, all five SME checks false; all 10 older ESPs: COMPLIANT, all five true) | Since 2026-03-23 the label came from a generation call running in parallel with the reading and receiving only the inputs. Its answer followed the prompt, not the reading: all-pass with the DSP excerpt present, failing after Phase 9 removed it. Every consumer (ESP page, Reports, PDF, dossier stages) presented it as a verdict. The 2026-12-25 verification produced the same failing label on the synthetic subject and did not read it back. | See **Phase 9 → Correction (2026-12-26)**: the reading is judged after generation by the platform evaluation model with a fixed question set; status derived deterministically; unassessed labels read NOT ASSESSED everywhere. Lessons: **a validator must see what it validates; read back every field a changed path writes.** |

---

## PHASE TRACKER

| # | Phase | Status | Date Completed |
|---|-------|--------|----------------|
| 1 | DSP Report Visual Aids | ✅ DONE | 2026-04 |
| 2 | Esoteric Profile Visual Aids | ✅ DONE | 2026-04 |
| 2a | Text ↔ Visual Toggle System | ✅ DONE | 2026-04 |
| 2b | Dual-Node Chart (Alpha/Beta/Overlay) | ✅ DONE | 2026-04 |
| 3 | Unified Dossier Synthesis Engine | ✅ DONE | 2026-05-24 |
| 3a | Entity schema update (unified_dossier field) | ✅ DONE | 2026-04-07 |
| 3b | Backend: synthesizeDossier.js | ✅ DONE | 2026-04-07 |
| 3c | Rebuild UnifiedDossier page | ✅ DONE | 2026-05-03 |
| 3d | Composite visuals for merged data | ✅ DONE | 2026-05-24 |
| 3e | Export update (merged mode uses synthesis) | ✅ DONE | 2026-05-24 |

---

## PHASE 1 — DSP Report Visual Aids ✅

**What was built:**
- PersonalityMatrix — horizontal bar gauges per Big Five trait with score, evidence, indicators
- ActionResponseMatrix — prediction cards with probability gauges, confidence intervals, temporal factors
- Confidence score display in header card with color-coded thresholds
- Behavioral pattern cards with context/frequency

**Components:** `components/review/PersonalityMatrix`, `components/review/ActionResponseMatrix`

---

## PHASE 2 — Esoteric Profile Visual Aids ✅

**What was built (5 components):**

| Component | File | Purpose |
|-----------|------|---------|
| FidelityMeter | `components/esoteric/FidelityMeter` | Signal-bar quality indicator (FULL/REDUCED/HALTED) |
| ThresholdPhaseArc | `components/esoteric/ThresholdPhaseArc` | Horizontal phase track (rupture → reintegration → plateau → threshold transit) |
| NodeConvergenceRadar | `components/esoteric/NodeConvergenceRadar` | Recharts radar overlay of Node Alpha vs Beta with convergence % |
| CycleTimeline | `components/esoteric/CycleTimeline` | Numerological 9-year energy curve with current-year marker |
| ValidationDashboard | `components/esoteric/ValidationDashboard` | SME compliance arc + per-criterion gauge bars |

**Additional Phase 2 work:**
- `SectionViewToggle` — Text ↔ Visual pill toggle per section
- `DualNodeChart` — Tabbed panel (Convergence | Node α | Node β) for dual-view analysis
- `EsotericOutputDisplay` refactored to support toggle state per section

---

## PHASE 3 — Unified Dossier Synthesis Engine 🔲 NEXT

### Janus Analysis (Approved 2026-04-07)

**CORPUS — The Problem:**
The current Unified Dossier page (`pages/UnifiedDossier`) and the export's "merged" mode both concatenate DSP + Esoteric sections sequentially. This is stapling, not synthesis. A skilled analyst with both reports on their desk would write ONE document in a single voice — not append one after the other.

**COGITO — The Architecture:**
The MELLMA framework (ScienceDirect, Feb 2026) demonstrates that multi-expert LLM arbitration requires a dedicated synthesis step. Simply aggregating outputs is insufficient for handling inter-model disagreement. The synthesis LLM must:
- Identify convergence points (where DSP and Esoteric independently agree)
- Identify divergence points (where they see different things)
- Arbitrate — produce a unified narrative that weaves both, annotating source domains
- Preserve quantitative data (Big Five scores, probabilities, CI ranges, transit names, numerological values)

**ANIMUS — The Intent:**
The Unified Dossier should feel like it was written by one mind that had access to both knowledge domains simultaneously. Not "DSP says X, Esoteric says Y" but "The subject's empirical behavioral pattern of X resonates with the archetypal Y, and their convergence at Z is particularly significant."

**ACTUS — The Plan:**

### Step 3a: Entity Schema Update
Add `unified_dossier` field to Subject entity:
```json
"unified_dossier": {
  "type": "object",
  "properties": {
    "date_synthesized": { "type": "string" },
    "dsp_source_date": { "type": "string" },
    "esoteric_source_date": { "type": "string" },
    "unified_identity_portrait": { "type": "string" },
    "psychodynamic_architecture": { "type": "string" },
    "personality_archetypal_resonance": { "type": "string" },
    "behavioral_topology": { "type": "string" },
    "predictive_convergence_model": { "type": "string" },
    "core_drivers_shadow": { "type": "string" },
    "convergence_map": {
      "type": "object",
      "properties": {
        "convergence_points": { "type": "array", "items": { "type": "object" } },
        "divergence_points": { "type": "array", "items": { "type": "object" } },
        "overall_alignment_score": { "type": "number" }
      }
    },
    "final_unified_assessment": { "type": "string" },
    "synthesis_confidence": { "type": "number" },
    "synthesis_methodology_note": { "type": "string" }
  }
}
```

### Step 3b: Backend Function — synthesizeDossier.js
- Takes `subject_id` as input
- Reads both `dsp` and `esoteric_profile` from Subject
- Validates both exist and have content
- Sends structured summaries (not raw blobs) to LLM with meta-analysis prompt
- Prompt instructs LLM to act as senior integrative analyst
- Returns structured JSON matching the unified_dossier schema
- Persists result to Subject entity
- Tracks source dates for staleness detection

### Step 3c: Rebuild UnifiedDossier Page
- "Synthesize Dossier" button (manual trigger, credit-consuming)
- Staleness indicator if DSP or Esoteric was updated after last synthesis
- Renders synthesized sections, NOT raw DSP/Esoteric sections
- Each section shows unified narrative
- Convergence/Divergence map as a dedicated visual section

### Step 3d: Composite Visuals ✅
- **ConvergenceRadar** — Recharts radar overlaying per-domain agreement (confidence) and tension (from divergence severity) on shared axes. Data from `unified_dossier.convergence_map`.
- **PersonalityArchetypalChart** — Side-by-side bar chart: Big Five scores (DSP) vs. archetypal resonance (keyword-heuristic from esoteric numerological interpretation). Shows alignment delta per trait.
- **UnifiedTimeline** — Conceptual timeline with esoteric threshold phase marker, observed behavioral patterns (left column), and predicted trajectories from action/response matrix (right column).
- **SynthesisConfidenceMeter** — Already existed from 3c. No changes needed.
- All three new visuals placed on UnifiedDossier page between confidence meter and narrative sections. All return `null` gracefully on missing data.

### Step 3e: Export Update ✅
- "merged" mode in exportDSP.js renders unified_dossier data when synthesis exists
- Falls back to concatenation if synthesis hasn't been run yet (legacy behavior preserved)
- PDF includes: synthesis confidence arc, convergence/divergence map with alignment bar, 6 narrative sections, final unified assessment
- ExportDropdown label dynamically shows "Unified Dossier" vs "Full Dossier (Legacy)" based on synthesis state
- All 4 export scenarios tested: synthesized merged, legacy merged, DSP-only, esoteric-only — all 200 OK

### Risk Mitigations
| Risk | Mitigation |
|------|-----------|
| LLM loses specificity from either source | Prompt requires preserving all quantitative data, transit names, numerological values |
| Token limits if both profiles are large | Send structured summaries, not raw text blobs |
| User regenerates one source but not dossier | Track source dates, show "stale" indicator |
| Synthesis contradicts source data | Include source transparency toggle on page |

---

## DESIGN PRINCIPLES (Established via Research)

### From Broader App Landscape Research (2026-04-07)
Apps studied: Co-Star, The Pattern, Sanctuary, CHANI, Selfgazer, SoularMap, Astro Future, NUiT, Nixtio concept, AstroVibe concept

**Key takeaways applied to Apollo:**
1. **Visuals are primary analytical tools, not decoration** — charts must drive from real data
2. **Temporal scope switching** (CHANI pattern) — same data through different time windows
3. **Embodied data mapping** (SoularMap pattern) — abstract data mapped onto tangible spatial forms
4. **Earned restraint** (Selfgazer pattern) — deep content needs breathing room, not visual competition
5. **Multi-ring concentric visualization** (Astro Future) — layered data as concentric overlays
6. **Ring/arc gauges per domain** (Nixtio/AstroVibe) — elegant domain scoring without radar charts
7. **Dynamic time-aware elements** (Sanctuary) — visuals that change based on when you're looking

---

## COMPLETED COMPONENTS REGISTRY

| Component | Path | Domain |
|-----------|------|--------|
| PersonalityMatrix | `components/review/PersonalityMatrix` | DSP |
| ActionResponseMatrix | `components/review/ActionResponseMatrix` | DSP |
| MotivationsSection | `components/review/MotivationsSection` | DSP |
| FidelityMeter | `components/esoteric/FidelityMeter` | Esoteric |
| ThresholdPhaseArc | `components/esoteric/ThresholdPhaseArc` | Esoteric |
| NodeConvergenceRadar | `components/esoteric/NodeConvergenceRadar` | Esoteric |
| CycleTimeline | `components/esoteric/CycleTimeline` | Esoteric |
| ValidationDashboard | `components/esoteric/ValidationDashboard` | Esoteric |
| SectionViewToggle | `components/esoteric/SectionViewToggle` | Esoteric |
| DualNodeChart | `components/esoteric/DualNodeChart` | Esoteric |
| EsotericOutputDisplay | `components/esoteric/EsotericOutputDisplay` | Esoteric |
| ExportDropdown | `components/export/ExportDropdown` | Export |
| ExportPreviewModal | `components/export/ExportPreviewModal` | Export |
| DossierHeader | `components/dossier/DossierHeader` | Dossier |
| DossierDSPSection | `components/dossier/DossierDSPSection` | Dossier |
| DossierEsotericSection | `components/dossier/DossierEsotericSection` | Dossier |
| SynthesizedSection | `components/dossier/SynthesizedSection` | Dossier/Synthesis |
| ConvergenceMap | `components/dossier/ConvergenceMap` | Dossier/Synthesis |
| StalenessIndicator | `components/dossier/StalenessIndicator` | Dossier/Synthesis |
| SynthesisConfidenceMeter | `components/dossier/SynthesisConfidenceMeter` | Dossier/Synthesis |
| ConvergenceRadar | `components/dossier/ConvergenceRadar` | Dossier/Synthesis (3d) |
| PersonalityArchetypalChart | `components/dossier/PersonalityArchetypalChart` | Dossier/Synthesis (3d) |
| UnifiedTimeline | `components/dossier/UnifiedTimeline` | Dossier/Synthesis (3d) |

---

---

**⚠️ BEFORE ANY WORK: Read `docs/KYTHEION_OPERATING_DIRECTIVES.md` first. It contains hard procedural rules and an incident log that survives across sessions.**

---

*This document is the source of truth for implementation state. Update it whenever a phase completes or a new phase is approved.*