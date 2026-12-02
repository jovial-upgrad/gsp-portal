/**
 * Master partner rules the forms and pages share (Jovial, 2 Dec), read from the MP terms and RP Ops' RP–MP link.
 */
import { mpTermsOn, type Ctx } from './engine';
import type { CommState } from './model';

const today = () => new Date().toISOString().slice(0, 10);

/** RPs (of those given) under an MP that takes all commission ("All through the MP"): a notice can't be issued to them. */
export function rpsBlockedByMp(state: Pick<CommState, 'mpTerms'>, ctx: Pick<Ctx, 'rps'>, rps: string[], day = today()): { rp: string; mp: string }[] {
  return rps.flatMap((id) => {
    const r = ctx.rps.find((x) => x.id === id);
    const on = mpTermsOn(state, r, day);
    return on && on.T.model === 'All through the MP' ? [{ rp: id, mp: on.mp }] : [];
  });
}

/** Whether an RP is paid through its MP today (its Earnings and Commission tab say so, with no amounts). */
export function paidThroughMp(state: Pick<CommState, 'mpTerms'>, ctx: Pick<Ctx, 'rps'>, rp: string, day = today()): string | null {
  const on = mpTermsOn(state, ctx.rps.find((x) => x.id === rp), day);
  return on && on.T.model === 'All through the MP' ? on.mp : null;
}
