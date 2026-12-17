import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { DeferBanner, DeferSheet, DeferredFoot } from '../../gsp/applications/Defer';
import { canDefer, deferApplication, deferBlock, movedTo } from '../../data/applications';
import { HOME_RP } from '../rps';
import { sampleRps } from '../../institution/data/records';
import { EditOnly, ViewOnlyProvider, useHides, useShows, useViewOnly } from '../../proto/viewOnly';
import { AppCommissionTab } from '../../finance/commission/tabs';
import { useCommFiles } from '../../finance/commission/store';
import { OTHER_REASON, sampleUsers } from '../../admin/data/config';
import { cfgState } from '../../admin/data/cfg';
import { appBdmOf } from './columns';
import { KeyDetails, goToFeeRow } from '../../screens/applications/KeyDetails';
import { gspKeyPanels } from './KeyPanels';
import { useCanEdit, useCanSee, useCommLevel } from '../../proto/commAccess';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Sheet } from '../../components/Sheet';
import { Field, SelectInput, TextInput } from '../../components/forms';
import { Button } from '../../components/Button';
import { Icon, type IconName } from '../../components/Icon';
import { AppRank } from '../../components/RankTag';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { MoreMenu } from '../../components/MoreMenu';
import { FLAG } from '../../data/courses';
import { shortDate } from '../../data/dates';
import { fullName, readiness, TESTS, type Member, type Student } from '../../data/students';
import {
  CONFIRM_DOC,
  REUPLOAD_AT,
  STAGES,
  STATUS,
  docLines,
  courseOf,
  earnFor,
  isOpen,
  arriveAt,
  ownerOf,
  stageOf,
  statusText,
  type Application,
  type EndKind,
  type StatusKey,
  type Need,
  type KeyTab,
  gspUnread,
  reached as hasReached, stageDatesOf,
} from '../../data/applications';
import { campusLabel, UniMark } from '../courses/parts';
import { Avatar, CopyButton } from '../students/parts';
import type { RecordTab } from '../students/StudentRecord';
import { AssistMark, StageTrack } from './parts';
import { Chat, type AskSeed } from './Chat';
import { MailTab } from './Mail';
import { LinkedMailCard } from '../../mailbox/LinkedMail';
import { SubmissionTab, isSubmitted } from './Submission';
import { StatusDialog, type StatusPick } from './StatusDialog';
import { ReopenApp } from './Reopen';
import { ReviewDialog, whereFrom } from './ReviewDialog';
import { isSentBack, onProfile, reviewsOf, toReview, type Review } from './review';
import { mailDocs, rpContact, statusMail, type Desk, type MailDoc } from './desk';
import { DocButtons, downloadDoc } from '../../components/DocView';
import { Celebrate } from '../../components/Celebrate';
import { CondCard, CondDialog, condViews } from '../../screens/applications/Conditions';
import { NameDialog, nameFromFile } from './NameDialog';
import { useOwnerWords } from './owners';
import { GSP_USER } from '../user';
import { useAppList } from '../../components/AppCounts';
import { allocationOf, applicationQueues } from '../../admin/data/mywork';
import { reassignLine } from '../../gsp/applications/BulkReassign';

export type AppTab = 'commission' | 'chat' | 'mail' | 'documents' | 'submission' | 'activity';
const TABS: [AppTab, string, IconName][] = [
  ['chat', 'Chat', 'chat'],
  ['mail', 'Mail', 'mail'],
  ['documents', 'Documents', 'folder'],
  ['submission', 'Submission', 'upload'],
  // 4 Nov (Nesil): Logs, as everywhere in this role
  ['activity', 'Logs', 'clock'],
];
const ease = [0.2, 0.8, 0.2, 1] as const;
const initials = (name: string) =>
  name
    .split(' ')
    .map((p) => p[0])
    .join('');

/** A need is met when its file reads as the right document, a profile detail is filled, or a payment is confirmed. */
export function needMet(n: Need, s: Student) {
  if (n.profile === 'education') return readiness(s).sections.find((x) => x.key === 'education')!.missing.length === 0;
  if (n.profile === 'personal') return readiness(s).sections.find((x) => x.key === 'personal')!.missing.length === 0;
  if (n.profile === 'tests') return s.tests.some((t) => TESTS[t.type].kind === 'English' && !!t.overall);
  if (n.action) return n.check === 'ok';
  return !!n.file && n.check !== 'reading';
}

/**
 * One application, from GSP's side: the student under their name with the course and university, the status
 * in the corner (GSP's team can change it, with a reason), the stage path, what's with the RP, and tabs that
 * never move: Chat with the RP (free text, plus the Request document template), Mail with the university,
 * Documents (the student's, and GSP's), Submission (where it goes in, and the university's reference) and
 * Activity. The RP contact, then Key details (with the census date and final tuition fee to edit), sit beside
 * every tab.
 */
