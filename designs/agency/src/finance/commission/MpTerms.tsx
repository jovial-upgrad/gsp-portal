/**
 * Setup › Master partner terms (Jovial, 2 Dec): how GSP pays each master partner (MP) for its RPs' students. Model A,
 * "All through the MP": GSP pays only the MP, at its %; its RPs get no lines from GSP. Model B, "MP on top": the RP is paid
 * as its agreement says and the MP gets its own line at its %, on top (or taken from the RP's share). A flat % only (an
 * MP has no tiers), of what GSP earns from the university. Terms change from a day (no back-dating) and never end.
 * The RPs linked to an MP are RP Ops' link on the RP record (one MP per RP).
 */
import { useEffect, useMemo, useState } from 'react';
import { Checkbox, Field, SelectInput, TextInput } from '../../components/forms';
import { MoreMenu } from '../../components/MoreMenu';
import { NoMatch } from '../../institution/records/parts';
import { todayIso } from '../../institution/data/records';
import { CURRENCY } from '../../data/courses';
import { FormSheet } from './forms';
import { FormSec } from './editors';
import { mpOver, mpTermsOn, rpShareOn } from './engine';
import { MP_MODELS, dayText, pct, type MpModel, type MpTerms, type MpTermsBody } from './model';
import { VersionLead } from './layout';
import { numOf, numText } from './parts';
import { ctxMps, ctxOf, mpName, rpName, rpsOfMp, saveMpTerms, useComm } from './store';

/** `seed`: an earlier version's terms, opened to restore as a new version (2 Dec). */
export type MpForm = { mp: string | null; seed?: { body: MpTermsBody; n: number } } | null;

const modelWords: Record<MpModel, string> = {
  'All through the MP': 'GSP pays only the MP, at its %, on every enrolment of its RPs. The RPs get no lines from GSP; the MP settles with them.',
  'MP on top': 'Each RP is paid as its agreement says, and the MP gets its own line at its %.',
};

/** The tab: one row per master partner, its terms or none yet, its RPs and any RP whose share plus the MP's is over 100%. */
export function MpTermsTab({ q, setForm, onClear, onVersions }: { q: string; setForm: (f: MpForm) => void; onClear: () => void; onVersions?: (mp: string) => void }) {
  const s = useComm();
  const today = todayIso();
  const over = mpOver(s, ctxOf(today), today);
  const rows = ctxMps()
    .map((m) => ({ m, t: (s.mpTerms ?? []).find((x) => x.mp === m.id), rps: rpsOfMp(m.id) }))
    .filter((x) => !q.trim() || [x.m.name, x.m.code, ...x.rps.map((r) => r.name)].some((v) => (v ?? '').toLowerCase().includes(q.trim().toLowerCase())));
  return rows.length ? (
    <>
      {over.length > 0 && (
        <p className="cmp-warn" role="status">
          {`Over 100% of what GSP earns: ${over.map((o) => `${rpName(o.rp)} ${pct(o.rpShare)} + ${mpName(o.mp)} ${pct(o.mpShare)}`).join('; ')}. Lower one, or take the MP’s % from the RP’s share.`}
        </p>
      )}
      <div className="stab-wrap">
        <table className="itab">
          <thead>
            <tr>
              <th scope="col">Master partner</th>
              <th scope="col">How GSP pays</th>
              <th scope="col">MP %</th>
              <th scope="col">Its RPs</th>
              <th scope="col">From</th>
              <th scope="col">
                <span className="vh">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ m, t, rps }) => (
              <tr key={m.id}>
                <td>
                  <span className="iw-strong">{m.name}</span>
                  <span className="iw-sub num">{m.code}</span>
                </td>
                <td>
                  {t ? t.model : <span className="cmuted">No terms yet</span>}
                  {t?.model === 'MP on top' && <span className="iw-sub">{t.fromRp ? 'Taken from the RP’s share' : 'On top of the RP’s share'}</span>}
                </td>
                <td className="num">
                  {t ? pct(t.share) : '—'}
                  {t && t.addl != null && t.addl !== t.share && <span className="iw-sub">{`Additional commission ${pct(t.addl)}`}</span>}
                </td>
                <td>
                  {rps.length ? rps.map((r) => r.name).join(', ') : <span className="cmuted">None linked</span>}
                  {rps.some((r) => over.some((o) => o.rp === r.id)) && <span className="iw-sub cmp-warn__inline">Over 100% for {rps.filter((r) => over.some((o) => o.rp === r.id)).map((r) => r.name).join(', ')}</span>}
                </td>
                <td className="iw-nowrap">
                  {t ? dayText(t.from) : '—'}
                  {t && t.earlier.length > 0 && <span className="iw-sub">{`${t.earlier.length} earlier ${t.earlier.length === 1 ? 'version' : 'versions'}`}</span>}
                </td>
                <td className="iw-acts">
                  <MoreMenu id={`cset-mp-${m.id}`} label={`More for ${m.name}`} items={[t ? { id: 'edit', label: 'Change terms', icon: 'edit', onPick: () => setForm({ mp: m.id }) } : { id: 'add', label: 'Add terms', icon: 'plus', onPick: () => setForm({ mp: m.id }) }, ...(t && t.earlier.length && onVersions ? [{ id: 'versions', label: `Versions (${t.earlier.length + 1})`, icon: 'clock' as const, onPick: () => onVersions(m.id) }] : [])]} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  ) : (
    <NoMatch what="master partners" onClear={onClear} />
  );
}

