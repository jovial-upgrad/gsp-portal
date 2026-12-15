import { useMemo, useState } from 'react';
import { inPeriod, keyOf, LEVELS, quarters, students, enrolledOf, THIS_FY, fyLabel, yearPeriod, type Level } from './leadership';
import { targetOf, versionFor, type Measure, type TState } from './targets';
import { ListSheet, Seg, fmt } from './shared';
import type { DashApp } from './data';

/** Whose targets the viewer may see as their own (R276): themselves as a BDM, their sales regions and their RPs. */
export type MyScope = { self: string; regions: string[]; rps: string[] };

/**
 * Your targets (R276, 3 Dec; brought back 15 Dec, Jovial): a person whose targets are set per person (a BDM in the
 * version in use) sees their own targets and progress first: their own, their sales regions' and their RPs', by
 * quarter and the year, applications or enrolments (unique students by course start), actual / target and the share.
 * Read from the target versions each level uses and the dashboards' applications; the rest of Targets stays below.
 */
export function MyTargets({ ts, scope, apps }: { ts: TState; scope: MyScope; apps: DashApp[] }) {
  const [measure, setMeasure] = useState<Exclude<Measure, 'rev'>>('enrol');
  const [list, setList] = useState<{ title: string; rows: DashApp[] } | null>(null);
  const fy = THIS_FY;
  const periods = [...quarters(fy), yearPeriod(fy)];
  // the keys to show, each at its level, only where the version that level uses has a target for it this year
  const rows = useMemo(() => {
    const want: [Level, string][] = [['bdm', scope.self], ...scope.regions.map((r) => ['region', r] as [Level, string]), ...scope.rps.map((r) => ['rp', r] as [Level, string])];
    return want.filter(([lv, k]) => {
      const v = versionFor(ts, lv);
      return !!v && ts.rows.some((r) => r.version === v.id && r.level === lv && r.key === k && r.fy === fy);
    });
  }, [ts, scope, fy]);
  if (!rows.length) return null;
  const word = measure === 'apps' ? 'applied' : 'enrolled';
  return (
    <section className="card dov__unis" id="dtg-mine" aria-labelledby="dtg-mine-h">
      <div className="dov__uhead">
        <div>
          <h2 className="dov__h" id="dtg-mine-h">
            Your targets, {fyLabel(fy)}
          </h2>
          <p className="dov__clead">Your own, your sales region’s and your RPs’, against the version each level uses: unique students by course start, actual / target and the share reached. Everyone’s targets are below.</p>
        </div>
        <Seg id="dtg-mine-m" label="Measure" value={measure} onChange={setMeasure} opts={[['apps', 'Applications'], ['enrol', 'Enrolments']]} />
      </div>
      <div className="dad__scroll">
        <table className="dov__utab" id="dtg-mine-tab">
          <thead>
            <tr>
              <th scope="col">Target</th>
              {periods.map((p) => (
                <th scope="col" key={p.key} title={p.tip}>
                  {p.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([lv, k]) => {
              const v = versionFor(ts, lv)!;
              const mine = apps.filter((a) => keyOf(lv, a) === k);
              return (
                <tr key={`${lv}-${k}`}>
                  <th scope="row">
                    <span className="dov__uname">
                      {k}
                      <span className="dov__sub">
                        {LEVELS.find((l) => l.key === lv)!.label} · {v.name}
                      </span>
                    </span>
                  </th>
                  {periods.map((p) => {
                    const r = inPeriod(mine, fy, p);
                    const counted = measure === 'apps' ? r : enrolledOf(r);
                    const n = students(counted);
                    const t = targetOf(ts, v.id, lv, k, measure, fy, p.months);
                    return (
                      <td key={p.key}>
                        {n ? (
                          <button type="button" className="dov__nlink num" aria-label={`${k}, ${p.label}: ${fmt(n)} ${word}`} onClick={() => setList({ title: `${k}, ${p.label}: ${word}`, rows: counted })}>
                            {fmt(n)}
                          </button>
                        ) : (
                          <span className="num">0</span>
                        )}
                        {t !== null ? <span className="num"> / {fmt(t)}</span> : <span className="dle__none"> · No target</span>}
                        {t ? <span className="dov__sub num">{Math.round((n / t) * 100)}%</span> : null}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ListSheet open={!!list} title={list?.title ?? ''} rows={list?.rows ?? []} onClose={() => setList(null)} />
    </section>
  );
}
