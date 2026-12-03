import type { ReactNode } from 'react';
import { SelectInput } from '../components/forms';
import { pct } from './metrics';
import { byFrom, dayText, latestActive, PACE_WORDS, paceState, type Money, type TargetVersion } from './targets';

/**
 * The one target display (Jovial, 3 Dec), on every dashboard: actual / target, a thin bar, a pace marker (the share
 * of the period gone) and the version it's compared with. The words carry the state (Target met, On pace, Behind
 * pace); the fill's colour only repeats them. A row with no target says "No target"; a target the viewer may not see
 * says so. `compact`: in a table cell (the version goes in the tooltip; the card names it).
 */
export function TargetMeter({
  label,
  actual,
  actualNode,
  target,
  pace,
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
  pace: number;
  version?: string;
  hidden?: boolean;
  compact?: boolean;
  /** A currency: the figures are amounts in it. */
  money?: string;
  /** The target's own periods, when they cover only part of the dashboard's (an OND target in a year). */
  periods?: string[];
}) {
  const fmt = (n: number) => (money ? `${money} ${Math.round(n).toLocaleString('en-GB')}` : n.toLocaleString('en-GB', { maximumFractionDigits: 1 }));
  const cls = `tgm${compact ? ' tgm--compact' : ''}`;
  const head = label && <span className="tgm__k">{label}</span>;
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
        </span>
        <span className="tgm__none">No target</span>
      </div>
    );
  const st = paceState(actual, target, pace);
  const share = target ? actual / target : 1;
  const of = periods?.length ? ` for ${periods.join(', ')}` : '';
  const words = `${pct(share, 0)} of target${of} · ${pct(pace, 0)} of ${of ? 'it' : 'the period'} gone`;
  const full = `${label ? `${label}: ` : ''}${fmt(actual)} of ${fmt(target)}, ${words}, ${PACE_WORDS[st].toLowerCase()}${version ? `. Targets: ${version}` : ''}`;
  return (
    <div className={cls} data-state={st} title={full}>
      {head}
      <span className="tgm__v">
        <span className="tgm__a">{actualNode ?? fmt(actual)}</span>
        <span className="tgm__t"> / {fmt(target)}</span>
      </span>
      <span className="tgm__bar" role="img" aria-label={full}>
        <span className="tgm__fill" style={{ width: `${Math.min(1, Math.max(0, share)) * 100}%` }} />
        <span className="tgm__pace" style={{ left: `${Math.min(1, Math.max(0, pace)) * 100}%` }} />
      </span>
      {compact ? (
        <span className="tgm__sub">
          {pct(share, 0)}
          {of} · <span className="tgm__st">{PACE_WORDS[st]}</span>
        </span>
      ) : (
        <>
          <span className="tgm__sub">{words}</span>
          <span className="tgm__st">{PACE_WORDS[st]}</span>
        </>
      )}
      {!compact && version && <span className="tgm__ver">Targets: {version}</span>}
    </div>
  );
}

/** Revenue against target: one meter per currency (no conversion until exchange rates for targets are decided). */
export function TargetMoney({ label, figs, pace, version, hidden, compact }: { label?: string; figs: Money[]; pace: number; version?: string; hidden?: boolean; compact?: boolean }) {
  if (hidden) return <TargetMeter label={label} actual={0} target={null} pace={pace} hidden compact={compact} />;
  if (!figs.length) return <TargetMeter label={label} actual={0} target={null} pace={pace} money="" compact={compact} version={version} />;
  return (
    <div className="tgm-list">
      {figs.map((f) => (
        <TargetMeter key={f.currency} label={label ? `${label} (${f.currency})` : f.currency} actual={f.actual} target={f.target} pace={f.pace} periods={f.periods} version={version} compact={compact} money={f.currency} />
      ))}
    </div>
  );
}

/**
 * The target version every dashboard compares with (3 Dec): one choice for all of them, kept in the dashboards' store.
 * Empty follows the latest active version (AOP or a revision that has started).
 */
export function VersionPicker({ versions, pick, setPick, today, id = 'tg-ver' }: { versions: TargetVersion[]; pick: string | null; setPick: (id: string | null) => void; today: string; id?: string }) {
  const latest = latestActive(versions, today);
  return (
    <span className="tgv">
      <label htmlFor={id} className="tgv__k">
        Targets
      </label>
      <SelectInput id={id} value={pick ?? ''} onChange={(e) => setPick(e.target.value || null)}>
        <option value="">{latest ? `Latest active: ${latest.name}` : 'Latest active: none'}</option>
        {byFrom(versions).map((v) => (
          <option key={v.id} value={v.id}>
            {`${v.name} · ${v.kind}, from ${dayText(v.from)}${v.from > today ? ' (not started)' : ''}`}
          </option>
        ))}
      </SelectInput>
    </span>
  );
}
