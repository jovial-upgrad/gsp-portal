/**
 * Applications: one student, one course intake, moving through nine stages and the statuses inside them.
 * Each status says who has the application (the agency, GSP, the university, or the agency and GSP
 * together) and which document arrives there. Wording follows the destination for the confirmation
 * letter: a CoE in Australia, a CAS in the UK, an I-20 in the USA, an LOA in Canada.
 *
 * GSP can ask for a document at any stage. A request shows in the chat, in Documents and as "Pending on you",
 * and can be answered from any of them.
 *
 * The "GSP Assist" helpers at the end stand in for the AI in the real product: reading an offer letter,
 * checking a document before GSP sees it, checking eligibility, forecasting dates and drafting messages.
 * They answer only from the application's own data, and they never change it.
 */
import { COURSES, blockReason, daysTo, earnOf, earnText, intakeState, money, pricedFor, type Course, type Destination } from './courses';
import { eduDocKey, fullName, pctOf, type DocStatus, type Level as EduLevel, type Owner, type Student, type StudentApp } from './students';
import { shortDate } from './dates';
import { STAGES } from './stages';
import { SEED_TRIGGER_BY, sampleSettings } from '../finance/commission/seed';
import { currentDocRules, docRuleApplies, docTemplateFor, whenText } from '../admin/data/config';

export const DAY = 86_400_000;
const HOUR = 3_600_000;

/* ---------- stages and statuses ---------- */

/**
 * The nine stages (GLOBAL stage names, 2 Dec: Nippun's proposal with Ali's reply; Jovial: "build it"). Their names
 * and hints live in data/stages.ts, which Admin's document rules read too.
 */
export { STAGES, STAGE_HINT } from './stages';

/** Who has it now. done: enrolled. end: closed early. */
export type AppOwner = Owner | 'done' | 'end';

export type StatusKey =
  // Application initiated
  | 'docs'
  // Quality check
  | 'checking'
  | 'reupload'
  | 'appfees'
  | 'ready'
  // Submitted to university
  | 'lodged'
  | 'moreinfo'
  | 'addverify'
  // Offer received
  | 'conditions'
  | 'condsent'
  | 'reoffer'
  | 'preint'
  | 'preawait'
  | 'prepass'
  | 'preresit'
  | 'prefail'
  // Verification
  | 'bgdocs'
  | 'finance'
  | 'findone'
  | 'emgs'
  | 'gscond'
  | 'uolver'
  | 'rever'
  // Deposit
  | 'findocs'
  | 'fincheck'
  | 'uniassess'
  | 'postint'
  | 'postawait'
  | 'postpass'
  | 'postresit'
  | 'postfail'
  | 'uol'
  | 'redep'
  // Confirmation letter
  | 'deposit'
  | 'paid'
  | 'waitad'
  | 'condconf'
  | 'acceptrec'
  | 'visadoc'
  | 'accrefund'
  | 'reacc'
  // Visa
  | 'visaappt'
  | 'visasub'
  | 'startdate'
  | 'visanotpaid'
  | 'visarefund'
  | 'revisa'
  // Enrolment
  | 'enrolconf'
  | 'sgnot'
  | 'enrolled'
  | 'closed';

/**
 * The confirmation letter: one name for every destination (Jovial, 3 Dec: no stage or status name is specific to a
 * destination). Statuses, stages, filters, tasks, notifications and Documents all call it this.
 */
export const CONFIRM_DOC = 'Confirmation letter';
/**
 * The destination's own name for the confirmation letter (a CoE, a CAS, an I-20, an LOA): helper text only, never in
 * a status or stage name (Jovial, 3 Dec). The university's own mail uses it too, as universities write.
 */
export const ENROL_DOC: Record<Destination, string> = { Australia: 'CoE', UK: 'CAS', USA: 'I-20', Canada: 'LOA', 'New Zealand': 'Offer of Place', Ireland: 'letter of acceptance' };
export const ENROL_DOC_LONG: Record<Destination, string> = {
  Australia: 'Confirmation of Enrolment (CoE)',
  UK: 'Confirmation of Acceptance for Studies (CAS)',
  USA: 'Form I-20',
  Canada: 'Letter of Acceptance (LOA)',
  'New Zealand': 'Offer of Place',
  Ireland: 'Letter of acceptance',
};
export const VISA_NAME: Record<Destination, string> = { Australia: 'student visa (subclass 500)', UK: 'Student visa', USA: 'F-1 visa', Canada: 'study permit', 'New Zealand': 'student visa', Ireland: 'study visa' };

/** How an application can close, by where it is. Deferred can happen at any stage once it's with the university. */
/**
 * Jovial, 21 Dec: the ways of closing are the Stage - Status sheet's final tab's (Not Eligible replaces Declined; University
 * Withdrawn, Refund and Not enrolled are back or new; Withdrawn is gone). Agent change stays a reason (R511) under
 * Student withdrawn, offered at every stage, and University Withdrawn; Deferred where the sheet has it.
 */
export type EndKind = 'Student withdrawn' | 'Not Eligible' | 'University rejected' | 'Offer declined' | 'Refused after assessment' | 'Rejected by university' | 'University Withdrawn' | 'Refund' | 'Visa refused' | 'Not enrolled' | 'Deferred';
/** A way of closing whose name doesn't say who closed it: the line shown under it in Change status and Admin's Closing reasons (Jovial, 3 Dec). */
export const END_HINT: Partial<Record<EndKind, string>> = { 'University Withdrawn': 'The university withdrew it (the intake is over, or it is unavailable)', Refund: 'The student is refunded and doesn’t go ahead' };

type StatusDef = {
  stage: number;
  owner: AppOwner;
  /** Its name: the same for every destination (Jovial, 3 Dec). */
  text: string;
  /** Typical days at this step, for the steps others take. */
  usual?: number;
  /** A status only some applications go through, and when. */
  branch?: string;
  /** The document that arrives at this status, and who adds it ("lodger": whoever lodges the visa). */
  doc?: { by: 'gsp' | 'you' | 'lodger'; name: string };
  /** The agency's part here is what GSP asks for: once it's all in, it's with GSP until GSP moves it on. */
  asks?: true;
  /** Document re-upload pending: where GSP's rejection of a document puts the application in this stage. */
  reupload?: true;
  /** Who has it once the status's document is in and checked (Visa decision pending: the decision is the visa office's; Jovial, 3 Dec). */
  checked?: AppOwner;
  /** An interview's outcome that ends the application (2 Dec): picking it closes the application this way. */
  closes?: EndKind;
  /** Offered only for these destinations (Jovial, 21 Dec: EMGS for Malaysia, the Singapore approval). */
  only?: string[];
};

/**
 * The journey, stage by stage, as GSP runs it (2 Dec GLOBAL list; before it, Nesil's concept of 28 Oct and 4 Nov).
 * Only Application initiated to Quality check moves on its own, when the agency sends the documents; GSP's team moves
 * every other status. The university has the statuses where it's deciding; the agency the ones where it uploads,
 * pays or the student sits an interview. Keys stay where the meaning did not change (`acceptrec` is the confirmation
 * letter, `uol` the unconditional offer), so older records and settings still read.
 */
export const STATUS: Record<StatusKey, StatusDef> = {
  // Jovial, 21 Dec: every name as the Stage - Status sheet's final tab (Application Stages (Final)), its capitals too
  // 1. New App Initiated
  docs: { stage: 0, owner: 'you', text: 'Waiting for documents' },
  // 2. Quality Check
  checking: { stage: 1, owner: 'gsp', text: 'Pending verification', usual: 0 },
  reupload: { stage: 1, owner: 'you', text: 'Document re-upload pending', branch: 'If GSP rejects a document', asks: true, reupload: true },
  appfees: { stage: 1, owner: 'you', text: 'App fees pending', usual: 3, branch: 'If the university charges an application fee', asks: true },
  ready: { stage: 1, owner: 'gsp', text: 'Ready to Submit', usual: 1 },
  // 3. Submitted to University: no status of its own in the sheet; an application arrives with the university, as the
  // sheet's mapping puts a submitted one ("Application Submitted" → Additional documents sent to university)
  lodged: { stage: 2, owner: 'uni', text: 'Additional documents sent to university' },
  moreinfo: { stage: 2, owner: 'you', text: 'Additional documents requested', branch: 'If the university asks for more', asks: true },
  addverify: { stage: 2, owner: 'gsp', text: 'Verifying additional documents', usual: 1, branch: 'After additional documents' },
  // 4. Offer Received, with the pre-deposit interview (some universities)
  conditions: { stage: 3, owner: 'you', text: 'Conditional offer received, conditions pending', doc: { by: 'gsp', name: 'Conditional offer letter' }, asks: true },
  condsent: { stage: 3, owner: 'uni', text: 'Conditions submitted to university (Non GS)', usual: 5 },
  reoffer: { stage: 3, owner: 'you', text: 'Document re-upload pending', branch: 'If GSP rejects a document', asks: true, reupload: true },
  preint: { stage: 3, owner: 'you', text: 'Pre Deposit Interview to be done', usual: 7, branch: 'If the university interviews before the deposit' },
  preawait: { stage: 3, owner: 'uni', text: 'Pre Deposit Interview outcome awaited', usual: 5, branch: 'If the university interviews before the deposit' },
  prepass: { stage: 3, owner: 'gsp', text: 'Pre Deposit Interview Pass', usual: 1, branch: 'If the university interviews before the deposit' },
  preresit: { stage: 3, owner: 'you', text: 'Pre Deposit Interview Resit', usual: 7, branch: 'If the university asks for a resit' },
  // a status in the sheet, not a way of closing: GSP then closes the application with one of the stage's ways
  prefail: { stage: 3, owner: 'gsp', text: 'Pre Deposit Interview Fail', branch: 'If the student fails the interview' },
  // 5. Verification: GSP's finance check, then the Genuine Student conditions
  bgdocs: { stage: 4, owner: 'you', text: 'Financial documents upload pending', asks: true },
  finance: { stage: 4, owner: 'gsp', text: 'Finance Check in Progress', usual: 2 },
  findone: { stage: 4, owner: 'gsp', text: 'Finance check done', usual: 1 },
  emgs: { stage: 4, owner: 'gsp', text: 'EMGS Paid (For Malaysia)', usual: 5, branch: 'Malaysia: the student’s EMGS fee is paid', only: ['Malaysia'] },
  gscond: { stage: 4, owner: 'uni', text: 'Conditions submitted to university (GS)', usual: 5 },
  uolver: { stage: 4, owner: 'gsp', text: 'Unconditional offer letter received', usual: 1, branch: 'If the university sends it after the Genuine Student check', doc: { by: 'gsp', name: 'Unconditional offer letter' } },
  rever: { stage: 4, owner: 'you', text: 'Document re-upload pending', branch: 'If GSP rejects a document', asks: true, reupload: true },
  // 6. Deposit: the university's own financial check, the post-deposit interview, the unconditional offer
  findocs: { stage: 5, owner: 'you', text: 'Financial documents upload pending', asks: true },
  fincheck: { stage: 5, owner: 'gsp', text: 'Financial document check', usual: 2 },
  uniassess: { stage: 5, owner: 'uni', text: 'University assessment pending', usual: 5, branch: 'If the university assesses the student' },
  postint: { stage: 5, owner: 'you', text: 'Post Deposit interview to be given', usual: 7, branch: 'If the university interviews after the deposit' },
  postawait: { stage: 5, owner: 'uni', text: 'Post deposit interview outcome awaited', usual: 5, branch: 'If the university interviews after the deposit' },
  postpass: { stage: 5, owner: 'gsp', text: 'Post Deposit Interview Pass', usual: 1, branch: 'If the university interviews after the deposit' },
  postresit: { stage: 5, owner: 'you', text: 'Post Deposit Interview Resit', usual: 7, branch: 'If the university asks for a resit' },
  postfail: { stage: 5, owner: 'gsp', text: 'Post Deposit Interview Fail', branch: 'If the student fails the interview', closes: 'Refused after assessment' },
  uol: { stage: 5, owner: 'gsp', text: 'Unconditional offer letter received', usual: 1, doc: { by: 'gsp', name: 'Unconditional offer letter' } },
  redep: { stage: 5, owner: 'you', text: 'Document re-upload pending', branch: 'If GSP rejects a document', asks: true, reupload: true },
  // 7. Confirmation Letter: the payment, then the university's confirmation (CoE, CAS, I-20, LOA)
  deposit: { stage: 6, owner: 'you', text: 'Tuition or deposit pending', asks: true },
  paid: { stage: 6, owner: 'gsp', text: 'Tuition or Deposit paid', usual: 1, doc: { by: 'you', name: 'Payment proof' } },
  waitad: { stage: 6, owner: 'gsp', text: 'Awaiting confirmation letter from university', usual: 5 },
  condconf: { stage: 6, owner: 'gsp', text: 'Conditional confirmation letter received', usual: 5, branch: 'If the university’s confirmation letter comes with conditions' },
  acceptrec: { stage: 6, owner: 'gsp', text: 'Confirmation letter received', usual: 1, doc: { by: 'gsp', name: CONFIRM_DOC } },
  visadoc: { stage: 6, owner: 'gsp', text: 'Visa doc under review', usual: 2, branch: 'If GSP checks the visa documents before the visa is lodged' },
  accrefund: { stage: 6, owner: 'uni', text: 'Deposit refund pending', branch: 'If the student doesn’t go ahead after paying' },
  reacc: { stage: 6, owner: 'you', text: 'Document re-upload pending', branch: 'If GSP rejects a document', asks: true, reupload: true },
  // 8. Visa: lodged by the agency or by GSP, never both; the lodgement proof comes in at Visa decision pending
  // Jovial, 14 Dec (late): the student's visa appointment (biometrics or interview), booked by whoever lodges the visa
  visaappt: { stage: 7, owner: 'you', text: 'Visa Appointment booked', usual: 14, branch: 'If the visa office gives the student an appointment' },
  visasub: { stage: 7, owner: 'you', text: 'Visa decision pending', usual: 28, doc: { by: 'lodger', name: 'Visa lodgement proof' }, checked: 'uni' },
  startdate: { stage: 7, owner: 'gsp', text: 'Visa granted', doc: { by: 'lodger', name: 'Visa' } },
  visanotpaid: { stage: 7, owner: 'you', text: 'Visa granted - Tuition Fees not Paid', usual: 7, branch: 'If the visa is granted before the tuition fee is paid', asks: true },
  // the sheet's "Document refund pending" here is a typo for Deposit refund pending (Jovial, 21 Dec)
  visarefund: { stage: 7, owner: 'uni', text: 'Deposit refund pending', branch: 'If the visa is refused after the deposit' },
  revisa: { stage: 7, owner: 'you', text: 'Document re-upload pending', branch: 'If GSP rejects a document', asks: true, reupload: true },
  // 9. Enrolment
  enrolconf: { stage: 8, owner: 'gsp', text: 'Enrolment confirmation pending', usual: 7, doc: { by: 'gsp', name: 'Proof of enrolment' } },
  sgnot: { stage: 8, owner: 'uni', text: 'Student not approved (Singapore)', branch: 'Singapore: the student isn’t approved to study', only: ['Singapore'] },
  enrolled: { stage: 8, owner: 'done', text: 'Student Enrolled' },
  closed: { stage: 0, owner: 'end', text: 'Closed' },
};
/** The statuses in journey order (GSP's status list follows it). */
export const STATUS_ORDER = Object.keys(STATUS).filter((k) => k !== 'closed') as StatusKey[];
/** Document re-upload pending, in each stage that has one (none at Application initiated, Submitted to university or Enrolment). */
export const REUPLOAD_AT: (StatusKey | undefined)[] = STAGES.map((_, i) => STATUS_ORDER.find((k) => STATUS[k].stage === i && STATUS[k].reupload));
/** The status a stage starts at: where an application arrives when GSP moves it into the stage. */
export const stageEntry = (stage: number) => (STATUS_ORDER.find((k) => STATUS[k].stage === stage && !STATUS[k].branch) ?? STATUS_ORDER.find((k) => STATUS[k].stage === stage))!;

