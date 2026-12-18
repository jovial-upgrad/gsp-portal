import { DateInput } from '../../components/DateInput';
/**
 * The fee and dates commission is worked out from (Jovial, 9 Nov), in an application's Key details for GSP's roles:
 * the student's tuition fee and scholarship a year, the day the course starts, and a date per study period the
 * university pays on, for the trigger its terms use (Census date, Enrolment confirmed on, Fees paid on). The
 * application's Admissions officer fills them in; nothing is assumed, and the application can't be Student enrolled
 * until the ones commission needs are in (`enrolBlock`). Each change is logged on the application.
 *
 * Jovial, 10 Nov (the sandbox's inputs): what some universities pay on, shown only when the terms need it: the campus,
 * later years' fees, units (name, fee, census) for a per-unit payer, fee payments for an each-payment payer, credit
 * points a year, the student type (Australia) and a leave of absence. Study period 1's census date starts from the
 * course intake's (D6); a census date left empty is estimated (start + Settings' weeks). Who entered the fee, and when,
 * is kept (D7). GSP's roles only: the RP never sees any of this.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useCanEdit } from '../../proto/commAccess';
import { useKeepTop } from './parts';
/**
 * Key details' pencils (17 Nov): for a role whose permissions let it change commission Key details, even inside a
 * view-only application. Jovial, 17 Dec (V26, V32): read from Permission Roles' Commission Key details for every GSP role
 * (View and Edit: pencils; View: none), no longer from a role's own list.
 */
const EditOnly = ({ children }: { children: ReactNode }) => (useCanEdit('contract') ? <>{children}</> : null);
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { money } from '../../data/courses';
import { STATUS, STATUS_ORDER, blankFees, courseOf, type AppFees, type Application, type StatusKey } from '../../data/applications';
import { compute, feesMissing, settleAll } from './engine';
import { PAY_UNITS, TRIGGERS, dayText, type FeeGateField } from './model';
import { Field, SelectInput } from '../../components/forms';
import { MoneyInput } from '../../components/MoneyInput';
import { keepMonth, periodMonths, plusDays } from './pricing';
import { commState, ctxOf, earningPeriods, enrolmentsOf, intakeCensus, pastAcceptance, termsForCourse, useComm } from './store';

/** Finance, 1 Dec: the fee details Settings' gate asks for that aren't in yet (per unit and per payment: no tuition a year). */
export function gateMissing(a: Pick<Application, 'courseId' | 'fees'>): string[] {
  const s = commState().settings;
  const f = a.fees;
  const empty: Record<FeeGateField, boolean> = { 'tuition fee': f?.tuition == null, scholarship: f?.scholarship == null };
  return (s.feeGateFields ?? []).filter((k) => empty[k]);
}
/** Whether a status is at or past Settings' fee gate (the first status past the visa stage). */
export const pastFeeGate = (status: string) => status !== 'closed' && STATUS_ORDER.indexOf(status as StatusKey) >= STATUS_ORDER.indexOf(commState().settings.feeGateFrom as StatusKey);
const listText = (miss: string[]) => (miss.length === 1 ? miss[0] : `${miss.slice(0, -1).join(', ')} and ${miss[miss.length - 1]}`);

/** Why the application can't be Student enrolled yet (empty: it can). */
export function enrolBlock(a: Pick<Application, 'courseId' | 'fees'>): string {
  const { terms } = termsForCourse(a.courseId);
  const miss = [...feesMissing({ fees: a.fees }, terms, { country: courseOf(a)?.uni.country, studentTypes: commState().settings.studentTypes, typeCountries: commState().settings.studentTypeCountries })];
  if (!miss.length) return '';
  const list = miss.length === 1 ? miss[0] : `${miss.slice(0, -1).join(', ')} and ${miss[miss.length - 1]}`;
  return `Add the ${list} in Key details › Contract details first: commission is worked out from them.`;
}

