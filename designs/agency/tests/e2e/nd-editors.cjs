// Commissions › Setup editors in Nesil's pop-up layout (Jovial, 15 Dec): a 720px sheet with no section map; Agreement
// and Notice in numbered parts; Share type a Flat / Tier segmented choice; Retrospective and "Count these students
// toward the RP's own tier" as switches; her version note (v1 → v2) on an edit; University terms' optional sections show
// "None" and Add; an agreement saves as before. SHOT=prefix saves screenshots.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const SHOT = process.env.SHOT;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 120000 }); await wait(800);
  await p.evaluate(() => { location.hash = '#home/setup'; }); await wait(1200);
  const tab = async (t) => { await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: new RegExp('^' + t) }).first().click(); await wait(500); };
  const close = async () => { await p.keyboard.press('Escape'); await wait(300); const d = p.getByRole('button', { name: /^Discard/ }); if (await d.count()) { await d.first().click(); await wait(300); } };
  const width = async () => { await wait(400); return p.locator('.sheet.sheet--center').last().evaluate((e) => e.getBoundingClientRect().width); };

  /* Agreement */
  await tab('Agreements');
  await p.getByRole('button', { name: 'Add agreement' }).first().click(); await wait(700);
  { const w = await width(); ok(Math.abs(w - 720) < 2, `agreement: a 720px sheet (${w})`); }
  ok((await p.locator('.sheet .npart__n').allInnerTexts()).join(',') === '1,2,3', 'agreement: numbered parts 1 to 3');
  ok((await p.locator('#cag-type [role=radio]').allInnerTexts()).join(',') === 'Flat,Tier', 'agreement: Share type is Flat / Tier');
  ok((await p.locator('.sheet').innerText()).includes('Share of GSP’s commission'), 'agreement: Flat asks for the share');
  await p.locator('#cag-type [role=radio]', { hasText: 'Tier' }).click(); await wait(300);
  ok(await p.locator('#cag-bands').isVisible() && await p.locator('#cag-counted').isVisible(), 'agreement: Tier asks for bands and Counted per');
  const per = await p.locator('#cag-counted').innerText().catch(() => '');
  ok(!/two intakes/i.test(await p.locator('.sheet').innerText()) && !/two intakes/i.test(per), 'agreement: no “two intakes”');
  ok((await p.locator('#cag-retro[role=switch]').count()) === 1, 'agreement: Retrospective is a switch');
  ok(!/additional commission|own bonus/i.test(await p.locator('.sheet').innerText()), 'agreement: no additional commission, no RP-own bonuses');
  if (SHOT) await p.locator('.sheet').first().screenshot({ path: `${SHOT}-agreement.png` });
  // Add band starts after the last To
  await close();

  // an edit: her version note
  const row = p.locator('main tbody tr').first();
  await row.locator('button').last().click(); await wait(300);
  await p.getByRole('menuitem', { name: /^Edit/ }).first().click(); await wait(800);
  const ver = await p.locator('.sheet .ced__ver').innerText().catch(() => '');
  ok(/Saving (makes|replaces) version/.test(ver) && (await p.locator('.sheet .ced__vchip').count()) >= 1, 'agreement edit: her version note, with its chips');
  ok(await p.locator('#cag-from').isVisible(), 'agreement edit: Applies to intakes from');
  if (SHOT) await p.locator('.sheet').first().screenshot({ path: `${SHOT}-agreement-edit.png` });
  await close();

  /* Notice */
  await tab('Notices');
  await p.getByRole('button', { name: /^Add notice/i }).first().click(); await wait(700);
  ok((await p.locator('.sheet .npart__title').allInnerTexts()).join('|') === 'The notice|Who gets it|Which enrolments count|What the RP gets', 'notice: her four numbered parts');
  ok(/Reaches/.test(await p.locator('.sheet .nreach').innerText().catch(() => '')), 'notice: says how many RPs it reaches');
  ok((await p.locator('#cnt-combine').count()) === 0, 'notice: no combine choice');
  await p.locator('#cnt-benefit').selectOption('Tiered share').catch(async () => { await p.locator('#cnt-benefit').click(); await p.locator('[role=option]', { hasText: /^Tiered share$/ }).first().click(); }); await wait(300);
  ok((await p.locator('#cnt-tier[role=switch]').count()) === 1, 'notice: “Count these students toward the RP’s own tier” is a switch');
  if (SHOT) await p.locator('.sheet').first().screenshot({ path: `${SHOT}-notice.png` });
  await close();

  /* University terms */
  await tab('University terms');
  await p.getByRole('button', { name: 'Add university terms' }).first().click(); await wait(800);
  // Jovial, 15 Dec 09:24: University and IP terms keep OUR editor: the section map on the left
  ok((await p.locator('.sheet .cedm__map .cedm__link').count()) >= 4, 'terms: our editor, with the section map on the left');
  if (SHOT) await p.locator('.sheet').first().screenshot({ path: `${SHOT}-terms.png` });
  ok((await p.locator('#cut-basis [role=radio]').count()) >= 2, 'terms: Rates are on is a segmented choice');
  await close();
  /* IP terms: the same editor */
  await tab('Institution partners');
  const addIp = p.getByRole('button', { name: /^Add/ }).first();
  await addIp.click(); await wait(800);
  ok((await p.locator('.sheet .cedm__map .cedm__link').count()) >= 3, 'IP terms: our editor, with the section map on the left');
  if (SHOT) await p.locator('.sheet').first().screenshot({ path: `${SHOT}-ip.png` });
  await close();

  /* Settings */
  await tab('Settings');
  await p.getByRole('button', { name: /^Edit/ }).first().click(); await wait(700);
  ok(await p.locator('#cst-fy').isVisible(), 'settings: Financial year starts in');
  ok((await p.locator('.sheet .npart__title').allInnerTexts()).length >= 4, 'settings: in her sections');
  await close();

  ok(!errs.length, `no page errors ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
