import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Icon } from '../../../components/Icon';
import { useConfirm } from '../../../components/ConfirmDialog';
import { TESTS, inRange, rangeText, testDocKey, type Student, type Test } from '../../../data/students';
import { fillFromTest, saveTest } from './read';
import { parseDate, shortDate, typeDate } from '../../../data/dates';
import { ReadBox, ReadNote, readMs } from '../ReadBox';
import { Choice, Txt, type Update } from './fields';

const ease = [0.2, 0.8, 0.2, 1] as const;

/**
 * English test (Nesil, 4 Nov): first, "Has the student taken an English test?" (required). No: a tentative test date,
 * optional. Yes: the tests, added from "Add test" at the top of the section: English tests (IELTS, TOEFL, PTE,
 * Duolingo), whose certificate ID, date and scores are then required, and admission tests (SAT, ACT, GMAT, GRE),
 * optional; each with its scores in their own ranges. The first time, uploading the score report fills it in; after
 * that it's edited by hand, and the report is kept in Documents. Scores past their validity say so. Tests already
 * added stay on the record if the answer changes to No, out of sight until it's Yes again.
 */
export function Tests({ s, update, saved }: { s: Student; update: Update; /** The profile as saved: removing a test on it asks first (4 Nov). */ saved?: Student }) {
  const { ask, dialog } = useConfirm();
  const remove = (t: Test) => {
    const run = () =>
      update((p) => {
        const docs = { ...p.docs };
        delete docs[testDocKey(t)];
        return { ...p, tests: p.tests.filter((x) => x.id !== t.id), docs, read: p.read.filter((k) => !k.startsWith(`test.${t.id}.`)) };
      });
    if (saved?.tests.some((x) => x.id === t.id))
      ask({ title: `Remove ${TESTS[t.type].name}?`, text: `Its scores${saved.docs[testDocKey(t)] ? ' and score report' : ''} come off the profile when you save. Cancel keeps them.`, run });
    else run();
  };

  const reduce = useReducedMotion();
  // the height animates; once open, the field's focus ring isn't cut off
  const fade = reduce
    ? {}
    : {
        initial: { opacity: 0, height: 0, overflow: 'hidden' as const },
        animate: { opacity: 1, height: 'auto', transitionEnd: { overflow: 'visible' as const } },
        exit: { opacity: 0, height: 0, overflow: 'hidden' as const },
        transition: { duration: 0.2 },
      };
  const planned = parseDate(s.englishTestDate ?? '');
  const today = new Date().setHours(0, 0, 0, 0);

  return (
    <div className="rsec">
      <div className="card rq">
        <Choice
          id="rt-english"
          label="Has the student taken an English test?"
          required
          value={s.englishTest ?? ''}
          onChange={(v) => update((p) => ({ ...p, englishTest: v }))}
          options={[
            ['no', 'No'],
            ['yes', 'Yes'],
          ]}
        />
        <AnimatePresence initial={false}>
          {s.englishTest === 'no' && (
            <motion.div key="n" className="rq__open" {...fade}>
              <div className="grid2">
                <Txt
                  id="rt-planned"
                  label="Tentative test date"
                  value={s.englishTestDate ?? ''}
                  placeholder="DD/MM/YYYY"
                  inputMode="numeric"
                  format={typeDate}
                  onChange={(v) => update((p) => ({ ...p, englishTestDate: v }))}
                  error={s.englishTestDate && !planned ? 'Enter the date as DD/MM/YYYY, like 15/01/2027.' : planned && planned.getTime() < today ? 'The test date can’t be in the past.' : null}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {s.englishTest === 'yes' && (
        <>
          {s.tests.map((t) => (
            <TestCard key={t.id} t={t} s={s} update={update} onRemove={() => remove(t)} />
          ))}
          {s.tests.length === 0 && (
            <div className="rempty">
              <p className="rempty__title">No tests added</p>
              <p className="rempty__text">Use Add test at the top.</p>
            </div>
          )}
        </>
      )}
      {dialog}
    </div>
  );
}

function TestCard({ t, s, update, onRemove }: { t: Test; s: Student; update: Update; onRemove: () => void }) {
  const reduce = useReducedMotion();
  const [reading, setReading] = useState(false);
  const def = TESTS[t.type];
  // with Yes to "Has the student taken an English test?", an English test's details are required; admission tests stay optional
  const need = s.englishTest === 'yes' && def.kind === 'English';
  const id = (f: string) => `rt-${t.id}-${f}`;
  const doc = s.docs[testDocKey(t)];
  const read = (f: string) => (s.read.includes(`test.${t.id}.${f}`) ? 'score report' : null);
  const set = (patch: Partial<Test>, field: string) =>
    update((p) => ({ ...p, tests: p.tests.map((x) => (x.id === t.id ? { ...x, ...patch } : x)), read: p.read.filter((k) => k !== `test.${t.id}.${field}`) }));
  const date = parseDate(t.date);
  const until = date ? new Date(date.getFullYear() + def.years, date.getMonth(), date.getDate()) : null;
  const expired = until ? until.getTime() < Date.now() : false;

  const readFile = (file: File) => {
    setReading(true);
    update((p) => saveTest(p, t, file.name));
    window.setTimeout(() => {
      update((p) => fillFromTest(p, t.id));
      setReading(false);
    }, readMs(reduce));
  };
  const scoreError = (v: string, range: [number, number, number]) => (v && !inRange(v, range) ? `Enter a score from ${rangeText(range)}.` : null);

  return (
    <motion.section className="card rlevel" aria-labelledby={id('title')} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24, ease }}>
      <header className="rlevel__head">
        <h3 id={id('title')} className="rlevel__title" tabIndex={-1}>
          {def.name}
        </h3>
        <span className="rtag">{def.kind === 'English' ? 'English' : 'Admission'}</span>
        {until && (
          <span className={`rlevel__state ${expired ? 'is-bad' : 'is-plain'}`}>
            {expired ? `Expired ${shortDate(until, true)}` : `Valid until ${shortDate(until, true)}`}
          </span>
        )}
        <button type="button" className="icon-btn rlevel__remove" aria-label={`Remove ${def.name}`} title="Remove" onClick={onRemove}>
          <Icon name="close" size={16} />
        </button>
      </header>
      {reading || (!doc && !(t.cert || t.date || t.overall)) ? (
        <ReadBox id={id('file')} compact title="Fill this in from the score report" text="Upload it and we fill in the scores below. It’s kept in Documents." button="Upload report" file={doc?.file} reading={reading} onFile={readFile} />
      ) : (
        doc && s.read.some((k) => k.startsWith(`test.${t.id}.`)) && <ReadNote text="Filled in from the score report, which is in Documents. Each field read from it says so: check them." />
      )}
      <div className="grid2">
        <Txt id={id('cert')} label="Certificate ID" required={need} value={t.cert} read={read('cert')} hint={def.cert} onChange={(v) => set({ cert: v }, 'cert')} />
        <Txt
          id={id('date')}
          label="Date of examination"
          required={need}
          value={t.date}
          read={read('date')}
          placeholder="DD/MM/YYYY"
          inputMode="numeric"
          format={typeDate}
          onChange={(v) => set({ date: v }, 'date')}
          error={t.date && !date ? 'Enter the date as DD/MM/YYYY, like 12/08/2026.' : date && date.getTime() > Date.now() ? 'The test date can’t be in the future.' : null}
          hint={`Scores count for ${def.years} years.`}
        />
      </div>
      <div className={`rscores ${def.parts.length > 4 ? 'is-wide' : ''}`}>
        <Txt id={id('overall')} label="Overall" required={need} value={t.overall} read={read('overall')} inputMode="decimal" hint={rangeText(def.overall)} onChange={(v) => set({ overall: v.replace(/[^\d.]/g, '') }, 'overall')} error={scoreError(t.overall, def.overall)} />
        {def.parts.map((p) => (
          <Txt
            key={p.key}
            id={id(p.key)}
            label={
              <>
                {p.label}
                {p.optional && <span className="field__optional"> (optional)</span>}
              </>
            }
            required={need && !p.optional}
            value={t.parts[p.key] ?? ''}
            read={read(p.key)}
            inputMode="decimal"
            hint={rangeText(p.range)}
            onChange={(v) => set({ parts: { ...t.parts, [p.key]: v.replace(/[^\d.]/g, '') } }, p.key)}
            error={scoreError(t.parts[p.key] ?? '', p.range)}
          />
        ))}
      </div>
    </motion.section>
  );
}
