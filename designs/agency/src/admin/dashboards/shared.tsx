import { OpenAppContext } from '../../insights/parts';
import { useContext, useMemo, useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { GlassRim } from '../../components/GlassRim';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { TextInput } from '../../components/forms';
import { Filter, Pager, downloadCsv, passes, usePaged } from '../../institution/records/parts';
import { STEPS, TODAY, intakesOf, type DashApp } from './data';
import { dashSource, hasDashSource, platformAppAsOf } from './source';

/** Jovial, 14 Dec: the institution partner an application's university comes through, from the platform's partner records; a university GSP works with directly reads as such. */
export const DIRECT_IP = 'Direct with the university';
export const ipOfApp = (a: DashApp) => {
  if (!hasDashSource()) return DIRECT_IP;
  const src = dashSource();
  // 15 Dec: the source names a direct university DIRECT_IP itself, so Leadership's IP columns and this filter agree
  return src.ipOf(a.university) || DIRECT_IP;
};
import { cfgIfBuilt } from '../data/cfg';
import { useSettings } from './settings';

/** Pieces the dashboards share (Overview, Admissions): numbers, the filters, and the pop-ups for applications. */
export const fmt = (n: number) => n.toLocaleString('en-GB');
export const pct = (n: number, of: number) => (of ? `${((n / of) * 100).toFixed(1)}%` : '0%');
export const uniq = (l: string[]) => [...new Set(l)].sort();
/**
 * Bands from where each one starts (Dashboard settings' age and document bands, 15 Dec): [0, 3, 6] reads 0–2, 3–5, 6+;
 * the last band is open-ended.
 */
export function bandsOf(starts: number[]): { label: string; lo: number; hi: number }[] {
  const l = [...new Set(starts)].sort((a, b) => a - b);
  return l.map((lo, i) => {
    const hi = i < l.length - 1 ? l[i + 1] - 1 : Infinity;
    return { label: hi === Infinity ? `${lo}+` : hi === lo ? `${lo}` : `${lo}–${hi}`, lo, hi };
  });
}
/** Days since the status last changed (or in the stage), in Dashboard settings' age bands. */
export const useAges = () => {
  const { ageBuckets } = useSettings();
  return useMemo(() => bandsOf(ageBuckets), [ageBuckets]);
};
export const statusOf = (a: DashApp) => (a.closed ? `Closed: ${a.closed}` : a.step === 9 && a.visa ? 'Visa granted' : a.status);

/** The dashboards' filters: four in the main row, the rest (and the Received dates) under Advanced filters. */
export function useDashFilters(apps: DashApp[], opt: { dateOf?: ((a: DashApp) => string) | null; datesApart?: boolean; extra?: number; onClear?: () => void } = {}) {
  const dateOf = opt.dateOf === undefined ? (a: DashApp) => a.received : opt.dateOf;
  const [intakes, setIntakes] = useState<string[]>([]);
  const [dests, setDests] = useState<string[]>([]);
  const [unis, setUnis] = useState<string[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [regions, setRegions] = useState<string[]>([]);
  const [managers, setManagers] = useState<string[]>([]);
  const [bdms, setBdms] = useState<string[]>([]);
  const [rps, setRps] = useState<string[]>([]);
  const [ips, setIps] = useState<string[]>([]);
  // Jovial, 15 Dec 15:04: Stage and Status in the top row (from the applications' own stage and status)
  const [stages, setStages] = useState<string[]>([]);
  const [statuses, setStatuses] = useState<string[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [advOpen, setAdvOpen] = useState(false);
  const dated = !!dateOf && !!(from || to);
  const advanced = [regions, managers, bdms, rps, ips].filter((l) => l.length).length + (dated && !opt.datesApart ? 1 : 0) + (opt.extra ?? 0);
  const any = advanced + [intakes, dests, unis, sources, stages, statuses].filter((l) => l.length).length + (dated && opt.datesApart ? 1 : 0);
  const badRange = !!from && !!to && to < from;
  const clear = () => {
    [setIntakes, setDests, setUnis, setSources, setStages, setStatuses, setRegions, setManagers, setBdms, setRps, setIps].forEach((f) => f([]));
    setFrom('');
    setTo('');
    opt.onClear?.();
  };
  const filtered = apps.filter(
    (a) =>
      passes(intakes, a.intake) &&
      passes(dests, a.destination) &&
      passes(unis, a.university) &&
      passes(sources, a.source) &&
      passes(stages, a.stage) &&
      passes(statuses, a.status) &&
      passes(regions, a.region) &&
      passes(managers, a.manager) &&
      passes(bdms, a.bdm) &&
      passes(rps, a.rp) &&
      (!ips.length || ips.includes(ipOfApp(a))) &&
      (!dateOf || ((!from || dateOf(a) >= from) && (!to || badRange || dateOf(a) <= to))),
  );
  return { apps, stages, setStages, statuses, setStatuses, intakes, setIntakes, dests, setDests, unis, setUnis, sources, setSources, regions, setRegions, managers, setManagers, bdms, setBdms, rps, setRps, ips, setIps, from, setFrom, to, setTo, advOpen, setAdvOpen, advanced, any, badRange, clear, filtered };
}
export type DashFilterState = ReturnType<typeof useDashFilters>;

/** Values in the journey's order (the model's steps), then any others (branch and closing statuses) A–Z. */
const byJourney = (xs: string[], order: string[]) => {
  const u = [...new Set(xs.filter(Boolean))];
  const at = (x: string) => (order.indexOf(x) < 0 ? 999 : order.indexOf(x));
  return u.sort((a, b) => at(a) - at(b) || a.localeCompare(b));
};

/** The filter card: one line of filters, Advanced filters and Clear filters; `foot` adds a line under them. */
export function DashFilters({ f, id, foot, dates = true, adv }: { f: DashFilterState; id: string; foot?: ReactNode; dates?: boolean; adv?: ReactNode }) {
  const { apps } = f;
  return (
    <section className="card glass dov__filters" aria-label="Filters">
      {/* 7 Dec (Nesil): the filter card on Liquid Glass, the control layer over the page (PLAN decision 9) */}
      <GlassRim />
      <div className="dov__row">
        <Filter id={`${id}-intake`} label="Intakes" all="All intakes" value={f.intakes} options={intakesOf()} onChange={f.setIntakes} />
        <Filter id={`${id}-dest`} label="Destinations" all="All destinations" value={f.dests} options={uniq(apps.map((a) => a.destination))} onChange={f.setDests} />
        <Filter id={`${id}-uni`} label="Universities" all="All universities" value={f.unis} options={uniq(apps.map((a) => a.university))} onChange={f.setUnis} search />
        <Filter id={`${id}-source`} label="Source countries" all="All source countries" value={f.sources} options={uniq(apps.map((a) => a.source))} onChange={f.setSources} />
        {/* Jovial, 15 Dec 15:04: Stage and Status, in the journey's order; statuses narrow to the stages picked */}
        <Filter id={`${id}-stage`} label="Stages" all="All stages" value={f.stages} options={byJourney(apps.map((a) => a.stage), STEPS.map((x) => x.stage))} onChange={(x) => (f.setStages(x), f.setStatuses(f.statuses.filter((st) => apps.some((a) => a.status === st && (!x.length || x.includes(a.stage))))))} />
        <Filter id={`${id}-status`} label="Statuses" all="All statuses" value={f.statuses} options={byJourney(apps.filter((a) => !f.stages.length || f.stages.includes(a.stage)).map((a) => a.status), STEPS.map((x) => x.status))} onChange={f.setStatuses} search />
        <button type="button" className={`aadv__toggle dov__adv ${f.advanced ? 'is-set' : ''}`} aria-expanded={f.advOpen} aria-controls={`${id}-advanced`} onClick={() => f.setAdvOpen((o) => !o)}>
          <Icon name="sliders" size={18} />
          Advanced filters
          {f.advanced > 0 && <span className="aadv__n num">{f.advanced}</span>}
          <Icon name="chevronDown" size={16} className="aadv__chev" />
        </button>
        {/* 4 Dec (Nesil): Clear filters always there, greyed out until a filter is set */}
        <button type="button" className="btn btn--link dov__clear" disabled={f.any === 0} onClick={f.clear}>
          <Icon name="close" size={16} />
          Clear filters
        </button>
      </div>
      {f.advOpen && (
        <div id={`${id}-advanced`} className="dov__row dov__row--adv" role="group" aria-label="Advanced filters">
          <Filter id={`${id}-region`} label="Sales regions" all="All sales regions" value={f.regions} options={uniq(apps.map((a) => a.region))} onChange={f.setRegions} />
          <Filter id={`${id}-manager`} label="Regional managers" all="All regional managers" value={f.managers} options={uniq(apps.map((a) => a.manager))} onChange={f.setManagers} />
          <Filter id={`${id}-bdm`} label="Application BDMs" all="All application BDMs" value={f.bdms} options={uniq(apps.map((a) => a.bdm))} onChange={f.setBdms} />
          <Filter id={`${id}-rp`} label="RPs" all="All RPs" value={f.rps} options={uniq(apps.map((a) => a.rp))} onChange={f.setRps} search />
          <Filter id={`${id}-ip`} label="Institution partners" all="All institution partners" value={f.ips} options={uniq(apps.map(ipOfApp))} onChange={f.setIps} search />
          {dates && <div className="dov__dates" role="group" aria-labelledby={`${id}-rec-k`} aria-describedby={f.badRange ? `${id}-rec-err` : undefined}>
            <span className="dov__k" id={`${id}-rec-k`}>
              Received
            </span>
            <TextInput id={`${id}-from`} type="date" aria-label="Received from" value={f.from} max={f.to || TODAY} invalid={f.badRange} onChange={(e) => f.setFrom(e.target.value)} />
            <span className="dov__and" aria-hidden="true">
              to
            </span>
            <TextInput id={`${id}-to`} type="date" aria-label="Received to" value={f.to} min={f.from || undefined} max={TODAY} invalid={f.badRange} onChange={(e) => f.setTo(e.target.value)} />
          </div>}
        </div>
      )}
      {f.advOpen && adv}
      {dates && f.advOpen && f.badRange && (
        <p className="dov__err" id={`${id}-rec-err`} role="alert">
          The end date is before the start date.
        </p>
      )}
      {foot}
    </section>
  );
}

/** A segmented control (`.sseg`), as the charts use. */
export function Seg<K extends string>({ label, opts, value, onChange, id }: { label: string; opts: [K, string][]; value: K; onChange: (k: K) => void; id?: string }) {
  return (
    <div className="sseg" role="group" aria-label={label} id={id}>
      {opts.map(([k, t]) => (
        <button key={k} type="button" className="sseg__btn" aria-pressed={value === k} onClick={() => onChange(k)}>
          {value === k && <span className="sseg__lens" />}
          <span className="sseg__label">{t}</span>
        </button>
      ))}
    </div>
  );
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
export const longDate = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
/** The course and the admissions officer on an application (the platform's). */
export const courseOf = (a: DashApp) => a.course;
export const officerOf = (a: DashApp) => a.officer || 'Not assigned';

export type Outcome = 'Ongoing' | 'Passed' | 'Resit' | 'Failed';
export type Interview = { kind: 'Pre-deposit' | 'Post-deposit'; outcome: Outcome };
/** An application's interviews (Admissions › Interview tracker): from its statuses, pre-deposit and post-deposit. */
export const interviewsOf = (a: DashApp): Interview[] => a.interviews;

/** The closing kinds that count as a rejection: Admin › Application configuration › Closing reasons marks them. */
export const rejectionKinds = (): string[] => (cfgIfBuilt()?.closeReasons ?? []).filter((c) => c.rejection).map((c) => c.kind);
/** The reasons a rejection can be closed with: the rejection kinds' reasons in Closing reasons (and Other). */
export const rejectionReasons = (): string[] => [...new Set([...(cfgIfBuilt()?.closeReasons ?? []).filter((c) => c.rejection).flatMap((c) => c.reasons), 'Other'])];
/** Why a rejected application was rejected: the reason picked when it closed. */
export function rejectionOf(a: DashApp): string | null {
  if (!a.closed || !rejectionKinds().includes(a.closed)) return null;
  const r = a.reason ?? '';
  return rejectionReasons().find((x) => r === x || r.startsWith(x)) ?? 'Other';
}
const addDays = (s: string, n: number) => {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
/** An application's way through the journey: a row per status it has had, with the date and the days there. */
export const historyOf = (a: DashApp) => a.history;

export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
/** The day its status last changed, seen from `asOf`. */
export const changedOn = (a: DashApp, asOf = TODAY) => addDays(asOf, -a.idle);
/** An application as it stood at the end of `asOf` (Data as of), from its dated history; none if it came in later. */
export function asOfApp(a: DashApp, asOf: string): DashApp | null {
  if (asOf >= TODAY) return a;
  return platformAppAsOf(a.id, asOf);
}

/** One application, read only (Admissions, 4 Dec): who and where, then each status it has had with its days there. */
export function AppSheet({ app, onClose }: { app: DashApp | null; onClose: () => void }) {
  const a = app;
  const facts: [string, string][] = a
    ? [
        ['Student', `${a.student} · ${a.source}`],
        ['University', `${a.university} · ${a.destination}`],
        ['Course', courseOf(a)],
        ['Intake', a.intake],
        ['Documents uploaded', String(a.docs)],
        ['RP', a.rp],
        ['RP counsellor', a.counsellor],
        ['Application BDM', a.bdm],
        ['Sales region', a.region],
        ['Admissions officer', officerOf(a)],
        ['Stage', `${a.stage}: ${statusOf(a)}`],
      ]
    : [];
  return (
    <Sheet open={!!a} onClose={onClose} center className="dov-sheet dov-app" title={a?.id ?? ''} sub={a ? `${a.student} · read only, from the dashboards’ records` : ''} footer={<Button onClick={onClose}>Done</Button>}>
      {a && (
        <>
          <dl className="dov__facts">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <table className="itab dov__table dov__hist">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Stage</th>
                <th scope="col">Status</th>
                <th scope="col">Days there</th>
              </tr>
            </thead>
            <tbody>
              {historyOf(a).map((r, i) => (
                <tr key={i}>
                  <td className="num">{longDate(r.date)}</td>
                  <td>{r.stage}</td>
                  <td className={r.status.startsWith('Closed') ? 'is-closed' : ''}>{r.status}</td>
                  <td className="num">{a.step === 10 && r.stage === 'Enrolment' ? '–' : fmt(r.days)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Sheet>
  );
}

/** A count's applications in a pop-up: oldest status change first, 20 at a time; Download CSV takes them all. An ID opens the application's record. */
export function ListSheet({ open, title, rows, students, onClose }: { open: boolean; title: string; rows: DashApp[]; students?: number; onClose: () => void }) {
  // Jovial, 15 Dec 09:17 (reverses the 14 Dec redirect, R578): a number opens this pop-up of its applications, never the
  // Applications page; an ID opens that application's record in the role's own Applications; Download CSV exports them
  const openRecord = useContext(OpenAppContext);
  const sorted = useMemo(() => [...rows].sort((a, b) => b.idle - a.idle || a.id.localeCompare(b.id)), [rows]);
  const pg = usePaged(sorted, [title, rows.length]);
  const [app, setApp] = useState<DashApp | null>(null);
  const csv = () =>
    downloadCsv(`${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`, [
      ['Student', 'Application ID', 'University', 'Destination', 'Intake', 'Source country', 'Sales region', 'Regional manager', 'Application BDM', 'RP', 'RP counsellor', 'Stage', 'Status', 'Received', 'Days idle'],
      ...sorted.map((a) => [a.student, a.id, a.university, a.destination, a.intake, a.source, a.region, a.manager, a.bdm, a.rp, a.counsellor, a.stage, statusOf(a), a.received, a.step === 10 ? '' : a.idle]),
    ]);
  return (
    <>
      <Sheet
        open={open && !app}
        onClose={onClose}
        center
        className="dov-sheet"
        title={title}
        sub={`${fmt(rows.length)} ${rows.length === 1 ? 'application' : 'applications'}${students === undefined ? '' : ` from ${fmt(students)} ${students === 1 ? 'student' : 'students'}`}, oldest status change first`}
        footer={
          <>
            <Button variant="secondary" iconLeft={<Icon name="download" size={16} />} disabled={!rows.length} onClick={csv}>
              Download CSV
            </Button>
            <Button onClick={onClose}>Done</Button>
          </>
        }
      >
        {rows.length ? (
          <>
            <table className="itab dov__table">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">University</th>
                  <th scope="col">Application BDM</th>
                  <th scope="col">RP</th>
                  <th scope="col">Stage</th>
                  <th scope="col">Days idle</th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <span className="dov__strong">{a.student}</span>
                      <AppLink a={a} onOpen={(x) => (openRecord ? (onClose(), openRecord(x.id)) : setApp(x))} />
                    </td>
                    <td>
                      <span>{a.university}</span>
                      <span className="dov__sub">{a.destination}</span>
                    </td>
                    <td>{a.bdm}</td>
                    <td>{a.rp}</td>
                    <td>
                      <span>{a.stage}</span>
                      <span className={`dov__sub ${a.closed ? 'is-closed' : ''}`}>{statusOf(a)}</span>
                    </td>
                    <td className="num">{a.step === 10 ? '–' : fmt(a.idle)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager pg={pg} what="applications" />
          </>
        ) : (
          <p className="dov__none">No applications here with these filters.</p>
        )}
      </Sheet>
      {/* the application opens in place of the list; Done goes back to the list */}
      <AppSheet app={open ? app : null} onClose={() => setApp(null)} />
    </>
  );
}

/** An application ID that opens the application. */
export function AppLink({ a, onOpen }: { a: DashApp; onOpen: (a: DashApp) => void }) {
  return (
    <button type="button" className="dov__idlink num" aria-label={`Open application ${a.id}`} onClick={() => onOpen(a)}>
      {a.id}
    </button>
  );
}

/** A number that opens its applications (or a plain 0). */
export function N({ rows, label, title, open }: { rows: DashApp[]; label: string; title: string; open: (t: string, r: DashApp[]) => void }) {
  return rows.length ? (
    <button type="button" className="dov__nlink num" aria-label={`${label}: ${fmt(rows.length)}`} onClick={() => open(title, rows)}>
      {fmt(rows.length)}
    </button>
  ) : (
    <span className="num dad__zero">0</span>
  );
}
