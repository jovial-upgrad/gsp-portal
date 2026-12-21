// Jovial, 4 Dec (11:46): GSP · Admin edits record documents; migrated documents name their old-platform uploader;
// the RP opens what it submitted (rejected files too) until its agreement is signed; thread @mentions reach the
// person's bell in their own role; every GSP role but View Only writes threads, even on a record it only looks at.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
let pass = 0, fail = 0;
const ok = (l, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${l}${!c && x ? '  ' + x : ''}`); };
const wait = (p, ms = 500) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (role, hash = 'home') => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
    const p = await ctx.newPage(); p.setDefaultTimeout(30000);
    p.on('pageerror', (e) => errs.push(role + ': ' + e.message));
    await p.goto(URL + '#' + hash); await wait(p, 2000);
    return { p, ctx };
  };
  const nav = async (p, n) => {
    const side = p.locator('.pnav__item', { hasText: new RegExp(`^\\s*${n}\\s*\\d*\\s*$`) });
    if (await side.first().isVisible().catch(() => false)) return void (await side.first().click(), await wait(p, 900));
    const groups = await p.locator('.pnav__group').count();
    for (let g = 0; g < groups; g++) {
      await p.locator('.pnav__group').nth(g).click(); await wait(p, 300);
      const it = p.locator('.pfly__item', { hasText: new RegExp('^\\s*' + n + '\\s*$', 'i') });
      if (await it.count()) { await it.first().click(); await wait(p, 900); return; }
      await p.keyboard.press('Escape'); await wait(p, 200);
    }
    throw new Error('no nav for ' + n);
  };
  const openRow = async (p, n) => { await p.locator('.irow__open, .icard button, [class*=card] button', { hasText: n }).first().click(); await wait(p, 900); };
  const tab = (p, n) => p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: new RegExp(`^${n}`) }).first();

  /* ---------- GSP · Admin edits record documents; migrated ones name their uploader ---------- */
  { const { p, ctx } = await open('gsp-admin');
    await nav(p, 'Recruitment partners'); await openRow(p, 'Horizon Overseas');
    await tab(p, 'Documents').click(); await wait(p, 600);
    await p.locator('#orp-docs-others').click(); await wait(p, 500); // 15 Dec: Documents › Others
    ok('Admin › RP › Documents: Upload', (await p.locator('main').getByRole('button', { name: 'Upload a document' }).count()) > 0);
    ok('…edit and delete on each row', (await p.locator('.recdocs tbody tr').first().getByRole('button', { name: /^(Edit |Delete)/ }).count()) >= 1);
    // Jovial, 16 Dec: no "Old platform" tag
    ok('…no Old platform tag', (await p.locator('.recdocs__mig').count()) === 0 && !/Old platform|\bMigrated\b/.test(await p.locator('.recdocs').innerText()));
    const by = await p.locator('.recdocs tbody tr').first().locator('td[data-label="Added by"]').innerText();
    ok('…Added By names a person', /^[A-Z][a-z]+ [A-Z][a-z]+/.test(by.trim()), by);
    await nav(p, 'Universities'); await openRow(p, 'Flinders University');
    await tab(p, 'Documents').click(); await wait(p, 600);
    ok('Admin › University › Documents: Upload', (await p.locator('main').getByRole('button', { name: 'Upload a document' }).count()) > 0);
    await ctx.close(); }

  /* ---------- the RP sees what it submitted until its agreement is signed ---------- */
  { const { p, ctx } = await open('rp-admin', 'portal-sent-back');
    await p.locator('nav button, nav a', { hasText: /^\s*Profile\s*$/ }).first().click(); await wait(p, 900); await p.getByRole('tab', { name: /^Documents/ }).first().click(); await wait(p, 800);
    const card = p.locator('.sdoc.is-rejected').first();
    ok('RP › Documents: the rejected file opens, beside its reason', (await card.getByRole('button', { name: /Open rejected file/ }).count()) === 1 && (await card.innerText()).includes('Why it was rejected'));
    await card.locator('input[type=file]').setInputFiles({ name: 'PAN-card-new.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 x') }); await wait(p, 1800);
    const done = p.locator('.sdoc', { hasText: 'PAN card' }).first();
    ok('…after a new file, the rejected one is listed, open, with Rejected and the reason', (await done.locator('.dhist__list').count()) === 1 && /Rejected/.test(await done.locator('.dhist__list').innerText()));
    await ctx.close(); }

  /* ---------- threads: who writes ---------- */
  { const { p, ctx } = await open('gsp-view');
    await nav(p, 'Universities'); await openRow(p, 'Flinders University');
    await tab(p, 'Threads').click(); await wait(p, 600);
    ok('View Only: reads threads, no Add thread, no Reply', (await p.locator('.thr__item, .thr li').count()) > 0 && !(await p.getByRole('button', { name: 'Add thread' }).count()) && !(await p.locator('.thr__replybtn').count()));
    await ctx.close(); }
  { const { p, ctx } = await open('gsp-finance');
    await nav(p, 'Recruitment partners'); await openRow(p, 'Dhaka Global Education');
    const ro = !(await p.getByRole('button', { name: /Edit the details/ }).count());
    await tab(p, 'Threads').click(); await wait(p, 600);
    ok('Finance: the RP record is view only, but it adds threads and replies', ro && (await p.getByRole('button', { name: 'Add thread' }).count()) === 1 && (await p.locator('.thr__replybtn').count()) > 0);
    await p.getByRole('button', { name: 'Add thread' }).click(); await wait(p, 500);
    await p.locator('#thr-cat').selectOption({ index: 1 });
    await p.locator('#thr-body').fill('Finance note on the statements.'); await p.locator('#thr-sheet-title').click();
    await p.locator('#thr-sheet').getByRole('button', { name: 'Add thread' }).click(); await wait(p, 800);
    ok('…and the thread is saved', (await p.locator('main').innerText()).includes('Finance note on the statements.'));
    await ctx.close(); }

  /* ---------- an @mention reaches the person's bell ---------- */
  { const { p, ctx } = await open('rp-ops');
    await nav(p, 'Recruitment partners'); await openRow(p, 'Dhaka Global Education');
    await tab(p, 'Threads').click(); await wait(p, 600);
    await p.getByRole('button', { name: 'Add thread' }).click(); await wait(p, 500);
    const cat = p.locator('#thr-cat');
    await cat.selectOption({ index: 1 });
    await p.locator('#thr-body').fill('Please call them about the licence, @Aditya Rao.'); await wait(p, 200); await p.locator('#thr-sheet-title').click(); await wait(p, 300);
    await p.locator('#thr-sheet').getByRole('button', { name: 'Add thread' }).click(); await wait(p, 800);
    ok('RP Ops: the thread is added', (await p.locator('main').innerText()).includes('Please call them about the licence'));
    // switch role in the same session: GSP · Recruitment is Aditya Rao
    await p.locator('.proto__rolebtn').click(); await wait(p, 300);
    await p.getByRole('radio', { name: /GSP · Recruitment/ }).click(); await wait(p, 2000);
    await p.locator('button[aria-label^="Notifications"]:visible').first().click(); await wait(p, 600);
    const titles = await p.locator('.inote__title').allInnerTexts();
    ok('Aditya Rao’s bell: “… mentioned you in a thread on Dhaka Global Education”', titles.some((t) => /mentioned you in a thread on Dhaka Global Education/.test(t)), titles.slice(0, 4).join(' | '));
    await ctx.close(); }

  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
