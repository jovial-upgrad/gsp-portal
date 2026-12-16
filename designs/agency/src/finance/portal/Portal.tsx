import { useEffect, useMemo, useRef, useState } from 'react';
import { mentionNotes, useThreadMentions } from '../../data/threadMentions';
import { gspApplications, gspStudents, withAll } from '../../data/partnerApps';
import { useLineLink } from '../../finance/commission/lineLink';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AppShell } from '../../shell/AppShell';
import { ThemeToggle } from '../../components/ThemeToggle';
import { GlassRim } from '../../components/GlassRim';
import { AccountMenu } from '../../components/AccountMenu';
import { Icon } from '../../components/Icon';
import type { Account } from '../../screens/signin/model';
import type { SignupState } from '../../screens/signup/model';
import { DASH_AFTER, EDIT, GROUPS, HIDE, NAV as MENU, SHOW, TABS, groupOf, type NavGroup, type NavItem, type Section } from './model';
import { Flyout } from '../../admin/portal/Flyout';
import { Dashboards } from '../../insights/Dashboards';
import { useDashMenu } from '../../insights/nav';
import { MyWork } from '../work/MyWork';
import { FinanceHome, type WorkStart } from '../work/Home';
import { TabMore } from '../../shell/TabMore';
import { QUEUES, TEAM_OF, leadsQueue } from '../work/data';
import { TASK_STATUSES, commHits, commRuleOf } from '../commission/work';
import type { LinesStart } from '../commission/Overview';
import { liveIwTasks, type IwTask } from '../work/data';
import { panelFor } from '../work/panels';
import { CommOverview } from '../commission/Overview';
import type { TaskLink } from '../work/data';
import { useCfg } from '../../admin/data/cfg';
import { ROLES as PROTO_ROLES } from '../../proto/roles';
/**
 * 17 Nov: Finance edits commission Key details (Contract details) when GSP · Admin's permissions give its role Edit on
 * them. 16 Dec: read from Admin's live permissions, by the role's own column (it read a column name that doesn't exist,
 * so Finance never got the pencils).
 */
const FINANCE_ROLE = PROTO_ROLES.find((r) => r.key === 'gsp-finance')?.label ?? '';
import { AccessProvider, ViewOnlyNote, ViewOnlyProvider } from '../../proto/viewOnly';
// GSP · Institution's own pages, as GSP · Admin uses them: a change there shows here too
import { FindCourses } from '../../institution/courses/FindCourses';
import { newSearch, runSearch, setCatalogue, type CourseSearch } from '../../institution/courses/search';
import { Students } from '../../institution/students/Students';
import { fullName, teamFor, type Student } from '../../data/students';
import type { AddState } from '../../institution/students/form';
import type { RecordTab } from '../../institution/students/StudentRecord';
import { Applications, type AppsStart } from '../../institution/applications/Applications';
import { studentApps, type Application } from '../../data/applications';
import { useLinkedData } from '../../proto/link';
import { useInbox } from '../../screens/portal/Inbox';
import type { NoteTarget } from '../../data/inbox';
import type { Desk } from '../../institution/applications/desk';
import { FIN_USER as GSP_USER } from '../user';
import { GSP_USER as INSTITUTION_USER, signInAs as actAsInInstitution } from '../../institution/user';
import { sampleDb } from '../../institution/data/store';
import { Universities } from '../../institution/records/Universities';
import { Catalogue } from '../../institution/records/Catalogue';
import { InstitutionPartners } from '../../institution/records/InstitutionPartners';
import type { Focus, PageProps, Target } from '../../institution/portal/model';
import { forSearch, searchable } from '../../institution/data/catalogue';
// RP Ops' own pages (4 Nov): its Recruitment partners and Master Partners, changed together when an RP is linked
import { RecruitmentPartners } from '../../rpops/records/RecruitmentPartners';
import { MasterPartners } from '../../rpops/records/MasterPartners';
import { sampleOps, type OpsRp } from '../../rpops/records/data';
import { sampleMps, type MasterPartner } from '../../rpops/records/masters';
import type { OpsFocus, OpsTarget } from '../../rpops/records/parts';
import { nowIso, todayIso } from '../../institution/data/records';
import '../../rpops/records/rpops.css';
import { AccountPage } from '../../institution/records/Account';
import { Toast } from '../../institution/records/parts';
import { MailInbox } from '../../mailbox/MailInbox';
import { MailboxContext } from '../../mailbox/LinkedMail';
import { sampleMailbox, type Mailbox } from '../../data/mailbox';
// 9 Nov (Jovial): Commissions' own pages, and the commission store every role reads
import { Setup, type SetupStart } from '../commission/Setup';
import { CommLanding } from '../commission/Landing';
import { Lines } from '../commission/Lines';
import { CommNavProvider, type CommNav } from '../commission/parts';
import { commNotes } from '../commission/engine';
import { ctxUnis, rpName as commRpName, useComm, useLines, whoIs } from '../commission/store';
import type { Note } from '../../data/inbox';
import { chatMentionNotes } from '../commission/mentions';
import '../../screens/signup/signup.css';
import '../../screens/portal/portal.css';
import '../../institution/institution.css';
import { usePublishApps } from '../../components/AppCounts';
import { usePageLink } from '../../proto/pageLink';

