// Jovial, 18 Dec: notice conditions (study area, courses, student type, onshore, course length), five benefits (a flat
// share, a tiered share and a % of tuition replace the agreement; a bonus and a milestone are on top), a bonus's amount
// by destination and one bonus per student, a % of tuition's study-area exceptions, exceptions as conditions, and the RP
// seeing a % of tuition line in its first year.
//   cd designs/agency && node tests/unit/notice-conds-1812.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const P = await vite.ssrLoadModule('/src/finance/commission/pricing.ts');
const E = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
const M = await vite.ssrLoadModule('/src/finance/commission/model.ts');
const seed = await vite.ssrLoadModule('/src/finance/commission/seed.ts');
const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
const rec = await vite.ssrLoadModule('/src/institution/data/records.ts');
let pass = 0, fail = 0;
const ok = (c, m, extra) => (c ? pass++ : (fail++, console.log('FAIL', m, extra ?? '')));
const ctx = store.ctxOf(rec.todayIso());
const extra = store.enrolmentsOf(appsMod.sampleApplications(), studentsMod.sampleStudents(''));
const S = { regionGroups: {} };

/* 1. the new conditions */
{
  const w = { level: 'Postgraduate', course: 'MBA', start: '2027-02-01', area: 'Business & Management', studentType: 'Progression', country: 'United Kingdom', dest: 'UK', months: 12 };
  ok(!P.condTest({ areas: ['Business & Management'] }, w, S).length, 'study area matches');
  ok(P.condTest({ areas: ['Law, Public Policy & Security'] }, w, S).length === 1, 'another study area doesn’t');
  ok(!P.condTest({ studentTypes: ['Progression'] }, w, S).length && P.condTest({ studentTypes: ['New'] }, w, S).length === 1, 'student type');
  ok(!P.condTest({ onshore: true }, w, S).length, 'onshore: a student living in the United Kingdom studying in the UK');
  ok(P.condTest({ onshore: true }, { ...w, country: 'Nepal' }, S).length === 1, 'not onshore: living in Nepal');
  ok(!P.condTest({ minMonths: 12 }, w, S).length && P.condTest({ minMonths: 18 }, w, S).length === 1, 'course length');
}
/* 2. an exception's added conditions */
{
  const T = { rates: { Postgraduate: 10 }, rateRows: [{ level: 'Postgraduate', cond: { areas: ['Business & Management'] }, pct: 12, amt: null }] };
  const w = { level: 'Postgraduate', course: 'MBA', start: '2027-02-01', area: 'Business & Management' };
  ok(P.pickRate(T, w, 1, S).best?.pct === 12, 'an exception by study area applies');
  ok(P.pickRate(T, { ...w, area: 'Engineering & Technology' }, 1, S).best?.pct === 10, 'other study areas take the level’s rate');
}
/* 3. benefits */
ok(M.NOTICE_BENEFITS.length === 5 && !M.NOTICE_BENEFITS.includes('Share plus amount per enrolment'), 'five benefits, no share plus amount');
ok(M.REPLACES.Share && M.REPLACES['Tiered share'] && M.REPLACES['% of tuition'] && !M.REPLACES['Bonus per enrolment'] && !M.REPLACES.Milestone, 'shares and % of tuition replace; bonus and milestone on top');
ok(M.benefitLabel('Share') === 'Flat share', '“Share” reads Flat share');
ok(M.bonusAmountIn({ amount: 200, amountByDest: [{ dest: 'Australia', amount: 300 }] }, 'Australia') === 300 && M.bonusAmountIn({ amount: 200, amountByDest: [{ dest: 'Australia', amount: 300 }] }, 'UK') === 200, 'a bonus’s amount by destination');
ok(M.tuitionPctAt({ tuitionPct: null, tuitionByUni: [{ uni: 'u', pct: 20 }], tuitionByArea: [{ uni: 'u', area: 'Law, Public Policy & Security', pct: 15 }] }, 'u', 'Law, Public Policy & Security') === 15, '% of tuition: a study area’s own %');
ok(M.tuitionPctAt({ tuitionPct: null, tuitionByUni: [{ uni: 'u', pct: 20 }], tuitionByArea: [{ uni: 'u', area: 'Law, Public Policy & Security', pct: 15 }] }, 'u', 'Business & Management') === 20, '% of tuition: other areas the university’s %');

