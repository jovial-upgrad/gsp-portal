import { createContext, useContext, useState, useSyncExternalStore } from 'react';
import { Icon } from '../components/Icon';
import { shortDate } from '../data/dates';
import { appsOf, groupOf, liveTopic, messagesOf, summaryOf, type BoxMail, type Mailbox } from '../data/mailbox';
import { useTopicStore } from './topics';
import './mailbox.css';

/**
 * Jovial with Finance, 2 Dec: mail from GSP's shared inboxes linked to an application (one mail can be linked to
 * several, such as a group invoice) shows on each of those applications, under Mail. The portal hands its mailbox down;
 * the application reads the mail linked to it.
 */
export const MailboxContext = createContext<Mailbox | null>(null);

const when = (t: number) => shortDate(new Date(t));

/**
 * S18 (QA, 2 Dec): a link is kept on the mail, not in one person's view of it, so a mail Finance links shows on the
 * application in every role, whichever inboxes that role has connected. Each Inbox publishes the links its mail
 * carries; an application reads them with its own role's mailbox.
 */
let shared: Record<string, BoxMail> = {};
const subs = new Set<() => void>();
export function publishLinks(mails: BoxMail[]) {
  let next: Record<string, BoxMail> | null = null;
  for (const m of mails) {
    const had = shared[m.id];
    if (had === m || (!had && !appsOf(m).length)) continue;
    if (had && appsOf(had).join() === appsOf(m).join() && had.topic === m.topic) continue;
    next ??= { ...shared };
    next[m.id] = m;
  }
  if (!next) return;
  shared = next;
  subs.forEach((f) => f());
}
const useShared = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => shared);

/** The mail from GSP's inboxes linked to an application, newest first: this role's own, and the ones other roles linked. */
export function useLinkedMails(appId: string) {
  const box = useContext(MailboxContext);
  const all = useShared();
  if (!box) return [];
  const mine = new Map(box.mails.map((m) => [m.id, m]));
  const list = [...box.mails, ...Object.values(all).filter((m) => !mine.has(m.id))];
  return list.filter((m) => m.folder !== 'draft' && appsOf(m).includes(appId)).sort((a, b) => b.at - a.at);
}

export function LinkedMail({ appId, bare }: { appId: string; /** Without its own heading (inside a Mail card that has one). */ bare?: boolean }) {
  const box = useContext(MailboxContext);
  const [open, setOpen] = useState<string | null>(null);
  const mails = useLinkedMails(appId);
  const tstore = useTopicStore();
  if (!box) return null;
  const topics = tstore.topics;
  if (!mails.length) return null;
  return (
    <section className="lmail" aria-labelledby={bare ? 'lmail-card-t' : `lmail-${appId}`}>
      {!bare && (
      <div className="lmail__head">
        <h3 id={`lmail-${appId}`} className="lmail__t">
          From GSP’s inboxes
        </h3>
        <span className="lmail__n num">{mails.length}</span>
      </div>
      )}
      <ul className="lmail__list">
        {mails.map((m) => {
          const topic = topics.find((x) => x.id === liveTopic(m.topic, tstore))?.name;
          const others = appsOf(m).filter((x) => x !== appId);
          const isOpen = open === m.id;
          const msgs = messagesOf(m);
          const last = msgs[msgs.length - 1];
          return (
            <li key={m.id} className={`lmail__item ${isOpen ? 'is-open' : ''}`}>
              <button type="button" className="lmail__row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : m.id)}>
                <span className="lmail__main">
                  <span className="lmail__subj">{m.subject}</span>
                  <span className="lmail__meta">
                    {last.from.name} · {groupOf(m.group)?.name} · {when(m.at)}
                  </span>
                </span>
                <span className="lmail__tags">
                  {topic && (
                    <span className="mbx__tag mbx__tag--topic">
                      <Icon name="tag" size={13} />
                      {topic}
                    </span>
                  )}
                  {others.length > 0 && <span className="mbx__tag" title={others.join(', ')}>{others.length === 1 ? `Also ${others[0]}` : `Also ${others.length} more`}</span>}
                  <Icon name="chevronDown" size={16} />
                </span>
              </button>
              {isOpen && (
                <div className="lmail__body">
                  <ul className="lmail__sum">
                    {summaryOf(m).map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                  <p className="lmail__text">{last.body}</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * S18 (QA, 2 Dec): Mail on an application for a role that has the Inbox but not the university's mail desk (GSP ·
 * Finance, GSP · RP Ops): the mail from GSP's inboxes linked to it, so a mail linked from the Inbox can be found again
 * on the application.
 */
export function LinkedMailCard({ a }: { a: { id: string } }) {
  const n = useLinkedMails(a.id).length;
  return (
    <section className="card gmail" aria-labelledby="lmail-card-t">
      <header className="gmail__head">
        <div>
          <h2 id="lmail-card-t" className="acard__title">
            Mail
          </h2>
          <p className="acard__text">From GSP’s inboxes, linked to this application{n ? ` · ${n === 1 ? '1 mail' : `${n} mails`}` : ''}</p>
        </div>
      </header>
      {n ? (
        <LinkedMail appId={a.id} bare />
      ) : (
        <div className="gmail__empty">
          <span className="gmail__empty-ic" aria-hidden="true">
            <Icon name="mail" size={22} />
          </span>
          <p className="gmail__empty-t">No mail linked yet</p>
          <p className="acard__text">Link a mail to this application from the Inbox, and it shows here.</p>
        </div>
      )}
    </section>
  );
}
