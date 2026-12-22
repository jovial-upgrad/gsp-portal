/**
 * The module's seeded records (Jovial, 9–10 Nov): settings, agreement variants, RP commission records, notices with
 * their RP lists, university terms for most live universities, university groups, other RPs' enrolled applications, and
 * what people did with the lines (invoices raised, payments received, invoices requested and sent, payments made).
 * Only records: commission items, transactions, amounts, due dates and statuses are worked out by engine.ts. The
 * prototype's own RP (Horizon Overseas) has its enrolled applications in the applications seed (data/applications.ts).
 */
import { idText, lineKey } from './engine';
import { SEEDED_IDS } from './seedIds';
import { agreementsOf, sampleOps } from '../../rpops/records/data';
import { ADDS } from './model';
import type { Addl, Agreement, MpTerms, AgreementTerms, Band, BonusScheme, CommState, Confirm, Enrolment, FileRef, InvoiceRequest, Level, Notice, Override, PayUnit, Receipt, RpInvoice, RpPayment, RpRecord, Settings, Stamp, TermsBody, Trigger, UniGroup, UniInvoice, UniTerms, XeroExport } from './model';

const at = (iso: string, time = '10:30') => new Date(`${iso}T${time}`).getTime();
const by = (who: string, iso: string): Stamp => ({ by: who, at: at(iso) });
const file = (name: string, kb: number): FileRef => ({ name, size: kb * 1024 });
const LAV = 'Lav Likhi';
const RHYTHM = 'Rhythm Jain';
/** Who triggered the seeded applications' commission lines (R840): Finance's Commissions Executive. */
export const SEED_TRIGGER_BY = RHYTHM;
const JOANA = 'Joana Cabrera';

export const sampleSettings = (): Settings => ({
  gsp: { name: 'Global Study Partners', lines: ['Level 2, 11 York Street', 'Sydney NSW 2000'] },
  disputeEmail: 'commissions.gsp@upgrad.com',
  invoiceFrom: 'commissions.gsp@upgrad.com',
  fallbackWeeks: 4,
  // Jovial, 10 Nov (D14): the financial year starts in April by default
  fyStart: 4,
  maxFileMb: 10,
  invoiceFormat: 'GSP-{code}-{year}-{seq}',
  // Jovial, 10 Nov (C6): 10% GST on GSP's invoices to Australian universities; no GST anywhere else
  gst: { Australia: 10 },
  // Jovial, 18 Dec: a full-time year's credits by destination (no credits on a course: its length in credits uses these)
  creditsPerYear: { Australia: 48, UK: 120, Canada: 30, 'New Zealand': 120, Ireland: 60, USA: 30 },
  // Jovial, 10 Dec: no region groups; conditions pick countries
  regionGroups: {},
  annuity: { rule: 'Same as year 1', pct: null },
  // Jovial, 11 Nov: by default an RP sees every kind of line, for its first study period only (the business, 11 Nov)
  // the commissions team, 11 Nov (R105): an RP can claim for 12 months after the study period ends
  rpClaimMonths: 12,
  recoveryChaseDays: 90,
  rpView: { kinds: ['Course commission', 'Tier top-up', 'Additional commission', 'Bonus'], periods: 'First year' },
  studentTypes: ['New', 'Progression', 'Transfer'],
  studentTypeCountries: ['Australia'],
  forecastFrom: 'acceptrec',
  // Finance, 1 Dec: past the visa stage, Admissions must have entered the fees
  feeGateFrom: 'enrolconf',
  // Jovial, 2 Dec: pathway courses are these levels; the invoice window is flagged 30 days before it closes
  feeGateFields: ['tuition fee', 'scholarship'],
  liveFrom: '2026-11-02',
  // Jovial, 10 Nov (Q44): why a university paid less than a line
  partReasons: ['Part payment', 'Rate dispute', 'Student not recognised', 'Bank charges', 'Exchange difference'],
  notPayableReasons: ['University: student did not pay', 'University: not commissionable', 'Duplicate line', 'Other'],
  // Lav, 18 Nov: why an RP's invoice goes back; R158: GST on a GST-registered Australian RP's invoice
  sendBackReasons: ['Student details', 'Bank details', 'ABN', 'Letterhead', 'Other'],
  // Jovial, 18 Dec (Suman): RPs don't add GST to their invoices; the setting stays, empty
  rpGst: {},
  invPrefix: 'INV-',
  cnPrefix: 'CN-',
  // Jovial, 22 Dec (R864): BIL- for RP and MP lines alike (no MP prefix of its own)
  billPrefix: 'BIL-',
  // Jovial, 10 Nov (Q47): days after a line's due date (university) and after Pay within (RP payments); no escalation.
  // Jovial, 3 Dec (R280): no reminders to the RP about its invoice
  // Jovial, 10 Dec: no reminders to Finance
  reminders: { uniPayment: [], rpPayment: [], raise: [] },
  // Jovial, 3 Dec: a university's chat message about commission notifies Commissions: IP lines (T104's words, now a notification)
  // Jovial, 10 Dec: no notification for a university's chat message
  chatAlert: { words: [], queue: '' },
  // R202 (Jovial and Suman, 27 Nov): Finance's chart of accounts, tax types, tracking, banks and import files, as Xero has them
  xero: {
    accountRules: [
      // Suman, 27 Nov: a line for an enrolment that started in an earlier financial year is annuity
      { side: 'uni', types: [], earlier: true, account: '240109 - Annuity Commission revenue' },
      { side: 'uni', types: ['Bonus'], account: '240102 - Commission - GSP Bonus Type' },
      { side: 'uni', types: [], account: '240101 - Commission - GSP Commission Type' },
      { side: 'rp', types: ['Bonus'], account: '250101' },
      { side: 'rp', types: [], account: '250100' },
    ],
    badDebtAccount: '250105 - Bad debt Provision',
    tax: { income: 'GST on Income', freeIncome: 'GST Free Income', expense: 'GST on Expenses', freeExpense: 'GST Free Expenses' },
    tracking: ['Recruitment Country', 'Dest Country'],
    onshore: ['Onshore', 'Offshore'],
    banks: [
      { name: 'GSP - Business One Low (Westpac)', code: '215101', currency: 'AUD' },
      { name: 'GSP HSBC', code: '215207', currency: 'AUD' },
    ],
    writeOffKinds: ['Not owed', 'Won’t be collected'],
    // Suman's SalesInvoiceTemplate and Bill_import files (16 Nov, 25 Oct)
    salesColumns: ['*ContactName', 'EmailAddress', 'POAddressLine1', 'POAddressLine2', 'POAddressLine3', 'POAddressLine4', 'POCity', 'PORegion', 'POPostalCode', 'POCountry', '*InvoiceNumber', 'Reference', '*InvoiceDate', '*DueDate', 'InventoryItemCode', '*Description', '*Quantity', '*UnitAmount', 'Discount', '*AccountCode', '*TaxType', 'TrackingName1', 'TrackingOption1', 'TrackingName2', 'TrackingOption2', 'Currency', 'BrandingTheme'],
    billColumns: ['*ContactName', 'EmailAddress', 'POAddressLine1', 'POAddressLine2', 'POAddressLine3', 'POAddressLine4', 'POCity', 'PORegion', 'POPostalCode', 'POCountry', '*InvoiceNumber', '*InvoiceDate', '*DueDate', 'InventoryItemCode', 'Description', '*Quantity', '*UnitAmount', '*AccountCode', '*TaxType', 'TrackingName1', 'TrackingOption1', 'TrackingName2', 'TrackingOption2', 'Currency'],
    // Jovial, 17 Dec: a refund to the university is a payment against its credit note, its bank account from banks above
    paymentColumns: ['*ContactName', '*InvoiceNumber', '*PaymentDate', '*Amount', '*BankAccountCode', 'Reference', '*AccountCode', 'TrackingName1', 'TrackingOption1', 'TrackingName2', 'TrackingOption2', 'Currency'],
  },
});

/* ---------- agreements ---------- */

