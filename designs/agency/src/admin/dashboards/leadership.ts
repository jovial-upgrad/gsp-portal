/**
 * Dashboards › Leadership's data (Nesil, 9 Dec; Jovial's design guide, 9 Dec): financial years, periods by course
 * start, the target versions (a sample until the Targets page is built), plan rates, priority countries, institution
 * partners and where each RP recruits. Everything else is counted from the dashboards' 1,900 applications.
 */
import { UNIVERSITIES } from '../../data/courses';
import type { InstitutionPartner } from '../../institution/data/records';
import { dashSource } from './source';
import { STEPS, TODAY, type DashApp } from './data';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* ---------- Financial years and periods (Jovial, 14 Dec: from Finance › Setup › Commission settings' start month) ---------- */

/** The month the financial year starts, 0–11 (April, 3, until the Dashboards page reads Setup). */
export let FY_START = 3;
/** A financial year is named by the calendar year it ends in (FY27: Apr 2026 to Mar 2027); one starting in January by its own year. */
export const fyOfDate = (y: number, m: number) => (FY_START > 0 && m >= FY_START ? y + 1 : y);
/** This financial year, from today, and the ones each side. */
export let THIS_FY = fyOfDate(Number(TODAY.slice(0, 4)), Number(TODAY.slice(5, 7)) - 1);
export let FYS = [THIS_FY - 1, THIS_FY, THIS_FY + 1];
export const fyLabel = (fy: number) => `FY${String(fy).slice(2)}`;

/** A month of a financial year: 0 is its first month (April by default), 11 its last. */
export type FyMonth = { fy: number; i: number };
const calOf = ({ fy, i }: FyMonth) => {
  const m = (i + FY_START) % 12;
  return { y: FY_START > 0 && m >= FY_START ? fy - 1 : fy, m };
};
export const monthLabel = (fm: FyMonth) => {
  const { y, m } = calOf(fm);
  return `${MON[m]} ${String(y).slice(2)}`;
};
/** An intake ("Sep 2026") as a month of its financial year. */
export function intakeMonth(intake: string): FyMonth {
  const [mon, yr] = intake.split(' ');
  const m = MON.indexOf(mon.slice(0, 3));
  const y = Number(yr);
  return { fy: fyOfDate(y, m), i: (m - FY_START + 12) % 12 };
}
/** A course-start date ("2026-09-14") as a month of its financial year. */
export const dateMonth = (iso: string): FyMonth => {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7)) - 1;
  return { fy: fyOfDate(y, m), i: (m - FY_START + 12) % 12 };
};

/** A column: a quarter or a month of the year, or the year itself. */
export type Period = { key: string; label: string; tip?: string; months: number[]; q?: number; year?: boolean };
export const quarterLabel = (fy: number, q: number) => `${monthLabel({ fy, i: q * 3 }).slice(0, 3)}–${monthLabel({ fy, i: q * 3 + 2 })}`;
export const quarters = (fy: number): Period[] => [0, 1, 2, 3].map((q) => ({ key: `q${q}`, label: quarterLabel(fy, q), tip: `Q${q + 1} ${fyLabel(fy)}`, months: [q * 3, q * 3 + 1, q * 3 + 2], q }));
export const monthsOf = (fy: number, q: number): Period[] => [0, 1, 2].map((k) => ({ key: `m${q * 3 + k}`, label: monthLabel({ fy, i: q * 3 + k }), months: [q * 3 + k], q }));
export const yearPeriod = (fy: number): Period => ({ key: 'fy', label: fyLabel(fy), months: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], year: true });

/** The month of the year today is in (in this FY), and the quarter. */
export let TODAY_MONTH = dateMonth(TODAY);
export let TODAY_Q = Math.floor(TODAY_MONTH.i / 3);
/** The Dashboards page sets Setup's start month (1–12) before drawing; every year, quarter and month follows it. */
export function setFyStart(month1to12: number) {
  const m = Math.min(11, Math.max(0, (month1to12 || 4) - 1));
  if (m === FY_START) return;
  FY_START = m;
  THIS_FY = fyOfDate(Number(TODAY.slice(0, 4)), Number(TODAY.slice(5, 7)) - 1);
  FYS = [THIS_FY - 1, THIS_FY, THIS_FY + 1];
  TODAY_MONTH = dateMonth(TODAY);
  TODAY_Q = Math.floor(TODAY_MONTH.i / 3);
}
/** A period in progress: some of its courses haven't started yet (a later month, or this one). */
export const inProgress = (fy: number, p: Period) => fy > TODAY_MONTH.fy || (fy === TODAY_MONTH.fy && Math.max(...p.months) >= TODAY_MONTH.i);

