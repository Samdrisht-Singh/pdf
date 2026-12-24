import {PDFDocument, StandardFonts, rgb} from '@cantoo/pdf-lib';
import type {
  NotebookFontFamily,
  NotebookStickyNote,
  PdfAnnotation,
  ReadingFilter,
  StickyNotePaperStyle,
  StickyNoteTemplate,
  StickyNoteType,
  StickyRichSegment,
  StickyZoomRect,
} from '../types/document';

export interface StickyColorPreset {
  id: string;
  label: string;
  bg: string;
  border: string;
  darkBg: string;
  darkBorder: string;
  text: string;
  darkText: string;
}

export const STICKY_COLOR_PRESETS: StickyColorPreset[] = [
  {
    id: 'yellow',
    label: 'Classic Yellow',
    bg: '#FEF08A',
    border: '#EAB308',
    darkBg: '#3D3516',
    darkBorder: '#CA8A04',
    text: '#1E293B',
    darkText: '#FEF9C3',
  },
  {
    id: 'amber',
    label: 'Warm Amber',
    bg: '#FDE68A',
    border: '#D97706',
    darkBg: '#422B12',
    darkBorder: '#F59E0B',
    text: '#451A03',
    darkText: '#FEF3C7',
  },
  {
    id: 'mint',
    label: 'Mint Green',
    bg: '#DCFCE7',
    border: '#22C55E',
    darkBg: '#143322',
    darkBorder: '#16A34A',
    text: '#14532D',
    darkText: '#DCFCE7',
  },
  {
    id: 'teal',
    label: 'Soft Teal',
    bg: '#CCFBF1',
    border: '#14B8A6',
    darkBg: '#133534',
    darkBorder: '#2DD4BF',
    text: '#134E4A',
    darkText: '#CCFBF1',
  },
  {
    id: 'sky',
    label: 'Sky Blue',
    bg: '#DBEAFE',
    border: '#3B82F6',
    darkBg: '#172542',
    darkBorder: '#3B82F6',
    text: '#1E3A8A',
    darkText: '#DBEAFE',
  },
  {
    id: 'rose',
    label: 'Soft Pink',
    bg: '#FCE7F3',
    border: '#EC4899',
    darkBg: '#3D182C',
    darkBorder: '#DB2777',
    text: '#831843',
    darkText: '#FCE7F3',
  },
  {
    id: 'coral',
    label: 'Coral Red',
    bg: '#FEE2E2',
    border: '#EF4444',
    darkBg: '#3F1818',
    darkBorder: '#F87171',
    text: '#7F1D1D',
    darkText: '#FEE2E2',
  },
  {
    id: 'lavender',
    label: 'Lavender',
    bg: '#EDE9FE',
    border: '#8B5CF6',
    darkBg: '#271B42',
    darkBorder: '#7C3AED',
    text: '#4C1D95',
    darkText: '#EDE9FE',
  },
  {
    id: 'peach',
    label: 'Warm Peach',
    bg: '#FFEDD5',
    border: '#F97316',
    darkBg: '#3E2212',
    darkBorder: '#EA580C',
    text: '#7C2D12',
    darkText: '#FFEDD5',
  },
  {
    id: 'ivory',
    label: 'Ivory Paper',
    bg: '#F8F5EE',
    border: '#94A3B8',
    darkBg: '#252A36',
    darkBorder: '#64748B',
    text: '#1E293B',
    darkText: '#F1F5F9',
  },
  // High-visibility Neon Study Presets
  {
    id: 'neon-yellow',
    label: 'Neon Yellow',
    bg: '#FEFF6E',
    border: '#EAB308',
    darkBg: '#4A4910',
    darkBorder: '#FACC15',
    text: '#1C1917',
    darkText: '#FEF9C3',
  },
  {
    id: 'neon-pink',
    label: 'Neon Pink',
    bg: '#FF8AD8',
    border: '#DB2777',
    darkBg: '#4B1438',
    darkBorder: '#F472B6',
    text: '#3B0726',
    darkText: '#FCE7F3',
  },
  {
    id: 'neon-blue',
    label: 'Neon Blue',
    bg: '#7DD3FC',
    border: '#0284C7',
    darkBg: '#0E2D45',
    darkBorder: '#38BDF8',
    text: '#082F49',
    darkText: '#E0F2FE',
  },
  {
    id: 'neon-green',
    label: 'Neon Green',
    bg: '#86EFAC',
    border: '#16A34A',
    darkBg: '#123822',
    darkBorder: '#4ADE80',
    text: '#052E16',
    darkText: '#DCFCE7',
  },
  {
    id: 'neon-purple',
    label: 'Neon Purple',
    bg: '#D8B4FE',
    border: '#9333EA',
    darkBg: '#2E1848',
    darkBorder: '#C084FC',
    text: '#3B0764',
    darkText: '#F3E8FF',
  },
  {
    id: 'neon-orange',
    label: 'Neon Orange',
    bg: '#FDBA74',
    border: '#EA580C',
    darkBg: '#4A220D',
    darkBorder: '#FB923C',
    text: '#431407',
    darkText: '#FFEDD5',
  },
];

