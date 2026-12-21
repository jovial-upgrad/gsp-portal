import { STATUS, courseOf, isOpen, ownerOf, type AppFile, type Application, type EndKind, type StatusKey } from './applications';
import { partnerStudent, sampleStudents, type Student } from './students';
import { sampleApplications, seedTriggered } from './applications';
import { sampleEnrolments } from '../finance/commission/seed';
import { sampleRps } from '../institution/data/records';
import { bulkApplications, bulkStudents } from './seedBulk';

/**
 * Other recruitment partners' applications (B8, 2 Dec): the sample agency's are in `sampleApplications`; these are the
 * applications GSP holds for Capital Career Abroad, Saigon Bridge Education, Himalayan Study Centre and Lotus Study
 * Abroad, so their counts on Recruitment partners match the commission they earn. Seeded records only:
 * - every enrolment Finance's commission seed holds for them is here as the application it came from (same ID,
 *   student, course, intake, university reference and fees), so its lines are the same lines, made once;
 * - a few more, in flight or ended, without a tuition fee yet (no commission estimate until Admissions adds one).
 * GSP's roles load these beside the sample agency's; the agency's own portal never does.
 */

const DAY = 86_400_000;
const at = (iso: string) => new Date(`${iso}T11:00`).getTime();
const f = (name: string, file: string, from: AppFile['from'], when: number): AppFile => ({ name, file, from, at: when, status: 'verified' });

/** The partners' own people and details, from their records (RP Ops). */
const DIAL: Record<string, string> = { India: '+91', Vietnam: '+84', Nepal: '+977' };
const contactOf = (rp: string) => sampleRps().find((r) => r.name === rp)?.contact;
const rpOfId = (id: string) => sampleRps().find((r) => r.id === id)?.name ?? id;
/**
 * Jovial, 21 Dec: whoever added a student is their counsellor. A partner's seeded students were added by its RP Admin
 * (the first person on its team, `{rp id}-m0`, as RP Ops' records number them).
 */
const addedByAdmin = (rpName: string) => {
  const r = sampleRps().find((x) => x.name === rpName);
  return r ? { counsellor: `${r.id}-m0`, addedBy: r.contact.name } : {};
};

type Extra = {
  id: string;
  rp: string;
  student: [string, string, string, string];
  nationality: string;
  course: string;
  intake: string;
  made: string;
  since: string;
  status: StatusKey;
  uniRef?: string;
  end?: { kind: EndKind; reason: string };
  /** Where the student lives, when the record has it: [state, city] (4 Dec, R462). */
  home?: [string, string];
  /** Its chat so far: a message from the partner's side, hours after its status began (`mp`: written by the partner's Master Partner on its behalf). */
  chat?: { by: string; mp?: string; text: string; hours: number }[];
};

