import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useCfg } from '../admin/data/cfg';
import type { Level, Perms } from '../admin/data/config';
import { ROLES, type Role } from './roles';

/**
 * Jovial, 17 Dec (V26–V32, R531): who sees and changes commission, read from Admin › Permission Roles (the source of
 * truth) through this one helper. Each commission area of a GSP page reads its object's level for the signed-in role:
 * No Access leaves it out, View shows it to look at, View and Edit lets the role change it. GSP · Admin has every
 * permission and can't be limited. Partner roles (RP Admin, Master Partner) don't read the grid: their own Commission
 * page is fixed in the product (ROLE_SEES_COMMISSION), so here they read No Access.
 */
export type CommArea =
  /** An application's Key details › Contract details (fees, scholarships, dates). */
  | 'contract'
  /** An application's Commission tab. */
  | 'appCommission'
  /** The Commission lines page. */
  | 'lines'
  /** University, institution partner and master partner records' Commission tabs. */
  | 'uniCommission'
  | 'ipCommission'
  | 'mpCommission'
  /** An RP record's Commission tab (its agreement, own share and notices; R625). */
  | 'rpCommission';
/** The Permission Roles object each area reads (the grid's own rows, admin/data/config.ts). */
export const COMM_OBJECT: Record<CommArea, string> = {
  contract: 'Commission Key details',
  appCommission: 'Commission lines',
  lines: 'Commission lines',
  uniCommission: 'Commission terms',
  ipCommission: 'Commission terms',
  mpCommission: 'Commission terms',
  rpCommission: 'RP commission records',
};
const labelOf = (r: Role) => ROLES.find((x) => x.key === r)?.label ?? r;
const isGsp = (r: Role) => ROLES.find((x) => x.key === r)?.org === 'gsp';
/** A role's level on a commission area, from the grid. */
export function commLevel(perms: Perms, role: Role | null, area: CommArea): Level {
  if (!role || !isGsp(role)) return 'N';
  if (role === 'gsp-admin') return 'E';
  return perms[COMM_OBJECT[area]]?.[labelOf(role)] ?? 'N';
}

/** The signed-in role, for the pages that read Permission Roles (set once, around the role's portal). */
const RoleCtx = createContext<Role | null>(null);
export const RoleProvider = ({ role, children }: { role: Role; children: ReactNode }) => <RoleCtx.Provider value={role}>{children}</RoleCtx.Provider>;
export const useRole = () => useContext(RoleCtx);
export function useCommLevel(area: CommArea): Level {
  const role = useContext(RoleCtx);
  const [cfg] = useCfg();
  return commLevel(cfg.perms, role, area);
}
/** The role sees this commission area (View, or View and Edit). */
export const useCanSee = (area: CommArea) => useCommLevel(area) !== 'N';
/** The role changes this commission area (View and Edit). */
export const useCanEdit = (area: CommArea) => useCommLevel(area) === 'E';

/** The Commission lines menu item, for a GSP role whose grid gives it Commission lines (after `after`). */
export const LINES_ITEM = { key: 'commlines', label: 'Commission lines', short: 'Lines', icon: 'wallet' } as const;
export function useLinesMenu<T extends { key: string }>(nav: T[], after: string): T[] {
  const on = useCanSee('lines');
  return useMemo(() => {
    if (!on || nav.some((n) => n.key === LINES_ITEM.key)) return nav;
    const found = nav.findIndex((n) => n.key === after);
    const i = found < 0 ? nav.length - 1 : found;
    return [...nav.slice(0, i + 1), LINES_ITEM as unknown as T, ...nav.slice(i + 1)];
  }, [nav, after, on]);
}
