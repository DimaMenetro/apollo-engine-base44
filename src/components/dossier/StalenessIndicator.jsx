import React from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { light, dark } from '../ui/LiquidGlass';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import useSourceRevisions from '@/hooks/useSourceRevisions';

/**
 * StalenessIndicator — Phase 9: compares the content revisions the dossier was
 * built from (unified_dossier.source_revision) with the current DSP and ESP, so
 * same-day regenerations are detected. Dossiers built before revision tracking
 * fall back to the day-granular source dates, and say so.
 */
export default function StalenessIndicator({ unifiedDossier, dsp, esotericProfile }) {
  const { isDark } = useTheme();
  const t = isDark ? dark : light;
  const built = unifiedDossier?.source_revision;
  const revisionBased = !!(built?.dsp && built?.esp);
  const current = useSourceRevisions(revisionBased ? dsp : null, revisionBased ? esotericProfile : null);

  if (!unifiedDossier?.date_synthesized) return null;
  if (revisionBased && !current) return null; // revisions still computing

  const dspStale = revisionBased
    ? current.dsp !== built.dsp
    : dsp?.date_of_synthesis && unifiedDossier.dsp_source_date && dsp.date_of_synthesis !== unifiedDossier.dsp_source_date;

  const espStale = revisionBased
    ? current.esp !== built.esp
    : esotericProfile?.date_executed && unifiedDossier.esoteric_source_date && esotericProfile.date_executed !== unifiedDossier.esoteric_source_date;

  const isStale = dspStale || espStale;

  if (!isStale) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8,
        padding: '8px 14px', borderRadius: 10,
        background: isDark ? 'rgba(16,185,129,0.08)' : 'rgba(16,185,129,0.06)',
        border: '1px solid rgba(16,185,129,0.20)',
      }}>
        <CheckCircle2 style={{ width: 13, height: 13, color: '#10b981', flexShrink: 0 }} />
        <span style={{ fontSize: 11, color: '#10b981' }}>
          {revisionBased
            ? `Synthesis current — DSP and Esoteric Profile content unchanged since ${unifiedDossier.date_synthesized}`
            : `Source dates unchanged since ${unifiedDossier.date_synthesized} — this dossier predates revision tracking, so same-day changes are not detectable`}
        </span>
      </div>
    );
  }

  const staleItems = [];
  if (dspStale) staleItems.push('DSP');
  if (espStale) staleItems.push('Esoteric Profile');

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8,
      padding: '10px 14px', borderRadius: 10,
      background: isDark ? 'rgba(245,158,11,0.08)' : 'rgba(245,158,11,0.06)',
      border: '1px solid rgba(245,158,11,0.25)',
    }}>
      <AlertTriangle style={{ width: 14, height: 14, color: '#f59e0b', flexShrink: 0 }} />
      <div>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#f59e0b' }}>
          Synthesis may be stale
        </span>
        <p style={{ fontSize: 11, color: isDark ? 'rgba(245,158,11,0.75)' : '#92400e', margin: '2px 0 0' }}>
          {staleItems.join(' and ')} updated since last synthesis ({unifiedDossier.date_synthesized}). Consider re-synthesizing.
        </p>
      </div>
    </div>
  );
}