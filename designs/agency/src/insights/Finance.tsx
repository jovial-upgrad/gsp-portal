import { useMemo, useState } from 'react';
import { PageHead } from '../institution/records/parts';
import { groupOf } from '../finance/commission/model';
import type { Result, Tx } from '../finance/commission/engine';
import { ctxUnis, ipName } from '../finance/commission/store';
import type { FxWeek } from '../admin/data/config';
import { pct, rate, type InsightSettings } from './metrics';
import { Card, CsvButton, Seg, Table, Tabs, type Col } from './parts';
import { invoicedOrPaid } from './money';

type Tab = 'ip' | 'rp';
const TABS: [Tab, string][] = [
  ['ip', 'IP analysis'],
  ['rp', 'RP analysis'],
];

/**
 * Finance dashboards (round 4, 18 Nov; Jovial, 3 Dec: only IP and RP analysis for now; receivables ageing, RP
 * payables, write-offs and bonus tracking are gone): read the commission lines themselves, as the product will.
 * Amounts in AUD at this week's rates (Admin › Currency exchange).
 */
export function Finance({ res, fx, s, now }: { res: Result; fx: FxWeek[]; s: InsightSettings; now: number }) {
  const [tab, setTab] = useState<Tab>('ip');
  const aud = useMemo(() => {
    const rows = fx[0]?.rows ?? [];
    return (amount: number, cur: string) => amount * (cur === 'AUD' ? 1 : rows.find((r) => r.code === cur)?.aud ?? 0);
  }, [fx]);
  return (
    <div className="ins">
      <PageHead title="Finance" lead={`From the commission lines, in AUD at the week of ${fx[0]?.week ?? '—'}'s rates. Each table downloads as a CSV.`} />
      <Tabs label="Finance dashboards" value={tab} items={TABS} onPick={setTab} />
      <Margins key={tab} res={res} aud={aud} s={s} now={now} view={tab} />
    </div>
  );
}
type Aud = (amount: number, cur: string) => number;
const money = (x: number) => `AUD ${Math.round(x).toLocaleString('en-GB')}`;
const ipOf = (uni: string) => ipName(ctxUnis().find((u) => u.id === uni)?.ip) || ctxUnis().find((u) => u.id === uni)?.name || uni;

