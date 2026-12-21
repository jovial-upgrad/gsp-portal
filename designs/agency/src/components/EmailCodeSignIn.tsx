import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Field, Form, Switch, TextInput, describedBy } from './forms';
import { CodeInput } from './CodeInput';
import { Button } from './Button';
import { Icon } from './Icon';
import { TEST_CODE } from '../data/testing';
import '../screens/signin/signin.css';
import '../screens/signup/signup.css';

const ease = [0.2, 0.8, 0.2, 1] as const;
const MAX_TRIES = 5;
const PAUSE_MINUTES = 15;
const RESEND_SECONDS = 30;
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
/** "n••••@upgard.com": where the code went, without spelling the address out. */
export const maskEmail = (email: string) => {
  const [user, domain] = email.trim().split('@');
  return domain ? `${user.slice(0, 1)}${'•'.repeat(Math.max(3, Math.min(6, user.length - 1)))}@${domain}` : email;
};

export type SignInStart = 'email' | 'code' | 'paused';

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [active]);
  return now;
}

/**
 * Signing in with an email and a code (Nesil, 23 Nov: no passwords, in every role). Step one, the email and Send code;
 * step two, the 6-digit code sent to it (masked), with Send a new code after 30 seconds and Change email. A wrong
 * code says so; five wrong codes pause sign-in for 15 minutes. An email with no account gets the same "we've sent a
 * code" (so nobody learns who has an account), and no code works for it. The test code is 000000.
 */
