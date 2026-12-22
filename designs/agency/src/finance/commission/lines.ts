/**
 * Commission lines (Jovial, 9 Nov): which lines a view shows, and the CSV it exports. Pure, so the page and the
 * tests use the same filter: Export CSV downloads exactly the lines shown (the switch, the status tab, the filters,
 * Due between and the search).
 */
import type { Tx } from './engine';
import { DIFF_TYPES, GROUPS, HELD, LINE_TABS, LINE_TYPES, LINE_TYPE_OF, PAY_UNITS, QUICK, SIDES, TO_RECOVER, TUITION_NOTICE_SLOTS, groupOf, money, quickOf, roundMoney, type CommState, type QuickKey, type Side } from './model';

export type LineView = {
  side: Side;
  tab: QuickKey | 'all';
  /** University ids (Universities) or RP ids (RPs). */
  who: string[];
  regions: string[];
  types: string[];
  statuses: string[];
  from: string;
  to: string;
  q: string;
  /** Only lines past their claim window, still unclaimed (R105). */
  lapsed?: boolean;
  /** 17 Nov: only GSP → RP lines priced by these terms (an agreement, a notice, the own flat share). */
  applied?: string[];
  /** Finance, 1 Dec: only lines worked out on these promotions, additional commissions or notices. */
  promos?: string[];
  /** Jovial, 2 Dec: only lines paid to these master partners. */
  mps?: string[];
  /** Suman, 7 Dec (R497): the other party: on University lines, these RPs' students; on RP lines, these universities. */
  others?: string[];
  /** Jovial, 16 Dec: University lines whose university belongs to these institution partners (each university's `ip`). */
  ips?: string[];
  /** Suman, 7 Dec: only these intakes ("Jul 2026"). */
  intakes?: string[];
  /** Suman, 7 Dec: only lines for RPs these BDMs look after (RP Ops' records). */
  bdms?: string[];
  /**
   * Jovial, 2 Dec: only lines whose application Finance has verified, or not (REVIEW_STATES). QA round 3 (S3): one
   * choice; To review means past the visa stage (Settings' fee gate) and not verified yet, so a line not ready to
   * review is in neither. QA r3b (S3): and not settled yet (Paid, Credited, Not payable): a settled line has nothing
   * left to check.
   */
  review?: string[];
};
export const blankView = (side: Side): LineView => ({ side, tab: 'all', who: [], regions: [], types: [], statuses: [], from: '', to: '', q: '' });

/**
 * QA r3b (N11): what a line is, by one name everywhere (the table, its window, the CSV, the Type filter): a minus line on
 * a credit note, or one reversing a line, is a Credit note, whatever the engine posted it as.
 */
// Jovial, 18 Dec: promotions, additional commission and bonus schemes are one thing now, Extra commission (GSP's alone)
// Jovial, 21 Dec (engineering walkthrough): the line types from data (LINE_TYPE_OF): university Course commission,
// Volume tier, Extra commission, IP commission; RP Course commission and Notice
export const typeOf = (t: Pick<Tx, 'type' | 'reverses' | 'onCreditNote'> & { side?: Tx['side']; key?: string }): string => {
  if (t.reverses || t.onCreditNote) return 'Credit note';
  if (!t.side) return t.type;
  const slot = t.key ? t.key.split('|').slice(2).join('|') : '';
  if (t.side === 'rp' && TUITION_NOTICE_SLOTS.some((p) => slot.startsWith(p))) return LINE_TYPES.rp[0];
  return LINE_TYPE_OF[t.side][t.type] ?? t.type;
};
/** The Type filter's options for a side: its line types, then the difference lines. */
export const typeOptions = (side: Side): string[] => [...LINE_TYPES[side], ...DIFF_TYPES];
/** QA r3b (N3): the study period a line is for, as "Year 1, Sem 2" (the year of the course, the period in that year). */
// Jovial, 18 Dec: the period's word from how the university pays (PAY_UNITS): Sem, Tri or Term; a semester when unknown
const termLetter = (u?: string) => `${(PAY_UNITS.find((p) => p.label === u) ?? PAY_UNITS[1]).short} `;
export const periodOf = (t: Pick<Tx, 'period' | 'year' | 'term' | 'payUnit'>): string => (t.period == null ? '' : t.year && t.payUnit === 'Year' ? `Year ${t.year}` : t.year && t.term ? `Year ${t.year}, ${termLetter(t.payUnit)}${t.term}` : `Study period ${t.period}`);
/** Jovial, 22 Dec (R883): a university Extra commission line made by a promotion (or additional commission) names it: its stamped `promo`. */
export const extraName = (t: Pick<Tx, 'type' | 'reverses' | 'onCreditNote' | 'promo'> & { side?: Tx['side'] }): string | undefined => (t.side === 'uni' && t.promo && typeOf(t) === LINE_TYPES.uni[2] ? t.promo : undefined);
/** The type as Finance reads it: "Extra commission · High achiever award" for a promotion line, else the type. */
export const typeLabel = (t: Pick<Tx, 'type' | 'reverses' | 'onCreditNote' | 'promo'> & { side?: Tx['side'] }): string => [typeOf(t), extraName(t)].filter(Boolean).join(' · ');
/** "Course commission · Year 1, Sem 2". */
export const kindOf = (t: Pick<Tx, 'type' | 'reverses' | 'onCreditNote' | 'period' | 'year' | 'term'> & { side?: Tx['side'] }) => [typeOf(t), periodOf(t)].filter(Boolean).join(' · ');
/**
 * QA r3b (N4): a line's quick filter. A held line sits where its invoice does: Invoiced once it's on one (or, for an
 * RP, once its invoice was asked for), otherwise Not ready yet (it can't be invoiced while held).
 */
