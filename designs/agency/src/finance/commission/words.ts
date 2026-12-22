/**
 * Terms in words, field by field (Jovial, 2 Dec, A11): what a version of University terms, IP terms, an agreement or a
 * master partner's terms says. The Commission tabs show them; Versions compares one version with the one before, so
 * Finance sees what changed without reading two contracts side by side.
 */
import { FEE_BASIS_LABEL, countedText, invoiceOnText, MP_MODEL_LABEL, addlText, ratesText, bandsText, bonusText, condText, dayText, money, pct, shareText, type AgreementTerms, type GroupTerms, type MpTermsBody, type TermsBody, type UniTerms } from './model';
import { rowLabel } from './pricing';

export type Words = [label: string, value: string][];
const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2000, i, 1)).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' }));
/** "1 year", "3 semesters", "The whole course", "Fees up to AUD 30,000": what a university's commission is chargeable for (QA r3, P3). */
export const chargeText = (c: { unit: string; n: number | null }, cur: string) =>
  c.unit === 'Whole course' ? 'The whole course' : c.unit === 'Fees up to' ? `Fees up to ${money(c.n ?? 0, cur)}` : `${c.n} ${(c.n === 1 ? c.unit.replace(/s$/, '') : c.unit).toLowerCase()}`;

/** A university's terms, in words. */
/** Extra commission in words, item by item (promotions, additional commission, bonus schemes). */
const extrasText = (t: Pick<TermsBody, 'promos' | 'addl' | 'bonus'>, cur: string) => {
  const lines = [
    ...t.promos.map((p) => `${p.name}: ${p.pct != null ? pct(p.pct) : money(p.amt ?? 0, cur)}, ${p.combine === 'Additional line' ? 'on top, as its own line' : p.combine === 'Highest wins' ? 'higher of the two' : 'replaces the rate'}${condText(p.cond) ? ` (${condText(p.cond)})` : ''}`),
    ...t.addl.map((a) => `${addlText(a, cur)}, on top${condText(a.cond) ? ` (${condText(a.cond)})` : ''}`),
    ...t.bonus.map((b) => `${b.name}: ${bonusText(b, cur)}${condText(b.cond) ? ` (${condText(b.cond)})` : ''}`),
  ];
  return lines.length ? lines.join('\n') : 'None';
};
export function termsWords(t: TermsBody, cur: string): Words {
  return [
    ['Currency', cur],
    ['By program level', ratesText(t, cur) === 'No rates' ? 'None' : ratesText(t, cur)],
    ['Rates are on', FEE_BASIS_LABEL[t.feeBasis] ?? t.feeBasis],
    ['Exceptions', t.rateRows.length ? t.rateRows.map((r, i) => rowLabel({ ...r, src: 'row', idx: i + 1 }, cur)).join('\n') : 'None'],
    ['Cap per student', t.cap == null ? 'None' : `${money(t.cap, cur)}, the whole commission over the course`],
    ['Commission frequency', t.payUnit],
    ['Chargeable for', chargeText(t.charge, cur)],
    // Jovial, 15 Dec: no Earned on; Invoice on dates the line and makes it Ready to invoice
    ['Invoice on', invoiceOnText(t)],
    ['Pay within', `${t.payDays} days of GSP’s invoice`],
    ['Invoice window', t.claimMonths ? `${t.claimMonths} months after the study period ends` : 'No limit'],
    // Jovial, 16 Dec: levels paid differently
    ['Paid differently for some levels', (t.payByLevel ?? []).length ? t.payByLevel!.map((p) => `${p.levels.join(', ')}: ${p.payUnit.toLowerCase()}, ${chargeText(p.charge, cur).toLowerCase()}, invoiced on ${invoiceOnText(p).toLowerCase()}, paid within ${p.payDays} days${p.claimMonths ? `, invoice window ${p.claimMonths} months` : ''}`).join('\n') : 'None'],
    ['GST on GSP’s invoices', t.gst == null ? 'The country’s rate in Settings' : pct(t.gst)],
    ['Volume tiers', t.bands.length ? `${bandsText(t.bands, '%', cur)}, counted per ${countedText(t.countedPer).toLowerCase()}${t.countedPer === 'Academic year' ? ` from ${MONTHS[(t.yearStart || 1) - 1]}` : ''}${t.tierRetro ? ', retrospective' : ''}${t.tierPerCountry ? `, per student’s ${t.tierCountryBy === 'Current country' ? 'current country' : 'nationality'}` : ''}${t.tierLevels.length ? `, ${t.tierLevels.join(', ')} only` : ''}` : 'None'],
    ['Band bonuses', t.bandBonuses.length ? t.bandBonuses.map((b) => `Band ${b.band}: ${b.kind === '%' ? `${pct(b.value)} of the first-year fee` : money(b.value, cur)}`).join(', ') : 'None'],
    // Jovial, 16 Dec: promotions, additional commission and bonus schemes read as one Extra commission list
    ['Extra commission', extrasText(t, cur)],
    ['Notes', t.notes || 'None'],
  ];
}

