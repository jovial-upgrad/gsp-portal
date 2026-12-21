/**
 * University terms and IP terms, redesigned (Jovial, 2 Dec, A1–A12): one editor per contract, its sections in the
 * order Finance reads a contract (whose terms, what GSP earns, the exceptions, when it's paid, then the optional
 * extras), a map on the left that says what each section holds, optional sections folded until used, and every edit
 * a new version from a date. The contract itself lives with the institution partner, in its Documents.
 */
import { useDirty } from '../../components/useDirty';
import { useEffect, useMemo, useState } from 'react';
import { DateInput } from '../../components/DateInput';
import { Icon } from '../../components/Icon';
import { Field, SelectInput, TextInput } from '../../components/forms';
import { MultiPick } from '../../components/MultiPick';
import { SearchPick } from '../../institution/records/SearchPick';
import { ErrorText, useAsk } from '../../institution/records/parts';
import { CURRENCY } from '../../data/courses';
import { sampleFx } from '../../admin/data/config';
import { DATED, PERPETUAL, agreementOf, agreementState, dateText, samplePartners, todayIso, type PartnerDoc } from '../../institution/data/records';
import { PreviewSheet, downloadDoc } from '../../components/DocView';
import { BandsEditor, UnitInput, bandsError, numOf, numText } from './parts';
import { BandBonusEditor, CondEditor, ExtrasEditor, RateRowsEditor, RuleCard, RuleList, newRowId, bandBonusBad, cleanCond, condOpts, extraBad, rateRowBad, type CondOpts } from './editors';
import { commLevels, ctxUnis, ipName, levelsOf, newGroupId, saveGroup, saveTerms, termsEffect, uniName, useComm } from './store';
import {
  CHARGE_UNITS,
  FEE_BASES,
  FEE_BASIS_LABEL,
  fromExtras,
  toExtras,
  type Extra,
  type PayTerms,
  countedText,
  COUNTRY_BY,
  type CountryBy,
  INVOICE_ON,
  PAY_UNITS,
  invoiceOnOf,
  triggerOf,
  UNI_COUNTED_PER,
  bandsText,
  dayText,
  money,
  type Band,
  type Charge,
  type ChargeUnit,
  type Enrolment,
  type FeeBasis,
  type GroupTerms,
  type InvoiceOn,
  type Level,
  type PayUnit,
  type TermsBody,
  type Trigger,
  type UniCountedPer,
  type UniGroup,
} from './model';
import { EditorSheet, ESection, Group, Row, Segmented, Toggle, VersionConfirm, VersionLead, sinceText, versionAskOk, versionAskTitle, type SaveKind, type SecInfo, type SecState } from './layout-map';
import { diffWords, groupWords, nextVersion, termsVersions, termsWords, versionsOf } from './words';

/** January to December, as the locale names them (for an academic year's start). */
const MONTH_NAMES = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2000, i, 1)).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' }));
const wholeIn = (n: number | null | undefined, lo: number, hi: number) => n != null && Number.isInteger(n) && n >= lo && n <= hi;
const options = (list: readonly string[]) =>
  list.map((x) => (
    <option key={x} value={x}>
      {countedText(x)}
    </option>
  ));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const chargeNeedsN = (u: ChargeUnit) => u !== CHARGE_UNITS[0].label;
/** Jovial, 16 Dec: the "When GSP is paid" fields, once for every level and again for each set of levels that differs. */
type PayVals = Pick<TermsBody, 'payUnit' | 'charge' | 'invoiceOn' | 'invoiceWeeks' | 'payDays' | 'claimMonths'>;
const chargesFor = (pu: PayUnit): string[] => [...(PAY_UNITS.find((x) => x.label === pu)?.charges ?? CHARGE_UNITS.map((x) => x.label))];
/** A frequency's own Chargeable for: kept when it still fits, else its own count (Semesters for Semester), else the whole course. */
const payUnitChange = (v: PayVals, pu: PayUnit): Partial<PayVals> => {
  const ok = chargesFor(pu);
  if (ok.includes(v.charge.unit)) return { payUnit: pu };
  const own = ok.find((c) => c !== 'Whole course' && c.startsWith(PAY_UNITS.find((x) => x.label === pu)!.one));
  return { payUnit: pu, charge: (own ? { unit: own, n: v.charge.n ?? 1 } : { unit: CHARGE_UNITS[0].label, n: null }) as Charge };
};
const payErrors = (v: PayVals) => ({
  invoice: !v.invoiceOn ? 'Choose when GSP invoices.' : null,
  invWeeks: v.invoiceWeeks != null && !wholeIn(v.invoiceWeeks, 0, 52) ? 'A whole number of weeks, 0 to 52.' : null,
  charge: chargeNeedsN(v.charge.unit) && !(v.charge.n != null && v.charge.n > 0) ? 'How many.' : null,
  payDays: !wholeIn(v.payDays, 1, 180) ? 'A whole number from 1 to 180.' : null,
  claim: v.claimMonths != null && !wholeIn(v.claimMonths, 1, 120) ? 'A whole number of months, 1 to 120.' : null,
});
function PayFields({ idp, v, set, tried }: { idp: string; v: PayVals; set: (p: Partial<PayVals>) => void; tried: boolean }) {
  const err = payErrors(v);
  const show = (k: keyof typeof err) => (tried ? err[k] : null);
  const chargeList = chargesFor(v.payUnit);
  if (!chargeList.includes(v.charge.unit)) chargeList.push(v.charge.unit);
  return (
    <>
      <Group title="What it pays for">
        <Row>
          <Field id={`${idp}-unit`} label="Commission frequency" required hint="Paid each year, semester, trimester or term.">
            <SelectInput id={`${idp}-unit`} value={v.payUnit} onChange={(e) => set(payUnitChange(v, e.target.value as PayUnit))}>
              {options(PAY_UNITS.map((x) => x.label))}
            </SelectInput>
          </Field>
          <div className="ced__pair">
            <Field id={`${idp}-charge`} label="Chargeable for" required hint={`The choices follow the frequency (${v.payUnit.toLowerCase()}).`}>
              <SelectInput id={`${idp}-charge`} value={v.charge.unit} onChange={(e) => set({ charge: { unit: e.target.value as ChargeUnit, n: v.charge.n ?? 1 } as Charge })}>
                {options(chargeList)}
              </SelectInput>
            </Field>
            {chargeNeedsN(v.charge.unit) && (
              <Field id={`${idp}-charge-n`} label="How many" required error={show('charge')}>
                <TextInput id={`${idp}-charge-n`} inputMode="decimal" value={numText(v.charge.n)} invalid={!!show('charge')} onChange={(e) => set({ charge: { ...v.charge, n: numOf(e.target.value) } })} />
              </Field>
            )}
          </div>
        </Row>
      </Group>
      <Group title="Invoiced">
        <Row>
          <div className="ced__pair">
            {/* Jovial, 15 Dec (engineering walkthrough): no Earned on. This date is the line's date, and it's Ready to invoice from it plus the weeks */}
            <Field id={`${idp}-invoice`} label="Invoice on" required error={show('invoice')} hint="The line’s date: it’s Ready to invoice from this date plus the weeks. A student who withdraws before it isn’t paid for.">
              <SelectInput id={`${idp}-invoice`} value={v.invoiceOn ?? ''} placeholder="Choose" invalid={!!show('invoice')} onChange={(e) => set({ invoiceOn: (e.target.value || null) as InvoiceOn | null, invoiceWeeks: v.invoiceWeeks ?? 0 })}>
                {options(INVOICE_ON)}
              </SelectInput>
            </Field>
            <Field id={`${idp}-invoice-weeks`} label="Weeks after" optional error={show('invWeeks')} hint="0: on the day.">
              <TextInput id={`${idp}-invoice-weeks`} inputMode="numeric" value={numText(v.invoiceWeeks ?? 0)} invalid={!!show('invWeeks')} onChange={(e) => set({ invoiceWeeks: numOf(e.target.value) })} />
            </Field>
          </div>
        </Row>
      </Group>
      <Group title="Paid">
        <Row>
          <Field id={`${idp}-pay`} label="Pay within (days)" required error={show('payDays')} hint="After GSP’s invoice.">
            <TextInput id={`${idp}-pay`} inputMode="numeric" value={numText(v.payDays)} invalid={!!show('payDays')} onChange={(e) => set({ payDays: numOf(e.target.value) as number })} />
          </Field>
          <Field id={`${idp}-claim`} label="Invoice window (months)" optional error={show('claim')} hint="After the study period ends. Lines near or past it are flagged. Empty: no limit.">
            <TextInput id={`${idp}-claim`} inputMode="numeric" value={numText(v.claimMonths ?? null)} invalid={!!show('claim')} placeholder="No limit" onChange={(e) => set({ claimMonths: numOf(e.target.value) })} />
          </Field>
        </Row>
      </Group>
    </>
  );
}
const state = (bad: boolean, filled: boolean, optional: boolean): SecState => (bad ? 'error' : filled ? 'done' : optional ? 'none' : 'todo');

