import type { FxWeek } from '../admin/data/config';
import { useMemo, useState, type ReactNode } from 'react';
import { SelectInput } from '../components/forms';
import { PageHead, downloadCsv } from '../institution/records/parts';
import { Button } from '../components/Button';
import type { InstitutionPartner } from '../institution/data/records';
import type { Result, Tx } from '../finance/commission/engine';
import { ACTION_FROM } from '../finance/commission/model';
import { INVOICED_OR_PAID, invoicedOrPaid } from './money';
import { ctxUnis, ipName } from '../finance/commission/store';
import { STATUS } from '../data/applications';
import type { Reporting, RepApp } from './data';
import { applyFilters, expected, fyMonths, fyOf, groupBy, isLive, milestoneOf, monthText, msOf, pct, rate, reachedAt, series, stageRates, type Filters, type InsightSettings } from './metrics';
import { COUNT_METRICS, entityOf, figure, inScope, metricName, revenueFigure, QUARTERS, REVENUE, REVENUE_LEVELS, TARGET_LEVELS, targetFor, type Figure, type TargetCtx, type TargetLevel, type TargetVersion } from './targets';
import { TargetMeter, TargetMoney } from './TargetMeter';
import { Card, CsvButton, Drill, FilterBar, Num, Seg, Split, Table, Tabs, useDrill, type Col } from './parts';

/* ---------- a month × something table, with the financial year's quarters and total ---------- */
type Period = { key: string; label: string; months: string[] };
function periodsOf(fy: number, s: InsightSettings): Period[] {
  const ms = fyMonths(fy, s.fyStartMonth);
  // 3 Dec: headers in sentence case: "Apr 26", quarters "AMJ 26"
  const qs = QUARTERS.map(([q, mm]) => ({ key: q, label: `${q} ${String(fy - (mm[0] >= s.fyStartMonth ? 1 : 0)).slice(2)}`, months: ms.filter((m) => mm.includes(+m.slice(5))) }));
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
  const cols: Col<R>[] = [{ h: rowName, v: (r) => r.k }, ...periods.map((p): Col<R> => ({ h: p.label, n: true, csv: (r) => cell(r.k, p).text, v: (r) => {
    const c = cell(r.k, p);
    if (c.node) return c.node;
    const main = c.main ?? c.text;
    const num = c.apps ? n(c.apps, `${r.k}, ${p.label}`, main) : main;
    return c.sub ? <Split main={num} sub={c.sub} /> : num;
  } }))];
  return { title, sub, head, rows, node: <Table rows={keys.map((k) => ({ k }))} cols={cols} rowKey={(r) => r.k} /> };
}

