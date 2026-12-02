import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { PreviewSheet } from '../../components/DocView';
import { Sheet } from '../../components/Sheet';
import { downloadInvoice, invoiceHtml, type InvoiceDoc } from './invoice';
import { TextInput } from '../../components/forms';
import { Fold, Pill } from '../../institution/records/parts';
import type { Tx } from './engine';
import { recordClass, READY_RP, READY_UNI, RP_ESTIMATE, STATUS_TONE, rpLabel, dayText, money, sizeText, type Band, type FileRef, type Log, type Step, type TxStatus } from './model';
import { useComm } from './store';
import { todayIso } from '../../institution/data/records';
import './commission.css';

/**
 * Where Commissions goes from a Commission tab (Jovial, 9 Nov): its role's portal gives this, so only Commissions (GSP ·
 * Finance) sees "Edit in Setup" and "Add RP record"; every other role reads the tabs without them.
 */
export type CommNav = { setup: (tab: SetupTab, open?: string) => void; rp?: (id: string) => void; app?: (id: string) => void; /** An institution partner's Documents (2 Dec, A1: the contract lives there). */ ip?: (id: string) => void };
export type SetupTab = 'rps' | 'agreements' | 'notices' | 'terms' | 'groups' | 'mps' | 'settings';
const NavCtx = createContext<CommNav | null>(null);
export const CommNavProvider = ({ nav, children }: { nav: CommNav; children: ReactNode }) => <NavCtx.Provider value={nav}>{children}</NavCtx.Provider>;
export const useCommNav = () => useContext(NavCtx);

