import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
const A = await vite.ssrLoadModule('/src/data/applications.ts');
const S = await vite.ssrLoadModule('/src/data/students.ts');
const extra = store.enrolmentsOf(A.sampleApplications(), S.sampleStudents(''));
const r = engine.compute(engine.settleAll(store.commState(), store.ctxOf(), extra), store.ctxOf(), extra);
for (const [app, x] of r.byApp) { const n = x.rpUsed?.notices ?? []; if (n.length) console.log(app, x.student ?? '', x.rpItem?.txs.map(t=>`${t.type}:${t.status}:${t.rpSees}`).join(','), n.join('|')); }
await vite.close();
