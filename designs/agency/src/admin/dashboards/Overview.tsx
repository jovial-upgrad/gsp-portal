import { useMemo, useState } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { PageHead, RecordTabs } from '../../institution/records/parts';
import { TimeBars } from './TimeBars';
import { useSettings } from './settings';
import { FUNNEL, MILESTONES, STAGE_ROWS, sampleDashApps, type DashApp, type MilestoneKey } from './data';
import { useAges, DashFilters, ListSheet, fmt, pct, useDashFilters } from './shared';

type View = 'all' | 'live' | 'closed';
const receivedOf = (a: DashApp) => a.received;
const depositOf = (a: DashApp) => a.deposited;
const SPLIT = ['safe', 'wip', 'drop'] as const;
const SPLIT_WHAT = { safe: 'visa granted', wip: 'in progress', drop: 'all closed' } as const;
type StudentKey = 'unique' | 'paid' | 'safe' | 'drop' | 'wip';

/**
 * GSP · Admin › Dashboards › Overview (Nesil, 3 Dec). Filters first, in one line: Intake, Destination, University and Source country,
 * with Sales region, Regional manager, Application BDM, RP and the Received dates under Advanced filters. Then
 * All, Live and Closed. Then one card for each step an application reaches (Applications, Submitted to university,
 * Offer received, Tuition or deposit paid, Confirmation letter received, Student enrolled) and, for live ones, Idle
 * 5+ days: the number and one line under it. A card opens its applications in a pop-up, oldest status change first,
 * 20 at a time, with Download CSV. Then Students (Nesil, 3 Dec): each student once, however many applications they
 * have, from every application the filters leave whichever tab is open: Unique applicants, Reached tuition or deposit
 * paid, Safe (a visa granted on any), Drop (every application closed) and WIP (the rest); each opens their applications.
 * Then the Application Funnel (Nesil, 3 Dec): a row per stage, from Application initiated to Student enrolled, with
 * the count, its share of all and the step from the stage before; the lowest step is marked Biggest drop.
 * Then Where applications are stuck (Nesil, 3 Dec): a bar per stage, as long as its live applications, split into six
 * ranges of days since the status last changed, pale amber to red; each stage's count and average days beside it.
 * Then Top universities (Nesil, 3 Dec): the 10 with the most applications (Show all for every one), with applications,
 * offers, deposits and the application-to-offer rate; a number opens its applications.
 * Then two charts side by side, from the same applications: Applications by the day they came in, and Deposits by the
 * day the deposit was confirmed; a bar opens its applications.
 */
