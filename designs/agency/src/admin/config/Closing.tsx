import { useState } from 'react';
import { Checkbox } from '../../components/forms';
import { PageHead } from '../../institution/records/parts';
import { OTHER_REASON, type CloseReasons } from '../data/config';
import { DESTINATIONS, FLAG } from '../../data/courses';
import type { ConfigProps } from './ConfigPage';
import { TextList } from './Documents';
import { EditActions, History, Panel, useAsk } from './parts';

/**
 * Closing reasons (Jovial, 18 Nov): every way an application closes asks GSP why, from this list (and Other, with
 * words); a way of closing marked as a rejection counts in the Admissions dashboard's Rejections report. Changes apply
 * to applications closed from now on. Ali, 2 Dec: which destinations refund the deposit after a visa refusal, so GSP is
 * offered Deposit refund pending there and closes as Visa refused elsewhere.
 */
export function Closing({ cfg, change, say }: ConfigProps) {
  const [draft, setDraft] = useState<CloseReasons[] | null>(null);
  const [refunds, setRefunds] = useState<Record<string, boolean> | null>(null);
  const r = refunds ?? cfg.visaRefunds;
  const [ask, asking] = useAsk();
  const d = draft ?? cfg.closeReasons;
  const dirty = (!!draft && JSON.stringify(draft) !== JSON.stringify(cfg.closeReasons)) || (!!refunds && JSON.stringify(refunds) !== JSON.stringify(cfg.visaRefunds));
  const set = (kind: string, fn: (x: CloseReasons) => CloseReasons) => setDraft((l) => (l ?? cfg.closeReasons).map((x) => (x.kind === kind ? fn(x) : x)));
  const save = () => {
    const what: string[] = [];
    draft!.forEach((x) => {
      const was = cfg.closeReasons.find((y) => y.kind === x.kind);
      if (!was) return;
      x.reasons.filter((r) => !was.reasons.includes(r)).forEach((r) => what.push(`${x.kind}: added “${r}”`));
      was.reasons.filter((r) => !x.reasons.includes(r)).forEach((r) => what.push(`${x.kind}: removed “${r}”`));
      if (was.rejection !== x.rejection) what.push(`${x.kind}: ${x.rejection ? 'counts' : 'no longer counts'} as a rejection`);
    });
    DESTINATIONS.filter((x) => !!refunds![x] !== !!cfg.visaRefunds[x]).forEach((x) => what.push(`${x}: ${refunds![x] ? 'refunds' : 'doesn’t refund'} the deposit after a visa refusal`));
    change('Closing reasons', what.join('; '), (c) => ({ ...c, closeReasons: draft!, visaRefunds: refunds! }));
    say('Saved. Applies to applications closed from now on.');
    setDraft(null);
    setRefunds(null);
  };
  return (
    <>
      <PageHead title="Closing Reasons" lead={`Why an application closed: GSP picks one when it closes an application, or ${OTHER_REASON} with a few words.`}>
        <EditActions
          editing={!!draft}
          dirty={dirty}
          onEdit={() => {
            setDraft(cfg.closeReasons);
            setRefunds(cfg.visaRefunds);
          }}
          onCancel={() => {
            setDraft(null);
            setRefunds(null);
          }}
          onSave={save}
        />
      </PageHead>
      {d.map((x) => (
        <div key={x.kind}>
          <TextList
            id={`cr-${x.kind.replace(/\W+/g, '-').toLowerCase()}`}
            title={x.kind}
            note={
              draft ? (
                <Checkbox id={`cr-rej-${x.kind.replace(/\W+/g, '-').toLowerCase()}`} checked={x.rejection} onChange={(on) => set(x.kind, (y) => ({ ...y, rejection: on }))} hint="Counts in the Admissions dashboard's Rejections report.">
                  A rejection
                </Checkbox>
              ) : x.rejection ? (
                'A rejection: counts in the Admissions dashboard’s Rejections report.'
              ) : (
                'Not a rejection.'
              )
            }
            items={x.reasons}
            editing={!!draft}
            ask={ask}
            set={(fn) => set(x.kind, (y) => ({ ...y, reasons: fn(y.reasons) }))}
            what="Reason"
            placeholder="Add a reason, like: Course full"
            gone={`GSP can’t pick it when an application closes as ${x.kind.toLowerCase()}.`}
          />
        </div>
      ))}
      <Panel title="Deposit refund after a visa refusal">
        <p className="cfg__note">Where the destination refunds the deposit, GSP can move a refused visa to Deposit refund pending. Elsewhere the application closes as Visa refused.</p>
        {draft ? (
          <div className="cfg-refunds" role="group" aria-label="Destinations that refund the deposit">
            {DESTINATIONS.map((x) => (
              <Checkbox key={x} id={`cr-refund-${x.replace(/\W+/g, '-').toLowerCase()}`} checked={!!r[x]} onChange={(on) => setRefunds({ ...r, [x]: on })}>
                <span aria-hidden="true">{FLAG[x]}</span> {x}
              </Checkbox>
            ))}
          </div>
        ) : (
          <ul className="cfg-refunds cfg-refunds--read">
            {DESTINATIONS.map((x) => (
              <li key={x}>
                <span aria-hidden="true">{FLAG[x]}</span> {x}
                <span className={`cfg__tag ${r[x] ? 'cfg__tag--soft' : ''}`}>{r[x] ? 'Refunds' : 'No refund'}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Other">
        <p className="cfg__note">{OTHER_REASON} is always offered last, and asks for a few words.</p>
      </Panel>
      <History log={cfg.log} area="Closing reasons" />
      {asking}
    </>
  );
}