export function AppDetail({
  a,
  s,
  team,
  agency,
  desk,
  setDesk,
  tab,
  setTab,
  update,
  updateStudent,
  studentApps: mine,
  allApps,
  allStudents,
  onBack,
  onOpenStudent,
  say,
  onOpenApp,
  nextAppId,
  onDefer,
}: {
  a: Application;
  s: Student;
  team: Member[];
  agency: string;
  desk: Desk;
  setDesk: (fn: (d: Desk) => Desk) => void;
  tab: AppTab;
  setTab: (t: AppTab) => void;
  update: (fn: (a: Application) => Application) => void;
  updateStudent: (fn: (s: Student) => Student) => void;
  /** The student's applications, for the primary tag (6 Nov). */
  studentApps: Application[];
  /** Every application and student in the portal: the Commission tab counts tiers over all of them (Jovial, 13 Nov). */
  allApps?: Application[];
  allStudents?: Student[];
  onBack: () => void;
  onOpenStudent: (id: string, tab?: RecordTab) => void;
  say: (m: string) => void;
  /** Opens another application (the other end of a deferral). */
  onOpenApp?: (id: string) => void;
  /** Demo 1 (Jovial, 3 Dec): picking Deferred in Change status opens the same Defer sheet as GSP · Admissions'. */
  nextAppId?: string;
  onDefer?: (old: Application, copy: Application) => void;
}) {
  const ownerWords = useOwnerWords();
  const viewOnly = useViewOnly();
  // R524/R525: anyone who sees the application reassigns it and changes its BDM; only the View Only role can't
  const assignOff = useHides('app.assign');
  // GSP · Global Ops (6 Nov): no commission on the application
  const noBaseCommission = useHides('app.base-commission');
  // GSP · Finance (Deepesh, 10 Nov): the status shows once, and Key details keeps what commission needs
  const noAdmFacts = useHides('app.admissions-facts');
  const noCelebrate = useHides('app.celebrate');
  // Jovial, 17 Dec (V28, V29, V32): the Commission tab follows Permission Roles' Commission lines (View: to look at)
  const commissionView = !useCanEdit('appCommission');
  // Contract details follow Commission Key details (No Access: no Contract tab; View: no pencils)
  const contractLevel = useCommLevel('contract');
  const chatEdit = useShows('app.chat.edit');
  // GSP · Finance (Jovial, 18 Nov): only the documents GSP or the university added, to look at and download
  const gspDocsOnly = useShows('app.documents.gsp-only');
  // GSP · Finance (6 Nov): no Chat, Mail, Documents or Submission; a Commission tab it can change
  // S18: a role with the Inbox but no university mail desk (Finance, RP Ops) keeps Mail for the mail it linked
  const noMailDesk = useHides('app.mail');
  const linkedMailOnly = useShows('app.mail.linked') && noMailDesk;
  const hidden: Partial<Record<AppTab, boolean>> = { chat: useHides('app.chat'), mail: noMailDesk && !linkedMailOnly, documents: useHides('app.documents'), submission: useHides('app.submission') };
  // Jovial, 19 Nov: Commission sits between Submission and Logs
  const withComm = useCanSee('appCommission');
  const tabs: [AppTab, string, IconName][] = TABS.filter(([k]) => !hidden[k]).flatMap((t) => (t[0] === 'activity' && withComm ? [['commission', 'Commission', 'wallet'] as [AppTab, string, IconName], t] : [t]));
  const shown: AppTab = tabs.some(([k]) => k === tab) ? tab : withComm ? 'commission' : tabs[0][0];
  const reduce = useReducedMotion();
  const c = courseOf(a);
  const d = c.uni.country;
  const o = ownerOf(a);
  // GSP's actions are the signed-in person's
  const gsp = GSP_USER;
  // 6 Nov (Nesil): GSP · Admin marks an application as the student's primary one
  const canMarkPrimary = useShows('app.primary');
  const counsellor = team.find((m) => m.id === s.counsellor);
  // B8: another partner's application shows that partner's own contact, from its record
  const partnerContact = a.rp && a.rp !== HOME_RP ? sampleRps().find((r) => r.name === a.rp)?.contact : undefined;
  const rp = partnerContact ? { ...partnerContact, first: partnerContact.name.split(' ')[0], role: `Contact, ${a.rp}` } : rpContact(counsellor?.name ?? team[0].name, counsellor?.role ?? 'Admin', agency);
  const earn = earnFor(a, s.country);
  const [withdraw, setWithdraw] = useState(false);
  const [changing, setChanging] = useState(false);
  // 3 Dec (Nesil; Jovial, R344): verifying a document asks first, everywhere
  const [verifying, setVerifying] = useState<Review | null>(null);
  const [deferring, setDeferring] = useState(false);
  const deferOk = !!onDefer && !!nextAppId && canDefer(a);
  // no later intake on the course: Deferred can't be picked yet, and says why
  const deferNo = deferOk ? deferBlock(a) : null;
  const defer = ({ intake, reason }: { intake: string; reason: string }) => {
    if (!onDefer || !nextAppId) return;
    const [old, copy] = deferApplication(a, { id: nextAppId, intake, reason, by: gsp.name, at: Date.now() });
    setDeferring(false);
    onDefer(old, copy);
    say(`${a.id} deferred. ${copy.id} started for the ${intake} intake.`);
  };
  const [ask, setAsk] = useState<AskSeed | undefined>();
  const [docs, setDocs] = useState<DocTab>('all');
  const [rev, setRev] = useState<{ key: string; reject: boolean; list: string[] } | null>(null);
  // a document GSP is uploading, to name first
  const [naming, setNaming] = useState<File | null>(null);
  // a conditions form, opened from its card
  const [cond, setCond] = useState<string | null>(null);
  const docsRef = useRef<HTMLElement>(null);
  // the RP's to-dos: documents, requests and conditions (profile details aren't the application's to-dos)
  const open = a.needs.filter((n) => !n.profile && !needMet(n, s));
  const reviews = reviewsOf(a, s);
  const pending = reviews.filter((r) => toReview(r, a));
  const reached = stageDates(a, a.deferredFrom ? (allApps ?? mine).find((x) => x.id === a.deferredFrom) : undefined);
  const unreadMail = linkedMailOnly ? 0 : desk.mails.filter((m) => m.box === 'in' && !m.read).length;
  const refMissing = isOpen(a) && isSubmitted(a) && !a.uniRef && !a.noRef;
  // Key details' tab (Jovial, 3 Dec): Course details first
  const [keysTab, setKeysTab] = useState<KeyTab>('course');
  // Jovial, 3 Dec: opening the chat reads the RP's new messages, so the list's chat dot goes
  useEffect(() => {
    if (shown === 'chat' && !viewOnly && gspUnread(a)) update((x) => ({ ...x, gspSeen: Date.now() }));
  }, [shown, a.chat.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // a request started from Documents is for this visit to the chat only
  useEffect(() => {
    if (tab !== 'chat') setAsk(undefined);
  }, [tab]);

  // the Documents tab fades in after the one before it fades out, so wait for the card before scrolling to it
  const scrollTo = (ref: React.RefObject<HTMLElement>) => {
    let tries = 0;
    const go = () => {
      if (ref.current) return ref.current.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      if (++tries < 15) window.setTimeout(go, 50);
    };
    window.setTimeout(go, 60);
  };
  const goNeeds = () => {
    setDocs('rp');
    setTab('documents');
    scrollTo(docsRef);
  };

  const goReview = () => {
    setDocs('review');
    setTab('documents');
    scrollTo(docsRef);
  };

  const onTabKey = (e: KeyboardEvent) => {
    const i = tabs.findIndex(([k]) => k === shown);
    const n = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i + tabs.length - 1) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
    if (n < 0) return;
    e.preventDefault();
    setTab(tabs[n][0]);
    document.getElementById(`atab-${tabs[n][0]}`)?.focus();
  };

  /* ---------- acting on the application, as GSP ---------- */

  const log = (text: string) => {
    const now = Date.now();
    update((x) => ({ ...x, history: [...x.history, { at: now, who: 'gsp', text, by: gsp.name }] }));
  };

  // GSP sets the status by hand: the old status's needs are done (requests stay), and a document the new one
  // needs from the RP (the payment proof, the visa lodgement proof) is asked for in the chat, by GSP. Or it closes.
  // A status that comes with a document by mail (an offer letter, the confirmation letter, the visa grant) has
  // its mail in, for GSP Assist to offer to add it to Documents.
  // What the pop-up asked for comes with it (4 Nov): the university reference (or none), who lodges the visa
  // (before the visa's needs are worked out), and the letter GSP uploaded, into Documents
  const changeStatus = (pick: StatusPick) => {
    setChanging(false);
    if ('end' in pick) return close(pick.end, pick.reason, pick.stage, pick.from);
    const { k, ref, noRef, letter, visaBy } = pick;
    const now = Date.now();
    const from = statusText(a);
    const to = STATUS[k].text;
    const line = (text: string) => ({ at: now, who: 'gsp' as const, text, by: gsp.name });
    update((x) => {
      const y: Application = {
        ...x,
        ...(ref ? { uniRef: ref, noRef: undefined } : {}),
        ...(noRef ? { noRef: true, uniRef: undefined } : {}),
        ...(visaBy ? { visaBy } : {}),
        files: letter ? [...x.files, { name: letter.name, file: letter.file, from: 'gsp', at: now, status: 'verified' }] : x.files,
        history: [
          ...x.history,
          line(`Changed the status from “${from}” to “${to}”`),
          ...(ref && ref !== x.uniRef ? [line(x.uniRef ? `Changed the university reference from ${x.uniRef} to ${ref}` : `Added the university reference ${ref}`)] : []),
          ...(noRef ? [line(`No reference ID from ${c.uni.name}`)] : []),
          ...(visaBy ? [line(visaBy === 'gsp' ? 'GSP lodges the visa' : 'The RP lodges the visa')] : []),
          ...(letter ? [line(`${letter.name} added to Documents: ${letter.file}`)] : []),
        ],
      };
      return { ...arriveAt(y, k, now, gsp.name), status: k, since: now, end: undefined, moves: movedTo(x, k, now) };
    });
    const mail = statusMail({ ...a, status: k }, s, k, now - 15 * 60_000);
    if (mail) setDesk((x) => (x.mails.some((m) => m.id === mail.id) ? x : { ...x, mails: [mail, ...x.mails] }));
    say(`Status changed to ${to}.`);
  };

  const setRef = (ref: string, was?: string) => {
    const now = Date.now();
    update((x) => ({ ...x, uniRef: ref, history: [...x.history, { at: now, who: 'gsp', text: was ? `Changed the university reference from ${was} to ${ref}` : `Added the university reference ${ref}`, by: gsp.name }] }));
  };


  // a document GSP adds: from the chat, or uploaded in Documents, with the name GSP gave it
  const addFile = (file: string, via?: 'chat', name = nameFromFile(file)) => {
    const now = Date.now();
    update((x) => ({
      ...x,
      files: [...x.files, { name, file, from: 'gsp', at: now, status: 'verified', via }],
      history: [...x.history, { at: now, who: 'gsp', text: via ? `Shared ${file} in the chat` : `Uploaded ${file}`, by: gsp.name }],
    }));
  };

  /* ---------- reviewing the RP's documents ---------- */

  // the preview moves through the list it was opened from; after a decision, on to the next one still to review
  const revR = rev ? reviews.find((x) => x.key === rev.key) ?? null : null;
  const revAt = rev ? rev.list.indexOf(rev.key) : -1;
  const afterDecision = (r: Review) => {
    if (!rev) return;
    const i = rev.list.indexOf(r.key);
    const next = [...rev.list.slice(i + 1), ...rev.list.slice(0, Math.max(0, i))].find((k) => k !== r.key && pending.some((p) => p.key === k));
    setRev(next ? { ...rev, key: next, reject: false } : null);
  };

  // accepted: verified where it's kept, and on the profile too for a profile document; the last one of a check readies it to submit
  // accepting marks it verified; moving the application on (to Ready to submit, say) is GSP's, with Change
  const accept = (r: Review) => {
    const now = Date.now();
    const left = pending.filter((x) => x.key !== r.key);
    if (r.on === 'profile' || onProfile(r.key)) updateStudent((p) => ({ ...p, docs: { ...p.docs, [r.key]: { name: p.docs[r.key]?.name ?? r.name, file: r.file, status: 'verified' } } }));
    update((x) => ({
      ...x,
      files: x.files.map((f) => (f.from === 'you' && f.name === r.name && f.file === r.file ? { ...f, status: 'verified' } : f)),
      history: [...x.history, { at: now, who: 'gsp', text: `Verified the ${r.name.toLowerCase()}`, by: gsp.name }],
    }));
    afterDecision(r);
    say(`${r.name} verified.${left.length ? ` ${left.length} left to review.` : ' Nothing left to review: change the status when it’s ready to move on.'}`);
  };

  // sent back: a request to upload it again, with GSP's reason, which comes straight back to GSP once uploaded.
  // Rejecting puts the application at its stage's Document re-upload pending, with the RP (Nesil, 28 Oct); it's
  // GSP's to move on again once the new copy is checked
  const reject = (r: Review, reason: string) => {
    const now = Date.now();
    const back = REUPLOAD_AT[stageOf(a)];
    const base = r.key.startsWith('file:') ? `redo-${now}` : r.key;
    const id = a.needs.some((n) => n.id === base) ? `${base}-${now}` : base;
    const need: Need = { id, title: r.name, why: reason, source: `Sent back by GSP, ${shortDate(new Date(now))}`, request: { by: gsp.name, at: now }, ...(back ? { step: back } : {}) };
    update((x) => ({
      ...x,
      ...(back && back !== x.status ? { status: back, since: now, moves: movedTo(x, back, now) } : {}),
      unread: (x.unread ?? 0) + 1,
      needs: [...x.needs, need],
      chat: [...x.chat, { id: `m${now}`, at: now, from: 'gsp', name: gsp.name, text: `I’ve sent back the ${r.name.toLowerCase()}: ${/[.!?]$/.test(reason) ? reason : `${reason}.`} Could you upload it again?`, request: need.id, requestName: need.title }],
      history: [
        ...x.history,
        { at: now, who: 'gsp', text: `Sent back the ${r.name.toLowerCase()}: ${reason}`, by: gsp.name },
        ...(back && back !== x.status ? [{ at: now, who: 'system' as const, text: STATUS[back].text }] : []),
      ],
    }));
    afterDecision(r);
    say(`${r.name} sent back to the RP.`);
  };

  // a missing document in Documents: the chat's Request document template, filled in
  const requestDoc = (title: string, why: string) => {
    setAsk({ key: Date.now(), title, text: why });
    setTab('chat');
  };

  // a university document that came by mail: GSP Assist offers to add it to Documents and tell the RP
  const nudge = isOpen(a) ? mailDocs(desk, a)[0] : undefined;
  const addFromMail = (m: MailDoc) => {
    const now = Date.now();
    update((x) => ({
      ...x,
      files: [...x.files, { name: m.name, file: m.file, from: 'uni', at: now, status: 'verified' }],
      unread: (x.unread ?? 0) + 1,
      chat: [...x.chat, { id: `m${now}`, at: now, from: 'gsp', name: gsp.name, text: `${m.org} sent ${s.first}’s ${m.name}. I’ve added it to Documents.`, files: [m.file] }],
      history: [...x.history, { at: now, who: 'gsp', text: `Added the ${m.name} from ${m.org}’s mail to Documents, and let the RP know`, by: gsp.name }],
    }));
    say(`${m.name} added to Documents. ${agency} has been told in the chat.`);
  };
  const skipMail = (m: MailDoc) => {
    setDesk((x) => ({ ...x, dismissed: [...(x.dismissed ?? []), m.file] }));
    say(`${m.name} left in the mail.`);
  };

  // 2 Dec: an interview's Failed closes it (`from`): the status goes into Logs first, then how it closed
  const close = (kind: EndKind, reason: string, stage = stageOf(a), from?: StatusKey) => {
    const now = Date.now();
    const failed = from ? [{ at: now, who: 'gsp' as const, text: `Changed the status from “${statusText(a)}” to “${STATUS[from].text}”`, by: gsp.name }] : [];
    update((x) => ({ ...x, status: 'closed', since: now, moves: movedTo(x, 'closed', now), needs: [], end: { kind, reason, stage, at: now, ...(from ? { from } : {}) }, history: [...x.history, ...failed, { at: now, who: 'gsp', text: `Closed, ${kind.toLowerCase()}${reason ? `: ${reason}` : ''}`, by: gsp.name }] }));
    say(`${a.id} closed: ${kind.toLowerCase()}.`);
  };

  // the offer's facts sit in Key details until the deposit is paid; its conditions are needs, in Documents
  const offer = a.offer && isOpen(a) && !hasReached(a, 'paid') ? a.offer : undefined;

  return (
    <div className="record aapp gapp">
      <button type="button" className="rback" onClick={onBack}>
        <Icon name="arrowLeft" size={18} />
        Applications
      </button>

      <header className="card ahead">
        <div className="ahead__top">
          <Avatar s={s} big />
          <div className="ahead__names">
            <p className="ahead__kicker num">
              {a.id}
              <CopyButton text={a.id} what="Application ID" onDone={say} />
              {a.uniRef && (
                <>
                  <span className="ahead__dot" aria-hidden="true">·</span> {c.uni.name.replace(/ University$|^University of (the )?/, '')} ref {a.uniRef}
                  <CopyButton text={a.uniRef} what="University reference" onDone={say} />
                </>
              )}
            </p>
            <h1 className="ahead__title">
              <button type="button" className="ahead__stu" onClick={() => onOpenStudent(s.id)} title={`Open ${s.first}’s profile`}>
                {fullName(s)}
              </button>
            </h1>
            <AppRank a={a} s={s} apps={mine} canMark={canMarkPrimary} by={gsp.name} update={update} updateStudent={updateStudent} say={say} />
            <p className="ahead__course">
              <UniMark u={c.uni} />
              <span>
                <span className="ahead__cname">{c.name}</span>
                <span className="ahead__dot" aria-hidden="true">
                  {' '}
                  ·{' '}
                </span>
                {c.uni.name}
              </span>
            </p>
            <p className="ahead__meta">
              <Icon name="pin" size={16} />
              {campusLabel(c.campus)} · <span className="ahead__dest"><span aria-hidden="true">{FLAG[d]}</span> {d}</span> · {a.intake} intake
            </p>
          </div>
          <div className="ahead__side">
            <div className="ahead__status">
              <span className="vh">Status: </span>
              <span className="ahead__st">{statusText(a)}</span>
              <span className="gstat__line">
                <span className={`who who--${o === 'done' ? 'ok' : o}`}>{ownerWords.tag[o]}</span>
                {/* S17: a deferred application is history; its copy carries on */}
                {!a.deferredTo && (
                <EditOnly>
                <button type="button" className="gstat__change" aria-label="Change status" onClick={() => setChanging(true)}>
                  <Icon name="edit" size={14} />
                  <span className="vh">Change</span>
                </button>
                </EditOnly>
                )}
              </span>
            </div>
            <MoreMenu
              id="app-more"
              label="More for this application"
              word="More"
              items={[
                { id: 'student', label: 'Student profile', icon: 'user', onPick: () => onOpenStudent(s.id) },
                ...(isOpen(a) && !viewOnly ? [{ id: 'withdraw', label: 'Withdraw application', icon: 'close' as IconName, danger: true, onPick: () => setWithdraw(true) }] : []),
              ]}
            />
          </div>
        </div>
        <StageTrack stage={stageOf(a)} owner={o} dates={reached} who={false} />
      </header>

      {/* GSP Assist's nudge, what's GSP's to do, what's with the RP, or why it's closed */}
      <AnimatePresence initial={false}>
        {nudge && !viewOnly && (
          <motion.section
            key={`mail-${nudge.file}`}
            className="aneed gnudge"
            aria-label="GSP Assist"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease }}
          >
            <span className="gnudge__mark" aria-hidden="true">
              <AssistMark size={22} motion="idle" />
            </span>
            <div className="aneed__t">
              <p className="gnudge__k">GSP Assist</p>
              <p className="aneed__title">
                Hi {gsp.name.split(' ')[0]}, we’ve received the {nudge.name} for {fullName(s)}.
              </p>
              <p className="aneed__text">
                It came from {nudge.mail.from.name} by mail. Should I add it to Documents, so {agency} can access it, and let them know?
              </p>
              <span className="gnudge__file">
                <Icon name="file" size={16} />
                <span className="gnudge__fname">{nudge.file}</span>
                <DocButtons d={{ name: nudge.name, file: nudge.file }} s={s} />
              </span>
            </div>
            <EditOnly>
            <span className="gnudge__acts">
              <Button variant="secondary" onClick={() => skipMail(nudge)}>
                No
              </Button>
              <Button onClick={() => addFromMail(nudge)}>Yes, add to documents</Button>
            </span>
            </EditOnly>
          </motion.section>
        )}
        {a.status === 'enrolled' && !noCelebrate && <Celebrate key="enrolled" title={`${s.first} is enrolled`} text={`${fullName(s)} is enrolled at ${c.uni.name} for the ${c.name}, ${a.intake} intake.`} />}
        {/* UI review A8 (8 Dec): only for whoever reviews documents, not a view-only page (Finance) */}
        {pending.length > 0 && isOpen(a) && !hidden.documents && !ownerWords.viewOnly && (
          <motion.section
            key="review"
            className="aneed aneed--gsp"
            aria-label="To review"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease }}
          >
            <span className="aneed__mark" aria-hidden="true">
              <Icon name="doc" size={20} />
            </span>
            <div className="aneed__t">
              <p className="aneed__title">{ownerWords.viewOnly ? 'With GSP' : 'Pending on you'}: {pending.length === 1 ? '1 document to review' : `${pending.length} documents to review`}</p>
              <p className="aneed__text">{pending.map((r) => r.name).join(' · ')}</p>
            </div>
            <EditOnly>
            <Button onClick={goReview} iconRight={<Icon name="arrowRight" size={18} />}>
              {pending.length === 1 ? 'Review it' : 'Review them'}
            </Button>
            </EditOnly>
          </motion.section>
        )}
        {open.length > 0 && isOpen(a) && !hidden.documents && (
          <motion.section
            key="needs"
            className="aneed"
            aria-label="With RP"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease }}
          >
            <span className="aneed__mark" aria-hidden="true">
              <Icon name="alert" size={20} />
            </span>
            <div className="aneed__t">
              <p className="aneed__title">
                With RP: {open.length === 1 ? '1 thing to do' : `${open.length} things to do`}
                {open.some((n) => n.due) && <span className="aneed__due"> · due {shortDate(new Date(Math.min(...open.filter((n) => n.due).map((n) => n.due!))))}</span>}
              </p>
              <p className="aneed__text">{open.map((n) => (n.request ? `${n.title} (you asked)` : n.title)).join(' · ')}</p>
            </div>
            <Button onClick={goNeeds} iconRight={<Icon name="arrowRight" size={18} />}>
              {open.length === 1 ? 'See it' : 'See them'}
            </Button>
          </motion.section>
        )}
        {(a.deferredTo || a.deferredFrom) && <DeferBanner key="defer" a={a} apps={allApps ?? mine} onOpenApp={onOpenApp} />}
        {a.status === 'closed' && a.end && !a.deferredTo && (
          <motion.section
            key="closed"
            className="aneed aneed--calm"
            aria-label={a.end.kind}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease }}
          >
            <span className="aneed__mark" aria-hidden="true">
              <Icon name="close" size={20} />
            </span>
            <div className="aneed__t">
              <p className="aneed__title">{a.end.kind}</p>
              <p className="aneed__text">
                {a.end.reason ? `${a.end.reason}. ` : ''}Closed at {STAGES[a.end.stage]} on {shortDate(new Date(a.end.at))}. The documents stay on {s.first}’s profile for other applications.
              </p>
            </div>
            {!viewOnly && <ReopenApp a={a} by={gsp.name} update={update} say={say} />}
          </motion.section>
        )}
      </AnimatePresence>

      <div className="atabs" role="tablist" aria-label="Application" onKeyDown={onTabKey}>
        {tabs.map(([k, label, icon]) => (
          <button
            key={k}
            type="button"
            role="tab"
            id={`atab-${k}`}
            aria-selected={shown === k}
            aria-controls="apanel"
            tabIndex={shown === k ? 0 : -1}
            className="atabs__tab"
            onClick={() => setTab(k)}
          >
            {shown === k && <motion.span layoutId="atabs-lens" className="atabs__lens" transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 40 }} />}
            <span className="atabs__in">
              <Icon name={icon} size={18} />
              {label}
              {k === 'documents' && pending.length > 0 && (
                <span className="atabs__badge atabs__badge--gsp num" title={`${pending.length} to review`}>
                  {pending.length}
                </span>
              )}
              {/* Jovial, 4 Dec: the chat's new messages from the RP, in every role that opens the application (R471) */}
              {k === 'chat' && gspUnread(a) > 0 && (
                <span className="atabs__badge num" title={`${gspUnread(a)} new ${gspUnread(a) === 1 ? 'message' : 'messages'} from the RP`}>
                  {gspUnread(a)}
                </span>
              )}
              {k === 'mail' && unreadMail > 0 && (
                <span className="atabs__badge num" title={`${unreadMail} unread`}>
                  {unreadMail}
                </span>
              )}
              {k === 'submission' && refMissing && (
                <span className="atabs__badge atabs__badge--gsp num" title="The university reference is still to add">
                  1
                </span>
              )}
            </span>
          </button>
        ))}
      </div>

      <div className="abody">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={shown}
            id="apanel"
            role="tabpanel"
            aria-labelledby={`atab-${shown}`}
            className={`apanel apanel--${tab}`}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease }}
          >
            {shown === 'commission' && (
              <ViewOnlyProvider on={commissionView}>
                {/* 9 Nov (Jovial): two commission items, University → GSP and GSP → RP, worked out from the records */}
                <AppCommissionTab a={a} s={s} apps={allApps} students={allStudents} />
              </ViewOnlyProvider>
            )}
            {shown === 'chat' && <ViewOnlyProvider on={viewOnly && !chatEdit}><Chat a={a} s={s} agency={agency} update={update} onShare={(f) => addFile(f, 'chat')} ask={ask} say={say} closed={a.deferredTo ? <DeferredFoot a={a} onOpenApp={onOpenApp} /> : undefined} /></ViewOnlyProvider>}
            {shown === 'mail' && (linkedMailOnly ? <LinkedMailCard a={a} /> : <MailTab a={a} desk={desk} setDesk={setDesk} onLog={log} say={say} />)}
            {shown === 'documents' && gspDocsOnly && <GspDocs a={a} s={s} />}
            {shown === 'documents' && !gspDocsOnly && (
              <DocsTab
                a={a}
                s={s}
                tab={docs}
                setTab={setDocs}
                cardRef={docsRef}
                reviews={reviews}
                pending={pending}
                onPreview={(r, list) => setRev({ key: r.key, reject: false, list })}
                onReject={(r, list) => setRev({ key: r.key, reject: true, list })}
                onAccept={setVerifying}
                onRequest={requestDoc}
                onCond={setCond}
                onUpload={(f) => f && setNaming(f)}
              />
            )}
            {shown === 'submission' && <SubmissionTab a={a} desk={desk} onRef={setRef} say={say} />}
            {shown === 'activity' && <Activity a={a} agency={agency} />}
          </motion.div>
        </AnimatePresence>

        <aside className="abody__side" aria-label="About this application">
          <section className="card acard aperson">
            <h2 className="acard__title">RP contact</h2>
            <div className="aperson__who">
              <span className="savatar aperson__av gperson__av" aria-hidden="true">
                {initials(rp.name)}
              </span>
              <span>
                <span className="aperson__name">{rp.name}</span>
                <span className="aperson__role">{rp.role}</span>
              </span>
            </div>
            <dl className="aperson__ways">
              <div className="aperson__line">
                <dt>
                  <Icon name="phone" size={16} />
                  <span className="vh">Phone</span>
                </dt>
                <dd>
                  <span>{rp.phone}</span>
                  <CopyButton text={rp.phone} what={`${rp.first}’s number`} onDone={say} />
                </dd>
              </div>
              <div className="aperson__line">
                <dt>
                  <Icon name="mail" size={16} />
                  <span className="vh">Email</span>
                </dt>
                <dd>
                  <a className="aperson__mail" href={`mailto:${rp.email}`}>
                    {rp.email}
                  </a>
                  <CopyButton text={rp.email} what={`${rp.first}’s email`} onDone={say} />
                </dd>
              </div>
            </dl>
          </section>
          {/* Jovial, 3 Dec (from Nesil's 23 Nov work): Key details in tabs; Contract details only in GSP's roles */}
          <KeyDetails
            tab={keysTab}
            onTab={setKeysTab}
            panels={gspKeyPanels({
              a,
              me: gsp.name,
              update,
              log,
              say,
              onRef: setRef,
              agency,
              offer,
              counsellor,
              student: s,
              intake: a.intake,
              showOffer: !noAdmFacts,
              showCounsellor: !noAdmFacts,
              people: (
                <>
                  {/* Jovial, 18 Nov: the application BDM, kept when it's made; any Admissions user can change it (logged) */}
                  <AppAllocatedRow a={a} me={GSP_USER.name} readOnly={assignOff} update={update} log={log} say={say} />
                  <AppBdmRow a={a} who={{ counsellor: counsellor?.name, country: s.country }} canEdit={!assignOff} update={update} log={log} say={say} />
                </>
              ),
              baseCommission: noBaseCommission ? undefined : earn.text,
              contract: contractLevel,
            })}
          />
        </aside>
      </div>

      <StatusDialog
        open={changing}
        a={a}
        onCancel={() => setChanging(false)}
        onConfirm={changeStatus}
        deferBlocked={deferNo}
        onAskIntake={() => {
          const now = Date.now();
          update((x) => ({ ...x, deferAsked: { at: now, by: gsp.name }, history: [...x.history, { at: now, who: 'gsp', by: gsp.name, text: `Asked the Institution team for an intake after ${x.intake}, to defer` }] }));
          say('The Institution team is asked to add the next intake.');
        }}
        onDefer={
          deferOk
            ? () => {
                setChanging(false);
                setDeferring(true);
              }
            : undefined
        }
        onFees={() => {
          // Jovial, 3 Dec: the gate's link opens Key details' Contract details at the first fee still to add
          setChanging(false);
          goToFeeRow(setKeysTab);
        }}
      />
      {nextAppId && <DeferSheet open={deferring} a={a} s={s} agency={agency} nextId={nextAppId} onCancel={() => setDeferring(false)} onConfirm={defer} />}
      <CondDialog v={cond ? condViews(a).find((v) => v.id === cond) ?? null : null} s={s} onClose={() => setCond(null)} />
      <ConfirmDialog
        open={!!verifying}
        title="Verify the document?"
        confirm="Verify"
        onCancel={() => setVerifying(null)}
        onConfirm={() => {
          if (verifying) accept(verifying);
          setVerifying(null);
        }}
      >
        <p>You’ve checked the file and it’s right. It’s marked verified, for the RP too.</p>
      </ConfirmDialog>
      <ReviewDialog
        r={revR}
        a={a}
        s={s}
        rejecting={!!rev?.reject}
        onClose={() => setRev(null)}
        onAccept={setVerifying}
        onReject={reject}
        pos={rev && revAt >= 0 ? { i: revAt, n: rev.list.length } : undefined}
        onStep={(by) => rev && setRev({ ...rev, key: rev.list[revAt + by] ?? rev.key, reject: false })}
      />
      <NameDialog
        file={naming}
        usual={['Conditional offer letter', 'Unconditional offer letter', CONFIRM_DOC, 'Visa grant letter', 'Proof of enrolment']}
        onCancel={() => setNaming(null)}
        onAdd={(name) => {
          if (naming) addFile(naming.name, undefined, name);
          setNaming(null);
          say(`${name} added to Documents.`);
        }}
      />
      <WithdrawDialog open={withdraw} a={a} s={s} agency={agency} onCancel={() => setWithdraw(false)} onConfirm={(r) => (setWithdraw(false), close('Student withdrawn', r))} />
    </div>
  );
}

