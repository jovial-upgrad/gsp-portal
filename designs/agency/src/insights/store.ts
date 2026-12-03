/**
 * The dashboards' own records, shared by every role that has Dashboards (3 Dec): the Dashboard settings and the
 * target versions Admin keeps, read by every role's dashboards, and the filters each role last picked. Stands in for
 * the product's reporting service: a version made current or a setting saved shows in every role at once.
 */
import { useSyncExternalStore } from 'react';
import { commState } from '../finance/commission/store';
import { sampleReporting, type Reporting } from './data';
import { noFilters, sampleInsightSettings, type Filters, type InsightSettings } from './metrics';
import { sampleTargets, type TargetVersion } from './targets';

type State = { settings: InsightSettings; targets: TargetVersion[]; filters: Record<string, Filters> };

let base: Reporting | null = null;
/** The reporting set the daily job fills (seeded once). */
export const reportingBase = () => (base ??= sampleReporting());

let state: State | null = null;
const subs = new Set<() => void>();
const now = (): State => (state ??= { settings: sampleInsightSettings(), targets: sampleTargets(reportingBase(), commState().settings.gsp.name), filters: {} });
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
export const useTargets = (): [TargetVersion[], (fn: (v: TargetVersion[]) => TargetVersion[]) => void] => [useState_().targets, (fn) => put((s) => ({ ...s, targets: fn(s.targets) }))];
/** The filter bar every dashboard shares, as this role last left it. */
export const useDashFilters = (who: string): [Filters, (f: Filters) => void] => [useState_().filters[who] ?? noFilters(), (f) => put((s) => ({ ...s, filters: { ...s.filters, [who]: f } }))];
/** Back to the seeded records (tests). */
export const resetDashboards = () => {
  state = null;
  subs.forEach((f) => f());
};
