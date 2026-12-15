import type {
  StructuredTableCell,
  StructuredTableData,
  TableNumberFormat,
} from '../types/document';
import {
  colIndexToLetter,
  letterToColIndex,
  evaluateTableCell,
} from './tableFormulaEngine';

export interface TableCellCoord {
  row: number;
  col: number;
}

export interface TableCellRange {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

export interface TableSelectionState {
  anchor: TableCellCoord;
  focus: TableCellCoord;
  range: TableCellRange | null;
  /** Non-contiguous extra cells toggled via Ctrl/Cmd+Click */
  extraCells: TableCellCoord[];
  mode: 'cells' | 'rows' | 'cols' | 'all';
}

export interface TableClipboardPayload {
  tsv: string;
  html: string;
  rows: number;
  cols: number;
}

export interface TableStylePreset {
  id: string;
  label: string;
  headerBgColor: string;
  headerTextColor: string;
  borderColor: string;
  borderStyle: 'all' | 'outer' | 'horizontal' | 'none';
  bandedRows: boolean;
  bandBgColor: string;
}

export const TABLE_STYLE_PRESETS: TableStylePreset[] = [
  {
    id: 'classic-slate',
    label: 'Classic Slate',
    headerBgColor: '#F1F5F9',
    headerTextColor: '#141B29',
    borderColor: '#CBD5E1',
    borderStyle: 'all',
    bandedRows: false,
    bandBgColor: '#F8FAFC',
  },
  {
    id: 'academic-navy',
    label: 'Academic Navy',
    headerBgColor: '#1E3A8A',
    headerTextColor: '#FFFFFF',
    borderColor: '#93C5FD',
    borderStyle: 'all',
    bandedRows: true,
    bandBgColor: '#EFF6FF',
  },
  {
    id: 'emerald-ledger',
    label: 'Emerald Ledger',
    headerBgColor: '#065F46',
    headerTextColor: '#FFFFFF',
    borderColor: '#A7F3D0',
    borderStyle: 'horizontal',
    bandedRows: true,
    bandBgColor: '#ECFDF5',
  },
  {
    id: 'warm-amber',
    label: 'Warm Notebook',
    headerBgColor: '#92400E',
    headerTextColor: '#FFFFFF',
    borderColor: '#FDE68A',
    borderStyle: 'all',
    bandedRows: true,
    bandBgColor: '#FFFBEB',
  },
  {
    id: 'rose-accent',
    label: 'Crimson Accent',
    headerBgColor: '#991B1B',
    headerTextColor: '#FFFFFF',
    borderColor: '#FECACA',
    borderStyle: 'horizontal',
    bandedRows: true,
    bandBgColor: '#FEF2F2',
  },
  {
    id: 'monochrome-print',
    label: 'Print Minimal',
    headerBgColor: '#111827',
    headerTextColor: '#FFFFFF',
    borderColor: '#4B5563',
    borderStyle: 'horizontal',
    bandedRows: false,
    bandBgColor: '#F9FAFB',
  },
];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function getTableDims(table: StructuredTableData): {
  rowCount: number;
  colCount: number;
} {
  const rowCount = table.rows.length;
  const colCount = table.rows[0]?.length ?? 0;
  return {rowCount, colCount};
}

export function normalizeRange(range: TableCellRange): TableCellRange {
  return {
    r1: Math.min(range.r1, range.r2),
    c1: Math.min(range.c1, range.c2),
    r2: Math.max(range.r1, range.r2),
    c2: Math.max(range.c1, range.c2),
  };
}

export function selectCellRange(
  anchor: TableCellCoord,
  focus: TableCellCoord = anchor
): TableSelectionState {
  return {
    anchor,
    focus,
    range: normalizeRange({
      r1: anchor.row,
      c1: anchor.col,
      r2: focus.row,
      c2: focus.col,
    }),
    extraCells: [],
    mode: 'cells',
  };
}

export function extendSelectionByArrow(
  sel: TableSelectionState,
  arrow: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight',
  table: StructuredTableData
): TableSelectionState {
  const {rowCount, colCount} = getTableDims(table);
  if (rowCount === 0 || colCount === 0) return sel;
  const dr = arrow === 'ArrowDown' ? 1 : arrow === 'ArrowUp' ? -1 : 0;
  const dc = arrow === 'ArrowRight' ? 1 : arrow === 'ArrowLeft' ? -1 : 0;
  const nextFocus: TableCellCoord = {
    row: clamp(sel.focus.row + dr, 0, rowCount - 1),
    col: clamp(sel.focus.col + dc, 0, colCount - 1),
  };
  return {
    ...sel,
    focus: nextFocus,
    range: normalizeRange({
      r1: sel.anchor.row,
      c1: sel.anchor.col,
      r2: nextFocus.row,
      c2: nextFocus.col,
    }),
    mode: 'cells',
  };
}

export function toggleCtrlCell(
  sel: TableSelectionState,
  coord: TableCellCoord
): TableSelectionState {
  const inRange =
    sel.range !== null &&
    coord.row >= sel.range.r1 &&
    coord.row <= sel.range.r2 &&
    coord.col >= sel.range.c1 &&
    coord.col <= sel.range.c2;

  const existingIdx = sel.extraCells.findIndex(
    (c) => c.row === coord.row && c.col === coord.col
  );

  if (existingIdx !== -1) {
    const nextExtra = sel.extraCells.filter((_, i) => i !== existingIdx);
    return {...sel, extraCells: nextExtra};
  }

  if (inRange) {
    // Expand range into individual cells minus toggled coord if user Ctrl-clicks inside range
    const expanded: TableCellCoord[] = [];
    for (let r = sel.range!.r1; r <= sel.range!.r2; r++) {
      for (let c = sel.range!.c1; c <= sel.range!.c2; c++) {
        if (r === coord.row && c === coord.col) continue;
        expanded.push({row: r, col: c});
      }
    }
    const merged = [...expanded, ...sel.extraCells];
    const first = merged[0] ?? coord;
    return {
      anchor: first,
      focus: first,
      range: null,
      extraCells: merged,
      mode: 'cells',
    };
  }

  return {
    ...sel,
    focus: coord,
    extraCells: [...sel.extraCells, coord],
  };
}

export function selectRowHeader(
  rowIndex: number,
  table: StructuredTableData
): TableSelectionState {
  const {rowCount, colCount} = getTableDims(table);
  const r = clamp(rowIndex, 0, Math.max(0, rowCount - 1));
  const lastCol = Math.max(0, colCount - 1);
  return {
    anchor: {row: r, col: 0},
    focus: {row: r, col: lastCol},
    range: {r1: r, c1: 0, r2: r, c2: lastCol},
    extraCells: [],
    mode: 'rows',
  };
}

export function selectColHeader(
  colIndex: number,
  table: StructuredTableData
): TableSelectionState {
  const {rowCount, colCount} = getTableDims(table);
  const c = clamp(colIndex, 0, Math.max(0, colCount - 1));
  const lastRow = Math.max(0, rowCount - 1);
  return {
    anchor: {row: 0, col: c},
    focus: {row: lastRow, col: c},
    range: {r1: 0, c1: c, r2: lastRow, c2: c},
    extraCells: [],
    mode: 'cols',
  };
}

export function selectHeaderRange(
  axis: 'row' | 'col',
  startIdx: number,
  endIdx: number,
  table: StructuredTableData
): TableSelectionState {
  const {rowCount, colCount} = getTableDims(table);
  if (axis === 'row') {
    const r1 = clamp(Math.min(startIdx, endIdx), 0, Math.max(0, rowCount - 1));
    const r2 = clamp(Math.max(startIdx, endIdx), 0, Math.max(0, rowCount - 1));
    const lastCol = Math.max(0, colCount - 1);
    return {
      anchor: {row: startIdx, col: 0},
      focus: {row: endIdx, col: lastCol},
      range: {r1, c1: 0, r2, c2: lastCol},
      extraCells: [],
      mode: 'rows',
    };
  }
  const c1 = clamp(Math.min(startIdx, endIdx), 0, Math.max(0, colCount - 1));
  const c2 = clamp(Math.max(startIdx, endIdx), 0, Math.max(0, colCount - 1));
  const lastRow = Math.max(0, rowCount - 1);
  return {
    anchor: {row: 0, col: startIdx},
    focus: {row: lastRow, col: endIdx},
    range: {r1: 0, c1, r2: lastRow, c2},
    extraCells: [],
    mode: 'cols',
  };
}

export function selectAllTableCells(
  table: StructuredTableData
): TableSelectionState {
  const {rowCount, colCount} = getTableDims(table);
  const lastRow = Math.max(0, rowCount - 1);
  const lastCol = Math.max(0, colCount - 1);
  return {
    anchor: {row: 0, col: 0},
    focus: {row: lastRow, col: lastCol},
    range: {r1: 0, c1: 0, r2: lastRow, c2: lastCol},
    extraCells: [],
    mode: 'all',
  };
}

export function getSelectedCells(
  sel: TableSelectionState | null,
  table: StructuredTableData
): TableCellCoord[] {
  if (!sel) return [];
  const {rowCount, colCount} = getTableDims(table);
  const seen = new Set<string>();
  const out: TableCellCoord[] = [];

  const push = (r: number, c: number) => {
    if (r < 0 || r >= rowCount || c < 0 || c >= colCount) return;
    const key = `${r},${c}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({row: r, col: c});
  };

  if (sel.range) {
    const norm = normalizeRange(sel.range);
    for (let r = norm.r1; r <= norm.r2; r++) {
      for (let c = norm.c1; c <= norm.c2; c++) {
        push(r, c);
      }
    }
  }
  for (const extra of sel.extraCells) {
    push(extra.row, extra.col);
  }
  return out;
}

export function isCellSelected(
  sel: TableSelectionState | null,
  row: number,
  col: number
): boolean {
  if (!sel) return false;
  if (sel.range) {
    const n = normalizeRange(sel.range);
    if (row >= n.r1 && row <= n.r2 && col >= n.c1 && col <= n.c2) {
      return true;
    }
  }
  return sel.extraCells.some((c) => c.row === row && c.col === col);
}

export function getSelectionBoundingRange(
  sel: TableSelectionState | null,
  table: StructuredTableData
): TableCellRange | null {
  const cells = getSelectedCells(sel, table);
  if (cells.length === 0) return null;
  let r1 = Infinity;
  let c1 = Infinity;
  let r2 = -Infinity;
  let c2 = -Infinity;
  for (const cell of cells) {
    if (cell.row < r1) r1 = cell.row;
    if (cell.col < c1) c1 = cell.col;
    if (cell.row > r2) r2 = cell.row;
    if (cell.col > c2) c2 = cell.col;
  }
  return {r1, c1, r2, c2};
}

export function applyFormatToSelection(
  table: StructuredTableData,
  sel: TableSelectionState,
  patch: Partial<
    Pick<
      StructuredTableCell,
      | 'bold'
      | 'italic'
      | 'underline'
      | 'textColor'
      | 'bgColor'
      | 'align'
      | 'wrapText'
      | 'numberFormat'
      | 'fontSize'
      | 'fontFamily'
    >
  >
): StructuredTableData {
  const selected = new Set(
    getSelectedCells(sel, table).map((c) => `${c.row},${c.col}`)
  );
  if (selected.size === 0) return table;
  return {
    ...table,
    rows: table.rows.map((row, r) =>
      row.map((cell, c) =>
        selected.has(`${r},${c}`) ? {...cell, ...patch} : cell
      )
    ),
  };
}

export function clearSelectedCells(
  table: StructuredTableData,
  sel: TableSelectionState
): StructuredTableData {
  const selected = new Set(
    getSelectedCells(sel, table).map((c) => `${c.row},${c.col}`)
  );
  if (selected.size === 0) return table;
  return {
    ...table,
    rows: table.rows.map((row, r) =>
      row.map((cell, c) =>
        selected.has(`${r},${c}`) ? {...cell, text: ''} : cell
      )
    ),
  };
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function copySelectionToClipboardData(
  table: StructuredTableData,
  sel: TableSelectionState
): TableClipboardPayload {
  const box = getSelectionBoundingRange(sel, table);
  if (!box) {
    return {tsv: '', html: '<table></table>', rows: 0, cols: 0};
  }
  const selectedSet = new Set(
    getSelectedCells(sel, table).map((c) => `${c.row},${c.col}`)
  );
  const tsvLines: string[] = [];
  const htmlRows: string[] = [];

  for (let r = box.r1; r <= box.r2; r++) {
    const tsvCols: string[] = [];
    const htmlCols: string[] = [];
    for (let c = box.c1; c <= box.c2; c++) {
      const val = selectedSet.has(`${r},${c}`)
        ? table.rows[r]?.[c]?.text ?? ''
        : '';
      tsvCols.push(val.replace(/\t/g, ' ').replace(/\r?\n/g, ' '));
      htmlCols.push(`<td>${escapeHtmlText(val)}</td>`);
    }
    tsvLines.push(tsvCols.join('\t'));
    htmlRows.push(`<tr>${htmlCols.join('')}</tr>`);
  }

  return {
    tsv: tsvLines.join('\n'),
    html: `<table>${htmlRows.join('')}</table>`,
    rows: box.r2 - box.r1 + 1,
    cols: box.c2 - box.c1 + 1,
  };
}

export function cutSelection(
  table: StructuredTableData,
  sel: TableSelectionState
): {table: StructuredTableData; clipboard: TableClipboardPayload} {
  const clipboard = copySelectionToClipboardData(table, sel);
  const nextTable = clearSelectedCells(table, sel);
  return {table: nextTable, clipboard};
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function parseHtmlTableGrid(html: string): string[][] | null {
  if (!/<table[\s>]/i.test(html)) return null;
  const trMatches = html.match(/<tr[\s\S]*?<\/tr>/gi);
  if (!trMatches || trMatches.length === 0) return null;
  const grid: string[][] = [];
  for (const tr of trMatches) {
    const cellMatches = tr.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/gi);
    if (!cellMatches || cellMatches.length === 0) continue;
    const rowValues = cellMatches.map((cellHtml) => {
      const stripped = cellHtml
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '');
      return decodeHtmlEntities(stripped).trim();
    });
    grid.push(rowValues);
  }
  return grid.length > 0 ? grid : null;
}

function parsePlainTextGrid(text: string): string[][] {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  // Strip single trailing empty line commonly added by Excel copy
  if (lines.length > 1 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines.map((line) => line.split('\t'));
}

export function pasteClipboardIntoTable(
  table: StructuredTableData,
  target: TableCellCoord,
  payload: {html?: string; text?: string}
): StructuredTableData {
  const grid =
    (payload.html ? parseHtmlTableGrid(payload.html) : null) ??
    (payload.text ? parsePlainTextGrid(payload.text) : null);
  if (!grid || grid.length === 0) return table;

  const pasteRows = grid.length;
  const pasteCols = Math.max(...grid.map((r) => r.length), 1);
  const {rowCount, colCount} = getTableDims(table);

  const nextRowCount = Math.min(200, Math.max(rowCount, target.row + pasteRows));
  const nextColCount = Math.min(30, Math.max(colCount, target.col + pasteCols));

  const nextRows: StructuredTableCell[][] = Array.from(
    {length: nextRowCount},
    (_, r) => {
      const existingRow = table.rows[r];
      return Array.from({length: nextColCount}, (_, c) =>
        existingRow?.[c] ? {...existingRow[c]} : {text: ''}
      );
    }
  );

  for (let dr = 0; dr < pasteRows; dr++) {
    const tr = target.row + dr;
    if (tr >= nextRowCount) break;
    for (let dc = 0; dc < grid[dr].length; dc++) {
      const tc = target.col + dc;
      if (tc >= nextColCount) break;
      nextRows[tr][tc] = {
        ...nextRows[tr][tc],
        text: grid[dr][dc] ?? '',
      };
    }
  }

  let nextColWidths = table.colWidths;
  if (nextColCount !== colCount) {
    nextColWidths = Array.from({length: nextColCount}, () => 1 / nextColCount);
  }

  return {
    ...table,
    rows: nextRows,
    colWidths: nextColWidths,
  };
}

export function insertRowsAtSelection(
  table: StructuredTableData,
  sel: TableSelectionState,
  where: 'above' | 'below'
): StructuredTableData {
  const box = getSelectionBoundingRange(sel, table);
  const {colCount} = getTableDims(table);
  const count = box ? box.r2 - box.r1 + 1 : 1;
  const insertAt = box
    ? where === 'above'
      ? box.r1
      : box.r2 + 1
    : table.rows.length;

  const blanks: StructuredTableCell[][] = Array.from({length: count}, () =>
    Array.from({length: colCount}, () => ({text: ''}))
  );
  const nextRows = [...table.rows];
  nextRows.splice(insertAt, 0, ...blanks);
  return {...table, rows: nextRows};
}

export function deleteSelectedRows(
  table: StructuredTableData,
  sel: TableSelectionState
): StructuredTableData {
  const box = getSelectionBoundingRange(sel, table);
  if (!box) return table;
  const remaining = table.rows.filter((_, r) => r < box.r1 || r > box.r2);
  if (remaining.length === 0) {
    // Keep at least 1 empty row so the table stays valid
    const colCount = table.rows[0]?.length ?? 1;
    return {
      ...table,
      rows: [Array.from({length: colCount}, () => ({text: ''}))],
    };
  }
  return {...table, rows: remaining};
}

function normalizeColWidths(widths: number[]): number[] {
  const safe = widths.map((w) => Math.max(0.04, w));
  const total = safe.reduce((a, b) => a + b, 0);
  if (total <= 0) return safe.map(() => 1 / Math.max(1, safe.length));
  return safe.map((w) => w / total);
}

export function insertColsAtSelection(
  table: StructuredTableData,
  sel: TableSelectionState,
  where: 'left' | 'right'
): StructuredTableData {
  const box = getSelectionBoundingRange(sel, table);
  const {colCount} = getTableDims(table);
  const count = box ? box.c2 - box.c1 + 1 : 1;
  const insertAt = box
    ? where === 'left'
      ? box.c1
      : box.c2 + 1
    : colCount;

  const nextRows = table.rows.map((row) => {
    const copy = [...row];
    const blanks: StructuredTableCell[] = Array.from({length: count}, () => ({
      text: '',
    }));
    copy.splice(insertAt, 0, ...blanks);
    return copy;
  });

  const baseWidths =
    table.colWidths && table.colWidths.length === colCount
      ? [...table.colWidths]
      : Array.from({length: colCount}, () => 1 / Math.max(1, colCount));
  const avg = 1 / Math.max(1, colCount + count);
  baseWidths.splice(insertAt, 0, ...Array.from({length: count}, () => avg));

  return {
    ...table,
    rows: nextRows,
    colWidths: normalizeColWidths(baseWidths),
  };
}

export function deleteSelectedCols(
  table: StructuredTableData,
  sel: TableSelectionState
): StructuredTableData {
  const box = getSelectionBoundingRange(sel, table);
  if (!box) return table;
  const {colCount} = getTableDims(table);
  const keepIndices: number[] = [];
  for (let c = 0; c < colCount; c++) {
    if (c < box.c1 || c > box.c2) keepIndices.push(c);
  }
  if (keepIndices.length === 0) {
    return {
      ...table,
      rows: table.rows.map(() => [{text: ''}]),
      colWidths: [1],
    };
  }
  const nextRows = table.rows.map((row) =>
    keepIndices.map((idx) => row[idx] ?? {text: ''})
  );
  const prevWidths =
    table.colWidths && table.colWidths.length === colCount
      ? keepIndices.map((idx) => table.colWidths![idx])
      : Array.from({length: keepIndices.length}, () => 1 / keepIndices.length);

  return {
    ...table,
    rows: nextRows,
    colWidths: normalizeColWidths(prevWidths),
  };
}

export function resizeSelectedColumns(
  table: StructuredTableData,
  sel: TableSelectionState,
  deltaNormalized: number
): StructuredTableData {
  const {colCount} = getTableDims(table);
  if (colCount <= 1) return table;
  const box = getSelectionBoundingRange(sel, table);
  const targetCols = new Set<number>();
  if (box) {
    for (let c = box.c1; c <= box.c2; c++) targetCols.add(c);
  } else {
    targetCols.add(sel.anchor.col);
  }

  const baseWidths =
    table.colWidths && table.colWidths.length === colCount
      ? [...table.colWidths]
      : Array.from({length: colCount}, () => 1 / colCount);

  const next = baseWidths.map((w, idx) =>
    targetCols.has(idx) ? Math.max(0.05, w + deltaNormalized) : w
  );
  return {
    ...table,
    colWidths: normalizeColWidths(next),
  };
}

export function equalizeColumnWidths(
  table: StructuredTableData
): StructuredTableData {
  const {colCount} = getTableDims(table);
  if (colCount <= 0) return table;
  return {
    ...table,
    colWidths: Array.from({length: colCount}, () => 1 / colCount),
  };
}

export function sortTableBySelectedColumn(
  table: StructuredTableData,
  sel: TableSelectionState,
  direction: 'asc' | 'desc'
): StructuredTableData {
  const colIdx = sel.range ? normalizeRange(sel.range).c1 : sel.anchor.col;
  const startRow = table.hasHeaderRow ? 1 : 0;
  const headerRows = table.rows.slice(0, startRow);
  const bodyRows = table.rows.slice(startRow).map((row, idx) => ({
    row,
    absRow: startRow + idx,
  }));

  bodyRows.sort((a, b) => {
    const evalA = evaluateTableCell(table, a.absRow, colIdx);
    const evalB = evaluateTableCell(table, b.absRow, colIdx);
    const numA =
      evalA.numericValue !== null
        ? evalA.numericValue
        : Number(String(evalA.displayValue).replace(/[₹$,%\s,]/g, ''));
    const numB =
      evalB.numericValue !== null
        ? evalB.numericValue
        : Number(String(evalB.displayValue).replace(/[₹$,%\s,]/g, ''));
    const bothNum =
      !Number.isNaN(numA) &&
      !Number.isNaN(numB) &&
      evalA.displayValue.trim() !== '' &&
      evalB.displayValue.trim() !== '';

    const cmp = bothNum
      ? numA - numB
      : evalA.displayValue.localeCompare(evalB.displayValue, undefined, {
          numeric: true,
          sensitivity: 'base',
        });
    return direction === 'asc' ? cmp : -cmp;
  });

  return {
    ...table,
    rows: [...headerRows, ...bodyRows.map((x) => x.row)],
  };
}

/** Shifts relative A1 cell references in a formula by (rowDelta, colDelta) while respecting $ absolute anchors */
export function shiftFormulaReferences(
  formula: string,
  rowDelta: number,
  colDelta: number
): string {
  if (!formula.trim().startsWith('=')) return formula;
  return formula.replace(/(\$?)([A-Z]+)(\$?)(\d+)/gi, (_m, absC, colStr, absR, rowStr) => {
    const origCol = letterToColIndex(colStr.toUpperCase());
    const origRow = Math.max(1, parseInt(rowStr, 10));
    const nextCol = absC ? origCol : Math.max(0, origCol + colDelta);
    const nextRow = absR ? origRow : Math.max(1, origRow + rowDelta);
    return `${absC}${colIndexToLetter(nextCol)}${absR}${nextRow}`;
  });
}

function detectArithmeticStep(values: string[]): number | null {
  if (values.length < 2) return null;
  const nums = values.map((v) => Number(v.trim()));
  if (nums.some((n) => !Number.isFinite(n) || Number.isNaN(n))) return null;
  if (values.some((v) => v.trim() === '')) return null;
  const step = nums[1] - nums[0];
  for (let i = 2; i < nums.length; i++) {
    if (Math.abs(nums[i] - nums[i - 1] - step) > 1e-6) return null;
  }
  return step;
}

export function fillSelectionDown(
  table: StructuredTableData,
  sourceRange: TableCellRange,
  targetEndRow: number
): StructuredTableData {
  const norm = normalizeRange(sourceRange);
  const {rowCount} = getTableDims(table);
  const clampedEnd = clamp(targetEndRow, norm.r2, rowCount - 1);
  if (clampedEnd <= norm.r2) return table;

  const nextRows = table.rows.map((row) => row.map((cell) => ({...cell})));
  const srcHeight = norm.r2 - norm.r1 + 1;

  for (let c = norm.c1; c <= norm.c2; c++) {
    const srcTexts: string[] = [];
    for (let r = norm.r1; r <= norm.r2; r++) {
      srcTexts.push(table.rows[r][c].text);
    }
    const step = detectArithmeticStep(srcTexts);
    const lastNum = step !== null ? Number(srcTexts[srcTexts.length - 1].trim()) : 0;

    for (let r = norm.r2 + 1; r <= clampedEnd; r++) {
      const offsetFromEnd = r - norm.r2;
      const srcRowIdx = norm.r1 + ((r - norm.r1) % srcHeight);
      const srcCell = table.rows[srcRowIdx][c];

      let nextText: string;
      if (srcCell.text.trim().startsWith('=')) {
        nextText = shiftFormulaReferences(srcCell.text, r - srcRowIdx, 0);
      } else if (step !== null) {
        const val = lastNum + step * offsetFromEnd;
        nextText = Number.isInteger(val) ? String(val) : String(Number(val.toFixed(4)));
      } else {
        nextText = srcCell.text;
      }

      nextRows[r][c] = {
        ...nextRows[r][c],
        bold: srcCell.bold,
        italic: srcCell.italic,
        underline: srcCell.underline,
        textColor: srcCell.textColor,
        bgColor: srcCell.bgColor,
        align: srcCell.align,
        numberFormat: srcCell.numberFormat,
        text: nextText,
      };
    }
  }

  return {...table, rows: nextRows};
}

export function fillSelectionRight(
  table: StructuredTableData,
  sourceRange: TableCellRange,
  targetEndCol: number
): StructuredTableData {
  const norm = normalizeRange(sourceRange);
  const {colCount} = getTableDims(table);
  const clampedEnd = clamp(targetEndCol, norm.c2, colCount - 1);
  if (clampedEnd <= norm.c2) return table;

  const nextRows = table.rows.map((row) => row.map((cell) => ({...cell})));
  const srcWidth = norm.c2 - norm.c1 + 1;

  for (let r = norm.r1; r <= norm.r2; r++) {
    const srcTexts: string[] = [];
    for (let c = norm.c1; c <= norm.c2; c++) {
      srcTexts.push(table.rows[r][c].text);
    }
    const step = detectArithmeticStep(srcTexts);
    const lastNum = step !== null ? Number(srcTexts[srcTexts.length - 1].trim()) : 0;

    for (let c = norm.c2 + 1; c <= clampedEnd; c++) {
      const offsetFromEnd = c - norm.c2;
      const srcColIdx = norm.c1 + ((c - norm.c1) % srcWidth);
      const srcCell = table.rows[r][srcColIdx];

      let nextText: string;
      if (srcCell.text.trim().startsWith('=')) {
        nextText = shiftFormulaReferences(srcCell.text, 0, c - srcColIdx);
      } else if (step !== null) {
        const val = lastNum + step * offsetFromEnd;
        nextText = Number.isInteger(val) ? String(val) : String(Number(val.toFixed(4)));
      } else {
        nextText = srcCell.text;
      }

      nextRows[r][c] = {
        ...nextRows[r][c],
        bold: srcCell.bold,
        italic: srcCell.italic,
        underline: srcCell.underline,
        textColor: srcCell.textColor,
        bgColor: srcCell.bgColor,
        align: srcCell.align,
        numberFormat: srcCell.numberFormat,
        text: nextText,
      };
    }
  }

  return {...table, rows: nextRows};
}

export function reorderTableRows(
  table: StructuredTableData,
  fromIndex: number,
  toIndex: number
): StructuredTableData {
  const {rowCount} = getTableDims(table);
  if (
    fromIndex < 0 ||
    fromIndex >= rowCount ||
    toIndex < 0 ||
    toIndex >= rowCount ||
    fromIndex === toIndex
  ) {
    return table;
  }
  const nextRows = [...table.rows];
  const [moved] = nextRows.splice(fromIndex, 1);
  nextRows.splice(toIndex, 0, moved);
  return {...table, rows: nextRows};
}

export function reorderTableCols(
  table: StructuredTableData,
  fromIndex: number,
  toIndex: number
): StructuredTableData {
  const {colCount} = getTableDims(table);
  if (
    fromIndex < 0 ||
    fromIndex >= colCount ||
    toIndex < 0 ||
    toIndex >= colCount ||
    fromIndex === toIndex
  ) {
    return table;
  }
  const nextRows = table.rows.map((row) => {
    const copy = [...row];
    const [moved] = copy.splice(fromIndex, 1);
    copy.splice(toIndex, 0, moved);
    return copy;
  });
  let nextColWidths = table.colWidths;
  if (table.colWidths && table.colWidths.length === colCount) {
    const copyW = [...table.colWidths];
    const [movedW] = copyW.splice(fromIndex, 1);
    copyW.splice(toIndex, 0, movedW);
    nextColWidths = copyW;
  }
  return {...table, rows: nextRows, colWidths: nextColWidths};
}

export function applyTableStylePreset(
  table: StructuredTableData,
  presetId: string
): StructuredTableData {
  const preset = TABLE_STYLE_PRESETS.find((p) => p.id === presetId);
  if (!preset) return table;
  return {
    ...table,
    tableStyleId: preset.id,
    headerBgColor: preset.headerBgColor,
    headerTextColor: preset.headerTextColor,
    borderColor: preset.borderColor,
    borderStyle: preset.borderStyle,
    bandedRows: preset.bandedRows,
  };
}

export function getTableStyleBandColor(tableStyleId?: string): string {
  const preset = TABLE_STYLE_PRESETS.find((p) => p.id === tableStyleId);
  return preset?.bandBgColor ?? '#F8FAFC';
}

export class TableUndoHistory {
  private past: StructuredTableData[] = [];
  private current: StructuredTableData;
  private future: StructuredTableData[] = [];
  private readonly maxDepth: number;

  constructor(initial: StructuredTableData, maxDepth = 60) {
    this.current = initial;
    this.maxDepth = maxDepth;
  }

  getCurrent(): StructuredTableData {
    return this.current;
  }

  push(next: StructuredTableData): void {
    this.past.push(this.current);
    if (this.past.length > this.maxDepth) {
      this.past.shift();
    }
    this.current = next;
    this.future = [];
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  undo(): StructuredTableData | null {
    if (this.past.length === 0) return null;
    const prev = this.past.pop()!;
    this.future.push(this.current);
    this.current = prev;
    return this.current;
  }

  redo(): StructuredTableData | null {
    if (this.future.length === 0) return null;
    const next = this.future.pop()!;
    this.past.push(this.current);
    this.current = next;
    return this.current;
  }
}

export type {TableNumberFormat};
