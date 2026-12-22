/**
 * The commission engine (Jovial, 9 Nov): pure functions that work out, from the records Commissions keeps (agreements,
 * RP records, notices, university terms), the enrolled applications (with the fee and dates their Admissions officer
 * filled in), what people did (invoices, payments, requests, RP invoices, overrides) and today's date, every
 * application's two commission items and their transactions, with amounts, due dates and statuses. The pages call
 * `compute` and show what it gives; `settle` keeps what must be kept (each line's ID, and lines once acted on).
 *
 * University → GSP: one Course commission transaction per study period the university pays on, plus any additional
 * commission and bonus in the university's terms, earned on the trigger date the application holds. GSP → RP: a
 * matching transaction for each course and additional commission line, at the agreement's share (the higher of a
 * notice's and the agreement's), Bonus lines from the RP's own agreement and notices (never a share of a university's
 * bonus to GSP), and retrospective band top-ups as their own lines. Amounts stay in the university's currency.
 *
 * Lines that were invoiced, requested or paid never change (9 Nov): later differences become Adjustment lines.
 */
import type { PromoCombine, Agreement, AgreementTerms, Band, CommState, CreditNote, Destination, Enrolment, Exc, ExceptionType, Frozen, FxSnap, Level, MpTerms, MpTermsBody, Notice, Override, RpInvoice, RpStatus, RpView, ShortPay, Side, Step, TermsBody, TxStatus, TxType, UniCountedPer, UniGroup, UniStatus, UniTerms } from './model';
import { addlPaidOf, bonusAmountIn, invoiceOnText, tuitionNoticeFor, byYear, CLAIM_ENDED, netOff, netOffWords, countsToTier, levelRateText, yearRateAt, EXCEPTIONS, groupOf as groupOf0, OWED_UNI, PAY_UNITS, RECOVERED, RP_ESTIMATE, SIDES, TO_INVOICE, TRIGGERS, dayText, money, pct, roundMoney, tuitionPctAt, payFor } from './model';
import { CURRENCY } from '../../data/courses';
import { rpCanEarn, rpEarning, rpTakesNotices, todayIso } from '../../institution/data/records';
import { bandIndex, bandValue, bonusAmount, invoiceDay, keepMonth, bonusWindow, condTest, periodsOf, pickRate, regionCovers, rowCovers, rowLabel, step, tierOfGroup, tierOfTerms, windowEnd, windowKey, windowWords, type TierSpec, type Who } from './pricing';
import { termsVersions, versionLabel } from './words';

/* ---------- context: what the engine reads from other modules ---------- */

/** A university, with its institution partner's agreement dates (earliest start to latest end of its agreement documents). */
export type CtxUni = { id: string; name: string; country: Destination; ip?: string; agreement?: { start: string; end: string } | null };
/** An RP: its sales region, and its status (a Suspended RP's commission is held: D23). */
export type CtxRp = { id: string; name: string; code: string; country: string; region: string; status?: string; /** its master partner (Jovial, 2 Dec): one at most. */ mp?: string };
/** A master partner, as the engine reads it (Jovial, 2 Dec). */
export type CtxMp = { id: string; name: string; code?: string };
/** A course as the engine reads it: no fee (the application holds the student's own). */
export type CtxCourse = { id: string; name: string; level: Level; months: number; currency: string; uni: string; /** The course's study mode (Courses). */ mode?: string; /** Jovial, 18 Dec: the course's study area. */ area?: string; /** Jovial, 18 Dec: the course's campus (campus is no longer asked on the application). */ campus?: string };
/** `claimWarnDays`: how near the end of an invoice window a line is flagged (claimSoon): work rule T105's days. */
/** `fx` (Jovial, 14 Dec): Admin › Currency exchange's current week, AUD for one unit of each currency. */
export type Ctx = { unis: CtxUni[]; rps: CtxRp[]; course: (id: string) => CtxCourse | undefined; today: string; mps?: CtxMp[]; claimWarnDays?: number; fx?: { week: string; rows: { code: string; aud: number }[] } };

/* ---------- dates (yyyy-mm-dd, counted in UTC so time zones never move a day) ---------- */

const ms = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => (d ? iso(ms(d) + n * 86_400_000) : '');
const yearOf = (d: string) => Number(d.slice(0, 4));
/** The financial year a day falls in, named by the year it starts. */
const fyOf = (d: string, start: number) => (Number(d.slice(5, 7)) >= start ? yearOf(d) : yearOf(d) - 1);
/** Rounds half up to the currency's smallest unit (Q62); without a currency, to cents. */
const round2 = (n: number, cur?: string) => roundMoney(n, cur);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/**
 * An enrolment's intake start (Jovial, 10 Nov, Q41): the course start date Admissions filled in, else the 1st of the
 * intake's month. Terms in force on this day apply; tiers order enrolments by it, then by enrolment date.
 */
export const startOf = (e: Pick<Enrolment, 'fees' | 'intake' | 'enrolled'>) => {
  if (e.fees?.start) return e.fees.start;
  const m = /^(\w{3})\w* (\d{4})$/.exec(e.intake ?? '');
  const k = m ? MONTHS.indexOf(m[1]) : -1;
  return k >= 0 ? `${m![2]}-${String(k + 1).padStart(2, '0')}-01` : e.enrolled;
};

/* ---------- keys and transaction IDs ---------- */

/**
 * What a line is for, which never changes: the application, the side, and its slot (p1… a study period, ad:{id} an
 * additional commission, bn:{id} a university bonus, m:{slot} the RP's line matching a university slot, rt:{slot} a
 * retrospective top-up, nt:{id} a notice bonus, ab:{id} an agreement bonus; ~n: its nth adjustment).
 */
export const lineKey = (app: string, side: Side, slot: string) => `${app}|${side}|${slot}`;
/** The ID format: T and eight digits, like T00492048. */
export const idText = (n: number) => `T${String(n).padStart(8, '0')}`;
/** A line not given its ID yet (only for a moment, until `settle` gives it one). */
const NEW = 'new:';
export const isNewId = (id: string) => id.startsWith(NEW);
/** How many study periods a course has under a university's pay unit (a date for each, filled in by Admissions); per unit and fee payments: none fixed. */
export const periodCount = (T: Pick<TermsBody, 'payUnit'> | undefined, months: number) => {
  const per = PAY_UNITS.find((x) => x.label === T?.payUnit)?.per ?? 1;
  return per ? Math.max(1, Math.ceil((months / 12) * per - 1e-9)) : 0;
};

/* ---------- what the engine gives ---------- */

export type Tx = {
  /** Jovial, 17 Dec: an RP line kept before a notice that came later: worked out on the agreement, not the notice. */
  beforeNotice?: boolean;
  id: string;
  key: string;
  side: Side;
  type: TxType;
  app: string;
  student: string;
  rp: string;
  rpName: string;
  region: string;
  uni: string;
  uniName: string;
  course: string;
  level: Level;
  intake: string;
  currency: string;
  /** What it's for, with the working: GSP's views. */
  what: string;
  /** What it's for, in plain words (no rates, no GSP amounts): the RP's views (Jovial, 9 Nov). */
  rpWhat: string;
  /** Suman, 7 Dec: the fee the line was worked out on (the chargeable tuition), in its currency; the RP sees it with its own line's share of it. None: a fixed amount. */
  fee?: number;
  amount: number;
  /** Empty: its trigger date isn't filled in yet. */
  due: string;
  status: TxStatus;
  /** As worked out, before any override. */
  base: { amount: number; due: string };
  /** The day it's earned (University → GSP), or the matching line's (GSP → RP). Empty: not filled in yet. */
  trigger: string;
  /** Jovial, 2 Dec (A7): the day GSP can invoice it, when the university's terms say Invoice on (else it's the day it's earned). */
  invoiceFrom?: string;
  /** Jovial, 2 Dec (A10): its invoice window closes within Settings' days. */
  claimSoon?: boolean;
  /** The study period it's for (1 on), when it's course commission or its adjustment or top-up; `year`: the year of the course it falls in. */
  period?: number;
  year?: number;
  /** QA r3b (N3): the study period within its year (1 on), for "Year 1, S2". */
  term?: number;
  /** Jovial, 17 Dec: how the university pays this application (Semester, Trimester, Term), so a trimester reads "Year 1, T3". */
  payUnit?: string;
  /** QA r3b (N11): a minus line that went out on a credit note (an Adjustment the engine posted): shown as a Credit note. */
  onCreditNote?: boolean;
  /** Jovial, 17 Dec: a line Owed to the university that GSP refunded (a refund record): when, its bank reference, who; and the words for it. */
  refunded?: { date: string; ref?: string; by: string };
  refundWhy?: string;
  /** Jovial, 17 Dec: a plus line raised by a More credit note (the university owes more). Its RP and MP shares wait for it to be paid, like any line (rule 10.2). */
  cnMore?: boolean;
  /** How it's worked out (GSP's views only: the sandbox's trace). */
  trace?: Step[];
  /** GST on GSP's invoice to the university (C6), for a University → GSP line. */
  gst?: number;
  /** R491 (Suman, 7 Dec): settled by a credit note in full: Paid (out of receivables), but its RP lines stay Not payable. */
  creditSettled?: boolean;
  /** Suman, 7 Dec (R492): the transaction date Finance set by override (else it's the invoice's or the RP invoice's). */
  txDateSet?: string;
  /** Suman, 7 Dec (R492): the course fee Finance set by override, the one the line was worked out on. */
  feeSet?: number;
  /** Suman, 7 Dec (R494): the AUD amount Finance entered from Xero: locked, used instead of converting. */
  audXero?: { aud: number; by: string; at: number };
  /**
   * Jovial, 14 Dec: the line in AUD. Entered by Finance (the AUD from Xero), else its amount at the rate kept for it
   * (Admin › Currency exchange when the line was first kept; Admin's later changes don't move it). None: no rate yet.
   */
  aud?: { aud: number; rate: number | null; week?: string; /** The day the rate was taken (the line first made); empty: today's rate, not kept yet. */ on?: string; by?: string; src: 'Entered' | 'Admin rate' };
  /** Why it's held: an exception, or a suspended RP. */
  heldWhy?: string;
  /** Why a Not payable line isn't (16 Nov): from the withdrawal date and the trigger it came before. */
  nopayWhy?: string;
  /**
   * Jovial, 17 Dec (U29, rule 16): the student withdrew before this invoiced line's date and it isn't credited yet. Student
   * withdrew credits such lines itself (each on Finance's credit note number, 17 Dec); this is only a line left uncredited.
   */
  withdrewWhy?: string;
  /** The credit note that reversed it (17 Nov): the line stays as a record, a new line takes its place. */
  credited?: string;
  /** Suman, 18 Nov: a credit note line, minus the line it reverses (that line's ID), dated the day the note was recorded. */
  reverses?: string;
  /** Suman, 18 Nov: GSP → RP: the bill number Finance matches cost to revenue by (the prefix and the number of the university invoice it follows). Finance only. */
  bill?: string;
  /** Suman, 18 Nov: GSP → RP moved by hand to follow another university line: why. */
  followsWhy?: string;
  /** A forecast (17 Nov): the student has a confirmation letter but isn't enrolled yet, so the line stays Expected. */
  forecast?: boolean;
  /** Its trigger date is estimated (no census date on the application: start + fallback weeks). */
  estimated?: boolean;
  /** GSP → RP: the University → GSP transaction it matches (none for a bonus). */
  matches?: string;
  /** Jovial, 2 Dec: a line GSP pays a master partner: `rp` and `rpName` are then the MP's; `viaRp` is the RP the student came through. */
  mp?: string;
  viaRp?: string;
  viaRpName?: string;
  /** A notice bonus: the notice. */
  notice?: string;
  /**
   * Finance, 1 Dec: the calculation the engine ran for it, as an ID (C-…): a fingerprint of the terms, the promotion and
   * the working that produced the number. A GSP → RP line carries its university line's.
   */
  calc?: string;
  /** Finance, 1 Dec: the promotion, additional commission or notice it was worked out on, by name. */
  promo?: string;
  /** An Adjustment: the line it adjusts. */
  adjusts?: string;
  /** A line invoiced again after a credit note reversed the one before (17 Nov): that line's ID. */
  replaces?: string;
  /** University → GSP (Jovial, 3 Dec, R281): paid less than invoiced, nothing more coming, and how it was settled. */
  shortPaid?: ShortPay;
  /**
   * GSP → RP (Jovial, 3 Dec, R282): reduced in proportion to a short payment on the university line it follows: `pct`
   * of what it would have been, as the university paid `paid` of the `invoiced` (both before GST, the university's currency).
   */
  reduced?: { pct: number; paid: number; invoiced: number; currency: string; line: string; full: number };
  /** Invoiced, requested or paid: its amount and what it's for are kept as they were. */
  frozen?: boolean;
  /** The invoice it's on: GSP's to the university (its number), or the RP's (its file). */
  invoice?: string;
  rpInvoice?: string;
  override?: Override;
  /** University → GSP: what came in for it so far, what was written off, and why it was paid short (Q44). */
  received?: number;
  /**
   * QA round 3 (B4): what came in including GST (the university pays the total), and what's still owed: before GST and
   * including it. `owed` takes off what a credit note already took off the line (its differences that are less).
   */
  receivedGross?: number;
  owed?: number;
  owedGross?: number;
  /** A recovery: how much has been set off so far (Q123); the rest is still To recover. */
  recovered?: number;
  /** A recovery: GSP's debit note asking the RP to pay it back (Q118). */
  debitNote?: string;
  writtenOff?: number;
  short?: string;
  /** GSP → RP: the day GSP asked the RP for its invoice. */
  requested?: string;
  /** Its claim window (R105): the last day it can be claimed (GSP's invoice to the university, or the RP's to GSP), and whether that has passed while it's still unclaimed. Finance only; nothing closes. */
  claimEnds?: string;
  claimLapsed?: boolean;
  /** Jovial, 14 Dec: an RP line Finance reopened after its claim window ended (else it's Not payable). */
  claimReopened?: { by: string; at: number };
  /** A clawback (University → GSP) or a recovery (GSP → RP): the line clawed back (R106). */
  claws?: string;
  /** GSP → RP: the RP is shown this line (its record's view, or Settings'; Jovial, 11 Nov). GSP sees every line. */
  rpSees?: boolean;
  /** Finance, 1 Dec: the status was set by hand (Change status): by whom, when and why. */
  statusWhy?: string;
  /** GSP → RP: a kind of line the RP is shown (whatever the study period): one it can be asked to invoice. */
  rpKind?: boolean;
};
export type Item = { app: string; side: Side; label: string; totals: Record<string, number>; settled: Record<string, number>; txs: Tx[]; note?: string };
/** Where an application stands in a count: its tier (university or group), or a bonus scheme's progress. */
export type Standing = { who: 'university' | 'group'; name: string; rank: number; total: number; band: number; pct: number; window: string; retro: boolean; ends: string };
export type Progress = { name: string; have: number; need: number };
export type AppLines = {
  app: string;
  student: string;
  rp: string;
  uni: string;
  uniName: string;
  course: string;
  intake: string;
  enrolled: string;
  withdrawn?: string;
  uniItem: Item;
  rpItem: Item;
  /** The terms used (the version in force on the intake start), its tiers, and bonus progress (GSP's views). */
  terms?: string;
  tiers: Standing[];
  progress: Progress[];
  exceptions: Exc[];
  /** This application's terms in a few fields, for the top of its Commission tab (Deepesh, 10 Nov). */
  summary: AppSummary;
  /**
   * QA r3 (#13): the RP terms the engine used for this enrolment: the day it went by (the intake start), the agreement
   * on that day and since when the RP was on it, and the notices that cover it (the RP's, and its master partner's).
   */
  rpUsed?: { day: string; agreement?: string; agreementFrom?: string; notices: string[]; mpNotices: string[]; /** every notice that covers it, before Finance's choice */ covering?: string[]; picked?: { by: string; at: number; why: string } };
};
/**
 * The terms behind an application's lines, as the engine used them: the fee, how the university pays, its rate on the
 * first study period (and the tier above it), and the RP's share of GSP's base lines. GSP's rate and amounts are GSP's
 * only; the RP is shown its fee, periods and its own terms (`rpTerms`).
 */
export type AppSummary = {
  currency: string;
  fee?: number;
  scholarship?: number;
  feeBasis?: string;
  payUnit?: string;
  chargeable?: string;
  trigger?: string;
  periods?: number;
  uniRate?: string;
  uniRateWhy?: string;
  rpShare?: string;
  rpShareWhy?: string;
  rpTerms?: string;
  rpLater?: string;
};
export type Result = {
  txs: Tx[];
  apps: AppLines[];
  byId: Map<string, Tx>;
  byApp: Map<string, AppLines>;
  /** Lines that need an ID (their keys), for `settle`. */
  needIds: string[];
  /** What couldn't be priced safely (D10, D11): the Exceptions list. */
  exceptions: Exc[];
  /** Each university and group tier and bonus scheme, in its counting windows still open: what more enrolments unlock. */
  unlocks: Unlock[];
};
/**
 * What the next enrolments unlock with a university (Jovial, 13 Nov, for Finance): one tier (a university's own or its
 * group's) or one bonus scheme, in one counting window (and student nationality, when it counts per nationality). Its
 * count, its bands with how many more reach each and what that's worth, and who the counted students are, by course
 * level, sales region, student nationality and course. Worked out from the same pool the lines are priced on.
 */
export type Unlock = {
  id: string;
  kind: 'Tier' | 'Bonus scheme';
  who: 'university' | 'group';
  name: string;
  unis: string[];
  window: string;
  country?: string;
  ends: string;
  retro: boolean;
  levels: Level[];
  currency: string;
  count: number;
  /** `worth` (18 Nov): what reaching the band is worth, from the counted students' fees and the rates. */
  bands: { from: number; to: number | null; label: string; more: number; now: boolean; worth?: string }[];
  by: { level: Record<string, number>; region: Record<string, number>; country: Record<string, number>; course: Record<string, number> };
};

/* ---------- records as they stood on a day ---------- */

/** An agreement's or a university's terms on a day: an edit applies to items made after it. */
export function termsAt<T extends object>(rec: T & { earlier: (T & { until: string })[] }, day: string): T {
  const before = [...rec.earlier].sort((a, b) => a.until.localeCompare(b.until)).find((e) => day < e.until);
  return before ?? rec;
}
/** The agreement an RP record had on a day: the latest one from that day or before (else its earliest). */
export function agreementOn(state: CommState, rp: string, day: string): Agreement | undefined {
  const r = state.records.find((x) => x.rp === rp);
  if (!r) return undefined;
  // Jovial, 13 Nov: past the record's To date, the RP has no agreement for new intakes
  if (r.to && day > r.to) return undefined;
  const all = [...r.moves, { agreement: r.agreement, from: r.from }].sort((a, b) => a.from.localeCompare(b.from));
  const on = [...all].reverse().find((m) => m.from <= day) ?? all[0];
  return state.agreements.find((a) => a.id === on.agreement);
}
/** Which band a count falls in. */
export const bandFor = (bands: Band[], n: number) => bands.find((b) => n >= b.from && (b.to === null || n <= b.to)) ?? bands[bands.length - 1];
export const noticeStatus = (n: Pick<Notice, 'starts' | 'ends' | 'issued'>, today: string) => (!n.issued ? 'Not issued' : today < n.starts ? 'Upcoming' : today > n.ends ? 'Expired' : 'Active');
/** Is the RP in one of the notice's sales regions (a region, or a group of them from Settings)? */
export const noticeRegionHas = (n: Pick<Notice, 'regions'>, rp: Pick<CtxRp, 'region'>, groups: Record<string, string[]> = {}) => (n.regions ?? []).some((g) => g === rp.region || regionCovers({ regionGroups: groups }, g, rp.region));
/**
 * B9 (QA, 2 Dec): who may use a notice, by the same rule as `noticeCovers`: the RPs it lists, and every RP in its
 * sales regions. Each says how it's on it.
 */
export function noticeRpsOf<R extends Pick<CtxRp, 'id' | 'region' | 'status'>>(n: Pick<Notice, 'rps' | 'regions'>, rps: R[], groups: Record<string, string[]> = {}): { rp: R | undefined; id: string; via: 'listed' | 'region' }[] {
  // QA r3b (N8): only partners whose status can earn (RP_STATUS_EARNING); `noticeRpsListedIdle` names the others
  const listed = n.rps.map((id) => ({ rp: rps.find((r) => r.id === id), id, via: 'listed' as const })).filter((x) => rpTakesNotices(x.rp?.status));
  const byRegion = rps.filter((r) => !n.rps.includes(r.id) && rpTakesNotices(r.status) && noticeRegionHas(n, r, groups)).map((r) => ({ rp: r, id: r.id, via: 'region' as const }));
  return [...listed, ...byRegion];
}
/** QA r3b (N8): the notice is open to this RP, by the same rule as `noticeRpsOf` and `noticeCovers`: its status can earn, and it's listed or in one of the notice's sales regions. */
export const noticeHasRp = (n: Pick<Notice, 'rps' | 'regions'>, rp: Pick<CtxRp, 'id' | 'region' | 'status'>, groups: Record<string, string[]> = {}) => rpCanEarn(rp.status) && (n.rps.includes(rp.id) || noticeRegionHas(n, rp, groups));
/** QA r3b (N8): RPs a notice lists that can't use it while their status can't earn (they can once it does). */
export function noticeRpsListedIdle<R extends Pick<CtxRp, 'id' | 'status'>>(n: Pick<Notice, 'rps'>, rps: R[]): R[] {
  return n.rps.map((id) => rps.find((r) => r.id === id)).filter((r): r is R => !!r && !rpTakesNotices(r.status));
}
/**
 * A notice covers an enrolment: one of its RPs (none listed: every RP in its sales regions), enrolled in its period (and
 * in one of its intake months, when it names some), and a course it applies to (empty: every course).
 */
export const noticeCovers = (n: Notice, e: Enrolment, uni: CtxUni, level: Level, rp?: Pick<CtxRp, 'region' | 'status'>, groups: Record<string, string[]> = {}) => {
  // not issued by RP Ops yet (R103): it applies to nobody
  if (!n.issued) return false;
  // QA r3b (N8): an RP whose status can't earn uses no notice (the same rule as its notice list)
  if (!rpCanEarn(rp?.status)) return false;
  const listed = n.rps.length > 0;
  // Jovial, 2 Dec: dates are when the application was created (a commission-only record: its enrolment day)
  const made = e.created ?? e.enrolled;
  // an RP taken off a notice keeps it for enrolments before that day (Q65)
  // Jovial, 2 Dec: listed RPs and sales regions together (either or both)
  const who = (listed && (n.rps.includes(e.rp) || (n.removed ?? []).some((r) => r.rp === e.rp && e.enrolled < r.on))) || (!!rp && noticeRegionHas(n, rp, groups));
  const month = startOf(e).slice(0, 7);
  return who && made >= n.starts && (!n.ends || made <= n.ends) && (!(n.intakes ?? []).length || n.intakes!.includes(month)) && intakeIn(n, startOf(e)) && (!n.dests.length || n.dests.includes(uni.country)) && (!n.unis.length || n.unis.includes(uni.id)) && (!n.levels.length || n.levels.includes(level)) && condsMet(n, e, groups);
};
/**
 * Jovial, 18 Dec: a notice's conditions (study area, courses, nationality, current country, student type, onshore, course
 * length, intake) on the enrolment, read from what `compute` knows of it (`noticeWho`). Outside `compute` nothing is known,
 * so the conditions aren't tested.
 */
