// Roles (testing only): the switcher beside Prototype, RP Admin by default, and GSP Team, a copy of the portal seen from GSP's side.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/index.html')).href;
(async () => {
  const b = await chromium.launch();
  const ok = (label, cond, extra = '') => console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`);
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.setDefaultTimeout(90000); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource: net::')) errs.push(m.text()); });
  await p.goto(URL + '#applications'); await p.waitForSelector('.atab'); await p.waitForTimeout(500);
  // Jovial, 3 Dec: Connect starts on All, so the button also says connected
  ok('a Role button beside Prototype, RP Admin by default, connected (All) by default', /^Role RP Admin ?,? connected$/.test((await p.innerText('.proto__rolebtn')).replace(/\s+/g, ' ').trim()) && (await p.$('.proto__fabs .proto__fab')) !== null, (await p.innerText('.proto__rolebtn')).replace(/\s+/g, ' '));
  await p.click('.proto__rolebtn'); await p.waitForTimeout(300);
  // 4 Nov: GSP Team is "GSP · Admissions", RP Ops "GSP · RP Ops"; 6 Nov onwards: the access-sheet roles; 2 Dec: Master Partner
  ok('it opens a menu of every role, the current one ticked', (await p.$$eval('.proto__role .proto__role-name', (e) => e.map((x) => x.textContent))).join('|') === 'RP Admin|RP Admin (Backup - not for Engineering)|RP Branch Manager|RP Counsellor|GSP · Admissions|GSP · Institution|GSP · Admin|GSP · RP Ops|GSP · Finance|GSP · Global Ops|GSP · Recruitment|GSP · Institution Ops|Master Partner|GSP · View Only' && (await p.getAttribute('.proto__role:has-text("RP Admin")', 'aria-checked')) === 'true');
  await p.click('.proto__fab'); await p.waitForTimeout(300);
  ok('one menu at a time: Prototype closes the role menu', !(await p.$('.proto__roles')) && (await p.$('.proto__panel')) !== null);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  ok('Esc closes it', !(await p.$('.proto__panel')));
  await p.click('.proto__rolebtn'); await p.click('.proto__role:has-text("GSP · Admissions")'); await p.waitForSelector('.atab'); await p.waitForTimeout(900);
  ok('GSP · Admissions: the menu closes, the button says so, the same state stays open', !(await p.$('.proto__roles')) && (await p.innerText('.proto__rolebtn')).includes('GSP · Admissions') && (await p.$$('.arow')).length === 19);
  await p.reload(); await p.waitForSelector('.proto__rolebtn'); await p.waitForTimeout(1500);
  ok('the role is remembered after a reload', (await p.innerText('.proto__rolebtn')).includes('GSP · Admissions'));
  await p.goto(URL + '#signin'); await p.waitForSelector('.proto__rolebtn'); await p.waitForTimeout(1200);
  await p.click('.proto__rolebtn'); await p.click('.proto__role >> text="RP Admin"'); await p.waitForSelector('.shell__side'); await p.waitForTimeout(1200);
  ok('switching role while signed out opens that role’s Home, signed in', p.url().endsWith('#home') && (await p.$('.shell__side')) !== null);
  await ctx.close();

  // GSP · Admissions (GSP Team), from GSP's side (27 Oct): its own name by the logo; GSP's work is pending on you, the agency's is With RP
  const as = async (role, hash) => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await c.addInitScript((r) => { try { localStorage.setItem('gsp-proto-role', r); } catch {} }, role);
    const q = await c.newPage(); q.setDefaultTimeout(90000); q.on('pageerror', (e) => errs.push(`${role} ${hash}: ${e.message}`));
    await q.goto(URL + '#' + hash); await q.waitForSelector('.shell__side'); await q.waitForTimeout(1800);
    return [q, c];
  };
  const txt = async (q, sel) => ((await q.textContent(sel)) || '').replace(/\s+/g, ' ').trim();
  {
    const [q, c] = await as('gsp-team', 'applications');
    ok('GSP · Admissions: "GSP Admissions" by the logo', (await q.innerText('.lockup__label')).replace(/\s+/g, ' ').trim() === 'GSP Admissions');
    ok('GSP Team: tiles All, Pending on you (GSP), With RP, With university', (await q.$$eval('.atile__label', (e) => e.map((x) => x.textContent))).join('|') === 'All applications|Pending on you|With RP|With university' && (await q.$$eval('.atile__n', (e) => e.map((x) => x.textContent))).join() === '19,3,4,2'); // 28 Oct: awaiting the acceptance letter is GSP's; 12 Nov: ten enrolled sample applications for commissions
    ok('GSP Team: what’s pending from GSP comes first', (await txt(q, '.arow:first-child .astat__own')) === 'Pending on you');
    ok('GSP Team: the agency’s statuses say With RP', (await txt(q, '.arow:has-text("GSP-24102") .astat__own')) === 'With RP');
    ok('GSP Team: counsellors by name, no "(you)"', !(await txt(q, '.atab')).includes('(you)') && (await txt(q, '.arow:has-text("GSP-24055") .arow__who')) === 'Asha Menon' && !(await q.$$eval('#ap-who option', (o) => o.map((x) => x.textContent))).includes('My students'));
    await q.click('.atile--gsp'); await q.waitForTimeout(300);
    ok('GSP Team: Pending on you shows GSP’s', (await q.$$('.arow')).length === 3);
    await c.close();
  }
  {
    const [q, c] = await as('gsp-team', 'application-offer');
    ok('GSP Team, an application: the corner tag says With RP', (await txt(q, '.ahead__status .who')) === 'With RP');
    ok('GSP Team, an application: the agency’s to-dos are With RP, to see', (await txt(q, '.aneed:not(.aneed--gsp) .aneed__title')).startsWith('With RP: 1 thing to do') && (await txt(q, '.aneed:not(.aneed--gsp) .btn')) === 'See it' && !(await txt(q, '.abody__side .cdl')).includes('(you)'));
    await c.close();
  }
  // Institution Partner (29 Oct): a copy of GSP Team, with its own name by the logo
  {
    const [q, c] = await as('institution-partner', 'applications');
    ok('GSP · Institution: "Institution Team" by the logo, the role button says so', (await q.innerText('.lockup__label')).replace(/\s+/g, ' ').trim() === 'Institution Team' && (await q.innerText('.proto__rolebtn')).includes('GSP · Institution'));
    // QA r3b (N9): Applications is view only for the Institution Team, so GSP's turn reads "With GSP", not "Pending on you"
    ok('Institution Partner: GSP Team’s screens (tiles, With RP; With GSP as it only looks)', (await q.$$eval('.atile__label', (e) => e.map((x) => x.textContent))).join('|') === 'All applications|With GSP|With RP|With university' && (await txt(q, '.arow:has-text("GSP-24102") .astat__own')) === 'With RP');
    await q.click('.arow:has-text("GSP-24102") .arow__open'); await q.waitForTimeout(900);
    // 6 Nov access sheet: GSP · Institution sees applications without Documents or commission, view only (no Change); Activity is Logs
    ok('Institution Partner, an application: Chat, Mail, Submission, Logs; nothing to change', (await q.$$eval('.atabs__tab', (e) => e.map((x) => x.textContent.replace(/\d+/g, '').trim()))).join('|') === 'Chat|Mail|Submission|Logs' && (await q.$('.gstat__change')) === null);
    await q.reload(); await q.waitForSelector('.proto__rolebtn'); await q.waitForTimeout(1500);
    ok('GSP · Institution is remembered after a reload', (await q.innerText('.proto__rolebtn')).includes('GSP · Institution'));
    await q.click('.proto__rolebtn'); await q.click('.proto__role:has-text("GSP · Admissions")'); await q.waitForTimeout(2500);
    ok('back to GSP · Admissions: "GSP Admissions" by the logo', (await q.innerText('.lockup__label')).replace(/\s+/g, ' ').trim() === 'GSP Admissions');
    await q.click('.proto__rolebtn'); await q.waitForTimeout(300);
    await q.click('.proto__split'); await q.waitForSelector('.split__role'); await q.waitForTimeout(2500);
    ok('Side by side stays RP Admin and GSP · Admissions', (await q.$$eval('.split__role', (e) => e.map((x) => x.textContent))).join('|') === 'RP Admin|GSP · Admissions');
    await c.close();
  }
  {
    const [q, c] = await as('rp-admin', 'applications');
    ok('RP Admin unchanged: Partner Portal, Pending on you is the agency’s, "(you)" stays', (await q.innerText('.lockup__label')).replace(/\s+/g, ' ').trim() === 'Partner Portal' && (await q.$$eval('.atile__label', (e) => e.map((x) => x.textContent))).join('|') === 'All applications|Pending on you|With GSP|With university' && (await txt(q, '.atab')).includes('(you)'));
    await c.close();
  }
  ok('no errors', errs.length === 0, errs.join(' | '));
  await b.close();
})();
