import {PDFDocument, PageSizes, StandardFonts, rgb, type PDFFont, type PDFPage} from '@cantoo/pdf-lib';
import * as fontkit from 'fontkit';
import {exportInfiniteCanvasToPdf} from './infiniteCanvasEngine';
import {exportBlocksToMarkdown} from './noteBlocksEngine';
import {exportNoteBlocksStandalonePdf} from './noteBlocksPdfEngine';
import {loadBundledFontBytes} from './handwritingFontsEngine';
import type {
  NotebookPaperStyle,
  StudyNoteEntry,
  StudyNoteFont,
  StudyNoteImage,
  StudyNoteTemplate,
  StudyNotebook,
} from '../types/document';

const STUDY_NOTES_STORAGE_KEY = 'folioforge_study_notes_v1';
const BACKUP_FORMAT_ID = 'folioforge-study-notes';
const BACKUP_VERSION = 1;

export interface StudyNotesBackupPayload {
  format: typeof BACKUP_FORMAT_ID;
  version: number;
  exportedAt: string;
  notebooks: StudyNotebook[];
}

export interface StudyNoteSearchHit {
  notebookId: string;
  notebookTitle: string;
  subject: string;
  docName: string;
  entryId?: string;
  pageNumber?: number;
  snippet: string;
  matchField: 'title' | 'subject' | 'cue' | 'note' | 'summary';
}

export type InlineToken =
  | {kind: 'text'; text: string}
  | {kind: 'bold'; text: string}
  | {kind: 'highlight'; text: string};

