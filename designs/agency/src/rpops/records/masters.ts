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
import type { LogLine, Stamp } from '../../institution/data/records';
import { regionOf, type FileMeta } from './data';

export type MpStatus = 'Active' | 'Inactive';
export const MP_STATUSES: MpStatus[] = ['Active', 'Inactive'];
/** A document RP Ops keeps for it: no checking, verification or agreement signing. */
export type MpDoc = { id: string; name: string; file: FileMeta; by: string; at: number };
/** Jovial, 2 Dec: one type of Master Partner user. Invited until they first sign in; Deactivated can't sign in. */
export type MpUserStatus = 'Invited' | 'Active' | 'Deactivated';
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
  /** Where Finance's statements go. */
  cemail: string;
  /** Its BDM at GSP. */
  recruitment: string;
  status: MpStatus;
  /** Its commission terms live in Finance's Setup › Master partner terms (Jovial, 2 Dec), not on this record. */
  docs: MpDoc[];
  /** Who can sign in to its portal (Jovial, 2 Dec). */
  users: MpUser[];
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
      cemail: 'finance@sasalliance.in',
      recruitment: 'Saurabh Chaudhary',
      status: 'Active',
      docs: [],
      users: [],
      created: { by: 'Garima Bhardwaj', at: '2026-10-21T10:00' },
      last: { by: 'Garima Bhardwaj', at: '2026-10-21T10:00' },
      log: [],
    },
    {
      id: 'mp-1001',
      code: 'MP-1001',
      name: 'Himalaya Partner Network',
      countries: ['Nepal'],
      states: ['Bagmati Zone', 'Gandaki Zone'],
      cities: ['Kathmandu', 'Pokhara'],
      contact: { name: 'Ramesh KC', email: 'ramesh@himalayapartners.com.np', phone: '+977 98460 55210' },
      cemail: 'accounts@himalayapartners.com.np',
      recruitment: 'Sujan Shrestha',
      status: 'Active',
      docs: [
        { id: 'mpd-1', name: 'Business registration certificate', file: { name: 'HPN-business-registration.pdf', size: 612_000 }, by: 'Garima Bhardwaj', at: Date.parse('2026-01-08T11:42:00') },
        { id: 'mpd-2', name: 'Master Partner agreement, signed in person', file: { name: 'HPN-master-partner-agreement-signed.pdf', size: 1_240_000 }, by: 'Garima Bhardwaj', at: Date.parse('2026-01-08T11:45:00') },
      ],
      users: [{ id: 'mpu-1', name: 'Ramesh KC', email: 'ramesh@himalayapartners.com.np', phone: '+977 98460 55210', status: 'Active', added: { by: 'Garima Bhardwaj', at: '2026-01-10T15:10' }, sent: '2026-01-10T15:10' }],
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

/** The invite a new Master Partner user gets (Jovial, 2 Dec): from the user and the record, nothing typed in. */
export const mpInvite = (m: Pick<MasterPartner, 'name' | 'recruitment'>, u: Pick<MpUser, 'name' | 'email'>, from: string, ownTeam = false) => ({
  to: u.email,
  subject: `Your upGrad GSP login for ${m.name}`,
  body: `Hi ${u.name.split(' ')[0]},\n\n${from} at ${ownTeam ? m.name : 'upGrad GSP'} has added you to ${m.name}'s Master Partner portal. Sign in with the link below (your email, then the code we send you) to see your RPs and follow your commission.\n\nSign in: (link, valid for 7 days)\n\nYour BDM at GSP is ${m.recruitment}.\n\nupGrad GSP`,
});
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
  // a deactivated user can't sign in (Jovial, 2 Dec)
  const m = l.find((x) => x.users.some((u) => (email ? u.email === email && u.status !== 'Deactivated' : u.status === 'Active')));
  return m ? { mp: m, user: m.users.find((u) => (email ? u.email === email : u.status === 'Active'))! } : null;
};
