/**
 * Commission overview (Jovial, 14 Dec; Deepesh, 10 Dec): Finance's first page in Commissions. What's coming in from
 * universities and going out to RPs, the next six months of each, and what needs a look, before Commission lines'
 * worklists. Every figure is worked out from the lines as the engine gives them (nothing is typed in), in each line's
 * own currency, with an AUD total from the AUD each line keeps (Admin's rate when it was first kept, or Finance's entry).
 * A figure opens Commission lines on the lines behind it.
 */
import { ACTION_FROM, CHASE, EXPECTED_RP, EXPECTED_UNI, HELD, SETTLED, TO_PAY, TO_RECOVER, IN_REVIEW, money, type Side, type TxStatus } from './model';
import { sumBy, totalsText, type Result, type Tx } from './engine';
import { CommOverview } from './Overview';

/** What's still owed on a line: its amount less what's already come in (a line part paid counts for the rest). */
const owed = (t: Tx) => t.amount - (t.received ?? 0);
const owedAud = (t: Tx) => (t.aud ? (t.aud.aud * owed(t)) / (t.amount || 1) : null);
/** A line's money: by currency, and in AUD (lines with no AUD rate are counted apart). */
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
  const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7)) - 1 + n;
  return `${y + Math.floor(m / 12)}-${String(((m % 12) + 12) % 12 + 1).padStart(2, '0')}`;
};
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthWords = (ym: string) => `${MON[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
/** The quarter a month is in (calendar quarters), as its first and last months. */
const quarterOf = (ym: string) => {
  const m0 = Math.floor((Number(ym.slice(5, 7)) - 1) / 3) * 3 + 1;
  const first = `${ym.slice(0, 4)}-${String(m0).padStart(2, '0')}`;
  return [first, addMonths(first, 2)] as const;
};

/** Lines still to move: not paid, not recovered, not void. */
const open = (t: Tx) => !SETTLED.includes(t.status) && t.amount > 0;
export { open as stillToMove };

type Tile = { key: string; label: string; side: Side; statuses: TxStatus[]; xs: Tx[]; tone: 'you' | 'bad' | 'uni' | 'gsp' | 'grey'; note?: string };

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
  const uniOpen = uni.filter(open);
  const rpOpen = rp.filter(open);
  const moneyIn: Tile[] = [
    { key: 'in-over', label: 'Overdue', side: 'uni', statuses: [...CHASE], xs: of(uni, CHASE), tone: 'bad' },
    { key: 'in-inv', label: 'Invoiced, not yet due', side: 'uni', statuses: ACTION_FROM.record.filter((s) => !CHASE.includes(s as never)) as TxStatus[], xs: of(uni, ACTION_FROM.record.filter((s) => !CHASE.includes(s as never))), tone: 'uni' },
    { key: 'in-ready', label: 'Ready to invoice', side: 'uni', statuses: [...ACTION_FROM.raise] as TxStatus[], xs: of(uni, ACTION_FROM.raise), tone: 'you' },
    { key: 'in-q', label: 'Expected this quarter', side: 'uni', statuses: [EXPECTED_UNI], xs: uni.filter((t) => t.status === EXPECTED_UNI && inMonths(t, q0, q1)), tone: 'grey', note: `${monthWords(q0)} to ${monthWords(q1)}` },
    { key: 'in-nq', label: 'Expected next quarter', side: 'uni', statuses: [EXPECTED_UNI], xs: uni.filter((t) => t.status === EXPECTED_UNI && inMonths(t, nextQ[0], nextQ[1])), tone: 'grey', note: `${monthWords(nextQ[0])} to ${monthWords(nextQ[1])}` },
  ];
  const moneyOut: Tile[] = [
    { key: 'out-pay', label: 'To pay (approved, and overdue to pay)', side: 'rp', statuses: [...TO_PAY], xs: of(rp, TO_PAY), tone: 'gsp' },
    { key: 'out-check', label: 'RP invoices to approve', side: 'rp', statuses: [IN_REVIEW], xs: of(rp, [IN_REVIEW]), tone: 'you', note: `${toCheck} ${toCheck === 1 ? 'invoice' : 'invoices'}` },
    { key: 'out-req', label: 'Lines to request', side: 'rp', statuses: [...ACTION_FROM.request] as TxStatus[], xs: of(rp, ACTION_FROM.request), tone: 'you' },
    { key: 'out-nq', label: 'Expected next quarter', side: 'rp', statuses: [...EXPECTED_RP], xs: rp.filter((t) => EXPECTED_RP.includes(t.status as never) && inMonths(t, nextQ[0], nextQ[1])), tone: 'grey', note: `${monthWords(nextQ[0])} to ${monthWords(nextQ[1])}` },
  ];
  const held = res.txs.filter((t) => HELD.includes(t.status));
  const recover = rp.filter((t) => t.status === TO_RECOVER);
  const lapsed = rp.filter((t) => t.claimLapsed);
  const look: Tile[] = [
    { key: 'look-held', label: 'Held lines', side: held.some((t) => t.side === 'uni') ? 'uni' : 'rp', statuses: [...HELD], xs: held, tone: 'bad', note: res.exceptions.length ? `${res.exceptions.length} ${res.exceptions.length === 1 ? 'exception' : 'exceptions'} behind them` : undefined },
    { key: 'look-rec', label: 'Recoveries still owed', side: 'rp', statuses: [TO_RECOVER], xs: recover, tone: 'you' },
  ];
  // the next six months: what comes in and goes out each month, by when each line is due (or earned)
  const months = Array.from({ length: 6 }, (_, i) => addMonths(thisMonth, i));
  const rows = months.map((m) => {
    const ins = totals(uniOpen.filter((t) => monthKey(dayOf(t)) === m || (m === thisMonth && monthKey(dayOf(t)) < m)));
    const outs = totals(rpOpen.filter((t) => monthKey(dayOf(t)) === m || (m === thisMonth && monthKey(dayOf(t)) < m)));
    return { m, ins, outs };
  });
  const audText = (n: number) => money(Math.round(n * 100) / 100, 'AUD');
  const tile = (t: Tile) => {
    const tt = totals(t.xs);
    return (
      <button key={t.key} type="button" className={`atile itile itile--${t.xs.length ? t.tone : 'grey'}`} onClick={() => onOpen(t.side, [...t.statuses])}>
        <span className="atile__n num">{t.xs.length ? audText(tt.aud) : '—'}</span>
        <span className="atile__label">{t.label}</span>
        <span className="itile__sub">{t.xs.length ? `${tt.n} ${tt.n === 1 ? 'line' : 'lines'} · ${totalsText(tt.by)}` : 'Nothing'}{t.note ? ` · ${t.note}` : ''}</span>
      </button>
    );
  };
  return (
    <div className="clanding">
      <section className="card irsec" aria-labelledby="cl-in">
        <div className="irsec__head">
          <div className="irsec__t">
            <h2 className="irsec__title" id="cl-in">
              Money in, from universities
            </h2>
            <p className="irsec__note">What universities owe GSP and what’s coming. In AUD, with each currency underneath. Click a figure to see its lines.</p>
          </div>
        </div>
        <div className="atiles itiles" role="group" aria-label="Money in, from universities">
          {moneyIn.map(tile)}
        </div>
      </section>
      <section className="card irsec" aria-labelledby="cl-out">
        <div className="irsec__head">
          <div className="irsec__t">
            <h2 className="irsec__title" id="cl-out">
              Money out, to RPs
            </h2>
            <p className="irsec__note">What GSP owes RPs and what’s coming once universities pay.</p>
          </div>
        </div>
        <div className="atiles itiles" role="group" aria-label="Money out, to RPs">
          {moneyOut.map(tile)}
        </div>
      </section>
      <section className="card irsec" aria-labelledby="cl-six">
        <div className="irsec__head">
          <div className="irsec__t">
            <h2 className="irsec__title" id="cl-six">
              The next six months
            </h2>
            <p className="irsec__note">Lines not yet paid, by the month they’re due (or earned, before they’re invoiced). This month includes anything already late.</p>
          </div>
        </div>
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
                    {ins.n ? audText(ins.aud) : '—'}
                    {ins.n > 0 && <span className="clanding__by">{totalsText(ins.by)}</span>}
                  </td>
                  <td className="num">
                    {outs.n ? audText(outs.aud) : '—'}
                    {outs.n > 0 && <span className="clanding__by">{totalsText(outs.by)}</span>}
                  </td>
                  <td className="num">{ins.n || outs.n ? audText(ins.aud - outs.aud) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.some((r) => r.ins.noRate || r.outs.noRate) && <p className="irsec__note">Some lines have no AUD rate in Admin › Currency exchange, so they’re in their own currency only.</p>}
      </section>
      <section className="card irsec" aria-labelledby="cl-look">
        <div className="irsec__head">
          <div className="irsec__t">
            <h2 className="irsec__title" id="cl-look">
              Needs a look
            </h2>
            {lapsed.length > 0 && <p className="irsec__note">{`${lapsed.length} RP ${lapsed.length === 1 ? 'line’s' : 'lines’'} claim window has ended.`}</p>}
          </div>
        </div>
        <div className="atiles itiles" role="group" aria-label="Needs a look">
          {look.map(tile)}
        </div>
      </section>
      <CommOverview res={res} toCheck={toCheck} onOpen={onOpen} />
    </div>
  );
}
