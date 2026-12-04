import { useState } from 'react';
import { Icon } from './Icon';
import { RP_DOC_STATE, type DocVersion } from '../data/rpDocs';
import './dochistory.css';

const when = (t: number) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/**
 * A document's older versions (Deepesh, Demo 1, 30 Nov): when a document is replaced, the files before it stay here,
 * view only, for the RP and for GSP: who uploaded each and when, the state it had (Rejected, with GSP's reason), and
 * a way to open it. Folded under the document, except before the RP's agreement is signed (Jovial, 4 Dec: the RP sees
 * every file it submitted, and which GSP rejected and why, until then).
 */
export function DocHistory({ id, versions, onOpen, defaultOpen = false }: { id: string; versions?: DocVersion[]; onOpen: (v: DocVersion) => void; /** Jovial, 4 Dec: open from the start until the agreement is signed, so the RP sees what it sent and what GSP rejected. */ defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  if (!versions?.length) return null;
  return (
    <div className="dhist">
      <button type="button" className="btn btn--link dhist__toggle" aria-expanded={open} aria-controls={`${id}-hist`} onClick={() => setOpen((v) => !v)}>
        <Icon name={open ? 'chevronUp' : 'chevronDown'} size={16} />
        History <span className="num">({versions.length})</span>
      </button>
      {open && (
        <ol id={`${id}-hist`} className="dhist__list" aria-label="Earlier versions, view only">
          {versions.map((v, i) => {
            const st = RP_DOC_STATE[v.state];
            return (
              <li key={`${v.file}-${v.at}-${i}`} className="dhist__item">
                <span className="dhist__top">
                  <button type="button" className="btn btn--link dhist__file" onClick={() => onOpen(v)}>
                    <Icon name="eye" size={14} /> {v.file}
                  </button>
                  <span className={`dhist__st dhist__st--${st.tone}`}>{st.label}</span>
                </span>
                <span className="dhist__meta">
                  Uploaded by {v.by}, {when(v.at)}
                  {v.decidedBy ? ` · ${st.label} by ${v.decidedBy}${v.decidedAt ? `, ${when(v.decidedAt)}` : ''}` : ''}
                </span>
                {v.reason && <span className="dhist__why">{v.reason}</span>}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
