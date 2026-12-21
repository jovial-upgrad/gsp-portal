// Application stages and statuses, v3: the Stage - Status sheet's final tab (Jovial, 21 Dec), read from tests/fixtures.
// Pins the journey to the agreed table, and checks every seeded record, setting and rule lands on it.
//   cd designs/agency && node tests/unit/stages.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** The sheet's final tab as rows of [stage, statuses, closes] (a small CSV reader: quoted cells hold line breaks). */
function sheetTable(text) {
  const rows = []; let row = [], cell = '', q = false;
  const body = text.split('\n').filter((l) => !l.startsWith('#')).join('\n');
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (q) { if (ch === '"' && body[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(cell); cell = ''; } else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const lines = (c) => c.split('\n').map((x) => x.replace(/\s+/g, ' ').replace(/\( /g, '(').trim()).filter(Boolean);
  return rows.slice(1).filter((r) => r[1]?.trim()).map((r) => [r[1].trim(), lines(r[2] ?? ''), lines(r[3] ?? '')]);
}
/** The sheet's typos and Jovial's one wording change (21 Dec), applied before comparing. */
const FIX = { 'Offer Recieved': 'Offer Received', 'Document refund pending': 'Deposit refund pending', 'Conditional offer received - conditions pending': 'Conditional offer received, conditions pending' };
const fix = (x) => FIX[x] ?? x;

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const A = await vite.ssrLoadModule('/src/data/applications.ts');
  const P = await vite.ssrLoadModule('/src/data/partnerApps.ts');
  const C = await vite.ssrLoadModule('/src/admin/data/config.ts');
  const W = await vite.ssrLoadModule('/src/admin/data/work.ts');
  const M = await vite.ssrLoadModule('/src/insights/metrics.ts');
  const F = await vite.ssrLoadModule('/src/finance/commission/seed.ts');
  const Cf = await vite.ssrLoadModule('/src/admin/data/cfg.ts');

  // 3 Dec (Jovial): no stage or status name is specific to a destination
  const DEST_DOC = /\b(CoE|CAS|I-20|LOA|Offer of Place)\b|Confirmation of (Enrolment|Acceptance)/;
  const names = [...A.STAGES, ...A.STATUS_ORDER.map((k) => A.STATUS[k].text), ...A.CLOSE_AT.flat(), ...A.PROGRESS.map((p) => p.label), ...C.sampleAppCountGroups().map((g) => g.label), ...C.sampleCategories(), ...M.sampleInsightSettings().milestones.map((m) => m.label)];
  ok('no stage, status, filter, count group, category or milestone names a destination’s document (the (GS) / (Non GS) suffixes are the sheet’s, 21 Dec)', !names.some((n) => DEST_DOC.test(n)), names.filter((n) => DEST_DOC.test(n)).join(' | '));
  ok('status names are plain text, the same for every destination', A.STATUS_ORDER.every((k) => typeof A.STATUS[k].text === 'string') && A.STATUS_ORDER.every((k) => !A.STATUS[k].doc || typeof A.STATUS[k].doc.name === 'string'));
  ok('the letters Change status asks for have one name everywhere; the destination’s own is helper text', Object.values(A.STATUS_NEEDS).every((n) => !n.letter || (typeof n.letter.name === 'string' && !DEST_DOC.test(n.letter.name))) && /CAS/.test(A.confirmHint('UK')) && A.STATUS_NEEDS.acceptrec.letter.name === 'Confirmation letter');
  ok('Conditions submitted to university: (Non GS) at Offer Received, (GS) at Verification (the sheet)', A.STATUS.condsent.text.endsWith('(Non GS)') && A.STATUS.gscond.text.endsWith('(GS)') && A.STATUS.condsent.stage !== A.STATUS.gscond.stage);
  ok('Visa decision pending waits on the decision once the lodgement proof is checked', A.ownerAt('visasub', { visaBy: 'you', since: 0, files: [] }) === 'you' && A.ownerAt('visasub', { visaBy: 'you', since: 0, files: [{ name: 'Visa lodgement proof', from: 'you', at: 1, status: 'verified' }] }) === 'uni' && A.ownerAt('visasub', { visaBy: 'gsp', since: 0, files: [{ name: 'Visa lodgement proof', from: 'gsp', at: 1, status: 'verified' }] }) === 'uni');
  const R = await vite.ssrLoadModule('/src/rpops/records/data.ts');
  ok('RP agreements have no version (8 Dec): named by their dates', !('nextAgreementVersion' in R) && R.agreementName({ effective: '2026-12-01' }) === 'Agreement from 1 Dec 2026' && R.agreementName({ sent: { at: Date.parse('2024-08-08T10:00:00'), by: 'x' } }) === 'Agreement sent 8 Aug 2024' && R.agreementName({}) === 'Draft agreement');

  // Jovial, 21 Dec: the journey is the Stage - Status sheet's final tab (tests/fixtures/stage-status-final.csv), read here
  const TABLE = sheetTable(readFileSync(join(root, 'tests/fixtures/stage-status-final.csv'), 'utf8')).map(([st, ss, cs]) => [fix(st), ss.map(fix), cs.map(fix)]);
  const same = (a, b, ci = false) => { const n = (l) => l.map((x) => (ci ? x.toLowerCase() : x)).sort().join('|'); return n(a) === n(b); };
  ok('nine stages, named as the sheet', A.STAGES.join('|') === TABLE.map((t) => t[0]).join('|'), A.STAGES.join(', '));
  ok('a hint for every stage', A.STAGE_HINT.length === A.STAGES.length && A.STAGE_HINT.every(Boolean));
  TABLE.forEach(([name, statuses, closes], i) => {
    const got = A.STATUS_ORDER.filter((k) => A.STATUS[k].stage === i).map((k) => A.STATUS[k].text);
    ok(`${name}: its statuses are the sheet's`, same(got, statuses), got.join(', '));
    ok(`${name}: its ways of closing are the sheet's`, same(A.CLOSE_AT[i], [...new Set(closes.map((c) => c.toLowerCase()))], true), A.CLOSE_AT[i].join(', '));
  });
  ok('Agent change stays a way to close at every stage (a reason under Student withdrawn, R511)', A.CLOSE_AT.every((ks) => ks.includes('Student withdrawn')) && C.sampleCloseReasons().find((x) => x.kind === 'Student withdrawn').reasons.includes('Agent change'));
  ok('Deferred from Submitted to University on, as the sheet', A.CLOSE_AT.map((ks) => (ks.includes('Deferred') ? 1 : 0)).join('') === '001111111');
  ok('EMGS and the Singapore approval are offered only for their destination', !A.statusesAt(A.STATUS.emgs.stage, 'Australia').includes('emgs') && A.statusesAt(A.STATUS.emgs.stage, 'Malaysia').includes('emgs') && !A.statusesAt(A.STATUS.sgnot.stage, 'UK').includes('sgnot') && A.statusesAt(A.STATUS.sgnot.stage, 'Singapore').includes('sgnot'));
  ok('Document re-upload pending in every stage but Application initiated, Submitted to university and Enrolment', A.REUPLOAD_AT.map((k) => (k ? 1 : 0)).join('') === '010111110');

  // keys kept where the meaning did not change; dropped ones migrate to the nearest status
  ok('kept keys: acceptrec is Confirmation letter received, uol the unconditional offer, lodged the stage entry (Additional documents sent to university)', A.STATUS.acceptrec.text === 'Confirmation letter received' && A.STATUS.uol.text === 'Unconditional offer letter received' && A.stageEntry(2) === 'lodged' && A.STATUS.lodged.text === 'Additional documents sent to university');
  ok('dropped statuses are gone from the journey', ['interview', 'tuitionproof', 'depositproof', 'payreview', 'visa', 'reenrol'].every((k) => !(k in A.STATUS)));
  ok('every migration lands on a status of the journey', Object.values(A.STATUS_MIGRATION).every((k) => k in A.STATUS && k !== 'closed'));
  ok('migration: University assessment or interview → Post-deposit interview to be given; payment proof → paid; visa lodgement → decision pending', A.STATUS_MIGRATION.interview === 'postint' && A.STATUS_MIGRATION.payreview === 'paid' && A.STATUS_MIGRATION.tuitionproof === 'paid' && A.STATUS_MIGRATION.depositproof === 'paid' && A.STATUS_MIGRATION.visa === 'visasub');
  const old = A.migrateApplication({ status: 'closed', end: { kind: 'Not eligible', stage: 1 } });
  ok('migration: Not eligible and Declined close as Not Eligible; University withdrawn and Withdrawn as University Withdrawn', old.end.kind === 'Not Eligible' && A.migrateApplication({ status: 'closed', end: { kind: 'Declined', stage: 1 } }).end.kind === 'Not Eligible' && A.migrateApplication({ status: 'closed', end: { kind: 'Withdrawn', stage: 6 } }).end.kind === 'University Withdrawn' && A.migrateStatus('addsent') === 'lodged');
  ok('migration leaves a current record as it is', (() => { const x = { status: 'lodged' }; return A.migrateApplication(x) === x; })());

  // every seeded application lands on a valid status, and closes only in a way its stage allows
  const apps = [...A.sampleApplications(), ...P.partnerApplications()];
  const bad = apps.filter((a) => !(a.status in A.STATUS));
  ok(`every seeded application (${apps.length}) is on a status of the journey`, bad.length === 0, bad.map((a) => `${a.id} ${a.status}`).join('; '));
  const badEnd = apps.filter((a) => a.end && !(A.CLOSE_AT[a.end.stage] ?? []).includes(a.end.kind));
  ok('every seeded closed application closed in a way its stage allows', badEnd.length === 0, badEnd.map((a) => `${a.id} ${a.end.kind}@${a.end.stage}`).join('; '));
  ok('the visa sample waits on its lodgement proof at Visa decision pending', (() => { const v = apps.find((a) => a.id === 'GSP-23710'); return v.status === 'visasub' && v.needs.some((n) => n.id === 'visa' && n.step === 'visasub'); })());

  // interview fails close the application the way the status says
  ok('Pre Deposit Interview Fail is a status (the sheet): GSP then closes it a way Offer Received allows', !A.STATUS.prefail.closes && A.CLOSE_AT[A.STATUS.prefail.stage].length > 0);
  ok('a failed post-deposit interview closes in a way the Deposit stage allows', A.CLOSE_AT[A.STATUS.postfail.stage].includes(A.STATUS.postfail.closes));

  // Admin's settings
  const cr = C.sampleCloseReasons();
  const kinds = [...new Set(A.CLOSE_AT.flat())];
  ok('Admin has closing reasons for every way of closing, and none for a way no stage offers', kinds.every((k) => cr.some((x) => x.kind === k && x.reasons.length)) && cr.every((x) => kinds.includes(x.kind)), kinds.filter((k) => !cr.some((x) => x.kind === k)).join());
  ok('a closing reason names each failed interview: Offer declined the pre-deposit one, Refused after assessment the post-deposit one', cr.find((x) => x.kind === 'Offer declined').reasons.some((r) => /pre deposit interview fail/i.test(r)) && cr.find((x) => x.kind === 'Refused after assessment').reasons.some((r) => /post deposit interview fail/i.test(r)));
  ok('University Withdrawn: the intake is over, the university is unavailable, or an agent change (Suman, 8 Dec)', cr.find((x) => x.kind === 'University Withdrawn').reasons.join('|') === 'Intake is over|University unavailable|Agent change');
  ok('Student withdrawn has Agent change, at every stage', cr.find((x) => x.kind === 'Student withdrawn').reasons.includes('Agent change'));
  // 3 Dec (Jovial): statuses are common to every destination, so there is no per-destination refund setting
  ok('no per-destination refund setting (Admin, store, seed)', !('sampleVisaRefunds' in C) && !('visaRefunds' in (Cf.sampleCfg?.() ?? {})) && !A.STATUS_ORDER.some((k) => 'refund' in A.STATUS[k]));
  ok('Deposit refund pending at Confirmation letter and at Visa, for every destination', A.statusesAt(A.STATUS.acceptrec.stage).includes('accrefund') && A.statusesAt(A.STATUS.visasub.stage).includes('visarefund') && A.statusesAt.length === 2);
  ok('University Withdrawn carries its line from the closing-kinds data', !!A.END_HINT['University Withdrawn']);
  ok('Admin’s document rules name the journey’s stages', C.sampleDocRules().every((r) => A.STAGES.includes(r.stage)) && C.STAGES.join() === A.STAGES.join());
  const groups = C.sampleAppCountGroups();
  ok('count groups: In process, Confirmation letter, Visa granted, Commenced, Not proceeding', groups.map((g) => g.label).join('|') === 'In process|Confirmation letter|Visa granted|Commenced|Not proceeding' && groups.every((g) => !g.from || g.from in A.STATUS));
  ok('the request categories name the confirmation letter, not the acceptance letter', C.sampleCategories().some((c) => /^Confirmation letter/.test(c)) && !C.sampleCategories().some((c) => /acceptance/i.test(c)));

  // the rules, commission and dashboards read statuses that exist
  ok('commission is forecast from Confirmation letter received', F.sampleComm().settings.forecastFrom === 'acceptrec');
  const s = M.sampleInsightSettings();
  ok('every dashboard milestone is a status of the journey', s.milestones.every((m) => m.status in A.STATUS), s.milestones.map((m) => m.status).join());
  ok('dashboard milestones: Deposit is Tuition or Deposit paid, the CoE/CAS one Confirmation letter received, visa lodged Visa decision pending', ['deposit:Tuition or Deposit paid', 'enroldoc:Confirmation letter received', 'visalodged:Visa decision pending'].every((x) => { const [k, l] = x.split(':'); return s.milestones.find((m) => m.key === k)?.label === l; }), s.milestones.map((m) => `${m.key}:${m.label}`).join(', '));
  ok('every interview track names statuses of the journey', s.interviewStatus.every((t) => t.statuses.every((k) => k in A.STATUS)));
  const rules = W.sampleRules().filter((r) => r.record === 'Application' && r.cat === 'Applications');
  ok('the application task rules name statuses as the application does', rules.every((r) => A.STATUS_ORDER.some((k) => r.when.endsWith(A.STATUS[k].text))), rules.map((r) => r.when).join(' | '));

  // deferral restarts at Submitted to university's entry status
  ok('Defer restarts at Submitted to University’s entry (Additional documents sent to university)', A.DEFER_RESTART === 'lodged' && A.STATUS.lodged.text === 'Additional documents sent to university' && A.STAGES[A.STATUS.lodged.stage] === 'Submitted to University');

  // progress filters run in journey order and cover every open status once
  ok('the list’s progress filters: New, Applied, Offer received, Deposit paid, Enrolled', A.PROGRESS.map((p) => p.label).join('|') === 'New|Applied|Offer received|Deposit paid|Enrolled');
  ok('every status falls under one progress filter', A.STATUS_ORDER.every((k) => !!A.progressOf({ status: k })));
  ok('Deposit paid starts at Tuition or deposit paid', A.progressOf({ status: 'deposit' }) === 'offer' && A.progressOf({ status: 'paid' }) === 'deposit');

  // hard-coded scan: no source compares or seeds a dropped status key, nor names a stage by its old name
  const files = [];
  const walk = (d) => readdirSync(d).forEach((f) => { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) && files.push(p); });
  walk(join(root, 'src'));
  const DROPPED = /(status|\bs|\bk)\s*[!=]==?\s*'(interview|tuitionproof|depositproof|payreview|visa|reenrol)'|status: '(interview|tuitionproof|depositproof|payreview|visa|reenrol)'/;
  const OLD = /['"`](Pre-screening|Pre-Screening|Acceptance letter received|Awaiting acceptance letter|Visa lodgement pending|Payment proof under review|University assessment or interview|Visa granted: waiting for start date)['"`]/;
  const hits = files.flatMap((f) => { const src = readFileSync(f, 'utf8'); return [DROPPED.test(src) && `${f}: a dropped status`, OLD.test(src) && `${f}: an old stage or status name`].filter(Boolean); });
  ok('no source compares, seeds or names a dropped status or an old stage name', hits.length === 0, hits.join('; '));
  ok('no component counts stages by hand (“/8”)', !files.some((f) => /\{stageOf\(a\) \+ 1\}\/8/.test(readFileSync(f, 'utf8'))));
} catch (e) {
  fail++;
  console.log('FAIL', e.stack ?? e);
} finally {
  await vite.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
