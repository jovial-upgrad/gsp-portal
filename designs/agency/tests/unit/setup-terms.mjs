// University terms and IP terms, 2 Dec (Jovial, A1–A12): exceptions for students from some countries and some intakes,
// with their own tiers; tier bands paying a % or an amount; the cap over the whole course; Invoice on; conditions with
// "every level except" and course type; IP terms by version; Versions' words and diff; the invoice-window flag. Runs the
// engine over the seeded records (no browser).
//   cd designs/agency && node tests/unit/setup-terms.mjs
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || !more ? '' : `: ${more}`}`); };
try {
  const engine = await vite.ssrLoadModule('/src/finance/commission/engine.ts');
  const pricing = await vite.ssrLoadModule('/src/finance/commission/pricing.ts');
  const model = await vite.ssrLoadModule('/src/finance/commission/model.ts');
  const words = await vite.ssrLoadModule('/src/finance/commission/words.ts');
  const seed = await vite.ssrLoadModule('/src/finance/commission/seed.ts');
  const store = await vite.ssrLoadModule('/src/finance/commission/store.ts');
  const appsMod = await vite.ssrLoadModule('/src/data/applications.ts');
  const studentsMod = await vite.ssrLoadModule('/src/data/students.ts');
  const TODAY = '2026-12-02';
  const ctx = store.ctxOf(TODAY);
  const extra = store.enrolmentsOf(appsMod.sampleApplications(), studentsMod.sampleStudents(''));
  const run = (s) => engine.compute(engine.settleAll(s, ctx, extra), ctx, extra);
  const base = seed.sampleComm();
  const S = base.settings;
  const res = run(base);

  /* ---------- pure rules ---------- */
  const who = { level: 'Undergraduate', course: 'Nursing', nationality: 'India', start: '2027-02-15', mode: 'Full time' };
  const row = (r) => ({ ...r, src: 'row', idx: 1 });
  const someRegion = Object.keys(S.regionGroups).find((k) => S.regionGroups[k].includes('India'));
  ok('A3: an exception for several countries covers a student from any of them', pricing.rowCovers({ regions: ['Nepal', 'India'], pct: 20, amt: null }, who, S) && !pricing.rowCovers({ regions: ['Nepal', 'Vietnam'], pct: 20, amt: null }, who, S));
  ok('A3: a region from Settings covers its countries', !someRegion || pricing.rowCovers({ regions: [someRegion], pct: 20, amt: null }, who, S));
  ok('A2: an exception for some intakes covers a student starting in one of them', pricing.rowCovers({ intakes: ['2027-02', '2027-07'], pct: 20, amt: null }, who, S) && !pricing.rowCovers({ intakes: ['2027-07'], pct: 20, amt: null }, who, S));
  ok('A2: an exception has no study period any more (the form doesn’t offer one); old rows still read', !pricing.rowLabel(row({ intakes: ['2027-02'], pct: 20, amt: null }), 'AUD').includes('study period'));
  const picked = pricing.pickRate({ rates: { 'Undergraduate': 15 }, fixed: {}, rateRows: [{ regions: ['India'], pct: 18, amt: null }, { regions: ['India'], course: 'Nursing', pct: 22, amt: null }] }, who, 1, S);
  ok('the most specific exception wins', JSON.stringify(picked).includes('22'), JSON.stringify(picked).slice(0, 200));
  ok('A12: “every level except” leaves out the levels named', !pricing.condTest({ notLevels: ['English'] }, who, S).length && pricing.condTest({ notLevels: ['Undergraduate'] }, who, S).length > 0);
  // Jovial, 15 Dec 10:09: a pathway is a course whose study mode is Pathway, never a level
  ok('a study mode condition', !pricing.condTest({ modes: ['Full time'] }, who, S).length && pricing.condTest({ modes: ['Pathway'] }, who, S).length > 0 && !pricing.condTest({ modes: ['Pathway'] }, { ...who, level: 'English', mode: 'Pathway' }, S).length);
  ok('a course type saved earlier reads the study mode', !pricing.condTest({ courseTypes: ['Direct entry'] }, who, S).length && pricing.condTest({ courseTypes: ['Pathway'] }, who, S).length > 0);
  ok('A12: course types are a list in the model, not in a form', Array.isArray(model.COURSE_TYPES) && model.COURSE_TYPES.length >= 2);
  ok('A4: a band can pay an amount', pricing.bandValue({ from: 1, to: null, pct: 0, amt: 500 }, 'AUD').includes('500') && pricing.bandValue({ from: 1, to: null, pct: 12 }, 'AUD').includes('12%'));
  ok('A4: bands paying amounts are valid', !(await vite.ssrLoadModule('/src/finance/commission/parts.tsx')).bandsError([{ from: 1, to: 10, pct: 0, amt: 300 }, { from: 11, to: null, pct: 14 }]));
  ok('A6: Chargeable for no longer offers Fees up to', !model.CHARGE_CHOICES.some((x) => x.label === 'Fees up to') && model.CHARGE_CHOICES.length === model.CHARGE_UNITS.length - 1);
  const census = '2027-03-31';
  const q = { k: 1, start: '2027-02-15', date: census };
  const e = { enrolled: '2027-01-20', fees: { census: [census], paid: ['2027-02-01'] } };
  ok('A7: Invoice on Course start, plus 2 weeks', pricing.invoiceDay({ invoiceOn: 'Course start', invoiceWeeks: 2 }, e, q, census, S).day === '2027-03-01');
  ok('A7: Invoice on Census date', pricing.invoiceDay({ invoiceOn: 'Census date', invoiceWeeks: 0 }, e, q, census, S).day === census);
  ok('A7: Invoice on Fees paid', pricing.invoiceDay({ invoiceOn: 'Fees paid', invoiceWeeks: 0 }, e, q, census, S).day === '2027-02-01');
  ok('A7: Invoice on Enrolment confirmed', pricing.invoiceDay({ invoiceOn: 'Enrolment confirmed', invoiceWeeks: 1 }, e, q, census, S).day === '2027-01-27');
  ok('A7: the choices are the model’s list', model.INVOICE_ON.join() === 'Census date,Course start,Enrolment confirmed,Fees paid');

  /* ---------- the engine ---------- */
  const uniLines = (r, uni) => r.txs.filter((t) => t.side === 'uni' && t.uni === uni);
  const busiest = [...new Set(res.txs.filter((t) => t.side === 'uni' && t.type === 'Course commission' && !t.frozen && t.status !== 'Paid').map((t) => t.uni))]
    .map((u) => [u, res.txs.filter((t) => t.uni === u && t.side === 'uni' && t.type === 'Course commission' && !t.frozen).length])
    .sort((a, b) => b[1] - a[1])[0]?.[0];
  ok('a university with lines to test on', !!busiest);
  const T0 = base.terms.find((t) => t.uni === busiest);
  const withTerms = (patch) => ({ ...base, terms: base.terms.map((t) => (t.uni === busiest ? { ...t, ...patch } : t)) });

  // A5: the cap is the whole commission per student, over every year
  const capped = run(withTerms({ cap: 100 }));
  const perApp = new Map();
  for (const t of uniLines(capped, busiest).filter((t) => ['Course commission', 'Tier bonus'].includes(t.type) && !t.frozen && t.status !== 'Paid' && !t.invoice)) perApp.set(t.app, (perApp.get(t.app) ?? 0) + t.amount);
  ok('A5: no student’s course commission and Tier bonus, all years, is over the cap', perApp.size > 0 && [...perApp.values()].every((x) => x <= 100.01), [...perApp.entries()].slice(0, 3).join(' '));
  ok('A5: the trace says the cap covers the whole course', capped.txs.some((t) => (t.trace ?? []).some((s) => /cap/i.test(s.h) && /course/i.test(s.t))));
  // Jovial, 18 Dec: the cap fills the lines in order; once used up the rest are 0 and stay
  {
    const byApp = new Map();
    for (const t of uniLines(capped, busiest).filter((t) => t.type === 'Course commission' && !t.frozen && !t.invoice && t.period != null)) byApp.set(t.app, [...(byApp.get(t.app) ?? []), t]);
    const multi = [...byApp.values()].find((ls) => ls.length > 1 && ls.some((t) => t.amount === 0));
    ok('18 Dec: a capped student keeps its later lines at 0 (cap reached)', !!multi && multi.some((t) => /cap reached/.test(t.what)));
    const sorted = multi ? [...multi].sort((a, b) => (a.trigger ?? '').localeCompare(b.trigger ?? '')) : [];
    ok('18 Dec: the cap fills the earliest line first', sorted.length > 1 && sorted[0].amount > 0 && sorted[sorted.length - 1].amount === 0);
  }
  const addlBefore = uniLines(res, busiest).filter((t) => t.type === 'Additional commission').reduce((a, t) => a + t.amount, 0);
  const addlAfter = uniLines(capped, busiest).filter((t) => t.type === 'Additional commission').reduce((a, t) => a + t.amount, 0);
  ok('A5: additional commission isn’t capped', Math.abs(addlBefore - addlAfter) < 0.01);

  // A7: Invoice on moves the line's invoice date and Ready to invoice
  const inv = run(withTerms({ invoiceOn: 'Course start', invoiceWeeks: 3 }));
  const invLines = uniLines(inv, busiest).filter((t) => t.type === 'Course commission' && !t.frozen);
  ok('A7: course lines carry an invoice date from Invoice on', invLines.length > 0 && invLines.every((t) => t.invoiceFrom === undefined || /^\d{4}-\d{2}-\d{2}$/.test(t.invoiceFrom) || t.invoiceFrom === ''), invLines.slice(0, 2).map((t) => t.invoiceFrom).join());
  ok('A7: the trace names Invoice on', invLines.some((t) => (t.trace ?? []).some((s) => s.h === 'Invoice on')));
  ok('A7: a line isn’t Ready to invoice before its invoice date', inv.txs.filter((t) => t.invoiceFrom && t.invoiceFrom > TODAY).every((t) => t.status !== model.READY_UNI));
  ok('A7: without Invoice on, lines are as before', JSON.stringify(uniLines(res, busiest).map((t) => [t.key, t.amount, t.status])) === JSON.stringify(uniLines(run(withTerms({ invoiceOn: null })), busiest).map((t) => [t.key, t.amount, t.status])));

  // A4: an exception with its own tiers
  const nat = res.apps.find((a) => a.uni === busiest)?.nationality ?? extra.find((x) => x.uni === busiest)?.nationality;
  const tiered = run(withTerms({ rateRows: [...T0.rateRows, { regions: [nat ?? 'India'], pct: null, amt: null, bands: [{ from: 1, to: null, pct: 31 }] }] }));
  ok('A4: an exception’s own tiers price its students', tiered.txs.some((t) => t.uni === busiest && (t.trace ?? []).some((s) => s.h === 'Rate row tiers')), nat);
  // A4: a university band paying an amount
  const amtBands = run(withTerms({ bands: [{ from: 1, to: null, pct: 0, amt: 777 }] }));
  ok('A4: a tier band paying an amount gives the student that amount', uniLines(amtBands, busiest).some((t) => (t.trace ?? []).some((s) => /777/.test(s.t))));

  // A10: the invoice-window flag
  const soon = res.txs.filter((t) => t.claimSoon);
  const near = (t) => t.claimEnds && !t.claimLapsed && pricing.plusDays(TODAY, ctx.claimWarnDays) >= t.claimEnds;
  ok('A10: lines near the invoice window’s end are flagged, by Settings’ days', soon.every(near) && res.txs.filter((t) => t.side === 'uni' && near(t)).every((t) => t.claimSoon), `${soon.length} flagged`);
  ok('A10: the warning days are work rule T105’s (one number for the flag and the task)', typeof ctx.claimWarnDays === 'number');
  const work = await vite.ssrLoadModule('/src/finance/commission/work.ts');
  const t105 = work.commHits(model.COMM_RULES.window, engine.settleAll(base, ctx, extra), appsMod.sampleApplications(), studentsMod.sampleStudents(''), TODAY);
  ok('A10: T105’s tasks are the flagged lines', t105.every((h) => (h.lines ?? h.apps ?? []).length >= 0) && (soon.filter((t) => [...model.ACTION_FROM.raise, 'Expected'].includes(t.status)).length > 0) === (t105.length > 0), `${soon.length} flagged, ${t105.length} tasks`);

  /* ---------- IP terms by version ---------- */
  const g0 = base.groups[0];
  if (g0) {
    const mine = res.txs.filter((t) => t.type === 'IP commission' && g0.members.includes(t.uni));
    const earlier = { ...g0, bands: g0.bands.length ? g0.bands.map((b) => ({ ...b, pct: b.pct + 5 })) : [{ from: 1, to: null, pct: 9 }], until: '2099-01-01' };
    const v2 = run({ ...base, groups: base.groups.map((g) => (g.id === g0.id ? { ...g, earlier: [earlier] } : g)) });
    const theirs = v2.txs.filter((t) => t.type === 'IP commission' && g0.members.includes(t.uni));
    ok('A11: an IP’s earlier version prices the intakes before its end', theirs.length > 0 && JSON.stringify(theirs.map((t) => t.amount)) !== JSON.stringify(mine.map((t) => t.amount)), `${mine.length} → ${theirs.length}`);
    let st;
    store.saveGroup({ ...g0, notes: 'v2' }, 'Test', '2027-01-01');
    store.setComm((s) => ((st = s), s));
    const saved = st.groups.find((g) => g.id === g0.id);
    ok('A11: saving IP terms keeps the version before, until the new one’s date', saved.earlier?.length === 1 && saved.earlier[0].until === '2027-01-01' && saved.earlier[0].notes === g0.notes && !!saved.earlier[0].saved);
  }

  /* ---------- Versions: words and what changed ---------- */
  const T = base.terms[0];
  const w1 = words.termsWords(T, 'AUD');
  const w2 = words.termsWords({ ...T, cap: 9999, payDays: T.payDays + 1 }, 'AUD');
  const d = words.diffWords(w1, w2);
  ok('Versions: what changed lists only the fields that changed', d.length === 2 && d.some((x) => x.label === 'Cap per student') && d.some((x) => x.label === 'Pay within'), d.map((x) => x.label).join());
  const vs = words.versionsOf({ a: 3 }, [{ a: 2, until: '2026-07-01' }, { a: 1, until: '2026-01-01' }]);
  ok('Versions: oldest first, each from the last one’s end, the current open-ended', vs.length === 3 && vs[0].body.a === 1 && vs[0].from === null && vs[1].from === '2026-01-01' && vs[2].from === '2026-07-01' && vs[2].until === null);
  const mpv = words.versionsOf({ x: 2 }, [{ x: 1, from: '2026-03-01', until: '2026-06-01' }], '2026-06-01');
  ok('Versions: an MP’s versions keep their own From', mpv[0].from === '2026-03-01' && mpv[1].from === '2026-06-01');

  /* ---------- QA r3: one version rule (B1, B2, B3, #13, S10–S12) ---------- */
  const recs = await vite.ssrLoadModule('/src/institution/data/records.ts');
  const today = recs.todayIso();
  const plus = (n) => pricing.plusDays(today, n);
  // B2: the day a new version starts
  const nvToday = words.nextVersion({ latest: today, count: 2, today, backdate: true });
  ok('B2: a version saved today can be replaced today: the default day is valid', nvToday.initial === today && nvToday.error(today) === null && nvToday.replaces(today) && nvToday.number(today) === 2);
  ok('B2: and its hint says so', /Replaces version 2/.test(nvToday.hint(today)));
  const nvPast = words.nextVersion({ latest: plus(-30), count: 2, today, backdate: true });
  ok('B2: a version that has run can’t be replaced: its own day is refused, the day after is fine', !!nvPast.error(plus(-30)) && nvPast.error(plus(-29)) === null && !nvPast.replaces(plus(-30)) && nvPast.initial === today && nvPast.error(nvPast.initial) === null);
  const nvFuture = words.nextVersion({ latest: plus(1), count: 3, today, backdate: true });
  ok('B2: with a version from tomorrow, the default is tomorrow (it replaces it); today is refused, with the reason', nvFuture.initial === plus(1) && nvFuture.error(nvFuture.initial) === null && nvFuture.replaces(plus(1)) && /starts on/.test(nvFuture.error(today) ?? ''));
  const nvMp = words.nextVersion({ latest: plus(-60), count: 1, today, backdate: false });
  ok('B2: MP terms: today is the default and valid; yesterday is refused as back-dating', nvMp.initial === today && nvMp.error(today) === null && /back-dated/.test(nvMp.error(plus(-1)) ?? ''));
  for (const nv of [nvToday, nvPast, nvFuture, nvMp]) ok(`B2: the default day passes its own check (latest ${nv.earliest || 'none'})`, nv.error(nv.initial) === null);

  // B3: in force today, never a version that starts later
  const three = words.versionsOf({ v: 3 }, [{ v: 1, until: plus(-10) }, { v: 2, until: plus(1) }]);
  ok('B3: the version in force today is the one that started on or before today', words.versionNow(three, today)?.body.v === 2);
  ok('B3: a version from tomorrow is upcoming, not in force', words.versionState(three[2], today) === 'upcoming' && words.versionsUpcoming(three, today).map((v) => v.body.v).join() === '3');
  ok('B3: a version that has stopped is past', words.versionState(three[0], today) === 'past');
  ok('B3: a version that starts today is in force today', words.versionState({ from: today, until: null }, today) === 'now');
  const mpFirst = words.versionsOf({ s: 2 }, [{ s: 1, from: plus(-100), until: plus(1) }], plus(1));
  ok('B3: an MP’s terms today are the version in force, with its own From', words.versionNow(mpFirst, today)?.body.s === 1 && words.versionNow(mpFirst, today)?.from === plus(-100));

  // B1 and B2 through the store: a same-day version is replaced, and going back to the one before withdraws it
  const getState = () => { let x; store.setComm((s) => ((x = s), s)); return x; };
  const uniT = getState().terms.find((t) => !t.invoiceOn && t.earlier.length === 0) ?? getState().terms[0];
  const { created: _c1, updated: _u1, earlier: _e1, ...v1 } = uniT;
  store.saveTerms({ ...v1, invoiceOn: 'Census date', invoiceWeeks: 2, payDays: v1.payDays + 1 }, 'Test', today);
  let now = getState().terms.find((t) => t.uni === uniT.uni);
  ok('B1: saving from today makes version 2, version 1 kept until today', now.earlier.length === uniT.earlier.length + 1 && now.invoiceOn === 'Census date' && now.earlier.at(-1).until === today);
  store.saveTerms({ ...v1, invoiceOn: 'Census date', invoiceWeeks: 2, payDays: v1.payDays + 2 }, 'Test', today);
  now = getState().terms.find((t) => t.uni === uniT.uni);
  ok('B2: saving again for today replaces version 2 (no version that runs no days)', now.earlier.length === uniT.earlier.length + 1 && now.payDays === v1.payDays + 2);
  const restored = now.earlier.at(-1);
  const { until: _un, saved: _sv, ...restoredBody } = restored;
  store.saveTerms({ ...restoredBody, uni: uniT.uni }, 'Test', today);
  now = getState().terms.find((t) => t.uni === uniT.uni);
  ok('B1: restoring version 1 for today withdraws version 2: version 1 runs on, every field as it was', now.earlier.length === uniT.earlier.length && words.sameBody(restoredBody, (({ uni, created, updated, earlier, ...b }) => b)(now)) && (now.invoiceOn ?? null) === (uniT.invoiceOn ?? null) && now.payDays === uniT.payDays);
  ok('B1: Invoice on is part of what a version restores', words.diffWords(words.termsWords(uniT, 'AUD'), words.termsWords(now, 'AUD')).length === 0);
  ok('B2: the log says which version was withdrawn', getState().logs.some((l) => /withdrawn/.test(l.text) && l.uni === uniT.uni));

  // B1: an agreement's earlier version keeps every field (Retrospective at the top band, the academic year's month)
  const ag0 = getState().agreements[0];
  store.saveAgreement({ ...ag0, retroTop: true, yearStart: 7 }, 'Test', today);
  store.saveAgreement({ ...getState().agreements.find((a) => a.id === ag0.id), retroTop: false, payDays: ag0.payDays + 3 }, 'Test', plus(2));
  const agNow = getState().agreements.find((a) => a.id === ag0.id);
  const kept = agNow.earlier.at(-1);
  ok('B1: an agreement’s earlier version keeps every field an edit can change', kept.retroTop === true && kept.yearStart === 7 && kept.until === plus(2), JSON.stringify(kept).slice(0, 160));
  // MP terms: same-day replace
  const mp0 = getState().mpTerms?.[0];
  if (mp0) {
    const { id: _mi, created: _mc, updated: _mu, earlier: _me, ...mpBody } = mp0;
    store.saveMpTerms({ ...mpBody, share: mp0.share + 1, from: today }, 'Test');
    store.saveMpTerms({ ...mpBody, share: mp0.share + 2, from: today }, 'Test');
    const m1 = getState().mpTerms.find((x) => x.mp === mp0.mp);
    ok('B2: MP terms saved twice for today: the second replaces the first', m1.earlier.length === mp0.earlier.length + 1 && m1.share === mp0.share + 2 && m1.from === today);
    store.saveMpTerms({ ...mpBody, from: today }, 'Test');
    const m2 = getState().mpTerms.find((x) => x.mp === mp0.mp);
    ok('B2: and back to the version before withdraws it, with that version’s own From', m2.earlier.length === mp0.earlier.length && m2.share === mp0.share && m2.from === mp0.from);
  }

  // #13: the RP terms the engine used for an enrolment, only the notices that cover it
  const withUsed = res.apps.filter((a) => a.rpUsed);
  ok('#13: every application carries the RP terms the engine used', withUsed.length === res.apps.length && withUsed.length > 0);
  const uniById = new Map(ctx.unis.map((u) => [u.id, u]));
  const wrongDest = withUsed.flatMap((a) => a.rpUsed.notices.map((id) => base.notices.find((n) => n.id === id)).filter((n) => n && n.dests.length && !n.dests.includes(uniById.get(a.uni)?.country)).map((n) => `${a.app}: ${n.name}`));
  ok('#13: no notice is listed for a student outside its destinations', wrongDest.length === 0, wrongDest.slice(0, 3).join('; '));
  ok('#13: no notice that isn’t issued is listed', withUsed.every((a) => a.rpUsed.notices.every((id) => base.notices.find((n) => n.id === id)?.issued)));
  ok('#13: the agreement’s start is on or before the intake start the engine went by', withUsed.every((a) => !a.rpUsed.agreementFrom || a.rpUsed.agreementFrom <= a.rpUsed.day));
  const usedNotice = res.txs.filter((t) => t.notice && t.side === 'rp');
  ok('#13: a notice used on a line is one that covers its enrolment', usedNotice.every((t) => { const a = res.byApp.get(t.app); return !a?.rpUsed || a.rpUsed.notices.includes(t.notice) || a.rpUsed.mpNotices.includes(t.notice); }), usedNotice.slice(0, 2).map((t) => t.id).join());

  // S10–S12, P3: one wording
  ok('S10: IP Versions use the IP editor’s names', words.groupWords({ members: [], bands: [], countedPer: 'Calendar year', tierRetro: false, tierPerCountry: false, tierLevels: [], bandBonuses: [], bonus: [], notes: '' }, 'AUD', (x) => x).map(([k]) => k).join('|').includes('IP tier|Band bonuses|Extra commission'));
  ok('S11: the confirm and the Working call an exception an Exception', /^Exception 1:/.test(pricing.rowLabel({ regions: ['India'], pct: 20, amt: null, src: 'row', idx: 1 }, 'AUD')));
  const ed = await vite.ssrLoadModule('/src/finance/commission/editors.tsx');
  const grp = Object.keys(S.regionGroups).find((k) => S.regionGroups[k].length > 1);
  ok('S11: a region and its own countries aren’t kept together', !grp || ed.pruneRegions([grp, S.regionGroups[grp][0], 'Atlantis'], S.regionGroups).join() === `${grp},Atlantis`);
  const oFrom = ed.condOpts(null, model.COMM_LEVELS, S.regionGroups, today, today);
  ok('S11: an edited version doesn’t offer intakes before its day', oFrom.intakes.every((x) => x.value >= today.slice(0, 7)) && ed.condOpts(null, model.COMM_LEVELS, S.regionGroups, today).intakes.some((x) => x.value < today.slice(0, 7)));
  ok('S12: a band paid as an amount says it’s per student', /AUD 2,500 a student/.test(model.bandsText([{ from: 11, to: null, pct: 0, amt: 2500 }], '%', 'AUD')));
  ok('P3: chargeable for 1 year, not 1 years', words.chargeText({ unit: 'Years', n: 1 }, 'AUD') === '1 year' && words.chargeText({ unit: 'Semesters', n: 3 }, 'AUD') === '3 semesters');

  /* ---------- nothing hard-coded in the new screens ---------- */
  const files = ['TermsEditor.tsx', 'layout.tsx', 'Versions.tsx', 'words.ts', 'MpTerms.tsx'].map((f) => [f, readFileSync(`${root}/src/finance/commission/${f}`, 'utf8')]);
  for (const [f, src] of files) {
    const lists = src.match(/\[\s*'[^']+'\s*,\s*'[^']+'[^\]]*\]/g) ?? [];
    ok(`${f}: no fixed list of options`, !/<option[^>]*>[A-Z][^<{]/.test(src) && lists.length === 0, lists.slice(0, 2).join(' '));
  }
  ok('A1: no contract upload in University terms', !/FilePick/.test(files[0][1]));
} catch (e) {
  fail++;
  console.log('FAIL threw:', e.stack || e.message);
} finally {
  await vite.close();
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
