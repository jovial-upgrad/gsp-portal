import { useMemo, useState, type ReactNode } from 'react';
import { RecordDocs } from '../../components/RecordDocs';
import { DOCS_NOTE, PARTNER_DOC_CATEGORIES, docKind, docPlace, movedDoc, newRecordDoc, recordDocLogLine, recordDocMoveLine, type RecordDoc, type RecordDocAction } from '../../data/recordDocs';
import { EditOnly, ViewOnlyProvider, useHides, useShows, useViewOnly } from '../../proto/viewOnly';
import { useCanEdit, useCanSee } from '../../proto/commAccess';
import { commEmailKey, commEmailText, setCommEmail, useCommEmail } from '../../data/rpCommEmail';
import { RpCommissionTab } from '../../finance/commission/tabs';
import { Sheet } from '../../components/Sheet';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Field, SelectInput, TextInput } from '../../components/forms';
import { CountryCombobox } from '../../components/CountryCombobox';
import { PhoneInput } from '../../components/PhoneInput';
import { MultiPick } from '../../components/MultiPick';
import { PreviewSheet } from '../../components/DocView';
import { RP_DOC_STATE, SEND_BACK, canSendBack, docLogLine, fromRecord, type DocAction } from '../../data/rpDocs';
import { FOUND_US, countryByName } from '../../data/partners';
import { CITIES } from '../../data/students';
import { CopyButton } from '../../institution/students/parts';
import { RP_STATUSES, dateText, rpStatusLabel, todayIso, type RpStatus } from '../../institution/data/records';
import { useRecordThreads } from '../../components/Threads';
import { saveRpThreads, useRpThreads } from '../../data/rpThreads';
import { Facts, NoMatch, Pill, RecordHead, RecordTabs, Section, TabPanel, Tiles, downloadCsv, type Tone } from '../../institution/records/parts';
import { HistoryButton, HistorySheet, backsOf, docSteps, type DocEvent } from './Docs';
import { saveRecord, useComm } from '../../finance/commission/store';
import { BDMS, agreementSigned, agreementsOf, agreementName, allVerified, dayOf, likelyDuplicates, regionOf, stampOf, type FileMeta, type OpsAgreement, type OpsDoc, type OpsRp } from './data';
import type { MasterPartner } from './masters';
import { Confirm } from './Confirm';
import { canReject, canSuspend, reactivateRp, rejectRp, standingLog, suspendRp } from '../../data/rpStanding';
import { TeamSections } from './Team';
import { Foot, OpsHead, useOpsRecord, type OpsFocus, type OpsTarget } from './parts';
import { AppCounts, AppListSheet, groupOf, useAppList } from '../../components/AppCounts';
import { sampleAppCountGroups } from '../../admin/data/config';
import type { Application } from '../../data/applications';
import { HOME_RP } from '../../institution/rps';

const TONE: Record<RpStatus, Tone> = { 'Not Activated': 'you', 'Under review': 'gsp', 'Re-upload requested': 'you', Verified: 'uni', 'Active': 'ok', Rejected: 'bad', Suspended: 'bad', Dormant: 'grey' };
const RpPill = ({ s }: { s: RpStatus }) => <Pill tone={TONE[s]}>{rpStatusLabel(s)}</Pill>;
/** Demo 1: each document's state in the words both sides use (src/data/rpDocs.ts), next to its name. */
const DocPill = ({ d }: { d: OpsDoc }) => {
  const st = RP_DOC_STATE[fromRecord(d.state)];
  return <Pill tone={st.tone}>{st.label}</Pill>;
};
const TILES: { key: RpStatus; label: string; tone: Tone }[] = [
  { key: 'Under review', label: rpStatusLabel('Under review'), tone: 'gsp' },
  { key: 'Not Activated', label: 'Not Activated', tone: 'you' },
  { key: 'Re-upload requested', label: 'Re-upload requested', tone: 'you' },
  { key: 'Verified', label: 'Verified', tone: 'uni' },
  { key: 'Active', label: 'Active', tone: 'ok' },
];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type SetRps = (fn: (l: OpsRp[]) => OpsRp[]) => void;

/**
 * RP Ops' Recruitment partners (Nesil, 4 Nov): GSP · Institution's list (which stays view only there), and a partner's
 * page where RP Ops acts. **Overview**: the details the RP gave (Edit, in a pop-up), the GSP side (BDM, with Change;
 * Admissions contact; sales region; Master Partner, with Link a Master Partner), then **Branches** and **Team**, each
 * added to, edited and removed here. **Documents**: each onboarding document to verify or send back (with a note why),
 * then the RP agreement, which can be sent once every document is verified. **Logs**: what happened.
 * 4 Nov (later): no lines under titles or fields; the list filters by status, sales region and BDM, several of each;
 * no first call; every remove and delete asks first.
 */
