import { dormantSince } from '../../data/rpStanding';
/**
 * My work (Jovial, 9 Nov: the PRD's "Queues and My work"): the open tasks, each made by a task rule from the seeded
 * records as they stand now, and the records waiting on someone outside GSP. Nothing here is written by hand: a rule's
 * condition is read from the records (an application's status, an RP's documents, a partner's agreement…), its task
 * lands in the queue the rule names, goes to whoever the rule's sharing picks, and is timed on the record's working
 * calendar. Times are working hours.
 */
import { peopleOf, recruitmentQueueOf, sampleQueues, sampleRegions, sampleUsers, type Queue, type Region, type User } from './config';
import { DAY_HOURS, REGIONAL, REGION_ADMISSIONS, sampleCalendars, sampleRules, spanHours, type Calendar, type RecordType, type TaskRule } from './work';
import { STATUS, STATUS_ORDER, courseOf, deferBlock, intakeStart, isOpen, movesOf, sampleApplications, statusText, type Application, type StatusKey } from '../../data/applications';
import { fullName, sampleStudents, type Student } from '../../data/students';
import { gspStudents } from '../../data/partnerApps';
import { intakeState } from '../../data/courses';
import { categoryOf, mailsFor, type BoxMail } from '../../data/mailbox';
import { sampleDb } from '../../institution/data/store';
import { agreementOf, checkedAt, isClosed, type InstitutionPartner, type RecruitmentPartner } from '../../institution/data/records';
import type { CourseRec, UniRec } from '../../institution/data/catalogue';
import { HOME_RP } from '../../gsp/rps';
import { agreementName, agreementsOf, sampleOps, type OpsRp } from '../../rpops/records/data';
import { sampleComm } from '../../finance/commission/seed';
import { rpsWithoutRecord, unisWithoutTerms } from '../../finance/commission/engine';
import { commHits, commLines, commRuleOf } from '../../finance/commission/work';
import { ACTION_FROM } from '../../finance/commission/model';
import type { CommState } from '../../finance/commission/model';

export type { RecordType };
/** A task: its rule's task text filled in, the rule that made it, its record, queue and assignee, and its clock. */
export type WorkTask = {
  id: string;
  /** The rule's ID (T5…). */
  rule: string;
  title: string;
  record: RecordType;
  /** The record's ID or name. */
  ref: string;
  /** The university, partner or RP it's about. */
  about: string;
  region: string;
  queue: string;
  assignee: string;
  waited: number;
  sla: number;
  /** When its SLA runs out (ms): its start, plus the rule's wait and SLA in working hours on the record's calendar. */
  due: number;
  /** The working calendar it's timed on. */
  cal?: string;
  /** Its rule closes on Done, so its assignee can mark it completed. */
  canComplete: boolean;
  done?: boolean;
  /** Why it was completed before its condition cleared (Q36). */
  note?: string;
  /** The record it's about, to open from the task (Finance, 1 Dec): an application, university, partner or RP. */
  link?: TaskLink;
  /** 2 Dec: the rule's name and what closes it, for the task's panel. */
  ruleName?: string;
  closes?: string;
};
/** What a task opens (Finance, 1 Dec: "we need the link to the particular application or transaction from the case"). */
export type TaskLink = { kind: 'application' | 'university' | 'ip' | 'rp' | 'course'; id: string; label: string };
/** The record a rule's hit opens, by the rule's record type: commission IP and RP work opens the partner or RP it's for. */
const linkOf = (record: RecordType, hit: { key: string; keep?: string; ref: string; about: string; link?: TaskLink }): TaskLink | undefined => {
  if (hit.link) return hit.link;
  if (hit.keep?.startsWith('ip:')) return hit.keep.startsWith('ip:uni:') ? { kind: 'university', id: hit.keep.slice(7), label: hit.about } : { kind: 'ip', id: hit.keep.slice(3), label: hit.about };
  if (hit.keep?.startsWith('rp:')) return { kind: 'rp', id: hit.keep.slice(3), label: hit.about };
  const kinds: Partial<Record<RecordType, TaskLink['kind']>> = { Application: 'application', University: 'university', 'Institution partner': 'ip', RP: 'rp', Course: 'course' };
  const kind = kinds[record];
  return kind ? { kind, id: hit.key, label: hit.ref } : undefined;
};
export type Wait = { id: string; student: string; ref: string; uni: string; status: string; on: 'RP' | 'University'; what: string; since: number; left: number | null };

/**
 * How a task stands against its SLA (QA round 3, B7): from when its SLA runs out (`due`) and the time now, on the record's
 * calendar. Breached once now is past due; Due soon when less than a working day is left; On track otherwise.
 */
