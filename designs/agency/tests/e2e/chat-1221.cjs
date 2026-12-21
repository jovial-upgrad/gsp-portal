// Jovial, 21 Dec (chat answers): nothing answers on its own (Q-C7), GSP's empty chat line (Q-C2), the bell from the
// records (Q-C8), N3 in Logs at most once an hour and Admin's Emails GSP Sends (Q-C9), a Master Partner's message
// labelled with its Master Partner (Q-C10), and unread dots from the chats (Q-C6).
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (role) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript((r) => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } }, role);
    const p = await ctx.newPage(); p.setDefaultTimeout(120000); p.on('pageerror', (e) => errs.push(`${role}: ${e.message}`));
    await p.goto(URL + '#home'); await p.waitForSelector('.pnav', { timeout: 240000, state: 'attached' }); await wait(1200);
    return { p, ctx };
  };
  const menu = async (p, label) => { await p.evaluate((l) => [...document.querySelectorAll('.pnav__item, .pnav button')].find((x) => x.textContent.trim() === l)?.click(), label); await wait(1500); };
  const openApp = async (p, id) => { if (await p.locator('#ap-q').count()) { await p.fill('#ap-q', id); await wait(700); } await p.getByText(id, { exact: true }).first().click(); await p.waitForSelector('.ahead', { timeout: 60000 }); await wait(900); };
  const tab = async (p, k) => { await p.click(`#atab-${k}`); await wait(600); };

  // RP Admin
  { const { p, ctx } = await open('rp-admin');
    await p.locator('.ibtn[aria-label^="Notifications"]:visible').first().click(); await wait(700);
    const notes = await p.locator('.inote').allInnerTexts();
    ok(notes.length > 0, `RP bell: notifications from the records (${notes.length})`);
    ok(!notes.some((t) => /added a student|commission statement|Email sent to/.test(t)), 'RP bell: nothing written in (no sample student, statement or sent-email notes)');
    await p.keyboard.press('Escape'); await wait(400);
    await menu(p, 'Applications');
    ok((await p.locator('.achatdot').count()) >= 1, `RP list: unread dots from the chats (${await p.locator('.achatdot').count()})`);
    await openApp(p, 'GSP-24055');
    const gspBefore = await p.locator('.msg--gsp').count();
    await p.fill('#achat-input', 'Is there anything else Sneha should send?'); await p.keyboard.press('Enter'); await wait(3200);
    ok((await p.locator('.msg--typing').count()) === 0, 'RP chat: no “typing…”');
    ok((await p.locator('.msg--gsp').count()) === gspBefore, 'RP chat: nothing answers on its own');
    ok((await p.$$eval('.msg--you', (e) => e[e.length - 1].textContent)).includes('anything else Sneha'), 'RP chat: the message is there');
    await p.fill('#achat-input', 'Thanks'); await p.keyboard.press('Enter'); await wait(800);
    await tab(p, 'activity');
    const logs = await p.locator('main').innerText();
    const n3 = (logs.match(/Emailed [^\n]+ wrote about Sneha Patil/g) || []).length;
    ok(n3 === 1, `N3: Logs says the officer was emailed, once in the hour (${n3})`);
    await ctx.close(); }

  // GSP · Admissions
  { const { p, ctx } = await open('gsp-team');
    await menu(p, 'Applications');
    const dots = await p.locator('.achatdot').count();
    ok(dots >= 3, `GSP list: unread dots from the partners' chats on the first page (${dots})`);
    await openApp(p, 'GSP-24068');
    const who = await p.locator('.msg__who').allInnerTexts();
    ok(who.some((w) => /Ramesh KC.*Himalaya Partner Network for Himalayan Study Centre/.test(w)), `GSP chat: a Master Partner's message says whose (${who.join(' | ')})`);
    await menu(p, 'Applications');
    await openApp(p, 'GSP-23655');
    const empty = await p.locator('.achat__empty').innerText().catch(() => '');
    ok(empty.includes('No messages yet. Write to the RP, or request a document.'), `GSP empty chat: the PRD's line (${empty})`);
    await ctx.close(); }

  // Master Partner
  { const { p, ctx } = await open('master-partner');
    await menu(p, 'Applications');
    await openApp(p, 'GSP-24068');
    const who = await p.locator('.msg__who').allInnerTexts();
    ok(who.some((w) => /^You/.test(w.trim())), `MP chat: its own message reads “You” (${who.join(' | ')})`);
    await p.fill('#achat-input', 'Any update?'); await p.keyboard.press('Enter'); await wait(2500);
    ok((await p.locator('.msg--gsp').count()) === 0 && (await p.locator('.msg--typing').count()) === 0, 'MP chat: nothing answers on its own');
    await ctx.close(); }

  // GSP · Admin: Emails GSP Sends
  { const { p, ctx } = await open('gsp-admin');
    await p.locator('.pnav__group', { hasText: 'User Roles' }).click(); await wait(300);
    await p.locator('.pfly__item', { hasText: /^\s*(Emails|Inbox)\s*$/ }).first().click(); await wait(800);
    const panel = p.locator('.cfg__panel', { hasText: 'Emails GSP Sends' });
    ok((await panel.count()) === 1 && /N3/.test(await panel.innerText()), 'Admin › Emails: Emails GSP Sends lists N3');
    const box = panel.locator('input[type=checkbox]').first();
    ok(await box.isChecked(), 'N3 is on');
    await box.click({ force: true }); await wait(500);
    ok(!(await box.isChecked()), 'N3 switched off');
    await p.locator('.cfg__history summary').first().click(); await wait(400);
    ok(/N3 \(The RP wrote in the chat\) switched off/.test(await p.locator('.cfg__history').first().innerText()), 'the switch is logged');
    await ctx.close(); }

  ok(errs.length === 0, `no page errors ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