/**
 * D27 (Jovial, 10 Nov): moving an application back from Student enrolled is blocked once any of its commission lines is
 * kept (invoiced, requested or paid); before that its lines simply stop (the enrolment is undone).
 */
export function leaveBlock(a: Pick<Application, 'id' | 'status'> & Partial<Pick<Application, 'courseId' | 'fees'>>, to: string): string {
  // Finance, 1 Dec: past the visa stage (Settings), Admissions must have entered the fees
  if (to && a.courseId && to in STATUS && !pastFeeGate(a.status) && pastFeeGate(to)) {
    const miss = gateMissing({ courseId: a.courseId, fees: a.fees ?? blankFees() });
    if (miss.length) return `Add the ${listText(miss)} in Key details › Contract details first: past the visa stage, Finance checks commission from them.`;
  }
  // 17 Nov (Jovial): from Confirmation letter received (Settings), commission is forecast, so the fee, the scholarship and
  // the course start are needed before the move; the rest (census dates, units, student type) by Student enrolled
  if (to && to !== 'enrolled' && a.courseId && !pastAcceptance(a.status) && pastAcceptance(to)) {
    const { terms } = termsForCourse(a.courseId);
    const early = ['tuition fee', 'scholarship', 'course start date'];
    const miss = feesMissing({ fees: a.fees }, terms).filter((m) => early.includes(m));
    if (miss.length) return `Add the ${miss.length === 1 ? miss[0] : `${miss.slice(0, -1).join(', ')} and ${miss[miss.length - 1]}`} in Key details › Contract details first: commission is forecast from this status.`;
  }
  if (a.status !== 'enrolled' || to === 'enrolled' || !to) return '';
  const kept = Object.values(commState().frozen).filter((f) => f.app === a.id);
  return kept.length ? `${kept.length} commission ${kept.length === 1 ? 'line is' : 'lines are'} already invoiced or paid, so the application stays at Student enrolled. Ask Finance to adjust the lines instead.` : '';
}

type Kind = 'money' | 'date' | 'text' | 'number' | 'lines' | 'select';
/** The study period dates the university's trigger needs, as Key details shows them. */
function datesWanted(courseId: string) {
  const { terms, periods } = termsForCourse(courseId);
  const trig = TRIGGERS.find((t) => t.label === terms?.trigger) ?? TRIGGERS[0];
  return { trig, periods };
}

