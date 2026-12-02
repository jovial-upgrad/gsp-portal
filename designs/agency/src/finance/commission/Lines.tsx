import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { MoreMenu } from '../../components/MoreMenu';
import { Sheet } from '../../components/Sheet';
import { Checkbox, Field, SelectInput, TextInput } from '../../components/forms';
import { PreviewSheet, downloadDoc } from '../../components/DocView';
import { Filter, PageHead, Pager, RecordTabs, Tiles, downloadCsv, useAsk, usePaged } from '../../institution/records/parts';
import { todayIso } from '../../institution/data/records';
import { sampleFx } from '../../admin/data/config';
import type { Application } from '../../data/applications';
import type { Student } from '../../data/students';
import { CommOverview, type LinesStart } from './Overview';
import { HowWorked, InvoiceSheet, StatusPill, numOf, numText, useCommNav, type SetupTab } from './parts';
import { addDays, setOff, sumBy, totalsText, type Tx } from './engine';
import { blankView, csvRows, filterLines, gstOf, mpOptions, promoOptions, totalOf, txDateOf, viewText, type LineView } from './lines';
import { debitNote, uniInvoice, type InvoiceDoc } from './invoice';
import { appliedOptions, feeInvoiced, lineFees, termsApplied } from './applied';
import { NotPayableSheet } from './NotPayableSheet';
import { commState, enrolmentsOf, correctLine, deleteManualLine, editInvoicedLine, exportedTx, isHandEntered, liftNotPayable, manualNotPayable, markNotPayable } from './store';
import { VersionSheet, versionsOf } from './lifecycle';
import { setLineStatus, followUniLine, recordClawback, acceptRpInvoice, ctxRps, ctxUnis, ipName, logDownload, markPaid, overrideLine, raiseInvoice, recordPayment, recordRepayment, requestInvoice, rpName, sendDebitNote, sendBackRpInvoice, uniName, useComm, useLines, writeOff } from './store';
import { REVIEW_STATES, recordClass, PAY_EARLY_FROM, RAISE_FROM, ACTION_FROM, EXCEPTIONS, IN_REVIEW, LINE_TABS, OVERDUE_UNI, PART_PAID, READY_UNI, TO_PAY, SIDES, STATUSES_OF, TX_TYPES, YES_NO, dayText, groupOf, money, roundMoney, type Side, type TxStatus, TO_RECOVER, READY_RP, ASKED_RP, type RpPayment } from './model';
import { Unlocks } from './Unlocks';
import { lineInHash, setLineLink, useLineLink } from './lineLink';
import { xeroSettings } from './xero';
import { XeroExportSheet } from './XeroExport';
import { ShortPaymentSheet, type ShortItem } from './ShortPayment';
import { shortPayment } from './store';
import type { BankAccount } from './model';
import { AddLinesSheet, BulkWithdrawSheet, CreditSheet, KeyDetailsSheet, WithdrawSheet, XeroSheet, canCredit, withPrefix } from './credit';
import { LineRecord } from './LineRecord';
import '../../institution/work/work.css';

