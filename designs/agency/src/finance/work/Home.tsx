/**
 * GSP · Finance's Home (QA round 3, S13): what is waiting on Finance, from the same places My work reads. The tasks are
 * the task rules' run over the page's own records, in the queues Finance's person is in (queue settings); the money is
 * Where everything is, read from the commission lines as the engine works them out. Nothing here is counted by hand:
 * every number opens the tasks or the lines it counts.
 */
import { useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { CommOverview } from '../commission/Overview';
import type { Result } from '../commission/engine';
import type { Side } from '../commission/model';
import { QUEUES, STANDING, TEAM_OF, onTaskEdits, slaLine, standingOf, taskEdits, type IwTask, type Standing } from './data';
import '../../institution/work/work.css';
import './mywork.css';

const ease = [0.2, 0.8, 0.2, 1] as const;
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
const Pill = ({ s }: { s: Standing }) => <span className={`iw-pill iw-pill--${s}`}>{STANDING[s]}</span>;
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

/** What Home asks My work to show: a queue, a view, breached only, or one task's panel. */
export type WorkStart = { key: number; queue?: string; view?: 'open' | 'free' | 'mine'; /** Only tasks with this SLA status. */ standing?: Standing; open?: string };

export function FinanceHome({
  first,
  me,
  tasks,
  res,
  toCheck,
  onWork,
  onLines,
}: {
  first: string;
  me: string;
  /** The tasks the rules make now, from the page's records (the same list My work shows). */
  tasks: IwTask[];
  res: Result;
  toCheck: number;
  onWork: (s: Omit<WorkStart, 'key'>) => void;
  onLines: (side: Side, statuses: string[]) => void;
}) {
  const reduce = useReducedMotion();
  const edits = useSyncExternalStore(onTaskEdits, taskEdits, taskEdits);
  const all = useMemo(() => tasks.map((t) => ({ ...t, ...edits[t.id] })), [tasks, edits]);
  // the queues I'm in, as the queue settings have them (the lead or a member); none: every Finance queue
  const mineQ = QUEUES.filter((q) => TEAM_OF[q] && (TEAM_OF[q].leader === me || TEAM_OF[q].team.includes(me)));
  const scope = mineQ.length ? mineQ : QUEUES;
  const open = all.filter((t) => !t.done && scope.includes(t.queue));
  const late = open.filter((t) => standingOf(t) === 'late');
  const soon = open.filter((t) => standingOf(t) === 'soon');
  const free = open.filter((t) => !t.assignee);
  const mine = open.filter((t) => t.assignee === me);
  // what to do first: mine and the unassigned, breached first, then soonest due
  const first5 = open
    .filter((t) => !t.assignee || t.assignee === me)
    .sort((a, b) => a.due - b.due)
    .slice(0, 5);
  const lead = open.length
    ? `${plural(open.length, 'task')} waiting on Finance in your queues${late.length ? `, ${late.length} past the SLA` : ''}. ${free.length ? `${free.length.toLocaleString('en-GB')} ${free.length === 1 ? 'is' : 'are'} unassigned: anyone in the queue can take one.` : 'Every one has someone on it.'}`
    : 'Nothing is waiting on Finance in your queues.';
  const tiles: { k: string; n: number; sub: string; cls: string; go: Omit<WorkStart, 'key'> }[] = [
    { k: 'Breached', n: late.length, sub: 'Past the SLA', cls: late.length ? 'is-bad' : '', go: { view: 'open', standing: 'late' } },
    { k: 'Due soon', n: soon.length, sub: 'Less than a working day left', cls: '', go: { view: 'open', standing: 'soon' } },
    { k: 'Unassigned', n: free.length, sub: 'Anyone in the queue can take one', cls: free.length ? 'is-you' : '', go: { view: 'free' } },
    { k: 'Assigned to you', n: mine.length, sub: mine.filter((t) => standingOf(t) === 'late').length ? `${mine.filter((t) => standingOf(t) === 'late').length} breached` : 'None breached', cls: '', go: { view: 'mine' } },
  ];
  const card = (delay: number, children: ReactNode, label: string, cls = '') => (
    <motion.section className={`card fh-card ${cls}`} aria-labelledby={label} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease, delay }}>
      {children}
    </motion.section>
  );
  return (
    <div className="ipage fh">
      <header className="stu__head">
        <div className="stu__titles">
          <h1 className="page__title">
            {greeting()}, {first}
          </h1>
          <p className="stu__lead">{lead}</p>
        </div>
      </header>

      <div className="fw-tiles fh-tiles" role="group" aria-label="Your queues’ work">
        {tiles.map((t) => (
          <button key={t.k} type="button" className={`fw-tile ${t.cls}`} onClick={() => onWork(t.go)}>
            <span className="fw-tile__n num">{t.n.toLocaleString('en-GB')}</span>
            <span className="fw-tile__k">{t.k}</span>
            <span className="fw-tile__sub">{t.sub}</span>
          </button>
        ))}
      </div>

      <div className="fh-grid">
        {card(
          0.04,
          <>
            <div className="irsec__head">
              <div className="irsec__t">
                <h2 className="irsec__title" id="fh-next">
                  Do these first
                </h2>
                <p className="irsec__note">Yours and the unassigned, breached first, then the soonest due.</p>
              </div>
            </div>
            {first5.length ? (
              <ul className="fh-tasks">
                {first5.map((t) => (
                  <li key={t.id}>
                    <button type="button" className="fh-task" onClick={() => onWork({ queue: t.queue, open: t.id })}>
                      <span className="fh-task__t">
                        <span className="iw-strong">{t.title}</span>
                        <span className="iw-sub">
                          {t.rp} · {t.queue} · {t.assignee === me ? 'You' : 'Not assigned'}
                        </span>
                      </span>
                      <span className="fh-task__sla">
                        <Pill s={standingOf(t)} />
                        <span className="iw-sub">{slaLine(t)}</span>
                      </span>
                      <Icon name="arrowRight" size={16} className="fh-task__go" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="snone">
                <p className="snone__title">Nothing waiting on you</p>
                <p className="snone__text">A task appears the moment a task rule’s condition holds.</p>
              </div>
            )}
            <div className="fh-foot">
              <Button variant="secondary" iconRight={<Icon name="arrowRight" size={16} />} onClick={() => onWork({ view: 'open' })}>
                All of My work
              </Button>
            </div>
          </>,
          'fh-next',
          'irsec fh-next',
        )}
        {card(
          0.08,
          <>
            <div className="irsec__head">
              <div className="irsec__t">
                <h2 className="irsec__title" id="fh-queues">
                  Your queues
                </h2>
                <p className="irsec__note">Each queue’s open tasks. Anyone in a queue sets who has a task, from My work.</p>
              </div>
            </div>
            <ul className="fh-queues">
              {scope.map((q) => {
                const qt = open.filter((t) => t.queue === q);
                const ql = qt.filter((t) => standingOf(t) === 'late').length;
                const qf = qt.filter((t) => !t.assignee).length;
                const leader = TEAM_OF[q]?.leader;
                return (
                  <li key={q}>
                    <button type="button" className="fh-q" onClick={() => onWork({ queue: q, view: 'open' })}>
                      <span className="fh-q__t">
                        <span className="iw-strong">{q}</span>
                        <span className="iw-sub">{leader ? (leader === me ? 'You lead it' : `Led by ${leader}`) : 'No lead set'}</span>
                      </span>
                      <span className="fh-q__n">
                        <span className="num iw-strong">{qt.length}</span>
                        <span className="iw-sub">open</span>
                      </span>
                      <span className="fh-q__n">
                        <span className={`num iw-strong ${qf ? 'fh-you' : ''}`}>{qf}</span>
                        <span className="iw-sub">unassigned</span>
                      </span>
                      <span className="fh-q__n">
                        <span className={`num iw-strong ${ql ? 'fh-bad' : ''}`}>{ql}</span>
                        <span className="iw-sub">breached</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>,
          'fh-queues',
          'irsec fh-qs',
        )}
      </div>

      <motion.div initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease, delay: 0.12 }}>
        <CommOverview res={res} toCheck={toCheck} onOpen={onLines} />
      </motion.div>
    </div>
  );
}
