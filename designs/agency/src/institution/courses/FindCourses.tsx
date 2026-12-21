import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useHides } from '../../proto/viewOnly';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Button } from '../../components/Button';
import { SearchPick } from '../records/SearchPick';
import { Icon } from '../../components/Icon';
import { Checkbox, Field, Form, SelectInput, Switch } from '../../components/forms';
import { Sheet } from '../../components/Sheet';
import { COUNTRIES } from '../../data/partners';
import { fullName, type Student } from '../../data/students';
import { FLAG, FLAG_COLOURS, earnText, feeNote, money, pricedFor, type Course } from '../../data/courses';
import {
  AREAS,
  DESTINATIONS,
  bounds,
  campusesFor,
  LEVELS,
  NEED_LABEL,
  NO_FILTERS,
  SORTS,
  currencyOf,
  intakeMonths,
  missingNeed,
  needOk,
  results,
  runSearch,
  soFar,
  universitiesFor,
  catalogue,
  type CourseSearch,
  type Filters,
  type Need,
  tagList,
  tagsFor,
} from './search';
import { CourseSheet } from './CourseSheet';
import { StudentPick, ShortNudge, type Nudge } from '../../screens/courses/Shortlist';
import { MultiPick } from '../../components/MultiPick';
import { RangeSlider } from '../../components/RangeSlider';
import { CompareBar, CompareSheet, DownloadSheet, MAX_PICK, type Sender } from '../../screens/courses/Compare';
import { IntakePill, UniMark, campusLabel, duration } from './parts';
import '../../screens/courses/courses.css';

type SetSearch = (fn: (s: CourseSearch) => CourseSearch) => void;
const ease = [0.2, 0.8, 0.2, 1] as const;
const TOP = ['India', 'Bangladesh', 'Nepal', 'Sri Lanka', 'Vietnam', 'Pakistan', 'Philippines', 'Nigeria', 'Ghana', 'Kenya'];

/**
 * Find courses. Optionally for one of the agency's students (their country and state then decide what they can
 * apply to), one search box (course, university or city, in plain words, typos allowed), and the five things the
 * brief needs before results mean anything: destination, the student's country and state, level and area, plus
 * the intake, if they have one in mind.
 * After the first search, results follow every change. Filters on the left (a sheet on phones), results on the right.
 */
