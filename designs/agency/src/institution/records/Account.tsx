import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';

/**
 * The account, on phones (the initials in the top bar): who's signed in, and Sign out. A GSP admin manages access.
 * QA round 3 (S13): `team` names the role the access is to (each portal its own); `queues` lists the work queues the
 * person is in, from the queue settings.
 */
export function AccountPage({ name, org, email, onSignOut, team, queues }: { name: string; org: string; email: string; onSignOut: () => void; team?: string; queues?: { name: string; lead: boolean }[] }) {
  const initials = name.split(' ').map((p) => p[0]).slice(0, 2).join('');
  return (
    <div className="ipage">
      <header className="stu__head">
        <div className="stu__titles">
          <h1 className="page__title">Account</h1>
          <p className="stu__lead">{team ? `Your GSP admin gives and removes access to ${team}.` : 'Your admin gives and removes access.'}</p>
        </div>
      </header>
      <section className="card acard iacct" aria-label="Signed in as">
        <span className="savatar iacct__av" aria-hidden="true">
          {initials}
        </span>
        <div className="iacct__t">
          <p className="iacct__name">{name}</p>
          <p className="iacct__org">{org}</p>
          <p className="iacct__mail">{email}</p>
        </div>
        <Button variant="secondary" iconLeft={<Icon name="logout" size={18} />} onClick={onSignOut}>
          Sign out
        </Button>
      </section>
      {queues && queues.length > 0 && (
        <section className="card acard iacct__qs" aria-labelledby="iacct-q">
          <h2 className="iacct__qh" id="iacct-q">
            Your queues
          </h2>
          <ul className="iacct__ql">
            {queues.map((q) => (
              <li key={q.name}>
                <span>{q.name}</span>
                <span className="iacct__qr">{q.lead ? 'Lead' : 'Member'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
