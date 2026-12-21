/**
 * The Export for Xero (R202, Jovial and Suman, 27 Nov). Commissions is a sub-ledger: every invoiced line, credit
 * note, write-off and approved RP bill goes to Xero line for line, in Finance's own import files (Sales and Bills), with
 * a reference key that ties the portal's line to Xero's. Each line goes out once; a change after that is a difference
 * line of its own (/ADJ{n}). The Xero API is Phase 2. Everything here is read from the store, its Settings and the
 * portal's applications and students: no account, tax type, column or bank is written in this file.
 */
import type { Application } from '../../data/applications';
import type { Student } from '../../data/students';
import { sampleSettings } from './seed';
import { ctxRps, ctxUnis, ipName, uniName } from './store';
import type { Result, Tx } from './engine';
import { lineFees } from './applied';
import { roundMoney, type CommState, type XeroSettings } from './model';

export const xeroSettings = (s: CommState): XeroSettings => {
  const X = s.settings.xero ?? sampleSettings().xero!;
  // Jovial, 17 Dec: settings saved before the Payments file keep their own columns and take its headings from the defaults
  return X.paymentColumns ? X : { ...X, paymentColumns: sampleSettings().xero!.paymentColumns };
};

/** A row of a file, as its columns name it, and what stops the line going out. */
export type XeroRow = { key: string; tx?: Tx; file: 'sales' | 'bills' | 'payments'; cells: Record<string, string | number>; problems: string[] };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 2026-11-19 → 19-Nov-26, as Finance's files have it. */
const xDate = (d: string) => (d ? `${Number(d.slice(8, 10))}-${MONTHS[Number(d.slice(5, 7)) - 1]}-${d.slice(2, 4)}` : '');
/** The financial year a date falls in (Settings' first month). */
const fyOf = (d: string, start: number) => (d ? Number(d.slice(0, 4)) - (Number(d.slice(5, 7)) < start ? 1 : 0) : 0);
/** The month a date is in, YYYY-MM. */
export const monthOf = (d: string) => d.slice(0, 7);

/** What a line is at heart: a difference, credit note, clawback or recovery counts as the line it changes. */
function rootOf(t: Tx, byId: Map<string, Tx>): Tx {
  let at: Tx | undefined = t;
  for (let i = 0; at && i < 6; i++) {
    const up: string | undefined = at.adjusts ?? at.reverses ?? at.claws;
    if (!up || !byId.get(up)) break;
    at = byId.get(up);
  }
  return at ?? t;
}
/** The first account rule that matches. */
function accountOf(X: XeroSettings, side: 'uni' | 'rp', type: string, earlier: boolean) {
  return X.accountRules.find((r) => r.side === side && (!r.types.length || r.types.includes(type)) && (r.earlier === undefined || r.earlier === earlier))?.account ?? '';
}
/** /ADJ{n} on a difference line: its place in the chain after the kept line (its key ends ~n). */
const adjSuffix = (t: Tx) => {
  const m = t.type === 'Adjustment' ? t.key.match(/~(\d+)$/) : null;
  return m ? `/ADJ${m[1]}` : '';
};

/**
 * The rows that would go out for a month: University → GSP lines on an invoice or credit note dated in or before the
 * month, write-offs recorded by its end, and GSP → RP lines Finance approved, none of them in an earlier export.
 */
