/**
 * Dashboards › Targets' store (Nesil, 10 Dec; Jovial's design guide, 9 Dec): the target versions, their rows, which
 * version each level uses on the dashboards, and every change. Leadership reads it, so a version picked or a target
 * changed here shows there at once. The sample is planned from the dashboards' own applications.
 */
import { useSyncExternalStore } from 'react';
import { TODAY } from './data';
import { targetsSnapshot } from '../../insights/store';
import { BY_QUARTER, HAS_REVENUE, LEVELS, fyLabel, intakeMonth, monthLabel, quarterLabel, type Level } from './leadership';

export type Measure = 'apps' | 'enrol' | 'rev';
export type TVersion = {
  id: string;
  name: string;
  kind: 'AOP' | 'Revision';
  projection: boolean;
  status: 'Published' | 'Draft';
  /** The day a published version is in use from. */
  from?: string;
  by: string;
  /** The day it was published (or started, for a draft). */
  at: string;
  /** The version a revision or a draft was made from. */
  madeFrom?: string;
  /** A projection's sales region. */
  region?: string;
};
/** One target: a key at a level, for a month (or a quarter, three months) of a financial year. */
export type TRow = { id: string; version: string; level: Level; key: string; fy: number; months: number[]; apps: number | null; enrol: number | null; rev: number | null };
export type TLog = { id: string; at: string; who: string; version?: string; text: string };
export type TState = { versions: TVersion[]; rows: TRow[]; inUse: Partial<Record<Level, string>>; log: TLog[] };

/**
 * 14 Dec (Jovial: platform data, not a sample): the versions and targets the platform holds (the GSP target versions,
 * uploaded from the templates), read into this page's shape: a version per platform version, a row per target, by
 * level, name and the months of its financial year; the log from the platform's.
 */
