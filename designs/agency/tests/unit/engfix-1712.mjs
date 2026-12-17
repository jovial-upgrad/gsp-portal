// Jovial, 17 Dec: commission engine decisions and fixes from the test plan (C10, C25, C52/C53, C55, B15, C03, C07, C16,
// C35, C38): whole-month pro-rating, a tier sets year 1's rate only, a notice's share replaces the agreement's, a
// notice saved later leaves kept RP lines alone, Mark paid at 0 when recoveries cover it, and the working's wording.
//   cd designs/agency && node tests/unit/engfix-1712.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const P = await vite.ssrLoadModule('/src/finance/commission/pricing.ts');
const E = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
const M = await vite.ssrLoadModule('/src/finance/commission/model.ts');
const L = await vite.ssrLoadModule('/src/finance/commission/lines.ts');
const seed = await vite.ssrLoadModule('/src/finance/commission/seed.ts');
const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
const rec = await vite.ssrLoadModule('/src/institution/data/records.ts');
let pass = 0, fail = 0;
const ok = (c, m, extra) => (c ? pass++ : (fail++, console.log('FAIL', m, extra ?? '')));
const ctx = store.ctxOf(rec.todayIso());
const extra = store.enrolmentsOf(appsMod.sampleApplications(), studentsMod.sampleStudents(''));
const run = (mut = () => {}) => {
  const st = structuredClone(seed.sampleComm());
  const enr = (app) => st.enrolments.find((e) => e.app === app) || ex.find((e) => e.app === app);
  const ex = structuredClone(extra);
  mut({ st, ex, enr, terms: (u) => st.terms.find((t) => t.uni === u) });
  return E.compute(E.settleAll(st, ctx, ex), ctx, ex).txs;
};
const stepOf = (t, h) => t?.trace?.find((s) => s.h === h)?.t ?? '';

/* 1. pro-rating by whole months */
{
  const T = { payUnit: 'Year', charge: { unit: 'Whole course', n: null }, trigger: 'Census date', triggerWeeks: null, feeBasis: 'Tuition before scholarship' };
  const e = { app: 'x', student: 's', rp: 'r', course: 'c', intake: '', enrolled: '2026-07-01', fees: { tuition: 36480, scholarship: 0, start: '2026-07-01', end: '2028-12-31', census: ['2026-08-14'], confirmed: [], paid: [] } };
  const r = P.periodsOf(T, e, 36, { fallbackWeeks: 4 });
  ok(r.periods.length === 3, `1 Jul 2026 to 31 Dec 2028: 3 yearly periods (${r.periods.length})`);
  ok(r.periods[2]?.fee === 18240, `year 3 is 6 of 12 whole months: 36,480 × 6/12 = 18,240 (was 18,141.94) (${r.periods[2]?.fee})`);
  ok(/whole months/.test(r.periods[2]?.feeWhy ?? '') && !/days/.test(r.periods[2]?.feeWhy ?? ''), 'the working says whole months, not days', r.periods[2]?.feeWhy);
  ok(P.wholeMonths('2026-07-01', '2026-12-31') === 6 && P.wholeMonths('2026-07-01', '2026-12-10') === 5 && P.wholeMonths('2026-07-01', '2026-12-20') === 6, 'whole months: to the nearest month');
  const tx = run(({ terms, enr }) => { const T2 = terms('rmit'); T2.payUnit = 'Year'; T2.charge = { unit: 'Whole course', n: null }; enr('GSP-23666').fees.end = '2028-12-31'; });
  const y3 = tx.filter((t) => t.app === 'GSP-23666' && t.side === 'uni' && t.type === 'Course commission' && t.year === 3)[0];
  ok(y3?.amount === 1824, `GSP-23666 year 3 (course ends 31 Dec 2028): AUD 1,824 (was 1,814.19) (${y3?.amount})`);
}