/**
 * An application's dated status changes (R431, 4 Dec): the ones it recorded (`moves`), else what its record says for
 * certain: its first status when it was made, the status it was at when it closed (the stage's first status) and the
 * close, or its current status since it started.
 */
export function movesOf(a: { moves?: { s: StatusKey; at: number }[]; created: number; status: StatusKey; since: number; end?: { stage: number; at: number; from?: StatusKey } }): { s: StatusKey; at: number }[] {
  if (a.moves?.length) return a.moves;
  const first = { s: STATUS_ORDER[0], at: a.created };
  if (a.status === 'closed' && a.end) {
    const last = a.end.from ?? stageEntry(a.end.stage);
    return [first, ...(last !== first.s ? [{ s: last, at: a.end.at }] : []), { s: 'closed' as StatusKey, at: a.end.at }];
  }
  return a.status === first.s ? [first] : [first, { s: a.status, at: a.since }];
}
/** The moves after a status change: what it had, and the new status from `at` (every status setter adds this). */
export const movedTo = (a: Parameters<typeof movesOf>[0], s: StatusKey, at: number) => [...movesOf(a), { s, at }];

/**
 * Reopen (Jovial, 9 Dec, audit answers): a closed application goes back to the status it closed from (the last move
 * before the close, else the closing stage's first status), its close cleared; the reason is optional and logged.
 * A deferral can't be reopened: its copy carries on in the new intake.
 */
export const canReopen = (a: Application) => a.status === 'closed' && !!a.end && !a.deferredTo;
export function reopenedFrom(a: Application): StatusKey {
  const ms = movesOf(a);
  const before = [...ms].reverse().find((m) => m.s !== 'closed');
  return a.end?.from ?? (before && before.s !== 'closed' ? before.s : stageEntry(a.end?.stage ?? 0));
}
export function reopenApplication(a: Application, p: { by: string; at: number; reason?: string }): Application {
  const to = reopenedFrom(a);
  const why = p.reason?.trim() ? `: ${p.reason.trim()}` : '';
  return {
    ...a,
    status: to,
    since: p.at,
    moves: movedTo(a, to, p.at),
    end: undefined,
    history: [...a.history, { at: p.at, who: 'gsp', text: `Reopened at ${STATUS[to].text} (was ${a.end?.kind ?? 'Closed'})${why}`, by: p.by }],
  };
}

/**
 * Statuses dropped from the journey (2 Dec) and the status each now reads as: an older record, a setting or a saved
 * filter naming one lands on the nearest status of the new list.
 * - University assessment or interview: the named post-deposit interview, before the unconditional offer (as it was).
 * - Tuition paid / Deposit paid, payment proof pending and Payment proof under review: Tuition or deposit paid.
 * - Visa lodgement pending: Visa decision pending, where the lodgement proof now comes in.
 * - Enrolment's Document re-upload pending: Enrolment confirmation pending (the stage has no re-upload now).
 */
export const STATUS_MIGRATION: Record<string, StatusKey> = {
  interview: 'postint',
  tuitionproof: 'paid',
  depositproof: 'paid',
  payreview: 'paid',
  visa: 'visasub',
  reenrol: 'enrolconf',
  // 21 Dec (the sheet's final tab): Additional documents sent to university is now Submitted to University's entry
  addsent: 'lodged',
};
/**
 * Ways of closing renamed (2 Dec, then back on 21 Dec with the sheet's final tab): Declined and Not eligible read as Not
 * Eligible; Withdrawn and University withdrawn as University Withdrawn.
 */
export const END_MIGRATION: Record<string, EndKind> = { 'Not eligible': 'Not Eligible', Declined: 'Not Eligible', 'University withdrawn': 'University Withdrawn', Withdrawn: 'University Withdrawn' };
/** A status key as the journey reads it now (unknown keys are left for the caller to reject). */
export const migrateStatus = (k: string): StatusKey => (STATUS_MIGRATION[k] ?? k) as StatusKey;
/** An application written against the earlier journey, read against this one: its status, how it closed and its stage. */
export function migrateApplication<T extends { status: string; end?: { kind: string; stage: number } }>(a: T): T {
  const status = migrateStatus(a.status);
  const kind = a.end ? END_MIGRATION[a.end.kind] : undefined;
  if (status === a.status && !kind) return a;
  return { ...a, status, ...(a.end && kind ? { end: { ...a.end, kind } } : {}) };
}

/**
 * What a status needs when GSP sets it by hand in Change status (slice 3 PRD: "fills in what that status needs:
 * reference, letter, who lodges the visa"; Nesil, 4 Nov; Q27 and Q60, 10 Nov). The pop-up reads this table; it holds
 * no list of its own.
 * - **reference**: the university reference ID, or a tick on No reference ID.
 * - **lodger**: who lodges the visa, the RP or GSP, with no default (who has it follows it: `ownerAt`).
 * - **letter**: a document uploaded with the status, into Documents. `ifGspLodged`: only when GSP lodged the visa.
 *   A copy already in Documents (from GSP or the university) counts.
 * Jovial, 17 Dec: Student enrolled asks for nothing: the Confirmation letter came in at Confirmation letter received.
 */
export type StatusNeed = {
  reference?: true;
  lodger?: true;
  letter?: { name: string; hint?: (d: Destination) => string | undefined; ifGspLodged?: true };
};
/**
 * Helper text under the confirmation letter's upload: what the destination calls it ("In the UK this is the
 * Confirmation of Acceptance for Studies (CAS)"). Helper text only (Jovial, 3 Dec); none where it's just a letter.
 */
export const confirmHint = (d: Destination) => (ENROL_DOC_LONG[d].toLowerCase() === CONFIRM_DOC.toLowerCase() ? undefined : `In ${d === 'UK' || d === 'USA' ? `the ${d}` : d} this is the ${ENROL_DOC_LONG[d]}.`);
export const STATUS_NEEDS: Partial<Record<StatusKey, StatusNeed>> = {
  lodged: { reference: true },
  conditions: { letter: { name: 'Conditional offer letter' } },
  uol: { letter: { name: 'Unconditional offer letter' } },
  acceptrec: { letter: { name: CONFIRM_DOC, hint: confirmHint } },
  // the visa lodgement proof comes in here (2 Dec): from the RP in the chat, or with the status when GSP lodged it
  visasub: { lodger: true, letter: { name: 'Visa lodgement proof', ifGspLodged: true } },
  startdate: { letter: { name: 'Visa grant letter', ifGspLodged: true } },
};
/** The letter a status asks for on this application (none when the visa letter is the RP's to upload). */
export function letterFor(k: StatusKey, a: Application, lodger?: 'you' | 'gsp'): { name: string; hint?: string } | undefined {
  const l = STATUS_NEEDS[k]?.letter;
  if (!l) return undefined;
  if (l.ifGspLodged && (lodger ?? a.visaBy) !== 'gsp') return undefined;
  return { name: l.name, hint: l.hint?.(destOf(a)) };
}
/** A document's name as it reads now: a confirmation letter filed under the destination's own name (before 3 Dec) is the Confirmation letter. */
export const docNameNow = (name: string) => (Object.values(ENROL_DOC_LONG).some((x) => x.toLowerCase() === name.toLowerCase()) ? CONFIRM_DOC : name);
/** That letter already in Documents, from GSP or the university (the old prototype's rule, 2 Nov): it counts. */
export function letterOnFile(a: Pick<Application, 'files'>, name: string) {
  const n = name.toLowerCase();
  return [...a.files].reverse().find((f) => f.from !== 'you' && docNameNow(f.name).toLowerCase() === n);
}

export const OWNER_WORD: Record<AppOwner, string> = { you: 'Pending on you', gsp: 'With GSP', uni: 'With university', done: 'Enrolled', end: 'Closed' };
/** The short tag for who has a status: in the journey and the stage path. */
export const OWNER_TAG: Record<AppOwner, string> = { you: 'You', gsp: 'GSP', uni: 'University', done: 'Done', end: 'Closed' };
/**
 * The ways an application closes at each stage (index), for GSP's status list (2 Dec, with Ali's reply): Declined
 * (requirements not met) and Withdrawn (GSP or the university withdrew it: the intake is over, or the university is
 * unavailable) from Quality check to Confirmation letter; Deferred once it's with the university.
 */
export const CLOSE_AT: EndKind[][] = [
  ['Student withdrawn'],
  ['Not Eligible', 'Student withdrawn'],
  ['University rejected', 'Student withdrawn', 'Deferred'],
  ['Offer declined', 'Student withdrawn', 'Deferred'],
  ['Refused after assessment', 'Rejected by university', 'Student withdrawn', 'Deferred'],
  ['Refused after assessment', 'Rejected by university', 'Student withdrawn', 'Deferred'],
  ['Student withdrawn', 'University Withdrawn', 'Refund', 'Deferred'],
  ['Visa refused', 'Student withdrawn', 'Deferred'],
  ['Student withdrawn', 'Not enrolled', 'Deferred'],
]
/**
 * The statuses GSP can pick at a stage, in journey order: the same for every destination (Jovial, 3 Dec), so Deposit
 * refund pending is offered at Confirmation letter and at Visa wherever the student studies.
 */
export const statusesAt = (stage: number, destination?: string) =>
  STATUS_ORDER.filter((k) => STATUS[k].stage === stage && (!STATUS[k].only || (!!destination && STATUS[k].only!.includes(destination))));