export type Standing = 'track' | 'soon' | 'late' | 'done';
export const STANDING: Record<Standing, string> = { track: 'On track', soon: 'Due soon', late: 'Breached', done: 'Completed' };
/** What the SLA reads from a task: its clock, and when it runs out. */
export type Clocked = { sla: number; waited: number; due: number; done?: boolean; /** Its calendar's ID (else the first). */ cal?: string };
/** Working hours left (below 0: late), from when the task's SLA runs out. */
export const hoursLeft = (t: Clocked, now = Date.now(), cal: Calendar = calById(t.cal)) => (now >= t.due ? -workingHoursExact(t.due, now, cal) : workingHoursExact(now, t.due, cal));
export const standing = (left: number): Standing => (left < 0 ? 'late' : left < DAY_HOURS ? 'soon' : 'track');
export const taskStanding = (t: Clocked, now = Date.now()): Standing => (t.done ? 'done' : now >= t.due ? 'late' : standing(hoursLeft(t, now)));
/** "5 working hours", "3 working days"; under an hour reads "less than a working hour". */
export const whText = (wh: number) => {
  const n = Math.abs(wh);
  if (n < 1) return 'less than a working hour';
  if (n < DAY_HOURS) {
    const h = Math.floor(n);
    return `${h} working ${h === 1 ? 'hour' : 'hours'}`;
  }
  const d = Math.round(n / DAY_HOURS);
  return `${d} working ${d === 1 ? 'day' : 'days'}`;
};
/** The Waiting column: "5 days", "3 hours" (working time, said in the column's header). */
export const whShort = (wh: number) => (wh < 1 ? 'Under 1 hour' : wh < DAY_HOURS ? `${Math.floor(wh)} ${Math.floor(wh) === 1 ? 'hour' : 'hours'}` : `${Math.round(wh / DAY_HOURS)} ${Math.round(wh / DAY_HOURS) === 1 ? 'day' : 'days'}`);
const dayKey = (ms: number) => isoDay(new Date(ms));
/** "today, 4:30 pm", "tomorrow, 10:00 am", "Fri 4 Dec": when a task's SLA runs out, from now. */
export const whenText = (due: number, now = Date.now()) => {
  const time = new Date(due).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s/g, ' ');
  if (dayKey(due) === dayKey(now)) return `today, ${time}`;
  const next = new Date(now);
  next.setDate(next.getDate() + 1);
  if (dayKey(due) === dayKey(next.getTime())) return `tomorrow, ${time}`;
  const d = new Date(due);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}) });
};
/** The line under a task's SLA pill: "Due today, 4:30 pm", "Due Fri 4 Dec", "Late by 3 working days", "Done in time". */
export const slaLine = (t: Clocked, now = Date.now()) => {
  if (t.done) return t.waited > t.sla ? `Done ${whText(t.waited - t.sla)} late` : 'Done in time';
  const left = hoursLeft(t, now);
  if (now >= t.due) return `Late by ${whText(left)}`;
  return `Due ${whenText(t.due, now)}`;
};

/* ---------- working time, on a calendar ---------- */

const HOUR = 3_600_000;
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Working hours between two times on a calendar: its working days and hours, less its holidays (whole hours). */
export function workingHours(from: number, to: number, cal: Calendar): number {
  if (to <= from) return 0;
  const day = new Date(from);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() - 1); // a day running past midnight can start the day before
  let total = 0;
  // records older than three years count three years: enough to read as breached
  const stop = Math.max(from, to - 3 * 365 * 24 * HOUR);
  while (day.getTime() <= to) {
    const wd = (day.getDay() + 6) % 7;
    if (cal.days[wd] && !cal.holidays.some((h) => h.date === isoDay(day))) {
      const s = day.getTime() + mins(cal.from) * 60_000;
      let e = day.getTime() + mins(cal.to) * 60_000;
      if (e <= s) e += 24 * HOUR;
      const a = Math.max(s, stop);
      const b = Math.min(e, to);
      if (b > a) total += (b - a) / HOUR;
    }
    if (day.getTime() < stop - 2 * 24 * HOUR) day.setTime(stop - 2 * 24 * HOUR);
    day.setDate(day.getDate() + 1);
  }
  return Math.floor(total);
}

/** Working hours between two times, to the minute (workingHours rounds down to whole hours). */
export function workingHoursExact(from: number, to: number, cal: Calendar): number {
  if (to <= from) return 0;
  const day = new Date(from);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() - 1);
  let total = 0;
  const stop = Math.max(from, to - 3 * 365 * 24 * HOUR);
  while (day.getTime() <= to) {
    const wd = (day.getDay() + 6) % 7;
    if (cal.days[wd] && !cal.holidays.some((h) => h.date === isoDay(day))) {
      const s = day.getTime() + mins(cal.from) * 60_000;
      let e = day.getTime() + mins(cal.to) * 60_000;
      if (e <= s) e += 24 * HOUR;
      const a = Math.max(s, stop);
      const b = Math.min(e, to);
      if (b > a) total += (b - a) / HOUR;
    }
    if (day.getTime() < stop - 2 * 24 * HOUR) day.setTime(stop - 2 * 24 * HOUR);
    day.setDate(day.getDate() + 1);
  }
  return total;
}

/**
 * The moment `hours` working hours after `from` run out, on a calendar (QA round 3, B7): a task's due time. Counting
 * starts at the next working moment, skips days off and holidays, and ends inside a working day.
 */
export function addWorkingHours(from: number, hours: number, cal: Calendar): number {
  if (!cal.days.some(Boolean)) return from + hours * HOUR;
  let rest = hours * HOUR;
  const day = new Date(from);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() - 1); // a day running past midnight can start the day before
  for (let i = 0; i < 3 * 366; i++) {
    const wd = (day.getDay() + 6) % 7;
    if (cal.days[wd] && !cal.holidays.some((h) => h.date === isoDay(day))) {
      const s = day.getTime() + mins(cal.from) * 60_000;
      let e = day.getTime() + mins(cal.to) * 60_000;
      if (e <= s) e += 24 * HOUR;
      const a = Math.max(s, from);
      if (e > a) {
        if (rest <= 0) return a;
        if (a + rest <= e) return a + rest;
        rest -= e - a;
      }
    }
    day.setDate(day.getDate() + 1);
  }
  return from + hours * HOUR;
}

/** The calendar a task is timed on when the page doesn't say: the first seeded one (GSP · Admin's Working calendars). */
let CALS: Calendar[] | null = null;
const calById = (id?: string) => {
  CALS ??= sampleCalendars(sampleRegions(sampleQueues(sampleUsers())).map((r) => r.name));
  return CALS.find((c) => c.id === id) ?? CALS[0];
};

