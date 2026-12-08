// A line's life (Jovial, 2 Dec, working session with Finance): lines only for the student's primary application;
// Not payable once an application ends or isn't enrolled N days after the course start; dates follow the course start;
// lines added by hand at any stage; an invoice raised before the earned date; an invoiced line edited in place until
// it's exported; an application put on another terms version; the formula in the working; and credit notes end to end.
// Runs the engine and the store over the seeded records (no browser).
//   cd designs/agency && node tests/unit/line-rules.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const A = await vite.ssrLoadModule('/src/data/applications.ts');
  const S = await vite.ssrLoadModule('/src/data/students.ts');
  const apps0 = A.sampleApplications();
  const studs0 = S.sampleStudents('');
  const run = (apps = apps1, studs = studs1) => {
    const extra = store.enrolmentsOf(apps, studs);
    // as the portal does (useLines): lines get their IDs and acted-on lines are kept in the store
    store.setComm((s) => engine.settleAll(s, store.ctxOf(), extra));
    return { extra, res: engine.compute(store.commState(), store.ctxOf(), extra) };
  };
  const linesOf = (res, app, side) => res.txs.filter((t) => t.app === app && (!side || t.side === side));
  const before = (s) => A.STATUS_ORDER.indexOf(s) < A.STATUS_ORDER.indexOf('acceptrec');
  // a sample application not yet at Confirmation letter received, whose course has university terms
  const terms = new Set(store.commState().terms.map((t) => t.uni));
  const ctx = store.ctxOf();
  const hasTerms = (a) => terms.has(ctx.course(a.courseId)?.uni);
  const early = apps0.filter((a) => a.status !== 'closed' && before(a.status) && hasTerms(a));
  // a test student of its own for each case, so another application of theirs can't decide which one is primary
  let n = 0;
  const studs1 = [...studs0];
  const soloOf = (list) => {
    const a = list[n++ % list.length];
    const sid = `S-T-${n}`;
    studs1.push({ ...studs0.find((x) => x.id === a.studentId), id: sid });
    const own = { ...a, id: `A-T-${n}`, studentId: sid };
    apps1.push(own);
    return own;
  };
  const apps1 = [...apps0];
  const est = (a, fees) => ({ ...a, status: 'acceptrec', fees: { tuition: 20000, ...(fees ?? {}) } });

  /* ---------- E27: only the student's primary application earns ---------- */
  {
    const x = soloOf(early);
    const y = { ...est(x), id: 'A-T-SECOND', created: x.created + 1000 };
    const apps = apps1.map((a) => (a.id === x.id ? est(x) : a)).concat(y);
    const r1 = run(apps).res;
    ok('E27 the primary application (the first, by default) has lines', linesOf(r1, x.id, 'uni').length > 0);
    ok('E27 a secondary application has no lines at all', linesOf(r1, y.id).length === 0);
    const studs = studs1.map((s) => (s.id === x.studentId ? { ...s, primaryApp: y.id } : s));
    const r2 = run(apps, studs).res;
    ok('E27 when the other one is made primary, it gets the lines and the first loses them', linesOf(r2, y.id, 'uni').length > 0 && linesOf(r2, x.id).length === 0);
  }
  {
    // lines already acted on stay on an application that stops being primary, exactly as they were
    const { res } = run();
    const kept = res.txs.find((t) => t.side === 'uni' && t.frozen && t.invoice && !t.adjusts && apps0.some((a) => a.id === t.app));
    const x = apps0.find((a) => a.id === kept.app);
    const y = { ...x, id: 'A-T-NEWPRIMARY', status: 'acceptrec', created: x.created - 1000, fees: { tuition: 20000 } };
    const r = run(apps1.concat(y)).res;
    const still = linesOf(r, x.id, 'uni');
    ok('E27 an invoiced line stays on an application that stops being primary', still.some((t) => t.id === kept.id && t.amount === kept.amount && t.status === kept.status), `${still.map((t) => `${t.id} ${t.status}`)}`);
    ok('E27 nothing is taken back from it (no new Adjustment)', !still.some((t) => t.type === 'Adjustment' && !t.frozen));
    ok('E27 lines not acted on go', still.every((t) => t.frozen || t.invoice || t.status === 'Paid'), still.filter((t) => !t.frozen).map((t) => `${t.id} ${t.status}`).join());
  }

  /* ---------- E28 / Q9: Not payable when the application ends, or isn't enrolled in time ---------- */
  {
    const x = soloOf(early);
    const closed = { ...est(x, { start: '2027-02-01' }), status: 'closed', end: { kind: 'withdrawn', reason: 'Chose another university', stage: A.STATUS.acceptrec.stage, at: Date.parse('2026-11-20') } };
    const r = run(apps1.map((a) => (a.id === x.id ? closed : a))).res;
    const ls = linesOf(r, x.id);
    ok('E28 a closed application keeps its lines, Not payable', ls.length > 0 && ls.every((t) => t.status === 'Not payable'), ls.map((t) => t.status).join());
    ok('E28 the line says why', ls.every((t) => /Application closed/.test(t.nopayWhy ?? '')), ls[0]?.nopayWhy);
    const deferred = { ...closed, status: 'deferred' };
    const rd = run(apps1.map((a) => (a.id === x.id ? deferred : a))).res;
    ok('E28 a deferred application is treated as closed', linesOf(rd, x.id).length > 0 && linesOf(rd, x.id).every((t) => t.status === 'Not payable' && /deferred/.test(t.nopayWhy ?? '')));
    ok('E28 a closed application raises no exception to fix', !r.exceptions.some((e) => e.app === x.id && e.type !== 'No terms'));
  }
  {
    const x = soloOf(early);
    const lapsed = est(x, { start: '2026-08-01', scholarship: 0 });
    const apps = apps1.map((a) => (a.id === x.id ? lapsed : a));
    const r = run(apps).res;
    ok('Q9 not enrolled 60 days after the course start: Not payable', linesOf(r, x.id).length > 0 && linesOf(r, x.id).every((t) => t.status === 'Not payable' && /Not enrolled 60 days/.test(t.nopayWhy ?? '')), linesOf(r, x.id).map((t) => `${t.status} ${t.nopayWhy}`).join(' | '));
    const was = store.commState().settings;
    store.setComm((s) => ({ ...s, settings: { ...s.settings, lapseDays: 200 } }));
    const r2 = run(apps).res;
    ok('Q9 the days come from Settings (200: still an estimate)', linesOf(r2, x.id).every((t) => t.status !== 'Not payable'));
    store.setComm((s) => ({ ...s, settings: was }));
  }

  {
    // Jovial, 3 Dec: no course start entered: the 60 days count from the end of the intake's month, not its 1st
    const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const today = store.ctxOf().today;
    const lapse = store.commState().settings.lapseDays ?? 60;
    const plus = (y, m, d) => new Date(Date.UTC(y, m, d + lapse)).toISOString().slice(0, 10);
    // a month whose 1st + 60 days has passed but whose last day + 60 hasn't; and one long enough ago for both to have passed
    let between = null, gone = null;
    for (let back = 0; back < 8; back++) {
      const d = new Date(Date.parse(today)); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - back);
      const y = d.getUTCFullYear(), m = d.getUTCMonth();
      const first = plus(y, m, 1), last = plus(y, m + 1, 0);
      if (!between && first < today && last >= today) between = `${MON[m]} ${y}`;
      if (!gone && last < today) gone = `${MON[m]} ${y}`;
    }
    const x = soloOf(early);
    const noStart = (intake) => ({ ...est(x, { scholarship: 0 }), intake });
    const r1 = run(apps1.map((a) => (a.id === x.id ? noStart(between) : a))).res;
    ok(`3 Dec: no course start, ${between} intake: still an estimate (counted from the end of the month)`, !!between && linesOf(r1, x.id).length > 0 && linesOf(r1, x.id).every((t) => t.status !== 'Not payable'), linesOf(r1, x.id).map((t) => `${t.status} ${t.nopayWhy ?? ''}`).join(' | '));
    const r2 = run(apps1.map((a) => (a.id === x.id ? noStart(gone) : a))).res;
    ok(`3 Dec: no course start, ${gone} intake: Not payable, and it says it counted from the end of the intake’s month`, linesOf(r2, x.id).length > 0 && linesOf(r2, x.id).every((t) => t.status === 'Not payable' && new RegExp(`Not enrolled ${lapse} days after the end of the ${gone} intake’s month`).test(t.nopayWhy ?? '')), linesOf(r2, x.id).map((t) => `${t.status} ${t.nopayWhy}`).join(' | '));
    ok('3 Dec: lapseFrom counts from the course start entered, else the last day of the intake month', store.lapseFrom({ fees: { start: '2026-02-16' }, intake: 'Feb 2026' }).day === '2026-02-16' && store.lapseFrom({ fees: {}, intake: 'Feb 2026' }).day === '2026-02-28' && store.lapseFrom({ intake: 'Dec 2026' }).day === '2026-12-31');
  }
  {
    // Jovial, 3 Dec: To review takes Ready to invoice lines, plus Expected lines due within Settings' days
    const L = await vite.ssrLoadModule('/src/finance/commission/lines.ts');
    const today = '2026-12-03';
    ok('3 Dec: To review takes Ready to invoice (and Ready to request) lines', L.reviewable({ side: 'uni', status: 'Ready to invoice', due: '2027-06-01' }, today, 30) && L.reviewable({ side: 'rp', status: 'Ready to request', due: '' }, today, 30));
    ok('3 Dec: …and Expected lines due within the days (late ones too), not later ones', L.reviewable({ side: 'uni', status: 'Expected', due: '2027-01-02' }, today, 30) && L.reviewable({ side: 'uni', status: 'Expected', due: '2026-11-01' }, today, 30) && !L.reviewable({ side: 'uni', status: 'Expected', due: '2027-01-03' }, today, 30) && !L.reviewable({ side: 'uni', status: 'Invoiced', due: '2026-12-10' }, today, 30));
    ok('3 Dec: the days come from Commission settings (seeded 30)', store.commState().settings.reviewDueDays === 30 && L.reviewText('uni', 30) === 'Ready to invoice lines, plus Expected lines due within 30 days');
  }

  /* ---------- E29: the dates follow the course start ---------- */
  {
    const x = soloOf(early);
    const r1 = run(apps1.map((a) => (a.id === x.id ? est(x, { start: '2027-02-01', scholarship: 0 }) : a))).res;
    const r2 = run(apps1.map((a) => (a.id === x.id ? est(x, { start: '2027-07-01', scholarship: 0 }) : a))).res;
    const t1 = linesOf(r1, x.id, 'uni')[0], t2 = linesOf(r2, x.id, 'uni')[0];
    ok('E29 a later course start moves the line’s dates', !!t1 && !!t2 && t2.trigger > t1.trigger && t2.due > t1.due, `${t1?.trigger} → ${t2?.trigger}`);
  }

  /* ---------- E32: a line added by hand at any stage ---------- */
  {
    const x = soloOf(early);
    ok('E32 an application before Confirmation letter received has no lines', linesOf(run().res, x.id).length === 0);
    store.addLines(x.id, [{ side: 'uni', type: 'Course commission', amount: 1500, date: '2026-11-01' }], 'The university paid on it anyway', 'Tester');
    const r = run().res;
    const m = linesOf(r, x.id);
    ok('E32 the line added by hand shows, and only that line', m.length === 1 && m[0].amount === 1500 && store.isHandEntered(m[0]), m.map((t) => `${t.type} ${t.amount}`).join());
    ok('E32 it can be invoiced like any other', m[0].status === 'Ready to invoice');
    const wd = { ...x, status: 'closed', end: { kind: 'withdrawn', reason: 'Left', stage: A.STATUS[x.status].stage, at: Date.parse('2026-10-01') } };
    store.addLines(wd.id, [{ side: 'uni', type: 'Course commission', amount: 200, date: '2026-11-02' }], 'Second payment from the university', 'Tester');
    const rw = run(apps1.map((a) => (a.id === x.id ? wd : a))).res;
    ok('E32 lines added by hand stand on a withdrawn application too', linesOf(rw, x.id).filter((t) => store.isHandEntered(t)).length === 2);
  }

  /* ---------- E33: an invoice before the earned date ---------- */
  {
    const { res } = run();
    const t = res.txs.find((x) => x.side === 'uni' && x.status === 'Expected' && x.amount > 0 && !x.invoice && !x.adjusts);
    const n = store.raiseInvoice(t.uni, [t.id], 'Tester', 'EARLY-1');
    const r = run().res;
    ok('E33 an Expected line can be invoiced before its earned date', r.byId.get(t.id)?.invoice === n && ['Invoiced', 'Overdue'].includes(r.byId.get(t.id)?.status), `${r.byId.get(t.id)?.status}`);
    const f = res.txs.find((x) => x.side === 'uni' && x.forecast && x.status === 'Expected' && !x.invoice);
    if (f) {
      store.raiseInvoice(f.uni, [f.id], 'Tester', 'EARLY-2');
      ok('E33 an estimate can be invoiced too', run().res.byId.get(f.id)?.invoice === 'EARLY-2');
    }
  }

  /* ---------- E38: an invoiced line edited in place until it's exported ---------- */
  {
    const { res } = run();
    const t = res.txs.find((x) => x.side === 'uni' && x.invoice && ['Invoiced', 'Overdue'].includes(x.status) && !x.adjusts && !x.credited && x.amount > 0 && !store.exportedTx(store.commState(), x.id));
    const to = Math.round(t.amount * 0.9 * 100) / 100;
    store.editInvoicedLine(t.id, to, 'Fee corrected by the university', String(t.amount), 'Tester');
    const r = run().res;
    const now = linesOf(r, t.app, 'uni').filter((x) => x.id === t.id || x.adjusts === t.id);
    ok('E38 the invoiced line changes in place, no Adjustment', now.length === 1 && Math.abs(now[0].amount - to) < 0.01 && now[0].invoice === t.invoice, now.map((x) => `${x.id} ${x.amount}`).join());
    store.recordExport('2026-12', [t.id], [], 'Tester');
    ok('E38 once exported, the line counts as exported (credit note from then on)', store.exportedTx(store.commState(), t.id));
  }

  /* ---------- A11 and E41: another terms version, and the formula in the working ---------- */
  {
    // a university whose terms changed: a new version from 1 Jan 2026, the earlier one at a different rate
    const t0 = store.commState().terms[0];
    const lvl = Object.keys(t0.rates)[0];
    store.saveTerms({ ...t0, rates: { ...t0.rates, [lvl]: (t0.rates[lvl] ?? 10) + 5 } }, 'Tester', '2026-01-01');
    const tr = store.commState().terms.find((x) => x.uni === t0.uni);
    const { res } = run();
    const t = tr && res.txs.find((x) => x.side === 'uni' && x.uni === tr.uni && x.type === 'Course commission' && !x.frozen && !x.invoice);
    const noF = res.txs.filter((x) => x.side === 'uni' && x.type === 'Course commission' && !x.frozen && !store.isHandEntered(x) && !(x.trace ?? []).some((s) => s.h === 'Formula' && /Terms/.test(s.t)));
    ok('E41 a course line’s working states its formula and terms version', !noF.length, noF.slice(0, 3).map((x) => `${x.id} ${x.key} ${(x.trace ?? []).map((s) => s.h).join('/')}`).join(' | '));
    if (t) {
      const v = [...tr.earlier].sort((a, b) => a.until.localeCompare(b.until))[0];
      store.pickTermsVersion(t.app, tr.uni, v.until, 'Applied before the new contract', 'Tester');
      const r = run().res;
      const now = r.byId.get(t.id);
      ok('A11 the application is worked out on the version Finance chose, and says so', (now?.trace ?? []).some((s) => s.h === 'Terms' && /chosen by Tester/.test(s.t) && /version 1 of \d/i.test(s.t)), now?.trace?.find((s) => s.h === 'Terms')?.t);
    } else ok('A11 a university with an earlier terms version to test', false, 'none in the seed');
  }

  /* ---------- QA round 3: payments including GST (B4), a line credited to nothing (B5), Change status (S19) ---------- */
  {
    const L = await vite.ssrLoadModule('/src/finance/commission/lines.ts');
    const M = await vite.ssrLoadModule('/src/finance/commission/model.ts');
    // the seeded invoices went out in the monthly Exports for Xero, so they change only by Change amount or Credit note
    const s0 = store.commState();
    ok('QA r3: every seeded invoice line is exported', s0.invoices.every((i) => i.txs.every((x) => store.exportedTx(s0, x))) && (s0.exports ?? []).length > 0);
    // AUD lines with GST, invoiced and nothing in yet: raise invoices on ready ones if the seed hasn't enough
    const gstLines = () => { const r = run().res; return r.txs.filter((x) => x.side === 'uni' && x.currency === 'AUD' && x.gst > 0 && x.invoice && ['Invoiced', 'Overdue'].includes(x.status) && !x.received && !x.adjusts && !x.reverses && !x.credited && x.amount > 100 && !r.txs.some((y) => y.adjusts === x.id)); };
    let pool = gstLines();
    if (pool.length < 4) {
      run().res.txs.filter((x) => x.side === 'uni' && x.currency === 'AUD' && x.gst > 0 && x.status === 'Ready to invoice' && !x.invoice && !x.adjusts && x.amount > 100).slice(0, 4).forEach((x, i) => store.raiseInvoice(x.uni, [x.id], 'Tester', `GSTT-${i + 1}`));
      pool = gstLines();
    }
    ok('QA r3: four AUD lines with GST to test on', pool.length >= 4, String(pool.length));
    const [g1, g2, g3, g4] = pool;
    const { extra } = run();
    if (g1) {
      const total = M.roundMoney(g1.amount + g1.gst, 'AUD');
      ok('B4 what’s owed includes GST: the line’s total', Math.abs(g1.owedGross - total) < 0.005 && Math.abs(g1.owed - g1.amount) < 0.005, `${g1.owed} / ${g1.owedGross} of ${g1.amount} + ${g1.gst}`);
      ok('B4 the full payment including GST is the line, before GST', Math.abs(L.netOf(g1, total) - g1.amount) < 0.005, String(L.netOf(g1, total)));
      store.recordPayment(g1.uni, [g1.id], total, 'AUD', '2026-12-01', 'Tester', { [g1.id]: L.netOf(g1, total) }, {}, undefined, { [g1.id]: total });
      const p1 = run().res.byId.get(g1.id);
      ok('B4 a payment of the total including GST makes the line Paid', p1?.status === 'Paid' && Math.abs(p1.receivedGross - total) < 0.005 && p1.owedGross === 0, `${p1?.status} ${p1?.receivedGross} ${p1?.owedGross}`);
    }
    if (g2) {
      const total = M.roundMoney(g2.amount + g2.gst, 'AUD');
      const half = M.roundMoney(total / 2, 'AUD');
      store.recordPayment(g2.uni, [g2.id], half, 'AUD', '2026-12-01', 'Tester', { [g2.id]: L.netOf(g2, half) }, { [g2.id]: 'Instalment' }, undefined, { [g2.id]: half });
      const p2 = run().res.byId.get(g2.id);
      ok('B4 half the total including GST: still Invoiced or Overdue (no Part paid, Q31), the rest owed including GST', ['Invoiced', 'Overdue'].includes(p2?.status) && Math.abs(p2.owedGross - (total - half)) < 0.02 && Math.abs(p2.received - g2.amount / 2) < 0.02, `${p2?.status} owed ${p2?.owedGross} of ${total}, received ${p2?.received}`);
      // and the rest, as owed, settles it
      const rest = p2.owedGross;
      store.recordPayment(g2.uni, [g2.id], rest, 'AUD', '2026-12-02', 'Tester', { [g2.id]: L.netOf(p2, rest) }, {}, undefined, { [g2.id]: rest });
      const p2b = run().res.byId.get(g2.id);
      ok('B4 the rest including GST makes it Paid', p2b?.status === 'Paid' && p2b.owedGross === 0, `${p2b?.status} ${p2b?.owedGross}`);
    }
    if (g3) {
      // B5: exported, then credited down to nothing
      store.recordExport('2026-12', [g3.id], [], 'Tester');
      const out = store.changeAmounts([{ tx: g3.id, invoice: g3.invoice, uni: g3.uni, amount: 0 }], 'Student withdrew before census', 'Tester', undefined, extra, 'Credit note');
      const r = run().res;
      const o = r.byId.get(g3.id);
      const cn = r.txs.filter((x) => x.adjusts === g3.id);
      ok('B5 (R491) a line credited to nothing is settled, Paid, not Invoiced', o?.status === 'Paid' && o.creditSettled && o.owed === 0 && o.owedGross === 0 && /Settled by credit note CN-/.test(o.nopayWhy ?? ''), `${o?.status} ${o?.owed} ${o?.nopayWhy}`);
      ok('B5 (R491) its credit-note line is settled with it', cn.length === 1 && cn[0].status === 'Paid' && cn[0].creditSettled && cn[0].invoice === out.credits[0], cn.map((x) => `${x.status} ${x.invoice}`).join());
      const inv = r.txs.filter((x) => x.side === 'uni' && M.ACTION_FROM.record.filter((st) => !M.CHASE.includes(st)).includes(x.status));
      ok('B5 neither is in Invoiced, not paid yet any more', !inv.some((x) => x.id === g3.id || x.adjusts === g3.id));
      const rpOf = r.txs.filter((x) => x.side === 'rp' && (x.matches === g3.id || cn.some((c) => c.id === x.matches)));
      ok('B5 the RP’s share of it isn’t owed either', rpOf.length > 0 && rpOf.every((x) => x.status === 'Not payable'), rpOf.map((x) => `${x.id} ${x.status}`).join());
      ok('B5 the credit is its own line, not a change by hand', store.commState().overrides.filter((x) => x.tx === g3.id).every((x) => x.via === 'Credit note'));
    }
    if (g4) {
      // B4 with B5: credited part of the way, then paid what's left including GST
      store.recordExport('2026-12', [g4.id], [], 'Tester');
      const down = M.roundMoney(g4.amount * 0.6, 'AUD');
      store.changeAmounts([{ tx: g4.id, invoice: g4.invoice, uni: g4.uni, amount: down }], 'Lower fee', 'Tester', undefined, extra, 'Credit note');
      const o = run().res.byId.get(g4.id);
      const want = M.roundMoney(down * (1 + g4.gst / g4.amount), 'AUD');
      ok('B5 a part credit: what’s owed is the line less the credit, including GST', ['Invoiced', 'Overdue'].includes(o?.status) && Math.abs(o.owed - down) < 0.01 && Math.abs(o.owedGross - want) < 0.02, `${o?.status} ${o?.owed} ${o?.owedGross} want ${down} / ${want}`);
      store.recordPayment(g4.uni, [g4.id], o.owedGross, 'AUD', '2026-12-02', 'Tester', { [g4.id]: L.netOf(o, o.owedGross) }, {}, undefined, { [g4.id]: o.owedGross });
      const r = run().res;
      if (process.env.DBG) console.log(r.txs.filter((x) => x.adjusts === g4.id).map((x) => [x.id, x.amount, x.invoice, x.status, x.what]));
      ok('B5 paying what’s left makes the line and its credit note Paid', r.byId.get(g4.id)?.status === 'Paid' && r.txs.filter((x) => x.adjusts === g4.id).every((x) => x.status === 'Paid'), `${r.byId.get(g4.id)?.status} ${r.txs.filter((x) => x.adjusts === g4.id).map((x) => x.status)}`);
    }
    // S19: Change status never sets a status a record has to stand behind
    const st = run().res.txs.find((x) => x.side === 'uni' && x.status === 'Ready to invoice' && !x.invoice);
    ok('S19 Change status offers no Invoiced, Overdue or Paid', !M.handStatuses('uni').some((x) => ['Invoiced', 'Overdue', 'Paid', 'Part paid', 'Credited'].includes(x)) && !M.handStatuses('rp').some((x) => ['Paid', 'Approved', 'Invoice requested'].includes(x)), M.handStatuses('uni').join());
    if (st) {
      ok('S19 setting Paid by hand is refused', store.setLineStatus(st.id, 'Paid', st.status, 'Test', 'Tester') === false && run().res.byId.get(st.id)?.status !== 'Paid');
    }
  }

  /* ---------- E39: credit notes end to end ---------- */
  {
    // invoice the lines ready to invoice first, so there are enough invoiced lines to work on
    const ready = run().res.txs.filter((x) => x.side === 'uni' && x.status === 'Ready to invoice' && x.amount > 100 && !x.adjusts && !x.invoice);
    ready.forEach((x, i) => store.raiseInvoice(x.uni, [x.id], 'Tester', `CNT-${i + 1}`));
    const fresh = () => run().res.txs.filter((x) => x.side === 'uni' && x.invoice && ['Invoiced', 'Overdue'].includes(x.status) && !x.adjusts && !x.credited && x.amount > 100 && !x.override);
    const { extra } = run();
    // a credit note on its own: the whole line, no new invoice
    const [a] = fresh();
    const outA = store.changeAmounts([{ tx: a.id, invoice: a.invoice, uni: a.uni, amount: 0 }], 'Student withdrew, no commission', 'Tester', undefined, extra);
    let r = run().res;
    const cnA = r.txs.filter((x) => x.adjusts === a.id);
    ok('E39 credit note on its own: the whole line is credited on CN-{invoice}', outA.credits[0]?.startsWith(`CN-${a.invoice}`) && cnA.length === 1 && Math.abs(cnA[0].amount + a.amount) < 0.01 && cnA[0].invoice === outA.credits[0], `${outA.credits} ${cnA.map((x) => `${x.amount} ${x.invoice}`)}`);
    ok('E39 no new invoice is raised for it', !outA.invoice);
    ok('E39 a credit note has no due date', cnA.every((x) => !x.due || x.due === ''), cnA.map((x) => x.due).join());
    // change amount down: only the difference
    const b = fresh().find((x) => x.id !== a.id);
    const outB = store.changeAmounts([{ tx: b.id, invoice: b.invoice, uni: b.uni, amount: b.amount - 100 }], 'Lower fee', 'Tester', undefined, extra);
    r = run().res;
    const dB = r.txs.filter((x) => x.adjusts === b.id);
    ok('E39 change amount down: a credit for the difference only', dB.length === 1 && Math.abs(dB[0].amount + 100) < 0.01 && dB[0].invoice === outB.credits[0] && r.byId.get(b.id).amount === b.amount, dB.map((x) => x.amount).join());
    // change amount up: a new invoice for the difference
    const c = fresh().find((x) => ![a.id, b.id].includes(x.id));
    const outC = store.changeAmounts([{ tx: c.id, invoice: c.invoice, uni: c.uni, amount: c.amount + 50 }], 'Higher fee', 'Tester', 'UP-1', extra);
    r = run().res;
    ok('E39 change amount up: the difference on its own invoice', outC.invoice === 'UP-1' && r.txs.some((x) => x.adjusts === c.id && Math.abs(x.amount - 50) < 0.01 && x.invoice === 'UP-1'));
    // paid less, nothing more coming: full credit and a new invoice for what came in, Paid
    const d = fresh().find((x) => ![a.id, b.id, c.id].includes(x.id));
    if (d) {
      const got = Math.round(d.amount * 50) / 100;
      const outD = store.shortPayment([{ tx: d.id, invoice: d.invoice, uni: d.uni, paid: got }], 'SP-L1', 'Lower fee', '2026-12-01', 'Tester', d.currency, undefined, extra);
      r = run().res;
      // R281 (Jovial, 3 Dec): not in an Export for Xero yet, it's edited down and Paid; once exported, credit and re-invoice
      if (outD.edited.includes(d.id)) ok('R281 paid less, not exported yet: the line is edited down to what came in, Paid, no credit note', !r.byId.get(d.id)?.credited && Math.abs(r.byId.get(d.id).amount - got) < 0.01 && r.byId.get(d.id).status === 'Paid' && !outD.credits.length);
      else ok('E39 paid less: full credit note and a new invoice for what came in, Paid', !!r.byId.get(d.id)?.credited && outD.credits[0]?.startsWith(`CN-${d.invoice}`) && r.txs.some((x) => x.invoice === 'SP-L1' && Math.abs(x.amount - got) < 0.01 && x.status === 'Paid'));
    } else ok('E39 paid less: a line to test', false, 'none left');
    // an old write-off of the rest of a line paid in part still counts as Paid (Q31: no new write-offs, no Part paid)
    const e = fresh().find((x) => ![a.id, b.id, c.id, d?.id].includes(x.id));
    if (e) {
      const part = Math.round(e.amount * 40) / 100;
      store.recordPayment(e.uni, [e.id], part, e.currency, '2026-12-01', 'Tester', { [e.id]: part }, {});
      r = run().res;
      const pp = r.byId.get(e.id);
      store.writeOff(e.id, Math.round((e.amount - part) * 100) / 100, e.currency, 'Won’t be collected', 'Tester');
      r = run().res;
      ok('E39 write off the rest of a line paid in part (old data): it counts as Paid', ['Invoiced', 'Overdue'].includes(pp?.status) && r.byId.get(e.id)?.status === 'Paid', `${pp?.status} → ${r.byId.get(e.id)?.status}`);
    } else ok('E39 write off: a line to test', false, 'none left');
  }
  // QA r3b: one meaning per line, from its real state
  {
    const L = await vite.ssrLoadModule('/src/finance/commission/lines.ts');
    const r = run().res;
    // N3: every line for a study period says its year and its period in that year, kept lines too
    const noTerm = r.txs.filter((t) => t.period != null && !(t.year && t.term));
    ok('N3 every study-period line knows its year and its period in the year ("Year 1, S2")', noTerm.length === 0, noTerm.map((t) => t.id).join());
    const two = r.txs.filter((t) => t.side === 'uni' && t.type === 'Course commission' && t.period != null);
    ok('N3 two periods of one application read differently', two.every((t) => two.filter((x) => x.app === t.app && L.kindOf(x) === L.kindOf(t)).length === 1), two.map(L.kindOf).slice(0, 4).join(' | '));
    // N4: a held line not on an invoice is Not ready yet; on an invoice, Invoiced
    ok('N4 a held university line not invoiced is Not ready yet', L.quickOfTx({ side: 'uni', status: 'Held' }) === 'estimate' && L.quickOfTx({ side: 'uni', status: 'Held', invoice: 'INV-1' }) === 'invoiced');
    ok('N4 an RP line on hold before its invoice is asked for is Not ready yet', L.quickOfTx({ side: 'rp', status: 'On hold' }) === 'estimate' && L.quickOfTx({ side: 'rp', status: 'On hold', requested: '2026-11-01' }) === 'invoiced');
    const inv = L.filterLines(r.txs, { ...L.blankView('uni'), tab: 'invoiced' });
    ok('N4 the Invoiced quick filter has only lines on an invoice', inv.every((t) => !!t.invoice), inv.filter((t) => !t.invoice).map((t) => `${t.id} ${t.status}`).join());
    // S3: To review leaves out settled lines
    ok('S3 settled lines (Paid, Not payable) are settled; Ready to invoice isn’t', ['Paid', 'Not payable'].every((st) => L.isSettled({ side: 'uni', status: st })) && !L.isSettled({ side: 'uni', status: 'Ready to invoice' }));
    ok('S3 the To review hint names the settling statuses from the groups', /Paid/.test(L.settledText('uni')) && /Not payable/.test(L.settledText('uni')) && !/Credited|Part paid/.test(L.settledText('uni')));
    // N11: a credit-note line is a Credit note everywhere
    ok('N11 a line on a credit note, or reversing one, is named Credit note', L.typeOf({ type: 'Adjustment', onCreditNote: true }) === 'Credit note' && L.typeOf({ type: 'Course commission', reverses: 'T1' }) === 'Credit note' && L.typeOf({ type: 'Adjustment' }) === 'Adjustment');
    const cn = r.txs.filter((t) => t.onCreditNote);
    ok('N11 the CSV and the Type filter use that name', cn.every((t) => L.csvRows([t])[1][2] === 'Credit note' && L.filterLines(r.txs, { ...L.blankView(t.side), types: ['Credit note'] }).includes(t)), `${cn.length} credit-note lines`);
  }
} catch (err) {
  fail++;
  console.log('FAIL threw', err?.stack ?? err);
} finally {
  await vite.close();
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
