import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { SelectMenu } from '../../components/SelectMenu';
import { TextInput } from '../../components/forms';
import { PageHead } from '../../institution/records/parts';
import { useViewOnly } from '../../proto/viewOnly';
import { dayText } from './targets';
import { fmt } from './shared';
import { FY_START } from './leadership';
import { saveSettings, useSettings, useSettingsLog, type DashSettings } from './settings';
import { STEPS } from './data';
import { TX_TYPES } from '../../finance/commission/model';
import { RP_STATUSES } from '../../institution/data/records';
import { cfgIfBuilt } from '../data/cfg';

/**
 * Dashboards › Dashboard settings (Nesil, 10 Dec; Jovial's design guide and the reference video, 9 Dec): what every
 * dashboard counts with. Simpler than the reference: four sections, each setting one row (what it is and where it's
 * used on the left, the value and its unit on the right), the bands drawn as a bar so the numbers read as ranges, one
 * Save for the page, and the changes logged as sentences rather than raw values.
 */

type Key = keyof DashSettings;
type Def = {
  key: Key;
  label: string;
  help: string;
  used: string;
  kind: 'num' | 'chips' | 'select' | 'toggles';
  unit?: string;
  /** A currency before the number, or the setting that names it. */
  money?: string | Key;
  min?: number;
  max?: number;
  /** The choices, read from their data when the page draws (never a fixed list). */
  options?: () => string[];
  /** Draw the bands as a bar. */
  bar?: string;
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Jovial, 15 Dec: every choice comes from its data: the commission model's line types, the RP statuses, the journey's
// statuses, and the currencies Admin › Currency exchange keeps
const LINE_TYPES = () => [...TX_TYPES];
const RP_STATES = () => [...RP_STATUSES];
const STEP_STATUSES = () => STEPS.map((x) => x.status as string);
const CURRENCIES = () => [...new Set(['AUD', ...(cfgIfBuilt()?.fx ?? []).flatMap((w) => w.rows.map((r) => r.code)), 'INR'])];
const MONTH_NAMES = () => MONTHS;
const SECTIONS: { id: string; title: string; lead: string; defs: (Def | 'fy')[] }[] = [
  {
    id: 'wait',
    title: 'Waiting and ageing',
    lead: 'When an application counts as idle, and how ages are grouped.',
    defs: [
      { key: 'idleDays', label: 'Idle after', help: 'An application with no change for this long counts as idle.', used: 'Overview, Admissions, Sales', kind: 'num', unit: 'days', min: 1, max: 90 },
      { key: 'idleSteps', label: 'Idle filter choices', help: 'The choices in the Idle filter.', used: 'Admissions › Pipeline & ageing', kind: 'chips', unit: 'days' },
      { key: 'ageBuckets', label: 'Age bands', help: 'Where each age band starts. The last band is open-ended.', used: 'Admissions › Pipeline & ageing', kind: 'chips', unit: 'days', bar: 'days' },
      { key: 'deadlineWindows', label: 'Deadline report windows', help: 'How far ahead the deadline report can look.', used: 'Admissions › Reports', kind: 'chips', unit: 'days' },
    ],
  },
  {
    id: 'ranges',
    title: 'Ranges and windows',
    lead: 'How far back each chart and report looks.',
    defs: [
      { key: 'docBands', label: 'Document bands', help: 'Where each band of pending documents starts.', used: 'Admissions › Pre-submission', kind: 'chips', unit: 'documents', bar: 'documents' },
      { key: 'rpTrackerMonths', label: 'RP tracker months', help: 'Months named one by one before “earlier”.', used: 'Sales › RP tracker', kind: 'num', unit: 'months', min: 1, max: 6 },
      { key: 'overviewDays', label: 'Overview daily chart', help: 'Days on the daily chart.', used: 'Overview', kind: 'num', unit: 'days', min: 7, max: 180 },
      { key: 'overviewWeeks', label: 'Overview weekly chart', help: 'Weeks on the weekly chart.', used: 'Overview', kind: 'num', unit: 'weeks', min: 4, max: 104 },
      { key: 'genDays', label: 'App generation, by day', help: 'Days shown when App generation is by day, and the days its headline counts.', used: 'Sales › App generation', kind: 'num', unit: 'days', min: 7, max: 90 },
      { key: 'genWeeks', label: 'App generation, by week', help: 'Weeks shown when it’s by week.', used: 'Sales › App generation', kind: 'num', unit: 'weeks', min: 4, max: 52 },
      { key: 'genMonths', label: 'App generation, by month', help: 'Months shown when it’s by month.', used: 'Sales › App generation', kind: 'num', unit: 'months', min: 3, max: 24 },
      { key: 'countryWeeks', label: 'Country report weeks', help: 'Weeks the weekly applications card opens on.', used: 'Leadership › Country report', kind: 'num', unit: 'weeks', min: 4, max: 26 },
      { key: 'activeMonths', label: 'Active RPs', help: 'An RP is active if it sent an application in this time; a registered RP that didn’t is quiet.', used: 'Leadership › Leadership pack', kind: 'num', unit: 'months', min: 1, max: 24 },
    ],
  },
  {
    id: 'periods',
    title: 'Periods, targets and incentives',
    lead: 'The year, the targets and what counts towards an incentive.',
    defs: [
      'fy',
      { key: 'templateFrom', label: 'Next year’s template from', help: 'When Targets starts offering next year’s template.', used: 'Targets', kind: 'select', options: MONTH_NAMES },
      { key: 'priorityShare', label: 'Priority IP share target', help: 'At or above it, a region’s priority share reads bold.', used: 'Leadership › Leadership pack', kind: 'num', unit: '%', min: 0, max: 100 },
      { key: 'incentiveCurrency', label: 'Incentive currency', help: 'The currency incentives are paid in.', used: 'Sales › Potential to earn', kind: 'select', options: CURRENCIES },
      { key: 'incentivePer', label: 'Incentive per admission', help: 'Paid for each admission in a period.', used: 'Sales › Potential to earn', kind: 'num', money: 'incentiveCurrency', min: 0, max: 1_000_000 },
      { key: 'admissionMeans', label: 'Counts as an admission', help: 'The step an application must reach to count.', used: 'Sales › Potential to earn', kind: 'select', options: STEP_STATUSES },
      { key: 'registeredStatuses', label: 'Registered RP statuses', help: 'The partner statuses that count as registered.', used: 'Leadership › Leadership pack', kind: 'toggles', options: RP_STATES },
      { key: 'forecastMonths', label: 'Forecast learns from', help: 'The forecasts learn from the applications that finished (enrolled or closed) in this time.', used: 'Leadership, Sales › Potential to earn', kind: 'num', unit: 'months', min: 1, max: 24 },
    ],
  },
  {
    id: 'finance',
    title: 'Finance',
    lead: 'What the Finance dashboard counts.',
    defs: [
      { key: 'financeWindow', label: 'Analysis window', help: 'Paid lines from this far back.', used: 'Finance', kind: 'num', unit: 'months', min: 1, max: 36 },
      { key: 'goodGp', label: 'Good gross profit a student', help: 'At or above it, gross profit a student reads bold.', used: 'Finance', kind: 'num', money: 'AUD', min: 0, max: 100_000 },
      { key: 'directTypes', label: 'Direct commission', help: 'Line types counted as direct commission; the rest are bonus and additional.', used: 'Finance, Leadership', kind: 'toggles', options: LINE_TYPES },
      { key: 'rpCostTypes', label: 'RP cost of sales', help: 'RP line types counted in RP cost of sales.', used: 'Finance, Leadership', kind: 'toggles', options: LINE_TYPES },
      { key: 'optionalType', label: 'Can be left out', help: 'The line type Finance’s tick can leave out of RP cost of sales %.', used: 'Finance › IP analysis', kind: 'select', options: LINE_TYPES },
    ],
  },
];
const DEFS = SECTIONS.flatMap((s) => s.defs.filter((d): d is Def => d !== 'fy'));

/** A setting's value as a sentence part: "5 days", "AUD 1,400", "3, 5, 7 days", "February". */
function show(d: Def, s: DashSettings): string {
  const v = s[d.key];
  if (d.key === 'templateFrom') return MONTHS[v as number];
  if (Array.isArray(v)) return d.kind === 'chips' ? `${(v as number[]).join(', ')} ${d.unit}` : (v as string[]).join(', ') || 'none';
  if (typeof v === 'number') {
    const cur = d.money ? (d.money in s ? String(s[d.money as Key]) : d.money) : '';
    return cur ? `${cur} ${fmt(v)}` : d.unit === '%' ? `${v}%` : `${fmt(v)} ${d.unit}`;
  }
  return String(v);
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function DashSettingsPage({ me, say, openAccess }: { me: string; say: (t: string) => void; /** GSP · Admin only: Permission Roles, its Dashboards tab. */ openAccess?: () => void }) {
  // 14 Dec: a role with View reads the settings; nothing to change
  const ro = useViewOnly();
  const saved = useSettings();
  const log = useSettingsLog();
  const [draft, setDraft] = useState<DashSettings>(saved);
  const changed = DEFS.filter((d) => !same(draft[d.key], saved[d.key]));
  const set = <K extends Key>(k: K, v: DashSettings[K]) => setDraft((x) => ({ ...x, [k]: v }));
  // the section being read is highlighted in the index: the last one whose top has passed a third of the way down
  const [current, setCurrent] = useState(SECTIONS[0].id);
  const lock = useRef(0);
  useEffect(() => {
    const ids = [...SECTIONS.map((x) => x.id), 'log'];
    const onScroll = () => {
      if (Date.now() < lock.current) return;
      const line = window.innerHeight / 3;
      let on = ids[0];
      for (const id of ids) {
        const el = document.getElementById(`dse-${id}`);
        if (el && el.getBoundingClientRect().top <= line) on = id;
      }
      // at the bottom, the last section is the one being read
      const last = document.getElementById('dse-log');
      if (last && last.getBoundingClientRect().bottom <= window.innerHeight + 2) on = 'log';
      setCurrent(on);
    };
    document.addEventListener('scroll', onScroll, true);
    onScroll();
    return () => document.removeEventListener('scroll', onScroll, true);
  }, []);
  const jump = (id: string) => {
    setCurrent(id);
    // hold the picked one while the smooth scroll runs
    lock.current = Date.now() + 700;
    document.getElementById(`dse-${id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  return (
    <div className="ipage dov dse">
      <PageHead title="Dashboard settings" lead={ro ? 'What every dashboard counts with. GSP · Admin changes them.' : 'What every dashboard counts with. A change shows on every dashboard at once.'} />
      {openAccess && !ro && <div className="dse__access" id="dse-access">
        <Icon name="key" size={20} />
        <p>Who sees which dashboard, and which of its tabs, is set in Permission Roles › Dashboards.</p>
        <Button variant="secondary" size="sm" iconRight={<Icon name="arrowRight" size={16} />} onClick={openAccess}>
          Open dashboard access
        </Button>
      </div>}
      <div className="dse__layout">
        <nav className="dse__index" aria-label="Settings sections">
          <ol>
            {[...SECTIONS, { id: 'log', title: 'Logs', defs: [] }].map((s) => {
              const n = s.defs.filter((d) => d !== 'fy' && changed.includes(d)).length;
              return (
                <li key={s.id}>
                  <button type="button" aria-current={current === s.id ? 'true' : undefined} onClick={() => jump(s.id)}>
                    {s.title}
                    {n > 0 && <span className="dse__dot" aria-label={`${n} unsaved`} />}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
        <div className="dse__main">
          {SECTIONS.map((sec) => (
            <section key={sec.id} className="card dov__unis dse__card" id={`dse-${sec.id}`} aria-labelledby={`dse-${sec.id}-h`}>
              <div className="dov__uhead">
                <div>
                  <h2 className="dov__h" id={`dse-${sec.id}-h`}>
                    {sec.title}
                  </h2>
                  <p className="dov__clead">{sec.lead}</p>
                </div>
              </div>
              <ul className="dse__rows">
                {sec.defs.map((d) =>
                  d === 'fy' ? (
                    <li key="fy" className="dse__row">
                      <div className="dse__what">
                        <span className="dse__label" id="dse-fy-l">
                          Financial year starts
                        </span>
                        <span className="dse__help">Set in Finance › Setup, for every page that counts by year.</span>
                      </div>
                      <div className="dse__val">
                        <span className="dse__fixed" aria-labelledby="dse-fy-l">
                          <Icon name="lock" size={16} />
                          {MONTHS[FY_START]}
                        </span>
                      </div>
                    </li>
                  ) : (
                    <li key={d.key} className={`dse__row${changed.includes(d) ? ' is-changed' : ''}`}>
                      <div className="dse__what">
                        <label className="dse__label" htmlFor={`dse-${d.key}`} id={`dse-${d.key}-l`}>
                          {d.label}
                        </label>
                        <span className="dse__help">{d.help}</span>
                        <span className="dse__used">Used on {d.used}</span>
                      </div>
                      <div className="dse__val">
                        {ro ? <span className="dse__ro num">{show(d, saved)}</span> : <Control d={d} s={draft} set={set} />}
                        {d.bar && <Bands starts={draft[d.key] as number[]} unit={d.bar} />}
                      </div>
                    </li>
                  ),
                )}
              </ul>
            </section>
          ))}
          <section className="card dov__unis dse__card" id="dse-log" aria-labelledby="dse-log-h">
            <div className="dov__uhead">
              <div>
                <h2 className="dov__h" id="dse-log-h">
                  Logs
                </h2>
                <p className="dov__clead">Every save, newest first.</p>
              </div>
            </div>
            <ol className="dtg__log">
              {log.map((l) => (
                <li key={l.id}>
                  <span className="dtg__logwhen">
                    {dayText(l.at.slice(0, 10))}, {l.at.slice(11, 16)}
                  </span>
                  <span className="dtg__logt">
                    <strong>{l.who}</strong> changed {l.lines.length === 1 ? l.lines[0] : `${l.lines.length} settings`}
                    {l.lines.length > 1 && (
                      <ul className="dse__loglines">
                        {l.lines.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
      {changed.length > 0 && !ro && (
        <div className="dse__bar" role="region" aria-label="Unsaved changes" id="dse-bar">
          <span>
            <strong className="num">{changed.length}</strong> unsaved {changed.length === 1 ? 'change' : 'changes'}
          </span>
          <Button variant="secondary" onClick={() => setDraft(saved)}>
            Discard
          </Button>
          <Button
            iconLeft={<Icon name="check" size={16} />}
            onClick={() => {
              const lines = changed.map((d) => `${d.label}: ${show(d, saved)} → ${show(d, draft)}`);
              saveSettings(draft, me, lines);
              say(`${changed.length} ${changed.length === 1 ? 'setting' : 'settings'} saved. Every dashboard counts with ${changed.length === 1 ? 'it' : 'them'} now.`);
            }}
          >
            Save settings
          </Button>
        </div>
      )}
    </div>
  );
}

function Control({ d, s, set }: { d: Def; s: DashSettings; set: <K extends Key>(k: K, v: DashSettings[K]) => void }) {
  const v = s[d.key];
  if (d.kind === 'num') {
    const cur = d.money ? (d.money in s ? String(s[d.money as Key]) : d.money) : null;
    return <NumField id={`dse-${d.key}`} value={v as number} min={d.min ?? 0} max={d.max ?? 9999} unit={d.unit} prefix={cur} onChange={(n) => set(d.key, n as never)} />;
  }
  if (d.kind === 'select') {
    const opts = d.options!();
    const val = d.key === 'templateFrom' ? MONTHS[v as number] : String(v);
    return (
      <div className="dse__select">
        <SelectMenu id={`dse-${d.key}`} label={d.label} value={val} options={opts.map((o) => ({ value: o, label: o }))} onChange={(o) => set(d.key, (d.key === 'templateFrom' ? MONTHS.indexOf(o) : o) as never)} />
      </div>
    );
  }
  if (d.kind === 'toggles') {
    const on = v as string[];
    return (
      <div className="dse__toggles" role="group" aria-labelledby={`dse-${d.key}-l`} id={`dse-${d.key}`}>
        {d.options!().map((o) => {
          const pressed = on.includes(o);
          const last = pressed && on.length === 1;
          return (
            <button key={o} type="button" className="dse__tog" aria-pressed={pressed} disabled={last} title={last ? 'Keep at least one' : undefined} onClick={() => set(d.key, (pressed ? on.filter((x) => x !== o) : d.options!().filter((x) => x === o || on.includes(x))) as never)}>
              {pressed && <Icon name="check" size={14} />}
              {o}
            </button>
          );
        })}
      </div>
    );
  }
  return <Chips id={`dse-${d.key}`} label={d.label} values={v as number[]} unit={d.unit!} onChange={(x) => set(d.key, x as never)} />;
}

/** A whole number with its unit; out of range, it says so and keeps the last good value. */
function NumField({ id, value, min, max, unit, prefix, onChange }: { id: string; value: number; min: number; max: number; unit?: string; prefix?: string | null; onChange: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? String(value);
  const n = Number(shown.replace(/,/g, ''));
  const bad = shown.trim() === '' || !Number.isInteger(n) || n < min || n > max;
  return (
    <div className="dse__num">
      <div className={`dse__numbox${bad ? ' is-bad' : ''}`}>
        {prefix && <span className="dse__unit">{prefix}</span>}
        <TextInput
          id={id}
          inputMode="numeric"
          value={shown}
          invalid={bad}
          aria-describedby={bad ? `${id}-err` : undefined}
          onChange={(e) => {
            setText(e.target.value);
            const x = Number(e.target.value.replace(/,/g, ''));
            if (e.target.value.trim() !== '' && Number.isInteger(x) && x >= min && x <= max) onChange(x);
          }}
          onBlur={() => !bad && setText(null)}
        />
        {unit && <span className="dse__unit">{unit}</span>}
      </div>
      {bad && (
        <span className="dse__err" id={`${id}-err`}>
          A whole number from {fmt(min)} to {fmt(max)}
        </span>
      )}
    </div>
  );
}

/** Numbers as chips, kept in order: × takes one away (at least one stays); type a number and press Enter to add it. */
function Chips({ id, label, values, unit, onChange }: { id: string; label: string; values: number[]; unit: string; onChange: (v: number[]) => void }) {
  const [add, setAdd] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const put = () => {
    const n = Number(add);
    if (!add.trim()) return;
    if (!Number.isInteger(n) || n < 0 || n > 999) return setErr('A whole number from 0 to 999');
    if (values.includes(n)) return setErr(`${n} is already there`);
    onChange([...values, n].sort((a, b) => a - b));
    setAdd('');
    setErr(null);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      put();
    }
  };
  return (
    <div className="dse__chipsw">
      <ul className="dse__chips" aria-label={`${label}, in ${unit}`}>
        {values.map((n) => (
          <li key={n} className="dse__chip">
            <span className="num">{n}</span>
            <button type="button" aria-label={`Remove ${n} ${unit}`} disabled={values.length === 1} onClick={() => onChange(values.filter((x) => x !== n))}>
              <Icon name="close" size={12} />
            </button>
          </li>
        ))}
        <li className="dse__chipadd">
          <TextInput id={id} aria-label={`Add to ${label}`} inputMode="numeric" placeholder="Add" value={add} onChange={(e) => (setAdd(e.target.value), setErr(null))} onKeyDown={onKey} onBlur={put} />
        </li>
      </ul>
      <span className={err ? 'dse__err' : 'dse__unitline'}>{err ?? unit}</span>
    </div>
  );
}

/** Bands from where each starts: 0, 3, 6 → 0–2, 3–5, 6+; drawn as a bar from calm to strong. */
function Bands({ starts, unit }: { starts: number[]; unit: string }) {
  const bands = starts.map((s, i) => (i === starts.length - 1 ? `${s}+` : starts[i + 1] - 1 === s ? `${s}` : `${s}–${starts[i + 1] - 1}`));
  return (
    <div className="dse__bands" aria-label={`Bands: ${bands.join(', ')} ${unit}`}>
      {bands.map((b, i) => (
        <span key={b} className="dse__band" style={{ ['--k' as string]: starts.length > 1 ? i / (starts.length - 1) : 0 }}>
          <span className="num">{b}</span>
        </span>
      ))}
    </div>
  );
}
