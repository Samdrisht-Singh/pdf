/**
 * Offline Block Note Editor Engine (Run 4 — ₹0, pure TypeScript).
 *
 * Covers:
 *   - Slash `/` command catalog & fuzzy/prefix filtering
 *   - Block creation, reordering, duplication, type conversion, deletion
 *   - Auto-indexed Table of Contents from H1 / H2 / H3 blocks
 *   - Toggle blocks "Collapse all / Expand all (Quiz mode)"
 *   - Inline active-recall token parser: `{{answer}}` clozes, `[[p.N]]` page links,
 *     `**bold**`, `==highlight==`, and `` `inline code` ``
 *   - 6 Callout presets (Definition, Formula/Theorem, Exam Important, Mistake/Trap,
 *     Worked Example, Summary) with Light, Dark, Notebook, and Vector PDF palettes
 */
import {createDefaultChart} from './chartEngine';
import {createDefaultDiagram} from './diagramEngine';
import {createEmptyTable} from './tableFormulaEngine';
import type {
  CalloutKind,
  CodeLanguage,
  NoteBlock,
  NoteBlockType,
} from '../types/document';

export interface CalloutPreset {
  kind: CalloutKind;
  label: string;
  shortTag: string;
  /** Soft surface & border classes readable across Light, Dark, and Notebook themes */
  surfaceClass: string;
  borderClass: string;
  titleClass: string;
  iconBgClass: string;
  /** RGB tuples (0..1) for crisp vector PDF export */
  pdfBgRgb: [number, number, number];
  pdfBorderRgb: [number, number, number];
  pdfAccentRgb: [number, number, number];
  pdfBadgeGlyph: string;
}

export const CALLOUT_PRESETS: Record<CalloutKind, CalloutPreset> = {
  definition: {
    kind: 'definition',
    label: 'Definition',
    shortTag: 'DEF',
    surfaceClass: 'bg-[#EFF6FF]/90 dark:bg-[#172554]/45',
    borderClass: 'border-[#BFDBFE] dark:border-[#1E40AF]/70',
    titleClass: 'text-[#1D4ED8] dark:text-[#93C5FD]',
    iconBgClass: 'bg-[#DBEAFE] dark:bg-[#1E3A8A]/70 text-[#1D4ED8] dark:text-[#BFDBFE]',
    pdfBgRgb: [0.94, 0.97, 1.0],
    pdfBorderRgb: [0.68, 0.82, 0.98],
    pdfAccentRgb: [0.11, 0.31, 0.85],
    pdfBadgeGlyph: 'D',
  },
  formula: {
    kind: 'formula',
    label: 'Formula / Theorem',
    shortTag: 'EQ',
    surfaceClass: 'bg-[#F5F3FF]/90 dark:bg-[#2E1065]/45',
    borderClass: 'border-[#DDD6FE] dark:border-[#5B21B6]/70',
    titleClass: 'text-[#6D28D9] dark:text-[#C4B5FD]',
    iconBgClass: 'bg-[#EDE9FE] dark:bg-[#4C1D95]/70 text-[#6D28D9] dark:text-[#DDD6FE]',
    pdfBgRgb: [0.96, 0.95, 1.0],
    pdfBorderRgb: [0.81, 0.77, 0.97],
    pdfAccentRgb: [0.43, 0.16, 0.85],
    pdfBadgeGlyph: 'F',
  },
  exam: {
    kind: 'exam',
    label: 'Exam Important',
    shortTag: 'IMP',
    surfaceClass: 'bg-[#FFFBEB]/95 dark:bg-[#451A03]/45',
    borderClass: 'border-[#FDE68A] dark:border-[#B45309]/70',
    titleClass: 'text-[#B45309] dark:text-[#FCD34D]',
    iconBgClass: 'bg-[#FEF3C7] dark:bg-[#78350F]/70 text-[#B45309] dark:text-[#FDE68A]',
    pdfBgRgb: [1.0, 0.98, 0.92],
    pdfBorderRgb: [0.97, 0.84, 0.45],
    pdfAccentRgb: [0.71, 0.33, 0.04],
    pdfBadgeGlyph: '!',
  },
  mistake: {
    kind: 'mistake',
    label: 'Mistake / Trap',
    shortTag: 'TRAP',
    surfaceClass: 'bg-[#FEF2F2]/95 dark:bg-[#450A0A]/45',
    borderClass: 'border-[#FECACA] dark:border-[#991B1B]/70',
    titleClass: 'text-[#B91C1C] dark:text-[#FCA5A5]',
    iconBgClass: 'bg-[#FEE2E2] dark:bg-[#7F1D1D]/70 text-[#B91C1C] dark:text-[#FECACA]',
    pdfBgRgb: [1.0, 0.95, 0.95],
    pdfBorderRgb: [0.97, 0.72, 0.72],
    pdfAccentRgb: [0.75, 0.12, 0.12],
    pdfBadgeGlyph: 'X',
  },
  example: {
    kind: 'example',
    label: 'Worked Example',
    shortTag: 'EX',
    surfaceClass: 'bg-[#ECFDF5]/95 dark:bg-[#052E16]/45',
    borderClass: 'border-[#A7F3D0] dark:border-[#047857]/70',
    titleClass: 'text-[#047857] dark:text-[#6EE7B7]',
    iconBgClass: 'bg-[#D1FAE5] dark:bg-[#065F46]/70 text-[#047857] dark:text-[#A7F3D0]',
    pdfBgRgb: [0.93, 0.99, 0.96],
    pdfBorderRgb: [0.62, 0.91, 0.78],
    pdfAccentRgb: [0.02, 0.47, 0.34],
    pdfBadgeGlyph: 'E',
  },
  summary: {
    kind: 'summary',
    label: 'Summary',
    shortTag: 'SUM',
    surfaceClass: 'bg-[#F8FAFC]/95 dark:bg-[#1E293B]/65',
    borderClass: 'border-[#CBD5E1] dark:border-[#475569]/70',
    titleClass: 'text-[#334155] dark:text-[#CBD5E1]',
    iconBgClass: 'bg-[#E2E8F0] dark:bg-[#334155] text-[#334155] dark:text-[#E2E8F0]',
    pdfBgRgb: [0.96, 0.97, 0.98],
    pdfBorderRgb: [0.78, 0.82, 0.88],
    pdfAccentRgb: [0.22, 0.28, 0.36],
    pdfBadgeGlyph: 'S',
  },
};

