import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownAZ,
  ArrowUpZA,
  BarChart3,
  Bold,
  ChevronDown,
  ClipboardPaste,
  Clock,
  Columns3,
  Combine,
  Copy,
  Eraser,
  Filter,
  GitBranch,
  GripHorizontal,
  GripVertical,
  Italic,
  List,
  ListOrdered,
  Minus,
  Network,
  Paintbrush,
  PieChart,
  Pin,
  Plus,
  Redo2,
  RefreshCw,
  Rows3,
  Scissors,
  Sigma,
  Sparkles,
  Split,
  Trash2,
  TrendingUp,
  Underline,
  Undo2,
  WrapText,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {chartFromTable} from '../engines/chartEngine';
import {diagramFromTable} from '../engines/diagramEngine';
import {resolveFontSpec} from '../engines/handwritingFontsEngine';
import {FontPicker} from './FontPicker';
import {
  colIndexToLetter,
  computeAutoSumFormula,
  evaluateTableCell,
  getFilteredTableRowIndices,
  mergeTableCells,
  unmergeTableCell,
} from '../engines/tableFormulaEngine';
import {updateTableCell} from '../engines/tablePasteEngine';
import {
  TABLE_STYLE_PRESETS,
  TableUndoHistory,
  applyFormatToSelection,
  applyTableStylePreset,
  clearSelectedCells,
  copySelectionToClipboardData,
  cutSelection,
  deleteSelectedCols,
  deleteSelectedRows,
  equalizeColumnWidths,
  extendSelectionByArrow,
  fillSelectionDown,
  fillSelectionRight,
  getSelectedCells,
  getSelectionBoundingRange,
  getTableStyleBandColor,
  insertColsAtSelection,
  insertRowsAtSelection,
  isCellSelected,
  normalizeRange,
  pasteClipboardIntoTable,
  reorderTableCols,
  reorderTableRows,
  resizeSelectedColumns,
  selectAllTableCells,
  selectCellRange,
  selectColHeader,
  selectHeaderRange,
  selectRowHeader,
  sortTableBySelectedColumn,
  toggleCtrlCell,
  type TableCellCoord,
  type TableSelectionState,
} from '../engines/tableSelectionEngine';
import type {
  ChartData,
  ChartType,
  DiagramData,
  DiagramKind,
  StructuredTableData,
  TableNumberFormat,
} from '../types/document';

interface EditableTableBlockProps {
  table: StructuredTableData;
  onChange: (next: StructuredTableData) => void;
  onDelete?: () => void;
  onCreateChartFromTable?: (chart: ChartData) => void;
  onCreateDiagramFromTable?: (diagram: DiagramData) => void;
  readOnly?: boolean;
  isDark?: boolean;
  inkColor?: string;
  paperColor?: string;
  borderColor?: string;
  headerBgColor?: string;
  fontSizePx?: number;
  compact?: boolean;
  /** When set in Notebook view, snaps row heights & borders to whole ruled-line units */
  notebookGridLineHeightPx?: number;
}

const CELL_FILL_SWATCHES = [
  '',
  '#EFF6FF',
  '#FEF9C3',
  '#DCFCE7',
  '#FCE7F3',
  '#F1F5F9',
];

const CELL_TEXT_SWATCHES = [
  '',
  '#141B29',
  '#D93025',
  '#1D4ED8',
  '#15803D',
  '#7C3AED',
];

function resolveFontFamilyCss(family?: string): string {
  if (!family) return 'inherit';
  if (family === 'sans') return 'inherit';
  return resolveFontSpec(family).cssFamily;
}

const NUMBERED_LINE_RE = /^(\s*)(\d+)([.)])\s+(.*)$/;
const ALPHA_LINE_RE = /^(\s*)([a-zA-Z])([.)])\s+(.*)$/;
const BULLET_LINE_RE = /^(\s*)([•*\-‣◦])\s+(.*)$/;

function stripListPrefix(line: string): string {
  return line
    .replace(/^(\s*)(?:\d+[.)]|[a-zA-Z][.)]|[•*\-‣◦])\s+/, '$1');
}

function toggleListOnText(raw: string, mode: 'numbered' | 'bullet'): string {
  const trimmed = raw ?? '';
  if (!trimmed.trim()) {
    return mode === 'numbered' ? '1. ' : '• ';
  }
  const lines = trimmed.split(/\r?\n/);
  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  const allMatchTarget =
    nonEmpty.length > 0 &&
    nonEmpty.every((l) =>
      mode === 'numbered' ? NUMBERED_LINE_RE.test(l) : BULLET_LINE_RE.test(l)
    );
  if (allMatchTarget) {
    return lines.map(stripListPrefix).join('\n');
  }
  let seq = 1;
  return lines
    .map((line) => {
      if (!line.trim()) return line;
      const cleaned = stripListPrefix(line).trimStart();
      if (mode === 'numbered') {
        const prefix = `${seq}. `;
        seq += 1;
        return `${prefix}${cleaned}`;
      }
      return `• ${cleaned}`;
    })
    .join('\n');
}

function getListEnterContinuation(
  value: string,
  selStart: number,
  selEnd: number
): {nextValue: string; nextCaret: number} | null {
  const before = value.slice(0, selStart);
  const after = value.slice(selEnd);
  const lineStart = before.lastIndexOf('\n') + 1;
  const curLine = before.slice(lineStart);

  const numMatch = curLine.match(NUMBERED_LINE_RE);
  if (numMatch) {
    const [, indent, numStr, delim, body] = numMatch;
    if (!body.trim() && !after.startsWith(' ')) {
      // Pressing Enter on an empty numbered line cleanly exits numbering
      const nextValue = value.slice(0, lineStart) + after;
      return {nextValue, nextCaret: lineStart};
    }
    const insert = `\n${indent}${Number(numStr) + 1}${delim} `;
    const nextValue = before + insert + after;
    return {nextValue, nextCaret: selStart + insert.length};
  }

  const alphaMatch = curLine.match(ALPHA_LINE_RE);
  if (alphaMatch) {
    const [, indent, ch, delim, body] = alphaMatch;
    if (!body.trim()) {
      const nextValue = value.slice(0, lineStart) + after;
      return {nextValue, nextCaret: lineStart};
    }
    const code = ch.charCodeAt(0);
    const nextCh =
      (code >= 97 && code < 122) || (code >= 65 && code < 90)
        ? String.fromCharCode(code + 1)
        : ch;
    const insert = `\n${indent}${nextCh}${delim} `;
    const nextValue = before + insert + after;
    return {nextValue, nextCaret: selStart + insert.length};
  }

  const bulletMatch = curLine.match(BULLET_LINE_RE);
  if (bulletMatch) {
    const [, indent, marker, body] = bulletMatch;
    if (!body.trim()) {
      const nextValue = value.slice(0, lineStart) + after;
      return {nextValue, nextCaret: lineStart};
    }
    const insert = `\n${indent}${marker} `;
    const nextValue = before + insert + after;
    return {nextValue, nextCaret: selStart + insert.length};
  }

  return null;
}

