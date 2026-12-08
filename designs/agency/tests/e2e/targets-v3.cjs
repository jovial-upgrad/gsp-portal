// Targets v3 (Jovial, 3 Dec night: the PM / Finance / Leadership rethink): Admin › Dashboards › Targets: three targets;
// a published version doesn't change (no Change buttons, Start a revision instead); a draft changes in place, its plan
// rates too, logged old → new; no Allocation (4 Dec: levels needn't add up); Publish from a day, then it's what Leadership compares
// with; drafts never reach the picker; an upload goes into a draft and names the columns that are no longer targets;
// Leadership's forecast and one AUD revenue; a BDM sees their own and their region's; phones.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (role, width = 1440) => {
    const ctx = await b.newContext({ viewport: { width, height: width < 500 ? 844 : 1000 } });
    await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
    const p = await ctx.newPage(); p.setDefaultTimeout(60000);
    p.on('pageerror', (e) => errs.push(`${role}: ${e.message}`));
    await p.goto(URL + '#home'); await p.waitForSelector('.shell__side', { state: 'attached' }); await wait(1500);
    return [p, ctx];
  };
  const dash = async (p, label) => { await p.locator('.pnav__group', { hasText: 'Dashboards' }).first().click(); await wait(300); await p.locator('.pfly__item', { hasText: new RegExp('^\\s*' + label + '\\s*$') }).first().click(); await wait(1500); };
  const main = (p) => p.locator('main').innerText();
  const dlg = (p) => p.getByRole('dialog');
  const toRow = async (p, name) => {
    for (let i = 0; i < 30 && !(await p.getByRole('button', { name }).count()); i++) {
      const next = p.locator('.ins-card', { has: p.locator('#tg-ver-t') }).locator('.ins-pager button[aria-label="Next page"]').first();
      if (!(await next.count()) || (await next.isDisabled())) break;
      await next.click(); await wait(250);
    }
    return p.getByRole('button', { name });
  };
  const opts = (p, sel) => p.$$eval(`select${sel} option`, (o) => o.map((x) => x.textContent.trim()));

  /* ---------- 1. Admin: published versions are fixed; a revision is a draft ---------- */
  {
    const [p, ctx] = await open('gsp-admin');
    await dash(p, 'Targets');
    let t = await main(p);
    ok(/How targets work/.test(t) && /Three targets/.test(t), 'the page explains the three targets');
    ok((await p.$$eval('main .ins-card:has(#tg-ver-t) thead th', (h) => h.map((x) => x.textContent.trim()))).slice(3, 6).join('|') === 'Applications|Enrolments|Revenue (AUD)', 'columns: Applications, Enrolments, Revenue (AUD)');
    ok(/Revised 30 Oct/.test(await p.$eval('#tg-open', (s) => s.options[s.selectedIndex].textContent)) && /Published/.test(await p.locator('#tg-ver-t').innerText()), 'opens on the version Leadership compares with, Published');
    ok(!(await p.getByRole('button', { name: /^Change / }).count()) && /doesn’t change\. To change a target, start a revision/.test(t), 'a published version has no Change: it says to start a revision');
    ok((await opts(p, '#tg-open')).some((x) => /JFM re-forecast · Draft/.test(x)), 'the draft is offered here');
    ok(!/Allocation/.test(t) && !(await p.locator('.tg-alloc').count()) && /don’t have to add up/.test(t), '4 Dec: no Allocation; each level’s targets stand on their own');
    // Start a revision
    await p.getByRole('button', { name: 'Start a revision' }).click(); await wait(500);
    await dlg(p).getByRole('button', { name: 'Start the draft' }).click(); await wait(300);
    ok((await dlg(p).locator('.field__msg--error').count()) === 1, 'a revision needs a name');
    await p.fill('#tv-name', 'Q4 check'); await dlg(p).getByRole('button', { name: 'Start the draft' }).click(); await wait(1000);
    t = await main(p);
    ok(/Q4 check/.test(await p.locator('#tg-ver-t').innerText()) && /Draft/.test(await p.locator('#tg-ver-t').innerText()) && /made from Revised 30 Oct/.test(t), 'the revision opens as a draft made from it');
    ok(/started Q4 check, a draft made from Revised 30 Oct/.test(t), 'logged');
    // change Harsh's OND enrolments in the draft
    // Jovial, 8 Dec: changed in the row itself (no pop-up); a BDM row has no revenue box; the row stays where it was
    await (await toRow(p, "Change Harsh, OND '26")).click(); await wait(600);
    const er = p.locator('.tg-row--edit');
    ok(!(await p.getByRole('dialog').count()) && await er.locator('input').count() === 2, 'the change is made in the row; no revenue for a BDM');
    const at = await p.locator('.ins-tab tbody tr').evaluateAll((rs) => rs.findIndex((r) => r.classList.contains('tg-row--edit')));
    await er.locator('input').nth(1).fill('3'); await er.getByRole('button', { name: 'Save' }).click(); await wait(1000);
    ok(/Harsh/.test(await p.locator('.ins-tab tbody tr').nth(at).innerText()), 'the row stays where it was');
    ok(/changed Harsh \(BDM\), OND '26, Enrolments: 1 → 3, in the draft Q4 check/.test(await main(p)), 'logged: who, old → new, the draft');
    // plan rates
    await p.getByRole('button', { name: 'Plan rates' }).click(); await wait(500);
    await p.fill('#tr-GBP', '2'); await dlg(p).getByRole('button', { name: 'Save' }).click(); await wait(800);
    ok(/changed the plan rate for GBP in the draft Q4 check: [\d.]+ → 2 AUD/.test(await main(p)) && /GBP 2 ·/.test(await main(p)), 'a plan rate changed in the draft, logged');
    // drafts never reach Leadership's picker
    await dash(p, 'Leadership');
    ok(!(await opts(p, '#tg-ver')).some((x) => /Q4 check|JFM re-forecast/.test(x)), 'Leadership’s picker has no drafts');
    // publish it today
    await dash(p, 'Targets');
    await p.selectOption('#tg-open', { label: 'Q4 check · Draft' }); await wait(800);
    await p.getByRole('button', { name: 'Publish' }).first().click(); await wait(500);
    const pub = await dlg(p).innerText();
    ok(!/add up/.test(pub) && /in place of Revised 30 Oct/.test(pub), 'Publish says what it replaces, nothing about adding up');
    await dlg(p).getByRole('button', { name: 'Publish' }).click(); await wait(1000);
    t = await main(p);
    ok(/Published/.test(await p.locator('#tg-ver-t').innerText()) && /published Q4 check/.test(t) && !(await p.getByRole('button', { name: /^Change / }).count()), 'published: fixed, logged');
    await dash(p, 'Leadership');
    ok(/^Q4 check$/.test(await p.$eval('#tg-ver', (s) => s.options[s.selectedIndex].textContent)), 'Leadership now compares with it (the picker lists names only)');
    // Leadership: forecast and one revenue figure
    await p.locator('.ins-tabs [role=tab]', { hasText: 'Targets by level' }).click(); await wait(1500);
    const lt = await main(p);
    ok(/Forecast \d+/.test(lt), 'enrolments show the forecast');
    ok(/AUD [\d,]+ \/ AUD [\d,]+/.test(lt) && !/GBP|NZD/.test(await p.locator('main .ins-card table').innerText()), 'revenue: one figure in AUD');
    for (const sec of ['Overview', 'Sales', 'Admissions']) {
      await dash(p, sec);
      ok(!(await p.locator('#tg-ver').count()) && !(await p.locator('.tgm').count()), `${sec}: no targets`);
    }
    // an older file into a new draft
    await dash(p, 'Targets');
    await p.getByRole('button', { name: 'Upload targets' }).click(); await wait(500);
    await p.fill('#tu-name', 'AOP FY28');
    await p.setInputFiles('#tu-file', { name: 'aop.csv', mimeType: 'text/csv', buffer: Buffer.from('Level,Name,Period,Applications,Offers,Deposits,Enrolments\nCompany,Global Study Partners,AMJ 27,150,100,30,10\n') }); await wait(500);
    const up = await dlg(p).innerText();
    ok(/Not targets any more:[\s\S]*Offers, Deposits/.test(up), 'the upload names the columns that are no longer targets: ' + up.slice(-300).replace(/\s+/g, ' '));
    await dlg(p).getByRole('button', { name: /^Save/ }).click(); await wait(1000);
    ok(/AOP FY28/.test(await p.locator('#tg-ver-t').innerText()) && /Draft/.test(await p.locator('#tg-ver-t').innerText()) && /Offers, Deposits ignored/.test(await main(p)), 'it goes into a draft, logged with what was ignored');
    await ctx.close();
  }

  /* ---------- 2. a BDM: their own and their region's, view only ---------- */
  {
    const [p, ctx] = await open('gsp-recruitment');
    await p.locator('.pnav__label', { hasText: /^Dashboards$/ }).first().click(); await wait(1500);
    await p.selectOption('#dash-pick', 'targets'); await wait(1500);
    const names = await p.$$eval('main .ins-card:has(#tg-ver-t) tbody tr td:first-child', (td) => td.map((x) => x.textContent.trim()));
    ok(names.length > 0 && names.every((n) => n === 'Aditya Rao' || n === 'India' || /\([\w-]+\)$/.test(n)), 'Targets: only Aditya’s, India’s and his RPs’: ' + [...new Set(names)].join(', '));
    ok(!(await p.locator('.tg-alloc').count()) && !(await p.getByRole('button', { name: /^Change |Start a revision|Publish/ }).count()), 'no Allocation, no changes (view only)');
    ok(!(await opts(p, '#tg-open')).some((x) => /Draft/.test(x)), 'no drafts');
    await ctx.close();
  }

  /* ---------- 3. phones ---------- */
  {
    const [p, ctx] = await open('gsp-admin', 390);
    await p.goto('about:blank'); await p.goto(URL + '#home/targets'); await p.waitForSelector('.dash-body', { state: 'attached' }); await wait(1500);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, `Targets at 390: nothing wider than the screen (${over})`);
    await ctx.close();
  }

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