export const STICKY_PASTEL_PRESETS = STICKY_COLOR_PRESETS.filter(
  (p) => !p.id.startsWith('neon-')
);
export const STICKY_NEON_PRESETS = STICKY_COLOR_PRESETS.filter((p) =>
  p.id.startsWith('neon-')
);

export const STICKY_PAPER_STYLES: Array<{
  id: StickyNotePaperStyle;
  label: string;
}> = [
  {id: 'classic', label: 'Classic'},
  {id: 'lined', label: 'Lined'},
  {id: 'grid', label: 'Grid'},
  {id: 'torn', label: 'Torn Edge'},
  {id: 'tape', label: 'Tape on Top'},
  {id: 'index', label: 'Index Card'},
];

export const STICKY_NOTE_TYPES: Array<{
  id: StickyNoteType;
  label: string;
  badgeColor: string;
}> = [
  {id: 'general', label: 'Note', badgeColor: '#64748B'},
  {id: 'important', label: 'Important', badgeColor: '#DC2626'},
  {id: 'doubt', label: 'Doubt', badgeColor: '#D97706'},
  {id: 'revise', label: 'Revise', badgeColor: '#2563EB'},
  {id: 'example', label: 'Example', badgeColor: '#16A34A'},
  {id: 'exam', label: 'Exam', badgeColor: '#7C3AED'},
];

export const STICKY_NOTE_TEMPLATES: Record<
  StickyNoteTemplate,
  {label: string; title: string; body: string; noteType: StickyNoteType}
> = {
  definition: {
    label: 'Definition',
    title: 'Definition',
    body: '**Term:** \n**Meaning:** \n- Key point: ',
    noteType: 'important',
  },
  formula: {
    label: 'Formula',
    title: 'Formula',
    body: '**Formula:** \n**Variables:** \n- Where: ',
    noteType: 'exam',
  },
  qa: {
    label: 'Q & A',
    title: 'Q & A',
    body: '**Q:** \n**A:** \n- [ ] Reviewed',
    noteType: 'revise',
  },
  proscons: {
    label: 'Pros & Cons',
    title: 'Pros & Cons',
    body: '**Pros:**\n- \n**Cons:**\n- ',
    noteType: 'example',
  },
};

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