/* ---------- the records the rules read ---------- */

/** The seeded records the task rules read: applications and their students, RPs, institution partners, universities, courses and gsp.admissions@ mail. */
export type WorkRecords = { apps: Application[]; students: Student[]; rps: RecruitmentPartner[]; ips: InstitutionPartner[]; unis: UniRec[]; courses: CourseRec[]; mails: BoxMail[]; ops: OpsRp[]; comm: CommState };
export function sampleRecords(me: { name: string; email: string } = { name: '', email: '' }): WorkRecords {
  const apps = sampleApplications();
  const students = sampleStudents(me.name);
  const db = sampleDb();
  const now = Date.now();
  return { apps, students, rps: db.rps, ips: db.ips, unis: db.unis, courses: db.courses, mails: mailsFor('admission', now - 30 * 24 * HOUR, { apps, students, me, now }), ops: sampleOps(), comm: sampleComm() };
}

/** A record a rule's condition holds for: when it started holding, its region, and the words its task fills in. */
type Hit = { key: string; since: number; region: string; ref: string; about: string; owner?: string; vars: Record<string, string>; keep?: string; officer?: string; link?: TaskLink; queue?: string };
const at = (iso: string) => new Date(`${iso}T09:30`).getTime();
const activityAt = (rp: RecruitmentPartner, what: RegExp) => {
  const a = rp.activity.find((x) => what.test(x.what));
  return a ? at(a.at) : at(rp.since);
};

/**
 * Each rule's condition (When), as the product reads it from the records. Keyed by rule ID: a rule with no entry
 * here makes no tasks.
 */
