import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';
import { isSmeAssessed, smeStatusLabel, SME_CRITERIA } from '../../shared/smeValidation.ts';
import { jsPDF } from 'npm:jspdf@4.0.0';
import { displayBlockingErrors, describeErrors } from '../../shared/convergenceContract.ts';

// ── COLOR THEMES ─────────────────────────────────────────────────────────────
const THEMES = {
  dark: {
    bg: [9, 9, 15],
    cardBg: [18, 20, 30],
    text: [203, 213, 225],
    title: [241, 245, 249],
    muted: [71, 85, 105],
    accent: [245, 158, 11],
    violet: [139, 92, 246],
    green: [16, 185, 129],
    rose: [244, 63, 94],
    cyan: [6, 182, 212],
    border: [30, 35, 50],
    barTrack: [30, 35, 50],
  },
  light: {
    bg: [248, 248, 252],
    cardBg: [255, 255, 255],
    text: [60, 60, 67],
    title: [28, 28, 30],
    muted: [142, 142, 147],
    accent: [217, 119, 6],
    violet: [124, 58, 237],
    green: [5, 150, 105],
    rose: [225, 29, 72],
    cyan: [8, 145, 178],
    border: [220, 220, 230],
    barTrack: [230, 230, 238],
  },
};

// ── HELPERS ───────────────────────────────────────────────────────────────────
function rgb(c) { return c; }

function drawPageBg(doc, theme) {
  const [w, h] = [doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight()];
  doc.setFillColor(...rgb(theme.bg));
  doc.rect(0, 0, w, h, 'F');
}

function ensureSpace(doc, needed, theme, margin) {
  const pageH = doc.internal.pageSize.getHeight();
  if (margin.y + needed > pageH - 20) {
    doc.addPage();
    drawPageBg(doc, theme);
    margin.y = 20;
  }
}

function drawCard(doc, theme, x, y, w, h) {
  doc.setFillColor(...rgb(theme.cardBg));
  doc.roundedRect(x, y, w, h, 4, 4, 'F');
  doc.setDrawColor(...rgb(theme.border));
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y, w, h, 4, 4, 'S');
}

function drawBar(doc, theme, x, y, w, score, color) {
  const h = 3;
  doc.setFillColor(...rgb(theme.barTrack));
  doc.roundedRect(x, y, w, h, 1.5, 1.5, 'F');
  const fillW = Math.max(2, (score / 100) * w);
  doc.setFillColor(...rgb(color));
  doc.roundedRect(x, y, fillW, h, 1.5, 1.5, 'F');
}

function drawConfidenceArc(doc, theme, cx, cy, radius, score) {
  doc.setDrawColor(...rgb(theme.border));
  doc.setLineWidth(2);
  doc.circle(cx, cy, radius, 'S');
  const color = score >= 80 ? theme.green : score >= 60 ? theme.accent : theme.rose;
  doc.setDrawColor(...rgb(color));
  doc.setLineWidth(2.5);
  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + (2 * Math.PI * score / 100);
  const steps = Math.max(20, Math.floor(score / 2));
  for (let i = 0; i < steps; i++) {
    const a1 = startAngle + (endAngle - startAngle) * (i / steps);
    const a2 = startAngle + (endAngle - startAngle) * ((i + 1) / steps);
    doc.line(
      cx + radius * Math.cos(a1), cy + radius * Math.sin(a1),
      cx + radius * Math.cos(a2), cy + radius * Math.sin(a2)
    );
  }
  doc.setFontSize(16);
  doc.setTextColor(...rgb(color));
  doc.text(`${score}%`, cx, cy + 2, { align: 'center' });
}

function sectionHeader(doc, theme, margin, icon, title, color) {
  ensureSpace(doc, 14, theme, margin);
  doc.setFontSize(8);
  doc.setTextColor(...rgb(color || theme.accent));
  doc.text(icon, margin.left, margin.y);
  doc.text(title.toUpperCase(), margin.left + 6, margin.y);
  margin.y += 8;
}

function wrappedText(doc, theme, margin, text, opts = {}) {
  const maxW = opts.maxW || 170;
  const fontSize = opts.fontSize || 9;
  const color = opts.color || theme.text;
  doc.setFontSize(fontSize);
  doc.setTextColor(...rgb(color));
  const lines = doc.splitTextToSize(text || '', maxW);
  for (const line of lines) {
    ensureSpace(doc, 5, theme, margin);
    doc.text(line, opts.x || margin.left, margin.y);
    margin.y += fontSize * 0.45;
  }
  margin.y += 2;
}

