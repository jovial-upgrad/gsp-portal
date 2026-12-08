/**
 * Everything the dashboards show, worked out from the reporting records (`data.ts`) and the dashboard settings: no
 * count, rate or list is stored anywhere.
 */
import { DEFER_KIND, STAGES, STATUS, STATUS_ORDER, type EndKind, type StatusKey } from '../data/applications';
import type { CloseReasons } from '../admin/data/config';
import { COURSES, UNIVERSITIES } from '../data/courses';
import { queueTree, type Queue, type Region, type User } from '../admin/data/config';
import type { RepApp, Reporting } from './data';

/* ---------- settings (seeded; Admin changes them) ---------- */
/**
 * A checkpoint the dashboards count: the status that marks it, and its name. Jovial, 18 Nov: the name is the
 * lifecycle's own: its stage's name where the checkpoint is a stage's first status (New, Offer), otherwise the status
 * exactly as the application shows it (Tuition or deposit paid, Confirmation letter received …). `asStatus`: named by its
 * status even where it opens its stage (Visa decision pending, not "Visa": the visa milestone is Visa granted).
 */
export type Milestone = { key: string; label: string; status: StatusKey };
const stageFirst = (k: StatusKey) => STATUS_ORDER.find((x) => STATUS[x].stage === STATUS[k].stage) === k;
/** The lifecycle's name for a checkpoint's status: the stage's name when it opens its stage, else the status. */
export const lifecycleName = (k: StatusKey) => (stageFirst(k) && STATUS[k].stage !== STATUS.enrolled.stage ? STAGES[STATUS[k].stage] : STATUS[k].text);
const checkpoint = (key: string, status: StatusKey, asStatus = false): Milestone => ({ key, status, label: asStatus ? STATUS[status].text : lifecycleName(status) });
/**
 * An interview track the Interview tracker counts (2 Dec: two named interviews, pre-deposit at Offer received and
 * post-deposit at Deposit): its statuses, and which of them are the outcomes.
 */