export function xeroRows(res: Result, s: CommState, apps: Application[], students: Student[], month: string): XeroRow[] {
  const X = xeroSettings(s);
  const S = s.settings;
  const sent = new Set((s.exports ?? []).flatMap((e) => [...e.sales, ...e.bills]));
  const byId = new Map(res.txs.map((t) => [t.id, t]));
  const invOf = new Map(s.invoices.map((i) => [i.number, i]));
  const fees = lineFees(res, s, apps);
  const unis = new Map(ctxUnis().map((u) => [u.id, u]));
  const rps = new Map(ctxRps().map((r) => [r.id, r]));
  const end = `${month}-31`;
  const rows: XeroRow[] = [];

  const common = (t: Tx, date: string) => {
    const a = apps.find((x) => x.id === t.app);
    const st = a ? students.find((x) => x.id === a.studentId) : undefined;
    const u = unis.get(t.uni);
    // the university's student ID: on the portal's application, or on the commission record's own enrolment
    const en = s.enrolments.find((e) => e.app === t.app);
    const uniRef = a?.uniRef || en?.uniRef || '';
    const root = rootOf(t, byId);
    const start = a?.fees?.start || s.enrolments.find((e) => e.app === t.app)?.fees?.start || t.intake || '';
    const earlier = !!start && fyOf(start, S.fyStart) < fyOf(date, S.fyStart);
    const fee = fees.get(root.id) || a?.fees?.tuition || en?.fees?.tuition || 0;
    const onshore = !!st && !!u && st.country === u.country;
    const period = root.period ?? 1;
    // a difference carries the reference of the line it changes, plus /ADJ{n} (R202)
    const ref = `${a?.studentId ?? t.student}/${t.app}/C${a?.courseId ?? t.course}/${t.type === 'Adjustment' ? root.id : t.id}${adjSuffix(t)}`;
    const problems: string[] = [];
    if (!uniRef) problems.push('No university student ID on the application');
    if (!fee) problems.push('The fee is 0');
    return { a, uniRef, root, earlier, fee, onshore, period, ref, problems, rpCountry: rps.get(t.rp)?.country ?? '', start };
  };
  const tracking = (rpCountry: string, onshore: boolean) => ({ TrackingName1: X.tracking[0], TrackingOption1: rpCountry, TrackingName2: X.tracking[1], TrackingOption2: onshore ? X.onshore[0] : X.onshore[1] });
  const startText = (d: string) => (d ? `${d.slice(0, 4)} ${Number(d.slice(5, 7))}` : '');

  // the university side: invoices and credit notes in one file, credit notes as minus lines (Suman, 27 Nov)
  res.txs
    .filter((t) => t.side === 'uni' && t.invoice && !sent.has(t.id) && t.status !== 'Not payable')
    .forEach((t) => {
      const inv = invOf.get(t.invoice!) ?? (t.reverses ? { number: t.invoice!, date: t.trigger, uni: t.uni } : undefined);
      if (!inv || inv.date > end) return;
      const c = common(t, inv.date);
      const contact = ipName(unis.get(t.uni)?.ip) || uniName(t.uni);
      const tax = t.gst ? X.tax.income : X.tax.freeIncome;
      rows.push({
        key: t.id,
        tx: t,
        file: 'sales',
        problems: c.problems,
        cells: {
          '*ContactName': contact,
          '*InvoiceNumber': inv.number,
          Reference: `${c.ref}/${c.period}`,
          '*InvoiceDate': xDate(inv.date),
          '*DueDate': xDate(t.due || inv.date),
          '*Description': `Commission Education Student ID ${c.uniRef || 0} Student Name: ${t.student} Course Name: ${t.course} Course fee ${c.fee} Course start:${startText(c.start)}`,
          '*Quantity': 1,
          '*UnitAmount': roundMoney(t.amount, t.currency),
          '*AccountCode': accountOf(X, 'uni', c.root.type, c.earlier),
          '*TaxType': tax,
          ...tracking(c.rpCountry, c.onshore),
          Currency: t.currency,
        },
      });
    });
  // write-offs (R202): Not owed is a credit note against the line's revenue account; Won't be collected, bad debt
  (s.writeOffs ?? [])
    .filter((w) => !sent.has(`wo:${w.id}`) && new Date(w.at).toISOString().slice(0, 10) <= end)
    .forEach((w) => {
      const t = byId.get(w.tx);
      if (!t) return;
      const day = new Date(w.at).toISOString().slice(0, 10);
      const c = common(t, day);
      const bad = w.kind === X.writeOffKinds[1];
      rows.push({
        key: `wo:${w.id}`,
        tx: t,
        file: 'sales',
        problems: c.problems,
        cells: {
          '*ContactName': ipName(unis.get(t.uni)?.ip) || uniName(t.uni),
          '*InvoiceNumber': `CN-${t.invoice ?? t.id}-WO`,
          Reference: `${c.ref}/WO`,
          '*InvoiceDate': xDate(day),
          '*DueDate': xDate(day),
          '*Description': `${w.kind ?? 'Write-off'}: ${w.reason}. Student ID ${c.uniRef || 0} Student Name: ${t.student}`,
          '*Quantity': 1,
          '*UnitAmount': -roundMoney(w.amount, t.currency),
          '*AccountCode': bad ? X.badDebtAccount : accountOf(X, 'uni', c.root.type, c.earlier),
          '*TaxType': t.gst ? X.tax.income : X.tax.freeIncome,
          ...tracking(c.rpCountry, c.onshore),
          Currency: t.currency,
        },
      });
    });
  // Jovial, 17 Dec: a refund GSP made to the university (Mark refunded on a line Owed to the university) is a payment
  // against its credit note: one row per line, from Settings' bank account, coded like the credit note it pays (the same
  // account rules)
  (s.refunds ?? [])
    .filter((f) => f.date <= end)
    .forEach((f) =>
      f.txs.forEach((id) => {
        const key = `rf:${f.id}:${id}`;
        const t = byId.get(id);
        if (!t || sent.has(key)) return;
        const c = common(t, f.date);
        // the bank account in its currency, else Settings' first (the exchange difference stays in Xero, R202)
        const bank = X.banks.find((b) => b.currency === t.currency) ?? X.banks[0];
        rows.push({
          key,
          tx: t,
          file: 'payments',
          problems: [...c.problems, ...(bank ? [] : ['No bank account in Settings']), ...(t.invoice ? [] : ['Not on a credit note'])],
          cells: {
            '*ContactName': ipName(unis.get(t.uni)?.ip) || uniName(t.uni),
            '*InvoiceNumber': t.invoice ?? '',
            '*PaymentDate': xDate(f.date),
            '*Amount': roundMoney(-t.amount, t.currency),
            '*BankAccountCode': bank?.code ?? '',
            Reference: f.ref ? `${f.ref} ${c.ref}/${c.period}` : `${c.ref}/${c.period}`,
            '*AccountCode': accountOf(X, 'uni', c.root.type, c.earlier),
            ...tracking(c.rpCountry, c.onshore),
            Currency: t.currency,
          },
        });
      }),
    );
  // the RP side: approved bills (the RP's cost reaches the books only now, Jovial 27 Nov), recoveries as bill credits
  const approved = new Set(s.rpInvoices.filter((i) => i.state === 'Approved' && (i.decided?.at ?? 0) <= Date.parse(`${end}T23:59:59`)).flatMap((i) => i.txs));
  res.txs
    .filter((t) => t.side === 'rp' && approved.has(t.id) && !sent.has(t.id))
    .forEach((t) => {
      const ri = s.rpInvoices.filter((i) => i.state === 'Approved' && i.txs.includes(t.id)).slice(-1)[0];
      const day = ri?.decided ? new Date(ri.decided.at).toISOString().slice(0, 10) : '';
      const c = common(t, day);
      const rec = s.records.find((r) => r.rp === t.rp);
      const minus = t.amount < 0;
      const bill = t.bill ?? `${(t.mp ? S.mpBillPrefix : S.billPrefix) ?? ''}${t.id}`;
      rows.push({
        key: t.id,
        tx: t,
        file: 'bills',
        problems: c.problems.filter((p) => !p.startsWith('The fee')),
        cells: {
          '*ContactName': t.rpName,
          '*InvoiceNumber': `${minus ? bill.replace(/^([A-Z]+)-/, '$1CN-') : bill}/${c.ref}/${minus ? '-' : ''}${c.period}`,
          '*InvoiceDate': xDate(day),
          '*DueDate': xDate(t.due || day),
          Description: `Agent Commission Student ID ${c.uniRef || 0} Student Name: ${t.student} Course Name: ${t.course} Course fee ${c.fee} Course start:${startText(c.start)}`,
          '*Quantity': 1,
          '*UnitAmount': roundMoney(t.amount, t.currency),
          '*AccountCode': accountOf(X, 'rp', c.root.type, c.earlier).split(' - ')[0],
          '*TaxType': rec?.abn ? X.tax.expense : X.tax.freeExpense,
          ...tracking(c.rpCountry, c.onshore),
          Currency: t.currency,
        },
      });
    });
  return rows;
}

/** A file's rows in its columns, as CSV text (the columns are Settings', from Finance's own templates). */
export function xeroCsv(rows: XeroRow[], columns: string[]) {
  const q = (v: string | number | undefined) => {
    const x = v == null ? '' : String(v);
    return /[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x;
  };
  return [columns.map(q).join(','), ...rows.map((r) => columns.map((c) => q(r.cells[c])).join(','))].join('\n');
}
