import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { SelectMenu } from '../../components/SelectMenu';
import { Sheet } from '../../components/Sheet';
import { PageHead, Pager, RecordTabs, downloadCsv, usePaged } from '../../institution/records/parts';
import { CLOSED as IP_CLOSED, EXECUTED, type InstitutionPartner } from '../../institution/data/records';
import { dashSource, type DashLine as Line, shownTabs, useOpenLines } from './source';
import { STAGE_ROWS, type DashApp } from './data';
import { STATUS } from '../../data/applications';
const STATUS_TEXT = { paid: STATUS.paid.text, acceptrec: STATUS.acceptrec.text, enrolled: STATUS.enrolled.text };
import { CountedFilters, useCounted } from './frame';
import { LinesSheet } from './Finance';
import { ListSheet, Seg, fmt, uniq } from './shared';
import { coverageOf, labelOf, quarterIn as quarterOf, targetOf, useTargets, versionFor, type Measure } from './targets';
import { useSettings } from './settings';
import {
  BY_QUARTER,

  monthsBefore,
  registeredRps,
  FYS,
  HAS_REVENUE,
  LEVELS,
  partnersOf,
  THIS_FY,
  TODAY_Q,
  dateMonth,
  enrolledOf,
  forecastOf,
  fyLabel,
  grantedOf,
  hasIntake,
  homeRegions,
  inPeriod,
  inProgress,
  intakeMonth,
  ipOf,
  isPriority,
  keyOf,
  monthsOf,
  quarterLabel,
  quarters,
  refusedOf,
  revenueOf,
  shortDay,
  stepConversion,
  students,
  weekOf,
  yearPeriod,
  type Level,
  type Period,
} from './leadership';

/**
 * Dashboards › Leadership (Nesil, 9 Dec; Jovial's design guide and the reference video, 9 Dec): the weekly exec read.
 * Are we on target, where is growth coming from, and is it profitable. Four tabs: the Leadership pack, Targets by
 * level, a Country report and the IP team. It counts by intake (course start) within the financial year picked, and
 * unique students rather than applications, unless a card says otherwise. The level and the sales region are dropdowns
 * (no tabs inside tabs, a REVIEW decision), and no table scrolls sideways: a monthly view shows one quarter's months.
 */

type Tab = 'pack' | 'targets' | 'country' | 'ip';
const TABS: { key: Tab; label: string }[] = [
  { key: 'pack', label: 'Leadership pack' },
  { key: 'targets', label: 'Targets by level' },
  { key: 'country', label: 'Country report' },
  { key: 'ip', label: 'IP team' },
];
type View = 'year' | 'q' | 'm';

const pc = (n: number, of: number) => `${Math.round((n / of) * 100)}%`;

/** A table cell: the number, what's under it, and what the CSV says. */
type Cell = { n: ReactNode; sub?: ReactNode; csv: string | number; muted?: boolean; met?: boolean };
type Col = { key: string; label: string; tip?: string };
const DASH: Cell = { n: '—', csv: '' };

