import type { ReactNode } from 'react';
import type { DashApp } from './data';
import { fmt } from './shared';

/** A tile's colour: one soft hue each. */
export type Hue = 'blue' | 'violet' | 'cyan' | 'mint' | 'green' | 'amber' | 'orange' | 'red' | 'slate';
/** A tile's line drawing. */
export type Art = 'apps' | 'offers' | 'deposits' | 'cas' | 'enrolled' | 'deferred' | 'live' | 'clock' | 'pre' | 'empty' | 'send' | 'hourglass' | 'span' | 'seal' | 'funnel' | 'passport' | 'stamp' | 'stop' | 'pause' | 'rise' | 'people';
const HUE_OF: Record<string, Hue> = { apps: 'blue', offers: 'violet', deposits: 'cyan', cas: 'mint', enrolled: 'green', deferred: 'amber' };

/**
 * One headline number: its applications and the line under it. `art` and `hue` default from `k` (the University
 * tracker's six); `n` replaces the count (a rate, days); `extra` sits under the line, outside the tile's button (a link of
 * its own); a tile with `still` opens nothing.
 */
export type StatCard<T = DashApp> = { k: string; label: string; rows: T[]; line: ReactNode; art?: Art; hue?: Hue; n?: ReactNode; extra?: ReactNode; still?: boolean };



/**
 * Headline cards as soft tiles (Admissions › University tracker, Nesil, 7 Dec): each in one soft colour of its own, with
 * its label, a round arrow that opens its applications, a thin line drawing, the number large and its line under it.
 */

