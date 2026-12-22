import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { Checkbox, Field, SelectInput, TextInput } from '../../components/forms';
import { todayIso } from '../../institution/data/records';
import { downloadCsv, useAsk } from '../../institution/records/parts';
import { Icon } from '../../components/Icon';
import { Seg } from '../../admin/dashboards/shared';
import '../../components/filepick.css';
import { FilePick, numOf, numText } from './parts';
import { DateInput } from '../../components/DateInput';
import { FeeRows } from './AppFees';
import type { Application } from '../../data/applications';
import type { Result, Tx } from './engine';
import { creditFollows } from './engine';
import { addLines, changeAmounts, commState, ctxRps, ctxUnis, recordClawback, studentWithdrew, uniCurrency } from './store';
import type { Enrolment } from './model';
import { ACTION_FROM, MINUS_TYPES, addableOf, SIDES, SIDE_KEYS, TX_TYPES, dayText, groupOf, money, roundMoney } from './model';

type AskFn = ReturnType<typeof useAsk>['ask'];

/** The lines a credit note can reverse (17 Nov): invoiced and not paid yet. Paid lines take a clawback instead. */
export const CREDITABLE: readonly string[] = ACTION_FROM.record;
/** Ticked lines a credit note can take: University → GSP, invoiced, one institution partner and currency, the line itself (not an Adjustment). */
export const canCredit = (sel: Tx[], payerOf: (uni: string) => string = (u) => u) => sel.length > 0 && sel.every((t) => t.side === 'uni' && !!t.invoice && CREDITABLE.includes(t.status) && !t.adjusts && t.amount > 0) && new Set(sel.map((t) => `${payerOf(t.uni)}|${t.currency}`)).size === 1;
/** A line's kept Adjustments on invoices: the credit note reverses them with it. */

/** Every invoice and credit note number in use (the same list Commission lines passes as `taken`). */
export const takenNumbers = (s = commState()) => [...s.invoices.map((i) => i.number), ...(s.credits ?? []).flatMap((c) => [c.number, c.reissue ?? '']), ...(s.clawbacks ?? []).map((c) => c.cn ?? '')].filter(Boolean);
/**
 * A credit note number Finance types (R491; Jovial, 15 Dec: also for a withdrawal's credit notes): not empty and not
 * already used. `others`: the numbers typed beside it in the same form, which can't repeat either.
 */
export const cnNumberErr = (full: string, taken: string[], others: string[] = []) => (!full ? 'Enter the credit note’s number.' : taken.includes(full) || others.includes(full) ? 'That number is already used.' : null);

/** The fee a line was worked out on (the application's tuition fee a year, as Key details has it). */
const feeOf = (res: Result, t: Tx) => res.byApp.get(t.app)?.summary.fee;

/** One row of a university's statement, read from its CSV. */
type StatementRow = { app: string; period: number | null; fee: number | null; amount: number | null };
/**
 * Reads a university's statement (CSV): one row per student and study period, with the GSP application ID, the study
 * period, the fee and the commission the university works out. Columns are found by their headings.
 */
/** One CSV line's cells (quoted cells may hold commas). */
const split = (l: string) => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g)!.map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"').trim()).slice(0, -1);
export function readStatement(text: string): { rows: StatementRow[]; error?: string } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], error: 'The file has no rows.' };
  const head = split(lines[0]).map((h) => h.toLowerCase());
  const col = (...words: string[]) => head.findIndex((h) => words.some((w) => h.includes(w)));
  const cApp = col('application', 'gsp id', 'gsp-', 'app id');
  const cPer = col('study period', 'period', 'term', 'semester');
  const cFee = col('fee', 'tuition');
  const cAmt = col('commission', 'amount');
  if (cApp < 0 || cAmt < 0) return { rows: [], error: 'The file needs an application ID column and a commission column.' };
  const n = (x?: string) => (x == null || x === '' ? null : Number(x.replace(/[^0-9.-]/g, '')));
  return {
    rows: lines.slice(1).map((l) => {
      const c = split(l);
      return { app: (c[cApp] ?? '').toUpperCase(), period: cPer >= 0 ? n(c[cPer]) : null, fee: cFee >= 0 ? n(c[cFee]) : null, amount: n(c[cAmt]) };
    }),
  };
}

/**
 * Credit and re-invoice (Jovial, 17 Nov, after the Finance demo): the university's statement gives different amounts for
 * lines GSP has invoiced, and the month is closed in Xero. GSP never edits the invoice: a credit note reverses the lines
 * in full, and a new invoice carries the revised amounts. Finance uploads the statement or types the amounts.
 */
/**
 * R202 (Jovial and Suman, 27 Nov): Change amount replaces Credit and re-invoice. Only the difference is posted: an
 * Adjustment line with the original's reference plus /ADJ{n}; the differences that are more go on a new invoice (its
 * number typed by Finance), those that are less on CN-{invoice}. The original line, its invoice and its month don't change.
 */
