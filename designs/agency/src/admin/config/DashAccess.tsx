import { useMemo, useState } from 'react';
import { SelectInput } from '../../components/forms';
import { useNarrow } from '../../components/useNarrow';
import { SearchPick } from '../../institution/records/SearchPick';
import { DASH_LEVELS, DASH_SECTIONS, clamp, dashRoles, effectiveAccess, grantText, levelName, levelsFor, setOwn, topOf, type DashAccess, type DashGrant, type DashKey, type DashLevel } from '../../insights/access';
import type { ConfigProps } from './ConfigPage';
import { ROLES } from '../data/config';
import { EditActions, History, Panel } from './parts';

const AREA = 'Dashboard access';
/** The short words a matrix cell shows. */
const SHORT: Record<DashLevel, string> = { none: 'Off', view: 'View', edit: 'Edit' };
const TONE: Record<DashLevel, string> = { none: 'N', view: 'V', edit: 'E' };

/** A level, as the matrix shows it: View in blue, Edit in green, nothing as a grey dash. */
function Lv({ l, long }: { l: DashLevel; long?: boolean }) {
  return l === 'none' ? (
    <span className="cfg__lv dax__none" title={levelName(l)}>
      <span aria-hidden="true">—</span>
      <span className="vh">{levelName(l)}</span>
    </span>
  ) : (
    <span className={`cfg__lv cfg__lv--${TONE[l]}`}>{long ? levelName(l) : SHORT[l]}</span>
  );
}

/** A section's choices while editing: Off and View, and Edit where the section has something to change. */
function Pick({ id, k, value, onPick, label }: { id: string; k: DashKey; value: DashLevel; onPick: (l: DashLevel) => void; label: string }) {
  return (
    <span className="dax__seg" role="radiogroup" aria-label={label} id={id}>
      {levelsFor(k).map((l) => (
        <button key={l} type="button" role="radio" aria-checked={value === l} className={`dax__opt dax__opt--${TONE[l]}`} onClick={() => onPick(l)} title={levelName(l)}>
          {SHORT[l]}
        </button>
      ))}
    </span>
  );
}

/**
 * Permission Roles › Dashboards (Jovial, 3 Dec): which dashboard sections each GSP role sees (a matrix, roles as rows,
 * sections as columns), and a person's own access in place of their role's, with where each part comes from. Read
 * only until Edit, then Save Changes, as every Admin setting; each change is logged and shows in every role at once.
 */
export function DashAccessTab({ cfg, change, say }: ConfigProps) {
  const a = cfg.dashAccess;
  return (
    <>
      <ByRole a={a} users={cfg.users} change={change} say={say} />
      <ByPerson a={a} users={cfg.users} change={change} say={say} />
      <History log={cfg.log} area={AREA} />
    </>
  );
}

type Users = ConfigProps['cfg']['users'];
type Change = ConfigProps['change'];

