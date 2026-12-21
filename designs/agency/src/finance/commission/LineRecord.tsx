// Every commission line as one record (Finance, 1 Dec; Suman with Jovial, 2 Dec, replacing the Review tab): what the
// line is and where it stands at the top, then tabs for everything Finance used to open in other pages and PDFs: the
// application's GSP documents, the university's terms as used, the RP's agreement and notices, the application's
// details, the working and the log. Each record has its own link (#line/<ID>). Everything is read from the stores and
// the engine's result.
// Jovial, 15 Dec: in Nesil's layout (her line record): her header (the ID chip, side and state, the big title, the
// route, the actions on the right), her two top cards (Amount, Where it is) and her tabs, Overview first, carrying our
// content. `asPage` draws it as a page in place of the list; without it, it's the pop-up as before.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useKeepTop } from './parts';
import { useViewOnly } from '../../proto/viewOnly';
import { Sheet } from '../../components/Sheet';
import { MoreMenu, type MenuItem } from '../../components/MoreMenu';
import { Button } from '../../components/Button';
import { Icon, type IconName } from '../../components/Icon';
import { DocButtons, Paper } from '../../components/DocView';
import { RecordTabs } from '../../institution/records/parts';
import { MAIL_GROUPS, messagesOf, type BoxMail } from '../../data/mailbox';
import { useLinkedMails } from '../../mailbox/LinkedMail';
import { STATUS, courseOf, statusText, type Application } from '../../data/applications';
import { FeesFrame } from './AppFees';
import type { Student } from '../../data/students';
import { addDays, agreementOn, mpTermsOn, noticeStatus, rpPayWithin, startOf, type Result, type Tx } from './engine';
import { DateInput } from '../../components/DateInput';
import { Field } from '../../components/forms';
import { todayIso } from '../../institution/data/records';
import { mpVersions } from './MpTerms';
import { lineFees, termsApplied } from './applied';
import { FrameRowsCtx, StatusPill, reducedWords, shortWords } from './parts';
import { ctxRps, enterAudFromXero, markReviewed, mpName, rpName, uniName, unmarkReviewed, useComm } from './store';
import { lineHref } from './lineLink';
import { useLineStage } from '../../proto/lineStage';
import { kindOf, periodOf, typeOf, workingOf, txDateOf, invoiceDateOf, recoveryLeft } from './lines';
import { chargeText, spanText, termsVersionFor, termsVersions, versionsOf } from './words';
import { rowLabel } from './pricing';
import { ACTION_FROM, OWED_UNI, invoiceOnText, invoiceOnOf, FEE_BASIS_LABEL, countedText, MP_MODEL_LABEL, STATUS_PATH, SIDES, groupOf, bandsText, benefitText, dayText, money, pct, ratesText, shareText, type AgreementTerms, type CommState, type Enrolment, type RpInvoice, type UniTerms, LATE } from './model';
import './linepage.css';