/** How far through the journey a status is (its place in STATUS_ORDER); -1 for closed. */
export const journeyAt = (k: StatusKey) => STATUS_ORDER.indexOf(k);
/** The application is open and has reached a status (or any later one) in the journey. */
export const reached = (a: Pick<Application, 'status'>, k: StatusKey) => a.status !== 'closed' && journeyAt(a.status) >= journeyAt(k);

/**
 * The Applications list's progress filters (27 Oct; 2 Dec stages): how far an application has got, read from its
 * status. Each runs from its `from` status to the one before the next filter's.
 */
export const PROGRESS = [
  { key: 'new', label: 'New', hint: 'Waiting for documents, or GSP checking them', from: 'docs' },
  { key: 'applied', label: 'Applied', hint: 'Submitted to the university, waiting for a decision', from: 'lodged' },
  { key: 'offer', label: 'Offer received', hint: 'An offer, and the tuition or deposit not paid yet', from: 'conditions' },
  { key: 'deposit', label: 'Deposit paid', hint: 'The tuition or deposit paid, through to the visa and enrolment', from: 'paid' },
  { key: 'enrolled', label: 'Enrolled', hint: 'The student is studying', from: 'enrolled' },
] as const satisfies readonly { key: string; label: string; hint: string; from: StatusKey }[];
export type ProgressKey = (typeof PROGRESS)[number]['key'];
/** Which progress filter an open or enrolled application falls under (closed ones have none). */
export function progressOf(a: Pick<Application, 'status'>): ProgressKey | undefined {
  if (a.status === 'closed') return undefined;
  let hit: ProgressKey | undefined;
  PROGRESS.forEach((p) => {
    if (journeyAt(a.status) >= journeyAt(p.from)) hit = p.key;
  });
  return hit;
}

/* ---------- the application ---------- */

/** Something the agency has to do now: a document to upload, a detail to add, or a payment to confirm. */
export type Need = {
  id: string;
  title: string;
  /** Why it's asked, or GSP's reason for sending a document back. */
  why: string;
  /** Where the request came from: "Offer letter, page 2, condition 1". */
  source?: string;
  due?: number;
  /** What the agency has uploaded for it, and what GSP Assist made of it. */
  file?: string;
  check?: 'reading' | 'ok' | 'flag';
  note?: string;
  /** A detail to add to the student's profile rather than a file. */
  profile?: 'education' | 'personal' | 'tests';
  /** Something to confirm rather than upload, like paying the deposit. */
  action?: string;
  /** GSP asked for it (a document request): it goes to GSP as soon as it's uploaded. */
  request?: { by: string; at: number };
  /** Asked for at this status (an offer's conditions, the visa proof): no longer needed once the application moves on. */
  step?: StatusKey;
  /** A conditions form: the offer's conditions, each a question to answer or a document to upload, sent together. */
  form?: Cond[];
  /** A template to download, fill in and upload (Nesil, 23 Nov; R346): its file name, from the document rule when the request was sent. */
  template?: string;
};

/** One of an offer's conditions: a question to answer, or a document to upload; and the agency's answer. */
export type Cond = { id: string; text: string; kind: 'question' | 'document'; source?: string; answer?: string; file?: string };
/** A conditions form the agency has answered and sent to GSP. */
export type CondSet = { id: string; title: string; by: string; at: number; sent: number; items: Cond[] };

/** A document on the application itself (not the student's profile): from the agency, GSP or the university. */
/** `via: 'profile'`: a copy of the student's profile document, added to the application for GSP to verify for this application. */
export type AppFile = { name: string; file: string; from: 'you' | 'gsp' | 'uni'; at: number; status: 'uploaded' | 'checking' | 'verified'; via?: 'chat' | 'request' | 'profile'; /** The request it answered. */ req?: string };

/** One document of a request in the chat: the need it created, and the document's name. */
export type DocAsk = { need: string; name: string };

export type Who = 'you' | 'gsp' | 'uni' | 'ai' | 'system';
export type Event = { at: number; who: Who; text: string; by?: string };
export type Msg = {
  id: string;
  at: number;
  from: 'you' | 'gsp' | 'ai' | 'uni';
  name: string;
  text: string;
  /** University emails are placed in the chat by the email engine. */
  via?: 'email';
  /** Q-C10 (Jovial, 21 Dec): the Master Partner whose user wrote it, for an RP's message written by its Master Partner on its behalf. */
  mp?: string;
  /** Files attached to the message. */
  files?: string[];
  /** A conditions form GSP sent: the need it created, and the form's name (for the card once it's answered). */
  request?: string;
  requestName?: string;
  /**
   * A document request from GSP (22 Dec, Nesil's way: several documents in one request): each document asked for,
   * the need it created and its name (for the card once it's uploaded). Each is tracked on its own; the request is
   * done when every one is in.
   */
  docs?: DocAsk[];
  /** What an assistant answer was drawn from. */
  cites?: string[];
  /** An assistant answer that offers to hand over to a person. */
  handover?: boolean;
  /** An attached file GSP Assist matched to something the application needs. */
  useFor?: { need: string; file: string };
  /** A message drafted for the agency to send to the student. */
  draft?: { en: string; hi: string };
};

export type Offer = {
  kind: 'conditional' | 'unconditional';
  file: string;
  at: number;
  acceptBy: number;
  deposit: number;
  conditions: { id: string; text: string; doc: string; source: string }[];
  /** GSP Assist found the letter in the chat. */
  found?: 'chat';
};

/** GSP · Finance's record of an application's commission (6 Nov): where it is, how much, the invoice and when it was paid. */
export type AppCommission = { status: CommissionStatus; amount: number; invoice?: string; invoiced?: string; paid?: string; note?: string; by?: string; at?: number };
export const COMMISSION_STATUSES = ['Not due', 'Due', 'Claimed', 'Invoiced', 'Paid', 'On hold', 'Not payable'] as const;
export type CommissionStatus = (typeof COMMISSION_STATUSES)[number];

/**
 * What the application's Admissions officer fills in (Jovial, 9 Nov): the student's own tuition fee and scholarship a
 * year (from the offer letter), the day the course starts, and, per study period the university pays commission on,
 * the date its trigger happens (census date, enrolment confirmed or tuition paid, as the university's terms say).
 * Commission is worked out from these and nothing else; they're needed before the application can be Student enrolled.
 * Index 0 is study period 1. Enrolment confirmed for study period 1 is the day the application became Student enrolled.
 */
/**
 * What commission is worked out from, filled in by the application's Admissions officer (Jovial, 9–10 Nov), GSP's side
 * only: the RP never sees these. The fee and scholarship a year (`yearFees`: later years' fees when known), the course
 * start, a date per study period for the university's trigger, and what some universities pay on: the campus, units of
 * study, fee payments, credit points a year, the student type (Australia) and a leave of absence. `feeBy`: who entered
 * the fee, and when (D7: the CoE may not hold it, so the system just records who did).
 */
export type AppFees = {
  tuition: number | null;
  scholarship: number | null;
  /** Finance, 1 Dec: the course's material fee a year (0: none), entered by Admissions; not part of the commission fee. */
  material?: number | null;
  start: string;
  census: string[];
  confirmed: string[];
  paid: string[];
  yearFees?: (number | null)[];
  campus?: string;
  /** Jovial, 16 Dec: the course's end date as on the student's CoE; the study periods run to it (empty: the course's own length). */
  end?: string;
  points?: number | null;
  studentType?: string;
  leave?: { from: string; to: string } | null;
  feeBy?: { by: string; at: number };
};
export const blankFees = (): AppFees => ({ tuition: null, scholarship: null, start: '', census: [], confirmed: [], paid: [] });

export type Application = {
  id: string;
  /** The recruitment partner it's for, when GSP adds it (30 Oct); an agency's own have none. */
  rp?: string;
  studentId: string;
  courseId: string;
  intake: string;
  status: StatusKey;
  /** GSP · Finance's commission record (6 Nov); until it's saved, it's worked out from the course and the status. */
  commission?: AppCommission;
  /** The fee and dates commission is worked out from: Finance's Contract details (21 Dec; were Admissions', 9 Nov). */
  fees?: AppFees;
  /**
   * Jovial with engineering, 21 Dec (R840): Finance triggered this application's commission lines, once, with who and
   * when. Until then it has no lines; from then its Contract details are read-only and its lines never re-price from
   * the application (only Finance's edits on the lines change them).
   */
  linesBy?: { by: string; at: number };
  created: number;
  /** When the current status started. */
  since: number;
  uniRef?: string;
  /** GSP marked the submission as having no university reference ID (4 Nov). */
  noRef?: boolean;
  /** The documents it asked for when it was added (the course's, read for the student); anything later is a GSP request. */
  asks?: AppDoc[];
  /** The offer's conditions, as the agency answered them. */
  conds?: CondSet[];
  needs: Need[];
  files: AppFile[];
  history: Event[];
  chat: Msg[];
  offer?: Offer;
  /** The financial documents' total, once GSP verified them (in the destination's currency). */
  funds?: number;
  /**
   * `intake`: for a deferral, the intake the application continues in (as `deferredTo`). `from`: the status it closed
   * with, where the status itself closes it (an interview failed, 2 Dec).
   */
  end?: { kind: EndKind; reason: string; stage: number; at: number; intake?: string; from?: StatusKey };
  /** GSP chased the university about a late decision. */
  chased?: number;
  /** Unread chat messages for the agency. */
  unread?: number;
  /** Jovial, 9 Dec (audit answers): Defer was wanted but the course has no later intake; the Institution team is asked (T109). */
  deferAsked?: { at: number; by: string };
  /** Who lodges the visa: the agency (the default) or GSP, when the agency asks. */
  visaBy?: 'you' | 'gsp';
  /** The application BDM (R152, Jovial 18 Nov): the BDM it counts for, kept when it's made; a backend field, not shown on the record. */
  bdm?: string;
  /**
   * Who it's allocated to at GSP (Jovial, 19 Nov): set only when a queue's leader or member reassigns it. Every task the
   * rules make for it then goes to this person while they are an active member of the task's queue; unset, the queue's
   * sharing picks (admin/data/mywork.ts).
   */
  officer?: string;
  /**
   * The Admissions queue it was moved to by a reassign to someone outside its own queue (Jovial, 4 Dec, R472: when
   * routing put it in the wrong place). Its application tasks go there from then on; empty follows the RP's region.
   */
  queue?: string;
  /** The university's acceptance ID for the student (Jovial, 3 Dec, from Nesil's Key details): GSP enters it; the RP sees it. */
  acceptanceId?: string;
  /** When GSP last opened the chat (Jovial, 3 Dec): the list's chat dot counts the RP's messages after it (`gspUnread`). */
  gspSeen?: number;
  /** Q10 (Jovial, 2 Dec): the application this one continues after a deferral, and the one a deferred application continues as. */
  deferredFrom?: string;
  deferredTo?: string;
  /**
   * Its dated status changes, oldest first (Jovial, 4 Dec, R431): every status setter adds one, so the dashboards read
   * when it reached each status. An older record without them reads what its record says for certain (`movesOf`).
   */
  moves?: { s: StatusKey; at: number }[];
};

export const courseOf = (a: Pick<Application, 'courseId'>) => COURSES.find((c) => c.id === a.courseId)!;
export const destOf = (a: Pick<Application, 'courseId'>) => courseOf(a).uni.country;
export const stageOf = (a: Application) => (a.status === 'closed' ? a.end?.stage ?? 0 : STATUS[a.status].stage);
export const openRequests = (a: Application) => a.needs.filter((n) => n.request);
/** Who has a status on this application: the visa steps belong to whoever lodges the visa. */
/** The status's own document is in for this status and checked: GSP's (or the university's) copy, or the agency's once GSP verified it. */
export function docChecked(k: StatusKey, a: Pick<Application, 'files' | 'since'>) {
  const n = STATUS[k].doc?.name.toLowerCase();
  return !!n && a.files.some((f) => f.name.toLowerCase() === n && f.at >= a.since && (f.from !== 'you' || f.status === 'verified'));
}
/**
 * Who has a status on this application: Visa decision pending is the lodger's (the RP or GSP) until the lodgement
 * proof is in and checked, then it waits on the decision (`checked`: Jovial, 3 Dec), not on the agency that lodged.
 */
export const ownerAt = (k: StatusKey, a: Pick<Application, 'visaBy' | 'files' | 'since'>): AppOwner => {
  const def = STATUS[k];
  if (def.checked && docChecked(k, a)) return def.checked;
  return k === 'visasub' || k === 'visaappt' ? a.visaBy ?? 'you' : def.owner;
};
/** The agency's documents GSP hasn't checked yet: the latest copy of each, sent and not verified. */
export function toCheck(a: Application) {
  if (a.status === 'docs') return [];
  const latest = new Map<string, AppFile>();
  for (const f of a.files.filter((x) => x.from === 'you')) if (!latest.has(f.name) || latest.get(f.name)!.at <= f.at) latest.set(f.name, f);
  return [...latest.values()].filter((f) => f.status !== 'verified');
}
/**
 * Who has it, in every stage (Nesil, 28 Oct): a document GSP asked for puts it with the agency; one the agency
 * has sent and GSP hasn't checked puts it with GSP. Where the agency's part is what GSP asks for (a re-upload,
 * additional documents, conditions, payment, the visa proof), it's with GSP once everything asked for is in, until
 * GSP moves the status on. Otherwise the status says who.
 */
