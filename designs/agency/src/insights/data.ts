/**
 * The reporting data the dashboards read (Jovial, 18 Nov). In the product the dashboards read the live stores; the
 * prototype's own stores hold a handful of applications, so the dashboards get a reporting set of **seeded records**
 * (RPs, students, applications and each application's dated status changes), built from the same sources the portal
 * uses: Admin's sales regions, queues and people, and the course catalogue. Nothing derived is stored here: every
 * count, rate, list and chart is worked out from these records in `metrics.ts`.
 */
import { COURSES, UNIVERSITIES, type Destination } from '../data/courses';
import { CLOSE_AT, DEFER_KIND, DEFER_RESTART, STAGES, STATUS, type EndKind, type StatusKey } from '../data/applications';
import { OTHER_REASON, peopleOf, sampleCloseReasons, sampleQueues, sampleRegions, sampleUsers, type Queue, type Region, type User } from '../admin/data/config';
import { RP_STATUSES, todayIso, type RpStatus } from '../institution/data/records';

/** One status change: the status it moved to, and when (ms). Closing is `closed` with the end's kind. */
export type Move = { s: StatusKey; at: number };
/** `counsellors`: the RP's own staff who make its applications (each application names one: the RP contact on it). */
export type RepRp = { id: string; name: string; country: string; state: string; city: string; region: string; bdm: string; mp?: string; counsellors: string[]; status: RpStatus };
export type RepStudent = { id: string; name: string; nationality: string };
export type RepApp = {
  id: string;
  student: string;
  rp: string;
  /** Kept when the application was made (18 Nov): the RP's country and sales region, its BDM (the enrolment BDM) and
   *  the IP's priority for that region, so later changes don't rewrite history. */
  country: string;
  region: string;
  bdm: string;
  priority: boolean;
  /** The Admissions officer who worked it. */
  officer: string;
  /** The RP's counsellor on it (the application's RP contact). */
  counsellor: string;
  course: string;
  uni: string;
  dest: Destination;
  /** The month the course starts, YYYY-MM. */
  intake: string;
  created: number;
  moves: Move[];
  end?: { kind: EndKind; at: number; reason: string };
  /** Documents on the application. */
  docs: number;
  /** Q10 (2 Dec): a deferral chain, as on the application: the one this continues after, and the one it continues as. */
  deferredFrom?: string;
  deferredTo?: string;
  /** Counting by the date of the status change (3 Dec): the From–To window a checkpoint must be reached in. Set by the filters, never stored. */
  win?: [number, number];
};
export type Reporting = { rps: RepRp[]; students: RepStudent[]; apps: RepApp[]; users: User[]; queues: Queue[]; regions: Region[] };

