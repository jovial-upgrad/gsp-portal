/**
 * The Institution Team's sign-in (29 Oct; email and code, 23 Nov): GSP people a GSP admin gave access to, by their GSP email.
 * There's no registering and no password: they enter their GSP email and the 6-digit code we email them. Prototype
 * values: the code 000000.
 */
import type { SignInStart } from '../../components/EmailCodeSignIn';

/** A GSP person with access to the Institution Team. */
export type Member = { name: string; first: string; email: string; org: string; role: string };

const MEMBERS: Member[] = [
  { name: 'Raj Shamani', first: 'Raj', email: 'raj.shamani@gsp.upgrad.com', org: 'GSP', role: 'Institution' },
  // given access by a GSP admin this week, and yet to sign in
  { name: 'Kavya Menon', first: 'Kavya', email: 'kavya.menon@gsp.upgrad.com', org: 'GSP', role: 'Institution' },
];

/** Who the portal is signed in as. */
export const TEAM_MEMBER = MEMBERS[0];
export const INVITED_MEMBER = MEMBERS[1];

/** Matches the GSP email, or the part before the @. */
export function memberFor(id: string): Member | null {
  const v = id.trim().toLowerCase();
  if (!v) return null;
  return MEMBERS.find((m) => m.email === v || m.email.split('@')[0] === v) ?? null;
}

/** Named states for review links, with RP Admin's names, so the Prototype panel's states open this sign-in in this role. */
export const TEAM_AUTH_PRESETS: Record<string, { label: string; start: SignInStart; email: string }> = {
  signin: { label: 'Sign in: email', start: 'email', email: '' },
  'signin-code': { label: 'Code sent', start: 'code', email: TEAM_MEMBER.email },
  'signin-locked': { label: 'Sign-in paused', start: 'paused', email: TEAM_MEMBER.email },
};
