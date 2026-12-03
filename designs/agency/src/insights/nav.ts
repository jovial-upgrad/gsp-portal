import { useMemo } from 'react';
import type { IconName } from '../components/Icon';
import type { Role } from '../proto/roles';
import { allowed } from './access';
import { useDashAccess } from './Dashboards';

/** The menu item every GSP role gets when its dashboard access opens at least one section (3 Dec). */
export const DASH_ITEM = { key: 'dashboards', label: 'Dashboards', short: 'Dashboards', icon: 'chart' as IconName } as const;

/**
 * A role's menu with Dashboards in it, after the page `after` names, when the signed-in person may open a dashboard;
 * without it otherwise. Read from Admin's dashboard access, so a change there shows in the menu at once.
 */
export function useDashMenu<T extends { key: string }>(nav: T[], after: string, role: Role, email: string, extra: Omit<T, keyof typeof DASH_ITEM>): { nav: T[]; on: boolean } {
  const eff = useDashAccess(role, email);
  const on = allowed(eff).length > 0;
  return useMemo(() => {
    if (!on) return { nav, on };
    const i = nav.findIndex((n) => n.key === after);
    const item = { ...extra, ...DASH_ITEM } as unknown as T;
    return { nav: [...nav.slice(0, i + 1), item, ...nav.slice(i + 1)], on };
  }, [nav, after, on]); // eslint-disable-line react-hooks/exhaustive-deps
}
