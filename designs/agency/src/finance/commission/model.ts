/**
 * Commissions (Jovial, PM, 9 Nov: the PRD's Commissions tab). What GSP records about what each university pays it and
 * what it owes each RP. Commissions (GSP · Finance) keeps four kinds of record in Finance › Setup: agreement variants,
 * one commission record per RP, notices, one set of terms per university and university groups. No payment details are kept
 * on the portal (Jovial, 10 Nov, Q45: they're exchanged by email). Everything else (commission items, transactions, their statuses, due dates and amounts) is worked out by
 * the engine (engine.ts) from those records, the enrolled applications and the actions people take, and today's date.
 *
 * This module holds the shapes and every option list and status the pages show: no page has a list of its own.
 */
import { DESTINATIONS, LEVELS, type Destination } from '../../data/courses';
import type { AppFees } from '../../data/applications';

export { DESTINATIONS, LEVELS };
/**
 * Program levels a university's terms can price: the seven final levels (R518; Jovial, 14 Dec: School, English,
 * Certificate / Diploma, Foundation, Undergraduate, Postgraduate, Doctorate; no VET or Study Abroad). Pages list the
 * levels Admin › Program levels has switched on (`commLevels` in store.ts); this is their type and the fallback order.
 */
export const COMM_LEVELS = LEVELS;
export type { Destination };
/** A level commission can be priced at (R518: English replaced ELICOS). */
export type Level = (typeof COMM_LEVELS)[number];

/** A file someone uploaded: its name and size in bytes. */
export type FileRef = { name: string; size: number };
/** Who did something, and when (ms). */
export type Stamp = { by: string; at: number };

/* ---------- settings ---------- */

/**
 * The module's settings (seeded in seed.ts, kept in the store): GSP’s own name and address (RPs bill it; it bills universities), where disputes go,
 * how long a study period is, when the financial year starts, the largest file, how GSP numbers its invoices to
 * universities (Open question 2), and the commission rules.
 */
export type Settings = {
  gsp: { name: string; lines: string[] };
  disputeEmail: string;
  /** The mailbox GSP's invoices to universities go out from, through Mail (D17). */
  invoiceFrom: string;
  /**
   * Weeks after a study period starts when its census date (or withdrawal deadline) falls, when the application holds
   * none (the sandbox's fallback, Jovial 10 Nov): the line shows the date as estimated.
   */
  fallbackWeeks: number;
  /** The month (1–12) the financial year starts (Jovial, 10 Nov, D14: a setting, April by default). */
  fyStart: number;
  maxFileMb: number;
  /** GSP's invoice to a university: {code}, {year} and {seq} filled in. */
  invoiceFormat: string;
  /** GST on GSP's invoices to universities, by destination (Jovial, 10 Nov, C6: 10% for Australia, nowhere else). */
  gst: Partial<Record<Destination, number>>;
  /** Jovial, 18 Dec: a full-time year's credits in each destination, to turn a course's length in credits into months. */
  creditsPerYear?: Partial<Record<Destination, number>>;
  /** Region groups a rate row, promotion or bonus can name instead of one country (SEA, South Asia…). */
  regionGroups: Record<string, string[]>;
  /** The RP's share after the first year (annuity), unless its record has its own: the same as year 1, a flat %, or none. */
  annuity: { rule: AnnuityRule; pct: number | null };
  /** What a new RP is shown of its commission until its record says otherwise (Jovial, 11 Nov). */
  rpView: RpView;
  /**
   * Months after a study period ends that an RP can claim its commission (the commissions team, 11 Nov, R105: 12, the
   * same in every new agreement; an agreement can say otherwise). Past it the line stays, isn't closed and the RP isn't
   * told; Finance sees it flagged and adjusts the books (Xero).
   */
  rpClaimMonths: number;
  /** Q118/Q125 (Jovial, 13 Nov): days a recovery waits with nothing to set it against before Finance chases it with a debit note. */
  recoveryChaseDays?: number;
  /** A notice's source document types. */
  /** Student types an Australian enrolment needs (new, progression, transfer). */
  studentTypes: string[];
  /** The countries whose universities need the student type (Jovial, 17 Nov: a setting, not written in the code). */
  studentTypeCountries: string[];
  /** The application status from which commission is forecast and the fee, scholarship and course start are required (17 Nov). */
  forecastFrom: string;
  /**
   * Finance, 1 Dec: the gate on Admissions' fee details. From this status on (the first past the visa stage), the
   * application can't move until these Key details are in (0 counts: entered as none).
   */
  feeGateFrom: string;
  /** Jovial, 2 Dec (A10): days before a line's invoice window closes that it's flagged as closing soon. */
  feeGateFields: FeeGateField[];
  /** The day commissions went live on the portal (17 Nov: old commissions stay in the old portal): no task's clock starts before it. */
  liveFrom: string;
  /** Why a university paid less than a line's amount (Jovial, 10 Nov, Q44): the reasons Record payment offers. */
  partReasons: string[];
  /** 17 Nov (Jovial, Finance demo): what Mark not payable offers; 'Other' asks for a few words. */
  notPayableReasons?: string[];
  /** Lav, 18 Nov: why Finance sends an RP's invoice back; 'Other' asks for a few words. */
  sendBackReasons?: string[];
  /** Lav, 18 Nov (R158): GST a GST-registered RP adds to its filled-in invoice, in %; Jovial, 10 Dec: by the RP's country. */
  rpGst?: Partial<Record<string, number>>;
  /** Suman, 18 Nov: the prefix of GSP's invoice numbers to universities (from Xero) and of the matching bill number on the RP's lines. */
  invPrefix?: string;
  /** Jovial, 22 Dec (R864, replaces R822's MP prefix): one bill prefix for RP and MP lines alike; GSP's own (never shown to an RP or MP). */
  billPrefix?: string;
  /** Suman, 7 Dec (R491): the prefix of GSP's credit note numbers (CN-), a sequence of its own beside invoices'. */
  cnPrefix?: string;
  /**
   * Reminders, email and bell (Jovial, 10 Nov, Q47), in days, Finance's own only: from a University → GSP line's due
   * date while it isn't paid, and after an approved RP line's Pay within. No escalation. Jovial, 3 Dec (R280): the RP
   * gets no reminders about its invoice (`rpInvoice` and N21 are gone).
   */
  /** raise (Suman, 7 Dec): days after a University → GSP line is Ready to invoice; Finance is reminded while it isn't invoiced. */
  reminders: { uniPayment: number[]; rpPayment: number[]; raise?: number[] };
  /**
   * Jovial, 3 Dec ("mentions should just be a notification perhaps"; T104 is off): a university's message in an
   * application's chat that names any of these words notifies the people in this queue (its id, from the queue
   * settings) on the bell. No task.
   */
  chatAlert?: { words: string[]; queue: string };
  /** R202 (Jovial and Suman, 27 Nov): how each line goes to Xero in an Export for Xero. */
  xero?: XeroSettings;
};
/**
 * R202: an account rule. The first rule that matches a line's side, type (a difference, credit note, clawback or recovery
 * counts as the line it changes; no types: any) and enrolment year (`earlier`: the enrolment started in an earlier financial
 * year, Suman's annuity) gives its account code and name, as Xero has it.
 */
export type AccountRule = { side: Side; types: string[]; earlier?: boolean; account: string };
/** A bank account money comes into (R202): its Xero account code and currency. */
export type BankAccount = { name: string; code: string; currency: string };
export type XeroSettings = {
  accountRules: AccountRule[];
  /** Won't be collected (R202): the credit note's account. */
  badDebtAccount: string;
  /** Xero's tax types: a university with GST and one without; an RP with an ABN and one without. */
  tax: { income: string; freeIncome: string; expense: string; freeExpense: string };
  /** The two tracking categories and Dest Country's two options. */
  tracking: [string, string];
  onshore: [string, string];
  banks: BankAccount[];
  /** Write off the rest: why it isn't coming. The first is a credit note against revenue, the second bad debt. */
  writeOffKinds: [string, string];
  /** Finance's import file headings (Suman's own templates). */
  salesColumns: string[];
  billColumns: string[];
  /** Jovial, 17 Dec: the Payments file's headings: a refund GSP made against a credit note (Mark refunded). */
  paymentColumns?: string[];
};
/**
 * What an RP is shown of its commission (Jovial, 11 Nov): which kinds of line, and which study periods. GSP sees every
 * line. A line the RP can't see is never shown to it: asking for its invoice changes the line's status for Finance and
 * sends nothing to the RP. Set per RP on its commission record (Finance or RP Ops); Settings holds the default.
 * Promotions count as course commission; an Adjustment follows the line it adjusts.
 */
export const RP_VIEW_KINDS = ['Course commission', 'Tier top-up', 'Additional commission', 'Bonus'] as const;
export type RpViewKind = (typeof RP_VIEW_KINDS)[number];
/** R112 (13 Nov): what the RP is shown before its invoice is asked for: its first payment as an estimate, or nothing. */
/** Jovial, 2 Dec: by default the RP sees its first year (every study period's course commission in year 1, e.g. two semesters) as estimates. */
export const RP_VIEW_PERIODS = ['First year', 'First study period only', 'Nothing'] as const;
export type RpViewPeriods = (typeof RP_VIEW_PERIODS)[number];
export type RpView = { kinds: RpViewKind[]; periods: RpViewPeriods };
/** In words, for a Commission tab and a log line. */
export const rpViewText = (v: RpView) => `${v.kinds.length ? v.kinds.join(', ') : 'Nothing'}; before its invoice is asked for, ${v.periods === 'Nothing' ? 'nothing' : v.periods === 'First year' ? 'its first year’s commission as an estimate' : 'its first payment as an estimate'}`;
export const ANNUITY_RULES = ['Same as year 1', 'Flat %', 'None'] as const;
export type AnnuityRule = (typeof ANNUITY_RULES)[number];

/* ---------- agreements ---------- */

/** Jovial, 14 Dec: "Tier" (was Tiered by enrolments). */
export const SHARE_TYPES = ['Flat', 'Tier'] as const;
export type ShareType = (typeof SHARE_TYPES)[number];
/** How an agreement's bands count enrolments (Jovial, 10 Nov, D14; 13 Nov: no two intakes; 16 Dec: no academic year, as Nesil's). */
export const COUNTED_PER = ['Financial year', 'Calendar year', 'Intake'] as const;
export type CountedPer = (typeof COUNTED_PER)[number];
/** Jovial, 15 Dec (engineering walkthrough): “Intake” reads “Intake (monthly)”, so it's clear each intake month counts on its own. */
export const countedText = (c: string) => (c === 'Intake' ? 'Intake (monthly)' : c);
/** Jovial, 16 Dec: an agreement can be retired again (reverses 15 Dec, R609): RP Ops can't send it; RPs on it keep it until they accept another. */
export const AGREEMENT_STATUSES = ['Active', 'Retired'] as const;
export type AgreementStatus = (typeof AGREEMENT_STATUSES)[number];
export const YES_NO = ['No', 'Yes'] as const;

/** A band of enrolments and its share or rate: from and to (to null: and above). */
/**
 * A band of enrolments and its share or rate: from and to (to null: and above). `amt` (Jovial, 2 Dec, A4): a university
 * tier band can pay a fixed amount per student instead of a rate; then `pct` is 0 and the band's amount is the course
 * commission for each student in it.
 */
export type Band = { from: number; to: number | null; pct: number; amt?: number | null };

/** What an agreement says: the share, its bands, how they're counted, what's passed on, how soon GSP pays. */
export type AgreementTerms = {
  /** Months after a study period ends that the RP can claim (R105); empty: Settings'. */
  claimMonths?: number | null;
  shareType: ShareType;
  share: number | null;
  bands: Band[];
  countedPer: CountedPer;
  /** The month an academic year starts (1–12), when that's what the bands count by. */
  yearStart?: number;
  retro: boolean;
  /** Retrospective only once the top band is reached (the sandbox's "top tier only"). */
  retroTop?: boolean;
  /** Share of any additional commission passed on (%); null: the same as the share. */
  addl: number | null;
  /**
   * The agreement's own bonuses (Jovial, 9 Nov): paid to the RP whether or not GSP meets a university's bonus tier. No
   * RP gets a share of a bonus a university pays GSP.
   */
  bonuses: AgreementBonus[];
  payDays: number;
  /** Jovial, 13 Nov (R752, 21 Dec): no free-text details: the document says the rest. */
  doc: FileRef | null;
};
/** When an agreement's bonus is paid: on every enrolment, or on the enrolment that reaches a number in the agreement's counting window. */
/** How a program level's commission is set on University terms (Jovial, 18 Nov): a rate or a fixed amount, one of them. */
export const EARN_KINDS = ['Rate (%)', 'Fixed amount'] as const;
export const AB_WHEN = ['Every enrolment', 'At an enrolment number'] as const;
export type AbWhen = (typeof AB_WHEN)[number];
/**
 * An agreement's bonus: its description and amount, and when (`nth`: the enrolment number, for At an enrolment number).
 * The amount is in `currency` (Jovial, 18 Nov: a currency from Currency exchange); none: the enrolment's university
 * currency, as before (Q67). The line is made in that currency.
 */