export interface FormattedLine {
  isBullet: boolean;
  tokens: InlineToken[];
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function makeNotebookId(): string {
  return `nb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function makeNoteEntryId(): string {
  return `ne-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createNoteEntry(opts?: {
  cue?: string;
  note?: string;
  pageNumber?: number;
  indent?: number;
  sourceQuote?: string;
  images?: StudyNoteImage[];
}): StudyNoteEntry {
  const now = Date.now();
  return {
    id: makeNoteEntryId(),
    cue: opts?.cue ?? '',
    note: opts?.note ?? '',
    pageNumber: opts?.pageNumber,
    indent: opts?.indent ?? 0,
    sourceQuote: opts?.sourceQuote,
    images: opts?.images,
    createdAt: now,
    updatedAt: now,
  };
}

export function createEmptyNotebook(opts: {
  docKey: string;
  docName: string;
  title?: string;
  subject?: string;
  template?: StudyNoteTemplate;
  font?: StudyNoteFont;
  initialPage?: number;
}): StudyNotebook {
  const now = Date.now();
  const cleanTitle =
    opts.title?.trim() ||
    opts.docName.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').trim() ||
    'Study Notes';
  return {
    id: makeNotebookId(),
    docKey: opts.docKey,
    docName: opts.docName,
    title: cleanTitle,
    subject: opts.subject ?? '',
    date: todayIsoDate(),
    template: opts.template ?? 'cornell',
    font: opts.font ?? 'handwriting',
    entries: [
      createNoteEntry({
        cue: '',
        note: '',
        pageNumber: opts.initialPage ?? 1,
      }),
    ],
    summary: '',
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Generates an editable study question from highlighted PDF text
 * for the "Make question" action in the text selection pop-up.
 */
export function makeQuestionFromSelection(selectedText: string): string {
  const cleaned = selectedText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Key question?';
  if (cleaned.endsWith('?')) return cleaned;

  // Pick a concise topic phrase (first ~7 words or before punctuation)
  const clause = cleaned.split(/[.;:!?]/)[0]?.trim() || cleaned;
  const words = clause.split(/\s+/);
  const shortTopic =
    words.length > 8 ? `${words.slice(0, 8).join(' ')}…` : clause;

  if (/^(what|why|how|when|where|who|which)\b/i.test(shortTopic)) {
    return `${shortTopic}?`;
  }
  if (words.length <= 4) {
    return `Explain: ${shortTopic}?`;
  }
  return `What are the key points about "${shortTopic}"?`;
}

// ============================================================================
// Offline Persistence (localStorage mirror + IndexedDB in browser)
// ============================================================================

export function loadStudyNotebooksLocal(): StudyNotebook[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STUDY_NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidNotebookShape)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function saveStudyNotebooksLocal(notebooks: StudyNotebook[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const serialized = JSON.stringify(notebooks);
    if (serialized.length > 1_500_000) return;
    localStorage.setItem(STUDY_NOTES_STORAGE_KEY, serialized);
  } catch {
    // ignore quota error if IndexedDB holds primary store
  }
}

/**
 * Merges two notebook arrays (e.g. IndexedDB + localStorage, or existing + backup)
 * preferring the most recently updated copy for matching IDs.
 */
export function mergeNotebookLists(
  primary: StudyNotebook[],
  secondary: StudyNotebook[]
): StudyNotebook[] {
  const map = new Map<string, StudyNotebook>();
  for (const nb of secondary) {
    if (isValidNotebookShape(nb)) map.set(nb.id, nb);
  }
  for (const nb of primary) {
    if (!isValidNotebookShape(nb)) continue;
    const prev = map.get(nb.id);
    if (!prev || nb.updatedAt >= prev.updatedAt) {
      map.set(nb.id, nb);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function loadAllStudyNotebooks(
  idbList?: () => Promise<StudyNotebook[]>
): Promise<StudyNotebook[]> {
  const local = loadStudyNotebooksLocal();
  if (!idbList || typeof indexedDB === 'undefined') {
    return local;
  }
  try {
    const fromIdb = await idbList();
    const merged = mergeNotebookLists(fromIdb, local);
    saveStudyNotebooksLocal(merged);
    return merged;
  } catch {
    return local;
  }
}

export async function persistStudyNotebook(
  notebook: StudyNotebook,
  allNotebooks: StudyNotebook[],
  idbSave?: (nb: StudyNotebook) => Promise<void>
): Promise<void> {
  const updatedList = mergeNotebookLists([notebook], allNotebooks);
  saveStudyNotebooksLocal(updatedList);
  if (idbSave && typeof indexedDB !== 'undefined') {
    try {
      await idbSave(notebook);
    } catch {
      // localStorage mirror already saved
    }
  }
}

export async function removeStudyNotebook(
  notebookId: string,
  remainingNotebooks: StudyNotebook[],
  idbDelete?: (id: string) => Promise<void>
): Promise<void> {
  saveStudyNotebooksLocal(remainingNotebooks.filter((n) => n.id !== notebookId));
  if (idbDelete && typeof indexedDB !== 'undefined') {
    try {
      await idbDelete(notebookId);
    } catch {
      // ignore
    }
  }
}

// ============================================================================
// Inline Rich Text Formatting (Bold, Bullets, Highlight) — XSS-safe
// ============================================================================

export function applyInlineFormat(
  value: string,
  selStart: number,
  selEnd: number,
  format: 'bold' | 'bullet' | 'highlight'
): {nextValue: string; nextStart: number; nextEnd: number} {
  const start = Math.max(0, Math.min(value.length, selStart));
  const end = Math.max(start, Math.min(value.length, selEnd));
  const selected = value.slice(start, end);

  if (format === 'bullet') {
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const lineEndIdx = value.indexOf('\n', end);
    const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
    const block = value.slice(lineStart, lineEnd);
    const lines = block.split('\n');
    const allBulleted = lines.every((l) => /^\s*[-•]\s+/.test(l));
    const transformed = lines
      .map((l) =>
        allBulleted
          ? l.replace(/^(\s*)[-•]\s+/, '$1')
          : l.trim().length > 0 || lines.length === 1
            ? `- ${l.replace(/^(\s*)[-•]\s+/, '$1')}`
            : l
      )
      .join('\n');
    const nextValue =
      value.slice(0, lineStart) + transformed + value.slice(lineEnd);
    const delta = transformed.length - block.length;
    return {
      nextValue,
      nextStart: Math.max(lineStart, start + (lines.length === 1 ? delta : 0)),
      nextEnd: Math.max(lineStart, end + delta),
    };
  }

  const marker = format === 'bold' ? '**' : '==';
  const placeholder = format === 'bold' ? 'bold text' : 'key point';

  if (selected.length === 0) {
    const inserted = `${marker}${placeholder}${marker}`;
    const nextValue = value.slice(0, start) + inserted + value.slice(end);
    return {
      nextValue,
      nextStart: start + marker.length,
      nextEnd: start + marker.length + placeholder.length,
    };
  }

  // Toggle off if already wrapped
  if (
    selected.startsWith(marker) &&
    selected.endsWith(marker) &&
    selected.length >= marker.length * 2
  ) {
    const inner = selected.slice(marker.length, -marker.length);
    const nextValue = value.slice(0, start) + inner + value.slice(end);
    return {nextValue, nextStart: start, nextEnd: start + inner.length};
  }

  const wrapped = `${marker}${selected}${marker}`;
  const nextValue = value.slice(0, start) + wrapped + value.slice(end);
  return {
    nextValue,
    nextStart: start + marker.length,
    nextEnd: start + marker.length + selected.length,
  };
}

export function parseInlineTokens(line: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const regex = /(\*\*[^*]+?\*\*|==[^=]+?==)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({kind: 'text', text: line.slice(lastIndex, match.index)});
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push({kind: 'bold', text: raw.slice(2, -2)});
    } else if (raw.startsWith('==') && raw.endsWith('==')) {
      tokens.push({kind: 'highlight', text: raw.slice(2, -2)});
    }
    lastIndex = match.index + raw.length;
  }
  if (lastIndex < line.length) {
    tokens.push({kind: 'text', text: line.slice(lastIndex)});
  }
  return tokens.length > 0 ? tokens : [{kind: 'text', text: ''}];
}

export function parseFormattedLines(text: string): FormattedLine[] {
  if (!text) return [];
  return text.split('\n').map((rawLine) => {
    const bulletMatch = rawLine.match(/^\s*[-•*]\s+(.*)$/);
    if (bulletMatch) {
      return {isBullet: true, tokens: parseInlineTokens(bulletMatch[1])};
    }
    return {isBullet: false, tokens: parseInlineTokens(rawLine)};
  });
}

// ============================================================================
// Cross-Notebook Search
// ============================================================================

export function searchStudyNotebooks(
  notebooks: StudyNotebook[],
  query: string
): StudyNoteSearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const hits: StudyNoteSearchHit[] = [];

  for (const nb of notebooks) {
    if (nb.title.toLowerCase().includes(q)) {
      hits.push({
        notebookId: nb.id,
        notebookTitle: nb.title,
        subject: nb.subject,
        docName: nb.docName,
        snippet: nb.title,
        matchField: 'title',
      });
    } else if (nb.subject.toLowerCase().includes(q)) {
      hits.push({
        notebookId: nb.id,
        notebookTitle: nb.title,
        subject: nb.subject,
        docName: nb.docName,
        snippet: `Subject: ${nb.subject}`,
        matchField: 'subject',
      });
    }

    for (const entry of nb.entries) {
      if (entry.cue.toLowerCase().includes(q)) {
        hits.push({
          notebookId: nb.id,
          notebookTitle: nb.title,
          subject: nb.subject,
          docName: nb.docName,
          entryId: entry.id,
          pageNumber: entry.pageNumber,
          snippet: excerptAround(entry.cue, q),
          matchField: 'cue',
        });
      }
      if (entry.note.toLowerCase().includes(q)) {
        hits.push({
          notebookId: nb.id,
          notebookTitle: nb.title,
          subject: nb.subject,
          docName: nb.docName,
          entryId: entry.id,
          pageNumber: entry.pageNumber,
          snippet: excerptAround(entry.note, q),
          matchField: 'note',
        });
      }
    }

    if (nb.summary.toLowerCase().includes(q)) {
      hits.push({
        notebookId: nb.id,
        notebookTitle: nb.title,
        subject: nb.subject,
        docName: nb.docName,
        snippet: excerptAround(nb.summary, q),
        matchField: 'summary',
      });
    }

    if (nb.blocks && nb.blocks.length > 0) {
      for (const blk of nb.blocks) {
        const combined = [
          blk.toggleTitle ?? '',
          blk.calloutTitle ?? '',
          blk.codeFilename ?? '',
          blk.text,
          blk.expectedOutput ?? '',
          ...(blk.columns ?? []),
          ...(blk.checklistItems ?? []).map((it) => it.text),
        ]
          .filter(Boolean)
          .join(' ');
        if (combined.toLowerCase().includes(q)) {
          hits.push({
            notebookId: nb.id,
            notebookTitle: nb.title,
            subject: nb.subject,
            docName: nb.docName,
            entryId: blk.id,
            pageNumber: blk.pageNumber,
            snippet: excerptAround(combined, q),
            matchField: 'note',
          });
        }
      }
    }

    if (nb.canvasState && nb.canvasState.items.length > 0) {
      for (const ci of nb.canvasState.items) {
        const combined = [ci.title ?? '', ci.text ?? '', ci.codeFilename ?? '']
          .filter(Boolean)
          .join(' ');
        if (combined.toLowerCase().includes(q)) {
          hits.push({
            notebookId: nb.id,
            notebookTitle: nb.title,
            subject: nb.subject,
            docName: nb.docName,
            entryId: ci.id,
            pageNumber: ci.pageNumber,
            snippet: excerptAround(combined, q),
            matchField: 'note',
          });
        }
      }
    }
  }

  return hits;
}

function excerptAround(text: string, lowerQuery: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  const idx = clean.toLowerCase().indexOf(lowerQuery);
  if (idx === -1) return clean.slice(0, 90);
  const start = Math.max(0, idx - 28);
  const end = Math.min(clean.length, idx + lowerQuery.length + 52);
  return `${start > 0 ? '…' : ''}${clean.slice(start, end)}${end < clean.length ? '…' : ''}`;
}

// ============================================================================
// Backup & Restore (.json file)
// ============================================================================

export function serializeStudyNotesBackup(notebooks: StudyNotebook[]): string {
  const payload: StudyNotesBackupPayload = {
    format: BACKUP_FORMAT_ID,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    notebooks,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseStudyNotesBackup(jsonText: string): {
  notebooks: StudyNotebook[];
  error?: string;
} {
  try {
    const parsed = JSON.parse(jsonText) as Partial<StudyNotesBackupPayload>;
    if (!parsed || typeof parsed !== 'object') {
      return {notebooks: [], error: 'Backup file is not valid JSON.'};
    }
    if (
      parsed.format !== BACKUP_FORMAT_ID ||
      !Array.isArray(parsed.notebooks)
    ) {
      return {
        notebooks: [],
        error: 'Not a recognized FolioForge Study Notes backup file.',
      };
    }
    const valid = parsed.notebooks.filter(isValidNotebookShape);
    if (valid.length === 0 && parsed.notebooks.length > 0) {
      return {
        notebooks: [],
        error: 'Backup contains no valid study notebooks.',
      };
    }
    return {notebooks: valid};
  } catch {
    return {notebooks: [], error: 'Could not parse JSON backup file.'};
  }
}

function isValidNotebookShape(v: unknown): v is StudyNotebook {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    typeof o.title === 'string' &&
    Array.isArray(o.entries)
  );
}

// ============================================================================
// Export to Markdown (.md)
// ============================================================================

const TEMPLATE_LABELS: Record<StudyNoteTemplate, string> = {
  cornell: 'Cornell Notes',
  sketch: 'Visual Sketch Notes',
  blocks: 'Block Notes',
  canvas: 'Infinite Canvas',
  blank: 'Blank Notes',
  outline: 'Outline',
  qa: 'Q&A Revision',
  twocolumn: 'Two-Column',
};

export function exportNotebookToMarkdown(notebook: StudyNotebook): string {
  const lines: string[] = [];
  lines.push(`# ${notebook.title || 'Study Notes'}`);
  lines.push('');
  const meta: string[] = [];
  if (notebook.subject) meta.push(`**Subject:** ${notebook.subject}`);
  if (notebook.date) meta.push(`**Date:** ${notebook.date}`);
  meta.push(`**Template:** ${TEMPLATE_LABELS[notebook.template]}`);
  if (notebook.docName) meta.push(`**Source PDF:** ${notebook.docName}`);
  lines.push(meta.join('  \n'));
  lines.push('');
  lines.push('---');
  lines.push('');

  const activeEntries = notebook.entries.filter(
    (e) =>
      e.cue.trim() ||
      e.note.trim() ||
      (Array.isArray(e.images) && e.images.length > 0)
  );

  const pushEntryImagesMd = (entry: StudyNoteEntry) => {
    if (!entry.images || entry.images.length === 0) return;
    for (const img of entry.images) {
      const label = img.caption?.trim() || 'Pasted diagram';
      lines.push(`![${label}](embedded-image)`);
    }
  };

  if (notebook.template === 'cornell' || notebook.template === 'twocolumn') {
    const leftHead =
      notebook.template === 'cornell' ? 'Cue / Questions' : 'Column A';
    const rightHead =
      notebook.template === 'cornell' ? 'Notes' : 'Column B';
    lines.push(`## ${leftHead} & ${rightHead}`);
    lines.push('');
    for (const e of activeEntries) {
      const pageTag = e.pageNumber ? ` *(Page ${e.pageNumber})*` : '';
      if (e.cue.trim()) {
        lines.push(`### ${e.cue.trim()}${pageTag}`);
      } else if (pageTag) {
        lines.push(`### Page ${e.pageNumber}`);
      }
      if (e.note.trim()) {
        lines.push(e.note.trim());
      }
      pushEntryImagesMd(e);
      lines.push('');
    }
  } else if (notebook.template === 'qa') {
    lines.push('## Questions & Answers');
    lines.push('');
    activeEntries.forEach((e, idx) => {
      const pageTag = e.pageNumber ? ` *(Page ${e.pageNumber})*` : '';
      lines.push(`**Q${idx + 1}.** ${e.cue.trim() || 'Question'}${pageTag}`);
      if (e.note.trim()) {
        lines.push(`**A:** ${e.note.trim()}`);
      }
      pushEntryImagesMd(e);
      lines.push('');
    });
  } else if (notebook.template === 'outline') {
    lines.push('## Study Outline');
    lines.push('');
    for (const e of activeEntries) {
      const pad = '  '.repeat(Math.max(0, Math.min(2, e.indent ?? 0)));
      const pageTag = e.pageNumber ? ` *(p. ${e.pageNumber})*` : '';
      if (e.cue.trim()) {
        lines.push(`${pad}- **${e.cue.trim()}**${pageTag}`);
        if (e.note.trim()) {
          for (const nl of e.note.trim().split('\n')) {
            lines.push(`${pad}  ${nl}`);
          }
        }
      } else if (e.note.trim()) {
        lines.push(`${pad}- ${e.note.trim()}${pageTag}`);
      }
      pushEntryImagesMd(e);
    }
    lines.push('');
  } else if (notebook.template === 'blocks' && notebook.blocks && notebook.blocks.length > 0) {
    lines.push(exportBlocksToMarkdown(notebook.blocks));
    lines.push('');
  } else if (notebook.template === 'canvas' && notebook.canvasState) {
    lines.push('## Infinite Canvas Items');
    lines.push('');
    for (const ci of notebook.canvasState.items) {
      const pTag = ci.pageNumber ? ` [[p.${ci.pageNumber}]]` : '';
      lines.push(`- **${ci.title || ci.kind}**${pTag}${ci.text ? `: ${ci.text.replace(/\n+/g, ' ')}` : ''}`);
    }
    lines.push('');
  } else {
    lines.push('## Notes');
    lines.push('');
    for (const e of activeEntries) {
      const pageTag = e.pageNumber ? `**[Page ${e.pageNumber}]** ` : '';
      const combined = [e.cue.trim(), e.note.trim()].filter(Boolean).join('\n');
      if (combined) {
        lines.push(`${pageTag}${combined}`);
      } else if (pageTag) {
        lines.push(pageTag.trim());
      }
      pushEntryImagesMd(e);
      lines.push('');
    }
  }

  if (
    notebook.template !== 'blocks' &&
    notebook.blocks &&
    notebook.blocks.length > 0
  ) {
    lines.push('## Structured Blocks');
    lines.push('');
    lines.push(exportBlocksToMarkdown(notebook.blocks));
    lines.push('');
  }

  if (notebook.summary.trim()) {
    lines.push('---');
    lines.push('');
    lines.push('## Summary');
    lines.push('');
    lines.push(notebook.summary.trim());
    lines.push('');
  }

  return lines.join('\n');
}

// ============================================================================
// Export to PDF (.pdf) — 100% offline via @cantoo/pdf-lib + Noto Devanagari
// ============================================================================

async function tryEmbedUnicodeFont(
  doc: PDFDocument,
  devanagariFontBytes?: Uint8Array
): Promise<PDFFont | null> {
  try {
    let fontBytes = devanagariFontBytes;
    if (!fontBytes) {
      try {
        fontBytes = await loadBundledFontBytes(
          'noto-sans-devanagari-devanagari-400-normal.woff2'
        );
      } catch {
        if (typeof window !== 'undefined' && typeof fetch === 'function') {
          const base = window.location?.href
            ? new URL('./', window.location.href).href
            : './';
          const resp = await fetch(`${base}fonts/noto-sans-devanagari-regular.woff`);
          if (resp.ok) {
            fontBytes = new Uint8Array(await resp.arrayBuffer());
          }
        }
      }
    }
    if (!fontBytes || fontBytes.byteLength === 0) return null;
    doc.registerFontkit(fontkit as never);
    return await doc.embedFont(fontBytes, {subset: true});
  } catch {
    return null;
  }
}

function hasNonWinAnsi(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code > 255) return true;
  }
  return false;
}

function stripInlineMarkup(text: string): string {
  return text.replace(/\*\*([^*]+?)\*\*/g, '$1').replace(/==([^=]+?)==/g, '$1');
}

function wrapTextToWidth(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const out: string[] = [];
  const paragraphs = text.split('\n');
  for (const para of paragraphs) {
    const clean = para.replace(/\t/g, '  ');
    if (!clean.trim()) {
      out.push('');
      continue;
    }
    const words = clean.split(/(\s+)/);
    let current = '';
    for (const part of words) {
      const candidate = current + part;
      let width = 0;
      try {
        width = font.widthOfTextAtSize(candidate, fontSize);
      } catch {
        width = candidate.length * fontSize * 0.55;
      }
      if (width > maxWidth && current.trim()) {
        out.push(current.trimEnd());
        current = part.trimStart();
      } else {
        current = candidate;
      }
    }
    if (current.trimEnd()) out.push(current.trimEnd());
  }
  return out.length > 0 ? out : [''];
}

function decodeDataUrlBytes(dataUrl: string): {
  mime: string;
  bytes: Uint8Array;
} | null {
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg));base64,(.+)$/i);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const b64 = match[2];
  try {
    if (typeof Buffer !== 'undefined') {
      return {mime, bytes: new Uint8Array(Buffer.from(b64, 'base64'))};
    }
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return {mime, bytes};
  } catch {
    return null;
  }
}