const terms = (t: Partial<AgreementTerms>): AgreementTerms => ({ shareType: 'Flat', share: null, bands: [], countedPer: 'Financial year', retro: false, addl: null, bonuses: [], payDays: 30, doc: null, ...t });
const band = (from: number, to: number | null, pct: number): Band => ({ from, to, pct });
export const sampleAgreements = (): Agreement[] => [
  {
    id: 'ag-std-2024',
    name: 'Standard agreement 2024',
    status: 'Active',
    ...terms({ share: 70, doc: file('GSP-Partner-Agreement-v2-Aug-2024.pdf', 943) }),
    created: by(LAV, '2024-07-15'),
    updated: by(LAV, '2024-07-15'),
    earlier: [],
  },
  {
    id: 'ag-std-2026',
    name: 'Standard agreement 2026',
    status: 'Active',
    ...terms({ shareType: 'Tier', bands: [band(1, 10, 75), band(11, 25, 80), band(26, null, 85)], retro: true, doc: file('GSP-Standard-Agreement-2026-v2-Jun-2026.pdf', 1025) }),
    created: by(LAV, '2026-06-02'),
    updated: by(RHYTHM, '2026-06-20'),
    // edited on 20 Jun: the top band was 82% before
    earlier: [{ ...terms({ shareType: 'Tier', bands: [band(1, 10, 75), band(11, 25, 80), band(26, null, 82)], retro: true, doc: file('GSP-Standard-Agreement-2026-v1-Jun-2026.pdf', 1002) }), until: '2026-06-20' }],
  },
  {
    id: 'ag-vietnam',
    name: 'Vietnam partner agreement',
    status: 'Active',
    ...terms({ share: 75, payDays: 21, doc: file('GSP-Vietnam-Partner-Agreement-2025.pdf', 870) }),
    created: by(LAV, '2024-12-10'),
    updated: by(LAV, '2024-12-10'),
    earlier: [],
  },
  {
    id: 'ag-pilot-2023',
    name: 'Pilot agreement 2023',
    // Jovial, 16 Dec: retired (agreements can be retired again); its RPs moved to Standard agreement 2026
    status: 'Retired',
    ...terms({ share: 65, payDays: 45 }),
    created: by(LAV, '2023-03-01'),
    updated: by(LAV, '2025-06-30'),
    earlier: [],
  },
];

/* ---------- RP records (RPs by id, as RP Ops keeps them); no payment details on the portal (Q45) ---------- */

export const sampleRecords = (): RpRecord[] => [
  { rp: 'rp-horizon', agreement: 'ag-std-2026', from: '2026-07-01', moves: [{ agreement: 'ag-std-2024', from: '2024-08-10' }], created: by(LAV, '2024-08-12'), updated: by(RHYTHM, '2026-06-24') },
  // walkthrough (Deepesh, 10 Nov): Capital Career Abroad moved to the tiered Standard 2026 from 1 Apr 2026 and has 12 students
  // this financial year, so it reached its 80% band (retrospective: earlier ones rise too)
  { rp: 'rp-delhi', agreement: 'ag-std-2026', from: '2026-04-01', moves: [{ agreement: 'ag-std-2024', from: '2024-11-10' }], created: by(LAV, '2024-11-26'), updated: by(LAV, '2026-03-30') },
  { rp: 'rp-saigon', agreement: 'ag-vietnam', from: '2025-01-19', moves: [], created: by(JOANA, '2025-02-03'), updated: by(JOANA, '2025-02-03') },
  // its own flat share instead of the agreement's (the sandbox's own flat %)
  // walkthrough: Himalayan Study Centre's terms changed partway: the Pilot 2023 agreement until 30 Jun 2026, Standard 2026 from 1 Jul
  { rp: 'rp-pokhara', agreement: 'ag-std-2026', from: '2026-07-01', moves: [{ agreement: 'ag-pilot-2023', from: '2025-03-12' }], created: by(LAV, '2025-03-29'), updated: by(LAV, '2026-06-26') },
];

/**
 * Jovial, 9 Dec (audit answers): every RP RP Ops approved is sent on one of Finance's agreements, and its record is made
 * when the signed copy is accepted. The seeded partners accepted before this rule get the same: a record on the agreement
 * in force for new RPs (Standard 2026) from the day their agreement took effect.
 */
/**
 * Jovial, 22 Dec (R912): a record keeps the RP's signed copy of the agreement RP Ops accepted (its current one), as RP Ops'
 * record holds it; none: the tab says "No document yet."
 */
const signedOf = (rp: string) => {
  const r = sampleOps().find((x) => x.id === rp);
  return (r && agreementsOf(r).active?.signed?.file) ?? null;
};
const withSigned = (k: RpRecord[]) => k.map((x) => ({ ...x, signed: x.signed ?? signedOf(x.rp) }));
const onboardedRecords = (kept: RpRecord[]): RpRecord[] =>
  sampleOps()
    .filter((r) => !kept.some((x) => x.rp === r.id))
    .flatMap((r): RpRecord[] => {
      const a = agreementsOf(r).active ?? agreementsOf(r).next;
      if (!a) return [];
      const from = a.effective ?? new Date(a.decision?.at ?? Date.now()).toISOString().slice(0, 10);
      return [{ rp: r.id, agreement: a.commAgreement ?? 'ag-std-2026', from, moves: [], created: by(RP_OPS_ACCEPT, from), updated: by(RP_OPS_ACCEPT, from) }];
    });
const RP_OPS_ACCEPT = 'Garima Bhardwaj';

/* ---------- notices ---------- */