export type AgreementBonus = { id: string; desc: string; amount: number; when: AbWhen; nth: number | null; currency?: string };
/**
 * An agreement variant. `earlier`: its terms before each edit, with the day they stopped: an edit has an Effective
 * from date (Jovial, 10 Nov, Q41), and an enrolment takes the terms in force on its intake start date.
 */
export type Agreement = AgreementTerms & { id: string; name: string; status: AgreementStatus; created: Stamp; updated: Stamp; earlier: (AgreementTerms & { until: string; saved?: Stamp })[] };

/* ---------- RP records ---------- */

/**
 * One commission record per RP: its agreement from a date (`moves`: the agreements it was on before); `ownFlat`: its own
 * flat share instead of the agreement's (the sandbox's "own flat %"); `annuityPct`: its own share after the first year.
 * No tax line (Jovial, 10 Nov, D8: Phase 2) and no payment details (Q45).
 */
/** The fee details the gate can ask for (Finance, 1 Dec), as Key details names them. */
// Jovial, 18 Dec: no material fee field
export const FEE_GATE_FIELDS = ['tuition fee', 'scholarship'] as const;
export type FeeGateField = (typeof FEE_GATE_FIELDS)[number];
export type RpRecord = { rp: string; agreement: string; from: string; /** Jovial, 13 Nov: the last day the agreement applies (empty: open-ended). */ to?: string; /** R158 (Lav, 18 Nov): an Australian-registered RP's ABN, when it's registered for GST (its filled-in invoice adds GST). */ abn?: string; ownFlat?: number | null; annuityPct?: number | null; view?: RpView | null; /** Jovial, 22 Dec (R912): the RP's signed copy of its current agreement, kept when RP Ops accepts it; none: "No document yet." */ signed?: FileRef | null; moves: { agreement: string; from: string }[]; created: Stamp; updated: Stamp };

/* ---------- notices ---------- */

/**
 * What a notice gives (Jovial, 10 Nov: the sandbox's notice structures): a bonus per enrolment, a share, a tiered share,
 * a share plus an amount per enrolment, a milestone lump sum (once GSP is paid for N enrolments under it, even after it
 * ends), or a % of the student's tuition fee.
 */
export const BENEFITS = ['Bonus per enrolment', 'Share', 'Tiered share', 'Share plus amount per enrolment', 'Milestone', '% of tuition'] as const;
/**
 * Jovial, 18 Dec (the real notices): five benefits. A flat share, a tiered share and a % of tuition replace the RP's
 * agreement share; a bonus and a milestone are paid on top. "Share plus amount per enrolment" is gone (a share notice and
 * a bonus notice do it, as Vietnam's two documents do); notices saved with it still work.
 */
export const NOTICE_BENEFITS = ['Bonus per enrolment', 'Share', 'Tiered share', 'Milestone', '% of tuition'] as const satisfies readonly Benefit[];
/** A benefit's words: the saved value Share reads "Flat share". */
export const benefitLabel = (b: string) => (b === 'Share' ? 'Flat share' : b);
/** Jovial, 18 Dec: does the benefit replace the agreement's share (else it's paid on top)? */
export const REPLACES: Record<string, boolean> = { 'Bonus per enrolment': false, Share: true, 'Tiered share': true, 'Share plus amount per enrolment': true, Milestone: false, '% of tuition': true };
/**
 * How a share notice combines with the RP's own terms (D12): it adds on top, or it's a separate box (not counted in the
 * RP's tier). Q142 (Jovial, 16 Nov): the options in plain words. Jovial, 14 Dec (Deepesh, 10 Dec): no "higher of the two"
 * (one notice goes to RPs on different contracts, so there's nothing to compare): a notice is worked out on its own and
 * paid on top of the contract. A notice saved with the old choice is read as Added (`combineOf`).
 */
export const COMBINES = ['Added to the RP’s share', 'Counted separately (own band)'] as const;
export const [ADDS, SEPARATE] = COMBINES;
export type Combine = (typeof COMBINES)[number];
/** A notice's combine, read safely: Counted separately, else Added (the default, and what "higher of the two" became). */
export const combineOf = (c?: string): Combine => (c === SEPARATE ? SEPARATE : ADDS);
/**
 * Jovial, 14 Dec (vetting the combine per benefit): every notice is paid on top of the RP's own terms; the one choice
 * left is a tiered share's: whether its students also count toward the RP's own tier (only RPs whose agreement is
 * tiered are affected). A notice saved before reads its old "Counted separately" as No. Other benefits: always Yes.
 */
export const countsToTier = (n: Pick<Notice, 'benefit' | 'countsToTier' | 'combine'>) => (n.benefit === 'Tiered share' ? n.countsToTier ?? combineOf(n.combine) !== SEPARATE : true);
/** A milestone: the lump sum due once GSP has been paid for `count` enrolments under the notice. */
export type Milestone = { count: number; amount: number };
export type Benefit = (typeof BENEFITS)[number];
export const NOTICE_STATUSES = ['Upcoming', 'Active', 'Expired'] as const;
export type NoticeStatus = (typeof NOTICE_STATUSES)[number];
export type Notice = {
  id: string;
  name: string;
  doc: FileRef;
  /** Only these intake months (YYYY-MM): the commencement filter; empty: every intake. */
  intakes?: string[];
  /** Jovial, 15 Dec (engineering walkthrough): one intake condition, from a month (and to one, or open); `intakes` is kept for notices saved before. */
  intakeFrom?: string;
  intakeTo?: string;
  /** Jovial, 2 Dec: applications created between these days (the application's created date, not its enrolment). */
  starts: string;
  ends: string;
  dests: Destination[];
  unis: string[];
  levels: Level[];
  benefit: Benefit;
  /** A bonus's amount (and milestones' amounts), in `currency` (Jovial, 18 Nov); none: each enrolment's university currency (Q67). */
  amount: number | null;
  currency?: string;
  share: number | null;
  bands: Band[];
  /** A tiered share counted retrospectively: the band reached raises the earlier enrolments it covers (Q57). */
  retro: boolean;
  /** Replaced 14 Dec by `countsToTier` (kept to read notices saved before). */
  combine?: Combine;
  /** Jovial, 14 Dec: a tiered share's students also count toward the RP's own tier (default yes). */
  countsToTier?: boolean;
  milestones?: Milestone[];
  /** % of tuition: the share of the student's first-year tuition fee (with per-university rates: every other university's). */
  tuitionPct?: number | null;
  /** % of tuition per university (Jovial, 30 Nov): a chosen university's own %, in place of `tuitionPct`. */
  tuitionByUni?: { uni: string; pct: number }[];
  /** Jovial, 18 Dec (Nepal: ULaw 15% on Law, 20% the rest): a study area's own % at a university (no university: everywhere). */
  tuitionByArea?: { /** Jovial, 18 Dec: several universities (none: every one); `uni` is the single one saved before. */ unis?: string[]; uni?: string; area: string; pct: number }[];
  /** Jovial, 18 Dec (Vietnam bonus: AUD 300 in Australia or New Zealand, AUD 200 elsewhere): a destination's own amount. */
  amountByDest?: { dest: string; amount: number }[];
  /** Jovial, 18 Dec: which enrolments count, as conditions (program level, study area, courses, intake, nationality, current country, student type, onshore, course length). Destinations and universities stay `dests` and `unis`. */
  cond?: Cond;
  /** The RPs (by id) that may use it, alongside every RP in `regions` (Jovial, 2 Dec: either or both). */
  rps: string[];
  /** Master partners it's issued to (Jovial, 2 Dec): it raises only the MP's own lines, on its RPs' enrolments. */
  mps?: string[];
  regions?: string[];
  /** RPs taken off it, and the day (Jovial, 10 Nov, Q65): their enrolments before that day keep it. */
  removed: { rp: string; on: string }[];
  /** RP Ops (BAP) issues a notice Finance created (Jovial, 11 Nov, Q107, R103): until then it applies to nobody and no RP sees it. */
  issued?: Stamp | null;
  created: Stamp;
  updated: Stamp;
};

/* ---------- master partner terms (Jovial, 2 Dec) ---------- */

/**
 * How GSP pays a master partner (MP) and the RPs linked to it. A: GSP pays only the MP, at its %, on every enrolment of its
 * RPs; they get no lines from GSP (the MP settles with them off the platform). B: the RP is paid as its agreement says, and
 * the MP gets its own line at its %, on top (or, when `fromRp`, taken from the RP's share).
 */
export const MP_MODELS = ['All through the MP', 'MP on top'] as const;
export type MpModel = (typeof MP_MODELS)[number];
/** Jovial, 10 Dec: the models in Finance's words, by who GSP pays (the saved values stay). */
export const MP_MODEL_LABEL: Record<MpModel, string> = { 'All through the MP': 'Only MP', 'MP on top': 'Both MP & RP' };
/** An MP's terms as they stand from a day: flat only (an MP has no tiers), % of what GSP earns from the university. */
export type MpTermsBody = {
  model: MpModel;
  share: number;
  /** % of a university's additional commission passed on (null: the flat %). */
  addl: number | null;
  /** Model B: the MP's % comes out of the RP's share instead of on top of it. */
  fromRp: boolean;
  /** Its payout currency (empty: the university's) and whether it's registered for GST. */
  currency: string;
  gst: boolean;
  /** Days to pay the MP once its invoice is approved. */
  payDays: number;
  /** Jovial, 22 Dec (R913): the MP terms document (the signed terms), to preview on the MP's Commission tab; none: "No document yet." */
  doc?: FileRef | null;
};
/** An MP's terms (Setup › Master partner terms): they change from a day (no back-dating) and never end. */
export type MpTerms = MpTermsBody & {
  id: string;
  mp: string;
  from: string;
  /** Earlier versions, each until the day the next one started. */
  earlier: (MpTermsBody & { from: string; until: string; saved?: Stamp })[];
  created: Stamp;
  updated: Stamp;
};

/* ---------- university terms ---------- */

export const FEE_BASES = ['Tuition before scholarship', 'Tuition after scholarship'] as const;
export type FeeBasis = (typeof FEE_BASES)[number];
/** Jovial, 10 Dec: the fee basis in Finance's words, gross or net of the scholarship (the saved values stay). */
export const FEE_BASIS_LABEL: Record<FeeBasis, string> = { 'Tuition before scholarship': 'Gross tuition', 'Tuition after scholarship': 'Net tuition' };
/**
 * Jovial, 14 Dec: what Net tuition takes off the tuition fee: everything in the application's fee fields that reduces
 * it: scholarships and discounts (the scholarship field holds both) and the material fee. No setting: the fields say it.
 */
// Jovial, 18 Dec: no material fee field: Net tuition takes off scholarships and discounts only
export const netOff = (f: { scholarship?: number | null } | undefined | null) => f?.scholarship ?? 0;
/** "scholarship GBP 2,000 and material fee GBP 300 a year", for the working. */
export const netOffWords = (f: { scholarship?: number | null; material?: number | null } | undefined | null, money: (n: number, c: string) => string, cur: string) =>
  [f?.scholarship ? `scholarships and discounts ${money(f.scholarship, cur)}` : ''].filter(Boolean).join(' and ');
/**
 * When a study period's commission is earned, and which of the application's dates (filled in by Admissions) says
 * when that is, per study period. Enrolment confirmed's study period 1 is the day the application became Student enrolled.
 */
