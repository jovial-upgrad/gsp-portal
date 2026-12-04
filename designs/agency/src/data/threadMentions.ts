/**
 * Thread mentions (Jovial, 4 Dec: "mention notifying person"): when someone adds a thread or a reply on a record and
 * @mentions a GSP person, that person gets it on their bell, in whichever GSP role they work. Kept here, one store for
 * every role (as the product's notification service would), and turned into bell notes by the rule below; nothing is
 * written as a note by hand. Mentioning yourself notifies nobody.
 */
import { useSyncExternalStore } from 'react';
import type { Note } from './inbox';

/** One person mentioned once: who, by whom and when, on which record (its name and kind), in which thread, and the words. */
export type ThreadMention = { id: string; to: string; by: string; at: number; record: string; category: string; body: string; reply: boolean };

let list: ThreadMention[] = [];
const subs = new Set<() => void>();
let seq = 0;
/** Records the mentions in a note just added (a thread or a reply): one per person, never the writer. */
export function addMentions(m: { people: string[]; by: string; at: number; record: string; category: string; body: string; reply: boolean }) {
  const fresh = [...new Set(m.people)].filter((p) => p !== m.by).map((to): ThreadMention => ({ id: `tm-${m.at.toString(36)}-${(++seq).toString(36)}`, to, by: m.by, at: m.at, record: m.record, category: m.category, body: m.body, reply: m.reply }));
  if (!fresh.length) return;
  list = [...fresh, ...list];
  subs.forEach((f) => f());
}
export const threadMentions = () => list;
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f));
export const useThreadMentions = () => useSyncExternalStore(subscribe, threadMentions, threadMentions);
/** Back to none (tests). */
export const resetMentions = () => ((list = []), subs.forEach((f) => f()));

/** The words of a note as a short quote. */
const quote = (t: string) => (t.length > 140 ? `${t.slice(0, 137).trimEnd()}…` : t);
/** The bell's notes for `me`: every mention of them, newest first. */
export const mentionNotes = (mentions: ThreadMention[], me: string): Note[] =>
  mentions
    .filter((m) => m.to === me)
    .map((m) => ({ id: `n-tm-${m.id}`, kind: 'chat', title: `${m.by} mentioned you in ${m.reply ? 'a reply on' : 'a thread on'} ${m.record}`, text: `${m.category}: “${quote(m.body)}”`, at: m.at }));
