/**
 * What GSP Admin configures (Nesil, 30 Oct). Taken from the PM prototype's Super Admin › Settings wherever it has
 * them (sales regions, permissions, queues, BDM assignment, application routing, document rules, the download log);
 * the currency exchange, living costs and filters tables aren't in it, so they're built from the figures this
 * prototype already uses (course search's rates, the course dialog's visa figures, course search's filters).
 * Every change is logged (`log`), and Logs shows them with the download log. Sample data.
 */
import { ROLES as PROTO_ROLES } from '../../proto/roles';
import { SALES_REGIONS } from '../../institution/data/announcements';
import { AREAS, LEVELS as PROGRAM_LEVELS, LEVEL_OF, AREA_OF } from '../../data/courses';
import { INR_PER } from '../../screens/courses/search';
import { REGIONS_OF } from '../../institution/records/CountryPicker';
import type { Sharing } from './work';
import type { EndKind } from '../../data/applications';
import { STAGES as JOURNEY_STAGES } from '../../data/stages';

/** `area` is the source: the page a change was made on, or where a download came from. `records`: how many rows a
 *  download had. */
export type LogEntry = { id: string; at: number; who: string; email?: string; area: string; text: string; kind: 'change' | 'download'; role?: string; region?: string; filters?: string; records?: number; format?: string };

/* ---------- sales regions (PM: Settings › Sales regions and Admissions contacts; Nesil, 3 Nov: countries, BDM
   contact and admission queues, all needed; 4 Nov: one admission queue) ---------- */
/** A sales region: its countries, contacts, and the queues its work goes to: `queue` for Admissions, `recruitment` for
 *  RP tasks such as T37 (Jovial, 17 Nov: on the region, like the Admissions queue, not found by the queue's name). */
export type Region = { name: string; contact: string; countries: string[]; bdm: string; queue: string };
/** The regions GSP keeps itself: they can't be edited or deleted here. */
export const FIXED_REGIONS = ['Rest of world', 'Direct', 'Global'];
/** Countries that make up a region, where it isn't the country itself (PM: salesRegionOf). */
export const REGION_COUNTRIES: Record<string, string[]> = {
  'Indonesia, Malaysia and Thailand': ['Indonesia', 'Malaysia', 'Thailand'],
  'Myanmar and Bhutan': ['Myanmar', 'Bhutan'],
  Africa: ['Nigeria', 'Kenya', 'Ghana', 'Egypt', 'South Africa', 'Uganda', 'Ethiopia', 'Tanzania', 'and 46 more'],
  'Latin America and Europe': ['Brazil', 'Colombia', 'Mexico', 'Peru', 'United Kingdom', 'Germany', 'France', 'Spain', 'and 46 more'],
  'Rest of world': ['Every country not in another region'],
  Direct: ['Students who apply to GSP without a recruitment partner'],
  Global: ['Every region: for GSP people who cover them all'],
};
const CONTACT: Record<string, string> = {
  India: 'Ramish', Nepal: 'Supriya', 'Sri Lanka': 'Subbhodya', Bangladesh: 'Kamrun', Pakistan: 'Kamrun', Africa: 'Kamrun',
  'Latin America and Europe': 'Valentina', Vietnam: 'Truc', 'Indonesia, Malaysia and Thailand': 'Truc', 'Myanmar and Bhutan': 'Truc', Philippines: 'Truc',
  'Australia': 'Jo', China: 'Jo',
};
/** Each region's countries, as the country list names them. */
const COUNTRIES_OF: Record<string, string[]> = {
  // Jovial, 21 Dec: the onshore sales region is called Australia (was Australia Onshore, 18 Nov); its country is Australia
  'Australia': ['Australia'],
  'Indonesia, Malaysia and Thailand': ['Indonesia', 'Malaysia', 'Thailand'],
  'Myanmar and Bhutan': ['Myanmar', 'Bhutan'],
  Africa: REGIONS_OF.Africa,
  'Latin America and Europe': [...REGIONS_OF['Latin America'], 'Germany', 'France', 'Spain', 'Italy', 'Netherlands', 'Poland'],
};
export const sampleRegions = (queues: Queue[]): Region[] =>
  SALES_REGIONS.map((name) => ({
    name,
    contact: CONTACT[name] ?? '',
    countries: FIXED_REGIONS.includes(name) ? [] : (COUNTRIES_OF[name] ?? [name]),
    bdm: REGION_BDM[name] ?? '',
    // a region without its own Admissions queue sends its applications to Global Admissions
    queue: FIXED_REGIONS.includes(name) ? '' : ((queues.find((q) => q.name === `${name} Admissions`) ?? queues.find((q) => q.name === 'Global Admissions'))?.id ?? ''),
  }));
/** A region's Recruitment queue (Jovial, 21 Dec: no longer picked on Sales Regions): the top-level Recruitment queue whose
 *  sales region it is (the seeded queues), else Rest of world Recruitment; Direct and Global have none. */
export const recruitmentQueueOf = (region: string, queues: Queue[]): Queue | undefined =>
  ['Direct', 'Global'].includes(region)
    ? undefined
    : (queues.find((q) => q.type === 'Recruitment' && !q.parent && q.region === region) ?? queues.find((q) => q.name === 'Rest of world Recruitment'));
/** The regions a queue or a routing can point to (not Global, which only GSP people cover). */
export const workRegions = (rs: Region[]) => rs.filter((r) => r.name !== 'Global' && r.name !== 'Direct');

/* ---------- GSP users and their roles (Nesil, 30 Oct: Create roles; people from the PM's samples) ---------- */
/** The roles a GSP user can have (Jovial, 21 Dec): GSP's own roles only. RP and Master Partner users are their partner's
 *  team (RP Admin adds them), never Admin's Users. */
export const GSP_ROLES: string[] = PROTO_ROLES.filter((r) => r.org === 'gsp').map((r) => r.label);
export type GspRole = string;
/** The roles the samples were written with (Nesil's first eight, 30 Oct), and the prototype role each is now. */
const WAS: Record<string, string> = { Admin: 'GSP · Admin', Admission: 'GSP · Admissions', 'Admission Ops': 'GSP · Admissions', Recruitment: 'GSP · Recruitment', 'Recruitment Ops': 'GSP · RP Ops', Institution: 'GSP · Institution', 'Institution Ops': 'GSP · Institution Ops', Finance: 'GSP · Finance' };
/** Not invited: added, no link yet; Invitation sent: waiting for them to sign in (14 Dec: tech's names); Active: they've signed in;
 *  Deactivated (Nesil, 3 Nov): can't sign in until they're reactivated. */
export type UserStatus = 'Not invited' | 'Invitation sent' | 'Active' | 'Deactivated';
/** `regions` (Jovial, 19 Nov): the sales regions a person covers, several. */
export type User = { id: string; name: string; email: string; dial: string; phone: string; role: GspRole; title: string; regions: string[]; status: UserStatus; sentAt?: number };
/** A person's sales regions, as one line. */
export const regionsText = (u: Pick<User, 'regions'> | undefined) => (u?.regions ?? []).join(', ');
const DAY = 86_400_000;
let seq = 0;
/** Several people with the same role, title and region, each with a phone number of their own (sample). */
const team = (role: GspRole, title: string, region: string, dial: string, names: string[]) =>
  names.map((name) => {
    const n = String(41000 + ++seq * 137).padStart(5, '0');
    return u(name, role, title, region, dial, dial === '+91' ? `98${n.slice(0, 3)} ${n.slice(1)}` : `${n.slice(0, 3)} ${n.slice(2)} ${n.slice(1, 4)}`);
  });
