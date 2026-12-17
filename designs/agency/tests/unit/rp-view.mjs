// Suman, 7 Dec (R495–R497): what an RP sees of its commission lines (the fee and its own share of it, never GSP's rate
// with the university or what the university pays GSP), the seeded RP lines at every stage for the RP Admin's own
// agency, and IDs that never move.
//   cd designs/agency && node tests/unit/rp-view.mjs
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
  const parts = await vite.ssrLoadModule('/src/finance/commission/parts.tsx');
  const lines = await vite.ssrLoadModule('/src/finance/commission/lines.ts');
  const rps = await vite.ssrLoadModule('/src/institution/rps.ts');
  const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
  const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
  const ctx = store.ctxOf('2026-12-07');
  const extra = store.enrolmentsOf(appsMod.sampleApplications(), studentsMod.sampleStudents(''));
  const res = engine.compute(engine.settleAll(seed.sampleComm(), ctx, extra), ctx, extra);
  const rpLines = res.txs.filter((t) => t.side === 'rp');
  const uniById = new Map(res.txs.filter((t) => t.side === 'uni').map((t) => [t.id, t]));

  // R495: the fee and the RP's own share of it, never GSP's rate or amount
  const withFee = rpLines.filter((t) => t.fee);
  ok('RP lines carry the fee they were worked out on', withFee.length > 20, `${withFee.length}`);
  const leaks = rpLines.filter((t) => {
    const txt = `${parts.rpFeeText(t)} ${t.rpWhat}`;
    const u = t.matches && uniById.get(t.matches);
    if (!u || !u.fee) return false;
    const gspRate = `${(Math.round((Math.abs(u.amount) / u.fee) * 10000) / 100).toLocaleString('en-GB', { maximumFractionDigits: 2 })}%`;
    const gspAmt = Math.abs(u.amount).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (Math.abs(u.amount) !== Math.abs(t.amount) && txt.includes(gspRate)) || (Math.abs(u.amount) !== Math.abs(t.amount) && txt.includes(gspAmt));
  });
  ok('the RP’s view never shows GSP’s rate or amount from the university', leaks.length === 0, leaks.map((t) => `${t.id}: ${parts.rpFeeText(t)}`).slice(0, 3).join('; '));
  const one = withFee.find((t) => t.type === 'Course commission');
  // Jovial, 3 Dec (decision, R495/R548): the RP sees the fee and its amount, never a % of the fee
  ok('the RP sees the fee its line was worked out on, never a %', !!one && parts.rpFeeText(one).includes('On a tuition fee of') && !parts.rpFeeText(one).includes('%'), one && parts.rpFeeText(one));
  ok('a line with no fee behind it says it’s a fixed amount', parts.rpFeeText({ amount: 100, currency: 'AUD' }).startsWith('A fixed amount'));

  // R496: the RP Admin's own agency has a line at every stage it can see
  const home = rpLines.filter((t) => t.rp === rps.HOME_RP_ID);
  for (const st of ['Expected', 'Waiting for university', 'Ready to request', 'Invoice requested', 'Invoice in review', 'Approved', 'Paid']) ok(`${rps.HOME_RP} has a line ${st}`, home.some((t) => t.status === st));
  const yearAgo = '2025-12-07';
  const paidThisYear = rpLines.filter((t) => t.status === 'Paid' && t.due >= yearAgo);
  ok('GSP → RP lines are paid in the last 12 months (RP COS on Finance › analysis)', new Set(paidThisYear.map((t) => t.rp)).size >= 2, paidThisYear.map((t) => t.rpName).join(', '));
  // IDs never move: the line the browser tests open is still the same line
  ok('T00492176 is still Hertfordshire’s line for GSP-23663', res.byId.get('T00492176')?.key === 'GSP-23663|uni|p1', res.byId.get('T00492176')?.key);
  ok('no ID is given twice', new Set(res.txs.map((t) => t.id)).size === res.txs.length);

  // R497: the other party, the intake and the BDM filter the lines
  const v = (p) => ({ ...lines.blankView(p.side ?? 'uni'), ...p });
  const byRp = lines.filterLines(res.txs, v({ side: 'uni', others: [rps.HOME_RP_ID] }));
  ok('University lines filter by RP', byRp.length > 0 && byRp.every((t) => lines.studentRp(t) === rps.HOME_RP_ID));
  const anyUni = rpLines[0].uni;
  const byUni = lines.filterLines(res.txs, v({ side: 'rp', others: [anyUni] }));
  ok('RP lines filter by university', byUni.length > 0 && byUni.every((t) => t.uni === anyUni));
  const intake = rpLines[0].intake;
  ok('lines filter by intake', lines.filterLines(res.txs, v({ side: 'rp', intakes: [intake] })).every((t) => t.intake === intake));
  const bdmOf = (rp) => (rp === rps.HOME_RP_ID ? 'B' : 'X');
  const byBdm = lines.filterLines(res.txs, v({ side: 'rp', bdms: ['B'] }), undefined, undefined, undefined, bdmOf);
  ok('lines filter by the RP’s BDM', byBdm.length > 0 && byBdm.every((t) => lines.studentRp(t) === rps.HOME_RP_ID));
  ok('every RP with a line is offered in the RP filter', new Set(res.txs.filter((t) => t.side === 'uni').map(lines.otherOf)).size >= new Set(rpLines.filter((t) => !t.mp).map((t) => t.rp)).size - 1);
} catch (e) {
  fail++;
  console.log('FAIL threw', e);
} finally {
  await vite.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
