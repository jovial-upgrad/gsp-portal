/**
 * An RP's standing (Jovial, 8 Dec): the statuses GSP sets or a rule sets, beside onboarding's (documents, agreement).
 *
 * - **Suspended**: RP Ops or GSP · Admin suspends an RP that has signed its agreement (or gone dormant), with a reason.
 *   New applications are paused; live ones carry on; commission is held (D23). **Reactivate** returns it to the status
 *   it had before. A BDM can't suspend: they ask RP Ops in a thread.
 * - **Dormant**: a rule. An RP with a signed agreement and no application created in the last N months (GSP · Admin ›
 *   Recruitment, "An RP goes dormant after", 6) is Dormant from the day those months ran out; it's back to Agreement
 *   signed as soon as it creates one. Counted from its last application, or from the day its agreement was signed when
 *   it has none. Its BDM gets a task to call it (task rule T108).
 * - **Rejected**: RP Ops (BAP) rejects an agency while its onboarding is still open (Not activated, Under review,
 *   Documents sent back), with a reason. Final: there's no undo; the agency signs up again to try again.
 *
 * Each change is logged on the RP; the RP's users and its BDM hear of it by bell and email (the rules below).
 */
import type { RecruitmentPartner, RpStatus } from '../institution/data/records';
import type { Note } from './inbox';
import { sampleRpDormantMonths } from '../admin/data/config';
import { gspApplications } from './partnerApps';
import { HOME_RP } from '../institution/rps';

const DAY = 86_400_000;
export type StandingEvent = 'suspended' | 'reactivated' | 'rejected' | 'dormant' | 'active';
/** A suspension: who, when, why, and the status it returns to on Reactivate. */
export type Held = { was: RpStatus; by: string; at: number; reason: string };
/** A rejection (final). */
export type Rejection = { by: string; at: number; reason: string };

/** Suspend is offered on an RP that has signed its agreement, or gone dormant. */
export const canSuspend = (s: RpStatus) => s === 'Agreement signed' || s === 'Dormant';
/** Reject is offered while the agency's onboarding is still open. */
export const canReject = (s: RpStatus) => s === 'Not activated' || s === 'Verifying' || s === 'Documents sent back';

/* ---------- Dormant, by rule ---------- */

let monthsSource: (() => number | undefined) | null = null;
/** GSP · Admin's store tells the rule its setting (admin/data/cfg.ts sets this; the seeded value until it's read). */
export const setDormantMonthsSource = (f: () => number | undefined) => void (monthsSource = f);
/** "An RP goes dormant after (months) with no application": Admin's setting, or its seeded value. */
export const dormantMonths = () => monthsSource?.() ?? sampleRpDormantMonths();

const addMonths = (t: number, n: number) => {
  const d = new Date(t);
  d.setMonth(d.getMonth() + n);
  return d.getTime();
};
const at930 = (iso: string) => new Date(`${iso}T09:30`).getTime();
const isoOf = (t: number) => new Date(t).toISOString().slice(0, 10);
/** The day the RP's agreement was signed (its activity says), else the day it signed up. */
export const signedAt = (r: Pick<RecruitmentPartner, 'activity' | 'since'>) => at930(r.activity.find((a) => /agreement signed/i.test(a.what))?.at ?? r.since);

/**
 * The rule: given the stored status and the RP's last application, what its status is today. Only an RP with a signed
 * agreement (or one the rule made dormant) moves; every other status is GSP's or onboarding's and stays.
 */
export function standingOf(stored: RpStatus, lastActive: number, months: number, now: number): { status: RpStatus; since?: number } {
  if (stored !== 'Agreement signed' && stored !== 'Dormant') return { status: stored };
  if (!(months > 0)) return { status: 'Agreement signed' };
  const since = addMonths(lastActive, months);
  return now >= since ? { status: 'Dormant', since } : { status: 'Agreement signed' };
}