/** When each stage was reached, from the activity (data/applications.ts `stageDatesOf`). */
function stageDates(a: Application, from?: Application): (number | undefined)[] {
  const own = stageDatesOf(a);
  // QA r3b (P-f): a deferred copy reached its first stages in the application it continues; their days are that one's
  if (!from) return own;
  const was = stageDates(from);
  return own.map((d, i) => (i < stageOf(a) && (i === 0 || d === undefined) && was[i] !== undefined ? was[i] : d));
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="cdl__row">
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}


/* ---------- what's with the RP ---------- */

/** What the RP owes for this application, read-only here: GSP sees each item and where it's got to. */
function NeedRow({ n, met, onView }: { n: Need; met: boolean; onView?: (id: string) => void }) {
  const state = met ? 'ok' : n.check === 'flag' ? 'flag' : 'todo';
  return (
    <li className={`nrow nrow--${state} ${n.request ? 'nrow--request' : ''}`}>
      <span className="nrow__mark" aria-hidden="true">
        {state === 'ok' ? <Icon name="check" size={16} strokeWidth={2.4} /> : state === 'flag' ? <Icon name="alert" size={16} /> : <Icon name={n.profile || n.form ? 'edit' : n.action ? 'wallet' : 'upload'} size={16} />}
      </span>
      <div className="nrow__t">
        <p className="nrow__title">
          {n.title}
          {isSentBack(n) ? <span className="nrow__req">Sent back</span> : n.request && <span className="nrow__req">You asked</span>}
        </p>
        <p className="nrow__why">{n.why}</p>
        {(n.source || n.due || n.request) && (
          <p className="nrow__meta">
            {n.request && !isSentBack(n) && (
              <span className="nrow__cite">
                <Icon name="chat" size={14} />
                {n.request.by}, {shortDate(new Date(n.request.at))}, in the chat
              </span>
            )}
            {n.source && (
              <span className="nrow__cite">
                <Icon name="doc" size={14} />
                {n.source}
              </span>
            )}
            {n.due && <span className="nrow__due">Due {shortDate(new Date(n.due))}</span>}
          </p>
        )}
        {n.file && (
          <div className={`nrow__file nrow__file--${state}`}>
            <span className="nrow__fname">
              <Icon name="file" size={16} />
              {n.file}
            </span>
          </div>
        )}
      </div>
      <div className="nrow__acts">
        {n.form && onView && (
          <Button size="sm" variant="secondary" iconLeft={<Icon name="eye" size={16} />} onClick={() => onView(n.id)} aria-label={`View ${n.title}`}>
            View
          </Button>
        )}
        <span className={`who who--${met ? 'ok' : 'you'}`}>{met ? (n.profile ? 'On the profile' : 'Done') : n.file ? 'Uploaded, not sent' : 'With RP'}</span>
      </div>
    </li>
  );
}

