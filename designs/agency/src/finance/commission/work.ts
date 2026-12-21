/**
 * Commission work for Finance's two queues (Jovial, 17 Nov, after the Finance demo): what each commission task rule's
 * condition holds for, read from the commission lines as the engine works them out. Institution partner work (raise
 * invoices, chase overdue, fix exceptions) is one task per IP; RP work (request, check, pay, recover) one per RP. Each
 * hit carries `keep`, the IP or RP it's about, so the same person keeps it (the rule's sharing "One person per IP or
 * RP"). Nothing here is written by hand: no line, no task.
 */
import type { Application } from '../../data/applications';
import type { Student } from '../../data/students';
import { compute, settleAll, type Tx } from './engine';
import { ACTION_FROM, CHASE, EXCEPTIONS, RP_INVOICE_STATES, TO_RECOVER, type CommState } from './model';
import { ctxOf, ctxUnis, enrolmentsOf, ipName } from './store';

/** The commission task rules this module answers, and what each is about. */
import { COMM_RULES } from './model';
export { COMM_RULES };
export type CommRuleKey = keyof typeof COMM_RULES;
export const commRuleOf = (code: string) => (Object.keys(COMM_RULES) as CommRuleKey[]).find((k) => COMM_RULES[k] === code);

/** 1 Dec: the line statuses each rule's task opens Commission lines on (none: To do's worklists, for exceptions and RP invoices to check). */
export const TASK_STATUSES: Record<CommRuleKey, readonly string[] | null> = { raise: ACTION_FROM.raise, chase: CHASE, fix: null, request: ACTION_FROM.request, check: null, pay: ACTION_FROM.pay, recover: [TO_RECOVER], rpfix: null, window: null, lapsed: null, primary: null, withdrew: null };
/**
 * Jovial with the commissions team, 2 Dec: the rules whose task is worked in My work itself (its panel lists what to do,
 * with the actions), rather than by opening Commission lines filtered.
 */
export const IN_PANEL: readonly CommRuleKey[] = ['fix', 'check', 'recover', 'rpfix', 'window', 'lapsed', 'primary', 'withdrew'];
/** The setup problems T88 makes a task of, by university ('No terms' is T81; 'RP terms not in force' is T103). */
export const UNI_SETUP = EXCEPTIONS.filter((x) => x.fix !== 'rps' && x.type !== 'No terms').map((x) => x.type);

export type CommHit = { key: string; since: number; ref: string; about: string; keep: string; vars: Record<string, string>; /** What it's about, for the task's panel: the lines (or the applications held). */ txs?: string[]; apps?: string[] };

const at0 = (iso: string) => new Date(`${(iso || '').slice(0, 10) || '2026-01-01'}T09:30`).getTime();
// no clock starts before commissions went live on the portal (Settings)
let live = 0;
const at = (iso: string) => Math.max(at0(iso), live);
const earliest = (xs: string[]) => xs.filter(Boolean).sort()[0] ?? '';
const lines = (n: number) => `${n} ${n === 1 ? 'line' : 'lines'}`;

/** The lines as the engine works them out for these records (the same path Commission lines takes). */
const CACHE = new WeakMap<CommState, WeakMap<Application[], { today?: string; res: ReturnType<typeof compute> }>>();
export function commLines(comm: CommState, apps: Application[], students: Pick<Student, 'id' | 'first' | 'last' | 'oneName'>[], today?: string) {
  // every rule reads the same lines: work them out once per records
  const hit = CACHE.get(comm)?.get(apps);
  if (hit && hit.today === today) return hit.res;
  const res = commLines0(comm, apps, students, today);
  if (!CACHE.has(comm)) CACHE.set(comm, new WeakMap());
  CACHE.get(comm)!.set(apps, { today, res });
  return res;
}
function commLines0(comm: CommState, apps: Application[], students: Pick<Student, 'id' | 'first' | 'last' | 'oneName'>[], today?: string) {
  const ctx = ctxOf(today);
  const extra = enrolmentsOf(apps, students);
  return compute(settleAll(comm, ctx, extra), ctx, extra);
}