let lastByRp: Map<string, number> | null = null;
/** When each RP (by name) last created an application, from the applications every role reads. */
const lastApplications = () => {
  if (lastByRp) return lastByRp;
  const m = new Map<string, number>();
  for (const a of gspApplications()) {
    const k = a.rp ?? HOME_RP;
    m.set(k, Math.max(m.get(k) ?? 0, a.created));
  }
  return (lastByRp = m);
};
/** The RP's last activity the rule counts from: its last application, or the day its agreement was signed. */
export const lastActiveOf = (r: Pick<RecruitmentPartner, 'name' | 'activity' | 'since'>, last = lastApplications()) => Math.max(last.get(r.name) ?? 0, signedAt(r));

/**
 * The RPs with the rule applied: Dormant where the months have run out (with the activity line the rule writes), back
 * to Agreement signed where an application has come in since.
 */
export function withStanding<T extends Pick<RecruitmentPartner, 'name' | 'status' | 'activity' | 'since'>>(list: T[], months = dormantMonths(), now = Date.now()): T[] {
  return list.map((r) => {
    const s = standingOf(r.status, lastActiveOf(r), months, now);
    if (s.status === r.status && !(s.status === 'Dormant' && s.since && !r.activity.some((a) => /^Dormant:/.test(a.what)))) return r;
    const activity = r.activity.filter((a) => !/^Dormant:/.test(a.what));
    return { ...r, status: s.status, activity: s.status === 'Dormant' && s.since ? [{ at: isoOf(s.since), what: dormantLine(months) }, ...activity] : activity };
  });
}
/** The line the rule writes on the RP's activity. */
export const dormantLine = (months: number) => `Dormant: no application in ${months} ${months === 1 ? 'month' : 'months'}`;
/** The day the rule made the RP dormant (from its activity line), or null. */
export const dormantSince = (r: Pick<RecruitmentPartner, 'status' | 'activity'>) => {
  if (r.status !== 'Dormant') return null;
  const a = r.activity.find((x) => /^Dormant:/.test(x.what));
  return a ? at930(a.at) : null;
};

/* ---------- Suspend, reactivate, reject ---------- */

type WithStanding = { status: RpStatus; held?: Held; rejected?: Rejection };
/** Suspend: the status it returns to is kept. */
export const suspendRp = <T extends WithStanding>(r: T, by: string, reason: string, at: number): T => ({ ...r, status: 'Suspended', held: { was: r.status, by, at, reason } });
/** Reactivate: back to the status it had before it was suspended. */
export const reactivateRp = <T extends WithStanding>(r: T): T => ({ ...r, status: r.held?.was ?? 'Agreement signed', held: undefined });
/** Reject: final. */
export const rejectRp = <T extends WithStanding>(r: T, by: string, reason: string, at: number): T => ({ ...r, status: 'Rejected', rejected: { by, at, reason } });

/* ---------- who hears of it: the rules ---------- */

/** Who a standing change notifies, and how (bell and email): the RP's users, and its BDM. */
export type StandingRule = { event: StandingEvent; to: ('rp' | 'bdm')[]; channels: ('bell' | 'email')[]; title: (rp: string) => string; text: (o: { rp: string; reason?: string; bdm: string; months: number }) => string };
export const STANDING_RULES: StandingRule[] = [
  { event: 'suspended', to: ['rp', 'bdm'], channels: ['bell', 'email'], title: (rp) => `${rp} is suspended`, text: (o) => `New applications are paused. Live applications carry on. ${o.reason ? `Why: ${o.reason}. ` : ''}Talk to ${o.bdm}.` },
  { event: 'reactivated', to: ['rp', 'bdm'], channels: ['bell', 'email'], title: (rp) => `${rp} is active again`, text: () => 'New applications are open again.' },
  { event: 'rejected', to: ['rp', 'bdm'], channels: ['bell', 'email'], title: (rp) => `GSP couldn’t activate ${rp}`, text: (o) => `${o.bdm} will call to explain.` },
  { event: 'dormant', to: ['bdm'], channels: ['bell'], title: (rp) => `${rp} has gone dormant`, text: (o) => `No application in ${o.months} months. Call them.` },
];
export const ruleFor = (e: StandingEvent) => STANDING_RULES.find((r) => r.event === e);
/** The log line a change writes: what happened, and who the rule told. */
export function standingLog(e: StandingEvent, o: { rp: string; by: string; reason?: string; contact: string; bdm: string; was?: string }) {
  const rule = ruleFor(e);
  const told = rule ? `${rule.channels.map((c) => (c === 'bell' ? 'Notified' : 'emailed')).join(' and ')} ${rule.to.map((t) => (t === 'rp' ? `${o.contact} (${o.rp})` : `${o.bdm} (BDM)`)).join(' and ')}` : '';
  const what = e === 'suspended' ? `Suspended by ${o.by}: ${o.reason}` : e === 'reactivated' ? `Reactivated by ${o.by}${o.was ? `: back to ${o.was}` : ''}` : e === 'rejected' ? `Agency rejected by ${o.by}: ${o.reason}` : e;
  return told ? `${what}. ${told}.` : `${what}.`;
}

