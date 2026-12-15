// Jovial, 4 Dec (R460–R462): one course button (the university's own course page), the first-year fee required to
// publish a course, and a university's city blocks in GSP's eligibility check and Course search, with the reason.
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => (cond ? pass++ : (fail++, console.log('FAIL', name, more)));
try {
  const C = await vite.ssrLoadModule('/src/data/courses.ts');
  const A = await vite.ssrLoadModule('/src/data/applications.ts');
  const P = await vite.ssrLoadModule('/src/data/partnerApps.ts');
  const cat = await vite.ssrLoadModule('/src/institution/data/catalogue.ts');
  const form = await vite.ssrLoadModule('/src/institution/records/CourseForm.tsx');
  const gs = await vite.ssrLoadModule('/src/gsp/courses/search.ts');

  /* R460: every course has its own page on the university's site (the one button opens it) */
  ok('every course has a course page on the university’s site', C.COURSES.every((c) => /^https?:\/\//.test(C.coursePage(c) ?? '')));

  /* R461: the first-year fee is required to publish */
  const courses = cat.sampleCourseRecs();
  ok('the catalogue’s courses are loaded', courses.length > 0, String(courses.length));
  ok('every seeded course has a first-year fee', courses.every((c) => c.firstYearFee > 0), courses.filter((c) => !(c.firstYearFee > 0)).map((c) => c.id).slice(0, 5).join());
  const live = courses.find((c) => c.status === 'Live' && form.missingOf(c).length === 0);
  ok('every published (Live) seeded course has nothing missing, first-year fee included', courses.filter((c) => c.status === 'Live').every((c) => form.missingOf(c).length === 0), courses.filter((c) => c.status === 'Live' && form.missingOf(c).length).map((c) => `${c.id}: ${form.missingOf(c)}`).slice(0, 3).join(' | '));
  ok('a complete course can be published', !!live);
  ok('without a first-year fee it can’t: “first-year fee” is what’s missing', live && form.missingOf({ ...live, firstYearFee: 0 }).join() === 'first-year fee');

  /* R462: a city block, for a level, in eligibility and Course search */
  const fl = C.COURSES.filter((c) => c.uni.id === 'flinders');
  const bach = fl.find((c) => c.level === 'Undergraduate');
  const mast = fl.find((c) => c.level !== 'Undergraduate');
  ok('Flinders has bachelor’s and other courses in the catalogue', !!bach && !!mast);
  const why = C.blockReason(bach, 'India', 'Gujarat', 'Ahmedabad');
  ok('the reason names the university, the level and the city', why === 'Flinders University doesn’t take Undergraduate students from Ahmedabad, Gujarat, India through GSP.', why);
  ok('another city in Gujarat isn’t blocked', C.blockReason(bach, 'India', 'Gujarat', 'Surat') === '');
  ok('another level isn’t blocked', C.blockReason(mast, 'India', 'Gujarat', 'Ahmedabad') === '');
  ok('without a city (no student picked) a city block doesn’t apply', C.blockReason(bach, 'India', 'Gujarat') === '');
  ok('a whole state blocked: Punjab', /doesn’t take students from Punjab, India/.test(C.blockReason(bach, 'India', 'Punjab', 'Amritsar')));
  // eligibility (Add an application) for a student from Ahmedabad
  const students = P.gspStudents('Test');
  // the seeded student who lives in Ahmedabad (Harshita Bose, Capital Career Abroad's)
  const amd = students.find((s) => s.city === 'Ahmedabad');
  ok('a seeded GSP student lives in Ahmedabad, Gujarat', !!amd && amd.state === 'Gujarat' && amd.first === 'Harshita');
  const intake = bach.intakes[0]?.label ?? bach.intakes[0]?.month ?? '';
  const fit = A.checkFit(amd, bach, intake);
  const live2 = fit.reasons.find((r) => r.title === 'Where they live');
  ok('Add an application: a student from Ahmedabad isn’t eligible for a Flinders bachelor’s, with the reason', fit.verdict === 'Not eligible' && live2.ok === 'no' && live2.text.startsWith('Flinders University doesn’t take Undergraduate students from Ahmedabad'), JSON.stringify(live2));
  ok('…but is for a Flinders master’s', A.checkFit(amd, mast, mast.intakes[0]?.label ?? '').reasons.find((r) => r.title === 'Where they live').ok === 'yes');
  // Course search with that student picked: the course is listed last, blocked, with the reason (Deepesh, 14 Dec, R576)
  const base = gs.newSearch('India', 'Gujarat');
  const q = { ...base, need: { ...base.need, dest: 'Australia', level: 'Undergraduate' }, keyword: 'Flinders', student: 'X', studentId: amd.id, city: 'Ahmedabad' };
  const r = gs.results(q);
  const flU = r.list.filter((c) => c.uni.id === 'flinders' && c.level === 'Undergraduate');
  ok('Course search: Flinders bachelor’s listed but blocked for a student from Ahmedabad', flU.length > 0 && flU.every((c) => r.blockedWhy[c.id]) && r.list.slice(-flU.length).every((c) => r.blockedWhy[c.id]), JSON.stringify({ shown: flU.length }));
  ok('…the note says why, naming the city and level', r.hiddenWhy.some((x) => /Flinders University doesn’t take Undergraduate students from Ahmedabad/.test(x)), r.hiddenWhy.join(' | '));
  const r2 = gs.results({ ...q, city: undefined, student: undefined, studentId: undefined });
  ok('…without a student, the course is shown (no line on its card)', r2.list.some((c) => c.uni.id === 'flinders' && c.level === 'Undergraduate'));
} catch (e) {
  fail++;
  console.log('FAIL (threw)', e);
}
await vite.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
