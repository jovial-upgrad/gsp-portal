/**
 * The commission store (Jovial, 9 Nov): the records Commissions keeps, as one shared store standing in for the
 * product's back end, so every role's page reads the same thing: Finance's Setup and Commission lines, the RP's,
 * university's and application's Commission tabs in every role, the go-live checklist, My work and the RP's Earnings.
 * Each change goes through one of the actions below, which also writes its Logs line.
 */
import { rpTakesNotices } from '../../institution/data/records';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { COURSES } from '../../data/courses';
import { fullName, type Student } from '../../data/students';
import { STATUS, STATUS_ORDER, primaryOf, type AppFees, type Application, type StatusKey } from '../../data/applications';
import { sampleCourseRecs, sampleUniRecs } from '../../institution/data/catalogue';
import { samplePartners, subscribeClock, todayIso } from '../../institution/data/records';
import { HOME_RP } from '../../gsp/rps';
import { agreementsOf, regionOf, sampleOps, type OpsRp } from '../../rpops/records/data';
import { sampleMps } from '../../rpops/records/masters';
import { sampleComm } from './seed';
import { sampleUsers } from '../../admin/data/config';
import { cfgIfBuilt } from '../../admin/data/cfg';
import { sampleFx, sampleLevels } from '../../admin/data/config';
import { sampleRules } from '../../admin/data/work';
import { addDays as addDaysIso, compute, feesMissing, nextInvoiceNumber, periodCount, settleAll, termsAt, type Ctx, type CtxCourse, type CtxUni, type Result, type Tx } from './engine';
import { COMM_RULES, RECORD_STATUSES, RULE_STATUSES, TX_TYPES, benefitText, dayText, money, ratesText, rpViewText, shareText, type RpView, type Agreement, type AgreementStatus, type AgreementTerms, type Stamp, type TermsBody, type Level, type CommState, type FollowUp, type Enrolment, type FileRef, type Log, type LogArea, type Notice, type RpRecord, type RpPayment, type MpTerms, type MpTermsBody, type Settings, type UniGroup, type GroupTerms, type UniTerms, type TxStatus, payFor } from './model';
import { CURRENCY } from '../../data/courses';
import { periodsOf } from './pricing';
import { sameBody } from './words';
import { linkedEntry, shareLinked, subscribeLink } from '../../proto/link';
import { landed, planMove, stagesOf } from './stage';

/* ---------- the store ---------- */

let state: CommState = sampleComm();
const subs = new Set<() => void>();
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
export const commState = () => state;
export function setComm(fn: (s: CommState) => CommState) {
  const next = fn(state);
  if (next === state) return;
  state = next;
  subs.forEach((f) => f());
  shareSoon();
}
/**
 * Jovial, 21 Dec: Finance requested an RP's invoice in one window and the RP Admin's window (another tab, or Side by
 * side) didn't change: each window kept its own commission records and gave new lines their own IDs. Connected
 * windows now share the commission records like the applications (proto/link): the latest change wins, so both see
 * the same lines, with the same IDs and statuses. Not while a scenario (a world of its own) is open.
 */
let shareTimer: ReturnType<typeof setTimeout> | null = null;
let applied: unknown = null;
function shareSoon() {
  if (typeof window === 'undefined' || world || shareTimer) return;
  shareTimer = setTimeout(() => {
    shareTimer = null;
    if (!world && state !== applied) shareLinked('comm', state);
  }, 250);
}
if (typeof window !== 'undefined')
  subscribeLink(() => {
    const it = linkedEntry('comm');
    if (!it || world || it.v === state || it.v === applied) return;
    applied = it.v;
    state = it.v as CommState;
    subs.forEach((f) => f());
  });
/** Back to the seeded records (the Prototype panel's reset, and tests). */
export const resetComm = () => setComm(() => sampleComm());
export const useComm = () => useSyncExternalStore(subscribe, commState, commState);
/** Suman, 18 Nov: the withdrawal proof Finance attached to an application, as one of its GSP documents. */
export function useCommFiles(app: string) {
  const s = useComm();
  return (s.withdrawals ?? [])
    .filter((w) => w.app === app && w.file)
    .map((w) => ({ name: `Withdrawal proof (${w.date})`, file: w.file!.name, from: 'uni' as const, at: w.at, status: 'verified' as const }));
}
// the Prototype panel's clock moved: every line's status is worked out again for the new date
subscribeClock(() => setComm((s) => ({ ...s })));

/**
 * A commission scenario (Prototype panel, Jovial 12 Nov): one of the sandbox's cases, its own small world of
 * universities, RPs, courses and records, in place of the seeded ones until the reviewer leaves it. Its lines are
 * worked out by this same engine; nothing is written for the scenario but its records.
 */
export type World = { id: string; unis: CtxUni[]; rps: (OpsRp & { region: string })[]; courses: Map<string, CtxCourse> };
let world: World | null = null;
let saved: CommState | null = null;
const worldSubs = new Set<() => void>();
export const worldOn = () => world;
export const useWorld = () => useSyncExternalStore((f) => (worldSubs.add(f), () => void worldSubs.delete(f)), worldOn, worldOn);
export function enterWorld(s: CommState, w: World) {
  if (!world) saved = state;
  world = w;
  worldSubs.forEach((f) => f());
  setComm(() => s);
}
export function leaveWorld() {
  if (!world) return;
  world = null;
  const back = saved ?? sampleComm();
  saved = null;
  worldSubs.forEach((f) => f());
  setComm(() => back);
}

/**
 * The Prototype panel's "Earnings as" (RP Admin, for Deepesh's walkthrough, 11 Nov): see another seeded RP's Earnings.
 * Prototype only; empty is the signed-in agency.
 */
let earnAs = '';
const earnSubs = new Set<() => void>();
export const setEarnAs = (rp: string) => {
  earnAs = rp;
  earnSubs.forEach((f) => f());
};
export const useEarnAs = () => useSyncExternalStore((f) => (earnSubs.add(f), () => void earnSubs.delete(f)), () => earnAs, () => earnAs);

/** Jovial, 17 Dec: the Role panel's "Sign in as" for the Master Partner role: which Master Partner (its id); empty is the default (masters.ts mpSignIn). */
let mpAs = '';
const mpAsSubs = new Set<() => void>();
export const setMpAs = (mp: string) => {
  mpAs = mp;
  mpAsSubs.forEach((f) => f());
};
export const useMpAs = () => useSyncExternalStore((f) => (mpAsSubs.add(f), () => void mpAsSubs.delete(f)), () => mpAs, () => mpAs);

/* ---------- what the engine reads from other modules ---------- */

let unis: CtxUni[] | null = null;
let rps: (OpsRp & { region: string })[] | null = null;
const courses = new Map(COURSES.map((c) => [c.id, c]));
/** The universities, as the Institution Team keeps them (seeded). */
export const ctxUnis = (): CtxUni[] => world?.unis ?? (unis ??= sampleUniRecs().map((u) => ({ id: u.id, name: u.name, country: u.country, ip: u.ip, status: u.status, added: u.added, agreement: agreementDates(u.ip) }) as CtxUni & { status: string; added: string }));
/**
 * A university's agreement dates, from its institution partner's documents (the IP tab's rule): from the earliest start
 * to the latest end of its New agreement and Renewal documents. Enrolments outside them are held (D11). 3 Dec: a
 * perpetual New agreement or Renewal has no end, so the end is empty: nothing is held or flagged as ended.
 */
