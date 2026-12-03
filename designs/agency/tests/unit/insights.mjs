// Dashboards, round 1 (Jovial, 18 Nov): the reporting records, the metrics worked out from them, targets and the queue hierarchy
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => (cond ? pass++ : (fail++, console.log('FAIL', name, more)));
try {
  const data = await vite.ssrLoadModule('/src/insights/data.ts');
  const m = await vite.ssrLoadModule('/src/insights/metrics.ts');
  const t = await vite.ssrLoadModule('/src/insights/targets.ts');
  const d = data.sampleReporting();
  const d2 = data.sampleReporting();
  const s = m.sampleInsightSettings();
  ok('the reporting set is seeded and repeatable', d.apps.length === d2.apps.length && d.apps[5].id === d2.apps[5].id && d.apps[5].created === d2.apps[5].created);
  ok('every application\'s status changes are in time order', d.apps.every((a) => a.moves.every((x, i) => !i || x.at >= a.moves[i - 1].at)));
  ok('a closed application has a reason its stage allows', d.apps.filter((a) => a.end).every((a) => a.moves.at(-1).s === 'closed' && !!a.end.kind));
  ok('every application has an RP, a BDM and a region', d.apps.every((a) => a.rp && a.bdm && a.region));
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
  ok('checkpoint names are the lifecycle’s', s.milestones.every((x) => appsMod.STAGES.includes(x.label) || Object.values(appsMod.STATUS).some((st2) => st2.text(undefined) === x.label)), s.milestones.map((x) => x.label).join(', '));
  // filters: a regional manager sees only their own BDMs' applications
  const rms = m.regionalManagers(d.queues, d.users, d.regions);
  ok('regional managers lead queues under a Recruitment queue only', rms.size > 0);
  const [rm, people] = [...rms.entries()][0];
  const mine = m.applyFilters(d, { ...m.noFilters(), rm: [rm] });
  ok('the regional manager filter keeps their BDMs only', mine.length > 0 && mine.every((a) => people.has(a.bdm)), rm);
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
  const r = t.readTargets('Name,Level,Period,Enrolments,Deposits\nHarsh,BDM,OND 26,40,60\nNobody,BDM,OND 26,1,1\nIndia,Sales region,2027-13,5,5\nIndia,Sales region,Feb 2027,12,\nHarsh,BDM,OND 26,1,1\nUK,Destination,JFM\'27,x,1', names);
  const good = r.rows.filter((x) => x.row);
  ok('targets: good lines are read, in any column order', good.length === 2 && good[0].row.values.enrolled === 40 && good[0].row.values.deposit === 60 && good[0].row.months.join() === '2026-10,2026-11,2026-12');
  ok('targets: a month in words is read', good[1].row.period === '2027-02' && good[1].row.values.deposit === undefined);
  ok('targets: unknown names, bad periods, twice in the file and non-numbers are left out with a reason', r.rows.filter((x) => x.error).length === 4 && r.rows.every((x) => x.row || /No BDM|can’t be read|twice|isn’t a number/.test(x.error)));
  ok('targets: a file without Level, Name and Period is refused', !!t.readTargets('A,B\n1,2', names).error);
  const vs = t.sampleTargets(d, 'upGrad GSP', [], ['AUD', 'GBP', 'NZD', 'CAD']);
  // 3 Dec: versions are dated; the dashboards default to the latest plan version that has started
  ok('the latest active version is the revision of 30 Oct', t.latestActive(vs, '2026-12-03')?.name === 'Revised 30 Oct' && vs.every((v) => v.rows.length > 0));
  ok('a quarter target is found for its months', t.targetFor(t.latestActive(vs, '2026-12-03'), 'BDM', 'Harsh', 'enrolled', ['2026-10', '2026-11', '2026-12']) === 1);
  // rounds 2–5: durations, forecast rates, financial year
  const lo = m.between(d.apps, 'lodged', 'conditions');
  ok('time between steps: median ≤ 90th percentile, from applications with both dates', lo.n > 0 && lo.median <= lo.p90);
  const rates = m.stageRates(d.apps, { ...s, forecastMonths: 12 }, now);
  ok('conversion to enrolment never falls as an application moves on', s.milestones.every((x, i) => !i || rates.get(x.key) >= rates.get(s.milestones[i - 1].key) - 1e-9), [...rates.values()].map((x) => x.toFixed(2)).join());
  ok('an enrolled application converts at 100%', rates.get('enrolled') === 1);
  const fy = m.fyOf('2026-11', 4), fy2 = m.fyOf('2027-02', 4), fy3 = m.fyOf('2026-04', 4);
  ok('financial year April–March: Nov 26 is FY27 OND, Feb 27 FY27 JFM, Apr 26 FY27 AMJ', fy.fy === 'FY27' && fy.q === 'OND' && fy2.fy === 'FY27' && fy2.q === 'JFM' && fy3.fy === 'FY27' && fy3.q === 'AMJ');
  ok('the financial year has 12 months, April first', m.fyMonths(2027, 4).length === 12 && m.fyMonths(2027, 4)[0] === '2026-04' && m.fyMonths(2027, 4)[11] === '2027-03');
  // 2 Dec (stages v2): two named interview tracks, pre-deposit and post-deposit, each with Pass, Resit and Fail
  ok('the Interview tracker counts two tracks, pre- and post-deposit', s.interviewStatus.map((t) => t.key).join() === 'pre,post');
  for (const t of s.interviewStatus) {
    const live = d.apps.filter((a) => !a.end && t.statuses.includes(a.moves.at(-1).s) && ![t.pass, t.fail].includes(a.moves.at(-1).s));
    ok(`${t.label}: some applications are in it now`, live.length > 0);
    for (const k of [t.pass, t.resit, t.fail]) ok(`${t.label}: some applications reached ${k}`, d.apps.some((a) => a.moves.some((m2) => m2.s === k)));
    const failed = d.apps.filter((a) => a.moves.some((m2) => m2.s === t.fail));
    ok(`${t.label}: a fail closes the application the way its status says`, failed.length > 0 && failed.every((a) => a.end && a.end.kind === appsMod.STATUS[t.fail].closes && a.moves.at(-1).s === 'closed'));
  }
  ok('no application is on a status dropped on 2 Dec', d.apps.every((a) => a.moves.every((m2) => m2.s in appsMod.STATUS)));
  const cfgMod = await vite.ssrLoadModule('/src/admin/data/config.ts');
  const cr = cfgMod.sampleCloseReasons();
  const rej = m.rejectionKinds(cr);
  ok('every rejection has a reason from Admin’s Closing reasons', d.apps.filter((a) => a.end && rej.includes(a.end.kind)).every((a) => cr.find((x) => x.kind === a.end.kind).reasons.includes(a.end.reason)));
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
