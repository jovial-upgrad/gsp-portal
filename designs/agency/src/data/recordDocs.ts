/**
 * A record's Documents tab (Jovial, 3 Dec, 20:11 and 20:15): the files GSP keeps on a university, a recruitment partner
 * (RP) or a Master Partner (MP), each filed under a category (and, for partners, a sub-category). The category lists
 * live here, one for universities and one for RPs and MPs, never in a component; the sample documents are seeded records.
 *
 * - **RPs and MPs**: the tab holds the partner's documents **migrated from the old platform** (whose way of handling
 *   documents doesn't match the new one's, so they can't move like for like) under the old platform's Category / Sub
 *   Category scheme, and any GSP files the same way since. It is apart from the new platform's onboarding documents
 *   and agreements, which stay where they are, untouched. RP Ops and GSP · Admin add, replace and delete (Admin: Jovial,
 *   4 Dec); other GSP roles look, as their record access allows. Never in the RP's or the MP's own portal.
 * - **Universities**: documents that belong to the university record itself, under seven categories. GSP · Institution
 *   and Institution Ops (and GSP · Admin, 4 Dec) add, replace and delete; every other GSP role that opens the university looks and downloads.
 *   The institution partner's agreements stay on the IP's Documents (R210), not mirrored here.
 * - A log line names the category and sub-category, never the file (as Demo 1's document lines do, R323).
 */
import type { FileMeta } from '../rpops/records/data';

/** A category, and its sub-categories (none: the category alone). */
export type DocCategory = { name: string; subs: string[] };

/** A university's document categories (Jovial, 3 Dec). */
export const UNI_DOC_CATEGORIES: DocCategory[] = [
  { name: 'Assessment Related', subs: [] },
  { name: 'Agreement', subs: [] },
  { name: 'Approval', subs: [] },
  { name: 'Commission Related', subs: [] },
  { name: 'Contract', subs: [] },
  { name: 'Guidelines', subs: [] },
  { name: 'Other', subs: [] },
];

/** A recruitment partner's and a Master Partner's document categories and sub-categories (Jovial, 3 Dec). */
export const PARTNER_DOC_CATEGORIES: DocCategory[] = [
  { name: 'Agreement', subs: ['Executed Agreement', 'Draft Agreement', 'Certificate', 'Agreement Addendum'] },
  { name: 'Director ID', subs: ['Passport', 'Smart ID card', 'CNIC'] },
  {
    name: 'Due Diligence',
    subs: ['Company Profile', 'Business Registration', 'Current Activities', 'Top Destination Countries', 'Training Credentials', 'Memberships', 'Agent Training Certificate', 'Migration Proof of Registration', 'Proposed Recruitment Activities'],
  },
  { name: 'Other', subs: [] },
];

/** The sub-categories of a category in a list ([] when it has none, or isn't in the list). */
export const subsOf = (cats: DocCategory[], category: string) => cats.find((c) => c.name === category)?.subs ?? [];
/** Whether a list has sub-categories at all (the Sub Category column shows only then). */
export const hasSubs = (cats: DocCategory[]) => cats.some((c) => c.subs.length > 0);

/**
 * A document on a record: its file, where it's filed, who added it and when ("2026-12-03T10:40"). `migrated`: it came
 * over from the old platform; `by` and `at` are then who uploaded it there and when (the old portal records both,
 * Jovial, 4 Dec).
 */
export type RecordDoc = { id: string; file: FileMeta; category: string; sub?: string; by: string; at: string; migrated?: boolean };

/** What happened to a document, in a log line. */
export type RecordDocAction = 'added' | 'replaced' | 'deleted' | 'moved';
export const RECORD_DOC_ACTION_TEXT: Record<RecordDocAction, string> = { added: 'uploaded', replaced: 'replaced', deleted: 'deleted', moved: 'moved' };
/** The document's kind as a log names it: "Due Diligence: Company Profile", or "Guidelines document". */
export const docKind = (d: Pick<RecordDoc, 'category' | 'sub'>) => (d.sub ? `${d.category}: ${d.sub}` : `${d.category} document`);
/** A log line for a document: its kind and what happened, never its file (R323's rule). `by` is added where the log carries no name of its own. */
export const recordDocLogLine = (d: Pick<RecordDoc, 'category' | 'sub'>, action: RecordDocAction, by?: string) => `${docKind(d)} ${RECORD_DOC_ACTION_TEXT[action]}${by ? ` by ${by}` : ''}`;