function agreementDates(ip?: string) {
  const p = ip ? samplePartners().find((x) => x.id === ip) : undefined;
  const docs = (p?.docs ?? []).filter((d) => d.start && (d.end || d.perpetual) && /agreement|renewal/i.test(d.type));
  if (!docs.length) return null;
  const start = docs.map((d) => d.start).sort()[0];
  return { start, end: docs.some((d) => d.perpetual) ? '' : docs.map((d) => d.end).sort().slice(-1)[0] };
}
/** The recruitment partners, as RP Ops keeps them (seeded), with their sales region. */
export const ctxRps = () => world?.rps ?? (rps ??= sampleOps().map((r) => ({ ...r, region: regionOf(r.country) })));
/** QA r3b (N8): the RP's status lets it earn, by the RP status data (RP_STATUS_EARNING). */
export const rpCanUse = (rp: string) => rpTakesNotices(ctxRps().find((x) => x.id === rp)?.status);
/** RPs whose partner agreement GSP has accepted: the ones that can have a commission record. */
export const acceptedRps = () => ctxRps().filter((r) => !!agreementsOf(r).active || !!agreementsOf(r).next);
/** The day the RP's accepted agreement took effect: From's default. */
export const acceptedOn = (rp: string) => {
  const r = ctxRps().find((x) => x.id === rp);
  const a = r && (agreementsOf(r).active ?? agreementsOf(r).next);
  return a?.effective ?? todayIso();
};
const course = (id: string): CtxCourse | undefined => {
  if (world) return world.courses.get(id);
  const c = courses.get(id);
  // no fee: commission is worked out from the student's own fee on the application (9 Nov)
  // Jovial, 18 Dec: a length in credits becomes months by the destination's credits a year (Settings)
  const per = c?.credits ? state.settings.creditsPerYear?.[c.uni.country] : undefined;
  return c && { id: c.id, name: c.name, level: c.level, months: per ? Math.max(1, Math.round((c.credits! / per) * 12)) : c.months, currency: c.currency, uni: c.uni.id, mode: c.mode, area: c.area, campus: c.campus?.name };
};
/** Master partners (Jovial, 2 Dec): RP Ops' records, as the engine reads them. */
let mps: { id: string; name: string; code: string; status: string }[] | null = null;
export const ctxMps = () => (mps ??= sampleMps().map((m) => ({ id: m.id, name: m.name, code: m.code, status: m.status })));
export const mpName = (id: string) => ctxMps().find((m) => m.id === id)?.name ?? id;
/** The RPs linked to a master partner (RP Ops' link on the RP: one MP at most). */
export const rpsOfMp = (mp: string) => ctxRps().filter((r) => (r as { mp?: string }).mp === mp);
/** T105's days (Admin › Work rules, "Invoice window closing"): lines that near are flagged claimSoon, one number for the flag and the task. */
const claimWarnDays = () => sampleRules().find((r) => r.code === COMM_RULES.window)?.param?.n;
/** Jovial, 14 Dec: Admin › Currency exchange's latest week, which new lines take their AUD rate from. */
const fxOf = (): Ctx['fx'] => {
  // while Admin's settings are still being built (My work's rules read the lines then), the seeded table: the same rows
  const w = (cfgIfBuilt()?.fx ?? sampleFx())[0];
  return w ? { week: w.week, rows: w.rows.map((r) => ({ code: r.code, aud: r.aud })) } : undefined;
};
export const ctxOf = (today = todayIso()): Ctx => ({ unis: ctxUnis(), rps: ctxRps(), course, today, mps: ctxMps(), claimWarnDays: claimWarnDays(), fx: fxOf() });
export const uniCurrency = (uni: string) => {
  const u = ctxUnis().find((x) => x.id === uni);
  return u ? CURRENCY[u.country] : '';
};
/** The university's commission terms for a course's university, and the study periods it pays on (Admissions fills a date for each). */
export const termsForCourse = (courseId: string) => {
  const c = courses.get(courseId);
  const t0 = c && state.terms.find((x) => x.uni === c.uni.id);
  // Jovial, 16 Dec: the course's level may have its own "When GSP is paid"
  const t = t0 && payFor(t0, c.level);
  return { terms: t, periods: c && t ? periodCount(t, c.months) : 1 };
};
/**
 * Q136 (Jovial, 16 Nov): the study periods that earn commission under the university's terms (how long it's
 * chargeable: a year, N periods, the first N credit points...), so Key details asks only for their dates, and the
 * course years they fall in (later years' fees). Worked out by the same rule the lines use; a fee or start not added
 * yet doesn't shorten the list.
 */
export const earningPeriods = (courseId: string, fees?: AppFees) => {
  const c = courses.get(courseId);
  const t0 = c && state.terms.find((x) => x.uni === c.uni.id);
  const t = t0 && payFor(t0, c.level);
  if (!c || !t) return { periods: 1, years: 1 };
  const f = { census: [], confirmed: [], paid: [], scholarship: 0, ...fees, tuition: fees?.tuition ?? 1, start: fees?.start || todayIso() } as AppFees;
  const q = periodsOf(t, { app: '', student: '', rp: '', course: courseId, intake: '', enrolled: f.start, fees: f } as Enrolment, c.months, state.settings).periods.filter((p) => p.frac > 0);
  return { periods: q.length ? Math.max(...q.map((p) => p.k)) : 0, years: q.length ? Math.max(...q.map((p) => p.y)) : 1 };
};
let courseRecs: ReturnType<typeof sampleCourseRecs> | null = null;
/** The census date the Institution team keeps on a course's intake (D6: Key details starts from it; empty when none). */
export const intakeCensus = (courseId: string, intake: string) => {
  const c = (courseRecs ??= sampleCourseRecs()).find((x) => x.id === courseId);
  return c?.dates?.[intake.split(' ')[0]]?.census || c?.dates?.[intake]?.census || '';
};
/** Jovial, 18 Dec: the start date the Institution team keeps on a course's intake (Key details shows it as it is). */
export const intakeStartDate = (courseId: string, intake: string) => {
  const c = (courseRecs ??= sampleCourseRecs()).find((x) => x.id === courseId);
  return c?.dates?.[intake.split(' ')[0]]?.start || c?.dates?.[intake]?.start || '';
};
/** The program levels a university offers, in the levels' order: University terms asks a rate for each. */
/**
 * The courses the forms offer (rate rows, promotions, bonus conditions): the catalogue, or a commission scenario's own
 * courses while one is open.
 */
/** The courses a condition can name, with the months of the year each takes students in (Jovial, 2 Dec: intakes from the data). */
export const catalogue = (): { name: string; level: string; uni: string; campus: string; months: number[]; area?: string }[] =>
  world
    ? [...world.courses.values()].filter((c): c is CtxCourse => !!c).map((c) => ({ name: c.name, level: c.level, uni: c.uni, campus: '', months: [] }))
    : COURSES.map((c) => ({ name: c.name, level: c.level, uni: c.uni.id, campus: c.campus.name, area: c.area, months: c.intakes.map((i) => new Date(`1 ${i.month}`).getMonth() + 1).filter((m) => m > 0) }));
/**
 * The program levels commission can be priced at (Jovial, 14 Dec): Admin › Program levels, the ones switched on, in
 * Admin's order. Read when a page draws, so a level Admin adds or switches off shows at once.
 */
export const commLevels = (): Level[] => (cfgIfBuilt()?.levels ?? sampleLevels()).filter((l) => l.on).map((l) => l.name as Level);
/**
 * The levels University terms asks a rate for (Jovial, 14 Dec: every program level, not only the ones the university's
 * courses use today; Q147's narrower list is gone), and any level its terms already price that Admin has since switched off.
 */
export const levelsOf = (uni: string) => {
  const t = state.terms.find((x) => x.uni === uni);
  const priced = [...Object.keys(t?.rates ?? {}), ...Object.keys(t?.fixed ?? {})] as Level[];
  const on = commLevels();
  return [...on, ...priced.filter((l) => !on.includes(l))];
};
let ips: { id: string; name: string }[] | null = null;
/** Institution partners' names, for University terms' list. */
export const ipName = (id?: string) => (ips ??= samplePartners().map((p) => ({ id: p.id, name: p.name }))).find((p) => p.id === id)?.name ?? '';
export const rpName = (id: string) => ctxRps().find((r) => r.id === id)?.name ?? ctxMps().find((m) => m.id === id)?.name ?? id;
export const uniName = (id: string) => ctxUnis().find((u) => u.id === id)?.name ?? id;

/** The portal's own applications at Student enrolled, as the engine reads them (their RP: the one on it, else the prototype's agency). */
/** The status commission is forecast from, as the application names it (Settings: Confirmation letter received, 2 Dec). */
export const forecastName = () => STATUS[state.settings.forecastFrom as StatusKey]?.text ?? state.settings.forecastFrom;
/** At or after the forecast status (Confirmation letter received) in the journey, and not closed (17 Nov): commission is forecast from here. */
export const pastAcceptance = (status: string) => status !== 'closed' && STATUS_ORDER.indexOf(status as never) >= STATUS_ORDER.indexOf(state.settings.forecastFrom as never);
/**
 * Jovial, 2 Dec: an estimate needs only the tuition fee. What the calculation also needs and Admissions fills in later
 * (scholarship, course start date, student type) is assumed until then, and the estimate says so; the fee gate requires
 * the real values before Enrolment confirmation pending, so a real line never rests on an assumption.
 */
function estimateOf(a: Application): Pick<Enrolment, 'fees' | 'estimate' | 'assumed'> {
  const f = { ...(a.fees ?? {}) } as NonNullable<Application['fees']>;
  const assumed: string[] = [];
  if (f.scholarship == null) {
    f.scholarship = 0;
    assumed.push('no scholarship');
  }
  if (!f.start) {
    const d = new Date(`1 ${a.intake}`);
    if (!Number.isNaN(d.getTime())) {
      f.start = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
      assumed.push(`course start ${dayText(f.start)}`);
    }
  }
  const types = state.settings.studentTypes ?? [];
  const ctx = ctxOf();
  const uni = ctx.unis.find((u) => u.id === ctx.course(a.courseId)?.uni);
  if (!f.studentType && types.length && !!uni && (state.settings.studentTypeCountries ?? []).includes(uni.country)) {
    f.studentType = types[0];
    assumed.push(`student type ${types[0]}`);
  }
  return { fees: f, estimate: true, assumed };
}
type StudentLite = Pick<Student, 'id' | 'first' | 'last' | 'oneName'> & Partial<Pick<Student, 'primaryApp' | 'nationality' | 'country'>>;
/** Jovial, 2 Dec (E28): an application that has ended, closed or deferred, stops earning. */
const endedApp = (a: Application) => a.status === 'closed' || (a.status as string) === 'deferred';
export function enrolmentsOf(apps: Application[], students: StudentLite[]): Enrolment[] {
  // a scenario's world has only its own enrolments
  if (world) return [];
  const handApps = new Set((state.manual ?? []).map((m) => m.app));
  const keptApps = new Set(Object.values(state.frozen).map((f) => f.app));
  const studentOf = (id: string) => students.find((x) => x.id === id);
  // B8 (2 Dec): an application GSP holds whose enrolment Finance's seed also holds as a commission record (another RP's):
  // the record stays the source of its lines, so they're made once and stay the same; what Admissions changes on the
  // application after (its fees, or it ending) carries over
  const recs = new Map(state.enrolments.map((e) => [e.app, e]));
  const out: Enrolment[] = [];
  for (const a of apps) {
    const ended = endedApp(a);
    // Jovial with engineering, 21 Dec (R840): an application has commission lines only once Finance triggered them
    // (Trigger commission lines, once, after Confirmation letter received). No forecast at Confirmation letter
    // received and no lines made at Student enrolled any more: its stage moving on, or back, changes nothing.
    const reached = !!a.linesBy;
    const hand = handApps.has(a.id);
    const s = studentOf(a.studentId);
    // E27: only the student's primary application earns; another one keeps only what was already acted on
    const primary = primaryOf(apps, a.studentId, s?.primaryApp) === a.id;
    const only = !reached ? (hand ? 'Commission lines not triggered yet: only the lines added by hand count.' : null) : !primary ? 'Not the student’s primary application: no lines are worked out for it; lines already acted on stay.' : undefined;
    // nothing to show: not triggered yet, or a secondary application nobody acted on
    if (only === null || (only && !hand && !keptApps.has(a.id))) continue;
    const rp = ctxRps().find((r) => r.name === (a.rp ?? HOME_RP));
    // the day Finance triggered the lines: what notices and tiers count from (it never moves with the application)
    const on = new Date(a.linesBy?.at ?? a.since).toISOString().slice(0, 10);
    // the Contract details Finance entered when it triggered (read-only after); a seeded application missing one still
    // shows what it assumes
    // the Contract details as Finance entered them, once complete (every field the terms need); else an estimate from the fee
    const complete = !!a.fees && a.fees.tuition != null && !contractMissing(a).length;
    const e: Enrolment = { app: a.id, student: s ? fullName(s as Student) : a.studentId, nationality: s?.nationality, country: s?.country, rp: rp?.id ?? '', course: a.courseId, intake: a.intake, enrolled: on, created: new Date(a.created).toISOString().slice(0, 10), uniRef: a.uniRef, ...(complete ? { fees: a.fees } : estimateOf(a)) };
    if (only) e.only = only;
    if (ended && a.end) {
      const day = new Date(a.end.at).toISOString().slice(0, 10);
      e.withdrawn = day;
      e.ended = `${a.end.kind === 'Deferred' || (a.status as string) === 'deferred' ? 'Application deferred' : 'Application closed'} ${dayText(day)}${a.end.reason ? `: ${a.end.reason}` : ''}`;
    }
    // Jovial, 10 Dec: no "Not enrolled after": an estimate stops when Admissions closes or defers the application, or Finance marks its lines Not payable
    const rec = recs.get(a.id);
    if (rec) {
      const late = ended && !rec.withdrawn ? { withdrawn: e.withdrawn, ended: e.ended } : {};
      out.push({ ...rec, ...late, ...(only ? { only } : {}) });
      continue;
    }
    out.push(e);
  }
  return out;
}

