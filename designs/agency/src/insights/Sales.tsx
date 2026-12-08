import { useMemo, useState } from 'react';
import { PageHead } from '../institution/records/parts';
import type { Reporting, RepApp } from './data';
import { reached, reachedAt, applyFilters, convRow, daysSince, expected, fyOf, groupBy, intakeText, isLive, lastChange, milestoneOf, msOf, pct, rate, regionalManagers, series, stageRates, uniOf, type Filters, type Grain, type InsightSettings } from './metrics';
import type { BdmRow } from '../admin/data/config';
import { AppLink, Card, CsvButton, Drill, FilterBar, Num, Seg, Stat, Table, Tabs, TimeBars, useDrill, type Col } from './parts';
import { tabList, type TabOf } from './access';

type Tab = TabOf<'sales'>;

/** Sales dashboards (round 3, 18 Nov): targets by regional manager and BDM, RP activity, incentives, conversions and app generation. */
/** Jovial, 3 Dec (later): targets are compared on Leadership only; Sales counts. */
export function Sales({ d, s, f, setF, now, bdmRows, tabs = tabList('sales') }: { /** 8 Dec: the tabs this role sees (Admin › Permission Roles › Dashboards). */ tabs?: [Tab, string][]; d: Reporting; s: InsightSettings; f: Filters; setF: (f: Filters) => void; now: number; bdmRows: BdmRow[] }) {
  const [want, setTab] = useState<Tab>(tabs[0][0]);
  const tab: Tab = tabs.some(([t]) => t === want) ? want : tabs[0][0];
  const apps = useMemo(() => applyFilters(d, f), [d, f]);
  const { drill, open, close } = useDrill();
  const n = (l: RepApp[], t: string) => <Num apps={l} open={open} title={t} />;
  return (
    <div className="ins">
      <PageHead title="Sales" lead="How each regional manager, BDM and RP is doing, and what's still to come." />
      <FilterBar d={d} f={f} set={setF} />
      <Tabs label="Sales dashboards" value={tab} items={tabs} onPick={setTab} />
      {tab === 'tracker' && <Tracker d={d} apps={apps} s={s} n={n} bdmRows={bdmRows} />}
      {tab === 'rps' && <RpTracker d={d} apps={apps} s={s} now={now} n={n} open={open} />}
      {tab === 'earn' && <Earn d={d} apps={apps} all={d.apps} s={s} now={now} n={n} open={open} />}
      {tab === 'conv' && <Conversions d={d} apps={apps} s={s} n={n} open={open} />}
      {tab === 'gen' && <AppGen apps={apps} s={s} now={now} n={n} open={open} />}
      {tab === 'rpview' && <RpView d={d} apps={apps} s={s} now={now} n={n} open={open} />}
      <Drill open={!!drill} title={drill?.title ?? ''} apps={drill?.apps ?? []} d={d} s={s} now={now} onClose={close} />
    </div>
  );
}
type N = (l: RepApp[], t: string) => JSX.Element;
type O = (t: string, a: RepApp[]) => void;
const num = (x: number | null) => (x === null ? '—' : x.toLocaleString('en-GB', { maximumFractionDigits: 1 }));

