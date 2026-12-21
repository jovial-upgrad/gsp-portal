import { shortDate } from '../../data/dates';
import { useEffect, useState, type DragEvent } from 'react';
import { Sheet } from '../../components/Sheet';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Icon } from '../../components/Icon';
import { Checkbox, Field, SelectInput, TextInput } from '../../components/forms';
import { OTHER_REASON } from '../../admin/data/config';
import { useCfg } from '../../admin/data/cfg';
import { SelectMenu, type MenuOption } from '../../components/SelectMenu';
import { useShows } from '../../proto/viewOnly';
import { CLOSE_AT, DEFER_KIND, END_HINT, STAGES, STATUS, STATUS_NEEDS, courseOf, letterFor, letterOnFile, stageOf, statusText, statusesAt, type Application, type EndKind, type StatusKey } from '../../data/applications';
import './applications.css';

/**
 * Where the application goes: a status, or closed at a stage, and how. A status can bring what it needs with it
 * (4 Nov): the university's reference (or that there's none), the letter that came (an offer letter, the
 * confirmation letter, the visa grant), and who lodges the visa.
 */
export type StatusPick =
  | { k: StatusKey; ref?: string; noRef?: boolean; letter?: { name: string; file: string }; visaBy?: 'you' | 'gsp' }
  | { end: EndKind; stage: number; reason: string; /** The status that closed it (an interview failed, 2 Dec). */ from?: StatusKey };

export { letterFor };

const REF = /^[A-Za-z0-9][A-Za-z0-9/_-]{2,29}$/;
const MAX_MB = 20;
const TYPES = /\.(pdf|jpe?g|png)$/i;
const sizeText = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/**
 * Changing the status by hand: GSP's team moves every status but the first (Application initiated to Quality check
 * happens when the RP sends the documents). Two fields (Nesil, 28 Oct): the **stage**, then the **status** within it
 * (its statuses, then how it can close: declined, withdrawn, rejected, refused, deferred; 2 Dec). Both drop
 * down from the field and start at where the application is now. No remarks; the change goes into Logs (4 Nov: Activity is Logs).
 * Closing asks first. The ways to close are listed under "Close the application", in grey, without "Closed:" (4 Nov).
 *
 * Some statuses ask for more in the same pop-up (Nesil, 4 Nov): Submitted to university, the university
 * reference ID (or No reference ID); the conditional and unconditional offer letters and Confirmation letter
 * received, the letter (PDF, JPG or PNG, up to 20 MB), which goes into Documents; Visa decision pending, who
 * lodges the visa (and the lodgement proof when GSP lodged it); Visa granted, the visa grant, when GSP lodged it.
 *
 * 2 Dec: an interview's Failed closes the application the way its status says (pre-deposit: Declined), asking why
 * with that reason picked; the reasons are Admin's Closing reasons as last saved.
 *
 * 3 Dec (Jovial): every status is the same for every destination, so Deposit refund pending is offered at Confirmation
 * letter and at Visa everywhere, and the confirmation letter is just "Confirmation letter": the destination's own
 * name for it (the CAS, the CoE…) is the hint under its upload. Withdrawn carries its line from END_HINT.
 */