export const quickOfTx = (t: Pick<Tx, 'side' | 'status' | 'invoice' | 'requested'>): QuickKey | undefined =>
  (HELD as readonly string[]).includes(t.status) ? ((t.side === 'uni' ? t.invoice : t.requested) ? 'invoiced' : 'estimate') : quickOf(t.side, t.status);

/**
 * The lines To review takes: Ready to invoice (or, GSP → RP, Ready to request). Jovial, 21 Dec: no "Expected lines due
 * within" window any more (the setting is gone, R746).
 */
export const READY_STATES = (side: Side): readonly string[] => QUICK.find((q) => q.key === 'ready')?.[side] ?? [];
export const reviewable = (t: Pick<Tx, 'side' | 'status'>) => READY_STATES(t.side).includes(t.status);
/** "Ready to invoice lines": what To review takes, in words, from the same source. */
export const reviewText = (side: Side) => `${READY_STATES(side).join(' or ')} lines`;

/** QA r3b (S3): a line with nothing left to do on it: Paid (or Recovered), Credited or Not payable. */
export const isSettled = (t: Pick<Tx, 'side' | 'status'>) => ['paid', 'none'].includes(groupOf(t.side, t.status) ?? '');
/** The statuses that settle a side's lines, from the status groups: "Paid or Not payable". */
export const settledText = (side: Side) => {
  const xs = GROUPS.filter((g) => g.key === 'paid' || g.key === 'none').flatMap((g) => [...g[side]] as string[]);
  return xs.length > 1 ? `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}` : xs.join('');
};

/** The lines a view shows, soonest due first. */
export function filterLines(txs: Tx[], v: LineView, invoiceNo: (t: Tx) => string = (t) => t.invoice ?? '', appliedOf: (t: Tx) => string = () => '', reviewOf: (t: Tx) => string = () => '', bdmOf: (rp: string) => string = () => '', ipOf: (uni: string) => string = () => ''): Tx[] {
  const q = v.q.trim().toLowerCase();
  return txs
    .filter((t) => t.side === v.side)
    .filter((t) => v.tab === 'all' || quickOfTx(t) === v.tab)
    // Suman, 18 Nov (replaces 16 Nov): lines that count toward nothing (Not payable, Credited, credit notes) show in All,
    // marked, so the record is complete
    .filter((t) => !v.who.length || v.who.includes(v.side === 'uni' ? t.uni : t.rp))
    .filter((t) => !v.regions.length || v.regions.includes(t.region))
    .filter((t) => !v.types.length || v.types.includes(typeOf(t)))
    .filter((t) => !v.statuses.length || v.statuses.includes(t.status))
    .filter((t) => !v.lapsed || !!t.claimLapsed)
    .filter((t) => !v.applied?.length || v.applied.includes(appliedOf(t)))
    .filter((t) => !v.promos?.length || v.promos.includes(t.promo ?? ''))
    .filter((t) => !v.mps?.length || v.mps.includes(t.mp ?? ''))
    .filter((t) => !v.others?.length || v.others.includes(otherOf(t)))
    .filter((t) => !v.ips?.length || v.ips.includes(ipOf(t.uni)))
    .filter((t) => !v.intakes?.length || v.intakes.includes(t.intake))
    .filter((t) => !v.bdms?.length || v.bdms.includes(bdmOf(studentRp(t))))
    .filter((t) => !v.review?.length || v.review.includes(reviewOf(t)))
    .filter((t) => (!v.from || t.due >= v.from) && (!v.to || t.due <= v.to))
    .filter((t) => !q || [t.student, t.app, t.id, invoiceNo(t), t.calc ?? ''].some((x) => x.toLowerCase().includes(q)))
    .sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
}