export const TRIGGERS = [
  { label: 'Census date', field: 'census', date: 'Census date' },
  { label: 'Enrolment confirmed', field: 'confirmed', date: 'Enrolment confirmed on' },
  { label: 'Fees paid', field: 'paid', date: 'Fees paid on' },
  // the sandbox's Withdrawal deadline: the study period's start + the terms' weeks (Settings' fallback when blank); no date to fill in
  { label: 'Withdrawal deadline', field: 'census', date: 'Withdrawal deadline' },
] as const satisfies readonly { label: string; field: keyof Pick<AppFees, 'census' | 'confirmed' | 'paid'>; date: string }[];
/** How the university pays commission (the sandbox's pay unit): a period of the year, per unit of study, or on each fee payment. */
/**
 * `charges` (Jovial, 10 Dec): what Chargeable for offers with each commission frequency: the whole course, or a count
 * in the frequency's own period (and years); credit points where the fee is per year of study; units only per unit.
 */
export const PAY_UNITS = [
  // `short` (Jovial, 18 Dec): the period's word in "Year 1, Tri 2"
  { label: 'Year', per: 1, one: 'Year', short: 'Year', charges: ['Whole course', 'Years'] },
  { label: 'Semester', per: 2, one: 'Semester', short: 'Sem', charges: ['Whole course', 'Semesters', 'Years'] },
  { label: 'Trimester', per: 3, one: 'Trimester', short: 'Tri', charges: ['Whole course', 'Trimesters', 'Years'] },
  { label: 'Term', per: 4, one: 'Term', short: 'Term', charges: ['Whole course', 'Terms', 'Years'] },
  // Jovial, 16 Dec: no Per unit and no Each fee payment: every line, first to last, is worked out at enrolment from the
  // course's dates and the fee a year, for every program level
] as const;
export type PayUnit = (typeof PAY_UNITS)[number]['label'];
/** How long commission is chargeable (the sandbox's Chargeable for): the whole course, N periods, the first N credit points, or fees up to an amount. */
export const CHARGE_UNITS = [
  { label: 'Whole course', months: 0 },
  { label: 'Years', months: 12 },
  { label: 'Semesters', months: 6 },
  { label: 'Trimesters', months: 4 },
  { label: 'Terms', months: 3 },
  // Jovial, 16 Dec: no Credit points either: Whole course, N years or N of the frequency's own periods
  // Jovial, 2 Dec (A6): no longer offered; the cap per student covers it. Kept so records saved with it still read.
  { label: 'Fees up to', months: 0 },
] as const;
export type ChargeUnit = (typeof CHARGE_UNITS)[number]['label'];
export type Charge = { unit: ChargeUnit; n: number | null };
/**
 * Conditions a rate row, promotion, additional commission or bonus can carry (the sandbox's): intake start dates, intake
 * months (YYYY-MM), the student's country or region group, courses (by name), levels and campuses. Empty: no condition.
 */
/**
 * Jovial, 2 Dec (A12): `notLevels`, every level except these ("everything but English"); `courseTypes`, direct entry or a
 * pathway (a course's type comes from its level, by Settings' pathway levels).
 */
export type Cond = { from?: string; to?: string; intakes?: string[]; /** The student's nationality (the countries chosen). */ regions?: string[]; /** Jovial, 15 Dec: the country the student lives in now (the student record's country). */ countries?: string[]; courses?: string[]; levels?: Level[]; notLevels?: Level[]; courseTypes?: CourseType[]; campuses?: string[]; /** Jovial with Suman, 15 Dec: study modes (Full time, Part time, Online, Blended, Pathway). */ modes?: string[]; /** Jovial, 18 Dec: the course's study areas (Admin's list). */ areas?: string[]; /** Jovial, 18 Dec: the application's student type (New, Progression, Transfer: asked where Settings says). */ studentTypes?: string[]; /** Jovial, 18 Dec: onshore only: the student's current country is the application's destination. */ onshore?: boolean; /** Jovial, 18 Dec (Vietnam bonus): courses this many months long or longer. */ minMonths?: number };
/** A course's type (Jovial, 2 Dec): direct entry, or a pathway (Settings' pathway levels). */
export const COURSE_TYPES = ['Direct entry', 'Pathway'] as const;
export type CourseType = (typeof COURSE_TYPES)[number];
/** The charge units Finance can pick (2 Dec, A6: not Fees up to). */
export const CHARGE_CHOICES = CHARGE_UNITS.filter((x) => x.label !== 'Fees up to');
/** A rate row: what it matches (level, course, campus, student's region, study period: 2, 3+, 1-2) and its % or fixed amount; the most specific match wins. */
/**
 * A rate row: what it matches and its % or fixed amount; the most specific match wins. Jovial, 2 Dec (A2–A4): students
 * from several countries or region groups (`regions`), some intakes (`intakes`, YYYY-MM), and its own tier bands
 * (`bands`: the row's students counted on their own, as the terms count, the band setting the row's rate or amount).
 * `region` and `period` are the old single country and study period, still read for records saved with them.
 */
export type RateRow = { /** Jovial, 18 Dec: an exception's other conditions (study area, student type, onshore, course length). */ cond?: Cond; level?: Level; course?: string; campus?: string; regions?: string[]; /** Jovial, 15 Dec: the student's current country. */ countries?: string[]; intakes?: string[]; /** Jovial with Suman, 15 Dec: the course's study modes. */ modes?: string[]; bands?: Band[]; region?: string; period?: string; pct: number | null; amt: number | null; /** Jovial with Suman, 15 Dec: the rate by year of the course (year 2 on; the last carries on); `pct` is year 1. */ yearPcts?: number[] };
/** How a university promotion combines with the rate: the higher wins, it replaces the rate, or it adds its own line. */
export const PROMO_COMBINES = ['Highest wins', 'Replaces the rate', 'Additional line'] as const;
export type PromoCombine = (typeof PROMO_COMBINES)[number];
export type Promo = { id: string; name: string; pct: number | null; amt: number | null; combine: PromoCombine; cond: Cond };
/** A band's own bonus per student (a fixed amount, or % of the first-year fee): band 1 is the first. */
export type BandBonus = { band: number; kind: AddlKind; value: number };
/**
 * A bonus scheme, GSP's own and never shared with RPs (the sandbox's): per student, once N students enrol (on the Nth),
 * or an amount per student by how many enrol; counted per the terms' counting year (or its own), retrospectively unless
 * not, optionally per source country, and only the students its conditions cover.
 */
export const BONUS_PER = ['Per student', 'At a number', 'By count'] as const;
export type BonusPer = (typeof BONUS_PER)[number];
/** Jovial, 10 Dec: what each way of paying a bonus scheme means, in the picker. */
export const BONUS_PER_LABEL: Record<BonusPer, string> = { 'Per student': 'Every student', 'At a number': 'Once, at a number', 'By count': 'By count, per student' };
export type CountBand = { from: number; to: number | null; value: number; kind: AddlKind };
export type BonusScheme = { id: string; name: string; per: BonusPer; kind: AddlKind; value: number; threshold: number | null; bands: CountBand[]; countedPer?: UniCountedPer; /** Jovial, 18 Dec: its own academic year's first month. */ yearStart?: number; retro: boolean; perCountry: boolean; /** Jovial, 16 Dec: per country by nationality (unset) or where the student lives now. */ countryBy?: CountryBy; cond: Cond };
export type Trigger = (typeof TRIGGERS)[number]['label'];
export const TRIGGER_LABELS = TRIGGERS.map((t) => t.label) as Trigger[];
/** The work rules commission tasks come from (Admin › Work rules). */
export const COMM_RULES = { raise: 'T86', chase: 'T87', fix: 'T88', request: 'T89', check: 'T90', pay: 'T91', recover: 'T92', rpfix: 'T103', window: 'T105', lapsed: 'T106', primary: 'T111', withdrew: 'T113' } as const;
/** When GSP can invoice a study period (Jovial, 2 Dec, A7): the date it counts from, plus Invoice on's weeks. */
/** Jovial, 15 Dec: a student's country, by nationality or where they live now. */
export const COUNTRY_BY = ['Nationality', 'Current country'] as const;
export type CountryBy = (typeof COUNTRY_BY)[number];
export const INVOICE_ON = ['Census date', 'Course start', 'Enrolment confirmed', 'Fees paid'] as const;
export type InvoiceOn = (typeof INVOICE_ON)[number];
/**
 * Jovial, 15 Dec (engineering walkthrough): Earned on is gone. Invoice on, plus its weeks, is required and does both
 * jobs: its date is when a study period's commission is earned (the line's date, and the day a withdrawal must come
 * before for the line to stay payable), and the line is Ready to invoice once that date plus the weeks has passed.
 * Course start is earned on the withdrawal deadline (the start plus the weeks). The engine still reads `trigger`, set
 * from Invoice on when terms are saved; terms saved before keep theirs and are read back as an Invoice on.
 */
export const invoiceOnOf = (T: Pick<TermsBody, 'invoiceOn' | 'invoiceWeeks' | 'trigger' | 'triggerWeeks'>): { on: InvoiceOn | null; weeks: number | null } =>
  T.invoiceOn
    ? { on: T.invoiceOn, weeks: T.invoiceWeeks ?? 0 }
    : T.trigger === 'Withdrawal deadline'
      ? { on: 'Course start', weeks: T.triggerWeeks }
      : (INVOICE_ON as readonly string[]).includes(T.trigger)
        ? { on: T.trigger as InvoiceOn, weeks: 0 }
        : { on: null, weeks: null };
/** Invoice on in words: “Census date + 2 weeks”. */
export const invoiceOnText = (T: Parameters<typeof invoiceOnOf>[0]) => {
  const { on, weeks } = invoiceOnOf(T);
  return on ? `${on}${weeks ? ` + ${weeks} week${weeks === 1 ? '' : 's'}` : ''}` : 'Not set';
};
/** The engine's earned-on date for an Invoice on (Course start: the withdrawal deadline, the start plus the weeks). */
export const triggerOf = (on: InvoiceOn, weeks: number | null): { trigger: Trigger; triggerWeeks: number | null } =>
  on === 'Course start' ? { trigger: 'Withdrawal deadline', triggerWeeks: weeks ?? 0 } : { trigger: on, triggerWeeks: null };
export const ADDL_KINDS = ['Amount', '%'] as const;
export type AddlKind = (typeof ADDL_KINDS)[number];
/** When an additional commission is earned: on enrolment, or with study period 1's trigger. */
export const ADDL_WHEN = ['On enrolment', 'With study period 1'] as const;
/** Jovial, 16 Dec: the same words as University terms' Invoice on: the day the line is dated and can be invoiced. */
export const ADDL_WHEN_LABEL: Record<(typeof ADDL_WHEN)[number], string> = { 'On enrolment': 'Enrolment confirmed', 'With study period 1': 'With first study period' };
export type AddlWhen = (typeof ADDL_WHEN)[number];
/**
 * Suman with Jovial, 8 Dec: how an additional commission (or a bonus per student) is paid, like the base commission's
 * "How and when GSP is paid". Same as base commission: one line with each study period the base is paid on (a % of that
 * period's fee; an amount paid in full each time: Jovial, 16 Dec). Unset: Same as base commission for a %, Once for an amount.
 */
/**
 * Jovial, 18 Dec: For all lines (one with every base line, each ready with it), First line (once, a % of the first-year
 * fee, ready with the first base line) or First year (one with each of year 1's base lines). No Invoice on: each extra
 * line is ready when its base line is. Saved values read: Same as base commission and Each year of the course as For all
 * lines, Once as First line.
 */
export const ADDL_PAID = ['For all lines', 'First line', 'First year'] as const;
export type AddlPaid = (typeof ADDL_PAID)[number] | 'Same as base commission' | 'Once' | 'Each year of the course';
export const addlPaidOf = (a: { kind: string; paid?: AddlPaid }): (typeof ADDL_PAID)[number] =>
  a.paid === 'Once' ? 'First line' : a.paid === 'Same as base commission' || a.paid === 'Each year of the course' ? 'For all lines' : a.paid ?? (a.kind === '%' ? 'For all lines' : 'First line');
export type Addl = { id: string; desc: string; kind: AddlKind; value: number; when: AddlWhen; cond?: Cond; paid?: AddlPaid };
/**
 * Extra commission (Jovial, 16 Dec, after the engineering walkthrough): promotions, additional commission and GSP's bonus
 * schemes as one kind of rule Finance adds any number of times. None is shared with the RP. Each item says what it pays,
 * how it sits with the base rate, which students it's paid for, and when. The engine still reads the three kinds: an item
 * is saved as the one its answers describe (`src` keeps an item read from one kind as that kind while its answers fit).
 */