/** An institution partner's terms, in words. */
/** An IP's terms as they version (the fields a version keeps). */
export const groupTermsOf = (g: GroupTerms): GroupTerms => ({ members: g.members, bands: g.bands, countedPer: g.countedPer, yearStart: g.yearStart, tierRetro: g.tierRetro, tierPerCountry: g.tierPerCountry, tierCountryBy: g.tierCountryBy, tierLevels: g.tierLevels, tierCond: g.tierCond, bandBonuses: g.bandBonuses, bonus: g.bonus, notes: g.notes });

export function groupWords(g: GroupTerms, cur: string, uniName: (id: string) => string): Words {
  return [
    ['Universities that count', g.members.map(uniName).join(', ')],
    ['IP tier', g.bands.length ? `${bandsText(g.bands, '%', cur)}, counted per ${countedText(g.countedPer).toLowerCase()}${g.tierRetro ? ', retrospective' : ''}${g.tierPerCountry ? `, per student’s ${g.tierCountryBy === 'Current country' ? 'current country' : 'nationality'}` : ''}${g.tierLevels.length ? `, ${g.tierLevels.join(', ')} only` : ''}` : 'None'],
    ['Band bonuses', g.bandBonuses.length ? g.bandBonuses.map((b) => `Band ${b.band}: ${b.kind === '%' ? `${pct(b.value)} of the first-year fee` : money(b.value, cur)}`).join(', ') : 'None'],
    ['Extra commission', g.bonus.length ? g.bonus.map((b) => `${b.name}: ${bonusText(b, cur)}${condText(b.cond) ? ` (${condText(b.cond)})` : ''}`).join('\n') : 'None'],
    ['Notes', g.notes || 'None'],
  ];
}

/** An agreement's terms, in words. */
export function agreementWords(a: AgreementTerms): Words {
  return [
    ['The RP’s share', shareText(a)],
    ...(a.shareType === 'Flat' ? [] : ([['Bands counted per', a.countedPer], ['Retrospective', a.retro ? (a.retroTop ? 'Yes, at the top band' : 'Yes') : 'No']] as Words)),
    ['Pay within', `${a.payDays} days`],
  ];
}