export function DashOverview() {
  const apps = useMemo(() => sampleDashApps(), []);
  const f = useDashFilters(apps);
  // Dashboard settings: when an application counts as idle, the age bands and the charts' lengths
  const st = useSettings();
  const IDLE_DAYS = st.idleDays;
  const AGES = useAges();
  const [view, setView] = useState<View>('all');
  const [open, setOpen] = useState<MilestoneKey | null>(null);
  const [openStu, setOpenStu] = useState<StudentKey | null>(null);
  const [allUnis, setAllUnis] = useState(false);
  const [hotAge, setHotAge] = useState<[number, number] | null>(null);
  const [list, setList] = useState<{ title: string; rows: DashApp[] } | null>(null);

  const { filtered } = f;
  const live = filtered.filter((a) => !a.closed);
  const closed = filtered.filter((a) => a.closed);
  const base = view === 'all' ? filtered : view === 'live' ? live : closed;
  const reached = (k: MilestoneKey) => (k === 'idle' ? base.filter((a) => !a.closed && a.step < 10 && a.idle >= IDLE_DAYS) : base.filter((a) => a.step >= MILESTONES.find((m) => m.key === k)!.from));

  const cards: { key: MilestoneKey; label: string; n: number; line: string }[] = [
    ...MILESTONES.map((m) => {
      const n = reached(m.key).length;
      const line = m.key === 'all' ? (view === 'all' ? `${fmt(live.length)} live` : view === 'live' ? 'Open now' : 'Closed') : `${pct(n, base.length)} of all`;
      return { key: m.key, label: m.label, n, line };
    }),
    ...(view === 'closed' ? [] : [{ key: 'idle' as const, label: `Idle ${IDLE_DAYS}+ days`, n: reached('idle').length, line: `${pct(reached('idle').length, base.filter((a) => !a.closed && a.step < 10).length)} of live` }]),
  ];
  const openCard = cards.find((c) => c.key === open);
  const steps = cards.filter((c) => c.key !== 'idle');
  const idleCard = cards.find((c) => c.key === 'idle');

  // Students: each counts once, from every application the filters leave (the tab doesn't change them)
  const byStudent = new Map<string, DashApp[]>();
  filtered.forEach((a) => byStudent.set(a.studentId, [...(byStudent.get(a.studentId) ?? []), a]));
  const groups = [...byStudent.values()];
  const kindOf = (l: DashApp[]): 'safe' | 'drop' | 'wip' => (l.some((a) => a.visa) ? 'safe' : l.every((a) => a.closed) ? 'drop' : 'wip');
  const stuGroups = (k: StudentKey) => (k === 'unique' ? groups : k === 'paid' ? groups.filter((l) => l.some((a) => a.step >= 7)) : groups.filter((l) => kindOf(l) === k));
  const stuCards: { key: StudentKey; label: string; n: number; line: string }[] = (
    [
      ['unique', 'Unique applicants'],
      ['paid', 'Reached tuition or deposit paid'],
      ['safe', 'Safe'],
      ['drop', 'Drop'],
      ['wip', 'WIP'],
    ] as const
  ).map(([key, label]) => {
    const n = stuGroups(key).length;
    return { key, label, n, line: key === 'unique' ? `${fmt(filtered.length)} applications` : `${pct(n, groups.length)} of students` };
  });
  const stuOpen = stuCards.find((c) => c.key === openStu);
  const stu = (k: StudentKey) => stuCards.find((c) => c.key === k)!;
  const paidPct = groups.length ? (stu('paid').n / groups.length) * 100 : 0;
  const stuRows = openStu ? stuGroups(openStu).flat() : [];

  // the Application Funnel: each stage's applications, its share of all, and the step from the stage before
  const funnel = FUNNEL.map((f) => ({ label: f.label, rows: base.filter(f.reached) }));
  const steps2 = funnel.map((f, i) => (i && funnel[i - 1].rows.length ? f.rows.length / funnel[i - 1].rows.length : null));
  const worst = steps2.reduce<number | null>((w, s, i) => (s !== null && funnel[i - 1].rows.length >= 10 && (w === null || s < steps2[w]!) ? i : w), null);
  const fpct = (x: number) => `${(x * 100).toFixed(1)}%`;

  // Where applications are stuck: live ones by stage and days since their status last changed (the tab doesn't change it)
  const liveNow = filtered.filter((a) => !a.closed && a.step < 10);
  const stuckStages = STAGE_ROWS.map((stage) => {
    const rows = liveNow.filter((a) => a.stage === stage);
    return { stage, rows, cells: AGES.map((g) => rows.filter((a) => a.idle >= g.lo && a.idle <= g.hi)), avg: rows.length ? rows.reduce((t, a) => t + a.idle, 0) / rows.length : 0 };
  });
  const stuckTop = Math.max(1, ...stuckStages.map((s) => s.rows.length));

  // Top universities: the most applications first; offers (Offer received or later) and deposits (paid or later)
  const uniRows = [...new Set(base.map((a) => a.university))]
    .map((u) => {
      const rows = base.filter((a) => a.university === u);
      return { name: u, dest: rows[0].destination, rows, offers: rows.filter((a) => a.step >= 4), deposits: rows.filter((a) => a.step >= 7) };
    })
    .sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name));
  const shownUnis = allUnis ? uniRows : uniRows.slice(0, 10);

  return (
    <div className="ipage dov">
      <PageHead title="Overview" lead="Where applications stand: filter them, then open any number for its list." />

      <DashFilters f={f} id="dov" />

      <RecordTabs
        id="dov-view"
        label="Applications"
        tab={view}
        setTab={setView}
        tabs={[
          { key: 'all', label: 'All', n: filtered.length },
          { key: 'live', label: 'Live', n: live.length },
          { key: 'closed', label: 'Closed', n: closed.length },
        ]}
      />

      <section className="card dov__flow" aria-label={`${view === 'all' ? 'All' : view === 'live' ? 'Live' : 'Closed'} applications`} id="dov-view-panel" role="tabpanel" aria-labelledby={`dov-view-${view}`}>
        {/* 3 Dec (Nesil): the journey as one flowing band, its height the share still on it at each step */}
        <div className="dov__steps" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
          {steps.map((c, i) => {
            const nx = steps[Math.min(i + 1, steps.length - 1)];
            // a square-root scale, so the later steps stay visible; the numbers carry the exact count
            const h = (k: number) => (k ? Math.max(6, 92 * Math.sqrt(k / Math.max(1, steps[0].n))) : 2);
            const [t1, b1, t2, b2] = [50 - h(c.n) / 2, 50 + h(c.n) / 2, 50 - h(nx.n) / 2, 50 + h(nx.n) / 2];
            const last = i === steps.length - 1;
            return (
              <button key={c.key} type="button" className="dov__step" onClick={() => setOpen(c.key)}>
                <span className="dov__label">
                  {c.label}
                  <Icon name="chevronRight" size={16} className="dov__go" />
                </span>
                <span className="dov__n num">{fmt(c.n)}</span>
                <span className="dov__line">{c.line}</span>
                <svg className="dov__band" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  <path d={last ? `M0 ${t1} H100 V${b1} H0 Z` : `M0 ${t1} H62 C82 ${t1} 82 ${t2} 100 ${t2} V${b2} C82 ${b2} 82 ${b1} 62 ${b1} H0 Z`} />
                </svg>
              </button>
            );
          })}
        </div>
        {idleCard && (
          <button type="button" className="dov__idle" onClick={() => setOpen('idle')}>
            <span className="dov__idle-ic" aria-hidden="true">
              <Icon name="clock" size={16} />
            </span>
            <span>
              <strong className="num">{fmt(idleCard.n)}</strong> live applications haven’t moved in {IDLE_DAYS}+ days
            </span>
            <span className="dov__idle-pct">{idleCard.line}</span>
            <Icon name="chevronRight" size={16} className="dov__go" />
          </button>
        )}
      </section>

      <section className="card dov__people" aria-labelledby="dov-stu-h">
        <h2 className="dov__h" id="dov-stu-h">
          Students
        </h2>
        <div className="dov__pgrid">
          <button type="button" className="dov__uniq" onClick={() => setOpenStu('unique')}>
            <span className="dov__label">
              Unique applicants
              <Icon name="chevronRight" size={16} className="dov__go" />
            </span>
            <span className="dov__big num">{fmt(stu('unique').n)}</span>
            <span className="dov__line">from {fmt(filtered.length)} applications</span>
          </button>
          <div className="dov__split">
            <div className="dov__stack" aria-hidden="true">
              {SPLIT.map((k) =>
                stu(k).n ? (
                  <button key={k} type="button" tabIndex={-1} className={`dov__seg is-${k}`} style={{ flexGrow: stu(k).n }} onClick={() => setOpenStu(k)} />
                ) : null,
              )}
            </div>
            <div className="dov__legend">
              {SPLIT.map((k) => (
                <button key={k} type="button" className={`dov__key is-${k}`} onClick={() => setOpenStu(k)}>
                  <span className="dov__dot" aria-hidden="true" />
                  <span className="dov__klabel">{stu(k).label}</span>
                  <span className="dov__kn num">{fmt(stu(k).n)}</span>
                  <span className="dov__kline">
                    {stu(k).line.replace(' of students', '')} · {SPLIT_WHAT[k]}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <button type="button" className="dov__ringbtn" onClick={() => setOpenStu('paid')}>
            <svg className="dov__ring" viewBox="0 0 36 36" aria-hidden="true">
              <circle cx="18" cy="18" r="15.9" pathLength="100" className="dov__ring-bg" />
              <circle cx="18" cy="18" r="15.9" pathLength="100" className="dov__ring-fg" strokeDasharray={`${paidPct} 100`} />
            </svg>
            <span className="dov__ringtxt">
              <span className="dov__label">
                {stu('paid').label}
                <Icon name="chevronRight" size={16} className="dov__go" />
              </span>
              <span className="dov__kn num">{fmt(stu('paid').n)} students</span>
              <span className="dov__line">{stu('paid').line}</span>
            </span>
          </button>
        </div>
      </section>

      <section className="card dov__funnel" aria-labelledby="dov-fun-h">
        <h2 className="dov__h" id="dov-fun-h">
          Application Funnel
        </h2>
        <p className="dov__clead">How many reached each stage, their share of all, and the step from the stage before. A stage opens its applications.</p>
        <div className="dov__frow dov__frow--head" aria-hidden="true">
          <span>Stage</span>
          <span>Applications</span>
          <span>Share</span>
          <span>Step</span>
        </div>
        <ol className="dov__flist">
          {funnel.map((f, i) => {
            const share = base.length ? f.rows.length / base.length : 0;
            const step = steps2[i];
            return (
              <li key={f.label}>
                <button
                  type="button"
                  className={`dov__frow ${worst === i ? 'is-worst' : ''}`}
                  aria-label={`${f.label}: ${fmt(f.rows.length)} applications, ${fpct(share)} of all${step === null ? '' : `, ${fpct(step)} of the stage before`}${worst === i ? ', the biggest drop' : ''}`}
                  onClick={() => setList({ title: f.label, rows: f.rows })}
                >
                  <span className="dov__fname">{f.label}</span>
                  <span className="dov__fn num">{fmt(f.rows.length)}</span>
                  <span className="dov__fshare num">{fpct(share)}</span>
                  <span className="dov__fstep num">
                    {step === null ? '–' : fpct(step)}
                    {worst === i && <span className="dov__fdrop">Biggest drop</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="card dov__stuck" aria-labelledby="dov-stuck-h">
        {/* 3 Dec (Nesil, 2nd look): a bar per stage, as long as its live applications, split by how long they've waited */}
        <h2 className="dov__h" id="dov-stuck-h">
          Where applications are stuck
        </h2>
        <p className="dov__clead">Live applications at each stage, split by days since their status last changed. The redder, the longer they’ve waited. A part opens its applications.</p>
        <ul className="dov__agekey" aria-label="Days since the last change">
          {AGES.map((g, j) => (
            <li key={g.label}>
              <span className={`dov__agesw a${j}`} aria-hidden="true" />
              {g.label} days
            </li>
          ))}
        </ul>
        <ol className="dov__ages">
          {stuckStages.map((s, i) => (
            <li key={s.stage} className="dov__age">
              <span className="dov__agename">
                {s.stage}
                <span className="dov__sub">
                  <span className="num">{fmt(s.rows.length)}</span> live
                </span>
              </span>
              <span className="dov__agetrack">
                <span className="dov__agebar" style={{ width: `${(s.rows.length / stuckTop) * 100}%` }}>
                  {s.cells.map((c, j) =>
                    c.length ? (
                      <button
                        key={AGES[j].label}
                        type="button"
                        className={`dov__ageseg a${j} ${hotAge?.[0] === i && hotAge[1] === j ? 'is-hot' : ''}`}
                        style={{ flexGrow: c.length }}
                        aria-label={`${s.stage}, ${AGES[j].label} days since the last change: ${fmt(c.length)} applications`}
                        onMouseEnter={() => setHotAge([i, j])}
                        onMouseLeave={() => setHotAge(null)}
                        onFocus={() => setHotAge([i, j])}
                        onBlur={() => setHotAge(null)}
                        onClick={() => setList({ title: `${s.stage} · ${AGES[j].label} days since the last change`, rows: c })}
                      >
                        {c.length / stuckTop >= 0.07 && <span className="num">{fmt(c.length)}</span>}
                        {hotAge?.[0] === i && hotAge[1] === j && (
                          <span className="dov__agetip" aria-hidden="true">
                            {AGES[j].label} days · <span className="num">{fmt(c.length)}</span>
                          </span>
                        )}
                      </button>
                    ) : null,
                  )}
                </span>
              </span>
              <span className="dov__ageavg">
                <span className="dov__ageavgv">
                  <span className="num">{Math.round(s.avg)}</span> days
                </span>
                <span className="dov__sub">average</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="card dov__unis" aria-labelledby="dov-uni-h">
        <div className="dov__uhead">
          <div>
            <h2 className="dov__h" id="dov-uni-h">
              Top universities
            </h2>
            <p className="dov__clead">
              {allUnis ? `All ${uniRows.length}, the most applications first.` : `The ${Math.min(10, uniRows.length)} with the most applications, of ${uniRows.length}.`} A number opens its applications.
            </p>
          </div>
          {uniRows.length > 10 && (
            <Button variant="secondary" size="sm" aria-expanded={allUnis} aria-controls="dov-uni-tab" onClick={() => setAllUnis((v) => !v)}>
              {allUnis ? 'Show top 10' : 'Show all'}
            </Button>
          )}
        </div>
        {uniRows.length ? (
          <table className="dov__utab" id="dov-uni-tab">
            <thead>
              <tr>
                <th scope="col">University</th>
                <th scope="col">Applications</th>
                <th scope="col">Offers</th>
                <th scope="col">Deposits</th>
                <th scope="col">Application to offer</th>
              </tr>
            </thead>
            <tbody>
              {shownUnis.map((u, i) => (
                <tr key={u.name}>
                  <th scope="row">
                    <span className="dov__ucell">
                      <span className="dov__urank num" aria-hidden="true">
                        {i + 1}
                      </span>
                      <span className="dov__uname">
                        {u.name}
                        <span className="dov__sub">{u.dest}</span>
                      </span>
                    </span>
                  </th>
                  {(
                    [
                      ['applications', u.rows],
                      ['offers', u.offers],
                      ['deposits', u.deposits],
                    ] as const
                  ).map(([w, rows]) => (
                    <td key={w}>
                      {rows.length ? (
                        <button type="button" className="dov__nlink num" aria-label={`${u.name}: ${fmt(rows.length)} ${w}`} onClick={() => setList({ title: `${u.name} · ${w[0].toUpperCase()}${w.slice(1)}`, rows: [...rows] })}>
                          {fmt(rows.length)}
                        </button>
                      ) : (
                        <span className="num">0</span>
                      )}
                    </td>
                  ))}
                  <td className="dov__urate num">{fpct(u.rows.length ? u.offers.length / u.rows.length : 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="dov__none">No applications here with these filters.</p>
        )}
      </section>

      <div className="dov__charts">
        <TimeBars id="dov-apps" title="Applications" lead="By the day it came in. A bar opens its applications." items={filtered} dateOf={receivedOf} what="applications" span={{ day: st.overviewDays, week: st.overviewWeeks }} onOpen={(title, rows) => setList({ title, rows })} />
        <TimeBars id="dov-dep" title="Deposits" lead="By the day the deposit was confirmed. A bar opens its applications." items={filtered} dateOf={depositOf} what="deposits" span={{ day: st.overviewDays, week: st.overviewWeeks }} onOpen={(title, rows) => setList({ title, rows })} />
      </div>

      <ListSheet open={!!list} title={list?.title ?? ''} rows={list?.rows ?? []} onClose={() => setList(null)} />
      <ListSheet open={!!openCard} title={openCard?.label ?? ''} rows={open ? reached(open) : []} onClose={() => setOpen(null)} />
      <ListSheet open={!!stuOpen} title={stuOpen?.label ?? ''} rows={stuRows} students={stuOpen?.n} onClose={() => setOpenStu(null)} />
    </div>
  );
}
