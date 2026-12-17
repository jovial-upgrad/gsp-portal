// Jovial, 17 Dec (R507, R536): the portal no longer records part payments, short payments (Paid less) or write-offs. The
// PRD keeps the old records readable for migrated data, so these tests write those records as migrated data holds them
// (the store's old shortPayment and writeOff, without their forms), and check the engine still reads them.
let n = 0;
const rid = (p) => `${p}-legacy-${++n}`;
/** Edit while the line isn't in an Export for Xero yet; credit once it has gone out (R281). */
export const shortPathOf = (store, tx) => (store.exportedTx(store.commState(), tx) ? 'credit' : 'edit');
/** A short payment record (R281), its path by `shortPathOf`, with what the old action did to the lines. */
export function shortPayment(store, engine, items, number, reason, date, by, cur, extra = []) {
  const out = { credits: [], invoice: '', paid: [], edited: [] };
  const round = (x) => Math.round(x * 100) / 100;
  store.setComm((s) => engine.settleAll(s, store.ctxOf(), extra));
  const res0 = engine.compute(store.commState(), store.ctxOf(), extra);
  const edits = items.filter((x) => shortPathOf(store, x.tx) === 'edit');
  const credits = items.filter((x) => shortPathOf(store, x.tx) === 'credit');
  const at = Date.now();
  const rec = (x, path, more = {}) => {
    const t = res0.byId.get(x.tx);
    return { id: rid('sp'), tx: x.tx, invoice: x.invoice, uni: x.uni, invoiced: t?.amount ?? x.paid, paid: round((path === 'edit' ? t?.received ?? 0 : 0) + x.paid), path, reason, date, by, at, ...more };
  };
  if (edits.length) {
    const recs = edits.map((x) => rec(x, 'edit'));
    store.setComm((s) => {
      let next = { ...s, shorts: [...(s.shorts ?? []), ...recs] };
      recs.forEach((r) => {
        const fr = next.frozen[r.tx];
        next = { ...next, frozen: fr ? { ...next.frozen, [r.tx]: { ...fr, amount: r.paid, base: r.paid } } : next.frozen, overrides: [...next.overrides, { id: rid('ov'), tx: r.tx, amount: r.paid, due: null, hold: false, reason: `Paid less: ${reason}`, by, at, via: 'Edit amount' }] };
      });
      return next;
    });
    store.setComm((s) => engine.settleAll(s, store.ctxOf(), extra));
    store.recordPayment(edits[0].uni, edits.map((x) => x.tx), round(edits.reduce((a, x) => a + x.paid, 0)), cur, date, by, Object.fromEntries(edits.map((x) => [x.tx, x.paid])), {});
    out.edited = edits.map((x) => x.tx);
    out.paid.push(...out.edited);
  }
  if (credits.length) {
    const recs = credits.map((x) => rec(x, 'credit', { reissue: number.trim() }));
    out.credits = store.creditAndReinvoice(credits.map((x) => ({ tx: x.tx, invoice: x.invoice, uni: x.uni, amount: x.paid })), `Paid less: ${reason}`, by, true, number);
    store.setComm((s) => ({ ...s, shorts: [...(s.shorts ?? []), ...recs.map((r) => ({ ...r, credit: out.credits.find((c) => c.startsWith(`CN-${r.invoice}`)) }))] }));
    store.setComm((s) => engine.settleAll(s, store.ctxOf(), extra));
    const res = engine.compute(store.commState(), store.ctxOf(), extra);
    const fresh = res.txs.filter((t) => t.side === 'uni' && t.invoice === number.trim() && !t.credited);
    if (fresh.length) store.recordPayment(credits[0].uni, fresh.map((t) => t.id), round(fresh.reduce((a, t) => a + t.amount, 0)), cur, date, by, Object.fromEntries(fresh.map((t) => [t.id, t.amount])), {});
    out.invoice = number.trim();
    out.paid.push(...fresh.map((t) => t.id));
  }
  return out;
}
/** A write-off record (Q44, R202), as migrated data holds it. */
export function writeOff(store, tx, amount, reason, by, kind) {
  store.setComm((s) => ({ ...s, writeOffs: [...(s.writeOffs ?? []), { id: rid('wo'), tx, amount, reason, by, at: Date.now(), ...(kind ? { kind } : {}) }] }));
}