/**
 * Jovial with engineering, 21 Dec (R840, R841): Finance triggers an application's commission lines, once. What's missing
 * from its Contract details first (empty: it can), and the trigger itself, recorded on the application by the caller.
 */
export function triggerBlock(a: Pick<Application, 'courseId' | 'fees' | 'linesBy' | 'status'>): string {
  if (a.linesBy) return 'Its commission lines were triggered already: they’re made once.';
  if (!pastTriggerFrom(a.status)) return `Commission lines are triggered from ${forecastName()}.`;
  const miss = contractMissing(a);
  if (!miss.length) return '';
  return `Add the ${miss.length === 1 ? miss[0] : `${miss.slice(0, -1).join(', ')} and ${miss[miss.length - 1]}`} in Contract details first.`;
}
/** At or after the status Finance's trigger opens at (Settings: Confirmation letter received), and not closed. */
export const pastTriggerFrom = (status: string) => pastAcceptance(status);
/** What Contract details still needs before the lines can be triggered: the university's terms decide (census dates, units, student type…). */
export function contractMissing(a: Pick<Application, 'courseId' | 'fees'>): string[] {
  const { terms } = termsForCourse(a.courseId);
  const course = ctxOf().course(a.courseId);
  const country = ctxOf().unis.find((u) => u.id === course?.uni)?.country;
  return feesMissing({ fees: a.fees }, terms, { country, studentTypes: state.settings.studentTypes, typeCountries: state.settings.studentTypeCountries });
}

/** Every commission item and transaction, worked out from the store and the portal's applications. */
export function useLines(apps: Application[] = [], students: StudentLite[] = []): Result {
  const s = useComm();
  const extra = useMemo(() => enrolmentsOf(apps, students), [apps, students]);
  // new lines get their IDs, and lines acted on are kept as they were (engine.ts, settle): worked out here so the page
  // shows them at once, and kept in the store just after
  const res = useMemo(() => compute(settleAll(s, ctxOf(), extra), ctxOf(), extra), [s, extra]);
  useEffect(() => setComm((cur) => settleAll(cur, ctxOf(), extra)), [s, extra]);
  return res;
}

/** Who's exporting, for Admin › Logs: their role and sales region as GSP · Admin keeps them (Create Roles). */
export const whoIs = (name: string, email: string) => {
  const u = sampleUsers().find((x) => x.name === name);
  return { name, email, role: u ? `${u.role} · ${u.title}` : '', region: u?.regions.join(', ') ?? '' };
};

/* ---------- actions: each one changes the records and writes its Logs line ---------- */

let n = 0;
const id = (p: string) => `${p}-${Date.now().toString(36)}-${(++n).toString(36)}`;
const log = (area: LogArea, by: string, text: string, more: Partial<Log> = {}): Log => ({ id: id('lg'), at: Date.now(), by, area, text, ...more });
const stamp = (by: string) => ({ by, at: Date.now() });
const withLog = (s: CommState, ...l: Log[]): CommState => ({ ...s, logs: [...l, ...s.logs] });

/**
 * QA r3 (B2): the versions after an edit from `from`. A version that starts on `from`, today or later, is replaced
 * rather than kept (a mistake saved today is put right today); when the new terms are the same as the version before
 * it, the replaced one is withdrawn and the one before runs on. Otherwise the current terms become an earlier version
 * until `from`. Versions that have already run are never rewritten.
 */
type Earlier<B> = B & { until: string; saved?: Stamp };
function nextEarlier<B extends object>(earlier: Earlier<B>[], latest: string, was: B, wasSaved: Stamp, next: object, from: string, withdraw?: boolean): { earlier: Earlier<B>[]; kind: 'new' | 'replaced' | 'withdrawn'; prev?: Earlier<B> } {
  const sorted = [...earlier].sort((a, b) => a.until.localeCompare(b.until));
  if (latest && from === latest && latest >= todayIso()) {
    const prev = sorted[sorted.length - 1];
    if (prev && (withdraw ?? sameBody(prev, next))) return { earlier: sorted.slice(0, -1), kind: 'withdrawn', prev };
    return { earlier: sorted, kind: 'replaced' };
  }
  return { earlier: [...sorted, { ...was, until: from, saved: wasSaved }], kind: 'new' };
}
const latestOf = (earlier: { until: string }[] | undefined) => [...(earlier ?? [])].map((x) => x.until).sort().pop() ?? '';
const versionWords = (kind: 'new' | 'replaced' | 'withdrawn', n: number, from: string) =>
  kind === 'replaced' ? `, replacing version ${n} from ${from}` : kind === 'withdrawn' ? `; version ${n} withdrawn, version ${n - 1} runs on` : `, effective from ${from}`;
/** An agreement's terms as one version: every field an edit can change (QA r3, B1: Restore copies them all). */
const agBody = (x: Agreement): AgreementTerms => {
  const { id: _i, name: _n, status: _s, created: _c, updated: _u, earlier: _e, ...body } = x;
  return body;
};

/** `from`: the edit's Effective from date (Q41): enrolments whose intake starts before it keep the terms before. */
/** `withdraw`: the editor found these are the version before's terms (QA r3, B2): the same-day version is withdrawn. */
export function saveAgreement(a: Omit<Agreement, 'created' | 'updated' | 'earlier'>, by: string, from = todayIso(), withdraw?: boolean) {
  setComm((s) => {
    const was = s.agreements.find((x) => x.id === a.id);
    if (!was) return withLog({ ...s, agreements: [...s.agreements, { ...a, created: stamp(by), updated: stamp(by), earlier: [] }] }, log('agreements', by, `${by} saved agreement ${a.name}: ${shareText(a)}`));
    const { id: _i, name: _n, status: _s, ...nextBody } = a;
    const v = nextEarlier<AgreementTerms>(was.earlier, latestOf(was.earlier), agBody(was), was.updated, nextBody, from, withdraw);
    const next: Agreement = { ...was, ...a, updated: stamp(by), earlier: v.earlier };
    return withLog({ ...s, agreements: s.agreements.map((x) => (x.id === a.id ? next : x)) }, log('agreements', by, `${by} saved agreement ${a.name}: ${shareText(a)}${versionWords(v.kind, was.earlier.length + 1, from)}`));
  });
}
/**
 * Jovial, 16 Dec (reverses 15 Dec, R609): retire an agreement, or make it active again. A retired agreement isn't in RP
 * Ops' Send agreement list or a new RP record's; the RPs on it keep it until they accept another (which moves their
 * record), and Setup's RP records can show just them.
 */
export function setAgreementStatus(agId: string, status: AgreementStatus, by: string) {
  setComm((s) => {
    const was = s.agreements.find((x) => x.id === agId);
    if (!was || was.status === status) return s;
    const on = s.records.filter((r) => r.agreement === agId).length;
    const words = status === 'Retired' ? `${by} retired agreement ${was.name}${on ? `; ${on} ${on === 1 ? 'RP keeps' : 'RPs keep'} it until they accept another` : ''}` : `${by} made agreement ${was.name} ${status.toLowerCase()} again`;
    return withLog({ ...s, agreements: s.agreements.map((x) => (x.id === agId ? { ...x, status, updated: stamp(by) } : x)) }, log('agreements', by, words));
  });
}
/**
 * Jovial, 2 Dec: an MP's terms, saved from a day: a change keeps the earlier version until that day (no back-dating:
 * the From of a change is today or later). An MP agreement never ends.
 */
