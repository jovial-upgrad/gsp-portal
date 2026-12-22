import { FIN_USER } from '../user';
import { useMemo, useState } from 'react';
import { Icon } from '../../components/Icon';
import { useViewOnly } from '../../proto/viewOnly';
import { Lines } from './Lines';
import { Facts, Pill, Section } from '../../institution/records/parts';
import { DocButtons, PreviewSheet } from '../../components/DocView';
import { Button } from '../../components/Button';
import './appcomm-n.css';
import { mpName, rpName, uniName } from './store';
import { CURRENCY } from '../../data/courses';
import { fullName, type Student } from '../../data/students';
import type { Application } from '../../data/applications';
import { ContractButton, DocList, SetupButton, StatusPill, TxTable, type DocItem } from './parts';
import { bandStanding, compute, mpTermsOn, noticeHasRp, settleAll, noticeStatus, sumBy, totalsText, type AppLines, type Item } from './engine';
import { contractMissing, ctxOf, ctxRps, ctxUnis, enrolmentsOf, forecastName, pastTriggerFrom, triggerBlock, useComm } from './store';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useCanEdit } from '../../proto/commAccess';
import { countsToTier, MP_MODEL_LABEL, TX_TYPES, groupOf, intakeText, bandsText, benefitText, shareText, bonusText, dayText, money, pct, sizeText, type CommState, type FileRef, type GroupTerms, type Notice } from './model';
import { changesText, groupTermsOf, groupWords, termsVersions, termsWords, versionNow, versionsOf, versionsUpcoming } from './words';
import { UpcomingNote } from './Versions';
import { mpVersions } from './MpTerms';
import { agreementOn } from './engine';
import type { AgreementTerms } from './model';
import { todayIso } from '../../institution/data/records';
import { estimateFor } from './estimate';
import { courseOf, statusText } from '../../data/applications';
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
    ['Notice document', fileText(n.doc), 'wide'],
  ];
}

