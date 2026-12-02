import { useMemo, useState } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { Field, TextInput } from '../../components/forms';
import { DocButtons, Paper } from '../../components/DocView';
import { Filter, Pager, Pill, Tiles, usePaged } from '../../institution/records/parts';
import { STAGES, STATUS, courseOf, statusText, type Application } from '../../data/applications';
import { COURSES } from '../../data/courses';
import { fullName, type Student } from '../../data/students';
import { StatusPill } from './parts';
import { sumBy, termsAt, totalsText, type Result, type Tx } from './engine';
import { termsApplied } from './applied';
import { markReviewed, uniCurrency, uniName, unmarkReviewed, useComm } from './store';
import { READY_UNI, SIDES, TRIGGER_LABELS, dayText, money, pct, type CommState, type Enrolment, type Review as ReviewRec, type TermsBody } from './model';

type Who = { name: string };
/**
 * Commission review (Jovial with the Finance commissions team, 1 Dec): every application past the visa stage, for anyone
 * in Finance to check in one place: the COI (the university's enrolment document) on the left, the lines the portal
 * worked out on the right, then the university's contract terms that apply and the promotions, additional commission
 * and notices of the period. **Mark verified** (with a note, logged) and **Raise invoice** on its Ready to invoice lines
 * close it. Everything is read from the applications, the commission store and the engine's result.
 */
type Row = { app: string; student: string; uni: string; courseName: string; level: string; intake: string; fee: number | null; currency: string; lines: Tx[]; a?: Application; enrolled?: string; review?: ReviewRec };

const VISA = STAGES.indexOf('Visa');
/** Past the visa stage: visa granted (the visa stage's status that carries the Visa document) or any later stage. */
const pastVisa = (a: Application) => {
  const st = STATUS[a.status];
  return a.status !== 'closed' && (st.stage > VISA || (st.stage === VISA && st.doc?.name('Australia') === 'Visa'));
};
/** The application's enrolment documents (COI): the files the statuses at Acceptance and Enrolment ask GSP for. */
const enrolDocNames = (a: Application) => {
  const dest = courseOf(a).uni.country;
  return Object.values(STATUS)
    .filter((st) => st.stage >= STAGES.indexOf('Acceptance') && st.doc?.by === 'gsp')
    .map((st) => st.doc!.name(dest));
};
const coiOf = (a?: Application) => {
  if (!a) return [];
  const names = enrolDocNames(a);
  return a.files.filter((f) => names.some((n) => f.name === n || f.name.startsWith(n.split(' (')[0])));
};

function rowsOf(apps: Application[], students: Student[], s: CommState, res: Result): Row[] {
  const byApp = new Map<string, Tx[]>();
  res.txs.forEach((t) => byApp.set(t.app, [...(byApp.get(t.app) ?? []), t]));
  const review = new Map((s.reviews ?? []).map((r) => [r.app, r]));
  const out: Row[] = apps.filter(pastVisa).map((a) => {
    const c = courseOf(a);
    const st = students.find((x) => x.id === a.studentId);
    return { app: a.id, student: st ? fullName(st) : a.studentId, uni: c.uni.id, courseName: c.name, level: c.level, intake: a.intake, fee: a.fees?.tuition ?? null, currency: uniCurrency(c.uni.id), lines: byApp.get(a.id) ?? [], a, enrolled: res.byApp.get(a.id)?.enrolled, review: review.get(a.id) };
  });
  const seen = new Set(out.map((r) => r.app));
  // the seeded enrolments of other RPs: enrolled, so past the visa stage
  s.enrolments
    .filter((e: Enrolment) => !seen.has(e.app) && !e.estimate)
    .forEach((e) => {
      const c = COURSES.find((x) => x.id === e.course);
      if (!c) return;
      out.push({ app: e.app, student: e.student, uni: c.uni.id, courseName: c.name, level: c.level, intake: e.intake, fee: e.fees?.tuition ?? null, currency: uniCurrency(c.uni.id), lines: byApp.get(e.app) ?? [], enrolled: e.enrolled, review: review.get(e.app) });
    });
  return out;
}

/** How many applications are waiting for review (the tab's count). */
export const reviewCount = (apps: Application[], students: Student[], s: CommState, res: Result) => rowsOf(apps, students, s, res).filter((r) => !r.review).length;

const STATES = { todo: 'To review', done: 'Verified' } as const;
type StateKey = keyof typeof STATES;
const stateOf = (r: Row): StateKey => (r.review ? 'done' : 'todo');