export function saveMpTerms(t: Omit<MpTerms, 'id' | 'created' | 'updated' | 'earlier'>, by: string, withdraw?: boolean) {
  setComm((s) => {
    const list = s.mpTerms ?? [];
    const was = list.find((x) => x.mp === t.mp);
    const body = (x: MpTerms): MpTermsBody & { from: string } => ({ model: x.model, share: x.share, addl: x.addl, fromRp: x.fromRp, currency: x.currency, gst: x.gst, payDays: x.payDays, doc: x.doc, from: x.from });
    if (!was) return withLog({ ...s, mpTerms: [...list, { ...t, id: id('mpt'), earlier: [], created: stamp(by), updated: stamp(by) }] }, log('mps', by, `${by} saved ${mpName(t.mp)}’s master partner terms: ${t.model}, ${t.share}% from ${t.from}`));
    // QA r3 (B2): terms that start on the same day, today or later, are replaced; back to the version before, they're withdrawn
    const v = nextEarlier(was.earlier, was.from, body(was), was.updated, body(t as MpTerms), t.from, withdraw);
    const next: MpTerms = { ...was, ...t, from: v.kind === 'withdrawn' ? v.prev!.from : t.from, updated: stamp(by), earlier: v.earlier };
    return withLog({ ...s, mpTerms: list.map((x) => (x.mp === t.mp ? next : x)) }, log('mps', by, `${by} saved ${mpName(t.mp)}’s master partner terms: ${t.model}, ${t.share}%${versionWords(v.kind, was.earlier.length + 1, t.from)}`));
  });
}
export const newAgreementId = () => id('ag');

/** What an RP is shown of its commission (Jovial, 11 Nov): Finance or RP Ops sets it on the RP's record; logged. */
export function saveRpView(rp: string, view: RpView, by: string) {
  setComm((s) => withLog({ ...s, records: s.records.map((x) => (x.rp === rp ? { ...x, view, updated: stamp(by) } : x)) }, log('rps', by, `${by} set what ${rpName(rp)} sees: ${rpViewText(view)}`, { rp })));
}
export function saveRecord(r: Pick<RpRecord, 'rp' | 'agreement' | 'from' | 'to' | 'abn'> & Partial<Pick<RpRecord, 'signed'>>, by: string) {
  setComm((s) => {
    const was = s.records.find((x) => x.rp === r.rp);
    const ag = s.agreements.find((a) => a.id === r.agreement)!;
    const moved = was && (was.agreement !== r.agreement || was.from !== r.from);
    const next: RpRecord = was
      ? { ...was, ...r, moves: moved ? [...was.moves, { agreement: was.agreement, from: was.from }] : was.moves, updated: stamp(by) }
      : { ...r, moves: [], created: stamp(by), updated: stamp(by) };
    const until = r.to ? ` to ${r.to}` : '';
    const text = !was || moved ? `${by} set ${rpName(r.rp)} on ${ag.name} from ${r.from}${until}` : `${by} changed ${rpName(r.rp)}’s record: ${ag.name} from ${r.from}${until || ', no end date'}`;
    return withLog({ ...s, records: was ? s.records.map((x) => (x.rp === r.rp ? next : x)) : [...s.records, next] }, log('rps', by, text, { rp: r.rp }));
  });
}

export const newNoticeId = () => id('nt');
/** Whether a notice names anyone to get it: RPs, Master Partners or sales regions. */
export const hasRecipients = (n: Pick<Notice, 'rps' | 'mps' | 'regions'>) => !!(n.rps.length || n.mps?.length || n.regions?.length);
/** RP Ops (BAP) issues a notice Finance created (R103): from now it applies and the RPs it's for see it. */
export function issueNotice(nid: string, by: string) {
  setComm((s) => {
    const n = s.notices.find((x) => x.id === nid);
    if (!n || n.issued) return s;
    return withLog({ ...s, notices: s.notices.map((x) => (x.id === nid ? { ...x, issued: stamp(by) } : x)) }, log('notices', by, `${by} issued notice ${n.name}`));
  });
}
export function saveNotice(nt: Omit<Notice, 'created' | 'updated'>, by: string) {
  setComm((s) => {
    const was = s.notices.find((x) => x.id === nt.id);
    // RPs taken off in the form keep it for their enrolments before today (Q65); one put back loses that line
    const on = todayIso();
    const off = was ? was.rps.filter((r) => !nt.rps.includes(r)) : [];
    const removed = [...(was?.removed ?? nt.removed ?? []).filter((r) => !nt.rps.includes(r.rp) && !off.includes(r.rp)), ...off.map((rp) => ({ rp, on }))];
    // Jovial, 4 Dec: saving the RPs issues it at once (R423): a notice with anyone to get it is issued when it's saved;
    // one saved with nobody yet waits for its RPs. An issued one stays issued.
    const issued = was?.issued ?? (hasRecipients(nt) ? stamp(by) : null);
    const next: Notice = was ? { ...was, ...nt, removed, issued, updated: stamp(by) } : { ...nt, removed: [], issued, created: stamp(by), updated: stamp(by) };
    const first = !was?.issued && issued;
    return withLog({ ...s, notices: was ? s.notices.map((x) => (x.id === nt.id ? next : x)) : [...s.notices, next] }, log('notices', by, `${by} saved notice ${nt.name}: ${benefitText(nt, uniName)}, ${nt.rps.length} ${nt.rps.length === 1 ? 'RP' : 'RPs'}${first ? '; issued to them' : ''}`));
  });
}
export function addNoticeRps(ntId: string, add: string[], by: string) {
  setComm((s) => {
    const nt = s.notices.find((x) => x.id === ntId)!;
    const fresh = add.filter((r) => !nt.rps.includes(r));
    if (!fresh.length) return s;
    // R423: saving the RPs issues the notice at once (if it wasn't already)
    const first = !nt.issued;
    return withLog({ ...s, notices: s.notices.map((x) => (x.id === ntId ? { ...x, rps: [...x.rps, ...fresh], issued: x.issued ?? stamp(by), updated: stamp(by) } : x)) }, log('notices', by, `${by} added ${fresh.map(rpName).join(', ')} to ${nt.name}${first ? '; issued to them' : ''}`));
  });
}
export function removeNoticeRp(ntId: string, rp: string, by: string) {
  setComm((s) => {
    const nt = s.notices.find((x) => x.id === ntId)!;
    // its enrolments before today keep the notice (Q65)
    const on = todayIso();
    return withLog({ ...s, notices: s.notices.map((x) => (x.id === ntId ? { ...x, rps: x.rps.filter((r) => r !== rp), removed: [...(x.removed ?? []).filter((r) => r.rp !== rp), { rp, on }], updated: stamp(by) } : x)) }, log('notices', by, `${by} removed ${rpName(rp)} from ${nt.name}; enrolments before ${on} keep it`));
  });
}
/** Jovial, 15 Dec 09:32: RP Ops issues a notice to master partners too (it raises only the MP's own lines). */
export function addNoticeMps(ntId: string, add: string[], by: string) {
  setComm((s) => {
    const nt = s.notices.find((x) => x.id === ntId)!;
    const fresh = add.filter((m) => !(nt.mps ?? []).includes(m));
    if (!fresh.length) return s;
    const first = !nt.issued;
    return withLog({ ...s, notices: s.notices.map((x) => (x.id === ntId ? { ...x, mps: [...(x.mps ?? []), ...fresh], issued: x.issued ?? stamp(by), updated: stamp(by) } : x)) }, log('notices', by, `${by} added ${fresh.map(mpName).join(', ')} to ${nt.name}${first ? '; issued to them' : ''}`));
  });
}
export function removeNoticeMp(ntId: string, mp: string, by: string) {
  setComm((s) => {
    const nt = s.notices.find((x) => x.id === ntId)!;
    return withLog({ ...s, notices: s.notices.map((x) => (x.id === ntId ? { ...x, mps: (x.mps ?? []).filter((m) => m !== mp), updated: stamp(by) } : x)) }, log('notices', by, `${by} removed ${mpName(mp)} from ${nt.name}`));
  });
}
export function endNotice(ntId: string, by: string) {
  setComm((s) => {
    const nt = s.notices.find((x) => x.id === ntId)!;
    return withLog({ ...s, notices: s.notices.map((x) => (x.id === ntId ? { ...x, ends: todayIso(), updated: stamp(by) } : x)) }, log('notices', by, `${by} ended notice ${nt.name} today`));
  });
}