/** A line's status; `rpView`: as the RP reads it (R112: Estimate before its invoice is asked for, then To invoice). */
export const StatusPill = ({ s, rpView }: { s: TxStatus; rpView?: boolean }) => <Pill tone={rpView && rpLabel(s) === 'Estimate' ? 'grey' : STATUS_TONE[s]}>{rpView ? rpLabel(s) : s}</Pill>;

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
export function UnitInput({ id, label, unit, cur, value, invalid, onUnit, onValue }: { id: string; label: string; unit: 'pct' | 'amt'; cur: string; value: number | null; invalid?: boolean; onUnit: (u: 'pct' | 'amt') => void; onValue: (n: number | null) => void }) {
  return (
    <div className={`cunit${invalid ? ' cunit--bad' : ''}`}>
      <input id={id} className="cunit__in num" inputMode="decimal" aria-label={`${label}: ${unit === 'pct' ? 'rate (%)' : `amount${cur ? ` (${cur})` : ''}`}`} aria-invalid={invalid || undefined} value={numText(value)} onChange={(e) => onValue(numOf(e.target.value))} />
      <div className="cunit__seg" role="radiogroup" aria-label={`${label}: paid as`}>
        <button type="button" role="radio" aria-checked={unit === 'pct'} className="cunit__opt" onClick={() => unit !== 'pct' && onUnit('pct')}>
          %
        </button>
        <button type="button" role="radio" aria-checked={unit === 'amt'} className="cunit__opt" onClick={() => unit !== 'amt' && onUnit('amt')}>
          {cur || 'Amount'}
        </button>
      </div>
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
export const ESTIMATE = 'Estimate, can change until GSP is paid';

/**
 * S15 (QA, 2 Dec): an estimate's date, as the RP sees it. GSP pays the RP after the university pays GSP, so an
 * estimate whose date has passed is waiting on the university: it says so, instead of an "about" date in the past.
 */
export function RpEstimateDue({ t }: { t: Pick<Tx, 'due' | 'uniName' | 'status'> }) {
  if (!t.due) return <span className="muted">Date to come</span>;
  if (t.status === READY_RP) return <>Soon</>;
  if (t.due >= todayIso()) return <>About {dayText(t.due)}</>;
  return (
    <>
      When {t.uniName} pays GSP
      <span className="iw-sub">Was expected about {dayText(t.due)}</span>
    </>
  );
}
/** S15: the same, in a line of text (an application's card on Earnings). */
export const rpDueText = (t: Pick<Tx, 'due' | 'uniName' | 'status'>, paid = false) =>
  !t.due ? 'date to come' : paid || t.due >= todayIso() ? `due ${dayText(t.due)}` : t.status === READY_RP ? 'GSP asks you to invoice it soon' : `once ${t.uniName} pays GSP`;

export function TxTable({ txs, rp, rpView, amountNote, caption, app }: { txs: Tx[]; rp?: boolean; rpView?: boolean; amountNote?: string; caption: string; app?: boolean }) {
  const { history } = useComm();
  const changes = (id: string) => (history ?? []).filter((h) => h.tx === id);
  return (
    <div className="stab-wrap">
      <table className="itab ctab">
        <caption className="vh">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Transaction</th>
            {app && <th scope="col">Application</th>}
            <th scope="col">{rpView ? 'What it’s for' : 'How it’s worked out'}</th>
            <th scope="col">Due</th>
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
              <td className="ctab__id">
                <span className="num iw-strong">{t.id}</span>
                <span className="iw-sub">{t.type}</span>
              </td>
              {app && (
                <td>
                  <span className="num">{t.app}</span> · {t.student}
                  <span className="iw-sub">{t.uniName}</span>
                </td>
              )}
              <td>
                {/* the RP's own view: what it's for in plain words, never GSP's rate or amount (9 Nov) */}
                {rpView ? t.rpWhat : t.what}
                {/* S15: which year of the course a study period falls in, so the RP can see its first year */}
                {rpView && t.period != null && <span className="iw-sub">Year {t.year ?? 1} of the course</span>}
                {t.override && !rpView && <span className="iw-sub">Overridden by {t.override.by}: {t.override.reason}</span>}
                {t.heldWhy && !rpView && <span className="iw-sub">Held: {t.heldWhy}</span>}
                {!rpView && t.side === 'rp' && t.rpSees === false && <span className="iw-sub">Not shown to the RP</span>}
                {!rpView && t.side === 'uni' && t.amount < 0 && t.status === READY_UNI && <span className="iw-sub">A credit: it goes on GSP’s next invoice to {t.uniName}</span>}
                {!rpView && t.claimLapsed && t.claimEnds && <span className="iw-sub">Claim window ended {dayText(t.claimEnds)}, not claimed: adjust it in the books</span>}
                {!rpView && t.credited && !t.reverses && <span className="iw-sub">Reversed by credit note {t.credited}; a new line takes its place</span>}
                {!rpView && t.reverses && <span className="iw-sub">Credit note: reverses {t.reverses}</span>}
                {!rpView && t.nopayWhy && <span className="iw-sub">{t.nopayWhy}</span>}
                {!rpView && <HowWorked steps={t.trace} id={`chow-${t.id}`} />}
              </td>
              <td className="num iw-nowrap">
                {rpView && rpLabel(t.status) === 'Estimate' ? <RpEstimateDue t={t} /> : t.due ? dayText(t.due) : <span className="muted">Waiting for the date</span>}
                {t.due && t.estimated && !(rpView && rpLabel(t.status) === 'Estimate') && <span className="iw-sub">Estimated date</span>}
              </td>
              <td className="num ctab__num">
                {money(t.amount, t.currency)}
                {!rpView && !!t.gst && <span className="iw-sub">+ GST {money(t.gst, t.currency)}</span>}
                {isEstimate(t) && <span className="iw-sub">{ESTIMATE}</span>}
                {/* S15: shown to the RP as an estimate, but GSP has been paid: the amount stands, and an invoice request comes next */}
                {rpView && t.side === 'rp' && t.status === READY_RP && <span className="iw-sub">GSP has been paid: this amount stands. GSP asks you to invoice it next.</span>}
                {changes(t.id).map((h) => (
                  <span key={h.at} className="iw-sub">
                    Was {money(h.from, t.currency)} until {dayText(new Date(h.at).toISOString())}
                  </span>
                ))}
              </td>
              <td>
                <StatusPill s={t.status} rpView={rpView} />
              </td>
              {rp && <td>{t.invoice ?? <span className="muted">—</span>}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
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
