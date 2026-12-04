// Jovial, 4 Dec (15:44): Edit details on a record's document (its category and sub-category, logged without the file);
// an RP's threads are one list for every GSP role (RP Ops' record and GSP · Institution's own RP page); the Threads
// title is in Figtree, no Pacifico anywhere.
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
  const D = await vite.ssrLoadModule('/src/data/recordDocs.ts');
  const doc = { id: 'x', file: { name: 'company-profile.pdf', size: 1 }, category: 'Agreement', sub: 'Draft Agreement', by: 'A', at: '2026-01-01T10:00' };
  const to = { category: 'Due Diligence', sub: 'Company Profile' };
  ok('the move line names where it was and where it went', D.recordDocMoveLine(doc, to, 'Rohan Desai') === 'Document moved from Agreement / Draft Agreement to Due Diligence / Company Profile by Rohan Desai');
  ok('…never the file', !D.recordDocMoveLine(doc, to).includes('company-profile'));
  const m = D.movedDoc(doc, to);
  ok('the document keeps its file, uploader and date; only its place changes', m.file === doc.file && m.by === 'A' && m.at === doc.at && m.category === 'Due Diligence' && m.sub === 'Company Profile');
  const plain = D.movedDoc(doc, { category: 'Other' });
  ok('a category without sub-categories drops the old one', plain.category === 'Other' && !('sub' in plain));
  ok('a university document (no sub-categories) reads its category alone', D.docPlace({ category: 'Contract' }) === 'Contract');
  ok('every category a document can move to is in the data module', D.PARTNER_DOC_CATEGORIES.some((c) => c.name === 'Due Diligence' && c.subs.includes('Company Profile')) && D.UNI_DOC_CATEGORIES.length > 0);
  const rd = src('src/components/RecordDocs.tsx');
  ok('Edit details is on the row, beside Replace, only where the role edits', /aria-label=\{`Edit details of \$\{d\.file\.name\}`\}/.test(rd) && rd.indexOf('Edit details of') < rd.indexOf('`Replace ${d.file.name}`'));
  ok('the three records wire Edit details', ['src/institution/records/UniversityPage.tsx', 'src/rpops/records/MasterPartners.tsx', 'src/rpops/records/RecruitmentPartners.tsx'].every((f) => /onMove=\{/.test(src(f)) && /recordDocMoveLine/.test(src(f))));

  // one store of an RP's threads
  const S = await vite.ssrLoadModule('/src/data/rpThreads.ts');
  const T = await vite.ssrLoadModule('/src/data/threads.ts');
  S.resetRpThreads();
  const id = 'rp-dhaka';
  const seeded = S.rpThreads(id);
  ok('an RP starts with its seeded threads', JSON.stringify(seeded.map((t) => t.id)) === JSON.stringify(T.sampleThreads(id).map((t) => t.id)));
  const t = { id: 'th-new', by: 'Lav Likhi', at: 5, category: 'General', body: 'From GSP · Institution', replies: [] };
  S.saveRpThreads(id, [t, ...seeded], T.threadLogLine('Lav Likhi', t), 5);
  ok('a thread added in one role is the same list every role reads', S.rpThreads(id)[0].id === 'th-new' && S.rpThreads(id).length === seeded.length + 1);
  ok('…and leaves its line for both pages’ Logs', S.rpThreadLines(id).length === 1 && S.rpThreadLines(id)[0].what === 'Thread added by Lav Likhi: General');
  ok('another RP is untouched', S.rpThreadLines('rp-eduvista').length === 0);
  S.resetRpThreads();
  ok('the RP record reads and saves through the shared store', /useRpThreads\(r\.id\)/.test(src('src/rpops/records/RecruitmentPartners.tsx')) && /saveRpThreads\(r\.id/.test(src('src/rpops/records/RecruitmentPartners.tsx')));
  ok('GSP · Institution opens the same RP record (RP Ops’ page), so the same threads', /from '\.\.\/\.\.\/rpops\/records\/RecruitmentPartners'/.test(src('src/institution/portal/Portal.tsx')));

  // Figtree, no Pacifico
  ok('no Pacifico: not loaded, not used', !/Pacifico/.test(src('index.html')) && !/Pacifico/.test(src('src/components/threads.css')));
} catch (e) {
  fail++;
  console.log('FAIL (threw)', e);
}
await vite.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
