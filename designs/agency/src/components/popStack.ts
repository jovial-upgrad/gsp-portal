import { useEffect, useRef, useState } from 'react';

/**
 * One pop-up at a time (Nesil, 3 Dec; Jovial, 3 Dec, R343): pop-ups (sheets and confirmations) open on a stack. Only the top one shows;
 * the ones under it stay open, with whatever was typed in them, but are hidden until the top one closes, then the
 * one under it shows again with focus back where it was. Every role, every pop-up.
 */
let stack: number[] = [];
let next = 0;
const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());

/** True while this open pop-up has another opened over it. */
export function usePopLayer(open: boolean): boolean {
  const id = useRef(0);
  if (!id.current) id.current = ++next;
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    const me = id.current;
    stack = [...stack.filter((x) => x !== me), me];
    notify();
    return () => {
      stack = stack.filter((x) => x !== me);
      notify();
    };
  }, [open]);
  // a pop-up just opening isn't on the stack yet: it's on top, never covered (else it would hand focus back to the
  // page when it lands, as Restore → the terms editor did)
  const covered = open && stack.includes(id.current) && stack[stack.length - 1] !== id.current;
  // keep focus where it was while covered, and give it back when the pop-up shows again
  const saved = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (covered) saved.current = document.activeElement as HTMLElement | null;
    else if (saved.current) {
      const el = saved.current;
      saved.current = null;
      window.setTimeout(() => el.focus?.({ preventScroll: true }), 40);
    }
  }, [covered]);
  return covered;
}