let noticeWho: ((app: string) => Who | undefined) | null = null;
export const noticeWhy = (n: Pick<Notice, 'cond'>, e: Pick<Enrolment, 'app'>, groups: Record<string, string[]> = {}) => {
  const w = noticeWho?.(e.app);
  return w && n.cond ? condTest(n.cond, w, { regionGroups: groups }) : [];
};
const condsMet = (n: Pick<Notice, 'cond'>, e: Pick<Enrolment, 'app'>, groups: Record<string, string[]>) => !noticeWhy(n, e, groups).length;
/** Jovial, 15 Dec: a notice's one intake condition, From a month (and To one, or open), on the intake start. */
const intakeIn = (n: Notice, start: string) => (!n.intakeFrom || start >= n.intakeFrom) && (!n.intakeTo || start <= n.intakeTo);
/** Jovial, 2 Dec: a notice issued to a master partner covers its RPs' enrolments (dates, intakes, destinations, universities, levels as for an RP). */
export const noticeCoversMp = (n: Notice, e: Enrolment, uni: CtxUni, level: Level, mp: string) => {
  if (!n.issued || !(n.mps ?? []).includes(mp)) return false;
  const month = startOf(e).slice(0, 7);
  const made = e.created ?? e.enrolled;
  return made >= n.starts && (!n.ends || made <= n.ends) && (!(n.intakes ?? []).length || n.intakes!.includes(month)) && intakeIn(n, startOf(e)) && (!n.dests.length || n.dests.includes(uni.country)) && (!n.unis.length || n.unis.includes(uni.id)) && (!n.levels.length || n.levels.includes(level)) && condsMet(n, e, {});
};
/** Jovial, 2 Dec: the master partner an RP is linked to and its terms on a day (none before its terms' first From). */
export function mpTermsOn(state: Pick<CommState, 'mpTerms'>, rp: Pick<CtxRp, 'mp'> | undefined, day: string): { mp: string; T: MpTermsBody; rec: MpTerms } | undefined {
  if (!rp?.mp) return undefined;
  const rec = (state.mpTerms ?? []).find((m) => m.mp === rp.mp);
  if (!rec) return undefined;
  const first = [...rec.earlier.map((x) => x.from), rec.from].sort()[0];
  if (day < first) return undefined;
  return { mp: rp.mp, T: termsAt<MpTermsBody>(rec, day), rec };
}
/** The RP's own share as its terms stand on a day (its own flat share, a flat agreement's, else its top band): for the over-100% check. */
export function rpShareOn(state: CommState, rp: string, day: string): number | null {
  const rec = state.records.find((x) => x.rp === rp);
  const ag = agreementOn(state, rp, day);
  if (!rec || !ag) return null;
  if (rec.ownFlat != null) return rec.ownFlat;
  const A = termsAt<AgreementTerms>(ag, day);
  return A.shareType === 'Flat' ? A.share ?? 0 : Math.max(0, ...A.bands.map((b) => b.pct));
}
/** Jovial, 2 Dec: RPs under an MP "on top" whose share plus the MP's comes to more than 100% of what GSP earns. */
export function mpOver(state: CommState, ctx: { rps: { id: string; mp?: string }[] }, day: string): { mp: string; rp: string; rpShare: number; mpShare: number }[] {
  return ctx.rps.flatMap((r) => {
    const on = mpTermsOn(state, r, day);
    if (!on || on.T.model !== 'MP on top' || on.T.fromRp) return [];
    const rs = rpShareOn(state, r.id, day);
    return rs != null && rs + on.T.share > 100 ? [{ mp: on.mp, rp: r.id, rpShare: rs, mpShare: on.T.share }] : [];
  });
}
/** What the application still needs from Admissions before commission can be worked out (empty: nothing). */
export function feesMissing(e: Pick<Enrolment, 'fees'>, terms?: Pick<TermsBody, 'trigger' | 'payUnit' | 'charge'>, uni?: { country?: string; studentTypes?: readonly string[]; typeCountries?: readonly string[] }): string[] {
  const f = e.fees;
  const trig = TRIGGERS.find((t) => t.label === terms?.trigger);
  return [
    // Q146/Q148 (Jovial, 16 Nov): what used to be exceptions is required at Student enrolled instead (student type also at
    // pre-screening, in Nesil's application form): an Australian university's student type, the credit points when the
    // terms charge by them
    ...(!!uni?.country && (uni.typeCountries ?? []).includes(uni.country) && uni.studentTypes?.length && !f?.studentType ? ['student type'] : []),
    ...(f?.tuition == null ? ['tuition fee'] : []),
    ...(f?.scholarship == null ? ['scholarship'] : []),
    ...(!f?.start ? ['course start date'] : []),
    // study period 1's trigger date, unless the day of enrolment, the withdrawal deadline (start + weeks) or a census
    // date (blank: start + Settings' fallback weeks, shown as estimated: Q69 as the sandbox does it)
    ...(trig && trig.field === 'paid' && terms?.trigger !== 'Withdrawal deadline' && !f?.[trig.field]?.[0] ? [trig.date.toLowerCase()] : []),
  ];
}

/* ---------- the engine ---------- */

type Draft = { fee?: number; reduced?: Tx['reduced']; slot: string; type: TxType; what: string; rpWhat: string; amount: number; trigger: string; due?: string; period?: number; year?: number; term?: number; matches?: string; notice?: string; currency?: string; trace?: Step[]; estimated?: boolean; credit?: string; mp?: string; invoiceFrom?: string };
const HOLDS = new Set<string>(EXCEPTIONS.filter((x) => x.hold).map((x) => x.type));

/**
 * Every enrolled application's commission items and transactions. `extra`: enrolments from the portal's own
 * applications (an application at Student enrolled), added to the seeded ones.
 */