type Draft = { mp: string; model: MpModel | ''; share: number | null; addl: number | null; fromRp: boolean; currency: string; gst: boolean; payDays: number | null; from: string };

/** Add or change an MP's terms. A change starts today or later (no back-dating); the earlier version stays for earlier enrolments. */
export function MpTermsForm({ form, me, onClose, onSaved, onVersions }: { form: MpForm; me: string; onClose: () => void; onSaved: (name: string) => void; onVersions?: () => void }) {
  const s = useComm();
  const today = todayIso();
  const was = form?.mp ? (s.mpTerms ?? []).find((x) => x.mp === form.mp) : undefined;
  const blank = (): Draft => ({ mp: form?.mp ?? '', model: '', share: null, addl: null, fromRp: false, currency: '', gst: false, payDays: null, from: today });
  const [v, setV] = useState<Draft>(blank);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!form) return;
    const b = form.seed?.body ?? was;
    setV(was && b ? { mp: was.mp, model: b.model, share: b.share, addl: b.addl, fromRp: b.fromRp, currency: b.currency, gst: b.gst, payDays: b.payDays, from: today } : blank());
    setTried(false);
  }, [form?.mp, form?.seed, !!form]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<Draft>) => setV((x) => ({ ...x, ...p }));
  const free = ctxMps().filter((m) => !(s.mpTerms ?? []).some((t) => t.mp === m.id) || m.id === v.mp);
  const currencies = [...new Set(Object.values(CURRENCY))].sort();
  const rps = v.mp ? rpsOfMp(v.mp) : [];
  // the RPs whose own share plus this MP's % would be over 100% (model B, on top)
  const overNow = useMemo(() => (v.model === 'MP on top' && !v.fromRp && v.share != null ? rps.map((r) => ({ r, sh: rpShareOn(s, r.id, v.from || today) })).filter((x) => x.sh != null && x.sh + (v.share ?? 0) > 100) : []), [v, rps, s, today]);
  const err = {
    mp: !v.mp ? 'Choose the master partner.' : null,
    model: !v.model ? 'Choose how GSP pays it.' : null,
    share: v.share === null || !(v.share > 0 && v.share <= 100) ? 'A number from 0 to 100.' : null,
    addl: v.addl !== null && !(v.addl >= 0 && v.addl <= 100) ? 'A number from 0 to 100, or empty for the MP’s %.' : null,
    payDays: v.payDays === null || !Number.isInteger(v.payDays) || v.payDays < 0 || v.payDays > 365 ? 'Whole days, 0 to 365.' : null,
    from: !v.from ? 'Choose the day.' : was && v.from < today ? 'From today or later: MP terms aren’t back-dated.' : was && v.from <= was.from ? `After the current terms’ start, ${dayText(was.from)}.` : null,
  };
  const show = (k: keyof typeof err) => (tried ? err[k] : null);
  const save = () => {
    setTried(true);
    if (Object.values(err).some(Boolean)) return;
    saveMpTerms({ mp: v.mp, model: v.model as MpModel, share: v.share!, addl: v.addl, fromRp: v.model === 'MP on top' && v.fromRp, currency: v.currency, gst: v.gst, payDays: v.payDays!, from: v.from }, me);
    onSaved(mpName(v.mp));
  };
  const now = was ? mpTermsOn(s, { mp: was.mp }, today) : undefined;
  return (
    <FormSheet open={!!form} title={was ? `Change ${mpName(was.mp)}’s terms` : 'Add master partner terms'} sub={form?.seed ? `Restoring version ${form.seed.n}’s terms as a new version. Check them, pick the date, and save.` : was ? `In force: ${now?.T.model ?? was.model}, ${pct(now?.T.share ?? was.share)}. Your changes make a new version from the date you pick.` : 'How GSP pays a master partner for its RPs’ students. A flat %, of what GSP earns from the university.'} onClose={onClose} onSave={save} saveLabel={was ? 'Save version' : 'Save'}>
      {was && (
        <div className="iform__wide">
          <VersionLead n={was.earlier.length + 2} since={`Version ${was.earlier.length + 1} applies from ${dayText(was.from)}. Students who started before your date keep it; lines already earned never move.`} onVersions={was.earlier.length && onVersions ? onVersions : undefined}>
            <Field id="cmp-from" label="Applies to students from" required error={show('from')} hint="Today or later.">
              <TextInput id="cmp-from" type="date" value={v.from} invalid={!!show('from')} onChange={(e) => set({ from: e.target.value })} />
            </Field>
          </VersionLead>
        </div>
      )}
      <FormSec title="Master partner" />
      <Field id="cmp-mp" label="Master partner" required error={show('mp')} className="iform__wide" hint={v.mp ? (rps.length ? `Its RPs (RP Ops’ link on the RP): ${rps.map((r) => r.name).join(', ')}.` : 'No RPs linked to it yet (RP Ops links them on the RP’s record).') : 'Master partners without terms yet.'}>
        <SelectInput id="cmp-mp" value={v.mp} placeholder="Choose the master partner" invalid={!!show('mp')} disabled={!!was} onChange={(e) => set({ mp: e.target.value })}>
          {free.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </SelectInput>
      </Field>
      <FormSec title="How GSP pays it" />
      <Field id="cmp-model" label="Model" required error={show('model')} className="iform__wide" hint={v.model ? modelWords[v.model] : undefined}>
        <SelectInput id="cmp-model" value={v.model} placeholder="Choose the model" invalid={!!show('model')} onChange={(e) => set({ model: e.target.value as MpModel })}>
          {MP_MODELS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field id="cmp-share" label="MP’s %" required error={show('share')} hint="Flat, of what GSP earns from the university (an MP has no tiers).">
        <TextInput id="cmp-share" inputMode="decimal" value={numText(v.share)} invalid={!!show('share')} onChange={(e) => set({ share: numOf(e.target.value) })} />
      </Field>
      <Field id="cmp-addl" label="Additional commission passed on (%)" optional error={show('addl')} hint="Of a university’s additional commission. Empty: the MP’s %.">
        <TextInput id="cmp-addl" inputMode="decimal" value={numText(v.addl)} invalid={!!show('addl')} placeholder={v.share != null ? String(v.share) : ''} onChange={(e) => set({ addl: numOf(e.target.value) })} />
      </Field>
      {v.model === 'MP on top' && (
        <div className="iform__wide">
          <Checkbox id="cmp-fromrp" checked={v.fromRp} onChange={(x) => set({ fromRp: x })} hint="Off: the MP’s % is paid on top of the RP’s share. On: the RP’s line is lower by the MP’s %.">
            Taken from the RP’s share
          </Checkbox>
        </div>
      )}
      {overNow.length > 0 && (
        <p className="cmp-warn iform__wide" role="status">
          {`Over 100% of what GSP earns: ${overNow.map((x) => `${x.r.name} ${pct(x.sh!)}`).join(', ')} + the MP’s ${pct(v.share ?? 0)}. You can still save; Finance gets a task to settle it.`}
        </p>
      )}
      <FormSec title="Paying it" />
      <Field id="cmp-cur" label="Payout currency" optional hint="Empty: each university’s currency.">
        <SelectInput id="cmp-cur" value={v.currency} placeholder="The university’s currency" allowEmpty onChange={(e) => set({ currency: e.target.value })}>
          {currencies.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field id="cmp-days" label="Pay within (days)" required error={show('payDays')} hint="Once its invoice is approved.">
        <TextInput id="cmp-days" inputMode="numeric" value={numText(v.payDays)} invalid={!!show('payDays')} onChange={(e) => set({ payDays: numOf(e.target.value) })} />
      </Field>
      <div className="iform__wide">
        <Checkbox id="cmp-gst" checked={v.gst} onChange={(x) => set({ gst: x })}>
          Registered for GST
        </Checkbox>
      </div>
      {!was && (
        <Field id="cmp-from" label="From" required error={show('from')} hint="Students who start from this day.">
          <TextInput id="cmp-from" type="date" value={v.from} invalid={!!show('from')} onChange={(e) => set({ from: e.target.value })} />
        </Field>
      )}
    </FormSheet>
  );
}

/** Whether an MP has terms (for counts). */
export const mpTermsCount = (s: { mpTerms?: MpTerms[] }) => (s.mpTerms ?? []).length;
