import type { FxWeek } from '../admin/data/config';
import { lineAud } from './money';
import { useMemo, useState, type ReactNode } from 'react';
import { SelectInput } from '../components/forms';
import { PageHead, downloadCsv } from '../institution/records/parts';
import { Button } from '../components/Button';
import type { InstitutionPartner } from '../institution/data/records';
import type { Result, Tx } from '../finance/commission/engine';
import { PAID_ONLY, paidOnly } from './money';
import { ctxUnis, ipName } from '../finance/commission/store';
import { STATUS } from '../data/applications';
import type { Reporting, RepApp } from './data';
import { applyFilters, expected, fyMonths, fyOf, groupBy, isLive, milestoneOf, monthText, msOf, pct, rate, reachedAt, series, stageRates, type Filters, type InsightSettings } from './metrics';
import { COUNT_METRICS, TARGET_METRICS, nameText, entityOf, figure, inScope, metricName, revenueFigure, QUARTERS, REVENUE, REVENUE_LEVELS, TARGET_LEVELS, targetFor, type Figure, type TargetCtx, type TargetLevel, type TargetVersion } from './targets';
import { TargetMeter, TargetMoney } from './TargetMeter';
import { Card, CsvButton, Drill, FilterBar, Num, Seg, Split, Table, Tabs, useDrill, type Col } from './parts';
import { tabList, type TabOf } from './access';

/* ---------- a month × something table, with the financial year's quarters and total ---------- */
type Period = { key: string; label: string; months: string[]; tip?: string };
const monShort = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString('en-US', { month: 'short' });
function periodsOf(fy: number, s: InsightSettings): Period[] {
  const ms = fyMonths(fy, s.fyStartMonth);
  // UI review D4 (8 Dec): a quarter reads "Apr–Jun 26", its financial-year name ("Q1 FY27") in the heading's tooltip
  const qs = QUARTERS.map(([q, mm], i) => {
    const months = ms.filter((m) => mm.includes(+m.slice(5)));
    const last = months[months.length - 1] ?? '';
    return { key: q, label: `${monShort(months[0])}–${monShort(last)} ${last.slice(2, 4)}`, months, tip: `Q${i + 1} FY${String(fy).slice(2)}` };
  });
  return [...ms.map((m) => ({ key: m, label: monthText(m), months: [m] })), ...qs, { key: 'fy', label: `FY${String(fy).slice(2)}`, months: ms }];
}
export type Section = { title: string; sub?: string; head: string[]; rows: (string | number)[][]; node: ReactNode };

/** One section: rows × periods, each cell a number from the applications in it. */
/**
 * One section: rows × periods, each cell a number from the applications in it. Jovial, 3 Dec: a cell with a second
 * figure (a share, a part of a whole) shows the main number, and the second smaller and muted beneath it (`main`,
 * `sub`), never "14 · 61%" wrapping on one line; `text` is what the CSV holds.
 */
function matrix(title: string, sub: string, rowName: string, keys: string[], periods: Period[], cell: (k: string, p: Period) => { text: string; apps?: RepApp[]; v?: number; node?: ReactNode; main?: string; sub?: string }, n: (l: RepApp[], t: string, text: string) => ReactNode): Section {
  const head = [rowName, ...periods.map((p) => p.label)];
  const rows = keys.map((k) => [k, ...periods.map((p) => cell(k, p).text)]);
  type R = { k: string };
  const cols: Col<R>[] = [{ h: rowName, v: (r) => r.k }, ...periods.map((p): Col<R> => ({ h: p.label, n: true, tip: p.tip, csv: (r) => cell(r.k, p).text, v: (r) => {
    const c = cell(r.k, p);
    if (c.node) return c.node;
    const main = c.main ?? c.text;
    const num = c.apps ? n(c.apps, `${r.k}, ${p.label}`, main) : main;
    return c.sub ? <Split main={num} sub={c.sub} /> : num;
  } }))];
  // D21 (8 Dec): a row with nothing to count in any period is left out, and a table with none says so
  const kept = keys.filter((k) => periods.some((p) => { const t = cell(k, p).text; return t !== '' && t !== '—'; }));
  return { title, sub, head, rows, node: <Table rows={kept.map((k) => ({ k }))} cols={cols} rowKey={(r) => r.k} empty="No data for these filters." /> };
}

