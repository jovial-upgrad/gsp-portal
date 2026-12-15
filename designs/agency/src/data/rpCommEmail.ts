/**
 * An RP's Commissions email (Jovial, 15 Dec; R577 at sign-up): where commission statements and remittances go. Given at
 * sign-up ("Send commission statements to this email" unticked), then kept on the RP's record: RP Admin changes it on
 * Profile › Business details, RP Ops on the RP's record. One store for both, as the product's RP record would be, so each
 * reads the other's change. Empty means the sign-up email. Every change leaves a line (who, when, from → to) that RP Ops'
 * Logs show. Seeded only from the RP record (`RecruitmentPartner.commEmail`) or the sign-up form; nothing written here.
 */
import { useSyncExternalStore } from 'react';

export type CommEmailLine = { at: number; what: string; by: string; from: string; to: string };
type Entry = { email: string; lines: CommEmailLine[] };

let store: Record<string, Entry> = {};
const subs = new Set<() => void>();
const empty: CommEmailLine[] = [];
const entry = (key: string, seed = ''): Entry => (store[key] ??= { email: seed.trim(), lines: empty });
/** The key of an RP's entry: its record's ID, or (a partner that has just signed up, not yet in GSP's list) its name. */
export const commEmailKey = (rp: { id: string } | undefined, name: string) => rp?.id ?? `signup:${name}`;
/** The Commissions email now ('' = the sign-up email). `seed`: what the RP record or sign-up form holds. */
export const commEmailOf = (key: string, seed?: string) => entry(key, seed).email;
/** Words for a value in the log: the email, or that it's the sign-up email. */
const said = (x: string) => x || 'the sign-up email';
/** Changes it, with the line it leaves in the RP's log. */
export function setCommEmail(key: string, email: string, by: string, seed?: string, at = Date.now()) {
  const was = entry(key, seed);
  const to = email.trim();
  if (to === was.email) return false;
  const what = `Commissions email changed by ${by}: ${said(was.email)} → ${said(to)}`;
  store = { ...store, [key]: { email: to, lines: [...was.lines, { at, what, by, from: was.email, to }] } };
  subs.forEach((f) => f());
  return true;
}
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f));
/** The RP's Commissions email and its log lines, kept up to date wherever it's changed. */
export function useCommEmail(key: string, seed?: string): [string, CommEmailLine[]] {
  const e = useSyncExternalStore(subscribe, () => entry(key, seed), () => entry(key, seed));
  return [e.email, e.lines];
}
/** Back to the records' own values (tests). */
export const resetCommEmails = () => ((store = {}), subs.forEach((f) => f()));
/** "Same as the sign-up email (x@y)" when it's empty. */
export const commEmailText = (email: string, signup: string) => email || `Same as the sign-up email (${signup})`;