export function FindCourses({
  s,
  set,
  canApply,
  agency,
  onApply,
  students = [],
  home,
  onShortlist,
  onOpenShortlist,
  from,
}: {
  s: CourseSearch;
  set: SetSearch;
  /** While GSP verifies the agency, applying waits. */
  canApply: boolean;
  agency: string;
  onApply: (c: Course) => void;
  /** The agency's students, to search for one of them. None while GSP verifies the agency. */
  students?: Student[];
  /** The agency's own country and state: where a search that isn't for a student starts. */
  home: { country: string; state: string };
  /** Shortlisting keeps the course on the student's profile. */
  onShortlist?: (studentId: string, ids: string[]) => void;
  /** Opens a student's shortlist on their profile, from the nudge after shortlisting. */
  onOpenShortlist?: (studentId: string) => void;
  /** Who a downloaded PDF is from. */
  from?: Sender;
}) {
  // GSP · Finance (6 Nov): Course search without commission
  const noCommission = useHides('courses.commission');
  const noStudents = useHides('courses.students');
  const reduce = useReducedMotion();
  const r = useMemo(() => results(s), [s]);
  const [open, setOpen] = useState<Course | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  // on phones, once results show, the five fields fold into one line that opens again with "Change"
  const [editNeed, setEditNeed] = useState(false);
  const [focused, setFocused] = useState(false);
  const ready = s.searched && needOk(s.need);
  const missing = missingNeed(s.need);
  const tried = s.searched && !ready;

  const setNeed = (k: keyof Need, v: string) =>
    set((p) => ({ ...p, need: { ...p.need, [k]: v, ...(k === 'country' ? { state: '' } : {}) }, shown: 20, ...(k === 'dest' ? { filters: { ...p.filters, unis: [], campuses: [], minFee: 0, maxFee: 0, minMonths: 0, maxMonths: 0, intake: '' } } : {}) }));
  const setFilter = <K extends keyof Filters>(k: K, v: Filters[K]) =>
    set((p) => ({
      ...p,
      filters: {
        ...p.filters,
        [k]: v,
        ...(k === 'maxFee' ? { feeLakh: undefined } : {}),
        // 4 Nov: picking universities keeps only the campuses picked at them
        ...(k === 'unis' && (v as string[]).length ? { campuses: p.filters.campuses.filter((x) => (v as string[]).includes(x.split('|')[0])) } : {}),
      },
      shown: 20,
    }));
  // shortlists belong to students (29 Oct): with one picked, the star is theirs; with none, it lists who to shortlist for
  const student = students.find((x) => x.id === s.studentId);
  const [pickFor, setPickFor] = useState<{ c: Course; anchor: HTMLElement } | null>(null);
  const [nudge, setNudge] = useState<Nudge | null>(null);
  const shortIds = student ? student.shortlist ?? [] : [...new Set(students.flatMap((x) => x.shortlist ?? []))];
  // the "Shortlisted only" filter follows the students' lists: the picked student's, or everyone's
  useEffect(() => {
    if (students.length && shortIds.join() !== s.shortlist.join()) set((p) => ({ ...p, shortlist: shortIds }));
  }, [shortIds.join(), students.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const isShort = (id: string) => s.shortlist.includes(id);
  const toggleFor = (st: Student, c: Course) => {
    const has = !!st.shortlist?.includes(c.id);
    onShortlist?.(st.id, has ? st.shortlist!.filter((x) => x !== c.id) : [...(st.shortlist ?? []), c.id]);
    setNudge({ key: Date.now(), on: !has, student: st, course: `${c.name}, ${c.uni.name}` });
  };
  const onStar = (c: Course, anchor: HTMLElement) => {
    if (student) toggleFor(student, c);
    else if (students.length) setPickFor((p) => (p?.c.id === c.id ? null : { c, anchor }));
    // no students yet (while GSP verifies the agency): a shortlist for this search only
    else set((p) => ({ ...p, shortlist: p.shortlist.includes(c.id) ? p.shortlist.filter((x) => x !== c.id) : [...p.shortlist, c.id] }));
  };
  // up to five courses, ticked to compare or download together
  const [picked, setPicked] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const [downloading, setDownloading] = useState<{ compare: boolean } | null>(null);
  // 3 Dec: compared at the student's region's fees, as the cards show them
  const pickedCourses = picked.map((id) => catalogue.courses.find((c) => c.id === id)).filter((c): c is Course => !!c).map((c) => pricedFor(c, s.need.country));
  const togglePick = (id: string) => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : l.length < MAX_PICK ? [...l, id] : l));
  const search = () => set((p) => runSearch(p));
  // a student, optionally: their country and state decide what they can apply to; none goes back to the agency's
  const pickStudent = (id: string) => {
    const st = students.find((x) => x.id === id);
    set((p) =>
      st
        ? { ...p, student: fullName(st), studentId: st.id, city: st.city || undefined, shortlist: st.shortlist ?? [], need: { ...p.need, country: st.country || st.nationality, state: st.state }, shown: 20 }
        : { ...p, student: undefined, studentId: undefined, city: undefined, need: { ...p.need, country: home.country, state: home.state }, shown: 20 },
    );
  };
  const months = intakeMonths(s.need);
  const active = activeFilters(s);

  return (
    <div className="find">
      <header className="find__head">
        <div className="find__titles">
          <h1 className="page__title">Course search</h1>
          <p className="find__lead">Search courses your student can be offered.</p>
        </div>
        {!noCommission && <div className="find__view">
          <Switch id="fc-view" checked={s.studentView} onChange={(v) => set((p) => ({ ...p, studentView: v }))}>
            Student view
          </Switch>
          <p className="find__view-note">Hides commission while you share your screen.</p>
        </div>}
      </header>

      <Form className="card fsearch" onSubmit={search} aria-label="Search courses">
        {/* Jovial, 14 Dec (as Demo 2): the brief's filters first, the search and the student below them */}
        {ready && (
          <div className={`fneed__summary ${editNeed ? 'is-hidden' : ''}`}>
            <p className="fneed__sum-text">
              {[s.need.dest, [s.need.state, s.need.country].filter(Boolean).join(', '), s.need.level, s.need.area, s.filters.intake ? `${s.filters.intake} intake` : 'Any intake'].join(' · ')}
            </p>
            <button type="button" className="btn btn--link" aria-expanded={editNeed} onClick={() => setEditNeed(true)}>
              Change
            </button>
          </div>
        )}
        {/* the five things the brief needs before results mean anything, as one slim bar */}
        <fieldset className={`fseg ${ready && !editNeed ? 'is-folded' : ''}`}>
          <legend className="vh">Who the course is for (destination, level and area are needed; the rest are optional)</legend>
          <Segment id="fc-dest" label="Destination" value={s.need.dest} options={[...DESTINATIONS]} onChange={(v) => setNeed('dest', v)} error={tried && !s.need.dest} />
          <Segment
            id="fc-country"
            label="Student’s country"
            value={s.need.country}
            options={[...TOP, ...COUNTRIES.map((c) => c.name).filter((n) => !TOP.includes(n)).sort()]}
            onChange={(v) => setNeed('country', v)}
            optional
          />
          <Segment
            id="fc-state"
            label="State or province"
            value={s.need.state}
            options={statesOf(s.need.country)}
            onChange={(v) => setNeed('state', v)}
            disabled={!s.need.country}
            optional
          />
          <Segment id="fc-level" label="Program Level" value={s.need.level} options={[...LEVELS]} onChange={(v) => setNeed('level', v)} error={tried && !s.need.level} />
          <Segment id="fc-area" label="Study Area" value={s.need.area} options={[...AREAS]} onChange={(v) => setNeed('area', v)} error={tried && !s.need.area} />
          <Segment id="fc-intake" label="Intake" value={s.filters.intake} options={s.filters.intake && !months.includes(s.filters.intake) ? [s.filters.intake, ...months] : months} onChange={(v) => setFilter('intake', v)} optional />
        </fieldset>

        <div className="fsearch__row">
          {/* optionally, one of the agency's students: their country and state then fill the bar below */}
          {!noStudents && (
            <div className={`fsearch__who ${s.studentId ? '' : 'is-empty'}`}>
              {/* Jovial, 14 Dec: the student is searchable (type a name) */}
              <SearchPick
                id="fc-student"
                label="Student this search is for (optional)"
                value={s.studentId ?? ''}
                placeholder={students.length ? 'Select student (optional)' : canApply ? 'No students yet: add them in Students' : 'Students open once GSP verifies your agency'}
                options={[...(s.studentId ? [{ value: '', label: 'No student' }] : []), ...students.map((st) => ({ value: st.id, label: `${fullName(st)} · ${st.state ? `${st.state}, ` : ''}${st.country || st.nationality}` }))]}
                onChange={(v) => pickStudent(v)}
              />
            </div>
          )}
          <div className="fsearch__box">
            <Icon name="search" size={20} />
            <input
              id="fc-q"
              type="search"
              className="fsearch__input"
              aria-label="Search by course, university or city, in your own words"
              value={s.text}
              autoComplete="off"
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(e) => {
                const text = e.target.value;
                set((p) => ({ ...p, text }));
              }}
            />
            {!s.text && <RotatingHint paused={focused} />}
          </div>
          <Button type="submit" className="fsearch__go">
            Search
          </Button>
        </div>
      </Form>

      {/* Jovial, 18 Nov: no popular searches; until the search is ready, only what's still needed */}
      {!ready ? (
        tried ? (
        <motion.section
          className="card flanding"
          aria-labelledby="fl-title"
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease }}
        >
            <div className="flanding__need" role="status">
              <Icon name="info" size={18} />
              <div>
                <h2 id="fl-title" className="flanding__title">
                  Choose the {list(missing.map((k) => NEED_LABEL[k]))} to see courses
                </h2>
                <p className="flanding__text">
                  <span className="num">{soFar(s.need).toLocaleString('en-GB')}</span> courses match so far.
                </p>
              </div>
            </div>
        </motion.section>
        ) : null
      ) : (
        <div className="fres">
          <aside className="card ffilters" aria-label="Filters">
            <FilterPanel s={s} setFilter={setFilter} clear={() => set((p) => ({ ...p, filters: { ...NO_FILTERS }, shown: 20 }))} />
          </aside>


          <section className="flist" aria-labelledby="fc-count">
            <div className="fbar">
              <p className="fbar__count" id="fc-count" role="status">
                <strong className="num">
                  {r.list.length} {r.list.length === 1 ? 'course' : 'courses'}
                </strong>
                {/* 3 Dec (from Nesil's 20 Nov): and how many universities they're at */}
                {!r.uni && r.list.length > 0 && ((n) => ` from ${n} ${n === 1 ? 'university' : 'universities'}`)(new Set(r.list.map((x) => x.uni.id)).size)}
                {r.uni && <> at {r.uni.name}</>}
              </p>
              <Button variant="secondary" size="sm" className="fbar__filters" iconLeft={<Icon name="sliders" size={16} />} onClick={() => setFiltersOpen(true)}>
                Filters{active.length ? ` · ${active.length}` : ''}
              </Button>
              <label className="fbar__sort">
                <span>Sort</span>
                <span className="fbar__pick">
                  <SelectInput
                    aria-label="Sort"
                    value={s.sort}
                    onChange={(e) => set((p) => ({ ...p, sort: e.target.value as CourseSearch['sort'] }))}
                    wrapClass="fbar__dd"
                    btnClass="fbar__select"
                    nativeClass="fbar__select"
                    anchorTo=".fbar__pick"
                    minListWidth={260}
                    noChevron
                  >
                    {SORTS.filter(([k]) => !((s.studentView || noCommission) && k === 'earn')).map(([k, t]) => (
                      <option key={k} value={k}>
                        {t}
                      </option>
                    ))}
                  </SelectInput>
                  <Icon name="chevronDown" size={16} className="fbar__chev" />
                </span>
              </label>
            </div>

            {r.alias && (
              <p className="fnote">
                <Icon name="info" size={16} />
                <span>
                  <strong>{r.uni?.name}</strong> was called {r.alias}. Showing its courses.
                </span>
              </p>
            )}
            {/* Jovial, 14 Dec (late): blocked courses are listed last, not hidden */}
            {Object.keys(r.blockedWhy).length > 0 && (
              <p className="fnote">
                <Icon name="info" size={16} />
                <span>
                  <strong className="num">
                    {Object.keys(r.blockedWhy).length} {Object.keys(r.blockedWhy).length === 1 ? 'course is' : 'courses are'} listed last and can’t be applied for:
                  </strong>{' '}
                  {r.hiddenWhy.join(' ')}
                </span>
              </p>
            )}

            {active.length > 0 && (
              <ul className="fchips" aria-label="Filters in use">
                {active.map((a) => (
                  <li key={a.tag ?? a.key}>
                    <button type="button" className="fchip" onClick={() => set((p) => ({ ...p, filters: a.tag ? { ...p.filters, tags: (p.filters.tags ?? []).filter((x) => x !== a.tag) } : { ...p.filters, [a.key]: NO_FILTERS[a.key], ...(a.key === 'maxFee' ? { feeLakh: undefined, minFee: 0 } : {}), ...(a.key === 'maxMonths' ? { minMonths: 0 } : {}) }, shown: 20 }))} aria-label={`Remove filter: ${a.label}`}>
                      {a.label}
                      <Icon name="close" size={14} />
                    </button>
                  </li>
                ))}
                <li>
                  <button type="button" className="btn btn--link fchips__clear" onClick={() => set((p) => ({ ...p, filters: { ...NO_FILTERS }, shown: 20 }))}>
                    Clear filters
                  </button>
                </li>
              </ul>
            )}

            {r.list.length === 0 ? (
              <div className="card fempty">
                <h2 className="fempty__title">No courses match</h2>
                <p className="fempty__text">
                  {active.length
                    ? `${r.before} ${r.before === 1 ? 'course matches' : 'courses match'} your search before the filters. Remove a filter to see more.`
                    : 'Try a different study area or program level, or check the spelling of the course or university.'}
                </p>
                {active.length > 0 && (
                  <Button variant="secondary" size="sm" onClick={() => set((p) => ({ ...p, filters: { ...NO_FILTERS } }))}>
                    Clear filters
                  </Button>
                )}
              </div>
            ) : (
              <ul className="clist">
                {r.list.slice(0, s.shown).map((c, i) => (
                  <CourseCard
                    key={c.id}
                    c={c}
                    i={i}
                    s={s}
                    shortlisted={isShort(c.id)}
                    shortFor={student?.first}
                    onShort={(el) => onStar(c, el)}
                    picked={picked.includes(c.id)}
                    pickable={picked.includes(c.id) || picked.length < MAX_PICK}
                    onPick={() => togglePick(c.id)}
                    onOpen={() => setOpen(c)}
                    canApply={canApply}
                    blockedWhy={r.blockedWhy[c.id]}
                    agency={agency}
                    onApply={onApply}
                  />
                ))}
              </ul>
            )}
            {r.list.length > s.shown && (
              <div className="fmore">
                <Button variant="secondary" onClick={() => set((p) => ({ ...p, shown: p.shown + 20 }))}>
                  Show {Math.min(20, r.list.length - s.shown)} more
                </Button>
                <span className="fmore__note num">
                  Showing {s.shown} of {r.list.length}
                </span>
              </div>
            )}
            {picked.length > 0 && <CompareBar n={picked.length} onClear={() => setPicked([])} onCompare={() => setComparing(true)} onDownload={() => setDownloading({ compare: false })} />}
          </section>
        </div>
      )}

      <Sheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filters"
        footer={
          <Button block onClick={() => setFiltersOpen(false)}>
            Show {r.list.length} {r.list.length === 1 ? 'course' : 'courses'}
          </Button>
        }
      >
        <FilterPanel s={s} setFilter={setFilter} clear={() => set((p) => ({ ...p, filters: { ...NO_FILTERS }, shown: 20 }))} idPrefix="m-" inSheet />
      </Sheet>

      <CourseSheet
        c={open}
        s={s}
        onClose={() => setOpen(null)}
        shortlisted={!!open && isShort(open.id)}
        onShort={(el) => open && onStar(open, el)}
        canApply={canApply}
        agency={agency}
        onApply={() => open && onApply(open)}
        onPick={setOpen}
      />
      <CompareSheet
        open={comparing}
        list={pickedCourses}
        agent={!s.studentView && !noCommission}
        canApply={canApply}
        isShort={isShort}
        onApply={onApply}
        onShort={onStar}
        onClose={() => setComparing(false)}
        onRemove={(id) => {
          setPicked((l) => l.filter((x) => x !== id));
          if (picked.length <= 1) setComparing(false);
        }}
        onDownload={() => {
          // one dialog at a time: the download, then back to the comparison when it closes
          setComparing(false);
          setDownloading({ compare: true });
        }}
      />
      <DownloadSheet
        open={!!downloading}
        list={pickedCourses}
        agent={!s.studentView && !noCommission}
        compare={!!downloading?.compare}
        from={from ?? { org: agency, name: '', email: '' }}
        onClose={() => {
          if (downloading?.compare && picked.length > 1) setComparing(true);
          setDownloading(null);
        }}
      />
      <StudentPick
        anchor={pickFor?.anchor ?? null}
        course={pickFor ? `${pickFor.c.name}, ${pickFor.c.uni.name}` : ''}
        students={students}
        has={(st) => !!pickFor && !!st.shortlist?.includes(pickFor.c.id)}
        onToggle={(st) => pickFor && toggleFor(st, pickFor.c)}
        onClose={() => setPickFor(null)}
      />
      <ShortNudge n={nudge} onView={(st) => onOpenShortlist?.(st.id)} onClose={() => setNudge(null)} />
    </div>
  );
}

