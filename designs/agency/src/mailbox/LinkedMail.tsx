import { createContext, useContext, useState } from 'react';
import { Icon } from '../components/Icon';
import { shortDate } from '../data/dates';
import { appsOf, groupOf, messagesOf, summaryOf, type Mailbox } from '../data/mailbox';
import './mailbox.css';

/**
 * Jovial with Finance, 2 Dec: mail from GSP's shared inboxes linked to an application (one mail can be linked to
 * several, such as a group invoice) shows on each of those applications, under Mail. The portal hands its mailbox down;
 * the application reads the mail linked to it.
 */
export const MailboxContext = createContext<Mailbox | null>(null);

const when = (t: number) => shortDate(new Date(t));

export function LinkedMail({ appId }: { appId: string }) {
  const box = useContext(MailboxContext);
  const [open, setOpen] = useState<string | null>(null);
  if (!box) return null;
  const topics = box.topics ?? [];
  const mails = box.mails.filter((m) => m.folder !== 'draft' && appsOf(m).includes(appId)).sort((a, b) => b.at - a.at);
  if (!mails.length) return null;
  return (
    <section className="lmail" aria-labelledby={`lmail-${appId}`}>
      <div className="lmail__head">
        <h3 id={`lmail-${appId}`} className="lmail__t">
          From GSP’s inboxes
        </h3>
        <span className="lmail__n num">{mails.length}</span>
      </div>
      <ul className="lmail__list">
        {mails.map((m) => {
          const topic = topics.find((x) => x.id === m.topic)?.name;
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