export const CALLOUT_KINDS: CalloutKind[] = [
  'definition',
  'formula',
  'exam',
  'mistake',
  'example',
  'summary',
];

export interface SlashCommandDef {
  id: string;
  command: string;
  label: string;
  description: string;
  keywords: string[];
  blockType: NoteBlockType;
  calloutKind?: CalloutKind;
  columnCount?: 2 | 3;
}

export const SLASH_COMMANDS: SlashCommandDef[] = [
  {
    id: 'h1',
    command: '/h1',
    label: 'Heading 1',
    description: 'Chapter or major section (auto-indexed in TOC)',
    keywords: ['h1', 'heading', 'title', 'chapter', 'toc'],
    blockType: 'h1',
  },
  {
    id: 'h2',
    command: '/h2',
    label: 'Heading 2',
    description: 'Topic sub-heading (auto-indexed in TOC)',
    keywords: ['h2', 'heading', 'section', 'topic'],
    blockType: 'h2',
  },
  {
    id: 'h3',
    command: '/h3',
    label: 'Heading 3',
    description: 'Small sub-heading (auto-indexed in TOC)',
    keywords: ['h3', 'heading', 'sub'],
    blockType: 'h3',
  },
  {
    id: 'callout',
    command: '/callout',
    label: 'Callout Box',
    description: 'Definition, Formula, Exam Important, Mistake, Example, Summary',
    keywords: ['callout', 'definition', 'formula', 'theorem', 'exam', 'mistake', 'trap', 'example', 'summary', 'box'],
    blockType: 'callout',
    calloutKind: 'definition',
  },
  {
    id: 'toggle',
    command: '/toggle',
    label: 'Toggle (Quiz Recall)',
    description: 'Collapsible Q&A block supporting Collapse all / Quiz mode',
    keywords: ['toggle', 'collapse', 'quiz', 'recall', 'accordion', 'hide', 'question'],
    blockType: 'toggle',
  },
  {
    id: 'code',
    command: '/code',
    label: 'Code Block',
    description: 'Offline syntax highlighting (C/C++, Python, Java, JS/TS, SQL, HTML/CSS, Bash)',
    keywords: ['code', 'snippet', 'python', 'cpp', 'java', 'sql', 'bash', 'html', 'css', 'program'],
    blockType: 'code',
  },
  {
    id: 'math',
    command: '/math',
    label: 'Math Equation',
    description: 'Formatted formula block with LaTeX-lite math rendering',
    keywords: ['math', 'equation', 'formula', 'latex', 'sqrt', 'frac'],
    blockType: 'math',
  },
  {
    id: 'table',
    command: '/table',
    label: 'Formula Table',
    description: 'Editable table with spreadsheet formulas (=SUM, =AVERAGE, =IF)',
    keywords: ['table', 'grid', 'spreadsheet', 'rows', 'columns'],
    blockType: 'table',
  },
  {
    id: 'chart',
    command: '/chart',
    label: 'Offline Chart',
    description: 'Column, line, pie, doughnut, bar, or scatter SVG chart',
    keywords: ['chart', 'graph', 'plot', 'bar', 'pie', 'line'],
    blockType: 'chart',
  },
  {
    id: 'diagram',
    command: '/diagram',
    label: 'Vector Diagram',
    description: 'Flowchart, mind map, tree, UML, cycle, timeline, or Venn diagram',
    keywords: ['diagram', 'flowchart', 'mindmap', 'tree', 'uml', 'cycle', 'timeline', 'venn'],
    blockType: 'diagram',
  },
  {
    id: 'vault-asset',
    command: '/vault',
    label: 'Study Asset Vault',
    description: 'Insert labeled biology, physics, chemistry, CS & math diagrams offline',
    keywords: ['vault', 'asset', 'gallery', 'heart', 'cell', 'pulley', 'organ', 'biology', 'physics', 'chemistry', 'sticker', 'anatomy'],
    blockType: 'vault-asset',
  },
  {
    id: 'image',
    command: '/image',
    label: 'Image',
    description: 'Embed a diagram or photo from your device',
    keywords: ['image', 'picture', 'photo', 'diagram', 'figure'],
    blockType: 'image',
  },
  {
    id: 'checklist',
    command: '/checklist',
    label: 'Checklist',
    description: 'Interactive revision checkboxes',
    keywords: ['checklist', 'todo', 'task', 'check', 'tick'],
    blockType: 'checklist',
  },
  {
    id: 'quote',
    command: '/quote',
    label: 'Quote',
    description: 'Highlighted textbook excerpt or quotation',
    keywords: ['quote', 'blockquote', 'excerpt', 'citation'],
    blockType: 'quote',
  },
  {
    id: 'divider',
    command: '/divider',
    label: 'Divider',
    description: 'Clean horizontal section rule',
    keywords: ['divider', 'hr', 'line', 'rule', 'separator'],
    blockType: 'divider',
  },
  {
    id: 'columns-2',
    command: '/columns',
    label: '2 Columns',
    description: 'Side-by-side 2-column comparison layout',
    keywords: ['columns', '2col', 'two', 'compare', 'side', 'layout'],
    blockType: 'columns',
    columnCount: 2,
  },
  {
    id: 'columns-3',
    command: '/columns 3',
    label: '3 Columns',
    description: 'Side-by-side 3-column comparison layout',
    keywords: ['columns', '3col', 'three', 'triple', 'layout'],
    blockType: 'columns',
    columnCount: 3,
  },
  {
    id: 'page-link',
    command: '/page-link',
    label: 'PDF Page Link ([[p.N]])',
    description: 'Clickable jump link to a specific page in the PDF',
    keywords: ['page-link', 'page', 'link', 'jump', 'ref', 'citation', 'p.'],
    blockType: 'page-link',
  },
];