export function DashLeadership() {
  const c = useCounted('intake');
  const { sample, base } = c;
  const ts = useTargets();
  const st = useSettings();
  // Jovial, 15 Dec: one conversion rule: the applications that finished in the last N months (Dashboard settings)
  const conv = useMemo(() => stepConversion(c.apps, st.forecastMonths, c.day), [c.apps, st.forecastMonths, c.day]);
  /** The priority IP share to aim at (Dashboard Settings). */
  const PRIORITY_TARGET = st.priorityShare;
  // Dashboard settings: direct commission line types, and the RP line types counted in RP cost of sales
  const DIRECT = useMemo(() => new Set(st.directTypes), [st.directTypes]);
  const RP_COST = useMemo(() => new Set(st.rpCostTypes), [st.rpCostTypes]);
  const home = useMemo(() => homeRegions(sample), [sample]);
  const { lines, value, startOf } = useMemo(() => {
    // 14 Dec: the platform's paid commission lines, in the AUD the commission pages show, by the course's start
    const all = dashSource().lines;
    return { lines: all.filter((l) => l.status === 'Paid'), value: (l: Line) => l.aud, startOf: (l: Line) => (l.start ? `${l.start}-01` : undefined) };
  }, []);

  // Jovial, 14 Dec (late): only the tabs the role may see (Permission Roles › Dashboards)
  const tabs = shownTabs('leadership', TABS);
  const [tab0, setTab] = useState<Tab>(tabs[0]?.key ?? 'pack');
  const tab = tabs.some((t) => t.key === tab0) ? tab0 : tabs[0]?.key ?? 'pack';
  const [fy, setFy] = useState(THIS_FY);
  const [view, setView] = useState<View>('q');
  // Targets by level opens on the year view (the video); the other tabs on quarters
  const [tview, setTview] = useState<View>('year');
  const [q, setQ] = useState(TODAY_Q);
  // '' compares each level with the version Targets has in use for it; a version picked here overrides every level
  const [ver, setVer] = useState('');
  const [sheet, setSheet] = useState<{ title: string; rows: DashApp[] } | null>(null);
  const [lineSheet, setLineSheet] = useState<{ title: string; lines: Line[] } | null>(null);
  const [ipSheet, setIpSheet] = useState<{ title: string; rows: InstitutionPartner[] } | null>(null);
  const open = (title: string, rows: DashApp[]) => setSheet({ title, rows });
  // 15 Dec (Jovial): an amount opens its lines on Commission lines; the pop-up only where the role has none
  const openLines = useOpenLines<Line>((title, l) => setLineSheet({ title, lines: l }));
  const vOf = (level: Level) => (ver && ts.versions.find((x) => x.id === ver)) || versionFor(ts, level);
  const T = {
    target: (level: Level, key: string, me: Measure, f: number, months: number[]) => targetOf(ts, vOf(level).id, level, key, me, f, months),
    quarterIn: (level: Level, key: string, me: Measure, f: number, month: number) => quarterOf(ts, vOf(level).id, level, key, me, f, month),
    coverage: (level: Level, keys: string[], f: number) => coverageOf(ts, vOf(level).id, level, keys, f),
  };

  // the year view is Targets by level's own; the other tabs read quarters or months
  const pview: View = tab === 'targets' ? tview : view === 'year' ? 'q' : view;
  const periods: Period[] = pview === 'm' ? [...monthsOf(fy, q), yearPeriod(fy)] : [...quarters(fy), yearPeriod(fy)];
  const cols: Col[] = periods.map((p) => ({ key: p.key, label: p.label, tip: p.tip }));
  const empty = (p: Period) => !hasIntake(sample, fy, p);
  const at = (apps: DashApp[], p: Period) => inPeriod(apps, fy, p);
  const when = (p: Period) => (p.year ? fyLabel(fy) : p.tip ? `${p.label} (${p.tip})` : p.label);

  /** A linked count: the number, opening the applications behind it. */
  const L = (n: number, rows: DashApp[], title: string, label?: string): ReactNode =>
    rows.length && n ? (
      <button type="button" className="dov__nlink num" aria-label={`${label ?? title}: ${fmt(n)}`} onClick={() => open(title, rows)}>
        {fmt(n)}
      </button>
    ) : (
      <span className="num">{fmt(n)}</span>
    );
  /** A share: numerator ÷ denominator, as a whole percent, with "5 of 9" under it. */
  const rate = (num: DashApp[], den: DashApp[], nN: number, dN: number, p: Period, title: string, opt: { progress?: boolean; met?: (r: number) => boolean } = {}): Cell => {
    if (empty(p) || !dN) return DASH;
    const prog = opt.progress && inProgress(fy, p);
    return {
      n: <span className="num">{pc(nN, dN)}</span>,
      sub: (
        <>
          {L(nN, num, `${title}: the counted`)} of {L(dN, den, `${title}: all`)}
          {prog && <span className="dle__prog"> · in progress</span>}
        </>
      ),
      csv: pc(nN, dN),
      muted: prog,
      met: opt.met?.((nN / dN) * 100),
    };
  };
  /** Actual / target, the share reached, and the forecast (or expected revenue) under it. */
  const tcell = (apps: DashApp[], measure: Measure, tgt: number | null, p: Period, title: string, quarterNote?: number | null, inQuarter = false): Cell => {
    if (empty(p) && tgt === null && !quarterNote) return DASH;
    if (measure === 'rev') {
      const r = revenueOf(apps, conv);
      const tg = tgt;
      return {
        n: (
          <>
            {L(Math.round(r.actual), enrolledOf(apps), `${title}: enrolled`)}
            {tg !== null ? <span className="num"> / {fmt(tg)}</span> : <span className="dle__none"> · No target</span>}
          </>
        ),
        sub: (
          <>
            {tg ? `${pc(r.actual, tg)} · ` : ''}+ <span className="num">{fmt(Math.round(r.expected))}</span> expected
          </>
        ),
        csv: `${Math.round(r.actual)}${tg !== null ? ` / ${tg}` : ''}`,
      };
    }
    const rows = measure === 'apps' ? apps : enrolledOf(apps);
    const n = students(rows);
    const fc = measure === 'enrol' ? Math.round(forecastOf(apps, conv)) : null;
    const under: ReactNode[] = [];
    if (tgt) under.push(pc(n, tgt));
    if (quarterNote) under.push(`${quarterLabel(fy, p.q!)} target ${fmt(quarterNote)}`);
    if (fc !== null && !(empty(p) && !n)) under.push(`Forecast ${fmt(fc)}`);
    return {
      n: (
        <>
          {L(n, rows, title)}
          {tgt !== null ? <span className="num"> / {fmt(tgt)}</span> : !quarterNote && !inQuarter && <span className="dle__none"> · No target</span>}
        </>
      ),
      sub: under.length ? under.join(' · ') : undefined,
      csv: `${n}${tgt !== null ? ` / ${tgt}` : ''}`,
    };
  };

  const regions = useMemo(() => uniq(sample.map((a) => a.region)), [sample]);
  const dests = useMemo(() => uniq(sample.map((a) => a.destination)), [sample]);
  const bdms = useMemo(() => uniq(sample.map((a) => a.bdm)), [sample]);
  const by = <K extends string>(apps: DashApp[], key: (a: DashApp) => K, k: K) => apps.filter((a) => key(a) === k);

  /* ---------- The Leadership pack ---------- */
  const pack = () => {
    const tables: TableProps[] = [];
    tables.push({
      id: 'dle-priority',
      title: 'Priority IP share by sales region',
      lead: `Applications to a university that lists the student’s country as a priority country (its Territory), of all applications. Target ${PRIORITY_TARGET}% (Dashboard Settings): at or above it reads bold.`,
      head: 'Sales region',
      cols,
      rows: regions.map((r) => ({
        name: r,
        cells: periods.map((p) => {
          const all = at(by(base, (a) => a.region, r), p);
          const pri = all.filter(isPriority);
          return rate(pri, all, pri.length, all.length, p, `${r}, ${when(p)}: priority`, { met: (x) => x >= PRIORITY_TARGET });
        }),
      })),
    });
    tables.push({
      id: 'dle-diversity',
      title: 'Destination diversity',
      lead: 'Applications to each destination, and its share of the period’s applications.',
      head: 'Destination',
      cols,
      rows: dests.map((d) => ({
        name: d,
        cells: periods.map((p) => {
          if (empty(p)) return DASH;
          const all = at(base, p);
          const mine = all.filter((a) => a.destination === d);
          return { n: L(mine.length, mine, `${d}, ${when(p)}`), sub: all.length ? `${pc(mine.length, all.length)} of the period` : undefined, csv: mine.length };
        }),
      })),
    });
    tables.push({
      id: 'dle-desttargets',
      title: 'Destination targets',
      lead: `Enrolments (unique students) against ${vOf('destination').name} at Destination level: actual / target, the share reached and the forecast under it.`,
      head: 'Destination',
      cols,
      rows: dests.map((d) => ({
        name: d,
        cells: periods.map((p) => tcell(at(by(base, (a) => a.destination, d), p), 'enrol', T.target('destination', d, 'enrol', fy, p.months), p, `${d}, ${when(p)}: enrolled`)),
      })),
    });
    // RP cost of sales: Finance's paid lines by the course's start: the RP cost of sales types (Dashboard settings) ÷
    // the direct commission universities paid GSP
    const lineRegions = uniq(lines.map((l) => l.region));
    const linesIn = (p: Period, region: string) =>
      lines.filter((l) => {
        const s = startOf(l);
        if (!s || l.region !== region || !(l.side === 'uni' ? DIRECT : RP_COST).has(l.type)) return false;
        const fm = dateMonth(s);
        return fm.fy === fy && p.months.includes(fm.i);
      });
    tables.push({
      id: 'dle-rpcost',
      title: 'RP cost of sales % by sales region',
      lead: `What GSP paid RPs (${st.rpCostTypes.join(', ').toLowerCase()}) ÷ what universities paid GSP in direct commission (${st.directTypes.join(', ').toLowerCase()}), for courses starting in the period, paid lines only (AUD). From Finance’s lines to today, so the filters and Data as of don’t apply.`,
      head: 'Sales region',
      cols,
      rows: lineRegions.map((r) => ({
        name: r,
        cells: periods.map((p) => {
          const ls = linesIn(p, r);
          const gsp = ls.filter((l) => l.side === 'uni');
          const rp = ls.filter((l) => l.side === 'rp');
          const g = gsp.reduce((t, l) => t + value(l), 0);
          const k = rp.reduce((t, l) => t + value(l), 0);
          if (!g) return DASH;
          const prog = inProgress(fy, p);
          return {
            n: <span className="num">{pc(k, g)}</span>,
            sub: (
              <>
                <LinkLines n={k} lines={rp} title={`${r}, ${when(p)}: paid to RPs`} open={openLines} /> of <LinkLines n={g} lines={gsp} title={`${r}, ${when(p)}: paid to GSP`} open={openLines} />
                {prog && <span className="dle__prog"> · in progress</span>}
              </>
            ),
            csv: pc(k, g),
            muted: prog,
          };
        }),
      })),
    });
    tables.push({
      id: 'dle-conv',
      title: 'App to enrolment conversion by sales region',
      lead: 'Unique students enrolled ÷ unique students who applied. A period whose courses haven’t all started reads muted, in progress.',
      head: 'Sales region',
      cols,
      rows: regions.map((r) => ({
        name: r,
        cells: periods.map((p) => {
          const all = at(by(base, (a) => a.region, r), p);
          const en = enrolledOf(all);
          return rate(en, all, students(en), students(all), p, `${r}, ${when(p)}: enrolled`, { progress: true });
        }),
      })),
    });
    tables.push({
      id: 'dle-bdm',
      title: 'BDM performance',
      lead: 'Unique students who applied, by application BDM; under it, those enrolled and the conversion. Targets against actuals are in Targets by level › BDM.',
      head: 'Application BDM',
      cols,
      paged: true,
      rows: bdms.map((b) => ({
        name: b,
        cells: periods.map((p) => {
          if (empty(p)) return DASH;
          const all = at(by(base, (a) => a.bdm, b), p);
          const en = enrolledOf(all);
          const s = students(all);
          return {
            n: L(s, all, `${b}, ${when(p)}: applied`),
            sub: s ? (
              <>
                {L(students(en), en, `${b}, ${when(p)}: enrolled`)} enrolled · {pc(students(en), s)}
              </>
            ) : undefined,
            csv: `${s} applied, ${students(en)} enrolled`,
          };
        }),
      })),
    });
    tables.push({
      id: 'dle-visa',
      title: 'Visa pass rate by sales region',
      lead: 'Visas granted ÷ (granted + refused). Applications still waiting on a decision aren’t counted.',
      head: 'Sales region',
      cols,
      rows: regions.map((r) => ({
        name: r,
        cells: periods.map((p) => {
          const all = at(by(base, (a) => a.region, r), p);
          const g = grantedOf(all);
          const decided = [...g, ...refusedOf(all)];
          return rate(g, decided, g.length, decided.length, p, `${r}, ${when(p)}: visas granted`, { progress: true });
        }),
      })),
    });
    tables.push({
      id: 'dle-perstudent',
      title: 'Applications per student',
      lead: 'Applications ÷ unique students, by sales region.',
      head: 'Sales region',
      cols,
      rows: regions.map((r) => ({
        name: r,
        cells: periods.map((p) => {
          const all = at(by(base, (a) => a.region, r), p);
          const s = students(all);
          if (empty(p) || !s) return DASH;
          return {
            n: <span className="num">{(all.length / s).toFixed(2)}</span>,
            sub: (
              <>
                {L(all.length, all, `${r}, ${when(p)}: applications`)} for <span className="num">{fmt(s)}</span> {s === 1 ? 'student' : 'students'}
              </>
            ),
            csv: (all.length / s).toFixed(2),
          };
        }),
      })),
    });
    // Active RPs: not by period; the last N months to Data as of (Dashboard Settings)
    const am = st.activeMonths;
    const yearAgo = monthsBefore(c.day, am);
    const recent = base.filter((a) => a.received > yearAgo && a.received <= c.day);
    const rpCols: Col[] = [
      { key: 'reg', label: 'Registered RPs', tip: `RP status ${st.registeredStatuses.join(' or ')}` },
      { key: 'act', label: 'Active', tip: `Sent an application in the last ${am} months` },
      { key: 'enr', label: 'With enrolments' },
    ];
    // Jovial, 15 Dec: registered = the RP record's status is in the setting's list; active = sent an application in
    // the setting's months (the dormant rule uses the same months)
    const registered = registeredRps(st.registeredStatuses, home);
    const rpRows = regions.map((r) => {
      const reg = registered.filter((x) => x.region === r).map((x) => x.name);
      const act = reg.filter((rp) => recent.some((a) => a.rp === rp));
      const actApps = recent.filter((a) => act.includes(a.rp));
      const withEn = act.filter((rp) => base.some((a) => a.rp === rp && a.step === 10));
      const enApps = base.filter((a) => withEn.includes(a.rp) && a.step === 10);
      return {
        name: r,
        cells: [
          { n: <span className="num">{fmt(reg.length)}</span>, sub: `${fmt(reg.length - act.length)} quiet`, csv: reg.length },
          { n: L(act.length, actApps, `${r}: active RPs’ applications, the last ${am} months`), sub: reg.length ? `${pc(act.length, reg.length)} of registered` : undefined, csv: act.length },
          { n: L(withEn.length, enApps, `${r}: enrolments from active RPs`), sub: act.length ? `${pc(withEn.length, act.length)} of active` : undefined, csv: withEn.length },
        ] as Cell[],
      };
    });
    return (
      <>
        {tables.map((t) => (
          <PTable key={t.id} {...t} />
        ))}
        <PTable id="dle-activerps" title="Active RPs per region" lead={`RPs registered in each region (RP status ${st.registeredStatuses.join(' or ')}; the region where most of their students are from), those that sent an application in the last ${st.activeMonths} months, and those with enrolments (Dashboard settings).`} head="Sales region" cols={rpCols} rows={rpRows} />
      </>
    );
  };

  /* ---------- Targets by level ---------- */
  const [level, setLevel] = useState<Level>('company');
  const [measure, setMeasure] = useState<Measure>('apps');
  const lv = LEVELS.find((l) => l.key === level)!;
  const hasRev = HAS_REVENUE.includes(level);
  const m: Measure = measure === 'rev' && !hasRev ? 'apps' : measure;
  const targets = () => {
    const keys = uniq(sample.map((a) => keyOf(level, a)));
    const year = yearPeriod(fy);
    const covered = T.coverage(level, keys, fy);
    const v = vOf(level);
    const sorted = keys
      .map((k) => ({ k, t: T.target(level, k, 'apps', fy, year.months) ?? -1, n: students(at(by(base, (a) => keyOf(level, a), k), year)) }))
      .sort((a, b) => b.t - a.t || b.n - a.n || a.k.localeCompare(b.k))
      .map((x) => x.k);
    const ycols: Col[] = [
      { key: 'apps', label: 'Applications' },
      { key: 'enrol', label: 'Enrolments' },
      ...(hasRev ? [{ key: 'rev', label: 'Revenue (AUD)' }] : []),
    ];
    const measures: Measure[] = hasRev ? ['apps', 'enrol', 'rev'] : ['apps', 'enrol'];
    const tgtOf = (k: string, me: Measure, p: Period) => {
      // a quarter level's month shows no target of its own: the quarter's is under its first month
      if (BY_QUARTER.includes(level) && pview === 'm' && !p.year) return null;
      return T.target(level, k, me, fy, p.months);
    };
    const rows =
      pview === 'year'
        ? sorted.map((k) => ({ name: k, cells: measures.map((me) => tcell(at(by(base, (a) => keyOf(level, a), k), year), me, T.target(level, k, me, fy, year.months), year, `${k}, ${fyLabel(fy)}: ${me === 'apps' ? 'applied' : 'enrolled'}`)) }))
        : sorted.map((k) => ({
            name: k,
            cells: periods.map((p) => {
              const byQ = BY_QUARTER.includes(level) && pview === 'm' && !p.year;
              const qn = byQ ? T.quarterIn(level, k, m, fy, p.months[0]) : null;
              return tcell(at(by(base, (a) => keyOf(level, a), k), p), m, tgtOf(k, m, p), p, `${k}, ${when(p)}: ${m === 'apps' ? 'applied' : 'enrolled'}`, qn, byQ);
            }),
          }));
    return (
      <PTable
        id="dle-targets"
        title={`${lv.label} targets, ${fyLabel(fy)}`}
        lead={`${fmt(covered)} of ${fmt(keys.length)} with a target in ${v.name}. Unique students by course start (a deferral counts once): actual / target, the share reached and the enrolment forecast under it.${hasRev ? ` Revenue in AUD at ${v.name}’s plan rates, enrolled students counted as invoiced, with what’s expected from the live ones.` : ''}${BY_QUARTER.includes(level) ? ' Set by the quarter: a monthly view shows it under the quarter’s first month.' : ''}`}
        head={lv.head}
        cols={pview === 'year' ? ycols : cols}
        rows={rows}
        paged
        tools={
          <>
            <div className="dle__dd dle__dd--level">
              <SelectMenu id="dle-level" label="Level" value={level} options={LEVELS.map((l) => ({ value: l.key, label: l.label }))} onChange={(x) => setLevel(x as Level)} />
            </div>
            {pview !== 'year' && (
              <Seg
                id="dle-measure"
                label="Measure"
                value={m}
                onChange={setMeasure}
                opts={[['apps', 'Applications'] as [Measure, string], ['enrol', 'Enrolments'] as [Measure, string], ...(hasRev ? [['rev', 'Revenue'] as [Measure, string]] : [])]}
              />
            )}
          </>
        }
      />
    );
  };

  /* ---------- Country report ---------- */
  // 14 Dec: the platform's first sales region with applications
  const [region, setRegion] = useState(() => uniq(sample.map((a) => a.region))[0] ?? '');
  const projections = ts.versions.filter((x) => x.projection && x.status === 'Published');
  const [proj, setProj] = useState<string>('');
  const projV = projections.find((x) => x.id === proj) ?? projections.find((x) => x.region === region);
  const [weeks, setWeeks] = useState(String(st.countryWeeks));
  const country = () => {
    const mine = base.filter((a) => a.region === region);
    const genRows = [
      { name: 'Unique applications vs target', cells: periods.map((p) => tcell(at(mine, p), 'apps', T.target('region', region, 'apps', fy, p.months), p, `${region}, ${when(p)}: applied`)) },
      { name: 'Enrolments vs target', cells: periods.map((p) => tcell(at(mine, p), 'enrol', T.target('region', region, 'enrol', fy, p.months), p, `${region}, ${when(p)}: enrolled`)) },
      {
        name: 'Actual conversion',
        cells: periods.map((p) => {
          const all = at(mine, p);
          const en = enrolledOf(all);
          return rate(en, all, students(en), students(all), p, `${region}, ${when(p)}: enrolled`, { progress: true });
        }),
      },
    ];
    // the last N weeks, to the week of Data as of, by the week each came in
    const n = Number(weeks);
    const last = weekOf(c.day);
    const wk = Array.from({ length: n }, (_, i) => new Date(Date.parse(`${last}T00:00:00Z`) - (n - 1 - i) * 7 * 864e5).toISOString().slice(0, 10));
    const inWk = mine.filter((a) => weekOf(a.received) >= wk[0]);
    const wkBdms = uniq(inWk.map((a) => a.bdm));
    const weekRows = wkBdms.map((b) => ({
      name: b,
      cells: wk.map((w) => {
        const r = inWk.filter((a) => a.bdm === b && weekOf(a.received) === w);
        return { n: L(r.length, r, `${b}, week of ${shortDay(w)}`), csv: r.length } as Cell;
      }),
    }));
    // this quarter and the next, by course start
    const qs = [0, 1].map((k) => {
      const qq = TODAY_Q + k;
      return { fy: THIS_FY + Math.floor(qq / 4), q: qq % 4 };
    });
    // Quarterly gross profit by course start: paid lines for the sales region (15 Dec: a line's region is its sales
    // region, so it's compared with the region picked, not with a country)
    const gpRows = [...quarters(fy), yearPeriod(fy)].map((p) => {
      const ls = lines.filter((l) => {
        const s = startOf(l);
        if (!s || l.region !== region) return false;
        const fm = dateMonth(s);
        return fm.fy === fy && p.months.includes(fm.i);
      });
      const direct = ls.filter((l) => l.side === 'uni' && DIRECT.has(l.type));
      const bonus = ls.filter((l) => l.side === 'uni' && !DIRECT.has(l.type));
      const rp = ls.filter((l) => l.side === 'rp' && RP_COST.has(l.type));
      const sum = (x: Line[]) => x.reduce((t, l) => t + value(l), 0);
      const rev = sum(direct) + sum(bonus);
      const gp = rev - sum(rp);
      const money = (x: Line[], what: string): Cell => ({ n: <LinkLines n={sum(x)} lines={x} title={`${region}, ${when(p)}: ${what}`} open={openLines} />, csv: Math.round(sum(x)) });
      return {
        name: p.year ? fyLabel(fy) : p.label,
        cells: ls.length
          ? [money(direct, 'direct commission'), money(bonus, 'bonus and additional'), money(rp, 'RP commission'), { n: <span className="num">{fmt(Math.round(gp))}</span>, sub: rev ? `${pc(gp, rev)} margin` : undefined, csv: Math.round(gp) }]
          : [DASH, DASH, DASH, DASH],
      };
    });
    return (
      <>
        <div className="dle__sub" role="group" aria-label="Country report">
          <span className="dov__k" id="dle-region-k">
            Sales region
          </span>
          <div className="dle__dd dle__dd--region">
            <SelectMenu id="dle-region" label="Sales region" value={region} options={regions.map((r) => ({ value: r, label: r }))} onChange={(x) => { setRegion(x); setProj(''); }} />
          </div>
        </div>
        <PTable id="dle-gen" title="App generation by intake" lead={`Targets: ${vOf('region').name} at Sales region level. Unique students by course start: actual / target, the share reached; the enrolment forecast under it.`} head={region} cols={cols} rows={genRows} />
        <PTable
          id="dle-weeks"
          title={`App generation, the last ${n} weeks`}
          lead="Applications by application BDM, by the week each came in (weeks from Monday)."
          head="Application BDM"
          cols={wk.map((w) => ({ key: w, label: shortDay(w) }))}
          rows={weekRows}
          compact
          empty={`No applications from ${region} in the last ${n} weeks.`}
          tools={
            <div className="dle__dd dle__dd--weeks">
              <SelectMenu id="dle-weeks-n" label="Weeks" value={weeks} options={[...new Set(['4', '8', '12', String(st.countryWeeks)])].sort((a, b) => Number(a) - Number(b)).map((x) => ({ value: x, label: `Last ${x} weeks` }))} onChange={setWeeks} />
            </div>
          }
        />
        <div className="dle__sub" role="group" aria-label="Country manager’s projection">
          <span className="dov__k" id="dle-proj-k">
            Country manager’s projection from
          </span>
          <div className="dle__dd dle__dd--proj">
            <SelectMenu id="dle-proj" label="Country manager’s projection" value={projV?.id ?? ''} placeholder={`No projection for ${region}`} options={projections.map((x) => ({ value: x.id, label: x.name }))} onChange={setProj} />
          </div>
        </div>
        <div className="dle__fcs">
          {qs.map(({ fy: f, q: qq }) => (
            <Forecast key={`${f}-${qq}`} apps={mine} fy={f} q={qq} conv={conv} learnMonths={st.forecastMonths} proj={projV ? targetOf(ts, projV.id, 'region', projV.region ?? region, 'enrol', f, [qq * 3, qq * 3 + 1, qq * 3 + 2]) : null} projName={projV?.name} open={open} region={region} />
          ))}
        </div>
        <PTable
          id="dle-gp"
          title="Quarterly gross profit"
          lead={`By course start, paid lines only, in AUD: what universities paid GSP (direct, then bonus and additional), what GSP paid RPs, and what’s left. From Finance’s lines for ${region} to today, so the filters and Data as of don’t apply.`}
          head="Course start"
          cols={[
            { key: 'd', label: 'Direct commission' },
            { key: 'b', label: 'Bonus and additional' },
            { key: 'r', label: 'RP commission' },
            { key: 'g', label: 'Gross profit' },
          ]}
          rows={gpRows}
        />
      </>
    );
  };

  /* ---------- IP team ---------- */
  const ipView = () => {
    const year = yearPeriod(fy);
    const apps = at(base, year);
    const ips = uniq(apps.map((a) => ipOf(a.university)));
    const groups: { key: string; label: string; tip: string; f: (a: DashApp) => boolean }[] = [
      { key: 'pre', label: 'Before submission', tip: `${STAGE_ROWS[0]} or ${STAGE_ROWS[1]}`, f: (a) => !a.closed && a.step <= 2 },
      { key: 'uni', label: 'With the university', tip: STAGE_ROWS[2], f: (a) => !a.closed && a.step === 3 },
      { key: 'offer', label: 'Offer', tip: `${STAGE_ROWS[3]}, conditional or unconditional, or ${STAGE_ROWS[4]}`, f: (a) => !a.closed && a.step >= 4 && a.step <= 6 },
      { key: 'dep', label: 'Deposit to visa', tip: `${STATUS_TEXT.paid}, ${STATUS_TEXT.acceptrec} or the ${STAGE_ROWS[7]} stage`, f: (a) => !a.closed && a.step >= 7 && a.step <= 9 },
      { key: 'en', label: 'Enrolled', tip: STATUS_TEXT.enrolled, f: (a) => a.step === 10 },
      { key: 'cl', label: 'Closed', tip: 'Closed at any stage', f: (a) => !!a.closed },
    ];
    const ipRows = ips
      .map((ip) => {
        const mine = apps.filter((a) => ipOf(a.university) === ip);
        return { ip, mine };
      })
      .sort((a, b) => b.mine.length - a.mine.length || a.ip.localeCompare(b.ip))
      .map(({ ip, mine }) => ({
        name: ip,
        cells: [{ n: L(mine.length, mine, `${ip}: applications, ${fyLabel(fy)}`), csv: mine.length } as Cell, ...groups.map((g) => {
          const r = mine.filter(g.f);
          return { n: L(r.length, r, `${ip}: ${g.label.toLowerCase()}`), sub: mine.length && r.length ? pc(r.length, mine.length) : undefined, csv: r.length } as Cell;
        })],
      }));
    // IPs per IP team member, by the partner record's status (its relationship manager on the IP team's record), and
    // the applications that came through that member's partners (15 Dec)
    const partners = partnersOf();
    const team = uniq(partners.map((p) => p.rm).filter(Boolean));
    const st: { key: string; label: string; f: (p: InstitutionPartner) => boolean }[] = [
      { key: 'ex', label: EXECUTED, f: (p) => p.status === EXECUTED },
      { key: 'dis', label: 'In discussion', f: (p) => p.status !== EXECUTED && !(IP_CLOSED as readonly string[]).includes(p.status) },
      { key: 'cl', label: 'Closed', f: (p) => (IP_CLOSED as readonly string[]).includes(p.status) },
    ];
    const teamRows = team.map((t) => {
      const mine = partners.filter((p) => p.rm === t);
      const ids = new Set(mine.map((p) => p.id));
      const theirApps = apps.filter((a) => ids.has(dashSource().ipRecordOf(a.university)?.id ?? ''));
      const P = (r: InstitutionPartner[], what: string): ReactNode =>
        r.length ? (
          <button type="button" className="dov__nlink num" onClick={() => setIpSheet({ title: `${t}: ${what}`, rows: r })}>
            {fmt(r.length)}
          </button>
        ) : (
          <span className="num">0</span>
        );
      return {
        name: t,
        cells: [...st.map((s) => ({ n: P(mine.filter(s.f), s.label.toLowerCase()), csv: mine.filter(s.f).length }) as Cell), { n: P(mine, 'all partners'), csv: mine.length } as Cell, { n: L(theirApps.length, theirApps, `${t}: applications through their partners, ${fyLabel(fy)}`), csv: theirApps.length } as Cell],
      };
    });
    return (
      <>
        <PTable
          id="dle-ipapps"
          title="Applications per IP, by where they are"
          lead={`Applications whose course starts in ${fyLabel(fy)}, by institution partner. An open application counts at the furthest stage it has reached; the share of the IP’s applications is under each.`}
          head="Institution partner"
          cols={[{ key: 'all', label: 'Applications' }, ...groups.map((g) => ({ key: g.key, label: g.label, tip: g.tip }))]}
          rows={ipRows}
          paged
          empty={`No applications start in ${fyLabel(fy)} with these filters.`}
        />
        <PTable
          id="dle-ipteam"
          title="IPs per IP team member, by status"
          lead={`From each institution partner’s record: its relationship manager and status (the filters and the year don’t apply), and the applications through those partners whose course starts in ${fyLabel(fy)}, with these filters.`}
          head="IP team member"
          cols={[...st.map((s) => ({ key: s.key, label: s.label })), { key: 'all', label: 'All' }, { key: 'apps', label: 'Applications' }]}
          rows={teamRows}
          empty="No institution partners have a relationship manager yet."
        />
      </>
    );
  };

  return (
    <div className="ipage dov dad dle">
      <PageHead title="Leadership" lead="The Leadership pack, targets by level, a country’s report and the IP team’s views, by course start." />
      <CountedFilters c={c} id="dle" />
      <div className="dle__bar">
        <RecordTabs id="dle-tab" label="Leadership sections" tabs={tabs} tab={tab} setTab={setTab} />
        <div className="dle__tools" role="group" aria-label="Year, periods and targets">
          <div className="dle__dd dle__dd--fy">
            <SelectMenu id="dle-fy" label="Financial year" value={String(fy)} options={FYS.map((y) => ({ value: String(y), label: `${fyLabel(y)}${y === THIS_FY ? ' · this year' : ''}` }))} onChange={(x) => setFy(Number(x))} />
          </div>
          {tab !== 'ip' && (
            <Seg
              id="dle-view"
              label="Periods"
              value={pview}
              onChange={tab === 'targets' ? setTview : setView}
              opts={[...(tab === 'targets' ? [['year', 'Year'] as [View, string]] : []), ['q', 'Quarterly'], ['m', 'Monthly']]}
            />
          )}
          {tab !== 'ip' && pview === 'm' && (
            <div className="dle__dd dle__dd--q">
              <SelectMenu id="dle-q" label="Quarter" value={String(q)} options={[0, 1, 2, 3].map((x) => ({ value: String(x), label: quarterLabel(fy, x) }))} onChange={(x) => setQ(Number(x))} />
            </div>
          )}
          {(tab === 'pack' || tab === 'targets' || tab === 'country') && (
            <div className="dle__ver">
              <span className="dov__k" id="dle-ver-k">
                Targets
              </span>
              <div className="dle__dd dle__dd--ver">
                <SelectMenu
                  id="dle-ver"
                  label="Targets"
                  value={ver}
                  options={[{ value: '', label: 'Targets in use' }, ...ts.versions.filter((x) => !x.projection).map((x) => ({ value: x.id, label: labelOf(ts, x) }))]}
                  onChange={setVer}
                />
              </div>
              <span className="dle__note">{ver ? 'Picked here: overrides Targets in use' : 'Each level’s version, set in Dashboards › Targets'}</span>
            </div>
          )}
        </div>
      </div>
      <div id="dle-tab-panel" role="tabpanel" aria-labelledby={`dle-tab-${tab}`} className="dad__panel dle__panel">
        {tab === 'pack' ? pack() : tab === 'targets' ? targets() : tab === 'country' ? country() : ipView()}
      </div>
      <ListSheet open={!!sheet} title={sheet?.title ?? ''} rows={sheet?.rows ?? []} students={sheet ? students(sheet.rows) : undefined} onClose={() => setSheet(null)} />
      <LinesSheet open={!!lineSheet} title={lineSheet?.title ?? ''} lines={lineSheet?.lines ?? []} value={value} onClose={() => setLineSheet(null)} />
      <PartnersSheet open={!!ipSheet} title={ipSheet?.title ?? ''} rows={ipSheet?.rows ?? []} onClose={() => setIpSheet(null)} />
    </div>
  );
}

