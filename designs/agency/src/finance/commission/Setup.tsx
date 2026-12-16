import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { Icon, type IconName } from '../../components/Icon';
import { MoreMenu, type MenuItem } from '../../components/MoreMenu';
import { downloadDoc } from '../../components/DocView';
import { Sheet } from '../../components/Sheet';
import { SelectMenu } from '../../components/SelectMenu';
import { CURRENCY } from '../../data/courses';
import { Seg } from '../../admin/dashboards/shared';
import { NoMatch, PageHead, Pager, Pill, RecordTabs, TabPanel, useAsk, usePaged } from '../../institution/records/parts';
import { todayIso } from '../../institution/data/records';
import { DocLine, LogsFold, type SetupTab } from './parts';
import { AgreementForm, GroupForm, NoticeForm, RecordForm, RpPicker, SettingsForm, TermsForm } from './forms';
import { whoText } from './tabs';
import { UpcomingNote, VersionsSheet } from './Versions';
import { agreementWords, chargeText, groupWords, mpWords, termsVersions, termsWords, versionNow, versionsOf, versionsUpcoming, type Version } from './words';
import { AgreementShare, MpTermsForm, MpTermsTab, ShareSteps, mpsWithoutTerms, type MpForm } from './MpTerms';
import { rpCanUse } from './store';
import { tabInHash, useTabLink } from '../../proto/pageLink';
import { nextInvoiceNumber, noticeHasRp, noticeRpsListedIdle, noticeRpsOf, noticeStatus, rpsWithoutRecord, unisWithoutTerms } from './engine';
import { ctxMps, ctxOf, mpName, rpsOfMp } from './store';
import { SALES_REGIONS } from '../../institution/data/announcements';
import { MultiPick } from '../../components/MultiPick';
import { rpsBlockedByMp } from './mp';
import { ErrorText } from '../../institution/records/parts';
import { acceptedRps, addNoticeMps, addNoticeRps, removeNoticeMp, ctxRps, ctxUnis, deleteGroup, endNotice, enrolmentsOf, ipName, removeNoticeRp, rpName, uniName, useComm } from './store';
import { COMM_LEVELS, countedText, invoiceOnText, NOTICE_STATUSES, bandsText, bonusText, byYear, countsToTier, dayText, money, pct, ratesText, shareText, tuitionText, type AgreementTerms, type Band, type GroupTerms, type MpTermsBody, type Notice, type TermsBody } from './model';
import type { Application } from '../../data/applications';
import type { Student } from '../../data/students';
import './setup-n.css';

/**
 * 15 Dec (Jovial: Nesil's layout, our features): her tab order, labels and a short lead under the tabs for each. Each
 * tab's main button sits in the page head and changes with the tab.
 */
const TABS: { key: SetupTab; label: string; lead: string }[] = [
  { key: 'rps', label: 'RP records', lead: 'The agreement each RP is on, and the notices it may use. One record per RP.' },
  { key: 'agreements', label: 'Agreements', lead: 'What GSP issues to RPs: the RP’s share of GSP’s commission, and when GSP pays it. Each RP record uses one.' },
  { key: 'notices', label: 'Notices', lead: 'Offers for a time, on top of an RP’s agreement: to the RPs listed on each and every RP in its sales regions.' },
  // Jovial, 2 Dec; Nesil's name for the tab
  { key: 'mps', label: 'Master partners', lead: 'What GSP pays on the students of a master partner’s RPs: only the MP (its RPs get nothing from GSP), or both the MP and each RP. A flat %, of what GSP earns; it changes from a day and never ends.' },
  { key: 'terms', label: 'University terms', lead: 'What each university pays GSP. A university goes live once its terms are in.' },
  { key: 'groups', label: 'Institution partners', lead: 'Institution partners whose universities count together for a tier and GSP’s bonuses: all of a partner’s universities, or some. Their students earn the IP’s lines on top of each university’s own terms.' },
  { key: 'settings', label: 'Settings', lead: 'The rules every commission line follows, for every university and RP. Each change is logged below.' },
];
export type SetupStart = { tab: SetupTab; open?: string; key: number };

