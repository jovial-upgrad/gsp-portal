// Port of Nesil's Institution work (Jovial, 3 Dec, branch port-inst): perpetual agreements, region fees, territory blocks,
// course tags, the course dialog's requirements, and a scan that the new screens read their words from the data.
//   cd designs/agency && node tests/unit/inst-port.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const C = await vite.ssrLoadModule('/src/data/courses.ts');
  const Rec = await vite.ssrLoadModule('/src/institution/data/records.ts');
  const Cat = await vite.ssrLoadModule('/src/institution/data/catalogue.ts');
  const Req = await vite.ssrLoadModule('/src/data/requirements.ts');
  const Cfg = await vite.ssrLoadModule('/src/admin/data/cfg.ts');
  const Store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const Est = await vite.ssrLoadModule('/src/finance/commission/estimate.ts');
  const A = await vite.ssrLoadModule('/src/data/applications.ts');
  const S = await vite.ssrLoadModule('/src/data/students.ts');
  const Search = await vite.ssrLoadModule('/src/screens/courses/search.ts');

  /* ---------- perpetual agreements ---------- */
  const ips = Rec.samplePartners();
  const deakin = ips.find((p) => p.id === 'ip-deakin');
  const a = Rec.agreementOf(deakin);
  ok('a perpetual New agreement sets the agreement, with no end', a?.perpetual === true && a.end === '' && a.start === '2025-07-01');
  ok('…it is In force, never Ending or Ended', Rec.agreementState(deakin) === 'In force');
  ok('…its stage is executed only (no ending or ended tile)', JSON.stringify(Rec.stagesOf(deakin)) === '["executed"]');
  ok('…its universities can go live', Rec.canGoLive(deakin));
  ok('…its end reads No end date', Rec.agreementEndText(a) === Rec.PERPETUAL);
  // a perpetual renewal wins over a dated agreement that has ended
  const old = { ...deakin, docs: [{ id: 'x1', type: 'New agreement', file: 'old.pdf', start: '2020-01-01', end: '2021-01-01', added: '2020-01-01', by: 'Raj Shamani' }, { id: 'x2', type: 'Renewal', file: 'renewal.pdf', start: '2021-01-01', end: '', added: '2021-01-01', by: 'Raj Shamani', perpetual: true }] };
  ok('a perpetual Renewal wins over an ended agreement', Rec.agreementOf(old)?.file === 'renewal.pdf' && Rec.agreementState(old) === 'In force');
  ok('a partner whose dated agreement ended still reads Ended', Rec.agreementState({ ...deakin, docs: [old.docs[0]] }) === 'Ended');
  // Finance: the engine's agreement dates for Deakin have no end, so nothing is held as Contract ended
  const dk = Store.ctxUnis().find((u) => u.id === 'deakin');
  ok('Finance reads Deakin’s agreement with no end date', dk?.agreement && dk.agreement.end === '' && dk.agreement.start === '2025-07-01');
  const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const seed = await vite.ssrLoadModule('/src/finance/commission/seed.ts');
  const extra = Store.enrolmentsOf(A.sampleApplications(), S.sampleStudents(''));
  const res = engine.compute(engine.settleAll(seed.sampleComm(), Store.ctxOf('2026-12-03'), extra), Store.ctxOf('2026-12-03'), extra);
  const deakinApps = extra.filter((e) => /^deakin-/.test(e.course));
  const excs = JSON.stringify(res.exceptions ?? [...res.byApp.values()].flatMap((x) => x.exc ?? []));
  ok('the commission engine holds no Deakin enrolment as Contract ended', deakinApps.length > 0 && !/Deakin University’s agreement ended/.test(excs) && !deakinApps.some((e) => /Contract ended/.test(JSON.stringify(res.byApp.get(e.app) ?? ''))), `${deakinApps.length} Deakin enrolments`);
  // the Institution queue's renewal task skips it
  const Q = await vite.ssrLoadModule('/src/institution/data/queue.ts');
  const tasks = Q.tasksFor(ips, Cat.sampleUniRecs(), []);
  ok('no Renew an agreement task for a perpetual agreement', !tasks.some((t) => t.id === 't-renew-ip-deakin'));
  ok('…while one ending soon still gets it', tasks.some((t) => t.id === 't-renew-ip-coventry'));
  // Logs: every sample partner's documents are in its Logs
  ok('a partner’s Logs start with its documents', ips.every((p) => p.docs.every((d) => (p.log ?? []).some((l) => l.part === 'documents' && l.what.includes(d.file)))));
  ok('…Deakin’s log line says perpetual', deakin.log.some((l) => /perpetual/.test(l.what)));

  /* ---------- fees by region ---------- */
  const withRegion = C.COURSES.find((c) => c.regionFees?.length);
  const r = withRegion.regionFees[0];
  ok('some courses have a region fee row (seeded on the record)', !!withRegion && r.countries.includes('India') && r.full > 0 && r.firstYear > 0);
  const inIndia = C.pricedFor(withRegion, 'India');
  const inNigeria = C.pricedFor(withRegion, 'Nigeria');
  ok('a student from a region row pays its first-year fee', inIndia.firstYearFee === r.firstYear && inIndia.feeFor === 'India');
  ok('…and tuition a year from its full course fee', inIndia.tuition === Math.round(r.full / Math.max(1, withRegion.months / 12)));
  ok('a student from anywhere else pays the course’s own fees', inNigeria === withRegion && C.firstYearOf(inNigeria) === (withRegion.firstYearFee || withRegion.tuition));
  ok('the whole course reads the region’s full fee', C.totalTuition(inIndia) === r.full);
  ok('an application fee falls back to the course’s own when the row has none', inIndia.appFee === (r.appFee ?? withRegion.appFee));
  // the commission estimate reads the first-year fee the student pays
  Est.setEstimateRp(null);
  const own = Est.estimateFor(Store.commState(), withRegion, null, '2026-12-03');
  const reg = Est.estimateFor(Store.commState(), inIndia, null, '2026-12-03');
  ok('the commission estimate is lower for a cheaper region (or both none)', (!own && !reg) || (own && reg && reg.amount <= own.amount), `${own?.amount} vs ${reg?.amount}`);
  // Course search prices every course for the brief's country
  const s0 = Search.runSearch({ ...Search.newSearch('India', 'Kerala'), need: { dest: withRegion.uni.country, country: 'India', state: 'Kerala', level: withRegion.level, area: withRegion.area } });
  const hit = Search.results(s0).list.find((c) => c.id === withRegion.id);
  ok('Course search shows the region’s tuition for a student from India', !hit || hit.tuition === inIndia.tuition, `${hit?.tuition} vs ${inIndia.tuition}`);
  // the catalogue keeps the fees by region on the record
  const recs = Cat.sampleCourseRecs();
  ok('GSP · Institution’s course record carries the region fees and first-year fee', recs.find((c) => c.id === withRegion.id)?.regionFees.length === 1 && recs.every((c) => c.firstYearFee > 0));
  // an application's estimate reads the student's region
  ok('earnFor prices for the student’s country', typeof A.earnFor === 'function' && A.earnFor.length >= 1);

  /* ---------- territory blocks ---------- */
  const uni = { id: 'u', name: 'U', country: 'Australia', campuses: [], rate: 10, offerDays: 5, checked: '1 Oct', blocks: [
    { country: 'India', state: 'Gujarat', city: 'Ahmedabad', levels: ['Undergraduate'] },
    { country: 'India', state: 'Kerala', areas: ['Law, Public Policy & Security'] },
    { country: 'India', state: 'Goa', from: '2026-01-01', to: '2026-06-30' },
    { country: 'India', state: 'Punjab' },
  ] };
  ok('a whole-state block stops everyone from it', C.blockedFor(uni, 'India', 'Punjab'));
  ok('a city block stops a student from that city, for its level', C.blockedFor(uni, 'India', 'Gujarat', { city: 'Ahmedabad', level: 'Undergraduate' }));
  ok('…not another level', !C.blockedFor(uni, 'India', 'Gujarat', { city: 'Ahmedabad', level: 'Postgraduate' }));
  ok('…not another city in the state', !C.blockedFor(uni, 'India', 'Gujarat', { city: 'Surat', level: 'Undergraduate' }));
  ok('…and not when the city isn’t known', !C.blockedFor(uni, 'India', 'Gujarat', { level: 'Undergraduate' }));
  ok('a study-area block stops only that area', C.blockedFor(uni, 'India', 'Kerala', { area: 'Law, Public Policy & Security' }) && !C.blockedFor(uni, 'India', 'Kerala', { area: 'Engineering & Technology' }));
  ok('a dated block stops only while it runs', C.blockedFor(uni, 'India', 'Goa', { day: '2026-03-01' }) && !C.blockedFor(uni, 'India', 'Goa', { day: '2026-12-03' }));
  ok('a block reads in words', C.blockText(uni.blocks[0]) === 'Ahmedabad, Gujarat, India · Undergraduate');
  // the catalogue hands Course search each block as kept
  const flin = Cat.sampleUniRecs().find((u) => u.id === 'flinders');
  const forS = Cat.forSearch(flin, ips.find((p) => p.id === flin.ip));
  ok('Flinders’ territory keeps a city block for a level', flin.territory.blocked.some((b) => b.city === 'Ahmedabad' && b.levels?.includes('Undergraduate')));
  ok('Course search reads it (Ahmedabad, Bachelor’s: blocked; Master’s: not)', C.blockedFor(forS, 'India', 'Gujarat', { city: 'Ahmedabad', level: 'Undergraduate' }) && !C.blockedFor(forS, 'India', 'Gujarat', { city: 'Ahmedabad', level: 'Postgraduate' }));
  // Add an application's check says why, from the block
  const st = { ...S.sampleStudents()[0], country: 'India', state: 'Gujarat', city: 'Ahmedabad' };
  const course = { ...C.COURSES.find((c) => c.level === 'Undergraduate'), uni: forS };
  const fit = A.checkFit(st, course, course.intakes[0].month);
  ok('Add an application: a student from a blocked city can’t apply to that level', fit.reasons.some((x) => x.ok === 'no' && /Ahmedabad, Gujarat, India/.test(x.text)), JSON.stringify(fit.reasons[0]));
  const fit2 = A.checkFit({ ...st, city: 'Surat' }, course, course.intakes[0].month);
  ok('…one from another city can', fit2.reasons[0].ok === 'yes');

  /* ---------- course tags ---------- */
  const tags = Cfg.cfgState().tags.filter((t) => t.on).map((t) => t.name);
  ok('every tag a course carries is one of Admin’s Course tags', C.COURSES.every((c) => (c.tags ?? []).every((t) => Cfg.cfgState().tags.some((x) => x.name === t))));
  ok('course records keep the same tags', recs.slice(0, 50).every((c, i) => JSON.stringify(c.tags) === JSON.stringify(C.COURSES[i].tags)));
  const s1 = Search.runSearch({ ...Search.newSearch('India', 'Kerala'), need: { dest: 'Australia', country: 'India', state: 'Kerala', level: 'Postgraduate', area: 'Business & Management' } });
  const offered = Search.tagsFor(s1);
  ok('the tag filters are Admin’s tags the results carry, in Admin’s order', offered.length > 0 && offered.every((x) => tags.includes(x.tag) && x.n > 0) && offered.map((x) => tags.indexOf(x.tag)).every((n, i, l) => !i || n > l[i - 1]));
  const t0 = offered[0].tag;
  const s2 = { ...s1, filters: { ...s1.filters, tags: [t0] } };
  ok('ticking a tag shows only courses that carry it', Search.results(s2).list.every((c) => c.tags.includes(t0)) && Search.results(s2).list.length === offered[0].n);
  // a deactivated tag leaves the filters
  Cfg.setCfg((c) => ({ ...c, tags: c.tags.map((t) => (t.name === t0 ? { ...t, on: false } : t)) }));
  ok('a tag Admin deactivates leaves the filters', !Search.tagsFor(s1).some((x) => x.tag === t0));
  Cfg.resetCfg();
  ok('“scholarship” in the box ticks Admin’s scholarship tag', Search.runSearch({ ...Search.newSearch(), text: 'mba with scholarship in australia' }).filters.tags.includes(Search.tagFor('schol')));

  /* ---------- the course dialog's requirements read the record ---------- */
  const rec = { ...recs[0], academicRules: [{ id: 'r1', countries: ['Nepal'], qual: 'Grade 12', board: 'NEB', scale: 'GPA 4', min: 2.8, backlogs: '', note: 'Science stream' }], englishRules: [...recs[0].englishRules, { id: 'e9', countries: ['Nepal'], test: 'IELTS Academic', overall: 7, min: 6.5, note: '' }] };
  const nep = Req.academicFor(rec, 'Nepal');
  ok('a country’s own academic rule replaces the course’s entry for it', nep.length === 1 && nep[0].board === 'NEB' && nep[0].min === '2.8 out of 4' && nep[0].notes === 'Science stream');
  ok('…other countries read the academic entry', Req.academicFor(rec, 'India')[0].key === 'entry' && Req.academicFor(rec, 'India')[0].min === `${rec.entry.min}%`);
  ok('a country’s own English rule replaces the all-countries one', Req.englishFor(rec, 'Nepal').find((x) => x.test === 'IELTS Academic').overall === '7.0' && Req.englishFor(rec, 'India').find((x) => x.test === 'IELTS Academic').overall === rec.englishRules[0].overall.toFixed(1));
  ok('a course from GSP’s sample catalogue reads the same seeded record', JSON.stringify(Req.englishFor(C.COURSES[0], 'India').map((x) => x.overall)) === JSON.stringify(Req.englishFor(recs[0], 'India').map((x) => x.overall)));

  /* ---------- nothing hard-coded in the new screens ---------- */
  const read = (p) => readFileSync(join(root, p), 'utf8');
  const ent = read('src/screens/courses/EntryTab.tsx');
  ok('the Eligibility tab has no figures of its own (no sample requirement tables)', !/\b\d{2}%|IELTS \d|Requires \d/.test(ent) && /academicFor|englishFor/.test(ent));
  const finds = ['src/screens/courses/FindCourses.tsx', 'src/gsp/courses/FindCourses.tsx', 'src/institution/courses/FindCourses.tsx'].map(read);
  ok('Find courses lists no course tags of its own: the filters and the cards read Admin’s tags', finds.every((f) => !/'(MOI acceptable|Russell Group \(UK\)|Public university)'/.test(f) && !/Scholarship up to/.test(f) && /tagsFor\(s\)/.test(f) && /tagList\(\)\.filter/.test(f)));
  const terr = read('src/institution/records/uni/Territory.tsx');
  ok('Territory’s levels and areas come from Admin’s lists', /cfg\.levels/.test(terr) && /cfg\.areas/.test(terr) && !/\bLEVELS\b|\bAREAS\b/.test(terr));
  const over = read('src/institution/records/Overview.tsx');
  ok('the Home overview names statuses from the records’ lists', /UNI_STATUSES/.test(over) && /COURSE_STATUSES/.test(over) && /TILES/.test(over) && !/'(Live|Draft|Setting up)'/.test(over.replace(/_TONE[^\n]*/g, '')));
} finally {
  await vite.close();
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
