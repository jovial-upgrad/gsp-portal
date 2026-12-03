/**
 * N28 (Jovial, 3 Dec: "mentions should just be a notification perhaps"): a university's message in an application's
 * chat that names any of the commission settings' chat words notifies the people in the settings' queue (Commissions:
 * IP lines) on the bell, quoting it and opening the application (on its chat where the role has one), instead of making
 * a task (T104 is off). Read from the applications' chats as they are now: a
 * message written in the chat (not an email placed there), from the day commissions went live. Whole words, any case;
 * a plural counts ("invoices").
 */
import { courseOf, type Application } from '../../data/applications';
import { fullName, type Student } from '../../data/students';
import type { Note } from '../../data/inbox';
import { queueMembers } from '../../admin/data/mywork';
import type { Settings } from './model';

const norm = (t: string) => ` ${t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
const esc = (t: string) => t.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');

/** The words of the settings a message names, in the settings' order. */
export function mentionWords(text: string, words: string[]): string[] {
  const t = norm(text);
  return words.filter((w) => {
    const k = norm(w).trim();
    return !!k && new RegExp(`\\s${esc(k)}(e?s)?\\s`).test(t);
  });
}

/** The bell's notes for `me`: none unless they're in the settings' queue. */
export function chatMentionNotes(apps: Application[], students: Student[], settings: Pick<Settings, 'chatAlert' | 'liveFrom'>, me: string, now = Date.now()): Note[] {
  const alert = settings.chatAlert;
  if (!alert?.words.length || !queueMembers(alert.queue).names.includes(me)) return [];
  const live = new Date(`${settings.liveFrom}T00:00:00`).getTime();
  return apps.flatMap((a) => {
    const uni = courseOf(a).uni.name;
    const s = students.find((x) => x.id === a.studentId);
    const who = s ? fullName(s) : a.studentId;
    return a.chat
      .filter((m) => m.from === 'uni' && m.via !== 'email' && m.at >= live)
      .flatMap((m): Note[] => {
        const hit = mentionWords(m.text, alert.words);
        if (!hit.length) return [];
        const quote = m.text.length > 140 ? `${m.text.slice(0, 137).trimEnd()}…` : m.text;
        return [{ id: `n28-${a.id}-${m.id}`, kind: 'chat', title: `${uni} wrote about ${hit.join(', ')}`, text: `${who} · ${a.id}: “${quote}”`, at: m.at, read: m.at < now - 2 * 86_400_000, to: { app: a.id, tab: 'chat' } }];
      });
  });
}
