import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { QUEUE_REFS } from '../work/data';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { MoreMenu } from '../../components/MoreMenu';
import { downloadDoc } from '../../components/DocView';
import { Sheet } from '../../components/Sheet';
import { CURRENCY } from '../../data/courses';
import { Filter, NoMatch, PageHead, Pager, Pill, RecordTabs, TabPanel, passes, useAsk, usePaged } from '../../institution/records/parts';
import { todayIso } from '../../institution/data/records';
import { DocLine, LogsFold, type SetupTab } from './parts';
import { AgreementForm, GroupForm, NoticeForm, RecordForm, RpPicker, SettingsForm, TermsForm } from './forms';
import { appliesText, whoText } from './tabs';
import { UpcomingNote, VersionsSheet } from './Versions';
import { agreementWords, changesText, chargeText, groupWords, mpWords, termsVersions, termsWords, versionNow, versionsOf, versionsUpcoming, type Version } from './words';
import { MpTermsForm, MpTermsTab, type MpForm } from './MpTerms';
import { rpCanUse } from './store';
import { tabInHash, useTabLink } from '../../proto/pageLink';
import { nextInvoiceNumber, noticeHasRp, noticeRpsListedIdle, noticeRpsOf, noticeStatus, rpsWithoutRecord, unisWithoutTerms } from './engine';
import { ctxOf, mpName } from './store';
import { rpsBlockedByMp } from './mp';
import { ErrorText } from '../../institution/records/parts';
import { acceptedRps, addNoticeRps, ctxRps, ctxUnis, deleteGroup, endNotice, enrolmentsOf, ipName, removeNoticeRp, retireAgreement, rpName, uniName, useComm } from './store';
import { benefitText, bonusText, dayText, pct, ratesShort, ratesText, shareText, bandsText, type AgreementTerms, type GroupTerms, type MpTermsBody, type Notice, type TermsBody } from './model';
import { Facts } from '../../institution/records/parts';
import type { Application } from '../../data/applications';
import type { Student } from '../../data/students';

const TABS: { key: SetupTab; label: string }[] = [
  { key: 'rps', label: 'RP records' },
  { key: 'agreements', label: 'Agreements' },
  { key: 'notices', label: 'Notices' },
  { key: 'terms', label: 'University terms' },
  { key: 'groups', label: 'Institution partners' },
  // Jovial, 2 Dec
  { key: 'mps', label: 'Master partner terms' },
  { key: 'settings', label: 'Settings' },
];
export type SetupStart = { tab: SetupTab; open?: string; key: number };

