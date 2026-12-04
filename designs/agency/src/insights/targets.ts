/**
 * Targets (Jovial, 18 Nov; reworked 3 Dec; rethought 3 Dec night as the PM, Finance and Leadership, v3): what the
 * business aims for, for the company and down two trees that add up to it (sales region › BDM › RP; destination ›
 * university, with IP as a group of universities), per month or quarter of course start, for three things:
 * **Applications**, **Enrolments** (unique students) and **Revenue** (one figure in AUD, at the version's own plan
 * rates). Admin uploads the business's table into a **draft**, changes it on screen, and **publishes** it from a day;
 * a published version never changes (a change is a new draft: Start a revision). Leadership compares with one
 * published version, picked once for every dashboard (the latest active one by default).
 *
 * Nothing here is shown as stored: every actual is worked out from the reporting records and the commission lines,
 * every target from the version's rows, every forecast from the live applications and each stage's conversion.
 */
import { DESTINATIONS, UNIVERSITIES } from '../data/courses';
import { CONFIRM_DOC, primaryOf } from '../data/applications';
import type { Queue, Region, User } from '../admin/data/config';
import { peopleOf, queueTree } from '../admin/data/config';
import type { Reporting, RepApp } from './data';
import { fyMonths, isLive, milestoneOf, msOf, reachedAt, uniOf, type InsightSettings } from './metrics';

/* ---------- levels, metrics, kinds ---------- */
/**
 * Who a target is for. Company is the business's own target; BDM is the application BDM. Jovial, 3 Dec: RP (GSP's
 * own view of a partner; never shown to the RP) and IP (for revenue and bonus tiers) join them.
 */
export const TARGET_LEVELS = ['Company', 'Sales region', 'BDM', 'RP', 'Destination', 'University', 'IP'] as const;
export type TargetLevel = (typeof TARGET_LEVELS)[number];
/** The base currency every revenue target and actual is in (the portal's own, as Leadership's money). */
export const BASE_CURRENCY = 'AUD';
/** What a target counts (v3, 3 Dec): applications and enrolments (milestones of the dashboards, by key) and revenue. */
export const REVENUE = 'revenue';
export const TARGET_METRICS: { col: string; key: string }[] = [
  { col: 'Applications', key: 'received' },
  { col: 'Enrolments', key: 'enrolled' },
  { col: `Revenue (${BASE_CURRENCY})`, key: REVENUE },
];
/** The student counts among them (not revenue). */
export const COUNT_METRICS = TARGET_METRICS.filter((m) => m.key !== REVENUE);
/**
 * Columns a file from before v3 may still have (3 Dec): the middle stages are no longer targets (their conversion stays
 * on the dashboards). A file with them uploads; the columns are ignored and the upload says so.
 */
export const RETIRED_COLS = ['Submitted', 'Offers', 'Deposits', CONFIRM_DOC, 'CoE/CAS'];
export const isRevenue = (key: string) => key === REVENUE;
export const metricName = (key: string) => TARGET_METRICS.find((m) => m.key === key)?.col ?? key;
/**
 * The levels revenue can be counted for: the commission lines carry the sales region and the university (and so its
 * destination and IP), not the application BDM, and they name the portal's own RPs, not the reporting set's.
 */
export const REVENUE_LEVELS: readonly TargetLevel[] = ['Company', 'Sales region', 'Destination', 'University', 'IP'];
/** What a version is (Jovial, 3 Dec): the plan (AOP) or a revision of it. */
export const VERSION_KINDS = ['AOP', 'Revision'] as const;
export type VersionKind = (typeof VERSION_KINDS)[number];
/** v3: a version is a draft (changed freely, compared with nowhere) until it's published from a day; then it's fixed. */
export const VERSION_STATUSES = ['Draft', 'Published'] as const;
export type VersionStatus = (typeof VERSION_STATUSES)[number];
/**
 * Jovial, 3 Dec (answers): a version can be ticked **Projection** (a country manager's projection), on upload or later
 * on the version. A projection is never the default: the dashboards compare with it only when it's picked, and the
 * version picker marks it.
 */
export const PROJECTION = 'Projection';
export const kindText = (v: Pick<TargetVersion, 'kind' | 'projection'>) => (v.projection ? `${v.kind}, ${PROJECTION.toLowerCase()}` : v.kind);
/** The financial year's quarters (April to March), as the business names them. */
export const QUARTERS: [string, number[]][] = [
  ['AMJ', [4, 5, 6]],
  ['JAS', [7, 8, 9]],
  ['OND', [10, 11, 12]],
  ['JFM', [1, 2, 3]],
];

export type TargetRow = { level: TargetLevel; name: string; period: string; months: string[]; values: Record<string, number> };
/** Plan rates: how many AUD one unit of each currency is worth, for this version's revenue (v3). */
export type Rates = Record<string, number>;
/**
 * A version (v3): a **draft** until published, then in use from `from` and never changed. `rates`: its plan rates,
 * filled from Admin › Currency exchange when it's made, changed only while it's a draft. `base`: the version it was
 * made from.
 */
export type TargetVersion = {
  id: string;
  name: string;
  kind: VersionKind;
  projection?: boolean;
  status: VersionStatus;
  /** Published: the day it's in use from. A draft has none yet. */
  from: string;
  by: string;
  at: string;
  published?: { by: string; at: string };
  base?: string;
  rates: Rates;
  rows: TargetRow[];
};
/**
 * One line of the dashboards' log (3 Dec: one log for Targets and Dashboard settings): who, when, what changed (old →
 * new). Targets' lines name the version; Settings' the setting.
 */
export type DashLog = {
  id: string;
  at: number;
  by: string;
  area: 'targets' | 'settings';
  what: 'upload' | 'edit' | 'version' | 'delete' | 'mark' | 'setting' | 'publish' | 'rate';
  versionId?: string;
  version?: string;
  level?: TargetLevel;
  name?: string;
  period?: string;
  /** The target's column, or the setting's name. */
  metric?: string;
  old?: number | string | null;
  new?: number | string | null;
  text: string;
};
export type TargetLog = DashLog;

