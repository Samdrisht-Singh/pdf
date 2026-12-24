import {
  PDFDocument,
  PageSizes,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from '@cantoo/pdf-lib';
import {
  Document as DocxDocument,
  HeadingLevel,
  Packer,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import * as fontkit from 'fontkit';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import {marked} from 'marked';
import PptxGenJS from 'pptxgenjs';
import * as XLSX from 'xlsx';
import {getLocalOcrAssetPaths} from './ocrEngine';
import {validatePdfBytes} from './pdfEngine';
import {destroyPdfDocument, loadPdfDocument} from './pdfjsLoader';

export interface PdfLineItem {
  text: string;
  x: number;
  width: number;
  fontSize: number;
}

export interface PdfExtractedLine {
  y: number;
  fontSize: number;
  text: string;
  columns: string[];
  isHeading: boolean;
}

export interface PdfExtractedPage {
  pageNumber: number;
  width: number;
  height: number;
  lines: PdfExtractedLine[];
  plainText: string;
}

export type DocBlock =
  | {type: 'heading'; level: 1 | 2 | 3; text: string}
  | {type: 'paragraph'; text: string}
  | {type: 'bullet'; text: string}
  | {type: 'code'; text: string}
  | {type: 'table'; rows: string[][]}
  | {type: 'pageBreak'};

export type OfficeSourceKind =
  | 'docx'
  | 'xlsx'
  | 'xls'
  | 'csv'
  | 'ods'
  | 'pptx'
  | 'odt'
  | 'md'
  | 'html'
  | 'rtf'
  | 'txt';

const DEVANAGARI_RE = /[\u0900-\u097F]/;
let cachedDevanagariFont: Uint8Array | null = null;

async function getDevanagariFontBytes(override?: Uint8Array): Promise<Uint8Array> {
  if (override) return override;
  if (cachedDevanagariFont) return cachedDevanagariFont;
  const {devanagariFontUrl} = getLocalOcrAssetPaths();
  const res = await fetch(devanagariFontUrl);
  if (!res.ok) {
    throw new Error(`Could not load self-hosted Devanagari font (${res.status}).`);
  }
  cachedDevanagariFont = new Uint8Array(await res.arrayBuffer());
  return cachedDevanagariFont;
}

export function detectOfficeSourceKind(fileName: string): {
  kind?: OfficeSourceKind;
  error?: string;
} {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'doc' || ext === 'ppt') {
    return {
      error: `Legacy binary .${ext} (OLE2) files cannot be converted locally in-browser without LibreOffice/MS Office. Save as .${ext}x first and upload again.`,
    };
  }
  const map: Record<string, OfficeSourceKind> = {
    docx: 'docx',
    xlsx: 'xlsx',
    xls: 'xls',
    csv: 'csv',
    ods: 'ods',
    pptx: 'pptx',
    odt: 'odt',
    md: 'md',
    markdown: 'md',
    html: 'html',
    htm: 'html',
    rtf: 'rtf',
    txt: 'txt',
  };
  if (ext in map) return {kind: map[ext]};
  return {
    error: `Unsupported format ".${ext || 'unknown'}". Supported Office/Doc formats: DOCX, XLSX, XLS, CSV, ODS, PPTX, ODT, MD, HTML, RTF, TXT.`,
  };
}

/**
 * Extracts structured lines, headings, and multi-column rows from a PDF using PDF.js
 * geometry (works identically in browser via self-hosted worker and in Node tests).
 */
export async function extractStructuredPdfPages(
  bytes: Uint8Array
): Promise<PdfExtractedPage[]> {
  const check = validatePdfBytes(bytes);
  if (!check.valid) throw new Error(check.error);

  const isBrowser = typeof window !== 'undefined' && typeof Worker !== 'undefined';
  let doc: {
    numPages: number;
    getPage: (n: number) => Promise<{
      getViewport: (o: {scale: number}) => {width: number; height: number};
      getTextContent: () => Promise<{items: unknown[]}>;
    }>;
  };
  let cleanup: () => Promise<void> | void;

  if (isBrowser) {
    const loaded = await loadPdfDocument(bytes);
    doc = loaded as unknown as typeof doc;
    cleanup = () => destroyPdfDocument(loaded);
  } else {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdfjs.getDocument({
      data: new Uint8Array(bytes),
      useSystemFonts: true,
      disableFontFace: true,
    });
    doc = (await task.promise) as unknown as typeof doc;
    cleanup = () => task.destroy();
  }

  try {
    const pages: PdfExtractedPage[] = [];

    for (let pNum = 1; pNum <= doc.numPages; pNum++) {
      const page = await doc.getPage(pNum);
      const vp = page.getViewport({scale: 1});
      const textContent = await page.getTextContent();

      const rawItems: Array<{str: string; x: number; y: number; w: number; fontSize: number}> = [];
      for (const item of textContent.items) {
        if (!item || typeof item !== 'object' || !('str' in item)) continue;
        const t = item as {
          str: string;
          transform?: number[];
          width?: number;
          height?: number;
        };
        const str = (t.str ?? '').replace(/\s+/g, ' ');
        if (!str.trim()) continue;
        const tr = t.transform ?? [12, 0, 0, 12, 0, 0];
        const fontSize = Math.max(
          6,
          Math.round(Math.hypot(tr[0], tr[1]) || t.height || 11)
        );
        rawItems.push({
          str,
          x: tr[4] ?? 0,
          y: tr[5] ?? 0,
          w: t.width ?? str.length * fontSize * 0.5,
          fontSize,
        });
      }

      // Compute median font size on page to distinguish headings from body copy
      const sizes = rawItems.map((i) => i.fontSize).sort((a, b) => a - b);
      const medianSize = sizes.length > 0 ? sizes[Math.floor(sizes.length / 2)] : 11;

      // Sort top-to-bottom (higher PDF Y first), then left-to-right
      rawItems.sort((a, b) => {
        if (Math.abs(b.y - a.y) > 3.5) return b.y - a.y;
        return a.x - b.x;
      });

      // Cluster into horizontal lines
      const lineGroups: Array<{y: number; items: PdfLineItem[]}> = [];
      for (const item of rawItems) {
        const last = lineGroups[lineGroups.length - 1];
        if (last && Math.abs(last.y - item.y) <= Math.max(4, item.fontSize * 0.45)) {
          last.items.push({
            text: item.str,
            x: item.x,
            width: item.w,
            fontSize: item.fontSize,
          });
        } else {
          lineGroups.push({
            y: item.y,
            items: [{text: item.str, x: item.x, width: item.w, fontSize: item.fontSize}],
          });
        }
      }

      const lines: PdfExtractedLine[] = [];
      for (const group of lineGroups) {
        group.items.sort((a, b) => a.x - b.x);
        const maxFont = Math.max(...group.items.map((i) => i.fontSize));

        // Split into columns when horizontal gap exceeds ~2.2x character width
        const columns: string[] = [];
        let currentCol = '';
        let prevEnd = -1;

        for (const it of group.items) {
          const trimmed = it.text.trim();
          if (!trimmed) continue;
          if (prevEnd < 0) {
            currentCol = trimmed;
          } else {
            const gap = it.x - prevEnd;
            if (gap > Math.max(18, it.fontSize * 1.8)) {
              columns.push(currentCol.trim());
              currentCol = trimmed;
            } else if (gap > 2) {
              currentCol += ' ' + trimmed;
            } else {
              currentCol += trimmed;
            }
          }
          prevEnd = it.x + it.width;
        }
        if (currentCol.trim()) columns.push(currentCol.trim());

        const text = columns.join('  ').trim();
        if (!text) continue;
        lines.push({
          y: group.y,
          fontSize: maxFont,
          text,
          columns,
          isHeading: maxFont >= medianSize * 1.25 && text.length <= 120,
        });
      }

      pages.push({
        pageNumber: pNum,
        width: vp.width,
        height: vp.height,
        lines,
        plainText: lines.map((l) => l.text).join('\n'),
      });
    }

    return pages;
  } finally {
    await cleanup();
  }
}

/* ========================================================================== *
 * A. PDF -> OFFICE / TEXT / HTML / MARKDOWN
 * ========================================================================== */

export async function pdfToPlainText(bytes: Uint8Array): Promise<string> {
  const pages = await extractStructuredPdfPages(bytes);
  return pages
    .map((p) => `=== Page ${p.pageNumber} ===\n${p.plainText}`)
    .join('\n\n');
}

export async function pdfToMarkdown(bytes: Uint8Array): Promise<string> {
  const pages = await extractStructuredPdfPages(bytes);
  return pages
    .map((p) => {
      const body = p.lines
        .map((line) => {
          if (line.isHeading) {
            return line.fontSize >= 17 ? `# ${line.text}` : `## ${line.text}`;
          }
          if (line.columns.length >= 2) {
            return `| ${line.columns.map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`;
          }
          return line.text;
        })
        .join('\n\n');
      return `<!-- Page ${p.pageNumber} -->\n${body}`;
    })
    .join('\n\n---\n\n');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function pdfToHtml(bytes: Uint8Array, title = 'Converted Document'): Promise<string> {
  const pages = await extractStructuredPdfPages(bytes);
  const sections = pages
    .map((p) => {
      const inner = p.lines
        .map((line) => {
          if (line.isHeading) {
            const tag = line.fontSize >= 17 ? 'h1' : 'h2';
            return `<${tag}>${escapeHtml(line.text)}</${tag}>`;
          }
          return `<p>${escapeHtml(line.text)}</p>`;
        })
        .join('\n    ');
      return `  <section data-page="${p.pageNumber}">\n    ${inner}\n  </section>`;
    })
    .join('\n  <hr />\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 820px; margin: 2rem auto; padding: 0 1.25rem; line-height: 1.6; color: #141B29; }
    h1 { font-size: 1.65rem; margin: 1.2rem 0 0.6rem; }
    h2 { font-size: 1.25rem; margin: 1rem 0 0.5rem; }
    p { margin: 0.45rem 0; }
    hr { border: 0; border-top: 1px solid #DDE2EA; margin: 2rem 0; }
  </style>
</head>
<body>
${sections}
</body>
</html>`;
}

export async function pdfToDocx(
  bytes: Uint8Array,
  title = 'Converted Document'
): Promise<Uint8Array> {
  const pages = await extractStructuredPdfPages(bytes);
  const children: Array<Paragraph | Table> = [];

  pages.forEach((page, pIdx) => {
    if (pIdx > 0) {
      children.push(new Paragraph({children: [new PageBreak()]}));
    }

    let pendingTableRows: string[][] = [];
    const flushTable = () => {
      if (pendingTableRows.length === 0) return;
      const maxCols = Math.max(...pendingTableRows.map((r) => r.length));
      const rows = pendingTableRows.map(
        (r) =>
          new TableRow({
            children: Array.from({length: maxCols}, (_, cIdx) => {
              return new TableCell({
                width: {size: Math.floor(100 / maxCols), type: WidthType.PERCENTAGE},
                children: [new Paragraph({text: r[cIdx] ?? ''})],
              });
            }),
          })
      );
      children.push(
        new Table({
          width: {size: 100, type: WidthType.PERCENTAGE},
          rows,
        })
      );
      pendingTableRows = [];
    };

    for (const line of page.lines) {
      if (line.columns.length >= 2 && !line.isHeading) {
        pendingTableRows.push(line.columns);
        continue;
      }
      flushTable();
      if (line.isHeading) {
        children.push(
          new Paragraph({
            text: line.text,
            heading:
              line.fontSize >= 17 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2,
            spacing: {before: 200, after: 100},
          })
        );
      } else {
        children.push(
          new Paragraph({
            children: [new TextRun({text: line.text, size: 22})],
            spacing: {after: 100},
          })
        );
      }
    }
    flushTable();
  });

  if (children.length === 0) {
    children.push(new Paragraph({text: '(No selectable text found in PDF. Run Offline OCR first for scanned documents.)'}));
  }

  const doc = new DocxDocument({
    creator: 'FolioForge',
    title,
    sections: [{children}],
  });

  if (typeof Blob !== 'undefined' && typeof window !== 'undefined') {
    const blob = await Packer.toBlob(doc);
    return new Uint8Array(await blob.arrayBuffer());
  }
  const buf = await Packer.toBuffer(doc);
  return new Uint8Array(buf);
}

export async function pdfToXlsx(bytes: Uint8Array): Promise<Uint8Array> {
  const pages = await extractStructuredPdfPages(bytes);
  const wb = XLSX.utils.book_new();

  for (const page of pages) {
    const aoa: string[][] =
      page.lines.length > 0
        ? page.lines.map((l) => (l.columns.length > 0 ? l.columns : [l.text]))
        : [['(No selectable text found on this page)']];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    XLSX.utils.book_append_sheet(wb, ws, `Page ${page.pageNumber}`.slice(0, 31));
  }

  const arr = XLSX.write(wb, {type: 'array', bookType: 'xlsx'}) as ArrayBuffer | Uint8Array;
  return new Uint8Array(arr);
}

export interface PptxBodyBlock {
  kind: 'subheading' | 'bullet' | 'paragraph';
  text: string;
}

export interface PptxPaginatedSlidePlan {
  pageNumber: number;
  slideIndexInPage: number; // 1-based
  totalSlidesForPage: number;
  heading: string | null;
  headingY: number;
  headingH: number;
  bodyY: number;
  bodyH: number;
  blocks: PptxBodyBlock[];
  footer: string;
}

const PPTX_CONTENT_WIDTH_IN = 8.8;
const PPTX_HEADING_FONT_PT = 22;
const PPTX_SUBHEADING_FONT_PT = 15.5;
const PPTX_BODY_FONT_PT = 13.5;
const PPTX_HEADING_Y_IN = 0.4;
const PPTX_MAX_BODY_BOTTOM_IN = 5.05;
const PPTX_BULLET_RE = /^([•●◦▪▫–—\-*]|\d+[.)]|[a-zA-Z][.)])\s+/;

function estimateWrappedLinesForInches(
  text: string,
  fontPt: number,
  widthIn: number
): number {
  const trimmed = text.trim();
  if (!trimmed) return 1;
  // Conservative proportional Arial char width (~0.56 * fontSize pt) so text never overflows box height
  const charsPerLine = Math.max(
    18,
    Math.floor((widthIn * 72) / (fontPt * 0.56))
  );
  const words = trimmed.split(/\s+/);
  let lines = 1;
  let lineLen = 0;
  for (const word of words) {
    if (word.length > charsPerLine) {
      if (lineLen > 0) {
        lines++;
        lineLen = 0;
      }
      const chunks = Math.ceil(word.length / charsPerLine);
      lines += Math.max(0, chunks - 1);
      lineLen = word.length % charsPerLine || charsPerLine;
      continue;
    }
    const nextLen = lineLen === 0 ? word.length : lineLen + 1 + word.length;
    if (nextLen > charsPerLine) {
      lines++;
      lineLen = word.length;
    } else {
      lineLen = nextLen;
    }
  }
  return Math.max(1, lines);
}

function estimateBlockHeightInches(block: PptxBodyBlock): number {
  if (block.kind === 'subheading') {
    const lines = estimateWrappedLinesForInches(
      block.text,
      PPTX_SUBHEADING_FONT_PT,
      PPTX_CONTENT_WIDTH_IN
    );
    return lines * 0.27 + 0.08;
  }
  const width =
    block.kind === 'bullet' ? PPTX_CONTENT_WIDTH_IN - 0.3 : PPTX_CONTENT_WIDTH_IN;
  const lines = estimateWrappedLinesForInches(
    block.text,
    PPTX_BODY_FONT_PT,
    width
  );
  // 13.5pt body at 1.2x line spacing = 0.225"/line -> 0.235" conservative + 0.055" paraSpaceAfter (4pt)
  return lines * 0.235 + 0.055;
}

function splitSentences(text: string): string[] {
  const matches = text.match(/[^.!?।]+(?:[.!?।]+["')\]”’]*|$)/g);
  if (!matches) return [text];
  return matches.map((s) => s.trim()).filter(Boolean);
}

function splitBlockToFitHeight(
  block: PptxBodyBlock,
  maxHeightIn: number
): {head: PptxBodyBlock | null; tail: PptxBodyBlock | null} {
  if (estimateBlockHeightInches(block) <= maxHeightIn) {
    return {head: block, tail: null};
  }

  // First try splitting on sentence boundaries
  const sentences = splitSentences(block.text);
  if (sentences.length > 1) {
    const headParts: string[] = [];
    let idx = 0;
    while (idx < sentences.length) {
      const candidateText =
        headParts.length > 0
          ? `${headParts.join(' ')} ${sentences[idx]}`
          : sentences[idx];
      if (
        estimateBlockHeightInches({...block, text: candidateText}) <= maxHeightIn
      ) {
        headParts.push(sentences[idx]);
        idx++;
      } else {
        break;
      }
    }
    if (headParts.length > 0) {
      const rest = sentences.slice(idx).join(' ').trim();
      return {
        head: {...block, text: headParts.join(' ')},
        tail: rest ? {...block, text: rest} : null,
      };
    }
  }

  // Fallback: split a single oversized sentence at word boundaries (never truncate)
  const words = block.text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    return {head: block, tail: null};
  }
  const headWords: string[] = [];
  let wIdx = 0;
  while (wIdx < words.length) {
    const candidateText =
      headWords.length > 0
        ? `${headWords.join(' ')} ${words[wIdx]}`
        : words[wIdx];
    if (
      estimateBlockHeightInches({...block, text: candidateText}) <= maxHeightIn
    ) {
      headWords.push(words[wIdx]);
      wIdx++;
    } else {
      break;
    }
  }
  if (headWords.length === 0) {
    return {head: null, tail: block};
  }
  const restWords = words.slice(wIdx).join(' ').trim();
  return {
    head: {...block, text: headWords.join(' ')},
    tail: restWords ? {...block, text: restWords} : null,
  };
}

/**
 * Pure pagination planner for a single extracted PDF page into 1..N widescreen
 * 16:9 PowerPoint slides. Never truncates text and guarantees every content box
 * stays strictly above the footer (y + h <= 5.05").
 */
export function paginatePageForPptx(
  page: PdfExtractedPage
): PptxPaginatedSlidePlan[] {
  if (page.lines.length === 0) {
    return [
      {
        pageNumber: page.pageNumber,
        slideIndexInPage: 1,
        totalSlidesForPage: 1,
        heading: null,
        headingY: PPTX_HEADING_Y_IN,
        headingH: 0,
        bodyY: 2.0,
        bodyH: 1.0,
        blocks: [],
        footer: `Page ${page.pageNumber}`,
      },
    ];
  }

  // Promote first line to slide heading if it is detected as a heading or a concise title
  let baseHeading: string | null = null;
  let bodySourceLines = page.lines;
  const firstLine = page.lines[0];
  if (
    firstLine &&
    (firstLine.isHeading ||
      (!PPTX_BULLET_RE.test(firstLine.text) &&
        firstLine.text.length <= 110 &&
        page.lines.length > 1))
  ) {
    baseHeading = firstLine.text.trim();
    bodySourceLines = page.lines.slice(1);
  }

  // Convert extracted PDF lines into structured blocks, merging tightly-spaced wrapped body lines
  const blocks: PptxBodyBlock[] = [];
  let prevLineY: number | null = null;
  let prevFontSize = 11;

  for (const line of bodySourceLines) {
    const trimmed = line.text.trim();
    if (!trimmed) continue;

    if (line.isHeading) {
      blocks.push({kind: 'subheading', text: trimmed});
      prevLineY = line.y;
      prevFontSize = line.fontSize;
      continue;
    }

    if (PPTX_BULLET_RE.test(trimmed)) {
      const cleaned = trimmed.replace(PPTX_BULLET_RE, '').trim() || trimmed;
      blocks.push({kind: 'bullet', text: cleaned});
      prevLineY = line.y;
      prevFontSize = line.fontSize;
      continue;
    }

    const lastBlock = blocks[blocks.length - 1];
    const verticalGap = prevLineY !== null ? prevLineY - line.y : 999;
    const isContinuationLine =
      lastBlock &&
      (lastBlock.kind === 'paragraph' || lastBlock.kind === 'bullet') &&
      verticalGap > 0 &&
      verticalGap <= prevFontSize * 1.55;

    if (isContinuationLine) {
      lastBlock.text = `${lastBlock.text} ${trimmed}`;
    } else {
      blocks.push({kind: 'paragraph', text: trimmed});
    }
    prevLineY = line.y;
    prevFontSize = line.fontSize;
  }

  // Compute slide vertical budget with conservative continuation heading reservation
  const sampleHeadingForHeight = baseHeading
    ? `${baseHeading} (cont. 9/9)`
    : null;
  const headingLines = sampleHeadingForHeight
    ? Math.min(
        3,
        estimateWrappedLinesForInches(
          sampleHeadingForHeight,
          PPTX_HEADING_FONT_PT,
          PPTX_CONTENT_WIDTH_IN
        )
      )
    : 0;
  const headingH = sampleHeadingForHeight
    ? Number(Math.min(1.05, Math.max(0.48, headingLines * 0.36 + 0.12)).toFixed(3))
    : 0;
  const bodyY = sampleHeadingForHeight
    ? Number((PPTX_HEADING_Y_IN + headingH + 0.12).toFixed(3))
    : 0.55;
  const maxBodyH = Number(
    Math.max(1.5, PPTX_MAX_BODY_BOTTOM_IN - bodyY).toFixed(3)
  );

  // Pack blocks across slides without truncation
  const slideBuckets: Array<{blocks: PptxBodyBlock[]; usedH: number}> = [];
  let currentBlocks: PptxBodyBlock[] = [];
  let currentH = 0;

  const flushSlide = () => {
    if (currentBlocks.length > 0) {
      slideBuckets.push({
        blocks: currentBlocks,
        usedH: Number(Math.min(maxBodyH, currentH).toFixed(3)),
      });
      currentBlocks = [];
      currentH = 0;
    }
  };

  const queue: PptxBodyBlock[] = [...blocks];
  let safetyCounter = 0;
  while (queue.length > 0 && safetyCounter < 10000) {
    safetyCounter++;
    const next = queue.shift()!;
    const h = estimateBlockHeightInches(next);

    if (currentH + h <= maxBodyH) {
      currentBlocks.push(next);
      currentH += h;
      continue;
    }

    // If current slide already has items and this block fits cleanly on a fresh slide,
    // move the whole block to the next slide (keeps paragraphs & subheadings intact)
    if (currentBlocks.length > 0 && h <= maxBodyH) {
      flushSlide();
      currentBlocks.push(next);
      currentH = h;
      continue;
    }

    // Otherwise split at sentence (or word) boundary to fill remaining space cleanly
    const availH =
      currentBlocks.length > 0 && maxBodyH - currentH < 0.6
        ? (flushSlide(), maxBodyH)
        : maxBodyH - currentH;

    const {head, tail} = splitBlockToFitHeight(next, Math.max(0.4, availH));
    if (head) {
      currentBlocks.push(head);
      currentH += estimateBlockHeightInches(head);
    }
    flushSlide();
    if (tail) {
      queue.unshift(tail);
    }
  }
  flushSlide();

  if (slideBuckets.length === 0) {
    slideBuckets.push({blocks: [], usedH: 0.5});
  }

  const totalSlides = slideBuckets.length;
  const titleBase = baseHeading ?? `Page ${page.pageNumber}`;

  return slideBuckets.map((bucket, idx) => {
    const k = idx + 1;
    const slideHeading =
      totalSlides > 1
        ? k === 1
          ? baseHeading ?? titleBase
          : `${titleBase} (cont. ${k}/${totalSlides})`
        : baseHeading;

    const actualHeadingLines = slideHeading
      ? Math.min(
          3,
          estimateWrappedLinesForInches(
            slideHeading,
            PPTX_HEADING_FONT_PT,
            PPTX_CONTENT_WIDTH_IN
          )
        )
      : 0;
    const actualHeadingH = slideHeading
      ? Number(
          Math.min(1.05, Math.max(0.48, actualHeadingLines * 0.36 + 0.12)).toFixed(
            3
          )
        )
      : 0;
    const actualBodyY = slideHeading
      ? Number((PPTX_HEADING_Y_IN + actualHeadingH + 0.12).toFixed(3))
      : 0.55;
    const actualBodyH = Number(
      Math.min(
        PPTX_MAX_BODY_BOTTOM_IN - actualBodyY,
        Math.max(0.5, bucket.usedH + 0.08)
      ).toFixed(3)
    );

    return {
      pageNumber: page.pageNumber,
      slideIndexInPage: k,
      totalSlidesForPage: totalSlides,
      heading: slideHeading,
      headingY: PPTX_HEADING_Y_IN,
      headingH: actualHeadingH,
      bodyY: actualBodyY,
      bodyH: actualBodyH,
      blocks: bucket.blocks,
      footer:
        totalSlides > 1
          ? `Page ${page.pageNumber} · Slide ${k}/${totalSlides}`
          : `Page ${page.pageNumber}`,
    };
  });
}

export interface PdfToPptxOptions {
  runOcr?: boolean;
  ocrLanguage?: 'eng' | 'hin' | 'eng+hin';
  ocrTextMode?: 'notes' | 'overlay';
  onProgress?: (status: string, current: number, total: number) => void;
  /** Optional override for automated Node tests */
  renderPageImage?: (pageNumber: number) => Promise<{
    bytes: Uint8Array;
    mime: 'image/png' | 'image/jpeg';
    width: number;
    height: number;
  }>;
  /** Optional override for automated Node tests */
  ocrPageRunner?: (
    pageNumber: number,
    img: {bytes: Uint8Array; mime: 'image/png' | 'image/jpeg'; width: number; height: number}
  ) => Promise<{text: string; blocks?: unknown[]}>;
}

function uint8ToBase64DataUrl(bytes: Uint8Array, mime: string): string {
  if (typeof Buffer !== 'undefined') {
    return `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;
  }
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

export async function pdfToPptx(
  bytes: Uint8Array,
  title = 'Converted Presentation',
  options?: PdfToPptxOptions
): Promise<Uint8Array> {
  const pages = await extractStructuredPdfPages(bytes);
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.author = 'FolioForge';
  pptx.title = title;

  const SLIDE_W = 10;
  const SLIDE_H = 5.625;
  const shouldRunOcr = options?.runOcr ?? true;
  const ocrTextMode = options?.ocrTextMode ?? 'notes';
  const ocrLang = options?.ocrLanguage ?? 'eng+hin';

  for (let pi = 0; pi < pages.length; pi++) {
    const page = pages[pi];
    const slidePlans = paginatePageForPptx(page);

    for (const plan of slidePlans) {
      const slide = pptx.addSlide();
      slide.background = {color: 'FFFFFF'};

      const isScannedOrImageOnly = plan.blocks.length === 0 && !plan.heading;

      if (isScannedOrImageOnly) {
        options?.onProgress?.(
          `Rendering scanned page ${page.pageNumber} for slide…`,
          pi + 1,
          pages.length
        );

        let imgInfo: {
          bytes: Uint8Array;
          mime: 'image/png' | 'image/jpeg';
          width: number;
          height: number;
        } | null = null;

        if (options?.renderPageImage) {
          imgInfo = await options.renderPageImage(page.pageNumber);
        } else if (typeof document !== 'undefined') {
          const {renderPdfPagesForOcr} = await import('./ocrEngine');
          const rendered = await renderPdfPagesForOcr(bytes, [page.pageNumber], {scale: 1.75});
          if (rendered[0]) {
            imgInfo = {
              bytes: rendered[0].imageBytes,
              mime: rendered[0].imageMime,
              width: rendered[0].width,
              height: rendered[0].height,
            };
          }
        }

        if (imgInfo) {
          const aspect = imgInfo.width / Math.max(1, imgInfo.height);
          const slideAspect = SLIDE_W / SLIDE_H;
          let drawW = SLIDE_W;
          let drawH = SLIDE_H;
          if (aspect > slideAspect) {
            drawH = SLIDE_W / Math.max(0.05, aspect);
          } else {
            drawW = SLIDE_H * aspect;
          }
          const drawX = (SLIDE_W - drawW) / 2;
          const drawY = (SLIDE_H - drawH) / 2;
          slide.addImage({
            data: uint8ToBase64DataUrl(imgInfo.bytes, imgInfo.mime),
            x: drawX,
            y: drawY,
            w: drawW,
            h: drawH,
          });

          if (shouldRunOcr) {
            options?.onProgress?.(
              `Running offline OCR on scanned page ${page.pageNumber}…`,
              pi + 1,
              pages.length
            );
            let extractedText = '';
            if (options?.ocrPageRunner) {
              const res = await options.ocrPageRunner(page.pageNumber, imgInfo);
              extractedText = (res.text ?? '').trim();
            } else if (typeof window !== 'undefined') {
              try {
                const {runOcrOnPages} = await import('./ocrEngine');
                const [res] = await runOcrOnPages(
                  [
                    {
                      pageNumber: page.pageNumber,
                      width: imgInfo.width,
                      height: imgInfo.height,
                      imageBytes: imgInfo.bytes,
                      imageMime: imgInfo.mime,
                    },
                  ],
                  ocrLang
                );
                extractedText = (res?.text ?? '').trim();
              } catch {
                extractedText = '';
              }
            }

            if (extractedText) {
              if (ocrTextMode === 'overlay') {
                slide.addText(extractedText, {
                  x: drawX + 0.15,
                  y: drawY + 0.15,
                  w: Math.max(1, drawW - 0.3),
                  h: Math.max(1, drawH - 0.3),
                  fontSize: 10,
                  color: '1E293B',
                  fill: {color: 'FFFFFF', transparency: 88},
                  fontFace: 'Arial',
                  valign: 'top',
                });
              } else {
                slide.addNotes(extractedText);
              }
            }
          }
        }
        continue;
      }

      if (plan.heading) {
        slide.addText(plan.heading, {
          x: 0.6,
          y: plan.headingY,
          w: PPTX_CONTENT_WIDTH_IN,
          h: plan.headingH,
          fontSize: PPTX_HEADING_FONT_PT,
          bold: true,
          color: '141B29',
          fontFace: 'Arial',
          valign: 'top',
        });
      }

      if (plan.blocks.length > 0) {
        const textRuns: PptxGenJS.TextProps[] = plan.blocks.map((block, bIdx) => {
          const isLast = bIdx === plan.blocks.length - 1;
          if (block.kind === 'subheading') {
            return {
              text: block.text,
              options: {
                fontSize: PPTX_SUBHEADING_FONT_PT,
                bold: true,
                color: '0F172A',
                fontFace: 'Arial',
                breakLine: !isLast,
                paraSpaceBefore: bIdx === 0 ? 0 : 6,
                paraSpaceAfter: 4,
              },
            };
          }
          if (block.kind === 'bullet') {
            return {
              text: block.text,
              options: {
                fontSize: PPTX_BODY_FONT_PT,
                color: '334155',
                fontFace: 'Arial',
                bullet: true,
                breakLine: !isLast,
                paraSpaceAfter: 4,
              },
            };
          }
          return {
            text: block.text,
            options: {
              fontSize: PPTX_BODY_FONT_PT,
              color: '334155',
              fontFace: 'Arial',
              breakLine: !isLast,
              paraSpaceAfter: 5,
            },
          };
        });

        slide.addText(textRuns, {
          x: 0.6,
          y: plan.bodyY,
          w: PPTX_CONTENT_WIDTH_IN,
          h: Math.min(plan.bodyH, PPTX_MAX_BODY_BOTTOM_IN - plan.bodyY),
          valign: 'top',
          fontFace: 'Arial',
          lineSpacingMultiple: 1.2,
        });
      }

      slide.addText(plan.footer, {
        x: 6.4,
        y: 5.2,
        w: 3.0,
        h: 0.3,
        fontSize: 9.5,
        color: '94A3B8',
        align: 'right',
        fontFace: 'Arial',
      });
    }
  }

  const raw = (await pptx.write({outputType: 'uint8array'})) as Uint8Array;
  return new Uint8Array(raw);
}

/* ========================================================================== *
 * B. SHARED STRUCTURED BLOCKS -> PDF RENDERER (WITH DEVANAGARI SUPPORT)
 * ========================================================================== */

function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function wrapTextToWidth(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const out: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      let width = 0;
      try {
        width = font.widthOfTextAtSize(candidate, fontSize);
      } catch {
        width = candidate.length * fontSize * 0.55;
      }
      if (!line || width <= maxWidth) {
        line = candidate;
      } else {
        out.push(line);
        line = word;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

export interface RenderBlocksOptions {
  title?: string;
  pageSize?: 'A4' | 'Letter' | 'Legal' | 'Widescreen16x9';
  landscape?: boolean;
  devanagariFontBytes?: Uint8Array;
}

export async function renderDocBlocksToPdf(
  blocks: DocBlock[],
  options?: RenderBlocksOptions
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await doc.embedFont(StandardFonts.Courier);

  const hasDevanagari = blocks.some((b) => {
    if (b.type === 'pageBreak') return false;
    if (b.type === 'table') {
      return b.rows.some((r) => r.some((cell) => DEVANAGARI_RE.test(cell)));
    }
    return DEVANAGARI_RE.test(b.text);
  });

  let devanagariFont: PDFFont | null = null;
  if (hasDevanagari) {
    doc.registerFontkit(fontkit as never);
    const fontBytes = await getDevanagariFontBytes(options?.devanagariFontBytes);
    devanagariFont = await doc.embedFont(fontBytes, {subset: true});
  }

  let baseDims: [number, number] =
    options?.pageSize === 'Letter'
      ? [...PageSizes.Letter]
      : options?.pageSize === 'Legal'
        ? [...PageSizes.Legal]
        : options?.pageSize === 'Widescreen16x9'
          ? [960, 540]
          : [...PageSizes.A4];

  if (options?.landscape && baseDims[0] < baseDims[1]) {
    baseDims = [baseDims[1], baseDims[0]];
  }

  const [pageW, pageH] = baseDims;
  const marginX = 48;
  const marginTop = 52;
  const marginBottom = 48;
  const contentW = pageW - marginX * 2;

  let page: PDFPage = doc.addPage([pageW, pageH]);
  let cursorY = pageH - marginTop;

  const newPage = () => {
    page = doc.addPage([pageW, pageH]);
    cursorY = pageH - marginTop;
  };

  const ensureSpace = (neededPt: number) => {
    if (cursorY - neededPt < marginBottom) {
      newPage();
    }
  };

  const pickFontAndText = (
    raw: string,
    preferBold: boolean,
    preferMono = false
  ): {font: PDFFont; safe: string} => {
    if (DEVANAGARI_RE.test(raw) && devanagariFont) {
      return {font: devanagariFont, safe: raw};
    }
    const font = preferMono ? fontMono : preferBold ? fontBold : fontRegular;
    return {font, safe: sanitizeWinAnsi(raw)};
  };

  for (const block of blocks) {
    if (block.type === 'pageBreak') {
      if (cursorY < pageH - marginTop - 8) {
        newPage();
      }
      continue;
    }

    if (block.type === 'heading') {
      const size = block.level === 1 ? 18 : block.level === 2 ? 14.5 : 12;
      const lineH = size * 1.35;
      const {font, safe} = pickFontAndText(block.text.trim(), true);
      if (!safe) continue;
      const lines = wrapTextToWidth(safe, font, size, contentW);
      ensureSpace(lineH * lines.length + 12);
      cursorY -= block.level === 1 ? 8 : 5;
      for (const line of lines) {
        try {
          page.drawText(line, {
            x: marginX,
            y: cursorY - size,
            size,
            font,
            color: rgb(0.08, 0.11, 0.16),
          });
        } catch {
          // skip unsupported char
        }
        cursorY -= lineH;
      }
      cursorY -= 6;
      continue;
    }

    if (block.type === 'paragraph' || block.type === 'bullet' || block.type === 'code') {
      const isCode = block.type === 'code';
      const size = isCode ? 9.5 : 10.5;
      const lineH = size * 1.42;
      const indent = block.type === 'bullet' ? 14 : isCode ? 10 : 0;
      const prefix = block.type === 'bullet' ? '- ' : '';
      const {font, safe} = pickFontAndText(`${prefix}${block.text}`, false, isCode);
      if (!safe.trim()) {
        cursorY -= 6;
        continue;
      }
      const lines = wrapTextToWidth(safe, font, size, contentW - indent);
      for (const line of lines) {
        ensureSpace(lineH + 4);
        if (isCode) {
          page.drawRectangle({
            x: marginX,
            y: cursorY - lineH + 2,
            width: contentW,
            height: lineH,
            color: rgb(0.95, 0.96, 0.98),
          });
        }
        try {
          page.drawText(line, {
            x: marginX + indent,
            y: cursorY - size,
            size,
            font,
            color: isCode ? rgb(0.15, 0.2, 0.28) : rgb(0.14, 0.17, 0.23),
          });
        } catch {
          // skip unsupported glyph
        }
        cursorY -= lineH;
      }
      cursorY -= 5;
      continue;
    }

    if (block.type === 'table') {
      const rows = block.rows.filter((r) => r.some((c) => c.trim().length > 0));
      if (rows.length === 0) continue;
      const colCount = Math.min(
        10,
        Math.max(1, Math.max(...rows.map((r) => r.length)))
      );
      const colW = contentW / colCount;
      const fontSize = colCount >= 7 ? 8 : 9;
      const cellPad = 4;
      const lineH = fontSize * 1.3;

      rows.forEach((row, rIdx) => {
        const isHeader = rIdx === 0;
        const wrappedCells = Array.from({length: colCount}, (_, cIdx) => {
          const rawCell = String(row[cIdx] ?? '').trim();
          const {font, safe} = pickFontAndText(rawCell, isHeader);
          return {
            font,
            lines: safe
              ? wrapTextToWidth(safe, font, fontSize, Math.max(20, colW - cellPad * 2)).slice(0, 6)
              : [''],
          };
        });

        const maxLines = Math.max(1, ...wrappedCells.map((c) => c.lines.length));
        const rowH = maxLines * lineH + cellPad * 2;
        ensureSpace(rowH + 2);

        const rowTopY = cursorY;
        const rowBottomY = rowTopY - rowH;

        for (let c = 0; c < colCount; c++) {
          const cellX = marginX + c * colW;
          page.drawRectangle({
            x: cellX,
            y: rowBottomY,
            width: colW,
            height: rowH,
            color: isHeader ? rgb(0.93, 0.95, 0.97) : rgb(1, 1, 1),
            borderColor: rgb(0.8, 0.84, 0.89),
            borderWidth: 0.6,
          });

          const cell = wrappedCells[c];
          cell.lines.forEach((line, lIdx) => {
            if (!line) return;
            try {
              page.drawText(line, {
                x: cellX + cellPad,
                y: rowTopY - cellPad - fontSize - lIdx * lineH,
                size: fontSize,
                font: cell.font,
                color: isHeader ? rgb(0.08, 0.11, 0.16) : rgb(0.18, 0.22, 0.29),
              });
            } catch {
              // ignore unmapped glyph
            }
          });
        }

        cursorY = rowBottomY;
      });
      cursorY -= 10;
    }
  }

  doc.setTitle(options?.title ?? 'Converted PDF');
  doc.setCreator('FolioForge Offline Converter');
  return new Uint8Array(await doc.save({useObjectStreams: true}));
}

/* ========================================================================== *
 * C. OFFICE / DOCS -> PDF CONVERTERS
 * ========================================================================== */

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, h) => String.fromCodePoint(parseInt(h, 16)));
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
}

/**
 * Parses HTML string safely (zero DOM script execution) into structured DocBlocks.
 */
export function parseHtmlToDocBlocks(html: string): DocBlock[] {
  const bounded = html.length > 10 * 1024 * 1024 ? html.slice(0, 10 * 1024 * 1024) : html;
  const clean = bounded
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<head[\s\S]*?<\/head>/gi, '')
    .replace(/<(iframe|object|embed|svg)[\s\S]*?<\/\1>/gi, '')
    .replace(/<(iframe|object|embed)[^>]*\/?>/gi, '');

  const blocks: DocBlock[] = [];
  const tokenRe =
    /<(h[1-4]|p|li|pre|table)[^>]*>([\s\S]*?)<\/\1>/gi;

  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(clean)) !== null) {
    const tag = match[1].toLowerCase();
    const inner = match[2];

    if (tag === 'table') {
      const rows: string[][] = [];
      const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
      let rm: RegExpExecArray | null;
      while ((rm = rowRe.exec(inner)) !== null) {
        const cells: string[] = [];
        const cellRe = /<(?:td|th)[^>]*>([\s\S]*?)<\/(?:td|th)>/gi;
        let cm: RegExpExecArray | null;
        while ((cm = cellRe.exec(rm[1])) !== null) {
          cells.push(stripTags(cm[1]));
        }
        if (cells.length > 0) rows.push(cells);
      }
      if (rows.length > 0) blocks.push({type: 'table', rows});
      continue;
    }

    const text = stripTags(inner);
    if (!text) continue;

    if (tag === 'h1') blocks.push({type: 'heading', level: 1, text});
    else if (tag === 'h2') blocks.push({type: 'heading', level: 2, text});
    else if (tag === 'h3' || tag === 'h4') blocks.push({type: 'heading', level: 3, text});
    else if (tag === 'li') blocks.push({type: 'bullet', text});
    else if (tag === 'pre') blocks.push({type: 'code', text});
    else blocks.push({type: 'paragraph', text});
  }

  if (blocks.length === 0) {
    const fallback = stripTags(clean);
    if (fallback) blocks.push({type: 'paragraph', text: fallback});
  }
  return blocks;
}