/** Where a document is filed: "Agreement / Draft Agreement", or the category alone. */
export const docPlace = (d: Pick<RecordDoc, 'category' | 'sub'>) => (d.sub ? `${d.category} / ${d.sub}` : d.category);
/**
 * Edit details (Jovial, 4 Dec): a document filed under the wrong category moves without a new upload. The log names
 * where it was and where it went, never the file (as the tab's other lines).
 */
export const recordDocMoveLine = (from: Pick<RecordDoc, 'category' | 'sub'>, to: Pick<RecordDoc, 'category' | 'sub'>, by?: string) => `Document moved from ${docPlace(from)} to ${docPlace(to)}${by ? ` by ${by}` : ''}`;
/** The document filed somewhere else: its category, and its sub-category where the new category has them. */
export const movedDoc = (d: RecordDoc, to: { category: string; sub?: string }): RecordDoc => {
  const { sub: _old, ...rest } = d;
  return { ...rest, category: to.category, ...(to.sub ? { sub: to.sub } : {}) };
};

/** Newest first. */
export const newestFirst = <T extends Pick<RecordDoc, 'at'>>(l: T[]) => [...l].sort((a, b) => b.at.localeCompare(a.at));

/** "2026-12-03T10:40" now. */
const isoNow = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
let seq = 0;
/** A new document on a record, added now. */
export const newRecordDoc = (v: { file: FileMeta; category: string; sub?: string }, by: string): RecordDoc => ({ id: `rd-${Date.now().toString(36)}-${(++seq).toString(36)}`, file: v.file, category: v.category, ...(v.sub ? { sub: v.sub } : {}), by, at: isoNow() });

/** Whether a document came over from the old platform (Added By and Added On are then the old platform's). */
export const isMigrated = (d: Pick<RecordDoc, 'migrated'>) => !!d.migrated;
/** The marker beside a migrated document's uploader (Jovial, 4 Dec: in place of the italic "Migrated"). */
export const OLD_PLATFORM = 'Old platform';
/**
 * The people who uploaded partners' documents on the old platform (sample records, as the old portal's export names
 * them). A seeded migrated document is credited to one of them.
 */
export const OLD_PLATFORM_UPLOADERS = ['Sneha Kapoor', 'Vivek Iyer', 'Farah Siddiqui', 'Mohit Arora'];
/** In a seed list, a document that came from the old platform (its uploader is filled from OLD_PLATFORM_UPLOADERS). */
const M = '\u0000old';

/** The line under each Documents tab's title: what the tab holds. */
export const DOCS_NOTE = {
  partner: 'The partner’s documents from the old platform, and ones GSP has filed here since. Onboarding documents and agreements are on the Onboarding tab.',
  mp: 'The Master Partner’s documents from the old platform, and ones GSP has filed here since.',
  university: 'Documents that belong to the university itself. The institution partner’s agreements are on the partner’s record.',
} as const;

/* ---------- the sample documents (seeded records) ---------- */

