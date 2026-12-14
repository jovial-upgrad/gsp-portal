import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Icon, type IconName } from '../../components/Icon';
import { SelectMenu } from '../../components/SelectMenu';
import { Sheet } from '../../components/Sheet';
import { Checkbox, Field, TextInput } from '../../components/forms';
import { PageHead, Pager, downloadCsv, usePaged } from '../../institution/records/parts';
import { EditOnly, useViewOnly } from '../../proto/viewOnly';
import { TODAY, sampleDashApps } from './data';
import { BY_QUARTER, FYS, HAS_REVENUE, LEVELS, THIS_FY, fyLabel, keyOf, monthLabel, quarterLabel, type Level } from './leadership';
import { Seg, fmt, uniq } from './shared';
import { dayText, defaultVersion, kindText, logged, newId, rowsOf, setTargets, useTargets, versionFor, type TRow, type TState, type TVersion } from './targets';

/**
 * Dashboards › Targets (Nesil, 10 Dec; Jovial's design guide and the reference video, 9 Dec): what the business aims
 * for, at every level. Simpler than the reference: a three-step strip on how it works, one list of which version each
 * level uses, the versions as a list with the picked one open under it, and the changes as sentences. A published
 * version never changes: a revision is a new draft made from it. Uploading makes a draft too; publishing puts it to use.
 */

const HOW_KEY = 'gsp-targets-how';
const remembered = () => {
  try {
    return localStorage.getItem(HOW_KEY) !== 'hidden';
  } catch {
    return true;
  }
};
const remember = (show: boolean) => {
  try {
    localStorage.setItem(HOW_KEY, show ? 'shown' : 'hidden');
  } catch {
    /* the strip still hides for this visit */
  }
};

const STEPS: { icon: IconName; t: string; d: string }[] = [
  { icon: 'download', t: 'Download a template', d: 'Pick the level and the year. BDM, RP and IP are set by the quarter; the rest by the month.' },
  { icon: 'upload', t: 'Upload it as a draft', d: 'Name it, say if it’s a revision or a country manager’s projection. Lines that don’t match are listed.' },
  { icon: 'checkCircle', t: 'Publish, then pick where it’s used', d: 'A published version never changes. Each level compares against the version picked below.' },
];

const periodOf = (r: TRow) => (r.months.length === 3 ? `${quarterLabel(r.fy, r.months[0] / 3)}` : monthLabel({ fy: r.fy, i: r.months[0] }));
const statusPill = (s: TState, v: TVersion) =>
  v.status === 'Draft' ? <span className="pill pill--gsp">Draft</span> : v.id === defaultVersion(s)?.id ? <span className="pill pill--ok">In use</span> : <span className="pill pill--neutral">Published</span>;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const when = (at: string) => `${dayText(at.slice(0, 10))}, ${at.slice(11, 16)}`;

