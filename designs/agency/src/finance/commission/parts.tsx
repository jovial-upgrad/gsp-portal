import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { recoveryLeft, typeOf } from './lines';
import { Icon } from '../../components/Icon';
import { PreviewSheet, downloadDoc } from '../../components/DocView';
import { Sheet } from '../../components/Sheet';
import { downloadInvoice, invoiceHtml, type InvoiceDoc } from './invoice';
import { TextInput } from '../../components/forms';
import { Fold, Pill } from '../../institution/records/parts';
import type { Tx } from './engine';
import { recordClass, ASKED_RP, IN_REVIEW, READY_RP, READY_UNI, RP_ESTIMATE, STATUS_TONE, TO_RECOVER, rpLabel, dayText, money, pct, sizeText, type Band, type FileRef, type Log, type Step, type TxStatus } from './model';
import { useComm } from './store';
import { todayIso } from '../../institution/data/records';
import './commission.css';

/**
 * Where Commissions goes from a Commission tab (Jovial, 9 Nov): its role's portal gives this, so only Commissions (GSP ·
 * Finance) sees "Edit in Setup"; every other role reads the tabs without them.
 */
export type CommNav = { setup: (tab: SetupTab, open?: string) => void; rp?: (id: string) => void; app?: (id: string) => void; /** An institution partner's Documents (2 Dec, A1: the contract lives there). */ ip?: (id: string) => void };
export type SetupTab = 'rps' | 'agreements' | 'notices' | 'terms' | 'groups' | 'mps' | 'settings';
const NavCtx = createContext<CommNav | null>(null);
export const CommNavProvider = ({ nav, children }: { nav: CommNav; children: ReactNode }) => <NavCtx.Provider value={nav}>{children}</NavCtx.Provider>;
export const useCommNav = () => useContext(NavCtx);

/**
 * Jovial, 3 Dec (R281, R282): the words for a short payment. GSP's views: the university line paid less and how it was
 * settled, and an RP line reduced with its working. The RP's own view says it was reduced, without GSP's amounts (GSP's
 * invoice to the university is never shown to the RP).
 */
export const shortWords = (t: Pick<Tx, 'shortPaid' | 'currency'>) =>
  t.shortPaid ? `Paid less: ${money(t.shortPaid.paid, t.currency)} of ${money(t.shortPaid.invoiced, t.currency)}, ${t.shortPaid.path === 'edit' ? 'edited down before export (no credit note)' : `credited on ${t.shortPaid.credit ?? `CN-${t.shortPaid.invoice}`} and invoiced again`}` : '';
export const reducedWords = (t: Pick<Tx, 'reduced'>, rpView = false) =>
  !t.reduced ? '' : rpView ? `Reduced to ${pct(t.reduced.pct)}: the university paid less than GSP invoiced` : `Reduced to ${pct(t.reduced.pct)} because the university paid ${money(t.reduced.paid, t.reduced.currency)} of ${money(t.reduced.invoiced, t.reduced.currency)}`;

/** A line's status; `rpView`: as the RP reads it (Jovial, 18 Dec: Expected before its invoice is asked for, then Invoice requested). */
/**
 * Jovial, 18 Dec: a frame that switches between its rows and its form keeps its top where it was on screen, whatever
 * the change in height (no jump on Edit, Cancel or Save). Pass whether it's editing; put the ref on the frame.
 */
export function useKeepTop<T extends HTMLElement = HTMLElement>(editing: boolean) {
  const ref = useRef<T>(null);
  const last = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    if (last.current !== null && Math.abs(top - last.current) > 1) {
      let box: HTMLElement | null = el.parentElement;
      while (box && !(box.scrollHeight > box.clientHeight && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
      const diff = top - last.current;
      if (box) box.scrollTop += diff;
      else window.scrollBy(0, diff);
    }
    last.current = el.getBoundingClientRect().top;
  }, [editing]);
  // the top it shows at before the next switch (scrolling in between moves it)
  useLayoutEffect(() => {
    const save = () => ref.current && (last.current = ref.current.getBoundingClientRect().top);
    window.addEventListener('scroll', save, true);
    return () => window.removeEventListener('scroll', save, true);
  }, []);
  return ref;
}
/**
 * Jovial, 18 Dec (edit in the same rows): a frame's read-only rows, handed to the form that edits it in place, so the
 * rows that can't change stay where they were while the others turn into their fields.
 */
