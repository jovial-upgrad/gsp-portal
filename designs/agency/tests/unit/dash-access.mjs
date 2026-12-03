// Jovial, 3 Dec: who sees which dashboard. The effective-access function every portal and Admin's person view read,
// the seeded defaults, a person's own access, and a scan that no page decides dashboard access by role on its own.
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
  const a = A.sampleDashAccess(users);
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
  for (const r of ['GSP · Institution', 'GSP · Institution Ops', 'GSP · RP Ops']) ok(`${r}: none`, keys(A.effectiveAccess(a, r)) === '');
  ok('a partner role has none', keys(A.effectiveAccess(a, 'RP Admin')) === '');

  // a person's own access
  const ramish = users.find((u) => u.name === 'Ramish');
  const er = A.effectiveAccess(a, ramish.role, ramish.id);
  ok('Ramish (seeded): Sales of his own on top of his role', keys(er) === 'overview,admissions,sales' && er.sales.from === 'person' && er.overview.from === 'role' && er.sales.role === 'none');
  const someone = users.find((u) => u.role === 'GSP · Admissions' && u.id !== ramish.id);
  ok('others with the role follow it', keys(A.effectiveAccess(a, someone.role, someone.id)) === 'overview,admissions');
  // take a section away from one person
  const b = A.setOwn(a, someone.id, someone.role, { admissions: 'none' });
  ok('a person’s own No Access removes a section', keys(A.effectiveAccess(b, someone.role, someone.id)) === 'overview' && A.effectiveAccess(b, someone.role, someone.id).admissions.from === 'person');
  // a level equal to the role's isn't kept
  const c = A.setOwn(b, someone.id, someone.role, { admissions: 'view' });
  ok('setting a person back to their role’s level clears their own access', !c.users[someone.id]);
  // Edit on a section with nothing to change is a View
  const d = A.setOwn(a, someone.id, someone.role, { overview: 'edit', targets: 'edit' });
  const ed = A.effectiveAccess(d, someone.role, someone.id);
  ok('Edit is kept only where there is something to change', ed.overview.level === 'view' && ed.targets.level === 'edit' && !d.users[someone.id].overview);
  // the full role ignores its row and any person's own setting
  const admin = users.find((u) => u.role === 'GSP · Admin');
  const e = A.setOwn({ ...a, roles: { ...a.roles, 'GSP · Admin': {} } }, admin.id, 'GSP · Finance', { overview: 'none' });
  ok('GSP · Admin always has everything', lv(A.effectiveAccess(e, 'GSP · Admin', admin.id)) === 'vvvvvee');
  // a role change reaches everyone with it
  const f = { ...a, roles: { ...a.roles, 'GSP · Finance': { ...a.roles['GSP · Finance'], targets: 'edit' } } };
  ok('a role change reaches its people', A.effectiveAccess(f, 'GSP · Finance', users.find((u) => u.role === 'GSP · Finance').id).targets.level === 'edit');
  ok('grantText reads a grant', A.grantText({ sales: 'view', targets: 'none' }) === 'Sales: View; Targets: No Access');

  // the configuration store holds the setting, and Admin's change reaches every reader
  const S = await vite.ssrLoadModule('/src/admin/data/cfg.ts');
  ok('the configuration store seeds the dashboard access', S.cfgState().dashAccess.full === 'GSP · Admin');
  S.setCfg((x) => ({ ...x, dashAccess: { ...x.dashAccess, roles: { ...x.dashAccess.roles, 'GSP · Institution': { overview: 'view' } } } }));
  ok('a saved change is what every portal reads next', keys(A.effectiveAccess(S.cfgState().dashAccess, 'GSP · Institution')) === 'overview');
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