/* ---------- pieces ---------- */

/** One part of the "who is it for" bar: a small label with a red asterisk over the chosen value. */
function Segment({
  id,
  label,
  value,
  options,
  onChange,
  error,
  disabled,
  optional,
}: {
  id: string;
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
  error?: boolean;
  disabled?: boolean;
  /** No asterisk, and "Any" can be chosen again. */
  optional?: boolean;
}) {
  return (
    <div className={`fseg__item ${value || optional ? '' : 'is-empty'} ${error ? 'is-error' : ''} ${disabled ? 'is-disabled' : ''}`}>
      <label className="fseg__label" htmlFor={id}>
        {label}
        {!optional && (
          <>
            <span className="field__req" aria-hidden="true">
              *
            </span>
            <span className="vh"> (required)</span>
          </>
        )}
      </label>
      <SelectInput id={id} value={value} disabled={disabled} invalid={error} onChange={(e) => onChange(e.target.value)} wrapClass="fseg__dd" btnClass="fseg__select" anchorTo=".fseg__item" minListWidth={220} noChevron>
        <option value="" disabled={!optional}>
          {optional ? 'Any' : 'Choose'}
        </option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </SelectInput>
      <Icon name="chevronDown" size={16} className="fseg__chev" />
    </div>
  );
}