/** A master partner's terms, in words. */
export function mpWords(m: MpTermsBody): Words {
  return [
    ['How GSP pays it', MP_MODEL_LABEL[m.model] ?? m.model],
    ['Its share', `${pct(m.share)} of what GSP earns${m.model === 'MP on top' && m.fromRp ? ', taken from the RP’s share' : ''}`],
    ['Pay within', `${m.payDays} days`],
    // Jovial, 22 Dec (R913): the MP terms document
    ['Document', m.doc ? m.doc.name : 'None'],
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
  const { uni: _u, created: _c, updated: _p, earlier, startsFrom, ...body } = rec;
  const vs = versionsOf<TermsBody>(body as TermsBody, earlier);
  // Jovial, 14 Dec: version 1 starts on the intake the terms were first added from
  if (startsFrom && vs[0] && !vs[0].from) vs[0].from = startsFrom;
  return vs;
}
/** The version in force for an intake starting on a day, or the one an application was put on (`pick`: its `until`). */
export function termsVersionFor(rec: UniTerms, day: string, pick?: { until: string | null }): Version<TermsBody> {
  const vs = termsVersions(rec);
  if (pick) return vs.find((v) => v.until === pick.until) ?? vs[vs.length - 1];
  return vs.find((v) => v.until && day < v.until) ?? vs[vs.length - 1];
}
/* ---------- one rule for which version is current (QA r3, B3) ---------- */

/**
 * Where a version stands today: `now` when it started on or before today and hasn't stopped; `upcoming` when it starts
 * after today; `past` when the next one has started. Lists, the Commission tabs, Versions and the line window all
 * show the version in force today as current, and an upcoming one as "From {date}".
 */
export type VersionState = 'past' | 'now' | 'upcoming';
export const versionState = (v: { from: string | null; until: string | null }, today: string): VersionState =>
  v.from && v.from > today ? 'upcoming' : v.until && v.until <= today ? 'past' : 'now';
/** The version in force today (none when every version is still to start). */
export const versionNow = <T>(vs: Version<T>[], today: string): Version<T> | undefined => vs.find((v) => versionState(v, today) === 'now');
/** The versions that start after today, soonest first. */
export const versionsUpcoming = <T>(vs: Version<T>[], today: string): Version<T>[] => vs.filter((v) => versionState(v, today) === 'upcoming');
/** "Version 3 from 3 Dec 2026": an upcoming version, in a list row or a tab. */
export const upcomingText = (v: { n: number; from: string | null }) => `Version ${v.n} from ${v.from ? dayText(v.from) : 'the start'}`;

/**
 * The day a new version starts (QA r3, B2), one rule for the four editors. `latest`: the newest version's first day
 * (empty when unknown); `count`: how many versions there are. The day defaults to today, or to the newest version's
 * day when that is later. A version that hasn't started before today (it starts today or later) can be replaced on
 * its own day: a mistake saved today is put right today. One that has already run can't be: the new one starts the
 * day after it at the earliest. `backdate`: false for master partner terms (never before today).
 */
export function nextVersion({ latest, count, today, backdate }: { latest: string; count: number; today: string; backdate: boolean }) {
  const canReplace = !!latest && latest >= today;
  const dayAfter = (iso: string) => {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  };
  const byLatest = !latest ? '' : canReplace ? latest : dayAfter(latest);
  const earliest = !backdate && today > byLatest ? today : byLatest;
  const initial = latest && latest > today ? latest : today;
  const replaces = (from: string) => canReplace && from === latest;
  const error = (from: string): string | null => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) return 'Select the day the new version starts.';
    if (!backdate && from < today) return `${dayText(today)} or later: these terms aren’t back-dated.`;
    if (earliest && from < earliest) return `${dayText(earliest)} or later: version ${count} ${latest <= today ? 'started' : 'starts'} on ${dayText(latest)}.`;
    return null;
  };
  const hint = (from: string) =>
    replaces(from)
      ? `Replaces version ${count}. A later day keeps it and adds version ${count + 1}.`
      : earliest
        ? `${dayText(earliest)} or later${canReplace ? ` (${dayText(latest)} replaces version ${count})` : ''}.`
        : backdate
          ? 'Any day. Intakes before it keep the version before.'
          : 'Today or later.';
  /** The version number saving makes. */
  const number = (from: string) => (replaces(from) ? count : count + 1);
  return { initial, earliest, replaces, error, hint, number };
}

/** Two versions' terms are the same (to fold a replaced version back into the one before). */
export function sameBody(a: object, b: object): boolean {
  const norm = (x: unknown): unknown =>
    Array.isArray(x)
      ? x.map(norm)
      : x && typeof x === 'object'
        ? Object.fromEntries(
            Object.entries(x as Record<string, unknown>)
              .filter(([k, v]) => v !== undefined && v !== null && v !== '' && v !== false && !(Array.isArray(v) && !v.length) && k !== 'until' && k !== 'saved' && k !== 'from')
              .sort(([p], [q]) => p.localeCompare(q))
              .map(([k, v]) => [k, norm(v)]),
          )
        : x;
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}

/** "Version 2 of 3, 1 Jan 2025 – 31 Jan 2026" (lower-case span after the comma). */
export const versionLabel = (v: Version<unknown>, total: number) => `Version ${v.n} of ${total}, ${spanText(v).replace(/^From/, 'from')}`;

/** "Version 2 changes Pay within and Cap per student": what an upcoming version of University terms changes. */
export const changesText = (n: number, now: TermsBody, next: TermsBody, cur: string) => {
  const d = diffWords(termsWords(now, cur), termsWords(next, next.currency || cur)).map((x) => x.label);
  return d.length ? `Version ${n} changes ${d.length > 1 ? `${d.slice(0, -1).join(', ')} and ${d[d.length - 1]}` : d[0]}` : `Version ${n}, the same terms`;
};
