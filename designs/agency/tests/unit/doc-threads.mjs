// Jovial, 4 Dec (11:46): thread @mentions notify the person (their bell, in any GSP role); every GSP role but View
// Only writes threads; GSP · Admin edits the record documents; migrated documents name their old-platform uploader;
// the RP sees what it submitted, rejected files too, until its agreement is signed.
import { createServer } from 'vite';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'silent' });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => (cond ? pass++ : (fail++, console.log('FAIL', name, more)));
const src = (f) => readFileSync(join(root, f), 'utf8');
try {
  const M = await vite.ssrLoadModule('/src/data/threadMentions.ts');
  const T = await vite.ssrLoadModule('/src/data/threads.ts');
  const people = T.mentionPeople();
  const [a, b] = people;
  M.resetMentions();
  const body = `Can you check this, @${a} and @${b}? @${a} again.`;
  M.addMentions({ people: T.mentionsIn(body, people), by: b, at: 1000, record: 'Dhaka Global Education', category: 'Due Diligence', body, reply: false });
  const all = M.threadMentions();
  ok('one mention per person, never the writer', all.length === 1 && all[0].to === a && all[0].by === b, JSON.stringify(all));
  const notes = M.mentionNotes(all, a);
  ok('the person mentioned gets a bell note naming who, the record and the thread', notes.length === 1 && notes[0].title === `${b} mentioned you in a thread on Dhaka Global Education` && notes[0].text.startsWith('Due Diligence: “Can you check this'), JSON.stringify(notes));
  ok('…nobody else does', M.mentionNotes(all, b).length === 0);
  M.addMentions({ people: [a], by: b, at: 2000, record: 'Flinders University', category: 'General', body: `@${a} ok`, reply: true });
  ok('a reply that mentions someone says so, newest first', M.mentionNotes(M.threadMentions(), a)[0].title === `${b} mentioned you in a reply on Flinders University`);
  M.addMentions({ people: [b], by: b, at: 3000, record: 'X', category: 'General', body: 'me', reply: false });
  ok('mentioning yourself notifies nobody', M.threadMentions().length === 2);
  const long = 'x'.repeat(300);
  M.addMentions({ people: [a], by: b, at: 4000, record: 'X', category: 'General', body: long, reply: false });
  ok('a long note is quoted short', M.mentionNotes(M.threadMentions(), a)[0].text.length < 170);
  M.resetMentions();

  // the bell in every GSP role reads the mentions
  const portals = ['admin', 'finance', 'globalops', 'gsp', 'institution', 'instops', 'recruitment', 'rpops'];
  const missing = portals.filter((r) => !/mentionNotes\(threadMentions, GSP_USER\.name\)/.test(src(`src/${r}/portal/Portal.tsx`)));
  ok('every GSP role’s bell has its mentions', missing.length === 0, missing.join(', '));
  // who writes threads
  const th = src('src/components/Threads.tsx');
  ok('Threads: writing follows threads.write, not the record’s edit access', !/EditOnly/.test(th) && /useHides\('threads\.write'\)/.test(th));
  ok('…only GSP · View Only hides it', /hide=\{viewOnly \? \['threads\.write'\]/.test(src('src/institution/portal/Portal.tsx')) && !portals.filter((r) => r !== 'institution').some((r) => src(`src/${r}/portal/Portal.tsx`).includes("'threads.write'")));
  // GSP · Admin edits record documents
  ok('GSP · Admin adds, replaces and deletes record documents', /show=\{\[[^\]]*'uni\.documents\.edit', 'partner\.documents\.edit'\]/.test(src('src/admin/portal/Portal.tsx')));
  // the RP's onboarding documents: open until the agreement is signed
  ok('RP Profile: history open until the agreement is signed', /defaultOpen=\{agr\?\.status !== 'accepted'\}/.test(src('src/screens/portal/Sections.tsx')));
  const ds = src('src/screens/portal/DocumentsSheet.tsx');
  ok('RP documents pop-up: the rejected file and earlier versions open, Preview, until signed', /const unsigned = join\.agreement\?\.status !== 'accepted'/.test(ds) && /historyOpen=\{unsigned\}/.test(ds) && /defaultOpen=\{unsigned\}/.test(ds));
} catch (e) {
  fail++;
  console.log('FAIL (threw)', e);
}
await vite.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
