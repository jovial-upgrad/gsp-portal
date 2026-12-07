import { useEffect, useState, type ReactNode } from 'react';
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
    amt: !(+v.amount >= 0) ? 'A number.' : null,
    prio: !(+v.priorityTarget >= 0 && +v.priorityTarget <= 100) ? '0 to 100.' : null,
    months: !(+v.analysisMonths >= 1) || !(+v.forecastMonths >= 1) ? 'At least 1 month.' : null,
    direct: !v.direct.length ? 'Pick at least one line type.' : null,
    cos: !v.cos.length ? 'Pick at least one line type.' : null,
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
      incentive: { ...s.incentive, amount: +v.amount, currency: v.currency.trim() || s.incentive.currency, milestone: v.milestone },
      priorityTarget: +v.priorityTarget,
      analysisMonths: +v.analysisMonths,
      marginPerStudent: +v.marginPerStudent,
      bigRpEnrolments: +v.bigRpEnrolments,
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
  const months = Array.from({ length: 12 }, (_, i) => [String(i + 1), new Date(2026, i, 1).toLocaleDateString('en-GB', { month: 'long' })] as [string, string]);
  return (
    <div className="ins">
      <PageHead title="Dashboard settings" lead="What every dashboard counts with. A change shows on every dashboard at once.">
        {!readOnly && <Button onClick={save}>Save settings</Button>}
      </PageHead>
      {note}
      <fieldset className="ins-fields" disabled={readOnly}>
      <Card title="Waiting and ageing">
        <div className="iform__grid">
          <Field id="ds-idle" label={L.idleDays} required error={show('idle')} hint="No status change for this long counts as idle.">
            <TextInput id="ds-idle" inputMode="numeric" value={v.idleDays} onChange={(e) => put('idleDays')(e.target.value)} />
          </Field>
          <Field id="ds-steps" label={L.idleSteps} required error={show('steps')}>
            <TextInput id="ds-steps" value={v.idleSteps} onChange={(e) => put('idleSteps')(e.target.value)} />
          </Field>
          <Field id="ds-age" label={L.ageBuckets} required error={show('age')}>
            <TextInput id="ds-age" value={v.ageBuckets} onChange={(e) => put('ageBuckets')(e.target.value)} />
          </Field>
          <Field id="ds-dl" label={L.deadlineWindows} required error={show('dl')}>
            <TextInput id="ds-dl" value={v.deadlineWindows} onChange={(e) => put('deadlineWindows')(e.target.value)} />
          </Field>
        </div>
      </Card>
      <Card title="Ranges and windows" sub="Fixed in the pages until 3 Dec; the values they had are the defaults.">
        <div className="iform__grid">
          <Field id="ds-bands" label={L.docBands} required error={show('bands')} hint="Admissions › Pre-submission: the last band is open-ended (10+).">
            <TextInput id="ds-bands" value={v.docBands} onChange={(e) => put('docBands')(e.target.value)} />
          </Field>
          {WHOLE.map((k) => (
            <Field key={k} id={`ds-${k}`} label={L[k]!} required error={show(k)} hint={HINT[k]}>
              <TextInput id={`ds-${k}`} inputMode="numeric" value={v[k]} onChange={(e) => put(k)(e.target.value)} />
            </Field>
          ))}
        </div>
      </Card>
      <Card title="Periods, targets and incentives">
        <div className="iform__grid">
          <Field id="ds-fy" label={L.fyStartMonth}>
            <SelectInput id="ds-fy" value={v.fyStartMonth} onChange={(e) => put('fyStartMonth')(e.target.value)}>
              {months.map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </SelectInput>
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
            <TextInput id="ds-prio" inputMode="numeric" value={v.priorityTarget} onChange={(e) => put('priorityTarget')(e.target.value)} />
          </Field>
          <Field id="ds-amt" label="Incentive per admission (default)" required error={show('amt')} hint="Potential to earn starts from it; the page can try other amounts.">
            <TextInput id="ds-amt" inputMode="numeric" value={v.amount} onChange={(e) => put('amount')(e.target.value)} />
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
          <Field id="ds-adm" label="An admission is">
            <SelectInput id="ds-adm" value={v.milestone} onChange={(e) => put('milestone')(e.target.value)}>
              {s.milestones.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field id="ds-win" label={L.analysisMonths} required error={show('months')}>
            <TextInput id="ds-win" inputMode="numeric" value={v.analysisMonths} onChange={(e) => put('analysisMonths')(e.target.value)} />
          </Field>
          <Field id="ds-mps" label={L.marginPerStudent}>
            <TextInput id="ds-mps" inputMode="numeric" value={v.marginPerStudent} onChange={(e) => put('marginPerStudent')(e.target.value)} />
          </Field>
          <Field id="ds-big" label={L.bigRpEnrolments}>
            <TextInput id="ds-big" inputMode="numeric" value={v.bigRpEnrolments} onChange={(e) => put('bigRpEnrolments')(e.target.value)} />
          </Field>
          <Field id="ds-reg" label={L.registeredStatuses} className="iform__wide" hint="Active RPs (Leadership pack) counts RPs in these statuses.">
            <MultiPick id="ds-reg" label="Registered statuses" value={v.registered} options={[...RP_STATUSES]} onChange={put('registered')} empty="None" />
          </Field>
          <Field id="ds-fc" label={L.forecastMonths} required error={show('months')}>
            <TextInput id="ds-fc" inputMode="numeric" value={v.forecastMonths} onChange={(e) => put('forecastMonths')(e.target.value)} />
          </Field>
          {/* Jovial, 7 Dec: Finance › IP and RP analysis's line types are settings you can see and change */}
          <Field id="ds-direct" label={L.directTypes} className="iform__wide" required error={show('direct')} hint="Finance › IP and RP analysis: the University → GSP lines counted as Direct commission; every other University → GSP line is Bonus / additional.">
            <MultiPick id="ds-direct" label="Direct commission line types" value={v.direct} options={[...TX_TYPES]} onChange={put('direct')} empty="None" />
          </Field>
          <Field id="ds-cos" label={L.cosTypes} className="iform__wide" required error={show('cos')} hint="RP COS % = the RP's lines of these types over the university's lines of these types (bonuses out).">
            <MultiPick id="ds-cos" label="RP COS % line types" value={v.cos} options={[...TX_TYPES]} onChange={put('cos')} empty="None" />
          </Field>
          <Field id="ds-cosopt" label={L.cosOptional} hint="The page's With / Without switch leaves this type out of RP COS %. None: no switch.">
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
      </fieldset>
      <Card title="Changes" sub="Who changed which setting, old → new, newest first">
        <ChangeLog lines={mine} empty="No setting has been changed yet." />
      </Card>
    </div>
  );
}
/** The settings that are one whole number (3 Dec: the ranges and windows the pages fixed until then). */
/** RP COS %: the leave-out pick's empty choice (no With / Without switch on the page). Wording, not data. */
const NO_SWITCH = 'None';
const WHOLE = ['rpActivityMonths', 'chartDays', 'chartWeeks', 'genDays', 'genWeeks', 'genMonths', 'reportWeeks', 'activeRpMonths'] as const;
const HINT: Record<(typeof WHOLE)[number], string> = {
  rpActivityMonths: 'Sales › RP tracker: This month, M-1 … M-n; older is M-n++.',
  chartDays: 'Applications and Deposits, grouped by day.',
  chartWeeks: 'Applications and Deposits, grouped by week.',
  genDays: 'Sales › App generation, by day.',
  genWeeks: 'Sales › App generation, by week.',
  genMonths: 'Sales › App generation, by month.',
  reportWeeks: 'Leadership › Country report.',
  activeRpMonths: 'Leadership › Active RPs: a registered RP is active when it sent an application in these months.',
};
function draft(s: InsightSettings) {
  return {
    idleDays: String(s.idleDays),
    idleSteps: s.idleSteps.join(', '),
    ageBuckets: s.ageBuckets.join(', '),
    deadlineWindows: s.deadlineWindows.join(', '),
    fyStartMonth: String(s.fyStartMonth),
    nextFyTemplateFrom: String(s.nextFyTemplateFrom),
    amount: String(s.incentive.amount),
    currency: s.incentive.currency,
    milestone: s.incentive.milestone,
    priorityTarget: String(s.priorityTarget),
    analysisMonths: String(s.analysisMonths),
    marginPerStudent: String(s.marginPerStudent),
    bigRpEnrolments: String(s.bigRpEnrolments),
    forecastMonths: String(s.forecastMonths),
    registered: [...s.registeredStatuses],
    direct: [...s.directTypes],
    cos: [...s.cosTypes],
    cosOpt: s.cosOptional,
    docBands: s.docBands.join(', '),
    ...(Object.fromEntries(WHOLE.map((k) => [k, String(s[k])])) as Record<(typeof WHOLE)[number], string>),
  };
}
