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
import type { Account } from '../../screens/signin/model';
import type { SignupState } from '../../screens/signup/model';
import { NAV as MENU, DASH_AFTER, TABS, VIEW, type Focus, type PageProps, type Section, type Target } from './model';
import { Dashboards } from '../../insights/Dashboards';
import { useDashMenu } from '../../insights/nav';
import { useLinesMenu } from '../../proto/commAccess';
import { CommLinesPage } from '../../finance/commission/LinesPage';
// 6 Nov (Nesil's access sheet): RP Ops' Recruitment partners (agreements, branches and team) and Master Partners, to look at
import { RecruitmentPartners as OpsRecruitmentPartners } from '../../rpops/records/RecruitmentPartners';
import { MasterPartners } from '../../rpops/records/MasterPartners';
import { sampleOps, type OpsRp } from '../../rpops/records/data';
import { sampleMps, type MasterPartner } from '../../rpops/records/masters';
import type { OpsFocus, OpsTarget } from '../../rpops/records/parts';
import '../../rpops/records/rpops.css';
import { AccessProvider, type Feature } from '../../proto/viewOnly';
import { MyWork } from '../work/MyWork';
import { FindCourses } from '../courses/FindCourses';
import { newSearch, runSearch, setCatalogue, type CourseSearch } from '../courses/search';
import { Students } from '../students/Students';
import { fullName, teamFor, type Student } from '../../data/students';
import type { AddState } from '../students/form';
import type { RecordTab } from '../students/StudentRecord';
import { Applications, type AppsStart } from '../applications/Applications';
import { courseOf, studentApps, type Application } from '../../data/applications';
import { useLinkedData } from '../../proto/link';
import { useInbox } from '../../screens/portal/Inbox';
import type { NoteTarget } from '../../data/inbox';
import type { Desk } from '../applications/desk';
import { GSP_USER as TEAM_USER, VIEW_USER } from '../user';
import { ViewOnlyNote, ViewOnlyProvider } from '../../proto/viewOnly';

/** What GSP · Institution leaves out of the pages it shares (6 Nov access sheet; src/proto/viewOnly.tsx). */
// Jovial, 3 Dec: the Institution Team adds, replaces and deletes a university's Documents (View Only looks)
const SHOW: Feature[] = ['uni.documents.edit'];
const HIDE: Feature[] = ['courses.commission', 'app.documents', 'app.base-commission', 'mp.documents'];
import { sampleDb } from '../data/store';
import { forSearch, searchable } from '../data/catalogue';
import { TeamHome } from '../records/Home';
import { Universities } from '../records/Universities';
import { Catalogue } from '../records/Catalogue';
import { InstitutionPartners } from '../records/InstitutionPartners';
import { Announcements } from '../records/Announcements';
import { AccountPage } from '../records/Account';
import { Toast } from '../records/parts';
import { MailInbox } from '../../mailbox/MailInbox';
import { MailboxContext } from '../../mailbox/LinkedMail';
import { sampleMailbox, type Mailbox } from '../../data/mailbox';
import '../../screens/signup/signup.css';
import '../../screens/portal/portal.css';
import '../institution.css';
import { usePublishApps } from '../../components/AppCounts';
import { usePageLink } from '../../proto/pageLink';

/** S23: every page this portal has, for its address (the menu's, and the account page). */
const PAGES: readonly string[] = [...new Set([...MENU.map((n) => n.key as string), 'dashboards', 'profile'])];

const ease = [0.2, 0.8, 0.2, 1] as const;