type FeeProps = { a: Application; me?: string; currency: string; update: (fn: (a: Application) => Application) => void; log: (text: string) => void; say: (m: string) => void };
/** Jovial, 18 Dec: what Contract details needs, shared by its rows (pencils) and the line record's one-Edit frame. */
function useFeeModel({ a, me, update, log, say }: FeeProps) {
  const st = useComm(); // the university's terms can change while the page is open
  const f = a.fees ?? blankFees();
  const { trig } = datesWanted(a.courseId);
  const { terms } = termsForCourse(a.courseId);
  // Q136 (Jovial, 16 Nov): only the study periods that earn commission, and the years they fall in
  const earn = earningPeriods(a.courseId, a.fees);
  const periods = earn.periods;
  const course = courseOf(a);
  // Jovial, 18 Dec: once a year-1 university line is invoiced the fees stay as they are: Finance corrects a line by
  // hand or with a credit note. A study period's date locks once its own line is invoiced; later periods still take theirs.
  const kept = useMemo(() => {
    const extra = enrolmentsOf([a], []);
    return compute(settleAll(st, ctxOf(), extra), ctxOf(), extra).txs.filter((x) => x.app === a.id && x.side === 'uni' && x.type === 'Course commission' && (x.year ?? 1) <= 1 && !!x.invoice);
  }, [st, a]);
  const keptPeriods = new Set(kept.map((x) => (x.period ?? 1) - 1));
  const locked = kept.length > 0;
  const lockNote = 'Year 1 is invoiced: Finance corrects the lines by hand or with a credit note.';
  const set = (p: Partial<AppFees>, line: string) => {
    update((x) => ({ ...x, fees: { ...(x.fees ?? blankFees()), ...p } }));
    log(line);
    say(`${line}.`);
  };
  // D7: who entered the fee and when, shown on the line's working and on Raise invoice
  const setFee = (p: Partial<AppFees>, line: string) => set({ ...p, feeBy: { by: me ?? '', at: Date.now() } }, line);
  // D6: study period 1's census date starts from the course intake's, when the Institution team keeps one
  const fromIntake = trig.field === 'census' && terms?.trigger === 'Census date' ? intakeCensus(a.courseId, a.intake) : '';
  useEffect(() => {
    if (!fromIntake || f.census[0]) return;
    update((x) => {
      const fx = x.fees ?? blankFees();
      if (fx.census[0]) return x;
      return { ...x, fees: { ...fx, census: [fromIntake, ...fx.census.slice(1)] }, history: [...x.history, { at: Date.now(), who: 'gsp', text: `Census date for study period 1 started from the course intake: ${dayText(fromIntake)}`, by: me ?? '' }] };
    });
  }, [fromIntake]); // eslint-disable-line react-hooks/exhaustive-deps
  const est = (k: number) => {
    // Jovial, 18 Dec (Q2): a later study period's fees paid date is estimated from period 1's by the frequency; shown, never saved
    if (trig.field === 'paid' && k > 0 && f.paid[0] && terms) return keepMonth(f.paid[0], periodMonths(PAY_UNITS.find((x) => x.label === terms.payUnit)?.per || 1, k + 1));
    // an empty census date is estimated from the study period's start (Settings' weeks); shown, never saved
    if (trig.field !== 'census' || !f.start || !terms) return '';
    const months = 12 / Math.max(1, PAY_UNITS.find((x) => x.label === terms.payUnit)?.per || 1);
    const start = new Date(`${f.start}T00:00:00Z`);
    start.setUTCMonth(start.getUTCMonth() + Math.round(months * k));
    const weeks = terms.trigger === 'Withdrawal deadline' ? terms.triggerWeeks ?? st.settings.fallbackWeeks : st.settings.fallbackWeeks;
    return plusDays(start.toISOString().slice(0, 10), weeks * 7);
  };
  const years = Math.min(earn.years, Math.max(1, Math.ceil((course.months ?? 12) / 12)));
  // Jovial, 16 Dec: every frequency is a period of the year, so the fee a year is always asked
  const byYear = true;
  const isAU = st.settings.studentTypeCountries.includes(course.uni.country);
  const setDate = (k: number, v: string) => {
    const list = [...f[trig.field]];
    while (list.length <= k) list.push('');
    list[k] = v;
    set({ [trig.field]: list } as Partial<AppFees>, `Set the ${trig.date.toLowerCase()} for study period ${k + 1} to ${dayText(v)}`);
  };
  return { st, f, trig, terms, periods, course, keptPeriods, locked, lockNote, set, setFee, est, years, byYear, isAU, setDate };
}