// ── MAIN HANDLER ─────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { subject_id, mode, color_theme } = await req.json();
    if (!subject_id) return Response.json({ error: 'subject_id required' }, { status: 400 });

    const subjects = await base44.asServiceRole.entities.Subject.filter({ id: subject_id });
    const subject = subjects?.[0];
    if (!subject) return Response.json({ error: 'Subject not found' }, { status: 404 });

    // ── Ownership guard: enforce RLS boundary manually since we use asServiceRole ──
    // Only the creator or an admin may access this subject's private profile data.
    if (subject.created_by_id !== user.id && user.role !== 'admin') {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const theme = THEMES[color_theme] || THEMES.dark;
    const dsp = subject.dsp || {};
    const esp = subject.esoteric_profile || null;
    const ud = subject.unified_dossier || null;
    const exportMode = mode || 'dsp';

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const margin = { left: 20, y: 20 };
    const contentW = pageW - 40;

    drawPageBg(doc, theme);

    // Determine if we should use synthesized content for merged mode
    const useSynthesis = exportMode === 'merged' && ud?.date_synthesized && ud?.unified_identity_portrait;

    // ══════════════════════════════════════════════════════════════════════════
    // COVER PAGE
    // ══════════════════════════════════════════════════════════════════════════
    margin.y = 50;

    doc.setFontSize(10);
    doc.setTextColor(...rgb(theme.muted));
    doc.text('APOLLO PROFILING ENGINE', pageW / 2, margin.y, { align: 'center' });
    margin.y += 12;

    doc.setFontSize(24);
    doc.setTextColor(...rgb(theme.title));
    const docTitle = exportMode === 'esoteric' ? 'Esoteric Intelligence Profile'
      : exportMode === 'merged' ? (useSynthesis ? 'Unified Subject Dossier' : 'Combined Subject Dossier')
      : 'Definitive Subject Profile';
    doc.text(docTitle, pageW / 2, margin.y, { align: 'center' });
    margin.y += 10;

    // Subject name
    doc.setFontSize(18);
    doc.setTextColor(...rgb(theme.accent));
    doc.text(subject.name || 'Unknown', pageW / 2, margin.y, { align: 'center' });
    margin.y += 16;

    // Metadata block
    const metaLines = [];
    if (useSynthesis) {
      metaLines.push(['SYNTHESIS DATE', ud.date_synthesized]);
      metaLines.push(['DSP SOURCE', ud.dsp_source_date || dsp.date_of_synthesis || 'N/A']);
      metaLines.push(['ESOTERIC SOURCE', ud.esoteric_source_date || esp?.date_executed || 'N/A']);
      metaLines.push(['PROTOCOL', 'CP-003 + CP-012 → MELLMA Synthesis']);
    } else {
      if (dsp.document_id) metaLines.push(['DOCUMENT ID', dsp.document_id]);
      metaLines.push(['PROTOCOL', dsp.protocol_version || 'CP-003-O-D-APL v2.1']);
      metaLines.push(['DATE', dsp.date_of_synthesis || new Date().toISOString().split('T')[0]]);
      if (exportMode !== 'dsp' && esp) metaLines.push(['ESOTERIC', 'CP-012-O-D-ESP']);
    }

    for (const [label, val] of metaLines) {
      doc.setFontSize(7);
      doc.setTextColor(...rgb(theme.muted));
      doc.text(label, pageW / 2 - 30, margin.y);
      doc.setFontSize(9);
      doc.setTextColor(...rgb(theme.text));
      doc.text(val, pageW / 2 + 5, margin.y);
      margin.y += 6;
    }
    margin.y += 8;

    // Confidence arc
    if (useSynthesis && Number.isFinite(ud.synthesis_confidence)) {
      // Synthesis confidence
      drawConfidenceArc(doc, theme, pageW / 2, margin.y + 18, 16, Math.round(ud.synthesis_confidence));
      margin.y += 42;
      doc.setFontSize(7);
      doc.setTextColor(...rgb(theme.muted));
      doc.text('SYNTHESIS CONFIDENCE', pageW / 2, margin.y, { align: 'center' });
      margin.y += 5;
      if (ud.synthesis_methodology_note) {
        const methLines = doc.splitTextToSize(ud.synthesis_methodology_note, 120);
        for (const l of methLines) {
          doc.text(l, pageW / 2, margin.y, { align: 'center' });
          margin.y += 3.5;
        }
      }
      margin.y += 6;
    } else if (exportMode !== 'esoteric' && dsp.confidence_score) {
      drawConfidenceArc(doc, theme, pageW / 2, margin.y + 18, 16, dsp.confidence_score);
      margin.y += 42;
      if (dsp.confidence_justification) {
        doc.setFontSize(7);
        doc.setTextColor(...rgb(theme.muted));
        const justLines = doc.splitTextToSize(dsp.confidence_justification, 120);
        for (const l of justLines) {
          doc.text(l, pageW / 2, margin.y, { align: 'center' });
          margin.y += 3.5;
        }
      }
      margin.y += 6;
    }

    // Classification (DSP and legacy merged)
    if (!useSynthesis && exportMode !== 'esoteric' && dsp.classification) {
      doc.setFontSize(7);
      doc.setTextColor(...rgb(theme.muted));
      doc.text('CLASSIFICATION', pageW / 2, margin.y, { align: 'center' });
      margin.y += 6;
      doc.setFontSize(14);
      doc.setTextColor(...rgb(theme.accent));
      doc.text(dsp.classification, pageW / 2, margin.y, { align: 'center' });
      margin.y += 12;
    }

    // Divider
    doc.setDrawColor(...rgb(theme.border));
    doc.setLineWidth(0.3);
    doc.line(pageW / 2 - 30, margin.y, pageW / 2 + 30, margin.y);
    margin.y += 8;

    doc.setFontSize(7);
    doc.setTextColor(...rgb(theme.muted));
    const modeLabel = useSynthesis ? 'UNIFIED DOSSIER — MELLMA SYNTHESIS'
      : exportMode === 'merged' ? 'COMBINED DOSSIER — DSP + CP-012 ESOTERIC'
      : exportMode === 'esoteric' ? 'CP-012-O-D-ESP ESOTERIC INTELLIGENCE'
      : 'DEFINITIVE SUBJECT PROFILE';
    doc.text(modeLabel, pageW / 2, margin.y, { align: 'center' });


    // ══════════════════════════════════════════════════════════════════════════
    // SYNTHESIZED CONTENT (merged mode with synthesis data)
    // ══════════════════════════════════════════════════════════════════════════
    if (useSynthesis) {
      doc.addPage();
      drawPageBg(doc, theme);
      margin.y = 20;

      // ── Convergence/Divergence Summary ────────────────────────────────────
      // Phase 9: printed only when the map passes the shared contract checks;
      // otherwise the failure is printed — never placeholders or a bare score.
      const cMap = ud.convergence_map;
      const blocking = displayBlockingErrors(cMap);
      if (blocking.length) {
        sectionHeader(doc, theme, margin, '◎', 'CONVERGENCE ANALYSIS — FAILED VALIDATION', theme.rose);
        wrappedText(doc, theme, margin, `The stored convergence map failed validation (${blocking.length} problem${blocking.length > 1 ? 's' : ''}; ${describeErrors(blocking, 3)}). Its alignment score is not reported because no valid entries support it. Re-synthesize the dossier to regenerate the map under the contract.`, { fontSize: 8, color: theme.rose });
        margin.y += 4;
      } else {
        sectionHeader(doc, theme, margin, '◎', 'CONVERGENCE ANALYSIS', theme.green);

        // Alignment score bar
        ensureSpace(doc, 16, theme, margin);
        doc.setFontSize(8);
        doc.setTextColor(...rgb(theme.title));
        doc.text('Overall Alignment', margin.left, margin.y);
        const alignScore = Math.round(cMap.overall_alignment_score);
        const alignColor = alignScore >= 75 ? theme.green : alignScore >= 50 ? theme.accent : theme.rose;
        doc.setTextColor(...rgb(alignColor));
        doc.text(`${alignScore}%`, margin.left + contentW, margin.y, { align: 'right' });
        margin.y += 4;
        drawBar(doc, theme, margin.left, margin.y, contentW, alignScore, alignColor);
        margin.y += 8;

        // Shortfall bases and pre-contract count notes — same wording as the app.
        const cpCount = cMap.convergence_points.length;
        const dpCount = cMap.divergence_points.length;
        const notes = [
          cMap.convergence_shortfall && `Fewer convergence points than the 4–6 target. Basis: ${cMap.convergence_shortfall}`,
          cMap.divergence_shortfall && `Fewer divergence points than the 2–4 target. Basis: ${cMap.divergence_shortfall}`,
          !cMap.convergence_shortfall && cpCount > 0 && cpCount < 4 && `Note: ${cpCount} convergence point${cpCount > 1 ? 's' : ''} (target 4–6); this dossier predates recorded shortfall bases.`,
          !cMap.divergence_shortfall && dpCount > 0 && dpCount < 2 && `Note: ${dpCount} divergence point (target 2–4); this dossier predates recorded shortfall bases.`,
        ].filter(Boolean);
        for (const note of notes) wrappedText(doc, theme, margin, note, { fontSize: 7, color: theme.muted });

        // Convergence points
        if (cMap.convergence_points?.length > 0) {
          ensureSpace(doc, 10, theme, margin);
          doc.setFontSize(7);
          doc.setTextColor(...rgb(theme.green));
          doc.text('CONVERGENCE POINTS', margin.left, margin.y);
          margin.y += 5;

          for (const cp of cMap.convergence_points) {
            ensureSpace(doc, 20, theme, margin);
            doc.setFontSize(8);
            doc.setTextColor(...rgb(theme.accent));
            doc.text(cp.domain, margin.left, margin.y);
            if (typeof cp.confidence === 'number') {
              doc.setTextColor(...rgb(theme.muted));
              doc.text(`${cp.confidence}%`, margin.left + contentW, margin.y, { align: 'right' });
            }
            margin.y += 4;

            if (cp.dsp_evidence) {
              doc.setFontSize(7);
              doc.setTextColor(...rgb(theme.muted));
              doc.text('DSP:', margin.left + 2, margin.y);
              margin.y += 3;
              wrappedText(doc, theme, margin, cp.dsp_evidence, { fontSize: 7, x: margin.left + 2, maxW: contentW - 4 });
            }
            if (cp.esoteric_evidence) {
              doc.setFontSize(7);
              doc.setTextColor(...rgb(theme.muted));
              doc.text('Esoteric:', margin.left + 2, margin.y);
              margin.y += 3;
              wrappedText(doc, theme, margin, cp.esoteric_evidence, { fontSize: 7, x: margin.left + 2, maxW: contentW - 4 });
            }
            if (cp.significance) {
              wrappedText(doc, theme, margin, cp.significance, { fontSize: 7, color: theme.green, x: margin.left + 2, maxW: contentW - 4 });
            }
            margin.y += 2;
          }
        }

        // Divergence points
        if (cMap.divergence_points?.length > 0) {
          ensureSpace(doc, 10, theme, margin);
          doc.setFontSize(7);
          doc.setTextColor(...rgb(theme.rose));
          doc.text('DIVERGENCE POINTS', margin.left, margin.y);
          margin.y += 5;

          for (const dp of cMap.divergence_points) {
            ensureSpace(doc, 20, theme, margin);
            doc.setFontSize(8);
            doc.setTextColor(...rgb(theme.accent));
            doc.text(dp.domain, margin.left, margin.y);
            if (dp.tension_value) {
              const tensionColor = dp.tension_value === 'high' ? theme.rose : dp.tension_value === 'medium' ? theme.accent : theme.muted;
              doc.setTextColor(...rgb(tensionColor));
              doc.text(`Tension: ${dp.tension_value}`, margin.left + contentW, margin.y, { align: 'right' });
            }
            margin.y += 4;

            if (dp.dsp_position) {
              doc.setFontSize(7);
              doc.setTextColor(...rgb(theme.muted));
              doc.text('DSP Position:', margin.left + 2, margin.y);
              margin.y += 3;
              wrappedText(doc, theme, margin, dp.dsp_position, { fontSize: 7, x: margin.left + 2, maxW: contentW - 4 });
            }
            if (dp.esoteric_position) {
              doc.setFontSize(7);
              doc.setTextColor(...rgb(theme.muted));
              doc.text('Esoteric Position:', margin.left + 2, margin.y);
              margin.y += 3;
              wrappedText(doc, theme, margin, dp.esoteric_position, { fontSize: 7, x: margin.left + 2, maxW: contentW - 4 });
            }
            if (dp.arbitration) {
              doc.setFontSize(7);
              doc.setTextColor(...rgb(theme.violet));
              doc.text('Arbitration:', margin.left + 2, margin.y);
              margin.y += 3;
              wrappedText(doc, theme, margin, dp.arbitration, { fontSize: 7, x: margin.left + 2, maxW: contentW - 4 });
            }
            margin.y += 2;
          }
        }
        margin.y += 4;
      }

      // ── Narrative Sections ────────────────────────────────────────────────
      const synthSections = [
        ['■', 'UNIFIED IDENTITY PORTRAIT', ud.unified_identity_portrait, theme.green],
        ['◆', 'PSYCHODYNAMIC ARCHITECTURE', ud.psychodynamic_architecture, theme.violet],
        ['★', 'PERSONALITY & ARCHETYPAL RESONANCE', ud.personality_archetypal_resonance, theme.accent],
        ['▸', 'BEHAVIORAL TOPOLOGY', ud.behavioral_topology, theme.cyan],
        ['◎', 'PREDICTIVE CONVERGENCE MODEL', ud.predictive_convergence_model, theme.green],
        ['◉', 'CORE DRIVERS & SHADOW', ud.core_drivers_shadow, theme.rose],
      ];

      for (const [icon, title, content, color] of synthSections) {
        if (!content) continue;
        sectionHeader(doc, theme, margin, icon, title, color);
        wrappedText(doc, theme, margin, content);
        margin.y += 4;
      }

      // ── Final Unified Assessment ──────────────────────────────────────────
      if (ud.final_unified_assessment) {
        sectionHeader(doc, theme, margin, '■', 'FINAL UNIFIED ASSESSMENT', theme.accent);
        wrappedText(doc, theme, margin, ud.final_unified_assessment);
        margin.y += 4;
      }

    } else {
      // ══════════════════════════════════════════════════════════════════════════
      // DSP CONTENT (original, unchanged)
      // ══════════════════════════════════════════════════════════════════════════
      if (exportMode !== 'esoteric') {
        doc.addPage();
        drawPageBg(doc, theme);
        margin.y = 20;

        // Executive Summary
        sectionHeader(doc, theme, margin, '■', 'EXECUTIVE SUMMARY', theme.accent);
        wrappedText(doc, theme, margin, dsp.executive_summary || 'No summary available.');
        margin.y += 4;

        // Personality Matrix
        sectionHeader(doc, theme, margin, '◆', 'PERSONALITY MATRIX', theme.violet);
        const traits = ['openness', 'conscientiousness', 'extraversion', 'agreeableness', 'neuroticism'];
        const traitLabels = { openness: 'Openness', conscientiousness: 'Conscientiousness', extraversion: 'Extraversion', agreeableness: 'Agreeableness', neuroticism: 'Neuroticism' };
        for (const trait of traits) {
          const data = dsp.personality_matrix?.[trait] || {};
          const score = data.score || 50;
          const barColor = score >= 70 ? theme.green : score >= 40 ? theme.accent : theme.rose;

          ensureSpace(doc, 22, theme, margin);
          doc.setFontSize(10);
          doc.setTextColor(...rgb(theme.title));
          doc.text(traitLabels[trait], margin.left, margin.y);
          doc.setTextColor(...rgb(theme.muted));
          doc.text(`${score}%`, margin.left + contentW, margin.y, { align: 'right' });
          margin.y += 4;
          drawBar(doc, theme, margin.left, margin.y, contentW, score, barColor);
          margin.y += 5;
          if (data.evidence) {
            doc.setFontSize(7);
            doc.setTextColor(...rgb(theme.muted));
            const evLines = doc.splitTextToSize(`"${data.evidence}"`, contentW);
            for (const l of evLines) {
              doc.text(l, margin.left, margin.y);
              margin.y += 3;
            }
          }
          if (data.indicators?.length > 0) {
            doc.setFontSize(7);
            doc.setTextColor(...rgb(theme.muted));
            for (const ind of data.indicators) {
              ensureSpace(doc, 4, theme, margin);
              doc.text(`• ${ind}`, margin.left + 2, margin.y);
              margin.y += 3.5;
            }
          }
          margin.y += 3;
        }

        // Cognitive Architecture
        sectionHeader(doc, theme, margin, '◆', 'COGNITIVE ARCHITECTURE', theme.violet);
        const cogArch = dsp.cognitive_architecture || {};
        const cogFields = [
          ['THINKING STYLE', cogArch.thinking_style],
          ['EPISTEMIC REQUIREMENTS', cogArch.epistemic_requirements],
          ['DEFENSE MECHANISMS', cogArch.defense_mechanisms],
        ];
        for (const [label, val] of cogFields) {
          if (!val) continue;
          ensureSpace(doc, 10, theme, margin);
          doc.setFontSize(7);
          doc.setTextColor(...rgb(theme.muted));
          doc.text(label, margin.left, margin.y);
          margin.y += 4;
          wrappedText(doc, theme, margin, val);
        }
        if (cogArch.sub_sections?.length > 0) {
          for (const sub of cogArch.sub_sections) {
            ensureSpace(doc, 10, theme, margin);
            doc.setFontSize(7);
            doc.setTextColor(...rgb(theme.muted));
            doc.text((sub.title || '').toUpperCase(), margin.left, margin.y);
            margin.y += 4;
            wrappedText(doc, theme, margin, sub.content);
          }
        }

        // Behavioral Patterns
        if (dsp.behavioral_patterns?.length > 0) {
          sectionHeader(doc, theme, margin, '▸', 'BEHAVIORAL PATTERNS', theme.green);
          for (const pat of dsp.behavioral_patterns) {
            ensureSpace(doc, 18, theme, margin);
            doc.setFontSize(9);
            doc.setTextColor(...rgb(theme.accent));
            doc.text(pat.label || '', margin.left, margin.y);
            margin.y += 4;
            wrappedText(doc, theme, margin, pat.description);
            if (pat.context) {
              doc.setFontSize(7);
              doc.setTextColor(...rgb(theme.muted));
              const ctxLines = doc.splitTextToSize(pat.context, contentW);
              for (const l of ctxLines) {
                ensureSpace(doc, 4, theme, margin);
                doc.text(l, margin.left, margin.y);
                margin.y += 3.5;
              }
              margin.y += 2;
            }
          }
        }

        // Predictive Model
        if (dsp.action_response_matrix?.length > 0) {
          sectionHeader(doc, theme, margin, '▸', 'SUBJECT SIMULATION — PREDICTIVE MODEL', theme.green);
          for (const pred of dsp.action_response_matrix) {
            const trigger = pred.trigger || pred.scenario || '';
            const behavior = pred.predicted_behavior || pred.response || '';
            const prob = pred.probability || 75;
            const probColor = prob >= 80 ? theme.green : prob >= 60 ? theme.accent : theme.rose;

            ensureSpace(doc, 24, theme, margin);

            if (pred.inference_class) {
              doc.setFontSize(7);
              doc.setTextColor(...rgb(pred.inference_class === 'forward_inference' ? theme.violet : theme.cyan));
              doc.text(pred.inference_class === 'forward_inference' ? 'FORWARD INFERENCE' : 'PATTERN RECURRENCE', margin.left, margin.y);
              margin.y += 4;
            }

            doc.setFontSize(7);
            doc.setTextColor(...rgb(theme.accent));
            doc.text('SCENARIO', margin.left, margin.y);
            margin.y += 3.5;
            wrappedText(doc, theme, margin, trigger, { fontSize: 8 });

            if (pred.observed_basis) {
              doc.setFontSize(7);
              doc.setTextColor(...rgb(theme.cyan));
              doc.text('OBSERVED BASIS', margin.left, margin.y);
              margin.y += 3.5;
              wrappedText(doc, theme, margin, pred.observed_basis, { fontSize: 7, color: theme.muted });
            }

            if (pred.architecture_mechanism) {
              doc.setFontSize(7);
              doc.setTextColor(...rgb(theme.violet));
              doc.text('ARCHITECTURE MECHANISM', margin.left, margin.y);
              margin.y += 3.5;
              wrappedText(doc, theme, margin, pred.architecture_mechanism, { fontSize: 8 });
            }

            if (pred.trajectory?.length > 0) {
              doc.setFontSize(7);
              doc.setTextColor(...rgb(theme.green));
              doc.text('PREDICTED TRAJECTORY', margin.left, margin.y);
              margin.y += 4;
              pred.trajectory.forEach((step, si) => {
                wrappedText(doc, theme, margin, `${si + 1}. ${step}`, { fontSize: 8, x: margin.left + 3, maxW: contentW - 6 });
              });
            }

            if (pred.branches?.length > 0) {
              doc.setFontSize(7);
              doc.setTextColor(...rgb(theme.accent));
              doc.text('ALTERNATIVE BRANCHES', margin.left, margin.y);
              margin.y += 4;
              for (const b of pred.branches) {
                wrappedText(doc, theme, margin, `IF ${b.condition}`, { fontSize: 7, color: theme.accent, x: margin.left + 3, maxW: contentW - 6 });
                wrappedText(doc, theme, margin, `→ ${b.path}`, { fontSize: 7, color: theme.muted, x: margin.left + 3, maxW: contentW - 6 });
              }
            }

            if (pred.accelerants) {
              doc.setFontSize(7);
              doc.setTextColor(...rgb(theme.rose));
              doc.text('ACCELERANTS', margin.left, margin.y);
              margin.y += 3.5;
              wrappedText(doc, theme, margin, pred.accelerants, { fontSize: 7, color: theme.muted });
            }

            if (pred.interrupters) {
              doc.setFontSize(7);
              doc.setTextColor(...rgb(theme.green));
              doc.text('INTERRUPTERS', margin.left, margin.y);
              margin.y += 3.5;
              wrappedText(doc, theme, margin, pred.interrupters, { fontSize: 7, color: theme.muted });
            }

            if (pred.least_certain) {
              doc.setFontSize(7);
              doc.setTextColor(...rgb(theme.muted));
              doc.text('LEAST CERTAIN', margin.left, margin.y);
              margin.y += 3.5;
              wrappedText(doc, theme, margin, pred.least_certain, { fontSize: 7, color: theme.muted });
            }

            doc.setFontSize(7);
            doc.setTextColor(...rgb(theme.green));
            doc.text('HEADLINE OUTCOME', margin.left, margin.y);
            margin.y += 3.5;
            wrappedText(doc, theme, margin, behavior, { fontSize: 8 });

            doc.setFontSize(8);
            doc.setTextColor(...rgb(probColor));
            doc.text(`Probability: ${prob}%`, margin.left, margin.y);
            if (pred.confidence_interval) {
              doc.setTextColor(...rgb(theme.muted));
              doc.text(`  CI: [${pred.confidence_interval.lower || 0}%, ${pred.confidence_interval.upper || 0}%]`, margin.left + 35, margin.y);
            }
            margin.y += 4;
            drawBar(doc, theme, margin.left, margin.y, 80, prob, probColor);
            margin.y += 6;

            if (pred.temporal_factors) {
              doc.setFontSize(7);
              doc.setTextColor(...rgb(theme.violet));
              doc.text('TEMPORAL: ', margin.left, margin.y);
              doc.setTextColor(...rgb(theme.muted));
              const tfLines = doc.splitTextToSize(pred.temporal_factors, contentW - 20);
              doc.text(tfLines[0] || '', margin.left + 18, margin.y);
              margin.y += 4;
            }
            margin.y += 2;
          }
        }

        // Motivations & Fears
        const hasMot = dsp.motivations?.length > 0;
        const hasFears = dsp.fears?.length > 0;
        if (hasMot || hasFears) {
          sectionHeader(doc, theme, margin, '◉', 'CORE DRIVERS', theme.green);
          if (hasMot) {
            doc.setFontSize(8);
            doc.setTextColor(...rgb(theme.green));
            doc.text('MOTIVATIONS', margin.left, margin.y);
            margin.y += 4;
            for (const m of dsp.motivations) {
              ensureSpace(doc, 4, theme, margin);
              doc.setFontSize(8);
              doc.setTextColor(...rgb(theme.text));
              doc.text(`▸ ${m}`, margin.left + 2, margin.y);
              margin.y += 4;
            }
            margin.y += 2;
          }
          if (hasFears) {
            doc.setFontSize(8);
            doc.setTextColor(...rgb(theme.rose));
            doc.text('FEARS', margin.left, margin.y);
            margin.y += 4;
            for (const f of dsp.fears) {
              ensureSpace(doc, 4, theme, margin);
              doc.setFontSize(8);
              doc.setTextColor(...rgb(theme.text));
              doc.text(`▸ ${f}`, margin.left + 2, margin.y);
              margin.y += 4;
            }
            margin.y += 2;
          }
        }

        // Final Assessment
        if (dsp.final_assessment) {
          sectionHeader(doc, theme, margin, '■', 'FINAL ASSESSMENT', theme.accent);
          wrappedText(doc, theme, margin, dsp.final_assessment);
        }

        // Conflicts
        if (subject.conflicts_detected?.length > 0) {
          sectionHeader(doc, theme, margin, '⚠', 'ANALYSIS CONFLICTS', theme.rose);
          for (const c of subject.conflicts_detected) {
            ensureSpace(doc, 8, theme, margin);
            wrappedText(doc, theme, margin, c.description, { color: theme.rose, fontSize: 8 });
            if (c.resolution) {
              wrappedText(doc, theme, margin, `Resolution: ${c.resolution}`, { color: theme.muted, fontSize: 7 });
            }
          }
        }
      }

      // ══════════════════════════════════════════════════════════════════════════
      // ESOTERIC CONTENT (legacy concatenation for merged, or standalone)
      // ══════════════════════════════════════════════════════════════════════════
      if ((exportMode === 'esoteric' || exportMode === 'merged') && esp) {
        doc.addPage();
        drawPageBg(doc, theme);
        margin.y = 20;

        if (exportMode === 'merged') {
          margin.y = 60;
          doc.setFontSize(8);
          doc.setTextColor(...rgb(theme.muted));
          doc.text('SUPPLEMENTARY LAYER', pageW / 2, margin.y, { align: 'center' });
          margin.y += 8;
          doc.setFontSize(16);
          doc.setTextColor(...rgb(theme.violet));
          doc.text('Esoteric Intelligence Profile', pageW / 2, margin.y, { align: 'center' });
          margin.y += 6;
          doc.setFontSize(8);
          doc.setTextColor(...rgb(theme.muted));
          doc.text('CP-012-O-D-ESP', pageW / 2, margin.y, { align: 'center' });
          margin.y += 5;
          doc.setTextColor(...rgb(theme.muted));
          doc.text(`Fidelity: ${esp.input_fidelity || 'N/A'}  •  Status: ${smeStatusLabel(esp)}  •  Executed: ${esp.date_executed || 'N/A'}`, pageW / 2, margin.y, { align: 'center' });
          margin.y += 14;

          doc.addPage();
          drawPageBg(doc, theme);
          margin.y = 20;
        } else {
          doc.setFontSize(7);
          doc.setTextColor(...rgb(theme.muted));
          doc.text(`Fidelity: ${esp.input_fidelity || 'N/A'}  •  Status: ${smeStatusLabel(esp)}  •  Executed: ${esp.date_executed || 'N/A'}`, margin.left, margin.y);
          margin.y += 8;
        }

        const espSections = [
          ['✦', 'ESOTERIC INQUIRY FRAME', esp.inquiry_frame, theme.violet],
          ['☉', 'ASTROLOGICAL INTERPRETATION (NODE ALPHA)', esp.astrological_interpretation, theme.accent],
          ['#', 'NUMEROLOGICAL INTERPRETATION (NODE BETA)', esp.numerological_interpretation, theme.cyan],
          ['◈', 'UNIFIED EMOTIONAL SYNTHESIS', esp.unified_emotional_synthesis, theme.violet],
          ['↗', 'THRESHOLD ASSESSMENT', esp.threshold_assessment, theme.accent],
          ['→', 'STRATEGIC TRANSLATION', esp.strategic_translation, theme.green],
          ['⚠', 'LIMITATION STATEMENT', esp.limitation_statement, theme.muted],
        ];

        for (const [icon, title, content, color] of espSections) {
          if (!content) continue;
          sectionHeader(doc, theme, margin, icon, title, color);
          wrappedText(doc, theme, margin, content);
          margin.y += 3;
        }

        // SME Validation — a label without a question set was never assessed
        if (esp.sme_validation) {
          sectionHeader(doc, theme, margin, '✓', 'SME VALIDATION CHECK', theme.green);
          const v = esp.sme_validation;
          if (!isSmeAssessed(v)) {
            wrappedText(doc, theme, margin, 'Not assessed. The stored label was recorded by a generation step that never saw this reading, so it carries no information about the reading. Regenerating the profile assesses the reading itself.');
            margin.y += 3;
          } else {
            for (const [key, label] of SME_CRITERIA) {
              ensureSpace(doc, 5, theme, margin);
              const passed = v[key] === true;
              const p = v.probabilities?.[key];
              doc.setFontSize(8);
              doc.setTextColor(...rgb(passed ? theme.green : theme.rose));
              doc.text(passed ? '✓' : '✗', margin.left, margin.y);
              doc.setTextColor(...rgb(theme.text));
              doc.text(typeof p === 'number' ? `${label} (${p.toFixed(2)})` : label, margin.left + 6, margin.y);
              margin.y += 5;
            }
            margin.y += 2;
            doc.setFontSize(8);
            doc.setTextColor(...rgb(theme.muted));
            doc.text(`Execution Status: ${v.execution_status} · assessed against this reading (${v.question_set})`, margin.left, margin.y);
            margin.y += 6;
          }
        }
      }
    }

    // ══════════════════════════════════════════════════════════════════════════
    // FOOTER ON EVERY PAGE
    // ══════════════════════════════════════════════════════════════════════════
    const totalPages = doc.internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      const pH = doc.internal.pageSize.getHeight();
      doc.setFontSize(6);
      doc.setTextColor(...rgb(theme.muted));
      doc.text('APOLLO PROFILING ENGINE • CONFIDENTIAL', pageW / 2, pH - 8, { align: 'center' });
      doc.text(`Page ${i} of ${totalPages}`, pageW / 2, pH - 4, { align: 'center' });
    }

    // Return PDF
    const pdfBytes = doc.output('arraybuffer');
    const filename = `${(subject.name || 'subject').replace(/\s+/g, '_')}_${exportMode}_${new Date().toISOString().split('T')[0]}.pdf`;

    return new Response(pdfBytes, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});