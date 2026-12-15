/**
 * Jovial, 15 Dec 09:24: University terms and IP terms keep OUR editor (the section map on the left), not Nesil's pop-up;
 * Nesil copies this one. Classes are cedm__ so the pop-up layout's rules (editors-n.css) don't touch it.
 *
 * The Setup editors' frame (Jovial, 2 Dec, A11: "rethink the setup forms"): one wide sheet with a section map on the
 * left, a summary under each section's name and a dot for its state, and the sections on the right. Required
 * sections are always open; optional ones are folded to one line ("None", or what they hold) until Finance opens
 * them, and open themselves when they hold an error. On phones the map is a row of chips above the sections.
 */
import './terms-map.css';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Sheet, SheetCancel } from '../../components/Sheet';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { dayText } from './model';
import { todayIso } from '../../institution/data/records';

export type SecState = 'done' | 'todo' | 'error' | 'none';
export type SecInfo = { id: string; title: string; summary: string; state: SecState; optional?: boolean };

type Ctx = { open: Record<string, boolean>; setOpen: (id: string, v: boolean) => void; active: string };
const EdCtx = createContext<Ctx>({ open: {}, setOpen: () => {}, active: '' });

/** The sheet: title, the section map, the sections, and Cancel / Save. */
export function EditorSheet({
  open,
  title,
  sub,
  secs,
  lead,
  onClose,
  onSave,
  saveLabel = 'Save',
  footNote,
  children,
  dirty = false,
}: {
  open: boolean;
  title: string;
  sub?: ReactNode;
  secs: SecInfo[];
  /** Above the sections, the full width: the version this edit makes. */
  lead?: ReactNode;
  onClose: () => void;
  onSave: () => void;
  saveLabel?: string;
  footNote?: ReactNode;
  children: ReactNode;
  /** Unsaved changes: Esc, ×, Cancel and a click outside ask "Discard your changes?" first (QA r3b N5). */
  dirty?: boolean;
}) {
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});
  const [active, setActive] = useState(secs[0]?.id ?? '');
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) {
      setOpenMap({});
      setActive(secs[0]?.id ?? '');
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const setOpen = useCallback((id: string, v: boolean) => setOpenMap((m) => (m[id] === v ? m : { ...m, [id]: v })), []);
  // the section in view lights up in the map: the last one whose top has passed the top of the view
  const rootOf = () => body.current?.closest('.sheet__body') as HTMLElement | null;
  /** On phones the map is a sticky row of chips over the sections: scrolling stops below it. */
  const offset = (root: HTMLElement) => {
    const map = body.current?.querySelector('.cedm__map') as HTMLElement | null;
    return (map && map.offsetWidth > root.clientWidth * 0.8 ? map.offsetHeight : 0) + 16;
  };
  useEffect(() => {
    if (!open) return;
    const root = rootOf();
    if (!root) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const els = [...root.querySelectorAll<HTMLElement>('.cedm__sec')];
        if (!els.length) return;
        const top = root.getBoundingClientRect().top + offset(root) + 40;
        const atEnd = root.scrollTop + root.clientHeight >= root.scrollHeight - 4;
        const cur = atEnd && root.scrollTop > 0 ? els[els.length - 1] : els.filter((el) => el.getBoundingClientRect().top <= top).pop() ?? els[0];
        setActive(cur.id.replace(/^sec-/, ''));
      });
    };
    root.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      root.removeEventListener('scroll', onScroll);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  // the active chip stays in view on phones
  useEffect(() => {
    const chip = body.current?.querySelector<HTMLElement>('.cedm__link.is-active');
    const map = body.current?.querySelector<HTMLElement>('.cedm__map');
    if (chip && map && map.scrollWidth > map.clientWidth) map.scrollTo({ left: chip.offsetLeft - 16, behavior: 'smooth' });
  }, [active]);
  // the map scrolls to a section; an optional one stays folded until its Add (an error opens it by itself)
  const go = (id: string) => {
    requestAnimationFrame(() => {
      const root = rootOf();
      const el = document.getElementById(`sec-${id}`);
      if (!root || !el) return;
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      root.scrollTo({ top: el.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop - offset(root), behavior: reduce ? 'auto' : 'smooth' });
      setActive(id);
    });
  };
  const errors = secs.filter((s) => s.state === 'error');
  const ctx = useMemo(() => ({ open: openMap, setOpen, active }), [openMap, setOpen, active]);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      dirty={dirty}
      center
      expandable
      className="ced cedm"
      title={title}
      sub={sub}
      footer={
        <div className="asf">
          {errors.length ? (
            <button type="button" className="cedm__errs" onClick={() => go(errors[0].id)}>
              <Icon name="alert" size={16} /> {errors.length === 1 ? `Check ${errors[0].title}` : `${errors.length} sections need a look`}
            </button>
          ) : (
            footNote && <p className="cedm__note">{footNote}</p>
          )}
          <div className="asf__acts">
            <SheetCancel />
            <Button onClick={onSave}>{saveLabel}</Button>
          </div>
        </div>
      }
    >
      <EdCtx.Provider value={ctx}>
        <div className="cedm__frame" ref={body}>
          <nav className="cedm__map" aria-label="Sections">
            <ol>
              {secs.map((s) => (
                <li key={s.id}>
                  <button type="button" className={`cedm__link cedm__link--${s.state}${active === s.id ? ' is-active' : ''}`} aria-current={active === s.id ? 'true' : undefined} onClick={() => go(s.id)}>
                    <span className="cedm__dot" aria-hidden="true">
                      {s.state === 'done' && <Icon name="check" size={12} />}
                      {s.state === 'error' && '!'}
                    </span>
                    <span className="cedm__lt">
                      <span className="cedm__ln">{s.title}</span>
                      <span className="cedm__ls">{s.state === 'error' ? 'Needs a look' : s.summary}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <div className="cedm__main">
            {lead}
            {children}
          </div>
        </div>
      </EdCtx.Provider>
    </Sheet>
  );
}

/**
 * One section. Required: always open. Optional: a folded card with its summary and Add (or Open) until it holds
 * something or Finance opens it; it opens itself on an error.
 */
export function ESection({ id, title, lead, optional, filled, error, addLabel, autoAdd = true, children }: { id: string; title: string; lead?: ReactNode; /** Its map entry (kept for callers; the map shows the summary). */ info?: SecInfo; optional?: boolean; filled?: boolean; error?: boolean; addLabel?: string; /** Add also adds the section's first item (its own Add button inside). */ autoAdd?: boolean; children: ReactNode }) {
  const { open, setOpen } = useContext(EdCtx);
  const isOpen = !optional || (open[id] ?? !!filled) || !!error;
  useEffect(() => {
    if (error) setOpen(id, true);
  }, [error, id, setOpen]);
  return (
    <section id={`sec-${id}`} className={`cedm__sec${optional ? ' cedm__sec--opt' : ''}${isOpen ? ' is-open' : ''}`} aria-labelledby={`sech-${id}`}>
      <header className="cedm__sech">
        <div className="cedm__sect">
          <h3 id={`sech-${id}`}>{title}</h3>
          {lead && <p>{lead}</p>}
        </div>
        {optional &&
          (isOpen ? (
            !filled && (
              <button type="button" className="btn btn--link cedm__fold" aria-expanded="true" aria-controls={`secb-${id}`} onClick={() => setOpen(id, false)}>
                Hide
              </button>
            )
          ) : (
            <Button
              variant="secondary"
              size="sm"
              iconLeft={<Icon name="plus" size={16} />}
              aria-expanded="false"
              aria-controls={`secb-${id}`}
              onClick={() => {
                setOpen(id, true);
                // Add opens the section with its first item ready (a band, an exception, a promotion), focus in its first field
                requestAnimationFrame(() => {
                  const b = document.getElementById(`secb-${id}`);
                  if (!b) return;
                  if (autoAdd) b.querySelector<HTMLButtonElement>('.iadd')?.click();
                  requestAnimationFrame(() => b.querySelector<HTMLElement>('input:not([type=hidden]), textarea, button.select__btn, [role=combobox]')?.focus());
                });
              }}
            >
              {addLabel ?? 'Add'}
            </Button>
          ))}
      </header>
      {isOpen && (
        <div id={`secb-${id}`} className="cedm__secb">
          {children}
        </div>
      )}
    </section>
  );
}

/** A row of fields inside a section: two to three across on wide screens, one on phones. */
export function Row({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 }) {
  return <div className={`cedm__row cedm__row--${cols}`}>{children}</div>;
}

/** A segmented choice (one of a few): a pill per option, the chosen one raised. */
export function Segmented<T extends string>({ id, label, value, options, onChange, labels }: { id: string; label: string; value: T; options: readonly T[]; onChange: (v: T) => void; labels?: Partial<Record<T, string>> }) {
  return (
    <div className="cseg" role="radiogroup" aria-label={label} id={id}>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === o}
          tabIndex={value === o ? 0 : -1}
          onClick={() => onChange(o)}
          onKeyDown={(e) => {
            const i = options.indexOf(value);
            const n = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
            if (!n) return;
            e.preventDefault();
            const next = options[(i + n + options.length) % options.length];
            onChange(next);
            (e.currentTarget.parentElement?.querySelectorAll('button')[options.indexOf(next)] as HTMLButtonElement | undefined)?.focus();
          }}
        >
          {labels?.[o] ?? o}
        </button>
      ))}
    </div>
  );
}

