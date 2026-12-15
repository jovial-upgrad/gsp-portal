/**
 * The dashboards' records are the portal's own (Jovial, 4 Dec, R431; reverses 18 Nov's reporting set of their own): the
 * applications and students the role's pages hold, the recruitment partners on RP Ops' records, Admin's people, queues
 * and sales regions, and the course catalogue. This only reshapes them into what the metrics read (`Reporting`): no
 * record is made here, and nothing is counted. A status change on an application shows on the dashboards at once.
 */
import { courseOf, destOf, movesOf, type Application } from '../data/applications';
import { fullName, teamFor, type Student } from '../data/students';
import { allocationOf, tasksFor } from '../admin/data/mywork';
import { regionOf, type OpsRp } from '../rpops/records/data';
import { HOME_RP } from '../institution/rps';
import { appBdmOf } from '../institution/applications/columns';
import type { Queue, Region, User } from '../admin/data/config';
import type { RepApp, RepRp, RepStudent, Reporting } from './data';
import { intakeKey } from './targets';

/** The sales region a country belongs to, from Admin's regions (their countries), else the RP records' own rule. */
const regionFor = (regions: Region[], country: string) => regions.find((r) => r.countries.includes(country))?.name ?? regionOf(country);

/**
 * The reporting records from the portal's: `rps` are RP Ops' recruitment partners (as the commission engine reads them),
 * `apps` and `students` the role's own. An application's RP is the one it names, else the prototype's own agency.
 */
export function fromPortal(p: { apps: Application[]; students: Student[]; rps: OpsRp[]; users: User[]; queues: Queue[]; regions: Region[]; me?: string }): Reporting {
  const team = teamFor(p.me ?? '');
  const rps: RepRp[] = p.rps.map((r) => ({
    id: r.id,
    name: r.name,
    country: r.country,
    state: r.state ?? '',
    city: r.city,
    region: regionFor(p.regions, r.country),
    // its BDM at GSP (Recruitment assignment, changed by RP Ops)
    bdm: r.recruitment || r.bdm || '',
    mp: r.mp,
    counsellors: r.team.filter((m) => !m.invited).map((m) => m.name),
    status: r.status,
  }));
  const rpByName = new Map(p.rps.map((r) => [r.name, r]));
  const studentOf = new Map(p.students.map((s) => [s.id, s]));
  const students: RepStudent[] = p.students.map((s) => ({ id: s.id, name: fullName(s), nationality: s.nationality }));
  // who each application is allocated to at GSP: the work rules' own answer (My work's)
  const tasks = tasksFor(p.apps);
  const apps: RepApp[] = p.apps.flatMap((a) => {
    const c = courseOf(a);
    const rp = rpByName.get(a.rp ?? HOME_RP);
    if (!c || !rp) return [];
    const s = studentOf.get(a.studentId);
    // the RP's counsellor on it: the student's counsellor on the RP's team (by id, or the agency's own team for its samples)
    const cId = s?.counsellor ?? '';
    const counsellor = rp.team.find((m) => m.id === cId)?.name ?? team.find((m) => m.id === cId)?.name ?? '';
    const moves = movesOf(a);
    return [
      {
        id: a.id,
        student: a.studentId,
        rp: rp.id,
        country: rp.country,
        region: regionFor(p.regions, rp.country),
        // the application BDM, by the portal's own rule (kept on it, onshore, the counsellor's branch, the RP's)
        bdm: appBdmOf(a, { counsellor, country: s?.country }),
        // Jovial, 7 Dec: a priority application = the university lists the student's current country (where they live now) as a priority country
        priority: !!s?.country && !!c.uni.priorityFor?.includes(s.country),
        officer: allocationOf(a, p.apps, tasks)?.to || a.officer || '',
        counsellor,
        course: c.id,
        uni: c.uni.id,
        dest: destOf(a),
        intake: intakeKey(a.intake),
        created: a.created,
        moves,
        end: a.end ? { kind: a.end.kind, at: a.end.at, reason: a.end.reason } : undefined,
        docs: a.files.length,
        docsPending: a.needs.length,
        deferredFrom: a.deferredFrom,
        deferredTo: a.deferredTo,
      },
    ];
  });
  return { rps, students, apps: apps.sort((x, y) => y.created - x.created), users: p.users, queues: p.queues, regions: p.regions };
}
