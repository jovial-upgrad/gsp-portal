import { DateInput } from '../../components/DateInput';
/**
 * Setup › Master partner terms (Jovial, 2 Dec): how GSP pays each master partner (MP) for its RPs' students. Model A,
 * "All through the MP": GSP pays only the MP, at its %; its RPs get no lines from GSP. Model B, "MP on top": the RP is paid
 * as its agreement says and the MP gets its own line at its %, on top (or taken from the RP's share). A flat % only (an
 * MP has no tiers), of what GSP earns from the university. Terms change from a day (no back-dating) and never end.
 * The RPs linked to an MP are RP Ops' link on the RP record (one MP per RP).
 */
import { useDirty } from '../../components/useDirty';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Field, SelectInput, Switch, TextInput } from '../../components/forms';
import { MoreMenu } from '../../components/MoreMenu';
import { NoMatch, useAsk } from '../../institution/records/parts';
import { todayIso } from '../../institution/data/records';
import { FormSheet } from './forms';
import { mpOver, mpTermsOn, rpShareOn } from './engine';
import { MP_MODELS, MP_MODEL_LABEL, dayText, pct, type AgreementTerms, type Band, type FileRef, type MpModel, type MpTerms, type MpTermsBody } from './model';
import { UpcomingNote } from './Versions';
import './setup-n.css';
import { VersionConfirm, VersionLead, sinceText, versionAskOk, versionAskTitle, type SaveKind } from './layout';
import { diffWords, mpWords, nextVersion, versionNow, versionState, versionsOf, versionsUpcoming } from './words';
import { FilePick, numOf, numText } from './parts';
import { ctxMps, ctxOf, mpName, rpName, rpsOfMp, saveMpTerms, useComm } from './store';

/** `seed`: an earlier version's terms, opened to restore as a new version (2 Dec). */
export type MpForm = { mp: string | null; seed?: { body: MpTermsBody; n: number } } | null;

const modelWords: Record<MpModel, string> = {
  'All through the MP': 'GSP pays only the MP, at its %, on every enrolment of its RPs. The RPs get no lines from GSP; the MP settles with them.',
  'MP on top': 'Each RP is paid as its agreement says, and the MP gets its own line at its %.',
};

/* ---------- Pictures of a share (Nesil's SplitBar, ShareSteps and AgreementShare), shared by Setup's lists and this form ---------- */

export type Part = { label: string; pct: number; tone: 'rp' | 'mp' | 'gsp' };
/** A bar of GSP's commission on a student, split between whoever gets a part of it. */
export function SplitBar({ parts, label }: { parts: Part[]; label: string }) {
  return (
    <span className="cset-split" role="img" aria-label={`${label}: ${parts.map((p) => `${p.label} ${pct(p.pct)}`).join(', ')}`}>
      <span className="cset-split__bar" aria-hidden="true">
        {parts
          .filter((p) => p.pct > 0)
          .map((p) => (
            <i key={p.label} className={`cset-split__seg cset-split__seg--${p.tone}`} style={{ flexGrow: p.pct }} />
          ))}
      </span>
      <span className="cset-split__keys" aria-hidden="true">
        {parts.map((p) => (
          <span key={p.label} className="cset-split__key">
            <i className={`cset-dot cset-dot--${p.tone}`} />
            {p.label} <b className="num">{pct(p.pct)}</b>
          </span>
        ))}
      </span>
    </span>
  );
}

/** A share by enrolments: a short bar for each band, rising with the share ("75% 1+, 80% 15+…"). */
export function ShareSteps({ bands, label }: { bands: Band[]; label: string }) {
  const ps = bands.map((b) => b.pct);
  const lo = Math.min(...ps) - 10;
  return (
    <span className="cset-steps" role="img" aria-label={`${label}: ${bands.map((b) => `${pct(b.pct)} from enrolment ${b.from}${b.to != null ? ` to ${b.to}` : ' up'}`).join(', ')}`}>
      {bands.map((b, i) => (
        <span key={i} className="cset-step" aria-hidden="true">
          <span className="cset-step__bar">
            <i style={{ height: `${Math.max(18, Math.min(100, ((b.pct - lo) / Math.max(1, 100 - lo)) * 100))}%` }} />
          </span>
          <span className="cset-step__v num">{pct(b.pct)}</span>
          <span className="cset-step__k num">{b.from}+</span>
        </span>
      ))}
    </span>
  );
}

