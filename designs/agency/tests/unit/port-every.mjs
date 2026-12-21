// Nesil's work brought across (Jovial, 3 Dec, R340–R346): the rules under it, and a scan that nothing is hard-coded.
//   cd designs/agency && node tests/unit/port-every.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
const src = (p) => readFileSync(join(root, p), 'utf8');
try {
  const Th = await vite.ssrLoadModule('/src/data/threads.ts');
  const Cfg = await vite.ssrLoadModule('/src/admin/data/config.ts');
  const Su = await vite.ssrLoadModule('/src/screens/signup/model.ts');
  const Si = await vite.ssrLoadModule('/src/screens/signin/model.ts');
  const A = await vite.ssrLoadModule('/src/data/applications.ts');

  // R340: no passwords anywhere in sign-in
  ok('R340: sign-in states are email, code sent, paused (no password, no forgot)', Object.keys(Si.AUTH_PRESETS).join() === 'signin,signin-code,signin-locked' && !('pw' in Si.initialAuth()));
  ok('R340: no PasswordInput, SignInForm or ForgotFlow left', !['src/components/PasswordInput.tsx', 'src/screens/signin/SignInForm.tsx', 'src/screens/signin/ForgotFlow.tsx'].some((f) => existsSync(join(root, f))));
  ok('R340: no test password', !/TEST_PASSWORD/.test(src('src/data/testing.ts')));
  // R341: four fields, Demo 1 kept
  const s0 = Su.initialState();
  const e0 = Su.validateRegister({ ...s0, form: { ...s0.form, country: '' } });
  ok('R341: registering asks business name, country, mobile, email (in that order), and a Commissions email only when unticked (R577)', Su.REGISTER_ORDER.join() === 'biz,country,phone,email,commEmail' && Object.keys(e0).sort().join() === 'biz,country,email,phone', Object.keys(e0).join());
  ok('R341: no password in the form', !('pw' in s0.form) && !('pw2' in s0.form));
  const taken = Su.validateRegister({ ...s0, form: { ...s0.form, biz: 'X', phone: '98450 12345', email: 'ananya@horizonoverseas.in' } });
  ok('R341 keeps R313: an email that is already a user’s is refused', /already has a GSP account/.test(taken.email ?? ''));
  ok('Jovial, 21 Dec: no help text under the sign-up email (as Nesil’s; replaces R311)', !src('src/screens/signup/SignupForm.tsx').includes('This email gets admin rights and will see commissions.'));

  // R345: Threads
  const kinds = ['rp', 'mp', 'ip', 'uni', 'course'];
  ok('R345: one category list per kind of record, from data/threads.ts', kinds.every((k) => Th.threadCategories(k).length > 0) && Th.threadCategories('course').includes('Fee Change') && !Th.threadCategories('rp').includes('Fee Change'));
  const people = Th.mentionPeople();
  ok('R345: @mentions are GSP · Admin’s users (not deactivated)', people.length > 10 && people.every((n) => Cfg.sampleUsers().some((u) => u.name === n && u.status !== 'Deactivated')));
  const seeded = ['rp-dhaka', 'rp-brightpath', 'rp-horizon', 'mp-1001', 'ip-utas', 'flinders', 'flinders-1'].flatMap((id) => Th.sampleThreads(id));
  ok('R345: seeded threads use their kind’s categories and real people', seeded.length >= 8 && seeded.every((t) => [...t.replies.map((r) => r.by), t.by].every((b) => people.includes(b))));
  ok('R345: mentions in the seeded notes are GSP people', seeded.every((t) => (t.body.match(/@[A-Z][a-z]+(?: [A-Z][a-z]+)?/g) ?? []).every((m) => people.some((p) => m.slice(1).startsWith(p) || p.startsWith(m.slice(1))))));
  const comp = src('src/components/Threads.tsx');
  ok('R345 hard-code scan: no category or people list in the component', !/'Agreement Follow up'|'Due Diligence'|'Fee Change'|GSP_PEOPLE|THREAD_CATEGORIES/.test(comp) && /threadCategories\(kind\)/.test(comp) && /mentionPeople\(\)/.test(comp));
  ok('R345: a line for the record’s Logs comes from the data module', Th.threadLogLine('Lav Likhi', { category: 'Commission' }) === 'Thread added by Lav Likhi: Commission');

  // R346: templates
  ok('R346: a rule can carry a template; a request for that document picks it up', Cfg.docTemplateFor('Consent form') === 'Consent_form_template.pdf' && Cfg.docTemplateFor('consent form ') === 'Consent_form_template.pdf' && Cfg.docTemplateFor('Passport') === undefined);
  ok('R346: the template rule isn’t at Application initiated, so new applications don’t ask for it', Cfg.currentDocRules().find((r) => r.doc === 'Consent form')?.stage !== Cfg.STAGES[0]);
  Cfg.publishDocRules(Cfg.currentDocRules().map((r) => (r.doc === 'Statement of purpose (SOP)' ? { ...r, template: 'SOP_guide.docx' } : r)));
  ok('R346: a template Admin adds reaches the request', Cfg.docTemplateFor('Statement of purpose (SOP)') === 'SOP_guide.docx');
  Cfg.publishDocRules(Cfg.currentDocRules().map((r) => (r.doc === 'Consent form' ? { ...r, on: false } : r)));
  ok('R346: a switched-off rule gives no template', Cfg.docTemplateFor('Consent form') === undefined);
  const sneha = A.sampleApplications().flatMap((a) => a.needs).find((n) => n.id === 'req-consent');
  ok('R346: the seeded request’s template came from the rule (not written by hand)', !!sneha && !/Consent_form_template/.test(src('src/data/applications.ts')));
  for (const f of ['src/gsp/applications/Chat.tsx', 'src/institution/applications/Chat.tsx']) ok(`R346: ${f.split('/')[1]} chat requests carry the rule’s template`, /template: docTemplateFor\(/.test(src(f)));
} finally {
  await vite.close();
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
