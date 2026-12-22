// Jovial, 22 Dec: one chat request asks for several documents (Nesil's way). GSP · Admissions asks for two documents
// in one request; the chat shows one message listing both, each With RP; the RP (connected) uploads each against its
// own row; both go to GSP as Pending review, and the request is done when both are in. The seeded two-document request
// (GSP-24055) shows as one message too.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const URL = process.env.GSP_URL || require('url').pathToFileURL(path.resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'req1222-'));
const file = (n) => { const f = path.join(dir, n); fs.writeFileSync(f, '%PDF-1.4\n'); return f; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-team'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'all', app: '' })); sessionStorage.setItem('i', '1'); } });
  const p = await ctx.newPage(); p.setDefaultTimeout(120000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const role = async (name) => { await p.locator('.proto__rolebtn').click(); await wait(500); await p.locator('.proto__role', { hasText: name }).first().click(); await wait(3000); };
  const apps = async () => { await p.evaluate(() => [...document.querySelectorAll('.pnav__item, .pnav button')].find((x) => x.textContent.trim() === 'Applications')?.click()); await wait(1500); };
  const openApp = async (id) => { if (await p.locator('#ap-q').count()) { await p.fill('#ap-q', id); await wait(700); } await p.getByText(id, { exact: true }).first().click(); await p.waitForSelector('.ahead', { timeout: 60000 }); await wait(900); };
  const pick = async (i, label) => { await p.locator(`#greq-type-${i}`).click(); await wait(300); await p.locator('[role=listbox] [role=option]', { hasText: label }).first().click(); await wait(200); };
  const APP = 'GSP-24055';

  await p.goto(URL + '#home'); await p.waitForSelector('.pnav', { timeout: 240000, state: 'attached' }); await wait(1200);
  await apps(); await openApp(APP);
  // the seeded request: one message, two documents
  const seeded = p.locator('.areq--docs').first();
  ok((await seeded.count()) === 1 && /2 documents/i.test(await seeded.innerText()) && /Gap explanation document/.test(await seeded.innerText()) && /Consent form/.test(await seeded.innerText()), 'GSP: the seeded request is one message listing its two documents');

  await p.getByRole('button', { name: 'Request document' }).click(); await wait(400);
  ok(await p.locator('form[aria-label="Request documents"]').isVisible(), 'GSP: Request documents form opens (Nesil’s rows)');
  await p.getByRole('button', { name: 'Send request' }).click(); await wait(300);
  ok(/Select a document for each row/.test(await p.locator('.greq .gmail__err').innerText()), 'GSP: a document is required');
  const opts = await (async () => { await p.locator('#greq-type-0').click(); await wait(300); const t = await p.locator('[role=listbox] [role=option]').allInnerTexts(); await p.keyboard.press('Escape'); await wait(200); return t.map((x) => x.trim()); })();
  ok(opts.some((x) => /Bank statement/.test(x)) && /^Other/.test(opts[opts.length - 1]), `GSP: options from Admin’s lists, Other last (${opts.length})`);
  await pick(0, 'Bank statement');
  await p.getByRole('button', { name: 'Add another document' }).click(); await wait(300);
  ok((await p.locator('.greqs__row').count()) === 2, 'GSP: Add another document adds a row');
  await pick(1, 'Bank statement');
  await p.locator('#greq-text').fill('Flinders needs 6 months of statements and a short gap letter.');
  await p.getByRole('button', { name: 'Send request' }).click(); await wait(300);
  ok(/asked for twice/.test(await p.locator('.greq .gmail__err').innerText()), 'GSP: the same document twice is refused');
  await pick(1, 'Other');
  await p.locator('#greq-name-1').fill('Gap letter');
  await p.locator('#greq-due').fill('2027-01-10');
  await p.getByRole('button', { name: 'Send request' }).click(); await wait(800);
  ok(!(await p.locator('.greq').count()), 'GSP: the form closes');
  const card = p.locator('.areq--docs').last();
  const ct = await card.innerText();
  ok(/2 documents/i.test(ct) && /Bank statement/.test(ct) && /Gap letter/.test(ct), 'GSP: one message lists both documents');
  ok((await card.locator('.areq__doc .who--you').count()) === 2, 'GSP: each document is With RP');
  ok(/Due 10 Jan/.test(ct) && /6 months of statements/.test(ct), 'GSP: the note and due date show once');
  ok((await p.locator('.achat__list .areq--docs').count()) === 2, 'GSP: one card for the request, not one per document');

  // the RP uploads against each document
  await role('RP Admin'); await apps(); await openApp(APP);
  const rp = p.locator('.areq--docs').last();
  ok((await rp.locator('.areq__doc').count()) === 2 && (await rp.locator('label.nrow__pick').count()) === 2, 'RP: the request lists both documents, an Upload each');
  const ins = rp.locator('input[type=file]');
  await ins.nth(0).setInputFiles(file('sneha_bank_statement.pdf')); await wait(4500);
  const mid = await rp.innerText();
  ok(!(await rp.getAttribute('class')).includes('is-done') && /Sent to GSP/.test(mid) && (await rp.locator('label.nrow__pick').count()) === 1, 'RP: after one upload, that document is sent to GSP and the other still asks');
  await rp.locator('input[type=file]').first().setInputFiles(file('sneha_gap_letter.pdf')); await wait(4500);
  ok((await rp.getAttribute('class')).includes('is-done') && /All uploaded/.test(await rp.innerText()), 'RP: with both in, the request is done');

  // back to GSP: each document is Pending review
  await role('GSP · Admissions'); await apps(); await openApp(APP);
  const done = p.locator('.areq--docs').last();
  ok((await done.getAttribute('class')).includes('is-done') && /All uploaded/.test(await done.innerText()), 'GSP: the request is done');
  ok((await done.locator('.dpill--checking').count()) === 2, 'GSP: each document is Pending review, tracked on its own');
  ok(errs.length === 0, `no page errors${errs.length ? ': ' + errs[0] : ''}`);
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
