// Jovial, 3 Dec: who sees which dashboard. The effective-access function every portal and Admin's person view read,
// the seeded defaults (8 Dec: by role only), tabs inside dashboards, and a scan that no page decides dashboard access by role on its own.
import { createServer } from 'vite';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => (cond ? pass++ : (fail++, console.log('FAIL', name, more)));
try {
  const A = await vite.ssrLoadModule('/src/insights/access.ts');
  const C = await vite.ssrLoadModule('/src/admin/data/config.ts');
  const users = C.sampleUsers();
  const a = A.sampleDashAccess();
  const keys = (e) => A.allowed(e).map((s) => s.key).join(',');
  const lv = (e) => A.DASH_KEYS.map((k) => e[k].level[0]).join('');

  ok('seven sections, in menu order', A.DASH_KEYS.join() === 'overview,admissions,sales,finance,leadership,targets,settings');
  ok('only Targets and Dashboard settings can be edited', A.DASH_SECTIONS.filter((s) => s.editable).map((s) => s.key).join() === 'targets,settings');
  ok('the setting holds every GSP role and no partner role', A.dashRoles().length === 9 && Object.keys(a.roles).length === 9 && !Object.keys(a.roles).some((r) => /RP Admin|Master Partner|Counsellor|Branch/.test(r)));

  // the seeded defaults
  ok('GSP · Admin: everything, Targets and settings with Edit', lv(A.effectiveAccess(a, 'GSP · Admin')) === 'vvvvvee');
  ok('GSP · View Only: everything, view only', lv(A.effectiveAccess(a, 'GSP · View Only')) === 'vvvvvvv');
  ok('GSP · Finance: Overview and Finance', keys(A.effectiveAccess(a, 'GSP · Finance')) === 'overview,finance');
  ok('GSP · Admissions: Overview and Admissions', keys(A.effectiveAccess(a, 'GSP · Admissions')) === 'overview,admissions');
  ok('GSP · Global Ops: Overview and Admissions', keys(A.effectiveAccess(a, 'GSP · Global Ops')) === 'overview,admissions');
  ok('GSP · Recruitment: Overview, Sales, Targets to look at', keys(A.effectiveAccess(a, 'GSP · Recruitment')) === 'overview,sales,targets' && A.effectiveAccess(a, 'GSP · Recruitment').targets.level === 'view');
  // 8 Dec (roles sheet, Q12): Institution and RP Ops look at the Overview; Institution Ops has none
  for (const r of ['GSP · Institution', 'GSP · RP Ops']) ok(`${r}: Overview`, keys(A.effectiveAccess(a, r)) === 'overview');
  ok('GSP · Institution Ops: none', keys(A.effectiveAccess(a, 'GSP · Institution Ops')) === '');
  ok('a partner role has none', keys(A.effectiveAccess(a, 'RP Admin')) === '');

  // Jovial, 8 Dec: by role only, no person's own access
  ok('no person-level access in the setting or the module', !('users' in a) && !A.setOwn);
  const ramish = users.find((u) => u.name === 'Ramish');
  ok('Ramish sees what his role sees (his own Sales went with by-person access)', keys(A.effectiveAccess(a, ramish.role)) === 'overview,admissions');
  // the full role ignores its row and any person's own setting
  const e = { ...a, roles: { ...a.roles, 'GSP · Admin': {} } };
  ok('GSP · Admin always has everything', lv(A.effectiveAccess(e, 'GSP · Admin')) === 'vvvvvee');
  // a role change reaches everyone with it
  const f = { ...a, roles: { ...a.roles, 'GSP · Finance': { ...a.roles['GSP · Finance'], targets: 'edit' } } };
  ok('a role change reaches its people', A.effectiveAccess(f, 'GSP · Finance').targets.level === 'edit');
  ok('grantText reads a grant', A.grantText({ sales: 'view', targets: 'none' }) === 'Sales: View; Targets: No Access');

  // 8 Dec: tabs inside each dashboard, by role
  const tk = (k, x = a, r = 'GSP · Admissions') => A.tabsFor(x, r, k).map(([t]) => t).join(',');
  ok('four dashboards have tabs, each read from the registry', A.TABBED.join() === 'admissions,sales,finance,leadership');
  ok('seeded: every tab shown (as before 8 Dec)', JSON.stringify(a.hiddenTabs) === '{}' && tk('admissions') === A.tabList('admissions').map(([t]) => t).join());
  const h = { ...a, hiddenTabs: { 'GSP · Admissions': { admissions: ['reports', 'visa'] }, 'GSP · Admin': { leadership: ['pack'] } } };
  ok('a hidden tab leaves the role’s dashboard, order kept', tk('admissions', h) === 'tracker,pipeline,pre,post,offers,docs,interview');
  ok('people with the role follow it (no person-level tabs)', tk('admissions', h, 'GSP · Admissions') === tk('admissions', h));
  ok('the full role sees every tab, whatever is set', tk('leadership', h, 'GSP · Admin') === 'pack,targets,country,ip');
  const all = { ...a, hiddenTabs: { 'GSP · Finance': { finance: ['ip', 'rp'] } } };
  ok('a role keeps at least one tab', tk('finance', all, 'GSP · Finance') === 'ip,rp');
  const dashFiles = ['Admissions', 'Sales', 'Finance', 'Leadership'].map((f) => readFileSync(`src/insights/${f}.tsx`, 'utf8'));
  ok('no dashboard keeps a tab list of its own', dashFiles.every((t) => !/const TABS|<Tabs[^>]*items=\{\[\[/.test(t) && /tabList\(/.test(t)));

  // the configuration store holds the setting, and Admin's change reaches every reader
  const S = await vite.ssrLoadModule('/src/admin/data/cfg.ts');
  ok('the configuration store seeds the dashboard access', S.cfgState().dashAccess.full === 'GSP · Admin');
  S.setCfg((x) => ({ ...x, dashAccess: { ...x.dashAccess, roles: { ...x.dashAccess.roles, 'GSP · Institution Ops': { overview: 'view' } } } }));
  ok('a saved change is what every portal reads next', keys(A.effectiveAccess(S.cfgState().dashAccess, 'GSP · Institution Ops')) === 'overview');
  S.resetCfg();

  // nothing hard-coded: no page or portal decides dashboard access by itself
  const files = [];
  const walk = (d) => readdirSync(d).forEach((f) => { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) && files.push(p); });
  walk('src');
  const offenders = files.filter((p) => !/insights\/access\.ts$/.test(p)).filter((p) => {
    const t = readFileSync(p, 'utf8');
    // a level written next to a section key outside the setting's seed (e.g. `{ overview: 'view' }`)
    return /\b(overview|admissions|sales|finance|leadership|targets|settings)\s*:\s*'(view|edit|none)'/.test(t);
  });
  ok('no component writes dashboard levels of its own', !offenders.length, offenders.join(', '));
  const portals = files.filter((p) => /portal\/Portal\.tsx$/.test(p) && readFileSync(p, 'utf8').includes('<Dashboards'));
  ok('every portal with Dashboards reads its menu item from the setting', portals.length === 8 && portals.every((p) => /useDashMenu|useDashAccess/.test(readFileSync(p, 'utf8'))), portals.join(', '));
} finally {
  await vite.close();
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
