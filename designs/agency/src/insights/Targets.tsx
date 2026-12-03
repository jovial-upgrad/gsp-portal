import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { Sheet } from '../components/Sheet';
import { Checkbox, Field, SelectInput, TextInput } from '../components/forms';
import { ChangeLog, DASH_PER_PAGE } from './parts';
import { Icon } from '../components/Icon';
import { Filter, PageHead, Pager, downloadCsv, useAsk, usePaged } from '../institution/records/parts';
import { todayIso } from '../institution/data/records';
import {
  byFrom,
  coverage,
  dayText,
  deleteLog,
  editTarget,
  fyPeriods,
  grainText,
  kindText,
  markProjection,
  PROJECTION,
  templateCols,
  templateFile,
  isRevenue,
  metricName,
  metricCols,
  readPeriod,
  readTargets,
  REVENUE_LEVELS,
  saveRow,
  scoped,
  TARGET_LEVELS,
  TEMPLATE_GRAINS,
  templateRows,
  uploadLog,
  VERSION_KINDS,
  versionRows,
  type ReadRow,
  type Scope,
  type TargetLevel,
  type TargetLog,
  type TargetRow,
  type TargetVersion,
  type VersionKind,
} from './targets';

type Store = { versions: TargetVersion[]; log: TargetLog[] };
/**
 * Admin › Targets (Jovial, 18 Nov; 3 Dec): the business's targets as dated versions (AOP, revisions, projections),
 * uploaded as a CSV or changed on screen. A version that has started is never rewritten: a change makes a new version
 * from today (one made today takes later changes). Every change is in the log, old → new. The version picked here is
 * the one every dashboard compares with. Coverage shows, per level, how many have a target.
 */
