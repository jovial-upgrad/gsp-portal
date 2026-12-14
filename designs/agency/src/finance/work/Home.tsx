/**
 * GSP · Finance's Home (QA round 3, S13): what is waiting on Finance, from the same places My work reads. The tasks are
 * the task rules' run over the page's own records, in the queues Finance's person is in (queue settings); the money is
 * Where everything is, read from the commission lines as the engine works them out. Nothing here is counted by hand:
 * every number opens the tasks or the lines it counts.
 * 15 Dec (Jovial: Nesil's design language): her Home's layout (greeting, her tiles, the tasks as her queue table with
 * a filter, whose and 20 a page), carrying ours: the four SLA tiles open My work, then Your queues as a table and
 * Where everything is.
 */
import { useMemo, useState, useSyncExternalStore } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { CommOverview } from '../commission/Overview';
import type { Result } from '../commission/engine';
import type { Side } from '../commission/model';
import { Filter, Pager, Pill, passes, usePaged, type Tone } from '../../institution/records/parts';
import { QUEUES, STANDING, TEAM_OF, onTaskEdits, slaLine, standingOf, taskEdits, type IwTask, type Standing } from './data';
import '../../institution/work/work.css';
import '../commission/overview-n.css';

const ease = [0.2, 0.8, 0.2, 1] as const;
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
/** A task's SLA status as Nesil's pill. */
const TONE_OF: Record<Standing, Tone> = { late: 'bad', soon: 'you', track: 'ok', done: 'grey' };
type Whose = 'all' | 'mine' | 'free';
const WHOSE: [Whose, string][] = [
  ['all', 'Everyone'],
  ['mine', 'Yours'],
  ['free', 'Unassigned'],
];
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
  // the table: breached first, then the soonest due; filtered by queue and whose
  const [qs, setQs] = useState<string[]>([]);
  const [whose, setWhose] = useState<Whose>('all');
  const rows = open
    .filter((t) => passes(qs, t.queue) && (whose === 'all' || (whose === 'mine' ? t.assignee === me : !t.assignee)))
    .sort((a, b) => a.due - b.due);
  const pg = usePaged(rows, [qs, whose]);
  const lead = open.length
    ? `${plural(open.length, 'task')} waiting on Finance in your queues${late.length ? `, ${late.length} past the SLA` : ''}. ${free.length ? `${free.length.toLocaleString('en-GB')} ${free.length === 1 ? 'is' : 'are'} unassigned: anyone in the queue can take one.` : 'Every one has someone on it.'}`
    : 'Nothing is waiting on Finance in your queues.';
  // Nesil's Home tiles (her Tiles, after the Institution Team's Home): each opens My work on what it counts
  const tiles: { k: string; n: number; sub: string; tone: Tone; go: Omit<WorkStart, 'key'> }[] = [
    { k: 'Breached', n: late.length, sub: 'Past the SLA', tone: 'bad', go: { view: 'open', standing: 'late' } },
    { k: 'Due soon', n: soon.length, sub: 'Less than a working day left', tone: 'you', go: { view: 'open', standing: 'soon' } },
    { k: 'Unassigned', n: free.length, sub: 'Anyone in the queue can take one', tone: 'gsp', go: { view: 'free' } },
    { k: 'Assigned to you', n: mine.length, sub: mine.filter((t) => standingOf(t) === 'late').length ? `${mine.filter((t) => standingOf(t) === 'late').length} breached` : 'None breached', tone: 'uni', go: { view: 'mine' } },
  ];
  const fade = (delay: number) => ({ initial: reduce ? false : { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.3, ease, delay } });
  const who = (t: IwTask) => (t.assignee === me ? 'You' : t.assignee ? t.assignee : <span className="muted">Anyone in the queue</span>);
  return (
    <div className="ipage ihome ovn-home">
      <header className="stu__head">
        <div className="stu__titles">
          <h1 className="page__title">
            {greeting()}, {first}
          </h1>
          <p className="stu__lead">{lead}</p>
        </div>
      </header>

      <div className="atiles itiles" role="group" aria-label="Your queues’ work">
        {tiles.map((t) => (
          <button key={t.k} type="button" className={`atile itile itile--${t.tone}`} onClick={() => onWork(t.go)}>
            <span className="atile__n num">{t.n.toLocaleString('en-GB')}</span>
            <span className="atile__label">{t.k}</span>
            <span className="itile__sub">{t.sub}</span>
          </button>
        ))}
      </div>

      {/* the tasks, as Nesil's Home queue: a filter, whose, the count, the table, 20 a page */}
      <motion.section className="card stable" aria-labelledby="fh-count" {...fade(0.04)}>
        <div className="stools">
          <div className="stools__row">
            <Filter id="fh-queue" label="Queue" all="All your queues" value={qs} options={scope} onChange={setQs} />
            <div className="iseg" role="group" aria-label="Whose tasks">
              {WHOSE.map(([k, label]) => (
                <button key={k} type="button" className="ichip" aria-pressed={whose === k} onClick={() => setWhose(k)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <p className="stools__count" id="fh-count" role="status">
            <span>
              <span className="num">{rows.length === open.length ? open.length : `${rows.length} of ${open.length}`}</span> {open.length === 1 ? 'task' : 'tasks'}, breached first, then the soonest due
            </span>
          </p>
        </div>
        {rows.length === 0 ? (
          <div className="snone">
            <p className="snone__title">{open.length ? 'Nothing here' : 'Nothing waiting on you'}</p>
            <p className="snone__text">{open.length ? 'No tasks match. Try all your queues, or everyone’s.' : 'A task appears the moment a task rule’s condition holds.'}</p>
          </div>
        ) : (
          <div className="stab-wrap">
            <table className="itab itab--queue">
              <thead>
                <tr>
                  <th scope="col">Task</th>
                  <th scope="col">Queue</th>
                  <th scope="col">Assigned to</th>
                  <th scope="col">SLA</th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map((t) => (
                  <tr key={t.id} className="irow" onClick={() => onWork({ queue: t.queue, open: t.id })}>
                    <td>
                      <button type="button" className="irow__open" onClick={(e) => (e.stopPropagation(), onWork({ queue: t.queue, open: t.id }))}>
                        {t.title}
                      </button>
                      <span className="irow__sub">{t.rp}</span>
                    </td>
                    <td>{t.queue}</td>
                    <td>{who(t)}</td>
                    <td>
                      <span className="ovn-home__sla">
                        <Pill tone={TONE_OF[standingOf(t)]}>{STANDING[standingOf(t)]}</Pill>
                        <span className="irow__sub">{slaLine(t)}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager pg={pg} what="tasks" />
      </motion.section>
      <div className="ovn-home__foot">
        <p className="ihome__foot">
          <Icon name="info" size={16} /> Tasks come from the task rules: do the work and the task goes.
        </p>
        <Button variant="secondary" iconRight={<Icon name="arrowRight" size={16} />} onClick={() => onWork({ view: 'open' })}>
          All of My work
        </Button>
      </div>

      <h2 className="iover__sect">Your queues</h2>
      <motion.section className="card stable" aria-label="Your queues" {...fade(0.08)}>
        <div className="stab-wrap">
          <table className="itab">
            <thead>
              <tr>
                <th scope="col">Queue</th>
                <th scope="col">Lead</th>
                <th scope="col">Open</th>
                <th scope="col">Unassigned</th>
                <th scope="col">Breached</th>
              </tr>
            </thead>
            <tbody>
              {scope.map((q) => {
                const qt = open.filter((t) => t.queue === q);
                const ql = qt.filter((t) => standingOf(t) === 'late').length;
                const qf = qt.filter((t) => !t.assignee).length;
                const leader = TEAM_OF[q]?.leader;
                return (
                  <tr key={q} className="irow ovn-home__q" onClick={() => onWork({ queue: q, view: 'open' })}>
                    <td>
                      <button type="button" className="irow__open" onClick={(e) => (e.stopPropagation(), onWork({ queue: q, view: 'open' }))}>
                        {q}
                      </button>
                    </td>
                    <td>{leader ? (leader === me ? 'You lead it' : leader) : <span className="muted">No lead set</span>}</td>
                    <td>
                      <span className="num">{qt.length}</span>
                    </td>
                    <td>
                      <span className={`num ${qf ? 'ovn-home__you' : ''}`}>{qf}</span>
                    </td>
                    <td>
                      <span className={`num ${ql ? 'ovn-home__bad' : ''}`}>{ql}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </motion.section>

      <motion.div {...fade(0.12)}>
        <CommOverview res={res} toCheck={toCheck} onOpen={onLines} />
      </motion.div>
    </div>
  );
}
