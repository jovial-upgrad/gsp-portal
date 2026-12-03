// Deepesh's Demo 1 (30 Nov), built 3 Dec: the rules under the pages, and a scan that the words come from the data.
//   cd designs/agency && node tests/unit/demo1.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const D = await vite.ssrLoadModule('/src/data/rpDocs.ts');
  const Dir = await vite.ssrLoadModule('/src/data/directory.ts');
  const T = await vite.ssrLoadModule('/src/data/team.ts');
  const S = await vite.ssrLoadModule('/src/data/students.ts');
  const P = await vite.ssrLoadModule('/src/data/partners.ts');
  const R = await vite.ssrLoadModule('/src/rpops/records/data.ts');
  const Rec = await vite.ssrLoadModule('/src/institution/data/records.ts');
  const M = await vite.ssrLoadModule('/src/screens/portal/model.ts');
  const Su = await vite.ssrLoadModule('/src/screens/signup/model.ts');

  // the words for a document's state
  ok('states read Under review, Verified, Rejected, Missing', ['review', 'verified', 'rejected', 'missing'].map(D.rpDocLabel).join() === 'Under review,Verified,Rejected,Missing');
  ok('both sides map onto them: the RP’s slots and GSP’s records', D.fromSlot('checking') === 'review' && D.fromSlot('sent-back') === 'rejected' && D.fromRecord('With BAP') === 'review' && D.fromRecord('Sent back') === 'rejected');
  ok('the partner status Verifying reads Under review; its key stays (the earning rule is unchanged)', Rec.rpStatusLabel('Verifying') === 'Under review' && Rec.RP_STATUS_EARNING.Verifying === 'none');
  // undo verify = send back, until the agreement is signed
  ok('send back: under review always; verified only until the agreement is signed', D.canSendBack('review', true) && D.canSendBack('verified', false) && !D.canSendBack('verified', true) && !D.canSendBack('rejected', false));
  const rps = R.sampleOps();
  const horizon = rps.find((r) => r.id === 'rp-horizon'), colombo = rps.find((r) => r.id === 'rp-colombo');
  ok('the agreement is signed for Horizon, not for Colombo', R.agreementSigned(horizon) && !R.agreementSigned(colombo));
  // logs name the type
  const line = D.docLogLine('PAN card', 'sent-back', 'Rohan Desai', 'Blurred.');
  ok('a log line names the document type, not the file', line === 'PAN card sent back by Rohan Desai: Blurred.' && !/\.(pdf|jpe?g|png)/i.test(line));
  ok('send-backs count by type', JSON.stringify(D.sendBacksByType([{ doc: 'PAN card', action: 'sent-back' }, { doc: 'PAN card', action: 'sent-back' }, { doc: 'GST certificate', action: 'verified' }])) === '{"PAN card":2}');
  // history is seeded only as records, and carries a state from the list
  const hist = colombo.docs.find((d) => d.name === 'Business registration certificate').history;
  ok('history: Colombo’s certificate keeps its earlier, rejected file', hist?.length === 1 && hist[0].state === 'rejected' && !!hist[0].reason);
  ok('every history entry has a known state', rps.flatMap((r) => r.docs.flatMap((d) => d.history ?? [])).every((v) => v.state in D.RP_DOC_STATE));

  // one email, one account
  ok('an RP user’s email is taken', Dir.emailInUse('ananya@horizonoverseas.in') && Dir.emailInUse(' Lan@SaigonBridge.vn '));
  ok('a GSP user’s email is taken', Dir.emailInUse('ishaan.verma@gsp.upgrad.com'));
  ok('the same company domain is fine', !Dir.emailInUse('someone.new@horizonoverseas.in'));
  ok('the person being edited doesn’t count against themselves', !Dir.emailInUse('ananya@horizonoverseas.in', { except: 'ananya@horizonoverseas.in' }));
  ok('the directory is read from the stores (every RP team member, every GSP user)', Dir.directory().length === new Set([...rps.flatMap((r) => [r.contact.email, ...r.team.map((m) => m.email)]), ...(await vite.ssrLoadModule('/src/admin/data/config.ts')).sampleUsers().map((u) => u.email)].map((e) => e.toLowerCase())).size + (Dir.directory().length - new Set(Dir.directory().map((e) => e.email)).size));

  // admins
  const team = [{ id: 'a', name: 'A', role: 'RP Admin' }, { id: 'b', name: 'B', role: 'Counsellor' }];
  ok('admins: at least one, always', T.setAdmins(team, [], 'Counsellor') === null);
  const tr = T.setAdmins(team, ['b'], 'Branch Admin');
  ok('admins: transfer makes B the admin and A the role picked', tr.team.find((m) => m.id === 'b').role === 'RP Admin' && tr.team.find((m) => m.id === 'a').role === 'Branch Admin' && T.adminLogLine(tr.added, tr.removed, 'Branch Admin') === 'Admins changed: B made RP Admin; A now Branch Admin');
  // commission statements go to a user who may see commissions
  ok('commission users: only roles that see commissions', T.commissionUsers([{ role: 'RP Admin', email: 'a@x.in' }, { role: 'Counsellor', email: 'c@x.in' }]).length === 1);
  ok('an RP’s statements go to one of its users (its admin until one is picked)', R.commissionUser(horizon)?.email === horizon.contact.email);
  ok('registering: a typed address that isn’t a user is refused', !!Su.validateDetails({ ...Su.accountCreated(Su.SAMPLE), form: { ...Su.SAMPLE, cemail: 'accounts@elsewhere.com' } }).cemail && !Su.validateDetails({ ...Su.accountCreated(Su.SAMPLE), form: { ...Su.SAMPLE, cemail: '' } }).cemail);

  // phone flags
  ok('flags come from ISO codes', P.flagOf('IN') === '🇮🇳' && P.flagOf('GB') === '🇬🇧');
  ok('+1 reads as the United States; a named country wins', P.countryForDial('+1').name === 'United States' && P.countryForDial('+1', 'Canada').name === 'Canada' && P.countryForDial('+91').name === 'India');

  // the passport's names
  const two = S.readPassport('priya_lakshmi_raman_passport.jpg');
  ok('passport: every given name to the first name, the surname to the last', two.first === 'Priya Lakshmi' && two.last === 'Raman' && two.given === 'Priya Lakshmi' && two.surname === 'Raman');
  ok('passport: two words still read as given name and surname', S.readPassport('arjun_nair.jpg').first === 'Arjun' && S.readPassport('arjun_nair.jpg').last === 'Nair');
  // re-uploading changes no details
  const st = S.sampleStudents('Asha Menon').find((x) => x.docs.passport);
  const re = S.replaceDoc(st, 'passport', 'new_scan.pdf');
  ok('replacing a document changes no details', re.docs.passport.file === 'new_scan.pdf' && re.first === st.first && re.dob === st.dob && re.passport === st.passport);
  // readiness in words
  const words = S.readyWords(S.readiness(S.sampleStudents('Asha Menon')[0]));
  ok('readiness in plain words, no percentage', !/%/.test(words) && (/to add:/.test(words) || /complete/.test(words)), words);

  // the next step and the one notification come from the registration
  const back = M.PORTAL_PRESETS['portal-sent-back-2'].make(null);
  const step = M.nextStep(back);
  ok('next step: names the documents GSP rejected', step.who === 'you' && /Next: upload a new/.test(step.title), step.title);
  const note = M.sentBackNote(back);
  ok('one notification for a send-back of two documents, naming both types', /2 documents/.test(note.title) && back && Object.entries(back.docs).filter(([, v]) => v.status === 'sent-back').every(([k]) => note.text.includes(k)));
  ok('no next step once everything is open', M.nextStep(M.PORTAL_PRESETS['portal-verified'].make(null)) === null);

  // nothing hard-coded: the words for states and the send-back pop-up live in the data module, not in components
  const scan = ['src/screens/portal/Sections.tsx', 'src/screens/portal/Home.tsx', 'src/screens/portal/DocumentsSheet.tsx', 'src/rpops/records/RecruitmentPartners.tsx', 'src/institution/records/RecruitmentPartners.tsx', 'src/components/DocHistory.tsx'];
  const hard = scan.filter((f) => /(>\s*(Under review|Rejected|Not verified|To verify|Verifying)\s*<)|(label:\s*'(Under review|Rejected|Not verified|To verify|Verifying)')/.test(readFileSync(join(root, f), 'utf8')));
  ok('no document state written into a component', hard.length === 0, hard.join(', '));
  const rpops = readFileSync(join(root, 'src/rpops/records/RecruitmentPartners.tsx'), 'utf8');
  ok('the send-back pop-up’s words come from the data module', rpops.includes('SEND_BACK.explain') && rpops.includes('SEND_BACK.question') && !rpops.includes('Rejects this document'));
  ok('no fixed list of existing emails left', !readFileSync(join(root, 'src/data/partners.ts'), 'utf8').includes('EXISTING_EMAILS'));
} catch (e) {
  fail++;
  console.log('FAIL threw', e);
} finally {
  await vite.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
