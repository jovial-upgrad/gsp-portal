/**
 * The dashboards' applications (Nesil's dashboards, 3–14 Dec; Jovial, 14 Dec: the platform's records, not a sample):
 * every application the role's pages hold (source.ts), each with where it's going and who's on it (the filters), where
 * it stands (a step on the journey, its stage and status), when it came in and when its status last changed (days
 * idle), and, if it closed, how.
 */
import { todayIso } from '../../institution/data/records';
import { dashSource, platformApps, type DashApp, type Slab } from './source';
export type { DashApp } from './source';

/**
 * The journey's checkpoints, in order (an application's `step`): the platform's stages and statuses. An application's
 * own stage and status are on it (`stage`, `status`); these name the checkpoints it has passed.
 */
export const STEPS = [
  { stage: 'Application initiated', status: 'Waiting for documents' },
  { stage: 'Quality check', status: 'Pending verification' },
  { stage: 'Quality check', status: 'Ready to submit' },
  { stage: 'Submitted to university', status: 'With the university' },
  { stage: 'Offer received', status: 'Conditional offer received – conditions pending' },
  { stage: 'Deposit', status: 'Unconditional offer letter received' },
  { stage: 'Confirmation letter', status: 'Tuition or deposit pending' },
  { stage: 'Confirmation letter', status: 'Tuition or deposit paid' },
  { stage: 'Confirmation letter', status: 'Confirmation letter received' },
  { stage: 'Visa', status: 'Visa decision pending' },
  { stage: 'Enrolment', status: 'Student enrolled' },
] as const;
/** The platform's nine stages, in order: the rows of every "by stage" card. */
export const STAGE_ROWS = ['Application initiated', 'Quality check', 'Submitted to university', 'Offer received', 'Verification', 'Deposit', 'Confirmation letter', 'Visa', 'Enrolment'];

/** The milestones the cards count: an application has reached one once its step is at or past it. */
export const MILESTONES = [
  { key: 'all', label: 'Applications', from: 0 },
  { key: 'submitted', label: 'Submitted to university', from: 3 },
  { key: 'offer', label: 'Offer received', from: 4 },
  { key: 'paid', label: 'Tuition or deposit paid', from: 7 },
  { key: 'cas', label: 'Confirmation letter received', from: 8 },
  { key: 'enrolled', label: 'Student enrolled', from: 10 },
] as const;
/** The Application Funnel's stages (3 Dec): an application has reached one once its step is at or past it; Visa
 * granted counts the granted visas. */
export const FUNNEL: { label: string; reached: (a: DashApp) => boolean }[] = [
  { label: 'Application initiated', reached: () => true },
  { label: 'Submitted to university', reached: (a) => a.step >= 3 },
  { label: 'Offer received', reached: (a) => a.step >= 4 },
  { label: 'Unconditional offer letter received', reached: (a) => a.step >= 5 },
  { label: 'Tuition or deposit paid', reached: (a) => a.step >= 7 },
  { label: 'Confirmation letter received', reached: (a) => a.step >= 8 },
  { label: 'Visa decision pending', reached: (a) => a.step >= 9 },
  { label: 'Visa granted', reached: (a) => a.visa },
  { label: 'Student enrolled', reached: (a) => a.step >= 10 },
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
