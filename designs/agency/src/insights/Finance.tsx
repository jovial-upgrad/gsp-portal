import { useMemo, useState } from 'react';
import { lineAud } from './money';
import { PageHead } from '../institution/records/parts';
import { groupOf } from '../finance/commission/model';
import type { Result, Tx } from '../finance/commission/engine';
import { ctxUnis, ipName } from '../finance/commission/store';
import type { FxWeek, ProgramLevel } from '../admin/data/config';
import { pct, rate, type InsightSettings } from './metrics';
import { Card, CsvButton, Seg, Table, Tabs, type Col } from './parts';
import { tabList, type TabOf } from './access';

type Tab = TabOf<'finance'>;

/**
 * Finance dashboards (round 4, 18 Nov; Jovial, 3 Dec: only IP and RP analysis for now; receivables ageing, RP
 * payables, write-offs and bonus tracking are gone): read the commission lines themselves, as the product will.
 * Amounts in AUD at this week's rates (Admin › Currency exchange).
 */
export function Finance({ res, fx, s, now, levels = [], tabs = tabList('finance') }: { /** 8 Dec: the tabs this role sees (Admin › Permission Roles › Dashboards). */ tabs?: [Tab, string][]; res: Result; fx: FxWeek[]; s: InsightSettings; now: number; /** Q24 (Jovial, 8 Dec): Admin's program levels, so a line with a level's old name groups under its new one. */ levels?: ProgramLevel[] }) {
  const [want, setTab] = useState<Tab>(tabs[0][0]);
  const tab: Tab = tabs.some(([t]) => t === want) ? want : tabs[0][0];
  const aud = useMemo(() => {
    const rows = fx[0]?.rows ?? [];
    return (amount: number, cur: string) => amount * (cur === 'AUD' ? 1 : rows.find((r) => r.code === cur)?.aud ?? 0);
  }, [fx]);
  return (
    <div className="ins">
      <PageHead title="Finance" lead={`From the paid commission lines, in AUD at the rates of the week of ${fx[0]?.week ? dayWords(fx[0].week) : '—'}.`} />
      <Tabs label="Finance dashboards" value={tab} items={tabs} onPick={setTab} />
      <Margins key={tab} res={res} aud={aud} s={s} now={now} view={tab} levelOf={(l) => levels.find((x) => x.name === l || x.was?.includes(l))?.name ?? l} />
    </div>
  );
}
type Aud = (amount: number, cur: string) => number;
// D5 (8 Dec): dates in copy read "7 Dec 2026", never ISO
const dayWords = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const money = (x: number) => `AUD ${Math.round(x).toLocaleString('en-GB')}`;
const ipOf = (uni: string) => ipName(ctxUnis().find((u) => u.id === uni)?.ip) || ctxUnis().find((u) => u.id === uni)?.name || uni;

