import { useEffect, useState, type ReactNode } from 'react';
import { QUEUE_REFS } from '../work/data';
import { Sheet, SheetCancel } from '../../components/Sheet';
import { useDirty } from '../../components/useDirty';
import { Button } from '../../components/Button';
import { Checkbox, Field, SelectInput, TextInput } from '../../components/forms';
import { MultiPick } from '../../components/MultiPick';
import { SearchPick } from '../../institution/records/SearchPick';
import { ErrorText, Facts, useAsk } from '../../institution/records/parts';
import { sampleFx } from '../../admin/data/config';
/** The currencies a bonus can be in: Admin › Currency exchange's (18 Nov). */
const fxCodes = () => (sampleFx()[0]?.rows ?? []).map((r) => r.code);
import { todayIso } from '../../institution/data/records';
import { rpsBlockedByMp } from './mp';
import { BandsEditor, FilePick, bandsError, numOf, numText } from './parts';
import { COUNTRIES } from '../../data/partners';
import { SALES_REGIONS } from '../../institution/data/announcements';
import { VersionConfirm, VersionLead, sinceText, versionAskOk, versionAskTitle, type SaveKind } from './layout';
import { agreementWords, diffWords, nextVersion, versionsOf } from './words';
import { RuleCard, RuleList, COMM_LEVELS, FormSec, IntakePick, MilestonesEditor, milestoneBad } from './editors';
import { rpCanUse, acceptedOn, acceptedRps, saveRpView, ctxMps, ctxOf, mpName, rpName, ctxRps, ctxUnis, ipName, newAgreementId, newNoticeId, saveAgreement, saveNotice, saveRecord, saveSettings, useComm } from './store';
import {
  RP_VIEW_KINDS,
  RP_VIEW_PERIODS,
  type RpView,
  type RpViewKind,
  type RpViewPeriods,
  COMBINES,
  BENEFITS,
  COUNTED_PER,
  DESTINATIONS,
  SHARE_TYPES,
  YES_NO,
  dayText,
  type Agreement,
  type AgreementTerms,
  type Benefit,
  type Combine,
  type Settings,
  type FileRef,
  type Level,
  type Notice,
} from './model';

/** A Setup form: a centred sheet with Cancel and Save on the right. */
export function FormSheet({ open, title, sub, onClose, onSave, children, saveLabel = 'Save', dirty = false }: { open: boolean; title: string; sub?: ReactNode; onClose: () => void; onSave: () => void; children: ReactNode; saveLabel?: string; /** Unsaved changes: closing asks first (QA r3b N5). */ dirty?: boolean }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      dirty={dirty}
      center
      className="iform"
      title={title}
      sub={sub}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <SheetCancel />
            <Button onClick={onSave}>{saveLabel}</Button>
          </div>
        </div>
      }
    >
      <div className="iform__grid">{children}</div>
    </Sheet>
  );
}
/** January to December, as the locale names them (for an academic year's start). */
const MONTH_NAMES = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2000, i, 1)).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' }));
const pctBad = (n: number | null, required: boolean) => (n === null ? required : !(n > 0 && n <= 100));
const wholeIn = (n: number | null, lo: number, hi: number) => n !== null && Number.isInteger(n) && n >= lo && n <= hi;
/** A select's choices from a settings list. A plain function, not a component: SelectInput reads the option elements among its
 *  children to build its list, and can't see inside a component (9 Nov: `<Options>` left every such list empty). */
const options = (list: readonly string[]) =>
  list.map((x) => (
    <option key={x} value={x}>
      {x}
    </option>
  ));

/* ---------- Agreement ---------- */

type AgDraft = AgreementTerms & { id: string; name: string };
const blankAg = (): AgDraft => ({ id: '', name: '', shareType: 'Flat', share: null, bands: [], countedPer: 'Financial year', retro: false, addl: null, bonuses: [], payDays: 30, details: '', doc: null });