/* ---------- a seeded, repeatable random sequence ---------- */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- sample records: names, places, partners ---------- */
const FIRST: Record<string, string[]> = {
  India: ['Aarav', 'Diya', 'Rohan', 'Ananya', 'Kabir', 'Isha', 'Arjun', 'Meera', 'Vihaan', 'Saanvi', 'Aditya', 'Kavya', 'Rahul', 'Pooja', 'Siddharth', 'Neha', 'Harpreet', 'Gurpreet', 'Jaspreet', 'Simran', 'Akhil', 'Anjali', 'Nikhil', 'Lekshmi'],
  Bangladesh: ['Rafiq', 'Nusrat', 'Tanvir', 'Farhana', 'Shakib', 'Mim', 'Arif', 'Sadia', 'Imran', 'Tasnim'],
  Nepal: ['Suman', 'Anjali', 'Bikash', 'Sabina', 'Prakash', 'Rojina', 'Nabin', 'Sita'],
  'Sri Lanka': ['Kasun', 'Nethmi', 'Dilan', 'Sanduni', 'Ravindu', 'Ishara'],
  Vietnam: ['Minh', 'Linh', 'Huy', 'Trang', 'Duc', 'Ngoc', 'Anh', 'Thao'],
  other: ['Daniel', 'Grace', 'Samuel', 'Faith', 'Juan', 'Maria', 'Ahmed', 'Aisha', 'Kofi', 'Ama', 'Lucas', 'Sofia'],
};
const LAST: Record<string, string[]> = {
  India: ['Sharma', 'Patel', 'Singh', 'Kaur', 'Nair', 'Reddy', 'Iyer', 'Gupta', 'Menon', 'Shah', 'Joshi', 'Verma', 'Pillai', 'Kumar'],
  Bangladesh: ['Ahmed', 'Rahman', 'Hossain', 'Islam', 'Akter', 'Chowdhury'],
  Nepal: ['Shrestha', 'Thapa', 'Gurung', 'Tamang', 'Rai', 'Karki'],
  'Sri Lanka': ['Perera', 'Fernando', 'Silva', 'Jayasinghe', 'Wickramasinghe'],
  Vietnam: ['Nguyen', 'Tran', 'Le', 'Pham', 'Hoang', 'Vu'],
  other: ['Okafor', 'Mensah', 'Garcia', 'Lopez', 'Khan', 'Ali', 'Santos', 'Otieno'],
};
/** Indian states and cities RPs sit in (sample). */
const PLACES: Record<string, [string, string][]> = {
  India: [
    ['Punjab', 'Amritsar'], ['Punjab', 'Ludhiana'], ['Punjab', 'Mohali'], ['Haryana', 'Karnal'], ['Haryana', 'Ambala'], ['Delhi', 'New Delhi'], ['Gujarat', 'Ahmedabad'], ['Gujarat', 'Vadodara'],
    ['Maharashtra', 'Pune'], ['Maharashtra', 'Mumbai'], ['Telangana', 'Hyderabad'], ['Andhra Pradesh', 'Vijayawada'], ['Kerala', 'Kochi'], ['Kerala', 'Thiruvananthapuram'], ['Tamil Nadu', 'Chennai'],
  ],
};
/** Which India regional queue keeps which states (sample, as the India sales tracker splits them). */
const INDIA_RM_STATES: Record<string, string[]> = {
  'q-rec-india-north': ['Delhi', 'Haryana'],
  'q-rec-india-punjab': ['Punjab'],
  'q-rec-india-west': ['Gujarat', 'Maharashtra'],
  'q-rec-india-south': ['Telangana', 'Andhra Pradesh', 'Tamil Nadu'],
  'q-rec-india-kerala': ['Kerala'],
};
const RP_WORDS = [['Global', 'Bright', 'Pathway', 'Horizon', 'Study', 'Unique', 'Prime', 'Elite', 'Future', 'Aspire', 'Vision', 'Royal', 'Smart', 'Golden', 'Blue Sky'], ['Overseas', 'Education', 'Abroad', 'Consultants', 'Edu Services', 'Visa & Study', 'Careers', 'Academy']];
/** How many RPs each region has in the sample, and how many applications a year it sends. */
const RP_COUNT: Record<string, number> = { India: 70, Bangladesh: 30, Nepal: 18, 'Sri Lanka': 10, Vietnam: 16, Pakistan: 6, Philippines: 6, Africa: 8, 'Latin America and Europe': 6, Australia: 10 };

const DAY = 86_400_000;
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Builds the reporting set: about 3,000 applications from November last year to today, each moving through the
 * statuses with dated changes; some close (the reasons each stage allows), some are still open.
 */