/** Examples that take turns in the empty search box, so people see they can type it as they'd say it. */
const HINTS = ['Course, university or city', 'MBA in UK under 25 lakhs', 'Data science in Australia, Feb intake', 'Masters in Canada with scholarship', 'Nursing in Australia, no IELTS'];
function RotatingHint({ paused }: { paused: boolean }) {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  const [turns, setTurns] = useState(0);
  // two rounds, then it rests on the first; it pauses while the box has focus, and never moves under reduced motion
  const live = !reduce && !paused && turns < HINTS.length * 2;
  useEffect(() => {
    if (!live) return;
    const t = window.setTimeout(() => {
      setI((x) => (x + 1) % HINTS.length);
      setTurns((n) => n + 1);
    }, 2600);
    return () => window.clearTimeout(t);
  }, [live, i]);
  const at = turns >= HINTS.length * 2 ? 0 : i;
  const text = HINTS[at];
  return (
    <span className="fsearch__ph" aria-hidden="true">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={text}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.28, ease }}
        >
          {at === 0 ? text : `Try “${text}”`}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function statesOf(country: string) {
  const c = COUNTRIES.find((x) => x.name === country);
  return c && c.states.length ? c.states : country ? ['Whole country'] : [];
}

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** Filters an older search or the box may still hold: shown as chips only (3 Dec: the course tags replace their ticks). */
const TOGGLES: [keyof Filters, string][] = [
  ['open', 'Intake open now'],
  ['soon', 'Deadline within 45 days'],
  ['schol', 'Scholarship available'],
  ['noFee', 'No application fee'],
  ['flex', 'English test can wait or be waived'],
  ['psw', 'Post-study work visa'],
];

