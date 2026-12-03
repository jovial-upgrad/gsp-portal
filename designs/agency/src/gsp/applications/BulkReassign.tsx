import { useState } from 'react';
import { Sheet } from '../../components/Sheet';
import { Button } from '../../components/Button';
import { Field, SelectInput, TextInput } from '../../components/forms';
import { courseOf, type Application } from '../../data/applications';
import { fullName, type Student } from '../../data/students';
import { allocationOf, tasksFor, type Allocation } from '../../admin/data/mywork';

/** Who can tick an application for bulk reassign: anyone in its queue (R201), like Key details' Allocated to. */
export function allocationsOf(apps: Application[]) {
  const tasks = tasksFor(apps);
  return new Map(apps.map((a) => [a.id, allocationOf(a, apps, tasks)] as [string, Allocation | null]));
}
export const canReassign = (al: Allocation | null | undefined, me: string) => !!al && al.team.includes(me);

/** The reassign line an application's Logs gets (the same words as Key details' Allocated to). */
export const reassignLine = (al: Allocation, to: string, why: string) => `Reassigned from ${al.to || 'no one'} to ${to} (${al.queue}): ${why}`;

/**
 * Reassign several applications at once (Jovial, 3 Dec, from Nesil's 23 Nov work), GSP · Admissions' list, under
 * R201's rules: only people in every ticked application's queue are offered (the leader and you marked), with why;
 * then a confirm step listing each application, who has it now and who takes over. Each one's Allocated to changes,
 * its Logs gets the line, and its open tasks (and the ones the rules make later) go to the new person.
 */
export function BulkReassign({
  picked,
  allocs,
  students,
  me,
  onCancel,
  onConfirm,
}: {
  picked: Application[];
  allocs: Map<string, Allocation | null>;
  students: Student[];
  me: string;
  onCancel: () => void;
  onConfirm: (to: string, why: string) => void;
}) {
  const [step, setStep] = useState<'pick' | 'confirm'>('pick');
  const [to, setTo] = useState('');
  const [why, setWhy] = useState('');
  const [tried, setTried] = useState(false);
  const als = picked.map((a) => allocs.get(a.id)).filter((x): x is Allocation => !!x);
  // only people in every ticked application's queue (R201)
  const people = als.reduce<string[] | null>((acc, al) => (acc === null ? [...al.team] : acc.filter((p) => al.team.includes(p))), null) ?? [];
  const queues = [...new Set(als.map((al) => al.queue))];
  const leaders = new Set(als.map((al) => al.leader));
  const moving = picked.filter((a) => allocs.get(a.id)?.to !== to);
  const err = { to: !to ? 'Choose who they go to.' : !moving.length ? 'They’re already with them.' : null, why: why.trim() ? null : 'Say why.' };
  const label = (p: string) => p + (leaders.has(p) ? ' (leader)' : '') + (p === me ? ' (you)' : '');
  const n = picked.length;
  const stu = (a: Application) => students.find((s) => s.id === a.studentId);
  return (
    <Sheet
      open
      onClose={onCancel}
      center
      className="iform greas"
      title={step === 'pick' ? `Reassign ${n} ${n === 1 ? 'application' : 'applications'}` : `Reassign ${moving.length} ${moving.length === 1 ? 'application' : 'applications'} to ${to}?`}
      sub={
        step === 'pick'
          ? `${queues.length === 1 ? `All in ${queues[0]}` : `In ${queues.join(', ')}`}. Their open tasks move to the person you choose, and so do the tasks that come later.`
          : `Each application’s Allocated to changes and its Logs say why. ${n - moving.length ? `${n - moving.length} already with ${to} ${n - moving.length === 1 ? 'stays' : 'stay'} as ${n - moving.length === 1 ? 'it is' : 'they are'}.` : ''}`
      }
      footer={
        <div className="asf">
          <div className="asf__acts">
            {step === 'pick' ? (
              <>
                <Button variant="secondary" onClick={onCancel}>
                  Cancel
                </Button>
                <Button
                  disabled={!people.length}
                  onClick={() => {
                    setTried(true);
                    if (err.to || err.why) return;
                    setStep('confirm');
                  }}
                >
                  Continue
                </Button>
              </>
            ) : (
              <>
                <Button variant="secondary" onClick={() => setStep('pick')}>
                  Back
                </Button>
                <Button onClick={() => onConfirm(to, why.trim())}>Confirm reassign</Button>
              </>
            )}
          </div>
        </div>
      }
    >
      {step === 'pick' ? (
        people.length ? (
          <div className="iform__grid">
            <Field id="greas-to" label={queues.length === 1 ? `Reassign to (${queues[0]})` : 'Reassign to (in every ticked queue)'} required error={tried ? err.to : null}>
              <SelectInput id="greas-to" value={to} placeholder="Choose a person in the queue" invalid={tried && !!err.to} onChange={(e) => setTo(e.target.value)}>
                {people.map((p) => (
                  <option key={p} value={p}>
                    {label(p)}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field id="greas-why" label="Why" required className="iform__wide" error={tried ? err.why : null}>
              <TextInput id="greas-why" value={why} invalid={tried && !!err.why} onChange={(e) => setWhy(e.target.value)} />
            </Field>
            <p className="greas__ids iform__wide num">{picked.map((a) => a.id).join(', ')}</p>
          </div>
        ) : (
          <p className="greas__none" role="alert">
            No one is in every ticked application’s queue ({queues.join(', ')}). Tick applications from one queue.
          </p>
        )
      ) : (
        <ul className="greas__list" aria-label="Applications to reassign">
          {picked.map((a) => {
            const al = allocs.get(a.id)!;
            const s = stu(a);
            const same = al.to === to;
            return (
              <li key={a.id} className={`greas__item ${same ? 'is-same' : ''}`}>
                <span className="greas__id num">{a.id}</span>
                <span className="greas__what">
                  {s ? fullName(s) : ''} · {courseOf(a).name}
                </span>
                <span className="greas__move">{same ? `Already with ${to}` : `${al.to || 'Not assigned yet'} → ${to}`}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}