export function sampleReporting(seed = 18_11_2026): Reporting {
  const r = rng(seed);
  const pick = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)];
  const users = sampleUsers();
  const queues = sampleQueues(users);
  const regions = sampleRegions(queues);
  const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? '';
  const today = new Date(`${todayIso()}T12:00:00`).getTime();

  /* RPs: each region's, each with its BDM from the region's Recruitment queue (India: the regional queue for its state) */
  const rps: RepRp[] = [];
  Object.entries(RP_COUNT).forEach(([region, n]) => {
    const reg = regions.find((x) => x.name === region);
    const q = queues.find((x) => x.id === reg?.recruitment);
    if (!reg || !q) return;
    for (let i = 0; i < n; i++) {
      const country = reg.countries.length ? pick(reg.countries) : region;
      const [state, city] = PLACES[country] ? pick(PLACES[country]) : ['', country];
      const local = Object.entries(INDIA_RM_STATES).find(([, states]) => states.includes(state))?.[0];
      const lq = queues.find((x) => x.id === local);
      const people = (lq ? peopleOf(lq, queues) : peopleOf(q, queues)).map(nameOf).filter(Boolean);
      const id = `RP-${String(11000 + rps.length * 37).slice(0, 5)}`;
      const fl = FIRST[country] ? country : 'other';
      const counsellors = [0, 1].map(() => `${pick(FIRST[fl])} ${pick(LAST[fl])}`);
      // most RPs are working with GSP; a few are suspended or dormant (sample records, the RP record's statuses)
      const status = (i % 13 === 5 ? RP_STATUSES.find((x) => x === 'Suspended') : i % 11 === 7 ? RP_STATUSES.find((x) => x === 'Dormant') : i % 2 ? RP_STATUSES.find((x) => x === 'Agreement signed') : RP_STATUSES.find((x) => x === 'Activated'))!;
      rps.push({ id, name: `${pick(RP_WORDS[0])} ${pick(RP_WORDS[1])}${i % 7 === 3 ? ` ${city}` : ''}`, country, state, city, region, bdm: people[i % people.length] ?? nameOf(q.lead), counsellors, status });
    }
  });
  // a few RPs belong to a Master Partner (sample)
  rps.forEach((x, i) => {
    if (i % 11 === 4) x.mp = i % 2 ? 'MP-1001' : 'MP-1002';
  });
  // bigger partners send more: a skewed weight per RP
  const weight = rps.map(() => Math.pow(r(), 3) * 10 + 0.3);
  const total = weight.reduce((a, b) => a + b, 0);
  const pickRp = () => {
    let x = r() * total;
    for (let i = 0; i < rps.length; i++) if ((x -= weight[i]) <= 0) return rps[i];
    return rps[rps.length - 1];
  };

  /* universities a region's IPs give priority to (sample): a fixed share of each destination's */
  const priorityUni = new Set(UNIVERSITIES.filter((_, i) => i % 3 !== 1).map((u) => u.id));
  const byDest = new Map<string, typeof COURSES>();
  COURSES.forEach((c) => byDest.set(c.uni.country, [...(byDest.get(c.uni.country) ?? []), c]));
  const DESTS = [...byDest.keys()];
  const DEST_W: Record<string, number> = { Australia: 50, UK: 32, 'New Zealand': 9, Ireland: 4, Canada: 3, USA: 2 };

  const students: RepStudent[] = [];
  const apps: RepApp[] = [];
  const start = today - 380 * DAY;
  let sid = 100_000;
  while (apps.length < 3000) {
    const rp = pickRp();
    // more applications lately: the sample grows towards today
    const created = start + Math.pow(r(), 0.55) * (today - start);
    const nat = rp.country;
    const fl = FIRST[nat] ? nat : 'other';
    const st: RepStudent = { id: `E00${++sid}`, name: `${pick(FIRST[fl])} ${pick(LAST[fl])}`, nationality: nat };
    students.push(st);
    let dw = r() * DESTS.reduce((a, d) => a + (DEST_W[d] ?? 1), 0);
    const dest = DESTS.find((d) => (dw -= DEST_W[d] ?? 1) <= 0) ?? DESTS[0];
    const count = r() < 0.55 ? 1 : r() < 0.7 ? 2 : 3;
    // the course starts 2 to 10 months after the student applies
    const startMonth = new Date(created + (60 + r() * 240) * DAY);
    const intake = `${startMonth.getUTCFullYear()}-${String(startMonth.getUTCMonth() + 1).padStart(2, '0')}`;
    const qAdm = queues.find((q) => q.id === regions.find((x) => x.name === rp.region)?.queue) ?? queues.find((q) => q.name === 'Global Admissions');
    const officers = qAdm ? peopleOf(qAdm, queues).map(nameOf).filter(Boolean) : [];
    for (let k = 0; k < count && apps.length < 3000; k++) {
      const c = pick(byDest.get(dest)!);
      const a = journey(r, Math.min(today - DAY / 4, created + k * r() * 3 * DAY), `${intake}-01`, today);
      apps.push({
        id: `E00${String(110_000 + apps.length).padStart(6, '0')}`,
        student: st.id,
        rp: rp.id,
        country: rp.country,
        region: rp.region,
        bdm: rp.bdm,
        priority: priorityUni.has(c.uni.id),
        officer: officers.length ? officers[Math.floor(r() * officers.length)] : '',
        counsellor: rp.counsellors[Math.floor(r() * rp.counsellors.length)],
        course: c.id,
        uni: c.uni.id,
        dest: c.uni.country as Destination,
        intake,
        created: a.moves[0].at,
        moves: a.moves,
        end: a.end,
        docs: a.moves.length < 2 ? Math.floor(r() * 4) : 4 + Math.floor(r() * 12),
      });
    }
  }
  deferSome(apps, rng(seed + 7), today);
  return { rps, students, apps: apps.sort((a, b) => b.created - a.created), users, queues, regions };
}

