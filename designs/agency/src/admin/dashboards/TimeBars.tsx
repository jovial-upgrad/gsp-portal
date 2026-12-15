import { useMemo, useState } from 'react';
import type { DashApp } from './data';
import { TODAY } from './data';

type Unit = 'day' | 'week' | 'month';
type Mode = 'period' | 'total';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
const D = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
/** The bucket a date falls in: the day itself, the Monday of its week, or the 1st of its month. */
const keyOf = (s: string, u: Unit) => {
  if (u === 'day') return s;
  const d = D(s);
  if (u === 'month') return `${s.slice(0, 7)}-01`;
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return iso(d);
};
const next = (s: string, u: Unit) => {
  const d = D(s);
  if (u === 'day') d.setUTCDate(d.getUTCDate() + 1);
  else if (u === 'week') d.setUTCDate(d.getUTCDate() + 7);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return iso(d);
};
const long = (s: string, u: Unit) => {
  const d = D(s);
  const dm = `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return u === 'month' ? `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}` : u === 'week' ? `Week of ${dm}` : dm;
};
/** A round top for the axis: 1, 2, 2.5 or 5 times a power of ten, halved for the middle line. */
const niceTop = (n: number) => {
  if (n <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(n));
  return ([1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= n) ?? 10 * p);
};

/**
 * A count over time as bars (GSP · Admin › Overview, 3 Dec): Per period or Running total, by Day, Week or Month. Each
 * bar is a button: hover or focus shows its date and count, a click opens its applications (for a running total,
 * every one up to then). Its applications are the ones `dateOf` gives a date for.
 */
export function TimeBars({ id, title, lead, items, dateOf, what, onOpen, end: last = TODAY, span }: { id: string; title: string; lead: string; items: DashApp[]; dateOf: (a: DashApp) => string | undefined; what: string; onOpen: (title: string, rows: DashApp[]) => void; end?: string; /** Dashboard settings: how many days, weeks or months the chart shows (all, if none). */ span?: Partial<Record<Unit, number>> }) {
  const [unit, setUnit] = useState<Unit>('week');
  const [mode, setMode] = useState<Mode>('period');
  const [hot, setHot] = useState<number | null>(null);

  const buckets = useMemo(() => {
    const dated = items.map((a) => [a, dateOf(a)] as const).filter((x): x is readonly [DashApp, string] => !!x[1]);
    if (!dated.length) return [];
    const first = dated.reduce((m, [, d]) => (d < m ? d : m), last);
    const by = new Map<string, DashApp[]>();
    dated.forEach(([a, d]) => {
      const k = keyOf(d, unit);
      by.set(k, [...(by.get(k) ?? []), a]);
    });
    const out: { key: string; rows: DashApp[]; upTo: number }[] = [];
    let run = 0;
    for (let k = keyOf(first, unit), end = keyOf(last, unit); k <= end; k = next(k, unit)) {
      const rows = by.get(k) ?? [];
      run += rows.length;
      out.push({ key: k, rows, upTo: run });
    }
    // the last N periods (the running total still counts every one before them)
    const n = span?.[unit];
    return n && out.length > n ? out.slice(out.length - n) : out;
  }, [items, dateOf, unit, last, span?.day, span?.week, span?.month]); // eslint-disable-line react-hooks/exhaustive-deps

  const val = (i: number) => (mode === 'period' ? buckets[i].rows.length : buckets[i].upTo);
  const top = niceTop(Math.max(1, ...buckets.map((_, i) => val(i))));
  // axis labels: each new month (after the first bar), thinned to about six; the year on the first and on January
  const ticks = useMemo(() => {
    const at = buckets.map((b, i) => [i, b.key] as const).filter(([i, k]) => i > 0 && k.slice(0, 7) !== buckets[i - 1].key.slice(0, 7));
    const every = Math.max(1, Math.ceil(at.length / 6));
    return at
      .filter((_, j) => j % every === 0)
      .map(([i, k], j) => {
        const d = D(k);
        return { i, label: `${MON[d.getUTCMonth()]}${j === 0 || d.getUTCMonth() === 0 ? ` ${d.getUTCFullYear()}` : ''}` };
      });
  }, [buckets]);

  const seg = <K extends string>(label: string, opts: [K, string][], v: K, set: (k: K) => void) => (
    <div className="sseg" role="group" aria-label={label}>
      {opts.map(([k, t]) => (
        <button key={k} type="button" className="sseg__btn" aria-pressed={v === k} onClick={() => (set(k), setHot(null))}>
          {v === k && <span className="sseg__lens" />}
          <span className="sseg__label">{t}</span>
        </button>
      ))}
    </div>
  );
  const n = buckets.length;
  const unitWord = unit === 'day' ? 'a day' : unit === 'week' ? 'a week' : 'a month';

  return (
    <section className="card dov__chart" aria-labelledby={`${id}-t`}>
      <h2 className="dov__h" id={`${id}-t`}>
        {title}
      </h2>
      <p className="dov__clead">{lead}</p>
      <div className="dov__ctrls">
        {seg('Show', [['period', 'Per period'], ['total', 'Running total']], mode, setMode)}
        {seg('Group by', [['day', 'Day'], ['week', 'Week'], ['month', 'Month']], unit, setUnit)}
      </div>
      {n ? (
        <div className="dov__plot" onMouseLeave={() => setHot(null)}>
          <div className="dov__y" aria-hidden="true">
            {[top, top / 2, 0].map((v) => (
              <span key={v} className="num" style={{ bottom: `${(v / top) * 100}%` }}>
                {v.toLocaleString('en-GB')}
              </span>
            ))}
          </div>
          <div className="dov__area">
            {[0.5, 1].map((f) => (
              <span key={f} className="dov__grid" style={{ bottom: `${f * 100}%` }} aria-hidden="true" />
            ))}
            <div className={`dov__bars is-${unit}`} role="group" aria-label={`${title}, ${mode === 'period' ? `per ${unit}` : 'running total'}`}>
              {buckets.map((b, i) => {
                const v = val(i);
                const rows = mode === 'period' ? b.rows : buckets.slice(0, i + 1).flatMap((x) => x.rows);
                return (
                  <button
                    key={b.key}
                    type="button"
                    className={`dov__bar ${hot === i ? 'is-hot' : ''}`}
                    aria-label={`${long(b.key, unit)}: ${v.toLocaleString('en-GB')} ${what}${mode === 'total' ? ' so far' : ''}`}
                    disabled={!v}
                    onMouseEnter={() => setHot(i)}
                    onFocus={() => setHot(i)}
                    onBlur={() => setHot(null)}
                    onClick={() => onOpen(`${title} · ${mode === 'total' ? `up to ${long(b.key, unit).replace('Week of ', 'the week of ')}` : long(b.key, unit)}`, rows)}
                  >
                    <span className="dov__fill" style={{ height: `${(v / top) * 100}%` }} />
                  </button>
                );
              })}
            </div>
            {hot !== null && buckets[hot] && (
              <div className={`dov__tip ${hot > n * 0.75 ? 'is-end' : hot < n * 0.25 ? 'is-start' : ''}`} style={{ left: `${((hot + 0.5) / n) * 100}%` }} aria-hidden="true">
                {long(buckets[hot].key, unit)} · <span className="num">{val(hot).toLocaleString('en-GB')}</span>
              </div>
            )}
          </div>
          <div className="dov__x" aria-hidden="true">
            {ticks.map((t) => (
              <span key={t.i} className={t.i > n * 0.92 ? 'is-end' : ''} style={{ left: `${((t.i + 0.5) / n) * 100}%` }}>
                {t.label}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <p className="dov__none">None with these filters.</p>
      )}
      <p className="vh" aria-live="polite">
        {n ? `${n} bars, ${unitWord} each.` : ''}
      </p>
    </section>
  );
}
