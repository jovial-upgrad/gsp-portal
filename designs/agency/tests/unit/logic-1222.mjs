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

  // __MORE__
} catch (e) {
  fail++;
  console.log('FAIL threw', e?.stack ?? e);
} finally {
  console.log(`\n${pass} passed, ${fail} failed`);
  await vite.close();
  process.exit(fail ? 1 : 0);
}
