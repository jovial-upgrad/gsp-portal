import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Field } from '../../../components/forms';
import { CountryCombobox } from '../../../components/CountryCombobox';
import { Icon } from '../../../components/Icon';
import { useConfirm } from '../../../components/ConfirmDialog';
import { countryByName } from '../../../data/partners';
import {
  GRADING,
  HIGHEST_PROGRAM,
  eduOfProgram,
  highestName,
  LANGUAGES,
  LEVEL_NAME,
  studyLevels,
  eduDocKey,
  eduDocName,
  eduFields,
  emptyEdu,
  isSchool,
  levelsFor,
  pctOf,
  type Edu,
  type Level,
  type Student,
} from '../../../data/students';
import { parseMonth, typeMonth } from '../../../data/dates';
import { ReadBox, ReadNote, readMs } from '../ReadBox';
import { Sel, Txt, type Update } from './fields';
import { fillFromEducation, saveEducation } from './read';

const ease = [0.2, 0.8, 0.2, 1] as const;

/**
 * Academics: the highest education, then its card, which is mandatory with its marksheet or transcript (but for its
 * state or province, grading system and score, optional since 4 Nov).
 * Other levels are optional, added from "Add education" at the top of the section, each with its own country.
 * The first time, before a level has its document or details, uploading the document fills the card; after that
 * it's edited by hand, and the document is kept in Documents (Nesil, 29 Oct).
 */
export function Education({ s, update, saved }: { s: Student; update: Update; /** The profile as saved: removing a level on it asks first (4 Nov). */ saved?: Student }) {
  const levels = levelsFor(s.highest);
  const { ask, dialog } = useConfirm();
  const remove = (l: Level) => {
    const run = () => update((p) => removeLevel(p, l));
    const doc = !!saved?.docs[eduDocKey(l)];
    if (saved?.edu[l] || doc)
      ask({ title: `Remove ${LEVEL_NAME[l]}?`, text: `Its details${doc ? ` and ${isSchool(l) ? 'marksheet' : 'transcript'}` : ''} come off the profile when you save. Cancel keeps them.`, run });
    else run();
  };
  const setLevel = (l: Level, patch: Partial<Edu>) =>
    update((p) => ({
      ...p,
      edu: { ...p.edu, [l]: { ...(p.edu[l] ?? emptyEdu(p.eduCountry)), ...patch } },
      read: p.read.filter((k) => !Object.keys(patch).some((f) => k === `edu.${l}.${f}`)),
    }));

  return (
    <div className="rsec">
      <div className="grid2">
        <Sel
          id="re-highest"
          label="Highest education"
          required
          value={highestName(s)}
          options={HIGHEST_PROGRAM.map((n) => [n, n] as [string, string])}
          hint="The highest education is required. Other levels are optional."
          onChange={(v) => {
            // Jovial, 14 Dec: a program level, read as its education level for the profile
            const h = eduOfProgram(v);
            update((p) => ({ ...p, highest: h, highestName: v, edu: { ...p.edu, [h]: p.edu[h] ?? emptyEdu(p.eduCountry) } }));
          }}
        />
      </div>

      {levels.map((l) => {
        const required = l === s.highest;
        // the highest level always shows; another once it's added (or read from an upload)
        const open = required || !!s.edu[l] || !!s.docs[eduDocKey(l)];
        return open ? <LevelCard key={l} l={l} s={s} required={required} setLevel={setLevel} update={update} onRemove={required ? undefined : () => remove(l)} /> : null;
      })}
      {dialog}
    </div>
  );
}

function removeLevel(p: Student, l: Level): Student {
  const edu = { ...p.edu };
  delete edu[l];
  const docs = { ...p.docs };
  delete docs[eduDocKey(l)];
  return { ...p, edu, docs, read: p.read.filter((k) => !k.startsWith(`edu.${l}.`)) };
}