const u = (name: string, was: string, title: string, region: string, dial: string, phone: string, status: UserStatus = 'Active'): User => ({
  id: `u-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`,
  name,
  email: `${name.toLowerCase().replace(/[^a-z ]/g, '').trim().replace(/\s+/g, '.')}@gsp.upgrad.com`,
  dial,
  phone,
  role: WAS[was] ?? was,
  title,
  regions: region ? [region] : [],
  status,
  sentAt: status === 'Invitation sent' ? Date.now() - 2 * DAY : undefined,
});
export const sampleUsers = (): User[] => [
  u('Ishaan Verma', 'Admin', 'GSP Admin', 'Global', '+91', '98110 20031'),
  u('Megha Malhotra', 'Admission Ops', 'Admissions Head', 'India', '+91', '98110 40552'),
  u('Ramish', 'Admission', 'Admissions Officer', 'India', '+91', '98450 11872'),
  u('Supriya', 'Admission', 'Admissions Officer', 'Nepal', '+977', '980 114 2290'),
  u('Subbhodya', 'Admission', 'Admissions Officer', 'Sri Lanka', '+94', '77 410 2283'),
  u('Kamrun', 'Admission', 'Admissions Officer', 'Bangladesh', '+880', '1711 409 118'),
  u('Valentina', 'Admission', 'Admissions Officer', 'Latin America and Europe', '+44', '7700 900 412'),
  u('Truc', 'Admission', 'Admissions Officer', 'Vietnam', '+84', '90 812 3341'),
  u('Thi Tuyet Hoa Nguyen', 'Admission', 'Admissions Officer', 'Vietnam', '+84', '90 812 7710', 'Invitation sent'),
  u('Jo', 'Admission', 'Admissions Officer', 'Australia', '+61', '412 300 118'),
  u('Meera Pillai', 'Admission Ops', 'Admission Ops Lead', 'Global', '+91', '98450 30021'),
  u('Freddy Forrest', 'Admission', 'Admissions Officer', 'India', '+91', '98450 11930'),
  ...team('Admission Ops', 'Global Ops', 'Global', '+91', ['Karan Malhotra']),
  // Jovial, 3 Dec: Neha signs in as GSP · Global Ops, so her record says so (she stays in Global Admissions' queue)
  ...team('GSP · Global Ops', 'Global Ops', 'Global', '+91', ['Neha Kulkarni']),
  ...team('Admission Ops', 'Global Ops', 'Global', '+91', ['Ishita Rao', 'Vikram Shetty']),
  // Jovial, 3 Dec: the View Only sign-in has a record of its own, so Admin can give her dashboard access
  u('Tanvi Kapoor', 'GSP · View Only', 'Leadership (view only)', 'Global', '+91', '98110 52260'),
  u('Saurabh', 'Recruitment', 'Recruitment Head', 'India', '+91', '98110 77201'),
  u('Nadia', 'Recruitment', 'BDM', 'India', '+91', '98950 22018'),
  u('Harsh', 'Recruitment', 'BDM', 'India', '+91', '98110 41870'),
  u('Aditya Rao', 'Recruitment', 'BDM', 'India', '+91', '98110 40217'),
  // 18 Nov (Jovial): India's regional managers and their BDMs (the India sales tracker's RM / BDM split)
  ...team('Recruitment', 'Regional Manager', 'India', '+91', ['Ramandeep Kaur', 'Moufiz Parmar']),
  ...team('Recruitment', 'BDM', 'India', '+91', ['Riya Shah', 'Balkaran Singh', 'Gaurav Hans', 'Anish Sharma', 'Mohd Sohail', 'Khushal Doriya', 'Rehan A', 'Saikat Bhowmik', 'Mayank Kansal']),
  u('Sania', 'Recruitment', 'BDM', 'Bangladesh', '+880', '1711 409 552'),
  u('Faisal', 'Recruitment', 'BDM', 'Africa', '+880', '1711 420 019'),
  u('Tina', 'Recruitment', 'BDM', 'Vietnam', '+84', '90 812 0042'),
  u('Arielle', 'Recruitment', 'BDM', 'Philippines', '+63', '917 300 2281'),
  u('Camilo', 'Recruitment', 'BDM', 'Latin America and Europe', '+44', '7700 900 177'),
  u('Kanchani', 'Recruitment', 'BDM', 'Sri Lanka', '+94', '77 410 9921', 'Not invited'),
  u('Anil Shrestha', 'Recruitment', 'BDM', 'Nepal', '+977', '980 114 2271'),
  u('Judy', 'Recruitment', 'BDM', 'Australia', '+61', '412 300 771'),
  u('Leena Thomas', 'Recruitment Ops', 'Partner Verification Lead', 'Global', '+91', '98450 66120'),
  u('Lalaine Dizon', 'Institution', 'Relationship Manager', 'Global', '+63', '917 300 4410'),
  u('Namita Nath', 'Institution', 'Relationship Manager', 'Global', '+91', '98110 55093'),
  u('Raj Shamani', 'Institution', 'Relationship Manager', 'Global', '+91', '98110 70014'),
  u('Kavya Menon', 'Institution', 'Relationship Manager', 'Global', '+91', '98450 88110', 'Invitation sent'),
  u('Rohit Bansal', 'Admission', 'Admissions Officer', 'India', '+91', '98450 72093', 'Deactivated'),
  u('Riya Sen', 'Institution Ops', 'Course Data Analyst', 'Global', '+91', '98110 31188'),
  u('Arjun Mehta', 'Institution Ops', 'Course Data Analyst', 'Global', '+91', '98450 41022'),
  u('Lav Likhi', 'Finance', 'Commissions Manager', 'Global', '+91', '98110 60075'),
  // 5 Nov (Nesil's Queues reference): the people in each queue
  ...team('Admission', 'Admissions Officer', 'India', '+91', ['Alfiya Khan', 'Anand Mishra', 'Prachi Pilani', 'Sakshi Shashi', 'Prachi Sharma', 'Piyush Varshney']),
  ...team('Admission', 'Admissions Officer', 'Bangladesh', '+880', ['Humyra Rahman', 'Shabnaj Islam', 'Jannati Nusrat', 'Raihana Kabir Nishi', 'Nigara Rahman', 'Mahfuza Akter']),
  ...team('Admission', 'Admissions Officer', 'Nepal', '+977', ['Swornim Prajapati', 'Alisha Kapali', 'Niruta Dahal', 'Ashmita Shrestha', 'Lalita Baade']),
  ...team('Admission', 'Admissions Officer', 'Sri Lanka', '+94', ['Dasuni De Silva', 'Shevini Fernando', 'Rashmi Arora']),
  ...team('Admission', 'Admissions Officer', 'Vietnam', '+84', ['Le Minh Ngoc Nguyen', 'Nhung Thi Tuyet Dinh', 'Chi Dao', 'Hieu Ngan Do', 'Ngoc Mai']),
  ...team('Admission', 'Admissions Lead', 'Pakistan', '+92', ['Sabrina Hyder']),
  ...team('Admission', 'Admissions Officer', 'Pakistan', '+92', ['Dur E Kashaf Awan']),
  ...team('Admission', 'Admissions Lead', 'Australia', '+61', ['Caixia Qiu']),
  ...team('Admission', 'Admissions Officer', 'Australia', '+61', ['Afroza Khatun Moni', 'Meenu Mishra Dubey', 'Meetu Malhotra', 'Jihan Khansa Pradila']),
  ...team('Admission', 'Admissions Lead', 'Philippines', '+63', ['Kimberly Olaes']),
  ...team('Admission', 'Admissions Officer', 'Philippines', '+63', ['Leigh Penullar', 'Lyka Gutierrez', 'Ryn Enor']),
  ...team('Recruitment', 'BDM', 'Latin America and Europe', '+44', ['Maria Boscan']),
  ...team('Recruitment', 'BDM', 'China', '+86', ['Annie Gu']),
  ...team('Recruitment', 'BDM', 'Rest of world', '+92', ['Ali Butt']),
  ...team('Recruitment Ops', 'Partner Verification Officer', 'Global', '+91', ['Garima Bhardwaj', 'Rohan Desai', 'Nisha Kapoor']),
  ...team('Institution Ops', 'IP Ops Lead', 'Global', '+91', ['Gauri Bhardwaj']),
  ...team('Institution Ops', 'IP Ops Executive', 'Global', '+91', ['Vishakha Prabhakar', 'Neelam Sharma', 'Munmun Kapil', 'Kabir Sethi']),
  ...team('Finance', 'Finance Lead', 'Global', '+91', ['Suman Verma']),
  ...team('Finance', 'Commissions Executive', 'Global', '+91', ['Rhythm Jain', 'Pallavi Thakur', 'Nandini Sharma', 'Monika Shukla', 'Anna Ocampo']),
  ...team('Finance', 'Commissions Executive', 'Global', '+63', ['Joana Cabrera', 'Arcelin Landayan']),
  ...team('Admin', 'Product Manager', 'Global', '+91', ['Jovial Lejo']),
];