type TableProps = {
  id: string;
  title: string;
  lead: string;
  head: string;
  cols: Col[];
  rows: { name: string; cells: Cell[] }[];
  paged?: boolean;
  compact?: boolean;
  empty?: string;
  tools?: ReactNode;
};
/** A Leadership card: a table with a row per region (or destination, BDM…) and a column per period, with its CSV. */
function PTable({ id, title, lead, head, cols, rows, paged, compact, empty, tools }: TableProps) {
  const pg = usePaged(rows, [title, rows.length, cols.map((c) => c.key).join()], paged ? 10 : 1000);
  const csv = () => downloadCsv(`${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`, [[head, ...cols.map((c) => c.label)], ...rows.map((r) => [r.name, ...r.cells.map((x) => x.csv)])]);
  return (
    <section className="card dov__unis dad__unis dle__card" aria-labelledby={`${id}-h`} id={id}>
      <div className="dov__uhead">
        <div>
          <h2 className="dov__h" id={`${id}-h`}>
            {title}
          </h2>
          <p className="dov__clead">{lead}</p>
        </div>
        <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} onClick={csv} disabled={!rows.length}>
          Download CSV
        </Button>
      </div>
      {tools && <div className="dle__cardtools">{tools}</div>}
      {rows.length ? (
        <>
          <table className={`dov__utab dle__tab${compact ? ' dle__tab--compact' : ''}`} id={`${id}-t`}>
            <thead>
              <tr>
                <th scope="col">{head}</th>
                {cols.map((c) => (
                  <th scope="col" key={c.key}>
                    {c.tip ? (
                      <span className="dle__ph" title={c.tip}>
                        {c.label}
                        <span className="vh"> ({c.tip})</span>
                      </span>
                    ) : (
                      c.label
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pg.rows.map((r) => (
                <tr key={r.name}>
                  <th scope="row">
                    <span className="dov__uname">{r.name}</span>
                  </th>
                  {r.cells.map((x, i) => (
                    <td key={cols[i]?.key ?? i} className={`${x.muted ? 'is-muted' : ''}${x.met ? ' is-met' : ''}`}>
                      <span className="dle__n">{x.n}</span>
                      {x.sub && <span className="dov__sub">{x.sub}</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {paged && <Pager pg={pg} what="rows" />}
        </>
      ) : (
        <p className="dov__none">{empty ?? 'Nothing to count with these filters.'}</p>
      )}
    </section>
  );
}

/** A money amount (AUD) that opens Finance's lines behind it. */
function LinkLines({ n, lines, title, open }: { n: number; lines: Line[]; title: string; open: (t: string, l: Line[]) => void }) {
  return lines.length ? (
    <button type="button" className="dov__nlink num" onClick={() => open(title, lines)}>
      {fmt(Math.round(n))}
    </button>
  ) : (
    <span className="num">0</span>
  );
}

/** A quarter's forecast: live applications starting in it, at their furthest stage, by month; each stage's conversion; expected enrolments, beside the country manager's projection. */
function Forecast({ apps, fy, q, conv, learnMonths, proj, projName, open, region }: { apps: DashApp[]; fy: number; q: number; conv: number[]; learnMonths: number; proj: number | null; projName?: string; open: (t: string, r: DashApp[]) => void; region: string }) {
  const months = monthsOf(fy, q);
  const live = apps.filter((a) => !a.closed && a.step < 10 && intakeMonth(a.intake).fy === fy && Math.floor(intakeMonth(a.intake).i / 3) === q);
  const stages = STAGE_ROWS;
  const label = `${quarterLabel(fy, q)} forecast`;
  const exp = (r: DashApp[]) => r.reduce((t, a) => t + conv[a.step], 0);
  const total = exp(live);
  const N = (r: DashApp[], t: string) =>
    r.length ? (
      <button type="button" className="dov__nlink num" aria-label={`${t}: ${fmt(r.length)}`} onClick={() => open(t, r)}>
        {fmt(r.length)}
      </button>
    ) : (
      <span className="num">0</span>
    );
  const rowsOf = stages.map((s) => ({ s, r: live.filter((a) => a.stage === s) }));
  const csv = () =>
    downloadCsv(`${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${region.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`, [
      ['Stage', ...months.map((m) => m.label), 'Conversion to enrolment', 'Expected enrolments'],
      ...rowsOf.map(({ s, r }) => [s, ...months.map((m) => r.filter((a) => intakeMonth(a.intake).i === m.months[0]).length), r.length ? pc(exp(r), r.length) : '', exp(r).toFixed(1)]),
    ]);
  return (
    <section className="card dov__unis dad__unis dle__card dle__fc" aria-labelledby={`dle-fc-${q}-h`} id={`dle-fc-${fy}-${q}`}>
      <div className="dov__uhead">
        <div>
          <h2 className="dov__h" id={`dle-fc-${q}-h`}>
            {label}
          </h2>
          <p className="dov__clead">Live applications starting in the quarter, at their furthest stage. Each stage’s conversion to enrolment: of the applications that finished (enrolled or closed) in the last {learnMonths} months and reached the stage, the share enrolled.</p>
        </div>
        <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} onClick={csv}>
          Download CSV
        </Button>
      </div>
      <dl className="dle__sum">
        <div>
          <dt>Expected enrolments</dt>
          <dd className="num">{total.toFixed(1)}</dd>
        </div>
        <div>
          <dt>Country manager’s projection</dt>
          <dd>{proj !== null ? <span className="num">{fmt(proj)}</span> : <span className="dle__none">None</span>}</dd>
          {projName && proj !== null && <dd className="dov__sub">{projName}</dd>}
        </div>
      </dl>
      {live.length ? (
        <table className="dov__utab dle__tab dle__tab--fc" id={`dle-fc-${fy}-${q}-t`}>
          <thead>
            <tr>
              <th scope="col">Stage</th>
              {months.map((m) => (
                <th scope="col" key={m.key}>
                  {m.label}
                </th>
              ))}
              <th scope="col">Expected</th>
            </tr>
          </thead>
          <tbody>
            {rowsOf.map(({ s, r }) => (
              <tr key={s}>
                <th scope="row">
                  <span className="dov__uname">{s}</span>
                </th>
                {months.map((m) => {
                  // a month no course starts in has nothing to count
                  if (!live.some((a) => intakeMonth(a.intake).i === m.months[0])) return <td key={m.key}>—</td>;
                  const x = r.filter((a) => intakeMonth(a.intake).i === m.months[0]);
                  return <td key={m.key}>{N(x, `${region}, ${m.label}: ${s}`)}</td>;
                })}
                <td>
                  <span className="num">{exp(r).toFixed(1)}</span>
                  {r.length > 0 && <span className="dov__sub">{pc(exp(r), r.length)} convert</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="dov__none">No live applications from {region} start in {quarterLabel(fy, q)}.</p>
      )}
    </section>
  );
}

/** The institution partners behind a count. */
function PartnersSheet({ open, title, rows, onClose }: { open: boolean; title: string; rows: InstitutionPartner[]; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} center className="dov-sheet" title={title} sub={`${fmt(rows.length)} institution ${rows.length === 1 ? 'partner' : 'partners'}`} footer={<Button onClick={onClose}>Done</Button>}>
      <table className="itab dov__table">
        <thead>
          <tr>
            <th scope="col">Institution partner</th>
            <th scope="col">Type</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td>
                <span className="dov__strong">{p.name}</span>
                <span className="dov__sub">{p.country}</span>
              </td>
              <td>{p.type}</td>
              <td>{p.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Sheet>
  );
}

