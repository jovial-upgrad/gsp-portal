import { useMemo, useState } from 'react';
import { PageHead } from '../institution/records/parts';
import type { Reporting, RepApp } from './data';
import { DEFER_KIND } from '../data/applications';
import { ageing, applyFilters, isDeferred, byUniversity, daysSince, funnel, isLive, lastChange, pct, reached, reachedAt, series, studentStates, type Filters, type Grain, type InsightSettings } from './metrics';
import { Card, CsvButton, Drill, FilterBar, Num, Seg, Table, TimeBars, type Col } from './parts';

/**
 * Overview (dashboards round 1, 18 Nov): where every application is, for the filters picked. Every number opens
 * the applications behind it. Built on the India team's portal (Overview) and Ramish's Admissions overview.
 */
/** Jovial, 3 Dec (later): no targets here; they're compared on Leadership only. */
export function Overview({ d, s, f, setF, now }: { d: Reporting; s: InsightSettings; f: Filters; setF: (f: Filters) => void; now: number }) {
  const apps = useMemo(() => applyFilters(d, f), [d, f]);
  const [drill, setDrill] = useState<{ title: string; apps: RepApp[] } | null>(null);
  const open = (title: string, l: RepApp[]) => setDrill({ title, apps: l });
  const [grain, setGrain] = useState<Grain>('week');
  const [run, setRun] = useState<'per' | 'run'>('per');
  const [dgrain, setDgrain] = useState<Grain>('week');
  const [drun, setDrun] = useState<'per' | 'run'>('per');
  const M = (k: string) => s.milestones.find((m) => m.key === k)!;
  const fun = useMemo(() => funnel(apps, s.milestones), [apps, s]);
  const live = apps.filter(isLive);
  const idle = live.filter((a) => daysSince(lastChange(a), now) >= s.idleDays);
  const st = useMemo(() => studentStates(apps, s, M('visa').status), [apps, s]); // eslint-disable-line react-hooks/exhaustive-deps
  const studentsOf = (ids: string[]) => {
    const set = new Set(ids);
    return apps.filter((a) => set.has(a.student));
  };
  const age = useMemo(() => ageing(apps, s, now), [apps, s, now]);
  // Jovial, 3 Dec: every university, most applications first, 10 a page (as every dashboard table)
  const allUnis = useMemo(() => byUniversity(apps, s), [apps, s]);
  type U = (typeof allUnis)[number];
  const ucols: Col<U>[] = [
    { h: 'University', v: (u) => u.name },
    { h: 'Applications', n: true, v: (u) => <Num apps={u.apps} open={open} title={`${u.name}: applications`} />, csv: (u) => u.apps.length },
    { h: 'Offers', n: true, v: (u) => <Num apps={u.offers} open={open} title={`${u.name}: offers`} />, csv: (u) => u.offers.length },
    { h: 'Deposits', n: true, v: (u) => <Num apps={u.deposits} open={open} title={`${u.name}: deposits`} />, csv: (u) => u.deposits.length },
    { h: 'App → offer', n: true, v: (u) => pct(u.rate) },
  ];
  // 3 Dec: how far back the charts go is a setting
  const lim = (g: Grain) => (g === 'day' ? s.chartDays : g === 'week' ? s.chartWeeks : undefined);
  const rec = M('received');
  // received = reached the first checkpoint (so counting by the date of the status change keeps only those received in the range)
  const received = useMemo(() => reached(apps, rec), [apps, rec]);
  const pts = useMemo(() => series(apps, (a) => reachedAt(a, rec.status), grain, now, lim(grain)), [apps, grain, now, rec.status, s.chartDays, s.chartWeeks]); // eslint-disable-line react-hooks/exhaustive-deps
  const dep = M('deposit');
  const dpts = useMemo(() => series(apps, (a) => reachedAt(a, dep.status), dgrain, now, lim(dgrain)), [apps, dgrain, now, dep.status, s.chartDays, s.chartWeeks]); // eslint-disable-line react-hooks/exhaustive-deps
  const deferred = apps.filter(isDeferred);
  const n = (k: string) => fun.find((x) => x.key === k)!;
  const share = (a: number, b: number) => (b ? pct(a / b) : '—');
  const maxCell = Math.max(1, ...age.rows.flatMap((r) => r.cells.map((c) => c.length)));
  const heat = (c: number) => (c ? Math.min(5, 1 + Math.floor((c / maxCell) * 5)) : 0);
  const Stat = ({ k, title, l, sub, count }: { k: string; title: string; l: RepApp[]; sub: string; count?: number }) => (
    <button type="button" className="ins-stat" onClick={() => l.length && open(title, l)} aria-label={`${title}: ${count ?? l.length}, open the list`} key={k}>
      <span className="ins-stat__k">{title}</span>
      <span className="ins-stat__n">{(count ?? l.length).toLocaleString('en-GB')}</span>
      <span className="ins-stat__sub">{sub}</span>
    </button>
  );
  return (
    <div className="ins">
      <PageHead title="Overview" lead="Where every application is, for the filters you pick. A deferral is two applications (the original, closed as Deferred, and its copy); students count each student once. Every number opens the applications behind it." />
      <FilterBar d={d} f={f} set={setF} />
      <div className="ins-stats">
        <Stat k="apps" title="Applications" l={received} sub={`${live.length.toLocaleString('en-GB')} live`} />
        <Stat k="sub" title={n('submitted').label} l={reached(apps, M('submitted'))} sub={`${share(n('submitted').n, received.length)} of applications`} />
        <Stat k="off" title={n('offer').label} l={reached(apps, M('offer'))} sub={`${n('uncond').n.toLocaleString('en-GB')} ${n('uncond').label}`} />
        <Stat k="dep" title={n('deposit').label} l={reached(apps, dep)} sub={`${share(n('deposit').n, n('offer').n)} of offers`} />
        <Stat k="doc" title={n('enroldoc').label} l={reached(apps, M('enroldoc'))} sub={`${n('visalodged').n.toLocaleString('en-GB')} ${n('visalodged').label}`} />
        <Stat k="enr" title={n('enrolled').label} l={reached(apps, M('enrolled'))} sub={`${share(n('enrolled').n, received.length)} of applications`} />
        <Stat k="def" title={DEFER_KIND} l={deferred} sub="Closed to defer; each copy counts as a new application" />
        <Stat k="idle" title={`Idle ${s.idleDays}+ days`} l={idle} sub={`${share(idle.length, live.length)} of live applications`} />
      </div>

      <Card title="Students" sub="Each student counts once, however many applications they have (Ramish's overview). Safe: a visa granted on any of them. Drop: every application closed. WIP: the rest.">
        <div className="ins-stats">
          <Stat k="u" title="Unique applicants" l={apps} count={st.students} sub={`${apps.length.toLocaleString('en-GB')} applications`} />
          <Stat k="ud" count={st.deposit.length} title={`Reached ${M('deposit').label}`} l={studentsOf(st.deposit)} sub={`${share(st.deposit.length, st.students)} of applicants`} />
          <Stat k="us" count={st.safe.length} title="Safe" l={studentsOf(st.safe)} sub={`${share(st.safe.length, st.students)} · reached ${M('visa').label}`} />
          <Stat k="ux" count={st.drop.length} title="Drop" l={studentsOf(st.drop)} sub={`${share(st.drop.length, st.students)} · every application closed`} />
          <Stat k="uw" count={st.wip.length} title="WIP" l={studentsOf(st.wip)} sub={`${share(st.wip.length, st.students)} · in progress`} />
        </div>
      </Card>

      <div className="ins__grid">
        <Card
          title="Applications"
          sub="By date received · a bar opens its applications"
          action={
            <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Seg label="Show" value={run} items={[['per', 'Per period'], ['run', 'Running total']]} onPick={setRun} />
              <Seg label="Group by" value={grain} items={[['day', 'Day'], ['week', 'Week'], ['month', 'Month']]} onPick={setGrain} />
            </span>
          }
        >
          <TimeBars points={pts} grain={grain} running={run === 'run'} label="Applications received" open={open} />
        </Card>
        <Card
          title="Deposits"
          sub="By the date the deposit was confirmed"
          action={
            <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Seg label="Show" value={drun} items={[['per', 'Per period'], ['run', 'Running total']]} onPick={setDrun} />
              <Seg label="Group by" value={dgrain} items={[['day', 'Day'], ['week', 'Week'], ['month', 'Month']]} onPick={setDgrain} />
            </span>
          }
        >
          <TimeBars points={dpts} grain={dgrain} running={drun === 'run'} label="Deposits" open={open} />
        </Card>
      </div>

      <div className="ins__grid">
        <Card title="Funnel" sub="Applications that reached each stage · % of applications · step = from the stage before">
          <div className="ins-funnel">
            <div className="ins-funnel__row ins-funnel__head" aria-hidden="true">
              <span>Stage</span>
              <span />
              <span style={{ textAlign: 'right' }}>Applications</span>
              <span style={{ textAlign: 'right' }}>Share</span>
              <span style={{ textAlign: 'right' }}>Step</span>
            </div>
            {fun.map((x) => (
              <div className="ins-funnel__row" key={x.key}>
                <span>{x.label}</span>
                <span className="ins-funnel__bar">
                  <span className="ins-funnel__fill" style={{ width: `${x.share * 100}%` }} />
                </span>
                <span className="ins-funnel__n">
                  <Num apps={reached(apps, x)} open={open} title={x.label} />
                </span>
                <span className="ins-funnel__share">{pct(x.share)}</span>
                <span className="ins-funnel__step">{pct(x.step)}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Universities" sub={`Most applications first, ${allUnis.length} in all`} flush action={<CsvButton name="universities" rows={allUnis} cols={ucols} />}>
          <Table rows={allUnis} cols={ucols} rowKey={(u) => u.uni} what="universities" />
        </Card>
      </div>

      <Card title="Where applications are stuck" sub={`Live applications by stage and days since their status last changed`} flush>
        <div className="ins-scroll">
          <table className="itab ins-tab ins-heat">
            <thead>
              <tr>
                <th scope="col">Stage</th>
                {age.labels.map((l) => (
                  <th key={l} scope="col" className="n">{l}</th>
                ))}
                <th scope="col" className="n">Total</th>
                <th scope="col" className="n">Average</th>
              </tr>
            </thead>
            <tbody>
              {age.rows.map((r) => (
                <tr key={r.m.key}>
                  <th scope="row" style={{ background: 'var(--surface)', fontSize: 'inherit', color: 'var(--text)', fontWeight: 500 }}>{r.m.label}</th>
                  {r.cells.map((c, i) => (
                    <td key={i} className={`n h${heat(c.length)}`}>
                      <Num apps={c} open={open} title={`${r.m.label}, ${age.labels[i]} since last change`} />
                    </td>
                  ))}
                  <td className="n"><Num apps={r.total} open={open} title={`${r.m.label}: live`} /></td>
                  <td className="n">{r.avg.toFixed(1)} d</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Drill open={!!drill} title={drill?.title ?? ''} apps={drill?.apps ?? []} d={d} s={s} now={now} onClose={() => setDrill(null)} />
    </div>
  );
}
