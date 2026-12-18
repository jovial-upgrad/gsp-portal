import { useEffect, useState, type ReactNode } from 'react';
import { Sheet, SheetCancel } from '../../components/Sheet';
import { useDirty } from '../../components/useDirty';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { DateInput } from '../../components/DateInput';
import { Field, SelectInput, TextInput } from '../../components/forms';
import { MultiPick } from '../../components/MultiPick';
import { SearchPick } from '../../institution/records/SearchPick';
import { ErrorText, useAsk } from '../../institution/records/parts';
import { sampleFx } from '../../admin/data/config';
/** The currencies a bonus can be in: Admin › Currency exchange's (18 Nov). */
const fxCodes = () => (sampleFx()[0]?.rows ?? []).map((r) => r.code);
import { todayIso } from '../../institution/data/records';
import { agreementOn, noticeRpsOf } from './engine';
import { rpsBlockedByMp } from './mp';
import { BandsEditor, FilePick, bandsError, numOf, numText } from './parts';
import { COUNTRIES } from '../../data/partners';
import { AREAS } from '../../data/courses';
import { SALES_REGIONS } from '../../institution/data/announcements';
import { Segmented, Toggle, VersionConfirm, VersionLead, sinceText, versionAskOk, versionAskTitle, type SaveKind } from './layout';
import { agreementWords, diffWords, nextVersion, versionLabel, versionState, versionsOf } from './words';
import { RuleCard, RuleList, MilestonesEditor, milestoneBad, CondEditor, condOpts, cleanCond } from './editors';
import { commLevels, rpCanUse, acceptedOn, acceptedRps, saveRpView, ctxMps, ctxOf, mpName, rpName, ctxRps, ctxUnis, uniCurrency, newAgreementId, newNoticeId, saveAgreement, saveNotice, saveRecord, saveSettings, useComm } from './store';
import {
  RP_VIEW_KINDS,
  RP_VIEW_PERIODS,
  type RpView,
  type RpViewKind,
  type RpViewPeriods,
  NOTICE_BENEFITS,
  benefitLabel,
  COUNTED_PER,
  DESTINATIONS,
  SHARE_TYPES,
  countsToTier,

  dayText,
  type Agreement,
  type AgreementTerms,
  type Benefit,

  type Settings,
  type FileRef,
  type Notice,
  countedText,
  benefitText,
  pct,
} from './model';