/* 2. a tier sets year 1's rate only, for every level (GSP-23305 is postgraduate at Coventry, no rate by year) */
{
  const tb = (o) => ({ terms }) => Object.assign(terms('coventry'), { bands: [{ from: 1, to: 1, pct: 15 }, { from: 2, to: null, pct: 17.5 }], countedPer: 'Financial year', ...o });
  const tx = run(tb({ tierRetro: true }));
  const tbs = tx.filter((t) => t.app === 'GSP-23305' && t.side === 'uni' && t.type === 'Tier bonus');
  ok(tbs.length > 0 && tbs.every((t) => (t.year ?? 1) === 1), `GSP-23305: Tier bonus lines on year 1 only (${tbs.map((t) => `y${t.year}`).join()})`);
  const y2 = tx.find((t) => t.app === 'GSP-23305' && t.side === 'uni' && t.type === 'Course commission' && t.year === 2);
  ok(/sets year 1’s rate only; year 2 pays the rate by level/.test(stepOf(y2, 'Tier')), 'year 2 says it keeps the rate by level', stepOf(y2, 'Tier'));
  ok(tbs.every((t) => /GSP’s alone: the RP doesn’t share it/.test(stepOf(t, 'Tier bonus'))), 'the Tier bonus working says it’s GSP’s alone');
  const ug = tx.filter((t) => t.app === 'GSP-23510' && t.side === 'uni' && t.type === 'Tier bonus');
  ok(ug.length > 0 && ug.every((t) => (t.year ?? 1) === 1), 'GSP-23510 (undergraduate, rates by year): year 1 only still');
}

/* 3. a notice's share replaces the agreement's */
{
  const tx = run();
  const t35 = tx.find((t) => t.id === 'T00492035');
  ok(t35 && t35.amount === 1721.25, `T00492035: 85% of AUD 2,025 = 1,721.25 (was 3,240 at 160%) (${t35?.amount})`);
  ok(/the RP’s share is 85% of GSP’s commission, in place of the agreement’s 75%/.test(stepOf(t35, 'Notice')), 'its working says the notice replaces the agreement’s share', stepOf(t35, 'Notice'));
  const t22 = tx.find((t) => t.id === 'T00492022');
  ok(t22 && t22.amount === 1215, `GSP-23510: the UK UG notice (80%) keeps GBP 1,215 (${t22?.amount})`);
  ok(/in place of the agreement’s/.test(M.benefitText({ benefit: 'Share', share: 85, bands: [] })), 'the notice’s benefit text says it replaces the agreement’s share');
  // share plus amount: the % replaces, the amount is its own line on top
  const tx2 = run(({ st }) => { const n = st.notices.find((x) => x.id === 'nt-uk-ug-box'); n.benefit = 'Share plus amount per enrolment'; n.amount = 100; });
  const rp = tx2.filter((t) => t.app === 'GSP-23510' && t.side === 'rp');
  ok(rp.find((t) => t.id === 'T00492022')?.amount === 1215, 'share plus amount: the % (80%) replaces the 70%');
  ok(rp.some((t) => t.type === 'Bonus' && t.amount === 100), 'share plus amount: the GBP 100 is its own line on top');
}

/* 4. a notice that comes to cover an application later leaves the RP's kept lines alone */
{
  let st = E.settleAll(structuredClone(seed.sampleComm()), ctx, extra);
  st = structuredClone(st);
  const n = st.notices.find((x) => x.id === 'nt-uk-tuition-2027');
  n.starts = '2025-01-01';
  n.updated = { ...n.updated, at: Date.now() + 1000 };
  st = E.settleAll(st, ctx, extra);
  const rp = E.compute(st, ctx, extra).txs.filter((t) => t.app === 'GSP-23305' && t.side === 'rp');
  const t15 = rp.find((t) => t.id === 'T00492015'), t19 = rp.find((t) => t.id === 'T00492019');
  ok(t15?.status === 'Paid' && t15.amount === 918.75, `T00492015 stays Paid at GBP 918.75 (${t15?.status} ${t15?.amount})`);
  ok(t19?.status === 'Invoice requested' && t19.amount === 918.75, `T00492019 stays Invoice requested at GBP 918.75 (${t19?.status} ${t19?.amount})`);
  ok(!rp.some((t) => t.type === 'Adjustment' && ['T00492015', 'T00492019'].includes(t.adjusts)), 'no Adjustment takes the kept lines back', rp.filter((t) => t.type === 'Adjustment').map((t) => t.what).join(' | '));
  // Jovial, 17 Dec: the notice pays only the difference for the kept line's study period: 1,750 − 918.75
  const tp = rp.find((t) => t.type === 'Bonus' && t.notice === 'nt-uk-tuition-2027');
  ok(tp?.amount === 831.25, `the notice adds GBP 831.25, the difference (was 1,750 on top) (${tp?.amount})`);
  ok(/pays GBP 1,750 in place of the agreement’s GBP 918.75 already paid \(T00492015\): the difference, GBP 831.25/.test(stepOf(tp, 'The difference')), 'its working says it pays the difference', stepOf(tp, 'The difference'));
  ok(!rp.some((t) => t.type === 'Course commission' && !t.frozen), 'the lines not kept yet follow the notice (no agreement share)');
  // Jovial, 17 Dec: only the line the notice pays carries its tag; the kept lines were worked out on the agreement
  ok(!t15?.promo && !t19?.promo && /UK tuition offer/.test(tp?.promo ?? ''), `the notice's tag is on its own line only (T00492015 ${t15?.promo}, T00492019 ${t19?.promo}, bonus ${tp?.promo})`);
}

