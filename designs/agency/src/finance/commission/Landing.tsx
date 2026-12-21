/**
 * Commission overview (Jovial, 14 Dec; Deepesh, 10 Dec; redrawn 14 Dec late: "I'm not liking the UI of it").
 * Finance's first page in Commissions, answering in order:
 * 1. Where do we stand today? Owed to GSP and owed by GSP (two figures; no Difference, Jovial 15 Dec).
 * 2. What is it made of? Money in and money out side by side, one row per stage (lines, AUD, each currency), and
 *    what's expected later, a click away from its lines.
 * 3. What's coming? The next six months as paired bars, in against out; then the same months by university or by RP
 *    (Jovial, 15 Dec 09:37: what each university should pay, what GSP should pay each RP, month by month).
 * 4. What needs a look? Only what has something in it.
 * Every figure is worked out from the lines as the engine gives them (nothing typed in), in AUD from the AUD each line
 * keeps (Admin's rate when it was first kept, or Finance's entry), with each currency underneath.
 */
import { useState, type ReactNode } from 'react';
import { ACTION_FROM, CHASE, EXPECTED_RP, EXPECTED_UNI, HELD, OVERVIEW_PERIODS, OVERVIEW_PERIOD_DEFAULT, SETTLED, TO_PAY, TO_RECOVER, SENT_BACK, IN_REVIEW, money, type Side, type TxStatus } from './model';
import { sumBy, totalsText, type Result, type Tx } from './engine';
import { PageHead, Pill, type Tone as PillTone } from '../../institution/records/parts';
import { Icon } from '../../components/Icon';
import { Seg } from '../../admin/dashboards/shared';
import { SelectMenu } from '../../components/SelectMenu';
import { MultiPick } from '../../components/MultiPick';
import { ctxRps, ctxUnis, ipName } from './store';
import '../../admin/dashboards/dashboards.css';
import './overview-n.css';

/** What's still owed on a line: its amount less what's already come in. */
// Jovial, 17 Dec (B15): a recovery partly set off counts only what's still to recover
const owed = (t: Tx) => t.amount - (t.received ?? 0) + (t.recovered ?? 0);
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
/** The number without its currency, for a figure that sets "AUD" small before it (as Nesil's Finance tiles). */
const audNum = (n: number) => money(Math.round(n * 100) / 100, '').replace(/^(−?) /, '$1');
/** A row's colour as one of Nesil's status pills. */
const PILL_TONE: Record<Tone, PillTone> = { you: 'you', bad: 'bad', uni: 'uni', gsp: 'gsp', grey: 'grey' };
/** "AUD 66.7k": a compact figure for the chart's labels. */
const audShort = (n: number) => {
  const a = Math.abs(n);
  const s = a >= 1_000_000 ? `${(a / 1_000_000).toFixed(1)}m` : a >= 1000 ? `${(a / 1000).toFixed(a >= 100_000 ? 0 : 1)}k` : `${Math.round(a)}`;
  return `${n < 0 ? '−' : ''}${s}`;
};

