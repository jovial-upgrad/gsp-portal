import { motion } from 'motion/react';
import { settle, useScene } from '../../shell/AuthScene';
import { EmailCodeSignIn } from '../../components/EmailCodeSignIn';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { accountFor, type Account, type AuthState } from './model';
import { signInRefusal } from '../../data/signinChecks';
import './signin.css';

type Set = (fn: (a: AuthState) => AuthState) => void;

/** What sign in says on the photo: one statement, rising line by line once the photo is in. */
export function SignInHero() {
  const { reduce, ready } = useScene();
  const line = (i: number) =>
    reduce ? {} : { initial: { y: '108%' }, animate: ready ? { y: '0%' } : undefined, transition: { duration: 0.9, ease: settle, delay: 0.45 + i * 0.1 } };
  return (
    <p className="auth__statement">
      <span className="auth__line">
        <motion.span className="auth__line-in" {...line(0)}>
          The global marketplace
        </motion.span>
      </span>{' '}
      <span className="auth__line auth__line--soft">
        <motion.span className="auth__line-in" {...line(1)}>
          for international student recruitment.
        </motion.span>
      </span>
    </p>
  );
}

/** The glass panel's content for sign in: the email, then the code we email to it (no passwords, 23 Nov). */
export function SignInPanel({
  a,
  set,
  onJoin,
  onSignedIn,
  lead = 'Sign in to your partner account.',
}: {
  a: AuthState;
  set: Set;
  onJoin: () => void;
  onSignedIn: (acc: Account, email: string) => void;
  /** The line under "Welcome back", when the role says its own. */
  lead?: string;
}) {
  return (
    <EmailCodeSignIn
      key={`${a.start}-${a.id}`}
      lead={lead}
      initialEmail={a.id}
      start={a.start}
      notice={a.notice}
      lookup={accountFor}
      refuse={signInRefusal}
      firstOf={(acc) => acc.first}
      welcome="Opening your partner portal…"
      remember={a.remember}
      onRemember={(v) => set((p) => ({ ...p, remember: v }))}
      onSignedIn={onSignedIn}
      after={
        <>
          <div className="auth-or" role="presentation">
            <span>New to upGrad GSP?</span>
          </div>
          <Button variant="secondary" block className="join-btn" onClick={onJoin} iconRight={<Icon name="arrowRight" size={18} />}>
            Become a GSP partner
          </Button>
        </>
      }
    />
  );
}