/** An agreement's share: the RP's against GSP's (flat), or steps (by enrolments). */
export function AgreementShare({ a, name }: { a: Pick<AgreementTerms, 'shareType' | 'share' | 'bands'>; name: string }) {
  return a.shareType === 'Flat' || !a.bands.length ? (
    <SplitBar
      label={`${name}: the RP’s share of GSP’s commission`}
      parts={[
        { label: 'RP', pct: a.share ?? 0, tone: 'rp' },
        { label: 'GSP', pct: Math.max(0, 100 - (a.share ?? 0)), tone: 'gsp' },
      ]}
    />
  ) : (
    <ShareSteps label={`${name}: the RP’s share by enrolments`} bands={a.bands} />
  );
}

/** What GSP pays on an MP's RPs' students, out of GSP's commission (`rpShare`: the RP's own share, when model B). */
export function mpParts(t: Pick<MpTermsBody, 'model' | 'share' | 'fromRp'>, rpShare: number | null): Part[] | null {
  if (t.model === 'All through the MP') return [{ label: 'MP', pct: t.share, tone: 'mp' }, { label: 'GSP', pct: Math.max(0, 100 - t.share), tone: 'gsp' }];
  if (rpShare == null) return null;
  const rp = t.fromRp ? Math.max(0, rpShare - t.share) : rpShare;
  return [
    { label: 'RP', pct: rp, tone: 'rp' },
    { label: 'MP', pct: t.share, tone: 'mp' },
    { label: 'GSP', pct: Math.max(0, 100 - rp - t.share), tone: 'gsp' },
  ];
}

/** Master partners with no terms yet (Setup's amber note). */
export const mpsWithoutTerms = (s: { mpTerms?: MpTerms[] }) => ctxMps().filter((m) => !(s.mpTerms ?? []).some((t) => t.mp === m.id));