/** A yes-or-no rule: its name and what Yes does on the left, a switch on the right. */
export function Toggle({ id, label, hint, checked, onChange }: { id: string; label: string; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="cedm__toggle">
      <div className="cedm__tt">
        <label htmlFor={id}>{label}</label>
        {hint && <p id={`${id}-hint`}>{hint}</p>}
      </div>
      <button id={id} type="button" role="switch" aria-checked={checked} aria-describedby={hint ? `${id}-hint` : undefined} className="switch__track" onClick={() => onChange(!checked)}>
        <span className="switch__knob" aria-hidden="true" />
      </button>
    </div>
  );
}

/** A small heading inside a section, for a group of fields that answer one question. */
export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="cedm__group" role="group" aria-label={title}>
      <p className="cedm__gt">{title}</p>
      {children}
    </div>
  );
}

/** "This edit makes version n": the date it applies from, and what stays as it was. */
export function VersionLead({ n, since, children, onVersions, replaces }: { n: number; since: string | null; children: ReactNode; onVersions?: () => void; /** Saving replaces version n (it starts the same day, today or later). */ replaces?: boolean }) {
  return (
    <div className={`cedm__ver${replaces ? ' is-replace' : ''}`} role="group" aria-label={replaces ? 'Replace a version' : 'New version'}>
      <span className="cedm__vbadge" aria-hidden="true">
        v{n}
      </span>
      <div className="cedm__vtext">
        <p className="cedm__vtitle">
          {replaces ? `Saving replaces version ${n}` : `Saving makes version ${n}`}
          {onVersions && (
            <button type="button" className="btn btn--link cedm__vlink" onClick={onVersions}>
              See versions
            </button>
          )}
        </p>
        <p className="cedm__vsub">{since}</p>
      </div>
      <div className="cedm__vfield">{children}</div>
    </div>
  );
}

