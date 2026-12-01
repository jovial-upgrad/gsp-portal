// Finance, 1 Dec (the commissions working session): every transaction opens as a record, in a pop-up. Everything
// about one line in one place: who and what it's for, its amount and status, the invoice or bill it's on, how it was
// worked out and on which terms, what was done to it (overrides, adjustments, payments) and its log; with its actions.
import { Sheet } from '../../components/Sheet';
import { MoreMenu, type MenuItem } from '../../components/MoreMenu';
import { Button } from '../../components/Button';
import type { Result, Tx } from './engine';
import { termsApplied } from './applied';
import { HowWorked, StatusPill } from './parts';
import { rpName, uniName, useComm } from './store';
import { SIDES, dayText, money } from './model';

const Row = ({ k, children }: { k: string; children: React.ReactNode }) => (
  <div className="cdl__row crec__row">
    <dt>{k}</dt>
    <dd>{children}</dd>
  </div>
);
const at = (ms: number) => dayText(new Date(ms).toISOString().slice(0, 10));

export function LineRecord({ id, res, onClose, onOpenApp, actions }: { id: string | null; res: Result; onClose: () => void; onOpenApp?: (app: string) => void; actions: (t: Tx) => MenuItem[] }) {
  const s = useComm();
  const t = id ? res.byId.get(id) : undefined;
  if (!t) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const inv = t.invoice ? s.invoices.find((i) => i.number === t.invoice) : undefined;
  const matched = t.matches ? res.byId.get(t.matches) : undefined;
  const follows = res.txs.filter((x) => x.matches === t.id);
  const adjs = res.txs.filter((x) => x.adjusts === t.id || x.reverses === t.id || x.claws === t.id);
  const overrides = s.overrides.filter((o) => o.tx === t.id).sort((a, b) => b.at - a.at);
  const receipts = s.receipts.filter((r) => r.txs.includes(t.id));
  const rpPays = s.rpPayments.filter((p) => p.txs.includes(t.id));
  const logs = s.logs.filter((l) => l.txs?.includes(t.id));
  const terms = termsApplied(t, s, res);
  const link = (x: Tx) => <span className="num">{x.id}</span>;
  return (
    <Sheet
      open
      onClose={onClose}
      center
      expandable
      className="iform crec"
      title={`${t.id} · ${t.type}`}
      sub={`${SIDES[t.side]} · ${t.student} · ${t.side === 'uni' ? t.uniName : t.rpName}`}
      footer={
        <div className="asf">
          <div className="asf__acts">
            {onOpenApp && (
              <Button variant="secondary" onClick={() => onOpenApp(t.app)}>
                Open application
              </Button>
            )}
            <MoreMenu id={`crec-m-${t.id}`} label={`Actions for ${t.id}`} text="Actions" items={actions(t)} />
          </div>
        </div>
      }
    >
      <div className="crec__body">
        <p className="crec__amt">
          <span className="num">{money(t.amount, t.currency)}</span>
          {!!t.gst && <span className="iw-sub">+ GST {money(t.gst, t.currency)}</span>}
          <StatusPill s={t.status} />
        </p>
        <h3 className="crec__h">The line</h3>
        <dl className="cdl">
          <Row k="Transaction ID"><span className="num">{t.id}</span></Row>
          <Row k="Side">{SIDES[t.side]}</Row>
          <Row k="Type">{t.type}</Row>
          <Row k="What it’s for">{t.what}</Row>
          <Row k="Application"><span className="num">{t.app}</span> · {t.student}</Row>
          <Row k="University">{t.uniName}</Row>
          {t.side === 'rp' && <Row k="RP">{t.rpName}{t.region ? ` · ${t.region}` : ''}</Row>}
          <Row k="Course">{t.course}</Row>
          <Row k="Intake">{t.intake || '—'}</Row>
          {t.period != null && <Row k="Study period">{t.period}{t.year != null ? ` (year ${t.year})` : ''}</Row>}
          <Row k="Earned on">{t.trigger ? dayText(t.trigger) : 'Not filled in yet'}{t.estimated ? ' (estimated)' : ''}</Row>
          {t.statusWhy && <Row k="Status set by hand">{t.statusWhy}</Row>}
          <Row k="Due">{t.reverses || inv?.credit ? '—' : t.due ? dayText(t.due) : 'Not filled in yet'}</Row>
          {t.base.amount !== t.amount && <Row k="Worked out">{money(t.base.amount, t.currency)}</Row>}
        </dl>
        <h3 className="crec__h">Invoice and payment</h3>
        <dl className="cdl">
          <Row k={inv?.credit ? 'Credit note' : 'Invoice'}>{t.invoice ? <><span className="num">{t.invoice}</span>{inv ? ` · ${dayText(inv.date)} by ${inv.by}` : ''}</> : 'Not invoiced'}</Row>
          {t.bill && <Row k="Bill">{t.bill}</Row>}
          {t.requested && <Row k="RP invoice requested">{dayText(t.requested)}</Row>}
          {t.received != null && <Row k="Received so far">{money(t.received, t.currency)}</Row>}
          {!!t.writtenOff && <Row k="Written off">{money(t.writtenOff, t.currency)}</Row>}
          {receipts.map((r) => (
            <Row key={r.id} k={`Payment, ${dayText(r.date)}`}>{money(r.paid?.[t.id] ?? r.amount, t.currency)} from {uniName(r.uni)}{r.bank ? ` into ${r.bank}` : ''} · {r.by}</Row>
          ))}
          {rpPays.map((p, i) => (
            <Row key={i} k={`Paid to the RP, ${dayText(p.date)}`}>{rpName(p.rp)} · {p.by}</Row>
          ))}
        </dl>
        <h3 className="crec__h">How it was worked out</h3>
        <dl className="cdl">
          <Row k="Terms applied">{terms || '—'}</Row>
          {t.notice && <Row k="Notice">{s.notices.find((n) => n.id === t.notice)?.name ?? t.notice}</Row>}
          {matched && <Row k="Follows">{link(matched)} · {money(matched.amount, matched.currency)}{t.followsWhy ? ` (moved: ${t.followsWhy})` : ''}</Row>}
          {follows.map((x) => (
            <Row key={x.id} k="RP line">{link(x)} · {x.rpName} · {money(x.amount, x.currency)} · {x.status}</Row>
          ))}
        </dl>
        <HowWorked steps={t.trace} id={`crec-how-${t.id}`} />
        {(overrides.length > 0 || adjs.length > 0) && (
          <>
            <h3 className="crec__h">Changes</h3>
            <dl className="cdl">
              {overrides.map((o) => (
                <Row key={o.id} k={`Override, ${at(o.at)}`}>{o.amount != null ? `${money(o.amount, t.currency)} · ` : ''}{o.due ? `due ${dayText(o.due)} · ` : ''}{o.hold ? 'held · ' : ''}{o.by}: {o.reason}</Row>
              ))}
              {adjs.map((x) => (
                <Row key={x.id} k={x.type}>{link(x)} · {money(x.amount, x.currency)} · {x.status}{x.invoice ? ` · ${x.invoice}` : ''}</Row>
              ))}
            </dl>
          </>
        )}
        <h3 className="crec__h">Log</h3>
        {logs.length ? (
          <ol className="clogs">
            {logs.map((l) => (
              <li key={l.id}>
                {at(l.at)}: {l.text}
              </li>
            ))}
          </ol>
        ) : (
          <p className="cmuted">Nothing done to this line yet: its status comes from {t.side === 'uni' ? 'its trigger date' : 'its university line'}.</p>
        )}
      </div>
    </Sheet>
  );
}
