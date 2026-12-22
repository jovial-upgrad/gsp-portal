/**
 * GSP · Admin's configuration as one shared store (3 Dec, dashboard access): it stands in for the product's settings
 * service, so a change Admin saves reaches every role at once (the dashboards read their access, people, queues and
 * regions from it). Admin's pages change it through `ConfigPage`'s `change`, which logs each change.
 */
import { useSyncExternalStore } from 'react';
import {
  sampleBdm,
  sampleEmails,
  sampleQueues,
  sampleUsers,
  sampleDocRules,
  sampleLists,
  sampleLiving,
  sampleLog,
  samplePerms,
  sampleFx,
  sampleGrades,
  sampleEnglish,
  sampleRegions,
  sampleTags,
  sampleLevels,
  sampleAreas,
  sampleRpDocs,
  sampleRules,
  currentRequestDocs,
  sampleCloseReasons,
  sampleRpDormantMonths,
  REGION_BDM,
  type BdmRow,
  type CloseReasons,
  type DocRule,
  type EmailGroup,
  type Living,
  type LogEntry,
  type Perms,
  type Queue,
  type FxWeek,
  type GradeSystem,
  type EnglishRow,
  type ProgramLevel,
  type Region,
  type StudyArea,
  type Tag,
  type RouteRule,
  type RpDocRule,
  type User,
} from './config';
import { runRules, sampleRecords, waitsFor, type Wait, type WorkTask } from './mywork';
import { sampleCalendars, sampleRules as sampleTaskRules, type Calendar, type TaskRule } from './work';
import { sampleNationalities, type NationalityRow } from './nationalities';
import { TAGS } from '../../institution/data/catalogue';
import { REJECT_REASONS } from '../../institution/applications/review';
import { GSP_USER } from '../user';
import { setCourseTagSource } from '../../data/courseTags';
import { setProgramLevelSource } from '../../data/programLevels';
import { sampleQualifications, setQualificationSource, type Qualification } from '../../data/qualifications';
import { setDormantMonthsSource } from '../../data/rpStanding';
import { sampleSystemEmails, setSystemEmailSource, type SystemEmail } from '../../data/systemEmails';
import { sampleDashAccess, type DashAccess } from '../../insights/access';

/** Everything GSP Admin configures, kept in one shared store; each change is logged. */
export type Cfg = {
  users: User[];
  regions: Region[];
  /** Which sales region each student nationality goes to (Sales Regions › Nationality Map, 4 Nov). */
  nationalities: NationalityRow[];
  perms: Perms;
  queues: Queue[];
  /** Work (9 Nov): the working calendars every SLA counts on, and the task rules that make every task (each says
   *  where its task goes and its SLA). */
  calendars: Calendar[];
  taskRules: TaskRule[];
  /** My Work: the open tasks the task rules made from the records, and the records waiting on others. */
  tasks: WorkTask[];
  waits: Wait[];
  emails: EmailGroup[];
  /** Q-C9 (Jovial, 21 Dec): the emails the portal sends on its own (N3 first), each on or off, with its limit. */
  systemEmails: SystemEmail[];
  bdm: BdmRow[];
  /** Weekly exchange rates, this week first. */
  fx: FxWeek[];
  living: Living[];
  tags: Tag[];
  levels: ProgramLevel[];
  /** Jovial, 22 Dec: one list of qualifications for the student record and the course data, each in an education group. */
  qualifications: Qualification[];
  areas: StudyArea[];
  rules: RouteRule[];
  lists: Record<string, string[]>;
  regionBdm: Record<string, string>;
  docRules: DocRule[];
  /** Why GSP sends a document back (Nesil, 3 Nov). */
  reasons: string[];
  /** What GSP asks a recruitment partner for (Nesil, 4 Nov). */
  categories: string[];
  grades: GradeSystem[];
  english: EnglishRow[];
  rpDocs: RpDocRule[];
  /** Why an application closed, per way of closing (Jovial, 18 Nov). */
  closeReasons: CloseReasons[];
  /** Ali, 2 Dec: which destinations refund the deposit after a visa refusal (Deposit refund pending is offered there only). */
  /** Who sees which dashboard, by role and by person (Jovial, 3 Dec). */
  dashAccess: DashAccess;
  /** Jovial, 8 Dec: an RP with a signed agreement goes dormant after this many months with no application. */
  rpDormantMonths: number;
  log: LogEntry[];
};
export const sampleCfg = (): Cfg => {
  const users = sampleUsers();
  const queues = sampleQueues(users);
  const regions = sampleRegions(queues);
  const taskRules = sampleTaskRules();
  const calendars = sampleCalendars(regions.map((r) => r.name));
  return {
    users,
    regions,
    nationalities: sampleNationalities(regions),
    perms: samplePerms(),
    queues,
    calendars,
    taskRules,
    tasks: runRules(taskRules, sampleRecords(GSP_USER), queues, regions, users, calendars),
    waits: waitsFor(),
    emails: sampleEmails(users),
    systemEmails: sampleSystemEmails(),
    bdm: sampleBdm(),
    fx: sampleFx(),
    living: sampleLiving(),
    tags: sampleTags(TAGS),
    levels: sampleLevels(),
    qualifications: sampleQualifications(),
    areas: sampleAreas(),
    rules: sampleRules(),
    lists: sampleLists(),
    regionBdm: { ...REGION_BDM },
    docRules: sampleDocRules(),
    reasons: [...REJECT_REASONS],
    categories: [...currentRequestDocs()],
    grades: sampleGrades(),
    english: sampleEnglish(),
    rpDocs: sampleRpDocs(),
    closeReasons: sampleCloseReasons(),
    dashAccess: sampleDashAccess(),
    rpDormantMonths: sampleRpDormantMonths(),
    log: sampleLog(),
  };
};