/** The filters in use, as removable chips. */
function activeFilters(s: CourseSearch) {
  const f = s.filters;
  const cur = currencyOf(s.need);
  const out: { key: keyof Filters; label: string; tag?: string }[] = [];
  if (f.unis.length) {
    const names = f.unis.map((id) => universitiesFor(s.need).find((u) => u.id === id)?.name ?? 'University');
    out.push({ key: 'unis', label: names.length <= 2 ? names.join(', ') : `${names.length} universities` });
  }
  if (f.campuses.length) {
    const names = f.campuses.map((k) => k.split('|')[1]);
    out.push({ key: 'campuses', label: names.length <= 2 ? `${names.join(' and ')} ${names.length === 1 ? 'campus' : 'campuses'}` : `${names.length} campuses` });
  }
  if (f.maxFee || f.minFee)
    out.push({
      key: 'maxFee',
      label: f.feeLakh
        ? `Tuition up to ₹${f.feeLakh} lakh (≈ ${cur} ${f.maxFee.toLocaleString('en-GB')})`
        : f.minFee && f.maxFee
          ? `Tuition ${cur} ${f.minFee.toLocaleString('en-GB')} to ${f.maxFee.toLocaleString('en-GB')}`
          : f.minFee
            ? `Tuition from ${cur} ${f.minFee.toLocaleString('en-GB')}`
            : `Tuition up to ${cur} ${f.maxFee.toLocaleString('en-GB')}`,
    });
  if (f.minMonths || f.maxMonths) {
    const b = bounds(s.need).months;
    out.push({ key: 'maxMonths', label: `${duration(f.minMonths || b[0])} to ${duration(f.maxMonths || b[1])}` });
  }
  TOGGLES.forEach(([k, t]) => f[k] && out.push({ key: k, label: t }));
  (f.tags ?? []).forEach((t) => out.push({ key: 'tags', label: t, tag: t }));
  if (f.shortlisted) out.push({ key: 'shortlisted', label: 'Shortlisted' });
  return out;
}

