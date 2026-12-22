import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { SelectMenu, type MenuOption } from '../../components/SelectMenu';
import { DateInput } from '../../components/DateInput';
import { DocButtons } from '../../components/DocView';
import { shortDate } from '../../data/dates';
import type { Student } from '../../data/students';
import { CONFIRM_DOC, docAskState, docsDone, type Application, type DocAsk, type DocAskState } from '../../data/applications';
import { currentDocRules, currentRequestDocs } from '../../admin/data/config';
import './request.css';

/**
 * The chat's Request document, for every GSP role (22 Dec, Jovial: "What Nesil has is more correct"): one request
 * asks for one or more documents, a numbered row each (a type from the list, or Other with its name), with one note
 * on what's needed and an optional due date. Nesil's layout (his `institution/applications/Chat.tsx`, 11 Nov).
 */
export type AskSeed = { key: number; title: string; text: string };
export type DocsRequest = { titles: string[]; text: string; due?: number };

/**
 * What GSP can ask the RP for (Jovial, 3 Dec: from Admin, not a list here): GSP · Admin's request categories (Document
 * configuration), then the documents Admin's document rules ask applications for; Other takes a name. A confirmation
 * letter is the Confirmation letter for every destination (3 Dec).
 */
export const OTHER = '__other';
export function requestTypes(): MenuOption[] {
  const asked = currentRequestDocs()
    .filter((c) => c.toLowerCase() !== 'other')
    .map((c) => (/^(confirmation|acceptance) letter\b/i.test(c) ? { value: CONFIRM_DOC, label: c } : { value: c, label: c }));
  const taken = new Set(asked.map((x) => x.value.toLowerCase()));
  const own = [...new Set(currentDocRules().filter((r) => r.on).map((r) => r.doc))].filter((x) => !taken.has(x.toLowerCase()));
  return [...asked, ...own.map((x) => ({ value: x, label: x })), { value: OTHER, label: 'Other (type its name)' }];
}
type Row = { type: string; name: string };

const ease = [0.2, 0.8, 0.2, 1] as const;

/** The Request document template: the documents (one or more), what's needed, and when by (optional). */
export function RequestDocsForm({ init, onSend, onCancel }: { init?: AskSeed; onSend: (r: DocsRequest) => void; onCancel: () => void }) {
  const reduce = useReducedMotion();
  const types = requestTypes();
  // a request started from Documents names its document: one of the list's, or an Other
  const first = (): Row => {
    const t = init?.title.trim();
    if (!t) return { type: '', name: '' };
    const hit = types.find((x) => x.value !== OTHER && x.value.toLowerCase() === t.toLowerCase());
    return hit ? { type: hit.value, name: '' } : { type: OTHER, name: t };
  };
  const [rows, setRows] = useState<Row[]>(() => [first()]);
  const [text, setText] = useState(init?.text ?? '');
  const [due, setDue] = useState('');
  const [tried, setTried] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    window.setTimeout(() => ref.current?.querySelector<HTMLElement>('.smenu__btn')?.focus(), 60);
  }, []);
  const titleOf = (r: Row) => (r.type === OTHER ? r.name.trim() : r.type);
  const titles = rows.map(titleOf);
  // a document already asked for in an earlier row
  const again = (i: number) => !!titles[i] && titles.findIndex((t) => t.toLowerCase() === titles[i].toLowerCase()) < i;
  const noName = (r: Row) => r.type === OTHER && r.name.trim().length < 2;
  const twice = titles.find((_, i) => again(i));
  const err = rows.some((r) => !r.type)
    ? 'Select a document for each row.'
    : rows.some(noName)
      ? 'Type the name of each other document.'
      : twice
        ? `${twice} is asked for twice.`
        : text.trim().length < 5
          ? 'Say what’s needed.'
          : '';
  const set = (i: number, patch: Partial<Row>) => setRows((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <motion.form
      className="greq greqs"
      aria-label="Request documents"
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease }}
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!err) onSend({ titles, text: text.trim(), due: due ? new Date(`${due}T23:59:00`).getTime() : undefined });
      }}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
    >
      <div className="greq__head">
        <p className="greq__k">
          <Icon name="doc" size={16} /> Request documents from the RP
        </p>
        <button type="button" className="proto__close" aria-label="Close the request" onClick={onCancel}>
          <Icon name="close" size={16} />
        </button>
      </div>
      <div className="greqs__docs" ref={ref}>
        <p className="greq__label" id="greq-docs-l">
          Documents
        </p>
        <ol className="greqs__list" aria-labelledby="greq-docs-l">
          {rows.map((r, i) => (
            <li key={i} className={`greqs__row ${r.type === OTHER ? 'has-name' : ''}`}>
              <span className="gcond__n num" aria-hidden="true">
                {i + 1}
              </span>
              <SelectMenu
                id={`greq-type-${i}`}
                label={`Document ${i + 1}`}
                value={r.type}
                options={types}
                placeholder="Select a document type"
                invalid={tried && (!r.type || (r.type !== OTHER && again(i)))}
                onChange={(v) => set(i, { type: v })}
              />
              {r.type === OTHER && (
                <span className={`control greqs__name ${tried && (noName(r) || again(i)) ? 'is-invalid' : ''}`}>
                  <input
                    id={`greq-name-${i}`}
                    className="control__input"
                    value={r.name}
                    aria-label={`Document ${i + 1}: its name`}
                    placeholder="The document’s name"
                    onChange={(e) => set(i, { name: e.target.value })}
                  />
                </span>
              )}
              {rows.length > 1 ? (
                <button type="button" className="proto__close greqs__x" aria-label={`Remove document ${i + 1}`} onClick={() => setRows((l) => l.filter((_, j) => j !== i))}>
                  <Icon name="close" size={16} />
                </button>
              ) : (
                <span className="greqs__x" aria-hidden="true" />
              )}
            </li>
          ))}
        </ol>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="greqs__add"
          iconLeft={<Icon name="plus" size={16} />}
          onClick={() => {
            const n = rows.length;
            setRows((l) => [...l, { type: '', name: '' }]);
            window.setTimeout(() => document.getElementById(`greq-type-${n}`)?.focus(), 40);
          }}
        >
          Add another document
        </Button>
      </div>
      <label className="greq__field greqs__what" htmlFor="greq-text">
        <span className="greq__label">What’s needed</span>
        <span className={`control gstat__area ${tried && text.trim().length < 5 ? 'is-invalid' : ''}`}>
          <textarea id="greq-text" className="control__input" rows={3} value={text} placeholder="What it should show, and why the university needs it" onChange={(e) => setText(e.target.value)} />
        </span>
      </label>
      <label className="greq__field greq__field--due greqs__due" htmlFor="greq-due">
        <span className="greq__label">
          Due <span className="muted">(optional)</span>
        </span>
        <DateInput id="greq-due" value={due} onChange={(e) => setDue(e.target.value)} />
      </label>
      {tried && err && (
        <p className="gmail__err" role="alert">
          <Icon name="alert" size={14} />
          {err}
        </p>
      )}
      {/* 11 Nov (Nesil): Cancel, then Send request, on the right, as in every pop-up */}
      <div className="greq__acts greqs__acts">
        <Button type="button" size="sm" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" iconRight={<Icon name="arrowRight" size={16} />}>
          Send request
        </Button>
      </div>
    </motion.form>
  );
}