export function resolveStickyPalette(
  colorHex: string | undefined,
  readingFilter: ReadingFilter
): {bg: string; border: string; text: string} {
  const normalized = (colorHex || STICKY_COLOR_PRESETS[0].bg).toLowerCase();
  const match = STICKY_COLOR_PRESETS.find(
    (p) =>
      p.bg.toLowerCase() === normalized ||
      p.darkBg.toLowerCase() === normalized ||
      p.border.toLowerCase() === normalized
  );
  if (match) {
    if (readingFilter === 'dark') {
      return {
        bg: match.darkBg,
        border: match.darkBorder,
        text: match.darkText,
      };
    }
    if (readingFilter === 'sepia') {
      return {
        bg: match.id === 'yellow' ? '#FAF0CA' : match.bg,
        border: match.border,
        text: '#2B2118',
      };
    }
    return {
      bg: match.bg,
      border: match.border,
      text: match.text,
    };
  }

  // Support ANY custom hex colour picked by the user with automatic contrast!
  const rgb = parseHexRgb(normalized);
  if (rgb) {
    const [r, g, b] = rgb;
    if (readingFilter === 'dark') {
      // Blend toward a deep readable dark card tinted with the user's chosen hue
      const darkBg = rgbToHex(r * 0.28 + 16, g * 0.28 + 18, b * 0.28 + 24);
      const darkBorder = rgbToHex(
        Math.min(255, r * 0.8 + 40),
        Math.min(255, g * 0.8 + 40),
        Math.min(255, b * 0.8 + 40)
      );
      return {bg: darkBg, border: darkBorder, text: '#F8FAFC'};
    }
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const border = rgbToHex(r * 0.72, g * 0.72, b * 0.72);
    const text = luminance > 0.55 ? '#1E293B' : '#F8FAFC';
    return {bg: rgbToHex(r, g, b), border, text};
  }

  const preset = STICKY_COLOR_PRESETS[0];
  if (readingFilter === 'dark') {
    return {bg: preset.darkBg, border: preset.darkBorder, text: preset.darkText};
  }
  return {bg: preset.bg, border: preset.border, text: preset.text};
}

/**
 * Places a new sticky note beside the anchor spot (in the right/left margin)
 * so it never covers highlighted or page text by default.
 */
export function computeMarginStickyPosition(
  anchorX: number,
  anchorY: number,
  existingCountOnPage: number
): {x: number; y: number} {
  const offset = (existingCountOnPage % 5) * 0.045;
  // Prefer right margin if anchor is on left/center, else left margin
  const x = anchorX <= 0.65 ? 0.72 : 0.03;
  const y = Math.max(0.04, Math.min(0.84, anchorY + offset));
  return {x, y};
}

export function zoomBucketKey(zoom: number): string {
  const rounded = Math.round(zoom * 100);
  return `${rounded}`;
}

export function getStickyRectForZoom(
  item: {
    x: number;
    y: number;
    w?: number;
    h?: number;
    zoomPositions?: Record<string, StickyZoomRect>;
  },
  zoom: number
): {x: number; y: number; w: number; h: number} {
  const key = zoomBucketKey(zoom);
  const saved = item.zoomPositions?.[key];
  return {
    x: saved?.x ?? item.x,
    y: saved?.y ?? item.y,
    w: saved?.w ?? (item.w && item.w > 0.05 ? item.w : 0.24),
    h: saved?.h ?? (item.h && item.h > 0.05 ? item.h : 0.16),
  };
}

export function buildZoomRectPatch(
  existingZoomPositions: Record<string, StickyZoomRect> | undefined,
  zoom: number,
  rect: StickyZoomRect
): Record<string, StickyZoomRect> {
  return {
    ...(existingZoomPositions ?? {}),
    [zoomBucketKey(zoom)]: rect,
  };
}

export const STICKY_SIZE_PRESETS = [
  {id: 'sm', label: 'S', px: 11},
  {id: 'md', label: 'M', px: 14},
  {id: 'lg', label: 'L', px: 18},
  {id: 'xl', label: 'XL', px: 24},
] as const;

export function clampStickyFontSizePx(val: number | undefined | null): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 14;
  return Math.max(8, Math.min(72, Math.round(val)));
}

export function resolveStickyFontSizePx(note: {
  stickyFontSizePx?: number;
  stickyFontSize?: 'sm' | 'md' | 'lg';
}): number {
  if (typeof note.stickyFontSizePx === 'number' && Number.isFinite(note.stickyFontSizePx)) {
    return clampStickyFontSizePx(note.stickyFontSizePx);
  }
  if (note.stickyFontSize === 'sm') return 11;
  if (note.stickyFontSize === 'lg') return 18;
  return 14;
}

