import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AppShell } from '../../shell/AppShell';
import { ThemeToggle } from '../../components/ThemeToggle';
import { GlassRim } from '../../components/GlassRim';
import { AccountMenu } from '../../components/AccountMenu';
import { Icon } from '../../components/Icon';
import { Button } from '../../components/Button';
import type { Account } from '../../screens/signin/model';
import type { SignupState } from '../../screens/signup/model';
import { sampleOps, type OpsRp } from '../../rpops/records/data';
import { cancelInvite, mpInvite, mpOfUser, mpSignIn, resendInvite, setUserOn, regionsOf, sampleMps, type MasterPartner, type MpUser } from '../../rpops/records/masters';
import { CancelInvite, UserOnOff, UserSheet, UserStatus } from '../../rpops/records/MasterPartners';
import { inviteNow, inviteSettings } from '../../data/invites';
import { Sheet } from '../../components/Sheet';
import { RecordTabs, Toast } from '../../institution/records/parts';
import { dateTimeText, nowIso, rpStatusLabel } from '../../institution/data/records';
import { dateText } from '../../institution/data/records';
import { Facts, Pill, Section as Block, type Tone } from '../../institution/records/parts';
import { ctxUnis, mpName, useComm, useLines, useMpAs } from '../../finance/commission/store';
import { commNotes } from '../../finance/commission/engine';
import { systemEmail } from '../../data/systemEmails';
import { InboxButtons } from '../../screens/portal/Inbox';
import type { Note } from '../../data/inbox';
import { mpCommEmail } from '../../rpops/records/MpCommEmail';
import { MpEarningTiles } from '../../finance/commission/MpEarnings';
import { Earnings } from '../../finance/commission/Earnings';
import { MpCommEmail } from '../../rpops/records/MpCommEmail';
type MpTileKey = Parameters<Parameters<typeof MpEarningTiles>[0]['onPick']>[0];
import { HIDE, NAV, TABS, type NavItem, type ProfileTab, type Section } from './model';
import { Students } from '../../screens/students/Students';
import { Applications, type AppsStart } from '../../screens/applications/Applications';
import { FindCourses } from '../../screens/courses/FindCourses';
import { newSearch, type CourseSearch } from '../../screens/courses/search';
import { fullName, type Member, type Student } from '../../data/students';
import { studentApps, type Application } from '../../data/applications';
import type { RecordTab } from '../../screens/students/StudentRecord';
import { gspApplications, gspStudents } from '../../data/partnerApps';
import { useLinkedData } from '../../proto/link';
import { AccessProvider } from '../../proto/viewOnly';
import { RecordDocs } from '../../components/RecordDocs';
import { PARTNER_DOC_CATEGORIES, movedDoc, newRecordDoc, type RecordDoc } from '../../data/recordDocs';
import { PartnerScopeProvider, appInScope, studentInScope, type PartnerScope } from '../scope';
import '../../screens/students/students.css';
import '../../screens/applications/applications.css';
import '../../rpops/records/rpops.css';
import '../../institution/institution.css';
import '../../screens/portal/portal.css';
import { usePageLink } from '../../proto/pageLink';

/** S23: every page this portal has, for its address (the menu's, and the account page). */
const PAGES: readonly string[] = [...new Set([...NAV.map((n) => n.key as string), 'profile'])];

const ease = [0.2, 0.8, 0.2, 1] as const;
const lensSpring = { type: 'spring', stiffness: 520, damping: 40, mass: 0.9 } as const;
const RP_TONE: Record<string, Tone> = { 'Not Activated': 'you', 'Under review': 'gsp', 'Re-upload requested': 'you', Verified: 'uni', 'Active': 'ok', Rejected: 'bad', Suspended: 'bad', Dormant: 'grey' };

/** Other roles' review states can name pages the Master Partner doesn't have: they open Home. */
export type PortalStart = { key: string; section: string };

/**
 * The Master Partner's portal (Jovial, 2 Dec): signed in as a user on a Master Partner's record (the one picked in
 * the Role panel; Jovial, 17 Dec). It sees only its own linked RPs and its own commission; it can't change its record. Its users add and
 * deactivate other users (Jovial, 2 Dec).
 */