export function Targets({
  names,
  versions,
  log,
  setTargets,
  version,
  picker,
  currencies,
  scope,
  me,
  say,
  fyStart = 4,
  nextFrom = 2,
  readOnly = false,
  note,
}: {
  fyStart?: number;
  nextFrom?: number;
  names: Record<TargetLevel, string[]>;
  versions: TargetVersion[];
  log: TargetLog[];
  setTargets: (fn: (s: Store) => Store) => void;
  /** The version the dashboards compare with (the picker's choice). */
  version?: TargetVersion;
  picker: ReactNode;
  currencies: string[];
  /** A BDM sees only their own targets and their region's. */
  scope: Scope | null;
  me: string;
  say: (t: string) => void;
  /** 3 Dec: without Edit in the dashboard access, versions are looked at and downloaded, never changed. */
  readOnly?: boolean;
  note?: ReactNode;
}) {
  const today = todayIso();
  const [up, setUp] = useState(false);
  const [edit, setEdit] = useState<{ row?: TargetRow } | null>(null);
  const [levels, setLevels] = useState<string[]>([]);
  const [periods, setPeriods] = useState<string[]>([]);
  const [allLog, setAllLog] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const { ask, dialog } = useAsk();
  const cols = metricCols(currencies);
  const v = version ? scoped(version, scope) : undefined;
  // this financial year (it starts in the Dashboard settings' month): the template's quarters
  const now = new Date();
  const thisFy = now.getMonth() + 1 >= fyStart ? now.getFullYear() + 1 : now.getFullYear();
  // next year's template too, from the Dashboard setting's month until the year starts (18 Nov)
  const m = now.getMonth() + 1;
  const fys = (m - nextFrom + 12) % 12 < (fyStart - nextFrom + 12) % 12 ? [thisFy, thisFy + 1] : [thisFy];
  const [tfy, setTfy] = useState(thisFy);
  const fy = fys.includes(tfy) ? tfy : thisFy;
  const rows = (v?.rows ?? []).filter((r) => (!levels.length || levels.includes(r.level)) && (!periods.length || periods.includes(r.period)));
  // 3 Dec: 10 a page, as every dashboard table (Download has them all)
  const pg = usePaged(rows, [rows.length, version?.id, levels.join(), periods.join()], DASH_PER_PAGE);
  const where = version && !readOnly ? editTarget(versions, version.id, today) : null;
  const cov = useMemo(() => coverage(version, names), [version, names]);
  const shownLog = (scope ? log.filter((l) => !l.level || (v?.rows.some((r) => r.level === l.level && r.name === l.name) ?? false) || l.what !== 'edit') : log).filter((l) => l.area === 'targets' && (allLog || l.versionId === version?.id));
  const canDelete = (x: TargetVersion) => x.from >= today;
  const remove = (x: TargetVersion) => {
    setTargets((s) => ({ versions: s.versions.filter((y) => y.id !== x.id), log: [deleteLog(x, me, Date.now()), ...s.log] }));
    say(`${x.name} deleted.`);
  };
  const cell = (r: TargetRow, k: string) => (r.values[k] !== undefined ? r.values[k].toLocaleString('en-GB') : <span className="tgm__none">No target</span>);
  return (
    <div className="ins">
      <PageHead title="Targets" lead="What the business aims for, for the company and by sales region, BDM, RP, destination, university or IP, per month or quarter. Leadership compares with the version picked here: the latest active one unless you pick another.">
        {!readOnly && (
          <>
            <Button iconLeft={<Icon name="upload" size={18} />} onClick={() => setUp(true)}>
              Upload targets
            </Button>
          </>
        )}
      </PageHead>
      {note}
      <section className="ins-card">
        <h2 className="ins-card__t">How targets get in, and where they show</h2>
        <ol className="ins-steps">
          <li>
            <strong>Download a template</strong> below: one per level ({TARGET_LEVELS.join(', ')}) and period type (quarterly or monthly), every name the portal knows at the level already in it, for FY{String(fy).slice(2)}. Fill only what the business sets; empty rows are skipped. Revenue has a column per currency ({currencies.join(', ')}), never converted, at the levels revenue is counted for. A file with a quarter row and month rows for the same name and target uses the quarter row; the upload lists the month lines ignored.
          </li>
          <li>
            <strong>Upload targets</strong> as a dated version (AOP or a revision; tick <strong>Projection</strong> for a country manager’s projection, which is never the default), or <strong>change a value on screen</strong>. A version that has started stays as it was: a change makes a new version from today. Every change is in the log below.
          </li>
          <li>
            Targets count <strong>unique students</strong> (a deferral once), applications by <strong>intake</strong>, revenue by <strong>invoice month</strong>, over the dashboard's intake filter, else this financial year, shown as actual / target · share reached.
            <ul>
              <li>Only <strong>Leadership</strong> compares with targets (Jovial, 3 Dec): Targets by level (every level), the pack's destination and BDM targets, the Country report's region targets. No other dashboard shows them, and no RP screen.</li>
            </ul>
          </li>
        </ol>
      </section>
      {!readOnly && (
        <section className="ins-card ins-card--flush" aria-labelledby="tg-tpl-t">
          <div className="ins-card__head">
            <div>
              <h2 id="tg-tpl-t" className="ins-card__t">
                Templates
              </h2>
              <p className="ins-card__sub">One per level and period type, with the level’s names and columns, for FY{String(fy).slice(2)}{fys.length > 1 ? ' (next year’s is offered from the Dashboard settings’ month)' : ''}</p>
            </div>
            <span className="ins-acts">
              {fys.length > 1 && (
                <SelectInput id="tg-fy" aria-label="Template year" value={String(fy)} onChange={(e) => setTfy(+e.target.value)}>
                  {fys.map((y) => (
                    <option key={y} value={y}>
                      {`FY${String(y).slice(2)}`}
                    </option>
                  ))}
                </SelectInput>
              )}
              <Button variant="secondary" size="sm" aria-expanded={tplOpen} onClick={() => setTplOpen(!tplOpen)}>
                {tplOpen ? 'Hide templates' : 'Show templates'}
              </Button>
            </span>
          </div>
          {tplOpen && (
            <div className="ins-scroll">
              <table className="itab ins-tab tg-tpl">
                <thead>
                  <tr>
                    <th scope="col">Level</th>
                    <th scope="col" className="n">Names</th>
                    <th scope="col">Columns</th>
                    {TEMPLATE_GRAINS.map((g) => (
                      <th key={g} scope="col">
                        {grainText(g)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...TARGET_LEVELS.map((l) => [l] as TargetLevel[]), [...TARGET_LEVELS]].map((ls) => {
                    const one = ls.length === 1 ? ls[0] : null;
                    const tcols = templateCols(ls, currencies);
                    return (
                      <tr key={one ?? 'all'}>
                        <td>{one ?? 'Every level'}</td>
                        <td className="n">{ls.reduce((n, l) => n + names[l].length, 0).toLocaleString('en-GB')}</td>
                        <td className="tg-tpl__cols">{!tcols.some((c) => isRevenue(c.key)) ? 'Stages only: no revenue at this level' : one ? `Stages and revenue (${currencies.join(', ')})` : `Stages and revenue (${currencies.join(', ')}; revenue only at ${REVENUE_LEVELS.join(', ')})`}</td>
                        {TEMPLATE_GRAINS.map((g) => (
                          <td key={g}>
                            <button type="button" className="tg-edit" aria-label={`Download the ${grainText(g).toLowerCase()} template for ${one ?? 'every level'}`} onClick={() => downloadCsv(templateFile(fy, one, g), templateRows(names, fy, fyStart, g, ls, currencies))}>
                              Download
                            </button>
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      <div className="ins-tgbar">{picker}</div>
      {version && v ? (
        <>
          {!scope && (
            <section className="ins-card" aria-labelledby="tg-cov-t">
              <div className="ins-card__head">
                <div>
                  <h2 id="tg-cov-t" className="ins-card__t">
                    Coverage
                  </h2>
                  <p className="ins-card__sub">Per level, how many of those the portal knows have a target in {version.name}.</p>
                </div>
              </div>
              <div className="tg-cov" role="list">
                {cov.map((c) => (
                  <div key={c.level} className="tg-cov__row" role="listitem" aria-label={`${c.level}: ${c.have} of ${c.total} with a target`}>
                    <span>{c.level}</span>
                    <span className="tg-cov__bar">
                      <span className="tg-cov__fill" style={{ width: `${c.total ? (c.have / c.total) * 100 : 0}%` }} />
                    </span>
                    <span className="tg-cov__n">
                      {c.have} of {c.total}
                    </span>
                    {c.missing.length > 0 && c.have > 0 && (
                      <details>
                        <summary>{`${c.missing.length} without a target`}</summary>
                        {c.missing.slice(0, 60).join(', ')}
                        {c.missing.length > 60 ? ` and ${c.missing.length - 60} more` : ''}
                      </details>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
          <section className="ins-card ins-card--flush">
            <div className="ins-card__head">
              <div>
                <h2 className="ins-card__t">{version.name}</h2>
                <p className="ins-card__sub">
                  {kindText(version)}, in use from {dayText(version.from)}
                  {version.from > today ? ' (not started)' : ''} · by {version.by} on {dayText(version.at)}
                  {version.base ? ` · made from ${versions.find((x) => x.id === version.base)?.name ?? 'an earlier version'}` : ''}
                  {scope ? ' · your own targets and your region’s' : ''}
                </p>
              </div>
              <span className="ins-acts">
                <Filter id="tg-flevel" label="Level" all="All levels" value={levels} options={[...new Set(v.rows.map((r) => r.level))]} onChange={setLevels} />
                <Filter id="tg-period" label="Period" all="All periods" value={periods} options={[...new Set(v.rows.map((r) => r.period))]} onChange={setPeriods} />
                <Button variant="secondary" size="sm" onClick={() => downloadCsv(`${version.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`, versionRows(v, currencies))}>
                  Download
                </Button>
                {!readOnly && !where?.blocked && (
                  <Button size="sm" onClick={() => setEdit({})}>
                    Add a target
                  </Button>
                )}
                {!readOnly && !scope && (
                  <span className="tg-proj">
                    <Checkbox id="tg-proj" checked={!!version.projection} onChange={(on) => (setTargets((st) => markProjection(st, version.id, on, me, Date.now())), say(on ? `${version.name} is marked as a projection.` : `${version.name} is no longer a projection.`))}>
                      {PROJECTION}
                    </Checkbox>
                  </span>
                )}
                {!readOnly && canDelete(version) && (
                  <Button variant="secondary" size="sm" onClick={() => ask(`Delete ${version.name}?`, 'Delete version', <p>It hasn’t been used yet. Its {version.rows.length} targets go; the deletion is logged.</p>, () => remove(version))}>
                    Delete
                  </Button>
                )}
              </span>
            </div>
            {!readOnly && where && (
              <p className="ins-note" style={{ padding: '0 var(--sp-20) var(--sp-12)' }} role="note">
                {where.blocked ?? (where.make ? `${version.name} started on ${dayText(version.from)}: a change makes a new version from today, and ${version.name} stays as it was.` : where.into && where.into.id !== version.id ? `Changes go into ${where.into.name}, made from it today.` : 'Changes are made in this version: it starts today or later.')}
              </p>
            )}
            <div className="ins-scroll">
              <table className="itab ins-tab">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Level</th>
                    <th scope="col">Period</th>
                    {cols.map((c) => (
                      <th key={c.key} scope="col" className="n">
                        {c.col}
                      </th>
                    ))}
                    {!readOnly && !where?.blocked && (
                      <th scope="col">
                        <span className="vh">Change</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((r) => (
                    <tr key={`${r.level}|${r.name}|${r.period}`}>
                      <td>{r.name}</td>
                      <td>{r.level}</td>
                      <td>{r.period}</td>
                      {cols.map((c) => (
                        <td key={c.key} className="n">
                          {cell(r, c.key)}
                        </td>
                      ))}
                      {!readOnly && !where?.blocked && (
                        <td>
                          <button type="button" className="tg-edit" aria-label={`Change ${r.name}, ${r.period}`} onClick={() => setEdit({ row: r })}>
                            Change
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ins-pager">
              <Pager pg={pg} what="targets" />
            </div>
            {!rows.length && <p className="ins-empty">{scope ? 'No targets of yours or your region’s in this version.' : 'No targets in this version for these filters.'}</p>}
          </section>
        </>
      ) : (
        <p className="muted">No targets yet. Upload the business’s targets to start.</p>
      )}
      <section className="ins-card" aria-labelledby="tg-log-t">
        <div className="ins-card__head">
          <div>
            <h2 id="tg-log-t" className="ins-card__t">
              Changes
            </h2>
            <p className="ins-card__sub">{allLog ? 'Every version' : `${version?.name ?? 'This version'} only`} · who, when, old → new, newest first</p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setAllLog(!allLog)}>
            {allLog ? 'This version only' : 'Every version'}
          </Button>
        </div>
        <ChangeLog lines={shownLog} />
      </section>
      {dialog}
      <EditSheet
        open={!!edit && !readOnly}
        row={edit?.row}
        version={version}
        versions={versions}
        names={names}
        currencies={currencies}
        periods={fyPeriods(thisFy, fyStart, 'Quarter').concat(fyPeriods(thisFy, fyStart, 'Month'))}
        onClose={() => setEdit(null)}
        onSave={(p) => {
          if (!version) return;
          let out: ReturnType<typeof saveRow> | null = null;
          setTargets((s) => {
            out = saveRow(s, { ...p, versionId: version.id, by: me, today, at: Date.now() });
            return { versions: out.versions, log: out.log };
          });
          const o = out as ReturnType<typeof saveRow> | null;
          if (o?.blocked) return say(o.blocked);
          setEdit(null);
          say(o?.made ? `Saved in ${o.into?.name}, a new version from today.` : `Saved in ${o?.into?.name ?? version.name}.`);
        }}
      />
      <UploadSheet
        open={up && !readOnly}
        names={names}
        currencies={currencies}
        versions={versions}
        today={today}
        onClose={() => setUp(false)}
        onSave={(p) => {
          const id = p.into || `tv-${Date.now()}`;
          const was = versions.find((x) => x.id === p.into);
          const nv: TargetVersion = { id, name: p.name, kind: p.kind, ...(p.projection ? { projection: true } : {}), from: p.from, by: me, at: today, rows: p.rows };
          setTargets((s) => ({ versions: [...s.versions.filter((x) => x.id !== p.into), nv], log: [uploadLog(nv, me, Date.now(), !!was, p.ignored), ...s.log] }));
          setUp(false);
          say(`${p.rows.length} targets saved in ${p.name}.`);
        }}
      />
    </div>
  );
}

/** Change one row's targets, or add one (3 Dec): the version it goes into is said before saving. */
function EditSheet({ open, row, version, versions, names, currencies, periods, onClose, onSave }: { open: boolean; row?: TargetRow; version?: TargetVersion; versions: TargetVersion[]; names: Record<TargetLevel, string[]>; currencies: string[]; periods: string[]; onClose: () => void; onSave: (p: { level: TargetLevel; name: string; period: string; values: Record<string, number | null> }) => void }) {
  const [level, setLevel] = useState<TargetLevel>(TARGET_LEVELS[0]);
  const [name, setName] = useState('');
  const [period, setPeriod] = useState('');
  const [vals, setVals] = useState<Record<string, string>>({});
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setLevel(row?.level ?? TARGET_LEVELS[0]);
    setName(row?.name ?? '');
    setPeriod(row?.period ?? '');
    setVals(Object.fromEntries(Object.entries(row?.values ?? {}).map(([k, x]) => [k, String(x)])));
    setTried(false);
  }, [open, row]);
  const today = todayIso();
  const where = version ? editTarget(versions, version.id, today) : null;
  const cols = metricCols(currencies).filter((c) => !isRevenue(c.key) || REVENUE_LEVELS.includes(level));
  const per = readPeriod(period);
  const taken = !row && per && version?.rows.some((r) => r.level === level && r.name === name && r.period === per.label);
  // 3 Dec: a month inside a quarter that has its own target: the quarter's is used
  const pr = row ? readPeriod(row.period) : per;
  const quarter = pr && pr.months.length === 1 ? version?.rows.find((r) => r.level === (row?.level ?? level) && r.name === (row?.name ?? name) && r.months.length > 1 && r.months.includes(pr.months[0])) : undefined;
  const e = {
    name: !name ? 'Pick who the target is for.' : null,
    period: !per ? 'Pick a quarter or a month.' : taken ? 'This one has targets already: use Change on its row.' : null,
    vals: cols.find((c) => vals[c.key] && !/^\d+(\.\d+)?$/.test(vals[c.key].replace(/,/g, ''))) ? 'Targets are whole numbers or decimals, no other characters.' : null,
  };
  const save = () => {
    setTried(true);
    if (e.name || e.period || e.vals) return;
    onSave({ level, name, period, values: Object.fromEntries(cols.map((c) => [c.key, vals[c.key]?.trim() ? +vals[c.key].replace(/,/g, '') : null])) });
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      wide
      className="iform"
      title={row ? `${row.name}, ${row.period}` : 'Add a target'}
      sub={where?.make ? `${version?.name} has started: saving makes a new version from today` : where?.into ? `In ${where.into.name}` : undefined}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={save}>Save</Button>
          </div>
        </div>
      }
    >
      <div className="iform__grid">
        {!row && (
          <>
            <Field id="te-level" label="Level" required>
              <SelectInput id="te-level" value={level} onChange={(ev) => (setLevel(ev.target.value as TargetLevel), setName(''))}>
                {TARGET_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field id="te-name" label="Name" required error={tried ? e.name : null}>
              <SelectInput id="te-name" value={name} placeholder="Pick one" allowEmpty onChange={(ev) => setName(ev.target.value)}>
                {names[level].map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field id="te-period" label="Period" required error={tried ? e.period : null} hint="A quarter or a month of this financial year.">
              <SelectInput id="te-period" value={period} placeholder="Pick one" allowEmpty onChange={(ev) => setPeriod(ev.target.value)}>
                {periods.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </SelectInput>
            </Field>
          </>
        )}
        {cols.map((c) => (
          <Field key={c.key} id={`te-${c.key.replace(':', '-')}`} label={c.col} hint={row && row.values[c.key] !== undefined ? `Now ${row.values[c.key].toLocaleString('en-GB')}. Empty: no target.` : 'Empty: no target.'}>
            <TextInput id={`te-${c.key.replace(':', '-')}`} inputMode="decimal" value={vals[c.key] ?? ''} onChange={(ev) => setVals({ ...vals, [c.key]: ev.target.value })} />
          </Field>
        ))}
        {tried && e.vals && (
          <p className="iform__wide" role="alert" style={{ color: 'var(--bad)' }}>
            {e.vals}
          </p>
        )}
        {quarter && (
          <p className="iform__wide cmuted" role="note">
            {quarter.period} has a quarter target for {Object.keys(quarter.values).map(metricName).join(', ')}: the dashboards use the quarter’s for {Object.keys(quarter.values).length === 1 ? 'it' : 'those'}, not this month’s.
          </p>
        )}
        {!REVENUE_LEVELS.includes(row?.level ?? level) && <p className="iform__wide cmuted">Revenue isn’t counted per {level}: the commission lines don’t carry it.</p>}
      </div>
    </Sheet>
  );
}

function UploadSheet({ open, names, currencies, versions, today, onClose, onSave }: { open: boolean; names: Record<TargetLevel, string[]>; currencies: string[]; versions: TargetVersion[]; today: string; onClose: () => void; onSave: (p: { name: string; into: string; kind: VersionKind; projection: boolean; from: string; rows: TargetRow[]; ignored: number }) => void }) {
  const [into, setInto] = useState('');
  const [proj, setProj] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<VersionKind>(VERSION_KINDS[1]);
  const [from, setFrom] = useState(today);
  const [read, setRead] = useState<ReadRow[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setInto('');
    setName('');
    setKind(VERSION_KINDS[1]);
    setProj(false);
    setFrom(today);
    setRead([]);
    setErr(null);
    setTried(false);
  }, [open, today]);
  // 3 Dec: only a version that hasn't started (or starts today) can be replaced; a started one keeps its history
  const replaceable = byFrom(versions).filter((x) => x.from >= today);
  const was = versions.find((x) => x.id === into);
  const good = useMemo(() => read.flatMap((r) => (r.row ? [r.row] : [])), [read]);
  const bad = read.filter((r) => r.error);
  const warned = read.filter((r) => r.warning);
  const v = name.trim();
  const e = {
    name: !into && !v ? 'Name the version, like “AOP FY28”.' : !into && versions.some((x) => x.name.toLowerCase() === v.toLowerCase()) ? 'There’s a version with this name: pick it under “Replace a version”, or name this one differently.' : null,
    from: !into && !/^\d{4}-\d{2}-\d{2}$/.test(from) ? 'Pick the day it’s in use from.' : !into && from < today ? 'A version starts today or later: the past stays as it was.' : null,
    file: !read.length ? err ?? 'Choose a file.' : !good.length ? 'No line in the file can be used.' : null,
  };
  const save = () => {
    setTried(true);
    if (e.name || e.file || e.from) return;
    onSave({ name: was ? was.name : v, into, kind: was ? was.kind : kind, projection: was ? !!was.projection : proj, from: was ? was.from : from, rows: good, ignored: warned.length });
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      wide
      className="iform"
      title="Upload targets"
      sub="A CSV with Level, Name, Period and a column per target"
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={save}>Save {good.length ? `${good.length} targets` : 'targets'}</Button>
          </div>
        </div>
      }
    >
      <div className="iform__grid">
        <Field id="tu-into" label="Replace a version" hint="Only a version that hasn’t started can be replaced. Leave it empty to make a new version.">
          <SelectInput id="tu-into" value={into} placeholder="None: a new version" allowEmpty onChange={(ev) => setInto(ev.target.value)}>
            {replaceable.map((x) => (
              <option key={x.id} value={x.id}>
                {`${x.name}, from ${dayText(x.from)}`}
              </option>
            ))}
          </SelectInput>
        </Field>
        {!into && (
          <>
            <Field id="tu-name" label="Version name" required error={tried ? e.name : null}>
              <TextInput id="tu-name" value={name} maxLength={40} onChange={(ev) => setName(ev.target.value)} />
            </Field>
            <Field id="tu-kind" label="Kind" required hint="The dashboards default to the latest AOP or revision that has started.">
              <SelectInput id="tu-kind" value={kind} onChange={(ev) => setKind(ev.target.value as VersionKind)}>
                {VERSION_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <div className="iform__wide">
              <Checkbox id="tu-proj" checked={proj} onChange={setProj} hint="A country manager’s projection: never the default; a dashboard compares with it only when it’s picked, and the picker marks it.">
                {PROJECTION}
              </Checkbox>
            </div>
            <Field id="tu-from" label="In use from" required error={tried ? e.from : null}>
              <input id="tu-from" className="control" type="date" min={today} value={from} onChange={(ev) => setFrom(ev.target.value)} />
            </Field>
          </>
        )}
        <Field id="tu-file" label="Targets file" required className="iform__wide" hint={`Levels: ${TARGET_LEVELS.join(', ')}. Periods: a month (2027-02) or a quarter (OND 26). Targets: ${metricCols(currencies).map((m) => m.col).join(', ')}. RPs by name and ID, or by ID.`} error={tried ? e.file : null}>
          <input
            id="tu-file"
            type="file"
            accept=".csv,text/csv"
            onChange={async (ev) => {
              const file = ev.target.files?.[0];
              if (!file) return;
              const out = readTargets(await file.text(), names, currencies);
              setRead(out.rows);
              setErr(out.error ?? null);
            }}
          />
        </Field>
        {read.length > 0 && (
          <p className="iform__wide cmuted" role="status">
            {good.length} {good.length === 1 ? 'line' : 'lines'} ready{bad.length ? `, ${bad.length} left out` : ''}{warned.length ? `, ${warned.length} month ${warned.length === 1 ? 'line' : 'lines'} ignored for a quarter row` : ''}.
          </p>
        )}
        {warned.length > 0 && (
          <div className="iform__wide tg-warn" role="alert">
            <p>
              <strong>Month and quarter rows for the same target:</strong> the quarter row is used. Ignored:
            </p>
            <table className="itab ins-tab">
              <thead>
                <tr>
                  <th scope="col">Line</th>
                  <th scope="col">What’s ignored</th>
                </tr>
              </thead>
              <tbody>
                {warned.map((r) => (
                  <tr key={r.line}>
                    <td>{r.line}</td>
                    <td>{r.warning}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {bad.length > 0 && (
          <table className="iform__wide itab ins-tab">
            <thead>
              <tr>
                <th scope="col">Line</th>
                <th scope="col">Why it’s left out</th>
              </tr>
            </thead>
            <tbody className="ins-bad">
              {bad.slice(0, 20).map((r) => (
                <tr key={r.line}>
                  <td>{r.line}</td>
                  <td>{r.error}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Sheet>
  );
}