// Jovial, 11 Nov (Q107, R103): Finance (Lav) creates a notice and RP Ops (Garima, BAP) issues it; the seeded ones are issued
const GARIMA = 'Garima Bhardwaj';
const seededNotices = (): Notice[] => [
  // saved by Finance on 10 Nov and not issued yet (R103): RP Ops' Notices shows it waiting
  {
    id: 'nt-nz-2027',
    name: 'New Zealand bonus 2027',
    doc: file('GSP-Notice-NZ-Bonus-2027.pdf', 296),
    starts: '2027-01-01',
    ends: '2027-12-31',
    dests: ['New Zealand'],
    unis: [],
    levels: [],
    benefit: 'Bonus per enrolment',
    // Jovial, 18 Dec: a bonus has one fixed currency
    currency: 'NZD',
    amount: 400,
    share: null,
    bands: [],
    retro: false,
    // Lav created it; RP Ops hasn't picked its RPs yet, so it isn't issued (R423)
    rps: [],
    removed: [],
    issued: null,
    created: by(LAV, '2026-11-10'),
    updated: by(LAV, '2026-11-10'),
  },
  {
    id: 'nt-uk-2026',
    name: 'UK Promotion 2026',
    doc: file('GSP-Notice-UK-Promotion-2026.pdf', 412),
    starts: '2026-01-01',
    ends: '2026-12-31',
    dests: ['UK'],
    unis: [],
    levels: [],
    benefit: 'Bonus per enrolment',
    // Jovial, 18 Dec: a bonus has one fixed currency
    currency: 'GBP',
    amount: 300,
    share: null,
    bands: [],
    retro: false,
    rps: ['rp-horizon', 'rp-delhi'],
    removed: [],
    created: by(LAV, '2025-12-12'),
    updated: by(RHYTHM, '2026-02-03'),
  },
  {
    id: 'nt-au-pg-2026',
    name: 'Australia postgraduate share 2026',
    doc: file('GSP-Notice-Australia-PG-2026.pdf', 388),
    starts: '2026-02-01',
    ends: '2026-08-31',
    dests: ['Australia'],
    unis: [],
    levels: ['Postgraduate'],
    benefit: 'Share',
    combine: ADDS,
    amount: null,
    share: 85,
    bands: [],
    retro: false,
    rps: ['rp-horizon'],
    removed: [],
    created: by(LAV, '2026-01-20'),
    updated: by(LAV, '2026-01-20'),
  },
  {
    id: 'nt-vn-2027',
    name: 'Vietnam Spring 2027',
    doc: file('GSP-Notice-Vietnam-Spring-2027.pdf', 296),
    starts: '2027-01-01',
    ends: '2027-03-31',
    dests: ['Australia', 'New Zealand'],
    unis: [],
    levels: [],
    // only the January and February 2027 intakes
    intakes: ['2027-01', '2027-02'],
    benefit: 'Bonus per enrolment',
    // Jovial, 18 Dec: a bonus has one fixed currency
    currency: 'AUD',
    amount: 200,
    share: null,
    bands: [],
    retro: false,
    rps: ['rp-saigon'],
    removed: [],
    created: by(JOANA, '2026-10-28'),
    updated: by(JOANA, '2026-10-28'),
  },
  // Jovial, 10 Nov: the sandbox's notice structures. 17 Dec: a notice's share replaces the agreement's (70%): 80% in all
  {
    id: 'nt-uk-ug-box',
    name: 'UK undergraduate extra share 2026',
    doc: file('Email-approval-UK-UG-box-2026.pdf', 64),
    starts: '2026-01-01',
    ends: '2026-12-31',
    dests: ['UK'],
    unis: [],
    levels: ['Undergraduate'],
    benefit: 'Share',
    amount: null,
    share: 80,
    bands: [],
    retro: false,
    rps: ['rp-delhi'],
    removed: [],
    created: by(RHYTHM, '2025-12-20'),
    updated: by(RHYTHM, '2025-12-20'),
  },
  // a milestone: a lump sum once GSP has been paid for N enrolments under it, even after it ends
  {
    id: 'nt-vn-milestone',
    name: 'Vietnam milestone 2026',
    doc: file('GSP-Notice-Vietnam-Milestone-2026.pdf', 210),
    starts: '2026-01-01',
    ends: '2026-12-31',
    dests: [],
    unis: [],
    levels: [],
    benefit: 'Milestone',
    milestones: [
      { count: 1, amount: 500 },
      { count: 3, amount: 1500 },
    ],
    // Jovial, 18 Dec: a milestone has one currency
    currency: 'AUD',
    amount: null,
    share: null,
    bands: [],
    retro: false,
    rps: ['rp-saigon'],
    removed: [],
    created: by(JOANA, '2026-01-08'),
    updated: by(JOANA, '2026-01-08'),
  },
  // a % of the student's tuition fee, on top of the share
  {
    id: 'nt-waikato-tuition',
    name: 'Waikato tuition promotion',
    doc: file('Waikato-promotion-flyer-2026.pdf', 520),
    starts: '2026-06-01',
    ends: '2026-09-30',
    dests: ['New Zealand'],
    unis: ['waikato'],
    levels: [],
    benefit: '% of tuition',
    combine: ADDS,
    tuitionPct: 2,
    amount: null,
    share: null,
    bands: [],
    retro: false,
    rps: ['rp-saigon'],
    removed: [],
    created: by(JOANA, '2026-05-20'),
    updated: by(JOANA, '2026-05-20'),
  },
  // Jovial, 13 Nov: a notice lists its RPs (no sales regions): here the South Asia RPs
  {
    id: 'nt-south-asia-bonus',
    name: 'South Asia Australia bonus',
    doc: file('GSP-Notice-South-Asia-Australia-2026.pdf', 180),
    starts: '2026-07-01',
    ends: '2026-12-31',
    dests: ['Australia'],
    unis: [],
    levels: [],
    benefit: 'Bonus per enrolment',
    // Jovial, 18 Dec: a bonus has one fixed currency
    currency: 'AUD',
    amount: 150,
    share: null,
    bands: [],
    retro: false,
    rps: ['rp-dhaka', 'rp-eduvista', 'rp-lanka', 'rp-colombo', 'rp-kathmandu', 'rp-brightpath', 'rp-horizon', 'rp-delhi', 'rp-pokhara', 'rp-pune', 'rp-chittagong'],
    regions: [],
    removed: [],
    created: by(LAV, '2026-06-15'),
    updated: by(LAV, '2026-06-15'),
  },
  // Jovial, 30 Nov: % of tuition set per university. In place of the RP's own share (counted separately) at three UK
  // universities, each at its own %; Leeds has none of its own, so the notice's 6% applies there
  {
    id: 'nt-uk-tuition-2027',
    name: 'UK tuition offer, January 2027',
    doc: file('GSP-Notice-UK-tuition-offer-Jan-2027.pdf', 210),
    starts: '2027-01-01',
    ends: '2027-03-31',
    dests: ['UK'],
    unis: ['coventry', 'herts', 'leeds'],
    levels: [],
    benefit: '% of tuition',
    tuitionPct: 6,
    tuitionByUni: [
      { uni: 'coventry', pct: 10 },
      { uni: 'herts', pct: 8 },
    ],
    amount: null,
    share: null,
    bands: [],
    retro: false,
    rps: ['rp-horizon'],
    regions: [],
    removed: [],
    created: by(LAV, '2026-11-30'),
    updated: by(LAV, '2026-11-30'),
  },
  // Jovial, 18 Dec: GSP's real notices, set up as worked examples (their own documents' terms). Applications created
  // from today, so they don't change the seeded students' lines; Not issued: RP Ops picks the RPs (or a sales region: Vietnam, Nepal, Australia) to try one.
  ...realNotices(),
];
const real = (id: string, name: string, doc: string, starts: string, ends: string, x: Partial<Notice>): Notice => ({ id, name, doc: file(doc, 180), starts, ends, dests: [], unis: [], levels: [], benefit: 'Share', amount: null, share: null, bands: [], retro: false, rps: [], removed: [], created: by(LAV, '2026-12-18'), updated: by(LAV, '2026-12-18'), ...x, regions: [], issued: null });
const realNotices = (): Notice[] => [
  // UK Incentive Scheme (addendum): students starting 1 Apr 2026 – 31 Mar 2027 at UK universities; 1–10 at 80%, 11+ at 85%, not retrospective, not counted toward the agreement's tier
  real('nt-real-uk-scheme', 'UK Incentive Scheme 2026–27', 'Addendum-UK-Incentive-Scheme.pdf', '2026-12-18', '2027-03-31', { dests: ['UK'], benefit: 'Tiered share', bands: [{ from: 1, to: 10, pct: 80 }, { from: 11, to: null, pct: 85 }], countsToTier: false, cond: { from: '2026-04-01', to: '2027-03-31' } }),
  // Vietnam commission notice: students living in Vietnam, starting 1 Apr 2026 – 31 Mar 2027; 1–4 at 75%, 5+ at 80%, retrospective
  real('nt-real-vietnam', 'Vietnam Commission Incentive 2026–27', 'Vietnam-Commission-Incentive-Notice.pdf', '2026-12-18', '2027-03-31', { regions: ['Vietnam'], benefit: 'Tiered share', bands: [{ from: 1, to: 4, pct: 75 }, { from: 5, to: null, pct: 80 }], retro: true, countsToTier: false, cond: { countries: ['Vietnam'], from: '2026-04-01', to: '2027-03-31' } }),
  // Vietnam bonus: lodged 15 Dec 2026 – 31 Mar 2027, starting in 2027, courses of 12 months or more, no school, English or
  // certificate/diploma; AUD 300 in Australia or New Zealand, AUD 200 elsewhere (two notices); one bonus per student, on top
  real('nt-real-vietnam-bonus', 'Vietnam Bonus 2027: Australia and New Zealand', 'Bonus-Notice-Vietnam.pdf', '2026-12-18', '2027-03-31', { dests: ['Australia', 'New Zealand'], benefit: 'Bonus per enrolment', amount: 300, currency: 'AUD', cond: { countries: ['Vietnam'], from: '2027-01-01', to: '2027-12-31', minMonths: 12, levels: ['Foundation', 'Undergraduate', 'Postgraduate', 'Doctorate'] } }),
  // Jovial, 18 Dec: one notice per destination's amount (no amount by destination): the same document's AUD 200 elsewhere
  real('nt-real-vietnam-bonus-2', 'Vietnam Bonus 2027: other destinations', 'Bonus-Notice-Vietnam.pdf', '2026-12-18', '2027-03-31', { dests: ['UK', 'Canada', 'Ireland', 'USA'], benefit: 'Bonus per enrolment', amount: 200, currency: 'AUD', cond: { countries: ['Vietnam'], from: '2027-01-01', to: '2027-12-31', minMonths: 12, levels: ['Foundation', 'Undergraduate', 'Postgraduate', 'Doctorate'] } }),
  // Nepal → UK: Nepali nationals, starting 1 Jan – 31 Mar 2027; % of first-year tuition by university, Law at a lower %
  // (the notice's six universities aren't in the sample catalogue: three sample UK universities stand in for them)
  real('nt-real-nepal-uk', 'Nepal to UK 2027 (sample universities)', 'Nepal-Commission-Incentive-Notice.pdf', '2026-12-18', '2027-03-31', { regions: ['Nepal'], dests: ['UK'], unis: ['coventry', 'greenwich', 'ulster'], benefit: '% of tuition', tuitionPct: null, tuitionByUni: [{ uni: 'coventry', pct: 20 }, { uni: 'greenwich', pct: 23 }, { uni: 'ulster', pct: 15 }], tuitionByArea: [{ uni: 'coventry', area: 'Law, Public Policy & Security', pct: 15 }], cond: { regions: ['Nepal'], from: '2027-01-01', to: '2027-03-31' } }),
  // Onshore progression: onshore Progression students at Australian universities, starting 9 Jun 2026 – 31 Mar 2027; 1–4 at 75%, 5–9 at 80%, 10+ at 85%
  real('nt-real-onshore', 'Onshore Progression Incentive 2026–27', 'Onshore-Commission-Incentive-Notice.pdf', '2026-12-18', '2027-03-31', { regions: ['Australia'], dests: ['Australia'], benefit: 'Tiered share', bands: [{ from: 1, to: 4, pct: 75 }, { from: 5, to: 9, pct: 80 }, { from: 10, to: null, pct: 85 }], countsToTier: false, cond: { studentTypes: ['Progression'], onshore: true, from: '2026-06-09', to: '2027-03-31' } }),
];
export const sampleNotices = (): Notice[] => seededNotices().map((n) => ({ ...n, issued: 'issued' in n ? n.issued : { by: GARIMA, at: n.created.at } }));