function FilterPanel({
  s,
  setFilter,
  clear,
  idPrefix = '',
  inSheet = false,
}: {
  s: CourseSearch;
  setFilter: <K extends keyof Filters>(k: K, v: Filters[K]) => void;
  clear: () => void;
  idPrefix?: string;
  /** In the phone sheet, the sheet's own header says "Filters". */
  inSheet?: boolean;
}) {
  const f = s.filters;
  const cur = currencyOf(s.need);
  const b = bounds(s.need);
  const unis = universitiesFor(s.need);
  // 4 Nov: the campuses the search finds, named with their university when there are several
  const campuses = campusesFor(s);
  const oneUni = new Set(campuses.map((x) => x.uni.id)).size === 1;
  const campusName = (x: (typeof campuses)[number]) => (oneUni ? campusLabel(x.campus) : `${x.uni.name} · ${campusLabel(x.campus)}`);
  // six-month steps when every length falls on one (GSP · Institution can enter any number of months)
  const monthStep = (b.months[1] - b.months[0]) % 6 === 0 ? 6 : 1;
  const id = (x: string) => `${idPrefix}ff-${x}`;
  return (
    <div className="fpanel">
      <div className={`fpanel__head ${inSheet ? 'is-sheet' : ''}`}>
        {!inSheet && <h2 className="fpanel__title">Filters</h2>}
        <button type="button" className="btn btn--link fpanel__clear" onClick={clear}>
          Clear
        </button>
      </div>
      <Field id={id('uni')} label="University">
        <MultiPick id={id('uni')} label="University" value={f.unis.map((x) => unis.find((u) => u.id === x)?.name ?? x)} options={unis.map((u) => u.name)} onChange={(names) => setFilter('unis', names.map((n) => unis.find((u) => u.name === n)?.id).filter((x): x is string => !!x))} empty="Any" search />
      </Field>
      {(campuses.length > 1 || f.campuses.length > 0) && (
        <Field id={id('campus')} label="Campus">
          <MultiPick
            id={id('campus')}
            label="Campus"
            value={f.campuses.map((k) => campuses.find((x) => x.key === k)).filter((x): x is (typeof campuses)[number] => !!x).map(campusName)}
            options={campuses.map(campusName)}
            onChange={(names) => setFilter('campuses', names.map((n) => campuses.find((x) => campusName(x) === n)?.key).filter((x): x is string => !!x))}
            empty="Any"
            search={campuses.length > 8}
          />
        </Field>
      )}
      {b.fee[1] > b.fee[0] && (
        <Field id={id('fee')} label={`Tuition a year${cur ? ` (${cur})` : ''}`}>
          <RangeSlider
            id={id('fee')}
            label="Tuition a year"
            min={b.fee[0]}
            max={b.fee[1]}
            step={1000}
            value={[Math.max(b.fee[0], f.minFee || b.fee[0]), Math.min(b.fee[1], f.maxFee || b.fee[1])]}
            format={(n) => `${cur} ${n.toLocaleString('en-GB')}`}
            onChange={([lo, hi]) => {
              setFilter('minFee', lo <= b.fee[0] ? 0 : lo);
              setFilter('maxFee', hi >= b.fee[1] ? 0 : hi);
            }}
          />
        </Field>
      )}
      {b.months[1] > b.months[0] && (
        <Field id={id('dur')} label="Duration">
          <RangeSlider
            id={id('dur')}
            label="Duration"
            min={b.months[0]}
            max={b.months[1]}
            step={monthStep}
            value={[Math.max(b.months[0], f.minMonths || b.months[0]), Math.min(b.months[1], f.maxMonths || b.months[1])]}
            format={duration}
            onChange={([lo, hi]) => {
              setFilter('minMonths', lo <= b.months[0] ? 0 : lo);
              setFilter('maxMonths', hi >= b.months[1] ? 0 : hi);
            }}
          />
        </Field>
      )}
      <div className="fpanel__checks">
        {/* 3 Dec (from Nesil's 20 Nov): the course tags the results carry, from Admin's Course tags; a course shows when it has every one ticked */}
        {tagsFor(s).map(({ tag, n }, i) => (
          <Checkbox key={tag} id={id(`tag${i}`)} checked={(f.tags ?? []).includes(tag)} onChange={(v) => setFilter('tags', v ? [...(f.tags ?? []), tag] : (f.tags ?? []).filter((x) => x !== tag))}>
            {tag} <span className="num fpanel__n">({n})</span>
          </Checkbox>
        ))}
        <Checkbox id={id('short')} checked={f.shortlisted} onChange={(v) => setFilter('shortlisted', v)}>
          Shortlisted only <span className="num">({s.shortlist.length})</span>
        </Checkbox>
      </div>
    </div>
  );
}

