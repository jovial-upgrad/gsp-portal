/**
 * A recruitment partner's onboarding documents, as both sides name them (Deepesh, Demo 1, 30 Nov; Jovial, 3 Dec).
 * One list of states and their words, read by the RP's own portal (Home, Profile › Documents, Business documents),
 * RP Ops' record (and every GSP role that opens it), GSP · Institution's view of the partner and the Master Partner
 * portal. Each side keeps its own keys (the RP's slot statuses, GSP's `RpDoc` states); both map onto these.
 *
 * - **Pending review** (was "Under review", "Verifying", "To verify", "With BAP"): with GSP. Shown next to the document's name.
 * - **Verified**: GSP checked it. GSP can still send it back until the partner agreement is signed (undo verify).
 * - **Rejected** (was "Not verified", "Sent back"): GSP sent it back with what's wrong; the RP uploads a new one.
 * - **Missing**: nothing uploaded yet.
 *
 * Replacing a document keeps the older file in the document's **history** (who uploaded it, when, the state it had
 * and GSP's reason), view only, on both sides.
 */

export type RpDocState = 'review' | 'verified' | 'rejected' | 'missing';
export type RpDocTone = 'gsp' | 'ok' | 'bad' | 'grey';

export const RP_DOC_STATE: Record<RpDocState, { label: string; tone: RpDocTone }> = {
  // 14 Dec (tech's Statuses sheet): Pending review, Verified, Re-upload requested, Yet to Upload
  review: { label: 'Pending review', tone: 'gsp' },
  verified: { label: 'Verified', tone: 'ok' },
  rejected: { label: 'Re-upload requested', tone: 'bad' },
  missing: { label: 'Yet to Upload', tone: 'grey' },
};
export const rpDocLabel = (s: RpDocState) => RP_DOC_STATE[s].label;

/** The RP portal's slot statuses (src/screens/signup/docs.ts) as one of these; a slot not yet sent has none. */
export const fromSlot = (status: string): RpDocState | null =>
  status === 'checking' ? 'review' : status === 'accepted' ? 'verified' : status === 'sent-back' ? 'rejected' : status === 'empty' ? 'missing' : null;
/** GSP's record of a partner's document (`RpDoc['state']`, src/institution/data/records.ts) as one of these. */
export const fromRecord = (state: string): RpDocState =>
  state === 'Verified' ? 'verified' : state === 'Sent back' ? 'rejected' : state === 'Missing' ? 'missing' : 'review';

/** One older file of a document, kept when it was replaced: who uploaded it and when, and what GSP decided. */
export type DocVersion = {
  file: string;
  size?: number;
  by: string;
  at: number;
  state: RpDocState;
  reason?: string;
  /** Who decided, and when (GSP's side names the person; the RP sees "GSP"). */
  decidedBy?: string;
  decidedAt?: number;
};

/**
 * Undo verify is Send back (Demo 1): a document under review can be sent back, and so can a verified one, but only
 * until the partner agreement is signed. After that, Send back isn't offered on verified documents.
 */
export const canSendBack = (state: RpDocState, agreementSigned: boolean) => state === 'review' || (state === 'verified' && !agreementSigned);

/** The Send back pop-up's words (Demo 1): what it does, and the question it asks (an answer is required). */
export const SEND_BACK = {
  action: 'Send back',
  confirm: 'Reject and send back',
  explain: 'Rejects this document and sends it to the RP to fix.',
  question: 'What’s wrong, and what should the RP fix?',
  required: 'Say what’s wrong and what the RP should fix: the RP sees this.',
  /** Said for a verified document: sending it back undoes the verification. */
  undo: 'It was verified: sending it back undoes that.',
};

/**
 * A log line about a document names its type, never its file, so send-backs can be counted by type (Demo 1). The
 * entry carries the type and the action too, for counting.
 */
export type DocAction = 'verified' | 'sent-back' | 'uploaded';
export const DOC_ACTION_TEXT: Record<DocAction, string> = { verified: 'verified', 'sent-back': 'sent back', uploaded: 'new file uploaded' };
export const docLogLine = (docType: string, action: DocAction, by: string, reason?: string) => `${docType} ${DOC_ACTION_TEXT[action]} by ${by}${reason ? `: ${reason}` : ''}`;

/** Send-backs counted by document type, from log entries that carry one. */
export function sendBacksByType(log: { doc?: string; action?: DocAction }[]): Record<string, number> {
  const out: Record<string, number> = {};
  log.forEach((e) => {
    if (e.action === 'sent-back' && e.doc) out[e.doc] = (out[e.doc] ?? 0) + 1;
  });
  return out;
}

/** "Business registration certificate and PAN card", "A, B and C". */
export const listOf = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