/** Commissions went live on the portal on this day (Settings): no commission task's clock starts before it. */
const liveOf = (rec: WorkRecords) => (rec.comm.settings.liveFrom ? new Date(`${rec.comm.settings.liveFrom}T09:30`).getTime() : 0);
function hitsFor(rule: TaskRule, rec: WorkRecords, regionOf: (country: string) => string, now: number): Hit[] {
  const student = (a: Application) => {
    const s = rec.students.find((x) => x.id === a.studentId);
    return s ? fullName(s) : a.studentId;
  };
  const rpOf = (a: Application) => rec.rps.find((r) => r.name === (a.rp ?? HOME_RP));
  const app = (status: Application['status']) =>
    rec.apps
      .filter((a) => a.status === status)
      .map((a): Hit => {
        const uni = courseOf(a).uni.name;
        return { key: a.id, since: a.since, region: regionOf(rpOf(a)?.country ?? ''), ref: a.id, about: uni, vars: { student: student(a), university: uni }, officer: a.officer, queue: a.queue };
      });
  const rp = (r: RecruitmentPartner, since: number): Hit => ({ key: r.id, since, region: regionOf(r.country), ref: r.code, about: r.name, owner: r.bdm, vars: { RP: r.name } });
  const ipOf = (u: UniRec) => rec.ips.find((p) => p.id === u.ip);
  switch (rule.code) {
    case 'T5':
      return app('lodged');
    case 'T54':
      return app('preawait');
    case 'T107':
      return app('postawait');
    case 'T16':
      return app('waitad');
    case 'T57':
      // starts at the course start date, not after a time
      return app('startdate').map((h) => ({ ...h, since: intakeStart(rec.apps.find((a) => a.id === h.key)!.intake) }));
    case 'T20':
      return app('enrolconf');
    case 'T32':
      return rec.rps.filter((r) => r.docs.every((d) => d.state === 'With BAP')).map((r) => rp(r, activityAt(r, /documents uploaded/i)));
    case 'T110':
      // an agreement whose signed copy is in and not yet decided (status Signed copy in)
      return rec.ops.flatMap((r) =>
        r.agreements
          .filter((g) => g.status === 'signed' && g.signed)
          .map((g) => ({ key: `${r.id}:${g.id}`, since: g.signed!.at, region: regionOf(r.country), ref: r.code, about: r.name, keep: `rp:${r.id}`, vars: { RP: r.name } })),
      );
    case 'T112': {
      // Jovial, 15 Dec: an accepted agreement with a To date within the rule's days, and nothing newer sent since
      const n = rule.param?.n ?? 0;
      return rec.ops.flatMap((r): Hit[] =>
        r.agreements
          .filter((g) => g.status === 'accepted' && g.until)
          .filter((g) => !r.agreements.some((x) => x !== g && x.sent && x.sent.at > (g.decision?.at ?? g.sent?.at ?? 0)))
          .filter((g) => at(g.until!) - n * 24 * HOUR <= now && at(g.until!) >= now - 24 * HOUR)
          .map((g) => ({ key: `${r.id}:${g.id}`, since: Math.max(at(g.until!) - n * 24 * HOUR, liveOf(rec)), region: regionOf(r.country), ref: r.code, about: r.name, keep: `rp:${r.id}`, vars: { RP: r.name, ends: new Date(`${g.until}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) } })),
      );
    }
    case 'T69':
      return rec.rps.filter((r) => r.status === 'Verified').map((r) => rp(r, activityAt(r, /agreement sent/i)));
    case 'T37':
      return rec.rps
        .filter((r) => r.status === 'Active' || r.status === 'Dormant')
        .map((r) => {
          const last = Math.max(activityAt(r, /agreement signed/i), ...rec.apps.filter((a) => (a.rp ?? HOME_RP) === r.name).map((a) => a.created));
          return rp(r, last);
        });
    case 'T108':
      // Jovial, 8 Dec: the dormant rule's RPs, from the day the rule made them dormant; their BDM calls them
      return rec.ops.flatMap((r) => {
        const since = dormantSince(r);
        return since ? [{ ...rp(r, since), owner: r.recruitment }] : [];
      });
    case 'T38':
      return rec.ips
        .filter((p) => !isClosed(p.status))
        .flatMap((p): Hit[] => {
          const a = agreementOf(p);
          // 3 Dec: a perpetual agreement never ends, so it's never renewed
          if (!a || a.perpetual) return [];
          const since = at(a.end) - (rule.param?.n ?? 0) * 24 * HOUR;
          return since <= now ? [{ key: p.id, since, region: 'Global', ref: p.name, about: p.name, owner: p.rm, vars: { partner: p.name } }] : [];
        });
    case 'T40':
      return rec.unis.filter((u) => u.status === 'Onboarding').map((u) => ({ key: u.id, since: at(u.added) + 14 * 24 * HOUR, region: 'Global', ref: u.name, about: ipOf(u)?.name ?? u.name, owner: ipOf(u)?.rm, vars: { university: u.name } }));
    case 'T41':
      return rec.courses.filter((c) => c.status === 'Draft').map((c) => ({ key: c.id, since: checkedAt(c.checked) + 7 * 24 * HOUR, region: 'Global', ref: c.code || c.name, about: c.uni.name, vars: { course: c.name, university: c.uni.name } }));
    case 'T109': {
      // an open application that asked to defer while its course had no later intake, one task a course
      const byCourse = new Map<string, Hit>();
      for (const a of rec.apps) {
        if (!a.deferAsked || !isOpen(a) || !deferBlock(a)) continue;
        const c = courseOf(a);
        const h = byCourse.get(c.id);
        if (!h || a.deferAsked.at < h.since) byCourse.set(c.id, { key: c.id, since: a.deferAsked.at, region: 'Global', ref: c.name, about: c.uni.name, vars: { course: c.name, university: c.uni.name } });
      }
      return [...byCourse.values()];
    }
    case 'T42':
      return rec.courses
        .filter((c) => c.status === 'Live' && c.intakes.length && c.intakes.every((i) => intakeState(i) === 'closed'))
        .map((c) => ({ key: c.id, since: Math.max(...c.intakes.map((i) => at(i.deadline))), region: 'Global', ref: c.code || c.name, about: c.uni.name, vars: { course: c.name, university: c.uni.name } }));
    case 'T80': {
      // an RP whose signed agreement RP Ops accepted, with no commission record yet: from the day it was accepted
      const accepted = rec.ops.filter((r) => agreementsOf(r).active || agreementsOf(r).next);
      return rpsWithoutRecord(rec.comm, accepted).map((r) => {
        const a = r.agreements.filter((x) => x.status === 'accepted').sort((x, y) => (x.decision?.at ?? 0) - (y.decision?.at ?? 0))[0];
        return { key: r.id, since: Math.max(a?.decision?.at ?? at(r.since), liveOf(rec)), region: regionOf(r.country), ref: r.code, about: r.name, vars: { RP: r.name } };
      });
    }
    case 'T81':
      // a university with no commission terms: from the day it was added
      return unisWithoutTerms(rec.comm, rec.unis).map((u) => ({ key: u.id, since: Math.max(at(u.added), liveOf(rec)), region: 'Global', ref: u.name, about: u.name, vars: { university: u.name } }));
    case 'T99':
    case 'T100': {
      // Finance, 1 Dec: a university added on the portal (since commissions went live) makes Finance's set-up cases
      // with T81. T99 closes once its terms carry its GST; T100 when the person marks it done
      const fresh = rec.unis.filter((u) => at(u.added) >= liveOf(rec));
      const todo = rule.code === 'T99' ? fresh.filter((u) => !rec.comm.terms.some((t) => t.uni === u.id && t.gst != null)) : fresh;
      return todo.map((u) => ({ key: u.id, since: at(u.added), region: 'Global', ref: u.name, about: u.name, vars: { university: u.name, partner: ipOf(u)?.name ?? 'its institution partner' } }));
    }
    case 'T86':
    case 'T87':
    case 'T88':
    case 'T89':
    case 'T90':
    case 'T91':
    case 'T92':
    case 'T103':
    case 'T105':
    case 'T106':
    case 'T111':
    case 'T113':
      // 17 Nov: commission work, from the lines as the engine works them out (finance/commission/work.ts)
      return commRuleOf(rule.code) ? commHits(rule.code, rec.comm, rec.apps, rec.students, undefined, rule.param?.n).map((h) => ({ ...h, region: 'Global' })) : [];
    case 'T102':
      // Jovial with the commissions team, 2 Dec: at Student enrolled, one task per application to check its lines (from
      // the day commissions went live)
      return rec.apps
        .filter((a) => a.status === 'enrolled' && a.since >= liveOf(rec))
        .map((a) => {
          const uni = courseOf(a).uni.name;
          return { key: a.id, since: a.since, region: 'Global', ref: a.id, about: uni, vars: { student: student(a), app: a.id, university: uni }, link: { kind: 'application' as const, id: a.id, label: `${a.id} · ${student(a)}` } };
        });
    case 'T114': {
      // Jovial with engineering, 21 Dec (R841): an application at or past the status Settings makes lines from (Confirmation
      // letter received), open, whose lines Finance hasn't triggered: one task each, from the day it got there. It closes
      // once Finance triggers the lines (or the application closes)
      const from = rec.comm.settings.forecastFrom as StatusKey;
      const i = STATUS_ORDER.indexOf(from);
      return rec.apps
        .filter((a) => !a.linesBy && a.status !== 'closed' && STATUS_ORDER.indexOf(a.status) >= i)
        .map((a) => {
          const uni = courseOf(a).uni.name;
          const got = movesOf(a).find((m) => STATUS_ORDER.indexOf(m.s) >= i)?.at ?? a.since;
          return { key: a.id, since: Math.max(got, liveOf(rec)), region: 'Global', ref: a.id, about: uni, vars: { student: student(a), app: a.id, university: uni }, link: { kind: 'application' as const, id: a.id, label: `${a.id} · ${student(a)}` } };
        });
    }
    case 'T104': {
      // 2 Dec: a university's message in an application's chat that names any of the rule's words (from when commissions went
      // live). QA round 3 (S8): written in the chat, not an email placed there (emails make no tasks)
      const words = (rule.words ?? []).map((w) => w.toLowerCase());
      if (!words.length) return [];
      return rec.apps.flatMap((a): Hit[] => {
        const uni = courseOf(a).uni.name;
        return a.chat
          .filter((m) => m.from === 'uni' && m.via !== 'email' && m.at >= liveOf(rec) && words.some((w) => m.text.toLowerCase().includes(w)))
          .map((m) => ({ key: `${a.id}-${m.id}`, since: m.at, region: 'Global', ref: a.id, about: uni, vars: { university: uni, student: student(a) }, link: { kind: 'application' as const, id: a.id, label: `${a.id} · ${student(a)}` } }));
      });
    }
    case 'T96': {
      // 1 Dec: an IP's agreement ends within the rule's days, and some of its universities have commission terms
      const withTerms = new Set(rec.comm.terms.map((x) => x.uni));
      return rec.ips
        .filter((p) => !isClosed(p.status) && rec.unis.some((u) => u.ip === p.id && withTerms.has(u.id)))
        .flatMap((p): Hit[] => {
          const a = agreementOf(p);
          if (!a || a.perpetual) return [];
          const since = Math.max(at(a.end) - (rule.param?.n ?? 0) * 24 * HOUR, liveOf(rec));
          return since <= now ? [{ key: p.id, since, region: 'Global', ref: p.name, about: p.name, keep: `ip:${p.id}`, vars: { IP: p.name, date: new Date(`${a.end}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) } }] : [];
        });
    }
    case 'T97': {
      // 1 Dec: RP Ops accepted an agreement after the RP's commission record was last saved, or the record's last day is near
      return rec.comm.records.flatMap((cr): Hit[] => {
        const r = rec.ops.find((o) => o.id === cr.rp);
        if (!r) return [];
        const newer = r.agreements.filter((a) => a.status === 'accepted' && (a.decision?.at ?? 0) > cr.updated.at).sort((x, y) => (x.decision?.at ?? 0) - (y.decision?.at ?? 0))[0];
        const ending = cr.to ? at(cr.to) - (rule.param?.n ?? 0) * 24 * HOUR : null;
        const since = newer ? newer.decision!.at : ending !== null && ending <= now ? ending : null;
        if (since === null) return [];
        const why = newer ? `new agreement: ${agreementName(newer).toLowerCase()}` : `its record ends ${new Date(`${cr.to}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
        return [{ key: r.id, since: Math.max(since, liveOf(rec)), region: regionOf(r.country), ref: r.code, about: r.name, keep: `rp:${r.id}`, vars: { RP: r.name, why } }];
      });
    }
    case 'T98': {
      // 1 Dec: a notice Finance created that RP Ops hasn't issued yet, while it hasn't ended
      const today = new Date(now).toISOString().slice(0, 10);
      return rec.comm.notices
        .filter((n) => !n.issued && (!n.ends || n.ends >= today))
        .map((n) => ({ key: n.id, since: Math.max(n.created.at, liveOf(rec)), region: 'Global', ref: n.name, about: n.name, vars: { notice: n.name } }));
    }
    case 'T95':
      // R156/R160: an unpaid invoice Finance escalated on Receivables ageing, to the lead of Commissions: IP lines
      // QA round 3 (S6): the latest follow-up on an invoice counts (the lead clears it with one that isn't escalated), and
      // the task closes once none of the invoice's lines is still owed
      return escalatedInvoices(rec)
        .map((f) => {
          const inv = rec.comm.invoices.find((i) => i.number === f.invoice)!;
          const u = rec.unis.find((x) => x.id === inv.uni);
          const ip = u ? ipOf(u) : undefined;
          return { key: f.invoice, since: f.at, region: 'Global', ref: f.invoice, about: ip?.name ?? u?.name ?? '', vars: { IP: ip?.name ?? u?.name ?? '', invoice: f.invoice } };
        });
    case 'T27':
      // Jovial, 9 Dec (audit answers): turned on. An inbox mail GSP couldn't link, forward or set aside (categoryOf
      // 'unlinked') makes a task for Global Admissions, so a university decision never sits ownerless in the Inbox
      return rec.mails
        .filter((m) => m.folder === 'inbox' && categoryOf(m) === 'unlinked')
        .map((m) => ({ key: m.id, since: m.at, region: 'Global', ref: m.subject, about: m.from.name, vars: { subject: m.subject, sender: m.from.name } }));
    default:
      return [];
  }
}