export const FrameRowsCtx = createContext<ReactNode>(null);
export const StatusPill = ({ s, rpView }: { s: TxStatus; rpView?: boolean }) => <Pill tone={rpView && rpLabel(s) === 'Expected' ? 'grey' : STATUS_TONE[s]}>{rpView ? rpLabel(s) : s}</Pill>;

/** A file and its Preview, as the Commission tabs and Setup show an agreement, a notice or a contract. */
export function DocLine({ file, label }: { file: FileRef | null; label: string }) {
  const [open, setOpen] = useState(false);
  if (!file) return <span className="muted">No document uploaded</span>;
  return (
    <span className="cdocln">
      <Icon name="file" size={18} />
      <span className="cdocln__t">
        {file.name}
        <span className="cdocln__sub">{sizeText(file.size)}</span>
      </span>
      <button type="button" className="btn btn--secondary btn--sm" onClick={() => setOpen(true)}>
        <Icon name="eye" size={16} /> Preview<span className="vh"> {file.name}</span>
      </button>
      <PreviewSheet d={{ name: label, file: file.name }} open={open} onClose={() => setOpen(false)} />
    </span>
  );
}

/**
 * Picks a file (Choose a file), checked as it's picked: too large shows "The file is over {n} MB." `accept` limits the
 * types (PDF, or PDF, JPG and PNG).
 */
export function FilePick({ id, value, onChange, accept, maxMb, invalid, onTooBig }: { id: string; value: FileRef | null; onChange: (f: FileRef | null) => void; accept: string; maxMb: number; invalid?: boolean; onTooBig: (big: boolean) => void }) {
  const pick = useRef<HTMLInputElement>(null);
  return (
    <>
      <button id={id} type="button" className={`ipick ${invalid ? 'is-invalid' : ''}`} onClick={() => pick.current?.click()}>
        <Icon name={value ? 'file' : 'upload'} size={18} />
        <span className="ipick__t">{value ? `${value.name} · ${sizeText(value.size)}` : 'Choose a file'}</span>
      </button>
      <input
        ref={pick}
        type="file"
        accept={accept}
        className="vh"
        tabIndex={-1}
        aria-hidden="true"
        data-testid={`${id}-input`}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const big = f.size > maxMb * 1024 * 1024;
          onTooBig(big);
          onChange(big ? null : { name: f.name, size: f.size });
        }}
      />
    </>
  );
}

/** A number typed in a field: empty is null. */
export const numOf = (v: string) => (v.trim() === '' ? null : Number(v.replace(/,/g, '')));
export const numText = (n: number | null | undefined) => (n === null || n === undefined || Number.isNaN(n) ? '' : String(n));

/** Bands are valid: at least one, each a share from 0 to 100, following on with no gaps, only the last open-ended. */
export function bandsError(b: Band[]): string | null {
  if (!b.length) return 'Add at least one band.';
  // Jovial, 2 Dec (A4): a band pays a % (0 to 100) or a fixed amount per student
  if (b.some((x) => (x.amt != null ? !(x.amt > 0) : !(x.pct > 0 && x.pct <= 100)))) return b.some((x) => x.amt != null) ? 'Each band: a % from 0 to 100, or an amount above 0.' : 'A number from 0 to 100.';
  for (let i = 0; i < b.length; i++) {
    const x = b[i];
    if (!Number.isInteger(x.from) || x.from < 1 || (x.to !== null && (!Number.isInteger(x.to) || x.to < x.from))) return 'The bands must follow on without gaps.';
    if (i > 0 && (b[i - 1].to === null || x.from !== b[i - 1].to! + 1)) return 'The bands must follow on without gaps.';
    if (x.to === null && i < b.length - 1) return 'The bands must follow on without gaps.';
  }
  if (b[0].from !== 1) return 'The bands must follow on without gaps.';
  return null;
}

/** Bands as rows of From, To and Share (or Rate): Add band, × on each. */
/**
 * Bands of enrolments: from, to (empty: and above) and the band's share or rate. `cur` (Jovial, 2 Dec, A4): a university's
 * tier, where each band can pay a % or a fixed amount per student in that currency, picked per band.
 */
