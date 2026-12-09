import { useEffect, useMemo, useState } from 'react';
import type { Application } from '../data/applications';
import type { Student } from '../data/students';
import type { CourseRec } from '../institution/data/catalogue';
import type { InstitutionPartner } from '../institution/data/records';
import { todayIso } from '../institution/data/records';
import { useCfg } from '../admin/data/cfg';
import { commState, useComm, useLines } from '../finance/commission/store';
import type { Role } from '../proto/roles';
import { ViewOnlyNote, ViewOnlyProvider } from '../proto/viewOnly';
import { SelectInput } from '../components/forms';
import { allowed, canEdit, effectiveAccess, roleName, tabsFor, type DashKey, type Effective } from './access';
import { groupOf } from '../finance/commission/model';
import { ctxRps, ctxUnis, ipName } from '../finance/commission/store';
import { fromPortal } from './fromPortal';
import { OpenAppContext, OpenAppsContext } from './parts';
import { keysOf, namesFor, periodOf, pickedVersion, ratesFrom, revenueLines, scopeOf, type TargetCtx } from './targets';
import { invoicedOrPaid } from './money';
import { targetIps, useDashFilters, useDashLog, useDashSettings, useTargetPick, useTargets } from './store';
import { asOfAt, asOfSet, stageRates } from './metrics';
import { VersionPicker } from './TargetMeter';
import { Overview } from './Overview';
import { Admissions } from './Admissions';
import { Sales } from './Sales';
import { Finance } from './Finance';
import { Leadership } from './Leadership';
import { Targets } from './Targets';
import { DashSettings } from './Settings';
import { Button } from '../components/Button';
import './insights.css';

/**
 * What the signed-in person may open on the dashboards: their role's levels from Admin's setting (Jovial, 8 Dec: by
 * role only; `email` is kept for the callers' sake).
 */
export function useDashAccess(role: Role, _email?: string): Effective {
  const [cfg] = useCfg();
  return useMemo(() => effectiveAccess(cfg.dashAccess, roleName(role)), [cfg.dashAccess, role]);
}

/**
 * The Dashboards page, in every GSP role that has a section (3 Dec): only the sections the person may open, Targets
 * and Dashboard settings read only without Edit. GSP · Admin opens each section from its menu (`section`); every other
 * role has one Dashboards page that switches between its sections with a dropdown, not tabs, as Admissions, Sales,
 * Finance and Leadership have tabs of their own (no tabs inside tabs).
 */