/** `from`: the edit's Effective from date (Q41). */
function withTerms(s: CommState, t: Omit<UniTerms, 'created' | 'updated' | 'earlier'>, by: string, from: string, withdraw?: boolean): CommState {
  const was = s.terms.find((x) => x.uni === t.uni);
  if (!was) return { ...s, terms: [...s.terms, { ...t, created: stamp(by), updated: stamp(by), earlier: [] }] };
  const { created: _c, updated: _u, earlier: _e, uni: _x, ...body } = was;
  const { uni: _y, ...nextBody } = t;
  const v = nextEarlier<TermsBody>(was.earlier, latestOf(was.earlier), body, was.updated, nextBody, from, withdraw);
  // QA r3 (B1): a version is the whole body; nothing of the version it replaces is carried over
  const next: UniTerms = { ...t, created: was.created, updated: stamp(by), earlier: v.earlier };
  return { ...s, terms: s.terms.map((x) => (x.uni === t.uni ? next : x)) };
}
/** How saving terms from `from` changes a university's versions: a new one, one replaced, or one withdrawn (QA r3, B2). */
export function termsSaveKind(uni: string, from: string, body: object, withdraw?: boolean): 'new' | 'replaced' | 'withdrawn' {
  const was = state.terms.find((x) => x.uni === uni);
  if (!was) return 'new';
  const { uni: _y, ...b } = body as { uni?: string };
  return nextEarlier<object>(was.earlier, latestOf(was.earlier), {}, was.updated, b, from, withdraw).kind;
}
/** `from`: the edit's Effective from date (Q41). The log says how many lines it moved (D15). */
export function saveTerms(t0: Omit<UniTerms, 'created' | 'updated' | 'earlier'>, by: string, from = todayIso(), withdraw?: boolean) {
  // Jovial, 14 Dec: terms added for the first time apply to intakes from the date picked (a later edit's date starts a version)
  const first = !state.terms.some((x) => x.uni === t0.uni);
  const t = first ? { ...t0, startsFrom: from } : t0;
  const fx = termsEffect(t, from, by);
  setComm((s) => {
    const was = s.terms.some((x) => x.uni === t.uni);
    const moved = fx.repriced + fx.adjusted ? `; ${fx.repriced} line${fx.repriced === 1 ? '' : 's'} re-priced, ${fx.adjusted} adjustment line${fx.adjusted === 1 ? '' : 's'}` : '';
    const rec = s.terms.find((x) => x.uni === t.uni);
    const kind = rec ? termsSaveKind(t.uni, from, t, withdraw) : 'new';
    return withLog(withTerms(s, t, by, from, withdraw), log('terms', by, `${by} saved terms for ${uniName(t.uni)}: ${ratesText(t, uniCurrency(t.uni))}${was && rec ? versionWords(kind, rec.earlier.length + 1, from) : ''}${moved}`, { uni: t.uni }));
  });
}
/**
 * See the effect (D15): what saving these terms would do to the university's lines, worked out by the same engine on
 * the seeded enrolments and the portal's own (`extra`, as the lines are priced): lines not yet invoiced are re-priced, kept lines get an Adjustment line, new lines appear.
 */
export function termsEffect(t: Omit<UniTerms, 'created' | 'updated' | 'earlier'>, from: string, by: string, extra: Enrolment[] = []) {
  const ctx = ctxOf();
  const now = compute(settleAll(state, ctx, extra), ctx, extra);
  const then = compute(settleAll(withTerms(state, t, by, from), ctx, extra), ctx, extra);
  const mine = (r: Result) => new Map(r.txs.filter((x) => x.uni === t.uni && x.side === 'uni').map((x) => [x.key, x]));
  const a = mine(now);
  const b = mine(then);
  let repriced = 0;
  let adjusted = 0;
  let added = 0;
  let change = 0;
  for (const [k, x] of b) {
    const y = a.get(k);
    if (!y) {
      if (x.type === 'Adjustment') adjusted++;
      else added++;
      change += x.amount;
    } else if (Math.abs(y.amount - x.amount) > 0.004) {
      repriced++;
      change += x.amount - y.amount;
    }
  }
  for (const [k, y] of a) if (!b.has(k)) change -= y.amount;
  return { repriced, adjusted, added, change, currency: t.currency || uniCurrency(t.uni) };
}

/** A university group (Q56): its members, tier and group bonuses. A university is in at most one group. */
export const newGroupId = () => id('grp');
/**
 * `from` (Jovial, 2 Dec, A11): an edit of IP terms is a new version from that day; enrolments whose intake starts
 * before it keep the version before, as University terms do.
 */
export function saveGroup(g: Omit<UniGroup, 'created' | 'updated' | 'earlier'>, by: string, from = todayIso(), withdraw?: boolean) {
  setComm((s) => {
    const was = (s.groups ?? []).find((x) => x.id === g.id);
    const body = (x: UniGroup): GroupTerms => ({ members: x.members, bands: x.bands, countedPer: x.countedPer, yearStart: x.yearStart, tierRetro: x.tierRetro, tierPerCountry: x.tierPerCountry, tierCountryBy: x.tierCountryBy, tierLevels: x.tierLevels, tierCond: x.tierCond, bandBonuses: x.bandBonuses, bonus: x.bonus, notes: x.notes });
    if (!was) return withLog({ ...s, groups: [...(s.groups ?? []), { ...g, created: stamp(by), updated: stamp(by), earlier: [] }] }, log('groups', by, `${by} saved ${g.name}’s IP terms: ${g.members.map(uniName).join(', ')}`));
    const v = nextEarlier<GroupTerms>(was.earlier ?? [], latestOf(was.earlier), body(was), was.updated, body(g as UniGroup), from, withdraw);
    const next: UniGroup = { ...was, ...g, updated: stamp(by), earlier: v.earlier };
    return withLog({ ...s, groups: s.groups.map((x) => (x.id === g.id ? next : x)) }, log('groups', by, `${by} saved ${g.name}’s IP terms: ${g.members.map(uniName).join(', ')}${versionWords(v.kind, (was.earlier?.length ?? 0) + 1, from)}`));
  });
}
export function deleteGroup(gid: string, by: string) {
  setComm((s) => {
    const g = s.groups.find((x) => x.id === gid)!;
    return withLog({ ...s, groups: s.groups.filter((x) => x.id !== gid) }, log('groups', by, `${by} deleted ${g.name}’s IP terms`));
  });
}
/** Commission settings (Finance › Setup › Settings). */
export function saveSettings(next: Settings, by: string, what: string) {
  setComm((s) => withLog({ ...s, settings: next }, log('settings', by, `${by} changed ${what}`)));
}
/**
 * Finance's commission work (Jovial, 10 Nov): the exceptions, and notices to issue. No continuity check (17 Nov): a later
 * study period is invoiced on its date. All worked out by the engine from the records, on the seeded enrolments.
 */
export function commWork(s: CommState = state, today = todayIso()) {
  const ctx = ctxOf(today);
  const res = compute(settleAll(s, ctx), ctx);
  const enrolledOn = new Map(res.apps.map((a) => [a.app, a.enrolled]));
  const exceptions = res.exceptions.map((x) => ({ ...x, since: enrolledOn.get(x.app) ?? today, uni: res.byApp.get(x.app)?.uniName ?? '' }));
  // notices saved with nobody to get them yet (R423: picking the RPs issues them)
  const issue = s.notices.filter((n) => !n.issued).map((n) => ({ id: n.id, name: n.name, since: new Date(n.created.at).toISOString().slice(0, 10) }));
  return { exceptions, issue };
}
/* the lines */
const lineLog = (by: string, text: string, txs: string[], more: Partial<Log> = {}) => log('lines', by, text, { txs, ...more });

/** Raise invoice: Xero gives the number (Jovial, 17 Nov); without one (a test), the Settings format numbers it. */
export function raiseInvoice(uni: string, txs: string[], by: string, xero?: string, date?: string, dueDays?: number) {
  const day = date || todayIso();
  const number = xero?.trim() || nextInvoiceNumber(state, uni, day);
  // Jovial, 21 Dec (engineering walkthrough): each line keeps its own due date from Raise invoice (the days default
  // from the university's terms that day, editable); Overdue reads it, never the terms again
  const tr = state.terms.find((x) => x.uni === uni);
  const days = dueDays ?? (tr ? termsAt<{ payDays: number }>(tr as never, day).payDays ?? 0 : 0);
  const due = addDaysIso(day, days);
  setComm((s) => withLog({ ...s, invoices: [...s.invoices, { number, uni, date: day, txs, by, at: Date.now(), dueDays: days, due }] }, lineLog(by, `${by} raised invoice ${number}, due ${dayText(due)}`, txs, { uni })));
  return number;
}
/**
 * Jovial, 21 Dec (engineering walkthrough): the invoice number stays editable after Raise invoice: the number only, on
 * the invoice and everything that names it; its lines stay Invoiced (nothing moves back). Logged on its lines.
 */
export function renumberInvoice(from: string, to: string, by: string) {
  setComm((s) => {
    const inv = s.invoices.find((i) => i.number === from);
    if (!inv || !to || from === to) return s;
    const re = (n?: string) => (n === from ? to : n);
    return withLog(
      {
        ...s,
        invoices: s.invoices.map((i) => (i.number === from ? { ...i, number: to } : i)),
        ...(s.followUps ? { followUps: s.followUps.map((f) => ({ ...f, invoice: re(f.invoice)! })) } : {}),
        ...(s.credits ? { credits: s.credits.map((c) => ({ ...c, invoice: re(c.invoice)!, ...(c.reissue ? { reissue: re(c.reissue) } : {}) })) } : {}),
        ...(s.shorts ? { shorts: s.shorts.map((x) => ({ ...x, invoice: re(x.invoice)!, ...(x.reissue ? { reissue: re(x.reissue) } : {}) })) } : {}),
      },
      lineLog(by, `Invoice number changed from ${from} to ${to}`, inv.txs, { uni: inv.uni }),
    );
  });
}
/** The university's finance contact, from its institution partner's contacts (Finance and invoices). */
export const uniFinanceContact = (uni: string) => {
  const u = ctxUnis().find((x) => x.id === uni);
  const p = u?.ip ? samplePartners().find((x) => x.id === u.ip) : undefined;
  return p?.contacts.find((c) => c.for === 'Finance and invoices') ?? null;
};
/** D17: GSP's invoice goes to the university's finance contact from Settings' mailbox, logged on its lines. */
export function sendUniInvoice(number: string, by: string, again = false) {
  setComm((s) => {
    const inv = s.invoices.find((i) => i.number === number);
    const to = inv && uniFinanceContact(inv.uni)?.email;
    if (!inv || !to) return s;
    const sent = { from: s.settings.invoiceFrom, to, by, at: Date.now() };
    return withLog({ ...s, invoices: s.invoices.map((i) => (i.number === number ? { ...i, sent } : i)) }, lineLog(by, `${by} sent invoice ${number}${again ? ' again' : ''} from ${sent.from} to ${to}`, inv.txs, { uni: inv.uni }));
  });
}
/**
 * A payment from a university, line by line (Q44): what came in for each line, and why where it's less than the line.
 * `amount` is the total, for the log.
 */
