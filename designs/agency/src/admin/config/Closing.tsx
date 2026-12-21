import { useState } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Checkbox, TextInput } from '../../components/forms';
import { END_HINT } from '../../data/applications';
import { PageHead, Pill } from '../../institution/records/parts';
import { OTHER_REASON, type CloseReasons } from '../data/config';
import type { ConfigProps } from './ConfigPage';
import { EditActions, History, Panel, useAsk } from './parts';

/**
 * Closing reasons (Jovial, 18 Nov): every way an application closes asks GSP why, from this list (and Other, with
 * words); a way of closing marked as a rejection counts in the Admissions dashboard's Rejections report. Changes apply
 * to applications closed from now on. A way of closing whose name doesn't say who closed it carries its line from
 * END_HINT (Withdrawn: GSP or the university withdrew it; Jovial, 3 Dec). Deposit refund pending is offered for every
 * destination (Jovial, 3 Dec), so there is no per-destination refund setting here.
 * 21 Dec (Jovial, as Nesil's): one table, How an Application Closes (Closed as, Rejection, Reasons as tags), with one
 * Edit for the page; while editing, each reason is a field with ×, and Add puts a new one under it.
 */
export function Closing({ cfg, change, say }: ConfigProps) {
  const [draft, setDraft] = useState<CloseReasons[] | null>(null);
  const [adding, setAdding] = useState<Record<string, string>>({});
  const [ask, asking] = useAsk();
  const rows = draft ?? cfg.closeReasons;
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(cfg.closeReasons);
  const set = (kind: string, fn: (x: CloseReasons) => CloseReasons) => setDraft((d) => d && d.map((x) => (x.kind === kind ? fn(x) : x)));
  const save = () => {
    const now = draft!.map((x) => ({ ...x, reasons: x.reasons.map((r) => r.trim()).filter(Boolean) }));
    const what: string[] = [];
    now.forEach((x) => {
      const before = cfg.closeReasons.find((y) => y.kind === x.kind)!;
      x.reasons.filter((r) => !before.reasons.includes(r)).forEach((r) => what.push(`${x.kind}: added “${r}”`));
      before.reasons.filter((r) => !x.reasons.includes(r)).forEach((r) => what.push(`${x.kind}: removed “${r}”`));
      if (before.rejection !== x.rejection) what.push(`${x.kind}: ${x.rejection ? 'counts' : 'no longer counts'} as a rejection`);
    });
    change('Closing reasons', what.join('; ') || 'Changed the closing reasons', (c) => ({ ...c, closeReasons: now }));
    say('Closing reasons saved. They apply to applications closed from now on.');
    setDraft(null);
    setAdding({});
  };
  return (
    <>
      <PageHead title="Closing Reasons" lead={`Why an application closed: GSP picks a reason when it closes an application, or ${OTHER_REASON} with a few words.`}>
        <EditActions editing={!!draft} dirty={dirty} onEdit={() => setDraft(cfg.closeReasons)} onCancel={() => (setDraft(null), setAdding({}))} onSave={save} />
      </PageHead>
      <Panel flush title="How an Application Closes" note={`A rejection counts in the Admissions dashboard’s Rejections report. ${OTHER_REASON} is always offered last, and asks for a few words.`}>
        <div className="stab-wrap">
          <table className={`itab cfg__tab cfg__close ${draft ? 'is-editing' : ''}`}>
            <thead>
              <tr>
                <th scope="col">Closed as</th>
                <th scope="col">Rejection</th>
                <th scope="col">Reasons</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => {
                const slug = x.kind.replace(/\W+/g, '-').toLowerCase();
                const t = (adding[x.kind] ?? '').trim();
                return (
                  <tr key={x.kind}>
                    <td>
                      <span className="cfg__strong">{x.kind}</span>
                      {END_HINT[x.kind] && <span className="cfg__sub">{END_HINT[x.kind]}</span>}
                    </td>
                    <td>
                      {draft ? (
                        <Checkbox id={`cr-rej-${slug}`} checked={x.rejection} onChange={(v) => set(x.kind, (y) => ({ ...y, rejection: v }))}>
                          <span className="vh">{x.kind}: </span>A rejection
                        </Checkbox>
                      ) : x.rejection ? (
                        <Pill tone="bad">Rejection</Pill>
                      ) : (
                        <Pill tone="grey">Not a rejection</Pill>
                      )}
                    </td>
                    <td>
                      {draft ? (
                        <div className="cfg__crlist">
                          {x.reasons.map((r, i) => (
                            <div key={i} className="cfg__crrow">
                              <TextInput id={`cr-${slug}-${i}`} aria-label={`${x.kind}: reason ${i + 1}`} value={r} onChange={(e) => set(x.kind, (y) => ({ ...y, reasons: y.reasons.map((z, j) => (j === i ? e.target.value : z)) }))} />
                              <button
                                type="button"
                                className="icon-btn"
                                aria-label={`Remove “${r}” from ${x.kind}`}
                                onClick={() =>
                                  ask({
                                    title: `Remove “${r}”?`,
                                    confirm: 'Remove Reason',
                                    body: `GSP stops offering it for ${x.kind} once you save. Applications already closed with it keep it.`,
                                    run: () => set(x.kind, (y) => ({ ...y, reasons: y.reasons.filter((_, j) => j !== i) })),
                                  })
                                }
                              >
                                <Icon name="close" size={16} />
                              </button>
                            </div>
                          ))}
                          <div className="cfg__crrow">
                            <TextInput id={`cr-${slug}-new`} aria-label={`${x.kind}: a new reason`} placeholder="Add a reason, like: Course full" value={adding[x.kind] ?? ''} onChange={(e) => setAdding((a) => ({ ...a, [x.kind]: e.target.value }))} />
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={!t || x.reasons.some((r) => r.trim().toLowerCase() === t.toLowerCase())}
                              onClick={() => {
                                set(x.kind, (y) => ({ ...y, reasons: [...y.reasons, t] }));
                                setAdding((a) => ({ ...a, [x.kind]: '' }));
                              }}
                            >
                              Add<span className="vh"> a reason to {x.kind}</span>
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <ul className="cfg__crtags">
                          {x.reasons.map((r) => (
                            <li key={r} className="cfg__chip cfg__chip--plain">
                              {r}
                            </li>
                          ))}
                          {!x.reasons.length && <li className="cfg__muted">Only {OTHER_REASON}</li>}
                        </ul>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
      <History log={cfg.log} area="Closing reasons" />
      {asking}
    </>
  );
}