/** S23: every page this portal has, for its address (the menu's, and the account page). */
const PAGES: readonly string[] = [...new Set([...MENU.map((n) => n.key as string), 'dashboards', 'profile'])];

const ease = [0.2, 0.8, 0.2, 1] as const;
const lensSpring = { type: 'spring', stiffness: 520, damping: 40, mass: 0.9 } as const;

/** A review state can open the portal on a section: with a course search made, or with students and the add form. */
export type PortalStart = {
  key: string;
  /** Other roles' states can name pages Finance doesn't have (Earnings): they open Home. */
  section: Section | 'earnings';
  search?: CourseSearch;
  students?: Student[];
  add?: AddState | true;
  open?: string;
  tab?: RecordTab;
  apps?: Application[];
  app?: Omit<AppsStart, 'key'>;
};
const FIRST: Section = 'home';
const sectionOf = (s?: PortalStart['section']): Section => (!s || s === 'earnings' ? FIRST : s);

/**
 * GSP · Finance's portal (Nesil, 6 Nov): GSP · Institution's pages, without Announcements, with RP Ops' Recruitment
 * partners and Master Partners. Finance uses Inbox, My work (its own queue), Students (a student's documents only
 * looked at) and Course search (no commission); it looks at the rest, where only commission can be changed: an
 * application's Commission tab (its Chat, Mail, Documents and Submission are left out), a recruitment partner's and a
 * Master Partner's. Universities are all to look at, QS ranking left out (Finance, 2 Dec: Scholarships, Territory,
 * and Submission and contacts too).
 * Signed in as Rhythm Jain, GSP · Finance; the shared pages act as Rhythm while it's open.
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
  const [cfg] = useCfg();
  const KEYS_EDIT = cfg.perms['Commission Key details']?.[FINANCE_ROLE] === 'E';
  // the shared pages act as GSP · Institution's signed-in person: while RP Ops is open, that's Rohan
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
  const country = join?.form.country || 'India';
  const [search, setSearch] = useState<CourseSearch>(() => start?.search ?? newSearch(country, join?.form.state || ''));
  const [students, setStudents] = useState<Student[]>(() => withAll(gspStudents(acc.name), start?.students));
  const [apps, setApps] = useState<Application[]>(() => withAll(gspApplications(), start?.apps));
  usePublishApps(apps, students);
  const [desks, setDesks] = useState<Record<string, Desk>>({});
  const studentsView = useMemo(() => students.map((s) => ({ ...s, apps: studentApps(apps, s.id) })), [students, apps]);
  const [mailbox, setMailbox] = useState<Mailbox>(() => sampleMailbox('finance', apps, students, GSP_USER));
  const team = teamFor(acc.name);

  // the catalogue course search reads; RP Ops' recruitment partners and Master Partners; changes stay in this portal
  const [db, setDb] = useState(sampleDb);
  // GSP · Institution's records pages (institution partners, universities, courses, Home's queue) open their records this way
  const [ifocus, setIfocus] = useState<Focus | null>(null);
  const [rps, setRps] = useState<OpsRp[]>(sampleOps);
  const [mps, setMps] = useState<MasterPartner[]>(sampleMps);
  const [focus, setFocus] = useState<OpsFocus | null>(null);
  const [msg, setMsg] = useState<{ text: string; key: number } | null>(null);
  const say = (text: string) => setMsg({ text, key: Date.now() });
  // Setup, opened on a tab (and a record's form) from a Commission tab's Edit in Setup
  const [setupStart, setSetupStart] = useState<SetupStart | undefined>();
  // 1 Dec: a My work task opens Commission lines on its lines
  const [linesStart, setLinesStart] = useState<LinesStart | undefined>();
  // QA round 3 (S13): Home opens My work on a queue, a view or a task
  const [workStart, setWorkStart] = useState<WorkStart | undefined>();
  useEffect(() => {
    if (section !== 'lines') setLinesStart(undefined);
  }, [section]);
  const comm = useComm();
  const lines = useLines(apps, students);
  // N17: an RP sent an invoice, to the Finance queue's members (bell)
  // N28 (Jovial, 3 Dec): a university's chat message about commission, to the people in the settings' queue (no task)
  const commExtra = useMemo<Note[]>(
    () => [
      ...commNotes(comm, lines, commRpName, undefined, ctxUnis()).filter((n) => n.to === 'finance').map((n): Note => ({ id: n.id, kind: 'system', title: n.title, text: n.text, at: n.at, read: n.at < Date.now() - 2 * 86_400_000 })),
      ...chatMentionNotes(apps, students, comm.settings, GSP_USER.name),
    ],
    [comm, lines, apps, students],
  );

  // the bell and the megaphone, as in every role
  const ownAnns = useMemo(() => ({ list: db.anns, names: Object.fromEntries(db.unis.map((u) => [u.id, u.name])) }), [db.anns, db.unis]);
  // Jovial, 4 Dec: @mentions in record threads, on this person's bell
  const threadMentions = useThreadMentions();
  const myMentions = useMemo(() => mentionNotes(threadMentions, GSP_USER.name), [threadMentions]);
  const inbox = useInbox({
    role: 'gsp',
    access: 'all',
    agency: acc.agency,
    country,
    apps,
    students,
    anns: ownAnns,
    extra: [...myMentions, ...commExtra],
    onOpen: (t) => openNote(t),
    onCourses: (uni) => {
      setSearch((p) => runSearch({ ...newSearch(p.need.country, p.need.state), text: uni }));
      go('courses');
    },
  });
  useLinkedData(apps, setApps, students, setStudents, inbox.onIncoming);
  // Course search reads the catalogue as the Institution Team keeps it
  const catalogue = useMemo(() => {
    const ip = new Map(db.ips.map((p) => [p.id, p]));
    const unis = new Map(db.unis.filter((u) => u.status === 'Live').map((u) => [u.id, forSearch(u, ip.get(u.ip))]));
    const courses = db.courses.filter((c) => searchable(c) && unis.has(c.uni.id) && unis.get(c.uni.id)!.campuses.some((x) => x.name === c.campus.name)).map((c) => ({ ...c, uni: unis.get(c.uni.id)! }));
    return { courses, unis: [...unis.values()] };
  }, [db.ips, db.unis, db.courses]);
  setCatalogue(catalogue.courses, catalogue.unis, db.anns);

  // moving between sections with something open; a review state's opening counts once (as in RP Admin)
  const [jump, setJump] = useState<PortalStart | undefined>();
  const [moved, setMoved] = useState(false);
  const begin = jump ?? (moved ? undefined : start);
  const seenStart = useRef(start?.key);
  useEffect(() => {
    if (!start || start.key === seenStart.current) return;
    seenStart.current = start.key;
    setJump(undefined);
    setMoved(false);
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
    if (lineLink && deepLink.current) setSection('lines');
    deepLink.current = false;
  }, [lineLink]);
  const go = (k: Section) => {
    setJump(undefined);
    setSetupStart(undefined);
    setWorkStart(undefined);
    setMoved(true);
    setSection(k);
    setFocus(null);
    setIfocus(null);
    setNavKey((n) => n + 1);
    scrollTop();
  };
  // S23 (QA, 2 Dec): the address follows the page, so links and the back button work
  usePageLink(section, PAGES, (p) => go(p as Section));
  // 3 Dec: Dashboards is in the menu while Admin's dashboard access gives this person a section
  const { nav: NAV, on: dashOn } = useDashMenu<NavItem>(MENU, DASH_AFTER, 'gsp-finance', GSP_USER.email, {});
  useEffect(() => {
    if (section === 'dashboards' && !dashOn) go(FIRST);
  }, [section, dashOn]); // eslint-disable-line react-hooks/exhaustive-deps
  const openNote = (t: NoteTarget) => {
    if ('app' in t) jumpTo({ section: 'applications', app: { open: t.app, tab: t.tab } });
    else if ('student' in t) jumpTo({ section: 'students', open: t.student, tab: 'personal' });
    else go(t.page === 'profile' ? 'profile' : FIRST);
  };
  // a recruitment partner's page opens its Master Partner, and a Master Partner's its RPs
  const openRecord = (t: OpsTarget) => {
    setJump(undefined);
    setMoved(true);
    setSection(t.section);
    setFocus({ ...t, key: Date.now() });
    scrollTop();
  };
  // a university, course or institution partner (Announcements isn't Finance's; RPs are RP Ops' pages here)
  const openInst = (t: Target) => {
    if (t.section === 'announcements' || t.section === 'rps') return;
    setJump(undefined);
    setMoved(true);
    setSection(t.section);
    setIfocus({ ...t, key: Date.now() });
    scrollTop();
  };
  // Finance, 1 Dec: a task opens the record it's about
  const openLink = (l: TaskLink) => {
    if (l.kind === 'application') jumpTo({ section: 'applications', app: { open: l.id } });
    else if (l.kind === 'rp') openRecord({ section: 'rps', id: l.id });
    else openInst({ section: l.kind === 'ip' ? 'ips' : l.kind === 'course' ? 'courses' : 'universities', id: l.id } as Target);
  };
  /** Link an RP to a Master Partner, or unlink it (null): the RP's Logs and both Master Partners' Logs say so. */
  const link = (rpId: string, mpId: string | null) => {
    const r = rps.find((x) => x.id === rpId);
    if (!r || (r.mp ?? null) === mpId) return;
    const was = mps.find((m) => m.id === r.mp);
    const to = mps.find((m) => m.id === mpId);
    const me = GSP_USER.name;
    const at = nowIso();
    setRps((l) =>
      l.map((x) =>
        x.id === rpId
          ? { ...x, mp: mpId ?? undefined, mpSince: mpId ? todayIso() : undefined, log: [...x.log, { at: Date.now(), what: to ? `Linked to ${to.name} (Master Partner) by ${me}` : `Unlinked from ${was?.name ?? 'its Master Partner'} by ${me}` }] }
          : x,
      ),
    );
    setMps((l) =>
      l.map((m) =>
        m.id === mpId || m.id === was?.id
          ? { ...m, last: { by: me, at }, log: [...m.log, { id: `mpl-${Date.now()}-${m.id}`, at, by: me, part: 'rps', what: `${m.id === mpId ? 'Linked' : 'Unlinked'} ${r.name} (${r.code})` }] }
          : m,
      ),
    );
  };
  /** Commissions' way from a Commission tab to Setup, and from Setup to an RP's Commission tab. */
  const commNav: CommNav = {
    setup: (tab, open) => {
      setSetupStart({ tab, open, key: Date.now() });
      setJump(undefined);
      setMoved(true);
      setSection('setup');
      setNavKey((n) => n + 1);
      scrollTop();
    },
    rp: (id) => openRecord({ section: 'rps', id, tab: 'commission' }),
    ip: (id) => openInst({ section: 'ips', id, tab: 'documents' } as Target),
  };
  const initials = GSP_USER.name.split(' ').map((p) => p[0]).slice(0, 2).join('');
  const org = `${GSP_USER.org} · ${GSP_USER.role}`;

  const [fly, setFly] = useState<{ key: string; el: HTMLElement } | null>(null);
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
  // Jovial, 14 Dec: Commissions and Partners are groups: each opens its pages in a small menu beside the sidebar, and the
  // group holding the page on screen wears the lens (as GSP · Admin's)
  const groups: NavGroup[] = GROUPS.map((g) => ({ key: g.key, label: g.label, icon: g.icon, items: NAV.filter((n) => g.keys.includes(n.key)) })).filter((g) => g.items.length);
  const groupBtn = (g: NavGroup) => {
    const here = g.items.some((i) => i.key === section);
    const open = fly?.key === g.key;
    return (
      <li key={`g-${g.key}`}>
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
    );
  };
  const sidebar = (
    <nav aria-label="Main">
      <ul className="pnav">
        {NAV.map((n) => {
          const g = groupOf(n.key);
          if (!g) return item(n);
          const grp = groups.find((x) => x.key === g.key);
          return grp && grp.items[0].key === n.key ? groupBtn(grp) : null;
        })}
      </ul>
      <Flyout
        group={groups.find((g) => g.key === fly?.key) ?? null}
        anchor={fly?.el ?? null}
        section={section}
        onPick={(k) => {
          setFly(null);
          go(k);
        }}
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

  const records = { focus: focus?.section === section ? focus : null, navKey, open: openRecord, say, scrollTop, me: GSP_USER.name };
  const page: PageProps = { db, set: setDb, focus: ifocus?.section === section ? ifocus : null, navKey, open: openInst, say, scrollTop, me: GSP_USER.name };
  const appsByUni = useMemo(() => {
    const m: Record<string, number> = {};
    apps.forEach((a) => {
      const id = db.courses.find((c) => c.id === a.courseId)?.uni.id;
      if (id) m[id] = (m[id] ?? 0) + 1;
    });
    return m;
  }, [apps, db.courses]);
  // Jovial with the commissions team, 2 Dec: My work's tasks come from the rules over the page's own records, live
  const liveTasks = useMemo(() => liveIwTasks(apps, students, comm), [apps, students, comm]);
  const panelCtx = {
    comm,
    apps,
    students,
    res: lines,
    who: whoIs(GSP_USER.name, GSP_USER.email),
    say,
    openLines: (side: 'uni' | 'rp', who: string[], statuses: string[]) => (setLinesStart({ side, who, statuses, key: Date.now() }), go('lines')),
    openApp: (id: string, tab?: 'chat' | 'commission') => jumpTo({ section: 'applications', app: { open: id, tab } }),
    openUniIp: (uni: string) => {
      const ip = ctxUnis().find((u) => u.id === uni)?.ip;
      if (ip) openInst({ section: 'ips', id: ip });
    },
    db: { ips: db.ips, unis: db.unis },
    leads: (q: string) => leadsQueue(q, GSP_USER.name),
    openTerms: (uni: string) => (setSetupStart({ tab: 'terms', open: uni, key: Date.now() }), setJump(undefined), setMoved(true), setSection('setup'), setNavKey((n) => n + 1), scrollTop()),
  };
  // 1 Dec (Jovial with the commissions team): each commission task opens the lines or the record it's about
  const openTask = (t: IwTask): (() => void) | null => {
    const k = commRuleOf(t.rule);
    if (k) {
      const hit = commHits(t.rule, comm, apps, students).find((h) => `${t.rule}-${h.key}` === t.id);
      if (!hit) return null;
      const [kind, ...rest] = hit.keep.split(':');
      const id = rest.join(':');
      const who = kind === 'rp' ? [id] : id.startsWith('uni:') ? [id.slice(4)] : ctxUnis().filter((u) => u.ip === id).map((u) => u.id);
      const statuses = TASK_STATUSES[k];
      // work with no stage of its own (setup to fix, invoices to check…) is done in the task's panel
      if (!statuses) return null;
      return () => (setLinesStart({ side: kind === 'rp' ? 'rp' : 'uni', who, statuses: [...statuses], key: Date.now() }), go('lines'));
    }
    const rest = t.id.slice(t.rule.length + 1);
    if (t.rule === 'T80' || t.rule === 'T97') return () => openRecord({ section: 'rps', id: rest, tab: 'commission' });
    if (t.rule === 'T81') return () => panelCtx.openTerms(rest);
    if (t.rule === 'T96') return () => (setSetupStart({ tab: 'terms', key: Date.now() }), go('setup'));
    return null;
  };
  const lineHost = lineLink && section !== 'lines' && !deepLink.current ? <Lines windowOnly apps={apps} students={students} setApps={setApps} who={whoIs(GSP_USER.name, GSP_USER.email)} say={say} onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id, tab: 'commission' } })} /> : null;
  const content =
    section === 'home' ? (
      <FinanceHome
        first={GSP_USER.first}
        me={GSP_USER.name}
        tasks={liveTasks}
        res={lines}
        toCheck={comm.rpInvoices.filter((i) => i.state === 'To check').length}
        onWork={(w) => {
          go('work');
          setWorkStart({ ...w, key: Date.now() });
        }}
        onLines={(sd, st) => (setLinesStart({ side: sd, who: [], statuses: st, key: Date.now() }), go('lines'))}
      />
    ) : section === 'work' ? (
      // a T80 or T81 task closes once its record is saved in Setup
      <MyWork
        tasks={liveTasks}
        top={<CommOverview res={lines} toCheck={comm.rpInvoices.filter((i) => i.state === 'To check').length} onOpen={(sd, st) => (setLinesStart({ side: sd, who: [], statuses: st, key: Date.now() }), go('lines'))} />}
        panelOf={(t) => panelFor(t, panelCtx)}
        onOpen={openTask}
        onOpenLink={openLink}
        start={workStart}
      />
    ) : section === 'commission' ? (
      <CommLanding res={lines} today={todayIso()} toCheck={comm.rpInvoices.filter((i) => i.state === 'To check').length} onOpen={(sd, st) => (setLinesStart({ side: sd, who: [], statuses: st, key: Date.now() }), go('lines'))} onOpenLines={(sd, ids, title) => (setLinesStart({ side: sd, who: [], statuses: [], ids, title, key: Date.now() }), go('lines'))} />
    ) : section === 'lines' ? (
      <Lines apps={apps} students={students} setApps={setApps} start={linesStart} who={whoIs(GSP_USER.name, GSP_USER.email)} say={say} onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id, tab: 'commission' } })} />
    ) : section === 'dashboards' ? (
      <Dashboards role="gsp-finance" me={GSP_USER.name} email={GSP_USER.email} apps={apps} students={students} courses={db.courses} ips={db.ips} say={say}  onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id } })} onOpenApps={(ids, title) => jumpTo({ section: 'applications', app: { only: { ids, title } } })} onOpenLines={(ids, title, side) => (setLinesStart({ side, who: [], statuses: [], ids, title, key: Date.now() }), go('lines'))} />
    ) : section === 'setup' ? (
      <Setup page="setup" me={GSP_USER.name} say={say} start={setupStart} apps={apps} students={students} openRp={(id) => openRecord({ section: 'rps', id, tab: 'commission' })} />
    ) : section === 'inbox' ? (
      <MailInbox box={mailbox} setBox={setMailbox} me={GSP_USER} apps={apps} students={students} navKey={navKey} onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id } })} />
    ) : section === 'profile' ? (
      <AccountPage name={GSP_USER.name} org={org} email={GSP_USER.email} onSignOut={onSignOut} team={org} queues={QUEUES.filter((q) => TEAM_OF[q] && (TEAM_OF[q].leader === GSP_USER.name || TEAM_OF[q].team.includes(GSP_USER.name))).map((q) => ({ name: q, lead: TEAM_OF[q].leader === GSP_USER.name }))} />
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
    ) : (
      <RecruitmentPartners rps={rps} setRps={setRps} mps={mps} link={link} {...records} onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id } })} />
    );

  return (
    <AppShell
      brand={['GSP', 'Finance']}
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
          <AccessProvider hide={HIDE} show={KEYS_EDIT ? [...SHOW, 'app.keydetails.edit'] : SHOW}>
            <CommNavProvider nav={commNav}>
            <ViewOnlyProvider on={!EDIT.includes(section)}>
              {!EDIT.includes(section) && (
                <ViewOnlyNote page>You can view this page.</ViewOnlyNote> /* UI review A8 (8 Dec): one short line */
              )}
              {content}
              {lineHost}
            </ViewOnlyProvider>
            </CommNavProvider>
          </AccessProvider>
        </motion.div>
      </AnimatePresence>
      <Toast msg={msg} />
      {inbox.toast}
    </AppShell>
  );
}
