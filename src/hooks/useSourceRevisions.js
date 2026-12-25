import { useEffect, useState } from 'react';
import { dspRevision, espRevision } from '@/lib/sourceRevision';

// Current content revisions of the DSP and ESP (null while computing or when
// either source is absent). Compared against unified_dossier.source_revision.
export default function useSourceRevisions(dsp, esp) {
  const [revisions, setRevisions] = useState(null);

  useEffect(() => {
    if (!dsp || !esp) {
      setRevisions(null);
      return undefined;
    }
    let cancelled = false;
    Promise.all([dspRevision(dsp), espRevision(esp)]).then(([d, e]) => {
      if (!cancelled) setRevisions({ dsp: d, esp: e });
    });
    return () => { cancelled = true; };
  }, [dsp, esp]);

  return revisions;
}