// Records for the commissions team (Finance, 2 Dec): an institution partner's agreement start, end and whether it's in
// force, as columns and in the export; every university tab to look at for Finance; an RP's Commission tab with its
// active agreement and active notices as fields; each RP's applications, all time, by where they are (confirmation letter
// and visa granted apart), each count opening its applications, and each of those opening the application.
const { chromium } = require('playwright');
const fs = require('fs');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const SHOT = process.env.SHOT;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0;
const fails = [];
const ok = (c, m) => (c ? (pass++, console.log('PASS ', m)) : (fails.push(m), console.log('FAIL ', m)));

(async () => {
  const b = await chromium.launch();
  {
    const width = 1440;
    const ctx = await b.newContext({ viewport: { width, height: 1000 }, deviceScaleFactor: SHOT ? 2 : 1, acceptDownloads: true });
    await ctx.addInitScript(() => {
      try {
        if (!sessionStorage.getItem('init')) {
          localStorage.clear();
          localStorage.setItem('gsp-proto-role', 'gsp-finance');
          localStorage.setItem('gsp-theme', 'light');
          localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' }));
          sessionStorage.setItem('init', '1');
        }
      } catch {}
    });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + '#home');
    await p.waitForSelector('.shell__side nav button', { state: 'visible', timeout: 240000 });
    await wait(800);
    // the page loads slowly when the machine is busy: wait for the page's own heading, not a fixed time
    const go = async (label) => {
      // 15 Dec: the records sit under the sidebar's Partners group, opening a flyout
      const direct = p.locator('.shell__side nav button', { hasText: new RegExp(`^${label}$`) });
      if (await direct.count()) await direct.first().click();
      else {
        await p.locator('.shell__side .pnav__group', { hasText: 'Partners' }).first().click();
        await wait(300);
        await p.locator('.pfly__item', { hasText: new RegExp(`^${label}$`) }).first().click();
      }
      await p.locator('main h1', { hasText: new RegExp(`^${label}$`) }).first().waitFor({ timeout: 120000 });
      await wait(400);
    };
    const overflow = () => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const shot = async (name, w = width) => SHOT && (await p.screenshot({ path: `${SHOT}-${name}-${w}.png`, fullPage: false }));
    // the same page at phone width: a picture and no page overflow, then back
    const phone = async (name) => {
      await p.setViewportSize({ width: 390, height: 900 });
      await wait(600);
      await shot(name, 390);
      ok((await overflow()) <= 0, `390px ${name}: no page overflow`);
      await p.setViewportSize({ width, height: 1000 });
      await wait(400);
    };

    // 1. Institution partners: agreement starts, ends and whether it's in force; the export carries them
    await go('Institution partners');
    const heads = (await p.locator('main table thead th').allInnerTexts()).map((x) => x.trim());
    ok(['Agreement starts', 'Agreement ends', 'Agreement'].every((h) => heads.includes(h)), `${width}px IP list: Agreement starts, ends and in force columns (${heads.join(', ')})`);
    const pills = await p.locator('main table tbody td .ipill, main table tbody td [class*=pill]').allInnerTexts();
    ok(pills.some((t) => /In force|Ending|Ended|Not started|No agreement/.test(t)), `${width}px IP list: whether each agreement is in force`);
    {
      const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.getByRole('button', { name: 'Export as CSV' }).click()]);
      const csv = fs.readFileSync(await dl.path(), 'utf8').split('\n');
      ok(/Agreement starts,Agreement ends,Agreement$/.test(csv[0]) && csv.length > 2, `IP export has the agreement columns (${csv[0]})`);
    }
    await shot('ips');
    ok((await overflow()) <= 0, `${width}px IP list: no page overflow`);
    await phone('ips');

    // the record shows whether it's in force
    await p.locator('main .irow__open').first().click();
    await wait(800);
    ok(/In force/.test(await p.locator('main').innerText()), `${width}px IP record: In force fact`);

    // 2. Universities: every tab but QS ranking, all to look at
    await go('Universities');
    await p.locator('main .irow__open').first().click();
    await wait(900);
    const tabs = (await p.locator('main [role=tab]:not(.akeys__tabs *)').allInnerTexts()).map((x) => x.trim().split('\n')[0]);
    ok(['Scholarships', 'Territory', 'Submission'].every((t) => tabs.some((n) => n.startsWith(t))), `${width}px university: Scholarships, Territory, Submission and contacts to look at (${tabs.join(', ')})`);
    for (const t of tabs.filter((n) => /^(Scholarships|Territory|Submission)/.test(n))) {
      await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: t }).first().click();
      await wait(300);
      const edits = await p.locator('main button:visible:not([role=tab])').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || e.textContent || '').trim()).filter((l) => /^(Add|Edit|Save|Delete|Remove|Change|Upload)/.test(l)));
      ok(edits.length === 0, `${width}px university › ${t}: view only ${edits.join(', ')}`);
    }

    // 3. Recruitment partners: all-time counts by where they are, confirmation letter and visa granted apart
    await go('Recruitment partners');
    const rh = (await p.locator('main table thead th').allInnerTexts()).map((x) => x.trim());
    ok(['In process', 'Confirmation letter', 'Visa granted', 'Commenced', 'Not proceeding'].every((h) => rh.includes(h)), `${width}px RP list: counts by where they are (${rh.join(', ')})`);
    const count = p.locator('main table .orp-count').first();
    ok((await count.count()) > 0, `${width}px RP list: counts go through to their applications`);
    const n = Number((await count.innerText()).replace(/,/g, ''));
    await count.click();
    await wait(600);
    const sheet = p.getByRole('dialog');
    const items = await sheet.locator('.appcounts__list li').count();
    ok(items === n, `${width}px RP list: the count opens its ${n} applications (${items})`);
    await shot('rp-count');
    await phone('rp-count');
    // S22 (QA round 3): each application in the list names its student
    const named = await sheet.locator('.appcounts__list .iw-strong').allInnerTexts();
    ok(named.length > 0 && named.every((x) => /^[A-Z][a-z]+.* · GSP-\d+$/.test(x.trim())), `${width}px RP list: the count's applications name their students (${named[0]})`);
    const first = (await sheet.locator('.appcounts__list .iw-strong').first().innerText()).trim().split(' · ')[0];
    await sheet.locator('.appcounts__open').first().click();
    await wait(1200);
    ok((await p.locator('main').innerText()).includes(first), `${width}px RP list: an application in the list opens (${first})`);
    await go('Recruitment partners');
    // B8 (QA round 3): the partners earning commission have applications, spread by where they are
    for (const rp of ['Capital Career Abroad', 'Saigon Bridge Education', 'Himalayan Study Centre']) {
      const cells = await p.locator('main table tbody tr', { has: p.locator('.irow__open', { hasText: rp }) }).first().locator('td.orp-n').allInnerTexts();
      ok(cells.length === 5 && cells.every((c) => Number(c.replace(/,/g, '')) > 0), `${width}px B8 ${rp}: applications in every column (${cells.join(' / ')})`);
    }
    await shot('rps');
    ok((await overflow()) <= 0, `${width}px RP list: no page overflow`);
    await phone('rps');

    // 4. An RP's Commission tab: its active agreement and active notices as fields
    await p.locator('main .irow__open', { hasText: 'Horizon Overseas' }).first().click().catch(async () => p.locator('main .irow__open').first().click());
    await wait(900);
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Commission/ }).first().click();
    await wait(800);
    const ct = await p.locator('main').innerText();
    ok(/Agreement/.test(ct) && /Retrospective/.test(ct) && /Pay within/.test(ct), `${width}px RP Commission tab: the agreement's fields`);
    ok(/Active notices/.test(ct), `${width}px RP Commission tab: Active notices`);
    const hasActive = (await p.locator('#crp-notices .rpc-notices > li').count()) > 0;
    if (hasActive) ok(/Benefit/.test(ct) && /Applications created/.test(ct) && /Applies to/.test(ct), `${width}px RP Commission tab: each active notice's benefit, dates and where it applies`);
    await shot('rp-commission');
    ok((await overflow()) <= 0, `${width}px RP Commission tab: no page overflow`);
    await phone('rp-commission');

    ok(errs.length === 0, `${width}px no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fails.length} failed`);
  process.exit(fails.length ? 1 : 0);
})();
