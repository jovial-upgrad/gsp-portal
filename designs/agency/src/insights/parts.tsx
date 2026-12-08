import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { Sheet } from '../components/Sheet';
import { Filter, Pager, RecordTabs, downloadCsv, usePaged } from '../institution/records/parts';
import { Icon } from '../components/Icon';
import { STAGES, STATUS } from '../data/applications';
import type { Reporting, RepApp } from './data';
import { COUNT_BY, countByOf, courseOf, daysSince, intakeText, lastChange, options, stageNow, uniOf, type CountBy, type Filters, type Grain, type InsightSettings, noFilters, filtersOn } from './metrics';
import { SelectInput } from '../components/forms';
import { todayIso } from '../institution/data/records';

/* ---------- the filter bar, the same on every dashboard ---------- */
/**
 * The filter bar every dashboard shares (one per role, kept in the dashboards' store, so every section has the same).
 * 4 Dec (Nesil's design language, R480): one card. The four main filters on one line with **Advanced filters** (a
 * count of those set) and **Clear filters** (always there, greyed out until something is set); opened, Advanced holds
 * the people filters, **Count by** with its From–To range and **Data as of**. The card's foot: All, Live or Closed, and
 * how the page counts and when its data is from, with a pencil that opens Advanced.
 */
export function FilterBar({ d, f, set }: { d: Reporting; f: Filters; set: (f: Filters) => void }) {
  const o = useMemo(() => options(d), [d]);
  const cb = countByOf(f.countBy);
  const today = todayIso();
  const put = <K extends keyof Filters>(k: K) => (v: Filters[K]) => set({ ...f, [k]: v });
  const adv = [f.region, f.rm, f.bdm, f.rp].filter((x) => x.length).length + (f.from || f.to ? 1 : 0) + (f.countBy !== noFilters().countBy ? 1 : 0) + (f.asOf ? 1 : 0);
  const [openAdv, setOpenAdv] = useState(adv > 0);
  const any = filtersOn({ ...f, state: 'all' }) > 0;
  // UI review D1 (8 Dec): once the page scrolls under it, the card folds to one row (what's filtered, Edit filters)
  const mark = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  const [peek, setPeek] = useState(false);
  useEffect(() => {
    const el = mark.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => {
      setStuck(!e.isIntersecting);
      if (e.isIntersecting) setPeek(false);
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const set1 = (
    [
      ['Intake', f.intake.map(intakeText)],
      ['Destination', f.dest],
      ['University', f.uni],
      ['Source country', f.country],
      ['Sales region', f.region],
      ['Regional manager', f.rm],
      ['Application BDM', f.bdm],
      ['RP', f.rp],
    ] as [string, string[]][]
  ).filter(([, v]) => v.length);
  const summary = set1.length ? set1.map(([k, v]) => `${k}: ${v.length <= 2 ? v.join(', ') : `${v.slice(0, 2).join(', ')} and ${v.length - 2} more`}`).join(' · ') : 'No filters';
  const when = `${f.state === 'all' ? 'All' : f.state === 'live' ? 'Live' : STATUS.closed.text} applications · counted ${cb.words}${f.from || f.to ? `, ${rangeWords(f)}` : ''} · data as of ${f.asOf ? dayWords(f.asOf) : `${dayWords(today)} (live)`}`;
  if (stuck && !peek)
    return (
      <>
        <div ref={mark} className="ins-filters__mark" aria-hidden="true" />
        <section className="ins-filters ins-filters--compact" role="group" aria-label="Filters">
          <p className="ins-filters__sum">
            <strong>{summary}</strong>
            <span>{when}</span>
          </p>
          <button type="button" className="aadv__toggle ins-filters__adv" onClick={() => setPeek(true)}>
            <Icon name="sliders" size={18} />
            Edit filters
          </button>
        </section>
      </>
    );
  return (
    <>
    <div ref={mark} className="ins-filters__mark" aria-hidden="true" />
    <section className={`ins-filters${stuck ? ' is-stuck' : ''}`} role="group" aria-label="Filters">
      <div className="ins-filters__row">
        <Filter id="df-intake" label="Intake" all="All intakes" value={f.intake} options={o.intake} labels={intakeText} onChange={put('intake')} />
        <Filter id="df-dest" label="Destination" all="All destinations" value={f.dest} options={o.dest} onChange={put('dest')} />
        <Filter id="df-uni" label="University" all="All universities" value={f.uni} options={o.uni} onChange={put('uni')} />
        <Filter id="df-country" label="Source country" all="All source countries" value={f.country} options={o.country} onChange={put('country')} />
        {/* X1 (8 Dec): Advanced and Clear wrap together, never one on its own */}
        <span className="ins-filters__tools">
        <button type="button" className={`aadv__toggle ins-filters__adv ${adv ? 'is-set' : ''}`} aria-expanded={openAdv} aria-controls="df-advanced" onClick={() => setOpenAdv((x) => !x)}>
          <Icon name="sliders" size={18} />
          Advanced filters
          {adv > 0 && <span className="aadv__n num">{adv}</span>}
          <Icon name="chevronDown" size={16} className="aadv__chev" />
        </button>
        <button type="button" className="btn btn--link ins-filters__clear" disabled={!any} onClick={() => set({ ...noFilters(), state: f.state })}>
          <Icon name="close" size={16} />
          Clear filters
        </button>
        {stuck && (
          <button type="button" className="btn btn--link ins-filters__clear" onClick={() => setPeek(false)}>
            Fold
          </button>
        )}
        </span>
      </div>
      {openAdv && (
        <div id="df-advanced" className="ins-filters__row ins-filters__row--adv" role="group" aria-label="Advanced filters">
          <Filter id="df-region" label="Sales region" all="All sales regions" value={f.region} options={o.region} onChange={put('region')} />
          <Filter id="df-rm" label="Regional manager" all="All regional managers" value={f.rm} options={o.rm} onChange={put('rm')} />
          <Filter id="df-bdm" label="Application BDM" all="All application BDMs" value={f.bdm} options={o.bdm} onChange={put('bdm')} />
          <Filter id="df-rp" label="RP" all="All RPs" value={f.rp} options={o.rp} onChange={put('rp')} />
          <span className="ins-filters__when" role="group" aria-label="Count by, its dates and data as of">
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
            <span className="ins-filters__dates">
              <label htmlFor="df-from">{cb.range}</label>
              <input id="df-from" type={f.countBy === 'intake' ? 'month' : 'date'} value={f.countBy === 'intake' ? f.from.slice(0, 7) : f.from} onChange={(e) => set({ ...f, from: e.target.value })} />
              <span aria-hidden="true">to</span>
              <label htmlFor="df-to" className="vh">
                {cb.range} to
              </label>
              <input id="df-to" type={f.countBy === 'intake' ? 'month' : 'date'} value={f.countBy === 'intake' ? f.to.slice(0, 7) : f.to} onChange={(e) => set({ ...f, to: e.target.value })} />
            </span>
            <span className="ins-filters__field">
              <label htmlFor="df-asof">Data as of</label>
              <input id="df-asof" type="date" max={today} value={f.asOf} onChange={(e) => set({ ...f, asOf: e.target.value && e.target.value < today ? e.target.value : '' })} />
            </span>
          </span>
        </div>
      )}
      <div className="ins-filters__row ins-filters__foot">
        <span className="ins-filters__k">Applications</span>
        <Seg label="Applications" value={f.state} items={[['all', 'All'], ['live', 'Live'], ['closed', STATUS.closed.text]]} onPick={(v) => set({ ...f, state: v })} />
        <p className="ins-filters__asof" role="status">
          <span>
            {`Counted ${cb.words}${f.from || f.to ? `, ${rangeWords(f)}` : ''} · Data as of `}
            <strong>{f.asOf ? `${dayWords(f.asOf)}, end of day` : `${dayWords(today)}, ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} (live)`}</strong>
          </span>
          {f.asOf && (
            <button type="button" className="tg-edit" onClick={() => set({ ...f, asOf: '' })}>
              Back to live
            </button>
          )}
          <button
            type="button"
            className="ins-filters__pen"
            aria-label="Change Count by and Data as of"
            title="Change Count by and Data as of"
            aria-controls="df-advanced"
            aria-expanded={openAdv}
            onClick={() => {
              setOpenAdv(true);
              setTimeout(() => document.getElementById('df-countby')?.focus(), 50);
            }}
          >
            <Icon name="edit" size={16} />
          </button>
        </p>
      </div>
    </section>
    </>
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
          {value === k && <span className="ins-seg__lens" />}
          <span className="ins-seg__t">{t}</span>
        </button>
      ))}
    </span>
  );
}

