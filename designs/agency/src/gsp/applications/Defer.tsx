import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Sheet, SheetCancel } from '../../components/Sheet';
import { useDirty } from '../../components/useDirty';
import { Button } from '../../components/Button';
import { Icon, type IconName } from '../../components/Icon';
import { Field, SelectInput, TextInput } from '../../components/forms';
import { OTHER_REASON } from '../../admin/data/config';
import { cfgState } from '../../admin/data/cfg';
import { DEFER_KIND, DEFER_RESTART, STAGES, STATUS, courseOf, deferIntakes, destOf, type Application } from '../../data/applications';
import { shortDate } from '../../data/dates';
import type { Student } from '../../data/students';
import './defer.css';

const ease = [0.22, 1, 0.36, 1] as const;

/**
 * Defer (Q10, Jovial, 2 Dec): once an application is with the university, its intake isn't edited. GSP picks the new
 * intake (the course's later ones, never typed) and why (Admin's closing reasons for Deferred, or Other in words),
 * and sees what will happen before it does: this application closes as Deferred and stays as history, a linked copy
 * starts for the new intake where the university's new offer comes from, commission follows the copy, and the RP is
 * told. One decision, one click, nothing to tidy up after.
 */
export function DeferSheet({
  open,
  a,
  s,
  agency,
  nextId,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  a: Application;
  s: Student;
  agency: string;
  /** The ID the copy will get, shown before it's made. */
  nextId: string;
  onCancel: () => void;
  onConfirm: (p: { intake: string; reason: string }) => void;
}) {
  const c = courseOf(a);
  const intakes = deferIntakes(a);
  const reasons = [...(cfgState().closeReasons.find((x) => x.kind === DEFER_KIND)?.reasons ?? []), OTHER_REASON];
  const [intake, setIntake] = useState('');
  const [why, setWhy] = useState('');
  const [other, setOther] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!open) return;
    setIntake(intakes[0]?.month ?? '');
    setWhy('');
    setOther('');
    setTried(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  // QA r3b (N5): closing with a reason or another intake picked asks first
  const dirty = useDirty(open, { intake, why, other });
  const reason = why === OTHER_REASON ? other.trim() : why;
  const whyErr = !why ? 'Choose why it’s deferred.' : why === OTHER_REASON && !other.trim() ? 'Say why, in a few words.' : '';
  const go = () => {
    setTried(true);
    if (!intake || whyErr) return;
    onConfirm({ intake, reason });
  };
  // 2 Dec: the stage, then its entry status (Submitted to university, With the university)
  const restart = `${STAGES[STATUS[DEFER_RESTART].stage]} (${STATUS[DEFER_RESTART].text(destOf(a))})`;
  const steps: { icon: IconName; title: string; text: string }[] = intake
    ? [
        { icon: 'archive' as IconName, title: `${a.id} closes as Deferred`, text: `It stays as history, with its documents, chat and Logs.` },
        { icon: 'plus' as IconName, title: `${nextId} starts for ${intake}`, text: `At ${restart}, with ${s.first}’s documents, key details and ${agency} carried over. The university sends a new offer and confirmation letter.` },
        { icon: 'wallet' as IconName, title: 'Commission follows the new intake', text: `Lines on ${a.id} that aren’t invoiced stop; ${nextId} gets its own estimate from its start date.` },
        { icon: 'mail' as IconName, title: `${agency} is told`, text: 'Both applications link to each other, so everyone sees the chain.' },
      ]
    : [];
  return (
    <Sheet
      open={open}
      onClose={onCancel}
      dirty={dirty}
      center
      className="defer"
      title={`Defer ${s.first}’s application`}
      sub={`${c.name}, ${c.uni.name}. Now the ${a.intake} intake.`}
      footer={
        <div className="asf">
          <p className="asf__note">The change goes into Logs on both applications.</p>
          <div className="asf__acts">
            <SheetCancel />
            <Button onClick={go} disabled={!intakes.length}>
              {intake ? `Defer to ${intake}` : 'Defer'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="defer__form">
        <section className="defer__part" aria-labelledby="defer-intake-l">
          <h3 className="defer__h" id="defer-intake-l">
            New intake
          </h3>
          {intakes.length ? (
            <div className="naintakes" role="radiogroup" aria-labelledby="defer-intake-l">
              {intakes.map((i) => {
                const on = intake === i.month;
                return (
                  <label key={i.month} className={`naintake ${on ? 'is-on' : ''}`}>
                    <input type="radio" name="defer-intake" value={i.month} checked={on} onChange={() => setIntake(i.month)} />
                    <span className="naintake__ic" aria-hidden="true">
                      <Icon name="calendar" size={18} />
                    </span>
                    <span className="naintake__t">
                      <span className="naintake__m">{i.month}</span>
                      <span className="naintake__s">{i.status === 'likely' ? 'Likely to open' : `Applications close ${shortDate(new Date(i.deadline))}`}</span>
                    </span>
                    {on && (
                      <span className="naintake__tick" aria-hidden="true">
                        <Icon name="check" size={12} strokeWidth={3} />
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          ) : (
            <p className="defer__none">
              <Icon name="calendar" size={18} />
              <span>
                {c.name} has no intake after {a.intake} yet. Once the Institution Team adds one to the course, it shows here.
              </span>
            </p>
          )}
        </section>

        {intakes.length > 0 && (
          <div className="iform__grid">
            <Field id="defer-why" label="Why" required error={tried && !why ? whyErr : null} className="iform__wide">
              <SelectInput id="defer-why" value={why} placeholder="Choose the reason" invalid={tried && !why} onChange={(e) => setWhy(e.target.value)}>
                {reasons.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </SelectInput>
            </Field>
            {why === OTHER_REASON && (
              <Field id="defer-why-other" label="In a few words" required error={tried && whyErr ? whyErr : null} className="iform__wide">
                <TextInput id="defer-why-other" value={other} invalid={tried && !!whyErr} onChange={(e) => setOther(e.target.value)} />
              </Field>
            )}
          </div>
        )}

        {steps.length > 0 && (
          <section className="defer__part" aria-labelledby="defer-what-l">
            <h3 className="defer__h" id="defer-what-l">
              What happens
            </h3>
            <ol className="defer__steps">
              {steps.map((x) => (
                <li key={x.title} className="defer__step">
                  <span className="defer__ic" aria-hidden="true">
                    <Icon name={x.icon} size={16} />
                  </span>
                  <span className="defer__st">
                    <span className="defer__stt">{x.title}</span>
                    <span className="defer__sts">{x.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </Sheet>
  );
}

/**
 * The chain, on both applications: a deferred one says which application it continues as; the copy says which one
 * it came from. Each opens the other.
 */
export function DeferBanner({ a, apps, onOpenApp }: { a: Application; apps: Pick<Application, 'id' | 'intake'>[]; onOpenApp?: (id: string) => void }) {
  const reduce = useReducedMotion();
  const to = a.deferredTo ? apps.find((x) => x.id === a.deferredTo) : undefined;
  const from = a.deferredFrom ? apps.find((x) => x.id === a.deferredFrom) : undefined;
  const link = to ?? from;
  if (!a.deferredTo && !a.deferredFrom) return null;
  const id = a.deferredTo ?? a.deferredFrom!;
  return (
    <AnimatePresence initial={false}>
      <motion.section
        key={`defer-${id}`}
        className="aneed aneed--calm defer-band"
        aria-label={a.deferredTo ? 'Deferred' : 'Deferred from an earlier intake'}
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease }}
      >
        <span className="aneed__mark" aria-hidden="true">
          <Icon name="calendar" size={20} />
        </span>
        <div className="aneed__t">
          {a.deferredTo ? (
            <>
              <p className="aneed__title">Deferred to {to?.intake ?? 'a later intake'}</p>
              <p className="aneed__text">
                {a.end?.reason ? `${a.end.reason}. ` : ''}
                {a.end ? `Deferred on ${shortDate(new Date(a.end.at))}. ` : ''}It continues as <span className="num">{a.deferredTo}</span>.
              </p>
            </>
          ) : (
            <>
              <p className="aneed__title">Deferred from {from?.intake ?? 'an earlier intake'}</p>
              <p className="aneed__text">
                This application continues <span className="num">{a.deferredFrom}</span> for the {a.intake} intake. The university sends a new offer and confirmation letter for it.
              </p>
            </>
          )}
        </div>
        {link && onOpenApp && (
          <span className="defer-band__act">
            <Button variant="secondary" onClick={() => onOpenApp(link.id)}>
              Open {link.id}
            </Button>
          </span>
        )}
      </motion.section>
    </AnimatePresence>
  );
}

/**
 * S17 (QA, 2 Dec): a deferred application is history. Where its chat would take a message, it says where the
 * conversation goes on, and opens the copy.
 */
export function DeferredFoot({ a, onOpenApp }: { a: Application; onOpenApp?: (id: string) => void }) {
  if (!a.deferredTo) return null;
  return (
    <div className="defer-foot" role="note">
      <Icon name="archive" size={18} />
      <p className="defer-foot__t">
        Deferred and closed. The conversation goes on in <span className="num">{a.deferredTo}</span>.
      </p>
      {onOpenApp && (
        <Button size="sm" variant="secondary" onClick={() => onOpenApp(a.deferredTo!)}>
          Open {a.deferredTo}
        </Button>
      )}
    </div>
  );
}
