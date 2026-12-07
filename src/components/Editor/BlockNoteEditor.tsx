'use client';

import { BlockNoteContext, useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import type { Theme } from '@blocknote/mantine';
import type { PartialBlock, Block, BlockNoteEditor as Editor } from '@blocknote/core';
import { useResolvedTheme } from '@/src/stores/theme';
import { ALLOWED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from '@/src/lib/files';
import { ImportMarkdown } from './ImportMarkdown';
import '@blocknote/mantine/style.css';
import './editor.css';

// BlockNote writes these onto the editor's root as inline custom properties, so
// pointing them at our own tokens is enough — one theme, and it follows the
// palette without a dark twin.
const theme: Theme = {
  colors: {
    editor: { text: 'var(--text-primary)', background: 'transparent' },
    menu: { text: 'var(--text-primary)', background: 'var(--bg-tooltip)' },
    tooltip: { text: 'var(--text-primary)', background: 'var(--bg-tooltip)' },
    hovered: { text: 'var(--text-primary)', background: 'var(--bg-hover)' },
    selected: { text: 'var(--text-primary)', background: 'var(--bg-active)' },
    disabled: { text: 'var(--text-tertiary)', background: 'var(--bg-code)' },
    shadow: 'var(--border-default)',
    border: 'var(--border-default)',
    sideMenu: 'var(--text-tertiary)',
  },
  borderRadius: 12,
  fontFamily: 'var(--font-jakarta), sans-serif',
};

// Setting `uploadFile` is all it takes for BlockNote to accept pasted and dropped
// images and to show an "Upload" tab in the image block. Without it, BlockNote
// assumes the app can't store files and offers only "Embed" (a URL).
// Throwing is the failure path: BlockNote leaves an empty image block (which can be
// retried) on paste, and shows an error in the Upload tab.
async function uploadFile(pageId: string, file: File): Promise<string> {
  // Checked again on the server; checking here skips a pointless upload.
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) throw new Error(`Unsupported file type: ${file.type}`);
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('File too large');

  const body = new FormData();
  body.append('file', file);
  body.append('pageId', pageId);

  const res = await fetch('/api/files', { method: 'POST', body });
  if (!res.ok) {
    // The server's reason (e.g. "still over 2MB after compression") is what the
    // Upload tab shows; the status code alone says nothing useful.
    const { error } = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(error ?? `Upload failed (${res.status})`);
  }

  const { url } = (await res.json()) as { url: string };
  return url;
}

// Copying from VS Code adds a `vscode-editor-data` clipboard entry naming the
// file's language. BlockNote checks it before anything else and pastes the text
// as a code block in that language, so a markdown file arrives as raw markdown
// in a code block. For markdown, parse it the way any other plain-text paste is.
// Returns false to hand every other paste back to BlockNote's default handling.
function pasteMarkdownFromVSCode(event: ClipboardEvent, editor: Editor): boolean {
  const data = event.clipboardData;
  const vscode = data?.getData('vscode-editor-data');
  const text = data?.getData('text/plain');
  if (!vscode || !text) return false;

  let mode: unknown;
  try {
    mode = JSON.parse(vscode).mode;
  } catch {
    return false;
  }
  if (mode !== 'markdown') return false;

  // Inside a code block the default handler pastes raw text, which is what you
  // want when pasting markdown source as code.
  if (editor.getTextCursorPosition().block.type === 'codeBlock') return false;

  editor.pasteMarkdown(text);
  return true;
}

// Text copied on Windows (which includes a browser running alongside WSL) ends
// its lines with \r\n. BlockNote's markdown parser only recognises list items
// after a bare \n, so every `- item` or `1. item` came in as a paragraph that
// began with the literal marker; headings and inline styles were unaffected.
// Every markdown paste goes through `editor.pasteMarkdown` (BlockNote's default
// paste handler and pasteMarkdownFromVSCode alike), so converting line endings
// here covers them all. The WeakSet keeps a re-render from wrapping it twice.
// Can go once BlockNote handles \r\n itself.
const lineEndingsNormalized = new WeakSet<Editor>();
function normalizePastedLineEndings(editor: Editor) {
  if (lineEndingsNormalized.has(editor)) return;
  lineEndingsNormalized.add(editor);
  const pasteMarkdown = editor.pasteMarkdown.bind(editor);
  editor.pasteMarkdown = (markdown) => pasteMarkdown(markdown.replace(/\r\n?/g, '\n'));
}

export default function BlockNoteEditor({ pageId, initialContent, onDocumentChange }: { pageId: string; initialContent?: PartialBlock[]; onDocumentChange: (blocks: Block[]) => void }) {
  const editor = useCreateBlockNote({
    initialContent: initialContent?.length ? initialContent : [{ type: 'heading', props: { level: 1 } }],
    uploadFile: (file) => uploadFile(pageId, file),
    pasteHandler: ({ event, editor, defaultPasteHandler }) => pasteMarkdownFromVSCode(event, editor) || defaultPasteHandler(),
  });
  normalizePastedLineEndings(editor);
  const resolved = useResolvedTheme();

  return (
    // Given an object `theme`, BlockNote falls back to prefers-color-scheme for
    // its own light/dark class — which is wrong the moment the user overrides
    // the OS. This context is the only way to tell it which one we settled on.
    <BlockNoteContext.Provider value={{ colorSchemePreference: resolved }}>
      <ImportMarkdown editor={editor} />
      <BlockNoteView editor={editor} theme={theme} className="w-full" onChange={() => onDocumentChange(editor.document)} />
    </BlockNoteContext.Provider>
  );
}
