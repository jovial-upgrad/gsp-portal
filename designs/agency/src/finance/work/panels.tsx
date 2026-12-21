/**
 * What a commission task's panel holds in My work (Jovial with the commissions team, 2 Dec): what the task is about,
 * read from the same lines its rule read, and the actions to work it there. The worklists that were on Commission lines'
 * To do (setup to fix, RP invoices to check, recoveries to chase) live in their tasks' panels; line work (invoice, chase,
 * request, pay) shows its lines and opens Commission lines filtered on them.
 */
import type { ReactNode } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import type { Application } from '../../data/applications';
import { agreementEndText, agreementOf, agreementState, type InstitutionPartner } from '../../institution/data/records';
import type { UniRec } from '../../institution/data/catalogue';
import { Pill } from '../../institution/records/parts';
import { saveFollowUp } from '../commission/store';
import { ACTION_FROM, INVOICE_ON, dayText } from '../commission/model';
import type { Student } from '../../data/students';
import { sumBy, totalsText, type Result, type Tx } from '../commission/engine';
import type { CommState, Side } from '../commission/model';
import { EXCEPTIONS } from '../commission/model';
import { commHits, commRuleOf, type CommRuleKey } from '../commission/work';
import { ExceptionList, InvoicesToCheck, LineList, RecoveriesToChase } from '../commission/Worklists';
import type { TaskPanel } from './MyWork';
import type { IwTask } from './data';

type Who = { name: string; email: string; role: string; region: string };
export type PanelCtx = {
  comm: CommState;
  apps: Application[];
  students: Student[];
  res: Result;
  who: Who;
  say: (m: string) => void;
  /** Commission lines, filtered on these lines' side, payers and statuses. */
  openLines: (side: Side, who: string[], statuses: string[]) => void;
  openApp: (id: string, tab?: 'chat' | 'commission') => void;
  /** The institution partner a university is under, on its agreement (a contract that ended, or not yet in force). */
  openUniIp?: (uni: string) => void;
  /** QA round 3 (S6): the institution partners and universities as the Institution Team keeps them. */
  db: { ips: InstitutionPartner[]; unis: UniRec[] };
  /** Whether the signed-in person leads this queue (queue settings): the lead clears an escalation. */
  leads: (queue: string) => boolean;
  /** Setup › University terms, on this university's terms (a new one when it has none). */
  openTerms: (uni: string) => void;
};

/** What each line rule's task is, in the panel's words. */
const LEAD: Partial<Record<CommRuleKey, string>> = {
  raise: 'Ready to invoice. Raise the invoice on Commission lines with the Xero invoice number.',
  chase: 'Invoiced and not paid in full. Chase the university, then record what comes in.',
  request: 'GSP has been paid for these. Ask the RP for its invoice.',
  pay: 'The RP’s invoice is approved. Pay it, then mark the lines paid.',
  window: 'Not invoiced yet, and their invoice window closes soon. Once it closes, the university can refuse them.',
  withdrew: 'The student withdrew before these lines’ dates, after they were invoiced. Nothing was credited automatically: check with the university, then raise a credit note on each line it won’t pay (open the line, then Credit note), or record the payment if it pays.',
  lapsed: 'Past the university’s invoice window and never invoiced: the university can refuse them. Adjust them in Xero, then mark each Not payable (open a line, then Mark not payable). If the university still takes the invoice, raise it instead.',
};

/** A fact list, label over value (the record pages' ifacts). */
const facts = (rows: ([string, ReactNode, string?, boolean?] | false)[]) => (
  <dl className="ifacts fw-facts">
    {rows.filter((r): r is [string, ReactNode, string?, boolean?] => !!r).map(([k, v, sub, bad]) => (
      <div key={k} className="ifacts__row">
        <dt>{k}</dt>
        <dd>
          {v}
          {sub && <span className={`ifacts__sub ${bad ? 'is-bad' : ''}`}>{sub}</span>}
        </dd>
      </div>
    ))}
  </dl>
);
const dateText = (iso?: string | null) => (iso ? dayText(iso) : '—');
/** A checklist row: what it is, what it's set to, and whether it's done. */
const check = (rows: { k: string; v: string; ok: boolean; hint?: string }[]) => (
  <ul className="fw-check">
    {rows.map((r) => (
      <li key={r.k} className={`fw-check__row ${r.ok ? 'is-ok' : 'is-todo'}`}>
        <span className="fw-check__ic" aria-hidden="true">
          <Icon name={r.ok ? 'check' : 'alert'} size={16} />
        </span>
        <span className="fw-check__t">
          <span className="iw-strong">{r.k}</span>
          <span className="iw-sub">{r.v}</span>
          {r.hint && <span className="iw-sub fw-check__hint">{r.hint}</span>}
        </span>
        <Pill tone={r.ok ? 'ok' : 'you'}>{r.ok ? 'Set' : 'To do'}</Pill>
      </li>
    ))}
  </ul>
);