export function computeFitStickyFontSizePx(
  text: string,
  boxWidthPx: number,
  bodyHeightPx: number,
  lineHeight: number,
  preferredPx: number
): number {
  const safeW = Math.max(120, boxWidthPx - 18);
  const safeH = Math.max(48, bodyHeightPx - 8);
  const safeLh = Math.max(1.1, Math.min(2.0, lineHeight || 1.4));
  const cleanText = (text || 'Sample').trim() || 'Sample';
  const paragraphs = cleanText.split('\n');
  for (let size = 72; size >= 8; size -= 1) {
    const avgCharW = size * 0.56;
    const charsPerLine = Math.max(4, Math.floor(safeW / avgCharW));
    let totalLines = 0;
    for (const p of paragraphs) {
      totalLines += Math.max(1, Math.ceil(Math.max(1, p.length) / charsPerLine));
    }
    if (totalLines * size * safeLh <= safeH && size <= Math.max(preferredPx, 72)) {
      return Math.max(8, Math.min(72, size));
    }
  }
  return 8;
}

export interface StickySegmentBaseStyle {
  bold?: boolean;
  italic?: boolean;
  color?: string;
  fontSizePx?: number;
  fontFamily?: NotebookFontFamily;
}

function segmentsEqual(a: StickySegmentBaseStyle, b: StickySegmentBaseStyle): boolean {
  return (
    Boolean(a.bold) === Boolean(b.bold) &&
    Boolean(a.italic) === Boolean(b.italic) &&
    (a.color ?? '') === (b.color ?? '') &&
    (a.fontSizePx ?? 0) === (b.fontSizePx ?? 0) &&
    (a.fontFamily ?? '') === (b.fontFamily ?? '')
  );
}

export function normalizeStickyRichSegments(
  text: string,
  segments: StickyRichSegment[] | undefined,
  base: StickySegmentBaseStyle
): StickyRichSegment[] {
  if (!text) return [];
  const raw: StickyRichSegment[] =
    segments && segments.length > 0 && segments.map((s) => s.text).join('') === text
      ? segments
      : [{text, ...base}];
  const merged: StickyRichSegment[] = [];
  for (const seg of raw) {
    if (!seg.text) continue;
    const normalized: StickyRichSegment = {
      text: seg.text,
      ...(seg.bold ? {bold: true} : {}),
      ...(seg.italic ? {italic: true} : {}),
      ...(seg.color ? {color: seg.color} : {}),
      ...(typeof seg.fontSizePx === 'number'
        ? {fontSizePx: clampStickyFontSizePx(seg.fontSizePx)}
        : {}),
      ...(seg.fontFamily ? {fontFamily: seg.fontFamily} : {}),
    };
    const prev = merged[merged.length - 1];
    if (prev && segmentsEqual(prev, normalized)) {
      prev.text += normalized.text;
    } else {
      merged.push(normalized);
    }
  }
  return merged;
}

export function applyPatchToStickySegments(
  text: string,
  existingSegments: StickyRichSegment[] | undefined,
  start: number,
  end: number,
  patch: Partial<StickySegmentBaseStyle>,
  base: StickySegmentBaseStyle
): StickyRichSegment[] {
  if (!text) return [];
  const sIdx = Math.max(0, Math.min(text.length, Math.min(start, end)));
  const eIdx = Math.max(sIdx, Math.min(text.length, Math.max(start, end)));
  const baseSegs = normalizeStickyRichSegments(text, existingSegments, base);
  if (sIdx === eIdx) return baseSegs;

  const out: StickyRichSegment[] = [];
  let cursor = 0;
  for (const seg of baseSegs) {
    const segStart = cursor;
    const segEnd = cursor + seg.text.length;
    cursor = segEnd;
    if (segEnd <= sIdx || segStart >= eIdx) {
      out.push({...seg});
      continue;
    }
    if (segStart < sIdx) {
      out.push({...seg, text: seg.text.slice(0, sIdx - segStart)});
    }
    const midFrom = Math.max(0, sIdx - segStart);
    const midTo = Math.min(seg.text.length, eIdx - segStart);
    if (midTo > midFrom) {
      out.push({
        ...seg,
        ...patch,
        text: seg.text.slice(midFrom, midTo),
      });
    }
    if (segEnd > eIdx) {
      out.push({...seg, text: seg.text.slice(eIdx - segStart)});
    }
  }
  return normalizeStickyRichSegments(text, out, base);
}

