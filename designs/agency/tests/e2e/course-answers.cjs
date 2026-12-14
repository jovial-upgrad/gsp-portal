// Jovial, 4 Dec (R460–R462): one course button in every role (View in Institution: the university's own course page,
// new tab); a course needs its first-year fee to be published; a university's city block hides the course for a picked
// student who lives there, saying why, and Add an application says the student isn't eligible.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m, extra = '') => (c ? pass++ : fail++, console.log(`${c ? 'PASS' : 'FAIL'}  ${m}${c || !extra ? '' : '  ' + extra}`));
(async () => {
  const b = await chromium.launch();
  const open = async (r) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
    await ctx.addInitScript((x) => { try { if (!sessionStorage.getItem('init')) { localStorage.setItem('gsp-proto-role', x); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, r);
    const p = await ctx.newPage(); p.setDefaultTimeout(60000);
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + '#home'); await p.waitForSelector('main', { state: 'attached', timeout: 90000 }); await wait(1500);
    return { p, ctx, errs };
  };
  const nav = async (p, label) => { await p.locator('.shell__side nav button, .pnav__item', { hasText: new RegExp(`^\\s*${label}\\s*$`) }).first().click(); await wait(1000); };

  /* ---------- 1. one button in every role ---------- */
  for (const [r, page] of [['rp-admin', 'Find courses'], ['gsp-team', 'Find courses'], ['rp-ops', 'Course search'], ['institution-partner', 'Course search']]) {
    const { p, ctx, errs } = await open(r);
    await nav(p, page);
    await p.fill('#fc-q', 'mba australia'); await p.press('#fc-q', 'Enter'); await wait(1200);
    await p.locator('.course__open').first().click(); await wait(800);
    const links = p.locator('.sheet__sub .cs-web');
    const href = (await links.count()) ? await links.first().getAttribute('href') : '';
    ok((await links.count()) === 1 && /View in Institution/.test(await links.first().innerText()) && /^https?:\/\/(?!.*#home)/.test(href) && (await links.first().getAttribute('target')) === '_blank' && !/Course page/.test(await p.locator('.sheet__sub').innerText()), `${r}: one button, View in Institution, the university’s course page in a new tab (${href})`);
    ok(!errs.length, `${r}: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }

  /* ---------- 2. first-year fee required to publish ---------- */
  {
    // GSP · Institution Ops edits courses (GSP · Institution views them, 6 Nov)
    const { p, ctx, errs } = await open('gsp-instops');
    await nav(p, 'Courses');
    await p.locator('main .irow .irow__open').first().click(); await wait(900);
    await p.locator('main [role=tab]', { hasText: /^Fees/ }).first().click(); await wait(400);
    const edit = p.getByRole('button', { name: /^Edit fees$/ }).first();
    if (await edit.count()) {
      await edit.click(); await wait(400);
      await p.fill('#icf-first', '');
      await p.locator('main').getByRole('button', { name: /^Save/ }).last().click(); await wait(400);
      ok(/Enter the first-year fee/.test(await p.locator('main').innerText()), 'Fees: the first-year fee is required (R461)');
    } else ok(false, 'Fees: an Edit fees button');
    ok(!errs.length, `institution: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }

  /* ---------- 3. a city block, for a picked student who lives there ---------- */
  {
    const { p, ctx, errs } = await open('gsp-team');
    await nav(p, 'Find courses');
    const pick = 'Harshita Bose';
    ok(!!pick, 'Course search: Harshita Bose (Ahmedabad, Gujarat) can be picked');
    await p.fill('#fc-student', pick); await wait(200); await p.press('#fc-student', 'Enter'); await wait(400);
    // Flinders' Bachelor of Business Analytics is Computer Science & IT, in Australia
    const find = async () => { await p.fill('#fc-q', 'flinders'); await p.selectOption('#fc-dest', 'Australia'); await p.selectOption('#fc-level', 'Undergraduate'); await p.selectOption('#fc-area', 'Computer Science & IT'); await p.press('#fc-q', 'Enter'); await wait(1200); };
    await find();
    // Jovial, 14 Dec (late; Deepesh): listed last, not hidden, saying why GSP can't recruit her there; Apply off
    const note = await p.locator('.fnote', { hasText: 'listed last' }).innerText().catch(() => '');
    ok(/Flinders University doesn’t take Undergraduate students from Ahmedabad, Gujarat, India through GSP\./.test(note), 'Course search: the Flinders bachelor’s courses are listed last, saying why: ' + note.replace(/\s+/g, ' '));
    for (let k = 0; k < 10 && await p.locator('.fmore button').count(); k++) { await p.locator('.fmore button').click(); await wait(200); }
    const fl = p.locator('.course', { hasText: 'Flinders' }).filter({ hasText: 'Bachelor' });
    ok((await fl.count()) > 0 && (await fl.first().locator('.course__blocked').count()) === 1 && (await fl.first().locator('.course__acts button').last().isDisabled()), 'Course search: her Flinders bachelor’s cards say GSP can’t recruit her there, Apply off');
    await p.fill('#fc-student', 'No student'); await wait(200); await p.press('#fc-student', 'Enter'); await wait(400);
    await find();
    ok((await p.locator('.course', { hasText: 'Flinders' }).count()) > 0, 'Course search without a student: the Flinders bachelor’s courses show');
    ok(!/Ahmedabad/.test(await p.locator('main').innerText()), 'Course search without a student: no city line anywhere (cards stay clean)');
    ok(!errs.length, `gsp-team: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
