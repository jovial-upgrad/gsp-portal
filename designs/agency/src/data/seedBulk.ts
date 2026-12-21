/**
 * The seeded partners' students and applications (Jovial, 4 Dec: "dashboard data should come from real data"):
 * seeded **records** in the portal's own shapes (`Student`, `Application`), loaded beside the hand-written ones by
 * every GSP role (`partnerApps.ts › gspApplications`), so Applications, Students, Recruitment partners, Commission
 * and the dashboards all read one set. Repeatable (a fixed seed).
 *
 * Each application has its dated status changes (`moves`), along the portal's journey (STATUS, its stages and
 * CLOSE_AT) with the closing reasons GSP · Admin keeps; some defer, the way the application page does it (closed as
 * Deferred, a linked copy for a later intake). Courses come from the catalogue, the people who work them from Admin's
 * queues. Enrolled and accepted applications carry their fees, so Finance's commission engine works their lines out
 * from them (nothing about commission is stored here).
 */
import { COURSES, type Course } from './courses';
import { CLOSE_AT, DEFER_KIND, DEFER_RESTART, STATUS, type AppFile, type Application, type EndKind, type Event, type StatusKey } from './applications';
import { partnerStudent, type Student } from './students';
import { OTHER_REASON, peopleOf, sampleCloseReasons, sampleQueues, sampleRegions, sampleUsers } from '../admin/data/config';
import { bulkRps, FIRST, LAST, namesFor, partnerRegions, rng, type BulkRp } from './seedRps';

const DAY = 86_400_000;
const SEED = 4_12_2026 + 11;
/** About how many applications the seeded partners have (deferral copies included). */
export const BULK_APPS = 800;

type Move = { s: StatusKey; at: number };

/* ---------- the journey (sample): the step's chance and the days it takes, along the portal's statuses ---------- */
const PATH: [StatusKey, number, number, number][] = [
  ['checking', 0.86, 1, 6],
  ['ready', 0.9, 1, 8],
  ['lodged', 0.9, 1, 12],
  ['conditions', 0.72, 3, 40],
  ['finance', 0.8, 3, 25],
  ['uol', 0.36, 7, 45],
  ['paid', 0.5, 5, 35],
  ['acceptrec', 0.82, 5, 35],
  ['visasub', 0.86, 5, 30],
  ['startdate', 0.78, 14, 45],
  ['enrolled', 0.9, 0, 0],
];
const INTERVIEWS: { before: StatusKey; share: number; todo: StatusKey; awaiting: StatusKey; pass: StatusKey; resit: StatusKey; fail: StatusKey }[] = [
  { before: 'finance', share: 0.16, todo: 'preint', awaiting: 'preawait', pass: 'prepass', resit: 'preresit', fail: 'prefail' },
  { before: 'uol', share: 0.2, todo: 'postint', awaiting: 'postawait', pass: 'postpass', resit: 'postresit', fail: 'postfail' },
];
const VISA_PENDING: StatusKey = 'visasub';
const VISA_GRANTED: StatusKey = 'startdate';
const VISA_REFUSED: EndKind = 'Visa refused';

