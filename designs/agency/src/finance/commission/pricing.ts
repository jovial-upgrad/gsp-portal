/**
 * Pricing rules for the University → GSP side (Jovial, 10 Nov: parity with the Commissions Sandbox Finance signed off),
 * ported from the sandbox engine (ref-ours, branch sandbox-tier-split, src/finance/engine.ts) to the prototype's records:
 * how the university pays (year, semester, trimester, term, per unit, on each fee payment), how long it's chargeable,
 * the trigger date of each study period (with the fallback weeks when the application holds none), the most specific
 * rate row, university promotions, tiers (the university's own and its group's, per source country, by level,
 * retrospective or not), the Tier bonus line above the base rate, the first-year cap, band bonuses and bonus schemes.
 * Pure functions: engine.ts calls them and turns what they give into lines.
 */
import type { AddlKind, Band, BonusScheme, Cond, CountryBy, Enrolment, RateRow, Settings, Step, TermsBody, UniCountedPer, UniGroup } from './model';
import { CHARGE_UNITS, PAY_UNITS, TRIGGERS, dayText, money, netOff, pct, roundMoney } from './model';
import type { Level } from './model';

/* ---------- dates ---------- */

const ms = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
const isoOf = (t: number) => new Date(t).toISOString().slice(0, 10);
export const plusDays = (d: string, n: number) => (d ? isoOf(ms(d) + n * 86_400_000) : '');
const daysIn = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
export function plusMonths(d: string, n: number) {
  if (!d) return '';
  const y = Number(d.slice(0, 4)), m0 = Number(d.slice(5, 7)) - 1, day = Number(d.slice(8, 10));
  const whole = Math.floor(n);
  const t = new Date(Date.UTC(y, m0 + whole, 1));
  t.setUTCDate(Math.min(day, daysIn(t.getUTCFullYear(), t.getUTCMonth())));
  const out = isoOf(t.getTime());
  return n === whole ? out : plusDays(out, Math.round((n - whole) * 30.4));
}
/**
 * Jovial, 17 Dec: a part year is pro-rated by whole months, never by days: the months from the course start to the day
 * after Course ends, to the nearest whole month (1 Jul to 31 Dec is 6 months).
 */
