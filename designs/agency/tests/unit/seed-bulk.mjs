// R430 (Jovial, 4 Dec: "dashboard data should come from real data"): the seeded partners, students and applications
// are records in the portal's own stores, and they follow the portal's rules (statuses, closing, deferral, Admin's
// regions, queues and reasons). Nothing derived is stored on them.
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => (cond ? pass++ : (fail++, console.log('FAIL', name, more)));
try {
  const L = (p) => vite.ssrLoadModule(p);
  const A = await L('/src/data/applications.ts');
  const bulk = await L('/src/data/seedBulk.ts');
  const seedRps = await L('/src/data/seedRps.ts');
  const recs = await L('/src/institution/data/records.ts');
  const ops = await L('/src/rpops/records/data.ts');
  const cfg = await L('/src/admin/data/config.ts');
  const pa = await L('/src/data/partnerApps.ts');
  const users = cfg.sampleUsers(); const queues = cfg.sampleQueues(users); const regions = cfg.sampleRegions(queues);
  const nameOf = (id) => users.find((u) => u.id === id)?.name;
  const reasons = Object.fromEntries(cfg.sampleCloseReasons().map((x) => [x.kind, x.reasons]));
  const rps = seedRps.bulkRps();
  const apps = bulk.bulkApplications();
  const students = bulk.bulkStudents('me');

  ok('about 40 partners in every store', recs.sampleRps().length === 15 + seedRps.BULK_RPS && ops.sampleOps().length === recs.sampleRps().length, String(recs.sampleRps().length));
  ok('about 800 applications and 500 students', apps.length >= seedRps.BULK_RPS * 0 + bulk.BULK_APPS && students.length > 400, `${apps.length} / ${students.length}`);
  ok('GSP’s roles load them', pa.gspApplications().length === apps.length + A.sampleApplications().length + pa.partnerApplications().length);
  ok('the same records on every call (repeatable)', JSON.stringify(bulk.bulkApplications().slice(0, 5)) === JSON.stringify(apps.slice(0, 5)));
  ok('IDs unique, after the hand-written ones', new Set(apps.map((a) => a.id)).size === apps.length && apps.every((a) => +a.id.slice(4) > 25000));

  // partners: from Admin's regions and queues
  const work = seedRps.partnerRegions(regions, queues);
  ok('every partner sits in one of Admin’s regions, in one of its countries', rps.every((r) => work.some((g) => g.name === r.region && g.countries.includes(r.country))));
  ok('…its region is the one RP Ops and Finance read for its country', rps.every((r) => ops.regionOf(r.country) === r.region), rps.filter((r) => ops.regionOf(r.country) !== r.region).map((r) => `${r.name}:${r.region}/${ops.regionOf(r.country)}`).join());
  ok('…its BDM is in its region’s Recruitment queue', rps.every((r) => { const g = work.find((x) => x.name === r.region); const q = cfg.recruitmentQueueOf(g.name, queues); return cfg.peopleOf(q, queues).map(nameOf).includes(r.bdm); }));
  ok('…its Admissions contact leads its region’s Admissions queue', rps.every((r) => { const g = work.find((x) => x.name === r.region); return nameOf(queues.find((x) => x.id === g.queue).lead) === r.admissions; }));
  ok('partners spread over several regions', new Set(rps.map((r) => r.region)).size >= 5);
  ok('a dormant partner sent nothing in the last six months', rps.filter((r) => r.status === 'Dormant').every((r) => apps.filter((a) => a.rp === r.name).every((a) => a.deferredFrom || Date.now() - a.created > 180 * 86_400_000)));

  // applications: the portal's rules
  const byId = new Map(apps.map((a) => [a.id, a]));
  const breaks = [];
  for (const a of apps) {
    const m = a.moves;
    const why = (t) => breaks.push(`${a.id}: ${t}`);
    if (!m?.length) { why('no moves'); continue; }
    if (a.deferredFrom) { const o = byId.get(a.deferredFrom); if (m[0].s !== A.DEFER_RESTART || !o || o.deferredTo !== a.id || o.end?.kind !== A.DEFER_KIND || o.end.at !== a.created) why('a deferral copy without its original'); }
    else if (m[0].s !== 'docs') why('doesn’t start at Waiting for documents');
    if (m[0].at !== a.created) why('first move isn’t the day it was made');
    let stage = -1;
    m.forEach((x, i) => {
      if (i && x.at < m[i - 1].at) why('moves out of order');
      const prev = i ? m[i - 1].s : undefined;
      if (prev === 'closed' || prev === 'enrolled') why('a move after the end');
      if (prev && prev !== 'closed' && A.STATUS[prev].closes && x.s !== 'closed') why(`${prev} doesn’t close it`);
      if (x.s === 'closed') return;
      if (A.STATUS[x.s].stage < stage) why('moves back a stage');
      stage = Math.max(stage, A.STATUS[x.s].stage);
    });
    const last = m[m.length - 1];
    if (a.status !== last.s || a.since !== last.at) why('status isn’t its last move');
    if ((last.s === 'closed') !== !!a.end) why('closed without how');
    if (a.end) {
      const before = m[m.length - 2]?.s;
      if (!before || !A.CLOSE_AT[A.STATUS[before].stage].includes(a.end.kind)) why(`${a.end.kind} isn’t a way to close at ${before}`);
      if (a.end.stage !== A.STATUS[before].stage) why('end stage');
      if (!(reasons[a.end.kind] ?? [cfg.OTHER_REASON]).includes(a.end.reason)) why(`“${a.end.reason}” isn’t Admin’s reason for ${a.end.kind}`);
      if (a.end.kind === A.DEFER_KIND && byId.get(a.deferredTo)?.deferredFrom !== a.id) why('Deferred without its copy');
    }
    const accepted = m.some((x) => x.s !== 'closed' && A.STATUS[x.s].stage >= A.STATUS.acceptrec.stage);
    if (!!a.fees !== (accepted && !a.deferredFrom)) why('fees without an accepted offer, or the other way');
    if (a.fees && a.fees.tuition !== A.courseOf(a).tuition) why('fee isn’t the course’s');
    if (!a.intake.match(/^[A-Z][a-z]{2} \d{4}$/)) why('intake isn’t “Mon YYYY”');
  }
  ok('every application follows the portal’s rules', !breaks.length, breaks.slice(0, 5).join(' | '));
  ok('some defer, some enrol, some close, some are in flight', apps.some((a) => a.deferredFrom) && apps.some((a) => a.status === 'enrolled') && apps.some((a) => a.status === 'closed' && a.end.kind !== A.DEFER_KIND) && apps.some((a) => !['closed', 'enrolled'].includes(a.status)));
  ok('every application’s RP is a partner record; its BDM the partner’s', apps.every((a) => { const r = rps.find((x) => x.name === a.rp); return r && a.bdm === r.bdm; }));
  ok('every application’s student is a student record of the same partner', apps.every((a) => students.find((s) => s.id === a.studentId)?.rp === a.rp));
  ok('every course is in the catalogue', apps.every((a) => !!A.courseOf(a)));
  ok('GSP’s steps are by people in the partner’s region’s Admissions queue', apps.every((a) => { const r = rps.find((x) => x.name === a.rp); const g = work.find((x) => x.name === r.region); const ppl = cfg.peopleOf(queues.find((q) => q.id === g.queue), queues).map(nameOf); return a.history.filter((h) => h.who === 'gsp').every((h) => ppl.includes(h.by)); }));
  ok('nothing derived is stored: no tasks, lines, counts or commission on a record', apps.every((a) => !('commission' in a) && !('tasks' in a) && !('lines' in a)) && rps.every((r) => !('apps' in r)));
} catch (e) { fail++; console.log('FAIL (threw)', e); }
await vite.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