export function recordPayment(uni: string, txs: string[], amount: number, cur: string, date: string, by: string, paid: Record<string, number> = {}, short: Record<string, string> = {}, bank?: { name: string; got: { amount: number; currency: string } }, gross?: Record<string, number>) {
  const shortTxt = Object.keys(short).length ? `; paid short: ${Object.entries(short).map(([t, why]) => `${t} (${why})`).join(', ')}` : '';
  // R202: the bank account it landed in and what landed there, in that account's currency (the exchange difference stays in Xero)
  const bankTxt = bank ? ` into ${bank.name} (${money(bank.got.amount, bank.got.currency)} landed)` : '';
  setComm((s) => withLog({ ...s, receipts: [...s.receipts, { id: id('rc'), uni, txs, amount, paid, short, date, by, at: Date.now(), ...(bank ? { bank: bank.name, got: bank.got } : {}), ...(gross && Object.keys(gross).length ? { gross } : {}) }] }, lineLog(by, `${by} recorded ${money(amount, cur)} received from ${uniName(uni)} on ${date}${bankTxt}${shortTxt}`, txs, { uni })));
}
/**
 * Jovial, 17 Dec: Mark refunded. GSP paid a university back what credit notes took off lines it had paid in full (lines
 * Owed to the university), one university and currency: a refund record with the day and the bank's reference, logged.
 * The engine reads it and the lines are Paid.
 */
export function markRefunded(uni: string, txs: string[], amount: number, cur: string, date: string, ref: string, by: string) {
  const r = ref.trim();
  setComm((s) => withLog({ ...s, refunds: [...(s.refunds ?? []), { id: id('rf'), uni, txs, date, ...(r ? { ref: r } : {}), by, at: Date.now() }] }, lineLog(by, `${by} recorded ${money(amount, cur)} refunded to ${uniName(uni)} on ${dayText(date)}${r ? ` (ref ${r})` : ''}`, txs, { uni })));
}
/**
 * R202 (Jovial and Suman, 27 Nov): Change amount posts only the difference. Each kept line takes an override at its new
 * amount, which the engine turns into an Adjustment for the difference (the kept line never changes). The differences
 * that are more go on one new invoice, its number typed by Finance; those that are less on a credit note per original
 * invoice, CN-{invoice}. Nothing is credited and invoiced again. `extra`: the portal's enrolments, so the new lines get IDs.
 */
export function changeAmounts(items: { tx: string; invoice: string; uni: string; amount: number }[], reason: string, by: string, number: string | undefined, extra: Enrolment[] = [], via: 'Change amount' | 'Credit note' = 'Change amount', /** R491 (Suman, 7 Dec): the credit note's own number, typed by Finance with Settings' CN prefix. */ cnNumber?: string) {
  const day = todayIso();
  const out = { invoice: '', credits: [] as string[], up: [] as string[], down: [] as string[] };
  setComm((s0) => {
    const at = Date.now();
    let s = { ...s0, overrides: [...s0.overrides, ...items.map((x) => ({ id: id('ov'), tx: x.tx, amount: x.amount, due: null, hold: false, reason: `${via}: ${reason}`, by, at, via }))] };
    s = settleAll(s, ctxOf(), extra);
    const res = compute(s, ctxOf(), extra);
    const adj = (tx: string) => res.txs.find((t) => t.side === 'uni' && t.adjusts === tx && !t.frozen && !t.invoice);
    const ups: string[] = [];
    const downs = new Map<string, string[]>();
    items.forEach((x) => {
      const a = adj(x.tx);
      if (!a) return;
      if (a.amount > 0) ups.push(a.id);
      else downs.set(x.invoice, [...(downs.get(x.invoice) ?? []), a.id]);
    });
    let invoices = s.invoices;
    const uni = items[0]?.uni ?? '';
    if (ups.length && number) {
      // Jovial, 17 Dec: a More credit note carries the difference on its own number, paid like an invoice
      invoices = [...invoices, { number, uni, date: day, txs: ups, by, at, ...(via === 'Credit note' ? { creditMore: true } : {}) }];
      out.invoice = number;
    }
    let k = 0;
    downs.forEach((txs, inv) => {
      const n = invoices.filter((i) => i.credit && i.number.startsWith(`CN-${inv}`)).length + (s.credits ?? []).filter((c) => c.invoice === inv).length;
      const cn = cnNumber ? `${cnNumber}${k++ ? `-${k}` : ''}` : `CN-${inv}${n ? `-${n + 1}` : ''}`;
      invoices = [...invoices, { number: cn, uni, date: day, txs, by, at, credit: true }];
      out.credits.push(cn);
    });
    out.up = ups;
    out.down = [...downs.values()].flat();
    const what = [out.invoice ? `invoiced the differences that are more on ${out.invoice}` : '', out.credits.length ? `credited the differences that are less on ${out.credits.join(', ')}` : ''].filter(Boolean).join(' and ');
    return withLog({ ...s, invoices }, lineLog(by, `${by} changed the amount on ${items.map((x) => x.tx).join(', ')}: only the difference is posted${what ? `; ${what}` : ''}. ${reason}`, [...items.map((x) => x.tx), ...out.up, ...out.down], { uni }));
  });
  return out;
}
/**
 * R202 (Jovial and Suman, 27 Nov): an Export for Xero, done any time by anyone in Finance (Jovial, 3 Dec: no once-a-month limit). Each line goes out once: what was in an earlier export
 * isn't sent again (a change after that is a difference line of its own).
 */
export function recordExport(month: string, sales: string[], bills: string[], by: string) {
  setComm((s) => withLog({ ...s, exports: [...(s.exports ?? []), { id: id('xe'), month, sales, bills, by, at: Date.now() }] }, lineLog(by, `${by} exported ${month} for Xero: ${sales.length} sales ${sales.length === 1 ? 'line' : 'lines'} and ${bills.length} ${bills.length === 1 ? 'bill line' : 'bill lines'}`, [...sales, ...bills].filter((x) => !x.startsWith('wo:')))));
}
/** A university's clawback on a line it paid (R106): the RP's share becomes a recovery line, set against its next payment. */
export function recordClawback(tx: string, amount: number, cur: string, reason: string, date: string, by: string, cn?: string) {
  setComm((s) => withLog({ ...s, clawbacks: [...(s.clawbacks ?? []), { id: id('cb'), tx, amount, reason, date, by, at: Date.now(), ...(cn ? { cn } : {}) }] }, lineLog(by, cn ? `${by} raised credit note ${cn}, Less (clawback), of ${money(amount, cur)} on ${tx}: ${reason}` : `${by} recorded a clawback of ${money(amount, cur)} on ${tx}: ${reason}`, [tx])));
}
/**
 * Credit and re-invoice (Jovial, 17 Nov, after the Finance demo): one credit note per original invoice, CN-{invoice},
 * reversing the ticked lines in full (and any kept Adjustments to them). Each takes a new line at the statement's amount
 * (`amount`, with the fee it used) or as worked out; with `reissue`, all of them go on one new invoice dated today.
 */
export function creditAndReinvoice(items: { tx: string; invoice: string; uni: string; amount?: number; fee?: number; also?: string[] }[], reason: string, by: string, reissue = true, xero?: string, /** Jovial, 15 Dec: the credit note numbers Finance typed, one per invoice credited (with the CN prefix). */ cnOf?: Record<string, string>) {
  if (!items.length) return [];
  const day = todayIso();
  const made: string[] = [];
  setComm((s) => {
    let next = s;
    const byUni = new Map<string, typeof items>();
    items.forEach((x) => byUni.set(x.uni, [...(byUni.get(x.uni) ?? []), x]));
    // one new invoice for all of them (GSP invoices the IP, 17 Nov), numbered by Xero
    const oneInv = reissue ? xero?.trim() || nextInvoiceNumber(next, items[0].uni, day) : undefined;
    byUni.forEach((xs, uni) => {
      const newInv = oneInv;
      const byInv = new Map<string, typeof items>();
      xs.forEach((x) => byInv.set(x.invoice, [...(byInv.get(x.invoice) ?? []), x]));
      byInv.forEach((ys, inv) => {
        const n = (next.credits ?? []).filter((c) => c.invoice === inv).length;
        const number = cnOf?.[inv]?.trim() || `CN-${inv}${n ? `-${n + 1}` : ''}`;
        const revised: Record<string, number> = {};
        const fees: Record<string, number> = {};
        ys.forEach((y) => {
          if (y.amount != null) revised[y.tx] = y.amount;
          if (y.fee != null) fees[y.tx] = y.fee;
        });
        const txs = ys.flatMap((y) => [y.tx, ...(y.also ?? [])]);
        next = withLog({ ...next, credits: [...(next.credits ?? []), { number, invoice: inv, uni, date: day, txs, revised, fees, reason, reissue: newInv, by, at: Date.now() }] }, lineLog(by, `${by} issued credit note ${number} reversing ${txs.join(', ')} on ${inv}${newInv ? ` and invoiced the new amounts on ${newInv}` : ''}: ${reason}`, txs, { uni }));
        made.push(number);
      });
    });
    return next;
  });
  return made;
}
// Jovial, 17 Dec (R507, R536): no Paid less (short payment) or Write off actions: old shorts and writeOffs records stay
// readable (the engine reads them), but nothing records new ones
/**
 * Finance records that a student withdrew (17 Nov): the university said so. The application's stage stays. Lines
 * triggered after the date and not invoiced become Not payable (the engine works that out from the withdrawal).
 * Jovial, 21 Dec (R756, replaces R644): nothing is credited automatically: an invoiced line after the date stays
 * Invoiced, and Finance's T113 task asks to review it with the university and raise a credit note by hand.
 */
