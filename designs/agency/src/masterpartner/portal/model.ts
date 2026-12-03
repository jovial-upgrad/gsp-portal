import type { IconName } from '../../components/Icon';

/**
 * The Master Partner's portal (Jovial, 2 Dec): a Master Partner never recruits students itself, so there are no
 * Students, Applications or Find courses. Home; its linked Recruitment partners (to look at); Earnings (its
 * commission); Users (its users, who add more after the GSP team adds the first); Profile (its business details).
 */
export type Section = 'home' | 'rps' | 'earnings' | 'users' | 'profile';
export type NavItem = { key: Section; label: string; short: string; icon: IconName };
export const NAV: NavItem[] = [
  { key: 'home', label: 'Home', short: 'Home', icon: 'home' },
  { key: 'rps', label: 'Recruitment partners', short: 'RPs', icon: 'partner' },
  { key: 'earnings', label: 'Commission', short: 'Commission', icon: 'wallet' },
  // Jovial, 2 Dec: after GSP adds the first user, the Master Partner's users add more (one type of user)
  { key: 'users', label: 'Users', short: 'Users', icon: 'people' },
  { key: 'profile', label: 'Profile', short: 'Profile', icon: 'user' },
];
