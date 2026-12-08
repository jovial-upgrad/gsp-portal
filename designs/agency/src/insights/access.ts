/**
 * Who sees which dashboard (Jovial, 3 Dec): "dashboards need a role and user level configuration … Overview,
 * Admissions, Sales, Finance, Leadership, Targets, Dashboard settings. This visibility should be admin configurable."
 *
 * One setting, kept with Admin's configuration (Admin › User Roles › Permission Roles › Dashboards):
 * - **by role**: for each GSP role, each section's level (No access, View; Targets and Dashboard settings also Edit);
 * - **tabs**: inside Admissions, Sales, Finance and Leadership, which tabs each role sees (8 Dec);
 * - **full**: the role that has every section with Edit and can't be changed (GSP · Admin, as on Permission Roles).
 *
 * Jovial, 8 Dec: by role only. There is no person-level access (it was here from 3 Dec): everyone sees what their role
 * sees. Every portal reads it through `effectiveAccess`, so a change in Admin shows in every role at once. Nothing about a role is written in a page: a role with no section has no Dashboards.
 */
import type { IconName } from '../components/Icon';
import { ROLES as PROTO_ROLES, type Role } from '../proto/roles';
import { CONFIRM_DOC } from '../data/applications';

/** The dashboard sections, in menu order. `editable`: the section has something to change, so it can be View or Edit. */
export const DASH_SECTIONS = [
  { key: 'overview', label: 'Overview', icon: 'chart', editable: false },
  { key: 'admissions', label: 'Admissions', icon: 'doc', editable: false },
  { key: 'sales', label: 'Sales', icon: 'partner', editable: false },
  { key: 'finance', label: 'Finance', icon: 'wallet', editable: false },
  { key: 'leadership', label: 'Leadership', icon: 'briefcase', editable: false },
  { key: 'targets', label: 'Targets', icon: 'award', editable: true },
  { key: 'settings', label: 'Dashboard settings', icon: 'sliders', editable: true },
] as const satisfies readonly { key: string; label: string; icon: IconName; editable: boolean }[];
export type DashKey = (typeof DASH_SECTIONS)[number]['key'];
export type DashSection = (typeof DASH_SECTIONS)[number];
export const DASH_KEYS: DashKey[] = DASH_SECTIONS.map((s) => s.key);
export const sectionOf = (k: DashKey): DashSection => DASH_SECTIONS.find((s) => s.key === k)!;

/**
 * Jovial, 8 Dec: the tabs inside each dashboard, in their order, so Admin can choose which a role sees. The dashboards
 * read their tabs from here; a dashboard not listed has no tabs.
 */
export const DASH_TABS = {
  admissions: [
    ['tracker', 'University tracker'],
    ['pipeline', 'Pipeline & ageing'],
    ['pre', 'Pre-submission'],
    ['post', 'Post-submission'],
    ['offers', 'Offers'],
    ['docs', CONFIRM_DOC],
    ['visa', 'Deposit → visa'],
    ['interview', 'Interview tracker'],
    ['reports', 'Reports'],
  ],
  sales: [
    ['tracker', 'Sales tracker'],
    ['rps', 'RP tracker'],
    ['earn', 'Potential to earn'],
    ['conv', 'Conversions'],
    ['gen', 'App generation'],
    ['rpview', 'An RP’s view'],
  ],
  finance: [
    ['ip', 'IP analysis'],
    ['rp', 'RP analysis'],
  ],
  leadership: [
    ['pack', 'Leadership pack'],
    ['targets', 'Targets by level'],
    ['country', 'Country report'],
    ['ip', 'IP team'],
  ],
} as const satisfies Partial<Record<string, readonly (readonly [string, string])[]>>;
export type TabbedKey = keyof typeof DASH_TABS;
export type TabOf<K extends TabbedKey> = (typeof DASH_TABS)[K][number][0];
export const TABBED: TabbedKey[] = Object.keys(DASH_TABS) as TabbedKey[];
export const tabList = <K extends TabbedKey>(k: K) => DASH_TABS[k] as unknown as [TabOf<K>, string][];

export type DashLevel = 'none' | 'view' | 'edit';
/** How each level reads (the words Permission Roles uses). */
export const DASH_LEVELS: [DashLevel, string][] = [
  ['none', 'No Access'],
  ['view', 'View'],
  ['edit', 'View and Edit'],
];
export const levelName = (l: DashLevel) => DASH_LEVELS.find(([k]) => k === l)![1];
/** The levels a section can have: View and Edit only where there's something to change. */
export const levelsFor = (k: DashKey): DashLevel[] => (sectionOf(k).editable ? ['none', 'view', 'edit'] : ['none', 'view']);
/** The most a section allows. */
export const topOf = (k: DashKey): DashLevel => (sectionOf(k).editable ? 'edit' : 'view');
/** A level the section allows (an Edit on a section with nothing to change is a View). */
export const clamp = (k: DashKey, l: DashLevel | undefined): DashLevel => (!l || l === 'none' ? 'none' : l === 'edit' && !sectionOf(k).editable ? 'view' : l);