/** The version lead's line (QA r3, B2): the version now, and what saving does to it. `who`: Intakes, or Students. */
export const sinceText = (count: number, start: string | null, replaces: boolean, who: string) =>
  replaces
    ? `Version ${count} ${start && start <= todayIso() ? 'starts today' : `starts ${start ? dayText(start) : 'from the start'}`}, so saving for that day replaces it. ${who} before it keep version ${count - 1}.`
    : `Version ${count} applies ${start ? `from ${dayText(start)}` : 'from the start'}. ${who} before your date keep it; lines already invoiced never change.`;

/** What saving a version does (QA r3, B2): a new version, one replaced on its own day, or one withdrawn. */
export type SaveKind = 'new' | 'replaced' | 'withdrawn';
/** The version editors' one confirm (QA r3, S10): its title and button, by what saving does. */
export const versionAskTitle = (kind: SaveKind, n: number, from: string) =>
  kind === 'withdrawn' ? `Withdraw version ${n}?` : kind === 'replaced' ? `Replace version ${n} from ${dayText(from)}?` : `Save version ${n} from ${dayText(from)}?`;
export const versionAskOk = (kind: SaveKind) => (kind === 'withdrawn' ? 'Withdraw' : kind === 'replaced' ? 'Replace' : 'Save');
/** The confirm's body: what changes (was and now), then what it does. */
export function VersionConfirm({ kind, n, changes, effect }: { kind: SaveKind; n: number; changes: { label: string; was: string; now: string }[]; effect: ReactNode }) {
  return (
    <div className="cedm__confirm">
      {kind === 'withdrawn' ? (
        <p>{`These are version ${n - 1}’s terms, so version ${n} is withdrawn and version ${n - 1} runs on. Nothing else changes.`}</p>
      ) : (
        <>
          <p className="cedm__cl">What changes</p>
          <ul>
            {changes.map((c) => (
              <li key={c.label}>
                <strong>{c.label}:</strong> {c.now}
                <span className="cedm__was">{` (was ${c.was})`}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="cedm__cl">What it does to the lines</p>
      {effect}
    </div>
  );
}
