/**
 * The dashboards' own records, shared by every role that has Dashboards (3 Dec): the Dashboard settings, the target
 * versions and their log, the target version picked (one choice for every dashboard), and the filters each role last
 * picked. Stands in for the product's reporting service: a version saved or a setting changed shows in every role at once.
 */
import { useSyncExternalStore } from 'react';
import { commState, ctxUnis, ipName } from '../finance/commission/store';
import { cfgState } from '../admin/data/cfg';
import type { Reporting } from './data';
import { fromPortal } from './fromPortal';
import { gspApplications, gspStudents } from '../data/partnerApps';
import { ctxRps } from '../finance/commission/store';
import { noFilters, sampleInsightSettings, settingsChanges, type Filters, type InsightSettings } from './metrics';
import { ratesFrom, sampleTargetLog, sampleTargets, type DashLog, type TargetVersion } from './targets';

/** `log`: one log for Targets and Dashboard settings (3 Dec), newest first; each page shows its own lines. */
type State = { settings: InsightSettings; targets: TargetVersion[]; log: DashLog[]; pick: string | null; filters: Record<string, Filters> };

let base: Reporting | null = null;
/**
 * The portal's seeded records as the dashboards read them (R431, 4 Dec): the GSP pages' applications and students, RP
 * Ops' RPs and Admin's people. Only for seeding the target versions (their names resolve against these); the dashboards
 * themselves read the role's live records.
 */
export const reportingBase = () => {
  if (base) return base;
  const c = cfgState();
  return (base = fromPortal({ apps: gspApplications(), students: gspStudents(''), rps: ctxRps(), users: c.users, queues: c.queues, regions: c.regions }));
};
/** The IPs targets can be set for: the universities' institution partners. */
export const targetIps = () => [...new Set(ctxUnis().map((u) => ipName(u.ip)).filter(Boolean))];

let state: State | null = null;
const subs = new Set<() => void>();
const seed = (): State => {
  const targets = sampleTargets(reportingBase(), commState().settings.gsp.name, targetIps(), ratesFrom(cfgState().fx));
  return { settings: sampleInsightSettings(), targets, log: sampleTargetLog(targets), pick: null, filters: {} };
};
const now = (): State => (state ??= seed());
const put = (fn: (s: State) => State) => {
  state = fn(now());
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
const useState_ = () => useSyncExternalStore(subscribe, now, now);

let seq = 0;
/** The Settings lines for a change: one per setting changed, old → new (3 Dec). */
export const settingsLog = (a: InsightSettings, b: InsightSettings, by: string, at: number): DashLog[] =>
  settingsChanges(a, b).map((c) => ({ id: `sl-${at.toString(36)}-${(++seq).toString(36)}`, at, by, area: 'settings', what: 'setting', metric: c.label, old: c.old, new: c.new, text: `${by} changed ${c.label}: ${c.old} → ${c.new}.` }));
/** The settings, and saving them as someone: every setting changed is a log line. */
export const useDashSettings = (): [InsightSettings, (s: InsightSettings, by: string) => void] => [useState_().settings, (settings, by) => put((s) => ({ ...s, settings, log: [...settingsLog(s.settings, settings, by, Date.now()), ...s.log] }))];
/** The dashboards' log (Targets and Settings lines). */
export const useDashLog = () => useState_().log;
/** The target versions and the log, changed together (every change is a log line). */
export const useTargets = (): [TargetVersion[], DashLog[], (fn: (v: { versions: TargetVersion[]; log: DashLog[] }) => { versions: TargetVersion[]; log: DashLog[] }) => void] => {
  const st = useState_();
  return [st.targets, st.log, (fn) => put((s) => {
    const r = fn({ versions: s.targets, log: s.log });
    // a picked version that's gone (or a draft): back to the latest active
    return { ...s, targets: r.versions, log: r.log, pick: s.pick && r.versions.some((v) => v.id === s.pick && v.status === 'Published') ? s.pick : null };
  })];
};
/** The version every dashboard compares with (3 Dec): null follows the latest active. */
export const useTargetPick = (): [string | null, (id: string | null) => void] => [useState_().pick, (pick) => put((s) => ({ ...s, pick }))];
/** The filter bar every dashboard shares, as this role last left it. */
export const useDashFilters = (who: string): [Filters, (f: Filters) => void] => [{ ...noFilters(), ...useState_().filters[who] }, (f) => put((s) => ({ ...s, filters: { ...s.filters, [who]: f } }))];
/** Back to the seeded records (tests). */
export const resetDashboards = () => {
  state = null;
  subs.forEach((f) => f());
};
/** 14 Dec: the target versions and their log as they stand (Nesil's Targets page starts from them). */
export const targetsSnapshot = () => ({ versions: now().targets, log: now().log });
