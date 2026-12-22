// Jovial, 21 Dec (commissions walkthrough with engineering): line types from data, an amount change logged with its
// reason, the invoice number editable after Raise invoice, each line's own due date, and a GSP-side line added by hand makes no RP line (22 Dec, R862: Add line has both
// sides; an RP line is added on its own).
//   cd designs/agency && node tests/unit/lines-1221.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const model = await vite.ssrLoadModule('/src/finance/commission/model.ts');
  const lines = await vite.ssrLoadModule('/src/finance/commission/lines.ts');
  const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
  const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
  const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const extra = store.enrolmentsOf(appsMod.sampleApplications(), studentsMod.sampleStudents(''));
  const run = () => { store.setComm((s) => engine.settleAll(s, store.ctxOf(), extra)); return engine.compute(store.commState(), store.ctxOf(), extra); };
  let res = run();

  // line types
  ok('university types are exactly the four', model.LINE_TYPES.uni.join() === 'Course commission,Volume tier,Extra commission,IP commission');
  ok('RP types are Course commission and Notice', model.LINE_TYPES.rp.join() === 'Course commission,Notice');
  const okUni = new Set([...model.LINE_TYPES.uni, ...model.DIFF_TYPES]);
  const okRp = new Set([...model.LINE_TYPES.rp, ...model.DIFF_TYPES]);
  const badU = res.txs.filter((t) => t.side === 'uni' && !okUni.has(lines.typeOf(t)));
  const badR = res.txs.filter((t) => t.side === 'rp' && !okRp.has(lines.typeOf(t)));
  ok('every university line reads one of its types (or a difference line)', !badU.length, badU.slice(0, 3).map((t) => `${t.id} ${lines.typeOf(t)}`).join('; '));
  ok('every RP line reads Course commission or Notice (or a difference line)', !badR.length, badR.slice(0, 3).map((t) => `${t.id} ${lines.typeOf(t)}`).join('; '));
  const tb = res.txs.find((t) => t.side === 'uni' && t.type === 'Tier bonus');
  ok('a Tier bonus line reads Volume tier', !tb || lines.typeOf(tb) === 'Volume tier', tb && lines.typeOf(tb));
  const ad = res.txs.find((t) => t.side === 'uni' && t.type === 'Additional commission');
  ok('an Additional commission line reads Extra commission', !ad || lines.typeOf(ad) === 'Extra commission');
  const nt = res.txs.find((t) => t.side === 'rp' && /\|rp\|nt:/.test(t.key));
  ok('an RP notice line reads Notice', !!nt && lines.typeOf(nt) === 'Notice', nt && `${nt.id} ${lines.typeOf(nt)}`);
  const tp = res.txs.find((t) => t.side === 'rp' && /\|rp\|(mp)?tp:/.test(t.key));
  ok('a % of tuition notice line reads Course commission', !!tp && lines.typeOf(tp) === 'Course commission', tp && `${tp.id} ${lines.typeOf(tp)}`);
  ok('Add line on the GSP side offers the four types first', model.addableOf('uni').slice(0, 4).map((x) => x[1]).join() === model.LINE_TYPES.uni.join());

  // Add line makes no RP or MP line
  const app = res.txs.find((t) => t.side === 'uni' && t.status === 'Ready to invoice' && t.type === 'Course commission' && res.txs.some((r) => r.side === 'rp' && r.matches === t.id)).app;
  const rpBefore = res.txs.filter((t) => t.app === app && t.side === 'rp').length;
  store.addLines(app, [{ side: 'uni', type: 'Course commission', amount: 777, date: '2026-12-01' }], 'Test', 'Test'); res = run();
  const man = res.txs.find((t) => t.app === app && t.side === 'uni' && t.amount === 777);
  ok('Add line: the GSP line is made', !!man);
  ok('Add line: no RP or MP line follows it', res.txs.filter((t) => t.app === app && t.side === 'rp').length === rpBefore && !res.txs.some((t) => t.side === 'rp' && t.matches === man?.id));

  // Raise invoice keeps each line's own due date; Overdue reads it
  const u = res.txs.find((t) => t.side === 'uni' && t.status === 'Ready to invoice' && t.amount > 0 && !t.adjusts && t.app !== app);
  const no = store.raiseInvoice(u.uni, [u.id], 'Test', 'INV-1221', '2026-12-01', 10); res = run();
  const inv = store.commState().invoices.find((i) => i.number === no);
  ok('Raise invoice stores the due date (invoice date + Due in days)', inv?.due === '2026-12-11' && inv?.dueDays === 10, JSON.stringify(inv));
  ok('the line’s due date is the stored one', res.byId.get(u.id).due === '2026-12-11', res.byId.get(u.id).due);
  const tr = store.commState().terms.find((x) => x.uni === u.uni);
  store.setComm((s) => ({ ...s, terms: s.terms.map((x) => (x === tr ? { ...x, payDays: (x.payDays ?? 30) + 45 } : x)) })); res = run();
  ok('changing the terms afterwards doesn’t move it', res.byId.get(u.id).due === '2026-12-11', res.byId.get(u.id).due);

  // the invoice number stays editable; the line stays Invoiced
  const st0 = res.byId.get(u.id).status;
  store.renumberInvoice('INV-1221', 'INV-1221-B', 'Test'); res = run();
  ok('Edit invoice number: the line is on the new number, status unchanged', res.byId.get(u.id).invoice === 'INV-1221-B' && res.byId.get(u.id).status === st0, `${res.byId.get(u.id).invoice} ${res.byId.get(u.id).status}`);
  ok('Edit invoice number: logged', store.commState().logs.some((l) => l.text === 'Invoice number changed from INV-1221 to INV-1221-B' && l.txs?.includes(u.id)));

  // an amount change logs "Amount changed from X to Y: {reason}"
  const e = res.txs.find((t) => t.side === 'uni' && t.status === 'Ready to invoice' && t.amount > 0 && !t.adjusts && !t.invoice);
  store.overrideLine(e.id, { amount: e.amount + 50, due: null, hold: false, reason: 'University rate' }, 'was', 'now', 'Test', [model.money(e.amount, e.currency), model.money(e.amount + 50, e.currency)]);
  ok('Edit: "Amount changed from X to Y: {reason}"', store.commState().logs.some((l) => l.text.startsWith(`Amount changed from ${model.money(e.amount, e.currency)} to ${model.money(e.amount + 50, e.currency)}: University rate`)), store.commState().logs[0]?.text);
} finally { await vite.close(); }
console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
