import type { Thread } from '../../data/threads';
/**
 * Master Partners (Nesil, 4 Nov, in RP Ops): aggregators that bring several RPs under them. GSP pays the Master
 * Partner for its RPs' applications, on its own commission terms. RP Ops onboards one in person, outside the portal.
 * Jovial, 2 Dec: a Master Partner has a login. It gets one from its record and a user: one type of user only, and the
 * first user is added by the GSP team (RP Ops or GSP · Admin) on the record's Users tab; after that its own users add more
 * from their portal (Jovial, 2 Dec). An RP links to at most one Master Partner;
 * applications created after the link pay the Master Partner, and earlier ones stay as they were. 4 Nov (later): it can
 * cover several countries, states and cities (picked from lists), and has no notes.
 */
import { sampleMpDocs, type RecordDoc } from '../../data/recordDocs';
import type { LogLine, Stamp } from '../../institution/data/records';
import { regionOf } from './data';
import { inviteExpires, inviteSettings, inviteState, sentDaysAgo } from '../../data/invites';
import { dateText } from '../../institution/data/records';

export type MpStatus = 'Active' | 'Inactive';
export const MP_STATUSES: MpStatus[] = ['Active', 'Inactive'];
/** A document RP Ops keeps for it: no checking, verification or agreement signing. */
/** Its Documents (Jovial, 3 Dec): filed by category and sub-category, as an RP's are (src/data/recordDocs.ts). */
export type MpDoc = RecordDoc;
/** Jovial, 2 Dec: one type of Master Partner user. Invited until they set a password and sign in; Deactivated can't sign in. */
export type MpUserStatus = 'Invitation sent' | 'Active' | 'Deactivated';
export type MpUser = {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: MpUserStatus;
  added: Stamp;
  /** When the invite went (again). */
  sent: string;
  /** Jovial, 2 Dec: who deactivated it and when, and the status to go back to on reactivating. */
  off?: Stamp & { was: Exclude<MpUserStatus, 'Deactivated'> };
};
export type MasterPartner = {
  id: string;
  /** MP-…, set by the system. */
  code: string;
  name: string;
  /** Where it works: one country or more, and the states and cities in them (none: the whole country). */
  countries: string[];
  states: string[];
  cities: string[];
  contact: { name: string; email: string; phone: string };
  /** Its BDM at GSP. */
  recruitment: string;
  status: MpStatus;
  /** Its commission terms live in Finance's Setup › Master partner terms (Jovial, 2 Dec), not on this record. */
  docs: MpDoc[];
  /** Who can sign in to its portal (Jovial, 2 Dec). */
  users: MpUser[];
  /** Jovial, 21 Dec (R750): where its commission emails go; none given: its first user's email. Changes live in data/rpCommEmail.ts. */
  commEmail?: string;
  created: Stamp;
  last: Stamp;
  /** Every change after it was added, newest last. */
  log: LogLine[];
  /** GSP's threads (R345); until one is added, the seeded ones (data/threads.ts). */
  threads?: Thread[];
};