/** The applications whose course starts in the period. */
export const inPeriod = (apps: DashApp[], fy: number, p: Period) =>
  apps.filter((a) => {
    const fm = intakeMonth(a.intake);
    return fm.fy === fy && p.months.includes(fm.i);
  });
/** Months with an intake in the sample: a month with none has nothing to count ("—"). */
export const hasIntake = (apps: DashApp[], fy: number, p: Period) => inPeriod(apps, fy, p).length > 0;

/* ---------- Counting ---------- */

export const students = (apps: DashApp[]) => new Set(apps.map((a) => a.studentId)).size;
export const enrolledOf = (apps: DashApp[]) => apps.filter((a) => a.step === 10);
export const refusedOf = (apps: DashApp[]) => apps.filter((a) => a.closed === 'Visa refused');
export const grantedOf = (apps: DashApp[]) => apps.filter((a) => a.visa);

/** The day `n` months before `iso` (ISO). */
export const monthsBefore = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - n);
  return d.toISOString().slice(0, 10);
};
/** The applications a forecast learns from: those that finished (enrolled or closed) in the `months` to `asOf`. */
export const learnedFrom = (all: DashApp[], months: number, asOf: string) => {
  const from = monthsBefore(asOf, months);
  return all.filter((a) => !!a.finished && a.finished > from && a.finished <= asOf);
};
/**
 * Jovial, 15 Dec: one conversion rule for every forecast (Leadership, Potential to earn). Each step's conversion: of the
 * applications that finished (enrolled or closed) in the last N months (Dashboard settings' "Forecast learns from")
 * and reached the step, the share that reached `to` (Student enrolled, unless a page counts another step). From every
 * application, not the filtered ones, so a filter doesn't make it jump.
 */
export function stepConversion(all: DashApp[], months: number, asOf: string, to = STEPS.length - 1): number[] {
  const done = learnedFrom(all, months, asOf);
  return STEPS.map((_, s) => {
    if (s >= to) return 1;
    const reached = done.filter((a) => a.step >= s);
    return reached.length ? reached.filter((a) => a.step >= to).length / reached.length : 0;
  });
}
/** Expected enrolments (unique students): the enrolled, plus each live application's step conversion. */
export const forecastOf = (apps: DashApp[], conv: number[]) => {
  const done = new Set(enrolledOf(apps).map((a) => a.studentId));
  const best = new Map<string, number>();
  apps.forEach((a) => {
    if (a.closed || a.step === 10 || done.has(a.studentId)) return;
    best.set(a.studentId, Math.max(best.get(a.studentId) ?? 0, conv[a.step]));
  });
  return done.size + [...best.values()].reduce((t, x) => t + x, 0);
};

/* ---------- Universities: plan rates, priority countries, institution partners ---------- */

/** What GSP expects an enrolment to earn, in AUD (14 Dec): what the university's paid course commission came to per
 * student, from the platform's commission lines; a university with none paid yet, the average of those that have. */
export const planRate = (uni: string) => dashSource().planRate(uni);
/** Each university's priority countries, from its Territory (the catalogue). */
export const priorityOf = (uni: string): string[] => UNIVERSITIES.find((u) => u.name === uni)?.priorityFor ?? [];
/** 14 Dec: an application to a university that lists the student's country as a priority (kept on the application). */
export const isPriority = (a: DashApp) => a.priority;

/** The institution partners (the IP team's records). */
// 15 Dec: read as functions, not a Proxy over an empty array: a Proxy without a `has` trap made map and filter skip
// every record (the IP team's table showed one row of 0s, and no dormant RP was counted)
export const partnersOf = (): InstitutionPartner[] => dashSource().partners;
/** The partner a university comes through (14 Dec: the platform's universities and their institution partners). */
export const ipOf = (uni: string) => dashSource().ipOf(uni);

