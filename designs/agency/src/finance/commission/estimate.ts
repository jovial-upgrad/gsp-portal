/**
 * "About how much" for a course (Jovial, 8 Dec; first 11 Nov, Q101/R104): Find courses, the course page, Compare and an
 * application's Key details show what an RP would earn on a course, as an amount only (never a %, R215):
 *   the RP's base %  ×  (GSP's base rate for the course's programme level  ×  the course's first-year fee).
 * GSP's side is the university's terms in force today, its rate (or fixed amount) for the LEVEL only: no course, campus
 * or region rate rows and no promotions; on the fee basis the terms say (less the scholarship when net). The RP's base
 * % is its contract's: its record's own flat share, else its agreement's flat share, else the agreement's FIRST band
 * (not the band reached so far); no notices and no "next band". GSP's views (no RP) get GSP's own amount. None when the
 * university has no terms or no rate for the level, or the RP isn't shown course commission.
 */
import { CURRENCY, firstYearOf, setEarnOf, type Course } from '../../data/courses';
import { agreementOn, termsAt } from './engine';
import { commState, ctxOf } from './store';
import type { AgreementTerms, CommState, Level, TermsBody } from './model';

export type Estimate = { amount: number; currency: string; pctOfFee: number; share: number | null; basis: 'net' | 'gross' };

export function estimateFor(s: CommState, c: Course, rpId: string | null, today: string): Estimate | null {
  const rec = s.terms.find((t) => t.uni === c.uni.id);
  if (!rec) return null;
  const T = termsAt<TermsBody>(rec as never, today);
  const S = s.settings;
  // GSP's base rate for the level: a % of the fee, or a fixed amount (rate rows and promotions aside)
  const pct = T.rates?.[c.level as Level];
  const amt = T.fixed?.[c.level as Level];
  if (pct == null && amt == null) return null;
  // 3 Dec: on the first-year fee the student pays (their region's, when the course is priced for it: `pricedFor`)
  const gross = firstYearOf(c);
  const net = gross - (c.scholarship ?? 0);
  const fee = T.feeBasis === 'Tuition before scholarship' ? gross : net;
  const gsp = amt != null ? Number(amt) : (fee * Number(pct)) / 100;
  const currency = T.currency || CURRENCY[c.uni.country as keyof typeof CURRENCY] || c.currency;
  const basis = T.feeBasis === 'Tuition before scholarship' ? 'gross' : 'net';
  const out = (share: number) => ({ amount: Math.round((gsp * share) / 100 / 10) * 10, pctOfFee: Math.round(((gsp * share) / 100 / Math.max(1, fee)) * 10000) / 100 });
  if (!rpId) return { ...out(100), currency, share: null, basis };
  const r = s.records.find((x) => x.rp === rpId);
  const view = r?.view ?? S.rpView;
  if (!view.kinds.includes('Course commission')) return null;
  const ag = agreementOn(s, rpId, today);
  if (!r || !ag) return null;
  const A = termsAt<AgreementTerms>(ag, today);
  // the RP's base %: its own flat share, else the agreement's flat share, else its first band
  const share = r.ownFlat != null ? r.ownFlat : A.shareType === 'Flat' ? A.share ?? 0 : A.bands[0]?.pct ?? 0;
  return { ...out(share), currency, share, basis };
}

/** For the portals' Find courses: the RP in context (none in GSP's roles). */
let current: string | null = null;
export const setEstimateRp = (rpId: string | null) => {
  current = rpId;
};
export const estimateOf = (c: Course) => estimateFor(commState(), c, current, ctxOf().today);
// Find courses, the course page, Compare and an application's earnings read the estimate through data/courses.ts
setEarnOf(estimateOf);