export function BandsEditor({ id, bands, onChange, unit = 'Share (%)', invalid, cur }: { id: string; bands: Band[]; onChange: (b: Band[]) => void; unit?: string; invalid?: boolean; cur?: string }) {
  const set = (i: number, p: Partial<Band>) => onChange(bands.map((b, j) => (j === i ? { ...b, ...p } : b)));
  const kinds = cur !== undefined;
  return (
    <div className={`cbands${kinds ? ' cbands--kinds' : ''}`} id={id}>
      {bands.length > 0 && (
        <div className="cbands__head" aria-hidden="true">
          <span>From</span>
          <span>To</span>
          <span>{kinds ? 'Pays' : unit}</span>
          <span />
        </div>
      )}
      {bands.map((b, i) => {
        const amt = b.amt != null;
        return (
          <div key={i} className="cbands__row">
            <TextInput id={`${id}-from-${i}`} aria-label={`Band ${i + 1}: from (enrolments)`} inputMode="numeric" value={numText(b.from)} invalid={invalid} onChange={(e) => set(i, { from: numOf(e.target.value) ?? NaN })} />
            <TextInput id={`${id}-to-${i}`} aria-label={`Band ${i + 1}: to (enrolments; empty: and above)`} inputMode="numeric" placeholder="and above" value={numText(b.to)} invalid={invalid} onChange={(e) => set(i, { to: numOf(e.target.value) })} />
            {kinds ? (
              <UnitInput
                id={`${id}-pct-${i}`}
                label={`Band ${i + 1}`}
                unit={amt ? 'amt' : 'pct'}
                cur={cur ?? ''}
                value={amt ? b.amt ?? null : b.pct}
                invalid={invalid}
                onUnit={(u) => set(i, u === 'amt' ? { amt: Number.isNaN(b.pct) ? NaN : b.pct, pct: 0 } : { pct: b.amt ?? NaN, amt: null })}
                onValue={(n) => set(i, amt ? { amt: n ?? NaN } : { pct: n ?? NaN })}
              />
            ) : (
              <TextInput id={`${id}-pct-${i}`} aria-label={`Band ${i + 1}: ${unit}`} inputMode="decimal" value={numText(b.pct)} invalid={invalid} onChange={(e) => set(i, { pct: numOf(e.target.value) ?? NaN })} />
            )}
            <button type="button" className="icon-btn" aria-label={`Remove band ${i + 1}`} onClick={() => onChange(bands.filter((_, j) => j !== i))}>
              <Icon name="close" size={16} />
            </button>
          </div>
        );
      })}
      {kinds && bands.some((b) => b.amt != null) && <p className="cform__hint cbands__note">An amount is paid once for each student in the band, in place of the rate.</p>}
      <button
        type="button"
        className="btn btn--secondary btn--sm iadd"
        onClick={() => {
          const last = bands[bands.length - 1];
          onChange([...bands.map((b, j) => (j === bands.length - 1 && b.to === null ? { ...b, to: b.from + 9 } : b)), { from: last ? (last.to ?? last.from + 9) + 1 : 1, to: null, pct: last?.amt != null ? 0 : NaN, ...(last?.amt != null ? { amt: NaN } : {}) }]);
        }}
      >
        <Icon name="plus" size={16} /> Add band
      </button>
    </div>
  );
}

/**
 * A number with its unit picked beside it (Jovial, 2 Dec: rates and amounts, the Setup redesign): a % or an amount in
 * the currency, as one control, instead of a separate "Paid as" dropdown.
 */