export const EditableTableBlock: React.FC<EditableTableBlockProps> = ({
  table,
  onChange,
  onDelete,
  onCreateChartFromTable,
  onCreateDiagramFromTable,
  readOnly = false,
  isDark = false,
  inkColor,
  paperColor,
  borderColor,
  headerBgColor,
  fontSizePx = 12,
  compact = false,
  notebookGridLineHeightPx,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tableElRef = useRef<HTMLTableElement | null>(null);
  const historyRef = useRef<TableUndoHistory>(new TableUndoHistory(table));
  const [, setHistoryTick] = useState(0);

  // Selection state (Excel-style range + non-contiguous Ctrl+Click cells)
  const [selection, setSelection] = useState<TableSelectionState | null>(null);
  const [editingCell, setEditingCell] = useState<TableCellCoord | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [focused, setFocused] = useState(false);

  // Interactive drag modes
  const dragModeRef = useRef<
    | null
    | {kind: 'cells'; anchor: TableCellCoord}
    | {kind: 'header'; axis: 'row' | 'col'; startIdx: number}
    | {kind: 'fill'; sourceRange: {r1: number; c1: number; r2: number; c2: number}}
    | {
        kind: 'resize-col';
        colIndex: number;
        startX: number;
        tableWidth: number;
        initialTable: StructuredTableData;
      }
  >(null);

  const [fillTarget, setFillTarget] = useState<TableCellCoord | null>(null);
  const [dragReorder, setDragReorder] = useState<
    {axis: 'row' | 'col'; fromIdx: number; overIdx: number} | null
  >(null);
  const [showFilterRow, setShowFilterRow] = useState(false);
  const [fontPickerOpen, setFontPickerOpen] = useState(false);
  const [visualsMenuOpen, setVisualsMenuOpen] = useState(false);
  const cellTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [internalClipboard, setInternalClipboard] = useState<{
    tsv: string;
    html: string;
  } | null>(null);

  const rowCount = table.rows.length;
  const colCount = table.rows[0]?.length ?? 0;

  // Keep undo history synced whenever table prop changes externally (e.g. App Undo/Redo)
  useEffect(() => {
    if (historyRef.current.getCurrent() !== table) {
      historyRef.current = new TableUndoHistory(table);
      setHistoryTick((t) => t + 1);
    }
  }, [table.id]);

  const commitTable = useCallback(
    (next: StructuredTableData) => {
      if (next === table) return;
      historyRef.current.push(next);
      setHistoryTick((t) => t + 1);
      onChange(next);
    },
    [onChange, table]
  );

  const handleUndo = useCallback(() => {
    if (typeof window !== 'undefined') {
      const ev = new CustomEvent('ff-request-undo', {cancelable: true});
      const notCancelled = window.dispatchEvent(ev);
      if (!notCancelled) return;
    }
    const prev = historyRef.current.undo();
    if (prev) {
      setHistoryTick((t) => t + 1);
      onChange(prev);
    }
  }, [onChange]);

  const handleRedo = useCallback(() => {
    if (typeof window !== 'undefined') {
      const ev = new CustomEvent('ff-request-redo', {cancelable: true});
      const notCancelled = window.dispatchEvent(ev);
      if (!notCancelled) return;
    }
    const next = historyRef.current.redo();
    if (next) {
      setHistoryTick((t) => t + 1);
      onChange(next);
    }
  }, [onChange]);

  const activeCoord: TableCellCoord | null = selection?.anchor ?? null;
  const activeCell =
    activeCoord && table.rows[activeCoord.row]?.[activeCoord.col]
      ? table.rows[activeCoord.row][activeCoord.col]
      : null;

  const selectedCells = useMemo(
    () => getSelectedCells(selection, table),
    [selection, table]
  );
  const selectionBox = useMemo(
    () => getSelectionBoundingRange(selection, table),
    [selection, table]
  );

  const selectionLabel = useMemo(() => {
    if (!selectionBox) return '';
    const startRef = `${colIndexToLetter(selectionBox.c1)}${selectionBox.r1 + 1}`;
    if (
      selectionBox.r1 === selectionBox.r2 &&
      selectionBox.c1 === selectionBox.c2 &&
      selectedCells.length === 1
    ) {
      return startRef;
    }
    const endRef = `${colIndexToLetter(selectionBox.c2)}${selectionBox.r2 + 1}`;
    return `${startRef}:${endRef} (${selectedCells.length})`;
  }, [selectionBox, selectedCells.length]);

  const visibleRowIndices = useMemo(
    () => getFilteredTableRowIndices(table),
    [table]
  );

  const resolvedBorderColor =
    table.borderColor ?? borderColor ?? (isDark ? '#334155' : '#CBD5E1');
  const resolvedHeaderBg =
    table.headerBgColor ?? headerBgColor ?? (isDark ? '#1E293B' : '#F1F5F9');
  const resolvedHeaderText =
    table.headerTextColor ?? inkColor ?? (isDark ? '#F1F5F9' : '#141B29');
  const resolvedInk = inkColor ?? (isDark ? '#E2E8F0' : '#141B29');
  const resolvedPaper = paperColor ?? (isDark ? '#151C28' : '#FFFFFF');
  const borderStyleMode = table.borderStyle ?? 'all';
  const cellPadPx =
    table.cellPaddingPx ??
    (notebookGridLineHeightPx
      ? Math.max(2, Math.round((notebookGridLineHeightPx - fontSizePx * 1.25) / 2))
      : compact
        ? 4
        : 6);
  const bandBgColor = isDark
    ? 'rgba(255,255,255,0.035)'
    : getTableStyleBandColor(table.tableStyleId);

  const colWidths = useMemo(() => {
    if (table.colWidths && table.colWidths.length === colCount) {
      return table.colWidths;
    }
    return Array.from({length: colCount}, () => 1 / Math.max(1, colCount));
  }, [table.colWidths, colCount]);

  const editingCommittedRef = useRef(false);

  useEffect(() => {
    if (editingCell) {
      editingCommittedRef.current = false;
    }
  }, [editingCell]);

  // Commit active inline cell text edit (guarded against Enter + onBlur double-commit)
  const commitCellEdit = useCallback(
    (coord: TableCellCoord, value: string) => {
      if (editingCommittedRef.current) return;
      editingCommittedRef.current = true;
      const currentVal = table.rows[coord.row]?.[coord.col]?.text ?? '';
      if (currentVal !== value) {
        commitTable(updateTableCell(table, coord.row, coord.col, {text: value}));
      }
      setEditingCell(null);
    },
    [commitTable, table]
  );

  const startEditingCell = useCallback(
    (coord: TableCellCoord, initialOverride?: string) => {
      if (readOnly) return;
      const cell = table.rows[coord.row]?.[coord.col];
      if (!cell || cell.mergedInto) return;
      setSelection(selectCellRange(coord, coord));
      setEditingCell(coord);
      setEditDraft(initialOverride !== undefined ? initialOverride : cell.text);
    },
    [readOnly, table.rows]
  );

  // Global pointer-up handler for drag selection, fill-handle drag, and column resize
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = dragModeRef.current;
      if (!drag) return;
      if (drag.kind === 'resize-col') {
        const dx = e.clientX - drag.startX;
        const deltaNorm = dx / Math.max(180, drag.tableWidth);
        const sel =
          selection && selectionBox && selectionBox.c1 !== selectionBox.c2
            ? selection
            : selectColHeader(drag.colIndex, drag.initialTable);
        const next = resizeSelectedColumns(drag.initialTable, sel, deltaNorm);
        onChange(next);
      }
    };

    const onPointerUp = () => {
      const drag = dragModeRef.current;
      if (!drag) return;
      if (drag.kind === 'fill' && fillTarget) {
        const src = normalizeRange(drag.sourceRange);
        const downDist = fillTarget.row - src.r2;
        const rightDist = fillTarget.col - src.c2;
        if (downDist > 0 && downDist >= rightDist) {
          const filled = fillSelectionDown(table, src, fillTarget.row);
          commitTable(filled);
          setSelection(
            selectCellRange(
              {row: src.r1, col: src.c1},
              {row: fillTarget.row, col: src.c2}
            )
          );
        } else if (rightDist > 0) {
          const filled = fillSelectionRight(table, src, fillTarget.col);
          commitTable(filled);
          setSelection(
            selectCellRange(
              {row: src.r1, col: src.c1},
              {row: src.r2, col: fillTarget.col}
            )
          );
        }
        setFillTarget(null);
      } else if (drag.kind === 'resize-col') {
        // Record resized state in undo history
        historyRef.current.push(table);
        setHistoryTick((t) => t + 1);
      }
      dragModeRef.current = null;
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [commitTable, fillTarget, onChange, selection, selectionBox, table]);

  const handleCopy = useCallback(async () => {
    if (!selection) return;
    const clip = copySelectionToClipboardData(table, selection);
    setInternalClipboard({tsv: clip.tsv, html: clip.html});
    try {
      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/plain': new Blob([clip.tsv], {type: 'text/plain'}),
            'text/html': new Blob([clip.html], {type: 'text/html'}),
          }),
        ]);
      } else {
        await navigator.clipboard?.writeText(clip.tsv);
      }
    } catch {
      // Offline / iframe clipboard fallback stored in internalClipboard
    }
  }, [selection, table]);

  const handleCut = useCallback(async () => {
    if (readOnly || !selection) return;
    const res = cutSelection(table, selection);
    setInternalClipboard({tsv: res.clipboard.tsv, html: res.clipboard.html});
    commitTable(res.table);
    try {
      await navigator.clipboard?.writeText(res.clipboard.tsv);
    } catch {
      // ignore
    }
  }, [commitTable, readOnly, selection, table]);

  const handlePaste = useCallback(
    async (explicit?: {html?: string; text?: string}) => {
      if (readOnly) return;
      const target = activeCoord ?? {row: 0, col: 0};
      let payload = explicit;
      if (!payload) {
        try {
          const text = await navigator.clipboard?.readText();
          if (text) payload = {text};
        } catch {
          // Fallback to internal clipboard
        }
      }
      if (!payload && internalClipboard) {
        payload = {html: internalClipboard.html, text: internalClipboard.tsv};
      }
      if (!payload) return;
      const next = pasteClipboardIntoTable(table, target, payload);
      commitTable(next);
    },
    [activeCoord, commitTable, internalClipboard, readOnly, table]
  );

  // Keyboard shortcuts when table grid is focused (not inside an input)
  const handleContainerKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (readOnly) return;
      if (editingCell) return; // Let active cell input handle its own keys
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const keyLower = e.key.toLowerCase();

      if (mod && keyLower === 'a') {
        e.preventDefault();
        e.stopPropagation();
        setSelection(selectAllTableCells(table));
        return;
      }
      if (mod && (keyLower === 'z' || keyLower === 'y')) {
        // Delegate to App's unified Undo/Redo stack so Ctrl+Z undoes table edits
        // step-by-step and never falls through to delete the whole table.
        return;
      }
      if (mod && keyLower === 'c') {
        e.preventDefault();
        e.stopPropagation();
        void handleCopy();
        return;
      }
      if (mod && keyLower === 'x') {
        e.preventDefault();
        e.stopPropagation();
        void handleCut();
        return;
      }
      if (mod && keyLower === 'b' && selection) {
        e.preventDefault();
        e.stopPropagation();
        commitTable(
          applyFormatToSelection(table, selection, {bold: !activeCell?.bold})
        );
        return;
      }
      if (mod && keyLower === 'i' && selection) {
        e.preventDefault();
        e.stopPropagation();
        commitTable(
          applyFormatToSelection(table, selection, {italic: !activeCell?.italic})
        );
        return;
      }
      if (mod && keyLower === 'u' && selection) {
        e.preventDefault();
        e.stopPropagation();
        commitTable(
          applyFormatToSelection(table, selection, {
            underline: !activeCell?.underline,
          })
        );
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selection) {
        e.preventDefault();
        e.stopPropagation();
        commitTable(clearSelectedCells(table, selection));
        return;
      }

      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        e.preventDefault();
        e.stopPropagation();
        const base = selection ?? selectCellRange({row: 0, col: 0});
        if (e.shiftKey) {
          setSelection(extendSelectionByArrow(base, e.key, table));
        } else {
          const dr = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
          const dc = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
          const nextCoord = {
            row: Math.max(0, Math.min(rowCount - 1, base.focus.row + dr)),
            col: Math.max(0, Math.min(colCount - 1, base.focus.col + dc)),
          };
          setSelection(selectCellRange(nextCoord, nextCoord));
        }
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        const base = selection?.anchor ?? {row: 0, col: 0};
        const dir = e.shiftKey ? -1 : 1;
        let nextC = base.col + dir;
        let nextR = base.row;
        if (nextC >= colCount) {
          nextC = 0;
          nextR = Math.min(rowCount - 1, nextR + 1);
        } else if (nextC < 0) {
          nextC = Math.max(0, colCount - 1);
          nextR = Math.max(0, nextR - 1);
        }
        setSelection(selectCellRange({row: nextR, col: nextC}));
        return;
      }

      if ((e.key === 'Enter' || e.key === 'F2') && activeCoord) {
        e.preventDefault();
        e.stopPropagation();
        startEditingCell(activeCoord);
        return;
      }

      // Direct typing replaces active cell cleanly like Excel
      if (
        activeCoord &&
        !mod &&
        !e.altKey &&
        e.key.length === 1 &&
        e.key !== ' '
      ) {
        e.preventDefault();
        e.stopPropagation();
        startEditingCell(activeCoord, e.key);
      }
    },
    [
      activeCell?.bold,
      activeCell?.italic,
      activeCell?.underline,
      activeCoord,
      colCount,
      commitTable,
      editingCell,
      handleCopy,
      handleCut,
      handleRedo,
      handleUndo,
      readOnly,
      rowCount,
      selection,
      startEditingCell,
      table,
    ]
  );

  const handleContainerPaste = useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>) => {
      if (readOnly || editingCell) return;
      const html = e.clipboardData.getData('text/html');
      const text = e.clipboardData.getData('text/plain');
      if (html || text) {
        e.preventDefault();
        e.stopPropagation();
        void handlePaste({html, text});
      }
    },
    [editingCell, handlePaste, readOnly]
  );

  const applyFormat = useCallback(
    (patch: Parameters<typeof applyFormatToSelection>[2]) => {
      if (readOnly) return;
      const sel = selection ?? selectCellRange({row: 0, col: 0});
      commitTable(applyFormatToSelection(table, sel, patch));
    },
    [commitTable, readOnly, selection, table]
  );

  const handleToggleList = useCallback(
    (mode: 'numbered' | 'bullet') => {
      if (readOnly) return;
      if (editingCell) {
        const nextDraft = toggleListOnText(editDraft, mode);
        setEditDraft(nextDraft);
        requestAnimationFrame(() => {
          const el = cellTextareaRef.current;
          if (el) {
            el.focus();
            el.setSelectionRange(nextDraft.length, nextDraft.length);
          }
        });
        return;
      }
      const targetCoords =
        selectedCells.length > 0
          ? selectedCells
          : activeCoord
            ? [activeCoord]
            : [{row: Math.min(rowCount - 1, 1), col: 0}];
      const only = targetCoords[0];
      const cellVal = table.rows[only.row]?.[only.col]?.text ?? '';
      if (targetCoords.length === 1 && !cellVal.trim()) {
        const starter = mode === 'numbered' ? '1. ' : '• ';
        commitTable(
          updateTableCell(table, only.row, only.col, {wrapText: true})
        );
        startEditingCell(only, starter);
        requestAnimationFrame(() => {
          const el = cellTextareaRef.current;
          if (el) {
            el.focus();
            el.setSelectionRange(starter.length, starter.length);
          }
        });
        return;
      }
      let next = table;
      for (const coord of targetCoords) {
        const cell = next.rows[coord.row]?.[coord.col];
        if (!cell || cell.mergedInto) continue;
        next = updateTableCell(next, coord.row, coord.col, {
          text: toggleListOnText(cell.text, mode),
          wrapText: true,
        });
      }
      commitTable(next);
    },
    [
      activeCoord,
      commitTable,
      editDraft,
      editingCell,
      readOnly,
      rowCount,
      selectedCells,
      startEditingCell,
      table,
    ]
  );

  const handleMergeSelection = useCallback(() => {
    if (readOnly || !selectionBox) return;
    if (
      selectionBox.r1 === selectionBox.r2 &&
      selectionBox.c1 === selectionBox.c2
    ) {
      return;
    }
    const merged = mergeTableCells(
      table,
      selectionBox.r1,
      selectionBox.c1,
      selectionBox.r2,
      selectionBox.c2
    );
    commitTable(merged);
    setSelection(selectCellRange({row: selectionBox.r1, col: selectionBox.c1}));
  }, [commitTable, readOnly, selectionBox, table]);

  const handleUnmergeActive = useCallback(() => {
    if (readOnly || !activeCoord) return;
    commitTable(unmergeTableCell(table, activeCoord.row, activeCoord.col));
  }, [activeCoord, commitTable, readOnly, table]);

  const canMerge = Boolean(
    selectionBox &&
      (selectionBox.r2 > selectionBox.r1 || selectionBox.c2 > selectionBox.c1)
  );
  const canUnmerge = Boolean(
    activeCell && ((activeCell.colSpan ?? 1) > 1 || (activeCell.rowSpan ?? 1) > 1)
  );

  const showToolbar = !readOnly && (focused || selection !== null);

  return (
    <div
      ref={containerRef}
      tabIndex={readOnly ? -1 : 0}
      data-editable-table="true"
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!containerRef.current?.contains(e.relatedTarget as Node | null)) {
          setFocused(false);
        }
      }}
      onKeyDown={handleContainerKeyDown}
      onPaste={handleContainerPaste}
      className="relative w-full select-none outline-none"
    >
      {/* Excel-Style Studio Toolbar — overlaid above the table so focusing never shifts rows mid-double-click */}
      {showToolbar && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute left-0 right-0 bottom-full mb-1.5 z-30 rounded-lg border p-1.5 shadow-md flex flex-col gap-1.5 text-[11px] ${
            isDark
              ? 'bg-[#161E2E] border-[#283347] text-slate-200'
              : 'bg-white border-[#DDE2EA] text-[#141B29]'
          }`}
        >
          {/* Row 1: Selection indicator, Formula bar, Undo/Redo, Clipboard */}
          <div className="flex flex-wrap items-center gap-1">
            <span className="px-1.5 py-0.5 rounded bg-[#2563EB]/12 text-[#2563EB] dark:text-blue-300 font-mono text-[10px] font-semibold">
              {selectionLabel || 'Table'}
            </span>

            <button
              type="button"
              onClick={handleUndo}
              disabled={!historyRef.current.canUndo()}
              title="Undo table edit (Ctrl+Z)"
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!historyRef.current.canRedo()}
              title="Redo table edit (Ctrl+Y)"
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>

            <span className="h-3.5 w-px bg-slate-300 dark:bg-slate-700 mx-0.5" />

            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={!selection}
              title="Copy selected cells (Ctrl+C)"
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void handleCut()}
              disabled={!selection}
              title="Cut selected cells (Ctrl+X)"
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void handlePaste()}
              title="Paste from Excel/Word/clipboard (Ctrl+V)"
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (selection) commitTable(clearSelectedCells(table, selection));
              }}
              disabled={!selection}
              title="Clear selected cell contents (Delete)"
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
            </button>

            {/* Formula bar input (multi-line safe so numbered lists never collapse) */}
            {activeCoord && (
              <div className="flex items-start gap-1 flex-1 min-w-[140px]">
                <span className="text-[10px] font-mono text-slate-400 pt-1">fx</span>
                <textarea
                  rows={
                    (editingCell &&
                    editingCell.row === activeCoord.row &&
                    editingCell.col === activeCoord.col
                      ? editDraft
                      : activeCell?.text ?? ''
                    ).includes('\n')
                      ? 2
                      : 1
                  }
                  value={
                    editingCell &&
                    editingCell.row === activeCoord.row &&
                    editingCell.col === activeCoord.col
                      ? editDraft
                      : activeCell?.text ?? ''
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (
                      editingCell &&
                      editingCell.row === activeCoord.row &&
                      editingCell.col === activeCoord.col
                    ) {
                      setEditDraft(val);
                    }
                    commitTable(
                      updateTableCell(table, activeCoord.row, activeCoord.col, {
                        text: val,
                        wrapText: val.includes('\n') ? true : activeCell?.wrapText,
                      })
                    );
                  }}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
                      const el = e.currentTarget;
                      const cont = getListEnterContinuation(
                        el.value,
                        el.selectionStart ?? el.value.length,
                        el.selectionEnd ?? el.value.length
                      );
                      if (cont) {
                        e.preventDefault();
                        if (
                          editingCell &&
                          editingCell.row === activeCoord.row &&
                          editingCell.col === activeCoord.col
                        ) {
                          setEditDraft(cont.nextValue);
                        }
                        commitTable(
                          updateTableCell(table, activeCoord.row, activeCoord.col, {
                            text: cont.nextValue,
                            wrapText: true,
                          })
                        );
                        requestAnimationFrame(() => {
                          el.setSelectionRange(cont.nextCaret, cont.nextCaret);
                        });
                      } else if (e.shiftKey || e.altKey) {
                        e.preventDefault();
                        const s = el.selectionStart ?? el.value.length;
                        const en = el.selectionEnd ?? el.value.length;
                        const nv = `${el.value.slice(0, s)}\n${el.value.slice(en)}`;
                        if (
                          editingCell &&
                          editingCell.row === activeCoord.row &&
                          editingCell.col === activeCoord.col
                        ) {
                          setEditDraft(nv);
                        }
                        commitTable(
                          updateTableCell(table, activeCoord.row, activeCoord.col, {
                            text: nv,
                            wrapText: true,
                          })
                        );
                        requestAnimationFrame(() => {
                          el.setSelectionRange(s + 1, s + 1);
                        });
                      }
                    }
                  }}
                  placeholder="Value, 1. numbered list, or =SUM(B2:B4)"
                  title="Enter auto-continues numbered/bullet lists · Shift+Enter adds a new line"
                  className={`flex-1 min-w-0 px-1.5 py-0.5 rounded border text-[11px] font-mono outline-none resize-none leading-snug ${
                    isDark
                      ? 'bg-[#0F141E] border-[#283347] text-slate-100'
                      : 'bg-[#F8FAFC] border-[#DDE2EA] text-[#141B29]'
                  }`}
                />
              </div>
            )}

            {(onCreateChartFromTable || onCreateDiagramFromTable) && (
              <div className="relative">
                <button
                  type="button"
                  data-table-visuals-btn="true"
                  onClick={() => setVisualsMenuOpen((v) => !v)}
                  title="Convert table into charts, flow diagrams, or hierarchical charts"
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10.5px] font-semibold cursor-pointer ${
                    visualsMenuOpen
                      ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB]'
                      : 'border-[#DDE2EA] dark:border-[#283347] hover:border-[#2563EB]'
                  }`}
                >
                  <Sparkles className="w-3 h-3 text-[#2563EB]" />
                  <span>Visuals</span>
                  <ChevronDown className="w-2.5 h-2.5 opacity-70" />
                </button>
                {visualsMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-[110]"
                      onClick={() => setVisualsMenuOpen(false)}
                    />
                    <div
                      data-table-visuals-menu="true"
                      onPointerDown={(e) => e.stopPropagation()}
                      className={`absolute right-0 top-full mt-1 z-[115] w-56 rounded-xl border p-1.5 shadow-xl text-[11px] ${
                        isDark
                          ? 'bg-[#161E2E] border-[#283347] text-slate-100'
                          : 'bg-white border-[#DDE2EA] text-[#141B29]'
                      }`}
                    >
                      {onCreateChartFromTable && (
                        <>
                          <div className="px-2 py-1 text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                            Charts
                          </div>
                          {(
                            [
                              {type: 'column-clustered' as ChartType, label: 'Bar / Column Chart', Icon: BarChart3},
                              {type: 'line' as ChartType, label: 'Line Chart', Icon: TrendingUp},
                              {type: 'pie' as ChartType, label: 'Pie Chart', Icon: PieChart},
                              {type: 'doughnut' as ChartType, label: 'Doughnut Chart', Icon: PieChart},
                              {type: 'bar-horizontal' as ChartType, label: 'Horizontal Bar', Icon: BarChart3},
                            ] as const
                          ).map(({type, label, Icon}) => (
                            <button
                              key={type}
                              type="button"
                              data-visual-option={`chart-${type}`}
                              onClick={() => {
                                setVisualsMenuOpen(false);
                                const chart = chartFromTable(table, type);
                                if (chart) onCreateChartFromTable(chart);
                              }}
                              className="w-full px-2 py-1.5 rounded-lg flex items-center gap-2 text-left hover:bg-[#2563EB]/10 hover:text-[#2563EB] cursor-pointer"
                            >
                              <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                              <span className="truncate">{label}</span>
                            </button>
                          ))}
                        </>
                      )}
                      {onCreateDiagramFromTable && (
                        <>
                          <div className="mt-1 pt-1 border-t border-slate-200 dark:border-slate-700 px-2 py-1 text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                            Diagrams & Hierarchy
                          </div>
                          {(
                            [
                              {kind: 'flowchart' as DiagramKind, label: 'Flow Diagram', Icon: GitBranch},
                              {kind: 'tree' as DiagramKind, label: 'Hierarchical Chart', Icon: Network},
                              {kind: 'mindmap' as DiagramKind, label: 'Mind Map', Icon: Sparkles},
                              {kind: 'cycle' as DiagramKind, label: 'Cycle / Process', Icon: RefreshCw},
                              {kind: 'timeline' as DiagramKind, label: 'Timeline', Icon: Clock},
                            ] as const
                          ).map(({kind, label, Icon}) => (
                            <button
                              key={kind}
                              type="button"
                              data-visual-option={`diagram-${kind}`}
                              onClick={() => {
                                setVisualsMenuOpen(false);
                                const diag = diagramFromTable(table, kind);
                                onCreateDiagramFromTable(diag);
                              }}
                              className="w-full px-2 py-1.5 rounded-lg flex items-center gap-2 text-left hover:bg-[#D93025]/10 hover:text-[#D93025] cursor-pointer"
                            >
                              <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                              <span className="truncate">{label}</span>
                            </button>
                          ))}
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={onDelete}
                title="Delete table"
                className="p-1 rounded text-rose-600 hover:bg-rose-500/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Row 2: Formatting (Font, Bold/Italic/Underline, Align, Wrap, Colors, Number Format, Borders, Merge) */}
          <div className="flex flex-wrap items-center gap-1">
            <div className="relative">
              <button
                type="button"
                data-table-font-btn="true"
                onClick={() => setFontPickerOpen((v) => !v)}
                className={`min-h-[44px] xl:min-h-7 px-2 rounded border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                  fontPickerOpen
                    ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                    : 'border-slate-300 dark:border-slate-600 hover:bg-black/5 dark:hover:bg-white/10'
                }`}
                title="Change font, size & style for selected table cells"
              >
                <span className="font-bold text-[#D93025]">Aa</span>
                <span
                  className="max-w-[82px] truncate"
                  style={{
                    fontFamily: resolveFontSpec(activeCell?.fontFamily ?? 'sans')
                      .cssFamily,
                  }}
                >
                  {resolveFontSpec(activeCell?.fontFamily ?? 'sans').shortLabel}
                </span>
              </button>
              {fontPickerOpen &&
                createPortal(
                  <div
                    className="fixed inset-0 z-[120] flex items-center justify-center p-3 bg-black/20 ff-modal-backdrop-enter"
                    onClick={() => setFontPickerOpen(false)}
                  >
                    <div className="ff-modal-enter" onClick={(e) => e.stopPropagation()}>
                      <FontPicker
                        mode="popover"
                        title="Table Cell Font"
                        contextLabel="Applies to selected cells"
                        value={{
                          fontFamily: activeCell?.fontFamily ?? 'sans',
                          fontSizePx: activeCell?.fontSize ?? fontSizePx,
                          bold: Boolean(activeCell?.bold),
                          italic: Boolean(activeCell?.italic),
                          color: activeCell?.textColor,
                        }}
                        availableScopes={['selection']}
                        activeScope="selection"
                        compact={true}
                        onChange={(patch) => {
                          const fmt: Record<string, unknown> = {};
                          if (patch.fontFamily) fmt.fontFamily = patch.fontFamily;
                          if (patch.fontSizePx !== undefined) {
                            fmt.fontSize = patch.fontSizePx;
                          }
                          if (patch.bold !== undefined) fmt.bold = patch.bold;
                          if (patch.italic !== undefined) fmt.italic = patch.italic;
                          if (patch.color !== undefined) fmt.textColor = patch.color;
                          applyFormat(fmt);
                        }}
                        onClose={() => setFontPickerOpen(false)}
                      />
                    </div>
                  </div>,
                  document.body
                )}
            </div>

            <button
              type="button"
              onClick={() => applyFormat({bold: !activeCell?.bold})}
              className={`p-1 rounded cursor-pointer ${
                activeCell?.bold
                  ? 'bg-[#2563EB] text-white'
                  : 'hover:bg-black/5 dark:hover:bg-white/10'
              }`}
              title="Bold (Ctrl+B)"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => applyFormat({italic: !activeCell?.italic})}
              className={`p-1 rounded cursor-pointer ${
                activeCell?.italic
                  ? 'bg-[#2563EB] text-white'
                  : 'hover:bg-black/5 dark:hover:bg-white/10'
              }`}
              title="Italic (Ctrl+I)"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => applyFormat({underline: !activeCell?.underline})}
              className={`p-1 rounded cursor-pointer ${
                activeCell?.underline
                  ? 'bg-[#2563EB] text-white'
                  : 'hover:bg-black/5 dark:hover:bg-white/10'
              }`}
              title="Underline (Ctrl+U)"
            >
              <Underline className="w-3.5 h-3.5" />
            </button>

            <span className="h-3.5 w-px bg-slate-300 dark:bg-slate-700 mx-0.5" />

            {(['left', 'center', 'right'] as const).map((al) => {
              const Icon =
                al === 'left'
                  ? AlignLeft
                  : al === 'center'
                    ? AlignCenter
                    : AlignRight;
              return (
                <button
                  key={al}
                  type="button"
                  onClick={() => applyFormat({align: al})}
                  className={`p-1 rounded cursor-pointer ${
                    activeCell?.align === al
                      ? 'bg-[#2563EB] text-white'
                      : 'hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                  title={`Align ${al}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}

            <button
              type="button"
              onClick={() =>
                applyFormat({wrapText: activeCell?.wrapText === false})
              }
              className={`p-1 rounded cursor-pointer ${
                activeCell?.wrapText !== false
                  ? 'bg-[#2563EB]/15 text-[#2563EB]'
                  : 'hover:bg-black/5 dark:hover:bg-white/10'
              }`}
              title="Toggle text wrapping"
            >
              <WrapText className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              data-table-numbered-list-btn="true"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleToggleList('numbered')}
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              title="Numbered list inside cell (1. 2. 3.) — press Enter to auto-continue"
              aria-label="Numbered list inside cell"
            >
              <ListOrdered className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-table-bullet-list-btn="true"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleToggleList('bullet')}
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              title="Bullet list inside cell (•) — press Enter to auto-continue"
              aria-label="Bullet list inside cell"
            >
              <List className="w-3.5 h-3.5" />
            </button>

            <span className="h-3.5 w-px bg-slate-300 dark:bg-slate-700 mx-0.5" />

            {/* Text Color */}
            <div className="flex items-center gap-0.5" title="Text color">
              {CELL_TEXT_SWATCHES.map((hex) => (
                <button
                  key={`tx-${hex || 'auto'}`}
                  type="button"
                  onClick={() => applyFormat({textColor: hex || undefined})}
                  className="w-3.5 h-3.5 rounded-sm border border-slate-400/50 cursor-pointer flex items-center justify-center text-[8px] font-bold"
                  style={{
                    backgroundColor: hex || 'transparent',
                    color: hex ? '#fff' : resolvedInk,
                  }}
                >
                  {!hex ? 'A' : ''}
                </button>
              ))}
            </div>

            {/* Fill Color */}
            <div className="flex items-center gap-0.5 ml-1" title="Cell fill">
              <Paintbrush className="w-3 h-3 text-slate-400 mr-0.5" />
              {CELL_FILL_SWATCHES.map((hex) => (
                <button
                  key={`bg-${hex || 'none'}`}
                  type="button"
                  onClick={() => applyFormat({bgColor: hex || undefined})}
                  className="w-3.5 h-3.5 rounded-sm border border-slate-400/50 cursor-pointer"
                  style={{backgroundColor: hex || 'transparent'}}
                  title={hex ? `Fill ${hex}` : 'No fill'}
                />
              ))}
            </div>

            <span className="h-3.5 w-px bg-slate-300 dark:bg-slate-700 mx-0.5" />

            {/* Number Format */}
            <select
              aria-label="Number format"
              value={activeCell?.numberFormat ?? 'general'}
              onChange={(e) =>
                applyFormat({
                  numberFormat: e.target.value as TableNumberFormat,
                })
              }
              className={`px-1 py-0.5 rounded border text-[10px] cursor-pointer ${
                isDark
                  ? 'bg-[#0F141E] border-[#283347] text-slate-200'
                  : 'bg-white border-[#DDE2EA] text-[#141B29]'
              }`}
            >
              <option value="general">General</option>
              <option value="currency-inr">₹ INR</option>
              <option value="currency-usd">$ USD</option>
              <option value="percent">% Pct</option>
              <option value="comma">1,234</option>
              <option value="decimals-2">0.00</option>
            </select>

            {/* Border style */}
            <select
              aria-label="Border style"
              value={borderStyleMode}
              onChange={(e) =>
                commitTable({
                  ...table,
                  borderStyle: e.target.value as StructuredTableData['borderStyle'],
                })
              }
              className={`px-1 py-0.5 rounded border text-[10px] cursor-pointer ${
                isDark
                  ? 'bg-[#0F141E] border-[#283347] text-slate-200'
                  : 'bg-white border-[#DDE2EA] text-[#141B29]'
              }`}
            >
              <option value="all">All borders</option>
              <option value="horizontal">Horizontal</option>
              <option value="outer">Outer only</option>
              <option value="none">No borders</option>
            </select>

            {canMerge && (
              <button
                type="button"
                onClick={handleMergeSelection}
                title="Merge selected cells"
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] hover:border-[#2563EB] text-[10px] cursor-pointer"
              >
                <Combine className="w-3 h-3" />
                <span>Merge</span>
              </button>
            )}
            {canUnmerge && (
              <button
                type="button"
                onClick={handleUnmergeActive}
                title="Unmerge cell"
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] hover:border-[#2563EB] text-[10px] cursor-pointer"
              >
                <Split className="w-3 h-3" />
                <span>Unmerge</span>
              </button>
            )}
          </div>

          {/* Row 3: Multi-Row/Col Insert & Delete, Sort, AutoSum, Freeze, Equal Width, Padding, Banded, Table Styles */}
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const sel = selection ?? selectRowHeader(rowCount - 1, table);
                commitTable(insertRowsAtSelection(table, sel, 'below'));
              }}
              title="Insert row(s) matching selection"
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] hover:border-[#2563EB] text-[10px] cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <Rows3 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (!selection) return;
                commitTable(deleteSelectedRows(table, selection));
                setSelection(null);
              }}
              disabled={!selection || rowCount <= 1}
              title="Delete selected row(s)"
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] hover:border-rose-500 disabled:opacity-35 text-[10px] cursor-pointer"
            >
              <Minus className="w-3 h-3" />
              <Rows3 className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={() => {
                const sel = selection ?? selectColHeader(colCount - 1, table);
                commitTable(insertColsAtSelection(table, sel, 'right'));
              }}
              title="Insert column(s) matching selection"
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] hover:border-[#2563EB] text-[10px] cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <Columns3 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (!selection) return;
                commitTable(deleteSelectedCols(table, selection));
                setSelection(null);
              }}
              disabled={!selection || colCount <= 1}
              title="Delete selected column(s)"
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] hover:border-rose-500 disabled:opacity-35 text-[10px] cursor-pointer"
            >
              <Minus className="w-3 h-3" />
              <Columns3 className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={() => commitTable(equalizeColumnWidths(table))}
              title="Equal-width columns"
              className="px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] hover:border-[#2563EB] text-[10px] cursor-pointer"
            >
              Equal W
            </button>

            <button
              type="button"
              onClick={() => {
                const sel = selection ?? selectColHeader(0, table);
                commitTable(sortTableBySelectedColumn(table, sel, 'asc'));
              }}
              title="Sort ascending by selected column"
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ArrowDownAZ className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                const sel = selection ?? selectColHeader(0, table);
                commitTable(sortTableBySelectedColumn(table, sel, 'desc'));
              }}
              title="Sort descending by selected column"
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ArrowUpZA className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (!activeCoord) return;
                const formula = computeAutoSumFormula(
                  table,
                  activeCoord.row,
                  activeCoord.col
                );
                if (formula) {
                  commitTable(
                    updateTableCell(table, activeCoord.row, activeCoord.col, {
                      text: formula,
                    })
                  );
                }
              }}
              disabled={!activeCoord}
              title="Auto-SUM above cells"
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <Sigma className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowFilterRow((v) => !v)}
              title="Filter column"
              className={`p-1 rounded cursor-pointer ${
                showFilterRow
                  ? 'bg-[#2563EB] text-white'
                  : 'hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
            </button>

            <span className="h-3.5 w-px bg-slate-300 dark:bg-slate-700 mx-0.5" />

            <button
              type="button"
              onClick={() =>
                commitTable({
                  ...table,
                  freezeHeaderRow: !table.freezeHeaderRow,
                })
              }
              title="Freeze header row on scroll"
              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] cursor-pointer ${
                table.freezeHeaderRow
                  ? 'bg-[#2563EB] border-[#2563EB] text-white'
                  : 'border-[#DDE2EA] dark:border-[#283347]'
              }`}
            >
              <Pin className="w-3 h-3" />
              <span>Freeze</span>
            </button>

            <button
              type="button"
              onClick={() =>
                commitTable({...table, bandedRows: !table.bandedRows})
              }
              title="Toggle banded rows"
              className={`px-1.5 py-0.5 rounded border text-[10px] cursor-pointer ${
                table.bandedRows
                  ? 'bg-[#2563EB] border-[#2563EB] text-white'
                  : 'border-[#DDE2EA] dark:border-[#283347]'
              }`}
            >
              Banded
            </button>

            <select
              aria-label="Cell padding"
              value={cellPadPx}
              onChange={(e) =>
                commitTable({...table, cellPaddingPx: Number(e.target.value)})
              }
              className={`px-1 py-0.5 rounded border text-[10px] cursor-pointer ${
                isDark
                  ? 'bg-[#0F141E] border-[#283347] text-slate-200'
                  : 'bg-white border-[#DDE2EA] text-[#141B29]'
              }`}
              title="Cell padding"
            >
              <option value={3}>Tight</option>
              <option value={6}>Normal</option>
              <option value={10}>Roomy</option>
            </select>

            <select
              aria-label="Table style preset"
              value={table.tableStyleId ?? 'classic-slate'}
              onChange={(e) =>
                commitTable(applyTableStylePreset(table, e.target.value))
              }
              className={`px-1 py-0.5 rounded border text-[10px] cursor-pointer ${
                isDark
                  ? 'bg-[#0F141E] border-[#283347] text-slate-200'
                  : 'bg-white border-[#DDE2EA] text-[#141B29]'
              }`}
              title="Table style"
            >
              {TABLE_STYLE_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>

          {showFilterRow && (
            <div className="flex items-center gap-1.5 pt-1 border-t border-[#DDE2EA] dark:border-[#283347]">
              <select
                value={table.filterCol ?? 0}
                onChange={(e) =>
                  commitTable({...table, filterCol: Number(e.target.value)})
                }
                className="px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-transparent text-[10px]"
              >
                {Array.from({length: colCount}, (_, c) => (
                  <option key={c} value={c}>
                    Col {colIndexToLetter(c)}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={table.filterQuery ?? ''}
                onChange={(e) =>
                  commitTable({
                    ...table,
                    filterCol: table.filterCol ?? 0,
                    filterQuery: e.target.value,
                  })
                }
                placeholder="Filter rows containing..."
                className="flex-1 px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-transparent text-[10px] outline-none"
              />
            </div>
          )}
        </div>
      )}

      {/* Scrollable Table Surface (supports Freeze Header Row) */}
      <div
        className={`w-full overflow-x-auto ${
          table.freezeHeaderRow ? 'max-h-[360px] overflow-y-auto' : ''
        }`}
      >
        <table
          ref={tableElRef}
          className="w-full border-collapse table-fixed"
          style={{
            backgroundColor: resolvedPaper,
            color: resolvedInk,
            fontSize: `${fontSizePx}px`,
            border:
              borderStyleMode === 'none'
                ? 'none'
                : `1px solid ${resolvedBorderColor}`,
          }}
        >
          <colgroup>
            {!readOnly && <col style={{width: '28px'}} />}
            {colWidths.map((w, c) => (
              <col
                key={c}
                style={{
                  width: !readOnly
                    ? `calc(${(w * 100).toFixed(2)}% - ${(w * 28).toFixed(2)}px)`
                    : `${(w * 100).toFixed(2)}%`,
                }}
              />
            ))}
          </colgroup>

          {/* Interactive Excel Column Headers (A, B, C...) */}
          {!readOnly && (
            <thead>
              <tr
                className={
                  isDark ? 'bg-[#0F141E] text-slate-400' : 'bg-[#F8FAFC] text-[#64748B]'
                }
              >
                <th
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelection(selectAllTableCells(table));
                    containerRef.current?.focus();
                  }}
                  title="Select entire table (Ctrl+A)"
                  className="border border-slate-300/60 dark:border-slate-700/80 text-[10px] font-mono text-center cursor-pointer hover:bg-[#2563EB]/15"
                >
                  #
                </th>
                {Array.from({length: colCount}, (_, c) => {
                  const colSelected =
                    selectionBox !== null &&
                    c >= selectionBox.c1 &&
                    c <= selectionBox.c2;
                  const isDropOver =
                    dragReorder?.axis === 'col' && dragReorder.overIdx === c;
                  return (
                    <th
                      key={`ch-${c}`}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setEditingCell(null);
                        containerRef.current?.focus();
                        if (e.shiftKey && selection) {
                          setSelection(
                            selectHeaderRange('col', selection.anchor.col, c, table)
                          );
                        } else {
                          dragModeRef.current = {
                            kind: 'header',
                            axis: 'col',
                            startIdx: c,
                          };
                          setSelection(selectColHeader(c, table));
                        }
                      }}
                      onPointerEnter={() => {
                        const drag = dragModeRef.current;
                        if (drag?.kind === 'header' && drag.axis === 'col') {
                          setSelection(
                            selectHeaderRange('col', drag.startIdx, c, table)
                          );
                        }
                        if (dragReorder?.axis === 'col') {
                          setDragReorder({...dragReorder, overIdx: c});
                        }
                      }}
                      onPointerUp={() => {
                        if (
                          dragReorder?.axis === 'col' &&
                          dragReorder.fromIdx !== c
                        ) {
                          commitTable(reorderTableCols(table, dragReorder.fromIdx, c));
                          setDragReorder(null);
                        }
                      }}
                      className={`relative border border-slate-300/60 dark:border-slate-700/80 py-0.5 px-1 text-[10px] font-mono font-semibold text-center cursor-pointer select-none ${
                        colSelected
                          ? 'bg-[#2563EB]/20 text-[#2563EB] dark:text-blue-300'
                          : 'hover:bg-black/5 dark:hover:bg-white/5'
                      } ${isDropOver ? 'ring-2 ring-inset ring-amber-500' : ''}`}
                    >
                      <div className="flex items-center justify-center gap-0.5">
                        <span
                          title="Drag to reorder column"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setDragReorder({axis: 'col', fromIdx: c, overIdx: c});
                          }}
                          className="cursor-grab opacity-50 hover:opacity-100"
                        >
                          <GripHorizontal className="w-2.5 h-2.5" />
                        </span>
                        <span>{colIndexToLetter(c)}</span>
                      </div>
                      {/* Column multi-resize handle */}
                      <span
                        title="Drag to resize column (resizes all selected columns together)"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          dragModeRef.current = {
                            kind: 'resize-col',
                            colIndex: c,
                            startX: e.clientX,
                            tableWidth:
                              tableElRef.current?.getBoundingClientRect().width ?? 400,
                            initialTable: table,
                          };
                        }}
                        style={{touchAction: 'none'}}
                        className="absolute top-0 right-0 bottom-0 w-1.5 cursor-col-resize hover:bg-[#2563EB]/60"
                      />
                    </th>
                  );
                })}
              </tr>
            </thead>
          )}

          <tbody>
            {visibleRowIndices.map((r) => {
              const row = table.rows[r];
              if (!row) return null;
              const isHeader = table.hasHeaderRow && r === 0;
              const isBanded =
                Boolean(table.bandedRows) && !isHeader && r % 2 === 1;
              const rowSelected =
                selectionBox !== null &&
                r >= selectionBox.r1 &&
                r <= selectionBox.r2;
              const isRowDropOver =
                dragReorder?.axis === 'row' && dragReorder.overIdx === r;

              return (
                <tr
                  key={r}
                  className={
                    isHeader && table.freezeHeaderRow
                      ? 'sticky top-0 z-10 shadow-xs'
                      : undefined
                  }
                >
                  {/* Interactive Row Header (1, 2, 3...) */}
                  {!readOnly && (
                    <th
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setEditingCell(null);
                        containerRef.current?.focus();
                        if (e.shiftKey && selection) {
                          setSelection(
                            selectHeaderRange('row', selection.anchor.row, r, table)
                          );
                        } else {
                          dragModeRef.current = {
                            kind: 'header',
                            axis: 'row',
                            startIdx: r,
                          };
                          setSelection(selectRowHeader(r, table));
                        }
                      }}
                      onPointerEnter={() => {
                        const drag = dragModeRef.current;
                        if (drag?.kind === 'header' && drag.axis === 'row') {
                          setSelection(
                            selectHeaderRange('row', drag.startIdx, r, table)
                          );
                        }
                        if (dragReorder?.axis === 'row') {
                          setDragReorder({...dragReorder, overIdx: r});
                        }
                      }}
                      onPointerUp={() => {
                        if (
                          dragReorder?.axis === 'row' &&
                          dragReorder.fromIdx !== r
                        ) {
                          commitTable(reorderTableRows(table, dragReorder.fromIdx, r));
                          setDragReorder(null);
                        }
                      }}
                      className={`border border-slate-300/60 dark:border-slate-700/80 text-[10px] font-mono font-semibold text-center cursor-pointer select-none ${
                        rowSelected
                          ? 'bg-[#2563EB]/20 text-[#2563EB] dark:text-blue-300'
                          : isDark
                            ? 'bg-[#0F141E] text-slate-400 hover:bg-white/5'
                            : 'bg-[#F8FAFC] text-[#64748B] hover:bg-black/5'
                      } ${isRowDropOver ? 'ring-2 ring-inset ring-amber-500' : ''}`}
                    >
                      <div className="flex items-center justify-center gap-0.5">
                        <span
                          title="Drag to reorder row"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setDragReorder({axis: 'row', fromIdx: r, overIdx: r});
                          }}
                          className="cursor-grab opacity-50 hover:opacity-100"
                        >
                          <GripVertical className="w-2.5 h-2.5" />
                        </span>
                        <span>{r + 1}</span>
                      </div>
                    </th>
                  )}

                  {row.map((cell, c) => {
                    if (cell.mergedInto) return null;
                    const selected = isCellSelected(selection, r, c);
                    const isAnchor =
                      activeCoord?.row === r && activeCoord?.col === c;
                    const isEditing =
                      editingCell?.row === r && editingCell?.col === c;
                    const isFillCorner =
                      !readOnly &&
                      selectionBox !== null &&
                      r === selectionBox.r2 &&
                      c === selectionBox.c2;

                    const isFillPreview =
                      fillTarget !== null &&
                      selectionBox !== null &&
                      ((r > selectionBox.r2 &&
                        r <= fillTarget.row &&
                        c >= selectionBox.c1 &&
                        c <= selectionBox.c2) ||
                        (c > selectionBox.c2 &&
                          c <= fillTarget.col &&
                          r >= selectionBox.r1 &&
                          r <= selectionBox.r2));

                    const evaluated = evaluateTableCell(table, r, c);
                    const displayStr = table.showFormulas
                      ? cell.text
                      : evaluated.displayValue;

                    const cellBg =
                      cell.bgColor ||
                      (isHeader
                        ? resolvedHeaderBg
                        : isBanded
                          ? bandBgColor
                          : 'transparent');
                    const cellColor =
                      cell.textColor ||
                      (isHeader ? resolvedHeaderText : resolvedInk);

                    const cellBorderCss =
                      borderStyleMode === 'all'
                        ? `1px solid ${resolvedBorderColor}`
                        : borderStyleMode === 'horizontal'
                          ? undefined
                          : 'none';

                    return (
                      <td
                        key={`${r}-${c}`}
                        rowSpan={cell.rowSpan}
                        colSpan={cell.colSpan}
                        data-cell-coord={`${r},${c}`}
                        data-cell-selected={selected ? 'true' : undefined}
                        onPointerDown={(e) => {
                          if (readOnly) return;
                          e.stopPropagation();
                          containerRef.current?.focus();
                          if (
                            editingCell &&
                            (editingCell.row !== r || editingCell.col !== c)
                          ) {
                            commitCellEdit(editingCell, editDraft);
                          }
                          if (e.shiftKey && selection) {
                            setSelection(
                              selectCellRange(selection.anchor, {row: r, col: c})
                            );
                          } else if (e.ctrlKey || e.metaKey) {
                            const base =
                              selection ?? selectCellRange({row: r, col: c});
                            setSelection(toggleCtrlCell(base, {row: r, col: c}));
                          } else {
                            dragModeRef.current = {
                              kind: 'cells',
                              anchor: {row: r, col: c},
                            };
                            setSelection(selectCellRange({row: r, col: c}));
                          }
                        }}
                        onPointerEnter={() => {
                          const drag = dragModeRef.current;
                          if (!drag) return;
                          if (drag.kind === 'cells') {
                            setSelection(
                              selectCellRange(drag.anchor, {row: r, col: c})
                            );
                          } else if (drag.kind === 'fill') {
                            setFillTarget({row: r, col: c});
                          }
                        }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          startEditingCell({row: r, col: c});
                        }}
                        style={{
                          paddingTop: `${notebookGridLineHeightPx ? Math.max(2, cellPadPx) : cellPadPx}px`,
                          paddingBottom: `${notebookGridLineHeightPx ? Math.max(2, cellPadPx) : cellPadPx}px`,
                          paddingLeft: `${Math.max(6, cellPadPx)}px`,
                          paddingRight: `${Math.max(6, cellPadPx)}px`,
                          height: notebookGridLineHeightPx
                            ? `${notebookGridLineHeightPx * (cell.rowSpan ?? 1)}px`
                            : undefined,
                          lineHeight: notebookGridLineHeightPx
                            ? `${Math.max(14, notebookGridLineHeightPx - Math.max(4, cellPadPx * 2))}px`
                            : undefined,
                          backgroundColor: cellBg,
                          color: cellColor,
                          fontWeight: cell.bold || isHeader ? 600 : 400,
                          fontStyle: cell.italic ? 'italic' : 'normal',
                          textDecoration: cell.underline ? 'underline' : 'none',
                          textAlign: cell.align ?? 'left',
                          fontFamily: resolveFontFamilyCss(cell.fontFamily),
                          fontSize: cell.fontSize ? `${cell.fontSize}px` : undefined,
                          whiteSpace:
                            cell.wrapText === false ? 'nowrap' : 'pre-wrap',
                          overflow:
                            cell.wrapText === false ? 'hidden' : 'visible',
                          textOverflow:
                            cell.wrapText === false ? 'ellipsis' : 'clip',
                          border: cellBorderCss,
                          borderBottom:
                            borderStyleMode === 'horizontal'
                              ? `1px solid ${resolvedBorderColor}`
                              : undefined,
                        }}
                        className={`relative ${notebookGridLineHeightPx ? 'align-middle' : 'align-top'} transition-colors ${
                          selected
                            ? 'ring-2 ring-inset ring-[#2563EB] bg-[#2563EB]/[0.08]'
                            : ''
                        } ${isAnchor ? 'ring-[#1D4ED8]' : ''} ${
                          isFillPreview
                            ? 'outline-2 outline-dashed outline-[#2563EB] -outline-offset-2'
                            : ''
                        }`}
                      >
                        {isEditing ? (
                          <textarea
                            ref={cellTextareaRef}
                            autoFocus
                            rows={Math.max(1, editDraft.split('\n').length)}
                            value={editDraft}
                            onChange={(e) => {
                              setEditDraft(e.target.value);
                            }}
                            onBlur={() => commitCellEdit({row: r, col: c}, editDraft)}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === 'Enter') {
                                const el = e.currentTarget;
                                const s = el.selectionStart ?? editDraft.length;
                                const en = el.selectionEnd ?? editDraft.length;
                                // Ctrl/Cmd+Enter always commits & moves down
                                if (e.ctrlKey || e.metaKey) {
                                  e.preventDefault();
                                  commitCellEdit({row: r, col: c}, editDraft);
                                  const nextR = Math.min(rowCount - 1, r + 1);
                                  setSelection(selectCellRange({row: nextR, col: c}));
                                  containerRef.current?.focus();
                                  return;
                                }
                                // Auto-continue numbered (1. -> 2.) or bullet (• -> •) lists inside cell
                                const cont = getListEnterContinuation(editDraft, s, en);
                                if (cont) {
                                  e.preventDefault();
                                  setEditDraft(cont.nextValue);
                                  requestAnimationFrame(() => {
                                    cellTextareaRef.current?.setSelectionRange(
                                      cont.nextCaret,
                                      cont.nextCaret
                                    );
                                  });
                                  return;
                                }
                                // Shift+Enter or Alt+Enter inserts a plain new line inside the cell
                                if (e.shiftKey || e.altKey) {
                                  e.preventDefault();
                                  const nv = `${editDraft.slice(0, s)}\n${editDraft.slice(en)}`;
                                  setEditDraft(nv);
                                  requestAnimationFrame(() => {
                                    cellTextareaRef.current?.setSelectionRange(
                                      s + 1,
                                      s + 1
                                    );
                                  });
                                  return;
                                }
                                e.preventDefault();
                                commitCellEdit({row: r, col: c}, editDraft);
                                const nextR = Math.min(rowCount - 1, r + 1);
                                setSelection(selectCellRange({row: nextR, col: c}));
                                containerRef.current?.focus();
                              } else if (e.key === 'Escape') {
                                e.preventDefault();
                                setEditingCell(null);
                                containerRef.current?.focus();
                              } else if (e.key === 'Tab') {
                                e.preventDefault();
                                commitCellEdit({row: r, col: c}, editDraft);
                                const nextC = Math.min(colCount - 1, c + 1);
                                setSelection(selectCellRange({row: r, col: nextC}));
                                containerRef.current?.focus();
                              }
                            }}
                            onFocus={(e) => {
                              const len = e.currentTarget.value.length;
                              e.currentTarget.setSelectionRange(len, len);
                            }}
                            className="w-full min-h-[1.25em] bg-transparent outline-none text-inherit font-inherit p-0 m-0 resize-none leading-snug block overflow-hidden"
                          />
                        ) : (
                          <div className="min-h-[1.2em] break-words whitespace-pre-wrap">
                            {displayStr}
                          </div>
                        )}

                        {/* Draggable Bottom-Right Corner Fill Handle (Fill Down / Fill Right) */}
                        {isFillCorner && !isEditing && (
                          <span
                            data-table-fill-handle="true"
                            title="Drag down or right to fill series / copy formulas"
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              if (!selectionBox) return;
                              dragModeRef.current = {
                                kind: 'fill',
                                sourceRange: selectionBox,
                              };
                              setFillTarget({row: r, col: c});
                            }}
                            style={{touchAction: 'none'}}
                            className="absolute -right-[4px] -bottom-[4px] w-2.5 h-2.5 bg-[#2563EB] border border-white dark:border-slate-900 rounded-[1px] cursor-crosshair z-20"
                          />
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