export function syncStickySegmentsOnTextChange(
  prevText: string,
  nextText: string,
  prevSegments: StickyRichSegment[] | undefined,
  base: StickySegmentBaseStyle
): StickyRichSegment[] | undefined {
  if (!prevSegments || prevSegments.length === 0) return undefined;
  const full = normalizeStickyRichSegments(prevText, prevSegments, base);
  if (full.length === 0) return undefined;
  if (!nextText) return [];

  let prefixLen = 0;
  const minLen = Math.min(prevText.length, nextText.length);
  while (prefixLen < minLen && prevText[prefixLen] === nextText[prefixLen]) {
    prefixLen += 1;
  }
  let suffixLen = 0;
  while (
    suffixLen < minLen - prefixLen &&
    prevText[prevText.length - 1 - suffixLen] ===
      nextText[nextText.length - 1 - suffixLen]
  ) {
    suffixLen += 1;
  }

  // Extract styles for [0..prefixLen) and [prevText.length - suffixLen .. prevText.length)
  const out: StickyRichSegment[] = [];
  const prevEndKeepStart = prevText.length - suffixLen;
  let cursor = 0;
  let insertStyle: StickySegmentBaseStyle = {...base};

  for (const seg of full) {
    const segStart = cursor;
    const segEnd = cursor + seg.text.length;
    cursor = segEnd;
    if (prefixLen > 0 && prefixLen - 1 >= segStart && prefixLen - 1 < segEnd) {
      insertStyle = {
        bold: seg.bold,
        italic: seg.italic,
        color: seg.color,
        fontSizePx: seg.fontSizePx,
        fontFamily: seg.fontFamily,
      };
    }
    if (segStart < prefixLen) {
      const sliceEnd = Math.min(segEnd, prefixLen) - segStart;
      if (sliceEnd > 0) {
        out.push({...seg, text: seg.text.slice(0, sliceEnd)});
      }
    }
  }

  const insertedText = nextText.slice(prefixLen, nextText.length - suffixLen);
  if (insertedText.length > 0) {
    out.push({...insertStyle, text: insertedText});
  }

  if (suffixLen > 0) {
    cursor = 0;
    for (const seg of full) {
      const segStart = cursor;
      const segEnd = cursor + seg.text.length;
      cursor = segEnd;
      if (segEnd > prevEndKeepStart) {
        const from = Math.max(0, prevEndKeepStart - segStart);
        out.push({...seg, text: seg.text.slice(from)});
      }
    }
  }

  return normalizeStickyRichSegments(nextText, out, base);
}

export interface UnifiedNoteCommentItem {
  kind: 'pdf-note' | 'pdf-comment' | 'notebook-note';
  id: string;
  pageNumber: number;
  title: string;
  body: string;
  selectedText?: string;
  color: string;
  noteType: StickyNoteType;
  tags: string[];
  resolved: boolean;
  pinnedEveryPage: boolean;
  createdAt: number;
  updatedAt: number;
  sourceAnnotation?: PdfAnnotation;
  sourceNotebookNote?: NotebookStickyNote;
}