export type InterviewTrack = { key: string; label: string; statuses: StatusKey[]; pass: StatusKey; resit: StatusKey; fail: StatusKey };
const track = (key: string, label: string, todo: StatusKey, awaiting: StatusKey, pass: StatusKey, resit: StatusKey, fail: StatusKey): InterviewTrack => ({ key, label, statuses: [todo, awaiting, pass, resit, fail], pass, resit, fail });
/** The lifecycle stage an application is in now (its current status's stage). */
export const stageNow = (a: RepApp) => STATUS[a.moves[a.moves.length - 1].s].stage;
/** When it entered its current lifecycle stage. */
export const stageSince = (a: RepApp) => {
  const st = stageNow(a);
  let at = a.moves[a.moves.length - 1].at;
  for (let i = a.moves.length - 1; i >= 0 && a.moves[i].s !== 'closed' && STATUS[a.moves[i].s].stage === st; i--) at = a.moves[i].at;
  return at;
};
/** The ways of closing that count as a rejection (Admin › Closing reasons). */
export const rejectionKinds = (cr: CloseReasons[]) => cr.filter((x) => x.rejection).map((x) => x.kind);
export type InsightSettings = {
  /** Jovial, 8 Dec: which published targets version each level uses on the dashboards (a version id; unset: the latest active). */
  targetsByLevel?: Record<string, string>;
  /** An application with no status change for this many days is idle. */
  idleDays: number;
  /** The age buckets' lower bounds, in days ("0–2 d", "3–5 d" …, the last open-ended). */
  ageBuckets: number[];
  /** The milestones, in order: an application has reached one once its status is that one or any later. */
  milestones: Milestone[];
  /** The idle filter's steps ("3+ days" …). */
  idleSteps: number[];
  /** The financial year starts in this month (April), its quarters named AMJ, JAS, OND, JFM. */
  fyStartMonth: number;
  /** Next financial year's targets template is offered from this month (Jovial, 18 Nov: February, for AOP planning). */
  nextFyTemplateFrom: number;
  /** Ali's deadline report: intake deadlines in the next N days. */
  deadlineWindows: number[];
  /** How a refused visa closes an application (Deposit → visa). */
  visaRefused: EndKind;
  /** The Interview tracker (2 Dec): the interview tracks it counts, each with its statuses and outcomes. */
  interviewStatus: InterviewTrack[];
  /** Potential to earn: the incentive per admission (changed live on the page to try other amounts), and what an admission is. */
  incentive: { amount: number; currency: string; milestone: string };
  /** Priority IP share target (Leadership pack: 60% baseline). */
  priorityTarget: number;
  /** IP / RP analysis: the window in months, the margin per student that counts as good, and how many enrolments a year make a big RP. */
  analysisMonths: number;
  marginPerStudent: number;
  bigRpEnrolments: number;
  /** Active RPs (Jovial, 18 Nov): the RP record statuses that count as registered, working with GSP. */
  registeredStatuses: string[];
  /** Forecast: conversion from each stage to enrolment over the last N months (Lav, 19 Nov: 3, as visa rates are dropping). */
  forecastMonths: number;
  /** RP cost of sales % (Lav, 19 Nov): only these line types, on both sides (standard and additional commission; bonuses out). */
  cosTypes: string[];
  /** The one of them the page can switch off (nice to have: with or without additional commission). */
  cosOptional: string;
  /** The RP's share of commission used for the reporting estimates (RP COS), in %, until an RP's own terms say otherwise. */
  rpShare: number;
  /** Commission line types that are direct commission; the rest are bonus and additional (IP / RP analysis, P&L). */
  directTypes: string[];
  /**
   * Jovial, 3 Dec: the ranges and windows the pages used to fix in code, now settings (their old values the defaults).
   * `docBands`: the pre-submission tracker's document bands, each band's fewest documents (0, 1–3, 4–6, 7–9, 10+).
   */
  docBands: number[];
  /** RP tracker: the months named by the last application (This month, M-1 … M-n); older is "M-n++". */
  rpActivityMonths: number;
  /** Overview's charts: the days (by day) and weeks (by week) shown; by month shows every month. */
  chartDays: number;
  chartWeeks: number;
  /** Sales › App generation: the days, weeks and months shown. */
  genDays: number;
  genWeeks: number;
  genMonths: number;
  /** Leadership › Country report: the weeks of app generation shown. */
  reportWeeks: number;
  /** Jovial, 7 Dec: an active RP sent at least one application in the last N months (Leadership › Active RPs). */
  activeRpMonths: number;
};
export const sampleInsightSettings = (): InsightSettings => ({
  idleDays: 5,
  ageBuckets: [0, 3, 6, 11, 21, 31],
  idleSteps: [3, 5, 7, 10, 15, 30],
  milestones: [
    checkpoint('received', 'docs'),
    checkpoint('submitted', 'lodged'),
    checkpoint('offer', 'conditions'),
    checkpoint('uncond', 'uol'),
    checkpoint('deposit', 'paid'),
    checkpoint('enroldoc', 'acceptrec'),
    checkpoint('visalodged', 'visasub', true),
    checkpoint('visa', 'startdate'),
    checkpoint('enrolled', 'enrolled'),
  ],
  fyStartMonth: 4,
  nextFyTemplateFrom: 2,
  deadlineWindows: [7, 15, 30],
  interviewStatus: [
    track('pre', 'Pre-deposit interview', 'preint', 'preawait', 'prepass', 'preresit', 'prefail'),
    track('post', 'Post-deposit interview', 'postint', 'postawait', 'postpass', 'postresit', 'postfail'),
  ],
  visaRefused: 'Visa refused',
  incentive: { amount: 5000, currency: 'INR', milestone: 'enrolled' },
  priorityTarget: 60,
  analysisMonths: 12,
  marginPerStudent: 1400,
  bigRpEnrolments: 10,
  forecastMonths: 3,
  cosTypes: ['Course commission', 'Additional commission'],
  cosOptional: 'Additional commission',
  registeredStatuses: ['Activated', 'Agreement signed'],
  rpShare: 70,
  docBands: [0, 1, 4, 7, 10],
  rpActivityMonths: 2,
  chartDays: 60,
  chartWeeks: 52,
  genDays: 14,
  genWeeks: 12,
  genMonths: 12,
  reportWeeks: 12,
  activeRpMonths: 12,
  directTypes: ['Course commission', 'IP commission'],
});

/**
 * The settings' names, as Dashboard settings shows them and the log writes them (3 Dec: every change is logged, old →
 * new). One list, so the page and the log never name a setting differently.
 */