/** A commission line's intake ("Feb 2027") as a month key (2027-02). */
const intakeMonth = (x: string) => {
  const d = new Date(`1 ${x}`);
  return isNaN(d.getTime()) ? x.slice(0, 7) : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
type Tab = TabOf<'leadership'>;
/**
 * Leadership (round 5, 18 Nov): Lav's Leadership pack and country report, and Matt's IP views. Periods follow the
 * course start (commencement month), the financial year from the settings. Jovial, 3 Dec: no "Download the pack"; each table has its own CSV.
 */
export function Leadership({ d, s, f, setF, now, tg, picker, versions, names, res, ips, fx, tabs = tabList('leadership') }: { /** 8 Dec: the tabs this role sees (Admin › Permission Roles › Dashboards). */ tabs?: [Tab, string][]; d: Reporting; s: InsightSettings; f: Filters; setF: (f: Filters) => void; now: number; tg: TargetCtx; picker: ReactNode; versions: TargetVersion[]; names: Record<TargetLevel, string[]>; res: Result; ips: InstitutionPartner[]; fx: FxWeek[] }) {
  // Jovial, 18 Nov: every amount in AUD at this week's rates (Admin › Currency exchange), as the Finance tabs
  const aud = useMemo(() => audOf(fx), [fx]);
  const [want, setTab] = useState<Tab>(tabs[0][0]);
  const tab: Tab = tabs.some(([t]) => t === want) ? want : tabs[0][0];
  const apps = useMemo(() => applyFilters(d, f), [d, f]);
  // 3 Dec: targets count unique students by intake; the period's months come from the intake filter or a table's own periods
  const base = useMemo(() => applyFilters(d, { ...f, intake: [] }), [d, f]);
  const { drill, open, close } = useDrill();
  const n = (l: RepApp[], t: string, text?: string) => <Num apps={l} open={open} title={t}>{text}</Num>;
  // D20 (8 Dec): one toolbar under the filter card: the tabs on the left; the year, periods and targets on the right
  const thisFy = +fyOf(new Date(now).toISOString().slice(0, 7), s.fyStartMonth).fy.slice(2) + 2000;
  const [fy, setFy] = useState(thisFy);
  const [view, setView] = useState<'quarter' | 'month'>('quarter');
  return (
    <div className="ins">
      <PageHead title="Leadership" lead="The Leadership pack, a country's report and the IP team's views, by course start." />
      <FilterBar d={d} f={f} set={setF} />
      <div className="ins-toolbar">
        <Tabs label="Leadership dashboards" value={tab} items={tabs} onPick={setTab} />
        <span className="ins-toolbar__end">
          {tab === 'pack' && (
            <>
              <Seg label="Financial year" value={String(fy)} items={[thisFy - 1, thisFy, thisFy + 1].map((y) => [String(y), `FY${String(y).slice(2)}`] as [string, string])} onPick={(v) => setFy(+v)} />
              <Seg label="Periods" value={view} items={[['quarter', 'Quarterly'], ['month', 'Monthly']]} onPick={setView} />
            </>
          )}
          {tab !== 'ip' && picker}
        </span>
      </div>
      {tab === 'pack' && <Pack d={d} apps={apps} base={base} s={s} now={now} tg={tg} res={res} n={n} aud={aud} f={f} fy={fy} view={view} />}
      {tab === 'targets' && <ByLevel apps={apps} base={base} tg={tg} names={names} n={n} />}
      {tab === 'country' && <Country d={d} apps={apps} base={base} s={s} now={now} tg={tg} versions={versions} res={res} n={n} aud={aud} />}
      {tab === 'ip' && <IpTeam apps={apps} s={s} ips={ips} n={n} />}
      <Drill open={!!drill} title={drill?.title ?? ''} apps={drill?.apps ?? []} d={d} s={s} now={now} onClose={close} />
    </div>
  );
}
type N = (l: RepApp[], t: string, text?: string) => ReactNode;
const students = (l: RepApp[]) => new Set(l.map((a) => a.student)).size;
/** The applications whose course starts in a period. */
const inP = (l: RepApp[], p: Period) => l.filter((a) => p.months.includes(a.intake));

/** A figure in a table cell, for a period of the table: actual / target · %, the forecast under it (v3). */
const cellOf = (tg: TargetCtx, x: Figure, n: N, title: string) => ({
  text: `${x.actual.length}${x.target !== null && !x.hidden ? ` / ${x.target}` : ''}${x.forecast !== null && x.forecast - x.actual.length >= 0.5 ? ` (forecast ${Math.round(x.forecast)})` : ''}`,
  apps: x.actual,
  node: <TargetMeter compact actual={x.actual.length} actualNode={n(x.actual, title)} target={x.target} forecast={x.forecast} periods={x.periods} version={tg.v?.name} hidden={x.hidden} />,
});
function Pack({ d, apps, base, s, now, tg, res, n, aud, f, fy, view }: { d: Reporting; apps: RepApp[]; base: RepApp[]; s: InsightSettings; now: number; tg: TargetCtx; res: Result; n: N; aud: Aud; f: Filters; fy: number; view: 'quarter' | 'month' }) {
  // Jovial, 7 Dec: the pack by month or by quarter (each with the year), one switch for every section (D20: in the toolbar)
  const all = periodsOf(fy, s);
  const P = all.filter((p) => (view === 'month' ? p.months.length === 1 : p.months.length > 1) || p.key === 'fy');
  const Q = P;
  // Jovial, 7 Dec: a rate for a period whose courses haven't all started yet is still moving: shown muted, "in progress"
  const thisMonth = new Date(now).toISOString().slice(0, 7);
  const open = (p: Period) => p.months[p.months.length - 1] >= thisMonth;
  const regions = [...new Set(apps.map((a) => a.region))].sort();
  const dests = [...new Set(apps.map((a) => a.dest))].sort();
  const enr = msOf(s, 'enrolled'), visa = msOf(s, 'visa');
  const by = (k: 'region' | 'dest', v: string) => apps.filter((a) => a[k] === v);
  const enrolled = (l: RepApp[]) => l.filter((a) => reachedAt(a, enr.status) !== undefined);
  const sections: Section[] = [
    matrix('Priority IP share by sales region', `Priority applications, of all: the university lists the student’s current country as a priority country · target ${s.priorityTarget}% (Dashboard settings)`, 'Sales region', regions, Q, (r, p) => {
      const l = inP(by('region', r), p);
      const y = l.filter((a) => a.priority);
      return { text: l.length ? `${pct(rate(y.length, l.length), 0)} (${y.length}/${l.length})` : '—', main: pct(rate(y.length, l.length), 0), sub: l.length ? `${y.length} of ${l.length}` : '', apps: y };
    }, n),
    matrix('Destination diversity', 'Applications by destination, share of the period', 'Destination', dests, P, (k, p) => {
      const all = inP(apps, p);
      const l = all.filter((a) => a.dest === k);
      return { text: l.length ? `${l.length} · ${pct(rate(l.length, all.length), 0)}` : '—', main: String(l.length), sub: l.length ? pct(rate(l.length, all.length), 0) : '', apps: l };
    }, n),
    matrix('Destination targets', `Enrolments (unique students) against ${tg.v?.name ?? 'no version'} (Destination level) · actual / target · share reached, the forecast under it`, 'Destination', dests, Q, (k, p) => cellOf(tg, figure(tg, base, 'Destination', k, 'enrolled', p.months), n, `${k}, ${p.label}: enrolled`), n),
    rpCos(linesFor(res.txs, d, apps, f), regions, P, s, aud),
    matrix('App to enrolment conversion by sales region', 'Unique students: enrolled ÷ applied', 'Sales region', regions, P, (r, p) => {
      const l = inP(by('region', r), p);
      const e = enrolled(l);
      const v = l.length ? pct(rate(students(e), students(l))) : '—';
      return { text: open(p) && l.length ? `${v} (in progress)` : v, apps: e, ...(open(p) && l.length ? { node: <Split main={<span className="ins-dim">{n(e, `${r}, ${p.label}: enrolled`, v)}</span>} sub="in progress" /> } : {}) };
    }, n),
    matrix('BDM performance', 'Unique student applications · enrolments', 'Application BDM', [...new Set(apps.map((a) => a.bdm))].sort(), Q, (b, p) => {
      const l = inP(apps.filter((a) => a.bdm === b), p);
      return { text: `${students(l)} · ${students(enrolled(l))}`, main: String(students(l)), sub: l.length ? `${students(enrolled(l))} enrolled` : '', apps: l };
    }, n),
    matrix('BDM target vs actual', `Enrolments (unique students) against ${tg.v?.name ?? 'no version'} · actual / target · share reached, the forecast under it`, 'Application BDM', [...new Set(apps.map((a) => a.bdm))].sort(), Q, (b, p) => cellOf(tg, figure(tg, base, 'BDM', b, 'enrolled', p.months), n, `${b}, ${p.label}: enrolled`), n),
    matrix('Visa pass rate by sales region', 'Granted ÷ (granted + refused)', 'Sales region', regions, P, (r, p) => {
      const l = inP(by('region', r), p);
      const g = l.filter((a) => reachedAt(a, visa.status) !== undefined);
      const x = l.filter((a) => a.end?.kind === s.visaRefused);
      const v = g.length + x.length ? pct(rate(g.length, g.length + x.length), 0) : '—';
      return { text: open(p) && v !== '—' ? `${v} (in progress)` : v, apps: g, ...(open(p) && v !== '—' ? { node: <Split main={<span className="ins-dim">{n(g, `${r}, ${p.label}: visa granted`, v)}</span>} sub="in progress" /> } : {}) };
    }, n),
    matrix('Applications per student', 'Applications ÷ unique students', 'Sales region', regions, P, (r, p) => {
      const l = inP(by('region', r), p);
      return { text: l.length ? (l.length / students(l)).toFixed(2) : '—', apps: l };
    }, n),
    activeRps(d, apps, s, now, f),
  ];
  return (
    <>
      {sections.map((x) => (
        <Card key={x.title} title={x.title} sub={x.sub} flush action={<Button variant="secondary" size="sm" onClick={() => downloadCsv(`${x.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-fy${String(fy).slice(2)}.csv`, [x.head, ...x.rows])}>Download CSV</Button>}>
          {x.node}
        </Card>
      ))}
    </>
  );
}
/** RP COS % by sales region and course start: what RPs earn ÷ what GSP earns, from the commission lines that count. */
function rpCos(txs: Tx[], regions: string[], P: Period[], s: InsightSettings, aud: Aud): Section {
  // Jovial, 7 Dec: paid lines only (as Finance › IP and RP analysis), for the applications the filter bar keeps
  const lines = txs.filter(paidOnly);
  const month = (t: Tx) => intakeMonth(t.intake);
  const cell = (r: string, p: Period) => {
    const l = lines.filter((t) => t.region === r && p.months.includes(month(t)));
    // Lav, 19 Nov: standard and additional commission only, on both sides (bonuses out)
    const uni = l.filter((t) => t.side === 'uni' && s.cosTypes.includes(t.type)).reduce((a, t) => a + lineAud(t, aud), 0);
    const rp = l.filter((t) => t.side === 'rp' && s.cosTypes.includes(t.type)).reduce((a, t) => a + lineAud(t, aud), 0);
    return uni ? pct(rp / uni, 0) : '—';
  };
  const head = ['Sales region', ...P.map((p) => p.label)];
  const rows = regions.map((r) => [r, ...P.map((p) => cell(r, p))]);
  type R = { r: string };
  const cols: Col<R>[] = [{ h: 'Sales region', v: (x) => x.r }, ...P.map((p): Col<R> => ({ h: p.label, n: true, tip: p.tip, v: (x) => cell(x.r, p) }))];
  const kept = regions.filter((r) => P.some((p) => cell(r, p) !== '—'));
  return { title: 'RP cost of sales % by sales region', sub: `RP ÷ GSP commission on the enrolments starting in the period: ${s.cosTypes.join(' and ').toLowerCase()} only (bonuses out); paid lines only, for the applications the filters keep`, head, rows, node: <Table rows={kept.map((r) => ({ r }))} cols={cols} rowKey={(x) => x.r} empty="No paid lines for these filters." /> };
}
/**
 * Active RPs (Jovial, 7 Dec): a registered RP (its record's status in Dashboard settings) is active when it sent at
 * least one application in the last N months (a Dashboard setting, 12); "with enrolments": one of those applications'
 * students enrolled in the same months. The RPs follow the filter bar (sales region, source country, RP), the
 * applications every filter.
 */
function activeRps(d: Reporting, apps: RepApp[], s: InsightSettings, now: number, f: Filters): Section {
  const since = new Date(now);
  since.setMonth(since.getMonth() - s.activeRpMonths);
  const start = since.getTime();
  const enr = msOf(s, 'enrolled');
  const rps = d.rps.filter((r) => (!f.region.length || f.region.includes(r.region)) && (!f.country.length || f.country.includes(r.country)) && (!f.rp.length || f.rp.includes(r.id) || f.rp.includes(r.name)));
  const regions = [...new Set(rps.map((r) => r.region))].sort();
  const rows = regions.map((g) => {
    const all = rps.filter((r) => r.region === g && s.registeredStatuses.includes(r.status));
    const act = all.filter((r) => apps.some((a) => a.rp === r.id && a.created >= start && a.created <= now));
    const gave = act.filter((r) => apps.some((a) => a.rp === r.id && (reachedAt(a, enr.status) ?? 0) >= start));
    return [g, all.length, act.length, pct(rate(act.length, all.length), 0), gave.length, pct(rate(gave.length, all.length), 0)];
  });
  const head = ['Sales region', 'Registered RPs', 'Active RPs', 'Active %', 'Active with enrolments', 'With enrolments %'];
  type R = (string | number)[];
  const cols: Col<R>[] = head.map((h, i) => ({ h, n: i > 0, v: (r) => r[i] }));
  return { title: 'Active RPs', sub: `Registered: RPs whose record is ${s.registeredStatuses.join(' or ')} · Active: at least one application in the last ${s.activeRpMonths} months · With enrolments: a student enrolled in those months (Dashboard settings)`, head, rows, node: <Table rows={rows} cols={cols} rowKey={(r) => String(r[0])} /> };
}

/**
 * The commission lines for the applications the filter bar keeps (Jovial, 7 Dec: nothing ignores the filter bar). A
 * line for a portal application counts when that application is kept; a line the portal has no application for (the
 * commission store's own enrolments) counts when its sales region, university and RP pass the filters.
 */
function linesFor(txs: Tx[], d: Reporting, apps: RepApp[], f: Filters): Tx[] {
  const known = new Set(d.apps.map((a) => a.id));
  const kept = new Set(apps.map((a) => a.id));
  return txs.filter((t) => (known.has(t.app) ? kept.has(t.app) : (!f.region.length || f.region.includes(t.region)) && (!f.uni.length || f.uni.includes(t.uniName)) && (!f.rp.length || f.rp.includes(t.rpName))));
}

/* A country's report (Lav's Bangladesh FY27): app generation against targets, forecast, payables, P&L lines */
function Country({ d, apps, base, s, now, tg, versions, res, n, aud }: { d: Reporting; apps: RepApp[]; base: RepApp[]; s: InsightSettings; now: number; tg: TargetCtx; versions: TargetVersion[]; res: Result; n: N; aud: Aud }) {
  const projections = versions.filter((v) => v.projection);
  const regions = [...new Set(d.apps.map((a) => a.region))].sort();
  const [proj, setProj] = useState(projections[0]?.id ?? '');
  // 4 Dec (no names in code): opens on the sales region the first projection is for, else the first region
  const projRegion = projections[0]?.rows.find((r) => r.level === 'Sales region' && regions.includes(r.name))?.name;
  const [region, setRegion] = useState(projRegion ?? regions[0]);
  const l = apps.filter((a) => a.region === region);
  const fy = +fyOf(new Date(now).toISOString().slice(0, 7), s.fyStartMonth).fy.slice(2) + 2000;
  const P = periodsOf(fy, s);
  const enr = msOf(s, 'enrolled');
  const rates = useMemo(() => stageRates(d.apps.filter((a) => a.region === region), s, now), [d, region, s, now]);
  // app generation by intake
  type G = { k: string; cells: (p: Period) => ReactNode; csv: (p: Period) => string | number };
  const gen: G[] = [
    // 3 Dec: the region's targets with pace, unique students (a deferral once), each period with its own pace
    ...(['received', 'enrolled'] as const).map((k): G => ({
      k: k === 'received' ? 'Unique applications vs target' : 'Enrolments vs target',
      cells: (p) => cellOf(tg, figure(tg, base, 'Sales region', region, k, p.months), n, `${region}, ${p.label}`).node,
      csv: (p) => cellOf(tg, figure(tg, base, 'Sales region', region, k, p.months), n, '').text,
    })),
    { k: 'Actual conversion', cells: (p) => pct(rate(students(inP(l, p).filter((a) => reachedAt(a, enr.status) !== undefined)), students(inP(l, p)))), csv: (p) => pct(rate(students(inP(l, p).filter((a) => reachedAt(a, enr.status) !== undefined)), students(inP(l, p)))) },
  ];
  const gcols: Col<G>[] = [{ h: region, v: (r) => r.k }, ...P.map((p): Col<G> => ({ h: p.label, n: true, v: (r) => r.cells(p), csv: (r) => r.csv(p) }))];
  // the last 12 weeks by BDM
  const weeks = series(l, (a) => a.created, 'week', now, s.reportWeeks);
  const bdms = [...new Set(l.map((a) => a.bdm))].sort();
  type W = { b: string };
  const wcols: Col<W>[] = [{ h: 'Application BDM', v: (r) => r.b }, ...weeks.map((w): Col<W> => ({ h: new Date(w.at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }), n: true, v: (r) => n(w.apps.filter((a) => a.bdm === r.b), `${r.b}, week of ${new Date(w.at).toLocaleDateString('en-GB')}`) }))];
  // forecast: this quarter and next, by stage
  const curQ = P.filter((p) => p.months.length === 3).find((p) => p.months.includes(new Date(now).toISOString().slice(0, 7))) ?? P[12];
  const nextQ = P.filter((p) => p.months.length === 3)[P.filter((p) => p.months.length === 3).indexOf(curQ) + 1];
  const fc = (q?: Period) => {
    if (!q) return null;
    const live = l.filter((a) => q.months.includes(a.intake) && isLive(a));
    type F = { m: string; label: string };
    const rows: F[] = s.milestones.map((m) => ({ m: m.key, label: m.label }));
    const cols: Col<F>[] = [
      { h: 'Stage', v: (r) => r.label },
      ...q.months.map((mo): Col<F> => ({ h: monthText(mo), n: true, v: (r) => n(live.filter((a) => a.intake === mo && milestoneOf(a, s.milestones).key === r.m), `${monthText(mo)}: ${r.label}`) })),
      { h: 'Conversion to enrolment', n: true, v: (r) => pct(rates.get(r.m) ?? 0) },
    ];
    const exp = expected(live, s, rates);
    const pv = versions.find((v) => v.id === proj);
    const cm = pv ? q.months.reduce((t, mo) => t + (targetFor(pv, 'Sales region', region, 'enrolled', [mo]) ?? 0), 0) || targetFor(pv, 'Sales region', region, 'enrolled', q.months) : null;
    return (
      <Card key={q.key} title={`${q.label} forecast`} sub={`Live applications starting in the quarter, by stage · expected enrolments ≈ ${exp.toFixed(1)} (each stage's conversion over the last ${s.forecastMonths} months)${cm !== null && cm !== undefined ? ` · country manager's projection ${cm}` : ''}`} flush>
        <Table rows={rows} cols={cols} rowKey={(r) => r.m} />
      </Card>
    );
  };
  // payables and P&L lines from the commission lines
  // Jovial, 8 Dec (Q21): paid lines only, as Finance and RP cost of sales % count
  const lines = res.txs.filter((t) => t.region === region && paidOnly(t));
  type L = { k: string; f: (t: Tx) => boolean; sign?: (t: Tx) => number };
  const pl: L[] = [
    { k: 'Direct commission revenue', f: (t) => t.side === 'uni' && s.directTypes.includes(t.type) },
    { k: 'Bonus and additional', f: (t) => t.side === 'uni' && !s.directTypes.includes(t.type) },
    { k: 'RP commission', f: (t) => t.side === 'rp' },
    // Lav, 19 Nov: revenue minus commission is gross profit; the P&L's other items are outside the portal
    { k: 'Gross profit', f: (t) => t.side === 'uni' || t.side === 'rp', sign: (t) => (t.side === 'rp' ? -1 : 1) },
  ];
  const Q = P.filter((p) => p.months.length === 3);
  const plCols: Col<L>[] = [{ h: 'Line (AUD)', v: (r) => r.k }, ...Q.map((q): Col<L> => ({ h: q.label, n: true, tip: q.tip, v: (r) => Math.round(lines.filter((t) => r.f(t) && q.months.includes(intakeMonth(t.intake))).reduce((a, t) => a + (r.sign ? r.sign(t) : 1) * lineAud(t, aud), 0)).toLocaleString('en-GB') }))];
  return (
    <>
      <div className="ins-acts">
        <span className="ins-note">Sales region</span>
        <Seg label="Sales region" value={region} items={regions.map((r) => [r, r] as [string, string])} onPick={setRegion} />
      </div>
      <Card title="App generation by intake" sub={`Targets: ${tg.v?.name ?? 'none'} (Sales region level) · unique students by intake · actual / target · share reached; enrolments' forecast under them`} flush>
        <Table rows={gen} cols={gcols} rowKey={(r) => r.k} />
      </Card>
      <Card title={`App generation, the last ${s.reportWeeks} weeks`} sub="By application BDM, by the week received" flush>
        <Table rows={bdms.map((b) => ({ b }))} cols={wcols} rowKey={(r) => r.b} />
      </Card>
      <div className="ins-acts">
        <span className="ins-note">Country manager's projection from</span>
        <SelectInput id="cr-proj" aria-label="Projection version" value={proj} placeholder="No projection" allowEmpty onChange={(e) => setProj(e.target.value)}>
          {projections.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </SelectInput>
      </div>
      {fc(curQ)}
      {fc(nextQ)}
      {/* Jovial, 8 Dec (Q20): no RP payables card */}
      <Card title="Quarterly gross profit" sub="Revenue minus commission, from the portal, by course start." info={`${PAID_ONLY}. The P&L has many more items outside the portal (Xero).`} flush>
        <Table rows={pl} cols={plCols} rowKey={(r) => r.k} />
      </Card>
    </>
  );
}

/*
 * Targets by level (Jovial, 3 Dec; v3): every level's applications, enrolments (with the forecast) and revenue (AUD at
 * the version's plan rates, booked, with what's expected), for the period (the intake filter, else this FY).
 */
function ByLevel({ apps, base, tg, names, n }: { apps: RepApp[]; base: RepApp[]; tg: TargetCtx; names: Record<TargetLevel, string[]>; n: N }) {
  const [level, setLevel] = useState<TargetLevel>(TARGET_LEVELS[0]);
  // the names with a target in the version first, then those with students in the period (no target), most first
  const withT = names[level].filter((x) => tg.v?.rows.some((r) => r.level === level && r.name === x));
  const keyOf = (a: RepApp) => entityOf(tg.keys, level, a);
  const busy = [...groupBy(apps.filter((a) => tg.months.includes(a.intake)), keyOf).entries()].sort((a, b) => b[1].length - a[1].length).map(([k]) => k).filter((k) => k && names[level].includes(k) && !withT.includes(k));
  const rows = [...withT, ...busy].map((k) => ({ k }));
  type R = { k: string };
  const money = REVENUE_LEVELS.includes(level);
  const yearCols: Col<R>[] = [
    { h: level, v: (r) => nameText(level, r.k), csv: (r) => r.k },
    ...COUNT_METRICS.map((m): Col<R> => ({
      h: m.col,
      n: true,
      v: (r) => { const x = figure(tg, base, level, r.k, m.key); return <TargetMeter compact actual={x.actual.length} actualNode={n(x.actual, `${r.k}: ${m.col.toLowerCase()}, unique students, ${tg.period}`)} target={x.target} forecast={x.forecast} periods={x.periods} version={tg.v?.name} hidden={x.hidden} />; },
      csv: (r) => cellOf(tg, figure(tg, base, level, r.k, m.key), n, '').text,
    })),
    ...(money
      ? [{
          h: metricName(REVENUE),
          n: true,
          v: (r: R) => <TargetMoney compact fig={revenueFigure(tg, level, r.k)} version={tg.v?.name} hidden={!inScope(tg.scope, level, r.k)} />,
          csv: (r: R) => { const x = revenueFigure(tg, level, r.k); return x ? `${Math.round(x.actual)}${x.target !== null ? ` / ${x.target}` : ''}${x.expected >= 1 ? ` (+${Math.round(x.expected)} expected)` : ''}` : ''; },
        }]
      : []),
  ];
  // Jovial, 8 Dec: split by quarter or month too: one measure at a time, a column per period and the year's total
  const [grain, setGrain] = useState<'year' | 'quarter' | 'month'>('year');
  const [metric, setMetric] = useState<string>(COUNT_METRICS[1]?.key ?? COUNT_METRICS[0].key);
  const metrics = [...COUNT_METRICS, ...(money ? TARGET_METRICS.filter((m) => m.key === REVENUE) : [])];
  const mk = metrics.some((m) => m.key === metric) ? metric : metrics[0].key;
  const mon = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString('en-US', { month: 'short' });
  const yy = (m: string) => m.slice(2, 4);
  const spans: { label: string; months: string[] }[] =
    grain === 'quarter'
      ? Array.from({ length: Math.ceil(tg.months.length / 3) }, (_, i) => tg.months.slice(i * 3, i * 3 + 3)).map((ms) => ({ label: `${mon(ms[0])}–${mon(ms[ms.length - 1])} ${yy(ms[ms.length - 1])}`, months: ms }))
      : grain === 'month'
        ? tg.months.map((m) => ({ label: `${mon(m)} ${yy(m)}`, months: [m] }))
        : [];
  // Jovial, 8 Dec (Q15): on Monthly, a month with no target of its own whose version sets the quarter shows the quarter's
  // target in the quarter's first month (the other two show no target)
  const quarterOf = (m: string) => {
    const q = QUARTERS.find(([, mm]) => mm.includes(+m.slice(5)));
    if (!q || q[1][0] !== +m.slice(5)) return null;
    return { months: q[1].map((x) => `${m.slice(0, 4)}-${String(x).padStart(2, '0')}`), label: `${mon(`${m.slice(0, 4)}-${String(q[1][0]).padStart(2, '0')}`)}–${mon(`${m.slice(0, 4)}-${String(q[1][2]).padStart(2, '0')}`)}` };
  };
  const quarterTarget = (r: R, m: string) => {
    const q = quarterOf(m);
    if (!q) return null;
    const t = mk === REVENUE ? revenueFigure(tg, level, r.k, q.months)?.target ?? null : figure(tg, base, level, r.k, mk, q.months).target;
    return t === null ? null : { t, label: q.label };
  };
  const cellFor = (r: R, months: string[], label: string) => (
    <>
      {cellOf1(r, months, label)}
      {grain === 'month' && months.length === 1 && (() => {
        const own = mk === REVENUE ? revenueFigure(tg, level, r.k, months)?.target ?? null : figure(tg, base, level, r.k, mk, months).target;
        const q = own === null ? quarterTarget(r, months[0]) : null;
        return q ? <span className="tgm__q">{`${q.label} target ${mk === REVENUE ? `AUD ${Math.round(q.t).toLocaleString('en-GB')}` : q.t.toLocaleString('en-GB')}`}</span> : null;
      })()}
    </>
  );
  const cellOf1 = (r: R, months: string[], label: string) =>
    mk === REVENUE ? (
      <TargetMoney compact fig={revenueFigure(tg, level, r.k, months)} version={tg.v?.name} hidden={!inScope(tg.scope, level, r.k)} />
    ) : (
      (() => {
        const x = figure(tg, base, level, r.k, mk, months);
        return <TargetMeter compact actual={x.actual.length} actualNode={n(x.actual, `${r.k}: ${metricName(mk).toLowerCase()}, ${label}`)} target={x.target} forecast={x.forecast} periods={x.periods} version={tg.v?.name} hidden={x.hidden} />;
      })()
    );
  const csvFor = (r: R, months: string[]) => {
    if (mk === REVENUE) {
      const x = revenueFigure(tg, level, r.k, months);
      return x ? `${Math.round(x.actual)}${x.target !== null ? ` / ${x.target}` : ''}` : '';
    }
    const x = figure(tg, base, level, r.k, mk, months);
    return `${x.actual.length}${x.target !== null ? ` / ${x.target}` : ''}`;
  };
  const cols: Col<R>[] =
    grain === 'year'
      ? yearCols
      : [
          { h: level, v: (r) => nameText(level, r.k), csv: (r) => r.k },
          ...spans.map((sp): Col<R> => ({ h: sp.label, n: true, v: (r) => cellFor(r, sp.months, sp.label), csv: (r) => csvFor(r, sp.months) })),
          { h: tg.period, n: true, v: (r) => cellFor(r, tg.months, tg.period), csv: (r) => csvFor(r, tg.months) },
        ];
  return (
    <Card
      title={`${level} targets, ${tg.period}`}
      sub={`${withT.length} of ${names[level].length} with a target in ${tg.v?.name ?? 'no version'} · unique students by intake (a deferral counts once), the enrolment forecast under them${money ? `; revenue by intake in AUD at ${tg.v?.name ?? 'this week'}’s plan rates, invoiced or paid, with what’s expected` : ''} · actual / target · share reached`}
      flush
      action={<span className="ins-acts"><Seg label="Level" value={level} items={TARGET_LEVELS.map((l) => [l, l] as [TargetLevel, string])} onPick={setLevel} /><CsvButton name={`targets-${level.toLowerCase().replace(/\W+/g, '-')}`} rows={rows} cols={cols} /></span>}
    >
      <div className="ins-acts ins-bylevel__view">
        <Seg label="Periods" value={grain} items={[['year', 'Year'], ['quarter', 'Quarterly'], ['month', 'Monthly']]} onPick={setGrain} />
        {grain !== 'year' && <Seg label="Measure" value={mk} items={metrics.map((m) => [m.key, m.col] as [string, string])} onPick={setMetric} />}
      </div>
      <div className={grain !== 'year' ? 'ins-bylevel--periods' : undefined}>
        <Table rows={rows} cols={cols} rowKey={(r) => r.k} empty="No targets or students at this level in the period." />
      </div>
    </Card>
  );
}

/* Matt: per IP, applications by stage; per IP team member, IPs by status */
function IpTeam({ apps, s, ips, n }: { apps: RepApp[]; s: InsightSettings; ips: InstitutionPartner[]; n: N }) {
  const uniIp = new Map(ctxUnis().map((u) => [u.id, ipName(u.ip) || u.name]));
  const byIp = [...groupBy(apps, (a) => uniIp.get(a.uni) ?? a.uni).entries()].sort((a, b) => b[1].length - a[1].length);
  const ms = s.milestones;
  type R = { k: string; l: RepApp[] };
  const cols: Col<R>[] = [
    { h: 'Institution partner', v: (r) => r.k },
    { h: 'Applications', n: true, v: (r) => n(r.l, `${r.k}: applications`) },
    ...ms.slice(1).map((m): Col<R> => ({ h: m.label, n: true, v: (r) => n(r.l.filter((a) => milestoneOf(a, ms).key === m.key && !a.end), `${r.k}: at ${m.label}`) })),
    { h: STATUS.closed.text, n: true, v: (r) => n(r.l.filter((a) => a.end), `${r.k}: ${STATUS.closed.text.toLowerCase()}`) },
  ];
  const statuses = [...new Set(ips.map((p) => p.status))];
  const rms = [...new Set(ips.map((p) => p.rm))].sort();
  type T = { rm: string };
  const tcols: Col<T>[] = [{ h: 'IP team member', v: (r) => r.rm }, ...statuses.map((st): Col<T> => ({ h: st, n: true, v: (r) => ips.filter((p) => p.rm === r.rm && p.status === st).length })), { h: 'All', n: true, v: (r) => ips.filter((p) => p.rm === r.rm).length }];
  return (
    <>
      <Card title="Applications per IP, by where they are" sub="An open application counts at the furthest stage it has reached" flush>
        <Table rows={byIp.map(([k, l]) => ({ k, l }))} cols={cols} rowKey={(r) => r.k} />
      </Card>
      <Card title="IPs per IP team member, by status" sub="From each institution partner's record (relationship manager and status)" flush>
        <Table rows={rms.map((rm) => ({ rm }))} cols={tcols} rowKey={(r) => r.rm} />
      </Card>
    </>
  );
}

type Aud = (amount: number, currency: string) => number;
/** An amount in AUD at the week's rates; a currency with no rate counts as nothing and is named, never as 1:1. */
function audOf(fx: FxWeek[]): Aud {
  const rows = fx[0]?.rows ?? [];
  return (amount, cur) => (cur === 'AUD' ? amount : amount * (rows.find((r) => r.code === cur)?.aud ?? 0));
}
