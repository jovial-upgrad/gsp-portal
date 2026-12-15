import { useMemo, useState } from 'react';
import { Icon } from '../../components/Icon';
import { SelectMenu } from '../../components/SelectMenu';
import { TextInput } from '../../components/forms';
import { TODAY, sampleDashApps, type DashApp } from './data';
import { DashFilters, Seg, asOfApp, changedOn, longDate, useDashFilters } from './shared';

export type View = 'all' | 'live' | 'closed';
export type CountBy = 'received' | 'change' | 'intake';
const COUNT_BY: { value: CountBy; label: string }[] = [
  { value: 'received', label: 'Date received' },
  { value: 'change', label: 'Date of the status change' },
  { value: 'intake', label: 'Intake' },
];

/**
 * The applications a dashboard page counts (Admissions, then Sales, 4 Dec): the sample as it stood on Data as of, the
 * filters with Count by, and All, Live or Closed (`base`).
 */
export function useCounted(initial: CountBy = 'received') {
  const sample = useMemo(() => sampleDashApps(), []);
  const [countBy, setCountBy] = useState<CountBy>(initial);
  const [asOf, setAsOf] = useState(TODAY);
  const day = asOf && asOf <= TODAY ? asOf : TODAY;
  // Data as of: every application as it stood that day (Nesil, 4 Dec)
  const apps = useMemo(() => (day === TODAY ? sample : sample.map((a) => asOfApp(a, day)).filter((a): a is DashApp => !!a)), [sample, day]);
  const f = useDashFilters(apps, { dateOf: countBy === 'received' ? (a) => a.received : countBy === 'change' ? (a) => changedOn(a, day) : null, extra: asOf && asOf !== TODAY ? 1 : 0, onClear: () => setAsOf(TODAY) });
  const [view, setView] = useState<View>('all');
  const { filtered } = f;
  const base = view === 'all' ? filtered : view === 'live' ? filtered.filter((a) => !a.closed) : filtered.filter((a) => a.closed);
  // `apps`: every application as of the day (unfiltered): what the forecasts learn from
  return { sample, apps, countBy, setCountBy, asOf, setAsOf, day, f, view, setView, filtered, base };
}

/** The filter card of a counted dashboard page: the filters, Count by and Data as of under Advanced filters, then All, Live or Closed and what it's counted by, with a pencil that opens them. */
export function CountedFilters({ c, id }: { c: ReturnType<typeof useCounted>; id: string }) {
  const { f, countBy, setCountBy, asOf, setAsOf, day, view, setView } = c;
  return (
      <DashFilters
        f={f}
        id={id}
        dates={false}
        adv={
          <>
            {/* 4 Dec (Nesil, 3rd look): Count by, its dates and Data as of sit under Advanced filters; Intake counts by the Intakes filter */}
            <div className="dov__row dad__count" role="group" aria-label="Count by and Data as of">
              <span className="dov__k" id={`${id}-count-k`}>
                Count by
              </span>
              <div className="dad__countby">
                <SelectMenu id={`${id}-count`} label="Count by" value={countBy} options={COUNT_BY} onChange={(v) => setCountBy(v as CountBy)} />
              </div>
              {countBy !== 'intake' && (
                <div className="dov__dates" role="group" aria-label={countBy === 'received' ? 'Received between' : 'Status changed between'} aria-describedby={f.badRange ? `${id}-rec-err` : undefined}>
                  <TextInput id={`${id}-from`} type="date" aria-label={countBy === 'received' ? 'Received from' : 'Status changed from'} value={f.from} max={f.to || day} invalid={f.badRange} onChange={(e) => f.setFrom(e.target.value)} />
                  <span className="dov__and" aria-hidden="true">
                    to
                  </span>
                  <TextInput id={`${id}-to`} type="date" aria-label={countBy === 'received' ? 'Received to' : 'Status changed to'} value={f.to} min={f.from || undefined} max={day} invalid={f.badRange} onChange={(e) => f.setTo(e.target.value)} />
                </div>
              )}
              <span className="dov__k dad__k2" id={`${id}-asof-k`}>
                Data as of
              </span>
              <TextInput id={`${id}-asof`} type="date" aria-labelledby={`${id}-asof-k`} value={asOf} max={TODAY} onChange={(e) => setAsOf(e.target.value || TODAY)} />
            </div>
            {countBy !== 'intake' && f.badRange && (
              <p className="dov__err" id={`${id}-rec-err`} role="alert">
                The end date is before the start date.
              </p>
            )}
          </>
        }
        foot={
          <>
            <div className="dov__row dad__foot dad__viewrow">
              <span className="dov__k" id={`${id}-view-k`}>
                Applications
              </span>
              <Seg
                id={`${id}-view`}
                label="Applications"
                value={view}
                onChange={setView}
                opts={[
                  ['all', 'All'],
                  ['live', 'Live'],
                  ['closed', 'Closed'],
                ]}
              />
              <span className="dad__asof">
                <span>
                  {countBy === 'received' ? 'Counted by the date each came in' : countBy === 'change' ? 'Counted by the date its status last changed' : 'Counted by intake'} · Data as of <strong>{longDate(day)}</strong>
                </span>
                {/* 4 Dec (Nesil): the pencil opens Advanced filters, where Count by and Data as of are */}
                <button
                  type="button"
                  className="dad__edit"
                  aria-label="Change Count by and Data as of"
                  title="Change Count by and Data as of"
                  aria-controls={`${id}-advanced`}
                  aria-expanded={f.advOpen}
                  onClick={() => {
                    f.setAdvOpen(true);
                    setTimeout(() => document.getElementById(`${id}-count`)?.focus(), 50);
                  }}
                >
                  <Icon name="edit" size={16} />
                </button>
              </span>
            </div>
          </>
        }
      />
  );
}
