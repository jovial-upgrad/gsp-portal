// Jovial, 14 Dec: Nesil's dashboards count the platform's records. Scan: no seeded generator, no hash-made numbers, no
// sample records or sample people in the dashboards' files; their only applications come from the platform (source.ts).
import { readdirSync, readFileSync } from 'node:fs';
let pass = 0, fail = 0;
const ok = (m, c, d = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}${c ? '' : `  ${d}`}`); };
const dir = new URL('../../src/admin/dashboards/', import.meta.url);
const files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f));
const hits = (re) => files.flatMap((f) => (re.test(readFileSync(new URL(f, dir), 'utf8')) ? [f] : []));
ok('no seeded generator (rng, Math.random) in the dashboards', hits(/\brng\(|Math\.random/).length === 0, hits(/\brng\(|Math\.random/).join());
ok('no hash-made numbers', hits(/\bhash\(/).length === 0, hits(/\bhash\(/).join());
ok('no sample records (sampleLines, samplePartners, sampleCourseRecs, sampleFx, ENROLMENTS)', hits(/sampleLines|samplePartners|sampleCourseRecs|sampleFx|ENROLMENTS/).length === 0, hits(/sampleLines|samplePartners|sampleCourseRecs|sampleFx|ENROLMENTS/).join());
ok('no sample people, partners or regions', hits(/'India North'|'India South'|Vision Academy|Southbridge|Northgate|Ishaan Verma|COUNSELLORS = \[|BDMS = \[/).length === 0, hits(/'India North'|'India South'|Vision Academy|Southbridge|Northgate|Ishaan Verma|COUNSELLORS = \[|BDMS = \[/).join());
const data = readFileSync(new URL('data.ts', dir), 'utf8');
ok('the applications are the platform’s (data.ts reads source.ts)', /platformApps\(\)/.test(data) && !/Array\.from\(\{ length: n \}/.test(data));
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
