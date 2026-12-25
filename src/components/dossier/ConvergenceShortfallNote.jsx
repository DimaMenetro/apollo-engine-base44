import React from 'react';

/**
 * Explicit record of why fewer entries than the target were generated, or a
 * notice that a pre-contract dossier carries no recorded basis.
 */
export default function ConvergenceShortfallNote({ text, color, t }) {
  if (!text) return null;
  return (
    <p style={{
      fontSize: 11, color: t.muted, lineHeight: 1.5, margin: '0 0 10px',
      padding: '8px 12px', borderRadius: 10, borderLeft: `2px solid ${color}55`,
      background: `${color}0d`,
    }}>
      {text}
    </p>
  );
}