/** The tab (Nesil's layout): one row per master partner with terms: how GSP pays it, the split of GSP's commission, its RPs, in force. */
export function MpTermsTab({ q, setForm, onClear, onVersions, onRps }: { q: string; setForm: (f: MpForm) => void; onClear: () => void; onVersions?: (mp: string) => void; /** Jovial, 16 Dec: Its RPs' count opens the list. */ onRps?: (mp: string) => void }) {
  const s = useComm();
  const today = todayIso();
  const over = mpOver(s, ctxOf(today), today);
  const rows = ctxMps()
    .map((m) => ({ m, t: (s.mpTerms ?? []).find((x) => x.mp === m.id), rps: rpsOfMp(m.id) }))
    .filter((x) => x.t)
    .filter((x) => !q.trim() || [x.m.name, x.m.code, ...x.rps.map((r) => r.name)].some((v) => (v ?? '').toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <>
      {over.length > 0 && (
        <p className="cmp-warn cset-pad" role="status">
          {`Over 100% of what GSP earns: ${over.map((o) => `${rpName(o.rp)} ${pct(o.rpShare)} + ${mpName(o.mp)} ${pct(o.mpShare)}`).join('; ')}. Lower one, or take the MP’s % from the RP’s share.`}
        </p>
      )}
      {rows.length ? (
        <div className="stab-wrap">
          <table className="itab cset-tab">
            <thead>
              <tr>
                <th scope="col">Master partner</th>
                <th scope="col">How GSP pays</th>
                <th scope="col">Split of GSP’s commission</th>
                <th scope="col">Its RPs</th>
                <th scope="col">Active</th>
                <th scope="col">
                  <span className="vh">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ m, t: rec, rps }) => {
                // QA r3 (B3): the row shows the version in force today; one still to start is labelled with its day
                const vs = rec ? mpVersions(rec) : [];
                const cur = versionNow(vs, today) ?? vs[0];
                const t = cur?.body;
                const up = versionsUpcoming(vs, today).filter((x) => x !== cur);
                const first = rps[0];
                const share = first ? rpShareOn(s, first.id, today) : null;
                const parts = t ? mpParts(t, share) : null;
                const overRps = rps.filter((r) => over.some((o) => o.rp === r.id));
                return (
                  <tr key={m.id}>
                    <td>
                      <span className="iw-strong">{m.name}</span>
                      <span className="iw-sub num">{m.code}</span>
                    </td>
                    <td>
                      {/* Jovial, 16 Dec: the model alone, no line under it */}
                      {t ? MP_MODEL_LABEL[t.model] : <span className="cmuted">No terms yet</span>}
                    </td>
                    <td className="cset-viz">
                      {parts ? <SplitBar label={`${m.name}: GSP’s commission on a student${t?.model === 'MP on top' && first ? ` of ${first.name}` : ''}`} parts={parts} /> : t ? <span className="cmuted">{`MP ${pct(t.share)}, plus each RP’s own share`}</span> : null}
                      {t?.model === 'MP on top' && first && share != null && <span className="iw-sub">{`On ${first.name}’s ${pct(share)}`}</span>}
                    </td>
                    <td>
                      {/* Jovial, 16 Dec: a count that opens the list, in place of the names */}
                      {rps.length ? (
                        onRps ? (
                          <button type="button" className="cset-link num" onClick={() => onRps(m.id)}>
                            {`${rps.length.toLocaleString('en-GB')} ${rps.length === 1 ? 'RP' : 'RPs'}`}
                            <span className="vh">{` of ${m.name}: show them`}</span>
                          </button>
                        ) : (
                          <span className="num">{`${rps.length} ${rps.length === 1 ? 'RP' : 'RPs'}`}</span>
                        )
                      ) : (
                        <span className="cmuted">No RPs yet</span>
                      )}
                      {overRps.length > 0 && <span className="iw-sub cmp-warn__inline">Over 100% for {overRps.map((r) => r.name).join(', ')}</span>}
                    </td>
                    <td className="iw-nowrap">
                      {cur ? (
                        <>
                          {versionState(cur, today) === 'upcoming' ? <span className="cup num">{`From ${dayText(cur.from!)}`}</span> : <span className="num">{cur.from ? dayText(cur.from) : 'From the start'}</span>}
                          <span className="iw-sub num">{`Version ${cur.n}`}</span>
                        </>
                      ) : (
                        '—'
                      )}
                      {up.map((x) => (
                        <UpcomingNote key={x.n} v={x} detail={`${MP_MODEL_LABEL[x.body.model]}, ${pct(x.body.share)}`} />
                      ))}
                    </td>
                    <td className="iw-acts">
                      <MoreMenu id={`cset-mp-${m.id}`} label={`More for ${m.name}`} items={[{ id: 'edit', label: 'Edit', icon: 'edit', onPick: () => setForm({ mp: m.id }) }, ...(rec && rec.earlier.length && onVersions ? [{ id: 'versions', label: `Versions (${rec.earlier.length + 1})`, icon: 'clock' as const, onPick: () => onVersions(m.id) }] : [])]} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <NoMatch what="master partners" onClear={onClear} />
      )}
    </>
  );
}

type Draft = { mp: string; model: MpModel | ''; share: number | null; addl: number | null; fromRp: boolean; currency: string; gst: boolean; payDays: number | null; from: string; doc: FileRef | null };

/** A part of the form (Nesil's MpSheet): a number, a title and a short line on what it's for. */
function Part({ n, title, text, children, id }: { n: number; title: string; text?: string; children: ReactNode; id: string }) {
  return (
    <section className="cset-part iform__wide" aria-labelledby={id}>
      <header className="cset-part__head">
        <span className="cset-part__n num" aria-hidden="true">
          {n}
        </span>
        <div>
          <h3 className="cset-part__title" id={id}>
            {title}
          </h3>
          {text && <p className="cset-part__text">{text}</p>}
        </div>
      </header>
      <div className="cset-part__body">{children}</div>
    </section>
  );
}

/** Add or change an MP's terms, in Nesil's MpSheet layout. A change starts today or later (no back-dating); the earlier version stays for earlier enrolments. */
export function MpTermsForm({ form, me, onClose, onSaved, onVersions }: { form: MpForm; me: string; onClose: () => void; onSaved: (name: string) => void; onVersions?: () => void }) {
  const s = useComm();
  const today = todayIso();
  const was = form?.mp ? (s.mpTerms ?? []).find((x) => x.mp === form.mp) : undefined;
  const blank = (): Draft => ({ mp: form?.mp ?? '', model: '', share: null, addl: null, fromRp: false, currency: '', gst: false, payDays: null, from: today, doc: null });
  const [v, setV] = useState<Draft>(blank);
  const [tried, setTried] = useState(false);
  const [big, setBig] = useState(false);
  const { ask, dialog } = useAsk();
  const dirty = useDirty(!!form, v);
  const vs = was ? mpVersions(was) : [];
  // QA r3 (B2): one rule for the day a version starts (words.ts); MP terms are never back-dated
  const nv = nextVersion({ latest: was?.from ?? '', count: vs.length, today, backdate: false });
  useEffect(() => {
    if (!form) return;
    const b = form.seed?.body ?? was;
    setV(was && b ? { mp: was.mp, model: b.model, share: b.share, addl: b.addl, fromRp: b.fromRp, currency: b.currency, gst: b.gst, payDays: b.payDays, from: nv.initial, doc: b.doc ?? null } : blank());
    setTried(false);
  }, [form?.mp, form?.seed, !!form]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<Draft>) => setV((x) => ({ ...x, ...p }));
  const free = ctxMps().filter((m) => !(s.mpTerms ?? []).some((t) => t.mp === m.id) || m.id === v.mp);
  const rps = v.mp ? rpsOfMp(v.mp) : [];
  // the RPs whose own share plus this MP's % would be over 100% (model B, on top)
  const overNow = useMemo(() => (v.model === 'MP on top' && !v.fromRp && v.share != null ? rps.map((r) => ({ r, sh: rpShareOn(s, r.id, v.from || today) })).filter((x) => x.sh != null && x.sh + (v.share ?? 0) > 100) : []), [v, rps, s, today]);
  const err = {
    mp: !v.mp ? 'Choose the master partner.' : null,
    model: !v.model ? 'Choose how GSP pays it.' : null,
    share: v.share === null || !(v.share > 0 && v.share <= 100) ? 'A number from 0 to 100.' : null,
    payDays: v.payDays === null || !Number.isInteger(v.payDays) || v.payDays < 0 || v.payDays > 365 ? 'Whole days, 0 to 365.' : null,
    from: !v.from ? 'Choose the day.' : was ? nv.error(v.from) : null,
    doc: big ? `The file is over ${s.settings.maxFileMb} MB.` : null,
  };
  const show = (k: keyof typeof err) => (tried ? err[k] : null);
  const n = was ? nv.number(v.from) : 1;
  const save = () => {
    setTried(true);
    if (Object.values(err).some(Boolean)) return;
    const next = { mp: v.mp, model: v.model as MpModel, share: v.share!, addl: null, fromRp: v.model === 'MP on top' && v.fromRp, currency: '', gst: false, payDays: v.payDays!, from: v.from, doc: v.doc };
    let withdraw = false;
    const commit = () => {
      saveMpTerms(next, me, withdraw);
      onSaved(mpName(v.mp));
    };
    if (!was) return commit();
    // QA r3 (S10): what changes, before it saves, as University terms
    const changes = diffWords(mpWords(was), mpWords(next));
    if (!changes.length) return onClose();
    const kind: SaveKind = !nv.replaces(v.from) ? 'new' : vs.length > 1 && !diffWords(mpWords(vs[vs.length - 2].body), mpWords(next)).length ? 'withdrawn' : 'replaced';
    withdraw = kind === 'withdrawn';
    ask(
      versionAskTitle(kind, n, v.from),
      versionAskOk(kind),
      <VersionConfirm kind={kind} n={n} changes={changes} effect={<p>{`${rps.length === 1 ? 'Its RP’s' : `Its ${rps.length} RPs’`} enrolments with an intake from ${dayText(v.from)} use ${kind === 'withdrawn' ? `version ${n - 1}` : 'these terms'}; earlier intakes keep version ${kind === 'new' ? vs.length : vs.length - 1}. Lines already earned never move.`}</p>} />,
      commit,
    );
  };
  const now = was ? mpTermsOn(s, { mp: was.mp }, today) : undefined;
  const mp = ctxMps().find((m) => m.id === v.mp);
  const first = rps[0];
  const peekShare = first ? rpShareOn(s, first.id, v.from || today) : null;
  const peek = v.model ? mpParts({ model: v.model, share: v.share ?? 0, fromRp: v.fromRp }, peekShare) : null;
  return (
    <>
    <FormSheet open={!!form} title={was ? `Edit ${mpName(was.mp)}’s terms` : 'Add master partner terms'} sub={form?.seed ? `Restoring version ${form.seed.n}’s terms as a new version. Check them, pick the date, and save.` : was ? `${now ? `Active today: ${MP_MODEL_LABEL[now.T.model]}, ${pct(now.T.share)}. ` : ''}Your changes make a new version from the date you pick.` : 'What GSP pays on the students of a master partner’s RPs.'} onClose={onClose} onSave={save} saveLabel={was ? 'Save version' : 'Save'} dirty={dirty}>
      {was && (
        <div className="iform__wide">
          <VersionLead n={n} replaces={nv.replaces(v.from)} since={sinceText(vs.length, was.from, nv.replaces(v.from), 'Intakes')} onVersions={was.earlier.length && onVersions ? onVersions : undefined}>
            <Field id="cmp-from" label="Applies from" required error={show('from')} hint={nv.hint(v.from)}>
              <DateInput id="cmp-from" value={v.from} invalid={!!show('from')} onChange={({ target: { value: v } }) => set({ from: v })} />
            </Field>
          </VersionLead>
        </div>
      )}
      <Part n={1} id="cmp-p1" title="Master partner">
        {was && mp ? (
          <div className="cset-who">
            <span className="cset-who__name">{mp.name}</span>
            <span className="cset-who__sub num">
              {mp.code} · {rps.length ? rps.map((r) => r.name).join(', ') : 'No RPs linked yet (RP Ops links them on the RP’s record)'}
            </span>
          </div>
        ) : (
          <div className="cset-grid">
            <Field id="cmp-mp" label="Master partner" required error={show('mp')} className="cset-grid__wide" hint={v.mp ? (rps.length ? `Its RPs (RP Ops’ link on the RP): ${rps.map((r) => r.name).join(', ')}.` : 'No RPs linked to it yet (RP Ops links them on the RP’s record).') : free.length ? 'Master partners without terms yet.' : 'Every master partner has terms.'}>
              <SelectInput id="cmp-mp" value={v.mp} placeholder="Choose the master partner" invalid={!!show('mp')} onChange={(e) => set({ mp: e.target.value })}>
                {free.map((m) => (
                  <option key={m.id} value={m.id}>
                    {`${m.name} (${m.code})`}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field id="cmp-from" label="Applies from" required error={show('from')} hint="Students whose intake starts from this day.">
              <DateInput id="cmp-from" value={v.from} invalid={!!show('from')} onChange={({ target: { value: v } }) => set({ from: v })} />
            </Field>
          </div>
        )}
      </Part>
      <Part n={2} id="cmp-p2" title="How GSP pays" text="A flat % of what GSP earns from the university: an MP has no tiers.">
        <div className="cset-stack">
          <div role="radiogroup" aria-label="How GSP pays" id="cmp-model" className={`sseg${show('model') ? ' is-invalid' : ''}`}>
            {MP_MODELS.map((m) => (
              <button key={m} type="button" role="radio" className="sseg__btn" aria-checked={v.model === m} aria-pressed={v.model === m} onClick={() => set({ model: m })}>
                {v.model === m && <span className="sseg__lens" />}
                <span className="sseg__label">{MP_MODEL_LABEL[m]}</span>
              </button>
            ))}
          </div>
          {show('model') ? <p className="aadv__err cset-err">{show('model')}</p> : v.model && <p className="cset-switch__hint">{modelWords[v.model]}</p>}
          <div className="cset-grid">
            <Field id="cmp-share" label="The MP’s %" required error={show('share')} hint="Flat, of GSP’s course commission from the university (not promotions, additional commission or bonuses: those are GSP’s alone).">
              <TextInput id="cmp-share" inputMode="decimal" value={numText(v.share)} invalid={!!show('share')} trailing="%" onChange={(e) => set({ share: numOf(e.target.value) })} />
            </Field>
            {/* Jovial, 16 Dec: additional commission and promotions are GSP’s alone, so nothing is passed on */}
            {v.model === 'MP on top' && (
              <div className="cset-switch">
                <Switch id="cmp-fromrp" checked={v.fromRp} onChange={(x) => set({ fromRp: x })}>
                  Taken from the RP’s share
                </Switch>
                <p className="cset-switch__hint">{v.fromRp ? 'On: the RP’s line is lower by the MP’s %.' : 'Off: the MP’s % is paid on top of the RP’s share.'}</p>
              </div>
            )}
          </div>
          {overNow.length > 0 && (
            <p className="cmp-warn" role="status">
              {`Over 100% of what GSP earns: ${overNow.map((x) => `${x.r.name} ${pct(x.sh!)}`).join(', ')} + the MP’s ${pct(v.share ?? 0)}. You can still save; Finance gets a task to settle it.`}
            </p>
          )}
          {peek && (
            <div className="cset-peek">
              <span className="cset-peek__k">{`On ${first ? `a student of ${first.name}` : 'a student'}${v.model === 'MP on top' && peekShare != null ? `, on ${pct(peekShare)}` : ''}`}</span>
              <SplitBar label="GSP’s commission on a student" parts={peek} />
            </div>
          )}
        </div>
      </Part>
      <Part n={3} id="cmp-p3" title="Payment">
        {/* Jovial, 10 Dec: no payout currency (each university's) and no GST registration on an MP */}
        <div className="cset-grid">
          <Field id="cmp-days" label="Pay within (days)" required error={show('payDays')} hint="Once its invoice is approved.">
            <TextInput id="cmp-days" inputMode="numeric" value={numText(v.payDays)} invalid={!!show('payDays')} onChange={(e) => set({ payDays: numOf(e.target.value) })} />
          </Field>
          {/* Jovial, 22 Dec (R913): the MP terms document, shown to preview on the Master Partner's Commission tab */}
          <Field id="cmp-doc" label="MP terms document" optional error={show('doc')} hint={`PDF, up to ${s.settings.maxFileMb} MB. Shown to preview on the Master Partner’s Commission tab.`} className="cset-grid__wide">
            <FilePick id="cmp-doc" value={v.doc} accept=".pdf,application/pdf" maxMb={s.settings.maxFileMb} invalid={!!show('doc')} onTooBig={setBig} onChange={(doc) => set({ doc })} />
          </Field>
        </div>
      </Part>
    </FormSheet>
    {dialog}
    </>
  );
}

/** An MP's terms as versions, oldest first (one version model: words.ts). */
export function mpVersions(t: MpTerms) {
  const { id: _i, mp: _m, from, created: _c, updated: _p, earlier, ...body } = t;
  return versionsOf<MpTermsBody>(body, earlier, from);
}

/** Whether an MP has terms (for counts). */
export const mpTermsCount = (s: { mpTerms?: MpTerms[] }) => (s.mpTerms ?? []).length;
