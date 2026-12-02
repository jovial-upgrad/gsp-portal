import { isOpen, ownerOf, type AppOwner, type Application } from '../../data/applications';
import { useViewOnly } from '../../proto/viewOnly';

/**
 * Who has an application, as GSP's team sees it. The data's owners are the agency (`you` in the agency
 * portal), GSP and the university: here GSP is "you", and the agency is the RP. The owner colours stay with
 * the party (amber the agency, violet GSP, blue the university), whichever portal shows them.
 */
export const OWNER_WORD: Record<AppOwner, string> = { you: 'With RP', gsp: 'Pending on you', uni: 'With university', done: 'Enrolled', end: 'Closed' };
/** The short tag: in the application's header corner and the journey. */
export const OWNER_TAG: Record<AppOwner, string> = { you: 'With RP', gsp: 'Pending on you', uni: 'University', done: 'Done', end: 'Closed' };
/**
 * QA r3b (N9): the same owners in neutral words, for a role that looks but doesn't act (view only: GSP · Finance,
 * GSP · View Only, Recruitment…) and for anything that leaves the screen, like a downloaded file: GSP's turn is
 * "With GSP", never "Pending on you".
 */
export const OWNER_WORD_NEUTRAL: Record<AppOwner, string> = { ...OWNER_WORD, gsp: 'With GSP' };
export const OWNER_TAG_NEUTRAL: Record<AppOwner, string> = { ...OWNER_TAG, gsp: 'With GSP' };
/** The owner words for whoever is looking: "Pending on you" for a role that works applications, neutral for a view-only one. */
export function useOwnerWords() {
  const view = useViewOnly();
  return { word: view ? OWNER_WORD_NEUTRAL : OWNER_WORD, tag: view ? OWNER_TAG_NEUTRAL : OWNER_TAG, viewOnly: view };
}
/** Pending on GSP: an open application whose current status is GSP's. */
export const pendingFromGsp = (a: Application) => isOpen(a) && ownerOf(a) === 'gsp';