type Who = { name: string; email: string; role: string; region: string };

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
 * Finance's to-do (Jovial, 10 Nov, D1): worklist tiles (Ready to invoice, Overdue, Part paid, Invoices to check, Approved
 * to pay, To confirm) that filter the lines; **Exceptions** (lines that can't be priced safely, held, each a T82 task);
 * **Students to confirm** (D19; no button to close a tier period, Jovial 16 Nov); (no lump sums: Jovial, 13 Nov, a university's one-off payment is a Record payment on its lines or goes in Xero);
 * and GSP's invoice recorded here with the number Finance types; the monthly Export for Xero takes it to Xero (R202).
 */
export function Lines({ apps, students, who, say, onOpenApp, setApps, onlyApp, start }: { apps: Application[]; students: Student[]; who: Who; say: (m: string) => void; onOpenApp?: (id: string) => void; setApps?: (fn: (l: Application[]) => Application[]) => void; onlyApp?: string; /** 1 Dec: opened from a My work task, on its lines. */ start?: LinesStart }) {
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
  const [writing0, setWriting] = useState<Tx | null>(null);
  // R202: lines paid less for good, written off one after another
  const [woQueue, setWoQueue] = useState<Tx[]>([]);
  const [short, setShort] = useState<{ items: ShortItem[]; date: string; bank?: { name: string; got: { amount: number; currency: string } } } | null>(null);
  const writing = writing0 ?? woQueue[0] ?? null;
  const [correcting, setCorrecting] = useState<Tx | null>(null);
  const [editing, setEditing] = useState<Tx | null>(null);
  const [versioning, setVersioning] = useState<Tx | null>(null);
  const canEditInPlace = (t: Tx) => !!t.invoice && !t.credited && !t.adjusts && !t.reverses && t.amount > 0 && !t.received && t.status !== PART_PAID && groupOf(t.side, t.status) !== 'paid' && !exportedTx(s, t.id);
  const [addSide, setAddSide] = useState<'uni' | 'rp' | undefined>(undefined);
  const [clawing, setClawing] = useState<Tx | null>(null);
  // 17 Nov (after the Finance demo): Credit and re-invoice, and Student withdrew
  const [crediting, setCrediting] = useState<Tx[] | null>(null);
  const [following, setFollowing] = useState<Tx | null>(null);
  // Suman, 18 Nov: a line paid less goes to the credit note form, at what came in
  const [creditFor, setCreditFor] = useState<{ txs: Tx[]; amounts: Record<string, number>; why: string } | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [bulkOut, setBulkOut] = useState(false);
  // R202 (27 Nov): the monthly Export for Xero
  const [xeroOut, setXeroOut] = useState(false);
  const extra = useMemo(() => enrolmentsOf(apps, students), [apps, students]);
  // 17 Nov: Key details and Add lines from a line, without leaving the page
  const [keysOf, setKeysOf] = useState<string | null>(null);
  const [addTo, setAddTo] = useState<string | null>(null);
  const [raising, setRaising] = useState<{ title: string; sub: string; body: ReactNode; go: (xero: string) => void } | null>(null);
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
  const [preview, setPreview] = useState<{ name: string; file: string } | null>(null);
  const [tile, setTile] = useState<TileKey | ''>('');
  // Jovial, 12 Nov: two tabs, To do (the tiles and worklists) and All lines (the table)
  const [page0, setPage] = useState<'todo' | 'lines' | 'unlocks'>(() => (lineInHash() ? 'lines' : 'todo'));
  const page = onlyApp ? 'lines' : page0;
  const nav = useCommNav();
  // 1 Dec: a My work task opens its lines (All lines, filtered) or To do's worklist
  useEffect(() => {
    if (!start) return;
    setTile('');
    if (start.todo) return setPage('todo');
    setV({ ...blankView(start.side), who: start.who, statuses: start.statuses });
    setPage('lines');
  }, [start?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const { ask, dialog } = useAsk();
  const set = (p: Partial<LineView>) => setV((x) => ({ ...x, ...p }));
  const side = v.side;
  // 17 Nov (Jovial): show the working: the terms that priced each line, its fee, and each student's fee invoiced so far
  const applied = useMemo(() => new Map(res.txs.map((t) => [t.id, termsApplied(t, s, res)])), [res, s]);
  const fees = useMemo(() => lineFees(res, s, apps), [res, s, apps]);
  const invoicedFee = useMemo(() => feeInvoiced(res, fees), [res, fees]);
  const appliedOf = (t: Tx) => applied.get(t.id) ?? '';
  // Jovial, 2 Dec: the Review tab became the line's window; whether an application is verified is a filter here
  const verifiedApps = useMemo(() => new Set((s.reviews ?? []).map((r) => r.app)), [s.reviews]);
  const verified = (app: string) => verifiedApps.has(app);
  const shown = useMemo(() => filterLines(res.txs, v, undefined, appliedOf, verified), [res, v, applied, verifiedApps]); // eslint-disable-line react-hooks/exhaustive-deps
  const tabCount = (k: LineView['tab']) => filterLines(res.txs, { ...v, tab: k }, undefined, appliedOf, verified).length;
  const pg = usePaged(shown, [JSON.stringify(v)]);
  useEffect(() => setTicked([]), [JSON.stringify(v)]); // eslint-disable-line react-hooks/exhaustive-deps
  // 16 Nov (Jovial): a line that counts toward nothing (Not payable) can't be ticked; it's there as a record
  const canTick = (t: Tx) => groupOf(t.side, t.status) !== 'none';
  const sel = shown.filter((t) => ticked.includes(t.id) && canTick(t));
  const filtered = v.who.length + v.regions.length + v.types.length + v.statuses.length + (v.applied?.length ?? 0) + (v.promos?.length ?? 0) + (v.mps?.length ?? 0) + (v.review?.length ?? 0) > 0 || !!v.from || !!v.to || !!v.q || !!v.lapsed;
  const clear = () => setV((x) => ({ ...blankView(x.side), tab: x.tab }));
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

  const whoOptions = side === 'uni' ? [...new Set(res.txs.filter((t) => t.side === 'uni').map((t) => t.uni))] : [...new Set(res.txs.filter((t) => t.side === 'rp').map((t) => t.rp))];
  const regions = [...new Set(ctxRps().map((r) => r.region))].sort();
  const toCheck = s.rpInvoices.filter((i) => i.state === 'To check');

  const exportCsv = () => {
    downloadCsv('commission-lines.csv', csvRows(shown, s));
    logDownload({ who: who.name, email: who.email, role: who.role, region: who.region, filters: viewText(v, (id) => (side === 'uni' ? uniName(id) : rpName(id))), records: shown.length });
    say(`commission-lines.csv downloaded: ${shown.length} ${shown.length === 1 ? 'line' : 'lines'}.`);
  };
  // 1 Dec: Commission review raises the invoice for one application's lines
  const doRaise = (pick: Tx[] = sel) => {
    const uni = pick[0].uni;
    const credits = creditsOf(uni, pick[0].currency).filter((t) => !pick.some((x) => x.id === t.id));
    const lines = [...pick, ...credits];
    const ids = lines.map((t) => t.id);
    // D7: who entered each fee, and when, as the line's working says it
    const fees = lines.map((t) => [t.id, t.trace?.find((x) => x.h === 'Fee basis')?.t ?? ''] as const).filter(([, f]) => f);
    setRaising({
      title: `Raise an invoice to ${ipName(payerOf(uni)) || uniName(uni)}`,
      sub: `${ids.length} ${ids.length === 1 ? 'line' : 'lines'}${new Set(lines.map((t) => t.uni)).size > 1 ? ` at ${new Set(lines.map((t) => t.uni)).size} universities` : ''}`,
      body: (
        <>
          {lines.some(beforeEarned) && (
            <p className="cmp-warn" role="note">
              Not at the earned date yet: {lines.filter(beforeEarned).map((t) => `${t.id} (${t.trigger ? `earned ${dayText(t.trigger)}` : 'earned date not known yet'}${t.forecast ? ', an estimate' : ''})`).join('; ')}. The invoice goes out now; the lines stay as worked out.
            </p>
          )}
          <p>{totalsText(sumBy(lines))}{lines.some((t) => t.gst) ? ', plus GST' : ''}{credits.length ? `, after ${credits.length} ${credits.length === 1 ? 'credit' : 'credits'} (${totalsText(sumBy(credits))}) that ${credits.length === 1 ? 'goes' : 'go'} on this invoice` : ''}. Enter the invoice number: the lines are Invoiced, and the month’s Export for Xero takes the invoice to Xero, which sends it (R202).</p>
          {fees.length > 0 && (
            <ul className="cline">
              {fees.map(([id, f]) => (
                <li key={id}>
                  <span className="num">{id}</span>: {f}
                </li>
              ))}
            </ul>
          )}
        </>
      ),
      go: (xero: string) => {
        const number = raiseInvoice(uni, ids, who.name, xero);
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
  // R105: lines past their claim window, still unclaimed; nothing closes, Finance adjusts the books (Xero)
  const lapsed = (sd: Side) => res.txs.filter((t) => t.side === sd && t.claimLapsed).length;
  /** Q118/Q125: recoveries with nothing to set them against for the Settings' days, by RP. */
  const chaseDays = s.settings.recoveryChaseDays ?? 90;
  const toChase = res.txs.filter((t) => t.side === 'rp' && t.status === TO_RECOVER && !!t.trigger && addDays(t.trigger, chaseDays) <= todayIso());
  const chaseRps = [...new Set(toChase.map((t) => t.rp))];
  const TILE: Record<TileKey, { side: Side; statuses: TxStatus[]; label: string; n: number; tone: 'you' | 'bad' | 'uni' | 'gsp'; lapsed?: boolean }> = {
    ready: { side: 'uni', statuses: [READY_UNI], label: READY_UNI, n: res.txs.filter((t) => t.side === 'uni' && t.status === READY_UNI && t.amount >= 0).length, tone: 'you' },
    overdue: { side: 'uni', statuses: [OVERDUE_UNI], label: OVERDUE_UNI, n: res.txs.filter((t) => t.side === 'uni' && t.status === OVERDUE_UNI).length, tone: 'bad' },
    part: { side: 'uni', statuses: [PART_PAID], label: PART_PAID, n: res.txs.filter((t) => t.side === 'uni' && t.status === PART_PAID).length, tone: 'uni' },
    request: { side: 'rp', statuses: [READY_RP], label: 'Invoices to request', n: res.txs.filter((t) => t.side === 'rp' && t.status === READY_RP).length, tone: 'you' },
    check: { side: 'rp', statuses: [IN_REVIEW], label: 'Invoices to check', n: toCheck.length, tone: 'you' },
    approved: { side: 'rp', statuses: [...TO_PAY], label: 'Approved to pay', n: res.txs.filter((t) => t.side === 'rp' && (TO_PAY as readonly string[]).includes(t.status)).length, tone: 'gsp' },
    chase: { side: 'rp', statuses: [], label: 'Recoveries to chase', n: toChase.length, tone: 'bad' },
    recover: { side: 'rp', statuses: [TO_RECOVER], label: TO_RECOVER, n: res.txs.filter((t) => t.side === 'rp' && t.status === TO_RECOVER).length, tone: 'you' },
    lapsed: { side: lapsed('rp') || !lapsed('uni') ? 'rp' : 'uni', statuses: [], label: 'Past the claim window', n: lapsed('rp') + lapsed('uni'), tone: 'bad', lapsed: true },
  };
  const pickTile = (k: TileKey | '') => {
    setTile(k);
    if (!k) return setV((x) => blankView(x.side));
    // a worklist on To do: go to it; anything else opens All lines, filtered
    if (k === 'check' || k === 'chase') return void document.getElementById(k === 'check' ? 'clines-check' : 'clines-chase')?.scrollIntoView({ block: 'start' });
    setV({ ...blankView(TILE[k].side), statuses: TILE[k].statuses, lapsed: TILE[k].lapsed });
    setPage('lines');
  };
  const todoN = (Object.keys(TILE) as TileKey[]).reduce((n, k) => n + TILE[k].n, 0) + res.exceptions.length;
  // R106, R112: the RP's recoveries not yet asked for go with its next invoice request, by themselves
  const recoveriesOf = (rp: string) => res.txs.filter((t) => t.side === 'rp' && t.rp === rp && t.status === TO_RECOVER && !t.requested);
  const doRequest = () => {
    const rp = sel[0].rp;
    const lines = [...sel];
    // Q124: only a recovery in the currency of a line asked for goes with it; another waits
    const rec = recoveriesOf(rp).filter((t) => !lines.some((x) => x.id === t.id) && lines.some((x) => x.currency === t.currency));
    // 19 Nov (Suman): recoveries in another currency can't be set off against these lines (Q124): say so
    const wait = recoveriesOf(rp).filter((t) => !lines.some((x) => x.id === t.id || x.currency === t.currency));
    ask(
      `Ask ${rpName(rp)} for its invoice for ${lines.length} ${lines.length === 1 ? 'line' : 'lines'}?`,
      'Request invoice',
      <p>
        {totalsText(sumBy(lines))}
        {rec.length ? `, less ${rec.length} ${rec.length === 1 ? 'recovery' : 'recoveries'} (${totalsText(sumBy(rec))}) that ${rec.length === 1 ? 'goes' : 'go'} with it` : ''}. {rpName(rp)} sees {lines.length === 1 ? 'it' : 'them'} on Earnings › Invoices to send and is told (N16{rec.length ? ', and N26 for the recovery' : ''}); reminders follow at {(s.settings.reminders?.rpInvoice ?? []).join(', ')} days.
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
  const startPay = () => {
    const rp = sel[0].rp;
    const clawedLine = (r: Tx) => res.byId.get(r.matches ?? '')?.claws;
    const cands = res.txs.filter((t) => t.side === 'rp' && t.rp === rp && t.status === TO_RECOVER && !sel.some((x) => x.id === t.id) && (!!t.requested || sel.some((x) => x.matches && x.matches === clawedLine(t))));
    const off = setOff(sel, cands);
    setPaidOff(Object.fromEntries(off));
    setPaidOut([...sel, ...cands.filter((t) => off.has(t.id)).map((t) => ({ ...t, amount: -off.get(t.id)! }))]);
  };
  const fixIn = (type: string): SetupTab | null => (EXCEPTIONS.find((x) => x.type === type)?.fix as SetupTab | undefined) ?? null;

  /** One line's actions: its ⋯ menu, and the same in its record (Finance, 1 Dec). */
  const menuOf = (t: Tx) => {
    const canOpen = !!onOpenApp && apps.some((a) => a.id === t.app);
    return [
                            { id: 'open', label: 'Open', icon: 'eye' as const, onPick: () => setOpenTx(t.id) },
                            // a Paid line never changes (9 Nov): no override
                            ...(groupOf(t.side, t.status) === 'paid' || !canTick(t) || t.reverses ? [] : [{ id: 'override', label: 'Override', icon: 'edit' as const, onPick: () => setOver(t) }]),
                            // Suman, 18 Nov: one line's own actions, here and on the application
                            ...(t.side === 'uni' && ((ACTION_FROM.record as readonly string[]).includes(t.status) || canPayEarly(t)) ? [{ id: 'pay1', label: canPayEarly(t) ? 'Record payment (paid early)' : 'Record payment', icon: 'check' as const, onPick: () => setPaying([t]) }] : []),
                            ...(canCredit([t], payerOf) ? [{ id: 'credit1', label: 'Change amount', icon: 'refresh' as const, onPick: () => setCrediting([t]) }] : []),
                            ...(canCredit([t], payerOf) ? [{ id: 'creditnote', label: 'Credit note', icon: 'minus' as const, onPick: () => setCreditFor({ txs: [t], amounts: { [t.id]: 0 }, why: '' }) }] : []),
                            ...(t.side === 'rp' && groupOf(t.side, t.status) !== 'paid' && t.type !== 'Recovery' && canTick(t) ? [{ id: 'follows', label: 'Follows university line…', icon: 'link' as const, onPick: () => setFollowing(t) }] : []),
                            // E33: one line's own Raise invoice, before its earned date too
                            ...(t.side === 'uni' && !t.invoice && t.amount > 0 && !t.adjusts && (RAISE_FROM as readonly string[]).includes(t.status) ? [{ id: 'raise1', label: beforeEarned(t) ? 'Raise invoice (before earned date)' : 'Raise invoice', icon: 'send' as const, onPick: () => doRaise([t]) }] : []),
                            // E38 (Jovial, 2 Dec): an invoiced line not yet exported to Xero is edited in place
                            ...(t.side === 'uni' && canEditInPlace(t) ? [{ id: 'edit-inv', label: 'Edit amount (not exported yet)', icon: 'edit' as const, onPick: () => setEditing(t) }] : []),
                            // A11 (Jovial, 2 Dec): put the application on another version of the university's terms
                            ...(t.side === 'uni' && versionsOf(t.uni).length > 1 ? [{ id: 'version', label: 'Use another terms version…', icon: 'refresh' as const, onPick: () => setVersioning(t) }] : []),
                            // 19 Nov: a line Finance entered by hand, corrected until a payment is recorded on it
                            ...(isHandEntered(t) && !t.received && groupOf(t.side, t.status) !== 'paid' && t.status !== PART_PAID && !t.reverses ? [{ id: 'correct', label: 'Correct amount', icon: 'edit' as const, onPick: () => setCorrecting(t) }] : []),
                            ...(t.status === PART_PAID ? [{ id: 'writeoff', label: 'Write off the rest', icon: 'minus' as const, onPick: () => setWriting(t) }] : []),
                            // R106: a university takes back commission it paid on this line
                            // Q132 (Jovial, 13 Nov): the invoice a line is on, to look at again or send again (same number, same due date)
                            ...(t.side === 'uni' && t.invoice ? [{ id: 'view-inv', label: 'View invoice', icon: 'eye' as const, onPick: () => viewInvoice(t.invoice!) }] : []),
                            ...(t.side === 'uni' && t.type !== 'Clawback' && (groupOf(t.side, t.status) === 'paid' || t.status === PART_PAID) ? [{ id: 'clawback', label: 'Record clawback', icon: 'minus' as const, onPick: () => setClawing(t) }] : []),
                            ...(t.side === 'uni' && !(s.withdrawals ?? []).some((w) => w.app === t.app) ? [{ id: 'withdrew', label: 'Student withdrew', icon: 'minus' as const, onPick: () => setLeaving(t.app) }] : []),
                            ...(manual.has(t.id) ? [{ id: 'lift-np', label: 'Lift Not payable', icon: 'refresh' as const, onPick: () => (liftNotPayable(t.id, who.name), say(`${t.id}: Not payable lifted.`)) }] : groupOf(t.side, t.status) === 'paid' || !canTick(t) ? [] : [{ id: 'not-payable', label: 'Mark not payable', icon: 'minus' as const, onPick: () => setNoPay(t) }]),
                            // Suman, 18 Nov: the RP's invoice for this line, to look at again or download
                            ...rpInvoiceOf(t).flatMap((i) => [
                              { id: `rpi-v-${i.id}`, label: 'View RP invoice', icon: 'eye' as const, onPick: () => setPreview({ name: `${rpName(i.rp)}: invoice`, file: i.file.name }) },
                              { id: `rpi-d-${i.id}`, label: 'Download RP invoice', icon: 'download' as const, onPick: () => downloadDoc({ name: `${rpName(i.rp)}: invoice`, file: i.file.name }) },
                            ]),
                            // Suman, 18 Nov (Jovial: aligned): only a line added by hand, while it isn't kept
                            ...(manualIdOf(t) && !t.frozen
                              ? [{ id: 'delete', label: 'Delete line', icon: 'trash' as const, onPick: () => ask(`Delete ${t.id}?`, 'Delete', <p>It was added by hand and isn’t invoiced or requested yet. Deleting it is logged.</p>, () => (deleteManualLine(manualIdOf(t)!, t.id, who.name), say(`${t.id} deleted.`))) }]
                              : []),
                            ...(t.reverses ? [] : [{ id: 'status', label: 'Change status', icon: 'edit' as const, onPick: () => setStatusOf(t) }]),
                            { id: 'keys', label: 'Key details', icon: 'eye', onPick: () => setKeysOf(t.app) },
                            { id: 'add-lines', label: 'Add lines', icon: 'plus', onPick: () => (setAddSide(t.side), setAddTo(t.app)) },
                            { id: 'history', label: 'History', icon: 'clock', onPick: () => setHistory(t) },
                            ...(canOpen ? [{ id: 'app', label: 'Open application', icon: 'external' as const, onPick: () => onOpenApp!(t.app) }] : t.app && !onlyApp ? [{ id: 'app', label: 'Open application', icon: 'external' as const, onPick: () => setPeekApp(t.app) }] : []),
    ];
  };
  const isCreditLine = (t: Tx) => !!t.reverses || (!!t.invoice && !!s.invoices.find((i) => i.number === t.invoice)?.credit);
  return (
    <div className={onlyApp ? 'clines clines--app' : 'ipage clines'}>
      {!onlyApp && (
      <PageHead title="Commission lines" lead="Every transaction GSP gets from universities and pays to RPs: Finance’s to-do.">
        <Button variant="secondary" iconLeft={<Icon name="upload" size={18} />} onClick={() => setBulkOut(true)}>
          Students withdrew
        </Button>
        <Button variant="secondary" iconLeft={<Icon name="download" size={18} />} onClick={exportCsv}>
          Export CSV
        </Button>
        <Button iconLeft={<Icon name="download" size={18} />} onClick={() => setXeroOut(true)}>
          Export for Xero
        </Button>
      </PageHead>
      )}

      {!onlyApp && (
      <RecordTabs
        id="clines-page"
        label="Commission lines"
        tab={page}
        setTab={(k) => (setPage(k), k === 'todo' && setTile(''))}
        tabs={[
          { key: 'todo', label: 'To do', n: todoN },
          { key: 'lines', label: 'All lines', n: res.txs.length },
          // Jovial, 13 Nov: what the next enrolments unlock, per university, with its splits
          { key: 'unlocks', label: 'Tiers to unlock', n: res.unlocks.filter((u) => u.bands.some((b) => b.more > 0)).length },
        ]}
      />
      )}

      {page === 'todo' && (
        <>
      <CommOverview res={res} toCheck={toCheck.length} onOpen={(sd, st) => (setTile(''), setV({ ...blankView(sd), statuses: st }), setPage('lines'))} />
      <Tiles label="To do" value={tile} onPick={pickTile} items={(Object.keys(TILE) as TileKey[]).map((k) => ({ key: k, n: TILE[k].n, label: TILE[k].label, tone: TILE[k].n ? TILE[k].tone : 'grey' }))} />


      {res.exceptions.length > 0 && (
        <section className="card irsec" aria-labelledby="clines-exc">
          <div className="irsec__head">
            <div className="irsec__t">
              <h2 className="irsec__title" id="clines-exc">
                Exceptions <span className="num cmuted">({res.exceptions.length})</span>
              </h2>
              <p className="irsec__note">Lines that can’t be priced safely. Held ones wait until it’s fixed; each is a task in My work, to work within 2 working days.</p>
            </div>
          </div>
          <ul className="clines__inv">
            {res.exceptions.map((x) => {
              const tab = fixIn(x.type);
              const l = res.byApp.get(x.app);
              return (
                <li key={`${x.app}-${x.type}`}>
                  <Icon name="alert" size={18} />
                  <span className="cinv__t">
                    <span className="iw-strong">
                      {x.type}
                      {x.hold ? ' · held' : ''}
                    </span>
                    <span className="iw-sub">
                      <span className="num">{x.app}</span>
                      {l ? ` · ${l.student} · ${l.uniName}` : ''}: {x.text}
                    </span>
                  </span>
                  <span className="cinv__acts">
                    {tab && nav && (
                      <Button variant="secondary" size="sm" onClick={() => nav.setup(tab, tab === 'terms' && l ? l.uni : undefined)}>
                        Fix in Setup
                      </Button>
                    )}
                    {onOpenApp && apps.some((a) => a.id === x.app) && (
                      <Button variant="secondary" size="sm" onClick={() => onOpenApp(x.app)}>
                        Open application
                      </Button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {toCheck.length > 0 && (
        <section className="card irsec clines__check" aria-labelledby="clines-check">
          <div className="irsec__head">
            <div className="irsec__t">
              <h2 className="irsec__title" id="clines-check">
                Invoices to check <span className="num cmuted">({toCheck.length})</span>
              </h2>
              <p className="irsec__note">Invoices RPs uploaded for the lines GSP requested.</p>
            </div>
          </div>
          {toCheck.length ? (
            <ul className="clines__inv">
              {toCheck.map((i) => {
                const txs = i.txs.map((id) => res.byId.get(id)).filter((x): x is Tx => !!x);
                return (
                  <li key={i.id}>
                    <Icon name="file" size={18} />
                    <span className="cinv__t">
                      <span className="iw-strong">{i.file.name}</span>
                      <span className="iw-sub">
                        {rpName(i.rp)} · {txs.map((t) => t.id).join(', ')} · {totalsText(sumBy(txs))} · sent {dayText(new Date(i.at).toISOString())}
                      </span>
                    </span>
                    <span className="cinv__acts">
                      <Button variant="secondary" size="sm" iconLeft={<Icon name="eye" size={16} />} onClick={() => setPreview({ name: `${rpName(i.rp)}: invoice`, file: i.file.name })}>
                        Preview<span className="vh"> {i.file.name}</span>
                      </Button>
                      <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} onClick={() => downloadDoc({ name: `${rpName(i.rp)}: invoice`, file: i.file.name })}>
                        Download<span className="vh"> {i.file.name}</span>
                      </Button>
                      {/* Suman, 18 Nov: check the student's details on the application before accepting */}
                      {onOpenApp &&
                        [...new Set(txs.map((t) => t.app))]
                          .filter((app) => apps.some((a) => a.id === app))
                          .map((app) => (
                            <Button key={app} variant="secondary" size="sm" iconLeft={<Icon name="external" size={16} />} onClick={() => onOpenApp(app)}>
                              Open {app}
                            </Button>
                          ))}
                      <Button variant="secondary" size="sm" onClick={() => setBack(i.id)}>
                        Send back
                      </Button>
                      <Button
                        size="sm"
                        onClick={() =>
                          ask(
                            `Accept ${rpName(i.rp)}’s invoice ${i.file.name}?`,
                            'Accept',
                            <p>
                              {txs.length} {txs.length === 1 ? 'line becomes' : 'lines become'} Approved, to pay within the agreement’s days. {rpName(i.rp)} is told (N20).
                            </p>,
                            () => (acceptRpInvoice(i.id, who.name), say(`${i.file.name} accepted: ${txs.length} ${txs.length === 1 ? 'line' : 'lines'} Approved.`)),
                          )
                        }
                      >
                        Accept
                      </Button>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="iempty">No invoices to check.</p>
          )}
        </section>
      )}

      {chaseRps.length > 0 && (
        <section className="card irsec clines__check" aria-labelledby="clines-chase">
          <div className="irsec__head">
            <div className="irsec__t">
              <h2 className="irsec__title" id="clines-chase">
                Recoveries to chase <span className="num cmuted">({toChase.length})</span>
              </h2>
              <p className="irsec__note">An RP’s share of a university’s clawback with no payment from GSP to set it against for {chaseDays} days or more (Settings). Send the RP a debit note; record it when the RP pays back.</p>
            </div>
          </div>
          <ul className="clines__inv">
            {chaseRps.map((rp) => {
              const txs = toChase.filter((t) => t.rp === rp);
              const fresh = txs.filter((t) => !t.debitNote);
              const left = sumBy(txs.map((t) => ({ ...t, amount: -t.amount - (t.recovered ?? 0) })));
              const r = ctxRps().find((x) => x.id === rp);
              return (
                <li key={rp}>
                  <Icon name="file" size={18} />
                  <span className="cinv__t">
                    <span className="iw-strong">{rpName(rp)}</span>
                    <span className="iw-sub">
                      {txs.map((t) => `${t.id}${t.debitNote ? ` (debit note ${t.debitNote})` : ''}`).join(', ')} · {totalsText(left)} to recover
                    </span>
                  </span>
                  <span className="cinv__acts">
                    {fresh.length > 0 && r && (
                      <Button
                        size="sm"
                        onClick={() =>
                          ask(
                            `Send ${rpName(rp)} a debit note for ${fresh.length} ${fresh.length === 1 ? 'recovery' : 'recoveries'}?`,
                            'Send debit note',
                            <p>{totalsText(sumBy(fresh.map((t) => ({ ...t, amount: -t.amount - (t.recovered ?? 0) }))))} to pay back. {rpName(rp)} is told (N27) and can download it on Earnings.</p>,
                            () => {
                              const number = sendDebitNote(rp, fresh.map((t) => t.id), who.name);
                              setInv(debitNote(s, r, number, fresh, todayIso()));
                              say(`Debit note ${number} sent to ${rpName(rp)}.`);
                            },
                          )
                        }
                      >
                        Send debit note<span className="vh"> to {rpName(rp)}</span>
                      </Button>
                    )}
                    {txs
                      .filter((t) => t.debitNote)
                      .map((t) => (
                        <Button
                          key={t.id}
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            ask(
                              `Record ${rpName(rp)} paying back ${t.id}?`,
                              'Record repayment',
                              <p>{money(-t.amount - (t.recovered ?? 0), t.currency)}, paid back today against debit note {t.debitNote}. The line becomes Recovered.</p>,
                              () => (recordRepayment(rp, t.id, roundMoney(-t.amount - (t.recovered ?? 0), t.currency), todayIso(), who.name), say(`${t.id} recorded as paid back.`)),
                            )
                          }
                        >
                          Paid back {t.id}
                        </Button>
                      ))}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {todoN === 0 && (
        <div className="snone">
          <p className="snone__title">Nothing to do</p>
          <p className="snone__text">No line needs Finance now. All lines has every line.</p>
        </div>
      )}
        </>
      )}

      {page === 'unlocks' && <Unlocks res={res} />}

      {page === 'lines' && (
        <>
      <div className="clines__switch" role="group" aria-label="Lines">
        {(['uni', 'rp'] as Side[]).map((k) => (
          <button key={k} type="button" className="ichip" aria-pressed={side === k} onClick={() => (setTile(''), setV(blankView(k)))}>
            {k === 'uni' ? 'Universities' : 'RPs'} <span className="num">{res.txs.filter((t) => t.side === k).length}</span>
          </button>
        ))}
      </div>

      {!onlyApp && (
      <div className="clines__switch" role="group" aria-label="Status">
        {LINE_TABS.map((t) => (
          <button key={t.key} type="button" className="ichip" aria-pressed={v.tab === t.key} onClick={() => set({ tab: t.key })}>
            {side === 'uni' ? t.label : t.rpLabel} <span className="num">{tabCount(t.key)}</span>
          </button>
        ))}
      </div>
      )}

      <section className="card stable" aria-labelledby="clines-count">
        <div className="stools">
          {!onlyApp && (
          <div className="stools__row">
            <label className="ssearch">
              <Icon name="search" size={18} />
              <span className="vh">Search lines</span>
              <input id="clines-q" type="search" placeholder="Student, GSP ID, transaction ID or invoice number" value={v.q} onChange={(e) => set({ q: e.target.value })} />
            </label>
            <Filter id="clines-who" label={side === 'uni' ? 'University' : 'RP'} all={side === 'uni' ? 'All universities' : 'All RPs'} value={v.who} options={whoOptions} labels={side === 'uni' ? uniName : rpName} onChange={(who) => set({ who })} search />
            <Filter id="clines-region" label="Sales region" all="All regions" value={v.regions} options={regions} onChange={(regions) => set({ regions })} />
            <Filter id="clines-type" label="Type" all="All types" value={v.types} options={TX_TYPES} onChange={(types) => set({ types })} />
            <Filter id="clines-status" label="Status" all="All statuses" value={v.statuses} options={STATUSES_OF[side]} onChange={(statuses) => set({ statuses })} />
            {promoOptions(res.txs, side).length > 0 && <Filter id="clines-promo" label="Promotion" all="All promotions" value={v.promos ?? []} options={promoOptions(res.txs, side)} onChange={(x) => set({ promos: x })} search />}
            {side === 'rp' && mpOptions(res.txs).length > 0 && <Filter id="clines-mp" label="Master partner" all="All master partners" value={v.mps ?? []} options={mpOptions(res.txs)} labels={rpName} onChange={(x) => set({ mps: x })} search />}
            <Filter id="clines-review" label="Review" all="Verified or not" value={v.review ?? []} options={[...REVIEW_STATES]} onChange={(x) => set({ review: x })} />
            {side === 'rp' && <Filter id="clines-applied" label="Terms applied" all="All terms" value={v.applied ?? []} options={appliedOptions(s)} onChange={(x) => set({ applied: x })} search />}
            <div className="clines__dates" role="group" aria-label="Due between">
              <TextInput id="clines-from" type="date" aria-label="Due from" value={v.from} onChange={(e) => set({ from: e.target.value })} />
              <span className="cmuted">to</span>
              <TextInput id="clines-to" type="date" aria-label="Due to" value={v.to} onChange={(e) => set({ to: e.target.value })} />
            </div>
            {filtered && (
              <button type="button" className="btn btn--link" onClick={clear}>
                Clear filters
              </button>
            )}
          </div>
          )}
          <p className="stools__count" id="clines-count" role="status">
            <span className="num">{shown.length}</span> {shown.length === 1 ? 'line' : 'lines'} · {shown.some(canTick) ? totalsText(sumBy(shown.filter(canTick))) : 'nothing payable'}
          </p>
        </div>

        {sel.length > 0 && (
          <div className="iw-bulk clines__acts" role="status">
            <span>
              <span className="num iw-strong iw-inline">{sel.length}</span> ticked · {totalsText(sumBy(sel))}
            </span>
            {side === 'uni' ? (
              <>
                <Button size="sm" disabled={!raise} onClick={() => doRaise()}>
                  Raise invoice
                </Button>
                <Button size="sm" variant="secondary" disabled={!record} onClick={() => setPaying(sel)}>
                  Record payment
                </Button>
                <Button size="sm" variant="secondary" disabled={!canCredit(sel, payerOf)} onClick={() => setCrediting(sel)}>
                  Change amount
                </Button>
                {!raise && !record && (
                  <span className="cmuted">
                    {sel.length && sel.every((t) => t.amount < 0) ? 'A credit goes on GSP’s next invoice to the university, not on its own: tick a line to invoice and it’s added.' : `Tick ${ACTION_FROM.raise.join(' or ')} lines of one institution partner (one currency) to raise an invoice, or its ${ACTION_FROM.record.join(' or ')} lines to record a payment.`}
                  </span>
                )}
              </>
            ) : (
              <>
                <Button size="sm" disabled={!request} onClick={doRequest}>
                  Request invoice
                </Button>
                <Button size="sm" variant="secondary" disabled={!pay} onClick={startPay}>
                  Mark paid
                </Button>
                {hiddenSel.length > 0 ? (
                  <span className="cmuted">
                    {hiddenSel.map((t) => t.id).join(', ')} {hiddenSel.length === 1 ? 'is a kind' : 'are kinds'} of commission {sel[0].rpName} isn’t shown (What the RP sees), so {hiddenSel.length === 1 ? 'it' : 'they'} can’t be asked for.
                  </span>
                ) : (
                  !request &&
                  !pay && (
                    <span className="cmuted">
                      {sel.every((t) => t.status === ASKED_RP) && onlyOne('rp')
                        ? `Waiting for ${sel[0].rpName}’s invoice, asked for on ${dayText(sel.map((t) => t.requested ?? '').sort()[0])}. Reminders go at ${(s.settings.reminders?.rpInvoice ?? []).join(', ')} days; when it arrives, it’s in To do › Invoices to check.`
                        : `Tick ${ACTION_FROM.request.join(' or ')} lines of one RP to ask for its invoice, or its ${ACTION_FROM.pay.join(' or ')} lines to mark them paid.`}
                    </span>
                  )
                )}
              </>
            )}
            <button type="button" className="btn btn--link" onClick={() => setTicked([])}>
              Clear
            </button>
          </div>
        )}

        {shown.length ? (
          <div className="stab-wrap">
            <table className="itab">
              <thead>
                <tr>
                  <th scope="col" className="iw-tick">
                    <Checkbox id="clines-all" checked={pg.rows.some(canTick) && pg.rows.filter(canTick).every((t) => ticked.includes(t.id))} onChange={(on) => setTicked(on ? [...new Set([...ticked, ...pg.rows.filter(canTick).map((t) => t.id)])] : ticked.filter((x) => !pg.rows.some((t) => t.id === x)))}>
                      <span className="vh">Tick every line on this page</span>
                    </Checkbox>
                  </th>
                  <th scope="col">Transaction</th>
                  <th scope="col">{onlyApp ? 'How it’s worked out' : 'Commission item'}</th>
                  {!onlyApp && <th scope="col">Application</th>}
                  {!onlyApp && <th scope="col">Course</th>}
                  <th scope="col">{onlyApp ? (side === 'uni' ? 'Invoice' : 'Bill') : side === 'uni' ? 'University' : 'RP'}</th>
                  <th scope="col">Transaction date</th>
                  <th scope="col">Due</th>
                  <th scope="col" className="ctab__num">
                    Amount
                  </th>
                  {side === 'uni' && (
                    <th scope="col" className="ctab__num">
                      GST (AUD)
                    </th>
                  )}
                  {side === 'uni' && (
                    <th scope="col" className="ctab__num">
                      Total incl. GST
                    </th>
                  )}
                  <th scope="col">Calculation ID</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="vh">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map((t) => {
                  const canOpen = !!onOpenApp && apps.some((a) => a.id === t.app);
                  return (
                    <tr key={t.id} className={[ticked.includes(t.id) ? 'is-ticked' : '', recordClass(t.status)].filter(Boolean).join(' ')}>
                      <td className="iw-tick">
                        {canTick(t) && (
                          <Checkbox id={`clines-t-${t.id}`} checked={ticked.includes(t.id)} onChange={(on) => setTicked((x) => (on ? [...x, t.id] : x.filter((y) => y !== t.id)))}>
                            <span className="vh">Tick {t.id}</span>
                          </Checkbox>
                        )}
                      </td>
                      <td>
                        <button type="button" className="btn btn--link iw-strong num" aria-label={`Open ${t.id}`} onClick={() => setOpenTx(t.id)}>{t.id}</button>
                        <span className="iw-sub">{t.type}</span>
                      </td>
                      <td>
                        {onlyApp ? t.what : SIDES[t.side]}
                        {!onlyApp && <span className="iw-sub">{t.what}</span>}
                        {t.promo && (
                          <span className="iw-sub">
                            <span className="dpill dpill--uni clines__promo" title={`Worked out on ${t.promo}`}>
                              {t.promo}
                            </span>
                          </span>
                        )}
                        <span className="iw-sub">
                          Terms applied: {applied.get(t.id)}
                          {fees.has(t.id) ? ` · worked out on a fee of ${money(fees.get(t.id)!, t.currency)}` : ''}
                        </span>
                        {onlyApp && <HowWorked steps={t.trace} id={`clhow-${t.id}`} />}
                      </td>
                      {!onlyApp && (
                      <td>
                        {canOpen || t.app ? (
                          <button type="button" className="btn btn--link num" onClick={() => (canOpen ? onOpenApp!(t.app) : setPeekApp(t.app))}>
                            {t.app}
                          </button>
                        ) : (
                          <span className="num">{t.app}</span>
                        )}{' '}
                        · {t.student}
                        <span className="iw-sub">
                          {t.uniName} · {t.course}
                        </span>
                        {invoicedFee.has(t.app) && <span className="iw-sub">Fee invoiced so far: {money(invoicedFee.get(t.app)!, t.currency)}</span>}
                      </td>
                      )}
                      {!onlyApp && <td>{t.course || <span className="cmuted">—</span>}</td>}
                      {onlyApp ? (
                        <td className="num">{(side === 'uni' ? t.invoice : t.bill) ?? <span className="cmuted">—</span>}</td>
                      ) : (
                      <td>
                        {side === 'uni' ? t.uniName : t.rpName}
                        {t.mp && <span className="iw-sub">{`Master partner · via ${t.viaRpName ?? ''}`}</span>}
                        <span className="iw-sub">
                          {side === 'uni' ? t.invoice ?? '' : [t.region, t.bill].filter(Boolean).join(' · ')}
                          {side === 'uni' && t.invoice && s.invoices.find((i) => i.number === t.invoice)?.sent ? ` · sent to ${s.invoices.find((i) => i.number === t.invoice)!.sent!.to}` : ''}
                        </span>
                      </td>
                      )}
                      <td className="num iw-nowrap">{txDateOf(t, s) ? dayText(txDateOf(t, s)) : <span className="cmuted">—</span>}</td>
                      <td className="num iw-nowrap">{isCreditLine(t) ? <span className="cmuted">—</span> : dayText(t.due)}</td>
                      <td className="num ctab__num">
                        {money(t.amount, t.currency)}
                        {!!t.gst && t.currency !== 'AUD' && <span className="iw-sub">+ GST {money(t.gst, t.currency)}</span>}
                      </td>
                      {side === 'uni' && <td className="num ctab__num">{gstOf(t) === '' ? <span className="cmuted">—</span> : money(gstOf(t) as number, t.currency)}</td>}
                      {side === 'uni' && <td className="num ctab__num">{totalOf(t) === '' ? <span className="cmuted">—</span> : money(totalOf(t) as number, t.currency)}</td>}
                      <td className="num iw-nowrap">{t.calc ?? <span className="cmuted">—</span>}</td>
                      <td>
                        <StatusPill s={t.status} />
                        {t.heldWhy && <span className="iw-sub">{t.heldWhy}</span>}
                        {t.nopayWhy && <span className="iw-sub">{t.nopayWhy}</span>}
                        {t.statusWhy && <span className="iw-sub">{t.statusWhy}</span>}
                        {/* 19 Nov (Suman): where a recovery is going */}
                        {t.status === TO_RECOVER && !t.requested && <span className="iw-sub">{`Taken off ${rpName(t.rp)}’s next invoice request with a ${t.currency} line; after ${s.settings.recoveryChaseDays} days with none, Recoveries to chase (debit note).`}</span>}
                        {t.credited && !t.reverses && <span className="iw-sub">Reversed by credit note {t.credited}; a new line takes its place</span>}
                        {t.reverses && <span className="iw-sub">Credit note: reverses {t.reverses}</span>}
                        {t.followsWhy && <span className="iw-sub">Follows {t.matches} (moved by {t.followsWhy})</span>}
                        {t.forecast && <span className="iw-sub">Forecast: the student isn’t enrolled yet</span>}
                        {t.override && (
                          <span className="iw-sub">
                            Overridden by {t.override.by}, {dayText(new Date(t.override.at).toISOString())}: {t.override.reason}
                          </span>
                        )}
                      </td>
                      <td className="iw-acts">
                        <MoreMenu
                          id={`clines-m-${t.id}`}
                          label={`More for ${t.id}`}
                          items={menuOf(t)}
                        />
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

      <InvoiceSheet doc={inv} onClose={() => setInv(null)} />
      <NotPayableSheet t={noPay} reasons={s.settings.notPayableReasons ?? []} onClose={() => setNoPay(null)} onDone={(reason) => (markNotPayable([noPay!.id], reason, who.name), say(`${noPay!.id} marked not payable.`), setNoPay(null))} />
      <PaymentSheet
        txs={paying}
        onClose={() => setPaying(null)}
        ask={ask}
        banks={xeroSettings(s).banks}
        taken={takenNos}
        onDone={(paid, less, date, instal, bank, invoice) => {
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
            recordPayment(t.uni, ids, amount, t.currency, date, who.name, Object.fromEntries(ids.map((x) => [x, paid[x]])), Object.fromEntries(instal.map((x) => [x, s.settings.partReasons[0] ?? ''])), lessIds.length ? part(amount) : bank);
            say(`${invoice ? `Invoice ${invoice} raised; ` : ''}${money(amount, t.currency)} from ${t.uniName} recorded into ${bank.name}: ${ids.length - instal.length} Paid${instal.length ? `, ${instal.length} Part paid (the rest is coming later)` : ''}${lessIds.length ? `; ${lessIds.length} paid less: credit and re-invoice next` : ''}.`);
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
          say(`${out.credits.join(', ')} credits the original in full; ${number} invoices ${money(got, cur)}, recorded Paid.`);
          setShort(null);
        }}
      />
      <XeroSheet open={!!raising} title={raising?.title ?? ''} sub={raising?.sub} body={raising?.body} taken={takenNos} go={(n) => raising?.go(n)} onClose={() => setRaising(null)} />
      <CreditSheet
        txs={crediting ?? creditFor?.txs ?? null}
        initial={creditFor?.amounts}
        why={creditFor?.why}
        creditNote={!!creditFor}
        res={res}
        taken={takenNos}
        by={who.name}
        ask={ask}
        extra={extra}
        onClose={() => (setCrediting(null), setCreditFor(null))}
        onDone={(msg) => {
          say(msg);
          setCrediting(null);
          setCreditFor(null);
          setTicked([]);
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
        onDone={(date, paid) => {
          markPaid(paidOut![0].rp, paidOut!.map((x) => x.id), date, who.name, paidOff, paid);
          say(`${paidOut!.length} ${paidOut!.length === 1 ? 'line' : 'lines'} marked paid to ${paidOut![0].rpName}.`);
          setPaidOut(null);
          setTicked([]);
        }}
      />
      <OverrideSheet
        t={over}
        onClose={() => setOver(null)}
        onSave={(o, was, now) => {
          overrideLine(over!.id, o, was, now, who.name);
          say(`${over!.id} overridden.`);
          setOver(null);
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
      <StatusSheet t={statusOf} options={statusOf ? STATUSES_OF[statusOf.side] : []} onClose={() => setStatusOf(null)} onSave={(status, why) => { const t = statusOf!; setLineStatus(t.id, status, t.status, why, who.name); say(`${t.id}: status set to ${status}.`); setStatusOf(null); }} />
      <LineRecord id={openTx} res={res0} apps={apps} students={students} who={who} say={say} onClose={() => setOpenTx(null)} onOpenApp={onOpenApp && apps.some((a) => a.id === res0.byId.get(openTx ?? '')?.app) ? (app) => (setOpenTx(null), onOpenApp(app)) : undefined} actions={(t) => menuOf(t).filter((x) => x.id !== 'open').map((x) => ({ ...x, onPick: () => (setOpenTx(null), x.onPick()) }))} />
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

/** Finance, 1 Dec: a university line paid before it was invoiced (Expected or Ready to invoice, the student enrolled). */
/** E33: a line not yet at its earned date (its trigger is still ahead). */
const beforeEarned = (t: Tx) => t.status !== READY_UNI && (RAISE_FROM as readonly string[]).includes(t.status);
const canPayEarly = (t: Tx) => t.side === 'uni' && !t.invoice && !t.forecast && t.amount > 0 && !t.adjusts && (PAY_EARLY_FROM as readonly string[]).includes(t.status);
type TileKey = 'ready' | 'overdue' | 'part' | 'request' | 'check' | 'chase' | 'approved' | 'recover' | 'lapsed';
type AskFn = ReturnType<typeof useAsk>['ask'];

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
 * then asked. A line paid less needs a reason from Settings' list; it becomes Part paid, and its RP line is ready for
 * its share of what came in.
 */
function PaymentSheet({ txs, onClose, onDone, ask, banks, taken }: { txs: Tx[] | null; onClose: () => void; onDone: (paid: Record<string, number>, less: Record<string, number>, date: string, instal: string[], bank: { name: string; got: { amount: number; currency: string } }, invoice?: string) => void; ask: AskFn; banks: BankAccount[]; taken: string[] }) {
  const [paid, setPaid] = useState<Record<string, number | null>>({});
  // Finance, 1 Dec: an early payment (the line Expected or Ready to invoice) still needs its invoice number for Xero
  const [invNo, setInvNo] = useState('');
  // R202 (27 Nov): the bank account it landed in, and what landed there in that account's currency
  const [bank, setBank] = useState('');
  const [got, setGot] = useState<number | null>(null);
  // Jovial and Suman, 19 Nov: a line paid less whose rest is coming later (instalments) stays Part paid, open for the rest
  const [later, setLater] = useState<Record<string, boolean>>({});
  const [date, setDate] = useState('');
  const [tried, setTried] = useState(false);
  const owed = (t: Tx) => roundMoney(t.amount - (t.received ?? 0), t.currency);
  useEffect(() => {
    setPaid(Object.fromEntries((txs ?? []).map((t) => [t.id, owed(t)])));
    setLater({});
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
  const landed = got ?? (bk && bk.currency === cur ? roundMoney((txs ?? []).reduce((n, t) => n + (paid[t.id] ?? 0), 0), cur) : null);
  const total = roundMoney((txs ?? []).reduce((n, t) => n + (paid[t.id] ?? 0), 0), cur);
  // Suman, 18 Nov: Finance doesn't keep part payments; a line paid less is credited in full and invoiced again at what came in
  const isLess = (t: Tx) => (paid[t.id] ?? 0) < owed(t) - 0.005;
  const lineErr = (t: Tx) => {
    const v = paid[t.id];
    // R202: a difference credited on a credit note (a minus line) is settled at its amount, with the payment it nets from
    if (t.amount < 0) return v === null || v === undefined || Number.isNaN(v) || Math.abs(v - owed(t)) > 0.005 ? `A credit: ${money(owed(t), t.currency)}.` : null;
    if (v === null || v === undefined || Number.isNaN(v) || v < 0) return 'Enter what came in (0 or more).';
    if (v > owed(t) + 0.005) return `More than the ${money(owed(t), t.currency)} still owed.`;
    return null;
  };
  const err = { lines: (txs ?? []).some(lineErr) ? 'Check each line.' : null, date: !date ? 'Choose the date.' : date > todayIso() ? 'It can’t be in the future.' : null, bank: !bk ? 'Choose the bank account it landed in.' : null, inv: !early.length ? null : !invNo.trim() ? 'Enter the invoice number.' : taken.includes(invFull) ? 'That number is already used.' : null, got: landed === null || Number.isNaN(landed) || landed <= 0 ? `Enter what landed, in ${bk?.currency ?? 'its currency'}.` : null };
  const go = () => {
    setTried(true);
    if (err.lines || err.date || err.bank || err.got || err.inv || !txs) return;
    const instal = txs.filter((t) => isLess(t) && later[t.id]);
    const less = txs.filter((t) => isLess(t) && !later[t.id]);
    // R202: a line paid less for good keeps what came in, and the rest is written off (Not owed or Won't be collected)
    const full = txs;
    const body = (
      <p>
        {full.length - instal.length ? `${full.length - instal.length} ${full.length - instal.length === 1 ? 'line becomes' : 'lines become'} Paid, and the matching RP lines Ready to request.` : ''}
        {instal.length ? ` ${instal.length} ${instal.length === 1 ? 'line stays' : 'lines stay'} Part paid, open for the rest (chased when overdue).` : ''}
        {less.length ? ` ${less.length} paid less for good: Write off the rest opens next, to say whether the rest is not owed or won’t be collected.` : ''} Into {bank} ({money(landed ?? 0, bk?.currency ?? cur)} landed).
        {early.length ? ` Paid early: invoice ${invFull} is raised for ${early.length === 1 ? 'it' : `these ${early.length} lines`} first, and goes to Xero in the month’s export.` : ''}
      </p>
    );
    ask(`Record ${money(roundMoney(full.reduce((n, t) => n + (paid[t.id] ?? 0), 0), cur), cur)} received from ${txs[0].uniName} on ${dayText(date)}?`, 'Record payment', body, () =>
      onDone(Object.fromEntries(full.map((t) => [t.id, roundMoney(paid[t.id] ?? 0, cur)])), Object.fromEntries(less.map((t) => [t.id, roundMoney(owed(t) - (paid[t.id] ?? 0), cur)])), date, instal.map((t) => t.id), { name: bank, got: { amount: roundMoney(landed ?? 0, bk?.currency ?? cur), currency: bk?.currency ?? cur } }, early.length ? invFull : undefined),
    );
  };
  return (
    <Sheet open={!!txs} onClose={onClose} center expandable className="iform" title="Record payment" sub={txs ? `${txs.length} ${txs.length === 1 ? 'line' : 'lines'} from ${txs[0].uniName}: ${money(total, cur)} received` : undefined} footer={<Foot onClose={onClose} label="Record payment" onGo={go} />}>
      <div className="iform__grid">
        {(txs ?? []).map((t) => (
          <div key={t.id} className="iform__wide cpay__line">
            <Field id={`cpay-${t.id}`} label={`${t.id} · ${t.student}${t.invoice ? ` · invoice ${t.invoice}` : ''}: received (${t.currency})`} required error={tried ? lineErr(t) : null} hint={isLess(t) ? (later[t.id] ? 'The rest is coming later: the line stays Part paid, open for the rest.' : 'Paid less for good: the rest is written off next (not owed, or won’t be collected).') : `Still owed: ${money(owed(t), t.currency)}`}>
              <TextInput id={`cpay-${t.id}`} inputMode="decimal" value={numText(paid[t.id] ?? null)} invalid={tried && !!lineErr(t)} onChange={(e) => setPaid((x) => ({ ...x, [t.id]: numOf(e.target.value) }))} />
            </Field>
            {isLess(t) && (
              <Checkbox id={`cpay-later-${t.id}`} checked={!!later[t.id]} onChange={(on) => setLater((x) => ({ ...x, [t.id]: on }))}>
                The rest is coming later (instalments)
              </Checkbox>
            )}
          </div>
        ))}
        {early.length > 0 && (
          <Field id="cpay-inv" label="Invoice number" required error={tried ? err.inv : null} className="iform__wide" hint={`Paid early: ${early.map((t) => t.id).join(', ')} ${early.length === 1 ? 'isn’t' : 'aren’t'} invoiced yet. Finance’s number for the invoice; it’s raised first and goes to Xero in the month’s export.`}>
            <TextInput id="cpay-inv" value={invNo} invalid={tried && !!err.inv} onChange={(e) => setInvNo(e.target.value)} />
          </Field>
        )}
        <Field id="cpay-date" label="Date received" required error={tried ? err.date : null}>
          <TextInput id="cpay-date" type="date" value={date} invalid={tried && !!err.date} onChange={(e) => setDate(e.target.value)} />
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
  const err = { amount: amount === null || Number.isNaN(amount) ? 'Enter the right amount.' : amount === t.amount ? 'It’s already this amount.' : null, why: why.trim() ? null : mode === 'invoiced' ? 'Say why it changes.' : 'Say what was wrong.' };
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
      {inv && <p className="cline">Until the month’s Export for Xero, an invoiced line can be changed here. After that, use Change amount or Credit note.</p>}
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
  const rest = roundMoney(t.amount - (t.received ?? 0), t.currency);
  const go = () => {
    setTried(true);
    if (!reason || !kind) return;
    ask(`Write off ${money(rest, t.currency)} on ${t.id}?`, 'Write off', <p>The line counts as Paid at {money(t.received ?? 0, t.currency)}. Its RP line stays at its share of what came in. {kind === kinds[1] ? 'In the month’s Xero export it’s a credit note coded to bad debt.' : 'In the month’s Xero export it’s a credit note against the line’s revenue account.'}</p>, () => onDone(rest, reason, kind));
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
          <TextInput id="ccb-date" type="date" value={date} invalid={tried && !!err.date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field id="ccb-why" label="Why" required error={tried ? err.reason : null} className="iform__wide" hint="Shown to the RP with its recovery.">
          <TextInput id="ccb-why" value={reason} placeholder="Like: the student withdrew in the first semester" invalid={tried && !!err.reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

/** Mark paid: the day GSP paid, then asked. */
function PaidSheet({ txs, onClose, onDone, ask }: { txs: Tx[] | null; onClose: () => void; onDone: (date: string, paid?: RpPayment['paid']) => void; ask: AskFn }) {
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
    ask(`Mark ${txs.length} ${txs.length === 1 ? 'line' : 'lines'} paid to ${txs[0].rpName}: ${totalsText(sums)}?`, 'Mark paid', <p>Paid on {dayText(date)}{paid ? `: ${money(paid.amount, paid.currency)}${paid.rate ? ` at ${paid.rate} ${cur} per ${from}` : ''}` : ''}. {txs[0].rpName} is told.</p>, () => onDone(date, paid));
  };
  const codes = [...new Set([from, ...fx.map((r) => r.code)].filter(Boolean))];
  return (
    <Sheet open={!!txs} onClose={onClose} center className="iform" title="Mark paid" sub={txs ? `${txs.length} ${txs.length === 1 ? 'line' : 'lines'} to ${txs[0].rpName}: ${totalsText(sums)}` : undefined} footer={<Foot onClose={onClose} label="Mark paid" onGo={go} />}>
      <div className="iform__grid">
        <Field id="cpaid-date" label="Date paid" required error={tried ? err.date : null}>
          <TextInput id="cpaid-date" type="date" value={date} invalid={tried && !!err.date} onChange={(e) => setDate(e.target.value)} />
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
              <Field id="cpaid-rate" label={`Exchange rate (${cur} per ${from})`} required error={tried ? err.rate : null} hint="From this week’s Currency exchange; change it to the rate the bank used.">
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
        <Field id="cst-status" label="New status" required error={tried ? err.status : null} hint="It stays until it’s changed again: the worked-out status no longer moves it.">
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

/** Override one line: amount, due date, hold, and why (required). */
function OverrideSheet({ t, onClose, onSave }: { t: Tx | null; onClose: () => void; onSave: (o: { amount: number | null; due: string | null; hold: boolean; reason: string }, was: string, now: string) => void }) {
  const [amount, setAmount] = useState<number | null>(null);
  const [due, setDue] = useState('');
  const [hold, setHold] = useState(false);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!t) return;
    setAmount(t.amount);
    setDue(t.due);
    setHold(!!t.override?.hold);
    setReason('');
    setTried(false);
  }, [t]);
  if (!t) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  // Finance, 1 Dec: an invoiced (or requested) line never changes (R202): its amount isn't overridden here, Change amount posts the difference
  const locked = !!t.invoice || !!t.bill || !!t.requested;
  const err = { amount: !locked && !(amount !== null && amount >= 0) ? 'Enter the amount.' : null, due: !due ? 'Choose the date.' : null, reason: !reason.trim() ? 'Say why.' : null };
  const desc = (a: number, d: string, h: boolean) => `${money(a, t.currency)}, due ${dayText(d)}${h ? ', held' : ''}`;
  const go = () => {
    setTried(true);
    if (Object.values(err).some(Boolean)) return;
    onSave({ amount: locked || amount === t.base.amount ? null : amount, due: due === t.base.due ? null : due, hold, reason: reason.trim() }, desc(t.amount, t.due, !!t.override?.hold), desc(locked ? t.amount : amount!, due, hold));
  };
  return (
    <Sheet open onClose={onClose} center className="iform" title={`Override ${t.id}`} sub={`${SIDES[t.side]} · ${t.what}`} footer={<Foot onClose={onClose} label="Save" onGo={go} />}>
      <div className="iform__grid">
        <Field id="cov-amount" label={`Amount (${t.currency})`} required={!locked} error={tried ? err.amount : null} hint={locked ? `${t.invoice ? `Invoiced on ${t.invoice}` : 'Requested by the RP'}: the amount doesn’t change here.${t.side === 'uni' && t.invoice ? ' Use Change amount or Credit note: only the difference is posted.' : ''}` : `Worked out: ${money(t.base.amount, t.currency)}`}>
          <TextInput id="cov-amount" inputMode="decimal" value={numText(locked ? t.amount : amount)} disabled={locked} invalid={tried && !!err.amount} onChange={(e) => setAmount(numOf(e.target.value))} />
        </Field>
        <Field id="cov-due" label="Due date" required error={tried ? err.due : null} hint={`Worked out: ${dayText(t.base.due)}`}>
          <TextInput id="cov-due" type="date" value={due} invalid={tried && !!err.due} onChange={(e) => setDue(e.target.value)} />
        </Field>
        <Field id="cov-hold" label="Hold" hint="A held line never becomes ready by itself until the hold is taken off.">
          <SelectInput id="cov-hold" value={hold ? 'Yes' : 'No'} onChange={(e) => setHold(e.target.value === 'Yes')}>
            {YES_NO.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field id="cov-reason" label="Reason" required error={tried ? err.reason : null} className="iform__wide">
          <TextInput id="cov-reason" value={reason} invalid={tried && !!err.reason} placeholder="Like: the university paid a lower rate for this intake" onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

/** Send back an RP's invoice, with why (free text, required): its lines show Sent back and the RP is told (N19). */
function SendBack({ open, file, reasons, onClose, onSend }: { open: boolean; file: string; reasons: string[]; onClose: () => void; onSend: (reason: string) => void }) {
  // Lav, 18 Nov: a reason from Settings; Other (or no list) asks for a few words
  const [why, setWhy] = useState('');
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setWhy('');
    setReason('');
    setTried(false);
  }, [open]);
  const other = !reasons.length || why === reasons[reasons.length - 1];
  const text = other ? [why, reason.trim()].filter(Boolean).join(': ') : why;
  const ok = !!why || !reasons.length ? (other ? !!reason.trim() : true) : false;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="iform"
      title={`Send back ${file}?`}
      sub="Its lines show Sent back, and the RP is told why."
      footer={
        <Foot
          onClose={onClose}
          label="Send back"
          onGo={() => {
            setTried(true);
            if (ok) onSend(text);
          }}
        />
      }
    >
      {reasons.length > 0 && (
        <Field id="cback-why" label="Why" required error={tried && !why ? 'Choose why it’s sent back.' : null}>
          <SelectInput id="cback-why" value={why} placeholder="Choose" onChange={(e) => setWhy(e.target.value)}>
            {reasons.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </SelectInput>
        </Field>
      )}
      {other && (
        <Field id="cback-reason" label="In a few words" required error={tried && !reason.trim() ? 'Say why it’s sent back.' : null}>
          <div className="control iform__area">
            <textarea id="cback-reason" className="control__input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        </Field>
      )}
    </Sheet>
  );
}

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