/* 4. one bonus per student, on a real enrolment */
const base = structuredClone(seed.sampleComm());
const lines0 = E.compute(E.settleAll(structuredClone(base), ctx, structuredClone(extra)), ctx, structuredClone(extra)).txs;
const anyRp = lines0.find((t) => t.side === 'rp' && t.type === 'Course commission');
const app = anyRp?.app;
const e0 = [...base.enrolments, ...extra].find((e) => e.app === app);
const c0 = e0 && ctx.course(e0.course);
const u0 = c0 && ctx.unis.find((u) => u.id === c0.uni);
ok(!!(e0 && c0 && u0), 'found an enrolment with an RP line', app);
const nt = (id, x) => ({ id, name: id, doc: { name: 'x.pdf', size: 1 }, starts: '2000-01-01', ends: '2100-01-01', dests: [], unis: [], levels: [], benefit: 'Bonus per enrolment', amount: 100, share: null, bands: [], retro: false, rps: [e0.rp], regions: [], removed: [], issued: { by: 'x', at: 1 }, created: { by: 'x', at: 1 }, updated: { by: 'x', at: 1 }, ...x });
const runWith = (notices) => {
  const st = structuredClone(base);
  st.notices = [...st.notices.filter((n) => n.benefit !== 'Bonus per enrolment' && n.benefit !== 'Share plus amount per enrolment'), ...notices];
  const ex = structuredClone(extra);
  return E.compute(E.settleAll(st, ctx, ex), ctx, ex).txs.filter((t) => t.app === app && t.side === 'rp' && t.type === 'Bonus' && /^nt-b/.test(t.notice ?? ''));
};
{
  const b = runWith([nt('nt-b1', { amount: 100, amountByDest: [{ dest: u0.country, amount: 300 }] }), nt('nt-b2', { amount: 250 })]);
  ok(b.length === 1, 'two bonus notices cover the student: one bonus line', b.map((t) => t.notice));
  ok(b[0]?.notice === 'nt-b1' && Math.abs(b[0].amount - 300) < 0.01, 'the higher amount wins: 300 in the destination (its own amount)', b.map((t) => [t.notice, t.amount]));
  ok(/only one bonus is paid/.test(b[0]?.trace?.map((s) => s.t).join(' ') ?? ''), 'the working says only one bonus is paid');
  const none = runWith([nt('nt-b3', { cond: { areas: ['__none__'] } })]);
  ok(none.length === 0, 'a condition the student doesn’t meet: no bonus');
  const yes = runWith([nt('nt-b4', { cond: { levels: [c0.level], minMonths: 1 } })]);
  ok(yes.length === 1, 'conditions the student meets: the bonus');
}
/* 5. the real notices are seeded, with their conditions */
{
  const ns = seed.sampleNotices();
  const v = ns.find((n) => n.id === 'nt-real-vietnam-bonus'), v2 = ns.find((n) => n.id === 'nt-real-vietnam-bonus-2');
  ok(v && v.amount === 300 && v.dests.includes('Australia') && v2 && v2.amount === 200 && !v2.dests.includes('Australia') && v.cond?.minMonths === 12, 'Vietnam bonus: two notices, AUD 300 in Australia and New Zealand, AUD 200 elsewhere, 12 months or more');
  ok(ns.find((n) => n.id === 'nt-real-onshore')?.cond?.onshore === true, 'Onshore progression: onshore only');
  ok(ns.find((n) => n.id === 'nt-real-nepal-uk')?.tuitionByArea?.length === 1, 'Nepal: a Law exception');
}
/* 6. the RP sees a % of tuition line in its first year, before it's asked for */
{
  const v = { kinds: ['Course commission', 'Tier top-up', 'Additional commission', 'Bonus'], periods: 'First year' };
  ok(E.rpSees(v, { type: 'Bonus', key: 'a|rp|tp:nt-x', year: 1, status: 'Expected' }, []), 'a % of tuition line shows as an estimate');
  ok(!E.rpSees(v, { type: 'Bonus', key: 'a|rp|nt:nt-x', year: 1, status: 'Expected' }, []), 'a bonus waits until it’s asked for');
}
/* 7. a clawback on a % of tuition student: the RP gives back the same share of its % of tuition line */
{
  const all0 = E.compute(E.settleAll(structuredClone(base), ctx, structuredClone(extra)), ctx, structuredClone(extra)).txs;
  const tpl = all0.find((t) => t.side === 'rp' && (t.key ?? '').split('|')[2]?.startsWith('tp:') && t.status !== 'Not payable');
  ok(!!tpl, 'a seeded % of tuition line');
  if (tpl) {
    const y1 = all0.filter((t) => t.app === tpl.app && t.side === 'uni' && t.type === 'Course commission' && (t.year ?? 1) <= 1 && t.amount > 0);
    const sum = y1.reduce((n, t) => n + t.amount, 0);
    const runCb = (cbs) => { const st = structuredClone(base); st.clawbacks = cbs; const ex = structuredClone(extra); return E.compute(E.settleAll(st, ctx, ex), ctx, ex).txs; };
    const half = runCb([{ id: 'cbx', tx: y1[0].id, amount: Math.round(y1[0].amount / 2), date: '2026-12-18', reason: 'test', by: 'x', at: 1 }]);
    const rec = half.find((t) => t.app === tpl.app && t.side === 'rp' && t.type === 'Recovery' && (t.key ?? '').includes('rtp:'));
    const want = -(tpl.amount * Math.round(y1[0].amount / 2)) / sum;
    ok(rec && Math.abs(rec.amount - want) < 1, 'part of year 1 taken back: the same share of the % of tuition line is recovered', [rec?.amount, want]);
    const full = runCb(y1.map((L, i) => ({ id: `cbf${i}`, tx: L.id, amount: L.amount, date: '2026-12-18', reason: 'test', by: 'x', at: 1 })));
    const tp2 = full.find((t) => t.key === tpl.key);
    ok(tp2?.status === 'Not payable' || full.some((t) => t.app === tpl.app && t.type === 'Recovery' && (t.key ?? '').includes('rtp:')), 'all of year 1 taken back: Not payable if unpaid, else recovered', tp2?.status);
  }
}
console.log(`${pass} passed, ${fail} failed`);
await vite.close();
process.exit(fail ? 1 : 0);
