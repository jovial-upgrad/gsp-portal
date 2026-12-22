import { UNIVERSITIES } from './courses';
import { STATUS, andList, type Application } from './applications';
import { statusOf, type Announcement } from '../institution/data/announcements';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * The bell and the megaphone at the top right of the portal (Nesil, 30 Oct; every role).
 * **Notifications** are about the portal's own work: what the system did (a status, a document sent back), messages
 * in an application's chat, and emails sent or received; sample ones, and real ones from the other role while
 * connected. **Announcements** are in the model GSP's Institution Team publishes them in (its sample data; what that
 * team changes stays in its role).
 */

export type NoteKind = 'system' | 'chat' | 'mail';
export const NOTE_KINDS: [NoteKind, string][] = [
  ['system', 'System'],
  ['chat', 'Chat'],
  ['mail', 'Mail'],
];
/** Where a notification takes you: an application, a student's record, or a page. */
export type NoteTarget = { app: string; /** The application's tab to open on (3 Dec: a chat mention opens the chat). */ tab?: 'chat' } | { student: string } | { page: 'home' | 'earnings' | 'profile' };
export type Note = { id: string; kind: NoteKind; title: string; text: string; at: number; read?: boolean; to?: NoteTarget };

const ago = (d: number, h = 0) => Date.now() - d * DAY - h * HOUR;
/** Every status's name, so a Logs line that is one reads as the status it moved to. */
const STATUS_TEXTS = new Set(Object.values(STATUS).map((x) => x.text));

/** Still registering, or with GSP for verification: what the portal has said so far. */
function onboardingNotes(access: 'setup' | 'verifying', sentBack?: { title: string; text: string; at: number } | null): Note[] {
  // Demo 1: GSP sending documents back is one notification, naming each document's type (not one per document)
  if (access === 'verifying' && sentBack)
    return [
      { id: `n-ob-back-${sentBack.at}`, kind: 'system', title: sentBack.title, text: sentBack.text, at: sentBack.at, to: { page: 'profile' } },
      { id: 'n-ob-sent', kind: 'system', title: 'Documents sent to GSP', text: 'For review, usually within 1 working day.', at: sentBack.at - 3 * HOUR, read: true, to: { page: 'home' } },
      { id: 'n-ob-email', kind: 'mail', title: 'Email address verified', text: 'Your account is ready.', at: sentBack.at - 4 * HOUR, read: true },
    ];
  return access === 'setup'
    ? [
        { id: 'n-ob-email', kind: 'mail', title: 'Email address verified', text: 'Your account is ready. Add the business details and documents to send to GSP.', at: ago(0, 0.2), to: { page: 'home' } },
        { id: 'n-ob-hello', kind: 'system', title: 'Welcome to the GSP Partner Portal', text: 'Finish registering to open course search and your profile.', at: ago(0, 0.25), read: true, to: { page: 'home' } },
      ]
    : [
        { id: 'n-ob-sent', kind: 'system', title: 'Your documents are under review', text: 'Usually within 1 working day. You’ll get an email too.', at: ago(0, 0.1), to: { page: 'home' } },
        { id: 'n-ob-mail', kind: 'mail', title: 'Email sent to you', text: 'A copy of what you sent GSP, for your records.', at: ago(0, 0.1), to: { page: 'home' } },
        { id: 'n-ob-email', kind: 'mail', title: 'Email address verified', text: 'Your account is ready.', at: ago(0, 1), read: true },
      ];
}

/** What a notification says about an application: the student, the university and the agency it's for. */
export type About = { student: string; uni: string; agency: string };
/** The bell keeps the last two weeks of what the records say, at most 12, and anything older than a day starts read. */
const RECORD_DAYS = 14;
const RECORD_MAX = 12;

/**
 * The bell's starting notifications, worked out from the records (Q-C8, Jovial 21 Dec): each application's chat and
 * Logs, read by the same rule as a change from the other side while connected (`notesFromChange`), as if everything in
 * them had just arrived. Nothing is written in: a notification exists only if a record makes it. A deferral copy is
 * news of the deferral (the agency's side only: GSP made it); notes with the same id are one.
 */
export function notesFromRecords(role: 'rp' | 'gsp', apps: Application[], about: (a: Application) => About, now = Date.now()): Note[] {
  const all = apps.flatMap((a) =>
    a.deferredFrom ? (role === 'rp' ? notesFromChange(role, undefined, a, about(a)) : []) : notesFromChange(role, { ...a, chat: [], history: [], deferredTo: undefined }, a, about(a)),
  );
  const seen = new Set<string>();
  return all
    .filter((n) => n.at >= now - RECORD_DAYS * DAY && n.at <= now && !seen.has(n.id) && !!seen.add(n.id))
    .sort((x, y) => y.at - x.at)
    .slice(0, RECORD_MAX)
    .map((n) => ({ ...n, read: n.at < now - DAY }));
}

/**
 * The notifications for a role and the account's state: from its records (`notesFromRecords`), and, once GSP has
 * verified the agency, that news first. A new agency with no records yet has only that.
 */
export function notesFor(role: 'rp' | 'gsp', o: { access: 'setup' | 'verifying' | 'all'; agency: string; apps: Application[]; about: (a: Application) => About; sentBack?: { title: string; text: string; at: number } | null }): Note[] {
  if (o.access !== 'all') return onboardingNotes(o.access, o.sentBack);
  return [...notesFromRecords(role, o.apps, o.about), { id: 'n-verified', kind: 'system', title: `GSP verified ${o.agency}`, text: 'Students, applications and commission are open.', at: ago(5), read: true, to: { page: 'home' } }];
}