/** Add and Edit Agreement (the PRD's form): name and its document (required, 13 Nov), share or bands, how they're counted, what's passed on, pay within. */
export function AgreementForm({ open, edit, seed, me, onClose, onSaved, onVersions }: { open: boolean; edit: Agreement | null; /** An earlier version's terms, to restore as a new version (2 Dec). */ seed?: { body: AgreementTerms; n: number }; me: string; onClose: () => void; onSaved: (name: string) => void; onVersions?: () => void }) {
  const s = useComm();
  const [v, setV] = useState<AgDraft>(blankAg);
  const [tried, setTried] = useState(false);
  const [big, setBig] = useState(false);
  // Q41 (Jovial, 10 Nov): an edit has an Effective from date; enrolments whose intake starts before it keep the terms before
  const [from, setFrom] = useState(todayIso());
  const { ask, dialog } = useAsk();
  const lastFrom = edit ? [...edit.earlier].map((x) => x.until).sort().pop() ?? '' : '';
  const vs = edit ? versionsOf<AgreementTerms>(agTerms(edit), edit.earlier) : [];
  // QA r3 (B2): one rule for the day a version starts, in the four editors (words.ts)
  const nv = nextVersion({ latest: lastFrom, count: vs.length, today: todayIso(), backdate: true });
  useEffect(() => {
    if (!open) return;
    // QA r3 (B1): Restore copies the whole version; the name and status are the agreement's, not a version's
    setV(edit ? (seed ? { ...blankAg(), id: edit.id, name: edit.name, ...seed.body, doc: seed.body.doc ?? edit.doc } : { ...blankAg(), ...edit }) : blankAg());
    setTried(false);
    setBig(false);
    setFrom(edit ? nv.initial : todayIso());
  }, [open, edit, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<AgDraft>) => setV((x) => ({ ...x, ...p }));
  const flat = v.shareType === 'Flat';
  const err = {
    claim: v.claimMonths != null && !wholeIn(v.claimMonths, 1, 120) ? 'A whole number of months, 1 to 120.' : null,
    name: !v.name.trim() ? 'Name the agreement.' : s.agreements.some((a) => a.id !== v.id && a.name.trim().toLowerCase() === v.name.trim().toLowerCase()) ? 'There’s already an agreement with this name.' : null,
    share: flat && pctBad(v.share, true) ? 'A number from 0 to 100.' : null,
    bands: !flat ? bandsError(v.bands) : null,
    payDays: !wholeIn(v.payDays, 1, 90) ? 'A whole number from 1 to 90.' : null,
    doc: big ? `The file is over ${s.settings.maxFileMb} MB.` : !v.doc ? 'Upload the agreement.' : null,
    from: edit ? nv.error(from) : null,
  };
  const show = (k: keyof typeof err) => (tried ? err[k] : null);
  const n = edit ? nv.number(from) : 1;
  const dirty = useDirty(open, { v, from });
  const save = () => {
    setTried(true);
    if (Object.values(err).some(Boolean)) return;
    const name = v.name.trim();
    const next: Omit<Agreement, 'created' | 'updated' | 'earlier'> = { ...v, addl: null, bonuses: [], name, id: v.id || newAgreementId(), share: flat ? v.share : null, bands: flat ? [] : v.bands, retro: flat ? false : v.retro, retroTop: flat ? false : v.retroTop, status: edit?.status ?? 'Active' };
    let withdraw = false;
    const commit = () => {
      saveAgreement(next, me, from, withdraw);
      onSaved(name);
    };
    if (!edit) return commit();
    // QA r3 (S10): what changes, before it saves, as University terms
    const changes = diffWords(agreementWords(agTerms(edit)), agreementWords(agTerms(next)));
    const renamed = name !== edit.name;
    if (!changes.length && !renamed && v.doc === edit.doc) return onClose();
    const kind: SaveKind = !nv.replaces(from) ? 'new' : vs.length > 1 && !diffWords(agreementWords(vs[vs.length - 2].body), agreementWords(agTerms(next))).length ? 'withdrawn' : 'replaced';
    withdraw = kind === 'withdrawn';
    const users = s.records.filter((r) => r.agreement === edit.id).length;
    ask(
      versionAskTitle(kind, n, from),
      versionAskOk(kind),
      <VersionConfirm
        kind={kind}
        n={n}
        changes={[...(renamed ? [{ label: 'Name', was: edit.name, now: name }] : []), ...changes]}
        effect={<p>{`${users === 1 ? '1 RP is' : `${users} RPs are`} on it. Their enrolments with an intake from ${dayText(from)} use ${kind === 'withdrawn' ? `version ${n - 1}` : 'these terms'}; earlier intakes keep version ${kind === 'new' ? vs.length : vs.length - 1}. Lines already invoiced never change.`}</p>}
      />,
      commit,
    );
  };
  return (
    <>
    <FormSheet open={open} title={edit ? `Edit ${edit.name}` : 'Add agreement'} sub={seed ? `Restoring version ${seed.n}’s terms as a new version. Check them, pick the date, and save.` : edit ? 'Your changes make a new version from the date you pick.' : undefined} onClose={onClose} onSave={save} saveLabel={edit ? 'Save version' : 'Save'} dirty={dirty}>
      {edit && (
        <div className="iform__wide">
          <VersionLead n={n} replaces={nv.replaces(from)} since={sinceText(vs.length, lastFrom || null, nv.replaces(from), 'Intakes')} onVersions={edit.earlier.length ? onVersions : undefined}>
            <Field id="cag-from" label="Applies to intakes from" required error={show('from')} hint={nv.hint(from)}>
              <TextInput id="cag-from" type="date" value={from} invalid={!!show('from')} onChange={(e) => setFrom(e.target.value)} />
            </Field>
          </VersionLead>
        </div>
      )}
      <FormSec title="The agreement" />
      <Field id="cag-name" label="Name" required error={show('name')} className="iform__wide">
        <TextInput id="cag-name" maxLength={80} value={v.name} invalid={!!show('name')} placeholder="Like: Standard agreement 2026" onChange={(e) => set({ name: e.target.value })} />
      </Field>
      {/* Jovial, 13 Nov: the agreement document is required, and there are no free-text details */}
      <Field id="cag-doc" label="Agreement document" required error={show('doc')} hint={`PDF, up to ${s.settings.maxFileMb} MB. Shown to preview on the RP’s Commission tab.`} className="iform__wide">
        <FilePick id="cag-doc" value={v.doc} accept=".pdf,application/pdf" maxMb={s.settings.maxFileMb} invalid={!!show('doc')} onTooBig={setBig} onChange={(doc) => set({ doc })} />
      </Field>
      <FormSec title="The RP’s share" note="A share of GSP’s base commission on each student: flat, or by how many students the RP enrols." />
      <Field id="cag-type" label="Share type" required>
        <SelectInput id="cag-type" value={v.shareType} onChange={(e) => set({ shareType: e.target.value as AgDraft['shareType'] })}>
          {options(SHARE_TYPES)}
        </SelectInput>
      </Field>
      {flat && (
        <Field id="cag-share" label="Share of GSP’s commission (%)" required error={show('share')}>
          <TextInput id="cag-share" inputMode="decimal" value={numText(v.share)} invalid={!!show('share')} onChange={(e) => set({ share: numOf(e.target.value) })} />
        </Field>
      )}
      {/* Jovial, 18 Nov: a flat share counts nothing, so no Retrospective; Counted per only for a bonus at an enrolment number */}
      {!flat && (
        <Field id="cag-counted" label="Counted per" required hint={v.countedPer === 'Financial year' ? `GSP’s financial year: 1 ${MONTH_NAMES[s.settings.fyStart - 1]} to the end of ${MONTH_NAMES[(s.settings.fyStart + 10) % 12]}.` : undefined}>
          <SelectInput id="cag-counted" value={v.countedPer} onChange={(e) => set({ countedPer: e.target.value as AgDraft['countedPer'] })}>
            {options(COUNTED_PER)}
          </SelectInput>
        </Field>
      )}
      {v.countedPer === 'Academic year' && (
        <Field id="cag-ystart" label="Academic year starts in" required>
          <SelectInput id="cag-ystart" value={String(v.yearStart ?? 1)} onChange={(e) => set({ yearStart: Number(e.target.value) })}>
            {MONTH_NAMES.map((m, i) => (
              <option key={m} value={String(i + 1)}>
                {m}
              </option>
            ))}
          </SelectInput>
        </Field>
      )}
      {!flat && (
        <Field id="cag-bands" label="Bands" required error={show('bands')} className="iform__wide" hint="Enrolments from and to; the last band’s To can be empty (and above).">
          <BandsEditor id="cag-bands" bands={v.bands} invalid={!!show('bands')} onChange={(bands) => set({ bands })} />
        </Field>
      )}
      {!flat && (
        <Field id="cag-retro" label="Retrospective" optional hint="Yes: reaching a higher band raises the share of every earlier enrolment in the same period.">
          <SelectInput id="cag-retro" value={v.retro ? 'Yes' : 'No'} onChange={(e) => set({ retro: e.target.value === 'Yes' })}>
            {options(YES_NO)}
          </SelectInput>
        </Field>
      )}
      {v.retro && !flat && (
        <Field id="cag-retrotop" label="Only once the top band is reached" optional hint="Yes: earlier enrolments are raised only when the last band is reached.">
          <SelectInput id="cag-retrotop" value={v.retroTop ? 'Yes' : 'No'} onChange={(e) => set({ retroTop: e.target.value === 'Yes' })}>
            {options(YES_NO)}
          </SelectInput>
        </Field>
      )}
      <FormSec title="Payment" />
      <Field id="cag-pay" label="Pay within (days)" required error={show('payDays')} hint="Days after GSP receives the RP’s accepted invoice.">
        <TextInput id="cag-pay" inputMode="numeric" value={numText(v.payDays)} invalid={!!show('payDays')} onChange={(e) => set({ payDays: numOf(e.target.value) ?? NaN })} />
      </Field>
      <Field id="cag-claim" label="The RP can claim for (months)" optional error={show('claim')} hint={`After the study period ends. Empty: Settings’ ${s.settings.rpClaimMonths} months. Past it the line stays and Finance adjusts the books; the RP isn’t told.`}>
        <TextInput id="cag-claim" inputMode="numeric" value={numText(v.claimMonths ?? null)} invalid={!!show('claim')} onChange={(e) => set({ claimMonths: numOf(e.target.value) })} />
      </Field>
      {/* 1 Dec (Finance): no additional commission or bonus on an agreement; notices cover both */}
    </FormSheet>
    {dialog}
    </>
  );
}
/** An agreement's terms as one version (no id, name, status or stamps). */
const agTerms = (a: Omit<Agreement, 'created' | 'updated' | 'earlier'> | Agreement): AgreementTerms => {
  const { id: _i, name: _n, status: _s, ...rest } = a as Agreement;
  const { created: _c, updated: _u, earlier: _e, ...body } = rest;
  return body;
};

/* ---------- RP record ---------- */

/**
 * Add and Edit RP record: the RP (only RPs with an accepted agreement and no record), its agreement (active ones),
 * From, an own flat share and a share after year 1; its business details, read only. Moving it to
 * another agreement asks first.
 */
export function RecordForm({ open, rp: editRp, preset, me, onClose, onSaved, onAgreements }: { open: boolean; rp: string | null; preset?: string; me: string; onClose: () => void; onSaved: (rp: string) => void; onAgreements: () => void }) {
  const s = useComm();
  const was = editRp ? s.records.find((r) => r.rp === editRp) : undefined;
  const [rp, setRp] = useState('');
  const [agreement, setAgreement] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  // R158 (Lav, 18 Nov): GST registered (ABN), for an RP registered in Australia
  const [gst, setGst] = useState(false);
  const [abn, setAbn] = useState('');
  const [tried, setTried] = useState(false);
  const { ask, dialog } = useAsk();
  const dirty = useDirty(open, { rp, agreement, from, to, gst, abn });
  useEffect(() => {
    if (!open) return;
    setGst(!!was?.abn);
    setAbn(was?.abn ?? '');
    const r = was?.rp ?? preset ?? '';
    setRp(r);
    setAgreement(was?.agreement ?? '');
    setFrom(was?.from ?? (r ? acceptedOn(r) : ''));
    setTo(was?.to ?? '');
    setTried(false);
  }, [open, editRp, preset]); // eslint-disable-line react-hooks/exhaustive-deps
  const pool = acceptedRps().filter((r) => !s.records.some((x) => x.rp === r.id));
  const info = ctxRps().find((r) => r.id === rp);
  const active = s.agreements.filter((a) => a.status === 'Active' || a.id === was?.agreement);
  const err = { rp: !rp ? 'Choose the RP.' : null, agreement: !agreement ? 'Choose the agreement.' : null, from: !from ? 'Choose the date.' : null, to: to && from && to < from ? 'On or after the From date.' : null, abn: gst && !/^\d{11}$/.test(abn.replace(/\s/g, '')) ? 'Enter the ABN: 11 digits.' : null };
  const show = (k: keyof typeof err) => (tried ? err[k] : null);
  const name = info?.name ?? '';
  // the countries GST applies in come from Settings' GST by destination (Australia)
  const gstCountry = !!info && info.country in s.settings.gst;
  const commit = () => {
    saveRecord({ rp, agreement, from, to: to || undefined, abn: gstCountry && gst ? abn.replace(/\s/g, '') : undefined }, me);
    onSaved(rp);
  };
  const save = () => {
    setTried(true);
    if (Object.values(err).some(Boolean)) return;
    if (was && (was.agreement !== agreement || was.from !== from)) {
      const ag = s.agreements.find((a) => a.id === agreement)!;
      ask(`Move ${name} to ${ag.name} from ${dayText(from)}?`, 'Move', <p>Items made from then use the new agreement; earlier ones keep theirs.</p>, commit);
    } else commit();
  };
  return (
    <>
      <FormSheet open={open} title={was ? `Edit ${name}’s record` : 'Add RP record'} onClose={onClose} onSave={save} dirty={dirty}>
        <FormSec title="The RP and its agreement" />
        <Field id="crec-rp" label="RP" required error={show('rp')} className="iform__wide">
          {was ? (
            <p className="cline">
              {name} <span className="cmuted">({info?.code})</span>
            </p>
          ) : (
            <SearchPick
              id="crec-rp"
              label="RPs with an accepted agreement and no record yet"
              placeholder="Search by name or RP ID"
              value={rp}
              invalid={!!show('rp')}
              options={pool.map((r) => ({ value: r.id, label: r.name, note: r.code }))}
              onChange={(id) => {
                setRp(id);
                setFrom(acceptedOn(id));
              }}
            />
          )}
        </Field>
        <Field
          id="crec-ag"
          label="Agreement"
          required
          error={show('agreement')}
          hint={
            <>
              Not in the list?{' '}
              <button type="button" className="btn btn--link" onClick={onAgreements}>
                Add it in Agreements first.
              </button>
            </>
          }
        >
          <SelectInput id="crec-ag" value={agreement} placeholder="Choose the agreement" invalid={!!show('agreement')} onChange={(e) => setAgreement(e.target.value)}>
            {active.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field id="crec-from" label="From" required error={show('from')} hint="The RP’s accepted agreement’s effective date, to start with.">
          <TextInput id="crec-from" type="date" value={from} invalid={!!show('from')} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field id="crec-to" label="To" optional error={show('to')} hint="The last day this agreement applies. Empty: until it’s changed.">
          <TextInput id="crec-to" type="date" value={to} invalid={!!show('to')} onChange={(e) => setTo(e.target.value)} />
        </Field>
        {gstCountry && (
          <>
            <Field id="crec-gst" label="GST" optional className="iform__wide" hint={`Ticked: GSP’s filled-in invoice adds ${s.settings.rpGst ?? 0}% GST and shows the ABN; an invoice without the ABN is sent back.`}>
              <Checkbox id="crec-gst" checked={gst} onChange={setGst}>
                GST registered (ABN)
              </Checkbox>
            </Field>
            {gst && (
              <Field id="crec-abn" label="ABN" required error={show('abn')}>
                <TextInput id="crec-abn" inputMode="numeric" value={abn} invalid={!!show('abn')} onChange={(e) => setAbn(e.target.value)} />
              </Field>
            )}
          </>
        )}
        {info && (
          <div className="cform__ro">
            <Facts
              items={[
                ['Business name', info.name],
                ['RP ID', <span key="c" className="num">{info.code}</span>],
                ['Sales region', info.region],
              ]}
            />
          </div>
        )}
      </FormSheet>
      {dialog}
    </>
  );
}

/* ---------- what the RP sees ---------- */

/** What an RP is shown (Jovial, 11 Nov): the kinds of line; and (R112, 13 Nov) before its invoice is asked for, its first payment as an estimate, or nothing. A line it can't see stays GSP's. */
export function RpViewFields({ idp, v, set, hint }: { idp: string; v: RpView; set: (v: RpView) => void; hint: string }) {
  return (
    <>
      <Field id={`${idp}-sees`} label="What the RP sees" optional className="iform__wide" hint={`${hint} A line the RP can’t see is never shown to it, and asking for its invoice sends it nothing.`}>
        <MultiPick id={`${idp}-sees`} label="What the RP sees" value={v.kinds} options={[...RP_VIEW_KINDS]} onChange={(x) => set({ ...v, kinds: RP_VIEW_KINDS.filter((k) => x.includes(k)) as RpViewKind[] })} empty="Nothing" />
      </Field>
      <Field id={`${idp}-periods`} label="Before its invoice is asked for" required hint="Once Finance asks for an invoice, the RP sees those lines.">
        <SelectInput id={`${idp}-periods`} value={v.periods} onChange={(e) => set({ ...v, periods: e.target.value as RpViewPeriods })}>
          {RP_VIEW_PERIODS.map((p) => (
            <option key={p} value={p}>
              {p === 'Nothing' ? 'Nothing' : p === 'First year' ? 'Its first year, as an estimate (year 1’s course commission, every study period)' : 'Its first payment, as an estimate (study period 1’s course commission)'}
            </option>
          ))}
        </SelectInput>
      </Field>
    </>
  );
}

/** Finance or RP Ops changes what one RP sees, from the RP's Commission tab. */
export function RpViewForm({ open, rp, me, onClose, onSaved }: { open: boolean; rp: { id: string; name: string }; me: string; onClose: () => void; onSaved: () => void }) {
  const s = useComm();
  const rec = s.records.find((r) => r.rp === rp.id);
  const [v, setV] = useState<RpView>(rec?.view ?? s.settings.rpView);
  useEffect(() => {
    if (open) setV(rec?.view ?? s.settings.rpView);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = useDirty(open, v);
  return (
    <FormSheet
      open={open}
      dirty={dirty}
      title={`What ${rp.name} sees`}
      sub="Of its commission, on Earnings and its applications"
      onClose={onClose}
      onSave={() => {
        saveRpView(rp.id, v, me);
        onSaved();
      }}
    >
      <RpViewFields idp="cview" v={v} set={setV} hint="GSP sees every line." />
    </FormSheet>
  );
}

/* ---------- RP IDs: picked, or pasted ---------- */

/** RPs with a commission record, picked by name or RP ID, or pasted as IDs (one a line, or comma separated). */
export function RpPicker({ id, value, onChange }: { id: string; value: string[]; onChange: (ids: string[]) => void }) {
  const s = useComm();
  // QA r3b (N8): RPs with a commission record whose status can earn
  const pool = ctxRps().filter((r) => s.records.some((x) => x.rp === r.id) && rpCanUse(r.id));
  const label = (r: { name: string; code: string }) => `${r.name} (${r.code})`;
  const [paste, setPaste] = useState('');
  const [missing, setMissing] = useState<string[]>([]);
  const add = () => {
    const codes = paste.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
    const found = codes.map((c) => pool.find((r) => r.code.toLowerCase() === c.toLowerCase())).filter((r): r is (typeof pool)[number] => !!r);
    setMissing(codes.filter((c) => !pool.some((r) => r.code.toLowerCase() === c.toLowerCase())));
    onChange([...new Set([...value, ...found.map((r) => r.id)])]);
    setPaste('');
  };
  return (
    <div className="cform__list">
      <MultiPick id={id} label="RPs" value={value.map((v) => label(pool.find((r) => r.id === v) ?? { name: v, code: '' }))} options={pool.map(label)} onChange={(l) => onChange(l.map((x) => pool.find((r) => label(r) === x)?.id ?? x))} empty="No RPs yet" search />
      <div className="cform__row" style={{ gridTemplateColumns: '1fr auto' }}>
        <TextInput id={`${id}-paste`} aria-label="Paste RP IDs" placeholder="Or paste RP IDs, like AG-1003, AG-1007" value={paste} onChange={(e) => setPaste(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} />
        <Button variant="secondary" size="sm" onClick={add} disabled={!paste.trim()}>
          Add
        </Button>
      </div>
      {missing.length > 0 && <ErrorText id={`${id}-missing`}>Not found: {missing.join(', ')}</ErrorText>}
    </div>
  );
}

/* ---------- Notice ---------- */

type NtDraft = Omit<Notice, 'created' | 'updated' | 'doc' | 'benefit'> & { doc: FileRef | null; benefit: Benefit | '' };
const blankNt = (): NtDraft => ({ id: '', name: '', doc: null, starts: '', ends: '', intakes: [], dests: [], unis: [], levels: [], benefit: '', amount: null, share: null, bands: [], retro: false, combine: COMBINES[0], milestones: [], tuitionPct: null, tuitionByUni: [], rps: [], mps: [], regions: [], removed: [] });
/** Which fields a benefit uses. */
const USES: Record<Benefit, { amount?: boolean; share?: boolean; bands?: boolean; milestones?: boolean; tuition?: boolean; combine?: boolean }> = {
  'Bonus per enrolment': { amount: true },
  Share: { share: true, combine: true },
  'Tiered share': { bands: true, combine: true },
  'Share plus amount per enrolment': { share: true, amount: true, combine: true },
  Milestone: { milestones: true },
  '% of tuition': { tuition: true, combine: true },
};

/** Add and Edit Notice: name, document and its type, dates and intakes, what it applies to, its benefit and how it combines, and who may use it. */
export function NoticeForm({ open, edit, me, onClose, onSaved }: { open: boolean; edit: Notice | null; me: string; onClose: () => void; onSaved: (name: string) => void }) {
  const s = useComm();
  const [v, setV] = useState<NtDraft>(blankNt);
  const dirty = useDirty(open, v);
  const [tried, setTried] = useState(false);
  const [big, setBig] = useState(false);
  useEffect(() => {
    if (!open) return;
    const d = edit ? { ...blankNt(), ...edit } : blankNt();
    setV(d);
    setTried(false);
    setBig(false);
  }, [open, edit]);
  const set = (p: Partial<NtDraft>) => setV((x) => ({ ...x, ...p }));
  const unis = ctxUnis();
  const use = v.benefit ? USES[v.benefit] : {};
  const blocked = rpsBlockedByMp(s, ctxOf(), v.rps);
  // Jovial, 30 Nov: a % of tuition per chosen university; the notice's own % covers every university without one
  const uniRates = (v.tuitionByUni ?? []).filter((r) => v.unis.includes(r.uni));
  const rateOf = (id: string) => uniRates.find((r) => r.uni === id)?.pct ?? null;
  const allOwn = v.unis.length > 0 && v.unis.every((id) => rateOf(id) !== null);
  const setRate = (id: string, n: number | null) => set({ tuitionByUni: [...(v.tuitionByUni ?? []).filter((r) => r.uni !== id), ...(n === null ? [] : [{ uni: id, pct: n }])] });
  const err = {
    name: !v.name.trim() ? 'Name the notice.' : s.notices.some((n) => n.id !== v.id && n.name.trim().toLowerCase() === v.name.trim().toLowerCase()) ? 'There’s already a notice with this name.' : null,
    doc: big ? `The file is over ${s.settings.maxFileMb} MB.` : !v.doc ? 'Upload the notice.' : null,
    dates: !v.starts || !v.ends ? 'Choose the dates.' : v.ends <= v.starts ? 'It has to end after it starts.' : null,
    benefit: !v.benefit ? 'Choose the benefit.' : null,
    amount: use.amount && !(v.amount !== null && v.amount > 0) ? 'Enter the amount.' : null,
    share: use.share && pctBad(v.share, true) ? 'A number from 0 to 100.' : null,
    bands: use.bands ? bandsError(v.bands) : null,
    milestones: use.milestones ? (!(v.milestones ?? []).length ? 'Add at least one milestone.' : (v.milestones ?? []).map(milestoneBad).find(Boolean) ?? null) : null,
    tuition: use.tuition && !allOwn && pctBad(v.tuitionPct ?? null, true) ? (uniRates.length ? 'A number from 0 to 100, for the universities without their own %.' : 'A number from 0 to 100.') : null,
    tuitionUni: use.tuition && uniRates.some((r) => pctBad(r.pct, true)) ? 'Each university’s % is a number from 0 to 100.' : null,
    // Jovial, 2 Dec: a notice can be issued to master partners; never to an RP whose MP takes all its commission
    who: !v.rps.length && !(v.regions ?? []).length && !(v.mps ?? []).length ? 'Choose the sales regions, RPs or master partners it’s for.' : blocked.length ? `${blocked.map((b) => `${rpName(b.rp)} is paid through ${mpName(b.mp)}`).join('; ')}: issue the notice to the master partner instead.` : null,
  };
  const show = (k: keyof typeof err) => (tried ? err[k] : null);
  const save = () => {
    setTried(true);
    if (Object.values(err).some(Boolean)) return;
    const name = v.name.trim();
    const b = v.benefit as Benefit;
    const u = USES[b];
    saveNotice(
      {
        ...v,
        name,
        id: v.id || newNoticeId(),
        doc: v.doc!,
        benefit: b,
        intakes: v.intakes ?? [],
        amount: u.amount ? v.amount : null,
        share: u.share ? v.share : null,
        bands: u.bands ? v.bands : [],
        milestones: u.milestones ? [...(v.milestones ?? [])].sort((a, b) => a.count - b.count) : [],
        tuitionPct: u.tuition && !allOwn ? v.tuitionPct : null,
        tuitionByUni: u.tuition ? [...uniRates].sort((a, b) => v.unis.indexOf(a.uni) - v.unis.indexOf(b.uni)) : [],
        combine: u.combine ? v.combine : undefined,
        retro: u.bands ? v.retro : false,
      },
      me,
    );
    onSaved(name);
  };
  const uniLabel = (id: string) => unis.find((u) => u.id === id)?.name ?? id;
  // the partners the universities belong to; a partner counts as picked when all its universities are in
  const ipOpts = [...new Set(unis.map((u) => u.ip).filter((x): x is string => !!x))].map((id) => ({ id, name: ipName(id), unis: unis.filter((u) => u.ip === id).map((u) => u.id) })).sort((a, b) => a.name.localeCompare(b.name));
  const ipsAll = ipOpts.filter((x) => x.unis.every((u) => v.unis.includes(u))).map((x) => x.name);
  const pickIps = (names: string[]) => {
    const added = ipOpts.filter((x) => names.includes(x.name) && !ipsAll.includes(x.name)).flatMap((x) => x.unis);
    const gone = ipOpts.filter((x) => !names.includes(x.name) && ipsAll.includes(x.name)).flatMap((x) => x.unis);
    set({ unis: [...new Set([...v.unis.filter((u) => !gone.includes(u)), ...added])] });
  };
  return (
    <FormSheet open={open} title={edit ? `Edit ${edit.name}` : 'Add notice'} sub="An offer to RPs for a time, on top of or instead of their agreement." onClose={onClose} onSave={save} dirty={dirty}>
      <FormSec title="The notice" />
      <Field id="cnt-name" label="Name" required error={show('name')} className="iform__wide">
        <TextInput id="cnt-name" maxLength={80} value={v.name} invalid={!!show('name')} placeholder="Like: UK Promotion 2026" onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <Field id="cnt-doc" label="Notice document" required error={show('doc')} className="iform__wide" hint={`PDF, up to ${s.settings.maxFileMb} MB. Shown to each listed RP.`}>
        <FilePick id="cnt-doc" value={v.doc} accept=".pdf,application/pdf" maxMb={s.settings.maxFileMb} invalid={!!show('doc')} onTooBig={setBig} onChange={(doc) => set({ doc })} />
      </Field>
      {/* Jovial, 2 Dec: the dates are when the application was created; Intake months (below) is when the student starts */}
      <Field id="cnt-starts" label="Applications created from" required error={show('dates')} hint="The day each application was created. When students start is Intake months, below.">
        <TextInput id="cnt-starts" type="date" value={v.starts} invalid={!!show('dates')} onChange={(e) => set({ starts: e.target.value })} />
      </Field>
      <Field id="cnt-ends" label="Applications created until" required>
        <TextInput id="cnt-ends" type="date" value={v.ends} invalid={!!show('dates')} onChange={(e) => set({ ends: e.target.value })} />
      </Field>

      {/* Jovial, 2 Dec: sales regions and specific RPs, either or both (replaces 13 Nov's RPs only) */}
      <FormSec title="Who it’s for" note="Every RP in the sales regions, plus the RPs you list." />
      <Field id="cnt-regions" label="Sales regions" optional error={show('who')} className="iform__wide" hint="Every RP in these regions, now and any that join while it runs.">
        <MultiPick id="cnt-regions" label="Sales regions" value={v.regions ?? []} options={[...SALES_REGIONS]} onChange={(regions) => set({ regions })} empty="No region" search />
      </Field>
      <Field id="cnt-rps" label="RPs" optional className="iform__wide" hint="RPs with a commission record. An RP taken off keeps the notice for its enrolments before today.">
        <RpPicker id="cnt-rps" value={v.rps} onChange={(rps) => set({ rps })} />
      </Field>
      <Field id="cnt-mps" label="Master partners" optional className="iform__wide" hint="It raises only the MP’s own lines, on its RPs’ students. A milestone counts the enrolments of all its RPs.">
        <MultiPick id="cnt-mps" label="Master partners" value={(v.mps ?? []).map(mpName)} options={ctxMps().map((m) => m.name)} onChange={(x) => set({ mps: x.map((n) => ctxMps().find((m) => m.name === n)?.id ?? n) })} empty="None" />
      </Field>

      <FormSec title="Which enrolments" note="Leave a field empty for every one." />
      <Field id="cnt-dests" label="Destinations" optional>
        <MultiPick id="cnt-dests" label="Destinations" value={v.dests} options={[...DESTINATIONS]} onChange={(x) => set({ dests: x as NtDraft['dests'] })} empty="Every destination" />
      </Field>
      <Field id="cnt-levels" label="Program levels" optional>
        <MultiPick id="cnt-levels" label="Program levels" value={v.levels} options={[...COMM_LEVELS]} onChange={(x) => set({ levels: x as Level[] })} empty="Every program level" />
      </Field>
      {/* Jovial, 2 Dec: one notice across many partners: picking a partner adds every one of its universities */}
      <Field id="cnt-ips" label="Institution partners" optional hint="Adds every university of the partners you pick to Universities; take one off to remove them.">
        <MultiPick id="cnt-ips" label="Institution partners" value={ipsAll} options={ipOpts.map((x) => x.name)} onChange={pickIps} empty="None picked" search />
      </Field>
      <Field id="cnt-unis" label="Universities" optional>
        <MultiPick id="cnt-unis" label="Universities" value={v.unis.map(uniLabel)} options={unis.map((u) => u.name)} onChange={(x) => set({ unis: x.map((n) => unis.find((u) => u.name === n)?.id ?? n) })} empty="Every university" search />
      </Field>
      <Field id="cnt-intakes" label="Intake months" optional>
        <IntakePick id="cnt-intakes" label="Intake months" value={v.intakes ?? []} onChange={(intakes) => set({ intakes })} today={todayIso()} />
      </Field>

      <FormSec title="What the RP gets" />
      <Field id="cnt-benefit" label="Benefit" required error={show('benefit')}>
        <SelectInput id="cnt-benefit" value={v.benefit} placeholder="Choose the benefit" invalid={!!show('benefit')} onChange={(e) => set({ benefit: e.target.value as Benefit })}>
          {options(BENEFITS)}
        </SelectInput>
      </Field>
      {use.combine ? (
        <Field id="cnt-combine" label="With the RP’s own share" required hint="Counted separately: the notice’s share stands alone, and these students don’t count toward the RP’s band.">
          <SelectInput id="cnt-combine" value={v.combine ?? COMBINES[0]} onChange={(e) => set({ combine: e.target.value as Combine })}>
            {options(COMBINES)}
          </SelectInput>
        </Field>
      ) : (
        <span aria-hidden="true" />
      )}
      {use.amount && (
        <Field id="cnt-amount" label="Amount per enrolment" required error={show('amount')} hint="In the currency below. Bonuses from two notices add up.">
          <TextInput id="cnt-amount" inputMode="decimal" value={numText(v.amount)} invalid={!!show('amount')} onChange={(e) => set({ amount: numOf(e.target.value) })} />
        </Field>
      )}
      {(use.amount || use.milestones) && (
        <Field id="cnt-cur" label="Currency" optional hint="From Currency exchange. Empty: each enrolment’s university currency.">
          <SelectInput id="cnt-cur" value={v.currency ?? ''} placeholder="University’s currency" allowEmpty onChange={(e) => set({ currency: e.target.value || undefined })}>
            {fxCodes().map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </SelectInput>
        </Field>
      )}
      {use.share && (
        <Field id="cnt-share" label="Share of GSP’s commission (%)" required error={show('share')}>
          <TextInput id="cnt-share" inputMode="decimal" value={numText(v.share)} invalid={!!show('share')} onChange={(e) => set({ share: numOf(e.target.value) })} />
        </Field>
      )}
      {use.tuition && v.unis.length > 0 && (
        <div className="cform__wide">
          <p className="cform__label">% of the tuition fee, by university</p>
          <p className="cform__hint">Of the student’s first-year tuition fee. Give a university its own %, or leave it empty for the notice’s %.</p>
          <div className="ctuni" role="group" aria-label="% of the tuition fee, by university">
            {v.unis.map((id) => (
              <label key={id} className="ctuni__row" htmlFor={`cnt-tu-${id}`}>
                <span className="ctuni__name">{uniLabel(id)}</span>
                <TextInput id={`cnt-tu-${id}`} inputMode="decimal" value={numText(rateOf(id))} invalid={!!show('tuitionUni') && pctBad(rateOf(id), false)} placeholder={v.tuitionPct != null && !Number.isNaN(v.tuitionPct) ? `${v.tuitionPct}` : '%'} onChange={(e) => setRate(id, numOf(e.target.value))} />
              </label>
            ))}
          </div>
          {show('tuitionUni') && <ErrorText>{show('tuitionUni')}</ErrorText>}
        </div>
      )}
      {use.tuition && !allOwn && (
        <Field id="cnt-tuition" label={uniRates.length ? '% of the tuition fee, other universities' : '% of the tuition fee'} required error={show('tuition')} hint={uniRates.length ? 'For the chosen universities without their own %.' : 'Of the student’s first-year tuition fee.'}>
          <TextInput id="cnt-tuition" inputMode="decimal" value={numText(v.tuitionPct ?? null)} invalid={!!show('tuition')} onChange={(e) => set({ tuitionPct: numOf(e.target.value) })} />
        </Field>
      )}
      {use.bands && (
        <Field id="cnt-bands" label="Bands" required error={show('bands')} className="iform__wide">
          <BandsEditor id="cnt-bands" bands={v.bands} invalid={!!show('bands')} onChange={(bands) => set({ bands })} />
        </Field>
      )}
      {use.bands && (
        <Field id="cnt-retro" label="Retrospective" optional hint="Yes: reaching a higher band raises the earlier enrolments it covers, as on agreements.">
          <SelectInput id="cnt-retro" value={v.retro ? 'Yes' : 'No'} onChange={(e) => set({ retro: e.target.value === 'Yes' })}>
            {options(YES_NO)}
          </SelectInput>
        </Field>
      )}
      {use.milestones && (
        <div className="cform__wide">
          <p className="cform__label">Milestones</p>
          <p className="cform__hint">A lump sum once GSP is paid for that many enrolments under the notice, even after it ends.</p>
          <MilestonesEditor id="cnt-ms" items={v.milestones ?? []} onChange={(milestones) => set({ milestones })} tried={tried} />
        </div>
      )}
    </FormSheet>
  );
}

/* University terms and IP terms: TermsEditor.tsx (the 2 Dec redesign). */
export { GroupForm, TermsForm } from './TermsEditor';

/* ---------- Commission settings ---------- */

const daysText = (d: number[]) => d.join(', ');
const daysOf = (t: string) => t.split(/[\s,]+/).filter(Boolean).map(Number);
/** Comma-separated words, trimmed, each once (any case). */
const wordsOf = (t: string) => [...new Map(t.split(',').map((w) => w.trim()).filter(Boolean).map((w) => [w.toLowerCase(), w] as const)).values()];

/** Edit Commission settings (Finance › Setup › Settings): the rules every line uses. */
export function SettingsForm({ open, me, onClose, onSaved }: { open: boolean; me: string; onClose: () => void; onSaved: () => void }) {
  const s = useComm();
  const [v, setV] = useState<Settings>(s.settings);
  const [gstRows, setGstRows] = useState<{ dest: string; pct: number | null }[]>([]);
  const [grpRows, setGrpRows] = useState<{ name: string; countries: string[] }[]>([]);
  const [t, setT] = useState({ rpGst: '', invPrefix: '', billPrefix: '', rpInvoice: '', uniPayment: '', rpPayment: '', chatWords: '', chatQueue: '' });
  const [tried, setTried] = useState(false);
  const dirty = useDirty(open, { v, gstRows, grpRows, t });
  useEffect(() => {
    if (!open) return;
    const x = s.settings;
    setV(x);
    setGstRows(Object.entries(x.gst).map(([dest, pct]) => ({ dest, pct: pct ?? null })));
    setGrpRows(Object.entries(x.regionGroups).map(([name, countries]) => ({ name, countries })));
    setT({
      rpGst: x.rpGst == null ? '' : String(x.rpGst),
      invPrefix: x.invPrefix ?? '',
      billPrefix: x.billPrefix ?? '',
      rpInvoice: daysText(x.reminders.rpInvoice),
      uniPayment: daysText(x.reminders.uniPayment),
      rpPayment: daysText(x.reminders.rpPayment),
      chatWords: (x.chatAlert?.words ?? []).join(', '),
      chatQueue: x.chatAlert?.queue ?? '',
    });
    setTried(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<Settings>) => setV((x) => ({ ...x, ...p }));
  const up = (k: keyof typeof t) => (e: { target: { value: string } }) => setT((x) => ({ ...x, [k]: e.target.value }));
  const days = (x: string) => daysOf(x).every((n) => Number.isInteger(n) && n >= 0 && n <= 120);
  const err = {
    weeks: !wholeIn(v.fallbackWeeks, 0, 52) ? 'A whole number of weeks, 0 to 52.' : null,
    lapse: !wholeIn(v.lapseDays ?? 60, 1, 365) ? 'A whole number of days, 1 to 365.' : null,
    review: !wholeIn(v.reviewDueDays ?? 30, 1, 365) ? 'A whole number of days, 1 to 365.' : null,
    claim: !wholeIn(v.rpClaimMonths, 1, 120) ? 'A whole number of months, 1 to 120.' : null,
    chase: !wholeIn(v.recoveryChaseDays ?? 90, 1, 730) ? 'A whole number of days, 1 to 730.' : null,
    gst: gstRows.some((g) => !g.dest || pctBad(g.pct, true)) ? 'Choose the destination and a % from 0 to 100.' : new Set(gstRows.map((g) => g.dest)).size < gstRows.length ? 'Each destination once.' : null,
    groups: grpRows.some((g) => !g.name.trim() || !g.countries.length) ? 'Name each group and choose its countries.' : new Set(grpRows.map((g) => g.name.trim().toLowerCase())).size < grpRows.length ? 'Each group name once.' : null,
    rpGst: t.rpGst.trim() !== '' && !(Number(t.rpGst) >= 0 && Number(t.rpGst) <= 100) ? 'A % from 0 to 100.' : null,
    days: ![t.rpInvoice, t.uniPayment, t.rpPayment].every(days) ? 'Days, like 0, 7, 14.' : null,
    chatQueue: wordsOf(t.chatWords).length && !t.chatQueue ? 'Choose the queue to notify.' : null,
  };
  const show = (k: keyof typeof err) => (tried ? err[k] : null);
  const save = () => {
    setTried(true);
    if (Object.values(err).some(Boolean)) return;
    saveSettings(
      {
        ...v,
        gst: Object.fromEntries(gstRows.map((g) => [g.dest, g.pct!])),
        regionGroups: Object.fromEntries(grpRows.map((g) => [g.name.trim(), g.countries])),
        rpGst: t.rpGst.trim() === '' ? undefined : Number(t.rpGst),
        invPrefix: t.invPrefix.trim() || undefined,
        billPrefix: t.billPrefix.trim() || undefined,
        reminders: { rpInvoice: daysOf(t.rpInvoice), uniPayment: daysOf(t.uniPayment), rpPayment: daysOf(t.rpPayment) },
        chatAlert: { words: wordsOf(t.chatWords), queue: t.chatQueue },
      },
      me,
      'Commission settings',
    );
    onSaved();
  };
  return (
    <FormSheet open={open} title="Edit Commission settings" sub="Lines not yet invoiced follow the new settings; kept lines don’t change." onClose={onClose} onSave={save} dirty={dirty}>
      <FormSec title="Counting and dates" />
      <Field id="cst-fy" label="Financial year starts in" required>
        <SelectInput id="cst-fy" value={String(v.fyStart)} onChange={(e) => set({ fyStart: Number(e.target.value) })}>
          {MONTH_NAMES.map((m, i) => (
            <option key={m} value={String(i + 1)}>
              {m}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field id="cst-weeks" label="Census fallback (weeks)" required error={show('weeks')} hint="When an application has no census date: the study period’s start plus these weeks, shown as an estimated date.">
        <TextInput id="cst-weeks" inputMode="numeric" value={numText(v.fallbackWeeks)} invalid={!!show('weeks')} onChange={(e) => set({ fallbackWeeks: numOf(e.target.value) ?? NaN })} />
      </Field>
      <Field id="cst-lapse" label="Not enrolled after (days)" required error={show('lapse')} hint="Days after the course start that an application still not enrolled stops earning: its estimate lines become Not payable. With no course start entered, counted from the end of the intake’s month.">
        <TextInput id="cst-lapse" inputMode="numeric" value={numText(v.lapseDays ?? 60)} invalid={!!show('lapse')} onChange={(e) => set({ lapseDays: numOf(e.target.value) ?? NaN })} />
      </Field>
      <Field id="cst-review" label="To review: Expected lines due within (days)" required error={show('review')} hint="Commission lines’ To review takes Ready to invoice lines, plus Expected lines due within these days.">
        <TextInput id="cst-review" inputMode="numeric" value={numText(v.reviewDueDays ?? 30)} invalid={!!show('review')} onChange={(e) => set({ reviewDueDays: numOf(e.target.value) ?? NaN })} />
      </Field>
      <FormSec title="RPs" note="The defaults for every RP; an RP’s record can change them." />
      <Field id="cst-claim" label="RPs can claim for (months)" required error={show('claim')} hint="After the study period ends; an agreement can say otherwise. Past it the line stays on the portal, isn’t closed and the RP isn’t told: Finance adjusts the books.">
        <TextInput id="cst-claim" inputMode="numeric" value={numText(v.rpClaimMonths)} invalid={!!show('claim')} onChange={(e) => set({ rpClaimMonths: numOf(e.target.value) ?? NaN })} />
      </Field>
      <Field id="cst-chase" label="Chase a recovery after (days)" required error={show('chase')} hint="A recovery with no payment to set it against this long goes to To do › Recoveries to chase, for a debit note to the RP.">
        <TextInput id="cst-chase" inputMode="numeric" value={numText(v.recoveryChaseDays ?? 90)} invalid={!!show('chase')} onChange={(e) => set({ recoveryChaseDays: numOf(e.target.value) ?? NaN })} />
      </Field>
      {/* Jovial, 18 Nov: RP share after year 1 and What the RP sees are fixed in the product, not set here */}
      <FormSec title="Invoices and regions" />
      <div className="cform__wide">
        <p className="cform__label">GST on GSP’s invoices to universities</p>
        <p className="cform__hint">By destination. Nowhere else.</p>
        <RuleList id="cst-gst" empty="No GST anywhere." add="Add destination" onAdd={() => setGstRows((x) => [...x, { dest: '', pct: null }])} error={show('gst')}>
          {gstRows.map((g, i) => (
            <RuleCard key={i} title={g.dest || `Destination ${i + 1}`} removeLabel={`Remove GST ${i + 1}`} onRemove={() => setGstRows((x) => x.filter((_, j) => j !== i))}>
              <Field id={`cst-gst-d-${i}`} label="Destination" required>
                <SelectInput id={`cst-gst-d-${i}`} value={g.dest} placeholder="Choose" onChange={(e) => setGstRows((x) => x.map((y, j) => (j === i ? { ...y, dest: e.target.value } : y)))}>
                  {options(DESTINATIONS)}
                </SelectInput>
              </Field>
              <Field id={`cst-gst-p-${i}`} label="GST (%)" required>
                <TextInput id={`cst-gst-p-${i}`} inputMode="decimal" value={numText(g.pct)} onChange={(e) => setGstRows((x) => x.map((y, j) => (j === i ? { ...y, pct: numOf(e.target.value) } : y)))} />
              </Field>
            </RuleCard>
          ))}
        </RuleList>
      </div>
      <div className="cform__wide">
        <p className="cform__label">Region groups</p>
        <p className="cform__hint">A name for several countries, like SEA. Rate rows, promotions, bonuses and notices can choose a group instead of one country.</p>
        <RuleList id="cst-groups" empty="No region groups." add="Add region group" onAdd={() => setGrpRows((x) => [...x, { name: '', countries: [] }])} error={show('groups')}>
          {grpRows.map((g, i) => (
            <RuleCard key={i} title={g.name || `Region group ${i + 1}`} removeLabel={`Remove region group ${i + 1}`} onRemove={() => setGrpRows((x) => x.filter((_, j) => j !== i))}>
              <Field id={`cst-grp-n-${i}`} label="Name" required>
                <TextInput id={`cst-grp-n-${i}`} value={g.name} onChange={(e) => setGrpRows((x) => x.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)))} />
              </Field>
              <Field id={`cst-grp-c-${i}`} label="Countries" required className="crule__wide">
                <MultiPick id={`cst-grp-c-${i}`} label="Countries" value={g.countries} options={COUNTRIES.map((c) => c.name)} onChange={(countries) => setGrpRows((x) => x.map((y, j) => (j === i ? { ...y, countries } : y)))} empty="Choose the countries" search />
              </Field>
            </RuleCard>
          ))}
        </RuleList>
      </div>
      {/* Jovial, 18 Nov: notice document types, student types and their countries, live-from and forecast-from dates and the part payment, not payable and send-back reasons are fixed in the product: no settings */}
      <FormSec title="Invoice numbers" />
      <Field id="cst-rpgst" label="GST on RP invoices (%)" error={show('rpGst')} hint="Added to a GST-registered Australian RP's filled-in invoice (R158).">
        <TextInput id="cst-rpgst" inputMode="decimal" value={t.rpGst} invalid={!!show('rpGst')} onChange={up('rpGst')} />
      </Field>
      <Field id="cst-invpre" label="Invoice number prefix" optional hint="Shown before the invoice number Finance types (Suman, 18 Nov).">
        <TextInput id="cst-invpre" value={t.invPrefix} onChange={up('invPrefix')} />
      </Field>
      <Field id="cst-billpre" label="Bill number prefix (RP lines)" optional hint="An RP line's bill number: this, then the number of the university invoice it follows. Finance only.">
        <TextInput id="cst-billpre" value={t.billPrefix} onChange={up('billPrefix')} />
      </Field>
      <FormSec title="Reminders" note="Days, separated by commas. Bell and email; no escalation." />
      <Field id="cst-r1" label="Remind the RP to invoice (days)" required error={show('days')} hint="After its invoice is asked for.">
        <TextInput id="cst-r1" value={t.rpInvoice} invalid={!!show('days')} onChange={up('rpInvoice')} />
      </Field>
      <Field id="cst-r2" label="Remind Finance of a university payment (days)" required error={show('days')} hint="From the line’s due date.">
        <TextInput id="cst-r2" value={t.uniPayment} invalid={!!show('days')} onChange={up('uniPayment')} />
      </Field>
      <Field id="cst-r3" label="Remind Finance to pay an RP (days)" required error={show('days')} hint="After Pay within, for Approved lines.">
        <TextInput id="cst-r3" value={t.rpPayment} invalid={!!show('days')} onChange={up('rpPayment')} />
      </Field>
      {/* Jovial, 3 Dec: a university's chat mention is a notification, not a task (T104 is off) */}
      <FormSec title="A university’s chat message" note="When a university writes in an application’s chat with any of these words, the people in the queue are notified on the bell. No task." />
      <Field id="cst-chatw" label="Words" optional hint="Separated by commas. Whole words, any case; a plural counts too. Empty: nobody is notified.">
        <TextInput id="cst-chatw" value={t.chatWords} onChange={up('chatWords')} />
      </Field>
      <Field id="cst-chatq" label="Notify the people in" required={wordsOf(t.chatWords).length > 0} error={show('chatQueue')}>
        <SelectInput id="cst-chatq" value={t.chatQueue} placeholder="Choose a queue" invalid={!!show('chatQueue')} onChange={(e) => setT((x) => ({ ...x, chatQueue: e.target.value }))}>
          {QUEUE_REFS.map((q) => (
            <option key={q.id} value={q.id}>
              {q.name}
            </option>
          ))}
        </SelectInput>
      </Field>
    </FormSheet>
  );
}
