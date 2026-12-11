import { useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Button } from './Button';
import { Icon } from './Icon';
import { SelectInput } from './forms';
import { useHides } from '../proto/viewOnly';
import { addMentions } from '../data/threadMentions';
import { mentionPeople, mentionsIn, replyLogLine, threadCategories, threadLogLine, type Thread, type ThreadKind, type ThreadReply } from '../data/threads';
import './threads.css';

const DAY = 86_400_000;
let tid = 0;
const newId = (p: string) => `${p}-${Date.now().toString(36)}-${(++tid).toString(36)}`;


/**
 * Threads on a record page (23 Nov, Nesil; Jovial, 3 Dec, R345): a tab of its own just before Logs, and a pop-out that puts the threads
 * beside the record, on the right, and back. Each record page: put `tab` in its tabs before Logs, `inTab` in its tab
 * panel, and wrap the tabs and panel in `wrap`.
 */
export function useRecordThreads<T extends string>({
  threads,
  me,
  what,
  save,
  tab,
  setTab,
  home,
  kind,
}: {
  /** Which record it is, for its categories. */
  kind: ThreadKind;
  threads: Thread[];
  me: string;
  what: string;
  /** Saves the threads, with the line for the record's Logs and whether it was a new thread (or a reply). */
  save: (next: Thread[], line: string, added: boolean) => void;
  tab: T;
  setTab: (t: T) => void;
  /** The tab to show when the threads pop out of theirs. */
  home: T;
}) {
  const [popped, setPopped] = useState(false);
  const reduce = useReducedMotion();
  // who can be @mentioned: GSP · Admin's users (data/threads.ts)
  const people = useMemo(() => mentionPeople(), []);
  // 23 Nov (Nesil): popping out and back is one smooth move: the panel glides between its tab and the side (a shared
  // layout id) to its new place, sliding without stretching its text; the record reflows around it
  const glide = reduce ? { duration: 0 } : { type: 'spring' as const, stiffness: 260, damping: 32, mass: 0.9 };
  const panel = (place: 'tab' | 'side') => (
    <motion.div layoutId="thr-panel" layout="position" transition={glide} className="thr-glide">
    <Threads
      place={place}
      categories={threadCategories(kind)}
      people={people}
      threads={threads}
      me={me}
      what={what}
      onPop={() => {
        setPopped(place === 'tab');
        setTab((place === 'tab' ? home : 'threads') as T);
      }}
      onAdd={(t) => {
        save([t, ...threads], threadLogLine(me, t), true);
        // Jovial, 4 Dec: each person mentioned gets it on their bell
        addMentions({ people: mentionsIn(t.body, people), by: me, at: t.at, record: what, category: t.category, body: t.body, reply: false });
      }}
      onReply={(id, r) => {
        const t = threads.find((x) => x.id === id);
        if (!t) return;
        save(threads.map((x) => (x.id === id ? { ...x, replies: [...x.replies, r] } : x)), replyLogLine(me, t), false);
        addMentions({ people: mentionsIn(r.body, people), by: me, at: r.at, record: what, category: t.category, body: r.body, reply: true });
      }}
    />
    </motion.div>
  );
  return {
    popped,
    /** Its tab, before Logs; gone while the threads are out. */
    tab: popped ? [] : [{ key: 'threads' as T, label: 'Threads', n: threads.length }],
    inTab: tab === 'threads' && !popped ? panel('tab') : null,
    /** The record (its tabs and panel) on the left, and the threads on the right while they're out. */
    wrap: (record: ReactNode): ReactElement => (
      <div className={`orp-split ${popped ? 'is-popped' : ''}`}>
        <div className="orp-split__main">{record}</div>
        {popped && (
          <aside className="orp-split__side" aria-label="Threads">
            {panel('side')}
          </aside>
        )}
      </div>
    ),
  };
}

