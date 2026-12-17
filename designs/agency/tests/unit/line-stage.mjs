// Stage + Status for commission lines (Jovial, 17 Dec): every pick the pop-up offers puts the line at that status by
// writing records only (the engine works the status out; nothing sets it by hand), and the stages are the model's.
//   cd designs/agency && node tests/unit/line-stage.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; if (!cond || process.env.V) console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const seed = await vite.ssrLoadModule('/src/finance/commission/seed.ts');
  const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const st = await vite.ssrLoadModule('/src/finance/commission/stage.ts');
  const model = await vite.ssrLoadModule('/src/finance/commission/model.ts');
  const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
  const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
  const ctx = store.ctxOf();
  const extra = store.enrolmentsOf(appsMod.sampleApplications(), studentsMod.sampleStudents(''));
  const run = (s) => { const k = engine.settleAll(s, ctx, extra); return { s: k, res: engine.compute(k, ctx, extra) }; };
  const base = run(seed.sampleComm());
  const w = { by: 'Test', today: ctx.today, at: 1_900_000_000_000 };
  // stages: the model's groups, numbered, with the side's statuses
  const uniSt = st.stagesOf({ side: 'uni', type: 'Course commission' });
  ok('uni stages are the groups', uniSt.map((x) => x.label).join() === model.GROUPS.map((g) => g.label).join());
  ok('every uni status is offered', model.UNI_STATUSES.every((s) => uniSt.some((g) => g.items.some((i) => i.status === s))));
  const rpSt = st.stagesOf({ side: 'rp', type: 'Course commission' });
  ok('every RP status is offered', model.RP_STATUSES.every((s) => rpSt.some((g) => g.items.some((i) => i.status === s))));
  // sample lines: a few of each side, MP included
  const pick = (f, n) => base.res.txs.filter(f).slice(0, n);
  const lines = [
    ...pick((t) => t.side === 'uni' && t.type === 'Course commission' && !t.forecast, 4),
    ...pick((t) => t.side === 'rp' && !t.mp && t.type === 'Course commission' && !t.forecast && t.matches, 4),
    ...pick((t) => t.side === 'rp' && t.mp && t.type === 'Course commission' && !t.forecast && t.matches, 2),
  ];
  const reached = {};
  for (const t of lines) {
    for (const g of st.stagesOf(t)) for (const it of g.items) {
      const p = st.planMove(base.s, t, it, base.res, run, w);
      const r = p && run(p.s);
      const got = p && st.landed(r.res, p.show, it);
      (reached[`${t.side}${t.mp ? '-mp' : ''}:${it.label}`] ??= []).push(got ? 1 : 0);
      if (got) {
        // never by a status set by hand
        ok(`${t.id} → ${it.label}: no status set by hand`, !r.s.overrides.some((o) => o.status && !base.s.overrides.includes(o)));
        ok(`${t.id} → ${it.label}: the shown line has no statusWhy`, !r.res.byId.get(p.show).statusWhy);
      }
    }
  }
  const must = ['uni:Invoiced', 'uni:Overdue', 'uni:Held', 'uni:Paid', 'uni:Not payable', 'uni:Paid · Credit note', 'uni:Paid · Clawback', 'rp:Waiting for university', 'rp:Ready to request', 'rp:Invoice requested', 'rp:Invoice in review', 'rp:Approved', 'rp:Overdue to pay', 'rp:On hold', 'rp:Sent back', 'rp:Paid', 'rp:To recover', 'rp:Recovered', 'rp:Not payable', 'rp-mp:Paid', 'rp-mp:Approved'];
  must.forEach((k) => ok(`reached ${k}`, reached[k]?.every((x) => x), JSON.stringify(reached[k])));
  console.log(Object.entries(reached).map(([k, v]) => `${k} ${v.join('')}`).join('\n'));
} finally {
  await vite.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