function journey(r: () => number, created: number, begins: number, today: number, reasons: Partial<Record<EndKind, string[]>>) {
  const moves: Move[] = [{ s: 'docs', at: created }];
  let at = created;
  const why = (k: EndKind) => reasons[k] ?? [OTHER_REASON];
  for (const [s, p, lo, hi] of PATH) {
    let next = s === 'enrolled' ? Math.max(begins, at + DAY) : at + (lo + r() * (hi - lo)) * DAY;
    if (next > today) return { moves };
    if (r() > p) {
      if (r() < 0.55) {
        const stage = STATUS[moves[moves.length - 1].s].stage;
        const allowed = CLOSE_AT[stage].filter((k) => k !== DEFER_KIND && (k !== VISA_REFUSED || moves[moves.length - 1].s === VISA_PENDING));
        const kinds = s === VISA_GRANTED && allowed.includes(VISA_REFUSED) ? [VISA_REFUSED] : allowed;
        if (!kinds.length) return { moves };
        const endAt = Math.min(today, next);
        const kind = kinds[Math.floor(r() * kinds.length)];
        moves.push({ s: 'closed', at: endAt });
        return { moves, end: { kind, at: endAt, reason: why(kind)[Math.floor(r() * why(kind).length)] } };
      }
      return { moves };
    }
    const iv = INTERVIEWS.find((x) => x.before === s);
    if (iv && r() < iv.share) {
      const step = (k: StatusKey, a: number, b: number) => {
        const t = at + (a + r() * (b - a)) * DAY;
        if (t > today) return false;
        moves.push({ s: k, at: t });
        at = t;
        return true;
      };
      if (!step(iv.todo, 1, 6) || !step(iv.awaiting, 2, 8)) return { moves };
      if (today - at < 20 * DAY && r() < 0.5) return { moves };
      let outcome = r();
      if (outcome > 0.72 && outcome <= 0.86) {
        if (!step(iv.resit, 2, 6) || !step(iv.awaiting, 3, 10)) return { moves };
        outcome = r() < 0.7 ? 0 : 1;
      }
      if (outcome > 0.86) {
        if (!step(iv.fail, 1, 3)) return { moves };
        // the sheet's Fail is a status; a pre-deposit fail then closes the way whose reasons name the failed interview
        const failed = (w: string) => /interview fail/i.test(w);
        const atStage = CLOSE_AT[STATUS[iv.fail].stage].filter((k) => k !== DEFER_KIND);
        const kind = STATUS[iv.fail].closes ?? atStage.find((k) => why(k).some(failed)) ?? atStage[0];
        const reason = why(kind).find(failed) ?? why(kind)[0];
        moves.push({ s: 'closed', at });
        return { moves, end: { kind, at, reason } };
      }
      if (!step(iv.pass, 1, 4)) return { moves };
      next = Math.max(next, at + DAY);
      if (next > today) return { moves };
    }
    moves.push({ s, at: next });
    at = next;
  }
  return { moves };
}

/** "Feb 2027" for a month key. */
const intakeOf = (ym: string) => `${new Date(`${ym}-01T12:00:00`).toLocaleDateString('en-US', { month: 'short' })} ${ym.slice(0, 4)}`;
const ymOf = (ms: number) => new Date(ms).toISOString().slice(0, 7);
/** The course's first intake on or after a day: its intake months (the catalogue's), in that year or the next. */
function courseIntake(c: Course, from: number) {
  const months = new Set(c.intakes.map((i) => new Date(`1 ${i.month}`).getMonth()).filter((m) => m >= 0));
  const d = new Date(from);
  for (let k = 0; k < 24; k++) {
    const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, 1));
    if (!months.size || months.has(t.getUTCMonth())) return t.toISOString().slice(0, 7);
  }
  return ymOf(from);
}
const pastAcceptance = (moves: Move[]) => moves.some((m) => m.s !== 'closed' && STATUS[m.s].stage >= STATUS.acceptrec.stage);

type Made = { students: Student[]; apps: Application[] };
let base: Made | null = null;

