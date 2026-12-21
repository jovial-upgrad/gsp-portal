import { useEffect, useRef, useState } from 'react';
import type { Application } from '../../data/applications';
import type { Member, Student } from '../../data/students';
import type { RecordTab } from '../students/StudentRecord';
import { AppList, NEW_LIST, type ListState } from './AppList';
import { AppDetail, type AppTab } from './AppDetail';
import { NewApplication, type NewSeed } from './NewApplication';
import './applications.css';

export type AppsStart = { key: string; open?: string; tab?: AppTab; add?: NewSeed | true };

/**
 * Applications: the list of every application with who has it and what's next, one application's page,
 * and the sheet that starts a new one. GSP Assist runs through all three: a brief of what needs the
 * agency, eligibility before applying, documents read before GSP sees them, and a chat with GSP.
 */
export function Applications({
  apps,
  setApps,
  students,
  setStudents,
  team,
  me,
  nationality,
  start,
  navKey,
  scrollTop,
  onOpenStudent,
  onFindCourses,
  writer,
  agency,
}: {
  apps: Application[];
  setApps: (fn: (l: Application[]) => Application[]) => void;
  students: Student[];
  setStudents: (fn: (l: Student[]) => Student[]) => void;
  team: Member[];
  me: string;
  /** The agency's country, which a new student starts with. */
  nationality: string;
  start?: AppsStart;
  navKey: number;
  scrollTop: () => void;
  onOpenStudent: (id: string, tab?: RecordTab) => void;
  onFindCourses: () => void;
  /** Q-C10 (21 Dec): a Master Partner's user writing on its RP's behalf: their own name and the Master Partner's, for the chat. */
  writer?: { name: string; mp: string };
  /** The agency the portal is for (its own applications carry no `rp`): N3's line in Logs names it. */
  agency?: string;
}) {
  const [list, setList] = useState<ListState>(NEW_LIST);
  const [openId, setOpenId] = useState<string | null>(start?.open ?? null);
  const [tab, setTab] = useState<AppTab>(start?.tab ?? 'chat');
  // the sheet stays mounted while it closes, so it can animate out; a new key starts it fresh
  const [add, setAddState] = useState<{ key: number; open: boolean; seed?: NewSeed }>(() => (start?.add ? { key: 1, open: true, seed: start.add === true ? undefined : start.add } : { key: 0, open: false }));
  const setAdd = (v: { key: number; seed?: NewSeed } | null) => setAddState((p) => (v ? { ...v, open: true } : { ...p, open: false }));
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!start) return;
    setOpenId(start.open ?? null);
    setTab(start.tab ?? 'chat');
    setAdd(start.add ? { key: Date.now(), seed: start.add === true ? undefined : start.add } : null);
  }, [start?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  // the sidebar's link back to the list closes what's open; opening this page on a record (from elsewhere) doesn't
  const seenNav = useRef(navKey);
  useEffect(() => {
    if (navKey === seenNav.current) return;
    seenNav.current = navKey;
    setOpenId(null);
  }, [navKey]);

  const open = apps.find((a) => a.id === openId) ?? null;
  const openApp = (id: string, t: AppTab = 'chat') => {
    setOpenId(id);
    setTab(t);
    scrollTop();
  };

  return (
    <div className="stu apps">
      {open ? (
        <AppDetail
          a={open}
          s={students.find((s) => s.id === open.studentId)!}
          team={team}
          me={me}
          writer={writer}
          agency={agency}
          tab={tab}
          setTab={setTab}
          update={(fn) => setApps((l) => l.map((x) => (x.id === open.id ? fn(x) : x)))}
          studentApps={apps.filter((x) => x.studentId === open.studentId)}
          updateStudent={(fn) => setStudents((l) => l.map((x) => (x.id === open.studentId ? fn(x) : x)))}
          onBack={() => {
            setOpenId(null);
            scrollTop();
          }}
          onOpenStudent={onOpenStudent}
          say={setMsg}
          onOpenApp={(id) => openApp(id)}
        />
      ) : (
        <AppList apps={apps} students={students} team={team} st={list} set={setList} onOpen={openApp} onAdd={() => setAdd({ key: Date.now() })} onFindCourses={onFindCourses} say={setMsg} />
      )}

      <p className="vh" role="status" aria-live="polite">
        {msg}
      </p>

      {add.key > 0 && (
        <NewApplication
          key={add.key}
          open={add.open}
          seed={add.seed}
          students={students}
          setStudents={setStudents}
          team={team}
          nationality={nationality}
          apps={apps}
          me={me}
          onClose={() => setAdd(null)}
          onOpenStudent={(id, t) => {
            setAdd(null);
            onOpenStudent(id, t);
          }}
          onCreate={(a) => {
            setApps((l) => [a, ...l]);
            setMsg(`${a.id} started.`);
          }}
          onOpenApp={(id) => {
            setAdd(null);
            openApp(id);
          }}
        />
      )}
    </div>
  );
}
