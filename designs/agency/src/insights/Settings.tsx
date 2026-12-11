import { commState } from '../finance/commission/store';
import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import { Button } from '../components/Button';
import { Field, SelectInput, TextInput } from '../components/forms';
import { PageHead } from '../institution/records/parts';
import { MultiPick } from '../components/MultiPick';
import { RP_STATUSES } from '../institution/data/records';
import { TX_TYPES } from '../finance/commission/model';
import { SETTING_LABELS as L, type InsightSettings } from './metrics';
import type { DashLog } from './targets';
import { Card, ChangeLog } from './parts';

const nums = (t: string) => t.split(/[,\s]+/).filter(Boolean).map(Number);
const okNums = (t: string, min = 0) => nums(t).length > 0 && nums(t).every((x, i, l) => Number.isFinite(x) && x >= min && (!i || x > l[i - 1]));

/**
 * Admin › Dashboards › Settings (Jovial, 18 Nov): what every dashboard counts with: idle days, age buckets, the
 * financial year, the incentive and thresholds. Jovial, 18 Nov (later): no Stages (the lifecycle's names are used), no
 * Outcomes (Drop = closed; a rejection is marked on Admin's Closing reasons), no deposit deadlines (each course
 * intake has its own), and the incentive currency is picked from Currency exchange.
 */