/* ---------- permission roles × objects (PM: Settings › Permissions, decided 25 Oct; Nesil, 4 Nov: three levels) ---------- */
export const LEVELS = [
  ['N', 'No Access'],
  ['V', 'View'],
  ['E', 'View and Edit'],
] as const;
export type Level = (typeof LEVELS)[number][0];
/** The PM's six levels folded into the three (4 Nov): export goes with View or Edit, and Manage is View and Edit. */
const FOLD: Record<string, Level> = { N: 'N', V: 'V', VX: 'V', E: 'E', EX: 'E', M: 'E' };
/** The PM's roles the defaults below were written for, in their column order. */
const PM_ROLES = ['Admissions', 'Admissions Head', 'BAP', 'Data team', 'IP team', 'Recruitment (BDM)', 'Recruitment Head', 'Commissions & Finance', 'Super Admin', 'Leadership', 'RP Admin', 'RP branch manager', 'RP counsellor', 'Master Partner admin'] as const;
/**
 * Jovial, 18 Nov: Permission Roles lists the portal's 9 GSP and 3 RP roles (the prototype's roles, in this order), each
 * starting from the PM column closest to it; View Only can only look.
 */
const PERM_FROM: [string, (typeof PM_ROLES)[number]][] = [
  ['gsp-admin', 'Super Admin'],
  ['gsp-view', 'Leadership'],
  ['gsp-finance', 'Commissions & Finance'],
  ['gsp-team', 'Admissions'],
  ['gsp-globalops', 'Admissions Head'],
  ['institution-partner', 'IP team'],
  ['gsp-instops', 'Data team'],
  ['gsp-recruitment', 'Recruitment (BDM)'],
  ['rp-ops', 'BAP'],
  ['rp-admin', 'RP Admin'],
  ['rp-branch', 'RP branch manager'],
  ['rp-counsellor', 'RP counsellor'],
  // Jovial, 8 Dec (roles sheet): Master Partner in Permission Roles too, from the PM's Master Partner admin column
  ['master-partner', 'Master Partner admin'],
];
const labelOf = (k: string) => PROTO_ROLES.find((r) => r.key === k)?.label ?? k;
export const ROLES = PERM_FROM.map(([k]) => labelOf(k));
/** Each object's level for each PM role, in PM_ROLES' order (the PM's defaults, in its six levels). */
const P: [string, string][] = [
  ['Students', 'E EX VX VX VX V VX VX M VX EX E E V'],
  ['Student documents', 'E E VX VX VX V VX VX M V E E E V'],
  ['Applications', 'EX M VX VX VX V VX VX M VX EX E E V'],
  ['Application documents and checks', 'E M VX VX VX V VX VX M V E E E V'],
  ['Drafts to universities and placed emails', 'E M VX VX VX V VX VX M V N N N N'],
  ['Chat threads', 'E E E E E E E E M V E E E V'],
  ['Recruitment partner profile and status', 'V V M VX VX V EX V M VX E V N V'],
  ['RP onboarding documents', 'V V M V V V VX V M V E N N N'],
  ['Documents issued to RPs', 'V V M V V V VX E M V V N N V'],
  ['RP branches and team', 'V V M V V V E VX M V M E N N'],
  ['Master Partners', 'V V M V V V VX V M V N N N V'],
  ['Institution partners', 'V V V V M V V V M VX N N N N'],
  ['IP documents and IP changes', 'V V V V E N V V M V N N N N'],
  ['Universities', 'V V V E M V V V M VX V V V V'],
  ['University portal logins', 'V VX V E E N V V M V N N N N'],
  ['Campuses', 'V V V E E V V V M V V V V V'],
  ['Admission requirements', 'V V V M E V V V M V V V V V'],
  ['Announcements', 'V V V E E V V V M V V V V V'],
  ['University microsites', 'V V V E E V V V M V V V V V'],
  ['Courses, intakes and entry rules', 'V V V M E V V V M VX V V V V'],
  ['Held changes', 'V V V M E N V V M V N N N N'],
  // Jovial, 17 Dec (V30, PRD: University, IP and MP › Commission tab: Finance and Admin only): the IP team and Leadership
  // (View Only) no longer View; the grid now drives those tabs (proto/commAccess.tsx)
  ['Commission terms', 'N N N N N N V M M N N N N N'],
  // Jovial, 17 Dec (R625): an RP record's Commission tab (its agreement, own share, notices): RP Ops (BAP) looks at it
  ['RP commission records', 'N N V N N N N M M N N N N N'],
  // 17 Nov (Jovial, the Finance demo): an application's commission Key details; Finance edits them after Student enrolled.
  // 21 Dec (Jovial with engineering, R841): Contract details are Finance's, entered when Finance triggers the commission
  // lines; Admissions only reads them
  ['Commission Key details', 'V V N N N N N E M V N N N N'],
  ['Commission lines', 'N N N N N N N M M VX V N N V'],
  ['Invoices and receipts', 'N N N N N N V M M V N N N N'],
  ['Payout runs and statements', 'N N N N N N V M M V V N N V'],
  // 18 Nov (Ali): GSP doesn't keep RPs' bank details; each RP puts them on its invoice, so they can change per payment
  // 3 Dec (Jovial): the dashboards have their own access (Permission Roles › Dashboards), section by section
  ['GSP users and roles', 'N N N N N N N N M V N N N N'],
  ['Settings', 'N N N N N N N N M V N N N N'],
  ['Download log and audit logs', 'N N N N N N N N M V N N N N'],
];
export const OBJECTS = P.map(([o]) => o);
/** UI review S3 (8 Dec): objects whose pages come in phase 2 (payouts); kept in the store, not shown in Permission Roles. */
export const LATER_OBJECTS = new Set(['Payout runs and statements']);
export type Perms = Record<string, Record<string, Level>>;
export const samplePerms = (): Perms =>
  Object.fromEntries(
    P.map(([o, ls]) => {
      const pm = Object.fromEntries(ls.split(' ').map((l, i) => [PM_ROLES[i], FOLD[l]]));
      return [o, Object.fromEntries(PERM_FROM.map(([k, from]) => [labelOf(k), k === 'gsp-view' && pm[from] === 'E' ? 'V' : pm[from]]))];
    }),
  );

/* ---------- queues (Nesil, 30 Oct: a name, a leader and members, from the PM's queues) ---------- */
/** A queue (9 Nov: Queues and Working Days): one leader, members (the leader is always in it) and how a new task is
 *  shared. Queues have no type: anyone can be in any queue. What lands in it comes from the task rules. */
/** A work queue. `parent` (18 Nov, Jovial): the queue it sits under, so a country manager's queue holds its regional
 *  managers' queues (India Recruitment → India North Recruitment …); the parent's leader sees them all. */
/** What a queue's work is (Jovial, 18 Nov): the Sales regions page offers Admissions queues as a region's admission
 *  queue and Recruitment queues as its recruitment queue; the dashboards' regional managers sit under Recruitment ones. */
