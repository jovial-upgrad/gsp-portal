// RP Admin › Earnings, redesigned (Deepesh, 10 Nov; built 11 Nov): quarters, the chart (month and quarter), Your
// terms, still to come with about what it earns per university, student cards that narrow the lines, filters; and the
// Prototype panel's Earnings as for the three walkthrough RPs. Desktop and phone; no page errors, nothing off the page.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  for (const width of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width, height: 1000 } });
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.setItem('gsp-proto-role', 'rp-admin'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + '#home'); await wait(1500);
    await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'Commission'); x && x.click(); }); await wait(1000);
    // three tabs (12 Nov): Overview, Invoices to send, Commission lines
    const tabs = (await p.locator('main [role=tab]:not(.akeys__tabs *)').allInnerTexts()).map((x) => x.replace(/\s*\d+\s*$/, '').trim());
    ok(tabs.join('|') === 'Overview|Invoices to send|Commission lines', `${width}px: tabs ${tabs.join('|')}`);
    const tab = (n) => p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: new RegExp('^' + n) }).first();
    await tab('Overview').click(); await wait(400);
    const t = await p.locator('main').innerText();
    for (const k of ['Last quarter', 'This quarter', 'Next quarter', 'Your terms', 'Month by month']) ok(t.includes(k), `${width}px: Overview: ${k}`);
    // Jovial, 13 Nov: what the RP's next enrolments unlock, from its agreement's bands
    ok(/\d+ more enrolments? to reach \d+%|top band/.test(t) && (await p.locator('.clt-bands li').count()) > 1, `${width}px: Overview: how many more enrolments reach the next band`);
    // Jovial, 13 Nov: no Coming to you (Still to come) section on the Overview
    ok(!t.includes('Coming to you') && !t.includes('Still to come'), `${width}px: no Coming to you section`);
    ok(!/GSP’s [A-Z]{3} /.test(t) && !t.includes('How it’s worked out'), `${width}px: no GSP amount or working`);
    await p.getByRole('button', { name: 'Quarter', exact: true }).click(); await wait(300);
    ok((await p.locator('main').innerText()).includes('Quarter by quarter') && (await p.locator('.ern-chart__col').count()) === 6, `${width}px: quarter by quarter, 6 bars`);
    await tab('Invoices to send').click(); await wait(300);
    ok((await p.locator('main').innerText()).includes('Download GSP') || (await p.locator('main').innerText()).includes('Nothing to invoice now'), `${width}px: Invoices to send`);
    await tab('Commission lines').click(); await wait(400);
    ok((await p.locator('main').innerText()).includes('Your students'), `${width}px: Commission lines: Your students`);
    const card = p.locator('.ern-card').first();
    const see = card.locator('.ern-card__acts button[aria-pressed]');
    const who = (await card.locator('.ern-card__top .ern-strong').innerText()).trim();
    await see.click(); await wait(300);
    const rows = await p.locator('main table tbody tr').allInnerTexts();
    ok(rows.length > 0 && rows.every((r) => r.includes(who)), `${width}px: a student card narrows the lines to ${who}`);
    // QA round 3 (S15): the RP's own view of its lines
    await see.click(); await wait(300);
    const lead = await p.locator('main .stu__lead').first().innerText();
    const acct = await p.evaluate(() => document.body.innerText);
    ok(/Horizon Overseas/.test(lead) && /Horizon Overseas/.test(acct) && !/GSP test agency/.test(lead + acct), `${width}px Jovial 3 Dec: one agency name, Horizon Overseas, on Earnings and the account (${lead.slice(0, 50)}…)`);
    // Jovial, 3 Dec: the RP never sees a calculation ID; the page is "Commission" (one word for RPs)
    const mainTxt = await p.locator('main').innerText();
    ok(!/Calculation/i.test(mainTxt) && !/\bC-[0-9A-Z]{7}\b/.test(mainTxt), `${width}px 3 Dec: no calculation ID on the RP's Commission page`);
    ok(/^Commission$/.test((await p.locator('main h1').first().innerText()).trim()) && !/Earnings/.test(acct), `${width}px 3 Dec: the page is Commission, and nothing reads Earnings`);
    const all = await p.locator('main table tbody tr').allInnerTexts();
    const today = new Date(new Date().toDateString()).getTime();
    const past = all.filter((r) => { const m = r.match(/About (\d{1,2} \w{3} \d{4})/); return m && new Date(m[1]).getTime() < today; });
    ok(!past.length, `${width}px S15: no "About" date in the past (${past.length})`);
    const waiting = all.filter((r) => /When .+ pays GSP/.test(r));
    ok(waiting.every((r) => /Was expected about/.test(r)), `${width}px S15: an estimate past its date says it waits for the university to pay GSP (${waiting.length})`);
    const est = all.filter((r) => /\tExpected\b/.test(r));
    ok(est.every((r) => /Expected, can change until GSP is paid/.test(r) !== /this amount stands/.test(r)), `${width}px S15: every estimate says what kind it is: it can change, or (GSP paid) it stands (${est.length})`);
    // QA r3b (N1): one story from each line's status. A line whose amount stands isn't an Estimate; a line to invoice
    // says so; a past date never reads as one to wait for
    const stands = all.filter((r) => /this amount stands/.test(r));
    ok(stands.length > 0 && stands.every((r) => /\bExpected\b/.test(r) && !/To invoice soon/.test(r)), `${width}px Jovial 3 Dec: a line GSP has been paid for stays Expected (18 Dec: was Estimate), its amount stands (${stands.length})`);
    const toInv = all.filter((r) => /\bInvoice requested\b/.test(r));
    ok(toInv.length > 0 && toInv.every((r) => /Send your invoice/.test(r) && !/pays GSP/.test(r)), `${width}px N1: a line to invoice says Send your invoice (${toInv.length})`);
    const monthIx = (m) => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(m.slice(0, 3));
    const dayOf = (t) => { const m = t.match(/(\d{1,2}) (\w{3,4}) (\d{4})/); return m ? new Date(Number(m[3]), monthIx(m[2]), Number(m[1])).getTime() : null; };
    const pastPlain = all.filter((r) => !/\bPaid\b/.test(r)).filter((r) => { const when = r.split('\t').find((c) => /\d{4}/.test(c) && /About|By |\d{1,2} \w{3} \d{4}/.test(c) && !/Was |asked on/.test(c)); const d = when && dayOf(when); return d && d < today; });
    ok(!pastPlain.length, `${width}px N1: no unpaid line shows a past date as when it’s due (${pastPlain.slice(0, 2).join(' | ')})`);
    const cardTexts = await p.locator('.ern-card').allInnerTexts();
    const ids = Object.fromEntries(all.map((r) => [r.split(/\s/)[0], r]));
    const lyingCards = cardTexts.filter((c) => /pays GSP/.test(c) && all.some((r) => r.includes(c.split('\n')[0]) && /\bInvoice requested\b/.test(r)) && !/send your invoice/.test(c));
    ok(!lyingCards.length && cardTexts.some((c) => /send your invoice now/.test(c)), `${width}px N1: a student with a line to invoice is told to send the invoice, not to wait for the university (${lyingCards.length})`);
    ok(!cardTexts.some((c) => /— of/.test(c)), `${width}px P3: a student with nothing paid yet says so, not "— of"`);
    ok(!(await p.locator('main').innerText()).includes('Horizon-Overseas'), `${width}px N1: no file named after another agency`);
    ok(/only your first year’s course commission, as estimates/.test(await p.locator('main').innerText()), `${width}px S15, R514: the page says the RP sees only its first year’s course commission before GSP asks for an invoice`);
    const years = all.filter((r) => /Year \d+ of the course/.test(r) && /\bExpected\b/.test(r));
    ok(years.length > 0 && years.every((r) => /Year 1 of the course/.test(r)), `${width}px S15: each estimate's study period says its year: all year 1 (${years.length})`);
    if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}-earn-lines-${width}.png`, fullPage: width < 900 });
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(ov <= 1, `${width}px: nothing wider than the page (${ov}px)`);
    if (width < 900) {
      // QA r3b (N6): on a phone the lines are stacked rows, not a table scrolled sideways
      const tw = await p.evaluate(() => { const w = document.querySelector('main .stab-wrap'); const t = w && w.querySelector('table'); return t ? t.scrollWidth - w.clientWidth : 0; });
      const labelled = await p.evaluate(() => { const td = document.querySelector('main tbody td[data-k="Amount"]'); return td ? getComputedStyle(td, '::before').content : ''; });
      ok(tw <= 1 && /Amount/.test(labelled), `${width}px N6: the lines are stacked rows with labels (${tw}px over)`);
    }
    if (width === 1440) {
      for (const [rp, name, k] of [['rp-delhi', 'Capital Career Abroad', /80%/], ['rp-pokhara', 'Himalayan Study Centre', /Pilot agreement 2023/], ['rp-saigon', 'Saigon Bridge Education', /Notice: /]]) {
        await p.locator('.proto__fab').click(); await wait(300);
        await p.selectOption('.proto__panel select[aria-labelledby="proto-earn"]', rp); await wait(300);
        await p.locator('.proto__close').click().catch(() => {}); await wait(500);
        await tab('Overview').click(); await wait(400);
        const x = await p.locator('main').innerText();
        ok(x.includes(name) && k.test(x), `Earnings as ${name}: ${k}`);
      }
    }
    ok(!errs.length, `${width}px: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