export function FeeRows(props: FeeProps) {
  const { currency } = props;
  const { st, f, trig, periods, keptPeriods, locked, lockNote, set, setFee, est, years, byYear, isAU, setDate } = useFeeModel(props);
  return (
    <>
      {locked && <p className="cfee-lock muted">{lockNote}</p>}
      {byYear && <FeeRow locked={locked} id="fee" k="Tuition fee a year" kind="money" currency={currency} value={f.tuition} note={f.feeBy?.by ? `Entered by ${f.feeBy.by}, ${dayText(new Date(f.feeBy.at).toISOString().slice(0, 10))}` : undefined} onSave={(n) => setFee({ tuition: n as number }, `Set the tuition fee to ${money(n as number, currency)} a year`)} />}
      <FeeRow locked={locked} id="schol" k="Scholarships and discounts, first year" kind="money" currency={currency} zero hint="Everything the university takes off the tuition fee a year, scholarships and discounts together, as on the COI or offer letter (0 for none). Net tuition takes it off." value={f.scholarship} onSave={(n) => setFee({ scholarship: n as number }, `Set the scholarship to ${money(n as number, currency)} a year`)} />
      {/* Jovial, 18 Dec: no material fee field */}
      {byYear && years > 1 &&
        Array.from({ length: years - 1 }, (_, i) => (
          <FeeRow locked={locked} key={`y${i}`} id={`yfee-${i}`} k={`Tuition fee, year ${i + 2}`} kind="money" currency={currency} value={f.yearFees?.[i + 1] ?? null} note="Empty: the same as year 1." onSave={(n) => {
            const list = [...(f.yearFees ?? [])];
            while (list.length <= i + 1) list.push(null);
            list[i + 1] = n as number;
            setFee({ yearFees: list }, `Set the year ${i + 2} tuition fee to ${money(n as number, currency)}`);
          }} />
        ))}
      {isAU && st.settings.studentTypes.length > 0 && <FeeRow locked={locked} id="stype" k="Student type" kind="select" options={st.settings.studentTypes} value={f.studentType ?? null} onSave={(v) => set({ studentType: v as string }, `Set the student type to ${v}`)} />}
      {/* Jovial, 18 Dec: no Course ends and no leave of absence: the study periods run for the course's own length */}
      <FeeRow locked={locked} id="start" k="Course starts" kind="date" value={f.start || null} onSave={(v) => set({ start: v as string }, `Set the course start date to ${dayText(v as string)}`)} />
      {periods > (trig.field === 'confirmed' ? 1 : 0) && (
        <PeriodDates
          label={trig.date}
          n={periods}
          skipFirst={trig.field === 'confirmed'}
          values={f[trig.field]}
          est={est}
          onSave={setDate}
          locked={keptPeriods}
        />
      )}
      {/* Jovial, 18 Dec: no campus here; the course's campus is used, and How it was worked out names it when a rule used it */}
    </>
  );
}

/**
 * A Key details line Admissions fills in: the value (or Not added yet) with a pencil, then a field with Save and Cancel.
 * Jovial, 3 Dec: also Course details' dates and Additional details' Acceptance ID and Institution ID (`prefix` "gkey",
 * so the fee gate's link only looks at Contract details' rows).
 */
