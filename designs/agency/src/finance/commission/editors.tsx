import { DateInput } from '../../components/DateInput';
import { type ReactNode, useState } from 'react';
import { Icon } from '../../components/Icon';
import { MultiPick } from '../../components/MultiPick';
import { Field, SelectInput, TextInput } from '../../components/forms';
import { COUNTRIES } from '../../data/partners';
import { AREAS, STUDY_MODES } from '../../data/courses';
import { BandsEditor, numOf, numText, UnitInput, bandsError } from './parts';
import { catalogue, commState } from './store';
import { Toggle } from './layout';
import { ADDL_WHEN_LABEL, EXTRA_FOR, EXTRA_WITH, type AddlPaid, type AddlWhen, type Extra, type ExtraFor, type UniCountedPer, ADDL_KINDS, countedText, ADDL_PAID, ADDL_WHEN, addlPaidOf, BONUS_PER, BONUS_PER_LABEL, COMM_LEVELS, PROMO_COMBINES, UNI_COUNTED_PER, type Addl, type AddlKind, type BandBonus, type BonusScheme, type Cond, type CountBand, type Level, type Milestone, type Promo, type RateRow } from './model';

/*
 * Structured editors for the terms forms (Jovial, 11 Nov: clean forms, easy to understand). Each rule is a row of
 * fields with dropdowns fed by the data (the university's levels, courses and campuses; countries and Settings' region
 * groups; intake months), never a line of typed syntax. They edit the same records the engine reads.
 */

let seq = 0;
export const newRowId = (p: string) => `${p}-${Date.now().toString(36)}-${++seq}`;

/** What a condition can be chosen from, for one university (or every university, on a group). */
export type CondOpts = { levels: string[]; courses: string[]; /** Jovial, 18 Dec: study areas, each course's area (Courses filters by the areas chosen), and Settings' student types. */ areas?: string[]; areaOf?: Record<string, string>; studentTypes?: string[]; campuses: string[]; regions: string[]; /** Jovial, 15 Dec: countries a student can live in (the student's current country). */ countries: string[]; /** Jovial, 15 Dec: the intake condition's months, this month to 12 months ahead. */ ahead: { value: string; label: string }[]; intakes: { value: string; label: string }[]; /** Settings' region groups, so a region and its own countries aren't both picked (QA r3, S11). */ groups?: Record<string, string[]>; /** The day the version being edited starts: intakes before it never use it (QA r3, S11). */ from?: string };
const MONTH = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
/** Intake months from last January to the end of the year after next (a calendar, not data). */
const intakeMonths = (today: string) => {
  const y = +today.slice(0, 4);
  const out: { value: string; label: string }[] = [];
  for (let yy = y - 1; yy <= y + 2; yy++) for (let m = 1; m <= 12; m++) {
    const v = `${yy}-${String(m).padStart(2, '0')}`;
    out.push({ value: v, label: MONTH(v) });
  }
  return out;
};
/** Jovial, 15 Dec (engineering walkthrough): the intake condition offers this month to 12 months ahead (a calendar, not data). */
export const aheadMonths = (today: string) =>
  Array.from({ length: 13 }, (_, i) => {
    const d = new Date(+today.slice(0, 4), +today.slice(5, 7) - 1 + i, 1);
    const v = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return { value: v, label: MONTH(v) };
  });
/** The last day of a month, YYYY-MM-DD (an intake condition's To covers the whole month). */
const monthEnd = (ym: string) => {
  const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0);
  return `${ym}-${String(d.getDate()).padStart(2, '0')}`;
};
/**
 * One intake condition (Jovial, 15 Dec): From a month (required) to a month (optional: no end). It replaces Intake
 * months, Intakes from and Intakes to. Values are days, so the engine reads them as before: From the 1st, To the month's end.
 */
export function IntakeRange({ id, from, to, onChange, months, invalid }: { id: string; from?: string; to?: string; onChange: (from: string, to: string) => void; months: { value: string; label: string }[]; invalid?: boolean }) {
  const f = from ? from.slice(0, 7) : '';
  const t = to ? to.slice(0, 7) : '';
  // a month saved earlier stays on the list even when it has passed
  const list = (keep: string) => (keep && !months.some((m) => m.value === keep) ? [{ value: keep, label: MONTH(keep) }, ...months] : months);
  return (
    <span className="ccond__range">
      <SelectInput id={`${id}-from`} aria-label="Intakes from" placeholder="From" value={f} invalid={invalid && !f} onChange={(e) => onChange(e.target.value ? `${e.target.value}-01` : '', t && e.target.value && t < e.target.value ? '' : to ?? '')}>
        {list(f).map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </SelectInput>
      <span className="ccond__to">to</span>
      <SelectInput id={`${id}-to`} aria-label="Intakes to" placeholder="No end" allowEmpty value={t} onChange={(e) => onChange(from ?? '', e.target.value ? monthEnd(e.target.value) : '')}>
        {list(t)
          .filter((m) => !f || m.value >= f)
          .map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
      </SelectInput>
    </span>
  );
}
export function condOpts(unis: string[] | null, levels: readonly string[], groups: Record<string, string[]>, today: string, from?: string): CondOpts {
  const cs = catalogue().filter((c) => !unis || unis.includes(c.uni));
  // Jovial, 2 Dec (A2): a university's intakes come from its courses: the months it takes students in, from last year to
  // the year after next (so past intakes can still be priced); with no course data, every month
  const months = new Set(cs.flatMap((c) => c.months));
  const all = intakeMonths(today);
  return {
    levels: [...levels],
    areas: [...AREAS],
    areaOf: Object.fromEntries(cs.filter((c) => c.area).map((c) => [c.name, c.area!])),
    studentTypes: [...(commState().settings.studentTypes ?? [])],
    courses: [...new Set(cs.map((c) => c.name))].sort(),
    campuses: [...new Set(cs.map((c) => c.campus).filter(Boolean))].sort(),
    regions: [...Object.keys(groups), ...COUNTRIES.map((c) => c.name)],
    countries: COUNTRIES.map((c) => c.name),
    ahead: aheadMonths(today),
    // QA r3 (S11): a version from a day can't price intakes before it, so they aren't offered
    intakes: (unis && months.size ? all.filter((x) => months.has(+x.value.slice(5, 7))) : all).filter((x) => !from || x.value >= from.slice(0, 7)),
    groups,
    from,
  };
}
/** A region and a country inside it aren't picked together (QA r3, S11): the countries a chosen region covers drop out. */
const inside = (groups: Record<string, string[]> | undefined, outer: string, x: string) => outer !== x && (groups?.[outer] ?? []).some((c) => c.toLowerCase() === x.toLowerCase());
export const pruneRegions = (xs: string[], groups?: Record<string, string[]>) => xs.filter((x) => !xs.some((y) => inside(groups, y, x)));
const regionChoices = (chosen: string[], all: string[], groups?: Record<string, string[]>) => [...new Set([...chosen, ...all])].filter((x) => chosen.includes(x) || !chosen.some((y) => inside(groups, y, x)));
/** "Jul 2026 starts before this version (from 2 Dec 2026), so it can't use it." */
const earlyIntakes = (intakes: string[] | undefined, from?: string) => {
  const early = from ? (intakes ?? []).filter((m) => m < from.slice(0, 7)) : [];
  return early.length ? `${early.map(MONTH).join(', ')} ${early.length === 1 ? 'starts' : 'start'} before this version, so ${early.length === 1 ? 'it' : 'they'} can’t use this exception. Remove ${early.length === 1 ? 'it' : 'them'}, or pick a later day for the version.` : null;
};
/** An intake month's words (Feb 2027), for a saved YYYY-MM. */
export const intakeLabel = MONTH;

/** A rule's card: its title, Remove, and its fields in a grid that folds to one column on a phone. */
export function RuleCard({ title, onRemove, removeLabel, children }: { title: ReactNode; onRemove: () => void; removeLabel: string; children: ReactNode }) {
  return (
    <div className="crule">
      <div className="crule__head">
        <span className="crule__title">{title}</span>
        <button type="button" className="icon-btn" aria-label={removeLabel} onClick={onRemove}>
          <Icon name="close" size={16} />
        </button>
      </div>
      <div className="crule__grid">{children}</div>
    </div>
  );
}
export function AddButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="btn btn--secondary btn--sm iadd crule__add" onClick={onClick}>
      <Icon name="plus" size={16} /> {children}
    </button>
  );
}
/** A section of a form: a heading, what it's for, and its fields. */
export function FormSec({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <>
      <div className="cform__sec">
        <h3 className="cform__sech">{title}</h3>
        {note && <p className="cform__secnote">{note}</p>}
      </div>
      {children}
    </>
  );
}
/** A rule list: its cards, an empty line when there are none, and the Add button. */
export function RuleList({ id, empty, add, onAdd, error, children }: { id: string; empty: string; add: string; onAdd: () => void; error?: string | null; children: ReactNode[] }) {
  return (
    <div className="crules" id={id}>
      {children.length ? children : empty ? <p className="cmuted crules__empty">{empty}</p> : null}
      {error && (
        <p className="field__msg field__msg--error" role="alert">
          {error}
        </p>
      )}
      <AddButton onClick={onAdd}>{add}</AddButton>
    </div>
  );
}

