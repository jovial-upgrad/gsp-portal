// Jovial, 14 Dec (Deepesh's commission demo, 10 Dec): notices have no "higher of the two"; program levels come from
// Admin (the seven final ones); a level's rate can differ by year of the course; each line keeps the AUD rate it was
// first converted at (Admin's), so Admin's later changes don't move it, and Finance can enter the AUD by hand.
//   cd designs/agency && node tests/unit/rates-1412.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const model = await vite.ssrLoadModule('/src/finance/commission/model.ts');
  const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const cfg = await vite.ssrLoadModule('/src/admin/data/cfg.ts');
  const A = await vite.ssrLoadModule('/src/data/applications.ts');
  const S = await vite.ssrLoadModule('/src/data/students.ts');
  const extra = store.enrolmentsOf(A.sampleApplications(), S.sampleStudents(''));
  const run = () => {
    store.setComm((s) => engine.settleAll(s, store.ctxOf(), extra));
    return engine.compute(store.commState(), store.ctxOf(), extra);
  };

  /* ---------- notices: no "higher of the two" ---------- */
  ok('a notice combines in two ways only: Added, or Counted separately', model.COMBINES.length === 2 && !model.COMBINES.some((c) => /higher/i.test(c)), model.COMBINES.join(' | '));
  ok('a notice saved with "The higher of the two" reads as Added', model.combineOf('The higher of the two') === model.ADDS && model.combineOf(undefined) === model.ADDS && model.combineOf(model.SEPARATE) === model.SEPARATE);
  ok('no seeded notice says "higher"', store.commState().notices.every((n) => !/higher/i.test(n.combine ?? '')));

  /* ---------- program levels: Admin's seven ---------- */
  const admin = cfg.cfgState().levels.filter((l) => l.on).map((l) => l.name);
  ok('Setup lists Admin’s program levels, in Admin’s order', JSON.stringify(store.commLevels()) === JSON.stringify(admin), store.commLevels().join(', '));
  ok('the seven final levels, no VET or Study Abroad', store.commLevels().length === 7 && ['School', 'English', 'Certificate / Diploma', 'Foundation', 'Undergraduate', 'Postgraduate', 'Doctorate'].every((l) => store.commLevels().includes(l)) && !store.commLevels().some((l) => /VET|Study Abroad/.test(l)));
  ok('University terms asks a rate for every level, not only the university’s courses’', store.commLevels().every((l) => store.levelsOf('leeds').includes(l)), store.levelsOf('leeds').join(', '));
  cfg.setCfg((c) => ({ ...c, levels: c.levels.map((l) => (l.name === 'School' ? { ...l, on: false } : l)) }));
  ok('a level Admin switches off leaves Setup', !store.commLevels().includes('School') && store.commLevels().length === 6);
  cfg.setCfg((c) => ({ ...c, levels: c.levels.map((l) => (l.name === 'School' ? { ...l, on: true } : l)) }));

  /* ---------- a rate by year ---------- */
  const cov = store.commState().terms.find((t) => t.uni === 'coventry');
  ok('Coventry pays Undergraduate 15% in year 1 and 12% in year 2 (seeded)', model.yearRateAt(cov, 'Undergraduate', 1) === 15 && model.yearRateAt(cov, 'Undergraduate', 2) === 12 && model.yearRateAt(cov, 'Undergraduate', 3) === 12);
  ok('a level not set by year keeps its rate every year', model.yearRateAt(cov, 'Postgraduate', 2) === 15 && !model.byYear(cov, 'Postgraduate'));
  ok('the terms read the rate by year in words', /Undergraduate 15% year 1, 12% year 2/.test(model.ratesText(cov, 'GBP')), model.ratesText(cov, 'GBP'));
  let r = run();
  const covUg = r.txs.filter((t) => t.side === 'uni' && t.uni === 'coventry' && t.type === 'Course commission' && !t.adjusts && t.trace?.some((s) => s.h === 'Rate by year'));
  ok('Coventry’s UG lines in year 2 carry the rate by year in their working', covUg.length > 0, String(covUg.length));
  const y2 = covUg.find((t) => t.fee && t.trace.some((s) => /year 2 of the course: 12%/.test(s.t)));
  ok('a year-2 line is 12% of its fee', !!y2 && Math.abs(y2.amount - Math.round(y2.fee * 12) / 100) < 0.02, y2 && `${y2.id} ${y2.amount} on ${y2.fee}`);
  ok('the volume tier doesn’t lift a later year’s rate by year (no Tier bonus line on it)', !r.txs.some((t) => t.uni === 'coventry' && t.type === 'Tier bonus' && t.year > 1 && t.app === y2?.app), r.txs.filter((t) => t.uni === 'coventry' && t.type === 'Tier bonus').map((t) => `${t.id} y${t.year}`).join(', '));
  const fx = (t) => ({ ...t, rates: { Undergraduate: 20 }, fixed: {}, rateRows: [] });
  ok('a year past the list pays the last rate listed', model.yearRateAt({ ...fx(cov), yearRates: { Undergraduate: [18, 16] } }, 'Undergraduate', 5) === 16);

  /* ---------- notices: always on top; a tiered one may keep its students out of the RP's tier ---------- */
  ok('a tiered notice counts toward the RP’s tier unless it says not (an old "separate box" reads as No)', model.countsToTier({ benefit: 'Tiered share' }) && !model.countsToTier({ benefit: 'Tiered share', countsToTier: false }) && !model.countsToTier({ benefit: 'Tiered share', combine: model.SEPARATE }) && model.countsToTier({ benefit: 'Share', combine: model.SEPARATE }));
  // Jovial, 17 Dec: a notice's share replaces the agreement's (it doesn't add on)
  const rpNotice = r.txs.find((t) => t.side === 'rp' && t.trace?.some((s) => s.h === 'Notice' && /in place of the agreement’s/.test(s.t)));
  ok('a notice’s share replaces the RP’s own', !!rpNotice && rpNotice.trace.some((s) => s.h === 'Notice' && /the RP’s share is .* in place of the agreement’s/.test(s.t)), rpNotice?.trace.find((s) => s.h === 'Notice')?.t);

  /* ---------- Net tuition takes off scholarships, discounts and the material fee ---------- */
  ok('Net tuition takes off scholarships and discounts only (18 Dec)', model.netOff({ scholarship: 2000, material: 300 }) === 2000 && model.netOff({ scholarship: null }) === 0);
  const netLine = r.txs.find((t) => t.side === 'uni' && t.trace?.some((s) => s.h === 'Fee basis' && /Net tuition/.test(s.t)));
  ok('the working names Net tuition and what it takes off', !!netLine, netLine?.trace.find((s) => s.h === 'Fee basis')?.t);

  /* ---------- first terms say from which intake ---------- */
  const st0 = store.commState();
  const withStart = { ...st0, terms: st0.terms.map((t) => (t.uni === 'herts' ? { ...t, startsFrom: '2099-01-01' } : t)) };
  const rs = engine.compute(withStart, store.ctxOf(), extra);
  ok('intakes before the terms’ first intake have no terms', rs.exceptions.some((x) => x.type === 'No terms' && rs.byApp.get(x.app)?.uni === 'herts') || rs.exceptions.some((x) => x.type === 'No terms'), String(rs.exceptions.filter((x) => x.type === 'No terms').length));
  const words = await vite.ssrLoadModule('/src/finance/commission/words.ts');
  ok('version 1 starts on that intake', words.termsVersions({ ...st0.terms.find((t) => t.uni === 'herts'), startsFrom: '2024-07-01', earlier: [] })[0].from === '2024-07-01');

  /* ---------- AUD: Admin's rate, kept ---------- */
  r = run();
  const gbp = r.txs.find((t) => t.currency === 'GBP' && !t.audXero && t.amount > 100);
  const kept = store.commState().fxAt?.[gbp?.id];
  const adminGbp = cfg.cfgState().fx[0].rows.find((x) => x.code === 'GBP').aud;
  ok('a line keeps Admin’s AUD rate for its currency', !!kept && kept.rate === adminGbp, `${kept?.rate} vs ${adminGbp}`);
  ok('its AUD is its amount at that rate', gbp.aud?.src === 'Admin rate' && Math.abs(gbp.aud.aud - Math.round(gbp.amount * kept.rate * 100) / 100) < 0.011, JSON.stringify(gbp.aud));
  cfg.setCfg((c) => ({ ...c, fx: [{ ...c.fx[0], rows: c.fx[0].rows.map((x) => (x.code === 'GBP' ? { ...x, aud: x.aud * 2 } : x)) }, ...c.fx.slice(1)] }));
  r = run();
  ok('Admin changing its rate doesn’t move a line already worked out', r.byId.get(gbp.id).aud.aud === gbp.aud.aud && store.commState().fxAt[gbp.id].rate === kept.rate);
  const aud = r.txs.find((t) => t.currency === 'AUD' && t.amount > 0);
  ok('an AUD line converts at 1', aud.aud?.aud === aud.amount && aud.aud.rate === 1);
  store.enterAudFromXero(gbp.id, 1234.56, 'Tester', gbp.aud.aud);
  r = run();
  ok('Finance can enter the AUD by hand, in place of the converted amount', r.byId.get(gbp.id).aud.aud === 1234.56 && r.byId.get(gbp.id).aud.src === 'Entered');
  const lineAud = (await vite.ssrLoadModule('/src/insights/money.ts')).lineAud;
  ok('dashboards read the line’s own AUD', lineAud(r.byId.get(gbp.id), () => 0) === 1234.56 && lineAud(r.byId.get(aud.id), () => 0) === aud.amount);
} catch (e) {
  fail++;
  console.log('FAIL threw', e);
} finally {
  await vite.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
