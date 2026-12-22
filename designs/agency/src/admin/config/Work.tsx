import { useEffect, useState } from 'react';
import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { MoreMenu } from '../../components/MoreMenu';
import { Field, SelectInput, Switch, TextInput } from '../../components/forms';
import { PageHead, RecordTabs, TabPanel } from '../../institution/records/parts';
import type { Queue } from '../data/config';
import {
  AFTER_UNITS,
  REGIONAL,
  REGION_ADMISSIONS,
  REGION_RECRUITMENT,
  RULE_CATS,
  RULE_SHARING,
  RULE_SHARINGS,
  SHARING,
  SLA_MAX,
  SLA_UNITS,
  SPAN_UNITS,
  spanShort,
  spanText,
  spansShort,
  spansText,
  whenText,
  type Destination,
  type RuleCat,
  type RuleSharing,
  type Span,
  type SpanUnit,
  type TaskRule,
} from '../data/work';
import type { ConfigProps } from './ConfigPage';
import { History, Panel } from './parts';

/** "Each region’s Admissions queue", or a queue's name. */
const destName = (to: Destination, queues: Queue[]) => REGIONAL[to]?.label ?? queues.find((q) => q.id === to)?.name ?? '—';

/** "Fewest open", or for the queue's own way, the queue's ("Fewest open, the queue’s way"). */
const sharedText = (r: Pick<TaskRule, 'sharing' | 'to'>, queues: Queue[]) => {
  if (r.sharing !== 'queue') return RULE_SHARING[r.sharing];
  const q = queues.find((x) => x.id === r.to);
  return q ? `${SHARING[q.sharing].label}, the queue’s way` : RULE_SHARING.queue;
};
/** When a rule's task starts: after a time, at an event, or at once. */
/** UI review S6/X11 (8 Dec): a task's {placeholders} read as grey chips ("university"), never raw braces. */
const tokens = (text: string) => text.split(/(\{[a-zA-Z]+\})/).map((part, i) => (/^\{[a-zA-Z]+\}$/.test(part) ? <span key={i} className="wk-tok">{part.slice(1, -1)}</span> : part));
const afterShort = (r: TaskRule) => (r.afterEvent ? r.afterEvent.replace(/^the /, '') : spanShort(r.after));
const afterText = (r: TaskRule) => (r.afterEvent ? `at ${r.afterEvent}` : r.after ? `after ${spanText(r.after)}` : 'at once');
/** The regional destination a rule group can also pick. */
const regionalFor = (r: TaskRule) => (r.record === 'Application' ? REGION_ADMISSIONS : r.record === 'RP' ? REGION_RECRUITMENT : null);

/**
 * Task Rules (Jovial, 9 Nov): the only rules that make tasks, by group in tabs with counts; one table a group (ID;
 * when, and the task; where it goes and how it's shared; when it starts; SLA; when the RP is reminded; on or off).
 * Edit opens a short pop-up. A rule that is off is greyed.
 */
