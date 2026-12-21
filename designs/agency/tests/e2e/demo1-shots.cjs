// Screenshots for Demo 1 (3 Dec): sign-up, RP Home, RP Profile › Documents (Rejected and history), RP Ops' document
// review with the preview and Send back, Add a student with the passport read, at 1440 and 390 wide.
//   GSP_URL=file://$PWD/dist-artifact/gsp-partner-portal.html SHOTS=/some/dir node tests/e2e/demo1-shots.cjs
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
      await p.goto(URL + '#' + hash); await wait(p, 2000);
      return { p, ctx };
    };
    const shot = (p, name, full = false) => p.screenshot({ path: path.join(DIR, `${name}-${w}.png`), fullPage: full });
    const sheet = (p) => p.locator('.sheet').last();
    { const { p, ctx } = await open('signup'); await p.locator('#su-email').scrollIntoViewIfNeeded(); await shot(p, '01-signup'); await ctx.close(); }
    { const { p, ctx } = await open('portal-sent-back-2'); await shot(p, '02-rp-home');
      await p.locator('nav button, nav a', { hasText: /^\s*Profile\s*$/ }).first().click(); await wait(p, 900); await p.getByRole('tab', { name: /^Documents/ }).first().click(); await wait(p, 800);
      await p.locator('.sdoc.is-rejected input[type=file]').first().setInputFiles({ name: 'Registration-new.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 x') }); await wait(p, 1800);
      await p.locator('.sdoc').getByRole('button', { name: /History/ }).first().click().catch(() => {}); await wait(p, 300);
      await shot(p, '03-rp-profile-docs', true);
      await ctx.close(); }
    { const { p, ctx } = await open('home', 'rp-ops');
      if (w < 600) { await p.locator('.tabbar').getByRole('button', { name: /^More/ }).click().catch(() => {}); await wait(p, 400); await shot(p, '04a-rpops-more'); await p.keyboard.press('Escape'); await wait(p, 400); await p.locator('.tabbar .tab').nth(3).click(); await wait(p, 1200); }
      else { await p.locator('.pnav__item', { hasText: /^\s*Recruitment partners\s*$/ }).first().click(); await wait(p, 900); }
      await p.locator('.irow__open, .icard, [class*=card] button', { hasText: 'Colombo' }).first().click(); await wait(p, 800);
      await p.getByRole('tab', { name: /^Documents/ }).click(); await wait(p, 500);
      await p.locator('.ops-doc', { hasText: 'Business registration certificate' }).getByRole('button', { name: /History/ }).click(); await wait(p, 300);
      await shot(p, '04-rpops-docs', true);
      await p.locator('.ops-doc', { hasText: 'Business registration certificate' }).getByRole('button', { name: /^Preview/ }).click(); await wait(p, 600);
      await p.getByRole('button', { name: 'Zoom in' }).click(); await wait(p, 300);
      await shot(p, '05-rpops-preview');
      await sheet(p).getByRole('button', { name: 'Close' }).first().click(); await wait(p, 500);
      await p.getByRole('button', { name: /^Send back Company profile/ }).click(); await wait(p, 600);
      await shot(p, '06-rpops-sendback');
      await p.fill('#ops-why', 'The profile is from 2019. Upload this year’s.'); await sheet(p).getByRole('button', { name: 'Reject and send back' }).click(); await wait(p, 500);
      await shot(p, '07-rpops-toast');
      await ctx.close(); }
    { const { p, ctx } = await open('students-add');
      await p.setInputFiles('#as-file', { name: 'priya_lakshmi_raman_passport.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff]) }); await wait(p, 2000);
      await shot(p, '08-add-student');
      await ctx.close(); }
  }
  await b.close();
  console.log('shots in', DIR);
})();
