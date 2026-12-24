/**
 * Unified Study Note Export Engine (Run 7B — ₹0, 100% local & offline).
 *
 * Exports any StudyNotebook (Block notes, Cornell, Outline, Q&A, Two-Column,
 * Visual Sketch, or Blank) into 4 publication-grade formats:
 *   1. Print-ready PDF (Dedicated Cover Page, Table of Contents, Page Numbers,
 *      and crisp `@cantoo/pdf-lib` vectors for callouts, code, tables, charts & diagrams)
 *   2. Obsidian Markdown (`.md`) with YAML frontmatter, `[[wikilinks]]`,
 *      Obsidian callouts (`> [!info]`, `> [!tip]`, `> [!warning]`, etc.),
 *      fenced code blocks, math `$$...$$`, tables, checklists & collapsible toggles
 *   3. Word Document (`.docx`) using bundled `docx` library with cover header,
 *      headings, shaded callouts, monospace code blocks, real Word tables & page numbers
 *   4. `.folio` Study Pack (portable compressed archive via `studyPackEngine.ts`)
 */
import {
  PDFDocument,
  PageSizes,
  StandardFonts,
  rgb,
} from '@cantoo/pdf-lib';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  CALLOUT_PRESETS,
  createNoteBlock,
  extractBlocksToc,
} from './noteBlocksEngine';
import {drawNoteBlocksOnPdf} from './noteBlocksPdfEngine';
import {formatEquationExpression} from './insertExtrasEngine';
import {evaluateTableCell} from './tableFormulaEngine';
import {exportStudyPackFolio} from './studyPackEngine';
import {EMPTY_NOTEBOOK_DOC_STATE} from '../utils/notebookTheme';
import type {
  CalloutKind,
  NoteBlock,
  StructuredTableData,
  StudyNotebook,
} from '../types/document';

function evaluateTableMatrix(table: StructuredTableData): string[][] {
  return table.rows.map((row, rIdx) =>
    row.map((_, cIdx) => evaluateTableCell(table, rIdx, cIdx).displayValue)
  );
}

function slugifyTitle(raw: string, fallback = 'study-notes'): string {
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug || fallback;
}

function sanitizePdfWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/·/g, ' - ')
    .replace(/✓|✔/g, '[OK]')
    .replace(/\u00A0/g, ' ')
    .replace(/\{\{([^}]+)\}\}/g, '$1')
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, ' ');
}

/**
 * Converts any StudyNotebook (Blocks OR Classic Cornell/Outline/Q&A/Two-col/Blank)
 * into a unified `NoteBlock[]` list so all 4 export formats work richly on every note.
 */
export function notebookToExportBlocks(notebook: StudyNotebook): NoteBlock[] {
  if (Array.isArray(notebook.blocks) && notebook.blocks.length > 0) {
    return notebook.blocks;
  }

  const out: NoteBlock[] = [];
  for (const entry of notebook.entries ?? []) {
    const cue = entry.cue.trim();
    const note = entry.note.trim();
    if (!cue && !note && !(entry.images && entry.images.length > 0)) continue;

    if (cue) {
      if (notebook.template === 'qa') {
        out.push(
          createNoteBlock('toggle', {
            toggleTitle: cue,
            text: note || '(No answer recorded yet)',
            pageNumber: entry.pageNumber,
          })
        );
      } else {
        out.push(createNoteBlock('h2', {text: cue, pageNumber: entry.pageNumber}));
        if (note) {
          out.push(
            createNoteBlock('paragraph', {
              text:
                entry.pageNumber && !/\[\[p\.\d+\]\]/i.test(note)
                  ? `${note} [[p.${entry.pageNumber}]]`
                  : note,
              pageNumber: entry.pageNumber,
            })
          );
        }
      }
    } else if (note) {
      out.push(
        createNoteBlock('paragraph', {
          text:
            entry.pageNumber && !/\[\[p\.\d+\]\]/i.test(note)
              ? `${note} [[p.${entry.pageNumber}]]`
              : note,
          pageNumber: entry.pageNumber,
        })
      );
    }

    for (const img of entry.images ?? []) {
      out.push(
        createNoteBlock('image', {
          imageDataUrl: img.dataUrl,
          caption: img.caption || `Note figure (p.${entry.pageNumber})`,
          pageNumber: entry.pageNumber,
        })
      );
    }
  }

  if (notebook.summary?.trim()) {
    out.push(
      createNoteBlock('callout', {
        calloutKind: 'summary',
        text: notebook.summary.trim(),
      })
    );
  }

  if (out.length === 0) {
    out.push(
      createNoteBlock('paragraph', {
        text: 'This study note has no content yet.',
      })
    );
  }

  return out;
}

