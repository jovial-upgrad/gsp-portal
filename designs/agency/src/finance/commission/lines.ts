/**
 * Commission lines (Jovial, 9 Nov): which lines a view shows, and the CSV it exports. Pure, so the page and the
 * tests use the same filter: Export CSV downloads exactly the lines shown (the switch, the status tab, the filters,
 * Due between and the search).
 */
import type { Tx } from './engine';
import { LINE_TABS, SIDES, quickOf, roundMoney, type CommState, type QuickKey, type Side } from './model';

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
  /**
   * Jovial, 2 Dec: only lines whose application Finance has verified, or not (REVIEW_STATES). QA round 3 (S3): one
   * choice; To review means past the visa stage (Settings' fee gate) and not verified yet, so a line not ready to
   * review is in neither.
   */
  review?: string[];
};
export const blankView = (side: Side): LineView => ({ side, tab: 'all', who: [], regions: [], types: [], statuses: [], from: '', to: '', q: '' });

/** The lines a view shows, soonest due first. */
export function filterLines(txs: Tx[], v: LineView, invoiceNo: (t: Tx) => string = (t) => t.invoice ?? '', appliedOf: (t: Tx) => string = () => '', reviewOf: (app: string) => string = () => ''): Tx[] {
  const q = v.q.trim().toLowerCase();
  return txs
    .filter((t) => t.side === v.side)
    .filter((t) => v.tab === 'all' || quickOf(t.side, t.status) === v.tab)
    // Suman, 18 Nov (replaces 16 Nov): lines that count toward nothing (Not payable, Credited, credit notes) show in All,
    // marked, so the record is complete
    .filter((t) => !v.who.length || v.who.includes(v.side === 'uni' ? t.uni : t.rp))
    .filter((t) => !v.regions.length || v.regions.includes(t.region))
    .filter((t) => !v.types.length || v.types.includes(t.type))
    .filter((t) => !v.statuses.length || v.statuses.includes(t.status))
    .filter((t) => !v.lapsed || !!t.claimLapsed)
    .filter((t) => !v.applied?.length || v.applied.includes(appliedOf(t)))
    .filter((t) => !v.promos?.length || v.promos.includes(t.promo ?? ''))
    .filter((t) => !v.mps?.length || v.mps.includes(t.mp ?? ''))
    .filter((t) => !v.review?.length || v.review.includes(reviewOf(t.app)))
    .filter((t) => (!v.from || t.due >= v.from) && (!v.to || t.due <= v.to))
    .filter((t) => !q || [t.student, t.app, t.id, invoiceNo(t), t.calc ?? ''].some((x) => x.toLowerCase().includes(q)))
    .sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
}

/** What the filters say, for Admin › Logs: "RPs · In progress · Due 2026-11-01 to 2026-11-30". */
export const viewText = (v: LineView, names: (id: string) => string) =>
  [
    v.side === 'uni' ? 'Universities' : 'RPs',
    (LINE_TABS.find((x) => x.key === v.tab) ?? LINE_TABS[0])[v.side === 'uni' ? 'label' : 'rpLabel'],
    v.who.length ? v.who.map(names).join(', ') : '',
    v.regions.join(', '),
    v.types.join(', '),
    v.statuses.join(', '),
    (v.promos ?? []).join(', '),
    (v.mps ?? []).map(names).join(', '),
    (v.review ?? []).join(', '),
    v.from || v.to ? `Due ${v.from || '…'} to ${v.to || '…'}` : '',
    v.q ? `“${v.q}”` : '',
  ]
    .filter(Boolean)
    .join(' · ');

/**
 * Finance, 1 Dec: a line's transaction date: the date of the invoice it's on (GSP's to the university), or the day the
 * RP's invoice for it came in. Empty: not invoiced yet.
 */
export function txDateOf(t: Tx, s: Pick<CommState, 'invoices' | 'rpInvoices'>): string {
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
    ['Transaction ID', 'Calculation ID', 'Type', 'Commission item', 'What it’s for', 'Promotion', 'GSP ID', 'Student', 'University', 'Course', 'Intake', 'RP', 'Sales region', 'Transaction date', 'Due', 'Amount', 'GST', 'Total incl. GST', 'Currency', 'Status', 'Invoice', 'Bill', 'Reverses', 'Matches', 'Overridden', 'Master partner', 'Via RP', 'Working'],
    ...txs.map((t) => [t.id, t.calc ?? '', t.type, SIDES[t.side], t.what, t.promo ?? '', t.app, t.student, t.uniName, t.course, t.intake, t.rpName, t.region, s ? txDateOf(t, s) : '', t.due, t.amount, gstOf(t), totalOf(t), t.currency, t.status, t.invoice ?? '', t.bill ?? '', t.reverses ?? '', t.matches ?? '', t.override ? `${t.override.by}: ${t.override.reason}` : '', t.mp ? t.rpName : '', t.viaRpName ?? '', workingOf(t)]),
  ];
}

/** QA round 3 (B4): what's still owed on a line, before GST and including it (the engine works both out). */
export const owedNet = (t: Tx) => t.owed ?? roundMoney(t.amount - (t.received ?? 0), t.currency);
export const owedGross = (t: Tx) => (t.gst ? t.owedGross ?? roundMoney(owedNet(t) + (t.gst * owedNet(t)) / (t.amount || 1), t.currency) : owedNet(t));
/** What came in for a line, before GST: all of what's owed when it's paid in full, else its share at the line's GST rate. */
export const netOf = (t: Tx, gross: number) => (!t.gst ? gross : Math.abs(gross - owedGross(t)) < 0.005 ? owedNet(t) : roundMoney((gross * t.amount) / (t.amount + t.gst), t.currency));