export const wholeMonths = (a: string, b: string) => Math.max(0, Math.round(monthsBetween(a, plusDays(b, 1))));
const monthsBetween = (a: string, b: string) => {
  const x = new Date(ms(a)), y = new Date(ms(b));
  return (y.getUTCFullYear() - x.getUTCFullYear()) * 12 + (y.getUTCMonth() - x.getUTCMonth()) + (y.getUTCDate() - x.getUTCDate()) / 31;
};
/** Jovial, 17 Dec: what Net tuition takes off, in the Amount sum: "the scholarship 2,000 and the material fee 480". */
const netOffNums = (f: { scholarship?: number | null; material?: number | null }) =>
  [f.scholarship ? `the scholarship ${f.scholarship.toLocaleString('en-GB')}` : '', f.material ? `the material fee ${f.material.toLocaleString('en-GB')}` : ''].filter(Boolean).join(' and ');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthName = (ym: string) => `${MON[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const lc = (s?: string) => String(s ?? '').trim().toLowerCase().replace(/[’']/g, "'");

/* ---------- counting windows: by the intake start, never the census or payment date ---------- */

/** The window a day falls in, for a count by calendar, academic or financial year, or intake. */
export function windowKey(per: UniCountedPer, d: string, yearStart: number, fyStart: number, intake?: string) {
  if (!d) return '';
  const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7));
  if (per === 'Intake') return `Intake ${intake ?? monthName(d.slice(0, 7))}`;
  const start = per === 'Financial year' ? fyStart : per === 'Academic year' ? yearStart || 1 : 1;
  if (start === 1) return `${per === 'Calendar year' ? 'CY' : per === 'Financial year' ? 'FY' : 'AY'} ${y}`;
  const from = m >= start ? y : y - 1;
  return `${per === 'Financial year' ? 'FY' : 'AY'} ${from}–${String((from + 1) % 100).padStart(2, '0')}`;
}
/** The last day of the window a day falls in ('' for an intake: it ends with its last trigger date). */
export function windowEnd(per: UniCountedPer, d: string, yearStart: number, fyStart: number) {
  if (!d || per === 'Intake') return '';
  const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7));
  const start = per === 'Financial year' ? fyStart : per === 'Academic year' ? yearStart || 1 : 1;
  const from = m >= start ? y : y - 1;
  return plusDays(plusMonths(`${from}-${String(start).padStart(2, '0')}-01`, 12), -1);
}
export const windowWords = (per: UniCountedPer, yearStart: number) =>
  per === 'Academic year' ? `academic year starting ${MON[(yearStart || 1) - 1]}` : per.toLowerCase();

/* ---------- regions and conditions ---------- */

/** Does `want` (a country, or a region group from Settings) cover the student's country? */
export function regionCovers(S: Pick<Settings, 'regionGroups'>, want: string, country?: string) {
  if (!want) return true;
  if (lc(want) === lc(country)) return true;
  const g = Object.entries(S.regionGroups ?? {}).find(([k]) => lc(k) === lc(want))?.[1];
  return !!g?.some((c) => lc(c) === lc(country));
}
/** A study period spec: 2, 3+ or 1-2. */
export function periodCovers(spec: string | undefined, k: number) {
  if (spec == null || spec === '') return true;
  const s = String(spec).trim();
  let m = /^(\d+)\+$/.exec(s);
  if (m) return k >= +m[1];
  m = /^(\d+)\s*[-–]\s*(\d+)$/.exec(s);
  if (m) return k >= +m[1] && k <= +m[2];
  return Number(s) === k;
}
/** The student a rule is tested against. */
export type Who = { level: Level; course: string; campus?: string; nationality?: string; /** Where the student lives now. */ country?: string; start: string; /** The course's study mode (Jovial with Suman, 15 Dec); Pathway is a study mode. */ mode?: string; /** Jovial, 18 Dec: the course's study area, the application's student type, the course's months and the destination country (onshore). */ area?: string; studentType?: string; months?: number; dest?: string };
/** A course's type from its level (Jovial, 2 Dec, A12): Settings' pathway levels are pathways, the rest direct entry. */
/** A destination's country name, as the student's country is written (UK is the United Kingdom). */
const DEST_COUNTRY: Record<string, string> = { UK: 'United Kingdom', USA: 'United States' };
/** Why a condition doesn't cover the student (empty: it does). Matched on the intake start, not the enrolment or census date. */
export function condTest(c: Cond | undefined, w: Who, S: Pick<Settings, 'regionGroups'>): string[] {
  if (!c) return [];
  const why: string[] = [];
  const d = w.start;
  if (c.from && d < c.from) why.push(`intake ${dayText(d)} is before ${dayText(c.from)}`);
  if (c.to && d > c.to) why.push(`intake ${dayText(d)} is after ${dayText(c.to)}`);
  if (c.intakes?.length && !c.intakes.includes(d.slice(0, 7))) why.push(`intakes ${c.intakes.map(monthName).join(', ')} only; this is ${monthName(d.slice(0, 7))}`);
  if (c.regions?.length && !c.regions.some((r) => regionCovers(S, r, w.nationality))) why.push(`students from ${c.regions.join(', ')} only; this student is from ${w.nationality || 'an unknown country'}`);
  if (c.countries?.length && !c.countries.some((r) => lc(r) === lc(w.country))) why.push(`students living in ${c.countries.join(', ')} only; this student lives in ${w.country || 'an unknown country'}`);
  if (c.courses?.length && !c.courses.some((x) => lc(x) === lc(w.course))) why.push(`courses ${c.courses.join(', ')} only; this is ${w.course}`);
  if (c.levels?.length && !c.levels.includes(w.level)) why.push(`levels ${c.levels.join(', ')} only; this is ${w.level}`);
  if (c.notLevels?.length && c.notLevels.includes(w.level)) why.push(`every level except ${c.notLevels.join(', ')}; this is ${w.level}`);
  // a condition saved before 15 Dec as a course type reads the study mode: Pathway is the study mode, Direct entry any other
  const typeOf = w.mode === 'Pathway' ? 'Pathway' : 'Direct entry';
  if (c.courseTypes?.length && !c.courseTypes.includes(typeOf)) why.push(`${c.courseTypes.join(', ').toLowerCase()} courses only; this is ${typeOf.toLowerCase()}`);
  if (c.campuses?.length && !c.campuses.some((x) => lc(x) === lc(w.campus))) why.push(`campuses ${c.campuses.join(', ')} only; this is ${w.campus || 'not given'}`);
  if (c.modes?.length && !c.modes.includes(w.mode ?? '')) why.push(`${c.modes.join(', ').toLowerCase()} courses only; this is ${(w.mode || 'not given').toLowerCase()}`);
  // Jovial, 18 Dec: study area, student type, onshore and course length
  if (c.areas?.length && !c.areas.some((x) => lc(x) === lc(w.area))) why.push(`study areas ${c.areas.join(', ')} only; this is ${w.area || 'not given'}`);
  if (c.studentTypes?.length && !c.studentTypes.some((x) => lc(x) === lc(w.studentType))) why.push(`${c.studentTypes.join(', ').toLowerCase()} students only; this student is ${w.studentType ? w.studentType.toLowerCase() : 'not given a type'}`);
  if (c.onshore && (!w.country || !w.dest || lc(w.country) !== lc(DEST_COUNTRY[w.dest] ?? w.dest))) why.push(`onshore students only; this student lives in ${w.country || 'an unknown country'} and studies in ${w.dest || 'an unknown country'}`);
  if (c.minMonths && !((w.months ?? 0) >= c.minMonths)) why.push(`courses of ${c.minMonths} months or longer only; this one is ${w.months ?? 'of unknown length'}${w.months != null ? ' months' : ''}`);
  return why;
}

/* ---------- rate rows: the most specific match wins ---------- */

export type Row = RateRow & { src: 'level' | 'row'; idx: number };
/** A row's countries or region groups: the list, or the old single one. */
export const rowRegions = (x: RateRow) => (x.regions?.length ? x.regions : x.region ? [x.region] : []);
type RowKey = 'level' | 'course' | 'campus' | 'regions' | 'countries' | 'intakes' | 'modes' | 'period';
const rowKeys = (x: RateRow): RowKey[] =>
  (['level', 'course', 'campus', 'regions', 'countries', 'intakes', 'modes', 'period'] as const).filter((k) => (k === 'regions' ? rowRegions(x).length > 0 : k === 'countries' ? !!x.countries?.length : k === 'intakes' ? !!x.intakes?.length : k === 'modes' ? !!x.modes?.length : x[k] != null && x[k] !== ''));
export function rateRows(t: Pick<TermsBody, 'rates' | 'fixed' | 'rateRows'>): Row[] {
  const rows: Row[] = [];
  Object.entries(t.rates ?? {}).forEach(([L, v]) => v != null && rows.push({ src: 'level', level: L as Level, pct: Number(v), amt: null, idx: 0 }));
  Object.entries(t.fixed ?? {}).forEach(([L, v]) => v != null && rows.push({ src: 'level', level: L as Level, pct: null, amt: Number(v), idx: 0 }));
  (t.rateRows ?? []).forEach((x, i) => rows.push({ ...x, src: 'row', idx: i + 1 }));
  return rows;
}
export function rowLabel(x: Row, cur: string) {
  const keys = rowKeys(x).map((k) => (k === 'period' ? `study period ${x.period}` : k === 'regions' ? `students of ${rowRegions(x).join(', ')} nationality` : k === 'countries' ? `students living in ${x.countries!.join(', ')}` : k === 'intakes' ? `intakes ${x.intakes!.map(monthName).join(', ')}` : k === 'campus' ? `${x.campus} campus` : k === 'modes' ? `${x.modes!.join(', ').toLowerCase()} courses` : String(x[k])));
  const tiers = x.bands?.length ? `, tiers ${x.bands.map((b) => `${b.from}${b.to == null ? '+' : `–${b.to}`}: ${bandValue(b, cur)}`).join(', ')}` : '';
  return `${x.src === 'level' ? 'Rates by level' : `Exception ${x.idx}`}: ${keys.join(' · ') || 'any course'} → ${x.amt != null ? `${money(x.amt, cur)} fixed` : pct(x.pct ?? 0)}${tiers}`;
}
function rowTest(x: Row, w: Who, k: number, S: Pick<Settings, 'regionGroups'>) {
  const why: string[] = [];
  if (x.level && x.level !== w.level) why.push(`level ${x.level}, the student’s is ${w.level}`);
  if (x.course && lc(x.course) !== lc(w.course)) why.push(`course “${x.course}”, the student’s is “${w.course}”`);
  if (x.campus && lc(x.campus) !== lc(w.campus)) why.push(`campus ${x.campus}, the student’s is ${w.campus || 'not given'}`);
  const regs = rowRegions(x);
  if (regs.length && !regs.some((r) => regionCovers(S, r, w.nationality))) why.push(`students from ${regs.join(', ')}; this student is from ${w.nationality || 'an unknown country'}`);
  if (x.countries?.length && !x.countries.some((r) => lc(r) === lc(w.country))) why.push(`students living in ${x.countries.join(', ')}; this student lives in ${w.country || 'an unknown country'}`);
  if (x.intakes?.length && !x.intakes.includes(w.start.slice(0, 7))) why.push(`intakes ${x.intakes.map(monthName).join(', ')}; this is ${monthName(w.start.slice(0, 7))}`);
  if (x.modes?.length && !x.modes.includes(w.mode ?? '')) why.push(`${x.modes.join(', ').toLowerCase()} courses; this is ${(w.mode || 'not given').toLowerCase()}`);
  if (x.period && !periodCovers(x.period, k)) why.push(`study period ${x.period}, this is period ${k}`);
  // Jovial, 18 Dec: an exception's added conditions
  if (x.cond) why.push(...condTest(x.cond, w, S));
  return why;
}
/** How many conditions an exception adds (each makes it more specific). */
const condCount = (c?: Cond) => Object.values(c ?? {}).filter((v) => (Array.isArray(v) ? v.length : v != null && v !== false && v !== '')).length;
/** The rate for a study period: the most specific matching row (the rates by level are the fallback); equal rows: the highest rate wins (Jovial, 17 Nov). */
export function pickRate(t: Pick<TermsBody, 'rates' | 'fixed' | 'rateRows'>, w: Who, k: number, S: Pick<Settings, 'regionGroups'>) {
  const ok: Row[] = [], no: { x: Row; why: string[] }[] = [];
  rateRows(t).forEach((x) => {
    const why = rowTest(x, w, k, S);
    if (why.length) no.push({ x, why });
    else ok.push(x);
  });
  const weight = (x: Row) => rowKeys(x).length + condCount(x.cond) + (x.src === 'row' ? 0.5 : 0);
  ok.sort((p, q) => weight(q) - weight(p) || (q.pct ?? q.amt ?? 0) - (p.pct ?? p.amt ?? 0) || p.idx - q.idx);
  const best = ok[0] ?? null;
  const tie = !!(best && ok[1] && best.src === 'row' && ok[1].src === 'row' && rowKeys(ok[1]).length === rowKeys(best).length);
  return { best, ok, no, tie };
}
/** A row saved with a ":" or "=" inside a value matches nobody (Jovial, 10 Nov): flagged. */
export const unreadableRows = (t: Pick<TermsBody, 'rates' | 'fixed' | 'rateRows'>) => rateRows(t).filter((x) => x.src === 'row' && rowKeys(x).some((k) => /[:=]/.test(String(k === 'regions' ? rowRegions(x).join(' ') : x[k] ?? ''))));
/** Does a rate row cover the student (its level, course, campus, countries and intakes; the study period aside)? */
export const rowCovers = (x: RateRow, w: Who, S: Pick<Settings, 'regionGroups'>) => !rowTest({ ...x, period: undefined, src: 'row', idx: 0 }, w, 1, S).length;

/* ---------- study periods ---------- */

export type Period = {
  k: number;
  /** Year of the course (1 on) and the period in its year. */
  y: number;
  p: number;
  slot: string;
  label: string;
  /** The study period's first day (Jovial, 2 Dec: Invoice on's course start). */
  start: string;
  date: string;
  estimated: boolean;
  dateWhy: string;
  fee: number;
  feeWhy: string;
  frac: number;
  chargeWhy: string;
  estimateFee: boolean;
};
/**
 * The study periods the university pays on, each with its trigger date and fee, cut to the chargeable time. Missing
 * inputs come back in `missing` (units for a per-unit payer), and `warn` (credit points assumed).
 */
/** Months later, kept in the month: 31 Mar + 8 months is 30 Nov, never 1 Dec. */
export const keepMonth = (d: string, n: number) => {
  const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)) - 1, day = Number(d.slice(8, 10));
  const t = new Date(Date.UTC(y, m + Math.round(n), 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(day, last));
  return t.toISOString().slice(0, 10);
};
export function periodsOf(T: TermsBody, e: Enrolment, months: number, S: Pick<Settings, 'fallbackWeeks'>) {
  const f = e.fees!;
  const start = f.start;
  const fb = S.fallbackWeeks || 4;
  const pay = PAY_UNITS.find((x) => x.label === T.payUnit) ?? PAY_UNITS[0];
  const trig = TRIGGERS.find((x) => x.label === T.trigger) ?? TRIGGERS[0];
  // Jovial, 17 Dec: "the fees paid date on the application", never "the fees paid on on the application"
  const dateName = trig.date.toLowerCase().replace(/ on$/, ' date');
  const net = (gross: number) => (T.feeBasis === 'Tuition before scholarship' ? gross : gross - netOff(f));
  const out: Period[] = [];
  const missing: string[] = [];
  const warn: string[] = [];
  let stepMonths = 0;
  // a leave of absence on Key details (rule 3.11): no period runs inside it; the periods from it on move by its length
  // Jovial, 18 Dec: no leave of absence (a leave saved before is ignored)
  const lv = null as { from: string; to: string } | null;
  const leaveMonths = lv ? Math.max(1, Math.ceil(monthsBetween(lv.from, lv.to))) : 0;
  const afterLeave = (d: string) => !!lv && d >= lv.from;
  /** A study period's trigger date: the date the application holds, else the fallback (estimated). */
  const dateFor = (k: number, periodStart: string): { date: string; estimated: boolean; why: string } => {
    if (T.trigger === 'Withdrawal deadline') {
      const wk = T.triggerWeeks ?? fb;
      return { date: plusDays(periodStart, 7 * wk), estimated: false, why: `the withdrawal deadline: the period’s start ${dayText(periodStart)} + ${wk} weeks${T.triggerWeeks == null ? ' (Settings’ default)' : ''}` };
    }
    if (trig.field === 'confirmed' && k === 1) return { date: e.enrolled, estimated: false, why: `enrolment confirmed: the day it became Student enrolled, ${dayText(e.enrolled)}` };
    // Jovial, 18 Dec: a later study period has no confirmation of its own: its start (as Invoice on reads it)
    if (trig.field === 'confirmed' && k > 1 && !f.confirmed?.[k - 1]) return { date: periodStart, estimated: false, why: `enrolment confirmed for study period ${k}: there's no confirmation of its own, so its start, ${dayText(periodStart)}` };
    const held = f[trig.field]?.[k - 1];
    if (held) return { date: held, estimated: false, why: `the ${dateName} on the application, ${dayText(held)}` };
    // a later period with no census date of its own: study period 1's census date moved on by the months between them,
    // kept in the month (31 Mar + 5 months is 31 Aug, + 8 is 30 Nov: the sandbox's IP15), estimated
    const first = f[trig.field]?.[0];
    if (trig.field === 'census' && k > 1 && first && stepMonths) {
      // each period's place in its year: semesters 0 and 5 months in, trimesters 0, 4, 8, terms 0, 3, 6, 9 (the sandbox's)
      const per = Math.round(12 / stepMonths);
      const OFF: Record<number, number[]> = { 1: [0], 2: [0, 5], 3: [0, 4, 8], 4: [0, 3, 6, 9] };
      const y = Math.ceil(k / per), p = ((k - 1) % per) + 1;
      const months = 12 * (y - 1) + (OFF[per]?.[p - 1] ?? (p - 1) * stepMonths);
      const d = keepMonth(first, months);
      return { date: d, estimated: true, why: `no census date for study period ${k} on the application: study period 1’s ${dayText(first)} + ${months} months = ${dayText(d)} (estimated)` };
    }
    if (trig.field === 'census') return { date: plusDays(periodStart, 7 * fb), estimated: true, why: `no census date on the application: the period’s start ${dayText(periodStart)} + ${fb} weeks = ${dayText(plusDays(periodStart, 7 * fb))} (estimated)` };
    return { date: '', estimated: false, why: `waiting for the ${dateName} for study period ${k}` };
  };
  const dateHeld = (k: number) => !!f[trig.field]?.[k - 1];
  if (pay.per) {
    const per = pay.per;
    stepMonths = 12 / per;
    // Jovial, 16 Dec: the periods run from the course start to Course ends (the CoE's end date) when it's entered, else
    // for the course's own length; a last period the course ends inside is pro-rated by the months it covers
    // Jovial, 18 Dec: no Course ends: the course's own length (an end saved before is ignored)
    const len = months;
    const total = Math.max(1, Math.ceil((len / 12) * per - 1e-9));
    for (let k = 1; k <= total; k++) {
      const y = Math.ceil(k / per), p = ((k - 1) % per) + 1;
      const pStart0 = plusMonths(start, ((k - 1) * 12) / per);
      const moved = afterLeave(pStart0);
      const pStart = moved ? plusMonths(pStart0, leaveMonths) : pStart0;
      const d0 = dateFor(k, pStart);
      // a date the application doesn't hold moves with the leave too (one it holds is the university's own)
      const d = moved && d0.estimated && d0.date < plusMonths(pStart0, leaveMonths) && !dateHeld(k) ? { ...d0, date: plusMonths(d0.date, leaveMonths), why: `${d0.why}, moved ${leaveMonths} months by the leave of absence (${dayText(lv!.from)} to ${dayText(lv!.to)})` } : moved && d0.estimated ? { ...d0, why: `${d0.why}, after the leave of absence (${dayText(lv!.from)} to ${dayText(lv!.to)})` } : d0;
      const yearFee = f.yearFees?.[y - 1];
      const gross = yearFee != null ? yearFee : (f.tuition ?? 0);
      const part = Math.min(1, Math.max(0, (len - (k - 1) * (12 / per)) / (12 / per)));
      const inYear = Math.min(per, total - (y - 1) * per);
      // a year's fee entered for a year the course ends inside is that year's actual fee: shared by its periods, not pro-rated
      const actual = yearFee != null && y > 1 && len - (y - 1) * 12 < 12 - 1e-9;
      const fee = actual ? roundMoney(net(gross) / inYear) : roundMoney((net(gross) / per) * (part < 1 - 1e-9 ? part : 1));
      const proRated = !actual && part < 1 - 1e-9;
      const estimateFee = y > 1 && yearFee == null;
      const feeWhy = `${y === 1 ? 'the tuition fee a year' : yearFee != null ? `year ${y}’s fee` : `no fee for year ${y} on the application, so the first year’s (an estimate until Admissions adds it)`} ${gross.toLocaleString('en-GB')}` + (proRated ? `, pro-rated by whole months: the course ends ${Math.round(part * (12 / per) * 10) / 10} of its ${12 / per} months into this ${pay.one.toLowerCase()}` : '') + (T.feeBasis !== 'Tuition before scholarship' && netOff(f) ? ` less ${netOffNums(f)}` : '') + (per > 1 ? `, ÷ ${per}` : '');
      out.push({ k, y, p, slot: `p${k}`, label: per === 1 ? `Year ${y}` : `${pay.one} ${k}${per > 1 ? ` (year ${y}, ${pay.one.toLowerCase()} ${p})` : ''}`, start: pStart, date: d.date, estimated: d.estimated, dateWhy: d.why, fee, feeWhy, frac: 1, chargeWhy: '', estimateFee });
    }
  }
  // how long it's chargeable (IP14)
  const ch = T.charge ?? { unit: 'Years', n: 1 };
  const chMonths = CHARGE_UNITS.find((x) => x.label === ch.unit)?.months ?? 0;
  let left: number | null = ch.unit === 'Fees up to' ? ch.n ?? null : null;
  out.forEach((q) => {
    if (ch.unit === 'Whole course') q.chargeWhy = 'chargeable for the whole course';
    else if (ch.unit === 'Fees up to') {
      if (left == null) q.chargeWhy = 'every fee payment is chargeable';
      else {
        const take = Math.max(0, Math.min(q.fee, left));
        q.chargeWhy = take >= q.fee ? `within the first ${(ch.n ?? 0).toLocaleString('en-GB')} of fees` : take > 0 ? `only ${take.toLocaleString('en-GB')} of it is within the first ${(ch.n ?? 0).toLocaleString('en-GB')} of fees` : `beyond the first ${(ch.n ?? 0).toLocaleString('en-GB')} of fees`;
        q.fee = roundMoney(take);
        q.frac = take > 0 ? 1 : 0;
        left = roundMoney(left - take);
      }
    } else {
      const L = (ch.n ?? 1) * chMonths;
      if (pay.per) {
        const s = ((q.k - 1) * 12) / pay.per, e2 = (q.k * 12) / pay.per;
        q.frac = Math.max(0, Math.min(1, (L - s) / (e2 - s)));
      } else q.frac = monthsBetween(start, q.date) < L ? 1 : 0;
      const words = `${ch.n} ${ch.unit.toLowerCase().replace(/s$/, '')}${ch.n === 1 ? '' : 's'}`;
      q.chargeWhy = q.frac === 1 ? `inside the chargeable time (${words})` : q.frac === 0 ? `after the chargeable time (${words})` : `${Math.round(q.frac * 100)}% of this period falls inside the chargeable time (${words})`;
    }
  });
  return { periods: out.filter((q) => q.frac > 0), dropped: out.filter((q) => q.frac <= 0).length, missing, warn, pay };
}

