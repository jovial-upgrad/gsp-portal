/**
 * A recruitment partner's threads, one store for every GSP role (Jovial, 4 Dec: "threads on GSP · Institution's view of
 * an RP: aligned"): RP Ops' record and GSP · Institution's own Recruitment partners page read and add to the same
 * list, as the product's one thread service would. Each thread or reply also leaves a line (who, what) that both
 * pages' Logs show. A record starts with its seeded threads (data/threads.ts); nothing else is written here by hand.
 */
import { useSyncExternalStore } from 'react';
import { sampleThreads, type Thread } from './threads';

/** A line a thread leaves in the RP's Logs: when, and the words (data/threads.ts's threadLogLine / replyLogLine). */
export type ThreadLine = { at: number; what: string };
type Entry = { threads: Thread[]; lines: ThreadLine[] };

let store: Record<string, Entry> = {};
const subs = new Set<() => void>();
const empty: ThreadLine[] = [];
const entry = (id: string): Entry => (store[id] ??= { threads: sampleThreads(id), lines: empty });
/** The RP's threads now (its seeded ones until someone adds to them). */
export const rpThreads = (id: string) => entry(id).threads;
/** The Logs lines its threads and replies left, oldest first. */
export const rpThreadLines = (id: string) => entry(id).lines;
/** Saves the RP's threads after a thread or reply was added, with the line it leaves in the Logs. */
export function saveRpThreads(id: string, threads: Thread[], line: string, at = Date.now()) {
  const was = entry(id);
  store = { ...store, [id]: { threads, lines: [...was.lines, { at, what: line }] } };
  subs.forEach((f) => f());
}
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f));
/** The RP's threads and their Logs lines, kept up to date wherever they're added. */
export function useRpThreads(id: string): [Thread[], ThreadLine[]] {
  const e = useSyncExternalStore(subscribe, () => entry(id), () => entry(id));
  return [e.threads, e.lines];
}
/** Back to the seeded threads (tests). */
export const resetRpThreads = () => ((store = {}), subs.forEach((f) => f()));
