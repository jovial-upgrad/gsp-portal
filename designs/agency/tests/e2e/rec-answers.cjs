// Jovial, 4 Dec (15:44): Edit details on a record's document (category and sub-category, logged without the file), on
// an RP, a Master Partner and a university; an RP's threads are one list for every GSP role (a thread RP Ops adds is on
// GSP · Institution's view of the RP, and one added there is back on RP Ops'); the Threads title is in Figtree.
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

  /* ---------- Edit details: RP, MP, university ---------- */
  { const { p, ctx } = await open('rp-ops');
    await nav(p, 'Recruitment partners'); await openRow(p, 'Horizon Overseas');
    await tab(p, 'Documents').click(); await wait(p, 600);
    await p.locator('#orp-docs-others').click(); await wait(p, 500); // 15 Dec: Documents › Others
    const row = p.locator('.recdocs tbody tr').first();
    const file = (await row.locator('.recdocs__name').innerText()).trim();
    await row.getByRole('button', { name: /^Edit / }).click(); await wait(p, 500);
    const dlg = p.getByRole('dialog');
    ok('RP › Documents › Edit details: Category and Sub Category, as filed', (await dlg.locator('select').count()) >= 1 && /Filed under/.test(await dlg.innerText()));
    await dlg.getByRole('button', { name: 'Save' }).click(); await wait(p, 300);
    ok('…saving it where it already is says so', /Change the category or choose a new file/.test(await dlg.innerText()));
    await p.selectOption('#orp-files-ed-category', 'Due Diligence'); await wait(p, 200);
    await p.selectOption('#orp-files-ed-sub', 'Memberships'); await wait(p, 200);
    await dlg.getByRole('button', { name: 'Save' }).click(); await wait(p, 700);
    const moved = p.locator('.recdocs tbody tr', { hasText: file }).first();
    ok('…the document now sits under Due Diligence / Memberships, same file', /Due Diligence/.test(await moved.innerText()) && /Memberships/.test(await moved.innerText()));
    await tab(p, 'Logs').click(); await wait(p, 500);
    const logs = await p.locator('main').innerText();
    ok('…logged: moved from … to Due Diligence / Memberships, by whom, no file name', /Document moved from .+ to Due Diligence \/ Memberships by /.test(logs) && !logs.includes(`moved ${file}`), (logs.match(/Document moved[^\n]*/) || [''])[0]);
    await nav(p, 'Master Partners'); await p.locator('main tbody tr, main .irow__open').first().click(); await wait(p, 800);
    await tab(p, 'Documents').click(); await wait(p, 600);
    ok('MP › Documents: Edit details on each row', (await p.locator('.recdocs tbody tr').first().getByRole('button', { name: /^Edit / }).count()) === 1);
    await ctx.close(); }
  { const { p, ctx } = await open('institution-partner');
    await nav(p, 'Universities'); await openRow(p, 'Flinders University');
    await tab(p, 'Documents').click(); await wait(p, 600);
    const row = p.locator('.recdocs tbody tr').first();
    await row.getByRole('button', { name: /^Edit / }).click(); await wait(p, 500);
    ok('University › Edit details: Category only (no sub-categories)', (await p.locator('#iu-docs-ed-category').count()) === 1 && (await p.locator('#iu-docs-ed-sub').count()) === 0);
    const cur = await p.inputValue('#iu-docs-ed-category');
    const other = (await p.$$eval('#iu-docs-ed-category option', (o) => o.map((x) => x.value))).find((v) => v && v !== cur);
    await p.selectOption('#iu-docs-ed-category', other); await p.getByRole('dialog').getByRole('button', { name: 'Save' }).click(); await wait(p, 700);
    await tab(p, 'Logs').click(); await wait(p, 500);
    ok(`…logged: Document moved from ${cur} to ${other}`, (await p.locator('main').innerText()).includes(`Document moved from ${cur} to ${other}`));
    await ctx.close(); }
  { const { p, ctx } = await open('gsp-view');
    await nav(p, 'Recruitment partners'); await openRow(p, 'Horizon Overseas');
    await tab(p, 'Documents').click(); await wait(p, 600);
    ok('View Only: no Edit details', (await p.getByRole('button', { name: /^Edit .+\.(pdf|docx?|jpe?g|png)$/i }).count()) === 0);
    await ctx.close(); }

  /* ---------- one list of an RP's threads, for every role; the title in Figtree ---------- */
  { const { p, ctx } = await open('rp-ops');
    await nav(p, 'Recruitment partners'); await openRow(p, 'Dhaka Global Education');
    await tab(p, 'Threads').click(); await wait(p, 600);
    ok('Threads title in Figtree, no Pacifico', /Figtree/.test(await p.locator('#thr-title').evaluate((e) => getComputedStyle(e).fontFamily)) && !/Pacifico/.test(await p.locator('#thr-title').evaluate((e) => getComputedStyle(e).fontFamily)));
    await p.getByRole('button', { name: 'Add thread' }).click(); await wait(p, 500);
    await p.locator('#thr-cat').selectOption({ index: 1 });
    await p.locator('#thr-body').fill('RP Ops note for the Institution team.'); await p.locator('#thr-sheet-title').click();
    await p.locator('#thr-sheet').getByRole('button', { name: 'Add thread' }).click(); await wait(p, 800);
    // the same session, as GSP · Institution
    await p.locator('.proto__rolebtn').click(); await wait(p, 300);
    await p.getByRole('radio', { name: /^GSP · Institution(?! Ops)/ }).click(); await wait(p, 2000);
    await nav(p, 'Recruitment partners'); await openRow(p, 'Dhaka Global Education');
    await tab(p, 'Threads').click(); await wait(p, 600);
    ok('GSP · Institution’s view of the RP: the thread RP Ops added', (await p.locator('main').innerText()).includes('RP Ops note for the Institution team.'));
    ok('…and it can write threads there (R444)', (await p.getByRole('button', { name: 'Add thread' }).count()) === 1);
    await p.getByRole('button', { name: 'Add thread' }).click(); await wait(p, 500);
    await p.locator('#thr-cat').selectOption({ index: 1 });
    await p.locator('#thr-body').fill('Institution team reply note.'); await p.locator('#thr-sheet-title').click();
    await p.locator('#thr-sheet').getByRole('button', { name: 'Add thread' }).click(); await wait(p, 800);
    await tab(p, 'Logs').click(); await wait(p, 500);
    ok('…its Logs show both threads’ lines', ((await p.locator('main').innerText()).match(/Thread added by/g) || []).length >= 2);
    await p.locator('.proto__rolebtn').click(); await wait(p, 300);
    await p.getByRole('radio', { name: /GSP · RP Ops/ }).click(); await wait(p, 2000);
    await nav(p, 'Recruitment partners'); await openRow(p, 'Dhaka Global Education');
    await tab(p, 'Threads').click(); await wait(p, 600);
    ok('…and back on RP Ops’ record, the Institution team’s thread too', (await p.locator('main').innerText()).includes('Institution team reply note.'));
    await ctx.close(); }

  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