/** A logged standing change, as the notifications read it. */
export type StandingLogEntry = { at: number; standing?: StandingEvent; reason?: string };
/**
 * The bell notifications the rules make from the RPs' logged changes and the dormant rule: for an RP's own portal
 * (`agency`) or for a BDM (`bdm`).
 */
export function standingNotes(rps: (Pick<RecruitmentPartner, 'id' | 'name' | 'status' | 'activity'> & { recruitment?: string; bdm?: string; log?: StandingLogEntry[] })[], who: { agency?: string; bdm?: string }, months = dormantMonths()): Note[] {
  const out: Note[] = [];
  for (const r of rps) {
    const bdm = r.recruitment ?? r.bdm ?? '';
    const mine = who.agency ? r.name === who.agency : !!who.bdm && bdm === who.bdm;
    if (!mine) continue;
    const role: 'rp' | 'bdm' = who.agency ? 'rp' : 'bdm';
    const events: { e: StandingEvent; at: number; reason?: string }[] = (r.log ?? []).filter((l) => l.standing).map((l) => ({ e: l.standing!, at: l.at, reason: l.reason }));
    const since = dormantSince(r);
    if (since) events.push({ e: 'dormant', at: since });
    for (const ev of events) {
      const rule = ruleFor(ev.e);
      if (!rule || !rule.to.includes(role) || !rule.channels.includes('bell')) continue;
      out.push({ id: `standing-${r.id}-${ev.e}-${ev.at}`, kind: 'system', title: rule.title(r.name), text: rule.text({ rp: r.name, reason: ev.reason, bdm, months }), at: ev.at, to: { page: 'home' } });
    }
  }
  return out.sort((a, b) => b.at - a.at);
}
/** Reset the cached last-application days (tests). */
export const resetStanding = () => void (lastByRp = null);
export { DAY as STANDING_DAY };

/** An agency's own notification of its standing (its portal's bell), from the same rules. */
export function standingNoteFor(agency: string, st: { status: 'Suspended' | 'Rejected'; reason: string; at: number }, bdm: string): Note | null {
  const rule = ruleFor(st.status === 'Suspended' ? 'suspended' : 'rejected');
  if (!rule || !rule.to.includes('rp') || !rule.channels.includes('bell')) return null;
  return { id: `standing-own-${st.status}-${st.at}`, kind: 'system', title: rule.title(agency), text: rule.text({ rp: agency, reason: st.reason, bdm, months: dormantMonths() }), at: st.at, to: { page: 'home' } };
}
/**
 * The why and when for the RP portal's Suspended and Rejected presets, from a seeded RP in that status (its activity
 * line), so the portal shows a record's reason rather than words of its own.
 */
export function seededStanding(status: 'Suspended' | 'Rejected', rps: Pick<RecruitmentPartner, 'status' | 'activity'>[]) {
  const r = rps.find((x) => x.status === status);
  const a = r?.activity.find((x) => x.what.startsWith(status));
  const why = (a?.what ?? '').replace(new RegExp(`^${status}:?\\s*`), '');
  return { status, reason: why ? why[0].toUpperCase() + why.slice(1) : '', at: a ? at930(a.at) : Date.now() };
}