const ART: Record<Art, ReactNode> = {
  apps: (
    <>
      <line x1="8" y1="40" x2="152" y2="40" strokeDasharray="1 4" />
      {[0, 1, 2, 3, 4].map((i) => <circle key={i} cx={52 + i * 14} cy="40" r="22" />)}
      <circle cx="8" cy="40" r="2.5" className="dot" /><circle cx="152" cy="40" r="2.5" className="dot" /><circle cx="66" cy="18" r="2.5" className="dot" /><circle cx="94" cy="62" r="2.5" className="dot" />
    </>
  ),
  offers: (
    <>
      <line x1="8" y1="62" x2="152" y2="62" strokeDasharray="1 4" />
      {[16, 26, 36, 46].map((r) => <path key={r} d={`M ${80 - r} 62 A ${r} ${r} 0 0 1 ${80 + r} 62`} />)}
      {[34, 54, 80, 106, 126].map((x) => <circle key={x} cx={x} cy="62" r="2.5" className="dot" />)}
    </>
  ),
  deposits: (
    <>
      <line x1="8" y1="40" x2="152" y2="40" strokeDasharray="1 4" />
      <circle cx="80" cy="40" r="28" /><circle cx="80" cy="40" r="16" /><ellipse cx="80" cy="40" rx="44" ry="10" />
      <circle cx="80" cy="40" r="3.5" className="dot" /><circle cx="36" cy="40" r="2.5" className="dot" /><circle cx="124" cy="40" r="2.5" className="dot" /><circle cx="80" cy="12" r="2.5" className="dot" />
    </>
  ),
  cas: (
    <>
      {[0, 1, 2].map((i) => <rect key={i} x={46 + i * 10} y={14 + i * 6} width="48" height="36" rx="6" />)}
      <path d="M 78 44 l 6 6 l 12 -12" />
      <line x1="8" y1="70" x2="152" y2="70" strokeDasharray="1 4" />
    </>
  ),
  enrolled: (
    <>
      <path d="M 30 62 A 50 50 0 0 1 130 62" /><path d="M 46 62 A 34 34 0 0 1 114 62" /><ellipse cx="80" cy="62" rx="50" ry="8" />
      <line x1="80" y1="12" x2="80" y2="62" strokeDasharray="1 4" />
      <circle cx="80" cy="12" r="3" className="dot" /><circle cx="30" cy="62" r="2.5" className="dot" /><circle cx="130" cy="62" r="2.5" className="dot" />
    </>
  ),
  deferred: (
    <>
      <line x1="8" y1="40" x2="152" y2="40" strokeDasharray="1 4" />
      <path d="M 58 40 C 58 14, 102 14, 102 40 S 58 66, 58 40" /><path d="M 100 30 l 3 10 l -10 -2" />
      <circle cx="8" cy="40" r="2.5" className="dot" /><circle cx="152" cy="40" r="2.5" className="dot" />
    </>
  ),
  live: (
    <>
      <path d="M 8 44 H 46 L 56 24 L 68 62 L 80 14 L 92 56 L 102 36 L 110 44 H 152" />
      <circle cx="80" cy="14" r="2.5" className="dot" /><circle cx="8" cy="44" r="2.5" className="dot" /><circle cx="152" cy="44" r="2.5" className="dot" />
    </>
  ),
  clock: (
    <>
      <line x1="8" y1="40" x2="152" y2="40" strokeDasharray="1 4" />
      <circle cx="80" cy="40" r="28" /><path d="M 80 12 A 28 28 0 0 1 106 50" strokeWidth="2.4" />
      <path d="M 80 24 V 40 L 92 48" /><circle cx="80" cy="40" r="2.5" className="dot" /><circle cx="106" cy="50" r="2.5" className="dot" />
    </>
  ),
  pre: (
    <>
      <line x1="8" y1="66" x2="152" y2="66" strokeDasharray="1 4" />
      <rect x="52" y="22" width="34" height="42" rx="4" transform="rotate(-10 69 43)" /><rect x="66" y="18" width="34" height="44" rx="4" /><rect x="80" y="22" width="34" height="42" rx="4" transform="rotate(10 97 43)" />
      <path d="M 74 32 H 92 M 74 40 H 92 M 74 48 H 86" />
    </>
  ),
  empty: (
    <>
      <line x1="8" y1="66" x2="152" y2="66" strokeDasharray="1 4" />
      <path d="M 64 14 H 90 L 100 24 V 64 H 64 Z" strokeDasharray="3 3" /><path d="M 90 14 V 24 H 100" strokeDasharray="3 3" />
      <circle cx="82" cy="42" r="8" /><line x1="76" y1="48" x2="88" y2="36" />
    </>
  ),
  send: (
    <>
      <path d="M 8 60 C 40 60, 52 30, 80 34" strokeDasharray="1 4" />
      <path d="M 82 34 L 126 16 L 110 56 L 100 40 Z" /><path d="M 100 40 L 126 16" />
      <circle cx="8" cy="60" r="2.5" className="dot" /><circle cx="140" cy="12" r="2.5" className="dot" />
    </>
  ),
  hourglass: (
    <>
      <line x1="8" y1="40" x2="152" y2="40" strokeDasharray="1 4" />
      <path d="M 64 12 H 96 M 64 68 H 96 M 68 12 C 68 30, 92 30, 92 40 C 92 50, 68 50, 68 68 M 92 12 C 92 30, 68 30, 68 40 C 68 50, 92 50, 92 68" />
      <path d="M 74 62 Q 80 54 86 62 Z" className="fill" /><circle cx="80" cy="44" r="1.8" className="dot" />
    </>
  ),
  span: (
    <>
      <line x1="16" y1="48" x2="144" y2="48" />
      {Array.from({ length: 17 }, (_, i) => <line key={i} x1={16 + i * 8} y1="48" x2={16 + i * 8} y2={i % 4 ? 44 : 40} />)}
      <path d="M 36 48 V 22 M 100 48 V 22" /><path d="M 40 26 H 96 M 44 22 L 40 26 L 44 30 M 92 22 L 96 26 L 92 30" />
      <circle cx="36" cy="48" r="3" className="dot" /><circle cx="100" cy="48" r="3" className="dot" />
    </>
  ),
  seal: (
    <>
      <line x1="8" y1="40" x2="152" y2="40" strokeDasharray="1 4" />
      <path d={Array.from({ length: 24 }, (_, i) => { const r = i % 2 ? 24 : 30; const a = (i / 24) * Math.PI * 2; return `${i ? 'L' : 'M'} ${(80 + r * Math.cos(a)).toFixed(1)} ${(40 + r * Math.sin(a)).toFixed(1)}`; }).join(' ') + ' Z'} />
      <circle cx="80" cy="40" r="17" /><path d="M 72 40 l 6 6 l 11 -12" />
    </>
  ),
  funnel: (
    <>
      <path d="M 30 14 H 130 L 96 46 V 66 L 64 58 V 46 Z" />
      <line x1="8" y1="14" x2="30" y2="14" strokeDasharray="1 4" /><line x1="130" y1="14" x2="152" y2="14" strokeDasharray="1 4" />
      {[46, 64, 82, 100, 116].map((x) => <circle key={x} cx={x} cy="22" r="2.5" className="dot" />)}<circle cx="80" cy="40" r="2.5" className="dot" />
    </>
  ),
  passport: (
    <>
      <line x1="8" y1="70" x2="152" y2="70" strokeDasharray="1 4" />
      <rect x="62" y="10" width="38" height="54" rx="5" /><circle cx="81" cy="32" r="11" /><ellipse cx="81" cy="32" rx="5" ry="11" /><line x1="70" y1="32" x2="92" y2="32" />
      <line x1="70" y1="52" x2="92" y2="52" />
    </>
  ),
  stamp: (
    <>
      <line x1="8" y1="40" x2="152" y2="40" strokeDasharray="1 4" />
      <circle cx="80" cy="40" r="28" /><circle cx="80" cy="40" r="22" strokeDasharray="2 3" /><path d="M 70 40 l 7 7 l 14 -15" strokeWidth="2" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = (i / 8) * Math.PI * 2; return <line key={i} x1={80 + 33 * Math.cos(a)} y1={40 + 33 * Math.sin(a)} x2={80 + 38 * Math.cos(a)} y2={40 + 38 * Math.sin(a)} />; })}
    </>
  ),
  pause: (
    <>
      <line x1="8" y1="40" x2="152" y2="40" strokeDasharray="1 4" />
      <circle cx="80" cy="40" r="26" /><circle cx="80" cy="40" r="32" strokeDasharray="2 4" />
      <path d="M 72 28 V 52 M 88 28 V 52" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  rise: (
    <>
      {[20, 40, 60].map((y) => <line key={y} x1="8" y1={y} x2="152" y2={y} strokeDasharray="1 4" opacity=".6" />)}
      <path d="M 12 64 C 40 62, 52 50, 72 46 S 104 40, 116 26" /><path d="M 116 26 C 126 16, 136 14, 148 10" strokeDasharray="3 3" />
      <circle cx="72" cy="46" r="2.5" className="dot" /><circle cx="116" cy="26" r="3" className="dot" /><circle cx="148" cy="10" r="2.5" className="dot" />
    </>
  ),
  people: (
    <>
      <line x1="8" y1="66" x2="152" y2="66" strokeDasharray="1 4" />
      {[[58, 0.8], [80, 1], [102, 0.8]].map(([x, k]) => (
        <g key={x}>
          <circle cx={x} cy={34 - (k as number) * 4} r={9 * (k as number)} />
          <path d={`M ${x - 16 * (k as number)} 66 C ${x - 16 * (k as number)} 50, ${x + 16 * (k as number)} 50, ${x + 16 * (k as number)} 66`} />
        </g>
      ))}
    </>
  ),
  stop: (
    <>
      <line x1="8" y1="40" x2="52" y2="40" strokeDasharray="1 4" />
      <circle cx="80" cy="40" r="26" /><line x1="62" y1="58" x2="98" y2="22" />
      <circle cx="52" cy="40" r="2.5" className="dot" /><path d="M 108 40 H 152" strokeDasharray="1 4" opacity=".4" />
    </>
  ),
};