export function studentWithdrew(app: string, date: string, reason: string, by: string, file?: FileRef) {
  setComm((s) => withLog({ ...s, withdrawals: [...(s.withdrawals ?? []).filter((w) => w.app !== app), { id: id('wd'), app, date, reason, by, at: Date.now(), ...(file ? { file } : {}) }] }, lineLog(by, `${by} recorded that the student on ${app} withdrew on ${date}: ${reason}`, [])));
}
/** Finance adds lines to an application by hand (17 Nov), one or several at once, with why. */
/**
 * Add line (17 Nov). Jovial, 22 Dec (R862): on either side, linked to an application or not (`app` empty): then `own`
 * says whose line it is (the university or the RP) and its currency.
 */
export function addLines(app: string, lines: { side: 'uni' | 'rp'; type: (typeof TX_TYPES)[number]; amount: number; period?: number; date: string }[], reason: string, by: string, own: { uni?: string; rp?: string; currency?: string } = {}) {
  const made = lines.map((l) => ({ ...l, id: id('ml'), app, reason, by, at: Date.now(), ...(app ? {} : { currency: own.currency, ...(l.side === 'uni' ? { uni: own.uni } : { rp: own.rp }) }) }));
  const to = app || [own.uni && lines.some((l) => l.side === 'uni') ? uniName(own.uni) : '', own.rp && lines.some((l) => l.side === 'rp') ? rpName(own.rp) : ''].filter(Boolean).join(' and ');
  setComm((s) => withLog({ ...s, manual: [...(s.manual ?? []), ...made] }, lineLog(by, `${by} added ${made.length} ${made.length === 1 ? 'line' : 'lines'} ${app ? 'to' : 'for'} ${to} by hand: ${reason}`, [])));
}
/**
 * Suman, 18 Nov (Jovial: aligned): delete a line Finance added by hand, while it isn't kept (not invoiced, requested or
 * paid). Lines the system works out come back on the next working-out, so those are marked Not payable instead.
 */
export function deleteManualLine(manualId: string, tx: string, by: string) {
  setComm((s) => {
    const m = (s.manual ?? []).find((x) => x.id === manualId);
    if (!m) return s;
    return withLog({ ...s, manual: (s.manual ?? []).filter((x) => x.id !== manualId) }, lineLog(by, `${by} deleted ${tx}, added by hand to ${m.app} (${m.reason})`, [tx]));
  });
}
/** Suman, 18 Nov: an RP line moved to follow another university line of its application, logged with why. */
export function followUniLine(tx: string, uni: string, reason: string, by: string) {
  setComm((s) => withLog({ ...s, follows: [...(s.follows ?? []), { tx, uni, reason, by, at: Date.now() }] }, lineLog(by, `${by} moved ${tx} to follow ${uni}: ${reason}`, [tx, uni])));
}
/** 18 Nov: a follow-up on an unpaid invoice (expected payment date, comment, escalate), logged on its lines. */
export function saveFollowUp(f: Omit<FollowUp, 'by' | 'at'>, txs: string[], by: string) {
  setComm((s) => withLog({ ...s, followUps: [...(s.followUps ?? []), { ...f, by, at: Date.now() }] }, lineLog(by, `${by} followed up invoice ${f.invoice}${f.expected ? `: expected ${f.expected}` : ''}${f.escalate ? ', escalated' : ''}${f.comment ? `. ${f.comment}` : ''}`, txs)));
}
export function requestInvoice(rp: string, txs: string[], by: string) {
  setComm((s) => withLog({ ...s, requests: [...s.requests, { id: id('rq'), rp, txs, date: todayIso(), by, at: Date.now() }] }, lineLog(by, `${by} requested ${rpName(rp)}’s invoice`, txs, { rp })));
}
export function uploadRpInvoice(rp: string, file: FileRef, txs: string[], by: string, meta?: { number?: string; date?: string; gst?: number }) {
  setComm((s) => withLog({ ...s, rpInvoices: [...s.rpInvoices, { id: id('ri'), rp, file, txs, by, at: Date.now(), state: 'To check', ...(meta ?? {}) }] }, lineLog(by, `${by} (${rpName(rp)}) sent invoice ${meta?.number ? `${meta.number} (${file.name})` : file.name}`, txs, { rp })));
}
/** Jovial, 21 Dec (R823): Approve sets the payment due date (approval date + Pay within, editable), kept on the invoice's lines. */
export function acceptRpInvoice(invId: string, by: string, due?: string) {
  setComm((s) => {
    const i = s.rpInvoices.find((x) => x.id === invId)!;
    return withLog({ ...s, rpInvoices: s.rpInvoices.map((x) => (x.id === invId ? { ...x, state: 'Approved', decided: stamp(by), ...(due ? { due } : {}) } : x)) }, lineLog(by, `${by} approved ${rpName(i.rp)}’s invoice ${i.file.name}${due ? `, to pay by ${due}` : ''}`, i.txs, { rp: i.rp }));
  });
}
export function sendBackRpInvoice(invId: string, reason: string, by: string) {
  setComm((s) => {
    const i = s.rpInvoices.find((x) => x.id === invId)!;
    return withLog({ ...s, rpInvoices: s.rpInvoices.map((x) => (x.id === invId ? { ...x, state: 'Sent back', reason, decided: stamp(by) } : x)) }, lineLog(by, `${by} sent back ${rpName(i.rp)}’s invoice ${i.file.name}: ${reason}`, i.txs, { rp: i.rp }));
  });
}
export function markPaid(rp: string, txs: string[], date: string, by: string, recovered?: Record<string, number>, paid?: RpPayment['paid'], ref?: string) {
  const how = paid ? `: ${money(paid.amount, paid.currency)}${paid.rate ? ` at ${paid.rate}` : ''}` : '';
  setComm((s) => withLog({ ...s, rpPayments: [...s.rpPayments, { id: id('rpp'), rp, txs, date, by, at: Date.now(), ...(recovered && Object.keys(recovered).length ? { recovered } : {}), ...(paid ? { paid } : {}), ...(ref ? { ref } : {}) }] }, lineLog(by, `${by} marked paid to ${rpName(rp)} on ${date}${how}${ref ? `, reference ${ref}` : ''}`, txs, { rp })));
}
/** Q118/Q125 (Jovial, 13 Nov): GSP's debit note asks the RP to pay back recoveries with nothing to set them against. */
export function sendDebitNote(rp: string, txs: string[], by: string) {
  const day = todayIso();
  const code = ctxRps().find((r) => r.id === rp)?.code ?? rp;
  const n = (state.debitNotes ?? []).filter((d) => d.rp === rp).length + 1;
  const number = `DN-${code}-${day.slice(0, 4)}-${String(n).padStart(3, '0')}`;
  setComm((s) => withLog({ ...s, debitNotes: [...(s.debitNotes ?? []), { id: id('dn'), number, rp, txs, date: day, by, at: Date.now() }] }, lineLog(by, `${by} sent ${rpName(rp)} debit note ${number}`, txs, { rp })));
  return number;
}
/** The RP paid a recovery back itself (after GSP's debit note): Recovered. */
export function recordRepayment(rp: string, tx: string, amount: number, date: string, by: string) {
  setComm((s) => withLog({ ...s, rpPayments: [...s.rpPayments, { id: id('rpp'), rp, txs: [tx], date, by, at: Date.now(), recovered: { [tx]: amount }, repaid: true }] }, lineLog(by, `${by} recorded ${rpName(rp)} paying back ${tx} on ${date}`, [tx], { rp })));
}
/**
 * Jovial and Suman, 19 Nov: Finance corrects a line it entered by hand (Add lines, or the new line a credit note made)
 * until a payment is recorded on it: the kept amount itself changes (no Adjustment), with why, logged old and new.
 */
export const isHandEntered = (t: Pick<Tx, 'key'>) => t.key.includes('|man:') || /#r\d+$/.test(t.key);
export function correctLine(tx: string, amount: number, reason: string, old: string, by: string) {
  setComm((s) => {
    const fr = s.frozen[tx];
    const at = Date.now();
    return withLog(
      {
        ...s,
        frozen: fr ? { ...s.frozen, [tx]: { ...fr, amount, base: amount } } : s.frozen,
        overrides: [...s.overrides, { id: id('ov'), tx, amount, due: null, hold: false, reason: `Corrected: ${reason}`, by, at, via: 'Correct amount' as const }],
      },
      lineLog(by, `Amount changed from ${old} to ${money(amount, fr?.currency ?? '')}: ${reason} (${by} corrected ${tx}, entered by hand)`, [tx]),
    );
  });
}
/**
 * Jovial, 2 Dec (E38, replaces R202 for these): an invoiced line not yet in an Export for Xero is changed in place, the
 * invoice with it; once exported, only a credit note or Change amount can change it.
 */