function build(): Made {
  const r = rng(SEED);
  const pick = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)];
  const users = sampleUsers();
  const queues = sampleQueues(users);
  const regions = partnerRegions(sampleRegions(queues), queues);
  const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? '';
  const reasons = Object.fromEntries(sampleCloseReasons().map((x) => [x.kind, x.reasons])) as Partial<Record<EndKind, string[]>>;
  const today = Date.now();
  const rps = bulkRps();
  // the Admissions people who work each region's applications (Admin's queues)
  const officersOf = (rp: BulkRp) => {
    const q = queues.find((x) => x.id === regions.find((g) => g.name === rp.region)?.queue);
    return q ? peopleOf(q, queues).map(nameOf).filter(Boolean) : [];
  };
  // bigger partners send more: a skewed weight each
  const weight = rps.map(() => Math.pow(r(), 2) * 8 + 0.5);
  const total = weight.reduce((a, b) => a + b, 0);
  const pickRp = () => {
    let x = r() * total;
    for (let i = 0; i < rps.length; i++) if ((x -= weight[i]) <= 0) return rps[i];
    return rps[rps.length - 1];
  };
  // destinations as the catalogue has them: each in proportion to its courses
  const byDest = new Map<string, Course[]>();
  COURSES.forEach((c) => byDest.set(c.uni.country, [...(byDest.get(c.uni.country) ?? []), c]));
  const dests = [...byDest.keys()];
  const pickCourse = () => {
    let x = r() * COURSES.length;
    for (const d of dests) if ((x -= byDest.get(d)!.length) <= 0) return pick(byDest.get(d)!);
    return pick(COURSES);
  };

  const students: Student[] = [];
  const apps: Application[] = [];
  const start = today - 395 * DAY;
  let sid = 30_000;
  let aid = 0;
  // after the hand-written ones (GSP-2xxxx up to 24102), so the commission lines they already have keep their IDs
  const nextId = () => `GSP-${25_000 + ++aid}`;
  while (apps.length < BULK_APPS) {
    const rp = pickRp();
    // an agency that went quiet sent nothing after that day (the dormant rule then makes it Dormant)
    const until = rp.quietFrom ? new Date(`${rp.quietFrom}T12:00`).getTime() : today;
    const from = Math.max(start, new Date(`${rp.since}T12:00`).getTime() + 10 * DAY);
    if (from >= until) continue;
    const created0 = from + Math.pow(r(), 0.6) * (until - from);
    const fl = namesFor(rp.country);
    const first = pick(FIRST[fl]);
    const last = pick(LAST[fl]);
    const id = `S-${++sid}`;
    const n = sid;
    students.push(
      partnerStudent('', {
        id,
        first,
        last,
        nationality: rp.country,
        dial: rp.contact.phone.split(' ')[0],
        email: `${first.toLowerCase()}.${last.toLowerCase()}${n % 90 + 10}@gmail.com`,
        phone: `9${String(8000 + (n % 1900)).padStart(4, '0')} ${String(10000 + ((n * 37) % 89999)).slice(0, 5)}`,
        passport: `P${String(n * 7).padStart(7, '0')}`,
        rp: rp.name,
        // Jovial, 21 Dec: added by the partner's RP Admin, who is their counsellor (`{rp id}-m0` on its team)
        counsellor: `${rp.id}-m0`,
        addedBy: rp.contact.name,
        added: created0 - 3 * DAY,
        // 4 Dec (R462): a seeded student lives where their partner sits (so a university's city blocks apply to them)
        state: rp.state,
        city: rp.city,
      }),
    );
    const officers = officersOf(rp);
    const count = r() < 0.55 ? 1 : r() < 0.7 ? 2 : 3;
    for (let k = 0; k < count && apps.length < BULK_APPS; k++) {
      const c = pickCourse();
      const created = Math.min(today - DAY / 4, created0 + k * r() * 3 * DAY);
      // the course starts 2 to 10 months after the student applies, at one of the course's intakes
      const ym = courseIntake(c, created + (60 + r() * 240) * DAY);
      const begins = new Date(`${ym}-07T09:00:00`).getTime();
      const j = journey(r, created, begins, today, reasons);
      const officer = officers.length ? officers[Math.floor(r() * officers.length)] : '';
      apps.push(appOf(nextId(), rp, id, `${first} ${last}`, c, ym, j.moves, j.end, officer, r));
    }
  }
  deferSome(apps, rng(SEED + 7), today, reasons, nextId);
  return { students, apps };
}

