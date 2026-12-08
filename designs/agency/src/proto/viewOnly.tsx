import { createContext, useContext, type ReactNode } from 'react';
import { Icon } from '../components/Icon';

/**
 * View only (Nesil, 6 Nov): GSP · View Only sees GSP · Institution's pages but changes nothing, except in Course
 * search. Pages read this and leave out every way to change something: add, edit, delete, status changes, assign,
 * send, upload, link and forward. Looking, searching, filtering, opening records, previewing and downloading stay.
 * Every other role is outside the provider, so it reads false.
 */
const ViewOnly = createContext(false);
export const ViewOnlyProvider = ({ on, children }: { on: boolean; children: ReactNode }) => <ViewOnly.Provider value={on}>{children}</ViewOnly.Provider>;
export const useViewOnly = () => useContext(ViewOnly);
/** Shows its children only where changes are allowed. */
export const EditOnly = ({ children }: { children: ReactNode }) => (useContext(ViewOnly) ? null : <>{children}</>);
/** Where something would be written or added, a quiet line saying it's view only (the lock, then the words). */
export const ViewOnlyNote = ({ children, page }: { children: ReactNode; page?: boolean }) => (
  <p className={`iviewonly ${page ? 'iviewonly--page' : ''}`}>
    <Icon name="eye" size={16} />
    <span>{children}</span>
  </p>
);

/**
 * What a role leaves out or adds on pages it shares (GSP · Finance, 6 Nov). `hide` takes things away (an
 * application's Chat tab, commission in Course search, a university's Territory); `show` adds a role's own (the
 * Commission tabs). Every other role is outside the provider: nothing hidden, nothing added.
 */
export type Feature =
  // 8 Dec (Jovial, R524/R525): reassigning an application and changing its BDM work on view-only pages too; only the
  // View Only role hides them
  | 'app.assign'
  // GSP · Admin marks a student's primary application (6 Nov)
  | 'app.primary'
  | 'app.chat'
  | 'app.mail'
  // S18 (QA, 2 Dec): a role with the Inbox but no university mail desk sees the mail it linked, on the application
  | 'app.mail.linked'
  | 'app.documents'
  | 'app.submission'
  | 'app.commission'
  | 'courses.commission'
  | 'student.documents.view'
  | 'rp.commission'
  | 'uni.qs'
  | 'uni.scholarships'
  | 'uni.territory'
  | 'uni.submission'
  // Jovial, 13 Nov: a university's Commission tab (GSP · Admissions and RP Ops see no commission at all)
  | 'uni.commission'
  // GSP · Global Ops (6 Nov)
  | 'app.base-commission'
  | 'rp.documents'
  | 'rp.branches'
  | 'rp.team'
  | 'rp.commission-email'
  | 'mp.documents'
  // Jovial, 2 Dec: only the GSP team's RP Ops and GSP · Admin add a Master Partner's users
  | 'mp.users.add'
  | 'mp.commission'
  | 'ip.commission'
  | 'uni.qs-update'
  | 'uni.add'
  | 'uni.territory.view'
  | 'course.academic'
  | 'course.english'
  // GSP · Admissions (6 Nov)
  | 'rp.master'
  // GSP · Recruitment (6 Nov): commission to look at, an application's chat to use, a partner's documents to look at
  | 'app.commission.view'
  | 'app.chat.edit'
  | 'rp.documents.view'
  | 'rp.commission.view'
  // GSP · Finance: a Master Partner's commission terms to change inside a view-only page
  | 'mp.commission.edit'
  // GSP · Finance and GSP · RP Ops (Jovial, 11 Nov): what an RP is shown of its commission, on its Commission tab
  | 'rp.view.edit'
  // 17 Nov (Jovial, the Finance demo): an application's commission Key details to change inside a view-only page
  | 'app.keydetails.edit'
  // GSP · Finance (Jovial, 18 Nov, after Suman): an application's documents GSP added (offer letters, CoE, visa…), to look at and download
  | 'app.documents.gsp-only'
  // GSP · Finance (Deepesh, 10 Nov): an application without what's only Admissions' (offer facts, counsellor) and without the enrolled banner
  | 'app.admissions-facts'
  | 'app.celebrate'
  // GSP · Institution Ops (6 Nov): no Students or Applications, so Course search has no student, shortlist or Apply
  | 'courses.students'
  // GSP · Global Ops (Jovial, 18 Nov): the only role that can move an application back to an earlier stage
  | 'app.stage-back'
  // Jovial, 3 Dec (record Documents tabs): who adds, replaces and deletes a university's documents (GSP · Institution,
  // Institution Ops) and an RP's or Master Partner's (RP Ops); GSP · Admin both (Jovial, 4 Dec); every other role looks
  | 'uni.documents.edit'
  | 'partner.documents.edit'
  // Jovial, 4 Dec: every GSP role adds threads and replies, even on a record it only looks at; GSP · View Only doesn't
  | 'threads.write'
  // Jovial, 8 Dec: RP Ops and GSP · Admin suspend, reactivate and reject an RP
  | 'rp.status.change';
type Access = { hide: ReadonlySet<Feature>; show: ReadonlySet<Feature> };
const AccessCtx = createContext<Access>({ hide: new Set(), show: new Set() });
export const AccessProvider = ({ hide = [], show = [], children }: { hide?: Feature[]; show?: Feature[]; children: ReactNode }) => (
  <AccessCtx.Provider value={{ hide: new Set(hide), show: new Set(show) }}>{children}</AccessCtx.Provider>
);
/** True when the role leaves this out. */
export const useHides = (f: Feature) => useContext(AccessCtx).hide.has(f);
/** True when the role adds this. */
export const useShows = (f: Feature) => useContext(AccessCtx).show.has(f);