type PortalProps = { acc: Account; join: SignupState | null; set?: (fn: (s: SignupState) => SignupState) => void; scrollTop: () => void; onSignOut: () => void; start?: PortalStart };
/** Jovial, 17 Dec: signed in as the Master Partner picked in the Role panel ("Sign in as"); picking another signs in afresh. */
export function Portal(props: PortalProps) {
  const as = useMpAs();
  return <MpPortal key={as} {...props} as={as} />;
}
function MpPortal({ onSignOut, scrollTop, start, as }: PortalProps & { as: string }) {
  const reduce = useReducedMotion();
  const [mps, setMps] = useState<MasterPartner[]>(sampleMps);
  const [pop, setPop] = useState<{ kind: 'add' } | { kind: 'invite'; u: MpUser } | { kind: 'cancel-invite'; u: MpUser } | { kind: 'user-off' | 'user-on'; u: MpUser } | null>(null);
  // Jovial, 2 Dec: Home's commission tiles open Earnings on that tile
  const [earnStart, setEarnStart] = useState<{ tile: MpTileKey; key: number } | null>(null);
  const [msg, setMsg] = useState<{ text: string; key: number } | null>(null);
  const say = (text: string) => setMsg({ text, key: Date.now() });
  const [rps] = useState<OpsRp[]>(sampleOps);
  // Jovial, 14 Dec: its RPs' students and applications, from the day each RP was linked (shared with GSP when connected)
  const [students, setStudents] = useState<Student[]>(() => gspStudents(''));
  const [apps, setApps] = useState<Application[]>(gspApplications);
  const [search, setSearch] = useState<CourseSearch>(() => newSearch('India', ''));
  const [jump, setJump] = useState<{ key: string; section: Section; open?: string; tab?: RecordTab; app?: Omit<AppsStart, 'key'> } | undefined>();
  const [navKey, setNavKey] = useState(0);
  // the signed-in user: the first active user on a record (kept by id once found)
  const [who] = useState(() => mpSignIn(sampleMps(), as)?.user.email);
  const me = useMemo(() => mpOfUser(mps, who), [mps, who]);
  const keys = NAV.map((n) => n.key) as string[];
  const [section, setSection] = useState<Section>(start && keys.includes(start.section) ? (start.section as Section) : 'home');
  const comm = useComm();
  const [profTab, setProfTab] = useState<ProfileTab>('details');
  const go = (k: Section) => {
    setJump(undefined);
    setSection(k);
    setNavKey((n) => n + 1);
    scrollTop();
  };
  const jumpTo = (p: { section: Section; open?: string; tab?: RecordTab; app?: Omit<AppsStart, 'key'> }) => {
    setJump({ ...p, key: `jump-${Date.now()}` });
    setSection(p.section);
    scrollTop();
  };
  // the scope: its linked RPs, their branches and team, from the RP records
  const linked = rps.filter((r) => r.mp === me0()?.mp.id);
  function me0() {
    return mpOfUser(mps, who);
  }
  const scope: PartnerScope = {
    org: me0()?.mp.name ?? '',
    rps: linked.map((r) => ({
      name: r.name,
      since: r.mpSince ?? '',
      branches: r.branches.map((b) => ({ id: b.id, name: b.head ? `${b.name} (head office)` : b.name })),
      team: r.team.map((m) => ({ id: m.id, name: m.name, role: m.role, email: m.email, branch: m.branch ?? r.branches[0]?.id }) as Member & { branch?: string }),
    })),
  };
  const myApps = apps.filter((a) => appInScope(scope, a));
  // a student added before the link is in scope once an application of theirs is (so the application has its student)
  // Jovial, 21 Dec: each student's applications, from the applications (as in the RP portal), so the counts are right
  const myStudents = students.filter((s) => studentInScope(scope, s) || myApps.some((a) => a.studentId === s.id)).map((s) => ({ ...s, apps: studentApps(myApps, s.id) }));
  useLinkedData(apps, setApps, students, setStudents, undefined, { app: (a) => appInScope(scope, a), student: (s) => studentInScope(scope, s) });
  // S23 (QA, 2 Dec): the address follows the page, so links and the back button work
  usePageLink(section, PAGES, (p) => go(p as Section));
  // Jovial, 21 Dec (R750): the Master Partner hears of its own commission lines as an RP does (N16, N18, N19, N20, N26,
  // N27, from the records): in its bell, and by email to its Commissions email while Admin has that email on
  const commLines = useLines(apps, students);
  const [readNotes, setReadNotes] = useState<string[]>([]);
  const mpNotes = useMemo<Note[]>(() => {
    const m = me0()?.mp;
    if (!m) return [];
    return commNotes(comm, commLines, mpName, undefined, ctxUnis())
      .filter((n) => n.to === 'rp' && n.rp === m.id)
      .map((n) => ({ id: n.id, kind: 'system', title: n.title, text: systemEmail(`${n.code}-MP`)?.on ? `${n.text} Emailed to ${mpCommEmail(m)}.` : n.text, at: n.at, read: n.at < Date.now() - 2 * 86_400_000, to: { page: 'earnings' } }));
  }, [comm, commLines, mps]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!me) return <p className="ipage">No Master Partner has a user yet: the GSP team adds one on the Master Partner’s Users tab.</p>;
  const { mp, user } = me;
  const mine = rps.filter((r) => r.mp === mp.id);
  const enrolled = (id: string) => comm.enrolments.filter((e) => e.rp === id && !e.estimate).length;
  const total = mine.reduce((n, r) => n + enrolled(r.id), 0);
  const org = `${mp.name} · Master Partner`;
  // Jovial, 14 Dec: its own documents and its linked RPs' (kept on their records), each with whose it is
  const ownerOf = new Map<string, string>([...mp.docs.map((d) => [d.id, mp.name] as [string, string]), ...linked.flatMap((r) => (r.files ?? []).map((d) => [`${r.id}:${d.id}`, r.name] as [string, string]))]);
  const allDocs: RecordDoc[] = [...mp.docs, ...linked.flatMap((r) => (r.files ?? []).map((d) => ({ ...d, id: `${r.id}:${d.id}` })))];
  const initials = user.name.split(' ').map((p) => p[0]).slice(0, 2).join('');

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
  const sidebar = (
    <nav aria-label="Main">
      <ul className="pnav">{NAV.map(item)}</ul>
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
      </ul>
    </nav>
  );

  const rpTable = (
    <div className="stab-wrap">
      <table className="itab ops-tab mp-rps">
        <thead>
          <tr>
            <th scope="col">RP</th>
            <th scope="col">Status</th>
            <th scope="col">Linked on</th>
            <th scope="col" className="num">
              Enrolments
            </th>
          </tr>
        </thead>
        <tbody>
          {mine.map((r) => (
            <tr key={r.id}>
              <td>
                <span className="ops-strong">{r.name}</span>
                <span className="irow__sub">
                  {r.code} · {r.city}, {r.country}
                </span>
              </td>
              <td>
                <Pill tone={RP_TONE[r.status] ?? 'grey'}>{rpStatusLabel(r.status)}</Pill>
              </td>
              <td className="num">{r.mpSince ? dateText(r.mpSince) : '—'}</td>
              <td className="num">{enrolled(r.id)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  // Jovial, 14 Dec: Documents is a tab of Profile
  const docsTab = (
    <RecordDocs
      id="mp-docs"
      note="Your documents and your RPs’, from the old platform and filed since. Belongs to says whose each is; only yours can be changed."
      docs={allDocs}
      cats={PARTNER_DOC_CATEGORIES}
      canEdit
      owners={{ of: (d) => ownerOf.get(d.id) ?? mp.name, canChange: (d) => ownerOf.get(d.id) === mp.name }}
      onAdd={(v) => {
        const d = newRecordDoc(v, `${user.name} (${mp.name})`);
        setMps((l) => l.map((x) => (x.id === mp.id ? { ...x, docs: [...x.docs, d] } : x)));
        say(`${v.file.name} uploaded.`);
      }}
      onReplace={(d, file) => {
        setMps((l) => l.map((x) => (x.id === mp.id ? { ...x, docs: x.docs.map((y) => (y.id === d.id ? { ...newRecordDoc({ file, category: y.category, sub: y.sub }, `${user.name} (${mp.name})`), id: y.id } : y)) } : x)));
        say(`${d.file.name} replaced.`);
      }}
      onMove={(d, to) => setMps((l) => l.map((x) => (x.id === mp.id ? { ...x, docs: x.docs.map((y) => (y.id === d.id ? movedDoc(y, to) : y)) } : x)))}
      onDelete={(d) => setMps((l) => l.map((x) => (x.id === mp.id ? { ...x, docs: x.docs.filter((y) => y.id !== d.id) } : x)))}
    />
  );

  const content =
    section === 'home' ? (
      <div className="ipage mp-home">
        <header className="stu__head">
          <div className="stu__titles">
            <h1 className="page__title">Hello, {user.name.split(' ')[0]}</h1>
            <p className="stu__lead">{mp.name}: your RPs’ students and applications, and your commission.</p>
          </div>
        </header>
        <div className="atiles itiles" role="group" aria-label="At a glance">
          <button type="button" className="atile itile itile--ok" onClick={() => (setProfTab('rps'), go('profile'))}>
            <span className="atile__n num">{mine.length}</span>
            <span className="atile__label">Recruitment partners</span>
          </button>
          <button type="button" className="atile itile itile--gsp" onClick={() => (setProfTab('rps'), go('profile'))}>
            <span className="atile__n num">{total}</span>
            <span className="atile__label">Enrolments</span>
          </button>
          <button type="button" className="atile itile itile--uni" onClick={() => go('students')}>
            <span className="atile__n num">{myStudents.length}</span>
            <span className="atile__label">Students</span>
          </button>
          <button type="button" className="atile itile itile--you" onClick={() => go('applications')}>
            <span className="atile__n num">{myApps.length}</span>
            <span className="atile__label">Applications</span>
          </button>
        </div>
        <Block title="Your commission" id="mp-home-comm" action={<Button variant="secondary" onClick={() => go('earnings')}>Open Commission</Button>}>
          <MpEarningTiles mp={mp.id} apps={apps} students={students} onPick={(k) => (setEarnStart({ tile: k, key: Date.now() }), go('earnings'))} />
        </Block>
      </div>
    ) : section === 'students' ? (
      <Students
        list={myStudents}
        set={setStudents}
        team={scope.rps.flatMap((r) => r.team)}
        me={`${user.name} (${mp.name})`}
        nationality={mp.countries[0] || 'India'}
        start={jump?.section === 'students' ? { key: jump.key, open: jump.open, tab: jump.tab } : undefined}
        navKey={navKey}
        scrollTop={scrollTop}
        onFindCourses={(s) => {
          setSearch((p) => ({ ...p, need: { ...p.need, country: s.country || s.nationality, state: s.state }, student: fullName(s), studentId: s.id, shortlist: s.shortlist ?? [], shown: 20 }));
          go('courses');
        }}
        onOpenApp={(id) => jumpTo({ section: 'applications', app: { open: id } })}
        onNewApp={(s, courseId) => jumpTo({ section: 'applications', app: { add: { studentId: s.id, courseId } } })}
        appList={myApps}
        onCreateApp={(a) => setApps((l) => [a, ...l])}
      />
    ) : section === 'applications' ? (
      <Applications
        apps={myApps}
        setApps={setApps}
        students={myStudents}
        setStudents={setStudents}
        team={scope.rps.flatMap((r) => r.team)}
        me={`${user.name} (${mp.name})`}
        writer={{ name: user.name, mp: mp.name }}
        agency={mp.name}
        start={jump?.section === 'applications' && jump.app ? { key: jump.key, ...jump.app } : undefined}
        navKey={navKey}
        scrollTop={scrollTop}
        onOpenStudent={(id, tab) => jumpTo({ section: 'students', open: id, tab: tab ?? 'personal' })}
        nationality={mp.countries[0] || 'India'}
        onFindCourses={() => go('courses')}
      />
    ) : section === 'courses' ? (
      <FindCourses
        s={search}
        set={setSearch}
        canApply
        agency={mp.name}
        onApply={(c) => jumpTo({ section: 'applications', app: { add: { courseId: c.id, studentId: search.studentId } } })}
        students={myStudents}
        home={{ country: mp.countries[0] || 'India', state: '' }}
        onShortlist={(id, ids) => setStudents((l) => l.map((x) => (x.id === id ? { ...x, shortlist: ids } : x)))}
        onOpenShortlist={(id) => jumpTo({ section: 'students', open: id, tab: 'shortlist' })}
        from={{ org: mp.name, name: user.name, email: user.email }}
      />
    ) : section === 'earnings' ? (
      <div className="ipage">
        {/* R751 (Q-RPMP1): the RP's Commission page, read for the Master Partner (Nesil's three tabs); Home keeps the tiles */}
        <Earnings key={earnStart?.key ?? 0} mp={mp.id} agency={mp.name} me={user.name} apps={apps} students={students} openApp={(id) => jumpTo({ section: 'applications', app: { open: id } })} start={earnStart ? (earnStart.tile === 'send' ? { tab: 'send' } : { tab: 'lines', group: earnStart.tile }) : undefined} />
      </div>
    ) : (
      <div className="ipage">
        <header className="stu__head">
          <div className="stu__titles">
            <h1 className="page__title">Profile</h1>
            <p className="stu__lead">{mp.name}: its details, team, documents and recruitment partners. To change the details, ask your BDM at GSP ({mp.recruitment}).</p>
          </div>
        </header>
        {/* Jovial, 14 Dec: Team, Documents and Recruitment partners are Profile's tabs, not menu items */}
        <RecordTabs
          id="mp-prof"
          label="Profile"
          tab={profTab}
          setTab={setProfTab}
          tabs={[
            { key: 'details', label: 'Details' },
            { key: 'team', label: 'Team', n: mp.users.length },
            { key: 'documents', label: 'Documents', n: allDocs.length },
            { key: 'rps', label: 'Recruitment partners', n: mine.length },
          ]}
        />
        <div id="mp-prof-panel" role="tabpanel" aria-labelledby={`mp-prof-${profTab}`}>
        {profTab === 'details' && (
        <Block title="Business details" id="mp-prof-details">
          <Facts
            items={[
              ['Name', mp.name],
              ['Code', <span key="c" className="num">{mp.code}</span>],
              ['Country', mp.countries.join(', ')],
              ['State or province', mp.states.join(', ') || '—'],
              ['City', mp.cities.join(', ') || '—'],
              ['Contact', `${mp.contact.name} · ${mp.contact.email}`],
              // Jovial, 21 Dec (R750): where its commission emails go; its users change it
              ['Commissions email', <MpCommEmail key="ce" m={mp} by={user.name} canEdit idp="mp-prof-comm" />],
              ['BDM', mp.recruitment],
              ['Sales region', regionsOf(mp).join(', ')],
            ]}
          />
        </Block>
        )}
        {/* Jovial, 14 Dec: the team sits under Profile (no branches, no counsellors) */}
        {profTab === 'team' && (
      <div className="mp-team">
        <header className="stu__head" id="mp-team">
          <div className="stu__titles">
            <h2 className="page__title page__title--sub">Team</h2>
            <p className="stu__lead">Everyone who signs in to {mp.name}’s portal. Each gets an email with a link to sign in with their email and a code.</p>
          </div>
          <Button iconLeft={<Icon name="plus" size={18} />} onClick={() => setPop({ kind: 'add' })}>
            Add user
          </Button>
        </header>
        <div className="stab-wrap">
          <table className="itab ops-tab">
            <thead>
              <tr>
                <th scope="col">User</th>
                <th scope="col">Phone</th>
                <th scope="col">Status</th>
                <th scope="col">Added</th>
                <th scope="col">
                  <span className="vh">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {mp.users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <span className="ops-strong">{u.name}</span>
                    <span className="irow__sub">{u.email}</span>
                  </td>
                  <td className="num">{u.phone}</td>
                  <td>
                    <UserStatus u={u} />
                  </td>
                  <td>
                    <span className="num">{dateText(u.added.at.slice(0, 10))}</span>
                    <span className="irow__sub">{u.added.by}</span>
                  </td>
                  <td className="ops-end">
                    <button type="button" className="btn btn--link" onClick={() => setPop({ kind: 'invite', u })}>
                      View invite<span className="vh"> to {u.name}</span>
                    </button>
                    {/* Jovial, 22 Dec (R894): an invite not taken up, still working or expired, can be sent again or cancelled */}
                    {u.status === 'Invitation sent' && (
                      <>
                        {' · '}
                        <button
                          type="button"
                          className="btn btn--link"
                          onClick={() => {
                            setMps((l) => l.map((x) => (x.id === mp.id ? resendInvite(x, u.id, user.name, inviteNow()) : x)));
                            say(`Invite sent to ${u.email} again. It works for ${inviteSettings().validDays} days.`);
                          }}
                        >
                          Resend invite<span className="vh"> to {u.name}</span>
                        </button>
                        {' · '}
                        <button type="button" className="btn btn--link" onClick={() => setPop({ kind: 'cancel-invite', u })}>
                          Cancel invite<span className="vh"> to {u.name}</span>
                        </button>
                      </>
                    )}
                    {u.email !== user.email && (
                      <>
                        {' · '}
                        <button type="button" className="btn btn--link" onClick={() => setPop({ kind: u.status === 'Deactivated' ? 'user-on' : 'user-off', u })}>
                          {u.status === 'Deactivated' ? 'Reactivate' : 'Deactivate'}<span className="vh"> {u.name}</span>
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
        )}
        {profTab === 'documents' && docsTab}
        {profTab === 'rps' && (mine.length ? rpTable : <p className="muted ops-empty">No RPs are linked to {mp.name} yet. GSP links and unlinks them.</p>)}
        </div>
        <p>
          <Button variant="secondary" onClick={onSignOut}>
            Sign out
          </Button>
        </p>
      </div>
    );

  return (
    <AppShell
      brand={['GSP', 'Master Partner']}
      sidebar={sidebar}
      footer={<AccountMenu name={user.name} org={org} email={user.email} onSignOut={onSignOut} />}
      tools={<ThemeToggle />}
      corner={<InboxButtons glass notes={mpNotes} anns={[]} read={readNotes} setRead={setReadNotes} onOpen={(t) => 'page' in t && t.page === 'earnings' && go('earnings')} onCourses={() => go('courses')} />}
      topEnd={
        <div className="topend">
          <InboxButtons notes={mpNotes} anns={[]} read={readNotes} setRead={setReadNotes} onOpen={(t) => 'page' in t && t.page === 'earnings' && go('earnings')} onCourses={() => go('courses')} />
          <ThemeToggle />
          <button type="button" className={`topend__me ${section === 'profile' ? 'is-active' : ''}`} aria-label={`Account: ${user.name}, ${org}`} aria-current={section === 'profile' ? 'page' : undefined} onClick={() => go('profile')}>
            {initials}
          </button>
        </div>
      }
      tabbar={tabbar}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={section} initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }} transition={{ duration: 0.22, ease }}>
          {/* Jovial, 14 Dec: the RP pages work for its RPs (the scope), with no commission on a course or an application */}
          <AccessProvider hide={[...HIDE]}>
            <PartnerScopeProvider scope={scope}>{content}</PartnerScopeProvider>
          </AccessProvider>
        </motion.div>
      </AnimatePresence>
      <UserSheet
        open={pop?.kind === 'add'}
        m={mp}
        taken={mps.flatMap((x) => x.users.map((u) => u.email.toLowerCase()))}
        onClose={() => setPop(null)}
        onSave={(v) => {
          const at = nowIso();
          const u: MpUser = { id: `mpu-${Date.now()}`, ...v, status: 'Invitation sent', added: { by: user.name, at }, sent: inviteNow() };
          setMps((l) => l.map((x) => (x.id === mp.id ? { ...x, users: [...x.users, u], last: { by: user.name, at }, log: [...x.log, { id: `mpl-${Date.now()}`, at, by: user.name, part: 'users', what: `Added user ${u.name} (${u.email}); invite sent` }] } : x)));
          say(`${u.name} added. The invite went to ${u.email}.`);
          setPop(null);
        }}
      />
      <UserOnOff
        pop={pop?.kind === 'user-off' || pop?.kind === 'user-on' ? pop : null}
        m={mp}
        me={user.email}
        onCancel={() => setPop(null)}
        onDone={(u, on) => {
          setMps((l) => l.map((x) => (x.id === mp.id ? setUserOn(x, u.id, on, user.name, nowIso()) : x)));
          say(`${u.name} ${on ? 'reactivated' : 'deactivated'}.`);
          setPop(null);
        }}
      />
      <Sheet open={pop?.kind === 'invite'} onClose={() => setPop(null)} center className="iform" title="The invite">
        {pop?.kind === 'invite' && (() => {
          const e = mpInvite(mp, pop.u, pop.u.added.by, mp.users.some((x) => x.name === pop.u.added.by));
          return (
            <div className="ops-invite">
              <Facts items={[['From', e.from], ['To', e.to], ['Subject', e.subject], ['Sent', <span key="s" className="num">{dateTimeText(pop.u.sent)}</span>]]} />
              <p className="ops-invite__body">{e.body}</p>
            </div>
          );
        })()}
      </Sheet>
      <CancelInvite
        u={pop?.kind === 'cancel-invite' ? pop.u : null}
        mp={mp.name}
        onCancel={() => setPop(null)}
        onDone={(u) => {
          setMps((l) => l.map((x) => (x.id === mp.id ? cancelInvite(x, u.id, user.name, inviteNow()) : x)));
          say(`Invite to ${u.email} cancelled.`);
          setPop(null);
        }}
      />
      <Toast msg={msg} />
    </AppShell>
  );
}