export function CommLanding({ res, today, toCheck, onOpen, onOpenLines }: { res: Result; today: string; toCheck: number; onOpen: (side: Side, statuses: string[]) => void; /** Opens Commission lines on exactly these lines (a cell of By university / By RP). */ onOpenLines?: (side: Side, ids: string[], title: string) => void }) {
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

  // the months chosen (Jovial, 15 Dec 09:56: 3 to 24 months, ahead or back). Ahead: lines not yet settled, by when each
  // is due (or earned), this month taking anything already late. Back: every line that was due in each month, settled or not.
  const [periodKey, setPeriodKey] = useState(OVERVIEW_PERIOD_DEFAULT);
  const period = OVERVIEW_PERIODS.find((x) => x.key === periodKey) ?? OVERVIEW_PERIODS[0];
  const uniOpen = period.past ? uni : uni.filter(open);
  const rpOpen = period.past ? rp : rp.filter(open);
  const months = Array.from({ length: period.months }, (_, i) => addMonths(thisMonth, period.past ? i - period.months : i));
  const inMonthOf = (m: string) => (t: Tx) => monthKey(dayOf(t)) === m || (!period.past && m === thisMonth && !!dayOf(t) && monthKey(dayOf(t)) < m);
  const six = months.map((m) => ({ m, ins: totals(uniOpen.filter(inMonthOf(m))), outs: totals(rpOpen.filter(inMonthOf(m))) }));
  const periodPick = (id: string) => (
    <div className="ovn-period">
      <SelectMenu id={id} label="Months" value={period.key} options={OVERVIEW_PERIODS.map((x) => ({ value: x.key, label: x.label, group: x.group }))} onChange={setPeriodKey} />
    </div>
  );

  // needs a look: only what has something in it
  const held = res.txs.filter((t) => HELD.includes(t.status));
  const recover = rp.filter((t) => t.status === TO_RECOVER);
  const lapsed = rp.filter((t) => t.claimLapsed);
  const look: Row[] = [
    // Jovial, 16 Dec: Nesil's four rows (held university lines, RP lines on hold, sent back to RPs, to recover), then ours
    { key: 'look-held', label: 'Held lines', side: 'uni', statuses: [HELD[0]], xs: held.filter((t) => t.side === 'uni'), tone: 'bad', note: 'Universities’ lines: the terms or key details need fixing' },
    { key: 'look-hold', label: 'RP lines on hold', side: 'rp', statuses: [HELD[1]], xs: rp.filter((t) => t.status === HELD[1]), tone: 'bad', note: 'Waiting for their university line' },
    { key: 'look-back', label: 'Re-upload invoice', side: 'rp', statuses: [SENT_BACK], xs: rp.filter((t) => t.status === SENT_BACK), tone: 'bad', note: 'Waiting for a new invoice' },
    { key: 'look-rec', label: 'To recover from RPs', side: 'rp', statuses: [TO_RECOVER], xs: recover, tone: 'you', note: 'Their share of a university clawback or credit note' },
    { key: 'look-lapsed', label: 'RP claim windows ended', side: 'rp', statuses: ['Not payable'], xs: lapsed, tone: 'grey', note: 'Not payable until Finance reopens the claim' },
  ].filter((r) => r.xs.length > 0) as Row[];

  const row = (r: Row, pill = false) => {
    const t = totals(r.xs);
    const empty = !r.xs.length;
    const count = r.count ?? `${t.n} ${t.n === 1 ? 'line' : 'lines'}`;
    return (
      <li key={r.key}>
        <button type="button" className={`ovn-row${empty ? ' is-empty' : ''}`} onClick={() => onOpen(r.side, [...r.statuses])} aria-label={`${r.label}: ${empty ? 'nothing' : `${aud(t.aud)}, ${t.n} ${t.n === 1 ? 'line' : 'lines'}`}. Open the lines`}>
          {!pill && <span className={`ovn-dot ovn-dot--${empty ? 'grey' : r.tone}`} aria-hidden="true" />}
          <span className="ovn-row__what">
            <span className="ovn-row__label">
              {r.label}
              {pill && !empty && <Pill tone={PILL_TONE[r.tone]}>{count}</Pill>}
            </span>
            <span className="dov__sub">{empty ? 'Nothing' : [pill ? '' : count, r.note].filter(Boolean).join(' · ')}</span>
          </span>
          <span className="ovn-row__amt">
            <span className="ovn-row__aud num">{empty ? '—' : aud(t.aud)}</span>
            {!empty && (Object.keys(t.by).length > 1 || !t.by.AUD) && <span className="dov__sub ovn-row__by num">{totalsText(t.by)}</span>}
          </span>
          <Icon name="chevronRight" size={16} className="dov__go ovn-row__go" />
        </button>
      </li>
    );
  };

  const side = (id: string, title: string, lead: string, now: Row[], later: Row[], total: ReturnType<typeof totals>, tone: 'in' | 'out') => (
    <section className={`card ovn-card ovn-side ovn-side--${tone}`} aria-labelledby={id}>
      <div className="dov__uhead">
        <div>
          <h2 className="dov__h ovn-h" id={id}>
            <span className={`ovn-key ovn-key--${tone}`} aria-hidden="true" />
            {title}
          </h2>
          <p className="dov__clead">{lead}</p>
        </div>
      </div>
      <p className="ovn-total">
        <span className="ovn-total__n num">
          <span className="unit">AUD</span> {audNum(total.aud)}
        </span>
        <span className="dov__line">
          owed now · {total.n} {total.n === 1 ? 'line' : 'lines'}
        </span>
      </p>
      <ul className="ovn-rows" aria-label={`${title}: owed now`}>
        {now.map((r) => row(r))}
      </ul>
      <h3 className="ovn-subh">Expected later</h3>
      <ul className="ovn-rows" aria-label={`${title}: expected later`}>
        {later.map((r) => row(r))}
      </ul>
    </section>
  );

  // the three figures, as her Overview's steps: a label, the number, one line; the first two open their lines
  const figs = [
    { k: 'in', label: 'Owed to GSP by universities', n: inT.aud, line: 'Overdue, invoiced and ready to invoice', open: () => onOpen('uni', [...new Set(inNow.flatMap((r) => r.statuses))]) },
    { k: 'out', label: 'Owed by GSP to RPs', n: outT.aud, line: 'To pay, to approve and to request', open: () => onOpen('rp', [...new Set(outNow.flatMap((r) => r.statuses))]) },
    // Jovial, 15 Dec 09:36: no Difference (in minus out) on the overview
  ];

  return (
    <div className="ipage ovn">
      <PageHead title="Commission overview" lead="Where commission money stands today, in AUD at each line’s own rate. Select a row to open its lines." />

      {/* 1. where we stand */}
      <section className="card dov__flow ovn-figs" aria-label="Where commission money stands">
        <div className="dov__steps ovn-figs__steps">
          {figs.map((f) => {
            const body = (
              <>
                <span className="dov__label">
                  {f.label}
                  <Icon name="chevronRight" size={16} className="dov__go" />
                </span>
                <span className="dov__n num ovn-fig__n">
                  <span className="unit">AUD</span> {audNum(f.n)}
                </span>
                <span className="dov__line">{f.line}</span>
              </>
            );
            return (
              <button key={f.k} type="button" className="dov__step ovn-fig" onClick={f.open}>
                {body}
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. what it's made of */}
      <div className="ovn-sides">
        {side('cl-in', 'Money in, from universities', 'What universities owe GSP, by stage.', inNow, inLater, inT, 'in')}
        {side('cl-out', 'Money out, to RPs', 'What GSP owes RPs, by stage.', outNow, outLater, outT, 'out')}
      </div>

      {/* 3. what's coming */}
      <SixMonths rows={six} period={period} pick={periodPick('cl-period')} />
      <ByWho months={months} uni={uniOpen} rp={rpOpen} inMonthOf={inMonthOf} period={period} pick={periodPick('cl-period-who')} onOpenLines={onOpenLines} />

      {/* 4. what needs a look */}
      <section className="card ovn-card ovn-look" aria-labelledby="cl-look">
        <div className="dov__uhead">
          <div>
            <h2 className="dov__h" id="cl-look">
              Needs a look
            </h2>
            <p className="dov__clead">Only what has something in it. A row opens its lines.</p>
          </div>
        </div>
        {look.length ? <ul className="ovn-rows">{look.map((r) => row(r, true))}</ul> : <p className="dov__none">Nothing is held, owed back or past its claim window.</p>}
      </section>
    </div>
  );
}

type Six = { m: string; ins: ReturnType<typeof totals>; outs: ReturnType<typeof totals> };

/**
 * Jovial, 15 Dec 09:37: the next six months by university (what each should pay GSP) or by RP (what GSP should pay
 * each), one row each, a column per month and the six months' total, in AUD with each currency under it; biggest
 * first, 10 a page. A cell opens Commission lines on its lines (where the role has Commission lines).
 */
type Period = (typeof OVERVIEW_PERIODS)[number];
function ByWho({ months, uni, rp, inMonthOf, period, pick, onOpenLines }: { months: string[]; uni: Tx[]; rp: Tx[]; inMonthOf: (m: string) => (t: Tx) => boolean; period: Period; pick: ReactNode; onOpenLines?: (side: Side, ids: string[], title: string) => void }) {
  const [who, setWho] = useState<'uni' | 'rp'>('uni');
  const [page, setPage] = useState(0);
  // Jovial, 15 Dec 13:08: University, Destination and Institution partner filters on universities; Sales region on RPs.
  // Options come from the lines shown (their universities and RPs), never a fixed list.
  const [fUni, setFUni] = useState<string[]>([]);
  const [fDest, setFDest] = useState<string[]>([]);
  const [fIp, setFIp] = useState<string[]>([]);
  const [fReg, setFReg] = useState<string[]>([]);
  const unis = ctxUnis();
  const rps = ctxRps();
  const uniOf = (id: string) => unis.find((u) => u.id === id);
  const ipLabel = (id: string) => (uniOf(id)?.ip ? ipName(uniOf(id)!.ip) : 'Direct with the university');
  const regionOf = (id: string) => rps.find((r) => r.id === id)?.region ?? '';
  const sorted = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();
  const optUni = sorted(uni.map((t) => t.uniName));
  const optDest = sorted(uni.map((t) => uniOf(t.uni)?.country ?? ''));
  const optIp = sorted(uni.map((t) => ipLabel(t.uni)));
  const optReg = sorted(rp.map((t) => regionOf(t.rp)));
  const passes = (t: Tx) =>
    who === 'uni'
      ? (!fUni.length || fUni.includes(t.uniName)) && (!fDest.length || fDest.includes(uniOf(t.uni)?.country ?? '')) && (!fIp.length || fIp.includes(ipLabel(t.uni)))
      : !fReg.length || fReg.includes(regionOf(t.rp));
  const xs = (who === 'uni' ? uni : rp).filter(passes);
  const filtering = who === 'uni' ? fUni.length + fDest.length + fIp.length > 0 : fReg.length > 0;
  const clear = () => (setFUni([]), setFDest([]), setFIp([]), setFReg([]), setPage(0));
  const inMonth = (t: Tx, m: string) => inMonthOf(m)(t);
  const inSix = (t: Tx) => months.some((m) => inMonth(t, m));
  const keyOf = (t: Tx) => (who === 'uni' ? t.uni : t.rp);
  const nameOf = (t: Tx) => (who === 'uni' ? t.uniName : t.rpName);
  const groups = [...new Set(xs.filter(inSix).map(keyOf))].map((k) => {
    const mine = xs.filter((t) => keyOf(t) === k && inSix(t));
    return { k, name: nameOf(mine[0]), cells: months.map((m) => mine.filter((t) => inMonth(t, m))), all: mine, total: totals(mine) };
  }).sort((a, b) => b.total.aud - a.total.aud || a.name.localeCompare(b.name));
  const [per, setPer] = useState(10);
  const pages = Math.max(1, Math.ceil(groups.length / per));
  const shown = groups.slice(page * per, page * per + per);
  const cell = (ts: Tx[], title: string) => {
    const t = totals(ts);
    if (!ts.length) return <span className="dov__sub">—</span>;
    const body = (
      <>
        <span className="num ovn-who__aud">{aud(t.aud)}</span>
        {/* each currency on its own line, so a cell never runs into the next (Jovial, 15 Dec 09:55) */}
        {Object.keys(t.by).length > 1 || !t.by.AUD
          ? Object.entries(t.by).map(([c, v]) => (
              <span key={c} className="dov__sub num ovn-who__cur">
                {money(v as number, c)}
              </span>
            ))
          : null}
      </>
    );
    return onOpenLines ? (
      <button type="button" className="ovn-who__cell" onClick={() => onOpenLines(who, ts.map((x) => x.id), title)} aria-label={`${title}: ${aud(t.aud)}, ${ts.length} ${ts.length === 1 ? 'line' : 'lines'}. Open the lines`}>
        {body}
      </button>
    ) : (
      body
    );
  };
  return (
    <section className="card ovn-card ovn-who" aria-labelledby="cl-who">
      <div className="dov__uhead">
        <div>
          <h2 className="dov__h" id="cl-who">
            {who === 'uni' ? 'By university' : 'By RP'}
          </h2>
          <p className="dov__clead">{period.past
              ? who === 'uni'
                ? `What each university was due to pay GSP in the ${period.label.toLowerCase()}, settled or not.`
                : `What GSP was due to pay each RP in the ${period.label.toLowerCase()}, settled or not.`
              : who === 'uni'
                ? `What each university should pay GSP in the ${period.label.toLowerCase()}, by when each line is due; anything overdue counts in this month.`
                : `What GSP should pay each RP in the ${period.label.toLowerCase()}, by when each line is due; anything overdue counts in this month.`}{' '}
            AUD.
          </p>
        </div>
        <div className="ovn-heads">
        {pick}
        <Seg
          label="Show by"
          value={who}
          onChange={(v) => (setWho(v as 'uni' | 'rp'), setPage(0))}
          opts={[
            ['uni', 'Universities'],
            ['rp', 'RPs'],
          ]}
        />
        </div>
      </div>
      <div className="ovn-who__filters">
        {who === 'uni' ? (
          <>
            <MultiPick id="cl-who-uni" label="Universities" value={fUni} options={optUni} onChange={(x) => (setFUni(x), setPage(0))} empty="All universities" search />
            <MultiPick id="cl-who-dest" label="Destinations" value={fDest} options={optDest} onChange={(x) => (setFDest(x), setPage(0))} empty="All destinations" />
            <MultiPick id="cl-who-ip" label="Institution partners" value={fIp} options={optIp} onChange={(x) => (setFIp(x), setPage(0))} empty="All institution partners" search />
          </>
        ) : (
          <MultiPick id="cl-who-reg" label="Sales regions" value={fReg} options={optReg} onChange={(x) => (setFReg(x), setPage(0))} empty="All sales regions" search />
        )}
        {filtering && (
          <button type="button" className="btn btn--link" onClick={clear}>
            Clear filters
          </button>
        )}
      </div>
      {groups.length ? (
        <div className="ovn-scroll">
          <table className="dov__utab ovn-whotab">
            <thead>
              <tr>
                <th scope="col">{who === 'uni' ? 'University' : 'RP'}</th>
                {months.map((m) => (
                  <th scope="col" key={m} className="n">
                    {monthWords(m)}
                  </th>
                ))}
                <th scope="col" className="n">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((g) => (
                <tr key={g.k}>
                  <th scope="row">{g.name}</th>
                  {g.cells.map((ts, i) => (
                    <td key={months[i]} className="n">
                      {cell(ts, `${g.name}, ${monthWords(months[i])}`)}
                    </td>
                  ))}
                  <td className="n ovn-who__total">{cell(g.all, `${g.name}, ${period.label.toLowerCase()}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {groups.length > 10 && (
            <div className="ovn-who__pager">
              <SelectMenu id="cl-who-per" label="Rows per page" value={String(per)} options={[10, 25, 50].map((n) => ({ value: String(n), label: `${n} a page` }))} onChange={(v) => (setPer(Number(v)), setPage(0))} />
              <span className="dov__sub">
                {page * per + 1}–{Math.min(groups.length, page * per + per)} of {groups.length}
              </span>
              <button type="button" className="btn btn--link" disabled={page === 0} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              <button type="button" className="btn btn--link" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>
                Next
              </button>
            </div>
          )}
        </div>
      ) : (
        <p className="dov__none">{filtering ? 'Nothing matches these filters.' : who === 'uni' ? `No university money due in the ${period.label.toLowerCase()}.` : `Nothing due to RPs in the ${period.label.toLowerCase()}.`}</p>
      )}
    </section>
  );
}

/**
 * The next six months as paired bars (in, out) on one axis, AUD, with the difference under each month; hover or focus
 * a month for its figures and currencies; the same figures as a table one click away (Nesil's Chart / Table switch).
 */
function SixMonths({ rows, period, pick }: { rows: Six[]; period: Period; pick: ReactNode }) {
  const [hover, setHover] = useState<number | null>(null);
  const [view, setView] = useState<'chart' | 'table'>('chart');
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
    B = 28,
    T = 12;
  const plotH = H - B - T;
  const band = (W - L) / rows.length;
  const bw = Math.min(28, band / 4);
  const y = (v: number) => T + plotH - (v / top) * plotH;
  const h = hover != null ? rows[hover] : null;
  return (
    <section className="card ovn-card ovn-six" aria-labelledby="cl-six">
      <div className="dov__uhead">
        <div>
          <h2 className="dov__h" id="cl-six">
            Money in and out, month by month
          </h2>
          <p className="dov__clead">
            {period.past
              ? `${period.label}: every line that was due in each month, settled or not.`
              : `${period.label}: lines not yet paid, by the month they’re due (or earned, before they’re invoiced). This month includes anything already late.`}
          </p>
        </div>
        <div className="ovn-heads">
        {pick}
        <Seg
          id="cl-six-view"
          label="Show the months as"
          value={view}
          onChange={(v) => (setView(v), setHover(null))}
          opts={[
            ['chart', 'Chart'],
            ['table', 'Table'],
          ]}
        />
        </div>
      </div>
      {view === 'table' ? (
        <div className="ovn-scroll">
          <table className="dov__utab ovn-sixtab">
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col">In, from universities</th>
                <th scope="col">Out, to RPs</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ m, ins, outs }) => (
                <tr key={m}>
                  <th scope="row">{monthWords(m)}</th>
                  <td>
                    <span className="num">{ins.n ? aud(ins.aud) : '—'}</span>
                    {ins.n > 0 && <span className="dov__sub num">{totalsText(ins.by)}</span>}
                  </td>
                  <td>
                    <span className="num">{outs.n ? aud(outs.aud) : '—'}</span>
                    {outs.n > 0 && <span className="dov__sub num">{totalsText(outs.by)}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="ovn-chart">
          <ul className="ovn-legend" aria-label="Key">
            <li>
              <span className="ovn-key ovn-key--in" aria-hidden="true" /> In, from universities
            </li>
            <li>
              <span className="ovn-key ovn-key--out" aria-hidden="true" /> Out, to RPs
            </li>
          </ul>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`In and out by month, AUD: ${rows.map((r) => `${monthWords(r.m)} in ${aud(r.ins.aud)}, out ${aud(r.outs.aud)}`).join('; ')}`}>
            {[0, 1, 2, 3, 4].map((k) => (
              <g key={k}>
                <line x1={L} x2={W} y1={y(k * step)} y2={y(k * step)} className={k ? 'ovn-grid' : 'ovn-base'} />
                <text x={L - 8} y={y(k * step) + 4} textAnchor="end" className="ovn-tick">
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
              return (
                <g
                  key={r.m}
                  className={`ovn-month${hover === i ? ' is-on' : ''}`}
                  tabIndex={0}
                  role="button"
                  aria-label={`${monthWords(r.m)}: in ${aud(r.ins.aud)}, out ${aud(r.outs.aud)}`}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                >
                  <rect x={L + band * i} y={T} width={band} height={plotH} rx={8} className="ovn-hit" />
                  {bar(r.ins.aud, cx - bw - 1, 'ovn-bar ovn-bar--in')}
                  {bar(r.outs.aud, cx + 1, 'ovn-bar ovn-bar--out')}
                  <text x={cx} y={H - B + 18} textAnchor="middle" className="ovn-xm">
                    {rows.length <= 12 || i % Math.ceil(rows.length / 12) === 0 ? monthShort(r.m) : ''}
                  </text>
                </g>
              );
            })}
          </svg>
          {h && (
            <div className="ovn-tip" role="status" style={{ left: `${((L + band * (hover ?? 0) + band / 2) / W) * 100}%` }}>
              <strong>{monthWords(h.m)}</strong>
              <span>
                <span className="ovn-key ovn-key--in" aria-hidden="true" /> In <span className="num">{aud(h.ins.aud)}</span>
              </span>
              {Object.keys(h.ins.by).length > 1 && <span className="ovn-tip__by num">{totalsText(h.ins.by)}</span>}
              <span>
                <span className="ovn-key ovn-key--out" aria-hidden="true" /> Out <span className="num">{aud(h.outs.aud)}</span>
              </span>
              {Object.keys(h.outs.by).length > 1 && <span className="ovn-tip__by num">{totalsText(h.outs.by)}</span>}
            </div>
          )}
          <p className="dov__line ovn-axis">AUD.</p>
        </div>
      )}
    </section>
  );
}