export function filterSlashCommands(rawQuery: string): SlashCommandDef[] {
  const q = rawQuery.replace(/^\/+/, '').trim().toLowerCase();
  if (!q) return SLASH_COMMANDS;
  return SLASH_COMMANDS.filter(
    (cmd) =>
      cmd.command.slice(1).toLowerCase().includes(q) ||
      cmd.label.toLowerCase().includes(q) ||
      cmd.description.toLowerCase().includes(q) ||
      cmd.keywords.some((k) => k.includes(q))
  );
}

export function makeNoteBlockId(): string {
  return `blk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createNoteBlock(
  type: NoteBlockType,
  opts?: {
    text?: string;
    calloutKind?: CalloutKind;
    toggleTitle?: string;
    codeLanguage?: CodeLanguage;
    codeFilename?: string;
    expectedOutput?: string;
    columnCount?: 2 | 3;
    pageNumber?: number;
    imageDataUrl?: string;
    caption?: string;
  }
): NoteBlock {
  const now = Date.now();
  const base: NoteBlock = {
    id: makeNoteBlockId(),
    type,
    text: opts?.text ?? '',
    createdAt: now,
    updatedAt: now,
  };

  switch (type) {
    case 'callout':
      return {
        ...base,
        calloutKind: opts?.calloutKind ?? 'definition',
      };
    case 'toggle':
      return {
        ...base,
        toggleTitle: opts?.toggleTitle ?? 'Recall question or topic…',
        collapsed: false,
      };
    case 'code': {
      const lang = opts?.codeLanguage ?? 'python';
      return {
        ...base,
        codeLanguage: lang,
        codeFilename: opts?.codeFilename ?? (lang === 'python' ? 'main.py' : `snippet.${lang}`),
        text: opts?.text ?? '',
        expectedOutput: opts?.expectedOutput ?? '',
        showExpectedOutput: Boolean(opts?.expectedOutput),
      };
    }
    case 'math':
      return {
        ...base,
        text: opts?.text ?? 'a^2 + b^2 = c^2',
      };
    case 'table':
      return {
        ...base,
        tableData: createEmptyTable(3, 3, true),
      };
    case 'chart':
      return {
        ...base,
        chartData: createDefaultChart('column-clustered'),
      };
    case 'diagram':
      return {
        ...base,
        diagramData: createDefaultDiagram('flowchart'),
      };
    case 'vault-asset':
      return {
        ...base,
      };
    case 'image':
      return {
        ...base,
        imageDataUrl: opts?.imageDataUrl ?? '',
        caption: opts?.caption ?? '',
      };
    case 'checklist':
      return {
        ...base,
        checklistItems: [
          {id: `chk-${now}-1`, text: opts?.text ?? '', checked: false},
        ],
      };
    case 'columns': {
      const count = opts?.columnCount ?? 2;
      return {
        ...base,
        columnCount: count,
        columns: Array.from({length: count}, (_, i) => (i === 0 ? opts?.text ?? '' : '')),
      };
    }
    case 'page-link':
      return {
        ...base,
        pageNumber: opts?.pageNumber ?? 1,
        text: opts?.text ?? `See explanation on page ${opts?.pageNumber ?? 1}`,
      };
    default:
      return base;
  }
}

export function reorderBlocks(
  blocks: NoteBlock[],
  fromIndex: number,
  toIndex: number
): NoteBlock[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= blocks.length ||
    toIndex >= blocks.length
  ) {
    return blocks;
  }
  const next = [...blocks];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function duplicateBlock(
  blocks: NoteBlock[],
  blockId: string
): NoteBlock[] {
  const idx = blocks.findIndex((b) => b.id === blockId);
  if (idx < 0) return blocks;
  const orig = blocks[idx];
  const cloned: NoteBlock = JSON.parse(JSON.stringify(orig));
  cloned.id = makeNoteBlockId();
  cloned.createdAt = Date.now();
  cloned.updatedAt = cloned.createdAt;
  if (cloned.checklistItems) {
    cloned.checklistItems = cloned.checklistItems.map((it, i) => ({
      ...it,
      id: `chk-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
    }));
  }
  const next = [...blocks];
  next.splice(idx + 1, 0, cloned);
  return next;
}