export function DashSettings({ s, set, log, me, say, currencies, readOnly = false, note }: { s: InsightSettings; set: (s: InsightSettings) => void; /** 3 Dec: the dashboards' one log; this page shows its Settings lines. */ log: DashLog[]; me: string; say: (t: string) => void; currencies: string[]; /** 3 Dec: without Edit in the dashboard access, the settings are shown, not changed. */ readOnly?: boolean; note?: ReactNode }) {
  const [v, setV] = useState(() => draft(s));
  const [tried, setTried] = useState(false);
  useEffect(() => setV(draft(s)), [s]);
  const put = <K extends keyof ReturnType<typeof draft>>(k: K) => (x: ReturnType<typeof draft>[K]) => setV({ ...v, [k]: x });
  const err = {
    idle: !(+v.idleDays >= 1) ? 'At least 1 day.' : null,
    steps: !okNums(v.idleSteps, 1) ? 'Whole days, smallest first, like 3, 5, 7.' : null,
    age: !okNums(v.ageBuckets) || nums(v.ageBuckets)[0] !== 0 ? 'Start at 0, then each bucket’s first day, like 0, 3, 6, 11.' : null,
    dl: !okNums(v.deadlineWindows, 1) ? 'Days, smallest first, like 7, 15, 30.' : null,
    amt: !(+String(v.amount).replace(/,/g, '') >= 0) ? 'A number.' : null,
    mps: !(+String(v.marginPerStudent).replace(/,/g, '') >= 0) ? 'A number.' : null,
    prio: !(+v.priorityTarget >= 0 && +v.priorityTarget <= 100) ? '0 to 100.' : null,
    months: !(+v.analysisMonths >= 1) || !(+v.forecastMonths >= 1) ? 'At least 1 month.' : null,
    direct: !v.direct.length ? 'Select at least one line type.' : null,
    cos: !v.cos.length ? 'Select at least one line type.' : null,
    bands: !okNums(v.docBands) || nums(v.docBands)[0] !== 0 ? 'Start at 0, then each band’s fewest documents, like 0, 1, 4, 7, 10.' : null,
    ...Object.fromEntries(WHOLE.map((k) => [k, !(Number.isInteger(+v[k]) && +v[k] >= 1) ? 'A whole number, at least 1.' : null])),
  } as Record<string, string | null>;
  const show = (k: string) => (tried ? err[k] : null);
  const save = () => {
    setTried(true);
    if (Object.values(err).some(Boolean)) return;
    set({
      ...s,
      idleDays: +v.idleDays,
      idleSteps: nums(v.idleSteps),
      ageBuckets: nums(v.ageBuckets),
      deadlineWindows: nums(v.deadlineWindows),
      fyStartMonth: +v.fyStartMonth,
      nextFyTemplateFrom: +v.nextFyTemplateFrom,
      incentive: { ...s.incentive, amount: +String(v.amount).replace(/,/g, ''), currency: v.currency.trim() || s.incentive.currency, milestone: v.milestone },
      priorityTarget: +v.priorityTarget,
      analysisMonths: +v.analysisMonths,
      marginPerStudent: +String(v.marginPerStudent).replace(/,/g, ''),
      forecastMonths: +v.forecastMonths,
      registeredStatuses: v.registered,
      directTypes: v.direct,
      cosTypes: v.cos,
      cosOptional: v.cos.includes(v.cosOpt) ? v.cosOpt : '',
      docBands: nums(v.docBands),
      ...Object.fromEntries(WHOLE.map((k) => [k, +v[k]])),
    });
    say(`Dashboard settings saved by ${me}.`);
  };
  const mine = log.filter((l) => l.area === 'settings');
  // UI review D27 (8 Dec): Save and Discard stay in sight once something has changed
  const dirty = JSON.stringify(v) !== JSON.stringify(draft(s));
  const discard = () => (setV(draft(s)), setTried(false));
  const SECTIONS: [string, string][] = [['ds-sec-wait', 'Waiting and ageing'], ['ds-sec-ranges', 'Ranges and windows'], ['ds-sec-periods', 'Periods, targets and incentives'], ['ds-sec-finance', 'Finance'], ['ds-sec-log', 'Changes']];
  const months = Array.from({ length: 12 }, (_, i) => [String(i + 1), new Date(2026, i, 1).toLocaleDateString('en-GB', { month: 'long' })] as [string, string]);
  return (
    <div className="ins">
      <PageHead title="Dashboard settings" lead="What every dashboard counts with. A change shows on every dashboard at once." />
      {note}
      <nav className="ds-index" aria-label="Sections">
        {SECTIONS.map(([id, t]) => (
          <a key={id} href={`#${id}`} onClick={(e) => (e.preventDefault(), document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))}>
            {t}
          </a>
        ))}
      </nav>
      <fieldset className="ins-fields" disabled={readOnly}>
      <div id="ds-sec-wait" className="ds-sec">
      <Card title="Waiting and ageing">
        <div className="iform__grid">
          <Field id="ds-idle" label={L.idleDays} required error={show('idle')} hint="No status change for this long counts as idle.">
            <Unit unit="days">
              <TextInput id="ds-idle" inputMode="numeric" value={v.idleDays} onChange={(e) => put('idleDays')(e.target.value)} />
            </Unit>
          </Field>
          <Field id="ds-steps" label={L.idleSteps} required error={show('steps')} hint="The idle filter’s choices, smallest first.">
            <NumList id="ds-steps" value={v.idleSteps} onChange={put('idleSteps')} unit="days" />
          </Field>
          <Field id="ds-age" label={L.ageBuckets} required error={show('age')} hint="Each bucket’s first day, from 0.">
            <NumList id="ds-age" value={v.ageBuckets} onChange={put('ageBuckets')} unit="days" />
          </Field>
          <Field id="ds-dl" label={L.deadlineWindows} required error={show('dl')} hint="Admissions › Reports › Upcoming deadlines offers these.">
            <NumList id="ds-dl" value={v.deadlineWindows} onChange={put('deadlineWindows')} unit="days" />
          </Field>
        </div>
      </Card>
      </div>
      <div id="ds-sec-ranges" className="ds-sec">
      <Card title="Ranges and windows" sub="How far back each chart and list looks.">
        <div className="iform__grid">
          <Field id="ds-bands" label={L.docBands} required error={show('bands')} hint="Admissions › Pre-submission: each band’s fewest documents; the last band is open-ended.">
            <NumList id="ds-bands" value={v.docBands} onChange={put('docBands')} unit="documents" />
          </Field>
          {WHOLE.map((k) => (
            <Field key={k} id={`ds-${k}`} label={L[k]!} required error={show(k)} hint={HINT[k]}>
              <Unit unit={UNIT[k]}>
                <TextInput id={`ds-${k}`} inputMode="numeric" value={v[k]} onChange={(e) => put(k)(e.target.value)} />
              </Unit>
            </Field>
          ))}
        </div>
      </Card>
      </div>
      <div id="ds-sec-periods" className="ds-sec">
      <Card title="Periods, targets and incentives">
        <div className="iform__grid">
          {/* Jovial, 9 Dec: one financial year setting, Finance's, read by the dashboards too */}
          <Field id="ds-fy" label={L.fyStartMonth} hint="Set once for the whole product, in Finance › Setup › Commission settings.">
            <p className="ins-note" id="ds-fy" aria-describedby="ds-fy-hint">{months.find(([k]) => k === String(commState().settings.fyStart))?.[1] ?? ''}</p>
          </Field>
          <Field id="ds-nextfy" label={L.nextFyTemplateFrom} hint="Targets offers next financial year’s template from this month until the year starts.">
            <SelectInput id="ds-nextfy" value={v.nextFyTemplateFrom} aria-describedby="ds-nextfy-hint" onChange={(e) => put('nextFyTemplateFrom')(e.target.value)}>
              {months.map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field id="ds-prio" label={L.priorityTarget} required error={show('prio')}>
            <Unit unit="%">
              <TextInput id="ds-prio" inputMode="numeric" value={v.priorityTarget} onChange={(e) => put('priorityTarget')(e.target.value)} />
            </Unit>
          </Field>
          <Field id="ds-amt" label="Incentive per admission (default)" required error={show('amt')} hint="Potential to earn starts from it; the page can try other amounts.">
            <Unit unit={v.currency} before>
              <TextInput id="ds-amt" inputMode="numeric" value={v.amount} onChange={(e) => put('amount')(e.target.value)} onBlur={() => put('amount')(grouped(v.amount))} />
            </Unit>
          </Field>
          <Field id="ds-cur" label="Incentive currency">
            <SelectInput id="ds-cur" value={v.currency} onChange={(e) => put('currency')(e.target.value)}>
              {[...new Set([v.currency, ...currencies])].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field id="ds-adm" label="Counts as an admission">
            <SelectInput id="ds-adm" value={v.milestone} onChange={(e) => put('milestone')(e.target.value)}>
              {s.milestones.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field id="ds-reg" label={L.registeredStatuses} className="iform__wide" hint="Active RPs (Leadership pack) counts RPs in these statuses.">
            <MultiPick id="ds-reg" label="Registered statuses" value={v.registered} options={[...RP_STATUSES]} onChange={put('registered')} empty="None" />
          </Field>
          <Field id="ds-fc" label={L.forecastMonths} required error={show('months')}>
            <Unit unit="months">
              <TextInput id="ds-fc" inputMode="numeric" value={v.forecastMonths} onChange={(e) => put('forecastMonths')(e.target.value)} />
            </Unit>
          </Field>
        </div>
      </Card>
      </div>
      <div id="ds-sec-finance" className="ds-sec">
      <Card title="Finance" sub="What Finance › IP and RP analysis and Leadership’s money count.">
        <div className="iform__grid">
          <Field id="ds-win" label={L.analysisMonths} required error={show('months')}>
            <Unit unit="months">
              <TextInput id="ds-win" inputMode="numeric" value={v.analysisMonths} onChange={(e) => put('analysisMonths')(e.target.value)} />
            </Unit>
          </Field>
          <Field id="ds-mps" label={L.marginPerStudent} error={show('mps')} hint="Finance counts the institution partners or RPs at or above it.">
            <Unit unit="AUD" before>
              <TextInput id="ds-mps" inputMode="numeric" value={v.marginPerStudent} onChange={(e) => put('marginPerStudent')(e.target.value)} onBlur={() => put('marginPerStudent')(grouped(v.marginPerStudent))} />
            </Unit>
          </Field>
          {/* Jovial, 7 Dec: Finance › IP and RP analysis's line types are settings you can see and change */}
          <Field id="ds-direct" label={L.directTypes} className="iform__wide" required error={show('direct')} hint="The University → GSP lines counted as direct commission; every other University → GSP line is bonus and additional.">
            <MultiPick id="ds-direct" label="Direct commission line types" value={v.direct} options={[...TX_TYPES]} onChange={put('direct')} empty="None" />
          </Field>
          <Field id="ds-cos" label={L.cosTypes} className="iform__wide" required error={show('cos')} hint="RP cost of sales % = the RP’s lines of these types over the university’s lines of these types (bonuses out).">
            <MultiPick id="ds-cos" label="Line types in RP cost of sales %" value={v.cos} options={[...TX_TYPES]} onChange={put('cos')} empty="None" />
          </Field>
          <Field id="ds-cosopt" label={L.cosOptional} hint="Finance’s tick can leave this type out of RP cost of sales %. None: no tick.">
            <SelectInput id="ds-cosopt" value={v.cos.includes(v.cosOpt) ? v.cosOpt : ''} onChange={(e) => put('cosOpt')(e.target.value)}>
              <option value="">{NO_SWITCH}</option>
              {v.cos.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </SelectInput>
          </Field>
        </div>
      </Card>
      </div>
      </fieldset>
      <div id="ds-sec-log" className="ds-sec">
      <Card title="Changes" sub="Who changed which setting, old → new, newest first">
        <ChangeLog lines={mine} empty="No setting has been changed yet." />
      </Card>
      </div>
      {!readOnly && dirty && (
        <div className="ds-save" role="region" aria-label="Unsaved changes">
          <span className="ds-save__t">
            <Icon name="edit" size={16} />
            Unsaved changes
          </span>
          <Button variant="secondary" onClick={discard}>
            Discard
          </Button>
          <Button onClick={save}>Save settings</Button>
        </div>
      )}
    </div>
  );
}

/** D29 (8 Dec): a number with its unit beside it, in a narrow field. */
function Unit({ unit, before, children }: { unit: string; before?: boolean; children: ReactNode }) {
  return (
    <span className={`ds-unit${before ? ' ds-unit--before' : ''}`}>
      {before && <span className="ds-unit__u">{unit}</span>}
      {children}
      {!before && <span className="ds-unit__u">{unit}</span>}
    </span>
  );
}
/** An amount with thousands separators, as typed numbers are shown once the field is left. */
const grouped = (t: string) => {
  const n = Number(String(t).replace(/,/g, ''));
  return String(t).trim() === '' || !Number.isFinite(n) ? t : n.toLocaleString('en-GB', { maximumFractionDigits: 2 });
};
/**
 * D29 (8 Dec): a list of numbers as chips, each removable, with a field to add one (Enter or comma). The value stays
 * the comma text the page validates and saves.
 */
function NumList({ id, value, onChange, unit }: { id: string; value: string; onChange: (v: string) => void; unit: string }) {
  const list = nums(value);
  const [add, setAdd] = useState('');
  const put = (xs: number[]) => onChange([...new Set(xs)].sort((a, b) => a - b).join(', '));
  const push = () => {
    const n = Number(add.trim());
    if (add.trim() !== '' && Number.isFinite(n)) put([...list, n]);
    setAdd('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      push();
    } else if (e.key === 'Backspace' && !add && list.length) put(list.slice(0, -1));
  };
  return (
    <span className="ds-chips">
      {list.map((x) => (
        <span key={x} className="ds-chip">
          {x.toLocaleString('en-GB')}
          <button type="button" aria-label={`Remove ${x} ${unit}`} onClick={() => put(list.filter((y) => y !== x))}>
            <Icon name="close" size={14} />
          </button>
        </span>
      ))}
      <input id={id} className="ds-chips__in" inputMode="numeric" value={add} placeholder="Add" aria-label={`Add (${unit})`} onChange={(e) => setAdd(e.target.value.replace(/[^\d.]/g, ''))} onKeyDown={onKey} onBlur={push} />
      <span className="ds-unit__u">{unit}</span>
    </span>
  );
}
/** The settings that are one whole number (3 Dec: the ranges and windows the pages fixed until then). */
/** RP COS %: the leave-out pick's empty choice (no With / Without switch on the page). Wording, not data. */
const NO_SWITCH = 'None';
const WHOLE = ['rpActivityMonths', 'chartDays', 'chartWeeks', 'genDays', 'genWeeks', 'genMonths', 'reportWeeks', 'activeRpMonths'] as const;
const HINT: Record<(typeof WHOLE)[number], string> = {
  rpActivityMonths: 'Sales › RP tracker: how many months back an RP is named by the month of its last application; older ones are grouped together.',
  chartDays: 'Applications and Deposits, grouped by day.',
  chartWeeks: 'Applications and Deposits, grouped by week.',
  genDays: 'Sales › App generation, by day.',
  genWeeks: 'Sales › App generation, by week.',
  genMonths: 'Sales › App generation, by month.',
  reportWeeks: 'Leadership › Country report.',
  activeRpMonths: 'Leadership › Active RPs: a registered RP is active when it sent an application in these months.',
};
const UNIT: Record<(typeof WHOLE)[number], string> = { rpActivityMonths: 'months', chartDays: 'days', chartWeeks: 'weeks', genDays: 'days', genWeeks: 'weeks', genMonths: 'months', reportWeeks: 'weeks', activeRpMonths: 'months' };
function draft(s: InsightSettings) {
  return {
    idleDays: String(s.idleDays),
    idleSteps: s.idleSteps.join(', '),
    ageBuckets: s.ageBuckets.join(', '),
    deadlineWindows: s.deadlineWindows.join(', '),
    fyStartMonth: String(s.fyStartMonth),
    nextFyTemplateFrom: String(s.nextFyTemplateFrom),
    amount: grouped(String(s.incentive.amount)),
    currency: s.incentive.currency,
    milestone: s.incentive.milestone,
    priorityTarget: String(s.priorityTarget),
    analysisMonths: String(s.analysisMonths),
    marginPerStudent: grouped(String(s.marginPerStudent)),
    forecastMonths: String(s.forecastMonths),
    registered: [...s.registeredStatuses],
    direct: [...s.directTypes],
    cos: [...s.cosTypes],
    cosOpt: s.cosOptional,
    docBands: s.docBands.join(', '),
    ...(Object.fromEntries(WHOLE.map((k) => [k, String(s[k])])) as Record<(typeof WHOLE)[number], string>),
  };
}
