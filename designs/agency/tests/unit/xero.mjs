// R202 (Jovial and Suman, 27 Nov): commissions as a sub-ledger of Xero. The monthly export carries every invoiced line
// with its reference key, account, tax type and tracking from Settings; Change amount posts only the difference
// (/ADJ{n}, on a new invoice or CN-{invoice}); a write-off is Not owed or Won't be collected (bad debt); each line goes
// out once.   cd designs/agency && node tests/unit/xero.mjs
import { createServer } from 'vite';
import * as legacy from './legacy-records.mjs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const xero = await vite.ssrLoadModule('/src/finance/commission/xero.ts');
  const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
  const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
  const apps = appsMod.sampleApplications();
  const students = studentsMod.sampleStudents('');
  const extra = store.enrolmentsOf(apps, students);
  const ctx = store.ctxOf();
  const settle = () => store.setComm((s) => engine.settleAll(s, ctx, extra));
  const res = () => engine.compute(engine.settleAll(store.commState(), ctx, extra), ctx, extra);
  const month = ctx.today.slice(0, 7);
  // the seed counts the months up to November as already exported (QA round 3): start this check from before any export
  ok('0. the seed has the earlier months exported', (store.commState().exports ?? []).length > 0);
  store.setComm((s) => ({ ...s, exports: [] }));
  settle();
  const X = xero.xeroSettings(store.commState());
  const accounts = new Set([...X.accountRules.map((r) => r.account), ...X.accountRules.map((r) => r.account.split(' - ')[0]), X.badDebtAccount]);

  // 1. every invoiced line is in the Sales file with its key, account, tax type and tracking, all from Settings
  let r = res();
  let rows = xero.xeroRows(r, store.commState(), apps, students, month);
  const sales = rows.filter((x) => x.file === 'sales');
  ok('1. the Sales file has the invoiced University → GSP lines', sales.length > 0 && sales.every((x) => x.tx?.side === 'uni' && !!x.tx.invoice), `${sales.length}`);
  ok('1. each reference is {student}/{application}/C{course}/{transaction}/{period}', sales.every((x) => /^[^/]+\/[^/]+\/C[^/]+\/[^/]+(\/ADJ\d+)?\/\d+$/.test(String(x.cells.Reference))), sales.map((x) => x.cells.Reference).slice(0, 3).join(' '));
  ok('1. every account comes from Settings’ account rules', rows.every((x) => accounts.has(String(x.cells['*AccountCode']))), rows.map((x) => x.cells['*AccountCode']).join(','));
  ok('1. tax types and tracking come from Settings', rows.every((x) => Object.values(X.tax).includes(x.cells['*TaxType']) && x.cells.TrackingName1 === X.tracking[0] && X.onshore.includes(x.cells.TrackingOption2)));
  ok('1. a GST line is GST on Income, the rest GST Free Income', sales.every((x) => x.cells['*TaxType'] === (x.tx.gst ? X.tax.income : X.tax.freeIncome)));
  ok('1. a line with no university student ID is flagged, not sent quietly', rows.filter((x) => x.problems.includes('No university student ID on the application')).every((x) => !apps.find((a) => a.id === x.tx.app)?.uniRef));
  // 30 Nov: the commission records' own enrolments carry the university's student ID too, so their lines go out
  const seedRef = new Map(store.commState().enrolments.map((e) => [e.app, e.uniRef]));
  ok('1. an enrolment kept by commissions gives its line its university student ID', sales.filter((x) => seedRef.get(x.tx.app)).every((x) => !x.problems.length && String(x.cells['*Description']).includes(`Student ID ${seedRef.get(x.tx.app)} `)) && sales.some((x) => seedRef.get(x.tx.app)));
  ok('1. an enrolment with no university student ID is left out to fix', sales.filter((x) => seedRef.has(x.tx.app) && !seedRef.get(x.tx.app)).every((x) => x.problems.includes('No university student ID on the application')));
  const csv = xero.xeroCsv(sales, X.salesColumns);
  ok('1. the file has Finance’s own Sales columns, in order', csv.split('\n')[0] === X.salesColumns.join(','));

  // 2. Change amount: only the difference is posted, on a new invoice; the kept line doesn't change
  const t = r.txs.find((x) => x.side === 'uni' && ['Invoiced', 'Overdue'].includes(x.status) && x.amount > 0 && !x.adjusts);
  ok('2. an invoiced line to change', !!t);
  if (t) {
    const before = t.amount;
    const out = store.changeAmounts([{ tx: t.id, invoice: t.invoice, uni: t.uni, amount: before + 100 }], 'Fee revised', 'Test', 'INV-90001', extra);
    settle();
    r = res();
    const a = r.txs.find((x) => x.adjusts === t.id);
    ok('2. the kept line keeps its amount and invoice', r.byId.get(t.id).amount === before && r.byId.get(t.id).invoice === t.invoice);
    ok('2. the difference is its own Adjustment on the new invoice', !!a && a.type === 'Adjustment' && Math.abs(a.amount - 100) < 0.01 && a.invoice === 'INV-90001' && out.invoice === 'INV-90001', a ? `${a.amount} ${a.invoice}` : 'none');
    rows = xero.xeroRows(r, store.commState(), apps, students, month);
    const ar = rows.find((x) => x.key === a?.id);
    ok('2. its reference is the original’s plus /ADJ1', !!ar && String(ar.cells.Reference).includes(`${t.id}/ADJ1/`), ar?.cells.Reference);
    ok('2. its account is the line it changes', !!ar && ar.cells['*AccountCode'] === rows.find((x) => x.key === t.id)?.cells['*AccountCode']);
    // 3. a difference of less goes on CN-{invoice}, and the original plus its ADJ lines add up to the new amount
    const out2 = store.changeAmounts([{ tx: t.id, invoice: t.invoice, uni: t.uni, amount: before + 40 }], 'Fee revised again', 'Test', undefined, extra);
    settle();
    r = res();
    const adjs = r.txs.filter((x) => x.adjusts === t.id);
    const cn = adjs.find((x) => x.amount < 0);
    ok('3. a difference of less is credited on CN-{invoice}', !!cn && Math.abs(cn.amount + 60) < 0.01 && cn.invoice === `CN-${t.invoice}` && out2.credits[0] === `CN-${t.invoice}`, cn ? `${cn.amount} ${cn.invoice}` : 'none');
    ok('3. the original and its ADJ lines add up to the current amount', Math.abs(before + adjs.reduce((n, x) => n + x.amount, 0) - (before + 40)) < 0.01);
    ok('3. nothing is credited and invoiced again', !r.txs.some((x) => x.credited && x.id === t.id));
  }

  // 4. write-offs: Not owed against revenue, Won't be collected to bad debt
  const pp = r.txs.find((x) => x.side === 'uni' && ['Invoiced', 'Overdue'].includes(x.status) && x.amount > 0 && !x.adjusts && x.id !== t?.id);
  if (pp) {
    store.recordPayment(pp.uni, [pp.id], pp.amount / 2, pp.currency, ctx.today, 'Test', { [pp.id]: pp.amount / 2 }, { [pp.id]: 'Part payment' }, { name: X.banks[0].name, got: { amount: pp.amount / 2, currency: X.banks[0].currency } });
    legacy.writeOff(store, pp.id, pp.amount / 2, 'Rate dispute', 'Test', X.writeOffKinds[1]);
    settle();
    r = res();
    ok('4. the receipt keeps its bank account and what landed', store.commState().receipts.slice(-1)[0].bank === X.banks[0].name && store.commState().receipts.slice(-1)[0].got.currency === X.banks[0].currency);
    ok('4. the written-off line counts as Paid', r.byId.get(pp.id).status === 'Paid');
    rows = xero.xeroRows(r, store.commState(), apps, students, month);
    const wo = rows.find((x) => x.key.startsWith('wo:') && x.tx.id === pp.id);
    ok('4. Won’t be collected is a credit note coded to bad debt', !!wo && wo.cells['*AccountCode'] === X.badDebtAccount && Number(wo.cells['*UnitAmount']) < 0, wo ? `${wo.cells['*AccountCode']} ${wo.cells['*UnitAmount']}` : 'none');
  }

  // 4b. Jovial, 17 Dec: a refund to the university (Mark refunded on a line Owed to the university) is a payment against
  // its credit note, in the Payments file: its bank account from Settings, the credit note's account rule, out once
  {
    let rr = res();
    const u = rr.txs.find((x) => x.side === 'uni' && x.type === 'Course commission' && x.status === 'Paid' && x.invoice && x.amount > 300 && !rr.txs.some((y) => y.adjusts === x.id));
    store.changeAmounts([{ tx: u.id, invoice: u.invoice, uni: u.uni, amount: u.amount - 300 }], '', 'Test', undefined, extra, 'Credit note', 'CN-XR1'); settle(); rr = res();
    const cnl = rr.txs.find((x) => x.adjusts === u.id && x.invoice === 'CN-XR1');
    ok('4b. the Less note on a paid line is Owed to the university', cnl?.status === 'Owed to the university', cnl?.status);
    const before = xero.xeroRows(rr, store.commState(), apps, students, month).filter((x) => x.file === 'payments').length;
    store.markRefunded(u.uni, [cnl.id], 300, u.currency, ctx.today, 'BANK-RF-1', 'Test'); settle(); rr = res();
    const pr = xero.xeroRows(rr, store.commState(), apps, students, month).filter((x) => x.file === 'payments' && x.tx?.id === cnl.id);
    const bank = X.banks.find((b) => b.currency === u.currency) ?? X.banks[0];
    const p0 = pr[0];
    ok('4b. a refund is one Payments row against the credit note', before === 0 && pr.length === 1 && p0.cells['*InvoiceNumber'] === 'CN-XR1' && p0.cells['*Amount'] === 300, pr.map((x) => `${x.cells['*InvoiceNumber']} ${x.cells['*Amount']}`).join());
    ok('4b. its bank account, account rule, date and reference come from Settings and the refund', !!p0 && p0.cells['*BankAccountCode'] === bank.code && !p0.problems.length && accounts.has(String(p0.cells['*AccountCode'])) && String(p0.cells.Reference).startsWith('BANK-RF-1 ') && /^\d+-[A-Z][a-z]{2}-\d\d$/.test(String(p0.cells['*PaymentDate'])), p0 ? JSON.stringify(p0.cells) + p0.problems : 'none');
    const csvP = xero.xeroCsv(pr, X.paymentColumns);
    ok('4b. the Payments file has Settings’ headings', csvP.split('\n')[0] === X.paymentColumns.join(',') && X.paymentColumns.includes('*BankAccountCode'));
  }

  // 5. each line goes out once
  rows = xero.xeroRows(res(), store.commState(), apps, students, month);
  const good = rows.filter((x) => !x.problems.length);
  store.recordExport(month, good.filter((x) => x.file !== 'bills').map((x) => x.key), good.filter((x) => x.file === 'bills').map((x) => x.key), 'Test');
  const again = xero.xeroRows(res(), store.commState(), apps, students, month).filter((x) => !x.problems.length);
  ok('5. an exported line (and refund) isn’t exported again', good.length > 0 && good.some((x) => x.file === 'payments') && again.length === 0, `${good.length} then ${again.length}`);

  // 6. a university's own GST (Jovial, 27 Nov) wins over its country's rate
  const tr = store.commState().terms[0];
  store.setComm((s) => ({ ...s, terms: s.terms.map((x) => (x === tr ? { ...x, gst: 0 } : x)) }));
  r = res();
  ok('6. a university with its own GST of 0 has no GST on its lines', r.txs.filter((x) => x.uni === tr.uni && x.side === 'uni').every((x) => !x.gst));
} finally {
  await vite.close();
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
