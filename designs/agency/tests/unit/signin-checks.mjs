// Jovial, 21 Dec (sign-in review Q8): after the right code, a deactivated GSP user and someone removed from an RP's
// team are refused, read from the records; anyone else comes in.
//   cd designs/agency && node tests/unit/signin-checks.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const { signInRefusal, gspMemberLookup } = await vite.ssrLoadModule('/src/data/signinChecks.ts');
  const { sampleUsers } = await vite.ssrLoadModule('/src/admin/data/config.ts');
  const { sampleOps } = await vite.ssrLoadModule('/src/rpops/records/data.ts');
  const off = sampleUsers().find((u) => u.status === 'Deactivated');
  ok('a deactivated GSP user is refused: access turned off', !!off && /turned off/.test(signInRefusal(off.email)?.title ?? ''), off?.email);
  const rp = sampleOps().find((r) => (r.former ?? []).length);
  const gone = rp?.former?.[0];
  ok('someone removed from an RP team is refused, naming the RP', !!gone && signInRefusal(gone.email)?.title === `You no longer have access to ${rp.name}.`, JSON.stringify(signInRefusal(gone.email)) + ' ' + rp.team.map((m) => m.email).join());
  ok('a current team member comes in', signInRefusal(rp.team[0].email) === null);
  const act = sampleUsers().find((u) => u.role === 'GSP · Admissions' && u.status === 'Active');
  ok('GSP · Admissions finds its own users by email', gspMemberLookup('GSP · Admissions')(act.email)?.email === act.email);
  ok('and not a deactivated one', gspMemberLookup('GSP · Admissions')(off.email) === null);
} catch (e) { console.log('ERROR', e.stack); fail++; }
console.log(`\n${pass} passed, ${fail} failed`);
await vite.close();
process.exit(fail ? 1 : 0);
