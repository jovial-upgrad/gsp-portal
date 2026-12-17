import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { DateInput } from '../../components/DateInput';
import { MoneyInput } from '../../components/MoneyInput';
import { MoreMenu, type MenuItem } from '../../components/MoreMenu';
import { ExportSheet, type ExportCol } from '../../components/ExportSheet';
import { STAGES } from '../../data/stages';
import { stageOf, statusText } from '../../data/applications';
import { Sheet, SheetInline } from '../../components/Sheet';
import { Checkbox, Field, SelectInput, TextInput } from '../../components/forms';
import { PreviewSheet, downloadDoc } from '../../components/DocView';
import { Filter, PageHead, Pager, useAsk, usePaged } from '../../institution/records/parts';
import { todayIso } from '../../institution/data/records';
import { sampleFx } from '../../admin/data/config';
import type { Application } from '../../data/applications';
import type { Student } from '../../data/students';
import type { LinesStart } from './Overview';
import { InvoiceSheet, StatusPill, numOf, numText, reducedWords, shortWords } from './parts';
import { setOff, sumBy, termsAt, totalsText, type Result, type Tx } from './engine';
import { blankView, gstOf, workingOf, filterLines, otherOf, studentRp, isSettled, kindOf, periodOf, reviewable, reviewText, typeOf, mpOptions, netOf, owedGross, owedNet, promoOptions, totalOf, txDateOf, viewText, monthOpen, type LineView } from './lines';
import { uniInvoice, type InvoiceDoc } from './invoice';
import { appliedOptions, termsApplied } from './applied';
import { NotPayableSheet } from './NotPayableSheet';
import { pastFeeGate } from './AppFees';
import { commState, enrolmentsOf, correctLine, deleteManualLine, editInvoicedLine, exportedTx, isHandEntered, liftNotPayable, manualNotPayable, markNotPayable, reopenClaim } from './store';
import { VersionSheet, versionsOf } from './lifecycle';
import { enterAudFromXero, setLineStatus, followUniLine, recordClawback, ctxRps, ctxUnis, ipName, logDownload, markPaid, overrideLine, raiseInvoice, recordPayment, requestInvoice, rpName, sendBackRpInvoice, uniName, useComm, useLines, writeOff, acceptRpInvoice, pickNotices } from './store';
import { CLAIM_ENDED, REVIEW_ALL, REVIEW_STATES, recordClass, PAY_EARLY_FROM, RAISE_FROM, ACTION_FROM, LINE_TABS, READY_UNI, SIDES, STATUSES_OF, TX_TYPES, UNI_STATUSES, RP_STATUSES, handStatuses, dayText, groupOf, money, roundMoney, type Side, type TxStatus, TO_RECOVER, ASKED_RP, LATE, type RpPayment } from './model';
import { lineInHash, setLineLink, useLineLink } from './lineLink';
import { xeroSettings } from './xero';
import { XeroExportSheet } from './XeroExport';
import { ShortPaymentSheet, type ShortItem } from './ShortPayment';
import { shortPathOf, shortPayment } from './store';
import type { BankAccount } from './model';
import { AddLinesSheet, BulkWithdrawSheet, CreditNoteSheet, KeyDetailsSheet, RaiseSheet, WithdrawSheet, canCreditNote, withPrefix } from './credit';
import { LineRecord, audSource } from './LineRecord';
import { SendBack } from './Worklists';
import '../../institution/work/work.css';
import './lines-n.css';

type Who = { name: string; email: string; role: string; region: string };

/** Suman, 7 Dec (R497): the BDM who looks after an RP, from RP Ops' records. */
/** Jovial, 16 Dec: the institution partner a university belongs to (its `ip`), for the Institution partners filter. */
const ipOfUni = (uni: string) => ctxUnis().find((u) => u.id === uni)?.ip ?? '';
const bdmOfRp = (rp: string) => (ctxRps().find((r) => r.id === rp) as { recruitment?: string } | undefined)?.recruitment ?? '';

/**
 * Commission lines (Jovial, 9 Nov: the PRD's Commissions tab): every transaction as its own line, with its commission
 * item and application. A switch between **Universities** (University → GSP) and **RPs** (GSP → RP); status tabs
 * **All**, **Estimate**, **In progress** and **Paid** with counts; filters, a search and Due between; **Export CSV** of
 * the lines shown. Ticked lines: Raise invoice and Record payment (Universities), Request invoice and Mark paid (RPs):
 * R112 (13 Nov) brings Request invoice back; the RP sees a line only once its invoice is asked for (but its first payment,
 * as an estimate).
 * RPs only: **Invoices to check**, each uploaded RP invoice to Accept or Send back. Each line's three dots: Override
 * (Commissions and Admin), History, and the application.
 *
 * Finance's to-do (Jovial, 10 Nov, D1): worklist tiles (Ready to invoice, Overdue, Invoices to check, Approved
 * to pay, To confirm) that filter the lines; **Exceptions** (lines that can't be priced safely, held, each a T82 task);
 * **Students to confirm** (D19; no button to close a tier period, Jovial 16 Nov); (no lump sums: Jovial, 13 Nov, a university's one-off payment is a Record payment on its lines or goes in Xero);
 * and GSP's invoice recorded here with the number Finance types; the next Export for Xero takes it to Xero (R202).
 */

