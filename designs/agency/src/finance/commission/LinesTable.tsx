// The commission lines table (Jovial, 21 Dec, engineering walkthrough, R820): one table for Finance's Commission lines
// and the RP's (and Master Partner's) Commission page. The same columns, classes and row menu; what differs is what each
// side may see (the RP's rows are already what rpSees lets it see) and the actions in the row menu. Finance passes its
// own cells where it shows more (its bill numbers, sent-to, claim dates); the RP's view never shows GSP's rate, working
// or bill number.
import type { ReactNode } from 'react';
import { Checkbox } from '../../components/forms';
import { Icon } from '../../components/Icon';
import { MoreMenu, type MenuItem } from '../../components/MoreMenu';
import { StatusPill } from './parts';
import { kindOf, periodOf, recoveryLeft, typeLabel, typeOf } from './lines';
import type { Tx } from './engine';
import { LINE_TYPES, money, recordClass, roundMoney } from './model';

export type LinesTableProps = {
  side: 'uni' | 'rp';
  rows: Tx[];
  /** The element ids' prefix: `${idPrefix}-all`, `${idPrefix}-t-<ID>`, `${idPrefix}-m-<ID>`. */
  idPrefix: string;
  caption?: string;
  /** The RP's (or MP's) own view: the RP's status words, no link into GSP's line record. */
  rpView?: boolean;
  /** Ticking: which rows can be ticked, which are, and how to change them. Without it, no tick column content. */
  tick?: { can: (t: Tx) => boolean; ticked: string[]; set: (ids: string[]) => void };
  /** Opens a line's record (Finance); without it the line ID is text. */
  onOpenLine?: (id: string) => void;
  /** Opens a line's application. */
  onOpenApp?: (t: Tx) => void;
  /** The third and fifth columns' headings. */
  whoHead: string;
  invHead: string;
  /** The third column: its main words and the line under them. */
  who: (t: Tx) => { main: string; sub: string };
  /** The fifth column (the invoice). */
  inv: (t: Tx) => ReactNode;
  /** Due and dated. */
  due: (t: Tx) => ReactNode;
  /** Under the line's type: Finance's verified mark and the promotion's pill. */
  lineExtra?: (t: Tx) => ReactNode;
  /** Under the amount (the RP's estimate and history notes). */
  amountExtra?: (t: Tx) => ReactNode;
  /** What's behind the status, in a tip on an (i). */
  notes?: (t: Tx) => string[];
  /** The row's three dots. */
  menu: (t: Tx) => MenuItem[];
};

const sentences = (xs: string[]) => xs.map((x) => x.replace(/[.\s]+$/, '')).join('. ') + (xs.length ? '.' : '');

