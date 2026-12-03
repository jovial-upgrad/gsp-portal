// Targets v2 (Jovial, 3 Dec): unique students by intake (a deferral once), revenue by invoice month per currency, the
// period and its pace, dated versions (a started version is never rewritten; same-day edits replace), the edit log,
// coverage and a BDM's scope.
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
  const CUR = ['AUD', 'GBP', 'NZD', 'CAD'];
  const IPS = ['Southbridge Pathways', 'Northgate University Group', 'Campus Connect Global'];
  const names = t.namesFor(d, 'upGrad GSP', IPS);
  const vs = t.sampleTargets(d, 'upGrad GSP', IPS, CUR);

  /* ---------- unique students; a deferral chain counts once, in the intake it continues in ---------- */
  const chains = d.apps.filter((a) => a.deferredTo);
  ok('the sample has deferral chains', chains.length > 0, String(chains.length));
  ok('a deferred application closes as Deferred and its copy links back', chains.every((a) => a.end?.kind === 'Deferred' && d.apps.find((x) => x.id === a.deferredTo)?.deferredFrom === a.id));
  const got = t.countedApps(d.apps, s, 'received');
  ok('Applications: one per student', got.length === new Set(d.apps.map((a) => a.student)).size && new Set(got.map((a) => a.student)).size === got.length);
  const solo = chains.filter((a) => d.apps.filter((x) => x.student === a.student).length === 2);
  ok('a chain counts once, as its copy (the intake it continues in)', solo.length > 0 && solo.every((a) => got.some((x) => x.id === a.deferredTo) && !got.some((x) => x.id === a.id)));
  const off = t.countedApps(d.apps, s, 'offer');
  ok('Offers: each student who reached an offer, once', off.length === new Set(m.reached(d.apps, m.msOf(s, 'offer')).map((a) => a.student)).size);
  ok('counts are cached per application list', t.countedApps(d.apps, s, 'offer') === off);
  // the company's actual is the sum of the regions' (each student is placed once)
  const keys = t.keysOf(d, 'upGrad GSP', [], () => '');
  const months = m.fyMonths(2027, 4);
  const ctx = { v: t.latestActive(vs, '2026-12-03'), months, period: 'FY27', pace: 0.5, now: Date.now(), keys, s, rev: [], currencies: CUR, scope: null };
  const co = t.figure(ctx, d.apps, 'Company', 'upGrad GSP', 'received');
  const regions = [...new Set(d.apps.map((a) => a.region))];
  ok('Company = the sum of its sales regions (unique students)', co.actual.length === regions.reduce((n, r) => n + t.figure({ ...ctx, v: undefined }, d.apps, 'Sales region', r, 'received').actual.length, 0));
  ok('actuals count by intake: only the period’s months', co.actual.every((a) => months.includes(a.intake)));

  /* ---------- targets per period ---------- */
  ok('Company FY27 applications = the four quarters', co.target === 110 + 280 + 520 + 700, String(co.target));
  ok('one quarter', t.figure({ ...ctx, months: ['2026-10', '2026-11', '2026-12'] }, d.apps, 'Company', 'upGrad GSP', 'received').target === 520);
  ok('a month inside a quarter target has none (not guessed)', t.figure({ ...ctx, months: ['2026-11'] }, d.apps, 'Company', 'upGrad GSP', 'received').target === null);
  ok('monthly rows sum: Sania JFM = Jan + Feb + Mar', t.targetFor(ctx.v, 'BDM', 'Sania', 'received', ['2027-01', '2027-02', '2027-03']) === 140);
  const h = t.figure({ ...ctx, now: new Date('2026-12-03T12:00:00').getTime() }, d.apps, 'BDM', 'Harsh', 'enrolled');
  ok('a quarter target in a year: the actual and pace are the quarter’s', h.target === 1 && h.periods?.join() === "OND '26" && h.months.join() === '2026-10,2026-11,2026-12' && h.actual.every((a) => h.months.includes(a.intake)) && h.pace > 0.6 && h.pace < 0.7, JSON.stringify({ t: h.target, p: h.periods, pace: h.pace }));
  ok('no row: no target (null, shown as “No target”)', t.figure(ctx, d.apps, 'Sales region', 'Africa', 'received').target === null);
  ok('periodOf: the intake filter, else the financial year', t.periodOf(['2027-02'], Date.now(), 4).months.join() === '2027-02' && t.periodOf([], new Date('2026-12-03T12:00:00').getTime(), 4).label === 'FY27' && t.periodOf([], new Date('2026-12-03T12:00:00').getTime(), 4).months.length === 12);

  /* ---------- pace ---------- */
  const now = new Date('2026-12-03T12:00:00').getTime();
  const p = t.paceOf(months, now);
  ok('pace = share of the period gone (FY27 on 3 Dec ≈ 67%)', p > 0.66 && p < 0.68, p.toFixed(3));
  ok('a period not started has 0, one over has 1', t.paceOf(['2027-02'], now) === 0 && t.paceOf(['2026-05'], now) === 1);
  ok('pace states: met, on pace, behind', t.paceState(10, 10, 0.5) === 'met' && t.paceState(6, 10, 0.5) === 'on' && t.paceState(4, 10, 0.5) === 'behind');

  /* ---------- revenue: invoice month, per currency, no conversion ---------- */
  const txs = [
    { side: 'uni', amount: 1000, currency: 'AUD', region: 'India', uni: 'u1', uniName: 'Uni One', invoice: 'INV-1', invoiceFrom: '2026-05-01', trigger: '2026-04-10', status: 'x' },
    { side: 'uni', amount: 500, currency: 'GBP', region: 'India', uni: 'u2', uniName: 'Uni Two', invoiceFrom: '2026-06-02', trigger: '2026-05-01', status: 'x' },
    { side: 'uni', amount: 300, currency: 'AUD', region: 'Nepal', uni: 'u1', uniName: 'Uni One', trigger: '2026-07-09', status: 'x' },
    { side: 'uni', amount: 999, currency: 'AUD', region: 'India', uni: 'u1', uniName: 'Uni One', trigger: '', status: 'x' },
    { side: 'rp', amount: 700, currency: 'AUD', region: 'India', uni: 'u1', uniName: 'Uni One', trigger: '2026-07-09', status: 'x' },
    { side: 'uni', amount: 50, currency: 'AUD', region: 'India', uni: 'u1', uniName: 'Uni One', trigger: '2026-07-09', status: 'Credited' },
  ];
  const rev = t.revenueLines(txs, [{ number: 'INV-1', date: '2026-08-20' }], (x) => x.status !== 'Credited');
  ok('revenue: the invoice’s date first, then invoiceable, then earned; undated and RP lines out', rev.map((l) => l.month).join() === '2026-08,2026-06,2026-07', rev.map((l) => l.month).join());
  const v2 = { id: 'v', name: 'V', kind: 'AOP', from: '2026-04-01', by: 'x', at: '2026-04-01', rows: [{ level: 'Company', name: 'upGrad GSP', period: "JAS '26", months: ['2026-07', '2026-08', '2026-09'], values: { 'revenue:AUD': 2000, 'revenue:GBP': 100 } }] };
  const rctx = { ...ctx, v: v2, rev, keys: { ...keys, ip: new Map([['u1', 'IP One']]), dest: new Map([['u1', 'Australia'], ['u2', 'UK']]) } };
  const money = t.revenueFigure(rctx, 'Company', 'upGrad GSP', ['2026-07', '2026-08', '2026-09']);
  ok('revenue per currency, never converted', money.length === 2 && money.find((x) => x.currency === 'AUD').actual === 1300 && money.find((x) => x.currency === 'AUD').target === 2000 && money.find((x) => x.currency === 'GBP').actual === 0 && money.find((x) => x.currency === 'GBP').target === 100);
  ok('revenue by IP and destination from the university', t.revenueFigure(rctx, 'IP', 'IP One').find((x) => x.currency === 'AUD').actual === 1300 && t.revenueFigure(rctx, 'Destination', 'UK').find((x) => x.currency === 'GBP').actual === 500);
  ok('no revenue per BDM or RP (the lines don’t carry them)', t.revenueFigure(rctx, 'BDM', 'Sania').length === 0);

  /* ---------- reading a file: RP and IP levels, revenue per currency ---------- */
  const rp = d.rps[0];
  const r = t.readTargets(`Level,Name,Period,Enrolments,Revenue (AUD),Revenue (GBP)\nRP,${rp.id},OND 26,3,,\nIP,Southbridge Pathways,JFM 27,4,9000,200\nBDM,Sania,OND 26,2,500,\nRP,Nobody,OND 26,1,,`, names, CUR);
  ok('RP by its ID, IP by name, revenue per currency', r.rows[0].row?.name === t.rpLabel(rp) && r.rows[1].row?.values['revenue:GBP'] === 200 && r.rows[1].row?.values['revenue:AUD'] === 9000);
  ok('revenue for a BDM is refused with the reason', /Revenue isn’t counted per BDM/.test(r.rows[2].error ?? ''));
  ok('an unknown RP is refused', /No RP called/.test(r.rows[3].error ?? ''));
  ok('a currency the portal doesn’t know is refused', !!t.readTargets('Level,Name,Period,Revenue (XYZ)\nCompany,upGrad GSP,OND 26,1', names, CUR).error);
  ok('the template has a Revenue column per currency', t.templateRows(names, 2027, 4, 'Quarter', ['Company'], CUR)[0].filter((h) => /^Revenue/.test(h)).length === CUR.length);

  /* ---------- dated versions and the log ---------- */
  const st0 = { versions: vs, log: t.sampleTargetLog(vs) };
  ok('the seeded log has each version’s upload, and nothing no version made', st0.log.length === vs.length && st0.log.every((l) => vs.some((v) => v.id === l.versionId)));
  const today = '2026-12-03';
  const r1 = t.saveRow(st0, { versionId: 'tv-30oct', level: 'BDM', name: 'Harsh', period: 'OND 26', values: { enrolled: 2 }, by: 'Ishaan Verma', today, at: 1 });
  const made = r1.into;
  ok('editing a started version makes a new version from today', r1.made && made.from === today && made.base === 'tv-30oct' && made.kind === 'Revision' && r1.versions.length === vs.length + 1);
  ok('the started version stays as it was', t.targetFor(r1.versions.find((v) => v.id === 'tv-30oct'), 'BDM', 'Harsh', 'enrolled', ['2026-10', '2026-11', '2026-12']) === 1 && t.targetFor(made, 'BDM', 'Harsh', 'enrolled', ['2026-10', '2026-11', '2026-12']) === 2);
  ok('the new version is now the latest active', t.latestActive(r1.versions, today).id === made.id);
  ok('the log: the new version, then old → new with who and the version', r1.log[0].what === 'version' && r1.log[1].what === 'edit' && r1.log[1].old === 1 && r1.log[1].new === 2 && r1.log[1].by === 'Ishaan Verma' && r1.log[1].version === made.name && /1 → 2/.test(r1.log[1].text));
  const r2 = t.saveRow(r1, { versionId: 'tv-30oct', level: 'BDM', name: 'Harsh', period: 'OND 26', values: { enrolled: 3, deposit: null }, by: 'Ishaan Verma', today, at: 2 });
  ok('a second edit the same day goes into the same new version (same-day edits replace)', !r2.made && r2.versions.length === r1.versions.length && t.targetFor(r2.versions.find((v) => v.id === made.id), 'BDM', 'Harsh', 'enrolled', ['2026-10', '2026-11', '2026-12']) === 3);
  ok('a cleared value has no target, and is logged', t.targetFor(r2.versions.find((v) => v.id === made.id), 'BDM', 'Harsh', 'deposit', ['2026-10', '2026-11', '2026-12']) === null && r2.log.some((l) => l.metric === 'Deposits' && l.new === null));
  const r3 = t.saveRow(r2, { versionId: made.id, level: 'IP', name: 'Campus Connect Global', period: 'JFM 27', values: { 'revenue:AUD': 5000 }, by: 'Ishaan Verma', today, at: 3 });
  ok('a version that starts today is changed in place; a new row can be added', !r3.made && r3.versions.length === r2.versions.length && t.targetFor(r3.versions.find((v) => v.id === made.id), 'IP', 'Campus Connect Global', 'revenue:AUD') === 5000);
  const r4 = t.saveRow(st0, { versionId: 'tv-aop', level: 'BDM', name: 'Harsh', period: 'OND 26', values: { enrolled: 9 }, by: 'x', today, at: 4 });
  ok('a started plan version that has been followed can’t be edited', !!r4.blocked && r4.versions === st0.versions);
  const fut = { id: 'tv-28', name: 'AOP FY28', kind: 'AOP', from: '2027-04-01', by: 'x', at: today, rows: [] };
  const r5 = t.saveRow({ versions: [...vs, fut], log: [] }, { versionId: 'tv-28', level: 'Company', name: 'upGrad GSP', period: 'AMJ 27', values: { received: 200 }, by: 'x', today, at: 5 });
  ok('a version that hasn’t started is changed in place', !r5.made && r5.into.id === 'tv-28' && r5.into.rows.length === 1);
  ok('a version not started isn’t the default', t.latestActive([...vs, fut], today).id === 'tv-30oct');
  ok('a projection is never the default, but can be picked', t.latestActive(vs, today).kind !== 'Projection' && t.pickedVersion(vs, 'tv-bd-proj', today).kind === 'Projection');
  ok('no change, no log line', t.saveRow(st0, { versionId: 'tv-30oct', level: 'BDM', name: 'Harsh', period: 'OND 26', values: { enrolled: 1 }, by: 'x', today, at: 6 }).log === st0.log);

  /* ---------- coverage ---------- */
  const cov = t.coverage(t.latestActive(vs, today), names);
  const lv = (l) => cov.find((c) => c.level === l);
  ok('coverage: every level, have ≤ total, the missing named', cov.length === t.TARGET_LEVELS.length && cov.every((c) => c.have <= c.total && c.missing.length === c.total - c.have));
  ok('coverage: the company has one; four of nine… sales regions are missing', lv('Company').have === 1 && lv('Sales region').have === 5 && lv('Sales region').missing.includes('Africa'));
  ok('coverage: RP and IP levels count', lv('RP').have === 7 && lv('IP').have === 3, `${lv('RP').have} ${lv('IP').have}`);

  /* ---------- a BDM sees their own and their region's ---------- */
  const sc = t.scopeOf('Aditya Rao', d.users, d.queues, d.regions, d.rps);
  ok('Aditya Rao (India South, under India Recruitment): India', sc && sc.self === 'Aditya Rao' && sc.regions.join() === 'India', JSON.stringify(sc?.regions));
  ok('their own and their region’s targets only', t.inScope(sc, 'BDM', 'Aditya Rao') && t.inScope(sc, 'Sales region', 'India') && !t.inScope(sc, 'BDM', 'Sania') && !t.inScope(sc, 'Company', 'upGrad GSP') && !t.inScope(sc, 'Sales region', 'Bangladesh'));
  ok('their own RPs’ targets', sc.rps.length > 0 && sc.rps.every((x) => d.rps.some((rp2) => t.rpLabel(rp2) === x && rp2.bdm === 'Aditya Rao')));
  const sv = t.scoped(t.latestActive(vs, today), sc);
  ok('a scoped version holds only those rows', sv.rows.length > 0 && sv.rows.every((x) => t.inScope(sc, x.level, x.name)));
  ok('Sania (Bangladesh Recruitment, no parent): Bangladesh', t.scopeOf('Sania', d.users, d.queues, d.regions, d.rps)?.regions.join() === 'Bangladesh');
  ok('someone outside the Recruitment queues sees every target', t.scopeOf('Ramish', d.users, d.queues, d.regions, d.rps) === null);

  /* ---------- nothing invented: every seeded row names a record ---------- */
  ok('every seeded row names someone the records know', vs.every((v) => v.rows.every((x) => names[x.level].includes(x.name))));
  ok('every seeded revenue target is at a level revenue is counted for', vs.every((v) => v.rows.every((x) => Object.keys(x.values).every((k) => !t.isRevenue(k) || t.REVENUE_LEVELS.includes(x.level)))));
} catch (e) {
  fail++;
  console.log('FAIL (threw)', e);
}
await vite.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
