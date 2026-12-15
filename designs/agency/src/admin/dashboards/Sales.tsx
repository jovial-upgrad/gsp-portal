import { shownTabs } from './source';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { PageHead, Pager, RecordTabs, downloadCsv, usePaged } from '../../institution/records/parts';
import { intakesOf, STAGE_ROWS, STEPS, type DashApp } from './data';
import { stepConversion } from './leadership';
import { useSettings } from './settings';
import { TimeBars } from './TimeBars';
import { TileCards, type Art, type Hue } from './StatCards';
import { SearchPick } from '../../institution/records/SearchPick';
import { CountedFilters, useCounted } from './frame';
import { AppLink, AppSheet, ListSheet, N, Seg, daysBetween, fmt, longDate, pct } from './shared';

type Tab = 'sales' | 'rps' | 'potential' | 'conversions' | 'generation' | 'rp';
const TABS: { key: Tab; label: string }[] = [
  { key: 'sales', label: 'Sales tracker' },
  { key: 'rps', label: 'RP tracker' },
  { key: 'potential', label: 'Potential to earn' },
  { key: 'conversions', label: 'Conversions' },
  { key: 'generation', label: 'App generation' },
  { key: 'rp', label: 'An RP’s view' },
];
type Open = (t: string, r: DashApp[]) => void;

/** Money in the incentive's currency (Dashboard settings): rupees in Indian grouping (INR 1,30,000), the rest 1,300,000. */
const moneyIn = (cur: string) => (n: number) => `${cur} ${Math.round(n).toLocaleString(cur === 'INR' ? 'en-IN' : 'en-GB')}`;
const by = <T,>(l: T[], key: (x: T) => string) => {
  const m = new Map<string, T[]>();
  l.forEach((x) => m.set(key(x), [...(m.get(key(x)) ?? []), x]));
  return [...m.entries()].map(([name, rows]) => ({ name, rows }));
};
const mostOf = (l: string[]) => by(l, (x) => x).sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name))[0]?.name ?? '';

/** The stages the Sales tracker counts, in order. */
const STAGES: { key: string; label: string; reached: (a: DashApp) => boolean }[] = [
  { key: 'sub', label: 'Submitted to university', reached: (a) => a.step >= 3 },
  { key: 'off', label: 'Offer received', reached: (a) => a.step >= 4 },
  { key: 'dep', label: 'Tuition or deposit paid', reached: (a) => a.step >= 7 },
  { key: 'cas', label: 'Confirmation letter received', reached: (a) => a.step >= 8 },
  { key: 'enr', label: 'Student enrolled', reached: (a) => a.step === 10 },
];

function CardHead({ id, title, lead, csv, children }: { id: string; title: string; lead: string; csv?: () => void; children?: ReactNode }) {
  return (
    <div className="dov__uhead">
      <div>
        <h2 className="dov__h" id={id}>
          {title}
        </h2>
        <p className="dov__clead">{lead}</p>
      </div>
      <div className="dsa__tools">
        {children}
        {csv && (
          <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} onClick={csv}>
            Download CSV
          </Button>
        )}
      </div>
    </div>
  );
}

/** Headline cards: the soft tiles of Admissions (Nesil, 7 Dec), each with a colour and a drawing for what it counts. */
function Stats({ items, open }: { items: { k: string; label: string; rows: DashApp[]; n?: string; line: ReactNode; art: Art; hue: Hue }[]; open: Open; mod?: string }) {
  return <TileCards items={items} open={open} />;
}

/* ---------------------------------------------------------------- Sales tracker */

function stageCells(name: string, rows: DashApp[], open: Open) {
  return (
    <>
      <td>
        <N rows={rows} label={`${name}: applications`} title={`${name}: applications`} open={open} />
      </td>
      {STAGES.map((s) => {
        const r = rows.filter(s.reached);
        return (
          <td key={s.key}>
            <N rows={r} label={`${name}: ${s.label.toLowerCase()}`} title={`${name}: ${s.label.toLowerCase()}`} open={open} />
            {rows.length > 0 && <span className="dov__sub num">{pct(r.length, rows.length)}</span>}
          </td>
        );
      })}
    </>
  );
}

const STAGE_HEAD = (first: string) => (
  <thead>
    <tr>
      <th scope="col">{first}</th>
      <th scope="col">Applications</th>
      {STAGES.map((s) => (
        <th scope="col" key={s.key}>
          {s.label}
        </th>
      ))}
    </tr>
  </thead>
);

const stageCsv = (name: string, rows: DashApp[]) => [name, rows.length, ...STAGES.map((s) => rows.filter(s.reached).length)];