const DAY = 86_400_000;
/** "2026-11-20T11:05", `days` before today at the hour given. */
const ago = (days: number, h = 11, m = 5) => {
  const d = new Date(Date.now() - days * DAY);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(h)}:${p(m)}`;
};
const kb = (n: number) => n * 1024;
/** One seeded document: [category, sub-category or '', file, size in KB, who, days ago]. */
type Seed = [string, string, string, number, string, number];
const seed = (prefix: string, list: Seed[]): RecordDoc[] =>
  list.map(([category, sub, file, size, by, days], i) => ({
    id: `${prefix}-${i + 1}`,
    file: { name: file, size: kb(size) },
    category,
    ...(sub ? { sub } : {}),
    // a migrated one is credited to whoever uploaded it on the old platform
    ...(by === M ? { by: OLD_PLATFORM_UPLOADERS[(prefix.length + i) % OLD_PLATFORM_UPLOADERS.length], migrated: true } : { by }),
    at: ago(days, 9 + (i % 7), (i * 13) % 60),
  }));

/** A short file stem from a university's name: "Flinders" from "Flinders University". */
const stem = (name: string) => name.replace(/^University of /, '').replace(/ (University|College)$/, '').replace(/[^A-Za-z]+/g, '_');

/**
 * Every university's sample documents: its admissions guidelines and its assessment guide for the year, the commission
 * schedule GSP works from, and a marketing approval; a few have more. Universities still being set up have their
 * guidelines only. Who added them: the relationship managers in the Institution Team's sample.
 */
export function sampleUniDocs(u: { id: string; name: string; status?: string }, i: number): RecordDoc[] {
  const s = stem(u.name);
  const team = ['Kavya Menon', 'Raj Shamani', 'Arjun Mehta', 'Leena Thomas'];
  const who = team[i % team.length];
  const base: Seed[] =
    u.status === 'Setting up'
      ? [['Guidelines', '', `${s}_international_admissions_guidelines_2027.pdf`, 820, who, 4]]
      : [
          ['Guidelines', '', `${s}_international_admissions_guidelines_2027.pdf`, 820, who, 40 + (i % 9)],
          ['Assessment Related', '', `${s}_GS_assessment_checklist_2027.pdf`, 340, who, 33 + (i % 5)],
          ['Commission Related', '', `${s}_commission_schedule_2027.pdf`, 210, team[(i + 1) % team.length], 21 + (i % 6)],
          ['Approval', '', `${s}_marketing_approval_GSP.pdf`, 160, who, 12 + (i % 4)],
        ];
  const more: Record<string, Seed[]> = {
    flinders: [
      ['Contract', '', 'Flinders_GSP_sub-agent_schedule_2027.pdf', 1240, 'Kavya Menon', 9],
      ['Other', '', 'Flinders_campus_visit_notes_Nov_2026.pdf', 95, 'Raj Shamani', 2],
    ],
    deakin: [['Agreement', '', 'Deakin_GSP_data_sharing_addendum.pdf', 410, 'Raj Shamani', 15]],
  };
  return seed(`ud-${u.id}`, [...base, ...(more[u.id] ?? [])]);
}

/**
 * The RPs' sample documents: those that came over from the old platform (Added By who uploaded them there, on the
 * date they were first added there), then a few RP Ops has filed since. Only partners that were on the old platform have migrated
 * ones; partners that signed up on the new platform have none.
 */
export function sampleRpRecordDocs(r: { id: string; code: string }): RecordDoc[] {
  const c = r.code;
  const list: Record<string, Seed[]> = {
    'rp-horizon': [
      ['Agreement', 'Executed Agreement', `${c}_GSP_agreement_2022_signed.pdf`, 1320, M, 1480],
      ['Agreement', 'Agreement Addendum', `${c}_addendum_commission_2023.pdf`, 410, M, 1150],
      ['Agreement', 'Certificate', `${c}_authorised_partner_certificate_2023.pdf`, 300, M, 1140],
      ['Director ID', 'Passport', `${c}_director_passport_Ananya_Rao.pdf`, 980, M, 1478],
      ['Due Diligence', 'Company Profile', `${c}_company_profile_2022.pdf`, 1650, M, 1478],
      ['Due Diligence', 'Business Registration', `${c}_shop_and_establishment_certificate.pdf`, 520, M, 1477],
      ['Due Diligence', 'Current Activities', `${c}_current_activities_2022.pdf`, 450, M, 1476],
      ['Due Diligence', 'Top Destination Countries', `${c}_destinations_2022.pdf`, 120, M, 1476],
      ['Due Diligence', 'Training Credentials', `${c}_counsellor_training_records.pdf`, 1100, M, 900],
      ['Due Diligence', 'Agent Training Certificate', `${c}_PIER_certificate_Priya_Nair.pdf`, 380, M, 860],
      ['Due Diligence', 'Memberships', `${c}_AAERI_membership_2024.pdf`, 210, M, 700],
      ['Due Diligence', 'Proposed Recruitment Activities', `${c}_recruitment_plan_2024.pdf`, 640, M, 690],
      ['Other', '', `${c}_site_visit_report_Mumbai_2023.pdf`, 260, M, 1020],
      ['Due Diligence', 'Current Activities', `${c}_current_activities_2023.pdf`, 455, M, 1110],
      ['Due Diligence', 'Current Activities', `${c}_current_activities_2024.pdf`, 462, M, 745],
      ['Due Diligence', 'Top Destination Countries', `${c}_destinations_2024.pdf`, 125, M, 744],
      ['Due Diligence', 'Memberships', `${c}_AAERI_membership_2023.pdf`, 205, M, 1060],
      ['Due Diligence', 'Agent Training Certificate', `${c}_PIER_certificate_Ananya_Rao.pdf`, 375, M, 1300],
      ['Due Diligence', 'Agent Training Certificate', `${c}_ICEF_course_certificate_Rohit_Kulkarni.pdf`, 360, M, 820],
      ['Agreement', 'Agreement Addendum', `${c}_addendum_Pune_Nashik_branches.pdf`, 520, M, 660],
      ['Other', '', `${c}_bank_letter_2023.pdf`, 180, M, 1130],
      ['Due Diligence', 'Memberships', `${c}_AAERI_membership_2026.pdf`, 215, 'Garima Bhardwaj', 60],
      ['Due Diligence', 'Agent Training Certificate', `${c}_PIER_certificate_Vikram_Desai.pdf`, 380, 'Rohan Desai', 12],
    ],
    'rp-delhi': [
      ['Agreement', 'Executed Agreement', `${c}_GSP_agreement_2023_signed.pdf`, 1280, M, 1100],
      ['Director ID', 'Passport', `${c}_director_passport_Manish_Gupta.pdf`, 960, M, 1100],
      ['Due Diligence', 'Business Registration', `${c}_GST_registration.pdf`, 380, M, 1099],
      ['Due Diligence', 'Current Activities', `${c}_current_activities_2023.pdf`, 430, M, 1098],
      ['Due Diligence', 'Memberships', `${c}_AAERI_membership_2026.pdf`, 220, 'Garima Bhardwaj', 45],
    ],
    'rp-saigon': [
      ['Agreement', 'Executed Agreement', `${c}_GSP_agreement_2023_signed.pdf`, 1300, M, 1010],
      ['Director ID', 'Smart ID card', `${c}_director_citizen_ID_Lan_Tran.pdf`, 540, M, 1010],
      ['Due Diligence', 'Top Destination Countries', `${c}_destinations_2023.pdf`, 140, M, 1008],
      ['Due Diligence', 'Business Registration', `${c}_enterprise_registration_certificate.pdf`, 610, M, 1008],
    ],
    'rp-hanoi': [
      ['Director ID', 'Smart ID card', `${c}_director_citizen_ID_Mai_Pham.pdf`, 520, M, 900],
      ['Agreement', 'Draft Agreement', `${c}_GSP_agreement_2024_draft.pdf`, 1150, M, 905],
    ],
    'rp-pokhara': [
      ['Director ID', 'Passport', `${c}_director_passport_Anjali_Gurung.pdf`, 900, M, 940],
      ['Due Diligence', 'Migration Proof of Registration', `${c}_ECAN_registration.pdf`, 330, M, 938],
      ['Due Diligence', 'Proposed Recruitment Activities', `${c}_recruitment_plan_2026.pdf`, 580, 'Garima Bhardwaj', 30],
    ],
    'rp-manila': [
      ['Director ID', 'Passport', `${c}_director_passport_Paolo_Reyes.pdf`, 930, M, 960],
      ['Due Diligence', 'Business Registration', `${c}_DTI_registration.pdf`, 470, M, 958],
    ],
    'rp-pune': [['Due Diligence', 'Current Activities', `${c}_current_activities_2023.pdf`, 410, M, 1060]],
    'rp-lagos': [
      ['Director ID', 'Passport', `${c}_director_passport_Chidi_Okafor.pdf`, 950, M, 980],
      ['Other', '', `${c}_application_review_note.pdf`, 120, 'Garima Bhardwaj', 40],
    ],
  };
  return seed(`rd-${r.id}`, list[r.id] ?? []);
}

/** The Master Partners' sample documents: Himalaya Partner Network's two GSP filed, a migrated one, and one for South Asia Study Alliance. */
export function sampleMpDocs(id: string): RecordDoc[] {
  const ops = 'Garima Bhardwaj';
  const list: Record<string, RecordDoc[]> = {
    'mp-1001': [
      { id: 'mpd-0', file: { name: 'HPN-director-passport-Ramesh-KC.pdf', size: 905_000 }, category: 'Director ID', sub: 'Passport', by: OLD_PLATFORM_UPLOADERS[2], migrated: true, at: '2024-06-14T10:20' },
      { id: 'mpd-1', file: { name: 'HPN-business-registration.pdf', size: 612_000 }, category: 'Due Diligence', sub: 'Business Registration', by: ops, at: '2026-01-08T11:42' },
      { id: 'mpd-2', file: { name: 'HPN-master-partner-agreement-signed.pdf', size: 1_240_000 }, category: 'Agreement', sub: 'Executed Agreement', by: ops, at: '2026-01-08T11:45' },
    ],
    'mp-1002': [{ id: 'mpd-4', file: { name: 'SASA-company-profile-2026.pdf', size: 1_020_000 }, category: 'Due Diligence', sub: 'Company Profile', by: ops, at: '2026-10-21T10:20' }],
  };
  return list[id] ?? [];
}
