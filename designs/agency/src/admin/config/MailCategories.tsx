import { useEffect, useState } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { MoreMenu } from '../../components/MoreMenu';
import { Field, SelectInput, TextInput, describedBy } from '../../components/forms';
import { removeMailTopic, saveMailTopics, topicUses, type MailTopic } from '../../data/mailbox';
import { useTopicStore } from '../../mailbox/topics';
import type { ConfigProps } from './ConfigPage';
import { Panel, useAsk } from './parts';

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

/**
 * Mail categories (Jovial, 3 Dec: "Admin › Emails gets category creation"): what a mail is about, picked on each mail in
 * every GSP role's Inbox and filtered by. The admin adds, renames, reorders and removes them. They're the portal's own
 * setting (`data/mailbox`; Jovial, 14 Dec: none from Outlook, and no suggestion: a person picks). Removing one that
 * mails carry asks what happens to them: another category, or none. Every change is logged.
 */
export function MailCategories({ change, say }: Pick<ConfigProps, 'change' | 'say'>) {
  const store = useTopicStore();
  const topics = store.topics;
  const [edit, setEdit] = useState<MailTopic | 'new' | null>(null);
  const [removing, setRemoving] = useState<MailTopic | null>(null);
  const [ask, asking] = useAsk();
  const log = (text: string) => change('Emails', text, (c) => c);
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= topics.length) return;
    const next = [...topics];
    [next[i], next[j]] = [next[j], next[i]];
    saveMailTopics(next);
    log(`Mail categories: moved ${topics[i].name} ${d < 0 ? 'up' : 'down'}, to number ${j + 1}`);
    say(`${topics[i].name} is now number ${j + 1}.`);
    // the moved row keeps the focus, so arrows can move it again
    window.setTimeout(() => document.getElementById(`mc-${d < 0 ? 'up' : 'down'}-${topics[i].id}`)?.focus(), 0);
  };
  const remove = (t: MailTopic) => {
    const n = topicUses(t.id, store);
    if (n) return setRemoving(t);
    ask({
      title: `Remove ${t.name}?`,
      confirm: 'Remove Category',
      body: 'No mail carries it. It’s no longer offered on mails or in the Inbox filter.',
      run: () => {
        removeMailTopic(t.id, '');
        log(`Mail categories: removed ${t.name}`);
        say(`${t.name} removed.`);
      },
    });
  };
  return (
    <>
      <Panel
        title="Mail Categories"
        note="What a mail is about, picked on each mail in every role’s Inbox and filtered by, in this order."
        action={
          <Button variant="secondary" iconLeft={<Icon name="plus" size={16} />} onClick={() => setEdit('new')}>
            Add Category
          </Button>
        }
        flush
      >
        {topics.length ? (
          <ol className="cfg__topics" aria-label="Mail categories">
            {topics.map((t, i) => {
              const n = topicUses(t.id, store);
              return (
                <li key={t.id} className="cfg__topic">
                  <span className="cfg__topic-n num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span className="cfg__topic-t">
                    <span className="cfg__topic-name">
                      <span className="cfg__strong">{t.name}</span>
                    </span>
                  </span>
                  <span className="cfg__topic-uses cfg__muted">{n ? plural(n, 'mail') : 'Not in use'}</span>
                  <span className="cfg__topic-acts">
                    <button type="button" id={`mc-up-${t.id}`} className="icon-btn cfg__topic-move" aria-label={`Move ${t.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                      <Icon name="chevronDown" size={16} style={{ transform: 'rotate(180deg)' }} />
                    </button>
                    <button type="button" id={`mc-down-${t.id}`} className="icon-btn cfg__topic-move" aria-label={`Move ${t.name} down`} disabled={i === topics.length - 1} onClick={() => move(i, 1)}>
                      <Icon name="chevronDown" size={16} />
                    </button>
                    <MoreMenu
                      id={`mc-m-${t.id}`}
                      label={`More for ${t.name}`}
                      items={[
                        { id: 'edit', label: 'Rename Category', icon: 'edit', onPick: () => setEdit(t) },
                        { id: 'remove', label: 'Remove Category', icon: 'trash', danger: true, onPick: () => remove(t) },
                      ]}
                    />
                  </span>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="cfg__empty">No categories yet. Add one, and every role’s Inbox offers it.</p>
        )}
      </Panel>
      {asking}
      <TopicDialog
        open={!!edit}
        topic={edit === 'new' ? null : edit}
        topics={topics}
        onClose={() => setEdit(null)}
        onSave={(x) => {
          const was = topics.find((y) => y.id === x.id);
          if (!was) {
            saveMailTopics([...topics, x]);
            log(`Mail categories: added ${x.name}`);
            say(`${x.name} added. Every role’s Inbox offers it now.`);
          } else {
            saveMailTopics(topics.map((y) => (y.id === x.id ? x : y)));
            if (was.name !== x.name) log(`Mail categories: renamed ${was.name} to ${x.name}`);
            say(`${x.name} saved.`);
          }
          setEdit(null);
        }}
      />
      <RemoveDialog
        topic={removing}
        topics={topics}
        uses={removing ? topicUses(removing.id, store) : 0}
        onClose={() => setRemoving(null)}
        onRemove={(to) => {
          const t = removing!;
          const n = topicUses(t.id, store);
          const toName = topics.find((x) => x.id === to)?.name;
          removeMailTopic(t.id, to);
          log(`Mail categories: removed ${t.name}; its ${plural(n, 'mail')} ${toName ? `moved to ${toName}` : 'left without a category'}`);
          say(`${t.name} removed. ${toName ? `Its ${plural(n, 'mail')} ${n === 1 ? 'is' : 'are'} in ${toName} now.` : `${n === 1 ? 'Its mail has' : `Its ${n} mails have`} no category now.`}`);
          setRemoving(null);
        }}
      />
    </>
  );
}

/** Add a category, or rename one. */
function TopicDialog({ open, topic, topics, onClose, onSave }: { open: boolean; topic: MailTopic | null; topics: MailTopic[]; onClose: () => void; onSave: (t: MailTopic) => void }) {
  const [name, setName] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!open) return;
    setName(topic?.name ?? '');
    setTried(false);
  }, [open, topic?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const nm = name.trim();
  const err = {
    name: nm.length < 2 ? 'Name the category, like: Scholarship.' : topics.some((x) => x.id !== topic?.id && x.name.toLowerCase() === nm.toLowerCase()) ? 'There’s already a category with this name.' : null,
  };
  const show = (k: keyof typeof err) => (tried ? err[k] : null);
  const save = () => {
    setTried(true);
    if (err.name) return;
    onSave({ id: topic?.id ?? `t-${Date.now().toString(36)}`, name: nm });
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="iform cfg__sheet"
      title={topic ? 'Rename Category' : 'Add Category'}
      sub={topic ? topic.name : 'Every role’s Inbox offers it once it’s added.'}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={save}>{topic ? 'Save Changes' : 'Add Category'}</Button>
          </div>
        </div>
      }
    >
      <form
        className="cfg__form"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field id="mc-name" label="Name" required error={show('name')}>
          <TextInput id="mc-name" value={name} invalid={!!show('name')} placeholder="Like: Scholarship" aria-describedby={describedBy('mc-name', show('name'))} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <button type="submit" className="vh" tabIndex={-1}>
          Save
        </button>
      </form>
    </Sheet>
  );
}

/** Removing a category mails carry: move them to another, or leave them without one. */
function RemoveDialog({ topic, topics, uses, onClose, onRemove }: { topic: MailTopic | null; topics: MailTopic[]; uses: number; onClose: () => void; onRemove: (to: string) => void }) {
  const others = topics.filter((x) => x.id !== topic?.id);
  const [how, setHow] = useState<'move' | 'none'>('move');
  const [to, setTo] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!topic) return;
    setHow(others.length ? 'move' : 'none');
    setTo('');
    setTried(false);
  }, [topic?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const err = how === 'move' && !to ? 'Choose the category they move to.' : null;
  return (
    <Sheet
      open={!!topic}
      onClose={onClose}
      center
      className="iform cfg__sheet"
      title={`Remove ${topic?.name ?? ''}?`}
      sub={`${plural(uses, 'mail carries', 'mails carry')} it. What happens to ${uses === 1 ? 'it' : 'them'}?`}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Keep
            </Button>
            <Button
              onClick={() => {
                setTried(true);
                if (!err) onRemove(how === 'move' ? to : '');
              }}
            >
              Remove Category
            </Button>
          </div>
        </div>
      }
    >
      <div className="cfg__form">
        <div className="cfg__choices" role="radiogroup" aria-label={`What happens to the mails in ${topic?.name ?? ''}`}>
          {others.length > 0 && (
            <label className={`cfg__choice ${how === 'move' ? 'is-on' : ''}`}>
              <input type="radio" name="mc-how" checked={how === 'move'} onChange={() => setHow('move')} />
              <span className="cfg__choice-t">
                <span className="cfg__strong">Move them to another category</span>
                <span className="cfg__sub">They keep a category, so the Inbox filter still finds them.</span>
              </span>
            </label>
          )}
          <label className={`cfg__choice ${how === 'none' ? 'is-on' : ''}`}>
            <input type="radio" name="mc-how" checked={how === 'none'} onChange={() => setHow('none')} />
            <span className="cfg__choice-t">
              <span className="cfg__strong">Leave them without a category</span>
              <span className="cfg__sub">They show under No category yet, for someone to pick one.</span>
            </span>
          </label>
        </div>
        {how === 'move' && (
          <Field id="mc-to" label="Move them to" required error={tried ? err : null}>
            <SelectInput id="mc-to" value={to} placeholder="Choose a category" invalid={tried && !!err} onChange={(e) => setTo(e.target.value)}>
              {others.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </SelectInput>
          </Field>
        )}
      </div>
    </Sheet>
  );
}