function Area({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="control iform__area">
      <textarea id={id} className="control__input" rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/** How students are counted for tiers and bonuses: the year (and an academic year's first month). */
function Counting({ idp, v, set, lead }: { idp: string; v: Pick<TermsBody, 'countedPer' | 'yearStart'>; set: (p: Partial<TermsBody>) => void; lead: string }) {
  return (
    <Row>
      <Field id={`${idp}-per`} label="Students are counted per" required hint={lead}>
        <SelectInput id={`${idp}-per`} value={v.countedPer} onChange={(e) => set({ countedPer: e.target.value as UniCountedPer })}>
          {options(UNI_COUNTED_PER)}
        </SelectInput>
      </Field>
      {v.countedPer === 'Academic year' ? (
        <Field id={`${idp}-ystart`} label="The academic year starts in" required hint="As the contract has it.">
          <SelectInput id={`${idp}-ystart`} value={String(v.yearStart || 1)} onChange={(e) => set({ yearStart: Number(e.target.value) })}>
            {MONTH_NAMES.map((m, i) => (
              <option key={m} value={String(i + 1)}>
                {m}
              </option>
            ))}
          </SelectInput>
        </Field>
      ) : (
        <span aria-hidden="true" />
      )}
    </Row>
  );
}

/** A tier's rules: counting, retrospective, per nationality, the levels it counts. Shared by University and IP terms. */
function TierRules({ idp, v, set, o }: { idp: string; v: Pick<TermsBody, 'countedPer' | 'yearStart' | 'tierRetro' | 'tierPerCountry' | 'tierCountryBy' | 'tierLevels' | 'tierCond'>; set: (p: Partial<TermsBody>) => void; o: CondOpts }) {
  return (
    <>
      <Counting idp={idp} v={v} set={set} lead="Only students GSP will be paid for count." />
      <div className="ced__toggles">
        <Toggle id={`${idp}-retro`} label="Retrospective" hint="On: the band reached sets every student’s rate in the year. Off: each student keeps the band they fell in." checked={v.tierRetro} onChange={(tierRetro) => set({ tierRetro })} />
        <Toggle id={`${idp}-country`} label="Counted per country" hint="On: students of each country are counted on their own." checked={v.tierPerCountry} onChange={(tierPerCountry) => set({ tierPerCountry })} />
      </div>
      {/* Jovial, 15 Dec: keep both, the student's nationality or where they live now */}
      {v.tierPerCountry && (
        <Field id={`${idp}-countryby`} label="Country by" required>
          <Segmented id={`${idp}-countryby`} label="Country by" value={v.tierCountryBy ?? COUNTRY_BY[0]} options={COUNTRY_BY} labels={{ Nationality: 'Student’s nationality', 'Current country': 'Student’s current country' }} onChange={(tierCountryBy: CountryBy) => set({ tierCountryBy })} />
        </Field>
      )}
      {/* Jovial, 18 Dec: which students the tier counts, as conditions picked from Add a condition (not only levels) */}
      <div>
        <p className="cform__label">Students in the tier</p>
        <CondEditor
          id={`${idp}-tcond`}
          value={{ ...(v.tierCond ?? {}), ...(v.tierLevels.length ? { levels: v.tierLevels } : {}) }}
          onChange={(c) => {
            const { levels, ...rest } = c;
            set({ tierLevels: (levels ?? []) as Level[], tierCond: Object.keys(rest).length ? rest : undefined });
          }}
          o={o}
        />
      </div>
    </>
  );
}

/** The contract (A1): no upload here; it's kept with the institution partner, in its Documents. */
/**
 * The agreement's dates, read-only (Suman, 7 Dec): from the institution partner's New agreement and Renewal documents,
 * the same dates the engine holds enrolments against. Changed only on the partner's Documents.
 */
const andList = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

function AgreementDates({ ip }: { ip?: string }) {
  const p = ip ? samplePartners().find((x) => x.id === ip) : undefined;
  const a = p ? agreementOf(p) : null;
  // 21 Dec (R845): no agreement yet is said once, under the contract (AgreementDocs)
  if (!p || !a) return null;
  const dated = p.docs.filter((d) => DATED.includes(d.type) && d.start);
  const first = dated.map((d) => d.start).sort()[0];
  const renewed = dated.filter((d) => d.type === 'Renewal').map((d) => d.start).sort().slice(-1)[0];
  const rows: [string, string][] = [
    ['Agreement from', dateText(first)],
    ['Ends', a.perpetual ? PERPETUAL : dateText(a.end)],
    ['Last renewed', renewed ? dateText(renewed) : 'Not renewed yet'],
    ['Today', agreementState(p)],
  ];
  return (
    <dl className="ced__agr" aria-label="Agreement dates, from the institution partner’s documents">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Jovial, 16 Dec (items 25, 26): the institution partner's agreements and renewals, newest first, each with Preview and
 * Download, in place of one "Preview contract" button. Which documents count comes from the data module (`DATED`: the
 * kinds that carry the agreement's dates), never a list here; the files are the partner's own Documents.
 */
function AgreementDocs({ ip, uni }: { ip?: string; uni: string }) {
  const [open, setOpen] = useState<PartnerDoc | null>(null);
  const p = ip ? samplePartners().find((x) => x.id === ip) : undefined;
  if (!p) return null;
  const list = p.docs.filter((d) => DATED.includes(d.type)).sort((a, b) => (b.start || b.added).localeCompare(a.start || a.added) || b.added.localeCompare(a.added));
  // 21 Dec (R845): terms can be set before the IP is live, with no agreement on file yet
  if (!list.length) return <p className="ced__docs ced__agrnone">{p.name} has no agreement yet.</p>;
  const ref = (d: PartnerDoc) => ({ name: `${uni}: ${d.type}`, file: d.file });
  return (
    <div className="ced__agrdocs">
      <p className="ced__agrdocsh">
        {DATED.join(' and ')} documents <span className="num">({list.length})</span>
      </p>
      <ul aria-label={`${p.name}’s ${DATED.join(' and ')} documents, newest first`}>
        {list.map((d) => (
          <li key={d.id} className="ced__agrdoc">
            <Icon name="file" size={16} />
            <span className="ced__agrdoct">
              <button type="button" className="btn btn--link ced__agrdocn" onClick={() => setOpen(d)}>
                {d.file}
              </button>
              <span className="ced__docs">
                {d.type} · <span className="num">{d.start ? `From ${dateText(d.start)}` : `Added ${dateText(d.added)}`}</span>
              </span>
            </span>
            <span className="ced__agrdoca">
              <button type="button" className="icon-btn" aria-label={`Preview ${d.file}`} title="Preview" onClick={() => setOpen(d)}>
                <Icon name="eye" size={18} />
              </button>
              <button type="button" className="icon-btn" aria-label={`Download ${d.file}`} title="Download" onClick={() => downloadDoc(ref(d))}>
                <Icon name="download" size={18} />
              </button>
            </span>
          </li>
        ))}
      </ul>
      {open && <PreviewSheet d={ref(open)} open onClose={() => setOpen(null)} />}
    </div>
  );
}

function ContractNote({ ip, uni }: { ip?: string; uni: string }) {
  return (
    <div className="ced__doc">
      <span className="ced__docic" aria-hidden="true">
        <Icon name="doc" size={18} />
      </span>
      <div className="ced__doct">
        <p className="ced__docn">The contract</p>
        <p className="ced__docs">{ip ? `Kept with ${ipName(ip)}, in its Documents, with each version’s dates.` : 'Kept with the university’s institution partner, in its Documents.'}</p>
        <AgreementDates ip={ip} />
      </div>
      {/* Jovial with engineering, 21 Dec (R845): the IP's agreement to preview and download here; no link away */}
      <AgreementDocs ip={ip} uni={uni} />
    </div>
  );
}

/* ---------- University terms ---------- */

type TermsDraft = Omit<TermsBody, 'trigger' | 'payDays' | 'feeBasis'> & { uni: string; trigger: Trigger | ''; payDays: number | null; feeBasis: FeeBasis | '' };
const blankTerms = (uni = ''): TermsDraft => ({
  uni,
  currency: '',
  rates: {},
  // Jovial, 15 Dec (engineering walkthrough): Gross or Net is chosen, not assumed
  feeBasis: '',
  fixed: {},
  rateRows: [],
  trigger: '',
  triggerWeeks: null,
  invoiceOn: null,
  invoiceWeeks: null,
  payUnit: PAY_UNITS[0].label,
  charge: { unit: CHARGE_UNITS[1].label, n: 1 },
  payDays: 30,
  cap: null,
  bands: [],
  countedPer: 'Calendar year',
  yearStart: 1,
  tierRetro: true,
  tierPerCountry: false,
  tierLevels: [],
  bandBonuses: [],
  promos: [],
  addl: [],
  bonus: [],
  notes: '',
});
/** What a saved record's body is, without its keys and stamps. */
const termsBody = <T extends object>(t: T): TermsBody => {
  const { uni: _u, created: _c, updated: _p, earlier: _e, ...b } = t as T & { uni?: string; created?: unknown; updated?: unknown; earlier?: unknown };
  return b as unknown as TermsBody;
};

/**
 * Add and Edit University terms. `seed`: an earlier version's terms, opened to restore as a new version.
 * Saving an edit shows its effect first (D15), with what changed.
 */
export function TermsForm({ open, uni: editUni, preset, seed, me, extra, onClose, onSaved, onVersions }: { open: boolean; uni: string | null; preset?: string; seed?: { body: TermsBody; n: number }; me: string; extra?: Enrolment[]; onClose: () => void; onSaved: (uni: string) => void; onVersions?: () => void }) {
  const s = useComm();
  const was = editUni ? s.terms.find((t) => t.uni === editUni) : undefined;
  const [v, setV] = useState<TermsDraft>(blankTerms);
  const [tried, setTried] = useState(false);
  const [kinds, setKinds] = useState<Partial<Record<Level, 'pct' | 'amt'>>>({});
  // Jovial, 16 Dec: promotions, additional commission and bonus schemes edited as one list, Extra commission, in its own order
  const [extras, setExtras] = useState<Extra[]>([]);
  const { ask, dialog } = useAsk();
  // Q41 (Jovial, 10 Nov): an edit applies from a date (intake start); earlier intakes keep the version before
  const [from, setFrom] = useState(todayIso());
  const dirty = useDirty(open, { v, from });
  useEffect(() => {
    if (!open) return;
    // QA r3 (B1): Restore copies the whole version, field by field: nothing of the current terms is kept but the contract file
    const loaded: TermsDraft = was ? (seed ? { ...blankTerms(was.uni), ...seed.body, contract: seed.body.contract ?? was.contract } : { ...blankTerms(), ...was }) : blankTerms(preset ?? '');
    // Jovial, 15 Dec: no Earned on; terms saved with one are read back as their Invoice on
    const io = was ? invoiceOnOf(loaded as TermsBody) : { on: null, weeks: null };
    setV({ ...loaded, invoiceOn: io.on, invoiceWeeks: io.weeks });
    setExtras(toExtras(loaded));
    setTried(false);
    setKinds({});
    setFrom(was ? nv.initial : todayIso());
  }, [open, editUni, preset, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<TermsDraft>) => setV((x) => ({ ...x, ...p }));
  const tier = (p: Partial<TermsBody>) => set(p as Partial<TermsDraft>);
  const lastFrom = was ? [...was.earlier].map((x) => x.until).sort().pop() ?? '' : '';
  const vs = was ? termsVersions(was) : [];
  // QA r3 (B2): one rule for the day a version starts, in the four editors (words.ts)
  const nv = nextVersion({ latest: lastFrom, count: vs.length, today: todayIso(), backdate: true });
  const all = ctxUnis();
  const pool = all.filter((x) => !s.terms.some((t) => t.uni === x.id));
  const u = all.find((x) => x.id === v.uni);
  const home = u ? CURRENCY[u.country as keyof typeof CURRENCY] : '';
  const cur = v.currency || home;
  // Jovial, 15 Dec 13:08: every line must have an AUD rate, so terms pay only in a currency Admin › Currency Exchange has
  const fxCodes = ['AUD', ...(sampleFx()[0]?.rows ?? []).map((r) => r.code)];
  // Jovial with engineering, 21 Dec (R846): the currencies are the universities' own (from their countries), the
  // university's first and picked by default; one with no rate in Admin › Currency Exchange is still refused on save
  const uniCodes = [...new Set(all.map((x) => CURRENCY[x.country as keyof typeof CURRENCY]).filter(Boolean))].sort();
  const codes = [...new Set([...(home ? [home] : []), ...uniCodes, ...(v.currency ? [v.currency] : [])])];
  const drafted = (Object.keys({ ...v.rates, ...v.fixed }) as Level[]).filter((l) => v.rates[l] !== undefined || v.fixed[l] !== undefined);
  // Jovial, 14 Dec: every program level Admin has on (not only the university's courses' levels), and any already priced
  const levels = v.uni ? [...new Set([...levelsOf(v.uni), ...drafted])] : [];
  const o = condOpts(v.uni ? [v.uni] : null, levels.length ? levels : commLevels(), s.settings.regionGroups, todayIso(), was ? from : undefined);
  const groupTier = s.groups.find((g) => g.members.includes(v.uni) && g.bands.length);
  // Jovial, 10 Dec: Chargeable for follows the commission frequency (PAY_UNITS' charges)
  // Jovial, 16 Dec: the first payment terms' levels: as saved, else every level not in another set
  const otherLevels = (v.payByLevel ?? []).flatMap((p) => p.levels);
  const baseLevels = (v.payLevels ?? levels).filter((l) => !otherLevels.includes(l));
  const kindOf = (l: Level) => kinds[l] ?? (v.fixed[l] != null ? 'amt' : 'pct');
  const priced = levels.filter((l) => (kindOf(l) === 'amt' ? v.fixed[l] : v.rates[l]) != null);
  // Jovial, 18 Dec (Q9): every program level needs a rate, even one the university has no course at today
  const taught = v.uni ? commLevels() : [];

  const err = {
    uni: !v.uni ? 'Choose the university.' : null,
    cur: v.uni && !fxCodes.includes(cur) ? `${cur} has no rate in Admin › Currency Exchange. Add it there first, or choose another currency.` : null,
    basis: !v.feeBasis ? 'Choose Gross or Net tuition.' : null,
    // Jovial, 15 Dec (engineering walkthrough): every program level has a rate or an amount, more than 0
    // (Jovial, 18 Dec: every level Admin has switched on, taught or not)
    rates: taught.length && taught.some((l) => !priced.includes(l)) ? `Every program level needs a rate or an amount, more than 0: enter one for ${andList(taught.filter((l) => !priced.includes(l)))}.` : !priced.length && !v.rateRows.length ? 'Enter a rate or an amount for at least one level.' : levels.some((l) => v.rates[l] != null && !(v.rates[l]! > 0 && v.rates[l]! <= 100)) ? 'Rates are numbers from 0 to 100.' : levels.some((l) => v.fixed[l] != null && !(v.fixed[l]! > 0)) ? 'Amounts are more than 0.' : null,
    // Jovial, 14 Dec: a rate by year needs year 1 (the level's rate) and every later year it lists
    years: Object.entries(v.yearRates ?? {}).some(([l, ys]) => ys?.length && v.rates[l as Level] == null) ? 'Enter year 1’s rate for a level paid by year.' : Object.values(v.yearRates ?? {}).some((ys) => ys?.some((y) => !(y >= 0 && y <= 100))) ? 'Enter each year’s rate, from 0 to 100.' : null,
    cap: v.cap != null && !(v.cap > 0) ? 'An amount more than 0, or empty for no cap.' : null,
    rows: v.rateRows.map(rateRowBad).find(Boolean) ?? null,
    ...payErrors({ ...v, payDays: v.payDays ?? NaN } as PayVals),
    // Jovial, 16 Dec: each set of levels with its own "When GSP is paid" is complete, and no level is in two
    levelPay: levels.some((l) => !baseLevels.includes(l) && !otherLevels.includes(l)) ? `Every program level needs payment terms: ${levels.filter((l) => !baseLevels.includes(l) && !otherLevels.includes(l)).join(', ')}.` : (v.payByLevel ?? []).some((p) => !p.levels.length) ? 'Choose the levels for each set of payment terms.' : (v.payByLevel ?? []).some((p) => Object.values(payErrors(p)).some(Boolean)) ? 'Complete the payment terms for each set of levels.' : new Set((v.payByLevel ?? []).flatMap((p) => p.levels)).size < (v.payByLevel ?? []).reduce((n, p) => n + p.levels.length, 0) ? 'A level can be in one set of payment terms only.' : null,
    gst: v.gst != null && !(v.gst >= 0 && v.gst <= 100) ? 'A number from 0 to 100.' : null,
    bands: v.bands.length ? bandsError(v.bands) : null,
    bandBonuses: v.bandBonuses.map((b) => bandBonusBad(b, v.bands.length)).find(Boolean) ?? null,
    extras: extras.map((x) => extraBad(x)).find(Boolean) ?? null,
    from: was ? nv.error(from) : !from ? 'Choose the first intake these terms apply to.' : null,
  };
  const show = (k: keyof typeof err) => (tried ? err[k] : null);
  const bad = (...ks: (keyof typeof err)[]) => tried && ks.some((k) => !!err[k]);
  // QA r3 (S11): a section with something still to fill in isn't ticked done, before Save as after
  const st = (filled: boolean, optional: boolean, ...ks: (keyof typeof err)[]): SecState => (bad(...ks) ? 'error' : filled ? (ks.some((k) => !!err[k]) ? 'todo' : 'done') : optional ? 'none' : 'todo');

  const body = (): TermsBody => ({
    ...termsBody(v),
    // a rate by year only for levels still priced as a rate (none: no key, so an untouched version saves unchanged)
    yearRates: (() => {
      const ys = Object.fromEntries(Object.entries(v.yearRates ?? {}).filter(([l, x]) => x?.length && v.rates[l as Level] != null));
      return Object.keys(ys).length ? ys : undefined;
    })(),
    currency: v.currency || undefined,
    feeBasis: v.feeBasis as FeeBasis,
    // Jovial, 15 Dec: Invoice on dates the line too (the engine's earned-on date comes from it)
    ...triggerOf(v.invoiceOn!, v.invoiceWeeks ?? 0),
    invoiceOn: v.invoiceOn,
    invoiceWeeks: v.invoiceWeeks ?? 0,
    charge: chargeNeedsN(v.charge.unit) ? v.charge : { unit: v.charge.unit, n: null },
    payDays: v.payDays!,
    // Jovial, 16 Dec: levels paid differently, each with its own dates (from its Invoice on); none: no key
    payLevels: (v.payByLevel ?? []).length ? baseLevels : undefined,
    ...((v.payByLevel ?? []).length ? { payByLevel: v.payByLevel!.map((p) => ({ ...p, ...triggerOf(p.invoiceOn!, p.invoiceWeeks ?? 0), invoiceWeeks: p.invoiceWeeks ?? 0, charge: chargeNeedsN(p.charge.unit) ? p.charge : { unit: p.charge.unit, n: null } })) } : { payByLevel: undefined }),
    promos: v.promos.map((p) => ({ ...p, name: p.name.trim(), cond: cleanCond(p.cond) })),
    bonus: v.bonus.map((b) => ({ ...b, name: b.name.trim(), cond: cleanCond(b.cond) })),
    addl: v.addl.map((a) => ({ ...a, desc: a.desc.trim(), cond: cleanCond(a.cond) })),
    notes: v.notes.trim(),
  });
  const changes = useMemo(() => (was && open ? diffWords(termsWords(termsBody(was), was.currency || home), termsWords(body(), cur)) : []), [was, v, open]); // eslint-disable-line react-hooks/exhaustive-deps
  // saving on the day of a version that hasn't started replaces it; back to the version before, it's withdrawn
  // the same terms as the version before, in words (what Finance reads): the same-day version is withdrawn
  const kind: SaveKind = !was || !nv.replaces(from) ? 'new' : vs.length > 1 && open && !diffWords(termsWords(vs[vs.length - 2].body, vs[vs.length - 2].body.currency || home), termsWords(body(), cur)).length ? 'withdrawn' : 'replaced';

  const setLevel = (l: Level, kind: 'pct' | 'amt', n: number | null) => {
    const rates = { ...v.rates };
    const fixed = { ...v.fixed };
    delete rates[l];
    delete fixed[l];
    if (n !== null && !Number.isNaN(n)) (kind === 'amt' ? fixed : rates)[l] = n;
    // a fixed amount has no rate by year
    const yearRates = { ...(v.yearRates ?? {}) };
    if (kind === 'amt') delete yearRates[l];
    set({ rates, fixed, yearRates });
  };
  /** Jovial, 14 Dec: year 2 on of a level's rate by year; [] turns it off. */
  const setYears = (l: Level, ys: number[] | null) => {
    const yearRates = { ...(v.yearRates ?? {}) };
    if (ys) yearRates[l] = ys;
    else delete yearRates[l];
    set({ yearRates });
  };

  const save = () => {
    setTried(true);
    if (Object.values(err).some(Boolean)) return;
    const t = { ...body(), uni: v.uni };
    const commit = () => {
      saveTerms(t, me, from, kind === 'withdrawn');
      onSaved(v.uni);
    };
    if (!was) return commit();
    if (!changes.length) return onClose();
    // D15: see the effect first; a back-dated edit re-prices lines not yet invoiced, and kept lines get Adjustment lines
    const fx = termsEffect(t, from, me, extra);
    const none = !fx.repriced && !fx.adjusted && !fx.added;
    ask(
      versionAskTitle(kind, n, from),
      versionAskOk(kind),
      <VersionConfirm
        kind={kind}
        n={n}
        changes={changes}
        effect={
          none ? (
            <p>Nothing moves: no enrolment of this university’s with an intake from {dayText(from)} is priced differently.</p>
          ) : (
            <p>
              {plural(fx.repriced, 'line')} not yet invoiced re-priced, {plural(fx.adjusted, 'kept line')} with an Adjustment line{fx.added ? `, ${plural(fx.added, 'new line')}` : ''}. University → GSP changes by {money(Math.round(fx.change * 100) / 100, fx.currency)}. RP lines follow.
            </p>
          )
        }
      />,
      commit,
    );
  };

  const n = was ? nv.number(from) : 1;
  const start = was ? lastFrom || null : null;
  const secs: SecInfo[] = [
    { id: 'uni', title: 'University', summary: u ? `${u.name} · ${cur}` : 'Choose the university', state: st(!!u, false, 'uni') },
    { id: 'earn', title: 'What GSP earns', summary: priced.length ? `${priced.length} of ${plural(levels.length, 'level')} priced${v.cap ? `, cap ${money(v.cap, cur)}` : ''}` : 'Rates by level', state: st(priced.length > 0 && !!v.feeBasis, false, 'basis', 'rates', 'cap') },
    { id: 'rows', title: 'Exceptions', summary: v.rateRows.length ? plural(v.rateRows.length, 'exception') : 'None', state: st(v.rateRows.length > 0, true, 'rows'), optional: true },
    { id: 'pay', title: 'When GSP is paid', summary: v.invoiceOn ? `Invoiced on ${v.invoiceOn.toLowerCase()}${v.invoiceWeeks ? ` + ${plural(v.invoiceWeeks, 'week')}` : ''} · ${v.payDays ?? '–'} days` : 'When it’s invoiced and paid', state: st(!!v.invoiceOn, false, 'invoice', 'invWeeks', 'charge', 'payDays', 'claim', 'gst') },
    { id: 'tiers', title: 'Volume tiers', summary: v.bands.length ? (bandsError(v.bands) ? plural(v.bands.length, 'band') : bandsText(v.bands, '%', cur)) : 'None', state: st(v.bands.length > 0, true, 'bands', 'bandBonuses'), optional: true },
    { id: 'extra', title: 'Extra commission', summary: extras.length ? extras.map((x) => x.name || 'Unnamed').join(', ') : 'None', state: st(extras.length > 0, true, 'extras'), optional: true },
    { id: 'notes', title: 'Notes', summary: v.notes.trim() ? v.notes.trim() : 'None', state: state(false, !!v.notes.trim(), true), optional: true },
  ];
  const sec = (id: string) => secs.find((x) => x.id === id)!;

  return (
    <>
      <EditorSheet
        open={open}
        title={was ? `${uniName(v.uni)}’s terms` : 'Add University terms'}
        sub={seed ? `Restoring version ${seed.n}’s terms as a new version. Check them, pick the date, and save.` : was ? 'What the university pays GSP. Your changes make a new version from the date you pick.' : 'What the university pays GSP, as its contract says. University, What GSP earns and When GSP is paid are needed; the rest are there when the contract has them.'}
        secs={secs}
        onClose={onClose}
        dirty={dirty}
        onSave={save}
        saveLabel={was ? 'Save version' : 'Save'}
        footNote={was ? (changes.length ? `${plural(changes.length, 'change')} from version ${vs.length}` : 'No changes yet') : undefined}
        lead={
          !was ? (
            // Jovial, 14 Dec: first terms say from which intake they apply, as a later version does
            <Field id="cut-from" label="Applies from" required error={show('from')} hint="The first intake the contract covers. Students starting before it have no terms (No terms).">
              <DateInput id="cut-from" value={from} invalid={!!show('from')} onChange={({ target: { value: v } }) => setFrom(v)} />
            </Field>
          ) : (
            <VersionLead n={n} replaces={nv.replaces(from)} since={sinceText(vs.length, start, nv.replaces(from), 'Intakes')} onVersions={was.earlier.length ? onVersions : undefined}>
              <Field id="cut-from" label="Applies from" required error={show('from')} hint={nv.hint(from)}>
                <DateInput id="cut-from" value={from} invalid={!!show('from')} onChange={({ target: { value: v } }) => setFrom(v)} />
              </Field>
            </VersionLead>
          )
        }
      >
        <ESection id="uni" title="University" lead="Whose terms these are, and the currency they pay in." info={sec('uni')}>
          <Row>
            <Field id="cut-uni" label="University" required error={show('uni')}>
              {was ? (
                <p className="ced__static">{uniName(v.uni)}</p>
              ) : (
                <SearchPick id="cut-uni" label="Universities with no terms yet" placeholder="Search universities" value={v.uni} invalid={!!show('uni')} options={pool.map((x) => ({ value: x.id, label: x.name, note: x.country }))} onChange={(id) => set({ uni: id, rates: {}, fixed: {}, rateRows: [] })} />
              )}
            </Field>
            <Field id="cut-cur" label="Currency" required error={tried ? err.cur : null} hint={home ? `${home} is ${u?.country}’s. Change it when the contract pays in another.` : 'The university’s country’s, unless the contract says otherwise.'}>
              <SelectInput id="cut-cur" value={cur} disabled={!v.uni} onChange={(e) => set({ currency: e.target.value === home ? '' : e.target.value })}>
                {options(codes)}
              </SelectInput>
            </Field>
          </Row>
          {v.uni && <ContractNote ip={u?.ip} uni={uniName(v.uni)} />}
        </ESection>

        <ESection id="earn" title="What GSP earns" lead="The base commission on each student, by program level: a rate, or a fixed amount. Every level needs one." info={sec('earn')} error={bad('basis', 'rates', 'cap', 'years')}>
          <Field id="cut-basis" label="Rates are on" required error={show('basis')}>
            <Segmented id="cut-basis" label="Rates are on" value={v.feeBasis as FeeBasis} options={FEE_BASES} labels={FEE_BASIS_LABEL} onChange={(feeBasis: FeeBasis) => set({ feeBasis })} />
          </Field>
          {show('rates') && <ErrorText id="cut-rates-error">{show('rates')}</ErrorText>}
          {levels.length ? (
            <div className="ced__levels" role="group" aria-label="Commission by program level">
              {levels.map((l) => {
                const k = kindOf(l);
                const i = levels.indexOf(l);
                const ys = v.yearRates?.[l];
                return (
                  <div key={l} className={`ced__level${ys ? ' ced__level--years' : ''}`}>
                    <span className="ced__lhead">
                      <label className="ced__lname" htmlFor={`cut-rate-${i}`}>
                        {l}
                        {ys && <span className="ced__lyear">Year 1</span>}
                      </label>
                      {k === 'pct' && !ys && (
                        <button type="button" className="btn btn--link ced__lby" id={`cut-byyear-${i}`} onClick={() => setYears(l, [NaN])}>
                          Set rate by year
                        </button>
                      )}
                    </span>
                    <UnitInput
                      id={`cut-rate-${i}`}
                      label={l}
                      unit={k}
                      cur={cur}
                      value={(k === 'amt' ? v.fixed[l] : v.rates[l]) ?? null}
                      invalid={!!show('rates')}
                      onUnit={(nk) => {
                        setKinds((m) => ({ ...m, [l]: nk }));
                        setLevel(l, nk, (k === 'amt' ? v.fixed[l] : v.rates[l]) ?? null);
                      }}
                      onValue={(x) => setLevel(l, k, x)}
                    />
                    {ys && (
                      <div className="ced__years" role="group" aria-label={`${l}: rate by year of the course`}>
                        {ys.map((y, j) => (
                          <div key={j} className="ced__year">
                            <label className="ced__lname" htmlFor={`cut-year-${i}-${j + 2}`}>
                              Year {j + 2}
                            </label>
                            <span className="ced__yin">
                              <UnitInput id={`cut-year-${i}-${j + 2}`} label={`${l}, year ${j + 2}`} unit="pct" cur={cur} value={Number.isNaN(y) ? null : y} invalid={!!show('years')} onUnit={() => undefined} onValue={(x) => setYears(l, ys.map((z, m) => (m === j ? x ?? NaN : z)))} fixedUnit />
                              <button type="button" className="icon-btn" aria-label={`Remove ${l} year ${j + 2}`} onClick={() => setYears(l, ys.length > 1 ? ys.filter((_, m) => m !== j) : null)}>
                                <Icon name="close" size={16} />
                              </button>
                            </span>
                          </div>
                        ))}
                        <button type="button" className="btn btn--link ced__lby" onClick={() => setYears(l, [...ys, NaN])}>
                          Add year {ys.length + 2}
                        </button>
                        {show('years') && <ErrorText id={`cut-years-error-${i}`}>{show('years')}</ErrorText>}
                        <p className="ced__yhint">A later year pays the last rate here. Chargeable for decides how many years are paid.</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="ced__empty">Choose the university to see the program levels.</p>
          )}
          <Row>
            <Field id="cut-cap" label={`Cap per student${cur ? ` (${cur})` : ''}`} optional error={show('cap')} hint="The most GSP earns per student over the whole course: course commission and Tier bonus, every year. Additional commission isn’t capped.">
              <TextInput id="cut-cap" inputMode="decimal" value={numText(v.cap)} invalid={!!show('cap')} placeholder="No cap" onChange={(e) => set({ cap: numOf(e.target.value) })} />
            </Field>
          </Row>
        </ESection>

        <ESection id="rows" title="Exceptions" optional filled={v.rateRows.length > 0} error={bad('rows')} addLabel="Add exception" info={sec('rows')} lead="A different rate or amount for some students: a level, course or campus, where they’re from, an intake. The most specific one that matches wins.">
          <RateRowsEditor id="cut-rows" rows={v.rateRows} onChange={(rateRows) => set({ rateRows })} o={o} cur={cur} tried={tried} />
        </ESection>

        <ESection id="pay" title="When GSP is paid" lead="When GSP invoices each study period’s commission, and how long the university has to pay." info={sec('pay')} error={bad('invoice', 'invWeeks', 'charge', 'payDays', 'claim', 'gst', 'levelPay')}>
          {/* Jovial, 16 Dec: payment terms are sets of program levels: the first has every level to start with; Add payment
              terms for levels paid differently (a level picked there leaves the first set) */}
          <RuleList id="cut-paylv" empty="" add="Add payment terms" onAdd={() => set({ payByLevel: [...(v.payByLevel ?? []), { id: newRowId('pl'), levels: [], payUnit: v.payUnit, charge: v.charge, trigger: v.trigger || 'Census date', triggerWeeks: v.triggerWeeks, invoiceOn: v.invoiceOn ?? null, invoiceWeeks: v.invoiceWeeks ?? 0, payDays: (v.payDays ?? 30) as number, claimMonths: v.claimMonths ?? null }] })} error={tried ? err.levelPay : null}>
            {[
              <div key="base" className="crule">
                <div className="crule__head"><span className="crule__title">Payment terms 1</span></div>
                <Field id="cut-paylv-levels-base" label="Program levels" required className="crule__wide" hint="Every level starts here. Add payment terms for levels paid differently.">
                  <MultiPick id="cut-paylv-levels-base" label="Program levels" value={baseLevels} options={levels.filter((l) => !otherLevels.includes(l))} onChange={(x) => set({ payLevels: x as Level[] })} empty="Choose levels" />
                </Field>
                <PayFields idp="cut" v={{ ...v, payDays: v.payDays as number }} set={(p) => set(p as Partial<TermsDraft>)} tried={tried} />
              </div>,
              ...(v.payByLevel ?? []).map((p, i) => {
                const up = (x: Partial<PayTerms>) => set({ payByLevel: (v.payByLevel ?? []).map((q, j) => (j === i ? { ...q, ...x } : q)) });
                const taken = (v.payByLevel ?? []).filter((_, j) => j !== i).flatMap((q) => q.levels);
                return (
                  <RuleCard key={p.id} title={`Payment terms ${i + 2}`} removeLabel={`Remove payment terms ${i + 2}`} onRemove={() => set({ payByLevel: (v.payByLevel ?? []).filter((_, j) => j !== i), payLevels: [...baseLevels, ...p.levels] })}>
                    <Field id={`cut-paylv-levels-${i}`} label="Program levels" required className="crule__wide">
                      <MultiPick id={`cut-paylv-levels-${i}`} label="Program levels" value={p.levels} options={levels.filter((l) => !taken.includes(l))} onChange={(x) => {
                        const picked = x as Level[];
                        // a level picked here leaves the first set; one unticked goes back to it
                        const back = p.levels.filter((l) => !picked.includes(l));
                        set({ payByLevel: (v.payByLevel ?? []).map((q, j) => (j === i ? { ...q, levels: picked } : q)), payLevels: [...baseLevels.filter((l) => !picked.includes(l)), ...back] });
                      }} empty="Choose levels" />
                    </Field>
                    <div className="crule__wide">
                      <PayFields idp={`cut-paylv-${i}`} v={p} set={(x) => up(x as Partial<PayTerms>)} tried={tried} />
                    </div>
                  </RuleCard>
                );
              }),
            ]}
          </RuleList>
          <Group title="GST">
            <Row>
              {/* R202 (Jovial, 27 Nov): GST per university, by default its country's rate from Settings */}
              <Field id="cut-gst" label="GST (%)" optional error={show('gst')} hint={`Empty: ${u ? `${u.country}’s ${s.settings.gst?.[u.country as keyof typeof s.settings.gst] ?? 0}%` : 'the country’s rate'}, from Settings.`}>
                <TextInput id="cut-gst" inputMode="decimal" value={numText(v.gst ?? null)} invalid={!!show('gst')} onChange={(e) => set({ gst: numOf(e.target.value) })} />
              </Field>
            </Row>
          </Group>
        </ESection>

        <ESection id="tiers" title="Volume tiers" optional filled={v.bands.length > 0} error={bad('bands', 'bandBonuses')} addLabel="Add tiers" info={sec('tiers')} lead={`A higher rate, or an amount, once GSP enrols more students with this university. The part above the base is its own Tier bonus line, GSP’s alone.${groupTier ? ` ${groupTier.name}’s IP tier also counts these students, on its own line.` : ''}`}>
          <Field id="cut-bands" label="Bands" required error={show('bands')}>
            <BandsEditor id="cut-bands" bands={v.bands} cur={cur} invalid={!!show('bands')} onChange={(bands: Band[]) => set({ bands })} />
          </Field>
          {v.bands.length > 0 && <TierRules idp="cut" v={v} set={tier} o={o} />}
          {v.bands.length > 0 && (
            <Group title="Band bonuses">
              <BandBonusEditor id="cut-bb" items={v.bandBonuses} bands={v.bands.length} onChange={(bandBonuses) => set({ bandBonuses })} cur={cur} tried={tried} />
            </Group>
          )}
        </ESection>

        {/* Jovial, 16 Dec: one section for promotions, additional commission and bonus schemes, added any number of times; never shared with RPs */}
        <ESection id="extra" title="Extra commission" optional filled={extras.length > 0} error={bad('extras')} addLabel="Add extra commission" info={sec('extra')} lead="Anything the university pays GSP beyond the base commission: a promotion, an additional commission, a bonus. GSP’s alone: never shared with RPs, and never capped.">
          {/* Jovial, 18 Dec: no "Students are counted per" here: each milestone or tier extra asks its own Counted per */}
          <ExtrasEditor
            id="cut-extra"
            items={extras}
            onChange={(xs) => {
              setExtras(xs);
              set(fromExtras(xs));
            }}
            o={o}
            cur={cur}
            tried={tried}
            countedLabel={v.countedPer}
          />
        </ESection>

        <ESection id="notes" title="Notes" optional autoAdd={false} filled={!!v.notes.trim()} addLabel="Add notes" info={sec('notes')} lead="Shown on the university’s Commission tab.">
          <Field id="cut-notes" label="Notes" optional>
            <Area id="cut-notes" value={v.notes} onChange={(notes) => set({ notes })} />
          </Field>
        </ESection>
      </EditorSheet>
      {dialog}
    </>
  );
}

/* ---------- IP terms ---------- */

type GroupDraft = Omit<UniGroup, 'created' | 'updated' | 'earlier'>;
const blankGroup = (): GroupDraft => ({ id: '', ip: '', name: '', members: [], bands: [], countedPer: 'Calendar year', yearStart: 1, tierRetro: true, tierPerCountry: false, tierLevels: [], bandBonuses: [], bonus: [], notes: '' });
const groupBody = (g: GroupDraft | UniGroup): GroupTerms => ({ members: g.members, bands: g.bands, countedPer: g.countedPer, yearStart: g.yearStart, tierRetro: g.tierRetro, tierPerCountry: g.tierPerCountry, tierCountryBy: g.tierCountryBy, tierLevels: g.tierLevels, tierCond: g.tierCond, bandBonuses: g.bandBonuses, bonus: g.bonus, notes: g.notes });

/** Add and Edit IP terms (Q56; 16 Nov an institution partner): some or all of its universities counted together for a tier and GSP's bonus schemes; an edit is a new version from a date. */
export function GroupForm({ open, edit, seed, me, onClose, onSaved, onVersions }: { open: boolean; edit: UniGroup | null; seed?: { body: GroupTerms; n: number }; me: string; onClose: () => void; onSaved: (name: string) => void; onVersions?: () => void }) {
  const s = useComm();
  const [v, setV] = useState<GroupDraft>(blankGroup);
  const [tried, setTried] = useState(false);
  const [from, setFrom] = useState(todayIso());
  const [extras, setExtras] = useState<Extra[]>([]);
  const dirty = useDirty(open, { v, from });
  const { ask, dialog } = useAsk();
  const lastFrom = edit ? [...(edit.earlier ?? [])].map((x) => x.until).sort().pop() ?? '' : '';
  const vs = edit ? versionsOf<GroupTerms>(groupBody(edit), edit.earlier) : [];
  const nv = nextVersion({ latest: lastFrom, count: vs.length, today: todayIso(), backdate: true });
  useEffect(() => {
    if (!open) return;
    // QA r3 (B1): Restore copies the whole version
    const g = edit ? { ...blankGroup(), id: edit.id, ip: edit.ip, name: edit.name, ...groupBody(edit), ...(seed?.body ?? {}) } : blankGroup();
    setV(g);
    setExtras(toExtras({ bonus: g.bonus }));
    setTried(false);
    setFrom(edit ? nv.initial : todayIso());
  }, [open, edit, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<GroupDraft>) => setV((x) => ({ ...x, ...p }));
  const unis = ctxUnis();
  const usedIps = new Set(s.groups.filter((g) => g.id !== v.id).map((g) => g.ip));
  const ipIds = [...new Set(unis.map((x) => x.ip).filter((x): x is string => !!x))].filter((ip) => !usedIps.has(ip) && unis.filter((x) => x.ip === ip).length >= 2).sort((a, b) => ipName(a).localeCompare(ipName(b)));
  const ipUnis = unis.filter((x) => v.ip && x.ip === v.ip);
  const o = condOpts(v.members.length ? v.members : null, commLevels(), s.settings.regionGroups, todayIso(), edit ? from : undefined);
  const cur = (() => {
    const cs = [...new Set(v.members.map((m) => s.terms.find((t) => t.uni === m)?.currency || CURRENCY[unis.find((x) => x.id === m)?.country as keyof typeof CURRENCY]).filter(Boolean))];
    return cs.length === 1 ? cs[0]! : '';
  })();
  const err = {
    ip: !v.ip ? 'Choose the institution partner.' : null,
    members: v.ip && v.members.length < 2 ? 'Choose at least two of its universities.' : null,
    bands: v.bands.length ? bandsError(v.bands) : !v.bonus.length ? 'Add tier bands or extra commission: IP terms need one.' : null,
    bandBonuses: v.bandBonuses.map((b) => bandBonusBad(b, v.bands.length)).find(Boolean) ?? null,
    extras: extras.map((x) => extraBad(x, true)).find(Boolean) ?? null,
    from: edit ? nv.error(from) : null,
  };
  const show = (k: keyof typeof err) => (tried ? err[k] : null);
  const bad = (...ks: (keyof typeof err)[]) => tried && ks.some((k) => !!err[k]);
  const st = (filled: boolean, optional: boolean, ...ks: (keyof typeof err)[]): SecState => (bad(...ks) ? 'error' : filled ? (ks.some((k) => !!err[k]) ? 'todo' : 'done') : optional ? 'none' : 'todo');
  const label = (id: string) => unis.find((x) => x.id === id)?.name ?? id;
  const clean = (): GroupDraft => ({ ...v, name: ipName(v.ip), id: v.id || newGroupId(), notes: v.notes.trim(), bonus: v.bonus.map((b) => ({ ...b, name: b.name.trim(), cond: cleanCond(b.cond) })) });
  const changes = useMemo(() => (edit && open ? diffWords(groupWords(groupBody(edit), cur, label), groupWords(groupBody(clean()), cur, label)) : []), [edit, v, open]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = () => {
    setTried(true);
    if (Object.values(err).some(Boolean)) return;
    if (edit && !changes.length) return onClose();
    const g = clean();
    let withdraw = false;
    const commit = () => {
      saveGroup(g, me, from, withdraw);
      onSaved(g.name);
    };
    if (!edit) return commit();
    // QA r3 (S10): every version editor confirms what changes before it saves, as University terms does
    const kind: SaveKind = !nv.replaces(from) ? 'new' : vs.length > 1 && !diffWords(groupWords(vs[vs.length - 2].body, cur, label), groupWords(groupBody(g), cur, label)).length ? 'withdrawn' : 'replaced';
    withdraw = kind === 'withdrawn';
    ask(versionAskTitle(kind, n, from), versionAskOk(kind), <VersionConfirm kind={kind} n={n} changes={changes} effect={<p>{`Enrolments at ${g.members.length === 1 ? 'its university' : 'its universities'} with an intake from ${dayText(from)} are counted on it; earlier intakes keep version ${kind === 'new' ? vs.length : vs.length - 1}. Lines already invoiced never change.`}</p>} />, commit);
  };
  const n = edit ? nv.number(from) : 1;
  const secs: SecInfo[] = [
    { id: 'ip', title: 'Institution partner', summary: v.ip ? `${ipName(v.ip)} · ${plural(v.members.length, 'university', 'universities')}` : 'Choose the partner', state: st(!!v.ip && v.members.length >= 2, false, 'ip', 'members') },
    { id: 'tier', title: 'IP tier', summary: v.bands.length ? (bandsError(v.bands) ? plural(v.bands.length, 'band') : bandsText(v.bands, '%', cur)) : 'None', state: st(v.bands.length > 0, true, 'bands', 'bandBonuses'), optional: true },
    { id: 'extra', title: 'Extra commission', summary: extras.length ? extras.map((x) => x.name || 'Unnamed').join(', ') : 'None', state: st(extras.length > 0, true, 'extras'), optional: true },
    { id: 'notes', title: 'Notes', summary: v.notes.trim() || 'None', state: state(false, !!v.notes.trim(), true), optional: true },
  ];
  const sec = (id: string) => secs.find((x) => x.id === id)!;
  return (
    <>
    <EditorSheet
      open={open}
      title={edit ? `${edit.name}’s IP terms` : 'Add IP terms'}
      sub={seed ? `Restoring version ${seed.n}’s terms as a new version. Check them, pick the date, and save.` : 'An institution partner whose universities count together for a tier or GSP’s bonus. Each university keeps its own terms.'}
      secs={secs}
      onClose={onClose}
      dirty={dirty}
      onSave={save}
      saveLabel={edit ? 'Save version' : 'Save'}
      footNote={edit ? (changes.length ? `${plural(changes.length, 'change')} from version ${vs.length}` : 'No changes yet') : undefined}
      lead={
        edit && (
          <VersionLead n={n} replaces={nv.replaces(from)} since={sinceText(vs.length, lastFrom || null, nv.replaces(from), 'Intakes')} onVersions={edit.earlier?.length ? onVersions : undefined}>
            <Field id="cgr-from" label="Applies from" required error={show('from')} hint={nv.hint(from)}>
              <DateInput id="cgr-from" value={from} invalid={!!show('from')} onChange={({ target: { value: v } }) => setFrom(v)} />
            </Field>
          </VersionLead>
        )
      }
    >
      <ESection id="ip" title="Institution partner" lead="Partners with two or more universities. Their students count toward the IP’s tier and bonuses." info={sec('ip')} error={bad('ip', 'members')}>
        <Row>
          <Field id="cgr-ip" label="Institution partner" required error={show('ip')}>
            {edit ? (
              <p className="ced__static">{edit.name}</p>
            ) : (
              <SelectInput id="cgr-ip" value={v.ip} placeholder="Choose the partner" invalid={!!show('ip')} onChange={(e) => set({ ip: e.target.value, members: unis.filter((x) => x.ip === e.target.value).map((x) => x.id) })}>
                {ipIds.map((ip) => (
                  <option key={ip} value={ip}>
                    {ipName(ip)}
                  </option>
                ))}
              </SelectInput>
            )}
          </Field>
          {v.ip ? (
            <Field id="cgr-members" label="Universities that count" required error={show('members')} hint={v.members.length < ipUnis.length ? `${v.members.length} of ${ipUnis.length}.` : `All ${ipUnis.length}.`}>
              <MultiPick id="cgr-members" label="Universities that count" value={v.members.map(label)} options={ipUnis.map((x) => x.name)} onChange={(x) => set({ members: x.map((nm) => unis.find((y) => y.name === nm)?.id ?? nm) })} empty="Choose the universities" />
            </Field>
          ) : (
            <span aria-hidden="true" />
          )}
        </Row>
      </ESection>
      <ESection id="tier" title="IP tier" optional filled={v.bands.length > 0} error={bad('bands', 'bandBonuses')} addLabel="Add tiers" info={sec('tier')} lead="An extra % of the student’s fee, or an amount, by how many enrol across the universities that count. Its own IP commission line, invoiced to the IP and GSP’s alone.">
        <Field id="cgr-bands" label="Bands" required error={show('bands')}>
          <BandsEditor id="cgr-bands" bands={v.bands} cur={cur} invalid={!!show('bands')} onChange={(bands: Band[]) => set({ bands })} />
        </Field>
        {v.bands.length > 0 && <TierRules idp="cgr" v={v} set={(p) => set(p as Partial<GroupDraft>)} o={o} />}
        {v.bands.length > 0 && (
          <Group title="Band bonuses">
            <BandBonusEditor id="cgr-bb" items={v.bandBonuses} bands={v.bands.length} onChange={(bandBonuses) => set({ bandBonuses })} cur={cur} tried={tried} />
          </Group>
        )}
      </ESection>
      <ESection id="extra" title="Extra commission" optional filled={extras.length > 0} error={bad('extras')} addLabel="Add extra commission" info={sec('extra')} lead="GSP’s own, counted across the universities that count. Never shared with RPs.">
        <ExtrasEditor
          id="cgr-extra"
          items={extras}
          onChange={(xs) => {
            setExtras(xs);
            set({ bonus: fromExtras(xs, true).bonus });
          }}
          o={o}
          cur={cur}
          tried={tried}
          countedLabel={v.countedPer}
          ipOnly
        />
      </ESection>
      <ESection id="notes" title="Notes" optional autoAdd={false} filled={!!v.notes.trim()} addLabel="Add notes" info={sec('notes')}>
        <Field id="cgr-notes" label="Notes" optional>
          <Area id="cgr-notes" value={v.notes} onChange={(notes) => set({ notes })} />
        </Field>
      </ESection>
    </EditorSheet>
    {dialog}
    </>
  );
}

