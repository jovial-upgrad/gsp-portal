/**
 * Acting for RPs (Jovial, 14 Dec): a Master Partner works the students and applications of its linked RPs, from the day
 * each RP was linked. The RP portal's Students, Applications and Find courses are used as they are, and read this to
 * know they're working for several RPs: Add a student asks for the RP, its branch and the counsellor; the lists show
 * whose each record is, with an RP filter. Outside the Master Partner portal there is no scope and nothing changes.
 * Everything here comes from the RP records (their branches and team) and the Master Partner record.
 */
import { createContext, useContext, type ReactNode } from 'react';
import type { Member, Student } from '../data/students';
import type { Application } from '../data/applications';
import { HOME_RP } from '../institution/rps';

export type ScopeRp = {
  name: string;
  /** The day it was linked to the Master Partner (yyyy-mm-dd): its students and applications from then on are in scope. */
  since: string;
  branches: { id: string; name: string }[];
  /** Its team, each with their branch (none: the head office). */
  team: (Member & { branch?: string })[];
};
export type PartnerScope = {
  /** The Master Partner's name, for "Added by … (name)" and its chat messages. */
  org: string;
  rps: ScopeRp[];
};

const Ctx = createContext<PartnerScope | null>(null);
export const PartnerScopeProvider = ({ scope, children }: { scope: PartnerScope; children: ReactNode }) => <Ctx.Provider value={scope}>{children}</Ctx.Provider>;
/** The Master Partner's scope, or null in every other portal. */
export const usePartnerScope = () => useContext(Ctx);

/** Jovial, 17 Dec: whose a record is; a record with no RP is the home agency's (Horizon Overseas), as everywhere else (institution/rps.ts). */
export const rpOfRec = (x: { rp?: string }) => x.rp ?? HOME_RP;
const dayOf = (t: number | string | undefined) => (typeof t === 'number' ? new Date(t).toISOString().slice(0, 10) : (t ?? '').slice(0, 10));
/** Is a student one of the scope's (its RP is linked, and it was added on or after the link)? */
export const studentInScope = (sc: PartnerScope, s: Pick<Student, 'rp' | 'added'>) => {
  const r = sc.rps.find((x) => x.name === rpOfRec(s));
  return !!r && dayOf(s.added as never) >= r.since;
};
/** Is an application one of the scope's (its RP is linked, created on or after the link)? */
export const appInScope = (sc: PartnerScope, a: Pick<Application, 'rp' | 'created'>) => {
  const r = sc.rps.find((x) => x.name === rpOfRec(a));
  return !!r && dayOf(a.created as never) >= r.since;
};
/** The team members a student can have as counsellor: the team of the RP's branch. */
export const counsellorsOf = (sc: PartnerScope, rp: string, branch: string) => {
  const r = sc.rps.find((x) => x.name === rp);
  if (!r) return [];
  const head = r.branches[0]?.id;
  return r.team.filter((m) => (m.branch ?? head) === branch);
};
/** Jovial, 21 Dec: the branch a student is with, by name (none: the RP's first branch, its head office). */
export const branchNameOf = (sc: PartnerScope, s: Pick<Student, 'rp' | 'branch'> | undefined) => {
  if (!s) return '';
  const r = sc.rps.find((x) => x.name === rpOfRec(s));
  return (r?.branches.find((b) => b.id === s.branch) ?? r?.branches[0])?.name ?? '';
};
