/**
 * Queues and Working Days, and Task Rules (Jovial, PM, 9 Nov: the PRD's "Queues and My work" tab). Every task is made
 * by a **task rule**: the rule says which **queue** its task lands in (a queue, or each region's Admissions or
 * Recruitment queue), how it's **shared** there and its **SLA**; the working days of the record's sales region say when
 * it's due. No kinds of work, no reminders and no escalation: a late task shows as Breached. Sample settings.
 */
import { STAGES, STATUS, type StatusKey } from '../../data/applications';

/** How a queue shares a new task (9 Nov: three ways; no "Members pick" or "Leader assigns"). */
export type Sharing = 'fewest' | 'owner' | 'leader' | 'pool';
export const SHARING: Record<Sharing, { label: string; hint: string }> = {
  fewest: {
    label: 'Fewest open',
    hint: 'It goes to the member (leader included) with the fewest open tasks in this queue; a tie goes to the name first in alphabetical order. Deactivated users and anyone who can’t see the record are skipped; people on leave are not. If no one is left, the leader gets it.',
  },
  owner: {
    label: 'Record owner',
    hint: 'It goes to whoever owns the record: the application’s officer, the RP’s Recruitment contact, the partner’s or university’s relationship manager, when that person is an active member of the queue. Otherwise: Fewest open.',
  },
  leader: { label: 'To the leader', hint: 'It goes to the queue’s leader, who does it or assigns it to a member.' },
  // 18 Nov (Jovial): Commissions: Mail; the whole team sees each mail and someone takes it
  pool: { label: 'Left in the queue', hint: 'It stays unassigned in the queue for a member to take; the leader can assign it.' },
};
export const SHARINGS = Object.keys(SHARING) as Sharing[];

/** Where a rule's task goes: a queue's id, or each sales region's own Admissions or Recruitment queue. */
export type Destination = string;
export const REGION_ADMISSIONS = 'region:Admissions';
export const REGION_RECRUITMENT = 'region:Recruitment';
/** The two regional destinations: their label, the queue name each region's queue has, and where a region with none goes. */
export const REGIONAL: Record<string, { label: string; suffix: string; fallback: string }> = {
  [REGION_ADMISSIONS]: { label: 'Each region’s Admissions queue', suffix: 'Admissions', fallback: 'Global Admissions' },
  [REGION_RECRUITMENT]: { label: 'Each region’s Recruitment queue', suffix: 'Recruitment', fallback: 'Rest of world Recruitment' },
};

/** The time zones a calendar can count in (9 Nov: each calendar has its own). */
export const TIME_ZONES = ['Asia/Kolkata', 'Asia/Dhaka', 'Asia/Kathmandu', 'Asia/Colombo', 'Asia/Karachi', 'Asia/Ho_Chi_Minh', 'Asia/Jakarta', 'Asia/Manila', 'Asia/Shanghai', 'Australia/Sydney', 'Africa/Lagos', 'Europe/London', 'America/Bogota'];
export const DEFAULT_TZ = 'Asia/Kolkata';

/** The working week (Monday first) and hours an SLA counts on, in the calendar's time zone. */
export type Week = { days: boolean[]; from: string; to: string };
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export type Holiday = { id: string; date: string; name: string };
/**
 * A working calendar: its time zone (9 Nov: each calendar has its own), working days and hours, the sales regions on
 * it and its own holidays. A region is on one calendar; a record's SLA counts its region's calendar. The first is the
 * default: a record with no region, or a region on no calendar, uses it.
 */
