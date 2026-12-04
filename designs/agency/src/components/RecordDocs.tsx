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
import { docKind, hasSubs, isMigrated, newestFirst, OLD_PLATFORM, subsOf, type DocCategory, type RecordDoc } from '../data/recordDocs';
import './recorddocs.css';

const ACCEPT = '.pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
const KINDS = 'PDF, Word, JPG or PNG';
const OK_FILE = (f: File) => /\.(pdf|docx?|jpe?g|png)$/i.test(f.name);

/**
 * A record's Documents tab (Jovial, 3 Dec): one table of the record's documents (File Name, Category, Sub Category
 * when the list has them, Added By, Added On), newest first, filtered by category, 20 a page. Each file opens in the
 * shared preview (zoom, rotate, Download) and downloads from its row; where the role may change them (`canEdit`, and
 * never in a view-only page), Upload, Replace and Delete (asked first). The categories come from `cats`
 * (src/data/recordDocs.ts); what changes goes back through `onAdd`, `onReplace` and `onDelete`, which log it.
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
  onDelete,
}: {
  id: string;
  title?: string;
  note?: string;
  docs: RecordDoc[];
  cats: DocCategory[];
  canEdit: boolean;
  onAdd: (v: { file: FileMeta; category: string; sub?: string }) => void;
  onReplace: (d: RecordDoc, file: FileMeta) => void;
  onDelete: (d: RecordDoc) => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [pop, setPop] = useState<{ kind: 'upload' } | { kind: 'replace'; d: RecordDoc } | { kind: 'preview'; d: RecordDoc } | null>(null);
  const { ask, dialog } = useAsk();
  const subs = hasSubs(cats);
  const rows = useMemo(() => newestFirst(docs).filter((d) => passes(picked, d.category)), [docs, picked]);
  const pg = usePaged(rows, [picked.join('|')]);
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
          <Filter id={`${id}-cat`} label="Category" all="All categories" value={picked} options={cats.map((c) => c.name)} onChange={setPicked} />
        </div>
      )}
      {docs.length === 0 ? (
        <p className="muted ops-empty">No documents yet.</p>
      ) : rows.length === 0 ? (
        <div className="snone">
          <p className="snone__title">No documents in that category</p>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => setPicked([])}>
            Clear filters
          </button>
        </div>
      ) : (
        <div className="stab-wrap">
          <table className="itab recdocs">
            <thead>
              <tr>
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
                  <td className="recdocs__file">
                    <button type="button" className="btn btn--link recdocs__name" onClick={() => setPop({ kind: 'preview', d })}>
                      <Icon name="file" size={16} />
                      <span>{d.file.name}</span>
                    </button>
                    <span className="irow__sub num">{fmtSize(d.file.size)}</span>
                  </td>
                  <td className="recdocs__nw" data-label="Category">{d.category}</td>
                  {subs && <td data-label="Sub Category">{d.sub ?? <span className="muted" aria-label="None" />}</td>}
                  <td className="recdocs__nw" data-label="Added By">{d.by}{isMigrated(d) && <span className="recdocs__mig">{OLD_PLATFORM}</span>}</td>
                  <td className="num recdocs__on" data-label="Added On">{dateText(d.at)}</td>
                  <td className="recdocs__actcell">
                    <span className="irowacts recdocs__acts">
                      <button type="button" className="icon-btn" aria-label={`Preview ${d.file.name}`} title="Preview" onClick={() => setPop({ kind: 'preview', d })}>
                        <Icon name="eye" size={18} />
                      </button>
                      <button type="button" className="icon-btn" aria-label={`Download ${d.file.name}`} title="Download" onClick={() => downloadDoc(ref(d))}>
                        <Icon name="download" size={18} />
                      </button>
                      {edit && (
                        <EditOnly>
                          <button type="button" className="icon-btn" aria-label={`Replace ${d.file.name}`} title="Replace" onClick={() => setPop({ kind: 'replace', d })}>
                            <Icon name="refresh" size={18} />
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
        open={pop?.kind === 'upload' || pop?.kind === 'replace'}
        replacing={pop?.kind === 'replace' ? pop.d : undefined}
        cats={cats}
        id={id}
        onClose={close}
        onSave={(v) => {
          if (pop?.kind === 'replace') onReplace(pop.d, v.file);
          else onAdd(v);
          close();
        }}
      />
    </Section>
  );
}

/**
 * Upload a document (file, Category, and Sub Category once the category has them, both required where they apply), or
 * Replace one: a new file in the same place.
 */
function UploadSheet({ open, replacing, cats, id, onClose, onSave }: { open: boolean; replacing?: RecordDoc; cats: DocCategory[]; id: string; onClose: () => void; onSave: (v: { file: FileMeta; category: string; sub?: string }) => void }) {
  const [file, setFile] = useState<FileMeta | null>(null);
  const [category, setCategory] = useState('');
  const [sub, setSub] = useState('');
  const [fileErr, setFileErr] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [seen, setSeen] = useState(open);
  if (open !== seen) {
    setSeen(open);
    if (open) (setFile(null), setCategory(replacing?.category ?? ''), setSub(replacing?.sub ?? ''), setFileErr(null), setTried(false));
  }
  const subs = subsOf(cats, category);
  const err = { file: !file ? 'Choose the file.' : null, category: !category ? 'Pick the category.' : null, sub: subs.length && !sub ? 'Pick the sub-category.' : null };
  const show = (k: keyof typeof err) => (tried ? err[k] : null);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      center
      className="iform"
      title={replacing ? `Replace ${replacing.file.name}` : 'Upload a document'}
      footer={
        <Foot onClose={onClose}>
          <Button
            onClick={() => {
              setTried(true);
              if (Object.values(err).some(Boolean) || !file) return;
              onSave({ file, category, ...(subs.length ? { sub } : {}) });
            }}
          >
            {replacing ? 'Replace' : 'Upload'}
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
        {replacing ? (
          <p className="recdocs__keep">
            It stays under <strong>{docKind(replacing)}</strong>.
          </p>
        ) : (
          <>
            <Field id={`${id}-category`} label="Category" required error={show('category')}>
              <SelectInput
                id={`${id}-category`}
                value={category}
                placeholder="Pick a category"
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
                <SelectInput id={`${id}-sub`} value={sub} placeholder="Pick a sub-category" invalid={!!show('sub')} onChange={(e) => setSub(e.target.value)}>
                  {subs.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </SelectInput>
              </Field>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
