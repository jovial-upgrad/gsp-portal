// Nesil's applications work, ported 3 Dec (Jovial): Key details' tabs, bulk reassign, the chat dot, RP Admin's CSV
// picker and "Additional" for an application's rank. The rules under the pages, and scans that the words come from data.
//   cd designs/agency && node tests/unit/apps-port.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
const src = (p) => readFileSync(join(root, 'src', p), 'utf8');
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
try {
  const A = await vite.ssrLoadModule('/src/data/applications.ts');
  const E = await vite.ssrLoadModule('/src/institution/applications/exportColumns.ts');
  const W = await vite.ssrLoadModule('/src/admin/data/mywork.ts');
  const B = await vite.ssrLoadModule('/src/gsp/applications/BulkReassign.tsx');

  // "Additional", not "Secondary"
  ok('ranks read Primary and Additional, from the data module', A.RANKS.primary.label === 'Primary' && A.RANKS.additional.label === 'Additional');
  const files = walk(join(root, 'src')).filter((f) => /\.(tsx?|css)$/.test(f));
  const sec = files.filter((f) => /['"`>]Secondary['"`<]|arank--secondary|rank === 'Secondary'/.test(readFileSync(f, 'utf8')));
  ok('no screen writes "Secondary" for a rank', sec.length === 0, sec.join(', '));

  // Key details' tabs
  ok('Key details has three tabs, Contract details marked GSP only', A.KEY_TABS.map((t) => t.label).join() === 'Course details,Additional details,Contract details' && A.KEY_TABS.filter((t) => t.gsp).map((t) => t.key).join() === 'contract');
  const rpPage = src('screens/applications/AppDetail.tsx');
  ok('the RP’s application page passes no Contract details panel', !/contract\s*:/.test(rpPage) && !/FeeRows/.test(rpPage));
  ok('GSP’s two application pages build Key details from the shared panels', /gspKeyPanels\(/.test(src('gsp/applications/AppDetail.tsx')) && /gspKeyPanels\(/.test(src('institution/applications/AppDetail.tsx')));
  const panels = src('institution/applications/KeyPanels.tsx');
  // Jovial, 18 Dec (Q12): one frame with one Edit (FeesFrame), the base commission inside it
  ok('Contract details holds the commission frame (FeesFrame) and the base commission', /contract:[^\n]*\(\s*<>[\s\S]*<FeesFrame[\s\S]*Base commission/.test(panels));
  const fees = src('finance/commission/AppFees.tsx');
  // Jovial with engineering, 21 Dec (R840): no fee gate on Change status; Finance's trigger asks for Contract details
  ok('21 Dec: Change status has no fee gate', !/enrolBlock|leaveBlock/.test(src('institution/applications/StatusDialog.tsx')) && !/enrolBlock|leaveBlock/.test(fees));
  ok('21 Dec: Trigger commission lines points to Contract details', /in Contract details first/.test(src('finance/commission/store.ts')) && /Trigger commission lines/.test(src('finance/commission/tabs.tsx')));

  // the chat dot for GSP: worked out from the chat
  const m = (from, at) => ({ id: `${from}${at}`, at, from, name: '', text: '' });
  ok('GSP’s new messages: the RP’s after GSP’s last message', A.gspUnread({ chat: [m('gsp', 1), m('you', 2), m('you', 3)] }) === 2);
  ok('…or after GSP last opened the chat', A.gspUnread({ chat: [m('gsp', 1), m('you', 2), m('you', 3)], gspSeen: 2 }) === 1);
  ok('…and none once GSP replied', A.gspUnread({ chat: [m('you', 2), m('gsp', 4)] }) === 0);
  ok('university mail and GSP Assist never count', A.gspUnread({ chat: [m('uni', 5), m('ai', 6)] }) === 0);

  // RP Admin's CSV: only what the RP sees
  const rpKeys = E.RP_EXPORT_COLUMNS.map((c) => c.key);
  ok('the RP’s CSV starts from the list’s columns', E.LIST_COLUMNS.every((c) => rpKeys.includes(c.key)));
  ok('the RP’s CSV leaves out Contract details, GSP’s people and the IP', ['tuitionE', 'scholarship', 'material', 'stype', 'fee', 'alloc', 'appbdm', 'rpbdm', 'partner', 'priority'].every((k) => !rpKeys.includes(k)));
  ok('the RP’s CSV has the IDs and dates its Key details show', ['uniref', 'acceptid', 'start', 'census'].every((k) => rpKeys.includes(k)));
  const who = E.RP_EXPORT_COLUMNS.find((c) => c.key === 'who');
  const sample = A.sampleApplications();
  ok('who has it reads in the RP’s words', sample.every((a) => who.get(a, {}) === A.OWNER_WORD[A.ownerOf(a)]));
  ok('the sample has RP messages GSP hasn’t read (worked out, not stored)', sample.filter((a) => A.gspUnread(a) > 0).length >= 2 && sample.every((a) => a.gspSeen === undefined));

  // bulk reassign: 8 Dec (Jovial, R524) anyone can tick any application that has an allocation
  const list = sample;
  const allocs = B.allocationsOf(list);
  const mine = list.filter((a) => B.canReassign(allocs.get(a.id), 'Freddy Forrest'));
  ok('every allocated application can be ticked, by anyone', mine.length > 0 && mine.length === list.filter((a) => allocs.get(a.id)).length && list.filter((a) => B.canReassign(allocs.get(a.id), 'Nobody Here')).length === mine.length);
  const al = allocs.get(mine[0]?.id);
  ok('the log line names who, the queue and why', !!al && B.reassignLine(al, 'Alfiya Khan', 'On leave') === `Reassigned from ${al.to || 'no one'} to Alfiya Khan (${al.queue}): On leave`);
  ok('why is optional in the log line', !!al && B.reassignLine(al, 'Alfiya Khan', '  ') === `Reassigned from ${al.to || 'no one'} to Alfiya Khan (${al.queue})`);
  ok('an application with no allocation cannot be reassigned', !B.canReassign(null, 'Freddy Forrest'));
  ok('allocationOf is the one rule behind both Key details and bulk reassign', /allocationOf\(/.test(src('gsp/applications/BulkReassign.tsx')) && typeof W.allocationOf === 'function');
} catch (e) {
  fail++;
  console.log('FAIL', e.stack ?? e);
} finally {
  await vite.close();
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