export function deleteBlock(
  blocks: NoteBlock[],
  blockId: string
): NoteBlock[] {
  return blocks.filter((b) => b.id !== blockId);
}

/** Convert an existing block into another block type while preserving its text content. */
export function convertBlockType(
  block: NoteBlock,
  targetType: NoteBlockType,
  opts?: {calloutKind?: CalloutKind; columnCount?: 2 | 3; pageNumber?: number}
): NoteBlock {
  const extractedText =
    block.type === 'checklist'
      ? (block.checklistItems ?? []).map((it) => it.text).filter(Boolean).join('\n')
      : block.type === 'columns'
        ? (block.columns ?? []).filter(Boolean).join('\n')
        : block.text;

  const fresh = createNoteBlock(targetType, {
    text: extractedText,
    calloutKind: opts?.calloutKind ?? block.calloutKind ?? 'definition',
    toggleTitle: block.toggleTitle || extractedText.split('\n')[0] || 'Recall prompt',
    codeLanguage: block.codeLanguage ?? 'python',
    codeFilename: block.codeFilename,
    columnCount: opts?.columnCount ?? block.columnCount ?? 2,
    pageNumber: opts?.pageNumber ?? block.pageNumber ?? 1,
    imageDataUrl: block.imageDataUrl,
    caption: block.caption,
  });

  if (targetType === 'checklist' && extractedText.trim()) {
    fresh.checklistItems = extractedText.split('\n').map((line, i) => ({
      id: `chk-${Date.now()}-${i}`,
      text: line.replace(/^[-*•]\s+/, ''),
      checked: false,
    }));
  }

  return {
    ...fresh,
    id: block.id,
    createdAt: block.createdAt,
    updatedAt: Date.now(),
  };
}

