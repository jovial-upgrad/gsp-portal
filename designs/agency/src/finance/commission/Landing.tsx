/**
 * Commission overview (Jovial, 14 Dec; Deepesh, 10 Dec; redrawn 14 Dec late: "I'm not liking the UI of it").
 * Finance's first page in Commissions, answering in order:
 * 1. Where do we stand today? Owed to GSP, owed by GSP, and the difference (three figures).
 * 2. What is it made of? Money in and money out side by side, one row per stage (lines, AUD, each currency), and
 *    what's expected later, a click away from its lines.
 * 3. What's coming? The next six months as paired bars, in against out, with the difference under each month.
 * 4. What needs a look? Only what has something in it.
 * Every figure is worked out from the lines as the engine gives them (nothing typed in), in AUD from the AUD each line
 * keeps (Admin's rate when it was first kept, or Finance's entry), with each currency underneath.
 */
import { useState } from 'react';
import { ACTION_FROM, CHASE, EXPECTED_RP, EXPECTED_UNI, HELD, SETTLED, TO_PAY, TO_RECOVER, IN_REVIEW, money, type Side, type TxStatus } from './model';
import { sumBy, totalsText, type Result, type Tx } from './engine';
import { PageHead } from '../../institution/records/parts';
import { Icon } from '../../components/Icon';