/** A tab's search box. */
function Search({ id, value, onChange, placeholder }: { id: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="ssearch cset-search">
      <Icon name="search" size={18} />
      <span className="vh">{placeholder}</span>
      <input id={id} type="search" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
/** A tab's card: its tools (search, filters), its count, then its table. */
function Card({ count, tools, label, children }: { count: ReactNode; tools?: ReactNode; label: string; children: ReactNode }) {
  return (
    <section className="card stable cset-card" aria-label={label}>
      <div className="stools">
        {tools && <div className="stools__row cset-tools">{tools}</div>}
        <p className="stools__count" role="status">
          {count}
        </p>
      </div>
      {children}
    </section>
  );
}
/** "8 records": the count, its number in lining figures. */
const Count = ({ n, one, many }: { n: number; one: string; many: string }) => (
  <span>
    <span className="num iw-strong cset-n">{n}</span> {n === 1 ? one : many}
  </span>
);
/** A document: its icon and name, a link that downloads it (UI review, 8 Dec: C21). */
function FileLink({ name }: { name: string }) {
  return (
    <button type="button" className="cset-file" title={`Download ${name}`} onClick={() => downloadDoc({ name, file: name })}>
      <Icon name="file" size={14} />
      <span>{name}</span>
    </button>
  );
}
const Muted = ({ children }: { children: ReactNode }) => <span className="cmuted">{children}</span>;
const has = (q: string, ...xs: (string | undefined)[]) => !q.trim() || xs.some((x) => (x ?? '').toLowerCase().includes(q.trim().toLowerCase()));
/** "Version 2 · from 1 Jan 2026". */
const versionFrom = (v: Version<unknown>) => `Version ${v.n} · ${v.from ? `from ${dayText(v.from)}` : 'from the start'}`;
/** A band's range: "1–14", "15+". */
/** A notice's benefit, short (Nesil's "What the RP gets"): its value in our model's words; the kind sits above it. */
const benefitShort = (n: Notice) => {
  const amt = (x: number | null | undefined) => `${n.currency ? `${n.currency} ` : ''}${(x ?? 0).toLocaleString('en-GB')}`;
  const each = n.currency ? '' : ', in each university’s currency';
  switch (n.benefit) {
    case 'Bonus per enrolment':
      return `${amt(n.amount)} per enrolment${each}`;
    case 'Share':
      return pct(n.share ?? 0);
    case 'Tiered share':
      return n.bands.length ? `${pct(Math.min(...n.bands.map((b) => b.pct)))} to ${pct(Math.max(...n.bands.map((b) => b.pct)))}, by enrolments` : 'No bands yet';
    case 'Share plus amount per enrolment':
      return `${pct(n.share ?? 0)} and ${amt(n.amount)} per enrolment${each}`;
    case 'Milestone':
      return (n.milestones ?? []).map((m) => `${amt(m.amount)} at ${m.count}`).join(', ') + each;
    default:
      return tuitionText(n, uniName);
  }
};
const range = (b: Band) => `${b.from}${b.to === null ? '+' : `–${b.to}`}`;

/**
 * Commissions › Setup (Jovial, 9 Nov; Nesil's layout, 15 Dec): one page with tabs for RP records, Agreements, Notices,
 * Master partners, University terms, Institution partners and Settings, each with its lead, an amber note for what's
 * missing, its search and filters, a table and Logs folded at its foot. `start` opens a tab (and a record's form) from a
 * Commission tab's Edit in Setup.
 */
export function Setup({ me, say, start, openRp, apps, students, only, page, noticeRpsOnly }: { me: string; say: (m: string) => void; start?: SetupStart; openRp?: (id: string) => void; apps?: Application[]; only?: SetupTab[]; students?: Student[]; /** Jovial, 9 Dec: the portal may only pick a notice's RPs and master partners (no adding, editing or ending notices). */ noticeRpsOnly?: boolean; /** S23: the portal's key for this page, so the tab shows in the address (`#home/setup/notices`). */ page?: string }) {
  const extra = useMemo(() => (apps && students ? enrolmentsOf(apps, students) : []), [apps, students]);
  const s = useComm();
  const tabKeys = useMemo(() => TABS.map((t) => t.key as string).filter((k) => !only || only.includes(k as SetupTab)), [only]);
  const [tab, setTab] = useState<SetupTab>(() => start?.tab ?? ((page && tabInHash(page, tabKeys)) as SetupTab | undefined) ?? only?.[0] ?? 'rps');
  // S23: the tab is in the address, and back and forward move between tabs
  useTabLink(page ?? '', page ? tab : '', tabKeys, (t) => pickRef.current(t as SetupTab));
  const [q, setQ] = useState('');
  const [tile, setTile] = useState<'missing' | ''>('');
  // Jovial, 10 Dec: University terms filters by destination (the university's country); Nesil's single pick
  const [dest, setDest] = useState('');
  // Nesil: RP records filter by sales region, and by agreement from an agreement's "RPs on it"
  const [region, setRegion] = useState('');
  const [agFilter, setAgFilter] = useState('');
  const [ntSt, setNtSt] = useState('');
  const [recForm, setRecForm] = useState<{ rp: string | null; preset?: string } | null>(null);
  const [agForm, setAgForm] = useState<{ id: string | null; seed?: { body: AgreementTerms; n: number } } | null>(null);
  const [ntForm, setNtForm] = useState<{ id: string | null } | null>(null);
  const [ntRps, setNtRps] = useState<string | null>(null);
  const [ntReach, setNtReach] = useState<string | null>(null);
  const [tmForm, setTmForm] = useState<{ uni: string | null; preset?: string; seed?: { body: TermsBody; n: number } } | null>(null);
  const [grForm, setGrForm] = useState<{ id: string | null; seed?: { body: GroupTerms; n: number } } | null>(null);
  // Jovial, 2 Dec (A11): every terms record's versions, newest first, with what changed and Restore
  const [ver, setVer] = useState<{ kind: 'terms' | 'group' | 'ag' | 'mp'; id: string } | null>(null);
  const [stForm, setStForm] = useState(false);
  const [mpForm, setMpForm] = useState<MpForm>(null);
  const { ask, dialog } = useAsk();
  const seen = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!start || start.key === seen.current) return;
    seen.current = start.key;
    setTab(start.tab);
    setQ('');
    setTile('');
    const o = start.open;
    if (!o) return;
    const isNew = o.startsWith('new:');
    const id = o.replace(/^new:/, '');
    if (start.tab === 'rps') setRecForm(isNew ? { rp: null, preset: id } : { rp: id });
    if (start.tab === 'terms') setTmForm(isNew ? { uni: null, preset: id } : { uni: id });
    if (start.tab === 'mps') setMpForm({ mp: id });
  }, [start?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const pickRef = useRef<(k: SetupTab) => void>(() => undefined);
  const pick = (k: SetupTab) => {
    setTab(k);
    setQ('');
    setTile('');
    setAgFilter('');
  };
  pickRef.current = pick;
  const today = todayIso();
  const logs = (area: string) => s.logs.filter((l) => l.area === area);
  const counts: Record<SetupTab, number | undefined> = { rps: s.records.length, agreements: s.agreements.length, notices: s.notices.length, terms: s.terms.length, groups: s.groups.length, mps: (s.mpTerms ?? []).length, settings: undefined };
  // UI review, 8 Dec (C17) → Nesil, 15 Dec: the tab's main button in the page head, changing with the tab
  const add: Record<SetupTab, [string, () => void, IconName] | null> = {
    rps: ['Add RP record', () => setRecForm({ rp: null }), 'plus'],
    agreements: ['Add agreement', () => setAgForm({ id: null }), 'plus'],
    notices: noticeRpsOnly ? null : ['Add notice', () => setNtForm({ id: null }), 'plus'],
    terms: ['Add university terms', () => setTmForm({ uni: null }), 'plus'],
    groups: ['Add IP terms', () => setGrForm({ id: null }), 'plus'],
    mps: ['Add master partner terms', () => setMpForm({ mp: null }), 'plus'],
    settings: ['Edit settings', () => setStForm(true), 'edit'],
  };
  const act = add[tab];
  /** UI review, 8 Dec (C18), in Nesil's calm amber note: what's missing, and a button that shows those rows. */
  const missing = (n: number, words: ReactNode, back: string) =>
    n > 0 && (
      <div className="cset-note" role="status">
        <Icon name="info" size={18} />
        <p>
          <b className="num">{n}</b> {words}
        </p>
        <Button size="sm" variant="secondary" aria-pressed={!!tile} onClick={() => setTile(tile ? '' : 'missing')}>
          {tile ? back : 'Show them'}
        </Button>
      </div>
    );

  /* ---------- RP records ---------- */
  const allRps = ctxRps();
  const rpRows = useMemo(() => {
    return s.records
      .map((r) => {
        const rp = allRps.find((x) => x.id === r.rp)!;
        return { r, rp, ag: s.agreements.find((a) => a.id === r.agreement), notices: rp ? s.notices.filter((n) => noticeHasRp(n, rp, s.settings.regionGroups)).map((n) => n.name) : [] };
      })
      .filter((x) => x.rp);
  }, [s]); // eslint-disable-line react-hooks/exhaustive-deps
  const withoutRecord = rpsWithoutRecord(s, acceptedRps());
  const regions = [...new Set([...rpRows.map((x) => x.rp.region), ...withoutRecord.map((r) => r.region)].filter(Boolean) as string[])].sort();
  const recShown = rpRows.filter((x) => has(q, x.rp.name, x.rp.code) && (!region || x.rp.region === region) && (!agFilter || x.r.agreement === agFilter));
  const waitShown = withoutRecord.filter((r) => has(q, r.name, r.code) && (!region || r.region === region));
  const recPg = usePaged(recShown, [q, region, agFilter]);
  /** The agreement's version in force today: its share in words. */
  const agNow = (id: string) => {
    const rec = s.agreements.find((a) => a.id === id);
    if (!rec) return undefined;
    const vs = versionsOf<AgreementTerms>(agTermsOf(rec), rec.earlier);
    return { rec, vs, cv: versionNow(vs, today) ?? vs[vs.length - 1] };
  };

  const rpsTab = (
    <>
      {missing(withoutRecord.length, `${withoutRecord.length === 1 ? 'RP has' : 'RPs have'} accepted an agreement and ${withoutRecord.length === 1 ? 'has' : 'have'} no record yet. Their students earn nothing until one is added.`, 'Show records')}
      <Card
        label={tile ? 'RPs without a record' : 'RP records'}
        count={tile ? <Count n={waitShown.length} one="RP without a record" many="RPs without a record" /> : <Count n={recShown.length} one="record" many="records" />}
        tools={
          <>
            <Search id="cset-rp-q" value={q} onChange={setQ} placeholder="RP name or RP ID" />
            <div className="cset-filter">
              <SelectMenu id="cset-rp-region" label="Sales region" value={region} onChange={setRegion} placeholder="Every sales region" options={[{ value: '', label: 'Every sales region' }, ...regions.map((r) => ({ value: r, label: r }))]} />
            </div>
            {agFilter && !tile && (
              <button type="button" className="cset-chip" onClick={() => setAgFilter('')}>
                {s.agreements.find((a) => a.id === agFilter)?.name ?? agFilter}
                <Icon name="close" size={14} />
                <span className="vh">: show every agreement</span>
              </button>
            )}
          </>
        }
      >
        {tile ? (
          waitShown.length ? (
            <div className="stab-wrap">
              <table className="itab cset-tab">
                <thead>
                  <tr>
                    <th scope="col">RP</th>
                    <th scope="col">Sales region</th>
                    <th scope="col">Agreement accepted</th>
                    <th scope="col">
                      <span className="vh">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {waitShown.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <span className="iw-strong">{r.name}</span>
                        <span className="iw-sub num">{r.code}</span>
                      </td>
                      <td>{r.region}</td>
                      <td className="num iw-nowrap">{dayText(allRps.find((x) => x.id === r.id)!.agreements.find((a) => a.status === 'accepted')?.effective ?? today)}</td>
                      <td className="iw-acts">
                        <Button size="sm" variant="secondary" iconLeft={<Icon name="plus" size={16} />} onClick={() => setRecForm({ rp: null, preset: r.id })}>
                          Add record<span className="vh"> for {r.name}</span>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <NoMatch what="RPs" onClear={() => (setQ(''), setRegion(''))} />
          )
        ) : recShown.length ? (
          <>
            <div className="stab-wrap">
              <table className="itab cset-tab">
                <thead>
                  <tr>
                    <th scope="col">RP</th>
                    <th scope="col">Sales region</th>
                    <th scope="col">Agreement</th>
                    <th scope="col">Notices</th>
                    <th scope="col">In force</th>
                    <th scope="col">
                      <span className="vh">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {recPg.rows.map(({ r, rp, ag, notices }) => {
                    const now = ag ? agNow(ag.id) : undefined;
                    const items: MenuItem[] = [{ id: 'edit', label: 'Edit', icon: 'edit', onPick: () => setRecForm({ rp: r.rp }) }, ...(openRp ? [{ id: 'open', label: 'Open RP', icon: 'external' as const, onPick: () => openRp(r.rp) }] : [])];
                    return (
                      <tr key={r.rp}>
                        <td>
                          <span className="iw-strong">{rp.name}</span>
                          <span className="iw-sub num">{rp.code}</span>
                        </td>
                        <td>{rp.region}</td>
                        <td>
                          <span className="cset-ag">
                            {ag?.name}
                            {ag?.status === 'Retired' && <Pill tone="grey">Retired</Pill>}
                          </span>
                          <span className="iw-sub">{r.ownFlat != null ? `Own terms: ${pct(r.ownFlat)} flat` : now ? shareText(now.cv.body) : ''}</span>
                        </td>
                        <td>
                          {notices.length ? (
                            <span className="cset-list" title={notices.join('\n')}>
                              {notices[0]}
                              {notices.length > 1 && <span className="iw-sub num">and {notices.length - 1} more</span>}
                            </span>
                          ) : (
                            <Muted>None</Muted>
                          )}
                        </td>
                        <td className="iw-nowrap">
                          <span className="num">{dayText(r.from)}</span>
                          <span className="iw-sub num">{r.to ? `to ${dayText(r.to)}` : 'No end date'}</span>
                        </td>
                        <td className="iw-acts">
                          <MoreMenu id={`cset-rp-${r.rp}`} label={`More for ${rp.name}`} items={items} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pager pg={recPg} what="records" />
          </>
        ) : (
          <NoMatch what="RP records" onClear={() => (setQ(''), setRegion(''), setAgFilter(''))} />
        )}
      </Card>
    </>
  );

  /* ---------- Agreements ---------- */
  // Jovial, 15 Dec (engineering walkthrough): agreements aren't retired, so the list shows them all
  const agRows = s.agreements.filter((a) => has(q, a.name, a.doc?.name));
  const agTab = (
    <Card
      label="Agreements"
      count={<Count n={agRows.length} one="agreement" many="agreements" />}
      tools={
        <>
          <Search id="cset-ag-q" value={q} onChange={setQ} placeholder="Agreement or its file" />
        </>
      }
    >
      {agRows.length ? (
        <div className="stab-wrap">
          <table className="itab cset-tab">
            <thead>
              <tr>
                <th scope="col">Agreement</th>
                <th scope="col">The RP’s share of GSP’s commission</th>
                <th scope="col">Pays within</th>
                <th scope="col">RPs on it</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="vh">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {agRows.map((rec) => {
                // QA r3 (B3): the version in force today; one still to start under it
                const vs = versionsOf<AgreementTerms>(agTermsOf(rec), rec.earlier);
                const cv = versionNow(vs, today) ?? vs[0];
                const a = { ...rec, ...cv.body };
                const up = versionsUpcoming(vs, today).filter((x) => x !== cv);
                const n = s.records.filter((r) => r.agreement === a.id).length;
                const items: MenuItem[] = [
                  { id: 'edit', label: 'Edit', icon: 'edit', onPick: () => setAgForm({ id: a.id }) },
                  ...(a.earlier.length ? [{ id: 'versions', label: `Versions (${a.earlier.length + 1})`, icon: 'clock' as const, onPick: () => setVer({ kind: 'ag', id: a.id }) }] : []),
                ];
                return (
                  <tr key={a.id}>
                    <td>
                      <button type="button" className="btn btn--link iw-strong cset__open" onClick={() => setAgForm({ id: a.id })}>
                        {a.name}
                      </button>
                      <span className="iw-sub num">{versionFrom(cv)}</span>
                      {a.doc ? <FileLink name={a.doc.name} /> : <span className="iw-sub">No document</span>}
                    </td>
                    <td className="cset-viz">
                      <AgreementShare a={a} name={a.name} />
                      {a.shareType !== 'Flat' && (
                        <span className="iw-sub">
                          {`Counted per ${countedText(a.countedPer).toLowerCase()}`}
                          {a.retro ? (a.retroTop ? ', retrospective at the top band' : ', retrospective') : ''}
                        </span>
                      )}
                      {up.map((x) => (
                        <UpcomingNote key={x.n} v={x} detail={shareText(x.body)} />
                      ))}
                    </td>
                    <td className="num iw-nowrap">{`${a.payDays} days`}</td>
                    <td>
                      {n ? (
                        <button type="button" className="cset-link num" onClick={() => (pick('rps'), setAgFilter(a.id))}>
                          {`${n} ${n === 1 ? 'RP' : 'RPs'}`}
                          <span className="vh"> on {a.name}: show them</span>
                        </button>
                      ) : (
                        <Muted>None yet</Muted>
                      )}
                    </td>
                    <td>
                      <Pill tone={a.status === 'Active' ? 'ok' : 'grey'}>{a.status}</Pill>
                    </td>
                    <td className="iw-acts">
                      <MoreMenu id={`cset-ag-${a.id}`} label={`More for ${a.name}`} items={items} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <NoMatch what="agreements" onClear={() => setQ('')} />
      )}
    </Card>
  );

  /* ---------- Notices ---------- */
  const ntStatuses = ['Not issued', ...NOTICE_STATUSES] as string[];
  const ntOrder = ['Not issued', 'Active', 'Upcoming', 'Expired'].filter((x) => ntStatuses.includes(x));
  const ntBy = (st: string) => s.notices.filter((n) => noticeStatus(n, today) === st).length;
  const ntRows = s.notices.filter((n) => has(q, n.name, n.doc.name) && (!ntSt || noticeStatus(n, today) === ntSt));
  const ntPg = usePaged(ntRows, [q, ntSt]);
  const ntTab = (
    <Card
      label="Notices"
      count={<Count n={ntRows.length} one="notice" many="notices" />}
      tools={
        <>
          <Search id="cset-nt-q" value={q} onChange={setQ} placeholder="Notice or its file" />
          <Seg label="Status" id="cset-nt-status" value={ntSt} onChange={setNtSt} opts={[['', `All ${s.notices.length}`], ...ntOrder.filter((x) => ntBy(x)).map((x) => [x, `${x} ${ntBy(x)}`] as [string, string])]} />
        </>
      }
    >
      {ntRows.length ? (
        <>
          <div className="stab-wrap">
            <table className="itab cset-tab">
              <thead>
                <tr>
                  <th scope="col">Notice</th>
                  <th scope="col">Applications created</th>
                  <th scope="col">Who gets it</th>
                  <th scope="col">What the RP gets</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="vh">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ntPg.rows.map((n) => {
                  const st = noticeStatus(n, today);
                  const span = (Date.parse(n.ends) - Date.parse(n.starts)) / 864e5;
                  const done = span > 0 ? Math.min(1, Math.max(0, (Date.parse(today) - Date.parse(n.starts)) / 864e5 / span)) : 0;
                  // Jovial, 16 Dec: no Which enrolments column (the notice's own form and document say which)
                  const who = whoText(n, rpName, mpName, rpCanUse).split('; ');
                  const items: MenuItem[] = [
                    ...(noticeRpsOnly ? [] : [{ id: 'edit', label: 'Edit', icon: 'edit' as const, onPick: () => setNtForm({ id: n.id }) }]),
                    { id: 'rps', label: noticeRpsOnly ? 'Select RPs' : 'RPs', icon: 'partner', onPick: () => setNtRps(n.id) },
                    // R423 (Jovial, 4 Dec): no Issue: saving the RPs issues the notice
                    ...(st !== 'Expired' && !noticeRpsOnly
                      ? [
                          {
                            id: 'end',
                            label: 'End now',
                            icon: 'close' as const,
                            danger: true,
                            onPick: () =>
                              ask(`End ${n.name} today?`, 'End now', <p>Enrolments after today don’t get it. Earlier ones keep it.</p>, () => {
                                endNotice(n.id, me);
                                say(`${n.name} ends today.`);
                              }),
                          },
                        ]
                      : []),
                  ];
                  return (
                    <tr key={n.id}>
                      <td>
                        <button type="button" className="btn btn--link iw-strong cset__open" onClick={() => (noticeRpsOnly ? setNtRps(n.id) : setNtForm({ id: n.id }))}>
                          {n.name}
                        </button>
                        <FileLink name={n.doc.name} />
                      </td>
                      <td className="iw-nowrap">
                        <span className="num">{dayText(n.starts)}</span>
                        <span className="iw-sub num">{`to ${dayText(n.ends)}`}</span>
                        {st === 'Active' && span > 0 && (
                          <span className="cset-time" role="img" aria-label={`${Math.round(done * 100)}% of its time gone`}>
                            <i style={{ width: `${done * 100}%` }} />
                          </span>
                        )}
                      </td>
                      <td>
                        {/* Jovial, 16 Dec: who gets it opens the list of the RPs it reaches */}
                        <button type="button" className="btn btn--link cset-who-open" aria-label={`RPs ${n.name} reaches`} onClick={() => setNtReach(n.id)}>
                          {who.map((w, i) => (i ? <span key={i} className="iw-sub">{w}</span> : <span key={i} className="cset-list">{w}</span>))}
                        </button>
                      </td>
                      <td>
                        <span className="cset-benefit">
                          <span className="cset-benefit__k">{n.benefit}</span>
                          <span className="cset-benefit__v num">{benefitShort(n)}</span>
                        </span>
                        {n.benefit === 'Tiered share' && n.bands.length > 0 && <ShareSteps label={n.name} bands={n.bands} />}
                        {/* Jovial, 14 Dec: every notice is paid on top; a tiered one says whether it counts toward the RP's tier; % of tuition is paid alone */}
                        <span className="iw-sub">
                          {n.benefit === 'Tiered share'
                            ? `${countsToTier(n) ? 'Counts' : 'Doesn’t count'} toward the RP’s own tier${n.retro ? ', retrospective' : ''}`
                            : n.benefit === '% of tuition'
                              ? 'Paid alone: in place of the RP’s agreement on that student'
                              : 'On top of the RP’s agreement'}
                        </span>
                      </td>
                      <td>
                        {/* Jovial, 4 Dec: who issued it shows here; UI review, 8 Dec (C21): in the pill's tip */}
                        <span title={n.issued ? `Issued by ${n.issued.by} on ${dayText(new Date(n.issued.at).toISOString())}` : 'Saving its RPs issues it'}>
                          <Pill tone={!n.issued ? 'you' : st === 'Active' ? 'ok' : st === 'Upcoming' ? 'uni' : 'grey'}>{st}</Pill>
                        </span>
                        {!n.issued && <span className="iw-sub">RP Ops issues it</span>}
                      </td>
                      <td className="iw-acts">
                        <MoreMenu id={`cset-nt-${n.id}`} label={`More for ${n.name}`} items={items} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager pg={ntPg} what="notices" />
        </>
      ) : (
        <NoMatch what="notices" onClear={() => (setQ(''), setNtSt(''))} />
      )}
    </Card>
  );

  /* ---------- University terms ---------- */
  const unis = ctxUnis();
  const withoutTerms = unisWithoutTerms(s, unis);
  const dests = [...new Set(unis.map((u) => u.country as string))].sort();
  const tmMatch = (u: (typeof unis)[number]) => has(q, u.name, ipName(u.ip)) && (!dest || u.country === dest);
  const tmRows = unis.filter((u) => s.terms.some((t) => t.uni === u.id)).filter(tmMatch);
  const tmNone = withoutTerms.filter(tmMatch);
  // Jovial, 10 Dec: 10 universities a page
  const tmPg = usePaged(tmRows, [q, dest], 10);
  const tmTab = (
    <>
      {missing(withoutTerms.length, `${withoutTerms.length === 1 ? 'university has' : 'universities have'} no terms yet, and can’t go live until they’re entered.`, 'Show terms')}
      <Card
        label={tile ? 'Universities without terms' : 'University terms'}
        count={tile ? <Count n={tmNone.length} one="university without terms" many="universities without terms" /> : <Count n={tmRows.length} one="university" many="universities" />}
        tools={
          <>
            <Search id="cset-tm-q" value={q} onChange={setQ} placeholder="University or partner" />
            <div className="cset-filter">
              <SelectMenu id="cset-tm-dest" label="Destination" value={dest} onChange={setDest} placeholder="Every destination" options={[{ value: '', label: 'Every destination' }, ...dests.map((d) => ({ value: d, label: d }))]} />
            </div>
          </>
        }
      >
        {tile ? (
          tmNone.length ? (
            <div className="stab-wrap">
              <table className="itab cset-tab">
                <thead>
                  <tr>
                    <th scope="col">University</th>
                    <th scope="col">Destination</th>
                    <th scope="col">Currency</th>
                    <th scope="col">
                      <span className="vh">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {tmNone.map((u) => {
                    const ip = ipName(u.ip);
                    return (
                      <tr key={u.id}>
                        <td>
                          <span className="iw-strong">{u.name}</span>
                          {ip && ip !== u.name && <span className="iw-sub">{ip}</span>}
                        </td>
                        <td>{u.country}</td>
                        <td>{CURRENCY[u.country]}</td>
                        <td className="iw-acts">
                          <Button size="sm" variant="secondary" iconLeft={<Icon name="plus" size={16} />} onClick={() => setTmForm({ uni: null, preset: u.id })}>
                            Enter terms<span className="vh"> for {u.name}</span>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <NoMatch what="universities" onClear={() => (setQ(''), setDest(''))} />
          )
        ) : tmRows.length ? (
          <>
            <div className="stab-wrap">
              <table className="itab cset-tab">
                <thead>
                  <tr>
                    <th scope="col">University</th>
                    <th scope="col">What GSP earns</th>
                    <th scope="col">Paid</th>
                    <th scope="col">Pays within</th>
                    <th scope="col">In force</th>
                    <th scope="col">
                      <span className="vh">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {tmPg.rows.map((u) => {
                    const rec = s.terms.find((x) => x.uni === u.id)!;
                    // QA r3 (B3): the version in force today; one still to start is shown under it, with its day
                    const vs = termsVersions(rec);
                    const cv = versionNow(vs, today) ?? vs[0];
                    const t = cv.body;
                    const up = versionsUpcoming(vs, today).filter((x) => x !== cv);
                    const cur = t.currency || CURRENCY[u.country];
                    const ip = ipName(u.ip);
                    const from = cv.from ?? rec.startsFrom ?? null;
                    return (
                      // UI review, 8 Dec (C20): the row opens the university's terms; ⋯ has the rest
                      <tr key={u.id} className="cset__row" onClick={(e) => { if (!(e.target as HTMLElement).closest('button, a')) setTmForm({ uni: u.id }); }}>
                        <td>
                          <button type="button" className="btn btn--link iw-strong cset__open" onClick={() => setTmForm({ uni: u.id })}>
                            {u.name}
                          </button>
                          {/* UI review, 8 Dec (C19): the partner only when it's another organisation */}
                          <span className="iw-sub">{[ip && ip !== u.name ? ip : '', u.country, cur].filter(Boolean).join(' · ')}</span>
                        </td>
                        <td title={ratesText(t, cur)}>
                          <Rates t={t} cur={cur} />
                        </td>
                        <td>
                          {`${t.payUnit}, ${chargeText(t.charge, cur).replace(/^The /, '').toLowerCase()}`}
                          <span className="iw-sub">{`Invoiced on ${invoiceOnText(t).toLowerCase()}`}</span>
                        </td>
                        <td className="num iw-nowrap">{`${t.payDays} days`}</td>
                        <td className="iw-nowrap">
                          <span className="num">{from ? dayText(from) : 'Every intake'}</span>
                          <span className="iw-sub num">{`Version ${cv.n}`}</span>
                          {up.map((x) => (
                            <UpcomingNote key={x.n} v={x} />
                          ))}
                        </td>
                        <td className="iw-acts">
                          <MoreMenu
                            id={`cset-tm-${u.id}`}
                            label={`More for ${u.name}`}
                            items={[
                              { id: 'edit', label: 'Edit terms', icon: 'edit', onPick: () => setTmForm({ uni: u.id }) },
                              ...(rec.earlier.length ? [{ id: 'versions', label: `Versions (${rec.earlier.length + 1})`, icon: 'clock' as const, onPick: () => setVer({ kind: 'terms', id: u.id }) }] : []),
                            ]}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pager pg={tmPg} what="universities" />
          </>
        ) : (
          <NoMatch what="universities" onClear={() => (setQ(''), setDest(''))} />
        )}
      </Card>
    </>
  );

  /* ---------- Institution partners ---------- */
  const grRows = s.groups.filter((g) => has(q, g.name, ...g.members.map(uniName)));
  const grTab = (
    <Card label="Institution partners’ terms" count={<Count n={grRows.length} one="institution partner" many="institution partners" />} tools={<Search id="cset-gr-q" value={q} onChange={setQ} placeholder="Institution partner or university" />}>
      {grRows.length ? (
        <div className="stab-wrap">
          <table className="itab cset-tab">
            <thead>
              <tr>
                <th scope="col">Institution partner</th>
                <th scope="col">Universities that count</th>
                <th scope="col">IP tier</th>
                <th scope="col">Extra commission</th>
                <th scope="col">
                  <span className="vh">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {grRows.map((rec) => {
                // QA r3 (B3): the version in force today; one still to start under it
                const vs = versionsOf<GroupTerms>(groupTermsOf(rec), rec.earlier);
                const cv = versionNow(vs, today) ?? vs[0];
                const g = { ...rec, ...cv.body };
                const up = versionsUpcoming(vs, today).filter((x) => x !== cv);
                const home = ctxUnis().find((u) => u.id === g.members[0])?.country;
                const cur = home ? CURRENCY[home] : '';
                const ofIp = ctxUnis().filter((u) => u.ip === g.ip).length;
                return (
                  <tr key={g.id}>
                    <td>
                      <span className="iw-strong">{g.name}</span>
                      <span className="iw-sub num">{versionFrom(cv)}</span>
                    </td>
                    <td>
                      <span className="num">{g.members.length}</span> {g.members.length === 1 ? 'university' : 'universities'}
                      {ofIp > g.members.length && <span className="num">{` of ${ofIp}`}</span>}
                      <span className="iw-sub">{g.members.map(uniName).join(', ')}</span>
                    </td>
                    <td>
                      {g.bands.length ? (
                        <>
                          <span className="cset-rates">
                            {g.bands.map((b, i) => (
                              <span key={i} className="cset-rate">
                                <b className="num">{b.amt != null ? money(b.amt, cur) : pct(b.pct)}</b>
                                <span className="num">{`${range(b)} students`}</span>
                              </span>
                            ))}
                          </span>
                          <span className="iw-sub">
                            {`Counted per ${countedText(g.countedPer).toLowerCase()}`}
                            {g.tierRetro ? ', retrospective' : ''}
                            {g.tierPerCountry ? `, per student’s ${g.tierCountryBy === 'Current country' ? 'current country' : 'nationality'}` : ''}
                          </span>
                        </>
                      ) : (
                        <Muted>No tier</Muted>
                      )}
                      {up.map((x) => (
                        <UpcomingNote key={x.n} v={x} detail={x.body.bands.length ? bandsText(x.body.bands, '%', cur) : 'no tier'} />
                      ))}
                    </td>
                    <td>
                      {g.bonus.length ? (
                        g.bonus.map((b) => (
                          <span key={b.name} className="cset-list">
                            {b.name}
                            <span className="iw-sub">{bonusText(b, cur)}</span>
                          </span>
                        ))
                      ) : (
                        <Muted>None</Muted>
                      )}
                    </td>
                    <td className="iw-acts">
                      <MoreMenu
                        id={`cset-gr-${g.id}`}
                        label={`More for ${g.name}`}
                        items={[
                          { id: 'edit', label: 'Edit', icon: 'edit', onPick: () => setGrForm({ id: g.id }) },
                          ...(g.earlier?.length ? [{ id: 'versions', label: `Versions (${g.earlier.length + 1})`, icon: 'clock' as const, onPick: () => setVer({ kind: 'group', id: g.id }) }] : []),
                          {
                            id: 'delete',
                            label: 'Delete',
                            icon: 'trash',
                            danger: true,
                            onPick: () =>
                              ask(`Delete ${g.name}’s terms?`, 'Delete', <p>Its universities are counted on their own from now. Lines already invoiced don’t change.</p>, () => {
                                deleteGroup(g.id, me);
                                say(`${g.name} deleted.`);
                              }),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <NoMatch what="institution partners" onClear={() => setQ('')} />
      )}
    </Card>
  );

  // the Versions sheet of whichever record asked for it (Jovial, 2 Dec, A11)
  const versionsSheet = (() => {
    const close = () => setVer(null);
    const tm = ver?.kind === 'terms' ? s.terms.find((t) => t.uni === ver.id) : undefined;
    if (tm) {
      const cur = tm.currency || CURRENCY[ctxUnis().find((u) => u.id === tm.uni)?.country as keyof typeof CURRENCY] || '';
      const { uni: _u, created: _c, updated: _p, earlier, ...body } = tm;
      const vs = versionsOf<TermsBody>(body, earlier);
      return <VersionsSheet open title={`${uniName(tm.uni)}’s terms: versions`} versions={vs} words={(b) => termsWords(b, b.currency || cur)} saved={(v) => (v.until ? earlier.find((e) => e.until === v.until)?.saved : tm.updated)} onRestore={(b, n) => (close(), setTmForm({ uni: tm.uni, seed: { body: b, n } }))} onClose={close} />;
    }
    const gr = ver?.kind === 'group' ? s.groups.find((g) => g.id === ver.id) : undefined;
    if (gr) {
      const home = ctxUnis().find((u) => u.id === gr.members[0])?.country;
      const cur = home ? CURRENCY[home as keyof typeof CURRENCY] : '';
      const vs = versionsOf<GroupTerms>(groupTermsOf(gr), gr.earlier);
      return <VersionsSheet open title={`${gr.name}’s IP terms: versions`} versions={vs} words={(b) => groupWords(b, cur, uniName)} saved={(v) => (v.until ? gr.earlier?.find((e) => e.until === v.until)?.saved : gr.updated)} onRestore={(b, n) => (close(), setGrForm({ id: gr.id, seed: { body: b, n } }))} onClose={close} />;
    }
    const ag = ver?.kind === 'ag' ? s.agreements.find((a) => a.id === ver.id) : undefined;
    if (ag) {
      const { id: _i, name: _n, status: _s, created: _c, updated: _p, earlier, ...body } = ag;
      const vs = versionsOf<AgreementTerms>(body, earlier);
      return <VersionsSheet open title={`${ag.name}: versions`} versions={vs} words={agreementWords} saved={(v) => (v.until ? earlier.find((e) => e.until === v.until)?.saved : ag.updated)} onRestore={(b, n) => (close(), setAgForm({ id: ag.id, seed: { body: b, n } }))} onClose={close} />;
    }
    const mp = ver?.kind === 'mp' ? (s.mpTerms ?? []).find((t) => t.mp === ver.id) : undefined;
    if (mp) {
      const { id: _i, mp: _m, from, created: _c, updated: _p, earlier, ...body } = mp;
      const vs = versionsOf<MpTermsBody>(body, earlier, from);
      return <VersionsSheet open title={`${mpName(mp.mp)}’s terms: versions`} sub={`${vs.length} versions. Each applies to students who start in its dates.`} versions={vs} words={mpWords} saved={(v) => (v.until ? earlier.find((e) => e.until === v.until)?.saved : mp.updated)} onRestore={(b, n) => (close(), setMpForm({ mp: mp.mp, seed: { body: b, n } }))} onClose={close} />;
    }
    return null;
  })();

  /* ---------- Master partners (Jovial, 2 Dec) ---------- */
  const mpMissing = mpsWithoutTerms(s);
  const mpTab = (
    <>
      {mpMissing.length > 0 && (
        <div className="cset-note" role="status">
          <Icon name="info" size={18} />
          <p>
            <b className="num">{mpMissing.length}</b> {`${mpMissing.length === 1 ? 'master partner has' : 'master partners have'} no terms yet: ${mpMissing.map((m) => m.name).join(', ')}.`}
          </p>
          <Button size="sm" variant="secondary" onClick={() => setMpForm({ mp: null })}>
            Add terms
          </Button>
        </div>
      )}
      <Card label="Master partners’ terms" count={<Count n={(s.mpTerms ?? []).length} one="master partner" many="master partners" />} tools={<Search id="cset-mp-q" value={q} onChange={setQ} placeholder="Master partner or RP" />}>
        <MpTermsTab q={q} setForm={setMpForm} onClear={() => setQ('')} onVersions={(mp) => setVer({ kind: 'mp', id: mp })} />
      </Card>
    </>
  );

  /* ---------- Settings: Nesil's cards ---------- */
  const S = s.settings;
  const stTab = (
    <div className="cset-settings">
      {(
        [
          ['clock', 'Dates and claims', [
            ['Financial year starts', new Date(Date.UTC(2000, S.fyStart - 1, 1)).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' })],
            ['Census fallback', `${S.fallbackWeeks} weeks after the study period starts (an estimated date)`],
            ['To review takes', `Ready to invoice lines, plus Expected lines due within ${S.reviewDueDays ?? 30} days`],
            ['RPs can claim for', `${S.rpClaimMonths} months after the study period ends`],
            ['Chase a recovery after', `${S.recoveryChaseDays ?? 90} days with nothing to set it against`],
          ]],
          ['wallet', 'Invoices and tax', [
            ['GST on invoices to universities', Object.entries(S.gst).map(([k, n]) => `${k} ${pct(n ?? 0)}`).join(', ') || 'None'],
            // UI review, 8 Dec (C23): an example, with the pattern in its tip
            ['GSP’s invoice number', <span title={`Pattern: ${S.invoiceFormat}`}>{s.terms[0] ? `Like ${nextInvoiceNumber(s, s.terms[0].uni, today)}` : S.invoiceFormat}</span>],
            ['Invoices to universities go from', S.invoiceFrom],
            ['Largest file', `${S.maxFileMb} MB`],
          ]],
          ['doc', 'RP invoices and numbers', [
            ['GST on RP invoices', Object.entries(S.rpGst ?? {}).map(([k, n]) => `${k} ${pct(n ?? 0)}`).join(', ') || 'None'],
            ['Invoice, credit note and bill number prefixes', `${S.invPrefix || 'None'} · ${S.cnPrefix || 'None'} · ${S.billPrefix || 'None'}`],
          ]],
        ] as [IconName, string, [string, ReactNode][]][]
      ).map(([icon, title, rows]) => (
        <section key={title} className="card cset-scard" aria-label={title}>
          <h2 className="cset-scard__title">
            <span className="cset-scard__icon" aria-hidden="true">
              <Icon name={icon} size={18} />
            </span>
            {title}
          </h2>
          <dl className="cset-scard__dl">
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );

  const notice = ntRps ? s.notices.find((n) => n.id === ntRps) ?? null : null;
  const lead = tab === 'notices' && noticeRpsOnly ? 'Finance sets up each notice; you pick the RPs and master partners who get it. Saving them issues it.' : TABS.find((t) => t.key === tab)?.lead;
  const logArea: Record<SetupTab, [string, string]> = { rps: ['cset-rp-logs', 'rps'], agreements: ['cset-ag-logs', 'agreements'], notices: ['cset-nt-logs', 'notices'], mps: ['cset-mp-logs', 'mps'], terms: ['cset-tm-logs', 'terms'], groups: ['cset-gr-logs', 'groups'], settings: ['cset-st-logs', 'settings'] };
  return (
    <div className="ipage csetup">
      <PageHead title="Setup" lead="What universities pay GSP, what GSP pays RPs and master partners, and the rules every commission line follows.">
        {act && (
          <Button iconLeft={<Icon name={act[2]} size={18} />} onClick={act[1]}>
            {act[0]}
          </Button>
        )}
      </PageHead>
      {/* Jovial, 18 Nov: RP Ops sets up RP records and agreements (a part of what Finance edits) */}
      <RecordTabs id="csetup" label="Setup" tab={tab} setTab={pick} tabs={TABS.filter((t) => !only || only.includes(t.key)).map((t) => ({ key: t.key, label: t.label, n: counts[t.key] }))} />
      <TabPanel id="csetup" tab={tab}>
        <div className="cset__main">
          <p className="cset-head__lead">{lead}</p>
          {{ rps: rpsTab, agreements: agTab, notices: ntTab, terms: tmTab, groups: grTab, mps: mpTab, settings: stTab }[tab]}
          <LogsFold id={logArea[tab][0]} logs={logs(logArea[tab][1])} />
        </div>
      </TabPanel>

      <RecordForm
        open={!!recForm}
        rp={recForm?.rp ?? null}
        preset={recForm?.preset}
        me={me}
        onClose={() => setRecForm(null)}
        onAgreements={() => {
          setRecForm(null);
          pick('agreements');
        }}
        onSaved={(rp) => {
          setRecForm(null);
          setTile('');
          say(`${rpName(rp)}: commission record saved.`);
        }}
      />
      <AgreementForm
        open={!!agForm}
        edit={agForm?.id ? s.agreements.find((a) => a.id === agForm.id) ?? null : null}
        seed={agForm?.seed}
        onVersions={() => agForm?.id && (setAgForm(null), setVer({ kind: 'ag', id: agForm.id }))}
        me={me}
        onClose={() => setAgForm(null)}
        onSaved={(name) => {
          setAgForm(null);
          say(`${name} saved.`);
        }}
      />
      <NoticeForm
        open={!!ntForm}
        edit={ntForm?.id ? s.notices.find((n) => n.id === ntForm.id) ?? null : null}
        me={me}
        onClose={() => setNtForm(null)}
        onSaved={(name) => {
          const isNew = !ntForm?.id;
          setNtForm(null);
          say(isNew ? `${name} saved. RP Ops issues it to the RPs next.` : `${name} saved.`);
        }}
      />
      <TermsForm
        extra={extra}
        open={!!tmForm}
        uni={tmForm?.uni ?? null}
        preset={tmForm?.preset}
        seed={tmForm?.seed}
        onVersions={() => tmForm?.uni && (setTmForm(null), setVer({ kind: 'terms', id: tmForm.uni }))}
        me={me}
        onClose={() => setTmForm(null)}
        onSaved={(uni) => {
          setTmForm(null);
          setTile('');
          say(`${uniName(uni)}: terms saved.`);
        }}
      />
      <GroupForm
        open={!!grForm}
        edit={grForm?.id ? s.groups.find((g) => g.id === grForm.id) ?? null : null}
        seed={grForm?.seed}
        onVersions={() => grForm?.id && (setGrForm(null), setVer({ kind: 'group', id: grForm.id }))}
        me={me}
        onClose={() => setGrForm(null)}
        onSaved={(name) => {
          setGrForm(null);
          say(`${name}: terms saved.`);
        }}
      />
      <SettingsForm
        open={stForm}
        me={me}
        onClose={() => setStForm(false)}
        onSaved={() => {
          setStForm(false);
          say('Commission settings saved.');
        }}
      />
      <MpTermsForm
        form={mpForm}
        onVersions={() => mpForm?.mp && (setMpForm(null), setVer({ kind: 'mp', id: mpForm.mp }))}
        me={me}
        onClose={() => setMpForm(null)}
        onSaved={(name) => {
          setMpForm(null);
          say(`${name}: master partner terms saved.`);
        }}
      />
      {versionsSheet}
      <NoticeRps notice={notice} me={me} onClose={() => setNtRps(null)} say={say} ask={ask} />
      <NoticeReach notice={ntReach ? s.notices.find((n) => n.id === ntReach) ?? null : null} onClose={() => setNtReach(null)} />
      {dialog}
    </div>
  );
}

/**
 * What GSP earns (Nesil's chips): each rate once, with the program levels on it, then "+ Tiers", "+ Exceptions" and the
 * other layers the terms have. A level's year-1 rate shows; rates by year of the course stay in the editor (and the tip).
 */
function Rates({ t, cur }: { t: TermsBody; cur: string }) {
  const order = COMM_LEVELS as readonly string[];
  const levels = (Object.keys({ ...t.rates, ...t.fixed }) as (keyof TermsBody['rates'])[]).filter((l) => t.rates[l] !== undefined || t.fixed[l] !== undefined).sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
  const groups = new Map<string, string[]>();
  levels.forEach((l) => {
    const v = t.fixed[l] !== undefined ? money(t.fixed[l]!, cur) : pct(t.rates[l]!);
    groups.set(v, [...(groups.get(v) ?? []), l]);
  });
  if (!groups.size) return <Muted>No rates yet</Muted>;
  const layers = [
    levels.some((l) => byYear(t, l)) && 'Rates by year',
    t.bands.length && 'Tiers',
    t.rateRows.length && 'Exceptions',
    // Jovial, 16 Dec: one Extra commission
    (t.promos.length || t.addl.length || t.bonus.length) && 'Extra commission',
  ].filter(Boolean) as string[];
  return (
    <span className="cset-rates">
      {[...groups].map(([v, ls]) => (
        <span key={v} className="cset-rate">
          <b className="num">{v}</b>
          <span>{groups.size === 1 ? `${ls.length} ${ls.length === 1 ? 'level' : 'levels'}` : ls.join(', ')}</span>
        </span>
      ))}
      {layers.length > 0 && (
        <span className="cset-layers">
          {layers.map((l) => (
            <span key={l}>{l}</span>
          ))}
        </span>
      )}
    </span>
  );
}

/** A notice's RP list (its three dots' RPs): Add RPs, by choosing or pasting IDs, and Remove on each (asked first). */
function NoticeRps({ notice, me, onClose, say, ask }: { notice: Notice | null; me: string; onClose: () => void; say: (m: string) => void; ask: (title: string, confirm: string, text: ReactNode, run: () => void) => void }) {
  const rps = ctxRps();
  const comm = useComm();
  const [adding, setAdding] = useState<string[]>([]);
  // Jovial, 15 Dec 09:32: RP Ops also picks master partners, and narrows the RPs by sales region
  const [addingMps, setAddingMps] = useState<string[]>([]);
  const [regionPick, setRegionPick] = useState<string[]>([]);
  useEffect(() => (setAdding([]), setAddingMps([]), setRegionPick([])), [notice?.id]);
  const mps = ctxMps();
  const inRegions = regionPick.length ? rps.filter((r) => regionPick.includes(r.region) && comm.records.some((x) => x.rp === r.id) && rpCanUse(r.id) && !notice?.rps.includes(r.id) && !adding.includes(r.id)) : [];
  // Jovial, 2 Dec: an RP whose master partner takes all its commission can't be on a notice
  const blocked = rpsBlockedByMp(comm, ctxOf(), adding);
  // B9 (QA, 2 Dec): who may use it, by the engine's own rule: the RPs it lists, and every RP in its sales regions
  const who = notice ? noticeRpsOf(notice, rps, comm.settings.regionGroups) : [];
  const viaRegion = who.filter((x) => x.via === 'region').length;
  const listedN = who.length - viaRegion;
  // QA r3b (N8): listed RPs whose status can't earn aren't counted or listed; a line names them
  const idle = notice ? noticeRpsListedIdle(notice, rps) : [];
  const regions = notice?.regions ?? [];
  return (
    <Sheet
      open={!!notice}
      onClose={onClose}
      center
      className="iform"
      title={notice ? `${notice.name}: RPs` : ''}
      sub={notice ? `${who.length} ${who.length === 1 ? 'RP' : 'RPs'} may use it${viaRegion ? `: ${listedN} listed, ${viaRegion} in ${regions.join(' and ')}` : ''}.` : undefined}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button
              disabled={(!adding.filter((r) => !notice?.rps.includes(r)).length && !addingMps.filter((m) => !(notice?.mps ?? []).includes(m)).length) || blocked.length > 0}
              onClick={() => {
                if (!notice) return;
                const fresh = adding.filter((r) => !notice.rps.includes(r));
                const freshMps = addingMps.filter((m) => !(notice.mps ?? []).includes(m));
                if (fresh.length) addNoticeRps(notice.id, fresh, me);
                if (freshMps.length) addNoticeMps(notice.id, freshMps, me);
                setAdding([]);
                setAddingMps([]);
                // R423: the first RPs (or master partners) issue it
                const what = [fresh.length ? `${fresh.length} ${fresh.length === 1 ? 'RP' : 'RPs'}` : '', freshMps.length ? `${freshMps.length} ${freshMps.length === 1 ? 'master partner' : 'master partners'}` : ''].filter(Boolean).join(' and ');
                say(`${what} added to ${notice.name}${notice.issued ? '' : ': it’s issued to them now'}.`);
              }}
            >
              {notice?.issued ? 'Add' : 'Add and issue'}
            </Button>
          </div>
        </div>
      }
    >
      {notice && (
        <>
          {notice.doc && (
            <p className="cline ntrps__doc">
              <DocLine file={notice.doc} label={notice.name} />
            </p>
          )}
          {who.length ? (
            <ul className="ilist">
              {who.map(({ id, rp: r, via }) => {
                return (
                  <li key={id} className="ilist__item">
                    <Icon name="partner" size={18} />
                    <span className="ilist__t">
                      {r?.name ?? id}
                      <span className="ilist__sub num">
                        {r?.code}
                        {via === 'region' && r ? <span className="ntrps__via"> · via its sales region, {r.region}</span> : null}
                      </span>
                    </span>
                    {via === 'region' ? null : (
                    <button
                      type="button"
                      className="btn btn--link idanger"
                      onClick={() =>
                        ask(`Remove ${r?.name ?? id} from ${notice.name}?`, 'Remove', <p>Its enrolments stop getting the notice’s benefit.</p>, () => {
                          removeNoticeRp(notice.id, id, me);
                          say(`${r?.name ?? id} removed from ${notice.name}.`);
                        })
                      }
                    >
                      Remove<span className="vh"> {r?.name}</span>
                    </button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="iempty">No RPs on this notice yet: list some, or give it a sales region.</p>
          )}
          {idle.length > 0 && (
            <p className="ntrps__note">
              Also listed, but can’t use it until they can earn: {idle.map((r) => `${r.name} (${r.status})`).join(', ')}.
            </p>
          )}
          {viaRegion > 0 && <p className="ntrps__note">RPs in its sales regions, now and any that join, come with the region: edit the notice’s sales regions to change them.</p>}
          {(notice.mps ?? []).length > 0 && (
            <>
              <p className="cform__sec">Master partners</p>
              <ul className="ilist">
                {(notice.mps ?? []).map((m) => (
                  <li key={m} className="ilist__item">
                    <Icon name="partner" size={18} />
                    <span className="ilist__t">
                      {mpName(m)}
                      <span className="ilist__sub">Its own lines, on its RPs’ students</span>
                    </span>
                    <button
                      type="button"
                      className="btn btn--link idanger"
                      onClick={() =>
                        ask(`Remove ${mpName(m)} from ${notice.name}?`, 'Remove', <p>Its own lines stop getting the notice’s benefit.</p>, () => {
                          removeNoticeMp(notice.id, m, me);
                          say(`${mpName(m)} removed from ${notice.name}.`);
                        })
                      }
                    >
                      Remove<span className="vh"> {mpName(m)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="cform__sec">Add RPs</p>
          <div className="ntrps__filter">
            <MultiPick id="cnt-add-regions" label="Sales regions" value={regionPick} options={[...SALES_REGIONS]} onChange={setRegionPick} empty="All sales regions" search />
            {inRegions.length > 0 && (
              <Button variant="secondary" size="sm" onClick={() => setAdding([...adding, ...inRegions.map((r) => r.id)])}>
                {`Add all ${inRegions.length} ${inRegions.length === 1 ? 'RP' : 'RPs'} in ${regionPick.length === 1 ? regionPick[0] : 'these regions'}`}
              </Button>
            )}
          </div>
          <RpPicker id="cnt-add" value={adding} onChange={setAdding} regions={regionPick} />
          <p className="cform__sec">Add master partners</p>
          <MultiPick id="cnt-add-mps" label="Master partners" value={addingMps.map(mpName)} options={mps.filter((m) => !(notice.mps ?? []).includes(m.id)).map((m) => m.name)} onChange={(x) => setAddingMps(x.map((n) => mps.find((m) => m.name === n)?.id ?? n))} empty="None" search />
          {blocked.length > 0 && <ErrorText>{`${blocked.map((b) => `${rpName(b.rp)} is paid through ${mpName(b.mp)}`).join('; ')}: issue the notice to the master partner instead.`}</ErrorText>}
        </>
      )}
    </Sheet>
  );
}

/** Jovial, 16 Dec: the RPs a notice reaches, by the engine's own rule (listed, in its sales regions), and its master partners' RPs. Read only. */
function NoticeReach({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  const comm = useComm();
  const who = notice ? noticeRpsOf(notice, ctxRps(), comm.settings.regionGroups) : [];
  const mps = (notice?.mps ?? []).map((m) => ({ id: m, rps: rpsOfMp(m) }));
  const viaMp = mps.reduce((t, m) => t + m.rps.length, 0);
  return (
    <Sheet
      open={!!notice}
      onClose={onClose}
      center
      className="iform"
      title={notice ? `Who gets ${notice.name}` : ''}
      sub={notice ? `${who.length} ${who.length === 1 ? 'RP' : 'RPs'}${mps.length ? `, plus ${viaMp} ${viaMp === 1 ? 'RP' : 'RPs'} of ${mps.length === 1 ? mpName(mps[0].id) : `${mps.length} master partners`}` : ''}.` : undefined}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      }
    >
      {notice && (
        <>
          {who.length ? (
            <ul className="ilist">
              {who.map(({ id, rp: r, via }) => (
                <li key={id} className="ilist__item">
                  <Icon name="partner" size={18} />
                  <span className="ilist__t">
                    {r?.name ?? id}
                    <span className="ilist__sub num">
                      {r?.code}
                      {via === 'region' && r ? <span className="ntrps__via"> · via its sales region, {r.region}</span> : <span className="ntrps__via"> · listed</span>}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="iempty">{mps.length ? 'No RPs listed or in a sales region.' : 'No RPs yet: list some, or give it a sales region.'}</p>
          )}
          {mps.map((m) => (
            <Fragment key={m.id}>
              <p className="cform__sec">{`Through ${mpName(m.id)}`}</p>
              {m.rps.length ? (
                <ul className="ilist">
                  {m.rps.map((r) => (
                    <li key={r.id} className="ilist__item">
                      <Icon name="partner" size={18} />
                      <span className="ilist__t">
                        {r.name}
                        <span className="ilist__sub num">{r.code}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="iempty">No RPs linked yet.</p>
              )}
            </Fragment>
          ))}
        </>
      )}
    </Sheet>
  );
}

/** An agreement's or IP terms' body, without the record's keys and stamps. */
const agTermsOf = (a: { id: string; name: string; status: unknown; created: unknown; updated: unknown; earlier: unknown } & AgreementTerms): AgreementTerms => {
  const { id: _i, name: _n, status: _s, created: _c, updated: _u, earlier: _e, ...body } = a;
  return body;
};
const groupTermsOf = (g: GroupTerms): GroupTerms => ({ members: g.members, bands: g.bands, countedPer: g.countedPer, yearStart: g.yearStart, tierRetro: g.tierRetro, tierPerCountry: g.tierPerCountry, tierCountryBy: g.tierCountryBy, tierLevels: g.tierLevels, bandBonuses: g.bandBonuses, bonus: g.bonus, notes: g.notes });
