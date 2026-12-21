// Jovial, 17 Dec: the test plan's still-failing line cases (rerun): U22 Change status limits (rules 10.3, 17), U23 an
// agreement that ends later says "ends", U29 a withdrawal (R756: credits nothing; T113 to review the invoiced lines),
// U41 a line's one date is its Invoice on date (rule 3.2), B11 N18 carries the payment reference, B15 a recovery partly
// set off shows what's left, B25/C60 no hand-set hold in the seed (GSP-23490's line is the master partner's).
//   cd designs/agency && node tests/unit/line-fixes-1712.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const E = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
const M = await vite.ssrLoadModule('/src/finance/commission/model.ts');
const L = await vite.ssrLoadModule('/src/finance/commission/lines.ts');
const seed = await vite.ssrLoadModule('/src/finance/commission/seed.ts');
const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
const credit = await vite.ssrLoadModule('/src/finance/commission/credit.tsx');
const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
const rec = await vite.ssrLoadModule('/src/institution/data/records.ts');
let pass = 0, fail = 0;
const ok = (c, m, extra) => (c ? pass++ : (fail++, console.log('FAIL', m, extra ?? '')));
const ctx = store.ctxOf(rec.todayIso());
const extra = store.enrolmentsOf(appsMod.sampleApplications(), studentsMod.sampleStudents(''));
const run = (mut = () => {}, c = ctx) => {
  const st = structuredClone(seed.sampleComm());
  mut(st);
  const s = E.settleAll(st, c, extra);
  return { s, res: E.compute(s, c, extra) };
};
const base = run();
const byId = (r, id) => r.res.byId.get(id);

/* U22: Change status never offers Held or On hold, nothing on a held line, and in place no Paid / Not payable */
{
  const ch = M.statusChoices;
  ok(JSON.stringify(ch('uni', 'Ready to invoice', false)) === JSON.stringify(['Expected']), 'U22 a Ready line offers Expected only', ch('uni', 'Ready to invoice', false));
  ok(JSON.stringify(ch('uni', 'Expected', false)) === JSON.stringify(['Ready to invoice']), 'U22 an Expected line offers Ready to invoice only', ch('uni', 'Expected', false));
  ok(ch('uni', 'Held', false).length === 0 && ch('uni', 'Held', true).length === 0 && ch('rp', 'On hold', false).length === 0, 'U22 a held line offers nothing (only fixing the cause releases it)');
  ok(!M.handStatuses('uni').includes('Held') && !M.handStatuses('rp').includes('On hold'), 'U22 Held and On hold are never set by hand');
  const month = ch('uni', 'Invoiced', true);
  ok(!['Held', 'Paid', 'Not payable', 'Invoiced'].some((x) => month.includes(x)) && month.includes('Expected') && month.includes('Ready to invoice'), 'U22 invoiced this month: no Held, Paid or Not payable (their own actions)', month);
  const rpMonth = ch('rp', 'Invoice requested', true);
  ok(!['On hold', 'Paid', 'Not payable', 'To recover', 'Recovered'].some((x) => rpMonth.includes(x)), 'U22 an RP line in place: no On hold, Paid, Not payable or recovery statuses', rpMonth);
  ok(store.setLineStatus('T00492054', 'Held', 'Ready to invoice', 'test', 'Test') === false && store.setLineStatus('T00492050', 'On hold', 'Waiting for university', 'test', 'Test') === false, 'U22 the store refuses a hand-set Held or On hold');
}

/* B25 / C60: no hold set by hand in the seed; GSP-23490 is Only MP: T00492023 is the MP's line, AUD 3,825 */
{
  ok(seed.sampleComm().overrides.every((o) => !o.hold), 'B25 no override in the seed holds a line', seed.sampleComm().overrides.filter((o) => o.hold).map((o) => o.id));
  const t = byId(base, 'T00492023');
  ok(t && t.side === 'rp' && !!t.mp && t.amount === 3825 && t.currency === 'AUD' && t.status !== 'On hold', 'C60 T00492023 is the master partner’s line AUD 3,825, not on hold', t && [t.rpName, t.amount, t.status]);
  ok(!base.res.txs.some((x) => x.app === 'GSP-23490' && x.side === 'rp' && !x.mp), 'C60 no RP line (or RP bonus) of its own under Only MP');
  ok(base.res.txs.every((x) => !(M.HELD.includes(x.status)) || !!x.heldWhy), 'B25 every held line says which rule holds it', base.res.txs.filter((x) => M.HELD.includes(x.status) && !x.heldWhy).map((x) => x.id));
}

/* U23: an agreement that ended says "ended"; one that ends later says "ends"; one full stop */
{
  const t = byId(base, 'T00492061');
  ok(/agreement ended 18 Apr 2026/.test(t?.heldWhy ?? '') && !/\.\./.test(t?.heldWhy ?? ''), 'U23 Massey’s past end: “ended”', t?.heldWhy);
  const early = run(() => {}, { ...ctx, today: '2026-01-15' });
  const t2 = byId(early, 'T00492061');
  ok(/agreement ends 18 Apr 2026/.test(t2?.heldWhy ?? '') && !/ended/.test(t2?.heldWhy ?? ''), 'U23 an end still to come: “ends”', t2?.heldWhy);
}

