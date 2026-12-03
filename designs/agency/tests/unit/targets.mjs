// Targets v3 (Jovial, 3 Dec night, after the PM / Finance / Leadership debate): three targets (Applications, Enrolments,
// Revenue in AUD at the version's plan rates), every one by intake; drafts that change freely and published versions
// that never do; Allocation (does each level add up to the one above); the enrolment forecast; a BDM's scope.
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => (cond ? pass++ : (fail++, console.log('FAIL', name, more)));
try {
  const data = await vite.ssrLoadModule('/src/insights/data.ts');
  const m = await vite.ssrLoadModule('/src/insights/metrics.ts');
  const t = await vite.ssrLoadModule('/src/insights/targets.ts');
  const d = data.sampleReporting();
  const s = m.sampleInsightSettings();
  const RATES = { GBP: 1.9, NZD: 0.9, CAD: 1.1 };
  const IPS = ['Southbridge Pathways', 'Northgate University Group', 'Campus Connect Global'];
  const names = t.namesFor(d, 'upGrad GSP', IPS);
  const vs = t.sampleTargets(d, 'upGrad GSP', IPS, RATES);
  const today = '2026-12-03';

  /* ---------- three targets ---------- */
  ok('three targets: Applications, Enrolments, Revenue (AUD)', t.TARGET_METRICS.map((x) => x.col).join() === 'Applications,Enrolments,Revenue (AUD)');

  /* ---------- unique students; a deferral chain counts once, in the intake it continues in ---------- */
  const chains = d.apps.filter((a) => a.deferredTo);
  ok('the sample has deferral chains', chains.length > 0, String(chains.length));
  const got = t.countedApps(d.apps, s, 'received');
  ok('Applications: one per student', got.length === new Set(d.apps.map((a) => a.student)).size && new Set(got.map((a) => a.student)).size === got.length);
  const solo = chains.filter((a) => d.apps.filter((x) => x.student === a.student).length === 2);
  ok('a chain counts once, as its copy (the intake it continues in)', solo.length > 0 && solo.every((a) => got.some((x) => x.id === a.deferredTo) && !got.some((x) => x.id === a.id)));
  const enr = t.countedApps(d.apps, s, 'enrolled');
  ok('Enrolments: each student who enrolled, once', enr.length === new Set(m.reached(d.apps, m.msOf(s, 'enrolled')).map((a) => a.student)).size);
  ok('counts are cached per application list', t.countedApps(d.apps, s, 'enrolled') === enr);
  const keys = t.keysOf(d, 'upGrad GSP', [], () => '');
  const months = m.fyMonths(2027, 4);
  const conv = m.stageRates(d.apps, s, new Date('2026-12-03T12:00:00').getTime());
  const ctx = { v: t.latestActive(vs, today), months, period: 'FY27', keys, s, rev: [], conv, rates: RATES, scope: null };
  const co = t.figure(ctx, d.apps, 'Company', 'upGrad GSP', 'received');
  const regions = [...new Set(d.apps.map((a) => a.region))];
  ok('Company = the sum of its sales regions (unique students)', co.actual.length === regions.reduce((n, r) => n + t.figure({ ...ctx, v: undefined }, d.apps, 'Sales region', r, 'received').actual.length, 0));
  ok('actuals count by intake: only the period’s months', co.actual.every((a) => months.includes(a.intake)));

  /* ---------- targets per period ---------- */
  ok('Company FY27 applications = the four quarters', co.target === 110 + 280 + 520 + 700, String(co.target));
  ok('one quarter', t.figure({ ...ctx, months: ['2026-10', '2026-11', '2026-12'] }, d.apps, 'Company', 'upGrad GSP', 'received').target === 520);
  ok('a month inside a quarter target has none (not guessed)', t.figure({ ...ctx, months: ['2026-11'] }, d.apps, 'Company', 'upGrad GSP', 'received').target === null);
  ok('monthly rows sum: Sania JFM = Jan + Feb + Mar', t.targetFor(ctx.v, 'BDM', 'Sania', 'received', ['2027-01', '2027-02', '2027-03']) === 140);
  const h = t.figure(ctx, d.apps, 'BDM', 'Harsh', 'enrolled');
  ok('a quarter target in a year: the actual is the quarter’s', h.target === 1 && h.periods?.join() === "OND '26" && h.months.join() === '2026-10,2026-11,2026-12' && h.actual.every((a) => h.months.includes(a.intake)), JSON.stringify({ t: h.target, p: h.periods }));
  ok('no row: no target (null, shown as “No target”)', t.figure(ctx, d.apps, 'Sales region', 'Africa', 'received').target === null);
  ok('periodOf: the intake filter, else the financial year', t.periodOf(['2027-02'], Date.now(), 4).months.join() === '2027-02' && t.periodOf([], new Date('2026-12-03T12:00:00').getTime(), 4).label === 'FY27');

  /* ---------- the enrolment forecast (v3, in place of the pace) ---------- */
  const jfm = ['2027-01', '2027-02', '2027-03'];
  const fc = t.figure({ ...ctx, months: jfm }, d.apps, 'Company', 'upGrad GSP', 'enrolled');
  const live = new Set(d.apps.filter((a) => m.isLive(a) && jfm.includes(a.intake)).map((a) => a.student));
  ok('enrolments have a forecast: the enrolled plus the live students’ likely share', fc.forecast !== null && fc.forecast > fc.actual.length && fc.forecast <= fc.actual.length + live.size, JSON.stringify({ a: fc.actual.length, f: fc.forecast, live: live.size }));
  ok('applications have no forecast', t.figure(ctx, d.apps, 'Company', 'upGrad GSP', 'received').forecast === null);
  ok('with no conversion rates nothing is added', t.figure({ ...ctx, months: jfm, conv: new Map() }, d.apps, 'Company', 'upGrad GSP', 'enrolled').forecast === fc.actual.length);
  ok('no pace any more', t.paceOf === undefined && t.paceState === undefined);

  /* ---------- revenue (v3): by intake, one figure in AUD at the version's plan rates, booked and expected ---------- */
  const txs = [
    { side: 'uni', amount: 1000, currency: 'AUD', region: 'India', uni: 'u1', uniName: 'Uni One', intake: 'Jul 2026', invoice: 'INV-1', status: 'Paid' },
    { side: 'uni', amount: 500, currency: 'GBP', region: 'India', uni: 'u2', uniName: 'Uni Two', intake: 'Aug 2026', status: 'Expected' },
    { side: 'uni', amount: 300, currency: 'AUD', region: 'Nepal', uni: 'u1', uniName: 'Uni One', intake: 'Sep 2026', invoice: 'INV-2', status: 'Invoiced' },
    { side: 'uni', amount: 70, currency: 'XYZ', region: 'India', uni: 'u1', uniName: 'Uni One', intake: 'Sep 2026', status: 'Expected' },
    { side: 'rp', amount: 700, currency: 'AUD', region: 'India', uni: 'u1', uniName: 'Uni One', intake: 'Jul 2026', status: 'Paid' },
    { side: 'uni', amount: 50, currency: 'AUD', region: 'India', uni: 'u1', uniName: 'Uni One', intake: 'Jul 2026', status: 'Credited' },
    { side: 'uni', amount: 40, currency: 'AUD', region: 'India', uni: 'u1', uniName: 'Uni One', intake: '', status: 'Expected' },
  ];
  const rev = t.revenueLines(txs, (x) => x.status !== 'Credited', (x) => !!x.invoice);
  ok('revenue by intake (course start); RP, credited and undated lines out', rev.map((l) => l.month).join() === '2026-07,2026-08,2026-09,2026-09', rev.map((l) => l.month).join());
  ok('booked = invoiced or paid; the rest expected', rev.map((l) => l.booked).join() === 'true,false,true,false');
  const jas = ['2026-07', '2026-08', '2026-09'];
  const v2 = { id: 'v', name: 'V', kind: 'AOP', status: 'Published', from: '2026-04-01', by: 'x', at: '2026-04-01', rates: { GBP: 2 }, rows: [{ level: 'Company', name: 'upGrad GSP', period: "JAS '26", months: jas, values: { revenue: 3000 } }] };
  const rctx = { ...ctx, v: v2, rev, keys: { ...keys, ip: new Map([['u1', 'IP One']]), dest: new Map([['u1', 'Australia'], ['u2', 'UK']]) } };
  const money = t.revenueFigure(rctx, 'Company', 'upGrad GSP', jas);
  ok('one revenue figure in AUD at the version’s plan rates (GBP 500 × 2 expected)', money.actual === 1300 && money.expected === 1000 && money.target === 3000, JSON.stringify(money));
  ok('a currency with no plan rate is left out and named', money.unrated.join() === 'XYZ');
  ok('no version: this week’s rates (the context’s)', t.revenueFigure({ ...rctx, v: undefined, rates: { GBP: 1.5 } }, 'Company', 'upGrad GSP', jas).expected === 750);
  ok('revenue by IP and destination from the university', t.revenueFigure(rctx, 'IP', 'IP One', jas).actual === 1300 && t.revenueFigure(rctx, 'Destination', 'UK', jas).expected === 1000);
  ok('no revenue per BDM or RP (the lines don’t carry them)', t.revenueFigure(rctx, 'BDM', 'Sania') === null);
  ok('toBase: AUD as is, others at the rate, none without one', t.toBase(5, 'AUD', {}) === 5 && t.toBase(5, 'GBP', { GBP: 2 }) === 10 && t.toBase(5, 'USD', {}) === null);
  ok('ratesFrom: this week’s Currency exchange, AUD left out', JSON.stringify(t.ratesFrom([{ rows: [{ code: 'AUD', aud: 1 }, { code: 'GBP', aud: 1.9 }] }])) === '{"GBP":1.9}');

  /* ---------- reading a file: three targets; RP and IP levels ---------- */
  const rp = d.rps[0];
  const r = t.readTargets(`Level,Name,Period,Enrolments,Revenue (AUD)\nRP,${rp.id},OND 26,3,\nIP,Southbridge Pathways,JFM 27,4,9000\nBDM,Sania,OND 26,2,500\nRP,Nobody,OND 26,1,`, names);
  ok('RP by its ID, IP by name, one revenue column', r.rows[0].row?.name === t.rpLabel(rp) && r.rows[1].row?.values.revenue === 9000 && r.rows[1].row?.values.enrolled === 4);
  ok('revenue for a BDM is refused with the reason', /Revenue isn’t counted per BDM/.test(r.rows[2].error ?? ''));
  ok('an unknown RP is refused', /No RP called/.test(r.rows[3].error ?? ''));
  const old = t.readTargets('Level,Name,Period,Applications,Submitted,Offers,Deposits,Confirmation letter,Enrolments\nCompany,upGrad GSP,OND 26,500,400,300,50,40,25', names);
  ok('an older file: the middle stages are ignored and named', old.retired.join() === 'Submitted,Offers,Deposits,Confirmation letter' && JSON.stringify(old.rows[0].row.values) === '{"received":500,"enrolled":25}', JSON.stringify(old));
  ok('a revenue column per currency is refused: one column, in AUD', /one column, Revenue \(AUD\)/.test(t.readTargets('Level,Name,Period,Revenue (GBP)\nCompany,upGrad GSP,OND 26,1', names).error ?? ''));
  ok('the template: Applications, Enrolments, Revenue (AUD)', t.templateRows(names, 2027, 4, 'Quarter', ['Company'])[0].join() === 'Level,Name,Period,Applications,Enrolments,Revenue (AUD)');

  /* ---------- drafts and published versions (v3) ---------- */
  const st0 = { versions: vs, log: t.sampleTargetLog(vs) };
  const draft = vs.find((v) => v.status === 'Draft');
  ok('the sample has published versions and a draft', vs.filter((v) => v.status === 'Published').length === 3 && draft?.id === 'tv-jfm-draft' && draft.from === '');
  ok('the seeded log: an upload per version and a publish per published one, nothing else', st0.log.length === vs.length + 3 && st0.log.every((l) => vs.some((v) => v.id === l.versionId)) && st0.log.filter((l) => l.what === 'publish').length === 3);
  ok('every version carries its plan rates', vs.every((v) => JSON.stringify(v.rates) === JSON.stringify(RATES)));
  ok('the draft differs from the version it was made from', t.targetFor(draft, 'Company', 'upGrad GSP', 'enrolled', jfm) === 40 && t.targetFor(vs.find((v) => v.id === 'tv-30oct'), 'Company', 'upGrad GSP', 'enrolled', jfm) === 45);
  ok('a draft is never the default and can’t be picked', t.latestActive(vs, today).id === 'tv-30oct' && t.pickedVersion(vs, draft.id, today).id === 'tv-30oct' && !t.published(vs).some((v) => v.id === draft.id));
  ok('a projection is never the default, but can be picked', !t.latestActive(vs, today).projection && t.pickedVersion(vs, 'tv-bd-proj', today).projection === true);
  const r1 = t.saveRow(st0, { versionId: 'tv-30oct', level: 'BDM', name: 'Harsh', period: 'OND 26', values: { enrolled: 2 }, by: 'Ishaan Verma', at: 1 });
  ok('a published version can’t be changed: no new version is made behind your back', /is published/.test(r1.blocked ?? '') && r1.versions === st0.versions && r1.log === st0.log);
  const r2 = t.saveRow(st0, { versionId: draft.id, level: 'BDM', name: 'Harsh', period: 'OND 26', values: { enrolled: 2 }, by: 'Ishaan Verma', at: 2 });
  ok('a draft changes in place, logged old → new', !r2.blocked && r2.versions.length === vs.length && t.targetFor(r2.versions.find((v) => v.id === draft.id), 'BDM', 'Harsh', 'enrolled', ['2026-10', '2026-11', '2026-12']) === 2 && r2.log[0].old === 1 && r2.log[0].new === 2 && /in the draft JFM re-forecast/.test(r2.log[0].text));
  const r3 = t.saveRow(r2, { versionId: draft.id, level: 'BDM', name: 'Harsh', period: 'OND 26', values: { enrolled: null }, by: 'x', at: 3 });
  ok('a cleared value has no target, and is logged', t.targetFor(r3.versions.find((v) => v.id === draft.id), 'BDM', 'Harsh', 'enrolled', ['2026-10', '2026-11', '2026-12']) === null && r3.log[0].new === null);
  ok('no change, no log line', t.saveRow(st0, { versionId: draft.id, level: 'BDM', name: 'Harsh', period: 'OND 26', values: { enrolled: 1 }, by: 'x', at: 4 }).log === st0.log);
  const rr = t.setRates(st0, draft.id, { ...RATES, GBP: 2 }, 'x', 5);
  ok('a draft’s plan rates change, a line per currency', rr.versions.find((v) => v.id === draft.id).rates.GBP === 2 && rr.log.length === st0.log.length + 1 && rr.log[0].what === 'rate' && rr.log[0].old === 1.9 && rr.log[0].new === 2);
  ok('a published version’s plan rates don’t', !!t.setRates(st0, 'tv-aop', { GBP: 3 }, 'x', 6).blocked);
  const pb = t.publish(st0, draft.id, '2026-12-10', 'Jovial Lejo', 7, today);
  const pv = pb.versions.find((v) => v.id === draft.id);
  ok('publish: Published from the day, by whom, logged Draft → Published', pv.status === 'Published' && pv.from === '2026-12-10' && pv.published.by === 'Jovial Lejo' && pb.log[0].what === 'publish' && pb.log[0].old === 'Draft');
  ok('…the default once its day comes, not before', t.latestActive(pb.versions, today).id === 'tv-30oct' && t.latestActive(pb.versions, '2026-12-10').id === draft.id);
  ok('…and then it can’t be changed', !!t.saveRow(pb, { versionId: draft.id, level: 'BDM', name: 'Harsh', period: 'OND 26', values: { enrolled: 4 }, by: 'x', at: 8 }).blocked);
  ok('publish refuses a past day, and an empty draft', !!t.publish(st0, draft.id, '2026-12-01', 'x', 9, today).blocked && !!t.publish({ versions: [...vs, { ...draft, id: 'e', name: 'E', rows: [] }], log: [] }, 'e', today, 'x', 10, today).blocked);
  const rv = t.startRevision(st0, 'tv-30oct', 'Q4 check', 'Ishaan Verma', 11, today);
  ok('Start a revision: a draft with the version’s rows and plan rates, made from it', rv.made.status === 'Draft' && rv.made.base === 'tv-30oct' && rv.made.rows.length === vs.find((v) => v.id === 'tv-30oct').rows.length && rv.log[0].what === 'version');
  ok('…its rows are copies (changing it leaves the published one as it was)', rv.made.rows[0] !== vs.find((v) => v.id === 'tv-30oct').rows[0] && rv.made.rows[0].values !== vs.find((v) => v.id === 'tv-30oct').rows[0].values);
  ok('…a name is needed, and not one in use', !!t.startRevision(st0, 'tv-30oct', ' ', 'x', 12, today).blocked && !!t.startRevision(st0, 'tv-30oct', 'aop fy27', 'x', 13, today).blocked);
  ok('delete: a draft any time; a published one only before it’s in use', t.canDelete(draft, today) && !t.canDelete(vs.find((v) => v.id === 'tv-aop'), today) && t.canDelete(pv, today));
  const pm = t.markProjection(st0, 'tv-aop', true, 'Jovial Lejo', 14);
  ok('ticking Projection marks the version and logs old → new', pm.versions.find((v) => v.id === 'tv-aop').projection === true && pm.log[0].old === 'no' && pm.log[0].new === 'yes');
  ok('ticking what is already ticked changes nothing', t.markProjection(st0, 'tv-bd-proj', true, 'x', 15) === st0);

  /* ---------- allocation: does each level add up to the one above? ---------- */
  const unis = [{ name: 'University of Wollongong', country: 'Australia', ip: 'Southbridge Pathways' }, { name: 'Flinders University', country: 'Australia', ip: 'Northgate University Group' }, { name: 'University of Greenwich', country: 'UK', ip: 'Southbridge Pathways' }];
  const tree = t.treeOf(d, 'upGrad GSP', unis);
  ok('the tree: the company has sales regions and destinations under it', tree('Company', 'upGrad GSP').map((c) => c.level).join() === 'Sales region,Destination');
  ok('a sales region has its Recruitment queue’s people; a BDM their RPs; a destination and an IP their universities', tree('Sales region', 'India')[0].names.includes('Aditya Rao') && tree('BDM', 'Aditya Rao')[0].names.every((x) => d.rps.some((rp2) => t.rpLabel(rp2) === x && rp2.bdm === 'Aditya Rao')) && tree('Destination', 'Australia')[0].names.length === 2 && tree('IP', 'Southbridge Pathways')[0].names.join() === 'University of Wollongong,University of Greenwich');
  const al = t.allocation(t.latestActive(vs, today), tree);
  const one = (lv, n, per, k, below) => al.find((x) => x.level === lv && x.name === n && x.period === per && x.key === k && x.below === below);
  const ond = one('Company', 'upGrad GSP', "OND '26", 'received', 'Sales region');
  ok('Company OND applications: the five regions add up to 405 of 520, 115 not set below', ond && ond.set === 520 && ond.sum === 170 + 100 + 60 + 45 + 30 && ond.gap === 115 && ond.state === 'short' && ond.withTarget === 5 && t.allocWords(ond) === '115 not set below', JSON.stringify(ond));
  const dst = one('Company', 'upGrad GSP', "OND '26", 'enrolled', 'Destination');
  ok('…its enrolments by destination: 24 of 25', dst && dst.sum === 14 + 8 + 2 && dst.gap === 1, JSON.stringify(dst));
  const sania = one('BDM', 'Sania', "OND '26", 'received', 'RP');
  ok('a BDM with some RP targets: the rest is the other RPs’ (Sania’s two RPs, 25 of 100)', sania && sania.sum === 25 && sania.withTarget === 2 && sania.state === 'rest' && t.allocWords(sania) === '75 for the other RPs', JSON.stringify(sania));
  ok('only over and short are gaps', t.ALLOC_GAPS.join() === 'over,short');
  const bare = al.find((x) => x.level === 'BDM' && x.below === 'RP' && x.withTarget === 0);
  ok('a BDM with no RP targets: Nothing set below', bare && bare.state === 'none' && t.allocWords(bare) === 'Nothing set below');
  ok('revenue is checked only where the level below can have it', !al.some((x) => x.key === 'revenue' && !t.REVENUE_LEVELS.includes(x.below)));
  const firstAdds = al.findIndex((x) => x.state === 'adds');
  ok('mismatches first, then the ones that add up', firstAdds === -1 || al.slice(firstAdds).every((x) => x.state === 'adds'));
  const q = ['2026-10', '2026-11', '2026-12'];
  const mine = { id: 'a', name: 'A', kind: 'AOP', status: 'Draft', from: '', by: 'x', at: today, rates: {}, rows: [
    { level: 'Sales region', name: 'India', period: "OND '26", months: q, values: { enrolled: 4 } },
    { level: 'BDM', name: 'Aditya Rao', period: "OND '26", months: q, values: { enrolled: 3 } },
  ] };
  const india = t.allocation(mine, tree).find((x) => x.name === 'India');
  ok('a region whose BDMs add up to less: short by 1', india.sum === 3 && india.gap === 1 && india.state === 'short');
  const other = tree('Sales region', 'India')[0].names.find((x) => x !== 'Aditya Rao');
  const over = t.allocation({ ...mine, rows: [...mine.rows, { level: 'BDM', name: other, period: "OND '26", months: q, values: { enrolled: 2 } }] }, tree).find((x) => x.name === 'India');
  ok('…and one that adds up to more: Over by 1', over.state === 'over' && t.allocWords(over) === 'Over by 1');
  const even = t.allocation({ ...mine, rows: [...mine.rows, { level: 'BDM', name: other, period: "OND '26", months: q, values: { enrolled: 1 } }] }, tree).find((x) => x.name === 'India');
  ok('…and one that adds up: Adds up', even.state === 'adds' && t.allocWords(even) === 'Adds up');

  /* ---------- 3 Dec: month and quarter rows for the same name and target: the quarter row is used ---------- */
  const mq = t.readTargets('Level,Name,Period,Applications,Enrolments\nBDM,Sania,JFM 27,100,10\nBDM,Sania,2027-01,40,3\nBDM,Sania,2027-02,,4\nBDM,Harsh,2027-01,5,1\nBDM,Sania,OND 26,,2\nBDM,Sania,2026-10,30,', names);
  const w = mq.rows.filter((x) => x.warning);
  ok('upload: month rows under a quarter row are listed as ignored', w.length === 2 && w.map((x) => x.line).join() === '3,4', JSON.stringify(w));
  ok('upload: only the overlapping target is ignored', mq.rows.find((x) => x.line === 7).row?.values.received === 30 && !mq.rows.find((x) => x.line === 7).warning);
  const both = { id: 'tv-mq', name: 'MQ', kind: 'Revision', status: 'Published', from: today, by: 'x', at: today, rates: {}, rows: [
    { level: 'BDM', name: 'Sania', period: "JFM '27", months: jfm, values: { enrolled: 10 } },
    { level: 'BDM', name: 'Sania', period: '2027-01', months: ['2027-01'], values: { enrolled: 3 } },
  ] };
  ok('a quarter column uses the quarter row, never quarter + months', t.targetFor(both, 'BDM', 'Sania', 'enrolled', jfm) === 10);
  ok('a dashboard figure over the year counts the quarter row once', t.figure({ ...ctx, v: both }, d.apps, 'BDM', 'Sania', 'enrolled').target === 10);

  /* ---------- 3 Dec: a template per level and period type ---------- */
  for (const lv of t.TARGET_LEVELS) {
    for (const g of t.TEMPLATE_GRAINS) {
      const tp = t.templateRows(names, 2027, 4, g, [lv]);
      const per = g === 'Month' ? 12 : 4;
      ok(`template ${lv}, ${t.grainText(g)}: its names, a row per ${g.toLowerCase()}, revenue ${t.REVENUE_LEVELS.includes(lv) ? 'in AUD' : 'none'}`, tp.length - 1 === names[lv].length * per && tp.slice(1).every((x) => x[0] === lv && names[lv].includes(x[1])) && tp[0].includes('Revenue (AUD)') === t.REVENUE_LEVELS.includes(lv));
    }
  }
  const back2 = t.readTargets(t.templateRows(names, 2027, 4, 'Month', ['BDM']).map((x, i) => (i === 1 ? [...x.slice(0, 3), '5'] : x).join(',')).join('\n'), names);
  ok('a filled template reads back', back2.rows.filter((x) => x.row).length === 1 && !back2.rows.some((x) => x.error));
  ok('a version downloads with the same three columns', t.versionRows(draft)[0].join() === 'Level,Name,Period,Applications,Enrolments,Revenue (AUD)');

  /* ---------- a BDM sees their own and their region's ---------- */
  const sc = t.scopeOf('Aditya Rao', d.users, d.queues, d.regions, d.rps);
  ok('Aditya Rao (India South, under India Recruitment): India', sc && sc.self === 'Aditya Rao' && sc.regions.join() === 'India', JSON.stringify(sc?.regions));
  ok('their own and their region’s targets only', t.inScope(sc, 'BDM', 'Aditya Rao') && t.inScope(sc, 'Sales region', 'India') && !t.inScope(sc, 'BDM', 'Sania') && !t.inScope(sc, 'Company', 'upGrad GSP'));
  const sv = t.scoped(t.latestActive(vs, today), sc);
  ok('a scoped version holds only those rows', sv.rows.length > 0 && sv.rows.every((x) => t.inScope(sc, x.level, x.name)));
  ok('someone outside the Recruitment queues sees every target', t.scopeOf('Ramish', d.users, d.queues, d.regions, d.rps) === null);

  /* ---------- nothing invented: every seeded row names a record ---------- */
  ok('every seeded row names someone the records know', vs.every((v) => v.rows.every((x) => names[x.level].includes(x.name))));
  ok('every seeded target is one of the three, revenue only where it’s counted', vs.every((v) => v.rows.every((x) => Object.keys(x.values).every((k) => t.TARGET_METRICS.some((mm) => mm.key === k) && (!t.isRevenue(k) || t.REVENUE_LEVELS.includes(x.level))))));
} catch (e) {
  fail++;
  console.log('FAIL (threw)', e);
}
await vite.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