// Nesil's record: Overview first (UI review, 8 Dec, C11: the university's and the RP's terms under one tab)
const TABS = [
  // Jovial, 18 Dec: Overview is the line (with Who pays whom and How it was worked out); Application holds the student,
  // the application and its commission details; no separate Line or How it was worked out tabs
  { key: 'overview', label: 'Overview' },
  // Jovial, 21 Dec (engineering walkthrough, R821): an RP or MP line's invoice has a tab of its own, with what came before
  { key: 'rpinv', label: 'RP invoice' },
  { key: 'docs', label: 'Documents' },
  { key: 'terms', label: 'Terms' },
  { key: 'app', label: 'Application' },
  { key: 'log', label: 'Log' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

const Row = ({ k, children }: { k: string; children: ReactNode }) => (
  <div className="clr-row">
    <dt>{k}</dt>
    <dd>{children}</dd>
  </div>
);
const at = (ms: number) => dayText(new Date(ms).toISOString().slice(0, 10));
const none = <span className="cmuted">—</span>;
function Card({ title, children, aside, wide }: { title: string; children: ReactNode; aside?: ReactNode; wide?: boolean }) {
  return (
    <section className={`card clr-card${wide ? ' clr-card--wide' : ''}`}>
      <div className="clr-card__head">
        <h3 className="clr-card__title">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}
/** The side a line is on, as Nesil's header says it. */
const sideWord = (t: Tx) => (t.side === 'uni' ? 'University line' : t.mp ? 'Master partner line' : 'RP line');

export function LineRecord({
  id,
  res,
  apps = [],
  students = [],
  who,
  say,
  onClose,
  onOpenApp,
  onPeekApp,
  onOpenLine,
  main,
  more,
  top,
  pane,
  rpInvoice,
  focus = '',
  asPage = false,
  onStageLine,
  setApps,
}: {
  id: string | null;
  res: Result;
  apps?: Application[];
  students?: Student[];
  who?: { name: string };
  say?: (m: string) => void;
  onClose: () => void;
  onOpenApp?: (app: string) => void;
  /** A line whose application is a commission record only: its record opens over the window. */
  onPeekApp?: (app: string) => void;
  /** Opens another line's record (its linked lines); without it they're shown, not links. */
  onOpenLine?: (id: string) => void;
  /** Jovial, 8 Dec: the line's few actions, as buttons (the same as its three dots, but Open), and the rest under More. */
  main: (t: Tx) => MenuItem[];
  more: (t: Tx) => MenuItem[];
  /** Jovial, 8 Dec: at the top right: its invoice and Add lines (beside Mark verified). */
  top?: (t: Tx) => MenuItem[];
  /** The picked action's form, drawn inside the record (Jovial, 8 Dec: no second window). */
  pane?: ReactNode;
  /** The RP's invoice for this line: look at it, accept it or send it back, here (Suman, 8 Dec). */
  rpInvoice?: { preview: (i: RpInvoice) => void; accept: (i: RpInvoice, due?: string) => void; sendBack: (i: RpInvoice) => void };
  /** Open on a part of the line ('invoice': the RP's invoice). */
  focus?: '' | 'invoice';
  /** Key details are open to edit in the pane (Jovial, 10 Dec), so the read-only card isn't shown too. */
  keysOpen?: boolean;
  /** Jovial, 15 Dec: a full page in place of the list (Nesil's layout), with "← Commission lines" calling onClose. */
  asPage?: boolean;
  /** Stage + Status (prototype): opens the line a move landed on (a clawback's recovery line). */
  onStageLine?: (id: string) => void;
  /** Jovial, 18 Dec: the Application tab's Commission details are edited in place (one Edit). */
  setApps?: (fn: (l: Application[]) => Application[]) => void;
}) {
  // Jovial, 17 Dec (V29): a role with View on Commission lines looks: no Mark verified, Approve or Send back
  const looking = useViewOnly();
  const s = useComm();
  const t = id ? res.byId.get(id) : undefined;
  const [tab, setTab] = useState<TabKey>('overview');
  const [copied, setCopied] = useState(false);
  // a new line opens on its first tab (the RP's invoice opens on Line, where it is)
  useEffect(() => {
    setTab('overview');
    setCopied(false);
    if (asPage && id) window.scrollTo?.({ top: 0 });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (focus === 'invoice') setTab(t?.side === 'rp' ? 'rpinv' : 'overview');
  }, [focus, id]); // eslint-disable-line react-hooks/exhaustive-deps
  const mails = useLinkedMails(t?.app ?? '');
  // Jovial, 17 Dec: the prototype's Stage + Status (beside Role) puts this line at any stage and status, by its records
  useLineStage(t, res, apps, students, who?.name ?? '', say, onStageLine ?? onOpenLine);
  useEffect(() => {
    if (pane) {
      setTab('overview');
      // Jovial, 18 Dec: no jump on Edit: scroll only when the frame is out of sight (opened from the list's three dots)
      requestAnimationFrame(() => {
        const fr = document.querySelector('.lw-pane')?.closest<HTMLElement>('.cfr');
        const top = fr?.getBoundingClientRect().top ?? 0;
        if (fr && (top < 0 || top > window.innerHeight - 120)) fr.scrollIntoView({ block: 'start' });
      });
    }
  }, [!!pane]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!t) return asPage ? null : <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const a = apps.find((x) => x.id === t.app);
  const en = s.enrolments.find((e) => e.app === t.app);
  const review = (s.reviews ?? []).find((r) => r.app === t.app);
  const docs = a ? gspDocsOf(a, apps, students.find((x) => x.id === a.studentId), mails, s) : [];
  const logs = s.logs.filter((l) => l.txs?.includes(t.id));
  const appLines = res.txs.filter((x) => x.app === t.app);
  const openApp = onOpenApp ?? onPeekApp;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(lineHref(t.id));
      setCopied(true);
      say?.(`Link to ${t.id} copied.`);
    } catch {
      say?.(`Copy this link: ${lineHref(t.id)}`);
    }
  };
  const verify = () => {
    if (!who) return;
    if (review) {
      unmarkReviewed(t.app, who.name, appLines.map((x) => x.id));
      say?.(`${t.app} is back to To review.`);
    } else {
      markReviewed(t.app, who.name, '', appLines.map((x) => x.id));
      say?.(`${t.app} marked verified: all ${appLines.length} of its lines.`);
    }
  };
  const rpInvs = t.side === 'rp' ? s.rpInvoices.filter((i) => i.txs.includes(t.id)) : [];
  const counts: Partial<Record<TabKey, number>> = { docs: docs.length, log: logs.length, rpinv: rpInvs.length };
  // the RP invoice tab is for RP and MP lines only
  const tabs = TABS.filter((x) => x.key !== 'rpinv' || t.side === 'rp');
  const editItem = [...(top?.(t) ?? []), ...main(t), ...more(t)].find((x) => x.id === 'edit');
  // UI review, 8 Dec (C9): one primary button per state, wherever it sits: Raise invoice (or Request invoice) when the
  // line is ready for it, Mark paid once it's invoiced (or approved); an RP invoice in review is approved in its own row
  const primary = (ACTION_FROM.raise as readonly string[]).includes(t.status) ? 'raise1' : (ACTION_FROM.request as readonly string[]).includes(t.status) ? 'request1' : [...ACTION_FROM.record, ...ACTION_FROM.pay].includes(t.status as never) ? 'pay1' : t.status === OWED_UNI ? 'refund1' : '';
  const kicker = (
    <p className="clr-head__kicker">
      <span className="clr-id">{t.id}</span>
      <span>{sideWord(t)}</span>
      {review ? (
        <span className="clr-verified">
          <Icon name="checkCircle" size={16} />
          {`Verified by ${review.by}, ${at(review.at)}`}
        </span>
      ) : (
        <span className="clr-review">To review</span>
      )}
    </p>
  );
  const rpOfApp = rpName(res.byApp.get(t.app)?.rp ?? t.rp);
  // our route words (SIDES), then the student and who it goes through
  const route = t.side === 'uni' ? `${SIDES.uni} · ${t.student}${rpOfApp ? ` · through ${rpOfApp}` : ''}` : `${SIDES.rp} · ${t.student} · ${t.rpName}${t.viaRpName ? ` via ${t.viaRpName}` : ''}`;
  const body = (
    <>
      <Hero t={t} />
      <div className={asPage ? 'clr-tabs' : 'lw-tabs clr-tabs'}>
        <RecordTabs id={`lw-${t.id}`} label={`${t.id}: sections`} tab={tab} setTab={setTab} tabs={tabs.map((x) => ({ key: x.key, label: x.label, n: counts[x.key] || undefined }))} />
      </div>
      <div className="lw-panel clr-panelwrap" role="tabpanel" id={`lw-${t.id}-panel`} aria-labelledby={`lw-${t.id}-${tab}`} tabIndex={0}>
        {tab === 'overview' && (
          <OverviewTab t={t} s={s} res={res} apps={apps} pane={pane} onEdit={looking ? undefined : editItem?.onPick} rpInvoice={rpInvoice} focus={focus} who={who} onOpenLine={onOpenLine} />
        )}
        {tab === 'rpinv' && t.side === 'rp' && <RpInvoiceTab t={t} s={s} invs={rpInvs} rpInvoice={rpInvoice} />}
        {tab === 'docs' && <DocsTab t={t} a={a} docs={docs} students={students} />}
        {tab === 'terms' && (
          <div className="lw-terms">
            <h3 className="lw-terms__h">University terms</h3>
            <UniTab t={t} s={s} res={res} a={a} en={en} />
            <h3 className="lw-terms__h">{t.mp ? 'Master partner terms' : 'RP terms'}</h3>
            <RpTab t={t} s={s} res={res} />
          </div>
        )}
        {tab === 'app' && <AppTab t={t} a={a} en={en} res={res} openApp={openApp} students={students} setApps={setApps} who={who} say={say} />}
        {tab === 'log' && <LogTab t={t} logs={logs} />}
      </div>
    </>
  );

  if (asPage) {
    // Nesil's header: Mark verified, then the line's own actions, the one for its state filled, the rest under More
    const tops = top?.(t) ?? [];
    const mains = main(t);
    const seen = new Set<string>();
    // Jovial, 17 Dec: no View invoice in the record; Edit goes under More, first
    const all = [...tops, ...mains].filter((x) => x.id !== 'view-inv' && (seen.has(x.id) ? false : (seen.add(x.id), true)));
    // as buttons: its invoice (raise or request) and Mark paid; Edit, Credit note, Add lines and the rest in More
    const asButton = (x: MenuItem) => x.id !== 'edit' && (x.id === primary || ['raise1', 'rp-inv', 'request1', 'pay1', 'refund1'].includes(x.id));
    const buttons = all.filter(asButton).sort((x, y) => Number(x.id === primary) - Number(y.id === primary));
    const rest = [...all.filter((x) => !asButton(x)), ...more(t)].filter((x) => x.id !== 'view-inv');
    // Jovial, 18 Dec: no Copy link and no Edit under More (Edit is on the line's frame, on Overview)
    const menu: MenuItem[] = rest.filter((x) => x.id !== 'edit');
    return (
      <div className="clr lw lw--page">
        <button type="button" className="clr-back" onClick={onClose}>
          <Icon name="arrowLeft" size={18} />
          Commission lines
        </button>
        <header className="clr-head">
          <div className="clr-head__titles">
            {kicker}
            <h1 className="page__title clr-head__title">{kindOf(t)}</h1>
            <p className="clr-head__sub">{route}</p>
          </div>
          {!pane && (
            <div className="clr-head__acts lw-top" role="group" aria-label={`${t.id}: actions`}>
              {who && !looking && (
                <Button variant="secondary" iconLeft={<Icon name={review ? 'refresh' : 'check'} size={18} />} onClick={verify} id="clr-verify">
                  {review ? 'Back to To review' : 'Mark verified'}
                </Button>
              )}
              {buttons.map((x) => (
                <Button key={x.id} variant={x.id === primary ? 'primary' : 'secondary'} iconLeft={x.icon ? <Icon name={x.icon} size={18} /> : undefined} onClick={x.onPick} title={x.note}>
                  {x.label}
                </Button>
              ))}
              <MoreMenu id={`clr-more-${t.id}`} label={`More for ${t.id}`} text="More" size="md" items={menu} />
            </div>
          )}
        </header>
        {body}
      </div>
    );
  }

  return (
    <Sheet
      open
      onClose={onClose}
      center
      expandable
      className={`iform crec lw ${pane ? 'is-editing' : ''}`}
      actions={
        <div className="lw-top" role="group" aria-label={`${t.id}: verify and invoice`}>
          {who && !looking && (
            <Button size="sm" variant="secondary" iconLeft={review ? undefined : <Icon name="check" size={16} />} onClick={verify}>
              {review ? 'Back to To review' : 'Mark verified'}
            </Button>
          )}
          {(top?.(t) ?? []).map((x) => (
            <Button key={x.id} size="sm" variant={x.id === primary ? 'primary' : 'secondary'} iconLeft={x.icon ? <Icon name={x.icon} size={16} /> : undefined} onClick={x.onPick}>
              {x.label}
            </Button>
          ))}
        </div>
      }
      title={`${t.id} · ${kindOf(t)}`}
      sub={`${sideWord(t)} · ${route}`}
      footer={
        pane ? undefined : <div className="lw-foot">
          <div className="lw-foot__left">
            <Button variant="secondary" iconLeft={<Icon name={copied ? 'check' : 'copy'} size={18} />} onClick={copy} aria-label={copied ? 'Link copied' : `Copy the link to ${t.id}`}>
              {copied ? 'Link copied' : 'Copy link'}
            </Button>
            {review && (
              <span className="lw-verified">
                <Icon name="check" size={14} /> Verified by {review.by}, {at(review.at)}
              </span>
            )}
          </div>
          <div className="lw-foot__acts">
            {more(t).filter((x) => x.id !== 'edit').length > 0 && <MoreMenu id={`crec-m-${t.id}`} label={`More actions for ${t.id}`} text="More" size="md" items={more(t).filter((x) => x.id !== 'edit')} />}
            {main(t).filter((x) => x.id !== 'edit').map((x) => (
              <Button key={x.id} variant={x.id === primary ? 'primary' : 'secondary'} iconLeft={x.icon ? <Icon name={x.icon} size={18} /> : undefined} onClick={x.onPick}>
                {x.label}
              </Button>
            ))}
          </div>
        </div>
      }
    >
      <div className="clr clr--sheet">{body}</div>
    </Sheet>
  );
}

/** Nesil's two top cards: the Amount (with GST, total and status) and Where it is (the line's path, our stages). */
function Hero({ t }: { t: Tx }) {
  // R757 (21 Dec): the path in status words (Nesil's), from the side's statuses
  const path = STATUS_PATH[t.side];
  const steps = path.map((x) => x.stop as string);
  const here = path.findIndex((x) => x.stop === t.status || x.also.includes(t.status));
  const off = here < 0;
  const note = off ? t.nopayWhy ?? t.statusWhy ?? (t.credited ? `Reversed by credit note ${t.credited ?? ''}`.trim() : `${t.status}: it counts toward nothing.`) : t.nopayWhy ?? t.heldWhy ?? t.withdrewWhy ?? t.refundWhy ?? '';
  return (
    <section className="card clr-hero" aria-label="The line at a glance">
      <div className="clr-hero__money">
        <span className="clr-k">Amount</span>
        <span className={`clr-hero__amt num${off ? ' is-void' : ''}`}>{money(t.amount, t.currency)}</span>
        {recoveryLeft(t) && <span className="clr-hero__gst num">{recoveryLeft(t)}</span>}
        {/* Jovial, 18 Dec: the hero keeps the amount and where the line is; GST and the total are on Overview */}
        {t.side === 'uni' && !!t.invoice && t.owedGross != null && t.owedGross > 0 && Math.abs(t.owedGross - (t.amount + (t.gst ?? 0))) > 0.005 && (
          <span className="clr-row__note">Still owed {money(t.owedGross, t.currency)}{t.gst ? ' including GST' : ''}</span>
        )}
        <span className="clr-hero__pill">
          <StatusPill s={t.status} />
          {t.forecast && <span className="lw-tag">Estimate</span>}
          {t.promo && <span className="lw-tag">{t.promo}</span>}
          {t.claimSoon && t.claimEnds && <span className="lw-tag lw-tag--warn">{`Invoice window ends ${dayText(t.claimEnds)}`}</span>}
          {t.side === 'uni' && t.claimLapsed && t.claimEnds && <span className="lw-tag lw-tag--warn">{`Invoice window ended ${dayText(t.claimEnds)}`}</span>}
        </span>
      </div>
      <div className="clr-hero__path">
        <span className="clr-k">Where it is</span>
        <ol className={`clr-path${off ? ' is-off' : ''}`} aria-label="Where the line is">
          {steps.map((label, i) => (
            <li key={label} className={i < here ? 'is-done' : i === here ? 'is-here' : ''} aria-current={i === here ? 'step' : undefined}>
              {i > 0 && <span className="clr-path__seg" aria-hidden="true" />}
              <span className="clr-path__stop">
                <span className="clr-path__dot" aria-hidden="true">
                  {i < here && <Icon name="check" size={12} strokeWidth={3} />}
                </span>
                {/* UI review, 8 Dec (C10): where the line is now reads as its status pill does */}
                <span className="clr-path__t">{i === here && t.status !== label ? t.status : label}</span>
              </span>
            </li>
          ))}
        </ol>
        {/* R491: a line settled by its credit note says so under its path */}
        {note && (
          <p className="clr-path__note">
            <Icon name="info" size={16} />
            {note}
          </p>
        )}
      </div>
    </section>
  );
}

/**
 * Overview (Jovial, 18 Dec): Who pays whom, then the line in one frame (its amount, GST, total, dates, course fee,
 * status and why) with one Edit that turns the frame into the line's form, then its invoice and payments, linked
 * lines, and How it was worked out at the end.
 */
function OverviewTab({ t, s, res, apps, pane, onEdit, rpInvoice, focus, who, onOpenLine }: { t: Tx; s: CommState; res: Result; apps: Application[]; pane?: ReactNode; onEdit?: () => void; rpInvoice?: { preview: (i: RpInvoice) => void; accept: (i: RpInvoice, due?: string) => void; sendBack: (i: RpInvoice) => void }; focus?: string; who?: { name: string }; onOpenLine?: (id: string) => void }) {
  const inv = t.invoice ? s.invoices.find((i) => i.number === t.invoice) : undefined;
  const txDate = txDateOf(t, s);
  const invDate = invoiceDateOf(t, s);
  const late = LATE.includes(t.status);
  const fee = useMemo(() => lineFees(res, s, apps).get(t.id), [res, s, apps, t.id]);
  const lastWhy = s.overrides.filter((o) => o.tx === t.id && o.reason).sort((a, b) => b.at - a.at)[0];
  // Jovial, 18 Dec: Edit and Cancel keep the frame's top where it was on screen (no jump)
  const frameRef = useKeepTop(!!pane);
  // Jovial, 18 Dec (edit in the same rows): the rows Edit doesn't change, shown the same way read and editing
  const fixedRows = (
    <>
      <Row k="Type">{typeOf(t)}</Row>
      <Row k="What it’s for">{t.what}</Row>
      {t.period != null && <Row k="Study period">{periodOf(t)}{t.year && t.term ? ` (period ${t.period} of the course)` : ''}</Row>}
      {t.notice && <Row k="Notice">{s.notices.find((n) => n.id === t.notice)?.name ?? t.notice}</Row>}
      <Row k="Terms applied">{termsApplied(t, s, res) || none}</Row>
      {t.side === 'rp' && <Row k="Sales region">{t.region || none}</Row>}
      {t.shortPaid && <Row k="Paid less">{shortWords(t).replace(/^Paid less: /, '')}</Row>}
      {t.reduced && <Row k="Reduced">{reducedWords(t).replace(/^Reduced /, '')}<span className="clr-row__note">{`Was ${money(t.reduced.full, t.currency)} at the full amount`}</span></Row>}
    </>
  );
  return (
    <div className="clr-over">
      <section className="card clr-card">
        <Flow t={t} res={res} onOpenLine={onOpenLine} />
      </section>
      <section ref={frameRef} className="card clr-card cfr" aria-labelledby={`clr-line-${t.id}`}>
        <div className="cfr__head">
          <h2 className="clr-card__title" id={`clr-line-${t.id}`}>
            The line
          </h2>
          {onEdit && !pane && (
            <Button size="sm" variant="secondary" iconLeft={<Icon name="edit" size={16} />} onClick={onEdit}>
              Edit
            </Button>
          )}
        </div>
        {pane ? (
          <div className="lw-pane clr-pane">
            <FrameRowsCtx.Provider value={<dl className="clr-rows cfr__fixed">{fixedRows}</dl>}>{pane}</FrameRowsCtx.Provider>
          </div>
        ) : (
          <dl className="clr-rows">
            <Row k="Amount">
              {money(t.amount, t.currency)}
              {t.base.amount !== t.amount && <span className="clr-row__note">{`Worked out ${money(t.base.amount, t.currency)}, changed by hand`}</span>}
            </Row>
            <Row k="GST amount">{t.gst ? money(t.gst, t.currency) : <span className="cmuted">None</span>}</Row>
            <Row k="Total incl. GST">{money(t.amount + (t.gst ?? 0), t.currency)}</Row>
            <Row k="Line date">{t.txDateSet ? <>{dayText(t.txDateSet)}<span className="clr-row__note">Set by Finance</span></> : txDate ? <>{dayText(txDate)}{t.estimated ? <span className="clr-row__note">Estimated</span> : null}</> : <span className="cmuted">Not filled in yet</span>}</Row>
            {invDate && <Row k={t.side === 'uni' ? 'Invoice date' : 'RP’s invoice date'}>{dayText(invDate)}</Row>}
            <Row k="Course fee">{t.feeSet != null ? <>{money(t.feeSet, t.currency)}<span className="clr-row__note">Set by Finance</span></> : fee != null ? money(fee, t.currency) : <span className="cmuted">None (a fixed amount)</span>}</Row>
            <Row k="Due date">
              {t.reverses || inv?.credit || t.credited ? none : t.side === 'uni' && !t.invoice ? <><span className="cmuted">Once invoiced</span>{t.claimEnds ? <span className="clr-row__note">{`Invoice by ${dayText(t.claimEnds)}`}</span> : null}</> : t.due ? <span className={late ? 'clr-late' : undefined}>{dayText(t.due)}</span> : <span className="cmuted">Not filled in yet</span>}
            </Row>
            <Row k="Status">
              <StatusPill s={t.status} />
              {(t.statusWhy || t.heldWhy) && <span className="clr-row__note">{t.statusWhy || t.heldWhy}</span>}
            </Row>
            {lastWhy && <Row k="Reason">{lastWhy.reason}<span className="clr-row__note">{`${lastWhy.by}, ${at(lastWhy.at)}`}</span></Row>}
            {fixedRows}
          </dl>
        )}
      </section>
      <div className="clr-grid">
        <LineTab t={t} s={s} res={res} rpInvoice={rpInvoice} focus={focus} who={who} onOpenLine={onOpenLine} />
      </div>
      <WorkingTab t={t} s={s} res={res} apps={apps} />
    </div>
  );
}

/**
 * Who pays whom (Nesil): University → GSP, which keeps its share → the RP, with the amounts of our own linked lines:
 * the university line and the RP line that follows it, and the master partner's line when there is one.
 */
function Flow({ t, res, onOpenLine }: { t: Tx; res: Result; onOpenLine?: (id: string) => void }) {
  const u = t.side === 'uni' ? t : t.matches ? res.byId.get(t.matches) : undefined;
  const outs = u ? res.txs.filter((x) => x.side === 'rp' && x.matches === u.id && !x.adjusts && !x.reverses) : [];
  const rpL = t.side === 'rp' && !t.mp ? t : outs.find((x) => !x.mp);
  const mpL = t.side === 'rp' && t.mp ? t : outs.find((x) => !!x.mp);
  const rpWho = rpL?.rpName ?? mpL?.viaRpName ?? rpName(res.byApp.get(t.app)?.rp ?? t.rp);
  const leg = (x: Tx | undefined, mine: string, other: string, empty: string, on: boolean) => (
    <span className={`clr-leg${on ? ' is-on' : ''}`}>
      <span className="clr-leg__amt num">
        {x && onOpenLine && x !== t ? (
          <button type="button" className="clr-leg__link" onClick={() => onOpenLine(x.id)} title={`Open ${x.id}`}>
            {money(x.amount, x.currency)}
          </button>
        ) : x ? (
          money(x.amount, x.currency)
        ) : (
          empty
        )}
      </span>
      <span className="clr-leg__line" aria-hidden="true" />
      <span className="clr-leg__s">{x === t ? 'This line' : x ? other : mine}</span>
    </span>
  );
  const node = (kind: 'uni' | 'gsp' | 'rp' | 'mp', icon: IconName, k: string, name: string, on: boolean) => (
    <span className={`clr-node clr-node--${kind}${on ? ' is-on' : ''}`}>
      <span className="clr-node__icon" aria-hidden="true">
        <Icon name={icon} size={18} />
      </span>
      <span className="clr-node__k">{k}</span>
      <span className="clr-node__t">{name}</span>
    </span>
  );
  return (
    <div className="clr-flow" aria-label="Who pays whom">
      <h2 className="clr-card__title">Who pays whom</h2>
      <div className="clr-flow__row">
        {node('uni', 'building', 'University', t.uniName, t.side === 'uni')}
        {leg(u, 'The university line', 'The university line', 'Not worked out yet', t.side === 'uni')}
        {node('gsp', 'globe', 'GSP', 'Keeps its share', true)}
        <span className="clr-flow__outs">
          {mpL && (
            <span className="clr-flow__out">
              {leg(mpL, 'The master partner’s share', 'The master partner’s share', '', mpL === t)}
              {node('mp', 'partner', 'Master partner', mpName(mpL.mp!), mpL === t)}
            </span>
          )}
          <span className="clr-flow__out">
            {leg(rpL, 'The RP’s share', 'The RP’s share', mpL ? `Paid through ${mpName(mpL.mp!)}` : rpWho ? 'Not worked out yet' : 'No RP', rpL === t)}
            {node('rp', 'partner', 'RP', rpWho || 'None', rpL === t)}
          </span>
        </span>
      </div>
    </div>
  );
}

/**
 * Jovial, 21 Dec (engineering walkthrough, R821, R823): the RP invoice tab. The invoice the RP sent for this line now,
 * with Approve (which asks for the payment due date: approval date + Pay within, editable) and Send back; then every
 * earlier upload, newest first, with why it went back and when, so what was sent before stays in view.
 */
function RpInvoiceTab({ t, s, invs, rpInvoice }: { t: Tx; s: CommState; invs: RpInvoice[]; rpInvoice?: { preview: (i: RpInvoice) => void; accept: (i: RpInvoice, due?: string) => void; sendBack: (i: RpInvoice) => void } }) {
  const looking = useViewOnly();
  const [approving, setApproving] = useState(false);
  const [due, setDue] = useState('');
  const [tried, setTried] = useState(false);
  const days = rpPayWithin(s, t);
  useEffect(() => {
    setApproving(false);
    setTried(false);
  }, [t.id]);
  const sorted = [...invs].sort((a, b) => b.at - a.at);
  const now = sorted[0];
  const earlier = sorted.slice(1);
  const start = () => {
    setDue(addDays(todayIso(), days));
    setTried(false);
    setApproving(true);
  };
  const dueErr = !due ? 'Choose the payment due date.' : due < todayIso() ? 'It can’t be before today.' : null;
  const confirm = () => {
    setTried(true);
    if (dueErr || !now || !rpInvoice) return;
    setApproving(false);
    rpInvoice.accept(now, due);
  };
  const sent = (i: RpInvoice) => `Sent ${at(i.at)} by ${i.by}`;
  return (
    <>
      <Card title="RP invoice">
        <dl className="clr-rows">
          {t.requested && <Row k="Requested">{dayText(t.requested)}</Row>}
          {!now && <Row k="Invoice">{t.requested ? 'Not sent yet' : 'Not requested yet'}</Row>}
          {now && (
            <div className="clr-row lw-rpinv" id={`lw-rpinv-${t.id}`}>
              <dt>Invoice</dt>
              <dd>
                <span className="lw-rpinv__name">
                  <span className="iw-strong">{now.file.name}</span>
                  <span className="lw-quiet"> · {now.state} · {sent(now)}</span>
                </span>
                {now.state === 'Approved' && now.decided && <span className="lw-quiet">{`Approved ${at(now.decided.at)} by ${now.decided.by}${now.due ? `, to pay by ${dayText(now.due)}` : ''}`}</span>}
                {now.state === 'Sent back' && now.decided && <span className="lw-quiet">{`Sent back ${at(now.decided.at)} by ${now.decided.by}: ${now.reason ?? ''}`}</span>}
                {rpInvoice && approving && now.state === 'To check' && (
                  <span className="lw-rpinv__confirm" role="group" aria-label="Approve the RP’s invoice?">
                    <span>{`Approve ${now.file.name}? Its ${now.txs.length === 1 ? 'line becomes' : `${now.txs.length} lines become`} Approved, to pay by the date below, and the RP is told.`}</span>
                    <Field id={`lw-rpdue-${t.id}`} label="Payment due date" required error={tried ? dueErr : null} hint={`Today plus the agreement’s ${days} days to pay.`}>
                      <DateInput id={`lw-rpdue-${t.id}`} value={due} invalid={tried && !!dueErr} onChange={({ target: { value } }) => setDue(value)} />
                    </Field>
                    <span className="lw-rpinv__acts">
                      <Button size="sm" variant="secondary" onClick={() => setApproving(false)}>
                        Cancel
                      </Button>
                      <Button size="sm" onClick={confirm}>
                        Confirm approve
                      </Button>
                    </span>
                  </span>
                )}
                {rpInvoice && (
                  <span className="lw-rpinv__acts">
                    {now.state === 'To check' && !approving && !looking && (
                      <>
                        <Button size="sm" onClick={start}>
                          Approve
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => rpInvoice.sendBack(now)}>
                          Send back
                        </Button>
                      </>
                    )}
                    <Button size="sm" variant="secondary" iconLeft={<Icon name="eye" size={16} />} onClick={() => rpInvoice.preview(now)}>
                      Preview
                    </Button>
                  </span>
                )}
              </dd>
            </div>
          )}
        </dl>
      </Card>
      <Card title="Earlier uploads">
        {earlier.length ? (
          <dl className="clr-rows lw-rpinv-hist">
            {earlier.map((i) => (
              <div key={i.id} className="clr-row lw-rpinv">
                <dt>{at(i.at)}</dt>
                <dd>
                  <span className="lw-rpinv__name">
                    <span className="iw-strong">{i.file.name}</span>
                    <span className="lw-quiet"> · {i.state} · {sent(i)}</span>
                  </span>
                  {i.decided && <span className="lw-quiet">{`${i.state} ${at(i.decided.at)} by ${i.decided.by}${i.reason ? `: ${i.reason}` : ''}`}</span>}
                  {rpInvoice && (
                    <span className="lw-rpinv__acts">
                      <Button size="sm" variant="secondary" iconLeft={<Icon name="eye" size={16} />} onClick={() => rpInvoice.preview(i)}>
                        Preview
                      </Button>
                    </span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="cmuted">None: this is the only invoice sent for this line.</p>
        )}
      </Card>
    </>
  );
}

function LineTab({ t, s, res, who, onOpenLine }: { t: Tx; s: CommState; res: Result; rpInvoice?: { preview: (i: RpInvoice) => void; accept: (i: RpInvoice, due?: string) => void; sendBack: (i: RpInvoice) => void }; focus?: string; who?: { name: string }; onOpenLine?: (id: string) => void }) {
  const rpInv = t.side === 'rp' ? s.rpInvoices.filter((i) => i.txs.includes(t.id)).slice(-1)[0] : undefined;
  const inv = t.invoice ? s.invoices.find((i) => i.number === t.invoice) : undefined;
  const matched = t.matches ? res.byId.get(t.matches) : undefined;
  const follows = res.txs.filter((x) => x.matches === t.id);
  const adjs = res.txs.filter((x) => x.adjusts === t.id || x.reverses === t.id || x.claws === t.id);
  // Change amount and Credit note post their difference as its own line (in Linked lines), not as a change by hand
  const overrides = s.overrides.filter((o) => o.tx === t.id && o.via !== 'Change amount' && o.via !== 'Credit note' && !/^(Change amount|Credit note):/.test(o.reason)).sort((a, b) => b.at - a.at);
  const docOf = (x: Tx) => (x.invoice ? s.invoices.find((i) => i.number === x.invoice) : undefined);
  const receipts = s.receipts.filter((r) => r.txs.includes(t.id));
  const rpPays = s.rpPayments.filter((p) => p.txs.includes(t.id));
  const related = [...(matched ? [matched] : []), ...follows, ...adjs];
  return (
    <>
      <Card title={t.side === 'uni' ? 'Invoice and payment' : 'RP invoice and payment'}>
        <dl className="clr-rows">
          {/* UI review, 8 Dec (C12): numbers as chips that never wrap; an RP line shows its bill and the RP's invoice once */}
          {/* Jovial, 10 Dec: an RP line's invoice is the RP's file, shown once below as RP's invoice */}
          {(t.side === 'uni' || (t.invoice && !rpInv)) && <Row k={inv?.credit ? 'Credit note' : 'Invoice'}>{t.invoice ? <><span className="clr-id" title={t.invoice}>{t.invoice}</span>{inv ? ` · ${dayText(inv.date)}, ${inv.by}` : ''}</> : 'Not invoiced yet'}</Row>}
          {t.refunded && <Row k="Refunded">{dayText(t.refunded.date)}{t.refunded.ref ? ` · Ref ${t.refunded.ref}` : ''}, {t.refunded.by}</Row>}
          {t.bill && <Row k="Bill"><span className="clr-id">{t.bill}</span></Row>}
          {t.requested && <Row k="RP invoice requested">{dayText(t.requested)}</Row>}
          {/* Jovial, 21 Dec (R821): the RP's invoice and its actions live in the RP invoice tab; here, where it stands */}
          {rpInv && <Row k="RP’s invoice">{rpInv.file.name}<span className="lw-quiet"> · {rpInv.state} · sent {at(rpInv.at)}{rpInv.due ? ` · to pay by ${dayText(rpInv.due)}` : ''}</span></Row>}
          {!!t.received && <Row k="Received so far">{t.gst && t.receivedGross ? <>{money(t.receivedGross, t.currency)}<span className="lw-quiet"> including GST · {money(t.received, t.currency)} before GST</span></> : money(t.received, t.currency)}</Row>}
          {t.side === 'uni' && !!t.invoice && t.owedGross != null && groupOf(t.side, t.status) === 'progress' && <Row k="Still owed">{money(t.owedGross, t.currency)}{t.gst ? <span className="lw-quiet"> including GST</span> : null}</Row>}
          {!!t.writtenOff && <Row k="Written off">{money(t.writtenOff, t.currency)}</Row>}
          {receipts.map((r) => (
            <Row key={r.id} k={`Paid ${dayText(r.date)}`}>{money(r.gross?.[t.id] ?? r.paid?.[t.id] ?? r.amount ?? t.amount + (t.gst ?? 0), t.currency)}{r.gross?.[t.id] != null ? ' including GST' : ''} from {uniName(r.uni)}{r.bank ? `, into ${r.bank}` : ''}</Row>
          ))}
          {rpPays.map((p, i) => (
            <Row key={i} k={`Paid to RP ${dayText(p.date)}`}>{rpName(p.rp)}, {p.by}</Row>
          ))}
          {!receipts.length && !rpPays.length && !t.received && <Row k="Payments">None yet</Row>}
          {/* Jovial, 8 Dec: the AUD amount as Xero has it, entered here in the record (R494: locked once entered) */}
          {who && <AudRow t={t} who={who} />}
        </dl>
      </Card>
      {related.length > 0 && (
        <Card title="Linked lines">
          {/* Nesil's linked lines: each one a row with its ID chip, what it is, its amount and status */}
          <ul className="clr-links">
            {related.map((x) => {
              const what = x === matched ? `University line it follows${t.followsWhy ? ` (${t.followsWhy})` : ''}` : x.matches === t.id ? `${x.mp ? 'Master partner' : 'RP'} line · ${x.rpName}` : x.adjusts === t.id && docOf(x)?.credit ? `Credit note ${x.invoice}` : x.adjusts === t.id && x.invoice ? `Difference on ${x.invoice}` : x.type;
              const inner = (
                <>
                  <span className="clr-id">{x.id}</span>
                  <span className="clr-link__t" title={what}>{what}</span>
                  <span className="num clr-link__amt">{money(x.amount, x.currency)}</span>
                  <StatusPill s={x.status} />
                </>
              );
              return (
                <li key={x.id}>
                  {onOpenLine ? (
                    <button type="button" className="clr-link" onClick={() => onOpenLine(x.id)}>
                      {inner}
                    </button>
                  ) : (
                    <span className="clr-link">{inner}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      {overrides.length > 0 && (
        <Card title="Changed by hand">
          <ul className="clr-list">
            {overrides.map((o) => (
              <li key={o.id}>
                <span>
                  {o.amount != null ? money(o.amount, t.currency) : ''}
                  {o.due ? ` due ${dayText(o.due)}` : ''}
                  {o.hold ? ' held' : ''} <span className="lw-quiet">{o.reason}</span>
                </span>
                <span className="lw-quiet">{o.by}, {at(o.at)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

/** Where a document GSP uploaded came from (Jovial, 3 Dec): the groups of the line window's Documents, in this order. */
const DOC_SOURCES = ['Application', 'Chat', 'Mail', 'Student record', 'Deferred from', 'Finance'] as const;
type DocSource = (typeof DOC_SOURCES)[number];
type GspDoc = { name: string; file: string; by: string; at: number; source: DocSource; where?: string };

/**
 * Every document GSP uploaded that relates to the line's application (Jovial, 3 Dec, 16:23), grouped by where it came
 * from: the application's own GSP files; files GSP sent in its chat; files GSP sent in mail linked to it (GSP's
 * inboxes); the student's documents GSP uploaded on the student record; the deferred original's GSP documents (along
 * the chain); and Finance's own uploads on its lines (a withdrawal's proof). All read from the records, none written here.
 */
export function gspDocsOf(a: Application, apps: Application[], st: Student | undefined, mails: BoxMail[], s: Pick<CommState, 'withdrawals'>): GspDoc[] {
  const out: GspDoc[] = [];
  const gspMail = (email: string) => MAIL_GROUPS.some((g) => g.email === email) || MAIL_GROUPS.some((g) => email.endsWith(g.email.slice(g.email.indexOf('@'))));
  const own = (x: Application, source: DocSource, where?: string) => {
    x.files.filter((f) => f.from === 'gsp' && f.via !== 'chat').forEach((f) => out.push({ name: f.name, file: f.file, by: 'GSP', at: f.at, source, where }));
    x.chat.filter((m) => m.from === 'gsp' && m.files?.length).forEach((m) => m.files!.forEach((file) => out.push({ name: file, file, by: m.name, at: m.at, source: source === 'Application' ? 'Chat' : source, where })));
  };
  own(a, 'Application');
  mails.forEach((m) => messagesOf(m).filter((x) => gspMail(x.from.email)).forEach((x) => (x.files ?? []).forEach((f) => out.push({ name: f.name, file: f.file, by: x.from.name, at: x.at, source: 'Mail', where: m.subject }))));
  Object.values(st?.docs ?? {}).forEach((d) => d && d.from === 'gsp' && out.push({ name: d.name, file: d.file, by: 'GSP', at: d.at ?? 0, source: 'Student record' }));
  // a deferral copy: the original's GSP documents, and its original's, along the chain
  const seen = new Set([a.id]);
  for (let id = a.deferredFrom; id && !seen.has(id); ) {
    seen.add(id);
    const o = apps.find((x) => x.id === id);
    if (!o) break;
    own(o, 'Deferred from', o.id);
    id = o.deferredFrom;
  }
  (s.withdrawals ?? []).filter((w) => w.app === a.id && w.file).forEach((w) => out.push({ name: `Withdrawal proof (${dayText(w.date)})`, file: w.file!.name, by: w.by, at: w.at, source: 'Finance' }));
  return out.sort((x, y) => DOC_SOURCES.indexOf(x.source) - DOC_SOURCES.indexOf(y.source) || y.at - x.at);
}

/** The documents GSP uploaded for the line's application, grouped by where they came from, one shown large. */
function DocsTab({ t, a, docs, students }: { t: Tx; a?: Application; docs: GspDoc[]; students: Student[] }) {
  const [pick, setPick] = useState(0);
  const st = a ? students.find((x) => x.id === a.studentId) : undefined;
  if (!a) return <Empty icon="doc" title="No application in the portal" text={`${t.app} was entered as a commission record only, so there are no documents to show.`} />;
  if (!docs.length) return <Empty icon="doc" title="No GSP documents yet" text={`GSP hasn’t uploaded a document for ${t.app} yet. The offer, the confirmation letter and others appear here once uploaded, from the application, its chat and mail, the student record and Finance.`} />;
  const cur = docs[Math.min(pick, docs.length - 1)];
  const groups = DOC_SOURCES.filter((g) => docs.some((d) => d.source === g));
  return (
    <div className="lw-docs clr-docs">
      <div className="card clr-card clr-docs__list" role="listbox" aria-label="GSP documents">
        {groups.map((g) => (
          <div key={g} role="group" aria-label={g} className="clr-docs__group">
            <h2 className="clr-k">{g === 'Finance' ? 'Finance’s uploads' : g === 'Deferred from' ? 'The deferred original' : g}</h2>
            {docs.map((f, i) =>
              f.source !== g ? null : (
                <button key={`${f.file}-${i}`} type="button" role="option" aria-selected={i === pick} className="clr-doc" onClick={() => setPick(i)}>
                  <span className="clr-doc__icon" aria-hidden="true">
                    <Icon name="file" size={18} />
                  </span>
                  <span className="clr-doc__t">
                    <span className="clr-doc__name">{f.name}</span>
                    <span className="clr-doc__meta">{[f.by, f.at ? at(f.at) : '', f.where].filter(Boolean).join(' · ')}</span>
                  </span>
                </button>
              ),
            )}
          </div>
        ))}
      </div>
      <figure className="card clr-card clr-docs__view" aria-label={`Preview: ${cur.name}`}>
        <div className="clr-docs__bar">
          <span className="clr-card__title">{cur.name}</span>
          <DocButtons d={{ name: cur.name, file: cur.file }} s={st} />
        </div>
        <Paper d={{ name: cur.name, file: cur.file }} s={st} />
      </figure>
    </div>
  );
}

/** The university's terms as this line used them: the version in force for the student, then its rules. */
function UniTab({ t, s, res, a, en }: { t: Tx; s: CommState; res: Result; a?: Application; en?: Enrolment }) {
  const appRes = res.byApp.get(t.app);
  const uni = appRes?.uni ?? t.uni;
  const rec = s.terms.find((x) => x.uni === uni) as UniTerms | undefined;
  if (!rec) return <Empty icon="building" title="No terms for this university" text={`${uniName(uni)} has no commission terms yet. Finance adds them in Setup › University terms.`} />;
  const day = startOf({ fees: a?.fees ?? en?.fees, intake: appRes?.intake ?? t.intake, enrolled: appRes?.enrolled ?? '' });
  // one version model (words.ts): the version the engine used, the one Finance put the application on if it did
  const pick = [...(s.termsPicks ?? [])].reverse().find((p) => p.app === t.app && p.uni === uni);
  const all = termsVersions(rec);
  const v = termsVersionFor(rec, day, pick ?? undefined);
  const T = v.body;
  const cur = T.currency ?? t.currency;
  const sum = appRes?.summary;
  return (
    <div className="clr-grid">
      <Card title="As used for this student" aside={<span className={`lw-tag${pick ? ' lw-tag--on' : ''}`}>Version {v.n} of {all.length}</span>}>
        <p className="clr-lead">
          {/* QA r3 (B3): the version for the student's intake, never "in force now" for one that starts later */}
          {pick ? `Finance put this application on version ${v.n} (${spanText(v)}): ${pick.reason}.` : `The version for intakes ${spanText(v).replace(/^From/, 'from').replace(/^the start/, 'from the start')}. This student starts on ${dayText(day)}.`}
        </p>
        <dl className="clr-rows">
          {sum?.uniRate && <Row k="Rate">{sum.uniRate}{sum.uniRateWhy ? <span className="lw-quiet"> · {sum.uniRateWhy}</span> : null}</Row>}
          {t.feeSet != null && <Row k="Course fee">{money(t.feeSet, t.currency)}<span className="lw-quiet"> · set by Finance</span></Row>}
          {sum?.fee != null && <Row k="Fee a year">{money(sum.fee, sum.currency)}{sum.scholarship ? <span className="lw-quiet"> · scholarship {money(sum.scholarship, sum.currency)}</span> : null}</Row>}
          {/* Jovial, 17 Dec (U42, R606): no Earned on: Invoice on dates the line and makes it Ready to invoice */}
          {sum?.trigger && <Row k="Invoice on">{invoiceOnText(T)}</Row>}
          {sum?.payUnit && <Row k="Paid per">{sum.payUnit}{sum.periods ? <span className="lw-quiet"> · {sum.periods} study periods</span> : null}</Row>}
          {sum?.chargeable && <Row k="Chargeable for">{sum.chargeable}</Row>}
        </dl>
      </Card>
      <Card title="How and when it pays">
        <dl className="clr-rows">
          <Row k="Rates by level">{ratesText(T, cur) || none}</Row>
          {T.rateRows.length > 0 && <Row k="Exceptions"><span className="cpre">{T.rateRows.map((r, i) => rowLabel({ ...r, src: 'row', idx: i + 1 }, cur)).join('\n')}</span></Row>}
          <Row k="Fee basis">{FEE_BASIS_LABEL[T.feeBasis] ?? T.feeBasis}</Row>
          <Row k="Commission frequency">{T.payUnit}</Row>
          <Row k="Chargeable for">{chargeText(T.charge, cur)}</Row>
          <Row k="Pays within">{T.payDays} days</Row>
          {T.claimMonths != null && <Row k="Invoice window">{T.claimMonths} months after the study period</Row>}
          {T.gst != null && <Row k="GST">{pct(T.gst)}</Row>}
          <Row k="Invoice on">{invoiceOnText(T)}<span className="lw-quiet"> · the line’s date; Ready to invoice from it{invoiceOnOf(T).weeks ? ' plus the weeks' : ''}</span></Row>
          {T.cap != null && <Row k="Cap per student">{money(T.cap, cur)}<span className="lw-quiet"> · the whole commission over the course</span></Row>}
        </dl>
      </Card>
      {(T.bands.length > 0 || T.promos.length > 0 || T.addl.length > 0 || T.bonus.length > 0) && (
        <Card title="Tiers, promotions and extras">
          <dl className="clr-rows">
            {T.bands.length > 0 && <Row k="Tier bands">{bandsText(T.bands, '%', cur)}<span className="lw-quiet"> · counted per {countedText(T.countedPer).toLowerCase()}{T.tierRetro ? ', retrospective' : ''}</span></Row>}
            {T.promos.map((p) => (
              <Row key={p.id} k={p.name}>{p.pct != null ? pct(p.pct) : p.amt != null ? money(p.amt, cur) : ''}<span className="lw-quiet"> · {p.combine.toLowerCase()}{p.cond.from || p.cond.to ? `, ${p.cond.from ? dayText(p.cond.from) : '…'} to ${p.cond.to ? dayText(p.cond.to) : '…'}` : ''}</span></Row>
            ))}
            {T.addl.map((x) => (
              <Row key={x.id} k={x.desc}>{x.kind === '%' ? pct(x.value) : money(x.value, cur)}<span className="lw-quiet"> · {x.when.toLowerCase()}</span></Row>
            ))}
            {T.bonus.map((b) => (
              <Row key={b.id} k={b.name}>{b.kind === '%' ? pct(b.value) : money(b.value, cur)}<span className="lw-quiet"> · {b.per.toLowerCase()}{b.threshold ? ` ${b.threshold}` : ''}</span></Row>
            ))}
          </dl>
        </Card>
      )}
      {T.notes && (
        <Card title="Notes">
          <p className="clr-lead">{T.notes}</p>
        </Card>
      )}
    </div>
  );
}

/**
 * The RP's terms as this line used them (QA r3, #13): the agreement and its version on the intake start (the day the
 * engine goes by), since when the RP was on it, its master partner's terms on that day, and only the notices that
 * cover this enrolment (the engine's own noticeCovers), not every notice the RP has.
 */
function RpTab({ t, s, res }: { t: Tx; s: CommState; res: Result }) {
  const appRes = res.byApp.get(t.app);
  const rp = t.side === 'rp' ? t.viaRp ?? t.rp : appRes?.rp ?? t.rp;
  const used = appRes?.rpUsed;
  const day = used?.day ?? appRes?.enrolled ?? todayIso();
  const rec = s.records.find((r) => r.rp === rp);
  const ag = used ? s.agreements.find((a) => a.id === used.agreement) : agreementOn(s, rp, day);
  const agVs = ag ? versionsOf<AgreementTerms>(agTermsOf(ag), ag.earlier) : [];
  const agV = agVs.find((v) => (!v.from || v.from <= day) && (!v.until || day < v.until)) ?? agVs[agVs.length - 1];
  const A = agV?.body;
  const mpId = t.mp ?? ctxRps().find((r) => r.id === rp)?.mp;
  const mpOn = mpId ? mpTermsOn(s, { mp: mpId }, day) : undefined;
  const mpVs = mpOn ? mpVersions(mpOn.rec) : [];
  const mpV = mpVs.find((v) => (!v.from || v.from <= day) && (!v.until || day < v.until));
  const today = todayIso();
  const ids = new Set([...(used?.notices ?? []), ...(used?.mpNotices ?? []), ...(t.notice ? [t.notice] : [])]);
  const notices = s.notices
    .filter((n) => ids.has(n.id))
    .map((n) => ({ n, st: noticeStatus(n, today), mp: !!used?.mpNotices.includes(n.id) }))
    .sort((x, y) => Number(y.n.id === t.notice) - Number(x.n.id === t.notice) || x.n.starts.localeCompare(y.n.starts));
  const verTag = (v: { n: number } | undefined, total: number) => (v && total > 1 ? <span className="lw-tag">{`Version ${v.n} of ${total}`}</span> : undefined);
  return (
    <div className="clr-grid">
      {mpOn && (
        <Card title={`Master partner terms · ${mpName(mpOn.mp)}`} aside={verTag(mpV, mpVs.length)}>
          <dl className="clr-rows">
            <Row k="How GSP pays">{MP_MODEL_LABEL[mpOn.T.model]}</Row>
            <Row k="Share">{pct(mpOn.T.share)} of what GSP earns{mpOn.T.fromRp ? ', taken from the RP’s share' : ''}</Row>
            {mpV && <Row k="This version">{spanText(mpV)}</Row>}
          </dl>
        </Card>
      )}
      <Card title={`Agreement · ${rpName(rp)}`} aside={ag ? <span className="lw-tag">{ag.name}</span> : undefined}>
        {A && ag ? (
          <>
            <p className="clr-lead">{`The agreement ${rpName(rp)} was on when this student started, ${dayText(day)}${agV && agVs.length > 1 ? `: version ${agV.n} of ${agVs.length}, ${spanText(agV).replace(/^From/, 'from')}` : ''}.`}</p>
            <dl className="clr-rows">
              <Row k="Share">{rec?.ownFlat != null ? `${pct(rec.ownFlat)}, the RP’s own flat share` : shareText(A)}</Row>
              {A.shareType !== 'Flat' && <Row k="Bands counted per">{A.countedPer}{A.retro ? `, retrospective${A.retroTop ? ' at the top band' : ''}` : ''}</Row>}
              {rec?.annuityPct != null && <Row k="After year 1">{pct(rec.annuityPct)}</Row>}
              <Row k="Pays within">{A.payDays} days</Row>
              {used?.agreementFrom && <Row k="On this agreement since">{dayText(used.agreementFrom)}</Row>}
            </dl>
          </>
        ) : (
          <p className="clr-lead cmuted">{mpOn?.T.model === 'All through the MP' ? `Commission is paid through ${mpName(mpOn.mp)}: ${rpName(rp)} gets no lines from GSP.` : `No agreement on file for ${rpName(rp)} on ${dayText(day)}.`}</p>
        )}
      </Card>
      <Card title="Notices that cover this student">
        {notices.length ? (
          <ul className="lw-notices">
            {notices.map(({ n, st, mp }) => (
              <li key={n.id} className={n.id === t.notice ? 'is-used' : ''}>
                <div className="lw-notice__head">
                  <span className="iw-strong">{n.name}</span>
                  <span className="lw-notice__tags">
                    {n.id === t.notice && <span className="lw-tag lw-tag--on">Used on this line</span>}
                    {mp && <span className="lw-tag">Master partner’s</span>}
                    <span className="lw-tag">{st}</span>
                  </span>
                </div>
                <p className="lw-quiet">
                  {benefitText(n, uniName)} · {dayText(n.starts)} to {dayText(n.ends)}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="clr-lead cmuted">No notice covers this student: none of the RP’s notices matches this enrolment’s dates, destination, university and level.</p>
        )}
      </Card>
    </div>
  );
}
/** An agreement's terms as one version (no id, name, status or stamps). */
const agTermsOf = (a: { id: string; name: string; status: unknown; created: unknown; updated: unknown; earlier: unknown } & AgreementTerms): AgreementTerms => {
  const { id: _i, name: _n, status: _s, created: _c, updated: _u, earlier: _e, ...body } = a;
  return body;
};

/** Jovial, 10 Dec: the application's Key details, on the line's first tab (Edit changes them with the line). */
function KeyDetailsCard({ t, a, en, res }: { t: Tx; a?: Application; en?: Enrolment; res: Result }) {
  const appRes = res.byApp.get(t.app);
  const f = a?.fees ?? en?.fees;
  const cur = appRes?.summary.currency ?? t.currency;
  return (
    <Card title="Key details">
      {f ? (
        <dl className="clr-rows">
          <Row k="Tuition fee a year">{f.tuition != null ? money(f.tuition, cur) : 'Not entered'}</Row>
          <Row k="Scholarship">{f.scholarship != null ? money(f.scholarship, cur) : 'Not entered'}</Row>
          <Row k="Course start">{f.start ? dayText(f.start) : 'Not entered'}</Row>
          {f.census?.length ? <Row k="Census dates">{f.census.map(dayText).join(', ')}</Row> : null}
          {f.studentType && <Row k="Student type">{f.studentType}</Row>}
        </dl>
      ) : (
        <p className="clr-lead cmuted">No key details entered on the application yet.</p>
      )}
    </Card>
  );
}

/**
 * Application (Jovial, 18 Dec): the student, the application and its course as Key details has them, then the
 * commission details (Contract details) in one frame with one Edit.
 */
function AppTab({ t, a, en, res, openApp, students, setApps, who, say }: { t: Tx; a?: Application; en?: Enrolment; res: Result; openApp?: (app: string) => void; students: Student[]; setApps?: (fn: (l: Application[]) => Application[]) => void; who?: { name: string }; say?: (m: string) => void }) {
  const appRes = res.byApp.get(t.app);
  const c = a ? courseOf(a) : undefined;
  const st = a ? students.find((x) => x.id === a.studentId) : undefined;
  const rpRec = ctxRps().find((r) => r.id === (appRes?.rp ?? t.rp));
  const member = st && rpRec?.team.find((m) => m.id === st.counsellor);
  const branchId = st?.branch ?? member?.branch;
  const branch = branchId ? rpRec?.branches.find((b) => b.id === branchId || b.name === branchId)?.name : undefined;
  const update = (fn: (x: Application) => Application) => setApps?.((list) => list.map((x) => (x.id === t.app ? fn(x) : x)));
  const log = (text: string) => update((x) => ({ ...x, history: [...x.history, { at: Date.now(), who: 'gsp', text, by: who?.name ?? '' }] }));
  return (
    <div className="clr-grid">
      <Card title="Student">
        <dl className="clr-rows">
          <Row k="Student">{t.student}</Row>
          <Row k="Nationality">{st?.nationality || none}</Row>
          {/* Jovial, 18 Dec: the country the student lives in now (the student record's), a commission condition too */}
          <Row k="Current country">{st?.country || none}</Row>
        </dl>
      </Card>
      <Card title="Application">
        <dl className="clr-rows">
          <Row k="Application">
            {openApp ? (
              <button type="button" className="btn btn--link num lw-applink" onClick={() => openApp(t.app)}>
                {t.app}
              </button>
            ) : (
              <span className="num">{t.app}</span>
            )}
          </Row>
          <Row k="Status">{a ? statusText(a) : appRes?.withdrawn ? `Withdrew ${dayText(appRes.withdrawn)}` : 'Enrolled (commission record)'}</Row>
          <Row k="Intake">{appRes?.intake ?? t.intake ?? none}</Row>
          {appRes?.enrolled && <Row k={a && a.status !== 'enrolled' ? 'Estimate from' : 'Enrolled'}>{dayText(appRes.enrolled)}</Row>}
          <Row k="RP">{rpName(appRes?.rp ?? t.rp)}</Row>
          {a && <Row k="RP branch">{branch || none}</Row>}
          {a && <Row k="RP counsellor">{member?.name || none}</Row>}
          {a && STATUS[a.status] && <Row k="Acceptance ID">{a.acceptanceId || none}</Row>}
          {a && STATUS[a.status] && <Row k="Institution ID">{a.uniRef || none}</Row>}
        </dl>
      </Card>
      <Card title="Course">
        <dl className="clr-rows">
          <Row k="Course">{t.course || none}</Row>
          <Row k="University">{t.uniName}</Row>
          {c && <Row k="Program level">{c.level}</Row>}
          {c && <Row k="Study area">{c.area || none}</Row>}
          {c && <Row k="Study mode">{c.mode || none}</Row>}
          {/* Jovial, 18 Dec: no campus; How it was worked out names it when a campus rule applied */}
        </dl>
      </Card>
      {a && setApps ? (
        <FeesFrame a={a} me={who?.name} currency={c?.currency ?? t.currency} update={update} log={log} say={say ?? (() => {})} />
      ) : (
        <KeyDetailsCard t={t} a={a} en={en} res={res} />
      )}
    </div>
  );
}

/** How it was worked out (Nesil's card): what it went on, then every step of the engine's working, numbered. */
function WorkingTab({ t, s, res, apps }: { t: Tx; s: CommState; res: Result; apps: Application[] }) {
  const fee = useMemo(() => lineFees(res, s, apps).get(t.id), [res, s, apps, t.id]);
  const steps = t.trace ?? [];
  return (
    <div className="clr-grid">
      <section className="card clr-card clr-card--wide clr-how">
        <h2 className="clr-card__title">How the amount was worked out</h2>
        {t.base.amount !== t.amount && (
          <p className="clr-how__edited">
            <Icon name="edit" size={16} />
            {`Changed by hand: now ${money(t.amount, t.currency)}.`}
          </p>
        )}
        <dl className="clr-rows">
          {fee != null && <Row k="Fee it was worked out on">{money(fee, t.currency)}</Row>}
          <Row k="Amount">{money(t.base.amount, t.currency)}{t.base.amount !== t.amount ? <span className="clr-row__note">Now {money(t.amount, t.currency)}</span> : null}</Row>
        </dl>
        {steps.length ? (
          <ol className="clr-steps">
            {steps.map((x, i) => (
              <li key={i}>
                <span className="clr-steps__n" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="clr-steps__k">{x.h}</span>
                <span className="clr-steps__t">{x.t}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="clr-none">{workingOf(t) || 'Entered by hand: no working.'}</p>
        )}
      </section>
    </div>
  );
}

/** The log (Nesil's timeline): newest first, with who did it. */
function LogTab({ t, logs }: { t: Tx; logs: CommState['logs'] }) {
  if (!logs.length) return <Empty icon="clock" title="Nothing done to this line yet" text={`Its status comes from ${t.side === 'uni' ? 'its date (Invoice on)' : 'its university line'}.`} />;
  return (
    <div className="card clr-card">
      <ol className="clr-log">
        {[...logs].sort((x, y) => y.at - x.at).map((l) => (
          <li key={l.id}>
            <span className="clr-log__dot" aria-hidden="true" />
            <span className="clr-log__at">{at(l.at)}</span>
            <span className="clr-log__text">{l.text}</span>
            {l.by && <span className="clr-log__by">{l.by}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Empty({ icon, title, text }: { icon: 'doc' | 'building' | 'clock'; title: string; text: string }) {
  return (
    <div className="card clr-card clr-empty">
      <span className="clr-empty__icon" aria-hidden="true">
        <Icon name={icon} size={20} />
      </span>
      <p className="clr-empty__t">{title}</p>
      <p className="clr-none">{text}</p>
    </div>
  );
}

/**
 * The line in AUD (Jovial, 14 Dec): its amount at the rate kept for it from Admin › Currency exchange (Admin's later
 * changes don't move it), or the AUD Finance entered by hand (R494: as Xero has it), which replaces it. Changed in place.
 */
/** Where a line's AUD comes from, in words. */
export const audSource = (t: Pick<Tx, 'aud' | 'currency'>) =>
  !t.aud ? '' : t.aud.src === 'Entered' ? `entered by ${t.aud.by}` : t.currency === 'AUD' ? 'no conversion' : `at ${t.aud.rate} AUD per ${t.currency}${t.aud.on ? `, ${dayText(t.aud.on)}` : ''}` /* Jovial, 15 Dec 11:02: no weeks any more; 18 Dec: no words on where the rate comes from */;
function AudRow({ t, who }: { t: Tx; who: { name: string } }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => (setEdit(false), setV(''), setErr('')), [t.id]);
  const save = () => {
    const n = Number(v.replace(/,/g, ''));
    if (!v.trim() || Number.isNaN(n)) return setErr('Enter the AUD amount.');
    enterAudFromXero(t.id, n, who.name, t.audXero?.aud);
    setEdit(false);
  };
  return (
    <div className="clr-row lw-aud">
      <dt>
        <label htmlFor={`lw-aud-${t.id}`}>AUD</label>
      </dt>
      <dd>
        {edit ? (
          <span className="lw-aud__edit">
            <input id={`lw-aud-${t.id}`} className="control" inputMode="decimal" value={v} aria-invalid={!!err} aria-describedby={err ? `lw-aud-e-${t.id}` : undefined} onChange={(e) => (setV(e.target.value), setErr(''))} onKeyDown={(e) => e.key === 'Enter' && save()} autoFocus />
            <Button size="sm" variant="secondary" onClick={() => setEdit(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={save}>
              Save
            </Button>
            {err && (
              <span className="cerr" id={`lw-aud-e-${t.id}`} role="alert">
                {err}
              </span>
            )}
          </span>
        ) : (
          <>
            {t.aud ? <>{money(t.aud.aud, 'AUD')}<span className="lw-quiet">{` · ${audSource(t)}`}</span></> : <span className="lw-quiet">No AUD rate for {t.currency} in Admin › Currency exchange</span>}{' '}
            <button type="button" className="btn btn--link" onClick={() => (setV(t.aud ? String(t.aud.aud) : ''), setEdit(true))}>
              {t.aud ? 'Change' : 'Enter'}
            </button>
          </>
        )}
      </dd>
    </div>
  );
}
