import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { Sheet } from '../components/Sheet';
import { Checkbox, Field, SelectInput, TextInput } from '../components/forms';
import { ChangeLog, DASH_PER_PAGE } from './parts';
import { Icon } from '../components/Icon';
import { Filter, PageHead, Pager, Pill, downloadCsv, useAsk, usePaged } from '../institution/records/parts';
import { todayIso } from '../institution/data/records';
import {
  BASE_CURRENCY,
  byFrom,
  canDelete,
  dayText,
  deleteLog,
  fyPeriods,
  grainText,
  isDraft,
  isRevenue,
  kindText,
  latestActive,
  markProjection,
  metricName,
  PROJECTION,
  publish,
  published,
  readPeriod,
  readTargets,
  REVENUE_LEVELS,
  saveRow,
  scoped,
  setRates,
  startRevision,
  TARGET_LEVELS,
  TARGET_METRICS,
  TEMPLATE_GRAINS,
  templateCols,
  templateFile,
  templateRows,
  uploadLog,
  VERSION_KINDS,
  versionRows,
  type Rates,
  type ReadRow,
  type Scope,
  type TargetLevel,
  type TargetLog,
  type TargetRow,
  type TargetVersion,
  type VersionKind,
  nameText,
  QUARTERS,
} from './targets';

type Store = { versions: TargetVersion[]; log: TargetLog[] };
type Pop = { kind: 'edit'; row?: TargetRow } | { kind: 'upload' } | { kind: 'rates' } | { kind: 'publish' } | { kind: 'revise' };
/**
 * Admin › Targets (Jovial, 18 Nov; 3 Dec; v3, 3 Dec night): the business's targets as versions. A version is a
 * **draft** until it's published: uploaded or made from another (Start a revision), changed on screen, its plan rates
 * set; then **published** from a day, after which it never changes. Each level's targets stand on their own (Jovial,
 * 4 Dec): they don't have to add up to the level above. Every change is in the log, old → new. The version shown first is the one the dashboards
 * compare with.
 */