export async function docxToPdf(
  bytes: Uint8Array,
  options?: RenderBlocksOptions
): Promise<Uint8Array> {
  const input =
    typeof Buffer !== 'undefined' && typeof window === 'undefined'
      ? {buffer: Buffer.from(bytes)}
      : {arrayBuffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer};
  const {value: html} = await mammoth.convertToHtml(input);
  const blocks = parseHtmlToDocBlocks(html);
  if (blocks.length === 0) {
    blocks.push({type: 'paragraph', text: '(Empty Word document)'});
  }
  return renderDocBlocksToPdf(blocks, options);
}

export async function spreadsheetToPdf(
  bytes: Uint8Array,
  options?: RenderBlocksOptions
): Promise<Uint8Array> {
  if (bytes.byteLength > 20 * 1024 * 1024) {
    throw new Error('Spreadsheet file exceeds the 20 MB safety limit.');
  }
  const wb = XLSX.read(bytes, {
    type: 'array',
    cellFormula: false,
    cellHTML: false,
    cellNF: false,
    bookVBA: false,
    sheetRows: 5000,
  });
  const blocks: DocBlock[] = [];
  let maxCols = 1;

  const safeSheetNames = wb.SheetNames.filter(
    (name) =>
      name !== '__proto__' &&
      name !== 'constructor' &&
      name !== 'prototype' &&
      Object.prototype.hasOwnProperty.call(wb.Sheets, name)
  );

  safeSheetNames.forEach((sheetName, idx) => {
    if (idx > 0) blocks.push({type: 'pageBreak'});
    blocks.push({type: 'heading', level: 2, text: sheetName});
    const sheet = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
    });
    const strRows = rows
      .map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '')) : []))
      .filter((r) => r.some((c) => c.trim().length > 0));

    for (const r of strRows) {
      if (r.length > maxCols) maxCols = r.length;
    }
    if (strRows.length > 0) {
      blocks.push({type: 'table', rows: strRows});
    } else {
      blocks.push({type: 'paragraph', text: '(Empty worksheet)'});
    }
  });

  return renderDocBlocksToPdf(blocks, {
    ...options,
    landscape: options?.landscape ?? maxCols >= 6,
  });
}