/* ---------- RPs: where each recruits; registered RPs with no applications ---------- */

/** An RP's home region: where most of its students are from; an RP recruiting everywhere is registered in one region (sample). */
export function homeRegions(all: DashApp[]): Map<string, string> {
  const regions = [...new Set(all.map((a) => a.region))].sort();
  const by = new Map<string, Map<string, number>>();
  all.forEach((a) => {
    const m = by.get(a.rp) ?? new Map<string, number>();
    m.set(a.region, (m.get(a.region) ?? 0) + 1);
    by.set(a.rp, m);
  });
  const home = new Map<string, string>();
  by.forEach((m, rp) => {
    const [top, n] = [...m.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0];
    const all = [...m.values()].reduce((t, x) => t + x, 0);
    void n; void all; void regions;
    home.set(rp, top);
  });
  return home;
}
/**
 * Jovial, 15 Dec: the registered RPs: RP records whose status is in Dashboard settings' "Registered RP statuses", each
 * with its sales region (where most of its students are from, else its record's).
 */
export function registeredRps(statuses: string[], home: Map<string, string>): { name: string; region: string }[] {
  const on = new Set(statuses);
  return dashSource()
    .rep.rps.filter((r) => on.has(r.status))
    .map((r) => ({ name: r.name, region: home.get(r.name) ?? r.region }));
}
export const sourceCountryOf = (region: string) => dashSource().rep.regions.find((r) => r.name === region)?.countries[0] ?? region;

/* ---------- Target versions (Targets page; a sample until it's built) ---------- */

export type Level = 'company' | 'region' | 'bdm' | 'rp' | 'destination' | 'university' | 'ip';
export const LEVELS: { key: Level; label: string; plural: string; head: string }[] = [
  { key: 'company', label: 'Company', plural: 'company', head: 'Company' },
  { key: 'region', label: 'Sales region', plural: 'sales regions', head: 'Sales region' },
  { key: 'bdm', label: 'BDM', plural: 'BDMs', head: 'Application BDM' },
  { key: 'rp', label: 'RP', plural: 'RPs', head: 'RP' },
  { key: 'destination', label: 'Destination', plural: 'destinations', head: 'Destination' },
  { key: 'university', label: 'University', plural: 'universities', head: 'University' },
  { key: 'ip', label: 'IP', plural: 'IPs', head: 'Institution partner' },
];
/** Revenue is planned only at these levels (guide, 9 Dec). */
export const HAS_REVENUE: Level[] = ['company', 'region', 'destination', 'university', 'ip'];
/** Set by the quarter, not the month: a monthly view shows it in the quarter's first month, never split. */
export const BY_QUARTER: Level[] = ['bdm', 'rp', 'ip'];
export const COMPANY = 'Global Study Partners';
export const keyOf = (level: Level, a: DashApp) =>
  level === 'company' ? COMPANY : level === 'region' ? a.region : level === 'bdm' ? a.bdm : level === 'rp' ? a.rp : level === 'destination' ? a.destination : level === 'university' ? a.university : ipOf(a.university);


/** Revenue, in AUD at the plan's rates: enrolled students (invoiced or paid), and what the live ones are expected to add. */
export function revenueOf(apps: DashApp[], conv: number[]) {
  const enrolled = new Map<string, DashApp>();
  enrolledOf(apps).forEach((a) => enrolled.set(a.studentId, a));
  const actual = [...enrolled.values()].reduce((t, a) => t + planRate(a.university), 0);
  const best = new Map<string, number>();
  apps.forEach((a) => {
    if (a.closed || a.step === 10 || enrolled.has(a.studentId)) return;
    best.set(a.studentId, Math.max(best.get(a.studentId) ?? 0, conv[a.step] * planRate(a.university)));
  });
  return { actual, expected: [...best.values()].reduce((t, x) => t + x, 0) };
}

/** Monday of the week a day is in. */
export const weekOf = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};
export const shortDay = (iso: string) => `${Number(iso.slice(8, 10))} ${MON[Number(iso.slice(5, 7)) - 1]}`;
