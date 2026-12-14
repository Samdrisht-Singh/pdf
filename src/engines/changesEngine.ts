import {PDFDocument, StandardFonts, rgb} from '@cantoo/pdf-lib';
import {resolveHighlighterMeaning} from './highlighterPaletteEngine';
import type {
  HistoryEntry,
  NotebookBookmark,
  NotebookStickyNote,
  PdfAnnotation,
  StylusStroke,
  TextEditHistoryEntry,
} from '../types/document';

export type ChangeSectionId =
  | 'highlights'
  | 'underlines'
  | 'textEdits'
  | 'textBoxes'
  | 'notesComments'
  | 'drawings'
  | 'shapesStamps'
  | 'imagesSignatures'
  | 'bookmarksFlags'
  | 'formsPages';

export interface ChangeSectionMeta {
  id: ChangeSectionId;
  label: string;
  shortLabel: string;
  order: number;
}

export const CHANGE_SECTIONS: ChangeSectionMeta[] = [
  {id: 'highlights', label: 'Highlights', shortLabel: 'Highlights', order: 1},
  {
    id: 'underlines',
    label: 'Underline & Strikethrough',
    shortLabel: 'Underline / Strike',
    order: 2,
  },
  {id: 'textEdits', label: 'Text Edits', shortLabel: 'Text Edits', order: 3},
  {
    id: 'textBoxes',
    label: 'Text Boxes & Typed Text',
    shortLabel: 'Text Boxes',
    order: 4,
  },
  {
    id: 'notesComments',
    label: 'Sticky Notes & Comments',
    shortLabel: 'Notes & Comments',
    order: 5,
  },
  {
    id: 'drawings',
    label: 'Drawings & Stylus Ink',
    shortLabel: 'Drawings & Ink',
    order: 6,
  },
  {
    id: 'shapesStamps',
    label: 'Shapes & Stamps',
    shortLabel: 'Shapes & Stamps',
    order: 7,
  },
  {
    id: 'imagesSignatures',
    label: 'Images & Signatures',
    shortLabel: 'Images & Signatures',
    order: 8,
  },
  {
    id: 'bookmarksFlags',
    label: 'Bookmarks & Flags',
    shortLabel: 'Bookmarks & Flags',
    order: 9,
  },
  {
    id: 'formsPages',
    label: 'Form Fills, Watermarks & Page Changes',
    shortLabel: 'Forms & Pages',
    order: 10,
  },
];

export type ChangeSourceKind =
  | 'annotation'
  | 'annotation-comment'
  | 'notebook-sticky'
  | 'stylus'
  | 'bookmark'
  | 'history';

export interface ChangeItem {
  id: string;
  section: ChangeSectionId;
  pageNumber: number;
  title?: string;
  preview: string;
  secondaryPreview?: string;
  color: string;
  iconKind: string;
  createdAt: number;
  updatedAt: number;
  important: boolean;
  sourceKind: ChangeSourceKind;
  sourceId: string;
  annotationTool?: PdfAnnotation['tool'];
  normY?: number;
}

export interface CollectChangesInput {
  annotations: PdfAnnotation[];
  notebookStickies: NotebookStickyNote[];
  stylusStrokes: StylusStroke[];
  bookmarks: number[];
  bookmarkItems?: NotebookBookmark[];
  historyEntries?: HistoryEntry[];
  textEditHistory?: TextEditHistoryEntry[];
  docName?: string;
  importantIds?: Set<string>;
}

const COLOR_NAME_MAP: Record<string, string> = {
  '#ffe566': 'Yellow',
  '#fef08a': 'Yellow',
  '#facc15': 'Yellow',
  '#fde047': 'Yellow',
  '#86efac': 'Mint Green',
  '#dcfce7': 'Mint Green',
  '#4ade80': 'Mint Green',
  '#22c55e': 'Mint Green',
  '#f9a8d4': 'Soft Pink',
  '#fce7f3': 'Soft Pink',
  '#f472b6': 'Soft Pink',
  '#ec4899': 'Soft Pink',
  '#93c5fd': 'Sky Blue',
  '#7dd3fc': 'Sky Blue',
  '#dbeafe': 'Sky Blue',
  '#3b82f6': 'Sky Blue',
  '#fcd34d': 'Warm Gold',
  '#fdba74': 'Peach Orange',
  '#ffedd5': 'Peach Orange',
  '#ddd6fe': 'Lavender',
  '#d8b4fe': 'Lavender',
  '#ede9fe': 'Lavender',
  '#fca5a5': 'Coral Red',
  '#99f6e4': 'Aqua Teal',
  '#bef264': 'Fresh Lime',
  '#c7d2fe': 'Periwinkle',
  '#cbd5e1': 'Warm Grey',
  '#d93025': 'Crimson Red',
  '#dc2626': 'Crimson Red',
};