/** One application record from its dated status changes. */
function appOf(id: string, rp: BulkRp, studentId: string, student: string, c: Course, ym: string, moves: Move[], end: { kind: EndKind; at: number; reason: string } | undefined, officer: string, r: () => number, from?: string): Application {
  const last = moves[moves.length - 1];
  const before = end ? moves[moves.length - 2]?.s : undefined;
  const lodged = moves.some((m) => m.s !== 'closed' && STATUS[m.s].stage >= STATUS.lodged.stage);
  const uniRef = lodged ? `${c.uni.id.replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase()}-${String(2_600_000 + Math.floor(r() * 99_999))}` : undefined;
  const enrolled = moves.find((m) => m.s === 'enrolled');
  const accepted = pastAcceptance(moves);
  const files: AppFile[] = [{ name: 'Passport', file: `${student.toLowerCase().replace(/\s+/g, '_')}_passport.pdf`, from: 'you', at: moves[0].at, status: 'verified' }];
  if (enrolled) files.push({ name: 'Proof of enrolment', file: `enrolment_${uniRef ?? id}.pdf`, from: 'gsp', at: enrolled.at, status: 'verified' });
  const history: Event[] = moves.map((m, i): Event =>
    i === 0
      ? { at: m.at, who: 'you', text: from ? `Continues ${from}, deferred` : `Application started for ${student}`, by: rp.contact.name }
      : m.s === 'closed' && end
        ? { at: m.at, who: 'gsp', text: `Closed, ${end.kind.toLowerCase()}: ${end.reason}`, by: officer }
        : { at: m.at, who: 'gsp', text: STATUS[m.s].text, by: officer },
  );
  return {
    id,
    rp: rp.name,
    studentId,
    courseId: c.id,
    intake: intakeOf(ym),
    status: last.s,
    created: moves[0].at,
    since: last.at,
    uniRef,
    // the fee Admissions enters once the offer is accepted: commission is worked out from it
    ...(accepted ? { fees: { tuition: c.tuition, scholarship: r() < 0.3 ? Math.round((c.tuition * (0.1 + r() * 0.15)) / 50) * 50 : 0, start: `${ym}-07`, census: [], confirmed: [], paid: [], feeBy: { by: officer, at: moves.find((m) => m.s === 'acceptrec')?.at ?? last.at } } } : {}),
    ...(end && before ? { end: { kind: end.kind, reason: end.reason, stage: STATUS[before].stage, at: end.at } } : {}),
    bdm: rp.bdm,
    moves,
    needs: [],
    files,
    history,
    chat: [],
    ...(from ? { deferredFrom: from } : {}),
  };
}

/** Deferrals: a few open applications with the university close as Deferred and continue as a linked copy, 3 to 6 months later. */
function deferSome(apps: Application[], r: () => number, today: number, reasons: Partial<Record<EndKind, string[]>>, nextId: () => string) {
  const lodged = STATUS[DEFER_RESTART].stage;
  const why = reasons[DEFER_KIND] ?? [OTHER_REASON];
  const can = apps.filter((a) => !a.end && a.status !== 'enrolled' && a.status !== 'closed' && STATUS[a.status].stage >= lodged);
  can.forEach((a, i) => {
    if (i % 17 !== 4 || r() < 0.3) return;
    const lastAt = a.moves![a.moves!.length - 1].at;
    const at = Math.min(today - DAY, lastAt + (1 + r() * 10) * DAY);
    if (at <= lastAt) return;
    const d = new Date(`1 ${a.intake}`);
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth() + 3 + Math.floor(r() * 4), 1)).toISOString().slice(0, 7);
    const id = nextId();
    const before = a.status;
    const reason = why[Math.floor(r() * why.length)];
    a.moves = [...a.moves!, { s: 'closed', at }];
    a.end = { kind: DEFER_KIND, reason, stage: STATUS[before].stage, at, intake: intakeOf(t) };
    a.status = 'closed';
    a.since = at;
    a.deferredTo = id;
    a.history = [...a.history, { at, who: 'gsp', text: `Closed, ${DEFER_KIND.toLowerCase()}: ${reason}`, by: a.history[a.history.length - 1]?.by }];
    apps.push({ ...a, id, intake: intakeOf(t), status: DEFER_RESTART, created: at, since: at, moves: [{ s: DEFER_RESTART, at }], end: undefined, deferredTo: undefined, deferredFrom: a.id, fees: undefined, files: a.files.slice(0, 1), history: [{ at, who: 'gsp', text: `Continues ${a.id}, deferred to ${intakeOf(t)}`, by: a.history[a.history.length - 1]?.by }] });
  });
}

const once = () => (base ??= build());
/** The seeded partners' students (for whoever is signed in: `me` is the student record's owner, as the others'). */
export const bulkStudents = (me: string): Student[] => once().students.map((s) => ({ ...structuredClone(s), addedBy: s.addedBy || me }));
/** The seeded partners' applications. */
export const bulkApplications = (): Application[] => once().apps.map((a) => structuredClone(a));
/** Admin's regions partners sit in (re-exported for tests). */
export { partnerRegions };
