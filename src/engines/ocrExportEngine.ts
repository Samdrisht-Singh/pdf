/**
 * Offline Structured OCR Exporters (₹0, 100% local):
 *   - TXT (reading order, skips ignored blocks)
 *   - Markdown (headings, lists, tables, sidebar blockquotes)
 *   - DOCX (real .docx via bundled `docx` package)
 *   - Structured Notebook Page blocks (`NoteBlock[]` on ruled grid)
 */
import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {createNoteBlock} from './noteBlocksEngine';
import type {NoteBlock} from '../types/document';
import type {OcrStructuredBlock} from './ocrLayoutEngine';

export interface OcrExportablePage {
  pageNumber: number;
  width: number;
  height: number;
  confidence: number;
  blocks: OcrStructuredBlock[];
}

function visibleBlocks(page: OcrExportablePage): OcrStructuredBlock[] {
  return page.blocks.filter((b) => !b.ignored && b.text.trim().length > 0);
}

export function exportOcrToTxt(pages: OcrExportablePage[]): string {
  const sections: string[] = [];
  for (const p of pages) {
    const blocks = visibleBlocks(p);
    const body = blocks
      .map((b) => {
        if (b.kind === 'sidebar') return `[Sidebar]\n${b.text}`;
        return b.text;
      })
      .join('\n\n');
    if (pages.length > 1) {
      sections.push(`--- Page ${p.pageNumber} ---\n${body}`);
    } else {
      sections.push(body);
    }
  }
  return sections.join('\n\n').trim();
}

function formatTableAsMarkdown(rows: string[][]): string {
  if (rows.length === 0) return '';
  const colCount = Math.max(...rows.map((r) => r.length));
  const padRow = (r: string[]) =>
    `| ${Array.from({length: colCount}, (_, i) => (r[i] ?? '').replace(/\|/g, '\\|')).join(' | ')} |`;
  const header = padRow(rows[0]);
  const sep = `| ${Array.from({length: colCount}, () => '---').join(' | ')} |`;
  const rest = rows.slice(1).map(padRow);
  return [header, sep, ...rest].join('\n');
}

export function exportOcrToMarkdown(pages: OcrExportablePage[]): string {
  const out: string[] = [];
  for (const p of pages) {
    if (pages.length > 1) out.push(`## Page ${p.pageNumber}`);
    for (const b of visibleBlocks(p)) {
      if (b.kind === 'heading') {
        out.push(`# ${b.text}`);
      } else if (b.kind === 'list') {
        const lines = b.text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .map((l) => (/^[-*•]\s+/.test(l) ? `- ${l.replace(/^[-*•]\s+/, '')}` : `- ${l}`));
        out.push(lines.join('\n'));
      } else if (b.kind === 'table') {
        const rows =
          b.tableRows && b.tableRows.length > 0
            ? b.tableRows
            : b.text.split(/\r?\n/).map((r) => r.split(/\t|\|/).map((c) => c.trim()));
        out.push(formatTableAsMarkdown(rows));
      } else if (b.kind === 'sidebar') {
        const quoted = b.text
          .split(/\r?\n/)
          .map((l) => `> ${l}`)
          .join('\n');
        out.push(`> **Sidebar / Infobox**\n${quoted}`);
      } else if (b.kind === 'caption') {
        out.push(`*${b.text}*`);
      } else {
        out.push(b.text);
      }
    }
  }
  return out.join('\n\n').trim();
}

