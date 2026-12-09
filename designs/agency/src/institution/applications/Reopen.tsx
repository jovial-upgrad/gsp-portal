import { useState } from 'react';
import { Button } from '../../components/Button';
import { Field, TextInput } from '../../components/forms';
import { STATUS, reopenApplication, reopenedFrom, type Application } from '../../data/applications';

/**
 * Reopen a closed application (Jovial, 9 Dec, audit answers): back to the status it closed from, the reason optional,
 * logged on the application. Any GSP role that can change the application sees it; a deferral never does.
 */
export function ReopenApp({ a, by, update, say }: { a: Application; by: string; update: (fn: (x: Application) => Application) => void; say: (m: string) => void }) {
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState('');
  const to = STATUS[reopenedFrom(a)].text;
  if (!open)
    return (
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        Reopen
      </Button>
    );
  return (
    <div className="reopen">
      <p className="reopen__lead">It goes back to {to}.</p>
      <Field id={`reopen-${a.id}`} label="Why" optional>
        <TextInput id={`reopen-${a.id}`} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Say why, if it helps" />
      </Field>
      <div className="reopen__acts">
        <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>
          Cancel
        </Button>
        <Button
          size="sm"
          onClick={() => {
            update((x) => reopenApplication(x, { by, at: Date.now(), reason: why }));
            setOpen(false);
            say(`Reopened at ${to}`);
          }}
        >
          Reopen application
        </Button>
      </div>
    </div>
  );
}
