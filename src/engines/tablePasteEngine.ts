import {rgb, type PDFFont, type PDFPage} from '@cantoo/pdf-lib';
import type {
  StructuredTableCell,
  StructuredTableData,
} from '../types/document';
import {evaluateTableCell} from './tableFormulaEngine';

export interface ParsedTablePasteResult {
  table: StructuredTableData;
  source: 'html' | 'markdown' | 'tsv';
  /** Optional plain text before the pasted table */
  beforeText?: string;
  /** Optional plain text after the pasted table */
  afterText?: string;
}

function makeTableId(): string {
  return `tbl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function cleanHtmlCellText(innerHtml: string): string {
  return decodeHtmlEntities(
    innerHtml
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((ln) => ln.replace(/[ \t]+/g, ' ').trim())
    .filter((ln, idx, arr) => ln.length > 0 || (idx > 0 && idx < arr.length - 1))
    .join('\n')
    .trim();
}

function normalizeRows(rawRows: StructuredTableCell[][]): StructuredTableCell[][] {
  const nonEmpty = rawRows.filter((r) => r.length > 0);
  if (nonEmpty.length === 0) return [];
  const maxCols = Math.max(
    1,
    Math.min(16, nonEmpty.reduce((m, r) => Math.max(m, r.length), 0))
  );
  return nonEmpty.map((row) => {
    const trimmed = row.slice(0, maxCols);
    while (trimmed.length < maxCols) {
      trimmed.push({text: ''});
    }
    return trimmed;
  });
}

/**
 * Pure zero-DOM HTML `<table>` parser (works identically in Browser and Node.js).
 * Preserves every `<th>` / `<td>` cell boundary so cells never mash together.
 */
export function parseHtmlTable(html: string): StructuredTableData | null {
  if (!html || !/<table\b/i.test(html)) return null;

  const tableMatch = html.match(/<table\b[^>]*>([\s\S]*?)<\/table>/i);
  if (!tableMatch) return null;
  const tableBody = tableMatch[1];

  const rowMatches = tableBody.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi);
  if (!rowMatches || rowMatches.length === 0) return null;

  const parsedRows: StructuredTableCell[][] = [];
  let firstRowHasTh = false;
  const hasThead = /<thead\b/i.test(tableBody);

  for (let rIdx = 0; rIdx < rowMatches.length; rIdx++) {
    const trHtml = rowMatches[rIdx];
    const cellRegex = /<(th|td)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
    const cells: StructuredTableCell[] = [];
    let m: RegExpExecArray | null;

    while ((m = cellRegex.exec(trHtml)) !== null) {
      const tag = m[1].toLowerCase();
      const attrs = m[2] || '';
      const inner = m[3] || '';
      if (rIdx === 0 && tag === 'th') firstRowHasTh = true;

      const text = cleanHtmlCellText(inner);
      const isBold =
        tag === 'th' ||
        /<(b|strong)\b/i.test(inner) ||
        /font-weight\s*:\s*(bold|[6-9]00)/i.test(attrs);
      let align: 'left' | 'center' | 'right' | undefined;
      const alignMatch =
        attrs.match(/align\s*=\s*["']?(left|center|right)["']?/i) ||
        attrs.match(/text-align\s*:\s*(left|center|right)/i);
      if (alignMatch) {
        align = alignMatch[1].toLowerCase() as 'left' | 'center' | 'right';
      }

      const colspanMatch = attrs.match(/colspan\s*=\s*["']?(\d+)["']?/i);
      const colspan = Math.max(
        1,
        Math.min(8, colspanMatch ? parseInt(colspanMatch[1], 10) : 1)
      );

      cells.push({
        text,
        ...(isBold ? {bold: true} : {}),
        ...(align ? {align} : {}),
      });
      for (let c = 1; c < colspan; c++) {
        cells.push({text: ''});
      }
    }

    if (cells.length > 0) {
      parsedRows.push(cells);
    }
  }

  const normalized = normalizeRows(parsedRows);
  if (normalized.length === 0) return null;
  const colCount = normalized[0].length;
  // Require at least 2 columns OR at least 2 rows to treat as a structured table
  if (colCount < 2 && normalized.length < 2) return null;

  return {
    id: makeTableId(),
    rows: normalized,
    hasHeaderRow: firstRowHasTh || hasThead || normalized.length >= 2,
    borderColor: '#CBD5E1',
    headerBgColor: '#F1F5F9',
    headerTextColor: '#0F172A',
    cellPaddingPx: 6,
  };
}

const MD_SEPARATOR_CELL_RE = /^:?-{2,}:?$/;

function splitMarkdownPipeRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  // Split on unescaped pipes
  const cells: string[] = [];
  let cur = '';
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
      cur += '|';
      i++;
    } else if (trimmed[i] === '|') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += trimmed[i];
    }
  }
  cells.push(cur.trim());
  return cells;
}

/**
 * Parses Markdown pipe tables (`| Col A | Col B |\n| :--- | ---: |\n| 1 | 2 |`)
 * and returns any surrounding non-table text cleanly.
 */
export function parseMarkdownPipeTable(
  text: string
): ParsedTablePasteResult | null {
  if (!text || !text.includes('|')) return null;
  const lines = text.replace(/\r\n?/g, '\n').split('\n');

  // Find contiguous block of pipe lines containing a separator line
  let startIdx = -1;
  let sepIdx = -1;

  for (let i = 0; i < lines.length - 1; i++) {
    const headerLine = lines[i].trim();
    const sepLine = lines[i + 1].trim();
    if (!headerLine.includes('|') || !sepLine.includes('|')) continue;
    const sepCells = splitMarkdownPipeRow(sepLine);
    if (
      sepCells.length >= 2 &&
      sepCells.every((c) => MD_SEPARATOR_CELL_RE.test(c.trim()))
    ) {
      startIdx = i;
      sepIdx = i + 1;
      break;
    }
  }

  if (startIdx === -1 || sepIdx === -1) return null;

  let endIdx = sepIdx;
  while (endIdx + 1 < lines.length) {
    const candidate = lines[endIdx + 1].trim();
    if (!candidate || !candidate.includes('|')) break;
    endIdx++;
  }

  const sepCells = splitMarkdownPipeRow(lines[sepIdx]);
  const colAligns: Array<'left' | 'center' | 'right'> = sepCells.map((c) => {
    const s = c.trim();
    if (s.startsWith(':') && s.endsWith(':')) return 'center';
    if (s.endsWith(':')) return 'right';
    return 'left';
  });

  const headerCells = splitMarkdownPipeRow(lines[startIdx]).map((txt, idx) => ({
    text: txt,
    bold: true,
    align: colAligns[idx] ?? 'left',
  }));

  const bodyRows: StructuredTableCell[][] = [];
  for (let i = sepIdx + 1; i <= endIdx; i++) {
    const rawCells = splitMarkdownPipeRow(lines[i]);
    if (rawCells.every((c) => c === '')) continue;
    bodyRows.push(
      rawCells.map((txt, idx) => ({
        text: txt,
        align: colAligns[idx] ?? 'left',
      }))
    );
  }

  const normalized = normalizeRows([headerCells, ...bodyRows]);
  if (normalized.length < 2 || normalized[0].length < 2) return null;

  const beforeText = lines.slice(0, startIdx).join('\n').trim() || undefined;
  const afterText = lines.slice(endIdx + 1).join('\n').trim() || undefined;

  return {
    table: {
      id: makeTableId(),
      rows: normalized,
      hasHeaderRow: true,
      borderColor: '#CBD5E1',
      headerBgColor: '#F1F5F9',
      headerTextColor: '#0F172A',
      cellPaddingPx: 6,
    },
    source: 'markdown',
    beforeText,
    afterText,
  };
}

/**
 * Parses tab-separated (TSV) tables (e.g. copied from Excel, Google Sheets, Calc, or terminals).
 */
export function parseTsvTable(text: string): ParsedTablePasteResult | null {
  if (!text || !text.includes('\t')) return null;
  const rawLines = text.replace(/\r\n?/g, '\n').split('\n');

  // Identify longest contiguous run of tab-containing lines (>= 2 lines, >= 2 cols)
  let bestStart = -1;
  let bestEnd = -1;
  let curStart = -1;

  for (let i = 0; i < rawLines.length; i++) {
    const ln = rawLines[i];
    const hasTabs = ln.includes('\t') && ln.trim().length > 0;
    if (hasTabs) {
      if (curStart === -1) curStart = i;
      if (i - curStart > bestEnd - bestStart) {
        bestStart = curStart;
        bestEnd = i;
      }
    } else {
      curStart = -1;
    }
  }

  if (bestStart === -1 || bestEnd - bestStart + 1 < 2) return null;

  const tableLines = rawLines.slice(bestStart, bestEnd + 1);
  const parsedRows: StructuredTableCell[][] = tableLines.map((ln, rowIdx) =>
    ln.split('\t').map((cellText) => ({
      text: cellText.trim(),
      ...(rowIdx === 0 ? {bold: true} : {}),
    }))
  );

  const colCounts = parsedRows.map((r) => r.length);
  const maxCols = Math.max(...colCounts);
  if (maxCols < 2) return null;

  const normalized = normalizeRows(parsedRows);
  const beforeText = rawLines.slice(0, bestStart).join('\n').trim() || undefined;
  const afterText = rawLines.slice(bestEnd + 1).join('\n').trim() || undefined;

  return {
    table: {
      id: makeTableId(),
      rows: normalized,
      hasHeaderRow: true,
      borderColor: '#CBD5E1',
      headerBgColor: '#F1F5F9',
      headerTextColor: '#0F172A',
      cellPaddingPx: 6,
    },
    source: 'tsv',
    beforeText,
    afterText,
  };
}

/**
 * Primary entry point for structured clipboard table detection.
 * Checks HTML `<table>` first, then Markdown pipe tables, then TSV.
 */
export function detectAndParsePastedTable(clipboard: {
  html?: string | null;
  text?: string | null;
}): ParsedTablePasteResult | null {
  if (clipboard.html) {
    const htmlTable = parseHtmlTable(clipboard.html);
    if (htmlTable) {
      return {table: htmlTable, source: 'html'};
    }
  }
  if (clipboard.text) {
    const md = parseMarkdownPipeTable(clipboard.text);
    if (md) return md;
    const tsv = parseTsvTable(clipboard.text);
    if (tsv) return tsv;
  }
  return null;
}

export function updateTableCell(
  table: StructuredTableData,
  rowIdx: number,
  colIdx: number,
  patch: Partial<StructuredTableCell>
): StructuredTableData {
  return {
    ...table,
    rows: table.rows.map((row, r) =>
      r !== rowIdx
        ? row
        : row.map((cell, c) => (c !== colIdx ? cell : {...cell, ...patch}))
    ),
  };
}

export function addTableRow(
  table: StructuredTableData,
  atIndex?: number
): StructuredTableData {
  const cols = Math.max(1, table.rows[0]?.length ?? 2);
  const blankRow: StructuredTableCell[] = Array.from({length: cols}, () => ({
    text: '',
  }));
  const rows = [...table.rows];
  const insertAt =
    typeof atIndex === 'number'
      ? Math.max(0, Math.min(rows.length, atIndex))
      : rows.length;
  rows.splice(insertAt, 0, blankRow);
  return {...table, rows};
}

export function addTableColumn(
  table: StructuredTableData,
  atIndex?: number
): StructuredTableData {
  const cols = table.rows[0]?.length ?? 0;
  if (cols >= 16) return table;
  const insertAt =
    typeof atIndex === 'number' ? Math.max(0, Math.min(cols, atIndex)) : cols;
  const rows = table.rows.map((row, rIdx) => {
    const next = [...row];
    next.splice(insertAt, 0, {
      text: '',
      ...(rIdx === 0 && table.hasHeaderRow ? {bold: true} : {}),
    });
    return next;
  });
  return {...table, rows, colWidths: undefined};
}

export function deleteTableRow(
  table: StructuredTableData,
  rowIdx: number
): StructuredTableData {
  if (table.rows.length <= 1) return table;
  return {
    ...table,
    rows: table.rows.filter((_, idx) => idx !== rowIdx),
  };
}

export function deleteTableColumn(
  table: StructuredTableData,
  colIdx: number
): StructuredTableData {
  const cols = table.rows[0]?.length ?? 0;
  if (cols <= 1) return table;
  return {
    ...table,
    rows: table.rows.map((row) => row.filter((_, idx) => idx !== colIdx)),
    colWidths: undefined,
  };
}

// ============================================================================
// CRISP VECTOR PDF TABLE BAKING (@cantoo/pdf-lib)
// Shared by Edited PDF Export (pdfAnnotateEngine) & Notebook PDF Export
// ============================================================================

function hexToPdfRgb(hex: string, fallback: [number, number, number] = [0.08, 0.11, 0.16]) {
  const clean = (hex || '').replace('#', '').trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return rgb(r / 255, g / 255, b / 255);
    }
  }
  return rgb(fallback[0], fallback[1], fallback[2]);
}

function sanitizePdfText(text: string, allowUnicode: boolean): string {
  const normalized = text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/\u00A0/g, ' ');
  if (allowUnicode) return normalized;
  return normalized.replace(/[^\x20-\x7E\xA1-\xFF\n]/g, ' ');
}

function wrapCellText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
  allowUnicode: boolean
): string[] {
  const safe = sanitizePdfText(text, allowUnicode);
  const paragraphs = safe.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const trial = current ? `${current} ${word}` : word;
      let width = 0;
      try {
        width = font.widthOfTextAtSize(trial, fontSize);
      } catch {
        width = trial.length * fontSize * 0.55;
      }
      if (width <= maxWidth || !current) {
        current = trial;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
}

export interface DrawVectorTableOptions {
  page: PDFPage;
  table: StructuredTableData;
  x: number;
  /** Top Y coordinate in PDF points (origin bottom-left) */
  topY: number;
  width: number;
  fontRegular: PDFFont;
  fontBold: PDFFont;
  unicodeFont?: PDFFont | null;
  fontSize?: number;
  textColorHex?: string;
  borderColorHex?: string;
  headerBgHex?: string;
  bodyBgHex?: string;
  /** Minimum bottom Y allowed on this page (stops cleanly if reached) */
  minBottomY?: number;
}

export interface DrawVectorTableResult {
  renderedHeightPt: number;
  bottomY: number;
  rowsRendered: number;
}

/**
 * Draws a crisp vector table (tinted header row, clean cell padding, wrapped text,
 * alignment, and 0.75pt vector grid borders) directly onto a `@cantoo/pdf-lib` PDFPage.
 */
export function drawVectorTableOnPdfPage(
  opts: DrawVectorTableOptions
): DrawVectorTableResult {
  const {
    page,
    table,
    x,
    topY,
    width,
    fontRegular,
    fontBold,
    unicodeFont = null,
    fontSize = 9.5,
    textColorHex = '#141B29',
    borderColorHex = table.borderColor || '#CBD5E1',
    headerBgHex = table.headerBgColor || '#EFF4FB',
    bodyBgHex = '#FFFFFF',
    minBottomY = 18,
  } = opts;

  if (!table.rows || table.rows.length === 0) {
    return {renderedHeightPt: 0, bottomY: topY, rowsRendered: 0};
  }

  const colCount = Math.max(1, table.rows[0].length);
  const padX = Math.max(4, Math.min(10, (table.cellPaddingPx ?? 6) * 0.75));
  const padY = Math.max(3.5, Math.min(8, (table.cellPaddingPx ?? 6) * 0.65));
  const lineH = fontSize * 1.28;

  // Compute column widths (respect custom colWidths or use smart proportional content weighting)
  let colFractions: number[];
  if (table.colWidths && table.colWidths.length === colCount) {
    const sum = table.colWidths.reduce((s, v) => s + Math.max(0.04, v), 0) || 1;
    colFractions = table.colWidths.map((v) => Math.max(0.04, v) / sum);
  } else {
    const weights = Array.from({length: colCount}, (_, cIdx) => {
      let maxLen = 6;
      for (const row of table.rows) {
        const len = (row[cIdx]?.text ?? '').trim().length;
        if (len > maxLen) maxLen = len;
      }
      return Math.min(36, Math.max(8, Math.sqrt(maxLen) * 3.2));
    });
    const wSum = weights.reduce((s, v) => s + v, 0) || colCount;
    colFractions = weights.map((w) => w / wSum);
  }
  const colWidths = colFractions.map((f) => Math.max(24, width * f));

  const borderRgb = hexToPdfRgb(borderColorHex, [0.78, 0.83, 0.88]);
  const headerRgb = hexToPdfRgb(headerBgHex, [0.94, 0.96, 0.99]);
  const bodyRgb = hexToPdfRgb(bodyBgHex, [1, 1, 1]);
  const defaultTextRgb = hexToPdfRgb(textColorHex, [0.08, 0.11, 0.16]);

  const rowCount = table.rows.length;
  const computedRows: Array<{
    isHeader: boolean;
    rowHeight: number;
    wrappedCells: Array<{
      lines: string[];
      font: PDFFont;
      cell: StructuredTableCell;
    }>;
  }> = [];

  for (let rIdx = 0; rIdx < rowCount; rIdx++) {
    const row = table.rows[rIdx] ?? [];
    const isHeader = rIdx === 0 && Boolean(table.hasHeaderRow);

    const wrappedCells: Array<{
      lines: string[];
      font: PDFFont;
      cell: StructuredTableCell;
    }> = [];
    let maxLineCount = 1;

    for (let cIdx = 0; cIdx < colCount; cIdx++) {
      const cell = row[cIdx] ?? {text: ''};
      const evalRes = evaluateTableCell(table, rIdx, cIdx);
      const displayStr = table.showFormulas ? cell.text : evalRes.displayValue;
      const safeDisplay = displayStr.replace(/₹/g, 'Rs.');
      const hasUnicode = /[^\x20-\x7E\xA1-\xFF\n]/.test(safeDisplay);
      const useUnicode = Boolean(hasUnicode && unicodeFont);
      const chosenFont = useUnicode
        ? unicodeFont!
        : isHeader || cell.bold
          ? fontBold
          : fontRegular;
      const spanCols = Math.max(1, Math.min(colCount - cIdx, cell.colSpan ?? 1));
      let spanW = 0;
      for (let s = 0; s < spanCols; s++) spanW += colWidths[cIdx + s] ?? 0;
      const cellMaxW = Math.max(14, spanW - padX * 2);
      const lines = cell.mergedInto
        ? ['']
        : wrapCellText(
            safeDisplay,
            chosenFont,
            fontSize,
            cellMaxW,
            useUnicode
          );
      if ((cell.rowSpan ?? 1) === 1 && lines.length > maxLineCount) {
        maxLineCount = lines.length;
      }
      wrappedCells.push({lines, font: chosenFont, cell});
    }

    const rowHeight = Math.max(fontSize + padY * 2, maxLineCount * lineH + padY * 2);
    computedRows.push({isHeader, rowHeight, wrappedCells});
  }

  let cursorTopY = topY;
  let rowsRendered = 0;
  const borderStyle = table.borderStyle ?? 'all';

  for (let rIdx = 0; rIdx < rowCount; rIdx++) {
    const {isHeader, rowHeight, wrappedCells} = computedRows[rIdx];
    if (cursorTopY - rowHeight < minBottomY && rowsRendered > 0) {
      break;
    }

    const rowBottomY = cursorTopY - rowHeight;
    let cellX = x;

    for (let cIdx = 0; cIdx < colCount; cIdx++) {
      const colW = colWidths[cIdx];
      const {lines, font, cell} = wrappedCells[cIdx];
      if (cell.mergedInto) {
        cellX += colW;
        continue;
      }
      const spanCols = Math.max(1, Math.min(colCount - cIdx, cell.colSpan ?? 1));
      const spanRows = Math.max(1, Math.min(rowCount - rIdx, cell.rowSpan ?? 1));
      let drawColW = 0;
      for (let s = 0; s < spanCols; s++) drawColW += colWidths[cIdx + s] ?? 0;
      let drawRowH = 0;
      for (let sr = 0; sr < spanRows; sr++) {
        drawRowH += computedRows[rIdx + sr]?.rowHeight ?? rowHeight;
      }
      const cellBottomY = cursorTopY - drawRowH;

      const fillRgb = cell.bgColor
        ? hexToPdfRgb(cell.bgColor)
        : isHeader
          ? headerRgb
          : bodyRgb;
      const txtRgb = cell.textColor
        ? hexToPdfRgb(cell.textColor)
        : isHeader && table.headerTextColor
          ? hexToPdfRgb(table.headerTextColor)
          : defaultTextRgb;

      // Cell fill + crisp vector border
      page.drawRectangle({
        x: cellX,
        y: cellBottomY,
        width: drawColW,
        height: drawRowH,
        color: fillRgb,
        borderColor: borderStyle === 'all' ? borderRgb : undefined,
        borderWidth: borderStyle === 'all' ? 0.75 : 0,
      });

      if (borderStyle === 'horizontal') {
        page.drawLine({
          start: {x: cellX, y: cellBottomY},
          end: {x: cellX + drawColW, y: cellBottomY},
          thickness: 0.65,
          color: borderRgb,
        });
      }

      // Cell wrapped text lines
      const align = cell.align ?? 'left';
      lines.forEach((ln, lIdx) => {
        if (!ln) return;
        let lineW = 0;
        try {
          lineW = font.widthOfTextAtSize(ln, fontSize);
        } catch {
          lineW = ln.length * fontSize * 0.52;
        }
        const drawX =
          align === 'center'
            ? cellX + Math.max(padX, (drawColW - lineW) / 2)
            : align === 'right'
              ? cellX + Math.max(padX, drawColW - padX - lineW)
              : cellX + padX;
        const drawY = cursorTopY - padY - fontSize * 0.85 - lIdx * lineH;
        try {
          page.drawText(ln, {
            x: drawX,
            y: drawY,
            size: fontSize,
            font,
            color: txtRgb,
          });
        } catch {
          // Safe fallback if a glyph cannot be encoded by WinAnsi
        }
      });

      cellX += colW;
    }

    cursorTopY = rowBottomY;
    rowsRendered++;
  }

  return {
    renderedHeightPt: Math.max(0, topY - cursorTopY),
    bottomY: cursorTopY,
    rowsRendered,
  };
}