export async function exportOcrToDocx(
  pages: OcrExportablePage[],
  title = 'OCR Document'
): Promise<Uint8Array> {
  const children: Array<Paragraph | Table> = [];
  for (let pi = 0; pi < pages.length; pi++) {
    const p = pages[pi];
    if (pi > 0) {
      children.push(
        new Paragraph({
          text: `Page ${p.pageNumber}`,
          heading: HeadingLevel.HEADING_2,
          pageBreakBefore: true,
        })
      );
    }
    for (const b of visibleBlocks(p)) {
      if (b.kind === 'heading') {
        children.push(
          new Paragraph({
            text: b.text,
            heading: HeadingLevel.HEADING_1,
            spacing: {after: 120},
          })
        );
      } else if (b.kind === 'list') {
        for (const line of b.text.split(/\r?\n/).filter((l) => l.trim())) {
          children.push(
            new Paragraph({
              text: line.replace(/^[-•*]\s+/, ''),
              bullet: {level: 0},
              spacing: {after: 60},
            })
          );
        }
      } else if (b.kind === 'table') {
        const rowsData =
          b.tableRows && b.tableRows.length > 0
            ? b.tableRows
            : b.text.split(/\r?\n/).map((r) => r.split(/\t|\|/).map((c) => c.trim()));
        const colCount = Math.max(1, ...rowsData.map((r) => r.length));
        const colPct = Math.floor(100 / colCount);
        const tableRows = rowsData.map(
          (row, rIdx) =>
            new TableRow({
              children: Array.from({length: colCount}, (_, cIdx) => {
                return new TableCell({
                  width: {size: colPct, type: WidthType.PERCENTAGE},
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: row[cIdx] ?? '',
                          bold: rIdx === 0,
                        }),
                      ],
                    }),
                  ],
                });
              }),
            })
        );
        children.push(
          new Table({
            width: {size: 100, type: WidthType.PERCENTAGE},
            rows: tableRows,
          })
        );
      } else if (b.kind === 'sidebar') {
        children.push(
          new Paragraph({
            children: [
              new TextRun({text: 'Sidebar: ', bold: true, color: '475569'}),
              new TextRun({text: b.text, italics: true, color: '334155'}),
            ],
            spacing: {before: 80, after: 80},
            indent: {left: 360},
          })
        );
      } else if (b.kind === 'caption') {
        children.push(
          new Paragraph({
            children: [new TextRun({text: b.text, italics: true, color: '64748B'})],
            spacing: {after: 100},
          })
        );
      } else {
        children.push(
          new Paragraph({
            text: b.text,
            spacing: {after: 120},
          })
        );
      }
    }
  }

  if (children.length === 0) {
    children.push(new Paragraph({text: ''}));
  }

  const doc = new Document({
    title,
    creator: 'FolioForge Offline OCR',
    sections: [{children}],
  });
  const buf = await Packer.toArrayBuffer(doc);
  return new Uint8Array(buf);
}

/**
 * Converts structured OCR blocks into editable Notebook `NoteBlock[]`
 * (headings, paragraphs, bullet lists, tables, and sidebar callouts).
 */
export function ocrPagesToNotebookBlocks(pages: OcrExportablePage[]): NoteBlock[] {
  const out: NoteBlock[] = [];
  for (const p of pages) {
    if (pages.length > 1) {
      out.push(createNoteBlock('h2', {text: `Page ${p.pageNumber}`}));
    }
    for (const b of visibleBlocks(p)) {
      if (b.kind === 'heading') {
        out.push(createNoteBlock('h1', {text: b.text}));
      } else if (b.kind === 'list') {
        for (const line of b.text.split(/\r?\n/).filter((l) => l.trim())) {
          out.push(
            createNoteBlock('paragraph', {
              text: `• ${line.replace(/^[-•*]\s+/, '')}`,
            })
          );
        }
      } else if (b.kind === 'table') {
        const rows =
          b.tableRows && b.tableRows.length > 0
            ? b.tableRows
            : b.text.split(/\r?\n/).map((r) => r.split(/\t|\|/).map((c) => c.trim()));
        const colCount = Math.max(1, ...rows.map((r) => r.length));
        const tableBlock = createNoteBlock('table');
        tableBlock.tableData = {
          id: `tbl-ocr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          rows: rows.map((r, rIdx) =>
            Array.from({length: colCount}, (_, cIdx) => ({
              text: r[cIdx] ?? '',
              bold: rIdx === 0,
              align: 'left' as const,
              wrapText: true,
            }))
          ),
          hasHeaderRow: true,
          borderColor: '#CBD5E1',
          borderStyle: 'all',
          headerBgColor: '#EFF4FB',
          headerTextColor: '#141B29',
          cellPaddingPx: 6,
        };
        out.push(tableBlock);
      } else if (b.kind === 'sidebar') {
        const callout = createNoteBlock('callout', {
          calloutKind: 'summary',
          text: b.text,
        });
        callout.calloutTitle = 'Sidebar / Infobox';
        out.push(callout);
      } else if (b.kind === 'caption') {
        out.push(createNoteBlock('quote', {text: b.text}));
      } else {
        out.push(createNoteBlock('paragraph', {text: b.text}));
      }
    }
  }
  return out;
}
