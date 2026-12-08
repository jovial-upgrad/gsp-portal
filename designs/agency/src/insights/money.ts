/**
 * Which commission lines the dashboards' money counts (3 Dec, Jovial: Leadership money counts only invoiced or paid
 * lines, as Finance's "Invoiced or paid"): a paid line, a university line on an invoice, an RP line approved to pay.
 * Estimates (Expected), lines not invoiced yet and lines that count toward nothing (Not payable, Credited) are out.
 * One rule, read by Leadership and by Finance's IP & RP analysis.
 */
import { ACTION_FROM, groupOf } from '../finance/commission/model';
import type { Tx } from '../finance/commission/engine';

export const invoicedOrPaid = (t: Pick<Tx, 'side' | 'status' | 'invoice'> & { creditSettled?: boolean }) => {
  const g = groupOf(t.side, t.status);
  // R491: a line settled by its credit note in full counts toward nothing, as Credited did
  if (g === 'none' || t.creditSettled) return false;
  return g === 'paid' || (t.side === 'uni' ? !!t.invoice : (ACTION_FROM.pay as readonly string[]).includes(t.status));
};
/** Jovial, 8 Dec (Q21): Leadership's money counts paid lines only, as Finance and RP cost of sales % do. */
export const paidOnly = (t: Pick<Tx, 'side' | 'status'> & { creditSettled?: boolean }) => groupOf(t.side, t.status) === 'paid' && !t.creditSettled;
export const PAID_ONLY = 'Paid lines only (estimates, invoiced but unpaid lines, Not payable and lines settled by a credit note are out)';
/** The words for it, for a table's subtitle. */
export const INVOICED_OR_PAID = 'invoiced or paid lines only (estimates, lines not invoiced yet, Not payable and Credited out)';

/**
 * A line in AUD (Suman, 7 Dec, R494): the AUD Finance entered from Xero when there is one (locked, never converted
 * again), else the line converted at the dashboards' rates (`aud`).
 */
export const lineAud = (t: Pick<Tx, 'amount' | 'currency' | 'audXero'>, aud: (n: number, cur: string) => number) => (t.audXero ? t.audXero.aud : aud(t.amount, t.currency));