/**
 * The invoices escalated now (T95): each invoice's latest follow-up says Escalate, and some of its lines are still owed
 * (Invoiced or Overdue), read from the lines as the engine works them out.
 */
export function escalatedInvoices(rec: Pick<WorkRecords, 'comm' | 'apps' | 'students'>) {
  const latest = new Map<string, NonNullable<CommState['followUps']>[number]>();
  (rec.comm.followUps ?? []).forEach((f) => latest.set(f.invoice, f));
  const fs = [...latest.values()].filter((f) => f.escalate && rec.comm.invoices.some((i) => i.number === f.invoice));
  if (!fs.length) return [];
  const res = commLines(rec.comm, rec.apps, rec.students);
  return fs.filter((f) => res.txs.some((t) => t.invoice === f.invoice && (ACTION_FROM.record as readonly string[]).includes(t.status)));
}

/** The rule's task text, with the record's words in it. */
export const fillTask = (task: string, vars: Record<string, string>) => task.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);

/** Where a rule's task lands for a record in a region: the queue it names, or the region's own (else the fallback). */
export function queueFor(to: string, region: string, queues: Queue[], regions: Region[]): Queue | undefined {
  const reg = REGIONAL[to];
  if (!reg) return queues.find((q) => q.id === to);
  // the region names its Admissions queue; its Recruitment queue is the one set to that region (21 Dec); else the fallback
  const r = regions.find((x) => x.name === region);
  const routed = to.endsWith('Admissions') ? queues.find((q) => q.id === r?.queue) : recruitmentQueueOf(region, queues);
  return routed ?? queues.find((q) => q.name === reg.fallback);
}