export type Calendar = Week & { id: string; name: string; tz: string; regions: string[]; holidays: Holiday[] };
export const sampleCalendars = (regions: string[]): Calendar[] => [
  {
    id: 'cal-monfri',
    name: 'Monday to Friday',
    tz: 'Asia/Kolkata',
    days: [true, true, true, true, true, false, false],
    from: '09:30',
    to: '18:30',
    regions: regions.filter((r) => r !== 'Bangladesh'),
    holidays: [
      { id: 'h1', date: '2026-11-08', name: 'Diwali' },
      { id: 'h2', date: '2026-12-25', name: 'Christmas' },
      { id: 'h3', date: '2027-01-01', name: 'New Year’s Day' },
    ],
  },
  {
    id: 'cal-sunthu',
    name: 'Sunday to Thursday',
    tz: 'Asia/Dhaka',
    days: [true, true, true, true, false, false, true],
    from: '09:30',
    to: '18:30',
    regions: ['Bangladesh'],
    holidays: [
      { id: 'h5', date: '2026-12-16', name: 'Victory Day' },
      { id: 'h6', date: '2026-12-25', name: 'Christmas' },
    ],
  },
];
/** Working hours a day; a day that ends before it starts runs past midnight. */
export const dayHours = (from: string, to: string) => {
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const d = (m(to) - m(from) + 1440) % 1440;
  return Math.round((d / 60) * 10) / 10;
};
const SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** "Mon–Fri", "Sun–Thu", or the days listed, reading the week round from any day. */
export const daysShort = (days: boolean[]) => {
  const n = days.filter(Boolean).length;
  if (!n) return 'No working days';
  if (n === 7) return 'Every day';
  // a run that wraps the week (Sun–Thu): start after an off day
  for (let s = 0; s < 7; s++) {
    if (!days[s] || days[(s + 6) % 7]) continue;
    let k = 0;
    while (k < 7 && days[(s + k) % 7]) k++;
    if (k === n) return n === 1 ? SHORT[s] : `${SHORT[s]}–${SHORT[(s + n - 1) % 7]}`;
  }
  return SHORT.filter((_, i) => days[i]).join(', ');
};
/** "Monday to Friday", or the days listed. */
export const weekText = (days: boolean[]) => {
  const on = WEEKDAYS.filter((_, i) => days[i]);
  const run = days.findIndex((d) => d) >= 0 && on.length > 1 && on.every((d) => days[WEEKDAYS.indexOf(d)]) && WEEKDAYS.indexOf(on[on.length - 1]) - WEEKDAYS.indexOf(on[0]) === on.length - 1;
  return !on.length ? 'No working days' : run ? `${on[0]} to ${on[on.length - 1]}` : on.join(', ');
};

/** A rule's times: working hours, working days or calendar days. */
export type SpanUnit = 'hours' | 'days' | 'calendar';
export const SPAN_UNITS: Record<SpanUnit, string> = { hours: 'working hours', days: 'working days', calendar: 'days' };
/** Which units each of a rule's times takes (Starts after: all three; SLA and the RP reminder: working time). */
export const AFTER_UNITS: SpanUnit[] = ['hours', 'days', 'calendar'];
export const SLA_UNITS: SpanUnit[] = ['hours', 'days'];
/** The SLA's limits: 1 to 60 working days, or 1 to 99 working hours. */
export const SLA_MAX: Record<SpanUnit, number> = { hours: 99, days: 60, calendar: 60 };
export type Span = { n: number; unit: SpanUnit } | null;
/** Working hours in a working day: both starting calendars have 9. */
export const DAY_HOURS = 9;
/** A span in working hours (calendar days count as working days, for the sample's clock). */
export const spanHours = (x: Span) => (!x ? 0 : x.unit === 'hours' ? x.n : x.n * DAY_HOURS);
/** "4 wh", "2 wd", "30 days": short, for the table. */
/** UI review S6/X11 (8 Dec): plain words in tables too ("10 working days"), never "wd" or "wh". */
export const spanShort = (x: Span) => (!x ? '—' : spanText(x));
/** "4 working hours", "30 days". */
export const spanText = (x: Span) => (!x ? '' : `${x.n} ${x.unit === 'calendar' ? (x.n === 1 ? 'day' : 'days') : `working ${x.unit === 'hours' ? (x.n === 1 ? 'hour' : 'hours') : x.n === 1 ? 'day' : 'days'}`}`);
/** Several reminders: "3 working days and 7 working days". */
export const spansShort = (xs: Span[]) => (xs.length ? xs.map(spanShort).join(' and ') : '—');
export const spansText = (xs: Span[]) => xs.map(spanText).join(' and ');

/** How a rule's task is shared: to the application's officer (application rules only), the queue's own way, or one of the three. */
export type RuleSharing = 'officer' | 'keeper' | 'queue' | Sharing;
/** `keeper` (Jovial, 17 Nov): commission rules only. The first task for an IP or RP goes by Fewest open; that person keeps it. */
export const RULE_SHARING: Record<RuleSharing, string> = { officer: 'The application’s officer', keeper: 'One person per IP or RP (Fewest open, then kept)', queue: 'The queue’s own way', fewest: 'Fewest open', owner: 'Record owner', leader: 'To the leader', pool: 'Left in the queue' };
export const RULE_SHARINGS = Object.keys(RULE_SHARING) as RuleSharing[];

