// A record's Documents tab (Jovial, 3 Dec): the category lists, the seeded documents, the log lines, and a scan that
// no component writes a category by hand.
//   cd designs/agency && node tests/unit/record-docs.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const D = await vite.ssrLoadModule('/src/data/recordDocs.ts');
  const R = await vite.ssrLoadModule('/src/rpops/records/data.ts');
  const M = await vite.ssrLoadModule('/src/rpops/records/masters.ts');
  const C = await vite.ssrLoadModule('/src/institution/data/catalogue.ts');

  ok('universities: the seven categories, in order, no sub-categories', D.UNI_DOC_CATEGORIES.map((c) => c.name).join('|') === 'Assessment Related|Agreement|Approval|Commission Related|Contract|Guidelines|Other' && !D.hasSubs(D.UNI_DOC_CATEGORIES));
  const P = Object.fromEntries(D.PARTNER_DOC_CATEGORIES.map((c) => [c.name, c.subs.join('|')]));
  ok('RPs and MPs: Agreement, Director ID, Due Diligence, Other', Object.keys(P).join('|') === 'Agreement|Director ID|Due Diligence|Other');
  ok('…Agreement’s four sub-categories', P.Agreement === 'Executed Agreement|Draft Agreement|Certificate|Agreement Addendum');
  ok('…Director ID’s three', P['Director ID'] === 'Passport|Smart ID card|CNIC');
  ok('…Due Diligence’s nine', P['Due Diligence'] === 'Company Profile|Business Registration|Current Activities|Top Destination Countries|Training Credentials|Memberships|Agent Training Certificate|Migration Proof of Registration|Proposed Recruitment Activities');
  ok('…Other has none', P.Other === '');

  // every seeded document is filed by the lists: a category in its list, a sub-category exactly where one applies
  const filed = (cats, d) => { const subs = D.subsOf(cats, d.category); return cats.some((c) => c.name === d.category) && (subs.length ? subs.includes(d.sub) : !d.sub); };
  const unis = C.sampleUniRecs();
  const rps = R.sampleOps();
  const mps = M.sampleMps();
  const uDocs = unis.flatMap((u) => u.files ?? []);
  const rDocs = rps.flatMap((r) => r.files ?? []);
  const mDocs = mps.flatMap((m) => m.docs);
  ok('every university has documents of its own', unis.every((u) => (u.files ?? []).length > 0), unis.filter((u) => !(u.files ?? []).length).map((u) => u.id).join());
  ok('every university document is filed under a university category', uDocs.every((d) => filed(D.UNI_DOC_CATEGORIES, d)));
  ok('every RP and MP document is filed under a category, with a sub-category where it has them', [...rDocs, ...mDocs].every((d) => filed(D.PARTNER_DOC_CATEGORIES, d)), [...rDocs, ...mDocs].filter((d) => !filed(D.PARTNER_DOC_CATEGORIES, d)).map((d) => d.file.name).join());
  ok('RPs: documents migrated from the old platform, and some RP Ops filed since', rDocs.some(D.isMigrated) && rDocs.some((d) => !D.isMigrated(d)));
  ok('…partners that signed up on the new platform (Under review, Not activated) have none migrated', rps.filter((r) => ['Under review', 'Not Activated', 'Re-upload requested'].includes(r.status)).every((r) => !(r.files ?? []).some(D.isMigrated)));
  ok('…the new platform’s onboarding documents aren’t copied into the tab', rps.every((r) => !(r.files ?? []).some((f) => r.docs.some((d) => d.file === f.file.name))));
  ok('Horizon has more than a page (20) of documents, for the pager', (rps.find((r) => r.id === 'rp-horizon').files ?? []).length <= 20 ? false : true, String((rps.find((r) => r.id === 'rp-horizon').files ?? []).length));
  ok('ids are unique on each record', [...unis.map((u) => u.files ?? []), ...rps.map((r) => r.files ?? []), ...mps.map((m) => m.docs)].every((l) => new Set(l.map((d) => d.id)).size === l.length));
  // newest first
  const sorted = D.newestFirst(rps.find((r) => r.id === 'rp-horizon').files);
  ok('newest first', sorted.every((d, i) => !i || sorted[i - 1].at >= d.at));
  // a log line names the kind, never the file
  const d = rDocs[0];
  ok('a log line names the category and sub-category, not the file', D.recordDocLogLine({ category: 'Due Diligence', sub: 'Memberships' }, 'added', 'Rohan Desai') === 'Due Diligence: Memberships uploaded by Rohan Desai' && !D.recordDocLogLine(d, 'deleted').includes(d.file.name));
  ok('…a category without sub-categories reads "<category> document"', D.recordDocLogLine({ category: 'Guidelines' }, 'replaced') === 'Guidelines document replaced');
  const nd = D.newRecordDoc({ file: { name: 'x.pdf', size: 1 }, category: 'Other' }, 'Rohan Desai');
  ok('a new document is stamped now, by who added it, with no sub-category when none applies', nd.by === 'Rohan Desai' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(nd.at) && !('sub' in nd));

  // nothing hard-coded: no component names a category or a sub-category
  const files = ['src/components/RecordDocs.tsx', 'src/institution/records/UniversityPage.tsx', 'src/rpops/records/RecruitmentPartners.tsx', 'src/rpops/records/MasterPartners.tsx'];
  const names = [...new Set([...D.UNI_DOC_CATEGORIES, ...D.PARTNER_DOC_CATEGORIES].flatMap((c) => [c.name, ...c.subs]))].filter((n) => !['Agreement', 'Other'].includes(n));
  const hits = files.flatMap((f) => { const src = readFileSync(join(root, f), 'utf8'); return names.filter((n) => src.includes(`'${n}'`) || src.includes(`"${n}"`) || src.includes(`>${n}<`)).map((n) => `${f}: ${n}`); });
  ok('no component writes a category or sub-category by hand', hits.length === 0, hits.join('; '));
  const comp = readFileSync(join(root, 'src/components/RecordDocs.tsx'), 'utf8');
  ok('…nor “Old platform” (it comes from OLD_PLATFORM)', !/['"]Old platform['"]/.test(comp));
  // Jovial, 4 Dec: a migrated document names who uploaded it on the old platform
  const mig = [...rps.flatMap((r) => r.files ?? []), ...mps.flatMap((m) => m.docs)].filter(D.isMigrated);
  ok('migrated documents name their old-platform uploader, never “Migrated”', mig.length > 0 && mig.every((x) => D.OLD_PLATFORM_UPLOADERS.includes(x.by)) && ![...rps.flatMap((r) => r.files ?? [])].some((x) => x.by === 'Migrated'));
  ok('…and documents filed since aren’t marked migrated', rps.flatMap((r) => r.files ?? []).filter((x) => !D.isMigrated(x)).every((x) => !D.OLD_PLATFORM_UPLOADERS.includes(x.by)));
} catch (e) {
  fail++;
  console.log('FAIL', e);
} finally {
  await vite.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