const when = (t: number) => {
  const d = new Date(t);
  const today = new Date();
  const time = d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(' ', ' ');
  if (d.toDateString() === today.toDateString()) return `Today, ${time}`;
  if (d.toDateString() === new Date(today.getTime() - DAY).toDateString()) return `Yesterday, ${time}`;
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, ${time}`;
};
const initials = (n: string) =>
  n
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

/** The note, with each @mention picked out. */
function Body({ text, people }: { text: string; people: string[] }) {
  const parts: ReactNode[] = [];
  let rest = text;
  let k = 0;
  while (rest) {
    const hit = people.map((p) => ({ p, i: rest.indexOf(`@${p}`) }))
      .filter((x) => x.i >= 0)
      .sort((a, b) => a.i - b.i)[0];
    if (!hit) {
      parts.push(rest);
      break;
    }
    if (hit.i) parts.push(rest.slice(0, hit.i));
    parts.push(
      <span key={k++} className="thr__at">
        @{hit.p}
      </span>,
    );
    rest = rest.slice(hit.i + hit.p.length + 1);
  }
  return <p className="thr__text">{parts}</p>;
}

/** A box to write in, with @ to mention someone: a list of GSP people comes up as you type their name. */
function MentionBox({ id, value, onChange, placeholder, rows = 3, label, people }: { people: string[]; id: string; value: string; onChange: (v: string) => void; placeholder: string; rows?: number; label: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const [hl, setHl] = useState(0);
  // the word being typed after an @, if there is one
  const before = value.slice(0, caret);
  const m = /(^|\s)@([A-Za-z]*(?: [A-Za-z]*)?)$/.exec(before);
  const q = m ? m[2].toLowerCase() : null;
  const options = q === null ? [] : people.filter((p) => p.toLowerCase().startsWith(q) || p.toLowerCase().split(' ').some((w) => w.startsWith(q))).slice(0, 6);
  const pick = (p: string) => {
    const start = before.length - (m ? m[2].length + 1 : 0);
    const next = `${value.slice(0, start)}@${p} ${value.slice(caret)}`;
    onChange(next);
    const pos = start + p.length + 2;
    window.setTimeout(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(pos, pos);
      setCaret(pos);
    }, 0);
    setHl(0);
  };
  return (
    <div className="thr__box">
      <textarea
        ref={ref}
        id={id}
        aria-label={label}
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          onChange(e.target.value);
          setCaret(e.target.selectionStart ?? e.target.value.length);
          setHl(0);
        }}
        onKeyUp={(e) => setCaret((e.target as HTMLTextAreaElement).selectionStart ?? 0)}
        onClick={(e) => setCaret((e.target as HTMLTextAreaElement).selectionStart ?? 0)}
        onKeyDown={(e) => {
          if (!options.length) return;
          if (e.key === 'ArrowDown') (e.preventDefault(), setHl((h) => (h + 1) % options.length));
          else if (e.key === 'ArrowUp') (e.preventDefault(), setHl((h) => (h - 1 + options.length) % options.length));
          else if (e.key === 'Enter' || e.key === 'Tab') (e.preventDefault(), pick(options[hl]));
          else if (e.key === 'Escape') setCaret(0);
        }}
      />
      {options.length > 0 && (
        <ul className="thr__mention" role="listbox" aria-label="Mention someone">
          {options.map((p, i) => (
            <li key={p} role="option" aria-selected={i === hl}>
              <button type="button" className={i === hl ? 'is-hl' : ''} onMouseDown={(e) => (e.preventDefault(), pick(p))}>
                <span className="thr__av thr__av--sm" aria-hidden="true">
                  {initials(p)}
                </span>
                {p}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Threads (Nesil, 23 Nov): GSP's notes on a record, for the team, not a chat. Anyone at GSP adds a thread: a category
 * (each kind of record has its own list; no sub-category, 23 Nov later), the note, and @mentions; each shows who added it and when, and others reply under it. Newest
 * first. In the same glass frame as GSP Assist's chat. 23 Nov (later): a tab of its own, before Logs; its pop-out icon
 * puts it beside the record, on the right, where it stays in view, and the same icon there puts it back.
 */
export function Threads({ threads, me, what, onAdd, onReply, place = 'tab', onPop, categories, people }: { categories: readonly string[]; people: string[]; threads: Thread[]; me: string; what: string; onAdd: (t: Thread) => void; onReply: (threadId: string, r: ThreadReply) => void; /** In its tab, or popped out beside the record (23 Nov). */ place?: 'tab' | 'side'; onPop?: () => void }) {
  const reduce = useReducedMotion();
  // who writes threads: every GSP role but View Only (its portal hides 'threads.write')
  const canWrite = !useHides('threads.write');
  const [category, setCategory] = useState('');
  const [body, setBody] = useState('');
  const [tried, setTried] = useState(false);
  const [replying, setReplying] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [filter, setFilter] = useState('');
  // 23 Nov (Nesil): the form opens as a bottom sheet in the panel, from Add thread
  const [adding, setAdding] = useState(false);
  const err = !category ? 'Select a category.' : !body.trim() ? 'Write the note.' : null;
  const shown = useMemo(() => [...threads].sort((a, b) => b.at - a.at).filter((t) => !filter || t.category === filter), [threads, filter]);
  const add = () => {
    setTried(true);
    if (err) return;
    onAdd({ id: newId('th'), by: me, at: Date.now(), category, body: body.trim(), replies: [] });
    close();
  };
  const close = () => {
    setBody('');
    setCategory('');
    setTried(false);
    setAdding(false);
  };
  return (
    <section className={`card achat thr thr--${place}`} aria-labelledby="thr-title">
      <header className="achat__head thr__head">
        <div>
          <p className="thr__eyebrow">
            <Icon name="chat" size={16} /> For GSP
          </p>
          <h2 id="thr-title" className="acard__title">
            Threads <span className="thr__n num">{threads.length}</span>
          </h2>
        </div>
        <div className="thr__headacts">
        <div className="thr__filter">
          <SelectInput id="thr-filter" aria-label="Show threads about" value={filter} placeholder="All topics" allowEmpty onChange={(e) => setFilter(e.target.value)}>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </SelectInput>
        </div>
        {onPop && (
          <button type="button" className="icon-btn thr__pop" aria-label={place === 'tab' ? 'Pop out: show the threads beside the record' : 'Put the threads back in their tab'} title={place === 'tab' ? 'Pop out to the side' : 'Back to the tab'} onClick={onPop}>
            <Icon name={place === 'tab' ? 'external' : 'collapse'} size={18} />
          </button>
        )}
        </div>
      </header>

      <ol className="achat__list thr__list" aria-live="polite" aria-relevant="additions">
        {shown.length === 0 && (
          <li className="achat__empty">
            <Icon name="chat" size={28} />
            <p>{filter ? `No threads about ${filter} yet.` : `No threads yet. Leave a note on ${what} for the team: what you agreed, what to watch, who should pick it up.`}</p>
          </li>
        )}
        <AnimatePresence initial={false}>
          {shown.map((t) => (
            <motion.li key={t.id} className="thr__item" initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
              <span className="thr__av" aria-hidden="true">
                {initials(t.by)}
              </span>
              <div className="thr__main">
                <p className="thr__who">
                  <span className="thr__name">{t.by === me ? `${t.by} (you)` : t.by}</span>
                  <span className="thr__time"> · {when(t.at)}</span>
                </p>
                <div className="thr__card">
                  <p className="thr__tags">
                    <span className="thr__tag">{t.category}</span>
                  </p>
                  <Body text={t.body} people={people} />
                </div>
                {t.replies.length > 0 && (
                  <ol className="thr__replies">
                    {t.replies.map((r) => (
                      <li key={r.id} className="thr__reply">
                        <span className="thr__av thr__av--sm" aria-hidden="true">
                          {initials(r.by)}
                        </span>
                        <div>
                          <p className="thr__who">
                            <span className="thr__name">{r.by === me ? `${r.by} (you)` : r.by}</span>
                            <span className="thr__time"> · {when(r.at)}</span>
                          </p>
                          <Body text={r.body} people={people} />
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
                {replying === t.id ? (
                  <div className="thr__replyform">
                    <MentionBox people={people} id={`thr-reply-${t.id}`} label={`Reply to ${t.by}`} value={reply} onChange={setReply} placeholder="Reply, or @ to mention someone" rows={2} />
                    <div className="thr__replyacts">
                      <Button size="sm" variant="secondary" onClick={() => (setReplying(null), setReply(''))}>
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        disabled={!reply.trim()}
                        onClick={() => {
                          onReply(t.id, { id: newId('re'), by: me, at: Date.now(), body: reply.trim() });
                          setReply('');
                          setReplying(null);
                        }}
                      >
                        Reply
                      </Button>
                    </div>
                  </div>
                ) : (
                  canWrite && (
                    <button type="button" className="btn btn--link thr__replybtn" onClick={() => (setReplying(t.id), setReply(''))}>
                      <Icon name="reply" size={14} /> Reply{t.replies.length ? ` · ${t.replies.length} ${t.replies.length === 1 ? 'reply' : 'replies'}` : ''}
                    </button>
                  )
                )}
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>

      <div className="thr__foot">
        <p className="thr__hint">Everyone at GSP who opens {what} sees these.</p>
        {/* Jovial, 4 Dec: every GSP role writes threads, even on a record it only looks at; GSP · View Only reads them */}
        {canWrite && (
          <Button iconLeft={<Icon name="plus" size={16} />} onClick={() => setAdding(true)} aria-expanded={adding} aria-controls="thr-sheet">
            Add thread
          </Button>
        )}
      </div>

      <AnimatePresence>
        {adding && (
          <>
            <motion.div key="scrim" className="thr__scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={close} aria-hidden="true" />
            <motion.div
              key="sheet"
              id="thr-sheet"
              className="thr__sheet"
              role="dialog"
              aria-modal="false"
              aria-labelledby="thr-sheet-title"
              initial={reduce ? { opacity: 0 } : { y: '100%' }}
              animate={reduce ? { opacity: 1 } : { y: 0 }}
              exit={reduce ? { opacity: 0 } : { y: '100%' }}
              transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
              onKeyDown={(e) => e.key === 'Escape' && close()}
            >
              <span className="thr__grab" aria-hidden="true" />
              <div className="thr__sheethead">
                <h3 id="thr-sheet-title" className="thr__sheett">
                  Add a thread
                </h3>
                <button type="button" className="icon-btn" aria-label="Close" onClick={close}>
                  <Icon name="close" size={18} />
                </button>
              </div>
              <SelectInput id="thr-cat" aria-label="Category" value={category} placeholder="Category" invalid={tried && !category} onChange={(e) => setCategory(e.target.value)}>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </SelectInput>
              <MentionBox people={people} id="thr-body" label="The note" value={body} onChange={setBody} placeholder="Leave a note for the team. Type @ to mention someone." rows={4} />
              {tried && err && (
                <p className="thr__err" role="alert">
                  <Icon name="alert" size={14} /> {err}
                </p>
              )}
              <div className="thr__sheetacts">
                <Button variant="secondary" onClick={close}>
                  Cancel
                </Button>
                <Button onClick={add}>Add thread</Button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </section>
  );
}
