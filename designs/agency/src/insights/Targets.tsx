import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { Sheet } from '../components/Sheet';
import { Field, SelectInput, TextInput } from '../components/forms';
import { Icon } from '../components/Icon';
import { Filter, PageHead, downloadCsv, useAsk } from '../institution/records/parts';
import { todayIso } from '../institution/data/records';
import {
  byFrom,
  coverage,
  dayText,
  editTarget,
  fyPeriods,
  isRevenue,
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
  type TemplateGrain,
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
  const [grain, setGrain] = useState<TemplateGrain>(TEMPLATE_GRAINS[0]);
  const [tlevel, setTlevel] = useState('');
  const fy = fys.includes(tfy) ? tfy : thisFy;
  const rows = (v?.rows ?? []).filter((r) => (!levels.length || levels.includes(r.level)) && (!periods.length || periods.includes(r.period)));
  const where = version && !readOnly ? editTarget(versions, version.id, today) : null;
  const cov = useMemo(() => coverage(version, names), [version, names]);
  const shownLog = (scope ? log.filter((l) => !l.level || (v?.rows.some((r) => r.level === l.level && r.name === l.name) ?? false) || l.what !== 'edit') : log).filter((l) => allLog || l.versionId === version?.id);
  const canDelete = (x: TargetVersion) => x.from >= today;
  const remove = (x: TargetVersion) => {
    setTargets((s) => ({ versions: s.versions.filter((y) => y.id !== x.id), log: [{ id: `tl-${Date.now()}`, at: Date.now(), by: me, versionId: x.id, version: x.name, what: 'delete', text: `${me} deleted ${x.name} (${x.kind}, from ${dayText(x.from)}) before it was used.` }, ...s.log] }));
    say(`${x.name} deleted.`);
  };
  const cell = (r: TargetRow, k: string) => (r.values[k] !== undefined ? r.values[k].toLocaleString('en-GB') : <span className="tgm__none">No target</span>);
  return (
    <div className="ins">
      <PageHead title="Targets" lead="What the business aims for, for the company and by sales region, BDM, RP, destination, university or IP, per month or quarter. Every dashboard compares with the version picked here: the latest active one unless you pick another.">
        {!readOnly && fys.length > 1 && (
          <SelectInput id="tg-fy" aria-label="Template year" value={String(fy)} onChange={(e) => setTfy(+e.target.value)}>
            {fys.map((y) => (
              <option key={y} value={y}>
                {`FY${String(y).slice(2)}`}
              </option>
            ))}
          </SelectInput>
        )}
        {!readOnly && (
          <>
            <SelectInput id="tg-grain" aria-label="Template rows per" value={grain} onChange={(e) => setGrain(e.target.value as TemplateGrain)}>
              {TEMPLATE_GRAINS.map((g) => (
                <option key={g} value={g}>
                  {`Per ${g.toLowerCase()}`}
                </option>
              ))}
            </SelectInput>
            <SelectInput id="tg-level" aria-label="Template level" value={tlevel} placeholder="Every level" allowEmpty onChange={(e) => setTlevel(e.target.value)}>
              {TARGET_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </SelectInput>
            <Button variant="secondary" iconLeft={<Icon name="download" size={18} />} onClick={() => downloadCsv(`targets-template-fy${String(fy).slice(2)}${tlevel ? `-${tlevel.toLowerCase().replace(/\W+/g, '-')}` : ''}-${grain.toLowerCase()}.csv`, templateRows(names, fy, fyStart, grain, tlevel ? [tlevel as TargetLevel] : TARGET_LEVELS, currencies))}>
              Download template
            </Button>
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
            <strong>Download template</strong>: every name the portal knows at each level ({TARGET_LEVELS.join(', ')}), one row per quarter (or per month) of FY{String(fy).slice(2)}. Fill only what the business sets; empty rows are skipped. Revenue has a column per currency ({currencies.join(', ')}), never converted.
          </li>
          <li>
            <strong>Upload targets</strong> as a dated version (AOP, a revision, a projection), or <strong>change a value on screen</strong>. A version that has started stays as it was: a change makes a new version from today. Every change is in the log below.
          </li>
          <li>
            Targets count <strong>unique students</strong> (a deferral once), applications by <strong>intake</strong>, revenue by <strong>invoice month</strong>, over the dashboard's intake filter, else this financial year. The bar's marker is the share of the period gone.
            <ul>
              <li>Company: Overview, Leadership</li>
              <li>Sales region, BDM and RP: Sales (RP targets are GSP's: no RP screen shows them), Leadership</li>
              <li>Destination and University: Admissions › University tracker, Leadership</li>
              <li>IP: Leadership › Targets by level (revenue and bonus tiers)</li>
            </ul>
          </li>
        </ol>
      </section>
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
                  {version.kind}, in use from {dayText(version.from)}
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
                  {rows.map((r) => (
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
        {shownLog.length ? (
          <ol className="tg-log">
            {shownLog.slice(0, 40).map((l) => (
              <li key={l.id}>
                <span>{l.text}</span>
                <time dateTime={new Date(l.at).toISOString()}>{new Date(l.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>
              </li>
            ))}
          </ol>
        ) : (
          <p className="ins-note">No changes yet.</p>
        )}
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
          const nv: TargetVersion = { id, name: p.name, kind: p.kind, from: p.from, by: me, at: today, rows: p.rows };
          setTargets((s) => ({ versions: [...s.versions.filter((x) => x.id !== p.into), nv], log: [uploadLog(nv, me, Date.now(), !!was), ...s.log] }));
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
        {!REVENUE_LEVELS.includes(level) && <p className="iform__wide cmuted">Revenue isn’t counted per {level}: the commission lines don’t carry it.</p>}
      </div>
    </Sheet>
  );
}

function UploadSheet({ open, names, currencies, versions, today, onClose, onSave }: { open: boolean; names: Record<TargetLevel, string[]>; currencies: string[]; versions: TargetVersion[]; today: string; onClose: () => void; onSave: (p: { name: string; into: string; kind: VersionKind; from: string; rows: TargetRow[] }) => void }) {
  const [into, setInto] = useState('');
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
  const v = name.trim();
  const e = {
    name: !into && !v ? 'Name the version, like “AOP FY28”.' : !into && versions.some((x) => x.name.toLowerCase() === v.toLowerCase()) ? 'There’s a version with this name: pick it under “Replace a version”, or name this one differently.' : null,
    from: !into && !/^\d{4}-\d{2}-\d{2}$/.test(from) ? 'Pick the day it’s in use from.' : !into && from < today ? 'A version starts today or later: the past stays as it was.' : null,
    file: !read.length ? err ?? 'Choose a file.' : !good.length ? 'No line in the file can be used.' : null,
  };
  const save = () => {
    setTried(true);
    if (e.name || e.file || e.from) return;
    onSave({ name: was ? was.name : v, into, kind: was ? was.kind : kind, from: was ? was.from : from, rows: good });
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
            <Field id="tu-kind" label="Kind" required hint="The dashboards default to the latest AOP or revision that has started; a projection is compared with when picked.">
              <SelectInput id="tu-kind" value={kind} onChange={(ev) => setKind(ev.target.value as VersionKind)}>
                {VERSION_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </SelectInput>
            </Field>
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
            {good.length} {good.length === 1 ? 'line' : 'lines'} ready{bad.length ? `, ${bad.length} left out` : ''}.
          </p>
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