/**
 * Runs the task rules over the records (9 Nov): one task per record while its rule's condition holds, once its start
 * time has passed; in the queue the rule names; to the person its sharing picks (Fewest open counts the queue's open
 * tasks; a tie goes to the name first in alphabetical order; deactivated people are skipped); timed on the record's
 * region's calendar.
 */
/**
 * `closed`: the task IDs completed early (Q36, Jovial 10 Nov). Such a task doesn't come back for that record while its
 * condition still holds. A rule switched off makes no new tasks; its open ones stay where they are (Q37), so the page
 * keeps the tasks it has and only adds what a run makes that it doesn't have.
 */
export function runRules(rules: TaskRule[], rec: WorkRecords, queues: Queue[], regions: Region[], users: User[], cals: Calendar[], now = Date.now(), closed: Set<string> = new Set()): WorkTask[] {
  const regionOf = (country: string) => regions.find((r) => r.countries.includes(country))?.name ?? (country ? 'Rest of world' : 'Global');
  const calOf = (region: string) => cals.find((c) => c.regions.includes(region)) ?? cals[0];
  const userOf = (id: string) => users.find((u) => u.id === id);
  const active = (id: string) => !!userOf(id) && userOf(id)!.status !== 'Deactivated';
  const open = new Map<string, number>();
  const officers = new Map<string, string>();
  const out: WorkTask[] = [];
  const fewest = (q: Queue) => {
    const people = peopleOf(q, queues).filter(active).map((id) => userOf(id)!.name);
    if (!people.length) return userOf(q.lead)?.name ?? '';
    return people.sort((a, b) => (open.get(`${q.id}|${a}`) ?? 0) - (open.get(`${q.id}|${b}`) ?? 0) || a.localeCompare(b))[0];
  };
  for (const rule of rules.filter((r) => r.on)) {
    for (const hit of hitsFor(rule, rec, regionOf, now)) {
      if (closed.has(`${rule.code}-${hit.key}`)) continue;
      const cal = calOf(hit.region);
      const after = rule.after;
      const start = after?.unit === 'calendar' ? hit.since + after.n * 24 * HOUR : hit.since;
      if (start > now) continue;
      const held = workingHours(start, now, cal);
      const wait = after && after.unit !== 'calendar' ? spanHours(after) : 0;
      if (held < wait) continue;
      // R472 (4 Dec): an application moved to another Admissions queue by a reassign keeps its tasks there
      const q0 = (rule.to === REGION_ADMISSIONS && hit.queue ? queues.find((x) => x.id === hit.queue) : undefined) ?? queueFor(rule.to, hit.region, queues, regions);
      if (!q0) continue;
      // 18 Nov: a queue no one can take work in hands it to its backup queue (Global Ops' by default)
      const staffed = (x: Queue) => peopleOf(x, queues).some(active);
      const q = staffed(q0) ? q0 : (queues.find((x) => x.id === q0.backup && staffed(x)) ?? q0);
      const way = rule.sharing === 'queue' ? q.sharing : rule.sharing;
      const members = peopleOf(q, queues).filter(active).map((id) => userOf(id)!.name);
      let who: string;
      // 19 Nov (Jovial): an application reassigned by its queue's leader or a member goes to that person while they're in the queue
      if (hit.officer && members.includes(hit.officer)) {
        who = hit.officer;
        officers.set(hit.key, who);
      } else if (way === 'leader') who = userOf(q.lead)?.name ?? '';
      else if (way === 'pool') who = '';
      else if (way === 'officer') {
        // the application's officer: picked once, by Fewest open, and every later application task goes to them
        // 18 Nov (the Admissions heads): to the queue's leader when the queue is shared that way, else Fewest open
        who = officers.get(hit.key) ?? (q.sharing === 'leader' ? userOf(q.lead)?.name || fewest(q) : fewest(q));
        officers.set(hit.key, who);
      } else if (way === 'keeper') {
        // 17 Nov: one person per IP or RP: the first of its tasks goes by Fewest open, and they keep it
        const k = `${q.id}|${hit.keep ?? hit.key}`;
        who = officers.get(k) ?? fewest(q);
        officers.set(k, who);
      } else if (way === 'owner' && hit.owner && members.includes(hit.owner)) who = hit.owner;
      else who = fewest(q);
      open.set(`${q.id}|${who}`, (open.get(`${q.id}|${who}`) ?? 0) + 1);
      out.push({
        id: `${rule.code}-${hit.key}`,
        rule: rule.code,
        title: fillTask(rule.task, hit.vars),
        record: rule.record,
        ref: hit.ref,
        about: hit.about,
        region: hit.region,
        queue: q.id,
        assignee: who,
        waited: held - wait,
        sla: spanHours(rule.sla),
        due: addWorkingHours(start, wait + spanHours(rule.sla), cal),
        cal: cal?.id,
        canComplete: rule.done,
        link: linkOf(rule.record, hit),
        ruleName: rule.name,
        closes: rule.closes,
      });
    }
  }
  return out;
}

