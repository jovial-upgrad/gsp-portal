/**
 * The dashboards' applications (Nesil's dashboards, 3–14 Dec; Jovial, 14 Dec: the platform's records, not a sample):
 * every application the role's pages hold (source.ts), each with where it's going and who's on it (the filters), where
 * it stands (a step on the journey, its stage and status), when it came in and when its status last changed (days
 * idle), and, if it closed, how.
 */
import { todayIso } from '../../institution/data/records';
import { dashSource, platformApps, type DashApp, type Slab } from './source';
import { STAGES, STATUS, type StatusKey } from '../../data/applications';
export type { DashApp } from './source';

/**
 * The journey's checkpoints, in order (an application's `step`): the platform's stages and statuses. An application's
 * own stage and status are on it (`stage`, `status`); these name the checkpoints it has passed.
 */
const STEP_KEYS = ['docs', 'checking', 'ready', 'lodged', 'conditions', 'uol', 'deposit', 'paid', 'acceptrec', 'visasub', 'enrolled'] as const satisfies readonly StatusKey[];
/** Jovial, 21 Dec: the names come from the journey itself (the Stage - Status sheet's final tab), never written here. */
export const STEPS: { stage: string; status: string }[] = STEP_KEYS.map((k) => ({ stage: STAGES[STATUS[k].stage], status: STATUS[k].text }));
/** The platform's nine stages, in order: the rows of every "by stage" card. */
export const STAGE_ROWS: string[] = [...STAGES];

const stepName = (i: number) => STEPS[i].status;
/** The milestones the cards count: an application has reached one once its step is at or past it. */
export const MILESTONES = [
  { key: 'all', label: 'Applications', from: 0 },
  { key: 'submitted', label: STAGES[2] as string, from: 3 },
  { key: 'offer', label: STAGES[3] as string, from: 4 },
  { key: 'paid', label: stepName(7), from: 7 },
  { key: 'cas', label: stepName(8), from: 8 },
  { key: 'enrolled', label: stepName(10), from: 10 },
] as const;
/** The Application Funnel's stages (3 Dec): an application has reached one once its step is at or past it; Visa
 * granted counts the granted visas. */
export const FUNNEL: { label: string; reached: (a: DashApp) => boolean }[] = [
  { label: STAGES[0], reached: () => true },
  { label: STAGES[2], reached: (a) => a.step >= 3 },
  { label: STAGES[3], reached: (a) => a.step >= 4 },
  { label: stepName(5), reached: (a) => a.step >= 5 },
  { label: stepName(7), reached: (a) => a.step >= 7 },
  { label: stepName(8), reached: (a) => a.step >= 8 },
  { label: stepName(9), reached: (a) => a.step >= 9 },
  { label: STATUS.startdate.text, reached: (a) => a.visa },
  { label: stepName(10), reached: (a) => a.step >= 10 },
];
export type MilestoneKey = (typeof MILESTONES)[number]['key'] | 'idle';


/** Today, as the platform's clock has it. */
export const TODAY = todayIso();
/** The intakes the applications are for, soonest first ("Sep 2026"). */
export const intakesOf = (): string[] => [...new Set(platformApps().map((a) => a.intake))].sort((a, b) => Date.parse(`1 ${a}`) - Date.parse(`1 ${b}`));

/** The applications the dashboards count: the platform's (the name stays from Nesil's sample, so her pages read it). */
export function sampleDashApps(): DashApp[] {
  return platformApps();
}

/** A university's top commission tier and the engine's count toward it (enrolled, its own window); none without tiers. */
export const topSlabOf = (university: string): Slab | null => dashSource().slabs.get(university) ?? null;
