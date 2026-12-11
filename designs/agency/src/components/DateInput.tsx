import { useEffect, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import './dateinput.css';

/**
 * The portal's date field (UI review X3, 8 Dec): never the browser's own date box (its "mm/dd/yyyy" is US order). It
 * reads and shows one style, "8 Dec 2026", and a calendar button opens a month grid. The value in and out stays ISO
 * (yyyy-mm-dd), and onChange gets an event-like `{ target: { value } }`, so `<TextInput type="date">` keeps working
 * everywhere unchanged. Typing accepts "8 Dec 2026", "08/12/2026" (day first) or "2026-12-08".
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const valid = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m, d));
  return y > 1900 && y < 2200 && t.getUTCMonth() === m && t.getUTCDate() === d;
};
export const showDate = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : '';
};
export function parseDate(text: string): string | null {
  const s = text.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return valid(+m[1], +m[2] - 1, +m[3]) ? isoOf(+m[1], +m[2] - 1, +m[3]) : null;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return valid(+m[3], +m[2] - 1, +m[1]) ? isoOf(+m[3], +m[2] - 1, +m[1]) : null;
  m = /^(\d{1,2})\s+([A-Za-z]{3,})\.?,?\s+(\d{4})$/.exec(s);
  if (m) {
    const mi = MONTHS.findIndex((x) => m![2].toLowerCase().startsWith(x.toLowerCase()));
    return mi >= 0 && valid(+m[3], mi, +m[1]) ? isoOf(+m[3], mi, +m[1]) : null;
  }
  return null;
}

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> & {
  value?: string;
  onChange?: (e: { target: { value: string } }) => void;
  invalid?: boolean;
  className?: string;
  leading?: ReactNode;
};

export function DateInput({ value = '', onChange, invalid, className = '', min, max, disabled, readOnly, id, leading, placeholder, ...rest }: Props) {
  const [text, setText] = useState(showDate(String(value)));
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const start = parseDate(String(value)) ?? new Date().toISOString().slice(0, 10);
  const [view, setView] = useState({ y: +start.slice(0, 4), m: +start.slice(5, 7) - 1 });
  // follow the value when it changes from outside (a reset, a prefill)
  useEffect(() => {
    if (parseDate(text) !== (String(value) || null)) setText(showDate(String(value)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const emit = (iso: string) => onChange?.({ target: { value: iso } });
  const lo = typeof min === 'string' ? min : '';
  const hi = typeof max === 'string' ? max : '';
  const out = (iso: string) => (lo && iso < lo) || (hi && iso > hi);
  useLayoutEffect(() => {
    if (!open || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const h = 320;
    const below = r.bottom + 6 + h < window.innerHeight;
    setPos({ left: Math.min(r.left, window.innerWidth - 300), top: below ? r.bottom + 6 : Math.max(8, r.top - h - 6) });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => {
      if (!pop.current?.contains(e.target as Node) && !box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', off);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', off);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const first = new Date(Date.UTC(view.y, view.m, 1)).getUTCDay(); // 0 Sun
  const lead = (first + 6) % 7; // weeks start Monday
  const days = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const today = new Date().toISOString().slice(0, 10);
  const step = (d: number) => setView((v) => ({ y: v.m + d < 0 ? v.y - 1 : v.m + d > 11 ? v.y + 1 : v.y, m: (v.m + d + 12) % 12 }));
  return (
    <div ref={box} className={`control dinput ${invalid ? 'is-invalid' : ''} ${disabled ? 'is-disabled' : ''} ${readOnly ? 'is-readonly' : ''} ${className}`}>
      {leading && <span className="control__leading">{leading}</span>}
      <input
        {...rest}
        id={id}
        type="text"
        inputMode="text"
        autoComplete="off"
        className="control__input"
        placeholder={placeholder ?? 'd Mmm yyyy'}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        readOnly={readOnly}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const iso = parseDate(e.target.value);
          if (iso) emit(iso);
          else if (!e.target.value.trim()) emit('');
        }}
        onBlur={(e) => {
          const iso = parseDate(text);
          if (iso) setText(showDate(iso));
          rest.onBlur?.(e);
        }}
      />
      <button
        type="button"
        className="dinput__btn"
        aria-label={open ? 'Close the calendar' : 'Open the calendar'}
        aria-expanded={open}
        disabled={disabled || readOnly}
        onClick={() => {
          const s = parseDate(text) ?? start;
          setView({ y: +s.slice(0, 4), m: +s.slice(5, 7) - 1 });
          setOpen((o) => !o);
        }}
      >
        <Icon name="calendar" size={16} />
      </button>
      {open &&
        pos &&
        createPortal(
          <div ref={pop} className="dpick" role="dialog" aria-label="Select a date" style={{ left: pos.left, top: pos.top }}>
            <div className="dpick__head">
              <button type="button" className="dpick__nav" aria-label="Previous month" onClick={() => step(-1)}>
                <Icon name="chevronRight" size={16} className="dpick__back" />
              </button>
              <span className="dpick__month">
                {MONTHS[view.m]} {view.y}
              </span>
              <button type="button" className="dpick__nav" aria-label="Next month" onClick={() => step(1)}>
                <Icon name="chevronRight" size={16} />
              </button>
            </div>
            <div className="dpick__grid" role="grid">
              {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((w) => (
                <span key={w} className="dpick__dow" aria-hidden="true">
                  {w}
                </span>
              ))}
              {cells.map((d, i) => {
                if (!d) return <span key={`e${i}`} />;
                const iso = isoOf(view.y, view.m, d);
                const off = !!out(iso);
                return (
                  <button
                    key={iso}
                    type="button"
                    className={`dpick__day ${iso === parseDate(text) ? 'is-on' : ''} ${iso === today ? 'is-today' : ''}`}
                    disabled={off}
                    aria-label={showDate(iso)}
                    aria-pressed={iso === parseDate(text)}
                    onClick={() => {
                      setText(showDate(iso));
                      emit(iso);
                      setOpen(false);
                    }}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
            <div className="dpick__foot">
              {!(out(today)) && (
                <button type="button" className="dpick__link" onClick={() => (setText(showDate(today)), emit(today), setOpen(false))}>
                  Today
                </button>
              )}
              {text && !rest.required && (
                <button type="button" className="dpick__link" onClick={() => (setText(''), emit(''), setOpen(false))}>
                  Clear
                </button>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