export const EXTRA_WITH = ['On top, as its own line', 'Higher of the two', 'Replaces the rate'] as const;
export type ExtraWith = (typeof EXTRA_WITH)[number];
export const EXTRA_FOR = ['Every student', 'Once, at a number', 'By count, per student'] as const;
export type ExtraFor = (typeof EXTRA_FOR)[number];
export type Extra = {
  id: string;
  src?: 'promo' | 'addl' | 'bonus';
  name: string;
  kind: AddlKind;
  value: number;
  withBase: ExtraWith;
  forWhom: ExtraFor;
  threshold: number | null;
  bands: CountBand[];
  countedPer?: UniCountedPer;
  /** Jovial, 18 Dec: an academic year's first month, when this item counts per academic year. */
  yearStart?: number;
  retro: boolean;
  perCountry: boolean;
  countryBy?: CountryBy;
  when: AddlWhen;
  paid?: AddlPaid;
  cond: Cond;
};
const PER_OF: Record<ExtraFor, BonusPer> = { 'Every student': 'Per student', 'Once, at a number': 'At a number', 'By count, per student': 'By count' };
const WITH_OF: Record<PromoCombine, ExtraWith> = { 'Highest wins': 'Higher of the two', 'Replaces the rate': 'Replaces the rate', 'Additional line': 'On top, as its own line' };
const blankExtra = (): Omit<Extra, 'id' | 'name' | 'kind' | 'value' | 'withBase' | 'forWhom' | 'cond'> => ({ threshold: null, bands: [], retro: true, perCountry: false, when: 'With study period 1' });
/** The three kinds as Extra commission items (promotions, then additional commission, then bonus schemes). */
export function toExtras(t: { promos?: Promo[]; addl?: Addl[]; bonus?: BonusScheme[] }): Extra[] {
  return [
    ...(t.promos ?? []).map((p): Extra => ({ ...blankExtra(), id: p.id, src: 'promo', name: p.name, kind: p.amt != null ? 'Amount' : '%', value: p.amt ?? p.pct ?? NaN, withBase: WITH_OF[p.combine], forWhom: 'Every student', cond: p.cond ?? {} })),
    ...(t.addl ?? []).map((a): Extra => ({ ...blankExtra(), id: a.id, src: 'addl', name: a.desc, kind: a.kind, value: a.value, withBase: 'On top, as its own line', forWhom: 'Every student', when: a.when, paid: a.paid, cond: a.cond ?? {} })),
    ...(t.bonus ?? []).map((b): Extra => ({ ...blankExtra(), id: b.id, src: 'bonus', name: b.name, kind: b.kind, value: b.value, withBase: 'On top, as its own line', forWhom: (Object.keys(PER_OF) as ExtraFor[]).find((k) => PER_OF[k] === b.per) ?? 'Every student', threshold: b.threshold, bands: b.bands, countedPer: b.countedPer, yearStart: b.yearStart, retro: b.retro, perCountry: b.perCountry, countryBy: b.countryBy, cond: b.cond ?? {} })),
  ];
}
/** Extra commission items back as the engine's three kinds. `ipOnly`: IP terms, which keep bonus schemes only. */
export function fromExtras(xs: Extra[], ipOnly = false): { promos: Promo[]; addl: Addl[]; bonus: BonusScheme[] } {
  const out = { promos: [] as Promo[], addl: [] as Addl[], bonus: [] as BonusScheme[] };
  for (const x of xs) {
    const name = x.name.trim();
    const scheme = (): BonusScheme => ({ id: x.id, name, per: PER_OF[x.forWhom], kind: x.kind, value: x.forWhom === 'By count, per student' ? 0 : x.value, threshold: x.forWhom === 'Once, at a number' ? x.threshold : null, bands: x.forWhom === 'By count, per student' ? x.bands : [], countedPer: x.countedPer, ...(x.countedPer === 'Academic year' && x.yearStart ? { yearStart: x.yearStart } : {}), retro: x.retro, perCountry: x.perCountry, ...(x.perCountry && x.countryBy ? { countryBy: x.countryBy } : {}), cond: x.cond });
    if (ipOnly) out.bonus.push(scheme());
    else if (x.withBase !== 'On top, as its own line') out.promos.push({ id: x.id, name, pct: x.value, amt: null, combine: x.withBase === 'Higher of the two' ? 'Highest wins' : 'Replaces the rate', cond: x.cond });
    else if (x.forWhom !== 'Every student' || x.src === 'bonus') out.bonus.push(scheme());
    else if (x.src === 'promo') out.promos.push({ id: x.id, name, pct: x.kind === '%' ? x.value : null, amt: x.kind === 'Amount' ? x.value : null, combine: 'Additional line', cond: x.cond });
    else out.addl.push({ id: x.id, desc: name, kind: x.kind, value: x.value, when: x.when, cond: x.cond, ...(x.paid ? { paid: x.paid } : {}) });
  }
  return out;
}
/** How a university's tier bands and bonuses count students (Jovial, 10 Nov, Q55): the year in the contract. */
export const UNI_COUNTED_PER = ['Calendar year', 'Academic year', 'Financial year', 'Intake'] as const;
export type UniCountedPer = (typeof UNI_COUNTED_PER)[number];
export type TermsBody = {
  /** Months after a study period ends that GSP can invoice the university (R105: it varies by contract); empty: no limit. */
  claimMonths?: number | null;
  /** The currency the university pays in (D20): its country's by default, editable from the contract. */
  currency?: string;
  rates: Partial<Record<Level, number>>;
  /**
   * Jovial, 14 Dec (Deepesh, 10 Dec): a level's rate by year of the course, when the contract pays differently each
   * year (UG: 15% in year 1, 12% in year 2). `rates` is year 1's; this lists year 2 on, in order. A year past the list
   * pays the last rate listed; Chargeable for still decides how many years are paid. Rates (%) only, not fixed amounts.
   */
  yearRates?: Partial<Record<Level, number[]>>;
  feeBasis: FeeBasis;
  fixed: Partial<Record<Level, number>>;
  /** Rows that differ from the rates by level (the most specific match wins). */
  rateRows: RateRow[];
  /**
   * Jovial, 2 Dec (A7): when GSP can invoice a study period, if not as soon as it's earned: on its census date, the
   * course start, the day enrolment is confirmed or the day fees are paid, plus some weeks. Empty: when earned.
   */
  invoiceOn?: InvoiceOn | null;
  invoiceWeeks?: number | null;
  trigger: Trigger;
  /** Withdrawal deadline: weeks after the study period starts (blank: Settings' fallback weeks). */
  triggerWeeks: number | null;
  payUnit: PayUnit;
  charge: Charge;
  payDays: number;
  /**
   * Jovial, 16 Dec: "When GSP is paid" for some program levels only, when the contract differs by level (postgraduate
   * paid per trimester for the first year, undergraduate per semester for the whole course). The fields above are for
   * every other level. A level is in one of these at most.
   */
  payByLevel?: PayTerms[];
  /** Jovial, 16 Dec: the program levels the main payment terms cover (the first set; empty: every level not in another set). */
  payLevels?: Level[];
  /** R202 (Jovial, 27 Nov): GST on GSP's invoices to this university, in %; empty: Settings' rate for its country. */
  gst?: number | null;
  /** The most commission per student in the first year, on the course and Tier bonus lines (additional commission isn't capped). */
  cap: number | null;
  bands: Band[];
  /** What the bands count over, and the month an academic year starts (1–12) when that's the year. */
  countedPer: UniCountedPer;
  yearStart: number;
  /** Bands counted retrospectively (the total sets everyone's band), per source country, and for some levels only. */
  tierRetro: boolean;
  tierPerCountry: boolean;
  /** Jovial, 15 Dec: what “per country” counts by: the student's nationality (unset) or where they live now. */
  tierCountryBy?: CountryBy;
  tierLevels: Level[];
  /** Jovial, 18 Dec: which students the tier counts, as conditions (levels stay `tierLevels`). */
  tierCond?: Cond;
  bandBonuses: BandBonus[];
  promos: Promo[];
  addl: Addl[];
  bonus: BonusScheme[];
  /** Jovial, 2 Dec (A1): the contract lives on the institution partner's Documents; terms saved before keep theirs. */
  contract?: FileRef | null;
  notes: string;
};
/** Jovial, 16 Dec: the "When GSP is paid" fields, which can differ by program level (TermsBody.payByLevel). */
export type PayTerms = Pick<TermsBody, 'payUnit' | 'charge' | 'trigger' | 'triggerWeeks' | 'invoiceOn' | 'invoiceWeeks' | 'payDays' | 'claimMonths'> & { id: string; levels: Level[] };
/** The terms as they apply to one program level: its own "When GSP is paid" where the terms have one for it. */
export const payFor = <T extends TermsBody>(T: T, level?: string): T => {
  const p = level ? T.payByLevel?.find((x) => x.levels.includes(level as Level)) : undefined;
  if (!p) return T;
  const { id: _id, levels: _l, ...rest } = p;
  return { ...T, ...rest };
};
/** `earlier`: each version before an edit, until the day the next one took effect, and who saved it (2 Dec). */
/** `startsFrom` (Jovial, 14 Dec): the first intake the terms apply to, asked when they're first added; empty: every intake (terms saved before). */
export type UniTerms = TermsBody & { uni: string; startsFrom?: string; created: Stamp; updated: Stamp; earlier: (TermsBody & { until: string; saved?: Stamp })[] };

/**
 * IP terms (Q56; 16 Nov: a group is an institution partner): some or all of an IP's universities counted together for a
 * tier and GSP's bonuses. A partner has an IP tier or tiers per university, never both (R124).
 */
export type UniGroup = {
  id: string;
  /** The institution partner whose terms these are (16 Nov: a group is an IP); its name is the IP's. */
  ip: string;
  name: string;
  /** The IP's universities that count toward its tier and bonuses: all of them, or some. */
  members: string[];
  bands: Band[];
  countedPer: UniCountedPer;
  yearStart: number;
  tierRetro: boolean;
  tierPerCountry: boolean;
  /** Jovial, 15 Dec: what “per country” counts by: the student's nationality (unset) or where they live now. */
  tierCountryBy?: CountryBy;
  tierLevels: Level[];
  /** Jovial, 18 Dec: which students the tier counts, as conditions (levels stay `tierLevels`). */
  tierCond?: Cond;
  bandBonuses: BandBonus[];
  bonus: BonusScheme[];
  notes: string;
  /** Jovial, 2 Dec (A11): IP terms change by version, like University terms: the terms before each edit, with the day they stopped. */
  earlier?: (GroupTerms & { until: string; saved?: Stamp })[];
  created: Stamp;
  updated: Stamp;
};
/** What an IP's terms say, version by version (Jovial, 2 Dec). */
export type GroupTerms = Pick<UniGroup, 'members' | 'bands' | 'countedPer' | 'yearStart' | 'tierRetro' | 'tierPerCountry' | 'tierCountryBy' | 'tierLevels' | 'tierCond' | 'bandBonuses' | 'bonus' | 'notes'>;

/* ---------- enrolled applications ---------- */

/**
 * An enrolled application, as the engine reads it: from the portal's applications (status Student enrolled) or the
 * seeded records of other RPs' enrolments. `withdrawn`: the day the student withdrew, if they did.
 */
/** `estimate` (Jovial, 17 Nov): the application is past Confirmation letter received but not enrolled yet: its lines are Expected, for the forecast, and it counts toward no tier or band. */
/** Jovial, 2 Dec (A11): the version of a university's terms an application uses instead of the one in force on its start (`until`: an earlier version's last day; null: the current terms). */
export type TermsPick = { app: string; uni: string; until: string | null; reason: string; by: string; at: number };
export type Enrolment = { app: string; student: string; rp: string; course: string; intake: string; enrolled: string; withdrawn?: string; /** The university's own student ID (Xero needs it on every line). */ uniRef?: string; fees?: AppFees; nationality?: string; /** Jovial, 15 Dec: where the student lives now (the student record's country). */ country?: string; /** Jovial, 2 Dec: the day the application was created (a notice's dates); a commission-only record: its enrolment day. */ created?: string; estimate?: boolean; /** Jovial, 2 Dec: what an estimate assumes until Admissions fills it in. */ assumed?: string[]; /** Jovial, 2 Dec (E27): only lines already kept or added by hand show (a secondary application, or one that never reached the forecast); why. */ only?: string; /** Jovial, 2 Dec (E28): why its lines stopped being payable (the application closed, deferred, or not enrolled in time). */ ended?: string };

