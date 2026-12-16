import { useMemo, useState } from 'react';
import { EditOnly } from '../proto/viewOnly';
import { Sheet } from './Sheet';
import { Button } from './Button';
import { Icon } from './Icon';
import { Field, SelectInput } from './forms';
import { PreviewSheet, downloadDoc } from './DocView';
import { Filter, Pager, Section, passes, useAsk, usePaged } from '../institution/records/parts';
import { dateText } from '../institution/data/records';
import { FileDrop, Foot } from '../rpops/records/parts';
import { fmtSize } from '../screens/signup/docs';
import type { FileMeta } from '../rpops/records/data';
import { docKind, docPlace, hasSubs, newestFirst, subsOf, type DocCategory, type RecordDoc } from '../data/recordDocs';
import './recorddocs.css';

const ACCEPT = '.pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
const KINDS = 'PDF, Word, JPG or PNG';
const OK_FILE = (f: File) => /\.(pdf|docx?|jpe?g|png)$/i.test(f.name);

/**
 * A record's Documents tab (Jovial, 3 Dec): one table of the record's documents (File Name, Category, Sub Category
 * when the list has them, Added By, Added On), newest first, filtered by category, 20 a page. Each file opens in the
 * shared preview (zoom, rotate, Download) and downloads from its row; where the role may change them (`canEdit`, and
 * never in a view-only page), Upload, Replace and Delete (asked first). The categories come from `cats`
 * (src/data/recordDocs.ts); what changes goes back through `onAdd`, `onReplace`, `onMove` and `onDelete`, which log it.
 * Jovial, 4 Dec: **Edit details** moves a document to another category (and sub-category) without a new upload.
 * Jovial, 16 Dec: Edit and Replace are one pop-up: change the category (and sub-category), and replace the file if wanted.
 */