export const QUEUE_TYPES = ['Admissions', 'Recruitment', 'Other'] as const;
export type QueueType = (typeof QUEUE_TYPES)[number];
/** `region`: the sales region whose work it takes (Global for a team that covers every region), required (18 Nov). */
/** `backup` (18 Nov): where its tasks go when no one in it can take them (no active leader or member); Global Ops' queue by default. */
export const BACKUP_QUEUE = 'q-global-admissions';
export type Queue = { id: string; name: string; lead: string; members: string[]; sharing: Sharing; parent?: string; region: string; type: QueueType; backup: string };
/** A queue and every queue under it, at any depth. */
export const queueTree = (q: Queue, queues: Queue[]): Queue[] => {
  const out: Queue[] = [q];
  for (let i = 0; i < out.length; i++) queues.filter((x) => x.parent === out[i].id && !out.some((y) => y.id === x.id)).forEach((x) => out.push(x));
  return out;
};
/** Everyone in a queue: its leader and members, and the leaders and members of the queues under it. */
export const peopleOf = (q: Queue, queues: Queue[]): string[] => [...new Set(queueTree(q, queues).flatMap((x) => [x.lead, ...x.members]).filter(Boolean))];
const byName = (users: User[], names: string[]) => names.map((n) => users.find((x) => x.name === n)?.id).filter((x): x is string => !!x);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, '-');
/** The regions with their own Admissions and Recruitment queues: every sales region but Direct and Global. */
const QUEUE_REGIONS = SALES_REGIONS.filter((r) => !['Direct', 'Global'].includes(r));
/** Each region's Admissions queue: its leader and members (Nesil's reference, 5 Nov). */
const ADMISSIONS: Record<string, [string, string[]]> = {
  India: ['Ramish', ['Freddy Forrest', 'Alfiya Khan', 'Anand Mishra', 'Prachi Pilani', 'Sakshi Shashi', 'Prachi Sharma', 'Piyush Varshney', 'Rohit Bansal']],
  Bangladesh: ['Kamrun', ['Humyra Rahman', 'Shabnaj Islam', 'Jannati Nusrat', 'Raihana Kabir Nishi', 'Nigara Rahman', 'Mahfuza Akter']],
  Nepal: ['Supriya', ['Swornim Prajapati', 'Alisha Kapali', 'Niruta Dahal', 'Ashmita Shrestha', 'Lalita Baade']],
  'Sri Lanka': ['Subbhodya', ['Dasuni De Silva', 'Shevini Fernando', 'Rashmi Arora']],
  Vietnam: ['Truc', ['Thi Tuyet Hoa Nguyen', 'Le Minh Ngoc Nguyen', 'Nhung Thi Tuyet Dinh', 'Chi Dao', 'Hieu Ngan Do', 'Ngoc Mai']],
  Pakistan: ['Sabrina Hyder', ['Dur E Kashaf Awan']],
  'Indonesia, Malaysia and Thailand': ['Truc', []],
  'Myanmar and Bhutan': ['Truc', []],
  'Australia': ['Caixia Qiu', ['Jo', 'Afroza Khatun Moni', 'Meenu Mishra Dubey', 'Meetu Malhotra', 'Jihan Khansa Pradila']],
  Philippines: ['Kimberly Olaes', ['Leigh Penullar', 'Lyka Gutierrez', 'Ryn Enor']],
  Africa: ['Kamrun', []],
  'Latin America and Europe': ['Valentina', []],
  China: ['Caixia Qiu', []],
};
/** Each region's Recruitment queue: its leader (the region's BDM) and members. */
const RECRUITMENT: Record<string, [string, string[]]> = {
  India: ['Saurabh', []],
  Bangladesh: ['Sania', []],
  Nepal: ['Anil Shrestha', []],
  'Sri Lanka': ['Kanchani', []],
  Vietnam: ['Tina', []],
  Pakistan: ['Ali Butt', []],
  'Indonesia, Malaysia and Thailand': ['Tina', []],
  'Myanmar and Bhutan': ['Tina', []],
  'Australia': ['Judy', []],
  Philippines: ['Arielle', []],
  Africa: ['Faisal', []],
  'Latin America and Europe': ['Camilo', ['Maria Boscan']],
  China: ['Annie Gu', []],
  'Rest of world': ['Ali Butt', []],
};
/** India's regional queues (sample): id, name, regional manager, BDMs. */
const INDIA_RMS: [string, string, string, string[]][] = [
  ['q-rec-india-north', 'India North Recruitment', 'Harsh', ['Gaurav Hans', 'Anish Sharma', 'Khushal Doriya']],
  ['q-rec-india-punjab', 'India Punjab Recruitment', 'Ramandeep Kaur', ['Balkaran Singh', 'Mayank Kansal']],
  ['q-rec-india-west', 'India West Recruitment', 'Moufiz Parmar', ['Riya Shah', 'Saikat Bhowmik']],
  ['q-rec-india-south', 'India South Recruitment', 'Aditya Rao', ['Mohd Sohail']],
  ['q-rec-india-kerala', 'India Kerala Recruitment', 'Nadia', ['Rehan A']],
];
export const sampleQueues = (users: User[]): Queue[] => {
  const q = (id: string, name: string, lead: string, members: string[], sharing: Sharing, region = 'Global', type: QueueType = 'Other'): Queue => ({ id, name, sharing, lead: byName(users, [lead])[0] ?? '', members: byName(users, members), region, type, backup: id === BACKUP_QUEUE ? 'q-admin' : BACKUP_QUEUE });
  return [
    ...QUEUE_REGIONS.filter((r) => ADMISSIONS[r]).map((r) => q(`q-adm-${slug(r)}`, `${r} Admissions`, ADMISSIONS[r][0], ADMISSIONS[r][1], 'leader', r, 'Admissions')),
    // the Global Ops team (9 Nov): regions with no Admissions queue, and gsp.admissions@ mail
    q('q-global-admissions', 'Global Admissions', 'Karan Malhotra', ['Neha Kulkarni', 'Ishita Rao', 'Vikram Shetty'], 'fewest', 'Global', 'Admissions'),
    ...QUEUE_REGIONS.filter((r) => RECRUITMENT[r]).map((r) => q(`q-rec-${slug(r)}`, `${r} Recruitment`, RECRUITMENT[r][0], RECRUITMENT[r][1], 'owner', r, 'Recruitment')),
    // 18 Nov (Jovial): India has regional managers between the country manager and the BDMs: a queue each, under India Recruitment
    ...INDIA_RMS.map(([id, name, lead, members]) => ({ ...q(id, name, lead, members, 'owner', 'India', 'Recruitment'), parent: 'q-rec-india' })),
    q('q-rp-ops', 'RP Ops', 'Leena Thomas', ['Garima Bhardwaj', 'Rohan Desai', 'Nisha Kapoor'], 'fewest'),
    q('q-institution', 'Institution', 'Lalaine Dizon', ['Namita Nath', 'Raj Shamani', 'Kavya Menon'], 'owner'),
    q('q-ip-ops', 'IP Ops', 'Gauri Bhardwaj', ['Vishakha Prabhakar', 'Neelam Sharma', 'Munmun Kapil', 'Kabir Sethi', 'Riya Sen', 'Arjun Mehta'], 'fewest'),
    q('q-finance', 'Finance', 'Suman Verma', ['Rhythm Jain', 'Joana Cabrera', 'Arcelin Landayan', 'Lav Likhi', 'Pallavi Thakur', 'Nandini Sharma'], 'fewest'),
    // 17 Nov (Jovial, after the Finance demo): commission work in queues, Fewest open, one person keeping each IP or RP
    // 18 Nov (Lav's answers, R159): Suman leads all three; Commissions: Mail (R157) leaves each mail for a member to take
    // 2 Dec (F45): the commission queues are pools anyone in them picks from; Rhythm works both sides, as she did on Commission lines › To do
    q('q-comm-ip', 'Commissions: IP lines', 'Suman Verma', ['Nandini Sharma', 'Pallavi Thakur', 'Anna Ocampo', 'Rhythm Jain'], 'fewest'),
    q('q-comm-rp', 'Commissions: RP lines', 'Suman Verma', ['Monika Shukla', 'Rhythm Jain'], 'fewest'),
    q('q-comm-mail', 'Commissions: Mail', 'Suman Verma', ['Nandini Sharma', 'Pallavi Thakur', 'Anna Ocampo', 'Monika Shukla', 'Rhythm Jain'], 'pool'),
    q('q-admin', 'Admin', 'Jovial Lejo', [], 'fewest'),
  ];
};

/* ---------- email groups (Nesil, 30 Oct): shared inboxes, and who can see or send from them ---------- */
export type EmailPerm = 'view' | 'send';
export type EmailGroup = { id: string; email: string; purpose?: string; sync: boolean; since: string; users: { id: string; perm: EmailPerm }[] };
const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * DAY).toISOString().slice(0, 10);
export const sampleEmails = (users: User[]): EmailGroup[] => {
  const ids = (names: string[], send: string[] = []) => byName(users, names).map((id) => ({ id, perm: (byName(users, send).includes(id) ? 'send' : 'view') as EmailPerm }));
  return [
    { id: 'e1', email: 'admissions.india@gsp.upgrad.com', purpose: 'Application conversations with Indian RPs and universities', sync: true, since: iso(90), users: ids(['Megha Malhotra', 'Ramish', 'Meera Pillai'], ['Megha Malhotra', 'Ramish']) },
    { id: 'e2', email: 'admissions.vietnam@gsp.upgrad.com', purpose: 'Application conversations for Vietnam', sync: true, since: iso(60), users: ids(['Truc', 'Thi Tuyet Hoa Nguyen'], ['Truc']) },
    { id: 'e3', email: 'institutions@gsp.upgrad.com', purpose: 'Agreements and course updates from universities', sync: true, since: iso(120), users: ids(['Lalaine Dizon', 'Namita Nath', 'Raj Shamani', 'Kavya Menon'], ['Lalaine Dizon']) },
    { id: 'e4', email: 'partners@gsp.upgrad.com', purpose: 'Partner onboarding', sync: false, since: iso(0), users: ids(['Leena Thomas', 'Saurabh'], ['Leena Thomas']) },
    { id: 'e5', email: 'commissions@gsp.upgrad.com', purpose: 'Commission conversations', sync: true, since: iso(30), users: ids(['Lav Likhi'], ['Lav Likhi']) },
  ];
};