/** Suman, 7 Dec: the RP whose student a line is for (a master partner's line: the RP the student came through). */
export const studentRp = (t: Pick<Tx, 'rp' | 'viaRp'>) => t.viaRp ?? t.rp;
/** The other party of a line: the RP on a University line, the university on an RP line. */
export const otherOf = (t: Tx) => (t.side === 'uni' ? studentRp(t) : t.uni);

/** What the filters say, for Admin › Logs: "RPs · In progress · Due 2026-11-01 to 2026-11-30". */
export const viewText = (v: LineView, names: (id: string) => string, ipNames: (id: string) => string = (id) => id) =>
  [
    v.side === 'uni' ? 'Universities' : 'RPs',
    (LINE_TABS.find((x) => x.key === v.tab) ?? LINE_TABS[0])[v.side === 'uni' ? 'label' : 'rpLabel'],
    v.who.length ? v.who.map(names).join(', ') : '',
    v.regions.join(', '),
    v.types.join(', '),
    v.statuses.join(', '),
    (v.promos ?? []).join(', '),
    (v.mps ?? []).map(names).join(', '),
    (v.ips ?? []).map(ipNames).join(', '),
    (v.intakes ?? []).join(', '),
    (v.bdms ?? []).join(', '),
    (v.review ?? []).join(', '),
    v.from || v.to ? `Due ${v.from || '…'} to ${v.to || '…'}` : '',
    v.q ? `“${v.q}”` : '',
  ]
    .filter(Boolean)
    .join(' · ');

/**
 * A line's date (its transaction date): Jovial, 17 Dec (U41, rule 3.2, R606): the line's Invoice on date (`trigger`; an
 * RP line takes its university line's), estimated where the line is (`t.estimated`). Empty: not known yet. Suman, 7 Dec
 * (R492): a date Finance set by Edit wins. The invoice's own date is `invoiceDateOf`.
 */
export function txDateOf(t: Tx, _s?: Pick<CommState, 'invoices' | 'rpInvoices'>): string {
  return t.txDateSet || t.trigger || '';
}
/** The date of the invoice a line is on (GSP's to the university), or the day the RP's invoice for it came in. Empty: not invoiced yet. */
export function invoiceDateOf(t: Tx, s: Pick<CommState, 'invoices' | 'rpInvoices'>): string {
  if (t.side === 'uni') return (t.invoice && s.invoices.find((i) => i.number === t.invoice)?.date) || '';
  const r = t.rpInvoice ? s.rpInvoices.find((i) => i.id === t.rpInvoice) : s.rpInvoices.find((i) => i.txs.includes(t.id));
  return r ? new Date(r.at).toISOString().slice(0, 10) : '';
}
/** Finance, 1 Dec: GST as its own figure, on AUD lines only (blank for other currencies). */
export const gstOf = (t: Tx): number | '' => (t.currency === 'AUD' ? t.gst ?? 0 : '');
/** Finance, 1 Dec: the amount with its GST, on AUD lines only (blank for other currencies). */
export const totalOf = (t: Tx): number | '' => (t.currency === 'AUD' ? Math.round((t.amount + (t.gst ?? 0)) * 100) / 100 : '');
/** Jovial, 2 Dec: the master partners the lines pay, for the Master partner filter. */
export const mpOptions = (txs: Tx[]) => [...new Set(txs.filter((t) => t.mp).map((t) => t.mp!))].sort();
/** The promotions, additional commissions and notices the lines were worked out on, for the Promotion filter. */
export const promoOptions = (txs: Tx[], side: Side) => [...new Set(txs.filter((t) => t.side === side && t.promo).map((t) => t.promo!))].sort();

/** Suman, 2 Dec: how a line was worked out, in words, as its own CSV column: each step of its working in order. */
export const workingOf = (t: Tx) => (t.trace ?? []).map((st) => `${st.h}: ${st.t}`).join(' | ');

