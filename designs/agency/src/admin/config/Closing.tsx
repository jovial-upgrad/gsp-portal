import { useState } from "react";
import { Checkbox } from "../../components/forms";
import { END_HINT } from "../../data/applications";
import { PageHead } from "../../institution/records/parts";
import { OTHER_REASON, type CloseReasons } from "../data/config";
import type { ConfigProps } from "./ConfigPage";
import { TextList } from "./Documents";
import { EditActions, History, Panel, useAsk } from "./parts";

/**
 * Closing reasons (Jovial, 18 Nov): every way an application closes asks GSP why, from this list (and Other, with
 * words); a way of closing marked as a rejection counts in the Admissions dashboard's Rejections report. Changes apply
 * to applications closed from now on. A way of closing whose name doesn't say who closed it carries its line from
 * END_HINT (Withdrawn: GSP or the university withdrew it; Jovial, 3 Dec). Deposit refund pending is offered for every
 * destination (Jovial, 3 Dec), so there is no per-destination refund setting here.
 */
export function Closing({ cfg, change, say }: ConfigProps) {
  // UI review S8/S11 (8 Dec): each way of closing is its own card with its own Edit, not one edit for the whole page
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<CloseReasons | null>(null);
  const [ask, asking] = useAsk();
  const was = (kind: string) => cfg.closeReasons.find((y) => y.kind === kind)!;
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(was(draft.kind));
  const set = (fn: (x: CloseReasons) => CloseReasons) => setDraft((x) => (x ? fn(x) : x));
  const save = () => {
    const x = draft!;
    const before = was(x.kind);
    const what: string[] = [];
    x.reasons.filter((r) => !before.reasons.includes(r)).forEach((r) => what.push(`${x.kind}: added “${r}”`));
    before.reasons.filter((r) => !x.reasons.includes(r)).forEach((r) => what.push(`${x.kind}: removed “${r}”`));
    if (before.rejection !== x.rejection) what.push(`${x.kind}: ${x.rejection ? 'counts' : 'no longer counts'} as a rejection`);
    change('Closing reasons', what.join('; '), (c) => ({ ...c, closeReasons: c.closeReasons.map((y) => (y.kind === x.kind ? x : y)) }));
    say('Saved. Applies to applications closed from now on.');
    setEditing(null);
    setDraft(null);
  };
  return (
    <>
      <PageHead title="Closing Reasons" lead={`Why an application closed: GSP picks one when it closes an application, or ${OTHER_REASON} with a few words.`} />
      {cfg.closeReasons.map((saved) => {
        const on = editing === saved.kind;
        const x = on && draft ? draft : saved;
        const slug = x.kind.replace(/\W+/g, '-').toLowerCase();
        return (
          <div key={x.kind}>
            <TextList
              id={`cr-${slug}`}
              title={x.kind}
              action={
                <EditActions
                  editing={on}
                  dirty={on && dirty}
                  disabled={!!editing && !on}
                  onEdit={() => {
                    setEditing(saved.kind);
                    setDraft(saved);
                  }}
                  onCancel={() => {
                    setEditing(null);
                    setDraft(null);
                  }}
                  onSave={save}
                />
              }
              note={
                <>
                  {END_HINT[x.kind] && <span className="cfg__khint">{END_HINT[x.kind]}.</span>}
                  {on ? (
                    <Checkbox id={`cr-rej-${slug}`} checked={x.rejection} onChange={(v) => set((y) => ({ ...y, rejection: v }))} hint="Counts in the Admissions dashboard's Rejections report.">
                      A rejection
                    </Checkbox>
                  ) : x.rejection ? (
                    'A rejection: counts in the Admissions dashboard’s Rejections report.'
                  ) : (
                    'Not a rejection.'
                  )}
                </>
              }
              items={x.reasons}
              editing={on}
              ask={ask}
              set={(fn) => set((y) => ({ ...y, reasons: fn(y.reasons) }))}
              what="Reason"
              placeholder="Add a reason, like: Course full"
              gone={`GSP can’t pick it when an application closes as ${x.kind.toLowerCase()}.`}
            />
          </div>
        );
      })}
      <Panel title="Other">
        <p className="cfg__note">{OTHER_REASON} is always offered last, and asks for a few words.</p>
      </Panel>
      <History log={cfg.log} area="Closing reasons" />
      {asking}
    </>
  );
}
