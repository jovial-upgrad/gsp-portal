// A record's Documents tab (Jovial, 3 Dec): universities (seven categories), recruitment partners and Master Partners
// (the old platform's Category / Sub-category scheme, migrated documents plus those RP Ops files since). Upload (the
// sub-category follows the category and is required where it applies), preview, download, replace, delete (asked
// first), filter by category, 20 a page, newest first, logged by kind (never the file). Who changes them: GSP ·
// Institution and Institution Ops for universities, RP Ops for partners; every other role looks; never in the RP's or
// the Master Partner's own portal.
//   cd designs/agency && npm run build:artifact && GSP_URL=file://$PWD/dist-artifact/gsp-partner-portal.html node tests/e2e/record-docs.cjs
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const URL = process.env.GSP_URL || require('url').pathToFileURL(path.resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const SHOTS = process.env.SHOTS || '';
let pass = 0, fail = 0;
const ok = (l, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${l}${!c && x ? '  ' + x : ''}`); };
const wait = (p, ms = 500) => p.waitForTimeout(ms);
const PDF = (name) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 x') });
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (role, width = 1440) => {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, acceptDownloads: true });
    await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
    const p = await ctx.newPage(); p.setDefaultTimeout(30000);
    p.on('pageerror', (e) => errs.push(role + ': ' + e.message));
    await p.goto(URL + '#home'); await wait(p, 2000);
    return { p, ctx };
  };
  const nav = async (p, n) => {
    const side = p.locator('.pnav__item', { hasText: new RegExp(`^\\s*${n}\\s*\\d*\\s*$`) });
    if (await side.first().isVisible().catch(() => false)) await side.first().click();
    else if (await p.locator('.pnav__group').first().isVisible().catch(() => false)) {
      const groups = await p.locator('.pnav__group').count();
      for (let g = 0; g < groups; g++) { await p.locator('.pnav__group').nth(g).click(); await wait(p, 300); const it = p.locator('.pfly__item', { hasText: new RegExp('^\\s*' + n + '\\s*$', 'i') }); if (await it.count()) { await it.first().click(); break; } await p.keyboard.press('Escape'); await wait(p, 200); } }
    else if (!(await p.locator('.tabbar').isVisible().catch(() => false))) { await p.screenshot({ path: '/tmp/claude-0/-home-claude/55a599d8-127b-5ee6-857b-e75712738e73/scratchpad/navfail.png' }); throw new Error('no nav for ' + n); }
    else { const SHORT = { 'Recruitment partners': 'RPs', 'Master Partners': 'Masters' }; const t = p.locator('.tabbar .tab', { hasText: new RegExp(`^\\s*(${n}|${SHORT[n] || n})\\s*$`) });
      if (await t.count()) await t.first().click();
      else { await p.locator('.tabbar').getByRole('button', { name: /^More/ }).click(); await wait(p, 500); await p.getByText(n, { exact: true }).last().click(); } }
    await wait(p, 900);
  };
  const openRow = async (p, n) => { await p.locator('.irow__open, .icard button, [class*=card] button', { hasText: n }).first().click({ timeout: 8000 }); await wait(p, 800); };
  const tab = (p, n) => p.getByRole('tab', { name: new RegExp(`^${n}`) });
  const tabs = async (p) => (await p.getByRole('tab').allInnerTexts()).map((x) => x.replace(/\s*\d+$/, '').trim());
  const heads = async (p) => (await p.locator('.recdocs thead th').allInnerTexts()).map((x) => x.trim()).filter((x) => x && x !== 'Actions');
  const rows = (p) => p.locator('.recdocs tbody tr');
  const sheet = (p) => p.locator('.sheet').last();
  const logs = async (p) => { await tab(p, 'Logs').click(); await wait(p, 400); return (await p.locator('main ol').allInnerTexts()).join('\n'); };
  const shot = async (p, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true }); };
  const editsIn = async (p) => (await p.locator('.recdocs button, .irsec:has(.recdocs) .irsec__head button').evaluateAll((e) => e.map((x) => (x.getAttribute('aria-label') || x.textContent).trim()))).filter((x) => /^(Upload a document|Edit |Delete)/.test(x));

  /* ---------- RP Ops: an RP's Documents ---------- */
  { const { p, ctx } = await open('rp-ops');
    await nav(p, 'Recruitment partners'); await openRow(p, 'Horizon');
    const t = await tabs(p);
    ok('RP record: one Documents tab (Nesil, 14 Dec), no separate Onboarding tab', t.includes('Documents') && !t.includes('Onboarding'), t.join('|'));
    await tab(p, 'Documents').click(); await wait(p, 400);
    ok('…an Onboarding | Others switch inside it', (await p.locator('.ops-docseg [role=tab]').allInnerTexts()).map((x) => x.split(/\s/)[0]).join('|') === 'Onboarding|Others');
    ok('…Onboarding keeps the onboarding documents and the RP agreement, untouched', (await p.locator('#orp-docs').count()) === 1 && (await p.locator('#orp-agr').count()) === 1 && (await p.locator('.recdocs').count()) === 0);
    ok('…each uploaded document has its history clock', (await p.locator('#orp-docs .ops-hist-btn').count()) === (await p.locator('#orp-docs .ops-doc').count()) - (await p.locator('#orp-docs .ops-doc', { hasText: 'Not uploaded yet' }).count()), String(await p.locator('#orp-docs .ops-hist-btn').count()));
    await p.locator('#orp-docs-others').click(); await wait(p, 500);
    ok('Documents: File Name, Category, Sub-category, Added By, Added On', (await heads(p)).join('|') === 'File name|Category|Sub-category|Added by|Added on', (await heads(p)).join('|'));
    ok('…the line under the title says what it holds', (await p.locator('.irsec:has(#orp-files) .irsec__note').innerText()).includes('from the old platform'));
    const all = await p.locator('main').innerText();
    // Jovial, 16 Dec: no “Old platform” tag
    ok('…migrated documents name who uploaded them on the old platform, on their original date, with no Old platform tag', (await p.locator('.recdocs__mig').count()) === 0 && !/Old platform/.test(all) && /20(22|23|24)/.test(all));
    ok('…none of the onboarding files are copied in', !(await p.locator('.recdocs').innerText()).includes('Business_registration_certificate.pdf'));
    ok('…20 a page, with the pager', (await rows(p).count()) === 20 && (await p.locator('.ipager__n').innerText()).includes('of 23'), await p.locator('.ipager__n').innerText().catch(() => ''));
    const dates = await p.locator('.recdocs__on').allInnerTexts();
    const t0 = (s) => Date.parse(s);
    ok('…newest first', dates.every((d, i) => !i || t0(dates[i - 1]) >= t0(d)), dates.slice(0, 4).join(' | '));
    await shot(p, 'rp-documents-1440');
    // filter by category
    await p.locator('#orp-files-cat').click(); await wait(p, 300);
    await p.locator('.imp__opt', { hasText: /^\s*Director ID\s*$/ }).first().click(); await wait(p, 300);
    await p.locator('.imp__acts .btn--secondary').first().click().catch(() => {}); await wait(p, 300);
    const cats = await p.locator('.recdocs tbody tr td:nth-child(2)').allInnerTexts();
    ok('filter by category: Director ID only', cats.length > 0 && cats.every((c) => c.trim() === 'Director ID'), cats.join('|'));
    await tab(p, 'Overview').click(); await wait(p, 200); await tab(p, 'Documents').click(); await wait(p, 400);
    // upload: the sub-category follows the category, and is required
    await p.getByRole('button', { name: 'Upload a document' }).click(); await wait(p, 500);
    await sheet(p).getByRole('button', { name: 'Upload' }).click(); await wait(p, 300);
    let st = await sheet(p).innerText();
    ok('upload: the file and the category are required', st.includes('Choose the file.') && st.includes('Select the category.'));
    ok('…no Sub-category until a category is picked', (await p.locator('#orp-files-sub').count()) === 0);
    await p.setInputFiles('#orp-files-file', PDF('HOR-authorised-partner-certificate-2027.pdf')); await wait(p, 200);
    await p.selectOption('#orp-files-category', 'Agreement'); await wait(p, 300);
    const subs = await p.$$eval('#orp-files-sub option', (o) => o.map((x) => x.textContent).filter(Boolean));
    ok('…Agreement offers its four sub-categories', subs.join('|').endsWith('Executed Agreement|Draft Agreement|Certificate|Agreement Addendum'), subs.join('|'));
    await sheet(p).getByRole('button', { name: 'Upload' }).click(); await wait(p, 300);
    ok('…and the sub-category is required where it applies', (await sheet(p).innerText()).includes('Select the sub-category.'));
    await p.selectOption('#orp-files-category', 'Other'); await wait(p, 300);
    ok('…Other has no sub-category', (await p.locator('#orp-files-sub').count()) === 0);
    await p.selectOption('#orp-files-category', 'Agreement'); await wait(p, 200);
    await p.selectOption('#orp-files-sub', 'Certificate'); await wait(p, 200);
    await sheet(p).getByRole('button', { name: 'Upload' }).click(); await wait(p, 700);
    const first = await rows(p).first().innerText();
    ok('…uploaded: first in the list, by Rohan Desai, today', first.includes('HOR-authorised-partner-certificate-2027.pdf') && first.includes('Certificate') && first.includes('Rohan Desai'), first.replace(/\s+/g, ' '));
    // preview and download
    await rows(p).first().getByRole('button', { name: /^Preview/ }).click(); await wait(p, 600);
    ok('preview: the shared preview, with zoom and rotate', (await p.locator('.dprev__tools').count()) === 1);
    await sheet(p).getByRole('button', { name: 'Close' }).first().click(); await wait(p, 400);
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), rows(p).first().getByRole('button', { name: /^Download/ }).click()]);
    ok('download: the file downloads', !!dl && /\.pdf$/.test(dl.suggestedFilename()), dl ? dl.suggestedFilename() : 'none');
    // replace: Jovial, 16 Dec: one Edit pop-up (category, sub-category, and a new file if wanted)
    ok('no separate Replace button', (await rows(p).first().getByRole('button', { name: /^Replace/ }).count()) === 0);
    await rows(p).first().getByRole('button', { name: /^Edit / }).click(); await wait(p, 500);
    ok('edit: it says where it is filed, with category and an optional new file', /Agreement \/ Certificate/.test(await sheet(p).innerText()) && (await p.locator('#orp-files-ed-category').count()) === 1 && (await p.locator('#orp-files-ed-file').count()) > 0);
    await p.setInputFiles('#orp-files-ed-file', PDF('HOR-authorised-partner-certificate-2027-v2.pdf')); await wait(p, 200);
    await sheet(p).getByRole('button', { name: 'Save', exact: true }).click(); await wait(p, 600);
    ok('…replaced', (await rows(p).first().innerText()).includes('-v2.pdf'));
    // delete, asked first
    await rows(p).first().getByRole('button', { name: /^Delete/ }).click(); await wait(p, 400);
    ok('delete asks first', (await p.locator('.confirm').innerText()).includes('Delete HOR-authorised-partner-certificate-2027-v2.pdf?'));
    await p.locator('.confirm').getByRole('button', { name: 'Delete' }).click(); await wait(p, 500);
    ok('…deleted', !(await p.locator('.recdocs').innerText()).includes('HOR-authorised-partner-certificate-2027'));
    const lg = await logs(p);
    ok('Logs: uploaded, replaced, deleted, naming the category and sub-category', lg.includes('Agreement: Certificate uploaded by Rohan Desai') && lg.includes('Agreement: Certificate replaced by Rohan Desai') && lg.includes('Agreement: Certificate deleted by Rohan Desai'));
    ok('…never the file', !/HOR-authorised-partner-certificate/.test(lg));
    // a partner that signed up on the new platform has nothing migrated
    await nav(p, 'Recruitment partners'); await openRow(p, 'EduVista'); await tab(p, 'Documents').click(); await wait(p, 400); await p.locator('#orp-docs-others').click(); await wait(p, 300);
    ok('a partner new to the platform: No documents yet, Upload offered', (await p.locator('main').innerText()).includes('No documents yet.') && (await p.getByRole('button', { name: 'Upload a document' }).count()) === 1);
    // Master Partner
    await nav(p, 'Master Partners'); await openRow(p, 'Himalaya Partner Network'); await tab(p, 'Documents').click(); await wait(p, 500);
    ok('Master Partner › Documents: the same columns, Upload', (await heads(p)).join('|') === 'File name|Category|Sub-category|Added by|Added on' && (await p.getByRole('button', { name: 'Upload a document' }).count()) === 1);
    ok('…its documents filed (a migrated passport, the agreement RP Ops uploaded)', (await p.locator('.recdocs').innerText()).includes('Executed Agreement') && (await p.locator('.recdocs__mig').count()) === 0);
    await rows(p).first().getByRole('button', { name: /^Delete/ }).click(); await p.locator('.confirm').getByRole('button', { name: 'Delete' }).click(); await wait(p, 500);
    ok('…a delete is logged by kind', (await logs(p)).includes('Agreement: Executed Agreement deleted'));
    await ctx.close(); }

  /* ---------- RP Ops on a phone ---------- */
  { const { p, ctx } = await open('rp-ops', 390);
    await nav(p, 'Recruitment partners'); await openRow(p, 'Horizon');
    await tab(p, 'Documents').click(); await wait(p, 600); await p.locator('#orp-docs-others').click(); await wait(p, 400);
    ok('390: the Documents tab shows its table', (await rows(p).count()) > 0);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok('390: no sideways page scroll', over <= 1, String(over));
    await shot(p, 'rp-documents-390');
    await p.getByRole('button', { name: 'Upload a document' }).click(); await wait(p, 500);
    await p.selectOption('#orp-files-category', 'Due Diligence'); await wait(p, 300);
    await shot(p, 'rp-upload-390');
    await ctx.close(); }

  /* ---------- Universities: GSP · Institution and Institution Ops change them ---------- */
  for (const role of ['institution-partner', 'gsp-instops']) {
    const { p, ctx } = await open(role);
    await nav(p, 'Universities'); await openRow(p, 'Flinders');
    const t = await tabs(p);
    // Threads (R345) sits between them
    ok(`${role}: University › Documents, then Threads, before Logs`, t.indexOf('Documents') === t.indexOf('Logs') - 2 && t.indexOf('Threads') === t.indexOf('Logs') - 1, t.join('|'));
    await tab(p, 'Documents').click(); await wait(p, 500);
    ok(`${role}: File Name, Category, Added By, Added On (no Sub-category)`, (await heads(p)).join('|') === 'File name|Category|Added by|Added on', (await heads(p)).join('|'));
    ok(`${role}: the IP’s contract isn’t mirrored here`, !(await p.locator('main').innerText()).includes('Flinders_GSP_agreement_2025.pdf'));
    if (role === 'institution-partner') await shot(p, 'uni-documents-1440');
    await p.getByRole('button', { name: 'Upload a document' }).click(); await wait(p, 500);
    const opts = await p.$$eval('#iu-docs-category option', (o) => o.map((x) => x.textContent).filter(Boolean));
    ok(`${role}: the seven categories`, opts.join('|').endsWith('Assessment Related|Agreement|Approval|Commission Related|Contract|Guidelines|Other'), opts.join('|'));
    await p.setInputFiles('#iu-docs-file', PDF('Flinders_offer_turnaround_guide.pdf')); await wait(p, 200);
    await p.selectOption('#iu-docs-category', 'Guidelines'); await wait(p, 200);
    ok(`${role}: no sub-category for a university`, (await p.locator('#iu-docs-sub').count()) === 0);
    await sheet(p).getByRole('button', { name: 'Upload' }).click(); await wait(p, 600);
    ok(`${role}: uploaded, first`, (await rows(p).first().innerText()).includes('Flinders_offer_turnaround_guide.pdf'));
    await rows(p).first().getByRole('button', { name: /^Delete/ }).click(); await wait(p, 300);
    await p.locator('.confirm').getByRole('button', { name: 'Delete' }).click(); await wait(p, 500);
    const lg = await logs(p);
    ok(`${role}: logged as “Guidelines document uploaded / deleted”, not the file`, lg.includes('Guidelines document uploaded') && lg.includes('Guidelines document deleted') && !lg.includes('Flinders_offer_turnaround_guide'));
    await ctx.close();
  }
  { const { p, ctx } = await open('institution-partner', 390);
    await nav(p, 'Universities'); await openRow(p, 'Flinders'); await tab(p, 'Documents').click(); await wait(p, 600);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok('390: University › Documents, no sideways page scroll', over <= 1, String(over));
    await shot(p, 'uni-documents-390');
    await ctx.close(); }

  /* ---------- Every other role looks ---------- */
  const looks = [
    ['gsp-finance', 'Universities', 'Flinders'],
    ['gsp-view', 'Universities', 'Flinders'],
    ['gsp-globalops', 'Universities', 'Flinders'],
    ['gsp-finance', 'Recruitment partners', 'Horizon'],
    ['gsp-recruitment', 'Recruitment partners', 'Horizon'],
    ['institution-partner', 'Recruitment partners', 'Horizon'],
    ['gsp-recruitment', 'Master Partners', 'Himalaya'],
    ['gsp-finance', 'Master Partners', 'Himalaya'],
  ];
  for (const [role, page, rec] of looks) {
    const { p, ctx } = await open(role);
    try { await nav(p, page); await openRow(p, rec); } catch (e) { await p.screenshot({ path: `/tmp/claude-0/-home-claude/55a599d8-127b-5ee6-857b-e75712738e73/scratchpad/fail-${role}.png` }); ok(`${role} › ${page}: opens ${rec}`, false, e.message.split('\n')[0]); await ctx.close(); continue; }
    if (!(await tab(p, 'Documents').count())) { ok(`${role} › ${page}: Documents tab`, false, (await tabs(p)).join('|')); await ctx.close(); continue; }
    await tab(p, 'Documents').click(); await wait(p, 500);
    if (await p.locator('#orp-docs-others').count()) { await p.locator('#orp-docs-others').click(); await wait(p, 400); }
    const e = await editsIn(p);
    ok(`${role} › ${page} › Documents: to look at (preview, download; no upload, replace or delete)`, (await rows(p).count()) > 0 && e.length === 0 && (await rows(p).first().getByRole('button', { name: /^Download/ }).count()) === 1, e.join(', '));
    await ctx.close();
  }
  // Jovial, 4 Dec: GSP · Admin adds, replaces and deletes them too
  for (const [page, rec] of [['Universities', 'Flinders'], ['Recruitment partners', 'Horizon'], ['Master Partners', 'Himalaya']]) {
    const { p, ctx } = await open('gsp-admin');
    await nav(p, page); await openRow(p, rec);
    await tab(p, 'Documents').click(); await wait(p, 500);
    if (await p.locator('#orp-docs-others').count()) { await p.locator('#orp-docs-others').click(); await wait(p, 400); }
    const e = await editsIn(p);
    ok(`gsp-admin › ${page} › Documents: upload, replace and delete`, e.length > 0, e.join(', '));
    await ctx.close();
  }
  // Global Ops has no partner documents (6 Nov access): no Documents on an RP
  { const { p, ctx } = await open('gsp-globalops');
    await nav(p, 'Recruitment partners'); await openRow(p, 'Horizon');
    ok('gsp-globalops › Recruitment partner: no Onboarding or Documents (no partner documents)', !(await tabs(p)).includes('Documents') && !(await tabs(p)).includes('Onboarding'), (await tabs(p)).join('|'));
    await ctx.close(); }

  /* ---------- Never in the RP's or the Master Partner's own portal ---------- */
  { const { p, ctx } = await open('rp-admin');
    await nav(p, 'Profile').catch(() => {});
    const txt = await p.locator('body').innerText();
    for (const t of ['Documents', 'Business details']) { await p.getByRole('tab', { name: new RegExp(`^${t}`) }).first().click().catch(() => {}); await wait(p, 300); }
    const all = txt + (await p.locator('body').innerText());
    ok('RP Admin: no migrated or RP Ops-filed documents anywhere', !/Old platform|_director_passport_|AAERI_membership|Sub-category/.test(all));
    await ctx.close(); }
  { const { p, ctx } = await open('master-partner');
    const seen = [];
    for (const n of ['Home', 'Recruitment partners', 'Profile']) { await nav(p, n).catch(() => {}); seen.push(await p.locator('body').innerText()); }
    ok('Master Partner portal: none of its record’s documents', !/HPN-director-passport|HPN-business-registration|Sub-category|Old platform/.test(seen.join('\n')));
    await ctx.close(); }

  ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