export function ownerOf(a: Application): AppOwner {
  if (!isOpen(a)) return ownerAt(a.status, a);
  const o = ownerAt(a.status, a);
  // Jovial, 9 Dec (audit): whose move follows the status's owner. An open request no longer turns a status that is
  // GSP's or the university's into "Pending on you"; the request shows beside it as its own chip (requestsForYou).
  if (o === 'you' && openRequests(a).length) return 'you';
  if (toCheck(a).length) return 'gsp';
  return o === 'you' && STATUS[a.status].asks && !a.needs.length ? 'gsp' : o;
}
/** Open requests to the agency on an application whose move is someone else's: shown as a chip, never as whose move. */
export const requestsForYou = (a: Application) => (isOpen(a) && ownerOf(a) !== 'you' ? openRequests(a).length : 0);
/**
 * When each stage was reached, from the application's Logs: a status change into the stage ("Changed the status from
 * … to “Visa granted”"), else the line that marks it in older records (submitted, the offers, the financial check, the
 * deposit, the confirmation letter). Stage 1 is the day it was added.
 */
const STAGE_SIGNS: (RegExp | undefined)[] = [undefined, /checked the documents|Sent to GSP/i, /^Submitted to/i, /\bconditional offer/i, /Verified the financial|background check/i, /unconditional offer/i, /Deposit (proof|confirmed)|Tuition or deposit paid/i, /uploaded the ([Cc]onfirmation letter|CoE|CAS|I-20|LOA)|Visa/, undefined];
export function stageDatesOf(a: Application): (number | undefined)[] {
  // a status name can sit in two stages (Conditions submitted to university, at Offer received and at Verification:
  // 3 Dec), so a change is read against where the application was: the stage nearest the one before it
  let cur = 0;
  const named = a.history.map((e) => {
    const to = /to “(.+)”$/.exec(e.text)?.[1];
    const at = to === undefined ? [] : STATUS_ORDER.filter((k) => STATUS[k].text === to).map((k) => STATUS[k].stage);
    if (!at.length) return -1;
    cur = at.reduce((best, x) => (Math.abs(x - cur) < Math.abs(best - cur) || (Math.abs(x - cur) === Math.abs(best - cur) && x > best) ? x : best));
    return cur;
  });
  return STAGES.map((_, i) => {
    if (i === 0) return a.created;
    const sign = STAGE_SIGNS[i];
    return a.history.find((e, j) => named[j] === i || (!!sign && sign.test(e.text)))?.at;
  });
}
/** Needs the agency: its own statuses, or a document GSP asked for. */
export const needsYou = (a: Application) => isOpen(a) && ownerOf(a) === 'you';
export const statusText = (a: Application) => (a.status === 'closed' ? `${a.end?.kind ?? 'Closed'}: ${a.end?.reason ?? ''}`.replace(/: $/, '') : STATUS[a.status].text);
export const isOpen = (a: Application) => a.status !== 'closed' && a.status !== 'enrolled';

/* ---------- deferring to a later intake (Q10, Jovial, 2 Dec) ---------- */

/**
 * Once an application is with the university, its intake isn't edited: it's deferred. The application closes as
 * Deferred (kept as history) and a linked copy starts for the new intake at the status the university's new offer
 * comes from. Deferred is one of the ways an application closes (CLOSE_AT), so everything that treats a closed
 * application as finished (lists, counts, commission estimates and tiers) treats a deferred one the same way.
 */
export const DEFER_KIND: EndKind = 'Deferred';
/**
 * Where the copy starts: Submitted to university's entry status, With the university (2 Dec); the university issues
 * a new offer and confirmation letter for the new intake.
 */
export const DEFER_RESTART: StatusKey = stageEntry(STAGES.indexOf('Submitted to University'));
/** Submitted to the university and still open: the only applications that can be deferred. */
export const canDefer = (a: Application) => isOpen(a) && stageOf(a) >= STATUS[DEFER_RESTART].stage;
const monthAt = (m: string) => {
  const t = new Date(`1 ${m}`).getTime();
  return Number.isNaN(t) ? 0 : t;
};
/** The course's intakes after the application's own (ones the university has marked closed left out). */
export const deferIntakes = (a: Application) => courseOf(a).intakes.filter((i) => i.status !== 'closed' && monthAt(i.month) > monthAt(a.intake));
/**
 * Jovial, 3 Dec: why Defer can't be used yet, or none. With no later intake on the course, Defer stays disabled: the
 * Institution Team adds the intake first.
 */
export const deferBlock = (a: Application): string | null => (deferIntakes(a).length ? null : `No intake after ${a.intake} yet. The Institution Team adds it first.`);
/**
 * Defer: the application as it closes, and its copy for the new intake. The copy keeps the student, course, RP,
 * documents and key details (the fees, without the old intake's dates); the offer, its conditions,
 * the university reference and Finance's commission record start again with the university's new offer.
 */
export function deferApplication(a: Application, p: { id: string; intake: string; reason: string; by: string; at: number }): [Application, Application] {
  const why = p.reason ? `: ${p.reason}` : '';
  const old: Application = {
    ...a,
    status: 'closed',
    since: p.at,
    moves: movedTo(a, 'closed', p.at),
    needs: [],
    deferredTo: p.id,
    end: { kind: DEFER_KIND, reason: p.reason, stage: stageOf(a), at: p.at, intake: p.intake },
    history: [...a.history, { at: p.at, who: 'gsp', text: `Deferred to the ${p.intake} intake as ${p.id}${why}`, by: p.by }],
  };
  const copy: Application = {
    ...a,
    id: p.id,
    intake: p.intake,
    status: DEFER_RESTART,
    created: p.at,
    since: p.at,
    moves: [{ s: DEFER_RESTART, at: p.at }],
    needs: [],
    conds: undefined,
    offer: undefined,
    uniRef: undefined,
    noRef: undefined,
    commission: undefined,
    end: undefined,
    chased: undefined,
    unread: 0,
    // the old intake's dates go; Admissions fills in the new intake's (the fee gate asks before enrolment)
    fees: a.fees ? { ...a.fees, start: '', census: [], confirmed: [], paid: [] } : undefined,
    deferredFrom: a.id,
    deferredTo: undefined,
    chat: [],
    history: [{ at: p.at, who: 'gsp', text: `Started for the ${p.intake} intake, deferred from ${a.id} (${a.intake} intake)${why}`, by: p.by }],
  };
  return [old, copy];
}

/** The GSP admissions contact for a destination. The role doesn't name the destinations they cover. */
export function gspContact(d: Destination) {
  return d === 'UK' || d === 'Ireland'
    ? { name: 'Rahul Verma', role: 'GSP admissions', phone: '+91 80 4718 2264', email: 'rahul.verma@gsp.upgrad.com', first: 'Rahul' }
    : { name: 'Meera Pillai', role: 'GSP admissions', phone: '+91 80 4718 2210', email: 'meera.pillai@gsp.upgrad.com', first: 'Meera' };
}

const usualOf = (k: StatusKey, c: Course) => (k === 'lodged' ? c.offerDays : STATUS[k].usual);

/** How long the application has been at this status, and how long it usually takes there. */
export function clock(a: Application) {
  const days = Math.floor((Date.now() - a.since) / DAY);
  const usual = usualOf(a.status, courseOf(a));
  const late = usual !== undefined && usual > 0 && days > usual;
  return { days, usual, late };
}

/**
 * A student's primary application (Nesil, 6 Nov): the one GSP · Admin or GSP · Admissions marked, else their first
 * (the earliest added). A student with one application has it as primary; every other one is additional.
 */
export function primaryOf(list: Pick<Application, 'id' | 'studentId' | 'created' | 'deferredTo'>[], studentId: string, chosen?: string): string | undefined {
  const mine = list.filter((a) => a.studentId === studentId);
  // Q10 (2 Dec): a deferred application's place passes to its copy, down the chain
  const follow = (id: string | undefined) => {
    for (let i = 0; id && i < 10; i++) {
      const to = mine.find((a) => a.id === id)?.deferredTo;
      if (!to || !mine.some((a) => a.id === to)) break;
      id = to;
    }
    return id;
  };
  if (chosen && mine.some((a) => a.id === chosen)) return follow(chosen);
  return follow(mine.reduce<(typeof mine)[number] | undefined>((p, a) => (!p || a.created < p.created ? a : p), undefined)?.id);
}
/**
 * An application's rank for its student (Nesil, 6 Nov). Jovial, 3 Dec (from Nesil's 23 Nov work): the others read
 * **Additional**, not Secondary. Every screen, CSV and test reads the words from here.
 */
export type Rank = 'primary' | 'additional';
export const RANKS: Record<Rank, { label: string; hint: string }> = {
  primary: { label: 'Primary', hint: 'The student’s primary application' },
  additional: { label: 'Additional', hint: 'One of the student’s other applications' },
};
export const rankOf = (list: Application[], a: Application, chosen?: string): Rank => (primaryOf(list, a.studentId, chosen) === a.id ? 'primary' : 'additional');
export const rankLabel = (r: Rank) => RANKS[r].label;

/**
 * Key details' tabs (Jovial, 3 Dec, from Nesil's 23 Nov work): **Course details** and **Additional details** in every
 * role; **Contract details** (`gsp`), the fee and dates the IP contract and commission are worked out from, in GSP's
 * roles only: the RP's application page never has it.
 */
export type KeyTab = 'course' | 'more' | 'contract';
/** `tab`: the one-word name on Key details' tab row (UI review A6, 8 Dec); `label` stays the name in sentences and links. */
export const KEY_TABS: { key: KeyTab; label: string; tab: string; gsp?: boolean }[] = [
  // Jovial, 21 Dec (R755, R360): the tabs read the full labels
  { key: 'course', label: 'Course details', tab: 'Course details' },
  { key: 'more', label: 'Additional details', tab: 'Additional details' },
  { key: 'contract', label: 'Contract details', tab: 'Contract details', gsp: true },
];
export const keyTabLabel = (k: KeyTab) => KEY_TABS.find((t) => t.key === k)!.label;

/**
 * New chat messages for GSP (Jovial, 3 Dec, from Nesil's 23 Nov work): the RP's messages after GSP's last message or
 * GSP's last visit to the chat (`gspSeen`), whichever is later. Worked out from the chat itself, never stored.
 */
export function gspUnread(a: Pick<Application, 'chat' | 'gspSeen'>): number {
  const lastGsp = a.chat.reduce((m, x) => (x.from === 'gsp' ? Math.max(m, x.at) : m), 0);
  const since = Math.max(lastGsp, a.gspSeen ?? 0);
  return a.chat.filter((x) => x.from === 'you' && x.at > since).length;
}

/**
 * New chat messages for the agency (Q-C6, Jovial 21 Dec): GSP's messages after the agency's last message, worked out from
 * the chat itself, as GSP's are (`gspUnread`). The sample applications start with this count; after that, GSP's new
 * messages add to it and opening the chat clears it.
 */
export function rpUnread(a: Pick<Application, 'chat'>): number {
  const lastRp = a.chat.reduce((m, x) => (x.from === 'you' ? Math.max(m, x.at) : m), 0);
  return a.chat.filter((x) => x.from === 'gsp' && x.at > lastRp).length;
}

/** The sentence the student's record uses for an application. */
export function studentApps(list: Application[], studentId: string): StudentApp[] {
  return list
    .filter((a) => a.studentId === studentId)
    .map((a) => {
      const c = courseOf(a);
      const o = ownerOf(a);
      return { id: a.id, course: c.name, uni: c.uni.name, intake: a.intake, owner: o, status: openRequests(a).length ? `GSP asked for ${openRequests(a)[0].title.toLowerCase()}` : statusText(a) };
    });
}

/* ---------- documents ---------- */

/** Profile document keys for the course's own documents: these are kept on the student for next time. */
const PROFILE_KEY: [RegExp, string][] = [
  [/^Statement of purpose/, 'sop'],
  [/^CV/, 'cv'],
  [/^Two references|^Letters of recommendation/, 'lor'],
  [/^Work experience/, 'work'],
];
export const profileKeyFor = (name: string) => PROFILE_KEY.find(([re]) => re.test(name))?.[1];
/** Documents kept on the student's profile, so every application can use them (and a decision on one counts for all). */
export const keptOnProfile = (key: string) => /^(passport|edu-|test-|sop$|cv$|lor$|work$)/.test(key);

