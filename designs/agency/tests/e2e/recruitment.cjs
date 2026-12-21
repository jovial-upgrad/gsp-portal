// GSP · Recruitment (Nesil, 6 Nov, from the access sheet: E edit, V view, - not shown).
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
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.setItem('gsp-proto-role', 'gsp-recruitment'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(90000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell__side nav button');
  await wait(1800);
  const labels = () => p.locator('main button:visible:not(.mbx__folder):not([role=tab]), main label.btn:visible').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ')));
  const edits = async () => (await labels()).filter((l) => EDIT.test(l));
  const has = async (re) => (await labels()).some((l) => re.test(l));
  // a menu item's click waits until its page is the current one (pages can take seconds to open under load)
  const nav = (label) => {
    const l = p.locator('.shell__side nav button', { hasText: new RegExp(`^${label}$`) }).first();
    return { count: () => l.count(), click: async () => { await l.click(); await p.waitForFunction((lab) => [...document.querySelectorAll('.shell__side nav button[aria-current=page]')].some((x) => x.textContent.trim().startsWith(lab)), label, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(800); } };
  };
  const tab = (name) => p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: new RegExp(`^${name}`) }).first();
  const tabNames = async () => (await p.locator('main [role=tab]:not(.akeys__tabs *)').allInnerTexts()).map((x) => x.trim().split('\n')[0].replace(/\s*\d+$/, ''));
  const text = async () => p.locator('main').innerText();

  const panelEdits = async () => (await p.locator('main [role=tabpanel] button:visible, main [role=tabpanel] label.btn:visible').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ')))).filter((l) => EDIT.test(l));
  const menu = (await p.locator('.shell__side nav button').allInnerTexts()).map((x) => x.trim());
  // 18 Nov (Jovial): Recruitment doesn't see Institution partners
  ok(menu.join('|') === 'Home|My work|Students|Applications|Course search|Recruitment partners|Master Partners', 'menu: ' + menu.join(', '));
  ok((await p.locator('.shell__brand').innerText()).replace(/\s+/g, ' ').includes('GSP Recruitment'), 'GSP Recruitment beside the logo');
  ok((await p.locator('.shell__sidefoot').innerText()).includes('Aditya Rao'), 'signed in as Aditya Rao, GSP · Recruitment');

  await nav('My work').click(); await wait(700);
  // tasks come from the task rules over the records (Aditya's: T37, check in with a quiet RP)
  ok((await p.locator('.iw-tab tbody tr').count()) > 0 && (await has(/Mark as completed/)), 'My work: E (Aditya’s tasks, Mark as completed)');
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
  ok((await tabNames()).join('|') === 'Chat|Documents|Commission|Logs', 'Application record: Chat, Documents, Commission, Logs; no Mail or Submission (' + (await tabNames()).join(', ') + ')');
  ok(!(await has(/^Change status$/)), 'Application record: V (no Change status)');
  await tab('Chat').click(); await wait(300);
  ok((await p.locator('#achat-input').count()) === 1, 'Application › Chat: E');
  await tab('Documents').click(); await wait(300);
  ok((await panelEdits()).length === 0, 'Application › Documents: V ' + (await panelEdits()).join(', '));
  await tab('Commission').click(); await wait(300);
  ok((await panelEdits()).length === 0 && (await p.locator('.acard--keys').textContent()).includes('Base commission'), 'Application › Commission: V (Key details › Contract details has the base commission, 3 Dec)');

  await nav('Recruitment partners').click(); await wait(700);
  ok((await p.locator('.iviewonly--page').count()) === 0, 'Recruitment partners list: E (no view-only line)');
  await p.locator('main tbody tr, main .irow__open').first().click(); await wait(800);
  ok(await has(/^Edit the details$/), 'Recruitment partner record: E (Edit the details)');
  await tab('Branches').click(); await wait(300);
  const addB = await has(/^Add branch$/);
  await tab('Team').click(); await wait(300);
  ok(addB && (await has(/^Add team member$/)), 'Recruitment partner › Branches and Team tabs: E');
  await tab('Overview').click(); await wait(300);
  await tab('Onboarding').click(); await wait(300);
  ok((await panelEdits()).length === 0, 'Recruitment partner › Documents and Agreement: V ' + (await panelEdits()).join(', '));
  await tab('Commission').click(); await wait(300);
  // round 3 (Finance, 2 Dec): an RP's Commission tab shows its agreement and active terms, or that it has no record yet
  ok((await panelEdits()).length === 0 && /Partner’s share|No commission record yet/.test(await text()), 'Recruitment partner › Commission: V');

  await nav('Master Partners').click(); await wait(700);
  ok((await edits()).length === 0, 'Master Partners list: V ' + (await edits()).join(', '));
  await p.locator('main tbody tr, main .irow__open').first().click(); await wait(800);
  const mt = await tabNames();
  ok(mt.includes('Documents') && mt.includes('Commission'), 'Master Partner: Documents and Commission shown');
  for (const t of mt) { await tab(t).click(); await wait(300); const e = await edits(); ok(e.length === 0, `Master Partner › ${t}: V${e.length ? ' (found ' + e.join(', ') + ')' : ''}`); }

  ok(!(await nav('Institution partners').count()), 'Institution partners: not shown (18 Nov)');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(`${pass} passed, ${fails.length} failed`);
  process.exit(fails.length ? 1 : 0);
})();
