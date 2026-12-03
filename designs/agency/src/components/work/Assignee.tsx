import { useState, type ReactNode } from 'react';
import { Dropdown, type MenuOption } from '../SelectMenu';
import './work.css';

/** Initials for an avatar: "Nandini Sharma" → NS. */
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

/**
 * An avatar: a person's initials on GSP's violet, or a dashed ring when nobody has the task. The initials are drawn by
 * CSS from `data-i`, so a row's text reads as the name alone.
 */
export const Avatar = ({ name, me }: { name: string; me?: boolean }) => <span className={`wka-av ${name ? '' : 'is-none'} ${me ? 'is-me' : ''}`} data-i={name ? initials(name) : ''} aria-hidden="true" />;

/**
 * The choices for a task's assignee (Jovial, 3 Dec: "a dropdown of the queue members"): **Unassigned** and **Me** first,
 * then the queue's other people by name, its lead marked. `people` come from the queue settings (queueMembers); someone
 * holding the task who has left the queue is kept, so the field still says who has it.
 */
export function assigneeOptions(people: string[], me: string, lead = '', current = '', queue = ''): MenuOption[] {
  const others = people.filter((p) => p !== me).sort((a, b) => a.localeCompare(b));
  const kept = current && current !== me && !people.includes(current) ? [current] : [];
  return [
    { value: '', label: 'Unassigned' },
    ...(people.includes(me) ? [{ value: me, label: 'Me', note: me === lead ? 'Lead' : undefined }] : []),
    ...[...others, ...kept].map((p) => ({ value: p, label: p, note: p === lead ? 'Lead' : kept.includes(p) ? 'Not in the queue' : undefined, group: queue ? `In ${queue}` : undefined })),
  ];
}

/** The toast's line once a task moves: who it went to. */
export const assignedText = (who: string, me: string) => (!who ? 'Unassigned' : who === me ? 'Assigned to you' : `Assigned to ${who}`);

/**
 * Who has a task, and the way to change it (Jovial, 3 Dec): one compact dropdown on the row, the card and the task's
 * panel, in every role's My work. It replaces Pick up and the lead-only Assign: anyone in the task's queue sets it to
 * anyone in the queue, or back to Unassigned. GSP's dropdown underneath (arrow keys, typing, Enter, Escape); the list
 * opens in the overlay layer, so a table never clips it. `readOnly` (view only, or someone outside the queue): the name.
 */
export function AssigneeSelect({
  id,
  task,
  value,
  people,
  lead,
  queue,
  me,
  onChange,
  readOnly,
}: {
  id: string;
  /** The task's title, for the field's name. */
  task: string;
  value: string;
  people: string[];
  lead?: string;
  /** The task's queue, heading its people in the list. */
  queue?: string;
  me: string;
  onChange: (who: string) => void;
  readOnly?: boolean;
}) {
  const shown = (v: string): ReactNode => (
    <>
      <Avatar name={v} me={!!v && v === me} />
      <span className={`wka-name ${v ? '' : 'is-none'}`}>{!v ? 'Unassigned' : v === me ? 'Me' : v}</span>
    </>
  );
  if (readOnly) return <span className="wka wka--read">{shown(value)}</span>;
  return (
    <Dropdown
      id={id}
      value={value}
      options={assigneeOptions(people, me, lead, value, queue)}
      onPick={onChange}
      ariaLabel={`Assigned to, ${task}`}
      listLabel="Assign to"
      wrapClass="wka"
      btnClass="wka__btn"
      anchorTo=".wka"
      minListWidth={240}
      display={() => shown(value)}
    />
  );
}

/**
 * The queue filter (Jovial, 3 Dec): **All my queues**, then each queue the person is in, with its open tasks. One choice,
 * beside the other filters; it replaces Finance's queue chips, and every role's My work has it.
 */
export function QueueFilter({ id, value, queues, count, onChange, all = 'All my queues' }: { id: string; value: string; queues: string[]; count: (q: string) => number; onChange: (q: string) => void; all?: string }) {
  const options: MenuOption[] = [{ value: '', label: all, note: String(count('')) }, ...queues.map((q) => ({ value: q, label: q, note: String(count(q)) }))];
  return <Dropdown id={id} value={value} options={options} onPick={onChange} ariaLabel="Queue" listLabel="Queue" wrapClass="control smenu wkq" minListWidth={260} />;
}

/** The task that just moved, for a moment: its row or card washes violet and fades, so the eye finds it. */
export function useMoved(): [string, (id: string) => void] {
  const [id, setId] = useState('');
  const flash = (x: string) => {
    setId(x);
    window.setTimeout(() => setId((v) => (v === x ? '' : v)), 1300);
  };
  return [id, flash];
}

/**
 * A task as a card on a phone (Jovial, 3 Dec: My work works as cards at 390 in every role): its SLA pill and queue (and
 * tick, or its ⋯) on top, the title and what it's about, then who has it (the dropdown) in the foot, and its actions.
 */
export function WorkCard({ top, menu, title, sub, queue, assignee, acts, ticked, moved }: { top: ReactNode; menu?: ReactNode; title: ReactNode; sub: ReactNode; queue: string; assignee: ReactNode; acts?: ReactNode; ticked?: boolean; moved?: boolean }) {
  return (
    <li className={`wkc ${ticked ? 'is-ticked' : ''} ${moved ? 'wk-moved' : ''}`}>
      <div className="wkc__top">
        <span className="wkc__top-l">
          {top}
          <span className="wkc__q">{queue}</span>
        </span>
        {menu}
      </div>
      {title}
      <span className="wkc__sub">{sub}</span>
      <div className="wkc__foot">
        <span className="wkc__k">Assigned to</span>
        {assignee}
      </div>
      {acts && <div className="wkc__acts">{acts}</div>}
    </li>
  );
}