export function CreditSheet({ txs, res, by, taken, onClose, onDone, ask, initial, why, extra = [], creditNote = false }: { txs: Tx[] | null; res: Result; by: string; taken: string[]; onClose: () => void; onDone: (msg: string) => void; ask: AskFn; initial?: Record<string, number>; why?: string; extra?: Enrolment[]; creditNote?: boolean }) {
  const [amt, setAmt] = useState<Record<string, number | null>>({});
  const [fee, setFee] = useState<Record<string, number | null>>({});
  const [reason, setReason] = useState('');
  const [xero, setXero] = useState('');
  // R491 (Suman, 7 Dec): a credit note's own number, with Settings' CN prefix
  const [cnNo, setCnNo] = useState('');
  const [note, setNote] = useState('');
  const [statement, setStatement] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setAmt(Object.fromEntries((txs ?? []).map((t) => [t.id, initial?.[t.id] ?? nowOf(t)])));
    setStatement('');
    setFee({});
    setReason(why ?? '');
    setXero('');
    setCnNo('');
    setNote('');
    setTried(false);
  }, [txs]);
  // the line as it stands: the kept amount and its differences so far
  function nowOf(t: Tx) {
    return roundMoney(t.amount + res.txs.filter((x) => x.adjusts === t.id && !x.credited).reduce((n, x) => n + x.amount, 0), t.currency);
  }
  const cur = txs?.[0]?.currency ?? '';
  const invoices = useMemo(() => [...new Set((txs ?? []).map((t) => t.invoice!))], [txs]);
  if (!txs) return null;
  const read = async (f: File | undefined) => {
    if (!f) return;
    const { rows, error } = readStatement(await f.text());
    if (error) return setNote(error);
    let hit = 0;
    const a = { ...amt };
    const fe = { ...fee };
    rows.forEach((r) => {
      const t = txs.find((x) => x.app === r.app && (r.period == null || x.period === r.period));
      if (!t || r.amount == null) return;
      hit++;
      a[t.id] = r.amount;
      if (r.fee != null) fe[t.id] = r.fee;
    });
    setAmt(a);
    setFee(fe);
    setNote(`${f.name}: ${hit} of ${rows.length} ${rows.length === 1 ? 'row matches' : 'rows match'} the ticked lines${rows.length - hit ? `; ${rows.length - hit} didn’t (another student or study period)` : ''}.`);
  };
  // Finance, 1 Dec: Credit note on its own: the line credited (0 by default), never more, so no new invoice
  const lineErr = (t: Tx) => (amt[t.id] == null || Number.isNaN(amt[t.id]!) || amt[t.id]! < 0 ? 'Enter the new amount (0 or more).' : creditNote && amt[t.id]! > nowOf(t) + 0.005 ? `A credit note only takes it down: ${money(nowOf(t), t.currency)} or less.` : null);
  const diffOf = (t: Tx) => roundMoney((amt[t.id] ?? 0) - nowOf(t), t.currency);
  const ups = txs.filter((t) => diffOf(t) >= 0.01);
  const downs = txs.filter((t) => diffOf(t) <= -0.01);
  const err = {
    lines: txs.some(lineErr) ? 'Check each line.' : !ups.length && !downs.length ? 'No amount has changed.' : null,
    reason: reason.trim() ? null : 'Say why (for example, the university’s statement of 12 Nov).',
    xero: !ups.length ? null : !xero.trim() ? 'Enter the new invoice’s number.' : taken.includes(withPrefix(xero, commState().settings.invPrefix)) ? 'That number is already used.' : null,
    cn: !creditNote ? null : !cnNo.trim() ? 'Enter the credit note’s number.' : taken.includes(withPrefix(cnNo, commState().settings.cnPrefix)) ? 'That number is already used.' : null,
  };
  const cnFull = creditNote && cnNo.trim() ? withPrefix(cnNo, commState().settings.cnPrefix) : '';
  const was = roundMoney(txs.reduce((n, t) => n + nowOf(t), 0), cur);
  const now = roundMoney(txs.reduce((n, t) => n + (amt[t.id] ?? 0), 0), cur);
  const upSum = roundMoney(ups.reduce((n, t) => n + diffOf(t), 0), cur);
  const downSum = roundMoney(downs.reduce((n, t) => n + diffOf(t), 0), cur);
  const go = () => {
    setTried(true);
    if (err.lines || err.reason || err.xero || err.cn) return;
    const cn = cnFull ? [cnFull] : [...new Set(downs.map((t) => `CN-${t.invoice}`))];
    ask(
      creditNote ? `Raise a credit note: ${money(was, cur)} → ${money(now, cur)}?` : `Post the difference: ${money(was, cur)} → ${money(now, cur)}?`,
      creditNote ? 'Raise credit note' : 'Change amount',
      <p>
        {creditNote ? `Credit note ${cn.join(', ')}, dated today, takes ${money(-downSum, cur)} off ${txs.length === 1 ? txs[0].id : `${txs.length} lines`}${now <= 0.005 ? ': credited in full, the line is settled (Paid) and leaves receivables' : ''}.` : 'Only the difference is posted; the invoiced lines don’t change.'}
        {!creditNote && ups.length ? ` ${money(upSum, cur)} more goes on invoice ${withPrefix(xero, commState().settings.invPrefix)}.` : ''}
        {!creditNote && downs.length ? ` ${money(-downSum, cur)} less goes on credit note ${cn.join(', ')}.` : ''} {creditNote ? 'It’s its own line' : 'Each difference is its own line'}, its reference the original’s plus /ADJ, and goes to Xero in the next Export for Xero. The RP lines follow.
      </p>,
      () => {
        const out = changeAmounts(
          [...ups, ...downs].map((t) => ({ tx: t.id, invoice: t.invoice!, uni: t.uni, amount: amt[t.id]! })),
          reason.trim(),
          by,
          ups.length ? withPrefix(xero, commState().settings.invPrefix) : undefined,
          extra,
          creditNote ? 'Credit note' : 'Change amount',
          cnFull || undefined,
        );
        const who = txs.length === 1 ? txs[0].id : `${txs.length} lines`;
        // QA round 3 (P3): the toast says what happened in words, not counts
        onDone(
          creditNote
            ? `Credit note ${out.credits.join(', ')} raised: ${money(-downSum, cur)} off ${who}${now <= 0.005 ? ', now settled (Paid)' : ''}.`
            : `${who}: ${[out.invoice ? `${money(upSum, cur)} more invoiced on ${out.invoice}` : '', out.credits.length ? `${money(-downSum, cur)} less on credit note ${out.credits.join(', ')}` : ''].filter(Boolean).join('; ')}.`,
        );
      },
    );
  };
  return (
    <Sheet
      open
      onClose={onClose}
      center
      expandable
      className="iform"
      title={creditNote ? 'Credit note' : 'Change amount'}
      sub={creditNote ? `${txs.length} ${txs.length === 1 ? 'line' : 'lines'} on ${invoices.join(', ')} to ${txs[0].uniName}: ${money(was, cur)} → ${money(now, cur)}. The difference goes on a credit note; no new invoice.` : `${txs.length} ${txs.length === 1 ? 'line' : 'lines'} on ${invoices.join(', ')} to ${txs[0].uniName}: ${money(was, cur)} → ${money(now, cur)}. Only the difference is posted.`}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={go}>{creditNote ? 'Raise credit note' : 'Post the difference'}</Button>
          </div>
        </div>
      }
    >
      <div className="iform__grid">
        <Field id="ccn-file" label="University’s statement (optional)" className="iform__wide" hint="A CSV with the GSP application ID, the study period, the fee and the commission. Matching rows fill in the amounts below.">
          <>
            <button type="button" className="fpick" onClick={() => document.getElementById('ccn-file')?.click()}>
              <Icon name={statement ? 'file' : 'upload'} size={18} />
              <span className="fpick__t">{statement || 'Choose the statement CSV'}</span>
            </button>
            <input id="ccn-file" type="file" accept=".csv,text/csv" className="vh" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setStatement(f.name); void read(f); }} />
          </>
        </Field>
        {note && (
          <p className="iform__wide cmuted" role="status">
            {note}
          </p>
        )}
        {txs.map((t) => (
          <div key={t.id} className="iform__wide cpay__line">
            <Field id={`ccn-${t.id}`} label={`${t.id} · ${t.student}${t.period ? `, study period ${t.period}` : ''}: new amount (${t.currency})`} required error={tried ? lineErr(t) : null} hint={`Now ${money(nowOf(t), t.currency)}${feeOf(res, t) ? ` on a fee of ${money(feeOf(res, t)!, t.currency)} a year` : ''}${Math.abs(diffOf(t)) >= 0.01 ? `; difference ${diffOf(t) > 0 ? '+' : ''}${money(diffOf(t), t.currency)}` : ''}`}>
              <TextInput id={`ccn-${t.id}`} inputMode="decimal" value={numText(amt[t.id] ?? null)} invalid={tried && !!lineErr(t)} onChange={(e) => setAmt((x) => ({ ...x, [t.id]: numOf(e.target.value) }))} />
            </Field>
          </div>
        ))}
        {creditNote && (
          <Field id="ccn-no" label="Credit note number" required error={tried ? err.cn : null} hint={`Finance’s number for this credit note, its own sequence.${commState().settings.cnPrefix ? ` It’s saved as ${cnFull || `${commState().settings.cnPrefix}…`}.` : ''} It goes to Xero in the next Export for Xero.`}>
            <TextInput id="ccn-no" value={cnNo} invalid={tried && !!err.cn} onChange={(e) => setCnNo(e.target.value)} />
          </Field>
        )}
        {ups.length > 0 && (
          <Field id="ccn-xero" label="New invoice number" required error={tried ? err.xero : null} hint="For the differences that are more. It goes to Xero in the next Export for Xero.">
            <TextInput id="ccn-xero" value={xero} leading={invLead()} invalid={tried && !!err.xero} onChange={(e) => setXero(e.target.value)} />
          </Field>
        )}
        {tried && err.lines && (
          <p className="iform__wide cerr" role="alert">
            {err.lines}
          </p>
        )}
        <Field id="ccn-why" label="Why" required className="iform__wide" error={tried ? err.reason : null}>
          <TextInput id="ccn-why" value={reason} invalid={tried && !!err.reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

/**
 * Jovial and Suman, 8 Dec: a credit note on an invoiced line, before or after it's paid (in a later month the line isn't
 * edited: what came in less or more is set right with a credit note). Finance enters the amount to credit, not the new
 * amount: Less (a credit note, the usual case, the whole line by default) or More (a positive one). The number is
 * Finance's, with Settings' CN prefix, and the next one is filled in. Why is optional. One window: no second pop-up to
 * confirm; what it does is said above the button.
 */
export const canCreditNote = (sel: Tx[], payerOf: (uni: string) => string = (u) => u, res?: Result) => sel.length > 0 && sel.every((t) => (!res || roundMoney(t.amount + res.txs.filter((x) => x.adjusts === t.id && !x.credited).reduce((n, x) => n + x.amount, 0), t.currency) > 0.005) && t.side === 'uni' && !!t.invoice && (CREDITABLE.includes(t.status) || groupOf(t.side, t.status) === 'paid') && !t.adjusts && !t.reverses && !t.credited && t.amount > 0) && new Set(sel.map((t) => `${payerOf(t.uni)}|${t.currency}`)).size === 1;
export function CreditNoteSheet({ txs, res, by, taken, onClose, onDone, extra = [] }: { txs: Tx[] | null; res: Result; by: string; taken: string[]; onClose: () => void; onDone: (msg: string) => void; extra?: Enrolment[] }) {
  // Jovial, 17 Dec: Nesil's credit note: a Less / More switch, the amount to credit (empty), the next number filled in,
  // an optional why, and the RP's line that follows. Only the difference is posted (our model: an Adjustment line).
  // Jovial, 21 Dec (engineering walkthrough): one action with three types, Record clawback folded in. More and Less are
  // between GSP and the university only; Less (clawback), on a paid line, also recovers the RP's and MP's share.
  const [way, setWay] = useState<'less' | 'more' | 'claw'>('less');
  const [amt, setAmt] = useState<Record<string, number | null>>({});
  const [no, setNo] = useState('');
  const [why, setWhy] = useState('');
  const [tried, setTried] = useState(false);
  const prefix = commState().settings.cnPrefix ?? '';
  const nowOf = (t: Tx) => roundMoney(t.amount + res.txs.filter((x) => x.adjusts === t.id && !x.credited).reduce((n, x) => n + x.amount, 0), t.currency);
  useEffect(() => {
    setWay('less');
    setAmt(Object.fromEntries((txs ?? []).map((t) => [t.id, null])));
    // the next number of Finance's own sequence, free to change
    setNo(nextNumber(prefix, commState().invoices.filter((i) => i.credit || i.creditMore).length + (commState().clawbacks ?? []).filter((c) => c.cn).length, taken));
    setWhy('');
    setTried(false);
  }, [txs]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!txs) return null;
  const cur = txs[0].currency;
  const one = txs.length === 1;
  // a clawback takes back at most what was paid on the line, less what was already taken back
  const clawMost = (t: Tx) => roundMoney((t.received ?? t.amount) - (commState().clawbacks ?? []).filter((c) => c.tx === t.id).reduce((n, c) => n + c.amount, 0), t.currency);
  const lineErr = (t: Tx) => (amt[t.id] == null || Number.isNaN(amt[t.id]!) || !(amt[t.id]! > 0) ? 'Enter the amount to credit, as a number.' : way === 'claw' && amt[t.id]! > clawMost(t) + 0.005 ? `At most ${money(clawMost(t), t.currency)}, what’s left of what was paid.` : way === 'less' && amt[t.id]! > nowOf(t) + 0.005 ? `No more than the line’s ${money(nowOf(t), t.currency)}.` : null);
  const full = no.trim() ? withPrefix(no, prefix) : '';
  const noErr = cnNumberErr(full, taken);
  const bad = txs.some(lineErr) || !!noErr;
  const sum = roundMoney(txs.reduce((n, t) => n + (amt[t.id] ?? 0), 0), cur);
  const sign = way === 'more' ? 1 : -1;
  const newOf = (t: Tx) => roundMoney(nowOf(t) + sign * (amt[t.id] ?? 0), t.currency);
  // a clawback is on a line the university paid
  const canClaw = txs.every((t) => groupOf(t.side, t.status) === 'paid');
  // the RP's (and its MP's) lines that follow, a clawback only: each gets a Recovery of its share
  // Jovial, 17 Dec (demo): worked out as the engine posts it (the payee's share, not its line over the first amount)
  const follows = way === 'claw' ? txs.flatMap((t) => creditFollows(res, t, -(amt[t.id] ?? 0))) : [];
  const go = () => {
    setTried(true);
    if (bad) {
      requestAnimationFrame(() => (document.querySelector('.ccn2 [aria-invalid="true"]') as HTMLElement | null)?.focus());
      return;
    }
    const who = one ? txs[0].id : `${txs.length} lines`;
    const rps = [...new Set(follows.map((x) => x.r.rpName))];
    if (way === 'claw') {
      txs.forEach((t) => recordClawback(t.id, amt[t.id] ?? 0, t.currency, why.trim() || 'Clawback', todayIso(), by, full));
      onDone(`Credit note ${full} raised: less (clawback) ${money(sum, cur)} on ${who}.${rps.length ? ` ${rps.join(' and ')}’s share is recovered.` : ''}`);
      return;
    }
    const out = changeAmounts(txs.map((t) => ({ tx: t.id, invoice: t.invoice!, uni: t.uni, amount: newOf(t) })), why.trim(), by, way === 'more' ? full : undefined, extra, 'Credit note', way === 'less' ? full : undefined);
    onDone(`Credit note ${(way === 'less' ? out.credits.join(', ') : out.invoice) || full} raised: ${way} ${money(sum, cur)} on ${who}. RP and MP lines don’t change.`);
  };
  return (
    <Sheet
      open
      onClose={onClose}
      center
      className="iform ccn2"
      title={`Credit note on ${one ? txs[0].id : `${txs.length} lines`}`}
      sub={`${txs[0].uniName} · invoice ${[...new Set(txs.map((t) => t.invoice))].join(', ')} · ${money(roundMoney(txs.reduce((n, t) => n + nowOf(t), 0), cur), cur)}`}
      footer={
        <div className="asf">
          {bad && tried && (
            <p className="asf__say" role="status">
              Check the fields marked above.
            </p>
          )}
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={go}>Raise credit note</Button>
          </div>
        </div>
      }
    >
      <div className="iform__grid">
        <div className="iform__wide">
          <Seg
            label="Type"
            id="ccn2-way"
            opts={[
              ['less', 'Less: GSP gives money back'],
              ['more', 'More: the university owes more'],
              ...(canClaw ? [['claw', 'Less (clawback): the university took it back'] as ['claw', string]] : []),
            ]}
            value={way}
            onChange={setWay}
          />
        </div>
        {txs.map((t) => (
          <Field key={t.id} id={`ccn2-${t.id}`} label={one ? `Amount to credit (${t.currency})` : `${t.id} · ${t.student}: amount to credit (${t.currency})`} required error={tried ? lineErr(t) : null} hint={one ? undefined : `The line is ${money(nowOf(t), t.currency)}.`}>
            <TextInput id={`ccn2-${t.id}`} inputMode="decimal" value={numText(amt[t.id] ?? null)} invalid={tried && !!lineErr(t)} onChange={(e) => setAmt((x) => ({ ...x, [t.id]: numOf(e.target.value) }))} />
          </Field>
        ))}
        <Field id="ccn2-no" label="Credit note number" required error={tried ? noErr : null} hint="The next number, filled in.">
          <TextInput id="ccn2-no" value={no} invalid={tried && !!noErr} onChange={(e) => setNo(e.target.value)} />
        </Field>
        <Field id="ccn2-why" label="Why" optional className="iform__wide">
          <TextInput id="ccn2-why" value={why} placeholder="Like: the university applied a late scholarship" onChange={(e) => setWhy(e.target.value)} />
        </Field>
        {way !== 'claw' && (
          <p className="clr-follow iform__wide">
            <Icon name="partner" size={16} />
            <span>RP and MP lines don’t change: only a clawback recovers their share.</span>
          </p>
        )}
        {follows.map(({ r, n, kept }) => (
          <p key={r.id} className="clr-follow iform__wide">
            <Icon name="partner" size={16} />
            <span>
              {r.rpName}’s share is recovered: <span className="num">{money(n, r.currency)}</span>{kept ? ', a Recovery line' : ''}.
            </span>
          </p>
        ))}
      </div>
    </Sheet>
  );
}

/**
 * Student withdrew (17 Nov): the university says the student left, usually in reply to an invoice. Finance records the
 * date; the application's stage stays. Lines after the date not yet invoiced become Not payable; lines already paid stay.
 * Jovial, 21 Dec (R756, replaces R644): invoiced lines after the date aren't credited here: they stay Invoiced and
 * Finance's task (T113) asks to review them and raise a credit note by hand.
 */
export function WithdrawSheet({ app, res, by, onClose, onDone, ask }: { app: string | null; res: Result; by: string; onClose: () => void; onDone: (msg: string) => void; ask: AskFn; extra?: Enrolment[] }) {
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const [proof, setProof] = useState<{ name: string; size: number } | null>(null);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setDate(todayIso());
    setReason('');
    setProof(null);
    setTried(false);
  }, [app]);
  if (!app) return null;
  const a = res.byApp.get(app);
  const { credit, nopay } = withdrawEffect(res, app, date);
  const err = { date: !date ? 'Choose the date.' : date > todayIso() ? 'It can’t be in the future.' : null, reason: reason.trim() ? null : 'Say what the university told you.' };
  const go = () => {
    setTried(true);
    if (err.date || err.reason) {
      requestAnimationFrame(() => (document.querySelector('.cwd [aria-invalid="true"]') as HTMLElement | null)?.focus());
      return;
    }
    ask(
      `Record that ${a?.student ?? app} withdrew on ${dayText(date)}?`,
      'Record withdrawal',
      <p>
        {nopay.length} {nopay.length === 1 ? 'line becomes' : 'lines become'} Not payable.{credit.length ? ` ${credit.length} invoiced ${credit.length === 1 ? 'line stays' : 'lines stay'} invoiced (${credit.map((t) => t.id).join(', ')}): you get a task to review ${credit.length === 1 ? 'it' : 'them'} and raise a credit note if the university won’t pay.` : ''} Lines already paid stay; record a clawback if the university takes money back. The application’s stage doesn’t change.
      </p>,
      () => {
        studentWithdrew(app, date, reason.trim(), by, proof ?? undefined);
        onDone(`Withdrawal recorded for ${a?.student ?? app}${credit.length ? `; ${credit.length} invoiced ${credit.length === 1 ? 'line' : 'lines'} to review in My work` : ''}${proof ? `; ${proof.name} is in the application’s Documents` : ''}.`);
      },
    );
  };
  return (
    <Sheet
      open
      onClose={onClose}
      center
      className="iform cwd"
      title="Student withdrew"
      sub={a ? `${a.student} · ${a.uniName}` : app}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={go}>Record withdrawal</Button>
          </div>
        </div>
      }
    >
      <div className="iform__grid">
        <Field id="cwd-date" label="Withdrew on" required error={tried ? err.date : null} hint="Lines with a later trigger date aren’t payable.">
          <DateInput id="cwd-date" value={date} max={todayIso()} invalid={tried && !!err.date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field id="cwd-why" label="What the university said" required className="iform__wide" error={tried ? err.reason : null}>
          <TextInput id="cwd-why" value={reason} invalid={tried && !!err.reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <Field id="cwd-file" label="Proof from the university" optional className="iform__wide" hint="Its email or statement. It goes in the application’s Documents (Suman, 18 Nov).">
          <FilePick id="cwd-file" value={proof} accept=".pdf,.png,.jpg,.jpeg,.eml,.msg,.csv" maxMb={20} onChange={setProof} onTooBig={() => undefined} />
        </Field>
      </div>
    </Sheet>
  );
}

