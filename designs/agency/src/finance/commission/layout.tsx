/**
 * The Setup editors' frame, in Nesil's pop-up layout (Jovial, 15 Dec: "take her layouts, keep our features"): a centred
 * sheet that can be widened, the version note on top, then the sections one under another, each a heading, a line on
 * what it's for and its fields, split by a hairline. Required sections are always open; an optional one shows its
 * heading, "None" and an Add button until Finance adds to it, and opens itself when it holds an error. The footer
 * names a section with an error (and takes you to it), then Cancel and Save.
 */
import './editors-n.css';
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

/** The sheet: title, the version note, the sections, and Cancel / Save. `secs` names the sections, for the footer's error. */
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
  /** Above the sections: the version this edit makes. */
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
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) setOpenMap({});
  }, [open]);
  const setOpen = useCallback((id: string, v: boolean) => setOpenMap((m) => (m[id] === v ? m : { ...m, [id]: v })), []);
  // the footer's error takes you to the section
  const go = (id: string) => {
    requestAnimationFrame(() => {
      const root = body.current?.closest('.sheet__body') as HTMLElement | null;
      const el = document.getElementById(`sec-${id}`);
      if (!root || !el) return;
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      root.scrollTo({ top: el.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop - 16, behavior: reduce ? 'auto' : 'smooth' });
    });
  };
  const errors = secs.filter((s) => s.state === 'error');
  const ctx = useMemo(() => ({ open: openMap, setOpen, active: '' }), [openMap, setOpen]);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      dirty={dirty}
      center
      expandable
      className="iform ced nde"
      title={title}
      sub={sub}
      footer={
        <div className="asf">
          {errors.length ? (
            <button type="button" className="ced__errs" onClick={() => go(errors[0].id)}>
              <Icon name="alert" size={16} /> {errors.length === 1 ? `Check ${errors[0].title}` : `${errors.length} sections need a look`}
            </button>
          ) : (
            footNote && <p className="ced__note">{footNote}</p>
          )}
          <div className="asf__acts">
            <SheetCancel />
            <Button onClick={onSave}>{saveLabel}</Button>
          </div>
        </div>
      }
    >
      <EdCtx.Provider value={ctx}>
        <div className="nde__form" ref={body}>
          {lead}
          {children}
        </div>
      </EdCtx.Provider>
    </Sheet>
  );
}

/**
 * One section (her Sect): a heading, a line under it, then its fields. Optional: "None" and Add until it holds
 * something or Finance opens it; it opens itself on an error.
 */
export function ESection({ id, title, lead, optional, filled, error, addLabel, autoAdd = true, children }: { id: string; title: string; lead?: ReactNode; /** Its entry in the sheet's list (kept for callers). */ info?: SecInfo; optional?: boolean; filled?: boolean; error?: boolean; addLabel?: string; /** Add also adds the section's first item (its own Add button inside). */ autoAdd?: boolean; children: ReactNode }) {
  const { open, setOpen } = useContext(EdCtx);
  const isOpen = !optional || (open[id] ?? !!filled) || !!error;
  useEffect(() => {
    if (error) setOpen(id, true);
  }, [error, id, setOpen]);
  return (
    <section id={`sec-${id}`} className={`ced__sec${optional ? ' ced__sec--opt' : ''}${isOpen ? ' is-open' : ''}`} aria-labelledby={`sech-${id}`}>
      <header className="ced__sech">
        <div className="ced__sect">
          <h3 id={`sech-${id}`}>{title}</h3>
          {lead && <p>{lead}</p>}
        </div>
        {optional && isOpen && !filled && (
          <button type="button" className="btn btn--link ced__fold" aria-expanded="true" aria-controls={`secb-${id}`} onClick={() => setOpen(id, false)}>
            Hide
          </button>
        )}
      </header>
      {optional && !isOpen && (
        <div className="ced__add">
          <p className="ced__none">None.</p>
          <div>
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
          </div>
        </div>
      )}
      {isOpen && (
        <div id={`secb-${id}`} className="ced__secb">
          {children}
        </div>
      )}
    </section>
  );
}

/** A row of fields inside a section: two to three across on wide screens, one on phones. */
export function Row({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 }) {
  return <div className={`ced__row ced__row--${cols}`}>{children}</div>;
}

/** A segmented choice (one of a few), as Nesil's: a grey pill, the chosen option raised on a white lens. */
export function Segmented<T extends string>({ id, label, value, options, onChange, labels }: { id: string; label: string; value: T; options: readonly T[]; onChange: (v: T) => void; labels?: Partial<Record<T, string>> }) {
  return (
    <div className="cseg nseg" role="radiogroup" aria-label={label} id={id}>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          className="nseg__btn"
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
          {value === o && <span className="nseg__lens" aria-hidden="true" />}
          <span className="nseg__label">{labels?.[o] ?? o}</span>
        </button>
      ))}
    </div>
  );
}

/** A yes-or-no rule, as Nesil's switch: the switch and its name, and under them what On (or Off) does. */
export function Toggle({ id, label, hint, checked, onChange }: { id: string; label: string; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="ced__toggle">
      <div className="ced__tline">
        <button id={id} type="button" role="switch" aria-checked={checked} aria-describedby={hint ? `${id}-hint` : undefined} className="switch__track" onClick={() => onChange(!checked)}>
          <span className="switch__knob" aria-hidden="true" />
        </button>
        <label htmlFor={id}>{label}</label>
      </div>
      {hint && <p id={`${id}-hint`}>{hint}</p>}
    </div>
  );
}

/** A part inside a section (her Part): a smaller heading for a group of fields that answer one question. */
export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="ced__group" role="group" aria-label={title}>
      <h4 className="ced__gt">{title}</h4>
      {children}
    </div>
  );
}

/** Her version note: v(n-1) → v(n), what saving does, and the date it applies from. Replacing a version shows vn alone. */
export function VersionLead({ n, since, children, onVersions, replaces }: { n: number; since: string | null; children: ReactNode; onVersions?: () => void; /** Saving replaces version n (it starts the same day, today or later). */ replaces?: boolean }) {
  return (
    <div className={`ced__ver${replaces ? ' is-replace' : ''}`} role="group" aria-label={replaces ? 'Replace a version' : 'New version'}>
      <span className="ced__vchips" aria-hidden="true">
        {!replaces && n > 1 && (
          <>
            <span className="ced__vchip">v{n - 1}</span>
            <Icon name="arrowRight" size={14} />
          </>
        )}
        <span className="ced__vchip ced__vbadge">v{n}</span>
      </span>
      <div className="ced__vtext">
        <p className="ced__vtitle">
          {replaces ? `Saving replaces version ${n}` : `Saving makes version ${n}`}
          {onVersions && (
            <button type="button" className="btn btn--link ced__vlink" onClick={onVersions}>
              See versions
            </button>
          )}
        </p>
        <p className="ced__vsub">{since}</p>
      </div>
      <div className="ced__vfield">{children}</div>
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
    <div className="ced__confirm">
      {kind === 'withdrawn' ? (
        <p>{`These are version ${n - 1}’s terms, so version ${n} is withdrawn and version ${n - 1} runs on. Nothing else changes.`}</p>
      ) : (
        <>
          <p className="ced__cl">What changes</p>
          <ul>
            {changes.map((c) => (
              <li key={c.label}>
                <strong>{c.label}:</strong> {c.now}
                <span className="ced__was">{` (was ${c.was})`}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="ced__cl">What it does to the lines</p>
      {effect}
    </div>
  );
}