/** A document an application asks for, decided when it's added. */
export type AppDoc = {
  key: string;
  name: string;
  /** What it is, in a line. */
  what: string;
  need: 'required' | 'optional';
  /** A marksheet, and the level of education it's for. */
  level?: EduLevel;
};

const PG_LEVELS: string[] = ['Postgraduate', 'Doctorate'];
export const isPgCourse = (c: Pick<Course, 'level'>) => PG_LEVELS.includes(c.level);
const MARKS: Record<EduLevel, [string, string]> = {
  g10: ['10th marksheet', 'Class 10 board exam marksheet'],
  g12: ['12th marksheet', 'Class 12 board exam marksheet'],
  ug: ['UG marksheet', 'Undergraduate marksheets, every semester, and the degree certificate'],
  pg: ['PG marksheet', 'Postgraduate marksheets, every semester, and the degree certificate'],
};
const markDoc = (l: EduLevel, need: AppDoc['need']): AppDoc => ({ key: eduDocKey(l), name: MARKS[l][0], what: MARKS[l][1], need, level: l });

/** How a document rule's document reads on an application, where it's kept on the student too (the same key). */
const RULE_DOC: [RegExp, (need: AppDoc['need']) => AppDoc][] = [
  [/^Passport/i, (need) => ({ key: 'passport', name: 'Passport', what: 'The photo page and the address page', need })],
  [/class 10|10th/i, (need) => markDoc('g10', need)],
  [/class 12|12th/i, (need) => markDoc('g12', need)],
  [/^UG |^Undergraduate degree/i, (need) => markDoc('ug', need)],
  [/^PG |^Postgraduate degree/i, (need) => markDoc('pg', need)],
  [/^SOP|^Statement of purpose/i, (need) => ({ key: 'sop', name: 'Statement of purpose', what: 'Why this course and this university, written for this application', need })],
  [/^LOR|^Letters of recommendation/i, (need) => ({ key: 'lor', name: 'Letters of recommendation', what: 'From teachers or employers, signed and dated', need })],
];

/**
 * The documents an application asks for, decided when it's added (Jovial, 18 Nov): Admin › Application configuration's
 * document rules at the Application initiated stage, uploaded by the RP, whose program levels, study areas, university countries and
 * student's current countries all match this application. Mandatory ones are required; Optional ones optional.
 * Nobody sets documents on a course; what's needed later GSP asks for when it's needed.
 */
export function docsFor(s: Student, c: Course): AppDoc[] {
  const at = { level: c.level, area: c.area, uni: c.uni.country, now: s.country };
  return currentDocRules()
    .filter((r) => r.stage === STAGES[0] && r.by === 'RP' && docRuleApplies(r, at))
    .map((r) => {
      const need: AppDoc['need'] = r.setting === 'Mandatory' ? 'required' : 'optional';
      const known = RULE_DOC.find(([re]) => re.test(r.doc));
      return known ? known[1](need) : { key: profileKeyFor(r.doc) ?? r.doc.toLowerCase().replace(/[^a-z]+/g, '-'), name: r.doc, what: whenText(r) === 'Always' ? 'Asked for on every application' : `Asked for when: ${whenText(r)}`, need };
    });
}


/** What an application asks for: what was set when it was added (the course's, read for the student, for older ones). */
export const asksOf = (a: Application, s: Student) => a.asks ?? docsFor(s, courseOf(a));

/** One of the application's documents, and where it is: uploaded to this application (the latest), on the student's profile, or nowhere yet. */
export type DocLine = AppDoc & { from?: 'profile' | 'application'; file?: string; status?: DocStatus; via?: AppFile['via'] };
export function docLines(a: Application, s: Student): DocLine[] {
  return asksOf(a, s).map((d) => {
    const own = a.files.filter((f) => f.name === d.name).sort((x, y) => y.at - x.at)[0];
    const prof = s.docs[d.key];
    return { ...d, from: own ? 'application' : prof ? 'profile' : undefined, file: own?.file ?? prof?.file, status: own?.status ?? prof?.status, via: own?.via };
  });
}

/* ---------- GSP Assist: eligibility ---------- */

export type Verdict = 'Eligible' | 'Eligible with conditions' | 'Not eligible' | 'Add details to check';
export type Reason = { ok: 'yes' | 'warn' | 'no' | 'add'; title: string; text: string };

/** Checks a student against a course intake, with the reason for each part of the verdict. */
export function checkFit(s: Student, c: Course, intake: string): { verdict: Verdict; reasons: Reason[] } {
  const reasons: Reason[] = [];
  const uni = c.uni.name;
  const so = (ok: boolean) => `so ${s.first} ${ok ? 'is eligible' : 'isn’t eligible'}`;
  // where the student lives: the country says it (a state only where a university turns that state down)
  // 3 Dec (from Nesil's 23 Nov): a block can be a city, and only for some levels, areas or dates
  // 4 Dec (R462): the same sentence Course search gives (a city block names the city, its levels and dates)
  const why = blockReason(c, s.country, s.state, s.city);
  if (why) reasons.push({ ok: 'no', title: 'Where they live', text: `${why} ${s.first} isn’t eligible.` });
  else reasons.push({ ok: 'yes', title: 'Where they live', text: `${uni} takes students from ${s.country}.` });
  // academics: what the university asks for against what the student has, or the profile to complete first
  const top = s.edu[s.highest];
  const pct = top ? pctOf(top) : null;
  if (pct === null) reasons.push({ ok: 'add', title: 'Academics', text: `Complete the academic details on ${s.first}’s profile to check eligibility.` });
  else reasons.push({ ok: pct >= c.academic ? 'yes' : 'no', title: 'Academics', text: `${uni} asks for ${c.academic}% and ${s.first} has ${pct}%, ${so(pct >= c.academic)}.` });
  // English: the same, from the test on the profile
  const ielts = s.tests.find((t) => t.type === 'IELTS' && t.overall);
  const pte = s.tests.find((t) => t.type === 'PTE' && t.overall);
  if (ielts || pte) {
    const t = (ielts ?? pte)!;
    const [need, band] = t.type === 'IELTS' ? c.ielts : c.pte;
    const parts = Object.values(t.parts).map(Number).filter((n) => !Number.isNaN(n));
    const low = parts.length ? Math.min(...parts) : Number(t.overall);
    const fmt = (n: number) => (t.type === 'IELTS' ? n.toFixed(1) : String(n));
    const meets = Number(t.overall) >= need && low >= band;
    const said = `${uni} asks for ${t.type} ${fmt(need)} (no band below ${fmt(band)}) and ${s.first} has ${t.type} ${fmt(Number(t.overall))} (lowest band ${fmt(low)})`;
    if (meets) reasons.push({ ok: 'yes', title: 'English', text: `${said}, ${so(true)}.` });
    else if (c.englishFlex) reasons.push({ ok: 'warn', title: 'English', text: `${said}, so ${s.first} isn’t eligible yet: the university can offer on condition of a pre-sessional English course.` });
    else reasons.push({ ok: 'no', title: 'English', text: `${said}, ${so(false)}.` });
  } else reasons.push({ ok: 'add', title: 'English', text: `Complete the English test details on ${s.first}’s profile to check eligibility.` });
  // intake
  const i = c.intakes.find((x) => x.month === intake);
  if (i) {
    const st = intakeState(i);
    const d = daysTo(i.deadline);
    if (st === 'closed') reasons.push({ ok: 'no', title: 'Intake', text: `${intake} closed on ${shortDate(new Date(i.deadline))}.` });
    else if (st === 'likely') reasons.push({ ok: 'warn', title: 'Intake', text: `${intake} usually opens; the university hasn’t confirmed it yet.` });
    else reasons.push({ ok: d <= 21 ? 'warn' : 'yes', title: 'Intake', text: `${intake} is open, closes ${shortDate(new Date(i.deadline))}${d <= 45 ? `: ${d} ${d === 1 ? 'day' : 'days'} left` : ''}.` });
  }
  const verdict: Verdict = reasons.some((r) => r.ok === 'no') ? 'Not eligible' : reasons.some((r) => r.ok === 'add') ? 'Add details to check' : reasons.some((r) => r.ok === 'warn') ? 'Eligible with conditions' : 'Eligible';
  return { verdict, reasons };
}

/** Courses close to the one picked that the student can apply to: same subject and destination first. */
export function nearMisses(s: Student, c: Course, n = 3) {
  return COURSES.filter((x) => x.id !== c.id && x.uni.country === c.uni.country && x.level === c.level && x.intakes.some((i) => intakeState(i) === 'open'))
    .map((x) => {
      const intake = x.intakes.find((i) => intakeState(i) === 'open')!.month;
      return { c: x, intake, fit: checkFit(s, x, intake) };
    })
    .filter((m) => m.fit.verdict === 'Eligible' || m.fit.verdict === 'Eligible with conditions')
    .sort((a, b) => Number(b.c.area === c.area) - Number(a.c.area === c.area) || Number(a.fit.verdict !== 'Eligible') - Number(b.fit.verdict !== 'Eligible') || a.c.offerDays - b.c.offerDays)
    .slice(0, n);
}


/* ---------- GSP Assist: reading a document before GSP sees it ---------- */

const KINDS: [RegExp, string][] = [
  [/ielts|trf|pte|toefl|duolingo|det\b|english|score[-_ ]report/i, 'an English test score report'],
  [/proposal/i, 'a research proposal'],
  [/passport/i, 'a passport'],
  [/bank|statement[-_ ]?\d|statements/i, 'a bank statement'],
  [/transcript|marks|marksheet|degree|semester|grade|consolidated/i, 'an academic transcript'],
  [/offer/i, 'an offer letter'],
  // a payment's receipt before the visa's: "deposit_receipt" is a payment
  [/deposit|payment|paid|tuition/i, 'a payment receipt'],
  [/immi|lodg|\btrn\b|visa/i, 'a visa lodgement receipt'],
  [/\bcv\b|_cv|cv_|resume/i, 'a CV'],
  [/sop|statement[-_ ]of[-_ ]purpose/i, 'a statement of purpose'],
  [/experience|relieving|employment/i, 'a work experience letter'],
  [/gap/i, 'a gap explanation letter'],
  [/reference|recommendation|\blor\b/i, 'a reference letter'],
  [/portfolio/i, 'a portfolio'],
];
/** What kind of document a name or a request is about. */
export const kindOf = (text: string) => KINDS.find(([re]) => re.test(text))?.[1];

/**
 * What GSP Assist makes of a file before it goes to GSP: the kind of document, whether it's the one asked
 * for, and the details it read. In this prototype the file name stands in for the page.
 */
export function readFile(file: string, want: string, s: Student): { ok: boolean; note: string } {
  const wanted = kindOf(want);
  const got = kindOf(file);
  if (/blur|dark|photo_?\d|whatsapp/i.test(file)) return { ok: false, note: 'Part of the page is too blurred to read. A scan or a sharp photo of the whole page works best.' };
  if (wanted && got && wanted !== got) return { ok: false, note: `This looks like ${got}, not ${wanted}. Check you picked the right file.` };
  const name = fullName(s);
  if (wanted === 'a bank statement') return { ok: true, note: `Bank statement, State Bank of India: 6 months, May to October 2026. Name matches ${name}.` };
  if (wanted === 'an academic transcript') return { ok: true, note: `Transcript, all semesters, with the final result. Name matches ${name}.` };
  if (wanted === 'a visa lodgement receipt') return { ok: true, note: `Visa lodgement receipt, lodged ${shortDate(new Date())}. Name and passport number match.` };
  if (wanted === 'a payment receipt') return { ok: true, note: `Payment receipt to the university. Name matches ${name}.` };
  if (wanted === 'a statement of purpose') return { ok: true, note: `Statement of purpose, 2 pages, about the course and ${s.first}’s plans. Name matches.` };
  if (wanted === 'a gap explanation letter') return { ok: true, note: `Signed letter covering the years since ${s.first}’s last qualification.` };
  if (wanted === 'a work experience letter') return { ok: true, note: `Letter on company letterhead, with dates and role. Name matches ${name}.` };
  return { ok: true, note: `Readable, and the name matches ${name}.` };
}

/** Which marksheet a file looks like, from its name (the page itself, in the real product). */
const MARK_LEVEL: [RegExp, EduLevel][] = [
  [/12|twelfth|xii|hsc|puc|plus[-_ ]?two|intermediate/i, 'g12'],
  [/10|tenth|\bx\b|ssc|sslc|matric/i, 'g10'],
  [/\bpg\b|_pg|pg_|m\.?tech|m\.?sc|\bma\b|mba|master|post[-_ ]?grad/i, 'pg'],
  [/ug|b\.?com|bca|b\.?tech|b\.?sc|\bba\b|b\.?e\b|bachelor|degree|semester|graduat|consolidated/i, 'ug'],
];
/**
 * What GSP Assist makes of a document uploaded for an application: not clear, not the document asked for (a
 * marksheet for another level, or another kind of document), another student's name, or uploaded successfully.
 * The file name stands in for the page in this prototype.
 */