export function labelForColorHex(hex: string): string {
  const norm = (hex || '').trim().toLowerCase();
  if (!norm) return 'Default';
  const resolved = resolveHighlighterMeaning(norm);
  if (resolved.label && !resolved.label.startsWith('#')) {
    return resolved.label;
  }
  return COLOR_NAME_MAP[norm] ?? norm.toUpperCase();
}

function truncateText(text: string, maxLen = 78): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

export function collectWorkingCopyChanges(
  input: CollectChangesInput
): ChangeItem[] {
  const items: ChangeItem[] = [];
  const imp = input.importantIds ?? new Set<string>();

  for (const ann of input.annotations) {
    const createdAt = ann.createdAt || Date.now();
    const updatedAt = ann.updatedAt ?? createdAt;
    const isImp = Boolean(ann.important) || imp.has(ann.id);

    if (ann.tool === 'highlight') {
      items.push({
        id: ann.id,
        section: 'highlights',
        pageNumber: ann.pageNumber,
        preview: ann.selectedText
          ? truncateText(ann.selectedText)
          : `Highlight on page ${ann.pageNumber}`,
        color: ann.color || '#FFE566',
        iconKind: 'highlight',
        createdAt,
        updatedAt,
        important: isImp,
        sourceKind: 'annotation',
        sourceId: ann.id,
        annotationTool: ann.tool,
        normY: ann.y,
      });
    } else if (ann.tool === 'underline' || ann.tool === 'strikethrough') {
      items.push({
        id: ann.id,
        section: 'underlines',
        pageNumber: ann.pageNumber,
        preview: ann.selectedText
          ? truncateText(ann.selectedText)
          : `${ann.tool === 'underline' ? 'Underline' : 'Strikethrough'} on page ${ann.pageNumber}`,
        color: ann.color || '#D93025',
        iconKind: ann.tool,
        createdAt,
        updatedAt,
        important: isImp,
        sourceKind: 'annotation',
        sourceId: ann.id,
        annotationTool: ann.tool,
        normY: ann.y,
      });
    } else if (ann.tool === 'textEdit') {
      const before = truncateText(ann.originalText ?? ann.selectedText ?? '(original text)', 42);
      const after = ann.deleted
        ? '[Deleted / Hidden]'
        : truncateText(ann.text ?? '', 42);
      items.push({
        id: ann.id,
        section: 'textEdits',
        pageNumber: ann.pageNumber,
        preview: `${before} → ${after}`,
        secondaryPreview: ann.deleted ? 'Hidden PDF text block' : undefined,
        color: ann.color || '#1E293B',
        iconKind: 'textEdit',
        createdAt,
        updatedAt,
        important: isImp,
        sourceKind: 'annotation',
        sourceId: ann.id,
        annotationTool: ann.tool,
        normY: ann.y,
      });
    } else if (ann.tool === 'text') {
      items.push({
        id: ann.id,
        section: 'textBoxes',
        pageNumber: ann.pageNumber,
        preview: truncateText(ann.text || 'Typed text box'),
        color: ann.color || '#1E293B',
        iconKind: 'text',
        createdAt,
        updatedAt,
        important: isImp,
        sourceKind: 'annotation',
        sourceId: ann.id,
        annotationTool: ann.tool,
        normY: ann.y,
      });
    } else if (ann.tool === 'table') {
      const rCount = ann.tableData?.rows.length ?? 0;
      const cCount = ann.tableData?.rows[0]?.length ?? 0;
      const firstRowText = (ann.tableData?.rows[0] ?? [])
        .map((c) => c.text.trim())
        .filter(Boolean)
        .join(' · ');
      items.push({
        id: ann.id,
        section: 'textBoxes',
        pageNumber: ann.pageNumber,
        preview: truncateText(
          firstRowText
            ? `Table (${rCount}×${cCount}): ${firstRowText}`
            : `Table (${rCount}×${cCount})`
        ),
        color: ann.color || '#2563EB',
        iconKind: 'text',
        createdAt,
        updatedAt,
        important: isImp,
        sourceKind: 'annotation',
        sourceId: ann.id,
        annotationTool: ann.tool,
        normY: ann.y,
      });
    } else if (ann.tool === 'note') {
      items.push({
        id: ann.id,
        section: 'notesComments',
        pageNumber: ann.pageNumber,
        title: ann.title?.trim() || 'Sticky Note',
        preview: truncateText(ann.text || '(empty note)'),
        color: ann.color || '#FEF08A',
        iconKind: 'note',
        createdAt,
        updatedAt,
        important: isImp || ann.noteType === 'important',
        sourceKind: 'annotation',
        sourceId: ann.id,
        annotationTool: ann.tool,
        normY: ann.y,
      });
    } else if (ann.tool === 'ink') {
      items.push({
        id: ann.id,
        section: 'drawings',
        pageNumber: ann.pageNumber,
        preview: `Freehand drawing (${ann.points?.length ?? 0} pts)`,
        color: ann.color || '#1E293B',
        iconKind: 'ink',
        createdAt,
        updatedAt,
        important: isImp,
        sourceKind: 'annotation',
        sourceId: ann.id,
        annotationTool: ann.tool,
        normY: ann.y,
      });
    } else if (ann.tool === 'chart') {
      items.push({
        id: ann.id,
        section: 'shapesStamps',
        pageNumber: ann.pageNumber,
        preview: truncateText(
          `Chart (${ann.chartData?.type ?? 'column'}): ${ann.chartData?.title || 'Untitled chart'}`
        ),
        color: ann.color || '#2563EB',
        iconKind: 'rect',
        createdAt,
        updatedAt,
        important: isImp,
        sourceKind: 'annotation',
        sourceId: ann.id,
        annotationTool: ann.tool,
        normY: ann.y,
      });
    } else if (ann.tool === 'hyperlink') {
      items.push({
        id: ann.id,
        section: 'textBoxes',
        pageNumber: ann.pageNumber,
        preview: truncateText(
          `Link: ${ann.text || ann.linkUrl || `Page ${ann.linkPageNumber ?? 1}`}`
        ),
        color: '#2563EB',
        iconKind: 'text',
        createdAt,
        updatedAt,
        important: isImp,
        sourceKind: 'annotation',
        sourceId: ann.id,
        annotationTool: ann.tool,
        normY: ann.y,
      });
    } else if (ann.tool === 'equation') {
      items.push({
        id: ann.id,
        section: 'textBoxes',
        pageNumber: ann.pageNumber,
        preview: truncateText(`Equation: ${ann.text || ann.equationLatex || ''}`),
        color: ann.color || '#1E293B',
        iconKind: 'text',
        createdAt,
        updatedAt,
        important: isImp,
        sourceKind: 'annotation',
        sourceId: ann.id,
        annotationTool: ann.tool,
        normY: ann.y,
      });
    } else if (
      ann.tool === 'rect' ||
      ann.tool === 'oval' ||
      ann.tool === 'line' ||
      ann.tool === 'arrow' ||
      ann.tool === 'triangle' ||
      ann.tool === 'diamond' ||
      ann.tool === 'callout' ||
      ann.tool === 'area' ||
      ann.tool === 'stamp' ||
      ann.tool === 'check' ||
      ann.tool === 'cross' ||
      ann.tool === 'dot'
    ) {
      const label =
        ann.tool === 'stamp'
          ? `Stamp: ${ann.stampKind ?? 'APPROVED'}`
          : `${ann.tool.charAt(0).toUpperCase() + ann.tool.slice(1)} shape`;
      items.push({
        id: ann.id,
        section: 'shapesStamps',
        pageNumber: ann.pageNumber,
        preview: label,
        color: ann.color || '#D93025',
        iconKind: ann.tool,
        createdAt,
        updatedAt,
        important: isImp,
        sourceKind: 'annotation',
        sourceId: ann.id,
        annotationTool: ann.tool,
        normY: ann.y,
      });
    } else if (ann.tool === 'image' || ann.tool === 'signature') {
      items.push({
        id: ann.id,
        section: 'imagesSignatures',
        pageNumber: ann.pageNumber,
        preview:
          ann.tool === 'signature'
            ? `Signature on page ${ann.pageNumber}`
            : `Inserted image on page ${ann.pageNumber}`,
        color: ann.color || '#1E293B',
        iconKind: ann.tool,
        createdAt,
        updatedAt,
        important: isImp,
        sourceKind: 'annotation',
        sourceId: ann.id,
        annotationTool: ann.tool,
        normY: ann.y,
      });
    }

    // Separate comment entry if a highlight/underline/strikethrough also carries a comment
    if (
      (ann.tool === 'highlight' ||
        ann.tool === 'underline' ||
        ann.tool === 'strikethrough') &&
      ann.comment &&
      ann.comment.trim().length > 0
    ) {
      const cId = `comment-${ann.id}`;
      items.push({
        id: cId,
        section: 'notesComments',
        pageNumber: ann.pageNumber,
        title: ann.title?.trim() || 'Highlight Comment',
        preview: truncateText(ann.comment),
        secondaryPreview: ann.selectedText
          ? truncateText(ann.selectedText, 50)
          : undefined,
        color: ann.color || '#FFE566',
        iconKind: 'comment',
        createdAt,
        updatedAt,
        important: Boolean(ann.important) || imp.has(cId),
        sourceKind: 'annotation-comment',
        sourceId: ann.id,
        annotationTool: ann.tool,
        normY: ann.y,
      });
    }
  }

  // Notebook-view sticky notes
  for (const sn of input.notebookStickies) {
    items.push({
      id: sn.id,
      section: 'notesComments',
      pageNumber: sn.pageNumber,
      title: sn.title?.trim() || 'Notebook Sticky',
      preview: truncateText(sn.text || '(empty note)'),
      color: sn.color || '#FEF08A',
      iconKind: 'note',
      createdAt: sn.createdAt || Date.now(),
      updatedAt: sn.updatedAt ?? sn.createdAt ?? Date.now(),
      important:
        Boolean(sn.important) || sn.noteType === 'important' || imp.has(sn.id),
      sourceKind: 'notebook-sticky',
      sourceId: sn.id,
      normY: sn.y,
    });
  }

  // Stylus Doodle strokes
  for (const st of input.stylusStrokes) {
    items.push({
      id: st.id,
      section: 'drawings',
      pageNumber: st.pageNumber,
      preview: `Stylus ${st.tool} stroke (${st.surface === 'notebook' ? 'Notebook' : 'PDF'})`,
      color: st.color || '#1E293B',
      iconKind: 'stylus',
      createdAt: st.createdAt || Date.now(),
      updatedAt: st.createdAt || Date.now(),
      important: imp.has(st.id),
      sourceKind: 'stylus',
      sourceId: st.id,
      normY: st.points[0]?.y,
    });
  }

  // Bookmarks & Flags
  const bmByPage = new Map<number, NotebookBookmark>();
  for (const bm of input.bookmarkItems ?? []) {
    bmByPage.set(bm.pageNumber, bm);
  }
  const allBmPages = Array.from(
    new Set([...input.bookmarks, ...(input.bookmarkItems ?? []).map((b) => b.pageNumber)])
  ).sort((a, b) => a - b);
  for (const bmPage of allBmPages) {
    const rich = bmByPage.get(bmPage);
    const id = `bookmark-p${bmPage}`;
    items.push({
      id,
      section: 'bookmarksFlags',
      pageNumber: bmPage,
      title: rich?.title || `Page ${bmPage}`,
      preview: rich?.note
        ? `${rich.title} — ${truncateText(rich.note, 52)}`
        : rich?.title && rich.title !== `Page ${bmPage}`
          ? `${rich.title} (${rich.category})`
          : `Bookmarked page ${bmPage}`,
      color: rich?.color || '#D93025',
      iconKind: 'bookmark',
      createdAt: rich?.createdAt ?? 0,
      updatedAt: rich?.updatedAt ?? 0,
      important: Boolean(rich?.starred) || imp.has(id),
      sourceKind: 'bookmark',
      sourceId: String(bmPage),
    });
  }

  // Form fills, watermarks & page mutations (rotate, delete, reorder, insert)
  const docNameLower = (input.docName ?? '').toLowerCase();
  for (const h of input.historyEntries ?? []) {
    const opLower = h.operation.toLowerCase();
    const isRelevantOp =
      opLower.includes('form') ||
      opLower.includes('watermark') ||
      opLower.includes('rotate') ||
      opLower.includes('delete') ||
      opLower.includes('reorder') ||
      opLower.includes('insert') ||
      opLower.includes('blank') ||
      opLower.includes('crop') ||
      opLower.includes('page number') ||
      opLower.includes('header') ||
      opLower.includes('bates');
    if (!isRelevantOp) continue;
    if (
      docNameLower &&
      h.sourceName.toLowerCase() !== docNameLower &&
      h.outputName.toLowerCase() !== docNameLower
    ) {
      continue;
    }
    const pageMatch = /page\s+(\d+)/i.exec(h.operation);
    const pageNum = pageMatch ? Number(pageMatch[1]) : 1;
    items.push({
      id: `hist-${h.id}`,
      section: 'formsPages',
      pageNumber: Math.max(1, pageNum),
      preview: truncateText(h.operation),
      color: '#475569',
      iconKind: 'page-change',
      createdAt: h.createdAt,
      updatedAt: h.createdAt,
      important: imp.has(`hist-${h.id}`),
      sourceKind: 'history',
      sourceId: h.id,
    });
  }

  return items;
}