export function RecruitmentPartners({
  rps,
  setRps,
  mps,
  link,
  focus,
  navKey,
  open,
  scrollTop,
  say,
  me,
  onOpenApp,
}: {
  rps: OpsRp[];
  setRps: SetRps;
  /** Finance, 2 Dec: an application behind a count opens (the portal's Applications page). */
  onOpenApp?: (id: string) => void;
  /** The Master Partners an RP can be linked to (Master Partners page). */
  mps: MasterPartner[];
  link: (rpId: string, mpId: string | null) => void;
  focus: OpsFocus | null;
  navKey: number;
  open: (t: OpsTarget) => void;
  scrollTop: () => void;
  say: (m: string) => void;
  me: string;
}) {
  const { cur, show, back } = useOpsRecord(focus, navKey, scrollTop, open);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<string[]>([]);
  const [regions, setRegions] = useState<string[]>([]);
  const [bdms, setBdms] = useState<string[]>([]);
  const rows = rps.filter((r) => {
    const t = q.trim().toLowerCase();
    if (t && ![r.name, r.city, r.code, r.contact.name].some((x) => x.toLowerCase().includes(t))) return false;
    if (status.length && !status.includes(r.status)) return false;
    if (regions.length && !regions.includes(regionOf(r.country))) return false;
    if (bdms.length && !bdms.includes(r.recruitment)) return false;
    return true;
  });
  const clear = () => (setQ(''), setStatus([]), setRegions([]), setBdms([]));
  // Finance, 2 Dec: every RP's applications, all time, by where they are; each count goes through to its applications
  const apps = useAppList();
  const groups = useMemo(sampleAppCountGroups, []);
  const counts = useMemo(() => {
    const m = new Map<string, Map<string, Application[]>>();
    apps.forEach((a) => {
      const g = groupOf(a, groups);
      if (!g) return;
      const name = a.rp ?? HOME_RP;
      const row = m.get(name) ?? new Map<string, Application[]>();
      row.set(g, [...(row.get(g) ?? []), a]);
      m.set(name, row);
    });
    return m;
  }, [apps, groups]);
  const [listed, setListed] = useState<{ rp: string; group: string } | null>(null);

  const shown = cur ? rps.find((r) => r.id === cur.id) : undefined;
  if (cur && shown)
    return (
      <RpPage
        key={shown.id}
        r={shown}
        tab={cur.tab}
        backLabel={cur.back?.label ?? 'Recruitment partners'}
        onBack={back}
        onOpenApp={onOpenApp}
        say={say}
        me={me}
        mps={mps}
        link={link}
        open={open}
        update={(fn) => setRps((l) => l.map((x) => (x.id === shown.id ? fn(x) : x)))}
        dups={likelyDuplicates(shown, rps)}
      />
    );

  return (
    <div className="ipage">
      <OpsHead title="Recruitment partners">
        <Button
          variant="secondary"
          iconLeft={<Icon name="download" size={18} />}
          onClick={() => {
            downloadCsv('recruitment-partners.csv', [['Recruitment partner', 'Code', 'City', 'Country', 'Sales region', 'BDM', 'Since', 'Status', 'Contact', 'Email', 'Phone', ...groups.map((g) => `Applications: ${g.label}`)], ...rows.map((r) => [r.name, r.code, r.city, r.country, regionOf(r.country), r.recruitment, r.since, r.status, r.contact.name, r.contact.email, r.contact.phone, ...groups.map((g) => counts.get(r.name)?.get(g.label)?.length ?? 0)])]);
            say(`${rows.length} recruitment partners exported.`);
          }}
        >
          Export as CSV
        </Button>
      </OpsHead>

      <Tiles label="Where each partner is" value={status.length === 1 ? (status[0] as RpStatus) : ''} onPick={(k) => setStatus(k ? [k] : [])} items={TILES.map((t) => ({ ...t, n: rps.filter((r) => r.status === t.key).length }))} />

      <section className="card stable" aria-labelledby="orp-count">
        <div className="stools ops-tools">
          <div className="stools__row">
            <label className="ssearch">
              <Icon name="search" size={18} />
              <span className="vh">Search recruitment partners</span>
              <input id="orp-q" type="search" placeholder="Name, city, code or contact" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <MultiPick id="orp-status" label="Status" value={status.map(rpStatusLabel)} options={RP_STATUSES.map(rpStatusLabel)} onChange={(l) => setStatus(l.map((x) => RP_STATUSES.find((k) => rpStatusLabel(k) === x) ?? x))} empty="All statuses" all="All statuses" />
            <MultiPick id="orp-region" label="Sales region" value={regions} options={[...new Set(rps.map((r) => regionOf(r.country)))].sort()} onChange={setRegions} empty="All sales regions" all="All sales regions" />
            <MultiPick id="orp-bdm" label="BDM" value={bdms} options={[...new Set(rps.map((r) => r.recruitment))].sort()} onChange={setBdms} empty="All BDMs" all="All BDMs" search />
          </div>
          <p className="stools__count" id="orp-count" role="status">
            <span>
              <span className="num">{rows.length === rps.length ? rps.length : `${rows.length} of ${rps.length}`}</span> recruitment partners
            </span>
          </p>
        </div>
        {rows.length === 0 ? (
          <NoMatch what="recruitment partners" onClear={clear} />
        ) : (
          <div className="stab-wrap">
            <table className="itab itab--rp">
              <thead>
                <tr>
                  <th scope="col">
                    Recruitment partner
                  </th>
                  {/* Jovial, 21 Dec: Sales region and BDM in their own columns, as Nesil's and the PRD */}
                  <th scope="col">Sales region</th>
                  <th scope="col">BDM</th>
                  <th scope="col">
                    Since
                  </th>
                  <th scope="col">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="irow" onClick={() => show(r.id)}>
                    <td>
                      <button type="button" className="irow__open" onClick={(e) => (e.stopPropagation(), show(r.id))}>
                        {r.name}
                      </button>
                      <span className="irow__sub">
                        {r.city}, {r.country} · {r.code}
                      </span>
                      {likelyDuplicates(r, rps).length > 0 && <span className="orp-dup">Possible duplicate</span>}
                    </td>
                    <td>{regionOf(r.country)}</td>
                    <td>{r.recruitment}</td>
                    <td className="num ops-nowrap">{dateText(r.since)}</td>
                    <td>
                      <RpPill s={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <AppListSheet title={listed ? `${listed.rp}, ${listed.group.toLowerCase()}` : null} apps={listed ? counts.get(listed.rp)?.get(listed.group) ?? [] : []} onClose={() => setListed(null)} onOpenApp={onOpenApp} />
    </div>
  );
}

type Tab = 'overview' | 'branches' | 'team' | 'documents' | 'files' | 'commission' | 'threads' | 'logs';
type Pop =
  | { kind: 'details' }
  | { kind: 'recruitment' }
  | { kind: 'master' }
  | { kind: 'doc-back'; doc: OpsDoc }
  | { kind: 'doc-verify'; doc: OpsDoc }
  | { kind: 'agr-accept'; a: OpsAgreement }
  | { kind: 'delete-draft'; a: OpsAgreement }
  | { kind: 'send'; draft?: OpsAgreement }
  | { kind: 'agr-back'; a: OpsAgreement }
  | { kind: 'preview'; name: string; file: string }
  | { kind: 'history'; name: string; steps: DocEvent[]; now: string; tone: Tone }
  // Jovial, 8 Dec: RP Ops and GSP · Admin suspend, reactivate or (while onboarding) reject an RP
  | { kind: 'suspend' }
  | { kind: 'reactivate' }
  | { kind: 'reject' };

/** A recruitment partner, as RP Ops works it. */
function RpPage({
  r,
  tab: start,
  backLabel,
  onBack,
  say,
  me,
  mps,
  link,
  open,
  update,
  onOpenApp,
  dups = [],
}: {
  /** Jovial, 9 Dec (audit answers): likely duplicates of this partner, for RP Ops to check. */
  dups?: { name: string; why: string }[];
  r: OpsRp;
  onOpenApp?: (id: string) => void;
  tab?: string;
  backLabel: string;
  onBack: () => void;
  say: (m: string) => void;
  me: string;
  mps: MasterPartner[];
  link: (rpId: string, mpId: string | null) => void;
  open: (t: OpsTarget) => void;
  update: (fn: (r: OpsRp) => OpsRp) => void;
}) {
  const [tab, setTab] = useState<Tab>(start === 'files' ? 'documents' : start === 'documents' || start === 'logs' || start === 'threads' || start === 'branches' || start === 'team' ? start : 'overview');
  const [pop, setPop] = useState<Pop | null>(null);
  const [docTab, setDocTab] = useState<'onboarding' | 'others'>(start === 'files' ? 'others' : 'onboarding');
  // Jovial, 17 Dec (V28, R625): the Commission tab as Permission Roles' RP commission records gives it (View: to look at)
  const showCommission = useCanSee('rpCommission');
  // Jovial, 8 Dec: RP Ops and GSP · Admin change an RP's standing; a BDM asks RP Ops in a thread
  const changeStatus = useShows('rp.status.change');
  // GSP · Global Ops (6 Nov): no Documents (and agreements), no commission details
  const noDocs = useHides('rp.documents');
  const noBranches = useHides('rp.branches');
  const noTeam = useHides('rp.team');
  // GSP · Recruitment (6 Nov): documents and agreements, and commission, to look at in an editable record
  const docsView = useHides('rp.documents.view');
  const commissionView = !useCanEdit('rpCommission');
  const viewOnly = useViewOnly();
  // Jovial, 3 Dec: RP Ops adds, replaces and deletes the Documents tab's files; every other role looks
  const editFiles = useShows('partner.documents.edit');
  // GSP · Admissions (6 Nov): no Master Partners, so no Master Partner line
  const noMaster = useHides('rp.master');
  const close = () => setPop(null);
  const now = () => Date.now();
  const log = (x: OpsRp, what: string): OpsRp => ({ ...x, log: [...x.log, { at: now(), what }] });
  const { active, next, moving } = agreementsOf(r);
  const master = mps.find((m) => m.id === r.mp);
  const ready = allVerified(r);
  // the RP's threads and the lines they leave, from the one store every GSP role shares (4 Dec)
  const [rpThreadList, threadLines] = useRpThreads(r.id);
  // Jovial, 15 Dec: the Commissions email, one store shared with the RP's own Profile; its changes join the Logs
  const [commEmail, commLines] = useCommEmail(commEmailKey(r, r.name), r.commEmail);
  const logs = [...commLines.map((e) => ({ when: stampOf(e.at), what: e.what, t: e.at })), ...r.activity.map((e) => ({ when: dateText(e.at), what: e.what, t: Date.parse(e.at) })), ...r.log.map((e) => ({ when: stampOf(e.at), what: e.what, t: e.at })), ...threadLines.map((e) => ({ when: stampOf(e.at), what: e.what, t: e.at }))].sort((a, b) => b.t - a.t);

  // documents: verify, or send back with a note; the partner's status follows. Demo 1: a verified document can still
  // be sent back (undo verify) until the agreement is signed; the log names the document's type, never its file.
  const signed = agreementSigned(r);
  const statusAfterDocs = (docs: OpsDoc[], was: RpStatus): RpStatus =>
    docs.some((d) => d.state === 'Sent back')
      ? 'Re-upload requested'
      : docs.every((d) => d.state === 'Verified')
        ? was === 'Active'
          ? was
          : 'Verified'
        : was === 'Re-upload requested' || was === 'Verified'
          ? 'Under review'
          : was;
  const docLog = (x: OpsRp, doc: string, action: DocAction, by: string, reason?: string): OpsRp => ({ ...x, log: [...x.log, { at: now(), what: docLogLine(doc, action, by, reason), doc, action }] });
  // Jovial, 3 Dec: a line for the Documents tab names the category and sub-category, never the file
  const fileLog = (x: OpsRp, d: RecordDoc, action: RecordDocAction): OpsRp => ({ ...x, log: [...x.log, { at: now(), what: recordDocLogLine(d, action, me), doc: docKind(d), action }] });
  const decide = (d: OpsDoc, state: 'Verified' | 'Sent back', reason?: string) => {
    update((x) => {
      const docs = x.docs.map((y) => (y.name === d.name ? { ...y, state, by: me, at: now(), reason } : y));
      return docLog({ ...x, docs, status: statusAfterDocs(docs, x.status) }, d.name, state === 'Verified' ? 'verified' : 'sent-back', me, reason);
    });
    say(state === 'Verified' ? `${d.name} verified.` : `${d.name} sent back to ${r.name}.`);
  };
  // prototype only: the RP uploads a new file for a document GSP sent back; the rejected one goes to its history
  const rpReplacesDoc = (d: OpsDoc) => {
    update((x) => {
      const docs = x.docs.map((y): OpsDoc => {
        if (y.name !== d.name) return y;
        const n = (y.history?.length ?? 0) + 2;
        const old = { file: y.file, by: y.upBy ?? x.contact.name, at: y.upAt ?? now(), state: fromRecord(y.state), reason: y.reason, decidedBy: y.by, decidedAt: y.at };
        return { ...y, state: 'With BAP', file: y.file.replace(/(-v\d+)?(\.[a-z]+)$/i, `-v${n}$2`), upBy: x.contact.name, upAt: now(), by: undefined, at: undefined, reason: undefined, history: [old, ...(y.history ?? [])] };
      });
      return docLog({ ...x, docs, status: statusAfterDocs(docs, x.status) }, d.name, 'uploaded', x.contact.name);
    });
  };

  // the agreement
  const setAgreement = (id: string, fn: (a: OpsAgreement) => OpsAgreement) => update((x) => ({ ...x, agreements: x.agreements.map((a) => (a.id === id ? fn(a) : a)) }));
  const accept = (a: OpsAgreement) => {
    const effective = a.effective || todayIso();
    update((x) => {
      const first = !x.agreements.some((y) => y.status === 'accepted');
      // a newer one in force now replaces the one before it
      const agreements = x.agreements.map((y): OpsAgreement => {
        if (y.id === a.id) return { ...y, status: 'accepted', effective, decision: { by: me, at: now() } };
        return y.status === 'accepted' && effective <= todayIso() && (y.effective ?? '') <= effective ? { ...y, status: 'replaced' } : y;
      });
      return log({ ...x, agreements, status: first ? 'Active' : x.status }, `${agreementName(a)} accepted by ${me}${effective > todayIso() ? `, active from ${dayOf(effective)}` : ''}${first ? '; partner approved' : ''}`);
    });
    // Jovial, 9 Dec (audit answers): its commission record is made from the agreement Finance's list it was sent on
    // Jovial, 15 Dec 10:45: a later agreement moves the record to it, with its From and To (the earlier one kept in its moves)
    // Jovial, 22 Dec (R912): with the RP's signed copy, for its Commission tab
    if (a.commAgreement) saveRecord({ rp: r.id, agreement: a.commAgreement, from: effective, to: a.until, signed: a.signed?.file ?? null }, me);
    say(effective > todayIso() ? `Accepted: active from ${dayOf(effective)}.` : 'Accepted: the agreement is active.');
  };
  // prototype only: the RP Admin signs it and uploads the signed copy
  const rpUploads = (a: OpsAgreement) => {
    setAgreement(a.id, (y) => ({ ...y, status: 'signed', signed: { file: { name: `${r.code}-agreement-signed-${todayIso()}.pdf`, size: 1_420_000 }, on: todayIso(), by: r.contact.name, at: now() } }));
    update((x) => log(x, `Signed copy of the ${agreementName(a).toLowerCase()} uploaded by ${r.contact.name}`));
  };

  const facts = (items: [string, ReactNode][]) => <Facts items={items} />;
  // 23 Nov (Nesil; Jovial, 3 Dec, R345): Threads, the team's notes, a tab before Logs that pops out beside the record
  const th = useRecordThreads<Tab>({
    kind: 'rp',
    // Jovial, 4 Dec: one store of an RP's threads, shared with GSP · Institution's own RP page (data/rpThreads.ts)
    threads: rpThreadList,
    me,
    what: r.name,
    tab,
    setTab,
    home: 'overview',
    save: (next, line, added) => {
      saveRpThreads(r.id, next, line);
      say(added ? 'Thread added. Everyone at GSP sees it here.' : 'Reply added.');
    },
  });
  const none = <span className="muted">—</span>;

  return (
    <div className="ipage irecord ops-page">
      <RecordHead
        back={backLabel}
        onBack={onBack}
        title={r.name}
        sub={`${r.city}, ${r.country} · ${r.code}`}
        status={
          <>
            <RpPill s={r.status} />
            {changeStatus && !viewOnly && (canSuspend(r.status) || r.status === 'Suspended' || canReject(r.status)) && (
              <span className="ops-standing">
                {canSuspend(r.status) && (
                  <Button variant="secondary" className="ops-danger-line" onClick={() => setPop({ kind: 'suspend' })}>
                    Suspend<span className="vh"> {r.name}</span>
                  </Button>
                )}
                {r.status === 'Suspended' && (
                  <Button variant="secondary" onClick={() => setPop({ kind: 'reactivate' })}>
                    Reactivate<span className="vh"> {r.name}</span>
                  </Button>
                )}
                {canReject(r.status) && (
                  <Button variant="secondary" className="ops-danger-line" onClick={() => setPop({ kind: 'reject' })}>
                    Reject the agency
                  </Button>
                )}
              </span>
            )}
          </>
        }
      />
      {dups.length > 0 && (
        <p className="ops-standing__note" role="note">
          Possible duplicate of {dups.map((d) => `${d.name} (${d.why})`).join(', ')}. Check before activating.
        </p>
      )}
      {r.status === 'Suspended' && r.held && (
        <p className="ops-standing__note" role="note">
          Suspended by {r.held.by} on {stampOf(r.held.at)}: {r.held.reason}. New applications are paused; live applications carry on; commission is held.
        </p>
      )}
      {r.status === 'Rejected' && r.rejected && (
        <p className="ops-standing__note" role="note">
          Rejected by {r.rejected.by} on {stampOf(r.rejected.at)}: {r.rejected.reason}. This is final: the agency signs up again to try again.
        </p>
      )}
      {th.wrap(
      <>
      <RecordTabs
        id="orptab"
        label="Recruitment partner"
        tab={tab}
        setTab={setTab}
        tabs={[
          { key: 'overview', label: 'Overview' },
          // Jovial, 4 Dec: Branches and Team, each a tab of its own (they were sections at the end of Overview)
          ...(noBranches ? [] : [{ key: 'branches' as Tab, label: 'Branches', n: r.branches.length }]),
          ...(noTeam ? [] : [{ key: 'team' as Tab, label: 'Team', n: r.team.length }]),
          // Jovial, 3 Dec: the new platform's onboarding documents and agreements read "Onboarding" (key unchanged), and
          // "Documents" holds the partner's documents from the old platform and those RP Ops files since
          // Nesil, 14 Dec (copied by Jovial, 16 Dec): one Documents tab, with Onboarding and Others inside it
          ...(noDocs ? [] : [{ key: 'documents' as Tab, label: 'Documents', n: r.docs.length, badge: r.docs.filter((d) => d.state === 'With BAP').length || undefined }]),
          // GSP · Finance (6 Nov): the commission terms, the one tab it changes
          ...(showCommission ? [{ key: 'commission' as Tab, label: 'Commission' }] : []),
          ...th.tab,
          { key: 'logs', label: 'Logs', n: logs.length },
        ]}
      />
      <TabPanel id="orptab" tab={tab}>
        {tab === 'overview' && (
          <>
            <AppCounts id="orp-apps" match={(a) => (a.rp ?? HOME_RP) === r.name} onOpenApp={onOpenApp} />
            <Section
              title="Details"
              id="orp-details"
              action={
                <EditOnly>
                  <Button variant="secondary" iconLeft={<Icon name="edit" size={18} />} onClick={() => setPop({ kind: 'details' })}>
                    Edit<span className="vh"> the details</span>
                  </Button>
                </EditOnly>
              }
            >
              {facts([
                ['Code', <span key="c" className="num">{r.code}</span>],
                ['Name', r.name],
                ['Contact person', r.contact.name],
                [
                  'Email',
                  <span key="e" className="ifacts__copy">
                    <a href={`mailto:${r.contact.email}`}>{r.contact.email}</a>
                    <CopyButton text={r.contact.email} what="Email" onDone={say} />
                  </span>,
                ],
                ['Phone', <span key="p" className="num">{r.contact.phone}</span>],
                ['Commissions email', commEmailText(commEmail, r.contact.email)],
                ['Country', r.country],
                ['State or province', r.state || none],
                ['City', r.city],
                ['Owner', r.owner || none],
                ['How they found GSP', r.foundUs],
                ['Onboarded on', <span key="o" className="num">{dateText(r.since)}</span>],
              ])}
            </Section>
            <Section title="GSP contacts and mapping" id="orp-gsp">
              {facts([
                [
                  'BDM',
                  <span key="r" className="ops-inline">
                    {r.recruitment}
                    <EditOnly>
                      <button type="button" className="btn btn--link" onClick={() => setPop({ kind: 'recruitment' })}>
                        Change<span className="vh"> the BDM</span>
                      </button>
                    </EditOnly>
                  </span>,
                ],
                ['Admissions contact', r.admissions],
                ['Sales region', regionOf(r.country)],
                ...(noMaster ? [] : ([
                  [
                    'Master Partner',
                    <span key="m" className="ops-inline">
                      {master ? (
                        <button type="button" className="btn btn--link ops-strong" onClick={() => open({ section: 'mps', id: master.id, back: { section: 'rps', id: r.id, label: r.name } })}>
                          {master.name}
                        </button>
                      ) : (
                        <span className="muted">None</span>
                      )}
                      <EditOnly>
                        <button type="button" className="btn btn--link" onClick={() => setPop({ kind: 'master' })}>
                          {master ? 'Change' : 'Link a Master Partner'}
                          {master && <span className="vh"> the Master Partner</span>}
                        </button>
                      </EditOnly>
                    </span>,
                  ]
                ] as [string, React.ReactNode][])),
              ])}
            </Section>
          </>
        )}
        {(tab === 'branches' || tab === 'team') && <TeamSections part={tab} r={r} update={update} log={(x, what) => log(x, `${what} by ${me}`)} say={say} />}

        {tab === 'documents' && !noDocs && (
          <ViewOnlyProvider on={viewOnly || docsView}>
            <>
              {/* Nesil, 14 Dec: a switch between the onboarding papers and the partner's other files */}
              <div className="sseg ops-docseg" role="tablist" aria-label="Documents">
                {(
                  [
                    ['onboarding', 'Onboarding', r.docs.length + r.agreements.length],
                    ['others', 'Others', r.files?.length ?? 0],
                  ] as const
                ).map(([k, label, n]) => (
                  <button key={k} type="button" role="tab" id={`orp-docs-${k}`} aria-selected={docTab === k} className="sseg__btn" onClick={() => setDocTab(k)}>
                    {docTab === k && <span className="sseg__lens" />}
                    <span className="sseg__label">
                      {label} <span className="ops-docseg__n num">{n}</span>
                    </span>
                  </button>
                ))}
              </div>
              {docTab === 'others' && (
                <RecordDocs
                  id="orp-files"
                  note={DOCS_NOTE.partner}
                  docs={r.files ?? []}
                  cats={PARTNER_DOC_CATEGORIES}
                  canEdit={editFiles && !docsView}
                  onAdd={(v) => {
                    const d = newRecordDoc(v, me);
                    update((x) => fileLog({ ...x, files: [...(x.files ?? []), d] }, d, 'added'));
                    say(`${v.file.name} uploaded.`);
                  }}
                  onReplace={(d, file) => {
                    update((x) => fileLog({ ...x, files: (x.files ?? []).map((y) => (y.id === d.id ? { ...newRecordDoc({ file, category: y.category, sub: y.sub }, me), id: y.id } : y)) }, d, 'replaced'));
                    say(`${d.file.name} replaced.`);
                  }}
                  onMove={(d, to) => {
                    update((x) => ({ ...x, files: (x.files ?? []).map((y) => (y.id === d.id ? movedDoc(y, to) : y)), log: [...x.log, { at: now(), what: recordDocMoveLine(d, to, me), doc: docKind(movedDoc(d, to)), action: 'moved' as const }] }));
                    say(`${d.file.name} moved to ${docPlace(to)}.`);
                  }}
                  onDelete={(d) => {
                    update((x) => fileLog({ ...x, files: (x.files ?? []).filter((y) => y.id !== d.id) }, d, 'deleted'));
                    say(`${d.file.name} deleted.`);
                  }}
                />
              )}
              {docTab === 'onboarding' && (
              <>
              <Section title="Onboarding documents" id="orp-docs">
                <ul className="ops-docs">
                  {r.docs.map((d) => {
                    const st = fromRecord(d.state);
                    const back = canSendBack(st, signed);
                    const backs = backsOf(d, r.contact.name);
                    return (
                      <li key={d.name} className="ops-doc">
                        <Icon name="file" size={18} />
                        <span className="ops-doc__t">
                          <span className="ops-doc__name">{d.name}</span>
                          {d.state === 'Verified' && d.by && d.at && <span className="ops-doc__meta">Verified by {d.by}, {stampOf(d.at)}</span>}
                          {d.state === 'Sent back' && d.by && d.at && (
                            <span className="ops-doc__meta is-back">
                              Sent back by {d.by}, {stampOf(d.at)}
                              {d.reason ? `: ${d.reason}` : ''}
                            </span>
                          )}
                          {d.state === 'Missing' && <span className="ops-doc__meta">Not uploaded yet</span>}
                          {d.state === 'With BAP' && backs > 0 && (
                            <span className="ops-doc__meta is-back">Uploaded again after being sent back {backs === 1 ? 'once' : backs === 2 ? 'twice' : `${backs} times`}: see its history</span>
                          )}
                          {d.state === 'Sent back' && (
                            <EditOnly>
                              <button type="button" className="ops-proto" onClick={() => rpReplacesDoc(d)}>
                                Prototype: the RP uploads a new {d.name.charAt(0).toLowerCase() + d.name.slice(1)}
                              </button>
                            </EditOnly>
                          )}
                        </span>
                        <span className="ops-doc__acts">
                          {/* Nesil, 14 Dec: the clock opens every step the document went through */}
                          {d.state !== 'Missing' && (
                            <HistoryButton
                              name={d.name}
                              onClick={() => setPop({ kind: 'history', name: d.name, steps: docSteps(d, r.contact.name), now: RP_DOC_STATE[st].label, tone: RP_DOC_STATE[st].tone as Tone })}
                            />
                          )}
                          {d.state !== 'Missing' && (
                            <button type="button" className="btn btn--link" onClick={() => setPop({ kind: 'preview', name: d.name, file: d.file })}>
                              Preview<span className="vh"> {d.name}</span>
                            </button>
                          )}
                          <DocPill d={d} />
                          {d.state === 'With BAP' && (
                            <EditOnly>
                              <Button variant="secondary" size="sm" onClick={() => setPop({ kind: 'doc-verify', doc: d })}>
                                Verify<span className="vh"> {d.name}</span>
                              </Button>
                            </EditOnly>
                          )}
                          {/* Jovial, 16 Dec: no Send back on a verified document */}
                          {back && d.state === 'With BAP' && (
                            <EditOnly>
                              <Button variant="secondary" size="sm" onClick={() => setPop({ kind: 'doc-back', doc: d })}>
                                {SEND_BACK.action}
                                <span className="vh"> {d.name}</span>
                              </Button>
                            </EditOnly>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </Section>
  
              <Section
                title="RP agreement"
                id="orp-agr"
                action={
                  <EditOnly>
                    <Button variant="secondary" iconLeft={<Icon name="upload" size={18} />} disabled={!ready || !!moving} onClick={() => setPop({ kind: 'send' })}>
                      {r.agreements.length ? 'Send new agreement' : 'Send agreement'}
                    </Button>
                  </EditOnly>
                }
              >
                {facts([
                  ['Active agreement', active ? `Since ${dayOf(active.effective!)}` : 'None accepted yet: commission is held'],
                  ...(next ? ([['Next', `Active from ${dayOf(next.effective!)}`]] as [string, ReactNode][]) : []),
                  ['Open now', moving ? openText(moving) : 'Nothing open'],
                ])}
                {r.agreements.length === 0 ? (
                  <p className="muted ops-empty">{ready ? 'No agreement yet.' : 'No agreement yet. Verify every document to send one.'}</p>
                ) : (
                  <div className="stab-wrap ops-agr">
                    <table className="itab ops-tab">
                      <thead>
                        <tr>
                          <th scope="col">Agreement</th>
                          <th scope="col">Status</th>
                          <th scope="col">Sent</th>
                          <th scope="col">Signed copy</th>
                          <th scope="col">Decision</th>
                          <th scope="col">Effective from</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...r.agreements].reverse().map((a) => (
                          <tr key={a.id}>
                            <td>
                              <button type="button" className="btn btn--link ops-strong" onClick={() => setPop({ kind: 'preview', name: agreementName(a), file: a.file.name })}>
                                {agreementName(a)}
                              </button>
                              {/* Jovial, 16 Dec: no file name and size under the agreement's name (its name opens the preview) */}
                              {a.notes && <span className="irow__sub">{a.notes}</span>}
                            </td>
                            <td>
                              <AgrPill a={a} />
                            </td>
                            <td>{a.sent ? <Stamp t={a.sent.at} by={a.sent.by} /> : <span className="muted">Not sent</span>}</td>
                            <td>
                              {a.signed ? (
                                <span className="ops-stack">
                                  <button type="button" className="btn btn--link" onClick={() => setPop({ kind: 'preview', name: `Signed copy: ${agreementName(a).toLowerCase()}`, file: a.signed!.file.name })}>
                                    Preview<span className="vh"> the signed copy of the {agreementName(a).toLowerCase()}</span>
                                  </button>
                                  <span className="muted">
                                    Signed {dayOf(a.signed.on)} · uploaded by {a.signed.by}, {stampOf(a.signed.at)}
                                  </span>
                                </span>
                              ) : a.status === 'sent' || a.status === 'sent-back' ? (
                                <span className="ops-stack">
                                  <span className="muted">Waiting for the RP</span>
                                  <EditOnly>
                                    <button type="button" className="ops-proto" onClick={() => rpUploads(a)}>
                                      Prototype: the RP uploads the signed copy
                                    </button>
                                  </EditOnly>
                                </span>
                              ) : (
                                none
                              )}
                            </td>
                            <td>
                              {a.status === 'signed' ? (
                                <span className="ops-acts">
                                  <EditOnly>
                                    <Button size="sm" onClick={() => setPop({ kind: 'agr-accept', a })}>
                                      Accept
                                    </Button>
                                  </EditOnly>
                                  <EditOnly>
                                    <Button variant="secondary" size="sm" onClick={() => setPop({ kind: 'agr-back', a })}>
                                      Send back
                                    </Button>
                                  </EditOnly>
                                </span>
                              ) : a.status === 'draft' ? (
                                <span className="ops-acts">
                                  <EditOnly>
                                    <Button size="sm" onClick={() => setPop({ kind: 'send', draft: a })}>
                                      Send
                                    </Button>
                                  </EditOnly>
                                  <EditOnly>
                                    <Button variant="secondary" size="sm" className="ops-danger-line" onClick={() => setPop({ kind: 'delete-draft', a })}>
                                      Delete draft
                                    </Button>
                                  </EditOnly>
                                </span>
                              ) : a.decision ? (
                                <span className="ops-stack">
                                  <span>
                                    {a.status === 'sent-back' ? 'Sent back' : 'Accepted'} by {a.decision.by}
                                  </span>
                                  <span className="muted">{stampOf(a.decision.at)}</span>
                                  {a.decision.reason && <span className="ops-why">{a.decision.reason}</span>}
                                </span>
                              ) : (
                                none
                              )}
                            </td>
                            <td className="num">{a.effective ? dayOf(a.effective) : <span className="muted">On acceptance</span>}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Section>
              </>
              )}
            </>
          </ViewOnlyProvider>
        )}


        {tab === 'commission' && showCommission && (
          // 9 Nov (Jovial): the RP's commission record, read only; Commissions changes it in Setup
          <ViewOnlyProvider on={commissionView}>
            <RpCommissionTab rp={r} me={me} />
          </ViewOnlyProvider>
        )}
        {tab === 'logs' && (
          <Section title="Logs" id="orp-logs">
            <ol className="ilog">
              {logs.map((e, i) => (
                <li key={i} className="ilog__item">
                  <span className="ilog__at num">{e.when}</span>
                  <span className="ilog__what">{e.what}</span>
                </li>
              ))}
            </ol>
          </Section>
        )}
        {th.inTab}
      </TabPanel>
      </>,
      )}

      {/* the pop-ups */}
      {pop?.kind === 'preview' && <PreviewSheet d={{ name: pop.name, file: pop.file }} open onClose={close} />}
      <HistorySheet
        open={pop?.kind === 'history'}
        name={pop?.kind === 'history' ? pop.name : ''}
        steps={pop?.kind === 'history' ? pop.steps : []}
        now={pop?.kind === 'history' ? pop.now : ''}
        tone={pop?.kind === 'history' ? pop.tone : 'grey'}
        onClose={close}
      />
      <DetailsSheet
        open={pop?.kind === 'details'}
        r={r}
        commEmail={commEmail}
        onClose={close}
        onSave={(v, comm) => {
          const changed = JSON.stringify({ ...r, ...v }) !== JSON.stringify(r);
          if (changed) update((x) => log({ ...x, ...v }, `Details edited by ${me}`));
          // logged in the shared store (who, when, from → to), which the Logs tab reads
          const commChanged = setCommEmail(commEmailKey(r, r.name), comm, me, r.commEmail);
          if (changed || commChanged) say('Details saved.');
          close();
        }}
      />
      <PickSheet
        open={pop?.kind === 'recruitment'}
        title="Change the BDM"
        label="BDM"
        options={BDMS}
        value={r.recruitment}
        cta="Save"
        onClose={close}
        onSave={(v) => {
          if (v !== r.recruitment) {
            update((x) => log({ ...x, recruitment: v }, `BDM changed to ${v} by ${me}`));
            say(`${v} is the BDM now.`);
          }
          close();
        }}
      />
      <PickSheet
        open={pop?.kind === 'master'}
        title={master ? 'Change the Master Partner' : 'Link a Master Partner'}
        label="Master Partner"
        options={['None', ...mps.filter((m) => m.status === 'Active').map((m) => m.name)]}
        value={master?.name ?? 'None'}
        cta={master ? 'Save' : 'Link'}
        onClose={close}
        onSave={(v) => {
          const to = mps.find((m) => m.name === v);
          if ((to?.id ?? null) !== (master?.id ?? null)) {
            link(r.id, to?.id ?? null);
            say(to ? `Linked to ${to.name}.` : 'No Master Partner now.');
          }
          close();
        }}
      />
      <Confirm
        open={pop?.kind === 'delete-draft'}
        title={pop?.kind === 'delete-draft' ? `Delete the draft agreement?` : ''}
        confirm="Delete draft"
        onCancel={close}
        onConfirm={() => {
          if (pop?.kind === 'delete-draft') {
            const a = pop.a;
            update((x) => log({ ...x, agreements: x.agreements.filter((y) => y.id !== a.id) }, `Draft agreement deleted by ${me}`));
            say('Draft deleted.');
          }
          close();
        }}
      >
        <p>Its file goes too. The RP never saw it.</p>
      </Confirm>
      {/* 3 Dec (Nesil; Jovial, R344): every Verify and Accept asks first. A verified document can still be sent back only
          until the agreement is signed (R325), so the pop-up doesn't promise "you can change it later". */}
      <Confirm
        open={pop?.kind === 'doc-verify'}
        title="Verify the document?"
        confirm="Verify"
        danger={false}
        onCancel={close}
        onConfirm={() => {
          if (pop?.kind === 'doc-verify') decide(pop.doc, 'Verified');
          close();
        }}
      >
        <p>You’ve checked the file and it’s right. The RP sees it as verified.</p>
      </Confirm>
      <Confirm
        open={pop?.kind === 'agr-accept'}
        title={pop?.kind === 'agr-accept' ? `Accept the signed copy of the ${agreementName(pop.a).toLowerCase()}?` : ''}
        confirm="Accept"
        danger={false}
        onCancel={close}
        onConfirm={() => {
          if (pop?.kind === 'agr-accept') accept(pop.a);
          close();
        }}
      >
        <p>{pop?.kind === 'agr-accept' ? `It’s signed and complete. It becomes the active agreement ${pop.a.effective && pop.a.effective > todayIso() ? `from ${dayOf(pop.a.effective)}` : 'today'}.` : ''}</p>
      </Confirm>
      <ReasonSheet
        open={pop?.kind === 'doc-back'}
        title={pop?.kind === 'doc-back' ? `Send back the ${pop.doc.name.charAt(0).toLowerCase()}${pop.doc.name.slice(1)}` : ''}
        explain={pop?.kind === 'doc-back' ? [SEND_BACK.explain, pop.doc.state === 'Verified' ? SEND_BACK.undo : ''].filter(Boolean).join(' ') : undefined}
        label={SEND_BACK.question}
        required={SEND_BACK.required}
        cta={SEND_BACK.confirm}
        onClose={close}
        onSave={(reason) => {
          if (pop?.kind === 'doc-back') decide(pop.doc, 'Sent back', reason);
          close();
        }}
      />
      <ReasonSheet
        open={pop?.kind === 'agr-back'}
        title={pop?.kind === 'agr-back' ? `Send back the signed copy of the ${agreementName(pop.a).toLowerCase()}` : ''}
        cta="Reject and send back"
        onClose={close}
        onSave={(reason) => {
          if (pop?.kind === 'agr-back') {
            const a = pop.a;
            setAgreement(a.id, (y) => ({ ...y, status: 'sent-back', signed: undefined, decision: { by: me, at: now(), reason } }));
            update((x) => log(x, `Signed copy of the ${agreementName(a).toLowerCase()} sent back by ${me}: ${reason}`));
            say('Sent back to the RP.');
          }
          close();
        }}
      />
      <ReasonSheet
        open={pop?.kind === 'suspend'}
        title={`Suspend ${r.name}`}
        explain={`New applications are paused and its commission is held; its live applications carry on. ${r.contact.name} and ${r.recruitment} hear of it by bell and email. Reactivate returns it to ${rpStatusLabel(r.status)}.`}
        label="Why it’s suspended"
        required="Write why it’s suspended: the RP and its BDM see this."
        cta="Suspend"
        onClose={close}
        onSave={(reason) => {
          const at = now();
          update((x) => ({ ...suspendRp(x, me, reason, at), log: [...x.log, { at, what: standingLog('suspended', { rp: x.name, by: me, reason, contact: x.contact.name, bdm: x.recruitment }), standing: 'suspended', reason }] }));
          say(`${r.name} is suspended. ${r.contact.name} and ${r.recruitment} are told.`);
          close();
        }}
      />
      <Confirm
        open={pop?.kind === 'reactivate'}
        title={`Reactivate ${r.name}?`}
        confirm="Reactivate"
        danger={false}
        onCancel={close}
        onConfirm={() => {
          const at = now();
          const was = rpStatusLabel(r.held?.was ?? 'Active');
          update((x) => ({ ...reactivateRp(x), log: [...x.log, { at, what: standingLog('reactivated', { rp: x.name, by: me, contact: x.contact.name, bdm: x.recruitment, was }), standing: 'reactivated' }] }));
          say(`${r.name} is back to ${was}. New applications are open again.`);
          close();
        }}
      >
        It goes back to {rpStatusLabel(r.held?.was ?? 'Active')}: new applications open again and held commission is released. {r.contact.name} and {r.recruitment} are told.
      </Confirm>
      <ReasonSheet
        open={pop?.kind === 'reject'}
        title={`Reject ${r.name}`}
        explain={`This is final: there’s no undo, and the agency would have to sign up again. ${r.contact.name} gets an email saying GSP couldn’t activate the agency and that ${r.recruitment} will call to explain.`}
        label="Why it’s rejected"
        required="Write why the agency is rejected."
        cta="Reject the agency"
        onClose={close}
        onSave={(reason) => {
          const at = now();
          update((x) => ({ ...rejectRp(x, me, reason, at), log: [...x.log, { at, what: standingLog('rejected', { rp: x.name, by: me, reason, contact: x.contact.name, bdm: x.recruitment }), standing: 'rejected', reason }] }));
          say(`${r.name} is rejected. ${r.contact.name} and ${r.recruitment} are told.`);
          close();
        }}
      />
      <SendSheet
        open={pop?.kind === 'send'}
        draft={pop?.kind === 'send' ? pop.draft : undefined}
        onClose={close}
        onSave={(a, send) => {
          update((x) => {
            const id = a.id || `a${Date.now()}`;
            const next: OpsAgreement = { ...a, id, status: send ? 'sent' : 'draft', sent: send ? { at: now(), by: me } : undefined };
            const agreements = x.agreements.some((y) => y.id === id) ? x.agreements.map((y) => (y.id === id ? next : y)) : [...x.agreements, next];
            return send ? log({ ...x, agreements }, `${agreementName(a)} sent to ${x.name} by ${me}`) : { ...x, agreements };
          });
          say(send ? `Sent to ${r.name} to sign.` : 'Draft saved.');
          close();
        }}
      />
    </div>
  );
}

const openText = (a: OpsAgreement) =>
  a.status === 'draft' ? 'A draft, not sent' : a.status === 'sent' ? `${agreementName(a)}: with the RP to sign` : a.status === 'signed' ? `${agreementName(a)}: signed copy in, to check` : `${agreementName(a)}: sent back, waiting for a new signed copy`;

function AgrPill({ a }: { a: OpsAgreement }) {
  const later = a.status === 'accepted' && (a.effective ?? '') > todayIso();
  const [tone, label]: [Tone, string] =
    // 14 Dec (tech's Statuses sheet): Draft, Pending signature, Pending review, Re-upload requested, Active, Signed, effective [date], Replaced
    a.status === 'accepted' ? ['ok', later ? `Signed, effective ${dayOf(a.effective!)}` : 'Active'] : a.status === 'signed' ? ['you', 'Pending review'] : a.status === 'sent' ? ['gsp', 'Pending signature'] : a.status === 'sent-back' ? ['you', 'Re-upload requested'] : a.status === 'replaced' ? ['grey', 'Replaced'] : ['grey', 'Draft'];
  return (
    <span className="ops-stack">
      <Pill tone={tone}>{label}</Pill>
    </span>
  );
}

const Stamp = ({ t, by }: { t: number; by: string }) => (
  <span className="ops-stack">
    <span className="num">{stampOf(t)}</span>
    <span className="muted">{by}</span>
  </span>
);

function PickSheet({ open, title, label, options, value, cta, onClose, onSave }: { open: boolean; title: string; label: string; options: string[]; value: string; cta: string; onClose: () => void; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  const [seen, setSeen] = useState(open);
  if (open !== seen) {
    setSeen(open);
    if (open) setV(value);
  }
  return (
    <Sheet open={open} onClose={onClose} center className="iform" title={title} footer={<Foot onClose={onClose}><Button onClick={() => onSave(v)}>{cta}</Button></Foot>}>
      <Field id="ops-pick" label={label}>
        <SelectInput id="ops-pick" value={v} onChange={(e) => setV(e.target.value)}>
          {[...new Set([value, ...options])].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </SelectInput>
      </Field>
    </Sheet>
  );
}

/**
 * Sending something back always says why (Nesil, 4 Nov). Demo 1: the pop-up says what Send back does and asks
 * "What's wrong, and what should the RP fix?" (required).
 */
function ReasonSheet({
  open,
  title,
  cta,
  explain,
  label = 'Why it’s sent back',
  required = 'Write why it’s sent back: the RP sees this note.',
  onClose,
  onSave,
}: {
  open: boolean;
  title: string;
  cta: string;
  explain?: string;
  label?: string;
  required?: string;
  onClose: () => void;
  onSave: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [seen, setSeen] = useState(open);
  if (open !== seen) {
    setSeen(open);
    if (open) (setReason(''), setTried(false));
  }
  const err = !reason.trim() ? required : null;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="iform"
      title={title}
      sub={explain}
      footer={
        <Foot onClose={onClose}>
          <Button
            onClick={() => {
              setTried(true);
              if (!err) onSave(reason.trim());
            }}
          >
            {cta}
          </Button>
        </Foot>
      }
    >
      <Field id="ops-why" label={label} required error={tried ? err : null}>
        <div className="control iform__area">
          <textarea id="ops-why" className="control__input" rows={4} value={reason} aria-invalid={(tried && !!err) || undefined} onChange={(e) => setReason(e.target.value)} />
        </div>
      </Field>
    </Sheet>
  );
}

/**
 * Send the agreement (as in the reference): the file, when it takes effect and what changed. No version (Jovial, 8
 * Dec): an agreement is known by its dates.
 */
function SendSheet({ open, draft, onClose, onSave }: { open: boolean; draft?: OpsAgreement; onClose: () => void; onSave: (a: OpsAgreement, send: boolean) => void }) {
  // Jovial, 9 Dec (audit answers): the agreement is one Finance keeps in Setup › Agreements (its active ones)
  const comm = useComm();
  const choices = comm.agreements.filter((g) => g.status === 'Active');
  const blank = { file: null as FileMeta | null, effective: '', until: '', notes: '', comm: '' };
  const [v, setV] = useState(blank);
  const [tried, setTried] = useState(false);
  const [seen, setSeen] = useState(open);
  if (open !== seen) {
    setSeen(open);
    if (open) (setV(draft ? { file: draft.file, effective: draft.effective ?? '', until: draft.until ?? '', notes: draft.notes ?? '', comm: draft.commAgreement ?? '' } : blank), setTried(false));
  }
  // Jovial, 9 Dec 13:16: the agreement's file is the one Finance uploaded with it in Setup › Agreements; RP Ops doesn't upload it again
  const picked = choices.find((g) => g.id === v.comm);
  const file: FileMeta | null = picked ? picked.doc : (v.file ?? null);
  const err = {
    comm: !v.comm ? 'Select the agreement.' : picked && !picked.doc ? 'This agreement has no file yet. Ask Finance to add it in Setup › Agreements.' : null,
    until: v.until && v.until < (v.effective || todayIso()) ? 'The end comes after the start.' : null,
  };
  const save = (send: boolean) => {
    setTried(true);
    if (send && Object.values(err).some(Boolean)) return;
    if (!file) return;
    onSave({ id: draft?.id ?? '', file, notes: v.notes.trim() || undefined, effective: v.effective || undefined, until: v.until || undefined, commAgreement: v.comm || undefined, status: 'draft' }, send);
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="iform"
      title="Send the agreement"
      footer={
        <Foot onClose={onClose}>
          <EditOnly>
            <Button variant="secondary" onClick={() => save(false)}>
              Save draft
            </Button>
          </EditOnly>
          <EditOnly>
            <Button onClick={() => save(true)}>Send to the RP</Button>
          </EditOnly>
        </Foot>
      }
    >
      <p className="ireq">
        <span className="field__req" aria-hidden="true">
          *
        </span>{' '}
        Required
      </p>
      <div className="ops-form">
        <Field id="ops-agr-comm" label="Agreement" required hint={picked?.doc ? `${picked.doc.name}, from Finance › Setup › Agreements. The RP signs this file and earns on it from the day the signed copy is accepted.` : 'Finance’s agreements in Setup › Agreements, each with its file. The RP signs it and earns on it from the day the signed copy is accepted.'} error={tried ? err.comm : null}>
          <SelectInput id="ops-agr-comm" value={v.comm} placeholder="Select one" invalid={tried && !!err.comm} onChange={(e) => setV({ ...v, comm: e.target.value })}>
            {choices.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        {/* Jovial, 15 Dec 10:45: RP Ops sets From and To here; on acceptance the RP's commission record (Finance › Setup › RP records) is made with them */}
        <Field id="ops-agr-from" label="From" optional hint="Empty: the day the signed copy is accepted. The RP's commission record starts on it.">
          <TextInput id="ops-agr-from" type="date" value={v.effective} onChange={(e) => setV({ ...v, effective: e.target.value })} />
        </Field>
        <Field id="ops-agr-to" label="To" optional hint="Empty: open-ended. The RP's commission record ends on it." error={tried ? err.until : null}>
          <TextInput id="ops-agr-to" type="date" value={v.until} invalid={tried && !!err.until} onChange={(e) => setV({ ...v, until: e.target.value })} />
        </Field>
        <Field id="ops-agr-notes" label="Notes" optional>
          <div className="control iform__area">
            <textarea id="ops-agr-notes" className="control__input" rows={3} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
          </div>
        </Field>
      </div>
    </Sheet>
  );
}

type DetailsValue = Pick<OpsRp, 'name' | 'contact' | 'country' | 'state' | 'city' | 'owner' | 'foundUs'>;

/** Edit the details (Nesil, 4 Nov, later): what the Details section shows, but the code and onboarding date, which the system sets. */
function DetailsSheet({ open, r, commEmail, onClose, onSave }: { open: boolean; r: OpsRp; commEmail: string; onClose: () => void; onSave: (v: DetailsValue, commEmail: string) => void }) {
  const fromRp = () => {
    const [dial, ...rest] = r.contact.phone.split(' ');
    return { name: r.name, cname: r.contact.name, email: r.contact.email, comm: commEmail, dial, number: rest.join(' '), country: r.country, state: r.state ?? '', city: r.city, owner: r.owner ?? '', foundUs: r.foundUs };
  };
  const [v, setV] = useState(fromRp);
  const [tried, setTried] = useState(false);
  const [seen, setSeen] = useState(open);
  if (open !== seen) {
    setSeen(open);
    if (open) (setV(fromRp()), setTried(false));
  }
  const set = (p: Partial<typeof v>) => setV((x) => ({ ...x, ...p }));
  const states = countryByName(v.country)?.states ?? [];
  const cities = CITIES[v.state] ?? [];
  const digits = v.number.replace(/\D/g, '');
  const err = {
    name: !v.name.trim() ? 'Enter the partner’s name.' : null,
    cname: !v.cname.trim() ? 'Enter the contact person.' : null,
    email: !EMAIL.test(v.email.trim()) ? 'Enter an email like name@example.com.' : null,
    comm: v.comm.trim() && !EMAIL.test(v.comm.trim()) ? 'Enter an email like name@example.com, or leave it empty for the sign-up email.' : null,
    phone: digits.length < 6 ? 'Enter the whole phone number.' : null,
    country: !v.country ? 'Choose the country.' : null,
    city: !v.city.trim() ? 'Enter the city.' : null,
  };
  const show = (k: keyof typeof err) => (tried ? err[k] : null);
  const save = () => {
    setTried(true);
    if (Object.values(err).some(Boolean)) {
      window.setTimeout(() => document.querySelector<HTMLElement>('.ops-rpform [aria-invalid="true"]')?.focus(), 0);
      return;
    }
    onSave({
      name: v.name.trim(),
      contact: { name: v.cname.trim(), email: v.email.trim(), phone: `${v.dial} ${v.number.trim()}` },
      country: v.country,
      state: v.state || undefined,
      city: v.city.trim(),
      owner: v.owner.trim() || undefined,
      foundUs: v.foundUs,
    }, v.comm.trim());
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="iform"
      title="Edit the details"
      footer={
        <Foot onClose={onClose}>
          <EditOnly>
            <Button onClick={save}>Save</Button>
          </EditOnly>
        </Foot>
      }
    >
      <p className="ireq">
        <span className="field__req" aria-hidden="true">
          *
        </span>{' '}
        Required
      </p>
      <div className="ops-form ops-form--2 ops-rpform">
        <Field id="orp-e-name" label="Name" required error={show('name')} className="ops-wide">
          <TextInput id="orp-e-name" value={v.name} invalid={!!show('name')} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field id="orp-e-cname" label="Contact person" required error={show('cname')}>
          <TextInput id="orp-e-cname" value={v.cname} invalid={!!show('cname')} onChange={(e) => set({ cname: e.target.value })} />
        </Field>
        <Field id="orp-e-email" label="Email" required error={show('email')}>
          <TextInput id="orp-e-email" type="email" value={v.email} invalid={!!show('email')} onChange={(e) => set({ email: e.target.value })} />
        </Field>
        <Field id="orp-e-comm" label="Commissions email" optional error={show('comm')} hint={`Commission statements and remittances go here. Empty: the sign-up email (${r.contact.email}).`}>
          <TextInput id="orp-e-comm" type="email" value={v.comm} invalid={!!show('comm')} onChange={(e) => set({ comm: e.target.value })} />
        </Field>
        <Field id="orp-e-phone" label="Phone" required error={show('phone')}>
          <PhoneInput id="orp-e-phone" dial={v.dial} number={v.number} invalid={!!show('phone')} onDial={(dial) => set({ dial })} onNumber={(number) => set({ number })} />
        </Field>
        <Field id="orp-e-owner" label="Owner" optional>
          <TextInput id="orp-e-owner" value={v.owner} onChange={(e) => set({ owner: e.target.value })} />
        </Field>
        <Field id="orp-e-country" label="Country" required error={show('country')}>
          <CountryCombobox id="orp-e-country" value={v.country} invalid={!!show('country')} onChange={(name) => name !== v.country && set({ country: name, state: '' })} />
        </Field>
        <Field id="orp-e-state" label="State or province" optional>
          {states.length ? (
            <SelectInput id="orp-e-state" value={v.state} placeholder="Choose one" allowEmpty onChange={(e) => set({ state: e.target.value })}>
              {states.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </SelectInput>
          ) : (
            <TextInput id="orp-e-state" value={v.state} onChange={(e) => set({ state: e.target.value })} />
          )}
        </Field>
        <Field id="orp-e-city" label="City" required error={show('city')}>
          <TextInput id="orp-e-city" value={v.city} list={cities.length ? 'orp-e-cities' : undefined} invalid={!!show('city')} onChange={(e) => set({ city: e.target.value })} />
        </Field>
        {cities.length > 0 && (
          <datalist id="orp-e-cities">
            {cities.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        )}
        <span className="ops-gap" aria-hidden="true" />
        <Field id="orp-e-found" label="How they found GSP" required>
          <SelectInput id="orp-e-found" value={v.foundUs} onChange={(e) => set({ foundUs: e.target.value })}>
            {[...new Set([v.foundUs, ...FOUND_US])].filter(Boolean).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </SelectInput>
        </Field>
      </div>
    </Sheet>
  );
}