export async function pptxToPdf(
  bytes: Uint8Array,
  options?: RenderBlocksOptions
): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(bytes);
  const slidePaths = Object.keys(zip.files)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
      return na - nb;
    });

  if (slidePaths.length === 0) {
    throw new Error('No slides found inside this PPTX archive.');
  }

  const blocks: DocBlock[] = [];
  for (let i = 0; i < slidePaths.length; i++) {
    if (i > 0) blocks.push({type: 'pageBreak'});
    const xml = await zip.files[slidePaths[i]].async('string');
    const paraRe = /<a:p\b[\s\S]*?<\/a:p>/gi;
    const textRe = /<a:t[^>]*>([\s\S]*?)<\/a:t>/gi;

    const slideLines: string[] = [];
    let pm: RegExpExecArray | null;
    while ((pm = paraRe.exec(xml)) !== null) {
      let line = '';
      let tm: RegExpExecArray | null;
      while ((tm = textRe.exec(pm[0])) !== null) {
        line += decodeHtmlEntities(tm[1]);
      }
      if (line.trim()) slideLines.push(line.trim());
    }

    if (slideLines.length === 0) {
      blocks.push({type: 'heading', level: 2, text: `Slide ${i + 1}`});
      blocks.push({type: 'paragraph', text: '(Slide contains only non-text media or shapes)'});
    } else {
      blocks.push({type: 'heading', level: 1, text: slideLines[0]});
      for (let j = 1; j < slideLines.length; j++) {
        blocks.push({type: 'bullet', text: slideLines[j]});
      }
    }
  }

  return renderDocBlocksToPdf(blocks, {
    ...options,
    pageSize: 'Widescreen16x9',
  });
}

