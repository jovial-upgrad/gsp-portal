// Jovial, 22 Dec: a promotion line reads "Extra commission · {promotion}" (R883); an RP line added by hand with no
// application is due on its date plus the RP's current agreement's Pay within (R884); the seed has a line in every
// status on both sides, each from the rules over seeded records (R885).
//   cd designs/agency && node tests/unit/lines-q1222.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
const addDays = (d, n) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
try {
  const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const model = await vite.ssrLoadModule('/src/finance/commission/model.ts');
  const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const lines = await vite.ssrLoadModule('/src/finance/commission/lines.ts');
  const seed = await vite.ssrLoadModule('/src/finance/commission/seed.ts');
  const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
  const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
  const extra = store.enrolmentsOf(appsMod.sampleApplications(), studentsMod.sampleStudents(''));
  const run = () => { store.setComm((s) => engine.settleAll(s, store.ctxOf(), extra)); return engine.compute(store.commState(), store.ctxOf(), extra); };
  let res = run();

  /* ---------- R885: every status has a line, made by the rules ---------- */
  const missing = (side, f = () => true) => model.STATUSES_OF[side].filter((st) => !res.txs.some((t) => t.side === side && f(t) && t.status === st));
  ok('R885 every university-side status has a seeded line', !missing('uni').length, missing('uni').join(', '));
  ok('R885 every RP-side status has a seeded line', !missing('rp').length, missing('rp').join(', '));
  ok('R885 the Master Partner’s lines use the RP-side statuses (no statuses of their own)', res.txs.filter((t) => t.mp).every((t) => model.RP_STATUSES.includes(t.status)));
  const src = readFileSync(join(root, 'src/finance/commission/seed.ts'), 'utf8');
  ok('R885 the seed sets no line’s status: no status on any record but an RP invoice’s state', !/\bstatus:\s*'(Expected|Ready to invoice|Invoiced|Overdue|Held|Owed to the university|Paid|Not payable|Waiting for university|Ready to request|Invoice pending|Invoice in review|Approved|Overdue to pay|On hold|Re-upload invoice|To recover|Recovered)'/.test(src));
  const s0 = seed.sampleComm();
  ok('R885 …the statuses come from records: an invoice, a credit note, an approved RP invoice, a payment that sets off a recovery', s0.invoices.some((i) => i.credit) && s0.rpInvoices.some((i) => i.state === 'Approved' && i.due) && s0.rpPayments.some((p) => p.txs.some((x) => (s0.manual ?? []).length && res.byId.get(x)?.type === 'Recovery')));

  /* ---------- R883: promotion lines name the promotion ---------- */
  const promo = res.txs.find((t) => t.side === 'uni' && t.type === 'Promotion');
  ok('R883 the seed has a promotion line', !!promo);
  ok('R883 it reads Extra commission and the promotion’s name', !!promo && lines.typeLabel(promo) === `Extra commission · ${promo.promo}` && !!promo.promo, promo && lines.typeLabel(promo));
  const course = res.txs.find((t) => t.side === 'uni' && t.type === 'Course commission' && !t.reverses);
  ok('R883 other lines read their type alone', lines.typeLabel(course) === 'Course commission');
  const notice = res.txs.find((t) => t.side === 'rp' && t.promo);
  ok('R883 an RP-side line never takes the name (notices keep their own column)', !notice || lines.typeLabel(notice) === lines.typeOf(notice));
  const lt = readFileSync(join(root, 'src/finance/commission/LinesTable.tsx'), 'utf8');
  const lr = readFileSync(join(root, 'src/finance/commission/LineRecord.tsx'), 'utf8');
  ok('R883 the Commission lines table and the line record show typeLabel', /typeLabel\(t\)/.test(lt) && (lr.match(/typeLabel\(t\)/g) ?? []).length >= 3);

  /* ---------- R884: an RP line by hand with no application ---------- */
  const rp0 = store.ctxRps().find((r) => engine.agreementOn(store.commState(), r.id, store.ctxOf().today));
  const cur0 = store.uniCurrency(store.ctxUnis()[0].id);
  store.addLines('', [{ side: 'rp', type: 'Course commission', amount: 211, date: '2026-12-01' }], 'Marketing fund', 'Tester', { rp: rp0.id, currency: cur0 });
  res = run();
  const ag = engine.agreementOn(store.commState(), rp0.id, store.ctxOf().today);
  const days = engine.termsAt(ag, store.ctxOf().today).payDays;
  const hand = res.txs.find((t) => !t.app && t.side === 'rp' && t.amount === 211);
  ok('R884 the agreement has Pay within days', days > 0, String(days));
  ok('R884 due = its date + the RP’s current agreement’s Pay within, as a linked line', hand?.due === addDays('2026-12-01', days), `${hand?.due} vs ${addDays('2026-12-01', days)}`);
} finally {
  await vite.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