/* 4b. Jovial, 17 Dec: a share notice that comes later: one line for the difference, none when it pays less */
{
  const later = (share) => {
    let st = E.settleAll(structuredClone(seed.sampleComm()), ctx, extra);
    st = structuredClone(st);
    const n = st.notices.find((x) => x.id === 'nt-uk-tuition-2027');
    Object.assign(n, { starts: '2025-01-01', benefit: 'Share', share, updated: { ...n.updated, at: Date.now() + 1000 } });
    st = E.settleAll(st, ctx, extra);
    return E.compute(st, ctx, extra).txs.filter((t) => t.app === 'GSP-23305' && t.side === 'rp');
  };
  let rp = later(90);
  const a15 = rp.find((t) => t.type === 'Adjustment' && t.adjusts === 'T00492015');
  ok(rp.find((t) => t.id === 'T00492015')?.amount === 918.75 && a15?.amount === 262.5, `90% notice: T00492015 stays 918.75, one line adds 1,181.25 − 918.75 = 262.50 (${a15?.amount})`);
  ok(/in place of the agreement’s GBP 918.75 already paid \(T00492015\): the difference, GBP 262.50/.test(stepOf(a15, 'The difference')), 'its working says the difference', stepOf(a15, 'The difference'));
  rp = later(60);
  ok(!rp.some((t) => t.type === 'Adjustment' && ['T00492015', 'T00492019'].includes(t.adjusts)), '60% notice (pays less): nothing added, nothing taken back');
}

/* 5. Mark paid at 0 when the recoveries cover the payment */
{
  ok(L.paidAmountOk(0, 0) && !L.paidAmountOk(0, 30) && L.paidAmountOk(30, 30) && !L.paidAmountOk(null, 0), 'Mark paid takes 0 only when nothing is left to pay');
  const off = E.setOff([{ amount: 1310.4, currency: 'AUD', type: 'Course commission' }], [{ id: 'r', amount: -1395, currency: 'AUD', trigger: '2026-12-17' }]);
  ok(off.get('r') === 1310.4 && E.sumBy([{ amount: 1310.4, currency: 'AUD' }, { amount: -off.get('r'), currency: 'AUD' }]).AUD === 0, 'a recovery of 1,395 sets off 1,310.40: AUD 0 to pay');
  const tx = run(({ st }) => { st.rpPayments.push({ id: 'rpp-x', rp: 'rp-delhi', txs: ['T00492053', 'T00492202'], date: '2026-12-17', by: 'Test', at: Date.now(), recovered: { T00492202: 280 }, paid: { currency: 'GBP', amount: 0 } }); });
  ok(tx.find((t) => t.id === 'T00492053')?.status === 'Paid', 'a payment of 0 with a recovery set off marks the line Paid', tx.find((t) => t.id === 'T00492053')?.status);
}

