import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/Button';
import { recoveryLeft } from './lines';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { Checkbox, Field, SelectInput, TextInput } from '../../components/forms';
import { PageHead, RecordTabs, Toast } from '../../institution/records/parts';
import { PreviewSheet } from '../../components/DocView';
import { todayIso } from '../../institution/data/records';
import type { Application } from '../../data/applications';
import type { Student } from '../../data/students';
import { HOME_RP } from '../../gsp/rps';
import { ESTIMATE, FilePick, InvoiceSheet, StatusPill, isEstimate, reducedWords, rpWhen, useCommNav } from './parts';
import { addDays, bandStanding, rpToSend, setOff, sumBy, totalsText, type RpStanding, type Tx } from './engine';
import { debitNote, rpInvoice, type InvoiceDoc } from './invoice';
import { ctxOf, ctxRps, enrolmentsOf, mpName, rpsOfMp, uniName, uploadRpInvoice, useComm, useEarnAs, useLines } from './store';
import { mpTermsOn } from './engine';
import { MP_MODEL_LABEL } from './model';
import { sampleMps } from '../../rpops/records/masters';
import { paidThroughMp } from './mp';
import { benefitText, GROUPS, RECOVERED, RP_INVOICE_STATES, SENT_BACK, IN_REVIEW, READY_RP, TO_INVOICE, dayText, groupOf, money, pct, recordClass, rpLabel, type FileRef, type RpInvoice } from './model';
import '../../institution/work/work.css';
import './earnings-n.css';

/**
 * Earnings, RP side (Jovial, 9 Nov; redesigned 11 Nov from Deepesh's review): what the RP earns, in the university's
 * currency, from the lines it's shown (its What the RP sees).
 * - **Quarters**: paid last quarter; this quarter, paid so far and still due; next quarter, expected (GSP's financial
 *   year quarters, Settings' financial year start).
 * - **Month by month / quarter by quarter**: paid (by the day GSP paid) and expected (by the due date), in one currency
 *   at a time when there are several.
 * - **What the next enrolments unlock** (Jovial, 13 Nov): its agreement's bands and bonuses at an enrolment number.
 *   (Still to come, later Coming to you, was dropped the same day: Jovial didn't need it.)
 * - **Applications**: one card each, "x of y paid", what's next; picking one narrows the lines to it.
 * - **Invoices to send** (the lines GSP asked for, with recoveries set against them, R106) and **Commission lines**
 *   with filters. No payment details: GSP and the RP exchange them by email (Q45).
 */
