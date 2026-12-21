import { isLineToken } from './finance/commission/lineLink';
import { notePageRole } from './proto/pageLink';
import { setEstimateRp } from './finance/commission/estimate';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { SignupBar, SignupPanel, accountMade } from './screens/signup/SignupFlow';
import { PRESETS, clearDraft, initialState, loadDraft, saveDraft, type SignupState } from './screens/signup/model';
import { SignInHero, SignInPanel } from './screens/signin/SignInPage';
import { AUTH_PRESETS, SAMPLE_ACCOUNT, initialAuth, type Account, type AuthState } from './screens/signin/model';
import { Portal } from './screens/portal/Portal';
// GSP Team starts as a copy of the agency portal, so it can change without touching RP Admin
import { Portal as GspPortal } from './gsp/portal/Portal';
import { Portal as InstitutionPortal } from './institution/portal/Portal';
import { Portal as FinancePortal } from './finance/portal/Portal';
import { Portal as MasterPartnerPortal } from './masterpartner/portal/Portal';
import { Portal as GlobalOpsPortal } from './globalops/portal/Portal';
import { Portal as RecruitmentPortal } from './recruitment/portal/Portal';
import { Portal as InstOpsPortal } from './instops/portal/Portal';
import type { Seat } from './screens/portal/Portal';

/** RP Branch Manager and RP Counsellor (6 Nov): RP Admin's portal, for one branch (Mumbai) or one counsellor (Karthik Nair). */
const BRANCH_SEAT: Seat = { kind: 'branch', title: 'Branch Manager', member: { id: 'meghna', name: 'Meghna Rao', role: 'Branch Manager', email: 'meghna.rao@brightpathoverseas.in', dial: '+91', phone: '98201 55412', branch: 'mumbai' } };
const COUNSELLOR_SEAT: Seat = { kind: 'counsellor', title: 'Counsellor', member: { id: 'karthik', name: 'Karthik Nair', role: 'Counsellor', email: 'karthik.nair@brightpathoverseas.in', dial: '+91', phone: '98450 22113', branch: 'hq' } };
const BranchPortal = (p: Parameters<typeof Portal>[0]) => <Portal {...p} seat={BRANCH_SEAT} />;
const CounsellorPortal = (p: Parameters<typeof Portal>[0]) => <Portal {...p} seat={COUNSELLOR_SEAT} />;

/** GSP · View Only (6 Nov): GSP · Institution's portal, to look at; only Course search can be used. */
const ViewOnlyPortal = (p: Parameters<typeof InstitutionPortal>[0]) => <InstitutionPortal {...p} viewOnly />;
// the Institution Team (GSP · Institution) signs in its own way: a GSP email and the code emailed to it, no registering
import { TeamSignIn } from './institution/signin/TeamSignIn';
import { TEAM_AUTH_PRESETS } from './institution/signin/model';
// GSP Admin (GSP · Admin, 30 Oct): builds on the Institution Team, with its own sign-in
import { Portal as AdminPortal } from './admin/portal/Portal';
import { TeamSignIn as AdminSignIn } from './admin/signin/TeamSignIn';
import { TEAM_AUTH_PRESETS as ADMIN_AUTH_PRESETS } from './admin/signin/model';
import { Portal as RpOpsPortal } from './rpops/portal/Portal';
import { TeamSignIn as RpOpsSignIn } from './rpops/signin/TeamSignIn';
import { TEAM_AUTH_PRESETS as RPOPS_AUTH_PRESETS } from './rpops/signin/model';
import { PORTAL_PRESETS, portalAccount } from './screens/portal/model';
import { COURSE_PRESETS } from './screens/courses/search';
import { STUDENT_PRESETS } from './screens/students/presets';
import { APP_PRESETS } from './screens/applications/presets';
import type { PortalStart } from './screens/portal/Portal';
import type { Section } from './screens/portal/model';
import { AuthScene } from './shell/AuthScene';
import { ProtoPanel, type Device } from './proto/ProtoPanel';
import { ScenarioBar } from './proto/scenarios/Scenario';
import { roleLabel, roleOf, type Role } from './proto/roles';
import { gspMemberLookup } from './data/signinChecks';
import { RoleProvider } from './proto/commAccess';
import { setLink, useLink } from './proto/link';
import { SideBySide } from './proto/SideBySide';
import { sampleApplications, courseOf } from './data/applications';
import { fullName, sampleStudents } from './data/students';
import { ThemeContext, type Theme } from './theme';