/* ---------- documents ---------- */

type DocTab = 'all' | 'review' | 'rp' | 'approved' | 'conditions';
const DOC_TABS: [DocTab, string][] = [
  ['all', 'All'],
  ['review', 'To review'],
  ['rp', 'With RP'],
  ['approved', 'Verified'],
  ['conditions', 'Conditions'],
];
const needTag = (n?: Review['need']) => n && <span className="nadoc__tag">{n === 'required' ? 'Required' : n === 'optional' ? 'Optional' : 'Later'}</span>;

/** One of the RP's documents that isn't waiting on GSP: approved, or uploaded and not sent to GSP yet. */
function DocRow({ r, s, onPreview }: { r: Review; s: Student; onPreview: (r: Review) => void }) {
  const ok = r.status === 'verified';
  return (
    <li className="adoc">
      <span className={`adoc__icon adoc__icon--${ok ? 'approved' : 'pending'}`} aria-hidden="true">
        <Icon name="file" size={18} />
      </span>
      <span className="adoc__t">
        <span className="adoc__name">
          {r.name} {needTag(r.need)}
        </span>
        <span className="adoc__file">
          {r.file} · {whereFrom(r, s)}
        </span>
      </span>
      <span className="gdoc__end">
        <button type="button" className="scopy" aria-label={`Download ${r.file}`} title="Download" onClick={() => downloadDoc(r, s)}>
          <Icon name="download" size={16} />
        </button>
        <button type="button" className="scopy" aria-label={`Preview the ${r.name.toLowerCase()}`} title="Preview" onClick={() => onPreview(r)}>
          <Icon name="eye" size={16} />
        </button>
        <span className={`dpill dpill--${ok ? 'verified' : 'uploaded'}`}>{ok ? 'Verified' : 'Not sent yet'}</span>
      </span>
    </li>
  );
}

