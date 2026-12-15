import { useEffect, useMemo, useState } from 'react';
import type { Application } from '../data/applications';
import type { Student } from '../data/students';
import type { CourseRec } from '../institution/data/catalogue';
import type { InstitutionPartner } from '../institution/data/records';
import { todayIso } from '../institution/data/records';
import { useCfg } from '../admin/data/cfg';
import { useComm, useLines } from '../finance/commission/store';
import type { Role } from '../proto/roles';
import { ViewOnlyNote, ViewOnlyProvider } from '../proto/viewOnly';
import { SelectInput } from '../components/forms';
import { allowed, canEdit, effectiveAccess, roleName, tabList, tabsFor, type DashKey, type Effective, type TabbedKey } from './access';
import { setFyStart } from '../admin/dashboards/leadership';
import { groupOf } from '../finance/commission/model';
import { ctxRps, ctxUnis, ipName } from '../finance/commission/store';
import { fromPortal } from './fromPortal';
import { scopeOf } from './targets';
import { OpenAppContext, OpenAppsContext } from './parts';
import { useDashFilters } from './store';
import { asOfAt, asOfSet } from './metrics';
// 14 Dec (Jovial): Nesil's dashboards, as she built them, counting the platform's records
import { DashOverview } from '../admin/dashboards/Overview';
import { DashAdmissions } from '../admin/dashboards/Admissions';
import { DashSales } from '../admin/dashboards/Sales';
import { DashFinance } from '../admin/dashboards/Finance';
import { DashLeadership } from '../admin/dashboards/Leadership';
import { DashTargets } from '../admin/dashboards/Targets';
import { DashSettingsPage } from '../admin/dashboards/Settings';
import { OpenLinesContext, dashVersion, setDashSource, startMonth, type DashLine, type Slab } from '../admin/dashboards/source';
import { DIRECT_IP } from '../admin/dashboards/shared';
import '../admin/dashboards/dashboards.css';
import { audOnDate, lineAud, moneyDate } from './money';
import { txDateOf } from '../finance/commission/lines';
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
  onOpenLines,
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
  /** 15 Dec (Jovial): a money amount's lines, on the role's Commission lines (roles that have it). */
  onOpenLines?: (ids: string[], title: string, side: 'uni' | 'rp') => void;
}) {
  const [cfg] = useCfg();
  const eff = useDashAccess(role, email);
  const [f] = useDashFilters(role);
  const open = allowed(eff);
  const [own, setOwn] = useState<DashKey | undefined>(open[0]?.key);
  const want = section ?? own;
  const key = open.some((s) => s.key === want) ? want! : open[0]?.key;
  // a section taken away while it's open: the first one left
  useEffect(() => {
    if (!section && key !== own) setOwn(key);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // 4 Dec (R431): the portal's own records, as this role's pages hold them: a status changed on an application shows here at once
  const live = useMemo(() => fromPortal({ apps, students, rps: ctxRps(), users: cfg.users, queues: cfg.queues, regions: cfg.regions, me }), [apps, students, cfg.users, cfg.queues, cfg.regions, me]);
  const liveNow = useMemo(() => new Date(`${todayIso()}T12:00:00`).getTime(), []);
  const now = asOfAt(f.asOf, liveNow);
  const rep = useMemo(() => (f.asOf ? asOfSet(live, now) : live), [live, f.asOf, now]);
  const cres = useLines(apps, students);

  // 14 Dec: the records Nesil's dashboards count: the role's applications (as of the day picked), the commission lines in
  // the AUD the commission pages show, the top tiers, the institution partners, the catalogue and the RPs gone quiet
  const comm = useComm();
  const src = useMemo(() => {
    const paidOn = new Map<string, string>();
    [...comm.receipts, ...comm.rpPayments].forEach((r) => r.txs.forEach((t) => { if (!paidOn.has(t) || r.date < paidOn.get(t)!) paidOn.set(t, r.date); }));
    const la = (t: (typeof cres.txs)[number]) => lineAud(t, (n, cur) => audOnDate(cfg.fx, n, cur, moneyDate(t, paidOn, (x) => txDateOf(x as typeof t, comm))));
    const appOf = new Map(live.apps.map((a) => [a.id, a]));
    const lines: DashLine[] = cres.txs.map((t) => {
      const a = appOf.get(t.app);
      const paid = groupOf(t.side, t.status) === 'paid' && !t.creditSettled;
      return { id: t.id, key: t.key, label: t.what, app: t.app, side: t.side === 'uni' ? 'uni' : 'rp', type: t.type, status: paid ? 'Paid' : t.status, amount: t.amount, currency: t.currency, aud: la(t), paidOn: paidOn.get(t.id) ?? (paid ? t.trigger : undefined), uni: t.uniName, rp: t.rpName, student: t.student, course: t.course, level: t.level, region: a?.region ?? t.region, start: startMonth(t.intake) ?? startMonth(a?.intake) };
    });
    // Jovial, 15 Dec: a university's top tier (its own, else its IP group's), from the commission rules, and the
    // engine's own count toward it: enrolled students in the tier's current counting window (the filters don't apply)
    const slabs = new Map<string, Slab>();
    ctxUnis().forEach((u) => {
      const tiers = (who: 'university' | 'group') => cres.unlocks.filter((x) => x.kind === 'Tier' && x.who === who && x.unis.includes(u.id) && x.bands.length);
      const mine = tiers('university').length ? tiers('university') : tiers('group');
      if (!mine.length) return;
      const today = f.asOf || todayIso();
      const open = mine.filter((x) => x.ends >= today);
      const t = (open.length ? open : mine).reduce((b, x) => (x.count > b.count || (x.count === b.count && x.ends > b.ends) ? x : b));
      const top = t.bands[t.bands.length - 1];
      slabs.set(u.name, { top: top.from, count: t.count, window: t.window, ends: t.ends, group: t.who === 'group' ? t.name : undefined });
    });
    // what an enrolment earns: a university's paid course commission per student (else the average across universities)
    const perUni = new Map<string, { aud: number; students: Set<string> }>();
    lines.filter((l) => l.side === 'uni' && groupOf(l.side, l.status) === 'paid' && l.type === 'Course commission').forEach((l) => {
      const x = perUni.get(l.uni) ?? { aud: 0, students: new Set<string>() };
      x.aud += l.aud;
      x.students.add(l.student);
      perUni.set(l.uni, x);
    });
    const rates = [...perUni.values()].map((x) => x.aud / Math.max(1, x.students.size));
    const avg = rates.length ? rates.reduce((t, x) => t + x, 0) / rates.length : 0;
    // 15 Dec: the IP team's record a university comes through; one GSP works with directly (its own Direct record, or
    // none) reads one way everywhere: Leadership's IP columns and the Institution partners filter
    const recBy = new Map(ctxUnis().map((u) => [u.name, u.ip ? ips.find((p) => p.id === u.ip) : undefined]));
    const ipBy = new Map(ctxUnis().map((u) => {
      const rec = recBy.get(u.name);
      const name = rec ? (rec.type === 'Direct' ? '' : rec.name) : u.ip ? ipName(u.ip) : '';
      return [u.name, name && name !== u.name ? name : DIRECT_IP];
    }));
    return {
      rep,
      today: f.asOf || todayIso(),
      slabs,
      lines,
      partners: ips,
      courses,
      planRate: (uni: string) => {
        const x = perUni.get(uni);
        return x ? x.aud / Math.max(1, x.students.size) : avg;
      },
      ipOf: (uni: string) => ipBy.get(uni) ?? DIRECT_IP,
      ipRecordOf: (uni: string) => recBy.get(uni),
      // Jovial, 14 Dec (late): the tabs this role sees inside each dashboard, from Admin › Permission Roles › Dashboards
      tabs: (k: TabbedKey) => {
        const shown = new Set(tabsFor(cfg.dashAccess, roleName(role), k).map(([t]) => t as string));
        return tabList(k).map(([t]) => shown.has(t as string));
      },
    };
  }, [rep, cres, comm, cfg.fx, cfg.dashAccess, role, live, ips, courses, f.asOf, liveNow]);
  // R276 (3 Dec; back 15 Dec): whose targets are the viewer's own: themselves as a BDM (in a sales region's Recruitment
  // queue tree), their regions and their RPs; anyone named as a BDM in the targets has their own row too
  const myScope = useMemo(() => {
    const sc = scopeOf(me, cfg.users, cfg.queues, cfg.regions, live.rps);
    const rpNames = live.rps.filter((r) => r.bdm === me).map((r) => r.name);
    return sc ? { self: me, regions: sc.regions, rps: rpNames } : { self: me, regions: [], rps: rpNames };
  }, [me, cfg.users, cfg.queues, cfg.regions, live.rps]);
  // Jovial, 14 Dec (late): the financial year the dashboards count by is Finance › Setup's
  setFyStart(comm.settings.fyStart);
  setDashSource(src);
  const dv = dashVersion();

  if (!key) return <p className="muted">You don’t have any dashboards.</p>;
  const readOnly = !canEdit(eff, key);
  const viewLine = (what: string) => (readOnly ? <ViewOnlyNote page>{`View only: you can look at ${what}, not change them.`}</ViewOnlyNote> : null);
  const body =
    key === 'overview' ? (
      <DashOverview />
    ) : key === 'admissions' ? (
      <DashAdmissions />
    ) : key === 'sales' ? (
      <DashSales />
    ) : key === 'finance' ? (
      <DashFinance />
    ) : key === 'leadership' ? (
      <DashLeadership />
    ) : key === 'settings' ? (
      <>
        {viewLine('these settings')}
        <DashSettingsPage me={me} say={say} openAccess={onAccess} />
      </>
    ) : (
      <>
        {viewLine('the targets')}
        <DashTargets say={say} me={me} scope={myScope} />
      </>
    );
  return (
    // the dashboards decide what can be changed themselves, whatever the page around them is
    <ViewOnlyProvider on={readOnly && (key === 'settings' || key === 'targets')}>
      <OpenAppContext.Provider value={onOpenApp ?? null}>
      <OpenAppsContext.Provider value={onOpenApps ?? null}>
      <OpenLinesContext.Provider value={onOpenLines ?? null}>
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
      <div key={`${key}-${dv}`} className="dash-body" data-dash={key}>
        {body}
      </div>
      </OpenLinesContext.Provider>
      </OpenAppsContext.Provider>
      </OpenAppContext.Provider>
    </ViewOnlyProvider>
  );
}
