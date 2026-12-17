// Suman, 8 Dec: a credit note on a university line whose RP line isn't asked for yet changes that RP line itself (no RP
// Adjustment line): credited in full, the RP line is Not payable; more (Jovial, 17 Dec): its own line, waiting for the +line. Once the RP line is kept
// (requested, billed, paid), the difference is an RP line of its own.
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
  // Jovial, 17 Dec (Nesil's credit note; test plan B20, B21, U20): on a paid university line whose RP line is kept
  {
    const u = res.byId.get('T00492009');
    const rpK = res.txs.find((r) => r.side === 'rp' && r.matches === u.id && !r.mp);
    store.changeAmounts([{ tx: u.id, invoice: u.invoice, uni: u.uni, amount: u.amount - 400 }], '', 'Test', undefined, extra, 'Credit note', 'CN-B20'); res = run();
    const cn = res.txs.find((x) => x.adjusts === u.id && x.invoice === 'CN-B20');
    const rec = res.txs.find((x) => x.side === 'rp' && x.matches === cn?.id && !x.mp);
    ok('B20 less on a paid line: only the difference, −400, on the credit note', !!cn && cn.amount === -400 && res.byId.get(u.id).status === 'Paid', `${cn?.amount} ${res.byId.get(u.id).status}`);
    ok('U20 less on a paid line: the minus line is Owed to the university, not owed to GSP', cn?.status === 'Owed to the university' && cn.owed === 0, `${cn?.status} ${cn?.owed}`);
    ok('B20 the kept RP line stays; its share is a Recovery, To recover', res.byId.get(rpK.id).amount === rpK.amount && rec?.type === 'Recovery' && rec.status === 'To recover' && Math.abs(rec.amount - (-400 * rpK.amount) / u.amount) < 0.02, `${rec?.type} ${rec?.status} ${rec?.amount}`);
    // Jovial, 17 Dec: Mark refunded writes a refund record; the engine reads it and the line is Paid, refunded
    const logs0 = store.commState().logs.length;
    store.markRefunded(cn.uni, [cn.id], 400, cn.currency, '2026-12-10', 'BNK-77', 'Test'); res = run();
    const cnR = res.byId.get(cn.id);
    const rf = (store.commState().refunds ?? []).find((r) => r.txs.includes(cn.id));
    ok('Refund: a refund record with the date and reference, no status written', !!rf && rf.date === '2026-12-10' && rf.ref === 'BNK-77' && !store.commState().overrides.some((o) => o.tx === cn.id && o.status), JSON.stringify(rf));
    ok('Refund: the line is Paid, "Refunded to the university on …"', cnR.status === 'Paid' && cnR.owed === 0 && /^Refunded to the university on /.test(cnR.refundWhy ?? '') && cnR.refunded?.ref === 'BNK-77', `${cnR.status} ${cnR.refundWhy}`);
    ok('Refund: logged on the line', store.commState().logs.length > logs0 && store.commState().logs.some((l) => /refunded to/.test(l.text) && l.txs?.includes(cn.id)), store.commState().logs[0]?.text);
    const n0 = res.txs.filter((x) => x.app === u.app && x.side === 'rp').length;
    store.requestInvoice(rpK.rp, [rec.id], 'Test'); res = run();
    ok('B20 once asked for, the recovery is kept once and adds no other line', res.txs.filter((x) => x.app === u.app && x.side === 'rp').length === n0 && res.txs.filter((x) => x.id === rec.id).length === 1, res.txs.filter((x) => x.app === u.app && x.side === 'rp').map((x) => `${x.id} ${x.type} ${x.amount}`).join());
    const m = res.byId.get('T00492182');
    const rpM = res.txs.find((r) => r.side === 'rp' && r.matches === m.id && !r.mp);
    const mp0 = res.txs.find((r) => r.side === 'rp' && r.matches === m.id && r.mp);
    store.changeAmounts([{ tx: m.id, invoice: m.invoice, uni: m.uni, amount: m.amount + 200 }], '', 'Test', 'CN-B21', extra, 'Credit note'); res = run();
    const plus = res.txs.find((x) => x.adjusts === m.id && x.invoice === 'CN-B21');
    const adjRp = res.txs.find((x) => x.side === 'rp' && x.matches === plus?.id && !x.mp);
    ok('B21 more on a paid line: +200 on its own credit note number, to be paid', !!plus && plus.amount === 200 && plus.status === 'Invoiced', `${plus?.amount} ${plus?.status}`);
    // Jovial, 17 Dec (demo): the share waits for the university's +200 like any RP line (rule 10.2), then is Ready to request
    ok('B21 the kept RP line gets its share, Waiting for university until the +200 is paid', res.byId.get(rpM.id).amount === rpM.amount && adjRp?.status === 'Waiting for university' && Math.abs(adjRp.amount - (200 * rpM.amount) / m.amount) < 0.02, `${adjRp?.status} ${adjRp?.amount}`);
    store.recordPayment(plus.uni, [plus.id], plus.amount, plus.currency, '2026-12-17', 'Test', { [plus.id]: plus.amount }); res = run();
    ok('B21 …and Ready to request once the university pays the +200', res.byId.get(adjRp.id)?.status === 'Ready to request', res.byId.get(adjRp.id)?.status);
    // Jovial, 17 Dec (3): the MP line not kept keeps its amount; the MP's share of the +200 is its own Adjustment line
    const adjMp = res.txs.find((x) => x.side === 'rp' && x.matches === plus?.id && x.mp);
    ok('B21 the MP line not kept keeps its amount; its share is its own line', !!mp0 && Math.abs(res.byId.get(mp0.id).amount - mp0.amount) < 0.005 && !!adjMp && adjMp.type === 'Adjustment' && Math.abs(adjMp.amount - (200 * mp0.amount) / m.amount) < 0.02, `${mp0?.amount} → ${res.byId.get(mp0?.id)?.amount}; ${adjMp?.type} ${adjMp?.amount}`);
  }
  // Jovial, 17 Dec (the demo walk on GSP-23944): two notes before the RP line is kept, then two after. The preview is what
  // is posted; each note reaches the RP once; a More note's share waits for the university; Owed to the university shows
  // on a Less note after an earlier note on the same line.
  {
    const d = res.txs.find((t) => t.side === 'uni' && t.status === 'Ready to invoice' && t.type === 'Course commission' && !used.has(t.app) && res.txs.some((r) => r.side === 'rp' && r.matches === t.id && r.mp) && res.txs.some((r) => r.side === 'rp' && r.matches === t.id && !r.mp));
    used.add(d.app);
    store.raiseInvoice(d.uni, [d.id], 'Test', 'INV-D1'); res = run();
    const rpD = res.txs.find((r) => r.side === 'rp' && r.matches === d.id && !r.mp);
    const mpD = res.txs.find((r) => r.side === 'rp' && r.matches === d.id && r.mp);
    const nowD = () => res.byId.get(d.id).amount + res.txs.filter((x) => x.adjusts === d.id && !x.credited).reduce((n, x) => n + x.amount, 0);
    const rpSide = () => res.txs.filter((x) => x.app === d.app && x.side === 'rp');
    const sumOf = (who) => rpSide().filter((x) => x.rp === who.rp && (x.mp ?? '') === (who.mp ?? '')).reduce((n, x) => n + x.amount, 0);
    const cn = (delta, no) => {
      const pv = engine.creditFollows(res, res.byId.get(d.id), delta);
      const was = { rp: sumOf(rpD), mp: sumOf(mpD) };
      store.changeAmounts([{ tx: d.id, invoice: 'INV-D1', uni: d.uni, amount: nowD() + delta }], '', 'Test', delta > 0 ? no : undefined, extra, 'Credit note', delta < 0 ? no : undefined); res = run();
      const line = res.txs.find((x) => x.adjusts === d.id && x.invoice === no);
      const got = { rp: sumOf(rpD) - was.rp, mp: sumOf(mpD) - was.mp };
      const pr = pv.find((x) => !x.r.mp)?.n ?? 0, pm = pv.find((x) => x.r.mp)?.n ?? 0;
      ok(`demo ${no}: the preview is what is posted (RP ${pr}, MP ${pm})`, Math.abs(got.rp - pr) < 0.005 && Math.abs(got.mp - pm) < 0.005, `posted RP ${got.rp.toFixed(2)} MP ${got.mp.toFixed(2)}`);
      return line;
    };
    cn(-200, 'CN-D1');
    const plus1 = cn(100, 'CN-D2');
    const owedD = res.byId.get(d.id).owed;
    store.recordPayment(d.uni, [d.id], owedD, d.currency, '2026-12-17', 'Test', { [d.id]: owedD }); res = run();
    // Jovial, 17 Dec (3): a More note on a line not kept no longer raises (and holds) the RP line: the line follows only
    // the Less note and is payable once its university line is Paid; the +100's share is its own line, waiting for it
    const adj100 = () => res.txs.find((x) => x.side === 'rp' && !x.mp && x.matches === plus1.id);
    ok('demo the RP line not kept is payable once its university line is Paid (not held for the +100)', res.byId.get(rpD.id).status === 'Ready to request' && Math.abs(res.byId.get(rpD.id).amount - (rpD.amount * (d.amount - 200)) / d.amount) < 0.02, `${res.byId.get(rpD.id).status} ${res.byId.get(rpD.id).amount}`);
    ok('demo the +100’s RP share is its own Adjustment line, Waiting for university', adj100()?.type === 'Adjustment' && adj100()?.status === 'Waiting for university' && Math.abs(adj100().amount - (100 * rpD.amount) / d.amount) < 0.02, `${adj100()?.type} ${adj100()?.status} ${adj100()?.amount}`);
    store.recordPayment(d.uni, [plus1.id], plus1.amount, d.currency, '2026-12-17', 'Test', { [plus1.id]: plus1.amount }); res = run();
    ok('demo …Ready to request once the university paid the +100', adj100()?.status === 'Ready to request', adj100()?.status);
    const keptAmt = res.byId.get(rpD.id).amount;
    const n0 = rpSide().length;
    store.requestInvoice(rpD.rp, [rpD.id], 'Test'); res = run();
    ok('demo CN-D1 and CN-D2 reach the RP once: no Recovery or Adjustment for them once the RP line is kept', rpSide().length === n0 && res.byId.get(rpD.id).amount === keptAmt, rpSide().map((x) => `${x.id} ${x.type} ${x.amount} ${x.status}`).join('; '));
    const plus2 = cn(50, 'CN-D3');
    const adj50 = rpSide().find((x) => !x.mp && x.matches === plus2.id);
    ok('demo a More note on a kept RP line: its share waits for the university (not Ready to request at once)', adj50?.status === 'Waiting for university' && plus2.status === 'Invoiced', `${adj50?.status} ${plus2.status}`);
    const minus = cn(-100, 'CN-D4');
    const rec = rpSide().find((x) => !x.mp && x.matches === minus.id);
    ok('demo a Less note on the kept RP line is a Recovery, To recover', rec?.type === 'Recovery' && rec.status === 'To recover', `${rec?.type} ${rec?.status}`);
    ok('demo a Less note on a line paid in full is Owed to the university, though an earlier note changed the line', minus.status === 'Owed to the university', minus.status);
    ok('demo CN-D1 (raised before payment) stays Paid, not Owed to the university', res.txs.find((x) => x.adjusts === d.id && x.invoice === 'CN-D1')?.status === 'Paid');
  }
  // less, in full
  let u = pick(); store.raiseInvoice(u.uni, [u.id], 'Test', 'INV-T1'); res = run();
  const rp0 = rpOf(u.id)[0];
  store.changeAmounts([{ tx: u.id, invoice: 'INV-T1', uni: u.uni, amount: 0 }], '', 'Test', undefined, extra, 'Credit note', 'CN-T1'); res = run();
  const adj = res.txs.find((x) => x.adjusts === u.id);
  ok('credited in full: the RP line is Not payable', res.byId.get(rp0.id).status === 'Not payable', res.byId.get(rp0.id).status);
  ok('credited in full: no RP Adjustment line', !res.txs.some((x) => x.side === 'rp' && x.matches === adj.id));
  // more
  u = pick(); store.raiseInvoice(u.uni, [u.id], 'Test', 'INV-T2'); res = run();
  const r1 = rpOf(u.id)[0]; const share = r1.amount / u.amount;
  store.changeAmounts([{ tx: u.id, invoice: 'INV-T2', uni: u.uni, amount: u.amount + 500 }], '', 'Test', 'CN-T2', extra, 'Credit note'); res = run();
  const adj2 = res.txs.find((x) => x.adjusts === u.id);
  // Jovial, 17 Dec (3): a More credit note on a line not kept: the RP line keeps its amount; the share is its own line
  ok('more: the RP line keeps its amount', Math.abs(res.byId.get(r1.id).amount - r1.amount) < 0.005, `${res.byId.get(r1.id).amount}`);
  const adjR2 = res.txs.find((x) => x.side === 'rp' && !x.mp && x.matches === adj2.id);
  ok('more: the RP share is its own Adjustment line, Waiting for university', adjR2?.type === 'Adjustment' && adjR2.status === 'Waiting for university' && Math.abs(adjR2.amount - 500 * share) < 0.02, `${adjR2?.type} ${adjR2?.status} ${adjR2?.amount}`);
  ok('more: the preview says its own line', engine.creditFollows(res, res.byId.get(u.id), 10).every((x) => x.kept));
  // kept RP line
  const k = res.txs.find((t) => t.side === 'rp' && t.requested && !t.mp && res.byId.get(t.matches)?.invoice && res.byId.get(t.matches)?.type === 'Course commission');
  const ku = res.byId.get(k.matches);
  store.changeAmounts([{ tx: ku.id, invoice: ku.invoice, uni: ku.uni, amount: ku.amount - 300 }], '', 'Test', undefined, extra, 'Credit note', 'CN-T3'); res = run();
  const adj3 = res.txs.find((x) => x.adjusts === ku.id && x.amount < 0);
  ok('the RP line already asked for: the difference is an RP line of its own', res.txs.some((x) => x.side === 'rp' && x.matches === adj3.id && x.amount < 0) && res.byId.get(k.id).amount === k.amount);
} finally { await vite.close(); }
console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
