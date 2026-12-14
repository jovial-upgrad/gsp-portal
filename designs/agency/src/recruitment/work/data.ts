/**
 * My work in GSP · Recruitment: this role's own copy of the page (Nesil, 5 and 6 Nov). Since 9 Nov (Jovial) its queue, leader
 * and people are GSP · Admin's seeded queue, and every task is made by a task rule from the seeded records (see
 * admin/data/mywork.ts): its title is the rule's task, its ID is shown under it, and a late task is simply Breached.
 * A queue no rule sends work to has no tasks. Times are working hours (9 a working day).
 */
import { queueWork } from '../../admin/data/mywork';
export type IwTask = { id: string; title: string; rule: string; ruleName?: string; rp: string; region: string; queue: string; assignee: string; waited: number; sla: number; due: number; cal?: string; canComplete: boolean; done?: boolean; note?: string };

/** The queue as GSP · Admin seeds it (9 Nov), and the tasks its task rules make from the seeded records. */
const WORK = queueWork('India Recruitment');
export const QUEUE = WORK.queue;
export const LEADER = WORK.leader;
export const TEAM = WORK.team;

// QA round 3 (B7): one SLA clock for every role, from when the task's SLA runs out (admin/data/mywork.ts)
export { STANDING, slaLine, whShort, whText, type Standing } from '../../admin/data/mywork';
import { taskStanding } from '../../admin/data/mywork';
export const standingOf = (t: { sla: number; waited: number; due: number; done?: boolean; cal?: string }) => taskStanding(t);

export const sampleIwTasks = (): IwTask[] => 
  WORK.tasks.map((t) => ({ id: t.id, title: t.title, rule: t.rule, rp: t.about, region: t.region, queue: QUEUE, assignee: t.assignee, waited: t.waited, sla: t.sla, due: t.due, cal: t.cal, canComplete: t.canComplete, ruleName: t.ruleName }));