export function EmailCodeSignIn<A>({
  lead,
  lookup,
  firstOf,
  onSignedIn,
  welcome,
  initialEmail = '',
  notice,
  remember,
  onRemember,
  after,
  idPrefix = 'si',
  start = 'email',
  label = 'Email',
  placeholder = 'you@youragency.com',
  refuse,
}: {
  lead: string;
  /** The account for an email (or the part before its @), if there is one. */
  lookup: (email: string) => A | null;
  firstOf: (a: A) => string;
  onSignedIn: (a: A, email: string) => void;
  /** What the welcome says under "Welcome back, Nesil": "Opening your partner portal…". */
  welcome: string;
  initialEmail?: string;
  notice?: string | null;
  remember?: boolean;
  onRemember?: (on: boolean) => void;
  /** Below the form: Become a GSP partner, or a line on who gives access. */
  after?: ReactNode;
  idPrefix?: string;
  /** Where a review link opens it: the email, the code just sent, or sign-in paused after five wrong codes. */
  start?: SignInStart;
  /** GSP's own people: "GSP email", name@gsp.upgrad.com. */
  label?: string;
  placeholder?: string;
  /** Jovial, 21 Dec: after the right code, why this email can't come in (removed from the team, access turned off). */
  refuse?: (email: string) => { title: string; text: string } | null;
}) {
  const reduce = useReducedMotion();
  const [step, setStep] = useState<'email' | 'code' | 'done'>(start === 'email' ? 'email' : 'code');
  const [email, setEmail] = useState(initialEmail);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(() => (start === 'email' ? 0 : Date.now() + RESEND_SECONDS * 1000));
  const [tries, setTries] = useState(start === 'paused' ? MAX_TRIES : 0);
  const [pausedUntil, setPausedUntil] = useState(() => (start === 'paused' ? Date.now() + PAUSE_MINUTES * 60_000 : 0));
  const [who, setWho] = useState<A | null>(null);
  const [refused, setRefused] = useState<{ title: string; text: string } | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const now = useNow(step === 'code' || pausedUntil > 0);
  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const pauseLeft = Math.max(0, pausedUntil - now);
  useEffect(() => {
    if (pausedUntil && !pauseLeft) {
      setPausedUntil(0);
      setTries(0);
    }
  }, [pauseLeft, pausedUntil]);

  const emailErr = tried && !email.trim() ? `Enter your ${label === 'Email' ? 'email' : label}.` : tried && !isEmail(email) && !lookup(email) ? `Enter a full email address, like ${placeholder}.` : null;
  const send = () => {
    setTried(true);
    if (!email.trim() || (!isEmail(email) && !lookup(email)) || busy) return;
    setBusy(true);
    timer.current = window.setTimeout(() => {
      setBusy(false);
      setCode('');
      setCodeError(null);
      setResendAt(Date.now() + RESEND_SECONDS * 1000);
      setStep('code');
      window.setTimeout(() => codeRef.current?.focus(), 80);
    }, 700);
  };
  const check = (c: string) => {
    if (pauseLeft || busy) return;
    setBusy(true);
    timer.current = window.setTimeout(() => {
      setBusy(false);
      const acc = lookup(email);
      // the right code, but the person may not come in any more: say why, and don't count a try
      const no = c === TEST_CODE ? refuse?.(email) ?? null : null;
      if (no) {
        setRefused(no);
        setCode('');
        return;
      }
      if (acc && c === TEST_CODE) {
        setWho(acc);
        setStep('done');
        timer.current = window.setTimeout(() => onSignedIn(acc, email.trim()), 1500);
        return;
      }
      const n = tries + 1;
      setTries(n);
      setCode('');
      if (n >= MAX_TRIES) {
        setPausedUntil(Date.now() + PAUSE_MINUTES * 60_000);
        setCodeError(null);
      } else {
        const left = MAX_TRIES - n;
        setCodeError(left <= 2 ? `That code doesn’t match. ${left} ${left === 1 ? 'try' : 'tries'} left before sign-in pauses for ${PAUSE_MINUTES} minutes.` : 'That code doesn’t match. Check the latest email from GSP, or send a new code.');
        window.setTimeout(() => codeRef.current?.focus(), 40);
      }
    }, 650);
  };

  if (step === 'done' && who) {
    return (
      <div className="welcome" role="status">
        <motion.div className="success-mark" initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 22 }} aria-hidden="true">
          <svg viewBox="0 0 48 48" width="48" height="48">
            <motion.path d="M14 25l7 7 14-15" fill="none" stroke="currentColor" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.42, ease, delay: 0.15 }} />
          </svg>
        </motion.div>
        <motion.div initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.2, ease }}>
          <h1 className="auth-form__title">Welcome back, {firstOf(who)}</h1>
          <p className="auth-form__lead">{welcome}</p>
        </motion.div>
        <div className="welcome__bar" aria-hidden="true">
          <motion.span initial={reduce ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 1.3, ease: [0.4, 0, 0.2, 1] }} />
        </div>
      </div>
    );
  }

  const mm = Math.floor(pauseLeft / 60000);
  const ss = Math.floor((pauseLeft % 60000) / 1000);

  return (
    <AnimatePresence mode="wait" initial={false}>
      {step === 'email' ? (
        <motion.div key="email" className="auth-form" initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2, ease }}>
          <h1 className="auth-form__title">Welcome back</h1>
          <p className="auth-form__lead">{lead}</p>
          {notice && (
            <div className="banner banner--ok" role="status">
              <Icon name="checkCircle" size={18} />
              <p className="banner__body">{notice}</p>
            </div>
          )}
          <Form className="auth-form__fields" onSubmit={send}>
            <Field id={`${idPrefix}-id`} label={label} error={emailErr}>
              <TextInput
                id={`${idPrefix}-id`}
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={placeholder}
                value={email}
                invalid={!!emailErr}
                aria-describedby={describedBy(`${idPrefix}-id`, emailErr)}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            {onRemember && (
              <Switch id={`${idPrefix}-remember`} checked={!!remember} onChange={onRemember}>
                Keep me signed in
              </Switch>
            )}
            <Button type="submit" block loading={busy} iconRight={busy ? undefined : <Icon name="arrowRight" size={18} />}>
              {busy ? 'Sending your code…' : 'Send code'}
            </Button>
            <p className="auth-form__note">We’ll email you a 6-digit code to sign in. No password needed.</p>
          </Form>
          {after}
        </motion.div>
      ) : (
        <motion.div key="code" className="auth-form" initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2, ease }}>
          <span className="code-mark" aria-hidden="true">
            <Icon name="mail" size={22} />
          </span>
          <h1 className="auth-form__title">Check your email</h1>
          <p className="auth-form__lead">
            If <strong>{maskEmail(email)}</strong> has an account, we’ve sent it a 6-digit code. Enter it to sign in.
          </p>
          {refused ? (
            <div className="banner banner--bad" role="alert">
              <Icon name="lock" size={18} />
              <div className="banner__body">
                <p className="banner__title">{refused.title}</p>
                <p>{refused.text}</p>
              </div>
            </div>
          ) : pauseLeft > 0 ? (
            <div className="banner banner--bad" role="alert">
              <Icon name="lock" size={18} />
              <div className="banner__body">
                <p className="banner__title">
                  Sign-in is paused for <span className="num">{mm}:{String(ss).padStart(2, '0')}</span>
                </p>
                <p>After {MAX_TRIES} wrong codes we pause sign-in to keep your data safe. Then send a new code.</p>
              </div>
            </div>
          ) : (
            <div className="ev__panel ev__panel--page ev__panel--signin">
              <label className="ev__label" htmlFor={`${idPrefix}-code`}>
                6-digit code
              </label>
              <div className="ev__row">
                <CodeInput
                  ref={codeRef}
                  id={`${idPrefix}-code`}
                  value={code}
                  invalid={!!codeError}
                  disabled={busy}
                  describedBy={`${idPrefix}-code-msg`}
                  onChange={(c) => {
                    setCode(c);
                    setCodeError(null);
                  }}
                  onComplete={check}
                />
                {busy && (
                  <span className="ev__checking" role="status">
                    <span className="btn__spinner" aria-hidden="true" />
                    Checking…
                  </span>
                )}
              </div>
              <p id={`${idPrefix}-code-msg`} className={`ev__msg ${codeError ? 'is-error' : ''}`} role={codeError ? 'alert' : undefined}>
                {codeError ? (
                  <>
                    <Icon name="alert" size={16} />
                    <span>{codeError}</span>
                  </>
                ) : (
                  <span>The code works for 10 minutes. Not there? Check your spam folder.</span>
                )}
              </p>
            </div>
          )}
          <div className="ev__actions">
            {wait > 0 ? (
              <span className="ev__wait" aria-live="polite">
                Send a new code in <span className="num">0:{String(wait).padStart(2, '0')}</span>
              </span>
            ) : (
              <button
                type="button"
                className="btn btn--link"
                disabled={pauseLeft > 0 || !!refused}
                onClick={() => {
                  setCode('');
                  setCodeError(null);
                  setResendAt(Date.now() + RESEND_SECONDS * 1000);
                  window.setTimeout(() => codeRef.current?.focus(), 60);
                }}
              >
                Send a new code
              </button>
            )}
            <span aria-hidden="true" className="ev__dot">
              ·
            </span>
            <button
              type="button"
              className="btn btn--link"
              onClick={() => {
                setStep('email');
                setTried(false);
                setRefused(null);
              }}
            >
              Change email
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