/* Sales tracker: regional manager → BDM, and by sales region: applications at each stage (3 Dec: no targets here) */
const KEYS = ['received', 'submitted', 'offer', 'deposit', 'enroldoc', 'enrolled'] as const;
const keyLabel = (s: InsightSettings, k: string) => (k === 'received' ? 'Applications' : msOf(s, k).label);
const reachedKey = (l: RepApp[], s: InsightSettings, k: string) => (k === 'received' ? l : reached(l, msOf(s, k)));
function Tracker({ d, apps, s, n, bdmRows }: { d: Reporting; apps: RepApp[]; s: InsightSettings; n: N; bdmRows: BdmRow[] }) {
  // the BDM's own cities (Admin › Recruitment › BDM assignment; a row with no city covers its states, or its country)
  const citiesOf = (bdm: string) => [...new Set(bdmRows.filter((r) => r.bdm && (bdm === r.bdm || bdm.startsWith(`${r.bdm} `))).map((r) => r.city || r.state || r.country))].join(', ');
  const rms = regionalManagers(d.queues, d.users, d.regions);
  const rmOf = (bdm: string) => [...rms.entries()].find(([, p]) => p.has(bdm))?.[0] ?? '';
  const byBdm = [...groupBy(apps, (a) => a.bdm).entries()].map(([bdm, l]) => ({ bdm, rm: rmOf(bdm), region: l[0].region, city: citiesOf(bdm), l }));
  // a regional manager's row adds up their BDMs
  const gm = new Map<string, typeof byBdm>();
  // D15 (8 Dec): a group is a regional manager, or (with none) a sales region, and its heading says which
  const groupKey = (x: (typeof byBdm)[number]) => (x.rm ? `Regional manager: ${x.rm}` : `Sales region: ${x.region} (no regional manager)`);
  byBdm.forEach((x) => gm.set(groupKey(x), [...(gm.get(groupKey(x)) ?? []), x]));
  const groups = [...gm.entries()].sort((a, b) => b[1].length - a[1].length);
  type R = (typeof byBdm)[number] & { head?: boolean; label: string };
  const rows: R[] = groups.flatMap(([key, l]) => [
    { ...l[0], bdm: key, label: key, head: true, l: l.flatMap((x) => x.l) } as R,
    ...l.sort((a, b) => b.l.length - a.l.length).map((x) => ({ ...x, label: x.bdm })),
  ]);
  const cols: Col<R>[] = [
    { h: 'Regional manager / application BDM', v: (r) => (r.head ? <strong>{r.label}</strong> : <span style={{ paddingLeft: 16 }}>{r.label}</span>) },
    // a group's own row leaves these blank (not "nothing to count")
    { h: 'Sales region', v: (r) => (r.head ? <span aria-hidden="true" /> : r.region), csv: (r) => (r.head ? '' : r.region) },
    { h: 'City', v: (r) => (r.head ? <span aria-hidden="true" /> : r.city ? <span className="ins-clip" title={r.city}>{r.city}</span> : ''), csv: (r) => (r.head ? '' : r.city) },
    ...KEYS.map((k): Col<R> => ({ h: keyLabel(s, k), n: true, v: (r) => n(reachedKey(r.l, s, k), `${r.label}: ${keyLabel(s, k).toLowerCase()}`), csv: (r) => reachedKey(r.l, s, k).length })),
  ];
  const regions = [...groupBy(apps, (a) => a.region).entries()].sort((a, b) => b[1].length - a[1].length).map(([r, l]) => ({ r, l }));
  type G = (typeof regions)[number];
  const rcols: Col<G>[] = [
    { h: 'Sales region', v: (x) => x.r },
    ...KEYS.map((k): Col<G> => ({ h: keyLabel(s, k), n: true, v: (x) => n(reachedKey(x.l, s, k), `${x.r}: ${keyLabel(s, k).toLowerCase()}`), csv: (x) => reachedKey(x.l, s, k).length })),
  ];
  return (
    <>
      <Card title="By regional manager and BDM" sub="Applications that reached each stage · targets are compared on Leadership" flush action={<CsvButton name="sales-tracker" rows={rows} cols={cols} />}>
        <Table rows={rows} cols={cols} rowKey={(r) => `${r.head ? 'h' : 'b'}|${r.label}`} />
      </Card>
      <Card title="By sales region" sub="Applications that reached each stage" flush action={<CsvButton name="sales-regions" rows={regions} cols={rcols} />}>
        <Table rows={regions} cols={rcols} rowKey={(x) => x.r} />
      </Card>
    </>
  );
}