export function StatusDialog({ open, a, onCancel, onConfirm, onDefer, deferBlocked, onAskIntake }: { /** Jovial, 17 Dec: Deferred with no later intake asks the Institution team for one (a task, T109), in the body under the status. */ onAskIntake?: () => void; open: boolean; a: Application; onCancel: () => void; onConfirm: (to: StatusPick) => void; /** Q10 (Jovial, 2 Dec): Deferred opens Defer, which picks the new intake and starts its copy. */ onDefer?: () => void; /** Jovial, 3 Dec: why Deferred can't be picked yet (no later intake). */ deferBlocked?: string | null; /** Finance, 1 Dec: open Key details' fees when they're what's missing. */ onFees?: () => void }) {
  const c = courseOf(a);
  const [stage, setStage] = useState<number>(stageOf(a));
  const [k, setK] = useState<string>(a.status);
  const [tried, setTried] = useState(false);
  const [closing, setClosing] = useState<{ end: EndKind; stage: number; from?: StatusKey } | null>(null);
  // Jovial, 18 Nov: every way of closing asks why, from Admin's Closing reasons (and Other, with words)
  const [cfg] = useCfg();
  const reasonsFor = (k: EndKind) => [...(cfg.closeReasons.find((x) => x.kind === k)?.reasons ?? []), OTHER_REASON];
  const [why, setWhy] = useState('');
  const [whyOther, setWhyOther] = useState('');
  const [whyTried, setWhyTried] = useState(false);
  useEffect(() => {
    // an interview failed: its own reason, when Admin lists it, is picked already
    const own = closing?.from ? STATUS[closing.from].text.toLowerCase() : '';
    setWhy(own ? reasonsFor(closing!.end).find((r) => r.toLowerCase() === own) ?? '' : '');
    setWhyOther('');
    setWhyTried(false);
  }, [closing]); // eslint-disable-line react-hooks/exhaustive-deps
  const reason = why === OTHER_REASON ? whyOther.trim() : why;
  const [ref, setRef] = useState('');
  const [noRef, setNoRef] = useState(false);
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [bad, setBad] = useState('');
  const [visaBy, setVisaBy] = useState<'you' | 'gsp' | ''>('');
  useEffect(() => {
    if (!open) return;
    setStage(stageOf(a));
    setK(a.status);
    setTried(false);
    setClosing(null);
    setRef(a.uniRef ?? '');
    setNoRef(false);
    setFile(null);
    setBad('');
    setVisaBy(a.visaBy ?? '');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  // Jovial, 18 Nov: stages go one way; only GSP · Global Ops can move an application back to an earlier stage
  const back = useShows('app.stage-back');
  const stages: MenuOption[] = STAGES.map((st, i) => ({ value: String(i), label: `${i + 1}. ${st}`, note: i === stageOf(a) ? 'Now' : i < stageOf(a) && !back ? 'Only Global Ops can move back' : undefined, disabled: i < stageOf(a) && !back }));
  const statuses: MenuOption[] = [
    ...statusesAt(stage, c?.uni.country).map((x) => ({ value: x, label: STATUS[x].text, note: x === a.status ? 'Now' : STATUS[x].closes ? `Closes as ${STATUS[x].closes!.toLowerCase()}` : undefined })),
    ...CLOSE_AT[stage].map((kind) => ({ value: `end:${stage}:${kind}`, label: kind, group: 'Close the application', tone: 'end' as const, note: kind === DEFER_KIND && onDefer ? deferBlocked || 'Picks the new intake' : END_HINT[kind] })),
    // Jovial, 17 Dec: Deferred can always be picked; with no later intake the body explains it and asks the Institution team for one
  ];
  const deferPicked = k.startsWith('end:') && k.split(':')[2] === DEFER_KIND && !!onDefer;
  const deferStuck = deferPicked && !!deferBlocked;
  const picked = k && !k.startsWith('end:') && k in STATUS ? (k as StatusKey) : undefined;
  // Jovial with engineering, 21 Dec (R842): a status that skips past the one that collects the university reference
  // (e.g. straight to Confirmation letter received) asks for it here, when the application has none yet
  const refAt = (Object.keys(STATUS_NEEDS) as StatusKey[]).find((x) => STATUS_NEEDS[x]?.reference);
  const skipsRef = !!picked && !!refAt && !a.uniRef && !a.noRef && STATUS[picked].stage > STATUS[refAt].stage && stageOf(a) <= STATUS[refAt].stage && a.status !== refAt;
  const need = picked ? (skipsRef ? { ...STATUS_NEEDS[picked], reference: true } : STATUS_NEEDS[picked]) : undefined;
  // the lodger just picked here counts (Visa decision pending asks who lodges, then the proof when it's GSP)
  const letter = picked ? letterFor(picked, a, visaBy || undefined) : undefined;
  // a copy already in Documents (from GSP or the university) counts, so it isn't asked for again
  const onFile = letter ? letterOnFile(a, letter.name) : undefined;
  const mustUpload = !!letter && !onFile;
  const okStatus = !!k && k !== a.status;
  // Jovial with engineering, 21 Dec (R840): no fee gate for Admissions. Contract details are Finance's, entered when
  // Finance triggers the commission lines (a task at Confirmation letter received), and no status waits on them
  const enrolErr = '';
  const clean = ref.trim().toUpperCase();
  const refErr = need?.reference && !noRef ? (!clean ? 'Add the university reference ID, or tick No reference ID.' : !REF.test(clean) ? 'Use 3 to 30 letters, numbers or dashes, as the university wrote it.' : '') : '';
  const fileErr = mustUpload && !file ? bad || `Upload the ${letter!.name.replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase())}.` : bad;
  const visaErr = need?.lodger && !visaBy ? 'Select who lodges the visa.' : '';
  const go = () => {
    setTried(true);
    if (!okStatus || enrolErr) return;
    const [, at, kind] = k.split(':');
    if (k.startsWith('end:') && kind === DEFER_KIND && onDefer) return deferBlocked ? undefined : onDefer();
    if (k.startsWith('end:')) return setClosing({ end: kind as EndKind, stage: Number(at) });
    const ends = picked && STATUS[picked].closes;
    if (ends) return setClosing({ end: ends, stage, from: picked });
    if (refErr || fileErr || visaErr) return;
    const to = k as StatusKey;
    onConfirm({
      k: to,
      ...(need?.reference ? (noRef ? { noRef: true } : { ref: clean }) : {}),
      ...(letter && file ? { letter: { name: letter.name, file: file.name } } : {}),
      ...(need?.lodger && visaBy ? { visaBy } : {}),
    });
  };
  const pickFile = (f: File | null) => {
    if (!f) return;
    if (!TYPES.test(f.name)) return setBad(`${f.name} can’t be used. Upload a PDF, JPG or PNG.`);
    if (f.size > MAX_MB * 1048576) return setBad(`${f.name} is ${sizeText(f.size)}. Upload one up to ${MAX_MB} MB.`);
    setBad('');
    setFile({ name: f.name, size: f.size });
  };
  return (
    <>
      <Sheet
        open={open}
        onClose={onCancel}
        center
        className="gstat"
        title="Change status"
        sub={`Now: ${statusText(a)}, at ${STAGES[stageOf(a)]}.`}
        footer={
          <div className="asf">
            {/* Jovial, 17 Dec: the footer holds only Cancel and Change status (no Deferred line, no Logs note) */}
            <div className="asf__acts">
              <Button variant="secondary" onClick={onCancel}>
                Cancel
              </Button>
              {/* UI review A12 (8 Dec): nothing to save until another status is picked */}
              <Button onClick={go} disabled={!k || k === a.status || deferStuck}>Change status</Button>
            </div>
          </div>
        }
      >
        <div className="gstat__form">
          <Field id="gstat-stage" label="Stage">
            <SelectMenu
              id="gstat-stage"
              label="Stages"
              value={String(stage)}
              options={stages}
              onChange={(v) => {
                const to = Number(v);
                setStage(to);
                // back on the stage it's at, the status is the one it has; on another, pick one
                setK(to === stageOf(a) ? a.status : '');
                setTried(false);
              }}
            />
          </Field>
          <Field id="gstat-status" label="Status" error={enrolErr || (tried && !okStatus ? (k === a.status ? 'That’s the status it’s at now. Pick another.' : 'Select a status.') : null)}>
            <SelectMenu
              id="gstat-status"
              label={`Statuses at ${STAGES[stage]}`}
              value={k}
              options={statuses}
              placeholder="Select a status"
              invalid={!!enrolErr || (tried && !okStatus)}
              describedBy={enrolErr || (tried && !okStatus) ? 'gstat-status-error' : undefined}
              onChange={(v) => {
                setK(v);
                setTried(false);
              }}
            />
          </Field>

          {/* Jovial, 17 Dec: Deferred with no later intake: why, and the ask to the Institution team (T109), under the status */}
          {deferStuck && (
            <div className="gstat__more gstat-defer">
              <p className="field__hint">{deferBlocked}</p>
              {a.deferAsked ? (
                <p className="field__hint">The Institution team was asked on {shortDate(new Date(a.deferAsked.at))}.</p>
              ) : onAskIntake ? (
                <button type="button" className="btn btn--link gstat-ask" onClick={onAskIntake}>
                  Ask the Institution team to add one
                </button>
              ) : null}
            </div>
          )}

          {need?.reference && okStatus && (
            <div className="gstat__more">
              <Field id="gstat-ref" label="University reference ID" required={!noRef} error={tried && refErr ? refErr : null}>
                <TextInput
                  id="gstat-ref"
                  className="gsub__mono"
                  value={noRef ? '' : ref}
                  disabled={noRef}
                  placeholder={noRef ? 'No reference ID' : `Like ${c.uni.id.slice(0, 3).toUpperCase()}-2611407`}
                  invalid={tried && !!refErr}
                  aria-describedby={tried && refErr ? 'gstat-ref-error' : undefined}
                  onChange={(e) => setRef(e.target.value)}
                />
              </Field>
              <Checkbox id="gstat-noref" checked={noRef} onChange={setNoRef}>
                No reference ID
              </Checkbox>
            </div>
          )}

          {need?.lodger && okStatus && (
            <div className={`field gstat__more ${tried && visaErr ? 'field--error' : ''}`}>
              <p className="field__label" id="gstat-lodger-l">
                Who lodges the visa?
                <span className="field__req" aria-hidden="true">
                  *
                </span>
                <span className="vh"> (required)</span>
              </p>
              <div className="radios" role="radiogroup" aria-labelledby="gstat-lodger-l">
                {(
                  [
                    ['you', 'The RP'],
                    ['gsp', 'GSP'],
                  ] as const
                ).map(([v, l]) => (
                  <label key={v} className="radio">
                    <input type="radio" name="gstat-lodger" value={v} checked={visaBy === v} onChange={() => setVisaBy(v)} />
                    <span>{l}</span>
                  </label>
                ))}
              </div>
              {tried && visaErr && (
                <p className="field__msg field__msg--error" role="alert">
                  <Icon name="alert" size={16} />
                  <span>{visaErr}</span>
                </p>
              )}
            </div>
          )}

          {letter && okStatus && (
            <div className="gstat__more">
              {onFile && !file ? (
                <p className="small">
                  {letter.name} is already in Documents ({onFile.file}). Upload a newer copy only if it changed.
                </p>
              ) : null}
              <LetterField id="gstat-letter" label={letter.name} hint={letter.hint} required={mustUpload} file={file} error={tried || bad ? fileErr : ''} onFile={pickFile} onRemove={() => setFile(null)} />
            </div>
          )}
        </div>
      </Sheet>
      <ConfirmDialog
        open={!!closing}
        title={`Close ${a.id}?`}
        confirm="Close application"
        onCancel={() => setClosing(null)}
        onConfirm={() => {
          setWhyTried(true);
          if (!closing || !reason) return;
          onConfirm({ ...closing, reason });
          setClosing(null);
        }}
      >
        {closing && (
          <p>
            {closing.from ? `${STATUS[closing.from].text}, so it ` : 'It '}closes as <strong>{closing.end.toLowerCase()}</strong>, at {STAGES[closing.stage]}. GSP and the RP both see it closed, and what’s still asked for goes.
          </p>
        )}
        {closing && (
          <div className="iform__grid">
            <Field id="close-why" label="Why" required error={whyTried && !why ? 'Choose why it closed.' : null} className="iform__wide">
              <SelectInput id="close-why" value={why} placeholder="Choose the reason" invalid={whyTried && !why} onChange={(e) => setWhy(e.target.value)}>
                {reasonsFor(closing.end).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </SelectInput>
            </Field>
            {why === OTHER_REASON && (
              <Field id="close-why-other" label="In a few words" required error={whyTried && !whyOther.trim() ? 'Say why it closed.' : null} className="iform__wide">
                <TextInput id="close-why-other" value={whyOther} invalid={whyTried && !whyOther.trim()} onChange={(e) => setWhyOther(e.target.value)} />
              </Field>
            )}
          </div>
        )}
      </ConfirmDialog>
    </>
  );
}

/** A letter to upload with the status: a drop zone until a file is in, then the file with Replace and Remove. */
function LetterField({ id, label, hint, required = true, file, error, onFile, onRemove }: { id: string; label: string; /** Helper text: what the destination calls it (3 Dec). */ hint?: string; required?: boolean; file: { name: string; size: number } | null; error?: string; onFile: (f: File | null) => void; onRemove: () => void }) {
  const [over, setOver] = useState(false);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    onFile(e.dataTransfer.files?.[0] ?? null);
  };
  const picker = (
    <input
      id={id}
      className="vh"
      type="file"
      accept=".pdf,.jpg,.jpeg,.png"
      aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
      onChange={(e) => {
        onFile(e.target.files?.[0] ?? null);
        e.target.value = '';
      }}
    />
  );
  return (
    <div className={`field ${error ? 'field--error' : ''}`}>
      <label className="field__label" htmlFor={id}>
        {label}
        {required && (
          <>
            <span className="field__req" aria-hidden="true">
              *
            </span>
            <span className="vh"> (required)</span>
          </>
        )}
      </label>
      {file ? (
        <div className="mfile gstat__file">
          <span className="mfile__ic" aria-hidden="true">
            <Icon name="file" size={18} />
          </span>
          <div className="mfile__t">
            <p className="mfile__name">
              <span className="mfile__file">{file.name}</span>
              <span className="mfile__size">{sizeText(file.size)}</span>
            </p>
          </div>
          <span className="mfile__acts">
            <label className="btn btn--secondary btn--sm" htmlFor={id}>
              Replace
            </label>
            <button type="button" className="mfile__x" aria-label={`Remove ${file.name}`} onClick={onRemove}>
              <Icon name="close" size={16} />
            </button>
            {picker}
          </span>
        </div>
      ) : (
        <label
          className={`mdrop ${over ? 'is-over' : ''} ${error ? 'is-bad' : ''}`}
          htmlFor={id}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={drop}
        >
          <span className="mdrop__ic" aria-hidden="true">
            <Icon name="upload" size={20} />
          </span>
          <span className="mdrop__t">
            <span className="mdrop__main">
              Drop the file here, or <span className="mdrop__link">browse</span>
            </span>
            <span className="mdrop__sub">PDF, JPG or PNG · up to {MAX_MB} MB</span>
          </span>
          {picker}
        </label>
      )}
      {hint && !error && (
        <p className="field__msg" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="field__msg field__msg--error" id={`${id}-error`} role="alert">
          <Icon name="alert" size={16} />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