/** In a pane of Side by side, the window is named after the pane's role, which it keeps. */
const PANE: Role | null = typeof window !== 'undefined' && window.name.startsWith('gsp-pane-') ? roleOf(window.name.slice('gsp-pane-'.length)) : null;
/** Side by side loads this page again in two frames, which a page shown from inline HTML can't do. */
const CAN_SPLIT = !PANE && typeof window !== 'undefined' && !/^(about|data):/.test(window.location.href);

/** home: an established partner who signed in. portal: the agency that just registered, while GSP verifies it and after. */
type Route = 'auth' | 'signup' | 'portal' | 'home';

const routeOf = (token: string | null): Route | null =>
  !token
    ? null
    : token in AUTH_PRESETS || token in TEAM_AUTH_PRESETS
      ? 'auth'
      : token in PRESETS
        ? 'signup'
        : token in PORTAL_PRESETS || token in COURSE_PRESETS || token in STUDENT_PRESETS || token in APP_PRESETS
          ? 'portal'
          : token === 'home' || token.startsWith('home/') || isLineToken(token)
            ? 'home'
            : null;
/** "Become a GSP partner" always means a new registration: a draft whose account already exists starts again. */
const toRegister = (s: SignupState | null) => (!s || accountMade(s) ? initialState() : s);
const readHash = () => {
  const k = window.location.hash.replace('#', '');
  return routeOf(k) ? k : null;
};

function readPref<T extends string>(key: string, fallback: T): T {
  try {
    return (localStorage.getItem(key) as T) || fallback;
  } catch {
    return fallback;
  }
}
function writePref(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* storage unavailable: preferences just aren't kept */
  }
}