export function Earnings({ agency, me, apps, students, mp: mpId, openApp: openAppProp, start }: { agency: string; me: string; apps: Application[]; students: Student[]; /** Jovial, 21 Dec (R751): a Master Partner's own Commission page, the same page as the RP's (Nesil's). */ mp?: string; /** Opens an application in the portal the page is in (Open application on a student card). */ openApp?: (id: string) => void; /** Where to open (Home's tiles): a tab and a status group. */ start?: { tab?: 'overview' | 'send' | 'lines'; group?: string } }) {
  const s = useComm();
  const res = useLines(apps, students);
  const as = useEarnAs();
  const rp0 = (as && ctxRps().find((r) => r.id === as)) || ctxRps().find((r) => r.name === agency) || ctxRps().find((r) => r.name === HOME_RP) || ctxRps()[0];
  // R751: a Master Partner reads the page as the party GSP pays: its name, code and place from its record
  const mpRec = mpId ? sampleMps().find((m) => m.id === mpId) : undefined;
  const rp: typeof rp0 = mpId ? ({ ...rp0, id: mpId, name: mpName(mpId), code: mpRec?.code ?? '', country: mpRec?.countries[0] ?? '', state: mpRec?.states[0] ?? '', city: mpRec?.cities[0] ?? '', region: '' } as typeof rp0) : rp0;
  const mpOn = mpId ? mpTermsOn(s, { mp: mpId }, todayIso()) : undefined;
  const myRps = mpId ? rpsOfMp(mpId) : [];
  // S15: the page names the agency as it's signed in (Jovial, 3 Dec: the test account is the prototype's own RP, so one
  // name everywhere); Finance previewing another RP's Earnings sees that RP's name
  const rpShown = mpId ? rp.name : as ? rp.name : agency || rp.name;
  const viaMp = mpId ? null : paidThroughMp(s, ctxOf(), rp.id);
  // R751 (Q-RPMP2): a Master Partner's lines are the ones GSP pays it (t.mp): on "Only MP" terms its RPs' commission, on
  // "Both MP & RP" its own lines at its %
  const mine = useMemo(() => res.txs.filter((t) => t.side === 'rp' && (mpId ? t.mp === mpId : t.rp === rp.id) && t.rpSees !== false).sort((a, b) => b.due.localeCompare(a.due)), [res, rp.id, mpId]);

  const [upload, setUpload] = useState(false);
  const [doc, setDoc] = useState<InvoiceDoc | null>(null);
  const [msg, setMsg] = useState<{ text: string; key: number } | null>(null);
  const [scale, setScale] = useState<'month' | 'quarter'>('month');
  const [focusApp, setFocusApp] = useState('');
  const [fUni, setFUni] = useState('');
  const [fGroup, setFGroup] = useState(start?.group ?? '');
  // R751: a Master Partner filters by its RPs
  const [fRp, setFRp] = useState('');
  const [q, setQ] = useState('');
  const say = (text: string) => setMsg({ text, key: Date.now() });
  const today = todayIso();
  const paidOn = new Map(s.rpPayments.flatMap((p) => p.txs.map((t) => [t, p.date] as const)));
  const paidRef = new Map(s.rpPayments.flatMap((p) => (p.ref ? p.txs.map((t) => [t, p.ref!] as const) : [])));
  const live = mine.filter((t) => groupOf('rp', t.status) !== 'none');
  const isPaid = (t: Tx) => groupOf('rp', t.status) === 'paid';
  /** When a line's money moves: the day GSP paid it, else its due date. */
  const when = (t: Tx) => (isPaid(t) ? paidOn.get(t.id) ?? t.due : t.due);
  // the lines GSP asked it to invoice, or sent back to invoice again (Q50); a recovery asked with them (R106)
  // 9 Dec (audit answer): a statement per month, from the RP's own lines (paid on that day, else due then)
  const months = [...new Set(mine.map((t) => when(t)?.slice(0, 7)).filter((m): m is string => !!m))].sort().reverse();
  const monthText = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const [stmtOpen, setStmtOpen] = useState(false);
  const [viewing, setViewing] = useState<{ number: string; file: string } | null>(null);
  const nav = useCommNav();
  // Q-RPMP4 (21 Dec): Open application on a student card, in Finance's view (its nav) or the portal the page is in
  const openApp = nav?.app ?? openAppProp;
  const statement = (m: string) => {
    if (!m) return;
    const rows = mine.filter((t) => when(t)?.startsWith(m));
    const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const head = ['Transaction ID', 'Application', 'Student', ...(mpId ? ['RP'] : []), 'University', 'Course', 'What it is', 'Amount', 'Currency', 'Status', 'Paid or due on', 'Payment reference'];
    const body = rows.map((t) => [t.id, t.app, t.student, ...(mpId ? [t.viaRpName ?? ''] : []), t.uniName, t.course, t.type, t.amount, t.currency, rpLabel(t.status), dayText(when(t)), paidRef.get(t.id) ?? ''].map(cell).join(','));
    const csv = '\ufeff' + [head.map(cell).join(','), ...body].join('\r\n');
    const name = `${rpShown} commission statement ${m}.csv`;
    try {
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      say(`Downloaded ${name}: ${rows.length} ${rows.length === 1 ? 'line' : 'lines'}.`);
    } catch {
      say('Downloads aren’t allowed here. Open the portal in your browser to download.');
    }
  };
  const reviewing = mine.filter((t) => t.status === IN_REVIEW);
  // UI review, 8 Dec (E4): the RP ticks which lines go on one invoice (all, at first)
  const [unticked, setUnticked] = useState<string[]>([]);
  const toSend = rpToSend(mine);
  // Q123, Q124: a recovery shows at what this invoice sets off of it (the rest is carried forward)
  const picked = toSend.filter((t) => !unticked.includes(t.id));
  const offNow = setOff(toSend, toSend.filter((t) => t.type === 'Recovery'));
  /** What a line to send comes to on this invoice: a recovery, what this invoice sets off of it. */
  const shownAmount = (t: Tx) => (t.type === 'Recovery' ? -(offNow.get(t.id) ?? 0) : t.amount);
  const myNotes = (s.debitNotes ?? []).filter((d) => d.rp === rp.id);
  const sentBack = s.rpInvoices.filter((i) => i.rp === rp.id && i.state === RP_INVOICE_STATES[2] && i.txs.some((t) => toSend.some((x) => x.id === t)));
  // Jovial, 12 Nov: three tabs; it opens on Invoices to send when GSP has asked for an invoice
  const [tab, setTab] = useState<'overview' | 'send' | 'lines'>(() => start?.tab ?? (toSend.length ? 'send' : 'overview'));
  // Q43: where the RP stands in its agreement's bands (a flat share has none)
  const stand = useMemo(() => (mpId ? null : bandStanding(s, ctxOf(), rp.id, enrolmentsOf(apps, students))), [s, rp.id, apps, students, mpId]);

  // its terms: the agreement now and before (moves), and the issued notices it's on that haven't ended
  const rec = mpId ? undefined : s.records.find((x) => x.rp === rp.id);
  const view = rec?.view ?? s.settings.rpView;
  // R514 (Jovial, 8 Dec): before GSP asks for an invoice, the first year's course commission only
  const earlyText =
    view.periods === 'First year'
      ? 'Until GSP asks you to invoice a line, you see only your first year’s course commission, as estimates: one line for a yearly payment, each of year 1’s semesters or terms, or the first line when it’s paid per unit or per fee payment. Later years, bonuses and other lines show when GSP asks you to invoice them.'
      : view.periods === 'First study period only'
        ? 'Until GSP asks you to invoice a line, you see your first study period’s course commission as an estimate. Later lines, bonuses and other lines show when GSP asks you to invoice them.'
        : 'You see a line once GSP asks you to invoice it.';
  const agName = (id: string) => s.agreements.find((a) => a.id === id)?.name ?? id;
  const myNotices = s.notices.filter((n) => n.issued && n.ends >= today && (mpId ? (n.mps ?? []).includes(mpId) : n.rps.includes(rp.id) || (n.regions ?? []).some((g) => g === rp.region || (s.settings.regionGroups[g] ?? []).includes(rp.country))));
  /* quarters: GSP's financial year (Settings), three months each */
  const qStart = (d: string) => {
    const m = Number(d.slice(5, 7));
    const off = (((m - s.settings.fyStart) % 3) + 3) % 3;
    return addMonths(`${d.slice(0, 7)}-01`, -off);
  };
  const thisQ = qStart(today);
  const lastQ = addMonths(thisQ, -3);
  const nextQ = addMonths(thisQ, 3);
  const inQ = (d: string, start: string) => !!d && d >= start && d < addMonths(start, 3);
  const qLabel = (start: string) => `${monthShort(start)} to ${monthShort(addMonths(start, 2))} ${addMonths(start, 2).slice(0, 4)}`;
  const quarters: { key: string; title: string; sub: string; main: Record<string, number>; note: string }[] = [
    { key: 'last', title: 'Last quarter', sub: qLabel(lastQ), main: sumBy(live.filter((t) => isPaid(t) && inQ(when(t), lastQ))), note: 'Paid to you' },
    // UI review, 8 Dec (E1): the big number is what's still due this quarter; what's paid so far is under it
    {
      key: 'this',
      title: 'This quarter',
      sub: qLabel(thisQ),
      main: sumBy(live.filter((t) => !isPaid(t) && inQ(t.due, thisQ))),
      note: (() => {
        const paid = sumBy(live.filter((t) => isPaid(t) && inQ(when(t), thisQ)));
        return `Due by ${dayText(addDays(addMonths(thisQ, 3), -1))}. ${Object.keys(paid).length ? `${totalsText(paid)} paid so far` : 'Nothing paid yet'}`;
      })(),
    },
    { key: 'next', title: 'Next quarter', sub: qLabel(nextQ), main: sumBy(live.filter((t) => !isPaid(t) && inQ(t.due, nextQ))), note: `Expected. ${ESTIMATE}` },
  ];

  /* the chart: one currency at a time */
  const currencies = [...new Set(live.map((t) => t.currency))];
  const [curPick, setCurPick] = useState('');
  // UI review, 8 Dec (E2): it opens on the RP's largest currency
  const biggest = [...currencies].sort((x, y) => live.filter((t) => t.currency === y).reduce((n, t) => n + t.amount, 0) - live.filter((t) => t.currency === x).reduce((n, t) => n + t.amount, 0))[0] ?? '';
  const cur = currencies.includes(curPick) ? curPick : biggest;
  const buckets = (() => {
    const step = scale === 'month' ? 1 : 3;
    const first = scale === 'month' ? addMonths(`${today.slice(0, 7)}-01`, -5) : addMonths(thisQ, -9);
    const n = scale === 'month' ? 12 : 6;
    return Array.from({ length: n }, (_, i) => {
      const start = addMonths(first, i * step);
      const end = addMonths(start, step);
      const inB = (d: string) => !!d && d >= start && d < end;
      const paid = live.filter((t) => t.currency === cur && isPaid(t) && inB(when(t))).reduce((x, t) => x + t.amount, 0);
      // not paid and already due: still to come, so it counts in this month (or quarter), not in the past
      const open = live.filter((t) => t.currency === cur && !isPaid(t) && inB(t.due && t.due < today ? today : t.due));
      // Nesil's chart: what GSP asked for (or will) apart from the estimates
      const expected = open.filter(isEstimate).reduce((x, t) => x + t.amount, 0);
      const asked = open.filter((t) => !isEstimate(t)).reduce((x, t) => x + t.amount, 0);
      return { start, label: scale === 'month' ? monthShort(start) : `${monthShort(start)}–${monthShort(addMonths(start, 2))}`, year: start.slice(0, 4), paid, asked, expected, now: today >= start && today < end };
    });
  })();
  const most = Math.max(0, ...buckets.map((b) => b.paid + b.asked + b.expected));
  // Nesil's axis: a round top, 1, 2 or 5 times a power of ten, in four steps
  const step = (() => {
    if (!most) return 0;
    const raw = most / 4;
    const pow = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 5, 10].map((m) => m * pow).find((x) => x >= raw)!;
  })();
  const top = step * 4;
  const ticks = step ? [4, 3, 2, 1, 0].map((i) => i * step) : [];
  const seg = <K extends string>(label: string, opts: [K, string][], v: K, set: (k: K) => void) => (
    <div className="sseg" role="group" aria-label={label}>
      {opts.map(([k, t]) => (
        <button key={k} type="button" className="sseg__btn" aria-pressed={v === k} onClick={() => set(k)}>
          {v === k && <span className="sseg__lens" />}
          <span className="sseg__label">{t}</span>
        </button>
      ))}
    </div>
  );

  /* applications: one card each */
  const cards = useMemo(() => {
    const by = new Map<string, Tx[]>();
    live.forEach((t) => by.set(t.app, [...(by.get(t.app) ?? []), t]));
    return [...by.entries()]
      .map(([app, txs]) => {
        const paid = txs.filter(isPaid);
        // QA r3b (N1): what's next is what the RP has to do first (an invoice GSP asked for), then the soonest line
        const open = txs.filter((t) => !isPaid(t));
        const next = open.filter((t) => (TO_INVOICE as readonly string[]).includes(t.status)).sort((a, b) => a.due.localeCompare(b.due))[0] ?? open.filter((t) => t.due).sort((a, b) => a.due.localeCompare(b.due))[0] ?? open[0];
        return { app, student: txs[0].student, rp: txs[0].viaRpName ?? '', uni: txs[0].uniName, course: txs[0].course, n: txs.length, paid: paid.length, total: sumBy(txs), got: sumBy(paid), next };
      })
      .sort((a, b) => (a.next?.due ?? '9999').localeCompare(b.next?.due ?? '9999'));
  }, [live]);

  /* the lines, filtered */
  const unis = [...new Set(mine.map((t) => t.uniName))].sort();
  const groups = GROUPS.filter((g) => g.tab);
  const rpNames = [...new Set(mine.map((t) => t.viaRpName ?? '').filter(Boolean))].sort();
  const shown = mine.filter((t) => (!focusApp || t.app === focusApp) && (!fUni || t.uniName === fUni) && (!fRp || t.viaRpName === fRp) && (!fGroup || groupOf('rp', t.status) === fGroup) && (!q.trim() || [t.student, t.app, t.id].some((x) => x.toLowerCase().includes(q.trim().toLowerCase()))));
  const focus = cards.find((c) => c.app === focusApp);

  return (
    <div className="ipage cearn ern">
      {/* Nesil's layout (15 Dec): the page head carries Statement; three tabs under it */}
      <PageHead title="Commission" lead={mpId ? `The commission ${rpShown} earns on its RPs’ enrolled students, by RP and student, and when GSP pays it. In each university’s currency.` : `The commission ${rpShown} earns on each enrolled student, and when GSP pays it. In each university’s currency.`}>
        <Button variant="secondary" id="ern-stmt" iconLeft={<Icon name="download" size={18} />} disabled={!months.length} onClick={() => setStmtOpen(true)}>
          Statement
        </Button>
      </PageHead>
      {/* Jovial, 2 Dec: an RP whose master partner takes all its commission: no amounts from GSP */}
      {viaMp && (
        <p className="cmp-note" role="status">
          {`Commission on ${rpShown}’s students is paid through ${mpName(viaMp)}. GSP pays ${mpName(viaMp)}, which settles with you.`}
        </p>
      )}

      <div className="ern-tabs">
        <RecordTabs
          id="cearn-page"
          label="Commission"
          tab={tab}
          setTab={setTab}
          tabs={[
            { key: 'overview', label: 'Overview' },
            { key: 'send', label: 'Invoices to send', n: toSend.length },
            { key: 'lines', label: 'Commission lines', n: mine.length },
          ]}
        />
      </div>

      <div id="cearn-page-panel" role="tabpanel" aria-labelledby={`cearn-page-${tab}`} className="ern-panel">
        {tab === 'overview' && (
          <>
            <div className="ern-tiles" role="group" aria-label="Your commission by quarter">
              {quarters.map((x) => (
                <div key={x.key} className={`card ern-tile ${x.key === 'this' ? 'is-now' : ''}`}>
                  <span className="ern-tile__k">
                    {x.title} · {x.sub}
                  </span>
                  <span className="ern-tile__v num">{totalsText(x.main)}</span>
                  <span className="ern-tile__sub num">{x.note}</span>
                </div>
              ))}
            </div>

            {stand && <Unlock st={stand} />}

            {/* R751 (Q-RPMP1): a Master Partner's terms, from Finance › Setup › Master partners, and its RPs */}
            {mpId && (
              <section className="card irsec" aria-labelledby="cearn-mpterms">
                <div className="irsec__head">
                  <div className="irsec__t">
                    <h2 className="irsec__title" id="cearn-mpterms">
                      Your terms
                    </h2>
                    <p className="irsec__note">Each student is paid on the terms in force when they start.</p>
                  </div>
                </div>
                <ul className="ern-terms">
                  {mpOn ? (
                    <li>
                      <span className="ern-strong">{MP_MODEL_LABEL[mpOn.T.model]}</span>
                      <span className="ern-terms__v">
                        {pct(mpOn.T.share)} of GSP’s commission{mpOn.T.model === 'MP on top' ? ', on top of what each RP gets' : ', for every RP linked to you'} · from {dayText(mpOn.rec.from)} · GSP pays within {mpOn.T.payDays} days of your invoice
                      </span>
                    </li>
                  ) : (
                    <li>
                      <span className="ern-terms__v">GSP hasn’t set your terms yet.</span>
                    </li>
                  )}
                  {myNotices.map((n) => (
                    <li key={n.id}>
                      <span className="ern-strong">Notice: {n.name}</span>
                      <span className="ern-terms__v">
                        Applications created {dayText(n.starts)} to {dayText(n.ends)}
                      </span>
                      <details className="ern-gives">
                        <summary>What it gives you</summary>
                        <p>{benefitText(n, uniName)}</p>
                      </details>
                    </li>
                  ))}
                </ul>
                <h3 className="ern-h3">Your RPs</h3>
                {myRps.length ? (
                  <ul className="ern-terms" aria-label="Your RPs">
                    {myRps.map((r) => (
                      <li key={r.id}>
                        <span className="ern-strong">{r.name}</span>
                        <span className="ern-terms__v num">
                          {r.code}
                          {(r as { mpSince?: string }).mpSince ? ` · linked ${dayText((r as { mpSince?: string }).mpSince!)}` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="iempty">No RPs are linked to you yet.</p>
                )}
              </section>
            )}

            {rec && (
              <section className="card irsec" aria-labelledby="cearn-terms">
                <div className="irsec__head">
                  <div className="irsec__t">
                    <h2 className="irsec__title" id="cearn-terms">
                      Your terms
                    </h2>
                    <p className="irsec__note">Each student is paid on the terms in force on their intake.</p>
                  </div>
                </div>
                <ul className="ern-terms">
                  <li>
                    <span className="ern-strong">{agName(rec.agreement)}</span>
                    <span className="ern-terms__v">
                      From {dayText(rec.from)}
                      {rec.ownFlat != null ? `, at your own ${pct(rec.ownFlat)} of GSP’s commission` : ''}
                    </span>
                  </li>
                  {[...rec.moves]
                    .sort((a, b) => b.from.localeCompare(a.from))
                    .map((m, i, all) => (
                      <li key={m.from}>
                        <span className="ern-strong">{agName(m.agreement)}</span>
                        <span className="ern-terms__old">
                          {dayText(m.from)} to {dayText(addDays(i === 0 ? rec.from : all[i - 1].from, -1))}: students with an intake then keep these terms
                        </span>
                      </li>
                    ))}
                  {/* UI review, 8 Dec (E3): a notice is its title, its dates and a short line; the detail opens */}
                  {myNotices.map((n) => (
                    <li key={n.id}>
                      <span className="ern-strong">Notice: {n.name}</span>
                      <span className="ern-terms__v">
                        Applications created {dayText(n.starts)} to {dayText(n.ends)}
                      </span>
                      <details className="ern-gives">
                        <summary>What it gives you</summary>
                        <p>{benefitText(n, uniName)}</p>
                      </details>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="card irsec" aria-labelledby="cearn-chart">
              <div className="irsec__head">
                <div className="irsec__t">
                  <h2 className="irsec__title" id="cearn-chart">
                    {scale === 'month' ? 'Month by month' : 'Quarter by quarter'}
                  </h2>
                  <p className="irsec__note">Paid, by the day GSP paid; to invoice and expected, by the day each is due. Expected amounts can change until GSP is paid.</p>
                </div>
                <div className="ern-chart__acts">
                  {currencies.length > 0 && seg('Currency', currencies.map((c) => [c, c] as [string, string]), cur, setCurPick)}
                  {seg('By month or quarter', [['month', 'Month'], ['quarter', 'Quarter']] as [typeof scale, string][], scale, setScale)}
                </div>
              </div>
              {live.length ? (
                <>
                  <div className="ern-chart">
                    <div className="ern-chart__axis num" aria-hidden="true">
                      {ticks.map((t) => (
                        <span key={t}>{shortAmount(t)}</span>
                      ))}
                    </div>
                    <div className="ern-chart__plot" role="img" aria-label={`${cur} paid, to invoice and expected ${scale === 'month' ? 'by month' : 'by quarter'}: ${buckets.map((b) => `${b.label} ${b.year}: paid ${money(b.paid, cur)}, to invoice ${money(b.asked, cur)}, expected ${money(b.expected, cur)}`).join('; ')}`}>
                      <div className="ern-chart__grid" aria-hidden="true">
                        {ticks.map((t) => (
                          <span key={t} />
                        ))}
                      </div>
                      {buckets.map((b) => (
                        <div key={b.start} className={`ern-chart__col ${b.now ? 'is-now' : ''}`} title={`${b.label} ${b.year}: paid ${money(b.paid, cur)}, to invoice ${money(b.asked, cur)}, expected ${money(b.expected, cur)}`}>
                          <div className="ern-chart__bar">
                            <span className="ern-chart__exp" style={{ height: `${top ? (b.expected / top) * 100 : 0}%` }} />
                            <span className="ern-chart__inv" style={{ height: `${top ? (b.asked / top) * 100 : 0}%` }} />
                            <span className="ern-chart__paid" style={{ height: `${top ? (b.paid / top) * 100 : 0}%` }} />
                          </div>
                          <span className="ern-chart__x">{b.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <p className="ern-chart__key">
                    <span className="ern-chart__sw ern-chart__sw--paid" aria-hidden="true" /> Paid <span className="ern-chart__sw ern-chart__sw--inv" aria-hidden="true" /> Invoice requested <span className="ern-chart__sw ern-chart__sw--exp" aria-hidden="true" /> Expected
                    <span className="ern-chart__top num"> · in {cur}{most ? '' : ', nothing in these months'}</span>
                  </p>
                </>
              ) : (
                <p className="iempty">Shows once one of your students enrols.</p>
              )}
            </section>
          </>
        )}

        {tab === 'send' && (
          <section className="card stable ern-send" aria-labelledby="cearn-send">
            <div className="ern-send__head">
              <div>
                <h2 className="ern-h2" id="cearn-send">
                  Invoices to send
                </h2>
                <p className="ern-lead">{toSend.length || reviewing.length ? 'GSP is ready to pay these. Download GSP’s filled-in invoice and upload it signed, or upload your own. One file can cover several lines.' : 'Nothing to invoice now. GSP asks once a university has paid.'}</p>
              </div>
              {toSend.length > 0 && (
                <div className="ern-send__acts">
                  <Button variant="secondary" iconLeft={<Icon name="download" size={18} />} disabled={!picked.length} onClick={() => setDoc(rpInvoice(s, rp, picked, todayIso()))}>
                    Download GSP’s invoice
                  </Button>
                  <Button iconLeft={<Icon name="upload" size={18} />} disabled={!picked.length} onClick={() => setUpload(true)}>
                    Upload invoice
                  </Button>
                </div>
              )}
            </div>
            {sentBack.map((i) => (
              <p key={i.id} className="iviewonly ern-back">
                <Icon name="alert" size={16} />
                <span>
                  GSP sent back {i.file.name}: {i.reason}
                </span>
              </p>
            ))}
            {toSend.length + reviewing.length > 0 && (
              <div className="stab-wrap">
                <table className="itab ern-tab ern-sendtab">
                  <caption className="vh">Lines GSP asked you to invoice</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="ern-tick">
                        {toSend.length > 0 && (
                          <Checkbox id="cearn-all" checked={!unticked.length} onChange={(on) => setUnticked(on ? [] : toSend.map((t) => t.id))}>
                            <span className="vh">Every line</span>
                          </Checkbox>
                        )}
                      </th>
                      <th scope="col">Student</th>
                      <th scope="col">University</th>
                      <th scope="col">Line</th>
                      <th scope="col">Asked on</th>
                      <th scope="col" className="ern-r">
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...toSend, ...reviewing].map((t) => {
                      const review = t.status === IN_REVIEW;
                      const back = t.status === SENT_BACK;
                      return (
                        <tr key={t.id} className={review ? 'is-review' : ''}>
                          <td className="ern-tick">
                            {!review && (
                              <Checkbox id={`cearn-t-${t.id}`} checked={!unticked.includes(t.id)} onChange={(on) => setUnticked((x) => (on ? x.filter((y) => y !== t.id) : [...x, t.id]))}>
                                <span className="vh">Put {t.id} on this invoice</span>
                              </Checkbox>
                            )}
                          </td>
                          <td>
                            <span className="ern-strong">{t.student}</span>
                            <span className="ern-sub num">{t.app}</span>
                          </td>
                          <td>{t.uniName}</td>
                          <td>
                            <span className="ern-line">
                              <span className="num">{t.id}</span>
                              {(review || back) && <StatusPill s={t.status} rpView />}
                            </span>
                            <span className="ern-sub">
                              {review
                                ? 'On an invoice you sent: GSP is checking it'
                                : back
                                  ? 'GSP sent your invoice back: send a new one'
                                  : t.type === 'Recovery'
                                    ? `${t.rpWhat}${(offNow.get(t.id) ?? 0) < -t.amount - (t.recovered ?? 0) - 0.005 ? `; the rest, ${money(round2(-t.amount - (t.recovered ?? 0) - (offNow.get(t.id) ?? 0)), t.currency)}, comes off a later payment` : ''}`
                                    : t.rpWhat}
                            </span>
                          </td>
                          {/* Nesil's layout: the day GSP asked for the invoice (the line's request) */}
                          <td className="num ern-date">{t.requested ? dayText(t.requested) : '—'}</td>
                          <td className={`ern-r num${review ? '' : ' ern-strong'}`}>{money(shownAmount(t), t.currency)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {toSend.length > 0 && <p className="ern-send__foot num">{picked.length ? `${picked.length} ticked · ${totalsText(sumBy(picked.map((t) => ({ amount: shownAmount(t), currency: t.currency }))))}` : 'Tick the lines your invoice covers.'}</p>}
          </section>
        )}

        {tab === 'send' && myNotes.length > 0 && (
          <section className="card irsec" aria-labelledby="cearn-debit">
            <div className="irsec__head">
              <div className="irsec__t">
                <h2 className="irsec__title" id="cearn-debit">
                  Debit notes from GSP
                </h2>
                <p className="irsec__note">Commission universities took back on your students, with no payment from GSP to set it against. Pay it back as the note says; payment details are exchanged by email.</p>
              </div>
            </div>
            <ul className="ern-terms">
              {myNotes.map((d) => {
                const txs = d.txs.map((id) => res.byId.get(id)).filter((x): x is Tx => !!x);
                const open = txs.filter((t) => t.status !== RECOVERED);
                return (
                  <li key={d.id} className="ern-note">
                    <span>
                      <span className="ern-strong num">
                        {d.number} · {dayText(d.date)}
                      </span>
                      <span className="ern-terms__v num">{open.length ? `${totalsText(sumBy(open.map((t) => ({ ...t, amount: -t.amount - (t.recovered ?? 0) }))))} to pay back` : 'Paid back'}</span>
                    </span>
                    <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} onClick={() => setDoc(debitNote(s, rp, d.number, txs, d.date))}>
                      Download<span className="vh"> {d.number}</span>
                    </Button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {tab === 'lines' && (
          <>
            <section className="card irsec" aria-labelledby="cearn-apps">
              <div className="irsec__head">
                <div className="irsec__t">
                  <h2 className="irsec__title" id="cearn-apps">
                    Your students
                  </h2>
                  <p className="irsec__note">Each enrolled student, with what’s paid and what’s next. See its lines{openApp ? ', or open the application' : ''}.</p>
                </div>
              </div>
              {cards.length ? (
                <ul className="ern-cards">
                  {cards.map((c) => (
                    <li key={c.app} className={`card ern-card ${focusApp === c.app ? 'is-on' : ''}`}>
                      <span className="ern-card__top">
                        <span className="ern-strong">{c.student}</span>
                        <span className="ern-sub num">{c.app}</span>
                      </span>
                      {mpId && c.rp && <span className="ern-sub ern-card__rp">{c.rp}</span>}
                      <span className="ern-sub">
                        {c.uni} · {c.course}
                      </span>
                      <span className="ern-card__prog" aria-hidden="true">
                        <span style={{ width: `${(c.paid / Math.max(1, c.n)) * 100}%` }} />
                      </span>
                      <span className="num ern-card__k">{c.paid ? `${c.paid} of ${c.n} paid · ${totalsText(c.got)} of ${totalsText(c.total)}` : `Nothing paid yet · ${totalsText(c.total)} in all`}</span>
                      {/* UI review, 8 Dec (E5): amber only for what the RP has to do, and it says so in words */}
                      <span className={`ern-sub num${c.next && (TO_INVOICE as readonly string[]).includes(c.next.status) ? ' ern-todo' : ''}`}>{c.next ? `${(TO_INVOICE as readonly string[]).includes(c.next.status) ? 'Your action' : 'Next'}: ${money(c.next.amount, c.next.currency)}, ${rpWhen(c.next).card}` : 'All paid'}</span>
                      <span className="ern-card__acts">
                        {openApp && (
                          <button type="button" className="btn btn--link" onClick={() => openApp(c.app)}>
                            Open application
                          </button>
                        )}
                        <button type="button" className="btn btn--link" aria-pressed={focusApp === c.app} onClick={() => setFocusApp(focusApp === c.app ? '' : c.app)}>
                          {focusApp === c.app ? 'Every student' : 'See its lines'}
                          <span className="vh">: {c.student}</span>
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="iempty">Shows once one of your students enrols.</p>
              )}
            </section>

            <section className="card stable ern-lines" aria-labelledby="cearn-lines">
              <div className="ern-lines__head">
                <h2 className="ern-h2" id="cearn-lines">
                  Commission lines
                </h2>
                <p className="ern-lead">{focus ? `${focus.student}, ${focus.uni}: ${focus.paid} of ${focus.n} paid.` : 'What GSP pays you, line by line, in the university’s currency.'}</p>
                {/* S15: what the RP is shown before GSP asks for an invoice (its view, set by Finance), said on the page */}
                <p className="ern-lead cearn__view">{earlyText}</p>
                {mine.length > 0 && (
                  <div className={`ern-filters ern-filters--${mpId ? 5 : 4}`}>
                    <TextInput id="cearn-q" aria-label="Search by student, application or transaction ID" placeholder="Student, application or transaction ID" value={q} onChange={(e) => setQ(e.target.value)} />
                    <SelectInput id="cearn-app" aria-label="Student" placeholder="Every student" allowEmpty value={focusApp} onChange={(e) => setFocusApp(e.target.value)}>
                      {[...cards].sort((a, b) => a.student.localeCompare(b.student)).map((c) => (
                        <option key={c.app} value={c.app}>
                          {c.student}
                        </option>
                      ))}
                    </SelectInput>
                    {mpId && (
                      <SelectInput id="cearn-rp" aria-label="RP" placeholder="Every RP" allowEmpty value={fRp} onChange={(e) => setFRp(e.target.value)}>
                        {rpNames.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </SelectInput>
                    )}
                    <SelectInput id="cearn-uni" aria-label="University" placeholder="Every university" allowEmpty value={fUni} onChange={(e) => setFUni(e.target.value)}>
                      {unis.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </SelectInput>
                    <SelectInput id="cearn-status" aria-label="Status" placeholder="Every status" allowEmpty value={fGroup} onChange={(e) => setFGroup(e.target.value)}>
                      {groups.map((g) => (
                        <option key={g.key} value={g.key}>
                          {g.label}
                        </option>
                      ))}
                    </SelectInput>
                  </div>
                )}
              </div>
              {shown.length ? (
                <RpLines txs={shown} paidOn={paidOn} paidRef={paidRef} invoices={s.rpInvoices.filter((i) => i.rp === rp.id)} note={`To question an amount, email ${s.settings.disputeEmail} with the transaction ID.`} onPreview={setViewing} openApp={openApp} />
              ) : (
                <p className="ern-none">{mine.length ? 'No lines match. Clear the search or a filter.' : 'Lines show once one of your students enrols.'}</p>
              )}
            </section>
          </>
        )}
      </div>

      <StatementSheet open={stmtOpen} onClose={() => setStmtOpen(false)} months={months} monthText={monthText} rows={(m) => mine.filter((t) => when(t)?.startsWith(m))} isPaid={isPaid} onDownload={(m) => { statement(m); setStmtOpen(false); }} />
      <UploadSheet
        open={upload}
        lines={picked}
        maxMb={s.settings.maxFileMb}
        onClose={() => setUpload(false)}
        defaults={(() => {
          const d = rpInvoice(s, rp, picked, todayIso());
          const abn = s.records.find((r) => r.rp === rp.id)?.abn;
          const sums = sumBy(picked);
          const curs = Object.keys(sums);
          const gstPct = abn ? s.settings.rpGst?.[rp.country] ?? 0 : 0;
          return { number: d.number, date: todayIso(), gst: gstPct && curs.length === 1 ? { currency: curs[0], amount: Math.round(sums[curs[0]] * gstPct) / 100 } : null };
        })()}
        onSend={(file, txs, meta) => {
          uploadRpInvoice(rp.id, file, txs, me, meta);
          setUpload(false);
          say(`Invoice sent to GSP for ${txs.length} ${txs.length === 1 ? 'line' : 'lines'}.`);
        }}
      />
      <InvoiceSheet doc={doc} onClose={() => setDoc(null)} />
      <PreviewSheet d={{ name: viewing ? `Invoice ${viewing.number}` : '', file: viewing?.file ?? '' }} open={!!viewing} onClose={() => setViewing(null)} />
      <Toast msg={msg} />
    </div>
  );
}

/**
 * The RP's commission lines in Nesil's table (15 Dec): student and course, what it's for, the fee it was worked out
 * on, the amount, the status (and when the money moves, rpWhen), the day GSP paid it with its reference, and the
 * invoice. Same rules as TxTable's RP view: never GSP's rate or working. On a phone, a block of labelled values.
 */
function RpLines({ txs, paidOn, paidRef, invoices, note, onPreview, openApp }: { txs: Tx[]; paidOn: Map<string, string>; paidRef: Map<string, string>; invoices: RpInvoice[]; note: string; onPreview: (v: { number: string; file: string }) => void; openApp?: (id: string) => void }) {
  const { history } = useComm();
  return (
    <div className="stab-wrap">
      <table className="itab ern-tab cstack">
        <caption className="vh">Your commission lines</caption>
        <thead>
          <tr>
            <th scope="col">Student and course</th>
            <th scope="col">What it’s for</th>
            <th scope="col" className="ern-r">
              Fee
            </th>
            <th scope="col" className="ern-r">
              <span className="ern-amt-k">
                Amount
                <span className="ern-tip" tabIndex={0} role="note" aria-label={note}>
                  <Icon name="info" size={14} />
                  <span className="ern-tip__box" aria-hidden="true">
                    {note}
                  </span>
                </span>
              </span>
            </th>
            <th scope="col">Status</th>
            <th scope="col">Paid</th>
            <th scope="col">Invoice</th>
          </tr>
        </thead>
        <tbody>
          {txs.map((t) => {
            const paid = groupOf(t.side, t.status) === 'paid' || t.status === RECOVERED;
            const w = rpWhen(t, paidOn.get(t.id));
            const inv = [...invoices].reverse().find((i) => i.txs.includes(t.id));
            return (
              <tr key={t.id} className={recordClass(t.status) || undefined}>
                <td>
                  <span className="ern-strong">
                    {t.student} ·{' '}
                    {openApp ? (
                      <button type="button" className="cl__link num" onClick={() => openApp(t.app)}>
                        {t.app}
                      </button>
                    ) : (
                      <span className="num">{t.app}</span>
                    )}
                  </span>
                  <span className="ern-sub ern-course">
                    {t.course} · {t.uniName}
                  </span>
                </td>
                <td className="ern-for" data-k="What it’s for">
                  {t.rpWhat}
                  {/* S15: which year of the course a study period falls in, so the RP can see its first year */}
                  {t.period != null && <span className="ern-sub">Year {t.year ?? 1} of the course</span>}
                  <span className="ern-sub num">{t.id}</span>
                </td>
                <td className="num ern-r cstack__half" data-k="Fee">
                  {/* Jovial, 3 Dec (decision): the RP sees an amount, never a % of the fee */}
                  {t.fee && t.fee > 0 ? money(t.fee, t.currency) : <span className="cl__muted">Fixed amount</span>}
                </td>
                <td className="num ern-r cstack__half" data-k="Amount">
                  {money(t.amount, t.currency)}
                  {recoveryLeft(t) && <span className="ern-sub num">{recoveryLeft(t)}</span>}
                  {isEstimate(t) && <span className="ern-sub">{ESTIMATE}</span>}
                  {/* S15: shown as an estimate, but GSP has been paid: the amount stands, and an invoice request comes next */}
                  {t.status === READY_RP && <span className="ern-sub">GSP has been paid: this amount stands.</span>}
                  {t.reduced && <span className="ern-sub">{reducedWords(t, true)}</span>}
                  {(history ?? [])
                    .filter((h) => h.tx === t.id)
                    .map((h) => (
                      <span key={h.at} className="ern-sub">
                        Was {money(h.from, t.currency)} until {dayText(new Date(h.at).toISOString())}
                      </span>
                    ))}
                </td>
                <td className="cstack__half" data-k="Status">
                  <StatusPill s={t.status} rpView />
                  {!paid && w.main !== '—' && <span className="ern-sub num">{w.main}</span>}
                  {!paid && w.sub && <span className="ern-sub num">{w.sub}</span>}
                </td>
                <td className="ern-date cstack__half" data-k="Paid">
                  {paid ? (
                    <>
                      <span className="num">{w.main}</span>
                      {paidRef.get(t.id) && <span className="ern-sub num">Ref {paidRef.get(t.id)}</span>}
                    </>
                  ) : (
                    <span className="cl__muted">—</span>
                  )}
                </td>
                <td className="ern-inv cstack__half" data-k="Invoice">
                  {inv ? (
                    <Button variant="secondary" size="sm" iconLeft={<Icon name="eye" size={16} />} className="ern-invlink" onClick={() => onPreview({ number: inv.number ?? t.invoice ?? inv.file.name, file: inv.file.name })}>
                      Preview<span className="vh"> {inv.number ?? inv.file.name}</span>
                    </Button>
                  ) : t.invoice ? (
                    <span className="num">{t.invoice}</span>
                  ) : (
                    <span className="cl__muted">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Statement (Nesil's layout, 15 Dec; 9 Dec audit answer): a month's lines as a CSV, with what was paid, asked for and expected that month. */
function StatementSheet({ open, onClose, months, monthText, rows, isPaid, onDownload }: { open: boolean; onClose: () => void; months: string[]; monthText: (m: string) => string; rows: (m: string) => Tx[]; isPaid: (t: Tx) => boolean; onDownload: (m: string) => void }) {
  // it opens on this month, or the latest month before it (later months, with lines still due, can be picked)
  const now = todayIso().slice(0, 7);
  const first = months.find((x) => x <= now) ?? months[0] ?? '';
  const [m, setM] = useState(first);
  useEffect(() => {
    if (open) setM(first);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const inM = m ? rows(m) : [];
  const live = inM.filter((t) => groupOf('rp', t.status) !== 'none');
  const paid = live.filter(isPaid);
  const est = live.filter((t) => !isPaid(t) && isEstimate(t));
  const asked = live.filter((t) => !isPaid(t) && !isEstimate(t));
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="iform ern-sheet"
      title="Commission statement"
      sub="A month’s lines, as a CSV."
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button id="ern-stmt-go" iconLeft={<Icon name="download" size={18} />} disabled={!inM.length} onClick={() => onDownload(m)}>
              Download CSV
            </Button>
          </div>
        </div>
      }
    >
      <div className="ern-stmt">
        <Field id="cearn-stmt" label="Month">
          <SelectInput id="cearn-stmt" value={m} onChange={(e) => setM(e.target.value)}>
            {months.map((k) => (
              <option key={k} value={k}>
                {monthText(k)}
              </option>
            ))}
          </SelectInput>
        </Field>
        <dl className="ern-stmt__sum">
          <div>
            <dt>Paid</dt>
            <dd className="num">{totalsText(sumBy(paid))}</dd>
          </div>
          <div>
            <dt>Asked to invoice or in review</dt>
            <dd className="num">{totalsText(sumBy(asked))}</dd>
          </div>
          <div>
            <dt>Expected</dt>
            <dd className="num">{totalsText(sumBy(est))}</dd>
          </div>
        </dl>
        <p className="ern-lead">
          {inM.length} {inM.length === 1 ? 'line' : 'lines'} paid or due in {m ? monthText(m) : ''}, with the payment reference for each paid one.
        </p>
      </div>
    </Sheet>
  );
}

/** Upload invoice: one file (PDF, JPG or PNG), and the requested lines it covers (at least one). */
export function UploadSheet({ open, lines, maxMb, onClose, onSend, defaults }: { open: boolean; lines: Tx[]; maxMb: number; onClose: () => void; onSend: (f: FileRef, txs: string[], meta: { number: string; date: string; gst?: number }) => void; /** 9 Dec (audit): prefilled from GSP's request; GST only for a GST-registered RP paid in one currency. */ defaults?: { number: string; date: string; gst: { currency: string; amount: number } | null } }) {
  const [file, setFile] = useState<FileRef | null>(null);
  const [num, setNum] = useState('');
  const [date, setDate] = useState('');
  const [gst, setGst] = useState('');
  const [big, setBig] = useState(false);
  const [ticked, setTicked] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!open) return;
    setFile(null);
    setBig(false);
    setTicked(lines.map((t) => t.id));
    setNum(defaults?.number ?? '');
    setDate(defaults?.date ?? todayIso());
    setGst(defaults?.gst ? String(defaults.gst.amount) : '');
    setTried(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const err = { file: big ? `The file is over ${maxMb} MB.` : !file ? 'Upload the invoice.' : null, lines: !ticked.length ? 'Tick the lines this invoice covers.' : null, num: !num.trim() ? 'Enter your invoice number.' : null, date: !date ? 'Choose the invoice date.' : null, gst: defaults?.gst && !(Number(gst) >= 0 && gst.trim() !== '') ? 'Enter the GST.' : null };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="iform"
      title="Upload invoice"
      sub="Your own invoice, or GSP’s signed."
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                setTried(true);
                if (err.file || err.lines || err.num || err.date || err.gst) return;
                onSend(file!, ticked, { number: num.trim(), date, ...(defaults?.gst ? { gst: Number(gst) } : {}) });
              }}
            >
              Send to GSP
            </Button>
          </div>
        </div>
      }
    >
      <div className="iform__grid">
        <Field id="cup-file" label="Invoice file" required error={tried ? err.file : null} hint={`PDF, JPG or PNG, up to ${maxMb} MB.`} className="iform__wide">
          <FilePick id="cup-file" value={file} accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" maxMb={maxMb} invalid={tried && !!err.file} onTooBig={setBig} onChange={setFile} />
        </Field>
        <Field id="cup-no" label="Invoice number" required error={tried ? err.num : null} hint="As on your invoice. GSP’s filled-in invoice uses this one.">
          <TextInput id="cup-no" value={num} invalid={tried && !!err.num} onChange={(e) => setNum(e.target.value)} />
        </Field>
        <Field id="cup-date" label="Invoice date" required error={tried ? err.date : null}>
          <TextInput id="cup-date" type="date" value={date} invalid={tried && !!err.date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        {defaults?.gst && (
          <Field id="cup-gst" label={`GST (${defaults.gst.currency})`} required error={tried ? err.gst : null} hint="As on your invoice.">
            <TextInput id="cup-gst" inputMode="decimal" value={gst} invalid={tried && !!err.gst} onChange={(e) => setGst(e.target.value)} />
          </Field>
        )}
        <Field id="cup-lines" label="Lines it covers" required error={tried ? err.lines : null} className="iform__wide">
          <div className="cearn__ticks" id="cup-lines">
            {lines.map((t) => (
              <Checkbox key={t.id} id={`cup-${t.id}`} checked={ticked.includes(t.id)} onChange={(on) => setTicked((x) => (on ? [...x, t.id] : x.filter((y) => y !== t.id)))} hint={`${t.id} · ${t.uniName}${t.requested ? ` · GSP asked on ${dayText(t.requested)}` : ''}`}>
                {t.student}: {money(t.amount, t.currency)}
              </Checkbox>
            ))}
          </div>
        </Field>
      </div>
    </Sheet>
  );
}

/** yyyy-mm-01 moved by whole months; "Nov" for a month. */
function addMonths(d: string, n: number) {
  const y = Number(d.slice(0, 4));
  const m = Number(d.slice(5, 7)) - 1 + n;
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return `${yy}-${String(mm + 1).padStart(2, '0')}-01`;
}
const monthShort = (d: string) => new Date(`${d.slice(0, 7)}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'short' }).replace('Sept', 'Sep');

/**
 * What the RP's next enrolments unlock (Jovial, 13 Nov): from its own agreement only (its bands and its bonuses at an
 * enrolment number), counted in the agreement's window: where it stands, how many more reach each band, and whether
 * reaching one raises the enrolments it already has.
 */
function Unlock({ st }: { st: RpStanding }) {
  const nextBand = st.bands.find((b) => b.more > 0 && b.pct > st.share);
  const top = st.bands.length ? Math.max(...st.bands.map((b) => b.from)) : 0;
  const goal = nextBand?.from ?? top;
  const fill = goal ? Math.min(100, (st.count / goal) * 100) : 100;
  const raises = st.retro && (!st.retroTop || (nextBand && nextBand.from === top));
  const bonusesAhead = st.bonuses.filter((b) => b.more > 0).sort((a, b) => a.more - b.more);
  return (
    <section className="card irsec ern-unlock" aria-labelledby="cearn-unlock">
      <div className="irsec__head">
        <div className="irsec__t">
          <h2 className="irsec__title" id="cearn-unlock">
            {nextBand ? `${nextBand.more} more ${nextBand.more === 1 ? 'enrolment' : 'enrolments'} to reach ${pct(nextBand.pct)}` : st.bands.length ? `You’re in your top band: ${pct(st.share)}` : 'Your next bonus'}
          </h2>
          <p className="irsec__note">
            {st.count} {st.count === 1 ? 'enrolment' : 'enrolments'} counted in {st.window}
            {st.ends ? `, which ends ${dayText(st.ends)}` : ''}. From your agreement, {st.agreement}; a student who withdraws before the university pays doesn’t count.
          </p>
        </div>
      </div>
      {st.bands.length > 0 && (
        <>
          <div className="clt-bar" role="progressbar" aria-label={`${st.count} of ${goal} enrolments`} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(st.count, goal)}>
            <span style={{ width: `${fill}%` }} />
          </div>
          <ul className="clt-bands">
            {st.bands.map((b) => (
              <li key={b.from} className={`clt-band ${b.now ? 'is-here' : b.more === 0 ? 'is-reached' : ''}`}>
                <span className="clt-band__v num">{pct(b.pct)}</span>
                <span className="clt-band__info">
                  <span className="clt-band__r num">
                    {b.from}
                    {b.to == null ? '+' : `–${b.to}`} enrolments
                  </span>
                  <span className="clt-band__s">{b.now ? 'You’re here' : b.more === 0 ? 'Reached' : `${b.more} more`}</span>
                </span>
              </li>
            ))}
          </ul>
          {nextBand && (
            <p className="ern-unlock__note">
              {raises
                ? `When you reach ${nextBand.from}, every enrolment counted in ${st.window} moves to ${pct(nextBand.pct)}, not just the new ones.`
                : `From your ${ordinalText(nextBand.from)} enrolment in ${st.window}, each new one earns ${pct(nextBand.pct)}; the ones before stay at their band.`}
            </p>
          )}
        </>
      )}
      {bonusesAhead.map((b) => (
        <div key={b.desc + b.nth} className="ern-unlock__bonus">
          <h3 className="ern-strong">{b.desc}</h3>
          <p className="ern-unlock__note">
            {b.amount.toLocaleString('en-GB')} in the university’s currency, at your {ordinalText(b.nth)} enrolment: {b.more} more
          </p>
        </div>
      ))}
    </section>
  );
}
/** An axis amount, short: 2k for 2,000. */
const shortAmount = (n: number) => (n >= 1000 ? `${Math.round(n / 100) / 10}k` : String(n));
const round2 = (n: number) => Math.round(n * 100) / 100;
const ordinalText = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
