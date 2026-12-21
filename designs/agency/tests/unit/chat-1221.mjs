// Jovial, 21 Dec (chat answers): the bell starts from the records (Q-C8), unread dots come from the chats (Q-C6),
// N3 emails the officer at most once an hour (Q-C9), nothing in the chat answers on its own (Q-C7), and a Master
// Partner's message carries its Master Partner (Q-C10).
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
  const A = await vite.ssrLoadModule('/src/data/applications.ts');
  const I = await vite.ssrLoadModule('/src/data/inbox.ts');
  const P = await vite.ssrLoadModule('/src/data/partnerApps.ts');
  const E = await vite.ssrLoadModule('/src/data/systemEmails.ts');
  const S = await vite.ssrLoadModule('/src/data/students.ts');

  // Q-C8: every notification the bell starts with is one the records make
  const apps = A.sampleApplications();
  const studs = S.sampleStudents('Karthik Nair');
  const about = (a) => { const s = studs.find((x) => x.id === a.studentId); return { student: s ? `${s.first} ${s.last}` : 'A student', uni: A.courseOf(a).uni.name, agency: a.rp ?? 'Global Pathways' }; };
  for (const role of ['rp', 'gsp']) {
    const list = role === 'rp' ? apps : P.gspApplications();
    const made = I.notesFromRecords(role, list, about);
    const bell = I.notesFor(role, { access: 'all', agency: 'Global Pathways', apps: list, about });
    const ids = new Set(made.map((n) => n.id));
    const stray = bell.filter((n) => !ids.has(n.id) && n.id !== 'n-verified');
    ok(`${role}: no notification exists that no rule produced`, stray.length === 0, JSON.stringify(stray.map((n) => n.id)));
    ok(`${role}: the bell has some notifications from the records`, made.length > 0, String(made.length));
    ok(`${role}: at most 12, the last 14 days, older than a day read`, made.length <= 12 && made.every((n) => n.at >= Date.now() - 14 * 86_400_000 && (n.at < Date.now() - 86_400_000 ? n.read : !n.read)));
    ok(`${role}: no empty quotes`, made.every((n) => !n.text.includes('“”')), JSON.stringify(made.map((n) => n.text)));
    ok(`${role}: every one points at an application it has`, made.every((n) => n.to && 'app' in n.to && list.some((a) => a.id === n.to.app)));
  }
  ok('inbox.ts writes no notifications in', !/id: 'n-(rp|g)-\d/.test(src('src/data/inbox.ts')));

  // Q-C6: the agency's unread count is the chat's
  ok('sample unread = GSP messages after the agency’s last', apps.every((a) => a.unread === A.rpUnread(a)) && apps.some((a) => a.unread > 0));
  ok('no written-in unread counts in the sample', !/\n\s+unread: [1-9]/.test(src('src/data/applications.ts')));
  const g = P.gspApplications();
  ok('GSP starts with new messages from partners (not only the sample agency)', g.filter((a) => a.rp && A.gspUnread(a) > 0).length >= 3, String(g.filter((a) => a.rp && A.gspUnread(a) > 0).length));
  ok('a partner question only on an open application with GSP', g.filter((a) => a.chat.some((m) => m.id.startsWith('m-ask-'))).every((a) => A.isOpen(a) && A.ownerOf({ ...a, chat: [] }) === 'gsp'));
  ok('the questions are the same each time', JSON.stringify(P.gspApplications().map((a) => a.chat.length)) === JSON.stringify(g.map((a) => a.chat.length)));

  // Q-C9: N3
  const a0 = { ...apps.find((a) => a.id === 'GSP-24102'), history: [] };
  const c = { agency: 'Global Pathways', student: 'Priya Raman', at: 1_000_000_000_000 };
  const a1 = E.withN3(a0, c);
  ok('N3: the message emails the officer, in Logs', a1.history.length === 1 && a1.history[0].text === `Emailed ${E.officerOf(a0)}: Global Pathways wrote about Priya Raman`, JSON.stringify(a1.history));
  ok('N3: not again within the hour', E.withN3(a1, { ...c, at: c.at + 30 * 60_000 }).history.length === 1);
  ok('N3: again after an hour', E.withN3(a1, { ...c, at: c.at + 61 * 60_000 }).history.length === 2);
  E.setSystemEmailSource(() => E.sampleSystemEmails().map((x) => ({ ...x, on: false })));
  ok('N3: none when Admin switches it off', E.withN3(a0, c).history.length === 0);
  E.setSystemEmailSource(E.sampleSystemEmails);

  // Q-C7: nothing answers on its own; Q-C10: a Master Partner's message
  const assist = src('src/screens/applications/Assist.tsx');
  ok('the RP chat makes up no reply or typing', !/setTimeout/.test(assist) && !/is typing/.test(assist) && !/from: 'gsp'/.test(assist));
  ok('the RP application page makes up no GSP message', !/from: 'gsp'/.test(src('src/screens/applications/AppDetail.tsx')));
  ok('a Master Partner message keeps its Master Partner', /mp: writer\.mp/.test(assist) && /for \$\{agency\}/.test(src('src/institution/applications/Chat.tsx')) && /for \$\{agency\}/.test(src('src/gsp/applications/Chat.tsx')));
  ok('GSP’s empty chat line', src('src/institution/applications/Chat.tsx').includes('No messages yet. Write to the RP, or request a document.') && src('src/gsp/applications/Chat.tsx').includes('No messages yet. Write to the RP, or request a document.'));
} catch (e) {
  fail++;
  console.log('FAIL threw', e.stack);
}
console.log(`${pass} passed, ${fail} failed`);
await vite.close();
process.exit(fail ? 1 : 0);
