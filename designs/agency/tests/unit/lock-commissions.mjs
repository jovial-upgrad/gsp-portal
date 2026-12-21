// Jovial's 10 Nov answers (All pending questions), Commissions: effective-from terms by intake start (Q41), RP counts
// of payable students and the band tile (Q43), payment line by line with Part paid and write-off (Q44), reminders
// (Q47), the RP statuses (Q50), sent back and approved notifications (Q54), rounding (Q62), no tax ID (Q64), an RP
// taken off a notice keeps it for earlier enrolments (Q65), bonuses in the university's currency (Q67).
//   cd designs/agency && node tests/unit/lock-commissions.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const model = await vite.ssrLoadModule('/src/finance/commission/model.ts');
  const seed = await vite.ssrLoadModule('/src/finance/commission/seed.ts');
  const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
  const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
  const TODAY = '2026-11-09';
  const ctx = store.ctxOf(TODAY);
  const extra = store.enrolmentsOf(appsMod.sampleApplications(), studentsMod.sampleStudents(''));
  const start = () => engine.settleAll(seed.sampleComm(), ctx, extra);
  const run = (s) => engine.compute(engine.settleAll(s, ctx, extra), ctx, extra);
  const s0 = start();
  const r0 = run(s0);

  // Q62: half up to the currency's smallest unit
  ok('Q62 rounds half up to cents', model.roundMoney(1.005, 'AUD') === 1.01 && model.roundMoney(2.345, 'GBP') === 2.35);
  ok('Q62 a credit rounds like the amount it takes back', model.roundMoney(-1.005, 'AUD') === -1.01);
  ok('Q62 a currency with no minor unit rounds to whole', model.roundMoney(2.5, 'JPY') === 3);
  ok('Q62 every line is rounded to its currency', r0.txs.every((t) => t.amount === model.roundMoney(t.amount, t.currency)));
  ok('Q62 rounding makes no 0.01 Adjustment lines', !r0.txs.some((t) => t.type === 'Adjustment' && Math.abs(t.amount) < 0.02), r0.txs.filter((t) => t.type === 'Adjustment').map((t) => `${t.id} ${t.amount}`).join());

  // Q50: only the agreed RP statuses
  const rpStatuses = new Set(r0.txs.filter((t) => t.side === 'rp').map((t) => t.status));
  ok('Q50 RP lines use only the agreed statuses', [...rpStatuses].every((x) => model.RP_STATUSES.includes(x)), [...rpStatuses].join());
  ok('Q50 the agreed list (with D24’s Overdue to pay, R106’s To recover and Recovered, R112’s Ready to request and Invoice requested)', model.RP_STATUSES.join() === 'Expected,Waiting for university,Ready to request,Invoice pending,Invoice in review,Approved,Overdue to pay,On hold,Re-upload invoice,To recover,Paid,Recovered,Not payable');
  const waitingOk = r0.txs.filter((t) => t.side === 'rp' && t.status === 'Waiting for university').every((t) => {
    const u = r0.byId.get(t.matches) ?? r0.byApp.get(t.app).uniItem.txs[0];
    return u && !['Expected', 'Paid', 'Part paid'].includes(u.status);
  });
  ok('Q50 Waiting for university: GSP’s line is due, not paid', waitingOk);

  // Q44, as Jovial, 8 Dec (Q31): no Part paid. A line paid short stays Invoiced (or Overdue) for the rest, its RP line waits;
  // once paid in full its RP line is ready for its share. An old write-off of the rest still settles it as Paid.
  const u = r0.txs.find((t) => t.side === 'uni' && t.status === 'Ready to invoice' && t.type === 'Course commission' && r0.txs.some((x) => x.matches === t.id));
  const rpLine0 = r0.txs.find((x) => x.matches === u.id && x.key.endsWith(`m:${u.key.split('|')[2]}`));
  const half = model.roundMoney(u.amount / 2, u.currency);
  const inv1 = [...s0.invoices, { number: 'T-1', uni: u.uni, date: '2026-11-01', txs: [u.id], by: 'Test', at: 1 }];
  const sPart = { ...s0, invoices: inv1, receipts: [...s0.receipts, { id: 'rc-t', uni: u.uni, txs: [u.id], amount: half, paid: { [u.id]: half }, short: { [u.id]: 'Bank charges' }, date: '2026-11-05', by: 'Test', at: 2 }] };
  const uPart = run(sPart).byId.get(u.id);
  ok('Q31 a line paid short is never Part paid: it stays Invoiced or Overdue for the rest', ['Invoiced', 'Overdue'].includes(uPart.status) && uPart.received === half, `${uPart.status} ${uPart.received}`);
  ok('Q31 no status list has Part paid or Credited', ![...model.UNI_STATUSES, ...model.RP_STATUSES].some((x) => ['Part paid', 'Credited'].includes(x)));
  const rWo = run({ ...sPart, writeOffs: [{ id: 'wo', tx: u.id, amount: u.amount - half, reason: 'Bank charges', by: 'Test', at: 3 }] });
  ok('Q44 an old write-off of the rest still makes it Paid', rWo.byId.get(u.id).status === 'Paid');
  let s1 = { ...s0, invoices: inv1, receipts: [...s0.receipts, { id: 'rc-t', uni: u.uni, txs: [u.id], amount: u.amount, paid: { [u.id]: u.amount }, short: {}, date: '2026-11-05', by: 'Test', at: 2 }] };
  let r1 = run(s1);
  ok('Q44 paid in full: Paid', r1.byId.get(u.id).status === 'Paid');
  const rp1 = r1.byId.get(rpLine0.id);
  ok('Q44 its RP line is then ready to request', rp1.status === 'Ready to request', rp1.status);
  ok('Q44 the reasons are a seeded setting', s0.settings.partReasons.length >= 5 && s0.settings.partReasons.includes('Part payment'));

  // What the RP sees (Jovial, 11 Nov; R112, 13 Nov): before its invoice is asked for, only its first payment (study period
  // 1's course commission) as an estimate; every line once Finance asks for it; a kind it isn't shown, never
  {
    const rpl = r0.txs.filter((t) => t.side === 'rp');
    // Jovial, 17 Dec (V17): recoveries are shown from the day they're made (journey 9.2), so they aren't counted here
    const notAsked = rpl.filter((t) => t.type !== 'Recovery' && !t.requested && !['Invoice in review', 'Approved', 'Overdue to pay', 'Paid', 'Recovered', 'Re-upload invoice'].includes(t.status));
    const shownEarly = notAsked.filter((t) => t.rpSees);
    // Jovial, 18 Dec: a % of tuition notice's line (tp:) replaces the agreement's, so it shows in year 1 as the commission does
    const tpLine = (t) => (t.key ?? '').split('|')[2]?.startsWith('tp:');
    // Jovial, 2 Dec (Q13): the first year's course commission (every study period of year 1), not only study period 1
    ok('R112 before a request the RP sees only its first year’s course commission, as an estimate', shownEarly.length > 0 && shownEarly.every((t) => (['Course commission', 'Promotion', 'Adjustment'].includes(t.type) || tpLine(t)) && (t.year ?? 1) === 1 && model.RP_ESTIMATE.includes(t.status)), shownEarly.filter((t) => (t.year ?? 1) !== 1).map((t) => t.id).join(','));
    ok('R112 before a request: both of year 1’s study periods can show', shownEarly.some((t) => (t.period ?? 1) > 1) || !rpl.some((t) => (t.year ?? 1) === 1 && (t.period ?? 1) > 1));
    ok('R112 a bonus or a later year not asked for is hidden', notAsked.filter((t) => (t.type === 'Bonus' && !tpLine(t)) || (t.year ?? 1) > 1).every((t) => t.rpSees === false));
    ok('R112 Ready to request is hidden from the RP but its first year’s estimates', notAsked.filter((t) => t.status === 'Ready to request').every((t) => !t.rpSees || (t.type === 'Course commission' && (t.year ?? 1) === 1)));
    ok('Jovial, 18 Dec (Q3): the RP reads Expected and Ready to request as Expected, Invoice requested as Invoice requested', model.rpLabel('Expected') === 'Expected' && model.rpLabel('Ready to request') === 'Expected' && model.rpLabel('Invoice pending') === 'Invoice pending' && model.rpLabel('Paid') === 'Paid');
    ok('R112 nothing asks for an invoice by itself', !s0.requests.some((r) => r.by === 'System'));
    // Finance asks: the line becomes Invoice requested and the RP sees it
    const ready = rpl.find((t) => t.status === 'Ready to request' && t.rpKind !== false && (t.type !== 'Course commission' || (t.period ?? 1) > 1));
    if (ready) {
      const sq = { ...s0, requests: [...s0.requests, { id: 'rq-v', rp: ready.rp, txs: [ready.id], date: TODAY, by: 'Fin', at: 4 }] };
      const rq = run(sq).byId.get(ready.id);
      ok('R112 once asked for: Invoice requested, and the RP sees it', rq.status === 'Invoice pending' && rq.rpSees === true, `${rq.status} ${rq.rpSees}`);
    }
    const rec = s0.records.find((r) => rpl.some((t) => t.rp === r.rp && t.type === 'Course commission'));
    const sv = { ...s0, records: s0.records.map((r) => (r === rec ? { ...r, view: { kinds: ['Additional commission'], periods: 'First study period only' } } : r)) };
    const rv = run(sv);
    ok('View: an RP’s own record can hide its course commission', rv.txs.filter((t) => t.side === 'rp' && t.rp === rec.rp && t.type === 'Course commission').every((t) => t.rpSees === false && t.rpKind === false));
    const sn = { ...s0, records: s0.records.map((r) => (r === rec ? { ...r, view: { kinds: [...model.RP_VIEW_KINDS], periods: 'Nothing' } } : r)) };
    ok('R112 an RP set to Nothing sees no estimate', run(sn).txs.filter((t) => t.side === 'rp' && t.rp === rec.rp && !t.requested && model.RP_ESTIMATE.includes(t.status)).every((t) => t.rpSees === false));
    // a kind of line the RP isn't shown: a request for one sends the RP nothing
    const cc = rv.txs.find((t) => t.side === 'rp' && t.rp === rec.rp && t.type === 'Course commission' && !t.requested);
    if (cc) {
      const sh = { ...sv, requests: [...sv.requests, { id: 'rq-h', rp: cc.rp, txs: [cc.id], date: '2026-11-01', by: 'Test', at: 4 }] };
      const nh = engine.commNotes(sh, run(sh), (x) => x, TODAY);
      ok('View: asking for a hidden kind of line sends the RP nothing (no N16, no reminder)', !nh.some((n) => n.id === 'n16-rq-h' || n.id.startsWith('n21-rq-h')));
    }
    ok('View: the default is a setting', Array.isArray(s0.settings.rpView.kinds) && model.RP_VIEW_PERIODS.includes(s0.settings.rpView.periods));
  }

  // R104 (Q101): what a course earns, from the university's terms and the RP's own terms, as the engine prices it
  {
    const est = await vite.ssrLoadModule('/src/finance/commission/estimate.ts');
    const courses = await vite.ssrLoadModule('/src/data/courses.ts');
    const rp0 = s0.records[0].rp;
    const withTerms = courses.COURSES.find((c) => s0.terms.some((t) => t.uni === c.uni.id && t.rates[c.level] != null && !(t.rateRows ?? []).length));
    const T = s0.terms.find((t) => t.uni === withTerms.uni.id);
    const g = est.estimateFor(s0, withTerms, null, TODAY);
    const fee = T.feeBasis === 'Tuition before scholarship' ? withTerms.tuition : withTerms.tuition - (withTerms.scholarship ?? 0);
    ok('R104 GSP’s view: the university’s rate on the fee', !!g && Math.abs(g.amount - Math.round((fee * T.rates[withTerms.level]) / 100 / 10) * 10) <= 10, g && `${g.amount}`);
    const r = est.estimateFor(s0, withTerms, rp0, TODAY);
    ok('R104 the RP’s view: its share of GSP’s amount, and the % of the fee', !!r && r.share > 0 && Math.abs(r.amount - Math.round((g.amount * r.share) / 100 / 10) * 10) <= 20 && r.pctOfFee > 0, r && `${r.amount} ${r.share}% ${r.pctOfFee}%`);
    const noTerms = courses.COURSES.find((c) => !s0.terms.some((t) => t.uni === c.uni.id));
    ok('R104 no university terms: no estimate', !noTerms || est.estimateFor(s0, noTerms, rp0, TODAY) === null);
    // R523 (Jovial, 8 Dec): RP base % × GSP level rate × first-year fee; rate rows, promotions, notices and bands reached aside
    {
      const rr = s0.terms.map((t) => ({ ...t, versions: t.versions ? t.versions.map((v) => ({ ...v, body: { ...v.body, rateRows: [{ level: withTerms.level, pct: 99 }] } })) : t.versions, rateRows: [{ level: withTerms.level, pct: 99 }] }));
      const g2 = est.estimateFor({ ...s0, terms: rr }, withTerms, null, TODAY);
      ok('R523 GSP’s side is the level rate: a rate row doesn’t change it', !!g2 && g2.amount === g.amount, g2 && `${g2.amount} vs ${g.amount}`);
      const rec = s0.records.find((x) => x.rp === rp0);
      ok('R523 the RP’s base %: own flat, else agreement flat, else its first band; no next band', !!r && !('next' in r) && (rec.ownFlat == null || r.share === rec.ownFlat));
    }
    const hid = { ...s0, records: s0.records.map((x) => (x.rp === rp0 ? { ...x, view: { kinds: ['Bonus'], periods: 'First study period only' } } : x)) };
    ok('R104 an RP not shown course commission gets no estimate', est.estimateFor(hid, withTerms, rp0, TODAY) === null);
  }

  // R105: claim windows. Lines stay as they are; Finance sees the ones past their window, still unclaimed
  {
    const ready = r0.txs.filter((t) => t.side === 'rp' && ['Ready to request', 'Invoice pending'].includes(t.status));
    ok('R105 a fresh RP line inside 12 months isn’t flagged', ready.every((t) => !t.claimLapsed), ready.filter((t) => t.claimLapsed).map((t) => t.id).join(' '));
    // Jovial, 17 Dec: only a line not requested yet has a claim window; a requested one stays payable
    ok('R105 its claim window ends 12 months after its study period ends', ready.length > 0 && ready.every((t) => (t.status === 'Ready to request' && !t.requested ? !!t.claimEnds : !t.claimEnds)));
    const s1m = { ...s0, settings: { ...s0.settings, rpClaimMonths: 1 } };
    const r1m = run(s1m);
    const lapsedRp = r1m.txs.filter((t) => t.side === 'rp' && t.claimLapsed);
    ok('R105 with a 1-month window, older unclaimed RP lines are flagged', lapsedRp.length > 0 && lapsedRp.every((t) => ['Ready to request', 'Invoice pending', 'Re-upload invoice'].includes(r0.byId.get(t.id)?.status)));
    // Jovial, 14 Dec: a lapsed line is Not payable ("Claim window ended") until Finance reopens it; its amount stays
    ok('R105 a lapsed line is Not payable, claim window ended, its amount kept', lapsedRp.every((t) => t.status === 'Not payable' && t.nopayWhy?.startsWith('Claim window ended') && r0.byId.get(t.id)?.amount === t.amount), lapsedRp.map((t) => `${t.id} ${t.status}`).slice(0, 3).join('; '));
    const back = { ...s1m, claimReopened: [{ tx: lapsedRp[0].id, by: 'Tester', at: 1 }] };
    const rb = run(back).byId.get(lapsedRp[0].id);
    ok('R105 Finance reopens it: back to its status, marked reopened', rb.status === r0.byId.get(rb.id)?.status && rb.claimReopened?.by === 'Tester', `${rb.status}`);
    ok('R105 the RP hears nothing about it', !engine.commNotes(s1m, r1m, (x) => x, TODAY).some((n) => n.to === 'rp' && /claim/i.test(n.title + n.text)));
    const u = r0.txs.filter((t) => t.side === 'uni' && t.status === 'Ready to invoice').sort((a, b) => a.trigger.localeCompare(b.trigger))[0];
    const sU = { ...s0, terms: s0.terms.map((t) => (t.uni === u.uni ? { ...t, claimMonths: 1 } : t)) };
    const lapsedU = run(sU).txs.filter((t) => t.side === 'uni' && t.uni === u.uni && t.claimLapsed);
    ok('R105 a university’s own window flags GSP’s uninvoiced lines', lapsedU.length > 0 && lapsedU.every((t) => !t.invoice));
    // Jovial, 3 Dec: one sample university (Windsor) has a window; every other has none
    const windowed = new Set(s0.terms.filter((t) => t.claimMonths).map((t) => t.uni));
    ok('R105 no university window, no flag', r0.txs.filter((t) => t.side === 'uni' && !windowed.has(t.uni)).every((t) => !t.claimLapsed && !t.claimEnds) && [...windowed].join() === 'windsor', [...windowed].join());
  }

  // R106: clawbacks. The RP gives back its share of what the university took back, set against its next payment
  {
    const paidU = r0.txs.find((t) => t.side === 'uni' && t.status === 'Paid' && t.type === 'Course commission' && r0.txs.some((x) => x.side === 'rp' && x.matches === t.id && x.amount > 0));
    const rpL = r0.txs.find((x) => x.side === 'rp' && x.matches === paidU.id && x.type === 'Course commission');
    const half = model.roundMoney(paidU.amount / 2, paidU.currency);
    const sC = { ...s0, clawbacks: [{ id: 'cb-t', tx: paidU.id, amount: half, reason: 'Withdrew in semester 1', date: '2026-11-05', by: 'Test', at: 9 }] };
    const rC = run(sC);
    const cl = rC.txs.find((t) => t.side === 'uni' && t.type === 'Clawback' && t.claws === paidU.id);
    ok('R106 the clawback is its own negative University → GSP line', !!cl && Math.abs(cl.amount + half) < 0.01 && cl.status === 'Paid', cl && `${cl.amount} ${cl.status}`);
    const rec = rC.txs.find((t) => t.side === 'rp' && t.type === 'Recovery' && t.matches === cl.id);
    const share = rpL.amount / paidU.amount;
    ok('R106 the RP gives back its share of what was taken back', !!rec && Math.abs(rec.amount + half * share) <= 0.02, rec && `${rec.amount} vs ${-half * share}`);
    ok('R106 the recovery waits for the RP’s next payment: To recover', rec.status === 'To recover');
    // Jovial, 17 Dec (V17, journey 9.2; replaces R112 for recoveries): the RP sees its recovery To recover at once, with the reason (N26)
    ok('V17 the RP sees its recovery To recover, with the reason, before any request', rec.rpSees === true && rec.rpWhat.includes('Withdrew in semester 1'));
    const sR = { ...sC, requests: [...sC.requests, { id: 'rq-r', rp: rec.rp, txs: [rec.id], date: TODAY, by: 'Fin', at: 9.5 }] };
    const rR = run(sR);
    ok('R106 once asked for, the RP sees its recovery, with the reason', rR.byId.get(rec.id).rpSees === true && rec.rpWhat.includes('Withdrew in semester 1'));
    ok('R106 the RP is told (N26) with the request', engine.commNotes(sR, rR, (x) => x, TODAY).some((n) => n.code === 'N26' && n.to === 'rp' && n.rp === rec.rp));
    ok('R106 the paid RP line itself never changes', rC.byId.get(rpL.id).amount === rpL.amount && rC.byId.get(rpL.id).status === rpL.status);
    const sP = { ...sC, rpPayments: [...sC.rpPayments, { id: 'pay-t', rp: rec.rp, txs: [rec.id], date: '2026-11-08', by: 'Test', at: 10 }] };
    ok('R106 once set against a payment it is Recovered', run(sP).byId.get(rec.id).status === 'Recovered');
  }

  // Jovial, 13 Nov (Q117, Q123, Q124): a payment sets off a recovery only up to what's paid in its currency; the rest
  // stays To recover; another currency waits. A partial set-off keeps the line To recover with what's been recovered
  {
    const L = (id, amount, currency, type = 'Course commission') => ({ id, amount, currency, type, trigger: '2026-01-01' });
    const off = engine.setOff([L('a', 100, 'GBP'), L('b', 50, 'AUD')], [L('r1', -150, 'GBP', 'Recovery'), L('r2', -20, 'AUD', 'Recovery'), L('r3', -10, 'USD', 'Recovery')]);
    ok('Q123 a recovery bigger than what’s paid is set off only up to it', off.get('r1') === 100);
    ok('Q124 a recovery is set off only against lines in its currency; another waits', off.get('r2') === 20 && !off.has('r3'));
    const paidU = r0.txs.find((t) => t.side === 'uni' && t.status === 'Paid' && t.type === 'Course commission' && r0.txs.some((x) => x.side === 'rp' && x.matches === t.id && x.amount > 0));
    const sC = { ...s0, clawbacks: [{ id: 'cb-p', tx: paidU.id, amount: paidU.amount, reason: 'Withdrew', date: '2026-11-05', by: 'Test', at: 9 }] };
    const rec = run(sC).txs.find((t) => t.side === 'rp' && t.type === 'Recovery');
    const part = model.roundMoney(-rec.amount / 2, rec.currency);
    const sP = { ...sC, rpPayments: [...sC.rpPayments, { id: 'pp', rp: rec.rp, txs: [rec.id], date: '2026-11-08', by: 'T', at: 10, recovered: { [rec.id]: part } }] };
    const rP = run(sP).byId.get(rec.id);
    ok('Q123 a part set-off keeps it To recover, with what’s been recovered', rP.status === 'To recover' && rP.recovered === part, `${rP.status} ${rP.recovered}`);
    const sQ = { ...sP, rpPayments: [...sP.rpPayments, { id: 'pq', rp: rec.rp, txs: [rec.id], date: '2026-11-09', by: 'T', at: 11, recovered: { [rec.id]: model.roundMoney(-rec.amount - part, rec.currency) } }] };
    ok('Q123 the rest set off later makes it Recovered', run(sQ).byId.get(rec.id).status === 'Recovered');
    const sD = { ...sC, debitNotes: [{ id: 'dn', number: 'DN-X-2026-001', rp: rec.rp, txs: [rec.id], date: TODAY, by: 'Fin', at: 12 }] };
    const rD = run(sD);
    ok('Q118 a debit note is on the recovery and tells the RP (N27)', rD.byId.get(rec.id).debitNote === 'DN-X-2026-001' && engine.commNotes(sD, rD, (x) => x, TODAY).some((n) => n.code === 'N27' && n.rp === rec.rp));
    ok('Q118 the days before chasing are a setting', s0.settings.recoveryChaseDays === 90);
  }

  // R103 (Q107): Finance creates a notice, RP Ops (BAP) issues it; until then it applies to nobody
  {
    const waiting = s0.notices.find((n) => !n.issued);
    ok('R423 a seeded notice with no RPs isn’t issued yet', !!waiting && !waiting.rps.length && engine.noticeStatus(waiting, TODAY) === 'Not issued');
    ok('R103 a notice not issued makes no line', !r0.txs.some((t) => t.notice === waiting.id));
    const issued = s0.notices.find((n) => n.issued && n.benefit === 'Bonus per enrolment' && n.rps.length);
    const sN = { ...s0, notices: s0.notices.map((n) => (n.id === issued.id ? { ...n, issued: null } : n)) };
    // a line already asked for or paid is kept as it was (9 Nov); every other line of the notice goes
    ok('R103 the same notice, not issued, stops applying', run(sN).txs.filter((t) => t.notice === issued.id).every((t) => t.requested || t.status === 'Paid') && r0.txs.some((t) => t.notice === issued.id));
  }

  // Q47 and Q54: reminders, sent back and approved
  const rq = { id: 'rq-t', rp: rp1.rp, txs: [rp1.id], date: '2026-11-01', by: 'Test', at: 4 };
  // this RP is shown every study period here, so the reminder is about lines it can see (Jovial, 11 Nov)
  const allView = { kinds: [...model.RP_VIEW_KINDS], periods: 'First study period only' };
  const s3 = { ...s1, settings: { ...s1.settings, rpView: allView }, requests: [...s1.requests, rq] };
  const r3 = run(s3);
  const notes3 = engine.commNotes(s3, r3, (x) => x, TODAY);
  const n19 = notes3.filter((n) => n.id.startsWith('n21-rq-t'));
  // Jovial, 3 Dec (R280): no reminders to the RP about its invoice (N21 retired); Finance's own reminders stay
  ok('R280 the RP gets no reminder about its invoice', n19.length === 0 && !notes3.some((n) => n.code === 'N21'), `${n19.length}`);
  // Jovial, 10 Dec: no reminders to Finance (the setting is gone; the sample has no days)
  ok('10 Dec: Finance gets no reminders of university lines past due', !notes3.some((n) => n.code === 'N22'));
  ok('10 Dec: no reminder days in the settings, none for the RP’s invoice (R280)', !('rpInvoice' in s0.settings.reminders) && !s0.settings.reminders.uniPayment.length && !s0.settings.reminders.rpPayment.length);
  const s4 = { ...s3, rpInvoices: [...s3.rpInvoices, { id: 'ri-t', rp: rp1.rp, file: { name: 'inv.pdf', size: 1 }, txs: [rp1.id], by: 'RP', at: 5, state: 'Sent back', reason: 'The amount doesn’t match.', decided: { by: 'Fin', at: 6 } }] };
  const r4 = run(s4);
  ok('Q50 a sent-back line is Sent back', r4.byId.get(rp1.id).status === 'Re-upload invoice');
  {
    // D15: the terms preview counts the portal's own enrolments too, as the lines do (Meghna Iyer, GSP-23664, Federation)
    const fed = s0.terms.find((t) => t.uni === 'feduni');
    const { created, updated, earlier, ...body } = fed;
    const up = { ...body, rates: Object.fromEntries(Object.entries(fed.rates).map(([k, v]) => [k, v == null ? v : v + 2])) };
    const withPortal = store.termsEffect(up, '2026-01-01', 'Test', extra), seedOnly = store.termsEffect(up, '2026-01-01', 'Test', []);
    ok('D15 the terms preview counts the portal’s own enrolments', withPortal.repriced + withPortal.adjusted > seedOnly.repriced + seedOnly.adjusted, `${JSON.stringify(withPortal)} vs ${JSON.stringify(seedOnly)}`);
  }
  {
    // 17 Nov (after the Finance demo, reverses R124): a school's own tier prices its line, and its IP's tier adds its own
    // IP commission line on top; the student counts toward both. The RP never shares an IP line.
    const sG = { ...s0, terms: s0.terms.map((t) => (t.uni === 'greenwich' ? { ...t, bands: [{ from: 1, to: null, pct: 30 }] } : t)) };
    const rG = run(sG);
    const cov = rG.apps.filter((a) => a.uni === 'greenwich');
    ok('17 Nov a school counts toward its own tier and its IP’s', cov.length > 0 && cov.every((a) => a.tiers.some((t) => t.who === 'group') && a.tiers.some((t) => t.who === 'university')), JSON.stringify(cov.slice(0, 2).map((a) => a.tiers)));
    const ipL = rG.txs.filter((t) => t.type === 'IP commission');
    ok('17 Nov an IP commission line, at the IP band’s % of the fee, on top of the course line', ipL.length > 0 && ipL.every((t) => t.side === 'uni' && /Northgate/.test(t.what)), JSON.stringify(ipL.slice(0, 2).map((t) => [t.id, t.amount, t.what])));
    ok('17 Nov the RP never shares an IP line', !rG.txs.some((t) => t.side === 'rp' && ipL.some((x) => x.id === t.matches)));
    ok('16 Nov no “the higher wins” step in the working', !rG.txs.some((t) => (t.trace ?? []).some((s) => /higher wins/.test(s.text ?? s.what ?? ''))));
    // 17 Nov (after the Finance demo): Credit and re-invoice. A credit note reverses invoiced lines in full; new lines
    // take their place at the statement's amounts, on one new invoice; the RP lines follow.
    {
      const s1 = start();
      const r1 = engine.compute(s1, ctx, extra);
      const h = r1.txs.find((t) => t.side === 'uni' && ['Invoiced', 'Overdue'].includes(t.status) && !t.adjusts && t.amount > 100 && r1.txs.some((x) => x.side === 'rp' && x.matches === t.id));
      const newAmt = Math.round((h.amount - 100) * 100) / 100;
      const sCn = { ...s1, credits: [{ number: `CN-${h.invoice}`, invoice: h.invoice, uni: h.uni, date: TODAY, txs: [h.id], revised: { [h.id]: newAmt }, fees: {}, reason: 'Statement', reissue: 'NEW-1', by: 'Test', at: 1 }] };
      const settled = engine.settleAll(sCn, ctx, extra);
      const r2 = engine.compute(settled, ctx, extra);
      const old = r2.byId.get(h.id);
      const nk = engine.nextKey(h.key);
      const repl = r2.txs.find((t) => t.key === nk);
      ok('17 Nov credit note: the credited line stays, settled by it (Paid, R491/Q31), at its amount', old?.status === 'Paid' && old.amount === h.amount && old.credited === `CN-${h.invoice}`, JSON.stringify(old && { s: old.status, a: old.amount }));
      ok('17 Nov credit note: a new line takes its place at the statement’s amount, on the new invoice', !!repl && repl.amount === newAmt && repl.invoice === 'NEW-1' && ['Invoiced', 'Overdue'].includes(repl.status), JSON.stringify(repl && { a: repl.amount, i: repl.invoice, s: repl.status }));
      ok('17 Nov credit note: the new invoice is written down with the new line', settled.invoices.some((i) => i.number === 'NEW-1' && repl && i.txs.includes(repl.id)));
      const rpOld = r1.txs.find((x) => x.side === 'rp' && x.matches === h.id);
      const rpNew = r2.txs.find((x) => x.side === 'rp' && repl && x.matches === repl.id);
      ok('17 Nov credit note: the RP line follows the new amount', !!rpNew && Math.abs(rpNew.amount - (rpOld.amount * newAmt) / h.amount) < 0.02, JSON.stringify({ old: rpOld?.amount, now: rpNew?.amount }));
      ok('17 Nov credit note: no Adjustment line is made for the difference', !r2.txs.some((t) => t.adjusts === h.id || (repl && t.adjusts === repl.id)), JSON.stringify(r2.txs.filter((t) => t.adjusts === h.id || (repl && t.adjusts === repl.id)).map((t) => [t.id, t.side, t.amount, t.what])));
      // lines added by hand (17 Nov): a University → GSP line gives the RP its usual share; marked Not payable by hand says why
      const app0 = h.app;
      const sM = { ...s1, manual: [{ id: 'ml1', app: app0, side: 'uni', type: 'Course commission', amount: 1000, date: TODAY, reason: 'Missed by the rules', by: 'Test', at: 1 }] };
      const rM = run(sM);
      const ml = rM.txs.find((t) => t.key.endsWith('|man:ml1') && t.side === 'uni');
      ok('17 Nov a line added by hand is worked like any other, with why', !!ml && ml.amount === 1000 && /Missed by the rules/.test(ml.what), JSON.stringify(ml && [ml.amount, ml.what, ml.status]));
      // Jovial, 21 Dec (R807): replaces 17 Nov: a line added by hand on the GSP side is GSP's alone
      ok('21 Dec a university line added by hand makes no RP or MP line', !!ml && !rM.txs.some((t) => t.side === 'rp' && t.matches === ml.id));
      const np = r1.txs.find((t) => t.side === 'uni' && t.status === 'Ready to invoice');
      const rNP = run({ ...s1, notPayable: [{ id: 'np1', tx: np.id, reason: 'University: not commissionable', by: 'Test', at: 1 }] });
      ok('17 Nov a line marked Not payable by hand says why', rNP.byId.get(np.id)?.status === 'Not payable' && /not commissionable/.test(rNP.byId.get(np.id)?.nopayWhy ?? ''));
      // Student withdrew: lines after the date aren't payable; nothing still waits for a continuity check
      const later = r1.txs.find((t) => t.side === 'uni' && t.status === 'Expected' && (t.period ?? 1) > 1 && t.trigger > TODAY);
      const sW = { ...s1, withdrawals: [{ id: 'wd1', app: later.app, date: TODAY, reason: 'University said so', by: 'Test', at: 1 }] };
      const r3 = run(sW);
      ok('17 Nov Student withdrew: a later line becomes Not payable with the reason', r3.byId.get(later.id)?.status === 'Not payable' && /withdrew/.test(r3.byId.get(later.id)?.nopayWhy ?? ''));
      ok('17 Nov no continuity check: no line waits for Finance to confirm the student continues', !r1.txs.some((t) => 'toConfirm' in t));
    }
    // 16 Nov (Jovial): a Not payable line says why, from the withdrawal date and the trigger; 2 Dec (E28): or the
    // application closing, being deferred, or not being enrolled in time
    const r0 = run(seed.sampleComm());
    const np = r0.txs.filter((t) => t.status === 'Not payable');
    ok('16 Nov every Not payable line says why', np.length > 0 && np.every((t) => t.nopayWhy && /withdrew|Application closed|Application deferred|Not enrolled/.test(t.nopayWhy)), JSON.stringify(np.filter((t) => !/withdrew|Application closed|Application deferred|Not enrolled/.test(t.nopayWhy ?? '')).map((t) => `${t.id}: ${t.nopayWhy}`)));
    const ro = np.filter((t) => t.app === 'GSP-23577').map((t) => t.nopayWhy);
    ok('16 Nov Rohit Bansal: withdrew before study period 2’s census date; no bonus', ro.some((w) => /study period 2’s census date \(12 Jun 2026\)/.test(w)) && ro.some((w) => /bonus/.test(w)), JSON.stringify(ro));
    // 16 Nov (Jovial): a group is an institution partner; its universities that count are some or all of the IP's own
    const U = store.ctxUnis();
    ok('16 Nov IP terms: each names an IP, once, and counts only that IP’s universities', s0.groups.every((g) => g.ip && g.name && g.members.length >= 2 && g.members.every((m) => U.find((u) => u.id === m)?.ip === g.ip)) && new Set(s0.groups.map((g) => g.ip)).size === s0.groups.length, JSON.stringify(s0.groups.map((g) => [g.ip, g.members])));
  }
  ok('Q50 a sent-back line is back in the RP’s Invoices to send', engine.rpToSend(r4.txs.filter((t) => t.rp === rp1.rp)).some((t) => t.id === rp1.id));
  ok('Q54 the RP is told it was sent back, with the reason', engine.commNotes(s4, r4, (x) => x, TODAY).some((n) => n.code === 'N19' && n.to === 'rp' && n.text.includes('doesn’t match')));
  const s5 = { ...s4, rpInvoices: [...s4.rpInvoices, { id: 'ri-t2', rp: rp1.rp, file: { name: 'inv2.pdf', size: 1 }, txs: [rp1.id], by: 'RP', at: 7, state: 'To check' }] };
  ok('Q50 a new invoice puts it In review', run(s5).byId.get(rp1.id).status === 'Invoice in review');
  const s6 = { ...s5, rpInvoices: s5.rpInvoices.map((i) => (i.id === 'ri-t2' ? { ...i, state: 'Approved', decided: { by: 'Fin', at: Date.parse(`${TODAY}T09:00:00Z`) } } : i)) };
  const r6 = run(s6);
  ok('Q50 an accepted invoice makes it Approved', r6.byId.get(rp1.id).status === 'Approved');
  // D24: GSP's own promise: an approved line past Pay within is Overdue to pay, and Finance is reminded (N23)
  const s6b = { ...s6, rpInvoices: s6.rpInvoices.map((i) => (i.id === 'ri-t2' ? { ...i, decided: { by: 'Fin', at: Date.parse('2026-09-01T09:00:00Z') } } : i)) };
  const r6b = run(s6b);
  ok('D24 an approved line past Pay within is Overdue to pay', r6b.byId.get(rp1.id).status === 'Overdue to pay', r6b.byId.get(rp1.id).status);
  ok('D24 (10 Dec) no reminder to pay it (N23 off)', !engine.commNotes(s6b, r6b, (x) => x, TODAY).some((n) => n.code === 'N23'));
  ok('Q54 the RP is told it was approved', engine.commNotes(s6, r6, (x) => x, TODAY).some((n) => n.code === 'N20' && n.to === 'rp'));
  ok('Q47 no reminder once the line is on an invoice', !engine.commNotes(s6, r6, (x) => x, TODAY).some((n) => n.id.startsWith('n21-rq-t')));

  // Q41: an edit's Effective from: intakes that start before it keep the terms before
  const plain = r0.txs.find((t) => {
    if (t.side !== 'uni' || t.type !== 'Course commission' || t.frozen) return false;
    const tr = s0.terms.find((x) => x.uni === t.uni);
    return tr && !tr.bands.length && !Object.keys(tr.fixed).length && tr.cap === null;
  });
  const tr = s0.terms.find((x) => x.uni === plain.uni);
  const { created, updated, earlier, uni, ...body } = tr;
  const changed = { ...tr, rates: Object.fromEntries(Object.keys(tr.rates).map((l) => [l, 1])), earlier: [{ ...body, until: '2099-01-01' }] };
  const r7 = run({ ...s0, terms: s0.terms.map((x) => (x.uni === plain.uni ? changed : x)) });
  ok('Q41 an intake before Effective from keeps the old rate', r7.byId.get(plain.id).amount === plain.amount, `${plain.amount} → ${r7.byId.get(plain.id).amount}`);
  const changed2 = { ...changed, earlier: [{ ...body, until: '2000-01-01' }] };
  const r8 = run({ ...s0, terms: s0.terms.map((x) => (x.uni === plain.uni ? changed2 : x)) });
  ok('Q41 an intake on or after it takes the new rate', r8.byId.get(plain.id).what.includes('1%'), r8.byId.get(plain.id).what);
  ok('Q41 the intake start is the course start Admissions filled in', engine.startOf({ fees: { start: '2026-07-13' }, intake: 'Jul 2026', enrolled: '2026-08-01' }) === '2026-07-13' && engine.startOf({ intake: 'Sep 2025', enrolled: '2025-10-01' }) === '2025-09-01');

  // Q43: the RP's count leaves out students GSP won't be paid for, and Earnings shows the band
  const st0 = engine.bandStanding(s0, ctx, 'rp-horizon', extra);
  const mk = (i, withdrawn) => ({ app: `GSP-9${String(i).padStart(4, '0')}`, student: `S${i}`, rp: 'rp-horizon', course: extra[0]?.course ?? s0.enrolments[0].course, intake: 'Oct 2026', enrolled: '2026-10-20', ...(withdrawn ? { withdrawn: '2026-10-25' } : {}), fees: { tuition: 20000, scholarship: 0, start: '2026-10-19', census: ['2026-11-30'], confirmed: [], paid: [] } });
  const st1 = engine.bandStanding({ ...s0, enrolments: [...s0.enrolments, mk(1), mk(2), mk(3, true)] }, ctx, 'rp-horizon', extra);
  ok('Q43 Horizon has a band tile (tiered agreement)', !!st0 && st0.share > 0, JSON.stringify(st0));
  ok('Q43 a withdrawn student doesn’t count', st1.count === st0.count + 2, `${st0.count} → ${st1.count}`);

  // Q64, Q65, Q67
  ok('Q45 the portal keeps no payment details', !('banks' in s0) && typeof seed.sampleBanks === 'undefined');
  ok('D8 no RP tax line', s0.records.every((r) => !('tax' in r)) && !('tax' in s0.settings));
  const nt = s0.notices.find((n) => n.issued && n.benefit === 'Bonus per enrolment' && n.rps.length);
  const withNt = r0.txs.filter((t) => t.notice === nt.id);
  ok('Q67 a notice bonus is in its university’s currency', withNt.length > 0 && withNt.every((t) => t.currency === r0.byApp.get(t.app).uniItem.txs[0]?.currency), withNt.map((t) => t.currency).join());
  const rpOff = withNt[0].rp;
  const keep = run({ ...s0, notices: s0.notices.map((n) => (n.id === nt.id ? { ...n, rps: n.rps.filter((r) => r !== rpOff), removed: [{ rp: rpOff, on: '2099-01-01' }] } : n)) });
  ok('Q65 an RP taken off a notice keeps it for enrolments before that day', keep.txs.filter((t) => t.notice === nt.id && t.rp === rpOff && t.type !== 'Adjustment').length === withNt.filter((t) => t.rp === rpOff).length);
  const lose = run({ ...s0, notices: s0.notices.map((n) => (n.id === nt.id ? { ...n, rps: n.rps.filter((r) => r !== rpOff), removed: [{ rp: rpOff, on: '2000-01-01' }] } : n)) });
  const unpaid = withNt.filter((t) => t.rp === rpOff && !t.frozen);
  ok('Q65 … and enrolments after it don’t get it', unpaid.every((t) => !lose.txs.some((x) => x.key === t.key && x.type !== 'Adjustment' && !x.frozen)));
  ok('Q67 agreement bonuses have no currency of their own', s0.agreements.every((a) => a.bonuses.every((b) => !('currency' in b))));

  // 17 Nov (Jovial, the Finance demo): show the working, and Mark not payable
  const applied = await vite.ssrLoadModule('/src/finance/commission/applied.ts');
  const opts = applied.appliedOptions(s0);
  const rpL = r0.txs.filter((t) => t.side === 'rp' && t.type !== 'Recovery');
  const names = rpL.map((t) => applied.termsApplied(t, s0, r0));
  ok('17 Nov every RP line names the terms that priced it, one the filter offers', rpL.length > 0 && names.every((n) => opts.includes(n)), [...new Set(names.filter((n) => !opts.includes(n)))].join());
  ok('17 Nov a notice line names its notice', rpL.filter((t) => t.notice).every((t) => applied.termsApplied(t, s0, r0) === s0.notices.find((n) => n.id === t.notice).name));
  const fees = applied.lineFees(r0, s0, appsMod.sampleApplications());
  const cc = r0.txs.filter((t) => t.side === 'uni' && t.type === 'Course commission' && t.period);
  ok('17 Nov most study-period lines know the fee they were worked out on', cc.filter((t) => fees.get(t.id) > 0).length >= cc.length * 0.8, `${cc.filter((t) => fees.get(t.id) > 0).length} of ${cc.length}`);
  ok('17 Nov an RP line takes its university line’s fee', r0.txs.filter((t) => t.side === 'rp' && t.matches && fees.has(t.matches)).every((t) => fees.get(t.id) === fees.get(t.matches)));
  const inv = applied.feeInvoiced(r0, fees);
  ok('17 Nov fee invoiced so far adds up the invoiced study periods', [...inv.entries()].every(([app, n]) => Math.abs(n - r0.txs.filter((t) => t.app === app && t.side === 'uni' && t.invoice && fees.has(t.id)).reduce((m, t) => m + fees.get(t.id), 0)) < 0.02) && inv.size > 0);
  ok('17 Nov Not payable reasons are a setting, ending with Other', (s0.settings.notPayableReasons ?? []).length > 1 && s0.settings.notPayableReasons.at(-1) === 'Other');
  const one = r0.txs.find((t) => t.side === 'uni' && !t.invoice);
  const np = { notPayable: [{ id: 'np1', tx: one.id, reason: 'Duplicate line', by: 'Nandini Sharma', at: 1 }] };
  ok('17 Nov a line marked not payable is listed with its reason', store.manualNotPayable(np).get(one.id)?.reason === 'Duplicate line');
  ok('17 Nov … and lifting it takes it off', !store.manualNotPayable({ notPayable: [{ ...np.notPayable[0], lifted: { by: 'x', at: 2 } }] }).has(one.id));

  // 17 Nov (Jovial): commissions live on the portal from a date (Settings); no task's clock starts before it
  const work = await vite.ssrLoadModule('/src/finance/commission/work.ts');
  const liveAt = new Date(`${s0.settings.liveFrom}T09:30`).getTime();
  const hits = Object.values(model.COMM_RULES ?? work.COMM_RULES).flatMap((code) => work.commHits(code, s0, appsMod.sampleApplications(), studentsMod.sampleStudents(''), TODAY));
  ok('17 Nov liveFrom is a setting', /^\d{4}-\d{2}-\d{2}$/.test(s0.settings.liveFrom ?? ''));
  ok('17 Nov no commission task starts before commissions went live', hits.length > 0 && hits.every((h) => h.since >= liveAt), `${hits.length} hits`);

  // 17 Nov (Jovial): Students withdrew in bulk reads the university's file by its headings
  const credit = await vite.ssrLoadModule('/src/finance/commission/credit.tsx');
  const wd = credit.readWithdrawals('GSP application ID,Withdrew on,Reason\ngsp-1,03/11/2026,"Left, family reasons"\nGSP-2,2026-11-05,\n');
  ok('17 Nov bulk withdrawals: rows, dates and quoted reasons', wd.rows.length === 2 && wd.rows[0].app === 'GSP-1' && wd.rows[0].date === '2026-11-03' && wd.rows[0].reason === 'Left, family reasons' && wd.rows[1].date === '2026-11-05');
  ok('17 Nov bulk withdrawals: a file without the columns is refused', !!credit.readWithdrawals('Name,Notes\na,b').error);

  // Q55: a university's tier counts per the year in its contract
  ok('Q55 the counting years', model.UNI_COUNTED_PER.join() === 'Calendar year,Academic year,Financial year,Intake');
  ok('Q55 every university’s terms say how they count', s0.terms.every((t) => model.UNI_COUNTED_PER.includes(t.countedPer)));
} finally {
  await vite.close();
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
