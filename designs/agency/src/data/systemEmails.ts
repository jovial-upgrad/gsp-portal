import { courseOf, gspContact, type Application } from './applications';

/**
 * The emails GSP's portal sends on its own (Q-C9, Jovial 21 Dec): GSP · Admin › Emails › Emails GSP Sends lists them,
 * and each can be switched off there. admin/data/cfg.ts keeps them (`cfg.systemEmails`) and registers itself here when
 * it loads, so the portals read the setting without loading Admin's whole configuration; before it loads they read
 * the seeded setting.
 */
export type SystemEmail = {
  /** The PRD's code for it (System emails and notifications). */
  code: string;
  name: string;
  /** Who gets it. */
  to: string;
  /** What sends it. */
  when: string;
  on: boolean;
  /** At most one in this many hours for the same application (0: no limit). */
  everyHours: number;
};

export const sampleSystemEmails = (): SystemEmail[] => [
  {
    code: 'N3',
    name: 'The RP wrote in the chat',
    to: 'The application’s Admissions officer',
    when: 'The RP (or its Master Partner) sends a message in an application’s chat',
    on: true,
    everyHours: 1,
  },
  // Jovial, 21 Dec (R750): a Master Partner hears of its own commission lines as an RP does, by bell and by email to its
  // Commissions email (an RP's go to its RP Admin and its Commissions email, R577)
  ...([
    ['N16', 'Invoice requested', 'GSP asks the Master Partner to invoice its lines (the university paid GSP)'],
    ['N18', 'Paid', 'Finance marks the Master Partner’s lines paid'],
    ['N19', 'Invoice sent back', 'Finance sends back the Master Partner’s invoice, with the reason'],
    ['N20', 'Invoice approved', 'Finance approves the Master Partner’s invoice'],
    ['N26', 'Commission to recover', 'A university takes back commission on one of its RPs’ students, set against its next payment'],
    ['N27', 'Debit note', 'GSP sends a debit note for a recovery with nothing to set it against'],
  ] as const).map(([code, name, when]): SystemEmail => ({ code: `${code}-MP`, name: `${name} (Master Partner)`, to: 'The Master Partner’s Commissions email', when, on: true, everyHours: 0 })),
];

let source: () => SystemEmail[] = sampleSystemEmails;
export const setSystemEmailSource = (fn: () => SystemEmail[]) => {
  source = fn;
};
/** One of the emails GSP sends, as Admin has it set. */
export const systemEmail = (code: string): SystemEmail | undefined => source().find((e) => e.code === code);

const N3_LINE = / wrote about /;
/** Who an application's officer is: the person it's allocated to, else its destination's GSP admissions contact. */
export const officerOf = (a: Application) => a.officer ?? gspContact(courseOf(a).uni.country).name;

/**
 * N3 (Q-C9): the RP's message in the chat emails the application's officer, at most once an hour per application (as
 * Admin sets it), and leaves the line in Logs that says so. Unchanged when Admin has switched it off or it was sent
 * within the hour. `at`: when the message was sent.
 */
export function withN3(a: Application, c: { agency: string; student: string; at: number }): Application {
  const e = systemEmail('N3');
  if (!e?.on) return a;
  const last = a.history.reduce((m, x) => (x.who === 'system' && x.text.startsWith('Emailed ') && N3_LINE.test(x.text) ? Math.max(m, x.at) : m), 0);
  if (e.everyHours && last && c.at - last < e.everyHours * 3_600_000) return a;
  return { ...a, history: [...a.history, { at: c.at, who: 'system', text: `Emailed ${officerOf(a)}: ${c.agency} wrote about ${c.student}` }] };
}
