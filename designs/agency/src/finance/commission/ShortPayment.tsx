// Suman, 1 Dec: a university paid less than invoiced and no more is coming. Each line's invoice is credited in full
// (CN-{invoice}), and the lines are invoiced again at what came in, on a new invoice Finance numbers, recorded Paid.
// Replaces R199's "paid less for good" (write off the rest) and R202's difference-only rule for this case.
import { useEffect, useState } from 'react';
import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { Field, TextInput } from '../../components/forms';
import type { Tx } from './engine';
import { money, roundMoney } from './model';
import { commState } from './store';
import { withPrefix } from './credit';

/** One line paid less: the line, and what came in for it. */
export type ShortItem = { t: Tx; paid: number };

export function ShortPaymentSheet({ items, taken, onClose, onDone, ask }: { items: ShortItem[] | null; taken: string[]; onClose: () => void; onDone: (number: string, why: string) => void; ask: (title: string, action: string, body: React.ReactNode, go: () => void) => void }) {
  const [n, setN] = useState('');
  const [why, setWhy] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setN('');
    setWhy('');
    setTried(false);
  }, [items]);
  if (!items?.length) return null;
  const cur = items[0].t.currency;
  const uni = items[0].t.uniName;
  const invs = [...new Set(items.map((x) => x.t.invoice ?? ''))].filter(Boolean);
  const was = roundMoney(items.reduce((s, x) => s + x.t.amount, 0), cur);
  const got = roundMoney(items.reduce((s, x) => s + x.paid, 0), cur);
  const full = withPrefix(n, commState().settings.invPrefix);
  const err = {
    n: !n.trim() ? 'Enter the new invoice number.' : taken.includes(full) ? 'That number is already used.' : null,
    why: !why.trim() ? 'Say why the university paid less.' : null,
  };
  const go = () => {
    setTried(true);
    if (err.n || err.why) return;
    ask(
      `Credit ${invs.join(', ')} and invoice ${money(got, cur)} on ${full}?`,
      'Credit and re-invoice',
      <p>
        {invs.map((i) => `CN-${i}`).join(', ')} reverses {money(was, cur)} in full. {full} invoices {money(got, cur)}, what {uni} paid, and the payment is recorded on it, so it’s Paid. Both go to Xero in the month’s export. The RP lines follow what came in.
      </p>,
      () => onDone(full, why.trim()),
    );
  };
  return (
    <Sheet
      open
      onClose={onClose}
      center
      className="iform"
      title="Paid less: credit and re-invoice"
      sub={`${uni} paid ${money(got, cur)} of ${money(was, cur)}${items.some((x) => !!x.t.gst) ? ' (before GST; the new invoice adds GST again)' : ''}, and no more is coming`}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={go}>Credit and re-invoice</Button>
          </div>
        </div>
      }
    >
      <div className="iform__grid">
        <div className="iform__wide spay__wrap">
          <table className="ctab spay">
            <thead>
              <tr>
                <th>Line</th>
                <th>Invoice</th>
                <th className="ctab__num">Invoiced</th>
                <th className="ctab__num">Credit note</th>
                <th className="ctab__num">New invoice</th>
              </tr>
            </thead>
            <tbody>
              {items.map(({ t, paid }) => (
                <tr key={t.id}>
                  <td>
                    {t.id}
                    <div className="cmuted">{t.student}</div>
                  </td>
                  <td>{t.invoice}</td>
                  <td className="ctab__num">{money(t.amount, cur)}</td>
                  <td className="ctab__num">−{money(t.amount, cur)} on CN-{t.invoice}</td>
                  <td className="ctab__num">{money(paid, cur)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Field id="cspay-no" label="New invoice number" required error={tried ? err.n : null} hint={`For what came in, ${money(got, cur)}. It goes to Xero in the month’s export.${commState().settings.invPrefix ? ` It’s saved as ${full || `${commState().settings.invPrefix}…`}.` : ''}`}>
          <TextInput id="cspay-no" value={n} invalid={tried && !!err.n} onChange={(e) => setN(e.target.value)} />
        </Field>
        <Field id="cspay-why" label="Why" required error={tried ? err.why : null}>
          <TextInput id="cspay-why" value={why} invalid={tried && !!err.why} onChange={(e) => setWhy(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}
