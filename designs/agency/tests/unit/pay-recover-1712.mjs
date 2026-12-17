// Jovial, 17 Dec: (1) Mark paid offers the RP's open recoveries (same currency, not asked for), set off unless unticked;
// (2) Raise invoice's number is the next in the sequence (Settings' invoice prefix).
//   cd designs/agency && node tests/unit/pay-recover-1712.mjs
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
  const credit = await vite.ssrLoadModule('/src/finance/commission/credit.tsx');
  const extra = store.enrolmentsOf(appsMod.sampleApplications(), studentsMod.sampleStudents(''));
  const run = () => { store.setComm((s) => engine.settleAll(s, store.ctxOf(), extra)); return engine.compute(store.commState(), store.ctxOf(), extra); };
  let res = run();
  const rec = res.byId.get('T00492202');
  ok('seed: T00492202 is an open recovery of Capital Career Abroad, not asked for', rec?.type === 'Recovery' && rec.status === 'To recover' && !rec.requested, `${rec?.status} ${rec?.requested}`);
  const pick = res.txs.filter((t) => t.side === 'rp' && t.rp === rec.rp && !t.mp && t.currency === rec.currency && t.status === 'Invoice in review');
  const { auto, offered } = engine.payRecoveries(res.txs, pick, res.byId);
  ok('Mark paid offers the open recovery (same RP, same currency)', offered.some((t) => t.id === rec.id) && !auto.some((t) => t.id === rec.id), offered.map((t) => t.id).join());
  const aud = engine.payRecoveries(res.txs, res.txs.filter((t) => t.side === 'rp' && t.rp === rec.rp && t.currency === 'AUD' && t.amount > 0).slice(0, 1), res.byId);
  ok('…not with lines in another currency', !aud.offered.some((t) => t.id === rec.id));
  const off = engine.setOff(pick, [...auto, ...offered]);
  const lines = pick.reduce((n, t) => n + t.amount, 0);
  ok('ticked: set off in full; to pay = lines − recovery', off.get(rec.id) === 280 && Math.abs(lines - 280 - (lines - off.get(rec.id))) < 0.005, `${off.get(rec.id)}`);
  ok('unticked: nothing set off', !engine.setOff(pick, auto).has(rec.id));
  store.markPaid(rec.rp, [...pick.map((t) => t.id), rec.id], '2026-12-17', 'Test', Object.fromEntries(off), { currency: rec.currency, amount: lines - 280 }); res = run();
  ok('after Mark paid the recovery is Recovered and the lines Paid', res.byId.get(rec.id).status === 'Recovered' && pick.every((t) => res.byId.get(t.id).status === 'Paid'), `${res.byId.get(rec.id).status} ${pick.map((t) => res.byId.get(t.id).status)}`);
  // (2) the next invoice number
  const S = store.commState();
  const taken = S.invoices.map((i) => i.number);
  const n = credit.nextNumber(S.settings.invPrefix ?? '', S.invoices.filter((i) => !i.credit && !i.creditMore).length, taken);
  ok('Raise invoice: the next number has Settings’ prefix and isn’t taken', n.startsWith(S.settings.invPrefix ?? '') && !taken.includes(n), n);
  ok('…skips a number already taken', credit.nextNumber('INV-', 0, ['INV-0001', 'INV-0002']) === 'INV-0003');
} finally { await vite.close(); }
console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