/* ---------- transactions ---------- */

export type Side = 'uni' | 'rp';
export const SIDES: Record<Side, string> = { uni: 'University → GSP', rp: 'GSP → RP' };
export const SIDE_KEYS = Object.keys(SIDES) as Side[];
/** Adjustment: the difference when a line's worked-out amount changes after it was invoiced, requested or paid (Jovial, 9 Nov). */
export const TX_TYPES = ['Course commission', 'Tier bonus', 'IP commission', 'Promotion', 'Additional commission', 'Bonus', 'Tier top-up', 'Adjustment', 'Clawback', 'Recovery', 'Credit note'] as const;
/** Suman, 18 Nov: what Add lines offers. A credit note comes only from the credit note form; a recovery from a clawback (an RP-side clawback added by hand becomes one). */
export const ADDABLE_TYPES = TX_TYPES.filter((t) => t !== 'Credit note' && t !== 'Recovery');
/** Suman, 18 Nov: types that are always a minus amount. */
export const MINUS_TYPES: readonly string[] = ['Clawback', 'Recovery', 'Credit note'];
export type TxType = (typeof TX_TYPES)[number];
/**
 * Jovial, 21 Dec (engineering walkthrough): the line types, one name everywhere (table, record, filter, CSV). University
 * side exactly these four; GSP → RP two. The engine's own kinds map onto them (LINE_TYPE_OF); a difference line (a
 * credit note, adjustment, clawback or recovery) keeps its own name.
 */
export const LINE_TYPES: Record<Side, readonly string[]> = { uni: ['Course commission', 'Volume tier', 'Extra commission', 'IP commission'], rp: ['Course commission', 'Notice'] };
export const DIFF_TYPES: readonly TxType[] = ['Adjustment', 'Clawback', 'Recovery', 'Credit note'];
/** The engine's kind → the line type shown, per side. On the RP side a notice line is Notice, except a notice paying a % of tuition (Course commission, by its slot). */
export const LINE_TYPE_OF: Record<Side, Partial<Record<TxType, string>>> = {
  uni: { 'Course commission': 'Course commission', 'Tier bonus': 'Volume tier', 'Tier top-up': 'Volume tier', 'IP commission': 'IP commission', Promotion: 'Extra commission', 'Additional commission': 'Extra commission', Bonus: 'Extra commission' },
  rp: { 'Course commission': 'Course commission', 'Tier top-up': 'Course commission', 'Tier bonus': 'Course commission', 'IP commission': 'Course commission', Promotion: 'Notice', 'Additional commission': 'Notice', Bonus: 'Notice' },
};
/** RP-side slots of a notice paying a % of the tuition fee: Course commission, not Notice (Jovial, 21 Dec). */
export const TUITION_NOTICE_SLOTS: readonly string[] = ['tp:', 'mptp:'];
/** What Add line posts each line type as (the engine's kind), per side. */
export const ADD_KIND_OF: Record<Side, Record<string, TxType>> = {
  uni: { 'Course commission': 'Course commission', 'Volume tier': 'Tier bonus', 'Extra commission': 'Additional commission', 'IP commission': 'IP commission' },
  rp: { 'Course commission': 'Course commission', Notice: 'Bonus' },
};
/** What Add line offers for a side: its line types, then the differences that can be added by hand ([kind, label]). */
export const addableOf = (side: Side | ''): [TxType, string][] => {
  const k: Side = side || 'uni';
  return [...LINE_TYPES[k].map((ty) => [ADD_KIND_OF[k][ty], ty] as [TxType, string]), ...(ADDABLE_TYPES as readonly TxType[]).filter((x) => DIFF_TYPES.includes(x)).map((x) => [x, x] as [TxType, string])];
};

/** Jovial, 8 Dec (Q31): no Part paid (a payment for less goes through Paid less) and no Credited (a line credited in full
 *  is settled by its credit note: Paid, R491). */
// Jovial, 17 Dec (U20): Owed to the university, a credit note's minus line on a line the university had paid (GSP owes it back)
export const UNI_STATUSES = ['Expected', 'Ready to invoice', 'Invoiced', 'Overdue', 'Held', 'Owed to the university', 'Paid', 'Not payable'] as const;
/**
 * The RP's statuses (Jovial, 10 Nov, Q50, the Commissions flow's #21): Expected, Waiting for university (GSP's line is
 * due but not paid yet), Ready to request (GSP is paid; Finance hasn't asked for the RP's invoice yet), Invoice requested
 * (R112, 13 Nov: Finance asked; the RP sees it as To invoice), Invoice in review (the RP's invoice is with Finance), Approved, Paid; and
 * On hold, Sent back, Not payable. To recover and Recovered: a university's clawback the RP's share of which is set against its next payment (R106).
 */
export const RP_STATUSES = ['Expected', 'Waiting for university', 'Ready to request', 'Invoice pending', 'Invoice in review', 'Approved', 'Overdue to pay', 'On hold', 'Re-upload invoice', 'To recover', 'Paid', 'Recovered', 'Not payable'] as const;
export type UniStatus = (typeof UNI_STATUSES)[number];
export type RpStatus = (typeof RP_STATUSES)[number];
export type TxStatus = UniStatus | RpStatus;
export const STATUSES_OF: Record<Side, readonly TxStatus[]> = { uni: UNI_STATUSES, rp: RP_STATUSES };
/**
 * QA round 3 (S19): the statuses only a record can give a line: an invoice, a payment, a credit note, an RP's invoice or
 * a payment to the RP. Change status never sets them: Raise invoice, Record payment, Credit note, Request invoice and
 * Mark paid do. Not payable has its own action (Mark not payable, with a reason).
 */
export const RECORD_STATUSES: Record<Side, readonly TxStatus[]> = {
  uni: ['Invoiced', 'Overdue', 'Owed to the university', 'Paid', 'Not payable'],
  rp: ['Invoice pending', 'Invoice in review', 'Approved', 'Overdue to pay', 'Re-upload invoice', 'To recover', 'Paid', 'Recovered', 'Not payable'],
};
/** Jovial, 17 Dec (U22, rules 10.3 and 17): Held and On hold come only from the rules (missing terms or key details, a
 *  suspended RP): never set by hand. Paid and Not payable have their own actions (Mark paid, Mark not payable, Credit
 *  note); a recovery's To recover and Recovered come from its clawback and the payment that sets it off. */
export const RULE_STATUSES: Record<Side, readonly TxStatus[]> = { uni: ['Held'], rp: ['On hold'] };
const OWN_ACTION: Record<Side, readonly TxStatus[]> = { uni: ['Paid', 'Not payable', 'Owed to the university'], rp: ['Paid', 'Not payable', 'To recover', 'Recovered'] };
/** What Change status offers a line's side: every status no record or rule has to stand behind. */
export const handStatuses = (side: Side): TxStatus[] => STATUSES_OF[side].filter((x) => !RECORD_STATUSES[side].includes(x) && !RULE_STATUSES[side].includes(x));
/** Jovial, 17 Dec (U22): what Change status offers a line, from where it is: nothing on a line a rule holds (it moves
 *  once the cause is fixed); on a line edited in place (invoiced, requested or paid this month, or Edit (paid)) any
 *  status but a rule's or one with its own action; else the hand statuses. */
export function statusChoices(side: Side, now: TxStatus, inPlace: boolean): TxStatus[] {
  if (RULE_STATUSES[side].includes(now)) return [];
  const all = inPlace ? STATUSES_OF[side].filter((x) => !RULE_STATUSES[side].includes(x) && !OWN_ACTION[side].includes(x)) : handStatuses(side);
  return all.filter((x) => x !== now);
}

/** The status groups (the Commission lines page's tabs, but Not counted, which shows under All). */
export const GROUPS = [
  { key: 'estimate', label: 'Not yet ready', uni: ['Expected'], rp: ['Expected'], tab: true },
  { key: 'progress', label: 'In progress', uni: ['Ready to invoice', 'Invoiced', 'Overdue', 'Held', 'Owed to the university'], rp: ['Waiting for university', 'Ready to request', 'Invoice pending', 'Invoice in review', 'Approved', 'Overdue to pay', 'On hold', 'Re-upload invoice', 'To recover'], tab: true },
  { key: 'paid', label: 'Paid', uni: ['Paid'], rp: ['Paid', 'Recovered'], tab: true },
  { key: 'none', label: 'Not counted', uni: ['Not payable'], rp: ['Not payable'], tab: false },
] as const satisfies readonly { key: string; label: string; uni: readonly UniStatus[]; rp: readonly RpStatus[]; tab: boolean }[];
export type GroupKey = (typeof GROUPS)[number]['key'];
export const groupOf = (side: Side, s: TxStatus): GroupKey | undefined => GROUPS.find((g) => (g[side] as readonly string[]).includes(s))?.key;
/**
 * Commission lines' quick filters (Suman with Jovial, 2 Dec): Not ready yet (Expected only), Ready to invoice, Invoiced
 * (accounts receivable: invoiced and not paid yet), Paid, then All. On the RPs side the same steps of the RP's invoice:
 * ready to request, requested and not paid yet, paid. Lines that count toward nothing show only in All.
 */
export const QUICK = [
  // QA r3b (N4): a held line can't be invoiced, so it's Not ready yet; once it's on an invoice (or its RP invoice was
  // asked for) it's Invoiced (lines.ts, quickOfTx)
  { key: 'estimate', label: 'Not ready yet', rpLabel: 'Not ready yet', uni: ['Expected', 'Held'], rp: ['Expected', 'Waiting for university', 'On hold'] },
  { key: 'ready', label: 'Ready to invoice', rpLabel: 'Ready to request', uni: ['Ready to invoice'], rp: ['Ready to request'] },
  { key: 'invoiced', label: 'Invoiced', rpLabel: 'Invoiced', uni: ['Invoiced', 'Overdue'], rp: ['Invoice pending', 'Invoice in review', 'Re-upload invoice', 'Approved', 'Overdue to pay', 'To recover'] },
  { key: 'paid', label: 'Paid', rpLabel: 'Paid', uni: ['Paid'], rp: ['Paid', 'Recovered'] },
] as const satisfies readonly { key: string; label: string; rpLabel: string; uni: readonly UniStatus[]; rp: readonly RpStatus[] }[];
export type QuickKey = (typeof QUICK)[number]['key'];
export const quickOf = (side: Side, s: TxStatus): QuickKey | undefined => QUICK.find((g) => (g[side] as readonly string[]).includes(s))?.key;
/**
 * Jovial, 21 Dec (R757, Nesil's): a line record's path, in status words. Each stop is a status; the statuses that sit at
 * a stop on the way (held, overdue, sent back…) show there in its place.
 */
export const STATUS_PATH: { [S in Side]: { stop: TxStatus; also: readonly TxStatus[] }[] } = {
  uni: [
    { stop: 'Expected', also: ['Held'] },
    { stop: 'Ready to invoice', also: [] },
    { stop: 'Invoiced', also: ['Overdue'] },
    { stop: 'Paid', also: [] },
  ],
  rp: [
    { stop: 'Expected', also: ['Waiting for university', 'On hold'] },
    { stop: 'Ready to request', also: [] },
    { stop: 'Invoice pending', also: ['Invoice in review', 'Re-upload invoice'] },
    { stop: 'Approved', also: ['Overdue to pay', 'To recover'] },
    { stop: 'Paid', also: ['Recovered'] },
  ],
};
/** The Commission lines page's status tabs: the quick filters, then All. */
export const LINE_TABS: { key: QuickKey | 'all'; label: string; rpLabel: string }[] = [...QUICK.map((g) => ({ key: g.key, label: g.label, rpLabel: g.rpLabel })), { key: 'all', label: 'All', rpLabel: 'All' }];
/** Whether Finance has verified an application's lines (the Review filter on Commission lines, 2 Dec). */
export const REVIEW_STATES = ['To review', 'Verified'] as const;
/** Jovial, 21 Dec (engineering walkthrough): why Raise invoice and Mark paid wait (either side). */
export const VERIFY_FIRST = 'Mark verified first';
/** Jovial, 22 Dec (R860): the line action that verifies it, and the one that sends it back. */
export const VERIFY_ACTIONS = { on: 'Mark verified', off: 'Back to To review' } as const;
/** QA round 3 (S3): the Review filter's choice that leaves it off. */
export const REVIEW_ALL = 'Review: all';

