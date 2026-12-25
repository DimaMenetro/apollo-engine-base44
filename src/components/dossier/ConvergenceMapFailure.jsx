import React from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { light, dark, glassCard } from '../ui/LiquidGlass';
import { ShieldAlert } from 'lucide-react';

/**
 * Shown instead of the Convergence Map when the stored map fails its contract
 * (hollow entries, placeholders, missing score). Nothing is rendered as a
 * finding, and an unsupported stored score is named, not displayed as an arc.
 */
export default function ConvergenceMapFailure({ status, storedScore }) {
  const { isDark } = useTheme();
  const t = isDark ? dark : light;
  const hasEntriesProblem = status.problems.some((p) => p.includes('entry values') || p.includes('no convergence'));

  return (
    <div style={{ ...glassCard(t), padding: 24, borderTop: '2px solid rgba(244,63,94,0.40)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <ShieldAlert style={{ width: 15, height: 15, color: '#f43f5e' }} />
        <h3 style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.12em', color: '#f43f5e', margin: 0 }}>
          Convergence Map — failed validation
        </h3>
      </div>
      <ul style={{ margin: '0 0 10px', paddingLeft: 18, fontSize: 12, color: t.text, lineHeight: 1.6 }}>
        {status.problems.map((p) => <li key={p}>{p}</li>)}
      </ul>
      {typeof storedScore === 'number' && hasEntriesProblem && (
        <p style={{ fontSize: 12, color: t.muted, margin: '0 0 8px', lineHeight: 1.5 }}>
          The stored alignment score ({storedScore}) is not shown: no valid entries support it.
        </p>
      )}
      <p style={{ fontSize: 12, color: t.muted, margin: 0, lineHeight: 1.5 }}>
        This map was saved before the convergence contract was enforced. Re-synthesize to regenerate it under validation.
      </p>
    </div>
  );
}