function LevelCard({
  l,
  s,
  required,
  setLevel,
  update,
  onRemove,
}: {
  l: Level;
  s: Student;
  required: boolean;
  setLevel: (l: Level, patch: Partial<Edu>) => void;
  update: Update;
  onRemove?: () => void;
}) {
  const reduce = useReducedMotion();
  const [reading, setReading] = useState(false);
  const e = s.edu[l] ?? emptyEdu(s.eduCountry);
  const id = (f: string) => `re-${l}-${f}`;
  const doc = s.docs[eduDocKey(l)];
  const from = isSchool(l) ? 'marksheet' : 'transcript';
  const read = (f: keyof Edu) => (s.read.includes(`edu.${l}.${f}`) ? from : null);
  const states = countryByName(e.country)?.states ?? [];
  const left = eduFields(l, e).filter(([, , ok]) => !ok).length;
  const pct = pctOf(e);
  const start = parseMonth(e.start);
  const end = parseMonth(e.end);

  const readFile = (file: File) => {
    setReading(true);
    update((p) => saveEducation(p, l, file.name));
    window.setTimeout(() => {
      update((p) => fillFromEducation(p, l));
      setReading(false);
    }, readMs(reduce));
  };

  return (
    <motion.section className="card rlevel" aria-labelledby={id('title')} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24, ease }}>
      <header className="rlevel__head">
        <h3 id={id('title')} className="rlevel__title">
          {LEVEL_NAME[l]}
        </h3>
        <span className={`rtag ${required ? 'rtag--req' : ''}`}>{required ? 'Required' : 'Optional'}</span>
        {/* only the mandatory level can be incomplete */}
        {left === 0 ? <span className="rlevel__state is-done">Complete</span> : required ? <span className="rlevel__state is-todo">Incomplete</span> : null}
        {onRemove && (
          <button type="button" className="icon-btn rlevel__remove" aria-label={`Remove ${LEVEL_NAME[l]} details`} title="Remove" onClick={onRemove}>
            <Icon name="close" size={16} />
          </button>
        )}
      </header>

      {reading || (!doc && !(e.level || e.institution || e.qualification || e.score)) ? (
        <ReadBox
          id={id('file')}
          compact
          title={`Fill this in from the ${eduDocName(l).toLowerCase()}`}
          text={`Upload it and we fill in this ${LEVEL_NAME[l]} section. It’s kept in Documents.${required ? ' Every application needs it.' : ''}`}
          button={`Upload ${from}`}
          file={doc?.file}
          reading={reading}
          onFile={readFile}
        />
      ) : (
        doc && s.read.some((k) => k.startsWith(`edu.${l}.`)) && <ReadNote text={`Filled in from the ${from}, which is in Documents. Each field read from it says so: check them.`} />
      )}

      <div className="grid2">
        <Field id={id('country')} label="Country" required={required}>
          <CountryCombobox id={id('country')} value={e.country} onChange={(v) => v !== e.country && setLevel(l, { country: v, state: '' })} />
        </Field>
        {states.length > 0 ? <Sel id={id('state')} label="State or province" value={e.state} read={read('state')} options={states} onChange={(v) => setLevel(l, { state: v })} /> : <span />}
        <Sel id={id('level')} label="Program Level" required={required} value={e.level} read={read('level')} options={studyLevels(l, e.level)} onChange={(v) => setLevel(l, { level: v })} />
        <Txt id={id('institution')} label={isSchool(l) ? 'School board' : 'University'} required={required} value={e.institution} read={read('institution')} onChange={(v) => setLevel(l, { institution: v })} hint={isSchool(l) ? 'Like CBSE, ICSE or a state board.' : undefined} />
        <Txt
          id={id('qualification')}
          label={isSchool(l) ? 'Qualification' : 'Qualification or degree'}
          required={required}
          value={e.qualification}
          read={read('qualification')}
          onChange={(v) => setLevel(l, { qualification: v })}
          hint={isSchool(l) ? (l === 'g12' ? 'Like PUC, Science (PCMB) or HSC, Commerce.' : 'Like SSLC or Secondary School Certificate.') : 'Like B.Tech, Computer Science.'}
        />
        <Sel id={id('grading')} label="Grading system" value={e.grading} read={read('grading')} options={GRADING} onChange={(v) => setLevel(l, { grading: v as Edu['grading'] })} />
        <Txt
          id={id('score')}
          label="Score"
          value={e.score}
          read={read('score')}
          inputMode="decimal"
          disabled={!e.grading}
          onChange={(v) => setLevel(l, { score: v.replace(/[^\d.]/g, '') })}
          hint={!e.grading ? 'Choose the grading system first.' : pct !== null && e.grading !== '100' ? `About ${pct}%` : `Out of ${e.grading}`}
          error={e.score && e.grading && Number(e.score) > Number(e.grading) ? `${GRADING.find(([k]) => k === e.grading)?.[1]} can’t be more than ${e.grading}.` : null}
        />
        <Sel id={id('language')} label="Primary language of instruction" required={required} value={e.language} read={read('language')} options={LANGUAGES} onChange={(v) => setLevel(l, { language: v })} hint="English can waive the English test for some universities." />
        {!isSchool(l) && (
          <Txt
            id={id('backlogs')}
            label="Backlogs"
            required={required}
            value={e.backlogs}
            read={read('backlogs')}
            inputMode="numeric"
            onChange={(v) => setLevel(l, { backlogs: v.replace(/\D/g, '') })}
            hint="Subjects failed and retaken. 0 if none."
          />
        )}
        <Txt
          id={id('start')}
          label="Start date"
          required={required}
          value={e.start}
          read={read('start')}
          placeholder="MM/YYYY"
          inputMode="numeric"
          format={typeMonth}
          onChange={(v) => setLevel(l, { start: v })}
          error={e.start && !start ? 'Enter the month as MM/YYYY, like 08/2019.' : null}
        />
        <Txt
          id={id('end')}
          label="End date"
          required={required}
          value={e.end}
          read={read('end')}
          placeholder="MM/YYYY"
          inputMode="numeric"
          format={typeMonth}
          onChange={(v) => setLevel(l, { end: v })}
          error={e.end && !end ? 'Enter the month as MM/YYYY, like 06/2023.' : start && end && end <= start ? 'The end date is before the start date.' : null}
        />
      </div>
    </motion.section>
  );
}
