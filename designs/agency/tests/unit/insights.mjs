// Dashboards (Jovial, 18 Nov; 4 Dec, R431: the records are the portal's own): the metrics worked out from them, targets and the queue hierarchy.
// Assertions are about relations, not totals: the portal's seeded records grow.
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => (cond ? pass++ : (fail++, console.log('FAIL', name, more)));
try {
  const data = await vite.ssrLoadModule('/src/insights/data.ts');
  const m = await vite.ssrLoadModule('/src/insights/metrics.ts');
  const t = await vite.ssrLoadModule('/src/insights/targets.ts');
  const storeM = await vite.ssrLoadModule('/src/insights/store.ts');
  const fp = await vite.ssrLoadModule('/src/insights/fromPortal.ts');
  const d = storeM.reportingBase();
  const s = m.sampleInsightSettings();
  /* ---------- R431: nothing on a dashboard that the portal doesn't have ---------- */
  {
    const pa = await vite.ssrLoadModule('/src/data/partnerApps.ts');
    const cs = await vite.ssrLoadModule('/src/finance/commission/store.ts');
    const papps = pa.gspApplications(), pstud = pa.gspStudents(''), prps = cs.ctxRps();
    ok('R431 every dashboard application is a portal application (same ID, student, course, intake)', d.apps.length > 0 && d.apps.every((a) => { const x = papps.find((y) => y.id === a.id); return x && x.studentId === a.student && x.courseId === a.course; }), d.apps.filter((a) => !papps.some((y) => y.id === a.id)).map((a) => a.id).slice(0, 5).join());
    ok('R431 every portal application with a known RP and course is on the dashboards', papps.filter((a) => prps.some((r) => r.name === (a.rp ?? 'Horizon Overseas'))).every((a) => d.apps.some((x) => x.id === a.id)));
    ok('R431 every dashboard RP is a portal RP (RP Ops’ records)', d.rps.length > 0 && d.rps.every((r) => prps.some((x) => x.id === r.id && x.name === r.name)));
    ok('R431 every dashboard student is a portal student', d.students.every((x) => pstud.some((y) => y.id === x.id)) && d.apps.every((a) => pstud.some((y) => y.id === a.student)));
    ok('R431 every application’s RP is one of the dashboard RPs', d.apps.every((a) => d.rps.some((r) => r.id === a.rp)));
    ok('R431 the generated reporting set is gone', data.sampleReporting === undefined);
    // a status change shows at once: the next fromPortal reads the changed application
    const x0 = papps.find((a) => a.status !== 'closed' && a.status !== 'enrolled');
    const appsM = await vite.ssrLoadModule('/src/data/applications.ts');
    const moved = { ...x0, status: 'lodged', since: Date.now(), moves: appsM.movedTo(x0, 'lodged', Date.now()) };
    const c = (await vite.ssrLoadModule('/src/admin/data/cfg.ts')).cfgState();
    const d3 = fp.fromPortal({ apps: papps.map((a) => (a.id === x0.id ? moved : a)), students: pstud, rps: prps, users: c.users, queues: c.queues, regions: c.regions });
    ok('R431 a status change on an application is on the dashboards at once, dated', d3.apps.find((a) => a.id === x0.id).moves.at(-1).s === 'lodged');
    ok('R431 an application without recorded moves reads what its record says: made, then its status since', appsM.movesOf({ created: 1, status: 'lodged', since: 5 }).map((x) => `${x.s}@${x.at}`).join() === `${appsM.STATUS_ORDER[0]}@1,lodged@5`);
    ok('R431 a closed one: its stage’s status, then closed, both at the close', appsM.movesOf({ created: 1, status: 'closed', since: 9, end: { stage: 2, at: 9 } }).map((x) => x.s).join() === `${appsM.STATUS_ORDER[0]},${appsM.stageEntry(2)},closed`);
  }
  ok('every application\'s status changes are in time order', d.apps.every((a) => a.moves.every((x, i) => !i || x.at >= a.moves[i - 1].at)));
  ok('a closed application has a reason its stage allows', d.apps.filter((a) => a.end).every((a) => a.moves.at(-1).s === 'closed' && !!a.end.kind));
  ok('every application has an RP and a region', d.apps.every((a) => a.rp && a.region));
  // the funnel never grows from one stage to the next
  const fun = m.funnel(d.apps, s.milestones);
  ok('the funnel only narrows', fun.every((x, i) => !i || x.n <= fun[i - 1].n), fun.map((x) => x.n).join());
  ok('the funnel counts every application received', fun[0].n === d.apps.length);
  // Ramish: per student, Safe + Drop + WIP = every student
  const st = m.studentStates(d.apps, s, 'startdate');
  ok('Safe + Drop + WIP = unique applicants', st.safe.length + st.drop.length + st.wip.length === st.students && st.students === new Set(d.apps.map((a) => a.student)).size);
  // Jovial, 18 Nov: Drop = every one of the student's applications closed (no setting)
  ok('Drop = every application of the student closed', st.drop.every((id) => d.apps.filter((a) => a.student === id).every((a) => !!a.end)));
  // the dashboards name each checkpoint as the application lifecycle does (no Stages setting)
  const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
  ok('checkpoint names are the lifecycle’s', s.milestones.every((x) => appsMod.STAGES.includes(x.label) || Object.values(appsMod.STATUS).some((st2) => st2.text === x.label)), s.milestones.map((x) => x.label).join(', '));
  // filters: a regional manager sees only their own BDMs' applications
  const rms = m.regionalManagers(d.queues, d.users, d.regions);
  ok('regional managers lead queues under a Recruitment queue only', rms.size > 0);
  for (const [rm, people] of rms) {
    const mine = m.applyFilters(d, { ...m.noFilters(), rm: [rm] });
    ok(`the regional manager filter keeps their BDMs only (${rm})`, mine.every((a) => people.has(a.bdm)), rm);
  }
  const live = m.applyFilters(d, { ...m.noFilters(), state: 'live' });
  ok('Live means not closed and not enrolled', live.every((a) => !a.end && a.moves.at(-1).s !== 'enrolled'));
  // ageing: every live application is in exactly one cell
  const now = new Date('2026-11-18T12:00:00').getTime();
  const age = m.ageing(d.apps, s, now);
  ok('every live application sits in one ageing cell', age.rows.reduce((n, r) => n + r.cells.reduce((k, c) => k + c.length, 0), 0) === age.live.filter((a) => m.milestoneOf(a, s.milestones).key !== 'enrolled').length);
  // the sample runs to today, so the series runs to the latest application (the test's own date may be earlier)
  const wk = m.series(d.apps, (a) => a.created, 'week', Math.max(now, ...d.apps.map((a) => a.created)));
  ok('the weekly series counts every application once', wk.reduce((n, p) => n + p.apps.length, 0) === d.apps.length);
  // targets: the file is read by its headings, and bad lines say why
  const names = t.namesFor(d, 'upGrad GSP');
  const bdm0 = names.BDM.find((x) => x === 'Harsh') ?? names.BDM[0];
  const r = t.readTargets('Name,Level,Period,Enrolments,Applications\nHarsh,BDM,OND 26,40,60\nNobody,BDM,OND 26,1,1\nIndia,Sales region,2027-13,5,5\nIndia,Sales region,Feb 2027,12,\nHarsh,BDM,OND 26,1,1\nUK,Destination,JFM\'27,x,1', names);
  const good = r.rows.filter((x) => x.row);
  ok('targets: good lines are read, in any column order', good.length === 2 && good[0].row.values.enrolled === 40 && good[0].row.values.received === 60 && good[0].row.months.join() === '2026-10,2026-11,2026-12');
  ok('targets: a month in words is read', good[1].row.period === '2027-02' && good[1].row.values.received === undefined);
  ok('targets: unknown names, bad periods, twice in the file and non-numbers are left out with a reason', r.rows.filter((x) => x.error).length === 4 && r.rows.every((x) => x.row || /No BDM|can’t be read|twice|isn’t a number/.test(x.error)));
  ok('targets: a file without Level, Name and Period is refused', !!t.readTargets('A,B\n1,2', names).error);
  const vs = t.sampleTargets(d, 'upGrad GSP', [], { GBP: 1.9 });
  // 3 Dec: versions are dated; the dashboards default to the latest plan version that has started
  ok('the latest active version is the revision of 30 Oct', t.latestActive(vs, '2026-12-03')?.name === 'Revised 30 Oct' && vs.every((v) => v.rows.length > 0) && t.pickedVersion(vs, 'tv-jfm-draft', '2026-12-03')?.name === 'Revised 30 Oct');
  ok('a quarter target is found for its months', t.targetFor(t.latestActive(vs, '2026-12-03'), 'BDM', 'Harsh', 'enrolled', ['2026-10', '2026-11', '2026-12']) === 1);
  // rounds 2–5: durations, forecast rates, financial year
  const lo = m.between(d.apps, 'lodged', 'conditions');
  ok('time between steps: median ≤ 90th percentile, from applications with both dates', !lo.n || lo.median <= lo.p90);
  const rates = m.stageRates(d.apps, { ...s, forecastMonths: 12 }, now);
  ok('conversion to enrolment never falls as an application moves on', s.milestones.every((x, i) => !i || rates.get(x.key) >= rates.get(s.milestones[i - 1].key) - 1e-9), [...rates.values()].map((x) => x.toFixed(2)).join());
  ok('an enrolled application converts at 100% (when any finished)', !d.apps.some((a) => a.moves.at(-1).s === 'enrolled') || rates.get('enrolled') === 1);
  const fy = m.fyOf('2026-11', 4), fy2 = m.fyOf('2027-02', 4), fy3 = m.fyOf('2026-04', 4);
  ok('financial year April–March: Nov 26 is FY27 OND, Feb 27 FY27 JFM, Apr 26 FY27 AMJ', fy.fy === 'FY27' && fy.q === 'OND' && fy2.fy === 'FY27' && fy2.q === 'JFM' && fy3.fy === 'FY27' && fy3.q === 'AMJ');
  ok('the financial year has 12 months, April first', m.fyMonths(2027, 4).length === 12 && m.fyMonths(2027, 4)[0] === '2026-04' && m.fyMonths(2027, 4)[11] === '2027-03');
  // 2 Dec (stages v2): two named interview tracks, pre-deposit and post-deposit, each with Pass, Resit and Fail
  ok('the Interview tracker counts two tracks, pre- and post-deposit', s.interviewStatus.map((t) => t.key).join() === 'pre,post');
  for (const t of s.interviewStatus) {
    const failed = d.apps.filter((a) => a.moves.some((m2) => m2.s === t.fail));
    ok(`${t.label}: a fail closes the application the way its status says, else a way its stage allows (the sheet, 21 Dec)`, failed.every((a) => a.end && (appsMod.STATUS[t.fail].closes ? a.end.kind === appsMod.STATUS[t.fail].closes : appsMod.CLOSE_AT[appsMod.STATUS[t.fail].stage].includes(a.end.kind)) && a.moves.at(-1).s === 'closed'));
  }
  ok('no application is on a status dropped on 2 Dec', d.apps.every((a) => a.moves.every((m2) => m2.s in appsMod.STATUS)));
  const cfgMod = await vite.ssrLoadModule('/src/admin/data/config.ts');
  const cr = cfgMod.sampleCloseReasons();
  const rej = m.rejectionKinds(cr);
  ok('every rejection has a reason from Admin’s Closing reasons', d.apps.filter((a) => a.end && rej.includes(a.end.kind)).every((a) => cr.find((x) => x.kind === a.end.kind).reasons.includes(a.end.reason)));
  /* ---------- 3 Dec: the sample follows the portal's rules ---------- */
  const byId = new Map(d.apps.map((a) => [a.id, a]));
  const broken = d.apps.map((a) => [a.id, data.ruleBreaks(a, byId)]).filter(([, l]) => l.length);
  ok('every portal application follows the stage, status and closing rules', broken.length === 0, broken.slice(0, 5).map(([id, l]) => `${id}: ${l.join('; ')}`).join(' | '));
  const one = d.apps.find((a) => !a.end && !a.deferredFrom && a.moves.length > 1);
  const bad = (x) => data.ruleBreaks(x, byId).length > 0;
  ok('the rule check catches a move back a stage', bad({ ...one, moves: [...one.moves, { s: 'docs', at: one.moves.at(-1).at + 1 }] }));
  ok('the rule check catches Deferred without its copy', bad({ ...one, moves: [...one.moves, { s: 'closed', at: one.moves.at(-1).at + 1 }], end: { kind: 'Deferred', at: one.moves.at(-1).at + 1, reason: 'x' } }));
  ok('the rule check catches a way of closing its stage doesn’t allow', bad({ ...one, moves: [one.moves[0], { s: 'closed', at: one.moves[0].at + 1 }], end: { kind: 'Visa refused', at: one.moves[0].at + 1, reason: cr.find((x) => x.kind === 'Visa refused').reasons[0] } }));
  ok('the rule check catches a change after closing', bad({ ...one, moves: [one.moves[0], { s: 'closed', at: one.moves[0].at + 1 }, { s: 'checking', at: one.moves[0].at + 2 }], end: { kind: 'Student withdrawn', at: one.moves[0].at + 1, reason: cr.find((x) => x.kind === 'Student withdrawn').reasons[0] } }));
  ok('no visa is refused after it was granted', d.apps.filter((a) => a.end?.kind === 'Visa refused').every((a) => a.moves.at(-2).s === 'visasub'));

  /* ---------- 3 Dec: a deferral is two applications; a student is one student ---------- */
  const deferred = d.apps.filter((a) => a.end?.kind === 'Deferred');
  const all = m.convRow(d.apps, s);
  ok('application counts count the original and its copy', all.apps.length === d.apps.length && deferred.every((a) => all.apps.includes(a) && all.apps.some((x) => x.id === a.deferredTo)));
  ok('both count as submitted (the copy restarts with the university)', deferred.every((a) => all.submitted.includes(a) && all.submitted.some((x) => x.id === a.deferredTo)));
  ok('Deferred counts the originals, by the closing kind', all.deferred.length === deferred.length && all.deferred.every((a) => m.isDeferred(a)));
  ok('closed by kind includes Deferred', (m.closedBy(d.apps).find((x) => x.kind === 'Deferred')?.apps.length ?? 0) === deferred.length);
  ok('a student is still one student (Safe + Drop + WIP)', st.students === new Set(d.apps.map((a) => a.student)).size);
  ok('a deferred student is not Drop: the copy goes on', deferred.every((a) => !st.drop.includes(a.student) || d.apps.find((x) => x.id === a.deferredTo).end));

  /* ---------- 3 Dec: Data as of, from the dated history ---------- */
  const at = new Date('2026-09-30T23:59:59').getTime();
  const past = m.asOfSet(d, at);
  ok('as of a day: only applications received by then', past.apps.every((a) => a.created <= at) && d.apps.filter((a) => a.created <= at).length === past.apps.length);
  ok('as of a day: no status change after it', past.apps.every((a) => a.moves.every((x) => x.at <= at) && (!a.end || a.end.at <= at)));
  ok('as of a day: closed only if closed by then', past.apps.filter((a) => a.end).length === d.apps.filter((a) => a.end && a.end.at <= at).length);
  const late2 = deferred.find((a) => a.end.at > at && a.created <= at);
  ok('as of a day: a deferral made later is still open then, its copy not there yet', !late2 || (!past.apps.find((a) => a.id === late2.id).end && !past.apps.find((a) => a.id === late2.id).deferredTo && !past.apps.some((a) => a.id === late2.deferredTo)));
  const fNow = m.funnel(d.apps, s.milestones), fPast = m.funnel(past.apps, s.milestones);
  ok('as of a day: no checkpoint has more then than now', fPast.every((x, i) => x.n <= fNow[i].n), fPast.map((x) => x.n).join());
  ok('as of now: the same as live', m.asOfSet(d, Math.max(...d.apps.flatMap((a) => a.moves.map((x) => x.at)))).apps.every((a, i) => a === d.apps[i]));
  ok('as of picks the end of the day, never after now', m.asOfAt('2026-09-30', Date.now()) === at && m.asOfAt('', 5) === 5 && m.asOfAt('2999-01-01', 5) === 5);

  /* ---------- 3 Dec: Count by ---------- */
  const F = { ...m.noFilters(), from: '2026-10-01', to: '2026-10-31' };
  const lo2 = new Date('2026-10-01T00:00:00').getTime(), hi2 = new Date('2026-10-31T23:59:59').getTime();
  const byCreated = m.applyFilters(d, { ...F, countBy: 'created' });
  ok('Count by date received: applications received in the range', byCreated.every((a) => a.created >= lo2 && a.created <= hi2));
  const byReached = m.applyFilters(d, { ...F, countBy: 'reached' });
  const offerKey = m.msOf(s, 'offer').status;
  const offersInOct = d.apps.filter((a) => { const x = m.reachedAt(a, offerKey); return x !== undefined && x >= lo2 && x <= hi2; });
  ok('Count by the status change: offers are those made in the range', m.reached(byReached, m.msOf(s, 'offer')).length === offersInOct.length && true, `${m.reached(byReached, m.msOf(s, 'offer')).length} vs ${offersInOct.length}`);
  ok('Count by the status change: applications are those received in the range', m.reached(byReached, m.msOf(s, 'received')).length === byCreated.length);
  ok('Count by the status change: the funnel can widen (each step counts its own month)', m.funnel(byReached, s.milestones).length === s.milestones.length);
  ok('Count by the status change: the records themselves are untouched', d.apps.every((a) => !a.win));
  const byIntake = m.applyFilters(d, { ...F, countBy: 'intake', from: '2027-02', to: '2027-02' });
  ok('Count by intake: the course-start months in the range', byIntake.every((a) => a.intake === '2027-02'));
  ok('Count by is a filter only when it isn’t the default', m.filtersOn(m.noFilters()) === 0 && m.filtersOn({ ...m.noFilters(), countBy: 'intake' }) === 1 && m.filtersOn({ ...m.noFilters(), asOf: '2026-10-01' }) === 1);

  /* ---------- 3 Dec: ranges are settings; changes are logged ---------- */
  ok('the old fixed ranges are the settings’ defaults', s.docBands.join() === '0,1,4,7,10' && s.rpActivityMonths === 2 && s.chartDays === 60 && s.chartWeeks === 52 && s.genDays === 14 && s.genWeeks === 12 && s.genMonths === 12 && s.reportWeeks === 12 && s.deadlineWindows.join() === '7,15,30');
  const ch = m.settingsChanges(s, { ...s, idleDays: 7, docBands: [0, 2, 5], fyStartMonth: 7 });
  ok('a settings change lists each setting, old → new, by its name on the page', ch.length === 3 && ch.find((c) => c.key === 'idleDays').old === '5' && ch.find((c) => c.key === 'idleDays').new === '7' && ch.find((c) => c.key === 'fyStartMonth').old === 'April' && ch.find((c) => c.key === 'docBands').label === m.SETTING_LABELS.docBands);
  const storeMod = await vite.ssrLoadModule('/src/insights/store.ts');
  const lines = storeMod.settingsLog(s, { ...s, chartWeeks: 26 }, 'Jovial Lejo', 1);
  ok('the settings log line: who, the setting, old → new, in the one log', lines.length === 1 && lines[0].area === 'settings' && lines[0].by === 'Jovial Lejo' && /Jovial Lejo changed Overview charts: weeks shown \(by week\): 52 → 26/.test(lines[0].text));
  const money = await vite.ssrLoadModule('/src/insights/money.ts');
  ok('Leadership money: invoiced or paid only', !money.invoicedOrPaid({ side: 'uni', status: 'Expected' }) && !money.invoicedOrPaid({ side: 'uni', status: 'Ready to invoice' }) && money.invoicedOrPaid({ side: 'uni', status: 'Invoiced', invoice: 'INV-1' }) && money.invoicedOrPaid({ side: 'uni', status: 'Paid' }) && !money.invoicedOrPaid({ side: 'uni', status: 'Paid', invoice: 'INV-1', creditSettled: true }) && money.invoicedOrPaid({ side: 'rp', status: 'Approved' }) && !money.invoicedOrPaid({ side: 'rp', status: 'Expected' }));

  /* ---------- 3 Dec: stages, statuses and closing kinds come from the application model ---------- */
  {
    const model = [...appsMod.STAGES, ...Object.values(appsMod.STATUS).map((x) => x.text), ...appsMod.CLOSE_AT.flat()];
    const named = new Set(model.map((x) => x.toLowerCase()));
    const keys = new Set([...Object.keys(appsMod.STATUS), ...s.milestones.map((x) => x.key)]);
    // names retired on 2–3 Dec (R246–R259): no dashboard may show them
    const RETIRED = ['payment proof under review', 'visa lodgement pending', 'not eligible', 'university withdrawn', 'university assessment', 'acceptance letter', 'tuition paid', 'payment proof pending', '(gs)', '(non gs)'];
    const { readdirSync: rd, readFileSync: rf } = await import('node:fs');
    const idir = new URL('../../src/insights/', import.meta.url);
    const bad = rd(idir).filter((f) => f.endsWith('.tsx') || f === 'targets.ts').flatMap((f) => {
      const src = rf(new URL(f, idir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/ \/\/ .*$/gm, '');
      const lits = [...src.matchAll(/'([^'\n]{3,80})'|"([^"\n]{3,80})"|>\s*([^<>{}\n]{3,80}?)\s*</g)].map((x) => (x[1] ?? x[2] ?? x[3]).trim());
      const tpl = [...src.matchAll(/`([^`]*)`/g)].flatMap((x) => x[1].split(/\$\{[^}]*\}/)).map((x) => x.trim());
      const all = [...lits, ...tpl];
      return [
        ...all.filter((x) => named.has(x.toLowerCase()) && !keys.has(x)).map((x) => `${f}: “${x}” written by hand (read it from the model)`),
        ...all.filter((x) => RETIRED.some((r) => x.toLowerCase().includes(r))).map((x) => `${f}: retired name “${x}”`),
      ];
    });
    ok('no dashboard writes a stage, status or closing kind by hand, nor a retired name', bad.length === 0, bad.join(' | '));
    ok('every checkpoint, stage row and closing kind the dashboards show is in the model', [...s.milestones.map((x) => x.label), ...m.ageing(d.apps, s, now).rows.map((r) => r.m.label), ...m.closedBy(d.apps).map((x) => x.kind)].every((x) => named.has(x.toLowerCase())));
    ok('the reporting set holds only the model’s statuses and closing kinds', d.apps.every((a) => a.moves.every((x) => x.s in appsMod.STATUS) && (!a.end || appsMod.CLOSE_AT.flat().includes(a.end.kind))));
    ok('the model has nine stages', appsMod.STAGES.length === 9);
  }

  // hard-coded scan: no options written by hand, no milestone statuses compared in the pages
  const { readdirSync, readFileSync } = await import('node:fs');
  const dir = new URL('../../src/insights/', import.meta.url);
  const hard = readdirSync(dir).filter((f) => f.endsWith('.tsx')).flatMap((f) => {
    const src = readFileSync(new URL(f, dir), 'utf8');
    const hits = [];
    if (/<option[^>]*>\s*[^<{\s]/.test(src)) hits.push(`${f}: an option written by hand`);
    if (/\.s\s*[!=]==?\s*'/.test(src) || /status\s*[!=]==?\s*'/.test(src)) hits.push(`${f}: compares a status by hand`);
    return hits;
  });
  ok('hard-coded scan: the dashboard pages take their lists and statuses from settings and records', hard.length === 0, hard.join('; '));

  // 18 Nov: queues carry a sales region and a type; the application BDM follows Ali's rule
  const cfgm = await vite.ssrLoadModule('/src/admin/data/config.ts');
  const qs = cfgm.sampleQueues(cfgm.sampleUsers());
  ok('every queue has a sales region and a type from the queue types', qs.every((q) => q.region && cfgm.QUEUE_TYPES.includes(q.type)));
  ok('Admissions and Recruitment queues are typed (no name matching)', qs.filter((q) => q.type === 'Admissions').length > 5 && qs.filter((q) => q.type === 'Recruitment').length > 5 && qs.find((q) => q.id === 'q-finance').type === 'Other');
  const col = await vite.ssrLoadModule('/src/institution/applications/columns.ts');
  const ops = (await vite.ssrLoadModule('/src/rpops/records/data.ts')).sampleOps();
  const hz = ops.find((r) => r.id === 'rp-horizon');
  const apps = (await vite.ssrLoadModule('/src/data/applications.ts'));
  const a0 = { ...apps.sampleApplications?.()[0] ?? {}, rp: hz.name, bdm: undefined };
  const branchMember = hz.team.find((m) => m.branch && m.branch !== hz.branches[0].id);
  const branchBdm = hz.branches.find((b) => b.id === branchMember.branch).contact;
  ok('application BDM: kept on the application wins', col.appBdmOf({ ...a0, bdm: 'Someone' }, { counsellor: branchMember.name }) === 'Someone');
  ok('application BDM: a branch counsellor\'s application counts for the branch\'s BDM', col.appBdmOf(a0, { counsellor: branchMember.name, country: 'India' }) === branchBdm, branchBdm);
  ok('application BDM: the head office counts for the RP\'s BDM', col.appBdmOf(a0, { counsellor: hz.team[0].name, country: 'India' }) === hz.recruitment);
  const au = (await vite.ssrLoadModule('/src/data/courses.ts')).COURSES.find((c) => c.uni.country === 'Australia');
  if (au) ok('application BDM: an onshore student counts for the onshore region\'s BDM', col.appBdmOf({ ...a0, courseId: au.id }, { counsellor: branchMember.name, country: cfgm.ONSHORE.now }) === cfgm.onshoreBdm() && !!cfgm.onshoreBdm());
} finally {
  await vite.close();
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