export const isDraft = (v: Pick<TargetVersion, 'status'>) => v.status === 'Draft';
/** The published versions in effect order, latest first, then the drafts (newest first). */
export const byFrom = (vs: TargetVersion[]) => [...vs].sort((a, b) => Number(isDraft(a)) - Number(isDraft(b)) || b.from.localeCompare(a.from) || b.at.localeCompare(a.at));
/** The published versions, latest first: the ones a dashboard can compare with. */
export const published = (vs: TargetVersion[]) => byFrom(vs).filter((v) => !isDraft(v));
/** The latest active version: the published plan version (AOP or revision) with the latest start on or before today. */
export const latestActive = (vs: TargetVersion[], today: string) => published(vs).find((v) => !v.projection && v.from <= today);
/** The version a dashboard compares with: the published one picked, else the latest active. */
export const pickedVersion = (vs: TargetVersion[], pick: string | null, today: string) => (pick ? vs.find((v) => v.id === pick && !isDraft(v)) : undefined) ?? latestActive(vs, today);
export const dayText = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
/** Plan rates from Admin › Currency exchange (this week's): every currency the portal knows, to AUD. */
export const ratesFrom = (fx: { rows: { code: string; aud: number }[] }[]): Rates => Object.fromEntries((fx[0]?.rows ?? []).filter((r) => r.code !== BASE_CURRENCY).map((r) => [r.code, r.aud]));
/** An amount in AUD at the plan rates; null when the currency has no plan rate. */
export const toBase = (amount: number, currency: string, rates: Rates) => (currency === BASE_CURRENCY ? amount : rates[currency] ? amount * rates[currency] : null);

/* ---------- reading a file ---------- */
/** A period as the file gives it: a month (2027-02 or Feb 2027) or a quarter (OND 26, JFM'27). */
export function readPeriod(raw: string): { label: string; months: string[] } | null {
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})$/);
  if (m && +m[2] >= 1 && +m[2] <= 12) return { label: `${m[1]}-${m[2].padStart(2, '0')}`, months: [`${m[1]}-${m[2].padStart(2, '0')}`] };
  m = s.match(/^([A-Za-z]{3})[\s-]+(\d{4})$/);
  if (m) {
    const k = new Date(`${m[1]} 1, ${m[2]}`).getMonth();
    if (!isNaN(k)) return { label: `${m[2]}-${String(k + 1).padStart(2, '0')}`, months: [`${m[2]}-${String(k + 1).padStart(2, '0')}`] };
  }
  m = s.match(/^([A-Za-z]{3})\s*['’ ]?\s*(\d{2})$/);
  if (m) {
    const q = QUARTERS.find(([k]) => k === m![1].toUpperCase());
    if (q) {
      const yy = 2000 + +m[2];
      return { label: `${q[0]} '${m[2]}`, months: q[1].map((mo) => `${yy}-${String(mo).padStart(2, '0')}`) };
    }
  }
  return null;
}

/** One CSV line's cells (quoted cells may hold commas). */
const split = (l: string) => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g)!.map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"').trim()).slice(0, -1);

/** An RP as targets name it: its name and ID (RP names repeat). */
export const rpLabel = (rp: { id: string; name: string }) => `${rp.name} (${rp.id})`;

/** The names each level accepts, from the records: the reporting set, Admin's regions and queues, and the IPs. */
export function namesFor(d: Reporting, company: string, ips: string[] = []): Record<TargetLevel, string[]> {
  return {
    Company: [company],
    // the people in the sales regions' Recruitment queues (and the queues under them)
    BDM: [...new Set(d.regions.flatMap((r) => {
      const q = d.queues.find((x) => x.id === r.recruitment);
      return q ? peopleOf(q, d.queues).map((id) => d.users.find((u) => u.id === id)?.name ?? '') : [];
    }))].filter(Boolean),
    'Sales region': d.regions.map((r) => r.name),
    RP: d.rps.map(rpLabel),
    Destination: [...DESTINATIONS],
    University: UNIVERSITIES.map((u) => u.name),
    IP: [...new Set(ips.filter(Boolean))].sort((a, b) => a.localeCompare(b)),
  };
}
/** A name in a file, matched to the level's names: as written, or (RP) by its ID alone. */
const matchName = (level: TargetLevel, names: string[], raw: string) => {
  const v = raw.trim().toLowerCase();
  return names.find((x) => x.toLowerCase() === v) ?? (level === 'RP' && v ? names.find((x) => x.toLowerCase().endsWith(`(${v})`)) : undefined);
};
const levelWord = (l: TargetLevel) => (l === 'BDM' || l === 'RP' || l === 'IP' ? l : l.toLowerCase());

/** A line of a file: its row, why it's left out, or (`warning`) why part or all of it is ignored. */
export type ReadRow = { line: number; row?: TargetRow; error?: string; warning?: string };
/**
 * Reads a targets CSV: columns Level, Name, Period, then Applications, Enrolments and Revenue (AUD); found by their
 * headings, in any order; a target left out or empty has none. Each line is checked against the records. `retired`:
 * the columns of an older file that are no longer targets (ignored, v3).
 */
export function readTargets(text: string, names: Record<TargetLevel, string[]>): { rows: ReadRow[]; error?: string; retired?: string[] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], error: 'The file has no rows.' };
  const raw = split(lines[0]);
  const head = raw.map((h) => h.toLowerCase());
  const col = (w: string) => head.findIndex((h) => h === w.toLowerCase());
  const cLevel = col('Level'), cName = col('Name'), cPeriod = col('Period');
  if (cLevel < 0 || cName < 0 || cPeriod < 0) return { rows: [], error: 'The file needs Level, Name and Period columns.' };
  const cMetric = TARGET_METRICS.map((m) => [m, col(m.col)] as const).filter(([, i]) => i >= 0);
  const other = raw.find((h) => /^revenue\b/i.test(h) && h.toLowerCase() !== metricName(REVENUE).toLowerCase());
  if (other) return { rows: [], error: `“${other}”: revenue is one column, ${metricName(REVENUE)}, at the version’s plan rates. Add the currencies up in ${BASE_CURRENCY} first.` };
  if (!cMetric.length) return { rows: [], error: `The file needs at least one of: ${TARGET_METRICS.map((m) => m.col).join(', ')}.` };
  const retired = raw.filter((h) => RETIRED_COLS.some((r) => r.toLowerCase() === h.toLowerCase()));
  const seen = new Set<string>();
  const out = {
    retired,
    rows: lines.slice(1).map((l, i): ReadRow => {
      const c = split(l);
      const line = i + 2;
      const level = TARGET_LEVELS.find((x) => x.toLowerCase() === (c[cLevel] ?? '').toLowerCase());
      if (!level) return { line, error: `Level “${c[cLevel] ?? ''}” isn’t one of ${TARGET_LEVELS.join(', ')}.` };
      const name = matchName(level, names[level], c[cName] ?? '');
      if (!name) return { line, error: `No ${levelWord(level)} called “${c[cName] ?? ''}”.` };
      const p = readPeriod(c[cPeriod] ?? '');
      if (!p) return { line, error: `Period “${c[cPeriod] ?? ''}” can’t be read: use a month (2027-02) or a quarter (OND 26).` };
      const values: Record<string, number> = {};
      for (const [m, idx] of cMetric) {
        const v = (c[idx] ?? '').replace(/,/g, '');
        if (!v) continue;
        if (!/^\d+(\.\d+)?$/.test(v)) return { line, error: `${m.col} “${c[idx]}” isn’t a number.` };
        if (isRevenue(m.key) && !REVENUE_LEVELS.includes(level)) return { line, error: `Revenue isn’t counted per ${levelWord(level)}: the commission lines don’t carry it. Use ${REVENUE_LEVELS.join(', ')}.` };
        values[m.key] = +v;
      }
      if (!Object.keys(values).length) return { line };
      const k = `${level}|${name}|${p.label}`;
      if (seen.has(k)) return { line, error: `${name} has ${p.label} twice in the file.` };
      seen.add(k);
      return { line, row: { level, name, period: p.label, months: p.months, values } };
    }),
  };
  return { ...quarterWins(out), retired };
}
/**
 * Jovial, 3 Dec: a file with a quarter row and month rows for the same name and target: the quarter row is used, the
 * months' values for it are left out, and the upload says which lines (a month row with nothing left is left out whole).
 */
