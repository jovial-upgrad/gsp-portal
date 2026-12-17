import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { Field, SelectInput } from '../../components/forms';
import { downloadCsv } from '../../institution/records/parts';
import { todayIso } from '../../institution/data/records';
import type { Application } from '../../data/applications';
import type { Student } from '../../data/students';
import type { Result } from './engine';
import { recordExport, useComm } from './store';
import { monthOf, xeroRows, xeroSettings, type XeroRow } from './xero';
import { money } from './model';

const monthText = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

/**
 * Export for Xero (R202, Jovial and Suman, 27 Nov): anyone in Finance, any time (Jovial, 3 Dec, R283: no once-a-month
 * limit), picks how far to go and downloads two files in its own Xero import formats, Sales (invoices and credit notes, credit notes as minus lines; write-offs as credit notes)
 * and Bills (approved RP invoices; recoveries as bill credits). Lines with a gap are listed to fix and left out. Each
 * line goes out once: once both files are downloaded, the lines are marked exported, and a later export leaves them out.
 */
export function XeroExportSheet({ open, res, apps, students, by, onClose, say }: { open: boolean; res: Result; apps: Application[]; students: Student[]; by: string; onClose: () => void; say: (m: string) => void }) {
  const s = useComm();
  const X = xeroSettings(s);
  // the months with something invoiced, credited, written off or approved, newest first, and this month
  const months = useMemo(() => {
    const ms = new Set<string>([monthOf(todayIso())]);
    s.invoices.forEach((i) => ms.add(monthOf(i.date)));
    return [...ms].sort().reverse();
  }, [s.invoices]);
  const [month, setMonth] = useState('');
  useEffect(() => setMonth(months[0] ?? ''), [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => (open && month ? xeroRows(res, s, apps, students, month) : []), [open, month, res, s, apps, students]);
  const ok = rows.filter((r) => !r.problems.length);
  const gaps = rows.filter((r) => r.problems.length);
  const sales = ok.filter((r) => r.file === 'sales');
  const bills = ok.filter((r) => r.file === 'bills');
  // Jovial, 17 Dec: refunds to universities, payments against their credit notes (kept with the sales side once exported)
  const pays = ok.filter((r) => r.file === 'payments');
  const past = (s.exports ?? []).slice().reverse();
  const file = (rs: XeroRow[], cols: string[]) => [cols, ...rs.map((r) => cols.map((c) => r.cells[c] ?? ''))];
  const go = () => {
    if (!ok.length) return;
    if (sales.length) downloadCsv(`xero-sales-${month}.csv`, file(sales, X.salesColumns));
    if (bills.length) downloadCsv(`xero-bills-${month}.csv`, file(bills, X.billColumns));
    if (pays.length) downloadCsv(`xero-payments-${month}.csv`, file(pays, X.paymentColumns ?? []));
    recordExport(month, [...sales, ...pays].map((r) => r.key), bills.map((r) => r.key), by);
    say(`Exported for Xero, up to the end of ${monthText(month)}: ${sales.length} sales ${sales.length === 1 ? 'line' : 'lines'} and ${bills.length} bill ${bills.length === 1 ? 'line' : 'lines'}${pays.length ? `, and ${pays.length} ${pays.length === 1 ? 'refund' : 'refunds'}` : ''}. Import the files in Xero.`);
    onClose();
  };
  const total = (rs: XeroRow[]) =>
    Object.entries(rs.reduce<Record<string, number>>((m, r) => ((m[String(r.cells.Currency)] = (m[String(r.cells.Currency)] ?? 0) + Number(r.cells['*UnitAmount'] ?? r.cells['*Amount'])), m), {}))
      .map(([c, n]) => money(n, c))
      .join(', ') || '—';
  if (!open) return null;
  return (
    <Sheet
      open
      onClose={onClose}
      center
      expandable
      className="iform"
      title="Export for Xero"
      sub="Any time, as often as needed: two files in Finance’s Xero import formats. Each line goes out once."
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={go} disabled={!ok.length}>
              Download and mark exported
            </Button>
          </div>
        </div>
      }
    >
      <div className="iform__grid">
        <Field id="cxe-month" label="Up to the end of" required hint="Everything invoiced, credited, written off or approved up to the month’s end that no earlier export took.">
          <SelectInput id="cxe-month" value={month} onChange={(e) => setMonth(e.target.value)}>
            {months.map((m) => (
              <option key={m} value={m}>
                {monthText(m)}
              </option>
            ))}
          </SelectInput>
        </Field>
        <div className="iform__wide cxe__sum" role="status">
          <p>
            <strong>Sales file</strong>: {sales.length} {sales.length === 1 ? 'line' : 'lines'} ({total(sales)}): invoices, and credit notes as minus lines.
          </p>
          <p>
            <strong>Bills file</strong>: {bills.length} {bills.length === 1 ? 'line' : 'lines'} ({total(bills)}): RP invoices Finance approved. The RP’s cost reaches the books here.
          </p>
          {pays.length > 0 && (
            <p>
              <strong>Payments file</strong>: {pays.length} {pays.length === 1 ? 'refund' : 'refunds'} ({total(pays)}): what GSP paid back to universities, each against its credit note.
            </p>
          )}
          {/* UI review, 8 Dec (C15): how a line is labelled, folded away; an example instead of the raw pattern */}
          <details className="cxe__how">
            <summary>How each line is labelled</summary>
            <p className="cmuted">
              Each line carries a reference{ok[0] ? <> such as <span className="lw-id">{ok[0].file === 'sales' ? String(ok[0].cells.Reference) : String(ok[0].cells['*InvoiceNumber']).split('/').slice(1).join('/')}</span></> : ''} (student, application, course, transaction and study period; a difference adds /ADJ and its number), its account, tax type and tracking ({X.tracking.join(', ')}). Pay RPs with the bill numbers in the Airwallex reference.
            </p>
          </details>
        </div>
        {gaps.length > 0 && (
          <div className="iform__wide">
            <p>
              <strong>
                {gaps.length} {gaps.length === 1 ? 'line is' : 'lines are'} left out until fixed
              </strong>
            </p>
            <ul className="cxe__gaps">
              {gaps.map((r) => (
                <li key={r.key}>
                  {r.tx?.id} · {r.tx?.student} ({r.file !== 'bills' ? r.cells.Reference : String(r.cells['*InvoiceNumber'])}): {r.problems.join('; ')}
                </li>
              ))}
            </ul>
          </div>
        )}
        {ok.length > 0 && (
          <div className="iform__wide ctable-wrap">
            <table className="ctable">
              <thead>
                <tr>
                  <th>File</th>
                  <th>Number</th>
                  <th>Reference</th>
                  <th>Account</th>
                  <th>Tax</th>
                  <th>Tracking</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {ok.map((r) => (
                  <tr key={r.key}>
                    <td>{r.file === 'sales' ? 'Sales' : r.file === 'payments' ? 'Payments' : 'Bills'}</td>
                    <td>{r.cells['*InvoiceNumber'] && String(r.cells['*InvoiceNumber']).split('/')[0]}</td>
                    <td>{r.file !== 'bills' ? r.cells.Reference : String(r.cells['*InvoiceNumber']).split('/').slice(1).join('/')}</td>
                    <td>{r.cells['*AccountCode']}</td>
                    <td>{r.cells['*TaxType']}</td>
                    <td>
                      {r.cells.TrackingOption1} · {r.cells.TrackingOption2}
                    </td>
                    <td className="num">{money(Number(r.cells['*UnitAmount'] ?? r.cells['*Amount']), String(r.cells.Currency))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {past.length > 0 && (
          <div className="iform__wide ctable-wrap">
            <table className="ctable cxe__past">
              <caption className="cxe__cap">Earlier exports</caption>
              <thead>
                <tr>
                  <th>Up to the end of</th>
                  <th className="num">Lines</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {past.map((e, i) => {
                  const n = e.sales.length + e.bills.length;
                  return (
                    <tr key={i}>
                      <td>{monthText(e.month)}</td>
                      <td className="num">
                        {n} {n === 1 ? 'line' : 'lines'}
                      </td>
                      <td>{e.by}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Sheet>
  );
}