/** Nesil's Preview button for a document in a section's head (an agreement or a notice). */
function PreviewButton({ file, label }: { file: FileRef | null | undefined; label: string }) {
  const [open, setOpen] = useState(false);
  if (!file) return null;
  return (
    <>
      <Button variant="secondary" size="sm" iconLeft={<Icon name="eye" size={16} />} className="rpc-prev" onClick={() => setOpen(true)}>
        Preview<span className="vh"> {file.name}</span>
      </Button>
      {/* Jovial, 16 Dec: no Close at the bottom of the commission previews; the header's close shuts it */}
      <PreviewSheet d={{ name: label, file: file.name }} open={open} onClose={() => setOpen(false)} closeButton={false} />
    </>
  );
}
/** A document as Nesil names it in a field: its file and size. */
const fileText = (file: FileRef | null | undefined) => (file ? <span className="num">{`${file.name} · ${sizeText(file.size)}`}</span> : 'Not added');
/** A notice in one line, as Nesil lists it (Jovial, 16 Dec): its dates, where it applies and its benefit; a tiered one adds how it counts. */
const noticeLine = (n: Notice) =>
  [`${dayText(n.starts)} to ${dayText(n.ends)}`, appliesText(n), benefitText(n, uniName), ...(n.benefit === 'Tiered share' ? [`Counts toward the RP’s own tier: ${countsToTier(n) ? 'yes' : 'no'}`, `Retrospective: ${n.retro ? 'yes' : 'no'}`] : [])].join(' · ');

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
  // R753 (Q-REC11): where the RP stands in its agreement's bands today
  const stand = rec ? bandStanding(s, ctxOf(), rp.id) : null;
  // QA r3b (N8): the engine's own rule (status, listed or in a sales region, region groups included)
  const ctxRp = ctxRps().find((r) => r.id === rp.id);
  const notices = ctxRp ? s.notices.filter((n) => noticeHasRp(n, ctxRp, s.settings.regionGroups)) : [];
  // Jovial, 16 Dec (Nesil's list): active first, then upcoming, then ended; the latest first within each
  const RANK: Record<string, number> = { Active: 0, Upcoming: 1 };
  const listed = [...notices].sort((a, b) => (RANK[noticeStatus(a, today)] ?? 2) - (RANK[noticeStatus(b, today)] ?? 2) || b.starts.localeCompare(a.starts));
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
      <Section title="Commission" id="crp-none">
        {/* Jovial, 21 Dec (R747): no Add RP record; the record is made when RP Ops accepts the RP's signed agreement (R597) */}
        <p className="rpc-none">No commission record yet. It’s made when {rp.name}’s signed agreement is accepted.</p>
      </Section>
    );
  // Jovial, 16 Dec: Nesil's layout: the agreement first, then one Notices list (each with its dates, where it applies,
  // its benefit and its document), then the master partner. No Paid to: payment details are exchanged off the portal (Q45)
  return (
    <>
      <Section title="Agreement" id="crp-ag" note={`Set by GSP · Finance in Commission Setup. Changes are made there. Last saved by ${rec.updated.by} on ${dayText(new Date(rec.updated.at).toISOString())}.`}
        action={
          <span className="rpc-acts">
            <PreviewButton file={A.doc ?? ag.doc} label={ag.name} />
            <SetupButton tab="rps" open={rp.id} />
          </span>
        }
      >
        <Facts
          items={[
            ['Agreement', ag.name],
            // Jovial, 22 Dec (R911): the agreement's version in force today
            ['Version', <span key="v" className="num">{`Version ${agV.n} of ${agVs.length}${agV.from ? `, since ${dayText(agV.from)}` : ''}`}</span>],
            ['From', <span key="f" className="num">{onSince ? dayText(onSince) : '—'}{nextMove && <UpcomingNote v={{ n: 0, from: nextMove.from }} text={`Moves to ${s.agreements.find((a) => a.id === nextMove.agreement)?.name ?? 'another agreement'}`} />}</span>],
            ['Share of GSP’s commission', A.shareType === 'Flat' ? shareText(A) : <span key="s">{shareText(A)}<span className="rpc-sub num">{A.bands.map((b) => bandsText([b])).join(' · ')}</span>{agUp.map((x) => <UpcomingNote key={x.n} v={x} detail={x.body.shareType === 'Flat' ? `${pct(x.body.share ?? 0)} flat` : bandsText(x.body.bands)} />)}</span>],
            // R753 (Q-REC11): the band the RP is in now, from its enrolments this window (a tiered agreement)
            ...(stand && A.shareType !== 'Flat' ? ([['Band now', <span key="b" className="num">{`${pct(stand.share)}, ${stand.count} ${stand.count === 1 ? "enrolment" : "enrolments"} in ${stand.window}`}</span>]] as [string, React.ReactNode][]) : []),
            ...(rec.ownFlat != null ? ([['Own terms', `${pct(rec.ownFlat)} flat, in place of the agreement’s share`, 'wide']] as [string, string, 'wide'][]) : []),
            ['Counted per', A.shareType === 'Flat' ? 'Not tiered' : A.countedPer],
            ['Retrospective', A.retro ? (A.retroTop ? 'Yes, once the top band is reached' : 'Yes') : 'No'],
            ['Pay within', `${A.payDays} days of GSP receiving the approved invoice`],
            ['The RP can claim for', `${s.settings.rpClaimMonths} months after the study period ends (Settings)`],
            ['Registered for tax', rec.abn ? `Yes: GST on GSP’s filled-in invoice` : 'No'],
            // R753 (Q-REC11): the ABN, when it's registered
            ...(rec.abn ? ([['ABN', <span key="abn" className="num">{rec.abn}</span>]] as [string, React.ReactNode][]) : []),
          ]}
        />
      </Section>
      {/* Jovial, 22 Dec (R912): the signed agreement, the agreement document and each notice's document, with Preview and Download */}
      <Section title="Documents" id="crp-docs" note="From Commission Setup and the RP’s accepted agreement.">
        <DocList
          label={`${rp.name}’s commission documents`}
          items={[
            { key: 'signed', label: 'Signed agreement', file: rec.signed, title: `${rp.name}: signed ${ag.name}` },
            { key: 'ag', label: `${ag.name}, version ${agV.n}`, file: A.doc ?? ag.doc, title: ag.name },
            ...listed.map((n): DocItem => ({ key: n.id, label: `Notice: ${n.name}`, file: n.doc, sub: noticeStatus(n, today) })),
          ]}
        />
      </Section>
      {/* Jovial, 18 Nov: no per-RP What the RP sees or share after year 1; fixed in the product */}
      <Section title="Notices" id="crp-notices" note={notices.length ? `${notices.length} granted to ${rp.name}.` : 'Offers for a time, granted in Commission Setup.'}>
        {notices.length ? (
          <ul className="rpc-notices">
            {listed.map((n) => {
              const st = noticeStatus(n, today);
              return (
                <li key={n.id}>
                  <div className="rpc-notices__row">
                    <span className="rpc-notices__t">
                      <span className="rpc-notices__name">
                        {n.name} <Pill tone={st === 'Active' ? 'ok' : st === 'Upcoming' ? 'uni' : 'grey'}>{st}</Pill>
                      </span>
                      <span className="rpc-notices__sub">{noticeLine(n)}</span>
                      {n.doc && <span className="rpc-notices__sub">{n.doc.name}</span>}
                    </span>
                    <PreviewButton file={n.doc} label={`Notice: ${n.name}`} />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rpc-none">No notices granted to {rp.name}.</p>
        )}
      </Section>
      {mpSec}
    </>
  );
}

/**
 * A Master Partner's Commission tab (Jovial, 2 Dec; 22 Dec, R913): its MP terms from Finance › Setup › Master partner
 * terms (the version in force today), read only, with Edit in Setup; then the MP terms document to preview and download.
 */
export function MpCommissionTab({ mp, rps }: { mp: { id: string; name: string }; rps: number }) {
  const s = useComm();
  const today = todayIso();
  const rec = (s.mpTerms ?? []).find((x) => x.mp === mp.id);
  const vs = rec ? mpVersions(rec) : [];
  const cv = versionNow(vs, today) ?? vs[0];
  const up = versionsUpcoming(vs, today).filter((x) => x !== cv);
  const T = cv?.body;
  return (
    <>
      <Section title="Commission terms" id="omp-terms" note={rec ? `Set by GSP · Finance in Commission Setup. Changes are made there. Last saved by ${rec.updated.by} on ${dayText(new Date(rec.updated.at).toISOString())}.` : undefined} action={rec ? <SetupButton tab="mps" open={mp.id} /> : undefined}>
        {/* Jovial, 2 Dec: one source, Finance's Setup › Master partner terms; read only here */}
        <Facts
          items={[
            ['How GSP pays it', T ? MP_MODEL_LABEL[T.model] : <span key="m" className="muted">No terms yet: Finance sets them in Setup › Master partner terms</span>],
            ...(T && cv
              ? ([
                  ['Share of what GSP earns', <span key="s" className="num">{`${pct(T.share)}${T.model === 'MP on top' ? (T.fromRp ? ' (taken from the RP’s share)' : ' (on top of the RP’s share)') : ''}`}</span>],
                  // Jovial, 22 Dec (R911): the version in force today, and one still to start under it
                  ['Version', <span key="v" className="num">{`Version ${cv.n} of ${vs.length}`}{up.map((x) => <UpcomingNote key={x.n} v={x} detail={`${MP_MODEL_LABEL[x.body.model]}, ${pct(x.body.share)}`} />)}</span>],
                  // QA r3 (B3): the day the version in force today started, not the newest version's
                  ['From', <span key="f" className="num">{cv.from ? dayText(cv.from) : 'The start'}</span>],
                  ['Pay within', `${T.payDays} days of its invoice being approved`],
                ] as [string, React.ReactNode][])
              : []),
            ['RPs under it', <span key="n" className="num">{rps}</span>],
          ]}
        />
      </Section>
      {rec && T && (
        <Section title="Documents" id="omp-docs" note="From Commission Setup › Master partner terms.">
          <DocList label={`${mp.name}’s commission documents`} items={[{ key: 'mpt', label: `MP terms, version ${cv!.n}`, file: T.doc, title: `${mp.name}: MP terms` }]} />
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
 * An institution partner's Commission tab (Jovial, 21 Dec, R754, Q-REC15): its IP terms from Finance › Setup › Institution
 * partners (the version in force today), read only, with Edit in Setup; then its universities and whether each has
 * University terms. No rate, bonus or invoicing card on the record: the terms live in Setup.
 */
export function IpCommissionTab({ ip }: { ip: { id: string; name: string } }) {
  const s = useComm();
  const today = todayIso();
  const g = s.groups.find((x) => x.ip === ip.id);
  const unis = ctxUnis().filter((u) => u.ip === ip.id);
  const vs = g ? versionsOf<GroupTerms>(groupTermsOf(g), g.earlier) : [];
  const cv = versionNow(vs, today) ?? vs[0];
  const up = versionsUpcoming(vs, today).filter((x) => x !== cv);
  const home = ctxUnis().find((u) => u.id === (cv?.body.members[0] ?? unis[0]?.id))?.country;
  const cur = home ? CURRENCY[home] : '';
  return (
    <>
      {g && cv ? (
        <Section title="IP terms" id="cip-terms" note={`Set by GSP · Finance in Commission Setup. Changes are made there. Last saved by ${g.updated.by} on ${dayText(new Date(g.updated.at).toISOString())}.`} action={<SetupButton tab="groups" open={g.id} />}>
          <Facts items={[...groupWords(cv.body, cur, uniName).map(([k, v]) => [k, v] as [string, React.ReactNode]), ...(up.length ? ([['Changes', <span key="u">{up.map((x) => <UpcomingNote key={x.n} v={x} />)}</span>]] as [string, React.ReactNode][]) : [])]} />
        </Section>
      ) : (
        <Section title="IP terms" id="cip-none">
          <p className="iempty">No IP terms yet. Finance sets them in Commission Setup › Institution partners.</p>
        </Section>
      )}
      <Section title="Universities" id="cip-unis" note={`${unis.length} ${unis.length === 1 ? 'university' : 'universities'} through ${ip.name}. Each has its own University terms in Setup.`}>
        {unis.length ? (
          <ul className="rpc-notices">
            {unis.map((u) => {
              const t = s.terms.find((x) => x.uni === u.id);
              return (
                <li key={u.id}>
                  <div className="rpc-notices__row">
                    <span className="rpc-notices__t">
                      <span className="rpc-notices__name">
                        {u.name} <Pill tone={t ? 'ok' : 'grey'}>{t ? 'Terms entered' : 'No terms yet'}</Pill>
                      </span>
                      <span className="rpc-notices__sub">{u.country}{g && !(cv?.body.members ?? []).includes(u.id) ? ' · doesn’t count toward the IP tier' : ''}</span>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rpc-none">No universities linked to {ip.name} yet.</p>
        )}
      </Section>
    </>
  );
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
          ...(vs.length > 1 && tv ? ([['Version', <span key="v">{`Version ${tv.n} of ${vs.length}${tv.from ? `, active since ${dayText(tv.from)}` : ''}`}{up.map((x) => <UpcomingNote key={x.n} v={x} text={changesText(x.n, tv.body, x.body, cur)} />)}</span>]] as [string, React.ReactNode][]) : []),
          ...termsFacts({ ...t, ...tv.body }, cur),
          ['Institution partner terms', group ? `${group.name}${group.bands.length ? `: tier ${bandsText(group.bands)}` : ''}${group.bonus.length ? `; ${group.bonus.map((b) => `${b.name}: ${bonusText(b, cur)}`).join('; ')}` : ''}` : 'None', 'wide'],
        ]}
      />
    </Section>
  );
}

/** "University → GSP" with Nesil's arrow between the two sides. */
const Dir = ({ label }: { label: string }) => {
  const [a, b] = label.split(' → ');
  return b === undefined ? (
    <>{label}</>
  ) : (
    <>
      {a} <Icon name="arrowRight" size={18} />
      <span className="vh"> to </span> {b}
    </>
  );
};

/** Nesil's two totals over a side's lines. */
const Totals = ({ items }: { items: [string, string][] }) => (
  <dl className="apc__facts">
    {items.map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd className="num">{v}</dd>
      </div>
    ))}
  </dl>
);

/** One commission item, as Nesil's card: its title, what it is, its totals, then its transactions edge to edge. */
function ItemCard({ item, rp, rpView, sumOnly }: { item: Item; rp?: boolean; rpView?: boolean; sumOnly?: boolean }) {
  const s = useComm();
  // the RP never sees GSP's rate, GSP's amount or its share of GSP's commission (9 Nov)
  const hidden = item.side === 'rp' && !rpView ? item.txs.filter((t) => t.rpSees === false).length : 0;
  const note = item.side === 'uni' ? 'What the university pays GSP.' : rpView ? 'What GSP pays you for this application, line by line.' : `What GSP pays the RP: its share of the university’s base lines at its own band, and its own bonuses.${hidden ? ` The RP isn’t shown ${hidden} of these ${item.txs.length} lines (its record’s What the RP sees).` : ''}`;
  const hid = `citem-${item.side}`;
  return (
    <section className="card apc" aria-labelledby={hid}>
      <div className="apc__head">
        <h2 className="apc__h apc__dir" id={hid}>
          <Dir label={item.label} />
        </h2>
        <p className="apc__lead">{note}</p>
        {!item.note && (
          <Totals
            items={[
              [item.side === 'uni' ? 'Total expected' : rpView ? 'Total you earn' : 'Total the RP earns', totalsText(item.totals)],
              [item.side === 'uni' ? 'Received so far' : 'Paid so far', totalsText(item.settled)],
            ]}
          />
        )}
      </div>
      {item.note ? <p className="apc__none">{item.note}</p> : !sumOnly && <TxTable txs={item.txs} rp={rp} rpView={rpView} caption={item.label} amountNote={rp ? `To question an amount, email ${s.settings.disputeEmail} with the transaction ID.` : undefined} />}
    </section>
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
    <section className="card apc-terms capp-terms" aria-labelledby="capp-terms">
      <div className="apc-terms__row">
        <h2 className="apc__h" id="capp-terms">
          {rpOnly ? 'Your terms' : 'Terms'}
        </h2>
        <p className="apc-terms__sum num">{row}</p>
        <button type="button" className="btn btn--link apc-terms__btn" aria-expanded={open} aria-controls="capp-terms-more" onClick={() => setOpen((x) => !x)}>
          {open ? 'Hide' : 'Show all'}
          <Icon name="chevronDown" size={16} />
        </button>
      </div>
      {open && (
        <div id="capp-terms-more" className="apc-terms__all">
          <p className="apc__lead">{rpOnly ? 'What your commission on this student is worked out from.' : 'What every line below is worked out from. The RP sees the fee, how it’s paid and its own terms, never GSP’s rate.'}</p>
          <dl className="apc-terms__grid">
            {(
              [
                ['Final tuition fee', fee],
                ['Commission is paid', paid],
                ...(rpOnly ? [] : ([['Invoice on', m.trigger ?? '—'], ['University pays GSP', m.uniRate ? `${m.uniRate}${m.uniRateWhy ? ` (${m.uniRateWhy})` : ''}` : '—']] as [string, string][])),
                [rpOnly ? 'Your terms' : 'GSP pays the RP', rpTerms, 'wide'],
                ...(rpOnly ? [] : ([['Active terms', lines.terms ?? 'None', 'wide']] as [string, string, 'wide'][])),
              ] as ([string, string] | [string, string, 'wide'])[]
            ).map(([k, v, w]) => (
              <div key={k} className={w ? 'is-wide' : undefined}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}

/** Q139 (Jovial, 16 Nov): an application's exceptions, at the top of its Commission tab. GSP only. */
function Exceptions({ lines }: { lines: AppLines }) {
  if (!lines.exceptions.length) return null;
  return (
    <section className="card apc-exc capp-exc" aria-labelledby="capp-exc" role="region">
      <h2 className="apc-exc__t" id="capp-exc">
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

/**
 * An application's Commission tab (Jovial, 9 Nov): the money on one application, as two commission items, University →
 * GSP and GSP → RP, each with its transactions. GSP's roles see both; the RP (`rpOnly`) sees only GSP → RP.
 */
/**
 * Jovial with engineering, 21 Dec (R840, R841): commission lines are made once, by Finance. When the application reaches
 * Confirmation letter received (Settings' forecast status), Finance enters Contract details and triggers the lines here:
 * once per application, asked to confirm and logged. After that Contract details are read-only and the application moving
 * on or back never makes or re-prices its lines; a withdrawal or close still makes them Not payable.
 */
function TriggerLines({ a, update, me }: { a: Application; update?: (fn: (x: Application) => Application) => void; me: string }) {
  const can = useCanEdit('contract');
  const viewOnly = useViewOnly();
  const [ask, setAsk] = useState(false);
  if (a.linesBy || !update || !can || viewOnly) return null;
  const why = triggerBlock(a);
  const go = () => {
    setAsk(false);
    const at = Date.now();
    update((x) => (x.linesBy ? x : { ...x, linesBy: { by: me, at }, history: [...x.history, { at, who: 'gsp', text: 'Triggered the commission lines', by: me }] }));
  };
  return (
    <div className="apc-trigger">
      <p className="apc__lead">{why || `Contract details are in. Triggering makes this application’s commission lines once; after that Contract details are read-only.`}</p>
      <Button variant="primary" size="sm" disabled={!!why} onClick={() => setAsk(true)}>
        Trigger commission lines
      </Button>
      <ConfirmDialog open={ask} title="Trigger commission lines?" confirm="Trigger lines" onConfirm={go} onCancel={() => setAsk(false)}>
        <p>The lines are made once, from the Contract details as they are now. After this, Contract details are read-only for everyone and the application’s status no longer changes its lines.</p>
      </ConfirmDialog>
    </div>
  );
}

export function AppCommissionTab({ a, s, rpOnly, apps, students, update, me = FIN_USER.name }: { a: Application; s: Student; rpOnly?: boolean; apps?: Application[]; students?: Student[]; update?: (fn: (x: Application) => Application) => void; me?: string }) {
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
  if (!lines) return <NoLinesYet a={a} s={s} rpOnly={rpOnly} update={update} me={me} />;
  return (
    <div className="capp apc-wrap">
      {!rpOnly && !a.linesBy && <TriggerLines a={a} update={update} me={me} />}
      {!rpOnly && <Exceptions lines={lines} />}
      <CommissionSummary uni={lines.uniItem} rp={rpOnly ? ownLines(lines.rpItem, lines.rp) : lines.rpItem} rpOnly={rpOnly} />
      <AppTerms lines={lines} rpOnly={rpOnly} />
      {/* Jovial, 14 Dec: no Tiers section on an application record (tiers show on Commission lines) */}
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
          <ItemCard item={rpOnly ? shownToRp(ownLines(lines.rpItem, lines.rp)) : lines.rpItem} rp rpView={rpOnly} />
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
function earlyEstimate(st: CommState, a: Application, rpOnly?: boolean) {
  const c = courseOf(a);
  const rp = ctxRps().find((r) => r.name === (a.rp ?? HOME_RP));
  const today = todayIso();
  const gsp = rpOnly ? null : estimateFor(st, c, null, today);
  const mine = rp ? estimateFor(st, c, rp.id, today) : null;
  return { uni: c.uni.name, rp: rp?.name, gsp, mine };
}

/**
 * Jovial, 22 Dec (R874): an application with no commission lines yet, as one card: a header that says where the lines
 * stand, the two expected figures as tiles (GSP from the university, the RP's share), what they're worked out from as a
 * small note, then for GSP's roles a short checklist (the trigger status reached, Contract details complete) and a
 * footer with Trigger commission lines and its line. The button is Finance's (Contract details' edit right): disabled,
 * the footer says what's missing; a role that can't trigger reads who does. The RP sees its own figure only.
 */
function NoLinesYet({ a, s, rpOnly, update, me }: { a: Application; s: Student; rpOnly?: boolean; update?: (fn: (x: Application) => Application) => void; me: string }) {
  const st = useComm();
  const can = useCanEdit('contract');
  const viewOnly = useViewOnly();
  const [ask, setAsk] = useState(false);
  const est = earlyEstimate(st, a, rpOnly);
  const done = !!a.linesBy;
  const reached = pastTriggerFrom(a.status);
  const miss = contractMissing(a);
  const why = triggerBlock(a);
  const ready = !done && !why;
  const mayTrigger = !rpOnly && !done && !!update && can && !viewOnly;
  const go = () => {
    setAsk(false);
    const at = Date.now();
    update?.((x) => (x.linesBy ? x : { ...x, linesBy: { by: me, at }, history: [...x.history, { at, who: 'gsp', text: 'Triggered the commission lines', by: me }] }));
  };
  const tiles: { k: string; v: string; sub: string }[] = [];
  if (est.gsp) tiles.push({ k: `GSP expects from ${est.uni}`, v: `≈ ${money(est.gsp.amount, est.gsp.currency)}`, sub: 'On the first-year fee' });
  if (est.mine) tiles.push({ k: rpOnly ? 'You can expect' : `${est.rp} can expect`, v: `≈ ${money(est.mine.amount, est.mine.currency)}`, sub: rpOnly ? 'Your share, on the first-year fee' : 'Its share, on the first-year fee' });
  const checks: { ok: boolean; text: string }[] = [
    { ok: reached, text: reached ? forecastName() : `${forecastName()} (now ${statusText(a)})` },
    { ok: !miss.length, text: miss.length ? `Contract details: add the ${miss.length === 1 ? miss[0] : `${miss.slice(0, -1).join(', ')} and ${miss[miss.length - 1]}`}` : 'Contract details complete' },
  ];
  const lead = done
    ? `Commission lines were triggered, but none apply to ${fullName(s)}’s course yet.`
    : rpOnly
      ? `Your commission lines show here once GSP makes them, from ${forecastName()}.`
      : `Finance makes this application’s lines once, from ${forecastName()} with the Contract details.`;
  const state = done ? { tone: 'grey' as const, text: 'Triggered' } : rpOnly ? { tone: 'grey' as const, text: 'Not made yet' } : ready ? { tone: 'you' as const, text: 'Ready to trigger' } : { tone: 'grey' as const, text: 'Not ready yet' };
  return (
    <section className="card apc-none" aria-labelledby="capp-none">
      <header className="apc-none__head">
        <span className="apc__icon" aria-hidden="true">
          <Icon name="wallet" size={20} />
        </span>
        <span className="apc-none__t">
          <h2 className="apc__h" id="capp-none">
            No commission lines yet
          </h2>
          <span className="apc__lead">{lead}</span>
        </span>
        <Pill tone={state.tone}>{state.text}</Pill>
      </header>
      {tiles.length ? (
        <div className="apc-none__body">
          <div className="apc-none__tiles">
            {tiles.map((t) => (
              <div key={t.k} className="apc-none__tile">
                <span className="apc-none__k">{t.k}</span>
                <span className="apc-none__v num">{t.v}</span>
                <span className="apc-none__sub">{t.sub}</span>
              </div>
            ))}
          </div>
          <p className="apc-none__note">
            <Icon name="info" size={14} />
            <span>{`Worked out from ${est.uni}’s terms in force today. ${done ? 'Each line is worked out when it applies.' : 'Firm once the lines are made.'}`}</span>
          </p>
        </div>
      ) : (
        <p className="apc-none__body apc-none__empty">No estimate yet: {est.uni} has no commission terms in force.</p>
      )}
      {!rpOnly && !done && (
        <div className="apc-none__check">
          <h3 className="apc-none__h3">Before the lines are made</h3>
          <ul className="apc-none__list">
            {checks.map((c) => (
              <li key={c.text} className={c.ok ? 'is-ok' : undefined}>
                <span className="apc-none__mark" aria-hidden="true">
                  {c.ok ? <Icon name="check" size={14} /> : null}
                </span>
                <span>{c.text}</span>
                <span className="vh">{c.ok ? ': done' : ': not yet'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!rpOnly && !done && (
        <footer className="apc-none__foot apc-trigger">
          <p className="apc-none__say">{mayTrigger ? why || 'Makes this application’s lines once. After that, Contract details are read-only.' : ready ? 'Ready: Finance triggers the lines.' : `Finance triggers the lines once both are ticked.`}</p>
          {mayTrigger && (
            <Button variant="primary" size="sm" disabled={!!why} onClick={() => setAsk(true)}>
              Trigger commission lines
            </Button>
          )}
        </footer>
      )}
      <ConfirmDialog open={ask} title="Trigger commission lines?" confirm="Trigger lines" onConfirm={go} onCancel={() => setAsk(false)}>
        <p>The lines are made once, from the Contract details as they are now. After this, Contract details are read-only for everyone and the application’s status no longer changes its lines.</p>
      </ConfirmDialog>
    </section>
  );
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
    <section className="card rpc__card capp-sum" aria-labelledby="capp-sum-t">
      <h2 className="rpc__title" id="capp-sum-t">
        {rpOnly ? 'Your commission by kind' : 'Commission by kind'}
      </h2>
      <div className="rpc-kind__wrap">
        <table className="rpc-kind">
          <thead>
            {!rpOnly && (
              <tr className="rpc-kind__groups">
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
                  <th scope="col">Expected</th>
                  <th scope="col">Received</th>
                </>
              )}
              <th scope="col">{rpOnly ? 'Earned' : 'Payable'}</th>
              <th scope="col">Paid</th>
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
        <p key={n} className="rpc__lead">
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
 * Jovial, 17 Dec (V07, rule 18): the RP's own lines only. A master partner's line on the application (Both MP & RP) is
 * paid to the MP, not to the RP, so the RP's Commission tab leaves it out, as its Commission page does.
 */
function ownLines(item: Item, rp: string): Item {
  const txs = item.txs.filter((t) => !t.mp && t.rp === rp);
  return { ...item, txs, totals: sumBy(txs.filter((t) => groupOf('rp', t.status) !== 'none')), settled: sumBy(txs.filter((t) => groupOf('rp', t.status) === 'paid')) };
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