/* IP & RP analysis (Suman, Lav): revenue, RP cost, margin and lifetime value per student */
function Margins({ res, aud, s, now, view, levelOf }: { res: Result; aud: Aud; s: InsightSettings; now: number; view: Tab; levelOf: (l: string) => string }) {
  // Lav, 19 Nov: RP COS % counts standard and additional commission only (bonuses out), with additional switchable
  const [withAddl, setWithAddl] = useState<'with' | 'without'>('with');
  const cosType = (t: Tx) => s.cosTypes.includes(t.type) && (withAddl === 'with' || !s.cosOptional || t.type !== s.cosOptional);
  const [ipBy, setIpBy] = useState<'ip' | 'uni' | 'level'>('ip');
  // 3 Dec (Jovial): two views, IP analysis (by IP, university or course level) and RP analysis (by RP)
  const by: 'ip' | 'uni' | 'level' | 'rp' = view === 'rp' ? 'rp' : ipBy;
  const since = new Date(now);
  since.setMonth(since.getMonth() - s.analysisMonths);
  const from = since.toISOString().slice(0, 10);
  const inWindow = (t: Tx) => t.trigger >= from;
  // Jovial, 7 Dec: paid lines only (money GSP received, money GSP paid out), no Invoiced or All expected
  const counts = (t: Tx) => groupOf(t.side, t.status) === 'paid' && !t.creditSettled; // R491: settled by a credit note: counts toward nothing
  const lines = res.txs.filter((t) => inWindow(t) && counts(t));
  const key = (t: Tx) => ({ ip: ipOf(t.uni), uni: t.uniName, rp: t.rpName, level: levelOf(t.level) })[by];
  const groups = new Map<string, Tx[]>();
  lines.forEach((t) => groups.set(key(t), [...(groups.get(key(t)) ?? []), t]));
  const isBonus = (t: Tx) => !s.directTypes.includes(t.type);
  const lifeBy = new Map<string, { paid: number; students: number }>();
  {
    const paidUni = res.txs.filter((t) => t.side === 'uni' && groupOf(t.side, t.status) === 'paid' && !t.creditSettled);
    const g = new Map<string, Tx[]>();
    paidUni.forEach((t) => g.set(key(t), [...(g.get(key(t)) ?? []), t]));
    g.forEach((l, k) => lifeBy.set(k, { paid: l.reduce((a, t) => a + lineAud(t, aud), 0), students: new Set(l.map((t) => t.student)).size }));
  }
  const rows = [...groups.entries()].map(([k, l]) => {
    const uni = l.filter((t) => t.side === 'uni');
    const rp = l.filter((t) => t.side === 'rp');
    const direct = uni.filter((t) => !isBonus(t)).reduce((a, t) => a + lineAud(t, aud), 0);
    const bonus = uni.filter(isBonus).reduce((a, t) => a + lineAud(t, aud), 0);
    const cos = rp.reduce((a, t) => a + lineAud(t, aud), 0);
    const cosRp = rp.filter(cosType).reduce((a, t) => a + lineAud(t, aud), 0);
    const cosUni = uni.filter(cosType).reduce((a, t) => a + lineAud(t, aud), 0);
    // Jovial, 7 Dec: distinct students, not applications
    const students = new Set(l.map((t) => t.student)).size;
    const gross = direct + bonus;
    // R161 (Jovial, 18 Nov): lifetime value = commission received (paid University → GSP lines) since the start, per student
    const life = lifeBy.get(k);
    return { k, direct, bonus, gross, cos, cosRp, cosUni, students, margin: gross - cos, ltv: life && life.students ? life.paid / life.students : 0, perStudent: students ? (gross - cos) / students : 0 };
  }).sort((a, b) => b.gross - a.gross);
  type R = (typeof rows)[number];
  const m = (x: number) => Math.round(x).toLocaleString('en-GB');
  // D17 (8 Dec): the currency in every money heading; RP cost of sales spelled out, with what it counts in its tooltip
  const cosWordsT = s.cosTypes.filter((x) => withAddl === 'with' || x !== s.cosOptional).join(' and ').toLowerCase();
  const cols: Col<R>[] = [
    { h: { ip: 'Institution partner', uni: 'University', rp: 'RP', level: 'Course level' }[by], v: (r) => r.k },
    { h: 'Students', n: true, v: (r) => r.students, tip: 'Each student once' },
    { h: 'Direct commission (AUD)', n: true, v: (r) => m(r.direct), csv: (r) => Math.round(r.direct) },
    { h: 'Bonus and additional (AUD)', n: true, v: (r) => m(r.bonus), csv: (r) => Math.round(r.bonus) },
    { h: 'Gross revenue (AUD)', n: true, v: (r) => m(r.gross), csv: (r) => Math.round(r.gross), tip: 'Direct commission plus bonus and additional' },
    { h: 'RP cost of sales (AUD)', n: true, v: (r) => m(r.cos), csv: (r) => Math.round(r.cos), tip: 'What GSP paid the RPs on these lines' },
    { h: 'RP cost of sales %', n: true, v: (r) => pct(rate(r.cosRp, r.cosUni)), tip: `The RP's ${cosWordsT} over the university's (bonuses out)` },
    { h: 'Gross profit (AUD)', n: true, v: (r) => m(r.margin), csv: (r) => Math.round(r.margin), tip: 'Gross revenue minus RP cost of sales' },
    { h: 'Gross margin %', n: true, v: (r) => pct(rate(r.margin, r.gross)) },
    { h: 'Lifetime value a student (AUD)', n: true, v: (r) => m(r.ltv), csv: (r) => Math.round(r.ltv), tip: 'Since the start: money received from the universities ÷ their students' },
    { h: 'Gross profit a student (AUD)', n: true, v: (r) => <span className={r.perStudent < s.marginPerStudent ? '' : 'cfg__strong'}>{m(r.perStudent)}</span>, csv: (r) => Math.round(r.perStudent) },
  ];
  const good = rows.filter((r) => r.perStudent >= s.marginPerStudent);
  const what = { ip: 'institution partners', uni: 'universities', rp: 'RPs', level: 'course levels' }[by];
  return (
    <>
      <div className="ins-stats">
        <div className="ins-stat"><span className="ins-stat__k">Gross revenue</span><span className="ins-stat__n">{money(rows.reduce((a, r) => a + r.gross, 0))}</span><span className="ins-stat__sub">last {s.analysisMonths} months</span></div>
        <div className="ins-stat"><span className="ins-stat__k">RP cost of sales</span><span className="ins-stat__n">{money(rows.reduce((a, r) => a + r.cos, 0))}</span></div>
        <div className="ins-stat"><span className="ins-stat__k">Gross profit</span><span className="ins-stat__n">{money(rows.reduce((a, r) => a + r.margin, 0))}</span></div>
        <div className="ins-stat"><span className="ins-stat__k">{`AUD ${s.marginPerStudent.toLocaleString('en-GB')} or more gross profit a student`}</span><span className="ins-stat__n">{good.length}</span><span className="ins-stat__sub">of {rows.length} {what}</span></div>
      </div>
      {/* D18 (8 Dec): the choices on their own row above the table (a segmented control, not tabs: the page already has tabs); additional commission is a tick */}
      <div className="ins-ctrls ins-ctrls--fin">
        {view === 'ip' && <Seg label="Group by" value={ipBy} items={[['ip', 'Institution partner'], ['uni', 'University'], ['level', 'Course level']]} onPick={setIpBy} />}
        {s.cosOptional && (
          <label className="ins-tick">
            <input type="checkbox" checked={withAddl === 'with'} onChange={(e) => setWithAddl(e.target.checked ? 'with' : 'without')} />
            {`Count ${s.cosOptional.toLowerCase()} in RP cost of sales %`}
          </label>
        )}
      </div>
      <Card title="Revenue, RP cost and gross profit" sub={`Paid lines with a payable date in the last ${s.analysisMonths} months.`} info={`The window is a Dashboard setting. Students: each student once. Gross profit = gross revenue minus RP cost of sales. RP cost of sales % = the RP's ${cosWordsT} over the university's (bonuses out). Lifetime value a student is since the start: money received from the universities ÷ their students.`} flush action={<CsvButton name={view === 'rp' ? 'rp-analysis' : 'ip-analysis'} rows={rows} cols={cols} />}>
        <Table rows={rows} cols={cols} rowKey={(r) => r.k} />
      </Card>
    </>
  );
}
