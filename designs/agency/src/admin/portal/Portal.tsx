import type { LinesStart } from '../../finance/commission/Overview';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { mentionNotes, useThreadMentions } from '../../data/threadMentions';
import { gspApplications, gspStudents, withAll } from '../../data/partnerApps';
import { useLineLink } from '../../finance/commission/lineLink';
import { Lines } from '../../finance/commission/Lines';
import { CommLanding } from '../../finance/commission/Landing';
import { Setup } from '../../finance/commission/Setup';
import { useComm, useLines, whoIs } from '../../finance/commission/store';
import { AccessProvider, ViewOnlyNote, ViewOnlyProvider } from '../../proto/viewOnly';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { TabMore } from '../../shell/TabMore';
import { AppShell } from '../../shell/AppShell';
import { ThemeToggle } from '../../components/ThemeToggle';
import { GlassRim } from '../../components/GlassRim';
import { AccountMenu } from '../../components/AccountMenu';
import { Icon } from '../../components/Icon';
import type { Account } from '../../screens/signin/model';
import type { SignupState } from '../../screens/signup/model';
import { GROUPS, HOME, INBOX, INBOX_AFTER, MY_WORK, NAV, TABS, type ConfigSection, type Focus, type NavItem, type PageProps, type Section, type Target } from './model';
// User modules and Institution: GSP · Institution's own pages, so a change there shows here too
import { FindCourses } from '../../institution/courses/FindCourses';
import { newSearch, runSearch, setCatalogue, type CourseSearch } from '../../institution/courses/search';
import { Students } from '../../institution/students/Students';
import { fullName, teamFor, type Student } from '../../data/students';
import type { AddState } from '../../institution/students/form';
import type { RecordTab } from '../../institution/students/StudentRecord';
import { Applications, type AppsStart } from '../../institution/applications/Applications';
import { courseOf, studentApps, type Application } from '../../data/applications';
import { useLinkedData } from '../../proto/link';
import { useInbox } from '../../screens/portal/Inbox';
import type { NoteTarget } from '../../data/inbox';
import type { Desk } from '../../institution/applications/desk';
import { GSP_USER } from '../user';
import { GSP_USER as INSTITUTION_USER, signInAs as actAsInInstitution } from '../../institution/user';
import { sampleDb } from '../../institution/data/store';
import { forSearch, searchable } from '../../institution/data/catalogue';
import { TeamHome } from '../../institution/records/Home';
import { Universities } from '../../institution/records/Universities';
import { Catalogue } from '../../institution/records/Catalogue';
import { InstitutionPartners } from '../../institution/records/InstitutionPartners';
// 18 Nov (Jovial): RP Ops' Recruitment partners and Master Partners, as GSP · Finance and Nesil's GSP · Admin have them
import { RecruitmentPartners } from '../../rpops/records/RecruitmentPartners';
import { MasterPartners } from '../../rpops/records/MasterPartners';
import { sampleOps, type OpsRp } from '../../rpops/records/data';
import { sampleMps, type MasterPartner } from '../../rpops/records/masters';
import type { OpsFocus, OpsTarget } from '../../rpops/records/parts';
import { nowIso, todayIso } from '../../institution/data/records';
import '../../rpops/records/rpops.css';
import { Announcements } from '../../institution/records/Announcements';
import { AccountPage } from '../../institution/records/Account';
import { Toast } from '../../institution/records/parts';
import { MailInbox } from '../../mailbox/MailInbox';
import { MailboxContext } from '../../mailbox/LinkedMail';
import { sampleMailbox, type Mailbox } from '../../data/mailbox';
import { ConfigPage, useCfg } from '../config/ConfigPage';
// 18 Nov (Jovial): the dashboards; 3 Dec: one page for every role, showing what the dashboard access allows
import { Dashboards, useDashAccess } from '../../insights/Dashboards';
import { openPermissionsOn } from '../config/Roles';
import { allowed } from '../../insights/access';
import '../../insights/insights.css';
import { Flyout } from './Flyout';
import '../../screens/signup/signup.css';
import '../../screens/portal/portal.css';
// GSP · Institution's styles, shared; GSP Admin's own (its menu) are in ../admin.css
import '../../institution/institution.css';
import '../admin.css';
import { usePublishApps } from '../../components/AppCounts';
import { usePageLink } from '../../proto/pageLink';

