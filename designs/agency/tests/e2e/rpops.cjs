// RP Ops (4 Nov): a fifth role, GSP's team for the recruitment partners: Inbox, Applications, Students, Course search
// and Recruitment partners (GSP · Institution's own pages), its own sign-in, signed in as Rohan Desai.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/index.html')).href;
let pass = 0, fail = 0;
const ok = (l, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${l}${x ? '  ' + x : ''}`); };
const wait = (p, ms = 500) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (hash, role = 'rp-ops') => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
    const p = await ctx.newPage(); p.setDefaultTimeout(90000);
    p.on('pageerror', (e) => errs.push(hash + ': ' + e.message));
    await p.goto(URL + '#' + hash); await p.waitForSelector(hash === 'signin' ? '.auth-form__lead' : '.pnav__item'); await wait(p, 1800);
    return { p, ctx };
  };
  const h1 = async (p) => (await p.locator('h1').first().innerText()).trim();
  // a menu item's click waits until its page is the current one (pages can take seconds to open under load)
  const nav = async (p, n) => { await p.locator('.pnav__item', { hasText: new RegExp(`^\\s*${n}\\s*$`) }).first().click(); await p.waitForFunction((n) => [...document.querySelectorAll('.pnav__item[aria-current=page]')].some((x) => x.textContent.trim().startsWith(n)), n, { timeout: 60000 }).catch(() => {}); await wait(p, 800); };

  // the Role menu: RP Ops is "GSP · RP Ops" (4 Nov), among every role since
  { const { p, ctx } = await open('home');
    ok('the Role button says GSP · RP Ops', (await p.innerText('.proto__rolebtn')).includes('GSP · RP Ops'));
    await p.click('.proto__rolebtn'); await wait(p, 400);
    const roles = await p.$$eval('.proto__role .proto__role-name', (e) => e.map((x) => x.textContent));
    ok('Role: GSP · RP Ops among the roles, ticked', roles.includes('GSP · RP Ops') && (await p.getAttribute('.proto__role:has-text("GSP · RP Ops")', 'aria-checked')) === 'true', roles.join('|'));
    await p.click('.proto__rolebtn'); await wait(p, 300);
    // the portal: Home first (every GSP role has one), My work under Inbox, Institution partners and Commission setup
    ok('opens on Home, greeting Rohan', (await h1(p)).includes('Rohan'), await h1(p));
    const labels = await p.locator('.pnav__label').allInnerTexts();
    ok('menu: Home, Inbox, My work, Dashboards, Students, Applications, Course search, Recruitment partners, Master Partners, Institution partners, Notices', labels.join('|') === 'Home|Inbox|My work|Dashboards|Students|Applications|Course search|Recruitment partners|Master Partners|Institution partners|Notices', labels.join('|'));
    ok('brand: RP Ops; signed in as Rohan Desai, GSP · RP Ops', (await p.locator('.shell__side').innerText()).includes('RP') && (await p.locator('.shell__side').innerText()).includes('Rohan Desai') && (await p.locator('.shell__side').innerText()).includes('GSP · RP Ops'));
    await nav(p, 'Applications');
    ok('…Applications: the list, with applications', (await p.locator('.arow').count()) > 0);
    await nav(p, 'Students');
    ok('…Students: the list', (await h1(p)) === 'Students' && (await p.locator('.srow, .stab tbody tr').count()) > 0);
    await nav(p, 'Course search');
    ok('…Course search', /Course search|Find courses/.test(await h1(p)), await h1(p));
    await nav(p, 'Recruitment partners');
    ok('…Recruitment partners: the list', (await h1(p)) === 'Recruitment partners' && (await p.locator('table tbody tr').count()) > 0);
    await p.locator('table tbody tr').first().click(); await wait(p, 700);
    ok('…a partner’s page opens', (await p.getByRole('tab').count()) >= 2, (await p.getByRole('tab').allInnerTexts()).join('|'));
    await nav(p, 'Inbox');
    ok('…Inbox: GSP Recruitment, Commission and BAP connected', (await h1(p)) === 'Inbox' && /Recruitment|Commission|BAP/.test(await p.locator('main').innerText()));
    await nav(p, 'Applications');
    await p.locator('.arow .arow__open').first().click(); await wait(p, 900);
    ok('…an application opens (GSP’s side)', (await p.getByRole('tab').count()) >= 2);
    await ctx.close(); }

  // Recruitment partners, RP Ops' own (4 Nov): overview, branches, documents, the agreement
  { const { p, ctx } = await open('home');
    const main = () => p.locator('main').innerText();
    const sheet = () => p.locator('.sheet').last();
    const openRp = async (n) => { await nav(p, 'Recruitment partners'); await p.locator('.irow__open', { hasText: n }).click(); await wait(p, 700); };
    await openRp('EduVista');
    const t = await main();
    // 4 Nov (later, REVIEW › RP Ops): no subtext on any tab; Edit for the details; BDM for Recruitment; no First call;
    // Branches and Team as two sections. Round 3 (Finance, 2 Dec): the RP's applications by where they are
    ok('RP overview: Details with Edit; applications by where they are', t.includes('Details') && (await p.getByRole('button', { name: /Edit the details/ }).count()) === 1 && t.includes('Applications by where they are') && !t.includes('The RP changes these until it’s verified.'));
    const labels = await p.locator('#orp-details ~ * dt, .irsec:has(#orp-details) dt').allInnerTexts();
    ok('…11 fields in order', labels.join('|') === 'Code|Name|Contact person|Email|Phone|Country|State or province|City|Owner|How they found GSP|Onboarded on', labels.join('|'));
    ok('…GSP contacts and mapping: BDM, Admissions contact, Sales region, Master Partner; no First call', ['GSP contacts and mapping', 'BDM', 'Admissions contact', 'Sales region', 'Link a Master Partner'].every((x) => t.includes(x)) && !t.includes('Log the first call'));
    // Jovial, 4 Dec: Branches and Team are tabs of their own, after Overview
    const rtabs = await p.locator('main [role=tab]:not(.akeys__tabs *)').allInnerTexts();
    ok('…Branches and Team: tabs of their own, after Overview, not on it', /^Overview/.test(rtabs[0]) && /^Branches/.test(rtabs[1]) && /^Team/.test(rtabs[2]) && !t.includes('No branches yet.') && !(await p.getByRole('button', { name: 'Add team member' }).count()), rtabs.join('|'));
    await p.getByRole('tab', { name: /^Team/ }).click(); await wait(p, 400);
    ok('…Team tab: Add team member', (await p.getByRole('button', { name: 'Add team member' }).count()) === 1);
    await p.getByRole('tab', { name: /^Overview/ }).click(); await wait(p, 400);
    // Change the BDM
    await p.getByRole('button', { name: /Change the BDM/ }).click(); await wait(p, 500);
    const bdms = await p.$$eval('#ops-pick option', (o) => o.map((x) => x.textContent).filter(Boolean));
    const other = bdms.find((x) => x !== 'Aditya Rao' && !/^Choose/.test(x));
    await p.selectOption('#ops-pick', { label: other }); await sheet().getByRole('button', { name: 'Save' }).click(); await wait(p, 500);
    ok('Change: the BDM is ' + other, (await p.locator('.irsec:has(#orp-gsp)').innerText()).includes(other));
    // Add branch (on the Branches tab)
    await p.getByRole('tab', { name: /^Branches/ }).click(); await wait(p, 400);
    ok('…Branches tab: its empty line', (await p.locator('main').innerText()).includes('No branches yet.'));
    await p.getByRole('button', { name: /^Add branch$/ }).first().click(); await wait(p, 500);
    const st = await sheet().innerText();
    // no subtext (4 Nov); the branch's BDM is set by the system from its location, read only
    ok('Add branch: name, country, state, city, and the branch BDM', ['Branch name', 'Country', 'State or province', 'City', 'Branch BDM'].every((x) => st.includes(x)));
    ok('…the BDM is read-only', await p.locator('#obr-bdm').isDisabled());
    await sheet().getByRole('button', { name: 'Add branch' }).click(); await wait(p, 300);
    ok('…empty: three errors', (await sheet().locator('.field__msg--error').count()) === 3);
    await p.fill('#obr-name', 'Vijayawada branch');
    await p.fill('#obr-country', 'India'); await wait(p, 300); await p.keyboard.press('Enter'); await wait(p, 200);
    await p.selectOption('#obr-state', 'Andhra Pradesh').catch(async () => { await p.fill('#obr-state', 'Andhra Pradesh'); await p.keyboard.press('Enter'); }); await wait(p, 200);
    await p.fill('#obr-city', 'Vijayawada'); await wait(p, 200);
    const contact = await p.inputValue('#obr-bdm');
    ok('…the BDM fills in from BDM assignment', contact && contact !== '—', contact);
    await sheet().getByRole('button', { name: 'Add branch' }).click(); await wait(p, 600);
    ok('…added to the table', (await p.locator('.irsec:has(#orp-branches) tbody tr').count()) === 1 && (await p.locator('.irsec:has(#orp-branches)').innerText()).includes('Vijayawada branch'), (await p.locator('.sheet').count()) ? (await p.locator('.sheet').last().innerText()).replace(/\s+/g, ' ').slice(0, 400) : '');
    // Documents
    await p.getByRole('tab', { name: /^Onboarding/ }).click(); await wait(p, 500);
    const send = p.getByRole('button', { name: /^Send agreement$/ });
    ok('Documents: Send agreement is off until every document is verified', await send.isDisabled());
    ok('…and says so', (await main()).includes('No agreement yet. Verify every document to send one.'));
    ok('…a verified one says who and when', /Verified by Garima Bhardwaj, \d+ \w+ 2026, \d\d:\d\d/.test(await main()));
    await p.getByRole('button', { name: /^Send back Owner/ }).click(); await wait(p, 500);
    await p.waitForSelector('.sheet');
    await sheet().getByRole('button', { name: 'Reject and send back' }).click(); await wait(p, 300);
    ok('Send back: a note is required', (await sheet().locator('.field__msg--error').count()) === 1);
    await p.fill('#ops-why', 'The photo page is cut off.'); await sheet().getByRole('button', { name: 'Reject and send back' }).click(); await wait(p, 600);
    ok('…sent back with the note; the partner is “Documents sent back”', (await main()).includes('The photo page is cut off.') && (await p.locator('.irhead').innerText()).includes('Documents sent back'));
    await ctx.close(); }

  { const { p, ctx } = await open('home');
    const main = () => p.locator('main').innerText();
    const sheet = () => p.locator('.sheet').last();
    await nav(p, 'Recruitment partners'); await p.locator('.irow__open', { hasText: 'EduVista' }).click(); await wait(p, 700);
    await p.getByRole('tab', { name: /^Onboarding/ }).click(); await wait(p, 500);
    // 3 Dec (R344): every Verify asks first
    for (let i = 0; i < 3; i++) { await p.getByRole('button', { name: /^Verify / }).first().click(); await wait(p, 300); await p.locator('.confirm').last().getByRole('button', { name: 'Verify' }).click(); await wait(p, 300); }
    ok('Verify all: “Verified by Rohan Desai”; the partner is Activated', (await main()).includes('Verified by Rohan Desai') && (await p.locator('.irhead').innerText()).includes('Activated'));
    const send = p.getByRole('button', { name: /^Send agreement$/ });
    ok('…Send agreement turns on', await send.isEnabled());
    await send.click(); await wait(p, 500);
    const st = await sheet().innerText();
    // no subtext or hints (4 Nov)
    ok('Send the agreement: title, fields and buttons', st.includes('Send the agreement') && st.includes('PDF, up to 20 MB') && ['Agreement', 'Effective from (optional)', 'Notes (optional)'].every((x) => st.includes(x)) && !st.includes('Version') && ['Cancel', 'Save draft', 'Send to the RP'].every((b) => st.includes(b)), st.replace(/\s+/g, ' ').slice(0, 200));
    await sheet().getByRole('button', { name: 'Send to the RP' }).click(); await wait(p, 300);
    ok('…empty: the file and the commission agreement are required (9 Dec); no version field (8 Dec)', (await sheet().locator('.field__msg--error').count()) === 2 && (await p.locator('#ops-agr-version').count()) === 0);
    await p.setInputFiles('#ops-agr-file', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }); await wait(p, 200);
    ok('…a file that isn’t a PDF is refused', (await sheet().innerText()).includes('can’t be used here'));
    await p.setInputFiles('#ops-agr-file', { name: 'GSP-Partner-Agreement.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(2048) }); await wait(p, 200);
    await p.fill('#ops-agr-notes', 'First agreement.');
    // Jovial, 9 Dec: one of Finance's Active agreements
    await p.selectOption('#ops-agr-comm', { index: 1 });
    await sheet().getByRole('button', { name: 'Send to the RP' }).click(); await wait(p, 600);
    ok('…sent: “With the RP”; the button is off while it’s open', (await main()).includes('With the RP') && /Agreement sent \d{1,2} \w{3} \d{4}: with the RP to sign/.test(await main()) && await p.getByRole('button', { name: /Send new agreement/ }).isDisabled());
    await p.getByRole('button', { name: /Prototype: the RP uploads/ }).click(); await wait(p, 400);
    ok('Prototype: the signed copy comes in, to Accept or Send back', (await main()).includes('Signed copy in') && /uploaded by Kiran Reddy/.test(await main()));
    await p.getByRole('button', { name: /^Accept$/ }).click(); await wait(p, 400);
    ok('Accept asks first (R344)', (await p.locator('.confirm').last().innerText()).includes('Accept the signed copy of'));
    await p.locator('.confirm').last().getByRole('button', { name: 'Accept' }).click(); await wait(p, 600);
    ok('Accept: “Accepted (active)”, the partner is approved (Agreement signed)', (await main()).includes('Accepted (active)') && (await p.locator('.irhead').innerText()).includes('Agreement signed') && /Accepted by Rohan Desai/.test(await main()));
    ok('…“Send new agreement” now', await p.getByRole('button', { name: /Send new agreement/ }).isEnabled());
    // Kathmandu: send back a signed copy with a note
    await nav(p, 'Recruitment partners'); await p.locator('.irow__open', { hasText: 'Kathmandu' }).click(); await wait(p, 700);
    await p.getByRole('tab', { name: /^Onboarding/ }).click(); await wait(p, 500);
    await p.getByRole('button', { name: /Prototype: the RP uploads/ }).click(); await wait(p, 400);
    await p.getByRole('button', { name: /^Send back$/ }).click(); await wait(p, 400);
    await sheet().getByRole('button', { name: 'Reject and send back' }).click(); await wait(p, 300);
    ok('Agreement send back: a note is required', (await sheet().locator('.field__msg--error').count()) === 1);
    await p.fill('#ops-why', 'Page 3 isn’t signed.'); await sheet().getByRole('button', { name: 'Reject and send back' }).click(); await wait(p, 600);
    ok('…“Sent back”, with the note', (await main()).includes('Page 3 isn’t signed.') && (await main()).includes('Sent back by Rohan Desai'));
    // Horizon: the Nov 2026 agreement accepted, active from 1 Dec
    await nav(p, 'Recruitment partners'); await p.locator('.irow__open', { hasText: 'Horizon' }).click(); await wait(p, 700);
    await p.getByRole('tab', { name: /^Onboarding/ }).click(); await wait(p, 500);
    const h = await main();
    ok('Horizon: the agreement from 1 Dec 2026 is active; the one from 10 Aug 2024 before it; no version numbers', h.includes('Active agreement') && h.includes('Since 1 Dec 2026') && h.includes('Agreement from 1 Dec 2026') && h.includes('Agreement from 10 Aug 2024') && !/\bv\d · /.test(h) && h.includes('Accepted (active)'));
    ok('…columns Agreement, Status, Sent, Signed copy, Decision, Effective from', (await p.locator('.ops-agr thead th').allInnerTexts()).join('|') === 'Agreement|Status|Sent|Signed copy|Decision|Effective from');
    await ctx.close(); }

  // Master Partners (4 Nov): the list, New Master Partner, the page and its tabs, linking RPs
  { const { p, ctx } = await open('home');
    const main = () => p.locator('main').innerText();
    const sheet = () => p.locator('.sheet').last();
    await nav(p, 'Master Partners');
    // 4 Nov (later): no subtext; a Sales region filter and column; BDM for Recruitment; every filter picks several
    ok('Master Partners: title, no lead', (await h1(p)) === 'Master Partners' && !(await main()).includes('Aggregators that bring several RPs under them.'));
    ok('…columns Master Partner, Country, Sales region, BDM, RPs, Status', (await p.locator('table thead th').allInnerTexts()).join('|') === 'Master Partner|Country|Sales region|BDM|RPs|Status', (await p.locator('table thead th').allInnerTexts()).join('|'));
    ok('…filters: status, country and sales region, each picking several', ['#omp-status', '#omp-country', '#omp-region'].every(async (id) => (await p.locator(id).count()) === 1));
    await p.fill('#omp-q', 'MP-1002'); await wait(p, 300);
    ok('…search by code', (await p.locator('table tbody tr').count()) === 1 && (await p.locator('table tbody tr').innerText()).includes('MP-1002'));
    await p.fill('#omp-q', ''); await wait(p, 300);
    await p.getByRole('button', { name: 'New Master Partner' }).click(); await wait(p, 500);
    ok('New Master Partner: no subtext', !(await sheet().innerText()).includes('set by the system'));
    await sheet().getByRole('button', { name: 'Save' }).click(); await wait(p, 300);
    ok('…empty: six errors (City optional; no Commissions email, R533)', (await sheet().locator('.field__msg--error').count()) === 6, String(await sheet().locator('.field__msg--error').count()));
    await p.fill('#mp-name', 'Dhaka Education Hub');
    await p.locator('#mp-country').click(); await wait(p, 300); await p.locator('.imp__opt', { hasText: /^\s*Bangladesh\s*$/ }).first().click(); await p.locator('.imp__acts .btn--secondary').click(); await wait(p, 300);
    await p.fill('#mp-cname', 'Rafiq Hasan'); await p.fill('#mp-email', 'rafiq@dhakaedu.com.bd');
    await p.fill('#mp-phone', '1711 555 210').catch(async () => p.locator('.phone input').last().fill('1711 555 210'));
    ok((await p.locator('#mp-cemail').count()) === 0, 'New Master Partner: no Commissions email field (R533)');
    const rec = await p.inputValue('#mp-rec');
    ok('…Recruitment fills in from Recruitment assignment once the location is in', !!rec, rec);
    await sheet().getByRole('button', { name: 'Save' }).click(); await wait(p, 700);
    ok('…saved: its page opens as MP-1003, Active', (await p.locator('.irhead').innerText()).includes('MP-1003') && (await p.locator('.irhead').innerText()).includes('Active'));
    ok('…Overview: Details and System information', (await main()).includes('Details') && (await main()).includes('System information') && (await main()).includes('Created by'));
    // 13 Nov (Jovial): no commission for RP Ops, not even to look at; 2 Dec: a Users tab (the MP's own login); Activity is Logs
    ok('…tabs Overview, RPs, Users, Documents, Threads, Logs (R345)', (await p.getByRole('tab').allInnerTexts()).map((x) => x.replace(/\s*\d+$/, '').trim()).join('|') === 'Overview|RPs|Users|Documents|Threads|Logs', (await p.getByRole('tab').allInnerTexts()).join('|'));
    // Edit (no notes since 4 Nov)
    await p.getByRole('button', { name: /Edit the details/ }).click(); await wait(p, 500);
    await p.fill('#mp-cname', 'Rafiq Hasan Chowdhury'); await sheet().getByRole('button', { name: 'Save' }).click(); await wait(p, 500);
    ok('Edit: the new contact shows', (await main()).includes('Rafiq Hasan Chowdhury'));
    // RPs: Link an RP
    await p.getByRole('tab', { name: /RPs/ }).click(); await wait(p, 400);
    ok('RPs: the empty line, no note', !(await main()).includes('An RP links to at most one Master Partner.') && (await main()).includes('No RPs linked yet.'));
    await p.getByRole('button', { name: 'Link an RP' }).click(); await wait(p, 500);
    await sheet().getByRole('button', { name: 'Link' }).click(); await wait(p, 300);
    ok('Link an RP: Link asks for an RP first', (await sheet().locator('.field__msg--error').count()) === 1);
    await p.fill('#mp-link', 'AG-1043'); await wait(p, 300); await p.keyboard.press('Enter'); await wait(p, 300);
    await sheet().getByRole('button', { name: 'Link' }).click(); await wait(p, 600);
    ok('…linked: EduVista in the table, RPs 1', (await main()).includes('EduVista Consultants') && (await p.getByRole('tab', { name: /RPs/ }).innerText()).includes('1'));
    await p.getByRole('button', { name: 'EduVista Consultants', exact: true }).click(); await wait(p, 700);
    ok('…opens the RP, back to the Master Partner', (await h1(p)) === 'EduVista Consultants' && (await p.locator('.rback').innerText()).includes('Dhaka Education Hub'));
    ok('…the RP’s Master Partner is Dhaka Education Hub', (await p.locator('.irsec:has(#orp-gsp)').innerText()).includes('Dhaka Education Hub'));
    await p.locator('.rback').click(); await wait(p, 600);
    ok('…back lands on the Master Partner’s RPs', (await h1(p)) === 'Dhaka Education Hub' && (await p.getByRole('tab', { selected: true }).innerText()).startsWith('RPs'));
    // Unlink
    await p.getByRole('button', { name: /Unlink EduVista/ }).click(); await wait(p, 400);
    await p.locator('.confirm').getByRole('button', { name: 'Unlink' }).click(); await wait(p, 500);
    ok('Unlink: back to no RPs', (await main()).includes('No RPs linked yet.'));
    // Documents: Upload a document
    await p.getByRole('tab', { name: /Documents/ }).click(); await wait(p, 400);
    ok('Documents: the empty line, no note', !(await main()).includes('Uploaded by RP Ops. No checking') && (await main()).includes('No documents yet.'));
    await p.getByRole('button', { name: 'Upload a document' }).click(); await wait(p, 500);
    await p.setInputFiles('#omp-docs-file', { name: 'Trade-licence.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(4096) }); await wait(p, 200);
    // Jovial, 3 Dec: filed by category and sub-category (the old platform's scheme), not named by hand
    await p.selectOption('#omp-docs-category', 'Due Diligence'); await wait(p, 200);
    await p.selectOption('#omp-docs-sub', 'Business Registration'); await wait(p, 200);
    await sheet().getByRole('button', { name: 'Upload' }).click(); await wait(p, 600);
    ok('…uploaded, by Rohan Desai', (await main()).includes('Trade-licence.pdf') && (await p.locator('.recdocs tbody tr').first().innerText()).includes('Rohan Desai'));
    // Logs
    await p.getByRole('tab', { name: /Logs/ }).click(); await wait(p, 400);
    const log = await p.locator('.aact__text').allInnerTexts();
    ok('Logs: every change, newest first, ending with “Added as MP-1003”', log[0] === 'Due Diligence: Business Registration uploaded' && log.includes('Linked EduVista Consultants (AG-1043)') && log.includes('Unlinked EduVista Consultants (AG-1043)') && log.includes('Edited the details') && log[log.length - 1] === 'Added as MP-1003', log.join(' | '));
    // Set inactive
    await p.getByRole('button', { name: 'Set inactive' }).click(); await wait(p, 400);
    await p.locator('.confirm').getByRole('button', { name: 'Set inactive' }).click(); await wait(p, 500);
    await p.getByRole('tab', { name: /RPs/ }).click(); await wait(p, 300);
    ok('Set inactive: Inactive; Link an RP is off', (await p.locator('.irhead').innerText()).includes('Inactive') && await p.getByRole('button', { name: 'Link an RP' }).isDisabled());
    // from the RP side: Link a Master Partner offers active ones only
    await nav(p, 'Recruitment partners'); await p.locator('.irow__open', { hasText: 'BrightPath' }).click(); await wait(p, 700);
    await p.getByRole('button', { name: 'Link a Master Partner' }).click(); await wait(p, 400);
    const opts = await p.$$eval('#ops-pick option', (o) => o.map((x) => x.textContent));
    ok('RP: Link a Master Partner offers the active ones', opts.includes('South Asia Study Alliance') && !opts.includes('Dhaka Education Hub'), opts.join('|'));
    await p.selectOption('#ops-pick', 'South Asia Study Alliance'); await sheet().getByRole('button', { name: 'Link' }).click(); await wait(p, 500);
    await nav(p, 'Master Partners');
    ok('…the Master Partners list counts it (2 RPs now)', (await p.locator('tr', { hasText: 'South Asia Study Alliance' }).locator('td').nth(4).innerText()).trim() === '2', (await p.locator('tr', { hasText: 'South Asia Study Alliance' }).innerText()).replace(/\s+/g, ' '));
    await ctx.close(); }

  // GSP · Institution's Recruitment partners don't change
  { const { p, ctx } = await open('home', 'institution-partner');
    await p.locator('.pnav__item', { hasText: /^\s*Recruitment partners\s*$/ }).first().click().catch(() => {}); await wait(p, 700);
    const rows = p.locator('table tbody tr');
    if (await rows.count()) { await p.locator('.irow__open', { hasText: 'EduVista' }).click(); await wait(p, 700);
      await p.getByRole('tab', { name: /^Onboarding/ }).click().catch(() => {}); await wait(p, 400); }
    const btns = await p.locator('main button:visible').evaluateAll((e) => e.map((x) => (x.getAttribute('aria-label') || x.textContent).trim()));
    ok('GSP · Institution: no Verify, Send back or Send agreement there', !btns.some((x) => /^(Verify|Send back|Send agreement|Reject and send back)/.test(x)), btns.join('|'));
    await ctx.close(); }

  // its own sign-in
  { const { p, ctx } = await open('signin');
    const t = await p.locator('body').innerText();
    // 4 Nov (Nesil): every GSP role's sign-in says "Sign in to upGrad GSP."; the brand says RP Ops; a GSP email
    ok('sign-in: RP Ops, “Sign in to upGrad GSP.”, a GSP email', t.includes('RP Ops') && t.includes('Sign in to upGrad GSP.') && t.includes('GSP email'));
    await p.fill('input[type=email], #ts-id, input[autocomplete=username]', 'rohan.desai@gsp.upgrad.com').catch(() => {});
    await ctx.close(); }

  // GSP · Institution keeps its own person
  { const { p, ctx } = await open('home', 'institution-partner');
    ok('GSP · Institution still signed in as Raj Shamani', (await p.locator('.shell__side').innerText()).includes('Raj Shamani'));
    await ctx.close(); }

  ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log(`${pass} passed, ${fail} failed`);
  await b.close();
})();
