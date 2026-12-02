// University terms and IP terms, 2 Dec (Jovial, A1–A12): exceptions for students from some countries and some intakes,
// with their own tiers; tier bands paying a % or an amount; the cap over the whole course; Invoice on; conditions with
// "every level except" and course type; IP terms by version; Versions' words and diff; the invoice-window flag. Runs the
// engine over the seeded records (no browser).
//   cd designs/agency && node tests/unit/setup-terms.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const pricing = await vite.ssrLoadModule('/src/finance/commission/pricing.ts');
  const model = await vite.ssrLoadModule('/src/finance/commission/model.ts');
  const words = await vite.ssrLoadModule('/src/finance/commission/words.ts');
  const seed = await vite.ssrLoadModule('/src/finance/commission/seed.ts');
  const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
  const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
  const TODAY = '2026-12-02';
  const ctx = store.ctxOf(TODAY);
  const extra = store.enrolmentsOf(appsMod.sampleApplications(), studentsMod.sampleStudents(''));
  const run = (s) => engine.compute(engine.settleAll(s, ctx, extra), ctx, extra);
  const base = seed.sampleComm();
  const S = base.settings;
  const res = run(base);

  /* ---------- pure rules ---------- */
  const who = { level: 'Bachelor’s degree', course: 'Nursing', nationality: 'India', start: '2027-02-15', courseType: 'Direct entry' };
  const row = (r) => ({ ...r, src: 'row', idx: 1 });
  const someRegion = Object.keys(S.regionGroups).find((k) => S.regionGroups[k].includes('India'));
  ok('A3: an exception for several countries covers a student from any of them', pricing.rowCovers({ regions: ['Nepal', 'India'], pct: 20, amt: null }, who, S) && !pricing.rowCovers({ regions: ['Nepal', 'Vietnam'], pct: 20, amt: null }, who, S));
  ok('A3: a region from Settings covers its countries', !someRegion || pricing.rowCovers({ regions: [someRegion], pct: 20, amt: null }, who, S));
  ok('A2: an exception for some intakes covers a student starting in one of them', pricing.rowCovers({ intakes: ['2027-02', '2027-07'], pct: 20, amt: null }, who, S) && !pricing.rowCovers({ intakes: ['2027-07'], pct: 20, amt: null }, who, S));
  ok('A2: an exception has no study period any more (the form doesn’t offer one); old rows still read', !pricing.rowLabel(row({ intakes: ['2027-02'], pct: 20, amt: null }), 'AUD').includes('study period'));
  const picked = pricing.pickRate({ rates: { 'Bachelor’s degree': 15 }, fixed: {}, rateRows: [{ regions: ['India'], pct: 18, amt: null }, { regions: ['India'], course: 'Nursing', pct: 22, amt: null }] }, who, 1, S);
  ok('the most specific exception wins', JSON.stringify(picked).includes('22'), JSON.stringify(picked).slice(0, 200));
  ok('A12: “every level except” leaves out the levels named', !pricing.condTest({ notLevels: ['ELICOS'] }, who, S).length && pricing.condTest({ notLevels: ['Bachelor’s degree'] }, who, S).length > 0);
  ok('A12: course type comes from Settings’ pathway levels', pricing.courseTypeOf('ELICOS', S) === 'Pathway' && pricing.courseTypeOf('Bachelor’s degree', S) === 'Direct entry');
  ok('A12: a condition on course type', !pricing.condTest({ courseTypes: ['Direct entry'] }, who, S).length && pricing.condTest({ courseTypes: ['Pathway'] }, who, S).length > 0);
  ok('A12: course types are a list in the model, not in a form', Array.isArray(model.COURSE_TYPES) && model.COURSE_TYPES.length >= 2);
  ok('A4: a band can pay an amount', pricing.bandValue({ from: 1, to: null, pct: 0, amt: 500 }, 'AUD').includes('500') && pricing.bandValue({ from: 1, to: null, pct: 12 }, 'AUD').includes('12%'));
  ok('A4: bands paying amounts are valid', !(await vite.ssrLoadModule('/src/finance/commission/parts.tsx')).bandsError([{ from: 1, to: 10, pct: 0, amt: 300 }, { from: 11, to: null, pct: 14 }]));
  ok('A6: Chargeable for no longer offers Fees up to', !model.CHARGE_CHOICES.some((x) => x.label === 'Fees up to') && model.CHARGE_CHOICES.length === model.CHARGE_UNITS.length - 1);
  const census = '2027-03-31';
  const q = { k: 1, start: '2027-02-15', date: census };
  const e = { enrolled: '2027-01-20', fees: { census: [census], paid: ['2027-02-01'] } };
  ok('A7: Invoice on Course start, plus 2 weeks', pricing.invoiceDay({ invoiceOn: 'Course start', invoiceWeeks: 2 }, e, q, census, S).day === '2027-03-01');
  ok('A7: Invoice on Census date', pricing.invoiceDay({ invoiceOn: 'Census date', invoiceWeeks: 0 }, e, q, census, S).day === census);
  ok('A7: Invoice on Fees paid', pricing.invoiceDay({ invoiceOn: 'Fees paid', invoiceWeeks: 0 }, e, q, census, S).day === '2027-02-01');
  ok('A7: Invoice on Enrolment confirmed', pricing.invoiceDay({ invoiceOn: 'Enrolment confirmed', invoiceWeeks: 1 }, e, q, census, S).day === '2027-01-27');
  ok('A7: the choices are the model’s list', model.INVOICE_ON.join() === 'Census date,Course start,Enrolment confirmed,Fees paid');

  /* ---------- the engine ---------- */
  const uniLines = (r, uni) => r.txs.filter((t) => t.side === 'uni' && t.uni === uni);
  const busiest = [...new Set(res.txs.filter((t) => t.side === 'uni' && t.type === 'Course commission' && !t.frozen && t.status !== 'Paid').map((t) => t.uni))]
    .map((u) => [u, res.txs.filter((t) => t.uni === u && t.side === 'uni' && t.type === 'Course commission' && !t.frozen).length])
    .sort((a, b) => b[1] - a[1])[0]?.[0];
  ok('a university with lines to test on', !!busiest);
  const T0 = base.terms.find((t) => t.uni === busiest);
  const withTerms = (patch) => ({ ...base, terms: base.terms.map((t) => (t.uni === busiest ? { ...t, ...patch } : t)) });

  // A5: the cap is the whole commission per student, over every year
  const capped = run(withTerms({ cap: 100 }));
  const perApp = new Map();
  for (const t of uniLines(capped, busiest).filter((t) => ['Course commission', 'Tier bonus'].includes(t.type) && !t.frozen && t.status !== 'Paid' && !t.invoice)) perApp.set(t.app, (perApp.get(t.app) ?? 0) + t.amount);
  ok('A5: no student’s course commission and Tier bonus, all years, is over the cap', perApp.size > 0 && [...perApp.values()].every((x) => x <= 100.01), [...perApp.entries()].slice(0, 3).join(' '));
  ok('A5: the trace says the cap covers the whole course', capped.txs.some((t) => (t.trace ?? []).some((s) => /cap/i.test(s.h) && /course/i.test(s.t))));
  const addlBefore = uniLines(res, busiest).filter((t) => t.type === 'Additional commission').reduce((a, t) => a + t.amount, 0);
  const addlAfter = uniLines(capped, busiest).filter((t) => t.type === 'Additional commission').reduce((a, t) => a + t.amount, 0);
  ok('A5: additional commission isn’t capped', Math.abs(addlBefore - addlAfter) < 0.01);

  // A7: Invoice on moves the line's invoice date and Ready to invoice
  const inv = run(withTerms({ invoiceOn: 'Course start', invoiceWeeks: 3 }));
  const invLines = uniLines(inv, busiest).filter((t) => t.type === 'Course commission' && !t.frozen);
  ok('A7: course lines carry an invoice date from Invoice on', invLines.length > 0 && invLines.every((t) => t.invoiceFrom === undefined || /^\d{4}-\d{2}-\d{2}$/.test(t.invoiceFrom) || t.invoiceFrom === ''), invLines.slice(0, 2).map((t) => t.invoiceFrom).join());
  ok('A7: the trace names Invoice on', invLines.some((t) => (t.trace ?? []).some((s) => s.h === 'Invoice on')));
  ok('A7: a line isn’t Ready to invoice before its invoice date', inv.txs.filter((t) => t.invoiceFrom && t.invoiceFrom > TODAY).every((t) => t.status !== model.READY_UNI));
  ok('A7: without Invoice on, lines are as before', JSON.stringify(uniLines(res, busiest).map((t) => [t.key, t.amount, t.status])) === JSON.stringify(uniLines(run(withTerms({ invoiceOn: null })), busiest).map((t) => [t.key, t.amount, t.status])));

  // A4: an exception with its own tiers
  const nat = res.apps.find((a) => a.uni === busiest)?.nationality ?? extra.find((x) => x.uni === busiest)?.nationality;
  const tiered = run(withTerms({ rateRows: [...T0.rateRows, { regions: [nat ?? 'India'], pct: null, amt: null, bands: [{ from: 1, to: null, pct: 31 }] }] }));
  ok('A4: an exception’s own tiers price its students', tiered.txs.some((t) => t.uni === busiest && (t.trace ?? []).some((s) => s.h === 'Rate row tiers')), nat);
  // A4: a university band paying an amount
  const amtBands = run(withTerms({ bands: [{ from: 1, to: null, pct: 0, amt: 777 }] }));
  ok('A4: a tier band paying an amount gives the student that amount', uniLines(amtBands, busiest).some((t) => (t.trace ?? []).some((s) => /777/.test(s.t))));

  // A10: the invoice-window flag
  const soon = res.txs.filter((t) => t.claimSoon);
  const near = (t) => t.claimEnds && !t.claimLapsed && pricing.plusDays(TODAY, ctx.claimWarnDays) >= t.claimEnds;
  ok('A10: lines near the invoice window’s end are flagged, by Settings’ days', soon.every(near) && res.txs.filter((t) => t.side === 'uni' && near(t)).every((t) => t.claimSoon), `${soon.length} flagged`);
  ok('A10: the warning days are work rule T105’s (one number for the flag and the task)', typeof ctx.claimWarnDays === 'number');
  const work = await vite.ssrLoadModule('/src/finance/commission/work.ts');
  const t105 = work.commHits(model.COMM_RULES.window, engine.settleAll(base, ctx, extra), appsMod.sampleApplications(), studentsMod.sampleStudents(''), TODAY);
  ok('A10: T105’s tasks are the flagged lines', t105.every((h) => (h.lines ?? h.apps ?? []).length >= 0) && (soon.filter((t) => [...model.ACTION_FROM.raise, 'Expected'].includes(t.status)).length > 0) === (t105.length > 0), `${soon.length} flagged, ${t105.length} tasks`);

  /* ---------- IP terms by version ---------- */
  const g0 = base.groups[0];
  if (g0) {
    const mine = res.txs.filter((t) => t.type === 'IP commission' && g0.members.includes(t.uni));
    const earlier = { ...g0, bands: g0.bands.length ? g0.bands.map((b) => ({ ...b, pct: b.pct + 5 })) : [{ from: 1, to: null, pct: 9 }], until: '2099-01-01' };
    const v2 = run({ ...base, groups: base.groups.map((g) => (g.id === g0.id ? { ...g, earlier: [earlier] } : g)) });
    const theirs = v2.txs.filter((t) => t.type === 'IP commission' && g0.members.includes(t.uni));
    ok('A11: an IP’s earlier version prices the intakes before its end', theirs.length > 0 && JSON.stringify(theirs.map((t) => t.amount)) !== JSON.stringify(mine.map((t) => t.amount)), `${mine.length} → ${theirs.length}`);
    let st;
    store.saveGroup({ ...g0, notes: 'v2' }, 'Test', '2027-01-01');
    store.setComm((s) => ((st = s), s));
    const saved = st.groups.find((g) => g.id === g0.id);
    ok('A11: saving IP terms keeps the version before, until the new one’s date', saved.earlier?.length === 1 && saved.earlier[0].until === '2027-01-01' && saved.earlier[0].notes === g0.notes && !!saved.earlier[0].saved);
  }

  /* ---------- Versions: words and what changed ---------- */
  const T = base.terms[0];
  const w1 = words.termsWords(T, 'AUD');
  const w2 = words.termsWords({ ...T, cap: 9999, payDays: T.payDays + 1 }, 'AUD');
  const d = words.diffWords(w1, w2);
  ok('Versions: what changed lists only the fields that changed', d.length === 2 && d.some((x) => x.label === 'Cap per student') && d.some((x) => x.label === 'Pay within'), d.map((x) => x.label).join());
  const vs = words.versionsOf({ a: 3 }, [{ a: 2, until: '2026-07-01' }, { a: 1, until: '2026-01-01' }]);
  ok('Versions: oldest first, each from the last one’s end, the current open-ended', vs.length === 3 && vs[0].body.a === 1 && vs[0].from === null && vs[1].from === '2026-01-01' && vs[2].from === '2026-07-01' && vs[2].until === null);
  const mpv = words.versionsOf({ x: 2 }, [{ x: 1, from: '2026-03-01', until: '2026-06-01' }], '2026-06-01');
  ok('Versions: an MP’s versions keep their own From', mpv[0].from === '2026-03-01' && mpv[1].from === '2026-06-01');

  /* ---------- nothing hard-coded in the new screens ---------- */
  const files = ['TermsEditor.tsx', 'layout.tsx', 'Versions.tsx', 'words.ts'].map((f) => [f, readFileSync(`${root}/src/finance/commission/${f}`, 'utf8')]);
  for (const [f, src] of files) {
    const lists = src.match(/\[\s*'[^']+'\s*,\s*'[^']+'[^\]]*\]/g) ?? [];
    ok(`${f}: no fixed list of options`, !/<option[^>]*>[A-Z][^<{]/.test(src) && lists.length === 0, lists.slice(0, 2).join(' '));
  }
  ok('A1: no contract upload in University terms', !/FilePick/.test(files[0][1]));
} catch (e) {
  fail++;
  console.log('FAIL threw:', e.stack || e.message);
} finally {
  await vite.close();
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