/**
 * Documents: one card, in tabs by state (the RP's tabs, from GSP's side; against the "no tabs inside tabs"
 * Decision, as in RP Admin). **To review** comes first, in GSP's colour: what the RP sent, to preview, accept or
 * reject. **With RP**: what the RP owes (GSP's requests, documents sent back, an offer's conditions, the
 * payment or visa proof), the application's documents not uploaded yet, each with Request, and uploads not
 * sent to GSP yet. **Approved**: what GSP verified. **Conditions**: each conditions form as a card that opens
 * it. All has every one of them but the conditions, then what GSP added (the university's letters among them).
 */
function DocsTab({
  a,
  s,
  tab,
  setTab,
  cardRef,
  reviews,
  pending,
  onPreview,
  onReject,
  onAccept,
  onRequest,
  onCond,
  onUpload,
}: {
  a: Application;
  s: Student;
  tab: DocTab;
  setTab: (t: DocTab) => void;
  /** Where the banners' See them and Review them bring you. */
  cardRef: React.RefObject<HTMLElement>;
  reviews: Review[];
  /** What's waiting for GSP's check. */
  pending: Review[];
  /** With the list it's in, to move through in the preview. */
  onPreview: (r: Review, list: string[]) => void;
  onReject: (r: Review, list: string[]) => void;
  onAccept: (r: Review) => void;
  onRequest: (title: string, why: string) => void;
  onCond: (id: string) => void;
  onUpload: (f: File | null) => void;
}) {
  const c = courseOf(a);
  const open = isOpen(a);
  const lines = docLines(a, s);
  const asked = (key: string, name: string) => a.needs.some((n) => n.id === key || n.title === name);
  // what the RP owes; then the application's own documents it hasn't uploaded, and uploads not sent to GSP yet
  const needs = open ? a.needs : [];
  const missing = open ? lines.filter((l) => l.need === 'required' && !reviews.some((r) => r.key === l.key) && !asked(l.key, l.name)) : [];
  const notSent = reviews.filter((r) => !r.back && r.status === 'uploaded' && !toReview(r, a));
  const approved = reviews.filter((r) => !r.back && r.status === 'verified');
  const commFiles = useCommFiles(a.id);
  const byGsp = [...a.files.filter((f) => f.from !== 'you'), ...commFiles].sort((x, y) => y.at - x.at);
  const views = condViews(a);
  const count: Record<DocTab, number> = {
    review: pending.length,
    rp: needs.length + missing.length + notSent.length,
    approved: approved.length,
    // a set of conditions counts as one, however many questions it has
    conditions: views.length,
    all: 0,
  };
  count.all = count.review + count.rp + count.approved + byGsp.length;
  const show = (t: DocTab) => tab === 'all' || tab === t;
  // the documents as this tab lists them, for the preview to move through
  const order = [...(show('review') ? pending : []), ...(show('rp') ? notSent : []), ...(show('approved') ? approved : [])].map((r) => r.key);
  const preview = (r: Review) => onPreview(r, order);
  const empty = tab === 'conditions' ? !views.length : count[tab] === 0;
  const onKey = (e: KeyboardEvent) => {
    const i = DOC_TABS.findIndex(([k]) => k === tab);
    const to = e.key === 'ArrowRight' ? (i + 1) % DOC_TABS.length : e.key === 'ArrowLeft' ? (i - 1 + DOC_TABS.length) % DOC_TABS.length : -1;
    if (to < 0) return;
    e.preventDefault();
    setTab(DOC_TABS[to][0]);
    document.getElementById(`gdtab-${DOC_TABS[to][0]}`)?.focus();
  };

  return (
    <div className="adocs">
      <section className="card acard adocs__card gdocs__card" aria-labelledby="gdocs-title" ref={cardRef} tabIndex={-1}>
        <div className="gdocs__top">
          <h2 id="gdocs-title" className="acard__title">
            Documents
          </h2>
          <EditOnly>
          <label className="btn btn--secondary btn--sm nrow__pick" htmlFor="gdocs-file">
            <Icon name="upload" size={16} /> Upload
          </label>
          </EditOnly>
          <input
            id="gdocs-file"
            className="vh"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
            aria-label="Upload a document as GSP"
            onChange={(e) => {
              onUpload(e.target.files?.[0] ?? null);
              e.target.value = '';
            }}
          />
        </div>
        <div className="adtabs" role="tablist" aria-label="Documents by state" onKeyDown={onKey}>
          {DOC_TABS.map(([k, label]) => (
            <button key={k} id={`gdtab-${k}`} type="button" role="tab" aria-selected={tab === k} aria-controls="gdocs-list" tabIndex={tab === k ? 0 : -1} className={`adtab ${tab === k ? 'is-on' : ''}`} onClick={() => setTab(k)}>
              {label}
              <span className="adtab__n num">{count[k]}</span>
            </button>
          ))}
        </div>
        <div id="gdocs-list" className="adocs__body" role="tabpanel" aria-labelledby={`gdtab-${tab}`}>
          {empty && (
            <p className="adocs__empty">
              {tab === 'review'
                ? 'Nothing to review. What the RP sends comes here first.'
                : tab === 'rp'
                  ? 'Nothing with the RP. To ask for something, use Request document or Request conditions in the chat.'
                  : tab === 'approved'
                    ? 'Nothing verified yet.'
                    : tab === 'conditions'
                      ? 'No conditions. When an offer has conditions, send them to the RP with Request conditions in the chat.'
                      : 'No documents yet.'}
            </p>
          )}

          {tab === 'conditions' && views.length > 0 && (
            <div className="condcards">
              {views.map((v) => (
                <CondCard key={v.id} v={v} onOpen={onCond} />
              ))}
            </div>
          )}

          {show('review') && pending.length > 0 && (
            <ul className="gdocs__review" aria-label="To review">
              {pending.map((r) => (
                <li key={r.key} className="grow">
                  <span className="adoc__icon" aria-hidden="true">
                    <Icon name="file" size={18} />
                  </span>
                  <span className="adoc__t">
                    <span className="adoc__name">
                      {r.name} {r.need !== 'later' && needTag(r.need)}
                    </span>
                    <span className="adoc__file">
                      {r.file} · {whereFrom(r, s)}
                      {r.at ? `, ${shortDate(new Date(r.at))}` : ''}
                    </span>
                  </span>
                  <span className="greview__acts">
                    <Button size="sm" variant="ghost" iconLeft={<Icon name="eye" size={16} />} aria-label={`Preview the ${r.name.toLowerCase()}`} onClick={() => preview(r)}>
                      Preview
                    </Button>
                    <EditOnly>
                    <Button size="sm" variant="secondary" aria-label={`Reject the ${r.name.toLowerCase()}`} onClick={() => onReject(r, order)}>
                      Reject
                    </Button>
                    <Button size="sm" iconLeft={<Icon name="check" size={16} strokeWidth={2.4} />} aria-label={`Accept the ${r.name.toLowerCase()}`} onClick={() => onAccept(r)}>
                      Accept
                    </Button>
                    </EditOnly>
                  </span>
                </li>
              ))}
            </ul>
          )}

          {show('rp') && needs.length > 0 && (
            <ul className="aneeds__list" aria-label="With RP">
              {needs.map((n) => (
                <NeedRow key={n.id} n={n} met={needMet(n, s)} onView={onCond} />
              ))}
            </ul>
          )}
          {show('rp') && missing.length + notSent.length > 0 && (
            <ul className="adocs__list">
              {missing.map((l) => (
                <li key={l.key} className="adoc">
                  <span className="adoc__icon adoc__icon--missing" aria-hidden="true">
                    <Icon name="upload" size={18} />
                  </span>
                  <span className="adoc__t">
                    <span className="adoc__name">
                      {l.name} {needTag(l.need)}
                    </span>
                    <span className="adoc__file">Not uploaded yet · {l.what}</span>
                  </span>
                  <EditOnly>
                  <Button variant="secondary" size="sm" iconLeft={<Icon name="chat" size={16} />} onClick={() => onRequest(l.name, `${c.uni.name} asks for it with the application.`)} aria-label={`Request the ${l.name.toLowerCase()} from the RP`}>
                    Request
                  </Button>
                  </EditOnly>
                </li>
              ))}
              {notSent.map((r) => (
                <DocRow key={r.key} r={r} s={s} onPreview={preview} />
              ))}
            </ul>
          )}

          {show('approved') && approved.length > 0 && (
            <ul className="adocs__list">
              {approved.map((r) => (
                <DocRow key={r.key} r={r} s={s} onPreview={preview} />
              ))}
            </ul>
          )}

          {tab === 'all' && byGsp.length > 0 && (
            <>
              <h3 className="adocs__k">By GSP</h3>
              <ul className="adocs__list">
                {byGsp.map((f) => (
                  <li key={f.file + f.at} className="adoc">
                    <span className="adoc__icon adoc__icon--uni" aria-hidden="true">
                      <Icon name="file" size={18} />
                    </span>
                    <span className="adoc__t">
                      <span className="adoc__name">{f.name}</span>
                      <span className="adoc__file">
                        {f.file} · {f.from === 'uni' ? 'from the university' : f.via === 'chat' ? 'shared in the chat' : 'uploaded by GSP'}
                      </span>
                    </span>
                    <DocButtons d={{ name: f.name, file: f.file }} s={s} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

/** GSP · Finance's Documents (Jovial, 18 Nov): what GSP or the university added (offer letters, CoE / CAS / I-20, visa letters…). */
function GspDocs({ a, s }: { a: Application; s: Student }) {
  const commFiles = useCommFiles(a.id);
  const byGsp = [...a.files.filter((f) => f.from !== 'you'), ...commFiles].sort((x, y) => y.at - x.at);
  return (
    <div className="adocs">
      <section className="card acard adocs__card" aria-labelledby="gspdocs-title">
        <h2 id="gspdocs-title" className="acard__title">
          Documents
        </h2>
        <p className="adocs__empty">{byGsp.length ? 'The documents GSP or the university added to this application.' : 'GSP hasn’t added any documents to this application yet.'}</p>
        {byGsp.length > 0 && (
          <ul className="adocs__list">
            {byGsp.map((f) => (
              <li key={f.file + f.at} className="adoc">
                <span className="adoc__icon adoc__icon--uni" aria-hidden="true">
                  <Icon name="file" size={18} />
                </span>
                <span className="adoc__t">
                  <span className="adoc__name">{f.name}</span>
                  <span className="adoc__file">
                    {f.file} · {f.from === 'uni' ? 'from the university' : f.via === 'chat' ? 'shared in the chat' : 'uploaded by GSP'}
                  </span>
                </span>
                <DocButtons d={{ name: f.name, file: f.file }} s={s} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ---------- activity ---------- */

const WHO: Record<string, [string, IconName]> = { you: ['RP', 'user'], gsp: ['GSP', 'shield'], uni: ['University', 'building'], ai: ['GSP Assist', 'chat'], system: ['Automatic', 'refresh'] };

function Activity({ a, agency }: { a: Application; agency: string }) {
  const reduce = useReducedMotion();
  const list = [...a.history].sort((x, y) => y.at - x.at);
  return (
    <section className="card acard" aria-labelledby="aact-title">
      <h2 id="aact-title" className="acard__title">
        What has happened
      </h2>
      <p className="acard__text">Every step, including the automatic ones, with who or what did it.</p>
      <ol className="aact">
        {list.map((e, i) => (
          <motion.li
            key={e.at + e.text}
            className={`aact__item aact__item--${e.who}`}
            initial={reduce ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease, delay: Math.min(i, 8) * 0.03 }}
          >
            <span className="aact__icon" aria-hidden="true">
              {e.who === 'ai' ? <AssistMark size={16} /> : <Icon name={WHO[e.who][1]} size={16} />}
            </span>
            <span className="aact__t">
              <span className="aact__text">{e.text}</span>
              <span className="aact__meta">
                {e.by ? (e.who === 'you' ? `${e.by}, ${agency}` : e.by) : e.who === 'you' ? agency : WHO[e.who][0]} · {shortDate(new Date(e.at))}, {new Date(e.at).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })}
              </span>
            </span>
          </motion.li>
        ))}
      </ol>
    </section>
  );
}

/* ---------- withdrawing ---------- */

// Jovial, 18 Nov: the Student withdrawn reasons from Admin's Closing reasons, then Other
const withdrawReasons = () => [...(cfgState().closeReasons.find((x) => x.kind === 'Student withdrawn')?.reasons ?? []), OTHER_REASON];

function WithdrawDialog({ open, a, s, agency, onCancel, onConfirm }: { open: boolean; a: Application; s: Student; agency: string; onCancel: () => void; onConfirm: (reason: string) => void }) {
  const reasons = withdrawReasons();
  const [reason, setReason] = useState(reasons[0]);
  const c = courseOf(a);
  return (
    <ConfirmDialog open={open} title={`Withdraw ${s.first}’s application to ${c.uni.name}?`} confirm="Withdraw" cancel="Keep it" onCancel={onCancel} onConfirm={() => onConfirm(reason)}>
      <p>Tell {c.uni.name} by mail; the application closes here and for {agency}, with the reason. {s.first}’s documents stay on the profile for other applications.</p>
      <fieldset className="wreasons">
        <legend className="wreasons__legend">Why?</legend>
        {reasons.map((r) => (
          <label key={r} className="wreason">
            <input type="radio" name="wreason" value={r} checked={reason === r} onChange={() => setReason(r)} />
            <span>{r}</span>
          </label>
        ))}
      </fieldset>
    </ConfirmDialog>
  );
}

/**
 * Key details' Allocated to (Jovial, 19 Nov: a major miss): the person at GSP the application's tasks go to, and their
 * queue. 8 Dec (Jovial, R524): anyone can reassign it to anyone in any Admissions queue (grouped by queue, its own
 * first); someone in another queue takes it into that queue. Why is optional. Every open task of the application
 * moves, and so do the ones the rules make for it later (Application.officer).
 */
export function AppAllocatedRow({ a, me, update, log, say, readOnly = false }: { a: Application; me: string; update: (fn: (x: Application) => Application) => void; log: (text: string) => void; say: (m: string) => void; readOnly?: boolean }) {
  const all = useAppList();
  const apps = useMemo(() => (all.some((x) => x.id === a.id) ? all.map((x) => (x.id === a.id ? a : x)) : [...all, a]), [all, a]);
  const al = useMemo(() => allocationOf(a, apps), [a, apps]);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState('');
  const [why, setWhy] = useState('');
  const [tried, setTried] = useState(false);
  if (!al) return null;
  const canEdit = !readOnly;
  const groups = [...applicationQueues()].sort((x, y) => Number(x.name !== al.queue) - Number(y.name !== al.queue));
  const [qid, to] = pick ? (pick.split('|') as [string, string]) : ['', ''];
  const target = groups.find((g) => g.id === qid);
  const err = { to: !pick ? 'Choose who it goes to.' : to === al.to && target?.name === al.queue ? 'It’s already with them.' : null };
  const label = (p: string, q: string) => p + (q === al.queue && p === al.leader ? ' (leader)' : '') + (p === me ? ' (you)' : '');
  return (
    <>
      {/* Jovial, 15 Dec 10:13: the queue is its own row */}
      <Row k="Queue" v={al.queue} />
      <Row
        k="Allocated to"
        v={
          <span>
            {al.to || 'Not assigned yet'}
            {canEdit && (
              <button type="button" className="icon-btn" aria-label="Reassign the application" onClick={() => (setPick(''), setWhy(''), setTried(false), setOpen(true))}>
                <Icon name="edit" size={14} />
              </button>
            )}
          </span>
        }
      />
      {open && (
        <Sheet
          open
          onClose={() => setOpen(false)}
          center
          className="iform"
          title="Reassign the application"
          sub={`${a.id} is with ${al.to || 'no one yet'} in ${al.queue}. ${al.open === 1 ? 'Its open task moves' : al.open ? `Its ${al.open} open tasks move` : 'Its next tasks go'} to the person you choose, and so do the tasks that come later.`}
          footer={
            <div className="asf">
              <div className="asf__acts">
                <Button variant="secondary" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    setTried(true);
                    if (err.to || !target) return;
                    const moves = target.name !== al.queue;
                    update((x) => ({ ...x, officer: to, ...(moves ? { queue: target.id } : {}) }));
                    log(reassignLine(al, to, why, target.name));
                    say(`${a.id} is now with ${to}${moves ? ` in ${target.name}` : ''}.`);
                    setOpen(false);
                  }}
                >
                  Reassign
                </Button>
              </div>
            </div>
          }
        >
          <div className="iform__grid">
            <Field id="aal-to" label="Reassign to" required error={tried ? err.to : null} hint="Anyone who works applications. Someone in another queue takes the application into their queue.">
              <SelectInput id="aal-to" value={pick} placeholder="Choose a person" invalid={tried && !!err.to} onChange={(e) => setPick(e.target.value)}>
                {groups.map((g) => (
                  <optgroup key={g.id} label={g.name === al.queue ? `${g.name} (its queue)` : g.name}>
                    {g.people.map((p) => (
                      <option key={`${g.id}|${p}`} value={`${g.id}|${p}`} disabled={p === al.to && g.name === al.queue}>
                        {label(p, g.name)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </SelectInput>
            </Field>
            <Field id="aal-why" label="Why (optional)" className="iform__wide">
              <TextInput id="aal-why" value={why} onChange={(e) => setWhy(e.target.value)} />
            </Field>
          </div>
        </Sheet>
      )}
    </>
  );
}

/** Key details' Application BDM (R152): set when the application is made. 8 Dec (Jovial, R525): any GSP user who sees the
 * application can change it (not the View Only role), with no reason needed; the change is logged. */
export function AppBdmRow({ a, who, canEdit, update, log, say }: { a: Application; who?: { counsellor?: string; country?: string }; canEdit: boolean; update: (fn: (x: Application) => Application) => void; log: (text: string) => void; say: (m: string) => void }) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState('');
  const [why, setWhy] = useState('');
  const [tried, setTried] = useState(false);
  const now = appBdmOf(a, who);
  const bdms = [...new Set(sampleUsers().filter((u) => u.role === 'Recruitment').map((u) => u.name))].sort();
  const err = { to: !to ? 'Choose the BDM.' : to === now ? 'It already counts for this BDM.' : null, why: null as string | null };
  return (
    <>
      <Row
        k="Application BDM"
        v={
          <span>
            {now || '—'}
            {canEdit && (
              <button type="button" className="icon-btn" aria-label="Change the application BDM" onClick={() => (setTo(now), setWhy(''), setTried(false), setOpen(true))}>
                <Icon name="edit" size={14} />
              </button>
            )}
          </span>
        }
      />
      {open && (
        <Sheet
          open
          onClose={() => setOpen(false)}
          center
          className="iform"
          title="Application BDM"
          sub={`${a.id}: the BDM this application counts for on the dashboards and targets`}
          footer={
            <div className="asf">
              <div className="asf__acts">
                <Button variant="secondary" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    setTried(true);
                    if (err.to || err.why) return;
                    update((x) => ({ ...x, bdm: to }));
                    log(`Application BDM changed from ${now || 'none'} to ${to}${why.trim() ? `: ${why.trim()}` : ''}`);
                    say(`${a.id} now counts for ${to}.`);
                    setOpen(false);
                  }}
                >
                  Save
                </Button>
              </div>
            </div>
          }
        >
          <div className="iform__grid">
            <Field id="abdm-to" label="BDM" required error={tried ? err.to : null}>
              <SelectInput id="abdm-to" value={to} placeholder="Choose the BDM" invalid={tried && !!err.to} onChange={(e) => setTo(e.target.value)}>
                {bdms.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field id="abdm-why" label="Why (optional)" className="iform__wide">
              <TextInput id="abdm-why" value={why} onChange={(e) => setWhy(e.target.value)} />
            </Field>
          </div>
        </Sheet>
      )}
    </>
  );
}
