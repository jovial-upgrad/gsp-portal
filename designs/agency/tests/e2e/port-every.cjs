// Nesil's work brought into every role (Jovial, 3 Dec, R342–R346): light lines between table columns; one pop-up at a
// time; a confirmation before every Verify or Accept (R325 kept); Threads on partner, university and course records;
// document templates (Admin's document rule → the chat's request → the RP's request). Sign-in is in signin-code.cjs.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/index.html')).href;
let pass = 0, fail = 0;
const ok = (l, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${l}${x ? '  ' + x : ''}`); };
const wait = (p, ms = 500) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (role, vp = { width: 1440, height: 900 }, hash = 'home') => {
    const ctx = await b.newContext({ viewport: vp });
    await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
    const p = await ctx.newPage(); p.setDefaultTimeout(60000);
    p.on('pageerror', (e) => errs.push(role + ': ' + e.message));
    await p.goto(URL + '#' + hash); await wait(p, 2000);
    return { p, ctx };
  };
  const nav = async (p, n) => { await p.locator('.pnav__item', { hasText: new RegExp(`^\\s*${n}\\s*$`) }).first().click(); await wait(p, 900); };
  const visibleSheets = (p) => p.evaluate(() => [...document.querySelectorAll('.sheet-wrap, .confirm-wrap')].filter((e) => getComputedStyle(e).visibility !== 'hidden').length);
  const openRp = async (p, name) => { await nav(p, 'Recruitment partners'); await p.locator('.irow__open', { hasText: name }).first().click(); await wait(p, 800); };

  /* ---------- light lines between table columns (every role, not dashboards) ---------- */
  for (const [role, page] of [['rp-ops', 'Recruitment partners'], ['gsp-team', 'Applications'], ['rp-admin', 'Students'], ['gsp-admin', null]]) {
    const { p, ctx } = await open(role);
    if (page) await nav(p, page);
    else { await p.locator('.pnav__group', { hasText: 'Application Configuration' }).click(); await wait(p, 300); await p.locator('.pfly__item', { hasText: /^\s*Document Configuration\s*$/ }).first().click(); await wait(p, 800); }
    const t = await p.evaluate(() => {
      const tab = document.querySelector('main table.is-lined');
      if (!tab) return null;
      const cells = tab.querySelectorAll('tbody tr:first-child > td');
      return { grid: getComputedStyle(tab).display, ncol: tab.style.getPropertyValue('--ncol'), line: cells[1] ? getComputedStyle(cells[1]).borderLeftWidth : '', first: cells[0] ? getComputedStyle(cells[0]).borderLeftWidth : '' };
    });
    ok(`${role}: ${page ?? 'Document Configuration'}: a table with light lines between its columns`, !!t && t.grid === 'grid' && t.line === '1px' && t.first === '0px' && +t.ncol > 1, JSON.stringify(t));
    await ctx.close();
  }
  {
    const { p, ctx } = await open('gsp-admin');
    const dash = p.locator('.pnav__group, .pnav__item', { hasText: /^\s*Dashboards\s*$/ }).first();
    if (await dash.count()) { await dash.click(); await wait(p, 300); const o = p.locator('.pfly__item, .pnav__item', { hasText: /^\s*Overview\s*$/ }).first(); if (await o.count()) { await o.click(); await wait(p, 1500); } }
    const n = await p.evaluate(() => ({ ins: document.querySelectorAll('main table.ins-tab').length, lined: document.querySelectorAll('main table.ins-tab.is-lined').length }));
    ok('dashboard tables keep their own rules (R306): no column lines', n.ins === 0 || n.lined === 0, JSON.stringify(n));
    await ctx.close();
  }
  {
    const { p, ctx } = await open('rp-ops', { width: 390, height: 844 });
    await nav(p, 'Recruitment partners').catch(() => {});
    const g = await p.evaluate(() => { const t = document.querySelector('main table.is-lined'); return t ? getComputedStyle(t).display : 'none'; });
    ok('phones keep their own table layouts (no grid)', g !== 'grid', g);
    await ctx.close();
  }

  /* ---------- confirm before Verify and Accept; one pop-up at a time ---------- */
  {
    const { p, ctx } = await open('rp-ops');
    await openRp(p, 'Dhaka');
    await p.getByRole('tab', { name: /^Documents/ }).click(); await wait(p, 500);
    const verify = p.locator('.ops-doc').getByRole('button', { name: /^Verify/ }).first();
    const docName = (await verify.innerText()).replace(/^Verify\s*/, '').trim();
    await verify.click(); await wait(p, 400);
    const c = p.locator('.confirm').last();
    ok('RP Ops: Verify asks first: “Verify the document?”', (await c.innerText()).includes('Verify the document?'));
    ok('…without the “change it later” line (R325 still limits Send back)', !/later/i.test(await c.innerText()));
    await c.getByRole('button', { name: 'Cancel' }).click(); await wait(p, 300);
    ok('…Cancel leaves it under review', /Under review|Pending review/.test(await p.locator('.ops-doc', { hasText: docName }).innerText()));
    await verify.click(); await wait(p, 300); await p.locator('.confirm').last().getByRole('button', { name: 'Verify' }).click(); await wait(p, 500);
    ok('…Verify in the pop-up verifies it', (await p.locator('.ops-doc', { hasText: docName }).innerText()).includes('Verified by'));

    // one pop-up at a time: the preview over the record, then Send back's confirm over a sheet
    await p.locator('.ops-doc').getByRole('button', { name: /^Preview/ }).first().click(); await wait(p, 500);
    ok('a pop-up is open', (await visibleSheets(p)) === 1);
    await p.keyboard.press('Escape'); await wait(p, 400);
    await ctx.close();
  }
  {
    // a pop-up opened from another hides it until it closes: GSP · Admin's Add Document Rule → its template preview
    const { p, ctx } = await open('gsp-admin');
    await p.locator('.pnav__group', { hasText: 'Application Configuration' }).click(); await wait(p, 300);
    await p.locator('.pfly__item', { hasText: /^\s*Document Configuration\s*$/ }).first().click(); await wait(p, 800);
    // 21 Dec (Jovial, as Nesil's): Add Rule and each row's pencil, with no page-level Edit
    ok('Document Configuration: no page-level Edit', !(await p.locator('header.ihead').getByRole('button', { name: 'Edit', exact: true }).count()));
    await p.getByRole('button', { name: 'Add Rule' }).first().click(); await wait(p, 500);
    await p.fill('#ar-doc', 'Medical certificate');
    await p.setInputFiles('[data-testid=ar-template-input]', { name: 'Medical_form.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 x') }); await wait(p, 300);
    ok('Add Document Rule: a template, chosen, with Preview, Replace and Delete', (await p.locator('#ar-template').innerText()).includes('Medical_form.pdf') && (await p.locator('#ar-template button').count()) === 3);
    await p.getByRole('button', { name: 'Preview Medical_form.pdf' }).click(); await wait(p, 600);
    const v = await p.evaluate(() => [...document.querySelectorAll('.sheet-wrap')].map((e) => getComputedStyle(e).visibility));
    ok('one pop-up at a time: the preview hides Add Document Rule (still open)', v.length === 2 && v.filter((x) => x === 'hidden').length === 1, v.join(','));
    await p.keyboard.press('Escape'); await wait(p, 1500);
    ok('…closing it brings Add Document Rule back, as it was', (await visibleSheets(p)) === 1 && (await p.inputValue('#ar-doc')) === 'Medical certificate');
    await p.getByRole('dialog').last().getByRole('button', { name: 'Add Rule' }).click(); await wait(p, 400);
    // a template on an existing rule: its pencil opens the rule's pop-up
    await p.getByRole('button', { name: /^Edit Statement of purpose/ }).click(); await wait(p, 500);
    await p.setInputFiles('[data-testid=ar-template-input]', { name: 'SOP_guide.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('x') }); await wait(p, 200);
    ok('a row’s pop-up has Status and Delete Rule', (await p.locator('#ar-on').count()) === 1 && (await p.getByRole('dialog').last().getByRole('button', { name: 'Delete Rule' }).count()) === 1);
    await p.getByRole('dialog').last().getByRole('button', { name: 'Save Changes' }).click(); await wait(p, 700);
    const t = await p.locator('main').innerText();
    ok('Document Configuration: a Template column; SOP’s template saved; Consent form’s seeded; others Not available (Nesil, 21 Dec)', t.includes('Template') && t.includes('SOP_guide.docx') && t.includes('Consent_form_template.pdf') && t.includes('Not available') && t.includes('Medical_form.pdf'));
    ok('…with Preview and Download in the row', (await p.locator('main tr', { hasText: 'Consent form' }).locator('.dview__btn').count()) >= 2);
    await ctx.close();
  }
  {
    // GSP · Admissions: an application's document Verify asks first
    const { p, ctx } = await open('gsp-team');
    await nav(p, 'Applications');
    let found = false;
    const rows = p.locator('main tbody tr');
    const n = Math.min(await rows.count(), 12);
    for (let i = 0; i < n && !found; i++) {
      await rows.nth(i).locator('td').first().click(); await wait(p, 1200);
      const docTab = p.getByRole('tab', { name: /^Documents/ });
      if (await docTab.count()) { await docTab.first().click(); await wait(p, 500); }
      const acc = p.getByRole('button', { name: /^Accept the / }).first();
      if (await acc.count()) {
        found = true;
        await acc.click(); await wait(p, 400);
        ok('GSP · Admissions: accepting a document asks “Verify the document?”', (await p.locator('.confirm').last().innerText()).includes('Verify the document?'));
        const label = (await acc.getAttribute('aria-label')).replace(/^Accept the /, '');
        await p.locator('.confirm').last().getByRole('button', { name: 'Verify' }).click();
        const said = await p.waitForSelector(`text=/${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} verified/i`, { timeout: 15000 }).then(() => true).catch(() => false);
        ok('…and Verify marks it verified', said, label);
      } else { await nav(p, 'Applications'); }
    }
    ok('GSP · Admissions: found a document to verify', found);
    await ctx.close();
  }

  /* ---------- Threads ---------- */
  {
    const { p, ctx } = await open('rp-ops');
    await openRp(p, 'Dhaka');
    const tabs = await p.getByRole('tab').allInnerTexts();
    const ti = tabs.findIndex((x) => /^Threads/.test(x.trim())), li = tabs.findIndex((x) => /^Logs/.test(x.trim()));
    ok('RP record: a Threads tab just before Logs', ti >= 0 && li === ti + 1, tabs.join(' | '));
    await p.getByRole('tab', { name: /^Threads/ }).click(); await wait(p, 600);
    const panel = p.locator('.thr').first();
    ok('…the seeded notes, newest first, with a reply', (await panel.locator('.thr__item').count()) === 2 && (await panel.locator('.thr__reply').count()) === 1);
    ok('…a mention picked out', (await panel.locator('.thr__at').count()) >= 1);
    ok('…the title in Figtree, the portal’s font (R452)', /Figtree/.test(await p.locator('#thr-title').evaluate((e) => getComputedStyle(e).fontFamily)) && !/Pacifico/.test(await p.locator('#thr-title').evaluate((e) => getComputedStyle(e).fontFamily)));
    await panel.getByRole('button', { name: 'Add thread' }).click(); await wait(p, 500);
    ok('Add thread opens a bottom sheet in the panel', (await p.locator('.thr__sheet').count()) === 1);
    await p.locator('.thr__sheet').getByRole('button', { name: 'Add thread' }).click(); await wait(p, 200);
    ok('…it asks for a category first', (await p.locator('.thr__err').innerText()).includes('Select a category'));
    await p.locator('#thr-cat-field').click().catch(() => {}); await wait(p, 300);
    const cats = (await p.locator('[role=listbox] [role=option]').allInnerTexts()).map((x) => x.trim());
    ok('…the categories are the RP list (data/threads.ts)', cats.includes('Due Diligence') && cats.includes('Training') && !cats.includes('Fee Change'), cats.join(', '));
    await p.locator('[role=listbox] [role=option]', { hasText: /^Training$/ }).first().click(); await wait(p, 200);
    await p.locator('#thr-body').fill('Shared the new intake dates. @Lav');
    await wait(p, 300);
    const people = await p.locator('.thr__mention [role=option]').allInnerTexts();
    ok('@ lists GSP people from Admin’s users', people.some((x) => x.includes('Lav Likhi')), people.join(', '));
    await p.locator('.thr__mention [role=option]', { hasText: 'Lav Likhi' }).locator('button').dispatchEvent('mousedown'); await wait(p, 200);
    await p.locator('.thr__sheet').getByRole('button', { name: 'Add thread' }).click(); await wait(p, 600);
    ok('…added, on top, with the category', (await panel.locator('.thr__item').first().innerText()).includes('Training') && (await panel.locator('.thr__item').count()) === 3);
    // pop out to the right and back
    await p.getByRole('button', { name: /^Pop out/ }).click(); await wait(p, 900);
    ok('pop out: the threads beside the record; the tab gone while they’re out', (await p.locator('.orp-split.is-popped .orp-split__side .thr').count()) === 1 && (await p.getByRole('tab', { name: /^Threads/ }).count()) === 0);
    await p.getByRole('button', { name: /^Put the threads back/ }).click(); await wait(p, 900);
    ok('…and back into their tab', (await p.locator('.orp-split.is-popped').count()) === 0 && (await p.getByRole('tab', { name: /^Threads/ }).getAttribute('aria-selected')) === 'true');
    await p.getByRole('tab', { name: /^Logs/ }).click(); await wait(p, 400);
    ok('a line in Logs', (await p.locator('main').innerText()).includes('Thread added by') && (await p.locator('main').innerText()).includes('Training'));
    await ctx.close();
  }
  {
    // Master Partner, Institution partner, University, Course: each with its own category list
    const { p, ctx } = await open('rp-ops');
    await nav(p, 'Master Partners'); await p.locator('.irow__open').first().click(); await wait(p, 800);
    ok('Master Partner: a Threads tab', (await p.getByRole('tab', { name: /^Threads/ }).count()) === 1);
    await ctx.close();
    const q = await open('institution-partner');
    await nav(q.p, 'Universities'); await q.p.locator('.irow__open', { hasText: 'Flinders' }).first().click(); await wait(q.p, 900);
    await q.p.getByRole('tab', { name: /^Threads/ }).click(); await wait(q.p, 500);
    ok('University (Flinders): its seeded threads', (await q.p.locator('.thr__item').count()) === 2);
    await q.p.locator('.thr').getByRole('button', { name: 'Add thread' }).click(); await wait(q.p, 400);
    await q.p.locator('#thr-cat-field').click(); await wait(q.p, 300);
    const uc = (await q.p.locator('[role=listbox] [role=option]').allInnerTexts()).map((x) => x.trim());
    ok('…the university list (Scholarship, no Due Diligence)', uc.includes('Scholarship') && !uc.includes('Due Diligence'), uc.join(', '));
    await q.p.keyboard.press('Escape'); await q.ctx.close();
    const r = await open('institution-partner');
    await nav(r.p, 'Institution partners'); await r.p.locator('.irow__open').first().click(); await wait(r.p, 900);
    ok('Institution partner: a Threads tab', (await r.p.getByRole('tab', { name: /^Threads/ }).count()) === 1);
    await r.ctx.close();
    // GSP · Institution sees Courses view only (access sheet), so Add thread is GSP · Institution Ops' there
    const c = await open('gsp-instops');
    await nav(c.p, 'Courses'); await c.p.locator('.irow__open').first().click(); await wait(c.p, 900);
    Object.assign(r, c);
    await r.p.getByRole('tab', { name: /^Threads/ }).click(); await wait(r.p, 400);
    await r.p.locator('.thr').getByRole('button', { name: 'Add thread' }).click(); await wait(r.p, 400);
    await r.p.locator('#thr-cat-field').click(); await wait(r.p, 300);
    const cc = (await r.p.locator('[role=listbox] [role=option]').allInnerTexts()).map((x) => x.trim());
    ok('Course: the course list (Fee Change, Intake Change …)', cc.includes('Fee Change') && cc.includes('Intake Change') && cc.length === 4, cc.join(', '));
    await r.ctx.close();
    // View Only reads, adds nothing
    const v = await open('gsp-view');
    await nav(v.p, 'Universities'); await v.p.locator('.irow__open', { hasText: 'Flinders' }).first().click(); await wait(v.p, 900);
    await v.p.getByRole('tab', { name: /^Threads/ }).click(); await wait(v.p, 400);
    ok('View Only: threads to read, no Add thread or Reply', (await v.p.locator('.thr__item').count()) === 2 && (await v.p.getByRole('button', { name: /Add thread|^Reply/ }).count()) === 0);
    await v.ctx.close();
  }

  /* ---------- a request with its rule's template (RP Admin) ---------- */
  {
    const { p, ctx } = await open('rp-admin');
    await nav(p, 'Applications');
    await p.locator('main tbody tr', { hasText: 'GSP-24055' }).first().locator('td').first().click(); await wait(p, 1500);
    const card = p.locator('.areq', { hasText: 'Consent form' });
    ok('RP Admin: the chat’s request card shows the template', (await card.locator('.nrow__tpl').innerText()).includes('Consent_form_template.pdf'));
    await p.getByRole('button', { name: /^Upload (them|it)$/ }).first().click(); await wait(p, 1200);
    const req = p.locator('.nrow', { hasText: 'Consent form' });
    ok('RP Admin: Sneha’s Consent form request shows its template', (await req.locator('.nrow__tpl').innerText()).includes('Consent_form_template.pdf'));
    ok('…to preview and download', (await req.locator('.nrow__tpl .dview__btn').count()) >= 2);
    await req.locator('.nrow__tpl .dview__btn').first().click(); await wait(p, 500);
    ok('…the preview opens', (await p.locator('.sheet').last().innerText()).includes('Consent form: template'));
    await p.keyboard.press('Escape'); await wait(p, 300);
    ok('…and its own Upload', (await req.getByRole('button', { name: /Upload/ }).count()) >= 1);
    await ctx.close();
  }

  ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
})();