/** Which lines each Commission lines action takes (the PRD's Actions table). */
export const ACTION_FROM = {
  raise: ['Ready to invoice'],
  record: ['Invoiced', 'Overdue'],
  request: ['Ready to request'],
  pay: ['Approved', 'Overdue to pay'],
} as const satisfies Record<string, readonly TxStatus[]>;
/** University lines to chase (17 Nov: Finance's IP queue): past due. */
export const CHASE: readonly UniStatus[] = ['Overdue'];
/** The RP's lines it can invoice (Earnings' Invoices to send: those GSP has asked for). */
export const TO_INVOICE: readonly RpStatus[] = ['Invoice pending', 'Re-upload invoice'];
/** GSP's line is due but the university hasn't paid it: the RP waits (Q50). */
export const WAITING_UNI: RpStatus = 'Waiting for university';
/** The RP's invoice is with Finance. */
export const IN_REVIEW: RpStatus = 'Invoice in review';
/** A university's clawback, the RP's share waiting to be set against its next payment, then set against it (R106). */
export const TO_RECOVER: RpStatus = 'To recover';
export const RECOVERED: RpStatus = 'Recovered';
/** An RP invoice GSP sent back, and a line GSP is late paying (15 Dec: named here so pages don't spell statuses). */
export const SENT_BACK: RpStatus = 'Re-upload invoice';
export const LATE: readonly TxStatus[] = ['Overdue', 'Overdue to pay'];
/** Suman, 18 Nov: lines kept only as a record: Not payable (struck through in red). */
export const NOT_PAYABLE: TxStatus = 'Not payable';
/** Jovial, 14 Dec: why an RP line past its claim window is Not payable. */
export const CLAIM_ENDED = 'Claim window ended';
export const recordClass = (s: TxStatus) => (s === NOT_PAYABLE ? 'is-void' : '');
/** University → GSP lines Finance can invoice, and those past due. */
export const READY_UNI: UniStatus = 'Ready to invoice';
/** Jovial, 17 Dec (U20): a credit note's minus line on a university line already paid in full: GSP owes it back, so it isn't owed to GSP. */
export const OWED_UNI: UniStatus = 'Owed to the university';
export const OVERDUE_UNI: UniStatus = 'Overdue';
/** Finance, 1 Dec: a university line can be paid early (before it's invoiced) from these statuses: Record payment raises its invoice first. */
export const PAY_EARLY_FROM: readonly UniStatus[] = ['Expected', 'Ready to invoice'];
/** E33 (Jovial, 2 Dec): a university line can be invoiced before its earned date too (an estimate included). */
export const RAISE_FROM: readonly UniStatus[] = ['Expected', 'Ready to invoice'];
/** GSP → RP lines GSP has approved and owes (D24: past Pay within, Overdue to pay). */
export const TO_PAY: readonly RpStatus[] = ['Approved', 'Overdue to pay'];
/** GSP → RP lines whose amount can still change until GSP is paid (D21). */
export const RP_ESTIMATE: readonly RpStatus[] = ['Expected', 'Waiting for university', 'Ready to request'];
/** Jovial, 14 Dec (Commission overview): a line not invoiced or due yet, each side; lines kept only as a record. */
export const EXPECTED_UNI: UniStatus = 'Expected';
export const EXPECTED_RP: readonly RpStatus[] = ['Expected', 'Waiting for university'];
export const SETTLED: readonly TxStatus[] = ['Paid', 'Recovered', 'Not payable'];
/** R112: Finance asks for the RP's invoice on these, with Request invoice. */
export const READY_RP: RpStatus = 'Ready to request';
/** R112: Finance has asked for the RP's invoice; the RP hasn't sent it yet. */
export const ASKED_RP: RpStatus = 'Invoice pending';
/**
 * The status as the RP reads it on Earnings (R112): a line it's shown before its invoice is asked for is its first
 * payment, an Estimate; once asked for, it's To invoice. Every other status reads the same.
 */
// Jovial, 3 Dec ("estimate is good"): a line GSP has been paid for but hasn't asked the RP to invoice yet stays an
// Estimate (R214's "To invoice soon" reverted); its note says the amount stands (parts.tsx, TxTable)
// Jovial, 18 Dec (Q3): the RP reads Expected until its invoice is asked for, then Invoice pending (GSP's own word; 21 Dec: was Invoice requested)
export const rpLabel = (s: TxStatus): string => ((RP_ESTIMATE as readonly string[]).includes(s) ? 'Expected' : s);
/** Held lines: In progress, but not ready (Earnings leaves them out of Ready to invoice). */
export const HELD: readonly TxStatus[] = ['Held', 'On hold'];
/** Commission overview's month ranges (Jovial, 15 Dec 09:56): looking back over lines that were due, or ahead over lines still open. */
export const OVERVIEW_PERIODS: readonly { key: string; label: string; months: number; past: boolean; group: string }[] = [
  ...[3, 6, 9, 12, 18, 24].map((n) => ({ key: `next-${n}`, label: `Next ${n} months`, months: n, past: false, group: 'Ahead' })),
  ...[3, 6, 9, 12, 18, 24].map((n) => ({ key: `last-${n}`, label: `Last ${n} months`, months: n, past: true, group: 'Back' })),
];
export const OVERVIEW_PERIOD_DEFAULT = 'next-6';
/** Each status's colour (as Pill tones). */
export const STATUS_TONE: Record<TxStatus, 'ok' | 'gsp' | 'you' | 'bad' | 'uni' | 'grey'> = {
  Expected: 'grey',
  'Ready to invoice': 'you',
  'Ready to request': 'you',
  'Invoice pending': 'uni',
  Invoiced: 'gsp',
  Overdue: 'bad',
  Held: 'bad',
  'On hold': 'bad',
  'Re-upload invoice': 'bad',
  Paid: 'ok',
  'Not payable': 'bad',
  'Waiting for university': 'uni',
  'Invoice in review': 'gsp',
  Approved: 'gsp',
  'Overdue to pay': 'bad',
  'To recover': 'you',
  Recovered: 'ok',
  'Owed to the university': 'gsp',
};

/**
 * What the engine can't price safely (the sandbox's exceptions, Jovial 10 Nov, D10 and D11): each holds its lines until
 * Finance fixes the terms or the application. `hold`: the lines are held; otherwise it's a warning. A rule, like the
 * statuses, not a list anyone keeps.
 */
// Q148 (Jovial, 16 Nov): six left, all gaps in a contract or in Setup; Key details are required at the right stage instead
export const EXCEPTIONS = [
  { type: 'Rate missing', hold: true, fix: 'terms' },
  { type: 'No terms', hold: true, fix: 'terms' },
  { type: 'Contract ended', hold: true, fix: null },
  { type: 'Agreement not yet in force', hold: true, fix: null },
  { type: 'RP terms not in force', hold: true, fix: 'rps' },
] as const;
export type ExceptionType = (typeof EXCEPTIONS)[number]['type'];
export type Exc = { app: string; type: ExceptionType; text: string; hold: boolean };

/* ---------- what people do (records the statuses are worked out from) ---------- */

/** GSP's invoice to a university, raised on Commission lines. */
export type UniInvoice = { number: string; uni: string; date: string; txs: string[]; by: string; at: number; /** Jovial, 17 Dec: Due in (days) as raised; else the university's Pay within. */ dueDays?: number; /** Jovial, 21 Dec: its lines' own due date, set at Raise invoice (Overdue reads it). */ due?: string; /** R202: a credit note for differences that are less (CN-{invoice}). */ credit?: boolean; /** Jovial, 17 Dec: a More credit note (the university owes more): paid like an invoice; its RP and MP shares are Ready to request at once. */ creditMore?: boolean; sent?: { from: string; to: string; by: string; at: number } };
/**
 * A payment received from a university (Jovial, 10 Nov, Q44): what came in for each line it covers (`paid`), and for a
 * line paid short, why (`short`, one of Settings' part-payment reasons). A line is Paid once what came in for it,
 * over all receipts, reaches its amount, or the rest is written off.
 */
/** Jovial, 17 Dec: GSP paid back to a university what a credit note took off a line it had paid in full (a line Owed to
 *  the university): the day it went and the bank's reference. The engine reads it: the line is Paid, refunded. */
export type Refund = { id: string; uni: string; txs: string[]; date: string; ref?: string; by: string; at: number };
export type Receipt = { id: string; uni: string; txs: string[]; amount: number | null; paid: Record<string, number>; short: Record<string, string>; date: string; by: string; at: number; /** R202: the bank account it landed in, and what landed, in that account's currency. */ bank?: string; got?: { amount: number; currency: string }; /** QA round 3 (B4): what came in for each line including GST, where the line has GST; `paid` is before GST. */ gross?: Record<string, number> };
/** The rest of a line paid short, written off by Finance (the same person may do it): the line counts as Paid. */
/** A note on an unpaid university invoice (18 Nov): the latest per invoice counts. */
export type FollowUp = { invoice: string; expected: string; comment: string; escalate: boolean; by: string; at: number };
export type WriteOff = { id: string; tx: string; amount: number; reason: string; by: string; at: number; /** R202: Settings' write-off kinds (Not owed, Won't be collected). */ kind?: string };
/** R202: a month's Export for Xero: the lines in its Sales file (transaction IDs; a write-off as wo:{id}) and its Bills file. */
export type XeroExport = { id: string; month: string; sales: string[]; bills: string[]; by: string; at: number };
/**
 * A university takes back commission it paid GSP on a line (the commissions team, 11 Nov, R106): GSP recovers the
 * RP's share of it (what was shared with the RP), set against the RP's next payments. No time limit.
 */
export type Clawback = { id: string; tx: string; amount: number; reason: string; date: string; by: string; at: number; /** Jovial, 21 Dec: raised as a credit note, Less (clawback): its number. */ cn?: string };
/**
 * A credit note (Jovial, 17 Nov, after the Finance demo): GSP reverses invoiced lines in full, never editing the invoice
 * (the month is closed in Xero). Numbered CN-{invoice}. Each credited line's place is taken by a new line: at the
 * `revised` amount when the university's statement gives one (with the fee it used, `fees`), else as worked out; with
 * `reissue`, the new lines go on that new invoice at once. A withdrawal's credit note has no reissue: the new lines are
 * Not payable.
 */
export type CreditNote = { number: string; invoice: string; uni: string; date: string; txs: string[]; revised: Record<string, number>; fees: Record<string, number>; reason: string; reissue?: string; by: string; at: number };
/**
 * A short payment (Jovial, 3 Dec, in Suman's doc; R281): a university paid less than a line was invoiced at and no more
 * is coming. `path`: **edit** while the line isn't in an Export for Xero yet (the invoiced line is edited down to what
 * was paid, then Paid; no credit note), **credit** once it has gone out (CN-{invoice} reverses it in full and a new
 * invoice, `reissue`, carries what came in). `invoiced` and `paid` are before GST, the line's own amounts: the RP's
 * share and its notice lines on top shrink by paid / invoiced. No write-off threshold: small amounts the same.
 */
export type ShortPay = { id: string; tx: string; invoice: string; uni: string; invoiced: number; paid: number; path: 'edit' | 'credit'; reason: string; date: string; by: string; at: number; credit?: string; reissue?: string };
/**
 * Finance records that a student withdrew (17 Nov): the university said so, usually in reply to an invoice. The
 * application's stage doesn't change. Lines triggered after the date are Not payable; invoiced ones are credited.
 */
export type Withdrawal = { id: string; app: string; date: string; reason: string; by: string; at: number; file?: FileRef };
/** A line Finance adds to an application by hand (17 Nov): what the rules don't make. A University → GSP line gives the RP its usual share. */
/**
 * A line Finance added by hand (17 Nov). Jovial, 22 Dec (R862): on either side, linked to an application or not (`app`
 * empty): then its university (University → GSP) or RP (GSP → RP) and its currency are its own.
 */
export type ManualLine = { id: string; app: string; side: Side; type: TxType; amount: number; period?: number; date: string; reason: string; by: string; at: number; uni?: string; rp?: string; currency?: string };
/** Commissions asked an RP for its invoice. */
export type InvoiceRequest = { id: string; rp: string; txs: string[]; date: string; by: string; at: number };
/**
 * Jovial, 21 Dec (R801): a credit note's three types. Jovial, 22 Dec (R870): the switch reads one short word each; the
 * chosen type's one line shows under it.
 */
