/**
 * Qualifications (Jovial, 22 Dec): one Admin list, used by the student record and by the course data. Admin › Course
 * Configuration › Program Level Configuration › Qualifications keeps it; admin/data/cfg.ts registers itself here when it
 * loads. Each qualification belongs to one of the four education groups the student's academic cards are (Postgraduate,
 * Undergraduate, Grade 12, Grade 10): a card offers the qualifications of its group. A course's minimum education and
 * its academic rules for particular countries pick from the same list. A module of its own, with no imports from the
 * stores, like data/programLevels.ts.
 */
export type QualGroup = 'pg' | 'ug' | 'g12' | 'g10';
/** `was`: its earlier names, so a record saved under an old name still reads as it. */
export type Qualification = { name: string; group: QualGroup; on: boolean; was?: string[] };

/** The list as Admin starts it (seeded setting), lowest first. `was` maps the sub-types the student cards had before 22 Dec. */
export const sampleQualifications = (): Qualification[] => [
  { name: 'Grade 10', group: 'g10', on: true, was: ['Grade 10 (secondary)', 'O levels', 'IGCSE'] },
  { name: 'Grade 12', group: 'g12', on: true, was: ['Grade 12 (higher secondary)', 'A levels', 'IB Diploma', 'Diploma after Grade 10'] },
  { name: 'Diploma', group: 'ug', on: true },
  { name: 'Advanced diploma', group: 'ug', on: true },
  { name: 'Bachelor (3 years)', group: 'ug', on: true },
  { name: 'Bachelor (4 years)', group: 'ug', on: true, was: ['Bachelor’s degree'] },
  { name: 'Postgraduate diploma', group: 'pg', on: true },
  { name: 'Master’s degree', group: 'pg', on: true },
  { name: 'PhD', group: 'pg', on: true },
];

let source: () => Qualification[] = sampleQualifications;
export const setQualificationSource = (fn: () => Qualification[]) => {
  source = fn;
};
/** Admin's whole list, in Admin's order (those not in use too). */
export const qualificationRows = (): Qualification[] => source();
/** Admin's qualifications in use, in Admin's order. */
export const qualificationList = (): string[] => source().filter((q) => q.on).map((q) => q.name);
/** The qualifications in use in one group (a student card's options); the value already on the record stays offered. */
export const qualificationsIn = (group: QualGroup, current = ''): string[] => {
  const names = source().filter((q) => q.on && q.group === group).map((q) => q.name);
  const now = current ? qualificationName(current) : '';
  return now && !names.includes(now) ? [...names, now] : names;
};
/** A qualification's current name: a record saved under an earlier name reads as the one that replaced it. */
export const qualificationName = (name: string): string => source().find((q) => q.name === name || q.was?.includes(name))?.name ?? name;
/** Every qualification in use, for a course's minimum education and its rules; the values already on the record stay offered. */
export const qualificationOptions = (...current: string[]): string[] => {
  const names = qualificationList();
  return [...names, ...current.filter((c) => c && !names.includes(c))];
};
