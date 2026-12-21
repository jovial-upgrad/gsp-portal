import { typeOf } from './lines';
/**
 * Finance's worklists (Jovial with the commissions team, 2 Dec): what used to be Commission lines' To do tab, now worked
 * from a task in My work. Each list is read from the lines as the engine works them out, can be narrowed to the task's
 * university or RP, and carries its own actions (Fix in Setup, Accept or Send back an RP's invoice, a debit note).
 */
import { useEffect, useState } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { Field } from '../../components/forms';
import { PreviewSheet, downloadDoc } from '../../components/DocView';
import { useAsk } from '../../institution/records/parts';
import { todayIso } from '../../institution/data/records';
import { InvoiceSheet, StatusPill, useCommNav, type SetupTab } from './parts';
import { addDays, rpPayWithin, sumBy, totalsText, type Result, type Tx } from './engine';
import { DateInput } from '../../components/DateInput';
import type { RpInvoice } from './model';
import { debitNote, type InvoiceDoc } from './invoice';
import { acceptRpInvoice, ctxRps, recordRepayment, rpName, sendBackRpInvoice, sendDebitNote, useComm } from './store';
import { EXCEPTIONS, TO_RECOVER, dayText, money, roundMoney, type Exc } from './model';
import { lineHref, setLineLink } from './lineLink';

/**
 * A line's ID as a link to its window (QA round 3, S9): `#line/<ID>`, the address every line has. Clicking it opens
 * Commission lines with that line's window on top; a new tab or a copied link opens the same.
 */
export function LineIdLink({ id }: { id: string }) {
  return (
    <a
      className="num wl-line"
      href={typeof window === 'undefined' ? `#line/${id}` : lineHref(id)}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        setLineLink(id);
      }}
    >
      {id}
      <span className="vh"> (open the line)</span>
    </a>
  );
}
/** Several line IDs, each a link, comma separated. */
export const LineIdLinks = ({ ids }: { ids: string[] }) => (
  <>
    {ids.map((id, i) => (
      <span key={id}>
        {i > 0 && ', '}
        <LineIdLink id={id} />
      </span>
    ))}
  </>
);

type Who = { name: string };
const fixIn = (type: string): SetupTab | null => (EXCEPTIONS.find((x) => x.type === type)?.fix as SetupTab | undefined) ?? null;

