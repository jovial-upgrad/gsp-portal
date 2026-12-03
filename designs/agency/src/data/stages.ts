/**
 * The application journey's stages (GLOBAL stage names, Nippun's proposal of 2 Dec and Ali's reply; Jovial: "build it").
 * One list for every role: the applications' statuses (data/applications.ts), Admin's document rules, the dashboards.
 * Kept apart from applications.ts so Admin's settings can read it without loading the applications.
 */
export const STAGES = [
  'Application initiated',
  'Quality check',
  'Submitted to university',
  'Offer received',
  'Verification',
  'Deposit',
  'Confirmation letter',
  'Visa',
  'Enrolment',
] as const;
export type StageName = (typeof STAGES)[number];

/** What each stage means, in a line (the progress bar's hover and screen-reader text). */
const HINTS: Record<StageName, string> = {
  'Application initiated': 'You add the application and its documents',
  'Quality check': 'GSP checks the documents before submitting',
  'Submitted to university': 'GSP submits to the university, which decides',
  'Offer received': 'The offer, its conditions and any pre-deposit interview',
  Verification: 'The finance and background check, and the Genuine Student conditions',
  Deposit: 'Financial documents, any post-deposit interview and the unconditional offer',
  'Confirmation letter': 'The tuition or deposit, then the university’s confirmation letter',
  Visa: 'The visa',
  Enrolment: 'Enrolment',
};
/** The hints in stage order. */
export const STAGE_HINT: string[] = STAGES.map((s) => HINTS[s]);
