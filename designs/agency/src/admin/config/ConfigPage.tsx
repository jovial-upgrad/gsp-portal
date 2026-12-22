import type { ReactNode } from 'react';
import type { ConfigSection } from '../portal/model';
import { ROLES } from '../data/config';
import type { Cfg } from '../data/cfg';
import { Regions, Permissions } from './Roles';
import { QueuesSla, TaskRules } from './Work';
import { MyWork } from './MyWork';
import { Users } from './Users';
import { Emails } from './Emails';
import { Bdm } from './Bdm';
import { Currency, LivingCosts } from './Course';
import { CourseTags, ProgramLevels } from './Catalogue';
import type { CourseRec } from '../../institution/data/catalogue';
import { Routing } from './Routing';
import { Documents } from './Documents';
import { Logs } from './Other';
import { EnglishEquivalence, GradeConversion } from './Entry';
import { GSP_USER } from '../user';
import { Closing } from './Closing';
import './config.css';

export type { Cfg };
export { useCfg, sampleCfg } from '../data/cfg';

/** What every configuration page gets. `change` saves and logs in one go (with no text, it only saves); `say` confirms it. `courses` are the
 *  Institution pages' courses, for the counts on Course Tags and Program Level Configuration. */
export type ConfigProps = {
  cfg: Cfg;
  courses: CourseRec[];
  change: (area: string, text: string, fn: (c: Cfg) => Cfg) => void;
  say: (m: string) => void;
  me: string;
};

/**
 * GSP Admin's configuration pages (Nesil, 30 Oct), one per menu item under User roles (Create roles, Sales regions,
 * Permission roles, Queues, Emails), Recruitment, Course
 * configuration, Application configuration and Other configurations. Their fields come from the PM prototype's
 * Super Admin › Settings where it has them. Every change is logged: who, when, what, on Logs.
 */
export function ConfigPage({ section, cfg, setCfg, me, say, courses }: { section: ConfigSection; cfg: Cfg; setCfg: (fn: (c: Cfg) => Cfg) => void; me: string; say: (m: string) => void; courses: CourseRec[] }) {
  const change: ConfigProps['change'] = (area, text, fn) =>
    setCfg((c) => {
      const next = fn(c);
      // no text: nothing to log as a change (Export Log logs itself as a download)
      if (!text) return next;
      const u = c.users.find((x) => x.name === me);
      return { ...next, log: [{ id: `l${Date.now()}`, at: Date.now(), who: me, email: u?.email ?? GSP_USER.email, region: u?.regions.join(', ') || 'Global', area, text, kind: 'change', role: ROLES[0] }, ...next.log] };
    });
  const p: ConfigProps = { cfg, change, say, me, courses };
  const pages: Record<ConfigSection, ReactNode> = {
    users: <Users {...p} />,
    regions: <Regions {...p} />,
    permissions: <Permissions {...p} />,
    queues: <QueuesSla {...p} />,
    tasks: <TaskRules {...p} />,
    mywork: <MyWork {...p} />,
    emails: <Emails {...p} />,
    bdm: <Bdm {...p} />,
    currency: <Currency {...p} />,
    living: <LivingCosts {...p} />,
    tags: <CourseTags {...p} />,
    levels: <ProgramLevels {...p} />,
    grades: <GradeConversion {...p} />,
    english: <EnglishEquivalence {...p} />,
    routing: <Routing {...p} />,
    documents: <Documents {...p} />,
    closing: <Closing {...p} />,
    logs: <Logs {...p} />,
  };
  return <div className="ipage cfg">{pages[section]}</div>;
}