/* ---------- BDM assignment (PM: Settings › BDM assignment; Nesil, 4 Nov: state and city apart) ---------- */
/** `state` and `city` are lists (comma-separated), '' for none; neither: the whole country. "Rest of India" is a state. */
export type BdmRow = { id: string; country: string; state: string; city: string; bdm: string; fallback?: boolean };
let n = 0;
const row = (country: string, state: string, city: string, bdm: string, fallback = false): BdmRow => ({ id: `b${++n}`, country, state, city, bdm, fallback });
export const sampleBdm = (): BdmRow[] => [
  row('India', 'Kerala', '', 'Nadia'),
  row('India', 'Haryana, Delhi', '', 'Harsh'),
  row('India', 'Punjab', 'Ludhiana, Amritsar, Jalandhar', 'Ramandeep'),
  row('India', 'Karnataka, Andhra Pradesh, Telangana', '', 'Aditya'),
  row('India', 'Rest of India', '', 'Saurabh'),
  row('Bangladesh', '', 'Dhaka', 'Sania'),
  row('Bangladesh', 'Rest of Bangladesh', '', 'Faisal'),
  row('Vietnam', '', 'Ho Chi Minh City', 'Tina'),
  row('Vietnam', 'Rest of Vietnam', '', 'Hoang'),
  row('Philippines', '', '', 'Arielle'),
  row('Myanmar', '', '', 'Nilar'),
  row('Indonesia', '', '', 'Rifaldo'),
  row('Malaysia', '', '', 'Rifaldo'),
  row('Pakistan', '', '', 'Ali'),
  row('Latin America and Europe', '', '', 'Camilo'),
  row('Africa', '', '', 'Faisal'),
  row('Sri Lanka', '', '', 'Kanchani'),
  row('Nepal', '', '', 'Anil Shrestha'),
  row('Australia', '', '', 'Judy'),
  row('Thailand', '', '', 'Rifaldo'),
  row('Bhutan', '', '', 'Nilar'),
  row('China', '', '', 'Judy'),
  row('All other countries', '', '', 'Ali', true),
];
/**
 * Application counts on an RP's, an institution partner's and a university's page (Suman and Jovial, 18 Nov): each group
 * runs from a status to the one before the next group's, in journey order; `closed` counts closed applications.
 */
export type AppCountGroup = { label: string; from?: string; closed?: boolean };
// Finance, 2 Dec: Accepted split in two, the confirmation letter (COE, I-20, CAS: whatever the destination's) and visa
// granted; 2 Dec (GLOBAL stage names): "Acceptance letter" is the Confirmation letter
export const sampleAppCountGroups = (): AppCountGroup[] => [
  { label: 'In process' },
  { label: 'Confirmation letter', from: 'acceptrec' },
  { label: 'Visa granted', from: 'startdate' },
  { label: 'Commenced', from: 'enrolled' },
  { label: 'Not proceeding', closed: true },
];
export const REGION_ROWS = ['Latin America and Europe', 'Africa'];

/* ---------- closing reasons (Jovial, 18 Nov): every way an application closes asks why, from Admin's list ---------- */
/**
 * Each way of closing an application has the reasons GSP picks from when it closes one that way (and Other, with
 * words), and whether it counts as a rejection (the Rejections report). Admin › Application configuration › Closing reasons.
 */
export type CloseReasons = { kind: EndKind; rejection: boolean; reasons: string[] };
// Jovial, 21 Dec: the ways of closing as the Stage - Status sheet's final tab: Not Eligible (Quality Check), University
// Withdrawn and Refund (Confirmation Letter), Not enrolled (Enrolment). Agent change stays a reason (Suman, 8 Dec; R511):
// under Student withdrawn, offered at every stage, and University Withdrawn; Admissions then make a new application for the new RP.
export const sampleCloseReasons = (): CloseReasons[] => [
  { kind: 'Not Eligible', rejection: true, reasons: ['Academic requirements not met', 'English requirement not met', 'Age or gap in studies', 'Financial requirements not met'] },
  { kind: 'University rejected', rejection: true, reasons: ['Academic requirements not met', 'English requirement not met', 'Course full', 'Gap in studies', 'Previous visa refusal'] },
  { kind: 'Offer declined', rejection: false, reasons: ['Chose another offer', 'Scholarship too low', 'Fees too high', 'Pre deposit interview failed'] },
  { kind: 'Refused after assessment', rejection: true, reasons: ['Genuine student concerns', 'Post Deposit interview failed'] },
  { kind: 'Rejected by university', rejection: true, reasons: ['Genuine student concerns', 'Financial capacity not shown', 'Interview not passed'] },
  { kind: 'University Withdrawn', rejection: false, reasons: ['Intake is over', 'University unavailable', 'Agent change'] },
  { kind: 'Refund', rejection: false, reasons: ['Visa refused after paying', 'Student changed plans', 'Agent change'] },
  { kind: 'Visa refused', rejection: false, reasons: ['Genuine student', 'Financial capacity', 'Ties to home country', 'Document authenticity'] },
  { kind: 'Not enrolled', rejection: false, reasons: ['Did not arrive', 'University terminated the enrolment', 'Leave of absence'] },
  { kind: 'Student withdrawn', rejection: false, reasons: ['Chose another university', 'Personal reasons', 'Financial reasons', 'No response from student', 'Agent change'] },
  { kind: 'Deferred', rejection: false, reasons: ['Next intake', 'Visa timing'] },
];
/** The reason GSP picks when nothing on the list fits; it asks for words. */
export const OTHER_REASON = 'Other';
/* ---------- currency exchange (Nesil, 3 Nov): a week's rates, each currency in AUD, Finance's base ---------- */
export type FxRow = { code: string; name: string; aud: number; updated: number; by: string };
/** A week's rates: each currency in AUD, and one AUD in rupees (the rupee column follows from it). */
export type FxWeek = { week: string; inrPerAud: number; rows: FxRow[] };
const CUR_NAME: Record<string, string> = { AUD: 'Australian dollar', GBP: 'Pound sterling', CAD: 'Canadian dollar', NZD: 'New Zealand dollar', EUR: 'Euro', USD: 'US dollar' };
/** The Monday a date's week starts on, as yyyy-mm-dd. */
export const weekOf = (t: number) => {
  const d = new Date(t);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};
/** The last eight weeks, this one first; older weeks drift a little from course search's rates. */
export const sampleFx = (): FxWeek[] => {
  const codes = Object.keys(INR_PER);
  return Array.from({ length: 8 }, (_, w) => {
    const week = weekOf(Date.now() - w * 7 * DAY);
    const wiggle = (i: number) => 1 + (((w * 7 + i * 3) % 9) - 4) / 400;
    const inrPerAud = Math.round(INR_PER.AUD * (1 + ((w % 5) - 2) / 300) * 100) / 100;
    return {
      week,
      inrPerAud,
      rows: codes.map((code, i) => ({
        code,
        name: CUR_NAME[code] ?? code,
        aud: code === 'AUD' ? 1 : Math.round((INR_PER[code] / INR_PER.AUD) * wiggle(i) * 10_000) / 10_000,
        updated: Math.min(new Date(`${week}T12:06:00`).getTime() + (i % 3) * DAY, Date.now() - (i + 1) * 3_600_000),
        by: 'Lav Likhi',
      })),
    };
  });
};

/* ---------- living costs and fees (Nesil, 3 Nov): a year's living costs, the visa fee and a year's health cover;
   4 Nov: a country can be added, and within one, a city's own living costs ---------- */
/** A city's own living costs a year, in its country's currency. */
export type CityCost = { name: string; perYear: number };
/** `visa` and `health` are 0 when not set (a country added with its living costs only). */
export type Living = { country: string; currency: string; perYear: number; visa: number; health: number; basis: string; updated: number; by: string; cities: CityCost[] };
const city = (name: string, perYear: number): CityCost => ({ name, perYear });
export const sampleLiving = (): Living[] => [
  { country: 'Australia', currency: 'AUD', perYear: 29710, visa: 2000, health: 700, basis: 'Department of Home Affairs; OSHC providers', updated: Date.now() - 12 * DAY, by: 'Jovial Lejo', cities: [city('Sydney', 33000), city('Melbourne', 31000)] },
  { country: 'UK', currency: 'GBP', perYear: 12006, visa: 524, health: 776, basis: 'UKVI, 9 months outside London; Immigration Health Surcharge', updated: Date.now() - 30 * DAY, by: 'Jovial Lejo', cities: [city('London', 13347)] },
  { country: 'Canada', currency: 'CAD', perYear: 20635, visa: 235, health: 900, basis: 'IRCC, study permit; provincial health plans', updated: Date.now() - 40 * DAY, by: 'Jovial Lejo', cities: [city('Toronto', 24000), city('Vancouver', 24500)] },
  { country: 'New Zealand', currency: 'NZD', perYear: 20000, visa: 850, health: 700, basis: 'Immigration New Zealand', updated: Date.now() - 55 * DAY, by: 'Jovial Lejo', cities: [] },
  { country: 'Ireland', currency: 'EUR', perYear: 12000, visa: 300, health: 500, basis: 'Irish Immigration Service', updated: Date.now() - 60 * DAY, by: 'Jovial Lejo', cities: [city('Dublin', 14500)] },
  { country: 'USA', currency: 'USD', perYear: 18000, visa: 535, health: 2500, basis: 'US Department of State; university health plans', updated: Date.now() - 70 * DAY, by: 'Jovial Lejo', cities: [] },
];

