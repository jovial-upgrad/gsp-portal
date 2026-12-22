// Jovial, 22 Dec: one Admin list of qualifications, read by the student's education cards and the course data
// (minimum education and the academic rules for particular countries).
//   cd designs/agency && node tests/unit/quals-1222.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const Cfg = await vite.ssrLoadModule('/src/admin/data/cfg.ts');
  const Q = await vite.ssrLoadModule('/src/data/qualifications.ts');
  const S = await vite.ssrLoadModule('/src/data/students.ts');
  const Cat = await vite.ssrLoadModule('/src/institution/data/catalogue.ts');
  const Req = await vite.ssrLoadModule('/src/data/requirements.ts');
  const C = await vite.ssrLoadModule('/src/data/courses.ts');
  Cfg.resetCfg();
  const cfg = Cfg.cfgState();
  ok('Admin keeps the qualifications as a setting', Array.isArray(cfg.qualifications) && cfg.qualifications.length === 9, String(cfg.qualifications?.length));
  ok('…Jovial’s list, in order', Q.qualificationList().join('|') === 'Grade 10|Grade 12|Diploma|Advanced diploma|Bachelor (3 years)|Bachelor (4 years)|Postgraduate diploma|Master’s degree|PhD', Q.qualificationList().join('|'));
  // the student cards are groups over the list
  ok('each card offers its group from Admin’s list', S.LEVELS.every((l) => JSON.stringify(S.studyLevels(l)) === JSON.stringify(cfg.qualifications.filter((q) => q.on && q.group === l).map((q) => q.name))));
  ok('…Undergraduate: diplomas and both bachelors', S.studyLevels('ug').join('|') === 'Diploma|Advanced diploma|Bachelor (3 years)|Bachelor (4 years)');
  // the seeded students' levels are on the list
  const studs = S.sampleStudents('Test user');
  const used = studs.flatMap((s) => Object.entries(s.edu).map(([l, e]) => [l, e.level])).filter(([, v]) => v);
  ok('every seeded student education is one of its card’s qualifications', used.length > 0 && used.every(([l, v]) => S.studyLevels(l).includes(v)), JSON.stringify(used.filter(([l, v]) => !S.studyLevels(l).includes(v))));
  ok('what a marksheet reads as is on the list', S.LEVELS.every((l) => S.studyLevels(l).includes(S.readEducation(l, 'India', '').level)));
  // Admin adds, renames and deactivates; the cards and the course data follow
  Cfg.setCfg((c) => ({ ...c, qualifications: [...c.qualifications, { name: 'Graduate certificate', group: 'pg', on: true }] }));
  ok('a qualification Admin adds reaches its card and the course data', S.studyLevels('pg').includes('Graduate certificate') && !S.studyLevels('ug').includes('Graduate certificate') && Q.qualificationOptions().includes('Graduate certificate'));
  Cfg.setCfg((c) => ({ ...c, qualifications: c.qualifications.map((q) => (q.name === 'Diploma' ? { ...q, on: false } : q)) }));
  ok('a deactivated one leaves the card and the course pickers', !S.studyLevels('ug').includes('Diploma') && !Q.qualificationOptions().includes('Diploma'));
  ok('…but a record that has it keeps it offered', S.studyLevels('ug', 'Diploma').includes('Diploma') && Q.qualificationOptions('Diploma').includes('Diploma'));
  Cfg.setCfg((c) => ({ ...c, qualifications: c.qualifications.map((q) => (q.name === 'PhD' ? { ...q, name: 'Doctorate (PhD)', was: ['PhD'] } : q)) }));
  ok('a renamed one: a record under the old name reads as the new', Q.qualificationName('PhD') === 'Doctorate (PhD)' && S.studyLevels('pg', 'PhD').filter((x) => /PhD/.test(x)).length === 1);
  Cfg.resetCfg();
  // course data
  const course = C.COURSES[0];
  const rec = (quals) => ({ ...course, entry: Cat.seedEntry(course), academicRules: [{ id: 'q1', countries: ['Nepal'], quals, board: '', scale: 'Percentage', min: 60, backlogs: '', note: '' }] });
  ok('a rule with no qualifications is Applicable to all', Req.academicFor(rec([]), 'Nepal')[0].qual === Cat.ALL_QUALIFICATIONS);
  ok('“Bachelor (3 or 4 years)” is both picked', Req.academicFor(rec(['Bachelor (3 years)', 'Bachelor (4 years)']), 'Nepal')[0].qual === 'Bachelor (3 years), Bachelor (4 years)');
  ok('the seeded minimum educations are on the list', C.COURSES.every((c) => Q.qualificationList().includes(Cat.seedEntry(c).edu)));
  // nothing hard-coded
  const read = (p) => readFileSync(join(root, p), 'utf8');
  const cat = read('src/institution/data/catalogue.ts');
  ok('the catalogue keeps no qualification list of its own', !/\bMIN_EDUCATION\s*=|\bQUALIFICATIONS\s*=|Bachelor \(3 or 4/.test(cat));
  const page = read('src/institution/records/CoursePage.tsx');
  ok('the course’s minimum education and rules read Admin’s list', (page.match(/qualificationOptions\(/g) ?? []).length >= 2 && !/\bMIN_EDUCATION\b|\bQUALIFICATIONS\b/.test(page));
  const cards = ['src/screens/students/record/Education.tsx', 'src/gsp/students/record/Education.tsx', 'src/institution/students/record/Education.tsx'].map(read);
  ok('the student cards read Admin’s list (all three roles)', cards.every((f) => /studyLevels\(l, e\.level\)/.test(f) && !/STUDY_LEVELS|A levels|IGCSE/.test(f)));
  ok('the students module keeps no sub-type list', !/STUDY_LEVELS|'A levels'|'IGCSE'|'O levels'/.test(read('src/data/students.ts')));
} finally {
  await vite.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
