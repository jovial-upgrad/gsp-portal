import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { TextInput } from './forms';
import { Icon } from './Icon';
import './dateinput.css';

/**
 * The portal's date field (UI review, 8 Dec: X3, C3, C13): never the browser's own "mm/dd/yyyy" box. It shows the date
 * the way the portal writes it ("6 Oct 2025"), takes a typed date in that form, as 2025-10-06 or as 6/10/2025 (day
 * first), and opens a small calendar from its button. The value in and out is an ISO day ("2025-10-06") or ''.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
/** "6 Oct 2025" from "2025-10-06". */
export const dateText = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : iso;
};
/** A typed date as an ISO day, or null when it isn't one. */
export function parseDate(text: string): string | null {
  const t = text.trim();
  if (!t) return '';
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return valid(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  if (m) return valid(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = /^(\d{1,2})\s+([A-Za-z]{3,})\.?,?\s+(\d{4})$/.exec(t);
  if (m) {
    const k = MONTHS.findIndex((x) => x.toLowerCase() === m![2].slice(0, 3).toLowerCase());
    return k < 0 ? null : valid(Number(m[3]), k, Number(m[1]));
  }
  return null;
}
function valid(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m && dt.getUTCDate() === d ? isoOf(y, m, d) : null;
}

export function DateInput({
  id,
  value,
  onChange,
  min,
  max,
  invalid,
  disabled,
  placeholder = 'dd Mmm yyyy',
  'aria-label': ariaLabel,
  'aria-describedby': describedBy,
  className = '',
}: {
  id: string;
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  max?: string;
  invalid?: boolean;
  disabled?: boolean;
  placeholder?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  className?: string;
}) {
  const [text, setText] = useState(value ? dateText(value) : '');
  const [focused, setFocused] = useState(false);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<CSSProperties>({});
  const base = value || max || new Date().toISOString().slice(0, 10);
  const [view, setView] = useState({ y: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) - 1 });
  // the field follows the value unless someone is typing in it
  useEffect(() => {
    if (!focused) setText(value ? dateText(value) : '');
  }, [value, focused]);
  useEffect(() => {
    if (!open) return;
    const r = box.current?.getBoundingClientRect();
    if (r) {
      const below = window.innerHeight - r.bottom > 330;
      setAt({ position: 'fixed', left: Math.min(r.left, window.innerWidth - 300), ...(below ? { top: r.bottom + 6 } : { bottom: window.innerHeight - r.top + 6 }) });
    }
    const b = value || max || new Date().toISOString().slice(0, 10);
    setView({ y: Number(b.slice(0, 4)), m: Number(b.slice(5, 7)) - 1 });
    const off = (e: MouseEvent) => {
      if (!pop.current?.contains(e.target as Node) && !box.current?.contains(e.target as Node)) setOpen(false);
    };
    const scroll = (e: Event) => {
      if (!pop.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', off);
    window.addEventListener('scroll', scroll, true);
    window.setTimeout(() => pop.current?.querySelector<HTMLElement>('.dpk__day.is-picked, .dpk__day.is-today, .dpk__day:not(:disabled)')?.focus(), 20);
    return () => {
      document.removeEventListener('mousedown', off);
      window.removeEventListener('scroll', scroll, true);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const out = (iso: string) => iso !== '' && ((min && iso < min) || (max && iso > max));
  const commit = (t: string) => {
    const iso = parseDate(t);
    if (iso === null || (iso && out(iso))) return; // left as typed: the form's own check says what's wrong
    if (iso !== value) onChange(iso);
  };
  const first = new Date(Date.UTC(view.y, view.m, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
  const today = new Date().toISOString().slice(0, 10);
  const step = (n: number) => setView((v) => ({ y: v.y + Math.floor((v.m + n) / 12), m: (((v.m + n) % 12) + 12) % 12 }));
  const pick = (iso: string) => {
    onChange(iso);
    setText(dateText(iso));
    setOpen(false);
    box.current?.querySelector('input')?.focus();
  };
  const layer = typeof document === 'undefined' ? null : document.getElementById('layer') ?? document.body;
  return (
    <div ref={box} className={`dinput ${className}`}>
      <TextInput
        id={id}
        value={text}
        placeholder={placeholder}
        disabled={disabled}
        invalid={invalid || (!!text.trim() && parseDate(text) === null && !focused)}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        autoComplete="off"
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          setFocused(false);
          commit(e.target.value);
          const iso = parseDate(e.target.value);
          if (iso) setText(dateText(iso));
        }}
        onChange={(e) => {
          setText(e.target.value);
          const iso = parseDate(e.target.value);
          if (iso !== null && !(iso && out(iso)) && /^\d{4}-\d{2}-\d{2}$|^\d{1,2}\s+[A-Za-z]{3}\s+\d{4}$|^\d{1,2}\/\d{1,2}\/\d{4}$|^$/.test(e.target.value.trim())) onChange(iso);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && e.altKey) setOpen(true);
          if (e.key === 'Enter') commit((e.target as HTMLInputElement).value);
        }}
        trailing={
          <button type="button" className="dinput__btn" aria-label={`${ariaLabel ?? 'Date'}: pick from a calendar`} aria-expanded={open} disabled={disabled} onClick={() => setOpen((o) => !o)}>
            <Icon name="calendar" size={18} />
          </button>
        }
      />
      {open &&
        layer &&
        createPortal(
          <div
            ref={pop}
            className="dpk"
            style={at}
            role="dialog"
            aria-label={`Pick a date: ${FULL[view.m]} ${view.y}`}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                setOpen(false);
                box.current?.querySelector('input')?.focus();
              }
            }}
          >
            <div className="dpk__head">
              <button type="button" className="icon-btn dpk__nav" aria-label="Previous month" onClick={() => step(-1)}>
                <Icon name="chevronLeft" size={16} />
              </button>
              <span className="dpk__t" aria-live="polite">
                {FULL[view.m]} {view.y}
              </span>
              <button type="button" className="icon-btn dpk__nav" aria-label="Next month" onClick={() => step(1)}>
                <Icon name="chevronRight" size={16} />
              </button>
            </div>
            <div className="dpk__grid" role="grid">
              {DAYS.map((d) => (
                <span key={d} className="dpk__dow" aria-hidden="true">
                  {d}
                </span>
              ))}
              {Array.from({ length: lead }, (_, i) => (
                <span key={`b${i}`} />
              ))}
              {Array.from({ length: days }, (_, i) => {
                const iso = isoOf(view.y, view.m, i + 1);
                return (
                  <button
                    key={iso}
                    type="button"
                    className={`dpk__day ${iso === value ? 'is-picked' : ''} ${iso === today ? 'is-today' : ''}`}
                    aria-label={dateText(iso)}
                    aria-pressed={iso === value}
                    disabled={!!out(iso)}
                    onClick={() => pick(iso)}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
            <div className="dpk__foot">
              {!out(today) && (
                <button type="button" className="btn btn--link" onClick={() => pick(today)}>
                  Today
                </button>
              )}
              {value && (
                <button type="button" className="btn btn--link" onClick={() => (onChange(''), setText(''), setOpen(false))}>
                  Clear
                </button>
              )}
            </div>
          </div>,
          layer,
        )}
    </div>
  );
}
