import type { IconName } from '../../components/Icon';
import type { DashKey } from '../../insights/access';
import type { Section as InstitutionSection } from '../../institution/portal/model';

/**
 * GSP Admin's pages (Nesil, 30 Oct), in groups. **User modules** (Course search, Students, Applications) and
 * **Institution** (Recruitment partners, Institution partners, Universities, Courses, Announcements) are the very
 * pages GSP · Institution has, from its folder: a change there shows here too, unless a page gets its own setting
 * here later. The rest are GSP Admin's own configuration: **User roles** (Create roles, Sales regions, Permission
 * roles, Emails), **Work** (Queues; Task rules. Working Days has no page in Phase 1, R900, R936),
 * **Recruitment** (BDM assignment), **Course configuration** (Currency exchange, Living costs), **Application
 * configuration** (Application routing, Document configuration) and **Other configurations** (Filters, Logs).
 * Home (the queue) stays first; `profile` is the account page, opened from the initials on phones.
 */
export type ConfigSection = 'mywork' | 'users' | 'regions' | 'permissions' | 'queues' | 'tasks' | 'emails' | 'bdm' | 'currency' | 'living' | 'tags' | 'levels' | 'grades' | 'english' | 'routing' | 'documents' | 'closing' | 'logs';
/** 9 Nov (Jovial): Commission lines, where Admin can override a line and export (the PRD's Commissions tab). */
/** 18 Nov (Jovial): Dashboards, round 1: the Overview and Targets. */
export type Section = InstitutionSection | ConfigSection | 'commlines' | 'commsetup' | 'commoverview' | 'dash' | 'targets' | 'dadm' | 'dsales' | 'dfin' | 'dlead' | 'dset';

/** `dash` (3 Dec): the dashboard section a Dashboards page shows; the menu lists it only for those who may open it. */
export type NavItem = { key: Section; label: string; short: string; icon: IconName; dash?: DashKey };
export type NavGroup = { key: string; label: string; icon: IconName; items: NavItem[] };

export const HOME: NavItem = { key: 'home', label: 'Home', short: 'Home', icon: 'home' };
/** GSP's shared inboxes (Nesil, 3 Nov): on its own under Home, as in every GSP role. */
export const INBOX: NavItem = { key: 'inbox', label: 'Inbox', short: 'Inbox', icon: 'inbox' };
/** The signed-in person's tasks (Nesil, 5 Nov): on its own under Inbox. */
// UI review X2 (8 Dec): one name per page, in sentence case, the same as every other role's menu
export const MY_WORK: NavItem = { key: 'mywork', label: 'My work', short: 'My work', icon: 'check' };