export async function odtToPdf(
  bytes: Uint8Array,
  options?: RenderBlocksOptions
): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(bytes);
  const contentFile = zip.files['content.xml'];
  if (!contentFile) {
    throw new Error('Invalid ODT archive: content.xml missing.');
  }
  const xml = await contentFile.async('string');
  const blocks: DocBlock[] = [];

  const nodeRe = /<(text:h|text:p|table:table)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = nodeRe.exec(xml)) !== null) {
    const tag = m[1].toLowerCase();
    const inner = m[2];
    if (tag === 'table:table') {
      const rows: string[][] = [];
      const rowRe = /<table:table-row\b[^>]*>([\s\S]*?)<\/table:table-row>/gi;
      let rm: RegExpExecArray | null;
      while ((rm = rowRe.exec(inner)) !== null) {
        const cells: string[] = [];
        const cellRe = /<table:table-cell\b[^>]*>([\s\S]*?)<\/table:table-cell>/gi;
        let cm: RegExpExecArray | null;
        while ((cm = cellRe.exec(rm[1])) !== null) {
          cells.push(stripTags(cm[1]));
        }
        if (cells.length > 0) rows.push(cells);
      }
      if (rows.length > 0) blocks.push({type: 'table', rows});
      continue;
    }

    const text = stripTags(inner);
    if (!text) continue;
    if (tag === 'text:h') blocks.push({type: 'heading', level: 1, text});
    else blocks.push({type: 'paragraph', text});
  }

  if (blocks.length === 0) {
    blocks.push({type: 'paragraph', text: '(Empty ODT document)'});
  }
  return renderDocBlocksToPdf(blocks, options);
}