/** S23: every page this portal has, for its address (the menu's, and the account page). */
const PAGES: readonly string[] = [...new Set([...NAV.map((n) => n.key as string), 'profile'])];

const ease = [0.2, 0.8, 0.2, 1] as const;

/** A review state can open the portal on a section: with a course search made, or with students and the add form. */
export type PortalStart = {
  key: string;
  /** RP Admin's states can name Earnings, which GSP Admin doesn't have: it opens Home. */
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
const CONFIG: ConfigSection[] = ['mywork', 'users', 'regions', 'permissions', 'queues', 'tasks', 'emails', 'bdm', 'currency', 'living', 'tags', 'levels', 'grades', 'english', 'routing', 'documents', 'closing', 'logs'];
const sectionOf = (s?: PortalStart['section']): Section => (!s || s === 'earnings' ? 'home' : s);

export type { Focus };

/**
 * GSP Admin's portal (GSP · Admin, 30 Oct), for GSP's admins: its configuration, and GSP · Institution's own pages
 * (User modules and Institution), in the same design and colours as every role (RP Admin's; Nesil tried teal, then
 * red and blue, and kept these). Signed in as Ishaan Verma, GSP · Admin; there's no registering or verification here.
 */
export function Portal({
  acc,
  join,
  scrollTop,
  onSignOut,
  start,
}: {
  acc: Account;
  /** The agency registration a review state carries: only its country is used, for course search. */
  join: SignupState | null;
  set?: (fn: (s: SignupState) => SignupState) => void;
  scrollTop: () => void;
  onSignOut: () => void;
  start?: PortalStart;
}) {
  const reduce = useReducedMotion();
  // the application pages are GSP · Institution's and act as its signed-in person: while GSP Admin is open, that's
  // Ishaan (set before anything draws), and whoever it was comes back when GSP Admin closes
  const [handBack] = useState(() => {
    const was = { ...INSTITUTION_USER };
    actAsInInstitution({ ...GSP_USER });
    return was;
  });
  useEffect(
    () => () => {
      actAsInInstitution({ ...handBack });
    },
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const [section, setSection] = useState<Section>(sectionOf(start?.section));
  // a group's pages open in a small menu beside the sidebar
  const [fly, setFly] = useState<{ key: string; el: HTMLElement } | null>(null);
  const country = join?.form.country || 'India';
  const [search, setSearch] = useState<CourseSearch>(() => start?.search ?? newSearch(country, join?.form.state || ''));
  const [students, setStudents] = useState<Student[]>(() => withAll(gspStudents(acc.name), start?.students));
  const [apps, setApps] = useState<Application[]>(() => withAll(gspApplications(), start?.apps));
  // Jovial, 14 Dec: Commissions › Commission overview, as GSP · Finance has it
  const comm = useComm();
  const commRes = useLines(apps, students);
  usePublishApps(apps, students);
  const [desks, setDesks] = useState<Record<string, Desk>>({});
  const studentsView = useMemo(() => students.map((s) => ({ ...s, apps: studentApps(apps, s.id) })), [students, apps]);
  // the Inbox: every shared inbox is connected for an admin to start with
  const [mailbox, setMailbox] = useState<Mailbox>(() => sampleMailbox('admin', apps, students, GSP_USER));
  const team = teamFor(acc.name);

  // the records the team keeps; its changes stay in this portal
  const [db, setDb] = useState(sampleDb);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [rps, setRps] = useState<OpsRp[]>(sampleOps);
  const [mps, setMps] = useState<MasterPartner[]>(sampleMps);
  const [opsFocus, setOpsFocus] = useState<OpsFocus | null>(null);
  const [msg, setMsg] = useState<{ text: string; key: number } | null>(null);
  const say = (text: string) => setMsg({ text, key: Date.now() });
  // what GSP Admin configures, with its log
  const [cfg, setCfg] = useCfg();
  // 3 Dec: the dashboard sections the menu lists, from Admin's dashboard access (GSP · Admin has them all)
  const dash = useDashAccess('gsp-admin', GSP_USER.email);
  const groups = useMemo(() => {
    const ok = new Set(allowed(dash).map((x) => x.key));
    return GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !i.dash || ok.has(i.dash)) })).filter((g) => g.items.length);
  }, [dash]);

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
  // Jovial, 2 Dec: a link to a commission line (#line/<ID>) opens Commission lines, which opens that line's window
  // QA r3b (N2): only a link the portal opens on goes to Commission lines; a line opened from a page (a My work task's
  // panel) opens its window over that page, and closing it returns there
  const lineLink = useLineLink();
  const deepLink = useRef(!!lineLink);
  useEffect(() => {
    if (lineLink && deepLink.current) setSection('commlines');
    deepLink.current = false;
  }, [lineLink]);
  // 15 Dec (Jovial): a dashboard amount opens Commission lines on exactly its lines
  const [dashLines, setDashLines] = useState<LinesStart | undefined>();
  useEffect(() => {
    if (section !== 'commlines') setDashLines(undefined);
  }, [section]);
  const go = (k: Section) => {
    setFly(null);
    setSection(k);
    setFocus(null);
    setNavKey((n) => n + 1);
    scrollTop();
  };
  // S23 (QA, 2 Dec): the address follows the page, so links and the back button work
  usePageLink(section, PAGES, (p) => go(p as Section));
  const openNote = (t: NoteTarget) => {
    if ('app' in t) jumpTo({ section: 'applications', app: { open: t.app } });
    else if ('student' in t) jumpTo({ section: 'students', open: t.student, tab: 'personal' });
    else go(t.page === 'profile' ? 'profile' : 'home');
  };
  const openRecord = (t: Target) => {
    // an RP opened from Home or another record opens RP Ops' page for it (18 Nov)
    if (t.section === 'rps') return openOps({ section: 'rps', id: t.id, tab: t.tab });
    setSection(t.section);
    setFocus({ ...t, key: Date.now() });
    scrollTop();
  };
  // a recruitment partner's page opens its Master Partner, and a Master Partner's its RPs
  const openOps = (t: OpsTarget) => {
    setSection(t.section);
    setOpsFocus({ ...t, key: Date.now() });
    scrollTop();
  };
  /** Link an RP to a Master Partner, or unlink it (null): the RP's Logs and both Master Partners' Logs say so. */
  const link = (rpId: string, mpId: string | null) => {
    const r = rps.find((x) => x.id === rpId);
    if (!r || (r.mp ?? null) === mpId) return;
    const was = mps.find((m) => m.id === r.mp);
    const to = mps.find((m) => m.id === mpId);
    const me = GSP_USER.name;
    const at = nowIso();
    setRps((l) => l.map((x) => (x.id === rpId ? { ...x, mp: mpId ?? undefined, mpSince: mpId ? todayIso() : undefined, log: [...x.log, { at: Date.now(), what: to ? `Linked to ${to.name} (Master Partner) by ${me}` : `Unlinked from ${was?.name ?? 'its Master Partner'} by ${me}` }] } : x)));
    setMps((l) => l.map((m) => (m.id === mpId || m.id === was?.id ? { ...m, last: { by: me, at }, log: [...m.log, { id: `mpl-${Date.now()}-${m.id}`, at, by: me, part: 'rps', what: `${m.id === mpId ? 'Linked' : 'Unlinked'} ${r.name} (${r.code})` }] } : m)));
  };
  const initials = GSP_USER.name.split(' ').map((p) => p[0]).slice(0, 2).join('');
  const org = `${GSP_USER.org} · ${GSP_USER.role}`;

  const item = (n: NavItem) => {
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
  };
  // Home, then the seven groups: each opens its pages in a small menu beside the sidebar; the group holding the page
  // on screen wears the lens
  const sidebar = (
    <nav aria-label="Main">
      <ul className="pnav">
        {item(HOME)}
        {item(MY_WORK)}
        {groups.map((g) => {
          const here = g.items.some((i) => i.key === section);
          const open = fly?.key === g.key;
          return (
            <Fragment key={g.key}>
            <li>
              <button
                type="button"
                className={`pnav__item pnav__group ${here ? 'is-active' : ''} ${open ? 'is-open' : ''}`}
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={(e) => {
                  const el = e.currentTarget;
                  setFly((f) => (f?.key === g.key ? null : { key: g.key, el }));
                }}
              >
                {here && <motion.span layoutId="pnav-lens" className="pnav__lens" transition={reduce ? { duration: 0 } : lensSpring} />}
                <Icon name={g.icon} size={20} />
                <span className="pnav__label">{g.label}</span>
                <Icon name="arrowRight" size={14} className="pnav__arrow" />
              </button>
            </li>
            {g.key === INBOX_AFTER && item(INBOX)}
            </Fragment>
          );
        })}
      </ul>
      <Flyout
        group={groups.find((g) => g.key === fly?.key) ?? null}
        anchor={fly?.el ?? null}
        section={section}
        onPick={go}
        onClose={(refocus) => {
          const el = fly?.el;
          setFly(null);
          if (refocus) el?.focus({ preventScroll: true });
        }}
      />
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

  const records = { focus: opsFocus?.section === section ? opsFocus : null, navKey, open: openOps, say, scrollTop, me: GSP_USER.name };
  const page: PageProps = { db, set: setDb, focus: focus?.section === section ? focus : null, navKey, open: openRecord, say, scrollTop, me: GSP_USER.name };
  const lineHost = lineLink && section !== 'commlines' && !deepLink.current ? <Lines windowOnly apps={apps} students={students} setApps={setApps} who={whoIs(GSP_USER.name, GSP_USER.email)} say={say} onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id, tab: 'commission' } })} /> : null;
  const content =
    section === 'home' ? (
      <TeamHome first={GSP_USER.first} db={db} open={openRecord} me={GSP_USER.name} />
    ) : section === 'inbox' ? (
      <MailInbox box={mailbox} setBox={setMailbox} me={GSP_USER} apps={apps} students={students} navKey={navKey} onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id } })} />
    ) : section === 'profile' ? (
      <AccountPage name={GSP_USER.name} org={org} email={GSP_USER.email} onSignOut={onSignOut} team={org} />
    ) : section === 'students' ? (
      // Jovial, 21 Dec: only GSP · Admissions changes students; GSP · Admin looks
      <ViewOnlyProvider on>
      <ViewOnlyNote page>View only: GSP · Admissions adds and edits students.</ViewOnlyNote>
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
      </ViewOnlyProvider>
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
    ) : section === 'mps' ? (
      <MasterPartners mps={mps} setMps={setMps} rps={rps} link={link} {...records} />
    ) : section === 'announcements' ? (
      <Announcements {...page} />
    ) : NAV.find((n) => n.key === section)?.dash ? (
      <Dashboards role="gsp-admin" me={GSP_USER.name} email={GSP_USER.email} apps={apps} students={students} courses={db.courses} ips={db.ips} say={say} section={NAV.find((n) => n.key === section)!.dash}  onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id } })} onOpenApps={(ids, title) => jumpTo({ section: 'applications', app: { only: { ids, title } } })} onOpenLines={(ids, title, side) => (setDashLines({ side, who: [], statuses: [], ids, title, key: Date.now() }), go('commlines' as Section))} onAccess={() => { openPermissionsOn('dash'); go('permissions' as Section); }} />
    ) : section === 'commlines' ? (
      <Lines apps={apps} students={students} setApps={setApps} start={dashLines} who={whoIs(GSP_USER.name, GSP_USER.email)} say={say} onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id, tab: 'commission' } })} />
    ) : section === 'commoverview' ? (
      <CommLanding res={commRes} today={todayIso()} toCheck={comm.rpInvoices.filter((i) => i.state === 'To check').length} onOpen={() => go('commlines')} onOpenLines={(sd, ids, title) => (setDashLines({ side: sd, who: [], statuses: [], ids, title, key: Date.now() }), go('commlines' as Section))} />
    ) : section === 'commsetup' ? (
      <Setup page="commsetup" me={GSP_USER.name} say={say} apps={apps} students={students} openRp={(id) => openRecord({ section: 'rps', id, tab: 'commission' })} />
    ) : CONFIG.includes(section as ConfigSection) ? (
      <ConfigPage section={section as ConfigSection} cfg={cfg} setCfg={setCfg} me={GSP_USER.name} say={say} courses={db.courses} />
    ) : (
      <RecruitmentPartners rps={rps} setRps={setRps} mps={mps} link={link} {...records} onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id } })} />
    );

  return (
    <AppShell
      brand={['GSP', 'Admin']}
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
          {/* 6 Nov (Nesil): GSP · Admin marks a student's primary application. Jovial, 4 Dec: Admin also adds, replaces and
              deletes the documents on universities, RPs and Master Partners (their Documents tabs). Jovial, 16 Dec: and sees an
              RP's Commission tab, as in Nesil's */}
          <AccessProvider show={['app.primary', 'mp.users.add', 'rp.status.change', 'uni.documents.edit', 'partner.documents.edit']}>
            {content}
            {lineHost}
          </AccessProvider>
        </motion.div>
      </AnimatePresence>
      <Toast msg={msg} />
      {inbox.toast}
    </AppShell>
  );
}
