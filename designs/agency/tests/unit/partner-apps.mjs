// QA round 3 (2 Dec), fix-data: other recruitment partners' applications (B8), a notice's RPs by sales region (B9),
// and the Inbox's category suggestion (S18).
// - B8: every commission enrolment Finance's seed holds for another RP is an application GSP holds too, with the same
//   student, course and fees; the lines are the same lines (made once, not twice); each RP shows a spread of places.
// - B9: who may use a notice is the engine's own rule: listed RPs and every RP in its sales regions.
// - S18: the category suggestion weighs the subject and whole words, from the categories' own words.
//   cd designs/agency && node tests/unit/partner-apps.mjs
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
  const bulk = await vite.ssrLoadModule('/src/data/seedBulk.ts');
  const partner = await vite.ssrLoadModule('/src/data/partnerApps.ts');
  const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
  const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
  const counts = await vite.ssrLoadModule('/src/components/AppCounts.tsx');
  const config = await vite.ssrLoadModule('/src/admin/data/config.ts');
  const mailbox = await vite.ssrLoadModule('/src/data/mailbox.ts');
  const TODAY = '2026-12-02';
  const ctx = store.ctxOf(TODAY);

  /* ---------- B8 ---------- */
  const home = appsMod.sampleApplications();
  const homeStudents = studentsMod.sampleStudents('');
  const apps = partner.gspApplications();
  const students = partner.gspStudents('');
  const ids = apps.map((a) => a.id);
  ok('B8 application IDs are unique', new Set(ids).size === ids.length, ids.filter((x, i) => ids.indexOf(x) !== i).join());
  const sids = students.map((s) => s.id);
  ok('B8 student IDs are unique', new Set(sids).size === sids.length);
  ok('B8 every application has its student', apps.every((a) => students.some((s) => s.id === a.studentId)), apps.filter((a) => !students.some((s) => s.id === a.studentId)).map((a) => a.id).join());
  ok('B8 every partner application and student names its RP', partner.partnerApplications().every((a) => !!a.rp) && partner.partnerStudents('').every((s) => !!s.rp));
  const enrols = seed.sampleEnrolments().filter((e) => e.rp !== 'rp-horizon');
  const missing = enrols.filter((e) => !apps.some((a) => a.id === e.app));
  ok('B8 every other RP’s commission enrolment is an application GSP holds', !missing.length, missing.map((e) => e.app).join());
  const off = enrols.filter((e) => {
    const a = apps.find((x) => x.id === e.app);
    const s = a && students.find((x) => x.id === a.studentId);
    return !a || a.courseId !== e.course || a.intake !== e.intake || (s && studentsMod.fullName(s) !== e.student) || JSON.stringify(a.fees) !== JSON.stringify(e.fees);
  });
  ok('B8 …with the same student, course, intake and fees', !off.length, off.map((e) => e.app).join());

  // the lines: seed only (as before) against seed plus every application GSP holds
  const before = engine.compute(engine.settleAll(seed.sampleComm(), ctx, store.enrolmentsOf(home, homeStudents)), ctx, store.enrolmentsOf(home, homeStudents));
  const extra = store.enrolmentsOf(apps, students);
  const after = engine.compute(engine.settleAll(seed.sampleComm(), ctx, extra), ctx, extra);
  const key = (t) => `${t.id}|${t.app}|${t.side}|${t.amount}|${t.currency}|${t.status}|${t.due}`;
  const a1 = before.txs.map(key).sort();
  const a2 = after.txs.map(key).sort();
  const gone = a1.filter((x) => !a2.includes(x));
  const added = a2.filter((x) => !a1.includes(x));
  ok('B8 the commission lines are the same lines, none changed (their IDs too)', !gone.length, `gone ${gone.slice(0, 3).join('; ')}`);
  // R430 (4 Dec): the seeded partners' applications add their own lines, worked out by the engine; nothing else is added
  const bulkIds = new Set(bulk.bulkApplications().map((a) => a.id));
  ok('R430 the lines added are the seeded partners’ applications’ own', added.length > 0 && added.every((x) => bulkIds.has(x.split('|')[1])), added.filter((x) => !bulkIds.has(x.split('|')[1])).slice(0, 3).join('; '));
  // made once: one application (one student) per set of lines, never a commission record and an application both
  const appsWithLines = new Set(after.txs.map((t) => t.app));
  const byStudent = new Map();
  for (const a of apps.filter((x) => appsWithLines.has(x.id))) {
    const s = students.find((x) => x.id === a.studentId);
    const k = `${a.rp ?? 'home'}|${s ? studentsMod.fullName(s) : a.studentId}|${a.courseId}`;
    byStudent.set(k, [...(byStudent.get(k) ?? []), a.id]);
  }
  const twice = [...byStudent.entries()].filter(([, v]) => v.length > 1);
  ok('B8 no student’s lines come from two applications', !twice.length, twice.map(([k, v]) => `${k}: ${v.join()}`).join('; '));
  const enrolKeys = new Set([...extra.map((e) => e.app), ...seed.sampleEnrolments().map((e) => e.app)]);
  ok('B8 no enrolment is made twice', after.txs.every((t) => enrolKeys.has(t.app)) && new Set(extra.map((e) => e.app)).size === extra.length);

  // the counts on Recruitment partners: every RP the QA saw at 0 has a spread
  const groups = config.sampleAppCountGroups();
  for (const rp of ['Capital Career Abroad', 'Saigon Bridge Education', 'Himalayan Study Centre']) {
    const mine = apps.filter((a) => a.rp === rp);
    const by = Object.fromEntries(groups.map((g) => [g.label, mine.filter((a) => counts.groupOf(a, groups) === g.label).length]));
    ok(`B8 ${rp}: applications in every group (${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(', ')})`, groups.every((g) => by[g.label] > 0));
    const rpId = ctx.rps.find((r) => r.name === rp)?.id;
    const commenced = new Set(mine.filter((a) => a.status === 'enrolled' || (a.end && a.end.stage >= appsMod.STATUS.enrolled.stage)).map((a) => a.id));
    const earning = new Set(after.txs.filter((t) => t.rp === rpId).map((t) => t.app));
    ok(`B8 ${rp}: every application with lines is one it holds, enrolled`, [...earning].every((x) => commenced.has(x)), [...earning].filter((x) => !commenced.has(x)).join());
  }
  ok('B8 the agency’s own seed has none of the other partners’', home.every((a) => !a.rp) && homeStudents.every((s) => !s.rp));

  /* ---------- B9 ---------- */
  const rps = ctx.rps;
  const pokhara = rps.find((r) => r.id === 'rp-pokhara');
  const n = { rps: ['rp-horizon', 'rp-saigon'], regions: [pokhara.region, 'Sri Lanka'] };
  const who = engine.noticeRpsOf(n, rps, seed.sampleComm().settings.regionGroups);
  ok('B9 a notice’s RPs: its listed ones first', who[0].id === 'rp-horizon' && who[1].id === 'rp-saigon' && who.slice(0, 2).every((x) => x.via === 'listed'));
  ok(`B9 …and every RP in its sales regions (${who.filter((x) => x.via === 'region').map((x) => x.rp.name).join(', ')})`, who.some((x) => x.id === 'rp-pokhara' && x.via === 'region'));
  const e = { app: 'X', student: 'x', rp: 'rp-pokhara', course: 'cqu-1', intake: 'Mar 2026', enrolled: TODAY, created: TODAY };
  const nt = { ...n, issued: true, starts: '2026-01-01', ends: '2027-12-31', dests: [], unis: [], levels: [], removed: [] };
  const uni = ctx.unis.find((u) => u.id === 'cqu');
  ok('B9 the engine covers that RP’s enrolment by the same rule', engine.noticeCovers(nt, e, uni, 'Bachelor’s degree', pokhara, seed.sampleComm().settings.regionGroups));
  const allIn = rps.filter((r) => n.rps.includes(r.id) || engine.noticeCovers(nt, { ...e, rp: r.id }, uni, 'Bachelor’s degree', r, seed.sampleComm().settings.regionGroups));
  ok('B9 the list is exactly who the engine covers', allIn.length === who.length && allIn.every((r) => who.some((x) => x.id === r.id)), `${allIn.length} vs ${who.length}`);

  /* ---------- S18 ---------- */
  const topics = mailbox.sampleTopics();
  const mail = (subject, body) => ({ id: 'm', group: 'commission', folder: 'inbox', from: { name: 'x', email: 'x@y' }, to: [], subject, body, at: 0, read: true });
  const sug = (s, b) => mailbox.suggestTopic(mail(s, b), topics);
  const claim = sug('Commission claim for a July enrolment', 'Our student Sneha Patil enrolled at Flinders University in July, but her commission is not on our statement. Could you check?');
  ok(`S18 a commission claim suggests Commission inquiry (${claim?.name}, from ${claim?.why.join(', ')})`, claim?.id === 'comm-q' && claim.inSubject);
  const remit = sug('Remittance advice: commission for Semester 2, 2026', 'Payment of AUD 48,320.00 has been made today for the invoices listed in the attached remittance advice.');
  ok(`S18 a remittance suggests Invoice / remittance (${remit?.name})`, remit?.id === 'invoice');
  ok('S18 whole words only: “reclaimed” isn’t “claim”', sug('Hello', 'We reclaimed the room')?.id !== 'comm-q');
  ok('S18 an offer letter suggests Offer', sug('Your offer letter', 'Please find the conditional offer attached.')?.id === 'offer');
  ok('S18 no words, no suggestion', !sug('Hello', 'Just checking in.'));
  const custom = mailbox.suggestTopic(mail('Gala dinner', 'Join us'), [...topics, { id: 'ev', name: 'Events', source: 'Outlook', words: ['gala'] }]);
  ok('S18 the words come from the categories’ settings (an Outlook one too)', custom?.id === 'ev');
} catch (e) {
  fail++;
  console.log('FAIL threw', e?.stack ?? e);
} finally {
  await vite.close();
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
