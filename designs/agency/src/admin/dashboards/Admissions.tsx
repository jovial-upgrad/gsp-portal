import { useMemo, useState } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { SelectMenu } from '../../components/SelectMenu';
import { PageHead, Pager, RecordTabs, downloadCsv, usePaged } from '../../institution/records/parts';
import { CountedFilters, useCounted } from './frame';
import { TileCards } from './StatCards';
import { STEPS, STAGE_ROWS, topSlabOf, type DashApp } from './data';
import type { CourseRec } from '../../institution/data/catalogue';
import { dashSource, shownTabs } from './source';
import { useSettings } from './settings';
import { daysTo, intakeState, money } from '../../data/courses';
import { N, useAges, bandsOf, AppLink, rejectionReasons, courseOf, interviewsOf, officerOf, rejectionOf, type Outcome, AppSheet, ListSheet, Seg, daysBetween, fmt, longDate, pct, statusOf } from './shared';

type Tab = 'unis' | 'ageing' | 'pre' | 'post' | 'offers' | 'cas' | 'visa' | 'interview' | 'reports';
type AgeOn = 'idle' | 'stage';
const TABS: { key: Tab; label: string }[] = [
  { key: 'unis', label: 'University tracker' },
  { key: 'ageing', label: 'Pipeline & ageing' },
  { key: 'pre', label: 'Pre-submission' },
  { key: 'post', label: 'Post-submission' },
  { key: 'offers', label: 'Offers' },
  { key: 'cas', label: 'Confirmation letter' },
  { key: 'visa', label: 'Deposit to visa' },
  { key: 'interview', label: 'Interview tracker' },
  { key: 'reports', label: 'Reports' },
];
const STAGES = STAGE_ROWS;
const csvName = (s: string) => `${s.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;

/**
 * GSP · Admin › Dashboards › Admissions (Nesil, 4 Dec). The filters as on Overview, with All, Live and Closed in the
 * filter card (no tabs inside tabs); then nine sections as tabs. University tracker: a line of totals, then each
 * university's applications, offers, deposits, confirmation letters, enrolments and deferrals, with the rates and how many
 * more deposits reach its top slab. Pipeline & ageing: live applications aged by days since the status last changed or
 * days in the stage, from 3+ to 30+ days: totals, a bar per stage split by age, and who to chase, oldest first. Every
 * number opens its applications; an application ID opens the application. All nine sections are built.
 */
export function DashAdmissions() {
  const c = useCounted();
  const { sample, asOf, f } = c;
  // Jovial, 14 Dec (late): only the tabs the role may see (Permission Roles › Dashboards)
  const tabs = shownTabs('admissions', TABS);
  const [tab0, setTab] = useState<Tab>(tabs[0]?.key ?? 'unis');
  const tab = tabs.some((t) => t.key === tab0) ? tab0 : tabs[0]?.key ?? 'unis';
  const [list, setList] = useState<{ title: string; rows: DashApp[] } | null>(null);
  const [app, setApp] = useState<DashApp | null>(null);
  const { filtered, base } = c;
  const open = (title: string, rows: DashApp[]) => setList({ title, rows });

  return (
    <div className="ipage dov dad">
      <PageHead title="Admissions" lead="Where every application stands, by university, stage and how long it has waited." />

      <CountedFilters c={c} id="dad" />

      <RecordTabs id="dad-tab" label="Admissions sections" tabs={tabs} tab={tab} setTab={setTab} />
      <div id="dad-tab-panel" role="tabpanel" aria-labelledby={`dad-tab-${tab}`} className="dad__panel">
        {tab === 'unis' ? (
          <UniTracker rows={base} open={open} />
        ) : tab === 'interview' ? (
          <InterviewTracker all={filtered} open={open} onApp={setApp} />
        ) : tab === 'reports' ? (
          <Reports all={filtered} dests={f.dests} unis={f.unis} open={open} />
        ) : tab === 'visa' ? (
          <DepositToVisa all={filtered} asOf={asOf} open={open} onApp={setApp} />
        ) : tab === 'cas' ? (
          <ConfirmationLetter all={filtered} sample={sample} open={open} />
        ) : tab === 'offers' ? (
          <Offers all={filtered} open={open} />
        ) : tab === 'post' ? (
          <PostSubmission all={filtered} sample={sample} open={open} />
        ) : tab === 'pre' ? (
          <PreSubmission all={filtered} open={open} />
        ) : tab === 'ageing' ? (
          <Ageing all={filtered} open={open} onApp={setApp} />
        ) : (
          <section className="card dash-blank" aria-label={`${TABS.find((t) => t.key === tab)!.label}: comes next`}>
            <span className="dash-blank__ic" aria-hidden="true">
              <Icon name="chart" size={24} />
            </span>
            <p className="dash-blank__t">{TABS.find((t) => t.key === tab)!.label} comes next.</p>
          </section>
        )}
      </div>

      <ListSheet open={!!list} title={list?.title ?? ''} rows={list?.rows ?? []} onClose={() => setList(null)} />
      <AppSheet app={app} onClose={() => setApp(null)} />
    </div>
  );
}

function UniTracker({ rows, open }: { rows: DashApp[]; open: (t: string, r: DashApp[]) => void }) {
  const unis = useMemo(
    () =>
      [...new Set(rows.map((a) => a.university))]
        .map((u) => {
          const r = rows.filter((a) => a.university === u);
          const deposits = r.filter((a) => a.step >= 7);
          const slab = topSlabOf(u);
          return {
            name: u,
            dest: r[0].destination,
            rows: r,
            offers: r.filter((a) => a.step >= 4),
            deposits,
            cas: r.filter((a) => a.step >= 8),
            enrolled: r.filter((a) => a.step === 10),
            deferred: r.filter((a) => a.closed === 'Deferred'),
            slab,
            // Jovial, 15 Dec: the commission engine's own count toward the tier (enrolled, in its window), not the filtered deposits
            need: slab === null ? null : Math.max(0, slab.top - slab.count),
          };
        })
        .sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name)),
    [rows],
  );
  const pg = usePaged(unis, [rows.length], 10);
  const tot = (k: 'offers' | 'deposits' | 'cas' | 'enrolled' | 'deferred') => rows.filter((a) => unis.some((u) => u[k].includes(a)));
  const totals: { k: string; label: string; rows: DashApp[]; line: string }[] = [
    { k: 'apps', label: 'Applications', rows, line: `${fmt(unis.length)} universities` },
    { k: 'offers', label: 'Offers', rows: tot('offers'), line: `${pct(tot('offers').length, rows.length)} of applications` },
    { k: 'deposits', label: 'Deposits', rows: tot('deposits'), line: `${pct(tot('deposits').length, rows.length)} of applications` },
    { k: 'cas', label: 'Confirmation letters', rows: tot('cas'), line: `${pct(tot('cas').length, tot('deposits').length)} of deposits` },
    { k: 'enrolled', label: 'Enrolments', rows: tot('enrolled'), line: `${pct(tot('enrolled').length, rows.length)} of applications` },
    { k: 'deferred', label: 'Deferred', rows: tot('deferred'), line: 'Closed to defer' },
  ];
  const reached = unis.filter((u) => u.need === 0).length;
  const csv = () =>
    downloadCsv('university-tracker.csv', [
      ['University', 'Country', 'Applications', 'Offers', 'Application to offer', 'Deposits', 'Application to deposit', 'Confirmation letters', 'Enrolments', 'Deferred', 'Top slab (enrolled)', 'Enrolled toward it', 'Counting window', 'Needed for top slab'],
      ...unis.map((u) => [u.name, u.dest, u.rows.length, u.offers.length, pct(u.offers.length, u.rows.length), u.deposits.length, pct(u.deposits.length, u.rows.length), u.cas.length, u.enrolled.length, u.deferred.length, u.slab?.top ?? 'No tiers', u.slab?.count ?? '', u.slab ? `${u.slab.window}${u.slab.group ? ` (${u.slab.group})` : ''}` : '', u.need === null ? 'No tiers' : u.need]),
    ]);
  return (
    <>
      <TileCards items={totals} open={open} />
      <section className="card dov__unis dad__unis" aria-labelledby="dad-uni-h">
        <div className="dov__uhead">
          <div>
            <h2 className="dov__h" id="dad-uni-h">
              University performance
            </h2>
            <p className="dov__clead">
              Most applications first; under offers and deposits, their share of applications. {fmt(reached)} of {fmt(unis.filter((u) => u.slab !== null).length)} universities with tiers have reached their top slab. Needed for top slab counts enrolled students only, in the tier’s own counting window from the commission rules (its financial year, calendar year or intake), whatever the filters. A number opens its applications.
            </p>
          </div>
          <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} disabled={!unis.length} onClick={csv}>
            Download CSV
          </Button>
        </div>
        {unis.length ? (
          <>
            <div className="dad__scroll">
              <table className="dov__utab dad__utab" id="dad-uni-tab">
                <thead>
                  <tr>
                    <th scope="col">University</th>
                    <th scope="col">Applications</th>
                    <th scope="col">Offers</th>
                    <th scope="col">Deposits</th>
                    <th scope="col">Confirmation letters</th>
                    <th scope="col">Enrolments</th>
                    <th scope="col">Deferred</th>
                    <th scope="col" title="Enrolled students only, in the tier’s own counting window from the commission rules; the filters don’t apply.">Needed for top slab</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((u) => (
                    <tr key={u.name}>
                      <th scope="row">
                        <span className="dov__uname">
                          {u.name}
                          <span className="dov__sub">{u.dest}</span>
                        </span>
                      </th>
                      <td>
                        <N rows={u.rows} label={`${u.name}: applications`} title={`${u.name} · Applications`} open={open} />
                      </td>
                      <td>
                        <N rows={u.offers} label={`${u.name}: offers`} title={`${u.name} · Offers`} open={open} />
                        <span className="dov__sub num" title="Application to offer">{pct(u.offers.length, u.rows.length)}</span>
                      </td>
                      <td>
                        <N rows={u.deposits} label={`${u.name}: deposits`} title={`${u.name} · Deposits`} open={open} />
                        <span className="dov__sub num" title="Application to deposit">{pct(u.deposits.length, u.rows.length)}</span>
                      </td>
                      <td>
                        <N rows={u.cas} label={`${u.name}: confirmation letters`} title={`${u.name} · Confirmation letters`} open={open} />
                      </td>
                      <td>
                        <N rows={u.enrolled} label={`${u.name}: enrolments`} title={`${u.name} · Enrolments`} open={open} />
                      </td>
                      <td>
                        <N rows={u.deferred} label={`${u.name}: deferred`} title={`${u.name} · Deferred`} open={open} />
                      </td>
                      <td>
                        {u.need === null ? (
                          <span className="dad__slab is-none">No tiers</span>
                        ) : u.need === 0 ? (
                          <span className="dad__slab is-done">Reached</span>
                        ) : (
                          <span className="dad__slab is-to">
                            <span className="num">{fmt(u.need)}</span> more
                          </span>
                        )}
                        {u.slab !== null && (
                          <span className="dov__sub">
                            <span className="num">{fmt(u.slab.count)}</span> of <span className="num">{fmt(u.slab.top)}</span> enrolled, {u.slab.window}
                            {u.slab.group ? ` (${u.slab.group})` : ''}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager pg={pg} what="universities" />
          </>
        ) : (
          <p className="dov__none">No applications here with these filters.</p>
        )}
      </section>
    </>
  );
}

function Ageing({ all, open, onApp }: { all: DashApp[]; open: (t: string, r: DashApp[]) => void; onApp: (a: DashApp) => void }) {
  const [on, setOn] = useState<AgeOn>('idle');
  // Dashboard settings: the Aged choices (idle filter choices) and the age bands
  const { idleSteps: OVER } = useSettings();
  const AGES = useAges();
  const [over0, setOver] = useState<number>(OVER[0]);
  const over = OVER.includes(over0) ? over0 : OVER[0];
  const [hot, setHot] = useState<[number, number] | null>(null);
  const days = (a: DashApp) => (on === 'idle' ? a.idle : a.inStage);
  const onWord = on === 'idle' ? 'days since the last status change' : 'days in the current stage';
  const live = all.filter((a) => !a.closed && a.step < 10);
  const deferred = all.filter((a) => a.closed === 'Deferred');
  const aged = live.filter((a) => days(a) >= over).sort((a, b) => days(b) - days(a) || a.id.localeCompare(b.id));
  const stages = STAGES.map((stage) => {
    const rows = live.filter((a) => a.stage === stage);
    return { stage, rows, aged: rows.filter((a) => days(a) >= over), cells: AGES.map((g) => rows.filter((a) => days(a) >= g.lo && days(a) <= g.hi)), avg: rows.length ? rows.reduce((t, a) => t + days(a), 0) / rows.length : 0 };
  });
  const top = Math.max(1, ...stages.map((s) => s.rows.length));
  const pg = usePaged(aged, [on, over, all.length], 10);
  const csvMatrix = () =>
    downloadCsv(csvName(`ageing by stage ${onWord}`), [
      ['Stage', ...AGES.map((g) => `${g.label} days`), 'Total', `Aged ${over}+ days`, 'Average days'],
      ...stages.map((s) => [s.stage, ...s.cells.map((c) => c.length), s.rows.length, s.aged.length, Math.round(s.avg)]),
    ]);
  const csvChase = () =>
    downloadCsv(csvName(`aged ${over} plus days`), [
      ['Application ID', 'Student', 'University', 'Destination', 'Application BDM', 'RP', 'RP counsellor', 'Stage', 'Status', on === 'idle' ? 'Days since last status change' : 'Days in stage'],
      ...aged.map((a) => [a.id, a.student, a.university, a.destination, a.bdm, a.rp, a.counsellor, a.stage, statusOf(a), days(a)]),
    ]);
  return (
    <>
      <div className="card dad__ctrls" role="group" aria-label="Ageing">
        <label className="dov__k" htmlFor="dad-on">Ageing on</label>
        <div className="dad__dd dad__dd--on">
          <SelectMenu
            id="dad-on"
            label="Ageing on"
            value={on}
            onChange={(k) => (setOn(k as typeof on), setHot(null))}
            options={[
              { value: 'idle', label: 'Days since last status change' },
              { value: 'stage', label: 'Days in current stage' },
            ]}
          />
        </div>
        <label className="dov__k dad__k2" htmlFor="dad-over">Aged</label>
        <div className="dad__dd dad__dd--over">
          <SelectMenu id="dad-over" label="Aged at least" value={String(over)} onChange={(k) => setOver(Number(k))} options={OVER.map((d) => ({ value: String(d), label: `${d}+ days` }))} />
        </div>
      </div>

      <TileCards
        label="Live applications"
        open={open}
        items={[
          { k: 'live', label: 'Live applications', rows: live, line: 'Not closed and not enrolled', art: 'live', hue: 'blue' },
          { k: 'aged', label: `Aged ${over}+ days`, rows: aged, line: <>{pct(aged.length, live.length)} of live, by {onWord}</>, art: 'clock', hue: 'orange' },
          { k: 'deferred', label: 'Deferred', rows: deferred, line: 'Closed to defer; the copy for the new intake is live', art: 'deferred', hue: 'amber' },
        ]}
      />

      <section className="card dov__stuck dad__ageing" aria-labelledby="dad-age-h">
        <div className="dov__uhead">
          <div>
            <h2 className="dov__h" id="dad-age-h">
              Ageing by stage
            </h2>
            <p className="dov__clead">Live applications at each stage, split by {onWord}. The redder, the longer they’ve waited. A part opens its applications.</p>
          </div>
          <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} disabled={!live.length} onClick={csvMatrix}>
            Download CSV
          </Button>
        </div>
        <ul className="dov__agekey" aria-label="Days">
          {AGES.map((g, j) => (
            <li key={g.label}>
              <span className={`dov__agesw a${j}`} aria-hidden="true" />
              {g.label} days
            </li>
          ))}
        </ul>
        <ol className="dov__ages dad__ages">
          {stages.map((s, i) => (
            <li key={s.stage} className="dov__age dad__age">
              <span className="dov__agename">
                {s.stage}
                <span className="dov__sub">
                  <span className="num">{fmt(s.rows.length)}</span> live
                </span>
              </span>
              <span className="dov__agetrack">
                <span className="dov__agebar" style={{ width: `${(s.rows.length / top) * 100}%` }}>
                  {s.cells.map((c, j) =>
                    c.length ? (
                      <button
                        key={AGES[j].label}
                        type="button"
                        className={`dov__ageseg a${j} ${hot?.[0] === i && hot[1] === j ? 'is-hot' : ''}`}
                        style={{ flexGrow: c.length }}
                        aria-label={`${s.stage}, ${AGES[j].label} ${onWord}: ${fmt(c.length)} applications`}
                        onMouseEnter={() => setHot([i, j])}
                        onMouseLeave={() => setHot(null)}
                        onFocus={() => setHot([i, j])}
                        onBlur={() => setHot(null)}
                        onClick={() => open(`${s.stage} · ${AGES[j].label} days`, c)}
                      >
                        {c.length / top >= 0.07 && <span className="num">{fmt(c.length)}</span>}
                        {hot?.[0] === i && hot[1] === j && (
                          <span className="dov__agetip" aria-hidden="true">
                            {AGES[j].label} days · <span className="num">{fmt(c.length)}</span>
                          </span>
                        )}
                      </button>
                    ) : null,
                  )}
                </span>
              </span>
              <span className="dad__aged">
                <N rows={s.aged} label={`${s.stage}: aged ${over}+ days`} title={`${s.stage} · aged ${over}+ days`} open={open} />
                <span className="dov__sub">aged {over}+</span>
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

      <section className="card dov__unis dad__chase" aria-labelledby="dad-chase-h">
        <div className="dov__uhead">
          <div>
            <h2 className="dov__h" id="dad-chase-h">
              Aged {over}+ days · who to chase
            </h2>
            <p className="dov__clead">Oldest first. An application ID opens the application.</p>
          </div>
          <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} disabled={!aged.length} onClick={csvChase}>
            Download CSV
          </Button>
        </div>
        {aged.length ? (
          <>
            <div className="dad__scroll">
              <table className="dov__utab dad__ctab" id="dad-chase-tab">
                <thead>
                  <tr>
                    <th scope="col">Application</th>
                    <th scope="col">University</th>
                    <th scope="col">Application BDM</th>
                    <th scope="col">RP</th>
                    <th scope="col">Stage</th>
                    <th scope="col">Days</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((a) => (
                    <tr key={a.id}>
                      <th scope="row">
                        <span className="dov__uname">
                          <span className="dov__strong">{a.student}</span>
                          <AppLink a={a} onOpen={onApp} />
                        </span>
                      </th>
                      <td>
                        {a.university}
                        <span className="dov__sub">{a.destination}</span>
                      </td>
                      <td>{a.bdm}</td>
                      <td>
                        {a.rp}
                        <span className="dov__sub">{a.counsellor}</span>
                      </td>
                      <td>
                        {a.stage}
                        <span className="dov__sub">{statusOf(a)}</span>
                      </td>
                      <td>
                        <span className={`dad__days num ${days(a) > 30 ? 'is-red' : days(a) > 10 ? 'is-amber' : ''}`}>{fmt(days(a))}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager pg={pg} what="applications" />
          </>
        ) : (
          <p className="dov__none">Nothing has waited {over}+ days with these filters.</p>
        )}
      </section>
    </>
  );
}

/**
 * Pre-submission (Nesil, 4 Dec): live applications not yet submitted to the university. Three totals (Pre-submission, No
 * documents uploaded, Idle 5+ days); By status, the three statuses before submission in order, each with its applications,
 * average documents and how many are idle 5+ days; Documents uploaded, a line per range of documents with a document icon (no bars). Every number opens
 * its applications.
 */
function PreSubmission({ all, open }: { all: DashApp[]; open: (t: string, r: DashApp[]) => void }) {
  // Dashboard settings: when an application counts as idle, and the document bands
  const { idleDays: IDLE, docBands } = useSettings();
  const DOC_BINS = useMemo(() => bandsOf(docBands).map((b) => ({ ...b, label: `${b.label} ${b.lo === 1 && b.hi === 1 ? 'document' : 'documents'} pending` })), [docBands]);
  const pre = all.filter((a) => !a.closed && a.step < 3);
  const none = pre.filter((a) => a.docs === 0);
  const idle = pre.filter((a) => a.idle >= IDLE);
  const statuses = [0, 1, 2].map((k) => {
    const rows = pre.filter((a) => a.step === k);
    return { k, status: STEPS[k].status, stage: STEPS[k].stage, rows, avg: rows.length ? rows.reduce((t, a) => t + a.docs, 0) / rows.length : 0, idle: rows.filter((a) => a.idle >= IDLE) };
  });
  // Jovial, 15 Dec 15:06: by documents still to upload on the RP (the bands from Dashboard settings), not documents uploaded
  const bins = DOC_BINS.map((b) => ({ ...b, rows: pre.filter((a) => a.docsPending >= b.lo && a.docsPending <= b.hi) }));
  const csv = () =>
    downloadCsv('pre-submission-by-status.csv', [
      ['Stage', 'Status', 'Applications', 'Average documents', `Idle ${IDLE}+ days`],
      ...statuses.map((s) => [s.stage, s.status, s.rows.length, s.avg.toFixed(1), s.idle.length]),
    ]);
  return (
    <>
      <TileCards
        label="Pre-submission"
        open={open}
        items={[
          { k: 'pre', label: 'Pre-submission', rows: pre, line: 'Received, not yet submitted to the university', art: 'pre', hue: 'blue' },
          { k: 'none', label: 'No documents uploaded', rows: none, line: `${pct(none.length, pre.length)} of pre-submission`, art: 'empty', hue: 'red' },
          { k: 'idle', label: `Idle ${IDLE}+ days`, rows: idle, line: `${pct(idle.length, pre.length)} of pre-submission, since the last status change`, art: 'clock', hue: 'orange' },
        ]}
      />

      <div className="dad__two">
        <section className="card dad__card" aria-labelledby="dad-pre-h">
          <div className="dov__uhead">
            <div>
              <h2 className="dov__h" id="dad-pre-h">
                By status
              </h2>
              <p className="dov__clead">Statuses before submission. Numbers open the list.</p>
            </div>
            <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} disabled={!pre.length} onClick={csv}>
              Download CSV
            </Button>
          </div>
          <ol className="dad__flow">
            {statuses.map((s) => (
              <li key={s.k} className="dad__fstep">
                <span className="dad__fname">
                  <span className="dad__fno num" aria-hidden="true">
                    {s.k + 1}
                  </span>
                  <span>
                    {s.status}
                    <span className="dov__sub">{s.stage}</span>
                  </span>
                </span>
                <span className="dad__fbig">
                  <N rows={s.rows} label={`${s.status}: applications`} title={s.status} open={open} />
                  <span className="dov__sub">applications</span>
                </span>
                <span className="dad__fmeta">
                  <span>
                    <span className="num dad__strong">{s.avg.toFixed(1)}</span> documents on average
                  </span>
                  <span className="dad__fidle">
                    {s.idle.length ? (
                      <button type="button" className="dad__idlebtn" onClick={() => open(`${s.status} · idle ${IDLE}+ days`, s.idle)}>
                        <Icon name="clock" size={14} />
                        <span>
                          <span className="num">{fmt(s.idle.length)}</span> idle {IDLE}+ days
                        </span>
                      </button>
                    ) : (
                      <span className="dov__sub">None idle {IDLE}+ days</span>
                    )}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section className="card dad__card" aria-labelledby="dad-docs-h">
          <h2 className="dov__h" id="dad-docs-h">
            Documents pending on the RP
          </h2>
          <p className="dov__clead">Documents each pre-submission application still waits for the RP to upload. A line opens its applications.</p>
          <ol className="dad__bins">
            {bins.map((b, j) => (
              <li key={b.label}>
                <button type="button" className={`dad__bin ${j === 0 ? 'is-none' : ''}`} disabled={!b.rows.length} aria-label={`${b.label}: ${fmt(b.rows.length)} applications`} onClick={() => open(b.label, b.rows)}>
                  <span className="dad__binname">
                    <span className="dad__binic" aria-hidden="true">
                      <Icon name="doc" size={16} />
                    </span>
                    {b.label}
                  </span>
                  <span className="dad__binn num">{fmt(b.rows.length)}</span>
                  <span className="dad__binpct num">{pct(b.rows.length, pre.length)}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}

/** Each step a time is measured between: from the journey's step `from` to its step `to`. */
const GAPS: { from: number; to: number; label: string }[] = [
  { from: 0, to: 3, label: 'Application initiated → Submitted to university' },
  { from: 3, to: 4, label: 'Submitted to university → Offer received' },
  { from: 4, to: 5, label: 'Offer received → Unconditional offer letter received' },
  { from: 5, to: 7, label: 'Unconditional offer letter received → Tuition or deposit paid' },
  { from: 7, to: 8, label: 'Tuition or deposit paid → Confirmation letter received' },
  { from: 8, to: 9, label: 'Confirmation letter received → Visa decision pending' },
  { from: 9, to: 10, label: 'Visa decision pending → Student enrolled' },
];
const median = (l: number[]) => {
  if (!l.length) return 0;
  const s = [...l].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};
const p90 = (l: number[]) => (l.length ? [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.ceil(l.length * 0.9) - 1)] : 0);
const avg = (l: number[]) => (l.length ? Math.round(l.reduce((t, x) => t + x, 0) / l.length) : 0);

/**
 * Post-submission (Nesil, 4 Dec): from the university's side. Four totals (Submitted to university, Awaiting offer,
 * Awaiting offer 5+ days, the median from submission to an offer); Time between steps, each step of the journey with
 * the applications that have both dates, the median, average and 90th percentile, the slowest marked; Universities
 * sitting on applications, those awaiting an offer by university with how many for 5+ days and the oldest.
 */
function PostSubmission({ all, sample, open }: { all: DashApp[]; sample: DashApp[]; open: (t: string, r: DashApp[]) => void }) {
  const { idleDays: IDLE } = useSettings();
  // the dates between steps come from each application's history (as it stands today; Data as of only changes who is counted)
  const byId = useMemo(() => new Map(sample.map((a) => [a.id, a])), [sample]);
  // 15 Dec: read by step (the day each step was first reached), not by a history row's position
  const datesOf = (a: DashApp) => (byId.get(a.id) ?? a).stepDates;
  const submitted = all.filter((a) => a.step >= 3);
  const stillLive = submitted.filter((a) => !a.closed && a.step < 10);
  const awaiting = all.filter((a) => !a.closed && a.step === 3);
  const awaiting5 = awaiting.filter((a) => a.idle >= IDLE);
  const gaps = GAPS.map((g) => {
    const rows = all.filter((a) => a.step >= g.to && !!datesOf(a)[g.from] && !!datesOf(a)[g.to]);
    const days = rows.map((a) => Math.max(0, daysBetween(datesOf(a)[g.from]!, datesOf(a)[g.to]!)));
    return { ...g, rows, med: median(days), mean: avg(days), p90: p90(days) };
  });
  const toOffer = gaps[1];
  const slowest = gaps.reduce<number | null>((w, g, i) => (g.rows.length >= 10 && (w === null || g.med > gaps[w].med) ? i : w), null);
  const unis = [...new Set(awaiting.map((a) => a.university))]
    .map((u) => {
      const rows = awaiting.filter((a) => a.university === u);
      return { name: u, dest: rows[0].destination, rows, over: rows.filter((a) => a.idle >= IDLE), oldest: Math.max(...rows.map((a) => a.idle)) };
    })
    .sort((a, b) => b.rows.length - a.rows.length || b.oldest - a.oldest || a.name.localeCompare(b.name));
  const pg = usePaged(unis, [all.length], 10);
  const csvGaps = () =>
    downloadCsv('time-between-steps.csv', [
      ['Step', 'Applications with both dates', 'Median days', 'Average days', '90th percentile days'],
      ...gaps.map((g) => [g.label, g.rows.length, g.med, g.mean, g.p90]),
    ]);
  const csvUnis = () =>
    downloadCsv('universities-sitting-on-applications.csv', [
      ['University', 'Country', 'Awaiting offer', `Awaiting ${IDLE}+ days`, 'Oldest (days)'],
      ...unis.map((u) => [u.name, u.dest, u.rows.length, u.over.length, u.oldest]),
    ]);
  return (
    <>
      <TileCards
        label="Post-submission"
        open={open}
        items={[
          { k: 'submitted', label: 'Submitted to university', rows: submitted, line: <><span className="num">{fmt(stillLive.length)}</span> still live</>, art: 'send', hue: 'blue' },
          { k: 'awaiting', label: 'Awaiting offer', rows: awaiting, line: 'With the university, no offer yet', art: 'hourglass', hue: 'violet' },
          { k: 'awaiting5', label: `Awaiting offer ${IDLE}+ days`, rows: awaiting5, line: 'Since submitted to the university', art: 'clock', hue: 'orange' },
          { k: 'median', label: 'Submitted → offer, median', rows: toOffer.rows, still: true, art: 'span', hue: 'mint', n: <>{fmt(toOffer.med)} <span className="unit">days</span></>, line: <>90th percentile <span className="num">{fmt(toOffer.p90)}</span> days · <span className="num">{fmt(toOffer.rows.length)}</span> offers</> },
        ]}
      />

      <div className="dad__two">
        <section className="card dad__card" aria-labelledby="dad-gap-h">
          <div className="dov__uhead">
            <div>
              <h2 className="dov__h" id="dad-gap-h">
                Time between steps
              </h2>
              <p className="dov__clead">Every application with both dates. A count opens its applications.</p>
            </div>
            <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} onClick={csvGaps}>
              Download CSV
            </Button>
          </div>
          <ol className="dad__gaps">
            {gaps.map((g, i) => {
              const [a, b] = g.label.split(' → ');
              return (
                <li key={g.label} className={`dad__gap ${i === slowest ? 'is-slow' : ''}`}>
                  <span className="dad__gapname">
                    <span>{a}</span>
                    <span className="dad__gapto">
                      <Icon name="arrowRight" size={14} />
                      <span>{b}</span>
                    </span>
                  </span>
                  <span className="dad__gapmed">
                    <span className="dad__gapv">
                      <span className="num">{fmt(g.med)}</span> days
                    </span>
                    <span className="dov__sub">median</span>
                    {i === slowest && <span className="dad__slowpill">Slowest</span>}
                  </span>
                  <span className="dad__gapmeta">
                    <span>
                      Average <span className="num">{fmt(g.mean)}</span> d
                    </span>
                    <span>
                      90th percentile <span className="num">{fmt(g.p90)}</span> d
                    </span>
                    <span>
                      <N rows={g.rows} label={`${g.label}: applications with both dates`} title={g.label} open={open} /> applications
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="card dad__card" aria-labelledby="dad-sit-h">
          <div className="dov__uhead">
            <div>
              <h2 className="dov__h" id="dad-sit-h">
                Universities sitting on applications
              </h2>
              <p className="dov__clead">Submitted to the university, no offer received yet. Most waiting first.</p>
            </div>
            <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} disabled={!unis.length} onClick={csvUnis}>
              Download CSV
            </Button>
          </div>
          {unis.length ? (
            <>
              <table className="dov__utab dad__stab" id="dad-sit-tab">
                <thead>
                  <tr>
                    <th scope="col">University</th>
                    <th scope="col">Awaiting offer</th>
                    <th scope="col">{IDLE}+ days</th>
                    <th scope="col">Oldest</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((u) => (
                    <tr key={u.name}>
                      <th scope="row">
                        <span className="dov__uname">
                          {u.name}
                          <span className="dov__sub">{u.dest}</span>
                        </span>
                      </th>
                      <td>
                        <N rows={u.rows} label={`${u.name}: awaiting offer`} title={`${u.name} · Awaiting offer`} open={open} />
                      </td>
                      <td>
                        <N rows={u.over} label={`${u.name}: awaiting ${IDLE}+ days`} title={`${u.name} · Awaiting offer ${IDLE}+ days`} open={open} />
                      </td>
                      <td>
                        <span className={`dad__days num ${u.oldest > 30 ? 'is-red' : u.oldest > 10 ? 'is-amber' : ''}`}>{fmt(u.oldest)}</span> days
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pager pg={pg} what="universities" />
            </>
          ) : (
            <p className="dov__none">Nothing is awaiting an offer with these filters.</p>
          )}
        </section>
      </div>
    </>
  );
}

type GroupBy = 'destination' | 'university' | 'region' | 'bdm';
const GROUP_BY: [GroupBy, string][] = [
  ['destination', 'By destination'],
  ['university', 'By university'],
  ['region', 'By sales region'],
  ['bdm', 'By application BDM'],
];
const GROUP_HEAD: Record<GroupBy, string> = { destination: 'Destination', university: 'University', region: 'Sales region', bdm: 'Application BDM' };
const GROUP_WHAT: Record<GroupBy, string> = { destination: 'destinations', university: 'universities', region: 'sales regions', bdm: 'application BDMs' };
const groupKey = (by: GroupBy) => (a: DashApp) => (by === 'destination' ? a.destination : by === 'university' ? a.university : by === 'region' ? a.region : a.bdm);

/**
 * Offers (Nesil, 4 Dec): four conversion rates (application to submission, submission to offer, offer to unconditional,
 * application to offer) and Deferred; then Offer conversion by destination, university, sales region or application BDM:
 * applications, submitted, offers and unconditional offers, each with its rate from the step before under it,
 * application to offer, and those closed after submission with how many of them deferred. An unconditional offer counts
 * every later stage too. Every number opens its applications.
 */
function Offers({ all, open }: { all: DashApp[]; open: (t: string, r: DashApp[]) => void }) {
  const [by, setBy] = useState<GroupBy>('destination');
  const split = (rows: DashApp[]) => {
    const sub = rows.filter((a) => a.step >= 3);
    const off = rows.filter((a) => a.step >= 4);
    const unc = rows.filter((a) => a.step >= 5);
    const closedAfter = rows.filter((a) => a.closed && a.step >= 3);
    return { rows, sub, off, unc, closedAfter, deferred: closedAfter.filter((a) => a.closed === 'Deferred') };
  };
  const t = split(all);
  const deferred = all.filter((a) => a.closed === 'Deferred');
  const keyOf = groupKey(by);
  const groups = useMemo(
    () =>
      [...new Set(all.map(keyOf))]
        .map((k) => ({ name: k, ...split(all.filter((a) => keyOf(a) === k)) }))
        .sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, by],
  );
  const pg = usePaged(groups, [by, all.length], 10);
  const rate = (n: number, of: number) => pct(n, of);
  const csv = () =>
    downloadCsv(`offer-conversion-by-${by}.csv`, [
      [GROUP_HEAD[by], 'Applications', 'Submitted', 'Application to submission', 'Offers', 'Submission to offer', 'Unconditional', 'Offer to unconditional', 'Application to offer', 'Closed after submission', 'Of them deferred'],
      ...groups.map((g) => [g.name, g.rows.length, g.sub.length, rate(g.sub.length, g.rows.length), g.off.length, rate(g.off.length, g.sub.length), g.unc.length, rate(g.unc.length, g.off.length), rate(g.off.length, g.rows.length), g.closedAfter.length, g.deferred.length]),
    ]);
  const cards: { k: string; label: string; v: string; line: string; rows: DashApp[] }[] = [
    { k: 'apps', label: 'Application → submission', v: rate(t.sub.length, t.rows.length), line: `${fmt(t.sub.length)} of ${fmt(t.rows.length)}`, rows: t.sub },
    { k: 'offers', label: 'Submission → offer', v: rate(t.off.length, t.sub.length), line: `${fmt(t.off.length)} of ${fmt(t.sub.length)}`, rows: t.off },
    { k: 'deposits', label: 'Offer → unconditional', v: rate(t.unc.length, t.off.length), line: `${fmt(t.unc.length)} of ${fmt(t.off.length)}`, rows: t.unc },
    { k: 'enrolled', label: 'Application → offer', v: rate(t.off.length, t.rows.length), line: 'Conditional and unconditional', rows: t.off },
  ];
  const cell = (rows: DashApp[], label: string, title: string, sub?: string) => (
    <td>
      <N rows={rows} label={label} title={title} open={open} />
      {sub !== undefined && <span className="dov__sub num">{sub}</span>}
    </td>
  );
  return (
    <>
      <TileCards
        label="Offers"
        open={open}
        items={[
          ...cards.map((c, i) => ({ k: `r${i}`, label: c.label, rows: c.rows, n: c.v, line: c.line, art: (['send', 'offers', 'seal', 'funnel'] as const)[i], hue: (['blue', 'violet', 'cyan', 'green'] as const)[i] })),
          { k: 'deferred', label: 'Deferred', rows: deferred, line: 'Closed to defer; each goes on as a new application', art: 'deferred', hue: 'amber' },
        ]}
      />

      <section className="card dov__unis dad__offers" aria-labelledby="dad-off-h">
        <div className="dov__uhead dad__offhead">
          <div>
            <h2 className="dov__h" id="dad-off-h">
              Offer conversion
            </h2>
            <p className="dov__clead">An unconditional offer counts every later stage too. Under each count, its rate from the step before.</p>
          </div>
          <div className="dad__offctrls">
            <Seg id="dad-by" label="Group by" value={by} onChange={setBy} opts={GROUP_BY} />
            <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} disabled={!groups.length} onClick={csv}>
              Download CSV
            </Button>
          </div>
        </div>
        {groups.length ? (
          <>
            <div className="dad__scroll">
              <table className="dov__utab dad__otab" id="dad-off-tab">
                <thead>
                  <tr>
                    <th scope="col">{GROUP_HEAD[by]}</th>
                    <th scope="col">Applications</th>
                    <th scope="col">Submitted</th>
                    <th scope="col">Offers</th>
                    <th scope="col">Unconditional</th>
                    <th scope="col">Application → offer</th>
                    <th scope="col">Closed after submission</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((g) => (
                    <tr key={g.name}>
                      <th scope="row">
                        <span className="dov__uname">{g.name}</span>
                      </th>
                      {cell(g.rows, `${g.name}: applications`, `${g.name} · Applications`)}
                      {cell(g.sub, `${g.name}: submitted`, `${g.name} · Submitted`, rate(g.sub.length, g.rows.length))}
                      {cell(g.off, `${g.name}: offers`, `${g.name} · Offers`, rate(g.off.length, g.sub.length))}
                      {cell(g.unc, `${g.name}: unconditional`, `${g.name} · Unconditional`, rate(g.unc.length, g.off.length))}
                      <td>
                        <span className="dad__orate num">{rate(g.off.length, g.rows.length)}</span>
                      </td>
                      <td>
                        <N rows={g.closedAfter} label={`${g.name}: closed after submission`} title={`${g.name} · Closed after submission`} open={open} />
                        <span className="dov__sub">
                          {g.deferred.length ? (
                            <button type="button" className="dad__sublink" onClick={() => open(`${g.name} · Deferred`, g.deferred)}>
                              <span className="num">{fmt(g.deferred.length)}</span> deferred
                            </button>
                          ) : (
                            'none deferred'
                          )}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager pg={pg} what={GROUP_WHAT[by]} />
          </>
        ) : (
          <p className="dov__none">No applications here with these filters.</p>
        )}
      </section>
    </>
  );
}

/**
 * Confirmation letter (Nesil, 4 Dec): the letter the university issues once the offer is met and the deposit paid (CAS,
 * I-20, CoE). Four cards (Offers; Confirmation letter received, its share of offers; Offer, confirmation letter not
 * received, live offers without it; Deposited, confirmation letter pending); then the same by destination, university,
 * sales region or application BDM: offers, unconditional, deposits and issued, each with its share under it; those not
 * received with how many for 5+ days; and the median days from the offer to the letter. Issued counts this stage and
 * every later one. Every number opens its applications.
 */
function ConfirmationLetter({ all, sample, open }: { all: DashApp[]; sample: DashApp[]; open: (t: string, r: DashApp[]) => void }) {
  const { idleDays: IDLE } = useSettings();
  const [by, setBy] = useState<GroupBy>('destination');
  const byId = useMemo(() => new Map(sample.map((a) => [a.id, a])), [sample]);
  const toLetter = (a: DashApp) => {
    // 15 Dec: by step (offer, 4, to the letter, 8), not by a history row's position
    const d = (byId.get(a.id) ?? a).stepDates;
    return d[8] && d[4] ? Math.max(0, daysBetween(d[4], d[8])) : 0;
  };
  const split = (rows: DashApp[]) => {
    const off = rows.filter((a) => a.step >= 4);
    const unc = rows.filter((a) => a.step >= 5);
    const dep = rows.filter((a) => a.step >= 7);
    const issued = rows.filter((a) => a.step >= 8);
    const waiting = rows.filter((a) => !a.closed && a.step >= 4 && a.step < 8);
    return { off, unc, dep, issued, waiting, waiting5: waiting.filter((a) => a.idle >= IDLE), med: issued.length ? median(issued.map(toLetter)) : null };
  };
  const t = split(all);
  const pending = all.filter((a) => !a.closed && a.step === 7);
  const keyOf = groupKey(by);
  const groups = useMemo(
    () =>
      [...new Set(all.filter((a) => a.step >= 4).map(keyOf))]
        .map((k) => ({ name: k, ...split(all.filter((a) => keyOf(a) === k)) }))
        .sort((a, b) => b.off.length - a.off.length || a.name.localeCompare(b.name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, by, byId],
  );
  const pg = usePaged(groups, [by, all.length], 10);
  const days = (n: number | null) => (n === null ? '–' : `${fmt(n)} ${n === 1 ? 'day' : 'days'}`);
  const csv = () =>
    downloadCsv(`confirmation-letter-by-${by}.csv`, [
      [GROUP_HEAD[by], 'Offers', 'Unconditional', 'Unconditional of offers', 'Deposits', 'Deposits of unconditional', 'Issued', 'Offer to issued', 'Not received', `Of them ${IDLE}+ days`, 'Median days, offer to issued'],
      ...groups.map((g) => [g.name, g.off.length, g.unc.length, pct(g.unc.length, g.off.length), g.dep.length, pct(g.dep.length, g.unc.length), g.issued.length, pct(g.issued.length, g.off.length), g.waiting.length, g.waiting5.length, g.med ?? '']),
    ]);
  const cards: { k: string; label: string; v: number; line: string; rows: DashApp[] }[] = [
    { k: 'offers', label: 'Offers', v: t.off.length, line: 'Conditional and unconditional', rows: t.off },
    { k: 'cas', label: 'Confirmation letter received', v: t.issued.length, line: `${pct(t.issued.length, t.off.length)} of offers`, rows: t.issued },
    { k: 'aged', label: 'Offer, confirmation letter not received', v: t.waiting.length, line: 'Live offers without it', rows: t.waiting },
    { k: 'deposits', label: 'Deposited, confirmation letter pending', v: pending.length, line: 'Deposit paid, not issued', rows: pending },
  ];
  const cell = (rows: DashApp[], label: string, title: string, sub?: string) => (
    <td>
      <N rows={rows} label={label} title={title} open={open} />
      {sub !== undefined && <span className="dov__sub">{sub}</span>}
    </td>
  );
  return (
    <>
      <TileCards
        label="Confirmation letter"
        open={open}
        items={cards.map((c) => ({ k: c.k, label: c.label, rows: c.rows, n: fmt(c.v), line: c.line, ...({ offers: { art: 'offers', hue: 'violet' }, cas: { art: 'cas', hue: 'mint' }, aged: { art: 'hourglass', hue: 'orange' }, deposits: { art: 'clock', hue: 'cyan' } } as const)[c.k as 'offers' | 'cas' | 'aged' | 'deposits'] }))}
      />

      <section className="card dov__unis dad__offers" aria-labelledby="dad-cas-h">
        <div className="dov__uhead dad__offhead">
          <div>
            <h2 className="dov__h" id="dad-cas-h">
              Offer to confirmation letter
            </h2>
            <p className="dov__clead">Issued counts this stage and every later one.</p>
          </div>
          <div className="dad__offctrls">
            <Seg id="dad-cas-by" label="Group by" value={by} onChange={setBy} opts={GROUP_BY} />
            <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} disabled={!groups.length} onClick={csv}>
              Download CSV
            </Button>
          </div>
        </div>
        {groups.length ? (
          <>
            <div className="dad__scroll">
              <table className="dov__utab dad__otab" id="dad-cas-tab">
                <thead>
                  <tr>
                    <th scope="col">{GROUP_HEAD[by]}</th>
                    <th scope="col">Offers</th>
                    <th scope="col">Unconditional</th>
                    <th scope="col">Deposits</th>
                    <th scope="col">Issued</th>
                    <th scope="col">Not received</th>
                    <th scope="col">Median, offer → issued</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((g) => (
                    <tr key={g.name}>
                      <th scope="row">
                        <span className="dov__uname">{g.name}</span>
                      </th>
                      {cell(g.off, `${g.name}: offers`, `${g.name} · Offers`)}
                      {cell(g.unc, `${g.name}: unconditional`, `${g.name} · Unconditional`, `${pct(g.unc.length, g.off.length)} of offers`)}
                      {cell(g.dep, `${g.name}: deposits`, `${g.name} · Deposits`)}
                      {cell(g.issued, `${g.name}: confirmation letter issued`, `${g.name} · Confirmation letter issued`, `${pct(g.issued.length, g.off.length)} of offers`)}
                      <td>
                        <N rows={g.waiting} label={`${g.name}: offer, confirmation letter not received`} title={`${g.name} · Offer, confirmation letter not received`} open={open} />
                        <span className="dov__sub">
                          {g.waiting5.length ? (
                            <button type="button" className="dad__sublink" onClick={() => open(`${g.name} · Not received, ${IDLE}+ days`, g.waiting5)}>
                              <span className="num">{fmt(g.waiting5.length)}</span> for {IDLE}+ days
                            </button>
                          ) : (
                            `none for ${IDLE}+ days`
                          )}
                        </span>
                      </td>
                      <td>
                        <span className="dad__orate num">{days(g.med)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager pg={pg} what={GROUP_WHAT[by]} />
          </>
        ) : (
          <p className="dov__none">No offers here with these filters.</p>
        )}
      </section>
    </>
  );
}

/**
 * Deposit to visa (Nesil, 4 Dec): where every deposit is now. Deposits (tuition or deposit paid, or later), then where
 * they are, each with its share of deposits: before the confirmation letter, confirmation letter received, visa decision
 * pending, visa granted or later, and closed after the deposit (the visa refusals under it). The same by destination,
 * university, sales region or application BDM; then the Visa chasing list: live deposits with no visa yet, the oldest
 * deposit first. Every number opens its applications; an ID opens the application.
 */
function DepositToVisa({ all, asOf, open, onApp }: { all: DashApp[]; asOf: string; open: (t: string, r: DashApp[]) => void; onApp: (a: DashApp) => void }) {
  const [by, setBy] = useState<GroupBy>('destination');
  const split = (rows: DashApp[]) => {
    const dep = rows.filter((a) => a.step >= 7);
    const live = dep.filter((a) => !a.closed);
    const closed = dep.filter((a) => a.closed);
    return {
      dep,
      before: live.filter((a) => a.step === 7),
      letter: live.filter((a) => a.step === 8),
      pending: live.filter((a) => a.step === 9 && !a.visa),
      granted: dep.filter((a) => a.visa),
      closed,
      refused: closed.filter((a) => a.closed === 'Visa refused'),
    };
  };
  const t = split(all);
  const share = (n: number) => `${pct(n, t.dep.length)} of deposits`;
  const keyOf = groupKey(by);
  const groups = useMemo(
    () =>
      [...new Set(all.filter((a) => a.step >= 7).map(keyOf))]
        .map((k) => ({ name: k, ...split(all.filter((a) => keyOf(a) === k)) }))
        .sort((a, b) => b.dep.length - a.dep.length || a.name.localeCompare(b.name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, by],
  );
  const pg = usePaged(groups, [by, all.length], 10);
  const since = (a: DashApp) => (a.deposited ? Math.max(0, daysBetween(a.deposited, asOf)) : 0);
  const chase = useMemo(() => [...t.before, ...t.letter, ...t.pending].sort((a, b) => since(b) - since(a) || a.id.localeCompare(b.id)), [all, asOf]); // eslint-disable-line react-hooks/exhaustive-deps
  const cpg = usePaged(chase, [all.length, asOf], 10);
  const groupCsv = () =>
    downloadCsv(`deposit-to-visa-by-${by}.csv`, [
      [GROUP_HEAD[by], 'Deposits', 'Before confirmation letter', 'Confirmation letter received', 'Visa decision pending', 'Visa granted or later', 'Closed after deposit', 'Of them visa refused'],
      ...groups.map((g) => [g.name, g.dep.length, g.before.length, g.letter.length, g.pending.length, g.granted.length, g.closed.length, g.refused.length]),
    ]);
  const chaseCsv = () =>
    downloadCsv('visa-chasing-list.csv', [
      ['Application', 'Student', 'University', 'Destination', 'Application BDM', 'RP', 'RP counsellor', 'Stage', 'Status', 'Tuition or deposit paid', 'Days since deposit'],
      ...chase.map((a) => [a.id, a.student, a.university, a.destination, a.bdm, a.rp, a.counsellor, a.stage, statusOf(a), a.deposited ?? '', since(a)]),
    ]);
  const cards: { k: string; label: string; rows: DashApp[]; line: string }[] = [
    { k: 'deposits', label: 'Deposits', rows: t.dep, line: 'Deposit paid, or later' },
    { k: 'aged', label: 'Before confirmation letter', rows: t.before, line: share(t.before.length) },
    { k: 'cas', label: 'Confirmation letter received', rows: t.letter, line: share(t.letter.length) },
    { k: 'offers', label: 'Visa decision pending', rows: t.pending, line: share(t.pending.length) },
    { k: 'enrolled', label: 'Visa granted or later', rows: t.granted, line: share(t.granted.length) },
  ];
  const cell = (rows: DashApp[], label: string, title: string, of: number) => (
    <td>
      <N rows={rows} label={label} title={title} open={open} />
      <span className="dov__sub num">{pct(rows.length, of)}</span>
    </td>
  );
  return (
    <>
      <TileCards
        label="Deposit to visa"
        open={open}
        items={[
          ...cards.map((c) => ({ k: c.k, label: c.label, rows: c.rows, line: c.line, ...({ deposits: { art: 'deposits', hue: 'cyan' }, aged: { art: 'hourglass', hue: 'orange' }, cas: { art: 'cas', hue: 'mint' }, offers: { art: 'passport', hue: 'violet' }, enrolled: { art: 'stamp', hue: 'green' } } as const)[c.k as 'deposits' | 'aged' | 'cas' | 'offers' | 'enrolled'] })),
          {
            k: 'closed',
            label: 'Closed after deposit',
            rows: t.closed,
            line: share(t.closed.length),
            art: 'stop',
            hue: 'slate',
            extra: t.refused.length ? (
              <button type="button" className="dad__sublink" onClick={() => open('Closed: visa refused', t.refused)}>
                <span className="num">{fmt(t.refused.length)}</span> visa refused
              </button>
            ) : (
              <span className="dst__line">none visa refused</span>
            ),
          },
        ]}
      />

      <section className="card dov__unis dad__offers" aria-labelledby="dad-visa-h">
        <div className="dov__uhead dad__offhead">
          <div>
            <h2 className="dov__h" id="dad-visa-h">
              Where the deposits are
            </h2>
            <p className="dov__clead">Under each count, its share of the deposits.</p>
          </div>
          <div className="dad__offctrls">
            <Seg id="dad-visa-by" label="Group by" value={by} onChange={setBy} opts={GROUP_BY} />
            <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} disabled={!groups.length} onClick={groupCsv}>
              Download CSV
            </Button>
          </div>
        </div>
        {groups.length ? (
          <>
            <div className="dad__scroll">
              <table className="dov__utab dad__otab" id="dad-visa-tab">
                <thead>
                  <tr>
                    <th scope="col">{GROUP_HEAD[by]}</th>
                    <th scope="col">Deposits</th>
                    <th scope="col">Before confirmation letter</th>
                    <th scope="col">Confirmation letter received</th>
                    <th scope="col">Visa decision pending</th>
                    <th scope="col">Visa granted or later</th>
                    <th scope="col">Closed after deposit</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((g) => (
                    <tr key={g.name}>
                      <th scope="row">
                        <span className="dov__uname">{g.name}</span>
                      </th>
                      <td>
                        <N rows={g.dep} label={`${g.name}: deposits`} title={`${g.name} · Deposits`} open={open} />
                      </td>
                      {cell(g.before, `${g.name}: before confirmation letter`, `${g.name} · Before confirmation letter`, g.dep.length)}
                      {cell(g.letter, `${g.name}: confirmation letter received`, `${g.name} · Confirmation letter received`, g.dep.length)}
                      {cell(g.pending, `${g.name}: visa decision pending`, `${g.name} · Visa decision pending`, g.dep.length)}
                      {cell(g.granted, `${g.name}: visa granted or later`, `${g.name} · Visa granted or later`, g.dep.length)}
                      <td>
                        <N rows={g.closed} label={`${g.name}: closed after deposit`} title={`${g.name} · Closed after deposit`} open={open} />
                        <span className="dov__sub">
                          {g.refused.length ? (
                            <button type="button" className="dad__sublink" onClick={() => open(`${g.name} · Closed: visa refused`, g.refused)}>
                              <span className="num">{fmt(g.refused.length)}</span> visa refused
                            </button>
                          ) : (
                            'none visa refused'
                          )}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager pg={pg} what={GROUP_WHAT[by]} />
          </>
        ) : (
          <p className="dov__none">No deposits here with these filters.</p>
        )}
      </section>

      <section className="card dov__unis" aria-labelledby="dad-vchase-h">
        <div className="dov__uhead">
          <div>
            <h2 className="dov__h" id="dad-vchase-h">
              Visa chasing list
            </h2>
            <p className="dov__clead">Deposit paid, no visa yet and still live; the oldest deposit first.</p>
          </div>
          <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} disabled={!chase.length} onClick={chaseCsv}>
            Download CSV
          </Button>
        </div>
        {chase.length ? (
          <>
            <div className="dad__scroll">
              <table className="dov__utab dad__vtab" id="dad-vchase-tab">
                <thead>
                  <tr>
                    <th scope="col">Application</th>
                    <th scope="col">University</th>
                    <th scope="col">Application BDM</th>
                    <th scope="col">RP</th>
                    <th scope="col">Status</th>
                    <th scope="col">Deposit paid</th>
                    <th scope="col">Days since</th>
                  </tr>
                </thead>
                <tbody>
                  {cpg.rows.map((a) => (
                    <tr key={a.id}>
                      <th scope="row">
                        <span className="dov__uname">
                          <span className="dov__strong">{a.student}</span>
                          <AppLink a={a} onOpen={onApp} />
                        </span>
                      </th>
                      <td>
                        {a.university}
                        <span className="dov__sub">{a.destination}</span>
                      </td>
                      <td>{a.bdm}</td>
                      <td>
                        {a.rp}
                        <span className="dov__sub">{a.counsellor}</span>
                      </td>
                      <td>{statusOf(a)}</td>
                      <td>{a.deposited ? longDate(a.deposited) : '–'}</td>
                      <td>
                        <span className={`dad__days num ${since(a) > 30 ? 'is-red' : since(a) > 10 ? 'is-amber' : ''}`}>{fmt(since(a))}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager pg={cpg} what="applications" />
          </>
        ) : (
          <p className="dov__none">No deposits waiting on a visa with these filters.</p>
        )}
      </section>
    </>
  );
}

const OUTCOMES: Outcome[] = ['Ongoing', 'Passed', 'Resit', 'Failed'];
/**
 * Interview tracker (Nesil, 4 Dec): the university's interviews. Pre-deposit (at the offer; a fail closes as declined or
 * refused after assessment) and post-deposit (after the deposit; a fail closes as refused after assessment): ongoing,
 * passed, resit and failed, the last three with their share of those with an outcome (passed or failed). Then In an
 * interview now: to be done, outcome awaited or a resit, the longest first. Every number opens its applications.
 */
function InterviewTracker({ all, open, onApp }: { all: DashApp[]; open: (t: string, r: DashApp[]) => void; onApp: (a: DashApp) => void }) {
  const ivs = useMemo(() => all.flatMap((a) => interviewsOf(a).map((iv) => ({ a, ...iv }))), [all]);
  const kinds = (['Pre-deposit', 'Post-deposit'] as const).map((kind) => {
    const of = ivs.filter((x) => x.kind === kind);
    const by = Object.fromEntries(OUTCOMES.map((o) => [o, of.filter((x) => x.outcome === o).map((x) => x.a)])) as Record<Outcome, DashApp[]>;
    return { kind, by, outcomes: by.Passed.length + by.Failed.length };
  });
  const now = useMemo(() => ivs.filter((x) => !x.a.closed && (x.outcome === 'Ongoing' || x.outcome === 'Resit')).sort((x, y) => y.a.idle - x.a.idle || x.a.id.localeCompare(y.a.id)), [ivs]);
  const pg = usePaged(now, [all.length], 10);
  const csv = () =>
    downloadCsv('in-an-interview-now.csv', [
      ['Application', 'Student', 'Interview', 'Status', 'University', 'Destination', 'Course', 'RP', 'RP counsellor', 'Admissions officer', 'Days in interview'],
      ...now.map((x) => [x.a.id, x.a.student, x.kind, x.outcome === 'Resit' ? 'Resit' : 'Outcome awaited', x.a.university, x.a.destination, courseOf(x.a), x.a.rp, x.a.counsellor, officerOf(x.a), x.a.idle]),
    ]);
  const LEAD: Record<string, string> = {
    'Pre-deposit': 'At the offer; a fail closes it as declined.',
    'Post-deposit': 'After the deposit; a fail closes it as refused.',
  };
  return (
    <>
      <div className="dad__two dad__ivs">
        {kinds.map((k) => (
          <section key={k.kind} className="card dad__card dad__iv" aria-labelledby={`dad-iv-${k.kind}`}>
            <h2 className="dov__h" id={`dad-iv-${k.kind}`}>
              {k.kind} interview
            </h2>
            <p className="dov__clead">
              {LEAD[k.kind]} <span className="num">{fmt(k.outcomes)}</span> with an outcome.
            </p>
            <ul className="dad__ivgrid">
              {OUTCOMES.map((o) => (
                <li key={o}>
                  <button type="button" className={`dad__ivtile is-${o.toLowerCase()}`} disabled={!k.by[o].length} onClick={() => open(`${k.kind} interview · ${o}`, k.by[o])}>
                    <span className="dad__ivlabel">
                      <span className="dad__ivdot" aria-hidden="true" />
                      {o}
                    </span>
                    <span className="dad__ivn num">{fmt(k.by[o].length)}</span>
                    <span className="dad__ivpct">{o === 'Ongoing' ? 'outcome awaited' : `${pct(k.by[o].length, k.outcomes)} of outcomes`}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section className="card dov__unis" aria-labelledby="dad-ivnow-h">
        <div className="dov__uhead">
          <div>
            <h2 className="dov__h" id="dad-ivnow-h">
              In an interview now
            </h2>
            <p className="dov__clead">To be done, outcome awaited or a resit; the longest first.</p>
          </div>
          <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} disabled={!now.length} onClick={csv}>
            Download CSV
          </Button>
        </div>
        {now.length ? (
          <>
            <div className="dad__scroll">
              <table className="dov__utab dad__vtab" id="dad-ivnow-tab">
                <thead>
                  <tr>
                    <th scope="col">Application</th>
                    <th scope="col">Interview</th>
                    <th scope="col">University</th>
                    <th scope="col">Course</th>
                    <th scope="col">RP</th>
                    <th scope="col">Admissions officer</th>
                    <th scope="col">Days in interview</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((x) => (
                    <tr key={`${x.a.id}-${x.kind}`}>
                      <th scope="row">
                        <span className="dov__uname">
                          <span className="dov__strong">{x.a.student}</span>
                          <AppLink a={x.a} onOpen={onApp} />
                        </span>
                      </th>
                      <td>
                        {x.kind}
                        <span className={`dov__sub ${x.outcome === 'Resit' ? 'dad__resit' : ''}`}>{x.outcome === 'Resit' ? 'Resit' : 'Outcome awaited'}</span>
                      </td>
                      <td>
                        {x.a.university}
                        <span className="dov__sub">{x.a.destination}</span>
                      </td>
                      <td>{courseOf(x.a)}</td>
                      <td>
                        {x.a.rp}
                        <span className="dov__sub">{x.a.counsellor}</span>
                      </td>
                      <td>{officerOf(x.a)}</td>
                      <td>
                        <span className={`dad__days num ${x.a.idle > 30 ? 'is-red' : x.a.idle > 10 ? 'is-amber' : ''}`}>{fmt(x.a.idle)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager pg={pg} what="interviews" />
          </>
        ) : (
          <p className="dov__none">No one in an interview with these filters.</p>
        )}
      </section>
    </>
  );
}

type Report = 'rejections' | 'deadlines' | 'availability' | 'waivers';
const REPORTS: [Report, string][] = [
  ['rejections', 'Rejections'],
  ['deadlines', 'Upcoming deadlines'],
  ['availability', 'Course availability'],
  ['waivers', 'Application fee waivers'],
];
// 14 Dec: the platform's course catalogue, as the role's pages hold it
const courseRecs = () => dashSource().courses;

/**
 * Reports (Nesil, 4 Dec): four reports, picked with a segmented control (no tabs inside tabs). Rejections, why
 * applications closed as a rejection, by university or by course; Upcoming deadlines, live courses' intakes closing in
 * the next 7, 15 or 30 days; Course availability, courses by status and their intakes; Application fee waivers, courses
 * with no application fee. The last three read the course catalogue, narrowed by the Destinations and Universities filters.
 */
function Reports({ all, dests, unis, open }: { all: DashApp[]; dests: string[]; unis: string[]; open: (t: string, r: DashApp[]) => void }) {
  const [rep, setRep] = useState<Report>('rejections');
  const courses = useMemo(() => courseRecs().filter((c) => (!dests.length || dests.includes(c.uni.country)) && (!unis.length || unis.includes(c.uni.name))), [dests, unis]);
  return (
    <>
      <div className="dad__repbar">
        <Seg id="dad-rep" label="Report" value={rep} onChange={setRep} opts={REPORTS} />
      </div>
      {rep === 'rejections' ? <Rejections all={all} open={open} /> : rep === 'deadlines' ? <Deadlines courses={courses} /> : rep === 'availability' ? <Availability courses={courses} /> : <Waivers courses={courses} />}
    </>
  );
}

function Rejections({ all, open }: { all: DashApp[]; open: (t: string, r: DashApp[]) => void }) {
  const [by, setBy] = useState<'university' | 'course'>('university');
  const rejected = useMemo(() => all.map((a) => [a, rejectionOf(a)] as const).filter((x): x is readonly [DashApp, string] => !!x[1]), [all]);
  const reasons = rejectionReasons().map((r) => ({ r, rows: rejected.filter((x) => x[1] === r).map((x) => x[0]) })).sort((a, b) => b.rows.length - a.rows.length);
  const keyOf = (a: DashApp) => (by === 'university' ? a.university : `${courseOf(a)} · ${a.university}`);
  const groups = useMemo(() => {
    const apps = new Map<string, number>();
    all.forEach((a) => apps.set(keyOf(a), (apps.get(keyOf(a)) ?? 0) + 1));
    return [...new Set(rejected.map((x) => keyOf(x[0])))]
      .map((k) => {
        const rows = rejected.filter((x) => keyOf(x[0]) === k);
        const why = rejectionReasons().map((r) => ({ r, rows: rows.filter((x) => x[1] === r).map((x) => x[0]) })).filter((w) => w.rows.length).sort((a, b) => b.rows.length - a.rows.length || a.r.localeCompare(b.r));
        return { name: k, rows: rows.map((x) => x[0]), of: apps.get(k) ?? 0, why };
      })
      .sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, rejected, by]);
  const pg = usePaged(groups, [by, all.length], 10);
  const csv = () =>
    downloadCsv(`rejections-by-${by}.csv`, [
      [by === 'university' ? 'University' : 'Course', 'Rejected', 'Of applications', ...rejectionReasons()],
      ...groups.map((g) => [g.name, g.rows.length, pct(g.rows.length, g.of), ...rejectionReasons().map((r) => g.why.find((w) => w.r === r)?.rows.length ?? 0)]),
    ]);
  return (
    <div className="dad__repgrid">
      <section className="card dad__card" aria-labelledby="dad-why-h">
        <h2 className="dov__h" id="dad-why-h">
          Why they were rejected
        </h2>
        <p className="dov__clead">
          <span className="num">{fmt(rejected.length)}</span> closed as a rejection, by the reason picked when closing.
        </p>
        <ul className="dad__whygrid">
          {reasons.map((w) => (
            <li key={w.r}>
              <button type="button" className="dad__ivtile dad__whytile" disabled={!w.rows.length} onClick={() => open(`Rejected: ${w.r}`, w.rows)}>
                <span className="dad__ivlabel">{w.r}</span>
                <span className="dad__ivn num">{fmt(w.rows.length)}</span>
                <span className="dad__ivpct">{pct(w.rows.length, rejected.length)} of rejections</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="card dov__unis dad__offers" aria-labelledby="dad-rej-h">
        <div className="dov__uhead dad__offhead">
          <div>
            <h2 className="dov__h" id="dad-rej-h">
              Rejection analysis
            </h2>
            <p className="dov__clead">Closed as declined, university rejected, refused after assessment or rejected by university.</p>
          </div>
          <div className="dad__offctrls">
            <Seg id="dad-rej-by" label="Group by" value={by} onChange={setBy} opts={[['university', 'By university'], ['course', 'By course']]} />
            <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} disabled={!groups.length} onClick={csv}>
              Download CSV
            </Button>
          </div>
        </div>
        {groups.length ? (
          <>
            <div className="dad__scroll">
              <table className="dov__utab dad__rtab" id="dad-rej-tab">
                <thead>
                  <tr>
                    <th scope="col">{by === 'university' ? 'University' : 'Course'}</th>
                    <th scope="col">Rejected</th>
                    <th scope="col">Reasons</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((g) => (
                    <tr key={g.name}>
                      <th scope="row">
                        <span className="dov__uname">{g.name}</span>
                      </th>
                      <td>
                        <N rows={g.rows} label={`${g.name}: rejected`} title={`${g.name} · Rejected`} open={open} />
                        <span className="dov__sub">{pct(g.rows.length, g.of)} of applications</span>
                      </td>
                      <td>
                        <ul className="dad__whys">
                          {g.why.map((w) => (
                            <li key={w.r}>
                              <button type="button" className="dad__why" onClick={() => open(`${g.name} · ${w.r}`, w.rows)}>
                                {w.r}
                                <span className="dad__whyn num">{fmt(w.rows.length)}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager pg={pg} what={by === 'university' ? 'universities' : 'courses'} />
          </>
        ) : (
          <p className="dov__none">No rejections with these filters.</p>
        )}
      </section>
    </div>
  );
}

type Rec = CourseRec;

function Deadlines({ courses }: { courses: Rec[] }) {
  // Dashboard settings: the deadline report's windows (the middle one first)
  const { deadlineWindows } = useSettings();
  const wins = useMemo(() => [...new Set(deadlineWindows)].sort((a, b) => a - b).map(String), [deadlineWindows]);
  const [within0, setWithin] = useState<string>(wins[Math.floor((wins.length - 1) / 2)]);
  const within = wins.includes(within0) ? within0 : wins[Math.floor((wins.length - 1) / 2)];
  const rows = useMemo(
    () =>
      courses
        .filter((c) => c.status === 'Live')
        .flatMap((c) => c.intakes.filter((i) => intakeState(i) !== 'closed').map((i) => ({ c, i, left: daysTo(i.deadline) })))
        .filter((x) => x.left >= 0 && x.left <= Number(within))
        .sort((a, b) => a.left - b.left || a.c.name.localeCompare(b.c.name)),
    [courses, within],
  );
  const pg = usePaged(rows, [within, courses.length], 10);
  const csv = () => downloadCsv(`deadlines-next-${within}-days.csv`, [['Course', 'University', 'Destination', 'Intake', 'Deadline', 'Days left'], ...rows.map((x) => [x.c.name, x.c.uni.name, x.c.uni.country, x.i.month, x.i.deadline, x.left])]);
  return (
    <section className="card dov__unis" aria-labelledby="dad-dl-h">
      <div className="dov__uhead dad__offhead">
        <div>
          <h2 className="dov__h" id="dad-dl-h">
            Upcoming deadlines
          </h2>
          <p className="dov__clead">
            Live courses’ intakes closing soon: <span className="num">{fmt(rows.length)}</span> in the next {within} days.
          </p>
        </div>
        <div className="dad__offctrls">
          <Seg id="dad-dl-in" label="Closing within" value={within} onChange={setWithin} opts={wins.map((w) => [w, `${w} days`] as [string, string])} />
          <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} disabled={!rows.length} onClick={csv}>
            Download CSV
          </Button>
        </div>
      </div>
      {rows.length ? (
        <>
          <div className="dad__scroll">
            <table className="dov__utab dad__dtab" id="dad-dl-tab">
              <thead>
                <tr>
                  <th scope="col">Course</th>
                  <th scope="col">University</th>
                  <th scope="col">Intake</th>
                  <th scope="col">Deadline</th>
                  <th scope="col">Days left</th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map((x) => (
                  <tr key={`${x.c.id}-${x.i.month}`}>
                    <th scope="row">
                      <span className="dov__uname">{x.c.name}</span>
                    </th>
                    <td>
                      {x.c.uni.name}
                      <span className="dov__sub">{x.c.uni.country}</span>
                    </td>
                    <td>{x.i.month}</td>
                    <td>{longDate(x.i.deadline)}</td>
                    <td>
                      <span className={`dad__days num ${x.left <= 3 ? 'is-red' : x.left <= 7 ? 'is-amber' : ''}`}>{x.left === 0 ? 'Today' : fmt(x.left)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager pg={pg} what="intakes" />
        </>
      ) : (
        <p className="dov__none">No intake closes in the next {within} days.</p>
      )}
    </section>
  );
}

/** The catalogue by university, the most live courses first. */
const byUni = (courses: Rec[]) => {
  const m = new Map<string, Rec[]>();
  courses.forEach((c) => m.set(c.uni.name, [...(m.get(c.uni.name) ?? []), c]));
  return [...m.entries()].map(([name, cs]) => ({ name, country: cs[0].uni.country, cs, live: cs.filter((c) => c.status === 'Live') })).sort((a, b) => b.live.length - a.live.length || a.name.localeCompare(b.name));
};

function Availability({ courses }: { courses: Rec[] }) {
  const groups = useMemo(
    () =>
      byUni(courses).map((g) => {
        const ints = g.live.flatMap((c) => c.intakes.map(intakeState));
        return { ...g, draft: g.cs.filter((c) => c.status === 'Draft').length, hidden: g.cs.filter((c) => c.status === 'Unpublished').length, open: ints.filter((x) => x === 'open').length, likely: ints.filter((x) => x === 'likely').length, closed: ints.filter((x) => x === 'closed').length };
      }),
    [courses],
  );
  const pg = usePaged(groups, [courses.length], 10);
  const csv = () => downloadCsv('course-availability.csv', [['University', 'Destination', 'Live courses', 'Draft courses', 'Hidden courses', 'Intakes open', 'Intakes likely', 'Intakes closed'], ...groups.map((g) => [g.name, g.country, g.live.length, g.draft, g.hidden, g.open, g.likely, g.closed])]);
  return (
    <section className="card dov__unis" aria-labelledby="dad-ca-h">
      <div className="dov__uhead">
        <div>
          <h2 className="dov__h" id="dad-ca-h">
            Course availability
          </h2>
          <p className="dov__clead">Courses by status, and the live ones’ intakes: open, likely, or past the deadline.</p>
        </div>
        <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} disabled={!groups.length} onClick={csv}>
          Download CSV
        </Button>
      </div>
      {groups.length ? (
        <>
          <div className="dad__scroll">
            <table className="dov__utab dad__atab" id="dad-ca-tab">
              <thead>
                <tr>
                  <th scope="col" rowSpan={2}>
                    University
                  </th>
                  <th scope="colgroup" colSpan={3} className="dad__grp">
                    Courses
                  </th>
                  <th scope="colgroup" colSpan={3} className="dad__grp">
                    Intakes of live courses
                  </th>
                </tr>
                <tr>
                  <th scope="col">Live</th>
                  <th scope="col">Draft</th>
                  <th scope="col">Hidden</th>
                  <th scope="col">Open</th>
                  <th scope="col">Tentative</th>
                  <th scope="col">Closed</th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map((g) => (
                  <tr key={g.name}>
                    <th scope="row">
                      <span className="dov__uname">{g.name}</span>
                      <span className="dov__sub">{g.country}</span>
                    </th>
                    <td className="num dad__strongn">{fmt(g.live.length)}</td>
                    <td className="num">{fmt(g.draft)}</td>
                    <td className="num">{fmt(g.hidden)}</td>
                    <td className="num dad__strongn">{fmt(g.open)}</td>
                    <td className="num">{fmt(g.likely)}</td>
                    <td className="num">{fmt(g.closed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager pg={pg} what="universities" />
        </>
      ) : (
        <p className="dov__none">No courses with these filters.</p>
      )}
    </section>
  );
}

/**
 * Jovial, 14 Dec: a waiver report's course count opens the courses behind it (name, campus, level, fee, intakes), which
 * downloads as a CSV.
 */
function CourseSheet({ list, onClose }: { list: { title: string; cs: Rec[] } | null; onClose: () => void }) {
  const cs = list?.cs ?? [];
  const pg = usePaged(cs, [list?.title ?? ''], 10);
  const name = (list?.title ?? 'courses').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const csv = () =>
    downloadCsv(`${name}.csv`, [
      ['Course', 'Code', 'University', 'Campus', 'Program level', 'Study area', 'Application fee', 'Intakes', 'Status'],
      ...cs.map((c) => [c.name, c.code, c.uni.name, c.campus.name, c.level, c.area, c.appFee ? money(c.appFee, c.currency) : 'None', c.intakes.join('; '), c.status]),
    ]);
  return (
    <Sheet
      open={!!list}
      onClose={onClose}
      center
      className="dov-sheet"
      title={list?.title ?? ''}
      sub={`${fmt(cs.length)} ${cs.length === 1 ? 'course' : 'courses'}`}
      footer={
        <>
          <Button variant="secondary" iconLeft={<Icon name="download" size={16} />} disabled={!cs.length} onClick={csv}>
            Download CSV
          </Button>
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      <table className="itab dov__table" id="dad-fw-courses">
        <thead>
          <tr>
            <th scope="col">Course</th>
            <th scope="col">Campus</th>
            <th scope="col">Program level</th>
            <th scope="col">Application fee</th>
            <th scope="col">Intakes</th>
          </tr>
        </thead>
        <tbody>
          {pg.rows.map((c) => (
            <tr key={c.id}>
              <td>
                <span className="dov__strong">{c.name}</span>
                <span className="dov__sub">{c.code}</span>
              </td>
              <td>{c.campus.name}</td>
              <td>{c.level}</td>
              <td className="num">{c.appFee ? money(c.appFee, c.currency) : 'None'}</td>
              <td>{c.intakes.join(', ') || '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pager pg={pg} what="courses" />
    </Sheet>
  );
}

function Waivers({ courses }: { courses: Rec[] }) {
  const groups = useMemo(
    () =>
      byUni(courses).map((g) => {
        const free = g.live.filter((c) => c.appFee === 0);
        const top = g.live.reduce((m, c) => (c.appFee > m.appFee ? c : m), g.live[0] ?? g.cs[0]);
        return { ...g, freeCs: free, free: free.length, top: top && top.appFee ? money(top.appFee, top.currency) : '–' };
      }),
    [courses],
  );
  const pg = usePaged(groups, [courses.length], 10);
  const [list, setList] = useState<{ title: string; cs: Rec[] } | null>(null);
  const nl = (n: number, title: string, cs: Rec[]) =>
    n ? (
      <button type="button" className="dov__nlink num" aria-label={`${title}: ${fmt(n)}`} onClick={() => setList({ title, cs })}>
        {fmt(n)}
      </button>
    ) : (
      <span className="num">0</span>
    );
  const csv = () => downloadCsv('application-fee-waivers.csv', [['University', 'Destination', 'Live courses', 'No application fee', 'Highest application fee'], ...groups.map((g) => [g.name, g.country, g.live.length, g.free, g.top])]);
  return (
    <section className="card dov__unis" aria-labelledby="dad-fw-h">
      <div className="dov__uhead">
        <div>
          <h2 className="dov__h" id="dad-fw-h">
            Application fee waivers
          </h2>
          <p className="dov__clead">Live courses with no application fee today. A waiver (amount off, dates, countries) needs fields the course doesn’t have yet.</p>
        </div>
        <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} disabled={!groups.length} onClick={csv}>
          Download CSV
        </Button>
      </div>
      {groups.length ? (
        <>
          <div className="dad__scroll">
            <table className="dov__utab dad__wtab" id="dad-fw-tab">
              <thead>
                <tr>
                  <th scope="col">University</th>
                  <th scope="col">Live courses</th>
                  <th scope="col">No application fee</th>
                  <th scope="col">Highest application fee</th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map((g) => (
                  <tr key={g.name}>
                    <th scope="row">
                      <span className="dov__uname">{g.name}</span>
                      <span className="dov__sub">{g.country}</span>
                    </th>
                    <td>{nl(g.live.length, `${g.name} · Live courses`, g.live)}</td>
                    <td>
                      <span className="dad__strongn">{nl(g.free, `${g.name} · No application fee`, g.freeCs)}</span>
                      <span className="dov__sub">{pct(g.free, g.live.length)} of live courses</span>
                    </td>
                    <td className="num">{g.top}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager pg={pg} what="universities" />
        </>
      ) : (
        <p className="dov__none">No courses with these filters.</p>
      )}
      <CourseSheet list={list} onClose={() => setList(null)} />
    </section>
  );
}