// ============================================================================
// 1. PRINT-READY PDF (Cover Page + Table of Contents + Page Numbers + Vectors)
// ============================================================================

export interface PrintReadyPdfOptions {
  includeCover?: boolean;
  includeToc?: boolean;
  includePageNumbers?: boolean;
  author?: string;
}

export async function exportNotePrintReadyPdf(
  notebook: StudyNotebook,
  options?: PrintReadyPdfOptions
): Promise<{bytes: Uint8Array; fileName: string; pageCount: number}> {
  const includeCover = options?.includeCover ?? true;
  const includeToc = options?.includeToc ?? true;
  const includePageNumbers = options?.includePageNumbers ?? true;

  const blocks = notebookToExportBlocks(notebook);
  const tocEntries = includeToc ? extractBlocksToc(blocks) : [];

  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await doc.embedFont(StandardFonts.Courier);
  const [pageW, pageH] = PageSizes.A4;
  const marginX = 52;
  const contentW = pageW - marginX * 2;
  const topStartY = pageH - 64;
  const bottomStopY = 58;

  // ── Page 1: Editorial Cover Page ──────────────────────────────────────────
  if (includeCover) {
    const cover = doc.addPage(PageSizes.A4);

    // Subtle warm paper background
    cover.drawRectangle({
      x: 0,
      y: 0,
      width: pageW,
      height: pageH,
      color: rgb(0.992, 0.988, 0.976),
    });

    // Crisp top crimson editorial rule
    cover.drawRectangle({
      x: 0,
      y: pageH - 12,
      width: pageW,
      height: 12,
      color: rgb(0.85, 0.19, 0.145),
    });

    // Outer double editorial frame
    cover.drawRectangle({
      x: 34,
      y: 34,
      width: pageW - 68,
      height: pageH - 80,
      borderColor: rgb(0.83, 0.85, 0.89),
      borderWidth: 0.9,
    });

    const subjectLabel = sanitizePdfWinAnsi(
      (notebook.subject || 'STUDY NOTEBOOK').toUpperCase()
    );
    cover.drawText(subjectLabel, {
      x: marginX + 6,
      y: pageH - 128,
      size: 10.5,
      font: fontBold,
      color: rgb(0.85, 0.19, 0.145),
    });

    // Main title (wrapped up to 3 lines)
    const rawTitle = sanitizePdfWinAnsi(notebook.title || 'Untitled Study Notes');
    const titleWords = rawTitle.split(/\s+/).filter(Boolean);
    const titleLines: string[] = [];
    let cur = '';
    for (const w of titleWords) {
      const cand = cur ? `${cur} ${w}` : w;
      if (fontBold.widthOfTextAtSize(cand, 28) <= contentW - 16) {
        cur = cand;
      } else {
        if (cur) titleLines.push(cur);
        cur = w;
      }
    }
    if (cur) titleLines.push(cur);

    let ty = pageH - 172;
    for (const tl of titleLines.slice(0, 4)) {
      cover.drawText(tl, {
        x: marginX + 6,
        y: ty,
        size: 28,
        font: fontBold,
        color: rgb(0.08, 0.11, 0.18),
      });
      ty -= 36;
    }

    // Divider line
    cover.drawLine({
      start: {x: marginX + 6, y: ty - 4},
      end: {x: pageW - marginX - 6, y: ty - 4},
      thickness: 1.2,
      color: rgb(0.85, 0.19, 0.145),
    });

    // Metadata block
    const metaRows: Array<[string, string]> = [
      ['Date', sanitizePdfWinAnsi(notebook.date || new Date().toISOString().slice(0, 10))],
      ['Source PDF', sanitizePdfWinAnsi(notebook.docName || 'Standalone Note')],
      ['Sections', `${tocEntries.length} headings · ${blocks.length} blocks`],
    ];
    if (options?.author?.trim()) {
      metaRows.push(['Prepared By', sanitizePdfWinAnsi(options.author.trim())]);
    }

    let my = ty - 34;
    for (const [k, v] of metaRows) {
      cover.drawText(k.toUpperCase(), {
        x: marginX + 6,
        y: my,
        size: 8.5,
        font: fontBold,
        color: rgb(0.42, 0.48, 0.56),
      });
      cover.drawText(v, {
        x: marginX + 110,
        y: my,
        size: 10.5,
        font: fontRegular,
        color: rgb(0.12, 0.16, 0.24),
      });
      my -= 22;
    }

    // Optional summary box on cover
    if (notebook.summary?.trim()) {
      const sumText = sanitizePdfWinAnsi(notebook.summary.trim()).slice(0, 420);
      cover.drawRectangle({
        x: marginX + 6,
        y: 120,
        width: contentW - 12,
        height: 110,
        color: rgb(1, 1, 1),
        borderColor: rgb(0.84, 0.87, 0.92),
        borderWidth: 0.8,
      });
      cover.drawText('SUMMARY', {
        x: marginX + 18,
        y: 210,
        size: 8.5,
        font: fontBold,
        color: rgb(0.42, 0.48, 0.56),
      });
      // Wrap summary text cleanly
      const sWords = sumText.split(/\s+/);
      let sLine = '';
      let sy = 192;
      for (const sw of sWords) {
        const cand = sLine ? `${sLine} ${sw}` : sw;
        if (fontRegular.widthOfTextAtSize(cand, 10) <= contentW - 40) {
          sLine = cand;
        } else {
          if (sy >= 132) {
            cover.drawText(sLine, {
              x: marginX + 18,
              y: sy,
              size: 10,
              font: fontRegular,
              color: rgb(0.18, 0.23, 0.32),
            });
          }
          sy -= 14;
          sLine = sw;
        }
      }
      if (sLine && sy >= 132) {
        cover.drawText(sLine, {
          x: marginX + 18,
          y: sy,
          size: 10,
          font: fontRegular,
          color: rgb(0.18, 0.23, 0.32),
        });
      }
    }

    cover.drawText('Print-Ready Study Notes · Exported Offline with FolioForge', {
      x: marginX + 6,
      y: 54,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.48, 0.54, 0.62),
    });
  }

  // ── Content Stream (with Table of Contents at top of first content page) ─
  const newPage = () => doc.addPage(PageSizes.A4);
  let page = newPage();
  let y = topStartY;

  if (tocEntries.length > 0) {
    page.drawText('Table of Contents', {
      x: marginX,
      y: y - 15,
      size: 15,
      font: fontBold,
      color: rgb(0.08, 0.11, 0.18),
    });
    y -= 26;
    page.drawLine({
      start: {x: marginX, y},
      end: {x: pageW - marginX, y},
      thickness: 0.8,
      color: rgb(0.84, 0.87, 0.92),
    });
    y -= 14;

    tocEntries.slice(0, 32).forEach((entry, idx) => {
      if (y - 16 < bottomStopY) {
        page = newPage();
        y = topStartY;
      }
      const indent = (entry.level - 1) * 16;
      const prefix = entry.level === 1 ? `${idx + 1}. ` : '· ';
      const text = sanitizePdfWinAnsi(`${prefix}${entry.text}`).slice(0, 78);
      page.drawText(text, {
        x: marginX + indent,
        y: y - 10,
        size: entry.level === 1 ? 10.5 : 9.5,
        font: entry.level === 1 ? fontBold : fontRegular,
        color:
          entry.level === 1 ? rgb(0.1, 0.14, 0.22) : rgb(0.3, 0.36, 0.46),
      });
      y -= entry.level === 1 ? 17 : 14.5;
    });

    y -= 14;
    page.drawLine({
      start: {x: marginX, y},
      end: {x: pageW - marginX, y},
      thickness: 0.7,
      color: rgb(0.86, 0.89, 0.93),
    });
    y -= 18;
  }

  await drawNoteBlocksOnPdf(
    {
      doc,
      page,
      cursorY: y,
      marginX,
      contentW,
      bottomStopY,
      topStartY,
      fontRegular,
      fontBold,
      fontMono,
      newPage,
    },
    blocks
  );

  // ── Stamp Running Header + Page Numbers on every non-cover page ───────────
  const allPages = doc.getPages();
  const totalPages = allPages.length;
  const headerTitle = sanitizePdfWinAnsi(
    [notebook.subject, notebook.title].filter(Boolean).join(' - ') || 'Study Notes'
  ).slice(0, 74);

  allPages.forEach((p, idx) => {
    if (includeCover && idx === 0) return;

    // Quiet running header
    p.drawText(headerTitle, {
      x: marginX,
      y: pageH - 32,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.45, 0.51, 0.6),
    });
    p.drawLine({
      start: {x: marginX, y: pageH - 38},
      end: {x: pageW - marginX, y: pageH - 38},
      thickness: 0.5,
      color: rgb(0.88, 0.9, 0.94),
    });

    // Footer page number
    if (includePageNumbers) {
      const label = `Page ${idx + 1} of ${totalPages}`;
      const lw = fontRegular.widthOfTextAtSize(label, 8.5);
      p.drawLine({
        start: {x: marginX, y: 40},
        end: {x: pageW - marginX, y: 40},
        thickness: 0.5,
        color: rgb(0.88, 0.9, 0.94),
      });
      p.drawText(label, {
        x: pageW - marginX - lw,
        y: 26,
        size: 8.5,
        font: fontRegular,
        color: rgb(0.42, 0.48, 0.58),
      });
      if (notebook.date) {
        p.drawText(sanitizePdfWinAnsi(notebook.date), {
          x: marginX,
          y: 26,
          size: 8.5,
          font: fontRegular,
          color: rgb(0.48, 0.54, 0.62),
        });
      }
    }
  });

  const bytes = await doc.save();
  return {
    bytes,
    fileName: `${slugifyTitle(notebook.title)}-print.pdf`,
    pageCount: totalPages,
  };
}

