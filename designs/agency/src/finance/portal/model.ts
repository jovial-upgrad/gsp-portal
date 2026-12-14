import type { IconName } from '../../components/Icon';
import type { Feature } from '../../proto/viewOnly';

/**
 * GSP · Finance's pages (Nesil, 6 Nov): GSP · Institution's, without Announcements and with RP Ops' Recruitment partners
 * and Master Partners (they hold the agreements, branches, team and commission terms). Inbox, My work, Students and
 * Course search can be used (a student's documents only looked at, Course search without commission); everything
 * else is to look at, except each record's commission. `profile` is the account page, opened from the initials.
 * 9 Nov (Jovial): **Commission lines** and **Setup** (src/finance/commission) are Commissions' own pages, after the
 * pages Finance looks at; Nesil's earlier commission fields on an application and a partner are replaced by the
 * Commission tabs, read only, with Edit in Setup.
 */
export type Section = 'home' | 'inbox' | 'work' | 'students' | 'applications' | 'courses' | 'rps' | 'mps' | 'ips' | 'universities' | 'catalogue' | 'commission' | 'lines' | 'setup' | 'profile' | 'dashboards';

export type NavItem = { key: Section; label: string; short: string; icon: IconName };

export const NAV: NavItem[] = [
  { key: 'home', label: 'Home', short: 'Home', icon: 'home' },
  { key: 'inbox', label: 'Inbox', short: 'Inbox', icon: 'inbox' },
  { key: 'work', label: 'My work', short: 'My work', icon: 'check' },
  { key: 'students', label: 'Students', short: 'Students', icon: 'people' },
  { key: 'applications', label: 'Applications', short: 'Applications', icon: 'doc' },
  { key: 'courses', label: 'Course search', short: 'Search', icon: 'search' },
  { key: 'rps', label: 'Recruitment partners', short: 'RPs', icon: 'partner' },
  { key: 'mps', label: 'Master Partners', short: 'Masters', icon: 'building' },
  { key: 'ips', label: 'Institution partners', short: 'Partners', icon: 'briefcase' },
  { key: 'universities', label: 'Universities', short: 'Universities', icon: 'building' },
  // 9 Nov (Jovial, the PRD's Commissions tab): every commission line, and the records the lines are worked out from
  // Jovial, 14 Dec (Deepesh, 10 Dec): Commissions opens on what's coming in and going out, before the lines
  { key: 'commission', label: 'Commission overview', short: 'Overview', icon: 'chart' },
  { key: 'lines', label: 'Commission lines', short: 'Lines', icon: 'wallet' },
  { key: 'setup', label: 'Setup', short: 'Setup', icon: 'sliders' },
];
/**
 * Jovial, 14 Dec: Finance's sidebar groups its pages, as Nesil's: **Commissions** (overview, lines, setup) and
 * **Partners** (recruitment partners, master partners, institution partners, universities), each opening its pages in
 * the small glass menu beside the sidebar (as GSP · Admin's groups). No Courses (the catalogue) for Finance.
 */
export type NavGroup = { key: string; label: string; icon: IconName; items: NavItem[] };
export const GROUPS: { key: string; label: string; icon: IconName; keys: Section[] }[] = [
  { key: 'comm', label: 'Commissions', icon: 'wallet', keys: ['commission', 'lines', 'setup'] },
  { key: 'partners', label: 'Partners', icon: 'partner', keys: ['rps', 'mps', 'ips', 'universities'] },
];
/** Where each group sits in the menu: before the first of its pages. */
export const groupOf = (k: Section) => GROUPS.find((g) => g.keys.includes(k));

/**
 * On phones the tab bar has room for five: four pages and More (QA round 3, S14), which holds every other page of the
 * menu, so each one is reachable on a phone.
 */
export const TABS: Section[] = ['home', 'inbox', 'work', 'lines'];

/** Dashboards (3 Dec), when the dashboard access gives Finance a section: after Setup, with Commissions' pages. */
export const DASH_AFTER: Section = 'setup';

/**
 * The pages Finance can use; every other page is to look at (with its commission still changeable). Jovial, 8 Dec
 * (roles sheet): Students is to look at only; Finance never changes a student.
 */
export const EDIT: Section[] = ['home', 'inbox', 'work', 'courses', 'commission', 'lines', 'setup', 'profile', 'dashboards'];

/**
 * What Finance leaves out of the pages it shares, and what it adds (src/proto/viewOnly.tsx). Finance, 2 Dec: every
 * university tab to look at (Scholarships, Territory, Submission and contacts too); only QS ranking stays out.
 */
export const HIDE: Feature[] = ['app.admissions-facts', 'app.celebrate', 'app.chat', 'app.mail', 'app.submission', 'courses.commission', 'student.documents.view', 'uni.qs'];
export const SHOW: Feature[] = ['app.documents.gsp-only', 'app.mail.linked', 'app.commission', 'rp.commission', 'mp.commission.edit', 'rp.view.edit'];
