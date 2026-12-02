/**
 * What a commission task's panel holds in My work (Jovial with the commissions team, 2 Dec): what the task is about,
 * read from the same lines its rule read, and the actions to work it there. The worklists that were on Commission lines'
 * To do (setup to fix, RP invoices to check, recoveries to chase) live in their tasks' panels; line work (invoice, chase,
 * request, pay) shows its lines and opens Commission lines filtered on them.
 */
import type { ReactNode } from 'react';
import type { Application } from '../../data/applications';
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
};

/** What each line rule's task is, in the panel's words. */
const LEAD: Partial<Record<CommRuleKey, string>> = {
  raise: 'Ready to invoice. Raise the invoice on Commission lines with the Xero invoice number.',
  chase: 'Invoiced and not paid in full. Chase the university, then record what comes in.',
  request: 'GSP has been paid for these. Ask the RP for its invoice.',
  pay: 'The RP’s invoice is approved. Pay it, then mark the lines paid.',
  window: 'Not invoiced yet, and their invoice window closes soon. Once it closes, the university can refuse them.',
};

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
        return { body: sec(hit.about, LEAD[k] ?? null, <>{summary(txs, k === 'window' ? 'to invoice before the window closes' : '')}<LineList txs={txs} /></>), open };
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
              {m.name}
              {m.via === 'email' ? ', by email' : ''} · {new Date(m.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
            </span>
          </blockquote>
          {sec(`What GSP claims from ${c.res.byApp.get(a.id)?.uniName ?? 'the university'}`, null, <>{summary(txs, 'on this enrolment')}<LineList txs={txs} /></>)}
        </>
      ),
      open: { label: 'Reply in the chat', go: () => c.openApp(a.id, 'chat') },
    };
  }
  return null;
}