/**
 * Deferrals (Q10, 2 Dec) in the sample: a few applications with the university and still open defer to an intake
 * three to six months later. As on the application page, the application closes as Deferred and a linked copy starts
 * at Submitted to university (With the university) for the new intake: a chain targets count once (3 Dec).
 */
function deferSome(apps: RepApp[], r: () => number, today: number) {
  const lodged = STATUS[DEFER_RESTART].stage;
  const can = apps.filter((a) => !a.end && a.moves[a.moves.length - 1].s !== 'enrolled' && STATUS[a.moves[a.moves.length - 1].s].stage >= lodged);
  const why = CLOSE_REASONS[DEFER_KIND] ?? [OTHER_REASON];
  can.forEach((a, i) => {
    if (i % 23 !== 4 || r() < 0.3) return;
    const last = a.moves[a.moves.length - 1].at;
    const at = Math.min(today - DAY, last + (1 + r() * 10) * DAY);
    if (at <= last) return;
    const [y, m] = a.intake.split('-').map(Number);
    const k = y * 12 + m - 1 + 3 + Math.floor(r() * 4);
    const intake = `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`;
    const id = `E00${String(110_000 + apps.length).padStart(6, '0')}`;
    a.moves = [...a.moves, { s: 'closed', at }];
    a.end = { kind: DEFER_KIND, at, reason: why[Math.floor(r() * why.length)] };
    a.deferredTo = id;
    apps.push({ ...a, id, intake, created: at, moves: [{ s: DEFER_RESTART, at }], end: undefined, deferredFrom: a.id, deferredTo: undefined });
  });
}

/** The visa step (sample): pending, granted, and how a refusal closes. */
const VISA_PENDING: StatusKey = 'visasub';
const VISA_GRANTED: StatusKey = 'startdate';
const VISA_REFUSED: EndKind = 'Visa refused';