export type DocIssue = 'unclear' | 'wrong' | 'name';
/** A document's name inside a sentence: "the statement of purpose", "the CV", "the English test score report". */
export const named = (n: string) => (/^(English|IELTS|PTE|TOEFL|Duolingo)\b/.test(n) ? n : n.replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase()));
export function readDoc(file: string, d: Pick<AppDoc, 'name' | 'level'>, s: Student): { ok: boolean; note: string; issue?: DocIssue } {
  if (/blur|dark|unclear|photo_?\d|whatsapp/i.test(file)) return { ok: false, issue: 'unclear', note: 'The attached document is not clear.' };
  if (d.level) {
    const got = MARK_LEVEL.find(([re]) => re.test(file))?.[1];
    if (got && got !== d.level) return { ok: false, issue: 'wrong', note: `The document uploaded is not the ${d.name}.` };
  } else {
    const wanted = kindOf(d.name);
    const got = kindOf(file);
    if (wanted && got && wanted !== got) return { ok: false, issue: 'wrong', note: `The document uploaded is not the ${named(d.name)}.` };
  }
  if (otherPerson(file, s)) return { ok: false, issue: 'name', note: 'The student name in the document is mismatched.' };
  return { ok: true, note: 'Uploaded successfully.' };
}

/** First names GSP Assist recognises in a file name, to tell one person's document from another's (sample). */
const NAMES = new Set(
  'aarav aditya ajay akash ali aman amit ananya anjali ankit arjun arun asha ayesha deepak dev divya fatima gaurav harsh irfan isha karthik kavya kiran kunal lakshmi manish meera mohit neha nikhil nisha omar pooja priya rahul raj rakesh ravi rekha riya rohan rohit sachin sahil sanjay sara shreya sneha sunita suresh swati tanvi varun vijay vikram vivek yash zara'.split(' '),
);
/** A name in the file that isn't the student's: the 10th marksheet of "rohit" uploaded for Irfan. */
function otherPerson(file: string, s: Student) {
  const mine = `${s.first} ${s.last}`.toLowerCase().split(/[^a-z]+/);
  return file
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/, '')
    .split(/[^a-z]+/)
    .find((t) => NAMES.has(t) && !mine.includes(t));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Courses start around the fourth week of the intake month. */
export function intakeStart(intake: string) {
  const [m, y] = intake.split(' ');
  return new Date(Number(y), MONTHS.indexOf(m), 22).getTime();
}


/** What the agency earns on the application, once the student enrols and the census date passes. */
export const earnFor = (a: Application, country?: string) => {
  // 3 Dec: at the fees of the student's region, where the course has them
  const c = pricedFor(courseOf(a), country);
  return { amount: earnOf(c) ?? 0, currency: c.currency, text: earnText(c) ?? '—' };
};

/* ---------- moving an application on ---------- */

/** The one move that happens on its own: the agency sends the documents and the application goes to GSP's quality check. GSP's team moves every other. */
export const NEXT_AFTER_YOU: Partial<Record<StatusKey, StatusKey>> = { docs: 'checking' };

/** What the agency has to do at a status it arrives at: documents (which GSP asks for in the chat) or something to confirm. */
export function needsAt(k: StatusKey, a: Application): Need[] {
  const c = courseOf(a);
  if (k === 'deposit')
    return [{ id: 'payment-proof', title: 'Payment proof', why: `Pay ${money(a.offer?.deposit ?? c.deposit, c.currency)} (tuition or deposit) to ${c.uni.name}, then upload the receipt.` }];
  // the visa lodgement proof comes in at Visa decision pending (2 Dec): the RP's to upload, unless GSP lodges it
  if (k === 'visasub' && a.visaBy !== 'gsp') return [{ id: 'visa', title: 'Visa lodgement proof', why: `Lodge the ${VISA_NAME[c.uni.country]}, then upload the lodgement receipt here.` }];
  return [];
}

/**
 * Documents GSP asks the agency for, in the chat (22 Dec: one request, one or more documents): a need to upload for
 * each (it goes to GSP as soon as it's in), and one message that lists them all, with GSP's note above.
 */
export function askDocs(x: Application, ns: Omit<Need, 'request'>[], by: string, at: number, text = '', line = 'Asked the RP for the'): Application {
  const said = andList(ns.map((n) => named(n.title)));
  return {
    ...x,
    needs: [...x.needs, ...ns.map((n) => ({ ...n, request: { by, at } }))],
    chat: [...x.chat, { id: `m${at}-${ns[0].id}`, at, from: 'gsp', name: by, text, docs: ns.map((n) => ({ need: n.id, name: n.title })) }],
    unread: (x.unread ?? 0) + 1,
    history: [...x.history, { at, who: 'gsp', text: `${line} ${said}`, by }],
  };
}
/** One document GSP asks for (a status's own document): a request of one. */
export const askRp = (x: Application, n: Omit<Need, 'request'>, by: string, at: number): Application => askDocs(x, [n], by, at, '', 'Asked for the');

/** "a", "a and b", "a, b and c". */
export const andList = (l: string[]) => (l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);

/**
 * Where one document of a request stands: with the RP; uploaded and being read; with GSP to review; verified; or no
 * longer needed (the application moved on). From the application's needs and files, never stored.
 */
export type DocAskState = 'rp' | 'reading' | 'review' | 'verified' | 'gone';
export function docAskState(a: Application, d: DocAsk): { state: DocAskState; need?: Need; file?: AppFile } {
  const need = a.needs.find((n) => n.id === d.need);
  if (need) return { state: need.file ? 'reading' : 'rp', need };
  const file = a.files.find((f) => f.req === d.need);
  if (!file) return { state: 'gone' };
  return { state: file.status === 'verified' ? 'verified' : 'review', file };
}
/** A request is done when none of its documents is still with the RP. */
export const docsDone = (a: Application, docs: DocAsk[]) => docs.every((d) => !a.needs.some((n) => n.id === d.need));

/**
 * Arriving at a status: the old status's needs are done, and so are GSP's requests made for it (GSP's other
 * requests stay until they're answered). What the new one needs from the agency is added: a document needed now
 * is asked for by GSP in the chat, from `by` (the GSP contact, or the person in GSP's team who moved it); paying
 * the deposit is the agency's to confirm.
 */
export function arriveAt(x: Application, k: StatusKey, at: number, by = gspContact(destOf(x)).name): Application {
  const kept = { ...x, needs: x.needs.filter((n) => n.request && (!n.step || n.step === k)) };
  return needsAt(k, x).reduce<Application>((y, n) => (n.action ? { ...y, needs: [...y.needs, n] } : askRp(y, { ...n, step: k }, by, at)), kept);
}

export type Upload = { key: string; name: string; file: string };

/** A new application: it goes straight to GSP when every required document is in, or waits for them. */
export function newApplication(p: {
  id: string;
  s: Student;
  c: Course;
  intake: string;
  me: string;
  uploads?: Upload[];
  /** The documents it asks for, as Add an application showed them; the course's, read for the student, otherwise. */
  asks?: AppDoc[];
}): Application {
  const now = Date.now();
  const uploads = p.uploads ?? [];
  const asks = p.asks ?? docsFor(p.s, p.c);
  const sent = (key: string) => uploads.some((u) => u.key === key);
  // a required document that's neither on the profile nor uploaded stays on the application's to-do list, to upload
  // (only documents: details missing from the profile are for the profile, as the eligibility check says)
  const needs: Need[] = asks
    .filter((d) => d.need === 'required' && !p.s.docs[d.key] && !sent(d.key))
    .map((d) => ({
      id: d.key,
      title: d.name,
      why: d.key === 'english' ? `${p.c.name} needs one before GSP can submit.` : keptOnProfile(d.key) ? `${p.c.uni.name} asks for it. It’s saved to the profile too, for the next application.` : `${p.c.uni.name} asks for it with the application.`,
    }));
  const status: StatusKey = needs.length ? 'docs' : 'checking';
  // every document of the application is verified by GSP for it, those taken from the profile too (Nesil, 28 Oct)
  const fresh = status === 'checking' ? 'checking' : 'uploaded';
  const reused = asks.filter((d) => p.s.docs[d.key] && !sent(d.key));
  const files: AppFile[] = [
    ...reused.map((d): AppFile => ({ name: d.name, file: p.s.docs[d.key].file, from: 'you', at: now, status: fresh, via: 'profile' })),
    ...uploads.map((u): AppFile => ({ name: u.name, file: u.file, from: 'you', at: now, status: fresh })),
  ];
  return {
    id: p.id,
    studentId: p.s.id,
    courseId: p.c.id,
    intake: p.intake,
    status,
    created: now,
    since: now,
    moves: movesOf({ created: now, status, since: now }),
    asks,
    needs,
    files,
    history: [
      { at: now, who: 'you', text: `Application started for ${fullName(p.s)}`, by: p.me },
      { at: now, who: 'ai', text: `GSP Assist took ${reused.length} ${reused.length === 1 ? 'document' : 'documents'} from ${p.s.first}’s profile${uploads.length ? ` and read ${uploads.length} new ${uploads.length === 1 ? 'one' : 'ones'}` : ''}, for GSP to verify` },
      ...(status === 'checking' ? [{ at: now, who: 'system' as const, text: 'Sent to GSP: checking documents' }] : []),
    ],
    chat: [],
  };
}

/* ---------- sample applications ---------- */

const m = (id: string, at: number, from: Msg['from'], name: string, text: string, more: Partial<Msg> = {}): Msg => ({ id, at, from, name, text, ...more });
const f = (name: string, file: string, from: AppFile['from'], at: number, status: AppFile['status'] = 'verified', via?: AppFile['via']): AppFile => ({ name, file, from, at, status, via });