/** The sample: the one in the reference, and one in Nepal with an RP under it. */
export function sampleMps(): MasterPartner[] {
  return [
    {
      id: 'mp-1002',
      code: 'MP-1002',
      name: 'South Asia Study Alliance',
      countries: ['India'],
      states: ['Maharashtra'],
      cities: ['Pune'],
      contact: { name: 'Neha Kulkarni', email: 'neha@sasalliance.in', phone: '+91 98220 31877' },
      recruitment: 'Saurabh Chaudhary',
      status: 'Active',
      docs: sampleMpDocs('mp-1002'),
      // Jovial, 17 Dec: its contact has a login too, so the Master Partner role can sign in as either Master Partner
      users: [{ id: 'mpu-2', name: 'Neha Kulkarni', email: 'neha@sasalliance.in', phone: '+91 98220 31877', status: 'Active', added: { by: 'Garima Bhardwaj', at: '2026-10-21T10:30' }, sent: '2026-10-21T10:30' }],
      created: { by: 'Garima Bhardwaj', at: '2026-10-21T10:00' },
      last: { by: 'Garima Bhardwaj', at: '2026-10-21T10:30' },
      log: [{ id: 'mpl-5', at: '2026-10-21T10:30', by: 'Garima Bhardwaj', part: 'users', what: 'Added user Neha Kulkarni (neha@sasalliance.in); invite sent' }],
    },
    {
      id: 'mp-1001',
      code: 'MP-1001',
      name: 'Himalaya Partner Network',
      countries: ['Nepal'],
      states: ['Bagmati Zone', 'Gandaki Zone'],
      cities: ['Kathmandu', 'Pokhara'],
      contact: { name: 'Ramesh KC', email: 'ramesh@himalayapartners.com.np', phone: '+977 98460 55210' },
      recruitment: 'Sujan Shrestha',
      status: 'Active',
      docs: sampleMpDocs('mp-1001'),
      // Jovial, 22 Dec (R895): two invites not taken up yet, one still working and one expired (their sent dates are records)
      users: [
        { id: 'mpu-1', name: 'Ramesh KC', email: 'ramesh@himalayapartners.com.np', phone: '+977 98460 55210', status: 'Active', added: { by: 'Garima Bhardwaj', at: '2026-01-10T15:10' }, sent: '2026-01-10T15:10' },
        { id: 'mpu-3', name: 'Anil Shrestha', email: 'anil@himalayapartners.com.np', phone: '+977 98460 61822', status: 'Invitation sent', added: { by: 'Garima Bhardwaj', at: sentDaysAgo(2) }, sent: sentDaysAgo(2) },
        { id: 'mpu-4', name: 'Puja Gurung', email: 'puja@himalayapartners.com.np', phone: '+977 98460 70391', status: 'Invitation sent', added: { by: 'Garima Bhardwaj', at: sentDaysAgo(12) }, sent: sentDaysAgo(12) },
      ],
      created: { by: 'Garima Bhardwaj', at: '2026-01-08T11:30' },
      last: { by: 'Garima Bhardwaj', at: '2026-01-10T15:05' },
      log: [
        { id: 'mpl-1', at: '2026-01-08T11:42', by: 'Garima Bhardwaj', part: 'documents', what: 'Uploaded Business registration certificate' },
        { id: 'mpl-2', at: '2026-01-08T11:45', by: 'Garima Bhardwaj', part: 'documents', what: 'Uploaded Master Partner agreement, signed in person' },
        { id: 'mpl-3', at: '2026-01-10T15:05', by: 'Garima Bhardwaj', part: 'rps', what: 'Linked Himalayan Study Centre (AG-1019)' },
        { id: 'mpl-4', at: '2026-01-10T15:10', by: 'Garima Bhardwaj', part: 'users', what: 'Added user Ramesh KC (ramesh@himalayapartners.com.np); invite sent' },
      ],
    },
  ];
}

/** Its sales regions, one for each country's (a Master Partner can cover several). */
export const regionsOf = (m: Pick<MasterPartner, 'countries'>) => [...new Set(m.countries.map(regionOf))];

/** The next code: MP- and one more than the highest. */
export const nextCode = (l: MasterPartner[]) => `MP-${Math.max(1000, ...l.map((m) => Number(m.code.slice(3)) || 0)) + 1}`;

/**
 * The invite a new Master Partner user gets (Jovial, 2 Dec): from the user and the record, nothing typed in. Jovial,
 * 22 Dec (R894): it works as an RP's invite: from GSP's no-reply address, the code's digits and the days its link works
 * from the invite settings (data/invites.ts), counted from when it was (last) sent.
 */