export default function App() {
  // GSP's roles see GSP's own course commission; the partner's portal sets its RP below (R104)
  setEstimateRp(null);
  const reduce = useReducedMotion();
  const first = readHash();
  const [token, setToken] = useState<string | null>(first);
  const [route, setRoute] = useState<Route>(routeOf(first) ?? 'auth');
  const [auth, setAuth] = useState<AuthState>(() =>
    first && first in AUTH_PRESETS ? AUTH_PRESETS[first].make() : initialAuth(readPref('gsp-remember-id', '')),
  );
  // A reload on the plain #signup link keeps the partner's draft; the other registration links are fixed review states.
  // Portal links use the partner's own registration when there is one.
  const [signup, setSignup] = useState<SignupState>(() =>
    first && first in PRESETS && first !== 'signup'
      ? PRESETS[first].make()
      : first && first in PORTAL_PRESETS
        ? PORTAL_PRESETS[first].make(loadDraft())
        : first && (first in COURSE_PRESETS || first in STUDENT_PRESETS || first in APP_PRESETS)
          ? PORTAL_PRESETS['portal-verified'].make(loadDraft())
          : first === 'signup'
            ? toRegister(loadDraft())
            : loadDraft() ?? initialState(),
  );
  const [account, setAccount] = useState<Account>(SAMPLE_ACCOUNT);
  // course search review states open a verified agency, with its students to search for, on Find courses with a search already made
  const courseStart = (k: string, s: SignupState): PortalStart => ({
    key: `${k}-${Date.now()}`,
    section: 'courses' as Section,
    search: COURSE_PRESETS[k].make(),
    students: STUDENT_PRESETS.students.make(portalAccount(s).name).students,
  });
  // student review states open a verified agency's Students page, with its students and sometimes the add form
  const studentStart = (k: string, s: SignupState): PortalStart =>
    k in APP_PRESETS
      ? { key: `${k}-${Date.now()}`, section: 'applications', ...APP_PRESETS[k].make(portalAccount(s).name) }
      : { key: `${k}-${Date.now()}`, section: 'students', ...STUDENT_PRESETS[k].make(portalAccount(s).name) };
  // 8 Dec: a suspended agency is an established one, with its students and live applications (they carry on)
  const suspendedStart = (k: string): PortalStart => ({ key: `${k}-${Date.now()}`, section: 'home' as Section, students: sampleStudents(''), apps: sampleApplications() });
  const [start, setStart] = useState<PortalStart | undefined>(() =>
    first === 'portal-suspended' ? suspendedStart(first) : first && first in COURSE_PRESETS ? courseStart(first, signup) :first && (first in STUDENT_PRESETS || first in APP_PRESETS) ? studentStart(first, signup) : undefined,
  );
  // light unless the person picked dark (an older 'system' choice falls back to light)
  const [theme, setTheme] = useState<Theme>(() => (readPref<string>('gsp-theme', 'light') === 'dark' ? 'dark' : 'light'));
  const [device, setDevice] = useState<Device>(() => readPref<Device>('gsp-proto-device', 'desktop'));
  // the role the portal is seen as (testing only): RP Admin, the agency portal, GSP Team, GSP · Institution or GSP · Admin
  const [role, setRole] = useState<Role>(() => PANE ?? roleOf(readPref<string>('gsp-proto-role', 'rp-admin')));
  // S23: the page in the address belongs to a role; a role switch opens the new role on its Home
  notePageRole(role);
  // the two roles connected for testing, and seen side by side
  const link = useLink();
  const [split, setSplit] = useState(false);
  const links = useMemo(() => {
    const ss = sampleStudents('');
    return sampleApplications().map((a) => {
      const st = ss.find((x) => x.id === a.studentId);
      return { id: a.id, label: `${a.id} · ${st ? fullName(st) : a.studentId}, ${courseOf(a).uni.name.replace(/^University of (the )?| University$/g, '')}` };
    });
  }, []);
  const frameRef = useRef<HTMLDivElement>(null);

  useEffect(() => saveDraft(signup), [signup]);
  // the latest registration, for review links that need it while they set it
  const signupRef = useRef(signup);
  signupRef.current = signup;
  useEffect(() => writePref('gsp-proto-device', device), [device]);
  useEffect(() => {
    if (!PANE) writePref('gsp-proto-role', role);
  }, [role]);
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    writePref('gsp-theme', theme);
  }, [theme]);

  const scrollTop = useCallback(() => {
    window.requestAnimationFrame(() => {
      if (device === 'phone') frameRef.current?.scrollTo({ top: 0 });
      else window.scrollTo({ top: 0 });
      // wide screens: the portal's page scrolls in its own area, under the strip with the notification buttons
      document.querySelector('.shell__scroll')?.scrollTo({ top: 0 });
      // 4 Nov: on desktop, sign in and registration scroll inside their panel
      document.querySelector('.auth__center')?.scrollTo({ top: 0 });
      document.getElementById('main')?.focus({ preventScroll: true });
    });
  }, [device]);

  const mark = (k: string | null) => {
    setToken(k);
    try {
      window.history.replaceState(null, '', k ? `#${k}` : window.location.pathname);
    } catch {
      /* ignore */
    }
  };

  const jump = useCallback(
    (k: string) => {
      const r = routeOf(k);
      if (!r) return;
      if (r === 'auth' && k in AUTH_PRESETS) setAuth(AUTH_PRESETS[k].make());
      if (r === 'signup') setSignup(PRESETS[k].make());
      if (r === 'portal' && k in COURSE_PRESETS) {
        setSignup((prev) => PORTAL_PRESETS['portal-verified'].make(prev));
        setStart(courseStart(k, PORTAL_PRESETS['portal-verified'].make(signupRef.current)));
      } else if (r === 'portal' && (k in STUDENT_PRESETS || k in APP_PRESETS)) {
        setSignup((prev) => PORTAL_PRESETS['portal-verified'].make(prev));
        setStart(studentStart(k, PORTAL_PRESETS['portal-verified'].make(signupRef.current)));
      } else if (r === 'portal') {
        setSignup((prev) => PORTAL_PRESETS[k].make(prev));
        setStart(k === 'portal-suspended' ? suspendedStart(k) : { key: `${k}-${Date.now()}`, section: 'home' });
      }
      if (r === 'home') setAccount(SAMPLE_ACCOUNT);
      setRoute(r);
      mark(k);
      scrollTop();
    },
    [scrollTop],
  );

  useEffect(() => {
    const onHash = () => {
      const k = readHash();
      if (k) jump(k);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [jump]);

  const setAuthFree = useCallback((fn: (a: AuthState) => AuthState) => {
    setAuth(fn);
    setToken(null);
  }, []);
  const setSignupFree = useCallback((fn: (s: SignupState) => SignupState) => {
    setSignup(fn);
    setToken(null);
  }, []);

  const go = (r: Route, k: string | null) => {
    setRoute(r);
    mark(k);
    scrollTop();
  };

  const toSignIn = () => {
    setAuth(initialAuth(signup.form.email || readPref('gsp-remember-id', '')));
    go('auth', 'signin');
  };
  const signOut = (id: string) => {
    setAuth({ ...initialAuth(id), notice: 'You’re signed out.' });
    go('auth', 'signin');
  };
  // Sign in and becoming a partner share one scene that stays mounted and looks the same: the photo, its statement
  // and the panel stay in place and only the panel's content changes; only going in or out of the portal fades the whole page.
  const isPublic = route === 'auth' || route === 'signup';
  const RolePortal = role === 'gsp-team' ? GspPortal : role === 'institution-partner' ? InstitutionPortal : role === 'gsp-view' ? ViewOnlyPortal : role === 'gsp-finance' ? FinancePortal : role === 'master-partner' ? MasterPartnerPortal : role === 'gsp-globalops' ? GlobalOpsPortal : role === 'gsp-recruitment' ? RecruitmentPortal : role === 'gsp-instops' ? InstOpsPortal : role === 'gsp-admin' ? AdminPortal : role === 'rp-ops' ? RpOpsPortal : role === 'rp-branch' ? BranchPortal : role === 'rp-counsellor' ? CounsellorPortal : Portal;
  // the Institution Team and GSP Admin sign in with a GSP email, each in its own scene
  // Jovial, 21 Dec: GSP · Admissions signs in on the GSP sign-in page too, like every GSP role
  const team = role === 'gsp-team' || role === 'institution-partner' || role === 'gsp-admin' || role === 'rp-ops' || role === 'gsp-view' || role === 'gsp-finance' || role === 'gsp-globalops' || role === 'gsp-recruitment' || role === 'gsp-instops';
  const TeamGate = role === 'gsp-admin' ? AdminSignIn : role === 'rp-ops' ? RpOpsSignIn : TeamSignIn;
  const teamPresets = role === 'gsp-admin' ? ADMIN_AUTH_PRESETS : role === 'rp-ops' ? RPOPS_AUTH_PRESETS : TEAM_AUTH_PRESETS;
  // switching role shows that role's portal: the same state if one is open, otherwise its Home, signed in
  const switchRole = (r: Role) => {
    setRole(r);
    if (isPublic) jump('home');
    else scrollTop();
  };

  const view = (
    <AnimatePresence mode="wait">
      <motion.div
        key={isPublic ? 'public' : `${route}-${role}`}
        initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.995 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
      >
        {isPublic && team && (role === 'gsp-team' ? <TeamSignIn key={`team-${role}-${token}`} preset={token} notice={auth.notice} brand={roleLabel(role).split(' · ') as [string, string]} lookup={gspMemberLookup(roleLabel(role))} onSignedIn={() => go('home', 'home')} /> : role === 'gsp-view' || role === 'gsp-finance' || role === 'gsp-globalops' || role === 'gsp-recruitment' || role === 'gsp-instops' ? <TeamSignIn key={`team-${role}-${token}`} preset={token} notice={auth.notice} brand={role === 'gsp-view' ? ['GSP', 'View Only'] : role === 'gsp-finance' ? ['GSP', 'Finance'] : role === 'gsp-recruitment' ? ['GSP', 'Recruitment'] : role === 'gsp-instops' ? ['GSP', 'Institution Ops'] : ['GSP', 'Global Ops']} onSignedIn={() => go('home', 'home')} /> : <TeamGate key={`team-${role}-${token}`} preset={token} notice={auth.notice} onSignedIn={() => go('home', 'home')} />)}
        {isPublic && !team && (
          <AuthScene
            sceneKey={route}
            hero={<SignInHero />}
            heroKey="statement"
            bar={route === 'signup' ? <SignupBar onSignIn={toSignIn} /> : undefined}
          >
            {route === 'auth' ? (
              <SignInPanel
                a={auth}
                set={setAuthFree}
                onJoin={() => {
                  setSignup(toRegister);
                  go('signup', 'signup');
                }}
                onSignedIn={(acc, email) => {
                  if (auth.remember) writePref('gsp-remember-id', email);
                  setAccount(acc);
                  go('home', 'home');
                }}
              />
            ) : (
              <SignupPanel
                s={signup}
                set={setSignupFree}
                scrollTop={scrollTop}
                onSignIn={toSignIn}
                onPortal={() => {
                  // the account exists: the portal opens on Home, where registering carries on
                  setStart({ key: `registered-${Date.now()}`, section: 'home' });
                  go('portal', 'portal');
                }}
              />
            )}
          </AuthScene>
        )}
        {/* Jovial, 17 Dec: the signed-in role, for the commission areas that read Permission Roles (proto/commAccess) */}
        <RoleProvider role={role}>
        {route === 'portal' && (
          <RolePortal acc={portalAccount(signup)} join={signup} set={setSignupFree} scrollTop={scrollTop} onSignOut={() => signOut(signup.form.email)} start={start} />
        )}
        {route === 'home' && <RolePortal acc={account} join={null} scrollTop={scrollTop} onSignOut={() => signOut(readPref('gsp-remember-id', ''))} />}
        </RoleProvider>
      </motion.div>
    </AnimatePresence>
  );

  const teamGroups = useMemo(
    () => [
      { title: 'Sign in (email and code)', items: Object.entries(teamPresets).map(([key, v]) => ({ key, label: v.label })) },
      { title: 'Portal', items: [{ key: 'home', label: 'Signed in' }] },
      { title: 'Course search', items: Object.entries(COURSE_PRESETS).map(([key, v]) => ({ key, label: v.label })) },
      { title: 'Students', items: Object.entries(STUDENT_PRESETS).map(([key, v]) => ({ key, label: v.label, sub: v.label.startsWith('Add: ') })) },
      { title: 'Applications', items: Object.entries(APP_PRESETS).map(([key, v]) => ({ key, label: v.label })) },
    ],
    [teamPresets],
  );
  const groups = useMemo(
    () => [
      {
        title: 'Sign in (email and code)',
        items: Object.entries(AUTH_PRESETS).map(([key, v]) => ({ key, label: v.label })),
      },
      { title: 'Become a partner', items: Object.entries(PRESETS).map(([key, v]) => ({ key, label: v.label })) },
      {
        title: 'Portal',
        items: [
          ...['portal-setup', 'portal-setup-docs', 'portal-verifying', 'portal-sent-back', 'portal-sent-back-2', 'portal-agreement', 'portal-agreement-sent', 'portal-agreement-back', 'portal-verified', 'portal-suspended', 'portal-rejected'].map((k) => ({ key: k, label: PORTAL_PRESETS[k].label })),
          { key: 'home', label: 'Established partner signed in' },
        ],
      },
      { title: 'Find courses (verified agency)', items: Object.entries(COURSE_PRESETS).map(([key, v]) => ({ key, label: v.label })) },
      { title: 'Students (verified agency)', items: Object.entries(STUDENT_PRESETS).map(([key, v]) => ({ key, label: v.label, sub: v.label.startsWith('Add: ') })) },
      { title: 'Applications (verified agency)', items: Object.entries(APP_PRESETS).map(([key, v]) => ({ key, label: v.label })) },
    ],
    [],
  );

  if (split)
    return (
      <ThemeContext.Provider value={{ theme, setTheme }}>
        <SideBySide hash={token && (routeOf(token) === 'portal' || routeOf(token) === 'home') ? token : 'home'} links={links} onExit={() => setSplit(false)} />
      </ThemeContext.Provider>
    );

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {device === 'phone' ? (
        <div className="stage">
          <div className="device-wrap">
            <div className="device" ref={frameRef}>
              <div className="app">{view}</div>
            </div>
            <div id="layer" className="layer" />
          </div>
        </div>
      ) : (
        <>
          <div className="app">{view}</div>
          <div id="layer" className="layer" />
        </>
      )}
      {!isPublic && <ScenarioBar role={role} onRole={switchRole} />}
      <ProtoPanel
        groups={team ? teamGroups : groups}
        current={token}
        onJump={jump}
        theme={theme}
        onTheme={setTheme}
        device={device}
        onDevice={setDevice}
        role={role}
        onRole={switchRole}
        link={link}
        onLink={setLink}
        links={links}
        pane={!!PANE}
        onSplit={
          CAN_SPLIT
            ? () => {
                // seeing both is for watching a change go across, so it connects them all unless one is picked
                if (link.mode === 'off') setLink({ mode: 'all', app: link.app });
                setSplit(true);
              }
            : undefined
        }
        onReset={() => {
          clearDraft();
          writePref('gsp-remember-id', '');
          setSignup(initialState());
          jump('signin');
        }}
      />
    </ThemeContext.Provider>
  );
}
