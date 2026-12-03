import { useRef, useState } from 'react';
import { Icon } from './Icon';
import { PreviewSheet } from './DocView';
import './docview.css';
import './filepick.css';

/** PDF, Word or an image. */
export const DOC_FILE_TYPES = '.pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.heic,image/*';

/**
 * A file chosen in a form (Nesil, 23 Nov; R346): before one is chosen, a dashed "Choose a file"; after, a row with its name
 * and Preview, Replace and Delete (Delete doesn't ask: nothing is saved until the form is). Used by
 * GSP · Admin's document rules (the template, R346).
 */
export function FilePick({ id, file, onChange, invalid, accept = DOC_FILE_TYPES, previewName = 'Document', placeholder = 'Choose a file', testId }: { id: string; file: string; onChange: (name: string) => void; invalid?: boolean; accept?: string; previewName?: string; placeholder?: string; testId?: string }) {
  const pick = useRef<HTMLInputElement>(null);
  const [peek, setPeek] = useState(false);
  return (
    <>
      {file ? (
        <div id={id} className="fpicked" role="group" aria-label={`Chosen file: ${file}`}>
          <Icon name="file" size={18} />
          <span className="fpick__t" title={file}>
            {file}
          </span>
          <span className="dview">
            <button type="button" className="dview__btn" aria-label={`Preview ${file}`} title="Preview" onClick={() => setPeek(true)}>
              <Icon name="eye" size={16} />
            </button>
            <button type="button" className="dview__btn" aria-label={`Replace ${file}`} title="Replace" onClick={() => pick.current?.click()}>
              <Icon name="refresh" size={16} />
            </button>
            <button type="button" className="dview__btn fpick__del" aria-label={`Delete ${file}`} title="Delete" onClick={() => onChange('')}>
              <Icon name="trash" size={16} />
            </button>
          </span>
        </div>
      ) : (
        <button id={id} type="button" className={`fpick ${invalid ? 'is-invalid' : ''}`} onClick={() => pick.current?.click()}>
          <Icon name="upload" size={18} />
          <span className="fpick__t">{placeholder}</span>
        </button>
      )}
      <input
        ref={pick}
        type="file"
        accept={accept}
        className="vh"
        tabIndex={-1}
        aria-hidden="true"
        data-testid={testId}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onChange(f.name);
        }}
      />
      <PreviewSheet d={{ name: previewName, file }} open={peek && !!file} onClose={() => setPeek(false)} />
    </>
  );
}
