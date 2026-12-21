import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { PageHead, Pager, RecordTabs, downloadCsv, usePaged } from '../../institution/records/parts';
import type { FxWeek } from '../data/config';
import { dashSource, type DashLine as Line, shownTabs, useOpenLines } from './source';
import { TODAY } from './data';
import { Seg, fmt, longDate } from './shared';
import { useSettings } from './settings';
import { MultiPick } from '../../components/MultiPick';
import { ctxUnis, ipName } from '../../finance/commission/store';
import { TileCards } from './StatCards';

/**
 * Dashboards › Finance (Nesil, 9 Dec; Jovial's design guide, 9 Dec): is our money good. Revenue, what GSP pays RPs
 * and what's left, by university, course level or RP. It counts **paid commission lines only** (the Finance portal's
 * records, no sample of its own), paid in the last 12 months, each in AUD at Currency Exchange's rate when it was first made (no weeks, 15 Dec); was: the week it
 * was paid. It ignores the shared filter bar. RP cost counts paid RP lines only (Jovial, 9 Dec), so a university whose
 * RPs aren't paid yet shows a high margin: the RP cost tile says what's still to pay.
 */

/** Said on every Finance card (Jovial, 15 Dec). */
const NOTE = 'Paid lines to today: the dashboards’ shared filters and Data as of don’t apply; the filters on this page do.';

type Tab = 'ip' | 'rp';
const TABS: { key: Tab; label: string }[] = [
  { key: 'ip', label: 'IP analysis' },
  { key: 'rp', label: 'RP analysis' },
];
type GroupBy = 'uni' | 'level';

/** RP lines GSP owes now: the university has paid, the RP's invoice is on its way or in. */
const OWED = new Set(['Ready to request', 'Invoice pending', 'Invoice in review', 'Re-upload invoice', 'Approved']);


const aud = (n: number) => `AUD ${fmt(Math.round(n))}`;
/** A tile's money: AUD small before the number, so a big amount stays on one line. */
const audN = (n: number) => (
  <>
    <span className="unit">AUD</span> {fmt(Math.round(n))}
  </>
);
const pct1 = (n: number, of: number) => (of ? `${((n / of) * 100).toFixed(1)}%` : '—');
const monthsBack = (iso: string, m: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - m);
  return d.toISOString().slice(0, 10);
};

/** One AUD value per line: paid lines at the rate of the week they were paid (or the oldest week kept), the rest at this week's. */
export function inAud(fx: FxWeek[]) {
  const weeks = [...fx].sort((a, b) => a.week.localeCompare(b.week));
  const rate = (cur: string, on?: string) => {
    if (cur === 'AUD') return 1;
    const w = on ? [...weeks].reverse().find((x) => x.week <= on) ?? weeks[0] : weeks[weeks.length - 1];
    return w?.rows.find((r) => r.code === cur)?.aud ?? 1;
  };
  return (l: Line) => l.amount * rate(l.currency, l.paidOn);
}

type Row = {
  name: string;
  uni: Line[];
  rp: Line[];
  students: number;
  direct: number;
  bonus: number;
  revenue: number;
  rpCost: number;
  rpPct: string;
  gp: number;
  margin: string;
  gpStudent: number;
  ltv: number;
};