export const KeyEditRow = (p: Parameters<typeof FeeRow>[0]) => <FeeRow {...p} />;
function FeeRow({ id, k, kind, value, currency, zero, onSave, note, hint, options = [], validate, className = '', prefix = 'gfee', locked = false }: { /** Jovial, 18 Dec: no pencil once year 1 is invoiced */ locked?: boolean; id: string; k: string; kind: Kind; value: number | string | null; currency?: string; zero?: boolean; onSave: (v: number | string) => void; note?: string; hint?: string; options?: string[]; validate?: (v: string) => boolean; className?: string; prefix?: string }) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState('');
  const [bad, setBad] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const pencil = useRef<HTMLButtonElement>(null);
  const empty = value === null || value === '';
  const shown: ReactNode = empty ? (
    <span className="muted">Not added yet</span>
  ) : kind === 'money' ? (
    <span className="num">{money(value as number, currency ?? '')}</span>
  ) : kind === 'date' ? (
    <span className="num">{dayText(value as string)}</span>
  ) : kind === 'lines' ? (
    <span className="num cpre">{String(value)}</span>
  ) : (
    <span>{String(value)}</span>
  );
  const begin = () => {
    setV(empty ? '' : String(value));
    setBad(false);
    setEditing(true);
    window.setTimeout(() => ref.current?.focus(), 30);
  };
  const end = () => {
    setEditing(false);
    window.setTimeout(() => pencil.current?.focus(), 30);
  };
  const save = () => {
    if (kind === 'date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return setBad(true);
      if (v !== value) onSave(v);
      return end();
    }
    if (kind === 'text' || kind === 'select' || kind === 'lines') {
      if (!v.trim() || (validate && !validate(v))) return setBad(true);
      if (v !== value) onSave(kind === 'lines' ? v : v.trim());
      return end();
    }
    const n = Number(v.replace(/[^\d.]/g, ''));
    if (!v.trim() || !Number.isFinite(n) || n < 0 || (!zero && n === 0) || n > 10_000_000) return setBad(true);
    if (n !== value) onSave(n);
    end();
  };
  return (
    <div id={`${prefix}-row-${id}`} className={`cdl__row gedit ${editing ? 'is-editing' : ''} ${className}`}>
      <dt>{editing ? <label htmlFor={`${prefix}-${id}`}>{k}</label> : k}</dt>
      <dd>
        {editing ? (
          <form
            className="gedit__form"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return;
              e.stopPropagation();
              end();
            }}
          >
            {/* Jovial, 10 Dec: a select is its own control, not one inside another */}
            {kind === 'select' ? (
              <span className="gedit__control gedit__control--select">
                <SelectInput id={`${prefix}-${id}`} value={v} placeholder="Choose" invalid={bad} onChange={(e) => (setV(e.target.value), setBad(false))}>
                  {options.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </SelectInput>
              </span>
            ) : (
            <span className={`control gedit__control ${bad ? 'is-invalid' : ''}`}>
              {kind === 'money' && (
                <span className="gedit__cur" aria-hidden="true">
                  {currency}
                </span>
              )}
              {kind === 'lines' ? (
                <textarea id={`${prefix}-${id}`} className="control__input num" rows={3} value={v} aria-invalid={bad || undefined} aria-describedby={hint ? `${prefix}-${id}-hint` : undefined} onChange={(e) => (setV(e.target.value), setBad(false))} />
              ) : (
                <input
                  ref={ref}
                  id={`${prefix}-${id}`}
                  className="control__input num"
                  type={kind === 'date' ? 'date' : 'text'}
                  inputMode={kind === 'money' || kind === 'number' ? 'numeric' : undefined}
                  value={v}
                  aria-invalid={bad || undefined}
                  aria-describedby={bad ? `${prefix}-${id}-err` : undefined}
                  onChange={(e) => {
                    setV(e.target.value);
                    setBad(false);
                  }}
                />
              )}
            </span>
            )}
            {bad && (
              <span id={`${prefix}-${id}-err`} className="gedit__err" role="alert">
                {kind === 'date' ? 'Select a date.' : kind === 'select' ? 'Choose one.' : kind === 'lines' ? hint ?? 'Check each line.' : kind === 'number' ? 'Enter a number.' : zero ? 'Enter the amount as a number (0 for none).' : 'Enter the fee as a number.'}
              </span>
            )}
            {hint && !bad && (
              <span id={`${prefix}-${id}-hint`} className="muted">
                {hint}
              </span>
            )}
            <span className="gedit__acts">
              <Button type="submit" size="sm">
                Save
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={end}>
                Cancel
              </Button>
            </span>
          </form>
        ) : (
          <span className="gedit__val">
            {shown}
            {note && <span className="iw-sub">{note}</span>}
            {!locked && <EditOnly>
              <button ref={pencil} type="button" className="scopy gedit__pen" aria-label={`${empty ? 'Add' : 'Edit'} the ${k.toLowerCase()}`} title={`${empty ? 'Add' : 'Edit'} the ${k.toLowerCase()}`} onClick={begin}>
                <Icon name="edit" size={14} />
              </button>
            </EditOnly>}
          </span>
        )}
      </dd>
    </div>
  );
}

/**
 * Q136 (Jovial, 16 Nov): the trigger dates of the study periods that earn commission, in one compact row instead of a
 * line each: a small grid of numbered periods, each with its date (or the estimate, or Not added yet) and a pencil.
 * Editing one opens a date field in its place.
 */
