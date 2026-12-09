import { createContext, useContext, type ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import type { SignupState } from '../signup/model';

/**
 * The agency's standing in its own portal (Jovial, 8 Dec; PLAN's states table). **Suspended**: a banner on every page,
 * "New applications are paused. Live applications carry on. Talk to [BDM].", and every way to start an application
 * (Course search's Apply, Add an application from Applications or a student) stops with the same words; live
 * applications stay workable. **Rejected**: only Home, saying GSP couldn't activate the agency and the BDM will call.
 */
export type Standing = NonNullable<SignupState['standing']>;
const Paused = createContext<string | null>(null);
/** The words a paused agency sees where it would start an application, or null when it can. */
export const usePaused = () => useContext(Paused);
export const PausedProvider = ({ text, children }: { text: string | null; children: ReactNode }) => <Paused.Provider value={text}>{children}</Paused.Provider>;
export const pausedText = (bdm: string) => `New applications are paused. Live applications carry on. Talk to ${bdm || 'your BDM at GSP'}.`;

export function StandingBanner({ st, bdm }: { st: Standing; bdm: string }) {
  return (
    <div className="pstanding" role="status">
      <span className="pstanding__ic" aria-hidden="true">
        <Icon name="alert" size={18} />
      </span>
      <div>
        <p className="pstanding__title">Your agency is suspended</p>
        <p className="pstanding__text">
          {pausedText(bdm)}
          {st.reason ? ` Why: ${st.reason}.` : ''}
        </p>
      </div>
    </div>
  );
}

export function RejectedPanel({ bdm, reason }: { bdm: string; reason?: string }) {
  return (
    <div className="pstanding pstanding--final" role="status">
      <span className="pstanding__ic" aria-hidden="true">
        <Icon name="close" size={18} />
      </span>
      <div>
        <p className="pstanding__title">We couldn’t activate this agency</p>
        {reason && <p className="pstanding__text">Why: {reason}.</p>}
        <p className="pstanding__text">
          {bdm || 'Your BDM at GSP'} will call you to explain. To apply again, sign up afresh from the sign-in page once you have what GSP asked for.
        </p>
      </div>
    </div>
  );
}
