import { useState } from 'react';
import { Sheet } from '../../components/Sheet';
import { Button } from '../../components/Button';
import { Field, SelectInput, TextInput } from '../../components/forms';
import { courseOf, type Application } from '../../data/applications';
import { fullName, type Student } from '../../data/students';
import { allocationOf, applicationQueues, tasksFor, type Allocation } from '../../admin/data/mywork';

/** Every application's Allocated to (its person and queue), for the list's ticks and the reassign dialog. */
export function allocationsOf(apps: Application[]) {
  const tasks = tasksFor(apps);
  return new Map(apps.map((a) => [a.id, allocationOf(a, apps, tasks)] as [string, Allocation | null]));
}
/** Jovial, 8 Dec (R524): anyone can reassign any application that has an allocation; `me` is kept for the callers. */
export const canReassign = (al: Allocation | null | undefined, _me?: string) => !!al;

/** The reassign line an application's Logs gets (the same words as Key details' Allocated to); a move to another queue names both. */
export const reassignLine = (al: Allocation, to: string, why: string, queue = al.queue) => `Reassigned from ${al.to || 'no one'} to ${to} (${queue === al.queue ? al.queue : `${al.queue} → ${queue}`})${why.trim() ? `: ${why.trim()}` : ''}`;
/** A choice in the picker: the queue and the person, as one value. */
const pickOf = (queue: string, person: string) => `${queue}|${person}`;

/**
 * Reassign several applications at once (Jovial, 3 Dec, from Nesil's 23 Nov work), GSP · Admissions' list. 4 Dec
 * (Jovial, R472): anyone who works applications can be picked, grouped by their Admissions queue (the ticked
 * applications' own queue first), so an application routing put in the wrong place can be moved; one moved to
 * someone in another queue moves to that queue, and its tasks follow. 8 Dec (Jovial, R524): anyone can tick any
 * application, and why is optional;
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
  onConfirm: (to: string, why: string, queue: { id: string; name: string }) => void;
}) {
  const [step, setStep] = useState<'pick' | 'confirm'>('pick');
  const [pick, setPick] = useState('');
  const [why, setWhy] = useState('');
  const [tried, setTried] = useState(false);
  const als = picked.map((a) => allocs.get(a.id)).filter((x): x is Allocation => !!x);
  const queues = [...new Set(als.map((al) => al.queue))];
  const leaders = new Set(als.map((al) => al.leader));
  // R472: everyone who works applications, by queue; the ticked applications' queues first
  const groups = [...applicationQueues()].sort((a, b) => Number(!queues.includes(a.name)) - Number(!queues.includes(b.name)));
  const people = groups.flatMap((g) => g.people);
  const [qid, to] = pick ? (pick.split('|') as [string, string]) : ['', ''];
  const target = groups.find((g) => g.id === qid);
  const moving = picked.filter((a) => allocs.get(a.id)?.to !== to || allocs.get(a.id)?.queue !== target?.name);
  const err = { to: !pick ? 'Choose who they go to.' : !moving.length ? 'They’re already with them.' : null, why: null as string | null };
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
          : `Each application’s Allocated to changes and its Logs say so. ${n - moving.length ? `${n - moving.length} already with ${to} ${n - moving.length === 1 ? 'stays' : 'stay'} as ${n - moving.length === 1 ? 'it is' : 'they are'}.` : ''}`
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
                <Button onClick={() => target && onConfirm(to, why.trim(), { id: target.id, name: target.name })}>Confirm reassign</Button>
              </>
            )}
          </div>
        </div>
      }
    >
      {step === 'pick' ? (
        people.length ? (
          <div className="iform__grid">
            <Field id="greas-to" label="Reassign to" required error={tried ? err.to : null} hint="Anyone who works applications. Someone in another queue takes the applications into their queue.">
              <SelectInput id="greas-to" value={pick} placeholder="Choose a person" invalid={tried && !!err.to} onChange={(e) => setPick(e.target.value)}>
                {groups.map((g) => (
                  <optgroup key={g.id} label={queues.includes(g.name) ? `${g.name} (their queue)` : g.name}>
                    {g.people.map((p) => (
                      <option key={pickOf(g.id, p)} value={pickOf(g.id, p)}>
                        {label(p)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </SelectInput>
            </Field>
            <Field id="greas-why" label="Why (optional)" className="iform__wide" error={tried ? err.why : null}>
              <TextInput id="greas-why" value={why} invalid={tried && !!err.why} onChange={(e) => setWhy(e.target.value)} />
            </Field>
            <p className="greas__ids iform__wide num">{picked.map((a) => a.id).join(', ')}</p>
          </div>
        ) : (
          <p className="greas__none" role="alert">
            No one works applications in any Admissions queue yet.
          </p>
        )
      ) : (
        <ul className="greas__list" aria-label="Applications to reassign">
          {picked.map((a) => {
            const al = allocs.get(a.id)!;
            const s = stu(a);
            const same = al.to === to && al.queue === target?.name;
            const other = !!target && al.queue !== target.name;
            return (
              <li key={a.id} className={`greas__item ${same ? 'is-same' : ''}`}>
                <span className="greas__id num">{a.id}</span>
                <span className="greas__what">
                  {s ? fullName(s) : ''} · {courseOf(a).name}
                </span>
                <span className="greas__move">{same ? `Already with ${to}` : `${al.to || 'Not assigned yet'} → ${to}${other ? ` (${al.queue} → ${target!.name})` : ''}`}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}
