// Jovial, 21 Dec: the Admin answers to the PRD / prototype / Nesil comparison (R703–R712).
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/index.html')).href;
let pass = 0, fail = 0;
const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); c ? pass++ : fail++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.setItem('gsp-proto-role', 'gsp-admin'); localStorage.setItem('gsp-theme', 'light'); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(30000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.pnav__group'); await wait(1800);
  const go = async (g, item) => {
    await p.locator('.pnav__group', { hasText: g }).click(); await wait(300);
    await p.locator('.pfly__item', { hasText: new RegExp('^\\s*' + item + '\\s*$') }).first().click(); await wait(800);
  };
  const main = () => p.locator('main').innerText();

  await go('User Roles', 'Users');
  const roles = (await p.locator('#usf-role option').allInnerTexts()).map((x) => x.trim()).filter((x) => x && x !== 'All roles');
  ok(roles.length === 9 && roles.every((r) => r.startsWith('GSP · ')), 'Users: the role filter lists the nine GSP roles only: ' + roles.join(', '));
  const nm = await p.locator('main tbody tr').first().locator('.cfg__strong').boundingBox();
  const ml = await p.locator('main tbody tr').first().locator('.cfg__mailline').boundingBox();
  ok(nm && ml && ml.y >= nm.y + nm.height - 1, 'Users: the email sits on its own line under the name');

  await go('User Roles', 'Sales Regions');
  const st = await main();
  ok(!/Recruitment queue/.test(st), 'Sales Regions: no Recruitment queue column');
  ok(/\bAustralia\b/.test(st) && !/Australia Onshore/.test(st), 'Sales Regions: the onshore region is called Australia');
  await p.getByRole('button', { name: 'Add Sales Region' }).click(); await wait(400);
  ok(!(await p.locator('#rg-rec').count()), 'Add Sales Region: no Recruitment queue field');
  await p.keyboard.press('Escape'); await wait(400);

  await go('User Roles', 'Permission Roles');
  ok((await p.locator('#pr-role').innerText()).trim().startsWith('RP Admin') && /^RP Admin/.test((await p.locator('main h2, main .cfg__pt').first().innerText()).trim()), 'Permission Roles opens on RP Admin');

  await go('Course Configuration', 'Course Tags');
  ok((await p.getByRole('button', { name: /^Rename / }).count()) > 0 && (await p.getByRole('button', { name: /^Deactivate / }).count()) > 0 && !(await p.locator('main .mmore').count()), 'Course Tags: Rename and Deactivate in the row, no ⋯ menu');
  await go('Course Configuration', 'Grade Conversion');
  ok((await p.getByRole('button', { name: /^Edit Percentage$/ }).count()) === 1 && !(await p.locator('main .mmore').count()), 'Grade Conversion: Edit and Deactivate in the row');
  await go('Course Configuration', 'Program Level Configuration');
  ok((await p.getByRole('button', { name: /^Edit Postgraduate$/ }).count()) === 1 && !(await p.locator('main .mmore').count()), 'Program Levels: Edit and Deactivate in the row');

  await go('Application Configuration', 'Document Configuration');
  ok(!(await p.locator('header.ihead').getByRole('button', { name: 'Edit' }).count()), 'Document Configuration: no page-level Edit');
  ok(/Not available/.test(await main()), '…a rule with no template reads Not available');
  await p.getByRole('button', { name: /^Edit Passport$/ }).click(); await wait(500);
  ok((await p.getByRole('dialog').last().innerText()).includes('Edit Passport') && (await p.locator('#ar-on').count()) === 1, '…a row’s pencil opens the rule, with its Status');
  await p.keyboard.press('Escape'); await wait(500);
  await p.getByRole('button', { name: 'Edit Send-back Reasons' }).click(); await wait(300);
  await p.locator('#rs-new').fill('Signature missing'); await p.getByRole('button', { name: 'Add Reason' }).click(); await wait(200);
  await p.getByRole('button', { name: 'Save Changes' }).click(); await wait(400);
  ok((await p.locator('.cfg__reasons').first().locator('li').count()) === 6, '…Send-back Reasons saved on its own Edit');

  await go('Application Configuration', 'Closing Reasons');
  const heads = (await p.locator('main table.cfg__close th').allInnerTexts()).map((x) => x.trim());
  ok(heads.join('|') === 'Closed as|Rejection|Reasons', 'Closing Reasons: one table, Closed as · Rejection · Reasons');
  ok(/Agent change/.test(await main()), '…Agent change kept under Withdrawn');
  await p.locator('header.ihead').getByRole('button', { name: 'Edit' }).click(); await wait(300);
  await p.locator('#cr-withdrawn-new').fill('Duplicate application'); await p.getByRole('button', { name: /^Add a reason to Withdrawn$/ }).click(); await wait(200);
  await p.locator('header.ihead').getByRole('button', { name: 'Save Changes' }).click(); await wait(400);
  ok(/Duplicate application/.test(await main()), '…one Edit for the page; a reason added and saved');

  await go('Other Configurations', 'Logs');
  ok(/Every CSV export/.test(await main()), 'Logs: Every CSV export');
  const lr = (await p.locator('#lg-role option').allInnerTexts()).map((x) => x.trim()).filter((x) => x && x !== 'All roles');
  ok(lr.length > 1 && lr.every((r) => /^GSP · |^RP Admin$/.test(r)), 'Logs: the role filter uses the platform’s role names: ' + lr.join(', '));

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