/** Collapse or expand all toggle blocks in one click (Quiz mode). */
export function setAllTogglesCollapsed(
  blocks: NoteBlock[],
  collapsed: boolean
): NoteBlock[] {
  return blocks.map((b) =>
    b.type === 'toggle' ? {...b, collapsed, updatedAt: Date.now()} : b
  );
}

export interface NoteTocEntry {
  blockId: string;
  level: 1 | 2 | 3;
  text: string;
  index: number;
}

/** Auto-index H1 / H2 / H3 blocks into a Table of Contents. */
export function extractBlocksToc(blocks: NoteBlock[]): NoteTocEntry[] {
  const out: NoteTocEntry[] = [];
  blocks.forEach((b, index) => {
    if (b.type === 'h1' || b.type === 'h2' || b.type === 'h3') {
      const text = b.text.trim();
      if (!text) return;
      out.push({
        blockId: b.id,
        level: b.type === 'h1' ? 1 : b.type === 'h2' ? 2 : 3,
        text,
        index,
      });
    }
  });
  return out;
}

// ---------------------------------------------------------------------------
// Inline Active-Recall & Citation Parser ({{cloze}}, [[p.N]], **bold**, ==hl==, `code`)
// ---------------------------------------------------------------------------

export type InlineRecallToken =
  | {kind: 'text'; text: string}
  | {kind: 'cloze'; text: string; clozeIndex: number}
  | {kind: 'page-link'; pageNumber: number; raw: string}
  | {kind: 'pdf-page-link'; pdfName: string; pageNumber: number; raw: string}
  | {kind: 'note-link'; noteTitle: string; raw: string}
  | {kind: 'bold'; text: string}
  | {kind: 'highlight'; text: string}
  | {kind: 'code'; text: string};

