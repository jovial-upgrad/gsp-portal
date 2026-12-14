const { chromium } = require('playwright');
const URL = 'file:///home/claude/prdwork/proto.html';
const OUT = '/home/claude/prdwork/shots';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SECS = (process.env.SECS || 'dash,dadm,dsales,dfin,dlead,targets,dset,commlines,commsetup,applications,users,regions,permissions,emails,queues,tasks,bdm,currency,living,tags,levels,grades,english,routing,documents,closing,logs').split(',');
(async () => {
  const b = await chromium.launch();
  const issues = [];
  for (const w of (process.env.W || '1440,1280').split(',').map(Number)) {
    const ctx = await b.newContext({ viewport: { width: w, height: w === 1440 ? 900 : 800 } });
    await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, process.env.ROLE || 'gsp-admin');
    await ctx.route(/^https?:\/\//, (r) => r.abort()); const p = await ctx.newPage(); p.setDefaultTimeout(30000);
    p.on('pageerror', (e) => issues.push(`${w} pageerror ${e.message}`));
    for (const s of SECS) {
      await p.goto('about:blank'); await p.goto(URL + '#home/' + s); await p.locator('main').first().waitFor(); await wait(1800);
      const r = await p.evaluate(() => {
        const out = [];
        const over = document.documentElement.scrollWidth - innerWidth; if (over > 1) out.push('page wider by ' + over);
        for (const el of document.querySelectorAll('main *')) {
          const cs = getComputedStyle(el); if (cs.display === 'none' || !el.offsetParent) continue;
          if (el.children.length === 0 && el.textContent.trim() && el.scrollWidth > el.clientWidth + 2 && cs.overflow !== 'visible' && el.clientWidth > 0) out.push('clipped: ' + el.className + ' "' + el.textContent.trim().slice(0, 50) + '"');
        }
        for (const t of document.querySelectorAll('main table')) { const wr = t.closest('*'); if (t.scrollWidth > t.parentElement.clientWidth + 2) out.push('table scrolls sideways: ' + (t.className || t.parentElement.className) + ' ' + t.scrollWidth + '>' + t.parentElement.clientWidth); }
        return out.slice(0, 25);
      });
      r.forEach((x) => issues.push(`${w} ${s}: ${x}`));
      const H = await p.evaluate(() => { const c = [...document.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > 400); window.__sc = c || document.scrollingElement; return [window.__sc.scrollHeight, window.__sc.clientHeight]; });
      const n = Math.min(Number(process.env.N || 4), Math.ceil(H[0] / H[1]));
      for (let i = 0; i < n; i++) { await p.evaluate((y) => { window.__sc.scrollTop = y; }, i * (H[1] - 60)); await wait(300); await p.screenshot({ path: `${OUT}/${process.env.ROLE || 'gsp-admin'}-${s}-${w}-${i}.png` }); }
    }
    await ctx.close();
  }
  console.log(issues.join('\n'));
  await b.close();
})();