/** Each state's words and pill, as Documents names them (14 Dec, tech's Statuses sheet). */
export const ASK_PILL: Record<DocAskState, [string, string]> = {
  rp: ['With RP', 'who who--you'],
  reading: ['Uploaded, to check', 'who who--you'],
  review: ['Pending review', 'dpill dpill--checking'],
  verified: ['Verified', 'dpill dpill--verified'],
  gone: ['No longer needed', 'dpill'],
};

/** What the documents of a request share: GSP's note and due date, shown once when they're the same. */
export function shared(a: Application, docs: DocAsk[]) {
  const needs = docs.map((d) => a.needs.find((n) => n.id === d.need)).filter((n) => !!n);
  const whys = [...new Set(needs.map((n) => n.why))];
  const dues = [...new Set(needs.map((n) => n.due ?? 0))];
  return { why: whys.length === 1 ? whys[0] : undefined, due: dues.length === 1 && dues[0] ? dues[0] : undefined };
}
export const dueText = (t?: number) => (t ? ` Due ${shortDate(new Date(t))}.` : '');

/** A document request as GSP sees it: every document asked for, each with where it stands; done when all are in. */
export function GspDocsCard({ a, s, docs }: { a: Application; s: Student; docs: DocAsk[] }) {
  const done = docsDone(a, docs);
  const rows = docs.map((d) => ({ d, ...docAskState(a, d) }));
  const open = rows.filter((r) => r.state === 'rp' || r.state === 'reading').length;
  const common = shared(a, docs);
  return (
    <div className={`areq areq--docs ${done ? 'is-done' : ''}`}>
      <span className="areq__ic" aria-hidden="true">
        <Icon name={done ? 'check' : 'doc'} size={16} strokeWidth={done ? 2.4 : 1.6} />
      </span>
      <div className="areq__t">
        <p className="areq__k">{docs.length === 1 ? 'Document request' : `Document request · ${docs.length} documents`}</p>
        {docs.length === 1 && <p className="areq__title">{docs[0].name}</p>}
        <p className="areq__why">
          {done
            ? docs.length === 1
              ? rows[0].file
                ? `Uploaded: ${rows[0].file.file}. In Documents.`
                : 'No longer needed.'
              : 'All uploaded. In Documents.'
            : `${common.why ?? ''}${common.due ? dueText(common.due) : ''}`.trim() || `${open} of ${docs.length} with the RP.`}
        </p>
      </div>
      {!done && docs.length === 1 && <span className={ASK_PILL[rows[0].state][1]}>{ASK_PILL[rows[0].state][0]}</span>}
      {docs.length === 1 && rows[0].file && <DocButtons d={{ name: rows[0].file.name, file: rows[0].file.file }} s={s} />}
      {docs.length > 1 && (
        <ol className="areq__docs">
          {rows.map(({ d, state, need, file }) => (
            <li key={d.need} className={`areq__doc areq__doc--${state}`}>
              <span className="areq__docname">
                <Icon name={file ? 'check' : 'file'} size={14} />
                {d.name}
              </span>
              <span className={ASK_PILL[state][1]}>{ASK_PILL[state][0]}</span>
              {need && !common.why && <span className="areq__docwhy">{need.why}{dueText(need.due)}</span>}
              {file && (
                <span className="areq__docfile">
                  {file.file}
                  <DocButtons d={{ name: file.name, file: file.file }} s={s} />
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