const opts = (xs: readonly string[]) =>
  xs.map((x) => (
    <option key={x} value={x}>
      {countedText(x)}
    </option>
  ));
/**
 * % or an amount and the number, in one box (Jovial, 10 Dec): the same control as the rates by level, used by every rule.
 * `pctOf` says what a % is of ("the first-year fee"), under the box when % is picked.
 */
function KindValue({ id, label, kind, value, cur, onKind, onValue, invalid, pctOf = 'the tuition fee', className }: { id: string; label: string; kind: AddlKind; value: number | null; cur: string; onKind: (k: AddlKind) => void; onValue: (n: number | null) => void; invalid?: boolean; pctOf?: string; className?: string }) {
  return (
    <Field id={`${id}-v`} label={label} required hint={kind === '%' ? `% of ${pctOf}.` : undefined} className={className}>
      <UnitInput id={`${id}-v`} label={label} unit={kind === '%' ? 'pct' : 'amt'} cur={cur} value={value != null && Number.isNaN(value) ? null : value} invalid={invalid} onUnit={(u) => onKind(u === 'pct' ? ADDL_KINDS[1] : ADDL_KINDS[0])} onValue={onValue} />
    </Field>
  );
}

/* ---------- conditions ---------- */

const COND_KINDS = [
  // Jovial, 18 Dec: Universities (a destination first, then its universities) when the editor is given them (notices)
  { key: 'unis', label: 'Universities and campuses' },
  { key: 'levels', label: 'Program levels' },
  { key: 'areas', label: 'Study areas' },
  // Jovial, 15 Dec 10:07–10:09: no "Every level except" (Program levels does it) and no "Course type": a pathway is a
  // course whose study mode is Pathway, nothing else
  { key: 'modes', label: 'Study mode' },
  { key: 'courses', label: 'Courses' },
  { key: 'campuses', label: 'Campuses' },
  // Jovial, 15 Dec (engineering walkthrough): the student's current country (contracts go by it), and nationality kept too
  { key: 'countries', label: 'Student’s current country' },
  { key: 'regions', label: 'Student’s nationality' },
  { key: 'studentTypes', label: 'Student type' },
  { key: 'onshore', label: 'Onshore only' },
  { key: 'minMonths', label: 'Course length' },
  // one intake condition, From (required) to To (optional); Intake months and Intakes to stay only on rules saved with them
  { key: 'from', label: 'Intakes' },
  { key: 'intakes', label: 'Intake months' },
  { key: 'to', label: 'Intakes to' },
] as const;
/** Conditions kept only for rules saved with them (Jovial, 15 Dec): shown and removable, never added. */
const OLD_CONDS: readonly string[] = ['intakes', 'to'];
export type CondKey = (typeof COND_KINDS)[number]['key'];
/** Drops empty conditions before saving. */
export const cleanCond = (c?: Cond): Cond => Object.fromEntries(Object.entries(c ?? {}).filter(([, v]) => (Array.isArray(v) ? v.length : !!v))) as Cond;
/** Universities as a condition (Jovial, 18 Dec): the destinations, then their universities, kept on the record that owns them. */
export type UniCond = { dests: string[]; unis: string[]; dOpts: string[]; all: { id: string; name: string; country: string }[]; onChange: (dests: string[], unis: string[]) => void };
/**
 * Who a rule covers: everyone, unless conditions are added (Jovial, 18 Dec: picked from Add a condition, then set).
 * `only`: the conditions this editor offers (else all but the old ones); `single`: picked one at a time (an exception's
 * level, course and campus); `uni`: Universities, held outside the conditions (a notice's destinations and universities).
 */
