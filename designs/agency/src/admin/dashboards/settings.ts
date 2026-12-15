/**
 * Dashboards › Dashboard settings' store (Nesil, 10 Dec; Jovial's design guide, 9 Dec): what every dashboard counts
 * with. A saved change shows on every dashboard at once, and every save is logged as plain sentences.
 */
import { useSyncExternalStore } from 'react';
import { TODAY } from './data';

export type DashSettings = {
  idleDays: number;
  idleSteps: number[];
  ageBuckets: number[];
  deadlineWindows: number[];
  docBands: number[];
  rpTrackerMonths: number;
  overviewDays: number;
  overviewWeeks: number;
  genDays: number;
  genWeeks: number;
  genMonths: number;
  countryWeeks: number;
  activeMonths: number;
  templateFrom: number;
  priorityShare: number;
  incentiveCurrency: string;
  incentivePer: number;
  admissionMeans: string;
  registeredStatuses: string[];
  forecastMonths: number;
  financeWindow: number;
  goodGp: number;
  directTypes: string[];
  rpCostTypes: string[];
  optionalType: string;
};

export const DEFAULTS: DashSettings = {
  idleDays: 5,
  idleSteps: [3, 5, 7, 10, 15, 30],
  ageBuckets: [0, 3, 6, 11, 21, 31],
  deadlineWindows: [7, 15, 30],
  docBands: [0, 1, 4, 7, 10],
  rpTrackerMonths: 2,
  overviewDays: 60,
  overviewWeeks: 52,
  genDays: 14,
  genWeeks: 12,
  genMonths: 12,
  countryWeeks: 12,
  activeMonths: 12,
  templateFrom: 1,
  priorityShare: 60,
  incentiveCurrency: 'INR',
  incentivePer: 5000,
  // Jovial, 15 Dec: an admission is a student enrolled (the page and the setting agree)
  admissionMeans: 'Student enrolled',
  registeredStatuses: ['Verified', 'Active'],
  forecastMonths: 3,
  financeWindow: 12,
  goodGp: 1400,
  // Jovial, 15 Dec: direct = course commission, IP commission and adjustments (as the pages counted)
  directTypes: ['Course commission', 'IP commission', 'Adjustment'],
  rpCostTypes: ['Course commission', 'Additional commission'],
  optionalType: 'Additional commission',
};

export type SLog = { id: string; at: string; who: string; lines: string[] };
type State = { s: DashSettings; log: SLog[] };

let state: State = {
  s: DEFAULTS,
  // 14 Dec: the log holds only the changes made here (no seeded lines)
  log: [],
};
const subs = new Set<() => void>();
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
/** The settings as saved, outside React (helpers the pages call). */
export const settingsNow = () => state.s;
export const useSettings = () => useSyncExternalStore(sub, () => state.s, () => state.s);
export const useSettingsLog = () => useSyncExternalStore(sub, () => state.log, () => state.log);
let n = 3;
export function saveSettings(next: DashSettings, who: string, lines: string[]) {
  const d = new Date();
  const at = `${TODAY}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  state = { s: next, log: [{ id: `sl${n++}`, at, who, lines }, ...state.log] };
  subs.forEach((f) => f());
}