const LEVEL_KEY: Record<string, Level> = { Company: 'company', 'Sales region': 'region', BDM: 'bdm', RP: 'rp', Destination: 'destination', University: 'university', IP: 'ip' };
let rid = 0;
const nextId = (p: string) => `${p}${(++rid).toString(36)}`;
const stampOf = (t: number | string) => {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
function seed(): TState {
  const snap = targetsSnapshot();
  const rows: TRow[] = [];
  const versions: TVersion[] = snap.versions.map((v) => ({
    id: v.id,
    name: v.name,
    kind: v.kind,
    projection: !!v.projection,
    status: v.status,
    from: v.status === 'Published' ? v.from : undefined,
    by: v.published?.by ?? v.by,
    at: v.published ? stampOf(v.published.at) : stampOf(v.at),
    madeFrom: v.base,
    region: v.projection ? v.rows.find((r) => r.level === 'Sales region')?.name : undefined,
  }));
  snap.versions.forEach((v) =>
    v.rows.forEach((r) => {
      const level = LEVEL_KEY[r.level];
      if (!level || !r.months.length) return;
      const fm = r.months.map((m) => intakeMonth(new Date(`${m}-01T12:00:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })));
      const val = (k: string) => (r.values[k] === undefined ? null : r.values[k]);
      rows.push({ id: nextId('t'), version: v.id, level, key: r.name.replace(/ \(rp-[^)]+\)$/, ''), fy: fm[0].fy, months: fm.map((m) => m.i), apps: val('received'), enrol: val('enrolled'), rev: val('revenue') });
    }),
  );
  const log: TLog[] = snap.log
    .filter((l) => l.area === 'targets')
    .map((l) => ({ id: nextId('l'), at: stampOf(l.at), who: l.by, version: l.versionId, text: l.text.startsWith(`${l.by} `) ? l.text.slice(l.by.length + 1) : l.text }));
  return { versions, rows, inUse: {}, log };
}

let state: TState | null = null;
const subs = new Set<() => void>();
const get = () => (state ??= seed());
export function setTargets(fn: (s: TState) => TState) {
  state = fn(get());
  subs.forEach((f) => f());
}
export const useTargets = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    get,
    get,
  );
export const targetsNow = get;

/* ---------- Reading ---------- */

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dayText = (iso: string) => `${Number(iso.slice(8, 10))} ${MON[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
export const kindText = (v: TVersion) => (v.projection ? 'Projection' : v.kind);

/** The version a level follows when none is picked: the latest published one in use today that isn't a projection. */
export const defaultVersion = (s: TState) =>
  [...s.versions].filter((v) => v.status === 'Published' && !v.projection && (v.from ?? '') <= TODAY).sort((a, b) => (b.from ?? '').localeCompare(a.from ?? ''))[0];
/** The version a level compares against on the dashboards. */
export const versionFor = (s: TState, level: Level) => s.versions.find((v) => v.id === s.inUse[level] && v.status === 'Published') ?? defaultVersion(s);
/** A version's name in a dropdown: the name only, with "· In use", "· Draft" or "· Projection". */
export const labelOf = (s: TState, v: TVersion) => `${v.name}${v.status === 'Draft' ? ' · Draft' : v.projection ? ' · Projection' : v.id === defaultVersion(s)?.id ? ' · In use' : ''}`;
export const rowsOf = (s: TState, id: string) => s.rows.filter((r) => r.version === id);

/** The rows by version, level, key and year, built once per change (Leadership asks thousands of times a render). */
const indexes = new WeakMap<TRow[], Map<string, TRow[]>>();
const rowsAt = (s: TState, vid: string, level: Level, key: string, fy: number) => {
  let ix = indexes.get(s.rows);
  if (!ix) {
    ix = new Map();
    for (const r of s.rows) {
      const k = `${r.version}|${r.level}|${r.key}|${r.fy}`;
      const list = ix.get(k);
      if (list) list.push(r);
      else ix.set(k, [r]);
    }
    indexes.set(s.rows, ix);
  }
  return ix.get(`${vid}|${level}|${key}|${fy}`) ?? [];
};

/** A target for a period (months of a year): the rows inside it, summed; null when none has one. */
export function targetOf(s: TState, vid: string, level: Level, key: string, measure: Measure, fy: number, months: number[]): number | null {
  let n: number | null = null;
  for (const r of rowsAt(s, vid, level, key, fy)) {
    if (!r.months.every((m) => months.includes(m))) continue;
    const x = r[measure];
    if (x !== null) n = (n ?? 0) + x;
  }
  return n;
}
/** A quarter's target in its first month (a quarter level's monthly view): never split. */
export const quarterIn = (s: TState, vid: string, level: Level, key: string, measure: Measure, fy: number, month: number) =>
  month % 3 === 0 ? rowsAt(s, vid, level, key, fy).find((r) => r.months.length === 3 && r.months[0] === month)?.[measure] ?? null : null;
/** How many of a level's keys have a target in a year. */
export const coverageOf = (s: TState, vid: string, level: Level, keys: string[], fy: number) => keys.filter((k) => rowsAt(s, vid, level, k, fy).length > 0).length;

/* ---------- Changing ---------- */

const stamp = () => {
  const d = new Date();
  return `${TODAY}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
export const logged = (s: TState, who: string, text: string, version?: string): TState => ({ ...s, log: [{ id: nextId('l'), at: stamp(), who, version, text }, ...s.log] });
export const newId = (p: string) => nextId(p);
export const nowStamp = stamp;

/* ---------- Reading an uploaded file (Jovial, 15 Dec) ---------- */

/** A target read from a file, with the line it came from. */
export type ReadRow = { line: number; level: Level; key: string; fy: number; months: number[]; apps: number | null; enrol: number | null; rev: number | null };
export type ReadResult = {
  /** Why the whole file can't be read (no lines are taken). */
  error?: string;
  rows: ReadRow[];
  /** Lines left out, each with its reason. */
  left: { line: number; why: string }[];
  /** Names with periods the file has no line for, per year. */
  missing: { level: Level; key: string; fy: number; periods: string[] }[];
};
const norm = (x: string) => x.trim().toLowerCase().replace(/\s+/g, ' ');
/** "Apr–Jun 26" and "Apr-Jun 26" read the same. */
const normPeriod = (x: string) => norm(x).replace(/[-‐‑‒—]/g, '–');

/**
 * An uploaded targets file (the template's columns: Level, Name, Period, Applications, Enrolments, Revenue (AUD)) read
 * into targets: every level, name and period checked against what the dashboards know (`keysOf`, the years `fys`), and
 * every number checked. A line that doesn't fit is left out with its reason; a name missing some of its periods is
 * listed. A projection plans its sales region's enrolments only.
 */
export function readTargetsCsv(
  table: string[][],
  ctx: { keysOf: Record<Level, string[]>; fys: number[]; projectionRegion?: string },
): ReadResult {
  const out: ReadResult = { rows: [], left: [], missing: [] };
  const head = (table[0] ?? []).map(norm);
  const col = (...names: string[]) => head.findIndex((h) => names.some((n) => h === n || h.startsWith(`${n} `) || h.startsWith(`${n}(`)));
  const ix = { level: col('level'), name: col('name'), period: col('period'), apps: col('applications'), enrol: col('enrolments', 'enrollments'), rev: col('revenue') };
  const lack = (['level', 'name', 'period'] as const).filter((k) => ix[k] < 0);
  if (lack.length) {
    out.error = `The file has no ${lack.map((k) => k.charAt(0).toUpperCase() + k.slice(1)).join(', ')} column. Start from Download template.`;
    return out;
  }
  if (ix.apps < 0 && ix.enrol < 0 && ix.rev < 0) {
    out.error = 'The file has no Applications, Enrolments or Revenue (AUD) column. Start from Download template.';
    return out;
  }
  // every month and quarter of the years the page offers, as the template writes them
  const periods = new Map<string, { fy: number; months: number[]; quarter: boolean; label: string }>();
  ctx.fys.forEach((fy) => {
    for (let i = 0; i < 12; i++) periods.set(normPeriod(monthLabel({ fy, i })), { fy, months: [i], quarter: false, label: monthLabel({ fy, i }) });
    for (let q = 0; q < 4; q++) periods.set(normPeriod(quarterLabel(fy, q)), { fy, months: [q * 3, q * 3 + 1, q * 3 + 2], quarter: true, label: quarterLabel(fy, q) });
  });
  const seen = new Map<string, number>();
  table.slice(1).forEach((cells, k) => {
    const line = k + 2;
    const cell = (i: number) => (i >= 0 ? (cells[i] ?? '').trim() : '');
    if (cells.every((c) => !c.trim())) return;
    const leave = (why: string) => out.left.push({ line, why });
    const lv = LEVELS.find((l) => norm(l.label) === norm(cell(ix.level)) || norm(l.head) === norm(cell(ix.level)));
    if (!lv) return leave(cell(ix.level) ? `“${cell(ix.level)}” isn’t a level` : 'No level');
    const name = cell(ix.name);
    const key = ctx.keysOf[lv.key].find((x) => norm(x) === norm(name));
    if (!key) return leave(name ? (lv.key === 'company' ? `“${name}” isn’t the company’s name` : `“${name}” isn’t one of the ${lv.plural} the dashboards know`) : 'No name');
    const pText = cell(ix.period);
    const p = periods.get(normPeriod(pText));
    if (!p) return leave(pText ? `“${pText}” isn’t a month or quarter of ${ctx.fys.map(fyLabel).join(', ')}` : 'No period');
    const byQ = BY_QUARTER.includes(lv.key);
    if (byQ && !p.quarter) return leave(`${lv.label} targets are set by the quarter; “${pText}” is a month`);
    if (!byQ && p.quarter) return leave(`${lv.label} targets are set by the month; “${pText}” is a quarter`);
    if (ctx.projectionRegion !== undefined && (lv.key !== 'region' || key !== ctx.projectionRegion)) return leave(`A projection plans ${ctx.projectionRegion} only`);
    const nums: Record<'apps' | 'enrol' | 'rev', number | null> = { apps: null, enrol: null, rev: null };
    const words = { apps: 'Applications', enrol: 'Enrolments', rev: 'Revenue (AUD)' };
    for (const m of ['apps', 'enrol', 'rev'] as const) {
      const t = cell(ix[m]).replace(/^AUD\s*/i, '');
      if (!t) continue;
      if (!/^\d{1,3}(,\d{3})*(\.\d+)?$|^\d+(\.\d+)?$/.test(t)) return leave(`${words[m]} is “${cell(ix[m])}”, not a number`);
      if (m !== 'rev' && t.includes('.')) return leave(`${words[m]} is “${cell(ix[m])}”, not a whole number`);
      nums[m] = Number(t.replace(/,/g, ''));
    }
    if (nums.rev !== null && !HAS_REVENUE.includes(lv.key)) return leave(`Revenue isn’t planned at the ${lv.label} level`);
    if (ctx.projectionRegion !== undefined) (nums.apps = null), (nums.rev = null);
    if (nums.apps === null && nums.enrol === null && nums.rev === null) return leave(ctx.projectionRegion !== undefined ? 'No enrolments on the line' : 'No number on the line');
    const id = `${lv.key}|${key}|${p.fy}|${p.months.join(',')}`;
    if (seen.has(id)) return leave(`The same target is on line ${seen.get(id)}`);
    seen.set(id, line);
    out.rows.push({ line, level: lv.key, key, fy: p.fy, months: p.months, ...nums });
  });
  // the periods a name has no line for, in the years it has lines for
  const groups = new Map<string, ReadRow[]>();
  out.rows.forEach((r) => {
    const g = `${r.level}|${r.key}|${r.fy}`;
    groups.set(g, [...(groups.get(g) ?? []), r]);
  });
  groups.forEach((rs) => {
    const { level, key, fy } = rs[0];
    const all = BY_QUARTER.includes(level) ? [0, 1, 2, 3].map((q) => ({ months: [q * 3], label: quarterLabel(fy, q) })) : Array.from({ length: 12 }, (_, i) => ({ months: [i], label: monthLabel({ fy, i }) }));
    const gaps = all.filter((x) => !rs.some((r) => r.months[0] === x.months[0])).map((x) => x.label);
    if (gaps.length) out.missing.push({ level, key, fy, periods: gaps });
  });
  return out;
}

/** What a file changes against a version: each target new, changed (with what it was) or the same. */
export function changesOf(s: TState, baseId: string | undefined, rows: ReadRow[]) {
  const base = baseId ? rowsOf(s, baseId) : [];
  const find = (r: ReadRow) => base.find((b) => b.level === r.level && b.key === r.key && b.fy === r.fy && b.months.join() === r.months.join());
  return rows.map((r) => {
    const b = find(r);
    const kind: 'new' | 'changed' | 'same' = !b ? 'new' : b.apps !== r.apps || b.enrol !== r.enrol || b.rev !== r.rev ? 'changed' : 'same';
    return { row: r, was: b, kind };
  });
}
