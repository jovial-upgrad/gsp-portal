// Find courses: plain-language search, the five fields, filters, sort, student view, shortlist, details, typos, territory.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/index.html')).href;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.setDefaultTimeout(90000);
  // Jovial, 3 Dec: the sample intakes' deadlines move with today (data/courses.ts), so the suite runs on the real date
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource: net::')) errs.push(m.text()); });
  const txt = async (sel) => ((await p.textContent(sel)) || '').replace(/\s+/g, ' ').trim();
  const ok = (label, cond, extra = '') => console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`);
  const count = async () => +(await txt('#fc-count')).split(' ')[0];

  await p.goto(URL); await p.evaluate(() => localStorage.clear());
  await p.goto(URL + '#portal-verifying'); await p.reload(); await p.waitForSelector('.shell__side'); await p.waitForTimeout(1600);
  await p.locator('.shell__side').getByRole('button', { name: /^Find courses/ }).click(); await p.waitForTimeout(600);
  ok('landing: no popular searches (18 Nov)', (await p.$$('.fpop button')).length === 0);
  ok('country and state start as the agency’s', (await p.inputValue('#fc-country')) === 'India' && (await p.inputValue('#fc-state')) === 'Karnataka');
  await p.fill('#fc-q', 'mba uk under 22k jan'); await p.press('#fc-q', 'Enter'); await p.waitForTimeout(600);
  ok('Enter searches; the box fills the fields', (await p.inputValue('#fc-dest')) === 'UK' && (await p.inputValue('#fc-level')) === 'Postgraduate' && (await p.inputValue('#fc-area')) === 'Business & Management');
  ok('…and the intake, in the bar', (await p.inputValue('#fc-intake')).startsWith('Jan'), await p.inputValue('#fc-intake'));
  const chips = await p.$$eval('.fchip', (e) => e.map((x) => x.textContent));
  ok('what the box set shows as filter chips (the intake is in the bar, not a chip)', !chips.some((t) => t.includes('intake')) && chips.some((t) => t.startsWith('Tuition up to GBP 22,000')), JSON.stringify(chips));
  ok('no "Search for" line or hint', !(await p.$('.fneed__legend')) && !(await p.$('.fsearch__hint')) && !(await p.$('.fsearch__said')));
  const n = await count();
  const cards = await p.$$eval('.course', (els) => els.map((e) => ({ uni: e.querySelector('.course__uni').textContent, fee: +e.querySelector('.course__facts dd').textContent.replace(/[^0-9]/g, ''), intakes: [...e.querySelectorAll('.ipill')].map((i) => i.textContent) })));
  ok(`results: ${n} UK MBAs, all ≤ 22,000 with a Jan intake`, n > 0 && cards.every((c) => c.fee <= 22000 && c.intakes.some((i) => i.startsWith('Jan'))), JSON.stringify(cards.slice(0, 2)));
  // sort
  await p.selectOption('.fbar__select', 'fee'); await p.waitForTimeout(300);
  const fees = await p.$$eval('.course .course__facts > div:first-child dd', (e) => e.map((x) => +x.textContent.replace(/[^0-9]/g, '')));
  ok('sort: lowest tuition first', fees.every((f, i) => i === 0 || f >= fees[i - 1]), JSON.stringify(fees.slice(0, 5)));
  // remove a filter chip
  await p.click('.fchip:has-text("Tuition up to")'); await p.waitForTimeout(300);
  ok('removing a chip widens the results', (await count()) >= n);
  // student view
  // R104 (11 Nov): what a course earns comes from the agency's own commission terms; a new agency has none yet
  ok('You earn: not shown until the agency has a commission record (R104)', (await p.$$('.course .is-earn')).length === 0);
  ok('cards: no GSP priority tag (review, 27 Oct)', (await p.$$('.course')).length > 0 && (await p.locator('.course .tag', { hasText: 'GSP priority' }).count()) === 0);
  await p.click('#fc-view'); await p.waitForTimeout(300);
  ok('Student view hides You earn', (await p.$$('.course .is-earn')).length === 0 && !(await p.$$eval('.fbar__select option', (o) => o.map((x) => x.value))).includes('earn'));
  await p.click('#fc-view'); await p.waitForTimeout(200);
  // shortlist
  const star = p.locator('.course .star').first();
  await star.click(); await p.waitForTimeout(200);
  ok('shortlist star', (await star.getAttribute('aria-pressed')) === 'true');
  await p.click('label[for=ff-short]'); await p.waitForTimeout(300);
  ok('Shortlisted only: 1', (await count()) === 1);
  await p.click('label[for=ff-short]'); await p.waitForTimeout(200);
  // details: 3 Dec (Jovial, Nesil's 20 Nov design): no Overview, Eligibility and documents first, then Costs and University
  await p.locator('.course__open').first().click(); await p.waitForTimeout(600);
  ok('details opens on Eligibility and documents, with 3 tabs', await p.getByRole('dialog').isVisible() && (await p.$$('[role=tab]')).length === 3 && (await p.getAttribute('[role=tab][aria-selected=true]', 'id')) === 'cs-tab-entry' && !(await p.$('#cs-tab-overview')));
  const web = await p.getAttribute('.sheet__sub .cs-web', 'href');
  // Jovial, 4 Dec (R460): one button in every role, View in Institution: the course's page on the university's site
  ok('View in Institution: the course page on the university’s site, new tab, the only link', /^https:\/\/[a-z.]+\.(ac\.uk|edu\.au|ca|ie|edu|ac\.nz|nz)\/\S+$/.test(web) && (await p.getAttribute('.sheet__sub .cs-web', 'target')) === '_blank' && (await p.locator('.sheet__sub .cs-web').count()) === 1 && /View in Institution/.test(await p.locator('.sheet__sub .cs-web').innerText()) && !/Course page/.test(await p.locator('.sheet__sub').innerText()), web);
  ok('apply waits for verification', await p.locator('.csheet__acts button', { hasText: 'Apply' }).isDisabled() && (await txt('.csheet__lock')).includes('verifies'));
  // Eligibility: one country (no All countries), the academic table and the English cards from the course record
  { const opts = await (async () => { await p.locator('#cm-cpick').click(); await p.waitForTimeout(250); const o = await p.$$eval('.smenu__list [role=option]', (e) => e.map((x) => x.textContent.trim())); await p.keyboard.press('Escape'); await p.waitForTimeout(200); return o; })();
    ok('entry: a country list without All countries', opts.length >= 5 && !opts.some((x) => /All countries/.test(x)), JSON.stringify(opts)); }
  { const heads = await p.$$eval('[aria-labelledby=ereq-academic] .ereq__row--head [role=columnheader]', (e) => e.map((x) => x.textContent.trim()));
    const rows = await p.$$eval('[aria-labelledby=ereq-academic] .ereq__row:not(.ereq__row--head)', (e) => e.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
    ok('entry: Academic requirements, a row with qualification, board, scale and minimum', heads.join('|') === 'Qualification|Board|Grading scale|Minimum requirement' && rows.length >= 1 && /\d+%/.test(rows[0]), JSON.stringify(rows)); }
  { const tests = await p.$$eval('[aria-labelledby=ereq-english] .eng__test', (e) => e.map((x) => x.textContent.trim()));
    ok('entry: English cards, one per test on the record', tests.includes('IELTS Academic') && tests.includes('PTE Academic') && (await p.$$('[aria-labelledby=ereq-english] .eng__need')).length === tests.length, JSON.stringify(tests)); }
  // 30 Oct: only the passport, the academic documents and the English test score (optional), in equal columns
  { const names = await p.$$eval('.cs-doc__name', (e) => e.map((x) => x.textContent.trim()));
    const needs = await p.$$eval('.cs-doc .cs-need', (e) => e.map((x) => x.textContent.trim()));
    const cols = await p.$eval('.cs-doc', (e) => getComputedStyle(e).gridTemplateColumns.split(' ').slice(1));
    ok('entry: passport, academic documents, English test (optional)', names[0] === 'Passport' && names[names.length - 1] === 'English test score' && names.length >= 3 && names.length <= 4 && needs[needs.length - 1] === 'Optional' && needs.slice(0, -1).every((x) => x === 'Required'), JSON.stringify(names));
    ok('entry: the documents’ columns are equal', new Set(cols.map((x) => Math.round(parseFloat(x)))).size === 1, JSON.stringify(cols)); }
  await p.focus('#cs-tab-entry'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(400);
  ok('arrow key moves to Costs', (await p.getAttribute('[role=tab][aria-selected=true]', 'id')) === 'cs-tab-costs' && (await p.evaluate(() => document.activeElement.id)) === 'cs-tab-costs');
  const costs = await txt('#cs-panel');
  ok('costs: other costs, the first-year fee and first year all in', costs.includes('Immigration Health Surcharge') && costs.includes('First year, all in') && costs.includes('First-year fee'));
  { const order = await p.$$eval('#cs-panel section, #cs-panel .cbox, #cs-panel [id^=cs-]', (e) => e.map((x) => x.id).filter(Boolean));
    ok('costs: scholarships first', order[0] === 'cs-schol' || (await p.evaluate(() => { const a = document.getElementById('cs-schol'), b = document.querySelector('.cm-total'); return !!a && !!b && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); })), JSON.stringify(order.slice(0, 3))); }
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(400);
  ok('no offer time anywhere: card, dialog, filter or sort', !/Offer in|Offer within|Fastest offer|Typical offer time/.test(await p.evaluate(() => document.body.innerText + [...document.querySelectorAll('option')].map((o) => o.textContent).join('|'))));
  ok('University tab: about, campuses', (await p.getAttribute('[role=tab][aria-selected=true]', 'id')) === 'cs-tab-uni' && (await p.$$('.cs-campuses .cs-campus')).length >= 1 && !!(await p.$('.cs-campus.is-current')));
  ok('campus with address and a map link', (await txt('.cs-campus__addr')).length > 8 && (await p.getAttribute('.cs-campus__map', 'href')).startsWith('https://www.google.com/maps/search/'), await txt('.cs-campus__addr'));
  ok('no "Show only this university in results" (review decision, 27 Oct)', (await p.getByRole('button', { name: 'Show only this university in results' }).count()) === 0);
  // review round (27 Oct): a dialog in the middle, the flag header, a fact strip, the first year as a bar
  { const d = await p.locator('.sheet--modal').boundingBox(), vw = p.viewportSize().width;
    ok('details is a dialog in the middle of the window', !!d && Math.abs(d.x + d.width / 2 - vw / 2) < 2 && d.y > 0, JSON.stringify(d)); }
  ok('header names the country, fact strip has 4 facts (study mode, duration, total tuition, base commission)', (await txt('.cm-country')).trim().length > 1 && (await p.$$('.cs-stats .cs-stat')).length === 4);
  ok('no GSP priority tag in the dialog', (await p.locator('.sheet .tag', { hasText: 'GSP priority' }).count()) === 0);
  await p.click('#cs-tab-costs'); await p.waitForTimeout(400);
  { const rights = await p.$$eval('.cbar__amt', (e) => e.map((x) => Math.round(x.getBoundingClientRect().right)));
    ok('cost legend: amounts line up', rights.length > 1 && rights.every((r) => r === rights[0]), JSON.stringify(rights)); }
  await p.click('#cs-tab-uni'); await p.waitForTimeout(400);
  { const r = await p.evaluate(() => { const sc = document.querySelector('.sheet__scroll'); const before = sc.scrollHeight > sc.clientHeight; sc.scrollTo({ top: 600 }); return before; });
    await p.waitForTimeout(300);
    const barTop = await p.evaluate(() => document.querySelector('.cm-bar').getBoundingClientRect().top - document.querySelector('.sheet__scroll').getBoundingClientRect().top);
    ok('the dialog scrolls as one; the tabs bar stays at the top', r && Math.abs(barTop) < 1 && (await p.locator('.cm-bar').evaluate((e) => e.classList.contains('is-stuck'))), `bar at ${barTop}`);
    await p.evaluate(() => document.querySelector('.sheet__scroll').scrollTo({ top: 0 })); await p.waitForTimeout(200); }
  await p.click('#cs-tab-costs'); await p.waitForTimeout(400);
  { const segs = await p.$$('.cbar__seg'), items = await p.$$('.cbar__item');
    ok('costs: a bar of the first year with its parts listed', segs.length >= 3 && segs.length === items.length, `${segs.length} parts`); }
  await p.locator('.cbar__seg').first().hover(); await p.waitForTimeout(250);
  ok('pointing at a part shows its amount and share', /\d+%/.test(await txt('.cbar__tip')));
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  // the closing animation can run long when two browsers share the machine
  await p.waitForSelector('[role=dialog]', { state: 'hidden', timeout: 5000 }).catch(() => {});
  ok('Esc closes it', !(await p.getByRole('dialog').isVisible()));
  await p.locator('.course .course__acts button', { hasText: 'Apply' }).first().click(); await p.waitForTimeout(200);
  ok('card Apply explains', (await txt('.course__why')).startsWith('Applications open once GSP verifies'));
  // typo + university
  await p.fill('#fc-q', 'abertey'); await p.press('#fc-q', 'Enter'); await p.waitForTimeout(500);
  ok('typo finds Abertay', (await txt('#fc-count')).includes('at Abertay University') && (await count()) > 0, await txt('#fc-count'));
  // a missing field
  await p.selectOption('#fc-country', 'Nepal'); await p.waitForTimeout(300);
  // 3 Nov: the state or province is optional, so a new country keeps the results
  ok('new country clears the state, and the results stay (the state is optional)', (await p.$$('.course')).length > 0 && (await p.$eval('#fc-state', (e) => e.value)) === '' && !(await p.$eval('#fc-state', (e) => e.closest('.fseg__item').classList.contains('is-error'))));
  await p.selectOption('#fc-state', { index: 1 }); await p.waitForTimeout(300);
  ok('results with a state too', (await p.$$('.course')).length > 0);
  // territory
  await p.fill('#fc-q', 'business'); await p.selectOption('#fc-dest', 'Australia'); await p.selectOption('#fc-country', 'India'); await p.selectOption('#fc-state', 'Punjab'); await p.press('#fc-q', 'Enter'); await p.waitForTimeout(500);
  // R462 (4 Dec): a sentence a university, naming where (and the level and city of a city block)
  // Jovial, 14 Dec (late; Deepesh): the blocked courses are listed, last, each saying GSP can't recruit the student there, Apply off
  for (let k = 0; k < 10 && await p.locator('.fmore button').count(); k++) { await p.click('.fmore button'); await p.waitForTimeout(200); }
  const blk = await p.$$eval('.course', (cs) => cs.filter((c) => c.querySelector('.course__blocked')).map((c) => ({ t: c.querySelector('.course__blocked').textContent, off: [...c.querySelectorAll('.course__acts button')].pop().disabled })));
  ok('Punjab: blocked courses listed with why, Apply off', blk.length > 0 && blk.some((b) => /CQUniversity doesn’t take students from Punjab, India through GSP\./.test(b.t)) && blk.every((b) => /Can’t recruit this student/.test(b.t) && b.off), JSON.stringify(blk.slice(0, 2)));
  const order = await p.$$eval('.course', (cs) => cs.map((c) => !!c.querySelector('.course__blocked')));
  ok('Punjab: blocked courses come after the open ones', order.indexOf(true) > 0 && order.slice(order.indexOf(true)).every(Boolean) || order.every(Boolean), order.join(','));
  // a budget in lakhs
  await p.selectOption('#fc-country', 'India'); await p.selectOption('#fc-state', 'Karnataka');
  await p.fill('#fc-q', 'MBA in UK under 25 lakhs'); await p.press('#fc-q', 'Enter'); await p.waitForTimeout(500);
  ok('lakhs become a GBP cap, said both ways', (await p.$$eval('.fchip', (e) => e.map((x) => x.textContent))).some((t) => t.startsWith('Tuition up to ₹25 lakh (≈ GBP 22,300)')) && (await count()) > 0);
  // verified agency can apply
  await p.click('.proto__fab'); await p.locator('.proto__state', { hasText: 'Agreement accepted: All Access' }).click(); await p.click('.proto__close'); await p.waitForTimeout(900);
  await p.locator('.shell__side').getByRole('button', { name: /^Find courses/ }).click(); await p.waitForTimeout(500);
  ok('search kept when coming back', (await p.$$('.course')).length > 0);
  await p.locator('.course .course__acts button', { hasText: 'Apply' }).first().click(); await p.waitForTimeout(500);
  ok('verified: Apply goes to Applications', (await txt('h1')) === 'Applications');
  // logos, and moving between courses in the sheet
  await p.goto(URL + '#courses-results'); await p.reload(); await p.waitForTimeout(1200);
  await p.fill('#fc-q', 'university of canberra'); await p.press('#fc-q', 'Enter'); await p.waitForTimeout(500);
  ok('card shows the emblem', await p.$eval('.course .umark--logo img', (i) => i.complete && i.naturalWidth > 0));
  await p.locator('.course__open').first().click(); await p.waitForTimeout(600);
  ok('sheet shows the full logo', await p.$eval('.sheet .ulogo img', (i) => i.complete && i.naturalWidth > 0 && i.alt === 'University of Canberra logo'));
  await p.click('#cs-tab-uni'); await p.waitForTimeout(400);
  ok('Canberra campus: its address, nothing about regional visas', !(await txt('.cs-campus')).includes('Regional area for visa purposes') && !(await txt('.cs-campus')).includes('post-study work visa') && (await txt('.cs-campus__addr')).includes('Bruce ACT 2617'));
  ok('Australian course: no About the course, so no CRICOS line', !(await p.$('[aria-labelledby=cs-about]')));
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  // the examples take turns in the empty box
  await p.goto(URL + '#courses'); await p.reload(); await p.waitForTimeout(1200);
  const h1 = await txt('.fsearch__ph'); await p.waitForTimeout(3000); const h2 = await txt('.fsearch__ph');
  ok('rotating examples', h1 === 'Course, university or city' && h2.startsWith('Try “'), h1 + ' → ' + h2);
  const box = await p.$eval('.fsearch', (e) => Math.round(e.getBoundingClientRect().height));
  ok('search card is compact', box < 170, box + 'px');
  const ctx = await b.newContext({ reducedMotion: 'reduce' }); const q = await ctx.newPage();
  await q.goto(URL + '#courses'); await q.waitForTimeout(4000);
  ok('reduced motion: the example stays put', (await q.textContent('.fsearch__ph')).trim() === 'Course, university or city');
  await ctx.close();
  // review round (27 Oct): a student to search for, the intake in the bar, cards with logos and "Last updated"
  await p.goto(URL + '#home'); await p.waitForTimeout(1500);
  await p.click('.pnav__item:has-text("Find courses")'); await p.waitForTimeout(900);
  // Jovial, 14 Dec: the student pick is searchable (a combobox)
  await p.click('#fc-student'); await p.waitForTimeout(200);
  ok('a student can be picked, optionally', (await p.inputValue('#fc-student')) === '' && (await p.$$('.cbx.is-open [role=option]')).length > 2);
  await p.keyboard.press('Escape');
  { const w = await p.locator('.fsearch__who').boundingBox(), x = await p.locator('.fsearch__box').boundingBox(); ok('…on the search row, before the search box', Math.abs(w.y - x.y) < 2 && w.x < x.x); }
  await p.fill('#fc-student', 'Karnataka'); await p.waitForTimeout(200); await p.press('#fc-student', 'Enter'); await p.waitForTimeout(300);
  ok('…their country and state fill the bar', (await p.inputValue('#fc-country')) === 'India' && (await p.inputValue('#fc-state')) === 'Karnataka');
  await p.fill('#fc-q', 'mba uk'); await p.click('.fsearch__go'); await p.waitForTimeout(900);
  ok('the bar has six parts, Intake last and optional', (await p.$$('.fseg__item')).length === 6 && (await p.textContent('label[for=fc-intake]')).trim() === 'Intake' && (await p.inputValue('#fc-intake')) === '');
  ok('no Intake in the side filters', !(await p.$('#ff-intake')));
  const dts = await p.locator('.course').first().locator('dt').allTextContents();
  ok('cards: no IELTS', !dts.includes('IELTS'), JSON.stringify(dts));
  ok('cards: "Last updated on … 26"', /^Last updated on \d{1,2} \w{3} 26$/.test((await p.locator('.course__checked').first().textContent()).trim()));
  ok('cards: every university shows its logo', (await p.locator('.course .umark--logo img').count()) === (await p.locator('.course').count()));
  await p.fill('#fc-student', 'No student'); await p.waitForTimeout(200); await p.press('#fc-student', 'Enter'); await p.waitForTimeout(300);
  ok('no student: back to the agency’s own country', (await p.inputValue('#fc-student')) === '');

  // 3 Dec (Jovial, from Nesil's 20 Nov): course tags on the cards and as the filters, from Admin's Course tags
  await p.fill('#fc-q', 'business'); await p.selectOption('#fc-dest', 'Australia'); await p.selectOption('#fc-level', 'Postgraduate'); await p.press('#fc-q', 'Enter'); await p.waitForTimeout(600);
  ok('the count says how many universities: "N courses from M universities"', /^\d+ courses? from \d+ universit(y|ies)/.test(await txt('#fc-count')), await txt('#fc-count'));
  { const labels = await p.$$eval('.ffilters .fpanel__checks label', (e) => e.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
    const tagLabels = labels.filter((x) => !/^Shortlisted/.test(x)); // Jovial, 21 Dec (R723): no counts
    ok('filters: the results’ course tags, no counts, then Shortlisted only; no old ticks', tagLabels.length >= 2 && tagLabels.every((x) => !/\(\d+\)$/.test(x)) && labels[labels.length - 1].startsWith('Shortlisted only') && !labels.some((x) => /Intake open now|Deadline within 45 days|No application fee/.test(x)), JSON.stringify(labels));
    const first = tagLabels[0], before = await count();
    await p.locator('.ffilters .fpanel__checks label', { hasText: first }).first().click(); await p.waitForTimeout(500);
    ok(`ticking "${first}" narrows the courses, each tagged, and a chip`, (await count()) < before && (await p.$$eval('.fchip', (e) => e.map((x) => x.textContent.trim()))).includes(first), `${await count()} vs ${before}`);
    const tagged = await p.$$eval('.course', (cs, t) => cs.every((c) => [...c.querySelectorAll('.course__tags .tag')].some((x) => x.textContent.trim() === t) || /\+\d/.test(c.querySelector('.tagmore__btn')?.textContent ?? '')), first);
    ok('…every card shows the tag or a +n with more', tagged);
    await p.locator('.fchip', { hasText: first }).click(); await p.waitForTimeout(400); }
  { const many = p.locator('.course', { has: p.locator('.tagmore__btn') }).first();
    ok('a card shows two tags, then +n', (await many.count()) === 1 && (await many.locator('.course__tags > .tag').count()) === 2);
    await many.locator('.tagmore__btn').click(); await p.waitForTimeout(200);
    ok('…+n shows the rest in a pop-over', (await many.locator('.tagmore__pop .tag').count()) >= 1); }
  // fees by region: a student from India sees South Asia's fee where a course has one
  { const sub = await p.$$eval('.course .course__facts > div:first-child .course__sub', (e) => e.map((x) => x.textContent.trim()));
    ok('fees by region: a course with an India fee says so under its tuition', sub.length > 0 && sub.every((x) => x === 'Fee for students from India'), JSON.stringify(sub.slice(0, 3))); }
  console.log('ERRORS:', errs.length ? errs : 'none');
  await b.close();
})();
