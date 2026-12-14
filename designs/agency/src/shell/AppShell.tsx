import { useEffect, useRef, type ReactNode } from 'react';
import { BrandLockup } from '../components/BrandLockup';
import { GlassRim } from '../components/GlassRim';
import './shell.css';
import './lined.css';

/** The list tables that get column lines (R342): not the dashboards' (R306), not form tables. */
const LINED = 'table.itab:not(.itab--form):not(.ins-tab), table.stab, table.atab, table.ttable';
/** Tables whose columns are sized by their own rules: they get the lines between columns, not the grid (R342). */
// 15 Dec: Commission lines in Nesil's layout (.cln-tab) sets its own column widths too
const OWN_WIDTHS = '.clines__tab, .cln-tab';

/**
 * The portal frame. Wide screens: a floating glass sidebar beside the page. Phones: a glass top bar and a
 * floating glass tab bar, with the page scrolling under both. Glass is only the navigation layer; the page's
 * content sits on solid cards. The frame is the same in every account state; only what's inside changes.
 */
export function AppShell({
  sidebar,
  footer,
  tools,
  topEnd,
  corner,
  tabbar,
  inert = false,
  brand,
  lined = true,
  children,
}: {
  sidebar: ReactNode;
  footer?: ReactNode;
  /** Small controls (theme toggle, sign out) in the sidebar footer. */
  tools?: ReactNode;
  /** The right end of the phone top bar. */
  topEnd?: ReactNode;
  /** Wide screens: a strip at the top of the page, with this at its right (the notification buttons); the page scrolls under it, not behind it. */
  corner?: ReactNode;
  /** Phone navigation, pinned to the bottom of the screen. */
  tabbar?: ReactNode;
  /** While a sheet is open, the page behind can't be reached. */
  inert?: boolean;
  /** The words beside the logo, on two lines; "Partner Portal" unless set (each GSP role sets its own: "GSP Admissions", "GSP RP Ops"…). */
  brand?: [string, string];
  /**
   * Tables with light lines between their columns (Nesil, 23 Nov; Jovial, 3 Dec, R342: every role): every list table on
   * the page gets them, with the same space either side of each line, the same margin at both ends, and the space left
   * over shared equally between the columns. Dashboard tables (`.ins-tab`, R306) and form tables keep their own.
   */
  lined?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.inert = inert;
  }, [inert]);
  // lined tables become grids with one column per header cell, so the leftover width is shared equally
  useEffect(() => {
    const main = ref.current?.querySelector('.shell__main');
    if (!lined || !main) return;
    const mark = () =>
      main.querySelectorAll<HTMLTableElement>(LINED).forEach((t) => {
        const n = [...((t.tHead?.rows[0] ?? t.rows[0])?.cells ?? [])].reduce((sum, c) => sum + (c.colSpan || 1), 0);
        if (!n) return;
        if (t.style.getPropertyValue('--ncol') !== String(n)) t.style.setProperty('--ncol', String(n));
        // a table that sets its own column widths (Finance's commission lines, tuned in QA) keeps them: lines only
        const cls = t.matches(OWN_WIDTHS) ? 'is-lined-native' : 'is-lined';
        if (!t.classList.contains(cls)) t.classList.add(cls);
      });
    mark();
    const mo = new MutationObserver(mark);
    mo.observe(main, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [lined]);

  return (
    <div className={`shell ${lined ? 'shell--lined' : ''}`} ref={ref}>
      <a className="skip" href="#main">
        Skip to main content
      </a>
      {/* soft light behind the sidebar, for its glass to bend and blur */}
      <div className="shell__glow" aria-hidden="true" />
      <aside className="shell__side glass" aria-label="Portal">
        <GlassRim follow />
        <div className="shell__brand">
          <BrandLockup height={34} label={brand} />
        </div>
        <div className="shell__sidebody">{sidebar}</div>
        {(footer || tools) && (
          <div className="shell__sidefoot">
            {footer}
            {tools && <div className="shell__tools">{tools}</div>}
          </div>
        )}
      </aside>
      <header className="shell__top glass">
        <div className="shell__toprow">
          <BrandLockup height={28} label={brand} />
          {topEnd}
        </div>
      </header>
      <main id="main" className="shell__main" tabIndex={-1}>
        {corner && <div className="shell__corner">{corner}</div>}
        <div className="shell__scroll">{children}</div>
      </main>
      {tabbar}
    </div>
  );
}