/** A review state can open the portal on a section: with a course search made, or with students and the add form. */
export type PortalStart = {
  key: string;
  /** RP Admin's states can name Earnings, which the Institution Team doesn't have: it opens Home. */
  section: Section | 'earnings';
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
const sectionOf = (s?: PortalStart['section']): Section => (!s || s === 'earnings' ? 'home' : s);

export type { Focus };

/**
 * The Institution Team's portal (GSP · Institution, 29 Oct). GSP Team members a GSP admin gave access to collect
 * and keep the records of the institutions GSP works with: universities, their courses, the institution partners
 * GSP has agreements with, and the recruitment partners who send students. It began as a copy of GSP Team (whose
 * Students, Applications and Course search it keeps as they are) and changes here never touch GSP Team or RP
 * Admin. Signed in as Raj Shamani, GSP · Institution; there's no registering or verification here.
 */
export function Portal({
  acc,
  join,
  scrollTop,
  onSignOut,
  start,
  viewOnly = false,
}: {
  acc: Account;
  /** The agency registration a review state carries: only its country is used, for course search. */
  join: SignupState | null;
  set?: (fn: (s: SignupState) => SignupState) => void;
  scrollTop: () => void;
  onSignOut: () => void;
  start?: PortalStart;
  /** GSP · View Only (6 Nov): these pages to look at, with only Course search to use. */
  viewOnly?: boolean;
}) {
  const GSP_USER = viewOnly ? VIEW_USER : TEAM_USER;
  const reduce = useReducedMotion();
  const [section, setSection] = useState<Section>(sectionOf(start?.section));
  const country = join?.form.country || 'India';
  const [search, setSearch] = useState<CourseSearch>(() => start?.search ?? newSearch(country, join?.form.state || ''));
  const [students, setStudents] = useState<Student[]>(() => withAll(gspStudents(acc.name), start?.students));
  const [apps, setApps] = useState<Application[]>(() => withAll(gspApplications(), start?.apps));
  usePublishApps(apps, students);
  const [desks, setDesks] = useState<Record<string, Desk>>({});
  const studentsView = useMemo(() => students.map((s) => ({ ...s, apps: studentApps(apps, s.id) })), [students, apps]);
  // the Inbox: the shared inboxes this person has connected, and their mail (kept while moving between pages)
  const [mailbox, setMailbox] = useState<Mailbox>(() => sampleMailbox('institution', apps, students, GSP_USER));
  const team = teamFor(acc.name);

  // the records the team keeps; its changes stay in this portal
  const [db, setDb] = useState(sampleDb);
  const [focus, setFocus] = useState<Focus | null>(null);
  // RP Ops' recruitment partners and Master Partners, and which one is open
  const [rps, setRps] = useState<OpsRp[]>(sampleOps);
  const [mps, setMps] = useState<MasterPartner[]>(sampleMps);
  const [ofocus, setOfocus] = useState<OpsFocus | null>(null);
  const [msg, setMsg] = useState<{ text: string; key: number } | null>(null);
  const say = (text: string) => setMsg({ text, key: Date.now() });

  // the bell and the megaphone (30 Oct): GSP's notifications, real ones from the RP while connected, and the live
  // announcements this team publishes (they stay in this role, by Nesil's 29 Oct rule)
  const ownAnns = useMemo(() => ({ list: db.anns, names: Object.fromEntries(db.unis.map((u) => [u.id, u.name])) }), [db.anns, db.unis]);
  // Jovial, 4 Dec: @mentions in record threads, on this person's bell
  const threadMentions = useThreadMentions();
  const myMentions = useMemo(() => mentionNotes(threadMentions, GSP_USER.name), [threadMentions]);
  const inbox = useInbox({
    role: 'gsp',
    extra: myMentions,
    access: 'all',
    agency: acc.agency,
    country,
    apps,
    students,
    anns: ownAnns,
    onOpen: (t) => openNote(t),
    onCourses: (uni) => {
      setSearch((p) => runSearch({ ...newSearch(p.need.country, p.need.state), text: uni }));
      go('courses');
    },
  });
  // connected to the other roles for testing (Role, beside Prototype): see proto/link.ts
  useLinkedData(apps, setApps, students, setStudents, inbox.onIncoming);
  // Course search reads the catalogue as the team keeps it: live courses at live universities and active campuses,
  // each university with its territory rules and its partner's commission
  const catalogue = useMemo(() => {
    const ip = new Map(db.ips.map((p) => [p.id, p]));
    const unis = new Map(db.unis.filter((u) => u.status === 'Live').map((u) => [u.id, forSearch(u, ip.get(u.ip))]));
    const courses = db.courses.filter((c) => searchable(c) && unis.has(c.uni.id) && unis.get(c.uni.id)!.campuses.some((x) => x.name === c.campus.name)).map((c) => ({ ...c, uni: unis.get(c.uni.id)! }));
    return { courses, unis: [...unis.values()] };
  }, [db.ips, db.unis, db.courses]);
  setCatalogue(catalogue.courses, catalogue.unis, db.anns);
  const appsByUni = useMemo(() => {
    const m: Record<string, number> = {};
    apps.forEach((a) => {
      const id = courseOf(a)?.uni.id;
      if (id) m[id] = (m[id] ?? 0) + 1;
    });
    return m;
  }, [apps]);

  // moving between sections with something open: a student's record, an application, the new application sheet
  const [jump, setJump] = useState<PortalStart | undefined>();
  const begin = jump ?? start;
  const seenStart = useRef(start?.key);
  useEffect(() => {
    if (!start || start.key === seenStart.current) return;
    seenStart.current = start.key;
    setJump(undefined);
    setSection(sectionOf(start.section));
    if (start.search) setSearch(start.search);
    if (start.students) setStudents(withAll(gspStudents(acc.name), start.students));
    if (start.apps || start.students) setApps(withAll(gspApplications(), start.apps));
    setDesks({});
  }, [start?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const jumpTo = (p: Omit<PortalStart, 'key'>) => {
    setJump({ ...p, key: `jump-${Date.now()}` });
    setSection(sectionOf(p.section));
    scrollTop();
  };

  // picking a section in the menu always lands on its first page
  const [navKey, setNavKey] = useState(0);
  const go = (k: Section) => {
    setSection(k);
    setFocus(null);
    setOfocus(null);
    setNavKey((n) => n + 1);
    scrollTop();
  };
  // S23 (QA, 2 Dec): the address follows the page, so links and the back button work
  usePageLink(section, PAGES, (p) => go(p as Section));
  // 3 Dec: Dashboards is in the menu while Admin's dashboard access gives this person a section
  const { nav: DASH_NAV, on: dashOn } = useDashMenu<(typeof MENU)[number]>(MENU, DASH_AFTER, viewOnly ? 'gsp-view' : 'institution-partner', GSP_USER.email, {})
  // Jovial, 17 Dec (V29, V32): Commission lines, for a role Permission Roles gives it to
  const NAV = useLinesMenu(DASH_NAV, 'applications');
  useEffect(() => {
    if (section === 'dashboards' && !dashOn) go('home');
  }, [section, dashOn]); // eslint-disable-line react-hooks/exhaustive-deps
  const openNote = (t: NoteTarget) => {
    if ('app' in t) jumpTo({ section: 'applications', app: { open: t.app } });
    else if ('student' in t) jumpTo({ section: 'students', open: t.student, tab: 'personal' });
    else go(t.page === 'profile' ? 'profile' : 'home');
  };
  const openOps = (t: OpsTarget) => {
    setSection(t.section);
    setOfocus({ ...t, key: Date.now() });
    scrollTop();
  };
  const openRecord = (t: Target) => {
    // recruitment partners are RP Ops' pages now (6 Nov): open the list
    if (t.section === 'rps') return go('rps');
    setSection(t.section);
    setFocus({ ...t, key: Date.now() });
    scrollTop();
  };
  const initials = GSP_USER.name.split(' ').map((p) => p[0]).slice(0, 2).join('');
  const org = `${GSP_USER.org} · ${GSP_USER.role}`;

  const sidebar = (
    <nav aria-label="Main">
      <ul className="pnav">
        {NAV.map((n) => {
          const active = section === n.key;
          return (
            <li key={n.key}>
              <button type="button" className={`pnav__item ${active ? 'is-active' : ''}`} aria-current={active ? 'page' : undefined} onClick={() => go(n.key)}>
                {active && <motion.span layoutId="pnav-lens" className="pnav__lens" transition={reduce ? { duration: 0 } : lensSpring} />}
                <Icon name={n.icon} size={20} />
                <span className="pnav__label">{n.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );

  const tabbar = (
    <nav className="tabbar glass" aria-label="Main">
      <GlassRim />
      <ul className="tabbar__list">
        {NAV.filter((n) => TABS.includes(n.key)).map((n) => {
          const active = section === n.key;
          return (
            <li key={n.key}>
              <button type="button" className={`tab ${active ? 'is-active' : ''}`} aria-current={active ? 'page' : undefined} onClick={() => go(n.key)}>
                {active && <motion.span layoutId="tab-lens" className="tab__lens" transition={reduce ? { duration: 0 } : lensSpring} />}
                <span className="tab__icon">
                  <Icon name={n.icon} size={22} />
                </span>
                <span className="tab__label">{n.short}</span>
              </button>
            </li>
          );
        })}
        <TabMore items={NAV.filter((n) => !TABS.includes(n.key))} active={section} onGo={go} />
      </ul>
    </nav>
  );

  const ops = { focus: ofocus?.section === section ? ofocus : null, navKey, open: openOps, say, scrollTop, me: GSP_USER.name };
  const page: PageProps = { db, set: setDb, focus: focus?.section === section ? focus : null, navKey, open: openRecord, say, scrollTop, me: GSP_USER.name };
  const content =
    section === 'home' ? (
      <TeamHome first={GSP_USER.first} db={db} open={openRecord} me={GSP_USER.name} overview={viewOnly ? undefined : { apps, go }} />
    ) : section === 'dashboards' ? (
      <Dashboards role={viewOnly ? 'gsp-view' : 'institution-partner'} me={GSP_USER.name} email={GSP_USER.email} apps={apps} students={students} courses={db.courses} ips={db.ips} say={say}  onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id } })} onOpenApps={(ids, title) => jumpTo({ section: 'applications', app: { only: { ids, title } } })} />
    ) : section === 'work' ? (
      <MyWork />
    ) : section === 'inbox' ? (
      <MailInbox box={mailbox} setBox={setMailbox} me={GSP_USER} apps={apps} students={students} navKey={navKey} onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id } })} />
    ) : section === 'profile' ? (
      <AccountPage name={GSP_USER.name} org={org} email={GSP_USER.email} onSignOut={onSignOut} team={org} />
    ) : section === 'students' ? (
      <Students
        list={studentsView}
        set={setStudents}
        team={team}
        me={acc.name}
        nationality={country}
        start={begin?.section === 'students' ? { key: begin.key, add: begin.add, open: begin.open, tab: begin.tab } : undefined}
        navKey={navKey}
        scrollTop={scrollTop}
        onFindCourses={(s) => {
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
          nationality={country}
          onFindCourses={() => go('courses')}
        />
      </MailboxContext.Provider>
    ) : section === 'courses' ? (
      <FindCourses
        s={search}
        set={setSearch}
        canApply
        agency={acc.agency}
        onApply={(c) => jumpTo({ section: 'applications', app: { add: { courseId: c.id, studentId: search.studentId } } })}
        students={studentsView}
        home={{ country, state: join?.form.state || '' }}
        onShortlist={(id, ids) => setStudents((l) => l.map((x) => (x.id === id ? { ...x, shortlist: ids } : x)))}
        onOpenShortlist={(id) => jumpTo({ section: 'students', open: id, tab: 'shortlist' })}
        from={{ org: 'upGrad GSP', name: GSP_USER.name, email: GSP_USER.email }}
      />
    ) : section === 'universities' ? (
      <Universities {...page} appsByUni={appsByUni} />
    ) : section === 'catalogue' ? (
      <Catalogue {...page} />
    ) : section === 'ips' ? (
      <InstitutionPartners {...page} appsByUni={appsByUni} />
    ) : section === 'announcements' ? (
      <Announcements {...page} />
    ) : section === 'mps' ? (
      <MasterPartners mps={mps} setMps={setMps} rps={rps} link={() => undefined} {...ops} />
    ) : (
      <OpsRecruitmentPartners rps={rps} setRps={setRps} mps={mps} link={() => undefined} {...ops} />
    );

  return (
    <AppShell
      brand={viewOnly ? ['GSP', 'View Only'] : ['Institution', 'Team']}
      sidebar={sidebar}
      footer={<AccountMenu name={GSP_USER.name} org={org} email={GSP_USER.email} onSignOut={onSignOut} />}
      tools={<ThemeToggle />}
      corner={inbox.corner}
      topEnd={
        <div className="topend">
          {inbox.top}
          <ThemeToggle />
          <button
            type="button"
            className={`topend__me ${section === 'profile' ? 'is-active' : ''}`}
            aria-label={`Account: ${GSP_USER.name}, ${org}`}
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
          key={section}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={{ duration: 0.22, ease }}
        >
          <AccessProvider hide={viewOnly ? ['threads.write', 'app.assign'] : HIDE} show={viewOnly ? [] : SHOW}>
            <ViewOnlyProvider on={viewOnly ? section !== 'courses' && section !== 'dashboards' : VIEW.includes(section)}>
              {viewOnly && section !== 'courses' && section !== 'profile' && section !== 'dashboards' && (
                <ViewOnlyNote page>View only: you can look at everything here. Course search is the one page you can use.</ViewOnlyNote>
              )}
              {!viewOnly && VIEW.includes(section) && <ViewOnlyNote page>View only: the Institution Team can look at this page, not change it.</ViewOnlyNote>}
              {content}
            </ViewOnlyProvider>
          </AccessProvider>
        </motion.div>
      </AnimatePresence>
      <Toast msg={msg} />
      {inbox.toast}
    </AppShell>
  );
}
