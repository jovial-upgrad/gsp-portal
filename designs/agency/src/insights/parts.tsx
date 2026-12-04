import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { Sheet } from '../components/Sheet';
import { Filter, Pager, downloadCsv, usePaged } from '../institution/records/parts';
import { STAGES, STATUS } from '../data/applications';
import type { Reporting, RepApp } from './data';
import { COUNT_BY, countByOf, courseOf, daysSince, intakeText, lastChange, options, stageNow, uniOf, type CountBy, type Filters, type Grain, type InsightSettings, noFilters, filtersOn } from './metrics';
import { SelectInput } from '../components/forms';
import { todayIso } from '../institution/data/records';

/* ---------- the filter bar, the same on every dashboard ---------- */
/**
 * The filter bar every dashboard shares (one per role, kept in the dashboards' store, so every section has the same):
 * the filters, the From–To range with **Count by** (which date puts an application in it) and **Data as of** (a past
 * day: every number as it stood at that day's end, read back from the applications' dated history). The line under it
 * says how the page counts and when its data is from.
 */
export function FilterBar({ d, f, set }: { d: Reporting; f: Filters; set: (f: Filters) => void }) {
  const o = useMemo(() => options(d), [d]);
  const cb = countByOf(f.countBy);
  const today = todayIso();
  const put = <K extends keyof Filters>(k: K) => (v: Filters[K]) => set({ ...f, [k]: v });
  return (
    <div className="ins-filters" role="group" aria-label="Filters">
      <Filter id="df-intake" label="Intake" all="All intakes" value={f.intake} options={o.intake} labels={intakeText} onChange={put('intake')} />
      <Filter id="df-dest" label="Destination" all="All destinations" value={f.dest} options={o.dest} onChange={put('dest')} />
      <Filter id="df-country" label="Source country" all="All source countries" value={f.country} options={o.country} onChange={put('country')} />
      <Filter id="df-region" label="Sales region" all="All sales regions" value={f.region} options={o.region} onChange={put('region')} />
      <Filter id="df-uni" label="University" all="All universities" value={f.uni} options={o.uni} onChange={put('uni')} />
      <Filter id="df-rm" label="Regional manager" all="All regional managers" value={f.rm} options={o.rm} onChange={put('rm')} />
      <Filter id="df-bdm" label="Application BDM" all="All application BDMs" value={f.bdm} options={o.bdm} onChange={put('bdm')} />
      <Filter id="df-rp" label="RP" all="All RPs" value={f.rp} options={o.rp} onChange={put('rp')} />
      <span className="ins-filters__dates">
        <label htmlFor="df-from">{cb.range}</label>
        <input id="df-from" type={f.countBy === 'intake' ? 'month' : 'date'} value={f.countBy === 'intake' ? f.from.slice(0, 7) : f.from} onChange={(e) => set({ ...f, from: e.target.value })} />
        <span aria-hidden="true">–</span>
        <label htmlFor="df-to" className="vh">
          {cb.range} to
        </label>
        <input id="df-to" type={f.countBy === 'intake' ? 'month' : 'date'} value={f.countBy === 'intake' ? f.to.slice(0, 7) : f.to} onChange={(e) => set({ ...f, to: e.target.value })} />
      </span>
      <Seg label="Applications" value={f.state} items={[['all', 'All'], ['live', 'Live'], ['closed', STATUS.closed.text]]} onPick={(v) => set({ ...f, state: v })} />
      <span className="ins-filters__when" role="group" aria-label="Count by and data as of">
        <span className="ins-filters__field">
          <label htmlFor="df-countby">Count by</label>
          <SelectInput id="df-countby" value={f.countBy} onChange={(e) => set({ ...f, countBy: e.target.value as CountBy, from: '', to: '' })}>
            {COUNT_BY.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </SelectInput>
        </span>
        <span className="ins-filters__field">
          <label htmlFor="df-asof">Data as of</label>
          <input id="df-asof" type="date" max={today} value={f.asOf} onChange={(e) => set({ ...f, asOf: e.target.value && e.target.value < today ? e.target.value : '' })} />
        </span>
      </span>
      {filtersOn(f) > 0 && (
        <Button variant="secondary" size="sm" className="ins-filters__clear" onClick={() => set(noFilters())}>
          Clear filters
        </Button>
      )}
      <p className="ins-filters__asof" role="status">
        <strong>Data as of {f.asOf ? `${dayWords(f.asOf)}, end of day` : `${dayWords(today)}, ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} (live)`}</strong>
        {` · counted ${cb.words}${f.from || f.to ? `, ${rangeWords(f)}` : ''}`}
        {f.asOf && (
          <button type="button" className="tg-edit" onClick={() => set({ ...f, asOf: '' })}>
            Back to live
          </button>
        )}
      </p>
    </div>
  );
}
const dayWords = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const monthWords = (ym: string) => new Date(`${ym.slice(0, 7)}-01T12:00:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
/** The From–To range as words, in the Count by's own terms (days, or intake months). */
function rangeWords(f: Filters) {
  const w = f.countBy === 'intake' ? monthWords : dayWords;
  return f.from && f.to ? `${w(f.from)} to ${w(f.to)}` : f.from ? `from ${w(f.from)}` : `up to ${w(f.to)}`;
}

/** A small set of choices, one picked. */
export function Seg<K extends string>({ label, value, items, onPick }: { label: string; value: K; items: [K, string][]; onPick: (k: K) => void }) {
  return (
    <span className="ins-seg" role="group" aria-label={label}>
      {items.map(([k, t]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onPick(k)}>
          {t}
        </button>
      ))}
    </span>
  );
}

/** A card on a dashboard. */
export function Card({ title, sub, action, children, flush }: { title: string; sub?: string; action?: ReactNode; children: ReactNode; flush?: boolean }) {
  return (
    <section className={`ins-card ${flush ? 'ins-card--flush' : ''}`}>
      <div className="ins-card__head">
        <div>
          <h2 className="ins-card__t">{title}</h2>
          {sub && <p className="ins-card__sub">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A count that opens the applications behind it. */
export function Num({ apps, open, title, children }: { apps: RepApp[]; open: (t: string, a: RepApp[]) => void; title: string; children?: ReactNode }) {
  if (!apps.length) return <span className="ins-num ins-num--zero">{children ?? 0}</span>;
  return (
    <button type="button" className="ins-num" onClick={() => open(title, apps)} aria-label={`${title}: ${apps.length.toLocaleString('en-GB')}, open the list`}>
      {children ?? apps.length.toLocaleString('en-GB')}
    </button>
  );
}

/* ---------- a bar chart over time, one series: per period or the running total (never both on two axes) ---------- */
const dateText = (at: number, g: Grain) => new Date(at).toLocaleDateString('en-GB', g === 'month' ? { month: 'short', year: '2-digit' } : { day: '2-digit', month: 'short', year: '2-digit' });
export function TimeBars({ points, grain, running, label, open }: { points: { at: number; apps: RepApp[] }[]; grain: Grain; running: boolean; label: string; open: (t: string, a: RepApp[]) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = 220, L = 40, B = 34, T = 10;
  const vals = points.reduce<number[]>((acc, p, i) => [...acc, running ? (acc[i - 1] ?? 0) + p.apps.length : p.apps.length], []);
  const max = Math.max(1, ...vals);
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / step) * step;
  const ticks = [0, top / 2, top];
  const bw = (W - L) / Math.max(1, points.length);
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  const every = Math.max(1, Math.ceil(points.length / 8));
  const cum = (i: number) => points.slice(0, i + 1).flatMap((p) => p.apps);
  return (
    <div className="ins-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}${running ? ', running total' : ''}, by ${grain}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="ins-chart__grid" x1={L} x2={W} y1={y(t)} y2={y(t)} />
            <text className="ins-chart__axis" x={L - 6} y={y(t) + 4} textAnchor="end">
              {t.toLocaleString('en-GB')}
            </text>
          </g>
        ))}
        {running ? (
          <polyline className="ins-chart__line" points={vals.map((v, i) => `${L + i * bw + bw / 2},${y(v)}`).join(' ')} />
        ) : (
          vals.map((v, i) => {
            const h = Math.max(v ? 2 : 0, H - B - y(v));
            const x = L + i * bw + Math.min(2, bw * 0.15);
            const w = Math.max(1, bw - Math.min(4, bw * 0.3));
            return <path key={i} className="ins-chart__bar" data-on={hover === i} d={`M${x},${H - B} v${-Math.max(0, h - Math.min(4, w / 2))} q0,${-Math.min(4, w / 2)} ${Math.min(4, w / 2)},${-Math.min(4, w / 2)} h${w - 2 * Math.min(4, w / 2)} q${Math.min(4, w / 2)},0 ${Math.min(4, w / 2)},${Math.min(4, w / 2)} v${Math.max(0, h - Math.min(4, w / 2))} z`} />;
          })
        )}
        {running && hover !== null && <circle className="ins-chart__dot" cx={L + hover * bw + bw / 2} cy={y(vals[hover])} r={5} />}
        {points.map((p, i) =>
          i % every === 0 ? (
            <text key={p.at} className="ins-chart__axis" x={L + i * bw + bw / 2} y={H - B + 16} textAnchor="middle">
              {dateText(p.at, grain)}
            </text>
          ) : null,
        )}
        {points.map((p, i) => (
          <rect
            key={`h${p.at}`}
            className="ins-chart__hit"
            x={L + i * bw}
            y={T}
            width={bw}
            height={H - B - T}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            onClick={() => open(`${label}, ${running ? 'up to ' : ''}${dateText(p.at, grain)}`, running ? cum(i) : p.apps)}
          >
            <title>{`${dateText(p.at, grain)}: ${vals[i].toLocaleString('en-GB')}`}</title>
          </rect>
        ))}
      </svg>
      {hover !== null && (
        <div className="ins-tip" style={{ left: `${((L + hover * bw + bw / 2) / W) * 100}%`, top: `${(y(vals[hover]) / H) * 100}%` }}>
          <b>{dateText(points[hover].at, grain)}</b> · {vals[hover].toLocaleString('en-GB')} {running ? 'so far' : ''}
        </div>
      )}
    </div>
  );
}

/* ---------- the applications behind a number ---------- */
export function Drill({ open, title, apps, d, now, onClose }: { open: boolean; title: string; apps: RepApp[]; d: Reporting; s: InsightSettings; now: number; onClose: () => void }) {
  const student = useMemo(() => new Map(d.students.map((x) => [x.id, x])), [d]);
  const rp = useMemo(() => new Map(d.rps.map((x) => [x.id, x])), [d]);
  const rows = [...apps].sort((a, b) => lastChange(a) - lastChange(b));
  // 3 Dec: 10 a page, like every dashboard table; the CSV has them all
  const pg = usePaged(rows, [apps, title], DASH_PER_PAGE);
  const csv = () =>
    downloadCsv(`${title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`, [
      ['Application', 'Student', 'University', 'Course', 'Destination', 'Intake', 'Application BDM', 'RP', 'RP counsellor', 'Stage', 'Status', 'Days since last change'],
      ...rows.map((a) => [a.id, student.get(a.student)?.name ?? '', uniOf(a.uni), courseOf(a.course), a.dest, intakeText(a.intake), a.bdm, rp.get(a.rp)?.name ?? '', a.counsellor, STAGES[stageNow(a)], statusOf(a), daysSince(lastChange(a), now)]),
    ]);
  return (
    <Sheet open={open} onClose={onClose} center wide title={title} sub={`${apps.length.toLocaleString('en-GB')} ${apps.length === 1 ? 'application' : 'applications'}`} className="ins-drill" footer={<div className="asf"><div className="asf__acts"><Button variant="secondary" onClick={csv}>Download CSV</Button><Button onClick={onClose}>Done</Button></div></div>}>
      <p className="ins-drill__meta">Oldest status change first; 10 a page, the CSV has them all.</p>
      <div className="ins-scroll">
        <table className="itab">
          <thead>
            <tr>
              <th scope="col">Student</th>
              <th scope="col">University</th>
              <th scope="col">Destination</th>
              <th scope="col">Application BDM</th>
              <th scope="col">RP</th>
              <th scope="col">Stage</th>
              <th scope="col">Status</th>
              <th scope="col" className="n">
                Days idle
              </th>
            </tr>
          </thead>
          <tbody>
            {pg.rows.map((a) => (
              <tr key={a.id}>
                <td>
                  <span className="cfg__strong">{student.get(a.student)?.name}</span>
                  <span className="irow__sub">
                    <AppLink a={a} d={d} now={now} />
                  </span>
                </td>
                <td>{uniOf(a.uni)}</td>
                <td>{a.dest}</td>
                <td>{a.bdm}</td>
                <td>{rp.get(a.rp)?.name}</td>
                <td>{STAGES[stageNow(a)]}</td>
                <td>{statusOf(a)}</td>
                <td className="n">{daysSince(lastChange(a), now)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ins-pager">
        <Pager pg={pg} what="applications" />
      </div>
    </Sheet>
  );
}
/** The status in words: the portal's own status text, or the closing reason. */
export const statusOf = (a: RepApp) => (a.end ? `${STATUS.closed.text}: ${a.end.kind}` : STATUS[a.moves[a.moves.length - 1].s].text);

/* ---------- a table: columns say how to show and how to export each cell ---------- */
export type Col<R> = { h: string; n?: boolean; v: (r: R) => ReactNode; csv?: (r: R) => string | number };
/** Rows a page on every dashboard table and list (Jovial, 3 Dec): 10, with the portal's pager; CSVs hold every row. */
export const DASH_PER_PAGE = 10;
/** A value that means "nothing to show" (a rate with nothing under it): a muted blank, never "—" (3 Dec). */
const isNil = (x: ReactNode) => x === '—' || x === '' || x === null || x === undefined;
/**
 * A dashboard table (3 Dec): numbers right-aligned in tabular figures and never wrapped, the first column stays put
 * when the table scrolls sideways, an empty cell is a muted blank, and 10 rows a page.
 */
export function Table<R>({ rows, cols, rowKey, empty, foot, what = 'rows' }: { rows: R[]; cols: Col<R>[]; rowKey: (r: R) => string; empty?: string; foot?: ReactNode; what?: string }) {
  const pg = usePaged(rows, [rows.length, cols.length], DASH_PER_PAGE);
  if (!rows.length) return <p className="ins-empty">{empty ?? 'Nothing for these filters.'}</p>;
  return (
    <>
      <div className="ins-scroll">
        <table className="itab ins-tab">
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c.h} scope="col" className={c.n ? 'n' : undefined}>
                  {c.h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pg.rows.map((r) => (
              <tr key={rowKey(r)}>
                {cols.map((c) => {
                  const x = c.v(r);
                  return (
                    <td key={c.h} className={c.n ? 'n' : undefined}>
                      {isNil(x) ? <span className="ins-nil" aria-label="None" /> : x}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          {foot}
        </table>
      </div>
      <div className="ins-pager">
        <Pager pg={pg} what={what} />
      </div>
    </>
  );
}
/** A table cell with a main number and, smaller and muted beneath it, its share or detail ("14" over "61%"). */
export function Split({ main, sub }: { main: ReactNode; sub?: ReactNode }) {
  return (
    <span className="ins-split">
      <span className="ins-split__m">{main}</span>
      {sub !== undefined && sub !== '' && <span className="ins-split__s">{sub}</span>}
    </span>
  );
}
/** A table's rows for a CSV: its headings, then each row's export value (or its text). */
export const tableCsv = <R,>(rows: R[], cols: Col<R>[]) => [cols.map((c) => c.h), ...rows.map((r) => cols.map((c) => (c.csv ? c.csv(r) : String(c.v(r) ?? ''))))];
/** A "Download CSV" for one table. */
export const CsvButton = <R,>({ name, rows, cols }: { name: string; rows: R[]; cols: Col<R>[] }) => (
  <Button variant="secondary" size="sm" onClick={() => downloadCsv(`${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`, tableCsv(rows, cols))}>
    Download CSV
  </Button>
);
/** A page's own tabs. */
export function Tabs<K extends string>({ value, items, onPick, label }: { value: K; items: [K, string][]; onPick: (k: K) => void; label: string }) {
  return (
    <div className="ins-tabs" role="tablist" aria-label={label}>
      {items.map(([k, t]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} className="ins-tabs__t" onClick={() => onPick(k)}>
          {t}
        </button>
      ))}
    </div>
  );
}
/** A stat tile that opens its applications. */
export function Stat({ title, apps, count, sub, open }: { title: string; apps: RepApp[]; count?: number | string; sub?: string; open: (t: string, a: RepApp[]) => void }) {
  return (
    <button type="button" className="ins-stat" onClick={() => apps.length && open(title, apps)} aria-label={`${title}: ${count ?? apps.length}, open the list`}>
      <span className="ins-stat__k">{title}</span>
      <span className="ins-stat__n">{typeof count === 'string' ? count : (count ?? apps.length).toLocaleString('en-GB')}</span>
      {sub && <span className="ins-stat__sub">{sub}</span>}
    </button>
  );
}
/** The drill-down, held by a page. */
export function useDrill() {
  const [drill, setDrill] = useState<{ title: string; apps: RepApp[] } | null>(null);
  return { drill, open: (title: string, apps: RepApp[]) => setDrill({ title, apps }), close: () => setDrill(null) };
}

/**
 * An application's ID on a dashboard (Jovial, 18 Nov, 1c): it opens the application's record as the dashboards hold
 * it, read only: who, where, its RP and counsellor, its application BDM, and every status change with its date. 4 Dec
 * (R431): the dashboards' applications are the portal's, so "Open the application" opens it on the role's own page.
 */
export const OpenAppContext = createContext<((id: string) => void) | null>(null);
export function AppLink({ a, d, now }: { a: RepApp; d: Reporting; now: number }) {
  const [open, setOpen] = useState(false);
  const openApp = useContext(OpenAppContext);
  const st = d.students.find((x) => x.id === a.student);
  const rp = d.rps.find((x) => x.id === a.rp);
  const day = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const facts: [string, ReactNode][] = [
    ['Student', `${st?.name ?? a.student} · ${st?.nationality ?? ''}`],
    ['University', `${uniOf(a.uni)} · ${a.dest}`],
    ['Course', courseOf(a.course)],
    ['Intake', intakeText(a.intake)],
    ['RP', rp ? `${rp.name} (${rp.id}) · ${[rp.city, rp.state, rp.country].filter(Boolean).join(', ')}` : a.rp],
    ['RP counsellor', a.counsellor],
    ['Application BDM', a.bdm],
    ['Sales region', a.region],
    ['Admissions officer', a.officer],
    ['Stage', `${STAGES[stageNow(a)]}: ${STATUS[a.moves[a.moves.length - 1].s].text}`],
    ...(a.end ? ([[STATUS.closed.text, `${a.end.kind}: ${a.end.reason}, ${day(a.end.at)}`]] as [string, ReactNode][]) : []),
  ];
  return (
    <>
      <button type="button" className="btn btn--link num" onClick={() => setOpen(true)}>
        {a.id}
      </button>
      {open && (
        <Sheet
          open
          onClose={() => setOpen(false)}
          center
          title={a.id}
          sub={`${st?.name ?? ''} · the portal's application, as the dashboards read it`}
          footer={
            openApp ? (
              <div className="asf">
                <div className="asf__acts">
                  <Button onClick={() => (setOpen(false), openApp(a.id))}>Open the application</Button>
                </div>
              </div>
            ) : undefined
          }
        >
          <dl className="ins-facts">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <table className="itab">
            <caption className="vh">Status changes</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Stage</th>
                <th scope="col">Status</th>
                <th scope="col" className="n">
                  Days there
                </th>
              </tr>
            </thead>
            <tbody>
              {a.moves.map((m, i) => (
                <tr key={`${m.s}-${m.at}`}>
                  <td>{day(m.at)}</td>
                  <td>{STATUS[m.s].owner === 'end' ? '' : STAGES[STATUS[m.s].stage]}</td>
                  <td>{STATUS[m.s].owner === 'end' ? `${STATUS[m.s].text}: ${a.end?.kind ?? ''}` : STATUS[m.s].text}</td>
                  <td className="n">{daysSince(m.at, a.moves[i + 1]?.at ?? now)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Sheet>
      )}
    </>
  );
}

/**
 * The dashboards' log (3 Dec: one log for Targets and Dashboard settings): who, what changed (old → new) and when,
 * newest first; 10 a page.
 */
export function ChangeLog({ lines, empty = 'No changes yet.' }: { lines: { id: string; at: number; text: string }[]; empty?: string }) {
  const pg = usePaged(lines, [lines.length], DASH_PER_PAGE);
  if (!lines.length) return <p className="ins-note">{empty}</p>;
  return (
    <>
      <ol className="tg-log">
        {pg.rows.map((l) => (
          <li key={l.id}>
            <span>{l.text}</span>
            <time dateTime={new Date(l.at).toISOString()}>{new Date(l.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>
          </li>
        ))}
      </ol>
      <Pager pg={pg} what="changes" />
    </>
  );
}