/**
 * Jovial, 3 Dec: the sample follows the portal's rules. What an application's dated history may hold, from the
 * application model (STATUS, CLOSE_AT, Defer): every break found, as words (none for a good one).
 * - It starts at Waiting for documents when received, or (a deferral's copy) at Defer's restart status the moment its
 *   original closed as Deferred, linked both ways, for a later intake.
 * - Its statuses are the journey's, in time order, and never go back a stage (only Global Ops moves back; the sample
 *   has none).
 * - An interview failed closes the application next, the way its status says.
 * - Closed is the last change, and only with how and why: a way its stage allows, a reason Admin lists for it.
 *   Deferred always has its copy. Student enrolled is final.
 */
export function ruleBreaks(a: RepApp, byId: Map<string, RepApp>, reasons: Partial<Record<EndKind, string[]>> = CLOSE_REASONS): string[] {
  const out: string[] = [];
  const m = a.moves;
  if (!m.length) return ['no status changes'];
  const copyOf = a.deferredFrom ? byId.get(a.deferredFrom) : undefined;
  if (a.deferredFrom) {
    if (m[0].s !== DEFER_RESTART) out.push(`a deferral's copy starts at ${m[0].s}, not ${DEFER_RESTART}`);
    if (!copyOf || copyOf.deferredTo !== a.id || copyOf.end?.kind !== DEFER_KIND || copyOf.end.at !== a.created) out.push('a copy without its Deferred original');
    if (copyOf && a.intake <= copyOf.intake) out.push('a deferral to an intake that isn’t later');
  } else if (m[0].s !== 'docs') out.push(`starts at ${m[0].s}, not Waiting for documents`);
  if (m[0].at !== a.created) out.push('the first status change isn’t the day it was received');
  let stage = -1;
  m.forEach((x, i) => {
    if (!(x.s in STATUS)) out.push(`unknown status ${x.s}`);
    if (i && x.at < m[i - 1].at) out.push('status changes out of time order');
    const prev = i ? m[i - 1].s : undefined;
    if (prev && prev !== 'closed' && STATUS[prev].closes && x.s !== 'closed') out.push(`${prev} doesn’t close the application`);
    if (prev === 'enrolled') out.push('a change after Student enrolled');
    if (prev === 'closed') out.push('a change after closing');
    if (x.s === 'closed') return;
    if (STATUS[x.s].stage < stage) out.push(`moves back from stage ${stage} to ${STATUS[x.s].stage}`);
    stage = Math.max(stage, STATUS[x.s].stage);
  });
  const last = m[m.length - 1];
  if ((last.s === 'closed') !== !!a.end) out.push(last.s === 'closed' ? 'closed without how' : 'a close that isn’t the last change');
  if (a.end) {
    const before = m.length > 1 ? m[m.length - 2].s : undefined;
    if (!before || before === 'closed') out.push('closed with no status before it');
    else {
      if (!CLOSE_AT[STATUS[before].stage].includes(a.end.kind)) out.push(`${a.end.kind} isn’t a way to close at ${STAGES[STATUS[before].stage]}`);
      if (STATUS[before].closes && STATUS[before].closes !== a.end.kind) out.push(`${before} closes as ${STATUS[before].closes}, not ${a.end.kind}`);
    }
    if (a.end.at !== last.at) out.push('the close isn’t dated with its change');
    if (!(reasons[a.end.kind] ?? [OTHER_REASON]).includes(a.end.reason)) out.push(`“${a.end.reason}” isn’t a reason for ${a.end.kind}`);
    if (a.end.kind === DEFER_KIND && (!a.deferredTo || byId.get(a.deferredTo)?.deferredFrom !== a.id)) out.push('Deferred without its copy');
  }
  if (a.deferredTo && a.end?.kind !== DEFER_KIND) out.push('a link to a copy without closing as Deferred');
  return out;
}

/** Why applications close: Admin's Closing reasons for each way of closing (Jovial, 18 Nov). */
const CLOSE_REASONS = Object.fromEntries(sampleCloseReasons().map((x) => [x.kind, x.reasons])) as Partial<Record<EndKind, string[]>>;