export function Targets({
  names,
  versions,
  log,
  setTargets,
  shown,
  rates,
  scope,
  me,
  say,
  fyStart = 4,
  nextFrom = 2,
  readOnly = false,
  note,
  byLevel = {},
  setByLevel,
}: {
  /** Jovial, 8 Dec: the published version each level uses on the dashboards (unset: the latest active). */
  byLevel?: Record<string, string>;
  setByLevel?: (m: Record<string, string>) => void;
  fyStart?: number;
  nextFrom?: number;
  names: Record<TargetLevel, string[]>;
  versions: TargetVersion[];
  log: TargetLog[];
  setTargets: (fn: (s: Store) => Store) => void;
  /** The version the dashboards compare with (opened first). */
  shown?: string;
  /** This week's rates (Admin › Currency exchange): a new draft's plan rates. */
  rates: Rates;
  /** A BDM sees only their own targets and their region's. */
  scope: Scope | null;
  me: string;
  say: (t: string) => void;
  /** 3 Dec: without Edit in the dashboard access, versions are looked at and downloaded, never changed. */
  readOnly?: boolean;
  note?: ReactNode;
}) {
  const today = todayIso();
  const [pop, setPop] = useState<Pop | null>(null);
  const [levels, setLevels] = useState<string[]>([]);
  const [periods, setPeriods] = useState<string[]>([]);
  const [allLog, setAllLog] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const { ask, dialog } = useAsk();
  // the version open here: the one picked, else the dashboards' (drafts are offered here only)
  const seen = scope ? published(versions) : byFrom(versions);
  const [openId, setOpenId] = useState<string | null>(null);
  const version = seen.find((x) => x.id === openId) ?? seen.find((x) => x.id === shown) ?? seen[0];
  const close = () => setPop(null);
  const v = version ? scoped(version, scope) : undefined;
  const draft = !!version && isDraft(version);
  const canEdit = !readOnly && draft;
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
  const shownLog = (scope ? log.filter((l) => !l.level || (v?.rows.some((r) => r.level === l.level && r.name === l.name) ?? false) || l.what !== 'edit') : log).filter((l) => l.area === 'targets' && (allLog || l.versionId === version?.id));
  const remove = (x: TargetVersion) => {
    setTargets((s) => ({ versions: s.versions.filter((y) => y.id !== x.id), log: [deleteLog(x, me, Date.now()), ...s.log] }));
    setOpenId(null);
    say(`${x.name} deleted.`);
  };
  /** Runs a change on the store; says why when it's refused. */
  const run = (fn: (s: Store) => Store & { blocked?: string }, ok: string) => {
    let why: string | undefined;
    setTargets((s) => {
      const out = fn(s);
      why = out.blocked;
      return { versions: out.versions, log: out.log };
    });
    if (why) return say(why), false;
    say(ok);
    return true;
  };
  // Jovial, 8 Dec: a row is changed in place, in the table (no pop-up); Enter saves, Esc cancels
  const [editKey, setEditKey] = useState<string | null>(null);
  // D23 (8 Dec): How targets work is open the first time, folded once someone has closed it (this browser remembers)
  const [firstVisit] = useState(() => {
    try {
      return localStorage.getItem('gsp-targets-how') !== 'seen';
    } catch {
      return true;
    }
  });
  const seenHow = () => {
    try {
      localStorage.setItem('gsp-targets-how', 'seen');
    } catch {
      /* private mode: it opens again next time */
    }
  };
  const [editVals, setEditVals] = useState<Record<string, string>>({});
  const saveInline = (r: TargetRow) => {
    if (!version) return;
    const values = Object.fromEntries(TARGET_METRICS.filter((c) => !isRevenue(c.key) || REVENUE_LEVELS.includes(r.level)).map((c) => {
      const t = (editVals[c.key] ?? '').replace(/,/g, '').trim();
      return [c.key, t === '' ? null : Number(t)];
    }));
    if (Object.values(values).some((x) => x !== null && (Number.isNaN(x) || x < 0))) return say('Enter whole numbers (or leave a target empty).');
    if (run((st) => saveRow(st, { level: r.level, name: r.name, period: r.period, values, versionId: version.id, by: me, at: Date.now() }), `Saved: ${r.name}, ${r.period}.`)) setEditKey(null);
  };
  const cell = (r: TargetRow, k: string) => (r.values[k] !== undefined ? `${isRevenue(k) ? `${BASE_CURRENCY} ` : ''}${r.values[k].toLocaleString('en-GB')}` : <span className="tgm__none">No target</span>);
  const rateText = (x: TargetVersion) => Object.entries(x.rates).map(([c, r]) => `${c} ${r}`).join(' · ');
  const madeFrom = version?.base ? versions.find((x) => x.id === version.base)?.name ?? 'an earlier version' : null;
  return (
    <div className="ins">
      <PageHead title="Targets" lead="What the business aims for: applications, enrolments and revenue, at every level.">
        {!readOnly && (
          <Button iconLeft={<Icon name="upload" size={18} />} onClick={() => setPop({ kind: 'upload' })}>
            Upload targets
          </Button>
        )}
      </PageHead>
      {note}
      {/* UI review D23 (8 Dec): How targets work, open on a first visit, folded after */}
      <details className="ins-card tg-how" open={firstVisit} onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open || seenHow()}>
        <summary className="ins-card__t">How targets work</summary>
        <ol className="ins-steps">
          <li>
            <strong>Three targets</strong>, each counted by <strong>intake</strong> (course start), as the country reports and the P&amp;L: <strong>Applications</strong> and <strong>Enrolments</strong> (unique students, a deferral once), and <strong>Revenue</strong>, one figure in {BASE_CURRENCY} at the version’s own <strong>plan rates</strong>, so a moving exchange rate never reads as performance. Per quarter or month of the financial year.
          </li>
          <li>
            <strong>Download a template</strong> below (one per level and period type, every name the portal knows already in it), fill only what the business sets, and <strong>Upload targets</strong> into a <strong>draft</strong>. Or <strong>Start a revision</strong> of a published version. Change values and plan rates on screen while it’s a draft. Each level’s targets stand on their own: they don’t have to add up to the level above.
          </li>
          <li>
            <strong>Publish</strong> it from a day: from then on it never changes (a change is a new revision). Only <strong>Leadership</strong> compares with targets: the latest active version unless another is picked there, with the <strong>forecast</strong> for enrolments and what’s expected for revenue.
          </li>
        </ol>
      </details>
      {/* Jovial, 8 Dec: each level can use its own version (company from one file, BDMs, regions, RPs, IPs from others) */}
      <section className="ins-card" aria-labelledby="tg-use-t">
        <div className="ins-card__head">
          <div>
            <h2 id="tg-use-t" className="ins-card__t">
              Targets in use on the dashboards
            </h2>
            <p className="ins-card__sub">Each level from the published version you choose; unchanged, it follows the latest active version</p>
          </div>
        </div>
        <div className="tg-use">
          {TARGET_LEVELS.map((lv) => (
            <label key={lv} className="tg-use__row">
              <span className="tg-use__k">{lv}</span>
              <SelectInput id={`tg-use-${lv.replace(/\W+/g, '-').toLowerCase()}`} value={byLevel[lv] ?? ''} disabled={readOnly || !setByLevel || !!scope} onChange={(e) => setByLevel?.({ ...byLevel, [lv]: e.target.value })}>
                {/* Jovial, 8 Dec: names only; the first is the latest active one, which it follows until another is picked */}
                <option value="">{latestActive(versions, today)?.name ?? 'None'}</option>
                {published(versions).filter((x) => x.id !== latestActive(versions, today)?.id).map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </SelectInput>
            </label>
          ))}
        </div>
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
                    return (
                      <tr key={one ?? 'all'}>
                        <td>{one ?? 'Every level'}</td>
                        <td className="n">{ls.reduce((n, l) => n + names[l].length, 0).toLocaleString('en-GB')}</td>
                        <td className="tg-tpl__cols">{templateCols(ls).map((c) => c.col).join(', ')}{!one ? ` (revenue only at ${REVENUE_LEVELS.join(', ')})` : ''}</td>
                        {TEMPLATE_GRAINS.map((g) => (
                          <td key={g}>
                            <button type="button" className="tg-edit" aria-label={`Download the ${grainText(g).toLowerCase()} template for ${one ?? 'every level'}`} onClick={() => downloadCsv(templateFile(fy, one, g), templateRows(names, fy, fyStart, g, ls))}>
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
      {version && v ? (
        <>
          <div className="ins-tgbar">
            <span className="tgv">
              <label htmlFor="tg-open" className="tgv__k">
                Version
              </label>
              <SelectInput id="tg-open" value={version.id} onChange={(e) => setOpenId(e.target.value)}>
                {seen.map((x) => (
                  <option key={x.id} value={x.id}>
                    {isDraft(x) ? `${x.name} · Draft` : `${x.name}${x.projection ? ` · ${PROJECTION}` : ''}${x.id === shown ? ' · In use' : ''}`}
                  </option>
                ))}
              </SelectInput>
            </span>
          </div>
          <section className="ins-card ins-card--flush" aria-labelledby="tg-ver-t">
            <div className="ins-card__head">
              <div>
                <h2 id="tg-ver-t" className="ins-card__t tg-vt">
                  {version.name} <Pill tone={draft ? 'you' : 'ok'}>{version.status}</Pill>
                </h2>
                <p className="ins-card__sub">
                  {kindText(version)}
                  {draft ? `, a draft by ${version.by} since ${dayText(version.at)}: nothing compares with it until it’s published` : `, in use from ${dayText(version.from)}${version.from > today ? ' (not started)' : ''} · published by ${version.published?.by ?? version.by} on ${dayText(version.published?.at ?? version.at)}`}
                  {madeFrom ? ` · made from ${madeFrom}` : ''}
                  {scope ? ' · your own targets and your region’s' : ''}
                </p>
                <p className="ins-card__sub">
                  Plan rates ({BASE_CURRENCY} per unit): {rateText(version) || 'none'}
                </p>
              </div>
              <span className="ins-acts">
                <Filter id="tg-flevel" label="Level" all="All levels" value={levels} options={[...new Set(v.rows.map((r) => r.level))]} onChange={setLevels} />
                <Filter id="tg-period" label="Period" all="All periods" value={periods} options={[...new Set(v.rows.map((r) => r.period))]} onChange={setPeriods} />
                <Button variant="secondary" size="sm" onClick={() => downloadCsv(`${version.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`, versionRows(v))}>
                  Download
                </Button>
                {canEdit && (
                  <>
                    <Button variant="secondary" size="sm" onClick={() => setPop({ kind: 'edit' })}>
                      Add a target
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setPop({ kind: 'rates' })}>
                      Plan rates
                    </Button>
                    <Button size="sm" onClick={() => setPop({ kind: 'publish' })}>
                      Publish
                    </Button>
                  </>
                )}
                {!readOnly && !draft && !scope && (
                  <Button size="sm" onClick={() => setPop({ kind: 'revise' })}>
                    Start a revision
                  </Button>
                )}
                {!readOnly && !scope && (
                  <span className="tg-proj">
                    <Checkbox id="tg-proj" checked={!!version.projection} onChange={(on) => (setTargets((st) => markProjection(st, version.id, on, me, Date.now())), say(on ? `${version.name} is marked as a projection.` : `${version.name} is no longer a projection.`))}>
                      {PROJECTION}
                    </Checkbox>
                  </span>
                )}
                {!readOnly && !scope && canDelete(version, today) && (
                  <Button variant="secondary" size="sm" onClick={() => ask(`Delete ${version.name}?`, 'Delete version', <p>{draft ? 'It’s a draft: nothing compares with it.' : 'It hasn’t been used yet.'} Its {version.rows.length} targets go; the deletion is logged.</p>, () => remove(version))}>
                    Delete
                  </Button>
                )}
              </span>
            </div>
            {!readOnly && !draft && (
              <p className="ins-note tg-lock" role="note">
                Published: {version.name} doesn’t change. To change a target, start a revision: a draft made from it, published when it’s ready.
              </p>
            )}
            <div className="ins-scroll">
              <table className="itab ins-tab">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Level</th>
                    <th scope="col">Period</th>
                    {TARGET_METRICS.map((c) => (
                      <th key={c.key} scope="col" className="n">
                        {c.col}
                      </th>
                    ))}
                    {canEdit && (
                      <th scope="col">
                        <span className="vh">Change</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((r, i) => {
                    const k = `${r.level}|${r.name}|${r.period}`;
                    const on = editKey === k;
                    // UI review D26 (8 Dec): a name and level show once for their run of periods (kept for screen readers)
                    const same = i > 0 && pg.rows[i - 1].name === r.name && pg.rows[i - 1].level === r.level;
                    return (
                      <tr key={k} className={`${on ? 'tg-row--edit' : ''}${same ? ' tg-row--cont' : ''}`.trim() || undefined}>
                        <td>{same ? <span className="vh">{nameText(r.level, r.name)}</span> : nameText(r.level, r.name)}</td>
                        <td>{same ? <span className="vh">{r.level}</span> : r.level}</td>
                        <td title={periodTip(r.period)}>{periodText(r.period)}</td>
                        {TARGET_METRICS.map((c) => (
                          <td key={c.key} className="n">
                            {on && (!isRevenue(c.key) || REVENUE_LEVELS.includes(r.level)) ? (
                              <input className="control tg-in" inputMode="numeric" aria-label={`${c.col}, ${r.name}, ${r.period}`} value={editVals[c.key] ?? ''} onChange={(e) => setEditVals((x) => ({ ...x, [c.key]: e.target.value }))} onKeyDown={(e) => (e.key === 'Enter' ? saveInline(r) : e.key === 'Escape' ? setEditKey(null) : undefined)} />
                            ) : (
                              cell(r, c.key)
                            )}
                          </td>
                        ))}
                        {canEdit && (
                          <td className="tg-acts">
                            {on ? (
                              <>
                                <button type="button" className="tg-edit" onClick={() => setEditKey(null)}>
                                  Cancel
                                </button>
                                <Button size="sm" onClick={() => saveInline(r)}>
                                  Save
                                </Button>
                              </>
                            ) : (
                              <button type="button" className="tg-edit" aria-label={`Change ${r.name}, ${r.period}`} onClick={() => (setEditKey(k), setEditVals(Object.fromEntries(TARGET_METRICS.map((c) => [c.key, r.values[c.key] !== undefined ? String(r.values[c.key]) : '']))))}>
                                Change
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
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
        open={pop?.kind === 'edit' && canEdit}
        row={pop?.kind === 'edit' ? pop.row : undefined}
        version={version}
        names={names}
        periods={fyPeriods(thisFy, fyStart, 'Quarter').concat(fyPeriods(thisFy, fyStart, 'Month'))}
        onClose={close}
        onSave={(p) => version && run((s) => saveRow(s, { ...p, versionId: version.id, by: me, at: Date.now() }), `Saved in the draft ${version.name}.`) && close()}
      />
      <RatesSheet open={pop?.kind === 'rates' && canEdit} version={version} current={rates} onClose={close} onSave={(r) => version && run((s) => setRates(s, version.id, r, me, Date.now()), `Plan rates saved in ${version.name}.`) && close()} />
      <PublishSheet open={pop?.kind === 'publish' && canEdit} version={version} versions={versions} today={today} onClose={close} onSave={(from) => version && run((s) => publish(s, version.id, from, me, Date.now(), today), `${version.name} is published, in use from ${dayText(from)}.`) && close()} />
      <ReviseSheet
        open={pop?.kind === 'revise' && !readOnly}
        version={version}
        versions={versions}
        onClose={close}
        onSave={(name) => {
          if (!version) return;
          let made: TargetVersion | undefined;
          const ok = run((s) => {
            const out = startRevision(s, version.id, name, me, Date.now(), today);
            made = out.made;
            return out;
          }, `${name.trim()} is a draft made from ${version.name}: change it, then publish it.`);
          if (ok && made) (setOpenId(made.id), close());
        }}
      />
      <UploadSheet
        open={pop?.kind === 'upload' && !readOnly}
        names={names}
        versions={versions}
        onClose={close}
        onSave={(p) => {
          const was = versions.find((x) => x.id === p.into);
          const id = was?.id ?? `tv-${Date.now()}`;
          const nv: TargetVersion = was ? { ...was, rows: p.rows } : { id, name: p.name, kind: p.kind, ...(p.projection ? { projection: true } : {}), status: 'Draft', from: '', by: me, at: today, rates: { ...rates }, rows: p.rows };
          setTargets((s) => ({ versions: [...s.versions.filter((x) => x.id !== id), nv], log: [uploadLog(nv, me, Date.now(), !!was, p.ignored, p.retired), ...s.log] }));
          setOpenId(id);
          close();
          say(`${p.rows.length} targets saved in the draft ${nv.name}. Check it, then publish it.`);
        }}
      />
    </div>
  );
}

/** Change one row's targets in a draft, or add one. */
function EditSheet({ open, row, version, names, periods, onClose, onSave }: { open: boolean; row?: TargetRow; version?: TargetVersion; names: Record<TargetLevel, string[]>; periods: string[]; onClose: () => void; onSave: (p: { level: TargetLevel; name: string; period: string; values: Record<string, number | null> }) => void }) {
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
  const lv = row?.level ?? level;
  const cols = TARGET_METRICS.filter((c) => !isRevenue(c.key) || REVENUE_LEVELS.includes(lv));
  const per = readPeriod(period);
  const taken = !row && per && version?.rows.some((r) => r.level === level && r.name === name && r.period === per.label);
  // 3 Dec: a month inside a quarter that has its own target: the quarter's is used
  const pr = row ? readPeriod(row.period) : per;
  const quarter = pr && pr.months.length === 1 ? version?.rows.find((r) => r.level === lv && r.name === (row?.name ?? name) && r.months.length > 1 && r.months.includes(pr.months[0])) : undefined;
  const e = {
    name: !name ? 'Select who the target is for.' : null,
    period: !per ? 'Select a quarter or a month.' : taken ? 'This one has targets already: use Change on its row.' : null,
    vals: cols.find((c) => vals[c.key] && !/^\d+(\.\d+)?$/.test(vals[c.key].replace(/,/g, ''))) ? 'Targets are whole numbers or decimals, no other characters.' : null,
  };
  const save = () => {
    setTried(true);
    if (e.name || e.period || e.vals) return;
    onSave({ level: lv, name, period, values: Object.fromEntries(cols.map((c) => [c.key, vals[c.key]?.trim() ? +vals[c.key].replace(/,/g, '') : null])) });
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      wide
      className="iform"
      title={row ? `${row.name}, ${row.period}` : 'Add a target'}
      sub={version ? `In the draft ${version.name}` : undefined}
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
              <SelectInput id="te-name" value={name} placeholder="Select one" allowEmpty onChange={(ev) => setName(ev.target.value)}>
                {names[level].map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field id="te-period" label="Period" required error={tried ? e.period : null} hint="A quarter or a month of course start, this financial year.">
              <SelectInput id="te-period" value={period} placeholder="Select one" allowEmpty onChange={(ev) => setPeriod(ev.target.value)}>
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
          <Field key={c.key} id={`te-${c.key}`} label={c.col} hint={row && row.values[c.key] !== undefined ? `Now ${row.values[c.key].toLocaleString('en-GB')}. Empty: no target.` : 'Empty: no target.'}>
            <TextInput id={`te-${c.key}`} inputMode="decimal" value={vals[c.key] ?? ''} onChange={(ev) => setVals({ ...vals, [c.key]: ev.target.value })} />
          </Field>
        ))}
        {tried && e.vals && (
          <p className="iform__wide" role="alert" style={{ color: 'var(--bad)' }}>
            {e.vals}
          </p>
        )}
        {quarter && (
          <p className="iform__wide cmuted" role="note">
            {quarter.period} has a quarter target for {Object.keys(quarter.values).map(metricName).join(', ')}: Leadership uses the quarter’s for {Object.keys(quarter.values).length === 1 ? 'it' : 'those'}, not this month’s.
          </p>
        )}
        {!REVENUE_LEVELS.includes(lv) && <p className="iform__wide cmuted">Revenue isn’t counted per {lv}: the commission lines don’t carry it.</p>}
      </div>
    </Sheet>
  );
}

/** A draft's plan rates: AUD per unit of each currency, filled from Currency exchange when the draft was made. */
function RatesSheet({ open, version, current, onClose, onSave }: { open: boolean; version?: TargetVersion; current: Rates; onClose: () => void; onSave: (r: Rates) => void }) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const [tried, setTried] = useState(false);
  const codes = [...new Set([...Object.keys(version?.rates ?? {}), ...Object.keys(current)])].sort();
  useEffect(() => {
    setVals(Object.fromEntries(codes.map((c) => [c, version?.rates[c] !== undefined ? String(version.rates[c]) : ''])));
    setTried(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, version?.id]);
  const bad = codes.find((c) => !/^\d+(\.\d+)?$/.test((vals[c] ?? '').trim()) || +vals[c] <= 0);
  const save = () => {
    setTried(true);
    if (bad) return;
    onSave(Object.fromEntries(codes.map((c) => [c, +vals[c]])));
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="iform"
      title="Plan rates"
      sub={version ? `${BASE_CURRENCY} per unit, for ${version.name}’s revenue: its targets and Leadership’s actuals are both counted at these` : undefined}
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
        {codes.map((c) => (
          <Field key={c} id={`tr-${c}`} label={`${c} → ${BASE_CURRENCY}`} required hint={current[c] !== undefined ? `This week’s rate: ${current[c]}` : undefined} error={tried && bad === c ? 'A number above 0.' : null}>
            <TextInput id={`tr-${c}`} inputMode="decimal" value={vals[c] ?? ''} onChange={(ev) => setVals({ ...vals, [c]: ev.target.value })} />
          </Field>
        ))}
        <p className="iform__wide cmuted">Fixed once the version is published, so the year is judged at one set of rates.</p>
      </div>
    </Sheet>
  );
}

/** Publish a draft from a day: what it holds and what it replaces, said before it's fixed. */
function PublishSheet({ open, version, versions, today, onClose, onSave }: { open: boolean; version?: TargetVersion; versions: TargetVersion[]; today: string; onClose: () => void; onSave: (from: string) => void }) {
  const [from, setFrom] = useState(today);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setFrom(today);
    setTried(false);
  }, [open, today]);
  const err = !/^\d{4}-\d{2}-\d{2}$/.test(from) ? 'Select the day it’s in use from.' : from < today ? 'Today or later: the past stays as it was.' : null;
  const latest = latestActive(versions, today);
  const save = () => {
    setTried(true);
    if (!err) onSave(from);
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="iform"
      title={`Publish ${version?.name ?? ''}`}
      sub="From the day you pick it can’t be changed: a change is a new revision"
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={save}>Publish</Button>
          </div>
        </div>
      }
    >
      <div className="iform__grid">
        <Field id="tp-from" label="In use from" required error={tried ? err : null}>
          <input id="tp-from" className="control" type="date" min={today} value={from} onChange={(ev) => setFrom(ev.target.value)} />
        </Field>
        <ul className="iform__wide tg-pubsum">
          <li>{`${version?.rows.length ?? 0} targets; plan rates ${Object.entries(version?.rates ?? {}).map(([c, r]) => `${c} ${r}`).join(', ') || 'none'}.`}</li>
          <li>{version?.projection ? 'A projection: Leadership compares with it only when it’s picked.' : latest ? `Leadership compares with it from that day, in place of ${latest.name}.` : 'Leadership compares with it from that day.'}</li>
        </ul>
      </div>
    </Sheet>
  );
}

/** Start a revision: a draft made from a published version, named. */
function ReviseSheet({ open, version, versions, onClose, onSave }: { open: boolean; version?: TargetVersion; versions: TargetVersion[]; onClose: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setName('');
    setTried(false);
  }, [open]);
  const n = name.trim();
  const err = !n ? 'Name the revision, like “JFM re-forecast”.' : versions.some((x) => x.name.toLowerCase() === n.toLowerCase()) ? 'There’s a version with this name.' : null;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="iform"
      title="Start a revision"
      sub={version ? `A draft with ${version.name}’s ${version.rows.length} targets and plan rates, to change and publish` : undefined}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => (setTried(true), !err && onSave(name))}>Start the draft</Button>
          </div>
        </div>
      }
    >
      <div className="iform__grid">
        <Field id="tv-name" label="Name" required error={tried ? err : null} className="iform__wide">
          <TextInput id="tv-name" value={name} maxLength={40} onChange={(ev) => setName(ev.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

/** Upload a file into a new draft, or in place of a draft's targets. */
function UploadSheet({ open, names, versions, onClose, onSave }: { open: boolean; names: Record<TargetLevel, string[]>; versions: TargetVersion[]; onClose: () => void; onSave: (p: { name: string; into: string; kind: VersionKind; projection: boolean; rows: TargetRow[]; ignored: number; retired: string[] }) => void }) {
  const [into, setInto] = useState('');
  const [proj, setProj] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<VersionKind>(VERSION_KINDS[1]);
  const [read, setRead] = useState<ReadRow[]>([]);
  const [retired, setRetired] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setInto('');
    setName('');
    setKind(VERSION_KINDS[1]);
    setProj(false);
    setRead([]);
    setRetired([]);
    setErr(null);
    setTried(false);
  }, [open]);
  // v3: only a draft can be replaced; a published version stays as it is
  const drafts = byFrom(versions).filter(isDraft);
  const was = versions.find((x) => x.id === into);
  const good = useMemo(() => read.flatMap((r) => (r.row ? [r.row] : [])), [read]);
  const bad = read.filter((r) => r.error);
  const warned = read.filter((r) => r.warning);
  const v = name.trim();
  const e = {
    name: !into && !v ? 'Name the version, like “AOP FY28”.' : !into && versions.some((x) => x.name.toLowerCase() === v.toLowerCase()) ? 'There’s a version with this name: pick its draft under “Replace a draft”, or name this one differently.' : null,
    file: !read.length ? err ?? 'Choose a file.' : !good.length ? 'No line in the file can be used.' : null,
  };
  const save = () => {
    setTried(true);
    if (e.name || e.file) return;
    onSave({ name: was ? was.name : v, into, kind: was ? was.kind : kind, projection: was ? !!was.projection : proj, rows: good, ignored: warned.length, retired });
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      wide
      className="iform"
      title="Upload targets"
      sub="Into a draft: check it, then publish it from a day"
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
        <Field id="tu-into" label="Replace a draft" hint="Only a draft’s targets can be replaced. Leave it empty to make a new draft.">
          <SelectInput id="tu-into" value={into} placeholder="None: a new draft" allowEmpty onChange={(ev) => setInto(ev.target.value)}>
            {drafts.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        {!into && (
          <>
            <Field id="tu-name" label="Version name" required error={tried ? e.name : null}>
              <TextInput id="tu-name" value={name} maxLength={40} onChange={(ev) => setName(ev.target.value)} />
            </Field>
            <Field id="tu-kind" label="Kind" required hint="Once published, Leadership defaults to the latest AOP or revision that has started.">
              <SelectInput id="tu-kind" value={kind} onChange={(ev) => setKind(ev.target.value as VersionKind)}>
                {VERSION_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <div className="iform__wide">
              <Checkbox id="tu-proj" checked={proj} onChange={setProj} hint="A country manager’s projection: never the default; Leadership compares with it only when it’s picked.">
                {PROJECTION}
              </Checkbox>
            </div>
          </>
        )}
        <Field id="tu-file" label="Targets file" required className="iform__wide" hint={`Levels: ${TARGET_LEVELS.join(', ')}. Periods of course start: a month (2027-02) or a quarter (OND 26). Targets: ${TARGET_METRICS.map((m) => m.col).join(', ')}. RPs by name and ID, or by ID. The plan rates are this week’s; change them on the draft.`} error={tried ? e.file : null}>
          <input
            id="tu-file"
            type="file"
            accept=".csv,text/csv"
            onChange={async (ev) => {
              const file = ev.target.files?.[0];
              if (!file) return;
              const out = readTargets(await file.text(), names);
              setRead(out.rows);
              setRetired(out.retired ?? []);
              setErr(out.error ?? null);
            }}
          />
        </Field>
        {read.length > 0 && (
          <p className="iform__wide cmuted" role="status">
            {good.length} {good.length === 1 ? 'line' : 'lines'} ready{bad.length ? `, ${bad.length} left out` : ''}{warned.length ? `, ${warned.length} month ${warned.length === 1 ? 'line' : 'lines'} ignored for a quarter row` : ''}.
          </p>
        )}
        {retired.length > 0 && (
          <p className="iform__wide tg-warn" role="note">
            <strong>Not targets any more:</strong> {retired.join(', ')}. Those columns are ignored; their conversion shows on the dashboards.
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

/** UI review D4 (8 Dec): a target's period in words: "AMJ 26" reads "Apr–Jun 26", a month "Apr 26"; the key in the tooltip. */
function periodText(p: string) {
  const q = /^([A-Z]{3}) '?(\d\d)$/.exec(p.trim());
  const hit = q && QUARTERS.find(([k]) => k === q[1]);
  const mon = (n: number) => new Date(2000, n - 1, 1).toLocaleDateString('en-US', { month: 'short' });
  if (hit && q) return `${mon(hit[1][0])}–${mon(hit[1][2])} ${q[2]}`;
  const m = /^(\d{4})-(\d\d)$/.exec(p.trim());
  return m ? `${mon(+m[2])} ${m[1].slice(2)}` : p;
}
function periodTip(p: string) {
  const q = /^([A-Z]{3}) '?(\d\d)$/.exec(p.trim());
  const i = q ? QUARTERS.findIndex(([k]) => k === q[1]) : -1;
  return i >= 0 ? `Q${i + 1} (${p})` : undefined;
}
