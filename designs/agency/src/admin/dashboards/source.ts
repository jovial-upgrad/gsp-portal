/**
 * Jovial, 14 Dec: Nesil's dashboards, fed by the platform's own records, not her sample. The Dashboards page (insights/
 * Dashboards.tsx) puts the role's live records here before it draws a section: the reporting set (the applications on
 * the role's pages, RP Ops' RPs, Admin's people, queues and regions), the commission lines, the top commission tiers,
 * the institution partners and the course catalogue. Every number on a dashboard is counted from these; nothing here
 * is made up.
 */
import { DEFER_KIND, STAGES, STATUS, STATUS_ORDER, type EndKind, type StatusKey } from '../../data/applications';
import type { TxStatus } from '../../finance/commission/model';
import type { RepApp, Reporting } from '../../insights/data';
import { regionalManagers, uniOf, courseOf as courseName, intakeText } from '../../insights/metrics';
import type { InstitutionPartner } from '../../institution/data/records';
import type { CourseRec } from '../../institution/data/catalogue';
import { createContext, useContext } from 'react';

/**
 * 15 Dec (Jovial): a money amount's lines on the role's Commissions › Commission lines, filtered to exactly those lines
 * (as a number opens its applications on Applications). None where the role has no Commission lines: the pop-up stays.
 */
export const OpenLinesContext = createContext<((ids: string[], title: string, side: 'uni' | 'rp') => void) | null>(null);
/** Open a money amount's lines: on Commission lines where the role has it, else with `fallback` (the pop-up). */
export function useOpenLines<L extends { id: string; side: 'uni' | 'rp' }>(fallback: (title: string, lines: L[]) => void) {
  const go = useContext(OpenLinesContext);
  return (title: string, lines: L[]) => {
    if (!go || !lines.length) return fallback(title, lines);
    const uni = lines.filter((l) => l.side === 'uni').length;
    go(lines.map((l) => l.id), title, uni >= lines.length - uni ? 'uni' : 'rp');
  };
}