/** `fixedUnit` (14 Dec, a rate by year): the unit is shown, not chosen. */
export function UnitInput({ id, label, unit, cur, value, invalid, onUnit, onValue, fixedUnit }: { id: string; label: string; unit: 'pct' | 'amt'; cur: string; value: number | null; invalid?: boolean; onUnit: (u: 'pct' | 'amt') => void; onValue: (n: number | null) => void; fixedUnit?: boolean }) {
  // Jovial, 15 Dec (engineering walkthrough): % or amount as two clear buttons with space between, the currency always
  // named, and the value checked as it's typed (a % is 0 to 100)
  const money = cur || 'the university’s currency';
  const over = unit === 'pct' && value != null && value > 100;
  return (
    <div className="cunitw">
      {/* Jovial, 16 Dec: back to the % / amount switch inside the field (the two separate buttons of 15 Dec are gone) */}
      <div className={`cunit${invalid || over ? ' cunit--bad' : ''}`}>
        <input id={id} className="cunit__in num" inputMode="decimal" aria-label={`${label}: ${unit === 'pct' ? 'rate (%)' : `amount (${money})`}`} aria-invalid={invalid || over || undefined} value={numText(value)} onChange={(e) => onValue(numOf(e.target.value))} />
        {fixedUnit ? (
          <span className="cunit__fixed" aria-hidden="true">
            {unit === 'pct' ? '%' : cur || 'Amount'}
          </span>
        ) : (
          <div className="cunit__seg" role="radiogroup" aria-label={`${label}: paid as`}>
            <button type="button" role="radio" aria-checked={unit === 'pct'} className="cunit__opt" onClick={() => unit !== 'pct' && onUnit('pct')}>
              %
            </button>
            <button type="button" role="radio" aria-checked={unit === 'amt'} className="cunit__opt" onClick={() => unit !== 'amt' && onUnit('amt')}>
              {cur || 'Amount'}
            </button>
          </div>
        )}
      </div>
      {over && <p className="cunit__err">A % is from 0 to 100.</p>}
      {/* IP terms over universities paying in different currencies: say which an amount is in */}
      {unit === 'amt' && !cur && <p className="cunit__note">In each university’s own currency.</p>}
    </div>
  );
}

