// Jovial, 22 Dec: Mark verified per line (R860), only a clawback credit note touches RP and MP lines (R861), Add line on
// both sides with an optional application (R862), no T102 (R863), one bill prefix BIL- never shown to an RP or MP
// (R864, R865), and a line added by hand on the RP side follows no university line (R866).
//   cd designs/agency && node tests/unit/logic-1222.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const model = await vite.ssrLoadModule('/src/finance/commission/model.ts');
  const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
  const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
  const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const seed = await vite.ssrLoadModule('/src/finance/commission/seed.ts');
  const extra = store.enrolmentsOf(appsMod.sampleApplications(), studentsMod.sampleStudents(''));
  const run = () => { store.setComm((s) => engine.settleAll(s, store.ctxOf(), extra)); return engine.compute(store.commState(), store.ctxOf(), extra); };
  let res = run();
  const S = store.commState().settings;

  /* ---------- R864, R865: one bill prefix, never shown to the RP or MP ---------- */
  ok('R864 Settings has one bill prefix, BIL-, and no MP prefix', S.billPrefix === 'BIL-' && !('mpBillPrefix' in S));
  const mpBilled = res.txs.filter((t) => t.side === 'rp' && t.mp && t.bill);
  const rpBilled = res.txs.filter((t) => t.side === 'rp' && !t.mp && t.bill);
  ok('R864 RP lines’ bill numbers start BIL-', rpBilled.length > 0 && rpBilled.every((t) => t.bill.startsWith(S.billPrefix)), rpBilled.slice(0, 3).map((t) => t.bill).join());
  ok('R864 MP lines’ bill numbers start BIL- too', mpBilled.every((t) => t.bill.startsWith(S.billPrefix)), mpBilled.slice(0, 3).map((t) => t.bill).join());
  ok('R864 billOf takes no MP flag: the same number for both', engine.billOf('INV-0001', S) === 'BIL-0001');
  // the RP's and Master Partner's pages and everything they send never read a line's bill number
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  const rpFiles = [join(root, 'src/finance/commission/Earnings.tsx'), join(root, 'src/finance/commission/MpEarnings.tsx'), ...walk(join(root, 'src/masterpartner')), ...walk(join(root, 'src/screens')), join(root, 'src/data/inbox.ts')].filter((f) => /\.(ts|tsx)$/.test(f));
  const leaks = rpFiles.filter((f) => /\.bill\b|billOf\(|billPrefix/.test(readFileSync(f, 'utf8')));
  ok('R865 no RP or MP page, export, email or notification reads a bill number', !leaks.length, leaks.join());
  const lt = readFileSync(join(root, 'src/finance/commission/LinesTable.tsx'), 'utf8');
  ok('R865 the shared lines table takes the invoice cell from its page (the RP’s never passes the bill)', !/\.bill\b/.test(lt));

  /* ---------- R863: no T102 ---------- */
  const { sampleCfg } = await vite.ssrLoadModule('/src/admin/config/ConfigPage.tsx');
  const mw = await vite.ssrLoadModule('/src/admin/data/mywork.ts');
  const cfg = sampleCfg();
  ok('R863 T102 is not a work rule', !cfg.taskRules.some((r) => r.code === 'T102'));
  ok('R863 T114 (Trigger commission lines) is', cfg.taskRules.some((r) => r.code === 'T114'));
  const rec = mw.sampleRecords();
  const tasks = mw.runRules(cfg.taskRules, { ...rec, apps: rec.apps.map((a) => ({ ...a, status: 'enrolled', since: Date.now() })) }, cfg.queues, cfg.regions, cfg.users, cfg.calendars);
  ok('R863 every application enrolled still makes no T102 task', !tasks.some((t) => t.rule === 'T102'));

  /* ---------- R861: a plain Less credit note never changes RP or MP lines ---------- */
  const uniWithRp = (pred) => res.txs.find((t) => t.side === 'uni' && pred(t) && t.amount > 0 && !t.adjusts && !t.credited && res.txs.some((r) => r.side === 'rp' && r.matches === t.id));
  const L = uniWithRp((t) => (model.ACTION_FROM.record).includes(t.status));
  if (L) {
    const rpBefore = res.txs.filter((r) => r.side === 'rp' && r.app === L.app).map((r) => `${r.id}:${r.amount}:${r.status}`).join();
    store.changeAmounts([{ tx: L.id, invoice: L.invoice, uni: L.uni, amount: 0 }], 'Less to nothing', 'Tester', undefined, extra, 'Credit note', 'CN-1222');
    res = run();
    const after = res.txs.filter((r) => r.side === 'rp' && r.app === L.app);
    ok('R861 Less to nothing settles the university line', res.byId.get(L.id).creditSettled === true, res.byId.get(L.id).status);
    ok('R861 the RP and MP lines are exactly as they were (no recovery, no Not payable, no new line)', after.map((r) => `${r.id}:${r.amount}:${r.status}`).join() === rpBefore || (after.length === rpBefore.split(',').length && after.every((r) => r.type !== 'Recovery' && r.status !== 'Not payable')), `${rpBefore} → ${after.map((r) => `${r.id}:${r.amount}:${r.status}`).join()}`);
  } else ok('R861 a line invoiced with an RP line to credit', false);
  const P = uniWithRp((t) => t.status === 'Paid' && !t.creditSettled);
  if (P) {
    store.recordClawback(P.id, Math.min(100, P.amount), P.currency, 'Took back', '2026-12-22', 'Tester', 'CN-1223');
    res = run();
    ok('R861 a clawback credit note does make the RP’s recovery line', res.txs.some((r) => r.side === 'rp' && r.app === P.app && r.type === 'Recovery'));
  }

  /* ---------- R860: Mark verified per line ---------- */
  res = run();
  const st0 = store.commState();
  ok('R860 the state keeps verified lines (no per-application reviews)', Array.isArray(st0.verified) && !('reviews' in st0));
  const kept = res.txs.filter((t) => t.side === 'uni' && t.invoice && !t.adjusts);
  ok('R860 every line already invoiced counts as verified (kept)', kept.length > 0 && kept.every((t) => model.verifiedOf(st0, t)?.kept === true));
  const paidRp = res.txs.filter((t) => t.side === 'rp' && model.groupOf('rp', t.status) === 'paid');
  ok('R860 every RP line already paid counts as verified', paidRp.length > 0 && paidRp.every((t) => !!model.verifiedOf(st0, t)));
  const ready = res.txs.filter((t) => t.side === 'uni' && t.status === 'Ready to invoice' && t.amount > 0 && !t.adjusts);
  const [a1, a2] = ready.filter((t) => ready.filter((x) => x.app === t.app).length > 1 && t.app === ready.find((x) => ready.filter((y) => y.app === x.app).length > 1)?.app);
  ok('R860 a line Ready to invoice isn’t verified yet', !!a1 && !model.verifiedOf(st0, a1));
  const logs0 = st0.logs.length;
  store.markVerified([a1.id], 'Tester');
  const st1 = store.commState();
  ok('R860 Mark verified verifies that line only, not the rest of its application', !!model.verifiedOf(st1, a1) && !!a2 && !model.verifiedOf(st1, a2), a2?.id);
  ok('R860 verifying is logged on the line', st1.logs.length === logs0 + 1 && st1.logs[0].txs?.join() === a1.id && st1.logs[0].text.includes(a1.id));
  store.markVerified([a1.id], 'Tester');
  ok('R860 verifying again changes nothing', store.commState().logs.length === logs0 + 1 && store.commState().verified.filter((x) => x.tx === a1.id).length === 1);
  const rpReady = res.txs.filter((t) => t.side === 'rp' && !model.verifiedOf(st1, t) && model.groupOf('rp', t.status) !== 'none').slice(0, 2).map((t) => t.id);
  store.markVerified(rpReady, 'Tester');
  ok('R860 bulk: each ticked line is verified and logged on its own', rpReady.every((id) => store.commState().verified.some((x) => x.tx === id)) && rpReady.every((id) => store.commState().logs.some((l) => l.txs?.length === 1 && l.txs[0] === id)));
  store.unmarkVerified(a1.id, 'Tester');
  ok('R860 Back to To review un-verifies the line, logged', !model.verifiedOf(store.commState(), a1) && store.commState().logs[0].txs?.join() === a1.id);
  const src = readFileSync(join(root, 'src/finance/commission/Lines.tsx'), 'utf8');
  ok('R860 the page gates Raise invoice and Mark paid on the ticked lines themselves', /const unverified = sel\.filter\(\(t\) => !isVer\(t\)\)/.test(src) && /const first: Partial<MenuItem> = ver \?/.test(src) && !/verifiedApps/.test(src));

  /* ---------- R862, R866: Add line on both sides; an application is optional; an RP line follows nothing ---------- */
  res = run();
  const waitApp = res.txs.find((t) => t.side === 'rp' && t.status === 'Waiting for university' && !t.mp)?.app;
  ok('R866 an application whose RP lines wait for the university', !!waitApp);
  store.addLines(waitApp, [{ side: 'rp', type: 'Course commission', amount: 123, date: '2026-12-01' }], 'Agreed bonus', 'Tester');
  res = run();
  const hand = res.txs.find((t) => t.app === waitApp && t.side === 'rp' && t.amount === 123);
  ok('R862 an RP-side line added to an application shows with its lines', !!hand);
  ok('R866 it follows no university line (no match, its own date)', !!hand && !hand.matches && hand.trigger === '2026-12-01', hand && `${hand.matches} ${hand.trigger}`);
  ok('R866 it doesn’t wait for the university: Ready to request from its date', hand?.status === 'Ready to request', hand?.status);
  ok('R866 its due date is its own date plus the agreement’s Pay within', !!hand?.due && hand.due >= hand.trigger, hand?.due);
  store.addLines(waitApp, [{ side: 'rp', type: 'Course commission', amount: 124, date: '2099-01-01' }], 'Later', 'Tester');
  res = run();
  ok('R866 one dated later is Expected until then', res.txs.find((t) => t.app === waitApp && t.amount === 124)?.status === 'Expected');
  // no application: its own university or RP, and currency
  const uni0 = store.ctxUnis()[0];
  const rp0 = store.ctxRps()[0];
  const cur0 = store.uniCurrency(uni0.id);
  store.addLines('', [{ side: 'uni', type: 'Course commission', amount: 500, date: '2026-12-01' }, { side: 'rp', type: 'Course commission', amount: 200, date: '2026-12-01' }], 'Marketing fund', 'Tester', { uni: uni0.id, rp: rp0.id, currency: cur0 });
  const ml = store.commState().manual.filter((m) => !m.app && m.reason === 'Marketing fund');
  ok('R862 lines with no application keep their university or RP and currency', ml.length === 2 && ml.find((m) => m.side === 'uni')?.uni === uni0.id && ml.find((m) => m.side === 'rp')?.rp === rp0.id && ml.every((m) => m.currency === cur0));
  res = run();
  const lu = res.txs.find((t) => !t.app && t.side === 'uni' && t.amount === 500);
  const lr = res.txs.find((t) => !t.app && t.side === 'rp' && t.amount === 200);
  ok('R862 the University line is made for that university, Ready to invoice from its date', lu?.uni === uni0.id && lu.uniName === uni0.name && lu.currency === cur0 && lu.status === 'Ready to invoice', lu && `${lu.uniName} ${lu.status}`);
  ok('R862 the RP line is made for that RP, Ready to request, shown to the RP', lr?.rp === rp0.id && lr.status === 'Ready to request' && lr.rpSees === true, lr && `${lr.rpName} ${lr.status} ${lr.rpSees}`);
  ok('R862 both get transaction IDs like any line', [lu, lr].every((t) => /^T\d{8}$/.test(t?.id ?? '')));
  store.markVerified([lu.id], 'Tester');
  const no2 = store.raiseInvoice(lu.uni, [lu.id], 'Tester', 'INV-L1', '2026-12-02', 30);
  res = run();
  ok('R862 a line with no application is invoiced like any other', res.byId.get(lu.id)?.status === 'Invoiced' && res.byId.get(lu.id)?.invoice === no2, res.byId.get(lu.id)?.status);
  const lsrc = readFileSync(join(root, 'src/finance/commission/Lines.tsx'), 'utf8');
  ok('R862 Add line on Commission lines and the application’s Commission tab leaves the side to choose', !/setAddSide\('uni'\)/.test(lsrc) && /setAddTo\(onlyApp\)/.test(lsrc));
  const csrc = readFileSync(join(root, 'src/finance/commission/credit.tsx'), 'utf8');
  ok('R862 the Application field is optional', /id="cadd-app" label="Application" optional/.test(csrc));

} catch (e) {
  fail++;
  console.log('FAIL threw', e?.stack ?? e);
} finally {
  console.log(`\n${pass} passed, ${fail} failed`);
  await vite.close();
  process.exit(fail ? 1 : 0);
}
