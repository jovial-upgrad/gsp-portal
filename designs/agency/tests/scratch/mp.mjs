import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const M = await vite.ssrLoadModule('/src/rpops/records/masters.ts');
const D = await vite.ssrLoadModule('/src/rpops/records/data.ts');
const P = await vite.ssrLoadModule('/src/data/partnerApps.ts');
const me = M.mpOfUser(M.sampleMps());
const rps = D.sampleOps().filter((r) => r.mp === me.mp.id);
console.log(me.mp.name, rps.map((r) => `${r.id} ${r.name} since ${r.mpSince}`));
const apps = P.gspApplications(); const studs = P.gspStudents('x');
console.log('app keys', Object.keys(apps[0]).join(','));
console.log('stud keys', Object.keys(studs[0]).join(','));
for (const r of rps) { console.log(apps.filter((x) => x.rp === r.name).map(x=>x.id+' '+x.created+' '+x.status).join(' / ')); console.log(studs.filter((x) => x.rp === r.name).map(x=>x.id+' '+x.added+' '+x.counsellor).join(' / ')); const a = apps.filter((x) => x.rp === r.name); const s = studs.filter((x) => x.rp === r.name || x.agency === r.name); console.log(r.name, 'apps', a.length, a.filter(x=>(x.created??'')>=(r.mpSince??'')).length, 'studs', s.length); }
await vite.close();