// ============================================================================
// 2. OBSIDIAN MARKDOWN (.md)
// ============================================================================

const OBSIDIAN_CALLOUT_MAP: Record<CalloutKind, string> = {
  definition: 'info',
  formula: 'tip',
  exam: 'important',
  mistake: 'warning',
  example: 'example',
  summary: 'abstract',
};

function escapeYamlScalar(val: string): string {
  const clean = val.replace(/\r?\n/g, ' ').replace(/"/g, '\\"').trim();
  return `"${clean}"`;
}

export function exportNoteToObsidianMarkdown(notebook: StudyNotebook): {
  markdown: string;
  fileName: string;
} {
  const blocks = notebookToExportBlocks(notebook);
  const subjectTag = notebook.subject
    ? slugifyTitle(notebook.subject, 'study')
    : 'study-notes';

  const lines: string[] = [
    '---',
    `title: ${escapeYamlScalar(notebook.title || 'Untitled Study Notes')}`,
    `subject: ${escapeYamlScalar(notebook.subject || 'General')}`,
    `date: ${notebook.date || new Date().toISOString().slice(0, 10)}`,
    `source: ${escapeYamlScalar(notebook.docName || 'Standalone')}`,
    `template: ${notebook.template}`,
    'tags:',
    '  - folioforge',
    `  - ${subjectTag}`,
    '---',
    '',
    `# ${notebook.title || 'Untitled Study Notes'}`,
    '',
  ];

  for (const b of blocks) {
    switch (b.type) {
      case 'h1':
        lines.push(`# ${b.text || 'Heading'}`, '');
        break;
      case 'h2':
        lines.push(`## ${b.text || 'Section'}`, '');
        break;
      case 'h3':
        lines.push(`### ${b.text || 'Subsection'}`, '');
        break;
      case 'callout': {
        const kind = b.calloutKind ?? 'definition';
        const obsType = OBSIDIAN_CALLOUT_MAP[kind] ?? 'note';
        const title = b.calloutTitle?.trim() || CALLOUT_PRESETS[kind].label;
        lines.push(`> [!${obsType}] ${title}`);
        for (const bl of (b.text || '').split(/\r?\n/)) {
          lines.push(`> ${bl}`);
        }
        lines.push('');
        break;
      }
      case 'toggle': {
        const title = b.toggleTitle?.trim() || 'Recall Question';
        lines.push(`> [!question]- ${title}`);
        for (const bl of (b.text || '').split(/\r?\n/)) {
          lines.push(`> ${bl}`);
        }
        lines.push('');
        break;
      }
      case 'code': {
        const lang = b.codeLanguage || 'text';
        const titleMeta = b.codeFilename?.trim()
          ? ` title="${b.codeFilename.trim()}"`
          : '';
        lines.push(`\`\`\`${lang}${titleMeta}`);
        lines.push(b.text || '');
        lines.push('```', '');
        if (b.expectedOutput?.trim()) {
          lines.push('> [!success] Expected Output');
          lines.push('> ```text');
          for (const ol of b.expectedOutput.trim().split(/\r?\n/)) {
            lines.push(`> ${ol}`);
          }
          lines.push('> ```', '');
        }
        break;
      }
      case 'math':
        lines.push('$$', b.text || '', '$$', '');
        break;
      case 'table': {
        if (!b.tableData || b.tableData.rows.length === 0) break;
        const evalMatrix = evaluateTableMatrix(b.tableData);
        const colCount = Math.max(
          1,
          ...evalMatrix.map((row) => row.length)
        );
        const fmtRow = (row: string[]) =>
          `| ${Array.from({length: colCount}, (_, ci) =>
            (row[ci] ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
          ).join(' | ')} |`;
        lines.push(fmtRow(evalMatrix[0]));
        lines.push(`| ${Array.from({length: colCount}, () => '---').join(' | ')} |`);
        for (let r = 1; r < evalMatrix.length; r++) {
          lines.push(fmtRow(evalMatrix[r]));
        }
        lines.push('');
        break;
      }
      case 'checklist':
        for (const it of b.checklistItems ?? []) {
          lines.push(`- [${it.checked ? 'x' : ' '}] ${it.text}`);
        }
        lines.push('');
        break;
      case 'quote':
        for (const ql of (b.text || '').split(/\r?\n/)) {
          lines.push(`> ${ql}`);
        }
        if (b.quoteAuthor?.trim()) {
          lines.push(`> — *${b.quoteAuthor.trim()}*`);
        }
        lines.push('');
        break;
      case 'divider':
        lines.push('---', '');
        break;
      case 'columns':
        (b.columns ?? []).forEach((col, i) => {
          lines.push(`#### Column ${i + 1}`, '', col || '', '');
        });
        break;
      case 'page-link':
        lines.push(`[[p.${b.pageNumber ?? 1}]] ${b.text || ''}`.trim(), '');
        break;
      case 'chart': {
        if (!b.chartData) break;
        lines.push(`### Chart: ${b.chartData.title || 'Data Chart'}`, '');
        lines.push(
          `| Label | ${b.chartData.series.map((s) => s.name).join(' | ')} |`
        );
        lines.push(
          `| --- | ${b.chartData.series.map(() => '---').join(' | ')} |`
        );
        b.chartData.categories.forEach((lbl: string, idx: number) => {
          const vals = b.chartData!.series.map((s) => String(s.values[idx] ?? 0));
          lines.push(`| ${lbl} | ${vals.join(' | ')} |`);
        });
        lines.push('');
        break;
      }
      case 'diagram': {
        if (!b.diagramData) break;
        lines.push(`### Diagram: ${b.diagramData.title || b.diagramData.kind}`, '');
        lines.push('```text');
        for (const n of b.diagramData.nodes) {
          lines.push(`[${n.label}]`);
        }
        for (const e of b.diagramData.edges) {
          const from = b.diagramData.nodes.find((n) => n.id === e.from)?.label ?? e.from;
          const to = b.diagramData.nodes.find((n) => n.id === e.to)?.label ?? e.to;
          lines.push(`${from} -> ${to}${e.label ? ` (${e.label})` : ''}`);
        }
        lines.push('```', '');
        break;
      }
      case 'vault-asset': {
        const va = b.vaultAssetData;
        if (!va) break;
        lines.push(`### Study Diagram: ${va.title}`, '');
        if (va.labelMap.length > 0) {
          lines.push(...va.labelMap.map((p) => `- ${p.label}`), '');
        }
        break;
      }
      case 'image':
        if (b.caption?.trim() || b.imageDataUrl) {
          lines.push(
            `![${b.caption?.trim() || 'Figure'}](${b.caption ? slugifyTitle(b.caption, 'figure') + '.png' : 'figure.png'})`,
            ''
          );
        }
        break;
      case 'paragraph':
      default:
        if (b.text.trim()) {
          lines.push(b.text.trim(), '');
        }
        break;
    }
  }

  return {
    markdown: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n',
    fileName: `${slugifyTitle(notebook.title)}.md`,
  };
}

// ============================================================================
// 3. WORD DOCUMENT (.docx)
// ============================================================================

const DOCX_CALLOUT_FILL: Record<CalloutKind, {bg: string; border: string; accent: string}> = {
  definition: {bg: 'EFF6FF', border: '93C5FD', accent: '1D4ED8'},
  formula: {bg: 'F5F3FF', border: 'C4B5FD', accent: '6D28D9'},
  exam: {bg: 'FEF2F2', border: 'FCA5A5', accent: 'B91C1C'},
  mistake: {bg: 'FFFBEB', border: 'FCD34D', accent: 'B45309'},
  example: {bg: 'ECFDF5', border: '6EE7B7', accent: '047857'},
  summary: {bg: 'F8FAFC', border: 'CBD5E1', accent: '334155'},
};

export async function exportNoteToDocx(notebook: StudyNotebook): Promise<{
  bytes: Uint8Array;
  fileName: string;
}> {
  const blocks = notebookToExportBlocks(notebook);
  const children: Array<Paragraph | Table> = [];

  // Title & Metadata Header
  children.push(
    new Paragraph({
      heading: HeadingLevel.TITLE,
      spacing: {after: 120},
      children: [
        new TextRun({
          text: notebook.title || 'Untitled Study Notes',
          bold: true,
          color: '141B29',
        }),
      ],
    })
  );

  const metaParts = [
    notebook.subject && `Subject: ${notebook.subject}`,
    notebook.date && `Date: ${notebook.date}`,
    notebook.docName && `Source: ${notebook.docName}`,
  ].filter(Boolean);

  if (metaParts.length > 0) {
    children.push(
      new Paragraph({
        spacing: {after: 240},
        children: [
          new TextRun({
            text: metaParts.join('  ·  '),
            size: 19,
            color: '5A6578',
          }),
        ],
      })
    );
  }

  for (const b of blocks) {
    switch (b.type) {
      case 'h1':
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            spacing: {before: 240, after: 100},
            children: [new TextRun({text: b.text || 'Heading', bold: true})],
          })
        );
        break;
      case 'h2':
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: {before: 200, after: 80},
            children: [new TextRun({text: b.text || 'Section', bold: true})],
          })
        );
        break;
      case 'h3':
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_3,
            spacing: {before: 160, after: 60},
            children: [new TextRun({text: b.text || 'Subsection', bold: true})],
          })
        );
        break;
      case 'callout': {
        const kind = b.calloutKind ?? 'definition';
        const palette = DOCX_CALLOUT_FILL[kind];
        const title = b.calloutTitle?.trim() || CALLOUT_PRESETS[kind].label;
        children.push(
          new Table({
            width: {size: 100, type: WidthType.PERCENTAGE},
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    shading: {type: ShadingType.CLEAR, fill: palette.bg},
                    borders: {
                      top: {style: BorderStyle.SINGLE, size: 6, color: palette.border},
                      bottom: {style: BorderStyle.SINGLE, size: 6, color: palette.border},
                      left: {style: BorderStyle.SINGLE, size: 6, color: palette.border},
                      right: {style: BorderStyle.SINGLE, size: 6, color: palette.border},
                    },
                    margins: {top: 100, bottom: 100, left: 160, right: 160},
                    children: [
                      new Paragraph({
                        spacing: {after: 60},
                        children: [
                          new TextRun({
                            text: title,
                            bold: true,
                            color: palette.accent,
                            size: 21,
                          }),
                        ],
                      }),
                      new Paragraph({
                        children: [
                          new TextRun({
                            text: (b.text || '').replace(/\{\{([^}]+)\}\}/g, '$1'),
                            color: '1E293B',
                            size: 21,
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
          new Paragraph({spacing: {after: 120}, children: []})
        );
        break;
      }
      case 'code': {
        const header = b.codeFilename?.trim()
          ? `${b.codeFilename.trim()} (${(b.codeLanguage ?? 'code').toUpperCase()})`
          : (b.codeLanguage ?? 'code').toUpperCase();
        const codeLines = (b.text || '').split(/\r?\n/);
        const cellChildren: Paragraph[] = [
          new Paragraph({
            spacing: {after: 80},
            children: [
              new TextRun({
                text: header,
                bold: true,
                font: 'Courier New',
                size: 18,
                color: '475569',
              }),
            ],
          }),
          ...codeLines.map(
            (line, i) =>
              new Paragraph({
                spacing: {after: 20},
                children: [
                  new TextRun({
                    text: `${String(i + 1).padStart(2, ' ')}  ${line}`,
                    font: 'Courier New',
                    size: 18,
                    color: '0F172A',
                  }),
                ],
              })
          ),
        ];
        if (b.expectedOutput?.trim()) {
          cellChildren.push(
            new Paragraph({
              spacing: {before: 80, after: 20},
              children: [
                new TextRun({
                  text: `Expected output: ${b.expectedOutput.trim()}`,
                  font: 'Courier New',
                  size: 18,
                  color: '047857',
                }),
              ],
            })
          );
        }
        children.push(
          new Table({
            width: {size: 100, type: WidthType.PERCENTAGE},
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    shading: {type: ShadingType.CLEAR, fill: 'F8FAFC'},
                    borders: {
                      top: {style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1'},
                      bottom: {style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1'},
                      left: {style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1'},
                      right: {style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1'},
                    },
                    margins: {top: 100, bottom: 100, left: 140, right: 140},
                    children: cellChildren,
                  }),
                ],
              }),
            ],
          }),
          new Paragraph({spacing: {after: 120}, children: []})
        );
        break;
      }
      case 'table': {
        if (!b.tableData || b.tableData.rows.length === 0) break;
        const evalMatrix = evaluateTableMatrix(b.tableData);
        const rows = evalMatrix.map(
          (row, rIdx) =>
            new TableRow({
              children: row.map(
                (cell) =>
                  new TableCell({
                    shading:
                      rIdx === 0 && b.tableData?.hasHeaderRow
                        ? {type: ShadingType.CLEAR, fill: 'EFF4FB'}
                        : undefined,
                    margins: {top: 70, bottom: 70, left: 100, right: 100},
                    children: [
                      new Paragraph({
                        children: [
                          new TextRun({
                            text: cell,
                            bold: rIdx === 0 && Boolean(b.tableData?.hasHeaderRow),
                            size: 20,
                          }),
                        ],
                      }),
                    ],
                  })
              ),
            })
        );
        children.push(
          new Table({
            width: {size: 100, type: WidthType.PERCENTAGE},
            rows,
          }),
          new Paragraph({spacing: {after: 120}, children: []})
        );
        break;
      }
      case 'toggle':
        children.push(
          new Paragraph({
            spacing: {before: 100, after: 40},
            children: [
              new TextRun({
                text: `Q: ${b.toggleTitle || 'Question'}`,
                bold: true,
                size: 21,
                color: '141B29',
              }),
            ],
          }),
          new Paragraph({
            spacing: {after: 120},
            indent: {left: 280},
            children: [
              new TextRun({
                text: (b.text || '').replace(/\{\{([^}]+)\}\}/g, '$1'),
                size: 21,
                color: '334155',
              }),
            ],
          })
        );
        break;
      case 'math':
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: {before: 80, after: 120},
            children: [
              new TextRun({
                text: formatEquationExpression(b.text || ''),
                font: 'Courier New',
                size: 22,
                color: '5B21B6',
              }),
            ],
          })
        );
        break;
      case 'checklist':
        for (const it of b.checklistItems ?? []) {
          children.push(
            new Paragraph({
              spacing: {after: 50},
              children: [
                new TextRun({
                  text: `${it.checked ? '☑' : '☐'}  ${it.text}`,
                  size: 21,
                  color: it.checked ? '64748B' : '141B29',
                }),
              ],
            })
          );
        }
        break;
      case 'quote':
        children.push(
          new Paragraph({
            indent: {left: 360},
            spacing: {before: 80, after: 100},
            children: [
              new TextRun({
                text: `"${b.text || ''}"${b.quoteAuthor ? ` — ${b.quoteAuthor}` : ''}`,
                italics: true,
                color: '475569',
                size: 21,
              }),
            ],
          })
        );
        break;
      case 'page-link':
        children.push(
          new Paragraph({
            spacing: {after: 80},
            children: [
              new TextRun({
                text: `[[p.${b.pageNumber ?? 1}]] `,
                bold: true,
                color: '1D4ED8',
                size: 20,
              }),
              new TextRun({text: b.text || '', size: 21}),
            ],
          })
        );
        break;
      case 'columns':
        (b.columns ?? []).forEach((col, i) => {
          children.push(
            new Paragraph({
              spacing: {after: 80},
              children: [
                new TextRun({text: `Column ${i + 1}: `, bold: true, size: 20}),
                new TextRun({text: col, size: 20}),
              ],
            })
          );
        });
        break;
      case 'divider':
        children.push(
          new Paragraph({
            border: {
              bottom: {style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1'},
            },
            spacing: {before: 80, after: 120},
            children: [],
          })
        );
        break;
      case 'paragraph':
      default:
        if (b.text.trim()) {
          children.push(
            new Paragraph({
              spacing: {after: 110},
              children: [
                new TextRun({
                  text: b.text.replace(/\{\{([^}]+)\}\}/g, '$1'),
                  size: 22,
                  color: '141B29',
                }),
              ],
            })
          );
        }
        break;
    }
  }

  const wordDoc = new Document({
    sections: [
      {
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({text: 'Page ', size: 17, color: '64748B'}),
                  new TextRun({children: [PageNumber.CURRENT], size: 17, color: '64748B'}),
                  new TextRun({text: ' of ', size: 17, color: '64748B'}),
                  new TextRun({children: [PageNumber.TOTAL_PAGES], size: 17, color: '64748B'}),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  let bytes: Uint8Array;
  if (typeof window !== 'undefined' && typeof Blob !== 'undefined') {
    const blob = await Packer.toBlob(wordDoc);
    bytes = new Uint8Array(await blob.arrayBuffer());
  } else {
    const buf = await Packer.toBuffer(wordDoc);
    bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  return {
    bytes,
    fileName: `${slugifyTitle(notebook.title)}.docx`,
  };
}

// ============================================================================
// 4. .FOLIO STUDY PACK EXPORT DIRECTLY FROM A STUDY NOTE
// ============================================================================

export async function exportNoteToFolioPack(
  notebook: StudyNotebook,
  opts?: {
    docName?: string;
    numPages?: number;
    author?: string;
  }
): Promise<{bytes: Uint8Array; fileName: string}> {
  const result = await exportStudyPackFolio({
    packTitle: notebook.title || 'Study Notes Pack',
    author: opts?.author ?? '',
    description: `Study note pack (${notebook.subject || 'General'})`,
    docName: opts?.docName || notebook.docName || `${notebook.title || 'note'}.pdf`,
    numPages: opts?.numPages ?? 1,
    includePdf: false,
    includeAttribution: false,
    payload: {
      annotations: [],
      stylusStrokes: [],
      notebookDocState: EMPTY_NOTEBOOK_DOC_STATE,
      studyNotebooks: [notebook],
      templateInstances: [],
      snips: [],
    },
  });

  return {
    bytes: result.bytes,
    fileName: `${slugifyTitle(notebook.title)}.folio`,
  };
}