const INLINE_TOKEN_RE =
  /(\{\{([^}]+)\}\}|\[\[([^\[\]]+)\]\]|\*\*([^*]+)\*\*|==([^=]+)==|`([^`]+)`)/g;

export function parseInlineRecallTokens(text: string): InlineRecallToken[] {
  const tokens: InlineRecallToken[] = [];
  let lastIdx = 0;
  let clozeIdx = 0;
  INLINE_TOKEN_RE.lastIndex = 0;

  let m: RegExpExecArray | null;
  while ((m = INLINE_TOKEN_RE.exec(text)) !== null) {
    if (m.index > lastIdx) {
      tokens.push({kind: 'text', text: text.slice(lastIdx, m.index)});
    }
    if (m[2] !== undefined) {
      tokens.push({kind: 'cloze', text: m[2], clozeIndex: clozeIdx++});
    } else if (m[3] !== undefined) {
      const inner = m[3].trim();
      const pageOnly = inner.match(/^p\.?\s*(\d+)$/i);
      const pdfPage = inner.match(/^(.+?)#p\.?\s*(\d+)$/i);
      if (pageOnly) {
        const pNum = Math.max(1, parseInt(pageOnly[1], 10) || 1);
        tokens.push({kind: 'page-link', pageNumber: pNum, raw: m[1]});
      } else if (pdfPage && pdfPage[1].trim()) {
        const pNum = Math.max(1, parseInt(pdfPage[2], 10) || 1);
        tokens.push({
          kind: 'pdf-page-link',
          pdfName: pdfPage[1].trim(),
          pageNumber: pNum,
          raw: m[1],
        });
      } else if (inner) {
        tokens.push({kind: 'note-link', noteTitle: inner, raw: m[1]});
      } else {
        tokens.push({kind: 'text', text: m[1]});
      }
    } else if (m[4] !== undefined) {
      tokens.push({kind: 'bold', text: m[4]});
    } else if (m[5] !== undefined) {
      tokens.push({kind: 'highlight', text: m[5]});
    } else if (m[6] !== undefined) {
      tokens.push({kind: 'code', text: m[6]});
    }
    lastIdx = m.index + m[0].length;
  }

  if (lastIdx < text.length) {
    tokens.push({kind: 'text', text: text.slice(lastIdx)});
  }
  return tokens;
}

/** Count how many inline `{{answer}}` clozes exist across all blocks. */
export function countClozesInBlocks(blocks: NoteBlock[]): number {
  let total = 0;
  for (const b of blocks) {
    const texts = [
      b.text,
      b.toggleTitle ?? '',
      ...(b.columns ?? []),
      ...(b.checklistItems ?? []).map((it) => it.text),
    ];
    for (const t of texts) {
      for (const tok of parseInlineRecallTokens(t)) {
        if (tok.kind === 'cloze') total++;
      }
    }
  }
  return total;
}

/** Export NoteBlock[] to clean Obsidian-friendly Markdown. */
export function exportBlocksToMarkdown(blocks: NoteBlock[]): string {
  const lines: string[] = [];
  for (const b of blocks) {
    switch (b.type) {
      case 'h1':
        lines.push(`# ${b.text.trim()}`);
        break;
      case 'h2':
        lines.push(`## ${b.text.trim()}`);
        break;
      case 'h3':
        lines.push(`### ${b.text.trim()}`);
        break;
      case 'callout': {
        const preset = CALLOUT_PRESETS[b.calloutKind ?? 'definition'];
        lines.push(`> [!${preset.shortTag}] ${b.calloutTitle || preset.label}`);
        for (const l of (b.text || '').split('\n')) {
          lines.push(`> ${l}`);
        }
        break;
      }
      case 'toggle':
        lines.push(`<details><summary>${b.toggleTitle || 'Toggle'}</summary>\n\n${b.text}\n</details>`);
        break;
      case 'code': {
        const header = b.codeFilename ? `<!-- ${b.codeFilename} -->\n` : '';
        lines.push(`${header}\`\`\`${b.codeLanguage ?? 'python'}\n${b.text}\n\`\`\``);
        if (b.expectedOutput?.trim()) {
          lines.push(`Expected output:\n\`\`\`text\n${b.expectedOutput.trim()}\n\`\`\``);
        }
        break;
      }
      case 'math':
        lines.push(`$$\n${b.text}\n$$`);
        break;
      case 'checklist':
        for (const it of b.checklistItems ?? []) {
          lines.push(`- [${it.checked ? 'x' : ' '}] ${it.text}`);
        }
        break;
      case 'quote':
        lines.push(`> ${b.text}${b.quoteAuthor ? `\n> — ${b.quoteAuthor}` : ''}`);
        break;
      case 'divider':
        lines.push('---');
        break;
      case 'columns':
        (b.columns ?? []).forEach((col, i) => {
          lines.push(`**Column ${i + 1}:** ${col}`);
        });
        break;
      case 'page-link':
        lines.push(`[[p.${b.pageNumber ?? 1}]] ${b.text}`);
        break;
      case 'table':
        if (b.tableData) {
          b.tableData.rows.forEach((row, rIdx) => {
            lines.push(`| ${row.map((c) => c.text.replace(/\|/g, '\\|')).join(' | ')} |`);
            if (rIdx === 0) {
              lines.push(`| ${row.map(() => '---').join(' | ')} |`);
            }
          });
        }
        break;
      case 'chart':
        lines.push(`[Chart: ${b.chartData?.title || 'Untitled Chart'}]`);
        break;
      case 'diagram':
        lines.push(`[Diagram (${b.diagramData?.kind || 'flowchart'}): ${b.diagramData?.title || 'Untitled Diagram'}]`);
        break;
      case 'vault-asset':
        lines.push(`[Study Vault Diagram: ${b.vaultAssetData?.title || 'Untitled Asset'}]`);
        break;
      case 'image':
        lines.push(`![${b.caption || 'Image'}](embedded-image)`);
        break;
      case 'paragraph':
      default:
        if (b.text.trim()) lines.push(b.text);
        break;
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}