const sec = (title: string, lead: string | null, body: ReactNode) => (
  <section className="fw-sec">
    <h3 className="fw-sec__h">{title}</h3>
    {lead && <p className="fw-sec__lead">{lead}</p>}
    {body}
  </section>
);
const summary = (txs: Tx[], what: string) => (
  <div className="fw-sum">
    <span className="fw-sum__n num">{txs.length ? totalsText(sumBy(txs)) : '—'}</span>
    <span className="fw-sum__k">
      {txs.length} {txs.length === 1 ? 'line' : 'lines'} {what}
    </span>
  </div>
);

export function panelFor(t: IwTask, c: PanelCtx): TaskPanel | null {
  const canOpenApp = (id: string) => c.apps.some((a) => a.id === id);
  const k = commRuleOf(t.rule);
  if (k) {
    const hit = commHits(t.rule, c.comm, c.apps, c.students).find((h) => `${t.rule}-${h.key}` === t.id);
    if (!hit) return null;
    const txs = (hit.txs ?? []).map((id) => c.res.byId.get(id)).filter((x): x is Tx => !!x);
    const [kind, ...rest] = hit.keep.split(':');
    const id = rest.join(':');
    const side: Side = kind === 'rp' ? 'rp' : 'uni';
    const payers = side === 'rp' ? [id] : [...new Set(txs.map((x) => x.uni))];
    const open = txs.length ? { label: 'Open in Commission lines', go: () => c.openLines(side, payers, [...new Set(txs.map((x) => x.status))]) } : undefined;
    switch (k) {
      case 'fix':
      case 'rpfix': {
        // a contract that ended, or an agreement not yet in force, is fixed on the IP's agreement, not in Setup
        const onAgreement = k === 'fix' && c.openUniIp && c.res.exceptions.some((x) => hit.apps?.includes(x.app) && !EXCEPTIONS.find((e) => e.type === x.type)?.fix);
        const uni = id.startsWith('uni:') ? id.slice(4) : '';
        return {
          open: onAgreement && uni ? { label: 'Open the IP’s agreement', go: () => c.openUniIp?.(uni) } : undefined,
          body: sec(k === 'fix' ? 'Held by the setup' : 'Held by the RP’s terms', 'Each application below is held until it’s fixed. Fix it where it says; the task closes when nothing is held.', <ExceptionList res={c.res} only={hit.apps} onOpenApp={(a) => c.openApp(a, 'commission')} canOpenApp={canOpenApp} />),
        };
      }
      case 'check':
        return { body: sec('Invoices to check', 'Check each invoice against its lines, then Accept it or Send it back with why.', <InvoicesToCheck res={c.res} rp={id} who={c.who} say={c.say} onOpenApp={(a) => c.openApp(a, 'commission')} canOpenApp={canOpenApp} />) };
      case 'recover':
        return {
          body: (
            <>
              {sec('To recover', 'Set off against the RP’s next invoice, or chased with a debit note once nothing is left to set it against.', <>{summary(txs, 'to recover')}<LineList txs={txs} /></>)}
              {sec('To chase', null, <RecoveriesToChase res={c.res} rp={id} who={c.who} say={c.say} />)}
            </>
          ),
          open,
        };
      default:
        return { body: sec(hit.about, LEAD[k] ?? null, <>{summary(txs, k === 'window' ? 'to invoice before the window closes' : k === 'lapsed' ? 'past the invoice window' : '')}<LineList txs={txs} /></>), open };
    }
  }
  const appId = (rest: string) => c.apps.find((a) => rest === a.id || rest.startsWith(`${a.id}-`))?.id;
  if (t.rule === 'T102') {
    const app = appId(t.id.slice(t.rule.length + 1));
    if (!app) return null;
    const txs = c.res.txs.filter((x) => x.app === app);
    return {
      body: sec('Lines created', 'Check each line against the offer letter and the university’s terms: the fee, the scholarship, the rate and when each is earned. Both sides are listed.', <>{summary(txs, 'for this enrolment')}<LineList txs={txs} empty="No lines yet: check the application’s Key details and the university’s terms." /></>),
      open: { label: 'Open the application’s commission', go: () => c.openApp(app, 'commission') },
    };
  }
  if (t.rule === 'T114') {
    // 21 Dec (R841): Finance enters Contract details and triggers the application's lines on its Commission tab
    const app = appId(t.id.slice(t.rule.length + 1));
    if (!app) return null;
    return {
      body: sec('Trigger commission lines', 'Enter the Contract details from the confirmation letter, then trigger the lines on the application’s Commission tab. They are made once; after that Contract details are read-only.', null),
      open: { label: 'Open the application’s commission', go: () => c.openApp(app, 'commission') },
    };
  }
  if (t.rule === 'T104') {
    const rest = t.id.slice(t.rule.length + 1);
    const app = appId(rest);
    const a = c.apps.find((x) => x.id === app);
    const m = a?.chat.find((x) => rest === `${a.id}-${x.id}`);
    if (!a || !m) return null;
    // what GSP claims from the university that wrote: its side of the enrolment's lines
    const txs = c.res.txs.filter((x) => x.app === a.id && x.side === 'uni');
    return {
      body: (
        <>
          <blockquote className="fw-quote">
            {m.text}
            <span className="fw-quote__by">
              {m.name} · in the chat · {new Date(m.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
            </span>
          </blockquote>
          {sec(`What GSP claims from ${c.res.byApp.get(a.id)?.uniName ?? 'the university'}`, null, <>{summary(txs, 'on this enrolment')}<LineList txs={txs} /></>)}
        </>
      ),
      open: { label: 'Reply in the chat', go: () => c.openApp(a.id, 'chat') },
    };
  }
  if (t.rule === 'T95') return escalationPanel(t, c);
  if (t.rule === 'T99') return gstPanel(t, c);
  if (t.rule === 'T100') return ipAgreementPanel(t, c);
  return null;
}

/**
 * T95, an escalated invoice (QA round 3, S6): the invoice, what is still owed on it, why it was escalated (the latest
 * follow-up), and its lines. The lead clears the escalation here; paying the invoice closes it too.
 */
function escalationPanel(t: IwTask, c: PanelCtx): TaskPanel | null {
  const number = t.id.slice(t.rule.length + 1);
  const inv = c.comm.invoices.find((i) => i.number === number);
  if (!inv) return null;
  const f = [...(c.comm.followUps ?? [])].reverse().find((x) => x.invoice === number);
  const txs = c.res.txs.filter((x) => x.invoice === number);
  const owed = txs.filter((x) => (ACTION_FROM.record as readonly string[]).includes(x.status));
  const uni = c.db.unis.find((u) => u.id === inv.uni);
  const ip = uni ? c.db.ips.find((p) => p.id === uni.ip) : undefined;
  const dues = owed.map((x) => x.due).filter(Boolean).sort();
  const lead = c.leads(t.queue);
  return {
    body: (
      <>
        {sec(
          `Invoice ${number}`,
          null,
          <>
            {summary(owed, 'still owed')}
            {facts([
              // a university that is its own institution partner shows once
              !!ip && ip.name !== uni?.name && ['Institution partner', ip.name],
              ['University', uni?.name ?? inv.uni],
              ['Invoiced', dateText(inv.date)],
              ['Due', dues.length ? dateText(dues[0]) : '—', dues.length && dues[0] < new Date().toISOString().slice(0, 10) ? 'Past its due date' : undefined, true],
              ['Expected payment', f?.expected ? dateText(f.expected) : 'Not given'],
            ])}
          </>,
        )}
        {f &&
          sec(
            'Why it was escalated',
            null,
            <blockquote className="fw-quote">
              {f.comment || 'No comment given.'}
              <span className="fw-quote__by">
                {f.by} · followed up {new Date(f.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
            </blockquote>,
          )}
        {sec('Lines on the invoice', 'Record what the university pays on Commission lines; the task closes when nothing is owed.', <LineList txs={txs} />)}
        {sec(
          'The escalation',
          lead ? 'Clear it once the university has a firm date or you’ve taken it up with them. It stays on the invoice’s follow-ups.' : `Only the lead of ${t.queue} clears an escalation.`,
          lead ? (
            <Button
              variant="secondary"
              iconLeft={<Icon name="check" size={16} />}
              onClick={() => (saveFollowUp({ invoice: number, expected: f?.expected ?? '', comment: `Escalation cleared by ${c.who.name}.`, escalate: false }, txs.map((x) => x.id), c.who.name), c.say(`Escalation on ${number} cleared.`))}
            >
              Clear the escalation
            </Button>
          ) : null,
        )}
      </>
    ),
    open: owed.length ? { label: 'Open in Commission lines', go: () => c.openLines('uni', [inv.uni], [...new Set(owed.map((x) => x.status))]) } : undefined,
  };
}

/**
 * T99, GST and invoicing for a new university (QA round 3, S6): what its commission terms say today about GST and
 * invoicing, and what's missing. It closes once the terms are saved with GST.
 */
function gstPanel(t: IwTask, c: PanelCtx): TaskPanel | null {
  const id = t.id.slice(t.rule.length + 1);
  const uni = c.db.unis.find((u) => u.id === id);
  if (!uni) return null;
  const ip = c.db.ips.find((p) => p.id === uni.ip);
  const terms = c.comm.terms.find((x) => x.uni === id);
  const fallback = c.comm.settings.gst[uni.country as keyof typeof c.comm.settings.gst];
  const when = terms?.invoiceOn ? `${terms.invoiceOn}${terms.invoiceWeeks ? `, plus ${terms.invoiceWeeks} ${terms.invoiceWeeks === 1 ? 'week' : 'weeks'}` : ''}` : 'When earned';
  return {
    body: (
      <>
        {sec(
          uni.name,
          null,
          facts([
            ['Country', uni.country],
            ['Institution partner', ip?.name ?? '—'],
            ['Added to the portal', dateText(uni.added)],
            ['Commission terms', terms ? `Version ${terms.earlier.length + 1}` : 'Not entered yet', terms ? `Saved by ${terms.updated.by}` : undefined],
          ]),
        )}
        {sec(
          'GST and invoicing',
          'Set these on the university’s terms in Setup. GST goes on every invoice GSP raises to it.',
          check([
            {
              k: 'GST on GSP’s invoices',
              v: terms?.gst != null ? `${terms.gst}%` : 'Not set',
              ok: terms?.gst != null,
              hint: terms?.gst == null ? (fallback != null ? `Settings’ rate for ${uni.country} is ${fallback}%; set it on the terms, even if it’s the same.` : `Settings have no rate for ${uni.country}: set 0% if none applies.`) : undefined,
            },
            { k: 'Currency it pays in', v: terms?.currency ?? 'Not set', ok: !!terms?.currency },
            { k: 'When GSP invoices', v: terms ? when : 'Not set', ok: !!terms, hint: terms ? undefined : `One of: when earned, ${INVOICE_ON.join(', ').toLowerCase()}.` },
            { k: 'Pays within', v: terms ? `${terms.payDays} days of the invoice` : 'Not set', ok: !!terms },
            { k: 'Invoice window', v: terms ? (terms.claimMonths ? `${terms.claimMonths} months after a study period ends` : 'No limit') : 'Not set', ok: !!terms },
          ]),
        )}
      </>
    ),
    open: { label: terms ? 'Edit its terms in Setup' : 'Enter its terms in Setup', go: () => c.openTerms(id) },
  };
}

/**
 * T100, the IP agreement covers a new university (QA round 3, S6): the partner's agreement as its documents hold it,
 * and every university under the partner, the new one marked. The person checks the contract and marks it done.
 */
function ipAgreementPanel(t: IwTask, c: PanelCtx): TaskPanel | null {
  const id = t.id.slice(t.rule.length + 1);
  const uni = c.db.unis.find((u) => u.id === id);
  if (!uni) return null;
  const ip = c.db.ips.find((p) => p.id === uni.ip);
  if (!ip) return { body: sec(uni.name, `${uni.name} has no institution partner on its record. Add it on the university’s page first.`, null) };
  const a = agreementOf(ip);
  const state = agreementState(ip);
  const tone = state === 'Active' ? 'ok' : state === 'Ending' ? 'you' : 'bad';
  const siblings = c.db.unis.filter((u) => u.ip === ip.id);
  return {
    body: (
      <>
        {sec(
          `${ip.name}’s agreement`,
          `Open the agreement and check it names ${uni.name}. If it doesn’t, the university can’t be invoiced under it: ask ${ip.rm || 'the relationship manager'} for an addendum.`,
          <>
            <p className="fw-state">
              <Pill tone={tone}>{state}</Pill>
              {a && (
                <span className="iw-sub">
                  {a.type} · {dateText(a.start)} to {agreementEndText(a)}
                </span>
              )}
            </p>
            {facts([
              ['File', a?.file || 'No agreement on the partner’s documents'],
              ['Relationship manager', ip.rm || '—'],
              ['Partner status', ip.status],
            ])}
          </>,
        )}
        {sec(
          `Universities under ${ip.name}`,
          null,
          <ul className="wpl">
            {siblings.map((u) => (
              <li key={u.id} className="wpl__row fw-uni">
                <span className="wpl__main">
                  <span className="iw-strong">{u.name}</span>
                  <span className="iw-sub">
                    {u.country} · added {dateText(u.added)}
                  </span>
                </span>
                {u.id === uni.id ? <Pill tone="you">New: check this one</Pill> : <span />}
                <span className="iw-sub">{u.status}</span>
              </li>
            ))}
          </ul>,
        )}
      </>
    ),
    open: c.openUniIp ? { label: 'Open the partner’s agreement', go: () => c.openUniIp!(uni.id) } : undefined,
  };
}
