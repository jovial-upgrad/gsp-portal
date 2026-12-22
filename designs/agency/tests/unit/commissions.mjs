// Commissions (Jovial, 9 Nov): the engine works out every line from the seeded records only. Loads the prototype's
// modules with Vite (no browser), runs the engine over the seeded records on a fixed day, and checks the rules the
// PRD's Commissions tab sets.
//   cd designs/agency && npm run test:commissions
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync } from 'node:fs';
import * as legacy from './legacy-records.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const model = await vite.ssrLoadModule('/src/finance/commission/model.ts');
  const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const seed = await vite.ssrLoadModule('/src/finance/commission/seed.ts');
  const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const lines = await vite.ssrLoadModule('/src/finance/commission/lines.ts');
  const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
  const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
  const TODAY = '2026-11-09';
  const extra = store.enrolmentsOf(appsMod.sampleApplications(), studentsMod.sampleStudents(''));
  // as the portal keeps it: every line given its ID, and lines acted on kept as they were
  const state = engine.settleAll(seed.sampleComm(), store.ctxOf(TODAY), extra);
  const res = engine.compute(state, store.ctxOf(TODAY), extra);
  const uni = res.txs.filter((t) => t.side === 'uni');
  const rp = res.txs.filter((t) => t.side === 'rp');
  console.log(`${res.apps.length} enrolled applications, ${uni.length} University → GSP and ${rp.length} GSP → RP lines`);
  ok('there are lines on both sides', uni.length > 0 && rp.length > 0);
  ok('the prototype’s own enrolled applications are read', extra.filter((e) => !e.estimate).length === appsMod.sampleApplications().filter((a) => a.status === 'enrolled').length && extra.length >= 9 && extra.every((e) => res.byApp.has(e.app)), extra.map((e) => e.app).join());
  // 17 Nov: an application past Confirmation letter received, with its fee, is forecast: Expected lines, counted toward nothing
  const fc = extra.filter((e) => e.estimate);
  ok('17 Nov applications past Confirmation letter received are forecast, never ready to invoice', fc.every((e) => res.txs.filter((t) => t.app === e.app && t.side === 'uni').every((t) => t.forecast && !['Ready to invoice', 'Invoiced'].includes(t.status))), fc.map((e) => e.app).join());

  // every RP line has a matching university line, or comes from a notice (R862: a line added by hand with no application follows nothing)
  const orphan = rp.filter((t) => t.app && (t.matches ? !res.byId.has(t.matches) : !t.notice && !t.key.includes('|rp|ab:')));
  ok('every RP line has a matching university line, or is a notice’s or its agreement’s bonus', orphan.length === 0, orphan.map((t) => t.id).join());
  const wrongApp = rp.filter((t) => t.matches && res.byId.get(t.matches).app !== t.app);
  ok('a matching university line is on the same application', wrongApp.length === 0, wrongApp.map((t) => t.id).join());

  // an RP line isn't Ready to invoice (or later) before GSP has its university line's money (Paid, or Part paid: Q44)
  const LATER = ['Ready to request', 'Invoice pending', 'Invoice in review', 'Approved', 'Re-upload invoice', 'Paid'];
  const firstUni = (t) => res.byApp.get(t.app).uniItem.txs.find((x) => x.type === 'Course commission') ?? res.byApp.get(t.app).uniItem.txs[0];
  const early = rp.filter((t) => LATER.includes(t.status) && !['Paid', 'Part paid'].includes(t.matches ? res.byId.get(t.matches).status : firstUni(t)?.status));
  ok('no RP line is Ready to invoice before its university line is paid', early.length === 0, early.map((t) => `${t.id} ${t.status}`).join());
  // and once the university line is paid, the RP line moves on (unless held or paid)
  const stuck = rp.filter((t) => t.matches && res.byId.get(t.matches).status === 'Paid' && t.status === 'Expected');
  ok('an RP line whose university line is Paid is no longer Expected', stuck.length === 0, stuck.map((t) => t.id).join());

  // status groups cover every status, once each
  for (const side of model.SIDE_KEYS) {
    const all = model.STATUSES_OF[side];
    const grouped = model.GROUPS.flatMap((g) => g[side]);
    ok(`${side}: every status is in one status group`, all.every((s) => grouped.filter((x) => x === s).length === 1) && grouped.every((s) => all.includes(s)), all.filter((s) => !grouped.includes(s)).join());
  }
  const ungrouped = res.txs.filter((t) => !model.groupOf(t.side, t.status));
  ok('every line’s status is in a group', ungrouped.length === 0);

  // notice RPs only get notice bonuses
  const noticed = rp.filter((t) => t.notice);
  ok('the seed has notice bonuses', noticed.length > 0);
  // who a notice is for (10 Nov): its listed RPs, or (none listed) every RP in its sales regions; and only benefits that pay their own line
  const pricing = await vite.ssrLoadModule('/src/finance/commission/pricing.ts');
  const regionOf = new Map(store.ctxRps().map((r) => [r.id, r.region]));
  const forRp = (n, rpId) => (n.rps.length ? n.rps.includes(rpId) || (n.removed ?? []).some((x) => x.rp === rpId) : (n.regions ?? []).some((g) => g === regionOf.get(rpId) || pricing.regionCovers(state.settings, g, regionOf.get(rpId))));
  const OWN_LINE = ['Bonus per enrolment', 'Share plus amount per enrolment', 'Milestone', '% of tuition'];
  const strays = noticed.filter((t) => {
    const n = state.notices.find((x) => x.id === t.notice);
    return !n || !forRp(n, t.rp) || !OWN_LINE.includes(n.benefit);
  });
  ok('only a notice’s RPs get its bonus', strays.length === 0, strays.map((t) => `${t.id} ${t.rpName}`).join());
  const missing = rp.filter((t) => t.notice && !forRp(state.notices.find((n) => n.id === t.notice), t.rp));
  ok('no RP outside a notice gets its bonus', missing.length === 0);
  // Jovial, 13 Nov: a notice lists its RPs (no sales regions)
  // R423 (4 Dec): a notice is issued exactly when it names someone to get it; one with nobody waits for its RPs
  ok('every issued notice lists its RPs; one with none isn’t issued', state.notices.every((n) => !(n.regions ?? []).length && (n.rps.length > 0) === !!n.issued) && state.notices.some((n) => !n.rps.length && !n.issued));
  ok('the South Asia notice reaches its listed RPs', noticed.some((t) => t.notice === 'nt-south-asia-bonus'));

  // amounts stay in the university's currency (an RP's own bonuses, from a notice or its agreement, in theirs)
  const cur = res.txs.filter((t) => t.app && !(t.side === 'rp' && t.type === 'Bonus') && t.currency !== store.uniCurrency(t.uni));
  ok('every line is in its university’s currency', cur.length === 0, cur.map((t) => t.id).join());

  // a withdrawn student's later study periods are Not payable on both sides
  const gone = res.apps.filter((a) => a.withdrawn);
  ok('withdrawn applications make later periods Not payable', gone.length > 0 && gone.every((a) => a.uniItem.txs.filter((t) => t.trigger > a.withdrawn).every((t) => t.status === 'Not payable') && a.rpItem.txs.filter((t) => t.trigger > a.withdrawn).every((t) => t.status === 'Not payable')));

  // nothing derived is in the seed: no lines, statuses or amounts written by hand
  const seededKeys = Object.keys(state);
  ok('the seed holds records only (no lines, items or statuses)', !seededKeys.some((k) => /^(txs|lines|items|transactions|statuses)$/.test(k)));
  const ids = new Set(res.txs.map((t) => t.id));
  const actions = [...state.invoices, ...state.receipts, ...state.requests, ...state.rpInvoices, ...state.rpPayments].flatMap((a) => a.txs).concat(state.overrides.map((o) => o.tx));
  const dangling = actions.filter((t) => !ids.has(t));
  ok('every seeded action names a line the engine made', dangling.length === 0, [...new Set(dangling)].join());
  ok('the same records give the same lines', JSON.stringify(engine.compute(state, store.ctxOf(TODAY), extra).txs) === JSON.stringify(res.txs));
  ok('every status on the page is one the module lists', res.txs.every((t) => model.STATUSES_OF[t.side].includes(t.status)));

  // the export respects the filters
  const views = [
    lines.blankView('uni'),
    { ...lines.blankView('rp'), tab: 'invoiced' },
    { ...lines.blankView('uni'), who: ['coventry'], from: '2026-01-01', to: '2026-12-31' },
    { ...lines.blankView('rp'), types: ['Bonus'] },
    { ...lines.blankView('rp'), q: 'Simran' },
    { ...lines.blankView('uni'), statuses: ['Overdue'], regions: ['Vietnam'] },
    { ...lines.blankView('rp'), statuses: ['Not payable'] },
  ];
  for (const v of views) {
    const shown = lines.filterLines(res.txs, v);
    const csv = lines.csvRows(shown);
    const okRows = csv.length === shown.length + 1 && csv.slice(1).every((r, i) => r[0] === shown[i].id);
    const allMatch = shown.every((t) => t.side === v.side && (v.tab === 'all' || lines.quickOfTx(t) === v.tab) && (!v.from || t.due >= v.from) && (!v.to || t.due <= v.to) && (!v.types.length || v.types.includes(lines.typeOf(t))) && (!v.statuses.length || v.statuses.includes(t.status)) && (!v.who.length || v.who.includes(v.side === 'uni' ? t.uni : t.rp)));
    const none = res.txs.filter((t) => !shown.includes(t)).every((t) => lines.filterLines([t], v).length === 0);
    ok(`export respects the view: ${lines.viewText(v, (x) => x)}`, okRows && allMatch && none, `${shown.length} shown, ${csv.length - 1} exported`);
  }
  // Suman, 18 Nov (replaces 16 Nov): All shows the lines that count toward nothing too (marked on the page)
  ok('18 Nov All shows every line of its side, Not payable and Credited too', lines.filterLines(res.txs, views[0]).length === res.txs.filter((t) => t.side === views[0].side && (!views[0].from || t.due >= views[0].from)).length || views[0].q !== '' || views[0].who.length > 0);
  ok('a filtered export is smaller than the whole list', lines.filterLines(res.txs, views[2]).length < lines.filterLines(res.txs, views[0]).length);

  // tasks T80 and T81 come from the records, and closing them is saving the record
  const without = engine.rpsWithoutRecord(state, store.acceptedRps());
  // Jovial, 9 Dec (audit answers): every accepted RP has its record from the agreement it was sent on, so T80 is empty in
  // the seed; it still names an accepted RP whose record is taken away
  ok('9 Dec: every accepted RP has a record (T80 empty)', without.length === 0, without.map((r) => r.name).join());
  const acc = store.acceptedRps();
  ok('9 Dec: T80 still names an accepted RP with no record', engine.rpsWithoutRecord({ ...state, records: state.records.filter((x) => x.rp !== acc[0].id) }, acc).some((r) => r.id === acc[0].id));
  const noTerms = engine.unisWithoutTerms(state, store.ctxUnis());
  ok('some universities have no terms yet (T81)', noTerms.length > 0, noTerms.map((u) => u.name).join());
  // hard-coded scan: the pages take statuses, types and options from the model, never their own lists
  const dir = `${root}src/finance/commission/`;
  const pages = readdirSync(dir).filter((f) => f.endsWith('.tsx'));
  const statusWords = [...new Set([...model.UNI_STATUSES, ...model.RP_STATUSES])];
  const hard = pages.flatMap((f) => {
    const src = readFileSync(dir + f, 'utf8');
    const hits = [];
    statusWords.forEach((w) => new RegExp(`status\\s*[!=]==?\\s*'${w}'`).test(src) && hits.push(`${f}: compares a line's status to '${w}'`));
    if (/<option[^>]*>\s*[^<{\s]/.test(src)) hits.push(`${f}: an option written by hand`);
    statusWords.forEach((w) => new RegExp(`(includes|all)\\(\\[?'${w}'`).test(src) && hits.push(`${f}: '${w}' in a list`));
    return hits;
  });
  ok('hard-coded scan: no status lists or options written in the pages', hard.length === 0, hard.join('; '));
  // Tiers to unlock (Jovial, 18 Nov): a card for every tier with terms, even at 0; upcoming intakes; what each band is worth
  const tierUnis = new Set(state.terms.filter((t) => t.bands?.length).map((t) => t.uni));
  const tierCards = res.unlocks.filter((u) => u.kind === 'Tier' && u.who === 'university');
  ok('Tiers to unlock: every university tier has a card', [...tierUnis].every((id) => tierCards.some((u) => u.unis.includes(id))), [...tierUnis].filter((id) => !tierCards.some((u) => u.unis.includes(id))).join());
  {
    // a university with no one counted yet, given a tier: its card still shows, at 0, with what each band is worth
    const withTier = (t) => ({ ...state, terms: state.terms.map((x) => (x === t ? { ...t, bands: [{ from: 1, to: 9, pct: 15 }, { from: 10, to: null, pct: 20 }], countedPer: 'Calendar year' } : x)) });
    let zero;
    for (const t of state.terms.filter((x) => !x.bands?.length)) {
      const card = engine.compute(withTier(t), store.ctxOf(TODAY), extra).unlocks.find((u) => u.kind === 'Tier' && u.unis.includes(t.uni));
      if (card && card.count === 0) { zero = card; break; }
    }
    ok('Tiers to unlock: a tier with no one counted yet still shows (count 0)', !!zero && /10 more/.test(zero.bands[1].worth ?? ''), zero && JSON.stringify(zero.bands));
  }
  ok('Tiers to unlock: bands still to reach say what they are worth', res.unlocks.filter((u) => u.kind === 'Tier').every((u) => u.bands.filter((b) => b.more > 0 && !b.now && u.bands.indexOf(b) > u.bands.findIndex((x) => x.now)).every((b) => /more →/.test(b.worth ?? ''))));
  const retroCard = res.unlocks.find((u) => u.kind === 'Tier' && u.retro && u.count > 0 && u.bands.some((b) => b.worth));
  ok('Tiers to unlock: a retrospective tier prices the top-up on the counted students', !retroCard || retroCard.bands.some((b) => /retrospective top-up/.test(b.worth ?? '')), retroCard?.bands.map((b) => b.worth).join(' | '));
  {
    // Jovial, 30 Nov: % of tuition per university. The Waikato notice given Waikato's own 5% (its own 2% stays for others)
    const tl = (st) => engine.compute(st, store.ctxOf(TODAY), extra).txs.filter((t) => t.side === 'rp' && t.key.includes('|rp|tp:nt-waikato-tuition'));
    const base = tl(state);
    const per = { ...state, notices: state.notices.map((n) => (n.id === 'nt-waikato-tuition' ? { ...n, tuitionByUni: [{ uni: 'waikato', pct: 5 }] } : n)) };
    const own = tl(per);
    ok('% of tuition by university: the university’s own % is used in place of the notice’s', base.length > 0 && own.length === base.length && own.every((t, i) => Math.abs(t.amount - base[i].amount * 2.5) < 0.02 && /5% of the tuition fee/.test(t.what)), own.map((t) => `${t.amount} ${t.what}`).join(' | '));
    // Jovial, 16 Dec: another university's own % leaves this one on the notice's %; the per-university % wins only where it's set
    const other = tl({ ...state, notices: state.notices.map((n) => (n.id === 'nt-waikato-tuition' ? { ...n, tuitionByUni: [{ uni: 'coventry', pct: 9 }] } : n)) });
    ok('% of tuition by university: a university without its own % gets the notice’s %', other.length === base.length && other.every((t, i) => Math.abs(t.amount - base[i].amount) < 0.02), other.map((t) => `${t.amount} ${t.what}`).join(' | '));
    ok('% of tuition by university: tuitionPctAt reads the university’s own %, else the notice’s', model.tuitionPctAt({ tuitionPct: 6, tuitionByUni: [{ uni: 'coventry', pct: 10 }] }, 'coventry') === 10 && model.tuitionPctAt({ tuitionPct: 6, tuitionByUni: [{ uni: 'coventry', pct: 10 }] }, 'leeds') === 6);
    ok('% of tuition by university: the notice reads each university’s %', model.benefitText({ benefit: '% of tuition', tuitionPct: 6, tuitionByUni: [{ uni: 'coventry', pct: 10 }] }, store.uniName) === 'Coventry University 10% of the tuition fee; 6% at every other university');
    const seeded = state.notices.find((n) => n.id === 'nt-uk-tuition-2027');
    ok('% of tuition by university: seeded as a record, upcoming, so it makes no line yet', !!seeded && seeded.tuitionByUni.length === 2 && !res.txs.some((t) => t.notice === 'nt-uk-tuition-2027'));
  }
  {
    // Suman, 1 Dec: paid less, no more coming: the invoice is credited in full and the line invoiced again at what came in, Paid
    const r0 = engine.compute(engine.settleAll(store.commState(), store.ctxOf(), extra), store.ctxOf(), extra);
    // Jovial, 3 Dec (R281): an invoice already in an Export for Xero (an earlier month) still takes credit and re-invoice
    const t0 = r0.txs.find((t) => t.side === 'uni' && t.invoice && ['Invoiced', 'Overdue'].includes(t.status) && !t.adjusts && store.exportedTx(store.commState(), t.id) && r0.txs.some((x) => x.side === 'rp' && x.matches === t.id && x.amount > 0));
    ok('R281 credit path: the line is in an Export for Xero, so it takes the credit path', !!t0 && legacy.shortPathOf(store, t0.id) === 'credit');
    const rpBefore = r0.txs.find((x) => x.side === 'rp' && x.matches === t0.id && x.amount > 0);
    const got = Math.round(t0.amount * 60) / 100;
    const out = legacy.shortPayment(store, engine, [{ tx: t0.id, invoice: t0.invoice, uni: t0.uni, paid: got }], 'SPTEST-1', 'Paid on the university’s lower fee', '2026-12-01', 'Tester', t0.currency, extra);
    const r1 = engine.compute(engine.settleAll(store.commState(), store.ctxOf(), extra), store.ctxOf(), extra);
    const was = r1.byId.get(t0.id);
    const fresh = r1.txs.filter((t) => t.invoice === 'SPTEST-1');
    ok('paid less: the original is credited in full on CN-{invoice}', !!was?.credited && out.credits[0] === `CN-${t0.invoice}`, `${was?.status} ${was?.credited} ${out.credits}`);
    ok('paid less: a new invoice for what came in, recorded Paid', fresh.length === 1 && Math.abs(fresh[0].amount - got) < 0.01 && fresh[0].status === 'Paid', fresh.map((t) => `${t.id} ${t.amount} ${t.status}`).join());
    {
      // R282: the RP's share shrinks in proportion, and the working says why
      const rpNow = r1.txs.find((x) => x.side === 'rp' && x.matches === fresh[0]?.id && x.amount > 0);
      ok('R282 credit path: the RP’s line shrinks to 60% of what it was', !!rpNow && Math.abs(rpNow.amount - rpBefore.amount * 0.6) < 0.02, `${rpBefore?.amount} → ${rpNow?.amount}`);
      ok('R282 credit path: the RP line shows the working (reduced to 60% because the university paid …)', !!rpNow?.reduced && rpNow.reduced.pct === 60 && (rpNow.trace ?? []).some((x) => /Reduced to 60% because the university paid/.test(`${x.h} ${x.t}`)), JSON.stringify(rpNow?.reduced));
      ok('R281 credit path: the short payment is kept with its path, the credit note and the new invoice', (store.commState().shorts ?? []).some((x) => x.tx === t0.id && x.path === 'credit' && x.credit === `CN-${t0.invoice}` && x.reissue === 'SPTEST-1'));
      ok('R281 credit path: the new university line carries the short payment', fresh[0]?.shortPaid?.path === 'credit' && fresh[0]?.replaces === t0.id);
    }
    {
      // R281 (Jovial, 3 Dec): the same month (not in an Export for Xero yet): the invoiced line is edited down to what was paid, then Paid; no credit note
      const rA = engine.compute(engine.settleAll(store.commState(), store.ctxOf(), extra), store.ctxOf(), extra);
      // a line whose RP line has a notice line on top, so both shrink
      const onTop = (app) => rA.txs.some((x) => x.side === 'rp' && x.app === app && /\|rp\|(nt|tp):/.test(x.key) && x.amount > 0);
      const cand = rA.txs.filter((t) => t.side === 'uni' && t.status === 'Ready to invoice' && t.amount > 0 && !t.adjusts && t.type === 'Course commission' && rA.txs.some((x) => x.side === 'rp' && x.matches === t.id && x.amount > 0));
      const u = cand.find((t) => onTop(t.app) && /\|uni\|p1$/.test(t.key)) ?? cand[0];
      ok('R281 edit path: a Ready to invoice line to test', !!u, `${cand.length}`);
      if (u) {
        const no = store.raiseInvoice(u.uni, [u.id], 'Tester', 'SAME-1');
        const rB = engine.compute(engine.settleAll(store.commState(), store.ctxOf(), extra), store.ctxOf(), extra);
        const inv = rB.byId.get(u.id);
        const share0 = rB.txs.find((x) => x.side === 'rp' && x.matches === u.id && x.amount > 0);
        const top0 = rB.txs.filter((x) => x.side === 'rp' && x.app === u.app && /\|rp\|(nt|tp|ab):/.test(x.key) && x.amount > 0);
        // Jovial, 22 Dec (R860): the gate is on the page's actions (per line); the store raises it, and a line invoiced
        // counts as verified from then on
        ok('R860 an invoiced line counts as verified without a mark of its own', !(store.commState().verified ?? []).some((x) => x.tx === u.id) && inv.invoice === no && model.verifiedOf(store.commState(), inv)?.kept === true);
        ok('R281 edit path: a fresh invoice isn’t exported, so it takes the edit path', legacy.shortPathOf(store, u.id) === 'edit' && inv.invoice === no);
        const paidNow = Math.round(inv.amount * 80) / 100;
        const cns = (store.commState().credits ?? []).length;
        const outE = legacy.shortPayment(store, engine, [{ tx: u.id, invoice: no, uni: u.uni, paid: paidNow }], '', 'Lower fee on the statement', '2026-12-02', 'Tester', u.currency, extra);
        const rC = engine.compute(engine.settleAll(store.commState(), store.ctxOf(), extra), store.ctxOf(), extra);
        const after = rC.byId.get(u.id);
        ok('R281 edit path: the invoiced line is edited down to what was paid and is Paid', Math.abs(after.amount - paidNow) < 0.01 && after.status === 'Paid' && after.invoice === no && !after.credited, `${after.amount} ${after.status}`);
        ok('R281 edit path: no credit note, no new invoice', (store.commState().credits ?? []).length === cns && !outE.credits.length && !outE.invoice && outE.edited[0] === u.id && !rC.txs.some((x) => x.adjusts === u.id && x.side === 'uni'), JSON.stringify(outE) + rC.txs.filter((x) => x.adjusts === u.id).map((x) => x.id + ' ' + x.amount).join());
        ok('R281 edit path: the short payment is kept as the edit path', (store.commState().shorts ?? []).some((x) => x.tx === u.id && x.path === 'edit' && Math.abs(x.invoiced - inv.amount) < 0.01 && Math.abs(x.paid - paidNow) < 0.01));
        const share1 = rC.txs.find((x) => x.side === 'rp' && x.matches === u.id && x.amount > 0);
        ok('R282 edit path: the RP’s share shrinks to 80%', !!share1 && Math.abs(share1.amount - share0.amount * 0.8) < 0.02 && share1.reduced?.pct === 80, `${share0?.amount} → ${share1?.amount}`);
        ok('R282 edit path: the RP line’s working says why', (share1?.trace ?? []).some((x) => new RegExp(`Reduced to 80% because the university paid ${u.currency} [\\d,.]+ of ${u.currency} [\\d,.]+`).test(x.t)), (share1?.trace ?? []).map((x) => x.t).join(' | '));
        const top1 = rC.txs.filter((x) => x.side === 'rp' && x.app === u.app && /\|rp\|(nt|tp|ab):/.test(x.key) && x.amount > 0);
        if (top0.length) ok('R282 edit path: notice lines on top shrink by the same 80%', top1.length === top0.length && top1.every((x) => { const w = top0.find((y) => y.key === x.key); return w && Math.abs(x.amount - w.amount * 0.8) < 0.02 && x.reduced?.pct === 80; }), top1.map((x) => `${x.key} ${x.amount}`).join());
        else ok('R282 edit path: a sample with a notice line on top', false, 'none of the Ready to invoice lines has one');
      }
    }
    {
      // R282: the proportional shrink on its own (engine): a short payment record halves the RP's share and every notice line on top
      const base = engine.settleAll(seed.sampleComm(), store.ctxOf(TODAY), extra);
      const r = engine.compute(base, store.ctxOf(TODAY), extra);
      // study period 1's line (the notice line on top follows it), with its RP share line not kept yet
      const u1 = r.txs.find((x) => x.side === 'uni' && x.status === 'Ready to invoice' && /\|uni\|p1$/.test(x.key) && r.txs.some((y) => y.side === 'rp' && y.app === x.app && /\|rp\|(nt|tp):/.test(y.key) && y.amount > 0 && !y.frozen) && r.txs.some((y) => y.side === 'rp' && y.matches === x.id && !y.frozen && y.amount > 0));
      const app = u1?.app;
      ok('R282 engine: a sample with a share line and a notice line on top', !!u1);
      if (u1) {
        const half = { ...base, overrides: [...base.overrides, { id: 'ov-t', tx: u1.id, amount: u1.amount / 2, due: null, hold: false, reason: 'Paid less', by: 'T', at: 1, via: 'Edit amount' }], shorts: [{ id: 'sp-t', tx: u1.id, invoice: 'X', uni: u1.uni, invoiced: u1.amount, paid: u1.amount / 2, path: 'edit', reason: 'Lower fee', date: TODAY, by: 'T', at: 1 }] };
        const r2 = engine.compute(half, store.ctxOf(TODAY), extra);
        const pairs = r.txs.filter((x) => x.side === 'rp' && x.app === app && !x.frozen && x.amount > 0 && x.type !== 'Recovery' && (x.matches === u1.id || /\|rp\|(nt|tp|ab):/.test(x.key)));
        ok('R282 engine: the share line and the notice lines on top are all halved', pairs.length >= 2 && pairs.every((x) => { const y = r2.txs.find((z) => z.key === x.key || z.key === x.key); return y && Math.abs(y.amount - x.amount / 2) < 0.02 && y.reduced?.pct === 50; }), pairs.map((x) => `${x.key} ${x.amount} → ${r2.txs.find((z) => z.key === x.key)?.amount}`).join(' | '));
        ok('R282 engine: a milestone isn’t reduced', r2.txs.filter((x) => /\|rp\|ms:/.test(x.key)).every((x) => !x.reduced));
      }
    }
    // Finance, 1 Dec: calculation ID, promotion, transaction date and GST on every line, and in the CSV
    const uniL = res.txs.filter((t) => t.side === 'uni'), rpL = res.txs.filter((t) => t.side === 'rp');
    ok('1 Dec every line has a calculation ID (C-…)', res.txs.every((t) => /^C-[0-9A-Z]{7}$/.test(t.calc ?? '')), res.txs.filter((t) => !t.calc).map((t) => t.id).slice(0, 5).join());
    ok('1 Dec an RP line carries its university line’s calculation ID', rpL.filter((t) => t.matches).every((t) => t.calc === res.byId.get(t.matches).calc));
    const again = engine.compute(state, store.ctxOf(TODAY), extra);
    ok('1 Dec the calculation ID is the same each time the engine runs', again.txs.every((t) => res.byId.get(t.id)?.calc === t.calc));
    const promoLines = res.txs.filter((t) => t.promo);
    ok('1 Dec lines worked out on a promotion, additional commission or notice name it', promoLines.length > 0 && res.txs.filter((t) => ['Promotion', 'Additional commission'].includes(t.type) || t.notice).every((t) => !!t.promo), [...new Set(promoLines.map((t) => t.promo))].join(' | '));
    const pick = lines.promoOptions(res.txs, 'uni')[0] ?? lines.promoOptions(res.txs, 'rp')[0];
    const side = lines.promoOptions(res.txs, 'uni').length ? 'uni' : 'rp';
    const byPromo = lines.filterLines(res.txs, { ...lines.blankView(side), promos: [pick] });
    ok('1 Dec the Promotion filter shows only that promotion’s lines', byPromo.length > 0 && byPromo.every((t) => t.promo === pick), `${pick}: ${byPromo.length}`);
    const csv = lines.csvRows(uniL, state);
    const h = csv[0];
    const inv = uniL.find((t) => t.invoice && !t.reverses);
    const row = csv.find((r) => r[0] === inv?.id);
    ok('1 Dec the CSV has Calculation ID, Promotion, Course, Line date and GST', ['Calculation ID', 'Promotion', 'Course', 'Line date', 'GST'].every((c) => h.includes(c)) && !!row && row[h.indexOf('Line date')] === (inv.txDateSet || inv.trigger) /* Jovial, 17 Dec (U41): the line's date, its Invoice on date */ && row[h.indexOf('Calculation ID')] === inv.calc);
    const aud = uniL.find((t) => t.currency === 'AUD' && t.gst), other = uniL.find((t) => t.currency !== 'AUD');
    ok('1 Dec GST is its own figure on AUD lines, blank on others', !!aud && lines.gstOf(aud) === aud.gst && (!other || lines.gstOf(other) === ''), `${aud?.id} ${aud?.gst}`);
  }
  {
    // Jovial, 2 Dec: an estimate needs only the tuition fee; the rest is assumed and said so
    const A0 = await vite.ssrLoadModule('/src/data/applications.ts');
    const S0 = await vite.ssrLoadModule('/src/data/students.ts');
    const apps0 = A0.sampleApplications();
    const t0 = apps0.find((a) => a.courseId === 'deakin-5' && A0.STATUS_ORDER.indexOf(a.status) < A0.STATUS_ORDER.indexOf('acceptrec') && a.status !== 'closed') ?? apps0.find((a) => A0.STATUS_ORDER.indexOf(a.status) < A0.STATUS_ORDER.indexOf('acceptrec') && a.status !== 'closed');
    const mod0 = apps0.map((a) => (a.id === t0.id ? { ...a, status: 'acceptrec', fees: { tuition: 20000 }, linesBy: { by: 'Test', at: Date.now() } } : a));
    // 21 Dec (R840): no lines until Finance triggers them
    const unt = store.enrolmentsOf(apps0.map((a) => (a.id === t0.id ? { ...a, status: 'acceptrec', fees: { tuition: 20000 } } : a)), S0.sampleStudents(''));
    ok('21 Dec: at Confirmation letter received, no lines until Finance triggers them', !unt.some((e) => e.app === t0.id));
    const ex0 = store.enrolmentsOf(mod0, S0.sampleStudents(''));
    const r0 = engine.compute(engine.settleAll(state, store.ctxOf(TODAY), ex0), store.ctxOf(TODAY), ex0);
    const uni0 = r0.txs.filter((x) => x.app === t0.id && x.side === 'uni');
    ok('estimate from the tuition fee alone: university lines appear, Expected, as a forecast', uni0.length > 0 && uni0.every((x) => x.status === 'Expected' && x.forecast), `${uni0.length} lines`);
    ok('estimate says what it assumed', uni0.every((x) => (x.trace ?? []).some((st) => st.h === 'Estimate' && /no scholarship/.test(st.t))));
  }
  {
    // Jovial, 2 Dec: a notice's dates are when the application was created; regions and listed RPs together
    const uni0 = store.ctxUnis()[0];
    const base = { id: 'nt-x', name: 'x', doc: null, starts: '2026-01-01', ends: '2026-03-31', intakes: [], dests: [], unis: [], levels: [], benefit: 'Bonus per enrolment', amount: 100, share: null, bands: [], retro: false, rps: [], regions: [], removed: [], issued: { by: 't', at: 0 }, created: { by: 't', at: 0 }, updated: { by: 't', at: 0 } };
    const e = { app: 'A1', student: 's', rp: 'rp-x', course: 'c', intake: 'Jul 2026', enrolled: '2026-07-10', created: '2026-02-01' };
    const rpIndia = { region: 'India' };
    ok('notice dates: an application created inside counts though it enrols after', engine.noticeCovers({ ...base, rps: ['rp-x'] }, e, uni0, 'Postgraduate', rpIndia));
    ok('notice dates: an application created outside doesn’t, though it enrols inside', !engine.noticeCovers({ ...base, rps: ['rp-x'] }, { ...e, created: '2025-12-01', enrolled: '2026-02-01' }, uni0, 'Postgraduate', rpIndia));
    ok('notice dates: a commission-only record uses its enrolment day', engine.noticeCovers({ ...base, rps: ['rp-x'] }, { ...e, created: undefined, enrolled: '2026-02-01' }, uni0, 'Postgraduate', rpIndia));
    ok('who: a sales region covers an RP not listed, beside listed RPs', engine.noticeCovers({ ...base, rps: ['rp-other'], regions: ['India'] }, e, uni0, 'Postgraduate', rpIndia) && engine.noticeCovers({ ...base, rps: ['rp-x'], regions: ['Nepal'] }, e, uni0, 'Postgraduate', rpIndia) && !engine.noticeCovers({ ...base, rps: ['rp-other'], regions: ['Nepal'] }, e, uni0, 'Postgraduate', rpIndia));
    ok('no document type on notices or in Settings', state.notices.every((n) => !('docType' in n)) && !('docTypes' in state.settings));
    // Q13: before Request invoice the RP sees its first year's course commission, both semesters, not year 2
    const v = { kinds: [...model.RP_VIEW_KINDS], periods: 'First year' };
    const line = (year, period) => ({ type: 'Course commission', period, year, status: 'Expected' });
    ok('RP view First year: both of year 1’s semesters show as estimates', engine.rpSees(v, line(1, 1), []) && engine.rpSees(v, line(1, 2), []));
    ok('RP view First year: year 2 only once its invoice is asked for', !engine.rpSees(v, line(2, 3), []) && engine.rpSees(v, { ...line(2, 3), status: 'Invoice pending' }, []));
    ok('RP view First year is the default', state.settings.rpView.periods === 'First year');
  }
  {
    // Q10 (Jovial, 2 Dec): deferring closes the application as Deferred and starts a linked copy for the new intake;
    // the old one makes no estimate, the copy makes its own from the new intake
    const A1 = await vite.ssrLoadModule('/src/data/applications.ts');
    const S1 = await vite.ssrLoadModule('/src/data/students.ts');
    const apps1 = A1.sampleApplications().map((a) => (a.id === 'GSP-24102' ? { ...a, status: 'acceptrec', fees: { tuition: 20000 } } : a));
    const src = apps1.find((a) => a.id === 'GSP-24102');
    const later = A1.deferIntakes(src);
    ok('defer: an application with the university can be deferred, to a later intake of its course', A1.canDefer(src) && later.length > 0, later.map((i) => i.month).join(', '));
    const [old, copy] = A1.deferApplication(src, { id: A1.nextId(apps1), intake: later[0].month, reason: 'Next intake', by: 'Test', at: Date.now() });
    ok('defer: the old one closes as Deferred and links to the copy', old.status === 'closed' && old.end?.kind === 'Deferred' && old.deferredTo === copy.id && !A1.isOpen(old));
    ok('defer: the copy starts at Submitted to university for the new intake, linked back, documents kept, old dates gone', copy.status === A1.DEFER_RESTART && copy.intake === later[0].month && copy.deferredFrom === src.id && copy.files.length === src.files.length && copy.fees?.start === '' && !copy.offer && !copy.uniRef);
    const apps2 = [copy, ...apps1.map((a) => (a.id === old.id ? old : a))];
    // the copy reaches Confirmation letter received again later; until then it makes no estimate, like any application
    const apps3 = apps2.map((a) => (a.id === copy.id ? { ...a, status: 'acceptrec', linesBy: { by: 'Test', at: Date.now() } } : a));
    const ex3 = store.enrolmentsOf(apps3, S1.sampleStudents(''));
    const r3 = engine.compute(engine.settleAll(state, store.ctxOf(TODAY), ex3), store.ctxOf(TODAY), ex3);
    const oldLines = r3.txs.filter((x) => x.app === old.id && x.forecast && x.status !== 'Not payable');
    const newLines = r3.txs.filter((x) => x.app === copy.id && x.side === 'uni');
    ok('defer: the deferred application’s estimates are Not payable; the copy estimates from its own intake', !oldLines.length && newLines.length > 0 && newLines.every((x) => x.intake === later[0].month), `${oldLines.length} old, ${newLines.length} new`);
  }
  // the statuses seen in the seed, for a look
  const tally = {};
  res.txs.forEach((t) => (tally[`${t.side} ${t.status}`] = (tally[`${t.side} ${t.status}`] ?? 0) + 1));
  console.log(Object.entries(tally).map(([k, v]) => `${k}: ${v}`).join('; '));
} finally {
  await vite.close();
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
