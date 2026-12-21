// GSP · RP Ops, checked against Nesil's access sheet (6 Nov: E edit, V view, - not shown).
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/index.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0;
const fails = [];
const ok = (c, m) => (c ? (pass++, console.log('PASS ', m)) : (fails.push(m), console.log('FAIL ', m)));
const EDIT = /^(Add|Edit|Save|Delete|Remove|New (mail|application|announcement|Master)|Import|Upload|Update QS|Assign(\s|$)|Reassign|Mark as completed|Publish|Go live|Pause|Resume|Withdraw|Change|Start application|Send|Reject|Accept|Request|Verify|Link|Unlink|Set (in)?active|Hide|Unpublish|Show again|Publish again|Make (in)?active)/i;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.setItem('gsp-proto-role', 'rp-ops'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home');
  await wait(1800);
  const labels = () => p.locator('main button:visible:not(.mbx__folder):not([role=tab]), main label.btn:visible').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ')));
  const edits = async () => (await labels()).filter((l) => EDIT.test(l));
  const has = async (re) => (await labels()).some((l) => re.test(l));
  const nav = (label) => p.locator('.shell__side nav button', { hasText: new RegExp(`^${label}$`) }).first();
  const tab = (name) => p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: new RegExp(`^${name}`) }).first();
  const tabNames = async () => (await p.locator('main [role=tab]:not(.akeys__tabs *)').allInnerTexts()).map((x) => x.trim().split('\n')[0].replace(/\s*\d+$/, ''));
  const text = async () => p.locator('main').innerText();

  const panelEdits = async () => (await p.locator('main [role=tabpanel] button:visible, main [role=tabpanel] label.btn:visible').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ')))).filter((l) => EDIT.test(l));
  const menu = (await p.locator('.shell__side nav button').allInnerTexts()).map((x) => x.trim());
  ok(menu.join('|') === 'Home|Inbox|My work|Dashboards|Students|Applications|Course search|Recruitment partners|Master Partners|Institution partners|Notices', 'menu (Notices: 11 Nov, R103; Students first, Commission setup: 18 Nov): ' + menu.join(', '));

  await nav('My work').click(); await wait(700);
  ok(await has(/Mark as completed|Assign/), 'My work: E');
  await nav('Inbox').click(); await wait(700);
  ok((await p.locator('.mbx__row').count()) > 0 && !(await has(/^(New mail|Connect inboxes)$/)), 'Mail: V (reads, no New mail or Connect)');
  await p.locator('.mbx__row').first().click(); await wait(500);
  ok(!(await has(/^(Reply|Forward|Archive)$/)), 'Mail: V (no Reply, Forward or Archive)');
  await nav('Course search').click(); await wait(700);
  await (await p.fill('#fc-q', 'mba uk'), await p.press('#fc-q', 'Enter')); await wait(1200);
  ok((await p.locator('main').getByRole('button', { name: /^Apply/ }).count()) > 0, 'Find courses: E');
  ok(!(await text()).includes('Base commission'), 'Find courses › Commissions: not shown');

  await nav('Students').click(); await wait(700);
  ok((await edits()).length === 0, 'Students list: V ' + (await edits()).join(', '));
  await p.locator('main tr.srow').first().locator('td').first().click(); await wait(800);
  ok((await edits()).length === 0, 'Student record: V ' + (await edits()).join(', '));
  await tab('Documents').click(); await wait(400);
  ok((await edits()).length === 0, 'Student documents: V ' + (await edits()).join(', '));

  await nav('Applications').click(); await wait(700);
  ok((await edits()).length === 0, 'Applications list: V ' + (await edits()).join(', '));
  await p.locator('main .arow, main tbody tr').first().click(); await wait(900);
  // QA round 3 (2 Dec, R211): Mail shows the mail linked to it from GSP's inboxes (no university mail desk)
  ok((await tabNames()).join('|') === 'Chat|Mail|Documents|Logs', 'Application record: Chat, Mail (linked mail only), Documents, Logs; no Submission or Commission (' + (await tabNames()).join(', ') + ')');
  ok((await edits()).length === 0 && !(await text()).includes('Base commission'), 'Application record: V, no commission ' + (await edits()).join(', '));
  await tab('Chat').click(); await wait(300);
  ok((await p.locator('#achat-input').count()) === 0, 'Application › Chat: V (no message box)');
  await tab('Documents').click(); await wait(300);
  ok((await edits()).length === 0, 'Application › Documents: V');

  await nav('Recruitment partners').click(); await wait(700);
  await p.locator('main tbody tr, main .irow__open').first().click(); await wait(800);
  const editD = await has(/^Edit the details$/);
  await tab('Branches').click(); await wait(300);
  const addB = await has(/^Add branch$/);
  await tab('Team').click(); await wait(300);
  ok(editD && addB && (await has(/^Add team member$/)), 'Recruitment partner record, Branches, Team tabs: E');
  await tab('Overview').click(); await wait(300);
  ok((await tabNames()).includes('Commission'), 'Recruitment partner: a Commission tab, to look at, as in Nesil’s (Jovial, 16 Dec; narrows R113/R183)');
  await tab('Onboarding').click(); await wait(300);
  ok(await has(/^(Verify|Send agreement|Send new agreement|Send back)/), 'Recruitment partner › Documents and Agreement: E');

  await nav('Master Partners').click(); await wait(700);
  ok(await has(/^New Master Partner$/), 'Master Partners list: E');
  await p.locator('main tbody tr, main .irow__open').first().click(); await wait(800);
  ok(await has(/^Edit the details$/), 'Master Partner record: E');
  await tab('Documents').click(); await wait(300);
  ok(await has(/^Upload a document$/), 'Master Partner › Documents: E');
  ok(!(await tabNames()).includes('Commission'), 'Master Partner: no Commission tab (R113)');

  await nav('Institution partners').click(); await wait(700);
  ok(await has(/^Add a partner$/), 'Institution partners list: E');
  await p.locator('main .irow__open').first().click(); await wait(800);
  ok(await has(/^Edit details$/), 'Institution partner record: E');
  await tab('Documents').click(); await wait(300);
  ok(await has(/^Add /), 'Institution partner › Documents: E');
  ok(!(await tabNames()).includes('Commission'), 'Institution partner: no Commission tab (R113)');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(`${pass} passed, ${fails.length} failed`);
  process.exit(fails.length ? 1 : 0);
})();