function CourseCard({
  c,
  i,
  s,
  shortlisted,
  shortFor,
  onShort,
  picked,
  pickable,
  onPick,
  onOpen,
  canApply,
  blockedWhy,
  agency,
  onApply,
}: {
  c: Course;
  i: number;
  s: CourseSearch;
  shortlisted: boolean;
  /** The student picked in the search: the star shortlists for them; with none, it asks who for. */
  shortFor?: string;
  onShort: (anchor: HTMLElement) => void;
  /** Ticked to compare or download, and whether another can be ticked (up to five). */
  picked: boolean;
  pickable: boolean;
  onPick: () => void;
  onOpen: () => void;
  canApply: boolean;
  /** Why GSP can't recruit the picked student for this course (its university's territory), if it can't. */
  blockedWhy?: string;
  agency: string;
  onApply: (c: Course) => void;
}) {
  const noCommission = useHides('courses.commission');
  const noStudents = useHides('courses.students');
  const reduce = useReducedMotion();
  const [why, setWhy] = useState(false);
  const facts: [string, string, string?, string?][] = [
    // 3 Dec: the student's region's fee where the course has one, said under it
    ['Tuition a year', money(c.tuition, c.currency), undefined, feeNote(c) || undefined],
    ['Application fee', c.appFee ? money(c.appFee, c.currency) : 'Free'],
    ['Duration', duration(c.months)],
  ];
  if (!s.studentView && !noCommission && earnText(c)) facts.push(['Base commission', earnText(c)!, 'earn']);
  // 3 Dec (from Nesil's 20 Nov): the course's tags as its record keeps them, those Admin has in use, in Admin's order
  const tags = tagList().filter((t) => (c.tags ?? []).includes(t));

  return (
    <motion.li
      className={`card course ${picked ? 'is-picked' : ''}`}
      style={{ '--flag-1': FLAG_COLOURS[c.uni.country][0], '--flag-2': FLAG_COLOURS[c.uni.country][1] } as CSSProperties}
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease, delay: Math.min(i, 6) * 0.03 }}
    >
      {/* the header carries the destination: washed in its flag's colours, the country named beside the intakes */}
      <div className="course__top">
        <div className="course__head">
          <UniMark u={c.uni} />
          <div className="course__titles">
            <h3 className="course__name">
              <button type="button" className="course__open" onClick={onOpen}>
                {c.name}
              </button>
            </h3>
            <p className="course__uni">
              {c.uni.name} · {campusLabel(c.campus)}
            </p>
          </div>
          {/* Compare sits beside the star (Nesil, 29 Oct) */}
          <label className={`ccmp ccmp--head ${picked ? 'is-on' : ''} ${pickable ? '' : 'is-off'}`} title={pickable ? undefined : `Up to ${MAX_PICK} courses`}>
            <input type="checkbox" className="vh" checked={picked} disabled={!pickable} onChange={onPick} aria-label={`Compare ${c.name}, ${c.uni.name}`} />
            <span className="ccmp__box" aria-hidden="true">
              <Icon name="check" size={12} strokeWidth={2.8} />
            </span>
            <span aria-hidden="true">Compare</span>
          </label>
          {!noStudents && (
            <button
              type="button"
              className={`star ${shortlisted ? 'is-on' : ''}`}
              aria-pressed={shortlisted}
              aria-label={shortFor ? `Shortlist ${c.name}, ${c.uni.name}, for ${shortFor}` : `Shortlist ${c.name}, ${c.uni.name}, for a student`}
              title={shortlisted ? (shortFor ? `Shortlisted for ${shortFor}` : 'Shortlisted') : shortFor ? `Shortlist for ${shortFor}` : 'Shortlist for a student'}
              onClick={(e) => onShort(e.currentTarget)}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />
              </svg>
            </button>
          )}
        </div>

        <div className="course__meta">
          <span className="course__country">
            <span className="course__country-flag" aria-hidden="true">
              {FLAG[c.uni.country]}
            </span>
            {c.uni.country}
          </span>
          <div className="course__intakes" aria-label="Intakes">
            {c.intakes.map((x) => (
              <IntakePill key={x.month} i={x} />
            ))}
          </div>
        </div>
      </div>

      <dl className={`course__facts ${s.studentView ? 'is-4' : ''}`}>
        {facts.map(([k, v, cls, sub]) => (
          <div key={k} className={cls ? `is-${cls}` : undefined}>
            <dt>{k}</dt>
            <dd className="num">
              {v}
              {sub && <span className="course__sub">{sub}</span>}
            </dd>
          </div>
        ))}
      </dl>

      {/* Jovial, 14 Dec (late; Deepesh): the university shows, but GSP can't recruit this student there */}
      {blockedWhy && (
        <p className="course__blocked" id={`blk-${c.id}`}>
          <Icon name="lock" size={14} />
          <span>
            <strong>Can’t recruit this student:</strong> {blockedWhy}
          </span>
        </p>
      )}
      <div className="course__foot">
        <div className="course__tags">
          <CourseTags id={`ct-${c.id}`} tags={tags} />
          <span className="course__checked">Last updated on {c.checked} 26</span>
        </div>
        <div className="course__acts">
          <Button variant="secondary" size="sm" onClick={onOpen}>
            Details
          </Button>
          {!noStudents && (
            <Button size="sm" iconLeft={canApply && !blockedWhy ? undefined : <Icon name="lock" size={14} />} disabled={!!blockedWhy} aria-describedby={blockedWhy ? `blk-${c.id}` : why ? `why-${c.id}` : undefined} onClick={() => (canApply ? onApply(c) : setWhy((w) => !w))}>
              Apply
            </Button>
          )}
        </div>
      </div>
      {why && !canApply && (
        <p className="course__why" id={`why-${c.id}`} role="status">
          Applications open once GSP verifies {agency || 'your agency'}. Shortlist it for now.
        </p>
      )}
    </motion.li>
  );
}