export async function markdownToPdf(
  markdown: string,
  options?: RenderBlocksOptions
): Promise<Uint8Array> {
  const html = await marked.parse(markdown, {async: true});
  const blocks = parseHtmlToDocBlocks(html);
  return renderDocBlocksToPdf(blocks, options);
}

export async function htmlToPdf(
  html: string,
  options?: RenderBlocksOptions
): Promise<Uint8Array> {
  const blocks = parseHtmlToDocBlocks(html);
  return renderDocBlocksToPdf(blocks, options);
}

/**
 * Lightweight RTF-to-plain-blocks parser: skips font/color/stylesheet headers,
 * decodes \par, \line, \tab, \'xx hex escapes, and \uN Unicode codepoints.
 */
export function parseRtfToText(rtf: string): string {
  const skipDestinations = new Set([
    'fonttbl',
    'colortbl',
    'stylesheet',
    'info',
    'pict',
    'object',
    'header',
    'footer',
    'listtable',
    'listoverridetable',
  ]);
  const stack: Array<{uc: number; skip: boolean}> = [];
  let uc = 1;
  let skip = false;
  let out = '';
  let i = 0;

  while (i < rtf.length) {
    const ch = rtf[i];
    if (ch === '{') {
      stack.push({uc, skip});
      i++;
      continue;
    }
    if (ch === '}') {
      const prev = stack.pop();
      if (prev) {
        uc = prev.uc;
        skip = prev.skip;
      }
      i++;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      i++;
      continue;
    }
    if (ch === '\\') {
      i++;
      if (i >= rtf.length) break;
      const next = rtf[i];
      if (next === '\\' || next === '{' || next === '}') {
        if (!skip) out += next;
        i++;
        continue;
      }
      if (next === '*') {
        skip = true;
        i++;
        continue;
      }
      if (next === "'") {
        const hex = rtf.slice(i + 1, i + 3);
        const code = parseInt(hex, 16);
        if (!skip && !Number.isNaN(code)) out += String.fromCharCode(code);
        i += 3;
        continue;
      }
      if (next === '~') {
        if (!skip) out += ' ';
        i++;
        continue;
      }

      // Control word
      const m = /^([a-zA-Z]+)(-?\d+)? ?/.exec(rtf.slice(i));
      if (!m) {
        i++;
        continue;
      }
      const word = m[1].toLowerCase();
      const param = m[2] !== undefined ? parseInt(m[2], 10) : undefined;
      i += m[0].length;

      if (skipDestinations.has(word)) {
        skip = true;
      } else if (word === 'uc' && param !== undefined) {
        uc = Math.max(0, param);
      } else if (word === 'u' && param !== undefined) {
        const cp = param < 0 ? param + 65536 : param;
        if (!skip) out += String.fromCodePoint(cp);
        // Skip `uc` fallback replacement characters
        let skipped = 0;
        while (skipped < uc && i < rtf.length) {
          if (rtf[i] === '\\' && rtf[i + 1] === "'") {
            i += 4;
          } else {
            i++;
          }
          skipped++;
        }
      } else if (!skip) {
        if (word === 'par' || word === 'line') out += '\n';
        else if (word === 'tab') out += '    ';
      }
      continue;
    }

    if (!skip) out += ch;
    i++;
  }

  return out.replace(/\n{3,}/g, '\n\n').trim();
}