/* RP tracker: activity by when each RP last sent an application */
function RpTracker({ d, apps, s, now, n, open }: { d: Reporting; apps: RepApp[]; s: InsightSettings; now: number; n: N; open: O }) {
  const [q, setQ] = useState('');
  const month = (t: number) => new Date(t).toISOString().slice(0, 7);
  const m0 = month(now);
  const back = (k: number) => {
    const x = new Date(now);
    x.setMonth(x.getMonth() - k);
    return month(x.getTime());
  };
  const thisMonth = 'This month';
  const older = `M-${s.rpActivityMonths}++`;
  const buckets = [thisMonth, ...Array.from({ length: s.rpActivityMonths }, (_, i) => `M-${i + 1}`), older];
  const rows = [...groupBy(apps, (a) => a.rp).entries()].map(([id, l]) => {
    const rp = d.rps.find((x) => x.id === id)!;
    const last = Math.max(...l.map((a) => a.created));
    const lm = month(last);
    // 3 Dec: how many months are named is a setting (This month, M-1 … M-n, then M-n++)
    const k = Array.from({ length: s.rpActivityMonths + 1 }, (_, i) => i).find((i) => lm === back(i));
    const bucket = k === undefined ? older : k === 0 ? thisMonth : `M-${k}`;
    const c = convRow(l, s);
    return { rp, l, c, last, bucket, thisMonth: l.filter((a) => month(a.created) === m0), idle: l.filter((a) => isLive(a) && daysSince(lastChange(a), now) >= s.idleDays) };
  }).sort((a, b) => b.l.length - a.l.length);
  const shown = rows.filter((r) => !q || `${r.rp.name} ${r.rp.bdm} ${r.rp.state}`.toLowerCase().includes(q.toLowerCase()));
  const pick = (b: string) => rows.filter((r) => r.bucket === b).flatMap((r) => r.l);
  type R = (typeof rows)[number];
  const cols: Col<R>[] = [
    { h: 'RP', v: (r) => r.rp.name },
    { h: 'State', v: (r) => r.rp.state || r.rp.country },
    { h: 'RP BDM', v: (r) => r.rp.bdm },
    { h: 'Applications', n: true, v: (r) => n(r.l, `${r.rp.name}: applications`), csv: (r) => r.l.length },
    { h: 'This month', n: true, v: (r) => n(r.thisMonth, `${r.rp.name}: this month`), csv: (r) => r.thisMonth.length },
    { h: 'Submitted', n: true, v: (r) => n(r.c.submitted, `${r.rp.name}: submitted`), csv: (r) => r.c.submitted.length },
    { h: 'Offers', n: true, v: (r) => n(r.c.offers, `${r.rp.name}: offers`), csv: (r) => r.c.offers.length },
    { h: 'Deposits', n: true, v: (r) => n(r.c.deposits, `${r.rp.name}: deposits`), csv: (r) => r.c.deposits.length },
    { h: 'Enrolled', n: true, v: (r) => n(r.c.enrolled, `${r.rp.name}: enrolled`), csv: (r) => r.c.enrolled.length },
    { h: 'Last application', v: (r) => new Date(r.last).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }) },
    { h: 'Activity', v: (r) => r.bucket },
    { h: `Idle ${s.idleDays}+`, n: true, v: (r) => n(r.idle, `${r.rp.name}: idle students`), csv: (r) => r.idle.length },
  ];
  return (
    <>
      <div className="ins-stats">
        <Stat title="RPs with applications" apps={apps} count={rows.length} sub="In the current filter" open={open} />
        <Stat title="Sent this month" apps={pick(thisMonth)} count={rows.filter((r) => r.bucket === thisMonth).length} sub={`${pct(rate(rows.filter((r) => r.bucket === thisMonth).length, rows.length), 0)} of RPs`} open={open} />
        {buckets.slice(1).map((b) => (
          <Stat key={b} title={`Last application ${b}`} apps={pick(b)} count={rows.filter((r) => r.bucket === b).length} open={open} />
        ))}
        <Stat title="RPs with idle students" apps={rows.flatMap((r) => r.idle)} count={rows.filter((r) => r.idle.length).length} sub={`idle ${s.idleDays}+ days`} open={open} />
      </div>
      <Card title="RP performance" sub="The last application decides the activity bucket" flush action={<span className="ins-acts"><input className="ins-input" style={{ width: 220 }} type="search" placeholder="Search RP, BDM, state" aria-label="Search RPs" value={q} onChange={(e) => setQ(e.target.value)} /><CsvButton name="rp-tracker" rows={shown} cols={cols} /></span>}>
        <Table rows={shown} cols={cols} rowKey={(r) => r.rp.id} />
      </Card>
    </>
  );
}