/** A tab's search box. */
function Search({ id, value, onChange, placeholder }: { id: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="ssearch">
      <Icon name="search" size={18} />
      <span className="vh">Search</span>
      <input id={id} type="search" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
function Card({ count, tools, action, children }: { count: ReactNode; tools: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="card stable">
      <div className="stools">
        {/* UI review, 8 Dec (C17): the tab's own action on its toolbar, right of the search */}
        <div className="stools__row">
          {tools}
          {action && <span className="cset__act">{action}</span>}
        </div>
        <p className="stools__count" role="status">
          {count}
        </p>
      </div>
      {children}
    </section>
  );
}
/** A document as a small icon link that downloads it (UI review, 8 Dec: C21). */
function FileLink({ name }: { name: string }) {
  return (
    <button type="button" className="cset__file" title={name} aria-label={`Download ${name}`} onClick={() => downloadDoc({ name, file: name })}>
      <Icon name="file" size={14} />
      <span>File</span>
    </button>
  );
}
const has = (q: string, ...xs: (string | undefined)[]) => !q.trim() || xs.some((x) => (x ?? '').toLowerCase().includes(q.trim().toLowerCase()));

/**
 * Finance › Setup (Jovial, 9 Nov: the PRD's Commissions tab): one page with four tabs, **RP records**, **Agreements**,
 * **Notices** and **University terms**, each with a search box, a table, an Add button and **Logs ({n})** at its foot.
 * Commissions keeps every record the commission engine reads here. `start` opens a tab (and a record's form) from a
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
  // Jovial, 10 Dec: University terms filters by destination (the university's country)
  const [dest, setDest] = useState<string[]>([]);
  const [recForm, setRecForm] = useState<{ rp: string | null; preset?: string } | null>(null);
  const [agForm, setAgForm] = useState<{ id: string | null; seed?: { body: AgreementTerms; n: number } } | null>(null);
  const [ntForm, setNtForm] = useState<{ id: string | null } | null>(null);
  const [ntRps, setNtRps] = useState<string | null>(null);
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
  };
  pickRef.current = pick;
  const today = todayIso();
  const logs = (area: string) => s.logs.filter((l) => l.area === area);
  const counts: Record<SetupTab, number | undefined> = { rps: s.records.length, agreements: s.agreements.length, notices: s.notices.length, terms: s.terms.length, groups: s.groups.length, mps: (s.mpTerms ?? []).length, settings: undefined };
  const add: Record<SetupTab, [string, () => void, 'plus' | 'edit']> = {
    rps: ['Add RP record', () => setRecForm({ rp: null }), 'plus'],
    agreements: ['Add agreement', () => setAgForm({ id: null }), 'plus'],
    notices: ['Add notice', () => setNtForm({ id: null }), 'plus'],
    terms: ['Add university terms', () => setTmForm({ uni: null }), 'plus'],
    groups: ['Add IP terms', () => setGrForm({ id: null }), 'plus'],
    mps: ['Add MP terms', () => setMpForm({ mp: null }), 'plus'],
    settings: ['Edit settings', () => setStForm(true), 'edit'],
  };
  const addBtn = (k: SetupTab) => (
    <Button size="sm" iconLeft={<Icon name={add[k][2]} size={16} />} onClick={add[k][1]}>
      {add[k][0]}
    </Button>
  );
  /** UI review, 8 Dec (C18): what's missing as a banner with what to do about it, not a big number. */
  const missing = (n: number, words: string) =>
    n > 0 && (
      <div className="cset__banner" role="status">
        <Icon name="info" size={18} />
        <span className="cset__bt">
          <span className="iw-strong">{n}</span> {words}
        </span>
        <Button size="sm" variant="secondary" aria-pressed={!!tile} onClick={() => setTile(tile ? '' : 'missing')}>
          {tile ? 'Show all' : 'Show them'}
        </Button>
      </div>
    );

  /* RP records */
  const rpRows = useMemo(() => {
    const rps = ctxRps();
    return s.records.map((r) => ({ r, rp: rps.find((x) => x.id === r.rp)!, ag: s.agreements.find((a) => a.id === r.agreement), notices: ((rp) => (rp ? s.notices.filter((n) => noticeHasRp(n, rp, s.settings.regionGroups)).length : 0))(rps.find((x) => x.id === r.rp)) })).filter((x) => x.rp);
  }, [s]);
  const withoutRecord = rpsWithoutRecord(s, acceptedRps());

  /* University terms: every university, its terms or Missing */
  const unis = ctxUnis();
  const withoutTerms = unisWithoutTerms(s, unis);

  const rpsTab = (
    <>
      <p className="cline">One record per RP: the agreement it was issued and the notices it may use.</p>
      {missing(withoutRecord.length, `${withoutRecord.length === 1 ? 'RP has' : 'RPs have'} an accepted agreement and no record yet.`)}
      <Card
        count={tile ? `${withoutRecord.length} without a record` : `${rpRows.length} records`}
        tools={<Search id="cset-rp-q" value={q} onChange={setQ} placeholder="RP name or RP ID" />} action={addBtn('rps')}
      >
        {tile ? (
          withoutRecord.filter((r) => has(q, r.name, r.code)).length ? (
            <div className="stab-wrap">
              <table className="itab">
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
                  {withoutRecord
                    .filter((r) => has(q, r.name, r.code))
                    .map((r) => (
                      <tr key={r.id}>
                        <td>
                          <span className="iw-strong">{r.name}</span>
                          <span className="iw-sub num">{r.code}</span>
                        </td>
                        <td>{r.region}</td>
                        <td className="num">{dayText(ctxRps().find((x) => x.id === r.id)!.agreements.find((a) => a.status === 'accepted')?.effective ?? today)}</td>
                        <td className="iw-acts">
                          <button type="button" className="btn btn--link" onClick={() => setRecForm({ rp: null, preset: r.id })}>
                            Add RP record<span className="vh"> for {r.name}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : (
            <NoMatch what="RPs" onClear={() => setQ('')} />
          )
        ) : rpRows.filter((x) => has(q, x.rp.name, x.rp.code)).length ? (
          <div className="stab-wrap">
            <table className="itab">
              <thead>
                <tr>
                  <th scope="col">RP</th>
                  <th scope="col">Sales region</th>
                  <th scope="col">Agreement</th>
                  <th scope="col">Notices</th>
                  <th scope="col">From</th>
                  <th scope="col">To</th>
                  <th scope="col">
                    <span className="vh">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rpRows
                  .filter((x) => has(q, x.rp.name, x.rp.code))
                  .map(({ r, rp, ag, notices }) => (
                    <tr key={r.rp}>
                      <td>
                        <span className="iw-strong">{rp.name}</span>
                        <span className="iw-sub num">{rp.code}</span>
                      </td>
                      <td>{rp.region}</td>
                      <td>
                        {ag?.name}
                        {ag?.status === 'Retired' && <span className="iw-sub">Retired</span>}
                      </td>
                      <td className="num">{notices}</td>
                      <td className="num iw-nowrap">{dayText(r.from)}</td>
                      <td className="num iw-nowrap">{r.to ? dayText(r.to) : <span className="cmuted">—</span>}</td>
                      <td className="iw-acts">
                        <MoreMenu
                          id={`cset-rp-${r.rp}`}
                          label={`More for ${rp.name}`}
                          items={[
                            { id: 'edit', label: 'Edit', icon: 'edit', onPick: () => setRecForm({ rp: r.rp }) },
                            ...(openRp ? [{ id: 'open', label: 'Open RP', icon: 'external' as const, onPick: () => openRp(r.rp) }] : []),
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ) : (
          <NoMatch what="RP records" onClear={() => setQ('')} />
        )}
      </Card>
      <LogsFold id="cset-rp-logs" logs={logs('rps')} />
    </>
  );

  const agRows = s.agreements.filter((a) => has(q, a.name));
  const agTab = (
    <>
      <p className="cline">The agreement variants GSP issues to RPs. Each RP record uses one.</p>
      <Card count={`${agRows.length} agreements`} tools={<Search id="cset-ag-q" value={q} onChange={setQ} placeholder="Agreement" />} action={addBtn('agreements')}>
        {agRows.length ? (
          <div className="stab-wrap">
            <table className="itab">
              <thead>
                <tr>
                  <th scope="col">Agreement</th>
                  <th scope="col">Share</th>
                  {/* UI review, 8 Dec (C22): what the columns are */}
                  <th scope="col">Tiers counted per</th>
                  <th scope="col">Retrospective</th>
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
                  return (
                  <tr key={a.id}>
                    <td>
                      <button type="button" className="btn btn--link iw-strong cset__open" onClick={() => setAgForm({ id: a.id })}>
                        {a.name}
                      </button>
                      {a.doc && <FileLink name={a.doc.name} />}
                    </td>
                    <td>
                      {shareText(a)}
                      {up.map((x) => (
                        <UpcomingNote key={x.n} v={x} detail={shareText(x.body)} />
                      ))}
                    </td>
                    <td>{a.shareType === 'Flat' ? <span className="cmuted">No tiers</span> : a.countedPer}</td>
                    <td>{a.retro ? (a.retroTop ? 'Yes, at the top band' : 'Yes') : 'No'}</td>
                    <td className="num">{s.records.filter((r) => r.agreement === a.id).length}</td>
                    <td>
                      <Pill tone={a.status === 'Active' ? 'ok' : 'grey'}>{a.status}</Pill>
                    </td>
                    <td className="iw-acts">
                      <MoreMenu
                        id={`cset-ag-${a.id}`}
                        label={`More for ${a.name}`}
                        items={[
                          { id: 'edit', label: 'Edit', icon: 'edit', onPick: () => setAgForm({ id: a.id }) },
                          ...(a.earlier.length ? [{ id: 'versions', label: `Versions (${a.earlier.length + 1})`, icon: 'clock' as const, onPick: () => setVer({ kind: 'ag', id: a.id }) }] : []),
                          ...(a.status === 'Active'
                            ? [
                                {
                                  id: 'retire',
                                  label: 'Retire',
                                  icon: 'archive' as const,
                                  danger: true,
                                  onPick: () =>
                                    ask(`Retire ${a.name}?`, 'Retire', <p>RPs on it keep it. New RP records can’t pick it.</p>, () => {
                                      retireAgreement(a.id, me);
                                      say(`${a.name} retired.`);
                                    }),
                                },
                              ]
                            : []),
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
          <NoMatch what="agreements" onClear={() => setQ('')} />
        )}
      </Card>
      <LogsFold id="cset-ag-logs" logs={logs('agreements')} />
    </>
  );

  const ntRows = s.notices.filter((n) => has(q, n.name, n.doc.name));
  const ntTab = (
    <>
      <p className="cline">{noticeRpsOnly ? 'Finance sets up each notice; you pick the RPs and master partners who get it. Saving them issues it.' : 'Offers for a time, to the RPs listed on each and every RP in its sales regions.'}</p>
      <Card count={`${ntRows.length} notices`} tools={<Search id="cset-nt-q" value={q} onChange={setQ} placeholder="Notice or its file" />} action={noticeRpsOnly ? undefined : addBtn('notices')}>
        {ntRows.length ? (
          <div className="stab-wrap">
            <table className="itab cstack">
              <thead>
                <tr>
                  <th scope="col">Notice</th>
                  <th scope="col">Applications created</th>
                  <th scope="col">Applies to</th>
                  <th scope="col">Benefit</th>
                  <th scope="col">RPs</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="vh">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ntRows.map((n) => {
                  const st = noticeStatus(n, today);
                  return (
                    <tr key={n.id}>
                      <td>
                        <button type="button" className="btn btn--link iw-strong cset__open" onClick={() => (noticeRpsOnly ? setNtRps(n.id) : setNtForm({ id: n.id }))}>
                          {n.name}
                        </button>
                        {/* UI review, 8 Dec (C21): the file as an icon link, not its name across three lines */}
                        <FileLink name={n.doc.name} />
                      </td>
                      <td className="num iw-nowrap cstack__half" data-k="Applications created">
                        {dayText(n.starts)} to {dayText(n.ends)}
                      </td>
                      <td data-k="Applies to">{appliesText(n)}</td>
                      <td data-k="Benefit">{benefitText(n, uniName)}</td>
                      <td data-k="RPs">{whoText(n, rpName, mpName, rpCanUse)}</td>
                      <td className="cstack__half" data-k="Status">
                        {/* Jovial, 4 Dec: who issued it shows here; UI review, 8 Dec (C21): in the pill's tip */}
                        <span title={n.issued ? `Issued by ${n.issued.by} on ${dayText(new Date(n.issued.at).toISOString())}` : 'Saving its RPs issues it'}>
                          <Pill tone={!n.issued ? 'you' : st === 'Active' ? 'ok' : st === 'Upcoming' ? 'uni' : 'grey'}>{st}</Pill>
                        </span>
                      </td>
                      <td className="iw-acts">
                        <MoreMenu
                          id={`cset-nt-${n.id}`}
                          label={`More for ${n.name}`}
                          items={[
                            ...(noticeRpsOnly ? [] : [{ id: 'edit', label: 'Edit', icon: 'edit' as const, onPick: () => setNtForm({ id: n.id }) }]),
                            { id: 'rps', label: noticeRpsOnly ? 'Pick RPs' : 'RPs', icon: 'partner', onPick: () => setNtRps(n.id) },
                            // R423 (Jovial, 4 Dec): no Issue: saving the RPs issues the notice
                            ...(st !== 'Ended' && !noticeRpsOnly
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
          <NoMatch what="notices" onClear={() => setQ('')} />
        )}
      </Card>
      <LogsFold id="cset-nt-logs" logs={logs('notices')} />
    </>
  );

  const dests = [...new Set(unis.map((u) => u.country as string))].sort();
  const tmRows = (tile ? withoutTerms : unis).filter((u) => has(q, u.name, ipName(u.ip)) && passes(dest, u.country));
  // Jovial, 10 Dec: 10 universities a page
  const tmPg = usePaged(tmRows, [q, tile, dest.join('|')], 10);
  const tmTab = (
    <>
      <p className="cline">What each university pays GSP. Entered before the university goes live.</p>
      {missing(withoutTerms.length, `${withoutTerms.length === 1 ? 'university has' : 'universities have'} no terms yet, and can’t go live until they’re entered.`)}
      <Card count={tile ? `${tmRows.length} ${tmRows.length === 1 ? 'university' : 'universities'} without terms` : `${tmRows.length} ${tmRows.length === 1 ? 'university' : 'universities'}, ${tmRows.filter((u) => s.terms.some((t) => t.uni === u.id)).length} with terms`} tools={<><Search id="cset-tm-q" value={q} onChange={setQ} placeholder="University or partner" /><Filter id="cset-tm-dest" label="Destination" all="All destinations" value={dest} options={dests} onChange={setDest} /></>} action={addBtn('terms')}>
        {tmRows.length ? (
          <>
          <div className="stab-wrap">
            <table className="itab">
              <thead>
                <tr>
                  <th scope="col">University</th>
                  <th scope="col">Currency</th>
                  <th scope="col">Rates</th>
                  <th scope="col">Trigger</th>
                  <th scope="col">Frequency</th>
                  <th scope="col">Pay within</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="vh">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {tmPg.rows.map((u) => {
                  const rec = s.terms.find((x) => x.uni === u.id);
                  // QA r3 (B3): the version in force today; one still to start is shown under it, with its day
                  const vs = rec ? termsVersions(rec) : [];
                  const cv = versionNow(vs, today) ?? vs[0];
                  const t = cv?.body;
                  const up = versionsUpcoming(vs, today).filter((x) => x !== cv);
                  const cur = t?.currency || CURRENCY[u.country];
                  const ip = ipName(u.ip);
                  return (
                    // UI review, 8 Dec (C20): the row opens the university's terms (or adds them); ⋯ has the rest
                    <tr key={u.id} className="cset__row" onClick={(e) => { if (!(e.target as HTMLElement).closest('button, a')) (rec ? setTmForm({ uni: u.id }) : setTmForm({ uni: null, preset: u.id })); }}>
                      <td>
                        <button type="button" className="btn btn--link iw-strong cset__open" onClick={() => (rec ? setTmForm({ uni: u.id }) : setTmForm({ uni: null, preset: u.id }))}>
                          {u.name}
                        </button>
                        {/* UI review, 8 Dec (C19): the partner only when it's another organisation */}
                        {ip && ip !== u.name && <span className="iw-sub">{ip}</span>}
                      </td>
                      <td>{cur}</td>
                      <td title={t ? ratesText(t, cur) : undefined}>{t ? ratesShort(t, cur) : <span className="cmuted">—</span>}</td>
                      <td>{t?.trigger ?? <span className="cmuted">—</span>}</td>
                      <td>{t ? `${t.payUnit}, ${chargeText(t.charge, cur).replace(/^The /, '').toLowerCase()}` : '—'}</td>
                      <td className="num iw-nowrap">{t ? `${t.payDays} days` : '—'}</td>
                      <td>
                        {t ? <Pill tone="ok">Entered</Pill> : <Pill tone="you">Missing</Pill>}
                        {cv && vs.length > 1 && <span className="iw-sub">{versionLine(cv, vs.length)}</span>}
                        {up.map((x) => (
                          <UpcomingNote key={x.n} v={x} text={changesText(x.n, cv.body, x.body, cur)} />
                        ))}
                      </td>
                      <td className="iw-acts">
                        <MoreMenu
                          id={`cset-tm-${u.id}`}
                          label={`More for ${u.name}`}
                          items={[
                            rec ? { id: 'edit', label: 'Edit', icon: 'edit', onPick: () => setTmForm({ uni: u.id }) } : { id: 'add', label: 'Add university terms', icon: 'plus', onPick: () => setTmForm({ uni: null, preset: u.id }) },
                            ...(rec?.earlier.length ? [{ id: 'versions', label: `Versions (${rec.earlier.length + 1})`, icon: 'clock' as const, onPick: () => setVer({ kind: 'terms', id: u.id }) }] : []),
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
          <NoMatch what="universities" onClear={() => (setQ(''), setTile(''), setDest([]))} />
        )}
      </Card>
      <LogsFold id="cset-tm-logs" logs={logs('terms')} />
    </>
  );

  const grRows = s.groups.filter((g) => has(q, g.name, ...g.members.map(uniName)));
  const grTab = (
    <>
      <p className="cline">Institution partners whose universities count together for a tier and GSP’s bonuses: all of a partner’s universities, or some. Their students earn the IP’s lines on top of each university’s own terms.</p>
      <Card count={`${grRows.length} ${grRows.length === 1 ? "institution partner" : "institution partners"}`} tools={<Search id="cset-gr-q" value={q} onChange={setQ} placeholder="Institution partner or university" />} action={addBtn('groups')}>
        {grRows.length ? (
          <div className="stab-wrap">
            <table className="itab">
              <thead>
                <tr>
                  <th scope="col">Institution partner</th>
                  <th scope="col">Universities that count</th>
                  <th scope="col">Tier</th>
                  <th scope="col">Counted per</th>
                  <th scope="col">Bonus schemes</th>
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
                  return (
                    <tr key={g.id}>
                      <td>
                        <span className="iw-strong">{g.name}</span>
                      </td>
                      <td>
                        {g.members.map(uniName).join(', ')}
                        {ctxUnis().filter((u) => u.ip === g.ip).length > g.members.length && <span className="iw-sub">{`${g.members.length} of ${ctxUnis().filter((u) => u.ip === g.ip).length}`}</span>}
                      </td>
                      <td>
                        {g.bands.length ? bandsText(g.bands, '%', cur) : <span className="cmuted">—</span>}
                        {up.map((x) => (
                          <UpcomingNote key={x.n} v={x} detail={x.body.bands.length ? bandsText(x.body.bands, '%', cur) : 'no tier'} />
                        ))}
                      </td>
                      <td>
                        {g.countedPer}
                        {g.tierPerCountry && <span className="iw-sub">Per student nationality</span>}
                      </td>
                      <td>{g.bonus.length ? g.bonus.map((b) => `${b.name}: ${bonusText(b, cur)}`).join('; ') : <span className="cmuted">—</span>}</td>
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
      <LogsFold id="cset-gr-logs" logs={logs('groups')} />
    </>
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
      const { members, bands, countedPer, yearStart, tierRetro, tierPerCountry, tierLevels, bandBonuses, bonus, notes } = gr;
      const vs = versionsOf<GroupTerms>({ members, bands, countedPer, yearStart, tierRetro, tierPerCountry, tierLevels, bandBonuses, bonus, notes }, gr.earlier);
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

  // Jovial, 2 Dec: how GSP pays each master partner for its RPs' students
  const mpTab = (
    <>
      <p className="cline">How GSP pays each master partner for its RPs’ students: all through the MP (its RPs get nothing from GSP), or the MP on top of each RP. A flat %, of what GSP earns; it changes from a day and never ends.</p>
      <Card count={`${(s.mpTerms ?? []).length} with terms`} tools={<Search id="cset-mp-q" value={q} onChange={setQ} placeholder="Master partner or RP" />} action={addBtn('mps')}>
        <MpTermsTab q={q} setForm={setMpForm} onClear={() => setQ("")} onVersions={(mp) => setVer({ kind: 'mp', id: mp })} />
      </Card>
      <LogsFold id="cset-mp-logs" logs={logs('mps')} />
    </>
  );

  const S = s.settings;
  const days = (d: number[]) => (d.length ? `${d.join(', ')} days` : 'None');
  const stTab = (
    <>
      <div className="cset__lead">
        <p className="cline">The rules every commission line follows, for every university and RP. Finance changes them with Edit settings; each change is logged below.</p>
        {addBtn('settings')}
      </div>
      {(
        [
          ['cset-st-dates', 'Dates and claims', 'How periods are counted, and what to use when a date is missing.', [
            ['Financial year starts', new Date(Date.UTC(2000, S.fyStart - 1, 1)).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' })],
            ['Census fallback', `${S.fallbackWeeks} weeks after the study period starts (an estimated date)`],
            ['Not enrolled after', `${S.lapseDays ?? 60} days after the course start (none entered: the end of the intake’s month): an estimate's lines become Not payable`],
            ['To review takes', `Ready to invoice lines, plus Expected lines due within ${S.reviewDueDays ?? 30} days`],
            ['RPs can claim for', `${S.rpClaimMonths} months after the study period ends`],
            ['Chase a recovery after', `${S.recoveryChaseDays ?? 90} days with nothing to set it against`],
          ]],
          ['cset-st-invoices', 'Invoices and tax', 'What goes on GSP’s invoices to universities, and the file size allowed for uploads.', [
            ['GST on invoices to universities', Object.entries(S.gst).map(([k, n]) => `${k} ${pct(n ?? 0)}`).join(', ') || 'None'],
            // UI review, 8 Dec (C23): an example, with the pattern in its tip
            ['GSP’s invoice number', <span title={`Pattern: ${S.invoiceFormat}`}>{s.terms[0] ? `Like ${nextInvoiceNumber(s, s.terms[0].uni, today)}` : S.invoiceFormat}</span>],
            ['Invoices to universities go from', S.invoiceFrom],
            ['Largest file', `${S.maxFileMb} MB`],
          ]],
          ['cset-st-reminders', 'Reminders and notifications', 'When Finance is reminded (days after a payment falls due), and who hears of a university’s message about commission. The RP gets no reminders about its invoice.', [
            ['Remind Finance to invoice a university', days(S.reminders.raise ?? [])],
            ['Remind Finance of a university payment', days(S.reminders.uniPayment)],
            ['Remind Finance to pay an RP', days(S.reminders.rpPayment)],
            ['A university’s chat message', S.chatAlert?.words.length ? `Notifies ${QUEUE_REFS.find((q) => q.id === S.chatAlert!.queue)?.name ?? 'no queue'} when it names ${S.chatAlert.words.map((w) => `“${w}”`).join(', ')}` : 'Notifies no one'],
          ]],
          ['cset-st-lists', 'Regions, RP invoices and numbers', 'Region groups the forms offer, GST on RP invoices and the invoice and bill number prefixes.', [
            ['Region groups', Object.entries(S.regionGroups).map(([k, c]) => `${k} (${c.join(', ')})`).join('; ') || 'None', 'wide'],
            ['GST on RP invoices', S.rpGst == null ? 'None' : `${S.rpGst}%`],
            ['Invoice, credit note and bill number prefixes', `${S.invPrefix || 'None'} · ${S.cnPrefix || 'None'} · ${S.billPrefix || 'None'}`],
          ]],
        ] as [string, string, string, ([string, ReactNode] | [string, ReactNode, 'wide'])[]][]
      ).map(([id, title, note, items]) => (
        <section key={id} className="card irsec cset__facts" aria-labelledby={id}>
          <div className="irsec__head">
            <div className="irsec__t">
              <h2 className="irsec__title" id={id}>
                {title}
              </h2>
              <p className="irsec__note">{note}</p>
            </div>
          </div>
          <Facts items={items} />
        </section>
      ))}
      <LogsFold id="cset-st-logs" logs={logs('settings')} />
    </>
  );

  const notice = ntRps ? s.notices.find((n) => n.id === ntRps) ?? null : null;
  return (
    <div className="ipage csetup">
      <PageHead title="Setup" lead="Every RP’s and every university’s commission terms, the agreements GSP issues, its notices, institution partners’ terms and the settings." />
      {/* Jovial, 18 Nov: RP Ops sets up RP records and agreements (a part of what Finance edits) */}
      <RecordTabs id="csetup" label="Setup" tab={tab} setTab={pick} tabs={TABS.filter((t) => !only || only.includes(t.key)).map((t) => ({ ...t, n: counts[t.key] }))} />
      <TabPanel id="csetup" tab={tab}>
        {{ rps: rpsTab, agreements: agTab, notices: ntTab, terms: tmTab, groups: grTab, mps: mpTab, settings: stTab }[tab]}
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
      {dialog}
    </div>
  );
}

/** A notice's RP list (its three dots' RPs): Add RPs, by choosing or pasting IDs, and Remove on each (asked first). */
function NoticeRps({ notice, me, onClose, say, ask }: { notice: Notice | null; me: string; onClose: () => void; say: (m: string) => void; ask: (title: string, confirm: string, text: ReactNode, run: () => void) => void }) {
  const [adding, setAdding] = useState<string[]>([]);
  useEffect(() => setAdding([]), [notice?.id]);
  const rps = ctxRps();
  const comm = useComm();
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
              disabled={!adding.filter((r) => !notice?.rps.includes(r)).length || blocked.length > 0}
              onClick={() => {
                if (!notice) return;
                const fresh = adding.filter((r) => !notice.rps.includes(r));
                addNoticeRps(notice.id, fresh, me);
                setAdding([]);
                // R423: the first RPs issue it
                say(`${fresh.length} ${fresh.length === 1 ? 'RP' : 'RPs'} added to ${notice.name}${notice.issued ? '' : ': it’s issued to them now'}.`);
              }}
            >
              {notice?.issued ? 'Add RPs' : 'Add RPs and issue'}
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
          <p className="cform__sec">Add RPs</p>
          <RpPicker id="cnt-add" value={adding} onChange={setAdding} />
          {blocked.length > 0 && <ErrorText>{`${blocked.map((b) => `${rpName(b.rp)} is paid through ${mpName(b.mp)}`).join('; ')}: issue the notice to the master partner instead.`}</ErrorText>}
        </>
      )}
    </Sheet>
  );
}

/** "Version 2 of 3, in force since 1 Jan 2026": a list row's version in force today (QA r3, B3). */
const versionLine = (v: Version<unknown>, total: number) => `Version ${v.n} of ${total}, ${v.from ? `in force since ${dayText(v.from)}` : 'in force from the start'}`;
/** An agreement's or IP terms' body, without the record's keys and stamps. */
const agTermsOf = (a: { id: string; name: string; status: unknown; created: unknown; updated: unknown; earlier: unknown } & AgreementTerms): AgreementTerms => {
  const { id: _i, name: _n, status: _s, created: _c, updated: _u, earlier: _e, ...body } = a;
  return body;
};
const groupTermsOf = (g: GroupTerms): GroupTerms => ({ members: g.members, bands: g.bands, countedPer: g.countedPer, yearStart: g.yearStart, tierRetro: g.tierRetro, tierPerCountry: g.tierPerCountry, tierLevels: g.tierLevels, bandBonuses: g.bandBonuses, bonus: g.bonus, notes: g.notes });
