import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { KEY_TABS, type KeyTab, type Offer } from '../../data/applications';
import { money } from '../../data/courses';
import { shortDate } from '../../data/dates';
import type { Member } from '../../data/students';
import { sampleBranches } from '../../data/team';

/**
 * Key details on an application (Jovial, 3 Dec, from Nesil's 23 Nov work), in every role: the card's title, then a
 * small segmented tab row above the list. **Course details** and **Additional details** everywhere; **Contract
 * details** (the fee and dates the IP contract and commission are worked out from) only where the page passes it,
 * which only GSP's application pages do. Every panel stays mounted (the others hidden), so what a panel starts on its
 * own (study period 1's census date from the intake) and the fee gate's link find their rows whichever tab is showing.
 * The card grows with its list (UI review A6, 8 Dec: no inner scroll that cut rows). The tabs sit in the side card, beside the page's tabs, not inside them.
 */
export function KeyDetails({ panels, tab, onTab }: { panels: Partial<Record<KeyTab, ReactNode>>; tab: KeyTab; onTab: (t: KeyTab) => void }) {
  const tabs = KEY_TABS.filter((t) => panels[t.key] !== undefined && panels[t.key] !== null);
  const shown = tabs.some((t) => t.key === tab) ? tab : tabs[0].key;
  const refs = useRef<Partial<Record<KeyTab, HTMLButtonElement | null>>>({});
  const onKey = (e: KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.key === shown);
    const to = e.key === 'ArrowRight' ? tabs[(i + 1) % tabs.length] : e.key === 'ArrowLeft' ? tabs[(i - 1 + tabs.length) % tabs.length] : e.key === 'Home' ? tabs[0] : e.key === 'End' ? tabs[tabs.length - 1] : null;
    if (!to) return;
    e.preventDefault();
    onTab(to.key);
    refs.current[to.key]?.focus();
  };
  return (
    <section className="card acard acard--keys" aria-labelledby="akeys-t">
      <h2 className="acard__title" id="akeys-t">
        Key details
      </h2>
      <div className="sseg akeys__tabs" role="tablist" aria-label="Key details" onKeyDown={onKey}>
        {tabs.map((t) => (
          <button
            key={t.key}
            ref={(el) => {
              refs.current[t.key] = el;
            }}
            type="button"
            role="tab"
            id={`akeys-${t.key}`}
            aria-selected={shown === t.key}
            aria-pressed={shown === t.key}
            aria-controls={`akeys-panel-${t.key}`}
            aria-label={t.label}
            tabIndex={shown === t.key ? 0 : -1}
            className="sseg__btn"
            onClick={() => onTab(t.key)}
          >
            {shown === t.key && <span className="sseg__lens" />}
            <span className="sseg__label">{t.tab}</span>
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        // Jovial, 18 Dec: Contract details is one frame with its own Edit (a div), the other tabs are rows (a dl)
        t.key === 'contract' ? (
          <div key={t.key} className="akeys__panel" id={`akeys-panel-${t.key}`} data-keytab={t.key} role="tabpanel" aria-labelledby={`akeys-${t.key}`} tabIndex={0} hidden={shown !== t.key}>
            {panels[t.key]}
          </div>
        ) : (
          <dl key={t.key} className="cdl akeys__panel" id={`akeys-panel-${t.key}`} data-keytab={t.key} role="tabpanel" aria-labelledby={`akeys-${t.key}`} tabIndex={0} hidden={shown !== t.key}>
            {panels[t.key]}
          </dl>
        )
      ))}
    </section>
  );
}

/** A line of Key details: the name, then the value. */
export function KeyRow({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="cdl__row">
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

/**
 * The fee gate's link (Finance, 1 Dec; Jovial, 3 Dec: to Contract details): the first commission row still "Not added
 * yet", else the first; opens its tab, scrolls to it and focuses its pencil.
 */
// Jovial, 18 Dec: Contract details is one frame: open its Edit, then focus the first field still empty
export function goToFeeRow(onTab: (t: KeyTab) => void) {
  onTab('contract');
  window.setTimeout(() => {
    const panel = document.querySelector<HTMLElement>('[data-keytab="contract"]');
    panel?.querySelector<HTMLButtonElement>('.cfr__head button')?.click();
    window.setTimeout(() => {
      const fields = [...(panel?.querySelectorAll<HTMLInputElement>('.cfr__form input:not([disabled])') ?? [])];
      const field = fields.find((x) => !x.value) ?? fields[0];
      field?.scrollIntoView({ block: 'center' });
      field?.focus();
    }, 60);
  }, 60);
}

/** A day with its year, as Key details shows a date. */
export const keyDay = (t: number) => `${shortDate(new Date(t))} ${new Date(t).getFullYear()}`;
/** The branch a counsellor works from, from the agency's branch records (none when the counsellor isn't the agency's). */
export const branchOf = (m?: Pick<Member, 'branch'>) => (m?.branch ? sampleBranches().find((b) => b.id === m.branch)?.name : undefined);

/** An offer's facts in Key details, until the deposit is paid. */
export function OfferRows({ offer, currency }: { offer?: Offer; currency: string }) {
  if (!offer) return null;
  const left = Math.max(0, Math.ceil((offer.acceptBy - Date.now()) / 86_400_000));
  return (
    <>
      <KeyRow k="Offer" v={`${offer.kind === 'conditional' ? 'Conditional' : 'Unconditional'}, ${shortDate(new Date(offer.at))}`} />
      <KeyRow
        k="Accept by"
        v={
          <span>
            {shortDate(new Date(offer.acceptBy))} <span className="cdl__soft num">· {left === 1 ? '1 day left' : `${left} days left`}</span>
          </span>
        }
      />
      <KeyRow k="Deposit" v={<span className="num">{money(offer.deposit, currency)}</span>} />
    </>
  );
}