/* Potential to earn: the incentive per admission, changed live to try other amounts in a conversation */
function Earn({ d, apps, all, s, now, n, open }: { d: Reporting; apps: RepApp[]; all: RepApp[]; s: InsightSettings; now: number; n: N; open: O }) {
  const [amt, setAmt] = useState(s.incentive.amount);
  const [who, setWho] = useState<'bdm' | 'rp'>('bdm');
  const adm = msOf(s, s.incentive.milestone);
  const rates = useMemo(() => stageRates(all, s, now), [all, s, now]);
  const rpName = new Map(d.rps.map((x) => [x.id, x.name]));
  const money = (x: number) => `${s.incentive.currency} ${Math.round(x).toLocaleString('en-IN')}`;
  const rows = [...groupBy(apps, (a) => (who === 'bdm' ? a.bdm : a.rp)).entries()].map(([k, l]) => {
    const c = convRow(l, s);
    // Jovial, 18 Nov: an admission is the setting's checkpoint; the in-hand pipeline is a live deposit not yet admitted
    const got = l.filter((a) => reachedAt(a, adm.status) !== undefined);
    const dep = c.deposits.filter((a) => isLive(a) && reachedAt(a, adm.status) === undefined);
    const trend = expected(l.filter(isLive), s, rates);
    return { k, label: who === 'bdm' ? k : rpName.get(k) ?? k, l, got, dep, trend };
  }).sort((a, b) => b.got.length - a.got.length || b.l.length - a.l.length);
  type R = (typeof rows)[number];
  const cols: Col<R>[] = [
    { h: who === 'bdm' ? 'Application BDM' : 'RP', v: (r) => r.label },
    { h: 'Applications', n: true, v: (r) => n(r.l, `${r.label}: applications`), csv: (r) => r.l.length },
    { h: 'Admissions', n: true, v: (r) => n(r.got, `${r.label}: admissions`), csv: (r) => r.got.length },
    { h: 'Earned', n: true, v: (r) => money(r.got.length * amt) },
    { h: `${msOf(s, 'deposit').label}, not yet ${adm.label}`, n: true, v: (r) => n(r.dep, `${r.label}: deposited, not yet admitted`), csv: (r) => r.dep.length },
    { h: 'Pipeline', n: true, v: (r) => money(r.dep.length * amt) },
    { h: 'Trend admissions', n: true, v: (r) => num(r.trend) },
    { h: 'At trend', n: true, v: (r) => money(r.trend * amt) },
  ];
  const earned = rows.reduce((t, r) => t + r.got.length, 0);
  const pipe = rows.flatMap((r) => r.dep);
  const trend = rows.reduce((t, r) => t + r.trend, 0);
  return (
    <>
      <Card title="Incentive per admission" sub={`An admission: ${adm.label}. Change the amount to try another in a conversation; it isn't saved (the default is a setting).`} action={<span className="ins-acts"><label className="ins-note" htmlFor="ie-amt">{s.incentive.currency}</label><input id="ie-amt" className="ins-input" type="number" min={0} step={500} value={amt} onChange={(e) => setAmt(Math.max(0, +e.target.value || 0))} /><Seg label="For" value={who} items={[['bdm', 'BDM'], ['rp', 'RP']]} onPick={setWho} /></span>}>
        <div className="ins-stats">
          <Stat title="Earned" apps={rows.flatMap((r) => r.got)} count={money(earned * amt)} sub={`${earned} admissions`} open={open} />
          <Stat title="In-hand pipeline" apps={pipe} count={money(pipe.length * amt)} sub={`${pipe.length} deposited, not yet ${adm.label}`} open={open} />
          <Stat title="At current trend" apps={[]} count={money(trend * amt)} sub={`≈ ${Math.round(trend)} more admissions expected`} open={open} />
        </div>
      </Card>
      <Card title={who === 'bdm' ? 'BDM earnings' : 'RP earnings'} sub={`Trend uses each live student's stage-to-enrolment rate over the last ${s.forecastMonths} months`} flush action={<CsvButton name="potential-to-earn" rows={rows} cols={cols} />}>
        <Table rows={rows} cols={cols} rowKey={(r) => r.k} />
      </Card>
    </>
  );
}

