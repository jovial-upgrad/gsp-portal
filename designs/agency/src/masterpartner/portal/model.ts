import type { IconName } from '../../components/Icon';

/**
 * The Master Partner's portal (Jovial, 2 Dec; 14 Dec). Jovial, 14 Dec: it works its linked RPs' students and
 * applications (from the day each was linked) as an RP does: Students (adding one for an RP: RP, branch, counsellor),
 * Applications (adding, editing, the chat) and Find courses, with no commission shown on them; its linked Recruitment
 * partners (to look at); Commission (its own lines and invoices);
 * Documents (its own and its RPs', with whose each is; no onboarding); Profile, with its Team (its users: no branches, no counsellors; Jovial, 14 Dec).
 */
export type Section = 'home' | 'students' | 'applications' | 'courses' | 'rps' | 'earnings' | 'documents' | 'profile';
export type NavItem = { key: Section; label: string; short: string; icon: IconName };
export const NAV: NavItem[] = [
  { key: 'home', label: 'Home', short: 'Home', icon: 'home' },
  { key: 'students', label: 'Students', short: 'Students', icon: 'people' },
  { key: 'applications', label: 'Applications', short: 'Apps', icon: 'doc' },
  { key: 'courses', label: 'Find courses', short: 'Courses', icon: 'search' },
  { key: 'rps', label: 'Recruitment partners', short: 'RPs', icon: 'partner' },
  { key: 'earnings', label: 'Commission', short: 'Commission', icon: 'wallet' },
  { key: 'documents', label: 'Documents', short: 'Docs', icon: 'file' },
  { key: 'profile', label: 'Profile', short: 'Profile', icon: 'user' },
];
/** On phones the tab bar holds five (Jovial, 14 Dec: the day-to-day pages). */
export const TABS: Section[] = ['home', 'students', 'applications', 'courses', 'earnings'];
/** What the Master Partner never sees on the pages it shares with RPs: any commission on a course or an application. */
export const HIDE = ['app.base-commission', 'courses.commission'] as const;