export function CondEditor({ id, value, onChange, o, omit = [], only, single = [], uni }: { id: string; value: Cond | undefined; onChange: (c: Cond) => void; o: CondOpts; /** Conditions asked for on their own, above. */ omit?: CondKey[]; only?: CondKey[]; single?: CondKey[]; uni?: UniCond }) {
  const c = value ?? {};
  const [uniOn, setUniOn] = useState(false);
  const has = (k: CondKey) => (k === 'unis' ? !!uni && (uniOn || uni.dests.length > 0 || uni.unis.length > 0 || !!c.campuses?.length) : k in c);
  const offered = (k: CondKey) => !omit.includes(k) && (k !== 'unis' || !!uni) && !(k === 'campuses' && !!uni) && (only ? only.includes(k) : !OLD_CONDS.includes(k));
  // Intakes (From–To) is one condition: To shows on its own only when saved without a From
  const on = COND_KINDS.filter((k) => has(k.key) && (offered(k.key) || OLD_CONDS.includes(k.key)) && !omit.includes(k.key) && !(k.key === 'to' && 'from' in c) && !(k.key === 'campuses' && !!uni));
  const left = COND_KINDS.filter((k) => !has(k.key) && offered(k.key));
  const set = (k: CondKey, v: unknown) => onChange({ ...c, [k]: v });
  const drop = (k: CondKey) => {
    if (k === 'unis') {
      setUniOn(false);
      uni?.onChange([], []);
      if (c.campuses) {
        const n = { ...c };
        delete n.campuses;
        onChange(n);
      }
      return;
    }
    const n = { ...c } as Record<string, unknown>;
    delete n[k];
    if (k === 'from') delete n.to;
    // Courses follow the study areas: dropping the areas keeps the courses chosen
    onChange(n as Cond);
  };
  // Jovial, 18 Dec: Courses lists the courses of the study areas chosen (all of them when none are)
  const courseList = c.areas?.length && o.areaOf ? o.courses.filter((x) => c.areas!.includes(o.areaOf![x] ?? '')) : o.courses;
  const list = (k: CondKey): string[] => (k === 'levels' ? o.levels : k === 'modes' ? [...STUDY_MODES] : k === 'courses' ? courseList : k === 'campuses' ? o.campuses : k === 'regions' ? o.regions : k === 'countries' ? o.countries : k === 'areas' ? o.areas ?? [...AREAS] : k === 'studentTypes' ? o.studentTypes ?? [] : o.intakes.map((x) => x.label));
  const destUnis = uni ? uni.all.filter((u) => uni.dests.includes(u.country)) : [];
  /** The chosen universities' campuses: each campus name and the universities that have it. */
  const campusesOf = (ids: string[]) => {
    const m = new Map<string, string[]>();
    catalogue().filter((x) => ids.includes(x.uni) && x.campus).forEach((x) => {
      const n = uni?.all.find((a) => a.id === x.uni)?.name ?? x.uni;
      m.set(x.campus, [...new Set([...(m.get(x.campus) ?? []), n])]);
    });
    return m;
  };
  const row = (k: (typeof COND_KINDS)[number]) => {
    if (k.key === 'unis' && uni)
      return (
        <span className="ccond__uni">
          <span className="ccond__mini">Destinations</span>
          <span className="ccond__mini">Universities</span>
          <span className="ccond__mini">Campuses</span>
          <MultiPick id={`${id}-dests`} label="Destinations" value={uni.dests} options={uni.dOpts} onChange={(x) => uni.onChange(x, uni.unis.filter((u) => x.includes(uni.all.find((a) => a.id === u)?.country ?? '')))} empty="Choose destinations" />
          <MultiPick id={`${id}-unis`} label="Universities" value={uni.unis.map((u) => uni.all.find((a) => a.id === u)?.name ?? u)} options={destUnis.map((u) => u.name)} onChange={(x) => {
            const ids = x.map((n) => uni.all.find((a) => a.name === n)?.id ?? n);
            uni.onChange(uni.dests, ids);
            // campuses of universities no longer chosen drop out
            const keep = campusesOf(ids);
            if (c.campuses) onChange({ ...c, campuses: c.campuses.filter((k) => keep.has(k)) });
          }} empty={uni.dests.length ? 'Every university there' : 'Choose a destination first'} search selectAll disabled={!uni.dests.length} />
          {/* Jovial, 18 Dec: campuses come with the universities, and wait for at least one university */}
          <MultiPick id={`${id}-campuses`} label="Campuses" value={c.campuses ?? []} options={[...campusesOf(uni.unis).keys()]} notes={Object.fromEntries([...campusesOf(uni.unis)].map(([k, us]) => [k, us.join(', ')]))} onChange={(x) => set('campuses', x)} empty={uni.unis.length ? 'Every campus' : 'Choose a university first'} search selectAll disabled={!uni.unis.length} />
        </span>
      );
    if (k.key === 'from') return <IntakeRange id={`${id}-intake`} from={c.from} to={c.to} months={o.ahead} onChange={(from, to) => onChange({ ...c, from, ...(to ? { to } : {}), ...(to ? {} : { to: undefined }) })} />;
    if (k.key === 'to') return <DateInput id={`${id}-${k.key}`} aria-label={k.label} value={(c.to as string) ?? ''} onChange={(v) => set('to', v)} />;
    if (k.key === 'onshore') return <span className="ccond__note">The student lives in the destination country now (their current country is the university’s country).</span>;
    if (k.key === 'minMonths')
      return (
        <span className="ccond__num">
          <span>At least</span>
          <TextInput id={`${id}-minMonths`} aria-label="Course length, at least, in months" inputMode="numeric" value={numText(c.minMonths ?? null)} onChange={(e) => set('minMonths', numOf(e.target.value) ?? undefined)} />
          <span>months</span>
        </span>
      );
    const cur = k.key === 'intakes' ? (c.intakes ?? []).map(MONTH) : ((c[k.key as keyof Cond] as string[] | undefined) ?? []);
    if (single.includes(k.key))
      return (
        <SelectInput id={`${id}-${k.key}`} aria-label={k.label} placeholder="Choose" allowEmpty value={cur[0] ?? ''} onChange={(e) => set(k.key, e.target.value ? [e.target.value] : [])}>
          {[...new Set([...cur, ...list(k.key)])].map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </SelectInput>
      );
    return (
      <MultiPick
        id={`${id}-${k.key}`}
        label={k.label}
        value={cur}
        // values saved earlier stay on the list even when the catalogue no longer has them
        options={k.key === 'regions' ? regionChoices(c.regions ?? [], o.regions, o.groups) : [...new Set([...cur, ...list(k.key)])]}
        onChange={(x) => set(k.key, k.key === 'intakes' ? x.map((l) => o.intakes.find((i) => i.label === l)?.value ?? l) : k.key === 'levels' ? (x as Level[]) : k.key === 'regions' ? pruneRegions(x, o.groups) : x)}
        empty="Choose"
        search={list(k.key).length > 10}
        selectAll={k.key === 'courses' || k.key === 'areas'}
      />
    );
  };
  return (
    <div className="ccond" id={id}>
      <span className="ccond__lead">{on.length ? 'Only for' : 'Applies to every student. Add a condition to narrow it.'}</span>
      {on.map((k) => (
        <div key={k.key} className={`ccond__row ${k.key === 'unis' ? 'ccond__row--uni' : ''}`}>
          <span className="ccond__label">{k.key === 'intakes' && only?.includes('intakes') ? 'Intakes' : k.label}</span>
          {row(k)}
          <button type="button" className="icon-btn" aria-label={`Remove the condition ${k.label}`} onClick={() => drop(k.key)}>
            <Icon name="close" size={16} />
          </button>
        </div>
      ))}
      {left.length > 0 && (
        <SelectInput
          id={`${id}-add`}
          aria-label="Add a condition"
          placeholder="Add a condition"
          value=""
          className="ccond__add"
          onChange={(e) => {
            const k = e.target.value as CondKey;
            if (!k) return;
            if (k === 'unis') return setUniOn(true);
            set(k, k === 'from' || k === 'to' ? '' : k === 'onshore' ? true : k === 'minMonths' ? 12 : []);
          }}
        >
          {left.map((k) => (
            <option key={k.key} value={k.key}>
              {k.key === 'intakes' && only?.includes('intakes') ? 'Intakes' : k.label}
            </option>
          ))}
        </SelectInput>
      )}
    </div>
  );
}

/* ---------- rate rows ---------- */

export const rateRowBad = (r: RateRow) =>
  !(r.level || r.course || r.campus || r.regions?.length || r.countries?.length || r.region || r.intakes?.length || r.modes?.length || r.period || r.cond?.areas?.length || r.cond?.studentTypes?.length || r.cond?.onshore || r.cond?.minMonths)
    ? 'Choose who the exception is for.'
    : r.bands?.length
      ? bandsError(r.bands)
      : !((r.pct ?? r.amt ?? 0) > 0)
        ? 'Enter the rate or amount.'
        : r.pct != null && r.pct > 100
          ? 'A rate up to 100%.'
          : r.yearPcts?.some((y) => !(y >= 0 && y <= 100))
            ? 'Enter each year’s rate, from 0 to 100.'
            : null;
/**
 * Rate exceptions (Jovial, 2 Dec, A2–A4): who it's for (a level, course, campus, students from some countries, some
 * intakes: all dropdowns from the data) and what it pays: a rate or amount, or its own tier bands. The most specific
 * exception that matches wins.
 */
/** The conditions an exception can have (one level, course and campus each; intakes as months). */
const ROW_CONDS: CondKey[] = ['levels', 'areas', 'courses', 'campuses', 'modes', 'countries', 'regions', 'studentTypes', 'onshore', 'intakes'];
/** An exception's fields as conditions, and back: an empty value ('' or []) is a condition added but not yet set. */
const rowCond = (r: RateRow): Cond => {
  const c: Cond = { ...(r.cond ?? {}) };
  if (r.level !== undefined) c.levels = r.level ? [r.level] : [];
  if (r.course !== undefined) c.courses = r.course ? [r.course] : [];
  if (r.campus !== undefined) c.campuses = r.campus ? [r.campus] : [];
  if (r.modes) c.modes = r.modes;
  if (r.countries) c.countries = r.countries;
  if (r.regions || r.region) c.regions = r.regions ?? (r.region ? [r.region] : []);
  if (r.intakes) c.intakes = r.intakes;
  return c;
};
const condRow = (c: Cond): Partial<RateRow> => {
  const { levels, courses, campuses, modes, countries, regions, intakes, ...rest } = c;
  return {
    level: levels ? ((levels[0] ?? '') as Level) : undefined,
    course: courses ? courses[0] ?? '' : undefined,
    campus: campuses ? campuses[0] ?? '' : undefined,
    modes,
    countries,
    regions,
    region: undefined,
    intakes,
    ...(intakes ? { period: undefined } : {}),
    cond: Object.keys(rest).length ? rest : undefined,
  };
};
export function RateRowsEditor({ id, rows, onChange, o, cur, tried }: { id: string; rows: RateRow[]; onChange: (r: RateRow[]) => void; o: CondOpts; cur: string; tried: boolean }) {
  const up = (i: number, p: Partial<RateRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  return (
    <RuleList id={id} empty="" add="Add exception" onAdd={() => onChange([...rows, { pct: null, amt: null }])} error={tried ? rows.map(rateRowBad).find(Boolean) : null}>
      {rows.map((r, i) => {
        const tiered = !!r.bands?.length;
        const bad = tried && !!rateRowBad(r);
        return (
          <RuleCard key={i} title={`Exception ${i + 1}`} removeLabel={`Remove exception ${i + 1}`} onRemove={() => onChange(rows.filter((_, j) => j !== i))}>
            <p className="crule__part">Who it’s for</p>
            {/* Jovial, 18 Dec: an exception's "who" is conditions picked from Add a condition, then set (as notices and rules) */}
            <div className="crule__wide">
              <CondEditor id={`${id}-cond-${i}`} value={rowCond(r)} onChange={(c) => up(i, condRow(c))} o={o} only={ROW_CONDS} single={['levels', 'courses', 'campuses']} />
              {earlyIntakes(r.intakes, o.from) && <p className="cfield-warn">{earlyIntakes(r.intakes, o.from)}</p>}
            </div>
            <p className="crule__part">What it pays</p>
            <div className="crule__wide cseg" role="radiogroup" aria-label={`Exception ${i + 1}: pays`}>
              <button type="button" role="radio" aria-checked={!tiered} onClick={() => tiered && up(i, { bands: undefined })}>
                Flat
              </button>
              <button type="button" role="radio" aria-checked={tiered} onClick={() => !tiered && up(i, { bands: [{ from: 1, to: null, pct: r.pct ?? NaN, ...(r.amt != null ? { amt: r.amt, pct: 0 } : {}) }] })}>
                Tier
              </button>
            </div>
            {tiered ? (
              <div className="crule__wide">
                <p className="cform__hint">Counted per the terms’ tier year, students of this exception only. The band reached sets the rate or amount.</p>
                <BandsEditor id={`${id}-bands-${i}`} bands={r.bands!} cur={cur} invalid={bad} onChange={(bands) => up(i, { bands: bands.length ? bands : undefined })} />
              </div>
            ) : (
              // Jovial, 15 Dec (engineering walkthrough): a flat exception pays this for each student
              <Field id={`${id}-rate-${i}`} label="Pays per student" required hint={r.amt != null ? `An amount in ${cur || 'the university’s currency'} for each student.` : 'A % of each student’s fee.'} className="crule__wide crule__pays">
                <UnitInput
                  id={`${id}-rate-${i}`}
                  label={`Exception ${i + 1}`}
                  unit={r.amt != null ? 'amt' : 'pct'}
                  cur={cur}
                  value={r.amt != null ? r.amt : r.pct}
                  invalid={bad}
                  onUnit={(u) => up(i, u === 'amt' ? { amt: r.pct ?? NaN, pct: null } : { pct: r.amt ?? NaN, amt: null })}
                  onValue={(n) => up(i, r.amt != null ? { amt: n ?? NaN } : { pct: n })}
                />
                {/* Jovial with Suman, 15 Dec: an exception's rate by year of the course, as the levels' rates */}
                {r.amt == null && !r.yearPcts?.length && (
                  <button type="button" className="btn btn--link ced__lby" id={`${id}-byyear-${i}`} onClick={() => up(i, { yearPcts: [NaN] })}>
                    Set rate by year
                  </button>
                )}
                {r.amt == null && !!r.yearPcts?.length && (
                  <div className="ced__years" role="group" aria-label={`Exception ${i + 1}: rate by year of the course`}>
                    {r.yearPcts.map((y, j) => (
                      <div key={j} className="ced__year">
                        <label className="ced__lname" htmlFor={`${id}-year-${i}-${j + 2}`}>
                          Year {j + 2}
                        </label>
                        <span className="ced__yin">
                          <UnitInput id={`${id}-year-${i}-${j + 2}`} label={`Exception ${i + 1}, year ${j + 2}`} unit="pct" cur={cur} value={Number.isNaN(y) ? null : y} invalid={bad} onUnit={() => undefined} onValue={(x) => up(i, { yearPcts: r.yearPcts!.map((z, m) => (m === j ? x ?? NaN : z)) })} fixedUnit />
                          <button type="button" className="icon-btn" aria-label={`Remove exception ${i + 1} year ${j + 2}`} onClick={() => up(i, { yearPcts: r.yearPcts!.length > 1 ? r.yearPcts!.filter((_, m) => m !== j) : undefined })}>
                            <Icon name="close" size={16} />
                          </button>
                        </span>
                      </div>
                    ))}
                    <button type="button" className="btn btn--link ced__lby" onClick={() => up(i, { yearPcts: [...r.yearPcts!, NaN] })}>
                      Add year {r.yearPcts.length + 2}
                    </button>
                    <p className="ced__yhint">The rate above is year 1. A later year pays the last rate here. Chargeable for decides how many years are paid.</p>
                  </div>
                )}
              </Field>
            )}
          </RuleCard>
        );
      })}
    </RuleList>
  );
}

/* ---------- band bonuses ---------- */

export const bandBonusBad = (b: BandBonus, bands: number) => (!(b.band >= 1 && b.band <= bands) ? 'Choose a band.' : !(b.value > 0) ? 'Enter the bonus.' : null);
export function BandBonusEditor({ id, items, bands, onChange, cur, tried }: { id: string; items: BandBonus[]; bands: number; onChange: (b: BandBonus[]) => void; cur: string; tried: boolean }) {
  const up = (i: number, p: Partial<BandBonus>) => onChange(items.map((b, j) => (j === i ? { ...b, ...p } : b)));
  const nums = Array.from({ length: bands }, (_, k) => String(k + 1));
  return (
    <>
    {/* Jovial, 10 Dec: what a band bonus is, and what "per student" means */}
    <p className="cform__hint">A fixed amount or % per student, on top of the tier’s rate, for every student counted in that band (like band 2, students 21 and up: {cur || 'an amount'} 250 each). Paid once, with the student’s first study period. With Retrospective on, every student in the year gets it once the band is reached.</p>
    <RuleList id={id} empty={bands ? 'No band bonuses.' : 'Add tier bands first.'} add="Add band bonus" onAdd={() => bands && onChange([...items, { band: Math.min(bands, (items[items.length - 1]?.band ?? 0) + 1), kind: 'Amount', value: NaN }])} error={tried ? items.map((b) => bandBonusBad(b, bands)).find(Boolean) : null}>
      {items.map((b, i) => (
        <RuleCard key={i} title={`Band ${b.band} bonus`} removeLabel={`Remove band bonus ${i + 1}`} onRemove={() => onChange(items.filter((_, j) => j !== i))}>
          <Field id={`${id}-band-${i}`} label="Band" required>
            <SelectInput id={`${id}-band-${i}`} value={String(b.band)} onChange={(e) => up(i, { band: +e.target.value })}>
              {opts(nums)}
            </SelectInput>
          </Field>
          <KindValue id={`${id}-v-${i}`} label="Bonus per student" pctOf="the first-year fee" kind={b.kind} value={b.value} cur={cur} invalid={tried && !!bandBonusBad(b, bands)} onKind={(kind) => up(i, { kind })} onValue={(n) => up(i, { value: n ?? NaN })} />
        </RuleCard>
      ))}
    </RuleList>
    </>
  );
}

/* ---------- promotions ---------- */

/** Jovial, 15 Dec: an intake condition needs its From month. */
export const condBad = (c?: Cond) => (c && 'from' in c && !c.from ? 'Choose the first intake month, or remove the intake condition.' : null);
export const promoBad = (p: Promo) => (!p.name.trim() ? 'Name the promotion.' : !((p.pct ?? p.amt ?? 0) > 0) ? 'Enter the promotion’s rate or amount.' : condBad(p.cond));
export function PromosEditor({ id, items, onChange, o, cur, tried }: { id: string; items: Promo[]; onChange: (p: Promo[]) => void; o: CondOpts; cur: string; tried: boolean }) {
  const up = (i: number, p: Partial<Promo>) => onChange(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <RuleList id={id} empty="No promotions." add="Add promotion" onAdd={() => onChange([...items, { id: newRowId('pr'), name: '', pct: null, amt: null, combine: PROMO_COMBINES[0], cond: {} }])} error={tried ? items.map(promoBad).find(Boolean) : null}>
      {items.map((p, i) => {
        const kind: AddlKind = p.amt != null ? 'Amount' : '%';
        return (
          <RuleCard key={p.id} title={p.name || `Promotion ${i + 1}`} removeLabel={`Remove promotion ${i + 1}`} onRemove={() => onChange(items.filter((_, j) => j !== i))}>
            <Field id={`${id}-name-${i}`} label="Name" required className="crule__wide">
              <TextInput id={`${id}-name-${i}`} placeholder="Like: India promotion 2027" value={p.name} invalid={tried && !p.name.trim()} onChange={(e) => up(i, { name: e.target.value })} />
            </Field>
            {/* Jovial, 10 Dec: Amount didn't stick with no number yet (kind is read from which value is set); an empty amount is NaN */}
            <KindValue id={`${id}-rate-${i}`} label="Pays" kind={kind} value={kind === '%' ? p.pct : p.amt} cur={cur} invalid={tried && !((p.pct ?? p.amt ?? 0) > 0)} onKind={(k) => up(i, k === '%' ? { pct: p.amt ?? null, amt: null } : { amt: p.pct ?? NaN, pct: null })} onValue={(n) => up(i, kind === '%' ? { pct: n } : { amt: n ?? NaN })} />
            <Field id={`${id}-comb-${i}`} label="With the base rate" required hint="Highest wins: the higher of the two. Replaces the rate: always this one. Additional line: paid on top, as its own line.">
              <SelectInput id={`${id}-comb-${i}`} value={p.combine} onChange={(e) => up(i, { combine: e.target.value as Promo['combine'] })}>
                {opts(PROMO_COMBINES)}
              </SelectInput>
            </Field>
            <div className="crule__wide">
              <CondEditor id={`${id}-cond-${i}`} value={p.cond} o={o} onChange={(cond) => up(i, { cond })} />
            </div>
          </RuleCard>
        );
      })}
    </RuleList>
  );
}

/* ---------- additional commission ---------- */

export const addlBad = (a: Addl) => (!a.desc.trim() ? 'Describe the additional commission.' : !(a.value > 0) ? 'Enter the additional commission’s amount or %.' : condBad(a.cond));
export function AddlEditor({ id, items, onChange, o, cur, tried }: { id: string; items: Addl[]; onChange: (a: Addl[]) => void; o: CondOpts; cur: string; tried: boolean }) {
  const up = (i: number, p: Partial<Addl>) => onChange(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <RuleList id={id} empty="No additional commission." add="Add additional commission" onAdd={() => onChange([...items, { id: newRowId('ad'), desc: '', kind: ADDL_KINDS[0], value: NaN, when: ADDL_WHEN[0], cond: {} }])} error={tried ? items.map(addlBad).find(Boolean) : null}>
      {items.map((a, i) => (
        <RuleCard key={a.id} title={a.desc || `Additional commission ${i + 1}`} removeLabel={`Remove additional commission ${i + 1}`} onRemove={() => onChange(items.filter((_, j) => j !== i))}>
          <Field id={`${id}-d-${i}`} label="What it’s for" required className="crule__wide">
            <TextInput id={`${id}-d-${i}`} placeholder="Like: Service fee" value={a.desc} invalid={tried && !a.desc.trim()} onChange={(e) => up(i, { desc: e.target.value })} />
          </Field>
          <KindValue id={`${id}-v-${i}`} label="Pays" kind={a.kind} value={a.value} cur={cur} invalid={tried && !(a.value > 0)} onKind={(kind) => up(i, { kind })} onValue={(n) => up(i, { value: n ?? NaN })} />
          <Field id={`${id}-w-${i}`} label="Earned" required>
            <SelectInput id={`${id}-w-${i}`} value={a.when} onChange={(e) => up(i, { when: e.target.value as Addl['when'] })}>
              {opts(ADDL_WHEN)}
            </SelectInput>
          </Field>
          {/* Suman with Jovial, 8 Dec: how it's paid, like the base commission (a % is paid with each study period by default) */}
          <Field id={`${id}-p-${i}`} label="How and when GSP is paid" required>
            <SelectInput id={`${id}-p-${i}`} value={addlPaidOf(a)} onChange={(e) => up(i, { paid: e.target.value as Addl['paid'] })}>
              {opts(ADDL_PAID)}
            </SelectInput>
          </Field>
          {/* Jovial, 15 Dec 10:09: additional commission asks for the study mode, every time */}
          <Field id={`${id}-modes-${i}`} label="Study mode" optional className="crule__wide" hint="Pathway: courses whose study mode is Pathway.">
            <MultiPick id={`${id}-modes-${i}`} label="Study mode" value={a.cond?.modes ?? []} options={[...STUDY_MODES]} onChange={(x) => up(i, { cond: { ...(a.cond ?? {}), modes: x } })} empty="Any study mode" />
          </Field>
          <div className="crule__wide">
            <CondEditor id={`${id}-cond-${i}`} value={a.cond} o={o} onChange={(cond) => up(i, { cond })} omit={['modes']} />
          </div>
        </RuleCard>
      ))}
    </RuleList>
  );
}

const EXTRA_FOR_LABEL: Record<ExtraFor, string> = { 'Every student': 'Per student', 'Once, at a number': 'Milestone', 'By count, per student': 'Tier' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/* ---------- extra commission (Jovial, 16 Dec: promotions, additional commission and bonus schemes as one) ---------- */

export const extraBad = (x: Extra, ipOnly = false) =>
  !x.name.trim()
    ? 'Name the extra commission.'
    : x.forWhom === 'By count, per student'
      ? !x.bands.length || x.bands.some((b) => !(b.value > 0) || !(b.from >= 1)) ? 'Add the counts and what each pays.' : condBad(x.cond)
      : !(x.value > 0)
        ? 'Enter what it pays.'
        : x.kind === '%' && x.value > 100
          ? 'A % is from 0 to 100.'
          : !ipOnly && x.withBase !== 'On top, as its own line' && x.kind !== '%'
            ? 'A rate that’s higher or replaces the base is a %.'
            : x.forWhom === 'Once, at a number' && !((x.threshold ?? 0) >= 1)
              ? 'Enter the number of students.'
              : condBad(x.cond);
/**
 * Extra commission: one card per item, added any number of times. GSP's alone: never shared with the RP. `ipOnly`: IP
 * terms, where there is no base rate (it's always on top).
 */
export function ExtrasEditor({ id, items, onChange, o, cur, tried, ipOnly = false }: { id: string; items: Extra[]; onChange: (x: Extra[]) => void; o: CondOpts; cur: string; tried: boolean; countedLabel: string; ipOnly?: boolean }) {
  const up = (i: number, p: Partial<Extra>) => onChange(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const blank = (): Extra => ({ id: newRowId('ex'), name: '', kind: '%', value: NaN, withBase: EXTRA_WITH[0], forWhom: EXTRA_FOR[0], threshold: null, bands: [], retro: true, perCountry: false, when: ADDL_WHEN[1], cond: {} });
  return (
    <RuleList id={id} empty="No extra commission." add="Add extra commission" onAdd={() => onChange([...items, blank()])} error={tried ? items.map((x) => extraBad(x, ipOnly)).find(Boolean) : null}>
      {items.map((x, i) => {
        const onTop = ipOnly || x.withBase === 'On top, as its own line';
        const every = x.forWhom === 'Every student';
        const bad = tried && !!extraBad(x, ipOnly);
        return (
          <RuleCard key={x.id} title={x.name || `Extra commission ${i + 1}`} removeLabel={`Remove extra commission ${i + 1}`} onRemove={() => onChange(items.filter((_, j) => j !== i))}>
            <Field id={`${id}-name-${i}`} label="Name" required className="crule__wide">
              <TextInput id={`${id}-name-${i}`} placeholder="Like: Nursing promotion 2027, Volume bonus" value={x.name} invalid={tried && !x.name.trim()} onChange={(e) => up(i, { name: e.target.value })} />
            </Field>
            {/* Jovial, 18 Dec: no "With the base rate": extra commission is always on top (an exception changes the base rate).
                An item saved as "higher" or "replaces" keeps working and says so */}
            {!onTop && (
              <p className="crule__wide cform__hint">
                Saved as “{x.withBase}”. Extra commission is now always on top; to change the base rate, add an exception.{' '}
                <button type="button" className="btn btn--link" onClick={() => up(i, { withBase: EXTRA_WITH[0] })}>
                  Make it on top
                </button>
              </p>
            )}
            {onTop && (
              // Jovial, 18 Dec: Paid: Per student, Milestone or Tier
              <Field id={`${id}-for-${i}`} label="Paid" required hint={every ? 'Each student the conditions cover.' : x.forWhom === 'Once, at a number' ? 'One payment when that many students have enrolled in the year.' : 'Each student, at the band the year’s count reaches.'}>
                <SelectInput id={`${id}-for-${i}`} value={x.forWhom} onChange={(e) => up(i, { forWhom: e.target.value as ExtraFor })}>
                  {EXTRA_FOR.map((f) => (
                    <option key={f} value={f}>
                      {EXTRA_FOR_LABEL[f]}
                    </option>
                  ))}
                </SelectInput>
              </Field>
            )}
            {x.forWhom === 'Once, at a number' && (
              <Field id={`${id}-n-${i}`} label="At student number" required>
                <TextInput id={`${id}-n-${i}`} inputMode="numeric" value={numText(x.threshold)} invalid={tried && !((x.threshold ?? 0) >= 1)} onChange={(e) => up(i, { threshold: numOf(e.target.value) })} />
              </Field>
            )}
            {x.forWhom === 'By count, per student' ? (
              <div className="crule__wide">
                <p className="cform__hint">Each band is a number of students enrolled in the year. Every student is paid the band’s amount{x.retro ? ': the band reached sets it for every student in the year' : ': the band they fell in'}.</p>
                <CountBands id={`${id}-cb-${i}`} bands={x.bands} cur={cur} onChange={(bands) => up(i, { bands })} />
              </div>
            ) : onTop ? (
              <KindValue id={`${id}-v-${i}`} label={x.forWhom === 'Once, at a number' ? 'Pays, once' : 'Pays per student'} pctOf={every && !x.src ? 'the tuition fee' : 'the first-year fee'} kind={x.kind} value={x.value} cur={cur} invalid={bad} onKind={(kind) => up(i, { kind })} onValue={(n) => up(i, { value: n ?? NaN })} />
            ) : (
              <Field id={`${id}-v-${i}-v`} label="Rate" required hint="% of the tuition fee.">
                <UnitInput id={`${id}-v-${i}-v`} label="Rate" unit="pct" cur={cur} value={Number.isNaN(x.value) ? null : x.value} invalid={bad} onUnit={() => undefined} onValue={(n) => up(i, { value: n ?? NaN })} fixedUnit />
              </Field>
            )}
            {onTop && every && x.src !== 'bonus' && !ipOnly && (
              <>
                {/* Jovial, 16 Dec: the same term as University terms, Invoice on */}
                <Field id={`${id}-w-${i}`} label="Invoice on" required hint="The day the line is dated and can be invoiced. It matters when GSP is paid once; otherwise each line is invoiced with its study period or year.">
                  <SelectInput id={`${id}-w-${i}`} value={x.when} onChange={(e) => up(i, { when: e.target.value as AddlWhen })}>
                    {ADDL_WHEN.map((w) => (
                      <option key={w} value={w}>
                        {ADDL_WHEN_LABEL[w]}
                      </option>
                    ))}
                  </SelectInput>
                </Field>
                <Field id={`${id}-p-${i}`} label="How and when GSP is paid" required hint={x.kind === 'Amount' ? 'An amount is paid in full each time: each study period, each year, or once.' : 'A % of each study period’s fee, each year’s fees, or the first-year fee.'}>
                  <SelectInput id={`${id}-p-${i}`} value={addlPaidOf({ kind: x.kind, paid: x.paid })} onChange={(e) => up(i, { paid: e.target.value as AddlPaid })}>
                    {opts(ADDL_PAID)}
                  </SelectInput>
                </Field>
              </>
            )}
            {!every && (
              // Jovial, 18 Dec: a milestone or a tier asks how its students are counted, here (not at the top of the page);
              // no Retrospective or Counted per country (a tier's band sets every student in the year)
              <>
                <Field id={`${id}-cp-${i}`} label="Counted per" required>
                  <SelectInput id={`${id}-cp-${i}`} value={x.countedPer ?? 'Calendar year'} onChange={(e) => up(i, { countedPer: e.target.value as UniCountedPer })}>
                    {opts(UNI_COUNTED_PER)}
                  </SelectInput>
                </Field>
                {(x.countedPer ?? 'Calendar year') === 'Academic year' ? (
                  <Field id={`${id}-ys-${i}`} label="The academic year starts in" required hint="As the contract has it.">
                    <SelectInput id={`${id}-ys-${i}`} value={String(x.yearStart ?? 1)} onChange={(e) => up(i, { yearStart: Number(e.target.value) })}>
                      {MONTHS.map((m, j) => (
                        <option key={m} value={String(j + 1)}>
                          {m}
                        </option>
                      ))}
                    </SelectInput>
                  </Field>
                ) : (
                  <span aria-hidden="true" />
                )}
              </>
            )}
            {/* Jovial, 16 Dec: study mode is one of the conditions (Add condition), not a field of its own */}
            <div className="crule__wide">
              <CondEditor id={`${id}-cond-${i}`} value={x.cond} o={o} onChange={(cond) => up(i, { cond })} />
            </div>
          </RuleCard>
        );
      })}
    </RuleList>
  );
}

/* ---------- bonus schemes (GSP's own) ---------- */

export const schemeBad = (b: BonusScheme) =>
  !b.name.trim() ? 'Name the bonus scheme.' : b.per === 'By count' ? (!b.bands.length || b.bands.some((x) => !(x.value > 0) || !(x.from >= 1)) ? 'Add the counts and the bonus for each.' : null) : !(b.value > 0) ? 'Enter the bonus.' : b.per === 'At a number' && !((b.threshold ?? 0) >= 1) ? 'Enter the number of students.' : condBad(b.cond);
export function SchemesEditor({ id, items, onChange, o, cur, tried, countedLabel }: { id: string; items: BonusScheme[]; onChange: (b: BonusScheme[]) => void; o: CondOpts; cur: string; tried: boolean; countedLabel: string }) {
  const up = (i: number, p: Partial<BonusScheme>) => onChange(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <RuleList id={id} empty="No bonus schemes." add="Add bonus scheme" onAdd={() => onChange([...items, { id: newRowId('bs'), name: '', per: BONUS_PER[0], kind: 'Amount', value: NaN, threshold: null, bands: [], retro: true, perCountry: false, cond: {} }])} error={tried ? items.map(schemeBad).find(Boolean) : null}>
      {items.map((b, i) => (
        <RuleCard key={b.id} title={b.name || `Bonus scheme ${i + 1}`} removeLabel={`Remove bonus scheme ${i + 1}`} onRemove={() => onChange(items.filter((_, j) => j !== i))}>
          <Field id={`${id}-name-${i}`} label="Name" required className="crule__wide">
            <TextInput id={`${id}-name-${i}`} placeholder="Like: Volume bonus 2027" value={b.name} invalid={tried && !b.name.trim()} onChange={(e) => up(i, { name: e.target.value })} />
          </Field>
          <Field id={`${id}-per-${i}`} label="How it’s paid" required>
            <SelectInput id={`${id}-per-${i}`} value={b.per} onChange={(e) => up(i, { per: e.target.value as BonusScheme['per'] })}>
              {BONUS_PER.map((x) => (
                <option key={x} value={x}>
                  {BONUS_PER_LABEL[x]}
                </option>
              ))}
            </SelectInput>
          </Field>
          {b.per === 'At a number' && (
            <Field id={`${id}-n-${i}`} label="Students" required>
              <TextInput id={`${id}-n-${i}`} inputMode="numeric" value={numText(b.threshold)} invalid={tried && !((b.threshold ?? 0) >= 1)} onChange={(e) => up(i, { threshold: numOf(e.target.value) })} />
            </Field>
          )}
          {b.per !== 'By count' ? (
            <KindValue id={`${id}-v-${i}`} label={b.per === 'At a number' ? 'Bonus, once' : 'Bonus per student'} pctOf="the first-year fee" kind={b.kind} value={b.value} cur={cur} invalid={tried && !(b.value > 0)} onKind={(kind) => up(i, { kind })} onValue={(n) => up(i, { value: n ?? NaN })} />
          ) : (
            <div className="crule__wide">
              {/* Jovial, 10 Dec: what "per student" means here */}
              <p className="cform__hint">Each band is a number of students enrolled in the year. Every student is paid the band’s bonus{b.retro ? ': the band reached sets it for every student in the year' : ': the band they fell in'}.</p>
              <CountBands id={`${id}-cb-${i}`} bands={b.bands} cur={cur} onChange={(bands) => up(i, { bands })} />
            </div>
          )}
          <Field id={`${id}-cp-${i}`} label="Counted per" optional hint={`Empty: ${countedLabel}.`}>
            <SelectInput id={`${id}-cp-${i}`} placeholder={`As the terms (${countedLabel})`} allowEmpty value={b.countedPer ?? ''} onChange={(e) => up(i, { countedPer: (e.target.value || undefined) as BonusScheme['countedPer'] })}>
              {opts(UNI_COUNTED_PER)}
            </SelectInput>
          </Field>
          {/* Jovial, 10 Dec: switches, as the tiers' Retrospective and nationality are */}
          <div className="crule__wide ced__toggles">
            <Toggle id={`${id}-retro-${i}`} label="Retrospective" hint="On: students who enrolled before the number was reached get it too. Off: only those from then on." checked={b.retro} onChange={(retro) => up(i, { retro })} />
            <Toggle id={`${id}-pc-${i}`} label="Counted per student nationality" hint="On: students of each nationality are counted on their own." checked={b.perCountry} onChange={(perCountry) => up(i, { perCountry })} />
          </div>
          <div className="crule__wide">
            <CondEditor id={`${id}-cond-${i}`} value={b.cond} o={o} onChange={(cond) => up(i, { cond })} />
          </div>
        </RuleCard>
      ))}
    </RuleList>
  );
}
function CountBands({ id, bands, cur, onChange }: { id: string; bands: CountBand[]; cur: string; onChange: (b: CountBand[]) => void }) {
  const up = (i: number, p: Partial<CountBand>) => onChange(bands.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <div className="ccount" id={id}>
      {bands.map((x, i) => (
        <div key={i} className="ccount__row">
          <Field id={`${id}-f-${i}`} label="From (students)" required>
            <TextInput id={`${id}-f-${i}`} inputMode="numeric" value={numText(x.from)} onChange={(e) => up(i, { from: numOf(e.target.value) ?? NaN })} />
          </Field>
          <Field id={`${id}-t-${i}`} label="To" optional>
            <TextInput id={`${id}-t-${i}`} inputMode="numeric" placeholder="and above" value={numText(x.to)} onChange={(e) => up(i, { to: numOf(e.target.value) })} />
          </Field>
          <KindValue id={`${id}-v-${i}`} label="Bonus per student" pctOf="the first-year fee" kind={x.kind} value={x.value} cur={cur} onKind={(kind) => up(i, { kind })} onValue={(n) => up(i, { value: n ?? NaN })} />
          <button type="button" className="icon-btn ccount__x" aria-label={`Remove count ${i + 1}`} onClick={() => onChange(bands.filter((_, j) => j !== i))}>
            <Icon name="close" size={16} />
          </button>
        </div>
      ))}
      <AddButton onClick={() => onChange([...bands, { from: bands.length ? (bands[bands.length - 1].to ?? bands[bands.length - 1].from) + 1 : 1, to: null, value: NaN, kind: 'Amount' }])}>Add a count</AddButton>
    </div>
  );
}

/* ---------- notice milestones ---------- */

export const milestoneBad = (m: Milestone) => (!(m.count >= 1) ? 'Enter the number of enrolments.' : !(m.amount > 0) ? 'Enter the milestone’s amount.' : null);
export function MilestonesEditor({ id, items, onChange, tried, cur }: { id: string; items: Milestone[]; onChange: (m: Milestone[]) => void; tried: boolean; cur?: string }) {
  // Jovial, 18 Dec: rows like tier bands (Number of enrolments, Amount), Add milestone adds a row
  const up = (i: number, p: Partial<Milestone>) => onChange(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const err = tried ? (items.length ? items.map(milestoneBad).find(Boolean) : 'Add at least one milestone.') : null;
  return (
    <div className="cbands cbands--ms" id={id}>
      {items.length > 0 && (
        <div className="cbands__head" aria-hidden="true">
          <span>Number of enrolments</span>
          <span>{cur ? `Amount (${cur})` : 'Amount'}</span>
          <span />
        </div>
      )}
      {items.map((m, i) => (
        <div key={i} className="cbands__row">
          <TextInput id={`${id}-n-${i}`} aria-label={`Milestone ${i + 1}: number of enrolments`} inputMode="numeric" value={numText(Number.isNaN(m.count) ? null : m.count)} invalid={tried && !(m.count >= 1)} onChange={(e) => up(i, { count: numOf(e.target.value) ?? NaN })} />
          <TextInput id={`${id}-a-${i}`} aria-label={`Milestone ${i + 1}: amount`} inputMode="decimal" value={numText(Number.isNaN(m.amount) ? null : m.amount)} invalid={tried && !(m.amount > 0)} onChange={(e) => up(i, { amount: numOf(e.target.value) ?? NaN })} />
          <button type="button" className="icon-btn" aria-label={`Remove milestone ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))}>
            <Icon name="close" size={16} />
          </button>
        </div>
      ))}
      {err && (
        <p className="field__msg field__msg--error" role="alert">
          {err}
        </p>
      )}
      <button type="button" className="btn btn--secondary btn--sm iadd" onClick={() => onChange([...items, { count: NaN, amount: NaN }])}>
        <Icon name="plus" size={16} /> Add milestone
      </button>
    </div>
  );
}

/** Intake months, picked from a calendar list (a notice's Intake months). */
export { COMM_LEVELS };