/** A commission line's intake ("Feb 2027") as a month key (2027-02). */
const intakeMonth = (x: string) => {
  const d = new Date(`1 ${x}`);
  return isNaN(d.getTime()) ? x.slice(0, 7) : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
type Tab = 'pack' | 'targets' | 'country' | 'ip';
/**
 * Leadership (round 5, 18 Nov): Lav's Leadership pack and country report, and Matt's IP views. Periods follow the
 * course start (commencement month), the financial year from the settings. Jovial, 3 Dec: no "Download the pack"; each table has its own CSV.
 */
export function Leadership({ d, s, f, setF, now, tg, picker, versions, names, res, ips, fx }: { d: Reporting; s: InsightSettings; f: Filters; setF: (f: Filters) => void; now: number; tg: TargetCtx; picker: ReactNode; versions: TargetVersion[]; names: Record<TargetLevel, string[]>; res: Result; ips: InstitutionPartner[]; fx: FxWeek[] }) {
  // Jovial, 18 Nov: every amount in AUD at this week's rates (Admin › Currency exchange), as the Finance tabs
  const aud = useMemo(() => audOf(fx), [fx]);
  const [tab, setTab] = useState<Tab>('pack');
  const apps = useMemo(() => applyFilters(d, f), [d, f]);
  // 3 Dec: targets count unique students by intake; the period's months come from the intake filter or a table's own periods
  const base = useMemo(() => applyFilters(d, { ...f, intake: [] }), [d, f]);
  const { drill, open, close } = useDrill();
  const n = (l: RepApp[], t: string, text?: string) => <Num apps={l} open={open} title={t}>{text}</Num>;
  return (
    <div className="ins">
      <PageHead title="Leadership" lead="The Leadership pack, a country's report and the IP team's views. Periods follow the course start, in the financial year." />
      <FilterBar d={d} f={f} set={setF} />
      {tab !== 'ip' && <div className="ins-tgbar">{picker}</div>}
      <Tabs label="Leadership dashboards" value={tab} items={[['pack', 'Leadership pack'], ['targets', 'Targets by level'], ['country', 'Country report'], ['ip', 'IP team']]} onPick={setTab} />
      {tab === 'pack' && <Pack d={d} apps={apps} base={base} s={s} now={now} tg={tg} res={res} n={n} aud={aud} />}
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
function Pack({ d, apps, base, s, now, tg, res, n, aud }: { d: Reporting; apps: RepApp[]; base: RepApp[]; s: InsightSettings; now: number; tg: TargetCtx; res: Result; n: N; aud: Aud }) {
  const thisFy = +fyOf(new Date(now).toISOString().slice(0, 7), s.fyStartMonth).fy.slice(2) + 2000;
  const [fy, setFy] = useState(thisFy);
  const P = periodsOf(fy, s);
  const Q = P.filter((p) => p.months.length > 1);
  const regions = [...new Set(apps.map((a) => a.region))].sort();
  const dests = [...new Set(apps.map((a) => a.dest))].sort();
  const enr = msOf(s, 'enrolled'), visa = msOf(s, 'visa');
  const by = (k: 'region' | 'dest', v: string) => apps.filter((a) => a[k] === v);
  const enrolled = (l: RepApp[]) => l.filter((a) => reachedAt(a, enr.status) !== undefined);
  const sections: Section[] = [
    matrix('Priority IP share by sales region', `Applications to priority IPs, of all · target ${s.priorityTarget}%`, 'Sales region', regions, Q, (r, p) => {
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
    rpCos(res, regions, P, s, aud),
    matrix('App to enrolment conversion by sales region', 'Unique students: enrolled ÷ applied', 'Sales region', regions, P, (r, p) => {
      const l = inP(by('region', r), p);
      const e = enrolled(l);
      return { text: l.length ? pct(rate(students(e), students(l))) : '—', apps: e };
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
      return { text: g.length + x.length ? pct(rate(g.length, g.length + x.length), 0) : '—', apps: g };
    }, n),
    matrix('Applications per student', 'Applications ÷ unique students', 'Sales region', regions, P, (r, p) => {
      const l = inP(by('region', r), p);
      return { text: l.length ? (l.length / students(l)).toFixed(2) : '—', apps: l };
    }, n),
    activeRps(d, apps, s, fy),
  ];
  return (
    <>
      <div className="ins-acts">
        <Seg label="Financial year" value={String(fy)} items={[thisFy - 1, thisFy, thisFy + 1].map((y) => [String(y), `FY${String(y).slice(2)}`] as [string, string])} onPick={(v) => setFy(+v)} />
      </div>
      {sections.map((x) => (
        <Card key={x.title} title={x.title} sub={x.sub} flush action={<Button variant="secondary" size="sm" onClick={() => downloadCsv(`${x.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-fy${String(fy).slice(2)}.csv`, [x.head, ...x.rows])}>Download CSV</Button>}>
          {x.node}
        </Card>
      ))}
    </>
  );
}
/** RP COS % by sales region and course start: what RPs earn ÷ what GSP earns, from the commission lines that count. */
function rpCos(res: Result, regions: string[], P: Period[], s: InsightSettings, aud: Aud): Section {
  // 3 Dec (Jovial): Leadership money counts only invoiced or paid lines
  const lines = res.txs.filter(invoicedOrPaid);
  const month = (t: Tx) => intakeMonth(t.intake);
  const cell = (r: string, p: Period) => {
    const l = lines.filter((t) => t.region === r && p.months.includes(month(t)));
    // Lav, 19 Nov: standard and additional commission only, on both sides (bonuses out)
    const uni = l.filter((t) => t.side === 'uni' && s.cosTypes.includes(t.type)).reduce((a, t) => a + aud(t.amount, t.currency), 0);
    const rp = l.filter((t) => t.side === 'rp' && s.cosTypes.includes(t.type)).reduce((a, t) => a + aud(t.amount, t.currency), 0);
    return uni ? pct(rp / uni, 0) : '—';
  };
  const head = ['Sales region', ...P.map((p) => p.label)];
  const rows = regions.map((r) => [r, ...P.map((p) => cell(r, p))]);
  type R = { r: string };
  const cols: Col<R>[] = [{ h: 'Sales region', v: (x) => x.r }, ...P.map((p): Col<R> => ({ h: p.label, n: true, v: (x) => cell(x.r, p) }))];
  return { title: 'RP COS % by sales region', sub: `RP ÷ GSP commission on the enrolments starting in the period: ${s.cosTypes.join(' and ').toLowerCase()} only (bonuses out); ${INVOICED_OR_PAID}`, head, rows, node: <Table rows={regions.map((r) => ({ r }))} cols={cols} rowKey={(x) => x.r} /> };
}
/** Active RPs: registered RPs that sent at least one application in the financial year, and those that gave an enrolment. */
function activeRps(d: Reporting, apps: RepApp[], s: InsightSettings, fy: number): Section {
  const ms = fyMonths(fy, s.fyStartMonth);
  const start = new Date(`${ms[0]}-01T00:00:00`).getTime();
  const end = new Date(`${ms[11]}-28T23:59:00`).getTime() + 4 * 86_400_000;
  const regions = [...new Set(d.rps.map((r) => r.region))].sort();
  const enr = msOf(s, 'enrolled');
  const rows = regions.map((g) => {
    // Jovial, 18 Nov: registered = RPs working with GSP: not suspended, terminated or deactivated (the RP record's status)
    const all = d.rps.filter((r) => r.region === g && s.registeredStatuses.includes(r.status));
    const act = all.filter((r) => apps.some((a) => a.rp === r.id && a.created >= start && a.created <= end));
    const gave = act.filter((r) => apps.some((a) => a.rp === r.id && reachedAt(a, enr.status) !== undefined));
    return [g, all.length, act.length, pct(rate(act.length, all.length), 0), gave.length, pct(rate(gave.length, all.length), 0)];
  });
  const head = ['Sales region', 'Registered RPs', 'Active RPs', 'Active %', 'Active with enrolments', 'With enrolments %'];
  type R = (string | number)[];
  const cols: Col<R>[] = head.map((h, i) => ({ h, n: i > 0, v: (r) => r[i] }));
  return { title: 'Active RPs', sub: `Registered: RPs whose record is ${s.registeredStatuses.join(' or ')} (Dashboard settings) · Active: at least one application this financial year`, head, rows, node: <Table rows={rows} cols={cols} rowKey={(r) => String(r[0])} /> };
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
  const lines = res.txs.filter((t) => t.region === region && invoicedOrPaid(t));
  const toPay = res.txs.filter((t) => t.region === region && t.side === 'rp' && (ACTION_FROM.pay as readonly string[]).includes(t.status));
  type L = { k: string; f: (t: Tx) => boolean; sign?: (t: Tx) => number };
  const pl: L[] = [
    { k: 'Direct commission revenue', f: (t) => t.side === 'uni' && s.directTypes.includes(t.type) },
    { k: 'Bonus and additional', f: (t) => t.side === 'uni' && !s.directTypes.includes(t.type) },
    { k: 'RP commission', f: (t) => t.side === 'rp' },
    // Lav, 19 Nov: revenue minus commission is gross profit; the P&L's other items are outside the portal
    { k: 'Gross profit', f: (t) => t.side === 'uni' || t.side === 'rp', sign: (t) => (t.side === 'rp' ? -1 : 1) },
  ];
  const Q = P.filter((p) => p.months.length === 3);
  const plCols: Col<L>[] = [{ h: 'Line (AUD)', v: (r) => r.k }, ...Q.map((q): Col<L> => ({ h: q.label, n: true, v: (r) => Math.round(lines.filter((t) => r.f(t) && q.months.includes(intakeMonth(t.intake))).reduce((a, t) => a + (r.sign ? r.sign(t) : 1) * aud(t.amount, t.currency), 0)).toLocaleString('en-GB') }))];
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
      <Card title="RP payables" sub={`${toPay.length} approved RP lines to pay in ${region} (Finance › RP payables has them by week)`}>
        <p className="ins-note">{toPay.length ? `${new Set(toPay.map((t) => t.rpName)).size} RPs, the oldest due ${toPay.map((t) => t.due).sort()[0]}.` : 'Nothing approved to pay.'}</p>
      </Card>
      <Card title="Quarterly gross profit" sub={`Revenue minus commission, from the portal, by course start: ${INVOICED_OR_PAID}. The P&L has many more items outside the portal (Xero).`} flush>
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
  const cols: Col<R>[] = [
    { h: level, v: (r) => r.k },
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
  return (
    <Card
      title={`${level} targets, ${tg.period}`}
      sub={`${withT.length} of ${names[level].length} with a target in ${tg.v?.name ?? 'no version'} · unique students by intake (a deferral counts once), the enrolment forecast under them${money ? `; revenue by intake in AUD at ${tg.v?.name ?? 'this week'}’s plan rates, invoiced or paid, with what’s expected` : ''} · actual / target · share reached`}
      flush
      action={<span className="ins-acts"><Seg label="Level" value={level} items={TARGET_LEVELS.map((l) => [l, l] as [TargetLevel, string])} onPick={setLevel} /><CsvButton name={`targets-${level.toLowerCase().replace(/\W+/g, '-')}`} rows={rows} cols={cols} /></span>}
    >
      <Table rows={rows} cols={cols} rowKey={(r) => r.k} empty="No targets or students at this level in the period." />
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