/* ---------- university terms ---------- */

// rates as the agreements list them: foundation, diploma, bachelor's, postgraduate diploma, master's, research (null: none).
// R518 (Jovial, 8 Dec): one rate a program level, so Postgraduate takes the master's rate (the postgraduate diploma's when
// there's no master's rate)
const ORDER: [Level, number[]][] = [['Foundation', [0]], ['Certificate / Diploma', [1]], ['Undergraduate', [2]], ['Postgraduate', [4, 3]], ['Doctorate', [5]]];
const rates = (r: (number | null)[]) =>
  Object.fromEntries(ORDER.map(([l, at]) => [l, at.map((i) => r[i]).find((v) => v !== null) ?? null]).filter(([, v]) => v !== null)) as Partial<Record<Level, number>>;
// each additional commission and bonus has its own ID (the lines it makes are known by it, never by its place in the list)
const addl = (id: string, desc: string, kind: Addl['kind'], value: number, when: Addl['when']): Addl => ({ id, desc, kind, value, when });
const scheme = (id: string, name: string, o: Partial<BonusScheme>): BonusScheme => ({ id, name, per: 'Per student', kind: 'Amount', value: 0, threshold: null, bands: [], retro: true, perCountry: false, cond: {}, ...o });
// how the university pays (instalments a year), and how many years are chargeable (the first, unless the contract says more)
const PAY: Record<number, PayUnit> = { 1: 'Year', 2: 'Semester', 3: 'Trimester', 4: 'Term' };
const uniTerms = (uni: string, r: (number | null)[], trigger: Trigger, inst: number, payDays: number, entered: string, o: Partial<TermsBody> = {}): UniTerms => ({
  uni,
  rates: rates(r),
  feeBasis: 'Tuition after scholarship',
  fixed: {},
  rateRows: [],
  trigger,
  triggerWeeks: null,
  payUnit: PAY[inst],
  charge: { unit: 'Years', n: 1 },
  payDays,
  cap: null,
  bands: [],
  countedPer: 'Calendar year',
  yearStart: 1,
  tierRetro: false,
  tierPerCountry: false,
  tierLevels: [],
  bandBonuses: [],
  promos: [],
  addl: [],
  bonus: [],
  contract: file(`${uni.replace(/(^|-)(\w)/g, (_, d: string, c: string) => `${d ? '-' : ''}${c.toUpperCase()}`)}-GSP-Agency-Agreement.pdf`, 1200 + uni.length * 37),
  notes: '',
  ...o,
  created: by(LAV, entered),
  updated: by(LAV, entered),
  earlier: [],
});
/** Terms for every live university but Lincoln and South Florida (and the two still setting up): T81 asks for those. */
export const sampleTerms = (): UniTerms[] => [
  uniTerms('flinders', [15, 15, 15, 15, 15, null], 'Census date', 2, 30, '2024-05-10', { addl: [addl('ad-flinders-mkt', 'Marketing contribution', '%', 2, 'With study period 1')], notes: 'Research degrees aren’t covered by the contract.' }),
  uniTerms('adelaide', [12, 12, 15, 15, 15, null], 'Census date', 2, 45, '2025-02-14'),
  // a promotion: 18% for postgraduates from January 2026, when it's higher than the rate
  uniTerms('deakin', [15, 15, 15, 17.5, 17.5, null], 'Census date', 2, 45, '2024-03-02', { cap: 12000, promos: [{ id: 'pr-deakin-pg', name: 'Deakin postgraduate promotion 2026', pct: 18, amt: null, combine: 'Highest wins', cond: { from: '2026-01-01', to: '2026-12-31', levels: ['Postgraduate'] } }] }),
  uniTerms('newcastle', [15, 15, 15, 15, 15, null], 'Census date', 2, 30, '2024-04-18'),
  // rate rows: the most specific match wins (a course for students from Vietnam, and a fixed amount for South Asia's engineers)
  uniTerms('uow', [15, 15, 15, 15, 15, 10], 'Census date', 2, 30, '2024-06-21', {
    rateRows: [
      { course: 'Master of Animation', regions: ['Vietnam'], pct: 18, amt: null },
      { level: 'Undergraduate', course: 'Bachelor of Electrical Engineering', regions: ['India', 'Nepal', 'Bangladesh', 'Sri Lanka', 'Pakistan', 'Bhutan'], pct: null, amt: 4500 },
    ],
    bonus: [scheme('bn-uow-2026', 'Volume bonus 2026', { per: 'At a number', value: 1000, threshold: 2, countedPer: 'Calendar year', cond: { from: '2026-01-01', to: '2026-12-31' } })],
    notes: 'The volume bonus is GSP’s: no RP gets a share of it.',
  }),
  uniTerms('cqu', [20, 20, 20, 20, 20, null], 'Fees paid', 3, 30, '2024-09-09'),
  uniTerms('vu', [15, 15, 15, 15, 15, null], 'Census date', 2, 30, '2025-01-22'),
  uniTerms('murdoch', [15, 15, 16, 16, 16, null], 'Census date', 2, 30, '2025-03-11'),
  uniTerms('rmit', [15, 12, 10, 10, 10, 10], 'Census date', 2, 30, '2024-02-27', { feeBasis: 'Tuition before scholarship', notes: 'Students moving between RMIT programmes earn 5%: claim by hand.' }),
  uniTerms('feduni', [15, 15, 15, 15, 15, null], 'Withdrawal deadline', 2, 30, '2025-05-06', { triggerWeeks: 4 }),
  uniTerms('abertay', [15, 15, 15, 15, 15, null], 'Enrolment confirmed', 1, 30, '2024-10-01'),
  // Jovial, 14 Dec: a 3-year UG course paid for 2 years, 15% in year 1 and 12% in year 2 (a rate by year)
  uniTerms('coventry', [15, 15, 15, 15, 15, null], 'Census date', 2, 30, '2024-01-30', { charge: { unit: 'Years', n: 2 }, yearRates: { Undergraduate: [12] }, addl: [addl('ad-coventry-fee', 'Service fee', 'Amount', 500, 'On enrolment')], bands: [band(1, 20, 15), band(21, null, 17.5)], bandBonuses: [{ band: 2, kind: 'Amount', value: 250 }] }),
  uniTerms('herts', [14, 14, 14, 14, 14, null], 'Enrolment confirmed', 2, 30, '2024-07-08'),
  uniTerms('northumbria', [15, 15, 15, 15, 15, null], 'Census date', 2, 30, '2024-08-14'),
  uniTerms('greenwich', [16, 16, 16, 16, 16, null], 'Census date', 2, 30, '2024-09-19'),
  uniTerms('ulster', [15, 15, 15, 15, 15, null], 'Census date', 2, 30, '2025-01-09'),
  uniTerms('leeds', [null, null, 10, 10, 10, null], 'Census date', 1, 60, '2025-04-03', { fixed: { Undergraduate: 2000 } }),
  uniTerms('birmingham', [null, null, 10, 10, 10, null], 'Census date', 1, 60, '2025-04-03'),
  // Jovial, 2 Dec (A5, A6): no Fees up to; the cap on commission per student does it (15% of 30,000)
  // Jovial, 3 Dec: Windsor takes invoices for 4 months after a study period ends (R105), so the demo shows lines whose
  // window closes soon (T105, the line's flag) and one whose window has passed unclaimed (T106)
  uniTerms('windsor', [15, 15, 15, 15, 15, null], 'Fees paid', 2, 45, '2024-11-12', { payUnit: 'Semester', charge: { unit: 'Whole course', n: null }, cap: 4500, claimMonths: 4 }),
  uniTerms('algoma', [15, 15, 15, 15, 15, null], 'Fees paid', 2, 45, '2025-02-25'),
  uniTerms('fanshawe', [null, 15, 15, 15, 15, null], 'Fees paid', 2, 45, '2024-10-17'),
  uniTerms('tru', [15, 15, 15, 15, 15, null], 'Fees paid', 2, 45, '2025-06-12'),
  uniTerms('massey', [12.5, 12.5, 12.5, 12.5, 12.5, null], 'Census date', 1, 60, '2023-08-01'),
  // NZ: chargeable on the first 120 credit points
  uniTerms('waikato', [12.5, 12.5, 12.5, 12.5, 12.5, null], 'Census date', 2, 60, '2024-12-05', { charge: { unit: 'Years', n: 1 } }),
  uniTerms('griffith', [null, 15, 15, 15, 15, null], 'Enrolment confirmed', 1, 30, '2025-03-27'),
  uniTerms('dbs', [null, 15, 15, 15, 15, null], 'Enrolment confirmed', 1, 30, '2025-03-27'),
  uniTerms('ul', [12, 12, 12, 12, 12, null], 'Census date', 1, 45, '2025-07-15'),
  uniTerms('pace', [12, 12, 12, 12, 12, null], 'Census date', 2, 60, '2025-08-20'),
  // Jovial, 16 Dec: no per unit or per fee payment; Lincoln pays per trimester, for the first year
  uniTerms('lincoln', [12.5, 12.5, 12.5, 12.5, 12.5, null], 'Census date', 2, 60, '2025-10-01', { payUnit: 'Trimester', charge: { unit: 'Years', n: 1 } }),
  uniTerms('canberra', [15, 15, 15, 15, 15, null], 'Census date', 2, 30, '2025-09-02'),
  uniTerms('unisc', [15, 15, 15, 15, 15, null], 'Census date', 2, 30, '2025-09-02'),
];

