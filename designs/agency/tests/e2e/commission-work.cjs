// Commission work in My work (1 Dec, Jovial with the commissions team): every commission task comes from a task rule,
// renewals (T96, T97) and notices to issue (T98) too; a task's title opens its panel or record. 2 Dec (F44): "Where
// everything is" (every stage of both sides, counts and amounts, each opening its lines) heads My work; Commission
// lines keeps no To do.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  for (const width of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width, height: 900 } });
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + '#home'); await wait(1500);
    // every queue's tasks, every page, until the one with `find` (clicked when given)
    const team = async (find) => {
      await nav('Home');
      await nav('My work');
      // 3 Dec (R226): My work opens on the queue filter's All my queues
      await p.waitForSelector('#fw-queue'); await wait(600);
      let all = '';
      for (let i = 0; i < 20; i++) {
        all += await p.locator('main').innerText();
        if (find) { const x = p.locator('main .iw-open', { hasText: find }); if (await x.count()) { await x.first().click(); await wait(1200); return all; } }
        const nx = p.getByRole('button', { name: 'Next page' }).first();
        if (!(await nx.count()) || (await nx.isDisabled())) break;
        await nx.click(); await wait(300);
      }
      return all;
    };
    const nav = async (name) => { await p.evaluate((n) => { const x = [...document.querySelectorAll('button, a')].find((y) => y.textContent.trim() === n); x && x.click(); }, name); await wait(1000); };
    // the overview, at the top of My work
    await nav('Commission lines');
    const ltabs = await p.locator('main [role=tab]:not(.akeys__tabs *)').allInnerTexts();
    ok(!ltabs.some((t) => /^To do/.test(t.trim())), `${width}px: Commission lines has no To do (${ltabs.join('|')})`);
    await nav('My work');
    const cov = p.locator('section.cov');
    ok(await cov.count() === 1, `${width}px: My work opens with Where everything is`);
    const labels = await cov.locator('.ovn-stage__label').allInnerTexts();
    ok(['Ready to invoice', 'Invoiced, not paid yet', 'Overdue', 'Lines to request from RPs', 'RP invoices to approve', 'RP payments due'].every((l) => labels.includes(l)), `${width}px: a tile per stage, both sides (${labels.join(', ')})`);
    const n = Number((await cov.locator('.ovn-stage', { hasText: 'Ready to invoice' }).locator('.ovn-stage__n').innerText()).replace(/,/g, ''));
    await cov.locator('.ovn-stage', { hasText: 'Ready to invoice' }).dispatchEvent('click');
    await p.waitForFunction((n) => new RegExp(`\\b${n} lines? ·`).test(document.querySelector('main')?.innerText ?? ''), n, { timeout: 60000 }).catch(() => {}); await wait(500);
    const shown = await p.locator('main').innerText();
    ok(new RegExp(`${n} lines?`).test(shown) && /Ready to invoice/.test(shown), `${width}px: a tile opens All lines on its stage (${n})`);
    const ov = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok(!ov, `${width}px: nothing wider than the page`);
    if (width === 1440) {
      // My work: commission tasks, renewals too, each opening what it's about
      const tx = await team();
      ok(/Renew commission terms for/.test(tx), 'T96: an IP’s agreement ending is a commission task');
      ok(/Update Horizon Overseas’s commission record \(new agreement/.test(tx), 'T97: a new RP agreement after the commission record is a task');
      await team(/^Raise invoices for/);
      const sheet = p.getByRole('dialog').last();
      ok(/Ready to invoice/.test(await sheet.innerText()), 'a Raise invoices task opens its panel, with its lines');
      await sheet.getByRole('button', { name: /^Open in Commission lines/ }).dispatchEvent('click');
      await p.waitForFunction(() => !!document.querySelector('#clines-count'), null, { timeout: 60000 }).catch(() => {}); await wait(500);
      const lt = await p.locator('main').innerText();
      ok(/Ready to invoice/.test(lt) && (await p.locator('#clines-count').count()) === 1 && !/Where everything is/.test(lt), 'its panel opens All lines on that IP’s Ready to invoice lines');
      await team(/^Update Horizon/);
      ok(/Horizon Overseas/.test(await p.locator('main').innerText()), 'T97 opens the RP’s record');
    }
    ok(!errs.length, `${width}px: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