function PeriodDates({ label, n, skipFirst, values, est, onSave, locked = new Set<number>() }: { /** study periods already invoiced (0-based) */ locked?: Set<number>; label: string; n: number; skipFirst: boolean; values: string[]; est: (k: number) => string; onSave: (k: number, v: string) => void }) {
  const [edit, setEdit] = useState<number | null>(null);
  const [v, setV] = useState('');
  const [bad, setBad] = useState(false);
  const pens = useRef<Record<number, HTMLButtonElement | null>>({});
  const one = label;
  const begin = (k: number) => {
    setV(values[k] ?? '');
    setBad(false);
    setEdit(k);
  };
  const end = (k: number) => {
    setEdit(null);
    window.setTimeout(() => pens.current[k]?.focus(), 30);
  };
  const ks = Array.from({ length: n }, (_, k) => k).filter((k) => !(skipFirst && k === 0));
  return (
    <div className={`cdl__row gedit cper ${edit !== null ? 'is-editing' : ''}`}>
      <dt>{edit !== null ? <label htmlFor="gfee-period">{`${label}, study period ${edit + 1}`}</label> : label}</dt>
      <dd>
        {edit !== null ? (
          <form
            className="gedit__form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return setBad(true);
              if (v !== values[edit]) onSave(edit, v);
              end(edit);
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return;
              e.stopPropagation();
              end(edit);
            }}
          >
            <DateInput id="gfee-period" className="gedit__control" value={v} invalid={bad} aria-describedby={bad ? 'gfee-period-err' : undefined} onChange={({ target: { value: x } }) => (setV(x), setBad(false))} />
            {bad && (
              <span id="gfee-period-err" className="gedit__err" role="alert">
                Select a date.
              </span>
            )}
            <span className="gedit__acts">
              <Button type="submit" size="sm">
                Save
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => end(edit)}>
                Cancel
              </Button>
            </span>
          </form>
        ) : (
          <ol className="cper__list">
            {ks.map((k) => (
              <li key={k} className="cper__item">
                <span className="cper__k" aria-label={`Study period ${k + 1}`}>
                  {k + 1}
                </span>
                {values[k] ? <span className="num">{dayText(values[k])}</span> : est(k) ? <span className="num muted">Est. {dayText(est(k))}</span> : <span className="muted">Not added yet</span>}
                {!locked.has(k) && <EditOnly>
                  <button ref={(el) => { pens.current[k] = el; }} type="button" className="scopy gedit__pen" aria-label={`${values[k] ? 'Edit' : 'Add'} the ${one.toLowerCase()} for study period ${k + 1}`} title={`${values[k] ? 'Edit' : 'Add'} the ${one.toLowerCase()} for study period ${k + 1}`} onClick={() => begin(k)}>
                    <Icon name="edit" size={14} />
                  </button>
                </EditOnly>}
              </li>
            ))}
          </ol>
        )}
      </dd>
    </div>
  );
}

/**
 * Jovial, 18 Dec: Contract details as one frame with one Edit (the line record's Application tab): the values read as
 * rows; Edit turns them all into fields at once, with Save and Cancel at the bottom. Once year 1 is invoiced the fees
 * stay as they are and only the later study periods' dates can still be entered.
 */