/* ---------- IP terms (Q56; 16 Nov a group is an institution partner): counted together for a tier and GSP's bonuses ---------- */

export const sampleGroups = (): UniGroup[] => [
  {
    id: 'grp-northgate',
    ip: 'ip-northgate',
    name: 'Northgate University Group',
    members: ['abertay', 'greenwich', 'ulster'],
    bands: [band(1, 9, 1.5), band(10, null, 2.5)],
    countedPer: 'Calendar year',
    yearStart: 1,
    tierRetro: true,
    tierPerCountry: false,
    tierLevels: [],
    bandBonuses: [],
    bonus: [scheme('gb-northgate-volume', 'Northgate volume bonus', { per: 'By count', bands: [{ from: 3, to: null, value: 250, kind: 'Amount' }], countedPer: 'Calendar year', perCountry: true })],
    notes: 'One agreement with Northgate covers its universities: students at any of them count toward its tier.',
    created: by(LAV, '2025-11-04'),
    updated: by(LAV, '2025-11-04'),
  },
];

/* ---------- other RPs' enrolled applications (Horizon's are in the applications seed) ---------- */
// uniRef: the university's student ID, as Admissions entered it; Tran Bao Ngoc's isn't in yet, so the Xero export lists her line to fix

/** The fee, scholarship and dates, as each application's Admissions officer entered them (index 0: study period 1). */
const fees = (tuition: number, scholarship: number, start: string, dates: { census?: string[]; confirmed?: string[]; paid?: string[] }, more: Partial<NonNullable<Enrolment['fees']>> = {}) => ({ tuition, scholarship, start, census: dates.census ?? [], confirmed: dates.confirmed ?? [], paid: dates.paid ?? [], feeBy: { by: 'Asha Pillai', at: at(start) }, ...more });
// Jovial, 15 Dec: each seeded student also lives in a country (the sample students live where they’re from)
export const sampleEnrolments = (): Enrolment[] => ([
  { app: 'GSP-22950', uniRef: 'HERT-25091873', student: 'Arjun Malhotra', nationality: 'India', rp: 'rp-delhi', course: 'herts-1', intake: 'Sep 2025', enrolled: '2025-09-30', fees: fees(22200, 0, '2025-09-22', { confirmed: ['', '2026-02-02'] }) },
  { app: 'GSP-23510', uniRef: 'COV-1204415', student: 'Simran Kaur', nationality: 'India', rp: 'rp-delhi', course: 'coventry-10', intake: 'Jan 2026', enrolled: '2026-01-28', fees: fees(20250, 0, '2026-01-26', { census: ['2026-02-20', '2026-06-19', '2027-02-19', '2027-06-18'] }) },
  { app: 'GSP-23577', uniRef: 'GRE-001388207', student: 'Rohit Bansal', nationality: 'India', rp: 'rp-delhi', course: 'greenwich-3', intake: 'Jan 2026', enrolled: '2026-01-27', withdrawn: '2026-05-10', fees: fees(17500, 1750, '2026-01-26', { census: ['2026-02-20', '2026-06-12'] }) },
  { app: 'GSP-23120', uniRef: 'UOW-5512930', student: 'Nguyen Minh Anh', nationality: 'Vietnam', rp: 'rp-saigon', course: 'uow-4', intake: 'Feb 2026', enrolled: '2026-03-01', fees: fees(45900, 4600, '2026-02-23', { census: ['2026-03-20', '2026-08-21'] }, { studentType: 'New', campus: 'Wollongong' }) },
  { app: 'GSP-23466', student: 'Tran Bao Ngoc', nationality: 'Vietnam', rp: 'rp-saigon', course: 'waikato-2', intake: 'Jul 2026', enrolled: '2026-07-25', fees: fees(41100, 8200, '2026-07-13', { census: ['2026-08-07', '2027-03-26'] }, { points: 180 }) },
  // no student type yet: the Exceptions list asks Admissions for it
  { app: 'GSP-23490', uniRef: 'UOW-5530417', student: 'Sita Gurung', nationality: 'Nepal', rp: 'rp-pokhara', course: 'uow-2', intake: 'Jul 2026', enrolled: '2026-07-26', fees: fees(31350, 7850, '2026-07-20', { census: ['2026-08-21', '2027-03-19'] }, { studentType: 'New' }) },
  { app: 'GSP-23533', uniRef: 'UWIN-110482736', student: 'Le Thu Ha', nationality: 'Vietnam', rp: 'rp-hanoi', course: 'windsor-2', intake: 'Sep 2026', enrolled: '2026-09-28', fees: fees(26900, 5400, '2026-09-08', { paid: ['2026-08-28', '2027-01-05'] }) },
  // a PhD at Deakin, whose terms have no rate for it: Rate missing, held (D10)
  { app: 'GSP-23545', uniRef: 'DKN-2617750', student: 'Kavya Nair', nationality: 'India', rp: 'rp-delhi', course: 'deakin-13', intake: 'Jul 2026', enrolled: '2026-07-24', fees: fees(36800, 0, '2026-07-13', { census: ['2026-08-31'] }, { studentType: 'New' }) },
  // Massey's agreement with GSP ended in March 2026: Contract ended, held (D11)
  { app: 'GSP-23552', uniRef: 'MAS-26041187', student: 'Pham Quoc Bao', nationality: 'Vietnam', rp: 'rp-saigon', course: 'massey-1', intake: 'Jul 2026', enrolled: '2026-07-20', fees: fees(34500, 3000, '2026-07-13', { census: ['2026-08-14'] }) },
  // CQU pays by trimester on fees paid; the second trimester's payment isn't in yet
  { app: 'GSP-23560', uniRef: 'CQU-12093318', student: 'Aarav Shrestha', nationality: 'Nepal', rp: 'rp-pokhara', course: 'cqu-1', intake: 'Mar 2026', enrolled: '2026-03-16', fees: fees(28800, 2880, '2026-03-09', { paid: ['2026-03-02'] }, { studentType: 'New' }) },
  // Federation pays at the withdrawal deadline (start + 4 weeks), no census date needed
  { app: 'GSP-23568', uniRef: 'FED-30588214', student: 'Ishaan Verma', nationality: 'India', rp: 'rp-delhi', course: 'feduni-1', intake: 'Jul 2026', enrolled: '2026-07-21', fees: fees(30400, 0, '2026-07-13', {}, { studentType: 'New' }) },
  // walkthrough (Deepesh, 10 Nov): ten more of Capital Career Abroad's students this financial year, its 11th and 12th reach the 80% band
  { app: 'GSP-23610', uniRef: 'FLI-2604518', student: 'Aditya Rao', nationality: 'India', rp: 'rp-delhi', course: 'flinders-1', intake: 'Jul 2026', enrolled: '2026-07-12', fees: fees(33750, 6750, '2026-07-06', { census: ['2026-08-12', '2027-03-12'] }, { studentType: 'New' }) },
  { app: 'GSP-23611', uniRef: 'FLI-2604555', student: 'Neha Sharma', nationality: 'India', rp: 'rp-delhi', course: 'flinders-2', intake: 'Jul 2026', enrolled: '2026-07-13', fees: fees(38400, 9600, '2026-07-06', { census: ['2026-08-13', '2027-03-13'] }, { studentType: 'New' }) },
  { app: 'GSP-23612', uniRef: 'FLI-2604592', student: 'Karan Mehta', nationality: 'India', rp: 'rp-delhi', course: 'flinders-14', intake: 'Jul 2026', enrolled: '2026-07-14', fees: fees(38450, 0, '2026-07-06', { census: ['2026-08-14', '2027-03-14'] }, { studentType: 'New' }) },
  { app: 'GSP-23613', uniRef: 'FLI-2604629', student: 'Pooja Iyer', nationality: 'India', rp: 'rp-delhi', course: 'flinders-15', intake: 'Jul 2026', enrolled: '2026-07-15', fees: fees(37450, 0, '2026-07-06', { census: ['2026-08-15', '2027-03-15'] }, { studentType: 'New' }) },
  { app: 'GSP-23614', uniRef: 'FLI-2604666', student: 'Rahul Gupta', nationality: 'India', rp: 'rp-delhi', course: 'flinders-17', intake: 'Jul 2026', enrolled: '2026-07-16', fees: fees(39700, 0, '2026-07-06', { census: ['2026-08-16', '2027-03-16'] }, { studentType: 'New' }) },
  { app: 'GSP-23615', uniRef: 'FLI-2604703', student: 'Sneha Patil', nationality: 'India', rp: 'rp-delhi', course: 'flinders-22', intake: 'Jul 2026', enrolled: '2026-07-17', fees: fees(37650, 0, '2026-07-06', { census: ['2026-08-17', '2027-03-17'] }, { studentType: 'New' }) },
  { app: 'GSP-23616', uniRef: 'FLI-2604740', student: 'Vikram Singh', nationality: 'India', rp: 'rp-delhi', course: 'flinders-25', intake: 'Jul 2026', enrolled: '2026-07-18', fees: fees(34650, 0, '2026-07-06', { census: ['2026-08-18', '2027-03-18'] }, { studentType: 'New' }) },
  { app: 'GSP-23617', uniRef: 'FLI-2604777', student: 'Ananya Das', nationality: 'India', rp: 'rp-delhi', course: 'flinders-27', intake: 'Jul 2026', enrolled: '2026-07-19', fees: fees(41150, 0, '2026-07-06', { census: ['2026-08-19', '2027-03-19'] }, { studentType: 'New' }) },
  { app: 'GSP-23618', uniRef: 'FLI-2604814', student: 'Arnav Joshi', nationality: 'India', rp: 'rp-delhi', course: 'flinders-7', intake: 'Jul 2026', enrolled: '2026-07-20', fees: fees(38350, 5750, '2026-07-06', { census: ['2026-08-20', '2027-03-20'] }, { studentType: 'New' }) },
  { app: 'GSP-23619', uniRef: 'FLI-2604851', student: 'Divya Menon', nationality: 'India', rp: 'rp-delhi', course: 'flinders-24', intake: 'Jul 2026', enrolled: '2026-07-21', fees: fees(36950, 5550, '2026-07-06', { census: ['2026-08-21', '2027-03-21'] }, { studentType: 'New' }) },
] as Enrolment[]).map((e) => ({ ...e, country: e.country ?? e.nationality }));

