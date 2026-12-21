/**
 * Jovial, 21 Dec (R750, replaces R533): a Master Partner has a Commissions email, where its commission emails go (invoice
 * requested, approved, paid…). It starts as the email of the first user created for it; RP Ops changes it on the MP's
 * record, the MP's users on their Profile. One store for both (the RPs' Commissions email store, keyed `mp:{id}`), and
 * every change leaves a line (who, when, from → to) in the record's Logs.
 */
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Field, TextInput } from '../../components/forms';
import { isEmail } from '../../screens/signup/model';
import { setCommEmail, useCommEmail, commEmailOf } from '../../data/rpCommEmail';
import type { MasterPartner } from './masters';

/** The store key of an MP's Commissions email. */
export const mpCommKey = (id: string) => `mp:${id}`;
/** Its first user (by when added): whose email the Commissions email starts as. */
export const mpFirstUser = (m: Pick<MasterPartner, 'users'>) => [...m.users].sort((a, b) => a.added.at.localeCompare(b.added.at))[0];
/** What the record holds as its Commissions email at the start: its own, else the first user's. */
export const mpCommSeed = (m: Pick<MasterPartner, 'users' | 'commEmail'>) => m.commEmail ?? mpFirstUser(m)?.email ?? '';
/** Where an MP's commission emails go now (for the email rules). */
export const mpCommEmail = (m: Pick<MasterPartner, 'id' | 'users' | 'commEmail'>) => commEmailOf(mpCommKey(m.id), mpCommSeed(m)) || mpFirstUser(m)?.email || '';

/** The Commissions email as a fact, with Change (when `canEdit`). */
export function MpCommEmail({ m, by, canEdit, idp }: { m: MasterPartner; by: string; canEdit: boolean; idp: string }) {
  const seed = mpCommSeed(m);
  const first = mpFirstUser(m)?.email ?? '';
  const [email] = useCommEmail(mpCommKey(m.id), seed);
  const [edit, setEdit] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const err = edit != null && !edit.trim() ? 'Enter the email commission emails go to.' : edit != null && !isEmail(edit) ? 'Enter a full email address, like accounts@partner.com.' : null;
  const save = () => {
    setTried(true);
    if (err || edit == null) return;
    setCommEmail(mpCommKey(m.id), edit, by, seed);
    setEdit(null);
  };
  if (edit == null)
    return (
      <span className="mpcomm">
        <span id={`${idp}-value`}>{email || first || '—'}</span>{' '}
        {canEdit && (
          <button type="button" className="btn btn--link" onClick={() => (setEdit(email || first), setTried(false))}>
            Change<span className="vh"> the Commissions email</span>
          </button>
        )}
      </span>
    );
  return (
    <span className="mpcomm pcomm">
      <Field id={`${idp}-email`} label="Commissions email" error={tried ? err : null} hint={`Commission emails go here: invoices to send, approved and paid. It starts as the first user’s email${first ? ` (${first})` : ''}.`}>
        <TextInput id={`${idp}-email`} type="email" value={edit} invalid={tried && !!err} onChange={(e) => setEdit(e.target.value)} />
      </Field>
      <span className="pcomm__acts">
        <Button size="sm" onClick={save}>
          Save
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setEdit(null)}>
          Cancel
        </Button>
      </span>
    </span>
  );
}
