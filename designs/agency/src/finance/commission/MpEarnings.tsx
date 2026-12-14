/**
 * A master partner's Earnings (Jovial, 2 Dec): what GSP pays it on its RPs' students, from the same commission lines
 * Finance sees (the engine's MP lines). Tiles for Expected, Ready to invoice and Paid (per currency); the lines GSP asked
 * it to invoice, with Upload invoice (one invoice can cover the lines of all its RPs); and every line with the RP and the
 * student it's for. The MP sees amounts and the course, never GSP's working or the calculation ID.
 */
import { useMemo, useState } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { NoMatch, PageHead, Toast, Tiles } from '../../institution/records/parts';
import type { Application } from '../../data/applications';
import type { Student } from '../../data/students';
import { rpToSend, sumBy, totalsText, type Tx } from './engine';
import { GROUPS, dayText, groupOf, money, type GroupKey } from './model';
import { StatusPill } from './parts';
import { UploadSheet } from './Earnings';
import { mpName, uploadRpInvoice, useComm, useLines } from './store';
import '../../institution/work/work.css';
import './earnings-n.css';

type MpTile = GroupKey | 'send';
/** The MP's lines and its tiles (Expected, Ready to invoice, Paid, Invoices to send), from the engine's MP lines: one code path for Earnings and Home. */
function useMpTiles(mp: string, apps: Application[], students: Student[]) {
  const res = useLines(apps, students);
  const mine = useMemo(() => res.txs.filter((t) => t.side === 'rp' && t.mp === mp && t.rpSees !== false).sort((a, b) => b.due.localeCompare(a.due)), [res, mp]);
  const toSend = rpToSend(mine);
  const live = mine.filter((t) => groupOf('rp', t.status) !== 'none');
  const of = (k: GroupKey) => live.filter((t) => groupOf('rp', t.status) === k);
  const tiles: { key: MpTile; n: number; label: string; sub: string; tone: 'you' | 'grey' }[] = [
    ...GROUPS.filter((g) => g.tab).map((g) => ({ key: g.key as GroupKey, n: of(g.key).length, label: g.label, sub: totalsText(sumBy(of(g.key))), tone: (of(g.key).length ? 'you' : 'grey') as 'you' | 'grey' })),
    { key: 'send' as const, n: toSend.length, label: 'Invoices to send', sub: totalsText(sumBy(toSend)), tone: (toSend.length ? 'you' : 'grey') as 'you' | 'grey' },
  ];
  return { mine, toSend, of, tiles };
}

/** Jovial, 2 Dec: the MP's Home shows its commission tiles (per currency); each opens Earnings on that tile. */
export function MpEarningTiles({ mp, onPick, apps = [], students = [] }: { mp: string; onPick: (k: MpTile) => void; apps?: Application[]; students?: Student[] }) {
  const { tiles } = useMpTiles(mp, apps, students);
  return <Tiles label="Your commission" value="" onPick={(k) => onPick(k as MpTile)} items={tiles} />;
}

export function MpEarnings({ mp, me = '', apps = [], students = [], start = '' }: { mp: string; me?: string; apps?: Application[]; students?: Student[]; /** The tile to open on (from Home). */ start?: MpTile | '' }) {
  const s = useComm();
  const name = mpName(mp);
  const { mine, toSend, of, tiles } = useMpTiles(mp, apps, students);
  const [tile, setTile] = useState<MpTile | ''>(start);
  const [upload, setUpload] = useState(false);
  const [msg, setMsg] = useState<{ text: string; key: number } | null>(null);
  const shown = tile === 'send' ? toSend : tile ? of(tile) : mine;
  const rps = [...new Set(mine.map((t) => t.viaRpName ?? ''))].filter(Boolean).sort();
  return (
    <div className="ipage cearn cmp-earn ern">
      {/* Nesil's layout (15 Dec): her page head, the tiles, and the lines in a card with its heading */}
      <PageHead title="Commission" lead={`What GSP pays ${name} on its RPs’ students${rps.length ? ` (${rps.join(', ')})` : ''}, and when. In each university’s currency.`}>
        {toSend.length > 0 && (
          <Button iconLeft={<Icon name="upload" size={18} />} onClick={() => setUpload(true)}>
            Upload invoice
          </Button>
        )}
      </PageHead>
      <Tiles label="Commission" value={tile} onPick={setTile} items={tiles} />
      <section className="card stable ern-lines" aria-labelledby="cmp-lines">
        <div className="ern-lines__head">
          <h2 className="ern-h2" id="cmp-lines">
            {tile ? tiles.find((x) => x.key === tile)?.label : 'Commission lines'}
          </h2>
          <p className="ern-lead">What GSP pays you, line by line, with the RP and the student each is for. In the university’s currency.</p>
        </div>
        {shown.length ? (
          <div className="stab-wrap">
            <table className="itab ern-tab cstack">
              <caption className="vh">{`${name}: commission lines`}</caption>
              <thead>
                <tr>
                  <th scope="col">Student and course</th>
                  <th scope="col">RP</th>
                  <th scope="col">What it’s for</th>
                  <th scope="col" className="ern-r">
                    Amount
                  </th>
                  <th scope="col">Due</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((t: Tx) => (
                  <tr key={t.id}>
                    <td>
                      <span className="ern-strong">
                        {t.student} · <span className="num">{t.app}</span>
                      </span>
                      <span className="ern-sub ern-course">
                        {t.course} · {t.uniName}
                      </span>
                    </td>
                    <td className="cstack__half" data-k="RP">
                      {t.viaRpName}
                    </td>
                    <td className="ern-for cstack__half" data-k="What it’s for">
                      {t.rpWhat}
                      <span className="ern-sub num">{t.id}</span>
                    </td>
                    <td className="num ern-r cstack__half" data-k="Amount">
                      {money(t.amount, t.currency)}
                    </td>
                    <td className="num ern-date cstack__half" data-k="Due">
                      {t.due ? dayText(t.due) : '—'}
                    </td>
                    <td className="cstack__half" data-k="Status">
                      <StatusPill s={t.status} rpView />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : tile ? (
          <NoMatch what="lines" onClear={() => setTile('')} />
        ) : (
          <p className="ern-none">{`No commission lines for ${name} yet: they appear when its RPs’ students enrol.`}</p>
        )}
      </section>
      <UploadSheet
        open={upload}
        lines={toSend}
        maxMb={s.settings.maxFileMb}
        onClose={() => setUpload(false)}
        onSend={(file, txs) => {
          uploadRpInvoice(mp, file, txs, me || name);
          setUpload(false);
          setMsg({ text: `Invoice ${file.name} sent to GSP for ${txs.length} ${txs.length === 1 ? 'line' : 'lines'}.`, key: Date.now() });
        }}
      />
      <Toast msg={msg} />
    </div>
  );
}