/** Finance confirmed these students continue, so their later study periods can be invoiced (D19). */
export const sampleConfirms = (): Confirm[] => [{ app: 'GSP-23510', period: 2, by: RHYTHM, at: at('2026-06-24') }];

/* ---------- what people did with the lines ---------- */

/**
 * The transaction IDs GSP gave the lines these records name, by what each line is for (its key): given once, from
 * the sequence, in the order below. Lines the engine makes later get the next IDs.
 */
const ID_START = 492000;
const NAMED: string[] = [];
const named = (app: string, side: 'uni' | 'rp', slot: string) => {
  const k = lineKey(app, side, slot);
  if (!NAMED.includes(k)) NAMED.push(k);
  return idText(ID_START + NAMED.indexOf(k) + 1);
};
const u = (app: string, slot: string) => named(app, 'uni', slot);
const r = (app: string, slot: string) => named(app, 'rp', `m:${slot}`);
/**
 * Suman, 7 Dec (R496): the lines Finance acted on in the records added on 7 Dec, with the IDs GSP had already given
 * them (an ID is given once and never changes). Every other line keeps its ID too: new IDs skip these (engine settle).
 */
const GIVEN: Record<string, number> = {
  'GSP-23664|uni|p1': 492182, 'GSP-23664|rp|m:p1': 492178, 'GSP-23664|uni|p2': 492183,
  'GSP-23660|uni|p1': 492154, 'GSP-23660|rp|m:p1': 492148,
  'GSP-23661|uni|p1': 492161, 'GSP-23661|rp|m:p1': 492157,
  'GSP-23402|rp|m:p1': 492035, 'GSP-23402|rp|m:ad:ad-flinders-mkt': 492034,
  // Jovial, 22 Dec (R885): lines acted on so every status has a line, with the IDs they already had
  'GSP-23120|uni|p2': 492026, 'GSP-23318|rp|m:p1': 492020,
  // a recovery Finance added by hand with no application (below the sequence, so no later line takes its ID)
  '|rp|man:ml-seed-1': 491999,
  // the difference line a Less credit note posts on a paid line (Credit note: the amount Finance set, then CN-…)
  'GSP-23510|uni|ad:ad-coventry-fee~1': 491998,
};
const given = (app: string, side: 'uni' | 'rp', slot: string) => {
  const k = lineKey(app, side, side === 'rp' ? `m:${slot}` : slot);
  if (!(k in GIVEN)) throw new Error(`seed: no ID given for ${k}`);
  return idText(GIVEN[k]);
};
const u7 = (app: string, slot: string) => given(app, 'uni', slot);
const r7 = (app: string, slot: string) => given(app, 'rp', slot);

export const sampleInvoices = (): UniInvoice[] => [
  { number: 'GSP-COVE-2025-001', uni: 'coventry', date: '2025-10-24', txs: [u('GSP-23305', 'p1'), u('GSP-23305', 'ad:ad-coventry-fee')], by: LAV, at: at('2025-10-24') },
  { number: 'GSP-HERT-2025-001', uni: 'herts', date: '2025-10-06', txs: [u('GSP-22950', 'p1')], by: LAV, at: at('2025-10-06') },
  { number: 'GSP-COVE-2026-001', uni: 'coventry', date: '2026-02-24', txs: [u('GSP-23510', 'p1'), u('GSP-23510', 'ad:ad-coventry-fee')], by: RHYTHM, at: at('2026-02-24') },
  { number: 'GSP-GREE-2026-001', uni: 'greenwich', date: '2026-02-24', txs: [u('GSP-23577', 'p1')], by: RHYTHM, at: at('2026-02-24') },
  { number: 'GSP-DEAK-2026-001', uni: 'deakin', date: '2026-03-27', txs: [u('GSP-23318', 'p1')], by: RHYTHM, at: at('2026-03-27') },
  { number: 'GSP-HERT-2026-001', uni: 'herts', date: '2026-03-25', txs: [u('GSP-22950', 'p2')], by: RHYTHM, at: at('2026-03-25') },
  { number: 'GSP-UOW-2026-001', uni: 'uow', date: '2026-03-27', txs: [u('GSP-23120', 'p1')], by: JOANA, at: at('2026-03-27') },
  { number: 'GSP-COVE-2026-002', uni: 'coventry', date: '2026-04-23', txs: [u('GSP-23305', 'p2')], by: RHYTHM, at: at('2026-04-23') },
  { number: 'GSP-FLIN-2026-001', uni: 'flinders', date: '2026-08-24', txs: [u('GSP-23402', 'p1'), u('GSP-23402', 'ad:ad-flinders-mkt')], by: RHYTHM, at: at('2026-08-24') },
  { number: 'GSP-WAIK-2026-001', uni: 'waikato', date: '2026-08-27', txs: [u('GSP-23466', 'p1')], by: JOANA, at: at('2026-08-27') },
  { number: 'GSP-DEAK-2026-002', uni: 'deakin', date: '2026-09-21', txs: [u('GSP-23318', 'p2')], by: RHYTHM, at: at('2026-09-21') },
  // Suman, 7 Dec (R496): more of the RP Admin's own agency's (Horizon Overseas) lines run
  // through Finance, so the RP's view has a line at every stage and GSP → RP lines are paid this year
  { number: 'GSP-FEDU-2026-001', uni: 'feduni', date: '2026-05-29', txs: [u7('GSP-23664', 'p1')], by: JOANA, at: at('2026-05-29') },
  { number: 'GSP-FEDU-2026-002', uni: 'feduni', date: '2026-11-25', txs: [u7('GSP-23664', 'p2')], by: JOANA, at: at('2026-11-25') },
  { number: 'GSP-CQU-2026-001', uni: 'cqu', date: '2026-08-12', txs: [u7('GSP-23660', 'p1')], by: JOANA, at: at('2026-08-12') },
  { number: 'GSP-WAIK-2026-002', uni: 'waikato', date: '2026-10-02', txs: [u7('GSP-23661', 'p1')], by: JOANA, at: at('2026-10-02') },
  // Jovial, 22 Dec (R885): the Less credit note on GSP-23510's additional commission line (sampleOverrides)
  { number: 'CN-GSP-COVE-2026-001', uni: 'coventry', date: '2026-12-09', txs: [idText(GIVEN['GSP-23510|uni|ad:ad-coventry-fee~1'])], by: JOANA, at: at('2026-12-09'), credit: true },
  // Jovial, 22 Dec (R885): a line invoiced and not yet due, so Invoiced has a line
  { number: 'GSP-UOW-2026-002', uni: 'uow', date: '2026-12-14', txs: [u7('GSP-23120', 'p2')], by: JOANA, at: at('2026-12-14'), dueDays: 45, due: '2027-01-28' },
];

