// Nesil's Institution work, brought into ours (Jovial, 3 Dec, branch port-inst): the Home overview, an institution
// partner's Logs, a perpetual agreement, territory blocks by city, level and dates, fees by region, scholarships in the
// university's currency, View in Institution; and screenshots at 1440 and 390 px.
//   GSP_URL=file://$PWD/dist-artifact/gsp-partner-portal.html node tests/e2e/inst-port.cjs
const { chromium } = require('playwright');
const path = require('path');
const URL = process.env.GSP_URL || require('url').pathToFileURL(path.resolve(__dirname, '../../dist-artifact/index.html')).href;
const SHOTS = process.env.SHOTS || '';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m, extra = '') => (c ? pass++ : fail++, console.log(`${c ? 'PASS' : 'FAIL'}  ${m}${c || !extra ? '' : '  ' + extra}`));
const role = (r) => () => { try { if (!sessionStorage.getItem('init')) { localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} };
(async () => {
  const b = await chromium.launch();
  const open = async (r, w = 1440, h = 1000) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript(`(${role(r).toString().replace(/\br\b/g, JSON.stringify(r))})()`);
    const p = await ctx.newPage(); p.setDefaultTimeout(60000);
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + '#home'); await p.waitForSelector('main', { state: 'attached', timeout: 90000 }); await wait(1500);
    return { p, ctx, errs };
  };
  const nav = async (p, label) => { const l = p.locator('.shell__side nav button', { hasText: new RegExp(`^${label}$`) }).first(); await l.click(); await wait(900); };
  const tab = (p, name) => p.locator('main [role=tab]', { hasText: new RegExp(`^${name}`) }).first();
  const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: false }); };

  /* ---------- GSP · Institution ---------- */
  const { p, ctx, errs } = await open('institution-partner');
  // Home opens on the overview, then Tasks
  const cards = await p.locator('.iover__stat .iover__label').allInnerTexts();
  ok(cards.map((x) => x.trim()).join('|') === 'Institution partners|Universities|Courses|Open applications', 'Home: four overview cards', JSON.stringify(cards));
  ok((await p.locator('h2.iover__sect', { hasText: 'Tasks' }).count()) === 1 && (await p.locator('.itiles, [aria-label="The queue"]').count()) > 0, 'Home: then the queue as Tasks');
  const ipParts = (await p.locator('.iover__stat').first().innerText()).replace(/\s+/g, ' ');
  ok(/agreement executed/.test(ipParts), 'Home: the partners card breaks down by the tiles’ own names', ipParts);
  await p.locator('.iover__stat', { hasText: 'Universities' }).click(); await wait(800);
  ok((await p.locator('.shell__side nav button[aria-current=page]').innerText()).trim() === 'Universities', 'Home: a card opens its page');

  // an institution partner: perpetual agreement and Logs
  await nav(p, 'Institution partners');
  const row = p.locator('.irow', { hasText: 'Deakin University' }).first();
  ok((await row.innerText()).includes('No end date (perpetual)') && (await row.innerText()).includes('In force'), 'list: a perpetual agreement reads No end date, In force', (await row.innerText()).replace(/\s+/g, ' '));
  await row.locator('.irow__open').click(); await wait(800);
  const facts = (await p.locator('main').innerText()).replace(/\s+/g, ' ');
  ok(/Ends No end date \(perpetual\)/.test(facts) && !/Ends in \d+ days/.test(facts), 'partner: Ends reads No end date, no ending warning');
  ok((await tab(p, 'Logs').count()) === 1, 'partner: a Logs tab');
  await tab(p, 'Logs').click(); await wait(500);
  const logs = await p.locator('main').innerText();
  ok(/Added New agreement: Deakin_GSP_agreement_2025\.pdf, perpetual/.test(logs) && /Added the partner/.test(logs), 'partner Logs: the documents as added, ending with Added the partner');
  await shot(p, 'ip-logs-1440');
  await tab(p, 'Documents').click(); await wait(400);
  ok(!(await p.locator('main').innerText()).includes('A renewal reminder goes to'), 'Documents: no renewal reminder line for a perpetual agreement');
  ok((await p.locator('main td', { hasText: /^Perpetual$/ }).count()) === 1, 'Documents: its Ends cell reads Perpetual');
  // add a Renewal as perpetual
  await p.getByRole('button', { name: 'Add a document' }).click(); await wait(300);
  await p.locator('#ipd-type').selectOption('Renewal'); await wait(200);
  ok((await p.locator('label[for=ipd-perpetual]').count()) === 1, 'Add a document: a Renewal can be Perpetual');
  await p.locator('label[for=ipd-perpetual]').click(); await wait(200);
  ok(await p.locator('#ipd-end').isDisabled(), '…ticking it turns Ends off');
  await p.locator('[data-testid=ipd-input]').setInputFiles({ name: 'Deakin_renewal_2026.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  await p.locator('#ipd-start').fill('2026-07-01'); await wait(100);
  await p.getByRole('button', { name: 'Add document' }).click(); await wait(500);
  ok((await p.locator('main td', { hasText: /^Perpetual$/ }).count()) === 2, '…saved with no end date');
  await p.locator('#ipd-type').count().then(() => {});
  await p.getByRole('button', { name: 'Add a document' }).click(); await wait(300);
  await p.locator('#ipd-type').selectOption('Commission change'); await wait(200);
  ok((await p.locator('label[for=ipd-perpetual]').count()) === 0, 'other types can’t be perpetual');
  await p.getByRole('button', { name: 'Cancel' }).first().click(); await wait(200);
  await tab(p, 'Logs').click(); await wait(400);
  ok(/Added Renewal: Deakin_renewal_2026\.pdf, perpetual/.test(await p.locator('main').innerText()), 'Logs: the new document is logged as perpetual');
  // a change of status is logged
  await tab(p, 'Overview').click(); await wait(300);

  // a university's territory: a city block for a level, and dates
  await nav(p, 'Universities');
  await p.locator('.irow', { hasText: 'Flinders University' }).first().locator('.irow__open').click(); await wait(800);
  await tab(p, 'Territory').click(); await wait(500);
  const read = (await p.locator('main').innerText()).replace(/\s+/g, ' ');
  ok(/Blocked states or cities/.test(read) && /Ahmedabad, Gujarat, India Bachelor’s degree/.test(read) && /Punjab, India/.test(read), 'Territory: blocks read by place and when', read.slice(read.indexOf('Blocked'), read.indexOf('Blocked') + 120));
  await shot(p, 'territory-read-1440');
  await p.getByRole('button', { name: 'Edit territory' }).click(); await wait(400);
  const labels = await p.locator('.iblockform label.field__label, .iblockform .field__label').allInnerTexts();
  ok(['Country', 'State', 'City', 'Program levels', 'Study areas', 'From', 'To'].every((l) => labels.some((x) => x.startsWith(l))), 'Territory: block form with country, state, city, levels, areas, from and to', JSON.stringify(labels));
  await p.locator('#iut-bc').selectOption('India'); await wait(150);
  await p.locator('#iut-bs').selectOption('Kerala'); await wait(150);
  ok(await p.locator('#iut-bcity').isEnabled(), '…a city once the state is picked');
  await p.locator('#iut-bcity').selectOption('Kochi').catch(async () => p.locator('#iut-bcity').selectOption({ index: 1 })); await wait(150);
  await p.locator('#iut-blv').click(); await wait(200);
  ok((await p.locator('.imp__panel .imp__opt').allInnerTexts()).length >= 4, '…program levels from Admin’s list');
  await p.locator('.imp__panel .imp__opt', { hasText: 'Master’s degree' }).click(); await p.locator('.imp__panel').getByRole('button', { name: 'Done' }).click(); await wait(150);
  await p.locator('#iut-bfrom').fill('2027-01-01'); await p.locator('#iut-bto').fill('2026-12-01'); await wait(150);
  ok((await p.locator('main').innerText()).includes('It has to end after it starts.') && (await p.getByRole('button', { name: 'Block', exact: true }).isDisabled()), '…To before From is refused');
  await p.locator('#iut-bto').fill('2027-06-30'); await wait(150);
  await p.getByRole('button', { name: 'Block', exact: true }).click(); await wait(300);
  const blocks = await p.locator('.iblocks:not(.iblocks--read) > li').allInnerTexts();
  ok(blocks.some((x) => /Kochi, Kerala, India/.test(x) && /Master’s degree/.test(x) && /1 Jan 2027 to 30 Jun 2027/.test(x)), 'Block adds a row with the place and when', JSON.stringify(blocks));
  await shot(p, 'territory-edit-1440');
  await p.locator('.isave').getByRole('button', { name: 'Save' }).click(); await wait(500);
  await tab(p, 'Logs').click(); await wait(400);
  ok(/Blocked: added Kochi, Kerala, India · Master’s degree · 1 Jan 2027 to 30 Jun 2027/.test(await p.locator('main').innerText()), 'Logs: the block is logged');
  // scholarships: an absolute amount in the university's currency, no currency to pick
  await tab(p, 'Scholarships').click(); await wait(300);
  await p.getByRole('button', { name: /^Add a scholarship/ }).click(); await wait(400);
  await p.locator('#isch-type, [id^=isch-type]').first().selectOption('Absolute amount').catch(() => {});
  await wait(200);
  ok((await p.locator('#isch-cur').count()) === 0 && (await p.locator('.irange__unit').innerText()).trim() === 'AUD', 'Scholarship: an amount in AUD (Flinders’ currency), no currency field', await p.locator('.irange__unit').innerText());
  // Jovial, 4 Dec: an expiry date is required, and shows on the card
  await p.fill('#isch-name', 'Test expiry scholarship'); await p.fill('#isch-low', '1000'); await p.fill('#isch-high', '2000');
  await p.getByRole('dialog').getByRole('button', { name: 'Save' }).click(); await wait(300);
  ok(/Pick the date it expires/.test(await p.getByRole('dialog').innerText()), 'Scholarship: the expiry date is required');
  await p.fill('#isch-expires', '2027-06-30');
  await p.getByRole('dialog').getByRole('button', { name: 'Save' }).click(); await wait(500);
  const card = p.locator('.isch', { hasText: 'Test expiry scholarship' });
  ok((await card.count()) === 1 && /Expires\s*30 Jun 2027/.test(await card.innerText()), 'Scholarship: saved, the card says when it expires');

  // a course's fees by region, as GSP · Institution reads them (Courses are view only here since 6 Nov)
  await tab(p, 'Courses').click(); await wait(400);
  await p.locator('main .irow .irow__open').first().click(); await wait(800);
  await tab(p, 'Fees').click(); await wait(300);
  { const f = (await p.locator('main').innerText()).replace(/\s+/g, ' ');
    ok(/First-year fee: all countries AUD [\d,]+/.test(f) && /First-year fee: India, Bangladesh, Nepal, Sri Lanka AUD [\d,]+/.test(f), 'Course › Fees: the region’s full course and first-year fees beside the all-countries ones', f.slice(f.indexOf('Fees'), f.indexOf('Fees') + 300)); }
  await shot(p, 'course-fees-1440');

  // Course search in a GSP role: View in Institution
  await nav(p, 'Course search');
  await p.fill('#fc-q', 'mba australia'); await p.press('#fc-q', 'Enter'); await wait(1200);
  await p.locator('.course__open').first().click(); await wait(700);
  ok((await p.locator('.sheet__sub .cs-web').count()) === 1 && (await p.locator('.sheet__sub .cs-web', { hasText: 'View in Institution' }).count()) === 1 && /^https?:\/\//.test(await p.getAttribute('.sheet__sub .cs-web', 'href')) && (await p.getAttribute('.sheet__sub .cs-web', 'target')) === '_blank', 'course dialog (GSP): one button, View in Institution, the university’s course page in a new tab (R460)');
  await shot(p, 'course-dialog-gsp-1440');
  ok(errs.length === 0, 'GSP · Institution: no page errors', errs.join(' | '));
  await ctx.close();

  /* ---------- GSP · Institution Ops: the partner's Logs, view only ---------- */
  { const { p, ctx, errs } = await open('gsp-instops');
    await nav(p, 'Institution partners');
    await p.locator('.irow', { hasText: 'Flinders University' }).first().locator('.irow__open').click(); await wait(700);
    ok((await tab(p, 'Logs').count()) === 1, 'GSP · Institution Ops: the partner has a Logs tab');
    await tab(p, 'Logs').click(); await wait(400);
    ok(/Added Commission change: Flinders_rate_variation_2027\.pdf/.test(await p.locator('main').innerText()), '…listing its documents');
    await nav(p, 'Home');
    ok((await p.locator('.iover').count()) === 0, 'GSP · Institution Ops: Home stays the queue (the overview is GSP · Institution’s)');
    // Institution Ops edits courses: fees by region
    await nav(p, 'Courses');
    await p.locator('main .irow .irow__open').first().click(); await wait(800);
    await tab(p, 'Fees').click(); await wait(300);
    await p.getByRole('button', { name: /^Edit fees/ }).click(); await wait(300);
    ok((await p.locator('main').innerText()).includes('Fees by region'), 'Course › Fees: Fees by region');
    await p.getByRole('button', { name: 'Add a region fee' }).click(); await wait(200);
    const heads = (await p.locator('.icfees th').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
    ok(heads.some((h) => /^Full course fee/.test(h)) && heads.some((h) => /^First-year fee/.test(h)) && heads.some((h) => /^Application fee .*optional/.test(h)), 'a region row: countries, full course fee, first-year fee, application fee (optional)', JSON.stringify(heads));
    await p.locator('.isave').getByRole('button', { name: 'Save changes' }).click(); await wait(300);
    ok(/Each row needs its countries, a full course fee and a first-year fee\./.test(await p.locator('main').innerText()), '…a row without its fees isn’t saved');
    await p.locator('.icfees').getByRole('button', { name: /^Remove/ }).last().click(); await wait(200);
    await p.locator('.isave').getByRole('button').first().click(); await wait(300);
    ok(errs.length === 0, 'GSP · Institution Ops: no page errors', errs.join(' | '));
    await ctx.close(); }

  /* ---------- RP Admin: Course search with tags, the dialog, at 1440 and 390 ---------- */
  for (const [w, h] of [[1440, 1000], [390, 844]]) {
    const { p, ctx, errs } = await open('rp-admin', w, h);
    await p.goto(URL + '#portal-verifying'); await p.reload(); await wait(1800);
    if (w > 900) await p.locator('.shell__side').getByRole('button', { name: /^Find courses/ }).click();
    else await p.goto(URL + '#courses'), await p.reload(), await wait(1500);
    await wait(600);
    await p.fill('#fc-q', 'mba australia'); await p.press('#fc-q', 'Enter'); await wait(1200);
    ok((await p.locator('.course').count()) > 0, `${w}px: results`);
    await shot(p, `course-search-tags-${w}`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(over <= 1, `${w}px: no sideways scroll on Course search`, `${over}px`);
    await p.locator('.course__open').first().click(); await wait(800);
    await shot(p, `course-dialog-${w}`);
    const over2 = await p.evaluate(() => { const s = document.querySelector('.sheet__scroll'); return s ? s.scrollWidth - s.clientWidth : 0; });
    ok(over2 <= 1, `${w}px: the dialog doesn’t scroll sideways`, `${over2}px`);
    ok(errs.length === 0, `${w}px RP Admin: no page errors`, errs.join(' | '));
    await ctx.close();
  }
  if (SHOTS) {
    // phone: an IP's Logs and a university's territory
    const { p, ctx } = await open('institution-partner', 390, 844);
    await p.goto(URL + '#ips'); await wait(1500);
    await p.addStyleTag({ content: '.proto { display: none !important; }' });
    const more = p.locator('.tabbar button', { hasText: 'More' });
    if (await more.count()) { await more.click(); await wait(300); await p.locator('button', { hasText: 'Institution partners' }).last().click(); await wait(900); }
    await p.locator('.irow__open', { hasText: 'Deakin University' }).first().click(); await wait(800);
    await tab(p, 'Logs').click(); await wait(400); await shot(p, 'ip-logs-390');
    // a university from its partner's Universities tab
    await p.locator('.irhead__back, main button', { hasText: /^Institution partners$/ }).first().click().catch(() => {}); await wait(800);
    await p.locator('.irow__open', { hasText: 'Flinders University' }).first().click(); await wait(800);
    await tab(p, 'Universities').click(); await wait(400);
    await p.locator('main .irow__open', { hasText: 'Flinders University' }).first().click(); await wait(900);
    await tab(p, 'Territory').click(); await wait(400); await shot(p, 'territory-read-390');
    await p.getByRole('button', { name: 'Edit territory' }).click(); await wait(400);
    await p.locator('#iut-bc').scrollIntoViewIfNeeded(); await shot(p, 'territory-edit-390');
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
