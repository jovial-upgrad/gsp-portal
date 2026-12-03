/**
 * A link to one commission line (Suman with Jovial, 2 Dec): every transaction record has its own address, so one person
 * can send another straight to it. In the prototype the address is the page's own URL with `#line/<transaction ID>`;
 * opening it signs in to the role and opens Commission lines with that line's window on top.
 */
import { useSyncExternalStore } from 'react';

const PREFIX = 'line/';

/** The transaction ID in the address, if it's a line link. */
export const lineInHash = (hash: string = typeof window === 'undefined' ? '' : window.location.hash): string | null => {
  const k = decodeURIComponent(hash.replace(/^#/, ''));
  return k.startsWith(PREFIX) && k.length > PREFIX.length ? k.slice(PREFIX.length) : null;
};
/** Whether a hash token (without #) is a line link: the app treats it as the signed-in portal's home route. */
export const isLineToken = (token: string) => token.startsWith(PREFIX) && token.length > PREFIX.length;
/** The full address of a line's record. */
export const lineHref = (id: string) => {
  const { origin, pathname, search } = window.location;
  return `${origin === 'null' ? '' : origin}${pathname}${search}#${PREFIX}${encodeURIComponent(id)}`;
};

// the address bar's line, kept here so opening and closing a record updates it without a page jump
let current: string | null = typeof window === 'undefined' ? null : lineInHash();
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    const next = lineInHash();
    if (next !== current) {
      current = next;
      emit();
    }
  });
}
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};

/** The line the address points at (null: none). */
export const useLineLink = () => useSyncExternalStore(subscribe, () => current, () => null);

// S23: the address to go back to when a line's window closes: the page's own (proto/pageLink.ts sets it)
let base: () => string = () => '#home';
export const setLineBase = (f: () => string) => {
  base = f;
};

/** Show a line's address in the address bar while its record is open (null: back to the page's own address). */
export function setLineLink(id: string | null) {
  if (id === current) return;
  current = id;
  try {
    window.history.replaceState(null, '', id ? `#${PREFIX}${encodeURIComponent(id)}` : base());
  } catch {
    /* the address can't change here (a sandboxed preview): the record still opens */
  }
  emit();
}
