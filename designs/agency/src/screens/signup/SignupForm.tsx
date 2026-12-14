import { useEffect, useMemo } from 'react';
import { useReducedMotion } from 'motion/react';
import { Checkbox, Field, Form as SubmitForm, TextInput, describedBy } from '../../components/forms';
import { CountryCombobox } from '../../components/CountryCombobox';
import { PhoneInput } from '../../components/PhoneInput';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { countryByName } from '../../data/partners';
import { emailInUse } from '../../data/directory';
import { REGISTER_ORDER, isEmail, validateRegister, type SignupForm as Form, type SignupState } from './model';

type Props = {
  s: SignupState;
  set: (fn: (s: SignupState) => SignupState) => void;
  onSubmit: () => void;
  onSignIn: () => void;
};

/**
 * Becoming a partner starts small (Nesil, 20 Nov; Jovial, 3 Dec, R341): the business name, its country, a mobile number
 * (with the country's flag and dial code) and the email, on one screen with no scrolling, and no password (sign-in is
 * the email and a code, R340). Demo 1 stays: the email "gets admin rights and will see commissions" (R311) and must not
 * belong to any user already (R313). The code to verify the email comes next; your name and the rest of the business
 * details are asked in the portal.
 */
export function SignupForm({ s, set, onSubmit, onSignIn }: Props) {
  const reduce = useReducedMotion();
  const errors = useMemo(() => validateRegister(s), [s]);
  const f = s.form;

  const show = (k: keyof Form) => (s.submitted || s.touched[k] ? errors[k] ?? null : null);
  const up = (patch: Partial<Form>) => set((p) => ({ ...p, form: { ...p.form, ...patch } }));
  const touch = (k: keyof Form) => set((p) => ({ ...p, touched: { ...p.touched, [k]: true } }));

  const listed = s.submitted ? REGISTER_ORDER.filter((k) => errors[k]) : [];
  const inUse = isEmail(f.email) && emailInUse(f.email);

  // When a submit attempt fails, take people to the first field that needs fixing; its error is read out with it.
  const attempt = s.submitted ? s.attempts ?? 0 : 0;
  useEffect(() => {
    if (attempt === 0) return;
    const first = REGISTER_ORDER.find((k) => errors[k]);
    const el = first ? document.getElementById(`su-${first}`) : null;
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  }, [attempt]); // only on a new attempt, with that attempt's errors

  const sending = s.email.status === 'sending';

  return (
    <div className="signup signup--short">
      <header className="signup__head">
        <h1 className="auth-form__title">
          Become a <span className="brand-phrase">GSP partner</span>
        </h1>
      </header>

      <SubmitForm className="signup__form" onSubmit={onSubmit}>
        {/* errors show next to their fields only; this line tells screen readers how many there are */}
        <p className="vh" role="status">
          {listed.length > 0 ? `${listed.length} ${listed.length === 1 ? 'field needs' : 'fields need'} attention.` : ''}
        </p>

        {/* 20 Nov (Nesil): four fields, no sections, so the form fits without scrolling */}
        <Field id="su-biz" required label="Business name" error={show('biz')}>
          <TextInput
            id="su-biz"
            autoComplete="organization"
            value={f.biz}
            invalid={!!show('biz')}
            aria-describedby={describedBy('su-biz', show('biz'))}
            onChange={(e) => up({ biz: e.target.value })}
            onBlur={() => touch('biz')}
          />
        </Field>
        <Field id="su-country" required label="Country" error={show('country')}>
          <CountryCombobox
            id="su-country"
            value={f.country}
            invalid={!!show('country')}
            describedBy={describedBy('su-country', show('country'))}
            onChange={(name) => {
              if (name === f.country) return;
              const c = countryByName(name);
              up({ country: name, state: '', dial: c?.dial ?? f.dial, ownerDial: c?.dial ?? f.ownerDial });
            }}
          />
        </Field>
        <Field id="su-phone" required label="Mobile number" error={show('phone')}>
          <PhoneInput
            country={f.country}
            id="su-phone"
            dial={f.dial}
            number={f.phone}
            invalid={!!show('phone')}
            describedBy={describedBy('su-phone', show('phone'))}
            onDial={(dial) => up({ dial })}
            onNumber={(phone) => up({ phone })}
            onBlur={() => touch('phone')}
          />
        </Field>
        <div className="ev">
          {/* Demo 1 (R311): who this email is */}
          <Field id="su-email" required label="Email" hint="This email gets admin rights and will see commissions." error={show('email')}>
            <TextInput
              id="su-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@youragency.com"
              value={f.email}
              invalid={!!show('email')}
              aria-describedby={describedBy('su-email', show('email'), true)}
              onChange={(e) => up({ email: e.target.value })}
              onBlur={() => f.email && touch('email')}
            />
          </Field>
          {inUse && s.touched.email && (
            <p className="ev__inuse">
              <a
                href="#signin"
                onClick={(e) => {
                  e.preventDefault();
                  onSignIn();
                }}
              >
                Sign in instead
              </a>
              <span aria-hidden="true">·</span>
              <span>Joining a team that’s already on GSP? Ask its admin to invite you.</span>
            </p>
          )}
        </div>

        {/* Jovial, 14 Dec (late): the Commissions email, the sign-up email unless they give another */}
        <Checkbox id="su-commsame" checked={f.commSame !== false} onChange={(v) => up({ commSame: v })}>
          Send commission statements to this email
        </Checkbox>
        {f.commSame === false && (
          <Field id="su-commEmail" required label="Commissions email" hint="Commission statements and remittances go here." error={show('commEmail')}>
            <TextInput
              id="su-commEmail"
              type="email"
              inputMode="email"
              autoComplete="off"
              placeholder="accounts@youragency.com"
              value={f.commEmail ?? ''}
              invalid={!!show('commEmail')}
              aria-describedby={describedBy('su-commEmail', show('commEmail'), true)}
              onChange={(e) => up({ commEmail: e.target.value })}
              onBlur={() => f.commEmail && touch('commEmail')}
            />
          </Field>
        )}

        <div className="signup__submit">
          <p className="signup__terms">
            By creating an account you agree to the{' '}
            <a href="#terms" onClick={(e) => e.preventDefault()}>
              partner terms
            </a>{' '}
            and{' '}
            <a href="#privacy" onClick={(e) => e.preventDefault()}>
              privacy policy
            </a>
            .
          </p>
          <Button type="submit" block loading={sending} iconRight={<Icon name="arrowRight" size={18} />}>
            {sending ? 'Sending your code…' : 'Continue'}
          </Button>
          <p className="signup__next">Next, we’ll email you a code to verify your email.</p>
        </div>
      </SubmitForm>
    </div>
  );
}