/* 6. the working's wording */
{
  let tx = run(({ terms, enr }) => { terms('rmit').feeBasis = 'Tuition after scholarship'; Object.assign(enr('GSP-23666').fees, { scholarship: 2000, material: 480 }); });
  const net = tx.find((t) => t.id === 'T00492200');
  ok(/less the scholarship 2,000 and the material fee 480, ÷ 2 = AUD 17,000/.test(stepOf(net, 'Amount')), 'Net tuition’s sum names the material fee', stepOf(net, 'Amount'));
  tx = run(({ terms }) => { terms('rmit').promos = [{ id: 'px', name: 'Test promo', amt: null, cond: {}, pct: 3, combine: 'Additional line' }]; });
  const pr = tx.find((t) => t.app === 'GSP-23666' && t.type === 'Promotion');
  ok(pr && !/gets its share/.test(stepOf(pr, 'Promotion')) && /GSP’s alone/.test(stepOf(pr, 'Promotion')), 'a promotion line says it’s GSP’s alone', stepOf(pr, 'Promotion'));
  tx = run(({ terms }) => { terms('coventry').addl = [{ id: 'ax', desc: 'Test addl', when: 'With study period 1', kind: 'Amount', value: 500, paid: 'Same as base commission' }]; });
  const ad = tx.filter((t) => t.app === 'GSP-23510' && t.type === 'Additional commission');
  ok(ad.length > 1 && ad.every((t) => t.amount === 500 && !/split over/.test(stepOf(t, 'Additional commission')) && /in full/.test(stepOf(t, 'Additional commission'))), 'an amount on Same as base is paid in full each time, and says so', stepOf(ad[0], 'Additional commission'));
  tx = run();
  const periods = tx.flatMap((t) => (t.trace ?? []).filter((s) => s.h === 'Period'));
  ok(periods.length > 0 && periods.every((s) => !/ on on /.test(s.t) && !/Due on/.test(s.t) && /Line date: /.test(s.t)), 'no “on on” and no “Due on”: the Period step says Line date', periods.find((s) => / on on |Due on/.test(s.t))?.t);
  const tri = tx.find((t) => t.id === 'T00492241');
  ok(L.periodOf(tri) === 'Year 1, T3', `a trimester line reads Year 1, T3 (${L.periodOf(tri)})`);
  const sem = tx.find((t) => t.id === 'T00492007');
  ok(/^Year \d, S\d$/.test(L.periodOf(sem)), `a semester line still reads Year 1, S1 (${L.periodOf(sem)})`);
}

/* 7. the RP's claim window: only lines not requested by its end go Not payable */
{
  const tx = run(({ st }) => { st.settings.rpClaimMonths = 1; st.agreements.forEach((a) => { a.claimMonths = null; (a.earlier ?? []).forEach((x) => (x.claimMonths = null)); }); });
  const t19 = tx.find((t) => t.id === 'T00492019'), t32 = tx.find((t) => t.id === 'T00492032');
  ok(t19?.status === 'Invoice requested', `T00492019, requested before the window ended, stays Invoice requested (${t19?.status} ${t19?.nopayWhy ?? ''})`);
  ok(t32?.status === 'Not payable' && /not claimed/.test(t32.nopayWhy ?? ''), `T00492032, never requested, is Not payable (${t32?.status})`);
}

/* 8. a university line taken back in full: the RP's and MP's share */
{
  const cb = (tx0, amount) => ({ st }) => { st.clawbacks = [...(st.clawbacks ?? []), { id: 'cbx', tx: tx0, amount, reason: 'Refund', date: rec.todayIso(), by: 'Test', at: Date.now() }]; };
  let tx = run(cb('T00492154', 1860));
  const t151 = tx.find((t) => t.id === 'T00492151');
  ok(t151?.status === 'Not payable' && /took back all of T00492154/.test(t151.nopayWhy ?? ''), `MP T00492151, not paid: Not payable (was Ready to request) (${t151?.status})`);
  ok(!tx.some((t) => t.app === 'GSP-23660' && t.type === 'Recovery' && t.mp), 'no MP recovery for a share never paid (was −AUD 186 To recover)');
  const rc = tx.find((t) => t.app === 'GSP-23660' && t.type === 'Recovery' && !t.mp);
  ok(rc?.status === 'To recover' && rc.amount === -1395, `RP T00492148 was paid: a Recovery of its full share, −AUD 1,395 (${rc?.status} ${rc?.amount})`);
  tx = run(cb('T00492183', 1872));
  const t179 = tx.find((t) => t.id === 'T00492179');
  ok(t179?.status === 'Not payable' && !tx.some((t) => t.app === 'GSP-23664' && t.type === 'Recovery'), `RP T00492179, not paid: Not payable and nothing to recover (${t179?.status})`);
  tx = run(cb('T00492154', 1000));
  ok(tx.find((t) => t.id === 'T00492151')?.status === 'Ready to request', 'a part clawback leaves the unpaid MP line as it was');
}

console.log(`${pass} passed, ${fail} failed`);
await vite.close();
process.exit(fail ? 1 : 0);
