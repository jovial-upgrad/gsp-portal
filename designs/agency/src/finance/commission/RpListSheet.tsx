import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { Pager, usePaged } from '../../institution/records/parts';
import type { ctxRps } from './store';

type Rp = ReturnType<typeof ctxRps>[number];
/** One RP in the list, and (when the list has a fourth column) what that column says for it. */
export type RpListRow = { rp: Rp; how?: string };

/**
 * Jovial, 16 Dec: one pop-up for every "N RPs" count in Setup (a notice's Who gets it, an agreement's RPs on it, a master
 * partner's Its RPs). Built for the real portal's ~4,500 RPs: the total in the header, a search by name or RP ID, and a
 * page of 10 at a time (only that page is drawn). Columns: name (opens the RP where the portal can), RP ID, sales region,
 * and an optional fourth (how a notice reaches it, or the RP's agreement).
 */
export function RpListSheet({ open, title, rows, extra, note, openRp, onClose, footer }: { open: boolean; title: string; rows: RpListRow[]; /** The fourth column's heading, when there is one. */ extra?: string; /** A line under the header (how the count is made up). */ note?: ReactNode; openRp?: (id: string) => void; onClose: () => void; footer?: ReactNode }) {
  const [q, setQ] = useState('');
  useEffect(() => setQ(''), [open, title]);
  const t = q.trim().toLowerCase();
  const shown = t ? rows.filter(({ rp }) => rp.name.toLowerCase().includes(t) || (rp.code ?? '').toLowerCase().includes(t)) : rows;
  const pg = usePaged(shown, [q, open, title], 10);
  const n = rows.length;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="iform cset-rpl"
      title={title}
      sub={`${n.toLocaleString('en-GB')} ${n === 1 ? 'RP' : 'RPs'}`}
      footer={
        <div className="asf">
          <div className="asf__acts">
            {footer}
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      }
    >
      {note && <p className="ntrps__note cset-rpl__note">{note}</p>}
      {n ? (
        <>
          <label className="ssearch cset-search cset-rpl__q">
            <Icon name="search" size={18} />
            <span className="vh">Search RPs by name or RP ID</span>
            <input type="search" placeholder="RP name or RP ID" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          {shown.length ? (
            <>
              <div className="stab-wrap">
                <table className="itab cset-rpl__tab">
                  <thead>
                    <tr>
                      <th scope="col">RP</th>
                      <th scope="col">RP ID</th>
                      <th scope="col">Sales region</th>
                      {extra && <th scope="col">{extra}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {pg.rows.map(({ rp, how }) => (
                      <tr key={rp.id}>
                        <td>
                          {openRp ? (
                            <button type="button" className="btn btn--link iw-strong" onClick={() => (onClose(), openRp(rp.id))}>
                              {rp.name}
                            </button>
                          ) : (
                            <span className="iw-strong">{rp.name}</span>
                          )}
                        </td>
                        <td className="num iw-nowrap">{rp.code}</td>
                        <td>{rp.region}</td>
                        {extra && <td>{how}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager pg={pg} what="RPs" />
            </>
          ) : (
            <p className="iempty">
              No RP matches “{q.trim()}”.{' '}
              <button type="button" className="btn btn--link" onClick={() => setQ('')}>
                Clear the search
              </button>
            </p>
          )}
        </>
      ) : (
        <p className="iempty">No RPs yet.</p>
      )}
    </Sheet>
  );
}
