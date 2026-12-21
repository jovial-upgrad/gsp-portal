/**
 * Signing in (no passwords, Nesil, 23 Nov; Jovial, 3 Dec: final, R340): the email, then the 6-digit code we email to
 * it. Prototype values are listed in the Prototype panel: the code 000000.
 */
import type { SignInStart } from '../../components/EmailCodeSignIn';
import { HOME_RP } from '../../institution/rps';

export type AuthState = {
  /** The email it opens with: the remembered one, or the one just registered. */
  id: string;
  remember: boolean;
  /** "You're signed out." */
  notice: string | null;
  start: SignInStart;
};

export type Account = { name: string; first: string; email: string; agency: string; role: string; aliases?: string[] };

/** The test account first, then sample people from the PM prototype's agencies. */
const ACCOUNTS: Account[] = [
  { name: 'Nesil Noble', first: 'Nesil', email: 'nesil@upgard.com', aliases: ['nesil@upgrad.com'], agency: HOME_RP, role: 'RP Admin' },
  { name: 'Ananya Rao', first: 'Ananya', email: 'ananya@horizonoverseas.in', agency: HOME_RP, role: 'RP Admin' },
  { name: 'Vikram Desai', first: 'Vikram', email: 'vikram@horizonoverseas.in', agency: `${HOME_RP} · Pune`, role: 'Branch manager' },
  { name: 'Rahul Verma', first: 'Rahul', email: 'rahul@horizonoverseas.in', agency: `${HOME_RP} · Lucknow`, role: 'Counsellor' },
  { name: 'Lan Tran', first: 'Lan', email: 'lan@saigonbridge.vn', agency: 'Saigon Bridge Education', role: 'RP Admin' },
];

export const SAMPLE_ACCOUNT = ACCOUNTS[0];

/** Matches an email, or the part before the @, against each account's email and aliases. */
export function accountFor(id: string): Account | null {
  const v = id.trim().toLowerCase();
  if (!v) return null;
  return ACCOUNTS.find((a) => [a.email, ...(a.aliases ?? [])].some((e) => e === v || e.split('@')[0] === v)) ?? null;
}

export const initialAuth = (id = ''): AuthState => ({ id, remember: true, notice: null, start: 'email' });

const DEMO = SAMPLE_ACCOUNT.email;

/** Named states for review links. */
export const AUTH_PRESETS: Record<string, { label: string; make: () => AuthState }> = {
  signin: { label: 'Sign in: email', make: () => initialAuth() },
  'signin-code': { label: 'Code sent', make: () => ({ ...initialAuth(DEMO), start: 'code' }) },
  'signin-locked': { label: 'Sign-in paused', make: () => ({ ...initialAuth(DEMO), start: 'paused' }) },
};
