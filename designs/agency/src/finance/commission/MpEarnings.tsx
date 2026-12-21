/**
 * A master partner's commission tiles on its Home (R751, 21 Dec: its Commission page is the RP's page, Earnings.tsx, read
 * for the MP). Was: a master partner's Earnings (Jovial, 2 Dec): what GSP pays it on its RPs' students, from the same commission lines
 * Finance sees (the engine's MP lines). Tiles for Expected, Ready to invoice and Paid (per currency); the lines GSP asked
 * it to invoice, with Upload invoice (one invoice can cover the lines of all its RPs); and every line with the RP and the
 * student it's for. The MP sees amounts and the course, never GSP's working or the calculation ID.
 */
import { useMemo } from 'react';
import { Tiles } from '../../institution/records/parts';
import type { Application } from '../../data/applications';
import type { Student } from '../../data/students';
import { rpToSend, sumBy, totalsText } from './engine';
import { GROUPS, groupOf, type GroupKey } from './model';
import { useLines } from './store';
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
