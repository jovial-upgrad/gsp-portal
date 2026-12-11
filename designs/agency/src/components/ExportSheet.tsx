import { useEffect, useId, useMemo, useState } from 'react';
import { Sheet } from './Sheet';
import { Button } from './Button';
import { Icon } from './Icon';
import './export-sheet.css';

/** A column an export can carry: its name, the group it sits in on the sheet, and how a row's value is read. */
export type ExportCol<T> = { key: string; label: string; group: string; get: (row: T) => string };

/**
 * Download CSV with a column picker (Jovial with Finance, 2 Dec): the columns, grouped, to tick, and a live preview of
 * the first rows as the file will have them. The screen's table stays clean; the export carries what an analysis
 * needs. The choice is remembered in this browser (`remember`).
 */
export function ExportSheet<T>({
  open,
  onClose,
  title,
  noun,
  rows,
  columns,
  groups,
  initial,
  remember,
  fileName,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** What a row is, singular and plural: ["application", "applications"]. */
  noun: [string, string];
  rows: T[];
  columns: ExportCol<T>[];
  /** The groups in the order they show. */
  groups: string[];
  /** The columns ticked the first time (the screen's own). */
  initial: string[];
  /** Where this browser keeps the last choice. */
  remember: string;
  fileName: string;
  /** Said once the file is made, or why it couldn't be. */
  onDone: (text: string) => void;
}) {
  const uid = useId();
  const known = (keys: string[]) => keys.filter((k) => columns.some((c) => c.key === k));
  const [picked, setPicked] = useState<string[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(remember) ?? 'null');
      if (Array.isArray(v) && known(v).length) return known(v);
    } catch {
      /* nothing remembered */
    }
    return known(initial);
  });
  const [q, setQ] = useState('');
  useEffect(() => {
    if (open) setQ('');
  }, [open]);
  const keep = (v: string[]) => {
    setPicked(v);
    try {
      localStorage.setItem(remember, JSON.stringify(v));
    } catch {
      /* the choice just isn't remembered */
    }
  };
  // the file's columns keep the sheet's order, so the preview and the file read the same
  const chosen = columns.filter((c) => picked.includes(c.key));
  const t = q.trim().toLowerCase();
  const visible = (c: ExportCol<T>) => !t || c.label.toLowerCase().includes(t);
  const toggle = (k: string, on: boolean) => keep(on ? [...picked, k] : picked.filter((x) => x !== k));
  const setGroup = (g: string, on: boolean) => {
    const ks = columns.filter((c) => c.group === g && visible(c)).map((c) => c.key);
    keep(on ? [...new Set([...picked, ...ks])] : picked.filter((x) => !ks.includes(x)));
  };
  const preview = useMemo(() => rows.slice(0, 5).map((r) => chosen.map((c) => c.get(r))), [rows, chosen]); // eslint-disable-line react-hooks/exhaustive-deps

  const download = () => {
    const cell = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = rows.map((r) => chosen.map((c) => cell(c.get(r))).join(','));
    // a byte-order mark so Excel reads it as UTF-8; Windows line ends
    const csv = '﻿' + [chosen.map((c) => cell(c.label)).join(','), ...lines].join('\r\n');
    try {
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      onDone(`Downloaded ${fileName}: ${rows.length} ${rows.length === 1 ? noun[0] : noun[1]}, ${chosen.length} ${chosen.length === 1 ? 'column' : 'columns'}.`);
      onClose();
    } catch {
      onDone('Downloads aren’t allowed here. Open the portal in your browser to download.');
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      modal
      expandable
      className="xsheet"
      title={title}
      sub={`${rows.length} ${rows.length === 1 ? noun[0] : noun[1]}, as the list is filtered now. Pick the columns the file should have.`}
      footer={
        <div className="xsheet__foot">
          <p className="xsheet__sum" aria-live="polite">
            <strong className="num">{chosen.length}</strong> of {columns.length} columns
          </p>
          <div className="xsheet__acts">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button iconLeft={<Icon name="download" size={16} />} onClick={download} disabled={!chosen.length || !rows.length}>
              Download CSV
            </Button>
          </div>
        </div>
      }
    >
      <div className="xsheet__body">
        <section className="xsheet__pick" aria-labelledby={`${uid}-cols`}>
          <div className="xsheet__pick-head">
            <h3 id={`${uid}-cols`} className="xsheet__h">
              Columns
            </h3>
            <div className="xsheet__all">
              <button type="button" className="btn btn--link" onClick={() => keep(columns.map((c) => c.key))} disabled={picked.length === columns.length}>
                Select all
              </button>
              <button type="button" className="btn btn--link" onClick={() => keep([])} disabled={!picked.length}>
                Clear
              </button>
            </div>
          </div>
          <label className="xsheet__find">
            <Icon name="search" size={16} />
            <span className="vh">Find a column</span>
            <input type="search" value={q} placeholder="Find a column" onChange={(e) => setQ(e.target.value)} />
          </label>
          <div className="xsheet__groups">
            {groups.map((g) => {
              const cols = columns.filter((c) => c.group === g && visible(c));
              if (!cols.length) return null;
              const on = cols.filter((c) => picked.includes(c.key)).length;
              const gid = `${uid}-${g.replace(/\W+/g, '')}`;
              return (
                <fieldset key={g} className="xsheet__group">
                  <legend className="xsheet__legend">
                    <span>{g}</span>
                    <span className="xsheet__count num">
                      {on}/{cols.length}
                    </span>
                    <button type="button" className="btn btn--link xsheet__gall" onClick={() => setGroup(g, on < cols.length)}>
                      {on < cols.length ? 'Select all' : 'Clear'}
                      <span className="vh"> in {g}</span>
                    </button>
                  </legend>
                  <ul className="xsheet__list">
                    {cols.map((c) => (
                      <li key={c.key}>
                        <label className={`xsheet__opt ${picked.includes(c.key) ? 'is-on' : ''}`} htmlFor={`${gid}-${c.key}`}>
                          <input id={`${gid}-${c.key}`} type="checkbox" checked={picked.includes(c.key)} onChange={(e) => toggle(c.key, e.target.checked)} />
                          <span className="xsheet__box" aria-hidden="true">
                            <Icon name="check" size={12} strokeWidth={2.6} />
                          </span>
                          <span>{c.label}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </fieldset>
              );
            })}
            {!columns.some(visible) && <p className="xsheet__none">No column is called “{q}”.</p>}
          </div>
        </section>
        <section className="xsheet__prev" aria-labelledby={`${uid}-prev`}>
          <div className="xsheet__pick-head">
            <h3 id={`${uid}-prev`} className="xsheet__h">
              Preview
            </h3>
            <p className="xsheet__note">
              {rows.length > 5 ? `The first 5 of ${rows.length} rows` : `${rows.length} ${rows.length === 1 ? 'row' : 'rows'}`}
            </p>
          </div>
          {chosen.length ? (
            <div className="xsheet__scroll" tabIndex={0} role="region" aria-label="Preview of the file">
              <table className="xsheet__table">
                <thead>
                  <tr>
                    {chosen.map((c) => (
                      <th key={c.key} scope="col">
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.map((r, i) => (
                    <tr key={i}>
                      {r.map((v, j) => (
                        <td key={chosen[j].key}>{v || <span className="xsheet__blank">—</span>}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="xsheet__empty">
              <Icon name="sliders" size={24} />
              <p>Select at least one column to see the file.</p>
            </div>
          )}
          <p className="xsheet__file">
            <Icon name="file" size={16} />
            <span>
              <strong>{fileName}</strong> · {rows.length} {rows.length === 1 ? 'row' : 'rows'} · {chosen.length} {chosen.length === 1 ? 'column' : 'columns'} · opens in Excel
            </span>
          </p>
        </section>
      </div>
    </Sheet>
  );
}
