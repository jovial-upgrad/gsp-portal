import { dateText, nowIso, todayIso } from '../institution/data/records';

/**
 * Invites to sign in (Jovial, 22 Dec, R892–R894): an RP team member's (from the RP Admin's Team or RP Ops) and a Master
 * Partner user's. The invite email comes from GSP's no-reply address and asks for the person's email, then a code of
 * so many digits; its link works for so many days. An invite not taken up in that time expires: it shows Expired, and
 * the RP Admin (or the Master Partner, or RP Ops) can send it again, which starts the days again, or cancel it.
 *
 * Nothing here is a date: an invite keeps when it was sent (a record), and whether it has expired is worked out from
 * that and these settings when it's read. The settings are seeded here and read through `inviteSettings()`; nothing
 * edits them yet (Jovial, 22 Dec: no change to Admin › Emails now).
 */
export type InviteSettings = {
  /** The address invites come from. */
  from: string;
  /** How many digits the sign-in code has. */
  codeDigits: number;
  /** How many days the invite's link works. */
  validDays: number;
};
export const sampleInviteSettings = (): InviteSettings => ({ from: 'no-reply@gsp.upgrad.com', codeDigits: 6, validDays: 7 });
let source: () => InviteSettings = sampleInviteSettings;
export const setInviteSettingsSource = (fn: () => InviteSettings) => {
  source = fn;
};
export const inviteSettings = (): InviteSettings => source();

/** An invite not taken up yet: Invited while its link works, Expired after. */
export type InviteState = 'Invited' | 'Expired';

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
/** The day an invite sent then stops working: the sent day plus the settings' days. */
export const inviteExpires = (sent: string) => addDays(sent, inviteSettings().validDays);
/** Invited or Expired, from when it was sent and today (the prototype's clock). One sent with no date reads as Invited. */
export const inviteState = (sent: string | undefined, today = todayIso()): InviteState => (sent && today >= inviteExpires(sent) ? 'Expired' : 'Invited');
/** "Sent 20 Dec 2026 · expires 27 Dec 2026", or "…· expired 17 Dec 2026". */
export const inviteWhen = (sent: string | undefined, today = todayIso()) => {
  if (!sent) return '';
  const end = inviteExpires(sent);
  return `Sent ${dateText(sent)} · ${today >= end ? 'expired' : 'expires'} ${dateText(end)}`;
};
/** Now, as a sent stamp: the prototype's today (its clock can be moved) at the time of day. */
export const inviteNow = () => `${todayIso()}${nowIso().slice(10)}`;
/** A seeded invite sent so many days before today (sample records only). */
export const sentDaysAgo = (n: number, time = '10:00') => `${addDays(todayIso(), -n)}T${time}`;
