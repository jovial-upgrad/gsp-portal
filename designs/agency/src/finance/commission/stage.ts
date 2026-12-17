// Stage + Status for a commission line (Jovial, 17 Dec: "Just like how Nesil's prototype has a stage-wise frame, we will
// need one for Finance also"). Prototype only: GSP · Finance, on a commission line's record, picks any stage and status
// and the line goes there. The stages are the model's status groups (GROUPS, numbered), their statuses the side's own
// (STATUSES_OF via GROUPS); a credit note and a clawback (TX_TYPES) are the two ways a paid university line goes on.
// Nothing sets a status: each pick writes the records the engine works statuses out from (invoices, receipts,
// requests, the RP's invoices, payments, holds, Not payable, credit notes, clawbacks), as the real actions would, and the
// engine gives the status. A status the records can't give a line (Ready to invoice before its date, say) isn't offered.
import { addDays, type Result, type Tx } from './engine';
import { nextInvoiceNumber } from './engine';
import { GROUPS, MINUS_TYPES, OWED_UNI, RECOVERED, SENT_BACK, TO_RECOVER, type CommState, type Override, type Side, type TxStatus, type TxType } from './model';

/** One pick in the pop-up: a status, and for a paid university line, how it was settled after (a credit note, a clawback). */
export type StageItem = { key: string; status: TxStatus; label: string; via?: TxType };
export type Stage = { n: number; label: string; items: StageItem[] };
/** Works a state out: the state as kept (new lines get their IDs) and the engine's result on it. */
export type Run = (s: CommState) => { s: CommState; res: Result };
type Who = { by: string; today: string; at: number };

// the two minus types that follow a paid university line (the model's list, not spelled here)
const CREDIT = MINUS_TYPES.find((x) => x === 'Credit note') as TxType;
const CLAWBACK = MINUS_TYPES.find((x) => x === 'Clawback') as TxType;
const isRecovery = (t: Pick<Tx, 'type'>) => t.type === 'Recovery';

/** The stages for a line: the model's status groups in order, each with this side's statuses. */
export function stagesOf(t: Pick<Tx, 'side' | 'type'>): Stage[] {
  const side: Side = t.side;
  const out: Stage[] = [];
  // numbered as the model's groups, so a stage keeps its number on every line (Nesil's: a stage with no status here is left out)
  GROUPS.forEach((g, i) => {
    let sts = [...(g[side] as readonly TxStatus[])];
    // a recovery line is only ever To recover or Recovered
    if (isRecovery(t)) sts = sts.filter((x) => x === TO_RECOVER || x === RECOVERED);
    const items: StageItem[] = sts.map((st) => ({ key: st, status: st, label: st }));
    if (side === 'uni' && sts.includes('Paid') && t.type !== CLAWBACK) [CREDIT, CLAWBACK].forEach((v) => items.push({ key: `Paid|${v}`, status: 'Paid', label: `Paid · ${v}`, via: v }));
    if (items.length) out.push({ n: i + 1, label: g.label, items });
  });
  return out;
}

/** Where the line is now, as one of the picks. */
export function itemNow(t: Tx, res: Result): string {
  if (t.side === 'uni' && t.status === 'Paid') {
    if (t.creditSettled) return `Paid|${CREDIT}`;
    if (res.txs.some((x) => x.claws === t.id)) return `Paid|${CLAWBACK}`;
  }
  return t.status;
}

/** The university line an RP line follows (the engine's anchor: the line it matches, else the application's first course commission). */
export function anchorOf(t: Tx, res: Result): Tx | undefined {
  if (t.side === 'uni') return t;
  const uni = res.txs.filter((x) => x.app === t.app && x.side === 'uni');
  return (t.matches ? res.byId.get(t.matches) : undefined) ?? uni.find((x) => x.type === 'Course commission' && !x.adjusts && !x.credited && !x.reverses) ?? uni.find((x) => x.type === 'Course commission' && !x.adjusts) ?? uni.find((x) => !x.adjusts);
}

