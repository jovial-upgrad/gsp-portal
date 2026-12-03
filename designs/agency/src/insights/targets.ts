/**
 * Targets (Jovial, 18 Nov; reworked 3 Dec): what the business aims for, for the company and by sales region, BDM, RP,
 * destination, university or IP, per month or quarter, for each stage (applications, submitted, offers, deposits,
 * confirmation letter, enrolments) and revenue in each currency. The business shares them as a table; Admin uploads it as a CSV
 * into a dated version (AOP, a revision, a country manager's projection) or edits values on screen. Every dashboard
 * that shows targets compares with one version, picked once for all of them (the latest active by default).
 *
 * Nothing here is shown as stored: every actual is worked out from the reporting records and the commission lines,
 * and every target from the version's rows.
 */
import { DESTINATIONS, UNIVERSITIES } from '../data/courses';
import { CONFIRM_DOC, primaryOf } from '../data/applications';
import type { Queue, Region, User } from '../admin/data/config';
import { peopleOf, queueTree } from '../admin/data/config';
import type { Reporting, RepApp } from './data';
import { fyMonths, msOf, reachedAt, uniOf, type InsightSettings } from './metrics';

/* ---------- levels, metrics, kinds ---------- */
/**
 * Who a target is for. Company is the business's own target; BDM is the application BDM. Jovial, 3 Dec: RP (GSP's
 * own view of a partner; never shown to the RP) and IP (for revenue and bonus tiers) join them.
 */
export const TARGET_LEVELS = ['Company', 'Sales region', 'BDM', 'RP', 'Destination', 'University', 'IP'] as const;
export type TargetLevel = (typeof TARGET_LEVELS)[number];
/** What a target counts: a milestone of the dashboards (by its key). Revenue has a column per currency (`revenueCols`). */
/** `was`: an earlier column name a file may still use (CoE/CAS until 3 Dec: no stage is named for a destination). */
export const TARGET_METRICS: { col: string; key: string; was?: string }[] = [
  { col: 'Applications', key: 'received' },
  { col: 'Submitted', key: 'submitted' },
  { col: 'Offers', key: 'offer' },
  { col: 'Deposits', key: 'deposit' },
  { col: CONFIRM_DOC, key: 'enroldoc', was: 'CoE/CAS' },
  { col: 'Enrolments', key: 'enrolled' },
];
/** Revenue is per currency, never converted, until exchange rates for targets are decided (Jovial, 3 Dec). */
export const REVENUE = 'revenue';
export const revenueKey = (cur: string) => `${REVENUE}:${cur}`;
export const isRevenue = (key: string) => key.startsWith(`${REVENUE}:`);
export const currencyOf = (key: string) => key.slice(REVENUE.length + 1);
/** One Revenue column per currency the portal knows (AUD and the Currency exchange settings' currencies). */
export const revenueCols = (currencies: string[]) => currencies.map((c) => ({ col: `Revenue (${c})`, key: revenueKey(c) }));
/** The currencies targets can be set in: the base currency (AUD) and those in Admin › Currency exchange. */
export const targetCurrencies = (fx: { rows: { code: string }[] }[]) => [...new Set(['AUD', ...(fx[0]?.rows.map((r) => r.code) ?? [])])];
export const metricCols = (currencies: string[]) => [...TARGET_METRICS, ...revenueCols(currencies)];
export const metricName = (key: string) => (isRevenue(key) ? `Revenue (${currencyOf(key)})` : TARGET_METRICS.find((m) => m.key === key)?.col ?? key);
/**
 * The levels revenue can be counted for: the commission lines carry the sales region and the university (and so its
 * destination and IP), not the application BDM, and they name the portal's own RPs, not the reporting set's.
 */
export const REVENUE_LEVELS: readonly TargetLevel[] = ['Company', 'Sales region', 'Destination', 'University', 'IP'];
/** What a version is (Jovial, 3 Dec): the plan (AOP) or a revision of it. */
export const VERSION_KINDS = ['AOP', 'Revision'] as const;
export type VersionKind = (typeof VERSION_KINDS)[number];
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
/**
 * A version: dated from the day it takes effect (`from`), never rewritten once it has started (3 Dec: an edit then
 * makes a new version from today; edits on the day it starts replace). `base`: the version it was made from.
 */