export function RecordDocs({
  id,
  title = 'Documents',
  note,
  docs,
  cats,
  canEdit,
  onAdd,
  onReplace,
  onMove,
  onDelete,
  owners,
}: {
  id: string;
  title?: string;
  note?: string;
  docs: RecordDoc[];
  cats: DocCategory[];
  canEdit: boolean;
  onAdd: (v: { file: FileMeta; category: string; sub?: string }) => void;
  onReplace: (d: RecordDoc, file: FileMeta) => void;
  /** Edit details: the document filed under another category (and sub-category). */
  onMove: (d: RecordDoc, to: { category: string; sub?: string }) => void;
  onDelete: (d: RecordDoc) => void;
  /**
   * Jovial, 14 Dec (Master Partner portal): documents of several records in one list: whose each is (a Belongs to
   * column and filter), and which can be changed (only the record's own; the others are to look at).
   */
  owners?: { of: (d: RecordDoc) => string; canChange: (d: RecordDoc) => boolean };
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [whose, setWhose] = useState<string[]>([]);
  const ownerNames = owners ? [...new Set(docs.map(owners.of))] : [];
  const [pop, setPop] = useState<{ kind: 'upload' } | { kind: 'details'; d: RecordDoc } | { kind: 'preview'; d: RecordDoc } | null>(null);
  const { ask, dialog } = useAsk();
  const subs = hasSubs(cats);
  const rows = useMemo(() => newestFirst(docs).filter((d) => passes(picked, d.category) && (!owners || passes(whose, owners.of(d)))), [docs, picked, whose, owners]);
  const pg = usePaged(rows, [picked.join('|'), whose.join('|')]);
  const ref = (d: RecordDoc) => ({ name: docKind(d), file: d.file.name });
  const close = () => setPop(null);
  const edit = canEdit;

  return (
    <Section
      title={title}
      id={id}
      note={note}
      action={
        edit ? (
          <EditOnly>
            <Button variant="secondary" iconLeft={<Icon name="upload" size={18} />} onClick={() => setPop({ kind: 'upload' })}>
              Upload a document
            </Button>
          </EditOnly>
        ) : undefined
      }
    >
      {docs.length > 0 && (
        <div className="recdocs__filters">
          {owners && <Filter id={`${id}-whose`} label="Belongs to" all="Everyone’s" value={whose} options={ownerNames} onChange={setWhose} />}
          <Filter id={`${id}-cat`} label="Category" all="All categories" value={picked} options={cats.map((c) => c.name)} onChange={setPicked} />
        </div>
      )}
      {docs.length === 0 ? (
        <p className="muted ops-empty">No documents yet.</p>
      ) : rows.length === 0 ? (
        <div className="snone">
          <p className="snone__title">No documents in that category</p>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => (setPicked([]), setWhose([]))}>
            Clear filters
          </button>
        </div>
      ) : (
        <div className="stab-wrap">
          <table className="itab recdocs">
            <thead>
              <tr>
                {owners && <th scope="col">Belongs to</th>}
                <th scope="col">File Name</th>
                <th scope="col">Category</th>
                {subs && <th scope="col">Sub Category</th>}
                <th scope="col">Added By</th>
                <th scope="col">Added On</th>
                <th scope="col">
                  <span className="vh">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pg.rows.map((d) => (
                <tr key={d.id}>
                  {owners && (
                    <td className="recdocs__nw" data-label="Belongs to">
                      {owners.of(d)}
                    </td>
                  )}
                  <td className="recdocs__file">
                    <button type="button" className="btn btn--link recdocs__name" onClick={() => setPop({ kind: 'preview', d })}>
                      <Icon name="file" size={16} />
                      <span>{d.file.name}</span>
                    </button>
                    <span className="irow__sub num">{fmtSize(d.file.size)}</span>
                  </td>
                  <td className="recdocs__nw" data-label="Category">{d.category}</td>
                  {subs && <td data-label="Sub Category">{d.sub ?? <span className="muted" aria-label="None" />}</td>}
                  <td className="recdocs__nw" data-label="Added By">{d.by}</td>
                  {/* Jovial, 16 Dec: no "Old platform" tag; Added By names who added it */}
                  <td className="num recdocs__on" data-label="Added On">{dateText(d.at)}</td>
                  <td className="recdocs__actcell">
                    <span className="irowacts recdocs__acts">
                      <button type="button" className="icon-btn" aria-label={`Preview ${d.file.name}`} title="Preview" onClick={() => setPop({ kind: 'preview', d })}>
                        <Icon name="eye" size={18} />
                      </button>
                      <button type="button" className="icon-btn" aria-label={`Download ${d.file.name}`} title="Download" onClick={() => downloadDoc(ref(d))}>
                        <Icon name="download" size={18} />
                      </button>
                      {edit && (!owners || owners.canChange(d)) && (
                        <EditOnly>
                          <button type="button" className="icon-btn" aria-label={`Edit ${d.file.name}`} title="Edit" onClick={() => setPop({ kind: 'details', d })}>
                            <Icon name="edit" size={18} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn recdocs__del"
                            aria-label={`Delete ${d.file.name}`}
                            title="Delete"
                            onClick={() => ask(`Delete ${d.file.name}?`, 'Delete', <p>It leaves the record’s documents ({docKind(d)}). This can’t be undone.</p>, () => onDelete(d))}
                          >
                            <Icon name="trash" size={18} />
                          </button>
                        </EditOnly>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager pg={pg} what="documents" />
      {dialog}
      {pop?.kind === 'preview' && <PreviewSheet d={ref(pop.d)} open onClose={close} />}
      <UploadSheet
        open={pop?.kind === 'upload'}
        cats={cats}
        id={id}
        onClose={close}
        onSave={(v) => {
          onAdd(v);
          close();
        }}
      />
      <DetailsSheet
        open={pop?.kind === 'details'}
        d={pop?.kind === 'details' ? pop.d : undefined}
        cats={cats}
        id={id}
        onClose={close}
        onSave={(to, file) => {
          // the move first, then the file: the new file keeps the place it was just moved to
          if (pop?.kind === 'details') {
            if (to) onMove(pop.d, to);
            if (file) onReplace(pop.d, file);
          }
          close();
        }}
      />
    </Section>
  );
}

/** Upload a document (file, Category, and Sub Category once the category has them, both required where they apply). */
function UploadSheet({ open, cats, id, onClose, onSave }: { open: boolean; cats: DocCategory[]; id: string; onClose: () => void; onSave: (v: { file: FileMeta; category: string; sub?: string }) => void }) {
  const [file, setFile] = useState<FileMeta | null>(null);
  const [category, setCategory] = useState('');
  const [sub, setSub] = useState('');
  const [fileErr, setFileErr] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [seen, setSeen] = useState(open);
  if (open !== seen) {
    setSeen(open);
    if (open) (setFile(null), setCategory(''), setSub(''), setFileErr(null), setTried(false));
  }
  const subs = subsOf(cats, category);
  const err = { file: !file ? 'Choose the file.' : null, category: !category ? 'Select the category.' : null, sub: subs.length && !sub ? 'Select the sub-category.' : null };
  const show = (k: keyof typeof err) => (tried ? err[k] : null);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="iform"
      title="Upload a document"
      footer={
        <Foot onClose={onClose}>
          <Button
            onClick={() => {
              setTried(true);
              if (Object.values(err).some(Boolean) || !file) return;
              onSave({ file, category, ...(subs.length ? { sub } : {}) });
            }}
          >
            Upload
          </Button>
        </Foot>
      }
    >
      <p className="ireq">
        <span className="field__req" aria-hidden="true">
          *
        </span>{' '}
        Required
      </p>
      <div className="ops-form">
        <Field id={`${id}-file`} label="File" required error={fileErr ?? show('file')}>
          <FileDrop id={`${id}-file`} file={file} label="Drop the document here, or choose a file" kinds={KINDS} accept={ACCEPT} test={OK_FILE} invalid={!!fileErr || !!show('file')} error={setFileErr} onFile={setFile} />
        </Field>
        <Field id={`${id}-category`} label="Category" required error={show('category')}>
          <SelectInput
            id={`${id}-category`}
            value={category}
            placeholder="Select a category"
            invalid={!!show('category')}
            onChange={(e) => {
              setCategory(e.target.value);
              setSub('');
            }}
          >
            {cats.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        {subs.length > 0 && (
          <Field id={`${id}-sub`} label="Sub Category" required error={show('sub')}>
            <SelectInput id={`${id}-sub`} value={sub} placeholder="Select a sub-category" invalid={!!show('sub')} onChange={(e) => setSub(e.target.value)}>
              {subs.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </SelectInput>
          </Field>
        )}
      </div>
    </Sheet>
  );
}

/**
 * Edit a document (Jovial, 4 Dec; one pop-up with Replace, Jovial, 16 Dec): its Category, and Sub Category where the
 * category has them, and a new file in its place if wanted. Saving needs one change: the place `to` is sent only when
 * it changed, the file only when one was chosen.
 */
function DetailsSheet({ open, d, cats, id, onClose, onSave }: { open: boolean; d?: RecordDoc; cats: DocCategory[]; id: string; onClose: () => void; onSave: (to: { category: string; sub?: string } | null, file: FileMeta | null) => void }) {
  const [category, setCategory] = useState('');
  const [sub, setSub] = useState('');
  const [file, setFile] = useState<FileMeta | null>(null);
  const [fileErr, setFileErr] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [seen, setSeen] = useState<string | undefined>(undefined);
  const key = open ? d?.id : undefined;
  if (key !== seen) {
    setSeen(key);
    if (key && d) (setCategory(d.category), setSub(d.sub ?? ''), setFile(null), setFileErr(null), setTried(false));
  }
  const subs = subsOf(cats, category);
  const same = !!d && d.category === category && (d.sub ?? '') === (subs.length ? sub : '');
  const err = { category: !category ? 'Select the category.' : null, sub: subs.length && !sub ? 'Select the sub-category.' : null, same: same && !file ? 'Change the category or choose a new file.' : null };
  const show = (k: keyof typeof err) => (tried ? err[k] : null);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="iform"
      title={d ? `Edit ${d.file.name}` : 'Edit document'}
      sub={d ? `Filed under ${docPlace(d)}` : undefined}
      footer={
        <Foot onClose={onClose}>
          <Button
            onClick={() => {
              setTried(true);
              if (Object.values(err).some(Boolean) || fileErr) return;
              onSave(same ? null : { category, ...(subs.length ? { sub } : {}) }, file);
            }}
          >
            Save
          </Button>
        </Foot>
      }
    >
      <div className="ops-form">
        <Field id={`${id}-ed-category`} label="Category" required error={show('category')}>
          <SelectInput
            id={`${id}-ed-category`}
            value={category}
            placeholder="Select a category"
            invalid={!!show('category')}
            onChange={(e) => {
              setCategory(e.target.value);
              setSub('');
            }}
          >
            {cats.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        {subs.length > 0 && (
          <Field id={`${id}-ed-sub`} label="Sub Category" required error={show('sub')}>
            <SelectInput id={`${id}-ed-sub`} value={sub} placeholder="Select a sub-category" invalid={!!show('sub')} onChange={(e) => setSub(e.target.value)}>
              {subs.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </SelectInput>
          </Field>
        )}
        <Field id={`${id}-ed-file`} label="Replace the file" optional hint="Leave empty to keep the current file." error={fileErr}>
          <FileDrop id={`${id}-ed-file`} file={file} label="Drop the new file here, or choose a file" kinds={KINDS} accept={ACCEPT} test={OK_FILE} invalid={!!fileErr} error={setFileErr} onFile={setFile} />
        </Field>
        {show('same') && <p className="field__msg field__msg--error" role="alert">{err.same}</p>}
      </div>
    </Sheet>
  );
}