export function DashTargets({ say, me }: { say: (t: string) => void; me: string }) {
  const ts = useTargets();
  const all = useMemo(() => sampleDashApps(), []);
  const keysOf = useMemo(() => Object.fromEntries(LEVELS.map(({ key }) => [key, uniq(all.map((a) => keyOf(key, a)))])) as Record<Level, string[]>, [all]);

  const ro = useViewOnly();
  const [how, setHow] = useState(remembered);
  const [sel, setSel] = useState(() => defaultVersion(ts)?.id ?? ts.versions[0].id);
  const v = ts.versions.find((x) => x.id === sel) ?? ts.versions[0];
  const [sheet, setSheet] = useState<'template' | 'upload' | 'revise' | 'publish' | 'add' | null>(null);
  const [del, setDel] = useState(false);
  const detail = useRef<HTMLElement>(null);
  const pick = (id: string) => {
    setSel(id);
    requestAnimationFrame(() => detail.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  };
  const change = (text: string, fn: (s: TState) => TState, version?: string) => setTargets((s) => logged(fn(s), me, text, version));

  const ordered = [...ts.versions].sort((a, b) => (a.status === b.status ? (b.from ?? b.at).localeCompare(a.from ?? a.at) : a.status === 'Draft' ? -1 : 1));

  return (
    <div className="ipage dov dtg">
      <PageHead title="Targets" lead="What the business aims for: applications, enrolments and revenue, at every level.">
        {!how && !ro && (
          <Button variant="ghost" iconLeft={<Icon name="info" size={16} />} onClick={() => (setHow(true), remember(true))}>
            How targets work
          </Button>
        )}
        {/* 14 Dec: a role with View sees the targets, not the ways to change them */}
        <EditOnly>
          <Button variant="secondary" iconLeft={<Icon name="download" size={16} />} onClick={() => setSheet('template')}>
            Download template
          </Button>
          <Button iconLeft={<Icon name="upload" size={16} />} onClick={() => setSheet('upload')}>
            Upload targets
          </Button>
        </EditOnly>
      </PageHead>

      {how && !ro && (
        <section className="card dtg__how" aria-labelledby="dtg-how-h" id="dtg-how">
          <div className="dtg__howhead">
            <h2 className="dov__h" id="dtg-how-h">
              How targets work
            </h2>
            <Button variant="ghost" size="sm" onClick={() => (setHow(false), remember(false))}>
              Hide
            </Button>
          </div>
          <ol className="dtg__steps">
            {STEPS.map((s, i) => (
              <li key={s.t} className="dtg__step">
                <span className="dtg__stepic" aria-hidden="true">
                  <Icon name={s.icon} size={20} />
                </span>
                <span className="dtg__stepn">Step {i + 1}</span>
                <span className="dtg__stept">{s.t}</span>
                <span className="dtg__stepd">{s.d}</span>
                {i < STEPS.length - 1 && (
                  <span className="dtg__steparrow" aria-hidden="true">
                    <Icon name="arrowRight" size={14} />
                  </span>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      <InUse ts={ts} keysOf={keysOf} change={change} say={say} />

      <section className="card dov__unis dtg__card" aria-labelledby="dtg-versions-h" id="dtg-versions">
        <div className="dov__uhead">
          <div>
            <h2 className="dov__h" id="dtg-versions-h">
              Versions
            </h2>
            <p className="dov__clead">Every set of targets, newest first. Open one to see its targets; drafts can change until they’re published.</p>
          </div>
        </div>
        <table className="dov__utab dtg__vtab" id="dtg-versions-t">
          <thead>
            <tr>
              <th scope="col">Version</th>
              <th scope="col">Status</th>
              <th scope="col">Kind</th>
              <th scope="col">In use from</th>
              <th scope="col">Targets</th>
              <th scope="col">By</th>
            </tr>
          </thead>
          <tbody>
            {ordered.map((x) => (
              <tr key={x.id} className={x.id === v.id ? 'is-picked' : undefined}>
                <th scope="row">
                  <button type="button" className="dtg__vname" aria-current={x.id === v.id ? 'true' : undefined} onClick={() => pick(x.id)}>
                    {x.name}
                  </button>
                </th>
                <td>{statusPill(ts, x)}</td>
                <td>{kindText(x)}</td>
                <td>{x.from ? dayText(x.from) : <span className="dle__none">Not published</span>}</td>
                <td className="num">{fmt(rowsOf(ts, x.id).length)}</td>
                <td>{x.by}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <Detail ts={ts} v={v} innerRef={detail} change={change} say={say} onRevise={() => setSheet('revise')} onPublish={() => setSheet('publish')} onAdd={() => setSheet('add')} onDelete={() => setDel(true)} />

      <Changes ts={ts} v={v} />

      <TemplateSheet open={sheet === 'template'} keysOf={keysOf} onClose={() => setSheet(null)} />
      <UploadSheet
        open={sheet === 'upload'}
        ts={ts}
        onClose={() => setSheet(null)}
        onDone={(id, name) => {
          setSheet(null);
          pick(id);
          say(`${name} uploaded as a draft. Check it, then publish.`);
        }}
        me={me}
      />
      <ReviseSheet
        open={sheet === 'revise'}
        from={v}
        onClose={() => setSheet(null)}
        onStart={(name) => {
          const id = newId('v');
          change(
            `started ${name}, a draft made from ${v.name}`,
            (s) => ({ ...s, versions: [...s.versions, { id, name, kind: 'Revision', projection: v.projection, region: v.region, status: 'Draft', by: me, at: `${TODAY}T09:00`, madeFrom: v.id }], rows: [...s.rows, ...rowsOf(s, v.id).map((r) => ({ ...r, id: newId('t'), version: id }))] }),
            id,
          );
          setSheet(null);
          pick(id);
          say(`${name} started as a draft, with ${v.name}’s targets.`);
        }}
      />
      <PublishSheet
        open={sheet === 'publish'}
        v={v}
        onClose={() => setSheet(null)}
        onPublish={(from) => {
          change(`published ${v.name} (${kindText(v)}, ${rowsOf(ts, v.id).length} targets), in use from ${dayText(from)}`, (s) => ({ ...s, versions: s.versions.map((x) => (x.id === v.id ? { ...x, status: 'Published', from, by: me, at: `${TODAY}T09:00` } : x)) }), v.id);
          setSheet(null);
          say(v.projection ? `${v.name} published. Pick it for a country report in Leadership.` : from <= TODAY ? `${v.name} published and in use: levels that follow the latest version now compare against it.` : `${v.name} published. Levels move to it on ${dayText(from)}.`);
        }}
      />
      <AddSheet
        open={sheet === 'add'}
        v={v}
        keysOf={keysOf}
        onClose={() => setSheet(null)}
        onAdd={(r) => {
          change(`added a target to ${v.name}: ${r.key}, ${periodOf(r)}`, (s) => ({ ...s, rows: [...s.rows.filter((x) => !(x.version === r.version && x.level === r.level && x.key === r.key && x.fy === r.fy && x.months.join() === r.months.join())), r] }), v.id);
          setSheet(null);
          say(`Target added: ${r.key}, ${periodOf(r)}.`);
        }}
      />
      <ConfirmDialog
        open={del}
        title={`Delete ${v.name}?`}
        confirm="Delete draft"
        onCancel={() => setDel(false)}
        onConfirm={() => {
          const name = v.name;
          change(`deleted the draft ${name}`, (s) => ({ ...s, versions: s.versions.filter((x) => x.id !== v.id), rows: s.rows.filter((r) => r.version !== v.id) }), v.id);
          setDel(false);
          setSel(defaultVersion(ts)?.id ?? '');
          say(`${name} deleted.`);
        }}
      >
        Its {fmt(rowsOf(ts, v.id).length)} targets go with it. Published versions aren’t affected.
      </ConfirmDialog>
    </div>
  );
}

/* ---------- In use on the dashboards ---------- */

function InUse({ ts, keysOf, change, say }: { ts: TState; keysOf: Record<Level, string[]>; change: (t: string, fn: (s: TState) => TState) => void; say: (t: string) => void }) {
  const ro = useViewOnly();
  const latest = defaultVersion(ts);
  return (
    <section className="card dov__unis dtg__card" aria-labelledby="dtg-inuse-h" id="dtg-inuse">
      <div className="dov__uhead">
        <div>
          <h2 className="dov__h" id="dtg-inuse-h">
            In use on the dashboards
          </h2>
          <p className="dov__clead">Which version each level is compared with. “Latest” follows the newest published version, so it moves when one is published.</p>
        </div>
      </div>
      <ul className="dtg__levels">
        {LEVELS.map(({ key, label, plural }) => {
          const cur = ts.inUse[key] ?? '';
          const v = versionFor(ts, key);
          const n = keysOf[key].filter((k) => ts.rows.some((r) => r.version === v.id && r.level === key && r.key === k && r.fy === THIS_FY)).length;
          const opts = ts.versions.filter((x) => x.status === 'Published' && (!x.projection || key === 'region'));
          return (
            <li key={key} className="dtg__level">
              <div className="dtg__levelt">
                <span className="dtg__levelname">{label}</span>
                <span className="dtg__levelsub">
                  {key === 'company' ? (n ? `Has a target in ${fyLabel(THIS_FY)}` : `No target in ${fyLabel(THIS_FY)}`) : `${fmt(n)} of ${fmt(keysOf[key].length)} ${plural} with a target in ${fyLabel(THIS_FY)}`}
                </span>
              </div>
              <div className="dtg__levelpick">
                {ro ? (
                  <span className="dse__ro">{cur ? (ts.versions.find((x) => x.id === cur)?.name ?? '') : `Latest · ${latest?.name ?? 'none'}`}</span>
                ) : (
                <SelectMenu
                  id={`dtg-use-${key}`}
                  label={`${label}: targets in use`}
                  value={cur}
                  options={[{ value: '', label: `Latest · ${latest?.name ?? 'none'}` }, ...opts.map((x) => ({ value: x.id, label: x.projection ? `${x.name} · Projection` : x.name }))]}
                  onChange={(id) => {
                    const name = id ? ts.versions.find((x) => x.id === id)!.name : `the latest (${latest?.name})`;
                    change(`set ${label} to use ${name}`, (s) => ({ ...s, inUse: { ...s.inUse, [key]: id || undefined } }));
                    say(`${label} now compares against ${name}.`);
                  }}
                />
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ---------- A version, open ---------- */

type DetailProps = {
  ts: TState;
  v: TVersion;
  innerRef: React.RefObject<HTMLElement>;
  change: (t: string, fn: (s: TState) => TState, version?: string) => void;
  say: (t: string) => void;
  onRevise: () => void;
  onPublish: () => void;
  onAdd: () => void;
  onDelete: () => void;
};
function Detail({ ts, v, innerRef, change, say, onRevise, onPublish, onAdd, onDelete }: DetailProps) {
  const ro = useViewOnly();
  // 14 Dec: with View, a draft reads like any other version: nothing to change
  const draft = v.status === 'Draft' && !ro;
  const mine = rowsOf(ts, v.id);
  const levels = LEVELS.filter((l) => mine.some((r) => r.level === l.key));
  const fys = uniq(mine.map((r) => String(r.fy)));
  const [level, setLevel] = useState<Level>('company');
  const [fy, setFy] = useState(String(THIS_FY));
  const lv: Level = levels.some((l) => l.key === level) ? level : levels[0]?.key ?? 'company';
  const f = fys.includes(fy) ? fy : fys[0] ?? String(THIS_FY);
  const rows = mine.filter((r) => r.level === lv && String(r.fy) === f).sort((a, b) => a.key.localeCompare(b.key) || a.months[0] - b.months[0]);
  const pg = usePaged(rows, [v.id, lv, f], 12);
  const hasRev = HAS_REVENUE.includes(lv);
  const [edit, setEdit] = useState<{ id: string; apps: string; enrol: string; rev: string } | null>(null);
  useEffect(() => setEdit(null), [v.id, lv, f]);

  // the year's totals at this level, and against the version it was made from
  const sum = (list: TRow[], m: 'apps' | 'enrol' | 'rev') => list.reduce((t, r) => t + (r[m] ?? 0), 0);
  const base = v.madeFrom ? ts.rows.filter((r) => r.version === v.madeFrom && r.level === lv && String(r.fy) === f) : [];
  const madeFrom = ts.versions.find((x) => x.id === v.madeFrom);
  const tiles = (['apps', 'enrol', ...(hasRev ? ['rev'] : [])] as ('apps' | 'enrol' | 'rev')[]).map((m) => {
    const n = sum(rows, m);
    const was = sum(base, m);
    return { m, label: m === 'apps' ? 'Applications' : m === 'enrol' ? 'Enrolments' : 'Revenue (AUD)', n, delta: madeFrom && was ? Math.round(((n - was) / was) * 100) : null };
  });
  const lvl = LEVELS.find((l) => l.key === lv)!;

  const save = () => {
    if (!edit) return;
    const num = (s: string) => (s.trim() === '' ? null : Math.max(0, Math.round(Number(s.replace(/,/g, '')))));
    const vals = { apps: num(edit.apps), enrol: num(edit.enrol), rev: hasRev ? num(edit.rev) : null };
    if (Object.values(vals).some((x) => x !== null && Number.isNaN(x))) return say('Use whole numbers.');
    const r = ts.rows.find((x) => x.id === edit.id)!;
    const was = (x: number | null) => (x === null ? 'none' : fmt(x));
    const parts = (['apps', 'enrol', 'rev'] as const).filter((m) => r[m] !== vals[m]).map((m) => `${m === 'apps' ? 'applications' : m === 'enrol' ? 'enrolments' : 'revenue'} ${was(r[m])} → ${was(vals[m])}`);
    setEdit(null);
    if (!parts.length) return;
    change(`changed ${r.key}, ${periodOf(r)} in ${v.name}: ${parts.join(', ')}`, (s) => ({ ...s, rows: s.rows.map((x) => (x.id === r.id ? { ...x, ...vals } : x)) }), v.id);
    say(`${r.key}, ${periodOf(r)} saved.`);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter') save();
    if (e.key === 'Escape') setEdit(null);
  };
  const csv = () =>
    downloadCsv(`${v.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`, [
      ['Level', 'Name', 'Period', 'Applications', 'Enrolments', 'Revenue (AUD)'],
      ...[...mine].sort((a, b) => LEVELS.findIndex((l) => l.key === a.level) - LEVELS.findIndex((l) => l.key === b.level) || a.key.localeCompare(b.key) || a.fy - b.fy || a.months[0] - b.months[0]).map((r) => [LEVELS.find((l) => l.key === r.level)!.label, r.key, `${periodOf(r)}`, r.apps ?? '', r.enrol ?? '', r.rev ?? '']),
    ]);

  return (
    <section ref={innerRef} className="card dov__unis dtg__card dtg__detail" aria-labelledby="dtg-detail-h" id="dtg-detail">
      <div className="dov__uhead">
        <div>
          <h2 className="dov__h" id="dtg-detail-h">
            {v.name} {statusPill(ts, v)}
          </h2>
          <p className="dov__clead">
            {kindText(v)}
            {v.region ? ` for ${v.region}` : ''}
            {v.from ? `, in use from ${dayText(v.from)} · published by ${v.by}` : ` · started by ${v.by} on ${dayText(v.at.slice(0, 10))}`}
            {madeFrom ? ` · made from ${madeFrom.name}` : ''}
          </p>
        </div>
        <div className="dtg__acts">
          <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} onClick={csv} disabled={!mine.length}>
            Download
          </Button>
          {draft ? (
            <>
              <Button variant="secondary" size="sm" iconLeft={<Icon name="plus" size={16} />} onClick={onAdd}>
                Add a target
              </Button>
              <Button variant="secondary" size="sm" iconLeft={<Icon name="trash" size={16} />} onClick={onDelete}>
                Delete
              </Button>
              <Button size="sm" iconLeft={<Icon name="check" size={16} />} onClick={onPublish} disabled={!mine.length}>
                Publish
              </Button>
            </>
          ) : ro ? null : (
            <Button size="sm" iconLeft={<Icon name="edit" size={16} />} onClick={onRevise}>
              Start a revision
            </Button>
          )}
        </div>
      </div>
      {!ro && <p className={`dtg__lock${draft ? ' is-draft' : ''}`}>
        <Icon name={draft ? 'edit' : 'lock'} size={16} />
        {draft ? 'A draft: change any target, then publish it. Nothing on the dashboards uses it until then.' : 'Published, so it doesn’t change. To change a target, start a revision: a draft made from this version.'}
      </p>}
      <div className="dle__cardtools">
        <div className="dle__dd dle__dd--level">
          <SelectMenu id="dtg-level" label="Level" value={lv} options={levels.map((l) => ({ value: l.key, label: l.label }))} onChange={(x) => setLevel(x as Level)} />
        </div>
        <div className="dle__dd dle__dd--fy">
          <SelectMenu id="dtg-fy" label="Financial year" value={f} options={fys.map((y) => ({ value: y, label: fyLabel(Number(y)) }))} onChange={setFy} />
        </div>
        <span className="dle__note">{BY_QUARTER.includes(lv) ? `${lvl.label} targets are set by the quarter.` : `${lvl.label} targets are set by the month.`}</span>
      </div>
      {rows.length > 0 && (
        <ul className="dtg__tiles" aria-label={`${lvl.label} totals, ${fyLabel(Number(f))}`}>
          {tiles.map((t) => (
            <li key={t.m} className="dtg__tile">
              <span className="dtg__tilek">{t.label}</span>
              <span className="dtg__tilen num">{fmt(t.n)}</span>
              {t.delta !== null && (
                <span className="dtg__tiled">
                  {t.delta === 0 ? 'Same as' : `${t.delta > 0 ? '+' : '−'}${Math.abs(t.delta)}% on`} {madeFrom!.name}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {rows.length ? (
        <>
          <table className="dov__utab dtg__ttab" id="dtg-targets-t">
            <thead>
              <tr>
                <th scope="col">{lvl.head}</th>
                <th scope="col">Period</th>
                <th scope="col">Applications</th>
                <th scope="col">Enrolments</th>
                {hasRev && <th scope="col">Revenue (AUD)</th>}
                {draft && (
                  <th scope="col">
                    <span className="vh">Change</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {pg.rows.map((r, i) => {
                const first = i === 0 || pg.rows[i - 1].key !== r.key;
                const on = edit?.id === r.id;
                const cell = (m: 'apps' | 'enrol' | 'rev') =>
                  on ? (
                    <TextInput id={`dtg-in-${m}`} aria-label={`${r.key}, ${periodOf(r)}: ${m === 'apps' ? 'applications' : m === 'enrol' ? 'enrolments' : 'revenue'}`} inputMode="numeric" value={edit![m]} onChange={(e) => setEdit({ ...edit!, [m]: e.target.value })} onKeyDown={onKey} className="dtg__in" autoFocus={m === 'apps'} />
                  ) : r[m] === null ? (
                    <span className="dle__none">—</span>
                  ) : (
                    <span className="num">{fmt(r[m]!)}</span>
                  );
                return (
                  <tr key={r.id} className={`${first ? 'is-first' : 'is-more'}${on ? ' is-editing' : ''}`}>
                    <th scope="row">{first ? <span className="dov__uname">{r.key}</span> : <span className="vh">{r.key}</span>}</th>
                    <td>{periodOf(r)}</td>
                    <td>{cell('apps')}</td>
                    <td>{cell('enrol')}</td>
                    {hasRev && <td>{cell('rev')}</td>}
                    {draft && (
                      <td className="dtg__rowact">
                        {on ? (
                          <span className="dtg__rowbtns">
                            <Button variant="ghost" size="sm" onClick={() => setEdit(null)}>
                              Cancel
                            </Button>
                            <Button size="sm" onClick={save}>
                              Save
                            </Button>
                          </span>
                        ) : (
                          <Button variant="ghost" size="sm" aria-label={`Change ${r.key}, ${periodOf(r)}`} onClick={() => setEdit({ id: r.id, apps: r.apps === null ? '' : String(r.apps), enrol: r.enrol === null ? '' : String(r.enrol), rev: r.rev === null ? '' : String(r.rev) })}>
                            Change
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Pager pg={pg} what="targets" />
        </>
      ) : (
        <p className="dov__none">{v.name} has no targets yet{draft ? '. Add one, or upload a file.' : '.'}</p>
      )}
    </section>
  );
}

/* ---------- Changes ---------- */

function Changes({ ts, v }: { ts: TState; v: TVersion }) {
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [more, setMore] = useState(false);
  const list = scope === 'mine' ? ts.log.filter((l) => l.version === v.id) : ts.log;
  const shown = more ? list : list.slice(0, 6);
  return (
    <section className="card dov__unis dtg__card" aria-labelledby="dtg-log-h" id="dtg-log">
      <div className="dov__uhead">
        <div>
          <h2 className="dov__h" id="dtg-log-h">
            Logs
          </h2>
          <p className="dov__clead">Who changed what, newest first.</p>
        </div>
        <Seg id="dtg-log-scope" label="Logs to show" value={scope} onChange={setScope} opts={[['mine', `${v.name} only`], ['all', 'Every version']]} />
      </div>
      {shown.length ? (
        <ol className="dtg__log">
          {shown.map((l) => (
            <li key={l.id}>
              <span className="dtg__logwhen">{when(l.at)}</span>
              <span className="dtg__logt">
                <strong>{l.who}</strong> {l.text}.
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="dov__none">No logs for {v.name} yet.</p>
      )}
      {list.length > 6 && (
        <Button variant="ghost" size="sm" onClick={() => setMore((x) => !x)}>
          {more ? 'Show fewer' : `Show all ${list.length}`}
        </Button>
      )}
    </section>
  );
}

/* ---------- Sheets ---------- */

function TemplateSheet({ open, keysOf, onClose }: { open: boolean; keysOf: Record<Level, string[]>; onClose: () => void }) {
  const [level, setLevel] = useState<Level>('company');
  const [fy, setFy] = useState(String(THIS_FY + 1));
  const byQ = BY_QUARTER.includes(level);
  const keys = keysOf[level];
  const periods = byQ ? [0, 1, 2, 3].map((q) => quarterLabel(Number(fy), q)) : Array.from({ length: 12 }, (_, i) => monthLabel({ fy: Number(fy), i }));
  const rev = HAS_REVENUE.includes(level);
  const lv = LEVELS.find((l) => l.key === level)!;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      title="Download a template"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            iconLeft={<Icon name="download" size={16} />}
            onClick={() => {
              downloadCsv(`targets-${level}-${fyLabel(Number(fy)).toLowerCase()}.csv`, [['Level', 'Name', 'Period', 'Applications', 'Enrolments', ...(rev ? ['Revenue (AUD)'] : [])], ...keys.flatMap((k) => periods.map((p) => [lv.label, k, p, '', '', ...(rev ? [''] : [])]))]);
              onClose();
            }}
          >
            Download CSV
          </Button>
        </>
      }
    >
      <div className="dtg__form">
        <Field id="dtg-tpl-level" label="Level">
          <SelectMenu id="dtg-tpl-level" label="Level" value={level} options={LEVELS.map((l) => ({ value: l.key, label: l.label }))} onChange={(x) => setLevel(x as Level)} />
        </Field>
        <Field id="dtg-tpl-fy" label="Financial year">
          <SelectMenu id="dtg-tpl-fy" label="Financial year" value={fy} options={FYS.map((y) => ({ value: String(y), label: fyLabel(y) }))} onChange={setFy} />
        </Field>
        <p className="dtg__preview" id="dtg-tpl-preview">
          <Icon name="file" size={16} />
          <span>
            <span className="num">{fmt(keys.length * periods.length)}</span> rows: every {lv.plural === 'company' ? 'company' : lv.label.toLowerCase()} name by {byQ ? 'quarter' : 'month'}, with Applications, Enrolments{rev ? ' and Revenue (AUD)' : ''} left empty to fill in.
          </span>
        </p>
      </div>
    </Sheet>
  );
}

function UploadSheet({ open, ts, onClose, onDone, me }: { open: boolean; ts: TState; onClose: () => void; onDone: (id: string, name: string) => void; me: string }) {
  const [file, setFile] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [projection, setProjection] = useState(false);
  const [region, setRegion] = useState('Bangladesh');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (open) {
      setFile(null);
      setName('');
      setProjection(false);
      setTried(false);
    }
  }, [open]);
  const base = defaultVersion(ts);
  const regions = uniq(ts.rows.filter((r) => r.level === 'region').map((r) => r.key));
  // the file is simulated: the latest version's targets, a little higher, with four lines that don't match
  const lines = base ? rowsOf(ts, base.id).filter((r) => !projection || (r.level === 'region' && r.key === region)) : [];
  const LEFT_OUT = [
    { line: 18, why: '“Univ. of Leeds” isn’t a university in the catalogue' },
    { line: 64, why: 'Enrolments is “twelve”, not a number' },
    { line: 211, why: 'RP targets are set by the quarter; “Aug 26” is a month' },
    { line: 233, why: 'The same target is on line 232' },
  ];
  const nameErr = tried && !name.trim() ? 'Give it a name' : ts.versions.some((x) => x.name.toLowerCase() === name.trim().toLowerCase()) ? 'A version has this name' : null;
  const go = () => {
    setTried(true);
    if (!file || !name.trim() || nameErr) return;
    const id = newId('v');
    const n = name.trim();
    setTargets((s) =>
      logged(
        {
          ...s,
          versions: [...s.versions, { id, name: n, kind: 'Revision', projection, region: projection ? region : undefined, status: 'Draft', by: me, at: `${TODAY}T09:00`, madeFrom: projection ? undefined : base?.id }],
          rows: [...s.rows, ...lines.map((r) => ({ ...r, id: newId('t'), version: id, apps: projection ? null : r.apps === null ? null : Math.round(r.apps * 1.05), enrol: r.enrol === null ? null : Math.round(r.enrol * 1.05), rev: projection || r.rev === null ? null : Math.round((r.rev * 1.05) / 100) * 100 }))],
        },
        me,
        `uploaded ${file} as ${n}, a draft${projection ? ` projection for ${region}` : ''} (${lines.length} targets, ${LEFT_OUT.length} lines left out)`,
        id,
      ),
    );
    onDone(id, n);
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      title="Upload targets"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button iconLeft={<Icon name="upload" size={16} />} onClick={go} disabled={!file}>
            Upload as a draft
          </Button>
        </>
      }
    >
      <div className="dtg__form">
        {file ? (
          <div className="dtg__file" id="dtg-up-file">
            <Icon name="file" size={20} />
            <span className="dtg__filen">{file}</span>
            <Button variant="ghost" size="sm" onClick={() => setFile(null)}>
              Remove
            </Button>
          </div>
        ) : (
          <button type="button" className="dtg__drop" id="dtg-up-drop" onClick={() => setFile(projection ? `projection-${region.toLowerCase().replace(/\s+/g, '-')}.csv` : `targets-${fyLabel(THIS_FY).toLowerCase()}-revision.csv`)}>
            <Icon name="upload" size={24} />
            <span className="dtg__dropt">Choose a CSV file</span>
            <span className="dtg__dropd">From Download template, filled in</span>
          </button>
        )}
        {file && (
          <div className="dtg__report" id="dtg-up-report" role="status">
            <p className="dtg__reportt">
              <Icon name="checkCircle" size={16} />
              <span>
                <span className="num">{fmt(lines.length)}</span> targets read · <span className="num">{LEFT_OUT.length}</span> lines left out
              </span>
            </p>
            <ul className="dtg__left">
              {LEFT_OUT.map((l) => (
                <li key={l.line}>
                  Line <span className="num">{l.line}</span>: {l.why}
                </li>
              ))}
            </ul>
          </div>
        )}
        <Field id="dtg-up-name" label="Name" required error={nameErr}>
          <TextInput id="dtg-up-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Revised 15 Jan" invalid={!!nameErr} />
        </Field>
        <Checkbox id="dtg-up-proj" checked={projection} onChange={setProjection} hint="A country manager’s own view, for a country report. It plans enrolments only and isn’t used for targets.">
          A projection
        </Checkbox>
        {projection && (
          <Field id="dtg-up-region" label="Sales region">
            <SelectMenu id="dtg-up-region" label="Sales region" value={region} options={regions.map((r) => ({ value: r, label: r }))} onChange={setRegion} />
          </Field>
        )}
      </div>
    </Sheet>
  );
}

function ReviseSheet({ open, from, onClose, onStart }: { open: boolean; from: TVersion; onClose: () => void; onStart: (name: string) => void }) {
  const d = new Date(`${TODAY}T00:00:00Z`);
  const [name, setName] = useState('');
  useEffect(() => {
    if (open) setName(`Revised ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      title="Start a revision"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => name.trim() && onStart(name.trim())} disabled={!name.trim()}>
            Start the draft
          </Button>
        </>
      }
    >
      <div className="dtg__form">
        <p className="dtg__p">A draft with every target in {from.name}. Change what’s needed, then publish it: {from.name} stays as it is.</p>
        <Field id="dtg-rev-name" label="Name">
          <TextInput id="dtg-rev-name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

function PublishSheet({ open, v, onClose, onPublish }: { open: boolean; v: TVersion; onClose: () => void; onPublish: (from: string) => void }) {
  const [from, setFrom] = useState(TODAY);
  useEffect(() => {
    if (open) setFrom(TODAY);
  }, [open]);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      title={`Publish ${v.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button iconLeft={<Icon name="check" size={16} />} onClick={() => onPublish(from)} disabled={!from}>
            Publish
          </Button>
        </>
      }
    >
      <div className="dtg__form">
        <p className="dtg__p">{v.projection ? 'A projection shows only on Leadership’s country report, for its sales region.' : 'Once published it can’t change. Levels set to “Latest” compare against it from the day it’s in use.'}</p>
        <Field id="dtg-pub-from" label="In use from">
          <TextInput id="dtg-pub-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

function AddSheet({ open, v, keysOf, onClose, onAdd }: { open: boolean; v: TVersion; keysOf: Record<Level, string[]>; onClose: () => void; onAdd: (r: TRow) => void }) {
  const [level, setLevel] = useState<Level>('company');
  const [key, setKey] = useState('');
  const [fy, setFy] = useState(String(THIS_FY));
  const [period, setPeriod] = useState('0');
  const [vals, setVals] = useState({ apps: '', enrol: '', rev: '' });
  useEffect(() => {
    if (open) setVals({ apps: '', enrol: '', rev: '' });
  }, [open]);
  const byQ = BY_QUARTER.includes(level);
  const keys = keysOf[level];
  const k = keys.includes(key) ? key : keys[0];
  const rev = HAS_REVENUE.includes(level);
  const num = (s: string) => (s.trim() === '' || Number.isNaN(Number(s)) ? null : Math.max(0, Math.round(Number(s))));
  const ok = num(vals.apps) !== null || num(vals.enrol) !== null;
  const periods = byQ ? [0, 1, 2, 3].map((q) => ({ value: String(q * 3), label: quarterLabel(Number(fy), q) })) : Array.from({ length: 12 }, (_, i) => ({ value: String(i), label: monthLabel({ fy: Number(fy), i }) }));
  const p = periods.some((x) => x.value === period) ? Number(period) : 0;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      title={`Add a target to ${v.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!ok}
            onClick={() => onAdd({ id: newId('t'), version: v.id, level, key: k, fy: Number(fy), months: byQ ? [p, p + 1, p + 2] : [p], apps: num(vals.apps), enrol: num(vals.enrol), rev: rev ? num(vals.rev) : null })}
          >
            Add target
          </Button>
        </>
      }
    >
      <div className="dtg__form dtg__form--2">
        <Field id="dtg-add-level" label="Level">
          <SelectMenu id="dtg-add-level" label="Level" value={level} options={LEVELS.map((l) => ({ value: l.key, label: l.label }))} onChange={(x) => setLevel(x as Level)} />
        </Field>
        <Field id="dtg-add-key" label="Name">
          <SelectMenu id="dtg-add-key" label="Name" value={k} options={keys.map((x) => ({ value: x, label: x }))} onChange={setKey} />
        </Field>
        <Field id="dtg-add-fy" label="Financial year">
          <SelectMenu id="dtg-add-fy" label="Financial year" value={fy} options={FYS.map((y) => ({ value: String(y), label: fyLabel(y) }))} onChange={setFy} />
        </Field>
        <Field id="dtg-add-period" label={byQ ? 'Quarter' : 'Month'}>
          <SelectMenu id="dtg-add-period" label={byQ ? 'Quarter' : 'Month'} value={String(p)} options={periods} onChange={setPeriod} />
        </Field>
        <Field id="dtg-add-apps" label="Applications">
          <TextInput id="dtg-add-apps" inputMode="numeric" value={vals.apps} onChange={(e) => setVals({ ...vals, apps: e.target.value })} />
        </Field>
        <Field id="dtg-add-enrol" label="Enrolments">
          <TextInput id="dtg-add-enrol" inputMode="numeric" value={vals.enrol} onChange={(e) => setVals({ ...vals, enrol: e.target.value })} />
        </Field>
        {rev && (
          <Field id="dtg-add-rev" label="Revenue (AUD)">
            <TextInput id="dtg-add-rev" inputMode="numeric" value={vals.rev} onChange={(e) => setVals({ ...vals, rev: e.target.value })} />
          </Field>
        )}
      </div>
    </Sheet>
  );
}
