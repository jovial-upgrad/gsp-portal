import { useState } from 'react';
import { Sheet } from './Sheet';
import { Button } from './Button';
import { Checkbox, Field, SelectInput } from './forms';
import { ADMIN_ROLE, NON_ADMIN_ROLES, adminsOf } from '../data/team';
import type { TeamRole } from '../data/students';
import './admins.css';

type Person = { id: string; name: string; email?: string; role: TeamRole; invited?: boolean };

/**
 * Change an RP's admins (Deepesh, Demo 1, 30 Nov): add more admins from the team, remove one, or hand the role to
 * someone else, with at least one admin always. Used by the RP Admin on Profile › Branches and team, and by GSP
 * (RP Ops, and the RP's BDM in GSP · Recruitment) on the RP's record, whoever signed up. Anyone no longer an admin
 * takes the role picked here. The change is logged by whoever calls it.
 */
export function AdminsDialog({
  open,
  team,
  meId,
  onClose,
  onSave,
}: {
  open: boolean;
  team: Person[];
  /** The person signed in, marked "(you)". */
  meId?: string;
  onClose: () => void;
  onSave: (ids: string[], stepDown: TeamRole) => void;
}) {
  const now = adminsOf(team).map((m) => m.id);
  const [ids, setIds] = useState<string[]>(now);
  const [stepDown, setStepDown] = useState<TeamRole>(NON_ADMIN_ROLES[0]);
  const [tried, setTried] = useState(false);
  const [seen, setSeen] = useState(open);
  if (open !== seen) {
    setSeen(open);
    if (open) (setIds(now), setStepDown(NON_ADMIN_ROLES[0]), setTried(false));
  }
  const err = ids.length ? null : `Keep at least one ${ADMIN_ROLE}.`;
  const losing = now.filter((id) => !ids.includes(id));
  const changed = losing.length > 0 || ids.some((id) => !now.includes(id));
  const save = () => {
    setTried(true);
    if (err) return;
    if (!changed) return onClose();
    onSave(ids, stepDown);
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="tsheet admins"
      title="Change admins"
      sub={`${ADMIN_ROLE}s manage the team and Profile, and see commissions. At least one, always.`}
      footer={
        <div className="asf asf--end">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={save}>Save</Button>
          </div>
        </div>
      }
    >
      <fieldset className="admins__list" aria-describedby={tried && err ? 'admins-err' : undefined}>
        <legend className="field__label">{ADMIN_ROLE}s</legend>
        {team.map((m) => (
          <Checkbox key={m.id} id={`adm-${m.id}`} checked={ids.includes(m.id)} onChange={(v) => setIds((l) => (v ? [...l, m.id] : l.filter((x) => x !== m.id)))} hint={[m.email, now.includes(m.id) ? `${ADMIN_ROLE} now` : m.role, m.invited ? 'Invited' : ''].filter(Boolean).join(' · ')}>
            {m.name}
            {m.id === meId ? ' (you)' : ''}
          </Checkbox>
        ))}
        {tried && err && (
          <p id="admins-err" className="field__msg field__msg--error" role="alert">
            {err}
          </p>
        )}
      </fieldset>
      {losing.length > 0 && (
        <Field id="adm-step" label={`New role for ${team.filter((m) => losing.includes(m.id)).map((m) => m.name).join(', ')}`} required>
          <SelectInput id="adm-step" value={stepDown} onChange={(e) => setStepDown(e.target.value as TeamRole)}>
            {NON_ADMIN_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </SelectInput>
        </Field>
      )}
    </Sheet>
  );
}