/** The applications in flight or ended, by partner: one at each place, from submitted to visa granted, and one that didn't go ahead. */
const EXTRA: Extra[] = [
  // Capital Career Abroad, Delhi
  { id: 'GSP-24070', rp: 'Capital Career Abroad', student: ['S-25101', 'Harshita', 'Bose', 'V5520731'], nationality: 'India', home: ['Gujarat', 'Ahmedabad'], course: 'deakin-5', intake: 'Feb 2027', made: '2026-11-10', since: '2026-11-18', status: 'lodged', uniRef: 'DKN-2612203' },
  { id: 'GSP-24041', rp: 'Capital Career Abroad', student: ['S-25102', 'Manav', 'Arora', 'V5520864'], nationality: 'India', course: 'greenwich-3', intake: 'Jan 2027', made: '2026-08-24', since: '2026-11-20', status: 'acceptrec', uniRef: 'GRE-001402215' },
  { id: 'GSP-24012', rp: 'Capital Career Abroad', student: ['S-25103', 'Ishita', 'Kapoor', 'V5521097'], nationality: 'India', course: 'rmit-2', intake: 'Feb 2027', made: '2026-07-30', since: '2026-11-25', status: 'startdate', uniRef: 'RMT-2658841' },
  { id: 'GSP-23980', rp: 'Capital Career Abroad', student: ['S-25104', 'Yash', 'Thakur', 'V5521230'], nationality: 'India', course: 'coventry-1', intake: 'Jan 2027', made: '2026-09-15', since: '2026-10-22', status: 'closed', uniRef: 'COV-1205518', end: { kind: 'University rejected', reason: 'Academic requirements not met' } },
  // Saigon Bridge Education, Ho Chi Minh City
  { id: 'GSP-24066', rp: 'Saigon Bridge Education', student: ['S-25111', 'Vo Thanh', 'Tam', 'C8841207'], nationality: 'Vietnam', course: 'waikato-2', intake: 'Mar 2027', made: '2026-10-14', since: '2026-11-27', status: 'finance', uniRef: 'WKT-2701186' },
  { id: 'GSP-24030', rp: 'Saigon Bridge Education', student: ['S-25112', 'Hoang Gia', 'Linh', 'C8841530'], nationality: 'Vietnam', course: 'uow-4', intake: 'Feb 2027', made: '2026-08-12', since: '2026-11-16', status: 'acceptrec', uniRef: 'UOW-5541902' },
  { id: 'GSP-24015', rp: 'Saigon Bridge Education', student: ['S-25113', 'Do Minh', 'Khoa', 'C8841866'], nationality: 'Vietnam', course: 'rmit-1', intake: 'Feb 2027', made: '2026-07-21', since: '2026-11-24', status: 'startdate', uniRef: 'RMT-2659013' },
  { id: 'GSP-23995', rp: 'Saigon Bridge Education', student: ['S-25114', 'Bui Thu', 'Trang', 'C8842019'], nationality: 'Vietnam', course: 'feduni-1', intake: 'Feb 2027', made: '2026-07-02', since: '2026-11-05', status: 'closed', uniRef: 'FED-30612470', end: { kind: 'Visa refused', reason: 'Financial capacity' } },
  // Himalayan Study Centre, Pokhara
  { id: 'GSP-24068', rp: 'Himalayan Study Centre', student: ['S-25121', 'Bikash', 'Thapa', 'PA0917732'], nationality: 'Nepal', course: 'flinders-1', intake: 'Feb 2027', made: '2026-11-26', since: '2026-11-27', status: 'checking',
    // Q-C10 (21 Dec): Himalaya Partner Network's user writes for its RP
    chat: [{ by: 'Ramesh KC', mp: 'Himalaya Partner Network', text: 'Bikash’s passport scan was re-done this week. Could you check the documents before the Flinders round closes?', hours: 6 }] },
  { id: 'GSP-24034', rp: 'Himalayan Study Centre', student: ['S-25122', 'Pratima', 'Rai', 'PA0918045'], nationality: 'Nepal', course: 'cqu-1', intake: 'Feb 2027', made: '2026-08-18', since: '2026-11-19', status: 'acceptrec', uniRef: 'CQU-12110457' },
  { id: 'GSP-24018', rp: 'Himalayan Study Centre', student: ['S-25123', 'Suman', 'Karki', 'PA0918311'], nationality: 'Nepal', course: 'deakin-4', intake: 'Feb 2027', made: '2026-07-27', since: '2026-11-26', status: 'startdate', uniRef: 'DKN-2615529' },
  { id: 'GSP-23990', rp: 'Himalayan Study Centre', student: ['S-25124', 'Anisha', 'Magar', 'PA0918602'], nationality: 'Nepal', course: 'uow-2', intake: 'Feb 2027', made: '2026-08-05', since: '2026-10-30', status: 'closed', uniRef: 'UOW-5539114', end: { kind: 'Student withdrawn', reason: 'Financial reasons' } },
];

/** Each partner's student behind a commission enrolment: their ID on GSP's side. */
const enrolStudentId = (app: string) => `S-${25000 + (Number(app.replace(/\D/g, '')) % 1000)}`;
const split = (name: string) => {
  const w = name.split(' ');
  return [w.slice(0, -1).join(' ') || w[0], w.length > 1 ? w[w.length - 1] : ''] as const;
};
const emailOf = (first: string, last: string, n: number) => `${first.toLowerCase().replace(/\s+/g, '.')}.${last.toLowerCase()}${n % 90 + 10}@gmail.com`;
const phoneOf = (n: number) => `9${String(8000 + (n % 1900)).padStart(4, '0')} ${String(10000 + ((n * 37) % 89999)).slice(0, 5)}`;