export function computeNotesPdfLineUnitPt(lineHeightPx = 24): number {
  const clampedPx = Math.max(20, Math.min(32, Math.round(lineHeightPx)));
  // Convert 96dpi CSS px to 72dpi PDF points (exact integer pitch, 15..24pt)
  return Math.max(15, Math.min(24, Math.round(clampedPx * 0.75)));
}

export async function exportNotebookToPdf(
  notebook: StudyNotebook,
  options?: {
    paperStyle?: NotebookPaperStyle;
    creamPaper?: boolean;
    lineHeightPx?: number;
    devanagariFontBytes?: Uint8Array;
  }
): Promise<Uint8Array> {
  if (notebook.template === 'blocks' && notebook.blocks && notebook.blocks.length > 0) {
    return exportNoteBlocksStandalonePdf({
      title: notebook.title || 'Study Notes',
      subject: notebook.subject,
      date: notebook.date,
      blocks: notebook.blocks,
      includeToc: true,
    });
  }

  if (notebook.template === 'canvas' && notebook.canvasState) {
    return exportInfiniteCanvasToPdf({
      title: notebook.title || 'Infinite Canvas',
      state: notebook.canvasState,
      mode: 'region',
    });
  }

  const doc = await PDFDocument.create();
  doc.setTitle(notebook.title || 'Study Notes');
  doc.setSubject(notebook.subject || 'FolioForge Study Notes');
  doc.setCreator('FolioForge');

  const regularStd = await doc.embedFont(StandardFonts.Helvetica);
  const boldStd = await doc.embedFont(StandardFonts.HelveticaBold);

  const allText = [
    notebook.title,
    notebook.subject,
    notebook.docName,
    notebook.summary,
    ...notebook.entries.flatMap((e) => [
      e.cue,
      e.note,
      ...(e.images?.map((im) => im.caption ?? '') ?? []),
    ]),
  ].join(' ');
  const unicodeFont = hasNonWinAnsi(allText)
    ? await tryEmbedUnicodeFont(doc, options?.devanagariFontBytes)
    : null;

  const pickFont = (text: string, bold = false): PDFFont => {
    if (hasNonWinAnsi(text) && unicodeFont) return unicodeFont;
    return bold ? boldStd : regularStd;
  };
  const safeText = (text: string, font: PDFFont): string => {
    if (font === unicodeFont) return text;
    return text.replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
  };

  const [pageW, pageH] = PageSizes.A4;
  const marginX = 42;
  const topY = pageH - 44;
  const bottomY = 48;
  const creamPaper = options?.creamPaper ?? true;
  const paperStyle = options?.paperStyle ?? 'ruled';
  const lineUnitPt = computeNotesPdfLineUnitPt(options?.lineHeightPx ?? 24);
  const bodyFontSize = Math.round(lineUnitPt * 0.56 * 10) / 10;
  const cueFontSize = Math.round(lineUnitPt * 0.54 * 10) / 10;
  const ruleDropPt = 2.2; // Blue rule sits 2.2pt beneath exact text baseline

  const firstBaselineY0 = topY - 54;
  const firstBaselineYNext = topY - 14;
  const getTopBaseline = (pageIdx: number) =>
    pageIdx === 0 ? firstBaselineY0 : firstBaselineYNext;

  const isTwoCol =
    notebook.template === 'cornell' ||
    notebook.template === 'twocolumn' ||
    notebook.template === 'qa';
  const dividerX = marginX + (pageW - marginX * 2) * 0.34;

  const drawPageChrome = (page: PDFPage, pageIdx: number) => {
    // Cream register paper background
    if (creamPaper) {
      page.drawRectangle({
        x: 0,
        y: 0,
        width: pageW,
        height: pageH,
        color: rgb(0.99, 0.968, 0.91),
      });
    }

    const startBaseY = getTopBaseline(pageIdx);
    const maxRows = Math.floor((startBaseY - bottomY) / lineUnitPt);

    // Ruled or grid lines locked strictly to every text baseline (startBaseY - r * lineUnitPt)
    if (paperStyle === 'ruled' || paperStyle === 'grid') {
      for (let r = 0; r <= maxRows; r++) {
        const y = startBaseY - r * lineUnitPt - ruleDropPt;
        if (y < bottomY - 4) break;
        page.drawLine({
          start: {x: marginX - 10, y},
          end: {x: pageW - marginX + 10, y},
          thickness: paperStyle === 'ruled' ? 0.45 : 0.38,
          color: rgb(0.36, 0.56, 0.88),
          opacity: paperStyle === 'ruled' ? 0.28 : 0.22,
        });
      }
      if (paperStyle === 'grid') {
        const topGridY = startBaseY + lineUnitPt - ruleDropPt;
        const botGridY = startBaseY - maxRows * lineUnitPt - ruleDropPt;
        for (let x = marginX; x <= pageW - marginX + 1; x += lineUnitPt) {
          page.drawLine({
            start: {x, y: Math.max(bottomY - 4, botGridY)},
            end: {x, y: topGridY},
            thickness: 0.35,
            color: rgb(0.36, 0.56, 0.88),
            opacity: 0.16,
          });
        }
      }
    }

    // Double crimson school-copy margin line on left
    page.drawLine({
      start: {x: marginX - 10, y: bottomY - 8},
      end: {x: marginX - 10, y: pageH - 22},
      thickness: 0.75,
      color: rgb(0.85, 0.19, 0.15),
      opacity: 0.48,
    });
    page.drawLine({
      start: {x: marginX - 7, y: bottomY - 8},
      end: {x: marginX - 7, y: pageH - 22},
      thickness: 0.5,
      color: rgb(0.85, 0.19, 0.15),
      opacity: 0.3,
    });

    // Cornell vertical column divider
    if (isTwoCol) {
      page.drawLine({
        start: {x: dividerX, y: bottomY},
        end: {x: dividerX, y: pageIdx === 0 ? topY - 36 : topY - 4},
        thickness: 0.7,
        color: rgb(0.85, 0.19, 0.15),
        opacity: 0.35,
      });
    }

    // Footer page number
    page.drawText(`Page ${pageIdx + 1}`, {
      x: pageW - marginX - 36,
      y: 24,
      size: 8.5,
      font: regularStd,
      color: rgb(0.42, 0.46, 0.53),
    });
  };

  let page = doc.addPage(PageSizes.A4);
  let pageIndex = 0;
  drawPageChrome(page, 0);

  // Title, Subject & Date Header on Page 1
  const titleStr = notebook.title || 'Study Notes';
  const titleFont = pickFont(titleStr, true);
  page.drawText(safeText(titleStr, titleFont), {
    x: marginX + 2,
    y: topY,
    size: 15,
    font: titleFont,
    color: rgb(0.08, 0.11, 0.16),
  });

  const metaParts = [
    notebook.subject ? `Subject: ${notebook.subject}` : '',
    notebook.date ? `Date: ${notebook.date}` : '',
    `Template: ${TEMPLATE_LABELS[notebook.template]}`,
    notebook.docName ? `PDF: ${notebook.docName}` : '',
  ].filter(Boolean);
  const metaStr = metaParts.join('  |  ');
  const metaFont = pickFont(metaStr, false);
  page.drawText(safeText(metaStr, metaFont), {
    x: marginX + 2,
    y: topY - 18,
    size: 9,
    font: metaFont,
    color: rgb(0.35, 0.4, 0.47),
  });

  // Double crimson header rule
  page.drawLine({
    start: {x: marginX - 10, y: topY - 29},
    end: {x: pageW - marginX + 10, y: topY - 29},
    thickness: 0.8,
    color: rgb(0.85, 0.19, 0.15),
    opacity: 0.5,
  });
  page.drawLine({
    start: {x: marginX - 10, y: topY - 32},
    end: {x: pageW - marginX + 10, y: topY - 32},
    thickness: 0.5,
    color: rgb(0.85, 0.19, 0.15),
    opacity: 0.3,
  });

  // Strictly integer row cursor so EVERY line of Cue, Notes, Summary, and image slot snaps to the ruled grid
  let currentRow = 0;
  const maxRowsForPage = (idx: number) =>
    Math.floor((getTopBaseline(idx) - bottomY) / lineUnitPt);
  const rowY = (r: number) => getTopBaseline(pageIndex) - r * lineUnitPt;

  const ensureRows = (neededRows: number) => {
    const maxR = maxRowsForPage(pageIndex);
    if (currentRow + neededRows > maxR + 1 && currentRow > 0) {
      pageIndex += 1;
      page = doc.addPage(PageSizes.A4);
      drawPageChrome(page, pageIndex);
      currentRow = 0;
    }
  };

  if (isTwoCol) {
    const leftHeading =
      notebook.template === 'cornell'
        ? 'CUES / QUESTIONS'
        : notebook.template === 'qa'
          ? 'QUESTIONS'
          : 'COLUMN A';
    const rightHeading =
      notebook.template === 'cornell'
        ? 'NOTES'
        : notebook.template === 'qa'
          ? 'ANSWERS'
          : 'COLUMN B';
    const headingY = rowY(currentRow);
    page.drawText(leftHeading, {
      x: marginX + 2,
      y: headingY,
      size: 8.5,
      font: boldStd,
      color: rgb(0.85, 0.19, 0.15),
    });
    page.drawText(rightHeading, {
      x: dividerX + 12,
      y: headingY,
      size: 8.5,
      font: boldStd,
      color: rgb(0.85, 0.19, 0.15),
    });
    currentRow += 1;
  }

  const drawEmbeddedImages = async (
    images: StudyNoteImage[] | undefined,
    colX: number,
    colW: number
  ) => {
    if (!images || images.length === 0) return;
    for (const img of images) {
      const decoded = decodeDataUrlBytes(img.dataUrl);
      if (!decoded) continue;
      let embedded;
      try {
        embedded =
          decoded.mime === 'image/png'
            ? await doc.embedPng(decoded.bytes)
            : await doc.embedJpg(decoded.bytes);
      } catch {
        continue;
      }

      const natW = Math.max(1, embedded.width);
      const natH = Math.max(1, embedded.height);
      const maxImgW = Math.max(60, colW - 8);
      const maxImgH = Math.min(180, lineUnitPt * 10);
      const scale = Math.min(1, maxImgW / natW, maxImgH / natH);
      const drawW = Math.round(natW * scale);
      const drawH = Math.round(natH * scale);
      const imgRows = Math.max(2, Math.ceil((drawH + 6) / lineUnitPt));
      const caption = img.caption?.trim() ?? '';
      const totalRows = imgRows + (caption ? 1 : 0);

      ensureRows(totalRows);

      // Center image inside its whole-line snapped slot between topRule and bottomRule
      const slotTopY = rowY(currentRow) + lineUnitPt - ruleDropPt;
      const slotH = imgRows * lineUnitPt;
      const drawX = colX + Math.max(0, (colW - drawW) / 2);
      const drawY = slotTopY - slotH + (slotH - drawH) / 2;

      page.drawRectangle({
        x: drawX - 2,
        y: drawY - 2,
        width: drawW + 4,
        height: drawH + 4,
        color: rgb(1, 1, 1),
        opacity: 0.9,
      });
      page.drawImage(embedded, {
        x: drawX,
        y: drawY,
        width: drawW,
        height: drawH,
      });

      currentRow += imgRows;

      if (caption) {
        const capFont = pickFont(caption, false);
        const capSafe = safeText(caption, capFont);
        const capSize = Math.max(8, bodyFontSize - 1);
        let capW = 0;
        try {
          capW = capFont.widthOfTextAtSize(capSafe, capSize);
        } catch {
          capW = capSafe.length * capSize * 0.5;
        }
        const capX = colX + Math.max(0, (colW - Math.min(colW, capW)) / 2);
        page.drawText(capSafe, {
          x: capX,
          y: rowY(currentRow),
          size: capSize,
          font: capFont,
          color: rgb(0.35, 0.4, 0.47),
        });
        currentRow += 1;
      }
    }
  };

  const activeEntries = notebook.entries.filter(
    (e) =>
      e.cue.trim() ||
      e.note.trim() ||
      (Array.isArray(e.images) && e.images.length > 0)
  );

  for (const entry of activeEntries) {
    const cueRaw = stripInlineMarkup(entry.cue.trim());
    const noteRaw = stripInlineMarkup(entry.note.trim());
    const pageBadge = entry.pageNumber ? `[p. ${entry.pageNumber}]` : '';

    if (isTwoCol) {
      const leftWidth = dividerX - marginX - 14;
      const rightWidth = pageW - marginX - dividerX - 16;
      const cueFont = pickFont(cueRaw || pageBadge, true);
      const noteFont = pickFont(noteRaw, false);

      const cueTextWithPage = [cueRaw, pageBadge].filter(Boolean).join(' ');
      const cueLines = cueTextWithPage
        ? wrapTextToWidth(
            safeText(cueTextWithPage, cueFont),
            cueFont,
            cueFontSize,
            leftWidth
          )
        : [];
      const noteLines = noteRaw
        ? wrapTextToWidth(
            safeText(noteRaw, noteFont),
            noteFont,
            bodyFontSize,
            rightWidth
          )
        : [];

      const textRows = Math.max(cueLines.length, noteLines.length, entry.images?.length ? 0 : 1);
      if (textRows > 0) {
        ensureRows(textRows);
        for (let i = 0; i < textRows; i++) {
          const y = rowY(currentRow + i);
          if (i < cueLines.length) {
            page.drawText(cueLines[i], {
              x: marginX + 2,
              y,
              size: cueFontSize,
              font: cueFont,
              color: rgb(0.14, 0.18, 0.25),
            });
          }
          if (i < noteLines.length) {
            const line = noteLines[i];
            const hasHighlight = entry.note.includes('==') && line.trim().length > 0;
            if (hasHighlight && i === 0) {
              page.drawRectangle({
                x: dividerX + 10,
                y: y - 2.2,
                width: Math.min(rightWidth, Math.max(40, line.length * bodyFontSize * 0.52)),
                height: lineUnitPt * 0.78,
                color: rgb(0.99, 0.88, 0.28),
                opacity: 0.35,
              });
            }
            page.drawText(line, {
              x: dividerX + 12,
              y,
              size: bodyFontSize,
              font: noteFont,
              color: rgb(0.08, 0.11, 0.16),
            });
          }
        }
        currentRow += textRows;
      }

      if (entry.images && entry.images.length > 0) {
        await drawEmbeddedImages(entry.images, dividerX + 12, rightWidth);
      }

      // Advance 1 clean blank ruled row between entries
      currentRow += 1;
    } else {
      const indentPx =
        notebook.template === 'outline'
          ? Math.max(0, Math.min(2, entry.indent ?? 0)) * 18
          : 0;
      const fullW = pageW - marginX * 2 - indentPx - 4;
      const combined = [cueRaw, noteRaw].filter(Boolean).join('\n');
      const fullStr = [pageBadge, combined].filter(Boolean).join(' ');
      if (fullStr) {
        const f = pickFont(fullStr, false);
        const wrapped = wrapTextToWidth(
          safeText(fullStr, f),
          f,
          bodyFontSize,
          fullW
        );
        ensureRows(wrapped.length);
        wrapped.forEach((line, i) => {
          page.drawText(line, {
            x: marginX + 2 + indentPx,
            y: rowY(currentRow + i),
            size: bodyFontSize,
            font: f,
            color: rgb(0.08, 0.11, 0.16),
          });
        });
        currentRow += wrapped.length;
      }

      if (entry.images && entry.images.length > 0) {
        await drawEmbeddedImages(entry.images, marginX + 2 + indentPx, fullW);
      }

      currentRow += 1;
    }
  }

  // Summary section on the exact same ruled line grid
  if (notebook.summary.trim()) {
    const sumRaw = stripInlineMarkup(notebook.summary.trim());
    const sumFont = pickFont(sumRaw, false);
    const sumLines = wrapTextToWidth(
      safeText(sumRaw, sumFont),
      sumFont,
      bodyFontSize,
      pageW - marginX * 2 - 12
    );
    ensureRows(sumLines.length + 1);

    const ruleAboveY = rowY(currentRow) + lineUnitPt - ruleDropPt;
    page.drawLine({
      start: {x: marginX - 10, y: ruleAboveY},
      end: {x: pageW - marginX + 10, y: ruleAboveY},
      thickness: 0.9,
      color: rgb(0.85, 0.19, 0.15),
      opacity: 0.45,
    });
    page.drawText('SUMMARY', {
      x: marginX + 2,
      y: rowY(currentRow),
      size: 8.5,
      font: boldStd,
      color: rgb(0.85, 0.19, 0.15),
    });
    currentRow += 1;

    sumLines.forEach((line) => {
      if (currentRow > maxRowsForPage(pageIndex)) {
        ensureRows(1);
      }
      page.drawText(line, {
        x: marginX + 2,
        y: rowY(currentRow),
        size: bodyFontSize,
        font: sumFont,
        color: rgb(0.1, 0.13, 0.2),
      });
      currentRow += 1;
    });
  }

  return doc.save();
}
