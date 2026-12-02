/**
 * Terms in words, field by field (Jovial, 2 Dec, A11): what a version of University terms, IP terms, an agreement or a
 * master partner's terms says. The Commission tabs show them; Versions compares one version with the one before, so
 * Finance sees what changed without reading two contracts side by side.
 */
import { COMM_LEVELS, addlText, bandsText, bonusText, condText, dayText, money, pct, shareText, type AgreementTerms, type GroupTerms, type MpTermsBody, type TermsBody, type UniTerms } from './model';
import { rowLabel } from './pricing';

export type Words = [label: string, value: string][];
const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2000, i, 1)).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' }));
const weeks = (n?: number | null) => (n ? `, plus ${n} week${n === 1 ? '' : 's'}` : '');

/** A university's terms, in words. */
export function termsWords(t: TermsBody, cur: string): Words {
  const levels = COMM_LEVELS.filter((l) => t.rates[l] !== undefined || t.fixed[l] !== undefined);
  return [
    ['Currency', cur],
    ['By program level', levels.length ? levels.map((l) => `${l} ${t.fixed[l] != null ? money(t.fixed[l]!, cur) : pct(t.rates[l]!)}`).join(', ') : 'None'],
    ['Rates are on', t.feeBasis],
    ['Exceptions', t.rateRows.length ? t.rateRows.map((r, i) => rowLabel({ ...r, src: 'row', idx: i + 1 }, cur)).join('\n') : 'None'],
    ['Cap per student', t.cap == null ? 'None' : `${money(t.cap, cur)}, the whole commission over the course`],
    ['Commission is paid', t.payUnit],
    ['Chargeable for', t.charge.unit === 'Whole course' ? 'The whole course' : t.charge.unit === 'Fees up to' ? `Fees up to ${money(t.charge.n ?? 0, cur)}` : `${t.charge.n} ${t.charge.unit.toLowerCase()}`],
    ['Earned on', t.trigger === 'Withdrawal deadline' ? `${t.trigger}: ${t.triggerWeeks ?? 'Settings’'} weeks after the study period starts` : t.trigger],
    ['Invoiced on', t.invoiceOn ? `${t.invoiceOn}${weeks(t.invoiceWeeks)}` : 'When earned'],
    ['Pay within', `${t.payDays} days of GSP’s invoice`],
    ['Invoice window', t.claimMonths ? `${t.claimMonths} months after the study period ends` : 'No limit'],
    ['GST on GSP’s invoices', t.gst == null ? 'The country’s rate in Settings' : pct(t.gst)],
    ['Volume tiers', t.bands.length ? `${bandsText(t.bands, '%', cur)}, counted per ${t.countedPer.toLowerCase()}${t.countedPer === 'Academic year' ? ` from ${MONTHS[(t.yearStart || 1) - 1]}` : ''}${t.tierRetro ? ', retrospective' : ''}${t.tierPerCountry ? ', per student nationality' : ''}${t.tierLevels.length ? `, ${t.tierLevels.join(', ')} only` : ''}` : 'None'],
    ['Band bonuses', t.bandBonuses.length ? t.bandBonuses.map((b) => `Band ${b.band}: ${b.kind === '%' ? `${pct(b.value)} of the first-year fee` : money(b.value, cur)}`).join(', ') : 'None'],
    ['Promotions', t.promos.length ? t.promos.map((p) => `${p.name}: ${p.pct != null ? pct(p.pct) : money(p.amt ?? 0, cur)}, ${p.combine.toLowerCase()}${condText(p.cond) ? ` (${condText(p.cond)})` : ''}`).join('\n') : 'None'],
    ['Additional commission', t.addl.length ? t.addl.map((a) => `${addlText(a, cur)}${condText(a.cond) ? ` (${condText(a.cond)})` : ''}`).join('\n') : 'None'],
    ['GSP’s bonus schemes', t.bonus.length ? t.bonus.map((b) => `${b.name}: ${bonusText(b, cur)}${condText(b.cond) ? ` (${condText(b.cond)})` : ''}`).join('\n') : 'None'],
    ['Notes', t.notes || 'None'],
  ];
}

/** An institution partner's terms, in words. */
export function groupWords(g: GroupTerms, cur: string, uniName: (id: string) => string): Words {
  return [
    ['Universities that count', g.members.map(uniName).join(', ')],
    ['Volume tiers', g.bands.length ? `${bandsText(g.bands, '%', cur)}, counted per ${g.countedPer.toLowerCase()}${g.tierRetro ? ', retrospective' : ''}${g.tierPerCountry ? ', per student nationality' : ''}${g.tierLevels.length ? `, ${g.tierLevels.join(', ')} only` : ''}` : 'None'],
    ['Band bonuses', g.bandBonuses.length ? g.bandBonuses.map((b) => `Band ${b.band}: ${b.kind === '%' ? `${pct(b.value)} of the first-year fee` : money(b.value, cur)}`).join(', ') : 'None'],
    ['GSP’s bonus schemes', g.bonus.length ? g.bonus.map((b) => `${b.name}: ${bonusText(b, cur)}`).join('\n') : 'None'],
    ['Notes', g.notes || 'None'],
  ];
}

