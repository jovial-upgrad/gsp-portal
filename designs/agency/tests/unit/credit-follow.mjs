// Jovial, 21 Dec (engineering walkthrough): a plain credit note (Less or More) doesn't touch RP or MP lines; only a
// credit note of type Less (clawback) recovers their share. (Replaces Suman, 8 Dec and Jovial, 17 Dec's following.)
//   cd designs/agency && node tests/unit/credit-follow.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
  const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
  const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const extra = store.enrolmentsOf(appsMod.sampleApplications(), studentsMod.sampleStudents(''));
  const run = () => { store.setComm((s) => engine.settleAll(s, store.ctxOf(), extra)); return engine.compute(store.commState(), store.ctxOf(), extra); };
  let res = run();
  const used = new Set();
  const pick = () => { const u = res.txs.find((t) => t.side === 'uni' && t.status === 'Ready to invoice' && t.type === 'Course commission' && res.txs.some((r) => r.side === 'rp' && r.matches === t.id && !r.mp) && !used.has(t.app)); used.add(u.app); return u; };
  const rpOf = (uid) => res.txs.filter((r) => r.side === 'rp' && r.matches === uid && !r.mp);
  const rpSide = (app) => res.txs.filter((x) => x.app === app && x.side === 'rp');
  const snap = (app) => rpSide(app).map((x) => `${x.id} ${x.amount}`).sort().join('|');
  // Jovial, 21 Dec (engineering walkthrough): a plain credit note (Less or More) is between GSP and the university:
  // RP and MP lines don't change. Only Less (clawback), a clawback record, recovers their share.
  {
    const u = res.byId.get('T00492009');
    const rpK = res.txs.find((r) => r.side === 'rp' && r.matches === u.id && !r.mp);
    const before = snap(u.app);
    store.changeAmounts([{ tx: u.id, invoice: u.invoice, uni: u.uni, amount: u.amount - 400 }], '', 'Test', undefined, extra, 'Credit note', 'CN-B20'); res = run();
    const cn = res.txs.find((x) => x.adjusts === u.id && x.invoice === 'CN-B20');
    ok('B20 less on a paid line: only the difference, −400, on the credit note', !!cn && cn.amount === -400 && res.byId.get(u.id).status === 'Paid', `${cn?.amount} ${res.byId.get(u.id).status}`);
    ok('U20 less on a paid line: the minus line is Owed to the university, not owed to GSP', cn?.status === 'Owed to the university' && cn.owed === 0, `${cn?.status} ${cn?.owed}`);
    ok('21 Dec a plain Less: the RP and MP lines don’t change, no Recovery', snap(u.app) === before && !res.txs.some((x) => x.side === 'rp' && x.matches === cn?.id), rpSide(u.app).map((x) => `${x.id} ${x.type} ${x.amount}`).join('; '));
    const logs0 = store.commState().logs.length;
    store.markRefunded(cn.uni, [cn.id], 400, cn.currency, '2026-12-10', 'BNK-77', 'Test'); res = run();
    const cnR = res.byId.get(cn.id);
    const rf = (store.commState().refunds ?? []).find((r) => r.txs.includes(cn.id));
    ok('Refund: a refund record with the date and reference, no status written', !!rf && rf.date === '2026-12-10' && rf.ref === 'BNK-77' && !store.commState().overrides.some((o) => o.tx === cn.id && o.status), JSON.stringify(rf));
    ok('Refund: the line is Paid, "Refunded to the university on …"', cnR.status === 'Paid' && cnR.owed === 0 && /^Refunded to the university on /.test(cnR.refundWhy ?? '') && cnR.refunded?.ref === 'BNK-77', `${cnR.status} ${cnR.refundWhy}`);
    ok('Refund: logged on the line', store.commState().logs.length > logs0 && store.commState().logs.some((l) => /refunded to/.test(l.text) && l.txs?.includes(cn.id)), store.commState().logs[0]?.text);
    // Less (clawback): the RP's share is a Recovery, To recover; the credit note number is on the record and in the log
    store.recordClawback(u.id, 300, u.currency, 'Scholarship', '2026-12-18', 'Test', 'CN-CB1'); res = run();
    const cl = (store.commState().clawbacks ?? []).find((c) => c.cn === 'CN-CB1');
    const rec = rpSide(u.app).find((x) => x.type === 'Recovery' && !x.mp);
    ok('21 Dec Less (clawback): a clawback record with its credit note number', !!cl && cl.amount === 300, JSON.stringify(cl));
    ok('21 Dec Less (clawback): the RP’s share is a Recovery', !!rec && rec.amount < 0 && !!rpK, `${rec?.type} ${rec?.amount}`);
    ok('21 Dec Less (clawback): logged as a credit note', store.commState().logs.some((l) => /credit note CN-CB1, Less \(clawback\)/.test(l.text)), store.commState().logs[0]?.text);
    const m = res.byId.get('T00492182');
    const before2 = snap(m.app);
    store.changeAmounts([{ tx: m.id, invoice: m.invoice, uni: m.uni, amount: m.amount + 200 }], '', 'Test', 'CN-B21', extra, 'Credit note'); res = run();
    const plus = res.txs.find((x) => x.adjusts === m.id && x.invoice === 'CN-B21');
    ok('B21 more on a paid line: +200 on its own credit note number, to be paid', !!plus && plus.amount === 200 && plus.status === 'Invoiced', `${plus?.amount} ${plus?.status}`);
    ok('21 Dec a plain More: the RP and MP lines don’t change, no Adjustment for them', snap(m.app) === before2 && !res.txs.some((x) => x.side === 'rp' && x.matches === plus?.id));
  }
  // less in full, more, and a kept RP line: none of them touch the RP's lines
  let u = pick(); store.raiseInvoice(u.uni, [u.id], 'Test', 'INV-T1'); res = run();
  let before = snap(u.app);
  store.changeAmounts([{ tx: u.id, invoice: 'INV-T1', uni: u.uni, amount: 0 }], '', 'Test', undefined, extra, 'Credit note', 'CN-T1'); res = run();
  const adj = res.txs.find((x) => x.adjusts === u.id);
  ok('credited in full: no RP line of its own and the RP lines keep their amounts', snap(u.app) === before && !res.txs.some((x) => x.side === 'rp' && x.matches === adj.id));
  u = pick(); store.raiseInvoice(u.uni, [u.id], 'Test', 'INV-T2'); res = run();
  before = snap(u.app);
  store.changeAmounts([{ tx: u.id, invoice: 'INV-T2', uni: u.uni, amount: u.amount + 500 }], '', 'Test', 'CN-T2', extra, 'Credit note'); res = run();
  ok('more: the RP lines keep their amounts, no own line', snap(u.app) === before);
  const k = res.txs.find((t) => t.side === 'rp' && t.requested && !t.mp && res.byId.get(t.matches)?.invoice && res.byId.get(t.matches)?.type === 'Course commission');
  const ku = res.byId.get(k.matches);
  before = snap(ku.app);
  store.changeAmounts([{ tx: ku.id, invoice: ku.invoice, uni: ku.uni, amount: ku.amount - 300 }], '', 'Test', undefined, extra, 'Credit note', 'CN-T3'); res = run();
  ok('the RP line already asked for: a plain Less makes no RP line', snap(ku.app) === before);
} finally { await vite.close(); }
console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
