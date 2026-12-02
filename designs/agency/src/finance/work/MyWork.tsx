import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useViewOnly } from '../../proto/viewOnly';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { MoreMenu } from '../../components/MoreMenu';
import { Toast, type ToastMsg } from '../../components/Toast';
import { Sheet } from '../../components/Sheet';
import { useCompleteTask } from '../../components/CompleteTask';
import { Field } from '../../components/forms';
import { MultiPick } from '../../components/MultiPick';
import { SearchPick } from '../../institution/records/SearchPick';
import { Pager, usePaged } from '../../admin/config/parts';
import { QUEUES, STANDING, TEAM, TEAM_OF, leadsQueue, slaLine, editTask, onTaskEdits, sampleIwTasks, standingOf, taskEdits, whShort, type IwTask, type Standing } from './data';
import { GSP_USER } from '../../institution/user';
import type { WorkStart } from './Home';
import '../../institution/work/work.css';
import './mywork.css';

/** Unassigned (up for anyone in the queue), Assigned to me, All open in my queues, Completed. */
type View = 'open' | 'free' | 'mine' | 'done';

const Pill = ({ s }: { s: Standing }) => <span className={`iw-pill iw-pill--${s}`}>{STANDING[s]}</span>;


/** A narrow window (a phone): tasks as cards, not a table. */
function useNarrow(q = '(max-width: 760px)') {
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

/** What a task's panel shows, from the role's portal: what it's about and the actions to work it there. */
export type TaskPanel = { body: ReactNode; /** The page that works it (Commission lines filtered, Setup…), as a secondary action. */ open?: { label: string; go: () => void } };

/**
 * My work, GSP · Finance. Jovial with the commissions team, 2 Dec: all of Finance's commission work lives here, in its
 * queues (Commissions: IP lines, Commissions: RP lines, Finance). Tasks come from the task rules, from the page's own
 * records, and land unassigned: anyone in the queue picks one up. **Where everything is** (every line by stage) sits on
 * top. A task opens its panel: what it's about and, for the worklists that used to be on Commission lines' To do (setup
 * to fix, RP invoices to check, recoveries, lines to check), the actions themselves.
 */
export function MyWork({
  tasks: live,
  top,
  panelOf,
  stillOpen = () => true,
  onOpen,
  onOpenLink,
  start,
}: {
  /** The tasks the rules make now (2 Dec: live from the page's records); none: the seeded run. */
  tasks?: IwTask[];
  /** Above the tasks: Where everything is. */
  top?: ReactNode;
  /** A task's panel (null: the task opens its page instead). */
  panelOf?: (t: IwTask) => TaskPanel | null;
  stillOpen?: (t: IwTask) => boolean;
  /** 1 Dec: a task opens the lines or record it's about (null: nothing to open). */
  onOpen?: (t: IwTask) => (() => void) | null;
  /** Finance, 1 Dec: open the record a task is about. */
  onOpenLink?: (l: NonNullable<IwTask['link']>) => void;
  /** QA round 3 (S13): Home opens My work on a queue, a view, an SLA status or one task's panel. */
  start?: WorkStart;
} = {}) {
  const viewOnly = useViewOnly();
  const narrow = useNarrow();
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const say = (title: string) => setToast({ key: Date.now(), title, icon: 'check', tone: 'ok' });
  const ME = GSP_USER.name;
  const base = useMemo(() => live ?? sampleIwTasks(), [live]);
  const edits = useSyncExternalStore(onTaskEdits, taskEdits, taskEdits);
  const all = useMemo(() => base.filter(stillOpen).map((t) => ({ ...t, ...edits[t.id] })), [base, edits, stillOpen]);
  const completer = useCompleteTask((id, note) => {
    const t = all.find((x) => x.id === id);
    editTask([id], { done: true, note });
    if (t) say(`Completed: ${t.title}.`);
  });
  /** The queues I'm in (the leader or a member), and whether I can take a task from one. */
  const inQueue = (q: string) => !!TEAM_OF[q] && (TEAM_OF[q].leader === ME || TEAM_OF[q].team.includes(ME));
  const myQueues = QUEUES.filter(inQueue);
  const [queue, setQueue] = useState<string>(() => (start?.queue && QUEUES.includes(start.queue) ? start.queue : ''));
  const [view, setView] = useState<View>(start?.view ?? 'open');
  const [rules, setRules] = useState<string[]>([]);
  const [sts, setSts] = useState<string[]>(start?.standing ? [STANDING[start.standing]] : []);
  const [assigning, setAssigning] = useState<IwTask[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(start?.open ?? null);
  const seen = useRef(start?.key);
  useEffect(() => {
    if (!start || start.key === seen.current) return;
    seen.current = start.key;
    setQueue(start.queue && QUEUES.includes(start.queue) ? start.queue : '');
    setView(start.view ?? 'open');
    setRules([]);
    setSts(start.standing ? [STANDING[start.standing]] : []);
    setOpenId(start.open ?? null);
  }, [start?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const inScope = all.filter((t) => (queue ? t.queue === queue : !myQueues.length || myQueues.includes(t.queue)));
  const open = inScope.filter((t) => !t.done);
  const free = open.filter((t) => !t.assignee);
  const mine = open.filter((t) => t.assignee === ME);
  const late = open.filter((t) => standingOf(t) === 'late');
  const ruleLabel = (t: IwTask) => t.ruleName ?? t.rule;
  const ruleOptions = [...new Set(inScope.map(ruleLabel))].sort();
  /** Soonest due first (a breached task is past due). */
  const left = (t: IwTask) => t.due;
  const byView = view === 'free' ? free : view === 'mine' ? mine : view === 'done' ? inScope.filter((t) => t.done) : open;
  const list = byView
    .filter((t) => !rules.length || rules.includes(ruleLabel(t)))
    .filter((t) => !sts.length || sts.includes(STANDING[standingOf(t)]))
    // breached first, then soonest due
    .sort((a, b) => left(a) - left(b));
  const keys = [queue, view, rules.join(), sts.join()];
  const pg = usePaged(list, keys);
  const filtered = rules.length + sts.length > 0;
  const current = all.find((t) => t.id === openId) ?? null;
  const panel = current && panelOf ? panelOf(current) : null;

  const pickUp = (t: IwTask) => {
    editTask([t.id], { assignee: ME });
    say(`Picked up: ${t.title}.`);
  };
  const assign = (ids: string[], who: string) => {
    editTask(ids, { assignee: who });
    say(ids.length === 1 ? `Assigned to ${who}.` : `${ids.length} tasks assigned to ${who}.`);
    setAssigning(null);
  };
  /** A task's title: its panel where it has one, else the page it's about. */
  const openTask = (t: IwTask) => (panelOf?.(t) ? () => setOpenId(t.id) : (onOpen?.(t) ?? null));
  const menuOf = (t: IwTask) => [
    // QA round 3 (S7): the queue's lead assigns; everyone else picks up (the row's Pick up)
    ...(!t.done && !viewOnly && leadsQueue(t.queue, ME) ? [{ id: `as-${t.id}`, label: t.assignee ? 'Reassign' : 'Assign to someone', icon: 'user' as const, onPick: () => setAssigning([t]) }] : []),
    ...(!t.done && !viewOnly && t.assignee === ME ? [{ id: `dn-${t.id}`, label: 'Mark as completed', icon: 'check' as const, onPick: () => completer.start(t) }] : []),
    ...(t.link && onOpenLink ? [{ id: `rec-${t.id}`, label: `Open ${t.link.kind === 'ip' ? 'the institution partner' : t.link.kind === 'rp' ? 'the RP' : `the ${t.link.kind}`}`, icon: 'external' as const, onPick: () => onOpenLink(t.link!) }] : []),
  ];
  const who = (t: IwTask) =>
    t.assignee ? (
      <span className="fw-who">
        <span className="fw-av" aria-hidden="true">
          {t.assignee
            .split(' ')
            .map((w) => w[0])
            .slice(0, 2)
            .join('')}
        </span>
        {t.assignee === ME ? 'You' : t.assignee}
      </span>
    ) : !t.done && !viewOnly && inQueue(t.queue) ? (
      <Button variant="secondary" size="sm" onClick={() => pickUp(t)}>
        Pick up<span className="vh"> {t.title}</span>
      </Button>
    ) : (
      <span className="iw-muted">Not assigned</span>
    );
  const title = (t: IwTask) => {
    const go = openTask(t);
    return go ? (
      <button type="button" className="btn btn--link iw-strong iw-open" onClick={go}>
        {t.title}
      </button>
    ) : (
      <span className="iw-strong">{t.title}</span>
    );
  };
  const tiles: [View, number, string, string, string][] = [
    ['free', free.length, 'Unassigned', 'Up for anyone in the queue', free.length ? 'is-you' : ''],
    ['mine', mine.length, 'Assigned to me', mine.filter((t) => standingOf(t) === 'late').length ? `${mine.filter((t) => standingOf(t) === 'late').length} breached` : 'None breached', ''],
    ['open', late.length, 'Breached', 'Past the SLA, in these queues', late.length ? 'is-bad' : ''],
  ];
  return (
    <div className="ipage iw fw">
      <header className="iw-head">
        <h1 className="iw-title">My work</h1>
        <p className="iw-lead">Your queues’ commission work. Pick a task up and work it here; it closes on its own when the lines move.</p>
      </header>
      {top}
      <section className="card iw-list fw-list" aria-labelledby="fw-tasks-h">
        <div className="fw-head">
          <h2 className="fw-h" id="fw-tasks-h">
            Tasks
          </h2>
          <div className="fw-queues" role="group" aria-label="Queue">
            {[['', 'All my queues'] as const, ...(myQueues.length ? myQueues : QUEUES).map((q) => [q, q] as const)].map(([q, label]) => (
              <button key={q || 'all'} type="button" className="ichip" aria-pressed={queue === q} onClick={() => setQueue(q)}>
                {label}{' '}
                <span className="num">{all.filter((t) => !t.done && (q ? t.queue === q : !myQueues.length || myQueues.includes(t.queue))).length}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="fw-tiles" role="group" aria-label="Your work">
          {tiles.map(([v, n, k, sub, cls]) => (
            <button key={k} type="button" className={`fw-tile ${cls}`} aria-pressed={view === v && (k !== 'Breached' || sts.includes(STANDING.late))} onClick={() => (setView(v), setSts(k === 'Breached' ? [STANDING.late] : []))}>
              <span className="fw-tile__n num">{n}</span>
              <span className="fw-tile__k">{k}</span>
              <span className="fw-tile__sub">{sub}</span>
            </button>
          ))}
        </div>
        <div className="iw-tools">
          <div className="iw-views" role="group" aria-label="Show">
            {(
              [
                ['open', 'All open', open.length],
                ['free', 'Unassigned', free.length],
                ['mine', 'Assigned to me', mine.length],
                ['done', 'Completed', inScope.filter((t) => t.done).length],
              ] as [View, string, number][]
            ).map(([v, l, n]) => (
              <button key={v} type="button" className="ichip" aria-pressed={view === v} onClick={() => setView(v)}>
                {l} <span className="num">{n}</span>
              </button>
            ))}
          </div>
          <div className="iw-filters">
            <div className="iw-filter">
              <MultiPick id="iw-rules" label="Task" value={rules} options={ruleOptions} onChange={setRules} empty="Every task" search />
            </div>
            <div className="iw-filter">
              <MultiPick id="iw-status" label="SLA status" value={sts} options={Object.values(STANDING)} onChange={setSts} empty="Any SLA status" />
            </div>
            {filtered && (
              <button type="button" className="btn btn--link" onClick={() => (setRules([]), setSts([]))}>
                Clear filters
              </button>
            )}
          </div>
        </div>
        {list.length ? (
          narrow ? (
            <ul className="fw-cards">
              {pg.rows.map((t) => (
                <li key={t.id} className="fw-card">
                  <div className="fw-card__top">
                    <Pill s={standingOf(t)} />
                    {menuOf(t).length > 0 && <MoreMenu id={`fw-m-${t.id}`} label={`More for ${t.title}`} items={menuOf(t)} />}
                  </div>
                  {title(t)}
                  <span className="iw-sub">
                    {t.rp} · {ruleLabel(t)} · {slaLine(t)}
                  </span>
                  <div className="fw-card__foot">
                    <span className="iw-muted fw-card__q">{t.queue}</span>
                    {who(t)}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="stab-wrap">
              <table className="itab iw-tab fw-tab">
                <colgroup>
                  <col />
                  <col className="fw-c-rec" />
                  <col className="fw-c-who" />
                  <col className="iw-c-n" />
                  <col className="iw-c-sla" />
                  <col className="fw-c-act" />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">Task</th>
                    <th scope="col">About</th>
                    <th scope="col">Assigned to</th>
                    <th scope="col">
                      Waiting<span className="th-unit">working time</span>
                    </th>
                    <th scope="col">SLA</th>
                    <th scope="col">
                      <span className="vh">More</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((t) => (
                    <tr key={t.id} className={t.id === openId ? 'is-ticked' : ''}>
                      <td>
                        {title(t)}
                        <span className="iw-sub">
                          {ruleLabel(t)} · {t.queue} · <span className="num">{t.rule}</span>
                        </span>
                      </td>
                      <td>
                        {t.link && onOpenLink ? (
                          <button type="button" className="btn btn--link iw-reclink" onClick={() => onOpenLink(t.link!)}>
                            {t.rp}
                            <span className="vh"> (open the {t.link.kind === 'ip' ? 'institution partner' : t.link.kind === 'rp' ? 'RP' : t.link.kind})</span>
                          </button>
                        ) : (
                          t.rp
                        )}
                      </td>
                      <td>{who(t)}</td>
                      <td className="num iw-nowrap">{whShort(t.waited)}</td>
                      <td>
                        <Pill s={standingOf(t)} />
                        <span className="iw-sub">{slaLine(t)}</span>
                      </td>
                      <td className="iw-acts">{menuOf(t).length > 0 && <MoreMenu id={`fw-m-${t.id}`} label={`More for ${t.title}`} items={menuOf(t)} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="iw-empty-box">
            <p className="iw-empty-t">{filtered ? 'No tasks match these filters.' : view === 'free' ? 'Nothing waiting to be picked up' : view === 'mine' ? 'Nothing assigned to you' : view === 'done' ? 'Nothing completed yet' : 'No open tasks'}</p>
            {!filtered && <p className="iw-muted">A task appears here the moment a task rule’s condition holds, and closes when it no longer does.</p>}
          </div>
        )}
        {list.length > 0 && <Pager pg={pg} what="tasks" />}
      </section>
      <Sheet
        open={!!current && !!panel}
        onClose={() => setOpenId(null)}
        wide
        className="iform fw-panel"
        title={current?.title ?? ''}
        sub={
          current ? (
            <span className="fw-panel__meta">
              <Pill s={standingOf(current)} />
              <span>{slaLine(current)}</span>
              <span aria-hidden="true">·</span>
              <span>{current.queue}</span>
              <span aria-hidden="true">·</span>
              <span>{current.assignee ? `Assigned to ${current.assignee === ME ? 'you' : current.assignee}` : 'Not assigned'}</span>
            </span>
          ) : undefined
        }
        footer={
          current ? (
            <div className="asf fw-panel__foot">
              <div className="asf__acts">
                {panel?.open && (
                  <Button variant="secondary" iconRight={<Icon name="arrowRight" size={16} />} onClick={() => (setOpenId(null), panel.open!.go())}>
                    {panel.open.label}
                  </Button>
                )}
                {!current.done && !viewOnly && !current.assignee && inQueue(current.queue) && <Button onClick={() => pickUp(current)}>Pick up</Button>}
                {!current.done && !viewOnly && current.assignee === ME && current.canComplete && (
                  <Button onClick={() => (completer.start(current), setOpenId(null))}>{current.closes?.replace(/^Done: the person marks (it )?/, '').replace(/^./, (c) => c.toUpperCase()) || 'Mark as completed'}</Button>
                )}
              </div>
            </div>
          ) : undefined
        }
      >
        {current && (
          <>
            {current.closes && (
              <p className="fw-panel__closes">
                <Icon name="info" size={16} />
                <span>
                  <span className="iw-strong iw-inline">Closes when:</span> {current.closes.replace(/^Done: /, '').replace(/^./, (c) => c.toUpperCase())}
                </span>
              </p>
            )}
            {panel?.body}
          </>
        )}
      </Sheet>
      <AssignSheet tasks={assigning} onClose={() => setAssigning(null)} onSave={assign} />
      {completer.dialog}
      <Toast t={toast} onClose={() => setToast(null)} />
    </div>
  );
}

/** Assign one task, or several, to someone in its queue (the leader marked). */
function AssignSheet({ tasks, onClose, onSave }: { tasks: IwTask[] | null; onClose: () => void; onSave: (ids: string[], who: string) => void }) {
  const [who, setWho] = useState('');
  const one = tasks?.length === 1 ? tasks[0] : null;
  useEffect(() => setWho(one?.assignee ?? ''), [tasks]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = tasks?.length ?? 0;
  const re = !!one?.assignee;
  const qnames = [...new Set((tasks ?? []).map((t) => t.queue))];
  const qname = qnames.length === 1 ? qnames[0] : qnames.join(', ');
  const qteam = qnames.length === 1 && TEAM_OF[qnames[0]] ? TEAM_OF[qnames[0]] : { leader: '', team: TEAM };
  return (
    <Sheet
      open={!!tasks}
      onClose={onClose}
      center
      className="iform iw-sheet"
      title={one ? (re ? 'Reassign task' : 'Assign task') : `Assign ${n} tasks`}
      sub={one ? one.title : 'To one person. Only these tasks move.'}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={!who || (!!one && who === one.assignee)} onClick={() => tasks && onSave(tasks.map((t) => t.id), who)}>
              {re ? 'Reassign' : 'Assign'}
            </Button>
          </div>
        </div>
      }
    >
      <Field id="iw-who" label={`People in ${qname}`} required>
        <SearchPick id="iw-who" label={`People in ${qname}`} value={who} placeholder="Search for a person" options={[...new Set([qteam.leader, ...qteam.team])].filter(Boolean).map((p) => ({ value: p, label: p === qteam.leader ? `${p} (leader)` : p === GSP_USER.name ? `${p} (you)` : p }))} onChange={setWho} />
      </Field>
    </Sheet>
  );
}
