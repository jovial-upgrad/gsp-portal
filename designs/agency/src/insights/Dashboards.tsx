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
import { allowed, canEdit, effectiveAccess, roleName, type DashKey, type Effective } from './access';
import { groupOf } from '../finance/commission/model';
import { ctxUnis, ipName } from '../finance/commission/store';
import { keysOf, namesFor, paceOf, periodOf, pickedVersion, revenueLines, scopeOf, targetCurrencies, type TargetCtx } from './targets';
import { reportingBase, targetIps, useDashFilters, useDashLog, useDashSettings, useTargetPick, useTargets } from './store';
import { asOfAt, asOfSet } from './metrics';
import { VersionPicker } from './TargetMeter';
import { Overview } from './Overview';
import { Admissions } from './Admissions';
import { Sales } from './Sales';
import { Finance } from './Finance';
import { Leadership } from './Leadership';
import { Targets } from './Targets';
import { DashSettings } from './Settings';
import './insights.css';

/**
 * What the signed-in person may open on the dashboards (Jovial, 3 Dec): their role's levels from Admin's setting, with
 * their own in place where Admin set one. The person is found in Admin's users by their email; someone who isn't
 * there gets their role's levels.
 */
export function useDashAccess(role: Role, email: string): Effective {
  const [cfg] = useCfg();
  const id = cfg.users.find((u) => u.email.toLowerCase() === email.toLowerCase())?.id;
  return useMemo(() => effectiveAccess(cfg.dashAccess, roleName(role), id), [cfg.dashAccess, role, id]);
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
}) {
  const [cfg] = useCfg();
  const eff = useDashAccess(role, email);
  const [f, setF] = useDashFilters(role);
  const open = allowed(eff);
  const [own, setOwn] = useState<DashKey | undefined>(open[0]?.key);
  const want = section ?? own;
  const key = open.some((s) => s.key === want) ? want! : open[0]?.key;
  // a section taken away while it's open: the first one left
  useEffect(() => {
    if (!section && key !== own) setOwn(key);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const [ins, setIns] = useDashSettings();
  const dlog = useDashLog();
  const [targets, tlog, setTargets] = useTargets();
  const [pick, setPick] = useTargetPick();
  const live = useMemo(() => ({ ...reportingBase(), users: cfg.users, queues: cfg.queues, regions: cfg.regions }), [cfg.users, cfg.queues, cfg.regions]);
  const liveNow = useMemo(() => new Date(`${todayIso()}T12:00:00`).getTime(), []);
  // 3 Dec: Data as of: the reporting set as it stood at the end of the day picked, from the applications' dated history
  const now = asOfAt(f.asOf, liveNow);
  const rep = useMemo(() => (f.asOf ? asOfSet(live, now) : live), [live, f.asOf, now]);
  const company = commState().settings.gsp.name;
  const ipList = useMemo(() => targetIps(), []);
  const tnames = useMemo(() => namesFor(live, company, ipList), [live, company, ipList]);
  const currencies = useMemo(() => targetCurrencies(cfg.fx), [cfg.fx]);
  const comm = useComm();
  const cres = useLines(apps, students);
  // as of a past day, the targets compared with are the ones active then
  const today = f.asOf || todayIso();
  // 3 Dec: the version picked for every dashboard, the period (the intake filter, else this financial year) and its pace
  const version = pickedVersion(targets, pick, today);
  const keys = useMemo(() => keysOf(rep, company, ctxUnis(), ipName), [rep, company]);
  const rev = useMemo(() => revenueLines(cres.txs, comm.invoices, (t) => groupOf(t.side, t.status) !== 'none'), [cres.txs, comm.invoices]);
  // Jovial, 3 Dec: a BDM sees their own targets and their region's (Admin's queues); whoever can edit Targets sees all
  const scope = useMemo(() => (canEdit(eff, 'targets') ? null : scopeOf(me, cfg.users, cfg.queues, cfg.regions, rep.rps)), [eff, me, cfg.users, cfg.queues, cfg.regions, rep.rps]);
  const tg: TargetCtx = useMemo(() => {
    const p = periodOf(f.intake, now, ins.fyStartMonth);
    return { v: version, months: p.months, period: p.label, pace: paceOf(p.months, now), now, keys, s: ins, rev, currencies, scope };
  }, [version, f.intake, now, ins, keys, rev, currencies, scope]);
  const picker = <VersionPicker versions={targets} pick={pick} setPick={setPick} today={today} />;
  const targetsToday = todayIso();

  if (!key) return <p className="muted">You don’t have any dashboards.</p>;
  const readOnly = !canEdit(eff, key);
  const viewLine = (what: string) => (readOnly ? <ViewOnlyNote page>{`View only: you can look at ${what}, not change them.`}</ViewOnlyNote> : null);
  const body =
    key === 'overview' ? (
      <Overview d={rep} s={ins} f={f} setF={setF} now={now} />
    ) : key === 'admissions' ? (
      <Admissions d={rep} s={ins} f={f} setF={setF} now={now} unlocks={cres.unlocks} courses={courses} closeReasons={cfg.closeReasons} />
    ) : key === 'sales' ? (
      <Sales d={rep} s={ins} f={f} setF={setF} now={now} bdmRows={cfg.bdm} />
    ) : key === 'finance' ? (
      <Finance res={cres} fx={cfg.fx} s={ins} now={liveNow} />
    ) : key === 'leadership' ? (
      <Leadership d={rep} s={ins} f={f} setF={setF} now={now} tg={tg} picker={picker} versions={targets} names={tnames} res={cres} ips={ips} fx={cfg.fx} />
    ) : key === 'settings' ? (
      <DashSettings s={ins} set={(x) => setIns(x, me)} log={dlog} me={me} say={say} readOnly={readOnly} note={viewLine('these settings')} currencies={['AUD', ...(cfg.fx[0]?.rows.map((r) => r.code) ?? [])]} />
    ) : (
      <Targets fyStart={ins.fyStartMonth} nextFrom={ins.nextFyTemplateFrom} names={tnames} versions={targets} log={tlog} setTargets={setTargets} version={pickedVersion(targets, pick, targetsToday)} picker={<VersionPicker versions={targets} pick={pick} setPick={setPick} today={targetsToday} />} currencies={currencies} scope={scope} me={me} say={say} readOnly={readOnly} note={viewLine('the targets')} />
    );
  return (
    // the dashboards decide what can be changed themselves, whatever the page around them is
    <ViewOnlyProvider on={false}>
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
    </ViewOnlyProvider>
  );
}
