// RP status changes (Jovial, 8 Dec; R503–R505): Suspend / Reactivate and Reject on RP Ops' record; the RP portal's
// Suspended and Rejected states; Dormant's setting on GSP · Admin; no buttons for a BDM.
//   npm run -s build:artifact && GSP_URL=file://$PWD/dist-artifact/gsp-partner-portal.html node tests/e2e/rp-status.cjs
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
let pass = 0;
const fails = [];
const ok = (m, c) => (c ? (pass++, console.log('PASS ', m)) : (fails.push(m), console.log('FAIL ', m)));
const wait = (p, ms = 500) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (hash, role) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
    const p = await ctx.newPage(); p.setDefaultTimeout(30000);
    p.on('pageerror', (e) => errs.push(`${role} ${hash}: ${e.message}`));
    await p.goto(URL + '#' + hash); await wait(p, 2000);
    return { p, ctx };
  };
  const nav = async (p, n) => { await p.locator('.pnav__item, .shell__side nav button', { hasText: new RegExp(`^\\s*${n}\\s*$`) }).first().click(); await wait(p, 900); };
  const openRp = async (p, name) => { await nav(p, 'Recruitment partners'); await p.locator('.irow__open', { hasText: name }).first().click(); await wait(p, 800); };

  /* RP Ops: Suspend, then Reactivate */
  { const { p, ctx } = await open('home', 'rp-ops');
    await openRp(p, 'Horizon Overseas');
    ok('Horizon (Agreement signed): Suspend shown, no Reject', (await p.getByRole('button', { name: /^Suspend/ }).count()) === 1 && (await p.getByRole('button', { name: 'Reject the agency' }).count()) === 0);
    await p.getByRole('button', { name: /^Suspend/ }).click(); await wait(p, 500);
    await p.locator('.sheet').last().getByRole('button', { name: 'Suspend' }).click(); await wait(p, 300);
    ok('Suspend needs a reason', (await p.locator('#ops-why[aria-invalid=true]').count()) === 1);
    await p.fill('#ops-why', 'Two applications under review');
    await p.locator('.sheet').last().getByRole('button', { name: 'Suspend' }).click(); await wait(p, 800);
    const note = await p.locator('.ops-standing__note').innerText().catch(() => '');
    ok('the record says Suspended, who and why', /Suspended by .+: Two applications under review/.test(note));
    ok('Reactivate shown, Suspend gone', (await p.getByRole('button', { name: /^Reactivate/ }).count()) === 1 && (await p.getByRole('button', { name: /^Suspend/ }).count()) === 0);
    await p.getByRole('tab', { name: /Logs/ }).click().catch(() => {}); await wait(p, 500);
    ok('Logs: suspended, and who was notified and emailed', /Suspended by .+: Two applications under review\. Notified and emailed/.test(await p.locator('main').innerText()));
    await p.getByRole('button', { name: /^Reactivate/ }).click(); await wait(p, 400);
    await p.getByRole('button', { name: 'Reactivate', exact: true }).last().click(); await wait(p, 800);
    ok('Reactivate returns it to Agreement signed', (await p.locator('main').innerText()).includes('Agreement signed') && (await p.getByRole('button', { name: /^Suspend/ }).count()) === 1);
    /* Reject: final */
    await openRp(p, 'Dhaka Global Education');
    ok('Dhaka (Verifying): Reject the agency shown, no Suspend', (await p.getByRole('button', { name: 'Reject the agency' }).count()) === 1 && (await p.getByRole('button', { name: /^Suspend/ }).count()) === 0);
    await p.getByRole('button', { name: 'Reject the agency' }).click(); await wait(p, 400);
    await p.fill('#ops-why', 'The trade licence could not be confirmed');
    await p.locator('.sheet').last().getByRole('button', { name: 'Reject the agency' }).click(); await wait(p, 800);
    ok('Rejected: final, no buttons left', /Rejected by .+: The trade licence could not be confirmed\. This is final/.test(await p.locator('.ops-standing__note').innerText()) && (await p.locator('.ops-standing .btn').count()) === 0);
    await ctx.close();
  }

  /* A BDM sees no status buttons */
  { const { p, ctx } = await open('home', 'gsp-recruitment');
    await openRp(p, 'Horizon Overseas');
    ok('GSP · Recruitment (BDM): no Suspend or Reject', (await p.locator('.ops-standing .btn').count()) === 0);
    await ctx.close();
  }

  /* GSP · Admin: the dormant setting */
  { const { p, ctx } = await open('home', 'gsp-admin');
    const field = p.locator('#cfg-dormant');
    // find the setting: Recruitment › BDM Assignment
    await p.locator('.pnav__group', { hasText: 'Recruitment' }).click(); await wait(p, 300);
    await p.locator('.pfly__item', { hasText: /^\s*BDM Assignment\s*$/ }).first().click(); await wait(p, 800);
    ok('GSP · Admin: "An RP goes dormant after (months) with no application", 6', (await field.count()) === 1 && (await field.inputValue()) === '6');
    if (await field.count()) {
      await field.fill('9'); await p.locator('.cfg__inline button', { hasText: 'Save' }).click(); await wait(p, 600);
      ok('saving it is logged in RP activity’s history', /dormant after 9 .*was 6/i.test((await p.locator('.cfg__history').allTextContents()).join(' ')) && (await field.inputValue()) === '9');
    }
    await ctx.close();
  }

  /* RP portal: Suspended */
  { const { p, ctx } = await open('portal-suspended', 'rp-admin');
    const banner = await p.locator('.pstanding').innerText().catch(() => '');
    ok('Suspended: the banner says new applications are paused and names the BDM', /New applications are paused\. Live applications carry on\. Talk to \S+/.test(banner));
    await nav(p, 'Applications');
    ok('the banner is on Applications too', (await p.locator('.pstanding').count()) === 1);
    const add = p.getByRole('button', { name: /^Add (an )?application/ }).first();
    if (await add.count()) { await add.click(); await wait(p, 600); }
    ok('Add an application: paused, no form', (await p.locator('.naw--paused').count()) === 1 && /New applications are paused/.test(await p.locator('.naw--paused').innerText()));
    await p.keyboard.press('Escape'); await wait(p, 400);
    const row = p.locator('main .arow__open').first();
    const before = await p.locator('main').innerText();
    const has = (await row.count()) > 0;
    if (has) { await row.click(); await wait(p, 900); }
    ok('a live application still opens (no paused message)', has && (await p.locator('.naw--paused').count()) === 0 && (await p.locator('main').innerText()) !== before);
    ok('the bell has the suspension', /suspended/i.test(await p.evaluate(() => document.body.innerText)) );
    await ctx.close();
  }

  /* RP portal: Rejected */
  { const { p, ctx } = await open('portal-rejected', 'rp-admin');
    const t = await p.locator('main').innerText();
    ok('Rejected: only the rejection, naming the BDM', /We couldn’t activate this agency/.test(t) && /will call you to explain/.test(t));
    await nav(p, 'Find courses').catch(() => {});
    ok('nothing else opens: Find courses shows the rejection too', /We couldn’t activate this agency/.test(await p.locator('main').innerText()));
    await ctx.close();
  }

  ok('no page errors', errs.length === 0);
  if (errs.length) console.log(errs.join('\n'));
  await b.close();
  console.log(`\n${pass} passed, ${fails.length} failed`);
  process.exit(fails.length ? 1 : 0);
})();