export function collectNotesAndComments(
  annotations: PdfAnnotation[],
  notebookStickies: NotebookStickyNote[] = []
): UnifiedNoteCommentItem[] {
  const items: UnifiedNoteCommentItem[] = [];

  for (const ann of annotations) {
    if (ann.tool === 'note') {
      items.push({
        kind: 'pdf-note',
        id: ann.id,
        pageNumber: ann.pageNumber,
        title: ann.title?.trim() || 'Sticky Note',
        body: ann.text ?? '',
        selectedText: ann.selectedText,
        color: ann.color || '#FEF08A',
        noteType: ann.noteType || 'general',
        tags: ann.tags ?? [],
        resolved: Boolean(ann.resolved),
        pinnedEveryPage: Boolean(ann.pinnedEveryPage),
        createdAt: ann.createdAt,
        updatedAt: ann.updatedAt ?? ann.createdAt,
        sourceAnnotation: ann,
      });
    } else if (ann.comment && ann.comment.trim().length > 0) {
      items.push({
        kind: 'pdf-comment',
        id: ann.id,
        pageNumber: ann.pageNumber,
        title: ann.title?.trim() || `Comment (${ann.tool})`,
        body: ann.comment,
        selectedText: ann.selectedText,
        color: ann.color || '#FFE566',
        noteType: ann.noteType || 'general',
        tags: ann.tags ?? [],
        resolved: Boolean(ann.resolved),
        pinnedEveryPage: false,
        createdAt: ann.createdAt,
        updatedAt: ann.updatedAt ?? ann.createdAt,
        sourceAnnotation: ann,
      });
    }
  }

  for (const sn of notebookStickies) {
    items.push({
      kind: 'notebook-note',
      id: sn.id,
      pageNumber: sn.pageNumber,
      title: sn.title?.trim() || 'Notebook Note',
      body: sn.text ?? '',
      selectedText: sn.anchorPoint?.textSnippet,
      color: sn.color || '#FEF08A',
      noteType: sn.noteType || 'general',
      tags: sn.tags ?? [],
      resolved: Boolean(sn.resolved),
      pinnedEveryPage: Boolean(sn.pinnedEveryPage),
      createdAt: sn.createdAt,
      updatedAt: sn.updatedAt ?? sn.createdAt,
      sourceNotebookNote: sn,
    });
  }

  return items;
}

export interface NotesFilterOptions {
  search: string;
  color: string; // 'all' or hex
  noteType: 'all' | StickyNoteType;
  pageFilter: 'all' | 'current';
  currentPage: number;
  status: 'all' | 'open' | 'resolved';
  sortBy: 'page' | 'date-desc' | 'date-asc';
}

