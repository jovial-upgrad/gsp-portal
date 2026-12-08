import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Icon } from './Icon';
import { usePopLayer } from './popStack';
import { Button } from './Button';
import { ConfirmDialog } from './ConfirmDialog';
import './sheet.css';

/** The sheet's own close: it asks first when the sheet holds unsaved changes (see `dirty`). */
const SheetCloseCtx = createContext<(() => void) | null>(null);
/** Inside a sheet: its close, which asks "Discard your changes?" first when there are any. */
export function useSheetClose() {
  return useContext(SheetCloseCtx);
}
/** A footer's Cancel: closes the sheet it's in, asking first when there are unsaved changes. */
export function SheetCancel({ children = 'Cancel', onClick }: { children?: ReactNode; /** Outside a sheet (never, in practice): what to run. */ onClick?: () => void }) {
  const close = useSheetClose();
  return (
    <Button variant="secondary" onClick={close ?? onClick}>
      {children}
    </Button>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([tabindex="-1"]), textarea, [tabindex]:not([tabindex="-1"])';

/**
 * A sheet over the page: from the right on wide screens (centred for a short form, or as `modal` a larger dialog in the
 * centre), from the bottom on phones.
 * It renders into the overlay layer (#layer), which sits over the app or the phone frame, so it never
 * scrolls away with the page. Focus moves in, stays in, and goes back to what opened it; Esc and the scrim close it.
 */
/**
 * Jovial, 8 Dec: a form can open inside a record instead of over it. Inside `<SheetInline>` a sheet draws as a card in
 * place (its title, sub, body and footer), with no scrim and no second window.
 */
const SheetInlineCtx = createContext(false);
export function SheetInline({ children }: { children: ReactNode }) {
  return <SheetInlineCtx.Provider value={true}>{children}</SheetInlineCtx.Provider>;
}
type SheetProps = Parameters<typeof SheetPanel>[0];
export function Sheet(props: SheetProps) {
  const inline = useContext(SheetInlineCtx);
  if (!inline) return <SheetPanel {...props} />;
  if (!props.open) return null;
  return (
    <SheetCloseCtx.Provider value={props.onClose}>
      <section className={`sheet-inline ${props.className ?? ''}`} aria-label={props.title}>
        <div className="sheet-inline__head">
          <div>
            <h3 className="sheet-inline__t">{props.title}</h3>
            {props.sub && <p className="sheet-inline__sub">{props.sub}</p>}
          </div>
          <button type="button" className="sheet-inline__x" aria-label={`Close ${props.title}`} onClick={props.onClose}>
            <Icon name="close" size={18} />
          </button>
        </div>
        {props.band}
        {props.nav}
        <div className="sheet-inline__body">{props.children}</div>
        {props.footer && <div className="sheet-inline__foot">{props.footer}</div>}
      </section>
    </SheetCloseCtx.Provider>
  );
}

function SheetPanel({
  open,
  onClose,
  title,
  sub,
  children,
  footer,
  lead,
  nav,
  band,
  wide = false,
  modal = false,
  center = false,
  expandable = false,
  keepCentre = false,
  className = '',
  style,
  dirty = false,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  sub?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Above the title, such as a logo. */
  lead?: ReactNode;
  /** Under the header and outside the scrolling body, such as tabs. */
  nav?: ReactNode;
  /** Under the header and before the nav, the full width of the panel, such as a strip of key facts. */
  band?: ReactNode;
  /** A wider panel on big screens, for detail pages. */
  wide?: boolean;
  /** On big screens, a dialog in the middle of the window instead of a panel at the side. It scrolls as one, header
   *  and all, with its close button kept in the corner; give the nav `position: sticky` to keep it in view. */
  modal?: boolean;
  /** Centred on big screens instead of from the right, for a form you fill in one go. */
  center?: boolean;
  /** With `center` or `modal`: a button beside Close makes the dialog fill the window, with a margin all round, and back. */
  expandable?: boolean;
  /** With `center`: stays a dialog in the middle down to tablet widths; only phones (600px or less) get the bottom sheet. */
  keepCentre?: boolean;
  className?: string;
  style?: CSSProperties;
  /** QA r3b (N5): the sheet holds changes not yet saved. Esc, ×, Cancel (`SheetCancel`) and a click outside then ask
   *  "Discard your changes?" first; with no changes they close at once. Saving closes through `onClose` directly. */
  dirty?: boolean;
  /** UI review, 8 Dec (C8): buttons in the header row, right of the title and before Close (a record's own actions). */
  actions?: ReactNode;
}) {
  const reduce = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const layer = typeof document === 'undefined' ? null : document.getElementById('layer');
  // one pop-up at a time (Nesil, 3 Dec; R343): a pop-up opened over this one hides it until it closes
  const covered = usePopLayer(open);
  // while covered, keys belong to the pop-up on top: focus leaves this one (it comes back when it shows again)
  useEffect(() => {
    if (!covered) return;
    const a = document.activeElement as HTMLElement | null;
    if (a && panel.current?.closest('.sheet-wrap')?.contains(a)) a.blur();
  }, [covered]);
  const [full, setFull] = useState(false);
  const [asking, setAsking] = useState(false);
  const shut = onClose;
  // every way out of the sheet but Save comes through here
  const requestClose = useCallback(() => (dirty ? setAsking(true) : shut()), [dirty, shut]);
  useEffect(() => {
    if (!open) setAsking(false);
  }, [open]);

  // it opens at its normal size every time
  useEffect(() => {
    if (!open) setFull(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => panel.current?.querySelector<HTMLElement>('.sheet__close')?.focus(), 30);
    return () => {
      window.clearTimeout(t);
      opener.current?.focus?.({ preventScroll: true });
    };
  }, [open]);

  // QA round 3 (S1): a sheet that stays open under another one (the line window) still closes with Esc once the one
  // on top is gone and its button with it: when focus has fallen back to the page, Esc closes the topmost sheet
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const a = document.activeElement;
      if (a && a !== document.body && a.isConnected) return;
      const wraps = layer ? [...layer.querySelectorAll('.sheet-wrap, [role=alertdialog]')].filter((w) => !w.closest('.is-covered')) : [];
      if (!panel.current || wraps[wraps.length - 1] !== panel.current.closest('.sheet-wrap')) return;
      requestClose();
    };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open, requestClose, layer]);

  const onKey = (e: React.KeyboardEvent) => {
    if (covered) return;
    if (e.key === 'Escape') {
      e.stopPropagation();
      requestClose();
      return;
    }
    if (e.key !== 'Tab' || !panel.current) return;
    const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  if (!layer) return null;
  // the layer is as wide as the app (or the phone frame): phones get a bottom sheet
  const phone = layer.clientWidth <= (keepCentre && center ? 600 : 900);
  const sizer = expandable && (center || modal) && !phone && (
    <button type="button" className="icon-btn sheet__size" aria-label={full ? 'Back to normal size' : 'Expand to full page'} title={full ? 'Back to normal size' : 'Expand to full page'} onClick={() => setFull((f) => !f)}>
      <Icon name={full ? 'collapse' : 'expand'} size={18} />
    </button>
  );
  const close = (
    <button type="button" className="icon-btn sheet__close" aria-label="Close" onClick={requestClose}>
      <Icon name="close" size={18} />
    </button>
  );
  const inner = (
    <>
      <header className="sheet__head">
        <div className="sheet__heading">
          {lead}
          <h2 id="sheet-title" className="sheet__title">
            {title}
          </h2>
          {sub && <p className="sheet__sub">{sub}</p>}
        </div>
        {actions && <div className="sheet__tools">{actions}</div>}
        {!modal &&
          (sizer ? (
            <div className="sheet__acts">
              {sizer}
              {close}
            </div>
          ) : (
            close
          ))}
      </header>
      {band}
      {nav}
      <div className="sheet__body">{children}</div>
      {footer && <footer className="sheet__foot">{footer}</footer>}
    </>
  );
  const from = phone ? { y: 48 } : modal ? { y: 18, scale: 0.98 } : center ? { y: 12, scale: 0.97 } : { x: 40 };
  return createPortal(
    <SheetCloseCtx.Provider value={requestClose}>
    <AnimatePresence>
      {open && (
        <div className={`sheet-wrap ${covered ? 'is-covered' : ''} ${modal ? 'is-modal' : ''} ${center ? 'sheet-wrap--center' : ''} ${center && keepCentre ? 'sheet-wrap--keep' : ''} ${full ? 'is-full' : ''}`} onKeyDown={onKey}>
          <motion.div
            className="sheet__scrim"
            aria-hidden="true"
            onClick={requestClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24 }}
          />
          <motion.div
            ref={panel}
            className={`sheet ${wide ? 'sheet--wide' : ''} ${modal ? 'sheet--modal' : ''} ${center ? 'sheet--center' : ''} ${full ? 'is-full' : ''} ${className}`}
            style={style}
            role="dialog"
            aria-modal="true"
            aria-labelledby="sheet-title"
            initial={reduce ? { opacity: 0 } : { opacity: 0, ...from }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, x: 0, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, ...from }}
            transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <span className="sheet__grab" aria-hidden="true" />
            {/* a modal keeps its buttons in the corner while it scrolls */}
            {modal &&
              (sizer ? (
                <div className="sheet__acts sheet__acts--corner">
                  {sizer}
                  {close}
                </div>
              ) : (
                close
              ))}
            {modal ? <div className="sheet__scroll">{inner}</div> : inner}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
    <ConfirmDialog
      open={open && asking}
      title="Discard your changes?"
      confirm="Discard"
      cancel="Keep editing"
      onCancel={() => setAsking(false)}
      onConfirm={() => {
        setAsking(false);
        shut();
      }}
    >
      <p>The changes you’ve made here aren’t saved. Discard them, or keep editing.</p>
    </ConfirmDialog>
    </SheetCloseCtx.Provider>,
    layer,
  );
}
