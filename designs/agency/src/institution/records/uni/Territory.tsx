import { useState } from 'react';
import { EditOnly } from '../../../proto/viewOnly';
import { Button } from '../../../components/Button';
import { Icon } from '../../../components/Icon';
import { Field, SelectInput, TextInput } from '../../../components/forms';
import { citiesFor } from '../../../data/cities';
import { useCfg } from '../../../admin/data/cfg';
import { COUNTRIES, TOP_MARKETS, countryByName } from '../../../data/partners';
import { blockPlace, blockText, blockWhen, canApplyFrom, sameBlock, type Block, type Territory as T, type UniRec } from '../../data/catalogue';
import { type RecruitmentPartner } from '../../data/records';
import { Facts, Section, downloadCsv, useAsk } from '../parts';
import { CountryPicker } from '../CountryPicker';
import { MultiPick } from '../MultiPick';
import type { UniUpd } from '../UniversityPage';

const MODES: { key: T['mode']; label: string }[] = [
  { key: 'all', label: 'Any country' },
  { key: 'except', label: 'All but some' },
  { key: 'only', label: 'Only some' },
];
/** Every country, as the country list names them, the main markets first. */
const EVERY = [...TOP_MARKETS, ...COUNTRIES.map((c) => c.name).filter((n) => !TOP_MARKETS.includes(n))];

/**
 * Territory rules (29 Oct, 2nd round, after the PM prototype): which countries can apply, which are priority markets
 * (their applications get a Priority tag for GSP's teams), states or cities blocked within a country, and recruitment
 * partners that never see the university. Course search in this role follows them. Changed here, then saved.
 * 29 Oct (7th round): the countries for All but some and Only some are ticked in a pop-up, as in the PM prototype.
 * 29 Oct (8th round): no "In short" summary. 3 Nov: it shows what's saved, read-only, with Edit territory; only then
 * can it be changed, and Save or Cancel closes it. 4 Nov: priority countries are picked from every country that can
 * apply (any country, for Any country), the recruitment partners it's hidden from from a list of several, and
 * taking out something saved asks first; no lines under the titles. 3 Dec (Jovial, from Nesil's 23 Nov): a block is a
 * state, or a city in it, optionally only for some program levels and study areas (Admin's lists), and from and to
 * some dates; Course search and Add an application read each block (`blockedFor`).
 */