/** The seeded set, built once: the records the rules read (the applications are swapped for the page's own). */
let BASE: { rec: WorkRecords; users: User[]; queues: Queue[]; regions: Region[]; cals: Calendar[] } | null = null;
const base = () => {
  if (!BASE) {
    const users = sampleUsers();
    const queues = sampleQueues(users);
    const regions = sampleRegions(queues);
    BASE = { rec: sampleRecords(), users, queues, regions, cals: sampleCalendars(regions.map((r) => r.name)) };
  }
  return BASE;
};

/** The task rules run over the page's own applications (so a reassignment or a status change shows at once). */
const RUNS = new WeakMap<Application[], WorkTask[]>();
export const tasksFor = (apps: Application[]) => {
  const hit = RUNS.get(apps);
  if (hit) return hit;
  const b = base();
  // the page's applications include the partners' (data/partnerApps), so their students are read too, or a task would
  // name a student by ID
  const out = runRules(sampleRules(), { ...b.rec, apps, students: gspStudents('') }, b.queues, b.regions, b.users, b.cals);
  RUNS.set(apps, out);
  return out;
};

/**
 * Jovial with the commissions team, 2 Dec: Finance's My work reads the page's own records (its applications and the
 * commission store as Finance works it), so a task appears or closes the moment its rule's condition changes.
 */
export function liveWork(apps: Application[], students: Student[], comm: CommState, now = Date.now()): WorkTask[] {
  const b = base();
  return runRules(sampleRules(), { ...b.rec, apps, students, comm }, b.queues, b.regions, b.users, b.cals, now);
}

/**
 * Who an application is allocated to at GSP (Jovial, 19 Nov): the queue its open tasks are in and who has them. With no
 * open task (it waits on the RP or the university), its region's Admissions queue (its backup if no one can take work
 * there), and the person it was reassigned to, else whoever that queue's sharing would pick. `team` is the queue's active
 * people, the leader first: the people it can be reassigned to, and the ones who can do it.
 */
export type Allocation = { queue: string; leader: string; team: string[]; to: string; open: number };
export function allocationOf(a: Application, apps: Application[], tasks: WorkTask[] = tasksFor(apps)): Allocation | null {
  const b = base();
  const userOf = (id: string) => b.users.find((u) => u.id === id);
  const live = (q: Queue) => peopleOf(q, b.queues).filter((id) => !!userOf(id) && userOf(id)!.status !== 'Deactivated');
  const mine = tasks.filter((t) => t.ref === a.id && !t.done);
  let q: Queue | undefined = mine.length ? b.queues.find((x) => x.id === mine[0].queue) : undefined;
  // R472: moved to another queue by a reassign
  if (!q && a.queue) q = b.queues.find((x) => x.id === a.queue);
  if (!q) {
    const rp = b.rec.rps.find((r) => r.name === (a.rp ?? HOME_RP));
    const region = b.regions.find((r) => r.countries.includes(rp?.country ?? ''))?.name ?? (rp?.country ? 'Rest of world' : 'Global');
    const q0 = queueFor(REGION_ADMISSIONS, region, b.queues, b.regions);
    q = q0 && !live(q0).length ? (b.queues.find((x) => x.id === q0.backup) ?? q0) : q0;
  }
  if (!q) return null;
  const leader = userOf(q.lead)?.name ?? '';
  const team = [...new Set([leader, ...live(q).map((id) => userOf(id)!.name)])].filter(Boolean);
  const to = mine[0]?.assignee || (a.officer && team.includes(a.officer) ? a.officer : q.sharing === 'leader' || q.sharing === 'pool' ? leader : '');
  return { queue: q.name, leader, team, to, open: mine.length };
}

/** An application's sales region (Jovial, 9 Dec, audit answers: the GSP list's Sales region filter): its RP's country, by Admin's regions. */
export function salesRegionOf(a: Application): string {
  const b = base();
  const rp = b.rec.rps.find((r) => r.name === (a.rp ?? HOME_RP));
  return b.regions.find((r) => r.countries.includes(rp?.country ?? ''))?.name ?? (rp?.country ? 'Rest of world' : 'Global');
}
/** How an application's open tasks stand against their SLA: the worst of them (Breached, then Due soon), or none. */
export function slaOfApp(a: Application, tasks: WorkTask[], now = Date.now()): Standing | null {
  const st = tasks.filter((t) => t.ref === a.id && !t.done).map((t) => taskStanding(t, now));
  return st.includes('late') ? 'late' : st.includes('soon') ? 'soon' : st.length ? 'track' : null;
}

/**
 * Everyone who works applications (Jovial, 4 Dec, R472): the Admissions queue each sales region routes to, and the
 * fallback, each with its active people, from Admin's regions and queues. Bulk reassign offers all of them, so an
 * application routing put in the wrong queue can be moved.
 */
