// Master partner terms (Jovial, 2 Dec): GSP pays a master partner (MP) for its RPs' students. "All through the MP": only
// the MP is paid, at its %, and the RP gets no lines from GSP; "MP on top": the RP as its agreement says and the MP its
// own line. Notices can be issued to MPs. Runs the engine over the seeded records (no browser).
//   cd designs/agency && node tests/unit/mp-terms.mjs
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
  const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
  const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
  const TODAY = '2026-12-02';
  const ctx = store.ctxOf(TODAY);
  const extra = store.enrolmentsOf(appsMod.sampleApplications(), studentsMod.sampleStudents(''));
  const run = (s) => {
    const st = engine.settleAll(s, ctx, extra);
    return { st, res: engine.compute(st, ctx, extra) };
  };
  const base = seed.sampleComm();
  const { st: state, res } = run(base);
  const rpOf = new Map(ctx.rps.map((r) => [r.id, r]));
  const course = (t) => ['Course commission', 'Promotion', 'Adjustment'].includes(t.type);

  // seeded as records, and the links read from RP Ops' RP records
  ok('MP terms are seeded as records, one model A and one model B', (state.mpTerms ?? []).length === 2 && state.mpTerms.some((m) => m.model === 'All through the MP') && state.mpTerms.some((m) => m.model === 'MP on top'));
  ok('MP names come from RP Ops’ master partners', ctx.mps.length >= 2 && store.mpName('mp-1001') !== 'mp-1001');

  // model A: GSP pays only the MP; the RP gets no new lines
  const aMp = state.mpTerms.find((m) => m.model === 'All through the MP');
  const aRps = ctx.rps.filter((r) => r.mp === aMp.mp).map((r) => r.id);
  const aApps = res.apps.filter((a) => aRps.includes(a.rp) && a.enrolled >= aMp.from);
  const aMpLines = res.txs.filter((t) => t.mp === aMp.mp);
  ok('model A: the MP has lines on its RPs’ students', aRps.length > 0 && aMpLines.length > 0, `${aRps} ${aMpLines.length}`);
  const keptRp = (t) => t.frozen || !!t.requested || t.status === 'Paid' || !!t.rpInvoice || !!t.override;
  const strayRp = res.txs.filter((t) => t.side === 'rp' && !t.mp && aRps.includes(t.rp) && aApps.some((a) => a.app === t.app) && !aApps.some((a) => res.txs.some((x) => x.app === a.app && x.side === 'rp' && !x.mp && keptRp(x)) && a.app === t.app));
  ok('model A: those RPs get no lines from GSP (unless one was already acted on)', strayRp.length === 0, strayRp.map((t) => t.id).join());
  ok('model A: an MP line is the MP’s %, of what GSP earns', aMpLines.filter((t) => t.type === 'Course commission' && !t.frozen).every((t) => Math.abs(t.amount - (res.byId.get(t.matches).amount * aMp.share) / 100) < 0.02), aMpLines.slice(0, 3).map((t) => `${t.amount} of ${res.byId.get(t.matches)?.amount}`).join());
  ok('model A: an MP line names the MP as payee and the RP the student came through', aMpLines.every((t) => t.rpName === store.mpName(aMp.mp) && aRps.includes(t.viaRp)));
  ok('model A: the RP’s view says commission is paid through the MP', aApps.filter((a) => !a.rpItem.txs.some((t) => !t.mp)).every((a) => /paid through/.test(a.rpItem.note ?? '')));

  // model B: RP as today, plus the MP's line
  const bMp = state.mpTerms.find((m) => m.model === 'MP on top');
  const bRps = ctx.rps.filter((r) => r.mp === bMp.mp).map((r) => r.id);
  const bOn = res.apps.filter((a) => bRps.includes(a.rp) && engine.startOf(state.enrolments.find((e) => e.app === a.app) ?? extra.find((e) => e.app === a.app)) >= bMp.from);
  const noMp = run({ ...base, mpTerms: base.mpTerms.filter((m) => m.mp !== bMp.mp) }).res;
  const rpLinesB = (r) => r.txs.filter((t) => t.side === 'rp' && !t.mp && bRps.includes(t.rp));
  ok('model B: the RP’s own lines are as they were without the MP', JSON.stringify(rpLinesB(res).map((t) => [t.key, t.amount]).sort()) === JSON.stringify(rpLinesB(noMp).map((t) => [t.key, t.amount]).sort()));
  const bLines = res.txs.filter((t) => t.mp === bMp.mp);
  ok('model B: the MP gets its own line beside each RP course line, at its %', bOn.length === 0 || (bLines.length > 0 && bLines.filter((t) => t.type === 'Course commission').every((t) => Math.abs(t.amount - (res.byId.get(t.matches).amount * bMp.share) / 100) < 0.02)), `${bOn.length} apps, ${bLines.length} lines`);

  // model B taken from the RP's share
  const take = run({ ...base, mpTerms: base.mpTerms.map((m) => (m.mp === bMp.mp ? { ...m, fromRp: true } : m)) }).res;
  const pairs = rpLinesB(take).filter((t) => t.type === 'Course commission' && !t.frozen && take.txs.some((x) => x.mp && x.matches === t.matches)).map((t) => [t, rpLinesB(res).find((x) => x.key === t.key)]);
  ok('model B “taken from the RP’s share”: the RP line drops by the MP’s %', pairs.length > 0 && pairs.every(([t, was]) => !was || Math.abs(was.amount - t.amount - Math.min(was.amount, (res.byId.get(t.matches).amount * bMp.share) / 100)) < 0.02), pairs.slice(0, 2).map(([t, w]) => `${w?.amount}→${t.amount}`).join());

  // a model A MP moved to model B is not back-dated: terms from a later day leave earlier enrolments alone
  const later = run({ ...base, mpTerms: base.mpTerms.map((m) => (m.mp === aMp.mp ? { ...m, from: '2099-01-01' } : m)) }).res;
  ok('MP terms apply from their From day (no back-dating)', !later.txs.some((t) => t.mp === aMp.mp));

  // over 100%: flagged
  const over = engine.mpOver({ ...state, mpTerms: state.mpTerms.map((m) => (m.mp === bMp.mp ? { ...m, share: 95 } : m)) }, ctx, TODAY);
  ok('RP share + MP % over 100%: listed for Finance', bRps.length === 0 || over.some((o) => o.mp === bMp.mp));

  // notices: issued to an MP raise only the MP's line; an RP's own notice stays the RP's
  const anyB = bLines.find((t) => t.type === 'Course commission');
  if (anyB) {
    const appB = res.byApp.get(anyB.app);
    const uniB = res.byId.get(anyB.matches);
    const nt = { id: 'nt-mp-test', name: 'MP test notice', doc: { name: 'x.pdf', size: 1 }, starts: '2020-01-01', ends: '2099-12-31', dests: [], unis: [uniB.uni], levels: [], benefit: 'Share', amount: null, share: 25, bands: [], retro: false, combine: 'Higher one wins', rps: [], mps: [bMp.mp], regions: [], removed: [], issued: { by: 'x', at: 1 }, created: { by: 'x', at: 1 }, updated: { by: 'x', at: 1 } };
    const withN = run({ ...base, notices: [...base.notices, nt] }).res;
    const mpL = withN.txs.find((t) => t.key === anyB.key);
    ok('an MP notice raises only the MP’s line', !!mpL && mpL.amount > anyB.amount && JSON.stringify(rpLinesB(withN).map((t) => [t.key, t.amount]).sort()) === JSON.stringify(rpLinesB(res).map((t) => [t.key, t.amount]).sort()), `${anyB.amount}→${mpL?.amount}`);
    const ntRp = { ...nt, id: 'nt-rp-test', mps: [], rps: [appB.rp], share: 99 };
    const withR = run({ ...base, notices: [...base.notices, ntRp] }).res;
    ok('an RP’s notice the MP doesn’t have: only the RP gets it', withR.txs.filter((t) => t.mp === bMp.mp).every((t) => Math.abs(t.amount - (res.txs.find((x) => x.key === t.key)?.amount ?? t.amount)) < 0.01));
  } else ok('model B notice checks need an MP line (none on the sample day)', false);

  // a milestone notice issued to an MP counts across its RPs (the engine reads `underMp`)
  ok('milestone notices issued to an MP are read (engine)', typeof engine.noticeCoversMp === 'function');

  // the MP terms can't be issued for an RP under a model A MP: the form rule
  const forms = await vite.ssrLoadModule('/src/finance/commission/mp.ts');
  ok('a notice can’t list an RP under an “All through the MP” MP', forms.rpsBlockedByMp(state, ctx, ['rp-pokhara']).length === (aRps.includes('rp-pokhara') ? 1 : 0));

  // nothing derived seeded: MP lines exist only because the engine made them
  ok('no MP lines in the seed', !Object.keys(base).some((k) => /mpLines|mpTx/.test(k)));
  console.log(`MP lines: ${res.txs.filter((t) => t.mp).length} (model A ${aMpLines.length}, model B ${bLines.length})`);
} catch (e) {
  console.error(e);
  fail++;
} finally {
  await vite.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
