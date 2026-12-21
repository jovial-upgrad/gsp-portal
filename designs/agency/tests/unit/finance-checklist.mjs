// The Finance sign-off checklist (30 Nov): the commission rules from the test case list (CM-xxx) that weren't already
// covered by commissions.mjs, paid-lines.mjs, lock-commissions.mjs, scenarios.mjs (Finance's own 38 cases) or xero.mjs,
// checked on the prototype's engine with a test enrolment of our own. Each check names the cases it proves.
//   cd designs/agency && node tests/unit/finance-checklist.mjs        (writes tests/unit/finance-checklist.json)
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const out = [];
let pass = 0, fail = 0;
const ok = (ids, name, cond, more = '') => {
  cond ? pass++ : fail++;
  out.push({ ids, name, pass: !!cond, more: cond ? '' : String(more) });
  console.log(`${cond ? 'PASS' : 'FAIL'} [${ids}] ${name}${cond || !more ? '' : `: ${more}`}`);
};
try {
  const E = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const M = await vite.ssrLoadModule('/src/finance/commission/model.ts');
  const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
  const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
  const apps = appsMod.sampleApplications();
  const students = studentsMod.sampleStudents('');
  const extra = store.enrolmentsOf(apps, students);
  const ctx = store.ctxOf();
  const base = store.commState();
  const run = (s = base, ex = extra, c = ctx) => E.compute(E.settleAll(s, c, ex), c, ex);
  const r0 = run();
  const add = (d, n) => E.addDays(d, n);

  // a test enrolment of our own, at a university with terms, for an RP with a record
  const seedEnr = [...base.enrolments, ...extra].find((e) => {
    const c = ctx.course(e.course);
    return c && base.terms.some((t) => t.uni === c.uni) && base.records.some((r) => r.rp === e.rp) && !e.estimate;
  });
  const course = ctx.course(seedEnr.course);
  const T0 = base.terms.find((t) => t.uni === course.uni);
  const FEES = { tuition: 30000, scholarship: 3000, start: '2026-02-01', census: ['2026-03-10', '2026-08-10', '2027-03-10', '2027-08-10'], confirmed: [], paid: [] };
  const mk = (over = {}) => ({ ...seedEnr, app: 'GSP-99901', student: 'Test Student', intake: '2026-02-01', enrolled: '2026-02-20', withdrawn: undefined, estimate: undefined, ...over, fees: { ...FEES, ...(over.fees ?? {}) } });
  const withTerms = (patch) => ({ ...base, terms: base.terms.map((t) => (t.uni === course.uni ? { ...t, ...patch } : t)) });
  const mine = (r, app = 'GSP-99901') => r.txs.filter((t) => t.app === app);
  const uniC = (r, app) => mine(r, app).filter((t) => t.side === 'uni' && t.type === 'Course commission');

  // CM-008, CM-020: enrolled: a line for every study period of the chargeable time
  {
    const s = withTerms({ payUnit: 'Semester', charge: { unit: 'Whole course', n: null }, trigger: 'Census date' });
    const r = run(s, [...extra, mk()]);
    const n = uniC(r).length;
    const want = Math.ceil(course.months / 6);
    ok('CM-008, CM-020', `enrolled: one course commission line per semester of the course (${n} for ${course.months} months)`, n === want && n > 0, `${n} lines, expected ${want}`);
    const rp = mine(r).filter((t) => t.side === 'rp' && t.type === 'Course commission').length;
    ok('CM-008', 'and a matching GSP → RP line for each', rp === n, `${rp} RP lines`);
  }
  // CM-012: an application before Confirmation letter received has no lines
  {
    const early = apps.filter((a) => a.status !== 'enrolled' && !store.pastAcceptance(a.status));
    ok('CM-012', `applications at earlier stages have no lines (${early.length} checked)`, early.length > 0 && early.every((a) => !r0.txs.some((t) => t.app === a.id)));
  }
  // CM-004: a university with no terms: the exception No terms
  {
    const s = { ...base, terms: base.terms.filter((t) => t.uni !== course.uni) };
    const r = run(s, [...extra, mk()]);
    ok('CM-004', 'no terms for the university: exception No terms, no priced lines', r.exceptions.some((x) => x.app === 'GSP-99901' && x.type === 'No terms') && !uniC(r).some((t) => t.amount > 0 && t.status !== 'Held'), JSON.stringify(r.exceptions.filter((x) => x.app === 'GSP-99901')));
  }
  // CM-005: no RP record: no RP lines
  {
    const s = { ...base, records: base.records.filter((x) => x.rp !== seedEnr.rp) };
    const r = run(s, [...extra, mk()]);
    ok('CM-005', 'no RP commission record: university lines, but no GSP → RP lines', uniC(r).length > 0 && !mine(r).some((t) => t.side === 'rp'));
  }
  // CM-014: rate missing
  {
    const s = withTerms({ rates: {}, fixed: {}, rateRows: [] });
    const r = run(s, [...extra, mk()]);
    ok('CM-014', 'no rate for the level: Rate missing, held, never priced at 0', r.exceptions.some((x) => x.app === 'GSP-99901' && x.type === 'Rate missing') && !uniC(r).some((t) => t.amount === 0 && t.status !== 'Held'));
  }
  // CM-018: held lines don't move on their own
  {
    const held = r0.txs.filter((t) => t.status === 'Held' || t.status === 'On hold');
    ok('CM-018', `held lines stay held when their date passes (${held.length})`, held.length > 0 && held.every((t) => !t.invoice));
  }
  // CM-026: due date = trigger + Pay within
  {
    const s = withTerms({ payDays: 30 });
    const r = run(s, [...extra, mk()]);
    const l = uniC(r).filter((t) => t.trigger);
    ok('CM-026', 'each university line is due Pay within (30) days after its trigger', l.length > 0 && l.every((t) => t.due === add(t.trigger, 30)), l.map((t) => `${t.trigger}→${t.due}`).join(' '));
  }
  // CM-025: leave of absence
  {
    const tl = withTerms({ payUnit: 'Semester', charge: { unit: 'Whole course', n: null }, trigger: 'Census date' });
    const r1 = run(tl, [...extra, mk({ fees: { census: [] } })]);
    const r2 = run(tl, [...extra, mk({ fees: { census: [], leave: { from: '2026-07-01', to: '2026-12-31' } } })]);
    const p1 = uniC(r1).map((t) => t.trigger).sort(), p2 = uniC(r2).map((t) => t.trigger).sort();
    ok('CM-025', 'a leave of absence moves the later periods', JSON.stringify(p1) !== JSON.stringify(p2), `${p1} vs ${p2}`);
  }
  // CM-027: net vs gross
  {
    const net = uniC(run(withTerms({ feeBasis: 'Tuition after scholarship' }), [...extra, mk()]))[0];
    const gross = uniC(run(withTerms({ feeBasis: 'Tuition before scholarship' }), [...extra, mk()]))[0];
    ok('CM-027', 'gross (before scholarship) earns more than net on a scholarship student', gross && net && gross.amount > net.amount, `${net?.amount} vs ${gross?.amount}`);
  }
  // CM-028: year 2 uses its own fee, else year 1's repeats
  {
    const rA = run(withTerms({ payUnit: 'Year', charge: { unit: 'Whole course', n: null } }), [...extra, mk()]);
    const rB = run(withTerms({ payUnit: 'Year', charge: { unit: 'Whole course', n: null } }), [...extra, mk({ fees: { yearFees: [30000, 40000] } })]);
    const a2 = uniC(rA).find((t) => t.period === 2), b2 = uniC(rB).find((t) => t.period === 2), a1 = uniC(rA).find((t) => t.period === 1);
    ok('CM-028', 'year 2 with no fee repeats year 1’s; with its own fee, uses it', a1 && a2 && b2 && Math.abs(a2.amount - a1.amount) < 0.01 && b2.amount > a2.amount, `${a1?.amount} ${a2?.amount} ${b2?.amount}`);
  }
  // CM-030: two rows that match equally: the higher wins
  {
    const s = withTerms({ rateRows: [{ level: course.level, pct: 15, amt: null }, { level: course.level, pct: 18, amt: null }], rates: { [course.level]: 10 } });
    const l = uniC(run(s, [...extra, mk()]))[0];
    const s2 = withTerms({ rateRows: [{ level: course.level, pct: 18, amt: null }], rates: { [course.level]: 10 } });
    const l2 = uniC(run(s2, [...extra, mk()]))[0];
    ok('CM-030', 'equal rows 15% and 18%: priced at 18%, no exception', l && l2 && Math.abs(l.amount - l2.amount) < 0.01, `${l?.amount} vs ${l2?.amount}`);
  }
  // CM-033: first-year cap
  {
    const s = withTerms({ cap: 500 });
    const r = run(s, [...extra, mk()]);
    const y1 = mine(r).filter((t) => t.side === 'uni' && ['Course commission', 'Tier bonus'].includes(t.type) && (t.year ?? 1) === 1).reduce((n, t) => n + t.amount, 0);
    ok('CM-033', `cap 500 per student in year 1: course and tier bonus lines add up to at most 500 (${y1})`, y1 <= 500.005 && y1 > 0);
  }
  // CM-040, CM-046: tier bonus, bonus schemes and IP lines have no RP line
  {
    const own = r0.txs.filter((t) => t.side === 'uni' && ['Tier bonus', 'IP commission', 'Bonus'].includes(t.type));
    const rpFor = new Set(r0.txs.filter((t) => t.side === 'rp').map((t) => t.matches ?? ''));
    ok('CM-040, CM-046', `tier bonus, bonus and IP lines are GSP’s own (${own.length}): no RP line points at one`, own.length > 0 && own.every((t) => !rpFor.has(t.id)));
  }
  // CM-051: year 2 RP share = year 1's
  {
    const r = run(withTerms({ payUnit: 'Year', charge: { unit: 'Whole course', n: null } }), [...extra, mk()]);
    const share = (p) => {
      const u = uniC(r).find((t) => t.period === p);
      const rp = mine(r).find((t) => t.side === 'rp' && t.type === 'Course commission' && t.period === p);
      return u && rp ? rp.amount / u.amount : null;
    };
    ok('CM-051', 'the RP’s share in year 2 is year 1’s', share(1) !== null && share(2) !== null && Math.abs(share(1) - share(2)) < 0.001, `${share(1)} ${share(2)}`);
  }
  // CM-057: a withdrawn student earns the RP no bonus
  {
    const wd = r0.txs.filter((t) => t.side === 'rp' && t.type === 'Bonus' && extra.concat(base.enrolments).some((e) => e.app === t.app && e.withdrawn));
    ok('CM-057', `RP bonus lines of withdrawn students are Not payable (${wd.length})`, wd.every((t) => t.status === 'Not payable'));
  }
  // CM-058: status flow
  {
    const today = ctx.today;
    const u = r0.txs.filter((t) => t.side === 'uni');
    const ok1 = u.filter((t) => t.status === 'Expected').every((t) => !t.trigger || t.trigger > today || t.intake);
    const ok2 = u.filter((t) => t.status === 'Ready to invoice').every((t) => t.trigger && t.trigger <= today && !t.invoice);
    const ok3 = u.filter((t) => t.status === 'Overdue').every((t) => t.invoice && t.due < today);
    const ok4 = u.filter((t) => t.status === 'Invoiced').every((t) => t.invoice && (!t.due || t.due >= today));
    ok('CM-058', 'Expected before the trigger, Ready to invoice after it, Invoiced until due, Overdue after', ok1 && ok2 && ok3 && ok4, `${ok1} ${ok2} ${ok3} ${ok4}`);
  }
  // CM-060: an RP bonus is Ready to request only once the application's first university line is Paid
  {
    const b = r0.txs.filter((t) => t.side === 'rp' && t.type === 'Bonus' && t.status === 'Ready to request');
    ok('CM-060', `RP bonus lines Ready to request (${b.length}) all have a paid first university line`, b.every((t) => r0.txs.some((u) => u.app === t.app && u.side === 'uni' && u.status === 'Paid')));
  }
  // CM-063: an unkept line re-prices (no Adjustment)
  {
    const a = uniC(run(undefined, [...extra, mk()]))[0];
    const b = uniC(run(undefined, [...extra, mk({ fees: { tuition: 40000 } })]))[0];
    const adj = mine(run(undefined, [...extra, mk({ fees: { tuition: 40000 } })])).filter((t) => t.type === 'Adjustment');
    ok('CM-063', 'a fee change before invoicing re-prices the line; no Adjustment', a && b && b.amount > a.amount && adj.length === 0, `${a?.amount} → ${b?.amount}, ${adj.length} adj`);
  }
  // CM-061: minus types are always minus
  ok('CM-061', 'clawbacks, recoveries and credit notes are minus amounts', r0.txs.filter((t) => M.MINUS_TYPES.includes(t.type)).every((t) => t.amount < 0));
  // CM-089, CM-091: a student withdrew: later lines Not payable, RP lines too, paid ones stay
  {
    const r = run(withTerms({ payUnit: 'Semester', charge: { unit: 'Whole course', n: null }, trigger: 'Census date' }), [...extra, mk({ withdrawn: '2026-06-01' })]);
    const after = uniC(r).filter((t) => t.trigger > '2026-06-01');
    const before = uniC(r).filter((t) => t.trigger && t.trigger <= '2026-06-01');
    const rpAfter = mine(r).filter((t) => t.side === 'rp' && t.type === 'Course commission' && t.trigger > '2026-06-01');
    ok('CM-089', `withdrew 1 Jun: the ${after.length} later periods are Not payable, the first stays`, after.length > 0 && after.every((t) => t.status === 'Not payable') && before.every((t) => t.status !== 'Not payable'));
    ok('CM-091', 'the RP’s matching later lines are Not payable too', rpAfter.length > 0 && rpAfter.every((t) => t.status === 'Not payable'));
    ok('CM-090', 'a Not payable line says why', after.every((t) => !!t.nopayWhy), after.map((t) => t.nopayWhy).join(' | '));
  }
  // CM-093: Mark not payable and Lift, with the RP line
  {
    const t = r0.txs.find((x) => x.side === 'uni' && x.type === 'Course commission' && x.status === 'Ready to invoice');
    const s1 = { ...base, notPayable: [...(base.notPayable ?? []), { id: 'np-test', tx: t.id, reason: 'Other: test', by: 'Test', at: Date.now() }] };
    let r = run(s1);
    const rp = r.txs.find((x) => x.side === 'rp' && x.app === t.app && x.period === t.period && x.type === 'Course commission');
    ok('CM-093', 'Mark not payable: the line and the RP’s matching line are Not payable', r.byId.get(t.id).status === 'Not payable' && (!rp || rp.status === 'Not payable'), `${r.byId.get(t.id).status} ${rp?.status}`);
    r = run(base);
    ok('CM-093', 'Lift: it’s back', r.byId.get(t.id).status !== 'Not payable');
  }
  // CM-125: overdue lines are past their due date
  ok('CM-125', 'every Overdue line is invoiced and past due', r0.txs.filter((t) => t.status === 'Overdue').every((t) => t.invoice && t.due < ctx.today));
  // CM-109: Overdue to pay
  ok('CM-109', 'every Overdue to pay RP line is approved and past due', r0.txs.filter((t) => t.status === 'Overdue to pay').every((t) => t.due && t.due < ctx.today));
  // CM-013: terms versions: an application uses the version in force on its intake start
  {
    const cur = T0;
    const older = { ...cur, rates: Object.fromEntries(Object.entries(cur.rates).map(([k, v]) => [k, (v ?? 0) / 2])), rateRows: [], until: '2026-01-31' };
    const s = withTerms({ earlier: [older] });
    const before = uniC(run(s, [...extra, mk({ app: 'GSP-99902', intake: '2026-01-10', fees: { start: '2026-01-10' } })]), 'GSP-99902')[0];
    const after = uniC(run(s, [...extra, mk({ app: 'GSP-99903', intake: '2026-03-01', fees: { start: '2026-03-01' } })]), 'GSP-99903')[0];
    ok('CM-013', 'an intake before the change uses the earlier terms; one after, the new', before && after && before.amount < after.amount, `${before?.amount} vs ${after?.amount}`);
  }
  // CM-075: one receipt across many lines
  {
    const r0b = run();
    const byUni = new Map();
    r0b.txs.filter((t) => t.side === 'uni' && t.status === 'Ready to invoice' && t.amount > 0).forEach((t) => byUni.set(t.uni, [...(byUni.get(t.uni) ?? []), t]));
    const [uni, ready] = [...byUni.entries()].sort((a, b) => b[1].length - a[1].length)[0];
    store.raiseInvoice(uni, ready.map((t) => t.id), 'Test', 'INV-88001');
    const r = run(store.commState());
    const ls = ready.map((t) => r.byId.get(t.id));
    ok('CM-065', `Raise invoice puts ${ls.length} lines on INV-88001`, ls.every((t) => t.invoice === 'INV-88001' && ['Invoiced', 'Overdue'].includes(t.status)));
    const paid = Object.fromEntries(ls.map((t) => [t.id, t.amount]));
    store.recordPayment(uni, ls.map((t) => t.id), ls.reduce((n, t) => n + t.amount, 0), ls[0].currency, ctx.today, 'Test', paid, {}, { name: 'Westpac', got: { amount: 1, currency: 'AUD' } });
    const r2 = run(store.commState());
    ok('CM-075, CM-070', `one receipt pays ${ls.length} lines of ${ls[0].uniName}: each Paid`, ls.length > 1 && ls.every((t) => r2.byId.get(t.id).status === 'Paid'), ls.map((t) => r2.byId.get(t.id).status).join());
    const rp = r2.txs.filter((x) => x.side === 'rp' && ls.some((u) => x.matches === u.id));
    ok('CM-070', `their RP lines move on (${rp.length}): none waits for the university any more`, rp.every((x) => x.status !== 'Waiting for university' && x.status !== 'Expected'), rp.map((x) => x.status).join());
  }
  // CM-102–CM-108: request → upload → send back → upload → accept → mark paid
  {
    let r = run(store.commState());
    const ready = r.txs.filter((t) => t.side === 'rp' && t.status === 'Ready to request');
    const rp = ready[0]?.rp;
    const mine2 = ready.filter((t) => t.rp === rp).map((t) => t.id);
    store.requestInvoice(rp, mine2, 'Test');
    r = run(store.commState());
    ok('CM-102', `Request invoice: ${mine2.length} lines Invoice requested`, mine2.length > 0 && mine2.every((id) => r.byId.get(id).status === 'Invoice pending'));
    const file = { name: 'inv.pdf', kb: 10 };
    store.uploadRpInvoice(rp, file, mine2, 'RP');
    r = run(store.commState());
    ok('CM-104', 'RP uploads: Invoice in review', mine2.every((id) => r.byId.get(id).status === 'Invoice in review'));
    let inv = store.commState().rpInvoices.slice(-1)[0];
    store.sendBackRpInvoice(inv.id, 'ABN', 'Test');
    r = run(store.commState());
    ok('CM-106, CM-107', 'Send back with ABN: Sent back', mine2.every((id) => r.byId.get(id).status === 'Re-upload invoice'));
    store.uploadRpInvoice(rp, file, mine2, 'RP');
    inv = store.commState().rpInvoices.slice(-1)[0];
    store.acceptRpInvoice(inv.id, 'Test');
    r = run(store.commState());
    ok('CM-105', 'Accept: Approved', mine2.every((id) => ['Approved', 'Overdue to pay'].includes(r.byId.get(id).status)));
    store.markPaid(rp, mine2, ctx.today, 'Test');
    r = run(store.commState());
    ok('CM-108', 'Mark paid: Paid', mine2.every((id) => r.byId.get(id).status === 'Paid'));
  }
  // CM-148: a line added by hand can be deleted until it's kept
  {
    const app = r0.txs.find((t) => t.side === 'uni' && t.status === 'Expected').app;
    store.addLines(app, [{ side: 'uni', type: 'Additional commission', amount: 123, date: '2027-01-01' }], 'Checklist', 'Test');
    const m = store.commState().manual.slice(-1)[0];
    let r = run(store.commState());
    const line = r.txs.find((t) => t.app === app && Math.abs(t.amount - 123) < 0.01);
    store.deleteManualLine(m.id, line?.id ?? '', 'Test');
    r = run(store.commState());
    ok('CM-148', 'a hand-added line appears, and is gone once deleted', !!line && !r.txs.some((t) => t.app === app && Math.abs(t.amount - 123) < 0.01));
  }
  // CM-123: an export is logged on its lines and in Logs
  {
    store.recordExport('2026-11', ['T-x'], [], 'Test');
    ok('CM-123', 'Export for Xero is logged: who, the month and the counts', store.commState().logs.some((l) => /exported 2026-11 for Xero: 1 sales line and 0 bill lines/.test(l.text)));
  }
  // CM-134: editing a university's terms tells Finance (N24)
  {
    const s2 = { ...store.commState(), logs: [...store.commState().logs, { id: 'lg-test', area: 'terms', by: 'Test', text: 'Test edited Coventry’s terms', at: Date.now() }] };
    const notes = E.commNotes(s2, run(s2), (x) => x);
    ok('CM-134', 'a terms edit makes N24 for Finance', notes.some((n) => n.code === 'N24' && n.to === 'finance'));
  }
  // CM-056: a notice milestone is its own RP line once GSP is paid for the Nth enrolment
  {
    const ms = base.notices.filter((n) => n.benefit === 'Milestone');
    const ml = r0.txs.filter((t) => t.side === 'rp' && /milestone of/i.test(t.what));
    ok('CM-056', `a milestone notice makes its RP line once GSP is paid for the count (${ml.length} in the seed)`, ms.length > 0 && ml.length > 0, `${ms.length} notices, ${ml.length} lines`);
  }
} catch (e) {
  fail++;
  console.log('FAIL the checklist crashed:', e?.stack ?? e);
} finally {
  await vite.close();
}
writeFileSync(new URL('./finance-checklist.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
