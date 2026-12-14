import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownAZ,
  ArrowUpZA,
  BarChart3,
  Bold,
  Columns3,
  Combine,
  Filter,
  Italic,
  Minus,
  Plus,
  Rows3,
  Sigma,
  Split,
  Trash2,
  Underline,
  WrapText,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {chartFromTable} from '../engines/chartEngine';
import {
  colIndexToLetter,
  computeAutoSumFormula,
  evaluateTableCell,
  getFilteredTableRowIndices,
  mergeTableCells,
  sortTableByColumn,
  unmergeTableCell,
} from '../engines/tableFormulaEngine';
import {
  addTableColumn,
  addTableRow,
  deleteTableColumn,
  deleteTableRow,
  updateTableCell,
} from '../engines/tablePasteEngine';
import type {
  ChartData,
  StructuredTableData,
  TableNumberFormat,
} from '../types/document';

interface EditableTableBlockProps {
  table: StructuredTableData;
  onChange: (next: StructuredTableData) => void;
  onDelete?: () => void;
  onCreateChartFromTable?: (chart: ChartData) => void;
  readOnly?: boolean;
  isDark?: boolean;
  inkColor?: string;
  paperColor?: string;
  borderColor?: string;
  headerBgColor?: string;
  fontSizePx?: number;
  compact?: boolean;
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

function resolveFontFamilyCss(family?: 'sans' | 'serif' | 'mono'): string {
  if (family === 'serif') return 'Georgia, "Times New Roman", serif';
  if (family === 'mono') return 'ui-monospace, SFMono-Regular, Menlo, monospace';
  return 'inherit';
}

const AutoGrowCellInput: React.FC<{
  rawValue: string;
  displayValue: string;
  isEditing: boolean;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: 'left' | 'center' | 'right';
  wrapText?: boolean;
  fontFamily?: 'sans' | 'serif' | 'mono';
  textColor?: string;
  fontSizePx: number;
  readOnly?: boolean;
  onChange: (val: string) => void;
  onFocusCell: () => void;
  onBlurCell: () => void;
}> = ({
  rawValue,
  displayValue,
  isEditing,
  bold,
  italic,
  underline,
  align = 'left',
  wrapText = true,
  fontFamily,
  textColor,
  fontSizePx,
  readOnly,
  onChange,
  onFocusCell,
  onBlurCell,
}) => {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const shown = isEditing ? rawValue : displayValue;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(18, el.scrollHeight)}px`;
  }, [shown, fontSizePx, wrapText]);

  const sharedStyle: React.CSSProperties = {
    fontSize: `${fontSizePx}px`,
    fontWeight: bold ? 600 : 400,
    fontStyle: italic ? 'italic' : 'normal',
    textDecoration: underline ? 'underline' : 'none',
    textAlign: align,
    color: textColor,
    fontFamily: resolveFontFamilyCss(fontFamily),
    lineHeight: 1.38,
  };

  if (readOnly) {
    return (
      <div
        style={sharedStyle}
        className={`${wrapText ? 'whitespace-pre-wrap break-words' : 'whitespace-nowrap overflow-hidden text-ellipsis'} min-h-[18px]`}
      >
        {displayValue}
      </div>
    );
  }

  return (
    <textarea
      ref={ref}
      rows={1}
      value={shown}
      onFocus={onFocusCell}
      onBlur={onBlurCell}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => {
        onChange(e.target.value);
        e.currentTarget.style.height = 'auto';
        e.currentTarget.style.height = `${Math.max(18, e.currentTarget.scrollHeight)}px`;
      }}
      style={sharedStyle}
      className={`block w-full bg-transparent border-0 outline-none resize-none overflow-hidden p-0 m-0 focus:ring-0 ${
        wrapText ? 'whitespace-pre-wrap break-words' : 'whitespace-nowrap'
      }`}
    />
  );
};

export const EditableTableBlock: React.FC<EditableTableBlockProps> = ({
  table,
  onChange,
  onDelete,
  onCreateChartFromTable,
  readOnly = false,
  isDark = false,
  inkColor,
  paperColor,
  borderColor,
  headerBgColor,
  fontSizePx = 12.5,
  compact = false,
}) => {
  const [activeCell, setActiveCell] = useState<{r: number; c: number} | null>(
    null
  );
  const [editingCell, setEditingCell] = useState<{r: number; c: number} | null>(
    null
  );
  const [focused, setFocused] = useState(false);
  const [showFilterRow, setShowFilterRow] = useState(
    Boolean(table.filterQuery && table.filterQuery.trim())
  );

  const resolvedBorder =
    borderColor || table.borderColor || (isDark ? '#334155' : '#CBD5E1');
  const resolvedHeaderBg =
    headerBgColor ||
    table.headerBgColor ||
    (isDark ? 'rgba(51, 65, 85, 0.72)' : '#EFF4FB');
  const resolvedBodyBg = paperColor || (isDark ? '#18202F' : '#FFFFFF');
  const resolvedInk = inkColor || (isDark ? '#E2E8F0' : '#141B29');
  const padPx = compact ? 4 : table.cellPaddingPx ?? 6;
  const colCount = table.rows[0]?.length ?? 0;
  const borderStyle = table.borderStyle ?? 'all';

  const currentCell =
    activeCell && table.rows[activeCell.r]?.[activeCell.c]
      ? table.rows[activeCell.r][activeCell.c]
      : null;

  const visibleRowIndices = useMemo(
    () => getFilteredTableRowIndices(table),
    [table]
  );

  const colWidths = useMemo<number[]>(() => {
    if (table.colWidths && table.colWidths.length === colCount) {
      return table.colWidths;
    }
    if (colCount <= 0) return [];
    const even = Number((100 / colCount).toFixed(2));
    return Array.from({length: colCount}, () => even);
  }, [table.colWidths, colCount]);

  const patchActiveCell = (patch: Partial<StructuredTableData['rows'][number][number]>) => {
    if (!activeCell) return;
    onChange(updateTableCell(table, activeCell.r, activeCell.c, patch));
  };

  const handleAdjustColumnWidth = (colIdx: number, deltaPct: number) => {
    if (colCount < 2) return;
    const next = [...colWidths];
    const neighbor = colIdx + 1 < colCount ? colIdx + 1 : colIdx - 1;
    const targetNext = Math.max(8, Math.min(75, next[colIdx] + deltaPct));
    const appliedDelta = targetNext - next[colIdx];
    const neighborNext = Math.max(8, next[neighbor] - appliedDelta);
    const actualDelta = next[neighbor] - neighborNext;
    next[colIdx] = Number((next[colIdx] + actualDelta).toFixed(2));
    next[neighbor] = Number(neighborNext.toFixed(2));
    onChange({...table, colWidths: next});
  };

  const handleAutoSum = () => {
    const r = activeCell ? activeCell.r : table.rows.length - 1;
    const c = activeCell ? activeCell.c : Math.max(0, colCount - 1);
    const formula = computeAutoSumFormula(table, r, c);
    onChange(updateTableCell(table, r, c, {text: formula, bold: true}));
    setActiveCell({r, c});
  };

  const handleMergeWithNext = () => {
    if (!activeCell) return;
    const {r, c} = activeCell;
    const cell = table.rows[r]?.[c];
    if (!cell) return;
    if ((cell.colSpan ?? 1) > 1 || (cell.rowSpan ?? 1) > 1) {
      onChange(unmergeTableCell(table, r, c));
      return;
    }
    const endCol = Math.min(colCount - 1, c + 1);
    if (endCol > c) {
      onChange(mergeTableCells(table, r, c, r, endCol));
    }
  };

  const activeColRef = activeCell
    ? `${colIndexToLetter(activeCell.c)}${activeCell.r + 1}`
    : null;

  return (
    <div
      data-editable-table-id={table.id}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setFocused(false);
        }
      }}
      className="group/tbl relative w-full my-1"
    >
      {/* Contextual Table Studio Ribbon (visible on hover or focus) */}
      {!readOnly && (
        <div
          data-table-toolbar="true"
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).tagName !== 'INPUT' && (e.target as HTMLElement).tagName !== 'SELECT') {
              e.preventDefault();
            }
          }}
          className={`flex flex-col gap-1 mb-1.5 text-[10px] font-sans transition-opacity select-none ${
            focused
              ? 'opacity-100'
              : 'opacity-0 group-hover/tbl:opacity-100 focus-within:opacity-100'
          }`}
        >
          {/* Row 1: Structure, Sort, Filter, AutoSum, Formulas, Chart, Delete */}
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-white/95 dark:bg-[#151C28]/95 shadow-xs">
            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[#475569] dark:text-slate-300 font-semibold font-mono">
              {activeColRef ? `${activeColRef}` : `${table.rows.length}×${colCount}`}
            </span>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange(
                  addTableRow(
                    table,
                    activeCell ? activeCell.r + 1 : table.rows.length
                  )
                );
              }}
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] text-[#141B29] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              title="Insert row below"
            >
              <Plus className="w-2.5 h-2.5" />
              <Rows3 className="w-2.5 h-2.5" />
              <span>Row</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange(
                  addTableColumn(
                    table,
                    activeCell ? activeCell.c + 1 : Math.max(1, colCount)
                  )
                );
              }}
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] text-[#141B29] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              title="Insert column right"
            >
              <Plus className="w-2.5 h-2.5" />
              <Columns3 className="w-2.5 h-2.5" />
              <span>Col</span>
            </button>

            {table.rows.length > 1 && activeCell && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(deleteTableRow(table, activeCell.r));
                  setActiveCell(null);
                }}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] text-[#5A6578] dark:text-slate-300 hover:text-[#D93025] cursor-pointer"
                title="Delete active row"
              >
                <Minus className="w-2.5 h-2.5" />
                <span>Row</span>
              </button>
            )}
            {colCount > 1 && activeCell && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(deleteTableColumn(table, activeCell.c));
                  setActiveCell(null);
                }}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] text-[#5A6578] dark:text-slate-300 hover:text-[#D93025] cursor-pointer"
                title="Delete active column"
              >
                <Minus className="w-2.5 h-2.5" />
                <span>Col</span>
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange(
                  sortTableByColumn(table, activeCell?.c ?? 0, 'asc')
                );
              }}
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] text-[#141B29] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              title="Sort active column A→Z"
            >
              <ArrowDownAZ className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange(
                  sortTableByColumn(table, activeCell?.c ?? 0, 'desc')
                );
              }}
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] text-[#141B29] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              title="Sort active column Z→A"
            >
              <ArrowUpZA className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowFilterRow((v) => !v);
              }}
              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border cursor-pointer ${
                showFilterRow || table.filterQuery
                  ? 'border-[#2563EB]/40 bg-[#EFF6FF] dark:bg-[#1E3A5F]/40 text-[#2563EB] dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] text-[#5A6578] dark:text-slate-300'
              }`}
              title="Filter rows"
            >
              <Filter className="w-2.5 h-2.5" />
              <span>Filter</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleAutoSum();
              }}
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] text-[#141B29] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer font-semibold"
              title="AutoSum (Σ) cells above or left"
            >
              <Sigma className="w-2.5 h-2.5" />
              <span>AutoSum</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange({...table, showFormulas: !table.showFormulas});
              }}
              className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                table.showFormulas
                  ? 'border-[#D93025]/40 bg-[#FEF2F2] dark:bg-[#451A1A]/40 text-[#D93025]'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] text-[#5A6578] dark:text-slate-300'
              }`}
              title="Show formulas instead of calculated values"
            >
              fx
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange({...table, hasHeaderRow: !table.hasHeaderRow});
              }}
              className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                table.hasHeaderRow
                  ? 'border-[#2563EB]/40 bg-[#EFF6FF] dark:bg-[#1E3A5F]/40 text-[#2563EB] dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] text-[#5A6578] dark:text-slate-300'
              }`}
              title="Toggle header row tint"
            >
              Header
            </button>

            {onCreateChartFromTable && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCreateChartFromTable(chartFromTable(table));
                }}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[#2563EB]/40 bg-[#EFF6FF] dark:bg-[#1E3A5F]/40 text-[#1D4ED8] dark:text-blue-200 hover:bg-[#DBEAFE] cursor-pointer font-medium"
                title="Create a chart from this table"
              >
                <BarChart3 className="w-2.5 h-2.5" />
                <span>Chart</span>
              </button>
            )}

            {onDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete();
                }}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#D93025] text-white hover:bg-[#B91C1C] cursor-pointer ml-auto"
                title="Delete table"
              >
                <Trash2 className="w-2.5 h-2.5" />
              </button>
            )}
          </div>

          {/* Row 2: Cell Formatting (shown when a cell is active) */}
          {focused && activeCell && currentCell && (
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101724]">
              <select
                value={currentCell.fontFamily ?? 'sans'}
                onChange={(e) =>
                  patchActiveCell({
                    fontFamily: e.target.value as 'sans' | 'serif' | 'mono',
                  })
                }
                aria-label="Cell font"
                className="h-5 px-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] text-[10px] cursor-pointer"
              >
                <option value="sans">Sans</option>
                <option value="serif">Serif</option>
                <option value="mono">Mono</option>
              </select>

              <button
                type="button"
                onClick={() => patchActiveCell({bold: !currentCell.bold})}
                className={`w-5 h-5 rounded inline-flex items-center justify-center cursor-pointer ${
                  currentCell.bold
                    ? 'bg-[#D93025] text-white'
                    : 'hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
                title="Bold cell"
              >
                <Bold className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => patchActiveCell({italic: !currentCell.italic})}
                className={`w-5 h-5 rounded inline-flex items-center justify-center cursor-pointer ${
                  currentCell.italic
                    ? 'bg-[#D93025] text-white'
                    : 'hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
                title="Italic cell"
              >
                <Italic className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() =>
                  patchActiveCell({underline: !currentCell.underline})
                }
                className={`w-5 h-5 rounded inline-flex items-center justify-center cursor-pointer ${
                  currentCell.underline
                    ? 'bg-[#D93025] text-white'
                    : 'hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
                title="Underline cell"
              >
                <Underline className="w-3 h-3" />
              </button>

              {(
                [
                  {id: 'left', icon: AlignLeft},
                  {id: 'center', icon: AlignCenter},
                  {id: 'right', icon: AlignRight},
                ] as const
              ).map(({id, icon: Icon}) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => patchActiveCell({align: id})}
                  className={`w-5 h-5 rounded inline-flex items-center justify-center cursor-pointer ${
                    (currentCell.align ?? 'left') === id
                      ? 'bg-[#2563EB]/15 text-[#2563EB]'
                      : 'hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                  title={`Align ${id}`}
                >
                  <Icon className="w-3 h-3" />
                </button>
              ))}

              <button
                type="button"
                onClick={() =>
                  patchActiveCell({wrapText: currentCell.wrapText === false})
                }
                className={`w-5 h-5 rounded inline-flex items-center justify-center cursor-pointer ${
                  currentCell.wrapText !== false
                    ? 'bg-[#2563EB]/15 text-[#2563EB]'
                    : 'hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
                title="Wrap text in cell"
              >
                <WrapText className="w-3 h-3" />
              </button>

              <button
                type="button"
                onClick={handleMergeWithNext}
                className="inline-flex items-center gap-0.5 px-1.5 h-5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                title={
                  (currentCell.colSpan ?? 1) > 1
                    ? 'Unmerge cell'
                    : 'Merge & centre with cell to the right'
                }
              >
                {(currentCell.colSpan ?? 1) > 1 ? (
                  <>
                    <Split className="w-2.5 h-2.5" />
                    <span>Unmerge</span>
                  </>
                ) : (
                  <>
                    <Combine className="w-2.5 h-2.5" />
                    <span>Merge</span>
                  </>
                )}
              </button>

              <select
                value={currentCell.numberFormat ?? 'general'}
                onChange={(e) =>
                  patchActiveCell({
                    numberFormat: e.target.value as TableNumberFormat,
                  })
                }
                aria-label="Number format"
                className="h-5 px-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] text-[10px] cursor-pointer"
              >
                <option value="general">General</option>
                <option value="currency-inr">₹ INR</option>
                <option value="currency-usd">$ USD</option>
                <option value="percent">% Percent</option>
                <option value="comma">1,234</option>
                <option value="decimals-2">0.00</option>
              </select>

              <select
                value={borderStyle}
                onChange={(e) =>
                  onChange({
                    ...table,
                    borderStyle: e.target.value as StructuredTableData['borderStyle'],
                  })
                }
                aria-label="Table border style"
                className="h-5 px-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] text-[10px] cursor-pointer"
              >
                <option value="all">All borders</option>
                <option value="outer">Outer</option>
                <option value="horizontal">Horizontal</option>
                <option value="none">No borders</option>
              </select>

              {/* Fill swatches */}
              <div className="flex items-center gap-0.5 pl-1" title="Cell fill">
                {CELL_FILL_SWATCHES.map((hex) => (
                  <button
                    key={hex || 'none'}
                    type="button"
                    onClick={() => patchActiveCell({bgColor: hex || undefined})}
                    className={`w-3.5 h-3.5 rounded-xs border border-slate-300 dark:border-slate-600 cursor-pointer ${
                      (currentCell.bgColor ?? '') === hex
                        ? 'ring-1 ring-[#D93025]'
                        : ''
                    }`}
                    style={{backgroundColor: hex || '#FFFFFF'}}
                    title={hex ? `Fill ${hex}` : 'Clear fill'}
                  />
                ))}
              </div>

              {/* Text swatches */}
              <div className="flex items-center gap-0.5 pl-1" title="Cell text colour">
                {CELL_TEXT_SWATCHES.map((hex) => (
                  <button
                    key={hex || 'auto'}
                    type="button"
                    onClick={() => patchActiveCell({textColor: hex || undefined})}
                    className={`w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-600 cursor-pointer ${
                      (currentCell.textColor ?? '') === hex
                        ? 'ring-1 ring-[#D93025]'
                        : ''
                    }`}
                    style={{backgroundColor: hex || resolvedInk}}
                    title={hex ? `Text ${hex}` : 'Default ink'}
                  />
                ))}
              </div>

              {/* Column width nudge */}
              {colCount >= 2 && (
                <div className="flex items-center gap-0.5 pl-1">
                  <button
                    type="button"
                    onClick={() => handleAdjustColumnWidth(activeCell.c, -4)}
                    className="px-1 h-5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] hover:bg-slate-100 cursor-pointer"
                    title="Narrow active column"
                  >
                    ↔-
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdjustColumnWidth(activeCell.c, 4)}
                    className="px-1 h-5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] hover:bg-slate-100 cursor-pointer"
                    title="Widen active column"
                  >
                    ↔+
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Filter Row */}
          {showFilterRow && (
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#151C28]">
              <Filter className="w-3 h-3 text-[#2563EB]" />
              <select
                value={table.filterCol ?? 0}
                onChange={(e) =>
                  onChange({...table, filterCol: Number(e.target.value)})
                }
                aria-label="Filter column"
                className="h-6 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#0F141E] text-[10px]"
              >
                {Array.from({length: colCount}, (_, idx) => (
                  <option key={idx} value={idx}>
                    Col {colIndexToLetter(idx)}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={table.filterQuery ?? ''}
                onChange={(e) =>
                  onChange({
                    ...table,
                    filterCol: table.filterCol ?? 0,
                    filterQuery: e.target.value,
                  })
                }
                placeholder="Filter rows containing…"
                className="flex-1 h-6 px-2 rounded border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#0F141E] text-[11px]"
              />
              {table.filterQuery && (
                <button
                  type="button"
                  onClick={() => onChange({...table, filterQuery: ''})}
                  className="px-1.5 h-6 rounded text-[10px] text-[#D93025] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <div className="w-full overflow-x-auto rounded-md">
        <table
          style={{
            borderColor: resolvedBorder,
            backgroundColor: resolvedBodyBg,
            color: resolvedInk,
            border:
              borderStyle === 'outer' || borderStyle === 'all'
                ? `1px solid ${resolvedBorder}`
                : 'none',
          }}
          className="w-full border-collapse table-fixed"
        >
          <colgroup>
            {focused && !readOnly && <col style={{width: '22px'}} />}
            {colWidths.map((w, idx) => (
              <col key={idx} style={{width: `${w}%`}} />
            ))}
          </colgroup>
          {focused && !readOnly && (
            <thead>
              <tr className="bg-slate-100/80 dark:bg-slate-800/70 text-[9px] font-mono text-[#64748B] dark:text-slate-400 select-none">
                <th className="border border-slate-200 dark:border-slate-700 p-0.5 text-center">
                  #
                </th>
                {Array.from({length: colCount}, (_, cIdx) => (
                  <th
                    key={cIdx}
                    className={`border border-slate-200 dark:border-slate-700 p-0.5 text-center ${
                      activeCell?.c === cIdx
                        ? 'bg-[#EFF6FF] dark:bg-[#1E3A5F]/50 text-[#2563EB] dark:text-blue-300 font-bold'
                        : ''
                    }`}
                  >
                    {colIndexToLetter(cIdx)}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {visibleRowIndices.map((rIdx) => {
              const row = table.rows[rIdx];
              if (!row) return null;
              const isHeader = rIdx === 0 && table.hasHeaderRow;
              return (
                <tr key={rIdx}>
                  {focused && !readOnly && (
                    <td
                      className={`border border-slate-200 dark:border-slate-700 text-[9px] font-mono text-center select-none bg-slate-100/80 dark:bg-slate-800/70 ${
                        activeCell?.r === rIdx
                          ? 'bg-[#EFF6FF] dark:bg-[#1E3A5F]/50 text-[#2563EB] dark:text-blue-300 font-bold'
                          : 'text-[#64748B] dark:text-slate-400'
                      }`}
                    >
                      {rIdx + 1}
                    </td>
                  )}
                  {row.map((cell, cIdx) => {
                    if (cell.mergedInto) return null;
                    const CellTag = isHeader ? 'th' : 'td';
                    const isActive =
                      activeCell?.r === rIdx && activeCell?.c === cIdx;
                    const isEditing =
                      editingCell?.r === rIdx && editingCell?.c === cIdx;
                    const evaluated = evaluateTableCell(table, rIdx, cIdx);
                    const displayValue = table.showFormulas
                      ? cell.text
                      : evaluated.displayValue;

                    const cellBorderCss =
                      borderStyle === 'all'
                        ? `1px solid ${resolvedBorder}`
                        : borderStyle === 'horizontal'
                          ? `1px solid transparent`
                          : 'none';

                    return (
                      <CellTag
                        key={cIdx}
                        colSpan={cell.colSpan && cell.colSpan > 1 ? cell.colSpan : undefined}
                        rowSpan={cell.rowSpan && cell.rowSpan > 1 ? cell.rowSpan : undefined}
                        style={{
                          border: cellBorderCss,
                          borderBottom:
                            borderStyle === 'horizontal'
                              ? `1px solid ${resolvedBorder}`
                              : borderStyle === 'all'
                                ? `1px solid ${resolvedBorder}`
                                : undefined,
                          backgroundColor:
                            cell.bgColor ||
                            (isHeader ? resolvedHeaderBg : resolvedBodyBg),
                          padding: `${padPx}px ${padPx + 2}px`,
                          verticalAlign: 'top',
                        }}
                        className={`align-top transition-shadow ${
                          isActive
                            ? 'ring-2 ring-inset ring-[#2563EB]/60'
                            : ''
                        }`}
                      >
                        <AutoGrowCellInput
                          rawValue={cell.text}
                          displayValue={displayValue}
                          isEditing={isEditing}
                          bold={isHeader || cell.bold}
                          italic={cell.italic}
                          underline={cell.underline}
                          align={cell.align}
                          wrapText={cell.wrapText}
                          fontFamily={
                            cell.fontFamily === 'serif' || cell.fontFamily === 'mono'
                              ? cell.fontFamily
                              : 'sans'
                          }
                          textColor={
                            evaluated.error
                              ? '#D93025'
                              : cell.textColor || resolvedInk
                          }
                          fontSizePx={cell.fontSize ?? fontSizePx}
                          readOnly={readOnly}
                          onFocusCell={() => {
                            setActiveCell({r: rIdx, c: cIdx});
                            setEditingCell({r: rIdx, c: cIdx});
                          }}
                          onBlurCell={() => {
                            setEditingCell((prev) =>
                              prev?.r === rIdx && prev?.c === cIdx ? null : prev
                            );
                          }}
                          onChange={(nextText) =>
                            onChange(
                              updateTableCell(table, rIdx, cIdx, {
                                text: nextText,
                              })
                            )
                          }
                        />
                      </CellTag>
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