export const CREDIT_NOTE_TYPES = [
  { key: 'less', label: 'Less', says: 'GSP gives the university money back. RP and MP lines don’t change.' },
  { key: 'more', label: 'More', says: 'The university owes GSP more. RP and MP lines don’t change.' },
  { key: 'claw', label: 'Clawback', says: 'The university took back commission it had paid; the RP’s and MP’s share is recovered.' },
] as const;
export type CreditNoteType = (typeof CREDIT_NOTE_TYPES)[number]['key'];
export const RP_INVOICE_STATES = ['To check', 'Approved', 'Sent back'] as const;
export type RpInvoiceState = (typeof RP_INVOICE_STATES)[number];
/** Jovial, 22 Dec (R873): an RP invoice's state as a pill: GSP checks it, it's approved, or it went back to the RP. */
export const RP_INVOICE_TONE: Record<RpInvoiceState, 'ok' | 'gsp' | 'bad'> = { 'To check': 'gsp', Approved: 'ok', 'Sent back': 'bad' };
/** The RP's invoice: one file, covering the requested lines it ticked. */
export type RpInvoice = { id: string; rp: string; file: FileRef; txs: string[]; by: string; at: number; state: RpInvoiceState; reason?: string; decided?: Stamp; /** 9 Dec (audit): what the RP typed when uploading: its invoice number, date and GST. */ number?: string; date?: string; gst?: number; /** Jovial, 21 Dec (R823): the payment due date Finance set on Approve (approval date + Pay within, editable). */ due?: string };
/** GSP paid an RP for some lines. */
/**
 * GSP's payment to an RP. `recovered` (Jovial, 13 Nov, Q123): how much of each recovery this payment set off, when it
 * couldn't take all of it (the rest stays To recover); a recovery listed without it was set off in full. `repaid`: the RP
 * paid a recovery back itself, after GSP's debit note (Q118).
 */
export type RpPayment = { id: string; rp: string; txs: string[]; date: string; by: string; at: number; recovered?: Record<string, number>; repaid?: boolean; /** Lav, 18 Nov: what GSP actually paid, in the currency the RP asked for, and the rate used (from the lines' currency). */ paid?: { currency: string; amount: number; rate?: number }; /** 9 Dec (audit): the bank's payment reference, shown to the RP on its paid lines. */ ref?: string };
/** GSP's debit note to an RP (Jovial, 13 Nov, Q118/Q125): asks it to pay back recoveries GSP had nothing to set against. */
export type DebitNote = { id: string; number: string; rp: string; txs: string[]; date: string; by: string; at: number };
/** An override on one line: its amount, due date and hold, and why. The latest for a line counts. */
/** A line Finance marked Not payable by hand (17 Nov, the Finance demo): the university said so, say. Lifted by `lifted`. */
export type NotPayable = { id: string; tx: string; reason: string; by: string; at: number; lifted?: { by: string; at: number } };
/** `status`: Finance set the line's status by hand (1 Dec, Change status), honoured by the engine over the worked-out one. */
/**
 * An override (Suman, 7 Dec, R492): besides the amount, due date and hold, Finance can set the GST amount, the
 * transaction date and the course fee the line used. `month` (R493, Jovial: until the calendar month ends): an edit of a
 * line already invoiced or paid, allowed while its invoice, payment or approval is in the current calendar month; it
 * changes the kept line in place (amount and status too).
 */
export type Override = { id: string; tx: string; amount: number | null; due: string | null; hold: boolean; reason: string; by: string; at: number; gst?: number | null; txDate?: string | null; fee?: number | null; month?: string; status?: TxStatus | null; /** QA round 3: set by Change amount or Credit note, whose difference is its own line (shown there, not as a change by hand). */ via?: 'Change amount' | 'Credit note' | 'Edit amount' | 'Correct amount' };
/** Suman, 7 Dec (R494): a line's AUD amount as Xero has it, entered by Finance. */
/** A line's AUD rate as kept (Jovial, 14 Dec): AUD for one unit of its currency, from Admin's table of that week. */
export type FxSnap = { rate: number; week: string; at: number };
export type AudEntry = { id: string; tx: string; aud: number; by: string; at: number; reason?: string };
/** Finance confirmed the student is still studying, so a study period after the first can be invoiced (Jovial, 10 Nov, D19). */
export type Confirm = { app: string; period: number; by: string; at: number };
/** A tier period Finance closed (Q68): the tier (university or group name) and its window, recounted at the period end. */
/** A line's amount changed (D21): the RP sees its lines' history. */
export type AmountChange = { tx: string; at: number; from: number; to: number };

/** The Logs at each Setup tab's foot, and each line's history: who did what, when. */
export const LOG_AREAS = ['rps', 'agreements', 'notices', 'terms', 'groups', 'settings', 'lines', 'mps'] as const;
export type LogArea = (typeof LOG_AREAS)[number];
/**
 * Mark verified (Jovial, 22 Dec, R860, replaces R802's per application): Finance checked one line and marked it
 * verified, with who, when and an optional note. `tx`: the line's transaction ID.
 */
export type Review = { tx: string; note: string; by: string; at: number };
/** A line's verification: Finance's mark, or `kept` (already invoiced or paid, so it counts as verified, R860). */
export type Verified = { by: string; at: number; note: string; kept?: false } | { kept: true };
/**
 * Whether a line is verified (R860): Finance marked it, or it's already invoiced (University → GSP; the RP's invoice in,
 * GSP → RP) or paid, which counts as verified (lines acted on before verifying was per line).
 */
export function verifiedOf(s: Pick<CommState, 'verified'>, t: { id: string; side: Side; status: TxStatus; invoice?: string; rpInvoice?: string }): Verified | undefined {
  const r = (s.verified ?? []).find((x) => x.tx === t.id);
  if (r) return { by: r.by, at: r.at, note: r.note };
  const g = groupOf(t.side, t.status);
  if (g === 'paid' || (t.side === 'uni' ? !!t.invoice : !!t.rpInvoice && t.status !== 'Re-upload invoice')) return { kept: true };
  return undefined;
}
export type Log = { id: string; at: number; by: string; area: LogArea; text: string; txs?: string[]; rp?: string; uni?: string };
/** A download, for Admin › Logs. */
export type Download = { id: string; at: number; who: string; email: string; role: string; region: string; area: string; text: string; filters: string; records: number; format: string };

/**
 * A line as it stood when it was invoiced (University → GSP) or its invoice requested (GSP → RP) (Jovial, 9 Nov):
 * from then on its amount and what it's for never change. `base`: the amount worked out then (before any override),
 * which later work-outs are compared with: any difference becomes an Adjustment line. `final`: it's Paid, and its
 * amount and due date are as paid, overrides and all.
 */
export type Frozen = { key: string; app: string; side: Side; type: TxType; what: string; rpWhat: string; /** Suman, 7 Dec: the fee it was worked out on. */ fee?: number; base: number; amount: number; currency: string; due: string; trigger: string; period?: number; matches?: string; notice?: string; adjusts?: string; final?: boolean; at: number; trace?: Step[]; gst?: number; /** Jovial, 2 Dec: kept for the master partner (its payee stays the MP). */ mp?: string };
/** One step of how a line is worked out: a heading and plain words with the numbers (the sandbox's trace). GSP's views only. */
export type Step = { h: string; t: string };

/** Everything the module keeps. */
export type NoticePick = { app: string; notices: string[]; why: string; by: string; at: number };
export type CommState = {
  settings: Settings;
  agreements: Agreement[];
  records: RpRecord[];
  notices: Notice[];
  terms: UniTerms[];
  /** Master partner terms (Jovial, 2 Dec). */
  mpTerms?: MpTerms[];
  groups: UniGroup[];
  enrolments: Enrolment[];
  invoices: UniInvoice[];
  receipts: Receipt[];
  /** Jovial, 17 Dec: refunds GSP made to universities (lines Owed to the university). */
  refunds?: Refund[];
  requests: InvoiceRequest[];
  rpInvoices: RpInvoice[];
  debitNotes?: DebitNote[];
  rpPayments: RpPayment[];
  writeOffs: WriteOff[];
  /** R202: the Exports for Xero done so far (any time, as often as Finance likes). */
  exports?: XeroExport[];
  /** Mark verified (Jovial, 22 Dec, R860): the lines Finance checked, one by one, with who, when and a note. */
  verified?: Review[];
  /** 18 Nov (Jovial, AR ageing): the team's notes while chasing an unpaid invoice: when the university says it'll pay, a comment, and whether to escalate. */
  followUps?: FollowUp[];
  clawbacks?: Clawback[];
  credits?: CreditNote[];
  /** Jovial, 3 Dec (R281): the short payments recorded, each with the path it took. */
  shorts?: ShortPay[];
  withdrawals?: Withdrawal[];
  /**
   * Lav via Suman, 8 Dec: Finance chooses which of the notices that cover an application apply to its RP commission.
   * None for an application: every notice that covers it applies, by the usual rules.
   */
  noticePicks?: NoticePick[];
  manual?: ManualLine[];
  /** Jovial, 2 Dec (A11): an application Finance put on another version of its university's terms, with why. */
  termsPicks?: TermsPick[];
  /** Suman, 18 Nov: an RP line moved to follow another university line (its bill number and when it's payable), with why. */
  follows?: { tx: string; uni: string; reason: string; by: string; at: number }[];
  overrides: Override[];
  /** Suman, 7 Dec (R494): the AUD amount Finance enters from Xero on a line: locked, never converted again. The latest wins. */
  audFromXero?: AudEntry[];
  /**
   * Jovial, 14 Dec: the AUD rate each line was converted at: Admin › Currency exchange's rate for its currency when the
   * line was first kept. Kept, so a later change of Admin's rate never moves a line already worked out; a line's AUD is
   * its amount at this rate, unless Finance entered the AUD by hand (`audFromXero`, which wins).
   */
  fxAt?: Record<string, FxSnap>;
  /** 17 Nov: lines Finance marked Not payable by hand, with its reason. */
  notPayable?: NotPayable[];
  /** Jovial, 14 Dec: RP lines Finance reopened after their claim window ended (they'd be Not payable otherwise). */
  claimReopened?: { tx: string; by: string; at: number }[];
  confirms: Confirm[];
  /** Each line's last worked-out amount, and its changes (D21). */
  seen: Record<string, number>;
  history: AmountChange[];
  /** Each line's transaction ID, given once (Jovial, 9 Nov), by what the line is for (its key); `idSeq`: the last one given. */
  ids: Record<string, string>;
  idSeq: number;
  /** Lines invoiced, requested or paid, by transaction ID: what they were then. */
  frozen: Record<string, Frozen>;
  logs: Log[];
  downloads: Download[];
};

/* ---------- words ---------- */

/** A currency's smallest unit, as decimal places (2 for AUD, 0 for JPY), from the currency's own definition. */
export const minorUnits = (cur: string) => {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency: cur }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
};
/**
 * Rounding (Jovial, 10 Nov, Q62): each line rounds half up to its currency's smallest unit; totals add the rounded lines;
 * no minimum payout. Half up away from zero, so a credit rounds like the amount it takes back.
 */
export const roundMoney = (n: number, cur = 'AUD') => {
  const d = minorUnits(cur);
  const f = 10 ** d;
  return (Math.sign(n) * Math.round(Math.abs(n) * f + 1e-9)) / f;
};
/** Suman, 18 Nov: a minus amount (a credit note, clawback or recovery) reads with a clear minus sign: −AUD 500. */
export const money = (n: number, cur: string) => `${n < 0 ? '−' : ''}${cur} ${Math.abs(n).toLocaleString('en-GB', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 })}`;
export const pct = (n: number) => `${n.toLocaleString('en-GB', { maximumFractionDigits: 2 })}%`;
/** "75% to 80%, by enrolments", "75% flat". */
/** QA r3 (S12): a band paid as an amount says what it's per: once a student, in place of the rate. */
export const bandsText = (b: Band[], unit = '%', cur = '') => b.map((x) => `${x.from}${x.to === null ? '+' : `–${x.to}`}: ${x.amt != null ? `${money(x.amt, cur)} a student` : `${x.pct}${unit}`}`).join(', ');
export const shareText = (t: Pick<AgreementTerms, 'shareType' | 'share' | 'bands'>) =>
  t.shareType === 'Flat' ? `${pct(t.share ?? 0)} flat` : t.bands.length ? `${pct(Math.min(...t.bands.map((b) => b.pct)))} to ${pct(Math.max(...t.bands.map((b) => b.pct)))}, by enrolments` : 'No bands yet';