/** A course's tags (3 Dec, from Nesil's 20 Nov): none, one, two, or two and +n; +n shows the rest on hover, focus or a click. */
function CourseTags({ id, tags }: { id: string; tags: string[] }) {
  // hover shows the rest while the pointer is there; a click (or Enter) keeps it open until it's clicked again or left
  const [open, setOpen] = useState<'' | 'hover' | 'click'>('');
  if (!tags.length) return null;
  const rest = tags.slice(2);
  return (
    <>
      {tags.slice(0, 2).map((t) => (
        <span key={t} className="tag">
          {t}
        </span>
      ))}
      {rest.length > 0 && (
        <span className="tagmore" onMouseEnter={() => setOpen((o) => o || 'hover')} onMouseLeave={() => setOpen((o) => (o === 'hover' ? '' : o))}>
          <button type="button" className="tag tagmore__btn" aria-expanded={!!open} aria-controls={`${id}-more`} aria-label={`${rest.length} more: ${rest.join(', ')}`} onClick={() => setOpen((o) => (o === 'click' ? '' : 'click'))} onBlur={() => setOpen('')}>
            +{rest.length}
          </button>
          {open && (
            <span className="tagmore__pop" id={`${id}-more`} role="tooltip">
              {rest.map((t) => (
                <span key={t} className="tag">
                  {t}
                </span>
              ))}
            </span>
          )}
        </span>
      )}
    </>
  );
}