export function TaskRules({ cfg, change, say }: ConfigProps) {
  const openOf = (code: string) => cfg.tasks.filter((t) => t.rule === code && !t.done).length;
  const [cat, setCat] = useState<string>('all');
  const [editing, setEditing] = useState<TaskRule | null>(null);
  const keyOf = (c: RuleCat) => `c${RULE_CATS.indexOf(c)}`;
  const shown = RULE_CATS.filter((c) => cat === 'all' || keyOf(c) === cat);
  return (
    <>
      <PageHead title="Task Rules" lead="The rules that make every task. Times count on the record’s working calendar." />
      <RecordTabs
        id="trtab"
        label="Task rules"
        tab={cat}
        setTab={setCat}
        tabs={[{ key: 'all', label: 'All', n: cfg.taskRules.length }, ...RULE_CATS.map((c) => ({ key: keyOf(c), label: c, n: cfg.taskRules.filter((r) => r.cat === c).length }))]}
      />
      <TabPanel id="trtab" tab={cat}>
        {shown.map((c) => {
          const rows = cfg.taskRules.filter((r) => r.cat === c);
          if (!rows.length) return null;
          return (
            <Panel key={c} flush title={`${c} · ${rows.length}`}>
              <div className="stab-wrap">
                <table className="itab cfg__tab wk-trules">
                  <colgroup>
                    <col className="wk-tr-code" />
                    <col className="wk-tr-when" />
                    <col className="wk-tr-to" />
                    <col className="wk-tr-n" />
                    <col className="wk-tr-n" />
                    <col className="wk-tr-n" />
                    <col className="wk-tr-on" />
                    <col className="wk-tr-act" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col">ID</th>
                      <th scope="col">When, and the task</th>
                      <th scope="col">Goes to</th>
                      <th scope="col">Starts after</th>
                      <th scope="col">SLA</th>
                      <th scope="col">RP reminded</th>
                      <th scope="col">On</th>
                      <th scope="col">
                        <span className="vh">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id} className={r.on ? '' : 'is-off'}>
                        <td className="num cfg__strong">{r.code}</td>
                        <td>
                          <span className="cfg__strong">{whenText(r)}</span>
                          <span className="cfg__sub">{tokens(r.task)}</span>
                        </td>
                        <td>
                          {destName(r.to, cfg.queues)}
                          <span className="cfg__sub">{sharedText(r, cfg.queues)}</span>
                        </td>
                        <td className="num">{afterShort(r)}</td>
                        <td className="num">{spanShort(r.sla)}</td>
                        <td className="num">{spansShort(r.remind ?? [])}</td>
                        <td>
                          <Switch
                            id={`wt-on-${r.id}`}
                            checked={r.on}
                            onChange={(on) => {
                              change('Task rules', `${r.code} ${r.name} switched ${on ? 'on' : 'off'}`, (x) => ({ ...x, taskRules: x.taskRules.map((y) => (y.id === r.id ? { ...y, on } : y)) }));
                              // Q37 (Jovial, 10 Nov): off makes no new tasks; the open ones stay until they close
                              say(on ? `${r.code} ${r.name}: on.` : `${r.code} ${r.name}: off. No new tasks; its ${openOf(r.code)} open ${openOf(r.code) === 1 ? 'task stays' : 'tasks stay'} until ${openOf(r.code) === 1 ? 'it closes' : 'they close'}.`);
                            }}
                          >
                            <span className="vh">
                              {r.code} {r.name}
                            </span>
                          </Switch>
                        </td>
                        <td className="cfg__acts">
                          {/* UI review S6/X9 (8 Dec): the three-dots menu, as every admin table */}
                          <MoreMenu id={`wt-${r.id}`} label={`More for ${r.code}`} items={[{ id: 'edit', label: 'Edit', icon: 'edit', onPick: () => setEditing(r) }]} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          );
        })}
      </TabPanel>
      <History log={cfg.log} area="Task rules" />
      <RuleSheet
        rule={editing}
        queues={cfg.queues}
        onClose={() => setEditing(null)}
        onSave={(r) => {
          const remind = r.remind?.length ? spansText(r.remind) : 'never';
          change('Task rules', `${r.code} ${r.name}: goes to ${destName(r.to, cfg.queues)}, starts ${afterText(r)}, SLA ${spanText(r.sla)}, RP reminded after ${remind}, shared to ${sharedText(r, cfg.queues)}`, (x) => ({ ...x, taskRules: x.taskRules.map((y) => (y.id === r.id ? r : y)) }));
          say(`${r.code} saved.`);
          setEditing(null);
        }}
      />
    </>
  );
}

/** A length of time, or none: a number (empty: none, unless required) and its unit. */
function SpanField({ id, label, value, unit, units, onValue, onUnit, required, error, hint, many }: { id: string; label: string; value: string; unit: SpanUnit; units: SpanUnit[]; onValue: (v: string) => void; onUnit: (u: SpanUnit) => void; required?: boolean; error?: string | null; hint?: string; many?: boolean }) {
  return (
    <Field id={id} label={label} required={required} error={error} hint={hint}>
      <span className="wk-due">
        <TextInput id={id} inputMode="numeric" value={value} placeholder={required ? '' : 'None'} invalid={!!error} aria-describedby={hint ? `${id}-hint` : undefined} onChange={(e) => onValue(many ? e.target.value.replace(/[^\d, ]/g, '') : e.target.value.replace(/\D/g, '').slice(0, 3))} />
        <SelectInput id={`${id}-unit`} aria-label={`${label}: unit`} value={unit} onChange={(e) => onUnit(e.target.value as SpanUnit)}>
          {units.map((u) => (
            <option key={u} value={u}>
              {SPAN_UNITS[u]}
            </option>
          ))}
        </SelectInput>
      </span>
    </Field>
  );
}

/**
 * Edit a task rule (9 Nov): When, Task and Closes when read only; then where it goes, when it starts, its SLA, when
 * the RP is reminded (only on rules where the RP owes something), how it's shared and On, with a summary line.
 */
