// Screenshots of the dashboards that show targets (3 Dec), as GSP · Admin and as a BDM (GSP · Recruitment, Aditya
// Rao), at 1440 and 390 wide. SHOTS=<dir> (required). Not a test: it only saves pictures and lists page errors.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const SHOTS = process.env.SHOTS;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const errs = [];
  for (const [role, sections] of [['gsp-admin', ['Overview', 'Sales', 'Admissions', 'Leadership', 'Targets']], ['gsp-recruitment', ['overview', 'sales', 'targets']]]) {
    for (const width of [1440, 390]) {
      const ctx = await b.newContext({ viewport: { width, height: width < 500 ? 844 : 1000 } });
      await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
      const p = await ctx.newPage(); p.setDefaultTimeout(60000);
      p.on('pageerror', (e) => errs.push(`${role} ${width}: ${e.message}`));
      const KEY = { Overview: 'dash', Sales: 'dsales', Admissions: 'dadm', Leadership: 'dlead', Targets: 'targets' };
      for (const sec of sections) {
        if (role === 'gsp-admin') {
          await p.goto('about:blank'); await p.goto(URL + '#home/' + KEY[sec]); await p.waitForSelector('.dash-body', { state: 'attached' }); await wait(1500);
        } else {
          if (sec === 'overview') { await p.goto('about:blank'); await p.goto(URL + '#home/dashboards'); await p.waitForSelector('#dash-pick', { state: 'attached' }); await wait(1500); }
          await p.selectOption('#dash-pick', sec); await wait(1500);
        }
        const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (over > 1) errs.push(`${role} ${width} ${sec}: page ${over}px wider than the screen`);
        await p.screenshot({ path: `${SHOTS}/${role}-${sec.toLowerCase()}-${width}.png`, fullPage: width > 500 ? false : false });
        // and the part with targets
        const el = p.locator('.tgm').first();
        if (await el.count()) { await el.scrollIntoViewIfNeeded(); await wait(300); await p.screenshot({ path: `${SHOTS}/${role}-${sec.toLowerCase()}-${width}-tg.png` }); }
      }
      await ctx.close();
    }
  }
  console.log(errs.length ? errs.join('\n') : 'no page errors, nothing wider than the screen');
  await b.close();
})();