export function LinesTable({ side, rows, idPrefix, caption, rpView, tick, onOpenLine, onOpenApp, whoHead, invHead, who, inv, due, lineExtra, amountExtra, notes, menu }: LinesTableProps) {
  const can = (t: Tx) => !!tick && tick.can(t);
  const ticked = tick?.ticked ?? [];
  return (
    <div className="stab-wrap">
      <table className={`itab cln-tab cln-tab--${side}${rpView ? ' cln-tab--rpview' : ''}`}>
        {caption && <caption className="vh">{caption}</caption>}
        <colgroup>
          <col className="cln-c-tick" />
          <col className="cln-c-line" />
          <col className="cln-c-stu" />
          <col className="cln-c-who" />
          <col className="cln-c-inv" />
          <col className="cln-c-amt" />
          <col className="cln-c-due" />
          <col className="cln-c-st" />
          <col className="cln-c-act" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="cln-tick">
              {tick && rows.some(can) && (
                <Checkbox id={`${idPrefix}-all`} checked={rows.filter(can).every((t) => ticked.includes(t.id))} onChange={(on) => tick.set(on ? [...new Set([...ticked, ...rows.filter(can).map((t) => t.id)])] : ticked.filter((x) => !rows.some((t) => t.id === x)))}>
                  <span className="vh">Tick every line on this page</span>
                </Checkbox>
              )}
            </th>
            <th scope="col">Line</th>
            <th scope="col">Student</th>
            <th scope="col">{whoHead}</th>
            <th scope="col">{invHead}</th>
            {/* UI review, 8 Dec (C6): one Amount column; the total with GST under it where there is GST */}
            <th scope="col">Amount</th>
            {/* Suman, 8 Dec: the transaction date in the list; UI review, 8 Dec (C1): under the due date */}
            <th scope="col">Due and dated</th>
            <th scope="col">Status</th>
            <th scope="col">
              <span className="vh">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => {
            const kind = typeOf(t);
            const base = LINE_TYPES[side][0];
            const w = who(t);
            const ns = notes?.(t) ?? [];
            return (
              <tr key={t.id} className={[ticked.includes(t.id) ? 'is-ticked' : '', recordClass(t.status)].filter(Boolean).join(' ')}>
                <td className="cln-tick">
                  {can(t) && (
                    <Checkbox id={`${idPrefix}-t-${t.id}`} checked={ticked.includes(t.id)} onChange={(on) => tick!.set(on ? [...ticked, t.id] : ticked.filter((y) => y !== t.id))}>
                      <span className="vh">Tick {t.id}</span>
                    </Checkbox>
                  )}
                </td>
                <td className="td-line">
                  {onOpenLine ? (
                    <button type="button" className="cln-id iw-strong num" aria-label={`Open ${t.id}`} onClick={() => onOpenLine(t.id)}>
                      {t.id}
                    </button>
                  ) : (
                    <span className="cln-id iw-strong num">{t.id}</span>
                  )}
                  {/* QA r3b (N3): the line's type, then its study period ("Year 1, Sem 2"). Jovial, 22 Dec (R871): one short
                      line under the ID: the period for course commission (the usual type), the type's tag before it for
                      any other; the RP's own words and the full type in its tip */}
                  <span className="cln-sub clines__kind" title={rpView ? `${t.rpWhat} · ${kindOf(t)}` : `${kindOf(t)}: ${t.what}`}>
                    {kind !== base ? <span className="cln-tag">{rpView ? kind : typeLabel(t)}</span> : periodOf(t) ? null : kind}
                    {kind !== base && periodOf(t) ? ' ' : null}
                    {periodOf(t) && <span className="clines__period">{periodOf(t)}</span>}
                  </span>
                  {lineExtra?.(t)}
                </td>
                <td className="td-stu">
                  <span className="cln-strong" title={t.student}>
                    {t.student}
                  </span>
                  {/* Q16 (Jovial, 8 Dec): the application ID on its own line, never cut */}
                  {t.app ? (
                    onOpenApp ? (
                      <button type="button" className="cln-app cln-link num" onClick={() => onOpenApp(t)}>
                        {t.app}
                      </button>
                    ) : (
                      <span className="cln-app num">{t.app}</span>
                    )
                  ) : null}
                </td>
                <td className="td-uni">
                  <span className="cln-strong">{w.main}</span>
                  <span className="cln-sub cln-clamp" title={w.sub}>
                    {w.sub}
                  </span>
                </td>
                <td className="td-inv" data-k={invHead}>
                  {inv(t)}
                </td>
                <td className="td-amt">
                  <span className="num cln-money">{money(t.amount, t.currency)}</span>
                  {recoveryLeft(t) && <span className="cln-sub num">{recoveryLeft(t)}</span>}
                  {!!t.gst && (
                    <span className="cln-sub num" title={`GST ${money(t.gst, t.currency)}`}>
                      incl. GST {money(roundMoney(t.amount + t.gst, t.currency), t.currency)}
                    </span>
                  )}
                  {amountExtra?.(t)}
                </td>
                <td className="td-due" data-k="Due">
                  {due(t)}
                </td>
                <td className="clines__st td-st">
                  {/* UI review, 8 Dec (C5): what's behind the status in a tip on an (i), never a cut sentence */}
                  <span className="cln-st">
                    <StatusPill s={t.status} rpView={rpView} />
                    {ns.length > 0 && (
                      <span className="cln-info clines__why" tabIndex={0} role="note" aria-label={sentences(ns)} data-tip={ns.join('\n')}>
                        <Icon name="info" size={16} />
                      </span>
                    )}
                  </span>
                </td>
                <td className="cln-acts">{menu(t).length > 0 && <MoreMenu id={`${idPrefix}-m-${t.id}`} label={`More for ${t.id}`} items={menu(t)} />}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