export function Review({ apps, students, res, who, say, onRaise }: { apps: Application[]; students: Student[]; res: Result; who: Who; say: (m: string) => void; onRaise: (lines: Tx[]) => void }) {
  const s = useComm();
  const rows = useMemo(() => rowsOf(apps, students, s, res), [apps, students, s, res]);
  const [q, setQ] = useState('');
  const [unis, setUnis] = useState<string[]>([]);
  const [state, setState] = useState<StateKey | ''>('todo');
  const [open, setOpen] = useState<string | null>(null);
  const shown = rows.filter((r) => (!state || stateOf(r) === state) && (!unis.length || unis.includes(r.uni)) && (!q || `${r.app} ${r.student} ${r.courseName} ${uniName(r.uni)}`.toLowerCase().includes(q.trim().toLowerCase())));
  const pg = usePaged(shown, [q, state, unis.join()]);
  const cur = rows.find((r) => r.app === open) ?? null;
  const count = (k: StateKey) => rows.filter((r) => stateOf(r) === k).length;
  return (
    <>
      <Tiles label="Review" value={state} onPick={(k) => setState(k)} items={(Object.keys(STATES) as StateKey[]).map((k) => ({ key: k, n: count(k), label: STATES[k], tone: k === 'todo' ? (count(k) ? 'gsp' : 'grey') : 'ok' }))} />
      <section className="card stable" aria-labelledby="crev-count">
        <div className="stools">
          <div className="stools__row">
            <label className="ssearch">
              <Icon name="search" size={18} />
              <span className="vh">Search applications</span>
              <input id="crev-q" type="search" placeholder="Student, GSP ID, course or university" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <Filter id="crev-uni" label="University" all="All universities" value={unis} options={[...new Set(rows.map((r) => r.uni))]} labels={uniName} onChange={setUnis} search />
          </div>
          <p className="stools__count" id="crev-count">
            <span className="num">{shown.length}</span> {shown.length === 1 ? 'application' : 'applications'} past the visa stage{state ? `, ${STATES[state].toLowerCase()}` : ''}
          </p>
        </div>
        {shown.length ? (
          <div className="stab-wrap">
            <table className="itab crev">
              <thead>
                <tr>
                  <th scope="col">Application</th>
                  <th scope="col">University and course</th>
                  <th scope="col">Intake</th>
                  <th scope="col" className="ctab__num">Fee a year</th>
                  <th scope="col" className="ctab__num">Commission worked out</th>
                  <th scope="col">Review</th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map((r) => {
                  const uniSide = r.lines.filter((t) => t.side === 'uni');
                  return (
                    <tr key={r.app}>
                      <td>
                        <button type="button" className="btn btn--link iw-strong" onClick={() => setOpen(r.app)}>
                          {r.app}
                        </button>
                        <span className="iw-sub">{r.student}</span>
                      </td>
                      <td>
                        {uniName(r.uni)}
                        <span className="iw-sub">{r.courseName}</span>
                      </td>
                      <td>{r.intake}</td>
                      <td className="ctab__num num">{r.fee != null ? money(r.fee, r.currency) : <span className="cmuted">Not entered</span>}</td>
                      <td className="ctab__num num">{uniSide.length ? totalsText(sumBy(uniSide)) : <span className="cmuted">No lines</span>}</td>
                      <td>
                        <Pill tone={r.review ? 'ok' : 'gsp'}>{STATES[stateOf(r)]}</Pill>
                        {r.review && <span className="iw-sub">{r.review.by}, {dayText(new Date(r.review.at).toISOString().slice(0, 10))}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Pager pg={pg} what="applications" />
          </div>
        ) : (
          <p className="cmuted crev__none">{rows.length ? 'No applications match.' : 'No application is past the visa stage yet.'}</p>
        )}
      </section>
      {cur && <ReviewSheet r={cur} s={s} res={res} students={students} who={who} say={say} onClose={() => setOpen(null)} onRaise={(l) => (setOpen(null), onRaise(l))} />}
    </>
  );
}

function ReviewSheet({ r, s, res, students, who, say, onClose, onRaise }: { r: Row; s: CommState; res: Result; students: Student[]; who: Who; say: (m: string) => void; onClose: () => void; onRaise: (lines: Tx[]) => void }) {
  const [note, setNote] = useState(r.review?.note ?? '');
  const coi = coiOf(r.a);
  const student = r.a ? students.find((x) => x.id === r.a!.studentId) : undefined;
  const rec = s.terms.find((t) => t.uni === r.uni);
  const terms = rec && termsAt<TermsBody>(rec, r.enrolled ?? new Date().toISOString().slice(0, 10));
  const level = r.level as keyof NonNullable<typeof terms>['rates'];
  const ready = r.lines.filter((t) => t.side === 'uni' && t.status === READY_UNI && t.amount > 0);
  const extras = r.lines.filter((t) => t.side === 'uni' && ['Promotion', 'Additional commission', 'Bonus', 'Tier bonus'].includes(t.type));
  const notices = [...new Set(r.lines.filter((t) => t.side === 'rp' && t.notice).map((t) => termsApplied(t, s, res)))];
  const ids = r.lines.map((t) => t.id);
  const verify = () => {
    markReviewed(r.app, who.name, note.trim(), ids);
    say(`${r.app} marked verified.`);
    onClose();
  };
  return (
    <Sheet
      open
      wide
      onClose={onClose}
      title={`Review ${r.app}`}
      sub={`${r.student} · ${uniName(r.uni)} · ${r.courseName} · ${r.intake}${r.a ? ` · ${statusText(r.a)}` : ''}`}
      footer={
        <div className="crev__foot">
          {r.review ? (
            <Button variant="secondary" onClick={() => (unmarkReviewed(r.app, who.name, ids), say(`${r.app} is back in To review.`), onClose())}>
              Back to To review
            </Button>
          ) : (
            <Button variant="secondary" onClick={verify}>
              Mark verified
            </Button>
          )}
          <Button disabled={!ready.length} onClick={() => onRaise(ready)}>
            Raise invoice{ready.length ? ` (${ready.length})` : ''}
          </Button>
        </div>
      }
    >
      <div className="crev__grid">
        <section className="crev__doc" aria-labelledby="crev-coi">
          <h3 className="cform__sech" id="crev-coi">COI</h3>
          {coi.length ? (
            coi.map((f) => (
              <div key={f.file} className="crev__paper">
                <p className="iw-strong">{f.name}</p>
                <Paper d={{ name: f.name, file: f.file }} s={student} />
                <DocButtons d={{ name: f.name, file: f.file }} s={student} />
              </div>
            ))
          ) : (
            <p className="cmuted">No COI in the application’s documents{r.a ? '' : ' (this enrolment was entered without its application in the portal)'}.</p>
          )}
        </section>
        <section className="crev__lines" aria-labelledby="crev-tx">
          <h3 className="cform__sech" id="crev-tx">Lines the portal worked out</h3>
          {r.lines.length ? (
            <ul className="crev__list">
              {r.lines.map((t) => (
                <li key={t.id}>
                  <span className="crev__l">
                    <span className="iw-strong num">{t.id}</span>
                    <span className="iw-sub">{t.type} · {SIDES[t.side]}</span>
                    <span className="iw-sub">{t.what}</span>
                  </span>
                  <span className="crev__r">
                    <span className="num iw-strong">{money(t.amount, t.currency)}</span>
                    <StatusPill s={t.status} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="cmuted">No lines yet: they appear once the fee and dates are entered.</p>
          )}
          <p className="cmuted">Fee a year: {r.fee != null ? money(r.fee, r.currency) : 'not entered'}.</p>
        </section>
      </div>
      <section aria-labelledby="crev-terms">
        <h3 className="cform__sech" id="crev-terms">The university’s terms</h3>
        {terms ? (
          <dl className="crev__dl">
            <dt>Rate for {r.level}</dt>
            <dd>{terms.rates[level] != null ? pct(terms.rates[level]!) : terms.fixed[level] != null ? money(terms.fixed[level]!, terms.currency ?? r.currency) : 'None for this level'}</dd>
            <dt>Fee basis</dt>
            <dd>{terms.feeBasis}</dd>
            <dt>Earned at</dt>
            <dd>{TRIGGER_LABELS.includes(terms.trigger) ? terms.trigger : '—'}</dd>
            <dt>Pays within</dt>
            <dd>{terms.payDays} days</dd>
            {terms.cap != null && (
              <>
                <dt>Cap per student</dt>
                <dd>{money(terms.cap, terms.currency ?? r.currency)}</dd>
              </>
            )}
            {terms.contract?.name && (
              <>
                <dt>Contract</dt>
                <dd>{terms.contract.name}</dd>
              </>
            )}
          </dl>
        ) : (
          <p className="cmuted">No terms entered for {uniName(r.uni)}.</p>
        )}
      </section>
      <section aria-labelledby="crev-promo">
        <h3 className="cform__sech" id="crev-promo">Promotions, additional commission and notices</h3>
        {extras.length || notices.length || terms?.promos.length || terms?.addl.length ? (
          <ul className="crev__list">
            {extras.map((t) => (
              <li key={t.id}>
                <span className="crev__l">
                  Applied: {t.type} <span className="iw-sub">{t.what}</span>
                </span>
                <span className="crev__r num">{money(t.amount, t.currency)}</span>
              </li>
            ))}
            {notices.map((n) => (
              <li key={n}>
                <span className="crev__l">Applied to the RP: notice {n}</span>
              </li>
            ))}
            {terms?.promos.map((p) => (
              <li key={p.id}>
                <span className="crev__l">
                  In the terms: {p.name}
                  <span className="iw-sub">{p.pct != null ? pct(p.pct) : p.amt != null ? money(p.amt, terms.currency ?? r.currency) : ''}</span>
                </span>
              </li>
            ))}
            {terms?.addl.map((x) => (
              <li key={x.id}>
                <span className="crev__l">
                  In the terms: {x.desc}
                  <span className="iw-sub">{x.kind === '%' ? pct(x.value) : money(x.value, terms.currency ?? r.currency)} · {x.when}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="cmuted">None in this period.</p>
        )}
      </section>
      <section aria-labelledby="crev-check">
        <h3 className="cform__sech" id="crev-check">Verify</h3>
        {r.review ? (
          <p>
            Verified by {r.review.by} on {dayText(new Date(r.review.at).toISOString().slice(0, 10))}
            {r.review.note ? `: ${r.review.note}` : '.'}
          </p>
        ) : (
          <Field id="crev-note" label="Note" optional hint="What you checked, or anything to follow up.">
            <TextInput id="crev-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        )}
      </section>
    </Sheet>
  );
}