export function applicationQueues(): { id: string; name: string; people: string[] }[] {
  const b = base();
  const userOf = (id: string) => b.users.find((u) => u.id === id);
  const qs = [...new Set([...b.regions.map((r) => r.name), 'Global'].map((r) => queueFor(REGION_ADMISSIONS, r, b.queues, b.regions)).filter((q): q is Queue => !!q))];
  return qs.map((q) => ({ id: q.id, name: q.name, people: [...new Set([userOf(q.lead), ...peopleOf(q, b.queues).map(userOf)].filter((u) => !!u && u.status !== 'Deactivated').map((u) => u!.name))] })).filter((q) => q.people.length);
}

/**
 * One queue's work, for a role's own My work (9 Nov): the queue as GSP · Admin seeds it (its leader and people), and
 * the tasks the seeded task rules make in it from the seeded records. A queue no rule sends work to has none.
 */
export function queueWork(name: string) {
  const users = sampleUsers();
  const queues = sampleQueues(users);
  const regions = sampleRegions(queues);
  const q = queues.find((x) => x.name === name);
  const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? '';
  const tasks = q ? runRules(sampleRules(), sampleRecords(), queues, regions, users, sampleCalendars(regions.map((r) => r.name))).filter((t) => t.queue === q.id) : [];
  return { id: q?.id ?? '', queue: name, leader: q ? nameOf(q.lead) : '', team: q ? peopleOf(q, queues).map(nameOf).filter(Boolean) : [], tasks };
}

/**
 * Whether this person leads the queue, as the queue settings name its lead, while active. 3 Dec (Jovial): leading no
 * longer decides who assigns (anyone in the queue does, see `canSetAssignee`); the lead still clears an escalation (T95).
 */
export function isQueueLead(queue: string, me: string, queues: Queue[] = base().queues, users: User[] = base().users): boolean {
  const q = queues.find((x) => x.id === queue || x.name === queue);
  const lead = q ? users.find((u) => u.id === q.lead) : undefined;
  return !!lead && lead.status !== 'Deactivated' && lead.name === me;
}

/**
 * A queue's people a task in it can go to (Jovial, 3 Dec: "a dropdown of the queue members"): its leader and members,
 * and those of the queues under it, while active, from the queue settings; the leader first, then by name.
 */
export function queueMembers(queue: string, queues: Queue[] = base().queues, users: User[] = base().users): { names: string[]; lead: string } {
  const q = queues.find((x) => x.id === queue || x.name === queue);
  if (!q) return { names: [], lead: '' };
  const userOf = (id: string) => users.find((u) => u.id === id);
  const lead = userOf(q.lead);
  const names = peopleOf(q, queues)
    .map(userOf)
    .filter((u): u is User => !!u && u.status !== 'Deactivated')
    .map((u) => u.name);
  const leadName = lead && lead.status !== 'Deactivated' ? lead.name : '';
  return { names: [...new Set([leadName, ...names.sort((a, b) => a.localeCompare(b))])].filter(Boolean), lead: leadName };
}

/** The queues a person is in (its leader or a member, or in a queue under it), by name, in the queue settings' order. */
export function queuesOf(me: string, queues: Queue[] = base().queues, users: User[] = base().users): string[] {
  return queues.filter((q) => queueMembers(q.id, queues, users).names.includes(me)).map((q) => q.name);
}

/**
 * Who may set a task's assignee (Jovial, 3 Dec: "anybody can pick up and reassign to anybody"; reverses R211's "only the
 * lead assigns"): anyone in the task's queue, to anyone in it, or back to Unassigned.
 */
export function canSetAssignee(queue: string, me: string, queues: Queue[] = base().queues, users: User[] = base().users): boolean {
  return queueMembers(queue, queues, users).names.includes(me);
}

/**
 * Waiting on others (Jovial, 10 Nov, Q38): the applications whose status is with the RP or the university, so the
 * GSP clock is paused and the officer can chase. Worked out from the records like the tasks: what is awaited is the
 * RP's open requests (else the status), how long it has waited is working hours since the status started, on the
 * region's calendar. `queue` limits it to the applications whose region's Admissions queue that is.
 */
export function waitsFor(queue?: string, rec: WorkRecords = sampleRecords(), now = Date.now()): Wait[] {
  const users = sampleUsers();
  const queues = sampleQueues(users);
  const regions = sampleRegions(queues);
  const cals = sampleCalendars(regions.map((r) => r.name));
  const regionOf = (country: string) => regions.find((r) => r.countries.includes(country))?.name ?? (country ? 'Rest of world' : 'Global');
  const q = queue ? queues.find((x) => x.name === queue) : undefined;
  return rec.apps
    .map((a) => ({ a, owner: STATUS[a.status].owner }))
    .filter(({ owner }) => owner === 'you' || owner === 'uni')
    .map(({ a, owner }) => {
      const rp = rec.rps.find((r) => r.name === (a.rp ?? HOME_RP));
      const region = regionOf(rp?.country ?? '');
      return { a, owner, region, home: queueFor(REGION_ADMISSIONS, region, queues, regions) };
    })
    .filter((x) => !queue || x.home?.id === q?.id)
    .map(({ a, owner, region }) => {
      const s = rec.students.find((x) => x.id === a.studentId);
      const open = a.needs.filter((n) => !n.file && !n.action);
      const cal = cals.find((c) => c.regions.includes(region)) ?? cals[0];
      return {
        id: `w-${a.id}`,
        student: s ? fullName(s) : a.studentId,
        ref: a.id,
        uni: courseOf(a).uni.name,
        status: statusText(a),
        on: owner === 'you' ? 'RP' : 'University',
        what: owner === 'you' && open.length ? open.map((n) => n.title).join(', ') : statusText(a),
        since: workingHours(a.since, now, cal),
        // the GSP clock is paused while it waits, so there is no time left to show
        left: null,
      } as Wait;
    })
    .sort((x, y) => y.since - x.since);
}