export const SETTING_LABELS: Partial<Record<keyof InsightSettings, string>> = {
  idleDays: 'Idle after (days)',
  idleSteps: 'Idle filter steps (days)',
  ageBuckets: 'Age buckets (first day of each)',
  deadlineWindows: 'Deadline report windows (days)',
  docBands: 'Document bands (fewest documents in each)',
  rpActivityMonths: 'RP tracker: months named by the last application',
  chartDays: 'Overview charts: days shown (by day)',
  chartWeeks: 'Overview charts: weeks shown (by week)',
  genDays: 'App generation: days shown',
  genWeeks: 'App generation: weeks shown',
  genMonths: 'App generation: months shown',
  reportWeeks: 'Country report: weeks of app generation',
  activeRpMonths: 'Active RPs: an application in the last (months)',
  fyStartMonth: 'Financial year starts in',
  nextFyTemplateFrom: 'Next year’s targets template from',
  priorityTarget: 'Priority IP share target (%)',
  incentive: 'Incentive per admission',
  analysisMonths: 'IP / RP analysis window (months)',
  marginPerStudent: 'Good gross profit per student (AUD)',
  bigRpEnrolments: 'A big RP gives at least (enrolments a year)',
  registeredStatuses: 'Registered RPs: record statuses',
  forecastMonths: 'Forecast learns from the last (months)',
  directTypes: 'Direct commission: line types',
  cosTypes: 'RP COS %: line types counted',
  cosOptional: 'RP COS %: the type the page can leave out',
};
const monthName = (m: number) => new Date(2026, m - 1, 1).toLocaleDateString('en-GB', { month: 'long' });
/** A setting's value as words, for the log. */
export function settingText(k: keyof InsightSettings, v: unknown, s?: InsightSettings): string {
  if (k === 'fyStartMonth' || k === 'nextFyTemplateFrom') return monthName(v as number);
  if (k === 'incentive') {
    const x = v as InsightSettings['incentive'];
    return `${x.currency} ${x.amount.toLocaleString('en-GB')} per ${(s?.milestones.find((m) => m.key === x.milestone)?.label ?? x.milestone).toLowerCase()}`;
  }
  if (Array.isArray(v)) return v.length ? v.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(', ') : 'none';
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
}
/** What changed between two settings: each setting, old → new, as words. */
export function settingsChanges(a: InsightSettings, b: InsightSettings) {
  return (Object.keys(b) as (keyof InsightSettings)[])
    .filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
    .map((k) => ({ key: k, label: SETTING_LABELS[k] ?? k, old: settingText(k, a[k], a), new: settingText(k, b[k], b) }));
}

/* ---------- one application ---------- */
const order = (s: StatusKey) => STATUS_ORDER.indexOf(s);
/**
 * When the application first reached a status (or any later one), if it has. Counting by the date of the status change
 * (`win`, 3 Dec): only a status reached inside the window counts.
 */
export const reachedAt = (a: RepApp, status: StatusKey): number | undefined => {
  const at = a.moves.find((m) => m.s !== 'closed' && order(m.s) >= order(status))?.at;
  return at !== undefined && a.win && (at < a.win[0] || at > a.win[1]) ? undefined : at;
};
/** Closed as Deferred (the portal's closing kind): the original of a deferral; its copy is another application (3 Dec). */
export const isDeferred = (a: RepApp) => endedIn(a) && a.end?.kind === DEFER_KIND;
/** Closed (inside the window, when counting by the date of the status change). */
const endedIn = (a: RepApp) => !!a.end && (!a.win || (a.end.at >= a.win[0] && a.end.at <= a.win[1]));
/** How the closed applications closed: each closing kind with its applications (Deferred among them). */
export function closedBy(apps: RepApp[]) {
  const m = new Map<EndKind, RepApp[]>();
  apps.forEach((a) => a.end && endedIn(a) && m.set(a.end.kind, [...(m.get(a.end.kind) ?? []), a]));
  return [...m.entries()].map(([kind, l]) => ({ kind, apps: l })).sort((a, b) => b.apps.length - a.apps.length);
}
export const isClosed = (a: RepApp) => !!a.end;
export const isEnrolled = (a: RepApp) => a.moves[a.moves.length - 1].s === 'enrolled';
export const isLive = (a: RepApp) => !isClosed(a) && !isEnrolled(a);
/** When its status last changed. */
export const lastChange = (a: RepApp) => a.moves[a.moves.length - 1].at;
/** Days since a time, whole days. */
export const daysSince = (at: number, now: number) => Math.max(0, Math.floor((now - at) / 86_400_000));
/** The furthest milestone it has reached. */
export const milestoneOf = (a: RepApp, ms: Milestone[]) => [...ms].reverse().find((m) => reachedAt(a, m.status) !== undefined) ?? ms[0];