/* Conversions: by any dimension */
type Dim = 'bdm' | 'rp' | 'country' | 'dest' | 'uni' | 'region';
const DIMS: [Dim, string][] = [['bdm', 'By application BDM'], ['rp', 'By RP'], ['country', 'By source country'], ['dest', 'By destination'], ['uni', 'By university'], ['region', 'By sales region']];
function Conversions({ d, apps, s, n, open }: { d: Reporting; apps: RepApp[]; s: InsightSettings; n: N; open: O }) {
  const [dim, setDim] = useState<Dim>('bdm');
  const rpName = new Map(d.rps.map((x) => [x.id, x.name]));
  const key = (a: RepApp) => (dim === 'rp' ? rpName.get(a.rp) ?? a.rp : dim === 'uni' ? uniOf(a.uni) : a[dim]);
  const all = convRow(apps, s);
  const rows = [...groupBy(apps, key).entries()].map(([k, l]) => ({ k, c: convRow(l, s) })).sort((a, b) => b.c.apps.length - a.c.apps.length);
  type R = (typeof rows)[number];
  const cols: Col<R>[] = [
    { h: DIMS.find((x) => x[0] === dim)![1].replace('By ', ''), v: (r) => r.k },
    { h: 'Applications', n: true, v: (r) => n(r.c.apps, `${r.k}: applications`), csv: (r) => r.c.apps.length },
    { h: 'Offers', n: true, v: (r) => n(r.c.offers, `${r.k}: offers`), csv: (r) => r.c.offers.length },
    { h: 'Offer rate', n: true, v: (r) => pct(rate(r.c.offers.length, r.c.apps.length)) },
    { h: 'Deposits', n: true, v: (r) => n(r.c.deposits, `${r.k}: deposits`), csv: (r) => r.c.deposits.length },
    { h: 'Offer → deposit', n: true, v: (r) => pct(rate(r.c.deposits.length, r.c.offers.length)) },
    { h: 'Enrolled', n: true, v: (r) => n(r.c.enrolled, `${r.k}: enrolled`), csv: (r) => r.c.enrolled.length },
    { h: 'Deposit → enrolment', n: true, v: (r) => pct(rate(r.c.enrolled.length, r.c.deposits.length)) },
    { h: 'Live, not offered', n: true, v: (r) => n(r.c.liveNoOffer, `${r.k}: live, not offered`), csv: (r) => r.c.liveNoOffer.length },
  ];
  return (
    <>
      <div className="ins-stats">
        <Stat title="Application → offer" apps={all.offers} count={pct(rate(all.offers.length, all.apps.length))} sub={`${all.offers.length} of ${all.apps.length}`} open={open} />
        <Stat title="Offer → deposit" apps={all.deposits} count={pct(rate(all.deposits.length, all.offers.length))} sub={`${all.deposits.length} of ${all.offers.length}`} open={open} />
        <Stat title="Deposit → enrolment" apps={all.enrolled} count={pct(rate(all.enrolled.length, all.deposits.length))} sub={`${all.enrolled.length} of ${all.deposits.length}`} open={open} />
        <Stat title="Application → enrolment" apps={all.enrolled} count={pct(rate(all.enrolled.length, all.apps.length), 2)} sub={`${all.enrolled.length} of ${all.apps.length}`} open={open} />
      </div>
      <Card title="Conversion table" sub="Every number opens the students behind it" flush action={<span className="ins-acts"><Seg label="Group by" value={dim} items={DIMS} onPick={setDim} /><CsvButton name="conversions" rows={rows} cols={cols} /></span>}>
        <Table rows={rows} cols={cols} rowKey={(r) => r.k} />
      </Card>
    </>
  );
}

/* App generation (Ashray): applications by day, week or month, split by a dimension */
type GDim = 'region' | 'bdm' | 'uni' | 'intake';
function AppGen({ apps, s, now, n, open }: { apps: RepApp[]; s: InsightSettings; now: number; n: N; open: O }) {
  const [g, setG] = useState<Grain>('week');
  const [dim, setDim] = useState<GDim>('region');
  const [run, setRun] = useState<'per' | 'run'>('per');
  // 3 Dec: how far back is a setting
  const last = g === 'day' ? s.genDays : g === 'week' ? s.genWeeks : s.genMonths;
  const pts = series(apps, (a) => a.created, g, now, last);
  const key = (a: RepApp) => (dim === 'uni' ? uniOf(a.uni) : dim === 'intake' ? intakeText(a.intake) : a[dim]);
  const label = (t: number) => new Date(t).toLocaleDateString('en-GB', g === 'month' ? { month: 'short', year: '2-digit' } : { day: '2-digit', month: 'short' });
  const names = [...groupBy(pts.flatMap((p) => p.apps), key).entries()].sort((a, b) => b[1].length - a[1].length).map(([k]) => k);
  type R = { k: string; per: RepApp[][] };
  const rows: R[] = [...names.map((k) => ({ k, per: pts.map((p) => p.apps.filter((a) => key(a) === k)) })), { k: 'Total', per: pts.map((p) => p.apps) }];
  const cols: Col<R>[] = [
    { h: { region: 'Sales region', bdm: 'Application BDM', uni: 'University', intake: 'Commencement' }[dim], v: (r) => (r.k === 'Total' ? <strong>Total</strong> : r.k) },
    ...pts.map((p, i): Col<R> => ({ h: label(p.at), n: true, v: (r) => n(r.per[i], `${r.k}, ${label(p.at)}`), csv: (r) => r.per[i].length })),
    { h: 'All', n: true, v: (r) => n(r.per.flat(), `${r.k}: all`), csv: (r) => r.per.flat().length },
  ];
  return (
    <>
      <Card title="Applications generated" sub="By the date each was received" action={<span className="ins-acts"><Seg label="Show" value={run} items={[['per', 'Per period'], ['run', 'Running total']]} onPick={setRun} /><Seg label="Group by" value={g} items={[['day', 'Day'], ['week', 'Week'], ['month', 'Month']]} onPick={setG} /></span>}>
        <TimeBars points={series(apps, (a) => a.created, g, now, g === 'day' ? s.chartDays : g === 'week' ? s.chartWeeks : undefined)} grain={g} running={run === 'run'} label="Applications received" open={open} />
      </Card>
      <Card title={`The last ${last} ${g === 'day' ? 'days' : g === 'week' ? 'weeks' : 'months'}`} flush action={<span className="ins-acts"><Seg label="Split by" value={dim} items={[['region', 'Sales region'], ['bdm', 'BDM'], ['uni', 'University'], ['intake', 'Commencement month']]} onPick={setDim} /><CsvButton name="app-generation" rows={rows} cols={cols} /></span>}>
        <Table rows={rows} cols={cols} rowKey={(r) => r.k} />
      </Card>
      <p className="ins-note">{`Financial year ${fyOf(new Date(now).toISOString().slice(0, 7), s.fyStartMonth).fy}.`}</p>
    </>
  );
}