/** commission-lines.csv: one row per transaction, with the table's columns (Finance, 1 Dec) and its references. */
export function csvRows(txs: Tx[], s?: Pick<CommState, 'invoices' | 'rpInvoices'>): (string | number)[][] {
  return [
    ['Transaction ID', 'Calculation ID', 'Type', 'Commission item', 'What it’s for', 'Promotion', 'GSP ID', 'Student', 'University', 'Course', 'Intake', 'RP', 'Sales region', 'Line date', 'Due', 'Amount', 'GST', 'Total incl. GST', 'Currency', 'Status', 'Invoice', 'Bill', 'Reverses', 'Matches', 'Overridden', 'Master partner', 'Via RP', 'Course fee (set by Finance)', 'AUD', 'AUD rate', 'Working'],
    ...txs.map((t) => [t.id, t.calc ?? '', typeOf(t), SIDES[t.side], t.what, t.promo ?? '', t.app, t.student, t.uniName, t.course, t.intake, t.rpName, t.region, s ? txDateOf(t, s) : '', t.due, t.amount, gstOf(t), totalOf(t), t.currency, t.status, t.invoice ?? '', t.bill ?? '', t.reverses ?? '', t.matches ?? '', t.override ? `${t.override.by}: ${t.override.reason}` : '', t.mp ? t.rpName : '', t.viaRpName ?? '', t.feeSet ?? '', t.aud?.aud ?? '', t.aud ? (t.aud.src === 'Entered' ? `Entered by ${t.aud.by}` : t.aud.rate ?? '') : '', workingOf(t)]),
  ];
}

/** QA round 3 (B4): what's still owed on a line, before GST and including it (the engine works both out). */
export const owedNet = (t: Tx) => t.owed ?? roundMoney(t.amount - (t.received ?? 0), t.currency);
export const owedGross = (t: Tx) => (t.gst ? t.owedGross ?? roundMoney(owedNet(t) + (t.gst * owedNet(t)) / (t.amount || 1), t.currency) : owedNet(t));
/** What came in for a line, before GST: all of what's owed when it's paid in full, else its share at the line's GST rate. */
export const netOf = (t: Tx, gross: number) => (!t.gst ? gross : Math.abs(gross - owedGross(t)) < 0.005 ? owedNet(t) : roundMoney((gross * t.amount) / (t.amount + t.gst), t.currency));


/**
 * R493 (Suman, 7 Dec; Jovial: "until the calendar month ends"): a line already invoiced, requested or paid can still be
 * edited in place, its status too, while it was invoiced, paid or approved in the current calendar month. The month is
 * today's; after it ends the usual rules hold (Change amount, Credit note). Returns that month ("2026-12") or ''.
 */
export function monthOpen(t: Tx, s: Pick<CommState, 'invoices' | 'receipts' | 'rpInvoices' | 'rpPayments'>, today: string): string {
  const month = today.slice(0, 7);
  const kept = !!t.invoice || !!t.bill || !!t.requested || !!t.received || isSettled(t);
  if (!kept) return '';
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const dates = [
    ...s.invoices.filter((i) => i.number === t.invoice || i.txs.includes(t.id)).map((i) => i.date),
    ...s.receipts.filter((r) => r.txs.includes(t.id)).map((r) => r.date),
    ...s.rpInvoices.filter((i) => i.txs.includes(t.id) || i.id === t.rpInvoice).map((i) => day(i.at)),
    ...s.rpPayments.filter((p) => p.txs.includes(t.id)).map((p) => p.date),
  ];
  return dates.some((d) => d && d.startsWith(month)) ? month : '';
}
/** Jovial, 17 Dec: Mark paid's amount: above 0, or 0 when the recoveries set off cover the whole payment (the lines go Paid). */
export const paidAmountOk = (amount: number | null, due: number) => amount !== null && (amount > 0 || (amount === 0 && Math.abs(due) < 0.005));

/** Jovial, 17 Dec (B15): a recovery partly set off against a payment: what's still to recover, and what was set off. Empty when nothing was. */
export const recoveryLeft = (t: Pick<Tx, 'status' | 'amount' | 'recovered' | 'currency'>): string =>
  t.status === TO_RECOVER && (t.recovered ?? 0) > 0.005 ? `${money(roundMoney(t.amount + t.recovered!, t.currency), t.currency)} still to recover; ${money(t.recovered!, t.currency)} set off` : '';
