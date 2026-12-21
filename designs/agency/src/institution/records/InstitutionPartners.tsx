import { logCsvExport } from '../../admin/data/cfg';
import { useEffect, useState } from 'react';
import { EditOnly } from '../../proto/viewOnly';
import { Sheet } from '../../components/Sheet';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Field, SelectInput, TextInput } from '../../components/forms';
import { DESTINATIONS, FLAG, type Destination } from '../../data/courses';
import { PARTNER_STATUSES, PARTNER_TYPES, TEAM, agreementEndText, agreementOf, agreementState, contactName, dateText, endsText, inDays, stagesOf, stampBy, type InstitutionPartner, type PartnerStatus, type PartnerType, type Stage } from '../data/records';
import { Filter, NoMatch, PageHead, Pager, Tiles, downloadCsv, passes, usePaged, useRecord, type Tone } from './parts';
import { AgreementPill, PartnerPill, statusGroup } from './pills';
import { PartnerPage } from './PartnerPage';
import type { PageProps } from '../portal/model';

export const TILES: { key: Stage; label: string; sub: string; tone: Tone }[] = [
  { key: 'executed', label: 'Agreement executed', sub: 'Its universities can go live', tone: 'ok' },
  { key: 'before', label: 'Before agreement', sub: 'Prospect to agreement received', tone: 'gsp' },
  { key: 'ending', label: 'Ending in 60 days', sub: 'Renewal reminder sent', tone: 'you' },
  { key: 'ended', label: 'Agreement ended', sub: 'End date passed, not renewed', tone: 'bad' },
  { key: 'closed', label: 'Closed', sub: 'Didn’t go ahead, ended or merged', tone: 'grey' },
];

/**
 * Institution partners (29 Oct; 2nd round from the PM prototype's IP team): who GSP has an agreement with, or is
 * working towards one. Each is Direct or Third-party (29 Oct, 4th round: no Aggregator), has a relationship manager in
 * the team, and a status the team sets by hand. Universities join a partner from their own page, any number of them,
 * and each goes live on its own. 4 Nov: a Country filter, every filter picks several, and 20 a page.
 */