/** A Setup tab's foot (9 Nov): Logs ({n}), newest first. */
export function LogsFold({ id, logs }: { id: string; logs: Log[] }) {
  return (
    <Fold title="Logs" id={id} count={logs.length}>
      {logs.length ? (
        <ol className="clogs">
          {logs.map((l) => (
            <li key={l.id}>
              <span>{l.text}</span>
              <span className="clogs__at num">{new Date(l.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="iempty">Nothing changed here yet.</p>
      )}
    </Fold>
  );
}

/**
 * A commission item's transactions (an application's Commission tab, and the RP's Earnings): Transaction ID, Type,
 * What it's for, Due, Amount, Status, and on GSP → RP the invoice it's on. `amountNote`: the info icon on Amount.
 */
/** "How it's worked out" (GSP's views only): the line's steps, as the engine traced them (frozen with the line). */
export function HowWorked({ steps, id }: { steps?: Step[]; id: string }) {
  if (!steps?.length) return null;
  return (
    <details className="chow" id={id}>
      <summary>Every step</summary>
      <ol>
        {steps.map((x, i) => (
          <li key={i}>
            <strong>{x.h}</strong> {x.t}
          </li>
        ))}
      </ol>
    </details>
  );
}
/** A line the RP sees can still change until GSP is paid for it (D21). */
export const isEstimate = (t: Tx) => t.side === 'rp' && (RP_ESTIMATE as readonly string[]).includes(t.status) && t.status !== READY_RP;
export const ESTIMATE = 'Expected, can change until GSP is paid';

/**
 * QA r3b (N1): when the RP's money moves, as the RP reads it, from the line's real status: one story for the student's
 * card, the Due column and the status pill. A date that has passed is never shown as one to wait for: it says what
 * happens next instead, with the old date as a note.
 * - `main`: the Due cell; `sub`: a note under it; `card`: the same in a line of text ("Next: GBP 918.75, send your invoice").
 * - `tip` (Jovial, 22 Dec, R872): the whole story where the sub is cut short, for the status's (i).
 */
export function rpWhen(t: Pick<Tx, 'due' | 'uniName' | 'status' | 'requested'>, paidOn?: string): { main: string; sub?: string; card: string; tip?: string } {
  const today = todayIso();
  const was = t.due ? dayText(t.due) : '';
  switch (t.status) {
    case 'Paid':
    case 'Recovered':
      return { main: paidOn || t.due ? dayText(paidOn || t.due) : 'Paid', sub: 'Paid', card: 'paid' };
    case 'Not payable':
      return { main: '—', card: 'not payable' };
    case ASKED_RP:
      return { main: 'Send your invoice', sub: t.requested ? `GSP asked on ${dayText(t.requested)}` : undefined, card: 'send your invoice now' };
    case 'Re-upload invoice':
      return { main: 'Send your invoice again', sub: 'GSP sent the last one back', card: 'send your invoice again' };
    case IN_REVIEW:
      return { main: 'GSP is checking your invoice', card: 'GSP is checking your invoice' };
    case 'Approved':
      return t.due && t.due >= today ? { main: `By ${was}`, sub: 'Approved: GSP pays it', card: `GSP pays it by ${was}` } : { main: 'GSP is paying it', card: 'GSP is paying it' };
    case 'Overdue to pay':
      return { main: 'GSP is paying it late', sub: was ? `Was due ${was}` : undefined, card: 'GSP is paying it, late' };
    case 'On hold':
      return { main: 'On hold at GSP', sub: 'GSP tells you when it moves', card: 'on hold at GSP' };
    case TO_RECOVER:
      return { main: 'From your next payment', card: 'comes off your next payment' };
    case READY_RP:
      return { main: 'Soon', sub: 'GSP asks you to invoice it next', card: 'GSP asks you to invoice it soon' };
    default:
      // Jovial, 21 Dec (R758, Q-TXN12): no estimated date: the university line's due date, else Not set yet; it's paid once the university pays GSP
      // Jovial, 22 Dec (R872): a short sub ("From the university": its name is in the row); the sentence goes to the status's (i)
      if (!t.due) return { main: 'Not set yet', sub: 'From the university', card: `once ${t.uniName} pays GSP`, tip: `Paid once ${t.uniName} pays GSP` };
      if (t.due >= today) return { main: was, sub: 'From the university', card: `once ${t.uniName} pays GSP`, tip: `Due from ${t.uniName}; paid once it pays GSP` };
      return { main: 'Once the university pays', sub: `Was due ${was}`, card: `once ${t.uniName} pays GSP`, tip: `Was due from ${t.uniName} ${was}; paid once it pays GSP` };
  }
}
/** The Due cell on the RP's own lines (N1): what happens next, never a past date to wait for. */
export function RpDue({ t, paidOn, paidRef }: { t: Pick<Tx, 'due' | 'uniName' | 'status' | 'requested'>; paidOn?: string; /** 9 Dec (audit): the bank's reference GSP recorded when it paid. */ paidRef?: string }) {
  const w = rpWhen(t, paidOn);
  return (
    <>
      {w.main === '—' ? <span className="muted">—</span> : w.main}
      {w.sub && (
        <span className="iw-sub" title={w.tip}>
          {w.sub}
          {paidOn && paidRef ? ` · Ref ${paidRef}` : ''}
        </span>
      )}
    </>
  );
}

/**
 * Suman, 7 Dec (R495): what an RP sees of how its line is worked out: the tuition fee the line was worked out on and
 * the RP's own line as a share of that fee, never GSP's rate with the university or what the university pays GSP. A line
 * with no fee behind it (a bonus, a fixed amount) says so.
 */
export const rpFeeText = (t: Pick<Tx, 'fee' | 'amount' | 'currency'>) =>
  // Jovial, 3 Dec (decision): the RP sees an amount, never a % of the fee
  t.fee && t.fee > 0 ? `On a tuition fee of ${money(t.fee, t.currency)}` : 'A fixed amount, not worked out on the fee';

export function TxTable({ txs, rp, rpView, amountNote, caption, app, paidOn, paidRef }: { txs: Tx[]; rp?: boolean; rpView?: boolean; amountNote?: string; caption: string; app?: boolean; /** The RP's view: the day GSP paid each line. */ paidOn?: Map<string, string>; /** And the payment's reference. */ paidRef?: Map<string, string> }) {
  const { history } = useComm();
  const changes = (id: string) => (history ?? []).filter((h) => h.tx === id);
  return (
    <div className="stab-wrap">
      <table className={`itab ctab${rpView ? ' cstack' : ''}`}>
        <caption className="vh">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Transaction</th>
            {app && <th scope="col">Application</th>}
            <th scope="col">{rpView ? 'What it’s for' : 'How it’s worked out'}</th>
            <th scope="col">{rpView ? 'When' : 'Due'}</th>
            <th scope="col" className="ctab__num">
              <span className="cinfo">
                Amount
                {amountNote && (
                  <span className="cinfo__i" tabIndex={0} role="note" aria-label={amountNote} title={amountNote}>
                    <Icon name="info" size={14} />
                    <span className="cinfo__tip" aria-hidden="true">
                      {amountNote}
                    </span>
                  </span>
                )}
              </span>
            </th>
            <th scope="col">Status</th>
            {rp && <th scope="col">Invoice</th>}
          </tr>
        </thead>
        <tbody>
          {txs.map((t) => (
            <tr key={t.id} className={recordClass(t.status) || undefined}>
              <td className="ctab__id cstack__half">
                <span className="num iw-strong">{t.id}</span>
                <span className="iw-sub">{typeOf(t)}</span>
              </td>
              {app && (
                <td className="cstack__half ctab__app">
                  <span className="num">{t.app}</span> · {t.student}
                  <span className="iw-sub">{t.uniName}</span>
                </td>
              )}
              <td className="ctab__what" data-k={rpView ? 'What it’s for' : undefined}>
                {/* the RP's own view: what it's for in plain words, never GSP's rate or amount (9 Nov) */}
                {rpView ? t.rpWhat : t.what}
                {/* S15: which year of the course a study period falls in, so the RP can see its first year */}
                {rpView && t.period != null && <span className="iw-sub">Year {t.year ?? 1} of the course</span>}
                {rpView && <span className="iw-sub ctab__fee">{rpFeeText(t)}</span>}
                {t.override && !rpView && <span className="iw-sub">Overridden by {t.override.by}{t.override.reason ? `: ${t.override.reason}` : ""}</span>}
                {t.heldWhy && !rpView && <span className="iw-sub">Held: {t.heldWhy}</span>}
                {!rpView && t.side === 'rp' && t.rpSees === false && <span className="iw-sub">Not shown to the RP</span>}
                {!rpView && t.side === 'uni' && t.amount < 0 && t.status === READY_UNI && <span className="iw-sub">A credit: it goes on GSP’s next invoice to {t.uniName}</span>}
                {!rpView && t.claimLapsed && t.claimEnds && <span className="iw-sub">{t.claimReopened ? `Claim window ended ${dayText(t.claimEnds)}; reopened by ${t.claimReopened.by}` : `Claim window ended ${dayText(t.claimEnds)}, not claimed: Not payable until Finance reopens it`}</span>}
                {!rpView && t.credited && !t.reverses && <span className="iw-sub">Reversed by credit note {t.credited}; a new line takes its place</span>}
                {!rpView && t.reverses && <span className="iw-sub">Credit note: reverses {t.reverses}</span>}
                {!rpView && t.nopayWhy && <span className="iw-sub">{t.nopayWhy}</span>}
                {!rpView && <HowWorked steps={t.trace} id={`chow-${t.id}`} />}
              </td>
              <td className="num iw-nowrap cstack__half" data-k={rpView ? 'When' : undefined}>
                {rpView ? <RpDue t={t} paidOn={paidOn?.get(t.id)} paidRef={paidRef?.get(t.id)} /> : t.due ? dayText(t.due) : <span className="muted">Waiting for the date</span>}
                {t.due && t.estimated && !rpView && <span className="iw-sub">Estimated date</span>}
              </td>
              <td className="num ctab__num cstack__half" data-k={rpView ? 'Amount' : undefined}>
                {money(t.amount, t.currency)}
                {recoveryLeft(t) && <span className="iw-sub">{recoveryLeft(t)}</span>}
                {!rpView && !!t.gst && <span className="iw-sub">+ GST {money(t.gst, t.currency)}</span>}
                {isEstimate(t) && <span className="iw-sub">{ESTIMATE}</span>}
                {/* S15: shown to the RP as an estimate, but GSP has been paid: the amount stands, and an invoice request comes next */}
                {rpView && t.side === 'rp' && t.status === READY_RP && <span className="iw-sub">GSP has been paid: this amount stands.</span>}
                {t.reduced && <span className="iw-sub">{reducedWords(t, rpView)}</span>}
                {!rpView && t.shortPaid && <span className="iw-sub">{shortWords(t)}</span>}
                {changes(t.id).map((h) => (
                  <span key={h.at} className="iw-sub">
                    Was {money(h.from, t.currency)} until {dayText(new Date(h.at).toISOString())}
                  </span>
                ))}
              </td>
              <td className="cstack__half" data-k={rpView ? 'Status' : undefined}>
                <StatusPill s={t.status} rpView={rpView} />
              </td>
              {rp && <td className="cstack__half" data-k={rpView ? 'Invoice' : undefined}>{t.invoice ?? <span className="muted">—</span>}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One document in a DocList: what it is (`label`), its file (none: "No document yet."), and a line under it. */
export type DocItem = { key: string; label: string; file: FileRef | null | undefined; sub?: ReactNode; /** The preview's title; default the label. */ title?: string };
/**
 * A list of documents, each row with its file name (opens the preview), what it is, and Preview and Download (Jovial,
 * 16 Dec: the IP agreement's rows on University terms; 22 Dec, R912: the RP's and the MP's Commission tabs). A row with
 * no file reads "No document yet." and has no buttons.
 */
export function DocList({ items, label }: { items: DocItem[]; label: string }) {
  const [open, setOpen] = useState<DocItem | null>(null);
  const ref = (d: DocItem) => ({ name: d.title ?? d.label, file: d.file!.name });
  return (
    <>
      <ul className="cdocs" aria-label={label}>
        {items.map((d) => (
          <li key={d.key} className="ced__agrdoc">
            <Icon name="file" size={16} />
            <span className="ced__agrdoct">
              {d.file ? (
                <button type="button" className="btn btn--link ced__agrdocn" onClick={() => setOpen(d)}>
                  {d.file.name}
                </button>
              ) : (
                <span className="ced__agrdocn cdocs__none">No document yet.</span>
              )}
              <span className="ced__docs">
                {d.label}
                {d.file ? <> · <span className="num">{sizeText(d.file.size)}</span></> : null}
                {d.sub ? <> · {d.sub}</> : null}
              </span>
            </span>
            {d.file && (
              <span className="ced__agrdoca">
                <button type="button" className="icon-btn" aria-label={`Preview ${d.file.name}`} title="Preview" onClick={() => setOpen(d)}>
                  <Icon name="eye" size={18} />
                </button>
                <button type="button" className="icon-btn" aria-label={`Download ${d.file.name}`} title="Download" onClick={() => downloadDoc(ref(d))}>
                  <Icon name="download" size={18} />
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {open?.file && <PreviewSheet d={ref(open)} open onClose={() => setOpen(null)} closeButton={false} />}
    </>
  );
}

/** A contract's Preview contract button (Jovial, 18 Nov: at the top right of a Commission card). */
export function ContractButton({ file, label }: { file: FileRef | null; label: string }) {
  const [open, setOpen] = useState(false);
  if (!file) return null;
  return (
    <>
      <Button variant="secondary" size="sm" iconLeft={<Icon name="eye" size={16} />} onClick={() => setOpen(true)}>
        Preview contract
      </Button>
      <PreviewSheet d={{ name: label, file: file.name }} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Commissions' way into Setup from a Commission tab: shown only where the portal gives it. */
export function SetupButton({ tab, open, children = 'Edit in Setup' }: { tab: SetupTab; open?: string; children?: ReactNode }) {
  const nav = useCommNav();
  if (!nav) return null;
  return (
    <Button variant="secondary" size="sm" iconLeft={<Icon name="edit" size={16} />} onClick={() => nav.setup(tab, open)}>
      {children}
    </Button>
  );
}

/** An invoice in a preview, with Download (a printable page). */
export function InvoiceSheet({ doc, onClose }: { doc: InvoiceDoc | null; onClose: () => void }) {
  return (
    <Sheet
      open={!!doc}
      onClose={onClose}
      center
      expandable
      className="cinvoice"
      title={doc ? `${doc.title} ${doc.number}` : ''}
      sub={doc ? `${doc.from.name} to ${doc.to.name}` : undefined}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button iconLeft={<Icon name="download" size={16} />} onClick={() => doc && downloadInvoice(doc)}>
              Download
            </Button>
          </div>
        </div>
      }
    >
      {doc && <iframe className="cinvoice__frame" title={`${doc.title} ${doc.number}`} srcDoc={invoiceHtml(doc)} />}
    </Sheet>
  );
}
