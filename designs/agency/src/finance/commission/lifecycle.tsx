/**
 * A line's life, the parts Finance changes by hand (Jovial, 2 Dec): which version of a university's terms an application
 * is worked out on (A11). The other rules (primary only, Not payable when an application ends, dates following the
 * course start, invoicing before the earned date, editing before the export) live in the engine and the store.
 */
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { Field, SelectInput, TextInput } from '../../components/forms';
import type { useAsk } from '../../institution/records/parts';
import type { Tx } from './engine';
import { ratesText, type TermsBody } from './model';
import { termsVersions, versionLabel } from './words';
import { commState, pickTermsVersion, uniCurrency, uniName } from './store';

type AskFn = ReturnType<typeof useAsk>['ask'];
export type TermsVersion = { key: string; until: string | null; label: string; terms: TermsBody };

/**
 * A university's terms versions, the version in force first (one version model with Setup's Versions: words.ts),
 * each keyed by the day it stopped (`current` for the one in force), which is what an application's pick stores.
 */
export function versionsOf(uni: string): TermsVersion[] {
  const tr = commState().terms.find((t) => t.uni === uni);
  if (!tr) return [];
  const vs = termsVersions(tr);
  return [...vs].reverse().map((v) => ({ key: v.until ?? 'current', until: v.until, label: versionLabel(v, vs.length), terms: v.until ? (tr.earlier.find((x) => x.until === v.until) as TermsBody) : (tr as TermsBody) }));
}

/** The version a line was worked out on, as its working names it (the engine's Terms step names it by number). */
const usedKeyOf = (t: Tx, versions: TermsVersion[]) => {
  const said = t.trace?.find((x) => x.h === 'Terms')?.t ?? '';
  return versions.find((v) => said.includes(`${v.label.split(',')[0]},`))?.key ?? '';
};

/** A11: put the application on another version of its university's terms, with why. */
export function VersionSheet({ t, ask, by, onClose, onDone }: { t: Tx; ask: AskFn; by: string; onClose: () => void; onDone: (msg: string) => void }) {
  const versions = versionsOf(t.uni);
  const picked = [...(commState().termsPicks ?? [])].reverse().find((p) => p.app === t.app && p.uni === t.uni);
  const [key, setKey] = useState(picked ? picked.until ?? 'current' : '');
  const [why, setWhy] = useState('');
  const [tried, setTried] = useState(false);
  const v = versions.find((x) => x.key === key);
  const used = versions.find((x) => x.key === usedKeyOf(t, versions));
  const cur = uniCurrency(t.uni);
  const err = { key: !v ? 'Choose the version.' : v.key === used?.key ? 'It already uses this version.' : null, why: why.trim() ? null : 'Say why this application uses it.' };
  const go = () => {
    setTried(true);
    if (err.key || err.why) return;
    ask(
      `Work out ${t.app} on ${v!.label.split(',')[0].toLowerCase()}?`,
      'Use this version',
      <p>Every line of {t.app} not yet invoiced, requested or paid is worked out again on these terms. Lines already acted on stay as they are. Logged with who, when and why.</p>,
      () => {
        pickTermsVersion(t.app, t.uni, v!.until, why.trim(), by);
        onDone(`${t.app} now uses ${uniName(t.uni)}’s terms, ${v!.label.charAt(0).toLowerCase()}${v!.label.slice(1)}.`);
      },
    );
  };
  return (
    <Sheet
      open
      onClose={onClose}
      center
      className="iform"
      title="Use another terms version"
      sub={`${t.app} · ${t.student} · ${uniName(t.uni)}`}
      footer={
        <div className="asf">
          <div className="asf__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={go}>Use this version</Button>
          </div>
        </div>
      }
    >
      <p className="cline">
        An application uses the terms in force when the student starts. Choose another version when the contract says otherwise, for example a deferred student
        applied before the new contract.
      </p>
      {used && (
        <p className="cline">
          Worked out now on: <strong>{used.label}</strong>
        </p>
      )}
      <div className="iform__grid">
        <Field id="cver-pick" label="Terms version" required error={tried ? err.key : null} className="iform__wide" hint={v ? `Rates: ${ratesText(v.terms, cur)}` : undefined}>
          <SelectInput id="cver-pick" value={key} placeholder="Choose a version" invalid={tried && !!err.key} onChange={(e) => setKey(e.target.value)}>
            {versions.map((x) => (
              <option key={x.key} value={x.key}>
                {x.key === used?.key ? `${x.label} (in use now)` : x.label}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field id="cver-why" label="Why" required error={tried ? err.why : null} className="iform__wide">
          <TextInput id="cver-why" value={why} invalid={tried && !!err.why} onChange={(e) => setWhy(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}