/** "Abertay University 10%, University of Leeds 8%; 5% elsewhere": a % of tuition notice's rates (Jovial, 30 Nov). */
export const tuitionText = (n: Pick<Notice, 'tuitionPct' | 'tuitionByUni'>, nameOf: (id: string) => string = (id) => id) => {
  const own = n.tuitionByUni ?? [];
  if (!own.length) return `${pct(n.tuitionPct ?? 0)} of the tuition fee`;
  return `${own.map((r) => `${nameOf(r.uni)} ${pct(r.pct)}`).join(', ')} of the tuition fee${n.tuitionPct != null ? `; ${pct(n.tuitionPct)} at every other university` : ''}`;
};
/** The % of tuition a notice gives at a university: its own rate, else the notice's (null: none). */
export const tuitionPctAt = (n: Pick<Notice, 'tuitionPct' | 'tuitionByUni' | 'tuitionByArea'>, uni: string, area?: string) =>
  (area ? (n.tuitionByArea ?? []).find((r) => r.area === area && (r.unis?.includes(uni) || r.uni === uni))?.pct ?? (n.tuitionByArea ?? []).find((r) => r.area === area && !r.uni && !r.unis?.length)?.pct : undefined) ?? (n.tuitionByUni ?? []).find((r) => r.uni === uni)?.pct ?? n.tuitionPct ?? null;
/** Jovial, 18 Dec: a bonus notice's amount in a destination: its own, else the notice's. */
export const bonusAmountIn = (n: Pick<Notice, 'amount' | 'amountByDest'>, dest: string) => (n.amountByDest ?? []).find((r) => r.dest === dest)?.amount ?? n.amount ?? null;
/**
 * Jovial, 15 Dec: only one % of tuition notice applies to an application. Of those covering it at this university, a
 * notice that names the RP beats one given by region; then the higher %; then the one issued first. Returns the one
 * that applies, why (for How it was worked out), and the others.
 */
export function tuitionNoticeFor<N extends Pick<Notice, 'id' | 'name' | 'benefit' | 'tuitionPct' | 'tuitionByUni' | 'rps' | 'issued' | 'created'>>(notices: N[], uni: string, rp: string): { win?: N; why: string; lost: N[] } {
  const tp = notices.filter((nt) => nt.benefit === '% of tuition' && tuitionPctAt(nt, uni) != null);
  if (!tp.length) return { why: '', lost: [] };
  const names = (nt: N) => (nt.rps.includes(rp) ? 1 : 0);
  const when = (nt: N) => nt.issued?.at ?? nt.created.at;
  const sorted = [...tp].sort((x, y) => names(y) - names(x) || (tuitionPctAt(y, uni) ?? 0) - (tuitionPctAt(x, uni) ?? 0) || when(x) - when(y) || x.id.localeCompare(y.id));
  const [win, ...lost] = sorted;
  if (!lost.length) return { win, why: '', lost };
  const next = lost[0];
  const why = names(win) > names(next) ? 'it names the RP; the others are by region' : (tuitionPctAt(win, uni) ?? 0) > (tuitionPctAt(next, uni) ?? 0) ? 'its % is the highest' : 'it was issued first';
  return { win, why, lost };
}
export const benefitText = (n: Pick<Notice, 'benefit' | 'amount' | 'share' | 'bands' | 'milestones' | 'tuitionPct' | 'tuitionByUni' | 'combine' | 'countsToTier' | 'currency'> & Partial<Pick<Notice, 'amountByDest' | 'tuitionByArea'>>, nameOf?: (id: string) => string) =>
  (n.benefit === 'Bonus per enrolment'
    ? `${(n.amountByDest ?? []).map((r) => `${n.currency ? `${n.currency} ` : ''}${r.amount.toLocaleString('en-GB')} in ${r.dest}, `).join('')}${n.currency ? `${n.currency} ` : ''}${(n.amount ?? 0).toLocaleString('en-GB')} bonus per enrolment${(n.amountByDest ?? []).length ? ' elsewhere' : ''}${n.currency ? '' : ', in each university’s currency'}, on top of the agreement (one bonus per student)`
    : n.benefit === 'Tiered share'
      ? `Share ${bandsText(n.bands)} (in place of the agreement’s)`
      : n.benefit === 'Milestone'
        ? `Milestones: ${(n.milestones ?? []).map((m) => `${m.count} ${m.count === 1 ? 'enrolment' : 'enrolments'} → ${n.currency ? `${n.currency} ` : ''}${m.amount.toLocaleString('en-GB')}`).join(', ')}`
        : n.benefit === '% of tuition'
          ? `${tuitionText(n, nameOf)}${(n.tuitionByArea ?? []).map((r) => { const us = r.unis?.length ? r.unis : r.uni ? [r.uni] : []; return `; ${r.area}${us.length ? ` at ${us.map((u) => (nameOf ? nameOf(u) : u)).join(', ')}` : ''}: ${pct(r.pct)}`; }).join('')}`
          : n.benefit === 'Share plus amount per enrolment'
            ? `Share ${pct(n.share ?? 0)} (in place of the agreement’s) plus ${n.currency ? `${n.currency} ` : ''}${(n.amount ?? 0).toLocaleString('en-GB')} per enrolment${n.currency ? '' : ', in each university’s currency'}`
            : `Share ${pct(n.share ?? 0)} (in place of the agreement’s)`) + (n.benefit === 'Tiered share' && !countsToTier(n) ? ' (not counted toward the RP’s own tier)' : '');
/** "3 Nov 2026". */
export const dayText = (iso: string) => {
  const d = new Date(`${iso.slice(0, 10)}T00:00`);
  // QA r3b (P-d): "Sep", as every other date in the portal (en-GB writes "Sept")
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).replace('Sept', 'Sep');
};
export const stampText = (s: Stamp) => `${s.by}, ${new Date(s.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).replace('Sept', 'Sep')}`;
export const sizeText = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
/** Jovial, 14 Dec: a level's rate in a year of the course (1 on): year 1 is `rates`, later years `yearRates` (the last one listed carries on). */
export const yearRateAt = (t: Pick<TermsBody, 'rates' | 'yearRates'>, l: Level, year: number): number | null => {
  const base = t.rates?.[l];
  if (base == null) return null;
  const later = (t.yearRates?.[l] ?? []).filter((n) => n != null && !Number.isNaN(n));
  return year <= 1 || !later.length ? base : later[Math.min(year - 2, later.length - 1)];
};
/** Does a level's rate change by year? */
export const byYear = (t: Pick<TermsBody, 'rates' | 'yearRates'>, l: Level) => t.rates?.[l] != null && !!t.yearRates?.[l]?.length;
/** "15%", or by year "15% year 1, 12% year 2", or a fixed amount. */
export const levelRateText = (t: Pick<TermsBody, 'rates' | 'fixed' | 'yearRates'>, l: Level, cur: string) =>
  t.fixed[l] !== undefined ? money(t.fixed[l]!, cur) : byYear(t, l) ? [t.rates[l]!, ...t.yearRates![l]!].map((n, i) => `${pct(n)} year ${i + 1}`).join(', ') : pct(t.rates[l]!);
/** The levels a university's terms price, in the levels' order (one the order doesn't know goes last). */
const pricedLevels = (t: Pick<TermsBody, 'rates' | 'fixed'>) => {
  const ls = (Object.keys({ ...t.rates, ...t.fixed }) as Level[]).filter((l) => t.rates[l] !== undefined || t.fixed[l] !== undefined);
  return ls.sort((a, b) => ((COMM_LEVELS as readonly string[]).indexOf(a) + 1 || 99) - ((COMM_LEVELS as readonly string[]).indexOf(b) + 1 || 99));
};
/** "UG 15%, PG 17.5%": a university's rates by level, in the levels' order. */
export const ratesText = (t: Pick<TermsBody, 'rates' | 'fixed' | 'yearRates'>, cur: string) =>
  pricedLevels(t)
    .map((l) => `${l} ${levelRateText(t, l, cur)}`)
    .join(', ') || 'No rates';
/** UI review, 8 Dec (C19): the rates in a few words: "15% all levels" when every level is the same, else the range,
 *  "12–15% by level" (ratesText gives the full list, for a tip). */
export const ratesShort = (t: Pick<TermsBody, 'rates' | 'fixed'>, cur: string) => {
  const ls = pricedLevels(t);
  if (!ls.length) return 'No rates';
  const pcts = ls.filter((l) => t.fixed[l] === undefined).map((l) => t.rates[l]!);
  const fixed = ls.filter((l) => t.fixed[l] !== undefined).map((l) => t.fixed[l]!);
  const span = (xs: number[], f: (n: number) => string) => (Math.min(...xs) === Math.max(...xs) ? f(xs[0]) : `${f(Math.min(...xs))}–${f(Math.max(...xs))}`);
  const all = ls.length === COMM_LEVELS.length;
  const parts = [...(pcts.length ? [span(pcts, pct)] : []), ...(fixed.length ? [span(fixed, (n) => money(n, cur))] : [])];
  const same = pcts.length + fixed.length === ls.length && parts.length === 1 && !parts[0].includes('–');
  return `${parts.join(' or ')} ${same ? (all ? 'all levels' : `${ls.length} ${ls.length === 1 ? 'level' : 'levels'}`) : 'by level'}`;
};
/** "Per student, AUD 500", "On the 20th student, AUD 3,000", "By count: 10–14: AUD 800, 15+: AUD 1,200". */
export const bonusText = (b: BonusScheme, cur: string) => {
  const v = (kind: AddlKind, value: number) => (kind === '%' ? `${pct(value)} of the first-year fee` : money(value, cur));
  const what = b.per === 'Per student' ? `${v(b.kind, b.value)} per student` : b.per === 'At a number' ? `${v(b.kind, b.value)} once ${b.threshold} students enrol` : `By count: ${b.bands.map((x) => `${x.from}${x.to === null ? '+' : `–${x.to}`}: ${v(x.kind, x.value)}`).join(', ')}`;
  return `${what}${b.per !== 'Per student' && b.perCountry ? `, counted per student’s ${b.countryBy === 'Current country' ? 'current country' : 'nationality'}` : ''}`;
};
/** QA r3b (P3): an intake month in words, "Jan 2027" (from "2027-01"); anything else as it is. */
export const intakeText = (ym: string) => (/^\d{4}-\d{2}$/.test(ym) ? new Date(`${ym}-01T00:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }).replace('Sept', 'Sep') : ym);
/** "students from India, UG, intakes Jan 2027": a condition in words (empty: none). */
export const condText = (c?: Cond) =>
  !c
    ? ''
    : [
        c.countries?.length ? `students living in ${c.countries.join(', ')}` : '',
        c.regions?.length ? `students of ${c.regions.join(', ')} nationality` : '',
        c.levels?.length ? c.levels.join(', ') : '',
        c.notLevels?.length ? `every level except ${c.notLevels.join(', ')}` : '',
        c.courseTypes?.length ? `${c.courseTypes.join(', ').toLowerCase()} courses` : '',
        c.modes?.length ? `${c.modes.join(', ').toLowerCase()} study mode` : '',
        c.courses?.length ? `courses ${c.courses.join(', ')}` : '',
        c.campuses?.length ? `${c.campuses.join(', ')} campus` : '',
        c.intakes?.length ? `intakes ${c.intakes.map(intakeText).join(', ')}` : '',
        c.from || c.to ? `intakes ${c.from ? `from ${intakeText(c.from.slice(0, 7))}` : ''}${c.to ? ` to ${intakeText(c.to.slice(0, 7))}` : ''}` : '',
      ]
        .filter(Boolean)
        .join('; ');
export const addlText = (a: Addl, cur: string) => `${a.desc}: ${a.kind === '%' ? `${pct(a.value)} of the fee` : money(a.value, cur)}, paid ${addlPaidOf(a) === 'For all lines' ? 'with every base commission line' : addlPaidOf(a) === 'First line' ? 'once, with the first base commission line' : 'with each of the first year’s base commission lines'}`;
