// Jovial, 16 Dec: Finance › Commission setup › Notices: the table (Expired, no Which enrolments, Who gets it opens the RPs it
// reaches) and the Add notice form (Who gets it in Nesil's layout, Universities after a destination, the green summary).
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.setDefaultTimeout(90000);
  await p.goto(URL + '#home'); await p.waitForSelector('.shell__side nav button', { timeout: 120000 }); await wait(800);
  await p.evaluate(() => { location.hash = '#home/setup'; }); await wait(1200);
  await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Notices/ }).first().click(); await wait(500);
  const heads = (await p.locator('main thead th').allInnerTexts()).map((x) => x.trim());
  ok(!heads.includes('Which enrolments') && heads.includes('Who gets it'), `Notices table: no Which enrolments column (${heads.join(', ')})`);
  const page = await p.locator('main').innerText();
  ok(/Expired/.test(page) && !/\bEnded\b/.test(page), 'Notices table: an ended notice reads Expired, in the row and the status switch');
  // Who gets it opens the RPs it reaches
  const row = p.locator('main tbody tr', { hasText: 'UK Promotion 2026' });
  await row.locator('.cset-who-open').click(); await wait(500);
  const dlg = p.getByRole('dialog');
  const dt = await dlg.innerText();
  ok(/Who gets UK Promotion 2026/.test(dt) && (await dlg.locator('.ilist__item').count()) > 0 && /\d+ RPs?/.test(dt), `Who gets it opens the RPs it reaches (${dt.split('\n').slice(0, 2).join(' / ')})`);
  await dlg.getByRole('button', { name: 'Close' }).last().click(); await wait(400);
  // the Add notice form
  await p.getByRole('button', { name: 'Add notice' }).first().click(); await wait(800);
  const sheet = p.locator('.sheet').last();
  const box = async (id) => sheet.locator(`#${id}`).boundingBox();
  const [reg, mps, rps] = [await box('cnt-regions'), await box('cnt-mps'), await box('cnt-rps')];
  ok(reg && mps && rps && Math.abs(reg.y - mps.y) < 4 && mps.x > reg.x + 100 && rps.y > reg.y + 20 && rps.width > reg.width * 1.5, 'Who gets it: sales regions and master partners side by side, RPs wide below');
  ok(!/RPs with a (commission )?record/.test(await sheet.innerText()), 'Who gets it: no “RPs with a record” text');
  await sheet.locator('#cnt-rps').click(); await wait(300);
  ok((await p.locator('.imp__panel input[type=search]').count()) === 1 && (await p.locator('.imp__panel .imp__opt--all', { hasText: 'Select all' }).count()) === 1, 'RPs: a search and Select all');
  await p.locator('.imp__panel .imp__opt--all', { hasText: 'Select all' }).click(); await wait(200);
  await p.locator('.imp__acts').getByRole('button', { name: 'Done' }).click(); await wait(300);
  const reach = await sheet.locator('.nreach').innerText();
  ok(/Reaches \d+ RPs/.test(reach) && (await sheet.locator('.nreach svg').count()) === 1, `the reach line with the partner icon (${reach.trim()})`);
  // Universities waits for a destination, then lists that destination's universities
  ok(await sheet.locator('#cnt-unis').isDisabled(), 'Universities is disabled until a destination is chosen');
  await sheet.locator('#cnt-dests').click(); await wait(300);
  await p.locator('.imp__opt', { hasText: /^\s*New Zealand\s*$/ }).first().click(); await wait(200);
  await p.locator('.imp__acts').getByRole('button', { name: 'Done' }).click(); await wait(300);
  ok(!(await sheet.locator('#cnt-unis').isDisabled()), 'Universities opens once a destination is chosen');
  await sheet.locator('#cnt-unis').click(); await wait(300);
  const uniOpts = (await p.locator('.imp__panel .imp__opt').allInnerTexts()).map((x) => x.trim());
  ok(uniOpts.length > 0 && uniOpts.some((x) => /Waikato/.test(x)) && !uniOpts.some((x) => /Coventry|Deakin|Leeds/.test(x)), `Universities lists only New Zealand’s (${uniOpts.join(', ')})`);
  await p.locator('.imp__panel .imp__opt', { hasText: /Waikato/ }).first().click(); await wait(200);
  await p.locator('.imp__acts').getByRole('button', { name: 'Done' }).click(); await wait(300);
  // share plus amount: the green box says the number and the university's currency
  await sheet.locator('#cnt-benefit-field').click(); await wait(200);
  await p.getByRole('option', { name: 'Share plus amount per enrolment' }).click(); await wait(300);
  ok((await sheet.locator('.cset-sum').count()) === 0, 'no summary until both fields are filled');
  await sheet.locator('#cnt-share').fill('10'); await sheet.locator('#cnt-amount').fill('80'); await wait(300);
  const sum = (await sheet.locator('.cset-sum').innerText().catch(() => '')).trim();
  ok(/10% of GSP’s commission/.test(sum) && /NZD 80 \(the university’s currency\) per enrolment/.test(sum), `share plus amount: the green box with the number and currency (${sum})`);
  // % of tuition: each picked university gets its own % field
  await sheet.locator('#cnt-benefit-field').click(); await wait(200);
  await p.getByRole('option', { name: '% of tuition' }).click(); await wait(300);
  ok((await sheet.locator('.ctuni__row', { hasText: /Waikato/ }).count()) === 1, '% of tuition: the picked university has its own % field');
  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
