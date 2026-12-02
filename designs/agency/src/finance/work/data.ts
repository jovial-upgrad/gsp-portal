/**
 * My work in GSP · Finance: this role's own copy of the page (Nesil, 5 and 6 Nov). Since 9 Nov (Jovial) its queue, leader
 * and people are GSP · Admin's seeded queue, and every task is made by a task rule from the seeded records (see
 * admin/data/mywork.ts): its title is the rule's task, its ID is shown under it, and a late task is simply Breached.
 * A queue no rule sends work to has no tasks. Times are working hours (9 a working day).
 */
import { liveWork, queueWork, type TaskLink } from '../../admin/data/mywork';
import type { Application } from '../../data/applications';
import type { Student } from '../../data/students';
import type { CommState } from '../commission/model';
export type { TaskLink };
export type IwTask = { id: string; title: string; rule: string; rp: string; region: string; queue: string; assignee: string; waited: number; sla: number; canComplete: boolean; done?: boolean; note?: string; link?: TaskLink; ruleName?: string; closes?: string };

/**
 * The queues as GSP · Admin seeds them (9 Nov), and the tasks their task rules make from the seeded records. 17 Nov
 * (Jovial): commission work has two queues of its own, Commissions: IP lines and Commissions: RP lines, beside Finance.
 */
const WORKS = ['Finance', 'Commissions: IP lines', 'Commissions: RP lines'].map(queueWork);
const WORK = WORKS[0];
export const QUEUE = WORK.queue;
export const QUEUES = WORKS.map((w) => w.queue);
export const LEADER = WORK.leader;
export const TEAM = [...new Set(WORKS.flatMap((w) => w.team))];
/** Each queue's people, for assigning a task within its own queue. */
export const TEAM_OF: Record<string, { leader: string; team: string[] }> = Object.fromEntries(WORKS.map((w) => [w.queue, { leader: w.leader, team: w.team }]));

export type Standing = 'track' | 'soon' | 'late' | 'done';
export const STANDING: Record<Standing, string> = { track: 'On track', soon: 'Due soon', late: 'Breached', done: 'Completed' };
export const standingOf = (t: IwTask): Standing => {
  if (t.done) return 'done';
  const left = t.sla - t.waited;
  return left < 0 ? 'late' : left <= 9 ? 'soon' : 'track';
};
export const whText = (wh: number) => {
  const n = Math.abs(wh);
  if (n < 9) return `${n} working ${n === 1 ? 'hour' : 'hours'}`;
  const d = Math.round(n / 9);
  return `${d} working ${d === 1 ? 'day' : 'days'}`;
};
export const whShort = (wh: number) => (wh < 9 ? `${wh} wh` : `${Math.round(wh / 9)} wd`);
/** "Due Fri 6 Nov", counted from Thu 5 Nov 2026, 2:15 pm (4.25 working hours left today). */
export const dueDate = (left: number) => {
  const d = new Date('2026-11-05T14:15:00');
  let rest = left - 4.25;
  while (rest > 0) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) rest -= 9;
  }
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
};

export const sampleIwTasks = (): IwTask[] =>
  WORKS.flatMap((w) => w.tasks.map((t) => ({ id: t.id, title: t.title, rule: t.rule, rp: t.about, region: t.region, queue: w.queue, assignee: t.assignee, waited: t.waited, sla: t.sla, canComplete: t.canComplete, link: t.link, ruleName: t.ruleName, closes: t.closes })));

/** 2 Dec: the tasks the rules make now in Finance's queues, from the page's own records (see liveWork). */
export const liveIwTasks = (apps: Application[], students: Student[], comm: CommState): IwTask[] =>
  liveWork(apps, students, comm).flatMap((t) => {
    const w = WORKS.find((x) => x.id === t.queue);
    return w ? [{ id: t.id, title: t.title, rule: t.rule, rp: t.about, region: t.region, queue: w.queue, assignee: t.assignee, waited: t.waited, sla: t.sla, canComplete: t.canComplete, link: t.link, ruleName: t.ruleName, closes: t.closes }] : [];
  });

/**
 * What people did to tasks on this page (picked up, assigned, completed), kept while the prototype is open so it
 * survives moving between pages: the rules make the tasks, people's choices sit on top.
 */
export type TaskEdit = { assignee?: string; done?: boolean; note?: string };
let edits: Record<string, TaskEdit> = {};
const subs = new Set<() => void>();
export const taskEdits = () => edits;
export const editTask = (ids: string[], e: TaskEdit) => {
  edits = { ...edits, ...Object.fromEntries(ids.map((id) => [id, { ...edits[id], ...e }])) };
  subs.forEach((f) => f());
};
export const onTaskEdits = (f: () => void) => (subs.add(f), () => void subs.delete(f));