export function InstitutionPartners(props: PageProps & { appsByUni: Record<string, number> }) {
  const { db, set, focus, navKey, open, say, scrollTop, me } = props;
  const { cur, show, back } = useRecord(focus, navKey, scrollTop, open);
  const [q, setQ] = useState('');
  const [type, setType] = useState<string[]>([]);
  const [status, setStatus] = useState<string[]>([]);
  const [rm, setRm] = useState<string[]>([]);
  const [country, setCountry] = useState<string[]>([]);
  const [stage, setStage] = useState<Stage | ''>('');
  const [adding, setAdding] = useState(false);

  const ips = db.ips;
  const uniName = (id: string) => db.unis.find((u) => u.id === id)?.name ?? '';
  const unisOf = (p: InstitutionPartner) => db.unis.filter((u) => u.ip === p.id);
  const countries = [...new Set([...DESTINATIONS, ...ips.map((p) => p.country)])].filter((c) => ips.some((p) => p.country === c));
  const rows = ips.filter((p) => {
    const t = q.trim().toLowerCase();
    if (t && ![p.name, ...p.contacts.map(contactName), ...unisOf(p).map((u) => u.name)].some((x) => x.toLowerCase().includes(t))) return false;
    if (!passes(type, p.type) || !passes(status, p.status) || !passes(rm, p.rm) || !passes(country, p.country)) return false;
    if (stage && !stagesOf(p).includes(stage)) return false;
    return true;
  });
  const pg = usePaged(rows, [q, type, status, rm, country, stage]);
  const clear = () => {
    setQ('');
    setType([]);
    setStatus([]);
    setRm([]);
    setCountry([]);
    setStage('');
  };

  const shown = cur ? ips.find((p) => p.id === cur.id) : undefined;
  if (cur && shown)
    return <PartnerPage key={shown.id} p={shown} tab={cur.tab} backLabel={cur.back?.label ?? 'Institution partners'} onBack={back} {...props} />;

  return (
    <div className="ipage">
      <PageHead title="Institution partners" lead="Who GSP has an agreement with, or is working towards one. Each partner has one or more universities.">
        {/* Finance, 2 Dec: the list as it's filtered, with each agreement's dates and whether it's in force */}
        <Button
          variant="secondary"
          iconLeft={<Icon name="download" size={18} />}
          onClick={() => {
            // Jovial, 21 Dec: the list's own columns, as it's filtered (no Country or extra columns); a toast; Admin's Logs
            downloadCsv('institution-partners.csv', [
              ['Partner', 'Type', 'Universities', 'Relationship manager', 'Agreement starts', 'Agreement ends', 'Agreement', 'Status'],
              ...rows.map((p) => {
                const a = agreementOf(p);
                return [p.name, p.type, unisOf(p).length, p.rm, a?.start ?? '', a ? agreementEndText(a) : 'No agreement yet', agreementState(p), p.status];
              }),
            ]);
            const filters = [q.trim() && `Search: ${q.trim()}`, type.length && `Type: ${type.join(', ')}`, status.length && `Status: ${status.join(', ')}`, rm.length && `Relationship manager: ${rm.join(', ')}`, country.length && `Country: ${country.join(', ')}`, stage && `Tile: ${TILES.find((t) => t.key === stage)?.label ?? stage}`].filter(Boolean).join('; ');
            logCsvExport({ who: me, area: 'Institution partners', text: 'institution-partners.csv', records: rows.length, filters: filters || 'None' });
            say(`${rows.length} institution ${rows.length === 1 ? 'partner' : 'partners'} exported.`);
          }}
        >
          Export as CSV
        </Button>
        <EditOnly>
          <Button iconLeft={<Icon name="plus" size={18} />} onClick={() => setAdding(true)}>
            Add a partner
          </Button>
        </EditOnly>
      </PageHead>

      <Tiles label="Where each partner is" value={stage} onPick={setStage} items={TILES.map((t) => ({ ...t, n: ips.filter((p) => stagesOf(p).includes(t.key)).length }))} />

      <section className="card stable" aria-labelledby="iip-count">
        <div className="stools">
          <div className="stools__row">
            <label className="ssearch">
              <Icon name="search" size={18} />
              <span className="vh">Search institution partners</span>
              <input id="iip-q" type="search" placeholder="Partner, university or contact" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <Filter id="iip-type" label="Type" all="All types" value={type} options={PARTNER_TYPES} onChange={setType} />
            <Filter id="iip-status" label="Status" all="All statuses" value={status} options={PARTNER_STATUSES} onChange={setStatus} />
            <Filter id="iip-rm" label="Relationship manager" all="All managers" value={rm} options={TEAM} onChange={setRm} labels={(k) => (k === me ? `${k} (you)` : k)} />
            <Filter id="iip-country" label="Country" all="All countries" value={country} options={countries} onChange={setCountry} />
          </div>
          <p className="stools__count" id="iip-count" role="status">
            <span>
              <span className="num">{rows.length === ips.length ? ips.length : `${rows.length} of ${ips.length}`}</span> {ips.length === 1 ? 'partner' : 'partners'}
            </span>
          </p>
        </div>
        {rows.length === 0 ? (
          <NoMatch what="partners" onClear={clear} />
        ) : (
          <div className="stab-wrap">
            <table className="itab itab--ip">
              <thead>
                <tr>
                  <th scope="col">Partner</th>
                  <th scope="col">Type</th>
                  <th scope="col">Universities</th>
                  <th scope="col">Relationship manager</th>
                  <th scope="col">Agreement starts</th>
                  <th scope="col">Agreement ends</th>
                  <th scope="col">Agreement</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map((p) => {
                  const us = unisOf(p);
                  const a = agreementOf(p);
                  const st = stagesOf(p);
                  return (
                    <tr key={p.id} className="irow" onClick={() => show(p.id)}>
                      <td>
                        <button type="button" className="irow__open" onClick={(e) => (e.stopPropagation(), show(p.id))}>
                          {p.name}
                        </button>
                        <span className="irow__sub">
                          {FLAG[p.country as Destination] && <span aria-hidden="true">{FLAG[p.country as Destination]} </span>}
                          {p.country}
                        </span>
                      </td>
                      <td>{p.type}</td>
                      <td>
                        <span className="num">{us.length}</span>
                        {us.length === 1 && p.type !== 'Direct' && <span className="irow__sub">{uniName(us[0].id)}</span>}
                      </td>
                      <td>{p.rm === me ? `${p.rm} (you)` : p.rm}</td>
                      <td>{a?.start ? <span className="num">{dateText(a.start)}</span> : <span className="muted">—</span>}</td>
                      <td>
                        {a ? (
                          <>
                            <span className={a.perpetual ? undefined : 'num'}>{agreementEndText(a)}</span>
                            {(st.includes('ending') || st.includes('ended')) && <span className={`irow__sub ${st.includes('ended') ? 'is-bad' : 'is-warn'}`}>{endsText(a.end)}</span>}
                          </>
                        ) : (
                          <span className="muted">No agreement yet</span>
                        )}
                      </td>
                      <td>
                        <AgreementPill p={p} />
                      </td>
                      <td>
                        <PartnerPill p={p} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pager pg={pg} what="partners" />
      </section>

      <AddPartner
        open={adding}
        me={me}
        taken={(n) => ips.some((p) => p.name.toLowerCase() === n.trim().toLowerCase())}
        onCancel={() => setAdding(false)}
        onAdd={(p) => {
          set((d) => ({ ...d, ips: [p, ...d.ips] }));
          setAdding(false);
          clear();
          show(p.id);
          say(`${p.name} added.`);
        }}
      />
    </div>
  );
}

type Draft = { name: string; type: PartnerType | ''; status: PartnerStatus | ''; rm: string; country: Destination | ''; website: string };

/**
 * Adding a partner (29 Oct, 4th round): one form of who it is and where it stands, with its status picked here.
 * No agreement upload: its documents are added on its page, and nothing is read from them for you.
 */
function AddPartner({ open, me, taken, onCancel, onAdd }: { open: boolean; me: string; taken: (n: string) => boolean; onCancel: () => void; onAdd: (p: InstitutionPartner) => void }) {
  const blank: Draft = { name: '', type: '', status: '', rm: me, country: '', website: '' };
  const [v, setV] = useState<Draft>(blank);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!open) return;
    setV({ ...blank, rm: me });
    setTried(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<Draft>) => setV((x) => ({ ...x, ...p }));
  const err = {
    name: !v.name.trim() ? 'Enter the partner’s name.' : taken(v.name) ? 'That partner is already here.' : null,
    type: !v.type ? 'Select the type.' : null,
    status: !v.status ? 'Select where it stands.' : null,
    rm: !v.rm ? 'Select who looks after it.' : null,
    country: !v.country ? 'Select the country.' : null,
  };
  const show = (k: keyof typeof err) => (tried ? err[k] : null);
  const save = () => {
    setTried(true);
    if (Object.values(err).some(Boolean)) return;
    const name = v.name.trim();
    onAdd({ id: `ip-${Date.now().toString(36)}`, name, type: v.type as PartnerType, country: v.country, website: v.website.trim().replace(/^https?:\/\//, ''), rm: v.rm, status: v.status as PartnerStatus, docs: [], commission: null, contacts: [], added: inDays(0), created: stampBy(me), stamps: {} });
  };
  const groups = [...new Set(PARTNER_STATUSES.map(statusGroup))];

  return (
    <Sheet
      open={open}
      onClose={onCancel}
      center
      className="iform"
      title="Add an institution partner"
      sub="Its agreement and contacts are added on its page."
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
            <EditOnly>
              <Button onClick={save}>Save</Button>
            </EditOnly>
          </div>
        </div>
      }
    >
      <div className="iform__grid">
        <Field id="ip-name" label="Partner name" required error={show('name')} className="iform__wide">
          <TextInput id="ip-name" value={v.name} invalid={!!show('name')} onChange={(e) => set({ name: e.target.value })} placeholder="Like: Southbridge Pathways" />
        </Field>
        <Field id="ip-type" label="Type" required error={show('type')}>
          <SelectInput id="ip-type" value={v.type} placeholder="Select a type" invalid={!!show('type')} onChange={(e) => set({ type: e.target.value as PartnerType })}>
            {PARTNER_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field id="ip-status" label="Status" required error={show('status')}>
          <SelectInput id="ip-status" value={v.status} placeholder="Select a status" invalid={!!show('status')} onChange={(e) => set({ status: e.target.value as PartnerStatus })}>
            {groups.map((g) => (
              <optgroup key={g} label={g}>
                {PARTNER_STATUSES.filter((x) => statusGroup(x) === g).map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </optgroup>
            ))}
          </SelectInput>
        </Field>
        <Field id="ip-rm" label="Relationship manager" required error={show('rm')}>
          <SelectInput id="ip-rm" value={v.rm} invalid={!!show('rm')} onChange={(e) => set({ rm: e.target.value })}>
            {TEAM.map((k) => (
              <option key={k} value={k}>
                {k === me ? `${k} (you)` : k}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field id="ip-country" label="Country" required error={show('country')}>
          <SelectInput id="ip-country" value={v.country} placeholder="Select a country" invalid={!!show('country')} onChange={(e) => set({ country: e.target.value as Destination })}>
            {DESTINATIONS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field id="ip-web" label="Website" optional className="iform__wide">
          <TextInput id="ip-web" value={v.website} onChange={(e) => set({ website: e.target.value })} placeholder="Like: southbridgepathways.com.au" />
        </Field>
      </div>
    </Sheet>
  );
}
