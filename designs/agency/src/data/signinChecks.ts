/**
 * Who can't sign in even with the right code (Jovial, 21 Dec, sign-in review Q8): read from the records, never a list
 * here. A GSP user an Admin deactivated (GSP · Admin's users); someone removed from an RP's team (the RP's former
 * members, RP Ops' records). A suspended agency still signs in, view-only (its portal's banner).
 */
import { sampleOps } from '../rpops/records/data';
import { sampleUsers } from '../admin/data/config';

export type Refusal = { title: string; text: string };
const norm = (e: string) => e.trim().toLowerCase();

export function signInRefusal(email: string): Refusal | null {
  const e = norm(email);
  if (!e) return null;
  const gsp = sampleUsers().find((u) => norm(u.email) === e);
  if (gsp?.status === 'Deactivated') return { title: 'Your access has been turned off.', text: 'Ask your GSP admin.' };
  const rp = sampleOps().find((r) => (r.former ?? []).some((m) => norm(m.email) === e) && !r.team.some((m) => norm(m.email) === e));
  if (rp) return { title: `You no longer have access to ${rp.name}.`, text: 'Ask your RP Admin.' };
  return null;
}

/** A GSP person of one role, from GSP · Admin's users (active or invited; a deactivated one is refused above). */
export const gspMemberLookup = (role: string) => (id: string) => {
  const v = norm(id);
  if (!v) return null;
  const u = sampleUsers().find((x) => x.role === role && x.status !== 'Deactivated' && (norm(x.email) === v || norm(x.email).split('@')[0] === v));
  return u ? { name: u.name, first: u.name.split(' ')[0], email: u.email, org: 'GSP', role: role.replace(/^GSP · /, '') } : null;
};