/* ---------- tiers ---------- */

export type TierSpec = { /** Jovial, 18 Dec: the students it counts, as conditions. */ cond?: Cond; who: 'university' | 'group'; name: string; members: string[]; bands: Band[]; countedPer: UniCountedPer; yearStart: number; retro: boolean; perCountry: boolean; /** Jovial, 15 Dec: per country by nationality (unset) or where the student lives now. */ countryBy?: CountryBy; levels: Level[]; bandBonuses: TermsBody['bandBonuses'] };
export const bandIndex = (bands: { from: number; to: number | null }[], n: number) => {
  let i = bands.findIndex((b) => n >= b.from && (b.to === null || n <= b.to));
  if (i < 0) i = n < (bands[0]?.from ?? 1) ? 0 : bands.length - 1;
  return i;
};
export const tierOfTerms = (T: TermsBody, uni: string, name: string): TierSpec | null =>
  T.bands?.length ? { cond: T.tierCond, who: 'university', name, members: [uni], bands: T.bands, countedPer: T.countedPer ?? 'Calendar year', yearStart: T.yearStart ?? 1, retro: !!T.tierRetro, perCountry: !!T.tierPerCountry, countryBy: T.tierCountryBy, levels: T.tierLevels ?? [], bandBonuses: T.bandBonuses ?? [] } : null;
