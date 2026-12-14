import { useEffect, useMemo, useState } from 'react';
import type { Application } from '../../data/applications';
import { Button } from '../../components/Button';
import { Toast, type ToastMsg } from '../../components/Toast';
import { Sheet } from '../../components/Sheet';
import { useCompleteTask } from '../../components/CompleteTask';
import { Checkbox, Field } from '../../components/forms';
import { MultiPick } from '../../components/MultiPick';
import { SearchPick } from '../../institution/records/SearchPick';
import { Pager, usePaged } from '../../admin/config/parts';
import { useNarrow } from '../../components/useNarrow';
import { AssigneeSelect, QueueFilter, WorkCard, assignedText, useMoved } from '../../components/work/Assignee';
import { canSetAssignee, queueMembers } from '../../admin/data/mywork';
import { LEADER, ME, QUEUE, STANDING, TEAM, slaLine, whText, liveGwTasks, sampleGwTasks, sampleGwWaits, standingOf, whShort, type GwTask, type Standing } from './data';
import './work.css';

type View = 'mine' | 'team' | 'waiting';

const Pill = ({ s }: { s: Standing }) => <span className={`gw-pill gw-pill--${s}`}>{STANDING[s]}</span>;


/**
 * My work, GSP · Admissions (Nesil, 5 Nov; after the reference): the same page as GSP · Admin's My Work, this role's
 * own copy, in sentence case. Freddy's tiles, then **Assigned to me**, **My team** (every task in India Admissions)
 * and **Waiting on others**. A task's record is its application (GSP number, university, region); its SLA pauses
 * while the RP answers a request. Tick tasks to assign them together.
 */