/* U29, R756 (Jovial, 21 Dec, replaces R644): Student withdrew credits nothing; an invoiced later line stays Invoiced and
   T113 asks Finance to review it; lines not invoiced are Not payable */
{
  store.resetComm();
  const now = () => E.compute(E.settleAll(store.commState(), ctx, extra), ctx, extra);
  let r = now();
  const u = r.byId.get('T00492055');
  const rp0 = r.txs.filter((x) => x.side === 'rp' && x.matches === 'T00492055');
  store.raiseInvoice(u.uni, ['T00492055'], 'Test', 'INV-9020');
  r = now();
  ok(['Invoiced', 'Overdue'].includes(r.byId.get('T00492055').status) && r.byId.get('T00492055').invoice === 'INV-9020', 'U29 T00492055 is invoiced on INV-9020', r.byId.get('T00492055').status);
  // Jovial, 21 Dec (R756, replaces R644): a withdrawal credits nothing; the invoiced line stays Invoiced for Finance's T113 review
  store.studentWithdrew('GSP-23510', '2026-12-01', 'The university said so', 'Test');
  r = now();
  const inv = r.byId.get('T00492055');
  ok(!r.txs.some((x) => x.adjusts === 'T00492055' && x.type === 'Credit note'), 'R756 no credit note is raised on the invoiced line');
  ok(['Invoiced', 'Overdue'].includes(inv.status) && /stays invoiced/.test(inv.withdrewWhy ?? ''), 'R756 the invoiced line stays invoiced, saying why', [inv.status, inv.withdrewWhy]);
  const W = await vite.ssrLoadModule('/src/finance/commission/work.ts');
  const hits = W.commHits('T113', store.commState(), appsMod.sampleApplications(), studentsMod.sampleStudents(''));
  ok(hits.some((h) => h.ref === 'GSP-23510' && (h.txs ?? []).includes('T00492055')), 'R756 T113 makes a task for Finance to review the invoiced line', hits.map((h) => h.ref));
  ok((store.commState().withdrawals ?? []).some((w) => w.app === 'GSP-23510' && w.date === '2026-12-01'), 'U29 the withdrawal is recorded');
  ok(r.byId.get('T00492056')?.status === 'Not payable', 'U29 the later line not invoiced is Not payable', r.byId.get('T00492056')?.status);
  ok(r.byId.get('T00492054')?.status === 'Ready to invoice' && !r.byId.get('T00492054')?.withdrewWhy, 'U29 a line dated before the withdrawal is untouched');
  ok(store.commState().logs.some((l) => /withdrew on 2026-12-01/.test(l.text)), 'U29 the withdrawal is logged');
  store.resetComm();
}
/* U29: a withdrawal left with an invoiced line not credited (no credit note number given) keeps it Invoiced with Credit note */
{
  const r = run((st) => {
    st.invoices.push({ number: 'INV-9020', uni: byId(base, 'T00492055').uni, date: '2026-12-10', txs: ['T00492055'], by: 'Test', at: Date.parse('2026-12-10') });
    st.withdrawals = [...(st.withdrawals ?? []), { id: 'wd-t', app: 'GSP-23510', date: '2026-12-01', reason: 'The university said so', by: 'Test', at: Date.parse('2026-12-11') }];
  });
  const inv = byId(r, 'T00492055');
  ok(inv && ['Invoiced', 'Overdue'].includes(inv.status) && /stays invoiced/.test(inv.withdrewWhy ?? '') && credit.canCreditNote([inv], (u) => u, r.res), 'U29 left uncredited: stays Invoiced, says so, Credit note offered', inv && [inv.status, inv.withdrewWhy]);
  ok(byId(r, 'T00492051')?.status === 'Not payable', 'U29 …and the RP’s matching line is Not payable', byId(r, 'T00492051')?.status);
}

/* U41: a line's date is its Invoice on date (estimated where it is), invoiced or not; the invoice date is apart */
{
  const t = byId(base, 'T00492047');
  ok(L.txDateOf(t, base.s) === t.trigger && !!t.trigger, 'U41 an uninvoiced line is dated on its Invoice on date', [L.txDateOf(t, base.s), t.trigger]);
  const i = byId(base, 'T00492014');
  ok(L.txDateOf(i, base.s) === i.trigger && L.invoiceDateOf(i, base.s) === base.s.invoices.find((x) => x.number === i.invoice)?.date && L.invoiceDateOf(i, base.s) !== i.trigger, 'U41 an invoiced line: its line date, and the invoice date apart', [L.txDateOf(i, base.s), L.invoiceDateOf(i, base.s)]);
}

/* B11: N18 tells the RP the payment reference */
{
  const notes = E.commNotes(base.s, base.res, (id) => id, ctx.today);
  const n18 = notes.filter((n) => n.code === 'N18');
  const paid = base.s.rpPayments.filter((p) => p.ref);
  ok(n18.length > 0 && paid.every((p) => n18.find((n) => n.id === `n18-${p.id}`)?.text.includes(p.ref)), 'B11 N18 includes the reference', n18.map((n) => n.text));
}

/* B15: a recovery partly set off: what's left shows, and only that is counted */
{
  const r = run((st) => {
    st.rpPayments.push({ id: 'rpp-t', rp: byId(base, 'T00492202').rp, txs: ['T00492202'], date: '2026-12-15', by: 'Test', at: Date.parse('2026-12-15'), recovered: { T00492202: 200 } });
  });
  const t = byId(r, 'T00492202');
  ok(t?.status === 'To recover' && t.recovered === 200, 'B15 the recovery stays To recover with AUD 200 set off', t && [t.status, t.recovered]);
  ok(L.recoveryLeft(t) === `${M.money(-80, t.currency)} still to recover; ${M.money(200, t.currency)} set off`, 'B15 it shows what is still to recover', L.recoveryLeft(t));
  ok(L.recoveryLeft(byId(base, 'T00492202')) === '', 'B15 a recovery with nothing set off shows nothing more');
}

console.log(`line-fixes-1712: ${pass} passed, ${fail} failed`);
await vite.close();
process.exit(fail ? 1 : 0);