/** A commission line as the money cards read it (Finance, Leadership): one line of the platform's commission engine. */
export type DashLine = {
  id: string;
  key: string;
  label: string;
  app: string;
  side: 'uni' | 'rp';
  type: string;
  /** Its status in the commission model (typed, so a status the model doesn't have can't be compared). */
  status: TxStatus;
  amount: number;
  currency: string;
  /** The AUD the line is worth (its own AUD, else Admin's rate), as the commission pages show it. */
  aud: number;
  paidOn?: string;
  received?: number;
  uni: string;
  rp: string;
  student: string;
  course: string;
  level: string;
  region: string;
  /** The month the course starts, YYYY-MM. */
  start?: string;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/**
 * 15 Dec: a course start as a month, YYYY-MM, whichever way the record writes it: an ISO date or month ("2026-07-14",
 * "2026-07") or an intake as the commission lines name it ("Jul 2026", "Sept 2026"); none if it can't be read.
 */
export function startMonth(x?: string): string | undefined {
  if (!x) return undefined;
  const t = x.trim();
  if (/^\d{4}-\d{2}/.test(t)) return t.slice(0, 7);
  const m = /^([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{4})$/.exec(t);
  if (!m) return undefined;
  const i = MONTHS.findIndex((x) => x.toLowerCase() === m[1].toLowerCase());
  return i < 0 ? undefined : `${m[2]}-${String(i + 1).padStart(2, '0')}`;
}

export type Slab = { top: number; count: number; window: string; ends: string; group?: string };

export type DashSource = {
  rep: Reporting;
  /** Today, ISO (the prototype's clock). */
  today: string;
  /**
   * Each tiered university's top commission tier, from the commission rules (its own tier, else its IP group's): the
   * count to reach, and the commission engine's own count toward it (enrolled students in the tier's current counting
   * window: financial year, calendar year or intake, as the terms say); none without tiers.
   */
  slabs: Map<string, Slab>;
  lines: DashLine[];
  partners: InstitutionPartner[];
  courses: CourseRec[];
  /** What an enrolment at a university is expected to earn GSP, in AUD (from its paid commission lines). */
  planRate: (uni: string) => number;
  /** The institution partner a university comes through. */
  ipOf: (uni: string) => string;
  /** The IP team's record a university comes through (its own Direct record, or a third party's); none if it has none. */
  ipRecordOf: (uni: string) => InstitutionPartner | undefined;
  /**
   * Jovial, 14 Dec (late): the tabs this role may see inside a dashboard (Admin › Permission Roles › Dashboards), by
   * position in that dashboard's tab list; undefined: every tab.
   */
  tabs?: (section: 'admissions' | 'sales' | 'finance' | 'leadership') => boolean[] | undefined;
};

let SRC: DashSource | null = null;
let VERSION = 0;
/** The Dashboards page sets the role's records before drawing a section (and again when they change). */
export function setDashSource(s: DashSource) {
  if (SRC && SRC.rep === s.rep && SRC.lines === s.lines && SRC.today === s.today && SRC.tabs === s.tabs) return;
  SRC = s;
  VERSION++;
  appsCache = null;
}
export const dashVersion = () => VERSION;
export const dashSource = (): DashSource => {
  if (!SRC) throw new Error('Dashboards: no records set (setDashSource)');
  return SRC;
};
export const hasDashSource = () => !!SRC;
/** A dashboard's tabs, only those the role may see (Permission Roles › Dashboards), in order. */
export function shownTabs<T>(section: 'admissions' | 'sales' | 'finance' | 'leadership', tabs: T[]): T[] {
  const on = SRC?.tabs?.(section);
  return on ? tabs.filter((_, i) => on[i] !== false) : tabs;
}

const DAY = 86_400_000;
/** The journey's steps, 0 (waiting for documents) to 10 (enrolled), as stepOf counts them. */
const STEP_COUNT = Array.from({ length: 11 }, (_, i) => i);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const order = (s: StatusKey) => STATUS_ORDER.indexOf(s);
/** Reached a status (or any later one on the main path; a side branch doesn't count as getting further). */
const reached = (a: RepApp, k: StatusKey) => a.moves.find((m) => m.s !== 'closed' && (m.s === k || (!STATUS[m.s]?.branch && order(m.s) > order(k))));

/**
 * Where an application is on the journey, as an index into STEPS: 0 waiting for documents, 1 in the quality check,
 * 2 ready to submit, 3 with the university, 4 an offer, 5 the unconditional offer letter, 6 tuition or deposit pending,
 * 7 tuition or deposit paid, 8 the confirmation letter, 9 the visa stage, 10 enrolled.
 */
export function stepOf(a: RepApp): number {
  const now = a.moves[a.moves.length - 1].s;
  if (now === 'enrolled') return 10;
  const steps: StatusKey[] = ['visasub', 'acceptrec', 'paid', 'deposit', 'uol'];
  const idx = [9, 8, 7, 6, 5];
  for (let i = 0; i < steps.length; i++) if (reached(a, steps[i])) return idx[i];
  const st = Math.max(...a.moves.filter((m) => m.s !== 'closed').map((m) => STATUS[m.s]?.stage ?? 0));
  if (st >= 3) return 4;
  if (st >= 2) return 3;
  if (reached(a, 'ready')) return 2;
  if (st >= 1) return 1;
  return 0;
}

export type Interview = { kind: 'Pre-deposit' | 'Post-deposit'; outcome: 'Ongoing' | 'Passed' | 'Resit' | 'Failed' };
/** An application's interviews, from its statuses: the university's pre-deposit and post-deposit interviews. */
function interviews(a: RepApp): Interview[] {
  const out: Interview[] = [];
  const has = (k: StatusKey) => a.moves.some((m) => m.s === k);
  const now = a.moves[a.moves.length - 1].s;
  const one = (kind: Interview['kind'], p: string) => {
    const keys = [`${p}int`, `${p}await`, `${p}pass`, `${p}resit`, `${p}fail`] as StatusKey[];
    if (!keys.some(has)) return;
    const outcome: Interview['outcome'] = has(`${p}fail` as StatusKey) ? 'Failed' : now === `${p}resit` ? 'Resit' : now === `${p}int` || now === `${p}await` ? 'Ongoing' : 'Passed';
    out.push({ kind, outcome });
  };
  one('Pre-deposit', 'pre');
  one('Post-deposit', 'post');
  return out;
}

/** The DashApp a dashboard counts, from the platform's application (as it stood at `at`). */
function toDash(a: RepApp, d: Reporting, mgr: Map<string, string>, at: number): DashApp {
  const st = d.students.find((s) => s.id === a.student);
  const rp = d.rps.find((r) => r.id === a.rp);
  const last = a.moves[a.moves.length - 1];
  const key = (last.s === 'closed' ? [...a.moves].reverse().find((m) => m.s !== 'closed')?.s : last.s) as StatusKey;
  const stage = STATUS[key]?.stage ?? 0;
  const stageFrom = [...a.moves].reverse().find((m, i, l) => m.s !== 'closed' && (STATUS[m.s]?.stage ?? 0) === stage && (i === l.length - 1 || (STATUS[l[i + 1].s]?.stage ?? -1) !== stage));
  const stageAt = a.moves.find((m) => m.s !== 'closed' && (STATUS[m.s]?.stage ?? 0) === stage)?.at ?? last.at;
  void stageFrom;
  const step = stepOf(a);
  const paid = reached(a, 'paid');
  // 15 Dec: the day each step of the journey was first reached (from the dated history), so the times between steps
  // are read by step, never by a history row's position
  const stepDates: (string | undefined)[] = STEP_COUNT.map(() => undefined);
  stepDates[0] = iso(a.created);
  a.moves.forEach((m, i) => {
    if (m.s === 'closed') return;
    const k = stepOf({ ...a, moves: a.moves.slice(0, i + 1) });
    for (let j = 1; j <= k; j++) if (!stepDates[j]) stepDates[j] = iso(m.at);
  });
  return {
    id: a.id,
    studentId: a.student,
    student: st?.name ?? a.student,
    university: uniOf(a.uni),
    destination: a.dest,
    intake: intakeText(a.intake),
    source: a.country,
    region: a.region,
    manager: mgr.get(a.bdm) ?? '',
    bdm: a.bdm,
    rp: rp?.name ?? a.rp,
    counsellor: a.counsellor,
    step,
    closed: a.end ? a.end.kind : undefined,
    visa: !!reached(a, 'startdate'),
    received: iso(a.created),
    idle: step === 10 ? 0 : Math.max(0, Math.floor((at - last.at) / DAY)),
    inStage: step === 10 ? 0 : Math.max(0, Math.floor((at - stageAt) / DAY)),
    docs: a.docs,
    docsPending: a.docsPending ?? 0,
    deposited: paid ? iso(paid.at) : undefined,
    stage: STAGES[stage],
    status: STATUS[key]?.text ?? '',
    course: courseName(a.course),
    officer: a.officer,
    interviews: interviews(a),
    reason: a.end?.reason,
    deferred: a.end?.kind === DEFER_KIND,
    priority: a.priority,
    stepDates,
    // Jovial, 15 Dec: the day it finished (enrolled, else closed), for the forecasts' conversion
    finished: step === 10 ? stepDates[10] : a.end ? iso(a.end.at) : undefined,
    history: a.moves
      .filter((m) => m.s !== 'closed')
      .map((m, i, l) => ({ date: iso(m.at), stage: STAGES[STATUS[m.s]?.stage ?? 0], status: STATUS[m.s]?.text ?? m.s, days: Math.max(0, Math.floor(((l[i + 1]?.at ?? (a.end?.at ?? at)) - m.at) / DAY)) }))
      .concat(a.end ? [{ date: iso(a.end.at), stage: STAGES[stage], status: `Closed: ${a.end.kind}`, days: 0 }] : []),
  };
}

let appsCache: { at: number; apps: DashApp[] } | null = null;
/** Every application the role's pages hold, as the dashboards count them (today). */
export function platformApps(): DashApp[] {
  const s = dashSource();
  const at = new Date(`${s.today}T23:59:59`).getTime();
  if (appsCache && appsCache.at === at) return appsCache.apps;
  const rms = regionalManagers(s.rep.queues, s.rep.users, s.rep.regions);
  const mgr = new Map<string, string>();
  rms.forEach((people, rm) => people.forEach((p) => mgr.set(p, rm)));
  const apps = s.rep.apps.map((a) => toDash(a, s.rep, mgr, at));
  appsCache = { at, apps };
  return apps;
}

/** One application as it stood at the end of `day`, from its dated history (Data as of); none if it came in later. */
export function platformAppAsOf(id: string, day: string): DashApp | null {
  const s = dashSource();
  const at = new Date(`${day}T23:59:59`).getTime();
  const a = s.rep.apps.find((x) => x.id === id);
  if (!a || a.created > at) return null;
  const end = a.end && a.end.at <= at ? a.end : undefined;
  const cut: RepApp = { ...a, moves: a.moves.filter((m) => m.at <= at), end };
  if (!cut.moves.length) return null;
  const rms = regionalManagers(s.rep.queues, s.rep.users, s.rep.regions);
  const mgr = new Map<string, string>();
  rms.forEach((people, rm) => people.forEach((p) => mgr.set(p, rm)));
  return toDash(cut, s.rep, mgr, at);
}

/** The DashApp shape Nesil's dashboards read, with what the platform adds (its stage and status by name, its history). */
export type DashApp = {
  id: string;
  studentId: string;
  student: string;
  university: string;
  destination: string;
  intake: string;
  source: string;
  region: string;
  manager: string;
  bdm: string;
  rp: string;
  counsellor: string;
  step: number;
  /** How it closed, as the model's closing kinds (typed). */
  closed?: EndKind;
  visa: boolean;
  received: string;
  idle: number;
  inStage: number;
  docs: number;
  /** Documents asked for and still to upload, on the RP (Jovial, 15 Dec). */
  docsPending: number;
  deposited?: string;
  /** The platform's stage and status by name (the journey has nine stages). */
  stage: string;
  status: string;
  course: string;
  officer: string;
  interviews: Interview[];
  /** Why it closed, as picked when closing. */
  reason?: string;
  deferred: boolean;
  /** The university lists the student's country as a priority (kept when the application was made). */
  priority: boolean;
  history: { date: string; stage: string; status: string; days: number }[];
  /** The day it first reached each step of the journey (index as `step`); none for a step it hasn't reached. */
  stepDates: (string | undefined)[];
  /** The day it finished: enrolled (the day it reached Student enrolled), else closed; none while it's live. */
  finished?: string;
};