export function MyWork({ apps, onReassignApp }: { apps?: Application[]; onReassignApp?: (id: string, who: string) => void } = {}) {
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const say = (title: string, text?: string) => setToast({ key: Date.now(), title, text, icon: 'check', tone: 'ok' });
  const narrow = useNarrow();
  const [moved, flash] = useMoved();
  // 19 Nov (Jovial): with the portal's applications the tasks follow them (an application reassigned on its record moves
  // here); what this page changes itself (completed, a task that isn't an application's) is kept over them
  const [own, setOwn] = useState<Record<string, Partial<GwTask>>>({});
  const made = useMemo(() => (apps ? liveGwTasks(apps) : sampleGwTasks()), [apps]);
  const tasks = useMemo(() => made.map((t) => ({ ...t, ...Object.fromEntries(Object.entries(own[t.id] ?? {}).filter(([, v]) => v !== undefined)) })), [made, own]);
  const setTasks = (fn: (ts: GwTask[]) => GwTask[]) => {
    const next = fn(tasks);
    setOwn((o) => {
      const n = { ...o };
      next.forEach((t, i) => {
        if (t !== tasks[i]) n[t.id] = { ...n[t.id], done: t.done, note: t.note, assignee: t.assignee };
      });
      return n;
    });
  };
  // Q36 (Jovial, 10 Nov): a Done rule's task completes with a click; any other completes early with a note
  const completer = useCompleteTask((id, note) => {
    const t = tasks.find((x) => x.id === id);
    setTasks((ts) => ts.map((x) => (x.id === id ? { ...x, done: true, note } : x)));
    if (t) say(`Completed: ${t.title}.`);
  });
  const [waits] = useState(sampleGwWaits);
  const [view, setView] = useState<View>('mine');
  // Jovial, 3 Dec: one queue filter, All my queues or one of the queues this person is in
  const [queue, setQueue] = useState('');
  const [sts, setSts] = useState<string[]>([]);
  const [whos, setWhos] = useState<string[]>([]);
  const [ticked, setTicked] = useState<string[]>([]);
  const [assigning, setAssigning] = useState<GwTask[] | null>(null);
  const NOONE = 'Not assigned';
  const open = tasks.filter((t) => !t.done);
  const mine = open.filter((t) => t.assignee === ME);
  /** Soonest due first (a breached task is past due). */
  const left = (t: GwTask) => t.due;
  const base = view === 'mine' ? tasks.filter((t) => t.assignee === ME) : tasks;
  const list = base
    .filter((t) => (sts.length ? sts.includes(STANDING[standingOf(t)]) : !t.done))
    .filter((t) => !queue || t.queue === queue)
    .filter((t) => view !== 'team' || !whos.length || whos.includes(t.assignee || NOONE))
    // breached first, then soonest due; completed last
    .sort((a, b) => Number(!!a.done) - Number(!!b.done) || left(a) - left(b));
  const keys = [view, queue, sts.join(), whos.join()];
  const pg = usePaged(list, keys);
  const wpg = usePaged(waits, [view]);
  useEffect(() => setTicked([]), keys); // eslint-disable-line react-hooks/exhaustive-deps
  const tickable = list.filter((t) => !t.done).map((t) => t.id);
  const allTicked = tickable.length > 0 && tickable.every((id) => ticked.includes(id));
  const late = mine.filter((t) => standingOf(t) === 'late').length;
  const soon = mine.filter((t) => standingOf(t) === 'soon').length;
  const filtered = (queue ? 1 : 0) + sts.length + whos.length > 0;
  const allQueues = [...new Set([QUEUE, ...tasks.map((t) => t.queue)])];
  const myQueues = allQueues.filter((q) => canSetAssignee(q, ME));
  const assign = (ids: string[], who: string) => {
    // an application's task reassigns the application: every task it has goes with it (and the record shows it)
    // back to Unassigned leaves the application's officer as it is; only this task is unassigned
    const appIds = who && apps && onReassignApp ? new Set(tasks.filter((t) => ids.includes(t.id) && apps.some((a) => a.id === t.ref)).map((t) => t.ref)) : new Set<string>();
    appIds.forEach((id) => onReassignApp!(id, who));
    if (appIds.size) setOwn((o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, tasks.some((t) => t.id === k && appIds.has(t.ref)) ? { ...v, assignee: undefined } : v])));
    setTasks((ts) => ts.map((x) => (ids.includes(x.id) && !appIds.has(x.ref) ? { ...x, assignee: who } : x)));
    const one = ids.length === 1 ? tasks.find((t) => t.id === ids[0]) : undefined;
    if (one) say(assignedText(who, ME), one.title);
    else say(`${ids.length} tasks assigned to ${who}.`);
    setTicked([]);
    setAssigning(null);
  };
  // Jovial, 3 Dec: anyone in the task's queue sets who has it, to anyone in the queue (or back to Unassigned); an
  // application's task moves the application with it, as Assign did (19 Nov)
  const who = (t: GwTask, as?: 'name' | 'link') => {
    const crew = queueMembers(t.queue);
    return <AssigneeSelect id={`gw-who-${t.id}`} task={t.title} value={t.assignee} people={crew.names} lead={crew.lead} queue={t.queue} me={ME} onChange={(v) => (assign([t.id], v), flash(t.id))} readOnly={!!t.done || !canSetAssignee(t.queue, ME)} as={as} />;
  };
  const tick = (t: GwTask) => (
    <Checkbox id={`gw-tick-${t.id}`} checked={ticked.includes(t.id)} onChange={(on) => setTicked((x) => (on ? [...x, t.id] : x.filter((y) => y !== t.id)))}>
      <span className="vh">Tick {t.title}</span>
    </Checkbox>
  );
  const complete = (t: GwTask) =>
    !t.done && t.assignee === ME ? (
      <button type="button" className="btn btn--link gw-complete" onClick={() => completer.start(t)}>
        Mark as completed<span className="vh"> {t.title}</span>
      </button>
    ) : null;
  return (
    <div className="ipage gw">
      <header className="gw-head">
        <h1 className="gw-title">My work</h1>
        <p className="gw-lead">Tasks waiting on you and your team, soonest due first.</p>
      </header>
      <div className="gw-tiles" role="group" aria-label="Your work">
        {(
          [
            [mine.length, 'Assigned to me', late ? `${late} breached` : 'None breached', ''],
            [soon, 'Due soon', 'Yours, within a working day', ''],
            [late, 'Breached', 'Yours, past the SLA', late ? 'is-bad' : ''],
          ] as [number, string, string, string][]
        ).map(([n, k, sub, cls]) => (
          <div key={k} className={`card gw-tile ${cls}`}>
            <span className="gw-tile__n num">{n}</span>
            <span className="gw-tile__k">{k}</span>
            <span className="gw-tile__sub">{sub}</span>
          </div>
        ))}
      </div>
      <div className="card gw-list">
        <div className="gw-tools">
          <div className="gw-views" role="group" aria-label="Show">
            {(
              [
                ['mine', 'Assigned to me', mine.length],
                ['team', 'My team', open.length],
                ['waiting', 'Waiting on others', waits.length],
              ] as [View, string, number][]
            ).map(([v, l, n]) => (
              <button key={v} type="button" className="ichip" aria-pressed={view === v} onClick={() => setView(v)}>
                {l} <span className="num">{n}</span>
              </button>
            ))}
          </div>
          {view !== 'waiting' && (
            <div className="gw-filters">
              <div className="gw-filter">
                <QueueFilter id="gw-queue" value={queue} queues={myQueues.length ? myQueues : allQueues} count={(q) => open.filter((t) => (view !== 'mine' || t.assignee === ME) && (!q || t.queue === q)).length} onChange={setQueue} />
              </div>
              <div className="gw-filter">
                <MultiPick id="gw-status" label="SLA status" value={sts} options={Object.values(STANDING)} onChange={setSts} empty="Any SLA status" />
              </div>
              {view === 'team' && (
                <div className="gw-filter">
                  <MultiPick id="gw-assigned" label="Assigned to" value={whos} options={[NOONE, ...TEAM]} onChange={setWhos} empty="Anyone" search />
                </div>
              )}
              {filtered && (
                <button type="button" className="btn btn--link" onClick={() => (setQueue(''), setSts([]), setWhos([]))}>
                  Clear filters
                </button>
              )}
            </div>
          )}
        </div>
        {view === 'waiting' ? (
          <>
            <div className="stab-wrap">
              <table className="itab gw-tab gw-tab--wait">
                <thead>
                  <tr>
                    <th scope="col">Record</th>
                    <th scope="col">Waiting on</th>
                    <th scope="col">For</th>
                    <th scope="col">Since</th>
                    <th scope="col">Timer</th>
                  </tr>
                </thead>
                <tbody>
                  {wpg.rows.map((w) => {
                    const s: Standing | null = w.left === null ? null : w.left < 0 ? 'late' : w.left <= 9 ? 'soon' : 'track';
                    return (
                      <tr key={w.id}>
                        <td>
                          <span className="gw-strong">
                            {w.student} · <span className="num">{w.ref}</span>
                          </span>
                          <span className="gw-sub">
                            {w.uni} · {w.status}
                          </span>
                        </td>
                        <td>{w.on}</td>
                        <td>{w.what}</td>
                        <td className="num gw-nowrap">{whShort(w.since)}</td>
                        <td>
                          {s ? (
                            <>
                              <Pill s={s} />
                              <span className="gw-sub">{w.left! < 0 ? `Late by ${whText(w.left!)}: a chase task is raised` : `Due in ${whText(w.left!)}`}</span>
                            </>
                          ) : (
                            <span className="gw-muted">No timer</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pager pg={wpg} what="records" />
          </>
        ) : list.length ? (
          <>
            {ticked.length > 0 && (
              <div className="gw-bulk" role="status">
                <span>
                  <span className="num gw-strong gw-inline">{ticked.length}</span> ticked
                </span>
                <Button size="sm" onClick={() => setAssigning(tasks.filter((t) => ticked.includes(t.id)))}>
                  Assign {ticked.length}
                </Button>
                <button type="button" className="btn btn--link" onClick={() => setTicked([])}>
                  Clear
                </button>
              </div>
            )}
            {narrow ? (
              <ul className="wkc-list">
                {pg.rows.map((t) => (
                  <WorkCard
                    key={t.id}
                    ticked={ticked.includes(t.id)}
                    moved={moved === t.id}
                    top={
                      <>
                        {!t.done && tick(t)}
                        <Pill s={standingOf(t)} />
                      </>
                    }
                    title={<p className="wkc__t">{t.title}</p>}
                    sub={`${t.ref} · ${t.uni} · ${t.ruleName ?? t.rule} · ${slaLine(t)}`}
                    queue={t.queue}
                    assignee={who(t, 'name')}
                    acts={<>{who(t, 'link')}{complete(t)}</>}
                  />
                ))}
              </ul>
            ) : (
              <div className="stab-wrap">
                <table className="itab gw-tab">
                  <colgroup>
                    <col className="gw-c-tick" />
                    <col />
                    <col className="gw-c-rec" />
                    <col className="gw-c-q" />
                    <col className="gw-c-who" />
                    <col className="gw-c-n" />
                    <col className="gw-c-sla" />
                    <col className="gw-c-act" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col" className="gw-tick">
                        <Checkbox id="gw-tick-all" checked={allTicked} onChange={(on) => setTicked(on ? tickable : [])}>
                          <span className="vh">Tick all {tickable.length} tasks</span>
                        </Checkbox>
                      </th>
                      <th scope="col">Task</th>
                      <th scope="col">Record</th>
                      <th scope="col">Queue</th>
                      <th scope="col">Assigned to</th>
                      <th scope="col">
                        Waiting<span className="th-unit">working time</span>
                      </th>
                      <th scope="col">SLA</th>
                      <th scope="col">
                        <span className="vh">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pg.rows.map((t) => (
                      <tr key={t.id} className={`${ticked.includes(t.id) ? 'is-ticked' : ''} ${moved === t.id ? 'wk-moved' : ''}`}>
                        <td className="gw-tick">{!t.done && tick(t)}</td>
                        <td>
                          <span className="gw-strong">{t.title}</span>
                          <span className="gw-sub">
                            {t.ruleName ?? t.rule}
                          </span>
                        </td>
                        <td>
                          <span className="num">{t.ref}</span>
                          <span className="gw-sub">
                            {t.uni} · {t.region}
                          </span>
                        </td>
                        <td>{t.queue}</td>
                        <td>{who(t, 'name')}</td>
                        <td className="num gw-nowrap">{whShort(t.waited)}</td>
                        <td>
                          <Pill s={standingOf(t)} />
                          <span className="gw-sub">{slaLine(t)}</span>
                        </td>
                        <td className="gw-acts">{who(t, 'link')}{complete(t)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pager pg={pg} what="tasks" />
          </>
        ) : (
          <div className="gw-muted gw-empty">
            {filtered ? (
              <p>No tasks match these filters.</p>
            ) : (
              <>
                <p className="gw-strong">{view === 'mine' ? 'Nothing assigned to you' : 'No open tasks'}</p>
                <p>New tasks appear here when a task rule fires.</p>
              </>
            )}
          </div>
        )}
      </div>
      <AssignSheet tasks={assigning} onClose={() => setAssigning(null)} onSave={assign} />
      {completer.dialog}
      <Toast t={toast} onClose={() => setToast(null)} />
    </div>
  );
}

/** Assign one task, or the ticked ones, to someone in India Admissions (the leader marked). */
function AssignSheet({ tasks, onClose, onSave }: { tasks: GwTask[] | null; onClose: () => void; onSave: (ids: string[], who: string) => void }) {
  const [who, setWho] = useState('');
  const one = tasks?.length === 1 ? tasks[0] : null;
  useEffect(() => setWho(one?.assignee ?? ''), [tasks]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = tasks?.length ?? 0;
  const re = !!one?.assignee;
  return (
    <Sheet
      open={!!tasks}
      onClose={onClose}
      center
      className="iform gw-sheet"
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
      <Field id="gw-who" label={`People in ${QUEUE}`} required>
        <SearchPick id="gw-who" label={`People in ${QUEUE}`} value={who} placeholder="Search for a person" options={TEAM.map((p) => ({ value: p, label: p === LEADER ? `${p} (leader)` : p === ME ? `${p} (you)` : p }))} onChange={setWho} />
      </Field>
    </Sheet>
  );
}
