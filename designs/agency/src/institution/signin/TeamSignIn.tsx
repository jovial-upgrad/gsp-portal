import { useState } from 'react';
import { motion } from 'motion/react';
import { EmailCodeSignIn } from '../../components/EmailCodeSignIn';
import { AuthScene, settle, useScene } from './AuthScene';
import { TEAM_AUTH_PRESETS, memberFor, type Member } from './model';
import { signInRefusal } from '../../data/signinChecks';
import { signInAs } from '../user';
import '../../screens/signin/signin.css';
import '../institution.css';

const KEY = 'gsp-team-remember-id';
const remembered = () => {
  try {
    return localStorage.getItem(KEY) || '';
  } catch {
    return '';
  }
};

/**
 * The Institution Team's way in (29 Oct; no passwords, 23 Nov): the GSP email, then the 6-digit code we email to it. A GSP
 * admin gives access; there's no registering. Its own scene, with the team's name beside the logo.
 */
export function TeamSignIn({ preset, notice, onSignedIn, brand, lookup }: { preset: string | null; notice: string | null; onSignedIn: (m: Member) => void; brand?: [string, string]; /** Jovial, 21 Dec: whose GSP emails this sign-in knows (GSP · Admissions: its users in Admin). */ lookup?: (id: string) => Member | null }) {
  const p = preset && preset in TEAM_AUTH_PRESETS ? TEAM_AUTH_PRESETS[preset] : null;
  const [remember, setRemember] = useState(true);
  const team = brand ? brand.join(' ') : 'the Institution Team';
  return (
    <AuthScene sceneKey="team" hero={<TeamHero />} heroKey="team" brand={brand}>
      <EmailCodeSignIn
        lead="Sign in to upGrad GSP with your GSP email."
        label="GSP email"
        placeholder="name@gsp.upgrad.com"
        initialEmail={p && p.email ? p.email : remembered()}
        start={p?.start}
        notice={p ? null : notice}
        lookup={lookup ?? memberFor}
        refuse={signInRefusal}
        firstOf={(m) => m.first}
        welcome={`Opening ${team} portal…`}
        remember={remember}
        onRemember={setRemember}
        onSignedIn={(m) => {
          signInAs(m);
          try {
            if (remember) localStorage.setItem(KEY, m.email);
          } catch {
            /* not kept */
          }
          onSignedIn(m);
        }}
        after={<p className="auth-form__help isign__note">Your GSP admin gives you access, by email. There’s no signing up.</p>}
      />
    </AuthScene>
  );
}

/** What the photo says: the team's job, rising line by line once the photo is in. */
function TeamHero() {
  const { reduce, ready } = useScene();
  const line = (i: number) =>
    reduce ? {} : { initial: { y: '108%' }, animate: ready ? { y: '0%' } : undefined, transition: { duration: 0.9, ease: settle, delay: 0.45 + i * 0.1 } };
  return (
    <p className="auth__statement">
      <span className="auth__line">
        <motion.span className="auth__line-in" {...line(0)}>
          The universities and courses
        </motion.span>
      </span>{' '}
      <span className="auth__line auth__line--soft">
        <motion.span className="auth__line-in" {...line(1)}>
          every partner relies on.
        </motion.span>
      </span>
    </p>
  );
}
