import { AppActions } from './credit';
import { FIN_USER } from '../user';
import { useMemo, useState } from 'react';
import { Icon } from '../../components/Icon';
import { EditOnly, useViewOnly } from '../../proto/viewOnly';
import { Lines } from './Lines';
import { Facts, Pill, Section } from '../../institution/records/parts';
import { DocButtons } from '../../components/DocView';
import { mpName, rpName, uniName } from './store';
import { CURRENCY } from '../../data/courses';
import { fullName, type Student } from '../../data/students';
import type { Application } from '../../data/applications';
import { ContractButton, DocLine, SetupButton, StatusPill, TxTable } from './parts';
import { compute, mpTermsOn, noticeHasRp, settleAll, noticeStatus, sumBy, totalsText, type AppLines, type Item } from './engine';
import { ctxOf, ctxRps, ctxUnis, enrolmentsOf, forecastName, uniCurrency, useComm } from './store';
import { countsToTier, MP_MODEL_LABEL, TX_TYPES, groupOf, intakeText, bandsText, benefitText, bonusText, dayText, money, pct, type CommState, type Notice } from './model';
import { changesText, termsVersions, termsWords, versionNow, versionsOf, versionsUpcoming } from './words';
import { UpcomingNote } from './Versions';
import { mpVersions } from './MpTerms';
import { agreementOn } from './engine';
import type { AgreementTerms } from './model';
import { todayIso } from '../../institution/data/records';
import { estimateFor } from './estimate';
import { courseOf } from '../../data/applications';
import { HOME_RP } from '../../institution/rps';

/** Where a notice applies: its destinations, universities and program levels, or every course. */
export const appliesText = (n: Notice) => {
  const names = n.unis.map((u) => ctxUnis().find((x) => x.id === u)?.name ?? u);
  const all = [...n.dests, ...names, ...n.levels, ...(n.intakes?.length ? [`${n.intakes.length === 1 ? 'Intake' : 'Intakes'} ${n.intakes.map(intakeText).join(', ')}`] : [])];
  return all.length ? all.join(', ') : 'Every course';
};
/** Who a notice is for (Jovial, 2 Dec): its sales regions and listed RPs together, and its master partners. */
export const whoText = (n: Notice, rpLabel: (id: string) => string, mpLabel: (id: string) => string, canUse: (id: string) => boolean = () => true) => {
  // QA r3b (N8): only the listed RPs whose status can earn
  const listed = n.rps.filter(canUse);
  const parts = [
    ...((n.regions ?? []).length ? [`Every RP in ${(n.regions ?? []).join(', ')}`] : []),
    ...(listed.length ? [listed.map(rpLabel).join(', ')] : []),
    ...((n.mps ?? []).length ? [`Master partners: ${(n.mps ?? []).map(mpLabel).join(', ')}`] : []),
  ];
  return parts.length ? parts.join('; ') : 'Nobody yet';
};
/** A notice's dates in words (Jovial, 2 Dec): when the applications it covers were created. */
export const datesText = (n: Pick<Notice, 'starts' | 'ends'>) => `Applications created ${dayText(n.starts)} to ${dayText(n.ends)}`;

/** A notice as fields (Finance, 2 Dec: what it gives, when, where and how it combines, without opening its PDF). */
export function noticeFacts(n: Notice): ([string, React.ReactNode] | [string, React.ReactNode, 'wide'])[] {
  return [
    ['Benefit', benefitText(n, uniName)],
    ['Applications created', `${dayText(n.starts)} to ${dayText(n.ends)}`],
    ['Applies to', appliesText(n)],
    // Jovial, 14 Dec: every notice is paid on top; a tiered one says whether its students count toward the RP's own tier
    ...(n.benefit === 'Tiered share' ? ([['Counts toward the RP’s own tier', countsToTier(n) ? 'Yes' : 'No']] as [string, string][]) : []),
    ...(n.benefit === 'Tiered share' ? ([['Retrospective', n.retro ? 'Yes' : 'No']] as [string, string][]) : []),
    ['Notice document', <DocLine key="d" file={n.doc} label={n.name} />, 'wide'],
  ];
}

/**
 * A recruitment partner's Commission tab, GSP side (Jovial, 9 Nov): what the RP earns, for every GSP team that sees
 * the tab. Read only: its agreement (with its details as fields and the document to preview), its own terms, and the
 * notices it's on. Commissions changes it in Setup. No payment details: they're exchanged off the portal (Q45).
 */