export const GROUPS: NavGroup[] = [
  {
    key: 'user',
    label: 'User Modules',
    icon: 'people',
    items: [
      { key: 'courses', label: 'Course search', short: 'Search', icon: 'search' },
      { key: 'students', label: 'Students', short: 'Students', icon: 'people' },
      { key: 'applications', label: 'Applications', short: 'Applications', icon: 'doc' },
    ],
  },
  {
    key: 'institution',
    // 18 Nov (Jovial): Partners
    label: 'Partners',
    icon: 'building',
    items: [
      { key: 'rps', label: 'Recruitment Partners', short: 'RPs', icon: 'partner' },
      // 18 Nov (Jovial): Master Partners, as in Nesil's GSP · Admin (11 Nov)
      { key: 'mps', label: 'Master Partners', short: 'Masters', icon: 'building' },
      { key: 'ips', label: 'Institution Partners', short: 'Partners', icon: 'briefcase' },
      { key: 'universities', label: 'Universities', short: 'Universities', icon: 'building' },
      { key: 'catalogue', label: 'Courses', short: 'Courses', icon: 'cap' },
      { key: 'announcements', label: 'Announcements', short: 'News', icon: 'megaphone' },
    ],
  },
  {
    key: 'dashboards',
    label: 'Dashboards',
    icon: 'chart',
    items: [
      { key: 'dash', label: 'Overview', short: 'Overview', icon: 'chart', dash: 'overview' },
      { key: 'dadm', label: 'Admissions', short: 'Admissions', icon: 'doc', dash: 'admissions' },
      { key: 'dsales', label: 'Sales', short: 'Sales', icon: 'partner', dash: 'sales' },
      { key: 'dfin', label: 'Finance', short: 'Finance', icon: 'wallet', dash: 'finance' },
      { key: 'dlead', label: 'Leadership', short: 'Leadership', icon: 'briefcase', dash: 'leadership' },
      { key: 'targets', label: 'Targets', short: 'Targets', icon: 'award', dash: 'targets' },
      { key: 'dset', label: 'Dashboard settings', short: 'Settings', icon: 'sliders', dash: 'settings' },
    ],
  },
  {
    key: 'commissions',
    label: 'Commissions',
    icon: 'wallet',
    // 18 Nov (Jovial): Commission lines and Setup, as in GSP · Finance
    // Jovial, 14 Dec: Setup, Overview, Commission lines (the overview as GSP · Finance has it)
    items: [
      { key: 'commsetup', label: 'Setup', short: 'Setup', icon: 'sliders' },
      { key: 'commoverview', label: 'Commission overview', short: 'Overview', icon: 'chart' },
      { key: 'commlines', label: 'Commission lines', short: 'Lines', icon: 'wallet' },
    ],
  },
  {
    key: 'roles',
    label: 'User Roles',
    icon: 'shield',
    items: [
      { key: 'users', label: 'Users', short: 'Users', icon: 'user' },
      { key: 'regions', label: 'Sales Regions', short: 'Regions', icon: 'globe' },
      { key: 'permissions', label: 'Permission Roles', short: 'Roles', icon: 'key' },
      { key: 'emails', label: 'Inbox', short: 'Inbox', icon: 'mail' }, // Jovial, 14 Dec: User Roles › Inbox (its email groups, then Mail Categories)
    ],
  },
  {
    // 5 Nov (Nesil): where work goes and when it's due; Queues moved here from User Roles
    key: 'work',
    label: 'Work',
    icon: 'briefcase',
    items: [
      { key: 'queues', label: 'Queues', short: 'Queues', icon: 'inbox' },
      { key: 'tasks', label: 'Task Rules', short: 'Tasks', icon: 'check' },
    ],
  },
  {
    key: 'recruitment',
    label: 'Recruitment',
    icon: 'partner',
    items: [{ key: 'bdm', label: 'BDM Assignment', short: 'BDMs', icon: 'user' }],
  },
  {
    key: 'course',
    label: 'Course Configuration',
    icon: 'cap',
    items: [
      { key: 'currency', label: 'Currency Exchange', short: 'Currency', icon: 'wallet' },
      { key: 'living', label: 'Living Costs and Fees', short: 'Living', icon: 'home' },
      { key: 'tags', label: 'Course Tags', short: 'Tags', icon: 'tag' },
      { key: 'levels', label: 'Program Level Configuration', short: 'Levels', icon: 'cap' },
      { key: 'grades', label: 'Grade Conversion', short: 'Grades', icon: 'award' },
      { key: 'english', label: 'English Test Equivalence', short: 'English', icon: 'chat' },
    ],
  },
  {
    key: 'application',
    label: 'Application Configuration',
    icon: 'doc',
    items: [
      { key: 'routing', label: 'Application Routing', short: 'Routing', icon: 'share' },
      { key: 'documents', label: 'Document Configuration', short: 'Documents', icon: 'folder' },
      { key: 'closing', label: 'Closing Reasons', short: 'Closing', icon: 'close' },
    ],
  },
  {
    key: 'other',
    label: 'Other Configurations',
    icon: 'sliders',
    items: [
      { key: 'logs', label: 'Logs', short: 'Logs', icon: 'clock' },
    ],
  },
];

/** Jovial, 14 Dec: Inbox sits after Partners (Home, My work, User Modules, Partners, Inbox, Dashboards…). */
export const INBOX_AFTER = 'institution';
export const NAV: NavItem[] = [HOME, MY_WORK, ...GROUPS.flatMap((g) => (g.key === INBOX_AFTER ? [...g.items, INBOX] : g.items))];
export const groupOf = (k: Section) => GROUPS.find((g) => g.items.some((i) => i.key === k));

/** On phones the tab bar has room for five. */
/** The phone tab bar: four pages, then More with the rest of the menu (Demo 1, as GSP · Finance has). */
export const TABS: Section[] = ['home', 'applications', 'universities', 'routing'];

// the records pages are GSP · Institution's own
export type { Focus, PageProps, RecordSection, Target } from '../../institution/portal/model';