export async function rtfToPdf(
  rtfText: string,
  options?: RenderBlocksOptions
): Promise<Uint8Array> {
  const plain = parseRtfToText(rtfText);
  return textToPdf(plain || '(Empty RTF document)', options);
}

export async function textToPdf(
  text: string,
  options?: RenderBlocksOptions
): Promise<Uint8Array> {
  const paragraphs = text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const blocks: DocBlock[] =
    paragraphs.length > 0
      ? paragraphs.map((p) => ({type: 'paragraph' as const, text: p}))
      : [{type: 'paragraph', text: '(Empty text document)'}];

  return renderDocBlocksToPdf(blocks, options);
}

export async function convertFileToPdf(
  fileName: string,
  bytes: Uint8Array,
  options?: RenderBlocksOptions
): Promise<{pdfBytes: Uint8Array; kind: OfficeSourceKind}> {
  const detected = detectOfficeSourceKind(fileName);
  if (!detected.kind) {
    throw new Error(detected.error ?? 'Unsupported file type.');
  }
  const kind = detected.kind;
  const title = fileName.replace(/\.[^.]+$/, '');
  const opts = {...options, title};

  switch (kind) {
    case 'docx':
      return {kind, pdfBytes: await docxToPdf(bytes, opts)};
    case 'xlsx':
    case 'xls':
    case 'csv':
    case 'ods':
      return {kind, pdfBytes: await spreadsheetToPdf(bytes, opts)};
    case 'pptx':
      return {kind, pdfBytes: await pptxToPdf(bytes, opts)};
    case 'odt':
      return {kind, pdfBytes: await odtToPdf(bytes, opts)};
    case 'md':
      return {kind, pdfBytes: await markdownToPdf(new TextDecoder('utf-8').decode(bytes), opts)};
    case 'html':
      return {kind, pdfBytes: await htmlToPdf(new TextDecoder('utf-8').decode(bytes), opts)};
    case 'rtf':
      return {kind, pdfBytes: await rtfToPdf(new TextDecoder('latin1').decode(bytes), opts)};
    case 'txt':
      return {kind, pdfBytes: await textToPdf(new TextDecoder('utf-8').decode(bytes), opts)};
  }
}