/**
 * The main path an application takes, each step with the chance it happens and the days it takes (sample), along the
 * nine stages of 2 Dec: Quality check, Submitted to university, Offer received, Verification, Deposit (the
 * unconditional offer), Confirmation letter (paid, then the letter), Visa, Enrolment.
 */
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
/**
 * The two named interviews (2 Dec), each taken by some applications just before a step on the path: the pre-deposit
 * interview before Verification, the post-deposit one before the unconditional offer. Each goes to be done, outcome
 * awaited, then passed, a resit (and again) or failed; a fail closes the application the way its status says.
 */
const INTERVIEWS: { before: StatusKey; share: number; todo: StatusKey; awaiting: StatusKey; pass: StatusKey; resit: StatusKey; fail: StatusKey }[] = [
  { before: 'finance', share: 0.16, todo: 'preint', awaiting: 'preawait', pass: 'prepass', resit: 'preresit', fail: 'prefail' },
  { before: 'uol', share: 0.2, todo: 'postint', awaiting: 'postawait', pass: 'postpass', resit: 'postresit', fail: 'postfail' },
];

function journey(r: () => number, created: number, start: string, today: number) {
  const moves: Move[] = [{ s: 'docs', at: created }];
  let at = created;
  const begins = new Date(`${start}T09:00:00`).getTime();
  for (const [s, p, lo, hi] of PATH) {
    // enrolment happens when the course starts
    let next = s === 'enrolled' ? Math.max(begins, at + DAY) : at + (lo + r() * (hi - lo)) * DAY;
    if (next > today) return { moves };
    if (r() > p) {
      // the step didn't happen: the application either waits here or closes, with a reason its stage allows
      if (r() < 0.55) {
        const stage = STATUS[moves[moves.length - 1].s].stage;
        // the ways its stage allows (CLOSE_AT); a deferral is made by deferSome (it starts a linked copy), and a visa
        // is refused only while its decision is pending
        const allowed = CLOSE_AT[stage].filter((k) => k !== DEFER_KIND && (k !== VISA_REFUSED || moves[moves.length - 1].s === VISA_PENDING));
        const kinds = s === VISA_GRANTED && allowed.includes(VISA_REFUSED) ? [VISA_REFUSED] : allowed;
        const endAt = Math.min(today, next);
        const kind = kinds[Math.floor(r() * kinds.length)];
        const why = CLOSE_REASONS[kind] ?? [OTHER_REASON];
        moves.push({ s: 'closed', at: endAt });
        return { moves, end: { kind, at: endAt, reason: why[Math.floor(r() * why.length)] } };
      }
      return { moves };
    }
    // some universities interview first, before or after the deposit (the Interview tracker's two tracks)
    const iv = INTERVIEWS.find((x) => x.before === s);
    if (iv && r() < iv.share) {
      const step = (k: StatusKey, lo: number, hi: number) => {
        const t = at + (lo + r() * (hi - lo)) * DAY;
        if (t > today) return false;
        moves.push({ s: k, at: t });
        at = t;
        return true;
      };
      if (!step(iv.todo, 1, 6) || !step(iv.awaiting, 2, 8)) return { moves };
      // a recent interview is often still waiting for its outcome
      if (today - at < 20 * DAY && r() < 0.5) return { moves };
      let outcome = r();
      if (outcome > 0.72 && outcome <= 0.86) {
        // a resit, then its outcome: passed or failed
        if (!step(iv.resit, 2, 6) || !step(iv.awaiting, 3, 10)) return { moves };
        outcome = r() < 0.7 ? 0 : 1;
      }
      if (outcome > 0.86) {
        if (!step(iv.fail, 1, 3)) return { moves };
        const kind = STATUS[iv.fail].closes!;
        const why = CLOSE_REASONS[kind] ?? [OTHER_REASON];
        const reason = why.find((w) => w.toLowerCase() === STATUS[iv.fail].text.toLowerCase()) ?? why[0];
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

export const isoDay = dayOf;
