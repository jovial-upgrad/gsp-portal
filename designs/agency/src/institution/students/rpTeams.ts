/**
 * Whose a student is, for GSP's Students list (Jovial, 21 Dec): each student's recruitment partner and the counsellor
 * from that partner's own team (RP Ops' records: its RP Admin first, then the people it added). The prototype's own
 * agency (no `rp` on the student) keeps its team as the RP portal has it, with its RP Admin from its record.
 */
import { teamFor, type Member, type Student } from '../../data/students';
import { sampleOps } from '../../rpops/records/data';
import { HOME_RP, HOME_RP_ID, rpOf } from '../rps';

let made: Map<string, Member[]> | null = null;
const teams = () => {
  if (made) return made;
  made = new Map(sampleOps().map((r) => [r.name, r.team.map((m): Member => ({ id: m.id, name: m.name, role: m.role, email: m.email, dial: m.dial, phone: m.phone, branch: m.branch, invited: m.invited, sent: m.sent }))]));
  return made;
};
const homeAdmin = () => sampleOps().find((r) => r.id === HOME_RP_ID)?.contact.name ?? '';

/** The team a student's counsellor comes from: their recruitment partner's. */
export const rpTeamOf = (s: Pick<Student, 'rp'>): Member[] => (s.rp && s.rp !== HOME_RP ? teams().get(s.rp) ?? [] : teamFor(homeAdmin()));
/** The student's counsellor by name, from their recruitment partner's team. */
export const counsellorNameOf = (s: Pick<Student, 'rp' | 'counsellor'>) => rpTeamOf(s).find((m) => m.id === s.counsellor)?.name ?? '';
/** Every recruitment partner that has a student in the list, A to Z: the options of the Recruitment partner filter. */
export const rpsIn = (list: Pick<Student, 'rp'>[]) => [...new Set(list.map((s) => rpOf(s as Student)))].filter(Boolean).sort((a, b) => a.localeCompare(b));
export { rpOf };