function SalesTracker({ rows, open }: { rows: DashApp[]; open: Open }) {
  const managers = useMemo(
    () =>
      by(rows, (a) => a.manager)
        .map((m) => ({ ...m, bdms: by(m.rows, (a) => a.bdm).sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name)) }))
        .sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name)),
    [rows],
  );
  const regions = useMemo(() => by(rows, (a) => a.region).sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name)), [rows]);
  const pg = usePaged(managers, [rows.length], 2);
  const head = ['Applications', ...STAGES.map((s) => s.label)];
  const csvPeople = () =>
    downloadCsv('sales-by-manager-and-bdm.csv', [['Regional manager', 'Application BDM', ...head], ...managers.flatMap((m) => [[m.name, 'All BDMs', ...stageCsv(m.name, m.rows).slice(1)], ...m.bdms.map((b) => [m.name, b.name, ...stageCsv(b.name, b.rows).slice(1)])])]);
  const csvRegions = () => downloadCsv('sales-by-region.csv', [['Sales region', ...head], ...regions.map((r) => stageCsv(r.name, r.rows))]);
  if (!rows.length) return <p className="card dov__none">No applications here with these filters.</p>;
  return (
    <>
      <section className="card dov__unis dad__unis" aria-labelledby="dsa-st-h">
        <CardHead id="dsa-st-h" title="By regional manager and BDM" lead="Applications that reached each stage, with their share of applications under each. Targets are compared on Leadership." csv={csvPeople} />
        <div className="dad__scroll">
          <table className="dov__utab dsa__stab" id="dsa-st-tab">
            {STAGE_HEAD('Regional manager / application BDM')}
            <tbody>
              {pg.rows.map((m) => [
                <tr key={m.name} className="dsa__mgr">
                  <th scope="row">
                    <span className="dov__uname">
                      {m.name}
                      <span className="dov__sub">
                        Regional manager · <span className="num">{fmt(m.bdms.length)}</span> {m.bdms.length === 1 ? 'BDM' : 'BDMs'}
                      </span>
                    </span>
                  </th>
                  {stageCells(m.name, m.rows, open)}
                </tr>,
                ...m.bdms.map((b) => (
                  <tr key={`${m.name}/${b.name}`} className="dsa__bdm">
                    <th scope="row">
                      <span className="dov__uname">{b.name}</span>
                    </th>
                    {stageCells(b.name, b.rows, open)}
                  </tr>
                )),
              ])}
            </tbody>
          </table>
        </div>
        <Pager pg={pg} what="regional managers" />
      </section>

      <section className="card dov__unis dad__unis" aria-labelledby="dsa-sr-h">
        <CardHead id="dsa-sr-h" title="By sales region" lead="The same stages for each sales region." csv={csvRegions} />
        <div className="dad__scroll">
          <table className="dov__utab dsa__stab" id="dsa-sr-tab">
            {STAGE_HEAD('Sales region')}
            <tbody>
              {regions.map((r) => (
                <tr key={r.name}>
                  <th scope="row">
                    <span className="dov__uname">{r.name}</span>
                  </th>
                  {stageCells(r.name, r.rows, open)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

/* ---------------------------------------------------------------- RP tracker */

/**
 * Months as rolling 30 days back from Data as of: this month, then M-1 to M-N (Dashboard settings' "RP tracker
 * months"), then older. A bucket is its index: 0 this month, 1…N, N + 1 older.
 */
const bucketOf = (day: string, d: string, months: number): number => Math.min(months + 1, Math.max(0, Math.ceil(daysBetween(d, day) / 30) - 1));
const bucketName = (b: number, months: number) => (b === 0 ? 'This month' : b > months ? 'Older' : `M-${b}`);
const bucketClass = (b: number, months: number) => (b === 0 ? 'now' : b > months ? 'older' : b === 1 ? 'm1' : 'm2');

function RpTracker({ rows, day, open }: { rows: DashApp[]; day: string; open: Open }) {
  // Dashboard settings: idle after, and the months named one by one
  const { idleDays: IDLE, rpTrackerMonths: MONTHS_N } = useSettings();
  const [q, setQ] = useState('');
  const rps = useMemo(
    () =>
      by(rows, (a) => a.rp)
        .map((r) => {
          const last = r.rows.reduce((m, a) => (a.received > m ? a.received : m), '');
          return {
            ...r,
            source: mostOf(r.rows.map((a) => a.source)),
            bdm: mostOf(r.rows.map((a) => a.bdm)),
            month: r.rows.filter((a) => bucketOf(day, a.received, MONTHS_N) === 0),
            sub: r.rows.filter((a) => a.step >= 3),
            off: r.rows.filter((a) => a.step >= 4),
            dep: r.rows.filter((a) => a.step >= 7),
            enr: r.rows.filter((a) => a.step === 10),
            idle: r.rows.filter((a) => !a.closed && a.idle >= IDLE),
            last,
            bucket: bucketOf(day, last, MONTHS_N),
          };
        })
        .sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name)),
    [rows, day, IDLE, MONTHS_N],
  );
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? rps.filter((r) => [r.name, r.bdm, r.source].some((v) => v.toLowerCase().includes(t))) : rps;
  }, [rps, q]);
  const pg = usePaged(shown, [shown.length, q], 10);
  const appsOf = (l: typeof rps) => l.flatMap((r) => r.rows);
  const inB = (b: number) => rps.filter((r) => r.bucket === b);
  const idleRps = rps.filter((r) => r.idle.length);
  const stats: { k: string; label: string; rows: DashApp[]; n: string; line: string; art: Art; hue: Hue }[] = [
    { k: 'rps', label: 'RPs with applications', rows: rows, n: fmt(rps.length), line: 'in the current filter', art: 'people', hue: 'blue' },
    { k: 'now', label: 'Sent this month', rows: appsOf(inB(0)), n: fmt(inB(0).length), line: `${pct(inB(0).length, rps.length)} of RPs`, art: 'live', hue: 'green' },
    ...Array.from({ length: MONTHS_N }, (_, i) => i + 1).map((b) => ({ k: `m${b}`, label: `Last application M-${b}`, rows: appsOf(inB(b)), n: fmt(inB(b).length), line: `${b * 30 + 1} to ${(b + 1) * 30} days ago`, art: (b % 2 ? 'hourglass' : 'clock') as Art, hue: (b % 2 ? 'amber' : 'orange') as Hue })),
    { k: 'older', label: 'Last application older', rows: appsOf(inB(MONTHS_N + 1)), n: fmt(inB(MONTHS_N + 1).length), line: `more than ${(MONTHS_N + 1) * 30} days ago`, art: 'stop', hue: 'slate' },
    { k: 'idle', label: 'With idle students', rows: idleRps.flatMap((r) => r.idle), n: fmt(idleRps.length), line: `idle ${IDLE}+ days`, art: 'pause', hue: 'red' },
  ];
  const csv = () =>
    downloadCsv('rp-performance.csv', [
      ['RP', 'Country', 'RP BDM', 'Applications', 'This month', 'Submitted', 'Offers', 'Deposits', 'Enrolled', 'Last application', 'Activity', `Idle ${IDLE}+ days`],
      ...shown.map((r) => [r.name, r.source, r.bdm, r.rows.length, r.month.length, r.sub.length, r.off.length, r.dep.length, r.enr.length, r.last, bucketName(r.bucket, MONTHS_N), r.idle.length]),
    ]);
  if (!rows.length) return <p className="card dov__none">No applications here with these filters.</p>;
  return (
    <>
      <Stats items={stats} open={(t, r) => open(`RPs · ${t}`, r)} mod="6" />
      <section className="card dov__unis dad__unis" aria-labelledby="dsa-rp-h">
        <CardHead id="dsa-rp-h" title="RP performance" lead="Most applications first. The last application decides the activity: this month is the last 30 days." csv={csv}>
          <label className="ssearch dsa__search">
            <Icon name="search" size={18} />
            <span className="vh">Search RPs</span>
            <input id="dsa-rp-q" type="search" placeholder="RP, BDM or country" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </CardHead>
        {shown.length ? (
          <>
            <div className="dad__scroll">
              <table className="dov__utab dsa__rtab" id="dsa-rp-tab">
                <thead>
                  <tr>
                    <th scope="col">RP</th>
                    <th scope="col">RP BDM</th>
                    <th scope="col">Applications</th>
                    <th scope="col">Submitted</th>
                    <th scope="col">Offers</th>
                    <th scope="col">Deposits</th>
                    <th scope="col">Enrolled</th>
                    <th scope="col">Last application</th>
                    <th scope="col">Idle {IDLE}+ days</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((r) => (
                    <tr key={r.name}>
                      <th scope="row">
                        <span className="dov__uname">
                          {r.name}
                          <span className="dov__sub">{r.source}</span>
                        </span>
                      </th>
                      <td>{r.bdm}</td>
                      <td>
                        <N rows={r.rows} label={`${r.name}: applications`} title={`${r.name}: applications`} open={open} />
                        <span className="dov__sub">
                          <span className="num">{fmt(r.month.length)}</span> this month
                        </span>
                      </td>
                      <td>
                        <N rows={r.sub} label={`${r.name}: submitted`} title={`${r.name}: submitted`} open={open} />
                      </td>
                      <td>
                        <N rows={r.off} label={`${r.name}: offers`} title={`${r.name}: offers`} open={open} />
                      </td>
                      <td>
                        <N rows={r.dep} label={`${r.name}: deposits`} title={`${r.name}: deposits`} open={open} />
                      </td>
                      <td>
                        <N rows={r.enr} label={`${r.name}: enrolled`} title={`${r.name}: enrolled`} open={open} />
                      </td>
                      <td>
                        <span className="num">{longDate(r.last)}</span>
                        <span className={`dsa__act is-${bucketClass(r.bucket, MONTHS_N)}`}>{bucketName(r.bucket, MONTHS_N)}</span>
                      </td>
                      <td>
                        <N rows={r.idle} label={`${r.name}: idle ${IDLE}+ days`} title={`${r.name}: idle ${IDLE}+ days`} open={open} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager pg={pg} what="RPs" />
          </>
        ) : (
          <p className="dov__none">No RP matches “{q}”.</p>
        )}
      </section>
    </>
  );
}

/* ---------------------------------------------------------------- Potential to earn */

function Potential({ rows, apps, day, open }: { rows: DashApp[]; apps: DashApp[]; day: string; open: Open }) {
  // Dashboard settings: the incentive (currency, amount per admission), what counts as an admission, and the months
  // the trend learns from
  const st = useSettings();
  const cur = st.incentiveCurrency;
  const inr = moneyIn(cur);
  /** An estimate, to the nearest thousand: ≈ INR 14,53,000. */
  const about = (n: number) => `≈ ${inr(Math.round(n / 1000) * 1000)}`;
  const A = Math.max(0, STEPS.findIndex((x) => x.status === st.admissionMeans));
  const admission = STEPS[A].status;
  // the in-hand pipeline: live applications past the deposit (or the step before an admission that comes earlier), not yet admissions
  const DEP = STEPS.findIndex((x) => x.status === 'Tuition or deposit paid');
  const pipeFrom = DEP >= 0 && DEP < A ? DEP : Math.max(0, A - 1);
  const pipeWord = `${STEPS[pipeFrom].status.toLowerCase()}, not yet ${admission.toLowerCase()}`;
  const [amount, setAmount] = useState(String(st.incentivePer));
  // a saved setting resets the amount being tried
  useEffect(() => setAmount(String(st.incentivePer)), [st.incentivePer]);
  const [who, setWho] = useState<'bdm' | 'rp'>('bdm');
  const per = Math.max(0, Number(amount.replace(/[^0-9]/g, '')) || 0);
  // Jovial, 15 Dec: the forecasts' one rule: of the applications that finished in the last N months and reached a step, the share that reached an admission
  const rates = useMemo(() => stepConversion(apps, st.forecastMonths, day, A), [apps, st.forecastMonths, day, A]);
  const split = (l: DashApp[]) => {
    const earned = l.filter((a) => a.step >= A);
    const pipe = l.filter((a) => !a.closed && a.step >= pipeFrom && a.step < A);
    const liveRest = l.filter((a) => !a.closed && a.step < A);
    return { earned, pipe, liveRest, trend: liveRest.reduce((t, a) => t + rates[a.step], 0) };
  };
  const all = split(rows);
  const groups = useMemo(
    () =>
      by(rows, (a) => (who === 'bdm' ? a.bdm : a.rp))
        .map((g) => ({ ...g, ...split(g.rows) }))
        .sort((a, b) => b.earned.length - a.earned.length || b.trend - a.trend || a.name.localeCompare(b.name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, who, rates, A, pipeFrom],
  );
  const pg = usePaged(groups, [rows.length, who], 10);
  const whoWord = who === 'bdm' ? 'BDM' : 'RP';
  const csv = () =>
    downloadCsv(`${who}-earnings.csv`, [
      [whoWord, 'Applications', 'Admissions', `Earned (${cur})`, 'Pipeline', `Pipeline (${cur})`, 'Admissions at trend', `At trend (${cur})`],
      ...groups.map((g) => [g.name, g.rows.length, g.earned.length, g.earned.length * per, g.pipe.length, g.pipe.length * per, g.trend.toFixed(1), Math.round(g.trend * per / 1000) * 1000]),
    ]);
  if (!rows.length) return <p className="card dov__none">No applications here with these filters.</p>;
  return (
    <>
      <section className="card dsa__inc" aria-labelledby="dsa-inc-h">
        <div className="dsa__incmain">
          <h2 className="dov__h" id="dsa-inc-h">
            Incentive per admission
          </h2>
          <p className="dov__clead">An admission is an application at {admission} or later (Dashboard settings). Change the amount to try another; it isn’t saved, and the default is a setting.</p>
        </div>
        <label className="dsa__amount">
          <span className="vh">Incentive per admission, in {cur}</span>
          <span className="dsa__cur" aria-hidden="true">
            {cur}
          </span>
          <input id="dsa-amount" inputMode="numeric" className="num" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, '').slice(0, 7))} />
        </label>
        <Seg id="dsa-who" label="Earnings for" opts={[['bdm', 'BDMs'], ['rp', 'RPs']]} value={who} onChange={setWho} />
      </section>

      <Stats
        mod="3"
        open={open}
        items={[
          { k: 'earned', label: 'Earned', rows: all.earned, n: inr(all.earned.length * per), line: <><span className="num">{fmt(all.earned.length)}</span> admissions</>, art: 'stamp', hue: 'green' },
          { k: 'pipe', label: 'In-hand pipeline', rows: all.pipe, n: inr(all.pipe.length * per), line: <><span className="num">{fmt(all.pipe.length)}</span> {pipeWord}</>, art: 'deposits', hue: 'cyan' },
          { k: 'trend', label: 'At current trend', rows: all.liveRest, n: about(all.trend * per), line: <>≈ <span className="num">{fmt(Math.round(all.trend))}</span> more admissions expected</>, art: 'rise', hue: 'violet' },
        ]}
      />

      <section className="card dov__unis dad__unis" aria-labelledby="dsa-earn-h">
        <CardHead id="dsa-earn-h" title={`${whoWord} earnings`} lead={`Most earned first. The trend uses each live application’s step-to-admission rate: of the applications that finished (enrolled or closed) in the last ${st.forecastMonths} months and reached its step, the share that became admissions.`} csv={csv} />
        <div className="dad__scroll">
          <table className="dov__utab dsa__etab" id="dsa-earn-tab">
            <thead>
              <tr>
                <th scope="col">{whoWord}</th>
                <th scope="col">Applications</th>
                <th scope="col">Admissions</th>
                <th scope="col">Pipeline</th>
                <th scope="col">Admissions at trend</th>
              </tr>
            </thead>
            <tbody>
              {pg.rows.map((g) => (
                <tr key={g.name}>
                  <th scope="row">
                    <span className="dov__uname">{g.name}</span>
                  </th>
                  <td>
                    <N rows={g.rows} label={`${g.name}: applications`} title={`${g.name}: applications`} open={open} />
                  </td>
                  <td>
                    <N rows={g.earned} label={`${g.name}: admissions`} title={`${g.name}: admissions`} open={open} />
                    <span className="dov__sub num">Earned {inr(g.earned.length * per)}</span>
                  </td>
                  <td>
                    <N rows={g.pipe} label={`${g.name}: ${pipeWord}`} title={`${g.name}: ${pipeWord}`} open={open} />
                    <span className="dov__sub num">Pipeline {inr(g.pipe.length * per)}</span>
                  </td>
                  <td>
                    <span className="num dad__strongn">≈ {g.trend.toFixed(1)}</span>
                    <span className="dov__sub num">At trend {about(g.trend * per)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager pg={pg} what={who === 'bdm' ? 'BDMs' : 'RPs'} />
      </section>
    </>
  );
}

/* ---------------------------------------------------------------- Conversions */

type ConvBy = 'bdm' | 'rp' | 'source' | 'destination' | 'university' | 'region';
const CONV_BY: [ConvBy, string][] = [
  ['bdm', 'Application BDM'],
  ['rp', 'RP'],
  ['source', 'Source country'],
  ['destination', 'Destination'],
  ['university', 'University'],
  ['region', 'Sales region'],
];
const CONV_WHAT: Record<ConvBy, string> = { bdm: 'BDMs', rp: 'RPs', source: 'countries', destination: 'destinations', university: 'universities', region: 'sales regions' };

function Conversions({ rows, open }: { rows: DashApp[]; open: Open }) {
  const [g, setG] = useState<ConvBy>('bdm');
  const conv = (l: DashApp[]) => ({ off: l.filter((a) => a.step >= 4), dep: l.filter((a) => a.step >= 7), enr: l.filter((a) => a.step === 10), wait: l.filter((a) => !a.closed && a.step < 4) });
  const all = conv(rows);
  const groups = useMemo(
    () =>
      by(rows, (a) => a[g])
        .map((x) => ({ ...x, ...conv(x.rows) }))
        .sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name)),
    [rows, g],
  );
  const pg = usePaged(groups, [rows.length, g], 10);
  const head = CONV_BY.find(([k]) => k === g)![1];
  const csv = () =>
    downloadCsv(`conversions-by-${g}.csv`, [
      [head, 'Applications', 'Offers', 'Application to offer', 'Deposits', 'Offer to deposit', 'Enrolled', 'Deposit to enrolment', 'Live, not offered'],
      ...groups.map((x) => [x.name, x.rows.length, x.off.length, pct(x.off.length, x.rows.length), x.dep.length, pct(x.dep.length, x.off.length), x.enr.length, pct(x.enr.length, x.dep.length), x.wait.length]),
    ]);
  if (!rows.length) return <p className="card dov__none">No applications here with these filters.</p>;
  const of = (a: number, b: number) => (
    <>
      <span className="num">{fmt(a)}</span> of <span className="num">{fmt(b)}</span>
    </>
  );
  return (
    <>
      <Stats
        mod="4"
        open={open}
        items={[
          { k: 'ao', label: 'Application → offer', rows: all.off, n: pct(all.off.length, rows.length), line: of(all.off.length, rows.length), art: 'offers', hue: 'violet' },
          { k: 'od', label: 'Offer → deposit', rows: all.dep, n: pct(all.dep.length, all.off.length), line: of(all.dep.length, all.off.length), art: 'deposits', hue: 'cyan' },
          { k: 'de', label: 'Deposit → enrolment', rows: all.enr, n: pct(all.enr.length, all.dep.length), line: of(all.enr.length, all.dep.length), art: 'enrolled', hue: 'green' },
          { k: 'ae', label: 'Application → enrolment', rows: all.enr, n: pct(all.enr.length, rows.length), line: of(all.enr.length, rows.length), art: 'funnel', hue: 'blue' },
        ]}
      />
      <section className="card dov__unis dad__unis" aria-labelledby="dsa-conv-h">
        <CardHead id="dsa-conv-h" title="Conversion table" lead="Most applications first; under each count, its conversion from the stage before. Every number opens the students behind it." csv={csv} />
        <Seg id="dsa-conv-by" label="Group by" opts={CONV_BY.map(([k, l]) => [k, `By ${k === 'rp' || k === 'bdm' ? l.replace('Application', 'application') : l.toLowerCase()}`] as [ConvBy, string])} value={g} onChange={setG} />
        <div className="dad__scroll">
          <table className="dov__utab dsa__ctab" id="dsa-conv-tab">
            <thead>
              <tr>
                <th scope="col">{head}</th>
                <th scope="col">Applications</th>
                <th scope="col">Offers</th>
                <th scope="col">Deposits</th>
                <th scope="col">Enrolled</th>
                <th scope="col">Live, not offered</th>
              </tr>
            </thead>
            <tbody>
              {pg.rows.map((x) => (
                <tr key={x.name}>
                  <th scope="row">
                    <span className="dov__uname">{x.name}</span>
                  </th>
                  <td>
                    <N rows={x.rows} label={`${x.name}: applications`} title={`${x.name}: applications`} open={open} />
                  </td>
                  <td>
                    <N rows={x.off} label={`${x.name}: offers`} title={`${x.name}: offers`} open={open} />
                    <span className="dov__sub num" title="Application to offer">{pct(x.off.length, x.rows.length)}</span>
                  </td>
                  <td>
                    <N rows={x.dep} label={`${x.name}: deposits`} title={`${x.name}: deposits`} open={open} />
                    <span className="dov__sub num" title="Offer to deposit">{pct(x.dep.length, x.off.length)}</span>
                  </td>
                  <td>
                    <N rows={x.enr} label={`${x.name}: enrolled`} title={`${x.name}: enrolled`} open={open} />
                    <span className="dov__sub num" title="Deposit to enrolment">{pct(x.enr.length, x.dep.length)}</span>
                  </td>
                  <td>
                    <N rows={x.wait} label={`${x.name}: live, not offered`} title={`${x.name}: live, not offered`} open={open} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager pg={pg} what={CONV_WHAT[g]} />
      </section>
    </>
  );
}


/* ---------------------------------------------------------------- App generation */

/** A change on the period before, in words and a tone: "up 12.5% on the week before". */
function Change({ now, before, what }: { now: number; before: number; what: string }) {
  if (!before) return <>{now ? `none ${what}` : `none ${what} either`}</>;
  const d = ((now - before) / before) * 100;
  const tone = Math.abs(d) < 0.05 ? 'flat' : d > 0 ? 'up' : 'down';
  return (
    <span className={`dsa__chg is-${tone}`}>
      {tone === 'flat' ? 'level' : tone === 'up' ? 'up' : 'down'}
      {tone !== 'flat' && <span className="num"> {Math.abs(d).toFixed(1)}%</span>} {what}
    </span>
  );
}
const inRange = (l: DashApp[], from: string, to: string) => l.filter((a) => a.received >= from && a.received <= to);


type GenBy = 'region' | 'bdm' | 'university' | 'intake';
const GEN_BY: [GenBy, string][] = [
  ['region', 'Sales region'],
  ['bdm', 'BDM'],
  ['university', 'University'],
  ['intake', 'Commencement month'],
];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
const short = (d: string) => `${Number(d.slice(8, 10))} ${MON[Number(d.slice(5, 7)) - 1]}`;
const back = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() - n);
  return x.toISOString().slice(0, 10);
};

type GenUnit = 'day' | 'week' | 'month';
type GenCol = { from: string; to: string; label: string };
/** The table's columns: the last `n` days, weeks (from Monday) or months to `day`, oldest first. */
function genCols(day: string, unit: GenUnit, n: number): GenCol[] {
  const out: GenCol[] = [];
  const d0 = new Date(`${day}T00:00:00Z`);
  for (let i = n - 1; i >= 0; i--) {
    if (unit === 'day') {
      const d = back(day, i);
      out.push({ from: d, to: d, label: short(d) });
    } else if (unit === 'week') {
      const mon = back(day, (d0.getUTCDay() + 6) % 7 + 7 * i);
      const end = back(mon, -6);
      out.push({ from: mon, to: end < day ? end : day, label: short(mon) });
    } else {
      const m = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() - i, 1));
      const last = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
      out.push({ from: m.toISOString().slice(0, 10), to: last < day ? last : day, label: `${MON[m.getUTCMonth()]} ${String(m.getUTCFullYear()).slice(2)}` });
    }
  }
  return out;
}

function AppGeneration({ rows, day, open }: { rows: DashApp[]; day: string; open: Open }) {
  const [g, setG] = useState<GenBy>('region');
  // Dashboard settings: the days, weeks or months the table shows; the days are also the page's window
  const st = useSettings();
  const D = st.genDays;
  const [unit, setUnit] = useState<GenUnit>('day');
  const days = useMemo(() => Array.from({ length: D }, (_, i) => back(day, D - 1 - i)), [day, D]);
  const cols = useMemo(() => genCols(day, unit, unit === 'day' ? D : unit === 'week' ? st.genWeeks : st.genMonths), [day, unit, D, st.genWeeks, st.genMonths]);
  const recent = useMemo(() => rows.filter((a) => a.received >= days[0] && a.received <= day), [rows, days, day]);
  const shownRows = useMemo(() => rows.filter((a) => a.received >= cols[0].from && a.received <= day), [rows, cols, day]);
  const groups = useMemo(() => {
    const l = by(shownRows, (a) => a[g]);
    return g === 'intake' ? l.sort((a, b) => intakesOf().indexOf(a.name) - intakesOf().indexOf(b.name)) : l.sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name));
  }, [shownRows, g]);
  const pg = usePaged(groups, [shownRows.length, g, unit], 10);
  const inCol = (l: DashApp[], c: GenCol) => l.filter((a) => a.received >= c.from && a.received <= c.to);
  const head = GEN_BY.find(([k]) => k === g)![1];
  const span = `${cols.length} ${unit}s`;
  const on = (l: DashApp[], d: string) => l.filter((a) => a.received === d);
  // the headline: today, 7 and 30 days, each on the period before; the daily average; RPs sending
  const today = on(rows, day);
  const lastWeekDay = on(rows, back(day, 7));
  const w = inRange(rows, back(day, 6), day);
  const wPrev = inRange(rows, back(day, 13), back(day, 7));
  const m = inRange(rows, back(day, 29), day);
  const mPrev = inRange(rows, back(day, 59), back(day, 30));
  const prev14 = inRange(rows, back(day, 2 * D - 1), back(day, D));
  const sending = by(recent, (a) => a.rp);
  const allRps = new Set(rows.map((a) => a.rp)).size;
  const busiest = days.reduce((b, d) => (on(recent, d).length > on(recent, b).length ? d : b), days[0]);
  // who sent the most in these 14 days, and who sent in the 14 before but not since
  const top = sending
    .map((r) => ({ ...r, source: mostOf(r.rows.map((a) => a.source)), before: prev14.filter((a) => a.rp === r.name) }))
    .sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name))
    .slice(0, 6);
  const quiet = by(prev14, (a) => a.rp)
    .filter((r) => !sending.some((x) => x.name === r.name))
    .map((r) => ({ ...r, source: mostOf(r.rows.map((a) => a.source)), last: rows.filter((a) => a.rp === r.name && a.received <= day).reduce((x, a) => (a.received > x ? a.received : x), '') }))
    .sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name));
  const csv = () =>
    downloadCsv(`applications-${span}-by-${g}.csv`.replace(/ /g, '-'), [
      [head, ...cols.map((c) => c.label), 'All'],
      ...groups.map((x) => [x.name, ...cols.map((c) => inCol(x.rows, c).length), x.rows.length]),
      ['Total', ...cols.map((c) => inCol(shownRows, c).length), shownRows.length],
    ]);
  const row = (name: string, l: DashApp[], total = false) => (
    <tr key={name} className={total ? 'dsa__total' : undefined}>
      <th scope="row">
        <span className="dov__uname">{name}</span>
      </th>
      {cols.map((c) => (
        <td key={c.from}>
          <N rows={inCol(l, c)} label={`${name}, ${c.label}`} title={`${name}, ${c.label}`} open={open} />
        </td>
      ))}
      <td className="dsa__all">
        <N rows={l} label={`${name}: all`} title={`${name}: all, ${span}`} open={open} />
      </td>
    </tr>
  );
  return (
    <>
      <Stats
        mod="5"
        open={open}
        items={[
          { k: 'today', label: `Today, ${short(day)}`, rows: today, line: <Change now={today.length} before={lastWeekDay.length} what="on a week ago" />, art: 'live', hue: 'blue' },
          { k: 'w', label: 'Last 7 days', rows: w, line: <Change now={w.length} before={wPrev.length} what="on the week before" />, art: 'send', hue: 'violet' },
          { k: 'm', label: 'Last 30 days', rows: m, line: <Change now={m.length} before={mPrev.length} what="on the 30 before" />, art: 'rise', hue: 'cyan' },
          { k: 'avg', label: `A day, over ${D} days`, rows: recent, n: (recent.length / D).toFixed(1), line: <>most on {short(busiest)}: <span className="num">{fmt(on(recent, busiest).length)}</span></>, art: 'span', hue: 'mint' },
          { k: 'rps', label: 'RPs sending', rows: recent, n: fmt(sending.length), line: <>of <span className="num">{fmt(allRps)}</span>, in {D} days</>, art: 'people', hue: 'green' },
        ]}
      />
      <div className="dsa__chart">
        <TimeBars id="dsa-gen" title="Applications generated" lead="By the date each was received. A bar opens its applications." items={rows} dateOf={(a) => a.received} what="applications" onOpen={open} end={day} />
      </div>
      <section className="card dov__unis dad__unis" aria-labelledby="dsa-14-h">
        <CardHead id="dsa-14-h" title={`The last ${span}`} lead={`Applications received each ${unit}, ${short(cols[0].from)} to ${short(day)}.`} csv={csv}>
          <Seg id="dsa-14-unit" label="By" opts={[['day', 'Day'], ['week', 'Week'], ['month', 'Month']]} value={unit} onChange={setUnit} />
          <Seg id="dsa-14-by" label="Group by" opts={GEN_BY} value={g} onChange={setG} />
        </CardHead>
        {shownRows.length ? (
          <>
            <div className="dad__scroll">
              <table className="dov__utab dsa__dtab" id="dsa-14-tab">
                <thead>
                  <tr>
                    <th scope="col">{head}</th>
                    {cols.map((c) => (
                      <th scope="col" key={c.from}>
                        {c.label}
                      </th>
                    ))}
                    <th scope="col">All</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((x) => row(x.name, x.rows))}
                  {row('Total', shownRows, true)}
                </tbody>
              </table>
            </div>
            <Pager pg={pg} what={g === 'intake' ? 'commencement months' : g === 'bdm' ? 'BDMs' : g === 'university' ? 'universities' : 'sales regions'} />
          </>
        ) : (
          <p className="dov__none">No applications came in during the last {span} with these filters.</p>
        )}
      </section>

      <div className="dsa__pair">
        <section className="card dov__unis dad__unis" aria-labelledby="dsa-top-h">
          <CardHead id="dsa-top-h" title="Sending the most" lead={`The last ${D} days, with the ${D} days before under each.`} />
          {top.length ? (
            <table className="dov__utab dsa__ltab" id="dsa-top-tab">
              <thead>
                <tr>
                  <th scope="col">RP</th>
                  <th scope="col">Last {D} days</th>
                </tr>
              </thead>
              <tbody>
                {top.map((r) => (
                  <tr key={r.name}>
                    <th scope="row">
                      <span className="dov__uname">
                        {r.name}
                        <span className="dov__sub">{r.source}</span>
                      </span>
                    </th>
                    <td>
                      <N rows={r.rows} label={`${r.name}: last ${D} days`} title={`${r.name}: last ${D} days`} open={open} />
                      <span className="dov__sub">
                        <span className="num">{fmt(r.before.length)}</span> the {D} days before
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="dov__none">No RP sent an application in these {D} days.</p>
          )}
        </section>
        <section className="card dov__unis dad__unis" aria-labelledby="dsa-quiet-h">
          <CardHead id="dsa-quiet-h" title="Gone quiet" lead={`Sent in the ${D} days before, but nothing in the last ${D}.`} />
          {quiet.length ? (
            <table className="dov__utab dsa__ltab" id="dsa-quiet-tab">
              <thead>
                <tr>
                  <th scope="col">RP</th>
                  <th scope="col">The {D} days before</th>
                </tr>
              </thead>
              <tbody>
                {quiet.slice(0, 6).map((r) => (
                  <tr key={r.name}>
                    <th scope="row">
                      <span className="dov__uname">
                        {r.name}
                        <span className="dov__sub">{r.source}</span>
                      </span>
                    </th>
                    <td>
                      <N rows={r.rows} label={`${r.name}: the ${D} days before`} title={`${r.name}: the ${D} days before`} open={open} />
                      <span className="dov__sub">last on {longDate(r.last)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="dov__none dsa__good">Every RP that sent in the {D} days before is still sending.</p>
          )}
        </section>
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- An RP's view */

function RpView({ rows, day, intakes, open, onApp }: { rows: DashApp[]; day: string; intakes: string[]; open: Open; onApp: (a: DashApp) => void }) {
  const { idleDays: IDLE } = useSettings();
  const rps = useMemo(() => by(rows, (a) => a.rp).sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name)), [rows]);
  const [pick, setPick] = useState('');
  const rp = rps.find((r) => r.name === pick) ?? rps[0];
  const mine = rp?.rows ?? [];
  const live = mine.filter((a) => !a.closed && a.step < 10);
  const off = mine.filter((a) => a.step >= 4);
  const dep = mine.filter((a) => a.step >= 7);
  const enr = mine.filter((a) => a.step === 10);
  const act = useMemo(() => mine.filter((a) => !a.closed && a.step < 10 && a.idle >= IDLE).sort((a, b) => b.idle - a.idle || a.id.localeCompare(b.id)), [mine, IDLE]);
  const pg = usePaged(act, [rp?.name, act.length], 10);
  // every RP together, to compare with
  const allOff = rows.filter((a) => a.step >= 4).length;
  const allDep = rows.filter((a) => a.step >= 7).length;
  const allEnr = rows.filter((a) => a.step === 10).length;
  const allLive = rows.filter((a) => !a.closed && a.step < 10);
  const allIdle = allLive.filter((a) => a.idle >= IDLE).length;
  const rate = (n: number, of: number) => (of ? (n / of) * 100 : 0);
  const versus = [
    { k: 'ao', label: 'Application → offer', mine: rate(off.length, mine.length), all: rate(allOff, rows.length), rows: off, higher: true },
    { k: 'od', label: 'Offer → deposit', mine: rate(dep.length, off.length), all: rate(allDep, allOff), rows: dep, higher: true },
    { k: 'de', label: 'Deposit → enrolment', mine: rate(enr.length, dep.length), all: rate(allEnr, allDep), rows: enr, higher: true },
    { k: 'idle', label: `Live, idle ${IDLE}+ days`, mine: rate(act.length, live.length), all: rate(allIdle, allLive.length), rows: act, higher: false },
  ];
  // where their live students are, stage by stage, and the universities they apply to most
  const stages = useMemo(() => {
    const l = mine.filter((a) => !a.closed && a.step < 10);
    const names = STAGE_ROWS;
    return names.map((n) => ({ name: n, rows: l.filter((a) => a.stage === n) })).filter((x) => x.rows.length);
  }, [mine]);
  const unis = useMemo(() => by(mine, (a) => a.university).map((u) => ({ ...u, dest: u.rows[0].destination, off: u.rows.filter((a) => a.step >= 4), dep: u.rows.filter((a) => a.step >= 7) })).sort((a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name)).slice(0, 6), [mine]);
  if (!rp) return <p className="card dov__none">No applications here with these filters.</p>;
  const tiles = [
    { k: 'apps', label: 'Applications', rows: mine, line: <><span className="num">{fmt(live.length)}</span> in progress</> },
    { k: 'off', label: 'Offers', rows: off, line: `${pct(off.length, mine.length)} of applications` },
    { k: 'dep', label: 'Deposits', rows: dep, line: `${pct(dep.length, off.length)} of offers` },
    { k: 'enr', label: 'Enrolled', rows: enr, line: `${pct(enr.length, dep.length)} of deposits` },
    { k: 'act', label: 'Needs action', rows: act, line: `idle ${IDLE}+ days` },
  ];
  const csv = () => downloadCsv(`${rp.name.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()}-needing-action.csv`, [['Application ID', 'Student', 'University', 'Destination', 'Stage', 'Status', 'Days idle'], ...act.map((a) => [a.id, a.student, a.university, a.destination, a.stage, a.status, a.idle])]);
  return (
    <>
      <div className="dsa__preview">
        <span className="dsa__plabel" id="dsa-rpv-l">
          Preview as RP
        </span>
        {/* Jovial, 15 Dec 15:15: searchable (type an RP's name) */}
        <div className="dsa-rpv__pick">
          <SearchPick id="dsa-rpv" label="Preview as RP" value={rp.name} options={rps.map((r) => ({ value: r.name, label: `${r.name} · ${fmt(r.rows.length)} applications` }))} onChange={(v) => v && setPick(v)} />
        </div>
      </div>
      <section className="card dov__unis dad__unis dsa__rpcard" aria-labelledby="dsa-rpv-h">
        <div>
          <h2 className="dov__h" id="dsa-rpv-h">
            {rp.name}
          </h2>
          <p className="dov__clead">
            {mostOf(mine.map((a) => a.source))} · BDM {mostOf(mine.map((a) => a.bdm))} · {intakes.length ? intakes.join(', ') : 'all intakes'}
          </p>
        </div>
        <ul className="dad__stats dad__stats--5 dsa__rptiles" aria-label={`${rp.name}: totals`}>
          {tiles.map((t) => (
            <li key={t.k}>
              <button type="button" className={`dad__ivtile is-${t.k}`} disabled={!t.rows.length} onClick={() => open(`${rp.name} · ${t.label}`, t.rows)}>
                <span className="dad__slabel">{t.label}</span>
                <span className="dad__sn num">{fmt(t.rows.length)}</span>
                <span className="dad__sline">{t.line}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="card dov__unis dad__unis" aria-labelledby="dsa-vs-h">
        <CardHead id="dsa-vs-h" title="Compared with every RP" lead="This RP’s rates, with every RP in the filters under each." />
        <ul className="dad__stats dad__stats--4 dsa__vs" aria-label="Compared with every RP">
          {versus.map((v) => {
            const d = v.mine - v.all;
            const good = Math.abs(d) < 0.05 ? 'flat' : (d > 0) === v.higher ? 'up' : 'down';
            return (
              <li key={v.k}>
                <button type="button" className={`dad__ivtile is-${v.k}`} disabled={!v.rows.length} onClick={() => open(`${rp.name} · ${v.label}`, v.rows)}>
                  <span className="dad__slabel">{v.label}</span>
                  <span className="dad__sn num">{v.mine.toFixed(1)}%</span>
                  <span className="dad__sline">
                    every RP <span className="num">{v.all.toFixed(1)}%</span>
                    <span className={`dsa__chg is-${good}`}>
                      {' · '}
                      {good === 'flat' ? 'level' : <span className="num">{`${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)} pts`}</span>}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="dsa__pair">
        <section className="card dov__unis dad__unis" aria-labelledby="dsa-stg-h">
          <CardHead id="dsa-stg-h" title="Where their live students are" lead={`Each stage, with how many are idle ${IDLE}+ days under it.`} />
          {stages.length ? (
            <table className="dov__utab dsa__ltab" id="dsa-stg-tab">
              <thead>
                <tr>
                  <th scope="col">Stage</th>
                  <th scope="col">Live</th>
                </tr>
              </thead>
              <tbody>
                {stages.map((x) => {
                  const idle = x.rows.filter((a) => a.idle >= IDLE);
                  return (
                    <tr key={x.name}>
                      <th scope="row">
                        <span className="dov__uname">{x.name}</span>
                      </th>
                      <td>
                        <N rows={x.rows} label={`${rp.name}: ${x.name}`} title={`${rp.name} · ${x.name}`} open={open} />
                        <span className="dov__sub">
                          {idle.length ? (
                            <button type="button" className="dad__sublink" onClick={() => open(`${rp.name} · ${x.name} · idle ${IDLE}+ days`, idle)}>
                              <span className="num">{fmt(idle.length)}</span> idle
                            </button>
                          ) : (
                            'none idle'
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="dov__none">No live students.</p>
          )}
        </section>
        <section className="card dov__unis dad__unis" aria-labelledby="dsa-uni-h">
          <CardHead id="dsa-uni-h" title="Universities they apply to most" lead="Applications, with offers and deposits." />
          <table className="dov__utab dsa__ltab dsa__ltab--3" id="dsa-uni-tab">
            <thead>
              <tr>
                <th scope="col">University</th>
                <th scope="col">Applications</th>
                <th scope="col">Offers</th>
                <th scope="col">Deposits</th>
              </tr>
            </thead>
            <tbody>
              {unis.map((u) => (
                <tr key={u.name}>
                  <th scope="row">
                    <span className="dov__uname">
                      {u.name}
                      <span className="dov__sub">{u.dest}</span>
                    </span>
                  </th>
                  <td>
                    <N rows={u.rows} label={`${rp.name}, ${u.name}: applications`} title={`${rp.name} · ${u.name}`} open={open} />
                  </td>
                  <td>
                    <N rows={u.off} label={`${rp.name}, ${u.name}: offers`} title={`${rp.name} · ${u.name} · Offers`} open={open} />
                  </td>
                  <td>
                    <N rows={u.dep} label={`${rp.name}, ${u.name}: deposits`} title={`${rp.name} · ${u.name} · Deposits`} open={open} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      <div className="dsa__chart">
        <TimeBars id="dsa-rpgen" title={`${rp.name}: applications`} lead="By the date each was received. A bar opens its applications." items={mine} dateOf={(a) => a.received} what="applications" onOpen={open} end={day} />
      </div>

      <section className="card dov__unis dad__unis" aria-labelledby="dsa-act-h">
        <CardHead id="dsa-act-h" title="Students needing action" lead={`No status change for ${IDLE}+ days, the longest first. An ID opens the application.`} csv={act.length ? csv : undefined} />
        {act.length ? (
          <>
            <div className="dad__scroll">
              <table className="dov__utab dsa__atab" id="dsa-act-tab">
                <thead>
                  <tr>
                    <th scope="col">Application</th>
                    <th scope="col">University</th>
                    <th scope="col">Destination</th>
                    <th scope="col">Stage</th>
                    <th scope="col">Days idle</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((a) => (
                    <tr key={a.id}>
                      <th scope="row">
                        <span className="dov__uname">
                          {a.student}
                          <span className="dov__sub">
                            <AppLink a={a} onOpen={onApp} />
                          </span>
                        </span>
                      </th>
                      <td>{a.university}</td>
                      <td>{a.destination}</td>
                      <td>
                        {a.stage}
                        <span className="dov__sub">{a.status}</span>
                      </td>
                      <td>
                        <span className={`num dad__days ${a.idle > 30 ? 'is-red' : a.idle > 10 ? 'is-amber' : ''}`}>{fmt(a.idle)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager pg={pg} what="students" />
          </>
        ) : (
          <p className="dov__none">Nobody waiting: every live application has moved in the last {IDLE} days.</p>
        )}
      </section>
    </>
  );
}

/**
 * GSP · Admin › Dashboards › Sales (Nesil, 4 Dec). The same filter card as Admissions: the filters, Count by and Data as
 * of under Advanced filters, All, Live or Closed, and Clear filters; then six sections as tabs. Sales tracker (each
 * regional manager with their BDMs, then each sales region, through the stages), RP tracker (activity cards and each RP's
 * performance), Potential to earn (an incentive per admission, earned, pipeline and trend) and Conversions (four rates and
 * a table grouped six ways), App generation (applications over time, then the last 14 days by region, BDM, university or
 * commencement month) and An RP's view (pick an RP: its totals and the students needing action) are built.
 */
export function DashSales() {
  const c = useCounted();
  const { base, day } = c;
  // Jovial, 14 Dec (late): only the tabs the role may see (Permission Roles › Dashboards)
  const tabs = shownTabs('sales', TABS);
  const [tab0, setTab] = useState<Tab>(tabs[0]?.key ?? 'sales');
  const tab = tabs.some((t) => t.key === tab0) ? tab0 : tabs[0]?.key ?? 'sales';
  const [list, setList] = useState<{ title: string; rows: DashApp[] } | null>(null);
  const [app, setApp] = useState<DashApp | null>(null);
  const open: Open = (title, rows) => setList({ title, rows });

  return (
    <div className="ipage dov dad dsa">
      <PageHead title="Sales" lead="How the recruitment partners are selling, converting and earning." />

      <CountedFilters c={c} id="dsa" />

      <RecordTabs id="dsa-tab" label="Sales sections" tabs={tabs} tab={tab} setTab={setTab} />
      <div id="dsa-tab-panel" role="tabpanel" aria-labelledby={`dsa-tab-${tab}`} className="dad__panel">
        {tab === 'sales' ? (
          <SalesTracker rows={base} open={open} />
        ) : tab === 'rps' ? (
          <RpTracker rows={base} day={day} open={open} />
        ) : tab === 'potential' ? (
          <Potential rows={base} apps={c.apps} day={day} open={open} />
        ) : tab === 'conversions' ? (
          <Conversions rows={base} open={open} />
        ) : tab === 'generation' ? (
          <AppGeneration rows={base} day={day} open={open} />
        ) : (
          <RpView rows={base} day={day} intakes={c.f.intakes} open={open} onApp={setApp} />
        )}
      </div>

      <ListSheet open={!!list} title={list?.title ?? ''} rows={list?.rows ?? []} onClose={() => setList(null)} />
      <AppSheet app={app} onClose={() => setApp(null)} />
    </div>
  );
}
