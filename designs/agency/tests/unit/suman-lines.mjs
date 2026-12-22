// Suman, 7 Dec (R490–R494): a credit note on an invoiced line (its own CN number, the line settled Paid, its RP share
// not payable), edits in place in the month a line was invoiced, the AUD from Xero preferred by the dashboards, and the
// override's new fields. Runs the engine and the store over the seeded records (no browser).
//   cd designs/agency && node tests/unit/suman-lines.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const L = await vite.ssrLoadModule('/src/finance/commission/lines.ts');
  const money = await vite.ssrLoadModule('/src/insights/money.ts');
  const R = await vite.ssrLoadModule('/src/institution/data/records.ts');
  const A = await vite.ssrLoadModule('/src/data/applications.ts');
  const S = await vite.ssrLoadModule('/src/data/students.ts');
  const apps = A.sampleApplications();
  const studs = S.sampleStudents('');
  const extra = store.enrolmentsOf(apps, studs);
  const run = () => {
    store.setComm((s) => engine.settleAll(s, store.ctxOf(), extra));
    return engine.compute(store.commState(), store.ctxOf(), extra);
  };
  const today = R.todayIso();
  const ready = () => run().txs.filter((x) => x.side === 'uni' && x.status === 'Ready to invoice' && !x.invoice && !x.adjusts && x.amount > 100);
  const pool = ready();
  ok('lines ready to invoice to test on', pool.length >= 3, String(pool.length));
  const [a, b, c] = pool;

  /* ---------- R491: a credit note on an invoiced line, not yet exported ---------- */
  store.raiseInvoice(a.uni, [a.id], 'Tester', 'INV-SUMAN-1');
  let r = run();
  const inv = r.byId.get(a.id);
  ok('R491 the line is invoiced and not exported', !!inv?.invoice && !store.exportedTx(store.commState(), a.id), `${inv?.status} ${inv?.invoice}`);
  ok('R491 Credit note is offered before an Export for Xero (canCredit)', (await vite.ssrLoadModule('/src/finance/commission/credit.tsx')).canCredit([inv]));
  ok('R491 Settings has a CN prefix of its own', store.commState().settings.cnPrefix === 'CN-');
  const out = store.changeAmounts([{ tx: a.id, invoice: inv.invoice, uni: a.uni, amount: 0 }], 'Student withdrew', 'Tester', undefined, extra, 'Credit note', 'CN-777');
  r = run();
  const o = r.byId.get(a.id);
  const cn = r.txs.filter((x) => x.adjusts === a.id);
  ok('R491 the credit note takes the number Finance typed', out.credits[0] === 'CN-777' && cn.length === 1 && cn[0].invoice === 'CN-777', `${out.credits} ${cn.map((x) => x.invoice)}`);
  ok('R491 dated today', store.commState().invoices.find((i) => i.number === 'CN-777')?.date === today);
  ok('R491 the original is settled: Paid, nothing owed, out of receivables', o?.status === 'Paid' && o.creditSettled && o.owed === 0 && /Settled by credit note CN-777/.test(o.nopayWhy ?? ''), `${o?.status} ${o?.owed}`);
  ok('R491 the credit note line nets it to nothing', Math.abs(o.amount + cn[0].amount) < 0.005 && cn[0].status === 'Paid');
  const rp = r.txs.filter((x) => x.side === 'rp' && (x.matches === a.id || cn.some((k) => k.id === x.matches)));
  // Jovial, 22 Dec (R861, replaces this check's Not payable): a plain Less credit note never changes the RP's lines,
  // even when it takes the university line to nothing
  ok('R861 the RP’s share stays as it was (no Not payable, no recovery)', rp.every((x) => x.status !== 'Not payable' && x.type !== 'Recovery'), rp.map((x) => `${x.id} ${x.status}`).join());
  ok('R491 the dashboards count it toward nothing', !money.invoicedOrPaid(o));

  /* ---------- R493: invoiced this month: edited in place, amount and status ---------- */
  store.raiseInvoice(b.uni, [b.id], 'Tester', 'INV-SUMAN-2');
  r = run();
  const b1 = r.byId.get(b.id);
  const s1 = store.commState();
  ok('R493 a line invoiced this month is open to edit', L.monthOpen(b1, s1, today) === today.slice(0, 7));
  const old = r.txs.find((x) => x.side === 'uni' && x.invoice && x.invoice !== 'INV-SUMAN-2' && !x.adjusts && s1.invoices.find((i) => i.number === x.invoice)?.date.slice(0, 7) < today.slice(0, 7) && !s1.receipts.some((p) => p.txs.includes(x.id) && p.date.startsWith(today.slice(0, 7))));
  ok('R493 a line invoiced in an earlier month isn’t', !!old && L.monthOpen(old, s1, today) === '', old?.id);
  const to = Math.round(b1.amount * 0.8 * 100) / 100;
  store.overrideLine(b.id, { amount: to, due: null, hold: false, reason: 'University statement', gst: 0, txDate: today, fee: 12345, month: today.slice(0, 7), status: 'Paid' }, 'was', 'now', 'Tester');
  r = run();
  const b2 = r.byId.get(b.id);
  ok('R493 its amount changes in place (no Adjustment line)', Math.abs(b2.amount - to) < 0.005 && !r.txs.some((x) => x.adjusts === b.id), `${b2.amount} want ${to}`);
  ok('R493 its status too', b2.status === 'Paid', b2.status);
  ok('R492 GST, transaction date and fee set by override', b2.gst === 0 && b2.txDateSet === today && b2.feeSet === 12345 && L.txDateOf(b2, store.commState()) === today, `${b2.gst} ${b2.txDateSet} ${b2.feeSet}`);

  /* ---------- R492 on a line not invoiced ---------- */
  store.overrideLine(c.id, { amount: null, due: null, hold: false, reason: 'GST waived', gst: 0, txDate: null, fee: 9999 }, 'was', 'now', 'Tester');
  const c2 = run().byId.get(c.id);
  ok('R492 an override sets the GST and the fee on a line not invoiced', c2.gst === 0 && c2.feeSet === 9999, `${c2.gst} ${c2.feeSet}`);

  /* ---------- R494: AUD from Xero ---------- */
  store.enterAudFromXero(c.id, 4321.5, 'Suman');
  const c3 = run().byId.get(c.id);
  ok('R494 the AUD from Xero is on the line, with who entered it', c3.audXero?.aud === 4321.5 && c3.audXero.by === 'Suman');
  const rate = () => 999;
  ok('R494 the dashboards use it instead of converting', money.lineAud(c3, (n) => n * rate()) === 4321.5 && money.lineAud({ ...c3, audXero: undefined, aud: undefined }, (n) => n * 2) === c3.amount * 2);
  ok('R494 it’s logged', store.commState().logs.some((l) => /entered the AUD on/.test(l.text ?? l.what ?? JSON.stringify(l))));
  ok('R492 the CSV has the fee and the AUD', L.csvRows([c3])[0].includes('AUD') && L.csvRows([c3])[1].includes(4321.5));
} catch (err) {
  fail++;
  console.log('FAIL threw', err?.stack ?? err);
} finally {
  await vite.close();
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