/** The rule groups, as Task Rules' tabs. */
export const RULE_CATS = ['Applications', 'RPs', 'Institution partners, universities, courses', 'Email', 'Commission'] as const;
export type RuleCat = (typeof RULE_CATS)[number];
/** The record a rule's task is about. */
export type RecordType = 'Application' | 'RP' | 'Institution partner' | 'University' | 'Course' | 'Email' | 'Notice';

/**
 * A task rule (9 Nov: the only task rules; commission rules come separately). **When**, the **task** and **closes**
 * are part of the product (shown, not edited); the Admin changes where it **goes**, when it **starts**, its **SLA**, when
 * the **RP is reminded** (only where the RP owes something), how it's **shared**, and whether it's **on**. `afterEvent`:
 * a rule that starts at an event (the course start date) rather than after a time. `param`: a number the rule's When
 * reads (T38's days before the agreement ends). `done`: it closes on Done, so the assignee can Mark as completed.
 */
export type TaskRule = {
  id: string;
  code: string;
  cat: RuleCat;
  record: RecordType;
  name: string;
  on: boolean;
  when: string;
  param?: { label: string; n: number };
  /** The words a message's text is matched on (T104: a university writing about commission), as the rule's When reads them. */
  words?: string[];
  after: Span;
  afterEvent?: string;
  task: string;
  to: Destination;
  sla: Span;
  /** When the RP is reminded; null where the RP owes nothing (the field isn't shown). */
  remind: Span[] | null;
  sharing: RuleSharing;
  closes: string;
  done: boolean;
};
/** A rule's When, with its number filled in. */
export const whenText = (r: TaskRule) => (r.param ? r.when.replace('{days}', String(r.param.n)) : r.when).replace('{words}', (r.words ?? []).map((w) => `“${w}”`).join(', '));
/** A status as the application names it, for a rule's When (none of these depends on the destination). */
const said = (k: StatusKey) => STATUS[k].text;
const h = (n: number): Span => ({ n, unit: 'hours' });
const d = (n: number): Span => ({ n, unit: 'days' });
const r = (code: string, cat: RuleCat, record: RecordType, name: string, when: string, task: string, to: Destination, sla: Span, sharing: RuleSharing, closes: string, o: Partial<Pick<TaskRule, 'after' | 'afterEvent' | 'remind' | 'param' | 'words' | 'on'>> = {}): TaskRule => ({
  id: code,
  code,
  cat,
  record,
  name,
  on: o.on ?? true,
  when,
  param: o.param,
  words: o.words,
  after: o.after ?? null,
  afterEvent: o.afterEvent,
  task,
  to,
  sla,
  remind: o.remind ?? null,
  sharing,
  closes,
  done: /^Done\b/.test(closes),
});
/** The task rules (Jovial, 9 Nov), with their IDs. Team queues by id: see `sampleQueues` in config.ts. */
export const sampleRules = (): TaskRule[] => [
  // the application rules' When is the status they wait on, as the application names it (2 Dec stage names)
  r('T5', 'Applications', 'Application', 'No decision yet', `${STAGES[STATUS.lodged.stage]}: ${said('lodged')}`, 'Chase {university} for a decision on {student}', REGION_ADMISSIONS, h(12), 'officer', 'Done, or the status changes', { after: d(2) }),
  // 2 Dec: the university's assessment or interview is two named interviews, before and after the deposit (T54, T107)
  r('T54', 'Applications', 'Application', 'Pre-deposit interview', said('preawait'), 'Chase {university} for {student}’s pre-deposit interview outcome', REGION_ADMISSIONS, h(12), 'officer', 'Done, or the status changes', { after: d(5) }),
  r('T107', 'Applications', 'Application', 'Post-deposit interview', said('postawait'), 'Chase {university} for {student}’s post-deposit interview outcome', REGION_ADMISSIONS, h(12), 'officer', 'Done, or the status changes', { after: d(5) }),
  r('T16', 'Applications', 'Application', 'Confirmation letter', said('waitad'), 'Chase {university} for the confirmation letter for {student}', REGION_ADMISSIONS, h(12), 'officer', 'Done, or the status changes', { after: d(3) }),
  r('T57', 'Applications', 'Application', 'Course started', said('startdate'), 'Confirm {student} has started', REGION_ADMISSIONS, h(18), 'officer', 'The status changes', { afterEvent: 'the course start date' }),
  r('T20', 'Applications', 'Application', 'Enrolment confirmation', said('enrolconf'), 'Confirm {student}’s enrolment with {university}', REGION_ADMISSIONS, d(3), 'officer', `The status moves to ${said('enrolled')}`),
  r('T32', 'RPs', 'RP', 'Onboarding documents', 'Every onboarding document uploaded', 'Verify {RP}', 'q-rp-ops', h(12), 'fewest', 'Verified or sent back'),
  // Jovial, 9 Dec (audit answers): the RP uploaded its signed copy; RP Ops checks it within the SLA
  // Jovial, 15 Dec (engineering walkthrough): RP Ops sends a renewal before an accepted agreement's To date
  r('T112', 'RPs', 'RP', 'Agreement renewal', 'An RP’s accepted agreement ends within {days} days and no newer agreement has been sent', 'Send {RP} a renewal agreement (ends {ends})', 'q-rp-ops', d(3), 'fewest', 'A newer agreement is sent, or the agreement’s last day passes', { param: { label: 'Days before the agreement’s last day', n: 60 } }),
  r('T110', 'RPs', 'RP', 'Check the signed agreement', 'The RP uploaded its signed agreement and RP Ops hasn’t accepted or sent it back yet', 'Check {RP}’s signed agreement', 'q-rp-ops', h(9), 'fewest', 'Accepted or sent back'),
  r('T69', 'RPs', 'RP', 'Signed agreement', 'An agreement was sent to the RP and no signed copy is uploaded yet (Sent)', 'Chase {RP} for its signed agreement', 'q-rp-ops', h(18), 'fewest', 'A signed copy is uploaded, or the agreement is withdrawn', { after: d(10), remind: [d(3), d(7)] }),
  r('T37', 'RPs', 'RP', 'No new application', 'No new application', 'Check in with {RP}', REGION_RECRUITMENT, h(45), 'owner', 'An application is added, or the Recruitment contact notes why', { after: { n: 90, unit: 'calendar' } }),
  // Jovial, 8 Dec: the dormant rule (Recruitment's setting) made an RP Dormant: its BDM calls it
  r('T108', 'RPs', 'RP', 'Gone dormant', 'The RP went Dormant (no application in the months Recruitment sets)', 'Call {RP}: dormant', REGION_RECRUITMENT, h(45), 'owner', 'An application is added (the RP is active again), or the BDM notes why'),
  r('T38', 'Institution partners, universities, courses', 'Institution partner', 'Agreement ends', '{days} days before the agreement ends', 'Renew the agreement with {partner}', 'q-institution', d(30), 'owner', 'A new agreement is uploaded', { param: { label: 'Days before the agreement ends', n: 60 } }),
  r('T40', 'Institution partners, universities, courses', 'University', 'University not live', 'Go-live checks incomplete 14 days after the university was created', 'Get {university} live', 'q-ip-ops', d(14), 'leader', 'The university is Live'),
  r('T41', 'Institution partners, universities, courses', 'Course', 'Course in draft', 'A course in draft for 7 days', 'Finish and publish {course}', 'q-ip-ops', d(5), 'leader', 'Published'),
  // Jovial, 9 Dec (audit answers): a Defer blocked for want of a later intake asks the Institution team for one
  r('T109', 'Institution partners, universities, courses', 'Course', 'Defer needs an intake', 'An application asked to defer and the course has no intake after the application’s own', 'Add the next intake for {course}', 'q-ip-ops', d(2), 'queue', 'An intake after the application’s own is added, or the application closes'),
  r('T42', 'Institution partners, universities, courses', 'Course', 'No next intake', 'The last intake’s deadline passed and there’s no next intake', 'Add the next intake for {course}', 'q-ip-ops', d(5), 'queue', 'An intake is added'),
  r('T27', 'Email', 'Email', 'Mail not linked', 'A mail to gsp.admissions@ can’t be linked to an application and isn’t forwarded (a student with no application yet, say)', 'Link this mail to an application', 'q-global-admissions', h(1), 'fewest', 'Linked, forwarded or marked Not needed'), // on since 9 Dec (Jovial, audit answers)
  // 9 Nov (Jovial, the PRD's Commissions tab): Commissions enters an RP's commission record and a university's terms
  r('T80', 'Commission', 'RP', 'Commission record', 'RP Ops accepts an RP’s first signed agreement', 'Enter commission details for {RP}', 'q-comm-rp', d(2), 'pool', 'The RP’s commission record is saved'),
  // 11 Nov (Jovial): T80 and T81 are the only commission task rules; exceptions, tier periods, continuing students and
  // notices to issue are worked from Commission lines and RP Ops › Notices, with no task
  r('T81', 'Commission', 'University', 'Commission terms', 'A university is added', 'Enter commission terms for {university}', 'q-comm-ip', d(5), 'pool', 'The university’s terms are saved'),
  // Finance, 1 Dec: a new university makes Finance's set-up cases on its own (with T81), each opening the university
  r('T99', 'Commission', 'University', 'GST and invoicing', 'A university is added on the portal', 'Set GST and invoicing details for {university}', 'q-comm-ip', d(5), 'pool', 'The university’s terms are saved with its GST'),
  r('T100', 'Commission', 'University', 'IP agreement', 'A university is added on the portal', 'Check {partner}’s agreement covers {university}', 'q-comm-ip', d(5), 'pool', 'Done: the person marks it done'),
  // 17 Nov (Jovial, after the Finance demo): commission work in two queues, Fewest open, and the same person keeps an
  // IP or an RP. Replaces 11 Nov's "no commission tasks but T80 and T81" (R134)
  r('T86', 'Commission', 'Institution partner', 'Ready to invoice', 'Lines for the IP’s universities are Ready to invoice', 'Raise invoices for {IP} ({lines})', 'q-comm-ip', d(2), 'pool', 'No line for the IP is Ready to invoice'),
  r('T87', 'Commission', 'Institution partner', 'Overdue', 'Lines for the IP’s universities are Overdue', 'Chase {IP}: {lines} unpaid', 'q-comm-ip', d(3), 'pool', 'No line for the IP is Overdue'),
  // Jovial, 2 Dec: a setup problem is one task per university and problem, saying what to fix ('No terms' is T81)
  r('T88', 'Commission', 'University', 'Setup to fix', 'A university’s lines are held by a setup problem in its terms or agreement (a rate missing, the contract ended, the agreement not yet in force)', 'Fix {university}’s commission setup: {problem} ({lines})', 'q-comm-ip', d(2), 'pool', 'The problem is fixed'),
  r('T89', 'Commission', 'RP', 'Ready to request', 'GSP is paid for lines of the RP’s, and its invoice isn’t asked for yet', 'Request {RP}’s invoice ({lines})', 'q-comm-rp', d(2), 'pool', 'No line for the RP is Ready to request'),
  r('T90', 'Commission', 'RP', 'Invoice to check', 'The RP uploaded an invoice', 'Check {RP}’s invoice', 'q-comm-rp', d(2), 'pool', 'The invoice is accepted or sent back'),
  r('T91', 'Commission', 'RP', 'To pay', 'Lines of the RP’s are Approved or Overdue to pay', 'Pay {RP} ({lines})', 'q-comm-rp', d(3), 'pool', 'No line for the RP is Approved or Overdue to pay'),
  r('T92', 'Commission', 'RP', 'To recover', 'A recovery from the RP is To recover', 'Recover from {RP} ({lines})', 'q-comm-rp', d(10), 'pool', 'No recovery from the RP is left'),
  // R160, R157 (Jovial, 18 Nov; built 30 Nov after the Finance checklist found them missing): commission mail and escalations
  // Jovial, 14 Dec: commission mail makes no tasks: T93 and T94 are gone (were off since 2 Dec)
  // 22 Dec: off; the Receivables ageing page with Escalate was removed, so nothing makes this task (PRD: switched off)
  r('T95', 'Commission', 'Institution partner', 'Escalated invoice', 'Finance marks an invoice Escalate (Receivables ageing › Follow up)', 'Escalated: {IP} invoice {invoice}', 'q-comm-ip', d(2), 'leader', 'The lead clears the escalation, or the invoice is paid', { on: false }),
  // 1 Dec (Jovial with the commissions team): everything commission-related comes to My work, renewals and notices too
  r('T96', 'Commission', 'Institution partner', 'Contract ends', '{days} days before the agreement of an IP whose universities have commission terms ends', 'Renew commission terms for {IP} (agreement ends {date})', 'q-comm-ip', d(5), 'pool', 'A new agreement is uploaded for the IP', { param: { label: 'Days before the agreement ends', n: 60 } }),
  r('T97', 'Commission', 'RP', 'Agreement changed or ends', 'RP Ops accepted a new agreement after the RP’s commission record was saved, or the record’s last day is within {days} days', 'Update {RP}’s commission record ({why})', 'q-comm-rp', d(3), 'pool', 'The RP’s commission record is saved again', { param: { label: 'Days before the record’s last day', n: 30 } }),
  // Jovial, 2 Dec: an RP's own share plus its master partner's % (on top) is over 100% of what GSP earns
  // Jovial, 15 Dec 10:47: no T101: an RP's share plus its MP's % over 100% raises no task (no cap, as on notices)
  // Jovial with the commissions team, 2 Dec: My work holds all of Finance's commission work, in queues, unassigned
  // Jovial, 22 Dec (R863): no T102 (Check lines at Student enrolled): T114 (Trigger commission lines) replaces it
  r('T103', 'Commission', 'RP', 'RP terms to fix', 'An RP’s lines are held because its commission terms aren’t in force for the intake', 'Fix {RP}’s commission record: {problem} ({lines})', 'q-comm-rp', d(2), 'pool', 'The RP’s terms cover the intake'),
  // Jovial, 3 Dec ("mentions should just be a notification perhaps"): off (T27 is on since 9 Dec). A university's chat
  // message about commission notifies Commissions: IP lines instead (Finance › Setup › Settings › chat words, N28)
  r('T104', 'Commission', 'Application', 'University message', 'A university writes in an application’s chat about {words}', 'Answer {university} about {student}’s commission', 'q-comm-ip', d(1), 'pool', 'Done: the person marks it answered', { words: ['commission', 'invoice', 'remittance'], on: false }),
  r('T105', 'Commission', 'Institution partner', 'Invoice window closing', '{days} days before the invoice window of a line not yet invoiced closes', 'Invoice {IP} before the window closes ({lines})', 'q-comm-ip', d(2), 'pool', 'The lines are invoiced, or the window closes', { param: { label: 'Days before', n: 30 } }),
  // Jovial, 3 Dec: a line whose invoice window has passed, still unclaimed: the university can refuse it, so Finance
  // adjusts it in Xero and marks it Not payable
  r('T106', 'Commission', 'Institution partner', 'Claim window passed', 'A line not yet invoiced is past its university’s invoice window, still unclaimed', 'Adjust {IP}’s lines past the invoice window ({lines})', 'q-comm-ip', d(3), 'pool', 'The lines are marked Not payable, or invoiced'),
  // Jovial, 15 Dec 13:44: a student's primary application changed; the old one still has invoiced lines to credit by hand
  // Jovial, 15 Dec: renumbered from T107, which the post-deposit interview already has
  r('T111', 'Commission', 'Institution partner', 'Primary application changed', 'The student’s primary application changed and the old one still has invoiced lines', 'Credit {student}’s invoiced lines on {app} ({lines}): no longer the primary application', 'q-comm-ip', d(3), 'pool', 'The lines are credited (Credit note) or marked Not payable'),
  // Jovial, 21 Dec (R756, replaces R644): a withdrawal credits nothing; Finance reviews the invoiced lines after it
  r('T113', 'Commission', 'Institution partner', 'Student withdrew after invoicing', 'A student withdrew before the date of a line already invoiced, and the line isn’t credited', 'Review {student}’s invoiced lines on {app} ({lines}): the student withdrew', 'q-comm-ip', d(3), 'pool', 'Each line is credited (Credit note), paid or marked Not payable'),
  // Jovial with engineering, 21 Dec (R841): commission lines are made once, by Finance, from Confirmation letter received
  r('T114', 'Commission', 'Application', 'Trigger commission lines', 'An open application reaches the status commission lines are triggered from (Finance › Setup › Settings) and Finance hasn’t triggered its lines yet', 'Enter contract details and trigger commission lines for {student} ({app})', 'q-comm-ip', d(2), 'pool', 'Finance triggers the lines, or the application closes'),
  r('T98', 'Commission', 'Notice', 'Notice with no RPs', 'A notice is saved with no RPs, Master Partners or regions to get it yet (and hasn’t ended); picking them issues it (R423)', 'Select the RPs for the notice {notice}', 'q-rp-ops', d(2), 'fewest', 'RPs are picked (it’s issued), or it ends'),
];