/* ---------- course tags, program levels and study areas (Nesil, 3 Nov) ---------- */
/** `was`: its earlier names, so a renamed tag still counts its courses. */
export type Tag = { name: string; on: boolean; was?: string[] };
export const sampleTags = (names: readonly string[]): Tag[] => names.map((name) => ({ name, on: true }));
/** 6 Nov (Nesil): no application form level any more. `was`: its earlier names, so a renamed level or area still counts its courses. */
export type ProgramLevel = { name: string; on: boolean; was?: string[] };
/** R518 (Jovial, 8 Dec): the earlier names each final level and area replaced, so filters saved under them still count. */
const wasOf = (map: Record<string, string>, name: string) => {
  const was = Object.keys(map).filter((k) => map[k] === name && k !== name);
  return was.length ? { was } : {};
};
export const sampleLevels = (): ProgramLevel[] => PROGRAM_LEVELS.map((name) => ({ name, on: true, ...wasOf(LEVEL_OF, name) }));
export type StudyArea = { name: string; on: boolean; was?: string[] };
export const sampleAreas = (): StudyArea[] => AREAS.map((name) => ({ name, on: true, ...wasOf(AREA_OF, name) }));

/* ---------- grade conversion and English test equivalence (Nesil, 3 Nov, after the reference screens) ---------- */
/** How a grading system becomes a percentage: as it is, times a number, or grade by grade. */
export const GRADE_METHODS = ['As is', 'Multiplier', 'Bands'] as const;
export type GradeMethod = (typeof GRADE_METHODS)[number];
export type Band = { grade: string; pct: number };
export type GradeSystem = { id: string; name: string; countries: string[]; method: GradeMethod; factor?: number; bands?: Band[]; on: boolean };
const gs = (name: string, countries: string[], method: GradeMethod, values?: number | Band[]): GradeSystem => ({
  id: `g-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
  name,
  countries,
  method,
  factor: typeof values === 'number' ? values : undefined,
  bands: Array.isArray(values) ? values : undefined,
  on: true,
});
const b = (grade: string, pct: number): Band => ({ grade, pct });
export const sampleGrades = (): GradeSystem[] => [
  gs('Percentage', ['India', 'Pakistan', 'Bangladesh', 'Nepal', 'Sri Lanka'], 'As is'),
  gs('CGPA out of 10', ['India'], 'Multiplier', 9.5),
  gs('GPA out of 4', ['Nepal', 'United States'], 'Multiplier', 25),
  gs('GPA out of 5', ['Bangladesh'], 'Bands', [b('5.00', 80), b('4.00', 70), b('3.50', 60), b('3.00', 50)]),
  gs('Division', ['India', 'Pakistan'], 'Bands', [b('First', 60), b('Second', 45), b('Third', 33)]),
  gs('UK degree class', ['United Kingdom', 'Sri Lanka'], 'Bands', [b('First', 70), b('2:1', 60), b('2:2', 50), b('Third', 40)]),
  gs('10-point scale', ['Vietnam'], 'Multiplier', 10),
  gs('GWA, 1.0 to 5.0', ['Philippines'], 'Bands', [b('1.0', 97), b('1.5', 91), b('2.0', 85), b('2.5', 80), b('3.0', 75)]),
];
/** A row of equal scores, one a test. */
export const ENGLISH_TESTS = [
  ['ielts', 'IELTS Academic'],
  ['toefl', 'TOEFL iBT'],
  ['pte', 'PTE Academic'],
  ['duolingo', 'Duolingo English Test'],
] as const;
export type EnglishRow = { id: string; ielts: number; toefl: number; pte: number; duolingo: number };
export const sampleEnglish = (): EnglishRow[] =>
  (
    [
      [5.5, 46, 42, 95],
      [6.0, 60, 50, 105],
      [6.5, 79, 58, 115],
      [7.0, 94, 65, 125],
      [7.5, 102, 73, 135],
    ] as const
  ).map(([ielts, toefl, pte, duolingo], i) => ({ id: `en${i + 1}`, ielts, toefl, pte, duolingo }));

/* ---------- application routing (PM: Settings › Application routing) ---------- */
export type RouteRule = { id: 'direct' | 'list' | 'keep' | 'onshore' | 'nat' | 'fb'; title: string; when: string; region: string; bdm: string; on: boolean };
export const sampleRules = (): RouteRule[] => [
  { id: 'direct', title: 'Direct application', when: 'The application has no RP (the student applied to GSP directly).', region: 'Direct', bdm: 'Direct region default BDM', on: true },
  { id: 'list', title: 'RP is on a regional list', when: 'The RP is on one of the regional RP lists. Every application from that RP goes to the list’s region, onshore included. Nationality is not used.', region: 'The list’s region', bdm: 'The RP’s BDM', on: true },
  { id: 'keep', title: 'Onshore, RP has no Australian branch', when: 'Onshore application, the RP’s sales region is Vietnam or Latin America and Europe, and the RP has no branch in Australia.', region: 'The RP’s own region', bdm: 'The RP’s BDM', on: true },
  { id: 'onshore', title: 'Onshore application', when: 'The student’s current country is Australia and the destination is Australia.', region: 'Australia', bdm: 'Judy (region default)', on: true },
  { id: 'nat', title: 'Student’s nationality', when: 'The student’s nationality is mapped to a region (Sales Regions › Nationality Map).', region: 'The nationality’s region', bdm: 'That region’s default BDM', on: true },
  { id: 'fb', title: 'Fallback', when: 'Nothing above matched, for example a nationality that is not in the map.', region: 'Direct', bdm: 'That region’s default BDM', on: true },
];
export const REGION_BDM: Record<string, string> = {
  India: 'Nadia', Bangladesh: 'Sania', Nepal: 'Anil Shrestha', 'Sri Lanka': 'Kanchani', Vietnam: 'Tina', Pakistan: 'Ali', 'Indonesia, Malaysia and Thailand': 'Rifaldo',
  'Myanmar and Bhutan': 'Nilar', 'Australia': 'Judy', Philippines: 'Arielle', Africa: 'Faisal', 'Latin America and Europe': 'Camilo', China: 'Judy',
};
/** The PM's sample RPs, for the regional lists and the test. */
export type RoutingRp = { name: string; region: string; auBranch: boolean; bdm: string };
export const ROUTING_RPS: RoutingRp[] = [
  { name: 'BrightPath Overseas', region: 'India', auBranch: false, bdm: 'Aditya' },
  { name: 'Horizon Overseas', region: 'India', auBranch: true, bdm: 'Harsh' },
  { name: 'Kathmandu Study Hub', region: 'Nepal', auBranch: false, bdm: 'Anil Shrestha' },
  { name: 'Dhaka Global Education', region: 'Bangladesh', auBranch: false, bdm: 'Sania' },
  { name: 'Saigon Study Link', region: 'Vietnam', auBranch: false, bdm: 'Tina' },
  { name: 'Mekong Edu Partners', region: 'Vietnam', auBranch: true, bdm: 'Hoang' },
  { name: 'Andes Education Group', region: 'Latin America and Europe', auBranch: false, bdm: 'Camilo' },
  { name: 'Manila Abroad Consultancy', region: 'Philippines', auBranch: false, bdm: 'Arielle' },
  { name: 'Colombo Pathways', region: 'Sri Lanka', auBranch: false, bdm: 'Kanchani' },
  { name: 'Lagos Study Partners', region: 'Africa', auBranch: false, bdm: 'Faisal' },
];
export const sampleLists = (): Record<string, string[]> => ({ Vietnam: ['Saigon Study Link', 'Mekong Edu Partners'], 'Latin America and Europe': ['Andes Education Group'], Philippines: ['Manila Abroad Consultancy'] });
/** The nationalities the test offers; their regions come from the Nationality Map (Sales Regions, 4 Nov). */
export const TEST_NATIONALITIES = ['India', 'Nepal', 'Bangladesh', 'Sri Lanka', 'Pakistan', 'Vietnam', 'Philippines', 'China', 'Indonesia', 'Malaysia', 'Thailand', 'Myanmar', 'Bhutan', 'Nigeria', 'Kenya', 'Ghana', 'Brazil', 'Colombia', 'Germany', 'United Arab Emirates', 'Canada', 'United States'];
export const DESTINATIONS = ['Australia', 'United Kingdom', 'Canada', 'United States', 'New Zealand', 'Ireland'];

/** Runs the rules from the top: the first that matches sets the region and BDM (PM: routing with its trace). */
/** The onshore route (Application routing's Onshore rule): a student living in Australia applying to Australia goes
 *  to the Australia (onshore) sales region, and counts for that region's BDM (Ali, 18 Nov). */
export const ONSHORE = { now: 'Australia', dest: 'Australia', region: 'Australia' } as const;
export const isOnshore = (now: string, dest: string) => now === ONSHORE.now && dest === ONSHORE.dest;
export const onshoreBdm = () => REGION_BDM[ONSHORE.region] ?? '';
export function route(rules: RouteRule[], lists: Record<string, string[]>, a: { rp: string; nationality: string; now: string; dest: string }, nationalities: Record<string, string>) {
  const rp = ROUTING_RPS.find((r) => r.name === a.rp);
  const listRegion = rp && Object.entries(lists).find(([, l]) => l.includes(rp.name))?.[0];
  const onshore = isOnshore(a.now, a.dest);
  const test: Record<RouteRule['id'], () => { region: string; bdm: string; why: string } | null> = {
    direct: () => (!rp ? { region: 'Direct', bdm: REGION_BDM.Direct ?? 'Not set', why: 'No RP: the student applied to GSP directly' } : null),
    list: () => (listRegion ? { region: listRegion, bdm: rp!.bdm, why: `${rp!.name} is on the ${listRegion} list` } : null),
    keep: () => (rp && onshore && ['Vietnam', 'Latin America and Europe'].includes(rp.region) && !rp.auBranch ? { region: rp.region, bdm: rp.bdm, why: `Onshore, and ${rp.name} (${rp.region}) has no Australian branch` } : null),
    onshore: () => (onshore ? { region: ONSHORE.region, bdm: onshoreBdm(), why: `The student is in ${ONSHORE.now} and applying to ${ONSHORE.dest}` } : null),
    nat: () => (nationalities[a.nationality] ? { region: nationalities[a.nationality], bdm: REGION_BDM[nationalities[a.nationality]] ?? 'Not set', why: `${a.nationality} maps to ${nationalities[a.nationality]} on the Nationality Map` } : null),
    fb: () => ({ region: 'Direct', bdm: 'Not set', why: nationalities[a.nationality] ? 'Nothing above matched' : `Nothing above matched (${a.nationality} isn’t on the Nationality Map)` }),
  };
  let hit: { region: string; bdm: string; why: string; rule: RouteRule; n: number } | null = null;
  const trace = rules.map((r, i) => {
    if (hit) return { r, state: 'Skipped' as const, why: 'Not checked: an earlier rule matched' };
    if (!r.on && r.id !== 'fb') return { r, state: 'Off' as const, why: 'Rule is switched off' };
    const x = test[r.id]();
    if (x) {
      hit = { ...x, rule: r, n: i + 1 };
      return { r, state: 'Match' as const, why: x.why };
    }
    return { r, state: 'No' as const, why: 'Does not apply' };
  });
  return { hit: hit as { region: string; bdm: string; why: string; rule: RouteRule; n: number } | null, trace, source: rp ? rp.region : 'Direct' };
}

/* ---------- document configuration (PM: Settings › Document rules and Agency documents) ---------- */
/** The application's stages a document rule can name: the journey's own (data/stages.ts). */
export const STAGES = JOURNEY_STAGES;
/**
 * An application document rule. 4 Nov (Nesil): when it applies is four lists, each picked from several (an empty one
 * is any): the **program levels**, the **study areas**, the **university's country** and the **student's current
 * country**; `note` is a condition the team checks by hand (the university has its own form).
 */
export type DocRule = { id: string; doc: string; stage: (typeof STAGES)[number]; levels: string[]; areas: string[]; uni: string[]; now: string[]; note?: string; setting: 'Mandatory' | 'Optional'; by: 'RP' | 'GSP'; on: boolean; /** A template to fill in (Nesil, 23 Nov; R346): its file name. A request for this document carries it. */ template?: string };
/** The universities' countries a rule can name. */
export const DOC_UNI_COUNTRIES = ['Australia', 'UK', 'Canada', 'USA', 'New Zealand', 'Ireland', 'Malaysia'];
type When = Partial<Pick<DocRule, 'levels' | 'areas' | 'uni' | 'now' | 'note' | 'template'>>;
let d = 0;
const dr = (doc: string, stage: DocRule['stage'], when: When, setting: DocRule['setting'], by: DocRule['by']): DocRule => ({ id: `d${++d}`, doc, stage, levels: [], areas: [], uni: [], now: [], ...when, setting, by, on: true });
const PG_UP = ['Postgraduate', 'Doctorate'];
/** Jovial, 18 Nov: Application configuration starts with these nine; they decide what a new application asks for. */
// UI review S9 (8 Dec): full names, the abbreviation in brackets
export const sampleDocRules = (): DocRule[] => [
  dr('Passport', JOURNEY_STAGES[0], {}, 'Mandatory', 'RP'),
  dr('Class 10 marksheet', JOURNEY_STAGES[0], {}, 'Mandatory', 'RP'),
  dr('Class 12 marksheet', JOURNEY_STAGES[0], {}, 'Mandatory', 'RP'),
  dr('Undergraduate degree and transcripts', JOURNEY_STAGES[0], { levels: PG_UP }, 'Mandatory', 'RP'),
  dr('Postgraduate degree and transcripts', JOURNEY_STAGES[0], { levels: ['Doctorate'] }, 'Mandatory', 'RP'),
  dr('Statement of purpose (SOP)', JOURNEY_STAGES[0], { uni: ['UK'] }, 'Mandatory', 'RP'),
  dr('Letters of recommendation (LORs)', JOURNEY_STAGES[0], { uni: ['UK'] }, 'Mandatory', 'RP'),
  dr('IP transfer proof', JOURNEY_STAGES[0], { uni: ['Australia'], now: ['Australia'] }, 'Optional', 'RP'),
  dr('RPL proof', JOURNEY_STAGES[0], { uni: ['Australia'], now: ['Australia'] }, 'Optional', 'RP'),
  // 3 Dec (Jovial, R346, after Nesil's 23 Nov): a document GSP asks for when the university needs it, with the form to fill in.
  // Not at Application initiated, so a new application doesn't ask for it; GSP requests it from the chat.
  dr('Consent form', JOURNEY_STAGES[2], { uni: ['Australia'], template: 'Consent_form_template.pdf' }, 'Optional', 'RP'),
];
/**
 * The template a request for a document carries (R346): the switched-on document rule for that document, if it has one.
 * The chat's Request document (R230) reads it when GSP sends the request; the RP downloads it, fills it in and uploads it.
 */
export const docTemplateFor = (doc: string): string | undefined => {
  const d = doc.trim().toLowerCase();
  return currentDocRules().find((r) => r.on && !!r.template && r.doc.trim().toLowerCase() === d)?.template;
};
/** The rules as Admin last saved them (the same store Add application reads, 18 Nov). */
let liveDocRules: DocRule[] | null = null;
export const currentDocRules = () => (liveDocRules ??= sampleDocRules());
export const publishDocRules = (r: DocRule[]) => {
  liveDocRules = r;
};
const the = (c: string) => (c === 'UK' || c === 'USA' ? `the ${c}` : c);
const or = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} or ${l[l.length - 1]}`);
/** When a rule applies, as the table reads it: "Program level: Postgraduate; University in the UK", or Always. */
export const whenText = (r: DocRule) =>
  [
    r.levels.length && `Program level: ${r.levels.join(', ')}`,
    r.areas.length && `Study area: ${r.areas.join(', ')}`,
    r.uni.length && `University in ${or(r.uni.map(the))}`,
    r.now.length && `Student now in ${or(r.now.map(the))}`,
    r.note,
  ]
    .filter(Boolean)
    .join('; ') || 'Always';
const any = (l: string[], v: string) => !l.length || l.includes(v);
/** Whether a rule asks an application for its document: each list it sets must hold the application's value. */
export const docRuleApplies = (r: DocRule, a: { level: string; area: string; uni: string; now: string }) => r.on && any(r.levels, a.level) && any(r.areas, a.area) && any(r.uni, a.uni) && any(r.now, a.now);

/**
 * Request categories (Nesil, 4 Nov): what GSP asks a recruitment partner for on an application, from the requests GSP
 * already makes: a document it needs (the chat's Request document), more the university asks for (Additional
 * documents requested), an offer's conditions (Request conditions), an interview, the tuition or deposit
 * payment, and the visa lodgement proof.
 */
// Jovial, 2 Nov (restored 11 Nov): the document types GSP picks from in Request a document; Other is always offered after them
export const sampleCategories = (): string[] => ['ITR', 'Loan', 'Marriage certificate', 'Visa lodgement proof', 'Visa', 'Confirmation letter', 'Bank statement'];
/**
 * The request categories as Admin last saved them (Jovial, 3 Dec: the chat's Request document lists them, every role's
 * copy), the same way Add application reads the document rules.
 */
let liveRequestDocs: string[] | null = null;
export const currentRequestDocs = () => (liveRequestDocs ??= sampleCategories());
export const publishRequestDocs = (l: string[]) => {
  liveRequestDocs = l;
};
export type RpDocRule = { id: string; applies: 'Only these countries' | 'All countries except' | 'All countries'; countries: string[]; docs: string[] };
export const sampleRpDocs = (): RpDocRule[] => [
  { id: 'r1', applies: 'Only these countries', countries: ['India'], docs: ['Business registration certificate', 'PAN card', 'GST certificate (if registered)'] },
  { id: 'r2', applies: 'All countries except', countries: ['India'], docs: ['Business registration certificate', 'Company profile', 'Owner’s ID', 'Reference (name, email, phone)'] },
];

/* ---------- logs (PM: Download log; plus every change here; Nesil, 4 Nov: who by email, and each one's sales
   region) ---------- */
const at = (daysAgo: number, h: number, m: number) => {
  const x = new Date(Date.now() - daysAgo * DAY);
  x.setHours(h, m, 0, 0);
  return x.getTime();
};
// 21 Dec (Jovial): the people who downloaded carry the platform's role names (Logs' Role filter lists them)
const JOVIAL = { who: 'Jovial Lejo', email: 'jovial.lejo@gsp.upgrad.com', role: labelOf('gsp-admin'), region: 'Global' };
const MEGHA = { who: 'Megha Malhotra', email: 'megha.malhotra@gsp.upgrad.com', role: labelOf('gsp-team'), region: 'India' };
const RAMISH = { who: 'Ramish', email: 'ramish@gsp.upgrad.com', role: labelOf('gsp-team'), region: 'India' };
const KAMRUN = { who: 'Kamrun', email: 'kamrun@gsp.upgrad.com', role: labelOf('gsp-team'), region: 'Bangladesh' };
const TRUC = { who: 'Truc', email: 'truc@gsp.upgrad.com', role: labelOf('gsp-team'), region: 'Vietnam' };
const ANANYA = { who: 'Ananya Rao', email: 'ananya@horizonoverseas.in', role: labelOf('rp-admin'), region: 'India' };
const LAN = { who: 'Lan Nguyen', email: 'lan@saigonbridge.vn', role: labelOf('rp-admin'), region: 'Vietnam' };
const LAV = { who: 'Lav Likhi', email: 'lav.likhi@gsp.upgrad.com', role: labelOf('gsp-finance'), region: 'Global' };
const LALAINE = { who: 'Lalaine Dizon', email: 'lalaine.dizon@gsp.upgrad.com', role: labelOf('institution-partner'), region: 'Global' };
const RIYA = { who: 'Riya Sen', email: 'riya.sen@gsp.upgrad.com', role: labelOf('gsp-instops'), region: 'Global' };
const SAURABH = { who: 'Saurabh', email: 'saurabh@gsp.upgrad.com', role: labelOf('gsp-recruitment'), region: 'India' };
const TINA = { who: 'Tina', email: 'tina@gsp.upgrad.com', role: labelOf('gsp-recruitment'), region: 'Vietnam' };
const LEENA = { who: 'Leena Thomas', email: 'leena.thomas@gsp.upgrad.com', role: labelOf('rp-ops'), region: 'Global' };
const dl = (id: string, t: number, p: typeof JOVIAL, area: string, text: string, records: number, format: string, filters: string): LogEntry => ({ id, at: t, ...p, area, text, kind: 'download', records, format, filters });
export const sampleLog = (): LogEntry[] => [
  { id: 'l1', at: Date.now() - 3 * 3_600_000, ...JOVIAL, area: 'BDM assignment', text: 'Edited India · Kerala → Nadia', kind: 'change' },
  dl('l2', at(0, 10, 12), RAMISH, 'Applications', 'Applications list', 46, 'CSV', 'India · Ready to Submit'),
  dl('l3', at(0, 9, 30), TRUC, 'Students', 'Students list', 128, 'CSV', 'Vietnam · Added this month'),
  dl('l4', at(1, 16, 5), SAURABH, 'Recruitment partners', 'Recruitment partners', 214, 'CSV', 'India · Active'),
  dl('l5', at(1, 12, 41), MEGHA, 'Applications', 'Applications list', 312, 'CSV', 'India · With university'),
  dl('l6', at(1, 11, 2), ANANYA, 'Course search', 'Course shortlist', 8, 'CSV', '8 courses · 6 fields'),
  dl('l7', at(1, 9, 48), TINA, 'Recruitment partners', 'Recruitment partners', 37, 'CSV', 'Vietnam'),
  dl('l8', at(2, 18, 20), LAV, 'Commissions', 'Confirmed commissions', 1204, 'CSV', 'Oct 2026'),
  { id: 'l9', at: at(2, 15, 5), ...JOVIAL, area: 'Application routing', text: 'Moved “Onshore, RP has no Australian branch” above “Onshore application”', kind: 'change' },
  dl('l10', at(2, 10, 15), LALAINE, 'Universities', 'Universities', 86, 'CSV', 'Australia'),
  dl('l11', at(2, 9, 2), KAMRUN, 'Applications', 'Applications list', 58, 'CSV', 'Bangladesh · Offer'),
  dl('l12', at(3, 17, 22), RIYA, 'Courses', 'Courses', 2410, 'CSV', 'Live courses'),
  { id: 'l13', at: at(3, 16, 40), ...JOVIAL, area: 'Permission roles', text: 'Recruitment Head: RP branches and team → View and Edit', kind: 'change' },
  dl('l14', at(3, 11, 18), LAN, 'Course search', 'Course comparison', 4, 'CSV', '4 courses'),
  dl('l15', at(4, 15, 51), LEENA, 'Recruitment partners', 'Partners to verify', 19, 'CSV', 'Documents to check'),
  dl('l16', at(4, 12, 7), LAV, 'Commissions', 'Payout statement', 342, 'CSV', 'Sep 2026'),
  dl('l17', at(5, 14, 33), ANANYA, 'Students', 'Students list', 64, 'CSV', 'Horizon Overseas'),
  dl('l18', at(5, 10, 40), MEGHA, 'Students', 'Students list', 590, 'CSV', 'India'),
  dl('l19', at(6, 16, 12), RIYA, 'Universities', 'Universities', 312, 'CSV', 'All countries'),
  dl('l20', at(6, 11, 25), TRUC, 'Applications', 'Applications list', 77, 'CSV', 'Vietnam · Visa'),
  dl('l21', at(7, 17, 3), SAURABH, 'Applications', 'Applications list', 940, 'CSV', 'India · This intake'),
  dl('l22', at(8, 9, 55), LALAINE, 'Courses', 'Courses', 1180, 'CSV', 'UK'),
  dl('l23', at(9, 13, 16), KAMRUN, 'Students', 'Students list', 210, 'CSV', 'Bangladesh'),
  { id: 'l24', at: at(10, 12, 0), ...JOVIAL, area: 'Sales regions', text: 'Edited Vietnam: BDM contact Tina', kind: 'change' },
];

/** Jovial, 8 Dec: an RP with a signed agreement goes dormant after this many months with no application (GSP · Admin › Recruitment). */
export const sampleRpDormantMonths = () => 6;
