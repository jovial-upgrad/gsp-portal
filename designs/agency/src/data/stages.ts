/**
 * The application journey's stages (GLOBAL stage names, Nippun's proposal of 2 Dec and Ali's reply; Jovial: "build it").
 * Jovial, 21 Dec: names as the Stage - Status sheet's final tab (Application Stages (Final)), its capitals too.
 * One list for every role: the applications' statuses (data/applications.ts), Admin's document rules, the dashboards.
 * Kept apart from applications.ts so Admin's settings can read it without loading the applications.
 */
export const STAGES = [
  'New App Initiated',
  'Quality Check',
  'Submitted to University',
  'Offer Received',
  'Verification',
  'Deposit',
  'Confirmation Letter',
  'Visa',
  'Enrolment',
] as const;
export type StageName = (typeof STAGES)[number];

/** What each stage means, in a line (the progress bar's hover and screen-reader text). */
const HINTS: Record<StageName, string> = {
  'New App Initiated': 'You add the application and its documents',
  'Quality Check': 'GSP checks the documents before submitting',
  'Submitted to University': 'GSP submits to the university, which decides',
  'Offer Received': 'The offer, its conditions and any pre-deposit interview',
  Verification: 'The finance and background check, and the Genuine Student conditions',
  Deposit: 'Financial documents, any post-deposit interview and the unconditional offer',
  'Confirmation Letter': 'The tuition or deposit, then the university’s confirmation letter',
  Visa: 'The visa',
  Enrolment: 'Enrolment',
};
/** The hints in stage order. */
export const STAGE_HINT: string[] = STAGES.map((s) => HINTS[s]);
