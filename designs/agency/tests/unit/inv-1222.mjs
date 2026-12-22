// Jovial, 22 Dec: the education card's Qualification and Degree or course name (R890), a GSP → RP line added by hand
// takes Pay within from the RP's current agreement (R891), one RP invite email built from data (R892), and invites
// that expire, with Resend and Cancel (R893–R895).
//   cd designs/agency && node tests/unit/inv-1222.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
const src = (f) => readFileSync(join(root, f), 'utf8');
try {
  /* ---------- R890: the education card's fields ---------- */
  const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
  for (const f of ['src/screens/students/record/Education.tsx', 'src/gsp/students/record/Education.tsx', 'src/institution/students/record/Education.tsx']) {
    const t = src(f);
    ok(`R890 ${f.split('/')[1]}: the level field is Qualification, the free text is Degree or course name`, /id=\{id\('level'\)\} label="Qualification"/.test(t) && /label="Degree or course name"/.test(t) && !/Program Level|Qualification or degree/.test(t));
  }
  const names = studentsMod.eduFields('ug', studentsMod.emptyEdu('India')).map(([, n]) => n);
  ok('R890 what’s missing names them the same way', names.includes('qualification') && names.includes('degree or course name') && !names.includes('program level') && !names.includes('degree'), names.join());

  /* ---------- R891: Pay within from the RP's current agreement ---------- */
  const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
  const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const extra = store.enrolmentsOf(appsMod.sampleApplications(), studentsMod.sampleStudents(''));
  const run = () => { store.setComm((s) => engine.settleAll(s, store.ctxOf(), extra)); return engine.compute(store.commState(), store.ctxOf(), extra); };
  let res = run();
  const today = store.ctxOf().today;
  const line = res.txs.find((t) => t.side === 'rp' && !t.mp && t.app && engine.agreementOn(store.commState(), t.rp, today));
  ok('R891 an RP line on an application with an agreement', !!line);
  // the agreement's Pay within changed today: before today it was 90 days, from today it's what it is now
  const ag = engine.agreementOn(store.commState(), line.rp, today);
  const now = ag.payDays;
  const then = now + 47;
  store.setComm((s) => ({ ...s, agreements: s.agreements.map((a) => (a.id === ag.id ? { ...a, earlier: [...a.earlier, { ...a, earlier: undefined, payDays: then, until: today }] } : a)) }));
  store.addLines(line.app, [{ side: 'rp', type: 'Course commission', amount: 321, date: '2026-12-01' }], 'Agreed bonus', 'Tester');
  res = run();
  const hand = res.txs.find((t) => t.app === line.app && t.side === 'rp' && t.amount === 321);
  const plus = (d, n) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  ok('R891 a line added by hand to an application is due its date plus the current agreement’s Pay within', hand?.due === plus('2026-12-01', now), `${hand?.due} vs ${plus('2026-12-01', now)} (then ${then})`);
  ok('R891 Approve’s Pay within for it reads the current agreement too', engine.rpPayWithin(store.commState(), hand, today) === now, String(engine.rpPayWithin(store.commState(), hand, today)));
  const own = res.txs.find((t) => t.app === line.app && t.side === 'rp' && !t.key.includes('|man:') && !t.mp);
  const enr = store.commState().enrolments.find((e) => e.app === line.app);
  const agNow = store.commState().agreements.find((a) => a.id === ag.id);
  if (own && enr) ok('R891 the application’s other RP lines keep the agreement at the course start', engine.rpPayWithin(store.commState(), own, today) === engine.termsAt(agNow, engine.startOf(enr)).payDays);

  /* ---------- R892: one RP invite email, from data ---------- */
  const inv = await vite.ssrLoadModule('/src/data/invites.ts');
  const se = await vite.ssrLoadModule('/src/data/systemEmails.ts');
  const S = inv.inviteSettings();
  ok('R892 the invite settings: GSP’s no-reply address, a 6-digit code, 7 days', S.from === 'no-reply@gsp.upgrad.com' && S.codeDigits === 6 && S.validDays === 7);
  const roles = ['RP Admin', 'Branch Manager', 'Counsellor'];
  const mails = roles.map((role) => se.rpInviteEmail({ agency: 'Brightpath', by: 'Asha Rao', name: 'Rahul Hegde', email: 'rahul@x.in', role, branch: 'Mumbai', sent: '2026-12-20T10:00' }));
  ok('R892 one email for every role: only the role line differs', new Set(mails.map((m) => m.body.replace(/Your role: [^\n]*/, ''))).size === 1 && mails.every((m, i) => m.body.includes(`Your role: ${roles[i]}, at Mumbai.`)));
  ok('R892 from no-reply, sign in by email and the code, the link’s days and last day from the settings', mails[0].from === S.from && mails[0].body.includes(`${S.codeDigits}-digit code`) && mails[0].body.includes(`works for ${S.validDays} days, until 27 Dec 2026`), mails[0].body);
  inv.setInviteSettingsSource(() => ({ ...S, from: 'x@y.z', codeDigits: 8, validDays: 3 }));
  const m2 = se.rpInviteEmail({ agency: 'A', by: 'B', name: 'C D', email: 'c@d', role: 'Counsellor', sent: '2026-12-20T10:00' });
  ok('R892 nothing in it is fixed: other settings, another email', m2.from === 'x@y.z' && m2.body.includes('8-digit') && m2.body.includes('works for 3 days, until 23 Dec 2026'));
  ok('R892 the invite is not one of Admin › Emails’ switchable emails', !se.sampleSystemEmails().some((e) => /invite/i.test(e.name)));
  inv.setInviteSettingsSource(inv.sampleInviteSettings);

  /* ---------- R893–R895: expiry from the sent date; Resend and Cancel ---------- */
  ok('R893 Invited until 7 days after it was sent, Expired from then', inv.inviteState('2026-12-15T10:00', '2026-12-21') === 'Invited' && inv.inviteState('2026-12-15T10:00', '2026-12-22') === 'Expired');
  const portalTeam = studentsMod.invitesFor('Asha Rao');
  ok('R895 the RP portal seeds one invite still working and one expired, as records with sent dates', portalTeam.map((m) => inv.inviteState(m.sent)).sort().join() === 'Expired,Invited' && portalTeam.every((m) => /^\d{4}-\d\d-\d\dT/.test(m.sent)));
  ok('R895 the seeded team the students are spread over has no invites in it', !studentsMod.teamFor('Asha Rao').some((m) => m.invited));
  const ops = (await vite.ssrLoadModule('/src/rpops/records/data.ts')).sampleOps();
  const opsInv = ops.flatMap((r) => r.team.filter((m) => m.invited));
  ok('R895 RP Ops’ records: one invite still working and one expired', opsInv.map((m) => inv.inviteState(m.sent)).sort().join() === 'Expired,Invited', opsInv.map((m) => `${m.name} ${m.sent}`).join());
  const masters = await vite.ssrLoadModule('/src/rpops/records/masters.ts');
  const mps = masters.sampleMps();
  const pend = mps.flatMap((m) => m.users.filter((u) => u.status === 'Invitation sent').map((u) => masters.userStatusText(u)));
  ok('R894 Master Partner users: one invite still working, one Expired (computed)', pend.sort().join() === 'Expired,Invitation sent', pend.join());
  const mp = mps.find((m) => m.users.some((u) => masters.userStatusText(u) === 'Expired'));
  const exp = mp.users.find((u) => masters.userStatusText(u) === 'Expired');
  ok('R894 an expired MP user can’t sign in', masters.mpOfUser(mps, exp.email) === null);
  const re = masters.resendInvite(mp, exp.id, 'Neha Kulkarni', inv.inviteNow());
  ok('R894 Resend starts the days again and is logged', masters.userStatusText(re.users.find((u) => u.id === exp.id)) === 'Invitation sent' && /Sent the invite to .* again/.test(re.log.at(-1).what));
  const cx = masters.cancelInvite(mp, exp.id, 'Neha Kulkarni', inv.inviteNow());
  ok('R894 Cancel removes the user and is logged', !cx.users.some((u) => u.id === exp.id) && /Cancelled the invite/.test(cx.log.at(-1).what));
  const mpi = masters.mpInvite(mp, exp, 'Neha Kulkarni', true);
  ok('R894 the MP invite comes from the same settings', mpi.from === S.from && mpi.body.includes(`${S.codeDigits}-digit`) && mpi.body.includes(`${S.validDays} days`));

  /* ---------- nothing hard-coded ---------- */
  const files = ['src/screens/portal/Team.tsx', 'src/rpops/records/Team.tsx', 'src/rpops/records/MasterPartners.tsx', 'src/masterpartner/portal/Portal.tsx', 'src/data/systemEmails.ts', 'src/rpops/records/masters.ts'];
  const fixed = files.filter((f) => /no-reply@|\b7 days\b|6-digit|20\d\d-\d\d-\d\d'\s*\)?\s*[<>]=?|'Expired'\s*:\s*'Invited'/.test(src(f)));
  ok('no address, day count, code length or expiry date written into the pages or emails', !fixed.length, fixed.join());
} catch (e) {
  fail++;
  console.log('FAIL threw', e?.stack ?? e);
} finally {
  console.log(`\n${pass} passed, ${fail} failed`);
  await vite.close();
  process.exit(fail ? 1 : 0);
}
