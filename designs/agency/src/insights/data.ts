/**
 * The shapes the dashboards read (Jovial, 18 Nov; 4 Dec, R431: the records are the portal's own, reshaped by
 * `fromPortal.ts`, never a set of their own): RPs, students, applications and each application's dated status changes,
 * with Admin's sales regions, queues and people. Nothing derived is stored: every count, rate, list and chart is worked
 * out from these in `metrics.ts`. `ruleBreaks` checks an application against the portal's own rules.
 */
import type { Destination } from '../data/courses';
import { CLOSE_AT, DEFER_KIND, DEFER_RESTART, STAGES, STATUS, type EndKind, type StatusKey } from '../data/applications';
import { OTHER_REASON, sampleCloseReasons, type Queue, type Region, type User } from '../admin/data/config';
import type { RpStatus } from '../institution/data/records';

/** One status change: the status it moved to, and when (ms). Closing is `closed` with the end's kind. */
export type Move = { s: StatusKey; at: number };
/** `counsellors`: the RP's own staff who make its applications (each application names one: the RP contact on it). */
export type RepRp = { id: string; name: string; country: string; state: string; city: string; region: string; bdm: string; mp?: string; counsellors: string[]; status: RpStatus };
export type RepStudent = { id: string; name: string; nationality: string };
export type RepApp = {
  id: string;
  student: string;
  rp: string;
  /** Kept when the application was made (18 Nov): the RP's country and sales region, its BDM (the enrolment BDM) and
   *  the IP's priority for that region, so later changes don't rewrite history. */
  country: string;
  region: string;
  bdm: string;
  priority: boolean;
  /** The Admissions officer who worked it. */
  officer: string;
  /** The RP's counsellor on it (the application's RP contact). */
  counsellor: string;
  course: string;
  uni: string;
  dest: Destination;
  /** The month the course starts, YYYY-MM. */
  intake: string;
  created: number;
  moves: Move[];
  end?: { kind: EndKind; at: number; reason: string };
  /** Documents on the application. */
  docs: number;
  /** Jovial, 15 Dec 15:06: documents asked for and still to upload, on the RP (the application's open requests). */
  docsPending?: number;
  /** Q10 (2 Dec): a deferral chain, as on the application: the one this continues after, and the one it continues as. */
  deferredFrom?: string;
  deferredTo?: string;
  /** Counting by the date of the status change (3 Dec): the From–To window a checkpoint must be reached in. Set by the filters, never stored. */
  win?: [number, number];
};
export type Reporting = { rps: RepRp[]; students: RepStudent[]; apps: RepApp[]; users: User[]; queues: Queue[]; regions: Region[] };

/**
 * Jovial, 3 Dec: the sample follows the portal's rules. What an application's dated history may hold, from the
 * application model (STATUS, CLOSE_AT, Defer): every break found, as words (none for a good one).
 * - It starts at Waiting for documents when received, or (a deferral's copy) at Defer's restart status the moment its
 *   original closed as Deferred, linked both ways, for a later intake.
 * - Its statuses are the journey's, in time order, and never go back a stage (only Global Ops moves back; the sample
 *   has none).
 * - An interview failed closes the application next, the way its status says.
 * - Closed is the last change, and only with how and why: a way its stage allows, a reason Admin lists for it.
 *   Deferred always has its copy. Student enrolled is final.
 */
export function ruleBreaks(a: RepApp, byId: Map<string, RepApp>, reasons: Partial<Record<EndKind, string[]>> = CLOSE_REASONS): string[] {
  const out: string[] = [];
  const m = a.moves;
  if (!m.length) return ['no status changes'];
  const copyOf = a.deferredFrom ? byId.get(a.deferredFrom) : undefined;
  if (a.deferredFrom) {
    if (m[0].s !== DEFER_RESTART) out.push(`a deferral's copy starts at ${m[0].s}, not ${DEFER_RESTART}`);
    if (!copyOf || copyOf.deferredTo !== a.id || copyOf.end?.kind !== DEFER_KIND || copyOf.end.at !== a.created) out.push('a copy without its Deferred original');
    if (copyOf && a.intake <= copyOf.intake) out.push('a deferral to an intake that isn’t later');
  } else if (m[0].s !== 'docs') out.push(`starts at ${m[0].s}, not Waiting for documents`);
  if (m[0].at !== a.created) out.push('the first status change isn’t the day it was received');
  let stage = -1;
  m.forEach((x, i) => {
    if (!(x.s in STATUS)) out.push(`unknown status ${x.s}`);
    if (i && x.at < m[i - 1].at) out.push('status changes out of time order');
    const prev = i ? m[i - 1].s : undefined;
    if (prev && prev !== 'closed' && STATUS[prev].closes && x.s !== 'closed') out.push(`${prev} doesn’t close the application`);
    if (prev === 'enrolled') out.push('a change after Student Enrolled');
    if (prev === 'closed') out.push('a change after closing');
    if (x.s === 'closed') return;
    if (STATUS[x.s].stage < stage) out.push(`moves back from stage ${stage} to ${STATUS[x.s].stage}`);
    stage = Math.max(stage, STATUS[x.s].stage);
  });
  const last = m[m.length - 1];
  if ((last.s === 'closed') !== !!a.end) out.push(last.s === 'closed' ? 'closed without how' : 'a close that isn’t the last change');
  if (a.end) {
    const before = m.length > 1 ? m[m.length - 2].s : undefined;
    if (!before || before === 'closed') out.push('closed with no status before it');
    else {
      if (!CLOSE_AT[STATUS[before].stage].includes(a.end.kind)) out.push(`${a.end.kind} isn’t a way to close at ${STAGES[STATUS[before].stage]}`);
      if (STATUS[before].closes && STATUS[before].closes !== a.end.kind) out.push(`${before} closes as ${STATUS[before].closes}, not ${a.end.kind}`);
    }
    if (a.end.at !== last.at) out.push('the close isn’t dated with its change');
    if (!(reasons[a.end.kind] ?? [OTHER_REASON]).includes(a.end.reason)) out.push(`“${a.end.reason}” isn’t a reason for ${a.end.kind}`);
    if (a.end.kind === DEFER_KIND && (!a.deferredTo || byId.get(a.deferredTo)?.deferredFrom !== a.id)) out.push('Deferred without its copy');
  }
  if (a.deferredTo && a.end?.kind !== DEFER_KIND) out.push('a link to a copy without closing as Deferred');
  return out;
}

/** Why applications close: Admin's Closing reasons for each way of closing (Jovial, 18 Nov). */
const CLOSE_REASONS = Object.fromEntries(sampleCloseReasons().map((x) => [x.kind, x.reasons])) as Partial<Record<EndKind, string[]>>;