/** A Setup form, in Nesil's pop-up layout: a centred sheet that can be widened, its parts one under another, Cancel and Save. */
export function FormSheet({ open, title, sub, onClose, onSave, children, saveLabel = 'Save', dirty = false }: { open: boolean; title: string; sub?: ReactNode; onClose: () => void; onSave: () => void; children: ReactNode; saveLabel?: string; /** Unsaved changes: closing asks first (QA r3b N5). */ dirty?: boolean }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      dirty={dirty}
      center
      expandable
      className="iform ndf"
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
      <div className="ndf__form">{children}</div>
    </Sheet>
  );
}
/** One part of a form (her Part): a number (or none), a title, a short line on what it's for, then its fields two across. */
function NPart({ n, title, tag, text, children, grid = true }: { n?: number; title: string; /** Jovial, 16 Dec: a chip after the title, like the version whose terms the part shows. */ tag?: string; text?: ReactNode; children: ReactNode; /** Lay the fields out two across (else stacked). */ grid?: boolean }) {
  const id = `npart-${title.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <section className={`npart${n ? '' : ' npart--plain'}`} aria-labelledby={id}>
      <header className="npart__head">
        {n ? (
          <span className="npart__n num" aria-hidden="true">
            {n}
          </span>
        ) : null}
        <div>
          <h3 className="npart__title cform__sech" id={id}>
            {title}
            {tag && <span className="npart__tag num">{tag}</span>}
          </h3>
          {text && <p className="npart__text">{text}</p>}
        </div>
      </header>
      <div className="npart__body">{grid ? <div className="iform__grid">{children}</div> : <div className="nstack">{children}</div>}</div>
    </section>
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
      {countedText(x)}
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
  // Jovial, 16 Dec: the form opens on the latest version's terms (or the one being restored), and says which
  const shownV = edit ? (seed ? vs[seed.n - 1] : vs[vs.length - 1]) : undefined;
  const shownTag = shownV ? `Version ${shownV.n}` : undefined;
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
    <FormSheet open={open} title={edit ? `Edit ${edit.name}` : 'Add agreement'} sub={seed ? `Restoring version ${seed.n}’s terms as a new version. Check them, pick the date, and save.` : edit && shownV ? `Showing ${versionLabel(shownV, vs.length).replace(/^Version/, 'version')}${versionState(shownV, todayIso()) === 'now' ? ', active today' : ''}. Your changes make a new version from the date you pick.` : 'An agreement GSP issues to RPs. Each RP record uses one.'} onClose={onClose} onSave={save} saveLabel={edit ? 'Save version' : 'Add agreement'} dirty={dirty}>
      {edit && (
        <VersionLead n={n} replaces={nv.replaces(from)} since={sinceText(vs.length, lastFrom || null, nv.replaces(from), 'Intakes')} onVersions={edit.earlier.length ? onVersions : undefined}>
          <Field id="cag-from" label="Applies from" required error={show('from')} hint={nv.hint(from)}>
            <DateInput id="cag-from" value={from} invalid={!!show('from')} onChange={({ target: { value: v } }) => setFrom(v)} />
          </Field>
        </VersionLead>
      )}
      <NPart n={1} title="The agreement">
        <Field id="cag-name" label="Name" required error={show('name')} className="iform__wide">
          <TextInput id="cag-name" maxLength={80} value={v.name} invalid={!!show('name')} placeholder="Like: Standard agreement 2026" onChange={(e) => set({ name: e.target.value })} />
        </Field>
        {/* Jovial, 13 Nov: the agreement document is required, and there are no free-text details */}
        <Field id="cag-doc" label="Agreement document" required error={show('doc')} hint={`PDF, up to ${s.settings.maxFileMb} MB. Shown to preview on the RP’s Commission tab.`} className="iform__wide">
          <FilePick id="cag-doc" value={v.doc} accept=".pdf,application/pdf" maxMb={s.settings.maxFileMb} invalid={!!show('doc')} onTooBig={setBig} onChange={(doc) => set({ doc })} />
        </Field>
      </NPart>
      <NPart n={2} title="The RP’s share" tag={shownTag} text="A share of GSP’s base commission on each student: flat, or by how many students the RP enrols." grid={false}>
        <div className="nlab">
          <span className="nlab__k" id="cag-type-k">
            Share type
          </span>
          <Segmented id="cag-type" label="Share type" value={v.shareType} options={SHARE_TYPES} onChange={(shareType) => set({ shareType })} />
        </div>
        <div className="iform__grid">
          {flat && (
            <Field id="cag-share" label="Share of GSP’s commission (%)" required error={show('share')}>
              <TextInput id="cag-share" inputMode="decimal" value={numText(v.share)} invalid={!!show('share')} onChange={(e) => set({ share: numOf(e.target.value) })} />
            </Field>
          )}
          {/* Jovial, 18 Nov: a flat share counts nothing, so no Retrospective; Counted per only for a bonus at an enrolment number */}
          {!flat && (
            <Field id="cag-bands" label="Bands" required error={show('bands')} className="iform__wide" hint="Enrolments from and to; the last band’s To can be empty (and above).">
              <BandsEditor id="cag-bands" bands={v.bands} invalid={!!show('bands')} onChange={(bands) => set({ bands })} />
            </Field>
          )}
          {!flat && (
            <Field id="cag-counted" label="Counted per" required hint={v.countedPer === 'Financial year' ? `GSP’s financial year: 1 ${MONTH_NAMES[s.settings.fyStart - 1]} to the end of ${MONTH_NAMES[(s.settings.fyStart + 10) % 12]}.` : undefined}>
              <SelectInput id="cag-counted" value={v.countedPer} onChange={(e) => set({ countedPer: e.target.value as AgDraft['countedPer'] })}>
                {options(COUNTED_PER)}
              </SelectInput>
            </Field>
          )}
          {/* Jovial, 16 Dec: no academic year for an agreement (Counted per comes from COUNTED_PER) */}
        </div>
        {!flat && (
          <div className="ced__toggles">
            <Toggle id="cag-retro" label="Retrospective" hint={v.retro ? 'On: reaching a higher band raises the share of every earlier enrolment in the same period.' : 'Off: each enrolment keeps the band it fell in.'} checked={!!v.retro} onChange={(retro) => set({ retro })} />
            {v.retro && <Toggle id="cag-retrotop" label="Only once the top band is reached" hint="On: earlier enrolments are raised only when the last band is reached." checked={!!v.retroTop} onChange={(retroTop) => set({ retroTop })} />}
          </div>
        )}
      </NPart>
      <NPart n={3} title="Payment" tag={shownTag}>
        <Field id="cag-pay" label="Pay within (days)" required error={show('payDays')} hint="Days after GSP receives the RP’s approved invoice.">
          <TextInput id="cag-pay" inputMode="numeric" value={numText(v.payDays)} invalid={!!show('payDays')} onChange={(e) => set({ payDays: numOf(e.target.value) ?? NaN })} />
        </Field>
        <Field id="cag-claim" label="The RP can claim for (months)" optional error={show('claim')} hint={`After the study period ends. Empty: Settings’ ${s.settings.rpClaimMonths} months. Past it, a line not yet requested is Not payable (claim window ended) until Finance reopens it; a line already requested stays payable.`}>
          <TextInput id="cag-claim" inputMode="numeric" value={numText(v.claimMonths ?? null)} invalid={!!show('claim')} onChange={(e) => set({ claimMonths: numOf(e.target.value) })} />
        </Field>
      </NPart>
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
  // Jovial, 10 Dec: an RP can register for GST where Settings has GST on RP invoices for its country
  const gstCountry = !!info && info.country in (s.settings.rpGst ?? {});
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
      <FormSheet open={open} title={was ? `${name}’s record` : 'Add RP record'} sub="The agreement an RP is on, from when to when." onClose={onClose} onSave={save} saveLabel={was ? 'Save' : 'Add record'} dirty={dirty}>
        <div className="iform__grid">
          {was ? (
            <div className="iform__wide nwho">
              <span className="nwho__name">{name}</span>
              <span className="nwho__sub">
                <span className="num">{info?.code}</span> · {info?.region}
              </span>
            </div>
          ) : (
            <Field id="crec-rp" label="RP" required error={show('rp')} className="iform__wide" hint={info ? `${info.code} · ${info.region}` : undefined}>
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
            </Field>
          )}
          <Field
            id="crec-ag"
            label="Agreement"
            required
            error={show('agreement')}
            className="iform__wide"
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
            <DateInput id="crec-from" value={from} invalid={!!show('from')} onChange={({ target: { value: v } }) => setFrom(v)} />
          </Field>
          <Field id="crec-to" label="To" optional error={show('to')} hint="The last day this agreement applies. Empty: until it’s changed.">
            <DateInput id="crec-to" value={to} invalid={!!show('to')} onChange={({ target: { value: v } }) => setTo(v)} />
          </Field>
          {gstCountry && (
            <>
              <div className="iform__wide">
                <Toggle id="crec-gst" label="GST registered (ABN)" hint={`On: GSP’s filled-in invoice adds ${s.settings.rpGst?.[info?.country ?? ''] ?? 0}% GST and shows the ABN; an invoice without the ABN is sent back.`} checked={gst} onChange={setGst} />
              </div>
              {gst && (
                <Field id="crec-abn" label="ABN" required error={show('abn')}>
                  <TextInput id="crec-abn" inputMode="numeric" value={abn} invalid={!!show('abn')} onChange={(e) => setAbn(e.target.value)} />
                </Field>
              )}
            </>
          )}
        </div>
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
      sub="Of its commission, on its Commission page and its applications"
      onClose={onClose}
      onSave={() => {
        saveRpView(rp.id, v, me);
        onSaved();
      }}
    >
      <div className="iform__grid">
        <RpViewFields idp="cview" v={v} set={setV} hint="GSP sees every line." />
      </div>
    </FormSheet>
  );
}

/* ---------- RP IDs: picked, or pasted ---------- */

/** RPs with a commission record, picked by name or RP ID, or pasted as IDs (one a line, or comma separated). */
export function RpPicker({ id, value, onChange, regions, paste: canPaste = true, empty = 'No RPs yet' }: { id: string; value: string[]; onChange: (ids: string[]) => void; /** Only RPs in these sales regions (Jovial, 15 Dec: RP Ops filters by region). */ regions?: string[]; /** Jovial, 16 Dec: the paste-IDs box (off in the notice form, as in Nesil's). */ paste?: boolean; empty?: string }) {
  const s = useComm();
  // QA r3b (N8): RPs with a commission record whose status can earn
  const pool = ctxRps().filter((r) => s.records.some((x) => x.rp === r.id) && rpCanUse(r.id) && (!regions?.length || regions.includes(r.region)));
  const label = (r: { name: string; code: string }) => `${r.name} (${r.code})`;
  const all = ctxRps();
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
      <MultiPick id={id} label="RPs" value={value.map((v) => label(all.find((r) => r.id === v) ?? { name: v, code: '' }))} options={[...new Set([...pool.map(label), ...value.map((v) => label(all.find((r) => r.id === v) ?? { name: v, code: '' }))])]} onChange={(l) => onChange(l.map((x) => all.find((r) => label(r) === x)?.id ?? x))} empty={empty} search selectAll />
      {canPaste && <div className="cform__row" style={{ gridTemplateColumns: '1fr auto' }}>
        <TextInput id={`${id}-paste`} aria-label="Paste RP IDs" placeholder="Or paste RP IDs, like AG-1003, AG-1007" value={paste} onChange={(e) => setPaste(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} />
        <Button variant="secondary" size="sm" onClick={add} disabled={!paste.trim()}>
          Add
        </Button>
      </div>}
      {canPaste && missing.length > 0 && <ErrorText id={`${id}-missing`}>Not found: {missing.join(', ')}</ErrorText>}
    </div>
  );
}

/* ---------- Notice ---------- */

type NtDraft = Omit<Notice, 'created' | 'updated' | 'doc' | 'benefit'> & { doc: FileRef | null; benefit: Benefit | '' };
/** Jovial, 15 Dec: what a % of tuition notice's % is taken of, and how it's paid (the engine's `tp:` line). */
const TUITION_BASIS = 'Worked out on year 1’s net tuition (the tuition fee less scholarships and discounts, less the material fee), once per student. Paid alone: no agreement commission on that student.';
const blankNt = (): NtDraft => ({ id: '', name: '', doc: null, starts: '', ends: '', intakes: [], dests: [], unis: [], levels: [], benefit: '', amount: null, share: null, bands: [], retro: false, countsToTier: true, milestones: [], tuitionPct: null, tuitionByUni: [], rps: [], mps: [], regions: [], removed: [] });
/** Which fields a benefit uses. */
// Jovial, 14 Dec: no "how it combines": every notice is paid on top of the RP's own terms
const USES: Record<Benefit, { amount?: boolean; share?: boolean; bands?: boolean; milestones?: boolean; tuition?: boolean }> = {
  'Bonus per enrolment': { amount: true },
  Share: { share: true },
  'Tiered share': { bands: true },
  'Share plus amount per enrolment': { share: true, amount: true },
  Milestone: { milestones: true },
  '% of tuition': { tuition: true },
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
    // Jovial, 16 Dec: a notice saved with universities but no destination opens with their destinations (the same enrolments count)
    if (d.unis.length && !d.dests.length) d.dests = [...new Set(d.unis.map((id) => ctxUnis().find((u) => u.id === id)?.country).filter(Boolean))] as NtDraft['dests'];
    // Jovial, 18 Dec: program levels and intakes are conditions now; a notice saved with them as fields opens with them as conditions
    const c0 = { ...(d.cond ?? {}) };
    if (d.levels.length && !c0.levels) c0.levels = d.levels;
    if (d.intakeFrom && !c0.from) Object.assign(c0, { from: d.intakeFrom, ...(d.intakeTo ? { to: d.intakeTo } : {}) });
    d.cond = c0;
    setV(d);
    setTried(false);
    setBig(false);
  }, [open, edit]);
  const set = (p: Partial<NtDraft>) => setV((x) => ({ ...x, ...p }));
  const unis = ctxUnis();
  const destUnis = unis.filter((u) => (v.dests as string[]).includes(u.country));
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
    intake: v.cond?.to && !v.cond?.from ? 'Choose the first intake month.' : null,
    amountDest: use.amount && (v.amountByDest ?? []).some((r) => !r.dest || !(r.amount > 0)) ? 'Choose each destination and its amount.' : null,
    area: use.tuition && (v.tuitionByArea ?? []).some((r) => !r.area || pctBad(r.pct, true)) ? 'Choose each study area and a % from 0 to 100.' : null,
    benefit: !v.benefit ? 'Choose the benefit.' : null,
    currency: use.milestones && !v.currency ? 'Choose the currency.' : null,
    amount: use.amount && !(v.amount !== null && v.amount > 0) ? 'Enter the amount.' : null,
    share: use.share && pctBad(v.share, true) ? 'A number from 0 to 100.' : null,
    bands: use.bands ? bandsError(v.bands) : null,
    milestones: use.milestones ? (!(v.milestones ?? []).length ? 'Add at least one milestone.' : (v.milestones ?? []).map(milestoneBad).find(Boolean) ?? null) : null,
    // Jovial, 18 Dec: no fallback: with universities chosen, each one has its own %; with none, one % for every university
    tuition: !use.tuition ? null : v.unis.length ? (!allOwn ? 'Enter a % for every university.' : null) : pctBad(v.tuitionPct ?? null, true) ? 'A number from 0 to 100.' : null,
    tuitionUni: use.tuition && uniRates.some((r) => pctBad(r.pct, true)) ? 'Each university’s % is a number from 0 to 100.' : null,
    // Jovial, 2 Dec: a notice can be issued to master partners; never to an RP whose MP takes all its commission
    who: !v.rps.length && !(v.regions ?? []).length && !(v.mps ?? []).length ? 'Choose a sales region, an RP or a master partner.' : blocked.length ? `${blocked.map((b) => `${rpName(b.rp)} is paid through ${mpName(b.mp)}`).join('; ')}: issue the notice to the master partner instead.` : null,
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
        intakes: v.cond?.from ? [] : v.intakes ?? [],
        // Jovial, 18 Dec: levels and intakes live in the conditions
        levels: [],
        intakeFrom: undefined,
        intakeTo: undefined,
        cond: cleanCond(v.cond),
        amountByDest: u.amount ? (v.amountByDest ?? []).filter((r) => r.amount > 0) : [],
        tuitionByArea: u.tuition ? (v.tuitionByArea ?? []).filter((r) => r.pct >= 0 && !Number.isNaN(r.pct)) : [],
        amount: u.amount ? v.amount : null,
        share: u.share ? v.share : null,
        bands: u.bands ? v.bands : [],
        milestones: u.milestones ? [...(v.milestones ?? [])].sort((a, b) => a.count - b.count) : [],
        tuitionPct: u.tuition && !v.unis.length ? v.tuitionPct : null,
        tuitionByUni: u.tuition ? [...uniRates].sort((a, b) => v.unis.indexOf(a.uni) - v.unis.indexOf(b.uni)) : [],
        combine: undefined,
        countsToTier: u.bands ? countsToTier(v as Notice) : undefined,
        retro: u.bands ? v.retro : false,
      },
      me,
    );
    onSaved(name);
  };
  const uniLabel = (id: string) => unis.find((u) => u.id === id)?.name ?? id;
  // Jovial, 14 Dec: which of the RPs the notice reaches have a tiered agreement (their own records say)
  const reach = noticeRpsOf({ rps: v.rps, regions: v.regions ?? [] }, ctxRps(), s.settings.regionGroups ?? {}).map((x) => x.id);
  const tiered = reach.filter((rp) => {
    const rec = s.records.find((r) => r.rp === rp);
    return rec?.ownFlat == null && agreementOn(s, rp, todayIso())?.shareType !== 'Flat';
  });
  const tierHint = reach.length
    ? `This changes only RPs on a tiered agreement: ${tiered.length} of the ${reach.length} RPs it reaches${tiered.length ? ` (${tiered.slice(0, 4).map(rpName).join(', ')}${tiered.length > 4 ? ` and ${tiered.length - 4} more` : ''})` : ''}. The rest are on a flat share, so it makes no difference to them.`
    : 'This changes only RPs whose agreement is tiered; choose who it’s for to see how many.';
  // Jovial, 16 Dec (Nesil's green box): what the RP gets, in words, once the benefit's fields are filled; an amount says its
  // number and its currency: the notice's, else the university's (named when the chosen universities or destinations say which)
  const curs = [...new Set((v.unis.length ? v.unis : destUnis.map((u) => u.id)).map(uniCurrency).filter(Boolean))];
  const amtWords = (n: number) => {
    const x = n.toLocaleString('en-GB');
    if (v.currency) return `${v.currency} ${x}`;
    if (curs.length === 1) return `${curs[0]} ${x} (the university’s currency)`;
    return `${x} in each university’s currency${curs.length ? ` (${curs.join(' or ')})` : ''}`;
  };
  const sumOk = !!v.benefit && !err.amount && !err.share && !err.bands && !err.milestones && !err.tuition && !err.tuitionUni;
  const summary = !sumOk
    ? null
    : v.benefit === 'Share plus amount per enrolment'
      ? `${pct(v.share ?? 0)} of GSP’s commission on each enrolment, in place of the share in the RP’s agreement, plus ${amtWords(v.amount ?? 0)} per enrolment on top.`
      : v.benefit === 'Share'
        ? `${pct(v.share ?? 0)} of GSP’s commission on each enrolment, in place of the share in the RP’s agreement (it doesn’t add to it).`
      : v.benefit === 'Bonus per enrolment'
        ? `${amtWords(v.amount ?? 0)} per enrolment. Paid on top of the RP’s agreement.`
        : v.benefit === 'Milestone'
          ? `${(v.milestones ?? []).map((m) => `${amtWords(m.amount)} at ${m.count} ${m.count === 1 ? 'enrolment' : 'enrolments'}`).join('; ')}.`
          : `${benefitText({ ...(v as Notice), tuitionByUni: uniRates, tuitionPct: allOwn ? null : v.tuitionPct ?? null }, uniLabel)}.`;
  return (
    <FormSheet open={open} title={edit ? `Edit ${edit.name}` : 'Add notice'} sub="An offer to RPs for a time: a share or a % of tuition in place of their agreement’s share, or a bonus or milestone on top." onClose={onClose} onSave={save} saveLabel={edit ? 'Save' : 'Add notice'} dirty={dirty}>
      <NPart n={1} title="The notice">
      <Field id="cnt-name" label="Name" required error={show('name')} className="iform__wide">
        <TextInput id="cnt-name" maxLength={80} value={v.name} invalid={!!show('name')} placeholder="Like: UK Promotion 2026" onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <Field id="cnt-doc" label="Notice document" required error={show('doc')} className="iform__wide" hint={`PDF, up to ${s.settings.maxFileMb} MB. Shown to each listed RP.`}>
        <FilePick id="cnt-doc" value={v.doc} accept=".pdf,application/pdf" maxMb={s.settings.maxFileMb} invalid={!!show('doc')} onTooBig={setBig} onChange={(doc) => set({ doc })} />
      </Field>
      {/* Jovial, 2 Dec: the dates are when the application was created; Intake months (below) is when the student starts */}
      <Field id="cnt-starts" label="Applications created from" required error={show('dates')} hint="The day each application was created. When students start is the Intakes condition, below.">
        <DateInput id="cnt-starts" value={v.starts} invalid={!!show('dates')} onChange={({ target: { value: v } }) => set({ starts: v })} />
      </Field>
      <Field id="cnt-ends" label="Applications created until" required>
        <DateInput id="cnt-ends" value={v.ends} invalid={!!show('dates')} onChange={({ target: { value: v } }) => set({ ends: v })} />
      </Field>
      </NPart>

      {/* Jovial, 2 Dec: sales regions and specific RPs, either or both (replaces 13 Nov's RPs only) */}
      {/* Jovial, 16 Dec: Nesil's layout: sales regions and master partners side by side, the RPs wide below (search, Select all), and the reach line with the partner icon, which turns red with the error */}
      <NPart n={2} title="Who gets it" text="Every RP in the sales regions, the RPs listed, and the master partners’ RPs.">
      {/* Jovial, 16 Dec: as Nesil's: no "optional" marks or hints, no search on regions, RPs without the paste-IDs box, empty "None" */}
      <Field id="cnt-regions" label="Sales regions">
        <MultiPick id="cnt-regions" label="Sales regions" value={v.regions ?? []} options={[...SALES_REGIONS]} onChange={(regions) => set({ regions })} empty="None" />
      </Field>
      <Field id="cnt-mps" label="Master partners">
        <MultiPick id="cnt-mps" label="Master partners" value={(v.mps ?? []).map(mpName)} options={ctxMps().map((m) => m.name)} onChange={(x) => set({ mps: x.map((n) => ctxMps().find((m) => m.name === n)?.id ?? n) })} empty="None" search selectAll />
      </Field>
      {/* Jovial, 16 Dec: no "RPs with a commission record" text */}
      <Field id="cnt-rps" label="RPs" className="iform__wide">
        <RpPicker id="cnt-rps" value={v.rps} onChange={(rps) => set({ rps })} paste={false} empty="None" />
      </Field>
      <p className={`iform__wide nreach ${show('who') ? 'is-bad' : ''}`} role="status">
        {show('who') ?? (
          <>
            <Icon name="partner" size={16} />
            <span>
              Reaches <b className="num">{reach.length}</b> {reach.length === 1 ? 'RP' : 'RPs'}
              {(v.mps ?? []).length ? `, plus the RPs of ${(v.mps ?? []).length === 1 ? mpName((v.mps ?? [])[0]) : `${(v.mps ?? []).length} master partners`}` : ''}.
            </span>
          </>
        )}
      </p>
      </NPart>

      {/* Jovial, 18 Dec: which enrolments count is conditions, picked from Add a condition: Universities (a destination first),
          program levels, study areas, courses (of the areas chosen), intakes, nationality, current country, student type,
          onshore only, course length */}
      <NPart n={3} title="Which enrolments count" text="Every enrolment of these RPs, unless you add conditions.">
      <div className="iform__wide">
        <CondEditor
          id="cnt-cond"
          value={v.cond}
          onChange={(cond) => set({ cond })}
          o={condOpts(v.unis.length ? v.unis : null, commLevels(), s.settings.regionGroups ?? {}, todayIso())}
          only={['unis', 'levels', 'areas', 'courses', 'modes', 'from', 'regions', 'countries', 'studentTypes', 'onshore', 'minMonths']}
          uni={{ dests: v.dests, unis: v.unis, dOpts: [...DESTINATIONS], all: unis, onChange: (dests, us) => set({ dests: dests as NtDraft['dests'], unis: us }) }}
        />
        {show('intake') && <ErrorText>{show('intake')}</ErrorText>}
      </div>
      </NPart>

      <NPart n={4} title="What the RP gets">
      <Field id="cnt-benefit" label="Benefit" required error={show('benefit')}>
        <SelectInput id="cnt-benefit" value={v.benefit} placeholder="Choose the benefit" invalid={!!show('benefit')} onChange={(e) => set({ benefit: e.target.value as Benefit })}>
          {/* Jovial, 18 Dec: five benefits; a notice saved with Share plus amount per enrolment keeps it on the list */}
          {[...NOTICE_BENEFITS, ...(v.benefit && !(NOTICE_BENEFITS as readonly string[]).includes(v.benefit) ? [v.benefit] : [])].map((b) => (
            <option key={b} value={b}>
              {benefitLabel(b)}
            </option>
          ))}
        </SelectInput>
      </Field>
      <span aria-hidden="true" />
      {use.amount && (
        <Field id="cnt-amount" label={`Amount per enrolment (${v.currency || 'the university’s currency'})`} required error={show('amount')} hint="Choose the currency below. Paid on top of the RP’s agreement; only one bonus is paid per student.">
          <TextInput id="cnt-amount" inputMode="decimal" value={numText(v.amount)} invalid={!!show('amount')} onChange={(e) => set({ amount: numOf(e.target.value) })} />
        </Field>
      )}
      {use.amount && v.benefit === 'Bonus per enrolment' && (
        // Jovial, 18 Dec (Vietnam bonus: AUD 300 in Australia or New Zealand, AUD 200 elsewhere): a destination's own amount
        <div className="cform__wide">
          <p className="cform__label">Amount by destination</p>
          <p className="cform__hint">A destination’s own amount, in place of the one above. Only one bonus is paid per student: a notice naming the RP first, then the higher amount.</p>
          {(v.amountByDest ?? []).map((r, i) => (
            <div key={i} className="cform__row" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) 40px' }}>
              <SelectInput id={`cnt-ad-d-${i}`} aria-label={`Destination ${i + 1}`} placeholder="Destination" value={r.dest} onChange={(e) => set({ amountByDest: (v.amountByDest ?? []).map((x, j) => (j === i ? { ...x, dest: e.target.value } : x)) })}>
                {DESTINATIONS.filter((d) => d === r.dest || !(v.amountByDest ?? []).some((x) => x.dest === d)).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </SelectInput>
              <TextInput id={`cnt-ad-a-${i}`} aria-label={`Amount in destination ${i + 1}`} inputMode="decimal" value={numText(Number.isNaN(r.amount) ? null : r.amount)} onChange={(e) => set({ amountByDest: (v.amountByDest ?? []).map((x, j) => (j === i ? { ...x, amount: numOf(e.target.value) ?? NaN } : x)) })} />
              <button type="button" className="icon-btn" aria-label={`Remove destination ${i + 1}`} onClick={() => set({ amountByDest: (v.amountByDest ?? []).filter((_, j) => j !== i) })}>
                <Icon name="close" size={16} />
              </button>
            </div>
          ))}
          {show('amountDest') && <ErrorText>{show('amountDest')}</ErrorText>}
          <div>
          <Button variant="secondary" size="sm" onClick={() => set({ amountByDest: [...(v.amountByDest ?? []), { dest: '', amount: NaN }] })}>
              Add a destination’s amount
            </Button>
          </div>
        </div>
      )}
      {(use.amount || use.milestones) && (
        // Jovial, 18 Dec: a milestone is one lump sum across universities, so it has one currency, chosen
        <Field id="cnt-cur" label="Currency" required={!!use.milestones} optional={!use.milestones} error={show('currency')} hint={use.milestones ? 'The milestone amounts are paid in this currency.' : 'Leave empty to pay each enrolment in its university’s currency.'}>
          <SelectInput id="cnt-cur" value={v.currency ?? ''} placeholder={use.milestones ? 'Choose the currency' : 'Each university’s own'} allowEmpty={!use.milestones} invalid={!!show('currency')} onChange={(e) => set({ currency: e.target.value || undefined })}>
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
          {/* Jovial, 15 Dec: say how the % is worked out (as the engine does): year 1's net tuition, once per student, paid alone */}
          <p className="cform__hint">{TUITION_BASIS} Enter a % for each university.</p>
          <div className="ctuni" role="group" aria-label="% of the tuition fee, by university">
            {v.unis.map((id) => (
              <label key={id} className="ctuni__row" htmlFor={`cnt-tu-${id}`}>
                <span className="ctuni__name">{uniLabel(id)}</span>
                <TextInput id={`cnt-tu-${id}`} inputMode="decimal" value={numText(rateOf(id))} invalid={(!!show('tuitionUni') || !!show('tuition')) && pctBad(rateOf(id), true)} placeholder="%" onChange={(e) => setRate(id, numOf(e.target.value))} />
              </label>
            ))}
          </div>
          {(show('tuitionUni') || show('tuition')) && <ErrorText>{show('tuitionUni') ?? show('tuition')}</ErrorText>}
        </div>
      )}
      {use.tuition && (
        // Jovial, 18 Dec (Nepal: ULaw 15% on Law, 20% on the rest): a study area's own %, at one university or all of them
        <div className="cform__wide">
          <p className="cform__label">Exceptions by study area</p>
          <p className="cform__hint">A study area’s own %, in place of the university’s. Leave Universities empty for every university.</p>
          {(v.tuitionByArea ?? []).map((r, i) => (
            <div key={i} className="cform__row" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) 96px 40px' }}>
              {/* Jovial, 18 Dec: several universities, searchable (none: every university) */}
              <MultiPick id={`cnt-ta-u-${i}`} label={`Study area exception ${i + 1}: universities`} value={(r.unis ?? (r.uni ? [r.uni] : [])).map(uniLabel)} options={(v.unis.length ? v.unis : destUnis.map((u) => u.id)).map(uniLabel)} onChange={(x) => set({ tuitionByArea: (v.tuitionByArea ?? []).map((y, j) => (j === i ? { ...y, uni: undefined, unis: x.map((n) => unis.find((u) => u.name === n)?.id ?? n) } : y)) })} empty="Every university" search selectAll />
              <SelectInput id={`cnt-ta-a-${i}`} aria-label={`Study area exception ${i + 1}: study area`} placeholder="Study area" value={r.area} onChange={(e) => set({ tuitionByArea: (v.tuitionByArea ?? []).map((x, j) => (j === i ? { ...x, area: e.target.value } : x)) })}>
                {AREAS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </SelectInput>
              <TextInput id={`cnt-ta-p-${i}`} aria-label={`Study area exception ${i + 1}: %`} inputMode="decimal" placeholder="%" value={numText(Number.isNaN(r.pct) ? null : r.pct)} onChange={(e) => set({ tuitionByArea: (v.tuitionByArea ?? []).map((x, j) => (j === i ? { ...x, pct: numOf(e.target.value) ?? NaN } : x)) })} />
              <button type="button" className="icon-btn" aria-label={`Remove study area exception ${i + 1}`} onClick={() => set({ tuitionByArea: (v.tuitionByArea ?? []).filter((_, j) => j !== i) })}>
                <Icon name="close" size={16} />
              </button>
            </div>
          ))}
          {show('area') && <ErrorText>{show('area')}</ErrorText>}
          <div>
          <Button variant="secondary" size="sm" onClick={() => set({ tuitionByArea: [...(v.tuitionByArea ?? []), { area: '', pct: NaN }] })}>
              Add a study area exception
            </Button>
          </div>
        </div>
      )}
      {use.tuition && !v.unis.length && (
        <Field id="cnt-tuition" label="% of the tuition fee" required error={show('tuition')} hint={TUITION_BASIS}>
          <TextInput id="cnt-tuition" inputMode="decimal" value={numText(v.tuitionPct ?? null)} invalid={!!show('tuition')} onChange={(e) => set({ tuitionPct: numOf(e.target.value) })} />
        </Field>
      )}
      {use.bands && (
        <Field id="cnt-bands" label="Bands" required error={show('bands')} className="iform__wide">
          <BandsEditor id="cnt-bands" bands={v.bands} invalid={!!show('bands')} onChange={(bands) => set({ bands })} />
        </Field>
      )}
      {use.bands && (
        // Jovial, 14 Dec: the notice is paid on top either way; this only says whether its students also count toward
        // the RP's own tier, which matters only for RPs whose agreement is tiered (the hint says which of the chosen are)
        <div className="iform__wide ced__toggles">
          <Toggle id="cnt-retro" label="Retrospective" hint={v.retro ? 'On: reaching a higher band raises the earlier enrolments it covers, as on agreements.' : 'Off: each enrolment keeps the band it fell in.'} checked={!!v.retro} onChange={(retro) => set({ retro })} />
          <Toggle id="cnt-tier" label="Count these students toward the RP’s own tier" hint={tierHint} checked={countsToTier(v as Notice)} onChange={(countsToTier) => set({ countsToTier })} />
        </div>
      )}
      {use.milestones && (
        <div className="cform__wide">
          <p className="cform__label">Milestones</p>
          <p className="cform__hint">An amount paid once the RP reaches that number of enrolments under the notice (enrolments GSP is paid for), even after the notice ends.</p>
          <MilestonesEditor id="cnt-ms" items={v.milestones ?? []} onChange={(milestones) => set({ milestones })} tried={tried} cur={v.currency} />
        </div>
      )}
      {summary && (
        <p className="iform__wide cset-sum" role="status">
          <Icon name="check" size={16} /> {summary}
        </p>
      )}
      </NPart>
    </FormSheet>
  );
}

/* University terms and IP terms: TermsEditor.tsx (the 2 Dec redesign). */
export { GroupForm, TermsForm } from './TermsEditor';

/* ---------- Commission settings ---------- */


/** Edit Commission settings (Finance › Setup › Settings): the rules every line uses. */
export function SettingsForm({ open, me, onClose, onSaved }: { open: boolean; me: string; onClose: () => void; onSaved: () => void }) {
  const s = useComm();
  const [v, setV] = useState<Settings>(s.settings);
  const [gstRows, setGstRows] = useState<{ dest: string; pct: number | null }[]>([]);
  // Jovial, 10 Dec: GST on RP invoices by the RP's country, as GST on university invoices is by destination
  const [rpGstRows, setRpGstRows] = useState<{ country: string; pct: number | null }[]>([]);
  const [t, setT] = useState({ invPrefix: '', cnPrefix: '', billPrefix: '' });
  const [tried, setTried] = useState(false);
  const dirty = useDirty(open, { v, gstRows, rpGstRows, t });
  useEffect(() => {
    if (!open) return;
    const x = s.settings;
    setV(x);
    setGstRows(Object.entries(x.gst).map(([dest, pct]) => ({ dest, pct: pct ?? null })));
    setRpGstRows(Object.entries(x.rpGst ?? {}).map(([country, pct]) => ({ country, pct: pct ?? null })));
    setT({ invPrefix: x.invPrefix ?? '', cnPrefix: x.cnPrefix ?? '', billPrefix: x.billPrefix ?? '' });
    setTried(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<Settings>) => setV((x) => ({ ...x, ...p }));
  const up = (k: keyof typeof t) => (e: { target: { value: string } }) => setT((x) => ({ ...x, [k]: e.target.value }));
  const err = {
    claim: !wholeIn(v.rpClaimMonths, 1, 120) ? 'A whole number of months, 1 to 120.' : null,
    chase: !wholeIn(v.recoveryChaseDays ?? 90, 1, 730) ? 'A whole number of days, 1 to 730.' : null,
    gst: gstRows.some((g) => !g.dest || pctBad(g.pct, true)) ? 'Choose the destination and a % from 0 to 100.' : new Set(gstRows.map((g) => g.dest)).size < gstRows.length ? 'Each destination once.' : null,
    rpGst: rpGstRows.some((g) => !g.country || pctBad(g.pct, true)) ? 'Choose the country and a % from 0 to 100.' : new Set(rpGstRows.map((g) => g.country)).size < rpGstRows.length ? 'Each country once.' : null,
  };
  const show = (k: keyof typeof err) => (tried ? err[k] : null);
  const save = () => {
    setTried(true);
    if (Object.values(err).some(Boolean)) return;
    saveSettings(
      {
        ...v,
        gst: Object.fromEntries(gstRows.map((g) => [g.dest, g.pct!])),
        rpGst: Object.fromEntries(rpGstRows.map((g) => [g.country, g.pct!])),
        invPrefix: t.invPrefix.trim() || undefined,
        cnPrefix: t.cnPrefix.trim() || undefined,
        billPrefix: t.billPrefix.trim() || undefined,
      },
      me,
      'Commission settings',
    );
    onSaved();
  };
  return (
    <FormSheet open={open} title="Edit Commission settings" sub="Lines not yet invoiced follow the new settings; kept lines don’t change." onClose={onClose} onSave={save} dirty={dirty}>
      <NPart title="Counting and dates">
      <Field id="cst-fy" label="Financial year starts in" required>
        <SelectInput id="cst-fy" value={String(v.fyStart)} onChange={(e) => set({ fyStart: Number(e.target.value) })}>
          {MONTH_NAMES.map((m, i) => (
            <option key={m} value={String(i + 1)}>
              {m}
            </option>
          ))}
        </SelectInput>
      </Field>
      {/* Jovial, 16 Dec: no Census fallback field (the estimate stays the engine's, from Settings' stored value) */}
      {/* Jovial, 10 Dec: no "Not enrolled after": an application stops earning when Admissions closes or defers it, or Finance marks its lines Not payable */}
      {/* Jovial, 17 Dec: no "To review: Expected lines due within (days)" field (the stored setting, 30, still sets To review) */}
      </NPart>
      <NPart title="RPs" text="The defaults for every RP; an RP’s record can change them.">
      {/* Jovial, 10 Dec: no subtext on these two */}
      <Field id="cst-claim" label="RPs can claim for (months)" required error={show('claim')}>
        <TextInput id="cst-claim" inputMode="numeric" value={numText(v.rpClaimMonths)} invalid={!!show('claim')} onChange={(e) => set({ rpClaimMonths: numOf(e.target.value) ?? NaN })} />
      </Field>
      <Field id="cst-chase" label="Chase a recovery after (days)" required error={show('chase')}>
        <TextInput id="cst-chase" inputMode="numeric" value={numText(v.recoveryChaseDays ?? 90)} invalid={!!show('chase')} onChange={(e) => set({ recoveryChaseDays: numOf(e.target.value) ?? NaN })} />
      </Field>
      {/* Jovial, 10 Dec: no region groups; a condition picks countries */}
      </NPart>
      <NPart title="GST">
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
        <p className="cform__label">GST on RP invoices</p>
        <p className="cform__hint">By the RP’s country. A GST-registered RP there adds it to its invoice.</p>
        <RuleList id="cst-rpgst" empty="No GST on RP invoices." add="Add country" onAdd={() => setRpGstRows((x) => [...x, { country: '', pct: null }])} error={show('rpGst')}>
          {rpGstRows.map((g, i) => (
            <RuleCard key={i} title={g.country || `Country ${i + 1}`} removeLabel={`Remove RP GST ${i + 1}`} onRemove={() => setRpGstRows((x) => x.filter((_, j) => j !== i))}>
              <Field id={`cst-rpgst-c-${i}`} label="RP’s country" required>
                <SelectInput id={`cst-rpgst-c-${i}`} value={g.country} placeholder="Choose" onChange={(e) => setRpGstRows((x) => x.map((y, j) => (j === i ? { ...y, country: e.target.value } : y)))}>
                  {options(COUNTRIES.map((c) => c.name))}
                </SelectInput>
              </Field>
              <Field id={`cst-rpgst-p-${i}`} label="GST (%)" required>
                <TextInput id={`cst-rpgst-p-${i}`} inputMode="decimal" value={numText(g.pct)} onChange={(e) => setRpGstRows((x) => x.map((y, j) => (j === i ? { ...y, pct: numOf(e.target.value) } : y)))} />
              </Field>
            </RuleCard>
          ))}
        </RuleList>
      </div>
      {/* Jovial, 18 Nov: notice document types, student types and their countries, live-from and forecast-from dates and the part payment, not payable and send-back reasons are fixed in the product: no settings */}
      </NPart>
      <NPart title="Invoice numbers">
      {/* Jovial, 10 Dec: no subtext on the number fields */}
      <Field id="cst-invpre" label="Invoice number prefix" optional>
        <TextInput id="cst-invpre" value={t.invPrefix} onChange={up('invPrefix')} />
      </Field>
      <Field id="cst-cnpre" label="Credit note number prefix" optional>
        <TextInput id="cst-cnpre" value={t.cnPrefix} onChange={up('cnPrefix')} />
      </Field>
      <Field id="cst-billpre" label="Bill number prefix (RP lines)" optional>
        <TextInput id="cst-billpre" value={t.billPrefix} onChange={up('billPrefix')} />
      </Field>
      {/* Jovial, 10 Dec: no Reminders to Finance and no university chat message notification */}
      </NPart>
    </FormSheet>
  );
}
