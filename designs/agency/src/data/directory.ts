/**
 * Every person who signs in to the portal, by email (Deepesh, Demo 1, 30 Nov: one email, one account, anywhere).
 * An email that already belongs to any RP's admin or staff user, or to any GSP user, can't sign up or be added again.
 * There's no check on the company's domain: a second RP on the same domain is fine.
 *
 * Read from the stores' records: RP Ops' recruitment partners and their teams (`sampleOps`), and GSP · Admin's users
 * (`sampleUsers`). A form adding someone passes the list it's editing (`also`), so a person added a moment ago counts
 * too, and the person being edited (`except`) doesn't count against themselves.
 */
import { sampleOps } from '../rpops/records/data';
import { sampleUsers } from '../admin/data/config';

export type DirectoryEntry = { email: string; name: string; where: string };

let cache: DirectoryEntry[] | null = null;
/** The accounts the stores hold: each RP's team (its admins first), then GSP's users. */
export function directory(): DirectoryEntry[] {
  if (cache) return cache;
  const rps = sampleOps().flatMap((r) => [
    { email: r.contact.email, name: r.contact.name, where: r.name },
    ...r.team.map((m) => ({ email: m.email, name: m.name, where: r.name })),
  ]);
  const gsp = sampleUsers().map((u) => ({ email: u.email, name: u.name, where: 'GSP' }));
  cache = [...rps, ...gsp].map((e) => ({ ...e, email: e.email.trim().toLowerCase() }));
  return cache;
}

const norm = (e: string) => e.trim().toLowerCase();

/** Whose account an email already is, if anyone's. */
export function emailOwner(email: string, o: { also?: { email?: string }[]; except?: string } = {}): DirectoryEntry | { email: string; name: string; where: string } | undefined {
  const e = norm(email);
  if (!e || (o.except && norm(o.except) === e)) return undefined;
  const fromForm = (o.also ?? []).find((x) => x.email && norm(x.email) === e);
  if (fromForm) return { email: e, name: '', where: 'this team' };
  return directory().find((x) => x.email === e);
}
export const emailInUse = (email: string, o?: { also?: { email?: string }[]; except?: string }) => !!emailOwner(email, o);

/** The inline message a form shows for an email already in use (Demo 1: say so where it's typed). */
export const EMAIL_TAKEN = 'This email already has a GSP account. Use another email.';
