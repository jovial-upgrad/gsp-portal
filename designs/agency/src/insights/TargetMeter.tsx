import type { ReactNode } from 'react';
import { SelectInput } from '../components/forms';
import { pct } from './metrics';
import { BASE_CURRENCY, inUse, published, type Money, type TargetVersion } from './targets';

/**
 * The one target display (Jovial, 3 Dec: plain numbers, no bar): "21 / 20 · 105%", actual / target · the share
 * reached. v3 (3 Dec night): no pace (it meant nothing for an intake); instead, for enrolments, the **forecast** under
 * it ("Forecast 24"), and for revenue what's **expected** on top of what's booked. "No target" where there is none; a
 * target the viewer may not see says so. Shown on Leadership only.
 */
export function TargetMeter({
  label,
  actual,
  actualNode,
  target,
  forecast,
  expected,
  version,
  hidden,
  compact,
  money,
  periods,
}: {
  label?: string;
  actual: number;
  /** The actual as a number that opens its students. */
  actualNode?: ReactNode;
  target: number | null;
  /** Enrolments: the actual plus the students likely to enrol (null: not forecast). */
  forecast?: number | null;
  /** Revenue: earned or forecast, not invoiced yet (on top of the actual). */
  expected?: number;
  version?: string;
  hidden?: boolean;
  compact?: boolean;
  /** The figures are amounts in the base currency. */
  money?: boolean;
  /** The target's own periods, when they cover only part of the dashboard's (an OND target in a year). */
  periods?: string[];
}) {
  const fmt = (n: number) => (money ? `${BASE_CURRENCY} ${Math.round(n).toLocaleString('en-GB')}` : n.toLocaleString('en-GB', { maximumFractionDigits: 1 }));
  const cls = `tgm${compact ? ' tgm--compact' : ''}`;
  const head = label && <span className="tgm__k">{label}</span>;
  // what's likely on top: enrolments' forecast (whole students), revenue's expected lines
  const more = forecast !== undefined && forecast !== null && forecast - actual >= 0.5 ? `Forecast ${Math.round(forecast).toLocaleString('en-GB')}` : expected && expected >= 1 ? `+ ${fmt(expected)} expected` : '';
  const of = periods?.length ? `for ${periods.join(', ')}` : '';
  const subs = [more, of].filter(Boolean);
  if (hidden)
    return (
      <div className={cls} data-state="hidden">
        {head}
        <span className="tgm__none">Not shared with you</span>
      </div>
    );
  if (target === null)
    return (
      <div className={cls} data-state="none">
        {head}
        <span className="tgm__v">
          <span className="tgm__a">{actualNode ?? fmt(actual)}</span>
          <span className="tgm__none"> · No target</span>
        </span>
        {more && <span className="tgm__sub">{more}</span>}
      </div>
    );
  const share = target ? actual / target : 1;
  const st = actual >= target ? 'met' : 'open';
  const full = `${label ? `${label}: ` : ''}${fmt(actual)} of ${fmt(target)}, ${pct(share, 0)} of target${of ? ` ${of}` : ''}${more ? `; ${more.toLowerCase()}` : ''}${version ? `. Targets: ${version}` : ''}`;
  return (
    <div className={cls} data-state={st} title={full}>
      {head}
      <span className="tgm__v">
        <span className="tgm__a">{actualNode ?? fmt(actual)}</span>
        <span className="tgm__t"> / {fmt(target)}</span>
        <span className="tgm__p"> · {pct(share, 0)}</span>
      </span>
      {subs.length > 0 && <span className="tgm__sub">{subs.join(' · ')}</span>}
      {!compact && version && <span className="tgm__ver">Targets: {version}</span>}
    </div>
  );
}

/** Revenue against target (v3): one figure in AUD at the version's plan rates; booked, with what's expected under it. */
export function TargetMoney({ label, fig, version, hidden, compact }: { label?: string; fig: Money | null; version?: string; hidden?: boolean; compact?: boolean }) {
  if (hidden) return <TargetMeter label={label} actual={0} target={null} hidden compact={compact} />;
  if (!fig) return <TargetMeter label={label} actual={0} target={null} money compact={compact} version={version} />;
  return (
    <div className="tgm-list" title={fig.unrated.length ? `No plan rate for ${fig.unrated.join(', ')}: those lines are left out.` : undefined}>
      <TargetMeter label={label} actual={fig.actual} target={fig.target} expected={fig.expected} periods={fig.periods} version={version} compact={compact} money />
    </div>
  );
}

/**
 * The target version every dashboard compares with (3 Dec): one choice for all of them, kept in the dashboards' store.
 * Empty follows the latest active version (a published AOP or revision that has started, never a projection); a
 * projection is marked in its option. Drafts aren't offered (v3): nothing compares with a draft.
 */
export function VersionPicker({ versions, pick, setPick, today, id = 'tg-ver', byLevel }: { versions: TargetVersion[]; pick: string | null; setPick: (id: string | null) => void; today: string; id?: string; byLevel?: Record<string, string> }) {
  // Jovial, 8 Dec: just the versions' names; the first is what's in use (by level, from Dashboard settings)
  const latest = inUse(versions, today, byLevel);
  return (
    <span className="tgv">
      <label htmlFor={id} className="tgv__k">
        Targets
      </label>
      <SelectInput id={id} value={pick ?? ''} onChange={(e) => setPick(e.target.value || null)}>
        <option value="">{latest ? latest.name : 'None in use'}</option>
        {published(versions).map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
          </option>
        ))}
      </SelectInput>
    </span>
  );
}
