import type { ReactNode } from 'react';
import { FeesFrame, KeyEditRow } from '../../finance/commission/AppFees';
import { intakeCensus, intakeStartDate } from '../../finance/commission/store';
import { dayText } from '../../finance/commission/model';
import { money } from '../../data/courses';
import { courseOf, type Application, type KeyTab, type Offer } from '../../data/applications';
import type { Member, Student } from '../../data/students';
import { ctxRps } from '../../finance/commission/store';
import { HOME_RP } from '../rps';
import type { Level } from '../../admin/data/config';
import { campusLabel, duration } from '../courses/parts';
import { KeyRow, OfferRows, branchOf, keyDay as day } from '../../screens/applications/KeyDetails';

/**
 * Key details' three panels on GSP's application pages (Jovial, 3 Dec, from Nesil's 23 Nov work):
 * - **Course details**: Application, Application start date, Intake (with Defer), Program level, Study area, Duration,
 *   Campus, the course's scholarship, Course start date and Census date (study period 1's), the two dates edited in place.
 * - **Additional details**: Acceptance ID and Institution ID (the university's reference) edited in place, the offer's
 *   facts, Counsellor and branch, the RP, Allocated to (R201) and the Application BDM (R182).
 * - **Contract details** (GSP only): everything the IP contract, the commission engine and the fee gate (R138) read:
 *   the fees, scholarship, study periods and their trigger dates, student type, credit points, units, leave, campus, base commission.
 * Course start date and Census date are the same values as Contract details' (one record, `fees`), so either place edits them.
 */
export function gspKeyPanels({
  a,
  me,
  update,
  log,
  say,
  onRef,
  intake,
  offer,
  counsellor,
  student,
  agency,
  people,
  showOffer = true,
  showCounsellor: _showCounsellor = true,
  baseCommission,
  contract = 'E',
}: {
  a: Application;
  me: string;
  update: (fn: (a: Application) => Application) => void;
  log: (text: string) => void;
  say: (m: string) => void;
  /** Sets the university's reference, as the Submission tab does (one log line). */
  onRef: (ref: string, was?: string) => void;
  /** The Intake row's value (with Defer where it's offered). */
  intake: ReactNode;
  offer?: Offer;
  counsellor?: Member;
  /** The student, for the RP's branch and counsellor on the RP's own record (Jovial, 14 Dec). */
  student?: Student;
  agency: string;
  /** Allocated to and the Application BDM. */
  people: ReactNode;
  showOffer?: boolean;
  showCounsellor?: boolean;
  /** The base commission's words, or nothing where the role sees no commission. */
  baseCommission?: string;
  /** Jovial, 17 Dec (V26): the role's Permission Roles level on Commission Key details; No Access leaves Contract details out. */
  contract?: Level;
}): Partial<Record<KeyTab, ReactNode>> {
  const c = courseOf(a);
  // Jovial, 14 Dec: the RP's branch and counsellor, from the RP's own record (RP Ops'): the student's counsellor on its
  // team, and the branch the student is with (a Master Partner picks it) or that counsellor's branch
  const rpRec = ctxRps().find((r) => r.name === (a.rp ?? HOME_RP));
  const member = (student && rpRec?.team.find((m) => m.id === student.counsellor)) || counsellor;
  const branchId = student?.branch ?? member?.branch;
  const branch = (branchId && rpRec?.branches.find((b) => b.id === branchId || b.name === branchId)?.name) || branchOf(counsellor);
  return {
    course: (
      <>
        <KeyRow k="Application" v={<span className="num">{a.id}</span>} />
        <KeyRow k="Application start date" v={<span className="num">{day(a.created)}</span>} />
        <KeyRow k="Intake" v={intake} />
        <KeyRow k="Program level" v={c.level} />
        <KeyRow k="Study area" v={c.area} />
        {/* Jovial, 18 Dec: study mode is a commission condition, shown as the course data has it */}
        <KeyRow k="Study mode" v={c.mode || <span className="cdl__soft">Not in the course data</span>} />
        <KeyRow k="Duration" v={duration(c.months)} />
        <KeyRow k="Campus" v={campusLabel(c.campus)} />
        {c.scholarship > 0 && <KeyRow k="Course scholarship" v={<span className="num">Up to {money(c.scholarship, c.currency)}</span>} />}
        {/* Jovial, 18 Dec: course information comes from the course data and isn't edited here */}
        <KeyRow k="Course start date" v={intakeStartDate(a.courseId, a.intake) ? <span className="num">{dayText(intakeStartDate(a.courseId, a.intake))}</span> : <span className="cdl__soft">Not in the course data</span>} />
        <KeyRow k="Census date" v={intakeCensus(a.courseId, a.intake) ? <span className="num">{dayText(intakeCensus(a.courseId, a.intake))}</span> : <span className="cdl__soft">Not in the course data</span>} />
      </>
    ),
    more: (
      <>
        <KeyEditRow
          prefix="gkey"
          id="accept"
          k="Acceptance ID"
          kind="text"
          value={a.acceptanceId || null}
          onSave={(v) => {
            const was = a.acceptanceId;
            update((x) => ({ ...x, acceptanceId: v as string }));
            const line = was ? `Changed the Acceptance ID from ${was} to ${v}` : `Added the Acceptance ID ${v}`;
            log(line);
            say(`${line}.`);
          }}
        />
        <KeyEditRow
          prefix="gkey"
          id="inst"
          k="Institution ID"
          kind="text"
          hint="The university’s reference for this application, as on the Submission tab."
          value={a.uniRef || null}
          onSave={(v) => {
            onRef(v as string, a.uniRef);
            say(a.uniRef ? `Institution ID changed to ${v}.` : `Institution ID ${v} added.`);
          }}
        />
        {showOffer && <OfferRows offer={offer} currency={c.currency} />}
        {/* Jovial, 18 Dec: nationality is a commission condition (exceptions, tiers, notices); from the student record */}
        <KeyRow k="Nationality" v={student?.nationality || <span className="cdl__soft">Not on the student record</span>} />
        <KeyRow k="RP" v={agency} />
        <KeyRow k="RP branch" v={branch || <span className="cdl__soft">Not set</span>} />
        <KeyRow k="RP counsellor" v={member?.name || <span className="cdl__soft">Not set</span>} />
        {people}
      </>
    ),
    contract: contract === 'N' ? undefined : (
      <>
        {/* the fee and dates commission is worked out from, filled in by Admissions (9 Nov); Jovial, 18 Dec (Q12): one Edit for the frame */}
        <FeesFrame bare title="Contract details" a={a} me={me} currency={c.currency} update={update} log={log} say={say}>
          {baseCommission && <div className="clr-row"><dt>Base commission</dt><dd className="num">{baseCommission}</dd></div>}
        </FeesFrame>
      </>
    ),
  };
}
