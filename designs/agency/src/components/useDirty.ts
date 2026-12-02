import { useEffect, useState } from 'react';

const PENDING = '\u0000pending';

/**
 * QA r3b (N5): whether a form holds unsaved changes, for a sheet's `dirty`. It keeps what the form held once it had
 * opened (after the form's own reset on open has run) and compares the current value with it, so a change made and
 * then undone isn't a change. Pass what Save would save; leave out view state such as a folded section.
 */
export function useDirty(open: boolean, value: unknown): boolean {
  const json = JSON.stringify(value) ?? '';
  const [snap, setSnap] = useState<string | null>(null);
  // on open, wait one render: the form's reset on open lands in the same batch as this
  useEffect(() => {
    setSnap(open ? PENDING : null);
  }, [open]);
  useEffect(() => {
    if (open && snap === PENDING) setSnap(json);
  }, [open, snap, json]);
  return open && snap !== null && snap !== PENDING && snap !== json;
}