/**
 * Real notifications (30 Oct): an application the other role changed while connected, turned into what happened.
 * Its new chat messages from the other side (a university's email placed in the chat counts as Mail), then its new
 * activity from the other side (a status, a request, an upload, a verified document), leaving out activity the
 * messages already say. An application the other role started is one notification.
 */
export function notesFromChange(role: 'rp' | 'gsp', before: Application | undefined, after: Application, c: { student: string; uni: string; agency: string }): Note[] {
  const theirs: string[] = role === 'rp' ? ['gsp', 'uni'] : ['you'];
  const about = `${c.student} · ${c.uni}`;
  const to = { app: after.id };
  // Q10 (Jovial, 2 Dec): a deferral's copy is news of the deferral, not a new application.
  // QA r3b (N7): one deferral is one notification. The copy arriving and the original closing both say it, with the
  // same id, so whichever comes first is kept and the other is dropped as a repeat; it opens the copy.
  const deferNote = (from: string, copy: string, intake: string, at: number): Note => ({ id: `live-defer-${copy}`, kind: 'system', title: `Deferred to the ${intake} intake`, text: `${about}: ${from} continues as ${copy}.`, at, to: { app: copy } });
  if (!before && after.deferredFrom) return [deferNote(after.deferredFrom, after.id, after.intake, after.created)];
  if (!before)
    return [{ id: `live-${after.id}-new`, kind: 'system', title: role === 'rp' ? 'GSP started an application' : `New application from ${c.agency}`, text: about, at: after.created, to }];
  const had = new Set(before.chat.map((m) => m.id));
  const msgs = after.chat.filter((m) => !had.has(m.id) && theirs.includes(m.from));
  const seen = new Set(before.history.map((e) => `${e.who}|${e.text}`));
  const said = new Set(msgs.map((m) => m.at));
  const deferred = after.deferredTo && !before.deferredTo && after.end ? after.end : null;
  const acts = after.history.filter((e) => theirs.includes(e.who) && !seen.has(`${e.who}|${e.text}`) && !said.has(e.at) && !(deferred && e.at === deferred.at));
  const clip = (s: string) => (s.length > 110 ? `${s.slice(0, 107).trimEnd()}…` : s);
  // a Logs line the agency's own portal wrote as "You" names the agency to anyone else
  const actor = (by: string | undefined, who: string) => (by && by !== 'You' ? by : who === 'uni' ? c.uni : who === 'gsp' ? 'GSP' : c.agency);
  const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
  // a line that names who did it ("GSP checked…") or is a status name reads as it is; anything else follows its actor
  const actTitle = (who: string, text: string) => {
    const started = /^Application started for (.+)$/.exec(text);
    return started ? `${who} started an application for ${started[1]}` : /^GSP\b/.test(text) ? text : STATUS_TEXTS.has(text) ? `Now ${lower(text)}` : `${who} ${lower(text)}`;
  };
  return [
    ...msgs.map(
      (m, i): Note =>
        m.via === 'email'
          ? { id: `live-${after.id}-${m.id}`, kind: 'mail', title: `Email from ${m.name}`, text: `${about}: “${clip(m.text)}”`, at: m.at + i, to }
          : { id: `live-${after.id}-${m.id}`, kind: 'chat', title: m.docs?.length ? `${m.name} asked for ${m.docs.length === 1 ? 'a document' : `${m.docs.length} documents`}` : m.request && !m.text ? `${m.name} asked for a document` : `${m.name} sent a message`, text: m.text ? `${about}: “${clip(m.text)}”` : m.docs?.length ? `${about}: ${andList(m.docs.map((d) => d.name))}` : m.requestName ? `${about}: ${m.requestName}` : about, at: m.at + i, to },
    ),
    ...acts.map((e, i): Note => ({ id: `live-${after.id}-${e.at}-${i}`, kind: 'system', title: actTitle(actor(e.by, e.who), e.text), text: about, at: e.at + i, to })),
    ...(deferred && theirs.includes('gsp') ? [deferNote(after.id, after.deferredTo!, deferred.intake ?? after.intake, deferred.at)] : []),
  ];
}

/** One announcement as the megaphone shows it: its category, the university it's about, and the words without formatting. */
export type Notice = { id: string; kind: string; tag: string; title: string; text: string; at: number; uni?: string; uniName?: string };

/**
 * The Institution Team's live announcements, for a role (30 Oct). RP Admin gets the ones sent to RPs, for its role
 * (RP Admin), country and sales region, or for everyone; GSP's own teams see every live one.
 */
export function noticesFor(role: 'rp' | 'gsp', list: Announcement[], names: Record<string, string>, country = 'India'): Notice[] {
  const nameOf = (id: string) => names[id] ?? UNIVERSITIES.find((u) => u.id === id)?.name ?? id;
  const forMe = (a: Announcement) =>
    role === 'gsp' ||
    (a.userTypes.includes('RP') && (!a.roles.length || a.roles.includes('RP Admin')) && (!a.countries.length || a.countries.includes(country)) && (!a.regions.length || a.regions.includes(country) || a.regions.includes('Global')));
  return list
    .filter((a) => statusOf(a) === 'Published' && forMe(a))
    .map((a) => ({
      id: a.id,
      kind: a.category,
      tag: a.subcategory ? `${a.category} · ${a.subcategory}` : a.category,
      title: a.title,
      text: a.body.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(),
      at: new Date(`${a.publish.slice(0, 10)}T09:00:00`).getTime(),
      uni: a.unis[0],
      uniName: a.unis.length > 1 ? `${a.unis.length} universities` : a.unis[0] ? nameOf(a.unis[0]) : 'GSP',
    }));
}
