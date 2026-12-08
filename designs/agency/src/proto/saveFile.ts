/**
 * Downloads in the published prototype (Suman, 18 Nov: "Export CSV doesn't work"). A claude.ai artifact can't start a
 * browser download itself; it offers the file through its `downloads` capability, and the viewer confirms. Every page
 * of the prototype downloads the same way (a link with `download` on a file it made), so this one place hands those
 * files to the capability when it's there, and leaves the browser's own download everywhere else (local runs, tests).
 */
type Downloads = { save: (r: { filename: string; data: Blob }) => Promise<unknown> };
type ClaudeHost = { use?: (name: string) => Promise<Downloads | null> };

let ready: Promise<Downloads | null> | null = null;
const host = () => (window as unknown as { claude?: ClaudeHost }).claude;
const downloads = () => (ready ??= host()?.use ? host()!.use!('downloads').catch(() => null) : Promise.resolve(null));

// Finance, 1 Dec ("CSV is not working"): reading a file back with fetch(blob:) is refused by the published page's
// content rules, so the file was never handed over. Keep each file the pages make, and hand over the file itself.
const made = new Map<string, Blob>();
const create = URL.createObjectURL.bind(URL);
URL.createObjectURL = (obj: Blob | MediaSource) => {
  const url = create(obj);
  if (obj instanceof Blob) made.set(url, obj);
  return url;
};

const click = HTMLAnchorElement.prototype.click;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const codeOf = (e: unknown) => String((e as { code?: string })?.code ?? (e as Error)?.message ?? e);
/**
 * Jovial, 8 Dec ("we have been receiving the same csv download issue repeatedly"): the viewer takes one save prompt at a
 * time and refuses the next while one is open ("rate_limited"), and the page used to drop that file without a word, so
 * the first download worked and the ones after it did nothing. Every save now waits for the one before it, a refused
 * save is tried again a few times, and if it still can't be saved the file is shown to copy. Only "declined" (the viewer
 * said no) ends quietly.
 */
let queue: Promise<unknown> = Promise.resolve();
async function saveOne(d: Downloads, name: string, blob: Blob) {
  for (let i = 0; ; i++) {
    try {
      await d.save({ filename: name, data: blob });
      return;
    } catch (e) {
      const code = codeOf(e);
      if (/declin|cancel|denied|abort/i.test(code)) return;
      if (/rate_limited|already open/i.test(code) && i < 5) {
        await pause(1200 * (i + 1));
        continue;
      }
      return showToCopy(name, blob, d, code);
    }
  }
}
HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
  const name = this.getAttribute('download');
  const href = this.href;
  if (name === null || !href.startsWith('blob:') || !host()?.use) return click.call(this);
  const blob0 = made.get(href);
  queue = queue.then(async () => {
    const d = await downloads();
    const blob = blob0 ?? (await fetch(href).then((r) => r.blob()).catch(() => null));
    if (!blob) return click.call(this);
    // no downloads in this view (R490): show the file to copy instead of failing quietly
    if (!d) return showToCopy(name || 'download', blob, null, 'no downloads in this view');
    await saveOne(d, name || 'download', blob);
  }).catch(() => undefined);
};

/**
 * Suman, 7 Dec (R490): when the page can't save a file (no `downloads` here, or the save failed), the file is shown in a
 * small window to copy: its name, one line saying why, the text read only, Copy to clipboard and Close. Esc closes it;
 * focus goes to Copy and comes back where it was. Text files only (CSV, HTML); anything else says it can't be shown.
 */
function showToCopy(name: string, blob: Blob, d: Downloads | null = null, reason = '') {
  const back = document.activeElement as HTMLElement | null;
  const wrap = document.createElement('div');
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  wrap.setAttribute('aria-labelledby', 'gsp-copy-t');
  wrap.className = 'gsp-copy';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:rgb(0 0 0 / 0.4);padding:16px';
  const box = document.createElement('div');
  box.style.cssText = 'width:min(720px,100%);max-height:90vh;display:grid;gap:12px;padding:20px;border-radius:16px;background:var(--surface,#fff);color:var(--text,#111);box-shadow:0 12px 40px rgb(0 0 0 / 0.25);font:inherit';
  const h = document.createElement('h2');
  h.id = 'gsp-copy-t';
  h.textContent = name;
  h.style.cssText = 'margin:0;font-size:18px;font-weight:600';
  const why = document.createElement('p');
  why.style.cssText = 'margin:0;font-size:14px;color:var(--text-2,#555)';
  why.textContent = 'The browser couldn’t save the file here, so it’s shown to copy. Paste it into a spreadsheet or a text file.';
  const area = document.createElement('textarea');
  area.readOnly = true;
  area.setAttribute('aria-label', `${name}: its contents`);
  area.style.cssText = 'width:100%;min-height:280px;max-height:55vh;resize:vertical;font:12px/1.4 ui-monospace,monospace;padding:8px;border:1px solid var(--line,#ccc);border-radius:8px;background:var(--surface-2,#f7f7f7);color:inherit';
  const acts = document.createElement('div');
  acts.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;align-items:center';
  const said = document.createElement('span');
  said.setAttribute('role', 'status');
  said.style.cssText = 'margin-right:auto;font-size:13px;color:var(--text-3,#777)';
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'btn btn--primary';
  copy.textContent = 'Copy to clipboard';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'btn btn--secondary';
  close.textContent = 'Close';
  // Jovial and Suman, 8 Dec: a Download button here saves on its own click (the viewer may only take a save straight
  // after a click), and the viewer's reason shows if it still can't
  const dl = document.createElement('button');
  dl.type = 'button';
  dl.className = 'btn btn--primary';
  dl.textContent = 'Download';
  if (d) {
    copy.className = 'btn btn--secondary';
    dl.onclick = () => {
      d.save({ filename: name, data: blob }).then(
        () => done(),
        (e) => (said.textContent = `Couldn’t save here (${codeOf(e)}). Copy it instead.`),
      );
    };
  }
  acts.append(said, close, copy, ...(d ? [dl] : []));
  if (reason) said.textContent = `(${reason})`;
  box.append(h, why, area, acts);
  wrap.append(box);
  const done = () => {
    wrap.remove();
    document.removeEventListener('keydown', key, true);
    back?.focus?.();
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      done();
    } else if (e.key === 'Tab') {
      // keep focus in the window
      const f = d ? [area, close, copy, dl] : [area, close, copy];
      const i = f.indexOf(document.activeElement as never);
      e.preventDefault();
      f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
    }
  };
  close.onclick = done;
  wrap.onclick = (e) => e.target === wrap && done();
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(area.value);
      said.textContent = 'Copied.';
    } catch {
      area.focus();
      area.select();
      said.textContent = 'Selected: press Ctrl+C (Cmd+C) to copy.';
    }
  };
  document.addEventListener('keydown', key, true);
  document.body.append(wrap);
  const text = /^text\/|csv|html|json|xml/i.test(blob.type) || /\.(csv|html?|txt|json)$/i.test(name);
  if (!text) {
    area.value = '';
    why.textContent = 'The browser couldn’t save this file here, and it can’t be shown as text. Open the portal in your browser to download it.';
    copy.hidden = true;
  } else void blob.text().then((t) => (area.value = t));
  (d ? dl : copy).focus();
}

// the pages free a file's link as soon as they've clicked it; give the capability time to read it first
const revoke = URL.revokeObjectURL.bind(URL);
URL.revokeObjectURL = (url: string) =>
  void setTimeout(() => {
    made.delete(url);
    revoke(url);
  }, 60_000);
