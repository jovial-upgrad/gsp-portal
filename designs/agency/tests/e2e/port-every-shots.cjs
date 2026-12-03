// Screenshots for Nesil's work brought across (3 Dec, R340–R346): sign-in (email, then the code), Become a partner,
// a table with column lines, a record's Threads (in the tab and popped out), Admin's Template column, and the RP's
// request with its template, at 1440 and 390 wide.
//   GSP_URL=file://$PWD/dist-artifact/gsp-partner-portal.html SHOTS=/some/dir node tests/e2e/port-every-shots.cjs
const { chromium } = require('playwright');
const path = require('path');
const URL = process.env.GSP_URL || require('url').pathToFileURL(path.resolve(__dirname, '../../dist-artifact/index.html')).href;
const DIR = process.env.SHOTS || path.resolve(__dirname, '../../dist-artifact/shots');
require('fs').mkdirSync(DIR, { recursive: true });
const wait = (p, ms = 600) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  for (const w of [1440, 390]) {
    const vp = { width: w, height: w > 600 ? 900 : 844 };
    const open = async (hash, role = 'rp-admin') => {
      const ctx = await b.newContext({ viewport: vp });
      await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
      const p = await ctx.newPage(); p.setDefaultTimeout(30000);
      await p.goto(URL + '#' + hash); await wait(p, 2500);
      return { p, ctx };
    };
    const shot = (p, name, full = false) => p.screenshot({ path: path.join(DIR, `pe-${name}-${w}.png`), fullPage: full });
    const nav = async (p, n) => {
      const item = p.locator('.pnav__item', { hasText: new RegExp(`^\\s*${n}\\s*$`) }).first();
      if (await item.isVisible().catch(() => false)) await item.click();
      else await p.evaluate((n) => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === n); x && x.click(); }, n);
      await wait(p, 1200);
    };
    const run = async (name, fn) => { try { await fn(); } catch (e) { console.log(`skip ${name}-${w}: ${e.message.split('\n')[0]}`); } };

    await run('signin', async () => {
      const { p, ctx } = await open('signin');
      await p.waitForSelector('#si-id', { state: 'visible', timeout: 30000 }); await wait(p, 4000);
      await shot(p, '01-signin');
      await p.fill('#si-id', 'nesil@upgard.com'); await p.getByRole('button', { name: 'Send code' }).click();
      await p.waitForSelector('.code-mark', { timeout: 15000 }); await wait(p, 500);
      await shot(p, '02-signin-code');
      await ctx.close();
      const g = await open('signin', 'gsp-admin');
      await g.p.waitForSelector('#si-id, input[type=email]', { state: 'visible', timeout: 30000 }); await wait(g.p, 4000);
      await shot(g.p, '03-signin-gsp');
      await g.ctx.close();
    });
    await run('signup', async () => {
      const { p, ctx } = await open('signup');
      await p.waitForSelector('#su-biz', { state: 'visible', timeout: 30000 }); await wait(p, 4000);
      await shot(p, '04-signup');
      await p.getByRole('button', { name: 'Continue' }).click(); await wait(p, 500);
      await shot(p, '05-signup-errors');
      await ctx.close();
    });
    await run('table', async () => {
      const { p, ctx } = await open('home', 'rp-ops');
      await nav(p, 'Recruitment partners');
      await shot(p, '06-table-rps');
      await ctx.close();
      const q = await open('home', 'gsp-team');
      await nav(q.p, 'Applications');
      await shot(q.p, '07-table-apps');
      await q.ctx.close();
    });
    await run('threads', async () => {
      const { p, ctx } = await open('home', 'rp-ops');
      await nav(p, 'Recruitment partners');
      await p.locator('.irow__open', { hasText: 'Dhaka' }).first().click(); await wait(p, 900);
      await p.getByRole('tab', { name: /^Threads/ }).click(); await wait(p, 900);
      await shot(p, '08-threads-tab');
      await p.locator('.thr').getByRole('button', { name: 'Add thread' }).click(); await wait(p, 700);
      await shot(p, '09-threads-add');
      await p.locator('.thr__sheet').getByRole('button', { name: 'Cancel' }).click(); await wait(p, 500);
      if (w > 600) { await p.getByRole('button', { name: /^Pop out/ }).click(); await wait(p, 1200); await shot(p, '10-threads-popped'); }
      await ctx.close();
    });
    await run('verify', async () => {
      const { p, ctx } = await open('home', 'rp-ops');
      await nav(p, 'Recruitment partners');
      await p.locator('.irow__open', { hasText: 'Dhaka' }).first().click(); await wait(p, 900);
      await p.getByRole('tab', { name: /Documents/ }).click(); await wait(p, 600);
      await p.locator('.ops-doc').getByRole('button', { name: /^Verify/ }).first().click(); await wait(p, 600);
      await shot(p, '11-verify-confirm');
      await ctx.close();
    });
    await run('template-admin', async () => {
      const { p, ctx } = await open('home', 'gsp-admin');
      if (w > 600) {
        await p.locator('.pnav__group', { hasText: 'Application Configuration' }).click(); await wait(p, 300);
        await p.locator('.pfly__item', { hasText: /^\s*Document Configuration\s*$/ }).first().click(); await wait(p, 900);
      } else {
        await nav(p, 'More'); await p.locator('text=Document Configuration').first().click(); await wait(p, 900);
      }
      await shot(p, '12-template-column');
      await p.getByRole('button', { name: 'Edit', exact: true }).first().click(); await wait(p, 400);
      await p.locator('main tr', { hasText: 'Consent form' }).getByRole('button', { name: /Change the template/ }).click(); await wait(p, 700);
      await shot(p, '13-template-popup');
      await ctx.close();
    });
    await run('template-request', async () => {
      const { p, ctx } = await open('home');
      await nav(p, 'Applications');
      const row = p.locator('main tbody tr, main .acard, main li', { hasText: 'GSP-24055' }).first();
      await row.click(); await wait(p, 1500);
      await p.locator('.areq', { hasText: 'Consent form' }).scrollIntoViewIfNeeded(); await wait(p, 400);
      await shot(p, '14-template-chat');
      await p.getByRole('button', { name: /^Upload (them|it)$/ }).first().click(); await wait(p, 1200);
      await p.locator('.nrow', { hasText: 'Consent form' }).scrollIntoViewIfNeeded(); await wait(p, 400);
      await shot(p, '15-template-request');
      await ctx.close();
    });
  }
  await b.close();
  console.log('shots in', DIR);
})();