/** An agreement's terms, in words. */
export function agreementWords(a: AgreementTerms): Words {
  return [
    ['The RP’s share', shareText(a)],
    ...(a.shareType === 'Flat' ? [] : ([['Bands counted per', a.countedPer], ['Retrospective', a.retro ? (a.retroTop ? 'Yes, at the top band' : 'Yes') : 'No']] as Words)),
    ['Pay within', `${a.payDays} days`],
    ['RP can invoice for', a.claimMonths ? `${a.claimMonths} months after the study period ends` : 'Settings’ default'],
    ['Details', a.details || 'None'],
  ];
}

/** A master partner's terms, in words. */
export function mpWords(m: MpTermsBody): Words {
  return [
    ['How GSP pays it', m.model],
    ['Its share', `${pct(m.share)} of what GSP earns${m.model === 'MP on top' && m.fromRp ? ', taken from the RP’s share' : ''}`],
    ['Additional commission passed on', m.addl == null ? 'The same %' : pct(m.addl)],
    ['Payout currency', m.currency || 'The university’s'],
    ['GST registered', m.gst ? 'Yes' : 'No'],
    ['Pay within', `${m.payDays} days`],
  ];
}

/** One version of a record's terms: from when, until when (null: still in force), and what it says. */
export type Version<T> = { n: number; from: string | null; until: string | null; body: T };
/**
 * A record's versions, oldest first (Jovial, 2 Dec): each edit stopped the one before on the day it took effect. The
 * first version's start is the record's `from` when it has one, else unknown (in force from the start).
 */
export function versionsOf<T extends object>(current: T, earlier: (T & { until: string; from?: string })[] | undefined, currentFrom?: string | null): Version<T>[] {
  const past = [...(earlier ?? [])].sort((a, b) => a.until.localeCompare(b.until));
  const out: Version<T>[] = past.map((x, i) => {
    const { until, ...body } = x;
    return { n: i + 1, from: x.from ?? (i ? past[i - 1].until : null), until, body: body as unknown as T };
  });
  out.push({ n: out.length + 1, from: currentFrom ?? (past.length ? past[past.length - 1].until : null), until: null, body: current });
  return out;
}

/** What changed from one version to the next: each field whose words differ, before and after. */
export function diffWords(before: Words, after: Words): { label: string; was: string; now: string }[] {
  const was = new Map(before);
  return after.filter(([k, v]) => was.has(k) && was.get(k) !== v).map(([k, v]) => ({ label: k, was: was.get(k)!, now: v }));
}

const dayBefore = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};
/** "1 Jan 2025 – 31 Jan 2026", "From 1 Feb 2026", "From the start – 31 Dec 2024". */
export const spanText = (v: { from: string | null; until: string | null }) =>
  v.until ? `${v.from ? dayText(v.from) : 'From the start'} – ${dayText(dayBefore(v.until))}` : v.from ? `From ${dayText(v.from)}` : 'From the start';

/**
 * One version model for University terms (Jovial, 2 Dec, A11), used by Setup's Versions, the line window's terms tab,
 * "Use another terms version" and the engine's Terms step: versions numbered oldest first, each known by the day it
 * stopped (`until`; null for the version in force), which is how an application's pick names it too.
 */
export function termsVersions(rec: UniTerms): Version<TermsBody>[] {
  const { uni: _u, created: _c, updated: _p, earlier, ...body } = rec;
  return versionsOf<TermsBody>(body as TermsBody, earlier);
}
/** The version in force for an intake starting on a day, or the one an application was put on (`pick`: its `until`). */
export function termsVersionFor(rec: UniTerms, day: string, pick?: { until: string | null }): Version<TermsBody> {
  const vs = termsVersions(rec);
  if (pick) return vs.find((v) => v.until === pick.until) ?? vs[vs.length - 1];
  return vs.find((v) => v.until && day < v.until) ?? vs[vs.length - 1];
}
/** "Version 2 of 3, 1 Jan 2025 – 31 Jan 2026" (lower-case span after the comma). */
export const versionLabel = (v: Version<unknown>, total: number) => `Version ${v.n} of ${total}, ${spanText(v).replace(/^From/, 'from')}`;