export type TargetVersion = { id: string; name: string; kind: VersionKind; projection?: boolean; from: string; by: string; at: string; base?: string; rows: TargetRow[] };
/**
 * One line of the dashboards' log (3 Dec: one log for Targets and Dashboard settings): who, when, what changed (old →
 * new). Targets' lines name the version; Settings' the setting.
 */
export type DashLog = {
  id: string;
  at: number;
  by: string;
  area: 'targets' | 'settings';
  what: 'upload' | 'edit' | 'version' | 'delete' | 'mark' | 'setting';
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

/** The versions in effect order, latest first. */
export const byFrom = (vs: TargetVersion[]) => [...vs].sort((a, b) => b.from.localeCompare(a.from) || b.at.localeCompare(a.at));
/** The latest active version: the plan version (AOP or revision) with the latest start on or before today. */
export const latestActive = (vs: TargetVersion[], today: string) => byFrom(vs).find((v) => !v.projection && v.from <= today);
/** The version a dashboard compares with: the one picked, else the latest active. */
export const pickedVersion = (vs: TargetVersion[], pick: string | null, today: string) => (pick ? vs.find((v) => v.id === pick) : undefined) ?? latestActive(vs, today);
export const dayText = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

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
 * Reads a targets CSV: columns Level, Name, Period, then one per metric (Applications … Enrolments, Revenue (AUD) and a
 * Revenue column per currency); found by their headings, in any order; a metric left out or empty has no target. Each
 * line is checked against the records.
 */
export function readTargets(text: string, names: Record<TargetLevel, string[]>, currencies: string[] = ['AUD']): { rows: ReadRow[]; error?: string } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], error: 'The file has no rows.' };
  const head = split(lines[0]).map((h) => h.toLowerCase());
  const col = (w: string) => head.findIndex((h) => h === w.toLowerCase());
  const cLevel = col('Level'), cName = col('Name'), cPeriod = col('Period');
  if (cLevel < 0 || cName < 0 || cPeriod < 0) return { rows: [], error: 'The file needs Level, Name and Period columns.' };
  const all = metricCols(currencies);
  const cMetric = all.map((m) => [m, col(m.col) >= 0 || !('was' in m && m.was) ? col(m.col) : col((m as { was?: string }).was!)] as const).filter(([, i]) => i >= 0);
  if (!cMetric.length) return { rows: [], error: `The file needs at least one of: ${all.map((m) => m.col).join(', ')}.` };
  const unknown = head.find((h) => /^revenue\b/.test(h) && !all.some((m) => m.col.toLowerCase() === h));
  if (unknown) return { rows: [], error: `“${unknown}” isn’t a currency the portal knows: use ${revenueCols(currencies).map((m) => m.col).join(', ')}.` };
  const seen = new Set<string>();
  const out = {
    rows: lines.slice(1).map((l, i) => {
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
  return quarterWins(out);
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

const HEAD = (currencies: string[]) => ['Level', 'Name', 'Period', ...metricCols(currencies).map((m) => m.col)];
/**
 * The columns a template has for some levels: revenue per currency when any of them can have revenue (in the every-level
 * template, a BDM's or RP's revenue cells stay empty: upload refuses revenue there).
 */
export const templateCols = (levels: readonly TargetLevel[], currencies: string[]) => (levels.some((l) => REVENUE_LEVELS.includes(l)) ? metricCols(currencies) : [...TARGET_METRICS]);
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
 * knows at the level, one row per quarter (or month) of the financial year, the target columns empty; revenue per
 * currency only where the level can have revenue. Rows left empty are skipped on upload.
 */
export function templateRows(names?: Record<TargetLevel, string[]>, fy?: number, fyStart = 4, grain: TemplateGrain = 'Quarter', levels: readonly TargetLevel[] = TARGET_LEVELS, currencies: string[] = ['AUD']) {
  const cols = templateCols(levels, currencies);
  const head = ['Level', 'Name', 'Period', ...cols.map((m) => m.col)];
  if (!names || !fy) return [head];
  const periods = fyPeriods(fy, fyStart, grain);
  return [head, ...levels.flatMap((lv) => names[lv].map((n) => [lv, n] as const)).flatMap(([lv, n]) => periods.map((p) => [lv, n, p, ...cols.map(() => '')]))];
}
/** A version as a CSV, to download or send round. */
export const versionRows = (v: TargetVersion, currencies: string[] = ['AUD']) => [
  HEAD(currencies),
  ...v.rows.map((r) => [r.level, r.name, r.period, ...metricCols(currencies).map((m) => r.values[m.key] ?? '')]),
];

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
/** The share of a period's days gone by `now` (0 to 1): its months' days, whether or not they run on. */
export function paceOf(months: string[], now: number) {
  let all = 0, gone = 0;
  months.forEach((m) => {
    const [y, mo] = m.split('-').map(Number);
    const a = new Date(y, mo - 1, 1).getTime();
    const b = new Date(y, mo, 1).getTime();
    all += b - a;
    gone += Math.min(b - a, Math.max(0, now - a));
  });
  return all ? gone / all : 0;
}
export type PaceState = 'met' | 'on' | 'behind';
/** Where an actual stands: the target met, at or ahead of the share of the period gone, or behind it. */
export const paceState = (actual: number, target: number, pace: number): PaceState => (actual >= target ? 'met' : target && actual / target >= pace ? 'on' : 'behind');
export const PACE_WORDS: Record<PaceState, string> = { met: 'Target met', on: 'On pace', behind: 'Behind pace' };

/* ---------- actuals: unique students, by intake; revenue by invoice month, per currency ---------- */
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

/** A commission line as revenue counts it: the month it's invoiced (or can be), its currency, and who it's for. */
export type RevLine = { month: string; currency: string; amount: number; region: string; uni: string; uniName: string };
/**
 * Revenue lines (3 Dec: revenue counts by invoice month): University → GSP lines that count, by the date of the invoice
 * they're on, else the day GSP can invoice them, else the day they're earned. A line not dated yet isn't counted.
 */
export function revenueLines<T extends { side: string; amount: number; currency: string; region: string; uni: string; uniName: string; invoice?: string; invoiceFrom?: string; trigger: string }>(txs: T[], invoices: { number: string; date: string }[], counts: (t: T) => boolean): RevLine[] {
  return revLines(txs, invoices, counts as never);
}
function revLines(txs: { side: string; amount: number; currency: string; region: string; uni: string; uniName: string; invoice?: string; invoiceFrom?: string; trigger: string }[], invoices: { number: string; date: string }[], counts: (t: (typeof txs)[number]) => boolean): RevLine[] {
  const inv = new Map(invoices.map((i) => [i.number, i.date]));
  return txs
    .filter((t) => t.side === 'uni' && counts(t))
    .map((t) => ({ month: ((t.invoice && inv.get(t.invoice)) || t.invoiceFrom || t.trigger || '').slice(0, 7), currency: t.currency, amount: t.amount, region: t.region, uni: t.uni, uniName: t.uniName }))
    .filter((l) => /^\d{4}-\d{2}$/.test(l.month));
}
export const revEntity = (k: Keys, level: TargetLevel, l: RevLine): string | null =>
  level === 'Company' ? k.company : level === 'Sales region' ? l.region : level === 'Destination' ? k.dest.get(l.uni) ?? null : level === 'University' ? l.uniName : level === 'IP' ? k.ip.get(l.uni) ?? null : null;

/* ---------- the figures a dashboard shows ---------- */
/** Everything a dashboard needs to compare with targets: the version, the period, the pace, who may see what. */
export type TargetCtx = {
  v?: TargetVersion;
  months: string[];
  period: string;
  pace: number;
  /** Today, for the pace. */
  now: number;
  keys: Keys;
  s: InsightSettings;
  rev: RevLine[];
  currencies: string[];
  scope: Scope | null;
};
/**
 * A figure: the students counted, the target, and the pace. When the version's rows for the entity cover only part of
 * the period (an OND target in a financial year), the actual and the pace are those of the months the rows cover, so a
 * quarter's target is never compared with a year's students. `periods`: the rows' own periods, when that happens.
 */
export type Figure = { actual: RepApp[]; target: number | null; hidden: boolean; pace: number; months: string[]; periods?: string[] };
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
/** A count against its target, for an entity, over the period's months (or others: a quarter of the Leadership pack). */
export function figure(t: TargetCtx, base: RepApp[], level: TargetLevel, name: string, key: string, months = t.months, now = t.now): Figure {
  const rows = rowsIn(t.v, level, name, key, months);
  const sp = span(rows, months);
  const actual = countedApps(base, t.s, key).filter((a) => sp.months.includes(a.intake) && entityOf(t.keys, level, a) === name);
  return { actual, target: rows.length ? rows.reduce((n, r) => n + r.values[key], 0) : null, hidden: !inScope(t.scope, level, name), pace: paceOf(sp.months, now), months: sp.months, periods: sp.periods };
}
export type Money = { currency: string; actual: number; target: number | null; pace: number; periods?: string[] };
/** Revenue against target, one figure per currency (no conversion): the currencies with a target or an actual. */
export function revenueFigure(t: TargetCtx, level: TargetLevel, name: string, months = t.months, now = t.now): Money[] {
  if (!REVENUE_LEVELS.includes(level)) return [];
  const l = t.rev.filter((x) => revEntity(t.keys, level, x) === name);
  return t.currencies
    .map((c) => {
      const rows = rowsIn(t.v, level, name, revenueKey(c), months);
      const sp = span(rows, months);
      const actual = l.filter((x) => x.currency === c && sp.months.includes(x.month)).reduce((a, x) => a + x.amount, 0);
      return { currency: c, actual, target: rows.length ? rows.reduce((n, r) => n + r.values[revenueKey(c)], 0) : null, pace: paceOf(sp.months, now), periods: sp.periods };
    })
    .filter((x) => x.target !== null || x.actual);
}

/* ---------- coverage ---------- */
/** Per level: how many of the names it knows have a target in the version, and which don't. */
export function coverage(v: TargetVersion | undefined, names: Record<TargetLevel, string[]>, levels: readonly TargetLevel[] = TARGET_LEVELS) {
  return levels.map((level) => {
    const have = new Set((v?.rows ?? []).filter((r) => r.level === level).map((r) => r.name));
    const all = names[level];
    return { level, have: all.filter((n) => have.has(n)).length, total: all.length, missing: all.filter((n) => !have.has(n)) };
  });
}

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

/* ---------- changing targets: dated versions, every change logged ---------- */
let seq = 0;
const nid = (p: string, at: number) => `${p}-${at.toString(36)}-${(++seq).toString(36)}`;
const valText = (key: string, v: number | null | undefined) => (v === null || v === undefined ? 'no target' : `${isRevenue(key) ? `${currencyOf(key)} ` : ''}${v.toLocaleString('en-GB')}`);
/**
 * Where an edit to a version lands (3 Dec, as commission terms): a version that hasn't started, or starts today, is
 * changed; one that started earlier keeps its history, and the change goes into a version from today made from it
 * (the one already made today, if there is one). A started plan version that's no longer the latest active can't be
 * edited: its successor is.
 */
export function editTarget(versions: TargetVersion[], versionId: string, today: string): { into: TargetVersion | null; make: boolean; blocked?: string } {
  const v = versions.find((x) => x.id === versionId);
  if (!v) return { into: null, make: false, blocked: 'No such version.' };
  if (v.from >= today) return { into: v, make: false };
  const latest = latestActive(versions, today);
  if (!v.projection && latest && latest.id !== v.id) {
    const made = versions.find((x) => x.base === v.id && x.from === today);
    if (made) return { into: made, make: false };
    return { into: null, make: false, blocked: `${v.name} has been followed by ${latest.name}: change ${latest.name} instead.` };
  }
  const made = versions.find((x) => x.base === v.id && x.from === today);
  return made ? { into: made, make: false } : { into: v, make: true };
}
/** The name of a version made from another by an edit: "Revised 3 Dec 2026" (a projection keeps its name, dated). */
const madeName = (v: TargetVersion, today: string, taken: string[]) => {
  const base = v.projection ? `${v.name.replace(/, \d+ \w+ \d{4}$/, '')}, ${dayText(today)}` : `Revised ${dayText(today)}`;
  let n = base;
  for (let i = 2; taken.includes(n); i++) n = `${base} (${i})`;
  return n;
};
/**
 * Saves one row's targets (on-screen editing): the values given replace the row's (an empty one clears it); every
 * change is a log line, old → new, with the version it went into.
 */
export function saveRow(
  state: { versions: TargetVersion[]; log: TargetLog[] },
  p: { versionId: string; level: TargetLevel; name: string; period: string; values: Record<string, number | null>; by: string; today: string; at: number },
): { versions: TargetVersion[]; log: TargetLog[]; into?: TargetVersion; made: boolean; blocked?: string } {
  const per = readPeriod(p.period);
  if (!per) return { ...state, made: false, blocked: `Period “${p.period}” can’t be read.` };
  const where = editTarget(state.versions, p.versionId, p.today);
  if (!where.into) return { ...state, made: false, blocked: where.blocked };
  const from = where.into;
  const was = from.rows.find((r) => r.level === p.level && r.name === p.name && r.period === per.label);
  const values: Record<string, number> = { ...(was?.values ?? {}) };
  const changes: [string, number | null, number | null][] = [];
  Object.entries(p.values).forEach(([k, v]) => {
    const old = was?.values[k] ?? null;
    if (old === v) return;
    changes.push([k, old, v]);
    if (v === null) delete values[k];
    else values[k] = v;
  });
  if (!changes.length) return { ...state, made: false, into: from };
  const rows = [...from.rows.filter((r) => r !== was), ...(Object.keys(values).length ? [{ level: p.level, name: p.name, period: per.label, months: per.months, values }] : [])];
  let versions = state.versions;
  let into: TargetVersion;
  const log: TargetLog[] = [];
  if (where.make) {
    into = { id: nid('tv', p.at), name: madeName(from, p.today, versions.map((x) => x.name)), kind: 'Revision', projection: from.projection, from: p.today, by: p.by, at: p.today, base: from.id, rows };
    versions = [...versions, into];
    log.push({ id: nid('tl', p.at), at: p.at, by: p.by, area: 'targets', versionId: into.id, version: into.name, what: 'version', text: `${p.by} made ${into.name} from ${from.name}, in use from ${dayText(p.today)}: ${from.name} had started on ${dayText(from.from)}, so it stays as it was.` });
  } else {
    into = { ...from, rows };
    versions = versions.map((x) => (x.id === from.id ? into : x));
  }
  changes.forEach(([k, o, n]) =>
    log.push({ id: nid('tl', p.at), at: p.at, by: p.by, area: 'targets', versionId: into.id, version: into.name, what: 'edit', level: p.level, name: p.name, period: per.label, metric: metricName(k), old: o, new: n, text: `${p.by} changed ${p.name} (${p.level}), ${per.label}, ${metricName(k)}: ${valText(k, o)} → ${valText(k, n)}, in ${into.name}.` }),
  );
  return { versions, log: [...log, ...state.log], into, made: where.make };
}
/** The log line for an upload. */
export const uploadLog = (v: TargetVersion, by: string, at: number, replaced: boolean, ignored = 0): TargetLog => ({
  id: nid('tl', at),
  at,
  by,
  area: 'targets',
  versionId: v.id,
  version: v.name,
  what: 'upload',
  text: `${by} uploaded ${v.rows.length} targets ${replaced ? 'in place of' : 'as'} ${v.name} (${kindText(v)}, in use from ${dayText(v.from)})${ignored ? `; ${ignored} month ${ignored === 1 ? 'line' : 'lines'} ignored for a quarter row` : ''}.`,
});
/** The log line for a version deleted before it was used. */
export const deleteLog = (v: TargetVersion, by: string, at: number): TargetLog => ({ id: nid('tl', at), at, by, area: 'targets', versionId: v.id, version: v.name, what: 'delete', text: `${by} deleted ${v.name} (${kindText(v)}, from ${dayText(v.from)}) before it was used.` });
/** Ticks or unticks Projection on a version (3 Dec), logged old → new. */
export function markProjection(state: { versions: TargetVersion[]; log: TargetLog[] }, id: string, on: boolean, by: string, at: number) {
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
 * The plan for FY27 as the business might have shared it, by quarter of the course start: the company, the five
 * biggest sales regions (the rest have none yet, for the coverage view), the BDMs with the most students, a few RPs,
 * destinations, universities and IPs. Revenue per currency. RPs are written by their ID, as the file allows.
 */
const AOP = `Level,Name,Period,Applications,Submitted,Offers,Deposits,Confirmation letter,Enrolments,Revenue (AUD),Revenue (GBP),Revenue (NZD),Revenue (CAD)
Company,{company},AMJ 26,110,85,65,20,17,8,20000,1500,1500,800
Company,{company},JAS 26,280,210,170,30,24,14,35000,1500,1500,800
Company,{company},OND 26,520,400,310,55,45,25,25000,2000,1500,800
Company,{company},JFM 27,700,520,380,80,62,45,40000,2500,1500,1500
Sales region,India,AMJ 26,40,30,24,7,6,3,8000,600,,
Sales region,India,JAS 26,110,85,68,12,10,6,14000,600,,
Sales region,India,OND 26,200,155,120,22,18,10,10000,800,,
Sales region,India,JFM 27,260,200,145,30,24,18,16000,1000,,
Sales region,Bangladesh,AMJ 26,20,16,12,4,3,1,,,,
Sales region,Bangladesh,JAS 26,55,42,34,6,5,3,,,,
Sales region,Bangladesh,OND 26,100,78,60,11,9,5,,,,
Sales region,Bangladesh,JFM 27,140,105,76,16,12,9,,,,
Sales region,Sri Lanka,OND 26,60,46,36,6,5,3,,,,
Sales region,Sri Lanka,JFM 27,80,60,44,9,7,5,,,,
Sales region,Vietnam,OND 26,45,35,27,5,4,2,6000,,1500,
Sales region,Vietnam,JFM 27,60,45,33,7,6,4,8000,,1500,
Sales region,Nepal,OND 26,30,23,18,3,3,2,4000,,,
Sales region,Nepal,JFM 27,40,30,22,5,4,3,5000,,,
BDM,Sania,OND 26,100,78,60,11,9,5,,,,
BDM,Kanchani,OND 26,60,46,36,6,5,3,,,,
BDM,Tina,OND 26,45,35,27,5,4,2,,,,
BDM,Balkaran Singh,OND 26,40,31,24,5,4,2,,,,
BDM,Aditya Rao,OND 26,32,25,19,4,3,2,,,,
BDM,Anil Shrestha,OND 26,30,23,18,3,3,2,,,,
BDM,Mayank Kansal,OND 26,24,19,14,3,2,1,,,,
BDM,Gaurav Hans,OND 26,16,12,9,2,2,1,,,,
BDM,Riya Shah,OND 26,14,11,8,2,1,1,,,,
BDM,Nadia,OND 26,12,9,7,2,1,1,,,,
BDM,Harsh,OND 26,6,5,4,1,1,1,,,,
BDM,Sania,2027-01,40,30,22,5,4,3,,,,
BDM,Sania,2027-02,60,45,33,7,5,4,,,,
BDM,Sania,2027-03,40,30,21,4,3,2,,,,
BDM,Aditya Rao,JFM 27,45,34,25,6,5,3,,,,
RP,RP-13886,OND 26,14,11,8,2,2,1,,,,
RP,RP-14367,OND 26,11,8,6,1,1,1,,,,
RP,RP-12036,OND 26,12,9,7,2,1,1,,,,
RP,RP-11370,OND 26,10,8,6,1,1,1,,,,
RP,RP-12480,OND 26,10,8,6,1,1,1,,,,
RP,RP-12480,JFM 27,14,11,8,2,2,1,,,,
RP,RP-12295,OND 26,9,7,5,1,1,1,,,,
RP,RP-15699,OND 26,14,11,8,2,1,1,,,,
Destination,Australia,AMJ 26,,,,,,4,,,,
Destination,Australia,JAS 26,,,,,,8,,,,
Destination,Australia,OND 26,,,,,,14,,,,
Destination,Australia,JFM 27,,,,,,26,,,,
Destination,UK,AMJ 26,,,,,,3,,,,
Destination,UK,JAS 26,,,,,,4,,,,
Destination,UK,OND 26,,,,,,8,,,,
Destination,UK,JFM 27,,,,,,14,,,,
Destination,New Zealand,OND 26,,,,,,2,,,1500,
Destination,New Zealand,JFM 27,,,,,,4,,,1500,
Destination,Ireland,JFM 27,,,,,,1,,,,
University,University of Wollongong,OND 26,,,,,,2,8000,,,
University,University of Wollongong,JFM 27,,,,,,3,6000,,,
University,Flinders University,OND 26,,,,,,2,4000,,,
University,Flinders University,JFM 27,,,,,,3,6000,,,
University,Victoria University,OND 26,,,,,,2,,,,
University,Victoria University,JFM 27,,,,,,3,,,,
University,Northumbria University,OND 26,,,,,,1,,,,
University,University of Greenwich,OND 26,,,,,,1,,800,,
University,University of Greenwich,JFM 27,,,,,,2,,1000,,
University,RMIT University,JFM 27,,,,,,3,,,,
University,University of Leeds,JFM 27,,,,,,2,,,,
University,CQUniversity,OND 26,,,,,,1,3000,,,
IP,Southbridge Pathways,OND 26,,,,,,3,,,,
IP,Southbridge Pathways,JFM 27,,,,,,6,,,,
IP,Northgate University Group,OND 26,,,,,,3,,,,
IP,Northgate University Group,JFM 27,,,,,,5,,,,
IP,Campus Connect Global,JFM 27,,,,,,1,,,,`;
/** Revised 30 Oct: a full copy of the plan, with India's and Harsh's OND targets lowered. */
const REVISED = AOP.replace('Sales region,India,OND 26,200,155,120,22,18,10,10000,800,,', 'Sales region,India,OND 26,170,130,100,18,15,8,9000,800,,').replace('BDM,Harsh,OND 26,6,5,4,1,1,1,,,,', 'BDM,Harsh,OND 26,5,4,3,1,1,1,,,,');
/** A country manager's projection (Lav's Bangladesh report): enrolments by month. */
const PROJECTION_CSV = `Level,Name,Period,Enrolments
Sales region,Bangladesh,2026-12,3
Sales region,Bangladesh,2027-01,2
Sales region,Bangladesh,2027-02,5
Sales region,Bangladesh,2027-03,4`;

export function sampleTargets(d: Reporting, company: string, ips: string[], currencies: string[]): TargetVersion[] {
  const names = namesFor(d, company, ips);
  const ver = (id: string, name: string, kind: VersionKind, from: string, at: string, csv: string, base?: string, projection?: boolean): TargetVersion => ({
    id,
    name,
    kind,
    ...(projection ? { projection } : {}),
    from,
    by: 'Jovial Lejo',
    at,
    base,
    rows: readTargets(csv.split('{company}').join(company), names, currencies).rows.flatMap((r) => (r.row ? [r.row] : [])),
  });
  return [
    ver('tv-aop', 'AOP FY27', 'AOP', '2026-04-01', '2026-03-24', AOP),
    ver('tv-30oct', 'Revised 30 Oct', 'Revision', '2026-10-30', '2026-10-30', REVISED, 'tv-aop'),
    ver('tv-bd-proj', 'Bangladesh projection', 'Revision', '2026-11-15', '2026-11-15', PROJECTION_CSV, undefined, true),
  ];
}
/** The log the seeded versions start with: their uploads (from the versions' own records). */
export const sampleTargetLog = (vs: TargetVersion[]): TargetLog[] => byFrom(vs).map((v) => uploadLog(v, v.by, new Date(`${v.at}T10:00:00`).getTime(), false));
