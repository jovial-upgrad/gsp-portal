const { chromium } = require('playwright');
const URL = 'file://' + require('path').resolve(__dirname, '../../' + (process.argv[2]||'dist-artifact') + '/gsp-partner-portal.html');
(async () => { const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
 await p.goto(URL + '#portal-verified'); await p.waitForTimeout(4000);
 console.log(await p.locator('.hkpi').count(), await p.getByRole('heading', { name: 'Needs you now' }).count(), await p.getByRole('heading', { name: 'Start something' }).count(), await p.locator('.hnews').count());
 await b.close(); })();
