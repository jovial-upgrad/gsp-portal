import { useEffect, useMemo, useRef, useState } from 'react';
import { mentionNotes, useThreadMentions } from '../../data/threadMentions';
import { gspApplications, gspStudents, withAll } from '../../data/partnerApps';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { TabMore } from '../../shell/TabMore';
import { AppShell } from '../../shell/AppShell';
import { ThemeToggle } from '../../components/ThemeToggle';
import { GlassRim } from '../../components/GlassRim';
import { AccountMenu } from '../../components/AccountMenu';
import { Icon } from '../../components/Icon';
import { partnerManagerFor } from '../../data/partners';
import type { Account } from '../../screens/signin/model';
import type { SignupState } from '../../screens/signup/model';
import { NAV as MENU, DASH_AFTER, VIEW, accessOf, expectedBy, phaseOf, sentDocs, type Section } from './model';
import { Dashboards } from '../../insights/Dashboards';
import { useDashMenu } from '../../insights/nav';
import { useLinesMenu } from '../../proto/commAccess';
import { CommLinesPage } from '../../finance/commission/LinesPage';
// 6 Nov (Nesil's access sheet): Recruitment partners (RP Ops' page), Universities and Courses (GSP · Institution's), to look at
import { AccessProvider, ViewOnlyNote, ViewOnlyProvider, type Feature } from '../../proto/viewOnly';
import { RecruitmentPartners } from '../../rpops/records/RecruitmentPartners';
import { sampleOps, type OpsRp } from '../../rpops/records/data';
import { sampleMps } from '../../rpops/records/masters';
import type { OpsFocus, OpsTarget } from '../../rpops/records/parts';
import '../../rpops/records/rpops.css';
import { sampleDb } from '../../institution/data/store';
import { Universities } from '../../institution/records/Universities';
import { Catalogue } from '../../institution/records/Catalogue';
import { AccountPage } from '../../institution/records/Account';
import { Toast } from '../../institution/records/parts';
import type { Focus, PageProps, Target } from '../../institution/portal/model';
import '../../institution/institution.css';
import { docsFor, missingRequired } from '../../screens/signup/docs';
import { returnedDocs, stillToReplace } from '../../screens/signup/docs';
import { Home } from './Home';
import { LaterSection, LockedSection } from './Sections';
import { MailInbox } from '../../mailbox/MailInbox';
import { MailboxContext } from '../../mailbox/LinkedMail';
import { sampleMailbox, type Mailbox } from '../../data/mailbox';
import { DocumentsSheet } from './DocumentsSheet';
import { FindCourses } from '../courses/FindCourses';
import { newSearch, runSearch, type CourseSearch } from '../courses/search';
import type { NoteTarget } from '../../data/inbox';
import { sampleAnnouncements } from '../../institution/data/announcements';
import { useInbox } from '../../screens/portal/Inbox';
import { Students } from '../students/Students';
import { fullName, teamFor, type Student } from '../../data/students';
import type { AddState } from '../students/form';
import type { RecordTab } from '../students/StudentRecord';
import { Applications, type AppsStart } from '../applications/Applications';
import { studentApps, type Application } from '../../data/applications';
import { useLinkedData } from '../../proto/link';
import type { Desk } from '../applications/desk';
import { GSP_USER } from '../user';
import { MyWork } from '../work/MyWork';
import '../../screens/signup/signup.css';
import '../../screens/portal/portal.css';
import { usePublishApps } from '../../components/AppCounts';
import { usePageLink } from '../../proto/pageLink';

/** S23: every page this portal has, for its address (the menu's, and the account page). */
const PAGES: readonly string[] = [...new Set([...MENU.map((n) => n.key as string), 'dashboards', 'profile'])];

const ease = [0.2, 0.8, 0.2, 1] as const;

/** A review state can open the portal on a section: with a course search made, or with students and the add form. */
export type PortalStart = {
  key: string;
  section: Section;
  search?: CourseSearch;
  students?: Student[];
  add?: AddState | true;
  open?: string;
  tab?: RecordTab;
  /** Applications, and how the Applications page opens. */
  apps?: Application[];
  app?: Omit<AppsStart, 'key'>;
};
const lensSpring = { type: 'spring', stiffness: 520, damping: 40, mass: 0.9 } as const;

