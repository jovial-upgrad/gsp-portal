import { useState } from 'react';
import { SelectInput } from '../../components/forms';
import { useNarrow } from '../../components/useNarrow';
import { DASH_LEVELS, DASH_SECTIONS, TABBED, clamp, sectionOf, tabList, type TabbedKey, dashRoles, levelName, levelsFor, topOf, type DashAccess, type DashGrant, type DashKey, type DashLevel } from '../../insights/access';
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
 * sections as columns), and (8 Dec) which tabs inside each dashboard. By role only (Jovial, 8 Dec): no person's own
 * access. Read
 * only until Edit, then Save Changes, as every Admin setting; each change is logged and shows in every role at once.
 */
export function DashAccessTab({ cfg, change, say }: ConfigProps) {
  const a = cfg.dashAccess;
  return (
    <>
      <ByRole a={a} users={cfg.users} change={change} say={say} />
      <ByTab a={a} change={change} say={say} />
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
      note={draft ? 'Select each role’s dashboards, then save. Targets and Dashboard settings can be looked at (View) or changed too (Edit).' : `What each GSP role sees under Dashboards. ${a.full} sees every dashboard and can change Targets and Dashboard settings; it can’t be changed.`}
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

/**
 * Tabs inside each dashboard (Jovial, 8 Dec): which of a dashboard's tabs each role sees, for the roles that have that
 * dashboard. People follow their role. A role keeps at least one tab; the full role sees every tab.
 */
function ByTab({ a, change, say }: { a: DashAccess; change: Change; say: (m: string) => void }) {
  const roles = dashRoles(ROLES);
  const [k, setK] = useState<TabbedKey>(TABBED[0]);
  const [draft, setDraft] = useState<DashAccess['hiddenTabs'] | null>(null);
  const tabs = tabList(k);
  const label = sectionOf(k).label;
  const src = draft ?? a.hiddenTabs ?? {};
  const has = (r: string) => r === a.full || clamp(k, a.roles[r]?.[k]) !== 'none';
  const hidden = (r: string, t: string) => r !== a.full && (src[r]?.[k] ?? []).includes(t);
  const wasHidden = (r: string, t: string) => r !== a.full && (a.hiddenTabs?.[r]?.[k] ?? []).includes(t);
  const diff = draft ? roles.flatMap((r) => tabs.filter(([t]) => hidden(r, t) !== wasHidden(r, t)).map(([t, l]) => ({ r, t, l }))) : [];
  const flip = (r: string, t: string, hide: boolean) =>
    setDraft((d) => {
      const cur = d?.[r]?.[k] ?? [];
      const next = hide ? [...cur.filter((x) => x !== t), t] : cur.filter((x) => x !== t);
      return { ...d, [r]: { ...d?.[r], [k]: next } };
    });
  const cell = (r: string, t: string, l: string) => {
    if (!has(r)) return <span className="cfg__muted dax__nodash">—</span>;
    const off = hidden(r, t);
    if (!draft || r === a.full) return off ? <span className="cfg__lv dax__none" title="Hidden"><span aria-hidden="true">—</span><span className="vh">Hidden</span></span> : <span className="cfg__lv cfg__lv--V">Shown</span>;
    const last = !off && tabs.filter(([x]) => !hidden(r, x)).length === 1;
    return (
      <span className="dax__seg" role="radiogroup" aria-label={`${r}: ${label} › ${l}`} id={`daxt-${r}-${t}`}>
        <button type="button" role="radio" aria-checked={!off} className="dax__opt dax__opt--V" onClick={() => flip(r, t, false)}>
          Shown
        </button>
        <button type="button" role="radio" aria-checked={off} className="dax__opt" disabled={last} title={last ? 'A role keeps at least one tab' : 'Hidden'} onClick={() => flip(r, t, true)}>
          Hidden
        </button>
      </span>
    );
  };
  return (
    <Panel
      flush
      title="Tabs inside each dashboard"
      note={draft ? `Select the ${label} tabs each role sees, then save. A role keeps at least one tab.` : `Which tabs each role sees inside a dashboard. Only roles that have the dashboard are listed with tabs; people follow their role. ${a.full} sees every tab.`}
      action={
        <EditActions
          editing={!!draft}
          dirty={diff.length > 0}
          onEdit={() => setDraft(a.hiddenTabs ?? {})}
          onCancel={() => setDraft(null)}
          onSave={() => {
            const d = draft!;
            const by = [...new Set(diff.map((x) => x.r))];
            change(AREA, by.map((r) => `${r}: ${diff.filter((x) => x.r === r).map((x) => `${label} › ${x.l} → ${hidden(r, x.t) ? 'Hidden' : 'Shown'}`).join('; ')}`).join(' · '), (c) => ({ ...c, dashAccess: { ...c.dashAccess, hiddenTabs: { ...(c.dashAccess.hiddenTabs ?? {}), ...Object.fromEntries(by.map((r) => [r, { ...(c.dashAccess.hiddenTabs?.[r] ?? {}), [k]: d[r]?.[k] ?? [] }])) } } }));
            say(`Dashboard tabs: ${diff.length} ${diff.length === 1 ? 'change' : 'changes'} saved. Every role sees it now.`);
            setDraft(null);
          }}
        />
      }
    >
      <div className="dax__find">
        <SelectInput id="daxt-dash" aria-label="Dashboard" value={k} disabled={!!draft} onChange={(e) => setK(e.target.value as TabbedKey)}>
          {TABBED.map((x) => (
            <option key={x} value={x}>
              {sectionOf(x).label} ({tabList(x).length} tabs)
            </option>
          ))}
        </SelectInput>
      </div>
      <div className="stab-wrap">
        <table className="itab cfg__tab dax__tabs" id="daxt-matrix">
          <thead>
            <tr>
              <th scope="col">Role</th>
              {tabs.map(([t, l]) => (
                <th key={t} scope="col" className="dax__col">
                  {l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {roles.map((r) => (
              <tr key={r} className={r === a.full ? 'dax__fixed' : ''} data-role={r}>
                <th scope="row">
                  <span className="cfg__strong">{r}</span>
                  <span className="cfg__sub">{r === a.full ? 'Every tab, can’t be changed' : has(r) ? `${tabs.filter(([t]) => !hidden(r, t)).length} of ${tabs.length} tabs` : `No ${label} dashboard`}</span>
                </th>
                {tabs.map(([t, l]) => (
                  <td key={t} className={`dax__cell ${diff.some((x) => x.r === r && x.t === t) ? 'is-changed' : ''}`}>
                    {cell(r, t, l)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
