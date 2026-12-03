/**
 * Who sees which dashboard (Jovial, 3 Dec): "dashboards need a role and user level configuration … Overview,
 * Admissions, Sales, Finance, Leadership, Targets, Dashboard settings. This visibility should be admin configurable."
 *
 * One setting, kept with Admin's configuration (Admin › User Roles › Permission Roles › Dashboards):
 * - **by role**: for each GSP role, each section's level (No access, View; Targets and Dashboard settings also Edit);
 * - **by person**: a person's own level for a section, in place of their role's (to give one more, or take one away);
 * - **full**: the role that has every section with Edit and can't be changed (GSP · Admin, as on Permission Roles).
 *
 * Every portal reads it through `effectiveAccess`, the same function Admin's person view shows, so a change in Admin
 * shows in every role at once. Nothing about a role is written in a page: a role with no section has no Dashboards.
 */
import type { IconName } from '../components/Icon';
import { ROLES as PROTO_ROLES, type Role } from '../proto/roles';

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
  /** A person's own levels, by their user id: only the sections that differ from their role. */
  users: Record<string, DashGrant>;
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
 * Admissions Head's column) Overview and Admissions; Recruitment Overview, Sales and Targets to look at. Institution,
 * Institution Ops and RP Ops have none. One person's own access as a sample: Ramish (Admissions, the Sales tracker's
 * author) also sees Sales.
 */
export function sampleDashAccess(users: { id: string; name: string }[] = []): DashAccess {
  const roles: Partial<Record<Role, DashGrant>> = {
    'gsp-admin': all(true),
    'gsp-view': all(false),
    'gsp-finance': { overview: 'view', finance: 'view' },
    'gsp-team': { overview: 'view', admissions: 'view' },
    'gsp-globalops': { overview: 'view', admissions: 'view' },
    'gsp-recruitment': { overview: 'view', sales: 'view', targets: 'view' },
  };
  const ramish = users.find((u) => u.name === 'Ramish');
  return {
    full: labelOf('gsp-admin'),
    roles: Object.fromEntries(dashRoles().map((r) => [r, { ...(roles[PROTO_ROLES.find((x) => x.label === r)!.key] ?? {}) }])),
    users: ramish ? { [ramish.id]: { sales: 'view' } } : {},
  };
}

/** Where a section's level comes from: the role, or the person's own setting. */
export type Source = 'role' | 'person';
export type Effective = Record<DashKey, { level: DashLevel; from: Source; role: DashLevel }>;

/**
 * What a person sees: their role's level for each section, unless they have their own; the full role has everything
 * with Edit, whatever is set. A role that isn't in the setting (a partner's) has nothing.
 */
export function effectiveAccess(a: DashAccess, role: string, userId?: string): Effective {
  const full = role === a.full;
  const r = a.roles[role] ?? {};
  const own = (!full && userId && a.users[userId]) || {};
  return Object.fromEntries(
    DASH_KEYS.map((k) => {
      const byRole = full ? topOf(k) : clamp(k, r[k]);
      const mine = own[k];
      return [k, mine !== undefined ? { level: clamp(k, mine), from: 'person' as const, role: byRole } : { level: byRole, from: 'role' as const, role: byRole }];
    }),
  ) as Effective;
}

/** The sections a person can open, in menu order. */
export const allowed = (e: Effective): DashSection[] => DASH_SECTIONS.filter((s) => e[s.key].level !== 'none');
export const canEdit = (e: Effective, k: DashKey) => e[k].level === 'edit';

/**
 * A person's own levels after a change: a level equal to their role's isn't kept (they follow the role again), so
 * the setting only holds what differs.
 */
export function setOwn(a: DashAccess, userId: string, role: string, grant: DashGrant): DashAccess {
  const r = a.roles[role] ?? {};
  const kept = Object.fromEntries(DASH_KEYS.flatMap((k) => (grant[k] === undefined || clamp(k, grant[k]) === clamp(k, r[k]) ? [] : [[k, clamp(k, grant[k])]]))) as DashGrant;
  const users = { ...a.users };
  if (Object.keys(kept).length) users[userId] = kept;
  else delete users[userId];
  return { ...a, users };
}

/** "Sales: View", "Targets: No Access": a grant in words, for logs and the people list. */
export const grantText = (g: DashGrant) =>
  DASH_KEYS.filter((k) => g[k] !== undefined)
    .map((k) => `${sectionOf(k).label}: ${levelName(clamp(k, g[k]))}`)
    .join('; ');