/**
 * A padlock whose shackle swings open when its section unlocks, then fades.
 * It only animates on the way out, so a page that loads already unlocked shows nothing.
 */
function Padlock({ size = 15, delay = 0 }: { size?: number; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      aria-hidden="true"
      initial={false}
      animate={{ opacity: 1, scale: 1 }}
      exit={reduce ? { opacity: 0, transition: { duration: 0.2 } } : { opacity: 0, scale: 0.7, transition: { delay: delay + 0.42, duration: 0.24 } }}
    >
      <motion.path
        d="M5 7.2V5.2a3 3 0 0 1 6 0v2"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinecap="round"
        style={{ originX: 1, originY: 1 }}
        initial={false}
        animate={{ y: 0, rotate: 0 }}
        exit={reduce ? undefined : { y: -2.4, rotate: -32, transition: { delay, duration: 0.38, ease } }}
      />
      <rect x="3" y="7" width="10" height="7.2" rx="2" fill="currentColor" />
    </motion.svg>
  );
}

/**
 * The partner's portal. While GSP verifies a new agency, Home says so and what happens next, course search
 * and the profile are open, and Students, Applications and Earnings keep their place in the menu with a lock.
 * When GSP verifies the business and its documents, the locks open where they are.
 */
export function Portal({
  acc,
  join,
  scrollTop,
  onSignOut,
  start,
}: {
  acc: Account;
  /** The registration this partner came from; none for a partner who signed in to an established account. */
  join: SignupState | null;
  /** Not used here (Demo 1): GSP can't upload or change an RP's documents. Kept so every portal takes the same props. */
  set?: (fn: (s: SignupState) => SignupState) => void;
  scrollTop: () => void;
  onSignOut: () => void;
  /** A review state can open the portal on a section, with a course search already made. */
  start?: PortalStart;
}) {
  const reduce = useReducedMotion();
  const [section, setSection] = useState<Section>(start?.section ?? 'home');
  // the course search lives here, so leaving Find courses and coming back keeps it
  const [search, setSearch] = useState<CourseSearch>(() => start?.search ?? newSearch(join?.form.country || 'India', join?.form.state || ''));
  // students live here too: a new agency starts with none, an established one with its own
  const [students, setStudents] = useState<Student[]>(() => start?.students ? withAll(gspStudents(acc.name), start.students) : join ? [] : gspStudents(acc.name));
  // and applications, for those students; the student list shows each one's applications from here
  const [apps, setApps] = useState<Application[]>(() => start?.apps || start?.students ? withAll(gspApplications(), start.apps) : join ? [] : gspApplications());
  usePublishApps(apps, students);
  // connected to the other role for testing (Role, beside Prototype): see proto/link.ts
  // the bell and the megaphone: this portal's notifications (real ones from the other role while connected), and
  // announcements as the Institution Team's model has them (this role's own copy: nothing that team changes reaches here)
  const [anns] = useState(() => ({ list: sampleAnnouncements(), names: {} }));
  // Jovial, 4 Dec: @mentions in record threads, on this person's bell
  const threadMentions = useThreadMentions();
  const myMentions = useMemo(() => mentionNotes(threadMentions, GSP_USER.name), [threadMentions]);
  const inbox = useInbox({
    role: 'gsp',
    extra: myMentions,
    access: accessOf(join),
    agency: acc.agency,
    country: join?.form.country || 'India',
    apps,
    students,
    anns,
    onOpen: (t) => openNote(t),
    onCourses: (uni) => {
      // the university's courses, for any student
      setSearch((p) => runSearch({ ...newSearch(p.need.country, p.need.state), text: uni }));
      go('courses');
    },
  });
  useLinkedData(apps, setApps, students, setStudents, inbox.onIncoming);
  // what only GSP keeps for each application (its mail, the submission, census date and fee), by application
  const [desks, setDesks] = useState<Record<string, Desk>>({});
  // 6 Nov: the records Admissions looks at (recruitment partners; universities and courses), and which one is open
  const [rps, setRps] = useState<OpsRp[]>(sampleOps);
  const [mps] = useState(sampleMps);
  const [db, setDb] = useState(sampleDb);
  const [focus, setFocus] = useState<OpsFocus | null>(null);
  const [ifocus, setIfocus] = useState<Focus | null>(null);
  const [msg, setMsg] = useState<{ text: string; key: number } | null>(null);
  const studentsView = useMemo(() => students.map((s) => ({ ...s, apps: studentApps(apps, s.id) })), [students, apps]);
  // the Inbox: the shared inboxes Freddy has connected, and their mail (kept while moving between pages)
  const [mailbox, setMailbox] = useState<Mailbox>(() => sampleMailbox('gsp-team', apps, students, GSP_USER));
  const team = teamFor(acc.name);
  // moving between sections with something open: a student's record, an application, the new application sheet
  const [jump, setJump] = useState<PortalStart | undefined>();
  const begin = jump ?? start;
  // a new review state replaces what's on screen; the first one already set it up above
  const seenStart = useRef(start?.key);
  useEffect(() => {
    if (!start || start.key === seenStart.current) return;
    seenStart.current = start.key;
    setJump(undefined);
    setSection(start.section);
    if (start.search) setSearch(start.search);
    if (start.students) setStudents(withAll(gspStudents(acc.name), start.students));
    if (start.apps || start.students) setApps(withAll(gspApplications(), start.apps));
    setDesks({});
  }, [start?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const jumpTo = (p: Omit<PortalStart, 'key'>) => {
    setJump({ ...p, key: `jump-${Date.now()}` });
    setSection(p.section);
    scrollTop();
  };
  const [docsOpen, setDocsOpen] = useState(false);
  const access = accessOf(join);
  const phase = phaseOf(join);
  const needs = join ? sentDocs(join).map((d) => d.need) : [];
  const back = join ? returnedDocs(needs, join.docs).length : 0;
  const left = join ? stillToReplace(needs, join.docs).length : 0;
  // while registering, only Home is open; while GSP verifies, the sections marked locked wait
  const isLocked = (k: Section) => (access === 'setup' ? k !== 'home' : access === 'verifying' && !!MENU.find((n) => n.key === k)?.locked);
  const toDo = join && access === 'setup' ? (join.detailsDone ? 0 : 1) + missingRequired(docsFor(join.form.country), join.docs).length : 0;
  const manager = join ? partnerManagerFor(join.form.country, join.form.city, join.form.ref) : partnerManagerFor('India', 'Bengaluru', '');

  // changes GSP makes while the portal is open are said once: verified, or documents sent back
  const [announce, setAnnounce] = useState('');
  const was = useRef(phase);
  useEffect(() => {
    if (was.current !== phase) {
      // the details are in now: course search starts from the agency's own country and state
      if (was.current === 'setup' && join) setSearch(newSearch(join.form.country || 'India', join.form.state || ''));
      if (phase === 'setup') setAnnounce('');
      else if (phase === 'verified') setAnnounce(`GSP verified ${acc.agency}. Students, applications and commission are open.`);
      else if (phase === 'sent-back') setAnnounce(`GSP couldn’t verify ${back === 1 ? '1 document' : `${back} documents`}. Replace ${back === 1 ? 'it' : 'them'} to finish verification.`);
      else setAnnounce('Sent to GSP. Course search and your profile are open. Verification usually takes 1 working day.');
    }
    was.current = phase;
  }, [phase, acc.agency, back]);

  // picking a section in the menu always lands on its first page (Students: the list, not a student)
  const [navKey, setNavKey] = useState(0);
  const go = (k: Section) => {
    setSection(k);
    setFocus(null);
    setIfocus(null);
    setNavKey((n) => n + 1);
    scrollTop();
  };
  // S23 (QA, 2 Dec): the address follows the page, so links and the back button work
  usePageLink(section, PAGES, (p) => go(p as Section));
  // 3 Dec: Dashboards is in the menu while Admin's dashboard access gives this person a section
  const { nav: DASH_NAV, on: dashOn } = useDashMenu<(typeof MENU)[number]>(MENU, DASH_AFTER, 'gsp-team', GSP_USER.email, { locked: false })
  // Jovial, 17 Dec (V29, V32): Commission lines, for a role Permission Roles gives it to
  const NAV = useLinesMenu(DASH_NAV, 'applications');
  useEffect(() => {
    if (section === 'dashboards' && !dashOn) go('home');
  }, [section, dashOn]); // eslint-disable-line react-hooks/exhaustive-deps
  // 6 Nov: the records Admissions looks at; Master Partners, institution partners and announcements aren't its
  const say = (text: string) => setMsg({ text, key: Date.now() });
  const openRecord = (t: OpsTarget) => {
    if (t.section !== 'rps') return;
    setSection('rps');
    setFocus({ ...t, key: Date.now() });
    scrollTop();
  };
  const openInst = (t: Target) => {
    if (t.section !== 'universities' && t.section !== 'catalogue') return;
    setSection(t.section);
    setIfocus({ ...t, key: Date.now() });
    scrollTop();
  };
  /** What GSP · Admissions leaves out of the pages it shares (6 Nov access sheet; src/proto/viewOnly.tsx). */
  const HIDE: Feature[] = ['courses.commission', 'app.base-commission', 'rp.documents', 'rp.branches', 'rp.team', 'rp.master', 'uni.qs-update'];
  const openDocs = () => setDocsOpen(true);
  const openNote = (t: NoteTarget) => {
    if ('app' in t) jumpTo({ section: 'applications', app: { open: t.app } });
    else if ('student' in t) jumpTo({ section: 'students', open: t.student, tab: 'personal' });
    else go(t.page);
  };

  const initials = GSP_USER.name.split(' ').map((p) => p[0]).slice(0, 2).join('');
  let lockIndex = 0; // staggers the locks opening, top to bottom

  const sidebar = (
    <>
      <nav aria-label="Main">
        <ul className="pnav">
          {NAV.map((n) => {
            const active = section === n.key;
            const locked = isLocked(n.key);
            const delay = n.locked ? 0.08 * lockIndex++ : 0;
            return (
              <li key={n.key}>
                <button type="button" className={`pnav__item ${active ? 'is-active' : ''}`} aria-current={active ? 'page' : undefined} onClick={() => go(n.key)}>
                  {active && <motion.span layoutId="pnav-lens" className="pnav__lens" transition={reduce ? { duration: 0 } : lensSpring} />}
                  <Icon name={n.icon} size={20} />
                  <span className="pnav__label">
                    {n.label}
                    {locked && <span className="vh">{access === 'setup' ? ', opens once you’ve finished registering' : ', opens after verification'}</span>}
                  </span>
                  <AnimatePresence initial={false}>
                    {locked && (
                      <span className="pnav__lock" key="lock">
                        <Padlock delay={delay} />
                      </span>
                    )}
                  </AnimatePresence>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      <AnimatePresence initial={false}>
        {access !== 'all' && join && (
          <motion.div
            className={`sstatus ${phase === 'sent-back' || phase === 'setup' ? 'is-back' : ''}`}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 6, transition: { duration: 0.24, ease } }}
          >
            {phase === 'setup' ? (
              <>
                <span className="who who--you">Pending</span>
                <p className="sstatus__title">Finish registering</p>
                <p className="sstatus__text">
                  {join.detailsDone ? (toDo === 0 ? 'Documents in. Send them to GSP.' : `${toDo} ${toDo === 1 ? 'document' : 'documents'} to upload`) : 'Business details, then documents'}
                </p>
                {section !== 'home' && (
                  <button type="button" className="btn btn--link sstatus__link" onClick={() => go('home')}>
                    Continue registering
                  </button>
                )}
              </>
            ) : phase === 'sent-back' ? (
              <>
                <span className="who who--you">Needs you</span>
                <p className="sstatus__title">{back === 1 ? '1 document to replace' : `${back} documents to replace`}</p>
                <p className="sstatus__text is-bad">GSP couldn’t verify {back === 1 ? 'it' : 'them'}. See why.</p>
                <button type="button" className="btn btn--link sstatus__link" onClick={openDocs}>
                  {left === 0 ? 'Send to GSP again' : back === 1 ? 'Replace document' : 'Replace documents'}
                </button>
              </>
            ) : (
              <>
                <span className="who who--gsp">With GSP</span>
                <p className="sstatus__title">Verification in progress</p>
                <p className="sstatus__text">Usually by {expectedBy(join.sentAt)}</p>
                <button type="button" className="btn btn--link sstatus__link" onClick={openDocs}>
                  View documents
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );

  // five fit on a phone: Earnings is still to be designed, so it stays in the sidebar only
  // phones have room for five: the new pages to look at stay in the menu on wide screens
  // Demo 1: four tabs, then More with the rest of the menu (as GSP · Finance has)
  const TABS: Section[] = ['home', 'inbox', 'courses', 'applications'];
  const tabs = NAV.filter((n) => TABS.includes(n.key));
  const tabbar = (
    <nav className="tabbar glass" aria-label="Main">
      <GlassRim />
      <ul className="tabbar__list">
        {tabs.map((n) => {
          const active = section === n.key;
          const locked = isLocked(n.key);
          return (
            <li key={n.key}>
              <button type="button" className={`tab ${active ? 'is-active' : ''}`} aria-current={active ? 'page' : undefined} onClick={() => go(n.key)}>
                {active && <motion.span layoutId="tab-lens" className="tab__lens" transition={reduce ? { duration: 0 } : lensSpring} />}
                <span className="tab__icon">
                  <Icon name={n.icon} size={22} />
                  <AnimatePresence initial={false}>
                    {locked && (
                      <motion.span className="tab__lock" key="lock" exit={{ opacity: 0, transition: { delay: 0.5, duration: 0.2 } }}>
                        <Padlock size={10} />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </span>
                <span className="tab__label">
                  {n.short}
                  {locked && <span className="vh">{access === 'setup' ? ', opens once you’ve finished registering' : ', opens after verification'}</span>}
                </span>
              </button>
            </li>
          );
        })}
        <TabMore items={NAV.filter((n) => !TABS.includes(n.key))} active={section} onGo={go} />
      </ul>
    </nav>
  );

  const instPage: PageProps = { db, set: setDb, focus: ifocus?.section === section ? ifocus : null, navKey, open: openInst, say, scrollTop, me: GSP_USER.name };
  const content =
    section === 'home' || section === 'earnings' ? (
      <Home acc={{ ...acc, first: GSP_USER.first }} join={join} access={access} manager={manager} onDocs={openDocs} go={go} scrollTop={scrollTop} startKey={start?.key} />
    ) : isLocked(section) && join ? (
      <LockedSection section={section} join={join} onDocs={openDocs} go={go} />
    ) : section === 'dashboards' ? (
      <Dashboards role={'gsp-team'} me={GSP_USER.name} email={GSP_USER.email} apps={apps} students={students} courses={db.courses} ips={db.ips} say={say}  onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id } })} onOpenApps={(ids, title) => jumpTo({ section: 'applications', app: { only: { ids, title } } })} />
    ) : section === 'work' ? (
      <MyWork apps={apps} onReassignApp={(id, who) => setApps((xs) => xs.map((x) => (x.id === id ? { ...x, officer: who } : x)))} />
    ) : section === 'inbox' ? (
      <MailInbox box={mailbox} setBox={setMailbox} me={GSP_USER} apps={apps} students={students} navKey={navKey} onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id } })} />
    ) : section === 'profile' ? (
      // 6 Nov: the signed-in officer's account, as in every GSP role (the agency's Profile isn't Admissions')
      <AccountPage name={GSP_USER.name} org={`${GSP_USER.org} · ${GSP_USER.role}`} email={GSP_USER.email} onSignOut={onSignOut} team={`${GSP_USER.org} · ${GSP_USER.role}`} />
    ) : section === 'rps' ? (
      <RecruitmentPartners rps={rps} setRps={setRps} mps={mps} link={() => undefined} focus={focus?.section === 'rps' ? focus : null} navKey={navKey} open={openRecord} say={say} scrollTop={scrollTop} me={GSP_USER.name} onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id } })} />
    ) : section === 'universities' ? (
      <Universities {...instPage} />
    ) : section === 'catalogue' ? (
      <Catalogue {...instPage} />
    ) : section === 'students' ? (
      <Students
        list={studentsView}
        set={setStudents}
        team={team}
        me={acc.name}
        nationality={join?.form.country || 'India'}
        start={begin?.section === 'students' ? { key: begin.key, add: begin.add, open: begin.open, tab: begin.tab } : undefined}
        navKey={navKey}
        scrollTop={scrollTop}
        onFindCourses={(s) => {
          // the search takes the student's country and state, which decide what they can apply to
          setSearch((p) => ({ ...p, need: { ...p.need, country: s.country || s.nationality, state: s.state }, student: fullName(s), studentId: s.id, shortlist: s.shortlist ?? [], shown: 20 }));
          go('courses');
        }}
        onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id } })}
        onNewApp={(s, courseId) => jumpTo({ section: 'applications', app: { add: { studentId: s.id, courseId } } })}
        appList={apps}
        onCreateApp={(a) => setApps((l) => [a, ...l])}
      />
    ) : section === 'commlines' ? (
      <CommLinesPage apps={apps} students={students} setApps={setApps} me={GSP_USER.name} email={GSP_USER.email} say={say} onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id, tab: 'commission' } })} />
    ) : section === 'applications' ? (
      <MailboxContext.Provider value={mailbox}>
        <Applications
          apps={apps}
          setApps={setApps}
          desks={desks}
          setDesks={setDesks}
          students={studentsView}
          setStudents={setStudents}
          team={team}
          me={acc.name}
          agency={acc.agency}
          start={begin?.section === 'applications' && begin.app ? { key: begin.key, ...begin.app } : undefined}
          navKey={navKey}
          scrollTop={scrollTop}
          onOpenStudent={(id, tab) => jumpTo({ section: 'students', open: id, tab: tab ?? 'personal' })}
          nationality={join?.form.country || 'India'}
          onFindCourses={() => go('courses')}
        />
      </MailboxContext.Provider>
    ) : section === 'courses' ? (
      <FindCourses
        s={search}
        set={setSearch}
        canApply={access === 'all'}
        agency={acc.agency}
        onApply={(c) => jumpTo({ section: 'applications', app: { add: { courseId: c.id, studentId: search.studentId } } })}
        students={access === 'all' ? studentsView : []}
        home={{ country: join?.form.country || 'India', state: join?.form.state || '' }}
        onShortlist={(id, ids) => setStudents((l) => l.map((x) => (x.id === id ? { ...x, shortlist: ids } : x)))}
        onOpenShortlist={(id) => jumpTo({ section: 'students', open: id, tab: 'shortlist' })}
        from={{ org: 'upGrad GSP', name: GSP_USER.name, email: GSP_USER.email }}
      />
    ) : (
      <LaterSection section={section} />
    );

  return (
    <>
      <AppShell
        brand={['GSP', 'Admissions']}
        inert={docsOpen}
        sidebar={sidebar}
        footer={<AccountMenu name={GSP_USER.name} org={`${GSP_USER.org} · ${GSP_USER.role}`} email={GSP_USER.email} onSignOut={onSignOut} />}
        tools={<ThemeToggle />}
        corner={inbox.corner}
        topEnd={
          <div className="topend">
            {inbox.top}
            <ThemeToggle />
            <button
              type="button"
              className={`topend__me ${section === 'profile' ? 'is-active' : ''}`}
              aria-label={`Profile: ${GSP_USER.name}, ${GSP_USER.org}`}
              aria-current={section === 'profile' ? 'page' : undefined}
              onClick={() => go('profile')}
            >
              {initials}
            </button>
          </div>
        }
        tabbar={tabbar}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${section}:${isLocked(section) ? 'locked' : ''}:${phase}`}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease }}
          >
            <AccessProvider hide={HIDE}>
              <ViewOnlyProvider on={VIEW.includes(section)}>
                {VIEW.includes(section) && <ViewOnlyNote page>View only: Admissions can look at this page, not change it.</ViewOnlyNote>}
                {content}
              </ViewOnlyProvider>
            </AccessProvider>
          </motion.div>
        </AnimatePresence>
        <p className="vh" role="status" id="portal-announce">
          {announce}
        </p>
      </AppShell>
      {inbox.toast}
      <Toast msg={msg} />
      {/* Demo 1: GSP can't upload or change an RP's documents, only look (and send back, on RP Ops' record) */}
      {join && <DocumentsSheet open={docsOpen} onClose={() => setDocsOpen(false)} join={join} manager={manager} />}
    </>
  );
}