export function filterAndSortNotesComments(
  items: UnifiedNoteCommentItem[],
  opts: NotesFilterOptions
): UnifiedNoteCommentItem[] {
  const q = opts.search.trim().toLowerCase();
  const filtered = items.filter((item) => {
    if (opts.pageFilter === 'current' && item.pageNumber !== opts.currentPage) {
      return false;
    }
    if (opts.noteType !== 'all' && item.noteType !== opts.noteType) {
      return false;
    }
    if (opts.status === 'open' && item.resolved) return false;
    if (opts.status === 'resolved' && !item.resolved) return false;
    if (
      opts.color !== 'all' &&
      item.color.toLowerCase() !== opts.color.toLowerCase()
    ) {
      return false;
    }
    if (q) {
      const hay = `${item.title} ${item.body} ${item.selectedText ?? ''} ${item.tags.join(' ')} p.${item.pageNumber}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (opts.sortBy === 'page') {
      if (a.pageNumber !== b.pageNumber) return a.pageNumber - b.pageNumber;
      return b.updatedAt - a.updatedAt;
    }
    if (opts.sortBy === 'date-asc') {
      return a.updatedAt - b.updatedAt;
    }
    return b.updatedAt - a.updatedAt;
  });
}

export function exportNotesToMarkdown(
  docName: string,
  items: UnifiedNoteCommentItem[]
): string {
  const lines: string[] = [
    `# Notes & Comments — ${docName}`,
    '',
    `Exported: ${new Date().toLocaleString()} | Total: ${items.length}`,
    '',
  ];

  const sorted = [...items].sort((a, b) => a.pageNumber - b.pageNumber);
  for (const item of sorted) {
    const status = item.resolved ? '[Resolved]' : '[Open]';
    const typeLabel =
      STICKY_NOTE_TYPES.find((t) => t.id === item.noteType)?.label ?? 'Note';
    lines.push(
      `## Page ${item.pageNumber} — ${item.title} (${typeLabel}) ${status}`
    );
    if (item.tags.length > 0) {
      lines.push(`Tags: ${item.tags.map((t) => `#${t}`).join(' ')}`);
    }
    if (item.selectedText) {
      lines.push(`> "${item.selectedText}"`);
    }
    lines.push('');
    lines.push(item.body || '_(empty)_');
    lines.push('');
    lines.push(
      `Created: ${new Date(item.createdAt).toLocaleString()} | Edited: ${new Date(item.updatedAt).toLocaleString()}`
    );
    lines.push('');
  }
  return lines.join('\n');
}

function asciiSafe(text: string): string {
  return text.replace(/[^\x20-\x7E\n]/g, (ch) => {
    if (ch === '—' || ch === '–') return '-';
    if (ch === '“' || ch === '”') return '"';
    if (ch === '‘' || ch === '’') return "'";
    if (ch === '•') return '*';
    return '?';
  });
}

export async function exportNotesToPdf(
  docName: string,
  items: UnifiedNoteCommentItem[]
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

  const wrapLines = (text: string, size: number, bold = false): string[] => {
    const font = bold ? fontBold : fontRegular;
    const out: string[] = [];
    for (const para of asciiSafe(text).split('\n')) {
      const words = para.split(/\s+/).filter(Boolean);
      if (words.length === 0) {
        out.push('');
        continue;
      }
      let cur = words[0];
      for (let i = 1; i < words.length; i++) {
        const next = `${cur} ${words[i]}`;
        if (font.widthOfTextAtSize(next, size) <= maxWidth) {
          cur = next;
        } else {
          out.push(cur);
          cur = words[i];
        }
      }
      out.push(cur);
    }
    return out;
  };

  page.drawText(asciiSafe(`Notes & Comments: ${docName}`), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.08, 0.11, 0.16),
  });
  y -= 22;
  page.drawText(
    asciiSafe(`Exported ${new Date().toLocaleDateString()} | ${items.length} items`),
    {
      x: margin,
      y,
      size: 9.5,
      font: fontRegular,
      color: rgb(0.38, 0.42, 0.48),
    }
  );
  y -= 20;

  const sorted = [...items].sort((a, b) => a.pageNumber - b.pageNumber);
  for (const item of sorted) {
    const status = item.resolved ? '[Resolved]' : '[Open]';
    const header = `p.${item.pageNumber} | ${item.title} (${item.noteType}) ${status}`;
    const bodyLines = wrapLines(item.body || '(empty)', 10);
    const quoteLines = item.selectedText
      ? wrapLines(`"${item.selectedText}"`, 9)
      : [];

    ensureSpace(34 + (bodyLines.length + quoteLines.length) * 14);

    page.drawText(asciiSafe(header), {
      x: margin,
      y,
      size: 11,
      font: fontBold,
      color: rgb(0.12, 0.16, 0.24),
    });
    y -= 15;

    for (const ql of quoteLines) {
      ensureSpace(14);
      page.drawText(ql, {
        x: margin + 8,
        y,
        size: 9,
        font: fontRegular,
        color: rgb(0.35, 0.4, 0.48),
      });
      y -= 13;
    }

    for (const bl of bodyLines) {
      ensureSpace(14);
      page.drawText(bl, {
        x: margin,
        y,
        size: 10,
        font: fontRegular,
        color: rgb(0.15, 0.18, 0.24),
      });
      y -= 14;
    }

    if (item.tags.length > 0) {
      ensureSpace(14);
      page.drawText(asciiSafe(`Tags: ${item.tags.join(', ')}`), {
        x: margin,
        y,
        size: 8.5,
        font: fontRegular,
        color: rgb(0.4, 0.45, 0.52),
      });
      y -= 13;
    }

    y -= 8;
  }

  return pdf.save();
}