export function DashFinance() {
  // the analysis window (months) and "good" gross profit a student (AUD): Dashboard Settings
  // Jovial, 15 Dec: direct line types, RP cost of sales types and the type the tick can leave out, all from the settings
  const { financeWindow: WINDOW, goodGp: GOOD_GP, directTypes, rpCostTypes } = useSettings();
  const DIRECT = useMemo(() => new Set(directTypes), [directTypes]);
  const RP_COST = useMemo(() => new Set(rpCostTypes), [rpCostTypes]);
  // Jovial, 15 Dec 15:27: no "Can be left out" setting and no tick: RP cost of sales % counts every RP cost type
  // Jovial, 14 Dec (late): only the tabs the role may see (Permission Roles › Dashboards)
  const tabs = shownTabs('finance', TABS);
  const [tab0, setTab] = useState<Tab>(tabs[0]?.key ?? 'ip');
  const tab = tabs.some((t) => t.key === tab0) ? tab0 : tabs[0]?.key ?? 'ip';
  const [groupBy, setGroupBy] = useState<GroupBy>('uni');
  const [sheet, setSheet] = useState<{ title: string; lines: Line[] } | null>(null);
  // 15 Dec (Jovial): an amount opens its lines on Commission lines; the pop-up only where the role has none
  const open = useOpenLines<Line>((title, lines) => setSheet({ title, lines }));

  const { lines: allLines, value, levelOf } = useMemo(() => {
    // 14 Dec: the platform's commission lines, each in the AUD the commission pages show for it
    const all = dashSource().lines;
    return { lines: all, value: (l: Line) => l.aud, levelOf: (l: Line) => l.level || 'Other' };
  }, []);
  // Jovial, 15 Dec 15:16: this page's own filters. IP analysis: Institution partners, Universities, Destinations; RP
  // analysis: Sales regions, RPs. Options come from the lines; they narrow the totals and the table alike.
  const [fIp, setFIp] = useState<string[]>([]);
  const [fUni, setFUni] = useState<string[]>([]);
  const [fDest, setFDest] = useState<string[]>([]);
  const [fReg, setFReg] = useState<string[]>([]);
  const [fRp, setFRp] = useState<string[]>([]);
  const unisCtx = useMemo(() => ctxUnis(), []);
  const uniRec = (name: string) => unisCtx.find((u) => u.name === name);
  const ipOfLine = (l: Line) => (uniRec(l.uni)?.ip ? ipName(uniRec(l.uni)!.ip) || 'Direct with the university' : 'Direct with the university');
  const destOfLine = (l: Line) => uniRec(l.uni)?.country ?? '';
  const opts = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();
  const lines = allLines.filter((l) =>
    tab === 'ip'
      ? (!fIp.length || fIp.includes(ipOfLine(l))) && (!fUni.length || fUni.includes(l.uni)) && (!fDest.length || fDest.includes(destOfLine(l)))
      : (!fReg.length || fReg.includes(l.region)) && (!fRp.length || fRp.includes(l.rp)),
  );
  const filtering = tab === 'ip' ? fIp.length + fUni.length + fDest.length > 0 : fReg.length + fRp.length > 0;
  const from = monthsBack(TODAY, WINDOW);
  const inWindow = (l: Line) => !!l.paidOn && l.paidOn > from && l.paidOn <= TODAY;
  const paid = lines.filter((l) => l.status === 'Paid' && inWindow(l));
  const paidUni = paid.filter((l) => l.side === 'uni');
  const paidRp = paid.filter((l) => l.side === 'rp' && RP_COST.has(l.type));

  const keyOf = (l: Line) => (tab === 'rp' ? l.rp : groupBy === 'level' ? levelOf(l) : l.uni);
  const head = tab === 'rp' ? 'RP' : groupBy === 'level' ? 'Course level' : 'University';
  const sum = (l: Line[]) => l.reduce((t, x) => t + value(x), 0);

  const build = (name: string, uni: Line[], rp: Line[]): Row => {
    const studentsOf = new Set(uni.map((l) => l.student));
    const students = studentsOf.size;
    const direct = sum(uni.filter((l) => DIRECT.has(l.type)));
    const bonus = sum(uni.filter((l) => !DIRECT.has(l.type)));
    const revenue = direct + bonus;
    const rpCost = sum(rp);
    const gp = revenue - rpCost;
    // lifetime value: everything the universities pay or are due to pay for these students, every study period
    const life = lines.filter((l) => l.side === 'uni' && l.status !== 'Not payable' && studentsOf.has(l.student) && (name === '' || keyOf(l) === name));
    return {
      name,
      uni,
      rp,
      students,
      direct,
      bonus,
      revenue,
      rpCost,
      rpPct: pct1(rpCost, revenue),
      gp,
      margin: pct1(gp, revenue),
      gpStudent: students ? gp / students : 0,
      ltv: students ? sum(life) / students : 0,
    };
  };

  const rows = useMemo(() => {
    const names = [...new Set([...paidUni, ...paidRp].map(keyOf))];
    return names
      .map((n) => build(n, paidUni.filter((l) => keyOf(l) === n), paidRp.filter((l) => keyOf(l) === n)))
      .sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name));
  }, [tab, groupBy, WINDOW, DIRECT, RP_COST]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = build('', paidUni, paidRp);
  const good = rows.filter((r) => r.students && r.gpStudent >= GOOD_GP);
  const owed = lines.filter((l) => l.side === 'rp' && OWED.has(l.status));
  const pg = usePaged(rows, [tab, groupBy], 10);
  const what = tab === 'rp' ? 'RPs' : groupBy === 'level' ? 'course levels' : 'universities';

  const csv = () =>
    downloadCsv(`finance-${tab === 'rp' ? 'rp' : groupBy}-analysis.csv`, [
      [head, 'Students', 'Direct commission (AUD)', 'Bonus and additional (AUD)', 'Gross revenue (AUD)', 'RP cost of sales (AUD)', 'RP cost of sales %', 'Gross profit (AUD)', 'Gross margin %', 'Gross profit a student (AUD)', 'Lifetime value a student (AUD)'],
      ...rows.map((r) => [r.name, r.students, Math.round(r.direct), Math.round(r.bonus), Math.round(r.revenue), Math.round(r.rpCost), r.rpPct, Math.round(r.gp), r.margin, Math.round(r.gpStudent), Math.round(r.ltv)]),
    ]);

  return (
    <div className="ipage dov dad dsa dfi">
      <PageHead title="Finance" lead={`From the paid commission lines of the last ${WINDOW} months, in AUD: each line’s own, at Currency Exchange’s rate when the line was first made.`} />
      <RecordTabs id="dfi-tab" label="Finance sections" tabs={tabs} tab={tab} setTab={setTab} />
      <div id="dfi-tab-panel" role="tabpanel" aria-labelledby={`dfi-tab-${tab}`} className="dad__panel">
        <div className="dfi__filters" role="group" aria-label="Filters">
          {tab === 'ip' ? (
            <>
              <MultiPick id="dfi-f-ip" label="Institution partners" value={fIp} options={opts(allLines.filter((l) => l.side === 'uni').map(ipOfLine))} onChange={setFIp} empty="All institution partners" search />
              <MultiPick id="dfi-f-uni" label="Universities" value={fUni} options={opts(allLines.map((l) => l.uni))} onChange={setFUni} empty="All universities" search />
              <MultiPick id="dfi-f-dest" label="Destinations" value={fDest} options={opts(allLines.map(destOfLine))} onChange={setFDest} empty="All destinations" />
            </>
          ) : (
            <>
              <MultiPick id="dfi-f-reg" label="Sales regions" value={fReg} options={opts(allLines.map((l) => l.region))} onChange={setFReg} empty="All sales regions" />
              <MultiPick id="dfi-f-rp" label="RPs" value={fRp} options={opts(allLines.filter((l) => !fReg.length || fReg.includes(l.region)).map((l) => l.rp))} onChange={setFRp} empty="All RPs" search />
            </>
          )}
          {filtering && (
            <button type="button" className="btn btn--link" onClick={() => [setFIp, setFUni, setFDest, setFReg, setFRp].forEach((f) => f([]))}>
              Clear filters
            </button>
          )}
        </div>
        <TileCards<Line>
          label="Totals"
          open={open}
          items={[
            { k: 'students', label: 'Students', rows: paidUni, n: fmt(total.students), line: 'with a paid line from their university', art: 'people', hue: 'blue' },
            { k: 'revenue', label: 'Gross revenue', rows: paidUni, n: audN(total.revenue), line: total.bonus ? `${aud(total.direct)} direct, ${aud(total.bonus)} bonus and additional` : 'All direct commission', art: 'deposits', hue: 'cyan' },
            { k: 'rpcost', label: 'RP cost of sales', rows: paidRp, n: audN(total.rpCost), line: `${total.rpPct} of revenue; ${aud(sum(owed))} still to pay`, art: 'send', hue: 'violet' },
            { k: 'gp', label: 'Gross profit', rows: paid, n: audN(total.gp), line: `${total.margin} margin`, art: 'stamp', hue: 'green' },
            { k: 'good', label: `${aud(GOOD_GP)} or more gross profit a student`, rows: good.flatMap((r) => r.uni), n: fmt(good.length), line: `of ${fmt(rows.length)} ${what}`, art: 'seal', hue: 'mint' },
          ]}
        />

        {/* Jovial, 15 Dec: Finance's money ignores the filters and Data as of, and says so on its cards */}
        <p className="dov__clead" id="dfi-note">
          The totals count {NOTE.charAt(0).toLowerCase() + NOTE.slice(1)}
        </p>
        <div className="dfi__bar">
          {tab === 'ip' && (
            <Seg
              id="dfi-by"
              label="Group by"
              value={groupBy}
              onChange={setGroupBy}
              opts={[
                ['uni', 'University'],
                ['level', 'Course level'],
              ]}
            />
          )}
        </div>

        <section className="card dov__unis dad__unis dfi__card" aria-labelledby="dfi-h">
          <div className="dov__uhead">
            <div>
              <h2 className="dov__h" id="dfi-h">
                Revenue, RP cost and gross profit
              </h2>
              <p className="dov__clead">Most gross revenue first. Under each amount, what it’s made of or its share. A number opens its lines. {NOTE}</p>
            </div>
            <Button variant="secondary" size="sm" iconLeft={<Icon name="download" size={16} />} onClick={csv} disabled={!rows.length}>
              Download CSV
            </Button>
          </div>
          {rows.length ? (
            <>
              <div className="dad__scroll">
                <table className="dov__utab dfi__tab" id="dfi-tab-t">
                  <thead>
                    <tr>
                      <th scope="col">{head}</th>
                      <th scope="col">
                        <Tip k="Students" tip="Unique students with a paid university line in the window." />
                      </th>
                      <th scope="col">
                        <Tip k="Gross revenue (AUD)" tip={`What the universities paid GSP: direct commission (${directTypes.join(', ').toLowerCase()}) plus every other type, as bonus and additional.`} />
                      </th>
                      <th scope="col">
                        <Tip k="RP cost of sales (AUD)" tip={`What GSP paid RPs, paid RP lines only: ${rpCostTypes.join(', ').toLowerCase()}. Under it, its share of gross revenue.`} />
                      </th>
                      <th scope="col">
                        <Tip k="Gross profit (AUD)" tip="Gross revenue less RP cost of sales. Under it, the gross margin." />
                      </th>
                      <th scope="col">
                        <Tip k="A student (AUD)" tip={`Gross profit a student, in bold from ${aud(GOOD_GP)}. Under it, the lifetime value: everything the universities pay or are due to pay for these students, every study period.`} />
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pg.rows.map((r) => (
                      <tr key={r.name}>
                        <th scope="row">
                          <span className="dov__uname">{r.name}</span>
                        </th>
                        <td>
                          <Amt n={fmt(r.students)} lines={r.uni} title={`${r.name}: paid university lines`} open={open} />
                        </td>
                        <td>
                          <Amt n={fmt(Math.round(r.revenue))} lines={r.uni} title={`${r.name}: gross revenue`} open={open} />
                          <span className="dov__sub">
                            <span className="num">{fmt(Math.round(r.direct))}</span> direct
                            {r.bonus ? (
                              <>
                                , <span className="num">{fmt(Math.round(r.bonus))}</span> bonus
                              </>
                            ) : null}
                          </span>
                        </td>
                        <td>
                          <Amt n={fmt(Math.round(r.rpCost))} lines={r.rp} title={`${r.name}: RP cost of sales`} open={open} />
                          <span className="dov__sub">
                            <span className="num">{r.rpPct}</span> of revenue
                          </span>
                        </td>
                        <td>
                          <span className="num">{fmt(Math.round(r.gp))}</span>
                          <span className="dov__sub">
                            <span className="num">{r.margin}</span> margin
                          </span>
                        </td>
                        <td>
                          <span className={`num${r.gpStudent >= GOOD_GP ? ' dfi__good' : ''}`}>{fmt(Math.round(r.gpStudent))}</span>
                          <span className="dov__sub">
                            <span className="num">{fmt(Math.round(r.ltv))}</span> lifetime
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager pg={pg} what={what} />
            </>
          ) : (
            <p className="dov__none">No commission lines were paid in the last {WINDOW} months.</p>
          )}
        </section>
      </div>
      <LinesSheet open={!!sheet} title={sheet?.title ?? ''} lines={sheet?.lines ?? []} value={value} onClose={() => setSheet(null)} />
    </div>
  );
}

/** A column heading with its tip, on hover or focus. */
function Tip({ k, tip }: { k: string; tip: string }) {
  return (
    <span className="dfi__th">
      {k}
      <span className="dfi__tip" tabIndex={0} aria-label={tip}>
        <Icon name="info" size={14} />
        <span className="dfi__tipbox" role="tooltip">
          {tip}
        </span>
      </span>
    </span>
  );
}

/** An amount that opens the lines behind it. */
function Amt({ n, lines, title, open }: { n: ReactNode; lines: Line[]; title: string; open: (t: string, l: Line[]) => void }) {
  return lines.length ? (
    <button type="button" className="dov__nlink num" onClick={() => open(title, lines)}>
      {n}
    </button>
  ) : (
    <span className="num dad__zero">{n}</span>
  );
}

/** The commission lines behind a number: newest payment first, in AUD with the line's own currency under it. */
export function LinesSheet({ open, title, lines, value, onClose }: { open: boolean; title: string; lines: Line[]; value: (l: Line) => number; onClose: () => void }) {
  const sorted = useMemo(() => [...lines].sort((a, b) => (b.paidOn ?? '').localeCompare(a.paidOn ?? '') || a.id.localeCompare(b.id)), [lines]);
  const pg = usePaged(sorted, [title, lines.length]);
  const total = sorted.reduce((t, l) => t + value(l), 0);
  const csv = () =>
    downloadCsv(`${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`, [
      ['Transaction ID', 'Side', 'Line type', 'Student', 'Application ID', 'University', 'Course', 'RP', 'Paid on', 'Currency', 'Amount', 'AUD'],
      ...sorted.map((l) => [l.id, l.side === 'uni' ? 'University to GSP' : 'GSP to RP', l.type, l.student, l.app, l.uni, l.course, l.rp, l.paidOn ?? '', l.currency, l.amount, Math.round(value(l))]),
    ]);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="dov-sheet"
      title={title}
      sub={`${fmt(lines.length)} paid ${lines.length === 1 ? 'line' : 'lines'}, ${aud(total)}, newest payment first`}
      footer={
        <>
          <Button variant="secondary" iconLeft={<Icon name="download" size={16} />} disabled={!lines.length} onClick={csv}>
            Download CSV
          </Button>
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      <table className="itab dov__table">
        <thead>
          <tr>
            <th scope="col">Student</th>
            <th scope="col">University</th>
            <th scope="col">Line</th>
            <th scope="col">Paid</th>
            <th scope="col">AUD</th>
          </tr>
        </thead>
        <tbody>
          {pg.rows.map((l) => (
            <tr key={l.id}>
              <td>
                <span className="dov__strong">{l.student}</span>
                <span className="dov__sub">{l.app}</span>
              </td>
              <td>
                <span>{l.uni}</span>
                <span className="dov__sub">{l.side === 'rp' ? l.rp : l.course}</span>
              </td>
              <td>
                <span>{l.type}</span>
                <span className="dov__sub">{l.side === 'uni' ? 'University → GSP' : 'GSP → RP'}</span>
              </td>
              <td>{l.paidOn ? longDate(l.paidOn) : '—'}</td>
              <td>
                <span className="num">{fmt(Math.round(value(l)))}</span>
                {l.currency !== 'AUD' && (
                  <span className="dov__sub num">
                    {l.currency} {fmt(l.amount)}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pager pg={pg} what="lines" />
    </Sheet>
  );
}
