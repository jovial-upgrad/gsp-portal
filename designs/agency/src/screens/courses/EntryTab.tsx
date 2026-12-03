import { Fragment, useState } from 'react';
import { Icon } from '../../components/Icon';
import { SelectMenu } from '../../components/SelectMenu';
import type { Course } from '../../data/courses';
import { ENTRY_COUNTRIES, entryFor, flagOf } from '../../data/entry';
import { academicFor, englishFor } from '../../data/requirements';
import { Box } from './parts';

/**
 * Eligibility and documents, in every role's course dialog (3 Dec, Jovial: Nesil's 20 Nov design, the first tab). One
 * dropdown picks where the student studied (the RP's own country by default; no "All countries"), then three sections
 * for that country: **Academic requirements** (a row per rule: qualification, board, grading scale, the minimum, and
 * notes where there are some), **English requirements** (a card per test: the overall, the least in each part, who
 * it's for, notes) and **Documents to collect**. The requirements are the course record's (Course › Academic and
 * English in GSP · Institution), read by `data/requirements.ts`.
 */
export function EntryTab({ c, country, onCountry }: { c: Course; country: string; onCountry: (c: string) => void }) {
  // an older choice of "All countries" falls back to the first country
  const from = ENTRY_COUNTRIES.includes(country) ? country : ENTRY_COUNTRIES[0];
  const r = entryFor(c, from);
  const req = r.docs.filter(([, need]) => need === 'Required').length;
  return (
    <div className="cm-stack">
      <div className="cm-cpick">
        <label htmlFor="cm-cpick" className="cm-cpick__k">
          Requirements for students from
        </label>
        <div className="cm-cpick__menu">
          <SelectMenu id="cm-cpick" value={from} label="Countries" options={ENTRY_COUNTRIES.map((n) => ({ value: n, label: `${flagOf(n)}  ${n}` }))} onChange={onCountry} />
        </div>
      </div>
      <Academic c={c} country={from} />
      <English c={c} country={from} />
      <Box id="ereq-docs" icon="doc" title="Documents to collect" meta={`${req} required`}>
        <DocList docs={r.docs} />
      </Box>
      <Pathway c={c} />
    </div>
  );
}

/** The academic requirement for students from one country: a row per rule, its notes opened from the row. */
function Academic({ c, country }: { c: Course; country: string }) {
  const rows = academicFor(c, country);
  const [open, setOpen] = useState<string[]>([]);
  return (
    <Box id="ereq-academic" icon="cap" title="Academic requirements">
      {rows.length === 0 ? (
        <p className="cnote">No academic rule for students from {country} yet: GSP checks the equivalent grade with the university.</p>
      ) : (
        <div className="ereq__tab" role="table" aria-label={`Academic requirements for students from ${country}`}>
          <div className="ereq__row ereq__row--head" role="row">
            <span role="columnheader">Qualification</span>
            <span role="columnheader">Board</span>
            <span role="columnheader">Grading scale</span>
            <span role="columnheader">Minimum requirement</span>
          </div>
          {rows.map((x) => {
            const on = open.includes(x.key);
            return (
              <Fragment key={x.key}>
                <div className="ereq__row" role="row">
                  <span role="cell" className="ereq__strong">
                    {x.qual}
                    {x.countries.length > 0 && <span className="ereq__for">For {x.countries.join(', ')}</span>}
                  </span>
                  <span role="cell">{x.board}</span>
                  <span role="cell">
                    <span className="ereq__scale">{x.scale}</span>
                  </span>
                  <span role="cell">
                    {x.notes ? (
                      <button type="button" className="ereq__min is-btn" aria-expanded={on} aria-controls={`ereq-n-${x.key}`} onClick={() => setOpen((o) => (on ? o.filter((y) => y !== x.key) : [...o, x.key]))}>
                        <span className="num">{x.min}</span> · See notes
                        <Icon name="chevronDown" size={14} className={on ? 'is-up' : ''} />
                      </button>
                    ) : (
                      <span className="ereq__min num">{x.min}</span>
                    )}
                  </span>
                </div>
                {on && x.notes && (
                  <div className="ereq__notes" role="row" id={`ereq-n-${x.key}`}>
                    <span role="cell">{x.notes}</span>
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
      )}
    </Box>
  );
}

/** The English requirement for students from one country: a card per test. */
function English({ c, country }: { c: Course; country: string }) {
  const cards = englishFor(c, country);
  return (
    <Box id="ereq-english" icon="chat" title="English requirements">
      {cards.length ? (
        <ul className="eng">
          {cards.map((x) => (
            <li key={x.key} className="eng__item">
              <h4 className="eng__test">{x.test}</h4>
              <div className="eng__card">
                <p className="eng__k">Overall</p>
                <p className="eng__need num">{x.overall}</p>
                {x.least && <p className="eng__sub">{x.least}</p>}
                <p className="eng__chips">
                  <span className="eng__chip">{x.countries.length ? x.countries.join(', ') : 'All countries'}</span>
                </p>
                {x.notes && <p className="eng__notes">{x.notes}</p>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="cnote">No English rule yet: GSP checks with the university.</p>
      )}
      {c.englishFlex && <p className="cnote">The English test can wait: a conditional offer is possible.</p>}
    </Box>
  );
}

const isPg = (c: Course) => c.level === 'Master’s degree' || c.level === 'Postgraduate diploma' || c.level === 'PhD or research';
const needClass = (need: string) => `cs-need cs-need--${need === 'Required' ? 'req' : need === 'Optional' ? 'opt' : 'later'}`;

function Pathway({ c }: { c: Course }) {
  if (!c.pathway) return null;
  return (
    <p className="cnote">
      <strong>Doesn’t meet entry yet?</strong> The university runs a pathway: {isPg(c) ? 'a graduate certificate' : 'a foundation year or diploma'} or English classes first, then straight into this course.
    </p>
  );
}

function DocList({ docs }: { docs: Course['docs'] }) {
  return (
    <ul className="cs-docs">
      {docs.map(([name, need, when]) => (
        <li key={name} className="cs-doc">
          <span className="cs-doc__icon" aria-hidden="true">
            <Icon name="doc" size={16} />
          </span>
          <span className="cs-doc__name">{name}</span>
          <span className="cs-doc__when">{when}</span>
          <span className={needClass(need)}>{need}</span>
        </li>
      ))}
    </ul>
  );
}
