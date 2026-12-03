/**
 * Which commission lines the dashboards' money counts (3 Dec, Jovial: Leadership money counts only invoiced or paid
 * lines, as Finance's "Invoiced or paid"): a paid line, a university line on an invoice, an RP line approved to pay.
 * Estimates (Expected), lines not invoiced yet and lines that count toward nothing (Not payable, Credited) are out.
 * One rule, read by Leadership and by Finance's IP & RP analysis.
 */
import { ACTION_FROM, groupOf } from '../finance/commission/model';
import type { Tx } from '../finance/commission/engine';

export const invoicedOrPaid = (t: Pick<Tx, 'side' | 'status' | 'invoice'>) => {
  const g = groupOf(t.side, t.status);
  if (g === 'none') return false;
  return g === 'paid' || (t.side === 'uni' ? !!t.invoice : (ACTION_FROM.pay as readonly string[]).includes(t.status));
};
/** The words for it, for a table's subtitle. */
export const INVOICED_OR_PAID = 'invoiced or paid lines only (estimates, lines not invoiced yet, Not payable and Credited out)';