/* ---------- filters ---------- */
export type Filters = {
  intake: string[];
  dest: string[];
  country: string[];
  region: string[];
  uni: string[];
  rm: string[];
  bdm: string[];
  rp: string[];
  state: 'all' | 'live' | 'closed';
  from: string;
  to: string;
  /** Which date the From–To range counts by (3 Dec, the PRD's Count by). */
  countBy: CountBy;
  /** Data as of (3 Dec): a past day (YYYY-MM-DD) to show the numbers as they stood at its end; empty = live. */
  asOf: string;
};
/**
 * Count by (PRD, Jovial 3 Dec): which date puts an application in the From–To range. `created`: the day it was
 * received. `reached`: the day of each status change, so each number counts what happened in the range (offers made in
 * it, deposits paid in it …). `intake`: the course-start month (the cohort).
 */
export const COUNT_BY = [
  { key: 'created', label: 'Date received', range: 'Received', words: 'by the date received' },
  { key: 'reached', label: 'Date of the status change', range: 'Status changed', words: 'by when each step happened' },
  { key: 'intake', label: 'Intake', range: 'Intake', words: 'by intake (course start)' },
] as const;
export type CountBy = (typeof COUNT_BY)[number]['key'];
export const countByOf = (k: CountBy) => COUNT_BY.find((x) => x.key === k) ?? COUNT_BY[0];
export const noFilters = (): Filters => ({ intake: [], dest: [], country: [], region: [], uni: [], rm: [], bdm: [], rp: [], state: 'all', from: '', to: '', countBy: COUNT_BY[0].key, asOf: '' });
export const filtersOn = (f: Filters) =>
  (Object.keys(f) as (keyof Filters)[]).filter((k) => (Array.isArray(f[k]) ? (f[k] as string[]).length > 0 : k === 'state' ? f.state !== 'all' : k === 'countBy' ? f.countBy !== COUNT_BY[0].key : !!f[k])).length;

/**
 * The reporting set as it stood at a moment (Data as of, 3 Dec), from each application's dated history: applications
 * received by then, their status changes up to then, closed only if they had closed by then (a deferral's copy only once
 * it was made). Nothing is stored per day: the past is read back from the dated moves.
 */
export function asOfSet(d: Reporting, at: number): Reporting {
  return {
    ...d,
    apps: d.apps
      .filter((a) => a.created <= at)
      .map((a) => {
        if (a.moves[a.moves.length - 1].at <= at && (!a.end || a.end.at <= at)) return a;
        const end = a.end && a.end.at <= at ? a.end : undefined;
        return { ...a, moves: a.moves.filter((m) => m.at <= at), end, deferredTo: end ? a.deferredTo : undefined };
      }),
  };
}
/** The moment Data as of stands for: the end of the day picked (never after now), else now. */
export const asOfAt = (asOf: string, now: number) => (asOf ? Math.min(now, new Date(`${asOf}T23:59:59`).getTime()) : now);

