/**
 * A course's academic and English requirements as the course dialog's Eligibility and documents tab shows them (Jovial,
 * 3 Dec, from Nesil's 20 Nov design): read from the course record GSP · Institution keeps (Course › Academic: the
 * academic entry and the rules for particular countries; Course › English: a rule per test), never worked out in the
 * dialog. Roles whose Course search reads GSP's sample catalogue (RP Admin, GSP · Admissions) read the same records
 * as they're seeded (`seedEntry`, `seedEnglish`).
 */
import type { Course } from './courses';
import { TEST_MIN, qualsText, seedEnglish, seedEntry, type AcademicEntry, type AcademicRule, type EnglishRule, type Scale } from '../institution/data/catalogue';

type WithRecord = Course & { entry?: AcademicEntry; academicRules?: AcademicRule[]; englishRules?: EnglishRule[] };

/** One row of the academic table: who it's for, the qualification and board, the grading scale, the minimum and notes. */
export type AcademicRow = { key: string; countries: string[]; qual: string; board: string; scale: string; min: string; notes?: string };
/** One English card: the test, the overall score, the least in each part, who it's for, and the rule's note. */
export type EnglishCard = { key: string; test: string; overall: string; least: string; countries: string[]; notes?: string };

const minText = (min: number, scale: Scale | '') => (scale === 'Percentage' ? `${min}%` : scale === 'GPA 4' ? `${min} out of 4` : scale === 'GPA 10' ? `${min} out of 10` : String(min));
const backlogText = (b: string) => (b === '' ? undefined : b === '0' ? 'No backlogs.' : `Up to ${b} backlogs, cleared before the course starts.`);
const score = (test: string, n: number) => (/IELTS/.test(test) ? n.toFixed(1) : String(n));

/** The record's own fields, or the seeded ones for a course read from GSP's sample catalogue. */
function recordOf(c: Course) {
  const r = c as WithRecord;
  return { entry: r.entry ?? seedEntry(c), rules: r.academicRules ?? [], english: r.englishRules ?? seedEnglish(c) };
}

/**
 * The academic rows for students from one country: the course's own rules for that country (or for every country) and,
 * when none of them is for that country alone, the academic entry, which applies to everyone else.
 */
export function academicFor(c: Course, country: string): AcademicRow[] {
  const { entry, rules } = recordOf(c);
  const own = rules.filter((r) => r.countries.includes(country));
  const every = rules.filter((r) => !r.countries.length);
  const rows: AcademicRow[] = [...own, ...every].map((r) => ({ key: r.id, countries: r.countries, qual: qualsText(r.quals), board: r.board || 'Any board', scale: r.scale, min: minText(r.min, r.scale), notes: [r.note, backlogText(r.backlogs)].filter(Boolean).join(' ') || undefined }));
  if (!own.length && entry.edu && entry.min > 0) rows.unshift({ key: 'entry', countries: [], qual: entry.edu, board: 'Any board', scale: entry.scale || 'Percentage', min: minText(entry.min, entry.scale), notes: backlogText(entry.backlogs) });
  return rows;
}

/** The English cards for students from one country: its own rule for a test where there is one, else the rule for every country. */
export function englishFor(c: Course, country: string): EnglishCard[] {
  const { english } = recordOf(c);
  const tests = [...new Set(english.map((r) => r.test))];
  return tests.flatMap((test) => {
    const r = english.find((x) => x.test === test && x.countries.includes(country)) ?? english.find((x) => x.test === test && !x.countries.length);
    return r && r.overall > 0 ? [{ key: r.id, test, overall: score(test, r.overall), least: r.min > 0 ? `${TEST_MIN[test]} ${score(test, r.min)}` : '', countries: r.countries, notes: r.note || undefined }] : [];
  });
}
