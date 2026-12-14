// Crawl a prototype build: for each role, the menu, and on each page its title, tabs and main buttons.
const { chromium } = require('playwright');
const fs = require('fs');
const [,, file, out] = process.argv;
const URL = 'file://' + file;
const ROLES = ['rp-admin', 'rp-branch', 'rp-counsellor', 'gsp-team', 'institution-partner', 'gsp-instops', 'rp-ops', 'gsp-recruitment', 'gsp-globalops', 'gsp-finance', 'gsp-admin', 'gsp-view'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const res = {};
  for (const role of ROLES) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript((r) => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } }, role);
    const p = await ctx.newPage();
    try {
      await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 90000 }); await wait(1200);
      // a GSP admin menu may have groups opening glass menus: collect every button in the sidebar nav
      const navBtns = async () => p.evaluate(() => [...document.querySelectorAll('.shell__side nav button, .pnav button')].map((x) => x.textContent.trim()).filter(Boolean));
      let nav = await navBtns();
      const pages = {};
      const visit = async (label) => {
        await p.evaluate((l) => [...document.querySelectorAll('.shell__side nav button, .pnav button')].find((x) => x.textContent.trim() === l)?.click(), label); await wait(900);
        // a group opens a small menu: its items
        const sub = await p.evaluate(() => [...document.querySelectorAll('[role=menu] [role=menuitem], .gmenu button, .nav-pop button')].map((x) => x.textContent.trim()).filter(Boolean));
        const info = await p.evaluate(() => ({
          h1: [...document.querySelectorAll('main h1')].map((x) => x.textContent.trim()).slice(0, 2),
          tabs: [...document.querySelectorAll('main [role=tab]')].map((x) => x.textContent.trim().replace(/\s*\d+$/, '')).slice(0, 30),
          buttons: [...new Set([...document.querySelectorAll('main button')].map((x) => x.textContent.trim().replace(/\s+/g, ' ')).filter((t) => t && t.length < 40))].slice(0, 60),
          h2: [...new Set([...document.querySelectorAll('main h2, main h3')].map((x) => x.textContent.trim()).filter((t) => t.length < 60))].slice(0, 40),
        }));
        return { sub, info };
      };
      for (const l of nav) {
        const r = await visit(l);
        pages[l] = r.info;
        for (const s of r.sub) {
          await p.evaluate((t) => [...document.querySelectorAll('[role=menu] [role=menuitem], .gmenu button, .nav-pop button')].find((x) => x.textContent.trim() === t)?.click(), s); await wait(900);
          const info = await p.evaluate(() => ({ h1: [...document.querySelectorAll('main h1')].map((x) => x.textContent.trim()).slice(0, 2), tabs: [...document.querySelectorAll('main [role=tab]')].map((x) => x.textContent.trim().replace(/\s*\d+$/, '')).slice(0, 30), buttons: [...new Set([...document.querySelectorAll('main button')].map((x) => x.textContent.trim().replace(/\s+/g, ' ')).filter((t) => t && t.length < 40))].slice(0, 60), h2: [...new Set([...document.querySelectorAll('main h2, main h3')].map((x) => x.textContent.trim()).filter((t) => t.length < 60))].slice(0, 40) }));
          pages[`${l} › ${s}`] = info;
          await p.keyboard.press('Escape').catch(() => {});
          await p.evaluate((l) => [...document.querySelectorAll('.shell__side nav button, .pnav button')].find((x) => x.textContent.trim() === l)?.click(), l); await wait(500);
        }
        await p.keyboard.press('Escape').catch(() => {});
      }
      res[role] = { nav, pages };
    } catch (e) { res[role] = { error: String(e).slice(0, 200) }; }
    await ctx.close();
    process.stderr.write(role + ' ');
  }
  fs.writeFileSync(out, JSON.stringify(res, null, 1));
  await b.close();
})();
