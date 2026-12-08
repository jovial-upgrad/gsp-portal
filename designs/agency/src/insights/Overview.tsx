import { useMemo, useState } from 'react';
import { PageHead } from '../institution/records/parts';
import type { Reporting, RepApp } from './data';
import { DEFER_KIND } from '../data/applications';
import { ageing, applyFilters, isDeferred, byUniversity, daysSince, funnel, isLive, lastChange, pct, reached, reachedAt, series, studentStates, type Filters, type Grain, type InsightSettings } from './metrics';
import { Icon } from '../components/Icon';
import { Card, CsvButton, Drill, FilterBar, Info, Nil, Num, Seg, Table, TimeBars, type Col } from './parts';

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
  // D10 (8 Dec): one control above both charts
  const dgrain = grain, drun = run;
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
    { h: 'University', v: (u) => <span className="ins-uni"><span className="ins-uni__rank" aria-hidden="true">{allUnis.indexOf(u) + 1}</span><span className="ins-uni__name">{u.name}<span>{u.country}</span></span></span>, csv: (u) => u.name },
    { h: 'Destination', v: (u) => u.country, csv: (u) => u.country },
    { h: 'Applications', n: true, v: (u) => <Num apps={u.apps} open={open} title={`${u.name}: applications`} />, csv: (u) => u.apps.length },
    { h: 'Offers', n: true, v: (u) => <Num apps={u.offers} open={open} title={`${u.name}: offers`} />, csv: (u) => u.offers.length },
    { h: 'Deposits', n: true, v: (u) => <Num apps={u.deposits} open={open} title={`${u.name}: deposits`} />, csv: (u) => u.deposits.length },
    { h: 'Application to offer', n: true, v: (u) => pct(u.rate), csv: (u) => pct(u.rate) },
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
  const share = (a: number, b: number) => (b ? pct(a / b) : '—');
  // 4 Dec (Nesil's design language, R480): the journey as one card, a column per milestone and one band flowing under
  // them, its height the share still on the journey (to scale, the first column full)
  const steps = (['received', 'submitted', 'offer', 'deposit', 'enroldoc', 'enrolled'] as const).map((k) => ({ k, m: M(k), l: k === 'received' ? received : reached(apps, M(k)) }));
  const tall = (l: RepApp[]) => (received.length ? Math.max(0.04, l.length / received.length) : 0);
  const worst = fun.reduce<number | null>((w, x, i) => (x.step !== null && (w === null || x.step < (fun[w].step ?? 1)) ? i : w), null);
  // Where applications are stuck: one scale (the fullest stage fills the track); the parts warm from pale to red
  const fullest = Math.max(1, ...age.rows.map((r) => r.total.length));
  const tone = (i: number) => `a${Math.round((i * 5) / Math.max(1, age.labels.length - 1))}`;
  const ringR = 34, ringC = 2 * Math.PI * ringR;
  const depShare = st.students ? st.deposit.length / st.students : 0;
  return (
    <div className="ins">
      <PageHead title="Overview" lead="Where every application is, for the filters you pick. Every number opens its applications." />
      <FilterBar d={d} f={f} set={setF} />

      <section className="ins-card ins-flow" aria-labelledby="ins-flow-t">
        {/* D7 (8 Dec): the tiles are the key stages; the funnel further down has every stage */}
        <h2 className="ins-card__t ins-flow__t" id="ins-flow-t">
          Key stages
          <Info text={`${steps.map((x) => (x.k === 'received' ? 'Applications' : x.m.label)).join(', ')}: the milestones set in Dashboard settings. A deferral is two applications (the original, closed as ${DEFER_KIND}, and its copy). The Application funnel below lists every stage.`} />
        </h2>
        <div className="ins-flow__steps" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
          {steps.map((x, i) => {
            const h0 = tall(x.l), h1 = tall(steps[i + 1]?.l ?? x.l);
            const H = 72, y = (h: number) => (H - h * H) / 2;
            return (
              <button key={x.k} type="button" className="ins-flow__step" onClick={() => x.l.length && open(x.m.label, x.l)} aria-label={`${x.m.label}: ${x.l.length.toLocaleString('en-GB')}, open the list`}>
                <span className="ins-flow__label">
                  {x.k === 'received' ? 'Applications' : x.m.label}
                  <Icon name="arrowRight" size={14} className="ins-flow__go" />
                </span>
                <span className="ins-flow__n">{x.l.length.toLocaleString('en-GB')}</span>
                <span className="ins-flow__line">{x.k === 'received' ? `${live.length.toLocaleString('en-GB')} live` : `${share(x.l.length, received.length)} of all`}</span>
                <svg className="ins-flow__band" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true">
                  <path d={`M0,${y(h0)} C50,${y(h0)} 50,${y(h1)} 100,${y(h1)} L100,${H - y(h1)} C50,${H - y(h1)} 50,${H - y(h0)} 0,${H - y(h0)} Z`} />
                </svg>
              </button>
            );
          })}
        </div>
        <div className="ins-flow__foot">
          <button type="button" className="ins-flow__idle" onClick={() => idle.length && open(`Idle ${s.idleDays}+ days`, idle)}>
            <span className="ins-flow__idle-ic" aria-hidden="true">
              <Icon name="clock" size={16} />
            </span>
            <span>
              <strong>{idle.length.toLocaleString('en-GB')}</strong> live {idle.length === 1 ? 'application hasn’t' : 'applications haven’t'} moved in {s.idleDays}+ days
            </span>
            <span className="ins-flow__pct">{share(idle.length, live.length)} of live</span>
            <Icon name="chevronRight" size={16} className="ins-flow__go" />
          </button>
          {/* README: a Deferred count on Overview (each copy counts as a new application) */}
          <button type="button" className="ins-flow__def" onClick={() => deferred.length && open(DEFER_KIND, deferred)} aria-label={`${DEFER_KIND}: ${deferred.length}, open the list`}>
            <span className="ins-flow__defk">{DEFER_KIND}</span>
            <span className="ins-flow__defn">{deferred.length.toLocaleString('en-GB')}</span>
            <span className="ins-flow__pct">closed to defer; each copy counts as a new application</span>
          </button>
        </div>
      </section>

      <section className="ins-card ins-people" aria-labelledby="ins-people-t">
        <div>
          <h2 className="ins-card__t" id="ins-people-t">
            Students
            <Info text={`Safe: ${M('visa').label} on any of their applications. In progress: still moving. Drop: every application closed.`} />
          </h2>
          <p className="ins-card__sub">Each student counts once, however many applications they have.</p>
        </div>
        <div className="ins-people__grid">
          <button type="button" className="ins-people__uniq" onClick={() => open('Unique applicants', apps)}>
            <span className="ins-flow__label">Unique applicants</span>
            <span className="ins-people__big">{st.students.toLocaleString('en-GB')}</span>
            <span className="ins-flow__line">from {apps.length.toLocaleString('en-GB')} applications</span>
          </button>
          <div className="ins-people__split">
            <div className="ins-people__stack" role="img" aria-label={`Safe ${st.safe.length}, In progress ${st.wip.length}, Drop ${st.drop.length}`}>
              {([['safe', st.safe], ['wip', st.wip], ['drop', st.drop]] as const).map(([k, l]) =>
                l.length ? <span key={k} className={`ins-people__seg is-${k}`} style={{ flexGrow: l.length }} title={`${k === 'wip' ? 'In progress' : k[0].toUpperCase() + k.slice(1)}: ${l.length}`} /> : null,
              )}
            </div>
            <div className="ins-people__keys">
              {([['safe', 'Safe', st.safe], ['wip', 'In progress', st.wip], ['drop', 'Drop', st.drop]] as const).map(([k, t, l]) => (
                <button key={k} type="button" className={`ins-people__key is-${k}`} onClick={() => l.length && open(`Students: ${t}`, studentsOf(l))}>
                  <span className="ins-people__dot" aria-hidden="true" />
                  <span className="ins-people__kt">{t}</span>
                  <span className="ins-people__kn">{l.length.toLocaleString('en-GB')}</span>
                  <span className="ins-flow__line">{share(l.length, st.students)} of students</span>
                </button>
              ))}
            </div>
          </div>
          <button type="button" className="ins-people__ring" onClick={() => st.deposit.length && open(`Students who reached ${M('deposit').label}`, studentsOf(st.deposit))}>
            <svg viewBox="0 0 76 76" aria-hidden="true">
              <circle className="ins-people__ring-bg" cx="38" cy="38" r={ringR} />
              <circle className="ins-people__ring-fg" cx="38" cy="38" r={ringR} strokeDasharray={`${depShare * ringC} ${ringC}`} />
            </svg>
            <span className="ins-people__rt">
              <span className="ins-flow__label">Reached {M('deposit').label}</span>
              <span className="ins-people__kn">{st.deposit.length.toLocaleString('en-GB')} students</span>
              <span className="ins-flow__line">{share(st.deposit.length, st.students)} of students</span>
            </span>
          </button>
        </div>
      </section>

      <div className="ins-ctrls ins-ctrls--charts" role="group" aria-label="Both charts">
        <Seg label="Show" value={run} items={[['per', 'Per period'], ['run', 'Running total']]} onPick={setRun} />
        <Seg label="Group by" value={grain} items={[['day', 'Day'], ['week', 'Week'], ['month', 'Month']]} onPick={setGrain} />
      </div>
      <div className="ins__grid">
        <Card title="Applications" sub="By date received. A bar opens its applications.">
          <TimeBars points={pts} grain={grain} running={run === 'run'} label="Applications received" open={open} />
        </Card>
        <Card title="Deposits" sub="By the date the deposit was confirmed.">
          <TimeBars points={dpts} grain={dgrain} running={drun === 'run'} label="Deposits" open={open} />
        </Card>
      </div>

      <Card title="Application funnel" sub="How many reached each stage. A number opens its applications." info="Share: of every application. Step: of the stage before.">
        <div className="ins-scroll">
          <table className="itab ins-tab ins-ftab">
            <thead>
              <tr>
                <th scope="col">Stage</th>
                <th scope="col" className="n">Applications</th>
                <th scope="col" className="n">Share</th>
                <th scope="col" className="n">Step</th>
              </tr>
            </thead>
            <tbody>
              {fun.map((x, i) => (
                <tr key={x.key} className={i === worst ? 'is-worst' : undefined}>
                  <td>{x.label}</td>
                  <td className="n">
                    <Num apps={reached(apps, x)} open={open} title={x.label} />
                  </td>
                  <td className="n">{pct(x.share)}</td>
                  <td className="n">
                    {i === worst && <span className="ins-drop">Biggest drop</span>}
                    {x.step === null ? <Nil /> : pct(x.step)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Where applications are stuck" sub="Live applications at each stage, by days since their status last changed." info="The redder, the longer they've waited. A part opens its applications; hover a narrow part for its count. Average wait: the mean days since the status last changed, for that stage's live applications.">
        <ul className="ins-agekey" aria-label="Days since the status last changed">
          {age.labels.map((l, i) => (
            <li key={l}>
              <span className={`ins-agesw ${tone(i)}`} aria-hidden="true" />
              {l}
            </li>
          ))}
        </ul>
        <ol className="ins-ages">
          {age.rows.map((r) => (
            <li key={r.m.key} className="ins-age">
              <span className="ins-age__name">
                {r.m.label}
                <Num apps={r.total} open={open} title={`${r.m.label}: live`}>
                  {`${r.total.length.toLocaleString('en-GB')} live`}
                </Num>
              </span>
              <span className="ins-age__track">
                <span className="ins-age__bar" style={{ width: `${(r.total.length / fullest) * 100}%` }}>
                  {r.cells.map((c, i) =>
                    c.length ? (
                      <button key={i} type="button" className={`ins-age__seg ${tone(i)}`} style={{ flexGrow: c.length }} title={`${age.labels[i]}: ${c.length}`} aria-label={`${r.m.label}, ${age.labels[i]}: ${c.length}, open the list`} onClick={() => open(`${r.m.label}, ${age.labels[i]} since last change`, c)}>
                        {/* D12 (8 Dec): no number on a part too narrow for it (it's in the hover) */}
                        {c.length / fullest >= 0.05 && <span className="ins-age__n">{c.length}</span>}
                      </button>
                    ) : null,
                  )}
                </span>
              </span>
              <span className="ins-age__avg">
                {r.avg.toFixed(0)} days
                <span>average wait</span>
              </span>
            </li>
          ))}
        </ol>
      </Card>

      <Card title="Universities" sub={`Most applications first, ${allUnis.length} in all. A number opens its applications.`} flush action={<CsvButton name="universities" rows={allUnis} cols={ucols} />}>
        <Table rows={allUnis} cols={ucols.filter((c) => c.h !== 'Destination')} rowKey={(u) => u.uni} what="universities" />
      </Card>
      <Drill open={!!drill} title={drill?.title ?? ''} apps={drill?.apps ?? []} d={d} s={s} now={now} onClose={() => setDrill(null)} />
    </div>
  );
}