export function RpCommissionTab({ rp }: { rp: { id: string; name: string }; me?: string }) {
  const s = useComm();
  const rec = s.records.find((r) => r.rp === rp.id);
  const today = todayIso();
  // QA r3 (B3): the agreement and version in force today; a move or a version still to start is shown under it, with its day
  const agNow = rec ? agreementOn(s, rp.id, today) : undefined;
  const ag = agNow ?? (rec && s.agreements.find((a) => a.id === rec.agreement));
  const moves = rec ? [...rec.moves, { agreement: rec.agreement, from: rec.from }].sort((x, y) => x.from.localeCompare(y.from)) : [];
  const onSince = ag ? moves.filter((m) => m.agreement === ag.id && m.from <= today).pop()?.from ?? rec?.from : undefined;
  const nextMove = moves.find((m) => m.from > today);
  const agVs = ag ? versionsOf<AgreementTerms>(agBodyOf(ag), ag.earlier) : [];
  const agV = versionNow(agVs, today) ?? agVs[0];
  const A = agV?.body;
  const agUp = versionsUpcoming(agVs, today).filter((x) => x !== agV);
  // QA r3b (N8): the engine's own rule (status, listed or in a sales region, region groups included)
  const ctxRp = ctxRps().find((r) => r.id === rp.id);
  const notices = ctxRp ? s.notices.filter((n) => noticeHasRp(n, ctxRp, s.settings.regionGroups)) : [];
  const active = notices.filter((n) => noticeStatus(n, today) === 'Active');
  const others = notices.filter((n) => !active.includes(n)).sort((a, b) => b.starts.localeCompare(a.starts));
  // Jovial, 2 Dec: its master partner's terms, when it has one
  const mpOn = mpTermsOn(s, ctxRps().find((r) => r.id === rp.id), today);
  const mpVs = mpOn ? mpVersions(mpOn.rec) : [];
  const mpV = versionNow(mpVs, today);
  const mpUp = versionsUpcoming(mpVs, today);
  const mpSec = mpOn ? (
    <Section title="Master partner" id="crp-mp" action={<SetupButton tab="mps" open={mpOn.mp} />}>
      <Facts
        items={[
          ['Master partner', mpName(mpOn.mp)],
          ['How GSP pays', mpOn.T.model === 'All through the MP' ? `Commission is paid through ${mpName(mpOn.mp)}: ${rp.name} gets no lines from GSP` : `${mpName(mpOn.mp)} gets ${pct(mpOn.T.share)} ${mpOn.T.fromRp ? 'taken from' : 'on top of'} ${rp.name}’s share`],
          ['MP’s %', `${pct(mpOn.T.share)} of what GSP earns`],
          ['From', <span key="f" className="num">{mpV?.from ? dayText(mpV.from) : 'The start'}{mpUp.map((x) => <UpcomingNote key={x.n} v={x} detail={`${MP_MODEL_LABEL[x.body.model]}, ${pct(x.body.share)}`} />)}</span>],
        ]}
      />
    </Section>
  ) : null;
  if (!rec || !ag || !A)
    return mpOn?.T.model === 'All through the MP' ? (
      mpSec
    ) : (
      <Section title="Commission" id="crp-none" action={<SetupButton tab="rps" open={`new:${rp.id}`}>Add RP record</SetupButton>}>
        <p className="iempty">No commission record yet.</p>
      </Section>
    );
  return (
    <>
      {mpSec}
      <Section title="Agreement" id="crp-ag" note={`Set by ${rec.updated.by} on ${dayText(new Date(rec.updated.at).toISOString())}`} action={<SetupButton tab="rps" open={rp.id} />}>
        <Facts
          items={[
            ['Agreement', ag.name],
            ['On it since', <span key="f" className="num">{onSince ? dayText(onSince) : '—'}{nextMove && <UpcomingNote v={{ n: 0, from: nextMove.from }} text={`Moves to ${s.agreements.find((a) => a.id === nextMove.agreement)?.name ?? 'another agreement'}`} />}</span>],
            ...(agVs.length > 1 && agV ? ([['Version', <span key="v">{`Version ${agV.n} of ${agVs.length}${agV.from ? `, in force since ${dayText(agV.from)}` : ''}`}{agUp.map((x) => <UpcomingNote key={x.n} v={x} detail={x.body.shareType === 'Flat' ? `${pct(x.body.share ?? 0)} flat` : bandsText(x.body.bands)} />)}</span>]] as [string, React.ReactNode][]) : []),
            ...(A.shareType === 'Flat'
              ? ([['Share', `${pct(A.share ?? 0)} of GSP’s commission`]] as [string, string][])
              : ([
                  ['Share', `By enrolments: ${bandsText(A.bands)}`],
                  ['Counted per', A.countedPer],
                ] as [string, string][])),
            ['Retrospective', A.retro ? (A.retroTop ? 'Yes, once the top band is reached' : 'Yes') : 'No'],
            ...(rec.abn ? ([['GST', `Registered, ABN ${rec.abn}`]] as [string, string][]) : []),
            ...(rec.ownFlat != null ? ([['Own flat share', `${pct(rec.ownFlat)} of GSP’s commission, instead of the agreement’s`]] as [string, string][]) : []),
            ['Pay within', `${A.payDays} days of GSP receiving the approved invoice`],
            ['Can claim for', `${A.claimMonths ?? s.settings.rpClaimMonths} months after the study period ends${A.claimMonths == null ? ' (Settings)' : ''}`],
            ['Agreement document', <DocLine key="d" file={A.doc ?? ag.doc} label={ag.name} />, 'wide'],
          ]}
        />
      </Section>
      {/* Jovial, 18 Nov: no per-RP What the RP sees or share after year 1; fixed in the product */}
      {/* Finance, 2 Dec: the active notices with their own fields, so nobody opens a PDF; the rest in a line each */}
      <Section title="Active notices" id="crp-notices" note={active.length ? `${active.length} in force today` : undefined}>
        {active.length ? (
          <ul className="cnotes">
            {active.map((n) => (
              <li key={n.id}>
                <div className="cnotes__top">
                  <span className="cnotes__name">{n.name}</span>
                  <span className="dpill idpill--ok">{noticeStatus(n, today)}</span>
                </div>
                <Facts items={noticeFacts(n)} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="iempty">No notice in force today.</p>
        )}
      </Section>
      {others.length > 0 && (
        <Section title="Other notices" id="crp-notices-other" note="Upcoming and ended">
          <ul className="cnotes cnotes--brief">
            {others.map((n) => (
              <li key={n.id}>
                <details className="cnotes__more">
                  <summary>
                    <span className="cnotes__name">{n.name}</span> <span className="dpill idpill--grey">{noticeStatus(n, today)}</span> <span className="cmuted num">{dayText(n.starts)} to {dayText(n.ends)}</span>
                  </summary>
                  <Facts items={noticeFacts(n)} />
                </details>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

/** Everything a university's terms say, as fields: its Commission tab, and Setup's form when read only. */
export function termsFacts(t: CommState['terms'][number], cur: string): ([string, React.ReactNode] | [string, React.ReactNode, 'wide'])[] {
  // one wording for the tab, Versions and the editor's confirm (Jovial, 2 Dec, A11): words.ts
  const WIDE = new Set(['By program level', 'Exceptions', 'Volume tiers', 'Promotions', 'Additional commission', 'GSP’s bonus schemes', 'Notes']);
  return termsWords(t, cur)
    .filter(([k]) => k !== 'Currency')
    .map(([k, x]) => (WIDE.has(k) ? [k, x.includes('\n') ? <span key={k} className="cpre">{x}</span> : x, 'wide'] : [k, x]));
}

/**
 * A university's Commission tab (Jovial, 9 Nov), for every team that can see the university: its terms as fields,
 * with the currency on every amount, and the contract to preview, so nobody needs Setup or the contract.
 */
export function UniCommissionTab({ uni }: { uni: { id: string; name: string; country: keyof typeof CURRENCY } }) {
  const s = useComm();
  const t = s.terms.find((x) => x.uni === uni.id);
  // QA r3 (B3): the version in force today; one still to start is named under it
  const today = todayIso();
  const vs = t ? termsVersions(t) : [];
  const tv = versionNow(vs, today) ?? vs[0];
  const up = versionsUpcoming(vs, today).filter((x) => x !== tv);
  const cur = tv?.body.currency || t?.currency || CURRENCY[uni.country];
  const group = s.groups.find((g) => g.members.includes(uni.id));
  if (!t)
    return (
      <Section title="Commission terms" id="cuni-none" action={<SetupButton tab="terms" open={`new:${uni.id}`}>Add University terms</SetupButton>}>
        <p className="iempty">No commission terms yet. Commissions enters them before the university goes live.</p>
      </Section>
    );
  return (
    <Section
      title="Commission"
      id="cuni"
      note={`Set by GSP · Finance in Commission Setup. Changes are made there. Last saved by ${t.updated.by} on ${dayText(new Date(t.updated.at).toISOString())}.`}
      action={
        <span className="cuni__acts">
          {t.contract && <ContractButton file={t.contract} label={`${uni.name}: contract`} />}
          <SetupButton tab="terms" open={uni.id} />
        </span>
      }
    >
      <Facts
        items={[
          ['Currency', cur],
          ['Status', <Pill key="st" tone="ok">Entered</Pill>],
          ...(vs.length > 1 && tv ? ([['Version', <span key="v">{`Version ${tv.n} of ${vs.length}${tv.from ? `, in force since ${dayText(tv.from)}` : ''}`}{up.map((x) => <UpcomingNote key={x.n} v={x} text={changesText(x.n, tv.body, x.body, cur)} />)}</span>]] as [string, React.ReactNode][]) : []),
          ...termsFacts({ ...t, ...tv.body }, cur),
          ['Institution partner terms', group ? `${group.name}${group.bands.length ? `: tier ${bandsText(group.bands)}` : ''}${group.bonus.length ? `; ${group.bonus.map((b) => `${b.name}: ${bonusText(b, cur)}`).join('; ')}` : ''}` : 'None', 'wide'],
        ]}
      />
    </Section>
  );
}

/** One commission item: its totals, then its transactions. */
function ItemCard({ item, rp, rpView, sumOnly }: { item: Item; rp?: boolean; rpView?: boolean; sumOnly?: boolean }) {
  const s = useComm();
  // the RP never sees GSP's rate, GSP's amount or its share of GSP's commission (9 Nov)
  const hidden = item.side === 'rp' && !rpView ? item.txs.filter((t) => t.rpSees === false).length : 0;
  const note = item.side === 'uni' ? 'What the university pays GSP.' : rpView ? 'What GSP pays you for this application, line by line.' : `What GSP pays the RP: its share of the university’s base lines at its own band, and its own bonuses.${hidden ? ` The RP isn’t shown ${hidden} of these ${item.txs.length} lines (its record’s What the RP sees).` : ''}`;
  return (
    <Section title={item.label} id={`citem-${item.side}`} note={note}>
      {item.note ? (
        <p className="iempty">{item.note}</p>
      ) : (
        <>
          <dl className="citem__sum">
            <div>
              <dt>{item.side === 'uni' ? 'Total expected' : rpView ? 'Total you earn' : 'Total the RP earns'}</dt>
              <dd className="num">{totalsText(item.totals)}</dd>
            </div>
            <div>
              <dt>{item.side === 'uni' ? 'Received so far' : 'Paid so far'}</dt>
              <dd className="num">{totalsText(item.settled)}</dd>
            </div>
          </dl>
          {!sumOnly && <TxTable txs={item.txs} rp={rp} rpView={rpView} caption={item.label} amountNote={rp ? `To question an amount, email ${s.settings.disputeEmail} with the transaction ID.` : undefined} />}
        </>
      )}
    </Section>
  );
}

/**
 * This application's terms, at the top of its Commission tab (Deepesh, 10 Nov): the fee, how the university pays, what
 * it pays GSP and what the RP gets, so each line below reads as simple arithmetic. The RP sees its fee, how it's paid
 * and its own terms, never GSP's rate (9 Nov).
 */
function AppTerms({ lines, rpOnly }: { lines: AppLines; rpOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const m = lines.summary;
  const cur = m.currency;
  if (m.fee === undefined) return null;
  const fee = `${money(m.fee, cur)} a year${m.scholarship ? `, less a ${money(m.scholarship, cur)} scholarship` : ''}`;
  const paid = `${m.payUnit === 'Year' ? 'Once a year' : `Each ${m.payUnit?.toLowerCase()}`}, for ${m.chargeable?.toLowerCase()}${m.periods ? ` (${m.periods} ${m.periods === 1 ? 'payment' : 'payments'} on this student)` : ''}`;
  const rpTerms = rpOnly ? [m.rpTerms, m.rpShare?.replace('GSP’s base commission', 'GSP’s commission'), m.rpLater].filter(Boolean).join('; ') || '—' : m.rpShare ? `${m.rpShare} (${m.rpShareWhy})${m.rpLater ? `; ${m.rpLater}` : ''}` : '—';
  // Q139 (Jovial, 16 Nov): folded to one row, the numbers the lines below are worked out from; the rest on request
  const row = [money(m.fee, cur) + ' a year', m.payUnit === 'Year' ? 'once a year' : `each ${m.payUnit?.toLowerCase()}`, ...(rpOnly ? [] : [m.uniRate ? `GSP ${m.uniRate}` : '']), rpOnly ? (m.rpShare ? `you ${m.rpShare.replace(/ of GSP’s.*$/, '')}` : '') : m.rpShare ? `RP ${m.rpShare.replace(/ of GSP’s.*$/, '')}` : ''].filter(Boolean).join(' · ');
  return (
    <section className="card irsec capp-terms" aria-labelledby="capp-terms">
      <div className="capp-terms__row">
        <h2 className="irsec__title" id="capp-terms">
          {rpOnly ? 'Your terms' : 'Terms'}
        </h2>
        <span className="capp-terms__sum num">{row}</span>
        <button type="button" className="btn btn--link" aria-expanded={open} aria-controls="capp-terms-more" onClick={() => setOpen((x) => !x)}>
          {open ? 'Hide' : 'Show all'}
          <Icon name="chevronDown" size={16} />
        </button>
      </div>
      {open && (
        <div id="capp-terms-more" className="capp-terms__more">
          <p className="irsec__note">{rpOnly ? 'What your commission on this student is worked out from.' : 'What every line below is worked out from. The RP sees the fee, how it’s paid and its own terms, never GSP’s rate.'}</p>
          <Facts
            items={[
              ['Final tuition fee', fee],
              ['Commission is paid', paid],
              ...(rpOnly ? [] : ([['Earned on', m.trigger ?? '—'], ['University pays GSP', m.uniRate ? `${m.uniRate}${m.uniRateWhy ? ` (${m.uniRateWhy})` : ''}` : '—']] as [string, string][])),
              [rpOnly ? 'Your terms' : 'GSP pays the RP', rpTerms, 'wide'],
              ...(rpOnly ? [] : ([['Terms in force', lines.terms ?? 'None', 'wide']] as [string, string, 'wide'][])),
            ]}
          />
        </div>
      )}
    </section>
  );
}

/** Q139 (Jovial, 16 Nov): an application's exceptions, at the top of its Commission tab. GSP only. */
function Exceptions({ lines }: { lines: AppLines }) {
  if (!lines.exceptions.length) return null;
  return (
    <section className="card capp-exc" aria-labelledby="capp-exc" role="region">
      <h2 className="capp-exc__t" id="capp-exc">
        <Icon name="alert" size={18} />
        {lines.exceptions.length === 1 ? 'Exception' : `${lines.exceptions.length} exceptions`}
      </h2>
      <ul>
        {lines.exceptions.map((x) => (
          <li key={x.type}>
            <span className="iw-strong">{x.type}:</span> {x.text}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** GSP's views of an application: where it stands in its tiers and bonus progress (its exceptions are on top). */
function Standing({ lines }: { lines: AppLines }) {
  if (!lines.tiers.length && !lines.progress.length) return null;
  return (
    <Section title="Tiers" id="capp-standing" note="GSP’s view only. The RP never sees this.">
      {(lines.tiers.length > 0 || lines.progress.length > 0) && (
        <div className="cmeter">
          {lines.tiers.map((t) => (
            <div key={`${t.who}-${t.name}`} className="cmeter__row">
              <div className="cmeter__t">
                <span>
                  {t.who === 'group' ? 'IP tier' : 'University tier'}: {t.name}, {t.window}
                </span>
                <span className="num">
                  Student {t.rank} of {t.total} · band {t.band} · {pct(t.pct)}
                  {t.retro ? ' (retrospective)' : ''}
                </span>
              </div>
            </div>
          ))}
          {lines.progress.map((p) => (
            <div key={p.name} className="cmeter__row">
              <div className="cmeter__t">
                <span>{p.name}</span>
                <span className="num">
                  {p.have} of {p.need}
                </span>
              </div>
              <div className="cmeter__bar" role="progressbar" aria-label={p.name} aria-valuemin={0} aria-valuemax={p.need} aria-valuenow={Math.min(p.have, p.need)}>
                <span style={{ width: `${Math.min(100, (p.have / Math.max(1, p.need)) * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

/**
 * An application's Commission tab (Jovial, 9 Nov): the money on one application, as two commission items, University →
 * GSP and GSP → RP, each with its transactions. GSP's roles see both; the RP (`rpOnly`) sees only GSP → RP.
 */
export function AppCommissionTab({ a, s, rpOnly, apps, students }: { a: Application; s: Student; rpOnly?: boolean; apps?: Application[]; students?: Student[] }) {
  const st = useComm();
  // with each line's ID and, once acted on, as it was kept (the portal keeps them in the store). Jovial, 13 Nov: tiers
  // count every enrolment in the portal, as Commission lines does, so a band reads the same everywhere
  const res = useMemo(() => {
    const extra = enrolmentsOf(apps ? [a, ...apps.filter((x) => x.id !== a.id)] : [a], students ? [s, ...students.filter((x) => x.id !== s.id)] : [s]);
    return compute(settleAll(st, ctxOf(), extra), ctxOf(), extra);
  }, [st, a, s, apps, students]);
  const lines = res.byApp.get(a.id);
  const viewOnly = useViewOnly();
  const [msg, setMsg] = useState('');
  // Suman, 18 Nov (Jovial: ok): Finance works an application's lines here with the same menus as Commission lines
  const work = !rpOnly && !viewOnly;
  if (!lines)
    return (
      <Section title="Commission" id="capp-none">
        <p className="iempty">Commission is worked out from {forecastName()}, once the tuition fee is in, as an estimate until {fullName(s)} enrols.</p>
        <EarlyEstimate a={a} rpOnly={rpOnly} />
        {/* E32 (Jovial, 2 Dec): Finance can add a line by hand at any stage, even when the application doesn't earn */}
        {!rpOnly && (
          <EditOnly>
            <AppActions app={a.id} res={res} by={FIN_USER.name} addOnly currency={uniCurrency(ctxOf().course(a.courseId)?.uni ?? '')} />
          </EditOnly>
        )}
      </Section>
    );
  return (
    <div className="capp">
      {!rpOnly && <Exceptions lines={lines} />}
      <CommissionSummary uni={lines.uniItem} rp={lines.rpItem} rpOnly={rpOnly} />
      {/* Jovial, 8 Dec: Add lines and Student withdrew come after the summary */}
      {!rpOnly && (
        <EditOnly>
          <AppActions app={a.id} res={res} by={FIN_USER.name} />
        </EditOnly>
      )}
      <AppTerms lines={lines} rpOnly={rpOnly} />
      {!rpOnly && <WhoSees lines={lines} notices={st.notices} />}
      {!rpOnly && <Standing lines={lines} />}
      {work ? (
        <>
          {msg && (
            <p className="cmuted" role="status">
              {msg}
            </p>
          )}
          <Lines apps={apps ?? [a]} students={students ?? [s]} who={{ name: FIN_USER.name, email: FIN_USER.email, role: FIN_USER.role, region: '' }} say={setMsg} onlyApp={a.id} />
        </>
      ) : (
        <>
          {!rpOnly && <ItemCard item={lines.uniItem} />}
          <ItemCard item={rpOnly ? shownToRp(lines.rpItem) : lines.rpItem} rp rpView={rpOnly} />
        </>
      )}
      {!rpOnly && <RpInvoices ids={lines.rpItem.txs.map((t) => t.id)} invoices={st.rpInvoices} />}
    </div>
  );
}


/**
 * Jovial and Suman, 8 Dec: what this application earns, by kind of commission (base, additional, promotion, tier, bonus,
 * adjustments and credit notes), from the university and to the RP, in one small table at the top of its Commission tab.
 * Summed from the application's lines: Expected and Received for University → GSP, Payable and Paid for GSP → RP (lines
 * that count toward nothing are left out). The RP sees only its own side, as Earned and Paid, of the lines it's shown.
 */
type Sums = Record<string, number>;
const addTo = (m: Sums, cur: string, n: number) => (m[cur] = Math.round(((m[cur] ?? 0) + n) * 100) / 100);
const kindLabel = (k: string) => (k === TX_TYPES[0] ? 'Base commission' : k);
function sumsOf(txs: Item['txs'], side: 'uni' | 'rp') {
  const by = new Map<string, { due: Sums; got: Sums }>();
  txs.forEach((t) => {
    const g = groupOf(side, t.status);
    if (g === 'none') return;
    const k = t.type;
    const row = by.get(k) ?? { due: {}, got: {} };
    addTo(row.due, t.currency, t.amount);
    // what came in or went out so far: a paid line in full, else what's been received on it
    const got = g === 'paid' ? t.amount : side === 'uni' ? t.received ?? 0 : 0;
    if (got) addTo(row.got, t.currency, got);
    by.set(k, row);
  });
  return by;
}
/**
 * UI review A9 (8 Dec): before an application has lines, the tab says what to expect, from the same estimate Find
 * courses uses (R523: the RP's base % × GSP's rate for the level × the first-year fee), and which terms it comes
 * from. Nothing when the university has no terms or the RP isn't shown course commission.
 */
function EarlyEstimate({ a, rpOnly }: { a: Application; rpOnly?: boolean }) {
  const st = useComm();
  const c = courseOf(a);
  const rp = ctxRps().find((r) => r.name === (a.rp ?? HOME_RP));
  const today = todayIso();
  const gsp = rpOnly ? null : estimateFor(st, c, null, today);
  const mine = rp ? estimateFor(st, c, rp.id, today) : null;
  if (!gsp && !mine) return <p className="cmuted">No estimate yet: {c.uni.name} has no commission terms in force.</p>;
  const rows: [string, React.ReactNode][] = [];
  if (gsp) rows.push([`What GSP expects from ${c.uni.name}`, `≈ ${money(gsp.amount, gsp.currency)} on the first-year fee`]);
  if (mine) rows.push([rpOnly ? 'What you can expect' : `What ${rp!.name} can expect`, `≈ ${money(mine.amount, mine.currency)}`]);
  rows.push(['Worked out from', `${c.uni.name}’s terms in force today; firm once ${forecastName()} is reached and the fee is entered`]);
  return <Facts items={rows} />;
}

export function CommissionSummary({ uni, rp, rpOnly }: { uni?: Item; rp: Item; rpOnly?: boolean }) {
  const u = !rpOnly && uni ? sumsOf(uni.txs, 'uni') : new Map<string, { due: Sums; got: Sums }>();
  const r = sumsOf(rpOnly ? rp.txs.filter((t) => t.rpSees !== false) : rp.txs, 'rp');
  const kinds = [...TX_TYPES].filter((k) => u.has(k) || r.has(k));
  if (!kinds.length) return null;
  const total = (m: Map<string, { due: Sums; got: Sums }>, f: 'due' | 'got') => {
    const out: Sums = {};
    m.forEach((v) => Object.entries(v[f]).forEach(([c, n]) => addTo(out, c, n)));
    return out;
  };
  const cell = (x?: Sums) => <td className="num">{x && Object.keys(x).length ? totalsText(x) : '—'}</td>;
  return (
    <section className="card capp-sum" aria-labelledby="capp-sum-t">
      <h2 className="irsec__title" id="capp-sum-t">
        {rpOnly ? 'Your commission by kind' : 'Commission by kind'}
      </h2>
      <div className="capp-sum__wrap">
        <table className="capp-sum__t">
          <thead>
            {!rpOnly && (
              <tr className="capp-sum__groups">
                <td />
                <th scope="colgroup" colSpan={2}>
                  University → GSP
                </th>
                <th scope="colgroup" colSpan={2}>
                  GSP → RP
                </th>
              </tr>
            )}
            <tr>
              <th scope="col">Kind</th>
              {!rpOnly && (
                <>
                  <th scope="col" className="num">Expected</th>
                  <th scope="col" className="num">Received</th>
                </>
              )}
              <th scope="col" className="num">{rpOnly ? 'Earned' : 'Payable'}</th>
              <th scope="col" className="num">Paid</th>
            </tr>
          </thead>
          <tbody>
            {kinds.map((k) => (
              <tr key={k}>
                <th scope="row">{kindLabel(k)}</th>
                {!rpOnly && (
                  <>
                    {cell(u.get(k)?.due)}
                    {cell(u.get(k)?.got)}
                  </>
                )}
                {cell(r.get(k)?.due)}
                {cell(r.get(k)?.got)}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              {!rpOnly && (
                <>
                  {cell(total(u, 'due'))}
                  {cell(total(u, 'got'))}
                </>
              )}
              {cell(total(r, 'due'))}
              {cell(total(r, 'got'))}
            </tr>
          </tfoot>
        </table>
      </div>
      {[!rpOnly && uni?.note ? `${uni.label}: ${uni.note}` : '', rp.note ? `${rpOnly ? 'Your commission' : rp.label}: ${rp.note}` : ''].filter(Boolean).map((n) => (
        <p key={n} className="capp-sum__note">
          {n}
        </p>
      ))}
    </section>
  );
}

/** Suman, 18 Nov: the RP's invoices for this application's lines, to look at again or download. */
function RpInvoices({ ids, invoices }: { ids: string[]; invoices: CommState['rpInvoices'] }) {
  const mine = invoices.filter((i) => i.txs.some((t) => ids.includes(t)));
  if (!mine.length) return null;
  return (
    <Section title="The RP's invoices" id="capp-rpinv" note="Invoices the RP uploaded for these lines.">
      <ul className="clines__inv">
        {mine.map((i) => (
          <li key={i.id}>
            <span className="cinv__t">
              <span className="iw-strong">{i.file.name}</span>
              <span className="iw-sub">
                {rpName(i.rp)} · {i.txs.filter((t) => ids.includes(t)).join(', ')} · {i.state}
                {i.reason ? `: ${i.reason}` : ''} · sent {dayText(new Date(i.at).toISOString())}
              </span>
            </span>
            <DocButtons d={{ name: `${rpName(i.rp)}: invoice`, file: i.file.name }} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

/**
 * Who sees what (Jovial, 14 Dec, from Deepesh's "show, don't explain"): the same GSP → RP lines as Finance sees them
 * (every line, by where it comes from: the RP's agreement, or a notice), as the RP sees them (only the lines Finance has
 * asked it to invoice, or that its view shows, in its own words) and as a BDM sees them (none: 13 Nov). All read from
 * the lines the engine works out; nothing is written in here but the column names.
 */
function WhoSees({ lines, notices }: { lines: AppLines; notices: Notice[] }) {
  const txs = lines.rpItem.txs.filter((t) => groupOf('rp', t.status) !== 'none');
  if (!txs.length) return null;
  const nameOf = (id?: string) => notices.find((n) => n.id === id)?.name;
  const used = (lines.rpUsed?.notices ?? []).map(nameOf).filter(Boolean) as string[];
  // where a line comes from: a notice's own line, else the RP's agreement (with any notice share added on top)
  const sourceOf = (t: (typeof txs)[number]) => (t.notice ? `Notice: ${nameOf(t.notice) ?? t.notice}` : `Agreement${lines.summary?.rpTerms && !lines.summary.rpTerms.startsWith('Notice') ? `: ${lines.summary.rpTerms}` : ''}`);
  const groups = [...new Set(txs.map(sourceOf))].map((g) => ({ g, xs: txs.filter((t) => sourceOf(t) === g) }));
  const rpSide = shownToRp(lines.rpItem).txs.filter((t) => groupOf('rp', t.status) !== 'none');
  return (
    <Section title="Who sees what" id="capp-who">
      <p className="cmuted">The RP’s lines for this application, as each side sees them.{used.length ? ` Notices that apply: ${used.join(', ')} (paid on top of the agreement).` : ''}</p>
      <div className="cwho">
        <div className="cwho__col">
          <h4 className="cwho__h">GSP · Finance</h4>
          {groups.map(({ g, xs }) => (
            <div key={g} className="cwho__grp">
              <p className="cwho__src">{g}</p>
              <ul className="cwho__list">
                {xs.map((t) => (
                  <li key={t.id}>
                    <span>{t.what}</span>
                    <span className="num">{money(t.amount, t.currency)}</span>
                    <StatusPill s={t.status} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="cwho__col">
          <h4 className="cwho__h">{rpName(lines.rp)} (the RP)</h4>
          {rpSide.length ? (
            <ul className="cwho__list">
              {rpSide.map((t) => (
                <li key={t.id}>
                  <span>{t.rpWhat}</span>
                  <span className="num">{money(t.amount, t.currency)}</span>
                  <StatusPill s={t.status} rpView />
                </li>
              ))}
            </ul>
          ) : (
            <p className="cmuted">Nothing yet: the RP sees a line once Finance requests its invoice.</p>
          )}
          {rpSide.length < txs.length && <p className="cmuted">{`${txs.length - rpSide.length} more ${txs.length - rpSide.length === 1 ? 'line isn’t' : 'lines aren’t'} shown to the RP yet.`}</p>}
        </div>
        <div className="cwho__col">
          <h4 className="cwho__h">BDM</h4>
          <p className="cmuted">Nothing: BDMs don’t see commission.</p>
        </div>
      </div>
    </Section>
  );
}

/** The RP's own view of its item: only the lines it's shown (Jovial, 11 Nov), with totals of those. */
function shownToRp(item: Item): Item {
  const txs = item.txs.filter((t) => t.rpSees !== false);
  const live = txs.filter((t) => groupOf('rp', t.status) !== 'none');
  return { ...item, txs, totals: sumBy(live), settled: sumBy(live.filter((t) => groupOf('rp', t.status) === 'paid')) };
}

export { StatusPill };

/** An agreement's terms as one version (no id, name, status or stamps). */
const agBodyOf = (a: { id: string; name: string; status: unknown; created: unknown; updated: unknown; earlier: unknown } & AgreementTerms): AgreementTerms => {
  const { id: _i, name: _n, status: _s, created: _c, updated: _u, earlier: _e, ...body } = a;
  return body;
};