export function editInvoicedLine(tx: string, amount: number, reason: string, old: string, by: string) {
  setComm((s) => {
    const fr = s.frozen[tx];
    const at = Date.now();
    return withLog(
      {
        ...s,
        frozen: fr ? { ...s.frozen, [tx]: { ...fr, amount, base: amount } } : s.frozen,
        overrides: [...s.overrides, { id: id('ov'), tx, amount, due: null, hold: false, reason: `Edited before export: ${reason}`, by, at, via: 'Edit amount' as const }],
      },
      lineLog(by, `Amount changed from ${old} to ${money(amount, fr?.currency ?? '')}: ${reason} (${by} edited ${tx} in place, not exported to Xero yet)`, [tx]),
    );
  });
}
/** E38: a line that went out in an Export for Xero (only then is a credit note the way to change it). */
export const exportedTx = (s: Pick<CommState, 'exports'>, tx: string) => (s.exports ?? []).some((x) => x.sales.includes(tx) || x.bills.includes(tx));
/** A11 (Jovial, 2 Dec): put an application on another version of its university's terms (null: the current ones), with why. */
export function pickTermsVersion(app: string, uni: string, until: string | null, reason: string, by: string) {
  setComm((s) => withLog({ ...s, termsPicks: [...(s.termsPicks ?? []), { app, uni, until, reason, by, at: Date.now() }] }, lineLog(by, `${by} put ${app} on ${uniName(uni)}’s ${until ? `terms before ${dayText(until)}` : 'current terms'}: ${reason}`, [], { uni })));
}
/** Finance, 1 Dec (Change status): a line's status set by hand, with why, logged; the line's other overrides are kept. */
export function setLineStatus(tx: string, status: TxStatus, was: string, reason: string, by: string) {
  // QA round 3 (S19): Invoiced, Paid and the other statuses a record gives come only from that record
  if ([...RECORD_STATUSES.uni, ...RECORD_STATUSES.rp].includes(status)) return false;
  // Jovial, 17 Dec (U22, rule 17): Held and On hold come only from the rules
  if ([...RULE_STATUSES.uni, ...RULE_STATUSES.rp].includes(status)) return false;
  setComm((s) => {
    const last = [...s.overrides].filter((o) => o.tx === tx).sort((a, b) => b.at - a.at)[0];
    const o = { id: id('ov'), tx, amount: last?.amount ?? null, due: last?.due ?? null, hold: last?.hold ?? false, reason, by, at: Date.now(), status };
    return withLog({ ...s, overrides: [...s.overrides, o] }, lineLog(by, `${by} changed the status of ${tx}: ${was} → ${status}. ${reason}`, [tx]));
  });
  return true;
}
export function overrideLine(tx: string, o: { amount: number | null; due: string | null; hold: boolean; reason: string; gst?: number | null; txDate?: string | null; fee?: number | null; month?: string; status?: TxStatus | null }, old: string, now: string, by: string, /** Jovial, 21 Dec: the amount it had and has, as text, when the amount changes */ amounts?: [string, string]) {
  // Jovial, 21 Dec (engineering walkthrough): an amount change reads "Amount changed from X to Y: {reason}"
  setComm((s) => withLog({ ...s, overrides: [...s.overrides, { id: id('ov'), tx, ...o, by, at: Date.now() }] }, lineLog(by, o.amount != null && amounts ? `Amount changed from ${amounts[0]} to ${amounts[1]}: ${o.reason} (${by} edited ${tx}: ${old} → ${now})` : `${by} overrode ${tx}: ${old} → ${now}. ${o.reason}`, [tx])));
}
/**
 * 17 Nov (Jovial, the Finance demo): Finance marks a line Not payable by hand, with a reason from Settings (or its own
 * words for Other), logged; and can lift it again.
 */
/** Suman, 7 Dec (R494): the AUD amount Finance enters from Xero on a line; locked (never converted again), logged. */
export function enterAudFromXero(tx: string, aud: number, by: string, was?: number) {
  setComm((s) => withLog({ ...s, audFromXero: [...(s.audFromXero ?? []), { id: id('aud'), tx, aud, by, at: Date.now() }] }, lineLog(by, `${by} entered the AUD on ${tx}: ${was != null ? `${money(was, 'AUD')} → ` : ''}${money(aud, 'AUD')}`, [tx])));
}
/** Lav via Suman, 8 Dec: which of the notices covering an application apply to its RP commission (logged on its RP lines). */
export function pickNotices(app: string, notices: string[], names: string, why: string, by: string, txs: string[]) {
  setComm((s) => withLog({ ...s, noticePicks: [...(s.noticePicks ?? []), { app, notices, why, by, at: Date.now() }] }, lineLog(by, `${by} chose the notices for ${app}: ${names || 'none'}${why ? `. ${why}` : ''}`, txs)));
}
export function markNotPayable(txs: string[], reason: string, by: string) {
  setComm((s) => withLog({ ...s, notPayable: [...(s.notPayable ?? []), ...txs.map((tx) => ({ id: id('np'), tx, reason, by, at: Date.now() }))] }, lineLog(by, `${by} marked ${txs.join(', ')} Not payable: ${reason}`, txs)));
}
/** Jovial, 14 Dec: reopen an RP line whose claim window ended, so it can be requested and paid again. Logged. */
export function reopenClaim(tx: string, by: string) {
  setComm((s) => withLog({ ...s, claimReopened: [...(s.claimReopened ?? []).filter((r) => r.tx !== tx), { tx, by, at: Date.now() }] }, lineLog(by, `${by} reopened ${tx} after its claim window ended`, [tx])));
}
export function liftNotPayable(tx: string, by: string) {
  setComm((s) => withLog({ ...s, notPayable: (s.notPayable ?? []).map((n) => (n.tx === tx && !n.lifted ? { ...n, lifted: { by, at: Date.now() } } : n)) }, lineLog(by, `${by} lifted Not payable on ${tx}`, [tx])));
}
/** The lines marked Not payable by hand and not lifted, with the latest reason: for the engine to read (17 Nov). */
export function manualNotPayable(s: Pick<CommState, 'notPayable'>): Map<string, { reason: string; by: string; at: number }> {
  const m = new Map<string, { reason: string; by: string; at: number }>();
  [...(s.notPayable ?? [])].sort((a, b) => a.at - b.at).forEach((n) => (n.lifted ? m.delete(n.tx) : m.set(n.tx, { reason: n.reason, by: n.by, at: n.at })));
  return m;
}
/** An export, for Admin › Logs. */
export function logDownload(d: { who: string; email: string; role: string; region: string; filters: string; records: number }) {
  setComm((s) => ({ ...s, downloads: [{ id: id('dl'), at: Date.now(), area: 'Commission lines', text: 'commission-lines.csv', format: 'CSV', ...d }, ...s.downloads] }));
}

/**
 * Mark verified (Jovial, 22 Dec, R860, replaces R802's per application): anyone in Finance marks lines verified, each on
 * its own, with an optional note; logged on each line.
 */
export function markVerified(txs: string[], by: string, note = '') {
  if (!txs.length) return;
  const at = Date.now();
  setComm((s) => {
    const had = new Set((s.verified ?? []).map((r) => r.tx));
    const fresh = txs.filter((t) => !had.has(t));
    if (!fresh.length) return s;
    return withLog({ ...s, verified: [...(s.verified ?? []), ...fresh.map((tx) => ({ tx, note, by, at }))] }, ...fresh.map((tx) => lineLog(by, `${by} marked ${tx} verified${note ? `: ${note}` : ''}`, [tx])));
  });
}
/** Undo Mark verified on one line: back to To review, logged on the line. */
export function unmarkVerified(tx: string, by: string) {
  setComm((s) => withLog({ ...s, verified: (s.verified ?? []).filter((r) => r.tx !== tx) }, lineLog(by, `${by} sent ${tx} back to To review`, [tx])));
}
/**
 * Stage + Status (Jovial, 17 Dec, prototype only): puts a line at a stage and status by writing the records the engine
 * works statuses out from (stage.ts), on the full set of enrolments, logged on the line. False when the records can't.
 */
export function moveLineTo(id: string, key: string, apps: Application[], students: StudentLite[], by: string): { show: string; label: string } | false {
  const extra = enrolmentsOf(apps, students);
  const ctx = ctxOf();
  const run = (x: CommState) => {
    const k = settleAll(x, ctx, extra);
    return { s: k, res: compute(k, ctx, extra) };
  };
  const now = run(state);
  const t = now.res.byId.get(id);
  const it = t && stagesOf(t).flatMap((g) => g.items).find((x) => x.key === key);
  if (!t || !it) return false;
  const p = planMove(now.s, t, it, now.res, run, { by, today: ctx.today, at: Date.now() });
  if (!p || !landed(run(p.s).res, p.show, it)) return false;
  setComm(() => withLog(p.s, lineLog(by, `${by} moved ${t.id} to “${it.label}” (prototype: Stage + Status)`, [...new Set([t.id, p.show])])));
  return { show: p.show, label: it.label };
}
/** Stage + Status: the picks the records can reach for a line, checked on its application alone (quick enough to list). */
export function reachableFor(id: string, apps: Application[], students: StudentLite[], by: string): Set<string> {
  const ctx = ctxOf();
  const now0 = compute(state, ctx, enrolmentsOf(apps, students));
  const t0 = now0.byId.get(id);
  if (!t0) return new Set();
  const extra = enrolmentsOf(apps, students).filter((e) => e.app === t0.app);
  const run = (x: CommState) => {
    const k = settleAll({ ...x, enrolments: x.enrolments.filter((e) => e.app === t0.app) }, ctx, extra);
    return { s: k, res: compute(k, ctx, extra) };
  };
  const now = run(state);
  const t = now.res.byId.get(id) ?? t0;
  const out = new Set<string>();
  stagesOf(t).forEach((g) =>
    g.items.forEach((it) => {
      const p = planMove(now.s, t, it, now.res, run, { by, today: ctx.today, at: Date.now() });
      if (p && landed(run(p.s).res, p.show, it)) out.add(it.key);
    }),
  );
  return out;
}
