import { motion, useReducedMotion } from 'motion/react';
import { Icon, type IconName } from '../../components/Icon';
import { isOpen, ownerOf, type AppOwner, type Application } from '../../data/applications';
import { stagesOf, type Stage } from '../data/records';
import { COURSE_STATUSES, UNI_STATUSES } from '../data/catalogue';
import { OWNER_WORD_NEUTRAL } from '../applications/owners';
import { TILES } from './InstitutionPartners';
import type { Db } from '../data/store';
import type { Section } from '../portal/model';

const ease = [0.2, 0.8, 0.2, 1] as const;

type Tone = 'bad' | 'warn';
type Stat = { key: Section; icon: IconName; label: string; n: number; parts: [string, number, Tone?][] };
/** Which breakdowns are worth a colour: an agreement ending or ended, a university setting up, a draft course. */
const STAGE_TONE: Partial<Record<Stage, Tone>> = { ending: 'warn', ended: 'bad' };
const UNI_TONE: Partial<Record<string, Tone>> = { 'Setting up': 'warn' };
const COURSE_TONE: Partial<Record<string, Tone>> = { Draft: 'warn' };
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * GSP · Institution's Home, first (Jovial, 3 Dec, from Nesil's 23 Nov): where the team's records stand, as four cards
 * (institution partners, universities, courses, open applications), each with its breakdown and opening its page. The
 * queue comes after, as Tasks. Every word is the records' own: the partner tiles' names, the university and course
 * statuses, and who has an application.
 */
export function Overview({ db, apps, go }: { db: Db; apps: Application[]; go: (s: Section) => void }) {
  const reduce = useReducedMotion();
  const live = db.ips.filter((p) => !stagesOf(p).includes('closed'));
  const openApps = apps.filter(isOpen);
  const owners: AppOwner[] = ['gsp', 'you', 'uni'];
  const stats: Stat[] = [
    { key: 'ips', icon: 'briefcase', label: 'Institution partners', n: live.length, parts: TILES.filter((t) => t.key !== 'closed').map((t) => [lower(t.label), live.filter((p) => stagesOf(p).includes(t.key)).length, STAGE_TONE[t.key]]) },
    { key: 'universities', icon: 'building', label: 'Universities', n: db.unis.length, parts: UNI_STATUSES.map((s) => [lower(s), db.unis.filter((u) => u.status === s).length, UNI_TONE[s]]) },
    { key: 'catalogue', icon: 'cap', label: 'Courses', n: db.courses.length, parts: COURSE_STATUSES.map((s) => [lower(s), db.courses.filter((c) => c.status === s).length, COURSE_TONE[s]]) },
    { key: 'applications', icon: 'doc', label: 'Open applications', n: openApps.length, parts: owners.map((o) => [lower(OWNER_WORD_NEUTRAL[o]), openApps.filter((a) => ownerOf(a) === o).length]) },
  ];

  return (
    <motion.div className="iover" initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease }}>
      <section className="iover__stats" aria-label="Where things stand">
        {stats.map((s) => (
          <button key={s.key} type="button" className="card iover__stat" onClick={() => go(s.key)}>
            <span className="iover__label">
              <Icon name={s.icon} size={18} />
              {s.label}
              <Icon name="chevronRight" size={16} className="iover__go" />
            </span>
            <span className="iover__n num">{s.n.toLocaleString('en-GB')}</span>
            <span className="iover__parts">
              {s.parts
                .filter(([, n], i) => n > 0 || i === 0)
                .map(([t, n, tone]) => (
                  <span key={t} className={`iover__part ${tone && n ? `is-${tone}` : ''}`}>
                    <span className="num">{n.toLocaleString('en-GB')}</span> {t}
                  </span>
                ))}
            </span>
          </button>
        ))}
      </section>
    </motion.div>
  );
}