/** The partners' students: the ones behind their commission enrolments, and the ones in EXTRA. */
export function partnerStudents(me: string): Student[] {
  const fromEnrolments = sampleEnrolments()
    .filter((e) => e.rp !== 'rp-horizon')
    .map((e) => {
      const [first, last] = split(e.student);
      const n = Number(e.app.replace(/\D/g, ''));
      return partnerStudent(me, { id: enrolStudentId(e.app), first, last, nationality: e.nationality ?? 'India', dial: DIAL[e.nationality ?? 'India'] ?? '+91', email: emailOf(first, last, n), phone: phoneOf(n), passport: `P${String(n * 7).padStart(7, '0')}`, rp: rpOfId(e.rp), ...addedByAdmin(rpOfId(e.rp)), added: at(e.created ?? e.enrolled) - 200 * DAY });
    });
  const extra = EXTRA.map((x) => {
    const [id, first, last, passport] = x.student;
    const n = Number(x.id.replace(/\D/g, ''));
    return partnerStudent(me, { id, first, last, nationality: x.nationality, dial: DIAL[x.nationality] ?? '+91', email: emailOf(first, last, n), phone: phoneOf(n), passport, rp: x.rp, ...addedByAdmin(x.rp), added: at(x.made) - 3 * DAY, ...(x.home ? { state: x.home[0], city: x.home[1] } : {}) });
  });
  return [...fromEnrolments, ...extra];
}

/** The partners' applications: their commission enrolments as applications, and EXTRA. */
export function partnerApplications(): Application[] {
  const counsellorOf = (rp: string) => contactOf(rp)?.name ?? rp;
  const fromEnrolments = sampleEnrolments()
    .filter((e) => e.rp !== 'rp-horizon')
    .map((e): Application => {
      const rp = rpOfId(e.rp);
      const uni = courseOf({ courseId: e.course }).uni.name;
      const enrolled = at(e.enrolled);
      // the application came in about six months before the course started
      const made = enrolled - 180 * DAY;
      const withdrawn = e.withdrawn ? at(e.withdrawn) : undefined;
      return {
        id: e.app,
        rp,
        studentId: enrolStudentId(e.app),
        courseId: e.course,
        intake: e.intake,
        status: withdrawn ? 'closed' : 'enrolled',
        created: made,
        since: withdrawn ?? enrolled,
        uniRef: e.uniRef,
        // the commission record's own copy, so the lines worked out from the application are the same
        fees: JSON.parse(JSON.stringify(e.fees ?? null)) ?? undefined,
        ...(withdrawn ? { end: { kind: 'Student withdrawn' as EndKind, reason: 'Personal reasons', stage: STATUS.enrolled.stage, at: withdrawn } } : {}),
        needs: [],
        files: [f('Proof of enrolment', `enrolment_${e.uniRef ?? e.app}.pdf`, 'gsp', enrolled)],
        history: [
          { at: made, who: 'you', text: `Application started for ${e.student}`, by: counsellorOf(rp) },
          { at: made + 2 * DAY, who: 'gsp', text: `Submitted to ${uni}${e.uniRef ? `. Reference ${e.uniRef}` : ''}`, by: 'Meera Pillai' },
          { at: enrolled, who: 'gsp', text: STATUS.enrolled.text, by: 'Meera Pillai' },
          ...(withdrawn ? [{ at: withdrawn, who: 'gsp' as const, text: 'Closed, student withdrawn: Personal reasons', by: 'Meera Pillai' }] : []),
        ],
        chat: [],
      };
    });
  const extra = EXTRA.map((x): Application => {
    const made = at(x.made);
    const since = at(x.since);
    const uni = courseOf({ courseId: x.course }).uni.name;
    const name = `${x.student[1]} ${x.student[2]}`;
    const stage = x.end ? (x.end.kind === 'Visa refused' ? STATUS.visasub.stage : x.end.kind === 'Student withdrawn' ? STATUS.conditions.stage : STATUS.lodged.stage) : 0;
    return {
      id: x.id,
      rp: x.rp,
      studentId: x.student[0],
      courseId: x.course,
      intake: x.intake,
      status: x.status,
      created: made,
      since,
      uniRef: x.uniRef,
      ...(x.end ? { end: { ...x.end, stage, at: since } } : {}),
      needs: [],
      files: [f('Passport', `${x.student[1].toLowerCase().replace(/\s+/g, '_')}_passport.pdf`, 'you', made)],
      history: [
        { at: made, who: 'you', text: `Application started for ${name}`, by: counsellorOf(x.rp) },
        ...(x.uniRef ? [{ at: made + 3 * DAY, who: 'gsp' as const, text: `Submitted to ${uni}. Reference ${x.uniRef}`, by: 'Meera Pillai' }] : []),
        { at: since, who: 'gsp' as const, text: x.end ? `Closed, ${x.end.kind.toLowerCase()}: ${x.end.reason}` : STATUS[x.status].text, by: 'Meera Pillai' },
      ],
      chat: (x.chat ?? []).map((m, i) => ({ id: `m${i + 1}`, at: since + m.hours * 3_600_000, from: 'you' as const, name: m.by, text: m.text, ...(m.mp ? { mp: m.mp } : {}) })),
    };
  });
  return [...fromEnrolments, ...extra];
}