/* IP & RP analysis (Suman, Lav): revenue, RP cost, margin and lifetime value per student */
function Margins({ res, aud, s, now, view }: { res: Result; aud: Aud; s: InsightSettings; now: number; view: Tab }) {
  const [basis, setBasis] = useState<'paid' | 'billed' | 'all'>('billed');
  // Lav, 19 Nov: RP COS % counts standard and additional commission only (bonuses out), with additional switchable
  const [withAddl, setWithAddl] = useState<'with' | 'without'>('with');
  const cosType = (t: Tx) => s.cosTypes.includes(t.type) && (withAddl === 'with' || t.type !== s.cosOptional);
  const [ipBy, setIpBy] = useState<'ip' | 'uni' | 'level'>('ip');
  // 3 Dec (Jovial): two views, IP analysis (by IP, university or course level) and RP analysis (by RP)
  const by: 'ip' | 'uni' | 'level' | 'rp' = view === 'rp' ? 'rp' : ipBy;
  const since = new Date(now);
  since.setMonth(since.getMonth() - s.analysisMonths);
  const from = since.toISOString().slice(0, 10);
  const inWindow = (t: Tx) => t.trigger >= from;
  // which lines count: paid only; invoiced or paid; or everything expected (not the ones that don't count)
  const counts = (t: Tx) => {
    const g = groupOf(t.side, t.status);
    if (g === 'none') return false;
    if (basis === 'paid') return g === 'paid';
    if (basis === 'billed') return invoicedOrPaid(t);
    return true;
  };
  const lines = res.txs.filter((t) => inWindow(t) && counts(t));
  const key = (t: Tx) => ({ ip: ipOf(t.uni), uni: t.uniName, rp: t.rpName, level: t.level })[by];
  const groups = new Map<string, Tx[]>();
  lines.forEach((t) => groups.set(key(t), [...(groups.get(key(t)) ?? []), t]));
  const isBonus = (t: Tx) => !s.directTypes.includes(t.type);
  const lifeBy = new Map<string, { paid: number; students: number }>();
  {
    const paidUni = res.txs.filter((t) => t.side === 'uni' && groupOf(t.side, t.status) === 'paid');
    const g = new Map<string, Tx[]>();
    paidUni.forEach((t) => g.set(key(t), [...(g.get(key(t)) ?? []), t]));
    g.forEach((l, k) => lifeBy.set(k, { paid: l.reduce((a, t) => a + aud(t.amount, t.currency), 0), students: new Set(l.map((t) => t.app)).size }));
  }
  const rows = [...groups.entries()].map(([k, l]) => {
    const uni = l.filter((t) => t.side === 'uni');
    const rp = l.filter((t) => t.side === 'rp');
    const direct = uni.filter((t) => !isBonus(t)).reduce((a, t) => a + aud(t.amount, t.currency), 0);
    const bonus = uni.filter(isBonus).reduce((a, t) => a + aud(t.amount, t.currency), 0);
    const cos = rp.reduce((a, t) => a + aud(t.amount, t.currency), 0);
    const cosRp = rp.filter(cosType).reduce((a, t) => a + aud(t.amount, t.currency), 0);
    const cosUni = uni.filter(cosType).reduce((a, t) => a + aud(t.amount, t.currency), 0);
    const students = new Set(l.map((t) => t.app)).size;
    const gross = direct + bonus;
    // R161 (Jovial, 18 Nov): lifetime value = commission received (paid University → GSP lines) since the start, per student
    const life = lifeBy.get(k);
    return { k, direct, bonus, gross, cos, cosRp, cosUni, students, margin: gross - cos, ltv: life && life.students ? life.paid / life.students : 0, perStudent: students ? (gross - cos) / students : 0 };
  }).sort((a, b) => b.gross - a.gross);
  type R = (typeof rows)[number];
  const m = (x: number) => Math.round(x).toLocaleString('en-GB');
  const cols: Col<R>[] = [
    { h: { ip: 'Institution partner', uni: 'University', rp: 'RP', level: 'Course level' }[by], v: (r) => r.k },
    { h: 'Students', n: true, v: (r) => r.students },
    { h: 'Direct commission', n: true, v: (r) => m(r.direct), csv: (r) => Math.round(r.direct) },
    { h: 'Bonus / additional', n: true, v: (r) => m(r.bonus), csv: (r) => Math.round(r.bonus) },
    { h: 'Gross revenue', n: true, v: (r) => m(r.gross), csv: (r) => Math.round(r.gross) },
    { h: 'RP COS', n: true, v: (r) => m(r.cos), csv: (r) => Math.round(r.cos) },
    { h: `RP COS % (${withAddl === 'with' ? s.cosTypes.join(' + ').toLowerCase() : s.cosTypes.filter((x) => x !== s.cosOptional).join(' + ').toLowerCase()})`, n: true, v: (r) => pct(rate(r.cosRp, r.cosUni)) },
    { h: 'Gross profit', n: true, v: (r) => m(r.margin), csv: (r) => Math.round(r.margin) },
    { h: 'Gross margin %', n: true, v: (r) => pct(rate(r.margin, r.gross)) },
    { h: 'LTV per student (received, since the start)', n: true, v: (r) => m(r.ltv), csv: (r) => Math.round(r.ltv) },
    { h: 'Gross profit per student', n: true, v: (r) => <span className={r.perStudent < s.marginPerStudent ? '' : 'cfg__strong'}>{m(r.perStudent)}</span>, csv: (r) => Math.round(r.perStudent) },
  ];
  const good = rows.filter((r) => r.perStudent >= s.marginPerStudent);
  return (
    <>
      <div className="ins-stats">
        <div className="ins-stat"><span className="ins-stat__k">Gross revenue</span><span className="ins-stat__n">{money(rows.reduce((a, r) => a + r.gross, 0))}</span><span className="ins-stat__sub">last {s.analysisMonths} months</span></div>
        <div className="ins-stat"><span className="ins-stat__k">RP COS</span><span className="ins-stat__n">{money(rows.reduce((a, r) => a + r.cos, 0))}</span></div>
        <div className="ins-stat"><span className="ins-stat__k">Gross profit</span><span className="ins-stat__n">{money(rows.reduce((a, r) => a + r.margin, 0))}</span></div>
        <div className="ins-stat"><span className="ins-stat__k">{`Gross profit ≥ AUD ${s.marginPerStudent}/student`}</span><span className="ins-stat__n">{good.length}</span><span className="ins-stat__sub">of {rows.length}</span></div>
      </div>
      <Card title="Revenue, RP cost and gross profit" sub={`Lines with a payable date in the last ${s.analysisMonths} months (a setting) · ${basis === 'paid' ? 'paid only' : basis === 'billed' ? 'invoiced or paid' : 'everything expected'} · gross profit = revenue minus commission; RP COS % = RP over university, ${s.cosTypes.join(' and ').toLowerCase()} only (bonuses out)`} flush action={<span className="ins-acts"><Seg label="RP COS %" value={withAddl} items={[['with', `With ${s.cosOptional.toLowerCase()}`], ['without', `Without ${s.cosOptional.toLowerCase()}`]]} onPick={setWithAddl} /><Seg label="Count" value={basis} items={[['paid', 'Paid'], ['billed', 'Invoiced or paid'], ['all', 'All expected']]} onPick={setBasis} />{view === 'ip' && <Seg label="By" value={ipBy} items={[['ip', 'IP'], ['uni', 'University'], ['level', 'Course level']]} onPick={setIpBy} />}<CsvButton name={view === 'rp' ? 'rp-analysis' : 'ip-analysis'} rows={rows} cols={cols} /></span>}>
        <Table rows={rows} cols={cols} rowKey={(r) => r.k} />
      </Card>
    </>
  );
}