let cfg: Cfg | null = null;
const subs = new Set<() => void>();
/** The configuration as it stands (seeded the first time it's read). */
export const cfgState = (): Cfg => (cfg ??= sampleCfg());
/** The configuration once it's been built, else null: for readers that run while it's being built (Finance's lines, read by My work's task rules). */
export const cfgIfBuilt = (): Cfg | null => cfg;
export function setCfg(fn: (c: Cfg) => Cfg) {
  const next = fn(cfgState());
  if (next === cfg) return;
  cfg = next;
  subs.forEach((f) => f());
}
/**
 * A CSV export, for Admin › Logs (Jovial, 21 Dec: every export is logged, the Institution partners list's too). The
 * user's email, role and region come from Admin's Users, by name.
 */
export function logCsvExport(d: { who: string; area: string; text: string; records: number; filters: string }) {
  setCfg((c) => {
    const u = c.users.find((x) => x.name === d.who);
    const entry = { id: `dl-${Date.now()}-${c.log.length}`, at: Date.now(), kind: 'download' as const, format: 'CSV', email: u?.email, role: u?.role, region: u?.regions.join(', '), ...d };
    return { ...c, log: [entry, ...c.log] };
  });
}
/** Back to the seeded configuration (tests). */
export const resetCfg = () => setCfg(() => sampleCfg());
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
// the dormant rule reads Admin's setting (never seeding the store from inside it: the store's own seed reads RPs)
setDormantMonthsSource(() => cfg?.rpDormantMonths);
// the portals read the emails GSP sends (N3) through data/systemEmails.ts (the seeded setting until Admin's store is built)
setSystemEmailSource(() => cfg?.systemEmails ?? sampleSystemEmails());
// Course search reads Admin's Course tags in use through data/courseTags.ts
setCourseTagSource(() => cfgState().tags.filter((t) => t.on).map((t) => t.name));
// Add an application's Program Level reads Admin's program levels in use through data/programLevels.ts (21 Dec)
setProgramLevelSource(() => cfgState().levels.filter((l) => l.on).map((l) => l.name));
// the student cards and the course data read Admin's Qualifications through data/qualifications.ts (22 Dec; the seeded setting until Admin's store is built)
setQualificationSource(() => cfg?.qualifications ?? sampleQualifications());
/** The configuration, for any role's page: it redraws when Admin saves a change. */
export const useCfg = (): [Cfg, (fn: (c: Cfg) => Cfg) => void] => [useSyncExternalStore(subscribe, cfgState, cfgState), setCfg];