export function Lines({ apps, students, who, say, onOpenApp, setApps, onlyApp, start, windowOnly }: { apps: Application[]; students: Student[]; who: Who; say: (m: string) => void; onOpenApp?: (id: string) => void; setApps?: (fn: (l: Application[]) => Application[]) => void; onlyApp?: string; /** 1 Dec: opened from a My work task, on its lines. */ start?: LinesStart; /** QA r3b (N2): only the line's window and its actions' sheets, over the page it was opened from (My work's task panel). */ windowOnly?: boolean }) {
  const s = useComm();
  const res0 = useLines(apps, students);
  // Suman, 18 Nov: an application's Commission tab works its lines with the same menus (one application's lines)
  const res = useMemo(() => (onlyApp ? { ...res0, txs: res0.txs.filter((t) => t.app === onlyApp) } : res0), [res0, onlyApp]);
  const [v, setV] = useState<LineView>(() => blankView('uni'));
  const [ticked, setTicked] = useState<string[]>([]);
  /** Finance, 1 Dec: a line whose application isn't in Applications (a commission record only) opens its own record here. */
  const [peekApp, setPeekApp] = useState<string | null>(null);
  const [inv, setInv] = useState<InvoiceDoc | null>(null);
  const [paying, setPaying] = useState<Tx[] | null>(null);
  const [paidOut, setPaidOut] = useState<Tx[] | null>(null);
  const [paidOff, setPaidOff] = useState<Record<string, number>>({});
  const [over, setOver] = useState<Tx | null>(null);
  // R493 (Suman, 7 Dec): the month a kept line can still be edited in place ('' : not this month)
  const [overMonth, setOverMonth] = useState('');
  // R494 (Suman, 7 Dec): the AUD from Xero, on any line
  const [audOf, setAudOf] = useState<Tx | null>(null);
  const [writing0, setWriting] = useState<Tx | null>(null);
  // R202: lines paid less for good, written off one after another
  const [woQueue, setWoQueue] = useState<Tx[]>([]);
  const [short, setShort] = useState<{ items: ShortItem[]; date: string; bank?: { name: string; got: { amount: number; currency: string } } } | null>(null);
  const writing = writing0 ?? woQueue[0] ?? null;
  const [correcting, setCorrecting] = useState<Tx | null>(null);
  const [editing, setEditing] = useState<Tx | null>(null);
  const [versioning, setVersioning] = useState<Tx | null>(null);
  const canEditInPlace = (t: Tx) => !!t.invoice && !t.credited && !t.adjusts && !t.reverses && t.amount > 0 && !t.received && groupOf(t.side, t.status) !== 'paid' && !exportedTx(s, t.id);
  const [addSide, setAddSide] = useState<'uni' | 'rp' | undefined>(undefined);
  const [clawing, setClawing] = useState<Tx | null>(null);
  // 17 Nov (after the Finance demo): Student withdrew
  const [following, setFollowing] = useState<Tx | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [bulkOut, setBulkOut] = useState(false);
  // R202 (27 Nov): the Export for Xero (any time, by anyone in Finance: Jovial, 3 Dec, R283)
  const [xeroOut, setXeroOut] = useState(false);
  const extra = useMemo(() => enrolmentsOf(apps, students), [apps, students]);
  // 17 Nov: Key details and Add lines from a line, without leaving the page
  const [keysOf, setKeysOf] = useState<string | null>(null);
  // Key details opened by Edit along with the line's form: they close together
  const [keysWith, setKeysWith] = useState(false);
  // Edit picked from a row's three dots: its record opens for the edit and closes again once the edit is done
  const [editRow, setEditRow] = useState(false);
  const [addTo, setAddTo] = useState<string | null>(null);
  const [raising, setRaising] = useState<{ title: string; sub: string; note?: ReactNode; total: string; credits: string; sentTo: string; days: number; go: (xero: string, date: string, days: number) => void } | null>(null);
  const takenNos = [...s.invoices.map((i) => i.number), ...(s.credits ?? []).flatMap((c) => [c.number, c.reissue ?? ''])].filter(Boolean);
  const [history, setHistory] = useState<Tx | null>(null);
  // Finance, 1 Dec: every transaction opens as a record
  // Suman, 2 Dec: every line has its own link (#line/<ID>): the window opens from the address, and opening a line shows it there
  const linked = useLineLink();
  const [openTx, setOpenTx0] = useState<string | null>(() => (onlyApp ? null : lineInHash()));
  const setOpenTx = (id: string | null) => {
    setOpenTx0(id);
    if (!onlyApp) setLineLink(id);
  };
  useEffect(() => {
    if (onlyApp || !linked || linked === openTx) return;
    setOpenTx0(linked);
    setPage('lines');
  }, [linked]); // eslint-disable-line react-hooks/exhaustive-deps
  // Finance, 1 Dec: a line's status set by hand
  const [statusOf, setStatusOf] = useState<Tx | null>(null);
  // 17 Nov: Finance marks a line Not payable by hand, with a reason
  const [noPay, setNoPay] = useState<Tx | null>(null);
  const manual = useMemo(() => manualNotPayable(s), [s]);
  /** The RP's latest invoice that covers a GSP → RP line (Suman, 18 Nov). */
  const rpInvoiceOf = (t: Tx) => (t.side === 'rp' ? s.rpInvoices.filter((i) => i.txs.includes(t.id)).slice(-1) : []);
  /** A line Finance added by hand: its key ends in man:{id}. */
  const manualIdOf = (t: Tx) => (t.key.split('|')[2]?.startsWith('man:') ? t.key.split('|')[2].slice(4) : undefined);
  const [back, setBack] = useState<string | null>(null);
  // Jovial, 8 Dec: the record an action was picked in, to open again once that action's window closes
  const [returnTo, setReturnTo] = useState<string | null>(null);
  // Jovial, 8 Dec: the open record shows the picked action's form inside it
  const [inPane, setInPane] = useState(false);
  const [recordAt, setRecordAt] = useState<'' | 'invoice'>('');
  // Jovial, 8 Dec: Mark paid (no bank account or date: Xero has them), the credit note, and the notices chosen
  const [marking, setMarking] = useState<Tx[] | null>(null);
  const [creditNote, setCreditNote] = useState<Tx[] | null>(null);
  const [picking, setPicking] = useState<Tx | null>(null);
  const [preview, setPreview] = useState<{ name: string; file: string } | null>(null);
  // Jovial, 12 Nov: two tabs, To do (the tiles and worklists) and All lines (the table)
  const [, setPage] = useState<'lines'>('lines');
  const page = 'lines' as const;
  // 1 Dec: a My work task opens its lines (All lines, filtered)
  // 15 Dec (Jovial): a dashboard amount opens exactly its lines, with a chip saying where they came from
  const [only, setOnly] = useState<{ ids: Set<string>; title: string } | null>(null);
  useEffect(() => {
    if (!start) return;
    setV({ ...blankView(start.side), who: start.who, statuses: start.statuses });
    setOnly(start.ids ? { ids: new Set(start.ids), title: start.title ?? '' } : null);
    setPage('lines');
  }, [start?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const { ask, dialog } = useAsk();
  /** 15 Dec (Nesil's layout): an open line is its own page, in place of the list (whose filters stay for the way back). */
  const asPage = !!openTx && !windowOnly && !onlyApp && res0.byId.has(openTx);
  useEffect(() => {
    if (asPage) window.scrollTo(0, 0);
  }, [asPage, openTx]);
  const set = (p: Partial<LineView>) => setV((x) => ({ ...x, ...p }));
  const side = v.side;
  // 17 Nov (Jovial): show the working: the terms that priced each line, its fee, and each student's fee invoiced so far
  const applied = useMemo(() => new Map(res.txs.map((t) => [t.id, termsApplied(t, s, res)])), [res, s]);
  const appliedOf = (t: Tx) => applied.get(t.id) ?? '';
  // Jovial, 2 Dec: the Review tab became the line's window; whether an application is verified is a filter here
  const verifiedApps = useMemo(() => new Set((s.reviews ?? []).map((r) => r.app)), [s.reviews]);
  // QA round 3 (S3): To review is an application past the visa stage (Settings' fee gate) not verified yet; a line
  // entered as a commission record only is enrolled, so it's reviewable
  const appStatus = useMemo(() => new Map(apps.map((a) => [a.id, a.status])), [apps]);
  // QA r3b (S3): a line still To review is also not settled. Jovial, 3 Dec: and it's Ready to invoice, or Expected and
  // due within Settings' days (reviewDueDays), so the list is what Finance should check now
  const reviewDays = s.settings.reviewDueDays ?? 30;
  const today = todayIso();
  const reviewOf = (t: Tx) => (verifiedApps.has(t.app) ? REVIEW_STATES[1] : isSettled(t) || !reviewable(t, today, reviewDays) ? '' : !appStatus.has(t.app) || pastFeeGate(appStatus.get(t.app)!) ? REVIEW_STATES[0] : '');
  const txs = useMemo(() => (only ? res.txs.filter((t) => only.ids.has(t.id)) : res.txs), [res, only]);
  const shown = useMemo(() => filterLines(txs, v, undefined, appliedOf, reviewOf, bdmOfRp, ipOfUni), [txs, v, applied, verifiedApps, appStatus]); // eslint-disable-line react-hooks/exhaustive-deps
  const tabCount = (k: LineView['tab']) => filterLines(txs, { ...v, tab: k }, undefined, appliedOf, reviewOf, bdmOfRp, ipOfUni).length;
  const pg = usePaged(shown, [JSON.stringify(v)]);
  useEffect(() => setTicked([]), [JSON.stringify(v)]); // eslint-disable-line react-hooks/exhaustive-deps
  // 16 Nov (Jovial): a line that counts toward nothing (Not payable) can't be ticked; it's there as a record
  const canTick = (t: Tx) => groupOf(t.side, t.status) !== 'none';
  const sel = shown.filter((t) => ticked.includes(t.id) && canTick(t));
  const filtered = v.who.length + v.regions.length + v.types.length + v.statuses.length + (v.applied?.length ?? 0) + (v.promos?.length ?? 0) + (v.mps?.length ?? 0) + (v.review?.length ?? 0) + (v.others?.length ?? 0) + (v.ips?.length ?? 0) + (v.intakes?.length ?? 0) + (v.bdms?.length ?? 0) > 0 || !!v.from || !!v.to || !!v.q || !!v.lapsed;
  const clear = () => setV((x) => ({ ...blankView(x.side), tab: x.tab }));
  // Jovial, 8 Dec: the filters under More filters, how many are set, and whether they show (open when any is set)
  const advN = v.regions.length + v.types.length + (v.applied?.length ?? 0) + (v.promos?.length ?? 0) + (v.mps?.length ?? 0) + (v.review?.length ?? 0) + (v.bdms?.length ?? 0) + (v.from || v.to ? 1 : 0);
  const [advOpen0, setAdvOpen0] = useState<boolean | null>(null);
  // UI review, 8 Dec (C3): a pop-over opens only when asked (the count on its button says filters are set)
  const advOpen = advOpen0 ?? false;
  const setAdvOpen = (f: (x: boolean) => boolean) => setAdvOpen0(f(advOpen));
  // …and closes on a click anywhere else (a filter's own list or a date picker opens in the layer above, so not those)
  useEffect(() => {
    if (!advOpen) return;
    const away = (e: MouseEvent) => {
      const el = e.target as Element | null;
      if (el?.closest?.('.clines__morewrap, #layer, .imp__panel, .dpk')) return;
      setAdvOpen0(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [advOpen]);
  const onlyOne = (k: 'uni' | 'rp') => new Set(sel.map((t) => t[k])).size === 1;
  // GSP invoices the IP in all cases (Jovial, 17 Nov): one invoice per IP and currency can cover several of its universities
  const payerOf = (uni: string) => ctxUnis().find((u) => u.id === uni)?.ip || uni;
  const onePayer = () => new Set(sel.map((t) => `${payerOf(t.uni)}|${t.currency}`)).size === 1;
  const all = (st: readonly string[]) => sel.length > 0 && sel.every((t) => st.includes(t.status));

  // what the ticked lines allow, and why not
  // Jovial, 13 Nov: a credit (a negative line) is never invoiced on its own: it goes on GSP's next invoice to that
  // university as a minus line, so an invoice needs at least one line that isn't a credit
  // E33 (Jovial, 2 Dec): an invoice can be raised before a line's earned date too, an estimate included
  const raise = all(RAISE_FROM) && sel.every((t) => t.side === 'uni' && !t.invoice) && onePayer() && sel.some((t) => t.amount > 0);
  const creditsOf = (uni: string, cur = sel[0]?.currency) => res.txs.filter((t) => t.side === 'uni' && payerOf(t.uni) === payerOf(uni) && t.currency === cur && t.status === READY_UNI && t.amount < 0);
  const record = all(ACTION_FROM.record) && onePayer();
  const pay = all(ACTION_FROM.pay) && onlyOne('rp');
  // R112: lines of a kind the RP isn't shown ("What the RP sees") can't be asked for
  const hiddenSel = sel.filter((t) => t.side === 'rp' && t.rpKind === false);
  const request = all(ACTION_FROM.request) && onlyOne('rp') && !hiddenSel.length;

  /**
   * 15 Dec (Nesil's ticked-lines bar): one hint under the buttons when one of them can't be used now, then ours where a
   * rule says more (a credit on its own, a kind of line the RP isn't shown, an invoice waited for).
   */
  const bulkHint = !sel.length
    ? ''
    : side === 'uni'
      ? sel.every((t) => t.amount < 0)
        ? 'A credit goes on GSP’s next invoice to the university, not on its own: tick a line to invoice and it’s added.'
        : !raise || !record || !canCreditNote(sel, payerOf, res0)
          ? 'Raise invoice: lines to invoice from one institution partner, in one currency. Mark paid: its invoiced lines.'
          : ''
      : hiddenSel.length
        ? `${hiddenSel.map((t) => t.id).join(', ')} ${hiddenSel.length === 1 ? 'is a kind' : 'are kinds'} of commission ${sel[0].rpName} isn’t shown (What the RP sees), so ${hiddenSel.length === 1 ? 'it' : 'they'} can’t be asked for.`
        : !request && !pay && sel.every((t) => t.status === ASKED_RP) && onlyOne('rp')
          ? `Waiting for ${sel[0].rpName}’s invoice, asked for on ${dayText(sel.map((t) => t.requested ?? '').sort()[0])}. No reminders go to the RP; when it arrives, it’s in To do › Invoices to check.`
          : !request || !pay
            ? `Request invoice: ${ACTION_FROM.request.join(' or ')} lines of one RP. Mark paid: its ${ACTION_FROM.pay.join(' or ')} lines.`
            : '';
  // 15 Dec (Nesil's tiles): each stage's share of every line in view
  const allN = tabCount('all');
  const whoOptions = side === 'uni' ? [...new Set(res.txs.filter((t) => t.side === 'uni').map((t) => t.uni))] : [...new Set(res.txs.filter((t) => t.side === 'rp').map((t) => t.rp))];
  // Jovial, 16 Dec: the institution partners of the universities with University lines (each university's `ip`)
  const ipOptions = [...new Set(res.txs.filter((t) => t.side === 'uni').map((t) => ipOfUni(t.uni)))].filter(Boolean).sort((a, b) => (ipName(a) || a).localeCompare(ipName(b) || b));
  const regions = [...new Set(ctxRps().map((r) => r.region))].sort();
  // Suman, 7 Dec (R497): the other party, the intake and the RP's BDM, from the lines there are (every RP with a line is listed)
  const sideTxs = res.txs.filter((t) => t.side === side);
  const otherOptions = [...new Set(sideTxs.map(otherOf))].filter(Boolean);
  const intakeOptions = [...new Set(sideTxs.map((t) => t.intake))].filter(Boolean).sort((a, b) => Date.parse(`1 ${a}`) - Date.parse(`1 ${b}`));
  const bdmOptions = [...new Set(sideTxs.map((t) => bdmOfRp(studentRp(t))))].filter(Boolean).sort();

  // Jovial with Suman, 8 Dec: Export CSV picks its columns, as Applications' does; every column ticked at first
  const [exporting, setExporting] = useState(false);
  const appOf = useMemo(() => new Map(apps.map((a) => [a.id, a])), [apps]);
  const exportCols = useMemo<ExportCol<Tx>[]>(() => {
    const uniOf = (t: Tx) => ctxUnis().find((u) => u.id === t.uni);
    const regionOf = (t: Tx) => t.region || ctxRps().find((r) => r.id === studentRp(t))?.region || '';
    const app = (t: Tx) => appOf.get(t.app);
    const txt = (v: unknown) => (v == null ? '' : String(v));
    const col = (key: string, label: string, group: string, get: (t: Tx) => unknown): ExportCol<Tx> => ({ key, label, group, get: (t) => txt(get(t)) });
    return [
      col('id', 'Line ID', 'Line', (t) => t.id),
      col('type', 'Type', 'Line', (t) => typeOf(t)),
      col('side', 'Commission item', 'Line', (t) => SIDES[t.side]),
      col('what', 'What it’s for', 'Line', (t) => t.what),
      col('promo', 'Promotion', 'Line', (t) => t.promo),
      col('terms', 'Terms applied', 'Line', (t) => appliedOf(t)),
      col('calc', 'Calculation ID', 'Line', (t) => t.calc),
      col('status', 'Status', 'Line', (t) => t.status),
      col('app', 'Application', 'Student and application', (t) => t.app),
      col('student', 'Student', 'Student and application', (t) => t.student),
      col('stage', 'Application stage', 'Student and application', (t) => { const a = app(t); return a ? STAGES[stageOf(a)] ?? '' : ''; }),
      col('appstatus', 'Application status', 'Student and application', (t) => { const a = app(t); return a ? statusText(a) : ''; }),
      col('enrolled', 'Enrolment status', 'Student and application', (t) => (t.forecast ? 'Not enrolled yet (estimate)' : 'Enrolled')),
      col('intake', 'Intake', 'Student and application', (t) => t.intake),
      col('uni', 'University', 'University and RP', (t) => t.uniName),
      col('course', 'Course', 'University and RP', (t) => t.course),
      col('dest', 'Destination', 'University and RP', (t) => uniOf(t)?.country),
      col('rp', 'RP', 'University and RP', (t) => t.rpName),
      col('mp', 'Master partner', 'University and RP', (t) => (t.mp ? t.rpName : '')),
      col('via', 'Via RP', 'University and RP', (t) => t.viaRpName),
      col('region', 'Sales region', 'University and RP', regionOf),
      col('bdm', 'BDM', 'University and RP', (t) => bdmOfRp(studentRp(t))),
      col('currency', 'Currency', 'Money', (t) => t.currency),
      col('fee', 'Course fee', 'Money', (t) => t.feeSet ?? t.fee),
      col('amount', 'Amount', 'Money', (t) => t.amount),
      col('gst', 'GST', 'Money', (t) => gstOf(t)),
      col('total', 'Total incl. GST', 'Money', (t) => totalOf(t)),
      col('aud', 'AUD', 'Money', (t) => t.aud?.aud),
      col('txdate', 'Transaction date', 'Dates and documents', (t) => txDateOf(t, s)),
      col('due', 'Due', 'Dates and documents', (t) => t.due),
      col('invoice', 'Invoice', 'Dates and documents', (t) => t.invoice),
      col('bill', 'Bill', 'Dates and documents', (t) => t.bill),
      col('reverses', 'Reverses', 'Dates and documents', (t) => t.reverses),
      col('matches', 'Matches', 'Dates and documents', (t) => t.matches),
      col('override', 'Overridden', 'Dates and documents', (t) => (t.override ? `${t.override.by}${t.override.reason ? `: ${t.override.reason}` : ""}` : '')),
      col('working', 'Working', 'Dates and documents', (t) => workingOf(t)),
    ];
  }, [appOf, s, applied]); // eslint-disable-line react-hooks/exhaustive-deps
  const exportCsv = () => setExporting(true);
  const exported = (text: string) => {
    logDownload({ who: who.name, email: who.email, role: who.role, region: who.region, filters: viewText(v, (id) => (side === 'uni' ? uniName(id) : rpName(id)), (id) => ipName(id) || id), records: shown.length });
    say(text);
  };
  // 1 Dec: Commission review raises the invoice for one application's lines
  const doRaise = (pick: Tx[] = sel) => {
    const uni = pick[0].uni;
    const credits = creditsOf(uni, pick[0].currency).filter((t) => !pick.some((x) => x.id === t.id));
    const lines = [...pick, ...credits];
    const ids = lines.map((t) => t.id);
    // Jovial, 17 Dec: Raise invoice as Nesil has it: a summary, then the invoice date and Due in (days)
    const t0 = pick[0];
    const from = t0.invoiceFrom || t0.trigger;
    const termsDays = (() => {
      const tr = s.terms.find((x) => x.uni === uni);
      return tr ? termsAt<{ payDays: number }>(tr as never, todayIso()).payDays : NaN;
    })();
    const ownDays = from && t0.due ? Math.round((Date.parse(t0.due) - Date.parse(from)) / 86_400_000) : NaN;
    const days = Number.isFinite(termsDays) && termsDays > 0 ? termsDays : ownDays > 0 ? ownDays : 1;
    const early = lines.filter(beforeEarned);
    setRaising({
      title: `${early.length ? 'Raise invoice early' : 'Raise invoice'}${pick.length > 1 ? ` for ${pick.length} lines` : ''}`,
      sub: pick.length === 1 ? `${t0.id} · ${uniName(uni)}` : `${ids.length} lines · ${ipName(payerOf(uni)) || uniName(uni)}`,
      note: early.length ? (
        <p className="cmp-warn" role="note">
          Not at the earned date yet: {early.map((t) => `${t.id} (${t.trigger ? `earned ${dayText(t.trigger)}` : 'earned date not known yet'}${t.forecast ? ', an estimate' : ''})`).join('; ')}. The invoice goes out now; the lines stay as worked out.
        </p>
      ) : undefined,
      total: `${totalsText(sumBy(lines))}${lines.some((t) => t.gst) ? ', plus GST' : ''}`,
      credits: credits.length ? credits.map((c) => `${c.id} (${money(c.amount, c.currency)})`).join(', ') : 'None',
      // Jovial, 16 Dec: lines from more than one of an institution partner's universities go to the partner
      sentTo: `${new Set(lines.map((t) => t.uni)).size > 1 ? ipName(payerOf(uni)) || uniName(uni) : uniName(uni)}’s finance team, from ${s.settings.invoiceFrom}`,
      days,
      go: (xero: string, date: string, d: number) => {
        const number = raiseInvoice(uni, ids, who.name, xero, date, d);
        setTicked([]);
        setRaising(null);
        say(`Invoice ${number} recorded on ${ids.length} ${ids.length === 1 ? 'line' : 'lines'}.`);
      },
    });
  };
  /** Q132: GSP's invoice as it was raised (its number, date and lines), to look at again. */
  const viewInvoice = (number: string) => {
    const i = s.invoices.find((x) => x.number === number);
    const u = i && ctxUnis().find((x) => x.id === i.uni);
    if (!i || !u) return;
    setInv(uniInvoice(s, { number: i.number, date: i.date, uni: i.uni }, i.txs.map((id) => res.byId.get(id)).filter((x): x is Tx => !!x), { name: u.name, country: u.country }));
  };

  // the worklist tiles (D1): each picks the side and the statuses it counts
  // R106, R112: the RP's recoveries not yet asked for go with its next invoice request, by themselves
  const recoveriesOf = (rp: string) => res.txs.filter((t) => t.side === 'rp' && t.rp === rp && t.status === TO_RECOVER && !t.requested);
  const doRequest = (pick: Tx[] = sel, confirm = true) => {
    const rp = pick[0].rp;
    const lines = [...pick];
    // Q124: only a recovery in the currency of a line asked for goes with it; another waits
    const rec = recoveriesOf(rp).filter((t) => !lines.some((x) => x.id === t.id) && lines.some((x) => x.currency === t.currency));
    // 19 Nov (Suman): recoveries in another currency can't be set off against these lines (Q124): say so
    const wait = recoveriesOf(rp).filter((t) => !lines.some((x) => x.id === t.id || x.currency === t.currency));
    const run = () => {
      requestInvoice(rp, [...lines, ...rec].map((t) => t.id), who.name);
      setTicked([]);
      say(`Invoice requested from ${rpName(rp)} for ${lines.length} ${lines.length === 1 ? 'line' : 'lines'}${rec.length ? `, less ${rec.length} ${rec.length === 1 ? 'recovery' : 'recoveries'}` : ''}.`);
    };
    // Jovial, 8 Dec: one line's Request invoice (its menu or record) goes at once: no second window
    if (!confirm) return run();
    ask(
      `Ask ${rpName(rp)} for its invoice for ${lines.length} ${lines.length === 1 ? 'line' : 'lines'}?`,
      'Request invoice',
      <p>
        {totalsText(sumBy(lines))}
        {rec.length ? `, less ${rec.length} ${rec.length === 1 ? 'recovery' : 'recoveries'} (${totalsText(sumBy(rec))}) that ${rec.length === 1 ? 'goes' : 'go'} with it` : ''}. {rpName(rp)} sees {lines.length === 1 ? 'it' : 'them'} on its Commission page › Invoices to send and is told (N16{rec.length ? ', and N26 for the recovery' : ''}).
        {wait.length ? ` ${wait.length} ${wait.length === 1 ? 'recovery waits' : 'recoveries wait'} (${totalsText(sumBy(wait))}): ${wait.length === 1 ? 'it’s' : 'they’re'} in another currency, so ${wait.length === 1 ? 'it goes' : 'they go'} with ${rpName(rp)}’s next request in that currency.` : ''}
      </p>,
      () => {
        requestInvoice(rp, [...lines, ...rec].map((t) => t.id), who.name);
        setTicked([]);
        say(`Invoice requested from ${rpName(rp)} for ${lines.length} ${lines.length === 1 ? 'line' : 'lines'}${rec.length ? `, less ${rec.length} ${rec.length === 1 ? 'recovery' : 'recoveries'}` : ''}.`);
      },
    );
  };
  /**
   * Mark paid (Jovial, 13 Nov): the RP's recoveries asked for with its invoice, and (Q117) any recovery on a line being
   * paid now, come off this payment, each only up to what's paid in its currency (Q123, Q124); the rest stays To recover.
   */
  const startPay = (pick: Tx[] = sel) => {
    const rp = pick[0].rp;
    const clawedLine = (r: Tx) => res.byId.get(r.matches ?? '')?.claws;
    const cands = res.txs.filter((t) => t.side === 'rp' && t.rp === rp && t.status === TO_RECOVER && !pick.some((x) => x.id === t.id) && (!!t.requested || pick.some((x) => x.matches && x.matches === clawedLine(t))));
    const off = setOff(pick, cands);
    setPaidOff(Object.fromEntries(off));
    setPaidOut([...pick, ...cands.filter((t) => off.has(t.id)).map((t) => ({ ...t, amount: -off.get(t.id)! }))]);
  };


  /**
   * One line's actions: its ⋯ menu, and the same in its window (Finance, 1 Dec). QA round 3 (S4): one way to change the
   * amount for each state of the line: Override before it's invoiced (or Correct amount, entered by hand); Edit amount
   * once invoiced and until it's in an Export for Xero; Change amount or Credit note after it. On a kept line Override
   * changes only the due date or the hold, and says so. Change status offers only what no record has to stand behind.
   */
  const menuOf = (t: Tx) => {
    const canOpen = !!onOpenApp && apps.some((a) => a.id === t.app);
    const uni = t.side === 'uni';
    // invoiced (or asked for, on the RP side): its amount is kept as it was
    const kept = !!t.invoice || !!t.bill || !!t.requested;
    const live = groupOf(t.side, t.status) !== 'paid' && canTick(t) && !t.reverses;
    const hand = isHandEntered(t);
    const hands = handStatuses(t.side).filter((x) => x !== t.status);
    const month = monthOpen(t, s, today);
    // Jovial, 8 Dec: an action picked in the line's record opens inside it (no second window); only Raise invoice, its
    // invoice and Add lines open on their own, and the record comes back when they close
    const go = (fn: () => void) => () => {
      if (openTx === t.id) setInPane(true);
      fn();
    };
    const apart = (fn: () => void) => () => {
      // 15 Dec: a line open as its page stays open under the action's window
      if (openTx === t.id && !asPage) {
        setOpenTx(null);
        setReturnTo(t.id);
      }
      fn();
    };
    /**
     * Jovial, 8 Dec: the same few actions on every line, university or RP, each only when it can be done: Edit (whatever
     * the line's state allows), its invoice, Mark paid and Credit note. Everything else is in the line's record.
     */
    // Jovial and Suman, 8 Dec: a paid line can be edited too, in place (as in Xero once it's unlocked), logged
    const paidLine = groupOf(t.side, t.status) === 'paid' && !t.reverses && !t.adjusts && !t.credited;
    const edit = (month || paidLine) && !t.reverses && !t.adjusts
      ? () => (setOverMonth(month || today.slice(0, 7)), setOver(t))
      : uni && canEditInPlace(t)
        ? () => setEditing(t)
        : hand && !kept && !t.received && live
          ? () => setCorrecting(t)
          : live
            ? () => (setOverMonth(''), setOver(t))
            : null;
    const rpInv = rpInvoiceOf(t)[0];
    const invoice: MenuItem | null = uni
      ? !t.invoice && t.amount > 0 && !t.adjusts && (RAISE_FROM as readonly string[]).includes(t.status)
        ? { id: 'raise1', label: beforeEarned(t) ? 'Raise invoice early' : 'Raise invoice', ...(beforeEarned(t) ? { note: 'Before its earned date' } : {}), icon: 'send', onPick: apart(() => doRaise([t])) }
        : t.invoice
          ? { id: 'view-inv', label: isCreditLine(t) ? 'View credit note' : 'View invoice', icon: 'eye', onPick: apart(() => viewInvoice(t.invoice!)) }
          : null
      : rpInv
        ? { id: 'rp-inv', label: rpInv.state === 'To check' ? 'Check RP invoice' : 'View RP invoice', icon: 'eye', onPick: () => (setOpenTx(t.id), setRecordAt('invoice')) }
        : (ACTION_FROM.request as readonly string[]).includes(t.status) && t.rpKind !== false
          ? { id: 'request1', label: 'Request invoice', icon: 'send', onPick: go(() => doRequest([t], false)) }
          : null;
    const paid: MenuItem | null = uni
      ? !isCreditLine(t) && ((ACTION_FROM.record as readonly string[]).includes(t.status) || canPayEarly(t))
        ? { id: 'pay1', label: canPayEarly(t) ? 'Mark paid early' : 'Mark paid', ...(canPayEarly(t) ? { note: 'Its invoice is raised first' } : {}), icon: 'check', onPick: go(() => setMarking([t])) }
        : null
      : (ACTION_FROM.pay as readonly string[]).includes(t.status)
        ? { id: 'pay1', label: 'Mark paid', icon: 'check', onPick: go(() => startPay([t])) }
        : null;
    // Jovial, 10 Dec: one Edit for the line and its Key details: the record opens with Key details to edit above the
    // line's own form (or Key details alone when the line itself can't be changed)
    const keysEditable = !!setApps && apps.some((a) => a.id === t.app);
    const editAll = edit || keysEditable
      ? () => {
          if (openTx !== t.id) setEditRow(true);
          setOpenTx(t.id);
          setRecordAt('');
          setInPane(true);
          if (keysEditable) setKeysOf(t.app);
          if (edit) {
            setKeysWith(true);
            edit();
          }
        }
      : null;
    const main: MenuItem[] = [
      ...(editAll ? [{ id: 'edit', label: month ? 'Edit (this month)' : paidLine ? 'Edit (paid)' : 'Edit', icon: 'edit' as const, onPick: editAll }] : []),
      ...(invoice ? [invoice] : []),
      ...(paid ? [paid] : []),
      ...(canCreditNote([t], payerOf, res0) ? [{ id: 'creditnote', label: 'Credit note', icon: 'minus' as const, onPick: go(() => setCreditNote([t])) }] : []),
    ];
    const more: MenuItem[] = [
      ...(uni && t.invoice && rpInv ? [] : []),
      ...(t.side === 'rp' && rpInv ? [{ id: `rpi-d-${rpInv.id}`, label: 'Download RP invoice', icon: 'download' as const, onPick: () => downloadDoc({ name: `${rpName(rpInv.rp)}: invoice`, file: rpInv.file.name }) }] : []),
      // Lav via Suman, 8 Dec: which notices apply to this application's RP commission
      ...(t.side === 'rp' && (res0.byApp.get(t.app)?.rpUsed?.covering?.length ?? 0) > 0 ? [{ id: 'notices', label: 'Choose notices…', icon: 'edit' as const, onPick: go(() => setPicking(t)) }] : []),
      ...(t.side === 'rp' && groupOf(t.side, t.status) !== 'paid' && t.type !== 'Recovery' && canTick(t) ? [{ id: 'follows', label: 'Follows university line…', icon: 'link' as const, onPick: go(() => setFollowing(t)) }] : []),
      // a kept line outside its month: its due date and hold (Edit goes to the same window)
      ...(uni && t.type !== 'Clawback' && groupOf(t.side, t.status) === 'paid' ? [{ id: 'clawback', label: 'Record clawback', icon: 'minus' as const, onPick: go(() => setClawing(t)) }] : []),
      ...(uni && versionsOf(t.uni).length > 1 ? [{ id: 'version', label: 'Use another terms version…', icon: 'refresh' as const, onPick: go(() => setVersioning(t)) }] : []),
      ...(uni && !(s.withdrawals ?? []).some((w) => w.app === t.app) ? [{ id: 'withdrew', label: 'Student withdrew', icon: 'minus' as const, onPick: go(() => setLeaving(t.app)) }] : []),
      // Jovial, 14 Dec: an RP line Not payable because its claim window ended can be reopened
      ...(t.side === 'rp' && t.claimLapsed && !t.claimReopened && t.nopayWhy?.startsWith(CLAIM_ENDED) ? [{ id: 'reopen', label: 'Reopen claim', icon: 'refresh' as const, onPick: () => (reopenClaim(t.id, who.name), say(`${t.id} reopened: the RP can be asked to invoice it again.`)) }] : []),
      ...(manual.has(t.id) ? [{ id: 'lift-np', label: 'Lift Not payable', icon: 'refresh' as const, onPick: () => (liftNotPayable(t.id, who.name), say(`${t.id}: Not payable lifted.`)) }] : groupOf(t.side, t.status) === 'paid' || !canTick(t) ? [] : [{ id: 'not-payable', label: 'Mark not payable', icon: 'minus' as const, onPick: go(() => setNoPay(t)) }]),
            ...(manualIdOf(t) && !t.frozen
        ? [{ id: 'delete', label: 'Delete line', icon: 'trash' as const, danger: true, onPick: () => (setOpenTx(null), ask(`Delete ${t.id}?`, 'Delete', <p>It was added by hand and isn’t invoiced or requested yet. Deleting it is logged.</p>, () => (deleteManualLine(manualIdOf(t)!, t.id, who.name), say(`${t.id} deleted.`)))) }]
        : []),
    ];
    const app: MenuItem[] = canOpen ? [{ id: 'app', label: 'Open application', icon: 'external', onPick: () => (setOpenTx(null), onOpenApp!(t.app)) }] : [];
    // Jovial, 8 Dec: at the top of the record: Mark verified (the record's own), its invoice, and Add lines
    const top: MenuItem[] = [...(invoice ? [invoice] : []), { id: 'add-lines', label: 'Add lines', icon: 'plus', onPick: apart(() => (setAddSide(t.side), setAddTo(t.app))) }];
    const foot = main.filter((x) => x.id !== invoice?.id);
    return { main, more, app, top, foot, hands: live && !kept && !t.received ? hands : [] };
  };
  /** Jovial, 8 Dec: the three dots: Open, then the line's few actions (five at most, the same for every line). */
  // 15 Dec (Nesil's order): Open, Edit, its invoice, Mark paid, Credit note; then ours that a line's state allows
  // (Reopen claim, Lift Not payable), which are otherwise only in its record
  const DOTS_MORE = ['reopen', 'lift-np'];
  const dotsOf = (t: Tx): MenuItem[] => {
    const m = menuOf(t);
    return [{ id: 'open', label: 'Open', icon: 'eye', onPick: () => setOpenTx(t.id) }, ...m.main, ...m.more.filter((x) => DOTS_MORE.includes(x.id))];
  };

  /** What the Status cell says under the pill, most important first (the table shows the first; all are its title). */
  const statusNotes = (t: Tx) =>
    [
      // Jovial, 3 Dec (R281, R282): a short payment, and an RP line reduced by it
      t.reduced ? reducedWords(t) : '',
      shortWords(t),
      t.heldWhy,
      t.nopayWhy,
      t.statusWhy,
      t.status === TO_RECOVER && !t.requested ? `Taken off ${rpName(t.rp)}’s next invoice request with a ${t.currency} line; after ${s.settings.recoveryChaseDays} days with none, Recoveries to chase (debit note).` : '',
      t.credited && !t.reverses ? `Reversed by credit note ${t.credited}; a new line takes its place` : '',
      t.reverses ? `Credit note: reverses ${t.reverses}` : '',
      t.followsWhy ? `Follows ${t.matches} (moved by ${t.followsWhy})` : '',
      t.forecast ? 'Estimate: the student isn’t enrolled yet' : '',
      t.override && !t.shortPaid && t.override.via !== 'Change amount' && t.override.via !== 'Credit note' ? (t.override.via ? `${t.override.via} by ${t.override.by}` : `Overridden by ${t.override.by}${t.override.reason ? `: ${t.override.reason}` : ""}`) : '',
    ].filter((x): x is string => !!x);
  /** "1 credited", "2 not payable": what the lines that count toward nothing are (N11). */
  const statusCounts = (xs: Tx[]) => [...new Set(xs.map((t) => t.status))].map((st) => `${xs.filter((t) => t.status === st).length} ${st.toLowerCase()}`).join(', ');
  // Jovial, 8 Dec: one pop-up at a time; the record an action came from opens again when the action's window closes
  const anySheet = !!(inv || noPay || paying || short || raising || creditNote || marking || picking || following || keysOf || addTo || leaving || versioning || correcting || writing || clawing || paidOut || over || audOf || back || history || statusOf || editing || preview || peekApp);
  useEffect(() => {
    if (!anySheet && inPane) setInPane(false);
  }, [anySheet]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (keysWith && !(editing || correcting || over)) {
      setKeysOf(null);
      setKeysWith(false);
    }
  }, [editing, correcting, over]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (editRow && !keysOf && !editing && !correcting && !over) {
      setOpenTx(null);
      setEditRow(false);
    }
  }, [keysOf, editing, correcting, over]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!returnTo || anySheet) return;
    const id = returnTo;
    const t0 = window.setTimeout(() => (setOpenTx(id), setReturnTo(null)), 60);
    return () => window.clearTimeout(t0);
  }, [returnTo, anySheet]); // eslint-disable-line react-hooks/exhaustive-deps
  // Jovial and Suman, 8 Dec: closing the record closes the form open inside it too (it used to stay open, hidden, and
  // every action from the three dots after that drew into the closed record, so nothing seemed to happen)
  const closeRecord = () => {
    setOpenTx(null);
    setRecordAt('');
    if (!inPane) return;
    [setNoPay, setPaying, setCreditNote, setMarking, setPicking, setFollowing, setKeysOf, setLeaving, setVersioning, setCorrecting, setWriting, setClawing, setPaidOut, setOver, setAudOf, setBack, setHistory, setStatusOf, setEditing].forEach((f) => (f as (v: null) => void)(null));
    setInPane(false);
  };
  const isCreditLine = (t: Tx) => !!t.reverses || (!!t.invoice && !!s.invoices.find((i) => i.number === t.invoice)?.credit);
  // every action's window; inside an open record (inPane) they draw in place there
  const sheets = (
    <>
      <InvoiceSheet doc={inv} onClose={() => setInv(null)} />
      <NotPayableSheet t={noPay} reasons={s.settings.notPayableReasons ?? []} onClose={() => setNoPay(null)} onDone={(reason) => (markNotPayable([noPay!.id], reason, who.name), say(`${noPay!.id} marked not payable.`), setNoPay(null))} />
      <PaymentSheet
        txs={paying}
        onClose={() => setPaying(null)}
        ask={ask}
        banks={xeroSettings(s).banks}
        taken={takenNos}
        onDone={(paid, less, date, bank, invoice, gross) => {
          const t = paying![0];
          const lessIds = Object.keys(less);
          // Suman, 1 Dec: a line paid less for good isn't paid on its invoice: it's credited in full and invoiced again at what came in
          // Finance, 1 Dec: paid early, so the invoice is raised with Finance's number first
          if (invoice) raiseInvoice(t.uni, paying!.filter((x) => !x.invoice).map((x) => x.id), who.name, invoice);
          const ids = Object.keys(paid).filter((x) => !lessIds.includes(x));
          // what landed in the bank, split between the lines paid on their invoice and those invoiced again
          const all = Object.values(paid).reduce((n, x) => n + x, 0);
          const part = (sum: number) => ({ name: bank.name, got: { amount: roundMoney(all ? (bank.got.amount * sum) / all : 0, bank.got.currency), currency: bank.got.currency } });
          if (ids.length) {
            const amount = roundMoney(ids.reduce((n, x) => n + (paid[x] ?? 0), 0), t.currency);
            // what came in, as the university paid it (including GST where the line has it)
            const came = roundMoney(ids.reduce((n, x) => n + (gross[x] ?? paid[x] ?? 0), 0), t.currency);
            const nPaid = ids.length;
            recordPayment(t.uni, ids, came, t.currency, date, who.name, Object.fromEntries(ids.map((x) => [x, paid[x]])), {}, lessIds.length ? part(amount) : bank, Object.fromEntries(ids.filter((x) => gross[x] != null).map((x) => [x, gross[x]])));
            say(`${invoice ? `Invoice ${invoice} raised. ` : ''}${money(came, t.currency)} from ${t.uniName} recorded into ${bank.name}${nPaid ? `: ${nPaid === 1 && ids.length === 1 ? `${ids[0]} is Paid` : `${nPaid} ${nPaid === 1 ? 'line' : 'lines'} Paid`}` : ''}${lessIds.length ? `. ${lessIds.length === 1 ? 'One line was' : `${lessIds.length} lines were`} paid less: settle ${lessIds.length === 1 ? 'it' : 'them'} next` : ''}.`);
          }
          setPaying(null);
          setTicked([]);
          if (lessIds.length) setShort({ items: paying!.filter((x) => lessIds.includes(x.id)).map((x) => ({ t: x, paid: paid[x.id] ?? 0 })), date, bank: part(lessIds.reduce((n, x) => n + (paid[x] ?? 0), 0)) });
        }}
      />
      <ShortPaymentSheet
        items={short?.items ?? null}
        taken={takenNos}
        ask={ask}
        onClose={() => setShort(null)}
        onDone={(number, why) => {
          const sp = short!;
          const cur = sp.items[0].t.currency;
          const got = roundMoney(sp.items.reduce((n, x) => n + x.paid, 0), cur);
          const out = shortPayment(sp.items.map((x) => ({ tx: x.t.id, invoice: x.t.invoice!, uni: x.t.uni, paid: x.paid })), number, why, sp.date, who.name, cur, sp.bank, extra);
          // R281: the edit path (not exported yet) or the credit path (exported), line by line
          say([out.edited.length ? `${out.edited.join(', ')} edited down to what was paid and recorded Paid, no credit note` : '', out.credits.length ? `${out.credits.join(', ')} credits the original in full; ${number} invoices what came in, recorded Paid` : ''].filter(Boolean).join('. ') + `. ${money(got, cur)} in all; the RP lines shrink in proportion.`);
          setShort(null);
        }}
      />
      <RaiseSheet open={!!raising} title={raising?.title ?? ''} sub={raising?.sub} note={raising?.note} total={raising?.total ?? ''} credits={raising?.credits ?? ''} sentTo={raising?.sentTo ?? ''} reminders={s.settings.reminders?.uniPayment ?? []} days={raising?.days ?? 1} taken={takenNos} go={(n, d, k) => raising?.go(n, d, k)} onClose={() => setRaising(null)} />
      <CreditNoteSheet txs={creditNote} res={res} taken={takenNos} by={who.name} extra={extra} onClose={() => setCreditNote(null)} onDone={(msg) => (say(msg), setCreditNote(null), setTicked([]))} />
      <UniPaidSheet
        txs={marking}
        taken={takenNos}
        onClose={() => setMarking(null)}
        onDone={(invoice, aud) => {
          const pick = marking!;
          const t = pick[0];
          if (invoice) raiseInvoice(t.uni, pick.filter((x) => !x.invoice).map((x) => x.id), who.name, invoice);
          const ids = pick.map((x) => x.id);
          const gross = Object.fromEntries(pick.map((x) => [x.id, owedGross(x)]));
          const came = roundMoney(pick.reduce((n, x) => n + owedGross(x), 0), t.currency);
          recordPayment(t.uni, ids, came, t.currency, todayIso(), who.name, Object.fromEntries(pick.map((x) => [x.id, owedNet(x)])), {}, undefined, gross);
          if (aud != null && came > 0) pick.forEach((x) => enterAudFromXero(x.id, roundMoney((aud * owedGross(x)) / came, 'AUD'), who.name, x.audXero?.aud));
          say(`${invoice ? `Invoice ${invoice} raised. ` : ''}${ids.length === 1 ? `${ids[0]} is Paid` : `${ids.length} lines Paid`}: ${money(came, t.currency)} from ${t.uniName}${aud != null ? `, ${money(aud, 'AUD')} in Xero` : ''}.`);
          setMarking(null);
          setTicked([]);
        }}
      />
      <NoticePickSheet
        t={picking}
        res={res0}
        onClose={() => setPicking(null)}
        onDone={(ids, why) => {
          const t = picking!;
          const names = ids.map((id) => s.notices.find((n) => n.id === id)?.name ?? id).join(', ');
          pickNotices(t.app, ids, names, why, who.name, res0.txs.filter((x) => x.app === t.app && x.side === 'rp').map((x) => x.id));
          say(`${t.app}: ${ids.length ? `${names} ${ids.length === 1 ? 'applies' : 'apply'}` : 'no notice applies'} to the RP commission.`);
          setPicking(null);
        }}
      />
      <FollowsSheet t={following} res={res0} onClose={() => setFollowing(null)} onDone={(uni, reason) => (followUniLine(following!.id, uni, reason, who.name), say(`${following!.id} now follows ${uni}.`), setFollowing(null))} />
      <KeyDetailsSheet app={keysOf} res={res} apps={apps} setApps={setApps} by={who.name} say={say} onClose={() => setKeysOf(null)} />
      <AddLinesSheet
        side={addSide}
        app={addTo}
        res={res}
        by={who.name}
        ask={ask}
        onClose={() => setAddTo(null)}
        onDone={(msg) => {
          say(msg);
          setAddTo(null);
        }}
      />
      <WithdrawSheet
        app={leaving}
        res={res}
        by={who.name}
        ask={ask}
        onClose={() => setLeaving(null)}
        onDone={(msg) => {
          say(msg);
          setLeaving(null);
        }}
      />
      <XeroExportSheet open={xeroOut} res={res0} apps={apps} students={students} by={who.name} say={say} onClose={() => setXeroOut(false)} />
      <BulkWithdrawSheet
        open={bulkOut}
        res={res}
        by={who.name}
        ask={ask}
        onClose={() => setBulkOut(false)}
        onDone={(msg) => {
          say(msg);
          setBulkOut(false);
        }}
      />
      <CorrectSheet
        t={editing}
        ask={ask}
        mode="invoiced"
        onClose={() => setEditing(null)}
        onDone={(amount, why) => {
          const t = editing!;
          editInvoicedLine(t.id, amount, why, money(t.amount, t.currency), who.name);
          setEditing(null);
          say(`${t.id} is now ${money(amount, t.currency)}, on invoice ${t.invoice}.`);
        }}
      />
      {versioning && <VersionSheet t={versioning} ask={ask} by={who.name} onClose={() => setVersioning(null)} onDone={(m) => (setVersioning(null), say(m))} />}
      <CorrectSheet t={correcting} ask={ask} onClose={() => setCorrecting(null)} onDone={(amount, why) => { const t = correcting!; correctLine(t.id, amount, why, money(t.amount, t.currency), who.name); setCorrecting(null); say(`${t.id} corrected to ${money(amount, t.currency)}.`); }} />
      <WriteOffSheet
        t={writing}
        reasons={s.settings.partReasons}
        kinds={xeroSettings(s).writeOffKinds}
        ask={ask}
        onClose={() => (writing0 ? setWriting(null) : setWoQueue((q) => q.slice(1)))}
        onDone={(amount, reason, kind) => {
          writeOff(writing!.id, amount, writing!.currency, reason, who.name, kind);
          say(`${money(amount, writing!.currency)} written off on ${writing!.id} (${kind}).`);
          if (writing0) setWriting(null);
          else setWoQueue((q) => q.slice(1));
        }}
      />
      <ClawbackSheet
        t={clawing}
        already={(s.clawbacks ?? []).filter((c) => c.tx === clawing?.id).reduce((n, c) => n + c.amount, 0)}
        ask={ask}
        onClose={() => setClawing(null)}
        onDone={(amount, reason, date) => {
          recordClawback(clawing!.id, amount, clawing!.currency, reason, date, who.name);
          say(`Clawback of ${money(amount, clawing!.currency)} recorded on ${clawing!.id}. The RP’s share is set against its next payment.`);
          setClawing(null);
        }}
      />
      <PaidSheet
        txs={paidOut}
        onClose={() => setPaidOut(null)}
        ask={ask}
        onDone={(date, paid, ref) => {
          markPaid(paidOut![0].rp, paidOut!.map((x) => x.id), date, who.name, paidOff, paid, ref);
          say(`${paidOut!.length} ${paidOut!.length === 1 ? 'line' : 'lines'} marked paid to ${paidOut![0].rpName}.`);
          setPaidOut(null);
          setTicked([]);
        }}
      />
      <OverrideSheet
        t={over}
        month={overMonth}
        hands={over ? menuOf(over).hands : []}
        onClose={() => setOver(null)}
        onSave={(o, was, now) => {
          const t = over!;
          // Jovial, 8 Dec: Change status is part of Edit (before the line is invoiced)
          const st = !overMonth && o.status ? o.status : null;
          const rest = { ...o, ...(st ? { status: null } : {}) };
          const other = rest.amount != null || rest.due != null || rest.gst != null || rest.txDate != null || rest.fee != null || !!overMonth;
          if (st) setLineStatus(t.id, st, t.status, o.reason || 'Edited', who.name);
          if (other) overrideLine(t.id, { ...rest, ...(overMonth ? { month: overMonth } : {}) }, was, now, who.name);
          say(overMonth ? `${t.id} edited in place (this month).` : st && !other ? `${t.id}: status set to ${st}.` : `${t.id} saved.`);
          setOver(null);
        }}
      />
      <AudSheet
        t={audOf}
        onClose={() => setAudOf(null)}
        onSave={(aud) => {
          enterAudFromXero(audOf!.id, aud, who.name, audOf!.audXero?.aud);
          say(`${audOf!.id}: AUD saved, ${money(aud, 'AUD')}. It replaces the converted amount and won’t change with Admin’s rates.`);
          setAudOf(null);
        }}
      />
      <SendBack
        open={!!back}
        file={s.rpInvoices.find((i) => i.id === back)?.file.name ?? ''}
        reasons={s.settings.sendBackReasons ?? []}
        onClose={() => setBack(null)}
        onSend={(reason) => {
          const i = s.rpInvoices.find((x) => x.id === back)!;
          sendBackRpInvoice(i.id, reason, who.name);
          say(`${i.file.name} sent back to ${rpName(i.rp)}.`);
          setBack(null);
        }}
      />
      <HistorySheet t={history} onClose={() => setHistory(null)} />
      <StatusSheet t={statusOf} options={statusOf ? handStatuses(statusOf.side) : []} onClose={() => setStatusOf(null)} onSave={(status, why) => { const t = statusOf!; if (setLineStatus(t.id, status, t.status, why, who.name)) say(`${t.id}: status set to ${status}.`); setStatusOf(null); }} />
    </>
  );
  return (
    <div className={windowOnly ? 'clines-host' : onlyApp ? 'clines clines--app' : 'ipage clines'}>
      {!onlyApp && !windowOnly && !asPage && (
      <PageHead title="Commission lines" lead="Every transaction GSP gets from universities and pays to RPs. The work on them is in My work.">
        {/* UI review, 8 Dec (C4): an action's name, on the title row; the two exports under one Export menu */}
        <Button variant="secondary" iconLeft={<Icon name="upload" size={18} />} onClick={() => setBulkOut(true)}>
          Upload withdrawals
        </Button>
        <MoreMenu
          id="clines-export"
          label="Export"
          text="Export"
          icon="download"
          size="md"
          items={[
            { id: 'csv', label: 'Export CSV', icon: 'download', note: 'The lines shown, with the columns you pick', onPick: exportCsv },
            { id: 'xero', label: 'Export for Xero', icon: 'download', note: 'Sales and Bills files for Xero', onPick: () => setXeroOut(true) },
          ]}
        />
      </PageHead>
      )}
      {!onlyApp && !windowOnly && (
        <ExportSheet
          open={exporting}
          onClose={() => setExporting(false)}
          title="Download commission lines"
          noun={['line', 'lines']}
          rows={shown}
          columns={exportCols}
          groups={[...new Set(exportCols.map((c) => c.group))]}
          initial={exportCols.map((c) => c.key)}
          remember="gsp-clines-export"
          fileName={`commission-lines-${todayIso()}.csv`}
          onDone={exported}
        />
      )}

      {/* Jovial, 8 Dec: no All lines / Tiers to unlock tabs (Tiers to unlock is phase 2): the lines show at once */}
      {page === 'lines' && !windowOnly && !asPage && (
        <>
      {/* UI review, 8 Dec (C2): which lines is a segmented switch (kept, 15 Dec) */}
      <div className="clines__switch clines__seg" role="group" aria-label="Lines">
        {(['uni', 'rp'] as Side[]).map((k) => (
          <button key={k} type="button" className="clines__segb" aria-pressed={side === k} onClick={() => (setV(blankView(k)))}>
            {k === 'uni' ? 'Universities' : 'RPs'} <span className="num">{res.txs.filter((t) => t.side === k).length}</span>
          </button>
        ))}
      </div>

      <section className={`card stable${onlyApp ? '' : ' cln'}`} aria-labelledby="clines-count">
        {/* 15 Dec (Nesil's layout): the stages as tiles in the card, each with its count and its share of the lines */}
        {!onlyApp && (
          <div className="cln-pipe" role="group" aria-label="Status">
            {LINE_TABS.map((k) => {
              const n = tabCount(k.key);
              const share = allN ? n / allN : 0;
              return (
                <div key={k.key} className={`cln-pipe__cell ${k.key === 'all' ? 'cln-pipe__cell--all' : ''}`}>
                  <button type="button" id={`clines-stage-${k.key}`} className={`cln-stage cln-stage--${STAGE_TONE[k.key] ?? 'all'}`} aria-pressed={v.tab === k.key} onClick={() => set({ tab: k.key })}>
                    <span className="cln-stage__top">
                      <span className="cln-stage__dot" aria-hidden="true" />
                      <span className="cln-stage__label">{side === 'uni' ? k.label : k.rpLabel}</span>
                    </span>
                    <span className="cln-stage__n num">{n}</span>
                    <span className="cln-stage__bar" aria-hidden="true">
                      <span style={{ width: `${Math.round(share * 100)}%` }} />
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
        <div className="stools cln-tools">
          {!onlyApp && (
          // Jovial, 8 Dec: the four used most, then More filters for the rest; 15 Dec: on one row, as Nesil's
          <div className="cln-filters">
            <label className="ssearch cln-search">
              <Icon name="search" size={18} />
              <span className="vh">Search lines</span>
              <input id="clines-q" type="search" placeholder="Student, GSP ID, line or invoice" value={v.q} onChange={(e) => set({ q: e.target.value })} />
            </label>
            <Filter id="clines-who" label={side === 'uni' ? 'Universities' : 'RPs'} all={side === 'uni' ? 'All universities' : 'All RPs'} value={v.who} options={whoOptions} labels={side === 'uni' ? uniName : rpName} onChange={(who) => set({ who })} search />
            {/* Jovial, 16 Dec: Universities side, the institution partners the universities belong to (one invoice per partner) */}
            {side === 'uni' && ipOptions.length > 0 && <Filter id="clines-ip" label="Institution partners" all="All institution partners" value={v.ips ?? []} options={ipOptions} labels={(id) => ipName(id) || id} onChange={(x) => set({ ips: x })} search />}
            {/* Suman, 8 Dec: the other side in view too (an RP's students at some universities, or the reverse) */}
            <Filter id="clines-other" label={side === 'uni' ? 'RPs' : 'Universities'} all={side === 'uni' ? 'All RPs' : 'All universities'} value={v.others ?? []} options={otherOptions} labels={side === 'uni' ? rpName : uniName} onChange={(x) => set({ others: x })} search />
            <Filter id="clines-status" label="Statuses" all="All statuses" value={v.statuses} options={STATUSES_OF[side]} onChange={(statuses) => set({ statuses })} />
            <Filter id="clines-intake" label="Intakes" all="All intakes" value={v.intakes ?? []} options={intakeOptions} onChange={(x) => set({ intakes: x })} />
            {/* UI review, 8 Dec (C3): the rest of the filters in a pop-over under More filters, so the toolbar stays one row */}
            <span className="clines__morewrap cln-mf">
              <button type="button" id="clines-more" className={`aadv__toggle cln-mf__btn ${advN ? 'is-set' : ''}`} aria-expanded={advOpen} aria-controls="clines-adv" onClick={() => setAdvOpen((x) => !x)}>
                <Icon name="sliders" size={18} />
                More filters
                {advN > 0 && <span className="aadv__n num">{advN}</span>}
              </button>
              {advOpen && (
                <div className="cln-mf__pop" id="clines-adv" role="group" aria-label="More filters" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setAdvOpen(() => false); document.getElementById('clines-more')?.focus(); } }}>
                  <div className="cln-mf__grid">
                    <Filter id="clines-region" label="Sales regions" all="All regions" value={v.regions} options={regions} onChange={(regions) => set({ regions })} />
                    {bdmOptions.length > 0 && <Filter id="clines-bdm" label="BDMs" all="All BDMs" value={v.bdms ?? []} options={bdmOptions} onChange={(x) => set({ bdms: x })} search />}
                    <Filter id="clines-type" label="Types" all="All types" value={v.types} options={TX_TYPES} onChange={(types) => set({ types })} />
                    {promoOptions(res.txs, side).length > 0 && <Filter id="clines-promo" label="Promotions" all="All promotions" value={v.promos ?? []} options={promoOptions(res.txs, side)} onChange={(x) => set({ promos: x })} search />}
                    {side === 'rp' && mpOptions(res.txs).length > 0 && <Filter id="clines-mp" label="Master partners" all="All master partners" value={v.mps ?? []} options={mpOptions(res.txs)} labels={rpName} onChange={(x) => set({ mps: x })} search />}
                    <div className="ifilter ifilter--one">
                      <SelectInput id="clines-review" aria-label="Review" aria-describedby={v.review?.[0] === REVIEW_STATES[0] ? 'clines-review-hint' : undefined} value={v.review?.[0] ?? ''} onChange={(e) => set({ review: e.target.value ? [e.target.value] : [] })}>
                        <option value="">{REVIEW_ALL}</option>
                        {REVIEW_STATES.map((x) => (
                          <option key={x} value={x}>
                            {x}
                          </option>
                        ))}
                      </SelectInput>
                    </div>
                    {side === 'rp' && <Filter id="clines-applied" label="Terms applied" all="All terms" value={v.applied ?? []} options={appliedOptions(s)} onChange={(x) => set({ applied: x })} search />}
                  </div>
                  <div className="cln-mf__dates" role="group" aria-labelledby="clines-due-k">
                    <span className="cln-mf__k" id="clines-due-k">Due between</span>
                    <DateInput id="clines-from" aria-label="Due from" value={v.from} max={v.to || undefined} onChange={({ target: { value: from } }) => set({ from })} />
                    <span className="cln-mf__and">and</span>
                    <DateInput id="clines-to" aria-label="Due to" value={v.to} min={v.from || undefined} onChange={({ target: { value: to } }) => set({ to })} />
                  </div>
                  <div className="cln-mf__foot">
                    {advN > 0 && (
                      <button type="button" className="cln-linkbtn" onClick={() => set({ regions: [], bdms: [], types: [], promos: [], mps: [], review: [], applied: [], from: '', to: '' })}>
                        Clear these
                      </button>
                    )}
                    <Button size="sm" id="clines-mf-done" onClick={() => (setAdvOpen(() => false), document.getElementById('clines-more')?.focus())}>
                      Done
                    </Button>
                  </div>
                </div>
              )}
            </span>
            {filtered && (
              <button type="button" className="cln-linkbtn cln-clear" onClick={clear}>
                Clear filters
              </button>
            )}
          </div>
          )}
          {only && (
            <div className="apps-only" role="status" id="clines-only">
              <span className="chip">
                {`From the dashboard: ${only.title} · ${only.ids.size.toLocaleString('en-GB')} ${only.ids.size === 1 ? 'line' : 'lines'}`}
                <button type="button" className="chip__x" aria-label="Clear: show every line" onClick={() => setOnly(null)}>
                  <Icon name="close" size={14} />
                </button>
              </span>
            </div>
          )}
          {/* our totals per currency stay, on the count line under the filters */}
          <p className="stools__count cln-count" id="clines-count" role="status">
            <span className="cln-count__n">
              <span className="num">{shown.length}</span> {shown.length === 1 ? 'line' : 'lines'}
            </span>
            {shown.some(canTick) ? (
              <span className="clines__tots" aria-label={`Totals: ${totalsText(sumBy(shown.filter(canTick)))}`}>
                {Object.entries(sumBy(shown.filter(canTick)))
                  .sort(([x], [y]) => x.localeCompare(y))
                  .map(([c, n]) => (
                    <span key={c} className="clines__tot cln-tot">
                      {money(n, c)}
                    </span>
                  ))}
              </span>
            ) : shown.length ? <span className="cmuted">{statusCounts(shown)} · nothing owed on {shown.length === 1 ? 'it' : 'them'}</span> : null}
          </p>
          {/* QA r3b (S3): what To review means, said where it's picked; Jovial, 3 Dec: from Commission settings */}
          {!onlyApp && v.review?.[0] === REVIEW_STATES[0] && (
            <p className="stools__hint" id="clines-review-hint">
              To review: {reviewText(side, reviewDays)} (Commission settings), past the visa stage, whose application Finance hasn’t verified yet.
            </p>
          )}
        </div>

        {sel.length > 0 && (
          <div className="iw-bulk cln-bulk clines__acts" role="status">
            <span className="cln-bulk__n">
              <span className="num">{sel.length}</span> ticked · <span className="num">{totalsText(sumBy(sel))}</span>
            </span>
            <span className="cln-bulk__acts">
              {side === 'uni' ? (
                <>
                  <Button size="sm" disabled={!raise} onClick={() => doRaise()}>
                    {sel.some(beforeEarned) ? 'Raise invoice early' : 'Raise invoice'}
                  </Button>
                  <Button size="sm" variant="secondary" disabled={!record} onClick={() => setMarking(sel)}>
                    Mark paid
                  </Button>
                  <Button size="sm" variant="secondary" disabled={!canCreditNote(sel, payerOf, res0)} onClick={() => setCreditNote(sel)}>
                    Credit note
                  </Button>
                </>
              ) : (
                <>
                  <Button size="sm" disabled={!request} onClick={() => doRequest()}>
                    Request invoice
                  </Button>
                  <Button size="sm" variant="secondary" disabled={!pay} onClick={() => startPay()}>
                    Mark paid
                  </Button>
                </>
              )}
              <button type="button" className="cln-linkbtn" onClick={() => setTicked([])}>
                Clear
              </button>
            </span>
            {bulkHint && <span className="cln-bulk__hint">{bulkHint}</span>}
          </div>
        )}

        {shown.length && !onlyApp ? (
          // QA round 3 (S2): the table fits 1440 with Status in view; 15 Dec: Nesil's columns, our Invoice after
          // University and course
          <div className="stab-wrap">
            <table className={`itab cln-tab cln-tab--${side}`}>
              <colgroup>
                <col className="cln-c-tick" />
                <col className="cln-c-line" />
                <col className="cln-c-stu" />
                <col className="cln-c-who" />
                <col className="cln-c-inv" />
                <col className="cln-c-amt" />
                <col className="cln-c-due" />
                <col className="cln-c-st" />
                <col className="cln-c-act" />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col" className="cln-tick">
                    <Checkbox id="clines-all" checked={pg.rows.some(canTick) && pg.rows.filter(canTick).every((t) => ticked.includes(t.id))} onChange={(on) => setTicked(on ? [...new Set([...ticked, ...pg.rows.filter(canTick).map((t) => t.id)])] : ticked.filter((x) => !pg.rows.some((t) => t.id === x)))}>
                      <span className="vh">Tick every line on this page</span>
                    </Checkbox>
                  </th>
                  <th scope="col">Line</th>
                  <th scope="col">Student</th>
                  <th scope="col">{side === 'uni' ? 'University and course' : 'RP and course'}</th>
                  <th scope="col">{side === 'uni' ? 'Invoice' : 'RP invoice'}</th>
                  {/* UI review, 8 Dec (C6): one Amount column; the total with GST under it where there is GST */}
                  <th scope="col">Amount</th>
                  {/* Suman, 8 Dec: the transaction date in the list; UI review, 8 Dec (C1): under the due date */}
                  <th scope="col">Due and dated</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="vh">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map((t) => {
                  const canOpen = !!onOpenApp && apps.some((a) => a.id === t.app);
                  const txDate = txDateOf(t, s);
                  const notes = statusNotes(t);
                  const sent = side === 'uni' && t.invoice ? s.invoices.find((i) => i.number === t.invoice)?.sent : undefined;
                  const kind = typeOf(t);
                  const late = LATE.includes(t.status);
                  const inv = side === 'uni' ? t.invoice : t.bill;
                  return (
                    <tr key={t.id} className={[ticked.includes(t.id) ? 'is-ticked' : '', recordClass(t.status)].filter(Boolean).join(' ')}>
                      <td className="cln-tick">
                        {canTick(t) && (
                          <Checkbox id={`clines-t-${t.id}`} checked={ticked.includes(t.id)} onChange={(on) => setTicked((x) => (on ? [...x, t.id] : x.filter((y) => y !== t.id)))}>
                            <span className="vh">Tick {t.id}</span>
                          </Checkbox>
                        )}
                      </td>
                      <td className="td-line">
                        <button type="button" className="cln-id iw-strong num" aria-label={`Open ${t.id}`} onClick={() => setOpenTx(t.id)}>
                          {t.id}
                        </button>
                        {/* QA r3b (N3): the line's type, then its study period ("Year 1, S2"), the promotion's pill under them */}
                        <span className="cln-sub clines__kind" title={`${kindOf(t)}: ${t.what}`}>
                          {kind === TX_TYPES[0] ? kind : <span className="cln-tag">{kind}</span>}
                          {periodOf(t) && <span className="clines__period"> · {periodOf(t)}</span>}
                        </span>
                        {verifiedApps.has(t.app) && (
                          <span className="cln-ver">
                            <Icon name="checkCircle" size={14} />
                            {REVIEW_STATES[1]}
                          </span>
                        )}
                        {t.promo && (
                          <span className="dpill dpill--uni clines__promo" title={`Worked out on ${t.promo}`}>
                            {t.promo}
                          </span>
                        )}
                      </td>
                      <td className="td-stu">
                        <span className="cln-strong" title={t.student}>{t.student}</span>
                        {/* Q16 (Jovial, 8 Dec): the application ID on its own line, never cut */}
                        {t.app ? (
                          <button type="button" className="cln-app cln-link num" onClick={() => (canOpen ? onOpenApp!(t.app) : setPeekApp(t.app))}>
                            {t.app}
                          </button>
                        ) : null}
                      </td>
                      <td className="td-uni">
                        <span className="cln-strong">{side === 'uni' ? t.uniName : t.rpName}</span>
                        {(() => {
                          const sub = t.mp ? `Master partner, via ${t.viaRpName ?? ''}` : side === 'rp' ? `${t.uniName}${t.course ? ` · ${t.course}` : ''}` : t.course || '—';
                          return <span className="cln-sub cln-clamp" title={sub}>{sub}</span>;
                        })()}
                      </td>
                      <td className="td-inv" data-k={side === 'uni' ? 'Invoice' : 'RP invoice'}>
                        {inv ? <span className="cln-inv num">{inv}</span> : <span className="cl-muted">Not invoiced</span>}
                        {sent && <span className="cln-sub">Sent to {sent.to}</span>}
                      </td>
                      <td className="td-amt">
                        <span className="num cln-money">{money(t.amount, t.currency)}</span>
                        {!!t.gst && <span className="cln-sub num" title={`GST ${money(t.gst, t.currency)}`}>incl. GST {money(roundMoney(t.amount + t.gst, t.currency), t.currency)}</span>}
                      </td>
                      <td className="td-due" data-k="Due">
                        {isCreditLine(t) ? (
                          <span className="cl-muted cln-date">—</span>
                        ) : side === 'uni' && !t.invoice ? (
                          <span className="cl-muted cln-date" title="Due once it’s invoiced">Not set yet</span>
                        ) : t.due ? (
                          <span className={`num cln-date ${late ? 'cln-late' : ''}`}>{dayText(t.due)}</span>
                        ) : (
                          <span className="cl-muted cln-date">Not set yet</span>
                        )}
                        <span className="cln-sub cln-date">{txDate ? `Dated ${dayText(txDate)}` : 'Not dated yet'}</span>
                        {side === 'uni' && !t.invoice && t.claimEnds && <span className="cln-sub">Invoice by {dayText(t.claimEnds)}</span>}
                      </td>
                      <td className="clines__st td-st">
                        {/* UI review, 8 Dec (C5): what's behind the status in a tip on an (i), never a cut sentence */}
                        <span className="cln-st">
                          <StatusPill s={t.status} />
                          {notes.length > 0 && (
                            <span className="cln-info clines__why" tabIndex={0} role="note" aria-label={notes.join('. ')} data-tip={notes.join('\n')}>
                              <Icon name="info" size={16} />
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="cln-acts">
                        <MoreMenu id={`clines-m-${t.id}`} label={`More for ${t.id}`} items={dotsOf(t)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : shown.length ? (
          // Jovial, 8 Dec: an application's lines, one short row each: the working, terms and calculation ID are in the
          // line's record (Working tab); GST shows under the amount, only where there is some
          <div className="stab-wrap">
            <table className="itab clines-app">
              <thead>
                <tr>
                  <th scope="col" className="iw-tick">
                    <Checkbox id="clines-all" checked={pg.rows.some(canTick) && pg.rows.filter(canTick).every((t) => ticked.includes(t.id))} onChange={(on) => setTicked(on ? [...new Set([...ticked, ...pg.rows.filter(canTick).map((t) => t.id)])] : ticked.filter((x) => !pg.rows.some((t) => t.id === x)))}>
                      <span className="vh">Tick every line on this page</span>
                    </Checkbox>
                  </th>
                  <th scope="col">Line</th>
                  <th scope="col">{side === 'uni' ? 'Invoice' : 'Bill'} and date</th>
                  <th scope="col" className="ctab__num">
                    Amount
                  </th>
                  <th scope="col">Status and due</th>
                  <th scope="col">
                    <span className="vh">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map((t) => {
                  const notes = statusNotes(t);
                  const total = side === 'uni' ? totalOf(t) : '';
                  return (
                    <tr key={t.id} className={[ticked.includes(t.id) ? 'is-ticked' : '', recordClass(t.status)].filter(Boolean).join(' ')}>
                      <td className="iw-tick">
                        {canTick(t) && (
                          <Checkbox id={`clines-t-${t.id}`} checked={ticked.includes(t.id)} onChange={(on) => setTicked((x) => (on ? [...x, t.id] : x.filter((y) => y !== t.id)))}>
                            <span className="vh">Tick {t.id}</span>
                          </Checkbox>
                        )}
                      </td>
                      <td className="clines-app__what">
                        <button type="button" className="btn btn--link iw-strong num" aria-label={`Open ${t.id}`} onClick={() => setOpenTx(t.id)}>{t.id}</button>
                        <span className="iw-sub clines-app__type">{t.type}</span>
                        <span className="iw-sub">{t.what}</span>
                      </td>
                      <td className="num iw-nowrap">
                        {(side === 'uni' ? t.invoice : t.bill) ?? <span className="cmuted">Not invoiced</span>}
                        {txDateOf(t, s) && <span className="iw-sub">{dayText(txDateOf(t, s))}</span>}
                      </td>
                      <td className="num ctab__num">
                        <span className="iw-nowrap">{money(t.amount, t.currency)}</span>
                        {!!t.gst && <span className="iw-sub iw-nowrap">{`+ GST ${money(t.gst, t.currency)}`}</span>}
                        {!!t.gst && total !== '' && <span className="iw-sub iw-nowrap">{`= ${money(total as number, t.currency)}`}</span>}
                      </td>
                      <td>
                        <StatusPill s={t.status} />
                        {!isCreditLine(t) && t.due && <span className="iw-sub iw-nowrap">Due {dayText(t.due)}</span>}
                        {notes[0] && <span className="iw-sub clines-app__note" title={notes.join('\n')}>{notes[0]}</span>}
                      </td>
                      <td className="iw-acts">
                        <MoreMenu id={`clines-m-${t.id}`} label={`More for ${t.id}`} items={dotsOf(t)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="snone">
            <p className="snone__title">No lines here</p>
            <p className="snone__text">{filtered ? 'Try another search, or clear the filters.' : 'Lines show once a student enrols.'}</p>
            {filtered && (
              <button type="button" className="btn btn--secondary btn--sm" onClick={clear}>
                Clear filters
              </button>
            )}
          </div>
        )}
        <Pager pg={pg} what="lines" />
      </section>
        </>
      )}

      {(!inPane || !openTx) && sheets}
      <LineRecord asPage={asPage} onOpenLine={asPage ? setOpenTx : undefined} pane={inPane && openTx ? <SheetInline>{sheets}</SheetInline> : null} keysOpen={inPane && !!keysOf && keysOf === res0.byId.get(openTx ?? '')?.app} top={(t) => menuOf(t).top} id={openTx} res={res0} apps={apps} students={students} who={who} say={say} onClose={closeRecord} onOpenApp={onOpenApp && apps.some((a) => a.id === res0.byId.get(openTx ?? '')?.app) ? (app) => (setOpenTx(null), onOpenApp(app)) : undefined} main={(t) => menuOf(t).foot}
        more={(t) => menuOf(t).more}
        focus={recordAt}
        rpInvoice={{
          preview: (i) => (asPage ? null : (setReturnTo(openTx), setOpenTx(null)), setPreview({ name: `${rpName(i.rp)}: invoice`, file: i.file.name })),
          accept: (i) => (acceptRpInvoice(i.id, who.name), say(`${i.file.name} approved: its ${i.txs.length === 1 ? 'line is' : `${i.txs.length} lines are`} Approved, to pay. ${rpName(i.rp)} is told.`)),
          sendBack: (i) => (setInPane(true), setBack(i.id)),
        }} onPeekApp={onlyApp ? undefined : setPeekApp} />
      {preview && <PreviewSheet d={preview} open onClose={() => setPreview(null)} />}
      {peekApp && (() => {
        const first = res.txs.find((x) => x.app === peekApp);
        return (
          <Sheet open onClose={() => setPeekApp(null)} center expandable className="iform" title={`${peekApp}${first ? ` · ${first.student}` : ''}`} sub={first ? `${first.uniName} · ${first.course}${first.intake ? ` · ${first.intake}` : ''} · ${first.rpName}` : undefined}>
            <p className="cmuted">This application’s commission record: every line on it, University → GSP and GSP → RP, with how each is worked out.</p>
            <Lines apps={apps} students={students} who={who} say={say} onlyApp={peekApp} />
          </Sheet>
        );
      })()}
      {dialog}
    </div>
  );
}

/**
 * QA round 3 (S1, S4): the line window keeps itself open while an action's sheet opens over it, and shows the result in
 * place. It leaves out what it already shows: the line itself, its log (History) and its application (a link at the top).
 */
/** Finance, 1 Dec: a university line paid before it was invoiced (Expected or Ready to invoice, the student enrolled). */
/** E33: a line not yet at its earned date (its trigger is still ahead). */
const beforeEarned = (t: Tx) => t.status !== READY_UNI && (RAISE_FROM as readonly string[]).includes(t.status);
const canPayEarly = (t: Tx) => t.side === 'uni' && !t.invoice && !t.forecast && t.amount > 0 && !t.adjusts && (PAY_EARLY_FROM as readonly string[]).includes(t.status);
type AskFn = ReturnType<typeof useAsk>['ask'];
/** 15 Dec (Nesil's tiles): each stage's colour: grey not ready, orange GSP's move, blue with the other side, green paid. */
const STAGE_TONE: Record<string, string> = { estimate: 'grey', ready: 'you', invoiced: 'uni', paid: 'ok', all: 'all' };

function Foot({ onClose, label, onGo }: { onClose: () => void; label: string; onGo: () => void }) {
  return (
    <div className="asf">
      <div className="asf__acts">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={onGo}>{label}</Button>
      </div>
    </div>
  );
}

/**
 * Record payment (Jovial, 10 Nov, Q44): what came in for each line (its outstanding amount to start with) and the day,
 * then asked. A line paid less is settled for what came in next (Paid less: edited down, or credited and invoiced again;
 * Jovial, 8 Dec, Q31: there's no Part paid), and its RP line is ready for its share of what came in.
 */
function PaymentSheet({ txs, onClose, onDone, ask, banks, taken }: { txs: Tx[] | null; onClose: () => void; onDone: (paid: Record<string, number>, less: Record<string, number>, date: string, bank: { name: string; got: { amount: number; currency: string } }, invoice: string | undefined, gross: Record<string, number>) => void; ask: AskFn; banks: BankAccount[]; taken: string[] }) {
  // QA round 3 (B4): Finance types what came in for each line as the university paid it: including GST where the line
  // has GST. It's kept before GST too (the line's share of it), which is what the line, its RP line and Xero work on.
  const [paid, setPaid] = useState<Record<string, number | null>>({});
  // Finance, 1 Dec: an early payment (the line Expected or Ready to invoice) still needs its invoice number for Xero
  const [invNo, setInvNo] = useState('');
  // R202 (27 Nov): the bank account it landed in, and what landed there in that account's currency
  const [bank, setBank] = useState('');
  const [got, setGot] = useState<number | null>(null);
  const [date, setDate] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setPaid(Object.fromEntries((txs ?? []).map((t) => [t.id, owedGross(t)])));
    setDate(todayIso());
    setTried(false);
    const c0 = txs?.[0]?.currency;
    setBank(banks.find((b) => b.currency === c0)?.name ?? '');
    setGot(null);
    setInvNo('');
  }, [txs]); // eslint-disable-line react-hooks/exhaustive-deps
  const early = (txs ?? []).filter((t) => !t.invoice);
  const invFull = withPrefix(invNo, commState().settings.invPrefix);
  const cur = txs?.[0]?.currency ?? '';
  const bk = banks.find((b) => b.name === bank);
  const total = roundMoney((txs ?? []).reduce((n, t) => n + (paid[t.id] ?? 0), 0), cur);
  const landed = got ?? (bk && bk.currency === cur ? total : null);
  const anyGst = (txs ?? []).some((t) => !!t.gst);
  // Suman, 18 Nov: Finance doesn't keep part payments; a line paid less is credited in full and invoiced again at what came in
  const isLess = (t: Tx) => (paid[t.id] ?? 0) < owedGross(t) - 0.005;
  const lineErr = (t: Tx) => {
    const v = paid[t.id];
    // R202: a difference credited on a credit note (a minus line) is settled at its amount, with the payment it nets from
    if (t.amount < 0) return v === null || v === undefined || Number.isNaN(v) || Math.abs(v - owedGross(t)) > 0.005 ? `A credit: ${money(owedGross(t), t.currency)}.` : null;
    if (v === null || v === undefined || Number.isNaN(v) || v < 0) return 'Enter what came in (0 or more).';
    if (v > owedGross(t) + 0.005) return `More than the ${money(owedGross(t), t.currency)} still owed${t.gst ? ' including GST' : ''}.`;
    return null;
  };
  const err = { lines: (txs ?? []).some(lineErr) ? 'Check each line.' : null, date: !date ? 'Choose the date.' : date > todayIso() ? 'It can’t be in the future.' : null, bank: !bk ? 'Choose the bank account it landed in.' : null, inv: !early.length ? null : !invNo.trim() ? 'Enter the invoice number.' : taken.includes(invFull) ? 'That number is already used.' : null, got: landed === null || Number.isNaN(landed) || landed <= 0 ? `Enter what landed, in ${bk?.currency ?? 'its currency'}.` : null };
  const go = () => {
    setTried(true);
    if (err.lines || err.date || err.bank || err.got || err.inv || !txs) return;
    const less = txs.filter((t) => isLess(t));
    const full = txs;
    const net = Object.fromEntries(full.map((t) => [t.id, netOf(t, paid[t.id] ?? 0)]));
    const body = (
      <p>
        {full.length - less.length ? `${full.length - less.length} ${full.length - less.length === 1 ? 'line becomes' : 'lines become'} Paid, and the matching RP lines Ready to request.` : ''}
        {less.length ? ` ${less.length} paid less, and no more is coming: next, ${less.length === 1 ? 'it’s' : 'they’re'} settled for what came in (edited down if not yet exported to Xero, else a credit note and new invoice).` : ''} Into {bank} ({money(landed ?? 0, bk?.currency ?? cur)} landed).
        {early.length ? ` Paid early: invoice ${invFull} is raised for ${early.length === 1 ? 'it' : `these ${early.length} lines`} first, and goes to Xero in the next Export for Xero.` : ''}
      </p>
    );
    ask(`Record ${money(total, cur)}${anyGst ? ' (including GST)' : ''} received from ${txs[0].uniName} on ${dayText(date)}?`, 'Record payment', body, () =>
      onDone(
        net,
        Object.fromEntries(less.map((t) => [t.id, roundMoney(owedNet(t) - net[t.id], cur)])),
        date,
        { name: bank, got: { amount: roundMoney(landed ?? 0, bk?.currency ?? cur), currency: bk?.currency ?? cur } },
        early.length ? invFull : undefined,
        Object.fromEntries(full.filter((t) => !!t.gst).map((t) => [t.id, roundMoney(paid[t.id] ?? 0, cur)])),
      ),
    );
  };
  const owedText = (t: Tx) => (t.gst ? `${money(owedGross(t), t.currency)} including GST (${money(owedNet(t), t.currency)} + GST ${money(roundMoney(owedGross(t) - owedNet(t), t.currency), t.currency)})` : money(owedNet(t), t.currency));
  return (
    <Sheet open={!!txs} onClose={onClose} center expandable className="iform" title="Record payment" sub={txs ? `${txs.length} ${txs.length === 1 ? 'line' : 'lines'} from ${txs[0].uniName}: ${money(total, cur)} received${anyGst ? ', including GST' : ''}` : undefined} footer={<Foot onClose={onClose} label="Record payment" onGo={go} />}>
      <div className="iform__grid">
        {(txs ?? []).map((t) => (
          <div key={t.id} className="iform__wide cpay__line">
            <Field id={`cpay-${t.id}`} label={`${t.id} · ${t.student}${t.invoice ? ` · invoice ${t.invoice}` : ''}: received (${t.currency}${t.gst ? ', including GST' : ''})`} required error={tried ? lineErr(t) : null} hint={isLess(t) ? (shortPathOf(commState(), t.id) === 'edit' ? 'Paid less: not in an Export for Xero yet, so the line is edited down to what came in, next. No credit note.' : 'Paid less: already exported to Xero, so it’s credited in full and invoiced again at what came in, next.') : `Still owed: ${owedText(t)}`}>
              <TextInput id={`cpay-${t.id}`} inputMode="decimal" value={numText(paid[t.id] ?? null)} invalid={tried && !!lineErr(t)} onChange={(e) => setPaid((x) => ({ ...x, [t.id]: numOf(e.target.value) }))} />
            </Field>
          </div>
        ))}
        {early.length > 0 && (
          <Field id="cpay-inv" label="Invoice number" required error={tried ? err.inv : null} className="iform__wide" hint={`Paid early: ${early.map((t) => t.id).join(', ')} ${early.length === 1 ? 'isn’t' : 'aren’t'} invoiced yet. Finance’s number for the invoice; it’s raised first and goes to Xero in the next Export for Xero.`}>
            <TextInput id="cpay-inv" value={invNo} invalid={tried && !!err.inv} onChange={(e) => setInvNo(e.target.value)} />
          </Field>
        )}
        <Field id="cpay-date" label="Date received" required error={tried ? err.date : null}>
          <DateInput id="cpay-date" value={date} invalid={tried && !!err.date} onChange={({ target: { value: v } }) => setDate(v)} />
        </Field>
        <Field id="cpay-bank" label="Bank account" required error={tried ? err.bank : null} hint="Where the money landed. Money that can’t be matched to lines yet stays in Suspense in Xero.">
          <SelectInput id="cpay-bank" value={bank} placeholder="Choose the bank account" invalid={tried && !!err.bank} onChange={(e) => (setBank(e.target.value), setGot(null))}>
            {banks.map((b) => (
              <option key={b.name} value={b.name}>
                {b.name} ({b.code}, {b.currency})
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field id="cpay-got" label={`Amount that landed${bk ? ` (${bk.currency})` : ''}`} required error={tried ? err.got : null} hint={bk && bk.currency !== cur ? `In ${bk.currency}; the exchange difference stays in Xero.` : 'The total, unless the bank took a fee.'}>
          <TextInput id="cpay-got" inputMode="decimal" value={numText(landed)} invalid={tried && !!err.got} onChange={(e) => setGot(numOf(e.target.value))} />
        </Field>
      </div>
    </Sheet>
  );
}

/** Correct a line entered by hand (19 Nov): the right amount and why; the line itself changes, logged old and new. */
function CorrectSheet({ t, onClose, onDone, ask, mode = 'hand' }: { t: Tx | null; onClose: () => void; onDone: (amount: number, why: string) => void; ask: AskFn; mode?: 'hand' | 'invoiced' }) {
  const [amount, setAmount] = useState<number | null>(null);
  const [why, setWhy] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setAmount(t ? t.amount : null);
    setWhy('');
    setTried(false);
  }, [t]);
  if (!t) return null;
  const err = { amount: amount === null || Number.isNaN(amount) ? 'Enter the right amount.' : amount === t.amount ? 'It’s already this amount.' : mode === 'invoiced' && amount <= 0 ? 'More than 0. To take the line off the invoice, mark it not payable: it then stays out of the Export for Xero.' : null, why: why.trim() ? null : mode === 'invoiced' ? 'Say why it changes.' : 'Say what was wrong.' };
  const go = () => {
    setTried(true);
    if (err.amount || err.why) return;
    const inv = mode === 'invoiced';
    ask(
      `${inv ? 'Edit' : 'Correct'} ${t.id} to ${money(amount!, t.currency)}?`,
      inv ? 'Edit amount' : 'Correct',
      inv ? (
        <p>It was {money(t.amount, t.currency)}. The line and invoice {t.invoice} change in place: it hasn’t gone out in an Export for Xero yet, so no credit note is needed. The RP’s matching line follows. Logged with who, when and why.</p>
      ) : (
        <p>It was {money(t.amount, t.currency)}. The line itself changes (it was entered by hand and nothing is paid on it); the RP's matching line follows. Logged with who, when and why.</p>
      ),
      () => onDone(amount!, why.trim()),
    );
  };
  const inv = mode === 'invoiced';
  return (
    <Sheet
      open
      onClose={onClose}
      center
      className="iform"
      title={inv ? 'Edit amount' : 'Correct amount'}
      sub={inv ? `${t.id} · ${t.student}: on invoice ${t.invoice}, not exported to Xero yet` : `${t.id} · ${t.student}: entered by hand, nothing paid on it yet`}
      footer={<Foot onClose={onClose} label={inv ? 'Edit amount' : 'Correct'} onGo={go} />}
    >
      {inv && <p className="cline">Until it’s in an Export for Xero, an invoiced line can be changed here. After that, use Change amount or Credit note.</p>}
      <div className="iform__grid">
        <Field id="ccor-amt" label={`Right amount (${t.currency})`} required error={tried ? err.amount : null}>
          <TextInput id="ccor-amt" inputMode="decimal" value={numText(amount)} invalid={tried && !!err.amount} onChange={(e) => setAmount(numOf(e.target.value))} />
        </Field>
        <Field id="ccor-why" label={inv ? 'Why it changes' : 'What was wrong'} required error={tried ? err.why : null} className="iform__wide">
          <TextInput id="ccor-why" value={why} invalid={tried && !!err.why} onChange={(e) => setWhy(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

/** Write off the rest of a line paid short (Q44): the reason from Settings' list; the line counts as Paid. */
function WriteOffSheet({ t, reasons, kinds, onClose, onDone, ask }: { t: Tx | null; reasons: string[]; kinds: [string, string]; onClose: () => void; onDone: (amount: number, reason: string, kind: string) => void; ask: AskFn }) {
  const [reason, setReason] = useState('');
  // R202 (Jovial, 27 Nov): not owed (a credit note against revenue) or won't be collected (bad debt), in the Xero export
  const [kind, setKind] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setReason(t?.short ?? '');
    setKind('');
    setTried(false);
  }, [t]);
  if (!t) return null;
  const rest = owedNet(t);
  const go = () => {
    setTried(true);
    if (!reason || !kind) return;
    ask(`Write off ${money(rest, t.currency)} on ${t.id}?`, 'Write off', <p>The line counts as Paid at {money(t.received ?? 0, t.currency)}. Its RP line stays at its share of what came in. {kind === kinds[1] ? 'In the next Export for Xero it’s a credit note coded to bad debt.' : 'In the next Export for Xero it’s a credit note against the line’s revenue account.'}</p>, () => onDone(rest, reason, kind));
  };
  return (
    <Sheet open onClose={onClose} center className="iform" title={`Write off the rest of ${t.id}`} sub={`${t.uniName} paid ${money(t.received ?? 0, t.currency)} of ${money(t.amount, t.currency)}`} footer={<Foot onClose={onClose} label="Write off" onGo={go} />}>
      <div className="iform__grid">
        <Field id="cwo-kind" label="The rest is" required error={tried && !kind ? 'Choose one.' : null} hint={`${kinds[0]}: the university doesn’t owe it (a credit note against revenue). ${kinds[1]}: it’s owed but won’t come (bad debt).`}>
          <SelectInput id="cwo-kind" value={kind} placeholder="Choose" invalid={tried && !kind} onChange={(e) => setKind(e.target.value)}>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field id="cwo-why" label="Why" required error={tried && !reason ? 'Choose the reason.' : null}>
          <SelectInput id="cwo-why" value={reason} placeholder="Choose the reason" invalid={tried && !reason} onChange={(e) => setReason(e.target.value)}>
            {reasons.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </SelectInput>
        </Field>
      </div>
    </Sheet>
  );
}

/** Record clawback (R106): how much the university took back on the line, why, and when. */
function ClawbackSheet({ t, already, onClose, onDone, ask }: { t: Tx | null; already: number; onClose: () => void; onDone: (amount: number, reason: string, date: string) => void; ask: AskFn }) {
  const [amount, setAmount] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [date, setDate] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setAmount(null);
    setReason('');
    setDate(todayIso());
    setTried(false);
  }, [t]);
  if (!t) return null;
  const most = roundMoney((t.received ?? t.amount) - already, t.currency);
  const err = {
    amount: amount === null || !(amount > 0) ? 'Enter the amount taken back.' : amount > most + 0.005 ? `At most ${money(most, t.currency)}, what’s left of what was paid.` : null,
    reason: !reason.trim() ? 'Say why, as the university does.' : null,
    date: !date ? 'Choose the date.' : date > todayIso() ? 'It can’t be in the future.' : null,
  };
  const go = () => {
    setTried(true);
    if (Object.values(err).some(Boolean)) return;
    ask(`Record a clawback of ${money(amount!, t.currency)} on ${t.id}?`, 'Record clawback', <p>{t.uniName} took it back. The RP’s share of it is set against its next payment from GSP, and the RP is told.</p>, () => onDone(amount!, reason.trim(), date));
  };
  return (
    <Sheet open onClose={onClose} center className="iform" title={`Record clawback on ${t.id}`} sub={`${t.uniName} · ${t.student} · paid ${money(t.received ?? t.amount, t.currency)}`} footer={<Foot onClose={onClose} label="Record clawback" onGo={go} />}>
      <div className="iform__grid">
        <Field id="ccb-amount" label={`Amount taken back (${t.currency})`} required error={tried ? err.amount : null}>
          <TextInput id="ccb-amount" inputMode="decimal" value={amount ?? ''} invalid={tried && !!err.amount} onChange={(e) => setAmount(e.target.value.trim() === '' ? null : Number(e.target.value.replace(/,/g, '')))} />
        </Field>
        <Field id="ccb-date" label="Date" required error={tried ? err.date : null}>
          <DateInput id="ccb-date" value={date} invalid={tried && !!err.date} onChange={({ target: { value: v } }) => setDate(v)} />
        </Field>
        <Field id="ccb-why" label="Why" required error={tried ? err.reason : null} className="iform__wide" hint="Shown to the RP with its recovery.">
          <TextInput id="ccb-why" value={reason} placeholder="Like: the student withdrew in the first semester" invalid={tried && !!err.reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

/** Mark paid: the day GSP paid, then asked. */
function PaidSheet({ txs, onClose, onDone }: { txs: Tx[] | null; onClose: () => void; onDone: (date: string, paid?: RpPayment['paid'], ref?: string) => void; ask?: AskFn }) {
  const [ref, setRef] = useState('');
  // Lav, 18 Nov: GSP pays in the currency the RP asks for; the rate comes from that week's Currency exchange, editable
  const fx = useMemo(() => sampleFx()[0]?.rows ?? [], []);
  const [date, setDate] = useState('');
  const [cur, setCur] = useState('');
  const [rate, setRate] = useState<number | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [tried, setTried] = useState(false);
  const sums = txs ? sumBy(txs) : {};
  const from = Object.keys(sums).length === 1 ? Object.keys(sums)[0] : '';
  const rateOf = (to: string) => {
    const a = fx.find((r) => r.code === from)?.aud;
    const b = fx.find((r) => r.code === to)?.aud;
    return a && b ? Math.round((a / b) * 10_000) / 10_000 : null;
  };
  useEffect(() => {
    setDate(todayIso());
    setRef('');
    setCur(from);
    setRate(null);
    setAmount(from ? roundMoney(sums[from], from) : null);
    setTried(false);
  }, [txs]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (to: string) => {
    setCur(to);
    const r = to === from ? null : rateOf(to);
    setRate(r);
    setAmount(from ? roundMoney(sums[from] * (r ?? 1), to) : null);
  };
  const err = {
    date: !date ? 'Choose the date.' : date > todayIso() ? 'It can’t be in the future.' : null,
    amount: from && !(amount !== null && amount > 0) ? 'Enter the amount paid.' : null,
    rate: from && cur !== from && !(rate !== null && rate > 0) ? 'Enter the rate.' : null,
  };
  const go = () => {
    setTried(true);
    if (Object.values(err).some(Boolean) || !txs) return;
    const paid = from && cur && amount ? { currency: cur, amount, ...(cur !== from && rate ? { rate } : {}) } : undefined;
    // Jovial, 8 Dec: one pop-up at a time: no second window to confirm
    onDone(date, paid, ref.trim() || undefined);
  };
  const codes = [...new Set([from, ...fx.map((r) => r.code)].filter(Boolean))];
  return (
    <Sheet open={!!txs} onClose={onClose} center className="iform" title="Mark paid" sub={txs ? `${txs.length} ${txs.length === 1 ? 'line' : 'lines'} to ${txs[0].rpName}: ${totalsText(sums)}` : undefined} footer={<Foot onClose={onClose} label="Mark paid" onGo={go} />}>
      <div className="iform__grid">
        <Field id="cpaid-date" label="Date paid" required error={tried ? err.date : null}>
          <DateInput id="cpaid-date" value={date} invalid={tried && !!err.date} onChange={({ target: { value: v } }) => setDate(v)} />
        </Field>
        {/* 9 Dec (audit): the bank's reference, so the RP can match the payment */}
        <Field id="cpaid-ref" label="Payment reference" hint="The bank's reference. The RP sees it on these lines.">
          <TextInput id="cpaid-ref" value={ref} onChange={(e) => setRef(e.target.value)} />
        </Field>
        {from && (
          <>
            <Field id="cpaid-cur" label="Paid in" required hint="The currency the RP asked to be paid in.">
              <SelectInput id="cpaid-cur" value={cur} onChange={(e) => pick(e.target.value)}>
                {codes.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </SelectInput>
            </Field>
            {cur !== from && (
              <Field id="cpaid-rate" label={`Exchange rate (${cur} per ${from})`} required error={tried ? err.rate : null} hint="From Admin › Currency Exchange’s current rate; change it to the rate the bank used.">
                <TextInput
                  id="cpaid-rate"
                  inputMode="decimal"
                  value={numText(rate)}
                  invalid={tried && !!err.rate}
                  onChange={(e) => {
                    const r = numOf(e.target.value);
                    setRate(r);
                    if (r) setAmount(roundMoney(sums[from] * r, cur));
                  }}
                />
              </Field>
            )}
            <Field id="cpaid-amt" label={`Amount paid (${cur})`} required error={tried ? err.amount : null}>
              <TextInput id="cpaid-amt" inputMode="decimal" value={numText(amount)} invalid={tried && !!err.amount} onChange={(e) => setAmount(numOf(e.target.value))} />
            </Field>
          </>
        )}
      </div>
    </Sheet>
  );
}

/** Finance, 1 Dec: Change status: a status the line's side allows, and why (required); kept as an override, logged. */
function StatusSheet({ t, options, onClose, onSave }: { t: Tx | null; options: readonly TxStatus[]; onClose: () => void; onSave: (status: TxStatus, why: string) => void }) {
  const [status, setStatus] = useState('');
  const [why, setWhy] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setStatus('');
    setWhy('');
    setTried(false);
  }, [t]);
  if (!t) return null;
  const err = { status: !status ? 'Choose the status.' : null, why: !why.trim() ? 'Say why.' : null };
  const go = () => {
    setTried(true);
    if (err.status || err.why) return;
    onSave(status as TxStatus, why.trim());
  };
  return (
    <Sheet open onClose={onClose} center className="iform" title={`Change the status of ${t.id}`} sub={`${SIDES[t.side]} · now ${t.status}`} footer={<Foot onClose={onClose} label="Change status" onGo={go} />}>
      <div className="iform__grid">
        <Field id="cst-status" label="New status" required error={tried ? err.status : null} hint="It stays until it’s changed again: the worked-out status no longer moves it. Invoiced and Paid come from Raise invoice and Record payment, Not payable from Mark not payable.">
          <SelectInput id="cst-status" value={status} placeholder="Choose the status" invalid={tried && !!err.status} onChange={(e) => setStatus(e.target.value)}>
            {options.filter((x) => x !== t.status).map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field id="cst-why" label="Why" required error={tried ? err.why : null} className="iform__wide">
          <TextInput id="cst-why" value={why} invalid={tried && !!err.why} onChange={(e) => setWhy(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

/**
 * Override one line: amount, due date, hold, and why (required). Suman, 7 Dec (R492): also the GST amount (the total
 * follows; typing a total sets the GST), the transaction date and the course fee the line used. R493: `month`, a line
 * invoiced, requested or paid this calendar month is edited in place: its amount and its status too.
 */
/** Jovial, 8 Dec: Edit, in a window from the three dots or in the line's record itself (`inline`); Change status is part of it. */
export function OverrideSheet({ t, month = '', onClose, onSave, inline = false, hands = [] }: { t: Tx | null; month?: string; inline?: boolean; /** statuses it can be set to by hand (before it's invoiced) */ hands?: readonly string[]; onClose: () => void; onSave: (o: { amount: number | null; due: string | null; hold: boolean; reason: string; gst?: number | null; txDate?: string | null; fee?: number | null; status?: TxStatus | null }, was: string, now: string) => void }) {
  const [amount, setAmount] = useState<number | null>(null);
  const [gst, setGst] = useState<number | null>(null);
  const [due, setDue] = useState('');
  const [hold, setHold] = useState(false);
  const [txDate, setTxDate] = useState('');
  const [fee, setFee] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const s = useComm();
  useEffect(() => {
    if (!t) return;
    setAmount(t.amount);
    setGst(t.gst ?? 0);
    setDue(t.due);
    setHold(!!t.override?.hold);
    setTxDate(txDateOf(t, s));
    setFee(t.feeSet ?? null);
    setStatus('');
    setReason('');
    setTried(false);
  }, [t]);
  if (!t) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  // Finance, 1 Dec: an invoiced (or requested) line never changes (R202): its amount isn't overridden here, Change amount
  // posts the difference. R493: unless it was invoiced or paid this month, when it's edited in place.
  const hand = isHandEntered(t);
  const uni = t.side === 'uni';
  // Suman, 8 Dec: an RP line edits like a university line: amount, GST, total, dates, fee and status. Once the RP's
  // invoice is asked for or in, a changed amount is posted as a difference line (the kept line doesn't change)
  const locked = !month && (uni ? !!t.invoice || hand : hand);
  const gstOn = true;
  const total = amount != null && gst != null ? roundMoney(amount + gst, t.currency) : null;
  const statuses = (month ? (uni ? UNI_STATUSES : RP_STATUSES).filter((x) => x !== t.status) : hands) as readonly string[];
  const err = {
    amount: !locked && !(amount !== null && amount >= 0) ? 'Enter the amount.' : null,
    gst: gstOn && !locked && !(gst !== null && gst >= 0) ? 'Enter the GST (0 for none).' : null,
    // Suman, 8 Dec: a line with no due date yet (an Expected RP line) can be saved without one
    due: !due && !!t.due ? 'Choose the date.' : null,
    fee: fee !== null && fee < 0 ? 'Enter the fee, or leave it empty.' : null,
    // Jovial, 8 Dec (with Suman): optional for a change this month; still asked for otherwise
    // Jovial, 10 Dec: the reason is optional
    reason: null,
  };
  const desc = (a: number, g: number, d: string, h: boolean, td: string, f: number | null, st: string) =>
    `${money(a, t.currency)}${gstOn && g ? ` + GST ${money(g, t.currency)}` : ''}, due ${dayText(d)}${h ? ', held' : ''}${td ? `, dated ${dayText(td)}` : ''}${f != null ? `, fee ${money(f, t.currency)}` : ''}${st ? `, ${st}` : ''}`;
  const go = () => {
    setTried(true);
    if (Object.values(err).some(Boolean)) return;
    const td0 = txDateOf(t, s);
    onSave(
      {
        amount: locked || amount === t.base.amount ? null : amount,
        due: !due || due === t.base.due ? null : due,
        hold,
        reason: reason.trim(),
        gst: !gstOn || locked || gst === (t.gst ?? 0) ? null : gst,
        txDate: txDate && txDate !== td0 ? txDate : null,
        fee: fee != null && fee !== t.feeSet ? fee : null,
        ...(status ? { status: status as TxStatus } : {}),
      },
      desc(t.amount, t.gst ?? 0, t.due, !!t.override?.hold, td0, t.feeSet ?? null, status ? t.status : ''),
      desc(locked ? t.amount : amount!, locked ? t.gst ?? 0 : gst ?? 0, due, hold, txDate || td0, fee, status || ''),
    );
  };
  const paidNow = groupOf(t.side, t.status) === 'paid' && monthOpen(t, s, todayIso()) !== month;
  const title = paidNow ? `Edit ${t.id} (paid)` : month ? `Edit ${t.id} (this month)` : locked ? `Due date: ${t.id}` : `Edit ${t.id}`;
  const sub = paidNow ? `${SIDES[t.side]} · ${t.what}. Paid: changed in place, as in Xero once a paid invoice is unlocked. Logged with who and when.` : month ? `${SIDES[t.side]} · ${t.what}. ${t.invoice ? `Invoiced` : t.side === 'rp' ? 'Requested or paid' : 'Paid'} this month, so it’s changed in place until the month ends; after that, a credit note.` : `${SIDES[t.side]} · ${t.what}`;
  const body = (
      <div className="iform__grid">
        <Field id="cov-amount" label={`Amount (${t.currency})`} required={!locked} error={tried ? err.amount : null} hint={locked ? `${hand && !t.invoice && !t.bill && !t.requested ? 'Entered by hand: change it with Correct amount' : `${t.invoice ? `Invoiced on ${t.invoice}` : 'Requested by the RP'}: the amount doesn’t change here`}.${t.side === 'uni' && t.invoice ? (exportedTx(commState(), t.id) ? ' Use Change amount or Credit note: only the difference is posted.' : ' Use Edit amount until it’s in an Export for Xero.') : ''}` : `Worked out: ${money(t.base.amount, t.currency)}${!uni && !month && (t.requested || t.bill) ? '. Asked for from the RP: a change is posted as a difference line of its own' : ''}`}>
          <MoneyInput id="cov-amount" value={locked ? t.amount : amount} disabled={locked} invalid={tried && !!err.amount} onChange={setAmount} />
        </Field>
        {gstOn && (
          <>
            <Field id="cov-gst" label={`GST amount (${t.currency})`} required={!locked} error={tried ? err.gst : null} hint={locked ? 'Kept with the invoice.' : 'The total follows. 0 for none.'}>
              <MoneyInput id="cov-gst" value={locked ? t.gst ?? 0 : gst} disabled={locked} invalid={tried && !!err.gst} onChange={setGst} />
            </Field>
            <Field id="cov-total" label={`Total incl. GST (${t.currency})`} hint="Typing a total sets the GST to the total less the amount.">
              <MoneyInput id="cov-total" value={locked ? roundMoney(t.amount + (t.gst ?? 0), t.currency) : total} disabled={locked} onChange={(n) => { if (n != null && amount != null) setGst(roundMoney(n - amount, t.currency)); }} />
            </Field>
          </>
        )}
        <Field id="cov-txdate" label="Transaction date" hint={txDateOf(t, s) ? `Now ${dayText(txDateOf(t, s))}` : 'Not invoiced yet: empty until it is, unless you set it.'}>
          <DateInput id="cov-txdate" value={txDate} onChange={(e) => setTxDate(e.target.value)} />
        </Field>
        <Field id="cov-fee" label={`Course fee (${t.currency})`} error={tried ? err.fee : null} hint="The fee the line was worked out on, as the university has it. Empty: as worked out.">
          <MoneyInput id="cov-fee" value={fee} invalid={tried && !!err.fee} onChange={setFee} />
        </Field>
        <Field id="cov-due" label="Due date" required={!!t.due} error={tried ? err.due : null} hint={t.base.due ? `Worked out: ${dayText(t.base.due)}` : 'Not due yet: set once the RP is asked for its invoice.'}>
          <DateInput id="cov-due" value={due} invalid={tried && !!err.due} onChange={(e) => setDue(e.target.value)} />
        </Field>
        {/* Jovial, 8 Dec: no Hold field (a hold already set stays as it is) */}
        {/* UI review, 8 Dec (C14): plain statuses, No change first */}
        {statuses.length > 0 && (
          <Field id="cov-status" label="Status" hint={`Now ${t.status}.`}>
            <SelectInput id="cov-status" value={status} placeholder="No change" allowEmpty onChange={(e) => setStatus(e.target.value)}>
              {statuses.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </SelectInput>
          </Field>
        )}
        <Field id="cov-reason" label="Reason" optional error={tried ? err.reason : null} className="iform__wide">
          <TextInput id="cov-reason" value={reason} invalid={tried && !!err.reason} placeholder="Like: the university paid a lower rate for this intake" onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
  );
  if (inline)
    return (
      <section className="lw-card lw-edit" aria-labelledby={`lw-edit-${t.id}`}>
        <div className="lw-card__head">
          <h3 className="lw-card__t" id={`lw-edit-${t.id}`}>{title}</h3>
        </div>
        <p className="lw-quiet lw-edit__sub">{sub}</p>
        {body}
        <div className="lw-edit__acts">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={go}>Save</Button>
        </div>
      </section>
    );
  return (
    <Sheet open onClose={onClose} center className="iform" title={title} sub={sub} footer={<Foot onClose={onClose} label="Save" onGo={go} />}>
      {body}
    </Sheet>
  );
}

/**
 * Suman, 7 Dec (R494): the AUD amount of a line as Xero has it (Finance converts in Xero at its rate and ties out to
 * Xero at month end). Once entered it's locked: the dashboards use it and never convert the line again.
 */
function AudSheet({ t, onClose, onSave }: { t: Tx | null; onClose: () => void; onSave: (aud: number) => void }) {
  const [aud, setAud] = useState<number | null>(null);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setAud(t?.aud?.aud ?? null);
    setTried(false);
  }, [t]);
  if (!t) return null;
  const err = aud === null || Number.isNaN(aud) ? 'Enter the AUD amount.' : null;
  return (
    <Sheet open onClose={onClose} center className="iform" title={`AUD amount: ${t.id}`} sub={`${SIDES[t.side]} · ${money(t.amount, t.currency)}${t.aud ? ` · now ${money(t.aud.aud, 'AUD')} (${audSource(t)})` : ''}`} footer={<Foot onClose={onClose} label="Save" onGo={() => (setTried(true), !err && onSave(aud!))} />}>
      <div className="iform__grid">
        <Field id="caud" label="AUD amount" required error={tried ? err : null} className="iform__wide" hint="Replaces the amount converted at Admin’s rate, for example with Xero’s figure. Dashboards use it, and Admin’s rate changes never move it. Logged.">
          <TextInput id="caud" inputMode="decimal" value={numText(aud)} invalid={tried && !!err} onChange={(e) => setAud(numOf(e.target.value))} />
        </Field>
      </div>
    </Sheet>
  );
}

/** Send back an RP's invoice, with why (free text, required): its lines show Sent back and the RP is told (N19). */
/** A line's history: who did what to it, when. */
function HistorySheet({ t, onClose }: { t: Tx | null; onClose: () => void }) {
  const s = useComm();
  const seeded: string[] = t
    ? [
        ...s.invoices.filter((i) => i.txs.includes(t.id)).map((i) => `${i.by} raised invoice ${i.number} on ${dayText(i.date)}`),
        ...s.receipts.filter((r) => r.txs.includes(t.id)).map((r) => `${r.by} recorded the payment from ${uniName(r.uni)}, received ${dayText(r.date)}`),
        ...s.requests.filter((r) => r.txs.includes(t.id)).map((r) => `${r.by} requested ${rpName(r.rp)}’s invoice on ${dayText(r.date)}`),
        ...s.rpInvoices.filter((i) => i.txs.includes(t.id)).map((i) => `${i.by} sent ${i.file.name}${i.decided ? `; ${i.state.toLowerCase()} by ${i.decided.by}${i.reason ? `: ${i.reason}` : ''}` : ''}`),
        ...s.rpPayments.filter((p) => p.txs.includes(t.id)).map((p) => `${p.by} marked it paid on ${dayText(p.date)}`),
        ...s.overrides.filter((o) => o.tx === t.id).map((o) => `${o.by} overrode it: ${o.reason}`),
      ]
    : [];
  // each line's history is read from the records of what people did to it
  const shown = seeded;
  return (
    <Sheet open={!!t} onClose={onClose} center className="iform" title={t ? `${t.id}: history` : ''} sub={t ? `${SIDES[t.side]} · ${t.what}` : undefined}>
      {t && (shown.length ? (
        <ol className="clogs">
          {shown.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ol>
      ) : (
        <p className="iempty">Nothing done to this line yet: its status comes from {t.side === 'uni' ? 'its trigger date' : 'its university line'}.</p>
      ))}
    </Sheet>
  );
}

/** Suman, 18 Nov (Jovial: ok): an RP line moved to follow another of the application's university lines, with why. */
function FollowsSheet({ t, res, onClose, onDone }: { t: Tx | null; res: { txs: Tx[] }; onClose: () => void; onDone: (uni: string, reason: string) => void }) {
  const [uni, setUni] = useState('');
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setUni(t?.matches ?? '');
    setReason('');
    setTried(false);
  }, [t]);
  if (!t) return null;
  const opts = res.txs.filter((x) => x.app === t.app && x.side === 'uni' && !x.reverses && !x.credited);
  const err = { uni: !uni ? 'Choose the university line.' : uni === t.matches ? 'It already follows this line.' : null, reason: reason.trim() ? null : 'Say why.' };
  const go = () => {
    setTried(true);
    if (!err.uni && !err.reason) onDone(uni, reason.trim());
  };
  return (
    <Sheet open onClose={onClose} center className="iform" title={`${t.id} follows`} sub={`${t.rpName} · ${t.student}: when it's payable and its bill number come from this line`} footer={<Foot onClose={onClose} label="Save" onGo={go} />}>
      <div className="iform__grid">
        <Field id="cfol-uni" label="University line" required error={tried ? err.uni : null} className="iform__wide">
          <SelectInput id="cfol-uni" value={uni} placeholder="Choose the line" invalid={tried && !!err.uni} onChange={(e) => setUni(e.target.value)}>
            {opts.map((x) => (
              <option key={x.id} value={x.id}>
                {`${x.id} · ${x.type}${x.period ? `, study period ${x.period}` : ''} · ${money(x.amount, x.currency)} · ${x.invoice ?? x.status}`}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field id="cfol-why" label="Why" required error={tried ? err.reason : null} className="iform__wide">
          <TextInput id="cfol-why" value={reason} invalid={tried && !!err.reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

/**
 * Mark paid (Jovial and Suman, 8 Dec): a university's lines paid in full. No bank account or date received: Xero has
 * them, from its bank lines. A line not invoiced yet (paid early) takes its invoice number here. The AUD amount as in
 * Xero is optional (a line in another currency); it's locked once entered. What came in less or more later is set right
 * with a credit note, not here.
 */
function UniPaidSheet({ txs, taken, onClose, onDone }: { txs: Tx[] | null; taken: string[]; onClose: () => void; onDone: (invoice: string, aud: number | null) => void }) {
  const [no, setNo] = useState('');
  const [aud, setAud] = useState<number | null>(null);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setNo('');
    setAud(null);
    setTried(false);
  }, [txs]);
  if (!txs) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const cur = txs[0].currency;
  const early = txs.some((t) => !t.invoice);
  const full = no.trim() ? withPrefix(no, commState().settings.invPrefix) : '';
  const total = roundMoney(txs.reduce((n, t) => n + owedGross(t), 0), cur);
  const err = { no: early && !no.trim() ? 'Enter the invoice number: it isn’t invoiced yet.' : early && taken.includes(full) ? 'That number is already used.' : null, aud: aud !== null && !(aud > 0) ? 'Enter the AUD amount, or leave it empty.' : null };
  const go = () => {
    setTried(true);
    if (err.no || err.aud) return;
    onDone(early ? full : '', aud);
  };
  return (
    <Sheet open onClose={onClose} center className="iform" title={`Mark paid: ${txs.length === 1 ? txs[0].id : `${txs.length} lines`}`} sub={`${txs[0].uniName} · ${money(total, cur)}${txs.some((t) => t.gst) ? ' including GST' : ''}, paid in full today`} footer={<Foot onClose={onClose} label="Mark paid" onGo={go} />}>
      <div className="iform__grid">
        <ul className="iform__wide cline">
          {txs.map((t) => (
            <li key={t.id}>
              <span className="num">{t.id}</span> · {t.student} · {money(owedGross(t), t.currency)}
              {t.invoice ? ` on ${t.invoice}` : ', not invoiced yet'}
            </li>
          ))}
        </ul>
        {early && (
          <Field id="cmp-inv" label="Invoice number" required error={tried ? err.no : null} hint={`Paid before it was invoiced: the invoice is raised with this number first.${commState().settings.invPrefix ? ` Saved as ${full || `${commState().settings.invPrefix}…`}.` : ''}`}>
            <TextInput id="cmp-inv" value={no} invalid={tried && !!err.no} onChange={(e) => setNo(e.target.value)} />
          </Field>
        )}
        {cur !== 'AUD' && (
          <Field id="cmp-aud" label="AUD amount, as in Xero (optional)" error={tried ? err.aud : null} hint="Locked once entered: it isn’t converted again.">
            <TextInput id="cmp-aud" inputMode="decimal" value={numText(aud)} invalid={tried && !!err.aud} onChange={(e) => setAud(numOf(e.target.value))} />
          </Field>
        )}
      </div>
    </Sheet>
  );
}

/**
 * Lav via Suman, 8 Dec: which of the notices that cover an application apply to its RP commission. Every covering
 * notice is listed, ticked when it applies now; Finance unticks or ticks, with an optional why. Logged on its RP lines.
 */
function NoticePickSheet({ t, res, onClose, onDone }: { t: Tx | null; res: Result; onClose: () => void; onDone: (ids: string[], why: string) => void }) {
  const s = useComm();
  const used = t ? res.byApp.get(t.app)?.rpUsed : undefined;
  const covering = used?.covering ?? [];
  const [on, setOn] = useState<string[]>([]);
  const [why, setWhy] = useState('');
  useEffect(() => {
    setOn(used?.notices ?? []);
    setWhy('');
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!t) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  return (
    <Sheet open onClose={onClose} center className="iform" title={`Notices for ${t.app}`} sub={`${t.rpName} · ${t.student}. Pick the notices that apply to its RP commission; the lines are worked out again.`} footer={<Foot onClose={onClose} label="Save" onGo={() => onDone(on, why.trim())} />}>
      <div className="iform__grid">
        <fieldset className="iform__wide cpick">
          <legend>Notices that cover this application</legend>
          {covering.map((id) => {
            const n = s.notices.find((x) => x.id === id);
            return (
              <Checkbox key={id} id={`cpick-${id}`} checked={on.includes(id)} onChange={() => setOn((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]))}>
                {n?.name ?? id}
                {n ? <span className="cmuted"> · {n.benefit}</span> : null}
              </Checkbox>
            );
          })}
        </fieldset>
        {used?.picked && (
          <p className="iform__wide cmuted">
            Chosen by {used.picked.by} on {dayText(new Date(used.picked.at).toISOString().slice(0, 10))}
            {used.picked.why ? `: ${used.picked.why}` : ''}.
          </p>
        )}
        <Field id="cpick-why" label="Why (optional)" className="iform__wide">
          <TextInput id="cpick-why" value={why} onChange={(e) => setWhy(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}
