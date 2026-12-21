// R514 (Jovial, 8 Dec): what an RP sees before Finance asks for its invoice: only the first year's course commission
// (a yearly payment: one line; per semester: year 1's lines; per unit or per fee payment: the first line), no
// additional commission, bonus, promotion or tier top-up; once asked for, any line of a kind its view shows.
//   cd designs/agency && node tests/unit/rp-sees.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const { rpSees } = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const seed = await vite.ssrLoadModule('/src/finance/commission/seed.ts');
  const v = seed.sampleComm().settings.rpView;
  const L = (o) => ({ type: 'Course commission', status: 'Expected', year: 1, period: 1, key: 'GSP-1|rp|m:p1', ...o });
  const S = (o) => rpSees(v, L(o), []);
  ok('yearly: year 1’s line is shown', S({ key: 'GSP-1|rp|m:p1', year: 1, period: 1 }));
  ok('yearly: year 2’s line is not', !S({ key: 'GSP-1|rp|m:p2', year: 2, period: 2 }));
  ok('per semester: both of year 1’s lines are shown', S({ key: 'GSP-1|rp|m:p1', year: 1, period: 1 }) && S({ key: 'GSP-1|rp|m:p2', year: 1, period: 2 }));
  ok('per semester: year 2’s first semester is not', !S({ key: 'GSP-1|rp|m:p3', year: 2, period: 3 }));
  ok('per unit (credits): only the first line', S({ key: 'GSP-1|rp|m:u1', year: 1, period: 1 }) && !S({ key: 'GSP-1|rp|m:u2', year: 1, period: 2 }));
  ok('per fee payment: only the first line', S({ key: 'GSP-1|rp|m:f1', year: 1, period: 1 }) && !S({ key: 'GSP-1|rp|m:f2', year: 1, period: 2 }));
  for (const type of ['Additional commission', 'Bonus', 'Promotion', 'Tier top-up']) ok(`${type}: hidden until asked for`, !S({ type, key: 'GSP-1|rp|nt:x' }));
  ok('a bonus asked for is shown', S({ type: 'Bonus', key: 'GSP-1|rp|nt:x', status: 'Invoice pending', requested: '2026-12-01' }));
  ok('a later year asked for is shown', S({ key: 'GSP-1|rp|m:p3', year: 2, period: 3, status: 'Invoice pending', requested: '2026-12-01' }));
  ok('paid lines stay shown', S({ type: 'Bonus', key: 'GSP-1|rp|nt:x', status: 'Paid' }));
  ok('a year-1 line not payable isn’t shown until asked for', !S({ status: 'Not payable' }));
  // in the seeded world: every line an RP sees before it's asked for is year-1 course commission
  const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const ctx = store.ctxOf('2026-12-08');
  const res = engine.compute(engine.settleAll(seed.sampleComm(), ctx), ctx);
  // Jovial, 17 Dec (V17): a recovery is shown from the day it's made, so it isn't one of the lines held back before a request
  ok('seeded: a recovery To recover is shown to the RP (V17)', res.txs.filter((t) => t.side === 'rp' && t.type === 'Recovery').every((t) => t.rpSees === true));
  const early = res.txs.filter((t) => t.side === 'rp' && t.type !== 'Recovery' && t.rpSees && !t.requested && !['Invoice pending', 'Re-upload invoice', 'Invoice in review', 'Approved', 'Overdue to pay', 'Paid', 'Recovered'].includes(t.status));
  // Jovial, 18 Dec: a % of tuition notice replaces the agreement, so its line (tp:) shows in year 1 as the commission does
  const tp = (t) => (t.key ?? '').split('|')[2]?.startsWith('tp:');
  ok('seeded: what an RP sees before it’s asked for is year-1 course commission only (or a % of tuition notice in its place)', early.length > 0 && early.every((t) => (t.type === 'Course commission' || tp(t)) && (t.year ?? 1) <= 1), early.filter((t) => (t.type !== 'Course commission' && !tp(t)) || (t.year ?? 1) > 1).map((t) => `${t.id} ${t.type} y${t.year}`).slice(0, 5).join(', '));
} finally { await vite.close(); }
console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
