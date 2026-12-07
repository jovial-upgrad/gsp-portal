// RP status changes (Jovial, 8 Dec): Suspend / Reactivate, Dormant by rule, Reject (final). R503–R505.
//   cd designs/agency && node tests/unit/rp-standing.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
const src = (p) => readFileSync(join(root, 'src', p), 'utf8');
const DAY = 86_400_000;
try {
  const S = await vite.ssrLoadModule('/src/data/rpStanding.ts');
  const R = await vite.ssrLoadModule('/src/institution/data/records.ts');
  const O = await vite.ssrLoadModule('/src/rpops/records/data.ts');
  const C = await vite.ssrLoadModule('/src/admin/data/cfg.ts');
  const mw = await vite.ssrLoadModule('/src/admin/data/mywork.ts');
  const P = await vite.ssrLoadModule('/src/screens/portal/model.ts');
  const ST = await vite.ssrLoadModule('/src/screens/portal/Standing.tsx');

  // Dormant: a rule on the record, never seeded
  const now = Date.now();
  ok('the months come from GSP · Admin (6 by default)', S.dormantMonths() === 6 && C.sampleCfg().rpDormantMonths === 6);
  ok('no RP is seeded Dormant', R.sampleRps().every((r) => r.status !== 'Dormant'), R.sampleRps().filter((r) => r.status === 'Dormant').map((r) => r.name).join());
  ok('signed, last application 7 months ago → Dormant', S.standingOf('Agreement signed', now - 213 * DAY, 6, now).status === 'Dormant');
  ok('signed, last application 2 months ago → still Agreement signed', S.standingOf('Agreement signed', now - 60 * DAY, 6, now).status === 'Agreement signed');
  ok('Dormant RP with a new application → Agreement signed again', S.standingOf('Dormant', now - 1 * DAY, 6, now).status === 'Agreement signed');
  ok('the setting moves the line: 12 months keeps a 7-month-quiet RP signed', S.standingOf('Agreement signed', now - 213 * DAY, 12, now).status === 'Agreement signed');
  ok('only a signed RP goes dormant (Verifying stays)', S.standingOf('Verifying', now - 400 * DAY, 6, now).status === 'Verifying');
  ok('a Suspended RP stays Suspended however quiet', S.standingOf('Suspended', now - 400 * DAY, 6, now).status === 'Suspended');
  const ops = O.sampleOps();
  const dorm = ops.filter((r) => r.status === 'Dormant');
  ok('the sample has dormant RPs, all derived by the rule', dorm.length > 0 && dorm.every((r) => S.dormantSince(r) && r.activity.some((a) => a.what.startsWith('Dormant: no application in 6 months'))), `${dorm.length}`);
  ok('every dormant RP really has had no application in 6 months', dorm.every((r) => now - S.lastActiveOf(r) >= 180 * DAY));

  // T108: the BDM's call, from the task rule
  const cfg = C.sampleCfg();
  ok('task rule T108 "Call {RP}: dormant" is in the settings', cfg.taskRules.some((r) => r.code === 'T108' && /dormant/i.test(r.task)));
  const tasks = mw.runRules(cfg.taskRules, mw.sampleRecords(), cfg.queues, cfg.regions, cfg.users, cfg.calendars).filter((t) => t.rule === 'T108');
  ok('T108 makes one task per dormant RP, and only for them', tasks.length === dorm.length, `${tasks.length} vs ${dorm.length}`);
  const bdmNotes = S.standingNotes(ops, { bdm: dorm[0]?.recruitment });
  ok('the dormant RP’s BDM gets a bell from the rule', bdmNotes.some((n) => n.title.includes(dorm[0].name)));

  // Suspend and Reactivate
  const signed = ops.find((r) => r.status === 'Agreement signed');
  ok('Suspend is offered on Agreement signed and Dormant only', S.canSuspend('Agreement signed') && S.canSuspend('Dormant') && !S.canSuspend('Verifying') && !S.canSuspend('Rejected') && !S.canSuspend('Suspended'));
  const sus = S.suspendRp(signed, 'Test User', 'Two applications under review', now);
  ok('suspending keeps who, why and the status before', sus.status === 'Suspended' && sus.held.was === 'Agreement signed' && sus.held.reason === 'Two applications under review');
  ok('reactivating returns the status it had before (Agreement signed)', S.reactivateRp(sus).status === 'Agreement signed' && !S.reactivateRp(sus).held);
  const fromDormant = S.reactivateRp(S.suspendRp({ ...signed, status: 'Dormant' }, 'T', 'x', now));
  ok('reactivating a suspended Dormant RP returns Dormant', fromDormant.status === 'Dormant');
  ok('the log line names who was told', /Suspended by Test User: why\. Notified and emailed/.test(S.standingLog('suspended', { rp: 'X', by: 'Test User', reason: 'why', contact: 'C', bdm: 'B' })));
  ok('suspension tells the RP and its BDM, by bell and email', ['suspended', 'reactivated', 'rejected'].every((e) => { const r = S.ruleFor(e); return r.to.includes('rp') && r.to.includes('bdm') && r.channels.includes('email') && r.channels.includes('bell'); }));

  // Reject: final
  ok('Reject is offered only while onboarding is open', ['Not activated', 'Verifying', 'Documents sent back'].every(S.canReject) && !S.canReject('Agreement signed') && !S.canReject('Activated'));
  const rej = S.rejectRp(ops.find((r) => r.status === 'Verifying'), 'T', 'No registration', now);
  ok('a rejected RP is Rejected, can’t be suspended or rejected again', rej.status === 'Rejected' && !S.canSuspend(rej.status) && !S.canReject(rej.status));
  ok('there is no un-reject', !('unrejectRp' in S) && !('reopenRp' in S));

  // The RP portal
  const susp = P.PORTAL_PRESETS['portal-suspended'].make(null);
  const rejd = P.PORTAL_PRESETS['portal-rejected'].make(null);
  ok('the Suspended preset carries the seeded RP’s reason', susp.standing?.status === 'Suspended' && susp.standing.reason.length > 0, JSON.stringify(susp.standing));
  ok('the Rejected preset carries the seeded RP’s reason', rejd.standing?.status === 'Rejected' && /registration/i.test(rejd.standing.reason));
  ok('other presets clear the standing', P.PORTAL_PRESETS['portal-verified'].make(susp).standing === undefined);
  ok('the paused words', ST.pausedText('Asha') === 'New applications are paused. Live applications carry on. Talk to Asha.');
  const na = src('screens/applications/NewApplication.tsx');
  ok('a suspended agency can’t start an application: New application checks usePaused before its form', /const paused = usePaused\(\)/.test(na) && /if \(paused && !made\)/.test(na));
  const portal = src('screens/portal/Portal.tsx');
  ok('every way to start an application goes through New application', !/onCreateApp=\{\(a\) => setApps/.test(portal) || /PausedProvider/.test(portal));
  ok('a rejected agency sees only the rejection', /standing\?\.status === 'Rejected' \?\s*\(\s*<RejectedPanel/.test(portal) && /standing\?\.status === 'Rejected'\s*\?\s*k !== 'home'/.test(portal));
  const note = S.standingNoteFor('Agency', susp.standing, 'Asha');
  ok('the agency’s own bell comes from the suspended rule', note && note.title === S.ruleFor('suspended').title('Agency'));
  ok('only RP Ops and GSP · Admin can change status (feature, not BDM)', /rp\.status\.change/.test(src('rpops/portal/Portal.tsx')) && /rp\.status\.change/.test(src('admin/portal/Portal.tsx')) && !/rp\.status\.change/.test(src('recruitment/portal/Portal.tsx')));
} catch (e) {
  fail++;
  console.log('FAIL threw', e);
} finally {
  await vite.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