// Jovial, 18 Dec (Q12): the application page's Contract details use this frame too; `bare` sits it in the Key details tab
// (no card, no title: the tab names it), `children` adds rows after the fees (Base commission)
export function FeesFrame(props: FeeProps & { title?: string; bare?: boolean; children?: ReactNode }) {
  const { currency, title = 'Commission details', bare, children } = props;
  const m = useFeeModel(props);
  const { f, trig, periods, keptPeriods, locked, lockNote, est, years, isAU, st } = m;
  const canEdit = useCanEdit('contract');
  const [open, setOpen] = useState(false);
  const [tried, setTried] = useState(false);
  // Jovial, 18 Dec: Edit and Cancel keep the frame's top where it was on screen
  const frameRef = useKeepTop<HTMLElement>(open);
  type Draft = { tuition: number | null; scholarship: number | null; yearFees: (number | null)[]; studentType: string; start: string; dates: string[]; campus: string };
  const draftOf = (): Draft => ({ tuition: f.tuition ?? null, scholarship: f.scholarship ?? null, yearFees: Array.from({ length: Math.max(0, years - 1) }, (_, i) => f.yearFees?.[i + 1] ?? null), studentType: f.studentType ?? '', start: f.start ?? '', dates: Array.from({ length: periods }, (_, k) => f[trig.field][k] ?? ''), campus: f.campus ?? '' });
  const [d, setD] = useState<Draft>(draftOf);
  useEffect(() => setOpen(false), [props.a.id]);
  const first = trig.field === 'confirmed' ? 1 : 0;
  const ks = Array.from({ length: periods }, (_, k) => k).filter((k) => k >= first);
  const openDates = ks.filter((k) => !keptPeriods.has(k));
  const editable = canEdit && (!locked || openDates.length > 0);
  const errs = {
    tuition: !locked && !(d.tuition != null && d.tuition > 0) ? 'Enter the tuition fee.' : null,
    scholarship: !locked && !(d.scholarship != null && d.scholarship >= 0) ? 'Enter the amount (0 for none).' : null,
  };
  const save = () => {
    setTried(true);
    if (errs.tuition || errs.scholarship) return;
    const p: Partial<AppFees> = {};
    const words: string[] = [];
    if (!locked) {
      if (d.tuition !== (f.tuition ?? null)) (p.tuition = d.tuition!, words.push(`tuition fee ${money(d.tuition!, currency)} a year`));
      if (d.scholarship !== (f.scholarship ?? null)) (p.scholarship = d.scholarship!, words.push(`scholarships and discounts ${money(d.scholarship!, currency)}`));
      const yf = [f.yearFees?.[0] ?? null, ...d.yearFees];
      if (d.yearFees.some((n, i) => n !== (f.yearFees?.[i + 1] ?? null))) (p.yearFees = yf, words.push('the later years’ tuition fees'));
      if (d.studentType && d.studentType !== (f.studentType ?? '')) (p.studentType = d.studentType, words.push(`student type ${d.studentType}`));
      if (d.start && d.start !== (f.start ?? '')) (p.start = d.start, words.push(`course start ${dayText(d.start)}`));
      if (d.campus && d.campus !== (f.campus ?? '')) (p.campus = d.campus, words.push(`campus ${d.campus}`));
    }
    const list = [...f[trig.field]];
    let datesChanged = false;
    openDates.forEach((k) => {
      if ((d.dates[k] ?? '') !== (list[k] ?? '') && d.dates[k]) {
        while (list.length <= k) list.push('');
        list[k] = d.dates[k];
        datesChanged = true;
        words.push(`${trig.date.toLowerCase()} ${k + 1} ${dayText(d.dates[k])}`);
      }
    });
    if (datesChanged) (p as Record<string, unknown>)[trig.field] = list;
    setOpen(false);
    setTried(false);
    if (!words.length) return;
    const feeTouched = p.tuition != null || p.scholarship != null || p.yearFees != null;
    (feeTouched ? m.setFee : m.set)(p, `Changed the key details: ${words.join(', ')}`);
  };
  const money0 = (n: number | null | undefined) => (n != null ? money(n, currency) : <span className="cmuted">Not added yet</span>);
  const date0 = (x?: string) => (x ? dayText(x) : <span className="cmuted">Not added yet</span>);
  return (
    <section ref={frameRef} className={bare ? 'cfr cfr--bare' : 'card clr-card cfr'} aria-labelledby={bare ? undefined : `cfr-${props.a.id}`} aria-label={bare ? title : undefined}>
      <div className="cfr__head">
        {!bare && <h2 className="clr-card__title" id={`cfr-${props.a.id}`}>{title}</h2>}
        {editable && !open && (
          <Button size="sm" variant="secondary" iconLeft={<Icon name="edit" size={16} />} onClick={() => (setD(draftOf()), setTried(false), setOpen(true))}>
            Edit
          </Button>
        )}
      </div>
      {locked && <p className="cfee-lock muted">{lockNote}</p>}
      {!open ? (
        <dl className="clr-rows">
          <div className="clr-row"><dt>Tuition fee a year</dt><dd className="num">{money0(f.tuition)}</dd></div>
          <div className="clr-row"><dt>Scholarships and discounts, first year</dt><dd className="num">{money0(f.scholarship)}</dd></div>
          {Array.from({ length: Math.max(0, years - 1) }, (_, i) => (
            <div key={i} className="clr-row"><dt>{`Tuition fee, year ${i + 2}`}</dt><dd className="num">{f.yearFees?.[i + 1] != null ? money(f.yearFees[i + 1]!, currency) : <span className="cmuted">The same as year 1</span>}</dd></div>
          ))}
          {isAU && st.settings.studentTypes.length > 0 && <div className="clr-row"><dt>Student type</dt><dd>{f.studentType || <span className="cmuted">Not added yet</span>}</dd></div>}
          <div className="clr-row"><dt>Course starts</dt><dd className="num">{date0(f.start)}</dd></div>
          {ks.length > 0 && (
            <div className="clr-row"><dt>{trig.date}</dt><dd className="num">{ks.map((k) => (f[trig.field][k] ? dayText(f[trig.field][k]) : est(k) ? `Est. ${dayText(est(k))}` : 'Not added yet')).map((x, i) => `${ks[i] + 1}: ${x}`).join(' · ')}</dd></div>
          )}
          {children}
        </dl>
      ) : (
        <form className="iform__grid cfr__form" onSubmit={(e) => (e.preventDefault(), save())}>
          <Field id="cfr-fee" label={`Tuition fee a year (${currency})`} required error={tried ? errs.tuition : null}>
            <MoneyInput id="cfr-fee" value={d.tuition} disabled={locked} invalid={tried && !!errs.tuition} onChange={(n) => setD({ ...d, tuition: n })} />
          </Field>
          <Field id="cfr-schol" label={`Scholarships and discounts, first year (${currency})`} required error={tried ? errs.scholarship : null}>
            <MoneyInput id="cfr-schol" value={d.scholarship} disabled={locked} invalid={tried && !!errs.scholarship} onChange={(n) => setD({ ...d, scholarship: n })} />
          </Field>
          {d.yearFees.map((n, i) => (
            <Field key={i} id={`cfr-y${i}`} label={`Tuition fee, year ${i + 2} (${currency})`} optional>
              <MoneyInput id={`cfr-y${i}`} value={n} disabled={locked} onChange={(x) => setD({ ...d, yearFees: d.yearFees.map((y, j) => (j === i ? x : y)) })} />
            </Field>
          ))}
          {isAU && st.settings.studentTypes.length > 0 && (
            <Field id="cfr-stype" label="Student type">
              <SelectInput id="cfr-stype" value={d.studentType} placeholder="Choose" disabled={locked} onChange={(e) => setD({ ...d, studentType: e.target.value })}>
                {st.settings.studentTypes.map((o) => <option key={o} value={o}>{o}</option>)}
              </SelectInput>
            </Field>
          )}
          <Field id="cfr-start" label="Course starts">
            <DateInput id="cfr-start" value={d.start} disabled={locked} onChange={(e) => setD({ ...d, start: e.target.value })} />
          </Field>
          {ks.map((k) => (
            <Field key={k} id={`cfr-d${k}`} label={`${trig.date}, study period ${k + 1}`} hint={!d.dates[k] && est(k) ? `Estimated ${dayText(est(k))}` : keptPeriods.has(k) ? 'Invoiced: kept as it is.' : undefined}>
              <DateInput id={`cfr-d${k}`} value={d.dates[k] ?? ''} disabled={keptPeriods.has(k)} onChange={(e) => setD({ ...d, dates: d.dates.map((x, j) => (j === k ? e.target.value : x)) })} />
            </Field>
          ))}
          <div className="iform__wide cfr__acts">
            <Button type="button" variant="secondary" onClick={() => (setOpen(false), setTried(false))}>
              Cancel
            </Button>
            <Button type="submit">Save</Button>
          </div>
        </form>
      )}
    </section>
  );
}