/** A payment received; its amount null: the lines' total, as the remittance said. */
const rec = (id: string, uni: string, txs: string[], date: string, who = LAV): Receipt => ({ id, uni, txs, amount: null, paid: {}, short: {}, date, by: who, at: at(date, '15:10') });
export const sampleReceipts = (): Receipt[] => [
  rec('rc-1', 'coventry', [u('GSP-23305', 'p1'), u('GSP-23305', 'ad:ad-coventry-fee')], '2025-11-19'),
  rec('rc-2', 'herts', [u('GSP-22950', 'p1')], '2025-11-03'),
  rec('rc-3', 'coventry', [u('GSP-23510', 'p1'), u('GSP-23510', 'ad:ad-coventry-fee')], '2026-03-20', RHYTHM),
  rec('rc-4', 'greenwich', [u('GSP-23577', 'p1')], '2026-03-24', RHYTHM),
  rec('rc-5', 'deakin', [u('GSP-23318', 'p1')], '2026-05-11', RHYTHM),
  rec('rc-6', 'herts', [u('GSP-22950', 'p2')], '2026-04-22', RHYTHM),
  rec('rc-7', 'uow', [u('GSP-23120', 'p1')], '2026-04-24', JOANA),
  rec('rc-8', 'coventry', [u('GSP-23305', 'p2')], '2026-05-28', RHYTHM),
  rec('rc-9', 'flinders', [u('GSP-23402', 'p1'), u('GSP-23402', 'ad:ad-flinders-mkt')], '2026-09-30', RHYTHM),
  rec('rc-10', 'feduni', [u7('GSP-23664', 'p1')], '2026-06-26', JOANA),
  rec('rc-13', 'cqu', [u7('GSP-23660', 'p1')], '2026-09-09', JOANA),
  rec('rc-14', 'waikato', [u7('GSP-23661', 'p1')], '2026-11-12', JOANA),
  rec('rc-11', 'feduni', [u7('GSP-23664', 'p2')], '2026-12-03', JOANA),
];

export const sampleRequests = (): InvoiceRequest[] => [
  // Jovial, 16 Dec: additional commission is GSP's alone, so the RP's requests, invoices and payments hold course commission only
  { id: 'rq-1', rp: 'rp-horizon', txs: [r('GSP-23305', 'p1')], date: '2025-11-21', by: LAV, at: at('2025-11-21') },
  { id: 'rq-2', rp: 'rp-delhi', txs: [r('GSP-22950', 'p1')], date: '2025-11-05', by: LAV, at: at('2025-11-05') },
  { id: 'rq-3', rp: 'rp-delhi', txs: [r('GSP-22950', 'p2'), r('GSP-23577', 'p1')], date: '2026-10-30', by: RHYTHM, at: at('2026-10-30') },
  { id: 'rq-4', rp: 'rp-horizon', txs: [r('GSP-23305', 'p2'), r('GSP-23318', 'p1')], date: '2026-11-02', by: RHYTHM, at: at('2026-11-02') },
  { id: 'rq-5', rp: 'rp-saigon', txs: [r('GSP-23120', 'p1')], date: '2026-05-04', by: JOANA, at: at('2026-05-04') },
  { id: 'rq-6', rp: 'rp-horizon', txs: [r7('GSP-23664', 'p1')], date: '2026-07-01', by: JOANA, at: at('2026-07-01') },
  { id: 'rq-7', rp: 'rp-horizon', txs: [r7('GSP-23660', 'p1')], date: '2026-09-14', by: JOANA, at: at('2026-09-14') },
  { id: 'rq-9', rp: 'rp-horizon', txs: [r7('GSP-23402', 'p1')], date: '2026-11-03', by: RHYTHM, at: at('2026-11-03') },
  { id: 'rq-11', rp: 'rp-delhi', txs: [r('GSP-23510', 'p1')], date: '2026-12-01', by: RHYTHM, at: at('2026-12-01') },
  { id: 'rq-10', rp: 'rp-horizon', txs: [r7('GSP-23661', 'p1')], date: '2026-11-24', by: JOANA, at: at('2026-11-24') },
];

export const sampleRpInvoices = (): RpInvoice[] => [
  { id: 'ri-1', rp: 'rp-horizon', file: file('INV-2025-118.pdf', 214), txs: [r('GSP-23305', 'p1')], by: 'Ananya Rao', at: at('2025-11-24'), state: 'Approved', decided: by(LAV, '2025-11-25') },
  { id: 'ri-2', rp: 'rp-delhi', file: file('CCA-Invoice-Nov-2025.pdf', 188), txs: [r('GSP-22950', 'p1')], by: 'Manish Gupta', at: at('2025-11-07'), state: 'Approved', decided: by(LAV, '2025-11-10') },
  { id: 'ri-3', rp: 'rp-delhi', file: file('CCA-Invoice-Oct-2026.pdf', 201), txs: [r('GSP-22950', 'p2'), r('GSP-23577', 'p1')], by: 'Manish Gupta', at: at('2026-11-06', '17:45'), state: 'To check' },
  { id: 'ri-5', rp: 'rp-horizon', file: file('HO-INV-2026-044.pdf', 181), txs: [r7('GSP-23664', 'p1')], by: 'Ananya Rao', at: at('2026-07-03'), state: 'Approved', decided: by(JOANA, '2026-07-06') },
  { id: 'ri-6', rp: 'rp-horizon', file: file('HO-INV-2026-058.pdf', 174), txs: [r7('GSP-23660', 'p1')], by: 'Ananya Rao', at: at('2026-09-16'), state: 'Approved', decided: by(JOANA, '2026-09-18') },
  { id: 'ri-8', rp: 'rp-horizon', file: file('HO-INV-2026-071.pdf', 179), txs: [r7('GSP-23402', 'p1')], by: 'Ananya Rao', at: at('2026-11-06'), state: 'Approved', decided: by(RHYTHM, '2026-11-10') },
  { id: 'ri-9', rp: 'rp-horizon', file: file('HO-INV-2026-079.pdf', 168), txs: [r7('GSP-23661', 'p1')], by: 'Ananya Rao', at: at('2026-11-27', '11:20'), state: 'To check' },
  // Suman, 7 Dec (R496): Saigon Bridge sent its invoice again in AUD after ri-4 came back; GSP accepted and paid it
  { id: 'ri-10', rp: 'rp-saigon', file: file('SBE-invoice-May-2026-AUD.pdf', 204), txs: [r('GSP-23120', 'p1')], by: 'Lan Tran', at: at('2026-05-08'), state: 'Approved', decided: by(JOANA, '2026-05-11') },
  // Jovial, 16 Dec: an invoice sent back and not yet replaced, so Needs a look shows Sent back to RPs
  { id: 'ri-11', rp: 'rp-delhi', file: file('CCA-Invoice-Dec-2026.pdf', 176), txs: [r('GSP-23510', 'p1')], by: 'Manish Gupta', at: at('2026-12-02'), state: 'Sent back', reason: 'The invoice has no GST number. Add it and upload again.', decided: by(RHYTHM, '2026-12-03') },
  // Jovial, 22 Dec (R885): an invoice Finance approved and hasn't paid yet, due next month, so Approved has a line
  { id: 'ri-12', rp: 'rp-horizon', file: file('HO-INV-2026-083.pdf', 172), txs: [r7('GSP-23318', 'p1')], by: 'Ananya Rao', at: at('2026-12-15'), state: 'Approved', decided: by(RHYTHM, '2026-12-17'), due: '2027-01-16' },
  { id: 'ri-4', rp: 'rp-saigon', file: file('SBE-invoice-May-2026.jpg', 960), txs: [r('GSP-23120', 'p1')], by: 'Lan Tran', at: at('2026-05-05'), state: 'Sent back', reason: 'The total doesn’t match the line: it’s in USD. Invoice in AUD, as the line is.', decided: by(JOANA, '2026-05-06') },
];

