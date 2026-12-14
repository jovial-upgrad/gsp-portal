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
/** Jovial, 14 Dec: a line's own AUD (entered, or at the rate kept for it) wins; else the dashboards' conversion. */
export const lineAud = (t: Pick<Tx, 'amount' | 'currency' | 'audXero' | 'aud'>, aud: (n: number, cur: string) => number) => (t.aud ? t.aud.aud : t.audXero ? t.audXero.aud : aud(t.amount, t.currency));

/**
 * Jovial, 9 Dec (AUD basis): a line in AUD at the Admin › Currency Exchange rate in force on the date its money moved:
 * a paid line on its paid date, an invoiced line on its invoice date, else its payable date. Older weeks' rates are
 * kept dated (R425); the week in force is the latest one starting on or before that date (the oldest kept, before it).
 */
export type FxAt = { week: string; rows: { code: string; aud: number }[] };
export function audOnDate(fx: FxAt[], amount: number, cur: string, date: string) {
  if (cur === 'AUD') return amount;
  const weeks = [...fx].sort((a, b) => b.week.localeCompare(a.week));
  const w = weeks.find((x) => x.week <= date) ?? weeks[weeks.length - 1];
  return amount * (w?.rows.find((r) => r.code === cur)?.aud ?? 0);
}
/** The date a line's money moved: paid date, else invoice date, else its payable date. */
export function moneyDate(t: Pick<Tx, 'id' | 'trigger'>, paidOn: Map<string, string>, invoicedOn: (t: Pick<Tx, 'id' | 'trigger'>) => string) {
  return paidOn.get(t.id) || invoicedOn(t) || t.trigger;
}
export const AUD_BASIS = 'AUD at the Admin › Currency Exchange rate in force on the paid date (a line Finance entered from Xero keeps its Xero AUD)';