/** What's still owed on a line: its amount less what's already come in. */
const owed = (t: Tx) => t.amount - (t.received ?? 0);
const owedAud = (t: Tx) => (t.aud ? (t.aud.aud * owed(t)) / (t.amount || 1) : null);
/** Lines' money: by currency, and in AUD (lines with no AUD rate are counted apart). */
function totals(xs: Tx[]) {
  const by = sumBy(xs.map((t) => ({ amount: owed(t), currency: t.currency })));
  const aud = xs.reduce((n, t) => n + (owedAud(t) ?? 0), 0);
  const noRate = xs.filter((t) => owedAud(t) == null).length;
  return { by, aud, noRate, n: xs.length };
}
/** The day a line's money is expected to move: when it's due, else when it can be invoiced, else when it's earned. */
const dayOf = (t: Tx) => t.due || t.invoiceFrom || t.trigger || '';
const monthKey = (d: string) => d.slice(0, 7);
const addMonths = (ym: string, n: number) => {
  const y = Number(ym.slice(0, 4)),
    m = Number(ym.slice(5, 7)) - 1 + n;
  return `${y + Math.floor(m / 12)}-${String((((m % 12) + 12) % 12) + 1).padStart(2, '0')}`;
};
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthWords = (ym: string) => `${MON[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const monthShort = (ym: string) => `${MON[Number(ym.slice(5, 7)) - 1]} ${ym.slice(2, 4)}`;
/** The quarter a month is in (calendar quarters), as its first and last months. */
const quarterOf = (ym: string) => {
  const m0 = Math.floor((Number(ym.slice(5, 7)) - 1) / 3) * 3 + 1;
  const first = `${ym.slice(0, 4)}-${String(m0).padStart(2, '0')}`;
  return [first, addMonths(first, 2)] as const;
};

/** Lines still to move: not paid, not recovered, not void. */
const open = (t: Tx) => !SETTLED.includes(t.status) && t.amount > 0;
export { open as stillToMove };

type Tone = 'you' | 'bad' | 'uni' | 'gsp' | 'grey';
type Row = { key: string; label: string; side: Side; statuses: TxStatus[]; xs: Tx[]; tone: Tone; note?: string; count?: string };

const aud = (n: number) => money(Math.round(n * 100) / 100, 'AUD');
/** "AUD 66.7k": a compact figure for the chart's labels. */
const audShort = (n: number) => {
  const a = Math.abs(n);
  const s = a >= 1_000_000 ? `${(a / 1_000_000).toFixed(1)}m` : a >= 1000 ? `${(a / 1000).toFixed(a >= 100_000 ? 0 : 1)}k` : `${Math.round(a)}`;
  return `${n < 0 ? '−' : ''}${s}`;
};

export function CommLanding({ res, today, toCheck, onOpen }: { res: Result; today: string; toCheck: number; onOpen: (side: Side, statuses: string[]) => void }) {
  const uni = res.txs.filter((t) => t.side === 'uni');
  const rp = res.txs.filter((t) => t.side === 'rp');
  const of = (xs: Tx[], st: readonly string[]) => xs.filter((t) => st.includes(t.status) && open(t));
  const thisMonth = monthKey(today);
  const [q0, q1] = quarterOf(thisMonth);
  const nextQ = [addMonths(q1, 1), addMonths(q1, 3)] as const;
  const inMonths = (t: Tx, a: string, b: string) => {
    const m = monthKey(dayOf(t));
    return !!m && m >= a && m <= b;
  };
  const invoicedNotDue = ACTION_FROM.record.filter((s) => !CHASE.includes(s as never)) as TxStatus[];

  // owed now, by stage, and what's expected later
  const inNow: Row[] = [
    { key: 'in-over', label: 'Overdue', side: 'uni', statuses: [...CHASE], xs: of(uni, CHASE), tone: 'bad' },
    { key: 'in-inv', label: 'Invoiced, not yet due', side: 'uni', statuses: invoicedNotDue, xs: of(uni, invoicedNotDue), tone: 'uni' },
    { key: 'in-ready', label: 'Ready to invoice', side: 'uni', statuses: [...ACTION_FROM.raise] as TxStatus[], xs: of(uni, ACTION_FROM.raise), tone: 'you' },
  ];
  const inLater: Row[] = [
    { key: 'in-q', label: 'Expected this quarter', side: 'uni', statuses: [EXPECTED_UNI], xs: uni.filter((t) => t.status === EXPECTED_UNI && inMonths(t, q0, q1)), tone: 'grey', note: `${monthWords(q0)} to ${monthWords(q1)}` },
    { key: 'in-nq', label: 'Expected next quarter', side: 'uni', statuses: [EXPECTED_UNI], xs: uni.filter((t) => t.status === EXPECTED_UNI && inMonths(t, nextQ[0], nextQ[1])), tone: 'grey', note: `${monthWords(nextQ[0])} to ${monthWords(nextQ[1])}` },
  ];
  const outNow: Row[] = [
    { key: 'out-pay', label: 'To pay', side: 'rp', statuses: [...TO_PAY], xs: of(rp, TO_PAY), tone: 'gsp', note: 'Approved, and overdue to pay' },
    { key: 'out-check', label: 'RP invoices to approve', side: 'rp', statuses: [IN_REVIEW], xs: of(rp, [IN_REVIEW]), tone: 'you', count: `${toCheck} ${toCheck === 1 ? 'invoice' : 'invoices'}` },
    { key: 'out-req', label: 'Lines to request', side: 'rp', statuses: [...ACTION_FROM.request] as TxStatus[], xs: of(rp, ACTION_FROM.request), tone: 'you', note: 'The RP can invoice them' },
  ];
  const outLater: Row[] = [
    { key: 'out-q', label: 'Expected this quarter', side: 'rp', statuses: [...EXPECTED_RP], xs: rp.filter((t) => EXPECTED_RP.includes(t.status as never) && inMonths(t, q0, q1)), tone: 'grey', note: `${monthWords(q0)} to ${monthWords(q1)}` },
    { key: 'out-nq', label: 'Expected next quarter', side: 'rp', statuses: [...EXPECTED_RP], xs: rp.filter((t) => EXPECTED_RP.includes(t.status as never) && inMonths(t, nextQ[0], nextQ[1])), tone: 'grey', note: `${monthWords(nextQ[0])} to ${monthWords(nextQ[1])}` },
  ];
  const inT = totals(inNow.flatMap((r) => r.xs));
  const outT = totals(outNow.flatMap((r) => r.xs));

  // the next six months: what comes in and goes out each month, by when each line is due (or earned)
  const uniOpen = uni.filter(open);
  const rpOpen = rp.filter(open);
  const months = Array.from({ length: 6 }, (_, i) => addMonths(thisMonth, i));
  const six = months.map((m) => {
    const inMonth = (t: Tx) => monthKey(dayOf(t)) === m || (m === thisMonth && !!dayOf(t) && monthKey(dayOf(t)) < m);
    return { m, ins: totals(uniOpen.filter(inMonth)), outs: totals(rpOpen.filter(inMonth)) };
  });
  const noRate = six.some((r) => r.ins.noRate || r.outs.noRate) || inT.noRate > 0 || outT.noRate > 0;

  // needs a look: only what has something in it
  const held = res.txs.filter((t) => HELD.includes(t.status));
  const recover = rp.filter((t) => t.status === TO_RECOVER);
  const lapsed = rp.filter((t) => t.claimLapsed);
  const look: Row[] = [
    { key: 'look-held', label: 'Held lines', side: held.some((t) => t.side === 'uni') ? 'uni' : 'rp', statuses: [...HELD], xs: held, tone: 'bad', note: res.exceptions.length ? `${res.exceptions.length} ${res.exceptions.length === 1 ? 'exception' : 'exceptions'} behind them` : 'Cleared by the rules once what holds them is sorted' },
    { key: 'look-rec', label: 'Recoveries still owed by RPs', side: 'rp', statuses: [TO_RECOVER], xs: recover, tone: 'you', note: 'Set against each RP’s next payment' },
    { key: 'look-lapsed', label: 'RP claim windows ended', side: 'rp', statuses: ['Not payable'], xs: lapsed, tone: 'grey', note: 'Not payable until Finance reopens the claim' },
  ].filter((r) => r.xs.length > 0) as Row[];

  const row = (r: Row) => {
    const t = totals(r.xs);
    const empty = !r.xs.length;
    return (
      <li key={r.key}>
        <button type="button" className={`cov2__row${empty ? ' is-empty' : ''}`} onClick={() => onOpen(r.side, [...r.statuses])} aria-label={`${r.label}: ${empty ? 'nothing' : `${aud(t.aud)}, ${t.n} ${t.n === 1 ? 'line' : 'lines'}`}. Open the lines`}>
          <span className={`cov2__dot cov2__dot--${empty ? 'grey' : r.tone}`} aria-hidden="true" />
          <span className="cov2__what">
            <span className="cov2__label">{r.label}</span>
            <span className="cov2__sub">{empty ? 'Nothing' : [r.count ?? `${t.n} ${t.n === 1 ? 'line' : 'lines'}`, r.note].filter(Boolean).join(' · ')}</span>
          </span>
          <span className="cov2__amt">
            <span className="cov2__aud num">{empty ? '—' : aud(t.aud)}</span>
            {!empty && Object.keys(t.by).length > 1 && <span className="cov2__by num">{totalsText(t.by)}</span>}
          </span>
          <Icon name="arrowRight" size={16} className="cov2__go" />
        </button>
      </li>
    );
  };

  const side = (id: string, title: string, lead: string, now: Row[], later: Row[], total: ReturnType<typeof totals>, tone: 'in' | 'out') => (
    <section className={`card cov2__side cov2__side--${tone}`} aria-labelledby={id}>
      <header className="cov2__head">
        <h2 className="cov2__title" id={id}>
          {title}
        </h2>
        <p className="cov2__lead">{lead}</p>
      </header>
      <p className="cov2__total">
        <span className="cov2__total-n num">{aud(total.aud)}</span>
        <span className="cov2__total-k">owed now · {total.n} {total.n === 1 ? 'line' : 'lines'}</span>
      </p>
      <ul className="cov2__rows" aria-label={`${title}: owed now`}>
        {now.map(row)}
      </ul>
      <h3 className="cov2__sub-h">Expected later</h3>
      <ul className="cov2__rows" aria-label={`${title}: expected later`}>
        {later.map(row)}
      </ul>
    </section>
  );

  return (
    <div className="clanding cov2">
      <PageHead title="Commission overview" lead="Where commission money stands today, in AUD at each line’s own rate. Select a row to open its lines." />

      {/* 1. where we stand */}
      <section className="cov2__kpis" aria-label="Where commission money stands">
        <div className="card cov2__kpi">
          <span className="cov2__kpi-k">Owed to GSP by universities</span>
          <span className="cov2__kpi-n num">{aud(inT.aud)}</span>
          <span className="cov2__kpi-s">Overdue, invoiced and ready to invoice</span>
        </div>
        <div className="card cov2__kpi">
          <span className="cov2__kpi-k">Owed by GSP to RPs</span>
          <span className="cov2__kpi-n num">{aud(outT.aud)}</span>
          <span className="cov2__kpi-s">To pay, to approve and to request</span>
        </div>
        <div className="card cov2__kpi cov2__kpi--net">
          <span className="cov2__kpi-k">Difference</span>
          <span className="cov2__kpi-n num">{aud(inT.aud - outT.aud)}</span>
          <span className="cov2__kpi-s">What GSP keeps once both are settled</span>
        </div>
      </section>

      {/* 2. what it's made of */}
      <div className="cov2__sides">
        {side('cl-in', 'Money in, from universities', 'What universities owe GSP, by stage.', inNow, inLater, inT, 'in')}
        {side('cl-out', 'Money out, to RPs', 'What GSP owes RPs, by stage.', outNow, outLater, outT, 'out')}
      </div>

      {/* 3. what's coming */}
      <SixMonths rows={six} />
      {noRate && <p className="cov2__foot">Some lines have no AUD rate in Admin › Currency Exchange, so they count in their own currency only.</p>}

      {/* 4. what needs a look */}
      <section className="card cov2__look" aria-labelledby="cl-look">
        <header className="cov2__head">
          <h2 className="cov2__title" id="cl-look">
            Needs a look
          </h2>
        </header>
        {look.length ? <ul className="cov2__rows">{look.map(row)}</ul> : <p className="cov2__none">Nothing is held, owed back or past its claim window.</p>}
      </section>
    </div>
  );
}

type Six = { m: string; ins: ReturnType<typeof totals>; outs: ReturnType<typeof totals> };

/**
 * The next six months as paired bars (in, out) on one axis, AUD, with the difference under each month; hover or focus
 * a month for its figures and currencies; the same figures as a table one click away.
 */
function SixMonths({ rows }: { rows: Six[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...rows.flatMap((r) => [r.ins.aud, r.outs.aud]));
  // a round top for the axis
  const step = (() => {
    const raw = max / 4;
    const p = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw) ?? raw;
  })();
  const top = step * 4;
  const W = 760,
    H = 240,
    L = 56,
    B = 44,
    T = 12;
  const plotH = H - B - T;
  const band = (W - L) / rows.length;
  const bw = Math.min(28, band / 4);
  const y = (v: number) => T + plotH - (v / top) * plotH;
  const h = hover != null ? rows[hover] : null;
  return (
    <section className="card cov2__six" aria-labelledby="cl-six">
      <header className="cov2__head cov2__head--row">
        <div>
          <h2 className="cov2__title" id="cl-six">
            The next six months
          </h2>
          <p className="cov2__lead">Lines not yet paid, by the month they’re due (or earned, before they’re invoiced). This month includes anything already late.</p>
        </div>
        <div className="cov2__legend">
          {!table && (
            <>
              <span>
                <i className="cov2__key cov2__key--in" /> In, from universities
              </span>
              <span>
                <i className="cov2__key cov2__key--out" /> Out, to RPs
              </span>
            </>
          )}
          <button type="button" className="cov2__switch" aria-pressed={table} onClick={() => setTable((t) => !t)}>
            {table ? 'Show chart' : 'Show as a table'}
          </button>
        </div>
      </header>
      {table ? (
        <div className="clanding__scroll">
          <table className="ttable clanding__six">
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col" className="num">
                  In, from universities
                </th>
                <th scope="col" className="num">
                  Out, to RPs
                </th>
                <th scope="col" className="num">
                  Difference
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ m, ins, outs }) => (
                <tr key={m}>
                  <th scope="row">{monthWords(m)}</th>
                  <td className="num">
                    {ins.n ? aud(ins.aud) : '—'}
                    {ins.n > 0 && <span className="clanding__by">{totalsText(ins.by)}</span>}
                  </td>
                  <td className="num">
                    {outs.n ? aud(outs.aud) : '—'}
                    {outs.n > 0 && <span className="clanding__by">{totalsText(outs.by)}</span>}
                  </td>
                  <td className="num">{ins.n || outs.n ? aud(ins.aud - outs.aud) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="cov2__chart">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`In and out by month, AUD: ${rows.map((r) => `${monthWords(r.m)} in ${aud(r.ins.aud)}, out ${aud(r.outs.aud)}`).join('; ')}`}>
            {[0, 1, 2, 3, 4].map((k) => (
              <g key={k}>
                <line x1={L} x2={W} y1={y(k * step)} y2={y(k * step)} className={k ? 'cov2__grid' : 'cov2__base'} />
                <text x={L - 8} y={y(k * step) + 4} textAnchor="end" className="cov2__tick">
                  {audShort(k * step)}
                </text>
              </g>
            ))}
            {rows.map((r, i) => {
              const cx = L + band * i + band / 2;
              const bar = (v: number, x: number, cls: string) => {
                const top0 = y(v);
                const hh = Math.max(0, T + plotH - top0);
                const rr = Math.min(4, hh);
                // a 4px rounded top, flat on the baseline
                return hh > 0 ? <path className={cls} d={`M${x},${T + plotH} V${top0 + rr} Q${x},${top0} ${x + rr},${top0} H${x + bw - rr} Q${x + bw},${top0} ${x + bw},${top0 + rr} V${T + plotH} Z`} /> : null;
              };
              const net = r.ins.aud - r.outs.aud;
              return (
                <g
                  key={r.m}
                  className={`cov2__month${hover === i ? ' is-on' : ''}`}
                  tabIndex={0}
                  role="button"
                  aria-label={`${monthWords(r.m)}: in ${aud(r.ins.aud)}, out ${aud(r.outs.aud)}, difference ${aud(net)}`}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                >
                  <rect x={L + band * i} y={T} width={band} height={plotH} className="cov2__hit" />
                  {bar(r.ins.aud, cx - bw - 1, 'cov2__bar cov2__bar--in')}
                  {bar(r.outs.aud, cx + 1, 'cov2__bar cov2__bar--out')}
                  <text x={cx} y={H - B + 18} textAnchor="middle" className="cov2__xm">
                    {monthShort(r.m)}
                  </text>
                  <text x={cx} y={H - B + 34} textAnchor="middle" className={`cov2__xnet${net < 0 ? ' is-neg' : ''}`}>
                    {r.ins.n || r.outs.n ? `${net < 0 ? '' : '+'}${audShort(net)}` : '—'}
                  </text>
                </g>
              );
            })}
          </svg>
          {h && (
            <div className="cov2__tip" role="status" style={{ left: `${((L + band * (hover ?? 0) + band / 2) / W) * 100}%` }}>
              <strong>{monthWords(h.m)}</strong>
              <span>
                <i className="cov2__key cov2__key--in" /> In {aud(h.ins.aud)}
              </span>
              {Object.keys(h.ins.by).length > 1 && <span className="cov2__tip-by">{totalsText(h.ins.by)}</span>}
              <span>
                <i className="cov2__key cov2__key--out" /> Out {aud(h.outs.aud)}
              </span>
              {Object.keys(h.outs.by).length > 1 && <span className="cov2__tip-by">{totalsText(h.outs.by)}</span>}
              <span className="cov2__tip-net">Difference {aud(h.ins.aud - h.outs.aud)}</span>
            </div>
          )}
          <p className="cov2__axis-note">AUD. The figure under each month is in minus out.</p>
        </div>
      )}
    </section>
  );
}