/**
 * Q-C6 (Jovial, 21 Dec): the partners write to GSP too, so GSP's lists start with some new messages. One in four of
 * the other partners' open applications that are with GSP (picked by application number, so nothing else in the
 * sample data moves) has a question from the partner's person who started it, a few hours after its status began.
 * GSP's dot and its bell are worked out from these chats like any other.
 */
const PARTNER_ASKS = [
  (first: string, uni: string) => `Any news from ${uni} on ${first}’s application?`,
  (first: string) => `${first} has asked when to expect the next step. Is there anything you need from us?`,
  (first: string, uni: string) => `Could you check whether ${uni} has everything for ${first}?`,
];
export function withPartnerQuestions(apps: Application[], now = Date.now()): Application[] {
  return apps.map((a) => {
    const n = Number(a.id.replace(/\D/g, ''));
    if (!a.rp || n % 4 !== 0 || !isOpen(a) || ownerOf(a) !== 'gsp' || a.chat.some((m) => m.from === 'you')) return a;
    const by = a.history.find((e) => e.who === 'you')?.by ?? contactOf(a.rp)?.name;
    if (!by) return a;
    const at = Math.min(a.since + ((n % 9) + 2) * 3_600_000, now - 600_000);
    if (at <= a.since) return a;
    const first = a.history.find((e) => e.who === 'you' && /^Application started for /.test(e.text))?.text.replace(/^Application started for /, '').split(' ')[0] ?? 'the student';
    const text = PARTNER_ASKS[n % PARTNER_ASKS.length](first, courseOf(a).uni.name);
    return { ...a, chat: [...a.chat, { id: `m-ask-${a.id}`, at, from: 'you' as const, name: by, text }] };
  });
}

/** What GSP's roles start with: the sample agency's applications and students, and the other partners'. */
export const gspApplications = () => [...sampleApplications(), ...seedTriggered(withPartnerQuestions([...partnerApplications(), ...bulkApplications()]))];
/**
 * 4 Dec (Jovial: "still 19"): a review state's records (one agency's, as the agency portal's states give them) laid over
 * every agency's, so a GSP role in a review state still sees the whole portal (R430), with that state's changes on top.
 */
export const withAll = <T extends { id: string }>(all: T[], over?: T[]) => (over?.length ? [...over, ...all.filter((x) => !over.some((o) => o.id === x.id))] : all);
export const gspStudents = (me: string) => [...sampleStudents(me), ...partnerStudents(me), ...bulkStudents(me)];