export function Dashboards({
  role,
  me,
  email,
  apps,
  students,
  courses,
  ips,
  say,
  section,
  onOpenApp,
  onOpenApps,
  onAccess,
}: {
  role: Role;
  me: string;
  email: string;
  apps: Application[];
  students: Student[];
  courses: CourseRec[];
  ips: InstitutionPartner[];
  say: (t: string) => void;
  /** GSP · Admin's menu picks the section; elsewhere the page does. */
  section?: DashKey;
  /** 4 Dec (R431): opens an application on the role's own Applications page. */
  onOpenApp?: (id: string) => void;
  /** Suman, 7 Dec: a number's applications, on the role's Applications page. */
  onOpenApps?: (ids: string[], title: string) => void;
  /** 8 Dec: GSP · Admin only: opens Admin › Permission Roles › Dashboards (who sees which dashboard and tab). */
  onAccess?: () => void;
}) {
  const [cfg] = useCfg();
  const eff = useDashAccess(role, email);
  const [f, setF] = useDashFilters(role);
  const open = allowed(eff);
  // 8 Dec: the tabs inside each dashboard this role sees
  const tabsOf = <K extends 'admissions' | 'sales' | 'finance' | 'leadership'>(k: K) => tabsFor(cfg.dashAccess, roleName(role), k);
  const [own, setOwn] = useState<DashKey | undefined>(open[0]?.key);
  const want = section ?? own;
  const key = open.some((s) => s.key === want) ? want! : open[0]?.key;
  // a section taken away while it's open: the first one left
  useEffect(() => {
    if (!section && key !== own) setOwn(key);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const [ins0, setIns] = useDashSettings();
  // Jovial, 9 Dec: one financial year for the whole product, Finance's (Commission settings); the dashboards read it
  const fyStart = useComm().settings.fyStart;
  const ins = useMemo(() => ({ ...ins0, fyStartMonth: fyStart }), [ins0, fyStart]);
  const dlog = useDashLog();
  const [targets, tlog, setTargets] = useTargets();
  const [pick, setPick] = useTargetPick();
  // 4 Dec (R431): the portal's own records, as this role's pages hold them: a status changed on an application shows here at once
  const live = useMemo(() => fromPortal({ apps, students, rps: ctxRps(), users: cfg.users, queues: cfg.queues, regions: cfg.regions, me }), [apps, students, cfg.users, cfg.queues, cfg.regions, me]);
  const liveNow = useMemo(() => new Date(`${todayIso()}T12:00:00`).getTime(), []);
  // 3 Dec: Data as of: the reporting set as it stood at the end of the day picked, from the applications' dated history
  const now = asOfAt(f.asOf, liveNow);
  const rep = useMemo(() => (f.asOf ? asOfSet(live, now) : live), [live, f.asOf, now]);
  const company = commState().settings.gsp.name;
  const ipList = useMemo(() => targetIps(), []);
  const tnames = useMemo(() => namesFor(live, company, ipList), [live, company, ipList]);
  const rates = useMemo(() => ratesFrom(cfg.fx), [cfg.fx]);
  const cres = useLines(apps, students);
  // as of a past day, the targets compared with are the ones active then
  const today = f.asOf || todayIso();
  // 3 Dec: the version picked for every dashboard, the period (the intake filter, else this financial year) and its pace
  const version = pickedVersion(targets, pick, today, ins.targetsByLevel);
  const keys = useMemo(() => keysOf(rep, company, ctxUnis(), ipName), [rep, company]);
  // v3: revenue by intake, booked (invoiced or paid) or still expected
  const rev = useMemo(() => revenueLines(cres.txs, (t) => groupOf(t.side, t.status) !== 'none', invoicedOrPaid), [cres.txs]);
  // the forecast's rates: each stage's conversion to enrolment, as the Country report's
  const conv = useMemo(() => stageRates(rep.apps, ins, now), [rep.apps, ins, now]);
  // Jovial, 3 Dec: a BDM sees their own targets and their region's (Admin's queues); whoever can edit Targets sees all
  const scope = useMemo(() => (canEdit(eff, 'targets') ? null : scopeOf(me, cfg.users, cfg.queues, cfg.regions, rep.rps)), [eff, me, cfg.users, cfg.queues, cfg.regions, rep.rps]);
  const tg: TargetCtx = useMemo(() => {
    const p = periodOf(f.intake, now, ins.fyStartMonth);
    return { v: version, months: p.months, period: p.label, keys, s: ins, rev, conv, rates, scope };
  }, [version, f.intake, now, ins, keys, rev, conv, rates, scope]);
  const picker = <VersionPicker versions={targets} pick={pick} setPick={setPick} today={today} byLevel={ins.targetsByLevel} />;
  const targetsToday = todayIso();

  if (!key) return <p className="muted">You don’t have any dashboards.</p>;
  const readOnly = !canEdit(eff, key);
  const viewLine = (what: string) => (readOnly ? <ViewOnlyNote page>{`View only: you can look at ${what}, not change them.`}</ViewOnlyNote> : null);
  const body =
    key === 'overview' ? (
      <Overview d={rep} s={ins} f={f} setF={setF} now={now} />
    ) : key === 'admissions' ? (
      <Admissions d={rep} s={ins} f={f} setF={setF} now={now} unlocks={cres.unlocks} courses={courses} closeReasons={cfg.closeReasons} tabs={tabsOf('admissions')} />
    ) : key === 'sales' ? (
      <Sales d={rep} s={ins} f={f} setF={setF} now={now} bdmRows={cfg.bdm} tabs={tabsOf('sales')} />
    ) : key === 'finance' ? (
      <Finance res={cres} fx={cfg.fx} s={ins} now={liveNow} levels={cfg.levels} tabs={tabsOf('finance')} />
    ) : key === 'leadership' ? (
      <Leadership d={rep} s={ins} f={f} setF={setF} now={now} tg={tg} picker={picker} versions={targets} names={tnames} res={cres} ips={ips} fx={cfg.fx} tabs={tabsOf('leadership')} />
    ) : key === 'settings' ? (
      <DashSettings s={ins} set={(x) => setIns(x, me)} log={dlog} me={me} say={say} readOnly={readOnly} note={viewLine('these settings') ?? (onAccess && <p className="ins-access" id="ds-access">Who sees which dashboard, and which tabs inside it, is set in Admin › Permission Roles › Dashboards. <Button variant="link" size="sm" onClick={onAccess}>Open dashboard access</Button></p>)} currencies={['AUD', ...(cfg.fx[0]?.rows.map((r) => r.code) ?? [])]} />
    ) : (
      <Targets fyStart={ins.fyStartMonth} nextFrom={ins.nextFyTemplateFrom} names={tnames} versions={targets} log={tlog} setTargets={setTargets} shown={pickedVersion(targets, pick, targetsToday)?.id} byLevel={ins.targetsByLevel ?? {}} setByLevel={(m) => setIns({ ...ins, targetsByLevel: m }, me)} rates={rates} scope={scope} me={me} say={say} readOnly={readOnly} note={viewLine('the targets')} />
    );
  return (
    // the dashboards decide what can be changed themselves, whatever the page around them is
    <ViewOnlyProvider on={false}>
      <OpenAppContext.Provider value={onOpenApp ?? null}>
      <OpenAppsContext.Provider value={onOpenApps ?? null}>
      {!section && open.length > 1 && (
        <div className="dash-pick">
          <label htmlFor="dash-pick" className="dash-pick__k">
            Dashboard
          </label>
          <SelectInput id="dash-pick" value={key} onChange={(e) => setOwn(e.target.value as DashKey)}>
            {open.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </SelectInput>
        </div>
      )}
      <div key={key} className="dash-body" data-dash={key}>
        {body}
      </div>
      </OpenAppsContext.Provider>
      </OpenAppContext.Provider>
    </ViewOnlyProvider>
  );
}
