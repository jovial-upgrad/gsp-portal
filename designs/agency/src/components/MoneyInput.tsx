import { useLayoutEffect, useRef, useState } from 'react';
import { TextInput } from './forms';

/**
 * A money field (UI review, 8 Dec: C13): while it's being typed in it shows the number as typed; otherwise it reads as
 * money does everywhere else ("1,046.50"). The value in and out is a number, or null when empty.
 */
const shown = (n: number | null) => (n === null || Number.isNaN(n) ? '' : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const parse = (v: string) => (v.trim() === '' ? null : Number(v.replace(/,/g, '')));

export function MoneyInput({ id, value, onChange, disabled, invalid, 'aria-describedby': describedBy, 'aria-label': ariaLabel }: { id: string; value: number | null; onChange: (n: number | null) => void; disabled?: boolean; invalid?: boolean; 'aria-describedby'?: string; 'aria-label'?: string }) {
  const [typing, setTyping] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const editing = typing !== null;
  // switching to the raw number on focus rewrites the text, so select it all again: typing replaces the amount
  useLayoutEffect(() => {
    if (editing && ref.current && document.activeElement === ref.current) ref.current.select();
  }, [editing]);
  return (
    <TextInput
      ref={ref}
      id={id}
      inputMode="decimal"
      className="num"
      value={typing ?? shown(value)}
      disabled={disabled}
      invalid={invalid}
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      onFocus={() => setTyping(value === null ? '' : String(value))}
      onBlur={() => setTyping(null)}
      onChange={(e) => {
        setTyping(e.target.value);
        onChange(parse(e.target.value));
      }}
    />
  );
}
