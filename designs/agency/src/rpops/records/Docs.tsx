import { useState } from 'react';
import { Sheet } from '../../components/Sheet';
import { Button } from '../../components/Button';
import { Icon, type IconName } from '../../components/Icon';
import { Paper, downloadDoc } from '../../components/DocView';
import { Pill, type Tone } from '../../institution/records/parts';
import { fmtSize } from '../../screens/signup/docs';
import { stampOf, type FileMeta, type OpsDoc } from './data';

/**
 * A document's history (Nesil, 14 Dec, copied by Jovial, 16 Dec): a clock beside each onboarding document opens every
 * step it went through (uploaded, sent back and why, verified), newest first, by whom and when; each file in it can be
 * previewed and downloaded. Worked out from the document: its earlier versions, the upload in use, and the decision.
 */
export type DocEvent = {
  kind: 'sent' | 'uploaded' | 'verified' | 'sent-back' | 'accepted';
  by: string;
  at: number;
  reason?: string;
  file?: FileMeta;
};

/** An onboarding document's steps, oldest first, from what the record keeps. */
export function docSteps(d: OpsDoc, contact: string): DocEvent[] {
  const out: DocEvent[] = [];
  for (const v of d.history ?? []) {
    out.push({
      kind: 'uploaded',
      by: v.by,
      at: v.at,
      file: { name: v.file, size: v.size ?? 0 },
    });
    if (v.state === 'rejected' || v.reason) out.push({ kind: 'sent-back', by: v.decidedBy ?? 'GSP', at: v.decidedAt ?? v.at + 1, reason: v.reason });
  }
  if (d.state !== 'Missing' && d.file)
    out.push({
      kind: 'uploaded',
      by: d.upBy ?? contact,
      at: d.upAt ?? (out.length ? out[out.length - 1].at + 1 : 0),
      file: { name: d.file, size: 0 },
    });
  if (d.by && d.at && (d.state === 'Verified' || d.state === 'Sent back'))
    out.push({
      kind: d.state === 'Verified' ? 'verified' : 'sent-back',
      by: d.by,
      at: d.at,
      reason: d.reason,
    });
  return out.sort((a, b) => a.at - b.at);
}
/** How many times a document was sent back. */
export const backsOf = (d: OpsDoc, contact: string) => docSteps(d, contact).filter((s) => s.kind === 'sent-back').length;

const STEP: Record<DocEvent['kind'], { verb: string; icon: IconName; tone: string }> = {
  sent: { verb: 'Sent to the RP by', icon: 'send', tone: 'gsp' },
  uploaded: { verb: 'Uploaded by', icon: 'upload', tone: 'uni' },
  verified: { verb: 'Verified by', icon: 'check', tone: 'ok' },
  'sent-back': { verb: 'Sent back by', icon: 'reply', tone: 'you' },
  accepted: { verb: 'Accepted by', icon: 'check', tone: 'ok' },
};

const times = (n: number, one: string) => `${one} ${n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`}`;

/** The history button beside a document: a clock, with the name for screen readers. */
export function HistoryButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button type="button" className="ops-hist-btn" title="History" onClick={onClick}>
      <Icon name="clock" size={18} />
      <span className="vh">History of {name}</span>
    </button>
  );
}

/** A document's history as a timeline, newest first; a file in it opens in the same pop-up. */
export function HistorySheet({ open, name, steps, now, tone, onClose }: { open: boolean; name: string; steps: DocEvent[]; now: string; tone: Tone; onClose: () => void }) {
  const [viewing, setViewing] = useState<FileMeta | null>(null);
  const [seen, setSeen] = useState(open);
  if (open !== seen) {
    setSeen(open);
    if (open) setViewing(null);
  }
  const ups = steps.filter((s) => s.kind === 'uploaded').length;
  const backs = steps.filter((s) => s.kind === 'sent-back').length;
  const list = [...steps].reverse();
  // the newest upload is the file in use; GSP's own agreement file (sent) gets no tag
  const current = list.findIndex((x) => x.kind === 'uploaded');
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="iform ops-hist"
      title={viewing ? viewing.name : `History of the ${name.charAt(0).toLowerCase() + name.slice(1)}`}
      sub={viewing ? `From the history of the ${name.charAt(0).toLowerCase() + name.slice(1)}` : undefined}
    >
      {viewing ? (
        <div className="ops-hist__view">
          <button type="button" className="btn btn--link ops-hist__back" onClick={() => setViewing(null)}>
            <Icon name="arrowLeft" size={16} /> Back to the history
          </button>
          <Paper d={{ name, file: viewing.name }} />
        </div>
      ) : (
        <>
          <div className="ops-hist__sum">
            <span className="ops-hist__fact">
              <span className="ops-hist__n num">{ups}</span> {ups === 1 ? 'upload' : 'uploads'}
            </span>
            <span className={`ops-hist__fact ${backs ? 'is-back' : ''}`}>{backs ? times(backs, 'Sent back') : 'Never sent back'}</span>
            <span className="ops-hist__fact">
              Now <Pill tone={tone}>{now}</Pill>
            </span>
          </div>
          {list.length === 0 ? (
            <p className="muted ops-empty">Nothing yet: the RP hasn’t uploaded it.</p>
          ) : (
            <ol className="ops-tl">
              {list.map((s, i) => {
                const k = STEP[s.kind];
                return (
                  <li key={i} className={`ops-tl__item ops-tl__item--${k.tone}`}>
                    <span className="ops-tl__dot" aria-hidden="true">
                      <Icon name={k.icon} size={14} />
                    </span>
                    <div className="ops-tl__body">
                      <p className="ops-tl__head">
                        <span className="ops-tl__what">
                          {k.verb} <strong>{s.by}</strong>
                        </span>
                        <span className="ops-tl__at num">{stampOf(s.at)}</span>
                      </p>
                      {s.reason && <p className="ops-tl__why">{s.reason}</p>}
                      {s.file && (
                        <div className="ops-tl__file">
                          <Icon name="file" size={18} />
                          <span className="ops-tl__fn">
                            <span className="ops-tl__name">{s.file.name}</span>
                            <span className="muted num">{fmtSize(s.file.size)}</span>
                          </span>
                          {s.kind === 'uploaded' && (i === current ? <Pill tone="ok">Current</Pill> : <Pill tone="grey">Earlier</Pill>)}
                          <span className="ops-tl__acts">
                            <Button variant="secondary" size="sm" iconLeft={<Icon name="eye" size={16} />} onClick={() => setViewing(s.file!)}>
                              Preview<span className="vh"> {s.file.name}</span>
                            </Button>
                            <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} onClick={() => downloadDoc({ name, file: s.file!.name })}>
                              Download<span className="vh"> {s.file.name}</span>
                            </Button>
                          </span>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </>
      )}
    </Sheet>
  );
}