/** Each commission rule's condition: one hit per IP (University → GSP work) or per RP (GSP → RP work). */
export function commHits(code: string, comm: CommState, apps: Application[], students: Pick<Student, 'id' | 'first' | 'last' | 'oneName'>[], today?: string, /** the rule's own number: T105's days reach the lines through ctxOf (claimSoon) */ _param?: number): CommHit[] {
  const k = commRuleOf(code);
  if (!k) return [];
  live = comm.settings.liveFrom ? at0(comm.settings.liveFrom) : 0;
  const res = commLines(comm, apps, students, today);
  const unis = ctxUnis();
  const ipOfUni = (uni: string) => unis.find((u) => u.id === uni)?.ip || `uni:${uni}`;
  const ipLabel = (ip: string, uniNameOf: string) => (ip.startsWith('uni:') ? uniNameOf : ipName(ip) || uniNameOf);
  const byIp = (txs: Tx[], date: (t: Tx) => string, rule: CommRuleKey) => {
    const m = new Map<string, Tx[]>();
    txs.forEach((t) => m.set(ipOfUni(t.uni), [...(m.get(ipOfUni(t.uni)) ?? []), t]));
    return [...m.entries()].map(([ip, xs]): CommHit => {
      const name = ipLabel(ip, xs[0].uniName);
      return { key: `${rule}-${ip}`, since: at(earliest(xs.map(date))), ref: name, about: name, keep: `ip:${ip}`, vars: { IP: name, lines: lines(xs.length) }, txs: xs.map((t) => t.id) };
    });
  };
  const byRp = (txs: { rp: string; rpName: string; date: string; id?: string }[], rule: CommRuleKey) => {
    const m = new Map<string, { rp: string; rpName: string; date: string; id?: string }[]>();
    txs.forEach((t) => m.set(t.rp, [...(m.get(t.rp) ?? []), t]));
    return [...m.entries()].map(([rp, xs]): CommHit => ({ key: `${rule}-${rp}`, since: at(earliest(xs.map((x) => x.date))), ref: xs[0].rpName, about: xs[0].rpName, keep: `rp:${rp}`, vars: { RP: xs[0].rpName, lines: lines(xs.length) }, txs: xs.map((x) => x.id ?? '').filter(Boolean) }));
  };
  const uni = res.txs.filter((t) => t.side === 'uni');
  const rp = res.txs.filter((t) => t.side === 'rp');
  const has = (list: readonly string[], t: Tx) => list.includes(t.status);
  switch (k) {
    case 'raise':
      return byIp(uni.filter((t) => has(ACTION_FROM.raise, t)), (t) => t.trigger, k);
    case 'chase':
      return byIp(uni.filter((t) => has(CHASE, t)), (t) => t.due, k);
    case 'fix': {
      // Jovial, 2 Dec: one task per university and setup problem, saying what to fix
      const enrolled = new Map(res.apps.map((a) => [a.app, a]));
      const xs = res.exceptions.filter((x) => (UNI_SETUP as readonly string[]).includes(x.type)).map((x) => ({ x, a: enrolled.get(x.app) })).filter((v) => v.a);
      const m = new Map<string, typeof xs>();
      xs.forEach((v) => m.set(`${v.a!.uni}|${v.x.type}`, [...(m.get(`${v.a!.uni}|${v.x.type}`) ?? []), v]));
      return [...m.entries()].map(([key, vs]): CommHit => {
        const { a, x } = vs[0];
        const n = vs.length;
        return { key: `${k}-${key.replace('|', '-').replace(/\s+/g, '-').toLowerCase()}`, since: at(earliest(vs.map((v) => v.a!.enrolled))), ref: a!.uniName, about: a!.uniName, keep: `ip:uni:${a!.uni}`, vars: { university: a!.uniName, problem: x.type.toLowerCase(), lines: `${n} ${n === 1 ? 'application' : 'applications'}` }, apps: vs.map((v) => v.x.app) };
      });
    }
    case 'rpfix': {
      // Jovial, 2 Dec: an RP whose terms don't cover an intake: one task per RP
      const enrolled = new Map(res.apps.map((a) => [a.app, a]));
      const xs = res.exceptions.filter((x) => x.type === 'RP terms not in force').map((x) => ({ x, a: enrolled.get(x.app) })).filter((v) => v.a);
      const m = new Map<string, typeof xs>();
      xs.forEach((v) => m.set(v.a!.rp, [...(m.get(v.a!.rp) ?? []), v]));
      return [...m.entries()].map(([rpId, vs]): CommHit => {
        const nm = rp.find((t) => t.rp === rpId)?.rpName ?? uni.find((t) => t.rp === rpId)?.rpName ?? rpId;
        const n = vs.length;
        return { key: `${k}-${rpId}`, since: at(earliest(vs.map((v) => v.a!.enrolled))), ref: nm, about: nm, keep: `rp:${rpId}`, vars: { RP: nm, problem: 'its terms aren’t in force for the intake', lines: `${n} ${n === 1 ? 'application' : 'applications'}` }, apps: vs.map((v) => v.x.app) };
      });
    }
    case 'window': {
      // Jovial, 2 Dec: a line not invoiced yet whose invoice window (R105) closes within the rule's days
      // the engine's flag (claimSoon), worked out with this rule's days (ctxOf reads them), so the line window's
      // "Invoice window ends" tag and this task always agree
      // Jovial, 3 Dec: the task starts when the line comes inside the rule's days (the window's end less them), not on
      // the day the window closes, so it shows while there's still time to invoice
      return byIp(
        uni.filter((t) => !!t.claimSoon && [...ACTION_FROM.raise, 'Expected'].includes(t.status)),
        (t) => (t.claimEnds ? new Date(Date.parse(t.claimEnds) - (_param ?? ctxOf(today).claimWarnDays ?? 0) * 864e5).toISOString().slice(0, 10) : ''),
        k,
      );
    }
    case 'lapsed':
      // Jovial, 3 Dec: a university line past its invoice window (R105) and still not invoiced: the engine's flag
      // (claimLapsed), the same one the line shows, so the task and the line always agree
      return byIp(
        uni.filter((t) => !!t.claimLapsed),
        (t) => t.claimEnds ?? '',
        k,
      );
    case 'request':
      return byRp(rp.filter((t) => has(ACTION_FROM.request, t)).map((t) => ({ rp: t.rp, rpName: t.rpName, date: t.trigger, id: t.id })), k);
    case 'check': {
      const toCheck = comm.rpInvoices.filter((i) => i.state === RP_INVOICE_STATES[0]);
      return byRp(toCheck.map((i) => ({ rp: i.rp, rpName: rp.find((t) => t.rp === i.rp)?.rpName ?? i.rp, date: new Date(i.at).toISOString().slice(0, 10) })), k);
    }
    case 'pay':
      return byRp(rp.filter((t) => has(ACTION_FROM.pay, t)).map((t) => ({ rp: t.rp, rpName: t.rpName, date: t.due || t.trigger, id: t.id })), k);
    case 'primary': {
      // Jovial, 15 Dec 13:44: the student's primary application changed and the old one (now additional) still has
      // invoiced lines: Finance raises the credit note by hand. One task per application; it ends when none is left.
      const extra = enrolmentsOf(apps, students);
      const notPrimary = new Set(extra.filter((e) => typeof e.only === 'string' && e.only.startsWith('Not the student’s primary')).map((e) => e.app));
      const by = new Map<string, Tx[]>();
      uni.filter((t) => notPrimary.has(t.app) && !!t.invoice && (ACTION_FROM.record as readonly string[]).includes(t.status) && !t.credited && !t.adjusts).forEach((t) => by.set(t.app, [...(by.get(t.app) ?? []), t]));
      return [...by.entries()].map(([app, xs]): CommHit => ({ key: `${k}-${app}`, since: at(earliest(xs.map((t) => t.trigger))), ref: app, about: xs[0].uniName, keep: `ip:${ipOfUni(xs[0].uni)}`, vars: { app, student: xs[0].student, university: xs[0].uniName, lines: lines(xs.length) }, txs: xs.map((t) => t.id) }));
    }
    case 'withdrew': {
      // Jovial, 21 Dec (R756, replaces R644): a student withdrew before an invoiced line's date and nothing credited it:
      // Finance reviews the lines and raises a credit note by hand if the university won't pay. One task per application;
      // it ends when each line is credited, paid or marked Not payable.
      const by = new Map<string, Tx[]>();
      uni.filter((t) => !!t.withdrewWhy).forEach((t) => by.set(t.app, [...(by.get(t.app) ?? []), t]));
      return [...by.entries()].map(([app, xs]): CommHit => ({ key: `${k}-${app}`, since: at((comm.withdrawals ?? []).find((w) => w.app === app)?.date ?? earliest(xs.map((t) => t.trigger))), ref: app, about: xs[0].uniName, keep: `ip:${ipOfUni(xs[0].uni)}`, vars: { app, student: xs[0].student, university: xs[0].uniName, lines: lines(xs.length) }, txs: xs.map((t) => t.id) }));
    }
    case 'recover':
      return byRp(rp.filter((t) => t.status === TO_RECOVER).map((t) => ({ rp: t.rp, rpName: t.rpName, date: t.trigger, id: t.id })), k);
  }
}