export interface ChangesFilterOptions {
  search: string;
  section: 'all' | ChangeSectionId;
  color: string; // 'all' or hex
  onlyCurrentPage: boolean;
  currentPage: number;
  minPage?: number;
  maxPage?: number;
  timeFilter: 'all' | 'today' | 'lastEdit';
  sortBy: 'page' | 'newest' | 'type';
}

export function filterAndSortChanges(
  items: ChangeItem[],
  opts: ChangesFilterOptions
): ChangeItem[] {
  const q = opts.search.trim().toLowerCase();
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const todayMs = startOfToday.getTime();
  const latestTimestamp = items.reduce(
    (max, it) => Math.max(max, it.updatedAt),
    0
  );

  const filtered = items.filter((item) => {
    if (opts.onlyCurrentPage && item.pageNumber !== opts.currentPage) {
      return false;
    }
    if (opts.section !== 'all' && item.section !== opts.section) {
      return false;
    }
    if (
      opts.color !== 'all' &&
      item.color.toLowerCase() !== opts.color.toLowerCase()
    ) {
      return false;
    }
    if (opts.minPage && item.pageNumber < opts.minPage) return false;
    if (opts.maxPage && item.pageNumber > opts.maxPage) return false;
    if (opts.timeFilter === 'today' && item.updatedAt > 0 && item.updatedAt < todayMs) {
      return false;
    }
    if (
      opts.timeFilter === 'lastEdit' &&
      latestTimestamp > 0 &&
      item.updatedAt < latestTimestamp - 5 * 60 * 1000
    ) {
      return false;
    }
    if (q) {
      const hay = `${item.title ?? ''} ${item.preview} ${item.secondaryPreview ?? ''} p.${item.pageNumber} page ${item.pageNumber} ${labelForColorHex(item.color)} ${item.section}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sectionOrder = new Map(CHANGE_SECTIONS.map((s) => [s.id, s.order]));

  return filtered.sort((a, b) => {
    if (opts.sortBy === 'newest') {
      return b.updatedAt - a.updatedAt;
    }
    if (opts.sortBy === 'type') {
      const oa = sectionOrder.get(a.section) ?? 99;
      const ob = sectionOrder.get(b.section) ?? 99;
      if (oa !== ob) return oa - ob;
      return a.pageNumber - b.pageNumber;
    }
    if (a.pageNumber !== b.pageNumber) return a.pageNumber - b.pageNumber;
    return b.updatedAt - a.updatedAt;
  });
}

export function getRecentChangesTimeline(
  items: ChangeItem[],
  limit = 6
): ChangeItem[] {
  return [...items]
    .filter((i) => i.updatedAt > 0)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, limit);
}

export function exportChangesToMarkdown(
  docName: string,
  items: ChangeItem[]
): string {
  const lines: string[] = [
    `# Change Summary — ${docName}`,
    '',
    `Exported: ${new Date().toLocaleString()} | Total changes: ${items.length}`,
    '',
  ];

  for (const sec of CHANGE_SECTIONS) {
    const secItems = items
      .filter((i) => i.section === sec.id)
      .sort((a, b) => a.pageNumber - b.pageNumber);
    if (secItems.length === 0) continue;
    lines.push(`## ${sec.label} (${secItems.length})`);
    lines.push('');
    for (const it of secItems) {
      const ts = it.updatedAt
        ? new Date(it.updatedAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })
        : '';
      const star = it.important ? ' ★' : '';
      const titlePart = it.title ? `**${it.title}**: ` : '';
      const colorPart =
        sec.id === 'highlights' ? ` [${labelForColorHex(it.color)}]` : '';
      lines.push(
        `- **Page ${it.pageNumber}**${colorPart}${star}: ${titlePart}${it.preview}${ts ? ` _(${ts})_` : ''}`
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}

function asciiSafe(text: string): string {
  return text.replace(/[^\x20-\x7E\n]/g, (ch) => {
    if (ch === '→') return '->';
    if (ch === '—' || ch === '–') return '-';
    if (ch === '“' || ch === '”') return '"';
    if (ch === '‘' || ch === '’') return "'";
    if (ch === '★') return '*';
    if (ch === '…') return '...';
    return '?';
  });
}

export async function exportChangesToPdf(
  docName: string,
  items: ChangeItem[]
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;

  let page = pdf.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = pdf.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  const wrap = (text: string, size: number): string[] => {
    const words = asciiSafe(text).split(/\s+/).filter(Boolean);
    if (words.length === 0) return [''];
    const out: string[] = [];
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
      const next = `${cur} ${words[i]}`;
      if (fontRegular.widthOfTextAtSize(next, size) <= maxWidth) {
        cur = next;
      } else {
        out.push(cur);
        cur = words[i];
      }
    }
    out.push(cur);
    return out;
  };

  page.drawText(asciiSafe(`Change Summary: ${docName}`), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.11, 0.16),
  });
  y -= 20;
  page.drawText(
    asciiSafe(
      `Exported ${new Date().toLocaleDateString()} | ${items.length} total changes`
    ),
    {
      x: margin,
      y,
      size: 9.5,
      font: fontRegular,
      color: rgb(0.38, 0.42, 0.48),
    }
  );
  y -= 20;

  for (const sec of CHANGE_SECTIONS) {
    const secItems = items
      .filter((i) => i.section === sec.id)
      .sort((a, b) => a.pageNumber - b.pageNumber);
    if (secItems.length === 0) continue;

    ensureSpace(26);
    page.drawText(asciiSafe(`${sec.label} (${secItems.length})`), {
      x: margin,
      y,
      size: 12,
      font: fontBold,
      color: rgb(0.12, 0.16, 0.24),
    });
    y -= 16;

    for (const it of secItems) {
      const prefix = `p.${it.pageNumber}${sec.id === 'highlights' ? ` [${labelForColorHex(it.color)}]` : ''}: ${it.title ? `${it.title} - ` : ''}${it.preview}`;
      const lines = wrap(prefix, 9.5);
      ensureSpace(lines.length * 13 + 4);
      for (const ln of lines) {
        page.drawText(ln, {
          x: margin + 8,
          y,
          size: 9.5,
          font: fontRegular,
          color: rgb(0.18, 0.22, 0.28),
        });
        y -= 13;
      }
    }
    y -= 8;
  }

  return pdf.save();
}