function quarterWins(out: { rows: ReadRow[]; error?: string }) {
  const quarters = out.rows.filter((r) => r.row && r.row.months.length > 1);
  return {
    ...out,
    rows: out.rows.map((r): ReadRow => {
      if (!r.row || r.row.months.length !== 1) return r;
      const row = r.row;
      const q = quarters.find((x) => x.row!.level === row.level && x.row!.name === row.name && x.row!.months.includes(row.months[0]));
      if (!q) return r;
      const over = Object.keys(row.values).filter((k) => q.row!.values[k] !== undefined);
      if (!over.length) return r;
      const values = Object.fromEntries(Object.entries(row.values).filter(([k]) => !over.includes(k)));
      const why = `${row.name}, ${row.period}: ${q.row!.period} (line ${q.line}) has a quarter target for ${over.map(metricName).join(', ')}, so it’s used and this month’s ${over.length === 1 ? 'value is' : 'values are'} ignored.`;
      return Object.keys(values).length ? { line: r.line, row: { ...row, values }, warning: why } : { line: r.line, warning: why };
    }),
  };
}
/**
 * The rows a target uses (3 Dec): for one name and target, a quarter row inside the months wins over the month rows of
 * that quarter (never both added).
 */
export function quarterFirst(rows: TargetRow[], key: string) {
  const qs = rows.filter((r) => r.months.length > 1 && r.values[key] !== undefined);
  return rows.filter((r) => r.months.length > 1 || !qs.some((q) => q.level === r.level && q.name === r.name && q.months.includes(r.months[0])));
}

const HEAD = ['Level', 'Name', 'Period', ...TARGET_METRICS.map((m) => m.col)];
/** The columns a template has for some levels: revenue only when any of them can have revenue (upload refuses it elsewhere). */
export const templateCols = (levels: readonly TargetLevel[]) => (levels.some((l) => REVENUE_LEVELS.includes(l)) ? TARGET_METRICS : COUNT_METRICS);
/** How the template's rows are cut (Jovial, 19 Nov: monthly targets too, e.g. for BDMs). */
export const TEMPLATE_GRAINS = ['Quarter', 'Month'] as const;
export type TemplateGrain = (typeof TEMPLATE_GRAINS)[number];
export const grainText = (g: TemplateGrain) => (g === 'Month' ? 'Monthly' : 'Quarterly');
/** A template's file name: the year, the level (or every level) and the period type. */
export const templateFile = (fy: number, level: TargetLevel | null, grain: TemplateGrain) => `targets-template-fy${String(fy).slice(2)}-${level ? level.toLowerCase().replace(/\W+/g, '-') : 'every-level'}-${grainText(grain).toLowerCase()}.csv`;
/** The periods of a financial year, by quarter or by month, as the file writes them. */
export const fyPeriods = (fy: number, fyStart: number, grain: TemplateGrain) =>
  grain === 'Month' ? fyMonths(fy, fyStart) : QUARTERS.map(([q, mm]) => `${q} ${String(mm[0] >= fyStart ? fy - 1 : fy).slice(2)}`);
/**
 * The file Admin downloads to fill in (Jovial, 18 Nov; 3 Dec: one per level and period type): every name the portal
 * knows at the level, one row per quarter (or month) of the financial year, the target columns empty; revenue (AUD)
 * only where the level can have revenue. Rows left empty are skipped on upload.
 */
export function templateRows(names?: Record<TargetLevel, string[]>, fy?: number, fyStart = 4, grain: TemplateGrain = 'Quarter', levels: readonly TargetLevel[] = TARGET_LEVELS) {
  const cols = templateCols(levels);
  const head = ['Level', 'Name', 'Period', ...cols.map((m) => m.col)];
  if (!names || !fy) return [head];
  const periods = fyPeriods(fy, fyStart, grain);
  return [head, ...levels.flatMap((lv) => names[lv].map((n) => [lv, n] as const)).flatMap(([lv, n]) => periods.map((p) => [lv, n, p, ...cols.map(() => '')]))];
}
/** A version as a CSV, to download or send round. */
export const versionRows = (v: TargetVersion) => [HEAD, ...v.rows.map((r) => [r.level, r.name, r.period, ...TARGET_METRICS.map((m) => r.values[m.key] ?? '')])];

/** A version's target for someone over some months (a quarter's, summed; a month's share of a quarter isn't guessed). */
export function targetFor(v: TargetVersion | undefined, level: TargetLevel, name: string, key: string, months?: string[]) {
  if (!v) return null;
  const rows = quarterFirst(v.rows.filter((r) => r.level === level && r.name === name && r.values[key] !== undefined && (!months || r.months.every((m) => months.includes(m)))), key);
  return rows.length ? rows.reduce((t, r) => t + r.values[key], 0) : null;
}

/* ---------- the period and the pace ---------- */
/**
 * The months a target covers on a dashboard (3 Dec): the intake filter's months, else the current financial year
 * (from the Dashboard settings' start month).
 */