export function compute(state: CommState, ctx: Ctx, extra: Enrolment[] = []): Result {
  const today = ctx.today;
  const S = state.settings;
  const seen = new Set<string>();
  // Finance's record that a student withdrew (17 Nov) stands even though the application's stage doesn't change
  const wdOf = new Map((state.withdrawals ?? []).map((w) => [w.app, w.date]));
  const all = [...extra, ...state.enrolments]
    .filter((e) => (seen.has(e.app) ? false : (seen.add(e.app), true)))
    .map((e) => (wdOf.has(e.app) && (!e.withdrawn || wdOf.get(e.app)! < e.withdrawn) ? { ...e, withdrawn: wdOf.get(e.app) } : e))
    .sort((a, b) => a.enrolled.localeCompare(b.enrolled) || a.app.localeCompare(b.app));
  const uniOf = new Map(ctx.unis.map((u) => [u.id, u]));
  const rpOf = new Map(ctx.rps.map((r) => [r.id, r]));
  // RP lines Finance already acted on (requested, invoiced by the RP, paid): they stay the RP's (Jovial, 2 Dec)
  const rpActed = new Set([...state.requests.flatMap((r) => r.txs), ...state.rpInvoices.flatMap((r) => r.txs), ...state.rpPayments.flatMap((r) => r.txs), ...state.overrides.map((o) => o.tx)]);
  const mpNameOf = (id: string) => (ctx.mps ?? []).find((m) => m.id === id)?.name ?? id;
  const invoiceOf = new Map<string, { number: string; date: string }>();
  state.invoices.forEach((i) => i.txs.forEach((t) => invoiceOf.set(t, i)));
  // credit notes (17 Nov): the head line each one reverses, and the new invoice its new lines go on
  const creditOf = new Map<string, CreditNote>();
  (state.credits ?? []).forEach((c) => c.txs.forEach((t) => creditOf.set(t, c)));
  // Jovial, 3 Dec (R281): the short payments, the latest for each line
  const shortBy = new Map<string, ShortPay>();
  [...(state.shorts ?? [])].sort((a, b) => a.at - b.at).forEach((x) => shortBy.set(x.tx, x));
  const reissueOf = (key: string) => reissueIn(state, key);
  // lines Finance marked Not payable by hand, with why (17 Nov); a lifted one is payable again
  // Jovial, 14 Dec: RP lines Finance reopened after their claim window ended
  const reopened = new Map((state.claimReopened ?? []).map((r) => [r.tx, { by: r.by, at: r.at }]));
  const markedNP = new Map<string, { reason: string; by: string; at: number }>();
  [...(state.notPayable ?? [])].sort((a, b) => a.at - b.at).forEach((n) => (n.lifted ? markedNP.delete(n.tx) : markedNP.set(n.tx, { reason: n.reason, by: n.by, at: n.at })));
  const noticePick = new Map((state.noticePicks ?? []).map((x) => [x.app, x] as const));
  // Finance, 1 Dec (Change status): a status set by hand, the latest one, over the worked-out one
  const statusSet = new Map<string, Override>();
  [...state.overrides].sort((a, b) => a.at - b.at).forEach((o) => (o.status ? statusSet.set(o.tx, o) : o.status === null && statusSet.delete(o.tx)));
  const byHand = (t: Tx) => {
    const ss = statusSet.get(t.id);
    if (ss?.status) {
      t.status = ss.status;
      t.statusWhy = `Status set to ${ss.status} by ${ss.by}, ${dayText(iso(ss.at))}: ${ss.reason}`;
      return;
    }
    // Jovial, 8 Dec: a notice Finance chose not to apply: its line stays, Not payable
    const pk = t.side === 'rp' && t.notice ? noticePick.get(t.app) : undefined;
    if (pk && !pk.notices.includes(t.notice!) && t.status !== 'Paid' && !t.credited && !t.requested) {
      t.status = 'Not payable';
      t.nopayWhy = `Notice not applied: chosen by ${pk.by}, ${dayText(iso(pk.at))}${pk.why ? `: ${pk.why}` : ''}`;
      return;
    }
    const np = markedNP.get(t.id);
    if (!np || t.status === 'Paid' || t.credited) return;
    t.status = 'Not payable';
    t.nopayWhy = `Marked not payable by ${np.by}, ${dayText(iso(np.at))}: ${np.reason}`;
  };
  const uniName0 = (id: string) => uniOf.get(id)?.name ?? id;
  // what came in for each line over all receipts (an older receipt with no per-line amounts paid its lines in full), and write-offs (Q44)
  const received = new Map<string, number>();
  const shortWhy = new Map<string, string>();
  const fullyPaid = new Set<string>();
  const paidOn = new Map<string, string>();
  // QA round 3 (B4): what came in including GST, where the receipt says (else it's worked out from the line's GST)
  const grossIn = new Map<string, { net: number; gross?: number }[]>();
  [...state.receipts].sort((a, b) => a.at - b.at).forEach((r) =>
    r.txs.forEach((t) => {
      if (!paidOn.has(t)) paidOn.set(t, r.date);
      if (!r.paid || r.paid[t] == null) return void fullyPaid.add(t);
      received.set(t, (received.get(t) ?? 0) + r.paid[t]);
      grossIn.set(t, [...(grossIn.get(t) ?? []), { net: r.paid[t], gross: r.gross?.[t] }]);
      if (r.short?.[t]) shortWhy.set(t, r.short[t]);
    }),
  );
  const writtenOff = new Map((state.writeOffs ?? []).map((w) => [w.tx, w]));
  const paidRp = new Set(state.rpPayments.flatMap((r) => r.txs));
  // Q123: how much of each recovery the payments set off (a payment that lists one without an amount took all of it)
  const recoveredOf = new Map<string, number>();
  state.rpPayments.forEach((p) => p.txs.forEach((t) => recoveredOf.set(t, (recoveredOf.get(t) ?? 0) + (p.recovered?.[t] ?? Infinity))));
  const debitOf = new Map((state.debitNotes ?? []).flatMap((d) => d.txs.map((t) => [t, d.number] as const)));
  const rpInv = new Map<string, RpInvoice>();
  const sentBack = new Map<string, RpInvoice>();
  [...state.rpInvoices]
    .sort((a, b) => a.at - b.at)
    .forEach((i) =>
      i.txs.forEach((t) => {
        // the latest invoice for a line decides: sent back, until the RP sends another
        if (i.state === 'Sent back') return void (rpInv.delete(t), sentBack.set(t, i));
        rpInv.set(t, i);
        sentBack.delete(t);
      }),
    );
  const requestedOn = new Map<string, string>();
  state.requests.forEach((r) => r.txs.forEach((t) => requestedOn.set(t, r.date)));
  const over = new Map<string, Override>();
  [...state.overrides].sort((a, b) => a.at - b.at).forEach((o) => over.set(o.tx, o));
  const frozenByApp = new Map<string, Frozen[]>();
  Object.entries(state.frozen).forEach(([, f]) => frozenByApp.set(f.app, [...(frozenByApp.get(f.app) ?? []), f]));
  const needIds: string[] = [];
  const idOf = (key: string) => state.ids[key] ?? (needIds.push(key), `${NEW}${key}`);
  const courseOf = (e: Enrolment) => ctx.course(e.course);
  const groups: UniGroup[] = state.groups ?? [];
  /** An IP's terms as they stood on a day (Jovial, 2 Dec, A11: IP terms change by version too). */
  const groupAt = (g: UniGroup, day: string): UniGroup => {
    const v = [...(g.earlier ?? [])].sort((a, b) => a.until.localeCompare(b.until)).find((x) => day < x.until);
    return v ? { ...g, ...v } : g;
  };
  const groupOf = (uni: string, day = today) => groups.map((g) => groupAt(g, day)).find((g) => g.members.includes(uni));
  // A11 (Jovial, 2 Dec): Finance can put an application on another version of its university's terms
  const pickOf = (app: string, uni: string) => [...(state.termsPicks ?? [])].reverse().find((p) => p.app === app && p.uni === uni);
  const termsOfUni = (uni: string, day: string, app?: string) => {
    const tr = state.terms.find((t) => t.uni === uni);
    if (!tr) return undefined;
    // Jovial, 14 Dec: intakes before the terms' first intake have no terms
    if (tr.startsFrom && day < tr.startsFrom) return undefined;
    const pk = app ? pickOf(app, uni) : undefined;
    if (pk) return pk.until === null ? (tr as TermsBody) : tr.earlier.find((x) => x.until === pk.until) ?? termsAt<TermsBody>(tr as UniTerms, day);
    return termsAt<TermsBody>(tr as UniTerms, day);
  };
  const exceptions: Exc[] = [];
  /** E32: a line Finance added by hand stands whatever happens to the application. */
  const isHand = (t: Pick<Tx, 'key'>) => t.key.includes('|man:');

  /* ---------- pass 1: each enrolment's terms, inputs and study periods ---------- */
  type Pre = { e: Enrolment; cur: string; uni: CtxUni; level: Level; months: number; course: string; T?: TermsBody; who: Who; periods: ReturnType<typeof periodsOf>['periods']; dropped: number; trig1: string; exc: Exc[]; missing: string[] };
  const pre = new Map<string, Pre>();
  // Jovial, 18 Dec: notices test their conditions on what this run knows of each enrolment
  noticeWho = (app) => pre.get(app)?.who;
  for (const e of all) {
    const c = courseOf(e);
    const u = c ? uniOf.get(c.uni) : undefined;
    if (!c || !u) continue;
    // Jovial, 16 Dec: the course's level may have its own "When GSP is paid"
    const T0 = termsOfUni(u.id, startOf(e), e.app);
    const T = T0 && payFor(T0, c.level);
    const who: Who = { level: c.level, course: c.name, campus: e.fees?.campus || c.campus, nationality: e.nationality, country: e.country, start: startOf(e), mode: c.mode, area: c.area, studentType: e.fees?.studentType, months: c.months, dest: u.country };
    const exc: Exc[] = [];
    const add = (type: ExceptionType, text: string) => exc.push({ app: e.app, type, text, hold: HOLDS.has(type) });
    const missing = feesMissing(e, T, { country: u.country, studentTypes: S.studentTypes, typeCountries: S.studentTypeCountries });
    let periods: Pre['periods'] = [];
    let dropped = 0;
    if (!T) add('No terms', `No commission terms for ${u.name} yet. Finance adds them in Setup.`);
    else if (!missing.length) {
      const pr = periodsOf(T, e, c.months, S);
      periods = pr.periods;
      dropped = pr.dropped;
      const ag = u.agreement;
      if (ag?.start && startOf(e) < ag.start) add('Agreement not yet in force', `${u.name}’s agreement starts ${dayText(ag.start)}; this intake (${dayText(startOf(e))}) is before it. Held until Finance confirms which terms apply.`);
      if (ag?.end && startOf(e) > ag.end) add('Contract ended', `${u.name}’s agreement ${ag.end < today ? 'ended' : 'ends'} ${dayText(ag.end)}, before this intake (${dayText(startOf(e))}). Enrolments after that are held until a renewal is entered.`); // Jovial, 17 Dec (U23): an end still to come "ends"
      const anyRate = periods.some((q) => pickRate(T, who, q.k, S).best);
      if (periods.length && !anyRate) add('Rate missing', `${u.name} has no rate for ${c.level}${c.name ? ` (${c.name})` : ''}. Add it to the university’s terms.`);
    }
    const cur = T?.currency || c.currency;
    const trig = TRIGGERS.find((t) => t.label === T?.trigger) ?? TRIGGERS[0];
    const trig1 = periods[0]?.date ?? (trig.field === 'confirmed' ? e.enrolled : e.fees?.[trig.field]?.[0] ?? '');
    pre.set(e.app, { e, cur, uni: u, level: c.level, months: c.months, course: c.name, T, who, periods, dropped, trig1, exc, missing });
  }
  /** A student GSP will be paid for (Q43, Q55): not withdrawn before study period 1's trigger date. */
  const payable = (x: Enrolment) => {
    // an application not enrolled yet (a forecast line, 17 Nov) counts toward nothing
    if (x.estimate || x.only) return false;
    const t = pre.get(x.app)?.trig1;
    return !x.withdrawn || (!!t && x.withdrawn >= t);
  };
  /** Counting order (Q43): by intake start, then enrolment date. */
  const before = (x: Enrolment, e: Enrolment) => {
    const a = startOf(x), b = startOf(e);
    return a < b || (a === b && (x.enrolled < e.enrolled || (x.enrolled === e.enrolled && x.app <= e.app)));
  };
  // an enrolment's place among the payable ones counted together (1 = the first)
  const ordinal = (e: Enrolment, same: (x: Enrolment) => boolean) => all.filter((x) => same(x) && payable(x) && before(x, e)).length;
  /** The window a day falls in for an RP count: the year as the agreement counts it, or the intake. */
  const windowOf = (x: Enrolment, per: string, yearStart: number) => windowKey(per as never, startOf(x), yearStart || 1, S.fyStart, x.intake);

  /* ---------- pass 2: tiers (the university's own and its group's), on the intake start ---------- */
  const standing = (spec: TierSpec, e: Enrolment) => {
    const p = pre.get(e.app)!;
    const keyOf = (x: Enrolment) => windowKey(spec.countedPer, startOf(x), spec.yearStart, S.fyStart, x.intake) + (spec.perCountry ? ` · ${(spec.countryBy === 'Current country' ? x.country : x.nationality) ?? '—'}` : '');
    const k0 = keyOf(e);
    const pool = all
      .filter((x) => {
        const px = pre.get(x.app);
        return !!px?.T && spec.members.includes(px.uni.id) && (!spec.levels.length || spec.levels.includes(px.level)) && !condTest(spec.cond, px.who, S).length && keyOf(x) === k0 && payable(x);
      })
      .sort((x, y) => (before(x, y) ? -1 : 1));
    const rank = pool.findIndex((x) => x.app === e.app) + 1;
    const total = pool.length;
    const useN = spec.retro ? total : rank;
    const bi = bandIndex(spec.bands, Math.max(1, useN));
    const setter = spec.retro ? pool[total - 1] : e;
    const end = windowEnd(spec.countedPer, startOf(e), spec.yearStart, S.fyStart) || pool.reduce((m, x) => ((pre.get(x.app)?.trig1 ?? '') > m ? pre.get(x.app)!.trig1 : m), p.trig1);
    return { spec, rank, total, bi, pct: spec.bands[bi].pct, amt: spec.bands[bi].amt ?? null, key: k0, setDate: setter ? pre.get(setter.app)?.trig1 ?? '' : '', end, pool };
  };
  const tiersOf = new Map<string, ReturnType<typeof standing>[]>();
  for (const e of all) {
    const p = pre.get(e.app);
    if (!p?.T || !payable(e)) continue;
    const list: ReturnType<typeof standing>[] = [];
    const own = tierOfTerms(p.T, p.uni.id, p.uni.name);
    const g = groupOf(p.uni.id, startOf(e));
    if (own && (!own.levels.length || own.levels.includes(p.level))) list.push(standing(own, e));
    const gt = g && tierOfGroup(g);
    if (gt && (!gt.levels.length || gt.levels.includes(p.level))) list.push(standing(gt, e));
    tiersOf.set(e.app, list);
  }

  /* ---------- what the next enrolments unlock (Jovial, 13 Nov): every tier and bonus scheme, its open windows ---------- */
  const unlocks: Unlock[] = [];
  {
    const splitOf = (xs: Enrolment[]) => {
      const add = (m: Record<string, number>, k: string) => ((m[k] = (m[k] ?? 0) + 1), m);
      const by = { level: {} as Record<string, number>, region: {} as Record<string, number>, country: {} as Record<string, number>, course: {} as Record<string, number> };
      xs.forEach((x) => {
        const px = pre.get(x.app)!;
        add(by.level, px.level);
        add(by.region, rpOf.get(x.rp)?.region || '—');
        add(by.country, x.nationality || '—');
        add(by.course, courseOf(x)?.name ?? x.course);
      });
      return by;
    };
    /**
     * Windows still counting (Jovial, 18 Nov): today's window and any that end today or later, even with no one counted
     * yet; for an intake, the two latest with students counted and the next two coming up (from GSP's applications to
     * those universities, enrolled or not).
     */
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const intakeMonth = (it: string) => {
      const [m, y] = it.split(' ');
      const i = MONTHS.indexOf(m);
      return i < 0 || !y ? '' : `${y}-${String(i + 1).padStart(2, '0')}`;
    };
    const open = (groups: Map<string, Enrolment[]>, per: UniCountedPer, yearStart: number, members: string[], perCountry: boolean) => {
      const ent = [...groups.entries()].map(([k, xs]) => ({ k, xs, end: windowEnd(per, startOf(xs[0]), yearStart, S.fyStart), last: xs.reduce((m, x) => (startOf(x) > m ? startOf(x) : m), '') }));
      const blank = (k: string, end: string) => (ent.some((x) => x.k.split(' · ')[0] === k) ? [] : [{ k: perCountry ? `${k} · ` : k, xs: [] as Enrolment[], end, last: '' }]);
      if (per === 'Intake') {
        const latest = [...new Set(ent.sort((x, y) => y.last.localeCompare(x.last)).map((x) => x.k.split(' · ')[0]))].slice(0, 2);
        const mine = all.filter((x) => {
          const px = pre.get(x.app);
          return !!px && members.includes(px.uni.id);
        });
        const coming = [...new Set(mine.map((x) => x.intake).filter((it) => intakeMonth(it) >= today.slice(0, 7)))].sort((x, y) => intakeMonth(x).localeCompare(intakeMonth(y))).slice(0, 2).map((it) => `Intake ${it}`);
        return [...ent.filter((x) => latest.includes(x.k.split(' · ')[0]) || coming.includes(x.k.split(' · ')[0])), ...coming.flatMap((k) => blank(k, ''))];
      }
      const nowKey = windowKey(per, today, yearStart, S.fyStart);
      return [...ent.filter((x) => x.end >= today), ...blank(nowKey, windowEnd(per, today, yearStart, S.fyStart))];
    };
    /** The fee a student's lines are priced on (first year, the terms' fee basis). */
    const feeOf = (x: Enrolment) => {
      const px = pre.get(x.app);
      const f = x.fees;
      if (!px?.T || !f) return 0;
      return (f.tuition ?? 0) - (px.T.feeBasis === 'Tuition before scholarship' ? 0 : netOff(f));
    };
    const specs = new Map<string, { spec: TierSpec; cur: string; bonus: { B: TermsBody['bonus'][number]; per: UniCountedPer; T: TermsBody; uni: string }[] }>();
    // every university with terms and every institution partner's terms, whether or not anyone is counted yet
    const curOf = (T: TermsBody, uni: CtxUni | undefined) => T.currency || (uni ? CURRENCY[uni.country] : '') || '';
    for (const tr of state.terms) {
      const u = uniOf.get(tr.uni);
      if (!u) continue;
      const T = termsAt<TermsBody>(tr as UniTerms, today);
      const own = tierOfTerms(T, u.id, u.name);
      specs.set(`u:${u.id}`, { spec: own ?? { who: 'university', name: u.name, members: [u.id], bands: [], countedPer: T.countedPer ?? 'Calendar year', yearStart: T.yearStart ?? 1, retro: false, perCountry: false, levels: [], bandBonuses: [] }, cur: curOf(T, u), bonus: (T.bonus ?? []).filter((B) => B.per !== 'Per student').map((B) => ({ B, per: bonusWindow(B, T), T, uni: u.id })) });
    }
    for (const g of groups) {
      const tr = state.terms.find((t) => g.members.includes(t.uni));
      if (!tr) continue;
      const T = termsAt<TermsBody>(tr as UniTerms, today);
      const gt = tierOfGroup(g);
      specs.set(`g:${g.id}`, { spec: gt ?? { who: 'group', name: g.name, members: g.members, bands: [], countedPer: g.countedPer ?? 'Calendar year', yearStart: g.yearStart ?? 1, retro: false, perCountry: false, levels: [], bandBonuses: [] }, cur: curOf(T, uniOf.get(tr.uni)), bonus: (g.bonus ?? []).filter((B) => B.per !== 'Per student').map((B) => ({ B, per: bonusWindow(B, T), T, uni: tr.uni })) });
    }
    const countryOf = (k: string) => {
      const c = k.split(' · ')[1];
      return c === undefined ? undefined : c || undefined;
    };
    specs.forEach(({ spec, cur, bonus }, sk) => {
      const inSpec = (x: Enrolment) => {
        const px = pre.get(x.app);
        return !!px?.T && spec.members.includes(px.uni.id) && payable(x);
      };
      if (spec.bands.length) {
        const keyOf = (x: Enrolment) => windowKey(spec.countedPer, startOf(x), spec.yearStart, S.fyStart, x.intake) + (spec.perCountry ? ` · ${(spec.countryBy === 'Current country' ? x.country : x.nationality) ?? '—'}` : '');
        const groups = new Map<string, Enrolment[]>();
        all.filter((x) => inSpec(x) && (!spec.levels.length || spec.levels.includes(pre.get(x.app)!.level)) && !condTest(spec.cond, pre.get(x.app)!.who, S).length).forEach((x) => groups.set(keyOf(x), [...(groups.get(keyOf(x)) ?? []), x]));
        open(groups, spec.countedPer, spec.yearStart, spec.members, spec.perCountry).forEach(({ k, xs, end }) => {
          const n = xs.length;
          const bi = bandIndex(spec.bands, Math.max(1, n));
          const nowPct = n ? spec.bands[bi].pct : 0;
          const fees = xs.reduce((t, x) => t + feeOf(x), 0);
          unlocks.push({
            id: `${sk}:tier:${k}`, kind: 'Tier', who: spec.who, name: spec.name, unis: spec.members, window: k.split(' · ')[0], country: spec.perCountry ? countryOf(k) : undefined, ends: end, retro: spec.retro, levels: spec.levels, currency: cur, count: n,
            bands: spec.bands.map((b, i) => {
              const bb = spec.bandBonuses.find((x) => x.band === i + 1);
              const more = Math.max(0, b.from - n);
              // what reaching it is worth (18 Nov): retrospective, the rate difference on everyone counted; and the rate on each new student
              const top = spec.retro && n && b.pct > nowPct ? roundMoney((fees * (b.pct - nowPct)) / 100) : 0;
              const worth = more > 0 && i > bi ? `${more} more → ${top ? `about ${money(top, cur)} on the ${n} counted (retrospective top-up), plus ` : ''}${pct(b.pct)} on each new student${bb?.value ? `, and the band bonus` : ''}` : undefined;
              return { from: b.from, to: b.to, label: `${pct(b.pct)}${bb?.value ? ` + ${bb.kind === '%' ? `${pct(bb.value)} bonus` : `${money(bb.value, cur)} bonus`} per student` : ''}`, more, now: n > 0 && i === bi, worth };
            }),
            by: splitOf(xs),
          });
        });
      }
      bonus.forEach(({ B, per, T }) => {
        const keyOf = (x: Enrolment) => windowKey(per, startOf(x), B.yearStart ?? T.yearStart ?? 1, S.fyStart, x.intake) + (B.perCountry ? ` · ${(B.countryBy === 'Current country' ? x.country : x.nationality) ?? '—'}` : '');
        const groups = new Map<string, Enrolment[]>();
        all.filter((x) => inSpec(x) && !condTest(B.cond, pre.get(x.app)!.who, S).length).forEach((x) => groups.set(keyOf(x), [...(groups.get(keyOf(x)) ?? []), x]));
        open(groups, per, B.yearStart ?? T.yearStart ?? 1, spec.members, B.perCountry).forEach(({ k, xs, end }) => {
          const n = xs.length;
          const fees = xs.reduce((t, x) => t + feeOf(x), 0);
          const val = (kind: typeof B.kind, v: number) => (kind === '%' ? `${pct(v)} of the first-year fee` : money(v, cur));
          // what reaching it is worth (18 Nov): once at a number; per student, and for everyone counted when retrospective
          const worthOf = (kind: typeof B.kind, v: number, more: number, once: boolean) => {
            if (more <= 0) return undefined;
            if (once) return `${more} more → ${kind === '%' ? `about ${money(roundMoney((fees * v) / 100), cur)} (${pct(v)} of the counted students’ fees)` : money(v, cur)}, once`;
            const onCounted = B.retro && n ? (kind === '%' ? roundMoney((fees * v) / 100) : v * n) : 0;
            return `${more} more → ${onCounted ? `about ${money(onCounted, cur)} on the ${n} counted, plus ` : ''}${val(kind, v)} on each new student`;
          };
          const bands =
            B.per === 'At a number'
              ? [{ from: B.threshold ?? 0, to: null, label: `${val(B.kind, B.value)}, once`, more: Math.max(0, (B.threshold ?? 0) - n), now: n >= (B.threshold ?? 0), worth: worthOf(B.kind, B.value, Math.max(0, (B.threshold ?? 0) - n), true) }]
              : B.bands.map((b) => ({ from: b.from, to: b.to, label: `${val(b.kind, b.value)} per student`, more: Math.max(0, b.from - n), now: n > 0 && n >= b.from && (b.to === null || n <= b.to), worth: worthOf(b.kind, b.value, Math.max(0, b.from - n), false) }));
          unlocks.push({ id: `${sk}:bonus:${B.id}:${k}`, kind: 'Bonus scheme', who: spec.who, name: `${spec.who === 'group' ? `${spec.name}: ` : ''}${B.name}`, unis: spec.members, window: k.split(' · ')[0], country: B.perCountry ? countryOf(k) : undefined, ends: end, retro: B.retro, levels: [], currency: cur, count: n, bands, by: splitOf(xs) });
        });
      });
    });
  }

  const out: Tx[] = [];
  const apps: AppLines[] = [];
  for (const e of all) {
    const p = pre.get(e.app);
    if (!p) continue;
    const c = courseOf(e)!;
    const u = p.uni;
    const rp = rpOf.get(e.rp);
    const cur = p.cur;
    const base = { app: e.app, student: e.student, rp: e.rp, rpName: rp?.name ?? e.rp, region: rp?.region ?? '', uni: u.id, uniName: u.name, course: c.name, level: c.level, intake: e.intake, currency: cur, ...(p.T?.payUnit ? { payUnit: p.T.payUnit } : {}) };
    const frozenHere = frozenByApp.get(e.app) ?? [];
    const exc = [...p.exc];
    const addExc = (type: ExceptionType, text: string) => exc.push({ app: e.app, type, text, hold: HOLDS.has(type) });

    /**
     * A slot's lines: the line as worked out, or, once it's frozen, as it was, then its frozen adjustments and one
     * open Adjustment for whatever the worked-out amount now differs by. `d` undefined: the slot isn't worked out any
     * more (its notice or additional commission went), so the frozen lines stay and an Adjustment takes them back.
     * An override's amount on a frozen line is a difference too (D16): it becomes an Adjustment, the line stays.
     * A credit (a negative Adjustment from a tier recount) counts from the end of the counting period (Q68).
     */
    // Jovial, 17 Dec: RP slots whose kept line (requested, invoiced or paid) a notice saved after it was kept would change:
    // the kept line stays exactly as it was, with no Adjustment
    const keepAsIs = new Map<string, string>(); // slot → the notice's name
    // Jovial, 17 Dec: what the kept RP lines of a study period (left as they were for a later notice) already pay
    const keptBefore = (period: number | undefined) => {
      const ids: string[] = [];
      let sum = 0;
      let paid = true;
      keepAsIs.forEach((_, slot) => {
        const key = lineKey(e.app, 'rp', slot);
        const id = state.ids[key];
        const f = id ? state.frozen[id] : undefined;
        // (an ID kept for a slot this application never made can point at another application's line: skip it)
        if (!f || f.key !== key || f.period !== period) return;
        ids.push(id);
        sum += f.base;
        paid &&= paidRp.has(id);
        for (let n = 1; state.frozen[state.ids[`${key}~${n}`] ?? ''] != null; n++) sum += state.frozen[state.ids[`${key}~${n}`]].base;
      });
      return ids.length ? { ids, sum: round2(sum, cur), paid } : null;
    };
    const chain = (side: Side, slot: string, d: Draft | undefined, revised?: { amount: number; cn: CreditNote; was: string }): (Tx & { _base: number })[] => {
      const key = lineKey(e.app, side, slot);
      const id = idOf(key);
      const fr = state.frozen[id];
      // a line in place of one a credit note reversed: at the statement's amount when it gave one (17 Nov)
      if (revised && d) d = { ...d, amount: revised.amount, trace: [...(d.trace ?? []), step('Credit note', `${revised.was} was reversed by ${revised.cn.number} (${dayText(revised.cn.date)}: ${revised.cn.reason}).${revised.cn.revised[revised.was] != null ? ` ${uniName0(revised.cn.uni)}’s statement gives ${money(revised.amount, d.currency ?? cur)}${revised.cn.fees[revised.was] != null ? ` on a fee of ${money(revised.cn.fees[revised.was], d.currency ?? cur)}` : ''}.` : ''}${revised.cn.reissue ? ` Invoiced again on ${revised.cn.reissue}.` : ''}`)] };
      const mk = (k: string, tid: string, x: Omit<Draft, 'slot'>, f?: Frozen): Tx & { _base: number } => ({
        id: tid,
        key: k,
        side,
        ...base,
        type: x.type,
        what: x.what,
        rpWhat: x.rpWhat,
        ...(x.fee ? { fee: round2(x.fee, x.currency ?? cur) } : {}),
        amount: round2(x.amount, x.currency ?? cur),
        due: x.due ?? '',
        status: 'Expected',
        base: { amount: round2(f ? f.base : x.amount, x.currency ?? cur), due: x.due ?? '' },
        trigger: x.trigger,
        period: x.period,
        year: x.year,
        term: x.term,
        matches: x.matches,
        notice: x.notice,
        currency: x.currency ?? cur,
        frozen: !!f,
        trace: f?.trace ?? x.trace,
        estimated: x.estimated,
        invoiceFrom: x.invoiceFrom,
        ...(x.reduced ? { reduced: x.reduced } : {}),
        // Jovial, 2 Dec: a master partner's line: it pays the MP; the RP the student came through stays on it
        ...(x.mp ? { rp: x.mp, rpName: mpNameOf(x.mp), mp: x.mp, viaRp: e.rp, viaRpName: base.rpName } : {}),
        _base: f ? f.base : round2(x.amount, x.currency ?? cur),
      });
      // E27: a secondary application (or one not at the forecast yet) shows only lines added by hand and lines kept
      if (!fr) return d && (!e.only || slot.startsWith('man:')) ? [mk(key, id, d)] : [];
      const fromFrozen = (f: Frozen, k: string, tid: string) => {
        const t = mk(k, tid, { type: f.type, what: f.what, rpWhat: f.rpWhat, fee: f.fee ?? (d?.type === f.type ? d.fee : undefined), amount: f.amount, trigger: f.trigger, due: f.due, period: f.period, ...(d && d.period === f.period ? { year: d.year, term: d.term } : {}), matches: f.matches, notice: f.notice, currency: f.currency, mp: f.mp }, f);
        return Object.assign(t, { adjusts: f.key === key ? undefined : id });
      };
      const lines = [fromFrozen(fr, key, id)];
      let sum = fr.base;
      let n = 1;
      for (;;) {
        const k = `${key}~${n}`;
        const aid = state.ids[k];
        const fa = aid ? state.frozen[aid] : undefined;
        if (!fa) break;
        lines.push(fromFrozen(fa, k, aid!));
        sum += fa.base;
        n++;
      }
      // reversed by a credit note (17 Nov): these lines stay as they were, credited; a new line takes their place
      const cn = side === 'uni' ? creditOf.get(id) : undefined;
      if (cn) {
        lines.forEach((l) => (l.credited = cn.number));
        // Suman, 18 Nov: the credit note is its own minus line, dated the day it was recorded, so the original nets to 0
        // in its own month (closed in Xero) and the reversal falls in this one
        const notes = lines.map((l) =>
          Object.assign(mk(`${l.key}~cn`, idOf(`${l.key}~cn`), { type: 'Credit note', what: `Credit note ${cn.number} reversing ${l.id}: ${cn.reason}`, rpWhat: 'Credit note', amount: -l.amount, trigger: cn.date, due: cn.date, period: l.period, year: l.year, term: l.term, currency: l.currency, trace: [step('Credit note', `${cn.by} recorded credit note ${cn.number} on ${dayText(cn.date)}, reversing ${l.id} (${money(l.amount, l.currency)}): ${cn.reason}.`)] }), { credited: cn.number, reverses: l.id, adjusts: undefined }),
        );
        lines.push(...notes);
        const m = slot.match(/#r(\d+)$/);
        const next = m ? slot.replace(/#r\d+$/, `#r${Number(m[1]) + 1}`) : `${slot}#r1`;
        const amt = cn.revised[id] ?? (d ? d.amount : undefined);
        const again = amt == null ? [] : chain(side, next, d ?? { slot: next, type: fr.type, what: fr.what, rpWhat: fr.rpWhat, amount: amt, trigger: fr.trigger, period: fr.period, matches: fr.matches, notice: fr.notice, currency: fr.currency }, { amount: amt, cn, was: id });
        again.filter((l) => l.key === lineKey(e.app, side, next)).forEach((l) => (l.replaces = id));
        return [...lines, ...again];
      }
      // E27: kept lines on an application that no longer earns stay exactly as they were, with nothing taken back
      if (e.only && !over.get(id)) return lines;
      // Jovial, 17 Dec: …and a notice whose share pays more than the kept line adds one line for the difference (no take-back)
      if (side === 'rp' && keepAsIs.has(slot) && !over.get(id)) {
        // Jovial, 17 Dec: the kept line was worked out before the notice, so it doesn't carry the notice's tag
        for (const l of lines) if (!l.adjusts) l.beforeNotice = true;
        const more = d ? round2(round2(d.amount, d.currency ?? cur) - sum, d.currency ?? fr.currency) : 0;
        if (d && more >= 0.01) {
          const k = `${key}~${n}`;
          lines.push(Object.assign(mk(k, idOf(k), { type: 'Adjustment', what: `Adjustment to ${id}: the notice’s share, the difference`, rpWhat: `Adjustment to ${id}`, amount: more, trigger: d.trigger, due: d.due, period: d.period, year: d.year, term: d.term, matches: d.matches, notice: d.notice, currency: d.currency ?? fr.currency, trace: [...(d.trace ?? []), step('The difference', `${keepAsIs.get(slot)} pays ${money(round2(d.amount, d.currency ?? cur), fr.currency)} in place of the agreement’s ${money(round2(sum, fr.currency), fr.currency)} already ${paidRp.has(id) ? 'paid' : 'requested'} (${id}): the difference, ${money(more, fr.currency)}.`)] }), { adjusts: id }));
        }
        return lines;
      }
      // compare like with like: the line as it would be rounded now against what was kept (no 0.01 ghosts)
      const o = over.get(id);
      // QA round 3: an amount Finance set with Change amount, Credit note, Edit amount or Correct amount stands once the
      // line is paid too (else paying what's left of a credited line would put the credit back as a new line)
      // R493 (Suman, 7 Dec): edited in the month it was invoiced or paid: changed in place below, no difference line
      if (o?.month && o.amount != null) return lines;
      const held = o?.amount != null && (!fr.final || !!o.via);
      const target = held ? round2(o!.amount!, fr.currency) : d ? round2(d.amount, d.currency ?? cur) : 0;
      const diff = round2(target - sum, d?.currency ?? fr.currency);
      if (Math.abs(diff) >= 0.01) {
        const k = `${key}~${n}`;
        const m = d ?? { type: fr.type, what: fr.what, rpWhat: fr.rpWhat, trigger: fr.trigger, period: fr.period, matches: fr.matches, notice: fr.notice, currency: fr.currency, credit: undefined };
        const why = held ? `overridden by ${o!.by}: ${o!.reason}` : d ? `${money(round2(sum), fr.currency)} → ${money(round2(target), fr.currency)}` : `${money(round2(sum), fr.currency)} no longer earned`;
        const trig = diff < 0 && d?.credit && d.credit > (m.trigger || '') ? d.credit : m.trigger;
        lines.push(
          Object.assign(mk(k, idOf(k), { type: 'Adjustment', what: `Adjustment to ${id}: ${why}`, rpWhat: `Adjustment to ${id}`, amount: diff, trigger: trig, due: d?.due, period: m.period, year: d?.year, term: d?.term, matches: d?.matches ?? m.matches, notice: m.notice, currency: m.currency ?? fr.currency, trace: [step('Adjustment', `${id} was ${money(round2(sum), fr.currency)} when it was ${fr.side === 'uni' ? 'invoiced' : 'requested'}; it’s now worked out at ${money(round2(target), fr.currency)}. The kept line doesn’t change: this line carries the ${money(diff, fr.currency)} difference${trig !== m.trigger ? `, counted from ${dayText(trig)}, the end of the counting period` : ''}.`)] }), { adjusts: id }),
        );
      }
      return lines;
    };
    /** The frozen slots of a side that weren't worked out this time: their lines, with an Adjustment taking them back. */
    const leftovers = (side: Side, done: Set<string>) =>
      frozenHere
        // a line in place of a credited one is reached through the line it replaced (17 Nov)
        .filter((f) => f.side === side && !f.adjusts && !done.has(f.key) && !(side === 'uni' && /#r\d+$/.test(f.key)))
        .flatMap((f) => chain(side, f.key.slice(`${e.app}|${side}|`.length), undefined));

    const uniTxs: (Tx & { _base: number })[] = [];
    const rpTxs: (Tx & { _base: number })[] = [];
    // Jovial, 15 Dec: the % of tuition notices that cover this application but don't apply (one applies), with why
    const tpLost = new Map<string, string>();
    const tr = state.terms.find((t) => t.uni === u.id);
    let uniNote: string | undefined;
    let rpNote: string | undefined;
    const uniDone = new Set<string>();
    const T = p.T;
    // A university's own tier prices its line; an IP's tier is its own line on top (Jovial, 17 Nov, after the Finance
    // demo: reverses R124). The student counts toward both.
    const tiersAll = tiersOf.get(e.app) ?? [];
    const tier = tiersAll.find((t) => t.spec.who !== 'group');
    const ipTier = tiersAll.find((t) => t.spec.who === 'group');
    const tiers = tiersAll;
    const progress: Progress[] = [];
    const summary: AppSummary = { currency: cur };
    // the version the line used, by identity (an application can be put on another one: A11)
    const earlierT = T && tr ? tr.earlier.find((x) => x === T) : undefined;
    const pick = pickOf(e.app, u.id);
    // one version model (words.ts): numbered oldest first, the same labels as Setup's Versions and the line window
    const vs = tr ? termsVersions(tr as UniTerms) : [];
    const vNow = earlierT ? vs.find((v) => v.until === earlierT.until) : vs[vs.length - 1];
    const version = T && tr && vNow ? `${versionLabel(vNow, vs.length)}${pick ? `, chosen by ${pick.by} (${pick.reason})` : ''}` : undefined;
    if (!T) uniNote = `No commission terms for ${u.name} yet.`;
    else if (p.missing.length) uniNote = `Waiting for Finance to add the ${p.missing.join(', ')} in Contract details.`;
    if (T && !p.missing.length) {
      const f = e.fees!;
      const net = (gross: number) => (T.feeBasis === 'Tuition before scholarship' ? gross : gross - netOff(f));
      const fyFee = round2(net(f.tuition ?? 0), cur);
      Object.assign(summary, {
        fee: f.tuition ?? 0,
        scholarship: f.scholarship ?? 0,
        feeBasis: T.feeBasis,
        payUnit: T.payUnit,
        chargeable: T.charge?.unit === 'Whole course' || !T.charge ? 'The whole course' : T.charge.unit === 'Fees up to' ? `Fees up to ${money(T.charge.n ?? 0, cur)}` : `${T.charge.n ?? 1} ${(T.charge.n ?? 1) === 1 ? T.charge.unit.toLowerCase().replace(/s$/, '') : T.charge.unit.toLowerCase()}`,
        trigger: invoiceOnText(T),
        periods: p.periods.length,
      });
      const head: Step[] = [
        step('Terms', `${u.name}, in ${cur}. ${pick ? 'The version Finance put this application on' : `The terms in force on the intake start, ${dayText(startOf(e))}`}: ${version}.`),
        step('Fee basis', `${T.feeBasis === 'Tuition before scholarship' ? 'Gross tuition: the tuition fee before any reduction' : 'Net tuition: the tuition fee less scholarships and discounts'}: ${money(f.tuition ?? 0, cur)}${netOffWords(f, money, cur) ? ` (${netOffWords(f, money, cur)} a year)` : ''}, as Admissions entered it${f.feeBy ? ` (${f.feeBy.by}, ${dayText(new Date(f.feeBy.at).toISOString().slice(0, 10))})` : ''}.`),
        step('Paid and chargeable', `Paid ${T.payUnit.toLowerCase()}${PAY_UNITS.find((x) => x.label === T.payUnit)?.per ? '' : ''}; chargeable for ${T.charge?.unit === 'Whole course' ? 'the whole course' : `${T.charge?.n ?? 1} ${(T.charge?.n ?? 1) === 1 ? (T.charge?.unit ?? 'Years').replace(/s$/, '').toLowerCase() : (T.charge?.unit ?? 'Years').toLowerCase()}`}.${p.dropped ? ` ${p.dropped} later period${p.dropped === 1 ? ' is' : 's are'} outside the chargeable time, so no line.` : ''}`),
      ];
      const tierSteps: Step[] = (tier ? [tier] : []).map((t) =>
        step(`${t.spec.who === 'group' ? 'IP tier' : 'University tier'}: ${t.spec.name}`, `${t.spec.retro ? 'Retrospective' : 'Prospective'}, counted per ${windowWords(t.spec.countedPer, t.spec.yearStart)}${t.spec.perCountry ? ' and per source country' : ''}${t.spec.levels.length ? `, levels ${t.spec.levels.join(', ')}` : ''}. ${t.key}: ${t.total} student${t.total === 1 ? '' : 's'} counted; this student is number ${t.rank}. ${t.spec.retro ? `The total (${t.total})` : `This student’s own place (${t.rank})`} sets the band: band ${t.bi + 1}, ${pct(t.pct)}.`),
      );
      // Jovial, 18 Dec: an exception sets the rate; extra commission is always on top, as its own line (an older
      // "Highest wins" or "Replaces the rate" is read as on top)
      const promoStates = (T.promos ?? []).map((pr) => ({ pr: { ...pr, combine: 'Additional line' as PromoCombine }, why: condTest(pr.cond, p.who, S) }));
      const drafts: Draft[] = [];
      const credit = tier?.end && tier.end > today ? tier.end : undefined;
      for (const q of p.periods) {
        const rt = pickRate(T, p.who, q.k, S);
        // Jovial, 14 Dec: a level's rate can differ by year of the course (year 1 is the level's rate)
        const yr =
          rt.best?.src === 'level' && rt.best.pct != null && rt.best.level && byYear(T, rt.best.level)
            ? yearRateAt(T, rt.best.level, q.y)
            : // Jovial with Suman, 15 Dec: an exception's rate by year too (year 1 is its rate; the last listed carries on)
              rt.best?.src === 'row' && rt.best.pct != null && !rt.best.bands?.length && rt.best.yearPcts?.length
              ? q.y <= 1
                ? rt.best.pct
                : rt.best.yearPcts[Math.min(q.y - 2, rt.best.yearPcts.length - 1)]
              : null;
        const row = rt.best && yr != null ? { ...rt.best, pct: yr } : rt.best;
        const steps: Step[] = [...head, step('Period', `${q.label}: ${q.chargeWhy}. Line date: ${q.dateWhy}.`)];
        // QA r3b (P10): only the exceptions that don't cover the student are named; the other levels' rates go without saying
        steps.push(step('Rate', row ? `Uses ${rowLabel(row, cur)}${row.src === 'row' ? (rt.tie ? ' (exceptions match equally: the highest rate wins)' : ' (the most specific exception that matches)') : ''}.${rt.no.some((n) => n.x.src === 'row') ? ` Exceptions that don’t cover this student: ${rt.no.filter((n) => n.x.src === 'row').map((n) => `${rowLabel(n.x, cur)} (${n.why.join('; ')})`).join(' | ')}.` : ''}` : 'No rate matches this student: the line can’t be priced until a rate is added.'));
        if (!row) continue;
        if (yr != null) steps.push(step('Rate by year', row.src === 'row' ? `Exception ${row.idx} pays ${[row.pct ?? 0, ...(row.yearPcts ?? [])].map((n, i) => `${pct(n)} year ${i + 1}`).join(', ')}. This is year ${q.y} of the course: ${pct(yr)}.` : `${row.level} pays ${levelRateText(T, row.level!, cur)}. This is year ${q.y} of the course: ${pct(yr)}.`));
        let rate = row.pct;
        let fixed = row.amt;
        // Jovial, 2 Dec (A4): a rate row's own tiers: its students counted on their own, as the terms count, the band
        // setting the row's rate or amount (the university's own tier doesn't apply on top)
        let rowBand: { bi: number; n: number; total: number; pct: number; amt: number | null } | null = null;
        if (row.src === 'row' && row.bands?.length) {
          const keyOf = (x: Enrolment) => windowKey(T.countedPer ?? 'Calendar year', startOf(x), T.yearStart ?? 1, S.fyStart, x.intake) + (T.tierPerCountry ? ` · ${x.nationality ?? '—'}` : '');
          const k0 = keyOf(e);
          const pool = all
            .filter((x) => {
              const px = pre.get(x.app);
              return !!px?.T && px.uni.id === u.id && keyOf(x) === k0 && payable(x) && rowCovers(row, px.who, S);
            })
            .sort((x, y) => (before(x, y) ? -1 : 1));
          const rank = Math.max(1, pool.findIndex((x) => x.app === e.app) + 1);
          const n = T.tierRetro ? Math.max(1, pool.length) : rank;
          const bi = bandIndex(row.bands, n);
          const b = row.bands[bi];
          rowBand = { bi, n, total: pool.length, pct: b.pct, amt: b.amt ?? null };
          if (b.amt != null) {
            fixed = b.amt;
            rate = null;
          } else {
            rate = b.pct;
            fixed = null;
          }
          steps.push(step('Rate row tiers', `The exception has its own tiers, counted per ${windowWords(T.countedPer ?? 'Calendar year', T.yearStart ?? 1)}${T.tierPerCountry ? ' and per student nationality' : ''}: ${T.tierRetro ? `${pool.length} student${pool.length === 1 ? '' : 's'} in it, retrospective` : `this student is number ${rank}`}, so band ${bi + 1}, ${bandValue(b, cur)}.`));
        }
        // a fixed amount without a study period is paid once, with the first period
        if (fixed != null && !row.period && q.k > 1) continue;
        let tierTp: number | null = null;
        // Jovial, 2 Dec (A4): a university tier band can pay a fixed amount per student, in place of the rate
        // Jovial, 14 Dec: a later year paid at its own rate by year: the volume tier sets year 1's rate only
        // Jovial, 17 Dec: for every level, one with no rate by year too: later years keep the level's (or exception's) rate
        const tierOn = tier && q.y <= 1;
        if (tier && !tierOn) steps.push(step('Tier', `The volume tier sets year 1’s rate only; year ${q.y} pays ${yr != null ? 'its own rate by year' : `the ${row.src === 'level' ? 'rate by level' : 'exception’s rate'}, ${row.amt != null ? money(row.amt, cur) : pct(row.pct ?? 0)}`}.`));
        if (fixed == null && tierOn && tier && !rowBand && tier.amt != null) {
          if (q.k > 1) continue;
          steps.push(...tierSteps, step('Rate after tier', `Band ${tier.bi + 1} pays ${money(tier.amt, cur)} a student, in place of the ${row.src === 'level' ? 'rate by level' : 'exception'}.`));
          fixed = tier.amt;
          rate = null;
        }
        if (fixed == null && tierOn && tier && !rowBand && tier.amt == null) {
          steps.push(...tierSteps);
          if (row.pct != null && tier.pct > row.pct) {
            tierTp = tier.pct;
            steps.push(step('Rate after tier', `Band ${tier.bi + 1} (${pct(tier.pct)}) is above the ${row.src === 'level' ? 'rate by level' : 'exception'} (${pct(row.pct)}). This line stays at ${pct(row.pct)}; the difference is its own Tier bonus line.`));
          } else if (row.src === 'level') {
            rate = tier.pct;
            steps.push(step('Rate after tier', `The tier band replaces the rate by level: ${pct(tier.pct)}.`));
          } else steps.push(step('Rate after tier', `The exception (${pct(row.pct ?? 0)}) is not below the band (${pct(tier.pct)}), so it stays.`));
        }
        const extraPromos: typeof promoStates = [];
        // Jovial, 16 Dec: promotions are GSP's alone (never shared with the RP). A promotion that raises the rate keeps the
        // course line at the rate before it; the raise is its own Promotion line
        const preRate = rate;
        let promoBy: string | null = null;
        if (fixed == null && rate != null && promoStates.length) {
          const on = promoStates.filter((x) => !x.why.length);
          steps.push(step('University promotions', promoStates.map(({ pr, why }) => `${pr.name}: ${why.length ? `doesn’t apply (${why.join('; ')})` : 'applies'}`).join('. ') + '.'));
          const rep = on.filter((x) => x.pr.combine === 'Replaces the rate' && x.pr.pct != null).sort((a, b) => (b.pr.pct ?? 0) - (a.pr.pct ?? 0))[0];
          if (rep) {
            steps.push(step('Rate after promotion', `${rep.pr.name} replaces the rate: ${pct(rate)} → ${pct(rep.pr.pct!)}.`));
            rate = rep.pr.pct!;
            promoBy = rep.pr.name;
          }
          on.filter((x) => x.pr.combine === 'Highest wins' && x.pr.pct != null).forEach((x) => {
            if (x.pr.pct! > rate!) {
              steps.push(step('Rate after promotion', `${x.pr.name}: ${pct(x.pr.pct!)} is higher than ${pct(rate!)}, so it applies.`));
              rate = x.pr.pct!;
              promoBy = x.pr.name;
            }
          });
          extraPromos.push(...on.filter((x) => x.pr.combine === 'Additional line'));
        }
        const replaced = promoStates.some((x) => !x.why.length && x.pr.combine === 'Replaces the rate' && x.pr.pct != null);
        const tierUp = tierTp != null && rate != null && !replaced ? Math.max(0, tierTp - rate) : 0;
        const promoUp = promoBy && preRate != null && rate != null && rate > preRate ? rate - preRate : 0;
        if (promoUp > 0) {
          steps.push(step('Promotion line', `The course line stays at ${pct(preRate!)}; ${promoBy}'s extra ${pct(promoUp)} is its own Promotion line, GSP's alone.`));
          rate = preRate;
        }
        const baseFee = round2(q.fee * q.frac, cur);
        const amount = fixed != null ? fixed : ((baseFee * (rate ?? 0)) / 100);
        if (q.k === 1) {
          summary.uniRate = fixed != null ? `${money(fixed, cur)} fixed` : `${pct(rate ?? 0)} of the ${T.feeBasis === 'Tuition before scholarship' ? 'gross' : 'net'} tuition fee${tierUp > 0 ? `, plus a ${pct(tierUp)} tier bonus` : ''}`;
          summary.uniRateWhy = [row.src === 'level' ? 'rate by level' : 'exception', ...(rate !== row.pct && fixed == null ? ['after promotions and tier'] : []), ...(tierUp > 0 && tier ? [`${tier.spec.name} band ${tier.bi + 1}`] : [])].join(', ');
        }
        steps.push(step('Amount', fixed != null ? `Fixed ${money(fixed, cur)}${row.period ? ` for study period ${row.period}` : ', once per student, with the first period'}.` : `${q.feeWhy.charAt(0).toUpperCase()}${q.feeWhy.slice(1)}${q.frac < 1 ? `, × ${Math.round(q.frac * 1000) / 10}% chargeable` : ''} = ${money(baseFee, cur)}. ${money(baseFee, cur)} × ${pct(rate ?? 0)} = ${money(round2(amount, cur), cur)}${q.estimateFee ? ' (an estimate: no fee for this year on the application yet)' : ''}.`));
        // Jovial, 2 Dec (A7): the day GSP can invoice it, when the terms say Invoice on
        const inv = invoiceDay(T, e, q, q.date, S);
        if (inv.why) steps.push(step('Invoice on', inv.why));
        const invoiceFrom = T.invoiceOn ? inv.day : undefined;
        drafts.push({ fee: baseFee, invoiceFrom, slot: q.slot, type: 'Course commission', what: fixed != null ? `${q.label}: fixed ${money(fixed, cur)}` : `${q.label}: ${pct(rate ?? 0)} of ${money(baseFee, cur)}`, rpWhat: `${q.label} commission`, amount, trigger: q.date, estimated: q.estimated, period: q.k, year: q.y, term: q.p, trace: steps, credit });
        // the IP's tier (17 Nov): an extra % of the same fee, on its own line, GSP's alone (the RP never shares it)
        if (ipTier && (ipTier.amt != null ? q.k === 1 : ipTier.pct > 0 && q.fee > 0)) {
          const v = ipTier.amt != null ? ipTier.amt : (baseFee * ipTier.pct) / 100;
          const date = ipTier.spec.retro && ipTier.setDate && ipTier.setDate > q.date ? ipTier.setDate : q.date;
          drafts.push({ fee: baseFee, invoiceFrom: invoiceFrom && date > invoiceFrom ? date : invoiceFrom, slot: `ip:${q.slot}`, type: 'IP commission', what: `${q.label}: ${ipTier.spec.name}, band ${ipTier.bi + 1}, ${pct(ipTier.pct)} of ${money(baseFee, cur)}`, rpWhat: `${q.label} IP commission`, amount: v, trigger: date, period: q.k, year: q.y, term: q.p, credit: ipTier.end && ipTier.end > today ? ipTier.end : undefined, trace: [...head, step('Period', `${q.label}: ${q.chargeWhy}. Line date: ${q.dateWhy}.`), step(`IP tier: ${ipTier.spec.name}`, `${ipTier.spec.retro ? 'Retrospective' : 'Prospective'}, counted per ${windowWords(ipTier.spec.countedPer, ipTier.spec.yearStart)} across ${ipTier.spec.members.length} universities${ipTier.spec.levels.length ? `, levels ${ipTier.spec.levels.join(', ')}` : ''}. ${ipTier.key}: ${ipTier.total} counted; this student is number ${ipTier.rank}: band ${ipTier.bi + 1}, ${pct(ipTier.pct)} on top of ${u.name}’s own commission.`), step('Amount', `${money(baseFee, cur)} × ${pct(ipTier.pct)} = ${money(round2(v, cur), cur)}. Invoiced to ${ipTier.spec.name}; GSP’s alone, the RP doesn’t share it.`)] });
          if (q.k === 1) summary.uniRateWhy = `${summary.uniRateWhy ?? ''}${summary.uniRateWhy ? '; ' : ''}plus ${pct(ipTier.pct)} from ${ipTier.spec.name}`;
        }
        if (tierUp > 0) {
          const v = (baseFee * tierUp) / 100;
          const date = tier!.spec.retro && tier!.setDate && tier!.setDate > q.date ? tier!.setDate : q.date;
          drafts.push({ fee: baseFee, invoiceFrom: invoiceFrom && date > invoiceFrom ? date : invoiceFrom, slot: `tb:${q.slot}`, type: 'Tier bonus', what: `${q.label}: tier bonus, band ${tier!.bi + 1} ${pct(tier!.pct)} less ${pct(rate!)} = ${pct(tierUp)} of ${money(baseFee, cur)}`, rpWhat: `${q.label} tier bonus`, amount: v, trigger: date, period: q.k, year: q.y, term: q.p, credit, trace: [...steps.filter((x) => x.h !== 'Amount'), step('Tier bonus', `${tier!.spec.name} band ${tier!.bi + 1} is ${pct(tier!.pct)}; the course line is at ${pct(rate!)}, so this line is the difference: ${money(baseFee, cur)} × ${pct(tierUp)} = ${money(round2(v, cur), cur)}${date !== q.date ? `. Dated ${dayText(date)}, when band ${tier!.bi + 1} was reached` : ''}. GSP’s alone: the RP doesn’t share it.`)] });
        }
        if (promoUp > 0) drafts.push({ fee: baseFee, invoiceFrom, slot: `pu:${q.slot}`, type: 'Promotion', what: `${promoBy} (${q.label}): ${pct(promoUp)} more of ${money(baseFee, cur)}`, rpWhat: promoBy!, amount: (baseFee * promoUp) / 100, trigger: q.date, estimated: q.estimated, period: q.k, year: q.y, term: q.p, trace: [...steps] });
        extraPromos.forEach(({ pr }) => {
          if (pr.amt != null && q.k > 1) return;
          const v = pr.amt != null ? pr.amt : (baseFee * (pr.pct ?? 0)) / 100;
          drafts.push({ fee: pr.amt != null ? undefined : baseFee, invoiceFrom, slot: `pr:${pr.id}:${q.k}`, type: 'Promotion', what: `${pr.name} (${q.label}): ${pr.amt != null ? `fixed ${money(pr.amt, cur)}` : `${pct(pr.pct ?? 0)} of ${money(baseFee, cur)}`}`, rpWhat: pr.name, amount: v, trigger: q.date, period: q.k, year: q.y, term: q.p, trace: [...head, step('Promotion', `${pr.name} adds its own line on top of the course commission: ${pr.amt != null ? `${money(pr.amt, cur)} once per student` : `${money(baseFee, cur)} × ${pct(pr.pct ?? 0)}`}. It’s GSP’s alone: the RP doesn’t share it.`)] });
        });
      }
      // Jovial, 2 Dec (A5): the cap is on the whole commission per student, every year of it: the course and Tier bonus
      // lines, not additional commission (Q59)
      const capped = drafts.filter((d) => d.type === 'Course commission' || d.type === 'Tier bonus');
      const tot = capped.reduce((s2, d) => s2 + d.amount, 0);
      // Jovial, 18 Dec (engineering call 17 Dec): the cap fills the lines in order, earliest first; once it's used up the
      // rest are 0 and stay, so Finance sees every study period
      if (T.cap != null && tot > T.cap && tot > 0) {
        let left = T.cap;
        [...capped].sort((a, b) => (a.trigger ?? '').localeCompare(b.trigger ?? '') || (a.period ?? 0) - (b.period ?? 0) || (a.type === 'Course commission' ? -1 : 1)).forEach((d) => {
          const was = d.amount;
          const pay = Math.max(0, Math.min(was, left));
          left -= pay;
          if (pay >= was - 0.005) return;
          d.amount = pay;
          d.what += pay > 0 ? `, capped` : `, cap reached`;
          d.trace = [...(d.trace ?? []), step('Cap', `The cap is ${money(T.cap!, cur)} a student, every year of the course, filled line by line in order. ${pay > 0 ? `This line takes what was left: ${money(round2(was, cur), cur)} → ${money(round2(pay, cur), cur)}.` : `It was used up by the earlier lines, so this line is 0 (kept so the study period still shows).`}`)];
        });
      }
      const first = drafts.find((d) => d.type === 'Course commission');
      const firstDate = first?.trigger ?? p.trig1;
      (T.addl ?? []).forEach((a) => {
        const why = condTest(a.cond, p.who, S);
        if (why.length) return;
        const how = addlPaidOf(a);
        // Jovial, 18 Dec: no Invoice on: a First line extra is ready with the first base line
        const once = firstDate;
        // Jovial, 18 Dec: with every base line, with year 1's base lines, or once with the first
        const base = drafts.filter((d) => d.type === 'Course commission' && d.period != null);
        const parts = how === 'First line' || !base.length ? [] : how === 'First year' ? base.filter((d) => (d.year ?? 1) <= 1) : base;
        if (!parts.length) {
          drafts.push({ fee: a.kind === '%' ? fyFee : undefined, slot: `ad:${a.id}`, type: 'Additional commission', what: a.kind === '%' ? `${a.desc}: ${pct(a.value)} of ${money(fyFee, cur)}` : a.desc, rpWhat: a.desc, amount: a.kind === '%' ? (fyFee * a.value) / 100 : a.value, trigger: once, trace: [...head, step('Additional commission', `${a.desc}: ${a.kind === '%' ? `${money(fyFee, cur)} × ${pct(a.value)}` : `${money(a.value, cur)} fixed`}, ${a.when.toLowerCase()}, paid once.`)] });
          return;
        }
        const n = parts.length;
        parts.forEach((d, i) => {
          const fee = d.fee ?? 0;
          // Jovial, 16 Dec: an amount is paid in full each time (each study period, or each year), never split
          const amount = a.kind === '%' ? (fee * a.value) / 100 : a.value;
          const label = `study period ${d.period}`;
          drafts.push({ fee: a.kind === '%' ? fee : undefined, slot: i === 0 ? `ad:${a.id}` : `ad:${a.id}:${d.period}`, type: 'Additional commission', what: a.kind === '%' ? `${a.desc} (${label}): ${pct(a.value)} of ${money(fee, cur)}` : `${a.desc} (${label}): ${i + 1} of ${n}`, rpWhat: a.desc, amount, trigger: i === 0 && a.when === 'On enrolment' ? e.enrolled : d.trigger, period: d.period, year: d.year, term: d.term, invoiceFrom: d.invoiceFrom, trace: [...head, step('Additional commission', `${a.desc}, paid ${how.toLowerCase()}: ${a.kind === '%' ? `${money(fee, cur)} × ${pct(a.value)} for ${label}` : `${money(a.value, cur)} in full for ${label}, ${i + 1} of ${n} study periods`}.`)] });
        });
      });
      if (first && payable(e)) {
        // a band's own bonus per student
        tiers.forEach((t) => {
          const bb = t.spec.bandBonuses.find((b) => b.band === t.bi + 1);
          if (bb && bb.value) drafts.push({ slot: `bb:${t.spec.who}`, type: 'Bonus', what: `${t.spec.name} band ${t.bi + 1} bonus`, rpWhat: 'Bonus', amount: bonusAmount(bb.kind, bb.value, fyFee), trigger: firstDate, trace: [...head, ...tierSteps, step('Band bonus', `Band ${t.bi + 1} carries ${bb.kind === '%' ? `${pct(bb.value)} of the first-year fee` : money(bb.value, cur)} per student. GSP’s own: no RP gets a share (C4/G25).`)] });
        });
        // bonus schemes: the university's own, then its group's (counted across every member); GSP's own, never shared
        const g = groupOf(u.id, startOf(e));
        const schemes: [TermsBody['bonus'][number], string[], string, string][] = [...(T.bonus ?? []).map((B) => [B, [u.id], 'bn:', ''] as [TermsBody['bonus'][number], string[], string, string]), ...(g?.bonus ?? []).map((B) => [B, g!.members, 'gb:', `${g!.name}: `] as [TermsBody['bonus'][number], string[], string, string])];
        schemes.forEach(([B, members, pre0, nm]) => {
          if (condTest(B.cond, p.who, S).length) return;
          const meets = (x: Enrolment) => {
            const px = pre.get(x.app);
            return !!px && members.includes(px.uni.id) && !condTest(B.cond, px.who, S).length && (!B.perCountry || x.nationality === e.nationality) && payable(x);
          };
          const per = bonusWindow(B, T);
          const wk = (x: Enrolment) => windowKey(per, startOf(x), B.yearStart ?? T.yearStart ?? 1, S.fyStart, x.intake);
          const pool = all.filter((x) => meets(x) && wk(x) === wk(e)).sort((x, y) => (before(x, y) ? -1 : 1));
          const rank = pool.findIndex((x) => x.app === e.app) + 1;
          if (!rank) return;
          const name = nm + B.name;
          const line = (kind: typeof B.kind, value: number, why: string) => drafts.push({ slot: `${pre0}${B.id}`, type: 'Bonus', what: `Bonus: ${name}`, rpWhat: 'Bonus', amount: bonusAmount(kind, value, fyFee), trigger: firstDate, trace: [...head, step('Bonus scheme', why), step('Not shared', 'A university’s bonus is GSP’s own: no RP gets a share.')] });
          if (B.per === 'Per student') line(B.kind, B.value, `${B.name}: ${B.kind === '%' ? `${pct(B.value)} of the first-year fee` : money(B.value, cur)} per student.`);
          else if (B.per === 'At a number') {
            progress.push({ name, have: pool.length, need: B.threshold ?? 0 });
            if (rank === B.threshold) line(B.kind, B.value, `${B.name}: once ${B.threshold} students enrol in the ${windowWords(per, T.yearStart ?? 1)} (${wk(e)}). This student is number ${rank} of ${pool.length}, so the lump sum sits on this line.`);
          } else {
            const n = B.retro ? pool.length : rank;
            const bi = B.bands.findIndex((b) => n >= b.from && (b.to === null || n <= b.to));
            if (bi < 0) return void progress.push({ name, have: pool.length, need: B.bands[0]?.from ?? 0 });
            const bd = B.bands[bi];
            line(bd.kind, bd.value, `${B.name}, per student by count (${B.retro ? `${pool.length} enrolled` : `this student is number ${rank}`} in the ${windowWords(per, T.yearStart ?? 1)}, ${wk(e)}): band ${bi + 1}, ${bd.from}${bd.to === null ? '+' : `–${bd.to}`}.`);
          }
        });
      }
      drafts.forEach((d) => {
        uniDone.add(lineKey(e.app, 'uni', d.slot));
        // E41 (Jovial, 2 Dec): the formula and the terms version the line was worked out on, in its working
        const formula = step('Formula', `${d.what} = ${money(d.amount, d.currency ?? cur)}. ${version ? `Terms: ${version}` : 'No terms'}.`);
        uniTxs.push(...chain('uni', d.slot, { ...d, trace: [...(d.trace ?? []), formula] }));
      });
    }
    // lines Finance added by hand (17 Nov)
    // Suman, 18 Nov: a clawback added by hand is always a minus; on the RP's side it's a recovery, set against the RP's
    // next invoice like any other
    const manualDraft = (m0: NonNullable<CommState['manual']>[number]): Draft => {
      const minus = m0.type === 'Clawback' || m0.type === 'Recovery';
      const m = { ...m0, amount: minus ? -Math.abs(m0.amount) : m0.amount, type: minus && m0.side === 'rp' ? ('Recovery' as const) : m0.type };
      return manualDraft0(m);
    };
    const manualDraft0 = (m: NonNullable<CommState['manual']>[number]): Draft => ({ slot: `man:${m.id}`, type: m.type, what: `${m.type}, added by ${m.by}: ${m.reason}`, rpWhat: m.period ? `Study period ${m.period}: ${m.type.toLowerCase()}` : m.type, amount: m.amount, trigger: m.date, period: m.period, trace: [step('Added by hand', `${m.by} added this line on ${dayText(iso(m.at))}: ${m.reason}.`)] });
    (state.manual ?? []).filter((m) => m.app === e.app && m.side === 'uni').forEach((m) => {
      const d = manualDraft(m);
      uniDone.add(lineKey(e.app, 'uni', d.slot));
      uniTxs.push(...chain('uni', d.slot, d));
    });
    uniTxs.push(...leftovers('uni', uniDone));
    // R106: a university's clawback on a line it paid: its own negative line, taken by the university (counts as Paid)
    (state.clawbacks ?? []).forEach((cl) => {
      const L = uniTxs.find((x) => x.id === cl.tx);
      if (!L) return;
      const slot = `cb:${cl.id}`;
      const d: Draft = { slot, type: 'Clawback', what: `${u.name} clawed back ${money(cl.amount, L.currency)} of ${L.id}: ${cl.reason}`, rpWhat: 'Clawback', amount: -cl.amount, trigger: cl.date, due: cl.date, period: L.period, year: L.year, term: L.term, currency: L.currency, trace: [step('Clawback', `Recorded by ${cl.by} on ${dayText(cl.date)}: ${cl.reason}. The RP’s share of it is recovered from its next payment.`)] };
      const made = chain('uni', slot, d);
      made.forEach((x) => (x.claws = L.id));
      uniTxs.push(...made);
    });
    // Jovial, 17 Dec: a university line taken back in full: the RP's (and MP's) share of it is Not payable while it
    // isn't paid, and recovered in full once it is
    const clawedAll = (L: Pick<Tx, 'id' | 'amount'> | undefined) => !!L && L.amount > 0 && (state.clawbacks ?? []).filter((c) => c.tx === L.id).reduce((n, c) => n + c.amount, 0) >= L.amount - 0.005;
    /** Is the RP's (`m:`) or MP's (`mp:`) line on a university line paid? */
    const sharePaid = (L: Pick<Tx, 'key'>, pre: 'm:' | 'mp:') => {
      const id = state.ids[lineKey(e.app, 'rp', `${pre}${L.key.slice(`${e.app}|uni|`.length)}`)];
      return !!id && paidRp.has(id);
    };
    const holdWhy = exc.find((x) => x.hold)?.text;
    // due dates and statuses
    const payDays = T?.payDays ?? 0;
    // R202 (Jovial, 27 Nov): a university's own GST, else Settings' rate for its country
    const gstPct = (tr?.gst ?? S.gst?.[u.country]) ?? 0;
    uniTxs.forEach((t) => {
      const fr = state.frozen[t.id];
      const inv = invoiceOf.get(t.id) ?? reissueOf(t.key);
      if (!fr?.final) t.due = inv ? (inv as { due?: string }).due || addDays(inv.date, (inv as { dueDays?: number }).dueDays ?? payDays) : addDays(t.invoiceFrom || t.trigger, payDays);
      t.base.due = t.due;
      t.invoice = inv?.number;
      // E39 (Jovial, 2 Dec): a line on a credit note has no due date, so it's never Overdue
      if ((inv as { credit?: boolean } | undefined)?.credit && t.amount < 0) t.due = '';
      if (t.reverses) {
        t.invoice = t.credited;
        t.due = t.trigger;
      }
      const o = over.get(t.id);
      // an override changes a line not yet kept; a kept line's amount stays, and the difference is an Adjustment (D16)
      // R493 (Suman, 7 Dec): an edit in the month a kept line was invoiced or paid changes it in place, amount included
      if (o && (!fr?.final || o.month)) Object.assign(t, { override: o, amount: (!fr || o.month) && o.amount != null ? o.amount : t.amount, due: o.due ?? t.due });
      if (gstPct && t.amount) t.gst = round2((t.amount * gstPct) / 100, t.currency);
      if (o && o.gst != null && (!fr?.final || o.month)) t.gst = o.gst;
      const got = fullyPaid.has(t.id) ? t.amount : received.get(t.id) ?? 0;
      const off = writtenOff.get(t.id);
      t.received = round2(got, t.currency);
      if (off) t.writtenOff = off.amount;
      if (shortWhy.has(t.id)) t.short = shortWhy.get(t.id);
      // no continuity check (17 Nov): a later study period is invoiced on its date; the university says if the student left
      const held = !!holdWhy;
      if (held) t.heldWhy = holdWhy;
      // Jovial, 8 Dec (Q31): a line reversed by a credit note is settled by it (Paid, as R491), never "Credited"
      if (t.credited) {
        t.creditSettled = true;
        t.nopayWhy = `Reversed by credit note ${t.credited}: a new line takes its place.`;
      }
      t.status = t.credited ? 'Paid' : uniStatus(t, { withdrawn: isHand(t) ? undefined : e.withdrawn, paid: fullyPaid.has(t.id) || !!off || (got > 0 && got >= t.amount - 0.005) || (t.amount < 0 && got < 0 && got <= t.amount + 0.005), part: got > 0, invoiced: !!t.invoice, hold: !!o?.hold || held, today });
      byHand(t);
      // not enrolled yet (17 Nov): a forecast, never ready to invoice
      if (e.estimate && !isHand(t)) {
        t.forecast = true;
        // E28: the application ended, or wasn't enrolled in time: its forecast lines aren't payable
        if (e.ended && (t.status === 'Expected' || t.status === 'Ready to invoice')) {
          t.status = 'Not payable';
          t.nopayWhy = e.ended;
        }
        if (t.status === 'Ready to invoice') t.status = 'Expected';
        if (e.assumed?.length) t.trace = [...(t.trace ?? []), step('Estimate', `The student isn’t enrolled yet. Assumed until Admissions fills it in: ${e.assumed.join(', ')}.`)];
      }
      if (t.type === 'Clawback') t.status = 'Paid';
      // Jovial, 21 Dec (R756, replaces R644): withdrew before an invoiced line's date: nothing credits it automatically; it
      // stays Invoiced, and Finance's T113 task asks to review it and raise a credit note by hand
      if (e.withdrawn && t.invoice && !isHand(t) && !t.credited && !t.adjusts && !t.reverses && t.amount > 0 && (!t.trigger || e.withdrawn < t.trigger) && groupOf0('uni', t.status) === 'progress')
        t.withdrewWhy = `Student withdrew ${dayText(e.withdrawn)}, before ${t.trigger ? `its date (${dayText(t.trigger)})` : 'its date'}: invoiced on ${t.invoice}, so it stays invoiced: review it with the university and raise a credit note if it won’t pay (task T113)`;
      if (t.status === 'Not payable' && e.withdrawn)
        t.nopayWhy = e.ended && e.estimate ? e.ended : e.ended ? `${e.ended}, before ${t.period ? `study period ${t.period}’s ` : 'its '}${(T?.trigger ?? 'trigger date').toLowerCase()}${t.trigger ? ` (${dayText(t.trigger)})` : ''}` : `Student withdrew ${dayText(e.withdrawn)}, before ${t.period ? `study period ${t.period}’s ` : 'its '}${(T?.trigger ?? 'trigger date').toLowerCase()}${t.trigger ? ` (${dayText(t.trigger)})` : ''}${(() => {
          const f = (state.withdrawals ?? []).find((w) => w.app === e.app)?.file;
          return f ? `; proof: ${f.name}, in the application’s Documents` : '';
        })()}`;
      // R105: GSP's own claim window with the university, when its terms have one
      if (T?.claimMonths && !t.invoice && !['Paid', 'Not payable'].includes(t.status)) {
        t.claimEnds = keepMonth(periodEnd(t), T.claimMonths);
        t.claimLapsed = today > t.claimEnds;
        // Jovial, 2 Dec (A10): flagged once the window closes within Settings' days
        t.claimSoon = ctx.claimWarnDays != null && !t.claimLapsed && addDays(today, ctx.claimWarnDays) >= t.claimEnds;
      }
    });
    // QA round 3 (B4, B5): a line and the credit-note lines that take its amount down are one receivable. What's owed is
    // the line less those, less what came in, and including GST what the university pays. A line credited down to
    // nothing is Credited (it counts toward nothing, like a line reversed in full) and its credit-note lines with it; a
    // line paid in full on what's left is Paid, and so are they.
    const onCreditNote = (x: Tx) => x.amount < 0 && !!x.adjusts && !!x.invoice && !!state.invoices.find((i) => i.number === x.invoice)?.credit;
    uniTxs.forEach((x) => {
      if (onCreditNote(x)) x.onCreditNote = true;
      if (x.amount > 0 && !!x.adjusts && !!x.invoice && !!state.invoices.find((i) => i.number === x.invoice)?.creditMore) x.cnMore = true;
    });
    uniTxs.forEach((t) => {
      const rate = t.gst && t.amount ? t.gst / t.amount : 0;
      const grossOf = (n: number) => (Math.abs(n - t.amount) < 0.005 ? round2(t.amount + (t.gst ?? 0), t.currency) : round2(n * (1 + rate), t.currency));
      const parts = grossIn.get(t.id) ?? [];
      t.receivedGross = fullyPaid.has(t.id) ? grossOf(t.amount) : round2(parts.reduce((n, x) => n + (x.gross ?? x.net * (1 + rate)), 0), t.currency);
      const cns = t.adjusts || t.reverses || t.credited || t.amount <= 0 ? [] : uniTxs.filter((x) => x.adjusts === t.id && onCreditNote(x));
      const net = round2(t.amount + cns.reduce((n, x) => n + x.amount, 0), t.currency);
      const settled = groupOf0('uni', t.status) === 'paid' || groupOf0('uni', t.status) === 'none';
      t.owed = settled ? 0 : t.amount < 0 ? round2(t.amount - (t.received ?? 0), t.currency) : Math.max(0, round2(net - (t.received ?? 0), t.currency));
      t.owedGross = settled ? 0 : t.amount < 0 ? grossOf(t.owed) : Math.max(0, round2(grossOf(net) - t.receivedGross, t.currency));
      if (!cns.length || settled || statusSet.has(t.id)) return;
      const cnNos = [...new Set(cns.map((x) => x.invoice!))].join(', ');
      if (net <= 0.005 && !(t.received ?? 0)) {
        // R491 (Suman, 7 Dec): a line credited in full is settled by its credit note: Paid, so it leaves receivables (the
        // minus line nets it to nothing in every total); it was Credited before
        t.status = 'Paid';
        t.creditSettled = true;
        t.nopayWhy = `Settled by credit note ${cnNos}: credited in full, nothing is owed on it.`;
        delete t.withdrewWhy; // Jovial, 17 Dec: a withdrawal's credit note settled it: nothing left to credit
        t.owed = 0;
        t.owedGross = 0;
        cns.forEach((x) => Object.assign(x, { status: 'Paid', creditSettled: true, nopayWhy: `Settles ${t.id} in full.`, owed: 0, owedGross: 0 }));
      } else if ((t.received ?? 0) >= net - 0.005) {
        t.status = 'Paid';
        t.owed = 0;
        t.owedGross = 0;
        cns.forEach((x) => Object.assign(x, { status: 'Paid', owed: 0, owedGross: 0 }));
      }
    });

    // Jovial, 17 Dec (U20): a credit note on a line the university had paid in full is money GSP owes back: Owed to the
    // university, not a receivable (not counted in what's owed to GSP)
    uniTxs.forEach((x) => {
      const t = x.onCreditNote ? uniTxs.find((b) => b.id === x.adjusts) : undefined;
      // Jovial, 17 Dec (demo): paid in full is what was owed before this note (the line less its other credit notes), so an
      // earlier note on the line doesn't hide it
      const before = t ? t.amount + uniTxs.filter((y) => y !== x && y.adjusts === t.id && y.onCreditNote && !y.credited).reduce((n, y) => n + y.amount, 0) : 0;
      if (t && groupOf0('uni', t.status) === 'paid' && !t.creditSettled && (t.received ?? 0) > 0 && (t.received ?? 0) >= before - 0.005 && (groupOf0('uni', x.status) === 'progress' || (groupOf0('uni', x.status) === 'paid' && !x.creditSettled))) Object.assign(x, { status: OWED_UNI, owed: 0, owedGross: 0 });
      // Jovial, 17 Dec: once GSP has refunded it (Mark refunded, a refund record), it's Paid
      const rf = x.status === OWED_UNI ? (state.refunds ?? []).find((r) => r.txs.includes(x.id)) : undefined;
      if (rf) Object.assign(x, { status: 'Paid', refunded: { date: rf.date, ...(rf.ref ? { ref: rf.ref } : {}), by: rf.by }, refundWhy: `Refunded to the university on ${dayText(rf.date)}${rf.ref ? ` · Ref ${rf.ref}` : ''}` });
    });
    // Jovial, 2 Dec: the RP's master partner, its terms when the student starts. "All through the MP": GSP pays only the
    // MP and the RP gets no lines from GSP, unless an RP line on this student was already earned (it never moves).
    const mpOn = mpTermsOn(state, rp, startOf(e));
    const rpKept = Object.values(state.frozen).some((f) => f.app === e.app && f.side === 'rp' && !f.mp) || Object.entries(state.ids).some(([k, id]) => k.startsWith(`${e.app}|rp|`) && !/\|rp\|mp/.test(k) && rpActed.has(id));
    const viaMp = mpOn?.T.model === 'All through the MP' && !rpKept;
    // Jovial, 3 Dec (R281): a line paid less, nothing more coming, carries its short payment: the line itself (edited down
    // while it wasn't exported) or the line invoiced again in place of the one credited
    uniTxs.forEach((t) => {
      if (t.credited || t.reverses) return;
      const sp = shortBy.get(t.id) ?? (t.replaces ? shortBy.get(t.replaces) : undefined);
      if (!sp) return;
      t.shortPaid = sp;
      t.trace = [...(t.trace ?? []), step('Paid less', sp.path === 'edit' ? `${uniName0(sp.uni)} paid ${money(sp.paid, t.currency)} of the ${money(sp.invoiced, t.currency)} invoiced on ${sp.invoice}, and no more is coming (${sp.reason}). It wasn’t in an Export for Xero yet, so the line was edited down to what was paid (${sp.by}, ${dayText(sp.date)}): no credit note.` : `${uniName0(sp.uni)} paid ${money(sp.paid, t.currency)} of the ${money(sp.invoiced, t.currency)} invoiced on ${sp.invoice}, and no more is coming (${sp.reason}). ${sp.invoice} had gone out in an Export for Xero, so ${sp.credit ?? `CN-${sp.invoice}`} credited it in full and this line invoices what was paid${sp.reissue ? ` on ${sp.reissue}` : ''}.`)];
    });
    /** The short payment on the university line an RP line follows, as a share of what was invoiced (R282). */
    const shortOn = (L: Tx | undefined): Tx['reduced'] | undefined => {
      const sp = L?.shortPaid;
      if (!L || !sp || !(sp.invoiced > 0) || sp.paid >= sp.invoiced - 0.005) return undefined;
      return { pct: Math.round((sp.paid / sp.invoiced) * 10000) / 100, paid: sp.paid, invoiced: sp.invoiced, currency: L.currency, line: sp.tx, full: 0 };
    };
    const reducedStep = (r: NonNullable<Tx['reduced']>, cur0: string, now: number) => step('Paid less', `Reduced to ${pct(r.pct)} because the university paid ${money(r.paid, r.currency)} of ${money(r.invoiced, r.currency)} (${r.line}): ${money(round2(r.full, cur0), cur0)} → ${money(round2(now, cur0), cur0)}.`);
    /**
     * Jovial, 3 Dec (R282): a short payment shrinks what the RP (or its MP) gets on that student, all in proportion to what
     * the university paid of what was invoiced: the share lines follow the university line they match (worked out on what
     * was paid, the working says so), and the notice and agreement lines on top (bonus, % of tuition) shrink by the same
     * proportion as the line they follow (study period 1's). A milestone (a count of students) doesn't.
     */
    const shrink = (ds: Draft[], onTop: RegExp) => {
      const top = shortOn(first());
      ds.forEach((d) => {
        if (d.type === 'Recovery') return;
        if (d.matches) {
          const r = shortOn(uniTxs.find((x) => x.id === d.matches));
          if (!r) return;
          const full = r.paid > 0 ? (d.amount * r.invoiced) / r.paid : d.amount;
          d.reduced = { ...r, full: round2(full, d.currency ?? cur) };
          d.trace = [...(d.trace ?? []), reducedStep(d.reduced, d.currency ?? cur, d.amount)];
        } else if (top && onTop.test(d.slot)) {
          const full = d.amount;
          d.amount = (full * top.paid) / top.invoiced;
          d.reduced = { ...top, full: round2(full, d.currency ?? cur) };
          d.trace = [...(d.trace ?? []), reducedStep(d.reduced, d.currency ?? cur, d.amount)];
        }
      });
    };
    // GSP → RP
    const rec = state.records.find((x) => x.rp === e.rp);
    const rpView = rec?.view ?? state.settings.rpView;
    const ag = agreementOn(state, e.rp, startOf(e));
    const onAg = rec && ag ? [...rec.moves, { agreement: rec.agreement, from: rec.from }].filter((m) => m.agreement === ag.id && m.from <= startOf(e)).sort((x, y) => x.from.localeCompare(y.from)).pop() : undefined;
    const rpUsed: NonNullable<AppLines['rpUsed']> = { day: startOf(e), agreement: ag?.id, agreementFrom: onAg?.from, notices: [], mpNotices: [] };
    const rpDone = new Set<string>();
    // D23: a Suspended RP's commission is held. QA r3b (N8): one whose status can't earn (Dormant, say) is held too,
    // never paid, until its status changes; the rule is the RP status data's (RP_STATUS_EARNING)
    const earning = rpEarning(rp?.status);
    let rpHold: string | undefined = earning === 'held' ? `${rp!.name} is ${rp!.status!.toLowerCase()}: its commission is held until it’s reactivated.` : earning === 'none' ? `${rp!.name} is ${rp!.status!.toLowerCase()}: it can’t earn commission while its status is ${rp!.status}.` : undefined;
    if (viaMp) rpNote = `Commission is paid through ${mpNameOf(mpOn!.mp)}.`;
    else if (!ag || !rec) rpNote = `No commission record for ${rp?.name ?? e.rp} yet.`;
    else if ([...rec.moves.map((m) => m.from), rec.from].every((d) => d > startOf(e))) {
      addExc('RP terms not in force', `${rp?.name ?? e.rp}’s commission record starts ${dayText([...rec.moves.map((m) => m.from), rec.from].sort()[0])}, after this intake (${dayText(startOf(e))}). Add the terms that applied then.`);
      rpNote = `${rp?.name ?? e.rp}’s terms aren’t in force for this intake.`;
      rpHold = rpHold ?? 'RP terms not in force';
    } else {
      const A: AgreementTerms = termsAt<AgreementTerms>(ag, startOf(e));
      const covering0 = state.notices.filter((nt) => noticeCovers(nt, e, u, c.level, rp, S.regionGroups));
      // Lav via Suman, 8 Dec: Finance's choice of which covering notices apply to this application
      const pick = (state.noticePicks ?? []).filter((x) => x.app === e.app).slice(-1)[0];
      const covering = pick ? covering0.filter((nt) => pick.notices.includes(nt.id)) : covering0;
      rpUsed.notices = covering.map((nt) => nt.id);
      rpUsed.covering = covering0.map((nt) => nt.id);
      if (pick) rpUsed.picked = { by: pick.by, at: pick.at, why: pick.why };
      const shareN = covering
        .filter((nt) => nt.benefit === 'Share' || nt.benefit === 'Tiered share' || nt.benefit === 'Share plus amount per enrolment')
        // a notice listing the RP beats a region-wide one; then the higher share
        .sort((x, y) => (y.rps.length ? 1 : 0) - (x.rps.length ? 1 : 0) || (y.share ?? y.bands[0]?.pct ?? 0) - (x.share ?? x.bands[0]?.pct ?? 0));
      const boxed = (x: Enrolment) => {
        const px = pre.get(x.app);
        if (!px) return false;
        const rpx = rpOf.get(x.rp);
        const n0 = state.notices
          .filter((nt) => noticeCovers(nt, x, px.uni, px.level, rpx, S.regionGroups) && (nt.benefit === 'Share' || nt.benefit === 'Tiered share' || nt.benefit === 'Share plus amount per enrolment'))
          .sort((a, b) => (b.rps.length ? 1 : 0) - (a.rps.length ? 1 : 0))[0];
        return !!n0 && !countsToTier(n0);
      };
      // the RP's count (Q43): its payable students in the agreement's window, not in a notice's separate box
      const periodSame = (x: Enrolment) => x.rp === e.rp && !boxed(x) && windowOf(x, A.countedPer, A.yearStart ?? 1) === windowOf(e, A.countedPer, A.yearStart ?? 1);
      const n = ordinal(e, periodSame);
      const own = rec.ownFlat != null;
      let share = own ? rec.ownFlat! : A.shareType === 'Flat' ? A.share ?? 0 : bandFor(A.bands, n)?.pct ?? 0;
      const rpSteps: Step[] = [step('Standard terms', own ? `${rp?.name ?? e.rp}’s own flat share: ${pct(share)}.` : A.shareType === 'Flat' ? `${ag.name}: ${pct(share)} flat.` : `${ag.name}: ${bandsTxt(A.bands)}, counted per ${windowWords(A.countedPer as never, A.yearStart ?? 1)}. This student is enrolment ${n} of the window: ${pct(share)}.`)];
      // retrospective: the band the RP's count has reached by today raises every earlier enrolment in the period;
      // "top band only": only once the count reaches the top band
      const countNow = all.filter((x) => periodSame(x) && payable(x) && x.enrolled <= today).length;
      const top = A.bands[A.bands.length - 1];
      const retroOn = !own && A.shareType !== 'Flat' && A.retro && (!A.retroTop || (top && countNow >= top.from));
      let reached = retroOn ? bandFor(A.bands, countNow)?.pct ?? share : share;
      let from = '';
      const nt0 = shareN[0];
      if (nt0) {
        const covered = (x: Enrolment) => {
          const cx = courseOf(x);
          const ux = cx && uniOf.get(cx.uni);
          return !!ux && noticeCovers(nt0, x, ux, cx.level, rpOf.get(x.rp), S.regionGroups);
        };
        // a tiered notice counts like an agreement: by enrolment date, and retrospective when it says so (Q57)
        const count = nt0.retro ? all.filter((x) => covered(x) && payable(x) && x.enrolled <= today).length : ordinal(e, covered);
        const s = nt0.benefit === 'Tiered share' ? bandFor(nt0.bands, count)?.pct ?? 0 : nt0.share ?? 0;
        // Jovial, 17 Dec: a notice's share replaces the agreement's share (it doesn't add on); a tiered one may keep its
        // students out of the RP's own tier. Share plus amount: the % replaces, the amount is its own line on top
        const was = share;
        share = s;
        reached = s;
        from = nt0.name;
        rpSteps.push(step('Notice', `${nt0.name}: the RP’s share is ${pct(s)} of GSP’s commission, in place of the agreement’s ${pct(was)}.${countsToTier(nt0) ? '' : ' Its students don’t count toward the RP’s own tier.'}`));
      }
      // Jovial, 14 Dec (late): a % of tuition notice is paid alone: the RP gets the notice's % of the tuition fee and no
      // agreement commission on that student (no share of GSP's lines, no agreement bonus)
      // Jovial, 15 Dec: only one % of tuition notice applies (one naming the RP, then the higher %, then the first issued)
      const tpPick = tuitionNoticeFor(covering0, u.id, e.rp);
      const tpAlone = tpPick.win;
      tpPick.lost.forEach((nt) => tpLost.set(nt.id, `only one % of tuition notice applies; ${tpAlone!.name} does (${tpPick.why})`));
      if (tpAlone && tpPick.lost.length) rpSteps.push(step('One % of tuition notice', `${tpPick.lost.length + 1} % of tuition notices cover this student: ${tpAlone.name} applies because ${tpPick.why}. ${tpPick.lost.map((x) => x.name).join(', ')}: not applied.`));
      if (tpAlone) {
        share = 0;
        reached = 0;
        from = tpAlone.name;
        rpSteps.push(step('Notice', `${tpAlone.name} pays ${pct(tuitionPctAt(tpAlone, u.id, c.area) ?? 0)} of the tuition fee in place of the RP’s agreement: no share of GSP’s commission on this student.`));
      }
      // after the first year (annuity): the RP's own %, else Settings' rule
      const ann = tpAlone ? 0 : rec.annuityPct ?? (S.annuity?.rule === 'Flat %' ? S.annuity.pct ?? 0 : S.annuity?.rule === 'None' ? 0 : null);
      const agName = from ? `notice: ${from}` : own ? 'own flat share' : ag.name;
      summary.rpShare = tpAlone ? `${pct(tuitionPctAt(tpAlone, u.id, c.area) ?? 0)} of the tuition fee` : `${pct(share)} of GSP’s base commission`;
      summary.rpShareWhy = own ? 'its own flat share' : from ? `notice ${from}` : A.shareType === 'Flat' ? `${ag.name}, flat` : `${ag.name}, band of enrolment ${n}${retroOn && reached > share ? ` (raised to ${pct(reached)} by the retrospective band)` : ''}`;
      summary.rpTerms = from ? `Notice: ${from}` : own ? 'Own flat share' : A.shareType === 'Flat' ? ag.name : `${ag.name}, enrolment ${n} in ${windowWords(A.countedPer as never, A.yearStart ?? 1)}`;
      summary.rpLater = ann != null ? `${pct(ann)} after year 1` : undefined;
      const drafts: Draft[] = [];
      uniTxs.forEach((tA) => {
        // a credited line isn't owed (17 Nov): the line that took its place carries the RP's share
        if (tA.credited) return;
        const t0 = followUni(tA, uniTxs, e.app, 'm:', state);
        if (!t0) return;
        // a university line paid short (Q44): the RP's line is its share of what came in, until the rest comes or is written off
        const t = (!!t0.writtenOff || (t0.received ?? 0) > 0 && (t0.received ?? 0) < t0.amount - 0.005) && t0.amount > 0 ? { ...t0, amount: t0.received ?? 0 } : t0;
        const slot = t.key.slice(`${e.app}|uni|`.length);
        // what the university line is at heart: an Adjustment counts as what it adjusts
        const kind = t.type === 'Adjustment' ? uniTxs.find((x) => x.id === t.adjusts)?.type ?? t.type : t.type;
        const later = (t.year ?? 1) > 1;
        // a retrospective band reached raises the line itself while it isn't kept yet (the sandbox's rule); once it's
        // invoiced or paid, the rise is its own Tier top-up line
        const keptId = state.ids[lineKey(e.app, 'rp', `m:${slot}`)];
        const kept = !!keptId && !!state.frozen[keptId];
        // Jovial, 17 Dec: a notice that came to cover the application (saved) after this line was kept doesn't touch it
        const ntNow = tpAlone ?? nt0;
        if (kept && ntNow && (ntNow.updated?.at ?? 0) > state.frozen[keptId].at) keepAsIs.set(`m:${slot}`, ntNow.name);
        const raise = !later && reached > share && !kept;
        const sh = later && ann != null ? ann : raise ? reached : share;
        // GSP's Tier bonus (what GSP's tier with the university unlocks) is GSP's alone: the RP gets only what its own
        // contract gives, its share of the base course commission at its own band (Jovial, 11 Nov; reverses Q70)
        if (kind === 'Tier bonus') return;
        if (kind === 'Course commission') {
          const pr = t.period;
          const label = `Study period ${pr} commission`;
          // Jovial, 17 Dec (B20, Nesil's credit note): a Less credit note once the RP line is kept: the RP's share is a Recovery
          // (its own slot, cn:, so the kept line's chain doesn't count it as one of its adjustments)
          if (sh > 0 && t.onCreditNote) drafts.push({ slot: `cn:${slot}`, type: 'Recovery', what: `Recovery: ${pct(sh)} of credit note ${t.invoice} on ${t.adjusts}, ${money(-t.amount, cur)}`, rpWhat: `Recovery: ${u.name}’s credit note on this student`, amount: (t.amount * sh) / 100, trigger: t.trigger, due: t.trigger, period: pr, year: t.year, term: t.term, matches: t.id, trace: [...rpSteps, step('Recovery', `${u.name}’s credit note ${t.invoice} takes ${money(-t.amount, cur)} off ${t.adjusts}, whose RP line is already kept. The RP’s ${pct(sh)}, ${money(round2((-t.amount * sh) / 100, cur), cur)}, is set against its next payment.`)] });
          else if (sh > 0) drafts.push({ fee: t.fee, slot: `${t.cnMore ? 'cn' : 'm'}:${slot}`, type: t.type, what: `${t.type === 'Adjustment' ? `Adjustment to ${t.adjusts}, ` : ''}${label}: ${pct(sh)} of GSP’s ${money(t.amount, cur)} (${later && ann != null ? 'after year 1' : agName})`, rpWhat: t.type === 'Adjustment' ? `${label}, adjusted` : label, amount: (t.amount * sh) / 100, trigger: t.trigger, period: pr, year: t.year, term: t.term, matches: t.id, trace: [...rpSteps, ...(raise ? [step('Retrospective band', `The RP’s count reached ${countNow} enrolments in the window: every enrolment in it is at ${pct(reached)}.`)] : []), ...(later && ann != null ? [step('After the first year', `The RP’s share after year 1: ${pct(ann)}${rec.annuityPct != null ? ' (its own)' : ` (Settings: ${S.annuity.rule})`}.`)] : []), step('GSP’s line', `${money(t.amount, cur)} × ${pct(sh)} = ${money(round2((t.amount * sh) / 100, cur), cur)}.`)] });
          if (reached > share && !later && kept) drafts.push({ fee: t.fee, slot: `rt:${slot}`, type: 'Tier top-up', what: `${label}: retrospective band, ${pct(share)} → ${pct(reached)} of ${money(t.amount, cur)}`, rpWhat: `Tier top-up, study period ${pr}`, amount: (t.amount * (reached - share)) / 100, trigger: t.trigger, period: pr, year: t.year, term: t.term, matches: t.id, trace: [...rpSteps, step('Tier top-up', `The RP’s count reached ${pct(reached)} (${countNow} enrolments): every earlier enrolment in the window is raised. ${money(t.amount, cur)} × (${pct(reached)} − ${pct(share)}).`)] });
        } else if (kind === 'Clawback') {
          // R106: the RP gives back its share of what the university took back: what was shared with it on that line
          const L = uniTxs.find((x) => x.id === t.claws);
          const lk = L?.type === 'Adjustment' ? uniTxs.find((x) => x.id === L.adjusts)?.type : L?.type;
          const shL = !L ? 0 : lk === 'Course commission' ? ((L.year ?? 1) > 1 && ann != null ? ann : share) : 0;
          const cl = (state.clawbacks ?? []).find((c) => `cb:${c.id}` === slot);
          // Jovial, 17 Dec: taken back in full: nothing to recover while the RP's line isn't paid (it's Not payable);
          // once paid, the whole of what the RP was paid on it
          const all = clawedAll(L);
          const paidL = L && all ? sharePaid(L, 'm:') : null;
          // Jovial, 18 Dec: a % of tuition notice paid in place of the share: a clawback on year 1 takes back the same
          // proportion of the RP's % of tuition line; all of year 1 taken back: the whole line if paid (else Not payable)
          if (L && tpAlone && lk === 'Course commission' && (L.year ?? 1) <= 1) {
            const y1 = uniTxs.filter((x) => x.type === 'Course commission' && (x.year ?? 1) <= 1 && x.amount > 0 && !x.reverses);
            const y1Sum = y1.reduce((n, x) => n + x.amount, 0);
            const tpV = (round2((e.fees?.tuition ?? 0) - netOff(e.fees), cur) * (tuitionPctAt(tpAlone, u.id, c.area) ?? 0)) / 100;
            const tpId = state.ids[lineKey(e.app, 'rp', `tp:${tpAlone.id}`)];
            const tpPaid = !!tpId && paidRp.has(tpId);
            const allY1 = y1.length > 0 && y1.every((x) => clawedAll(x));
            if (y1Sum > 0 && tpV > 0 && (!allY1 || tpPaid))
              drafts.push({ slot: `rtp:${slot}`, type: 'Recovery', what: `Recovery: ${tpAlone.name}, ${money(-t.amount, cur)} of ${money(round2(y1Sum, cur), cur)} taken back on year 1`, rpWhat: `Recovery: ${u.name} took back commission on this student${cl ? ` (${cl.reason})` : ''}`, amount: -(tpV * Math.min(1, -t.amount / y1Sum)), trigger: t.trigger, due: t.trigger, period: L.period, year: L.year, term: L.term, matches: t.id, trace: [step('Recovery', `${u.name} took back ${money(-t.amount, cur)} of GSP’s year 1 commission (${money(round2(y1Sum, cur), cur)}): the RP gives back the same share of its ${tpAlone.name} line (${money(round2(tpV, cur), cur)}).`)] });
          }
          if (L && shL > 0 && (!all || paidL))
            drafts.push({ slot: `rc:${slot}`, type: 'Recovery', what: `Recovery: ${pct(shL)} of ${L.id}’s clawback, ${money(-t.amount, cur)}`, rpWhat: `Recovery: ${u.name} took back commission on this student${cl ? ` (${cl.reason})` : ''}`, amount: (t.amount * shL) / 100, trigger: t.trigger, due: t.trigger, period: L.period, year: L.year, term: L.term, matches: t.id, trace: [...rpSteps, step('Recovery', `${u.name} clawed back ${money(-t.amount, cur)} of ${L.id}. The RP’s share of that line was ${pct(shL)}: ${money(round2((-t.amount * shL) / 100, cur), cur)} is set against its next payment. No time limit.`)] });
        }
        // Jovial, 16 Dec: promotions, additional commission and the university's bonuses are GSP's alone: the RP shares none of them
        // a university's bonus to GSP is GSP's alone (9 Nov)
      });
      const firstT = first();
      // the RP's own bonuses: its agreement's and its notices', whether or not GSP meets a university's tier
      // Jovial, 8 Dec: a notice Finance didn't choose keeps its line, Not payable (byHand says why)
      // Jovial, 18 Dec (Vietnam bonus: "cannot be combined with any other bonus"): one bonus notice per student: a notice
      // naming the RP, then the higher amount, then the one issued first; a bonus can have its own amount per destination
      const bonusNts = covering0.filter((nt) => nt.benefit === 'Bonus per enrolment' && bonusAmountIn(nt, u.country) != null);
      const bonusWin = [...bonusNts].sort((a, b) => Number(b.rps.includes(e.rp)) - Number(a.rps.includes(e.rp)) || (bonusAmountIn(b, u.country) ?? 0) - (bonusAmountIn(a, u.country) ?? 0) || (a.issued?.at ?? a.created.at) - (b.issued?.at ?? b.created.at))[0];
      const bonusLost = bonusNts.filter((nt) => nt !== bonusWin);
      covering0
        .filter((nt) => nt === bonusWin || (nt.benefit === 'Share plus amount per enrolment' && nt === nt0))
        .forEach((nt) => {
          const amt = nt.benefit === 'Bonus per enrolment' ? bonusAmountIn(nt, u.country) ?? 0 : nt.amount ?? 0;
          const byDest = (nt.amountByDest ?? []).some((r) => r.dest === u.country);
          drafts.push({ slot: `nt:${nt.id}`, type: 'Bonus', what: `Notice: ${nt.name}`, rpWhat: `Notice: ${nt.name}`, amount: amt, trigger: firstT?.trigger ?? e.enrolled, notice: nt.id, currency: nt.currency || undefined, trace: [step('Notice', `${nt.name}: ${money(amt, nt.currency || cur)} per enrolment${byDest ? ` (its amount in ${u.country})` : ''}, ${nt.currency ? 'in the notice’s currency' : 'in the university’s currency'}. Paid on top of the RP’s agreement.`), ...(nt === bonusWin && bonusLost.length ? [step('One bonus per student', `${bonusLost.map((x) => x.name).join(', ')} also ${bonusLost.length === 1 ? 'covers' : 'cover'} this student; only one bonus is paid: ${nt.name}.`)] : [])] });
        });
      // % of tuition (the sandbox's RP7): its own line, in place of the RP's agreement (14 Dec, late)
      covering0
        .filter((nt) => nt.benefit === '% of tuition' && tuitionPctAt(nt, u.id, c.area) != null)
        .forEach((nt) => {
          // Jovial, 30 Nov: the university's own % when the notice gives it one, else the notice's
          const tp = tuitionPctAt(nt, u.id, c.area) ?? 0;
          const own = (nt.tuitionByUni ?? []).some((r) => r.uni === u.id);
          const v = (round2((e.fees?.tuition ?? 0) - netOff(e.fees), cur) * tp) / 100;
          // Jovial, 17 Dec: the notice came after the RP's line for the same study period was kept (requested, invoiced or
          // paid): that line stays, and the notice pays only the difference, if any (nothing is taken back)
          const was = nt === tpAlone ? keptBefore(firstT?.period) : null;
          const pay = was ? round2(v - was.sum, cur) : v;
          if (was && pay < 0.01) return;
          const diffStep = was ? [step('The difference', `${nt.name} pays ${money(round2(v, cur), cur)} in place of the agreement’s ${money(was.sum, cur)} already ${was.paid ? 'paid' : 'requested'} (${was.ids.join(', ')}): the difference, ${money(pay, cur)}.`)] : [];
          // Q151 (Jovial, 16 Nov): if the RP gets more than GSP earns on a student, it gets more: no exception
          drafts.push({ fee: round2((e.fees?.tuition ?? 0) - netOff(e.fees), cur), slot: `tp:${nt.id}`, type: 'Bonus', what: `${nt.name}: ${pct(tp)} of the tuition fee${was ? `, less ${was.ids.join(', ')}` : ''}`, rpWhat: `Notice: ${nt.name}`, amount: pay, trigger: firstT?.trigger ?? e.enrolled, notice: nt.id, trace: [...diffStep, step('Promotion on tuition',`${nt.name}: ${pct(tp)} of the student’s final tuition fee${own ? ` (${u.name}’s own rate in the notice)` : ''}. Paid in place of the RP’s agreement commission.`), ...(tpLost.has(nt.id) ? [step('Notice not applied', `Not payable: ${tpLost.get(nt.id)}.`)] : tpPick.lost.length ? [step('The notice that applies', `${nt.name} applies because ${tpPick.why}; ${tpPick.lost.map((x) => x.name).join(', ')} ${tpPick.lost.length === 1 ? 'isn’t' : 'aren’t'} applied.`)] : [])] });
        });
      (tpAlone ? [] : A.bonuses ?? []).forEach((b) => {
        if (b.when === 'Every enrolment' || n === b.nth) drafts.push({ slot: `ab:${b.id}`, type: 'Bonus', what: `${b.desc} (${ag.name})${b.when === 'Every enrolment' ? '' : `: enrolment ${b.nth}`}`, rpWhat: `Bonus: ${b.desc}`, amount: b.amount, trigger: firstT?.trigger ?? e.enrolled, currency: b.currency || undefined, trace: [step('Agreement bonus', `${b.desc}: ${money(b.amount, b.currency || cur)}${b.when === 'Every enrolment' ? ' on every enrolment' : `, on the ${b.nth}th enrolment GSP is paid for in the window`}.`)] });
      });
      shrink(drafts, /^(nt|tp|ab):/);
      // Jovial, 2 Dec: an MP "on top", taken from the RP's share: the RP's line drops by the MP's %
      if (mpOn?.T.model === 'MP on top' && mpOn.T.fromRp)
        drafts.forEach((d) => {
          const L = d.matches ? uniTxs.find((x) => x.id === d.matches) : undefined;
          if (!L || d.type === 'Recovery' || d.slot.startsWith('rt:')) return;
          const kindL = L.type === 'Adjustment' ? uniTxs.find((x) => x.id === L.adjusts)?.type : L.type;
          const m = kindL === 'Additional commission' ? mpOn.T.addl ?? mpOn.T.share : mpOn.T.share;
          const base0 = (!!L.writtenOff || (L.received ?? 0) > 0 && (L.received ?? 0) < L.amount - 0.005) && L.amount > 0 ? L.received ?? 0 : L.amount;
          const cut = Math.min(d.amount, (base0 * m) / 100);
          d.amount -= cut;
          d.trace = [...(d.trace ?? []), step('Master partner', `${mpNameOf(mpOn.mp)}’s ${pct(m)} comes out of the RP’s share: ${money(round2(cut, cur), cur)} less.`)];
        });
      drafts.forEach((d) => {
        rpDone.add(lineKey(e.app, 'rp', d.slot));
        rpTxs.push(...chain('rp', d.slot, d));
      });
    }
    // Jovial, 2 Dec: the master partner's own lines (model A in place of the RP's, model B beside them)
    if (mpOn && (viaMp || mpOn.T.model === 'MP on top')) {
      const M = mpOn.T;
      const mpId = mpOn.mp;
      const mpName = mpNameOf(mpId);
      const underMp = (x: Enrolment) => rpOf.get(x.rp)?.mp === mpId;
      const mpCovering = state.notices.filter((nt) => noticeCoversMp(nt, e, u, c.level, mpId));
      rpUsed.mpNotices = mpCovering.map((nt) => nt.id);
      const isShareN = (nt: Notice) => nt.benefit === 'Share' || nt.benefit === 'Tiered share' || nt.benefit === 'Share plus amount per enrolment';
      const ntM = mpCovering.filter(isShareN).sort((x, y) => (y.share ?? y.bands[0]?.pct ?? 0) - (x.share ?? x.bands[0]?.pct ?? 0))[0];
      let msh = M.share;
      const mSteps: Step[] = [step('Master partner', `${mpName}: ${M.model === 'All through the MP' ? `all commission on its RPs’ students goes to the MP (${rp?.name ?? e.rp} gets no lines from GSP)` : 'its own line, on top of the RP’s'}, ${pct(M.share)} flat of what GSP earns.`)];
      if (ntM) {
        // a tiered notice to an MP counts the enrolments of all its RPs
        const covered = (x: Enrolment) => {
          const cx = courseOf(x);
          const ux = cx && uniOf.get(cx.uni);
          return underMp(x) && !!ux && noticeCoversMp(ntM, x, ux, cx.level, mpId);
        };
        const count = ntM.retro ? all.filter((x) => covered(x) && payable(x) && x.enrolled <= today).length : ordinal(e, covered);
        const sN = ntM.benefit === 'Tiered share' ? bandFor(ntM.bands, count)?.pct ?? 0 : ntM.share ?? 0;
        // Jovial, 17 Dec: a notice's share replaces the terms' share, as an RP's notice does
        const wasM = msh;
        msh = sN;
        mSteps.push(step('Notice', `${ntM.name} (issued to ${mpName}): the MP’s share is ${pct(sN)}, in place of its terms’ ${pct(wasM)}. It changes only the MP’s line.`));
      }
      const mpDrafts: Draft[] = [];
      uniTxs.forEach((tA) => {
        if (tA.credited) return;
        const t0 = followUni(tA, uniTxs, e.app, 'mp:', state);
        if (!t0) return;
        const t = (!!t0.writtenOff || (t0.received ?? 0) > 0 && (t0.received ?? 0) < t0.amount - 0.005) && t0.amount > 0 ? { ...t0, amount: t0.received ?? 0 } : t0;
        const slot = t.key.slice(`${e.app}|uni|`.length);
        const kind = t.type === 'Adjustment' ? uniTxs.find((x) => x.id === t.adjusts)?.type ?? t.type : t.type;
        // Jovial, 16 Dec: promotions and additional commission are GSP's alone: the MP shares course commission only
        if (kind === 'Course commission') {
          if (msh > 0 && t.onCreditNote) mpDrafts.push({ slot: `mpcn:${slot}`, mp: mpId, type: 'Recovery', what: `Recovery (MP ${mpName}): ${pct(msh)} of credit note ${t.invoice} on ${t.adjusts}, ${money(-t.amount, cur)}`, rpWhat: `Recovery: ${u.name}’s credit note on this student`, amount: (t.amount * msh) / 100, trigger: t.trigger, due: t.trigger, period: t.period, year: t.year, term: t.term, matches: t.id, trace: [...mSteps, step('Recovery', `${u.name}’s credit note ${t.invoice} takes ${money(-t.amount, cur)} off ${t.adjusts}: the MP gives back ${pct(msh)}.`)] });
          else if (msh > 0) mpDrafts.push({ slot: `${t.cnMore ? 'mpcn' : 'mp'}:${slot}`, mp: mpId, type: t.type, what: `${mpName} (MP): ${pct(msh)} of GSP’s ${money(t.amount, cur)}`, rpWhat: `Study period ${t.period} commission`, amount: (t.amount * msh) / 100, trigger: t.trigger, period: t.period, year: t.year, term: t.term, matches: t.id, trace: [...mSteps, step('GSP’s line', `${money(t.amount, cur)} × ${pct(msh)} = ${money(round2((t.amount * msh) / 100, cur), cur)}.`)] });
        } else if (kind === 'Clawback') {
          // recover from whoever was paid: the MP its share of the line the university took back
          const L = uniTxs.find((x) => x.id === t.claws);
          const lk = L?.type === 'Adjustment' ? uniTxs.find((x) => x.id === L.adjusts)?.type : L?.type;
          const shL = !L ? 0 : lk === 'Course commission' ? msh : 0;
          const all = clawedAll(L);
          const paidL = L && all ? sharePaid(L, 'mp:') : null;
          if (L && shL > 0 && (!all || paidL)) mpDrafts.push({ slot: `mprc:${slot}`, mp: mpId, type: 'Recovery', what: `Recovery (MP ${mpName}): ${pct(shL)} of ${L.id}’s clawback, ${money(-t.amount, cur)}`, rpWhat: `Recovery: ${u.name} took back commission on this student`, amount: (t.amount * shL) / 100, trigger: t.trigger, due: t.trigger, period: L.period, year: L.year, term: L.term, matches: t.id, trace: [...mSteps, step('Recovery', `${u.name} clawed back ${money(-t.amount, cur)} of ${L.id}: the MP gives back ${pct(shL)}.`)] });
        }
      });
      const firstM = first();
      mpCovering
        .filter((nt) => nt.benefit === 'Bonus per enrolment' || (nt.benefit === 'Share plus amount per enrolment' && nt === ntM))
        .forEach((nt) => mpDrafts.push({ slot: `mpnt:${nt.id}`, mp: mpId, type: 'Bonus', what: `${mpName} (MP), notice: ${nt.name}`, rpWhat: `Notice: ${nt.name}`, amount: (nt.benefit === 'Bonus per enrolment' ? bonusAmountIn(nt, u.country) : nt.amount) ?? 0, trigger: firstM?.trigger ?? e.enrolled, notice: nt.id, currency: nt.currency || undefined, trace: [step('Notice', `${nt.name}, issued to ${mpName}: ${money(nt.amount ?? 0, nt.currency || cur)} per enrolment of its RPs.`)] }));
      mpCovering
        .filter((nt) => nt.benefit === '% of tuition' && tuitionPctAt(nt, u.id, c.area) != null)
        .forEach((nt) => {
          const tp = tuitionPctAt(nt, u.id, c.area) ?? 0;
          mpDrafts.push({ slot: `mptp:${nt.id}`, mp: mpId, type: 'Bonus', what: `${mpName} (MP), ${nt.name}: ${pct(tp)} of the tuition fee`, rpWhat: `Notice: ${nt.name}`, amount: (round2((e.fees?.tuition ?? 0) - netOff(e.fees), cur) * tp) / 100, trigger: firstM?.trigger ?? e.enrolled, notice: nt.id, trace: [step('Promotion on tuition', `${nt.name}, issued to ${mpName}: ${pct(tp)} of the student’s final tuition fee.`)] });
        });
      // a milestone notice issued to an MP counts the enrolments GSP was paid for across all its RPs
      state.notices
        .filter((nt) => nt.benefit === 'Milestone' && noticeCoversMp(nt, e, u, c.level, mpId))
        .forEach((nt) => {
          const paidFor = all
            .filter((x) => {
              const px = pre.get(x.app);
              return underMp(x) && !!px && noticeCoversMp(nt, x, px.uni, px.level, mpId) && !!firstPaidOn(x.app);
            })
            .sort((x, y) => (firstPaidOn(x.app) + x.app).localeCompare(firstPaidOn(y.app) + y.app));
          (nt.milestones ?? []).forEach((m) => {
            if (paidFor.length < m.count) return void progress.push({ name: `${nt.name} milestone (${mpName})`, have: paidFor.length, need: m.count });
            if (paidFor[m.count - 1].app !== e.app) return;
            mpDrafts.push({ slot: `mpms:${nt.id}:${m.count}`, mp: mpId, type: 'Bonus', what: `${mpName} (MP), ${nt.name}: milestone of ${m.count} paid enrolments across its RPs`, rpWhat: `Milestone: ${nt.name}`, amount: m.amount, trigger: firstPaidOn(e.app), notice: nt.id, currency: nt.currency || undefined, trace: [step('Milestone', `${nt.name}, issued to ${mpName}: ${m.count} enrolments of its RPs GSP has been paid for → ${money(m.amount, nt.currency || cur)}.`)] });
          });
        });
      shrink(mpDrafts, /^(mpnt|mptp):/);
      mpDrafts.forEach((d) => {
        rpDone.add(lineKey(e.app, 'rp', d.slot));
        rpTxs.push(...chain('rp', d.slot, d));
      });
    }
    // milestones (the sandbox's N07): a lump sum on the enrolment that reaches each count GSP has been paid for, even after the notice ends
    state.notices
      .filter((nt) => nt.benefit === 'Milestone' && !viaMp && rp && noticeCovers(nt, e, u, c.level, rp, S.regionGroups))
      .forEach((nt) => {
        const paidFor = all
          .filter((x) => {
            const px = pre.get(x.app);
            return x.rp === e.rp && !!px && noticeCovers(nt, x, px.uni, px.level, rpOf.get(x.rp), S.regionGroups) && !!firstPaidOn(x.app);
          })
          .sort((x, y) => (firstPaidOn(x.app) + x.app).localeCompare(firstPaidOn(y.app) + y.app));
        (nt.milestones ?? []).forEach((m) => {
          if (paidFor.length < m.count) return void progress.push({ name: `${nt.name} milestone`, have: paidFor.length, need: m.count });
          if (paidFor[m.count - 1].app !== e.app) return;
          const slot = `ms:${nt.id}:${m.count}`;
          rpDone.add(lineKey(e.app, 'rp', slot));
          rpTxs.push(...chain('rp', slot, { slot, type: 'Bonus', what: `${nt.name}: milestone of ${m.count} paid enrolments`, rpWhat: `Milestone: ${nt.name}`, amount: m.amount, trigger: firstPaidOn(e.app), notice: nt.id, currency: nt.currency || undefined, trace: [step('Milestone', `${nt.name}: ${m.count} enrolments GSP has been paid for → ${money(m.amount, nt.currency || cur)}. This student was number ${m.count} (paid ${dayText(firstPaidOn(e.app))}). Due once GSP is paid, even after the notice ends.`)] }));
        });
      });
    (state.manual ?? []).filter((m) => m.app === e.app && m.side === 'rp').forEach((m) => {
      const d = manualDraft(m);
      rpDone.add(lineKey(e.app, 'rp', d.slot));
      rpTxs.push(...chain('rp', d.slot, d));
    });
    rpTxs.push(...leftovers('rp', rpDone));
    const rpHeld = rpHold ?? holdWhy;
    // Jovial, 22 Dec (R891): a GSP → RP line added by hand takes its Pay within days from the RP's current agreement
    // (today's), linked to an application or not; every other RP line keeps the agreement at the course start
    const agNow = agreementOn(state, e.rp, today);
    const payDaysNow = agNow ? termsAt<AgreementTerms>(agNow, today).payDays : 0;
    rpTxs.forEach((t) => statusRp(t, t.mp && mpOn ? mpOn.T.payDays : isHand(t) ? payDaysNow : ag ? termsAt<AgreementTerms>(ag, startOf(e)).payDays : 0));
    function statusRp(t: Tx, payDaysRp: number) {
      const fr = state.frozen[t.id];
      const inv = rpInv.get(t.id);
      // Suman, 18 Nov: Finance can move an RP line to follow another university line (its bill number and when it's due)
      const fol = [...(state.follows ?? [])].reverse().find((f) => f.tx === t.id && uniTxs.some((x) => x.id === f.uni));
      if (fol) {
        t.matches = fol.uni;
        t.followsWhy = `${fol.by}: ${fol.reason}`;
      }
      // Jovial, 22 Dec (R866): a line added by hand on the RP side follows no university line (unless Finance moved it to
      // follow one): it's due on its own date, payable from then
      const own = isHand(t) && !t.matches;
      const anchor = (t.matches ? uniTxs.find((x) => x.id === t.matches) : undefined) ?? (own ? undefined : first());
      // R282: a line kept since a short payment still says it was reduced (its working was frozen with it)
      if (!t.reduced && t.type !== 'Recovery' && !t.adjusts && (t.matches || /\|rp\|(nt|tp|ab|mpnt|mptp):/.test(t.key))) {
        const L = t.matches ? uniTxs.find((x) => x.id === t.matches) : first();
        const r = shortOn(L);
        if (r && (!fr || fr.at >= L!.shortPaid!.at)) t.reduced = { ...r, full: r.paid > 0 ? round2((t.amount * r.invoiced) / r.paid, t.currency) : t.amount };
      }
      // the bill number: the university invoice it follows, under the bill prefix (a notice bonus has none)
      if (t.matches && anchor?.invoice) t.bill = billOf(anchor.invoice, S);
      // Jovial, 21 Dec (R823): an approved invoice carries the payment due date Finance confirmed on Approve
      if (!fr?.final) t.due = inv?.state === 'Approved' && inv.due ? inv.due : inv?.state === 'Approved' && inv.decided ? addDays(iso(inv.decided.at), payDaysRp) : anchor?.due ? addDays(anchor.due, payDaysRp) : own && t.trigger ? addDays(t.trigger, payDaysRp) : '';
      t.base.due = t.due;
      if (!fr) t.trigger = anchor?.trigger ?? t.trigger;
      t.invoice = inv?.file.name;
      t.rpInvoice = inv?.id ?? sentBack.get(t.id)?.id;
      t.requested = requestedOn.get(t.id);
      t.rpKind = rpKindShown(rpView, t, rpTxs);
      const o = over.get(t.id);
      if (o && (!fr?.final || o.month)) Object.assign(t, { override: o, amount: (!fr || o.month) && o.amount != null ? o.amount : t.amount, due: o.due ?? t.due });
      if (rpHeld) t.heldWhy = rpHeld;
      // a withdrawn student earns the RP no bonus (D28); a milestone counts students GSP was paid for, so it stands
      const noBonus = t.type === 'Bonus' && !!e.withdrawn && !t.key.includes('|ms:');
      // Jovial, 17 Dec (demo): an RP line is Ready to request only once GSP has its money (rule 10.2): a More credit note's
      // share waits for its own plus line (no "at once"); an RP line not kept that followed a More note waits for it too
      const moreDue = !fr && anchor && t.matches === anchor.id && !anchor.adjusts ? uniTxs.find((x) => x.adjusts === anchor.id && x.amount > 0 && !x.credited && !x.cnMore && groupOf0('uni', x.status) !== 'paid' && groupOf0('uni', x.status) !== 'none') : undefined;
      // Jovial, 22 Dec (R861): a plain Less credit note never changes an RP or MP line, even one that takes the university
      // line to nothing (settled by it): only a line reversed and invoiced again (credited) leaves its RP line Not payable
      t.status = noBonus && !paidRp.has(t.id) ? 'Not payable' : rpStatus({ uni: own ? ownUni(t.trigger, today) : anchor?.creditSettled && anchor.credited ? 'Not payable' : anchor && groupOf0('uni', anchor.status) === 'paid' && moreDue ? moreDue.status : anchor?.status, paid: paidRp.has(t.id), hold: !!o?.hold || !!rpHeld, invoice: inv?.state, sentBack: sentBack.has(t.id), requested: !!t.requested, due: t.due, today });
      // Jovial, 17 Dec (U29, rule 16): the student withdrew before the university line's date; while that line is invoiced
      // and not credited yet, the RP's unpaid matching line is Not payable (once credited, the credit note rules apply)
      if (anchor?.withdrewWhy && t.type !== 'Recovery' && !paidRp.has(t.id) && t.status !== 'Not payable') {
        t.status = 'Not payable';
        t.nopayWhy = `Student withdrew ${dayText(e.withdrawn!)}, before ${anchor.id}’s date${anchor.trigger ? ` (${dayText(anchor.trigger)})` : ''}`;
      }
      byHand(t);
      if (e.estimate && !paidRp.has(t.id) && !isHand(t)) {
        // a forecast (17 Nov): the student isn't enrolled yet; E28: not payable once the application ended
        t.forecast = true;
        t.status = e.ended && !t.requested ? 'Not payable' : 'Expected';
        if (t.status === 'Not payable') t.nopayWhy = e.ended;
        if (e.assumed?.length) t.trace = [...(t.trace ?? []), step('Estimate', `The student isn’t enrolled yet. Assumed until Admissions fills it in: ${e.assumed.join(', ')}.`)];
      }
      // Jovial, 15 Dec: a % of tuition notice that doesn't apply (another does): its line stays, Not payable
      if (t.notice && tpLost.has(t.notice) && !t.mp && !paidRp.has(t.id) && !t.credited && !t.requested && t.status !== 'Not payable') {
        t.status = 'Not payable';
        t.nopayWhy = `Notice not applied: ${tpLost.get(t.notice)}`;
      }
      if (t.status === 'Not payable' && e.ended) t.nopayWhy = e.ended;
      else if (t.status === 'Not payable' && !t.nopayWhy?.startsWith('Notice not applied') && !(anchor?.withdrewWhy && t.nopayWhy)) t.nopayWhy = noBonus ? `Student withdrew ${dayText(e.withdrawn!)}; an RP bonus isn’t paid for a withdrawn student` : anchor?.nopayWhy ?? (uniNote ? `No university line yet: ${uniNote}` : 'GSP isn’t paid on this student');
      // Jovial, 17 Dec: the university took back the whole line this one shares: not paid yet, so nothing is owed
      const clawL = t.type !== 'Recovery' && !paidRp.has(t.id) && t.matches ? uniTxs.find((x) => x.id === t.matches) : undefined;
      if (clawL && clawedAll(clawL)) {
        t.status = 'Not payable';
        t.nopayWhy = `${u.name} took back all of ${clawL.id}: nothing to pay`;
      }
      // Jovial, 18 Dec: a % of tuition line not paid yet, with all of year 1 taken back: nothing to pay
      if (t.key.split('|')[2]?.startsWith('tp:') && !paidRp.has(t.id) && t.status !== 'Not payable') {
        const y1 = uniTxs.filter((x) => x.type === 'Course commission' && (x.year ?? 1) <= 1 && x.amount > 0 && !x.reverses);
        if (y1.length && y1.every((x) => clawedAll(x))) {
          t.status = 'Not payable';
          t.nopayWhy = `${u.name} took back all of year 1: nothing to pay`;
        }
      }
      // R106: a recovery waits for the RP's next payment, which it's set against
      if (t.type === 'Recovery') {
        const got = Math.min(-t.amount, recoveredOf.get(t.id) ?? 0);
        if (got > 0) t.recovered = round2(got, t.currency);
        t.debitNote = debitOf.get(t.id);
        t.status = got >= -t.amount - 0.005 ? 'Recovered' : 'To recover';
      }
      t.rpSees = rpSees(rpView, t, rpTxs);
      // R105: the RP's claim window, from the end of the study period the line pays for. Jovial, 14 Dec: once it ends
      // unclaimed, the line is Not payable ("Claim window ended") until Finance reopens it
      // Jovial, 17 Dec: only a line not requested by then; one already requested (or later) stays payable
      if (t.status === 'Ready to request' && !t.requested && !inv) {
        // Jovial, 18 Dec: Settings' claim window for every RP (no agreement's own)
        const months = S.rpClaimMonths;
        t.claimEnds = keepMonth(periodEnd(anchor ?? t), months);
        t.claimLapsed = today > t.claimEnds;
        const re = reopened.get(t.id);
        if (t.claimLapsed && !re) {
          t.status = 'Not payable';
          t.nopayWhy = `${CLAIM_ENDED} on ${dayText(t.claimEnds)}, not claimed`;
        } else if (t.claimLapsed && re) t.claimReopened = re;
      }
    }
    /** The end of the study period a line pays for (R105): the course start + its periods (by how the university pays);
     *  per unit or per fee payment, the line's own date. */
    function periodEnd(t: Pick<Tx, 'period' | 'trigger'>) {
      const per = T ? PAY_UNITS.find((x) => x.label === T.payUnit)?.per ?? 0 : 0;
      return per ? keepMonth(startOf(e), Math.round(((t.period ?? 1) * 12) / per)) : t.trigger;
    }
    function first() {
      // R281: a line credited and invoiced again is followed by the line that took its place
      return uniTxs.find((t) => t.type === 'Course commission' && !t.adjusts && !t.credited && !t.reverses) ?? uniTxs.find((t) => t.type === 'Course commission' && !t.adjusts) ?? uniTxs.find((t) => !t.adjusts);
    }
    function firstPaidOn(app: string) {
      const k = lineKey(app, 'uni', 'p1');
      const id = state.ids[k];
      return (id && paidOn.get(id)) || '';
    }
    const clean = (t: Tx & { _base?: number }): Tx => {
      const { _base: _b, ...rest } = t;
      return rest;
    };
    const U = uniTxs.map(clean);
    const R = rpTxs.map(clean);
    out.push(...U, ...R);
    // E27: an application that doesn't earn raises nothing to fix
    if (!e.only) exceptions.push(...exc);
    const item = (side: Side, txs: Tx[], note?: string): Item => {
      const totals: Record<string, number> = {};
      const settled: Record<string, number> = {};
      txs.forEach((t) => {
        if (t.status === 'Not payable') return;
        totals[t.currency] = round2((totals[t.currency] ?? 0) + t.amount, t.currency);
        if (t.status === 'Paid') settled[t.currency] = round2((settled[t.currency] ?? 0) + t.amount, t.currency);
      });
      return { app: e.app, side, label: SIDES[side], totals, settled, txs, note };
    };
    apps.push({
      app: e.app,
      student: e.student,
      rp: e.rp,
      uni: u.id,
      uniName: u.name,
      course: c.name,
      intake: e.intake,
      enrolled: e.enrolled,
      withdrawn: e.withdrawn,
      uniItem: item('uni', U, uniNote ?? (holdWhy ? `Held: ${holdWhy}` : undefined)),
      rpItem: item('rp', R, rpNote ?? (rpHeld ? `Held: ${rpHeld}` : undefined)),
      terms: version,
      tiers: tiers.map((t) => ({ who: t.spec.who, name: t.spec.name, rank: t.rank, total: t.total, band: t.bi + 1, pct: t.pct, window: t.key, retro: t.spec.retro, ends: t.end })),
      progress,
      exceptions: exc,
      summary,
      rpUsed,
    });
  }
  // Jovial, 22 Dec (R862): a line added by hand that isn't about one application: its university (University → GSP) or
  // RP (GSP → RP) and its currency are its own; it follows nothing, and is worked like any other line from its date
  (state.manual ?? []).filter((m) => !m.app).forEach((m) => {
    const u = m.uni ? uniOf.get(m.uni) : undefined;
    const r = m.rp ? rpOf.get(m.rp) : undefined;
    const cur = m.currency ?? '';
    if ((m.side === 'uni' ? !u : !r) || !cur) return;
    const minus = m.type === 'Clawback' || m.type === 'Recovery';
    const type = minus && m.side === 'rp' ? ('Recovery' as const) : m.type;
    const amount = round2(minus ? -Math.abs(m.amount) : m.amount, cur);
    const key = lineKey('', m.side, `man:${m.id}`);
    const t: Tx = { id: idOf(key), key, side: m.side, type, app: '', student: '', rp: r?.id ?? '', rpName: r?.name ?? '', region: r?.region ?? '', uni: u?.id ?? '', uniName: u?.name ?? '', course: '', level: '' as Level, intake: '', currency: cur, what: `${type}, added by ${m.by}: ${m.reason}`, rpWhat: m.period ? `Study period ${m.period}: ${type.toLowerCase()}` : type, amount, due: '', status: 'Expected', base: { amount, due: '' }, trigger: m.date, period: m.period, trace: [step('Added by hand', `${m.by} added this line on ${dayText(iso(m.at))}, about no one application: ${m.reason}.`)] };
    const o = over.get(t.id);
    if (o) Object.assign(t, { override: o, amount: o.amount ?? t.amount, due: o.due ?? t.due });
    if (m.side === 'uni') {
      const inv = invoiceOf.get(t.id) as ({ number: string; date: string; due?: string; dueDays?: number } | undefined);
      t.invoice = inv?.number;
      t.due = o?.due ?? (inv ? inv.due || addDays(inv.date, inv.dueDays ?? 0) : t.trigger);
      const got = fullyPaid.has(t.id) ? t.amount : received.get(t.id) ?? 0;
      t.received = round2(got, cur);
      t.status = uniStatus(t, { paid: fullyPaid.has(t.id) || (got > 0 && got >= t.amount - 0.005), part: got > 0, invoiced: !!t.invoice, hold: !!o?.hold, today });
    } else {
      const inv = rpInv.get(t.id);
      t.invoice = inv?.file.name;
      t.rpInvoice = inv?.id ?? sentBack.get(t.id)?.id;
      t.requested = requestedOn.get(t.id);
      // Jovial, 22 Dec (R884): due as a linked RP line is: its date plus the Pay within days of the RP's current agreement
      const agNow = agreementOn(state, t.rp, today);
      const payDaysNow = agNow ? termsAt<AgreementTerms>(agNow, today).payDays : 0;
      t.due = o?.due ?? (inv?.state === 'Approved' && inv.due ? inv.due : t.trigger ? addDays(t.trigger, payDaysNow) : '');
      t.status = rpStatus({ uni: ownUni(t.trigger, today), paid: paidRp.has(t.id), hold: !!o?.hold, invoice: inv?.state, sentBack: sentBack.has(t.id), requested: !!t.requested, due: t.due, today });
      if (t.type === 'Recovery') {
        const got = Math.min(-t.amount, recoveredOf.get(t.id) ?? 0);
        if (got > 0) t.recovered = round2(got, cur);
        t.debitNote = debitOf.get(t.id);
        t.status = got >= -t.amount - 0.005 ? 'Recovered' : 'To recover';
      }
      const view = state.records.find((x) => x.rp === t.rp)?.view ?? S.rpView;
      t.rpKind = rpKindShown(view, t, [t]);
      t.rpSees = rpSees(view, t, [t]);
    }
    t.base.due = t.due;
    byHand(t);
    out.push(t);
  });
  // R492, R494 (Suman, 7 Dec): what Finance set by hand on any line: the transaction date, the fee, the AUD from Xero
  const lastOver = new Map<string, Override>();
  [...state.overrides].sort((a, b) => a.at - b.at).forEach((o) => lastOver.set(o.tx, o));
  const audBy = new Map<string, { aud: number; by: string; at: number }>();
  [...(state.audFromXero ?? [])].sort((a, b) => a.at - b.at).forEach((x) => audBy.set(x.tx, { aud: x.aud, by: x.by, at: x.at }));
  out.forEach((t) => {
    const o = lastOver.get(t.id);
    if (o?.txDate) t.txDateSet = o.txDate;
    if (o?.fee != null) t.feeSet = o.fee;
    const a = audBy.get(t.id);
    if (a) t.audXero = a;
    t.aud = audLine(t, state.fxAt?.[t.id] ?? fxNow(ctx, t.currency));
  });
  const byId = new Map(out.map((t) => [t.id, t]));
  const byApp = new Map(apps.map((a) => [a.app, a]));
  stampCalc(out, byId, byApp, state);
  return { txs: out, apps, byId, byApp, needIds: [...new Set(needIds)].sort(), exceptions, unlocks };
}
const bandsTxt = (b: Band[]) => b.map((x) => `${x.from}${x.to === null ? '+' : `–${x.to}`}: ${pct(x.pct)}`).join(', ');

/**
 * Where an RP stands in its agreement (Q43; Jovial, 13 Nov: Earnings' Overview shows what its next enrolments unlock):
 * its count in the agreement's current counting window, its band, every band with how many more reach it, when the
 * window ends, whether reaching a band raises earlier enrolments too, and its agreement's bonuses at an enrolment number.
 * Its agreement's terms only. A flat share has no bands; null with no agreement.
 */
export type RpStanding = {
  agreement: string;
  count: number;
  share: number;
  window: string;
  /** The window's last day ('' for an intake). */
  ends: string;
  retro: boolean;
  retroTop: boolean;
  bands: { from: number; to: number | null; pct: number; more: number; now: boolean }[];
  next?: { more: number; share: number };
  bonuses: { desc: string; amount: number; nth: number; more: number }[];
};
export function bandStanding(state: CommState, ctx: Ctx, rp: string, extra: Enrolment[] = []): RpStanding | null {
  const today = ctx.today;
  const ag = agreementOn(state, rp, today);
  if (!ag) return null;
  const A = termsAt<AgreementTerms>(ag, today);
  const atNumber = (A.bonuses ?? []).filter((b) => b.when === 'At an enrolment number' && b.nth);
  if ((A.shareType === 'Flat' || !A.bands.length) && !atNumber.length) return null;
  const seen = new Set<string>();
  const all = [...extra, ...state.enrolments].filter((e) => (seen.has(e.app) ? false : (seen.add(e.app), true)));
  const S = state.settings;
  const key = (d: string, intake?: string) => windowKey(A.countedPer as never, d, A.yearStart ?? 1, S.fyStart, intake);
  // Jovial, 17 Nov: the students GSP earns on for this RP: a GSP → RP line that's payable (a student who withdrew after
  // GSP earned still counts; one at a university with no terms, or not enrolled yet, doesn't)
  const res = compute(state, ctx, extra);
  const earning = new Set(res.txs.filter((t) => t.side === 'rp' && t.rp === rp && t.type === 'Course commission' && groupOf0(t.side, t.status) !== 'none').map((t) => t.app));
  const mine = all.filter((x) => x.rp === rp && !x.estimate && earning.has(x.app));
  const latest = [...mine].sort((a, b) => startOf(b).localeCompare(startOf(a)))[0];
  const now = A.countedPer === 'Intake' ? key(latest ? startOf(latest) : today, latest?.intake) : key(today);
  const count = mine.filter((x) => key(startOf(x), x.intake) === now).length;
  const banded = A.shareType !== 'Flat' && A.bands.length > 0;
  const band = banded ? bandFor(A.bands, Math.max(1, count)) : undefined;
  const nextBand = band ? A.bands.find((b) => b.from > count && b.pct > band.pct) : undefined;
  const window = A.countedPer === 'Intake' ? `the ${latest?.intake ?? 'current'} intake` : A.countedPer === 'Financial year' ? `GSP’s financial year ${fyOf(today, S.fyStart)}–${String((fyOf(today, S.fyStart) + 1) % 100).padStart(2, '0')}` : now;
  return {
    agreement: ag.name,
    count,
    share: band?.pct ?? A.share ?? 0,
    window,
    ends: windowEnd(A.countedPer as never, today, A.yearStart ?? 1, S.fyStart),
    retro: !!A.retro,
    retroTop: !!A.retroTop,
    bands: banded ? A.bands.map((b) => ({ ...b, more: Math.max(0, b.from - count), now: b === band })) : [],
    next: nextBand ? { more: nextBand.from - count, share: nextBand.pct } : undefined,
    bonuses: atNumber.map((b) => ({ desc: b.desc, amount: b.amount, nth: b.nth!, more: Math.max(0, b.nth! - count) })),
  };
}

/** The line key that takes the place of one a credit note reverses: `…#r1`, then `…#r2`. */
export const nextKey = (k: string) => (/#r\d+$/.test(k) ? k.replace(/#r(\d+)$/, (_, n) => `#r${Number(n) + 1}`) : `${k}#r1`);
/** The new invoice a credit note put a line on at once (17 Nov), found by the line's key. */
export function reissueIn(state: CommState, key: string): { number: string; date: string } | undefined {
  for (const c of state.credits ?? []) {
    if (!c.reissue) continue;
    for (const t of c.txs) {
      const f = state.frozen[t];
      if (f && !f.adjusts && nextKey(f.key) === key) return { number: c.reissue, date: c.date };
    }
  }
  return undefined;
}
/** Acted on: invoiced (University → GSP), its invoice requested (GSP → RP), or paid. From then on it's kept as it was. */
export const actedOn = (state: CommState, t: Pick<Tx, 'id' | 'side'> & { key?: string }) =>
  t.side === 'uni' ? state.invoices.some((i) => i.txs.includes(t.id)) || state.receipts.some((r) => r.txs.includes(t.id)) || (!!t.key && !!reissueIn(state, t.key)) : state.requests.some((r) => r.txs.includes(t.id)) || state.rpPayments.some((p) => p.txs.includes(t.id));
const paidOf = (state: CommState, t: Pick<Tx, 'id' | 'side'>) => (t.side === 'uni' ? state.receipts : state.rpPayments).some((r) => r.txs.includes(t.id));

/**
 * Suman, 8 Dec: a credit note (less or more) on a university line whose RP line isn't kept yet (not requested, billed or
 * paid) changes that RP line itself: no RP Adjustment line is made for it. Only once the RP's line is kept does the
 * difference go on an RP line of its own. Jovial, 17 Dec (3): a More credit note is always a line of its own. Returns the university line to work the RP's line from, or null to skip it.
 */
function followUni(t0: Tx, uniTxs: Tx[], app: string, prefix: string, state: CommState): Tx | null {
  // Jovial, 21 Dec (engineering walkthrough): a plain credit note (More or Less) is between GSP and the university only:
  // RP and MP lines don't follow it. Only Less (clawback), a clawback record, makes their recovery lines.
  const plainCn = (x: Tx) => !!x.onCreditNote || !!x.cnMore;
  if (plainCn(t0)) return null;
  // Jovial, 21 Dec: a line added by hand (Add line) is GSP's: it makes no RP or MP line
  if (t0.key.startsWith(`${app}|uni|man:`)) return null;
  const keptRp = (u: Tx) => {
    const id = state.ids[lineKey(app, 'rp', `${prefix}${u.key.slice(`${app}|uni|`.length)}`)];
    return !!id && !!state.frozen[id];
  };
  if (t0.type === 'Adjustment') {
    const base = uniTxs.find((x) => x.id === t0.adjusts);
    if (!base || base.type === 'Adjustment') return t0;
    // Jovial, 17 Dec (demo, CN-0001 taken twice): a difference raised before the RP line was kept is already in the kept
    // line's amount (the line followed it), so it reaches the RP once: no own line (Recovery or Adjustment) for it later
    // Jovial, 17 Dec (3): a More credit note's plus line is always the RP's (and MP's) own Adjustment line, kept or not:
    // it waits for that plus line to be paid, while the line it adjusts stays as it was (payable once its own is Paid)
    if (t0.cnMore) return t0;
    return !keptRp(base) || foldedIn(t0, base, app, prefix, state) ? null : t0;
  }
  // Jovial, 17 Dec: a kept RP line still follows the differences raised before it was kept (its kept amount has them);
  // those raised after it are lines of their own
  // Jovial, 17 Dec (3): a More credit note's plus line is never folded in (it's a line of its own, see above)
  const all = uniTxs.filter((x) => x.adjusts === t0.id && !x.credited && !plainCn(x));
  const adds = keptRp(t0) ? all.filter((x) => foldedIn(x, t0, app, prefix, state)) : all;
  const add = adds.reduce((n, x) => n + x.amount, 0);
  // credited down to nothing: the RP line keeps its amount and is Not payable with the university line
  // Jovial, 17 Dec (B21): a line paid in full and then credited more or less stays paid in full (not paid short).
  // Paid in full is what the university owed on it: the line less its credit notes (a More note is its own receivable)
  const got = t0.received ?? 0;
  const owedOn = t0.amount + uniTxs.filter((x) => x.adjusts === t0.id && !x.credited && !x.cnMore && x.amount < 0).reduce((n, x) => n + x.amount, 0);
  const full = got > 0 && (got >= t0.amount - 0.005 || got >= owedOn - 0.005);
  const amount = add && t0.amount + add > 0.005 ? t0.amount + add : t0.amount;
  return amount === t0.amount && !full ? t0 : { ...t0, amount, ...(full ? { received: amount } : {}) };
}
/** Jovial, 17 Dec: a university difference line already in its kept RP line's amount: raised before that line was kept. */
function foldedIn(adj: Pick<Tx, 'id'>, base: Tx, app: string, prefix: string, state: CommState) {
  const rpId = state.ids[lineKey(app, 'rp', `${prefix}${base.key.slice(`${app}|uni|`.length)}`)];
  const kept = rpId ? state.frozen[rpId] : undefined;
  const made = state.frozen[adj.id]?.at;
  return !!kept && made != null && made <= kept.at;
}

/**
 * Jovial, 17 Dec (demo): what a credit note of `delta` (minus: less) on university line `t` does to each RP and MP line
 * that follows it, as the engine will post it: the payee's share of the line (all its lines on `t` and its differences,
 * over what the university line is now) times the difference. Kept: the difference is its own line (a Recovery when less).
 */
export function creditFollows(res: Pick<Result, 'txs'>, t: Tx, delta: number): { r: Tx; n: number; kept: boolean }[] {
  const adj = res.txs.filter((x) => x.side === 'uni' && x.adjusts === t.id && !x.credited);
  const now = t.amount + adj.reduce((n, x) => n + x.amount, 0);
  if (Math.abs(now) < 0.005) return [];
  const on = new Set([t.id, ...adj.map((x) => x.id)]);
  return res.txs
    .filter((r) => r.side === 'rp' && r.matches === t.id && r.type === 'Course commission' && r.status !== 'Not payable')
    .map((r) => {
      const mine = res.txs.filter((x) => x.side === 'rp' && x.rp === r.rp && (x.mp ?? '') === (r.mp ?? '') && !!x.matches && on.has(x.matches) && ['Course commission', 'Adjustment', 'Recovery'].includes(x.type) && x.status !== 'Not payable');
      const sharePct = Math.round((mine.reduce((n, x) => n + x.amount, 0) / now) * 10000) / 100;
      // Jovial, 17 Dec (3): a More note's share is always its own line (kept or not); a Less note's changes a line not kept
      return { r, n: roundMoney((delta * sharePct) / 100, r.currency), kept: !!r.frozen || delta > 0 };
    })
    .filter((x) => Math.abs(x.n) >= 0.01);
}

/**
 * What must be kept from a work-out (Jovial, 9 Nov): an ID for each line that has none yet, given once, in order;
 * each line acted on, as it was then; and, once Paid, as paid. Returns the state unchanged when there's nothing to keep.
 */
/** Admin's rate for a currency this week (AUD is 1), or none. */
export function fxNow(ctx: Pick<Ctx, 'fx'> | undefined, cur: string): FxSnap | undefined {
  if (cur === 'AUD') return { rate: 1, week: ctx?.fx?.week ?? '', at: 0 };
  const r = ctx?.fx?.rows.find((x) => x.code === cur);
  return r && r.aud > 0 ? { rate: r.aud, week: ctx!.fx!.week, at: 0 } : undefined;
}
/** A line's AUD: what Finance entered, else its amount at the kept (or this week's) rate. */
export function audLine(t: Pick<Tx, 'amount' | 'currency' | 'audXero'>, fx: FxSnap | undefined): Tx['aud'] {
  if (t.audXero) return { aud: t.audXero.aud, rate: null, by: t.audXero.by, src: 'Entered' };
  return fx ? { aud: roundMoney(t.amount * fx.rate, 'AUD'), rate: fx.rate, week: fx.week, on: fx.at ? new Date(fx.at).toISOString().slice(0, 10) : undefined, src: 'Admin rate' } : undefined;
}
export function settle(state: CommState, res: Result, at = Date.now(), fx?: Ctx['fx']): CommState {
  let ids = state.ids;
  let seq = state.idSeq;
  const fresh = res.needIds.filter((k) => !state.ids[k]);
  if (fresh.length) {
    ids = { ...state.ids };
    // an ID already given (a record named the line before the engine saw it) is never given again: skip it
    const used = new Set(Object.values(ids));
    fresh.forEach((k) => {
      do seq++;
      while (used.has(idText(seq)));
      ids[k] = idText(seq);
      used.add(ids[k]);
    });
  }
  let frozen = state.frozen;
  // each line's amount as last worked out, and its changes (D21: the RP sees its lines' history)
  let seenAmt = state.seen ?? {};
  let history = state.history ?? [];
  res.txs.forEach((t) => {
    if (isNewId(t.id)) return;
    const was = seenAmt[t.id];
    if (was === t.amount) return;
    if (seenAmt === (state.seen ?? {})) seenAmt = { ...seenAmt };
    if (was !== undefined) history = [...history, { tx: t.id, at, from: was, to: t.amount }];
    seenAmt[t.id] = t.amount;
  });
  res.txs.forEach((t) => {
    if (isNewId(t.id) || !actedOn(state, t)) return;
    const was = frozen[t.id];
    const paid = paidOf(state, t);
    if (was && (was.final || !paid)) return;
    if (frozen === state.frozen) frozen = { ...state.frozen };
    frozen[t.id] = was
      ? { ...was, amount: t.amount, due: t.due, final: true }
      : { key: t.key, app: t.app, side: t.side, type: t.type, what: t.what, rpWhat: t.rpWhat, ...(t.fee ? { fee: t.fee } : {}), base: t.base.amount, amount: t.amount, currency: t.currency, due: t.due, trigger: t.trigger, period: t.period, matches: t.matches, notice: t.notice, adjusts: t.adjusts, final: paid || undefined, at, trace: t.trace, gst: t.gst, ...(t.mp ? { mp: t.mp } : {}) };
  });
  // R112 (Jovial, 13 Nov): nothing asks for the RP's invoice by itself any more (R111 is reversed): Finance does, with
  // Request invoice on Commission lines, and only then does the RP see the line.
  const requests = state.requests;
  // a credit note's new invoice (17 Nov) is written down once its new lines have IDs
  let invoices = state.invoices;
  // one new invoice can take the lines of several credit notes (an IP's universities, 17 Nov)
  for (const no of [...new Set((state.credits ?? []).map((c) => c.reissue).filter((x): x is string => !!x))]) {
    if (invoices.some((i) => i.number === no)) continue;
    const cs = (state.credits ?? []).filter((c) => c.reissue === no);
    const txs = cs.flatMap((c) => c.txs).map((t) => state.frozen[t]).filter((f) => f && !f.adjusts).map((f) => ids[nextKey(f!.key)]);
    if (!txs.length || txs.some((t) => !t)) continue;
    invoices = [...invoices, { number: no, uni: cs[0].uni, date: cs[0].date, txs: txs as string[], by: cs[0].by, at: cs[0].at }];
  }
  // Jovial, 14 Dec: each kept line takes Admin's AUD rate for its currency once; later changes to Admin's rate don't move it
  let fxAt = state.fxAt ?? {};
  res.txs.forEach((t) => {
    if (isNewId(t.id) || fxAt[t.id]) return;
    const r = fxNow({ fx }, t.currency);
    if (!r) return;
    if (fxAt === (state.fxAt ?? {})) fxAt = { ...fxAt };
    fxAt[t.id] = { ...r, at };
  });
  const same = ids === state.ids && frozen === state.frozen && seenAmt === (state.seen ?? {}) && history === (state.history ?? []) && requests === state.requests && invoices === state.invoices && fxAt === (state.fxAt ?? {});
  return same && state.seen && state.fxAt ? state : { ...state, ids, idSeq: seq, frozen, seen: seenAmt, history, requests, invoices, fxAt };
}
/** Work out and keep until nothing more is to be kept (a new ID can make a line that then needs keeping). */
export function settleAll(state: CommState, ctx: Ctx, extra: Enrolment[] = []): CommState {
  let s = state;
  for (let i = 0; i < 5; i++) {
    const next = settle(s, compute(s, ctx, extra), undefined, ctx.fx);
    if (next === s) return s;
    s = next;
  }
  return s;
}

/** A University → GSP line's status, from what's happened to it and today. A line with no trigger date yet is Expected. */
export function uniStatus(t: Pick<Tx, 'trigger' | 'due' | 'invoiceFrom' | 'estimated'>, o: { withdrawn?: string; paid: boolean; part?: boolean; invoiced: boolean; hold: boolean; today: string }): UniStatus {
  if (o.paid) return 'Paid';
  // Jovial, 21 Dec (R756): an invoiced line isn't made Not payable: Finance reviews it (T113) and credits it by hand
  if (o.withdrawn && !o.invoiced && (!t.trigger || o.withdrawn < t.trigger)) return 'Not payable';
  if (o.hold) return 'Held';
  // Jovial, 8 Dec (Q31): no Part paid: a line paid in part stays Invoiced (or Overdue) for what's still owed, until it's
  // paid or settled through Paid less
  if (o.invoiced) return t.due && o.today > t.due ? 'Overdue' : 'Invoiced';
  // Jovial, 2 Dec (A7): earned, and the terms' Invoice on day reached ('' while its date isn't on the application)
  const invoiceable = t.invoiceFrom === undefined || (!!t.invoiceFrom && t.invoiceFrom <= o.today);
  // Jovial, 16 Dec: never invoiced on an estimated date: the line stays Expected until its real date is entered
  return t.trigger && !t.estimated && t.trigger <= o.today && invoiceable ? 'Ready to invoice' : 'Expected';
}
/**
 * A GSP → RP line's status (Q50): it can't be Ready to invoice until GSP has its money for the matching University →
 * GSP line (all of it, or part of it: then the line is the RP's share of what came in).
 */
/** Jovial, 22 Dec (R862, R866): a line added by hand that follows no university line stands on its own date. */
const ownUni = (trigger: string, today: string): TxStatus => (trigger && trigger <= today ? 'Paid' : 'Expected');
export function rpStatus(o: { uni?: TxStatus; paid: boolean; hold: boolean; invoice?: RpInvoice['state']; sentBack?: boolean; requested?: boolean; due?: string; today?: string }): RpStatus {
  if (o.paid) return 'Paid';
  // an exception holds the RP's lines even when there's no university line yet (Rate missing, No terms)
  if (!o.uni && o.hold) return 'On hold';
  // QA round 3 (B5): a university line credited down to nothing: the RP's share of it isn't owed either
  if (o.uni === 'Not payable' || !o.uni) return 'Not payable';
  if (o.hold) return 'On hold';
  if (o.uni === 'Expected') return 'Expected';
  if (o.uni !== 'Paid') return 'Waiting for university';
  // GSP's own promise (D24): an approved line past Pay within is overdue to pay
  if (o.invoice === 'Approved') return o.due && o.today && o.today > o.due ? 'Overdue to pay' : 'Approved';
  if (o.invoice === 'To check') return 'Invoice in review';
  if (o.sentBack) return 'Re-upload invoice';
  // Jovial, 13 Nov (R112): GSP has its money; Finance asks for the RP's invoice, and only then can the RP send it
  return o.requested ? 'Invoice pending' : 'Ready to request';
}

/**
 * What a payment to an RP sets off of its recoveries (Jovial, 13 Nov, Q123, Q124): each recovery in the currency of the
 * lines being paid, oldest first, up to what's left of those lines; the rest of a recovery stays To recover. A recovery
 * in a currency with nothing being paid waits. Returns each recovery's amount set off (positive), leaving out zeros.
 */
/**
 * The lines an RP is asked to invoice (Earnings › Invoices to send): asked for and not yet invoiced, or sent back to
 * invoice again (Q50), and a recovery asked with them (R106). A sent-back line still names the invoice that came back,
 * so that alone doesn't take it off the list.
 */
export function rpToSend<T extends Pick<Tx, 'status' | 'type' | 'requested' | 'rpInvoice'>>(mine: T[]): T[] {
  return mine.filter((t) => ((TO_INVOICE as readonly string[]).includes(t.status) || t.type === 'Recovery') && t.status !== RECOVERED && !!t.requested && (!t.rpInvoice || t.status === 'Re-upload invoice'));
}

export function setOff(lines: Pick<Tx, 'amount' | 'currency' | 'type'>[], recs: Pick<Tx, 'id' | 'amount' | 'currency' | 'recovered' | 'trigger'>[]): Map<string, number> {
  const room = new Map<string, number>();
  lines.filter((t) => t.type !== 'Recovery' && t.amount > 0).forEach((t) => room.set(t.currency, (room.get(t.currency) ?? 0) + t.amount));
  const out = new Map<string, number>();
  [...recs]
    .sort((a, b) => (a.trigger ?? '').localeCompare(b.trigger ?? ''))
    .forEach((r) => {
      const left = round2(-r.amount - (r.recovered ?? 0), r.currency);
      const take = round2(Math.min(left, room.get(r.currency) ?? 0), r.currency);
      if (take <= 0) return;
      out.set(r.id, take);
      room.set(r.currency, round2((room.get(r.currency) ?? 0) - take, r.currency));
    });
  return out;
}
/**
 * Mark paid (RP side): the RP's recoveries this payment can set off. `auto`: asked for with its invoice, or (Q117) a
 * recovery on a line being paid now. Jovial, 17 Dec (1): `offered`: its other open recoveries (To recover, not asked
 * for) in a currency being paid, listed in Mark paid ticked by default, set off unless Finance unticks them.
 */
export function payRecoveries(all: Tx[], pick: Tx[], byId: Map<string, Tx>): { auto: Tx[]; offered: Tx[] } {
  const rp = pick[0]?.rp;
  const mp = pick[0]?.mp ?? '';
  const curs = new Set(pick.filter((t) => t.type !== 'Recovery' && t.amount > 0).map((t) => t.currency));
  const clawedLine = (r: Tx) => byId.get(r.matches ?? '')?.claws;
  const open = all.filter((t) => t.side === 'rp' && t.rp === rp && t.type === 'Recovery' && t.status === 'To recover' && !pick.some((x) => x.id === t.id));
  const auto = open.filter((t) => !!t.requested || pick.some((x) => x.matches && x.matches === clawedLine(t)));
  const offered = open.filter((t) => !auto.includes(t) && (t.mp ?? '') === mp && curs.has(t.currency));
  return { auto, offered };
}
/** Adds money by currency: "AUD 2,000 + GBP 300". */
/** Totals by currency, always in the same order (QA round 3, P7: it no longer changes with the filter). */
export const totalsText = (m: Record<string, number>) => (Object.keys(m).length ? Object.entries(m).sort(([a], [b]) => a.localeCompare(b)).map(([c, n]) => money(n, c)).join(' + ') : '—');
export const sumBy = (txs: Pick<Tx, 'amount' | 'currency'>[]) => txs.reduce<Record<string, number>>((m, t) => ((m[t.currency] = round2((m[t.currency] ?? 0) + t.amount, t.currency)), m), {});

/** GSP's next invoice number to a university: GSP-{code}-{year}-{seq}, the sequence counting that university's invoices that year. */
export function nextInvoiceNumber(state: CommState, uni: string, day: string) {
  const code = uni.replace(/[^a-z]/gi, '').slice(0, 4).toUpperCase();
  const year = day.slice(0, 4);
  // a credit note's new invoice counts as soon as it's numbered, before its lines are (17 Nov)
  const pending = (state.credits ?? []).filter((c) => c.reissue && c.uni === uni && c.date.slice(0, 4) === year && !state.invoices.some((i) => i.number === c.reissue)).length;
  const seq = state.invoices.filter((i) => i.uni === uni && i.date.slice(0, 4) === year).length + pending + 1;
  return state.settings.invoiceFormat.replace('{code}', code).replace('{year}', year).replace('{seq}', String(seq).padStart(3, '0'));
}

/* ---------- tasks and notifications the records make (T80, T81; N16, N17, N18) ---------- */

/** RPs with an accepted agreement and no commission record: each makes a T80 task, and the "without a record" tile counts them. */
export const rpsWithoutRecord = <R extends { id: string }>(state: CommState, accepted: R[]) => accepted.filter((r) => !state.records.some((x) => x.rp === r.id));
/** Universities without terms: each makes a T81 task, and the "without terms" tile counts them. */
export const unisWithoutTerms = <U extends { id: string }>(state: CommState, unis: U[]) => unis.filter((u) => !state.terms.some((t) => t.uni === u.id));

export type CommNote = { id: string; to: 'rp' | 'finance'; rp: string; code: 'N16' | 'N17' | 'N18' | 'N19' | 'N20' | 'N22' | 'N23' | 'N24' | 'N25' | 'N26' | 'N27' | 'N29'; title: string; text: string; at: number };
/**
 * Whether an RP is shown a line (R514, Jovial, 8 Dec; replaces R112's estimates). Once Finance has asked for the RP's
 * invoice for a line (and from then on: in review, approved, paid), the RP sees it, of a kind its view shows. Before
 * that, only GSP → RP **Course commission** for the student's **first year**: a yearly payment, its one line; per
 * semester, trimester or term, year 1's lines; per unit (credits) or per fee payment, the first line only. No additional
 * commission, bonus, promotion, tier top-up, notice or adjustment line until it's asked for. The view's kinds (What the
 * RP sees) still hide lines; its periods setting ('First study period only', 'Nothing') can narrow it further.
 */
export function rpSees(v: RpView, t: Pick<Tx, 'type' | 'adjusts' | 'period' | 'year'> & { notice?: string; key?: string; requested?: string; status?: string }, all: Pick<Tx, 'id' | 'type' | 'adjusts'>[]): boolean {
  let base: TxType = t.type;
  let at: Pick<Tx, 'type' | 'adjusts'> | undefined = t;
  for (let i = 0; at && at.type === 'Adjustment' && i < 5; i++) {
    at = all.find((x) => x.id === at!.adjusts);
    if (at) base = at.type;
  }
  const asked = !!t.requested || (!!t.status && (AFTER_ASK as readonly string[]).includes(t.status));
  // Jovial, 17 Dec (V17, journey 9.2): a recovery (To recover) is shown to the RP from the day it's made, with its reason
  if (t.type === 'Recovery') return true;
  const kind = base === 'Promotion' || (t.key ?? '').split('|')[2]?.startsWith('tp:') ? 'Course commission' : base;
  if (!(v.kinds as readonly string[]).includes(kind)) return false;
  if (asked) return true;
  // before it's asked for: the first year's course commission only, and only the line itself (not a promotion or an adjustment)
  // Jovial, 18 Dec: a notice that replaces the agreement's share counts as the RP's commission: a % of tuition line (paid
  // once, in year 1), and a share notice's difference on a year-1 line already asked for, show as the first year does
  const slot0 = (t.key ?? '').split('|')[2] ?? '';
  const replacing = slot0.startsWith('tp:') || (t.type === 'Adjustment' && base === 'Course commission' && !!t.notice);
  if ((t.type !== 'Course commission' && !replacing) || v.periods === 'Nothing') return false;
  // as an estimate while it's still coming (a line not payable, or held, isn't shown until it's asked for)
  if (t.status && !(RP_ESTIMATE as readonly string[]).includes(t.status)) return false;
  const slot = (t.key ?? '').split('|')[2] ?? '';
  // per unit (credits) or per fee payment: only the first line
  if (/^(m|mp):[uf]\d/.test(slot) || v.periods === 'First study period only') return (t.period ?? 1) <= 1;
  return (t.year ?? 1) <= 1;
}
/** The RP's statuses that mean its invoice was asked for (a line can't reach them otherwise). */
const AFTER_ASK = ['Invoice pending', 'Re-upload invoice', 'Invoice in review', 'Approved', 'Overdue to pay', 'Paid', 'Recovered'] as const;
/** The kinds of line an RP is shown (its view's kinds): what it can be asked to invoice. */
export function rpKindShown(v: RpView, t: Pick<Tx, 'type' | 'adjusts'>, all: Pick<Tx, 'id' | 'type' | 'adjusts'>[]): boolean {
  let base: TxType = t.type;
  let at: Pick<Tx, 'type' | 'adjusts'> | undefined = t;
  for (let i = 0; at && at.type === 'Adjustment' && i < 5; i++) {
    at = all.find((x) => x.id === at!.adjusts);
    if (at) base = at.type;
  }
  if (t.type === 'Recovery') return true;
  return (v.kinds as readonly string[]).includes(base === 'Promotion' ? 'Course commission' : base);
}
const at9 = (d: string) => Date.parse(`${d}T09:00:00`);
/**
 * The notifications the records make (bell and email): N16 to the RP when its invoice is asked for, N17 to Finance
 * when an RP sends one, N18 when GSP pays; and (Jovial, 10 Nov) N19 when an RP's invoice is sent back, with the reason,
 * N20 when it's approved (Q54); Finance's reminders (Q47, days from Settings, no escalation; Jovial, 3 Dec, R280: none to
 * the RP about its invoice, N21 is retired): N22 to Finance while a University → GSP line is past due and not paid;
 * N23 to Finance while an approved RP line is past Pay within (D24), N24 when a university's terms are edited, and N25,
 * monthly, the notices and university contracts ending soon. (N6 and N15 are retired.)
 */
export function commNotes(state: CommState, res: Result, rpName: (id: string) => string, today = new Date().toISOString().slice(0, 10), unis: Pick<CtxUni, 'id' | 'name' | 'agreement'>[] = []): CommNote[] {
  const total = (ids: string[]) => totalsText(sumBy(ids.map((i) => res.byId.get(i)).filter((x): x is Tx => !!x)));
  const R: { uniPayment: number[]; rpPayment: number[]; raise?: number[] } = state.settings.reminders ?? { uniPayment: [], rpPayment: [] };
  // the RP hears only of lines it's shown (Jovial, 11 Nov): asking for a hidden line's invoice sends it nothing
  const seen = (ids: string[]) => ids.filter((i) => res.byId.get(i)?.rpSees !== false);
  const uniReminders = res.txs
    .filter((t) => t.side === 'uni' && t.due && ['Invoiced', 'Overdue'].includes(t.status))
    .flatMap((t) =>
      R.uniPayment
        .map((d) => addDays(t.due, d))
        .filter((d) => d <= today)
        .map((d, i): CommNote => ({ id: `n22-${t.id}-${i}`, to: 'finance', rp: t.rp, code: 'N22', title: `${t.uniName} hasn’t paid ${t.id}`, text: `${money(roundMoneyOf(t), t.currency)} ${t.invoice ? `on invoice ${t.invoice}` : ''}, due ${dayText(t.due)}. Chase it with the university.`.replace('  ', ' '), at: at9(d) })),
    );
  // N23 (D24): GSP's own payment to the RP is past its Pay within: Finance is reminded at the due date, +7 and +14
  const rpPayReminders = res.txs
    .filter((t) => t.side === 'rp' && t.status === 'Overdue to pay')
    .flatMap((t) =>
      (R.rpPayment ?? [])
        .map((d) => addDays(t.due, d))
        .filter((d) => d <= today)
        .map((d, i): CommNote => ({ id: `n23-${t.id}-${i}`, to: 'finance', rp: t.rp, code: 'N23', title: `Pay ${t.rpName}: ${t.id} is past due`, text: `${money(t.amount, t.currency)}, approved and due ${dayText(t.due)}. Pay it on Commission lines.`, at: at9(d) })),
    );
  // N29 (Suman, 7 Dec): while a university's lines are Ready to invoice and not invoiced, Finance is reminded on the days
  // Settings name (from the day each line could be invoiced), one reminder per university and day, with T86's task open
  const raiseDays = R.raise ?? [];
  const raiseByUniDay = new Map<string, Tx[]>();
  res.txs
    .filter((t) => t.side === 'uni' && t.status === 'Ready to invoice')
    .forEach((t) =>
      raiseDays
        .map((d) => addDays(t.invoiceFrom || t.trigger, d))
        .filter((d) => d && d <= today)
        .forEach((d) => {
          const k = `${t.uni}|${d}`;
          raiseByUniDay.set(k, [...(raiseByUniDay.get(k) ?? []), t]);
        }),
    );
  const raiseReminders = [...raiseByUniDay.entries()].map(([k, l]): CommNote => {
    const d = k.split('|')[1];
    return { id: `n29-${k}`, to: 'finance', rp: '', code: 'N29', title: `Invoice ${l[0].uniName}: ${l.length} ${l.length === 1 ? 'line is' : 'lines are'} ready`, text: `${totalsText(sumBy(l))} Ready to invoice and not invoiced yet. Raise the invoice on Commission lines.`, at: at9(d) };
  });
  // N24: Finance (and the partner's relationship manager, by email) is told when a university's terms are edited (the terms' Logs)
  const termsChanged = state.logs.filter((l) => l.area === 'terms').map((l): CommNote => ({ id: `n24-${l.id}`, to: 'finance', rp: '', code: 'N24', title: 'University commission terms edited', text: l.text, at: l.at }));
  // N25: monthly, on the 1st, Finance hears which notices and university contracts end before the end of next month
  const first = `${today.slice(0, 7)}-01`;
  const horizon = addDays(`${addMonthsIso(first, 2).slice(0, 7)}-01`, -1);
  const ending = [
    ...state.notices.filter((n) => n.ends >= first && n.ends <= horizon).map((n) => `notice ${n.name} (${dayText(n.ends)})`),
    ...unis.filter((u) => u.agreement && u.agreement.end >= first && u.agreement.end <= horizon).map((u) => `${u.name}’s contract (${dayText(u.agreement!.end)})`),
  ];
  const monthly: CommNote[] = ending.length ? [{ id: `n25-${first}`, to: 'finance', rp: '', code: 'N25', title: `${ending.length} ${ending.length === 1 ? 'agreement or notice ends' : 'agreements and notices end'} soon`, text: `Ending by ${dayText(horizon)}: ${ending.join('; ')}. Renew or let them end.`, at: at9(first) }] : [];
  return [
    ...state.requests
      .map((r) => ({ ...r, txs: seen(r.txs) }))
      .filter((r) => r.txs.length)
      .map((r): CommNote => ({ id: `n16-${r.id}`, to: 'rp', rp: r.rp, code: 'N16', title: 'GSP is ready to pay you: send your invoice', text: `${r.txs.length} ${r.txs.length === 1 ? 'line' : 'lines'}, ${total(r.txs)}. Download GSP’s invoice on the Commission page, or upload your own.`, at: r.at })),
    ...state.rpInvoices.map((i): CommNote => ({ id: `n17-${i.id}`, to: 'finance', rp: i.rp, code: 'N17', title: `${rpName(i.rp)} sent an invoice for ${i.txs.length} ${i.txs.length === 1 ? 'line' : 'lines'}`, text: `${i.file.name}: ${total(i.txs)}. Check it on Commission lines.`, at: i.at })),
    ...state.rpInvoices
      .filter((i) => i.state === 'Sent back' && i.decided)
      .map((i): CommNote => ({ id: `n19-${i.id}`, to: 'rp', rp: i.rp, code: 'N19', title: `GSP sent back your invoice ${i.file.name}`, text: `${i.reason ?? ''} Upload a new invoice on the Commission page for ${i.txs.length} ${i.txs.length === 1 ? 'line' : 'lines'}, ${total(i.txs)}.`.trim(), at: i.decided!.at })),
    ...state.rpInvoices
      .filter((i) => i.state === 'Approved' && i.decided)
      .map((i): CommNote => ({ id: `n20-${i.id}`, to: 'rp', rp: i.rp, code: 'N20', title: `GSP approved your invoice ${i.file.name}`, text: `${i.txs.length} ${i.txs.length === 1 ? 'line' : 'lines'}, ${total(i.txs)}. GSP pays it next.`, at: i.decided!.at })),
    ...state.rpPayments
      .map((p) => ({ ...p, txs: seen(p.txs) }))
      .filter((p) => p.txs.length)
      .map((p): CommNote => ({ id: `n18-${p.id}`, to: 'rp', rp: p.rp, code: 'N18', title: `GSP paid you ${total(p.txs)}`, text: `${p.txs.length} ${p.txs.length === 1 ? 'line' : 'lines'}, paid on ${dayText(p.date)}${p.ref ? `, reference ${p.ref}` : ''}.`, at: p.at })), // Jovial, 17 Dec (B11): with the remittance reference
    // N26 (R106, Q54's "recovery applied"): the RP is told when GSP will recover a university's clawback from its next
    // payment: since 13 Nov (R112), when Finance's invoice request takes the recovery with it
    ...res.txs
      .filter((t) => t.side === 'rp' && t.type === 'Recovery' && ((t.status === 'To recover' && !!t.requested) || (!t.requested && t.status === 'Recovered')))
      .map((t): CommNote => ({ id: `n26-${t.id}`, to: 'rp', rp: t.rp, code: 'N26', title: `${t.uniName} took back commission on ${t.student}`, text: `${money(-t.amount, t.currency)} is set against this payment from GSP (${t.id}). Questions: reply to the commission email.`, at: state.requests.find((r) => r.txs.includes(t.id))?.at ?? state.rpPayments.find((r) => r.txs.includes(t.id))?.at ?? Date.now() })),
    // N27 (Jovial, 13 Nov, Q118/Q125): GSP's debit note asks the RP to pay back a recovery it had nothing to set against
    ...(state.debitNotes ?? []).map((d): CommNote => ({ id: `n27-${d.id}`, to: 'rp', rp: d.rp, code: 'N27', title: `GSP asks you to pay back ${totalsText(sumBy(d.txs.map((i) => res.byId.get(i)).filter((x): x is Tx => !!x).map((x) => ({ ...x, amount: -x.amount - (x.recovered ?? 0) }))))}`, text: `Debit note ${d.number}, ${dayText(d.date)}: commission universities took back on your students, with no payment from GSP to set it against. Download it on the Commission page; pay it as the note says.`, at: d.at })),
    ...uniReminders,
    ...rpPayReminders,
    ...raiseReminders,
    ...termsChanged,
    ...monthly,
  ].sort((a, b) => b.at - a.at);
}
const addMonthsIso = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCMonth(x.getUTCMonth() + n);
  return x.toISOString().slice(0, 10);
};
const roundMoneyOf = (t: Pick<Tx, 'amount' | 'received' | 'currency'>) => round2(t.amount - (t.received ?? 0), t.currency);

/**
 * Jovial, 21 Dec (R823): the days an RP or MP line's agreement (or the MP's terms) gives GSP to pay, on its intake start,
 * as the line's status reads them: Approve's payment due date starts from today plus these. A line added by hand
 * (R891, 22 Dec) reads the RP's current agreement instead.
 */
export function rpPayWithin(state: CommState, t: Pick<Tx, 'app' | 'rp' | 'mp' | 'viaRp' | 'key'>, today = todayIso()): number {
  // Jovial, 22 Dec (R891): a line added by hand (linked to an application or not) uses the RP's current agreement
  if (t.key.includes('|man:') && !t.mp) {
    const now = agreementOn(state, t.viaRp ?? t.rp, today);
    return now ? termsAt<AgreementTerms>(now, today).payDays : 0;
  }
  const e = state.enrolments.find((x) => x.app === t.app);
  if (!e) return 0;
  const day = startOf(e);
  if (t.mp) return mpTermsOn(state, { mp: t.mp }, day)?.T.payDays ?? 0;
  const ag = agreementOn(state, t.viaRp ?? t.rp, day);
  return ag ? termsAt<AgreementTerms>(ag, day).payDays : 0;
}

/** Suman, 18 Nov: an RP line's bill number from the university invoice it follows: the invoice prefix swapped for the bill prefix. */
export function billOf(invoice: string, S: Pick<CommState['settings'], 'invPrefix' | 'billPrefix'>) {
  const ip = S.invPrefix ?? '';
  // Jovial, 22 Dec (R864, replaces R822's MP prefix): RP and MP lines carry the same bill prefix
  const bp = S.billPrefix ?? '';
  return `${bp}${ip && invoice.startsWith(ip) ? invoice.slice(ip.length) : invoice}`;
}

/** A short stable fingerprint (FNV-1a, 32 bit), as C-XXXXXXX. */
const fingerprint = (text: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `C-${h.toString(36).toUpperCase().padStart(7, '0')}`;
};
/**
 * Finance, 1 Dec (the auditor's view): each line's promotion (a university promotion or additional commission, or a
 * notice) and its calculation ID, from what the engine ran: the terms version, the promotion and the working. A GSP → RP
 * line takes its university line's ID, so the two link up.
 */
function stampCalc(out: Tx[], byId: Map<string, Tx>, byApp: Map<string, AppLines>, state: CommState) {
  const noticeName = (id: string) => state.notices.find((n) => n.id === id)?.name ?? id;
  const promoOf = (t: Tx): string | undefined => {
    if (t.notice) return noticeName(t.notice);
    const base = t.matches ? byId.get(t.matches) : t.adjusts ? byId.get(t.adjusts) : t.reverses ? byId.get(t.reverses) : t;
    if (base && base !== t && (base.type === 'Promotion' || base.type === 'Additional commission')) return base.rpWhat;
    if (t.type === 'Promotion' || t.type === 'Additional commission') return t.rpWhat;
    if (t.side === 'rp' && !t.beforeNotice) {
      const rpTerms = byApp.get(t.app)?.summary.rpTerms ?? '';
      if (rpTerms.startsWith('Notice: ')) return rpTerms.slice("Notice: ".length);
    }
    return undefined;
  };
  const own = (t: Tx) => fingerprint(JSON.stringify([t.side, t.type, byApp.get(t.app)?.terms ?? '', t.promo ?? '', t.what, t.trace ?? []]));
  for (const t of out) t.promo = promoOf(t);
  for (const t of out) if (t.side === 'uni') t.calc = own(t);
  for (const t of out) if (t.side === 'rp') t.calc = (t.matches && byId.get(t.matches)?.calc) || own(t);
}
