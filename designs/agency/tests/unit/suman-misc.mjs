// Suman, 7 Dec: Finance is reminded (N29) while a university's lines are Ready to invoice, on the days Settings name,
// one reminder per university and day; none once the days are emptied. The invoice to a university has each line's
// transaction date (William).
//   cd designs/agency && node tests/unit/suman-misc.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const seed = await vite.ssrLoadModule('/src/finance/commission/seed.ts');
  const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const inv = await vite.ssrLoadModule('/src/finance/commission/invoice.ts');
  const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
  const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
  const TODAY = '2026-12-07';
  const ctx = store.ctxOf(TODAY);
  const extra = store.enrolmentsOf(appsMod.sampleApplications(), studentsMod.sampleStudents(''));
  const s = engine.settleAll(seed.sampleComm(), ctx, extra);
  const res = engine.compute(s, ctx, extra);
  const ready = res.txs.filter((t) => t.side === 'uni' && t.status === 'Ready to invoice');
  ok('the sample has lines Ready to invoice', ready.length > 0, String(ready.length));
  // Jovial, 10 Dec: no reminders to Finance in the sample settings, so none; with days set, N29 works as before
  ok('N29 (10 Dec): no reminders by default', engine.commNotes(s, res, (x) => x, TODAY).filter((n) => n.code === 'N29').length === 0);
  const sOn = { ...s, settings: { ...s.settings, reminders: { ...s.settings.reminders, raise: [0, 7, 14] } } };
  const notes = engine.commNotes(sOn, res, (x) => x, TODAY).filter((n) => n.code === 'N29');
  ok('N29 reminds Finance about them', notes.length > 0 && notes.every((n) => n.to === 'finance'), String(notes.length));
  ok('one reminder per university and day', new Set(notes.map((n) => n.id)).size === notes.length);
  ok('each names a university with ready lines', notes.every((n) => ready.some((t) => n.title.includes(t.uniName))));
  const off = { ...s, settings: { ...s.settings, reminders: { ...s.settings.reminders, raise: [] } } };
  ok('no days in Settings: no reminders', !engine.commNotes(off, res, (x) => x, TODAY).some((n) => n.code === 'N29'));
  const t = res.txs.find((x) => x.side === 'uni' && x.trigger);
  const doc = inv.uniInvoice(s, { number: 'INV-1', date: TODAY, uni: t.uni }, [t], { name: t.uniName, country: 'Australia' });
  const col = doc.columns.indexOf('Transaction date');
  ok('the invoice has a Transaction date column', col === 1);
  ok('it is the line’s own date', doc.rows[0][col] && doc.rows[0][col] !== '—', doc.rows[0][col]);
} finally {
  await vite.close();
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
