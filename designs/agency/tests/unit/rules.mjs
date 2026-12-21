// Task rules (Jovial, 9 Nov): every task in My work comes from a kept task rule. Loads the prototype's modules with
// Vite (no browser), runs the rules over the seeded records, and fails if any task exists that no rule produced, names
// a rule that isn't on the list, sits in another queue than its rule sends it to, or goes to someone outside it.
//   cd designs/agency && node tests/unit/rules.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const { sampleCfg } = await vite.ssrLoadModule('/src/admin/config/ConfigPage.tsx');
  const mw = await vite.ssrLoadModule('/src/admin/data/mywork.ts');
  const config = await vite.ssrLoadModule('/src/admin/data/config.ts');
  // 17 Nov (Jovial, after the Finance demo): commission work in two queues, T86–T92 (R134)
  // 30 Nov: T93 and T94 (commission mail, R157) and T95 (an escalated invoice, R160)
  const COMM = ['T86', 'T87', 'T88', 'T89', 'T90', 'T91', 'T92', 'T95', 'T96', 'T97', 'T102', 'T103', 'T104', 'T105', 'T106', 'T111', 'T113', 'T114', 'T98'] // R841 (21 Dec): T114, Finance triggers an application's commission lines; // R756 (21 Dec): T113, a withdrawal's invoiced lines to review;
  // 1 Dec (Finance): a new university also makes T99 (GST and invoicing) and T100 (the IP agreement)
  // 3 Dec (stages v2): T107, the post-deposit interview, beside T54's pre-deposit one
  const KEPT = ['T5', 'T54', 'T107', 'T16', 'T57', 'T20', 'T32', 'T112', 'T110', 'T69', 'T37', 'T108', 'T38', 'T40', 'T41', 'T109', 'T42', 'T27', 'T80', 'T81', 'T99', 'T100', ...COMM];
  const cfg = sampleCfg();
  ok('the task rules are exactly the kept ones', cfg.taskRules.map((r) => r.code).join() === KEPT.join(), cfg.taskRules.map((r) => r.code).join());
  ok('no kinds of work, reminders or requests in the settings', !('kinds' in cfg) && !('ladder' in cfg) && !('requests' in cfg));
  const again = mw.runRules(cfg.taskRules, mw.sampleRecords(), cfg.queues, cfg.regions, cfg.users, cfg.calendars);
  const made = new Set(again.map((t) => t.id));
  const stray = cfg.tasks.filter((t) => !made.has(t.id));
  ok('every task was made by a rule (none written by hand)', stray.length === 0, stray.map((t) => t.title).join('; '));
  const off = cfg.tasks.filter((t) => !KEPT.includes(t.rule));
  ok('every task names a kept rule', off.length === 0, off.map((t) => t.rule).join());
  const wrongQ = cfg.tasks.filter((t) => {
    const r = cfg.taskRules.find((x) => x.code === t.rule);
    return mw.queueFor(r.to, t.region, cfg.queues, cfg.regions)?.id !== t.queue;
  });
  ok('every task is in the queue its rule sends it to', wrongQ.length === 0, wrongQ.map((t) => t.id).join());
  const outside = cfg.tasks.filter((t) => {
    const q = cfg.queues.find((x) => x.id === t.queue);
    // a task left in the queue for a member to take (Commissions: Mail) has no assignee yet
    return t.assignee !== '' && !config.peopleOf(q, cfg.queues).map((id) => cfg.users.find((u) => u.id === id)?.name).includes(t.assignee);
  });
  ok('every assignee is in the task’s queue (or a queue under it, 18 Nov)', outside.length === 0, outside.map((t) => `${t.id} ${t.assignee}`).join());
  // 30 Nov (the Finance checklist, CM-126, CM-132): commission mail and escalated invoices make their tasks
  const t93 = cfg.tasks.filter((t) => t.rule === 'T93'), t94 = cfg.tasks.filter((t) => t.rule === 'T94'), t95 = cfg.tasks.filter((t) => t.rule === 'T95');
  // 2 Dec (Jovial with the commissions team): emails make no tasks: T93 and T94 are off
  ok('14 Dec: commission mail makes no tasks (no T93 or T94 rule)', !t93.length && !t94.length && !cfg.taskRules.some((r) => ['T93', 'T94'].includes(r.code)), `${t93.length} ${t94.length}`);
  ok('T95: an escalated invoice goes to the lead of Commissions: IP lines', t95.length === 1 && t95[0].assignee === 'Suman Verma' && t95[0].title.includes('GSP-WAIK-2026-001'), t95.map((t) => `${t.title} ${t.assignee}`).join('; '));
  const titles = cfg.tasks.filter((t) => /\{\w+\}/.test(t.title));
  ok('every title is its rule’s task, filled in', titles.length === 0, titles.map((t) => t.title).join('; '));
  for (const role of ['gsp', 'globalops', 'institution', 'instops', 'recruitment', 'rpops', 'finance']) {
    const d = await vite.ssrLoadModule(`/src/${role}/work/data.ts`);
    const fn = Object.keys(d).find((k) => /^sample\w+Tasks$/.test(k));
    const ts = d[fn]();
    const bad = ts.filter((t) => !KEPT.includes(t.rule) || !made.has(t.id));
    ok(`${role}: ${ts.length} tasks, each from a kept rule`, bad.length === 0, bad.map((t) => t.title).join('; '));
  }
  const fin = await vite.ssrLoadModule('/src/finance/work/data.ts');
  // 9 Nov (Commissions): T80 and T81 send Finance a task for each accepted RP with no commission record, and each university with no terms
  const fts = fin.sampleIwTasks();
  ok('Finance gets only commission tasks (T80, T81, T99, T100, T86–T98)', fts.length > 0 && fts.every((t) => ['T80', 'T81', 'T99', 'T100', ...COMM].includes(t.rule)), fts.map((t) => t.title).join('; '));
  // 17 Nov: IP work in Commissions: IP lines, RP work in Commissions: RP lines; the same person keeps an IP or an RP
  const ipQ = fts.filter((t) => ['T86', 'T87', 'T88'].includes(t.rule));
  const rpQ = fts.filter((t) => ['T89', 'T90', 'T91', 'T92'].includes(t.rule));
  ok('17 Nov IP work lands in Commissions: IP lines, RP work in Commissions: RP lines', ipQ.length > 0 && rpQ.length > 0 && ipQ.every((t) => t.queue === 'Commissions: IP lines') && rpQ.every((t) => t.queue === 'Commissions: RP lines'), fts.map((t) => `${t.rule} ${t.queue}`).join('; '));
  // 2 Dec (Jovial with the commissions team): commission work lands in its queue unassigned; anyone in it picks it up
  const pooled = fts.filter((t) => ['T80', 'T81', 'T99', 'T100', 'T86', 'T87', 'T88', 'T89', 'T90', 'T91', 'T92', 'T96', 'T97', 'T102', 'T103', 'T104', 'T105', 'T106'].includes(t.rule));
  ok('2 Dec: commission tasks land unassigned in their queue', pooled.length > 0 && pooled.every((t) => t.assignee === ''), pooled.filter((t) => t.assignee).map((t) => `${t.id} ${t.assignee}`).join('; '));
  const t95f = fts.filter((t) => t.rule === 'T95');
  ok('2 Dec: an escalated invoice still goes to the queue’s lead', t95f.length === 1 && t95f[0].assignee === 'Suman Verma');
  // 2 Dec: a setup problem is one task per university and problem, saying what (T88); a university's message about commission (T104)
  // Jovial, 3 Dec: Windsor's 4-month invoice window (seed) makes T105 for its lines closing soon and T106 for one past it
  const t105 = fts.filter((t) => t.rule === 'T105'), t106 = fts.filter((t) => t.rule === 'T106');
  ok('3 Dec: T105 shows for the lines whose invoice window closes soon', t105.length === 1 && /^Invoice University of Windsor before the window closes \(\d+ lines?\)$/.test(t105[0].title) && t105[0].queue === 'Commissions: IP lines', t105.map((t) => `${t.title} ${t.queue}`).join('; '));
  ok('3 Dec: T106 (Claim window passed) for a line past its window, still unclaimed, in Commissions: IP lines', t106.length === 1 && /^Adjust University of Windsor’s lines past the invoice window \(1 line\)$/.test(t106[0].title) && t106[0].queue === 'Commissions: IP lines' && t106[0].assignee === '', t106.map((t) => `${t.title} ${t.queue}`).join('; '));
  {
    const rec = mw.sampleRecords();
    const work = await vite.ssrLoadModule('/src/finance/commission/work.ts');
    const res = work.commLines(rec.comm, rec.apps, rec.students);
    const hit = work.commHits('T106', rec.comm, rec.apps, rec.students)[0];
    const txs = (hit?.txs ?? []).map((id) => res.byId.get(id));
    ok('3 Dec: T106’s lines are exactly the university lines past their window and not invoiced', txs.length > 0 && txs.every((t) => t.side === 'uni' && t.claimLapsed && !t.invoice) && res.txs.filter((t) => t.side === 'uni' && t.claimLapsed).length === txs.length);
    const closed = work.commHits('T106', { ...rec.comm, terms: rec.comm.terms.map((t) => ({ ...t, claimMonths: null })) }, rec.apps, rec.students);
    ok('3 Dec: no invoice window, no T106', closed.length === 0);
  }
  const t88 = fts.filter((t) => t.rule === 'T88');
  ok('2 Dec: T88 names the university and the problem', t88.length > 0 && t88.every((t) => /^Fix .+’s commission setup: .+ \(\d+ applications?\)$/.test(t.title)), t88.map((t) => t.title).join('; '));
  // 3 Dec (Jovial): a university writing about commission is a notification, not a task: T104 is off
  const t104 = fts.filter((t) => t.rule === 'T104');
  ok('3 Dec: T104 is off, so a university’s chat message about commission makes no task', t104.length === 0 && cfg.taskRules.find((r) => r.code === 'T104').on === false, t104.map((t) => t.title).join('; '));
  // 2 Dec (F46/Q19): an application reaching Student enrolled makes one Check all lines task, linked to it (T102)
  const rec102 = mw.sampleRecords();
  const before102 = mw.runRules(cfg.taskRules, rec102, cfg.queues, cfg.regions, cfg.users, cfg.calendars).filter((t) => t.rule === 'T102').length;
  const pick = rec102.apps.find((a) => a.status !== 'enrolled');
  const enrolled = { ...rec102, apps: rec102.apps.map((a) => (a === pick ? { ...a, status: 'enrolled', since: Date.now() } : a)) };
  const t102 = mw.runRules(cfg.taskRules, enrolled, cfg.queues, cfg.regions, cfg.users, cfg.calendars).filter((t) => t.rule === 'T102');
  ok('2 Dec: Student enrolled makes one Check all lines task for the application (T102)', t102.length === before102 + 1 && t102.some((t) => t.link?.id === pick.id && t.title.startsWith('Check all lines created for') && t.queue === 'q-comm-ip' && !t.assignee), t102.map((t) => `${t.title} ${t.queue} ${t.assignee}`).join('; '));
  // 2 Dec (F49, Q14): emails make no tasks
  ok('14 Dec: T93 and T94 are gone', !cfg.taskRules.some((r) => ['T93', 'T94'].includes(r.code)));
  // 9 Dec (Jovial, audit answers): T27 is on, so an unlinked mail has an owner in Global Admissions
  ok('9 Dec: T27 is on', cfg.taskRules.find((r) => r.code === 'T27').on !== false);
  ok('9 Dec: an unlinked inbox mail makes a T27 task', again.filter((t) => t.rule === 'T27').every((t) => t.queue === 'q-global-admissions'), again.filter((t) => t.rule === 'T27').length);
  // 11 Nov (Jovial): no T82 to T85 (17 Nov: commission work is T86–T92 instead)
  ok('No task rule T82 to T85', !fts.some((t) => ['T82', 'T83', 'T84', 'T85'].includes(t.rule)));
  // 10 Nov (Q36): a task completed early doesn't come back for that record
  const one = again[0];
  const rerun = mw.runRules(cfg.taskRules, mw.sampleRecords(), cfg.queues, cfg.regions, cfg.users, cfg.calendars, Date.now(), new Set([one.id]));
  ok('a task completed early is not made again for its record', !rerun.some((t) => t.id === one.id) && rerun.length === again.length - 1);
  // 10 Nov (Q37): a rule switched off makes no new tasks
  const switchedOff = cfg.taskRules.map((r) => (r.code === one.rule ? { ...r, on: false } : r));
  ok('a rule switched off makes no new tasks', !mw.runRules(switchedOff, mw.sampleRecords(), cfg.queues, cfg.regions, cfg.users, cfg.calendars).some((t) => t.rule === one.rule));
  // 10 Nov (Q38): Waiting on others is worked out from the records: applications with the RP or the university
  const { STATUS } = await vite.ssrLoadModule('/src/data/applications.ts');
  ok('no hand-written waits are left', !('sampleWaits' in mw));
  const recs = mw.sampleRecords();
  const ws = mw.waitsFor(undefined, recs);
  const wantW = recs.apps.filter((a) => ['you', 'uni'].includes(STATUS[a.status].owner));
  ok('Waiting on others lists every application with the RP or the university, and only those', ws.length === wantW.length && ws.every((w) => wantW.some((a) => a.id === w.ref)), `${ws.length} vs ${wantW.length}`);
  ok('a wait has no time left (the GSP clock is paused)', ws.every((w) => w.left === null));
  const gw = await vite.ssrLoadModule('/src/gsp/work/data.ts');
  const qW = gw.sampleGwWaits();
  ok('Admissions sees only its own queue’s waits', qW.length > 0 && qW.length <= ws.length && qW.every((w) => ws.some((x) => x.ref === w.ref)), `${qW.length}`);
  // 10 Nov (Q33): every sales region that takes work has an Admissions queue
  const noQ = cfg.regions.filter((r) => r.countries.length && !r.queue);
  ok('every sales region with countries has an Admissions queue', noQ.length === 0, noQ.map((r) => r.name).join());

  // 21 Dec (Jovial): Sales Regions no longer pick a Recruitment queue; RP tasks (T37) go to the Recruitment queue set to the region (Work › Queues)
  const recOf = (r) => config.recruitmentQueueOf(r.name, cfg.queues);
  const noR = cfg.regions.filter((r) => r.countries.length && !recOf(r));
  ok('every sales region with countries has a Recruitment queue', noR.length === 0, noR.map((r) => r.name).join());
  const viet = recOf(cfg.regions.find((r) => r.name === 'Vietnam'));
  ok('Vietnam’s RP tasks go to its own Recruitment queue', viet?.region === 'Vietnam' && viet.type === 'Recruitment', viet?.name);
  const renamed = cfg.queues.map((q) => (q.id === viet.id ? { ...q, name: 'Vietnam BD team' } : q));
  ok('a renamed Recruitment queue still gets its region’s RP tasks', mw.queueFor('region:Recruitment', 'Vietnam', renamed, cfg.regions)?.id === viet.id);
  const moved = cfg.queues.map((q) => (q.id === viet.id ? { ...q, region: 'Global' } : q));
  ok('a region with no Recruitment queue set to it uses Rest of world Recruitment', mw.queueFor('region:Recruitment', 'Vietnam', moved, cfg.regions)?.name === 'Rest of world Recruitment');
  ok('Sales regions keep no recruitment queue of their own', cfg.regions.every((r) => !('recruitment' in r)));

  // 18 Nov (Jovial): India's regional queues sit under India Recruitment; its leader's queue holds their people
  const indiaRec = cfg.queues.find((q) => q.id === 'q-rec-india');
  const kids = cfg.queues.filter((q) => q.parent === 'q-rec-india');
  ok('India Recruitment has regional queues under it', kids.length >= 3);
  const inIndia = config.peopleOf(indiaRec, cfg.queues);
  ok('a parent queue holds its regional managers and their BDMs', kids.every((k) => inIndia.includes(k.lead) && k.members.every((m) => inIndia.includes(m))));
  ok('queueTree never loops on a cycle', config.queueTree({ ...indiaRec, parent: kids[0].id }, cfg.queues.map((q) => (q.id === indiaRec.id ? { ...q, parent: kids[0].id } : q))).length === kids.length + 1);
  // 19 Nov (Jovial): an application reassigned by its queue's leader or a member: all its tasks go to that person
  {
    const mw = await vite.ssrLoadModule('/src/admin/data/mywork.ts');
    const am = await vite.ssrLoadModule('/src/data/applications.ts');
    const apps = am.sampleApplications();
    const t0 = mw.tasksFor(apps);
    const appTask = t0.find((t) => apps.some((a) => a.id === t.ref));
    const a = apps.find((x) => x.id === appTask.ref);
    const al = mw.allocationOf(a, apps, t0);
    ok('an application is allocated to the person its open tasks are with', al && al.to === appTask.assignee && al.team.includes(al.to), JSON.stringify(al));
    const other = al.team.find((p) => p !== al.to);
    const apps2 = apps.map((x) => (x.id === a.id ? { ...x, officer: other } : x));
    const t2 = mw.tasksFor(apps2);
    ok('reassigned: every open task of the application goes to the new person', t2.filter((t) => t.ref === a.id).every((t) => t.assignee === other) && mw.allocationOf(apps2.find((x) => x.id === a.id), apps2, t2).to === other);
    ok('reassigning one application moves no other application', t2.filter((t) => t.ref !== a.id).every((t) => t.assignee === t0.find((x) => x.id === t.id)?.assignee));
    const apps3 = apps.map((x) => (x.id === a.id ? { ...x, officer: 'Someone Not In The Queue' } : x));
    ok('someone outside the queue is never given its tasks', mw.tasksFor(apps3).filter((t) => t.ref === a.id).every((t) => t.assignee === appTask.assignee));
    const waiting = apps.find((x) => !t0.some((t) => t.ref === x.id));
    const alw = waiting && mw.allocationOf(waiting, apps, t0);
    ok('an application with no open task still has a queue and a team', !waiting || (alw && alw.queue && alw.team.length > 0), JSON.stringify(alw));
  }

  // QA round 3 (B7): the SLA clock, the same for every role. A task is due when its rule's wait and SLA in working hours
  // run out on its calendar, counted from when its condition started; it reads Breached once that moment has passed.
  {
    const cal = cfg.calendars.find((c) => c.id === 'cal-monfri');
    const t = (iso) => new Date(iso).getTime();
    const H = 3_600_000;
    ok('SLA: 9 working hours from Mon 09:30 end at Mon 18:30', mw.addWorkingHours(t('2026-11-30T09:30'), 9, cal) === t('2026-11-30T18:30'));
    ok('SLA: 2 working hours from Fri 17:30 end on Mon 10:30', mw.addWorkingHours(t('2026-12-04T17:30'), 2, cal) === t('2026-12-07T10:30'));
    ok('SLA: a weekend start counts from Monday', mw.addWorkingHours(t('2026-12-05T11:00'), 1, cal) === t('2026-12-07T10:30'));
    ok('SLA: a holiday is skipped (Christmas, Fri 25 Dec)', mw.addWorkingHours(t('2026-12-24T18:00'), 1, cal) === t('2026-12-28T10:00'));
    ok('SLA: working hours to the due time give back the hours added', [1, 9, 23, 45, 90].every((h) => Math.abs(mw.workingHoursExact(t('2026-11-10T14:15'), mw.addWorkingHours(t('2026-11-10T14:15'), h, cal), cal) - h) < 1e-9));
    const now = t('2026-12-02T12:00');
    const task = (due) => ({ sla: 45, waited: 0, due, cal: cal.id });
    ok('SLA: due on 10 Nov reads Breached on 2 Dec (the QA case)', mw.taskStanding(task(t('2026-11-10T14:15')), now) === 'late' && /^Late by \d+ working days$/.test(mw.slaLine(task(t('2026-11-10T14:15')), now)), mw.slaLine(task(t('2026-11-10T14:15')), now));
    ok('SLA: due later today reads Due soon, with the time', mw.taskStanding(task(t('2026-12-02T16:30')), now) === 'soon' && mw.slaLine(task(t('2026-12-02T16:30')), now) === 'Due today, 4:30 pm', mw.slaLine(task(t('2026-12-02T16:30')), now));
    ok('SLA: due tomorrow morning is Due soon (under a working day left)', mw.taskStanding(task(t('2026-12-03T10:30')), now) === 'soon' && mw.slaLine(task(t('2026-12-03T10:30')), now).startsWith('Due tomorrow'));
    ok('SLA: due in three working days is On track, with its day', mw.taskStanding(task(t('2026-12-07T15:00')), now) === 'track' && mw.slaLine(task(t('2026-12-07T15:00')), now) === 'Due Mon 7 Dec', mw.slaLine(task(t('2026-12-07T15:00')), now));
    ok('SLA: due a minute ago is Breached, never "0 working hours"', mw.taskStanding(task(now - 60_000), now) === 'late' && !/\b0 working/.test(mw.slaLine(task(now - 60_000), now)), mw.slaLine(task(now - 60_000), now));
    ok('SLA: a done task reads Done in time or late from its own clock', mw.slaLine({ ...task(now - H), done: true, waited: 50 }, now) === 'Done 5 working hours late' && mw.slaLine({ ...task(now), done: true, waited: 10 }, now) === 'Done in time');
    // every seeded task, in every role: its due time is its start plus its wait and SLA, and its standing follows it
    const runNow = Date.now();
    const seeded = mw.runRules(cfg.taskRules, mw.sampleRecords(), cfg.queues, cfg.regions, cfg.users, cfg.calendars, runNow);
    ok('SLA: every task has a due time', seeded.length > 0 && seeded.every((x) => Number.isFinite(x.due) && x.cal));
    const wrong = seeded.filter((x) => (mw.taskStanding(x, runNow) === 'late') !== x.due <= runNow);
    ok('SLA: a task is Breached exactly when its due time has passed', wrong.length === 0, wrong.map((x) => x.id).join());
    const behind = seeded.filter((x) => x.waited > x.sla && mw.taskStanding(x, runNow) !== 'late');
    ok('SLA: a task that waited longer than its SLA is Breached', behind.length === 0, behind.map((x) => x.id).join());
    const zero = seeded.filter((x) => /\b0 working|Due in/.test(mw.slaLine(x, runNow)));
    ok('SLA: no task reads "0 working hours" or a count-down', zero.length === 0, zero.map((x) => `${x.id}: ${mw.slaLine(x, runNow)}`).join('; '));
    const past = seeded.filter((x) => mw.taskStanding(x, runNow) !== 'late' && x.due < runNow);
    ok('SLA: no open task shows a due date in the past', past.length === 0, past.map((x) => x.id).join());
    for (const role of ['gsp', 'globalops', 'institution', 'instops', 'recruitment', 'rpops', 'finance']) {
      const d = await vite.ssrLoadModule(`/src/${role}/work/data.ts`);
      const fn = Object.keys(d).find((k) => /^sample\w+Tasks$/.test(k));
      const ts = d[fn]();
      const bad = ts.filter((x) => !Number.isFinite(x.due) || (d.standingOf(x) === 'late') !== x.due <= Date.now());
      ok(`SLA: ${role} reads the shared clock`, bad.length === 0 && !('dueDate' in d), bad.map((x) => x.id).join());
    }
  }

  // Jovial, 3 Dec (reverses QA round 3's S7, R211): anyone in a queue sets a task's assignee, to anyone in the queue
  {
    const q = cfg.queues.find((x) => x.id === 'q-comm-ip');
    const lead = cfg.users.find((u) => u.id === q.lead);
    const member = cfg.users.find((u) => q.members.includes(u.id) && u.id !== q.lead);
    ok('Assignee: the queue’s lead can set it', mw.canSetAssignee('q-comm-ip', lead.name, cfg.queues, cfg.users) && mw.canSetAssignee(q.name, lead.name, cfg.queues, cfg.users));
    ok('Assignee: a member who isn’t the lead can set it too', mw.canSetAssignee('q-comm-ip', member.name, cfg.queues, cfg.users), member.name);
    ok('Assignee: someone outside the queue cannot', !mw.canSetAssignee('q-comm-ip', 'Someone Else', cfg.queues, cfg.users));
    const crew = mw.queueMembers('q-comm-ip', cfg.queues, cfg.users);
    ok('Assignee: the choices are the queue’s people from the queue settings, the lead first', crew.lead === lead.name && crew.names[0] === lead.name && q.members.every((id) => crew.names.includes(cfg.users.find((u) => u.id === id).name)) && crew.names.length === new Set([q.lead, ...q.members]).size, crew.names.join(', '));
    const off = cfg.users.map((u) => (u.id === member.id ? { ...u, status: 'Deactivated' } : u));
    ok('Assignee: a deactivated member isn’t offered and can’t set it', !mw.queueMembers('q-comm-ip', cfg.queues, off).names.includes(member.name) && !mw.canSetAssignee('q-comm-ip', member.name, cfg.queues, off));
    const added = cfg.queues.map((x) => (x.id === q.id ? { ...x, members: [...x.members, cfg.users.find((u) => u.name === 'Lav Likhi').id] } : x));
    ok('Assignee: follows the queue settings when someone joins', mw.canSetAssignee('q-comm-ip', 'Lav Likhi', added, cfg.users) && !mw.canSetAssignee('q-comm-ip', 'Lav Likhi', cfg.queues, cfg.users));
    ok('Queues: a person in several queues has each (Rhythm in both commission queues)', ['Commissions: IP lines', 'Commissions: RP lines'].every((n) => mw.queuesOf('Rhythm Jain', cfg.queues, cfg.users).includes(n)), mw.queuesOf('Rhythm Jain', cfg.queues, cfg.users).join(', '));
    const { assigneeOptions } = await vite.ssrLoadModule('/src/components/work/Assignee.tsx');
    const opts = assigneeOptions(crew.names, 'Rhythm Jain', crew.lead, '', q.name);
    ok('Assignee: the dropdown lists Unassigned and Me first, then the queue’s other people', opts[0].value === '' && opts[0].label === 'Unassigned' && opts[1].value === 'Rhythm Jain' && opts[1].label === 'Me' && opts.length === crew.names.length + 1 && opts.slice(2).every((o) => crew.names.includes(o.value)), opts.map((o) => o.label).join(', '));
    // the lead still clears an escalation (T95)
    ok('Escalation: only the queue’s lead clears it (isQueueLead)', mw.isQueueLead('q-comm-ip', lead.name, cfg.queues, cfg.users) && !mw.isQueueLead('q-comm-ip', member.name, cfg.queues, cfg.users));
    ok('Anna is Anna Ocampo (3 Dec)', cfg.users.some((u) => u.name === 'Anna Ocampo') && !cfg.users.some((u) => u.name === 'Anna') && crew.names.includes('Anna Ocampo'));
  }

  // QA round 3 (S8) and 3 Dec: a university's chat message about commission notifies Commissions: IP lines (N28), from the chat
  // only (an email placed in the chat doesn't), with the words in the commission settings; no task
  {
    const rec = mw.sampleRecords();
    const { chatMentionNotes, mentionWords } = await vite.ssrLoadModule('/src/finance/commission/mentions.ts');
    const S = rec.comm.settings;
    // Jovial, 10 Dec: the setting is gone from Settings and the sample has no words, so nobody is notified
    ok('N28 (10 Dec): off: no words in the settings', !(S.chatAlert?.words ?? []).length);
    ok('N28 (10 Dec): off: no university chat message notifies anyone', chatMentionNotes(rec.apps, rec.students, S, 'Rhythm Jain').length === 0);
    const on = { ...S, chatAlert: { words: ['commission', 'invoice', 'remittance'], queue: 'q-comm-ip' } };
    const notes = chatMentionNotes(rec.apps, rec.students, on, 'Rhythm Jain');
    ok('N28: with words set, a university’s chat message about commission notifies a member of the queue', notes.length > 0 && notes.every((n) => n.kind === 'chat' && n.to?.app), notes.map((n) => n.title).join('; '));
    ok('N28: …and nobody outside it', chatMentionNotes(rec.apps, rec.students, on, 'Monika Shukla').length === 0);
    const viaMail = rec.apps.map((a) => ({ ...a, chat: a.chat.map((m) => (m.from === 'uni' ? { ...m, via: 'email' } : m)) }));
    ok('N28: the same words in an email placed in the chat notify no one', chatMentionNotes(viaMail, rec.students, on, 'Rhythm Jain').length === 0);
    ok('N28: whole words from the settings, plurals too', mentionWords('Two invoices are due', ['invoice']).length === 1 && mentionWords('We reinvoiced it', ['invoice']).length === 0 && mentionWords('commission', []).length === 0);
    ok('N28: no words in the settings, no notification', chatMentionNotes(rec.apps, rec.students, { ...S, chatAlert: { words: [], queue: 'q-comm-ip' } }, 'Rhythm Jain').length === 0);
    const all = mw.runRules(cfg.taskRules, rec, cfg.queues, cfg.regions, cfg.users, cfg.calendars);
    ok('N28: and no task for it', !all.some((t) => t.rule === 'T104'));
  }

  // 3 Dec: the chat's Request document lists come from Admin (Document configuration's request categories)
  {
    const before = config.currentRequestDocs();
    ok('Request docs: Admin’s request categories are what the chat offers', JSON.stringify(cfg.categories) === JSON.stringify(before));
    config.publishRequestDocs([...before, 'Proof of address']);
    ok('Request docs: a category Admin adds is offered next', config.currentRequestDocs().includes('Proof of address'));
    config.publishRequestDocs(before);
  }

  // Jovial, 17 Dec: Deferred with no later intake, asked from Change status, makes the Institution team's task (T109)
  {
    const rec = mw.sampleRecords();
    const a = rec.apps.find((x) => x.id === 'GSP-23944');
    const asked = { ...rec, apps: rec.apps.map((x) => (x === a ? { ...x, deferAsked: { at: Date.now(), by: 'Test' } } : x)) };
    const t109 = (r) => mw.runRules(cfg.taskRules, r, cfg.queues, cfg.regions, cfg.users, cfg.calendars).filter((t) => t.rule === 'T109');
    const made = t109(asked).filter((t) => !t109(rec).some((o) => o.id === t.id));
    ok('T109: asking the Institution team for an intake on GSP-23944 makes its IP Ops task', made.length === 1 && made[0].queue === 'q-ip-ops' && /Add the next intake for/.test(made[0].title), JSON.stringify(made.map((t) => [t.queue, t.title])));
  }

  // QA round 3 (S6): T95 follows the invoice's latest follow-up, and closes when the lead clears it
  {
    const rec = mw.sampleRecords();
    const f = rec.comm.followUps.find((x) => x.escalate);
    const cleared = { ...rec, comm: { ...rec.comm, followUps: [...rec.comm.followUps, { ...f, escalate: false, at: f.at + 1000 }] } };
    const t95 = (r) => mw.runRules(cfg.taskRules, r, cfg.queues, cfg.regions, cfg.users, cfg.calendars).filter((t) => t.rule === 'T95');
    ok('T95: an escalated invoice makes the task, a later follow-up that clears it closes it', t95(rec).length === 1 && t95(cleared).length === 0);
  }
} finally {
  await vite.close();
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