export function periodOf(intake: string[], now: number, fyStart: number): { months: string[]; label: string } {
  if (intake.length) return { months: [...intake].sort(), label: intake.length === 1 ? monthWords(intake[0]) : `${intake.length} intakes` };
  const d = new Date(now);
  const fy = d.getMonth() + 1 >= fyStart ? d.getFullYear() + 1 : d.getFullYear();
  return { months: fyMonths(fy, fyStart), label: `FY${String(fy).slice(2)}` };
}
const monthWords = (k: string) => new Date(`${k}-01T12:00:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
/* ---------- actuals: unique students and revenue, by intake (course start) ---------- */
/** What names an application's entity at each level (the reporting record's own fields; the university's IP and RP's label). */
export type Keys = { company: string; rp: Map<string, string>; ip: Map<string, string>; dest: Map<string, string> };
export function keysOf(d: Reporting, company: string, unis: { id: string; ip?: string; country?: string }[], ipName: (id?: string) => string): Keys {
  return {
    company,
    rp: new Map(d.rps.map((r) => [r.id, rpLabel(r)])),
    ip: new Map(unis.map((u) => [u.id, ipName(u.ip)]).filter(([, n]) => !!n) as [string, string][]),
    dest: new Map(unis.map((u) => [u.id, u.country ?? ''])),
  };
}
export const entityOf = (k: Keys, level: TargetLevel, a: RepApp): string =>
  level === 'Company' ? k.company : level === 'Sales region' ? a.region : level === 'BDM' ? a.bdm : level === 'RP' ? k.rp.get(a.rp) ?? a.rp : level === 'Destination' ? a.dest : level === 'University' ? uniOf(a.uni) : k.ip.get(a.uni) ?? '';

const counted = new WeakMap<RepApp[], Map<string, RepApp[]>>();
/**
 * The applications a target counts (3 Dec): one per student. Of a student's applications that reached the milestone
 * (every one, for Applications), the primary one counts, as `primaryOf` picks it: their earliest, followed down its
 * deferral chain, so a deferral counts once, in the intake it continues in. That application's intake, region, BDM, RP,
 * university and IP place the student.
 */
export function countedApps(apps: RepApp[], s: InsightSettings, key: string): RepApp[] {
  let byKey = counted.get(apps);
  if (!byKey) counted.set(apps, (byKey = new Map()));
  const hit = byKey.get(key);
  if (hit) return hit;
  const m = key === 'received' ? null : msOf(s, key);
  const got = m ? apps.filter((a) => reachedAt(a, m.status) !== undefined) : apps;
  const by = new Map<string, RepApp[]>();
  got.forEach((a) => by.set(a.student, [...(by.get(a.student) ?? []), a]));
  const out: RepApp[] = [];
  by.forEach((l, sid) => {
    const id = primaryOf(l.map((a) => ({ id: a.id, studentId: a.student, created: a.created, deferredTo: a.deferredTo })), sid);
    const a = l.find((x) => x.id === id);
    if (a) out.push(a);
  });
  byKey.set(key, out);
  return out;
}

/**
 * A commission line as revenue counts it (v3, 3 Dec): the intake (course start) of the enrolment it's for, as Lav's
 * P&L and the rest of Leadership; its currency; who it's for; and whether it's **booked** (invoiced or paid, as
 * Leadership's money) or still **expected** (earned or forecast, not invoiced yet).
 */
export type RevLine = { month: string; currency: string; amount: number; region: string; uni: string; uniName: string; booked: boolean };
/** A commission line's intake ("Feb 2027") as a month key (2027-02). */
export const intakeKey = (x: string) => {
  if (/^\d{4}-\d{2}/.test(x)) return x.slice(0, 7);
  if (!/^[A-Za-z]{3,} \d{4}$/.test(x.trim())) return '';
  const d = new Date(`1 ${x}`);
  return isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
/**
 * Revenue lines: University → GSP lines that count toward something (not Not payable, not Credited), placed in their
 * enrolment's intake month; `booked` says which are invoiced or paid (the rule in money.ts).
 */
export function revenueLines<T extends { side: string; amount: number; currency: string; region: string; uni: string; uniName: string; intake: string; status: string; invoice?: string }>(txs: T[], counts: (t: T) => boolean, booked: (t: T) => boolean): RevLine[] {
  return txs
    .filter((t) => t.side === 'uni' && counts(t))
    .map((t) => ({ month: intakeKey(t.intake ?? ''), currency: t.currency, amount: t.amount, region: t.region, uni: t.uni, uniName: t.uniName, booked: booked(t) }))
    .filter((l) => /^\d{4}-\d{2}$/.test(l.month));
}
export const revEntity = (k: Keys, level: TargetLevel, l: RevLine): string | null =>
  level === 'Company' ? k.company : level === 'Sales region' ? l.region : level === 'Destination' ? k.dest.get(l.uni) ?? null : level === 'University' ? l.uniName : level === 'IP' ? k.ip.get(l.uni) ?? null : null;

/* ---------- the figures a dashboard shows ---------- */
/** Everything a dashboard needs to compare with targets: the version, the period, the forecast's rates, who may see what. */
export type TargetCtx = {
  v?: TargetVersion;
  months: string[];
  period: string;
  keys: Keys;
  s: InsightSettings;
  rev: RevLine[];
  /** Each stage's conversion to enrolment (the Country report's forecast rates). */
  conv: Map<string, number>;
  /** Plan rates when no version is picked: this week's (Admin › Currency exchange). */
  rates: Rates;
  scope: Scope | null;
};
/**
 * A figure: the students counted and the target; for enrolments, `forecast`, the students likely to enrol on top
 * (each student with a live application in the period, at their furthest stage's conversion). When the version's rows
 * for the entity cover only part of the period (an OND target in a financial year), the actual is that of the months
 * the rows cover, so a quarter's target is never compared with a year's students. `periods`: the rows' own periods.
 */
export type Figure = { actual: RepApp[]; target: number | null; hidden: boolean; months: string[]; periods?: string[]; forecast: number | null };
const rowsIn = (v: TargetVersion | undefined, level: TargetLevel, name: string, key: string, months: string[]) =>
  quarterFirst((v?.rows ?? []).filter((r) => r.level === level && r.name === name && r.values[key] !== undefined && r.months.every((m) => months.includes(m))), key);
/** Months as words: "Oct 2026 – Mar 2027" (first to last), or one month. */
export const rangeText = (months: string[]) => (months.length > 1 ? `${monthWords(months[0])} – ${monthWords(months[months.length - 1])}` : months.length ? monthWords(months[0]) : '');
/** How a figure names the part of the period it counts: its rows' periods (two at most), else the months' range. */
export const spanWords = (periods: string[], months: string[]) => (periods.length <= 2 ? periods : [rangeText([...months].sort())]);
/** The months a figure counts: those the target rows cover, else the whole period; and the rows' periods if fewer. */
function span(rows: TargetRow[], months: string[]) {
  const covered = months.filter((m) => rows.some((r) => r.months.includes(m)));
  return rows.length && covered.length < months.length ? { months: covered, periods: spanWords([...new Set(rows.map((r) => r.period))], covered) } : { months, periods: undefined };
}
/** Students likely to enrol on top of those enrolled: one per student, at their furthest live application's stage. */
function likely(t: TargetCtx, base: RepApp[], level: TargetLevel, name: string, months: string[], done: Set<string>) {
  const best = new Map<string, number>();
  base.forEach((a) => {
    if (!isLive(a) || done.has(a.student) || !months.includes(a.intake) || entityOf(t.keys, level, a) !== name) return;
    const r = t.conv.get(milestoneOf(a, t.s.milestones).key) ?? 0;
    best.set(a.student, Math.max(best.get(a.student) ?? 0, r));
  });
  return [...best.values()].reduce((n, r) => n + r, 0);
}
/** A count against its target, for an entity, over the period's months (or others: a quarter of the Leadership pack). */
export function figure(t: TargetCtx, base: RepApp[], level: TargetLevel, name: string, key: string, months = t.months): Figure {
  const rows = rowsIn(t.v, level, name, key, months);
  const sp = span(rows, months);
  const actual = countedApps(base, t.s, key).filter((a) => sp.months.includes(a.intake) && entityOf(t.keys, level, a) === name);
  const forecast = key === 'enrolled' ? actual.length + likely(t, base, level, name, sp.months, new Set(actual.map((a) => a.student))) : null;
  return { actual, target: rows.length ? rows.reduce((n, r) => n + r.values[key], 0) : null, hidden: !inScope(t.scope, level, name), months: sp.months, periods: sp.periods, forecast };
}
/**
 * Revenue against target (v3): one figure in AUD at the version's plan rates (constant currency, so a moving exchange
 * rate never reads as performance). `actual`: booked (invoiced or paid); `expected`: earned or forecast, not invoiced
 * yet. `unrated`: currencies with lines but no plan rate (left out, and said).
 */
export type Money = { actual: number; expected: number; target: number | null; periods?: string[]; unrated: string[] };
export function revenueFigure(t: TargetCtx, level: TargetLevel, name: string, months = t.months): Money | null {
  if (!REVENUE_LEVELS.includes(level)) return null;
  const rows = rowsIn(t.v, level, name, REVENUE, months);
  const sp = span(rows, months);
  const rates = t.v?.rates ?? t.rates;
  const unrated = new Set<string>();
  let actual = 0, expected = 0;
  t.rev.forEach((x) => {
    if (!sp.months.includes(x.month) || revEntity(t.keys, level, x) !== name) return;
    const v = toBase(x.amount, x.currency, rates);
    if (v === null) return void unrated.add(x.currency);
    if (x.booked) actual += v;
    else expected += v;
  });
  return { actual, expected, target: rows.length ? rows.reduce((n, r) => n + r.values[REVENUE], 0) : null, periods: sp.periods, unrated: [...unrated] };
}

/* ---------- allocation: do the levels add up? ---------- */
/** The levels under a target, and who is under it at each (from the records: regions' queues, RPs' BDMs, universities). */
export type Tree = (level: TargetLevel, name: string) => { level: TargetLevel; names: string[] }[];
export function treeOf(d: Reporting, company: string, unis: { name: string; country?: string; ip?: string }[]): Tree {
  const bdmsOf = (region: string) => {
    const r = d.regions.find((x) => x.name === region);
    const q = r && d.queues.find((x) => x.id === r.recruitment);
    return q ? [...new Set(peopleOf(q, d.queues).map((id) => d.users.find((u) => u.id === id)?.name ?? '').filter(Boolean))] : [];
  };
  return (level, name) =>
    level === 'Company' && name === company
      ? [
          { level: 'Sales region', names: d.regions.map((r) => r.name) },
          { level: 'Destination', names: [...DESTINATIONS] },
        ]
      : level === 'Sales region'
        ? [{ level: 'BDM', names: bdmsOf(name) }]
        : level === 'BDM'
          ? [{ level: 'RP', names: d.rps.filter((r) => r.bdm === name).map(rpLabel) }]
          : level === 'Destination'
            ? [{ level: 'University', names: unis.filter((u) => u.country === name).map((u) => u.name) }]
            : level === 'IP'
              ? [{ level: 'University', names: unis.filter((u) => u.ip === name).map((u) => u.name) }]
              : [];
}
/**
 * `rest`: under a BDM, RP targets that add up to less: only key RPs get one, so the rest is the other RPs' share, not a
 * gap. `none`: nothing set at the level below (the target isn't broken down there).
 */
export type AllocState = 'adds' | 'short' | 'over' | 'none' | 'rest';
/** The states that are a real mismatch (Allocation shows only these unless asked for all). */
export const ALLOC_GAPS: readonly AllocState[] = ['over', 'short'];
/** One target and what's set under it: the sum of the level below's targets over the same months, and the gap. */
export type Alloc = { level: TargetLevel; name: string; period: string; key: string; set: number; below: TargetLevel; sum: number; withTarget: number; total: number; gap: number; state: AllocState };
/**
 * Allocation (v3, replaces Coverage): for every target with a level under it, what the level below adds up to over
 * the same months. Not enforced: the business may keep headroom, so a gap is shown, never blocked. Mismatches first.
 */
export function allocation(v: TargetVersion | undefined, tree: Tree): Alloc[] {
  if (!v) return [];
  const out: Alloc[] = [];
  const order = (l: TargetLevel) => TARGET_LEVELS.indexOf(l);
  TARGET_METRICS.forEach(({ key }) => {
    quarterFirst(v.rows.filter((r) => r.values[key] !== undefined), key).forEach((r) => {
      tree(r.level, r.name).forEach((c) => {
        if (isRevenue(key) && !REVENUE_LEVELS.includes(c.level)) return;
        const per = c.names.map((n) => targetFor(v, c.level, n, key, r.months));
        const sum = per.reduce<number>((a, x) => a + (x ?? 0), 0);
        const withTarget = per.filter((x) => x !== null).length;
        const gap = r.values[key] - sum;
        const state: AllocState = !withTarget ? 'none' : Math.abs(gap) < 0.5 ? 'adds' : gap < 0 ? 'over' : c.level === 'RP' ? 'rest' : 'short';
        out.push({ level: r.level, name: r.name, period: r.period, key, set: r.values[key], below: c.level, sum, withTarget, total: c.names.length, gap, state });
      });
    });
  });
  const rank: Record<AllocState, number> = { over: 0, short: 1, rest: 2, none: 3, adds: 4 };
  return out.sort((a, b) => rank[a.state] - rank[b.state] || order(a.level) - order(b.level) || a.name.localeCompare(b.name) || a.period.localeCompare(b.period));
}
/** A gap in words: "Adds up", "40 not set below", "Over by 12", "Nothing set below", "5 for the other RPs". */
export const allocWords = (x: Alloc) => {
  const n = (v: number) => (isRevenue(x.key) ? `${BASE_CURRENCY} ${Math.round(Math.abs(v)).toLocaleString('en-GB')}` : Math.abs(v).toLocaleString('en-GB'));
  return x.state === 'adds' ? 'Adds up' : x.state === 'none' ? 'Nothing set below' : x.state === 'rest' ? `${n(x.gap)} for the other RPs` : x.state === 'short' ? `${n(x.gap)} not set below` : `Over by ${n(x.gap)}`;
};

/* ---------- who sees which targets ---------- */
/**
 * A BDM's targets (Jovial, 3 Dec): their own, and their region's: the tree under their queue's parent (its leader's
 * people), from Admin's queues. `rps`: the partners whose BDM they are.
 */
export type Scope = { self: string; regions: string[]; rps: string[] };
export function scopeOf(person: string, users: User[], queues: Queue[], regions: Region[], rps: { id: string; name: string; bdm: string }[]): Scope | null {
  const id = users.find((u) => u.name === person)?.id;
  if (!id) return null;
  const recruitment = new Set(regions.map((r) => r.recruitment).filter(Boolean));
  const inTree = (q: Queue) => regions.some((r) => queues.some((x) => x.id === r.recruitment && queueTree(x, queues).some((y) => y.id === q.id)));
  const own = queues.find((q) => (q.lead === id || q.members.includes(id)) && q.type === 'Recruitment' && inTree(q));
  if (!own) return null;
  const top = queues.find((q) => q.id === own.parent) ?? own;
  const tree = queueTree(top, queues).map((q) => q.id);
  const mine = regions.filter((r) => recruitment.has(r.recruitment) && (tree.includes(r.recruitment) || queueTree(queues.find((q) => q.id === r.recruitment)!, queues).some((q) => q.id === top.id)));
  return { self: person, regions: mine.map((r) => r.name), rps: rps.filter((r) => r.bdm === person).map(rpLabel) };
}
export const inScope = (sc: Scope | null, level: TargetLevel, name: string) =>
  !sc || (level === 'BDM' && name === sc.self) || (level === 'Sales region' && sc.regions.includes(name)) || (level === 'RP' && sc.rps.includes(name));
/** A version as a scoped person sees it: only the rows they may see. */
export const scoped = (v: TargetVersion, sc: Scope | null): TargetVersion => (sc ? { ...v, rows: v.rows.filter((r) => inScope(sc, r.level, r.name)) } : v);

/* ---------- changing targets: drafts, published versions, every change logged ---------- */
let seq = 0;
const nid = (p: string, at: number) => `${p}-${at.toString(36)}-${(++seq).toString(36)}`;
const valText = (key: string, v: number | null | undefined) => (v === null || v === undefined ? 'no target' : `${isRevenue(key) ? `${BASE_CURRENCY} ` : ''}${v.toLocaleString('en-GB')}`);
type St = { versions: TargetVersion[]; log: TargetLog[] };
/** Why a version can't be changed, or null (v3): only a draft changes; a published one is fixed for good. */
export const lockedWhy = (v?: TargetVersion) => (!v ? 'No such version.' : isDraft(v) ? null : `${v.name} is published, so it stays as it is. Start a revision to change it.`);
/**
 * Saves one row's targets in a draft (on-screen editing): the values given replace the row's (an empty one clears it);
 * every change is a log line, old → new.
 */
export function saveRow(state: St, p: { versionId: string; level: TargetLevel; name: string; period: string; values: Record<string, number | null>; by: string; at: number }): St & { blocked?: string; changed: number } {
  const per = readPeriod(p.period);
  if (!per) return { ...state, changed: 0, blocked: `Period “${p.period}” can’t be read.` };
  const v = state.versions.find((x) => x.id === p.versionId);
  const why = lockedWhy(v);
  if (why || !v) return { ...state, changed: 0, blocked: why ?? '' };
  const was = v.rows.find((r) => r.level === p.level && r.name === p.name && r.period === per.label);
  const values: Record<string, number> = { ...(was?.values ?? {}) };
  const changes: [string, number | null, number | null][] = [];
  Object.entries(p.values).forEach(([k, x]) => {
    const old = was?.values[k] ?? null;
    if (old === x) return;
    changes.push([k, old, x]);
    if (x === null) delete values[k];
    else values[k] = x;
  });
  if (!changes.length) return { ...state, changed: 0 };
  const rows = [...v.rows.filter((r) => r !== was), ...(Object.keys(values).length ? [{ level: p.level, name: p.name, period: per.label, months: per.months, values }] : [])];
  const into = { ...v, rows };
  const log = changes.map(([k, o, n]): TargetLog => ({ id: nid('tl', p.at), at: p.at, by: p.by, area: 'targets', versionId: v.id, version: v.name, what: 'edit', level: p.level, name: p.name, period: per.label, metric: metricName(k), old: o, new: n, text: `${p.by} changed ${p.name} (${p.level}), ${per.label}, ${metricName(k)}: ${valText(k, o)} → ${valText(k, n)}, in the draft ${v.name}.` }));
  return { versions: state.versions.map((x) => (x.id === v.id ? into : x)), log: [...log, ...state.log], changed: changes.length };
}
/** Changes a draft's plan rates: a line per currency changed, old → new. */
export function setRates(state: St, id: string, rates: Rates, by: string, at: number): St & { blocked?: string } {
  const v = state.versions.find((x) => x.id === id);
  const why = lockedWhy(v);
  if (why || !v) return { ...state, blocked: why ?? '' };
  const codes = [...new Set([...Object.keys(v.rates), ...Object.keys(rates)])].filter((c) => v.rates[c] !== rates[c]);
  if (!codes.length) return state;
  const log = codes.map((c): TargetLog => ({ id: nid('tl', at), at, by, area: 'targets', versionId: v.id, version: v.name, what: 'rate', metric: `Plan rate (${c})`, old: v.rates[c] ?? null, new: rates[c] ?? null, text: `${by} changed the plan rate for ${c} in the draft ${v.name}: ${v.rates[c] ?? 'none'} → ${rates[c] ?? 'none'} ${BASE_CURRENCY}.` }));
  return { versions: state.versions.map((x) => (x.id === id ? { ...x, rates: { ...rates } } : x)), log: [...log, ...state.log] };
}
/** A new draft made from a version (Start a revision): its rows and plan rates, to change and publish. */
export function startRevision(state: St, baseId: string, name: string, by: string, at: number, today: string): St & { made?: TargetVersion; blocked?: string } {
  const b = state.versions.find((x) => x.id === baseId);
  if (!b) return { ...state, blocked: 'No such version.' };
  const n = name.trim();
  if (!n) return { ...state, blocked: 'Name the revision.' };
  if (state.versions.some((x) => x.name.toLowerCase() === n.toLowerCase())) return { ...state, blocked: 'There’s a version with this name.' };
  const made: TargetVersion = { id: nid('tv', at), name: n, kind: 'Revision', ...(b.projection ? { projection: true } : {}), status: 'Draft', from: '', by, at: today, base: b.id, rates: { ...b.rates }, rows: b.rows.map((r) => ({ ...r, values: { ...r.values } })) };
  return { versions: [...state.versions, made], log: [{ id: nid('tl', at), at, by, area: 'targets', versionId: made.id, version: made.name, what: 'version', text: `${by} started ${made.name}, a draft made from ${b.name} (${b.rows.length} targets, its plan rates).` }, ...state.log], made };
}
/**
 * Publishes a draft from a day (today or later): from then on it's fixed, and the dashboards can compare with it (the
 * latest active one by default, unless it's a projection).
 */
export function publish(state: St, id: string, from: string, by: string, at: number, today: string): St & { blocked?: string } {
  const v = state.versions.find((x) => x.id === id);
  if (!v || !isDraft(v)) return { ...state, blocked: v ? `${v.name} is already published.` : 'No such version.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) return { ...state, blocked: 'Pick the day it’s in use from.' };
  if (from < today) return { ...state, blocked: 'A version is in use from today or later: the past stays as it was.' };
  if (!v.rows.length) return { ...state, blocked: 'The draft has no targets yet.' };
  const done: TargetVersion = { ...v, status: 'Published', from, published: { by, at: today } };
  return { versions: state.versions.map((x) => (x.id === id ? done : x)), log: [{ id: nid('tl', at), at, by, area: 'targets', versionId: v.id, version: v.name, what: 'publish', old: 'Draft', new: 'Published', text: `${by} published ${v.name} (${kindText(v)}, ${v.rows.length} targets), in use from ${dayText(from)}: it doesn’t change from now on.` }, ...state.log] };
}
/** Whether a version can be deleted: a draft always; a published one only before it's in use. */
export const canDelete = (v: TargetVersion, today: string) => isDraft(v) || v.from > today;
/** The log line for an upload into a draft. */
export const uploadLog = (v: TargetVersion, by: string, at: number, replaced: boolean, ignored = 0, retired: string[] = []): TargetLog => ({
  id: nid('tl', at),
  at,
  by,
  area: 'targets',
  versionId: v.id,
  version: v.name,
  what: 'upload',
  text: `${by} uploaded ${v.rows.length} targets ${replaced ? 'in place of the draft' : 'as the draft'} ${v.name} (${kindText(v)})${ignored ? `; ${ignored} month ${ignored === 1 ? 'line' : 'lines'} ignored for a quarter row` : ''}${retired.length ? `; ${retired.join(', ')} ignored (no longer targets)` : ''}.`,
});
/** The log line for a version deleted. */
export const deleteLog = (v: TargetVersion, by: string, at: number): TargetLog => ({ id: nid('tl', at), at, by, area: 'targets', versionId: v.id, version: v.name, what: 'delete', text: `${by} deleted ${isDraft(v) ? 'the draft' : ''} ${v.name} (${kindText(v)}${isDraft(v) ? '' : `, from ${dayText(v.from)}, before it was used`}).`.replace('deleted  ', 'deleted ') });
/** Ticks or unticks Projection on a version (3 Dec), logged old → new. */
export function markProjection(state: St, id: string, on: boolean, by: string, at: number) {
  const v = state.versions.find((x) => x.id === id);
  if (!v || !!v.projection === on) return state;
  const yes = (b: boolean) => (b ? 'yes' : 'no');
  return {
    versions: state.versions.map((x) => (x.id === id ? { ...x, projection: on } : x)),
    log: [{ id: nid('tl', at), at, by, area: 'targets' as const, versionId: v.id, version: v.name, what: 'mark' as const, metric: PROJECTION, old: yes(!on), new: yes(on), text: `${by} ${on ? 'ticked' : 'unticked'} Projection on ${v.name}: ${yes(!on)} → ${yes(on)}${on ? ' (the dashboards compare with it only when it’s picked)' : ''}.` }, ...state.log],
  };
}

/* ---------- the seeded versions (sample records, as the business might share them) ---------- */
/**
 * The plan for FY27 as the business might have shared it, by quarter of course start: the company, the five biggest
 * sales regions (the rest have none yet), the BDMs with the most students, a few RPs, destinations, universities and
 * IPs. Revenue in AUD. RPs are the portal's own ({rp1}…, the ones with the most applications, filled at seed time; R431).
 * The levels don't all add up (as a real plan's don't), so Allocation has gaps to show.
 */
const AOP = `Level,Name,Period,Applications,Enrolments,Revenue (AUD)
Company,{company},AMJ 26,110,8,25000
Company,{company},JAS 26,280,14,40000
Company,{company},OND 26,520,25,31000
Company,{company},JFM 27,700,45,48000
Sales region,India,AMJ 26,40,3,9000
Sales region,India,JAS 26,110,6,15000
Sales region,India,OND 26,200,10,11500
Sales region,India,JFM 27,260,18,18000
Sales region,Bangladesh,AMJ 26,20,1,
Sales region,Bangladesh,JAS 26,55,3,
Sales region,Bangladesh,OND 26,100,5,
Sales region,Bangladesh,JFM 27,140,9,
Sales region,Sri Lanka,OND 26,60,3,
Sales region,Sri Lanka,JFM 27,80,5,
Sales region,Vietnam,OND 26,45,2,7500
Sales region,Vietnam,JFM 27,60,4,9500
Sales region,Nepal,OND 26,30,2,4000
Sales region,Nepal,JFM 27,40,3,5000
BDM,Sania,OND 26,100,5,
BDM,Kanchani,OND 26,60,3,
BDM,Tina,OND 26,45,2,
BDM,Balkaran Singh,OND 26,40,2,
BDM,Aditya Rao,OND 26,32,2,
BDM,Anil Shrestha,OND 26,30,2,
BDM,Mayank Kansal,OND 26,24,1,
BDM,Gaurav Hans,OND 26,16,1,
BDM,Riya Shah,OND 26,14,1,
BDM,Nadia,OND 26,12,1,
BDM,Harsh,OND 26,6,1,
BDM,Sania,2027-01,40,3,
BDM,Sania,2027-02,60,4,
BDM,Sania,2027-03,40,2,
BDM,Aditya Rao,JFM 27,45,3,
RP,{rp1},OND 26,14,1,
RP,{rp2},OND 26,11,1,
RP,{rp3},OND 26,12,1,
RP,{rp4},OND 26,10,1,
RP,{rp5},OND 26,10,1,
RP,{rp5},JFM 27,14,1,
RP,{rp6},OND 26,9,1,
RP,{rp7},OND 26,14,1,
Destination,Australia,AMJ 26,,4,
Destination,Australia,JAS 26,,8,
Destination,Australia,OND 26,,14,
Destination,Australia,JFM 27,,26,
Destination,UK,AMJ 26,,3,
Destination,UK,JAS 26,,4,
Destination,UK,OND 26,,8,
Destination,UK,JFM 27,,14,
Destination,New Zealand,OND 26,,2,1500
Destination,New Zealand,JFM 27,,4,1500
Destination,Ireland,JFM 27,,1,
University,University of Wollongong,OND 26,,2,8000
University,University of Wollongong,JFM 27,,3,6000
University,Flinders University,OND 26,,2,4000
University,Flinders University,JFM 27,,3,6000
University,Victoria University,OND 26,,2,
University,Victoria University,JFM 27,,3,
University,Northumbria University,OND 26,,1,
University,University of Greenwich,OND 26,,1,1500
University,University of Greenwich,JFM 27,,2,2000
University,RMIT University,JFM 27,,3,
University,University of Leeds,JFM 27,,2,
University,CQUniversity,OND 26,,1,3000
IP,Southbridge Pathways,OND 26,,3,
IP,Southbridge Pathways,JFM 27,,6,
IP,Northgate University Group,OND 26,,3,
IP,Northgate University Group,JFM 27,,5,
IP,Campus Connect Global,JFM 27,,1,`;
/** Revised 30 Oct: a full copy of the plan, with India's and Harsh's OND targets lowered. */
const REVISED = AOP.replace('Sales region,India,OND 26,200,10,', 'Sales region,India,OND 26,170,8,').replace('BDM,Harsh,OND 26,6,1,', 'BDM,Harsh,OND 26,5,1,');
/** A country manager's projection (Lav's Bangladesh report): enrolments by month. */
const PROJECTION_CSV = `Level,Name,Period,Enrolments
Sales region,Bangladesh,2026-12,3
Sales region,Bangladesh,2027-01,2
Sales region,Bangladesh,2027-02,5
Sales region,Bangladesh,2027-03,4`;
/** A draft (2 Dec): the JFM re-forecast Jovial is working on, made from Revised 30 Oct, not published yet. */
const JFM_DRAFT = REVISED.replace(/Company,\{company\},JFM 27,700,45,/, 'Company,{company},JFM 27,640,40,').replace('Sales region,India,JFM 27,260,18,', 'Sales region,India,JFM 27,230,15,');

/**
 * The seeded versions. Plan rates come from Admin › Currency exchange (the week the version was made), as an upload
 * fills them; the drafts and published states are records, like the rows.
 */
export function sampleTargets(d: Reporting, company: string, ips: string[], rates: Rates): TargetVersion[] {
  const names = namesFor(d, company, ips);
  // 4 Dec (R431): the RP rows name the portal's own RPs, the ones with the most applications first ({rp1}…), so the
  // sample never names an RP the portal doesn't have
  const ranked = [...d.rps].sort((a, b) => d.apps.filter((x) => x.rp === b.id).length - d.apps.filter((x) => x.rp === a.id).length || a.name.localeCompare(b.name));
  const fill = (csv: string) => csv.split('{company}').join(company).replace(/\{rp(\d+)\}/g, (_, n: string) => ranked[+n - 1]?.id ?? 'none');
  const rowsOf = (csv: string) => readTargets(fill(csv), names).rows.flatMap((r) => (r.row ? [r.row] : []));
  const ver = (id: string, name: string, kind: VersionKind, from: string, at: string, csv: string, base?: string, projection?: boolean): TargetVersion => ({
    id,
    name,
    kind,
    ...(projection ? { projection } : {}),
    status: from ? 'Published' : 'Draft',
    from,
    by: 'Jovial Lejo',
    at,
    ...(from ? { published: { by: 'Jovial Lejo', at } } : {}),
    base,
    rates: { ...rates },
    rows: rowsOf(csv),
  });
  return [
    ver('tv-aop', 'AOP FY27', 'AOP', '2026-04-01', '2026-03-24', AOP),
    ver('tv-30oct', 'Revised 30 Oct', 'Revision', '2026-10-30', '2026-10-30', REVISED, 'tv-aop'),
    ver('tv-bd-proj', 'Bangladesh projection', 'Revision', '2026-11-15', '2026-11-15', PROJECTION_CSV, undefined, true),
    ver('tv-jfm-draft', 'JFM re-forecast', 'Revision', '', '2026-12-02', JFM_DRAFT, 'tv-30oct'),
  ];
}
/** The log the seeded versions start with: their uploads and publishing (from the versions' own records). */
export const sampleTargetLog = (vs: TargetVersion[]): TargetLog[] =>
  byFrom(vs)
    .flatMap((v) => {
      const at = new Date(`${v.at}T10:00:00`).getTime();
      const up = uploadLog(v, v.by, at, false);
      return v.published ? [{ ...up, at: at + 60_000, what: 'publish' as const, old: 'Draft', new: 'Published', text: `${v.by} published ${v.name} (${kindText(v)}, ${v.rows.length} targets), in use from ${dayText(v.from)}: it doesn’t change from now on.` }, up] : [up];
    })
    .sort((a, b) => b.at - a.at);