/**
 * What recording a withdrawal on a date does to an application's University → GSP lines: invoiced (not paid) lines after
 * it stay invoiced, for Finance to review (T113, R756); those not invoiced are Not payable.
 */
const withdrawEffect = (res: Result, app: string, date: string) => {
  const mine = res.txs.filter((t) => t.app === app && t.side === 'uni');
  return {
    credit: mine.filter((t) => !!t.invoice && CREDITABLE.includes(t.status) && !!t.trigger && t.trigger > date && canCreditNote([t], (u) => u, res)),
    nopay: mine.filter((t) => !t.invoice && !!t.trigger && t.trigger > date && groupOf(t.side, t.status) !== 'paid' && !t.credited),
  };
};

/** One row of a withdrawals file: application ID, the date the student withdrew, and what the university said. */
type WithdrawRow = { app: string; date: string; reason: string };
/** Reads a withdrawals CSV (17 Nov); columns are found by their headings. Dates as YYYY-MM-DD or DD/MM/YYYY. */
export function readWithdrawals(text: string): { rows: WithdrawRow[]; error?: string } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], error: 'The file has no rows.' };
  const head = split(lines[0]).map((h) => h.toLowerCase());
  const col = (...words: string[]) => head.findIndex((h) => words.some((w) => h.includes(w)));
  const cApp = col('application', 'gsp id', 'gsp-', 'app id');
  const cDate = col('withdr', 'date');
  const cWhy = col('reason', 'said', 'note', 'comment');
  if (cApp < 0 || cDate < 0) return { rows: [], error: 'The file needs an application ID column and a withdrew-on date column.' };
  const iso = (d: string) => {
    const m = d.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : d.slice(0, 10);
  };
  return { rows: lines.slice(1).map((l) => split(l)).map((c) => ({ app: (c[cApp] ?? '').toUpperCase(), date: iso(c[cDate] ?? ''), reason: cWhy >= 0 ? c[cWhy] ?? '' : '' })) };
}