/** A role's or a person's levels; a section left out is No access. */
export type DashGrant = Partial<Record<DashKey, DashLevel>>;
export type DashAccess = {
  /** The role that has everything, with Edit, and can't be changed (by its name, as people's roles are kept). */
  full: string;
  /** Each GSP role's levels, by the role's name. */
  roles: Record<string, DashGrant>;
  /** Jovial, 8 Dec: each role's hidden tabs, by dashboard (a tab not listed is shown). People follow their role. */
  hiddenTabs?: Record<string, Partial<Record<TabbedKey, string[]>>>;
};

const labelOf = (k: Role) => PROTO_ROLES.find((r) => r.key === k)!.label;
/** The roles dashboards can be given to: GSP's own (not the partners'), in Permission Roles' order (`order`), any
 *  other GSP role after them. */
export const dashRoles = (order: string[] = []): string[] => {
  const gsp = PROTO_ROLES.filter((r) => r.org === 'gsp').map((r) => r.label);
  return [...order.filter((r) => gsp.includes(r)), ...gsp.filter((r) => !order.includes(r))];
};
/** The role key for a role's name (a portal knows its key; people's records keep the name). */
export const roleName = (k: Role) => labelOf(k);

const all = (top: boolean): DashGrant => Object.fromEntries(DASH_KEYS.map((k) => [k, top ? topOf(k) : 'view']));
/**
 * The seeded setting (Jovial, 3 Dec, defaults): Admin everything with Edit; View Only (the PM's Leadership column,
 * as on Permission Roles) everything to look at; Finance Overview and Finance; Admissions and Global Ops (the
 * Admissions Head's column) Overview and Admissions; Recruitment Overview, Sales and Targets to look at; Institution
 * and RP Ops the Overview to look at (8 Dec, roles sheet). Institution Ops has none. (8 Dec: no person's own access; it went with by-person access.)
 */
export function sampleDashAccess(): DashAccess {
  const roles: Partial<Record<Role, DashGrant>> = {
    'gsp-admin': all(true),
    'gsp-view': all(false),
    'gsp-finance': { overview: 'view', finance: 'view' },
    'gsp-team': { overview: 'view', admissions: 'view' },
    'gsp-globalops': { overview: 'view', admissions: 'view' },
    'gsp-recruitment': { overview: 'view', sales: 'view', targets: 'view' },
    // Jovial, 8 Dec (roles sheet, Q12): GSP · Institution and RP Ops look at the Overview
    'institution-partner': { overview: 'view' },
    'rp-ops': { overview: 'view' },
  };
  return {
    full: labelOf('gsp-admin'),
    roles: Object.fromEntries(dashRoles().map((r) => [r, { ...(roles[PROTO_ROLES.find((x) => x.label === r)!.key] ?? {}) }])),
    // every tab shown, as before 8 Dec
    hiddenTabs: {},
  };
}

export type Effective = Record<DashKey, { level: DashLevel }>;

/**
 * What a person sees: their role's level for each section (Jovial, 8 Dec: by role only); the full role has everything
 * with Edit, whatever is set. A role that isn't in the setting (a partner's) has nothing.
 */
export function effectiveAccess(a: DashAccess, role: string): Effective {
  const full = role === a.full;
  const r = a.roles[role] ?? {};
  return Object.fromEntries(DASH_KEYS.map((k) => [k, { level: full ? topOf(k) : clamp(k, r[k]) }])) as Effective;
}

/** The sections a person can open, in menu order. */
export const allowed = (e: Effective): DashSection[] => DASH_SECTIONS.filter((s) => e[s.key].level !== 'none');
export const canEdit = (e: Effective, k: DashKey) => e[k].level === 'edit';

/** "Sales: View", "Targets: No Access": a grant in words, for logs. */
export const grantText = (g: DashGrant) =>
  DASH_KEYS.filter((k) => g[k] !== undefined)
    .map((k) => `${sectionOf(k).label}: ${levelName(clamp(k, g[k]))}`)
    .join('; ');

/** The tabs of a dashboard a role sees, in order (the full role every tab). Never none: a role keeps at least one. */
export function tabsFor<K extends TabbedKey>(a: DashAccess, role: string, k: K): [TabOf<K>, string][] {
  const all = tabList(k);
  if (role === a.full) return all;
  const hide = new Set(a.hiddenTabs?.[role]?.[k] ?? []);
  const shown = all.filter(([t]) => !hide.has(t));
  return shown.length ? shown : all;
}