/** Lines that can't be priced safely, each with where to fix it. `only`: the applications to show. */
export function ExceptionList({ res, only, onOpenApp, canOpenApp }: { res: Result; only?: string[]; onOpenApp?: (id: string) => void; canOpenApp?: (id: string) => boolean }) {
  const nav = useCommNav();
  const xs: Exc[] = res.exceptions.filter((x) => !only || only.includes(x.app));
  if (!xs.length) return <p className="iempty">Nothing to fix: every line is priced.</p>;
  return (
    <ul className="clines__inv">
      {xs.map((x) => {
        const tab = fixIn(x.type);
        const l = res.byApp.get(x.app);
        return (
          <li key={`${x.app}-${x.type}`}>
            <Icon name="alert" size={18} />
            <span className="cinv__t">
              <span className="iw-strong">
                {x.type}
                {x.hold ? ' · held' : ''}
              </span>
              <span className="iw-sub">
                <span className="num">{x.app}</span>
                {l ? ` · ${l.student} · ${l.uniName}` : ''}: {x.text}
              </span>
            </span>
            <span className="cinv__acts">
              {tab && nav && (
                <Button variant="secondary" size="sm" onClick={() => nav.setup(tab, tab === 'terms' && l ? l.uni : undefined)}>
                  Fix in Setup
                </Button>
              )}
              {onOpenApp && (!canOpenApp || canOpenApp(x.app)) && (
                <Button variant="secondary" size="sm" onClick={() => onOpenApp(x.app)}>
                  Open application<span className="vh"> {x.app}</span>
                </Button>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** The invoices RPs uploaded for the lines GSP asked for: Preview, Accept or Send back. `rp`: one RP's only. */
/**
 * Jovial, 21 Dec (engineering walkthrough, R823): Approve asks for the payment due date: today plus the agreement's
 * Pay within days, editable. Its lines keep that date, and Overdue to pay reads it.
 */
export function ApproveRpSheet({ inv, res, onClose, onDone }: { inv: RpInvoice | null; res: Result; onClose: () => void; onDone: (i: RpInvoice, due: string) => void }) {
  const s = useComm();
  const first = inv ? inv.txs.map((id) => res.byId.get(id)).find((x): x is Tx => !!x) : undefined;
  const days = first ? rpPayWithin(s, first) : 0;
  const [due, setDue] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setDue(inv ? addDays(todayIso(), days) : '');
    setTried(false);
  }, [inv?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const err = !due ? 'Choose the payment due date.' : due < todayIso() ? 'It can’t be before today.' : null;
  const go = () => {
    setTried(true);
    if (err || !inv) return;
    onDone(inv, due);
  };
  return (
    <Sheet
      open={!!inv}
      onClose={onClose}
      center
      className="iform"
      title="Approve invoice"
      sub={inv ? `${rpName(inv.rp)}: ${inv.file.name}, ${inv.txs.length} ${inv.txs.length === 1 ? 'line' : 'lines'}` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={go}>Approve</Button>
        </>
      }
    >
      <div className="iform__grid">
        <Field id="crpa-due" label="Payment due date" required error={tried ? err : null} hint={`Today plus the agreement’s ${days} days to pay. The lines become Approved, to pay by this date, and the RP is told.`}>
          <DateInput id="crpa-due" value={due} invalid={tried && !!err} onChange={({ target: { value } }) => setDue(value)} />
        </Field>
      </div>
    </Sheet>
  );
}

export function InvoicesToCheck({ res, rp, who, say, onOpenApp, canOpenApp }: { res: Result; rp?: string; who: Who; say: (m: string) => void; onOpenApp?: (id: string) => void; canOpenApp?: (id: string) => boolean }) {
  const s = useComm();
  const { dialog } = useAsk();
  const [back, setBack] = useState<string | null>(null);
  const [approve, setApprove] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ name: string; file: string } | null>(null);
  const toCheck = s.rpInvoices.filter((i) => i.state === 'To check' && (!rp || i.rp === rp));
  return (
    <>
      {toCheck.length ? (
        <ul className="clines__inv">
          {toCheck.map((i) => {
            const txs = i.txs.map((id) => res.byId.get(id)).filter((x): x is Tx => !!x);
            return (
              <li key={i.id}>
                <Icon name="file" size={18} />
                <span className="cinv__t">
                  <span className="iw-strong">{i.file.name}</span>
                  <span className="iw-sub">
                    {rpName(i.rp)} · <LineIdLinks ids={txs.map((t) => t.id)} /> · {totalsText(sumBy(txs))} · sent {dayText(new Date(i.at).toISOString())}
                  </span>
                </span>
                <span className="cinv__acts">
                  <Button variant="secondary" size="sm" iconLeft={<Icon name="eye" size={16} />} onClick={() => setPreview({ name: `${rpName(i.rp)}: invoice`, file: i.file.name })}>
                    Preview<span className="vh"> {i.file.name}</span>
                  </Button>
                  <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} onClick={() => downloadDoc({ name: `${rpName(i.rp)}: invoice`, file: i.file.name })}>
                    Download<span className="vh"> {i.file.name}</span>
                  </Button>
                  {/* Suman, 18 Nov: check the student's details on the application before accepting */}
                  {onOpenApp &&
                    [...new Set(txs.map((t) => t.app))]
                      .filter((app) => !canOpenApp || canOpenApp(app))
                      .map((app) => (
                        <Button key={app} variant="secondary" size="sm" iconLeft={<Icon name="external" size={16} />} onClick={() => onOpenApp(app)}>
                          Open {app}
                        </Button>
                      ))}
                  <Button variant="secondary" size="sm" onClick={() => setBack(i.id)}>
                    Send back
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => setApprove(i.id)}
                  >
                    Approve
                  </Button>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="iempty">No invoices to check.</p>
      )}
      <SendBack
        open={!!back}
        file={s.rpInvoices.find((i) => i.id === back)?.file.name ?? ''}
        reasons={s.settings.sendBackReasons ?? []}
        onClose={() => setBack(null)}
        onSend={(reason) => {
          const i = s.rpInvoices.find((x) => x.id === back)!;
          sendBackRpInvoice(i.id, reason, who.name);
          say(`${i.file.name} sent back to ${rpName(i.rp)}.`);
          setBack(null);
        }}
      />
      <ApproveRpSheet
        inv={s.rpInvoices.find((i) => i.id === approve) ?? null}
        res={res}
        onClose={() => setApprove(null)}
        onDone={(i, due) => {
          acceptRpInvoice(i.id, who.name, due);
          say(`${i.file.name} approved: ${i.txs.length} ${i.txs.length === 1 ? 'line' : 'lines'} Approved, to pay by ${dayText(due)}.`);
          setApprove(null);
        }}
      />
      {preview && <PreviewSheet d={preview} open onClose={() => setPreview(null)} />}
      {dialog}
    </>
  );
}

/** Q118/Q125: recoveries with nothing to set them against for the Settings' days, by RP. */
export function chaseOf(res: Result, days: number, rp?: string) {
  return res.txs.filter((t) => t.side === 'rp' && t.status === TO_RECOVER && !!t.trigger && addDays(t.trigger, days) <= todayIso() && (!rp || t.rp === rp));
}

/** An RP's recoveries: those to chase with a debit note, and each one's Paid back once the RP repays. */
export function RecoveriesToChase({ res, rp, who, say }: { res: Result; rp?: string; who: Who; say: (m: string) => void }) {
  const s = useComm();
  const { ask, dialog } = useAsk();
  const [inv, setInv] = useState<InvoiceDoc | null>(null);
  const chaseDays = s.settings.recoveryChaseDays ?? 90;
  const toChase = chaseOf(res, chaseDays, rp);
  const rps = [...new Set(toChase.map((t) => t.rp))];
  return (
    <>
      {rps.length ? (
        <ul className="clines__inv">
          {rps.map((id) => {
            const txs = toChase.filter((t) => t.rp === id);
            const fresh = txs.filter((t) => !t.debitNote);
            const left = sumBy(txs.map((t) => ({ ...t, amount: -t.amount - (t.recovered ?? 0) })));
            const r = ctxRps().find((x) => x.id === id);
            return (
              <li key={id}>
                <Icon name="file" size={18} />
                <span className="cinv__t">
                  <span className="iw-strong">{rpName(id)}</span>
                  <span className="iw-sub">
                    {txs.map((t, n) => (
                      <span key={t.id}>
                        {n > 0 && ', '}
                        <LineIdLink id={t.id} />
                        {t.debitNote ? ` (debit note ${t.debitNote})` : ''}
                      </span>
                    ))}{' '}
                    · {totalsText(left)} to recover
                  </span>
                </span>
                <span className="cinv__acts">
                  {fresh.length > 0 && r && (
                    <Button
                      size="sm"
                      onClick={() =>
                        ask(
                          `Send ${rpName(id)} a debit note for ${fresh.length} ${fresh.length === 1 ? 'recovery' : 'recoveries'}?`,
                          'Send debit note',
                          <p>
                            {totalsText(sumBy(fresh.map((t) => ({ ...t, amount: -t.amount - (t.recovered ?? 0) }))))} to pay back. {rpName(id)} is told (N27) and can download it on its Commission page.
                          </p>,
                          () => {
                            const number = sendDebitNote(id, fresh.map((t) => t.id), who.name);
                            setInv(debitNote(s, r, number, fresh, todayIso()));
                            say(`Debit note ${number} sent to ${rpName(id)}.`);
                          },
                        )
                      }
                    >
                      Send debit note<span className="vh"> to {rpName(id)}</span>
                    </Button>
                  )}
                  {txs
                    .filter((t) => t.debitNote)
                    .map((t) => (
                      <Button
                        key={t.id}
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          ask(
                            `Record ${rpName(id)} paying back ${t.id}?`,
                            'Record repayment',
                            <p>
                              {money(-t.amount - (t.recovered ?? 0), t.currency)}, paid back today against debit note {t.debitNote}. The line becomes Recovered.
                            </p>,
                            () => (recordRepayment(id, t.id, roundMoney(-t.amount - (t.recovered ?? 0), t.currency), todayIso(), who.name), say(`${t.id} recorded as paid back.`)),
                          )
                        }
                      >
                        Paid back {t.id}
                      </Button>
                    ))}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="iempty">Nothing to chase yet: a recovery is chased after {chaseDays} days with nothing to set it against (Settings).</p>
      )}
      <InvoiceSheet doc={inv} onClose={() => setInv(null)} />
      {dialog}
    </>
  );
}

/** Lines, read only: what a task is about, at a glance, before opening Commission lines. */
export function LineList({ txs, empty = 'No lines.' }: { txs: Tx[]; empty?: string }) {
  if (!txs.length) return <p className="iempty">{empty}</p>;
  return (
    <ul className="wpl">
      {txs.map((t) => (
        <li key={t.id} className="wpl__row">
          <span className="wpl__main">
            <span className="iw-strong">
              <LineIdLink id={t.id} /> · {typeOf(t)}
            </span>
            <span className="iw-sub">
              {t.side === 'uni' ? t.uniName : t.rpName} · {t.student} · {t.app}
              {t.claimEnds ? (t.claimLapsed ? ` · invoice window ended ${dayText(t.claimEnds)}` : ` · invoice by ${dayText(t.claimEnds)}`) : ''}
            </span>
          </span>
          <span className="wpl__amt num">{money(t.amount, t.currency)}</span>
          <StatusPill s={t.status} />
        </li>
      ))}
    </ul>
  );
}

/** Send back an RP's invoice: a reason from Settings (Lav, 18 Nov); Other (or no list) asks for a few words. */
/** Send back an RP's invoice (Jovial, 8 Dec: free text only): a note in Finance's words, which the RP is shown as written. */
export function SendBack({ open, file, onClose, onSend }: { open: boolean; file: string; reasons?: string[]; onClose: () => void; onSend: (reason: string) => void }) {
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  useEffect(() => {
    setNote('');
    setTried(false);
  }, [open]);
  const go = () => {
    setTried(true);
    if (note.trim()) onSend(note.trim());
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="iform"
      title={`Send back ${file}`}
      sub="Its lines show Re-upload invoice, and the RP is shown your note."
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={go}>Send back</Button>
          </div>
        </div>
      }
    >
      <Field id="cback-reason" label="Note to the RP" required error={tried && !note.trim() ? 'Write what the RP needs to fix.' : null}>
        <div className="control iform__area">
          <textarea id="cback-reason" className="control__input" rows={4} value={note} placeholder="Like: the bank details don’t match your agreement; please send the invoice again with the account ending 4417." onChange={(e) => setNote(e.target.value)} />
        </div>
      </Field>
    </Sheet>
  );
}