/** The sample agency's applications, for its sample students: five need the agency, one is with GSP, three with universities, one closed, three enrolled (9 Nov). */
export function sampleApplications(): Application[] {
  const now = Date.now();
  const ago = (d: number, h = 0) => now - d * DAY - h * HOUR;
  const offerAt = ago(1, 3);
  const list: Application[] = [
    {
      id: 'GSP-24102',
      studentId: 'S-24811',
      courseId: 'deakin-5',
      intake: 'Feb 2027',
      status: 'conditions',
      created: ago(16),
      since: offerAt,
      uniRef: 'DKN-2611407',
      offer: {
        kind: 'conditional',
        file: 'Deakin_conditional_offer_Priya_Raman.pdf',
        at: offerAt,
        acceptBy: now + 19 * DAY,
        deposit: 9000,
        found: 'chat',
        conditions: [
          { id: 'c1', text: 'Final semester transcript, showing the degree is complete', doc: 'Final semester transcript', source: 'Offer letter, page 2, condition 1' },
          { id: 'c2', text: 'Bank statements for the last 6 months, showing at least AUD 67,510', doc: 'Bank statements (6 months)', source: 'Offer letter, page 2, condition 2' },
        ],
      },
      needs: [
        {
          id: 'conds',
          title: 'Offer conditions',
          why: 'Deakin’s conditional offer has 3 conditions. Answer them all, then send them to GSP.',
          source: 'Conditional offer letter, page 2',
          due: now + 19 * DAY,
          request: { by: 'Meera Pillai', at: offerAt + 60_000 },
          step: 'conditions',
          form: [
            { id: 'c1', kind: 'question', text: 'Will Priya accept the offer and start in February 2027?', source: 'Condition 1' },
            { id: 'c2', kind: 'question', text: 'Why has Priya chosen Deakin and this course over similar courses in India? (Genuine Student statement, 100 to 300 words)', source: 'Condition 2' },
            { id: 'c3', kind: 'question', text: 'Has Priya been refused a visa for any country before? If so, when and why?', source: 'Condition 3' },
          ],
        },
      ],
      files: [f('10th marksheet', 'priya_10th_marksheet.pdf', 'you', ago(16), 'verified'), f('Statement of purpose', 'priya_sop_deakin.pdf', 'you', ago(16)), f('CV', 'priya_raman_cv.pdf', 'you', ago(16)), f('Conditional offer letter', 'Deakin_conditional_offer_Priya_Raman.pdf', 'gsp', offerAt, 'verified', 'chat')],
      history: [
        { at: ago(16), who: 'you', text: 'Application started for Priya Raman', by: 'Karthik Nair' },
        { at: ago(16), who: 'ai', text: 'GSP Assist reused 4 documents from Priya’s profile and read 1 new one' },
        { at: ago(16, -1), who: 'gsp', text: 'GSP checked the documents: all clear', by: 'Meera Pillai' },
        { at: ago(15), who: 'gsp', text: 'Submitted to Deakin University. Reference DKN-2611407', by: 'Meera Pillai' },
        { at: offerAt, who: 'gsp', text: 'GSP uploaded the conditional offer letter, in the chat', by: 'Meera Pillai' },
        { at: offerAt, who: 'ai', text: `GSP Assist found the offer letter in the chat and read it: 2 conditions, accept by ${shortDate(new Date(now + 19 * DAY))}` },
        { at: offerAt + 60_000, who: 'gsp', text: 'Sent the offer’s 3 conditions to answer', by: 'Meera Pillai' },
      ],
      chat: [
        m('m1', ago(15), 'gsp', 'Meera Pillai', 'Submitted to Deakin today. Their reference is DKN-2611407. Offers for this course usually take about 6 days.'),
        m('m2', offerAt, 'gsp', 'Meera Pillai', 'Good news: Deakin has made Priya a conditional offer. The letter is attached.', { files: ['Deakin_conditional_offer_Priya_Raman.pdf'] }),
        m('m3', offerAt + 60_000, 'gsp', 'Meera Pillai', 'The offer has 3 conditions. Answer them in the form by the date and send it; I’ll pass them to Deakin.', { request: 'conds', requestName: 'Offer conditions' }),
        m('m4', ago(0, 0.3), 'you', 'Karthik Nair', 'Thanks Meera, Priya will answer the conditions today.'),
      ],
    },
    {
      id: 'GSP-24097',
      studentId: 'S-24811',
      courseId: 'uow-13',
      intake: 'Feb 2027',
      status: 'lodged',
      created: ago(14),
      since: ago(9, 2),
      uniRef: 'UOW-5508812',
      needs: [],
      files: [f('10th marksheet', 'priya_10th_marksheet.pdf', 'you', ago(14), 'verified'), f('Statement of purpose', 'priya_sop_wollongong.pdf', 'you', ago(14)), f('CV', 'priya_raman_cv.pdf', 'you', ago(14))],
      chased: ago(0, 4),
      history: [
        { at: ago(14), who: 'you', text: 'Application started for Priya Raman', by: 'Karthik Nair' },
        { at: ago(14), who: 'ai', text: 'GSP Assist reused 4 documents from Priya’s profile and read 1 new one' },
        { at: ago(13), who: 'gsp', text: 'GSP checked the documents: all clear', by: 'Meera Pillai' },
        { at: ago(9, 2), who: 'gsp', text: 'Submitted to University of Wollongong. Reference UOW-5508812', by: 'Meera Pillai' },
        { at: ago(0, 4), who: 'gsp', text: 'Reminded Wollongong about the decision', by: 'Meera Pillai' },
      ],
      chat: [m('m1', ago(0, 4), 'gsp', 'Meera Pillai', 'Wollongong is taking a little longer than usual this month. I reminded them today and will again on Wednesday.')],
    },
    {
      id: 'GSP-24055',
      studentId: 'S-24807',
      courseId: 'flinders-3',
      intake: 'Feb 2027',
      status: 'checking',
      created: ago(0, 1),
      since: ago(0, 0.6),
      needs: [
        {
          id: 'req-gap',
          title: 'Gap explanation document',
          why: 'Sneha finished her B.Com in 2022. Flinders asks for a short signed letter on what she has done since.',
          request: { by: 'Meera Pillai', at: ago(0, 0.3) },
          due: now + 3 * DAY,
        },
        // 3 Dec (R346, Nesil's 23 Nov example): a request whose document rule has a template; the request carries it
        {
          id: 'req-consent',
          title: 'Consent form',
          why: 'Flinders needs Sneha’s consent to check her records with her previous university. Download the template, have her fill it in and sign it, then upload it.',
          request: { by: 'Meera Pillai', at: ago(0, 0.3) },
          due: now + 5 * DAY,
          template: docTemplateFor('Consent form'),
        },
      ],
      files: [
        f('Passport', 'sneha_passport.jpg', 'you', ago(0, 1), 'checking', 'profile'),
        f('UG marksheet', 'sneha_bcom_marks.pdf', 'you', ago(0, 1), 'checking', 'profile'),
        f('PTE Academic score report', 'sneha_pte.pdf', 'you', ago(0, 1), 'checking', 'profile'),
        f('10th marksheet', 'sneha_sslc_marksheet.pdf', 'you', ago(0, 1), 'checking'),
        f('12th marksheet', 'sneha_hsc_marksheet.pdf', 'you', ago(0, 1), 'checking'),
        f('Statement of purpose', 'sneha_sop_flinders.pdf', 'you', ago(0, 1), 'checking'),
        f('CV', 'sneha_patil_cv.pdf', 'you', ago(0, 1), 'checking'),
      ],
      history: [
        { at: ago(0, 1), who: 'you', text: 'Application started for Sneha Patil', by: 'You' },
        { at: ago(0, 1), who: 'ai', text: 'GSP Assist reused 3 documents from Sneha’s profile and read 2 new ones' },
        { at: ago(0, 0.6), who: 'system', text: 'Sent to GSP: checking documents' },
        { at: ago(0, 0.3), who: 'gsp', text: 'Asked the RP for the gap explanation document and consent form', by: 'Meera Pillai' },
      ],
      chat: [
        // 22 Dec: one request, two documents
        m('m1', ago(0, 0.3), 'gsp', 'Meera Pillai', 'Before I submit to Flinders, could you upload these from Sneha? Everything else looks good.', { docs: [{ need: 'req-gap', name: 'Gap explanation document' }, { need: 'req-consent', name: 'Consent form' }] }),
      ],
    },
    {
      id: 'GSP-24061',
      studentId: 'S-24807',
      courseId: 'newcastle-3',
      intake: 'Feb 2027',
      status: 'reupload',
      created: ago(5),
      since: ago(1, 5),
      needs: [
        {
          id: 'edu-ug',
          title: 'Undergraduate transcript and degree certificate',
          why: 'GSP: pages 3 and 4 of the transcript are missing. Upload all 4 pages as one file.',
          source: 'GSP check, ' + shortDate(new Date(ago(1, 5))),
          request: { by: 'Meera Pillai', at: ago(1, 5) },
          step: 'reupload',
        },
      ],
      files: [f('10th marksheet', 'sneha_sslc_marksheet.pdf', 'you', ago(5), 'verified'), f('12th marksheet', 'sneha_hsc_marksheet.pdf', 'you', ago(5), 'verified'), f('Statement of purpose', 'sneha_sop_newcastle.pdf', 'you', ago(5)), f('CV', 'sneha_patil_cv.pdf', 'you', ago(5))],
      history: [
        { at: ago(5), who: 'you', text: 'Application started for Sneha Patil', by: 'You' },
        { at: ago(5), who: 'ai', text: 'GSP Assist reused 3 documents from Sneha’s profile and read 2 new ones' },
        { at: ago(1, 5), who: 'gsp', text: 'Sent back the undergraduate transcript: pages 3 and 4 missing', by: 'Meera Pillai' },
      ],
      chat: [m('m1', ago(1, 5), 'gsp', 'Meera Pillai', 'The transcript only has pages 1 and 2. Could you upload all four pages in one file? Everything else is fine.', { docs: [{ need: 'edu-ug', name: 'Undergraduate transcript and degree certificate' }] })],
    },
    {
      id: 'GSP-24063',
      studentId: 'S-24807',
      courseId: 'coventry-3',
      intake: 'Jan 2027',
      status: 'waitad',
      created: ago(31),
      since: ago(3, 2),
      uniRef: 'COV-1189034',
      needs: [],
      funds: 31800,
      files: [f('10th marksheet', 'sneha_sslc_marksheet.pdf', 'you', ago(31), 'verified'), f('12th marksheet', 'sneha_hsc_marksheet.pdf', 'you', ago(31), 'verified'), 
        f('Statement of purpose', 'sneha_sop_coventry.pdf', 'you', ago(31)),
        f('CV', 'sneha_patil_cv.pdf', 'you', ago(31)),
        f('Unconditional offer letter', 'Coventry_offer_Sneha_Patil.pdf', 'gsp', ago(22)),
        f('Deposit proof', 'sneha_coventry_deposit.pdf', 'you', ago(4)),
      ],
      history: [
        { at: ago(31), who: 'you', text: 'Application started for Sneha Patil', by: 'You' },
        { at: ago(30), who: 'gsp', text: 'Submitted to Coventry University. Reference COV-1189034', by: 'Rahul Verma' },
        { at: ago(27), who: 'gsp', text: 'Verified the financial documents: GBP 31,800', by: 'Rahul Verma' },
        { at: ago(22), who: 'gsp', text: 'GSP uploaded the unconditional offer letter', by: 'Rahul Verma' },
        { at: ago(4), who: 'you', text: 'Deposit proof uploaded: GBP 3,000', by: 'You' },
        { at: ago(3, 2), who: 'gsp', text: 'Deposit confirmed with Coventry', by: 'Rahul Verma' },
      ],
      chat: [m('m1', ago(3, 2), 'gsp', 'Rahul Verma', 'Coventry confirmed the deposit. The CAS usually follows within 5 working days.'), m('m2', ago(2, 3), 'you', 'Divya Shetty', 'Has Coventry said when the decision is due?')],
    },
    {
      id: 'GSP-23941',
      studentId: 'S-24796',
      courseId: 'coventry-60',
      intake: 'Jan 2027',
      status: 'lodged',
      created: ago(12),
      since: ago(4, 3),
      uniRef: 'COV-1201877',
      needs: [],
      files: [f('10th marksheet', 'rohan_10th_marksheet.pdf', 'you', ago(12), 'verified'), f('12th marksheet', 'rohan_12th_marksheet.pdf', 'you', ago(12), 'verified'), f('Statement of purpose', 'rohan_sop_coventry.pdf', 'you', ago(12)), f('CV', 'rohan_gupta_cv.pdf', 'you', ago(12))],
      history: [
        { at: ago(12), who: 'you', text: 'Application started for Rohan Gupta', by: 'Divya Shetty' },
        { at: ago(11), who: 'gsp', text: 'GSP checked the documents: all clear', by: 'Rahul Verma' },
        { at: ago(4, 3), who: 'gsp', text: 'Submitted to Coventry University. Reference COV-1201877', by: 'Rahul Verma' },
        { at: ago(4), who: 'uni', text: 'Coventry acknowledged the application, by email. Placed in the chat automatically' },
      ],
      chat: [m('m1', ago(4), 'uni', 'Coventry University Admissions', 'Thank you for your application to MSc Cyber Security (January 2027). Your reference is COV-1201877. We aim to make a decision within 10 working days.', { via: 'email' })],
    },
    {
      id: 'GSP-23944',
      studentId: 'S-24796',
      courseId: 'northumbria-55',
      intake: 'Jan 2027',
      status: 'checking',
      created: ago(0, 3),
      since: ago(0, 1),
      needs: [],
      files: [
        f('Passport', 'rohan_passport.pdf', 'you', ago(0, 3), 'checking', 'profile'),
        f('UG marksheet', 'rohan_bca.pdf', 'you', ago(0, 3), 'checking', 'profile'),
        f('IELTS Academic score report', 'rohan_trf.pdf', 'you', ago(0, 3), 'checking', 'profile'),
        f('10th marksheet', 'rohan_10th_marksheet.pdf', 'you', ago(0, 3), 'checking'),
        f('12th marksheet', 'rohan_12th_marksheet.pdf', 'you', ago(0, 3), 'checking'),
        f('Statement of purpose', 'rohan_sop_northumbria.pdf', 'you', ago(0, 3), 'uploaded'),
        f('CV', 'rohan_gupta_cv.pdf', 'you', ago(0, 3), 'uploaded'),
      ],
      history: [
        { at: ago(0, 3), who: 'you', text: 'Application started for Rohan Gupta', by: 'Divya Shetty' },
        { at: ago(0, 1), who: 'system', text: 'Sent to GSP: checking documents' },
      ],
      // Jovial, 3 Dec: the RP's message GSP hasn't read yet (the list's chat dot)
      chat: [m('m1', ago(0, 1), 'you', 'Divya Shetty', 'Rohan hopes to hear from Northumbria before the holidays. Could you check his documents first?')],
    },
    {
      id: 'GSP-23710',
      studentId: 'S-24781',
      courseId: 'rmit-10',
      intake: 'Feb 2027',
      status: 'visasub',
      created: ago(46),
      since: ago(2, 6),
      uniRef: 'RMIT-77120554',
      funds: 92400,
      needs: [{ id: 'visa', title: 'Visa lodgement proof', why: 'Lodge the student visa (subclass 500) in ImmiAccount, then upload the lodgement receipt here.', due: now + 12 * DAY, request: { by: 'Meera Pillai', at: ago(2, 5) }, step: 'visasub' }],
      files: [f('10th marksheet', 'fatima_10th_marksheet.pdf', 'you', ago(46), 'verified'), f('12th marksheet', 'fatima_12th_marksheet.pdf', 'you', ago(46), 'verified'), f('UG marksheet', 'fatima_btech_marksheets.pdf', 'you', ago(46), 'verified'), 
        f('Statement of purpose', 'fatima_sop_rmit.pdf', 'you', ago(46)),
        f('CV', 'fatima_sheikh_cv.pdf', 'you', ago(46)),
        f('Conditional offer letter', 'RMIT_conditional_offer_Fatima_Sheikh.pdf', 'gsp', ago(33)),
        f('Unconditional offer letter', 'RMIT_offer_Fatima_Sheikh.pdf', 'gsp', ago(20)),
        f('Deposit proof', 'fatima_rmit_deposit.pdf', 'you', ago(9)),
        f(CONFIRM_DOC, 'CoE_Fatima_Sheikh.pdf', 'gsp', ago(2, 6)),
      ],
      history: [
        { at: ago(46), who: 'you', text: 'Application started for Fatima Sheikh', by: 'Divya Shetty' },
        { at: ago(44), who: 'gsp', text: 'Submitted to RMIT University. Reference RMIT-77120554', by: 'Meera Pillai' },
        { at: ago(33), who: 'gsp', text: 'GSP uploaded the conditional offer letter', by: 'Meera Pillai' },
        { at: ago(27), who: 'gsp', text: 'Verified the financial documents: AUD 92,400', by: 'Meera Pillai' },
        { at: ago(20), who: 'gsp', text: 'GSP uploaded the unconditional offer letter', by: 'Meera Pillai' },
        { at: ago(9), who: 'you', text: 'Deposit proof uploaded: AUD 11,000', by: 'Divya Shetty' },
        { at: ago(2, 6), who: 'gsp', text: `GSP uploaded the ${CONFIRM_DOC}`, by: 'Meera Pillai' },
        { at: ago(2, 5), who: 'gsp', text: 'Visa decision pending', by: 'Meera Pillai' },
        { at: ago(2, 5), who: 'gsp', text: 'Asked for the visa lodgement proof', by: 'Meera Pillai' },
      ],
      chat: [m('m1', ago(2, 6), 'gsp', 'Meera Pillai', 'Fatima’s CoE is here (in Documents). She can lodge the visa now; lodging in the next 2 weeks keeps her well ahead of February. I can lodge it with you if you’d like.', { files: ['CoE_Fatima_Sheikh.pdf'] }),
        m('m2', ago(2, 5), 'gsp', 'Meera Pillai', '', { docs: [{ need: 'visa', name: 'Visa lodgement proof' }] }),
      ],
    },
    {
      id: 'GSP-23655',
      studentId: 'S-24781',
      courseId: 'deakin-14',
      intake: 'Feb 2027',
      status: 'closed',
      created: ago(58),
      since: ago(20),
      uniRef: 'DKN-2580031',
      needs: [],
      files: [f('10th marksheet', 'fatima_10th_marksheet.pdf', 'you', ago(58), 'verified'), f('12th marksheet', 'fatima_12th_marksheet.pdf', 'you', ago(58), 'verified'), f('UG marksheet', 'fatima_btech_marksheets.pdf', 'you', ago(58), 'verified'), f('Statement of purpose', 'fatima_sop_deakin.pdf', 'you', ago(58)), f('CV', 'fatima_sheikh_cv.pdf', 'you', ago(58))],
      end: { kind: 'Student withdrawn', reason: 'Chose another university', stage: 2, at: ago(20) },
      history: [
        { at: ago(58), who: 'you', text: 'Application started for Fatima Sheikh', by: 'Divya Shetty' },
        { at: ago(55), who: 'gsp', text: 'Submitted to Deakin University. Reference DKN-2580031', by: 'Meera Pillai' },
        { at: ago(20), who: 'you', text: 'Withdrawn: Fatima chose RMIT', by: 'Divya Shetty' },
      ],
      chat: [],
    },
    // 9 Nov (Jovial, Commissions): three students already studying; their commission is worked out from these
    ...(
      [
        // the fee, scholarship, start and census dates as Admissions entered them from each offer letter and the university's calendar
        ['GSP-23305', 'S-24702', 'Ananya Iyer', 'coventry-1', 'Sep 2025', '2025-04-02', '2025-09-29', 'COV-25118204', { tuition: 19500, scholarship: 2000, start: '2025-09-22', census: ['2025-10-17', '2026-03-27', '2026-10-16', '2027-03-26'], confirmed: [], paid: [] }],
        ['GSP-23318', 'S-24715', 'Rahul Menon', 'deakin-4', 'Feb 2026', '2025-10-06', '2026-03-02', 'DKN-2533017', { tuition: 33250, scholarship: 0, start: '2026-02-23', census: ['2026-03-20', '2026-08-07'], confirmed: [], paid: [], studentType: 'New' }],
        ['GSP-23402', 'S-24733', 'Kavya Reddy', 'flinders-1', 'Jul 2026', '2026-02-03', '2026-07-27', 'FLN-2647711', { tuition: 33750, scholarship: 6750, start: '2026-07-27', census: ['2026-08-21', '2027-03-12'], confirmed: [], paid: [], studentType: 'New' }],
        // Jovial, 13 Nov: between them, every Key details field a university's terms can ask Admissions for
        // CQUniversity: three campuses, Australian (student type), paid on fees paid each trimester, a 4-year course (years 2 to 4's fees)
        ['GSP-23660', 'S-24751', 'Priya Nair', 'cqu-2', 'Jul 2026', '2026-02-10', '2026-07-20', 'CQU-2671408', { tuition: 31000, scholarship: 3100, start: '2026-07-13', census: [], confirmed: [], paid: ['2026-07-03', '2026-10-30', '2027-03-05'], yearFees: [null, 32000, 33000, 34000], campus: 'Melbourne', studentType: 'New' }],
        // Waikato: two campuses, chargeable on 120 credit points (credit points a year), census per semester, a leave of absence
        ['GSP-23661', 'S-24752', 'Arjun Pillai', 'waikato-9', 'Jul 2026', '2026-02-18', '2026-07-24', 'WKT-2690144', { tuition: 42300, scholarship: 5000, start: '2026-07-13', census: ['2026-07-31', '2027-03-19', '2027-07-30', '2028-03-17'], confirmed: [], paid: [], yearFees: [null, 43500], campus: 'Tauranga', points: 120, leave: { from: '2027-03-01', to: '2027-06-30' } }],
        // Windsor: paid on each fee payment, up to CAD 30,000 (fee payments, date and amount)
        ['GSP-23662', 'S-24753', 'Sneha Kulkarni', 'windsor-9', 'May 2026', '2025-12-15', '2026-05-11', 'WIN-2614520', { tuition: 24000, scholarship: 0, start: '2026-05-04', census: [], confirmed: [], paid: ['2026-04-20', '2026-08-25', '2027-01-05'], yearFees: [null, 24800], feePayments: [{ date: '2026-04-20', amount: 12000 }, { date: '2026-08-25', amount: 12000 }, { date: '2027-01-05', amount: 12400 }] }],
        // Hertfordshire: earned on enrolment confirmed each semester (semester 1's is the day it became Student enrolled, so
        // Key details asks for semester 2's), a 2-year course
        ['GSP-23663', 'S-24754', 'Rohan Das', 'herts-1', 'Jan 2026', '2025-09-22', '2026-01-26', 'HER-2603377', { tuition: 16950, scholarship: 2000, start: '2026-01-19', census: [], confirmed: ['', '2026-06-01'], paid: [], yearFees: [null, 17500] }],
        // Federation: earned at the withdrawal deadline (start + 4 weeks, no date to add), two campuses, Australian
        ['GSP-23664', 'S-24755', 'Meghna Iyer', 'feduni-9', 'Feb 2026', '2025-11-03', '2026-02-27', 'FED-2618892', { tuition: 31200, scholarship: 6240, start: '2026-02-23', census: [], confirmed: [], paid: [], yearFees: [null, 32100], campus: 'Mt Helen', studentType: 'Transfer' }],
        // Lincoln: paid per trimester (Jovial, 16 Dec: no per unit; this sample used to be)
        ['GSP-23665', 'S-24756', 'Aditya Rao', 'lincoln-3', 'Feb 2026', '2025-11-17', '2026-02-27', 'LIN-2620413', { tuition: 35200, scholarship: 0, start: '2026-02-16', census: ['2026-03-13', '2026-07-31'], confirmed: [], paid: [], yearFees: [null, 36500] }],
      ] as const
    ).map(([id, studentId, name, courseId, intake, made, enrolled, uniRef, fees]): Application => {
      const t = (iso: string) => new Date(`${iso}T11:00`).getTime();
      const uni = courseOf({ courseId }).uni.name;
      return {
        id,
        studentId,
        courseId,
        intake,
        status: 'enrolled',
        created: t(made),
        since: t(enrolled),
        uniRef,
        // D7: who entered the fee, and when: the Admissions officer who moved it to Student enrolled
        // readonly seed rows copied into fresh arrays (the page edits them)
        fees: JSON.parse(JSON.stringify({ ...fees, feeBy: { by: 'Meera Pillai', at: t(enrolled) } })) as AppFees,
        needs: [],
        files: [f('Proof of enrolment', `${name.split(' ')[0].toLowerCase()}_enrolment_${uniRef}.pdf`, 'gsp', t(enrolled), 'verified')],
        history: [
          { at: t(made), who: 'you', text: `Application started for ${name}`, by: 'Karthik Nair' },
          { at: t(made) + 2 * DAY, who: 'gsp', text: `Submitted to ${uni}. Reference ${uniRef}`, by: 'Meera Pillai' },
          { at: t(enrolled), who: 'gsp', text: STATUS.enrolled.text, by: 'Meera Pillai' },
        ],
        // 2 Dec (seeded record): a university writing about commission in the application's chat (QA round 3, S8: in the chat, not by email)
        chat: id === 'GSP-23663' ? [m('m-u1', t('2026-11-24'), 'uni', 'University of Hertfordshire, International Partnerships', `Hello GSP team, our records show semester 2 commission for ${name} (${uniRef}) as pending your invoice. Could you check the amount against your records before you send it?`)] : [],
      };
    }),
    // Jovial, 13 Nov: waiting for enrolment confirmation, its Key details half filled: Student enrolled is blocked until
    // the scholarship and the course start date are added (commission is worked out from them)
    {
      id: 'GSP-23666',
      studentId: 'S-24757',
      courseId: 'rmit-1',
      intake: 'Jul 2026',
      status: 'enrolconf',
      created: new Date('2026-06-04T11:00').getTime(),
      since: new Date('2026-07-06T11:00').getTime(),
      uniRef: 'RMT-2655019',
      fees: { tuition: 36480, scholarship: null, start: '', census: [], confirmed: [], paid: [] },
      needs: [],
      files: [],
      history: [
        { at: new Date('2026-06-04T11:00').getTime(), who: 'you', text: 'Application started for Nisha Varma', by: 'Karthik Nair' },
        { at: new Date('2026-06-06T11:00').getTime(), who: 'gsp', text: 'Submitted to RMIT University. Reference RMT-2655019', by: 'Meera Pillai' },
        { at: new Date('2026-07-06T11:00').getTime(), who: 'gsp', text: 'Waiting for the university to confirm enrolment', by: 'Meera Pillai' },
      ],
      chat: [],
    },
  ];
  // Q-C6 (21 Dec): the agency's unread count is worked out from each chat, never written in
  return seedTriggered(list.map((a) => ({ ...a, unread: rpUnread(a) })));
}

/**
 * Jovial with engineering, 21 Dec (R840): commission lines are made once, by Finance. The seeded applications that
 * had lines under the old rule (past the status Settings forecasts from with the tuition fee in, or Student enrolled,
 * or closed after it) count as triggered on the day they reached their status, so their lines and IDs stay as they
 * were. Those exactly at that status stay untriggered: Finance's task and the Trigger button show on them.
 */
export function seedTriggered(apps: Application[]): Application[] {
  const from = sampleSettings().forecastFrom as StatusKey;
  const i = STATUS_ORDER.indexOf(from);
  return apps.map((a) => {
    if (a.linesBy) return a;
    const fee = a.fees?.tuition != null;
    const past = a.status !== 'closed' && STATUS_ORDER.indexOf(a.status) > i && fee;
    const ended = a.status === 'closed' && (a.end?.stage ?? 0) >= STATUS[from].stage && fee;
    return a.status === 'enrolled' || past || ended ? { ...a, linesBy: { by: SEED_TRIGGER_BY, at: a.since } } : a;
  });
}

/** The next application ID. */
export const nextId = (list: Application[]) => `GSP-${Math.max(24102, ...list.map((a) => Number(a.id.replace(/\D/g, '')) || 0)) + 1}`;