/**
 * Students withdrew, in bulk (Jovial, 17 Nov: "much needed"): universities send a list of students who left. Finance
 * uploads it as a CSV; each row is checked against the applications, and the matched ones are recorded in one go, each
 * exactly as Student withdrew on one application does.
 */
/** Jovial, 3 Dec: the columns of the template Finance can download (each read by `readWithdrawals`). */
export const WITHDRAW_TEMPLATE = ['GSP application ID', 'Withdrew on (YYYY-MM-DD)', 'Reason (what the university said)'];
export function BulkWithdrawSheet({ open, res, by, onClose, onDone, ask }: { open: boolean; res: Result; by: string; onClose: () => void; onDone: (msg: string) => void; ask: AskFn; extra?: Enrolment[] }) {
  const [rows, setRows] = useState<WithdrawRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [why, setWhy] = useState('');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setRows([]);
    setFileName('');
    setWhy('');
    setNote('');
    setTried(false);
  }, [open]);
  if (!open) return null;
  const check = (r: WithdrawRow) =>
    !res.byApp.has(r.app) ? 'No application with this ID has commission lines.' : !/^\d{4}-\d{2}-\d{2}$/.test(r.date) ? 'The date can’t be read.' : r.date > todayIso() ? 'The date is in the future.' : !(r.reason || why.trim()) ? 'No reason: add one below.' : rows.filter((x) => x.app === r.app).length > 1 ? 'The application is in the file twice.' : null;
  const good = rows.filter((r) => !check(r));
  const read = async (f: File | undefined) => {
    if (!f) return;
    const { rows: got, error } = readWithdrawals(await f.text());
    setRows(got);
    setNote(error ?? `${got.length} ${got.length === 1 ? 'row' : 'rows'} read.`);
  };
  const eff = good.map((r) => withdrawEffect(res, r.app, r.date));
  // R756: invoiced lines after a withdrawal stay invoiced, for Finance's T113 review
  const toReview = eff.flatMap((e) => e.credit);
  const go = () => {
    setTried(true);
    if (!good.length) return;
    const nNo = eff.reduce((n, e) => n + e.nopay.length, 0);
    ask(
      `Record ${good.length} ${good.length === 1 ? 'withdrawal' : 'withdrawals'}?`,
      'Record withdrawals',
      <p>
        {nNo} {nNo === 1 ? 'line becomes' : 'lines become'} Not payable.{toReview.length ? ` ${toReview.length} invoiced ${toReview.length === 1 ? 'line stays' : 'lines stay'} invoiced: you get a task to review ${toReview.length === 1 ? 'it' : 'them'} and raise a credit note if the university won’t pay.` : ''} {rows.length - good.length ? `${rows.length - good.length} ${rows.length - good.length === 1 ? 'row is' : 'rows are'} left out. ` : ''}Lines already paid stay; record a clawback if the university takes money back.
      </p>,
      () => {
        good.forEach((r) => studentWithdrew(r.app, r.date, (r.reason || why).trim(), by));
        onDone(`${good.length} ${good.length === 1 ? 'withdrawal' : 'withdrawals'} recorded${toReview.length ? `; ${toReview.length} invoiced ${toReview.length === 1 ? 'line' : 'lines'} to review in My work` : ''}.`);
      },
    );
  };
  return (
    <Sheet
      open
      onClose={onClose}
      center
      className="iform cbwr"
      title="Upload withdrawals"
      sub="The university’s list of students who withdrew"
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={go} disabled={!good.length}>
              {`Record ${good.length || ''} ${good.length === 1 ? 'withdrawal' : 'withdrawals'}`}
            </Button>
          </div>
        </div>
      }
    >
      <div className="iform__grid">
        <Field id="cbw-file" label="Withdrawals file" required className="iform__wide" hint="A CSV with the GSP application ID, the date the student withdrew and what the university said." error={tried && !rows.length ? 'Choose a file.' : null}>
          {/* UI review, 8 Dec (C16, X3): the portal's upload box, never the browser's "Choose File" */}
          <>
            <button type="button" className={`fpick ${tried && !rows.length ? 'is-invalid' : ''}`} onClick={() => document.getElementById('cbw-file')?.click()} aria-describedby="cbw-file-hint">
              <Icon name={fileName ? 'file' : 'upload'} size={18} />
              <span className="fpick__t">{fileName || 'Choose the university’s CSV'}</span>
            </button>
            <input id="cbw-file" type="file" accept=".csv,text/csv" className="vh" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setFileName(f.name); void read(f); }} />
          </>
        </Field>
        <div className="iform__wide">
          <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} onClick={() => downloadCsv('students-withdrew-template.csv', [WITHDRAW_TEMPLATE])}>
            Download template
          </Button>
        </div>
        {note && (
          <p className="iform__wide cmuted" role="status">
            {note}
          </p>
        )}
        <Field id="cbw-why" label="Default reason (used when a row has none)" className="iform__wide">
          <TextInput id="cbw-why" value={why} onChange={(e) => setWhy(e.target.value)} />
        </Field>
        {rows.length > 0 && (
          <table className="iform__wide cbw">
            <thead>
              <tr>
                <th>Application</th>
                <th>Student</th>
                <th>Withdrew on</th>
                <th>Effect</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const bad = check(r);
                const a = res.byApp.get(r.app);
                const e = bad ? null : withdrawEffect(res, r.app, r.date);
                return (
                  <tr key={i} className={bad ? 'cbw--bad' : undefined}>
                    <td>{r.app || '—'}</td>
                    <td>{a ? `${a.student} · ${a.uniName}` : '—'}</td>
                    <td>{/^\d{4}-\d{2}-\d{2}$/.test(r.date) ? dayText(r.date) : r.date || '—'}</td>
                    <td>{bad ?? `${e!.nopay.length} Not payable${e!.credit.length ? `, ${e!.credit.length} invoiced to review` : ''}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </Sheet>
  );
}

/**
 * Raise invoice: Finance types the invoice number (Suman, 27 Nov, R202); the lines go on it and the next Export for
 * Xero takes it to Xero, which sends it.
 */
export function XeroSheet({ open, title, sub, body, taken, go, onClose }: { open: boolean; title: string; sub?: string; body: ReactNode; taken: string[]; go: (number: string) => void; onClose: () => void }) {
  const [n, setN] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setN('');
    setTried(false);
  }, [open]);
  if (!open) return null;
  // Suman, 18 Nov: the invoice prefix (a Commission setting) goes before the number Finance types
  const full = withPrefix(n, commState().settings.invPrefix);
  const err = !n.trim() ? 'Enter the invoice number.' : taken.includes(full) ? 'That number is already used.' : null;
  const submit = () => {
    setTried(true);
    if (!err) go(full);
  };
  return (
    <Sheet
      open
      onClose={onClose}
      center
      className="iform"
      title={title}
      sub={sub}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={submit}>Raise invoice</Button>
          </div>
        </div>
      }
    >
      <div className="iform__grid">
        <div className="iform__wide">{body}</div>
        <Field id="cxero-no" label="Invoice number" required error={tried ? err : null} hint="Finance’s number for this invoice. It goes to Xero in the next Export for Xero.">
          <TextInput id="cxero-no" value={n} leading={invLead()} invalid={tried && !!err} onChange={(e) => setN(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

/**
 * Jovial, 21 Dec (engineering walkthrough): Edit invoice number, after Raise invoice. The number only: the lines stay
 * Invoiced. Corrections to amounts go through credit notes.
 */
export function InvoiceNoSheet({ number, taken, onClose, onSave }: { number: string | null; taken: string[]; onClose: () => void; onSave: (to: string) => void }) {
  const [n, setN] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setN(number ?? '');
    setTried(false);
  }, [number]);
  if (!number) return null;
  const to = n.trim();
  const err = !to ? 'Enter the invoice number.' : to === number ? 'It’s already this number.' : taken.includes(to) ? 'That number is already used.' : null;
  const save = () => {
    setTried(true);
    if (!err) onSave(to);
  };
  return (
    <Sheet
      open
      onClose={onClose}
      center
      className="iform"
      title={`Edit invoice number ${number}`}
      sub="The number only: its lines stay Invoiced. Logged on each line."
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={save}>Save</Button>
          </div>
        </div>
      }
    >
      <div className="iform__grid">
        <Field id="cinv-no" label="Invoice number" required error={tried ? err : null} className="iform__wide">
          <TextInput id="cinv-no" value={n} invalid={tried && !!err} onChange={(e) => setN(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

/**
 * Raise invoice as Nesil has it (Jovial, 17 Dec): a summary (invoice total, credits on it, sent to, reminders), then
 * the invoice date and how many days it's due in (the university's Pay within by default; the due date shown under).
 * Ours keeps Finance's invoice number (it goes to Xero) and the note when a line is before its earned date.
 */
/**
 * Jovial, 17 Dec: the credits on the invoice can be left off (each one ticked at first); one left off stays Ready to
 * invoice and goes on the university's next invoice. An invoice whose total is below zero can't be raised.
 */
export function RaiseSheet({ open, title, sub, note, totalOf, credits, reminders, days, taken, go, onClose }: { open: boolean; title: string; sub?: string; note?: ReactNode; totalOf: (off: string[]) => { text: string; below: string | null }; credits: { id: string; text: string }[]; sentTo: string; reminders: number[]; days: number; taken: string[]; go: (number: string, date: string, days: number, off: string[]) => void; onClose: () => void }) {
  const [n, setN] = useState('');
  const [date, setDate] = useState(todayIso());
  const [d, setD] = useState(String(days));
  const [tried, setTried] = useState(false);
  const [off, setOff] = useState<string[]>([]);
  useEffect(() => {
    // Jovial, 17 Dec: the invoice number starts empty; Finance enters it in its own format
    setN('');
    setDate(todayIso());
    setD(String(days));
    setTried(false);
    setOff([]);
  }, [open, days]);
  if (!open) return null;
  // Jovial, 18 Dec (Q4, replaces 17 Dec's "as typed"): the invoice prefix (a Commission setting) is shown fixed before the box
  const full = withPrefix(n, commState().settings.invPrefix);
  const nd = Number(d);
  const errs = {
    no: !n.trim() ? 'Enter the invoice number.' : taken.includes(full) ? 'That number is already used.' : null,
    date: !date ? 'Enter the invoice date.' : null,
    days: !d || !Number.isInteger(nd) || nd < 1 ? 'Enter the days, 1 or more.' : null,
  };
  const tot = totalOf(off);
  const submit = () => {
    setTried(true);
    if (!errs.no && !errs.date && !errs.days && !tot.below) go(full, date, nd, off);
  };
  const plus = (iso: string, k: number) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + k * 86_400_000).toISOString().slice(0, 10);
  const remind = reminders.length ? `At ${reminders.map((r) => (r === 0 ? 'the due date' : `+${r}`)).join(', ').replace(/, ([^,]*)$/, ' and $1')} days, until it’s paid` : 'None set in Settings';
  return (
    <Sheet
      open
      onClose={onClose}
      center
      className="iform"
      title={title}
      sub={sub}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={submit}>Raise invoice</Button>
          </div>
        </div>
      }
    >
      <div className="iform__grid">
        {note && <div className="iform__wide">{note}</div>}
        <dl className="iform__wide cl-sum">
          <div>
            <dt>Invoice total</dt>
            <dd className="num">{tot.text}</dd>
          </div>
          <div>
            <dt>Credits on it</dt>
            <dd>
              {credits.length
                ? credits.map((c) => (
                    <Checkbox key={c.id} id={`craise-cr-${c.id}`} checked={!off.includes(c.id)} onChange={(on) => setOff(on ? off.filter((x) => x !== c.id) : [...off, c.id])}>
                      {c.text}
                    </Checkbox>
                  ))
                : 'None'}
            </dd>
          </div>
          {/* Jovial, 18 Dec: no Sent to */}
          <div>
            <dt>Reminders</dt>
            <dd>{remind}</dd>
          </div>
        </dl>
        {tot.below && (
          <p className="iform__wide cmp-warn" role="alert" id="craise-below">
            {tot.below}
          </p>
        )}
        <Field id="craise-date" label="Invoice date" required error={tried ? errs.date : null}>
          <DateInput id="craise-date" value={date} invalid={tried && !!errs.date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field id="craise-days" label="Due in (days)" required error={tried ? errs.days : null} hint={!errs.days && date ? `Due ${dayText(plus(date, nd))}` : undefined}>
          <TextInput id="craise-days" inputMode="numeric" value={d} invalid={tried && !!errs.days} onChange={(e) => setD(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field id="cxero-no" label="Invoice number" required error={tried ? errs.no : null}>
          <TextInput id="cxero-no" value={n} leading={invLead()} invalid={tried && !!errs.no} onChange={(e) => setN(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

type Draft = { side: 'uni' | 'rp' | ''; type: (typeof TX_TYPES)[number]; amount: number | null; period: number | null; date: string };
/**
 * Add lines (Jovial, 17 Nov, after the Finance demo): what the rules don't make, added to an application by hand, one
 * or several at once, with why. A University → GSP line gives the RP its usual share.
 */
export function AddLinesSheet({ app: given, res, by, onClose, onDone, ask, side, currency, pick }: { app: string | null; res: Result; by: string; onClose: () => void; onDone: (msg: string) => void; ask: AskFn; side?: 'uni' | 'rp'; /** E32: an application with no lines yet: its university's currency. */ currency?: string; /** Jovial, 18 Dec (Q6): opened from Commission lines with app '': the applications to pick from. */ pick?: { id: string; label: string; currency: string }[] }) {
  // Jovial and Suman, 19 Nov: the side follows where Add lines was opened from (an RP line: GSP → RP); otherwise it's chosen
  const blank = (): Draft => ({ side: side ?? '', type: TX_TYPES[0], amount: null, period: null, date: todayIso() });
  const [rows, setRows] = useState<Draft[]>([blank()]);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [chosen, setChosen] = useState('');
  const [q, setQ] = useState('');
  // Jovial, 22 Dec (R862): with no application, whose line it is (the university or the RP) and its currency
  const [ownUni, setOwnUni] = useState('');
  const [ownRp, setOwnRp] = useState('');
  const [ownCur, setOwnCur] = useState('');
  useEffect(() => {
    setRows([blank()]);
    setReason('');
    setTried(false);
    setChosen('');
    setQ('');
    setOwnUni('');
    setOwnRp('');
    setOwnCur('');
  }, [given, side]); // eslint-disable-line react-hooks/exhaustive-deps
  if (given === null) return null;
  const picking = given === '';
  const app = given || chosen;
  const a = app ? res.byApp.get(app) : undefined;
  // R862: the Application is optional on Commission lines; without one, the line names its university or RP
  const loose = picking && !app;
  const needUni = loose && rows.some((r) => r.side === 'uni');
  const needRp = loose && rows.some((r) => r.side === 'rp');
  const cur = loose ? ownCur : a?.summary.currency ?? (picking ? pick?.find((x) => x.id === app)?.currency : currency) ?? '';
  // the currencies there are lines in, and the university's own first (data, not a list here)
  const curOptions = [...new Set([ownUni ? uniCurrency(ownUni) : '', ...res.txs.map((t) => t.currency)].filter(Boolean))];
  const uniOptions = [...ctxUnis()].sort((x, y) => x.name.localeCompare(y.name));
  const rpOptions = [...ctxRps()].sort((x, y) => x.name.localeCompare(y.name));
  const qn = q.trim().toLowerCase();
  const hits = picking && qn && !chosen ? (pick ?? []).filter((x) => x.id.toLowerCase().includes(qn) || x.label.toLowerCase().includes(qn)).slice(0, 6) : [];
  const rowErr = (r: Draft) => (!r.side ? 'Choose the side.' : r.amount == null || Number.isNaN(r.amount) || r.amount === 0 ? 'Enter the amount (a minus for a credit).' : !r.date ? 'Choose the date it’s due from.' : null);
  const err = { app: picking ? null : app ? null : 'Choose the application.', uni: needUni && !ownUni ? 'Choose the university, or an application.' : null, rp: needRp && !ownRp ? 'Choose the RP, or an application.' : null, cur: loose && !ownCur ? 'Choose the currency.' : null, rows: rows.some(rowErr) ? 'Check each line.' : null, reason: reason.trim() ? null : 'Say why the rules don’t make this line.' };
  const set = (i: number, p: Partial<Draft>) => setRows((x) => x.map((r, k) => (k === i ? { ...r, ...p } : r)));
  const go = () => {
    setTried(true);
    if (err.app || err.uni || err.rp || err.cur || err.rows || err.reason) return;
    ask(`Add ${rows.length} ${rows.length === 1 ? 'line' : 'lines'} ${app ? `to ${a?.student ?? app}` : 'about no one application'}?`, 'Add', <p>{rows.map((r) => `${r.side ? SIDES[r.side] : ''}: ${r.type === 'Clawback' && r.side === 'rp' ? 'Clawback (a recovery)' : r.type}, ${money(MINUS_TYPES.includes(r.type) ? -Math.abs(r.amount!) : r.amount!, cur)}`).join('; ')}. They’re worked like any other line, and logged with why.{rows.some((r) => r.type === 'Clawback' && r.side === 'rp') ? ' A clawback from the RP is taken off its next invoice request.' : ''}</p>, () => {
      addLines(app, rows.map((r) => ({ side: r.side as 'uni' | 'rp', type: r.type, amount: r.amount!, period: r.period ?? undefined, date: r.date })), reason.trim(), by, loose ? { uni: needUni ? ownUni : undefined, rp: needRp ? ownRp : undefined, currency: ownCur } : {});
      onDone(`${rows.length} ${rows.length === 1 ? 'line' : 'lines'} added${app ? ` to ${app}` : ''}.`);
    });
  };
  return (
    <Sheet
      open
      onClose={onClose}
      center
      expandable
      className="iform"
      title={picking ? 'Add line' : 'Add lines'}
      sub={a ? `${a.student} · ${a.uniName}, in ${cur}` : app || 'A line the rules don’t make: on an application, or on none'}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={go}>Add</Button>
          </div>
        </div>
      }
    >
      <div className="iform__grid">
        {picking && (
          <Field id="cadd-app" label="Application" optional className="iform__wide" error={tried ? err.app : null} hint={chosen ? 'The line shows on this application’s Commission tab.' : 'Search by application ID or student. Leave it empty for a line about no one application.'}>
            <TextInput
              id="cadd-app"
              value={chosen ? pick?.find((x) => x.id === chosen)?.label ?? chosen : q}
              invalid={tried && !!err.app}
              trailing={chosen ? <button type="button" className="btn btn--link" onClick={() => (setChosen(''), setQ(''))}>Change</button> : undefined}
              readOnly={!!chosen}
              onChange={(e) => setQ(e.target.value)}
            />
            {hits.length > 0 && (
              <ul className="cadd__hits" role="listbox" aria-label="Applications">
                {hits.map((x) => (
                  <li key={x.id} role="option" aria-selected={false}>
                    <button type="button" className="cadd__hit" onClick={() => (setChosen(x.id), setQ(''))}>
                      {x.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {qn && !chosen && !hits.length && <p className="cmuted">No application matches.</p>}
          </Field>
        )}
        {needUni && (
          <Field id="cadd-uni" label="University" required error={tried ? err.uni : null}>
            <SelectInput id="cadd-uni" value={ownUni} placeholder="Choose the university" invalid={tried && !!err.uni} onChange={(e) => (setOwnUni(e.target.value), !ownCur && setOwnCur(uniCurrency(e.target.value)))}>
              {uniOptions.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </SelectInput>
          </Field>
        )}
        {needRp && (
          <Field id="cadd-rp" label="RP" required error={tried ? err.rp : null}>
            <SelectInput id="cadd-rp" value={ownRp} placeholder="Choose the RP" invalid={tried && !!err.rp} onChange={(e) => setOwnRp(e.target.value)}>
              {rpOptions.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </SelectInput>
          </Field>
        )}
        {loose && (
          <Field id="cadd-cur" label="Currency" required error={tried ? err.cur : null}>
            <SelectInput id="cadd-cur" value={ownCur} placeholder="Choose the currency" invalid={tried && !!err.cur} onChange={(e) => setOwnCur(e.target.value)}>
              {curOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectInput>
          </Field>
        )}
        {rows.map((r, i) => (
          <div key={i} className="iform__wide cadd__row">
            <Field id={`cadd-side-${i}`} label="Side" required>
              {/* Jovial, 22 Dec (R862, replaces R807): either side; an RP line added here follows no university line */}
              <SelectInput id={`cadd-side-${i}`} value={r.side} placeholder="Choose the side" disabled={!!side} invalid={tried && !r.side} onChange={(e) => set(i, { side: e.target.value as Draft['side'] })}>
                {(side ? [side] : SIDE_KEYS).map((k) => (
                  <option key={k} value={k}>
                    {SIDES[k]}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field id={`cadd-type-${i}`} label="Type" required>
              <SelectInput id={`cadd-type-${i}`} value={r.type} onChange={(e) => set(i, { type: e.target.value as Draft['type'] })}>
                {/* Jovial, 21 Dec: the side's line types (from data), each posted as its engine kind */}
                {addableOf(r.side).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field id={`cadd-amt-${i}`} label={cur ? `Amount (${cur})` : 'Amount'} required error={tried ? rowErr(r) : null} hint={MINUS_TYPES.includes(r.type) ? (r.side === 'rp' ? 'Always a minus: taken off the RP’s next invoice.' : 'Always a minus.') : undefined}>
              <TextInput id={`cadd-amt-${i}`} inputMode="decimal" value={numText(r.amount)} invalid={tried && !!rowErr(r)} onChange={(e) => set(i, { amount: numOf(e.target.value) })} />
            </Field>
            <Field id={`cadd-per-${i}`} label="Study period" optional>
              <TextInput id={`cadd-per-${i}`} inputMode="numeric" value={numText(r.period)} onChange={(e) => set(i, { period: numOf(e.target.value) })} />
            </Field>
            <Field id={`cadd-date-${i}`} label="Due from" required>
              <DateInput id={`cadd-date-${i}`} value={r.date} onChange={({ target: { value: v } }) => set(i, { date: v })} />
            </Field>
            {rows.length > 1 && (
              <button type="button" className="btn btn--link" onClick={() => setRows((x) => x.filter((_, k) => k !== i))}>
                Remove
              </button>
            )}
          </div>
        ))}
        <button type="button" className="btn btn--link iform__wide" onClick={() => setRows((x) => [...x, blank()])}>
          Add another line
        </button>
        <Field id="cadd-why" label="Why" required className="iform__wide" error={tried ? err.reason : null}>
          <TextInput id="cadd-why" value={reason} invalid={tried && !!err.reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

/** An application's own commission actions (17 Nov), on its Commission tab: Add lines and Student withdrew. Finance only. */
export function AppActions({ app, res, by, addOnly, currency }: { app: string; res: Result; by: string; /** E32: no lines yet, so only Add lines. */ addOnly?: boolean; currency?: string }) {
  const { ask, dialog } = useAsk();
  const [adding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [msg, setMsg] = useState('');
  const left = (commState().withdrawals ?? []).find((w) => w.app === app);
  return (
    <div className="capp-acts">
      <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
        Add lines
      </Button>
      {addOnly ? null : left ? (
        <span className="cmuted">
          Withdrew {dayText(left.date)}, recorded by {left.by}: {left.reason}
        </span>
      ) : (
        <Button size="sm" variant="secondary" onClick={() => setLeaving(true)}>
          Student withdrew
        </Button>
      )}
      {msg && (
        <span className="cmuted" role="status">
          {msg}
        </span>
      )}
      {adding && <AddLinesSheet app={app} res={res} by={by} ask={ask} currency={currency} onClose={() => setAdding(false)} onDone={(m) => (setMsg(m), setAdding(false))} />}
      {leaving && <WithdrawSheet app={app} res={res} by={by} ask={ask} onClose={() => setLeaving(false)} onDone={(m) => (setMsg(m), setLeaving(false))} />}
      {dialog}
    </div>
  );
}

/**
 * Key details from Commission lines (Jovial, 17 Nov): the application's commission Key details beside the line, to see
 * and change without leaving the page. Changes go on the application and its log, as they do there. Another RP's
 * enrolment the portal doesn't hold shows its details read only.
 */
export function KeyDetailsSheet({ app, res, apps, setApps, by, onClose, say }: { app: string | null; res: Result; apps: Application[]; setApps?: (fn: (l: Application[]) => Application[]) => void; by: string; onClose: () => void; say: (m: string) => void }) {
  if (!app) return null;
  const a = apps.find((x) => x.id === app);
  const l = res.byApp.get(app);
  const update = (fn: (x: Application) => Application) => setApps?.((list) => list.map((x) => (x.id === app ? fn(x) : x)));
  const log = (text: string) => update((x) => ({ ...x, history: [...x.history, { at: Date.now(), who: 'gsp', text, by }] }));
  const m = l?.summary;
  return (
    <Sheet open onClose={onClose} center expandable className="iform" title="Key details" sub={l ? `${app} · ${l.student} · ${l.uniName}` : app}>
      {a && setApps ? (
        <dl className="cdl ckeys">
          <FeeRows a={a} me={by} currency={m?.currency ?? ''} update={update} log={log} say={say} />
        </dl>
      ) : (
        <div className="iform__grid">
          <p className="iform__wide cmuted">This enrolment isn’t an application in this portal; its details as recorded:</p>
          {m && (
            <ul className="iform__wide">
              <li>Tuition fee a year: {m.fee != null ? money(m.fee, m.currency) : 'Not added yet'}</li>
              <li>Scholarship a year: {m.scholarship != null ? money(m.scholarship, m.currency) : 'Not added yet'}</li>
              <li>Paid: {m.payUnit ?? '—'}, for {m.chargeable ?? '—'}</li>
              <li>Invoice on: {m.trigger ?? '—'}</li>
            </ul>
          )}
        </div>
      )}
    </Sheet>
  );
}

/** Jovial, 18 Dec (Q4): the invoice prefix from Settings, shown fixed before every invoice number box. */
export const invLead = () => commState().settings.invPrefix || undefined;
/** Suman, 18 Nov: an invoice number with the invoice prefix in front, unless it was typed with it. */
/** Finance's next number in a sequence: the prefix and the count so far plus one (four digits), skipping numbers taken. */
export function nextNumber(prefix: string, count: number, taken: string[]) {
  let n = count + 1;
  while (taken.includes(withPrefix(String(n).padStart(4, '0'), prefix))) n++;
  return withPrefix(String(n).padStart(4, '0'), prefix);
}
export const withPrefix = (n: string, prefix?: string) => {
  const x = n.trim();
  return !x || !prefix || x.toUpperCase().startsWith(prefix.toUpperCase()) ? x : `${prefix}${x}`;
};
