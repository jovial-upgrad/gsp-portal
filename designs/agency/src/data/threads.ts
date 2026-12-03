/**
 * Threads (Nesil, 23 Nov; Jovial, 3 Dec, R345): GSP's internal notes on a record, for the team, not a chat. They sit on
 * Recruitment partners, Master Partners, Institution partners, Universities and Courses.
 *
 * This module is their data source, so no component holds a list:
 * - the categories, one list per kind of record (Jovial, 3 Dec: "categories hard coded", so there's no Admin screen for
 *   them; they're a seeded setting here, read by the pages, never written in a component);
 * - who can be @mentioned: GSP's people, read from GSP · Admin's users (not deactivated);
 * - the sample threads, seeded as records by the record they belong to. Once someone adds or replies, the record keeps
 *   its own list (`threads` on the record) and these no longer apply to it.
 */
import { sampleUsers } from '../admin/data/config';

/** One reply to a thread. */
export type ThreadReply = { id: string; by: string; at: number; body: string };
/** A note the team leaves on a record: a category, the note (with @mentions), who and when; replies under it. */
export type Thread = { id: string; by: string; at: number; category: string; body: string; replies: ThreadReply[] };
/** The kinds of record that carry threads. */
export type ThreadKind = 'rp' | 'mp' | 'ip' | 'uni' | 'course';

/** What a thread can be about, by the kind of record (Nesil's lists, 23 Nov). A seeded setting: no Admin screen (Jovial, 3 Dec). */
const CATEGORIES: Record<ThreadKind, readonly string[]> = (() => {
  const partner = ['Agreement Follow up', 'App Lodgement', 'Commission', 'Due Diligence', 'Training', 'RP Requests', 'GSP Requests', 'Territory', 'Notice', 'General'];
  return {
    rp: partner,
    mp: partner,
    ip: ['Agreement Follow up', 'Commission', 'GSP Requests', 'IP Requests', 'Introduction', 'Lead Follow Up', 'Meeting', 'Renewal', 'Territory', 'General'],
    uni: ['Agreement Follow up', 'App Lodgement', 'Commission', 'GSP Requests', 'IP Requests', 'Introduction', 'Lead Follow Up', 'Meeting', 'Renewal', 'Territory', 'General', 'Scholarship'],
    course: ['Academic Change', 'English Change', 'Intake Change', 'Fee Change'],
  };
})();
export const threadCategories = (kind: ThreadKind): readonly string[] => CATEGORIES[kind];

/** GSP's people a thread can mention: GSP · Admin's users who can sign in. */
export const mentionPeople = (): string[] => [...new Set(sampleUsers().filter((u) => u.status !== 'Deactivated').map((u) => u.name))];
/** Every person a note mentions, in the order they appear. */
export const mentionsIn = (body: string, people = mentionPeople()) =>
  people.filter((p) => body.includes(`@${p}`)).sort((a, b) => body.indexOf(`@${a}`) - body.indexOf(`@${b}`));

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
type Seed = [by: string, ago: number, category: string, body: string, replies?: [by: string, ago: number, body: string][]];
/** The sample threads, by record id: a few notes the team has left (seeded records). */
const SEED: Record<string, Seed[]> = {
  'rp-dhaka': [
    ['Sania', 3 * DAY, 'Due Diligence', 'Met the owner at the Dhaka fair. Their trade licence is being renewed; the new copy should come by Friday. @Leena Thomas please hold the verification until then.', [['Leena Thomas', 2 * DAY + 5 * HOUR, 'Noted. I’ll verify the rest and wait for the licence.']]],
    ['Kamrun', 20 * HOUR, 'App Lodgement', 'They plan 10 to 12 applications for the Feb intake, mostly UK master’s. @Meera Pillai heads-up for the admissions queue.'],
  ],
  'rp-brightpath': [['Aditya Rao', 6 * DAY, 'Training', 'Visited the office; strong counselling team. Interested in Australia for the July intake. @Kavya Menon could we share the new Flinders scholarships with them?']],
  'rp-horizon': [['Saurabh', 5 * DAY, 'Commission', 'They asked when the Semester 2 statements go out. @Lav Likhi could you confirm the date?', [['Lav Likhi', 4 * DAY, 'Statements go on the 10th; theirs is ready.']]]],
  'mp-1001': [['Leena Thomas', 4 * DAY, 'Commission', 'They asked whether their share can apply to Pokhara’s applications from before the link. @Lav Likhi could you confirm it’s only from the link date?', [['Lav Likhi', 3 * DAY, 'Confirmed: only applications created after the link.']]]],
  'ip-utas': [['Raj Shamani', 5 * DAY, 'Renewal', 'UTAS want the renewal to add the Launceston nursing intake in July. @Kavya Menon please draft the variation before the 2027 cycle.']],
  flinders: [
    ['Kavya Menon', 2 * DAY, 'App Lodgement', 'Flinders rejected two Master of Nursing applications for missing AHPRA declarations. @Meera Pillai please ask for them up front.'],
    ['Raj Shamani', 9 * HOUR, 'General', 'New international office contact from December: one person stays for the agreement, another for admissions. Contacts tab updated.'],
  ],
  'flinders-1': [['Kavya Menon', 26 * HOUR, 'Fee Change', 'Flinders confirmed a 4% fee rise for 2027 intakes. @Raj Shamani I’ve updated the full course fee; the first-year fee follows next week.']],
};

/** A record's threads until the team adds one: the seeded ones, newest first. */
export function sampleThreads(id: string, now = Date.now()): Thread[] {
  return (SEED[id] ?? []).map(([by, ago, category, body, replies = []], i) => ({
    id: `th-${id}-${i + 1}`,
    by,
    at: now - ago,
    category,
    body,
    replies: replies.map(([rb, ra, rbody], j) => ({ id: `th-${id}-${i + 1}-r${j + 1}`, by: rb, at: now - ra, body: rbody })),
  }));
}

/** The line a thread leaves in the record's Logs. */
export const threadLogLine = (me: string, t: Thread) => `Thread added by ${me}: ${t.category}`;
export const replyLogLine = (me: string, t: Thread) => `${me} replied to a thread (${t.category})`;
