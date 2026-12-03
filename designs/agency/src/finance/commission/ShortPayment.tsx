// A university paid less than invoiced and no more is coming. Jovial, 3 Dec (in Suman's doc; R281): line by line, the
// sheet says which way it goes and why. A line not yet in an Export for Xero (its invoice is still this month's in the
// books) is edited down to what was paid, then Paid: no credit note. A line already exported (an earlier month) is
// credited in full (CN-{invoice}) and invoiced again at what came in on a new invoice Finance numbers, Paid. Either way
// the RP's line and its notice lines on top shrink in proportion (R282). Small amounts the same: no write-off threshold.
// Replaces Suman's 1 Dec "always credit and re-invoice", which replaced R199's write-off and R202's difference-only rule.
import { useEffect, useState } from 'react';
import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { Field, TextInput } from '../../components/forms';
import type { Tx } from './engine';
import { money, pct, roundMoney } from './model';
import { commState, shortPathOf } from './store';
import { withPrefix } from './credit';

/** One line paid less: the line, and what came in for it (before GST). */
export type ShortItem = { t: Tx; paid: number };

const monthText = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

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
  const s = commState();
  const cur = items[0].t.currency;
  const uni = items[0].t.uniName;
  const pathOf = (t: Tx) => shortPathOf(s, t.id);
  const exportedIn = (t: Tx) => (s.exports ?? []).find((x) => x.sales.includes(t.id))?.month;
  // what the line ends at: anything that came in on it before, plus this payment (the edit path)
  const endsAt = (x: ShortItem) => roundMoney((pathOf(x.t) === 'edit' ? x.t.received ?? 0 : 0) + x.paid, cur);
  const share = (x: ShortItem) => (x.t.amount > 0 ? Math.round((endsAt(x) / x.t.amount) * 10000) / 100 : 0);
  const edits = items.filter((x) => pathOf(x.t) === 'edit');
  const credits = items.filter((x) => pathOf(x.t) === 'credit');
  const invs = [...new Set(credits.map((x) => x.t.invoice ?? ''))].filter(Boolean);
  const was = roundMoney(items.reduce((sum, x) => sum + x.t.amount, 0), cur);
  const got = roundMoney(items.reduce((sum, x) => sum + x.paid, 0), cur);
  const gotCredit = roundMoney(credits.reduce((sum, x) => sum + x.paid, 0), cur);
  const full = withPrefix(n, s.settings.invPrefix);
  const err = {
    n: !credits.length ? null : !n.trim() ? 'Enter the new invoice number.' : taken.includes(full) ? 'That number is already used.' : null,
    why: !why.trim() ? 'Say why the university paid less.' : null,
  };
  const action = credits.length && edits.length ? 'Record' : credits.length ? 'Credit and re-invoice' : 'Edit and record';
  const go = () => {
    setTried(true);
    if (err.n || err.why) return;
    ask(
      `${uni} paid ${money(got, cur)} of ${money(was, cur)}: settle ${items.length === 1 ? 'it' : `these ${items.length} lines`}?`,
      action,
      <>
        {edits.length > 0 && (
          <p>
            {edits.map((x) => `${x.t.id} on ${x.t.invoice} is edited from ${money(x.t.amount, cur)} to ${money(endsAt(x), cur)}`).join('; ')}, then recorded Paid. {edits.length === 1 ? 'It isn’t' : 'They aren’t'} in an Export for Xero yet, so no credit note: the next export takes the invoice at what was paid.
          </p>
        )}
        {credits.length > 0 && (
          <p>
            {invs.map((i) => `CN-${i}`).join(', ')} reverses {money(roundMoney(credits.reduce((sum, x) => sum + x.t.amount, 0), cur), cur)} in full and {full} invoices {money(gotCredit, cur)}, what came in, recorded Paid. {credits.length === 1 ? 'It was' : 'They were'} already exported to Xero, so the books are put right with a credit note. Both go in the next Export for Xero.
          </p>
        )}
        <p>The RP’s lines on {items.length === 1 ? 'this student' : 'these students'}, and any notice lines on top, shrink in the same proportion. Logged with who, when and why.</p>
      </>,
      () => onDone(credits.length ? full : '', why.trim()),
    );
  };
  return (
    <Sheet
      open
      onClose={onClose}
      center
      expandable
      className="iform"
      title="Paid less, nothing more coming"
      sub={`${uni} paid ${money(got, cur)} of ${money(was, cur)}${items.some((x) => !!x.t.gst) ? ' (before GST)' : ''}`}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={go}>{action}</Button>
          </div>
        </div>
      }
    >
      <p className="cline">
        A line not yet in an Export for Xero is edited down to what was paid; one already exported is credited in full and invoiced again at what was paid. Either way the RP’s line and any notice lines on top shrink in the same proportion. Small amounts the same.
      </p>
      <div className="iform__grid">
        <div className="iform__wide spay__wrap">
          <table className="ctab spay">
            <thead>
              <tr>
                <th>Line</th>
                <th className="ctab__num">Invoiced</th>
                <th className="ctab__num">Paid</th>
                <th>What happens, and why</th>
              </tr>
            </thead>
            <tbody>
              {items.map((x) => {
                const { t } = x;
                const edit = pathOf(t) === 'edit';
                const month = exportedIn(t);
                return (
                  <tr key={t.id} data-path={edit ? 'edit' : 'credit'}>
                    <td>
                      {t.id} · {t.invoice}
                      <div className="cmuted">{t.student}</div>
                    </td>
                    <td className="ctab__num">{money(t.amount, cur)}</td>
                    <td className="ctab__num">
                      {money(endsAt(x), cur)}
                      <div className="cmuted">{pct(share(x))}</div>
                    </td>
                    <td>
                      <strong>{edit ? 'Edit the invoice line' : 'Credit note and new invoice'}</strong>
                      <div className="cmuted">
                        {edit
                          ? `Not in an Export for Xero yet: ${t.id} becomes ${money(endsAt(x), cur)} on ${t.invoice}, Paid. No credit note.`
                          : `Exported to Xero${month ? ` in ${monthText(month)}` : ''}: −${money(t.amount, cur)} on CN-${t.invoice}, then ${money(x.paid, cur)} on the new invoice, Paid.`}
                      </div>
                      <div className="cmuted">RP lines on this student: reduced to {pct(share(x))}.</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {credits.length > 0 && (
          <Field id="cspay-no" label="New invoice number" required error={tried ? err.n : null} hint={`For what came in on the exported ${credits.length === 1 ? 'line' : 'lines'}, ${money(gotCredit, cur)}. It goes to Xero in the next Export for Xero.${s.settings.invPrefix ? ` It’s saved as ${full || `${s.settings.invPrefix}…`}.` : ''}`}>
            <TextInput id="cspay-no" value={n} invalid={tried && !!err.n} onChange={(e) => setN(e.target.value)} />
          </Field>
        )}
        <Field id="cspay-why" label="Why" required error={tried ? err.why : null} className={credits.length ? undefined : 'iform__wide'}>
          <TextInput id="cspay-why" value={why} invalid={tried && !!err.why} onChange={(e) => setWhy(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}
