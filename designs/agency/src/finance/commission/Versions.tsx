/**
 * A record's versions (Jovial, 2 Dec, A11): University terms, IP terms, agreements and master partner terms change
 * by version. Each version runs from a day until the next one starts; this sheet lists them newest first, with what
 * changed from the one before and every term in words, and restores an earlier one as a new version (it never
 * rewrites history: lines already priced on a version keep it).
 */
import { useState } from 'react';
import { Sheet } from '../../components/Sheet';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { dayText, type Stamp } from './model';
import { diffWords, type Version, type Words } from './words';

const dayBefore = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};
/** "1 Jan 2025 – 31 Jan 2026", "From 1 Feb 2026", "From the start – 31 Dec 2024". */
export const spanText = (v: { from: string | null; until: string | null }) =>
  v.until ? `${v.from ? dayText(v.from) : 'From the start'} – ${dayText(dayBefore(v.until))}` : v.from ? `From ${dayText(v.from)}` : 'From the start';

export function VersionsSheet<T>({
  open,
  title,
  sub,
  versions,
  words,
  saved,
  onRestore,
  onClose,
}: {
  open: boolean;
  title: string;
  sub?: string;
  versions: Version<T>[];
  words: (body: T) => Words;
  /** Who saved each version, and when, where it's known. */
  saved?: (v: Version<T>) => Stamp | undefined;
  /** Opens the editor with this version's terms, to save as a new version. */
  onRestore?: (body: T, n: number) => void;
  onClose: () => void;
}) {
  const [shown, setShown] = useState<number | null>(null);
  const list = [...versions].reverse();
  return (
    <Sheet open={open} onClose={onClose} wide className="cver" title={title} sub={sub ?? `${versions.length} version${versions.length === 1 ? '' : 's'}. Each applies to enrolments whose intake starts in its dates; lines already invoiced never change.`}>
      <ol className="cver__list">
        {list.map((v, i) => {
          const prev = versions[v.n - 2];
          const diff = prev ? diffWords(words(prev.body), words(v.body)) : [];
          const st = saved?.(v);
          const now = !v.until;
          const all = shown === v.n;
          return (
            <li key={v.n} className={`cver__item${now ? ' is-current' : ''}`}>
              <span className="cver__dot" aria-hidden="true" />
              <div className="cver__card">
                <div className="cver__head">
                  <div className="cver__ht">
                    <p className="cver__name">
                      Version {v.n}
                      {now && <span className="cver__now">In force</span>}
                    </p>
                    <p className="cver__span num">{spanText(v)}</p>
                  </div>
                  {!now && onRestore && (
                    <Button variant="secondary" size="sm" iconLeft={<Icon name="refresh" size={16} />} onClick={() => onRestore(v.body, v.n)}>
                      Restore
                    </Button>
                  )}
                </div>
                {st && (
                  <p className="cver__by">
                    Saved by {st.by}, {new Date(st.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                )}
                {prev ? (
                  diff.length ? (
                    <dl className="cver__diff" aria-label={`What changed in version ${v.n}`}>
                      {diff.map((d) => (
                        <div key={d.label} className="cver__drow">
                          <dt>{d.label}</dt>
                          <dd>
                            <del>
                              <span className="vh">Was: </span>
                              {d.was}
                            </del>
                            <ins>
                              <span className="vh">Now: </span>
                              {d.now}
                            </ins>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="cver__same">Same terms as version {prev.n}: only the dates moved.</p>
                  )
                ) : (
                  <p className="cver__same">The first version.</p>
                )}
                <button type="button" className="btn btn--link cver__toggle" aria-expanded={all} onClick={() => setShown(all ? null : v.n)}>
                  {all ? 'Hide the terms' : `All the terms in version ${v.n}`}
                  <Icon name="chevronDown" size={16} className={all ? 'is-up' : ''} />
                </button>
                {all && (
                  <dl className="cver__all">
                    {words(v.body).map(([k, x]) => (
                      <div key={k} className="cver__arow">
                        <dt>{k}</dt>
                        <dd>{x}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
              {i < list.length - 1 && <span className="cver__line" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
    </Sheet>
  );
}
