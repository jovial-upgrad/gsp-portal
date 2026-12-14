import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useNarrow } from '../../components/useNarrow';
import { useViewOnly } from '../../proto/viewOnly';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { MoreMenu } from '../../components/MoreMenu';
import { Toast, type ToastMsg } from '../../components/Toast';
import { Sheet } from '../../components/Sheet';
import { useCompleteTask } from '../../components/CompleteTask';
import { MultiPick } from '../../components/MultiPick';
import { AssigneeSelect, QueueFilter, WorkCard, assignedText, useMoved } from '../../components/work/Assignee';
import { Pager, usePaged } from '../../admin/config/parts';
import { canSetAssignee, queueMembers } from '../../admin/data/mywork';
import { QUEUES, STANDING, TEAM_OF, slaLine, editTask, onTaskEdits, sampleIwTasks, standingOf, taskEdits, whShort, type IwTask, type Standing } from './data';
import { GSP_USER } from '../../institution/user';
import type { WorkStart } from './Home';
import '../../institution/work/work.css';
import './mywork.css';

/** Unassigned (up for anyone in the queue), Assigned to me, All open in my queues, Completed. */
type View = 'open' | 'free' | 'mine' | 'done';

const Pill = ({ s }: { s: Standing }) => <span className={`iw-pill iw-pill--${s}`}>{STANDING[s]}</span>;



/** What a task's panel shows, from the role's portal: what it's about and the actions to work it there. */
export type TaskPanel = { body: ReactNode; /** The page that works it (Commission lines filtered, Setup…), as a secondary action. */ open?: { label: string; go: () => void } };

/**
 * My work, GSP · Finance. Jovial with the commissions team, 2 Dec: all of Finance's commission work lives here, in its
 * queues (Commissions: IP lines, Commissions: RP lines, Finance). Tasks come from the task rules, from the page's own
 * records, and land unassigned. 3 Dec (Jovial): each task's assignee is a dropdown of its queue's people (Unassigned and
 * Me first); anyone in the queue sets it to anyone, so there's no Pick up and no lead-only Assign. **Where everything is** (every line by stage) sits on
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
  const say = (title: string, text?: string) => setToast({ key: Date.now(), title, text, icon: 'check', tone: 'ok' });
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
  const [moved, flash] = useMoved();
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

  // Jovial, 3 Dec: anyone in the task's queue sets who has it, to anyone in the queue (or back to Unassigned)
  const setWho = (t: IwTask, who: string) => {
    editTask([t.id], { assignee: who });
    say(assignedText(who, ME), t.title);
    flash(t.id);
  };
  const who = (t: IwTask, where = 'row', as?: 'name' | 'link') => {
    const crew = queueMembers(t.queue);
    return <AssigneeSelect id={`fw-who-${where}-${t.id}`} task={t.title} value={t.assignee} people={crew.names} lead={crew.lead} queue={t.queue} me={ME} onChange={(v) => setWho(t, v)} readOnly={t.done || viewOnly || !canSetAssignee(t.queue, ME)} as={as} />;
  };
  /** A task's title: its panel where it has one, else the page it's about. */
  const openTask = (t: IwTask) => (panelOf?.(t) ? () => setOpenId(t.id) : (onOpen?.(t) ?? null));
  const menuOf = (t: IwTask) => [
    ...(!t.done && !viewOnly && t.assignee === ME ? [{ id: `dn-${t.id}`, label: 'Mark as completed', icon: 'check' as const, onPick: () => completer.start(t) }] : []),
    ...(t.link && onOpenLink ? [{ id: `rec-${t.id}`, label: `Open ${t.link.kind === 'ip' ? 'the institution partner' : t.link.kind === 'rp' ? 'the RP' : `the ${t.link.kind}`}`, icon: 'external' as const, onPick: () => onOpenLink(t.link!) }] : []),
  ];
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
        <p className="iw-lead">Your queues’ commission work. Set a task to Me to take it, or pass it to anyone in its queue; it closes on its own when the lines move.</p>
      </header>
      {top}
      <section className="card iw-list fw-list" aria-labelledby="fw-tasks-h">
        <div className="fw-head">
          <h2 className="fw-h" id="fw-tasks-h">
            Tasks
          </h2>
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
              <QueueFilter id="fw-queue" value={queue} queues={myQueues.length ? myQueues : QUEUES} count={(q) => all.filter((t) => !t.done && (q ? t.queue === q : !myQueues.length || myQueues.includes(t.queue))).length} onChange={setQueue} />
            </div>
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
            <ul className="wkc-list fw-cards">
              {pg.rows.map((t) => (
                <WorkCard
                  key={t.id}
                  moved={moved === t.id}
                  top={<Pill s={standingOf(t)} />}
                  menu={menuOf(t).length > 0 && <MoreMenu id={`fw-m-${t.id}`} label={`More for ${t.title}`} items={menuOf(t)} />}
                  title={title(t)}
                  sub={`${t.rp} · ${ruleLabel(t)} · ${slaLine(t)}`}
                  queue={t.queue}
                  assignee={who(t, 'row', 'name')}
                  acts={who(t, 'card', 'link')}
                />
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
                    <tr key={t.id} className={`${t.id === openId ? 'is-ticked' : ''} ${moved === t.id ? 'wk-moved' : ''}`}>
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
                      <td>{who(t, 'row', 'name')}</td>
                      <td className="num iw-nowrap">{whShort(t.waited)}</td>
                      <td>
                        <Pill s={standingOf(t)} />
                        <span className="iw-sub">{slaLine(t)}</span>
                      </td>
                      <td className="iw-acts">{who(t, 'row', 'link')}{menuOf(t).length > 0 && <MoreMenu id={`fw-m-${t.id}`} label={`More for ${t.title}`} items={menuOf(t)} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="iw-empty-box">
            <p className="iw-empty-t">{filtered ? 'No tasks match these filters.' : view === 'free' ? 'Nothing unassigned' : view === 'mine' ? 'Nothing assigned to you' : view === 'done' ? 'Nothing completed yet' : 'No open tasks'}</p>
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
              <span className="fw-panel__who">
                <span>Assigned to</span>
                {who(current, 'panel')}
              </span>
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
      {completer.dialog}
      <Toast t={toast} onClose={() => setToast(null)} />
    </div>
  );
}
