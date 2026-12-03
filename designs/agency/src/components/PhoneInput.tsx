import { useMemo, useState } from 'react';
import { COUNTRIES, TOP_MARKETS, countryForDial, flagOf } from '../data/partners';
import { Icon } from './Icon';
import { SelectInput } from './forms';
import './phone.css';

/**
 * Dial code + number. The code follows the country picked above but can be changed. Demo 1: the code shows its
 * country's flag (an emoji from the country's ISO code), in the field and in the list.
 */
export function PhoneInput({
  id,
  country,
  dial,
  number,
  onDial,
  onNumber,
  onBlur,
  invalid,
  describedBy,
}: {
  id: string;
  /** The country the number is likely from (the form's country): picks the flag when several share a code. */
  country?: string;
  dial: string;
  number: string;
  onDial: (v: string) => void;
  onNumber: (v: string) => void;
  onBlur?: () => void;
  invalid?: boolean;
  describedBy?: string;
}) {
  const options = useMemo(() => {
    const top = TOP_MARKETS.map((n) => COUNTRIES.find((c) => c.name === n)!);
    const rest = COUNTRIES.filter((c) => !TOP_MARKETS.includes(c.name)).sort((a, b) => a.name.localeCompare(b.name));
    return { top, rest };
  }, []);
  // which country's code it is: the one picked here, while it still has this code; else the likeliest for the code
  const [picked, setPicked] = useState<string | null>(null);
  const cur = (picked && COUNTRIES.find((c) => c.iso === picked && c.dial === dial)) || countryForDial(dial, country);

  return (
    <div className={`control phone ${invalid ? 'is-invalid' : ''}`}>
      {/* the dial code: the product's dropdown, its list as wide as the whole phone field */}
      <SelectInput
        aria-label={`Country code${cur ? `: ${cur.name} ${dial}` : ''}`}
        value={cur?.iso ?? ''}
        onChange={(e) => {
          const c = COUNTRIES.find((x) => x.iso === e.target.value);
          if (!c) return;
          setPicked(c.iso);
          onDial(c.dial);
        }}
        wrapClass="phone__dial"
        btnClass="phone__btn"
        nativeClass="phone__select"
        anchorTo=".phone"
        minListWidth={300}
        noChevron
        display={() => (
          <>
            {cur && (
              <span className="phone__flag" aria-hidden="true">
                {flagOf(cur.iso)}
              </span>
            )}
            <span className="phone__code num">{dial}</span>
            <Icon name="chevronDown" size={16} className="phone__chev" />
          </>
        )}
      >
          <optgroup label="Where most partners are">
            {options.top.map((c) => (
              <option key={c.iso} value={c.iso}>
                {flagOf(c.iso)} {c.name} {c.dial}
              </option>
            ))}
          </optgroup>
          <optgroup label="All countries">
            {options.rest.map((c) => (
              <option key={c.iso} value={c.iso}>
                {flagOf(c.iso)} {c.name} {c.dial}
              </option>
            ))}
          </optgroup>
      </SelectInput>
      <input
        id={id}
        className="control__input"
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="Mobile number"
        value={number}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(e) => onNumber(e.target.value.replace(/[^\d\s-]/g, ''))}
        onBlur={onBlur}
      />
    </div>
  );
}