function ByRole({ a, users, change, say }: { a: DashAccess; users: Users; change: Change; say: (m: string) => void }) {
  const narrow = useNarrow();
  const roles = dashRoles(ROLES);
  const [draft, setDraft] = useState<Record<string, DashGrant> | null>(null);
  const level = (r: string, k: DashKey) => (r === a.full ? topOf(k) : clamp(k, (draft ?? a.roles)[r]?.[k]));
  const was = (r: string, k: DashKey) => (r === a.full ? topOf(k) : clamp(k, a.roles[r]?.[k]));
  const diff = draft ? roles.flatMap((r) => DASH_SECTIONS.filter((s) => level(r, s.key) !== was(r, s.key)).map((s) => ({ r, k: s.key }))) : [];
  const put = (r: string, k: DashKey, l: DashLevel) => setDraft((d) => ({ ...d!, [r]: { ...d![r], [k]: l } }));
  const people = (r: string) => users.filter((u) => u.role === r && u.status !== 'Deactivated').length;
  const cell = (r: string, k: DashKey) =>
    draft && r !== a.full ? <Pick id={`dax-${r}-${k}`} k={k} value={level(r, k)} onPick={(l) => put(r, k, l)} label={`${r}: ${DASH_SECTIONS.find((s) => s.key === k)!.label}`} /> : <Lv l={level(r, k)} />;
  return (
    <Panel
      flush
      title="By Role"
      note={draft ? 'Pick each role’s dashboards, then save. Targets and Dashboard settings can be looked at (View) or changed too (Edit).' : `What each GSP role sees under Dashboards. ${a.full} sees every dashboard and can change Targets and Dashboard settings; it can’t be changed.`}
      action={
        <EditActions
          editing={!!draft}
          dirty={diff.length > 0}
          onEdit={() => setDraft(a.roles)}
          onCancel={() => setDraft(null)}
          onSave={() => {
            const d = draft!;
            const by = roles.filter((r) => diff.some((x) => x.r === r));
            change(AREA, by.map((r) => `${r}: ${diff.filter((x) => x.r === r).map((x) => `${DASH_SECTIONS.find((s) => s.key === x.k)!.label} → ${levelName(level(r, x.k))}`).join('; ')}`).join(' · '), (c) => ({ ...c, dashAccess: { ...c.dashAccess, roles: { ...c.dashAccess.roles, ...Object.fromEntries(by.map((r) => [r, d[r]])) } } }));
            say(`Dashboard access: ${diff.length} ${diff.length === 1 ? 'change' : 'changes'} saved. Every role sees it now.`);
            setDraft(null);
          }}
        />
      }
    >
      {narrow ? (
        <ul className="dax__cards">
          {roles.map((r) => (
            <li key={r} className={`dax__card ${diff.some((x) => x.r === r) ? 'is-changed' : ''}`}>
              <p className="dax__role">
                <span className="cfg__strong">{r}</span>
                <span className="cfg__sub">{r === a.full ? 'Every dashboard, can’t be changed' : `${people(r)} ${people(r) === 1 ? 'person' : 'people'}`}</span>
              </p>
              <dl className={`dax__list ${draft ? 'is-editing' : ''}`}>
                {DASH_SECTIONS.map((s) => (
                  <div key={s.key} className="dax__row">
                    <dt>{s.label}</dt>
                    <dd>{cell(r, s.key)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      ) : (
        <div className="stab-wrap">
          <table className="itab cfg__tab dax__matrix">
            <thead>
              <tr>
                <th scope="col">Role</th>
                {DASH_SECTIONS.map((s) => (
                  <th key={s.key} scope="col" className={`dax__col ${s.editable ? 'dax__col--edit' : ''}`}>
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {roles.map((r) => (
                <tr key={r} className={r === a.full ? 'dax__fixed' : ''}>
                  <th scope="row">
                    <span className="cfg__strong">{r}</span>
                    <span className="cfg__sub">{r === a.full ? 'Can’t be changed' : `${people(r)} ${people(r) === 1 ? 'person' : 'people'}`}</span>
                  </th>
                  {DASH_SECTIONS.map((s) => (
                    <td key={s.key} className={`dax__cell ${diff.some((x) => x.r === r && x.k === s.key) ? 'is-changed' : ''}`}>
                      {cell(r, s.key)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="cfg__legend">
        {DASH_LEVELS.map(([l]) => (
          <span key={l} className="dax__key">
            <Lv l={l} long /> {l === 'none' ? 'Not in their menu' : l === 'view' ? 'Can look' : 'Can look and change (Targets: upload and change values; Dashboard settings)'}
          </span>
        ))}
      </p>
    </Panel>
  );
}

/** One person: what they see, from their role or their own setting; their own setting changed under Edit. */
function ByPerson({ a, users, change, say }: { a: DashAccess; users: Users; change: Change; say: (m: string) => void }) {
  const narrow = useNarrow();
  const roles = dashRoles(ROLES);
  const pickable = useMemo(() => users.filter((u) => roles.includes(u.role)), [users]); // eslint-disable-line react-hooks/exhaustive-deps
  const [id, setId] = useState('');
  const [draft, setDraft] = useState<DashGrant | null>(null);
  const u = pickable.find((x) => x.id === id);
  const full = u?.role === a.full;
  const eff = u ? effectiveAccess(a, u.role, u.id) : null;
  const ownNow = (u && a.users[u.id]) || {};
  const own = draft ?? ownNow;
  const roleLv = (k: DashKey): DashLevel => (u ? effectiveAccess(a, u.role)[k].level : 'none');
  const dirty = !!draft && DASH_SECTIONS.some((s) => own[s.key] !== ownNow[s.key]);
  const changed = (k: DashKey) => !!draft && own[k] !== ownNow[k];
  const ownCell = (k: DashKey) => {
    const mine = own[k];
    const label = DASH_SECTIONS.find((s) => s.key === k)!.label;
    return draft && u ? (
      <SelectInput
        id={`dax-own-${k}`}
        aria-label={`${u.name}: ${label}`}
        value={mine ?? ''}
        placeholder={`As their role (${levelName(roleLv(k))})`}
        allowEmpty
        onChange={(e) =>
          setDraft((d) => {
            const n = { ...d! };
            if (e.target.value) n[k] = e.target.value as DashLevel;
            else delete n[k];
            return n;
          })
        }
      >
        {levelsFor(k).map((l) => (
          <option key={l} value={l}>
            {levelName(l)}
          </option>
        ))}
      </SelectInput>
    ) : mine !== undefined ? (
      <Lv l={clamp(k, mine)} long />
    ) : (
      <span className="cfg__muted">As their role</span>
    );
  };
  const seesCell = (k: DashKey) => {
    const mine = own[k];
    return (
      <span className="dax__sees">
        <Lv l={mine !== undefined ? clamp(k, mine) : roleLv(k)} long />
        <span className={`cfg__tag ${mine !== undefined ? 'cfg__tag--soft' : ''}`}>{mine !== undefined ? 'Own access' : 'From role'}</span>
      </span>
    );
  };
  const withOwn = pickable.filter((x) => x.role !== a.full && a.users[x.id] && Object.keys(a.users[x.id]).length);
  const open = (x: string) => {
    if (draft) return say('Save or cancel your changes first.');
    setId(x);
    document.getElementById('dax-person')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  return (
    <>
      <Panel
        flush
        title="By Person"
        note={draft ? 'Pick “As their role” to follow the role, or a level of their own in its place.' : 'Find someone to see what they can open and where each part comes from. A person’s own access takes the place of their role’s, for that dashboard only.'}
        action={u ? <EditActions editing={!!draft} dirty={dirty} disabled={full} onEdit={() => setDraft({ ...ownNow })} onCancel={() => setDraft(null)} onSave={() => {
          const next = setOwn(a, u.id, u.role, own);
          const kept = next.users[u.id] ?? {};
          change(AREA, `${u.name} (${u.role}): ${Object.keys(kept).length ? `own access ${grantText(kept)}` : 'follows their role'}`, (c) => ({ ...c, dashAccess: setOwn(c.dashAccess, u.id, u.role, own) }));
          say(`${u.name}’s dashboards saved. They see them now.`);
          setDraft(null);
        }} /> : undefined}
      >
        <div className="dax__find" id="dax-person">
          <label htmlFor="dax-who" className="mbx__k">
            Person
          </label>
          <SearchPick id="dax-who" label="Person" placeholder="Type a name or email" value={id} options={pickable.map((x) => ({ value: x.id, label: x.name, note: `${x.role} · ${x.email}` }))} onChange={open} />
        </div>
        {u && eff ? (
          <>
            <p className="dax__who">
              <span className="cfg__strong">{u.name}</span> · {u.role} · <span className="cfg__muted">{u.email}</span>
              {full && <span className="cfg__sub">{a.full} sees every dashboard and can change Targets and Dashboard settings; it can’t be changed.</span>}
            </p>
            {narrow ? (
              <ul className="dax__cards">
                {DASH_SECTIONS.map((s) => (
                  <li key={s.key} className={`dax__card ${changed(s.key) ? 'is-changed' : ''}`}>
                    <p className="dax__role">
                      <span className="cfg__strong">{s.label}</span>
                      <span className="cfg__sub">Their role: {levelName(roleLv(s.key))}</span>
                    </p>
                    <div className="dax__row">{draft ? ownCell(s.key) : seesCell(s.key)}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="stab-wrap">
                <table className="itab cfg__tab dax__person">
                  <thead>
                    <tr>
                      <th scope="col">Dashboard</th>
                      <th scope="col">Their role</th>
                      <th scope="col">Their own</th>
                      <th scope="col">Sees</th>
                    </tr>
                  </thead>
                  <tbody>
                    {DASH_SECTIONS.map((s) => (
                      <tr key={s.key} className={changed(s.key) ? 'is-changed' : ''}>
                        <td className="cfg__strong">{s.label}</td>
                        <td>
                          <Lv l={roleLv(s.key)} long />
                        </td>
                        <td>{ownCell(s.key)}</td>
                        <td>{seesCell(s.key)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : (
          <p className="dax__empty cfg__note">Pick a person to see their dashboards.</p>
        )}
      </Panel>
      <Panel flush title={`People With Their Own Access (${withOwn.length})`} note="Everyone else sees what their role sees.">
        {withOwn.length && narrow ? (
          <ul className="dax__cards">
            {withOwn.map((x) => (
              <li key={x.id} className="dax__card">
                <button type="button" className="cfg__rowlink" onClick={() => open(x.id)}>
                  {x.name}
                </button>
                <span className="cfg__sub">{x.role}</span>
                <span className="dax__grant">{grantText(a.users[x.id])}</span>
              </li>
            ))}
          </ul>
        ) : withOwn.length ? (
          <div className="stab-wrap">
            <table className="itab cfg__tab cfg__click dax__own">
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  <th scope="col">Role</th>
                  <th scope="col">Their own access</th>
                </tr>
              </thead>
              <tbody>
                {withOwn.map((x) => (
                  <tr key={x.id} onClick={() => open(x.id)}>
                    <td>
                      <button type="button" className="cfg__rowlink" onClick={(e) => (e.stopPropagation(), open(x.id))}>
                        {x.name}
                      </button>
                      <span className="cfg__sub">{x.email}</span>
                    </td>
                    <td>{x.role}</td>
                    <td>{grantText(a.users[x.id])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="dax__empty cfg__note">No one has access of their own.</p>
        )}
      </Panel>
    </>
  );
}