const Go = () => (
  <span className="dst__go" aria-hidden="true">
    <svg viewBox="0 0 16 16" width="14" height="14"><path d="M5 11 L11 5 M6 5 H11 V10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </span>
);

/** `rows` are applications by default; Finance's tiles carry commission lines (9 Dec). */
export function TileCards<T = DashApp>({ items, open, label = 'Totals' }: { items: StatCard<T>[]; open: (t: string, r: T[]) => void; label?: string }) {
  return (
    <ul className={`dst dst--${items.length}`} aria-label={label}>
      {items.map((t) => {
        const hue = t.hue ?? HUE_OF[t.k] ?? 'blue';
        const art = t.art ?? (t.k as Art);
        const body = (
          <>
            <span className="dst__top">
              <span className="dst__label">{t.label}</span>
              {!t.still && <Go />}
            </span>
            <svg className="dst__art" viewBox="0 0 160 80" aria-hidden="true">{ART[art]}</svg>
            <span className="dst__n num">{t.n ?? fmt(t.rows.length)}</span>
            <span className="dst__line">{t.line}</span>
          </>
        );
        return (
          <li key={t.k}>
            {t.still || t.extra ? (
              <div className={`dst__tile is-${t.k} hue-${hue}${t.still ? ' is-still' : ''}`}>
                {t.still ? body : (
                  <button type="button" className="dst__main" disabled={!t.rows.length} onClick={() => open(t.label, t.rows)}>
                    {body}
                  </button>
                )}
                {t.extra && <span className="dst__extra">{t.extra}</span>}
              </div>
            ) : (
              <button type="button" className={`dst__tile is-${t.k} hue-${hue}`} disabled={!t.rows.length} onClick={() => open(t.label, t.rows)}>
                {body}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