export const sampleRpPayments = (): RpPayment[] => [
  { id: 'rpp-1', rp: 'rp-horizon', txs: [r('GSP-23305', 'p1')], date: '2025-12-12', by: LAV, at: at('2025-12-12'), ref: 'AWX-20251212-4471' },
  { id: 'rpp-2', rp: 'rp-delhi', txs: [r('GSP-22950', 'p1')], date: '2025-12-03', by: LAV, at: at('2025-12-03'), ref: 'AWX-20251203-3902' },
  { id: 'rpp-3', rp: 'rp-horizon', txs: [r7('GSP-23664', 'p1')], date: '2026-07-15', by: JOANA, at: at('2026-07-15'), ref: 'AWX-20260715-1186' },
  { id: 'rpp-4', rp: 'rp-horizon', txs: [r7('GSP-23660', 'p1')], date: '2026-09-30', by: JOANA, at: at('2026-09-30'), ref: 'AWX-20260930-2254' },
  { id: 'rpp-5', rp: 'rp-saigon', txs: [r('GSP-23120', 'p1')], date: '2026-05-26', by: JOANA, at: at('2026-05-26'), ref: 'AWX-20260526-0918' },
  // Jovial, 22 Dec (R885): the hand-added recovery, set off in full, so Recovered has a line
  { id: 'rpp-6', rp: 'rp-delhi', txs: [idText(GIVEN['|rp|man:ml-seed-1'])], date: '2026-12-08', by: RHYTHM, at: at('2026-12-08'), ref: 'AWX-20261208-3317' },
];

// Jovial, 17 Dec (B25, C60, rule 17): no hold set by hand (ov-1, on GSP-23490's RP line, is gone): holds come from the rules only
export const sampleOverrides = (): Override[] => [
  // Jovial, 22 Dec (R885): a Less credit note on an additional commission line Coventry had paid in full (GSP's alone, so
  // no RP line moves; the amount Finance set; the note is CN-GSP-COVE-2026-001 in the invoices), so Owed to the
  // university has a line
  { id: 'ov-seed-1', tx: u('GSP-23510', 'ad:ad-coventry-fee'), amount: 400, due: null, hold: false, reason: 'Credit note: Coventry’s fee share was cut for the January intake', by: JOANA, at: at('2026-12-09'), via: 'Credit note' },
];

/**
 * QA round 3: the monthly Exports for Xero Finance has already done, as records. Each month up to November 2026 went
 * out at its end: the invoices dated in it and the RP invoices approved in it. So the seeded invoices are exported
 * (changed only by Change amount or a credit note), and what's invoiced from December on can still be edited in place.
 */
export const sampleExports = (invoices: UniInvoice[], rpInvoices: RpInvoice[], upTo = '2026-11'): XeroExport[] => {
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const months = [...new Set([...invoices.map((i) => i.date.slice(0, 7)), ...rpInvoices.filter((i) => i.state === 'Approved' && i.decided).map((i) => iso(i.decided!.at).slice(0, 7))])].filter((m) => m <= upTo).sort();
  return months.map((m, i) => {
    const [y, mo] = m.split('-').map(Number);
    const next = `${mo === 12 ? y + 1 : y}-${String(mo === 12 ? 1 : mo + 1).padStart(2, '0')}-01`;
    return {
      id: `xe-${i + 1}`,
      month: m,
      sales: invoices.filter((x) => x.date.startsWith(m)).flatMap((x) => x.txs),
      bills: rpInvoices.filter((x) => x.state === 'Approved' && x.decided && iso(x.decided.at).startsWith(m)).flatMap((x) => x.txs),
      by: LAV,
      at: at(next, '09:15'),
    };
  });
};

/** Everything seeded, as the store starts. Logs start empty: every Setup log line is written by an action. */
/**
 * Master partner terms (Jovial, 2 Dec), as records: Himalaya Partner Network takes all commission on its RPs' students
 * (Pokhara Global Education gets no lines from GSP), from 1 Jan 2026; South Asia Study Alliance gets 10% on top of its RPs'
 * own share (Horizon Overseas), from 1 Jan 2026.
 */
export function sampleMpTerms(): MpTerms[] {
  return [
    { id: 'mpt-1001', mp: 'mp-1001', model: 'All through the MP', share: 85, addl: null, fromRp: false, currency: '', gst: false, payDays: 30, doc: file('Himalaya-Partner-Network-MP-terms-Jan-2026.pdf', 412), from: '2026-01-01', earlier: [], created: by(LAV, '2025-12-18'), updated: by(LAV, '2025-12-18') },
    { id: 'mpt-1002', mp: 'mp-1002', model: 'MP on top', share: 10, addl: null, fromRp: false, currency: '', gst: false, payDays: 30, from: '2026-01-01', earlier: [], created: by(LAV, '2025-12-22'), updated: by(LAV, '2025-12-22') },
  ];
}
export const sampleComm = (): CommState => {
  const invoices = sampleInvoices();
  const receipts = sampleReceipts();
  const requests = sampleRequests();
  const rpInvoices = sampleRpInvoices();
  const rpPayments = sampleRpPayments();
  const overrides = sampleOverrides();
  return {
  settings: sampleSettings(),
  agreements: sampleAgreements(),
  records: withSigned(((k) => [...k, ...onboardedRecords(k)])(sampleRecords())),
  notices: sampleNotices(),
  terms: sampleTerms(),
  mpTerms: sampleMpTerms(),
  groups: sampleGroups(),
  enrolments: sampleEnrolments(),
  invoices,
  receipts,
  requests,
  rpInvoices,
  rpPayments,
  writeOffs: [],
  // Jovial, 16 Dec: a university clawback on a line the RP was paid its share of, so Needs a look shows To recover
  // Jovial, 22 Dec (R885): a recovery Finance added by hand (an overpayment), with no application; rpp-6 sets it off
  manual: [{ id: 'ml-seed-1', app: '', side: 'rp', type: 'Recovery', amount: -150, date: '2026-11-30', reason: 'Overpaid on the November statement', by: RHYTHM, at: at('2026-11-30'), rp: 'rp-delhi', currency: 'GBP' }],
  clawbacks: [{ id: 'cb-1', tx: u('GSP-22950', 'p1'), amount: 400, reason: 'Partial refund to the student after a module was dropped', date: '2026-11-20', by: LAV, at: at('2026-11-20') }],
  exports: sampleExports(invoices, rpInvoices),
  // R156 (Lav, 18 Nov): Finance chased Waikato's overdue invoice and escalated it (T95 to the lead of Commissions: IP lines)
  verified: [],
  followUps: [{ invoice: 'GSP-WAIK-2026-001', expected: '2026-12-15', comment: 'Waikato finance says the payment run is on 15 Dec; escalating as it is past 60 days.', escalate: true, by: JOANA, at: at('2026-11-25') }],
  overrides,
  notPayable: [],
  confirms: sampleConfirms(),
  seen: {},
  history: [],
  ids: { ...Object.fromEntries(Object.entries(SEEDED_IDS).map(([k, n]) => [k, idText(n)])), ...Object.fromEntries(NAMED.map((k, i) => [k, idText(ID_START + i + 1)])), ...Object.fromEntries(Object.entries(GIVEN).map(([k, n]) => [k, idText(n)])) },
  idSeq: Math.max(ID_START + NAMED.length, ...Object.values(SEEDED_IDS)),
  // what the acted-on lines were then is kept the first time the engine works them out (engine.ts, settle)
  frozen: {},
  logs: [],
  downloads: [],
  };
};
