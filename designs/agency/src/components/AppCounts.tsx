import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { STATUS, STATUS_ORDER, courseOf, statusText, type Application, type StatusKey } from '../data/applications';
import { sampleAppCountGroups, type AppCountGroup } from '../admin/data/config';
import { fullName, type Student } from '../data/students';
import { Sheet } from './Sheet';
import { Button } from './Button';
import { Icon } from './Icon';
import { downloadCsv } from '../institution/records/parts';
import { HOME_RP } from '../institution/rps';

/**
 * The portal's applications, for the counts on an RP's, an institution partner's and a university's page (Suman and
 * Jovial, 18 Nov). Each portal publishes the list it holds; the counts read it, so they follow every change.
 */
let list: Application[] = [];
/** S22: the students behind them, so a list of applications can name each student. */
let people: Pick<Student, 'id' | 'first' | 'last' | 'oneName'>[] = [];
const subs = new Set<() => void>();
export const usePublishApps = (apps: Application[], students: Pick<Student, 'id' | 'first' | 'last' | 'oneName'>[] = []) =>
  useEffect(() => {
    list = apps;
    people = students;
    subs.forEach((f) => f());
  }, [apps, students]);
const useStudentList = () => useSyncExternalStore((cb) => (subs.add(cb), () => subs.delete(cb)), () => people);
/** The portal's applications as last published (My work and an application's allocation read them too). */
export const useAppList = () => useSyncExternalStore((cb) => (subs.add(cb), () => subs.delete(cb)), () => list);

/**
 * Which group an application falls in: closed, or the last group whose first status it has reached. A side branch
 * (a refund, a document asked again) counts where its stage starts, not after the status it's listed behind.
 */
export function groupOf(a: Application, groups: AppCountGroup[]): string | undefined {
  if (a.status === 'closed') return groups.find((g) => g.closed)?.label;
  const def = STATUS[a.status as StatusKey];
  const at = def?.branch ? STATUS_ORDER.findIndex((k) => STATUS[k].stage === def.stage) : STATUS_ORDER.indexOf(a.status as StatusKey);
  let hit: string | undefined;
  groups.filter((g) => !g.closed).forEach((g) => {
    if (!g.from || STATUS_ORDER.indexOf(g.from as StatusKey) <= at) hit = g.label;
  });
  return hit;
}

/** The groups and the applications in each, for the applications `match` picks (all time). */
export function useAppCounts(match: (a: Application) => boolean) {
  const apps = useAppList();
  const groups = useMemo(sampleAppCountGroups, []);
  const by = useMemo(() => {
    const m = new Map<string, Application[]>(groups.map((g) => [g.label, []]));
    apps.filter(match).forEach((a) => {
      const g = groupOf(a, groups);
      if (g) m.get(g)!.push(a);
    });
    return m;
  }, [apps, match, groups]);
  return { groups, by };
}

/**
 * The applications behind a count (Finance, 2 Dec: a count goes through to its applications), newest first; each opens
 * its application when the page can open one.
 */
/** An application's own address (R501), to open it from a list or a CSV. */
export const appHref = (id: string) => `#home/applications/${id}`;
const appUrl = (id: string) => `${location.href.split('#')[0]}${appHref(id)}`;
export function AppListSheet({ title, apps, onClose, onOpenApp }: { title: string | null; apps: Application[]; onClose: () => void; onOpenApp?: (id: string) => void }) {
  const list = [...apps].sort((a, b) => b.since - a.since);
  const students = useStudentList();
  const nameOf = (id: string) => {
    const st = students.find((x) => x.id === id);
    return st ? fullName(st as Student) : '';
  };
  // Suman and Jovial, 8 Dec: the list by status downloads as a CSV, each application with a link that opens it
  const csv = () =>
    downloadCsv(`${(title ?? 'applications').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`, [
      ['Student', 'Application', 'Link', 'RP', 'Course', 'University', 'Intake', 'Status'],
      ...list.map((a) => {
        const c = courseOf(a);
        return [nameOf(a.studentId), a.id, appUrl(a.id), a.rp ?? HOME_RP, c.name, c.uni.name, a.intake, statusText(a)];
      }),
    ]);
  return (
    <Sheet
      open={!!title}
      onClose={onClose}
      title={`${title ?? ''}: ${list.length} ${list.length === 1 ? 'application' : 'applications'}`}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" iconLeft={<Icon name="download" size={18} />} onClick={csv} disabled={!list.length}>
              Export CSV
            </Button>
          </div>
        </div>
      }
    >
      <ul className="appcounts__list">
        {list.map((a) => {
          const c = courseOf(a);
          const body = (
            <>
              <span className="iw-strong">
                {nameOf(a.studentId) || a.id}
                {nameOf(a.studentId) && <span className="appcounts__id num"> · {a.id}</span>}
              </span>
              <span className="iw-sub">
                {c.name} · {c.uni.name} · {a.intake} · {statusText(a)}
              </span>
            </>
          );
          return (
            <li key={a.id}>
              {onOpenApp ? (
                <button
                  type="button"
                  className="appcounts__open"
                  onClick={() => {
                    onClose();
                    onOpenApp(a.id);
                  }}
                >
                  {body}
                  <span className="vh"> (open the application)</span>
                </button>
              ) : (
                // Suman, 8 Dec: a listed application always opens, by its own address
                <a className="appcounts__open" href={appHref(a.id)} onClick={() => onClose()}>
                  {body}
                  <span className="vh"> (open the application)</span>
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

/**
 * Four counts, each opening the applications behind it, on one slim line (Jovial, 18 Nov: the record's details show
 * without scrolling). `match`: the applications this page is about; `facts`: other counts shown first on the line;
 * `onOpenApp`: a listed application opens (Finance, 2 Dec).
 */
export function AppCounts({ id, match, facts = [], onOpenApp }: { id: string; match: (a: Application) => boolean; facts?: (readonly [string, number])[]; onOpenApp?: (id: string) => void }) {
  const { groups, by } = useAppCounts(match);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <div className="card appstrip" role="group" aria-label="Applications" id={id}>
        {facts.map(([k, n]) => (
          <p key={k} className="appstrip__i">
            <span className="appstrip__n num">{n.toLocaleString('en-GB')}</span> {k}
          </p>
        ))}
        <span className="appstrip__t">Applications by where they are</span>
        {groups.map((g) => (
          <button key={g.label} type="button" id={`${id}-${g.label.replace(/\W+/g, '-').toLowerCase()}`} className="appstrip__i appstrip__btn" onClick={() => setOpen(g.label)} disabled={!by.get(g.label)?.length} title={`Open the ${g.label.toLowerCase()} applications`}>
            <span className="appstrip__n num">{(by.get(g.label)?.length ?? 0).toLocaleString('en-GB')}</span> {g.label}
          </button>
        ))}
      </div>
      <AppListSheet title={open} apps={open ? by.get(open) ?? [] : []} onClose={() => setOpen(null)} onOpenApp={onOpenApp} />
    </>
  );
}