/* An RP's own view, as the RP would see it on its portal */
function RpView({ d, apps, s, now, n, open }: { d: Reporting; apps: RepApp[]; s: InsightSettings; now: number; n: N; open: O }) {
  const byRp = [...groupBy(apps, (a) => a.rp).entries()].sort((a, b) => b[1].length - a[1].length);
  const [id, setId] = useState(byRp[0]?.[0] ?? '');
  const rp = d.rps.find((x) => x.id === id);
  const l = apps.filter((a) => a.rp === id);
  const c = convRow(l, s);
  const idle = l.filter((a) => isLive(a) && daysSince(lastChange(a), now) >= s.idleDays);
  const cols: Col<RepApp>[] = [
    { h: 'Application', v: (a) => <AppLink a={a} d={d} now={now} />, csv: (a) => a.id },
    { h: 'University', v: (a) => uniOf(a.uni) },
    { h: 'Destination', v: (a) => a.dest },
    { h: 'Stage', v: (a) => milestoneOf(a, s.milestones).label },
    { h: 'Days idle', n: true, v: (a) => daysSince(lastChange(a), now) },
  ];
  return (
    <>
      <label className="ins-acts">
        <span className="ins-note">Preview as RP</span>
        <select className="ins-input" style={{ width: 320 }} value={id} onChange={(e) => setId(e.target.value)}>
          {byRp.map(([k, x]) => (
            <option key={k} value={k}>
              {`${d.rps.find((r) => r.id === k)?.name} · ${x.length} applications`}
            </option>
          ))}
        </select>
      </label>
      {rp && (
        <>
          <Card title={rp.name} sub={`${rp.city}${rp.state ? `, ${rp.state}` : ''} · BDM ${rp.bdm} · all intakes`}>
            <div className="ins-stats">
              <Stat title="Applications" apps={c.apps} sub={`${c.live.length} in progress`} open={open} />
              <Stat title="Offers" apps={c.offers} sub={`${pct(rate(c.offers.length, c.apps.length))} of applications`} open={open} />
              <Stat title="Deposits" apps={c.deposits} sub={`${pct(rate(c.deposits.length, c.offers.length))} of offers`} open={open} />
              <Stat title="Enrolled" apps={c.enrolled} sub={`${pct(rate(c.enrolled.length, c.deposits.length))} of deposits`} open={open} />
              <Stat title="Needs action" apps={idle} sub={`idle ${s.idleDays}+ days`} open={open} />
            </div>
          </Card>
          <Card title="Students needing action" sub={`No status change for ${s.idleDays}+ days`} flush>
            <Table rows={[...idle].sort((a, b) => lastChange(a) - lastChange(b))} cols={cols} rowKey={(a) => a.id} empty="Nothing waiting." />
          </Card>
        </>
      )}
      {void n}
    </>
  );
}
