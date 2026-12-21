import { ctxRps, setEarnAs, setMpAs, useComm, useEarnAs, useMpAs } from '../finance/commission/store';
import { mpLogins, mpSignIn, sampleMps } from '../rpops/records/masters';
import { useMemo, useState, type ReactNode } from 'react';
import { useOpenLine, type OpenLine } from './lineStage';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Icon } from '../components/Icon';
import type { Theme } from '../theme';
import { PAIR, ROLES, roleLabel, type Role } from './roles';
import type { Link } from './link';
import { ScenarioPick } from './scenarios/Scenario';
import './proto.css';

export type Device = 'desktop' | 'phone';
type Group = { title: string; items: { key: string; label: string; /** shown indented, under the item before it */ sub?: boolean }[] };

/** A group heading that opens and closes what's under it. */
function Section({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  const reduce = useReducedMotion();
  const fold = reduce ? {} : { initial: { opacity: 0, height: 0 }, animate: { opacity: 1, height: 'auto' }, exit: { opacity: 0, height: 0 }, transition: { duration: 0.2 } };
  return (
    <div>
      <button type="button" className="proto__label proto__toggle" aria-expanded={open} onClick={onToggle}>
        {title}
        <Icon name="chevronDown" size={16} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="body" className="proto__body" {...fold}>
            <div className="proto__inner">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Prototype-only controls: jump to any state, switch theme and device, and, beside them, the role the portal is
 * seen as. Not part of the product design.
 */
export function ProtoPanel({
  groups,
  current,
  onJump,
  theme,
  onTheme,
  device,
  onDevice,
  role,
  onRole,
  link,
  onLink,
  links,
  onSplit,
  pane = false,
  onReset,
}: {
  groups: Group[];
  current: string | null;
  onJump: (key: string) => void;
  theme: Theme;
  onTheme: (t: Theme) => void;
  device: Device;
  onDevice: (d: Device) => void;
  role: Role;
  onRole: (r: Role) => void;
  /** Which applications are the same in both roles. */
  link: Link;
  onLink: (l: Link) => void;
  /** The applications that can be connected one at a time. */
  links: { id: string; label: string }[];
  /** Opens Side by side, when this window can show it. */
  onSplit?: () => void;
  /** In a pane of Side by side: the role is the pane's. */
  pane?: boolean;
  onReset: () => void;
}) {
  // one of the two opens at a time: the prototype controls, or the role menu
  const [shown, setShown] = useState<'proto' | 'role' | 'stage' | null>(null);
  // Jovial, 17 Dec: Stage + Status (Nesil's, for an application) for GSP · Finance on a commission line's record
  const openLine = useOpenLine();
  const stageOn = !!openLine && role === 'gsp-finance';
  // UI review X12 (8 Dec): the two buttons fold into one small icon, so they don't cover a page's foot
  const [mini, setMini] = useState(false);
  const open = shown === 'proto';
  const setOpen = (v: boolean) => setShown(v ? 'proto' : null);
  const roleNow = ROLES.find((r) => r.key === role)!;
  // a group the reviewer hasn't opened or closed starts open only if it holds the state on screen; "Try" starts open
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const isOpen = (title: string, byDefault: boolean) => folds[title] ?? byDefault;
  const toggle = (title: string, byDefault: boolean) => setFolds((f) => ({ ...f, [title]: !(f[title] ?? byDefault) }));
  return (
    <div className={`proto ${shown ? 'is-open' : ''}`} onKeyDown={(e) => e.key === 'Escape' && shown && setShown(null)}>
      {open && (
        <div className="proto__panel" role="dialog" aria-label="Prototype controls">
          <div className="proto__head">
            <p className="proto__title">Prototype controls</p>
            <button type="button" className="proto__close" aria-label="Close prototype controls" onClick={() => setOpen(false)}>
              <Icon name="close" size={18} />
            </button>
          </div>
          <p className="proto__note">Not part of the design. Use these to review every state.</p>

          {groups.map((g) => {
            const byDefault = g.items.some((p) => p.key === current);
            return (
              <Section key={g.title} title={g.title} open={isOpen(g.title, byDefault)} onToggle={() => toggle(g.title, byDefault)}>
                <div className="proto__states">
                  {g.items.map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      className={`proto__state ${p.sub ? 'proto__state--sub' : ''} ${current === p.key ? 'is-on' : ''}`}
                      onClick={() => onJump(p.key)}
                    >
                      <span>{p.label}</span>
                      <code>#{p.key}</code>
                    </button>
                  ))}
                </div>
              </Section>
            );
          })}

          <ScenarioPick />

          {role.startsWith('rp-admin') && <EarnAs />}

          <p className="proto__label">Theme</p>
          <div className="proto__seg" role="radiogroup" aria-label="Theme">
            {(['light', 'dark'] as Theme[]).map((t) => (
              <button key={t} type="button" role="radio" aria-checked={theme === t} onClick={() => onTheme(t)}>
                <Icon name={t === 'light' ? 'sun' : 'moon'} size={16} />
                {t[0].toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>

          <p className="proto__label">Device</p>
          <div className="proto__seg" role="radiogroup" aria-label="Device">
            {(['desktop', 'phone'] as Device[]).map((d) => (
              <button key={d} type="button" role="radio" aria-checked={device === d} onClick={() => onDevice(d)}>
                <Icon name={d === 'desktop' ? 'monitor' : 'mobile'} size={16} />
                {d === 'desktop' ? 'Desktop' : 'Phone 390'}
              </button>
            ))}
          </div>

          <Section title="Try" open={isOpen('Try', true)} onToggle={() => toggle('Try', true)}>
            <ul className="proto__tips">
              <li>Sign in with <code>nesil@upgard.com</code>, then the code <code>000000</code>. There are no passwords. Any other code is wrong; 5 in a row pause sign-in.</li>
              <li><code>ananya</code>, <code>rahul@horizonoverseas.in</code> and <code>lan@saigonbridge.vn</code> sign in the same way. An email with no account is told a code was sent, and no code works.</li>
              <li>The email code is <code>000000</code>, when signing in and becoming a partner. Any other code is wrong.</li>
              <li>Becoming a partner: a short form, then the code. The account opens the portal with only Home open; Home asks for the business details and documents, and sending them opens Find courses and Profile.</li>
              <li>Documents: any PDF, JPG or PNG up to 20 MB uploads; other formats or bigger files show what to do. Drag a file onto a slot, or choose one.</li>
              <li>Find courses: try <code>MBA in UK under 25 lakhs</code>, <code>mba uk under 22k jan</code>, a typo like <code>abertey</code>, or the old name <code>University of Adelaide</code>. State Punjab with Australia hides some courses, and says which.</li>
              <li>Add an application, Documents: GSP Assist checks each marksheet by its file name. <code>blurry_12th.jpg</code> isn’t clear, <code>10th_marks.pdf</code> uploaded for the 12th is the wrong document, and a file with another person’s first name (<code>rohit_12th.pdf</code> for Priya) is a name mismatch: each asks to re-upload. Anything else is uploaded.</li>
              <li>Applications: GSP Assist reads each upload by its file name. For a marksheet or transcript, a file named <code>ielts_result.pdf</code> is caught as the wrong document and <code>blurry_photo.jpg</code> as unreadable; anything else reads as right. The chat is with your GSP contact: nothing answers on its own, so a reply comes from GSP’s side (open the application in a GSP role, or connect the two). Documents go in Documents, not the chat.</li>
              <li>Students: name a passport file after a person (<code>meera_iyer_passport.jpg</code>) and autofill uses that name. Email <code>priya.raman@gmail.com</code> is already a student; passport <code>P7712045</code> is on another agency's student. In a record, drop several files at once on “Upload … documents”: the file name says what each is (<code>passport</code>, <code>btech</code> or <code>transcript</code>, <code>12th</code>, <code>ielts</code>, <code>cv</code>, <code>sop</code>…), and anything else goes to Additional documents. Passports, marksheets and score reports are read in with sample values.</li>
              <li>Portal: “Registered: Onboarding” and “Onboarding: Documents” show registering on Home. “Onboarding: Verification Failed” plays GSP returning 1 or 2 documents with a note each, and “Verified: Agreement to sign” plays GSP verifying the agency: the partner agreement comes next. “Agreement: With GSP” and “Agreement: Not accepted” play GSP checking the signed copy, and “Agreement accepted: All Access” opens Commission and the Home summary. After registering, they act on yours.</li>
              <li>Email <code>ananya@horizonoverseas.in</code> is already registered.</li>
              <li>Referral code <code>ADI-204</code> assigns Aditya Rao as your contact.</li>
              <li>City Bengaluru, Mumbai, Delhi, Kathmandu, Dhaka or Colombo picks a named contact.</li>
            </ul>
          </Section>

          <button type="button" className="proto__reset" onClick={onReset}>
            <Icon name="refresh" size={16} />
            Reset everything
          </button>
        </div>
      )}
      {mini ? (
        <button type="button" className="proto__mini" aria-label="Show the prototype buttons" title="Prototype" onClick={() => setMini(false)}>
          <Icon name="sliders" size={18} />
        </button>
      ) : (
      <div className="proto__fabs">
        <button type="button" className="proto__fold" aria-label="Fold the prototype buttons into one icon" title="Fold away" onClick={() => (setMini(true), setShown(null))}>
          <Icon name="collapse" size={16} />
        </button>
        {stageOn && openLine && <LineStage line={openLine} open={shown === 'stage'} onOpen={(v) => setShown(v ? 'stage' : null)} />}
        {/* in a pane of Side by side the role is the pane's */}
        {!pane && (
        <div className="proto__rolewrap">
          {shown === 'role' && (
            <div className="proto__panel proto__roles" role="dialog" aria-label="Role">
              <p className="proto__title">View as</p>
              <p className="proto__note">For testing: the portal each role sees.</p>
              <div className="proto__states" role="radiogroup" aria-label="Role">
                {ROLES.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    role="radio"
                    aria-checked={role === r.key}
                    className={`proto__role ${role === r.key ? 'is-on' : ''}`}
                    onClick={() => {
                      onRole(r.key);
                      setShown(null);
                    }}
                  >
                    <span className="proto__role-t">
                      <span className="proto__role-name">{r.label}</span>
                      <span className="proto__role-note">{r.note}</span>
                    </span>
                    {role === r.key && <Icon name="check" size={16} strokeWidth={2.4} />}
                  </button>
                ))}
              </div>
              {role === 'master-partner' && <MpAs />}
              <div className="proto__link">
                <p className="proto__label" id="proto-link">
                  Connect {PAIR.map(roleLabel).join(' and ')}
                </p>
                <p className="proto__note">A connected application is the same in both roles: request a document or change the status in one, and the other shows it.</p>
                <div className="proto__seg" role="radiogroup" aria-labelledby="proto-link">
                  {(
                    [
                      ['off', 'Off'],
                      ['one', 'One'],
                      ['all', 'All'],
                    ] as const
                  ).map(([m, label]) => (
                    <button key={m} type="button" role="radio" aria-checked={link.mode === m} onClick={() => onLink({ mode: m, app: link.app || links[0]?.id || '' })}>
                      {label}
                    </button>
                  ))}
                </div>
                {link.mode === 'one' && (
                  <select className="proto__select" aria-label="Application to connect" value={link.app || links[0]?.id} onChange={(e) => onLink({ mode: 'one', app: e.target.value })}>
                    {links.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                )}
                {onSplit && (
                  <button
                    type="button"
                    className="proto__split"
                    onClick={() => {
                      setShown(null);
                      onSplit();
                    }}
                  >
                    <Icon name="monitor" size={16} />
                    See both side by side
                  </button>
                )}
              </div>
            </div>
          )}
          <button type="button" className="proto__rolebtn" aria-haspopup="dialog" aria-expanded={shown === 'role'} onClick={() => setShown((s) => (s === 'role' ? null : 'role'))}>
            <Icon name="people" size={18} />
            <span className="proto__fab-k">Role</span>
            {roleNow.label}
            {link.mode !== 'off' && (
              <span className="proto__linked" title={link.mode === 'all' ? 'All applications connected' : `${link.app} connected`}>
                <span className="vh">, </span>connected
              </span>
            )}
            <Icon name="chevronDown" size={16} className="proto__fab-chev" />
          </button>
        </div>
        )}
        <button type="button" className="proto__fab" aria-expanded={open} onClick={() => setShown((s) => (s === 'proto' ? null : 'proto'))}>
          <Icon name="sliders" size={18} />
          Prototype
        </button>
      </div>
      )}
    </div>
  );
}

/** Master Partner: which Master Partner's user signs in (Jovial, 17 Dec): any with an active user, from the records. */
function MpAs() {
  const as = useMpAs();
  const all = useMemo(sampleMps, []);
  const now = mpSignIn(all, as)?.mp.id ?? '';
  return (
    <div className="proto__link">
      <p className="proto__label" id="proto-mp">
        Sign in as
      </p>
      <p className="proto__note">The Master Partner whose portal to open: its lines, requests and invoices, its RPs and team.</p>
      <select className="proto__select" aria-labelledby="proto-mp" value={now} onChange={(e) => setMpAs(e.target.value)}>
        {mpLogins(all).map((m) => (
          <option key={m.id} value={m.id}>
            {m.name} ({m.code})
          </option>
        ))}
      </select>
    </div>
  );
}

/** RP Admin: whose Earnings to show (Deepesh's walkthrough, 11 Nov): any RP with a commission record. Prototype only. */
function EarnAs() {
  const s = useComm();
  const as = useEarnAs();
  const rps = ctxRps().filter((r) => s.records.some((x) => x.rp === r.id));
  return (
    <>
      <p className="proto__label" id="proto-earn">
        Commission as
      </p>
      <p className="proto__note">See another RP’s Commission page: one that reached a new band, one whose terms changed, one on notices.</p>
      <select className="proto__select" aria-labelledby="proto-earn" value={as} onChange={(e) => setEarnAs(e.target.value)}>
        <option value="">Your agency</option>
        {rps.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
    </>
  );
}

/**
 * Stage + Status for a commission line (Jovial, 17 Dec), as Nesil's for an application: the line's stages in order (the
 * model's status groups), each with its statuses; picking one moves the line there by its records. Only the picks its
 * records can reach are listed (worked out when the pop-up opens).
 */
function LineStage({ line, open, onOpen }: { line: OpenLine; open: boolean; onOpen: (v: boolean) => void }) {
  const can = useMemo(() => (open ? line.reachable() : new Set<string>()), [open, line]);
  const stageNow = line.stages.find((g) => g.items.some((i) => i.key === line.now));
  return (
    <div className="proto__rolewrap">
      {open && (
        <div className="proto__panel proto__roles proto__stages" role="dialog" aria-label="Stage and status">
          <p className="proto__title">Stage + Status</p>
          <p className="proto__note">For testing: puts {line.id} at any stage and status, by the records that give it (an invoice, a payment, the RP’s invoice…).</p>
          {line.stages.map((st) => {
            const items = st.items.filter((i) => can.has(i.key) || i.key === line.now);
            if (!items.length) return null;
            return (
              <div key={st.label} className="proto__stage" role="group" aria-label={`${st.n}. ${st.label}`}>
                <p className="proto__label">
                  {st.n}. {st.label}
                </p>
                <div className="proto__states" role="radiogroup" aria-label={st.label}>
                  {items.map((i) => (
                    <button
                      key={i.key}
                      type="button"
                      role="radio"
                      aria-checked={line.now === i.key}
                      className={`proto__role ${line.now === i.key ? 'is-on' : ''}`}
                      onClick={() => {
                        if (line.now !== i.key) line.move(i.key);
                        onOpen(false);
                      }}
                    >
                      <span className="proto__role-name">{i.label}</span>
                      {line.now === i.key && <Icon name="check" size={16} strokeWidth={2.4} />}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <button type="button" className="proto__rolebtn" aria-haspopup="dialog" aria-expanded={open} onClick={() => onOpen(!open)}>
        <Icon name="sort" size={18} />
        <span className="proto__fab-k">Stage + Status</span>
        {stageNow ? `${stageNow.n}. ${stageNow.label}` : line.now}
        <Icon name="chevronDown" size={16} className="proto__fab-chev" />
      </button>
    </div>
  );
}