export const mpInvite = (m: Pick<MasterPartner, 'name' | 'recruitment'>, u: Pick<MpUser, 'name' | 'email' | 'sent'>, from: string, ownTeam = false) => {
  const S = inviteSettings();
  return {
    from: S.from,
    to: u.email,
    subject: `Your upGrad GSP login for ${m.name}`,
    body: `Hi ${u.name.split(' ')[0]},\n\n${from} at ${ownTeam ? m.name : 'upGrad GSP'} has added you to ${m.name}'s Master Partner portal. Sign in with the link below (your email, then the ${S.codeDigits}-digit code we send to it) to see your RPs and follow your commission.\n\nSign in: (link, works for ${S.validDays} days, until ${dateText(inviteExpires(u.sent))})\n\nYour BDM at GSP is ${m.recruitment}.\n\nupGrad GSP`,
  };
};
/** Jovial, 22 Dec (R894): an invited user's status as read: Invitation sent until its link stops working, then Expired. */
export const userStatusText = (u: Pick<MpUser, 'status' | 'sent'>): string => (u.status === 'Invitation sent' && inviteState(u.sent) === 'Expired' ? 'Expired' : u.status);
/** Jovial, 22 Dec (R894): send an invite again (its days start again) or cancel it (the user goes), each logged. */
export function resendInvite(m: MasterPartner, id: string, by: string, at: string): MasterPartner {
  const u = m.users.find((x) => x.id === id);
  if (!u || u.status !== 'Invitation sent') return m;
  return { ...m, users: m.users.map((x) => (x.id === id ? { ...x, sent: at } : x)), last: { by, at }, log: [...m.log, { id: `mpl-${Date.now()}`, at, by, part: 'users', what: `Sent the invite to ${u.name} (${u.email}) again` }] };
}
export function cancelInvite(m: MasterPartner, id: string, by: string, at: string): MasterPartner {
  const u = m.users.find((x) => x.id === id);
  if (!u || u.status !== 'Invitation sent') return m;
  return { ...m, users: m.users.filter((x) => x.id !== id), last: { by, at }, log: [...m.log, { id: `mpl-${Date.now()}`, at, by, part: 'users', what: `Cancelled the invite to ${u.name} (${u.email})` }] };
}
/**
 * Jovial, 2 Dec: an MP user (from its own portal) or GSP (RP Ops, GSP · Admin) can deactivate another MP user, and
 * reactivate them. Why not, or null when it's allowed: not yourself, and never the last user who can sign in.
 */
export function cantDeactivate(m: Pick<MasterPartner, 'users'>, u: MpUser, me?: string): string | null {
  if (u.status === 'Deactivated') return null;
  if (me && u.email.toLowerCase() === me.toLowerCase()) return 'You can’t deactivate yourself.';
  if (!m.users.some((x) => x.id !== u.id && x.status !== 'Deactivated')) return `${u.name} is the only user who can sign in: add another first.`;
  return null;
}
/** Deactivate or reactivate a user, with a line in the record's log. */
export function setUserOn(m: MasterPartner, id: string, on: boolean, by: string, at: string): MasterPartner {
  const u = m.users.find((x) => x.id === id);
  if (!u || (on ? u.status !== 'Deactivated' : u.status === 'Deactivated')) return m;
  const users = m.users.map((x) => (x.id !== id ? x : on ? { ...x, status: x.off?.was ?? 'Active', off: undefined } : { ...x, status: 'Deactivated' as const, off: { by, at, was: x.status as Exclude<MpUserStatus, 'Deactivated'> } }));
  return { ...m, users, last: { by, at }, log: [...m.log, { id: `mpl-${Date.now()}`, at, by, part: 'users', what: `${on ? 'Reactivated' : 'Deactivated'} user ${u.name} (${u.email})${on ? '' : '; they can’t sign in'}` }] };
}

/** The Master Partner a portal user belongs to, and the user (the first active one signs in to the prototype). */
export const mpOfUser = (l: MasterPartner[], email?: string) => {
  // a deactivated user can't sign in (Jovial, 2 Dec), nor one whose invite has expired (R894)
  const m = l.find((x) => x.users.some((u) => (email ? u.email === email && u.status !== 'Deactivated' && userStatusText(u) !== 'Expired' : u.status === 'Active')));
  return m ? { mp: m, user: m.users.find((u) => (email ? u.email === email : u.status === 'Active'))! } : null;
};

/**
 * Jovial, 17 Dec: who the Master Partner role signs in as (the Role panel's "Sign in as"): the picked Master Partner's
 * first active user; with none picked, the first Master Partner by code that has one.
 */
export const mpSignIn = (l: MasterPartner[], mp = '') => {
  const can = (m: MasterPartner) => m.users.some((u) => u.status === 'Active');
  const m = (mp && l.find((x) => x.id === mp && can(x))) || [...l].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })).find(can);
  return m ? { mp: m, user: m.users.find((u) => u.status === 'Active')! } : null;
};
/** The Master Partners the role can sign in as: those with an active user, by code. */
export const mpLogins = (l: MasterPartner[]) => l.filter((m) => m.users.some((u) => u.status === 'Active')).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