function RuleSheet({ rule, queues, onClose, onSave }: { rule: TaskRule | null; queues: Queue[]; onClose: () => void; onSave: (r: TaskRule) => void }) {
  const blank = { to: '', param: '', after: '', afterU: 'hours' as SpanUnit, sla: '', slaU: 'hours' as SpanUnit, remind: '', remindU: 'days' as SpanUnit, sharing: 'queue' as RuleSharing, on: true };
  const [v, setV] = useState(blank);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!rule) return;
    setV({
      to: rule.to,
      param: rule.param ? String(rule.param.n) : '',
      after: rule.after ? String(rule.after.n) : '',
      afterU: rule.after?.unit ?? 'hours',
      sla: String(rule.sla?.n ?? ''),
      slaU: rule.sla?.unit ?? 'hours',
      remind: (rule.remind ?? []).map((x) => x?.n).join(', '),
      remindU: rule.remind?.[0]?.unit ?? 'days',
      sharing: rule.sharing,
      on: rule.on,
    });
    setTried(false);
  }, [rule?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<typeof v>) => setV((x) => ({ ...x, ...p }));
  const whole = (s: string) => /^\d+$/.test(s.trim());
  const nums = v.remind.split(/[,\s]+/).filter(Boolean);
  const max = SLA_MAX[v.slaU];
  const err = {
    to: !v.to ? 'Choose where it goes.' : null,
    param: rule?.param && !(whole(v.param) && Number(v.param) > 0) ? 'A whole number.' : null,
    after: v.after && !whole(v.after) ? 'A whole number.' : null,
    sla: !whole(v.sla) || Number(v.sla) < 1 || Number(v.sla) > max ? `A whole number from 1 to ${max}.` : null,
    remind: nums.some((n) => !whole(n) || Number(n) < 1) ? 'A whole number.' : null,
  };
  const show = (k: keyof typeof err) => (tried ? err[k] : null);
  const span = (n: string, unit: SpanUnit): Span => (n && Number(n) > 0 ? { n: Number(n), unit } : null);
  const next: TaskRule | null = rule
    ? {
        ...rule,
        to: v.to,
        param: rule.param ? { ...rule.param, n: Number(v.param) || rule.param.n } : undefined,
        after: rule.afterEvent ? null : span(v.after, v.afterU),
        sla: span(v.sla, v.slaU) ?? rule.sla,
        remind: rule.remind ? nums.map((n) => span(n, v.remindU)).filter((x): x is NonNullable<Span> => !!x) : null,
        sharing: v.sharing,
        on: v.on,
      }
    : null;
  const dirty = !!rule && JSON.stringify(next) !== JSON.stringify(rule);
  const regional = rule ? regionalFor(rule) : null;
  const sharings = RULE_SHARINGS.filter((s) => (s !== 'officer' || rule?.record === 'Application') && (s !== 'keeper' || rule?.cat === 'Commission'));
  const save = () => {
    setTried(true);
    if (Object.values(err).some(Boolean) || !next) return;
    onSave(next);
  };
  return (
    <Sheet
      open={!!rule}
      onClose={onClose}
      center
      className="iform cfg__sheet wk-sheet"
      title={rule ? `Edit ${rule.code}: ${rule.name}` : ''}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={!dirty} onClick={save}>
              Save Changes
            </Button>
          </div>
        </div>
      }
    >
      {rule && next && (
        <>
          <dl className="wk-built">
            <div>
              <dt>When</dt>
              <dd>{whenText(next)}</dd>
            </div>
            <div>
              <dt>Task</dt>
              <dd>{rule.task}</dd>
            </div>
            <div>
              <dt>Closes when</dt>
              <dd>{rule.closes}</dd>
            </div>
          </dl>
          <p className="ireq">
            <span className="field__req" aria-hidden="true">
              *
            </span>{' '}
            Required
          </p>
          <div className="wk-form">
            <Field id="wt-to" label="Goes to" required error={show('to')} hint="Every task from this rule lands here.">
              <SelectInput id="wt-to" value={v.to} placeholder="Choose a queue" invalid={!!show('to')} aria-describedby="wt-to-hint" onChange={(e) => set({ to: e.target.value })}>
                {regional && <option value={regional}>{REGIONAL[regional].label}</option>}
                {queues.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.name}
                  </option>
                ))}
              </SelectInput>
            </Field>
            {rule.param && (
              <Field id="wt-param" label={rule.param.label} required error={show('param')}>
                <TextInput id="wt-param" inputMode="numeric" value={v.param} invalid={!!show('param')} onChange={(e) => set({ param: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
              </Field>
            )}
            {rule.afterEvent ? (
              <Field id="wt-after" label="Task starts after">
                <TextInput id="wt-after" value={rule.afterEvent} readOnly />
              </Field>
            ) : (
              <SpanField id="wt-after" label="Task starts after" value={v.after} unit={v.afterU} units={AFTER_UNITS} error={show('after')} onValue={(x) => set({ after: x })} onUnit={(u) => set({ afterU: u })} hint="Empty: at once." />
            )}
            <SpanField id="wt-sla" label="SLA" required value={v.sla} unit={v.slaU} units={SLA_UNITS} error={show('sla')} onValue={(x) => set({ sla: x })} onUnit={(u) => set({ slaU: u })} />
            {rule.remind && (
              <SpanField id="wt-remind" label="RP reminded after" many value={v.remind} unit={v.remindU} units={SLA_UNITS} error={show('remind')} onValue={(x) => set({ remind: x })} onUnit={(u) => set({ remindU: u })} hint="Empty: no reminder. The RP gets the Reminder email." />
            )}
            <Field id="wt-share" label="How it’s shared" required>
              <SelectInput id="wt-share" value={v.sharing} onChange={(e) => set({ sharing: e.target.value as RuleSharing })}>
                {sharings.map((s) => (
                  <option key={s} value={s}>
                    {RULE_SHARING[s]}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <div className="wk-form__wide">
              <Switch id="wt-on" checked={v.on} onChange={(on) => set({ on })}>
                On
              </Switch>
            </div>
          </div>
          <p className="wk-words">{`“${rule.task}” goes to ${v.to ? destName(v.to, queues).replace(/^Each/, 'each') : '—'}, ${sharedText(next, queues).replace(/^The/, 'the')}, due in ${spanText(next.sla)}.`}</p>
        </>
      )}
    </Sheet>
  );
}