/**
 * UI review D6 (8 Dec): how a card counts, behind an (i) beside its title, so the card's own line stays one line.
 */
export function Info({ text, label = 'How this is counted' }: { text: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  const id = useRef(`ins-info-${Math.random().toString(36).slice(2, 8)}`).current;
  return (
    <span className="ins-info">
      <button type="button" className="ins-info__b" aria-expanded={open} aria-controls={id} aria-label={label} title={label} onClick={() => setOpen((x) => !x)}>
        <Icon name="info" size={16} />
      </button>
      {open && (
        <span id={id} role="note" className="ins-info__pop">
          <span className="ins-info__k">{label}</span>
          {text}
          <button type="button" className="btn btn--link" onClick={() => setOpen(false)}>
            Close
          </button>
        </span>
      )}
    </span>
  );
}

/** A card on a dashboard. `info`: how it counts, behind an (i) beside the title (D6). */
export function Card({ title, sub, info, action, children, flush }: { title: string; sub?: string; info?: ReactNode; action?: ReactNode; children: ReactNode; flush?: boolean }) {
  return (
    <section className={`ins-card ${flush ? 'ins-card--flush' : ''}`}>
      <div className="ins-card__head">
        <div>
          <h2 className="ins-card__t">
            {title}
            {info && <Info text={info} />}
          </h2>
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
/**
 * UI review D5 (8 Dec), one date style: copy reads "8 Dec 2026"; an axis "8 Dec" (the year written under the first
 * label of each year) and "Dec 25" for months. Never ISO.
 */
const dateText = (at: number, g: Grain) => new Date(at).toLocaleDateString('en-GB', g === 'month' ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' });
const axisText = (at: number, g: Grain) => new Date(at).toLocaleDateString('en-GB', g === 'month' ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' });
const yearOf = (at: number) => new Date(at).getFullYear();
export function TimeBars({ points, grain, running, label, open }: { points: { at: number; apps: RepApp[] }[]; grain: Grain; running: boolean; label: string; open: (t: string, a: RepApp[]) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = 230, L = 44, B = 44, T = 10;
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
        {points.map((p, i) => {
          if (i % every !== 0) return null;
          const prev = i - every >= 0 ? points[i - every].at : null;
          const newYear = grain !== 'month' && (prev === null || yearOf(prev) !== yearOf(p.at));
          return (
            <text key={p.at} className="ins-chart__axis" x={L + i * bw + bw / 2} y={H - B + 18} textAnchor="middle">
              {axisText(p.at, grain)}
              {newYear && (
                <tspan className="ins-chart__year" x={L + i * bw + bw / 2} dy={15}>
                  {yearOf(p.at)}
                </tspan>
              )}
            </text>
          );
        })}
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
  const openApps = useContext(OpenAppsContext);
  return (
    <Sheet open={open} onClose={onClose} center wide title={title} sub={`${apps.length.toLocaleString('en-GB')} ${apps.length === 1 ? 'application' : 'applications'}`} className="ins-drill" footer={<div className="asf"><div className="asf__acts"><Button variant="secondary" onClick={csv}>Download CSV</Button>{openApps && apps.length > 0 && <Button variant="secondary" onClick={() => (onClose(), openApps(apps.map((a) => a.id), title))}>Open in Applications</Button>}<Button onClick={onClose}>Done</Button></div></div>}>
      <p className="ins-drill__meta">Oldest status change first; 10 a page, the CSV has them all.</p>
      <ScrollX>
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
      </ScrollX>
      <div className="ins-pager">
        <Pager pg={pg} what="applications" />
      </div>
    </Sheet>
  );
}
/** The status in words: the portal's own status text, or the closing reason. */
export const statusOf = (a: RepApp) => (a.end ? `${STATUS.closed.text}: ${a.end.kind}` : STATUS[a.moves[a.moves.length - 1].s].text);

/**
 * UI review D3 (8 Dec): a table wider than its card scrolls sideways with a cue: the first column stays (sticky), the
 * right edge fades while there's more, and a line under it says so.
 */
export function ScrollX({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      setWide(el.scrollWidth > el.clientWidth + 2);
      setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    };
    check();
    el.addEventListener('scroll', check, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(check) : null;
    ro?.observe(el);
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    return () => {
      el.removeEventListener('scroll', check);
      ro?.disconnect();
    };
  }, []);
  return (
    <>
      <div className={`ins-scrollx${more ? ' has-more' : ''}`}>
        <div ref={ref} className="ins-scroll" tabIndex={wide ? 0 : undefined} role={wide ? 'region' : undefined} aria-label={wide ? 'Table, scrolls sideways' : undefined}>
          {children}
        </div>
      </div>
      {wide && <p className="ins-scrollx__hint">{more ? 'More columns to the right: scroll sideways.' : 'Scrolled to the last column.'}</p>}
    </>
  );
}

/* ---------- a table: columns say how to show and how to export each cell ---------- */
export type Col<R> = { h: string; n?: boolean; v: (r: R) => ReactNode; csv?: (r: R) => string | number; /** D17 (8 Dec): what the column counts, as the heading's tooltip */ tip?: string };
/** Rows a page on every dashboard table and list (Jovial, 3 Dec): 10, with the portal's pager; CSVs hold every row. */
export const DASH_PER_PAGE = 10;
/**
 * A value that means "nothing to count" (a rate with nothing under it). UI review D21 (8 Dec), one rule on every
 * dashboard: a muted "—" for nothing to count, "0" for counted zero, "No target" (muted) where there's no target.
 */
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
      <ScrollX>
        <table className="itab ins-tab">
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c.h} scope="col" className={c.n ? 'n' : undefined} title={c.tip}>
                  {c.tip ? <span className="ins-th-tip">{c.h}</span> : c.h}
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
                      {isNil(x) ? <Nil /> : x}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          {foot}
        </table>
      </ScrollX>
      <div className="ins-pager">
        <Pager pg={pg} what={what} />
      </div>
    </>
  );
}
/** Nothing to count (D21): a muted dash, read as "None". */
export const Nil = () => (
  <span className="ins-nil" aria-label="None">
    —
  </span>
);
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
/**
 * A page's own tabs. 4 Dec (Nesil's design language, R480): the portal's pill tabs (a soft track, the picked one a white
 * pill that slides), scrolling sideways in their row when they don't fit, never cut off.
 */
export function Tabs<K extends string>({ value, items, onPick, label }: { value: K; items: [K, string][]; onPick: (k: K) => void; label: string }) {
  const id = `ins-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  // D13 (8 Dec): one row that scrolls sideways (never wrapping onto a second), fading at the edge while there's more
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    check();
    el.addEventListener('scroll', check, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(check) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener('scroll', check);
      ro?.disconnect();
    };
  }, []);
  useEffect(() => {
    document.getElementById(`${id}-${value}`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [id, value]);
  return (
    <div ref={ref} className={`ins-tabs${more ? ' has-more' : ''}`}>
      <RecordTabs id={id} label={label} tabs={items.map(([key, l]) => ({ key, label: l }))} tab={value} setTab={onPick} />
    </div>
  );
}
/**
 * A stat tile that opens its applications. 4 Dec (Nesil's design language, R480): the label in sentence case, the
 * number, one line; a 4px bar on the left in one quiet accent (calmer colours: the bar says nothing on its own), or in
 * the waiting colour for a tile that counts what's late (`tone="late"`).
 */
export function Stat({ title, apps, count, sub, open, tone }: { title: string; apps: RepApp[]; count?: number | string; sub?: string; open: (t: string, a: RepApp[]) => void; tone?: 'late' }) {
  return (
    <button type="button" className={`ins-stat${tone ? ` ins-stat--${tone}` : ''}`} onClick={() => apps.length && open(title, apps)} aria-label={`${title}: ${count ?? apps.length}, open the list`}>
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
/** Suman, 7 Dec: opens the role's Applications page with just these applications (a dashboard number's list). */
export const OpenAppsContext = createContext<((ids: string[], title: string) => void) | null>(null);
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
