import React from 'react';
import { Star } from 'lucide-react';
import { useTheme } from '../theme/ThemeProvider';
import { light, dark } from '../ui/LiquidGlass';

// Shown instead of pass/fail bars when the stored label was never assessed
// against the reading (recorded before the 2026-12-26 correction).
const GRAY = '#94a3b8';

export default function SmeNotAssessed() {
  const { isDark } = useTheme();
  const t = isDark ? dark : light;

  return (
    <div style={{
      padding: '20px 24px', borderRadius: 16,
      background: 'rgba(148,163,184,0.06)', border: '1px solid rgba(148,163,184,0.25)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <Star style={{ width: 13, height: 13, color: GRAY }} />
        <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.14em', color: GRAY }}>
          SME Validation Dashboard
        </span>
        <span style={{
          fontSize: 10, fontFamily: 'monospace', fontWeight: 700, padding: '2px 8px', borderRadius: 999,
          marginLeft: 'auto', background: `${GRAY}15`, color: GRAY, border: `1px solid ${GRAY}30`,
        }}>
          NOT ASSESSED
        </span>
      </div>
      <p style={{ fontSize: 12, lineHeight: 1.6, color: t.muted, margin: 0 }}>
        This profile's compliance label was recorded by a step that never saw the reading, so it says nothing
        about the reading's quality. Regenerate the profile to have the reading itself assessed.
      </p>
    </div>
  );
}