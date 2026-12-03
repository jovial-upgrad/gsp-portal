/**
 * What an applications CSV can hold (Jovial with Finance, 2 Dec): the list's own columns, the More columns (columns.ts)
 * and the fee details Admissions keeps, each read from the records. Download CSV opens a sheet to pick them, so the
 * list on screen stays clean while an export carries what an analysis needs.
 */
import { STAGES, courseOf, destOf, stageOf, statusText, type Application } from '../../data/applications';
import { fullName } from '../../data/students';
import { APP_COLUMNS, type ColCtx } from './columns';
import { OWNER_WORD_NEUTRAL } from './owners';
import { OWNER_WORD as RP_OWNER_WORD, ownerOf } from '../../data/applications';

export type ExportGroup = 'Application' | 'Student' | 'Course and university' | 'Fees and dates' | 'Partners and people';
export const EXPORT_GROUPS: ExportGroup[] = ['Application', 'Student', 'Course and university', 'Fees and dates', 'Partners and people'];
export type ExportColumn = { key: string; label: string; group: ExportGroup; get: (a: Application, x: ColCtx) => string };

const iso = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const num = (v: number | null | undefined) => (v == null ? '' : v.toLocaleString('en-GB'));

/** The list's own columns, in its order: these start ticked. */
export const LIST_COLUMNS: ExportColumn[] = [
  { key: 'id', label: 'Application', group: 'Application', get: (a) => a.id },
  { key: 'created', label: 'Started', group: 'Application', get: (a) => iso(a.created) },
  { key: 'student', label: 'Student', group: 'Student', get: (a, x) => (x.student(a) ? fullName(x.student(a)!) : '') },
  { key: 'course', label: 'Course', group: 'Course and university', get: (a) => courseOf(a).name },
  { key: 'uni', label: 'University', group: 'Course and university', get: (a) => courseOf(a).uni.name },
  { key: 'intakeL', label: 'Intake', group: 'Application', get: (a) => a.intake },
  { key: 'dest', label: 'Destination', group: 'Course and university', get: (a) => destOf(a) },
  { key: 'counsellorL', label: 'Counsellor', group: 'Partners and people', get: (a, x) => x.counsellor(a) },
  { key: 'stageL', label: 'Stage', group: 'Application', get: (a) => STAGES[stageOf(a)] },
  { key: 'who', label: 'Who has it', group: 'Application', get: (a) => OWNER_WORD_NEUTRAL[ownerOf(a)] },
  { key: 'statusL', label: 'Status', group: 'Application', get: (a) => statusText(a) },
];

/** More columns' own groups. */
const GROUP_OF: Record<string, ExportGroup> = {
  gsp: 'Student', name: 'Student', dob: 'Student', nationality: 'Student', current: 'Student',
  insid: 'Course and university', ins: 'Course and university', partner: 'Course and university', priority: 'Course and university', country: 'Course and university', campus: 'Course and university', sector: 'Course and university', level: 'Course and university',
  pref: 'Application', stage: 'Application', status: 'Application', intake: 'Application',
  done: 'Fees and dates', stype: 'Fees and dates', fee: 'Fees and dates', cur: 'Fees and dates',
  rp: 'Partners and people', rpid: 'Partners and people', rpbdm: 'Partners and people', counsellor: 'Partners and people', alloc: 'Partners and people', appbdm: 'Partners and people',
};
// the list already has Stage, Status, Intake, Counsellor, the student's and the university's names: More columns' copies stay out
const SAME_AS_LIST = new Set(['stage', 'status', 'intake', 'counsellor', 'name', 'ins']);

/** The fee details Admissions enters on the application (Key details). */
const FEE_COLUMNS: ExportColumn[] = [
  { key: 'tuitionE', label: 'Tuition fee (entered)', group: 'Fees and dates', get: (a) => num(a.fees?.tuition) },
  { key: 'scholarship', label: 'Scholarship', group: 'Fees and dates', get: (a) => num(a.fees?.scholarship) },
  { key: 'material', label: 'Material fee', group: 'Fees and dates', get: (a) => num(a.fees?.material) },
  { key: 'start', label: 'Course start date', group: 'Fees and dates', get: (a) => a.fees?.start ?? '' },
  { key: 'census', label: 'Census dates', group: 'Fees and dates', get: (a) => (a.fees?.census ?? []).filter(Boolean).join('; ') },
  { key: 'uniref', label: 'University reference', group: 'Application', get: (a) => a.uniRef ?? '' },
  // Jovial, 3 Dec: Key details' Acceptance ID
  { key: 'acceptid', label: 'Acceptance ID', group: 'Application', get: (a) => a.acceptanceId ?? '' },
];

export const EXPORT_COLUMNS: ExportColumn[] = [
  ...LIST_COLUMNS,
  ...APP_COLUMNS.filter((c) => !SAME_AS_LIST.has(c.key)).map((c) => ({ ...c, group: GROUP_OF[c.key] ?? 'Application' })),
  ...FEE_COLUMNS,
];

/**
 * What an RP's CSV leaves out (Jovial, 3 Dec: the column picker in RP Admin's list too): what only GSP sees, as on
 * the application page: Contract details (the fees and scholarship entered, the student type), who has it at GSP,
 * the BDMs, the IP and its priority. The course start date, census date and the IDs stay, as the RP's Key details show them.
 */
const GSP_ONLY = new Set(['partner', 'priority', 'stype', 'fee', 'cur', 'rpbdm', 'alloc', 'appbdm', 'tuitionE', 'scholarship', 'material']);
// who has it, in the RP's own words ("Pending on you" is the RP's turn there)
export const RP_EXPORT_COLUMNS: ExportColumn[] = EXPORT_COLUMNS.filter((c) => !GSP_ONLY.has(c.key)).map((c) => (c.key === 'who' ? { ...c, get: (a: Application) => RP_OWNER_WORD[ownerOf(a)] } : c));