/** A university line and everything that follows it: its clawback lines, and the RP and MP lines that match either. */
function familyOf(u: Tx, res: Result): Set<string> {
  const ids = new Set([u.id, ...res.txs.filter((x) => x.claws === u.id || x.reverses === u.id).map((x) => x.id)]);
  res.txs.forEach((x) => x.side === 'rp' && x.matches && ids.has(x.matches) && ids.add(x.id));
  return ids;
}

/** Takes the lines out of every record that moves a status, so the engine works them out afresh (as if never acted on). */
export function strip(s: CommState, ids: Set<string>): CommState {
  const keep = (txs: string[]) => txs.filter((x) => !ids.has(x));
  const omit = <T extends Record<string, unknown> | undefined>(m: T): T => (m ? (Object.fromEntries(Object.entries(m).filter(([k]) => !ids.has(k))) as T) : m);
  const frozen = { ...s.frozen };
  // a line the rules make is worked out again; one entered by hand (or a credit note's new line) stays as kept
  ids.forEach((id) => frozen[id] && !frozen[id].key.includes('|man:') && !/#r\d+$/.test(frozen[id].key) && delete frozen[id]);
  return {
    ...s,
    frozen,
    invoices: s.invoices.map((i) => ({ ...i, txs: keep(i.txs) })).filter((i) => i.txs.length),
    receipts: s.receipts.map((r) => ({ ...r, txs: keep(r.txs), paid: omit(r.paid), short: omit(r.short), gross: omit(r.gross) })).filter((r) => r.txs.length),
    requests: s.requests.map((r) => ({ ...r, txs: keep(r.txs) })).filter((r) => r.txs.length),
    rpInvoices: s.rpInvoices.map((r) => ({ ...r, txs: keep(r.txs) })).filter((r) => r.txs.length),
    rpPayments: s.rpPayments.map((r) => ({ ...r, txs: keep(r.txs), recovered: omit(r.recovered) })).filter((r) => r.txs.length),
    debitNotes: (s.debitNotes ?? []).map((r) => ({ ...r, txs: keep(r.txs) })).filter((r) => r.txs.length),
    credits: (s.credits ?? []).map((r) => ({ ...r, txs: keep(r.txs) })).filter((r) => r.txs.length),
    refunds: (s.refunds ?? []).map((r) => ({ ...r, txs: keep(r.txs) })).filter((r) => r.txs.length),
    writeOffs: (s.writeOffs ?? []).filter((x) => !ids.has(x.tx)),
    clawbacks: (s.clawbacks ?? []).filter((x) => !ids.has(x.tx)),
    shorts: (s.shorts ?? []).filter((x) => !ids.has(x.tx)),
    notPayable: (s.notPayable ?? []).filter((x) => !ids.has(x.tx)),
    // a hold and a status set by hand come off; the line's other overrides (its amount, its date) stay
    overrides: s.overrides.map((o) => (ids.has(o.tx) && (o.hold || o.status) ? { ...o, hold: false, status: undefined } : o)),
  };
}

/* the records, as the real actions write them */
const uid = (p: string, w: Who, n = 0) => `${p}-stage-${w.at.toString(36)}${n ? `-${n}` : ''}`;
const fileOf = (t: Tx) => ({ name: `${t.rpName} invoice ${t.id}.pdf`, size: 0 });
function invoice(s: CommState, u: Tx, w: Who, late = false): CommState {
  // late: dated so it fell due yesterday (Due in 1 day, raised 2 days ago), so the engine reads it Overdue
  const date = late ? addDays(w.today, -2) : w.today;
  return { ...s, invoices: [...s.invoices, { number: nextInvoiceNumber(s, u.uni, date), uni: u.uni, date, txs: [u.id], by: w.by, at: w.at, ...(late ? { dueDays: 1 } : {}) }] };
}
// a receipt with no amount for the line pays it in full (the engine's rule)
const receipt = (s: CommState, u: Tx, w: Who): CommState => ({ ...s, receipts: [...s.receipts, { id: uid('rc', w), uni: u.uni, txs: [u.id], amount: u.amount, paid: {}, short: {}, date: w.today, by: w.by, at: w.at + 1 }] });
function hold(s: CommState, t: Tx, w: Who, reason: string): CommState {
  const last = [...s.overrides].filter((o) => o.tx === t.id).sort((a, b) => b.at - a.at)[0];
  const o: Override = { id: uid('ov', w), tx: t.id, amount: last?.amount ?? null, due: last?.due ?? null, hold: true, reason, by: w.by, at: w.at + 2 };
  return { ...s, overrides: [...s.overrides, o] };
}
const notPayable = (s: CommState, t: Tx, w: Who): CommState => ({ ...s, notPayable: [...(s.notPayable ?? []), { id: uid('np', w), tx: t.id, reason: s.settings.notPayableReasons?.[0] ?? '', by: w.by, at: w.at + 2 }] });
const request = (s: CommState, t: Tx, w: Who): CommState => ({ ...s, requests: [...s.requests, { id: uid('rq', w), rp: t.rp, txs: [t.id], date: w.today, by: w.by, at: w.at + 3 }] });
function rpInvoice(s: CommState, t: Tx, w: Who, state: 'To check' | 'Approved' | 'Sent back', decidedAt = w.at + 5): CommState {
  const decided = state === 'To check' ? {} : { decided: { by: w.by, at: decidedAt }, ...(state === SENT_BACK ? { reason: s.settings.sendBackReasons?.[0] ?? '' } : {}) };
  return { ...s, rpInvoices: [...s.rpInvoices, { id: uid('ri', w), rp: t.rp, file: fileOf(t), txs: [t.id], by: t.rpName, at: w.at + 4, state, date: w.today, ...decided }] };
}
const rpPaid = (s: CommState, t: Tx, w: Who, more: Partial<CommState['rpPayments'][number]> = {}, n = 0): CommState => ({ ...s, rpPayments: [...s.rpPayments, { id: uid('rpp', w, n), rp: t.rp, txs: [t.id], date: w.today, by: w.by, at: w.at + 6 + n, ...more }] });

/** The university line at a status, by its records (from a line stripped of them). */
function uniTo(s: CommState, u: Tx, st: TxStatus, w: Who, why: string): CommState {
  if (st === 'Invoiced') return invoice(s, u, w);
  if (st === 'Overdue') return invoice(s, u, w, true);
  if (st === 'Paid') return receipt(invoice(s, u, w), u, w);
  if (st === 'Held') return hold(s, u, w, why);
  if (st === 'Not payable') return notPayable(s, u, w);
  // Expected and Ready to invoice: as the line's dates make it
  return s;
}

/**
 * The records that put a line at a pick, worked out on `start`. Returns the state to keep and the line to show (a
 * clawback's recovery line is a new line), or null when the records can't get there.
 */
export function planMove(start: CommState, t: Tx, it: StageItem, res: Result, run: Run, w: Who): { s: CommState; show: string } | null {
  const why = `${it.label} (prototype)`;
  if (t.side === 'uni') {
    // Jovial, 17 Dec: a credit note's minus line on a line paid in full: Owed to the university until GSP refunds it
    // (a refund record, as Mark refunded writes), then Paid. Its other records (the credit note) stay as they are.
    if (t.onCreditNote && (t.status === OWED_UNI || t.refunded)) {
      if (it.status !== OWED_UNI && it.status !== 'Paid') return null;
      const kept = { ...start, refunds: (start.refunds ?? []).map((r) => ({ ...r, txs: r.txs.filter((x) => x !== t.id) })).filter((r) => r.txs.length) };
      return { s: it.status === 'Paid' ? { ...kept, refunds: [...(kept.refunds ?? []), { id: uid('rf', w), uni: t.uni, txs: [t.id], date: w.today, by: w.by, at: w.at + 7 }] } : kept, show: t.id };
    }
    let s = strip(start, familyOf(t, res));
    s = uniTo(s, t, it.status, w, why);
    if (it.via === CREDIT) {
      const inv = s.invoices.find((i) => i.txs.includes(t.id))!;
      s = { ...s, credits: [...(s.credits ?? []), { number: `CN-${inv.number}`, invoice: inv.number, uni: t.uni, date: w.today, txs: [t.id], revised: {}, fees: {}, reason: why, by: w.by, at: w.at + 7 }] };
    }
    if (it.via === CLAWBACK) s = { ...s, clawbacks: [...(s.clawbacks ?? []), { id: uid('cb', w), tx: t.id, amount: t.amount, reason: why, date: w.today, by: w.by, at: w.at + 7 }] };
    return { s, show: t.id };
  }
  const u = anchorOf(t, res);
  if (!u) return null;
  // a recovery line: To recover until a payment sets it off, or the RP pays it back (after GSP's debit note)
  if (isRecovery(t)) {
    let s = strip(start, new Set([t.id]));
    if (it.status === RECOVERED) s = rpPaid(s, t, w, { recovered: { [t.id]: -t.amount }, repaid: true });
    return { s, show: t.id };
  }
  // what GSP's line must be for the RP's to get there (rpStatus): Expected while it's expected, Waiting while it's
  // due or invoiced, Paid once GSP has its money; a hold and Not payable take it as it is
  const need: TxStatus | null = it.status === 'Expected' ? 'Expected' : it.status === 'Waiting for university' ? 'Invoiced' : it.status === 'On hold' || it.status === 'Not payable' ? null : 'Paid';
  let s = start;
  if (need && !(need === 'Paid' && u.status === 'Paid' && !u.creditSettled)) {
    s = strip(s, familyOf(u, res));
    s = uniTo(s, u, need, w, why);
  }
  s = strip(s, new Set([t.id]));
  const st = it.status;
  if (st === 'On hold') return { s: hold(s, t, w, why), show: t.id };
  if (st === 'Not payable') return { s: notPayable(s, t, w), show: t.id };
  if (['Expected', 'Waiting for university', 'Ready to request'].includes(st)) return { s, show: t.id };
  s = request(s, t, w);
  if (st === 'Invoice requested') return { s, show: t.id };
  if (st === 'Invoice in review') return { s: rpInvoice(s, t, w, 'To check'), show: t.id };
  if (st === SENT_BACK) return { s: rpInvoice(s, t, w, 'Sent back'), show: t.id };
  if (st === 'Overdue to pay') {
    // approved long enough ago that the RP's Pay within has passed: its due date when approved today, then that many days back
    const now = run(rpInvoice(s, t, w, 'Approved')).res.byId.get(t.id);
    const days = now?.due ? Math.round((Date.parse(now.due) - Date.parse(w.today)) / 86_400_000) : 0;
    return { s: rpInvoice(s, t, w, 'Approved', Date.parse(addDays(w.today, -(days + 1)))), show: t.id };
  }
  s = rpInvoice(s, t, w, 'Approved');
  if (st === 'Approved') return { s, show: t.id };
  s = rpPaid(s, t, w);
  if (st === 'Paid') return { s, show: t.id };
  // To recover, Recovered: the university claws back GSP's line, and the RP's share comes back as a recovery line
  s = { ...s, clawbacks: [...(s.clawbacks ?? []), { id: uid('cb', w), tx: u.id, amount: u.amount, reason: why, date: w.today, by: w.by, at: w.at + 7 }] };
  const r1 = run(s);
  const rec = r1.res.txs.find((x) => isRecovery(x) && x.app === t.app && x.rp === t.rp && (x.mp ?? '') === (t.mp ?? '') && !!x.matches && r1.res.byId.get(x.matches)?.claws === u.id);
  if (!rec) return null;
  if (st === TO_RECOVER) return { s: r1.s, show: rec.id };
  return { s: rpPaid(r1.s, rec, w, { recovered: { [rec.id]: -rec.amount }, repaid: true }, 1), show: rec.id };
}

/** Did the plan land: the line shown is at the pick's status (and settled the pick's way)? */
export function landed(res: Result, show: string, it: StageItem): boolean {
  const x = res.byId.get(show);
  if (!x || x.status !== it.status) return false;
  if (it.via === CREDIT) return !!x.creditSettled;
  if (it.via === CLAWBACK) return res.txs.some((y) => y.claws === x.id);
  return x.side !== 'uni' || x.status !== 'Paid' || !x.creditSettled;
}
