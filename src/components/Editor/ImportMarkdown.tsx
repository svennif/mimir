'use client';

import { useEffect, useRef, useState } from 'react';
import { FileDown } from 'lucide-react';
import type { BlockNoteEditor } from '@blocknote/core';

// Takes the editor rather than living in DocumentSheet's toolbar: the editor
// instance only exists inside the dynamically loaded BlockNoteEditor, and this
// needs it directly.
export function ImportMarkdown({ editor }: { editor: BlockNoteEditor }) {
  const [open, setOpen] = useState(false);
  const [markdown, setMarkdown] = useState('');
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open) el.showModal();
    else el.close();
  }, [open]);

  const close = () => {
    setOpen(false);
    setMarkdown('');
  };

  const importMarkdown = () => {
    // "try": BlockNote does its best and drops what it can't represent, rather
    // than throwing — so the only failure to guard is getting nothing back.
    const blocks = editor.tryParseMarkdownToBlocks(markdown);
    // replaceBlocks with an empty list would leave the document with no blocks
    // at all, which BlockNote doesn't allow; keep the page as it is instead.
    if (blocks.length === 0) return;
    // One transaction, so a single Ctrl+Z brings the old page back. It also fires
    // the view's onChange like any edit, which is what triggers autosave — and the
    // title, since extractTitle reads it from the first block (a leading `# ...`).
    editor.replaceBlocks(editor.document, blocks);
    close();
    editor.focus();
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 self-end rounded-md px-2 text-xs font-semibold text-ink-tertiary transition-colors hover:bg-hover hover:text-ink">
        <FileDown className="size-3.5" />
        Import markdown
      </button>

      {/* onCancel is Escape: keep React's `open` in step with what the browser just closed. */}
      <dialog ref={ref} onCancel={close} className="m-auto w-full max-w-xl rounded-md p-4">
        <h2>Import markdown</h2>
        <p className="text-sm text-ink-secondary">This replaces everything on the page. You can undo it with Ctrl+Z.</p>
        <textarea
          value={markdown}
          onChange={(e) => setMarkdown(e.target.value)}
          placeholder="Paste markdown here"
          autoFocus
          rows={14}
          className="mt-3 w-full resize-y rounded-md border border-line bg-sheet p-2 font-mono text-sm"
        />
        <div className="mt-3 flex flex-row justify-end gap-2">
          <button type="button" onClick={close} className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-line bg-sheet px-2.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-hover hover:text-ink">
            Cancel
          </button>
          <button type="button" onClick={importMarkdown} disabled={!markdown.trim()} className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-line bg-sheet px-2.5 text-xs font-semibold text-ink transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50">
            Replace page
          </button>
        </div>
      </dialog>
    </>
  );
}