const uniName = new Map(UNIVERSITIES.map((u) => [u.id, u.name]));
export const uniOf = (id: string) => uniName.get(id) ?? id;
const courseName = new Map(COURSES.map((c) => [c.id, c.name]));
export const courseOf = (id: string) => courseName.get(id) ?? id;
/** "2027-02" → "Feb 2027". */
export const intakeText = (k: string) => new Date(`${k}-01T12:00:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });

/**
 * The regional managers: the leaders of queues that sit under a sales region's Recruitment queue (Admin › Sales regions
 * names each region's Recruitment queue; Jovial, 18 Nov: Recruitment only, no other team's sub-queues), with the people
 * under each.
 */
export function regionalManagers(queues: Queue[], users: User[], regions: Region[]) {
  const name = (id: string) => users.find((u) => u.id === id)?.name ?? '';
  // a region's recruitment queue, and (18 Nov) every top-level queue of type Recruitment
  const recruitment = new Set([...regions.map((r) => r.recruitment).filter(Boolean), ...queues.filter((q) => q.type === 'Recruitment' && !q.parent).map((q) => q.id)]);
  const underRecruitment = (q: Queue): boolean => {
    let p = queues.find((x) => x.id === q.parent);
    for (let i = 0; p && i < 10; i++, p = queues.find((x) => x.id === p!.parent)) if (recruitment.has(p.id)) return true;
    return false;
  };
  const out = new Map<string, Set<string>>();
  queues
    .filter((q) => q.parent && underRecruitment(q))
    .forEach((q) => {
      const people = queueTree(q, queues).flatMap((x) => [x.lead, ...x.members]).map(name).filter(Boolean);
      out.set(name(q.lead), new Set([...(out.get(name(q.lead)) ?? []), ...people]));
    });
  return out;
}

/** The filter bar's options, from the records themselves. */
export function options(d: Reporting) {
  const uniq = (l: string[]) => [...new Set(l.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return {
    intake: [...new Set(d.apps.map((a) => a.intake))].sort(),
    dest: uniq(d.apps.map((a) => a.dest)),
    country: uniq(d.apps.map((a) => a.country)),
    region: uniq(d.apps.map((a) => a.region)),
    uni: uniq(d.apps.map((a) => uniOf(a.uni))),
    rm: [...regionalManagers(d.queues, d.users, d.regions).keys()].sort(),
    bdm: uniq(d.apps.map((a) => a.bdm)),
    rp: uniq(d.rps.map((x) => x.name)),
  };
}

/**
 * The applications the filters let through. The From–To range counts by `f.countBy`: the date received, the intake
 * month, or (each status change) the applications with a status change in the range, each marked with the window so a
 * checkpoint counts only when it was reached inside it (`reachedAt`).
 */
export function applyFilters(d: Reporting, f: Filters) {
  const rms = regionalManagers(d.queues, d.users, d.regions);
  const underRm = f.rm.length ? new Set(f.rm.flatMap((m) => [...(rms.get(m) ?? [])])) : null;
  const rpName = new Map(d.rps.map((x) => [x.id, x.name]));
  const from = f.from ? new Date(`${f.from}T00:00:00`).getTime() : -Infinity;
  const to = f.to ? new Date(`${f.to}T23:59:59`).getTime() : Infinity;
  const has = (l: string[], v: string) => !l.length || l.includes(v);
  const kept = d.apps.filter(
    (a) =>
      has(f.intake, a.intake) &&
      has(f.dest, a.dest) &&
      has(f.country, a.country) &&
      has(f.region, a.region) &&
      has(f.uni, uniOf(a.uni)) &&
      has(f.bdm, a.bdm) &&
      has(f.rp, rpName.get(a.rp) ?? '') &&
      (!underRm || underRm.has(a.bdm)) &&
      (f.state === 'all' || (f.state === 'live' ? isLive(a) : isClosed(a))) &&
      inRange(a, f.countBy, from, to, f),
  );
  return f.countBy === 'reached' && (f.from || f.to) ? kept.map((a) => ({ ...a, win: [from, to] as [number, number] })) : kept;
}
function inRange(a: RepApp, by: CountBy | undefined, from: number, to: number, f: Filters) {
  if (by === 'intake') return (!f.from || a.intake >= f.from.slice(0, 7)) && (!f.to || a.intake <= f.to.slice(0, 7));
  if (by === 'reached') return a.moves.some((m) => m.at >= from && m.at <= to);
  return a.created >= from && a.created <= to;
}

/* ---------- counts ---------- */
/** How many applications reached each milestone, and the step rate from the one before. */
export function funnel(apps: RepApp[], ms: Milestone[]) {
  const n = ms.map((m) => apps.filter((a) => reachedAt(a, m.status) !== undefined).length);
  return ms.map((m, i) => ({ ...m, n: n[i], share: n[0] ? n[i] / n[0] : 0, step: i && n[i - 1] ? n[i] / n[i - 1] : null }));
}
/** The applications that reached a milestone (what a number opens). */
export const reached = (apps: RepApp[], m: Milestone) => apps.filter((a) => reachedAt(a, m.status) !== undefined);

/**
 * Ramish's overview (18 Nov), per student, not per application: Safe = a visa granted on any of their
 * applications; Drop = every application closed with an outcome that counts as Drop; WIP = the rest.
 */
export function studentStates(apps: RepApp[], s: InsightSettings, visa: StatusKey) {
  const by = new Map<string, RepApp[]>();
  apps.forEach((a) => by.set(a.student, [...(by.get(a.student) ?? []), a]));
  const out = { safe: [] as string[], drop: [] as string[], wip: [] as string[], deposit: [] as string[] };
  const dep = s.milestones.find((m) => m.key === 'deposit')?.status;
  by.forEach((l, id) => {
    if (dep && l.some((a) => reachedAt(a, dep) !== undefined)) out.deposit.push(id);
    if (l.some((a) => reachedAt(a, visa) !== undefined)) out.safe.push(id);
    // Jovial, 18 Nov: Drop = every one of the student's applications closed (any way)
    else if (l.every((a) => !!a.end)) out.drop.push(id);
    else out.wip.push(id);
  });
  return { students: by.size, ...out };
}

/** Live applications by their furthest milestone and the days since their status last changed. */
export function ageing(apps: RepApp[], s: InsightSettings, now: number) {
  const live = apps.filter(isLive);
  const b = s.ageBuckets;
  const bucket = (d: number) => b.reduce((k, lo, i) => (d >= lo ? i : k), 0);
  // Jovial, 18 Nov: rows are the lifecycle's stages, by each live application's current status
  const rows = STAGES.map((label, i) => ({ key: String(i), label, i }))
    .map((m) => {
      const here = live.filter((a) => stageNow(a) === m.i);
      const cells = b.map(() => [] as RepApp[]);
      here.forEach((a) => cells[bucket(daysSince(lastChange(a), now))].push(a));
      const avg = here.length ? here.reduce((t, a) => t + daysSince(lastChange(a), now), 0) / here.length : 0;
      return { m, cells, total: here, avg };
    })
    .filter((x) => x.total.length);
  const labels = b.map((lo, i) => (i === b.length - 1 ? `${lo}+ d` : `${lo}–${b[i + 1] - 1} d`));
  return { rows, labels, live };
}

export type Grain = 'day' | 'week' | 'month';
const startOf = (ms: number, g: Grain) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  if (g === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (g === 'month') d.setDate(1);
  return d.getTime();
};
const nextOf = (ms: number, g: Grain) => {
  const d = new Date(ms);
  if (g === 'day') d.setDate(d.getDate() + 1);
  else if (g === 'week') d.setDate(d.getDate() + 7);
  else d.setMonth(d.getMonth() + 1);
  return d.getTime();
};
/** Counts by day, week or month, from the first to now, with the applications behind each. */
export function series(apps: RepApp[], when: (a: RepApp) => number | undefined, g: Grain, now: number, last?: number) {
  const hits = apps.map((a) => [a, when(a)] as const).filter((x): x is readonly [RepApp, number] => x[1] !== undefined);
  if (!hits.length) return [];
  let t = startOf(Math.min(...hits.map((x) => x[1])), g);
  const out: { at: number; apps: RepApp[] }[] = [];
  const end = startOf(now, g);
  while (t <= end) {
    out.push({ at: t, apps: [] });
    t = nextOf(t, g);
  }
  hits.forEach(([a, at]) => {
    const k = startOf(at, g);
    out.find((x) => x.at === k)?.apps.push(a);
  });
  return last ? out.slice(-last) : out;
}

/** Per university: applications, offers, deposits and the application-to-offer rate. */
export function byUniversity(apps: RepApp[], s: InsightSettings) {
  const m = (k: string) => s.milestones.find((x) => x.key === k)!;
  const by = new Map<string, RepApp[]>();
  apps.forEach((a) => by.set(a.uni, [...(by.get(a.uni) ?? []), a]));
  return [...by.entries()]
    .map(([uni, l]) => {
      const offers = reached(l, m('offer'));
      const deposits = reached(l, m('deposit'));
      return { uni, name: uniOf(uni), country: l[0].dest, apps: l, offers, deposits, rate: offers.length / l.length };
    })
    .sort((a, b) => b.apps.length - a.apps.length);
}

export const pct = (x: number | null, dp = 1) => (x === null || !isFinite(x) ? '—' : `${(x * 100).toFixed(dp)}%`);


/* ---------- more ways to count (dashboards rounds 2–5) ---------- */
export const msOf = (s: InsightSettings, k: string) => s.milestones.find((m) => m.key === k)!;
export function groupBy<K>(apps: RepApp[], key: (a: RepApp) => K) {
  const m = new Map<K, RepApp[]>();
  apps.forEach((a) => m.set(key(a), [...(m.get(key(a)) ?? []), a]));
  return m;
}
/** One row of a conversion table: the applications and those that reached each milestone. */
export function convRow(apps: RepApp[], s: InsightSettings) {
  const r = (k: string) => reached(apps, msOf(s, k));
  const live = apps.filter(isLive);
  const offers = r('offer');
  // 3 Dec: a deferral is two applications (the original, closed as Deferred, and its copy), so each counts; `deferred`
  // is the originals, from the closing kind
  return { apps, live, submitted: r('submitted'), offers, uncond: r('uncond'), deposits: r('deposit'), enroldoc: r('enroldoc'), visalodged: r('visalodged'), visa: r('visa'), enrolled: r('enrolled'), liveNoOffer: live.filter((a) => !offers.includes(a)), deferred: apps.filter(isDeferred) };
}
export const rate = (a: number, b: number) => (b ? a / b : null);
/** The financial year and quarter a course-start month falls in: "FY27", "OND". */
export function fyOf(month: string, startMonth: number) {
  const [y, m] = month.split('-').map(Number);
  const fy = m >= startMonth ? y + 1 : y;
  const names = ['JFM', 'AMJ', 'JAS', 'OND'];
  return { fy: `FY${String(fy).slice(2)}`, q: names[Math.floor((m - 1) / 3)] };
}
/** The months of a financial year, in order. */
export function fyMonths(fy: number, startMonth: number) {
  return Array.from({ length: 12 }, (_, i) => {
    const m = ((startMonth - 1 + i) % 12) + 1;
    const y = m >= startMonth ? fy - 1 : fy;
    return `${y}-${String(m).padStart(2, '0')}`;
  });
}
/** A month as a table header (3 Dec: sentence case, "Apr 26", never all caps). */
export const monthText = (k: string) => `${new Date(`${k}-01T12:00:00`).toLocaleDateString('en-US', { month: 'short' })} ${k.slice(2, 4)}`;
/** Days between two milestones for every application that reached both: median, average, 90th percentile. */
export function between(apps: RepApp[], from: StatusKey, to: StatusKey) {
  const d = apps
    .map((a) => {
      const x = reachedAt(a, from), y = reachedAt(a, to);
      return x !== undefined && y !== undefined && y >= x ? (y - x) / 86_400_000 : null;
    })
    .filter((x): x is number => x !== null)
    .sort((a, b) => a - b);
  const q = (p: number) => (d.length ? d[Math.min(d.length - 1, Math.floor(p * d.length))] : null);
  return { n: d.length, median: q(0.5), avg: d.length ? d.reduce((a, b) => a + b, 0) / d.length : null, p90: q(0.9) };
}
/**
 * Conversion to enrolment from each milestone, over applications made in the last N months whose story is over
 * (enrolled or closed): what share of those that reached the milestone enrolled.
 */
export function stageRates(apps: RepApp[], s: InsightSettings, now: number) {
  const since = now - s.forecastMonths * 30.4 * 86_400_000;
  // 3 Dec (targets v3): applications that finished (enrolled or closed) in the window, not those made in it: an
  // enrolment takes months, so a window of new applications held almost none and every rate read 0
  const done = apps.filter((a) => (isEnrolled(a) || isClosed(a)) && lastChange(a) >= since);
  const enr = msOf(s, 'enrolled').status;
  const out = new Map<string, number>();
  s.milestones.forEach((m) => {
    const got = done.filter((a) => reachedAt(a, m.status) !== undefined);
    out.set(m.key, got.length ? got.filter((a) => reachedAt(a, enr) !== undefined).length / got.length : 0);
  });
  return out;
}
/** Expected enrolments from live applications: each counts its stage's conversion. */
export const expected = (live: RepApp[], s: InsightSettings, rates: Map<string, number>) => live.reduce((t, a) => t + (rates.get(milestoneOf(a, s.milestones).key) ?? 0), 0);