export function Territory({ u, rps, upd, say }: { u: UniRec; rps: RecruitmentPartner[]; upd: UniUpd; say: (m: string) => void }) {
  const [t, setT] = useState<T>(u.territory);
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);
  // the block being put together: country, state, a city (optional), levels, areas and dates (optional)
  const NO_BLOCK: Block = { country: '', state: '', city: '', levels: [], areas: [], from: '', to: '' };
  const [nb, setNb] = useState<Block>(NO_BLOCK);
  const bc = nb.country;
  const bs = nb.state;
  const setB = (f: Partial<Block>) => setNb((x) => ({ ...x, ...f }));
  const [cfg] = useCfg();
  const levels = cfg.levels.filter((l) => l.on).map((l) => l.name);
  const areas = cfg.areas.filter((a) => a.on).map((a) => a.name);
  const { ask, dialog } = useAsk();
  const changed = JSON.stringify(t) !== JSON.stringify(u.territory);
  const rpName = (id: string) => rps.find((r) => r.id === id)?.name ?? id;
  const rpLabel = (id: string) => {
    const r = rps.find((x) => x.id === id);
    return r ? `${r.name} (${r.city})` : id;
  };
  // the countries that can apply: every country, less those left out, or only those picked
  const pool = canApplyFrom(t, EVERY);
  const blockable = pool.filter((c) => (countryByName(c)?.states.length ?? 0) > 0);
  const set = (f: Partial<T>) => setT((x) => ({ ...x, ...f }));
  const states = bc ? countryByName(bc)?.states ?? [] : [];
  const cities = bc && bs ? citiesFor(bc, bs).map((c) => c.city) : [];
  const clean = (b: Block): Block => ({ country: b.country, state: b.state, ...(b.city ? { city: b.city } : {}), ...(b.levels?.length ? { levels: b.levels } : {}), ...(b.areas?.length ? { areas: b.areas } : {}), ...(b.from ? { from: b.from } : {}), ...(b.to ? { to: b.to } : {}) });
  const datesBad = !!nb.from && !!nb.to && nb.to < nb.from;
  const cancel = () => {
    setT(u.territory);
    setNb(NO_BLOCK);
    setEditing(false);
  };
  const saved = u.territory;
  const listOr = (l: string[], none: string) => (l.length ? l.join(', ') : none);
  /** Takes something out; when it was saved, asks first (4 Nov). */
  const drop = (was: boolean, what: string, title: string, run: () => void, confirm = 'Remove') => (was ? ask(title, confirm, <p>{what} Nothing changes until you save.</p>, run) : run());

  return (
    <Section
      title="Territory rules"
      id="iu-territory"
      updated={u.stamps.territory}
      action={
        <div className="irsec__acts">
          {!editing && (
            <EditOnly>
              <Button variant="secondary" size="sm" iconLeft={<Icon name="edit" size={16} />} onClick={() => (setT(u.territory), setEditing(true))}>
                Edit territory
              </Button>
            </EditOnly>
          )}
          <EditOnly>
            <button
              type="button"
              className="btn btn--secondary btn--sm iadd"
              onClick={() =>
                downloadCsv(`${u.id}-territory.csv`, [
                  ['Rule', 'Value'],
                  ['Who can apply', saved.mode === 'all' ? 'Any country' : `${saved.mode === 'only' ? 'Only' : 'All but'}: ${saved.countries.join('; ')}`],
                  ['Priority countries', saved.priority.join('; ')],
                  ...saved.blocked.map((b) => ['Blocked', blockText(b)]),
                  ...saved.hiddenFrom.map((id) => ['Hidden from', rpName(id)]),
                ])
              }
            >
              <Icon name="download" size={16} /> Export as CSV
            </button>
          </EditOnly>
        </div>
      }
    >
      {!editing ? (
        <Facts
          items={[
            ['Countries', saved.mode === 'all' ? 'All countries' : saved.mode === 'only' ? `Only ${listOr(saved.countries, 'none picked')}` : `All but ${listOr(saved.countries, 'none left out')}`],
            ['Priority countries', listOr(saved.priority, 'None')],
            [
              'Blocked states or cities',
              saved.blocked.length ? (
                <ul key="b" className="iblocks iblocks--read">
                  {saved.blocked.map((b) => (
                    <li key={blockText(b)}>
                      <span className="iblocks__place">{blockPlace(b)}</span>
                      {blockWhen(b) && <span className="iblocks__when">{blockWhen(b)}</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                'None'
              ),
            ],
            ['RPs it’s hidden from', listOr(saved.hiddenFrom.map(rpName), 'Nobody')],
          ]}
        />
      ) : (
      <ol className="isteps">
        <li className="isteps__item">
          <h3 className="isteps__k">Which countries can apply?</h3>
          <div className="itypes itypes--3" role="radiogroup" aria-label="Which countries can apply">
            {MODES.map((m) => (
              <label key={m.key} className={`itype ${t.mode === m.key ? 'is-on' : ''}`}>
                <input
                  type="radio"
                  name={`iut-mode-${u.id}`}
                  className="vh"
                  checked={t.mode === m.key}
                  onChange={() => {
                    // the list means the opposite in the other mode, so it starts again
                    set({ mode: m.key, countries: [] });
                    if (m.key !== 'all') setPicking(true);
                  }}
                />
                <span className="itype__k">{m.label}</span>
              </label>
            ))}
          </div>
          {t.mode !== 'all' && (
            <div className="ipicker">
              <p className="ipicker__k">{t.mode === 'only' ? `${t.countries.length} ${t.countries.length === 1 ? 'country can' : 'countries can'} apply` : `${t.countries.length} left out`}</p>
              <div className="itags">
                {t.countries.map((c) => (
                  <span key={c} className="itag itag--x">
                    {c}
                    <EditOnly>
                      <button
                        type="button"
                        aria-label={`Remove ${c}`}
                        onClick={() =>
                          drop(saved.mode === t.mode && saved.countries.includes(c), t.mode === 'only' ? `Students from ${c} can’t apply.` : `Students from ${c} can apply again.`, `Remove ${c}?`, () =>
                            setT((x) => ({ ...x, countries: x.countries.filter((y) => y !== c), priority: x.mode === 'only' ? x.priority.filter((y) => y !== c) : x.priority })),
                          )
                        }
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </EditOnly>
                  </span>
                ))}
              </div>
              <EditOnly>
                <Button variant="secondary" size="sm" iconLeft={<Icon name={t.countries.length ? 'edit' : 'plus'} size={16} />} onClick={() => setPicking(true)}>
                  {t.countries.length ? 'Edit countries' : 'Choose countries'}
                </Button>
              </EditOnly>
            </div>
          )}
        </li>

        <li className="isteps__item">
          <h3 className="isteps__k" id="iut-pr-k">
            Priority countries
          </h3>
          {pool.length ? (
            <div className="ipicker">
              <div className="ipicker__pick">
                <MultiPick id="iut-pr" label="Priority countries" value={t.priority} options={pool} onChange={(priority) => set({ priority: pool.filter((c) => priority.includes(c)) })} empty="Select countries" search />
              </div>
              {t.priority.length > 0 && (
                <div className="itags">
                  {t.priority.map((c) => (
                    <span key={c} className="itag itag--x istar-tag">
                      <Icon name="star" size={14} />
                      {c}
                      <EditOnly>
                        <button type="button" aria-label={`Remove ${c} from priority countries`} onClick={() => drop(saved.priority.includes(c), `Applications from ${c} no longer get a Priority tag.`, `Remove ${c} from priority countries?`, () => setT((x) => ({ ...x, priority: x.priority.filter((y) => y !== c) })))}>
                          <Icon name="close" size={14} />
                        </button>
                      </EditOnly>
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="iempty">Select the countries that can apply first.</p>
          )}
        </li>

        <li className="isteps__item">
          <h3 className="isteps__k">Blocked states or cities</h3>
          <div className="iblockform">
            <Field id="iut-bc" label="Country">
              <SelectInput id="iut-bc" value={bc} placeholder="Select a country" allowEmpty onChange={(e) => setB({ country: e.target.value, state: '', city: '' })}>
                {blockable.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field id="iut-bs" label="State">
              <SelectInput id="iut-bs" value={bs} placeholder={bc ? 'Select a state' : 'Select the country first'} allowEmpty disabled={!bc} onChange={(e) => setB({ state: e.target.value, city: '' })}>
                {states.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field id="iut-bcity" label="City" optional>
              <SelectInput id="iut-bcity" value={nb.city ?? ''} placeholder={!bs ? 'Select the state first' : cities.length ? 'The whole state' : 'No cities listed: the whole state'} allowEmpty disabled={!bs || !cities.length} onChange={(e) => setB({ city: e.target.value })}>
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field id="iut-blv" label="Program levels" optional>
              <MultiPick id="iut-blv" label="Program levels" value={nb.levels ?? []} options={levels} onChange={(l) => setB({ levels: l })} empty="Every program level" />
            </Field>
            <Field id="iut-bar" label="Study areas" optional>
              <MultiPick id="iut-bar" label="Study areas" value={nb.areas ?? []} options={areas} onChange={(a) => setB({ areas: a })} empty="Every study area" search />
            </Field>
            <div className="iblockform__dates">
              <Field id="iut-bfrom" label="From" optional>
                <TextInput id="iut-bfrom" type="date" value={nb.from ?? ''} onChange={(e) => setB({ from: e.target.value })} />
              </Field>
              <Field id="iut-bto" label="To" optional error={datesBad ? 'It has to end after it starts.' : null}>
                <TextInput id="iut-bto" type="date" value={nb.to ?? ''} invalid={datesBad} onChange={(e) => setB({ to: e.target.value })} />
              </Field>
            </div>
          </div>
          <EditOnly>
            <div className="iblockform__acts">
              <Button
                variant="secondary"
                size="sm"
                iconLeft={<Icon name="plus" size={16} />}
                disabled={!bc || !bs || datesBad || t.blocked.some((b) => sameBlock(b, clean(nb)))}
                onClick={() => {
                  set({ blocked: [...t.blocked, clean(nb)] });
                  setNb({ ...NO_BLOCK, country: bc });
                }}
              >
                Block
              </Button>
            </div>
          </EditOnly>
          {t.blocked.length > 0 && (
            <ul className="iblocks">
              {t.blocked.map((b) => (
                <li key={blockText(b)}>
                  <span className="iblocks__t">
                    <span className="iblocks__place">{blockPlace(b)}</span>
                    <span className="iblocks__when">{blockWhen(b) || 'Every program level and study area, always'}</span>
                  </span>
                  <EditOnly>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Unblock ${blockText(b)}`}
                      onClick={() =>
                        drop(saved.blocked.some((x) => sameBlock(x, b)), `Students from ${b.city ?? b.state} can apply again.`, `Unblock ${blockPlace(b)}?`, () => setT((x) => ({ ...x, blocked: x.blocked.filter((y) => !sameBlock(y, b)) })), 'Unblock')
                      }
                    >
                      <Icon name="close" size={16} />
                    </button>
                  </EditOnly>
                </li>
              ))}
            </ul>
          )}
        </li>

        <li className="isteps__item">
          <h3 className="isteps__k">Recruitment partners that can’t see it</h3>
          <div className="ipicker">
            <div className="ipicker__pick">
              <MultiPick id="iut-rp" label="Recruitment partners" value={t.hiddenFrom.map(rpLabel)} options={rps.map((r) => rpLabel(r.id))} onChange={(names) => set({ hiddenFrom: rps.filter((r) => names.includes(rpLabel(r.id))).map((r) => r.id) })} empty="Select recruitment partners" search />
            </div>
            {t.hiddenFrom.length > 0 && (
              <div className="itags">
                {t.hiddenFrom.map((id) => (
                  <span key={id} className="itag itag--x">
                    {rpName(id)}
                    <EditOnly>
                      <button type="button" aria-label={`Let ${rpName(id)} see it again`} onClick={() => drop(saved.hiddenFrom.includes(id), `${rpName(id)} sees this university again.`, `Let ${rpName(id)} see it again?`, () => setT((x) => ({ ...x, hiddenFrom: x.hiddenFrom.filter((y) => y !== id) })), 'Let them see it')}>
                        <Icon name="close" size={14} />
                      </button>
                    </EditOnly>
                  </span>
                ))}
              </div>
            )}
          </div>
        </li>
      </ol>
      )}
      {dialog}

      {editing && (
        <div className="isave" role="region" aria-label="Editing territory rules">
          <p className="isave__t">{t.mode === 'only' && !t.countries.length ? 'Select the countries that can apply, then save.' : changed ? 'Not saved yet.' : 'Nothing changed yet.'}</p>
          <Button variant="secondary" size="sm" onClick={cancel}>
            Cancel
          </Button>
          <EditOnly>
            <Button
              size="sm"
              disabled={!changed || (t.mode === 'only' && !t.countries.length)}
              onClick={() => {
                upd((x) => ({ ...x, territory: t }), territoryChanges(saved, t, rpName));
                setEditing(false);
                say('Territory rules saved.');
              }}
            >
              Save
            </Button>
          </EditOnly>
        </div>
      )}
      <CountryPicker
        open={picking}
        title={t.mode === 'except' ? 'Countries to leave out' : 'Countries that can apply'}
        selected={t.countries}
        onCancel={() => setPicking(false)}
        onDone={(list) => {
          set({ countries: list, priority: t.mode === 'only' ? t.priority.filter((c) => list.includes(c)) : t.priority.filter((c) => !list.includes(c)) });
          setPicking(false);
        }}
      />
    </Section>
  );
}

/** What changed in the territory, for the Logs tab. */
function territoryChanges(a: T, b: T, rpName: (id: string) => string) {
  const out: string[] = [];
  const who = (t: T) => (t.mode === 'all' ? 'any country' : `${t.mode === 'only' ? 'only' : 'all but'} ${t.countries.join(', ') || 'none'}`);
  if (a.mode !== b.mode || a.countries.join() !== b.countries.join()) out.push(`Who can apply: ${who(a)} → ${who(b)}`);
  const diff = (k: string, x: string[], y: string[]) => {
    const add = y.filter((v) => !x.includes(v));
    const off = x.filter((v) => !y.includes(v));
    if (add.length) out.push(`${k}: added ${add.join(', ')}`);
    if (off.length) out.push(`${k}: removed ${off.join(', ')}`);
  };
  diff('Priority countries', a.priority, b.priority);
  diff('Blocked', a.blocked.map(blockText), b.blocked.map(blockText));
  diff('Hidden from', a.hiddenFrom.map(rpName), b.hiddenFrom.map(rpName));
  return out.join('; ') || 'Saved with no changes';
}
