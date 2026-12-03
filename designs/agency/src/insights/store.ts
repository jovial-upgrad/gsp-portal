/**
 * The dashboards' own records, shared by every role that has Dashboards (3 Dec): the Dashboard settings, the target
 * versions and their log, the target version picked (one choice for every dashboard), and the filters each role last
 * picked. Stands in for the product's reporting service: a version saved or a setting changed shows in every role at once.
 */
import { useSyncExternalStore } from 'react';
import { commState, ctxUnis, ipName } from '../finance/commission/store';
import { cfgState } from '../admin/data/cfg';
import { sampleReporting, type Reporting } from './data';
import { noFilters, sampleInsightSettings, type Filters, type InsightSettings } from './metrics';
import { sampleTargetLog, sampleTargets, targetCurrencies, type TargetLog, type TargetVersion } from './targets';

type State = { settings: InsightSettings; targets: TargetVersion[]; log: TargetLog[]; pick: string | null; filters: Record<string, Filters> };

let base: Reporting | null = null;
/** The reporting set the daily job fills (seeded once). */
export const reportingBase = () => (base ??= sampleReporting());
/** The IPs targets can be set for: the universities' institution partners. */
export const targetIps = () => [...new Set(ctxUnis().map((u) => ipName(u.ip)).filter(Boolean))];

let state: State | null = null;
const subs = new Set<() => void>();
const seed = (): State => {
  const targets = sampleTargets(reportingBase(), commState().settings.gsp.name, targetIps(), targetCurrencies(cfgState().fx));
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

export const useDashSettings = (): [InsightSettings, (s: InsightSettings) => void] => [useState_().settings, (settings) => put((s) => ({ ...s, settings }))];
/** The target versions and their log, changed together (every change is a log line). */
export const useTargets = (): [TargetVersion[], TargetLog[], (fn: (v: { versions: TargetVersion[]; log: TargetLog[] }) => { versions: TargetVersion[]; log: TargetLog[] }) => void] => {
  const st = useState_();
  return [st.targets, st.log, (fn) => put((s) => {
    const r = fn({ versions: s.targets, log: s.log });
    // a picked version that's gone: back to the latest active
    return { ...s, targets: r.versions, log: r.log, pick: s.pick && r.versions.some((v) => v.id === s.pick) ? s.pick : null };
  })];
};
/** The version every dashboard compares with (3 Dec): null follows the latest active. */
export const useTargetPick = (): [string | null, (id: string | null) => void] => [useState_().pick, (pick) => put((s) => ({ ...s, pick }))];
/** The filter bar every dashboard shares, as this role last left it. */
export const useDashFilters = (who: string): [Filters, (f: Filters) => void] => [useState_().filters[who] ?? noFilters(), (f) => put((s) => ({ ...s, filters: { ...s.filters, [who]: f } }))];
/** Back to the seeded records (tests). */
export const resetDashboards = () => {
  state = null;
  subs.forEach((f) => f());
};
