import { partnerManagerFor, type Contact } from './partners';
import type { Member, TeamRole } from './students';

/**
 * The roles (RP Admin only, Nesil 29 Oct). An RP Admin sees and manages everything; a Branch Admin, their branch;
 * a Counsellor, only their own students and applications.
 */
export const TEAM_ROLES: TeamRole[] = ['RP Admin', 'Branch Admin', 'Counsellor'];

/** One of the agency's offices. The head office is the one it registered with; it can't be removed. */
export type Branch = { id: string; name: string; country: string; state: string; city: string; main?: boolean };

/** The agency's branches (sample): the head office it registered with, and one more. */
export const sampleBranches = (): Branch[] => [
  { id: 'hq', name: 'Bengaluru head office', country: 'India', state: 'Karnataka', city: 'Bengaluru', main: true },
  { id: 'mumbai', name: 'Mumbai', country: 'India', state: 'Maharashtra', city: 'Mumbai' },
];

/**
 * Who looks after a branch for GSP, set by the system: the partner manager for its city when GSP has one there,
 * otherwise the agency's own (GSP can change it later).
 */
export const branchBdm = (b: Pick<Branch, 'country' | 'city'>, agency: Contact | null): Contact | null =>
  (b.city ? partnerManagerFor(b.country, b.city, '') : null) ?? agency;

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
/** An RP Admin can't be removed while they're the only one. */
export const lastAdmin = (team: Member[], m: Member) => m.role === 'RP Admin' && team.filter((x) => x.role === 'RP Admin').length === 1;

/**
 * Which of the agency's roles may see commissions (the access sheet, 6 Nov: Branch Admin and Counsellor have
 * commission –). The commission statements email must be one of these users (Demo 1, 30 Nov), never a typed address.
 */
export const ROLE_SEES_COMMISSION: Record<TeamRole, boolean> = { 'RP Admin': true, 'Branch Admin': false, Counsellor: false };
export const seesCommission = (role: TeamRole) => ROLE_SEES_COMMISSION[role];
/** The users commission statements can go to: the team's users whose role may see commissions, with an email. */
export const commissionUsers = <M extends { role: TeamRole; email?: string }>(team: M[]) => team.filter((m) => seesCommission(m.role) && !!m.email);

/** The admin role (Demo 1): the agency's admins, at least one always. */
export const ADMIN_ROLE: TeamRole = 'RP Admin';
export const adminsOf = <M extends { role: TeamRole }>(team: M[]) => team.filter((m) => m.role === ADMIN_ROLE);
/** The roles an admin can step down to. */
export const NON_ADMIN_ROLES = TEAM_ROLES.filter((r) => r !== ADMIN_ROLE);
/**
 * Change who the admins are (add more, remove, or hand the role over): `ids` are the admins after the change, at
 * least one; anyone no longer an admin takes `stepDown`. Returns the team and who was added and removed, for the log.
 */
export function setAdmins<M extends { id: string; name: string; role: TeamRole }>(team: M[], ids: string[], stepDown: TeamRole) {
  if (!ids.length) return null;
  const was = new Set(adminsOf(team).map((m) => m.id));
  const added = team.filter((m) => ids.includes(m.id) && !was.has(m.id));
  const removed = team.filter((m) => was.has(m.id) && !ids.includes(m.id));
  const next = team.map((m) => (ids.includes(m.id) ? { ...m, role: ADMIN_ROLE } : was.has(m.id) ? { ...m, role: stepDown } : m));
  return { team: next, added, removed };
}
/** "Admins changed: Divya Shetty added; Asha Menon now Branch Admin", for the log. */
export const adminLogLine = (added: { name: string }[], removed: { name: string }[], stepDown: TeamRole) =>
  `Admins changed: ${[added.length ? `${added.map((m) => m.name).join(', ')} made ${ADMIN_ROLE}` : '', removed.length ? `${removed.map((m) => m.name).join(', ')} now ${stepDown}` : ''].filter(Boolean).join('; ')}`;
