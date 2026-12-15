/**
 * Where everything is (1 Dec, Jovial with the commissions team): the supervisor's view on Commission lines' To do,
 * one row per side with a tile per stage: how many lines, and how much by currency. Every count is read from the lines
 * as the engine works them out (and the RP invoices to check from the store); a tile opens All lines on that stage.
 */
import { ACTION_FROM, CHASE, TO_PAY, type Side } from './model';
import { sumBy, totalsText, type Result, type Tx } from './engine';
import '../../admin/dashboards/dashboards.css';
import './overview-n.css';

/** What a My work task opens on Commission lines: All lines filtered, or To do's worklists. */
/** 15 Dec (Jovial): `ids` and `title`: a dashboard amount's own lines, with a chip naming where they came from. */
export type LinesStart = { side: Side; who: string[]; statuses: string[]; key: number; ids?: string[]; title?: string };

type Stage = { key: string; label: string; side: Side; statuses: readonly string[]; n?: number; tone: 'you' | 'bad' | 'uni' | 'gsp' };

/** The stages each side's work passes through, from the model's status lists. */
const STAGES: Stage[] = [
  { key: 'u-ready', label: 'Ready to invoice', side: 'uni', statuses: ACTION_FROM.raise, tone: 'you' },
  { key: 'u-invoiced', label: 'Invoiced, not paid yet', side: 'uni', statuses: ACTION_FROM.record.filter((s) => !CHASE.includes(s)), tone: 'uni' },
  { key: 'u-chase', label: 'Overdue', side: 'uni', statuses: CHASE, tone: 'bad' },
  { key: 'r-request', label: 'Lines to request from RPs', side: 'rp', statuses: ACTION_FROM.request, tone: 'you' },
  { key: 'r-check', label: 'RP invoices to approve', side: 'rp', statuses: ['Invoice in review'], tone: 'you' },
  { key: 'r-pay', label: 'RP payments due', side: 'rp', statuses: TO_PAY, tone: 'gsp' },
];

const rpsText = (xs: Tx[]) => {
  const n = new Set(xs.map((t) => t.rp)).size;
  return `${n} ${n === 1 ? 'RP' : 'RPs'}`;
};

export function CommOverview({ res, toCheck, onOpen }: { res: Result; toCheck: number; onOpen: (side: Side, statuses: string[]) => void }) {
  // QA round 3 (B5): a tile counts exactly the lines its list shows (credits and credit notes too), so the two agree
  const of = (st: Stage) => res.txs.filter((t: Tx) => t.side === st.side && st.statuses.includes(t.status));
  const row = (side: Side, title: string) => {
    const stages = STAGES.filter((st) => st.side === side).map((st) => {
      const xs = of(st);
      // RP invoices to approve: the invoices, not their lines
      return { st, xs, n: st.key === 'r-check' ? toCheck : xs.length };
    });
    const all = stages.reduce((t, s) => t + s.xs.length, 0);
    return (
      <div className="cov__row">
        <h3 className="ovn-stages__side">{title}</h3>
        {/* Nesil's stage tiles (Commission lines, 14 Dec): a dot and the stage, the number, and a bar of its share */}
        <div className="ovn-stages" role="group" aria-label={title}>
          {stages.map(({ st, xs, n }) => (
            <button key={st.key} type="button" className={`ovn-stage ovn-stage--${n ? st.tone : 'grey'}`} onClick={() => onOpen(st.side, [...st.statuses])}>
              <span className="ovn-stage__top">
                <span className="ovn-stage__dot" aria-hidden="true" />
                <span className="ovn-stage__label">{st.label}</span>
              </span>
              <span className="ovn-stage__n num">{n.toLocaleString('en-GB')}</span>
              <span className="ovn-stage__bar" aria-hidden="true">
                <span style={{ width: `${all ? Math.round((xs.length / all) * 100) : 0}%` }} />
              </span>
              {/* QA r3b (N10): a tile that counts lines says how many RPs they're with (My work has one task per RP) */}
              <span className="ovn-stage__sub num">{xs.length ? `${st.side === 'rp' && st.key !== 'r-check' ? `${rpsText(xs)} · ` : ''}${totalsText(sumBy(xs))}` : 'Nothing'}</span>
            </button>
          ))}
        </div>
      </div>
    );
  };
  return (
    <section className="card cov ovn-card" aria-labelledby="cov-h">
      <div className="dov__uhead">
        <div>
          <h2 className="dov__h" id="cov-h">
            Where everything is
          </h2>
          <p className="dov__clead">Every line by stage, both sides. Click a stage to see its lines.</p>
        </div>
      </div>
      {row('uni', 'Universities → GSP')}
      {row('rp', 'GSP → RPs')}
    </section>
  );
}