export const tierOfGroup = (g: UniGroup): TierSpec | null =>
  g.bands?.length ? { cond: g.tierCond, who: 'group', name: g.name, members: g.members, bands: g.bands, countedPer: g.countedPer ?? 'Calendar year', yearStart: g.yearStart ?? 1, retro: !!g.tierRetro, perCountry: !!g.tierPerCountry, countryBy: g.tierCountryBy, levels: g.tierLevels ?? [], bandBonuses: g.bandBonuses ?? [] } : null;

/** A band's rate or amount, in words (Jovial, 2 Dec: a band pays a % or a fixed amount per student). */
export const bandValue = (b: Band, cur: string) => (b.amt != null ? `${money(b.amt, cur)} a student` : pct(b.pct));

/**
 * The day GSP can invoice a study period (Jovial, 2 Dec, A7): the terms' Invoice on date plus its weeks; '' when the terms
 * have no Invoice on (then it's the day it's earned) or the date isn't on the application yet.
 */
export function invoiceDay(T: Pick<TermsBody, 'invoiceOn' | 'invoiceWeeks'>, e: Pick<Enrolment, 'fees' | 'enrolled'>, q: Pick<Period, 'k' | 'start' | 'date'>, census: string, S: Pick<Settings, 'fallbackWeeks'>): { day: string; why: string } {
  if (!T.invoiceOn) return { day: '', why: '' };
  const f = e.fees;
  const wk = T.invoiceWeeks ?? 0;
  const base =
    T.invoiceOn === 'Census date'
      ? f?.census?.[q.k - 1] || census || plusDays(q.start, 7 * (S.fallbackWeeks || 4))
      : T.invoiceOn === 'Course start'
        ? q.start
        : T.invoiceOn === 'Enrolment confirmed'
          ? q.k === 1 ? e.enrolled : q.start
          : f?.paid?.[q.k - 1] ?? '';
  if (!base) return { day: '', why: `Invoiced once the ${T.invoiceOn.toLowerCase()} is on the application${wk ? `, plus ${wk} weeks` : ''}.` };
  const day = plusDays(base, 7 * wk);
  return { day, why: `Invoiced from the ${T.invoiceOn.toLowerCase()}, ${dayText(base)}${wk ? `, plus ${wk} week${wk === 1 ? '' : 's'}: ${dayText(day)}` : ''}.` };
}

/** The bonus a scheme or band gives: a fixed amount, or a % of the first-year fee. */
export const bonusAmount = (kind: AddlKind, value: number, fyFee: number) => (kind === '%' ? roundMoney((fyFee * value) / 100) : value);
export const bonusWindow = (B: BonusScheme, T: Pick<TermsBody, 'countedPer'>) => B.countedPer ?? T.countedPer ?? 'Calendar year';

/** Steps text helpers. */
export const step = (h: string, t: string): Step => ({ h, t });
export const pctOf = (fee: number, p: number, cur: string) => `${money(fee, cur)} × ${pct(p)} = ${money(roundMoney((fee * p) / 100, cur), cur)}`;
