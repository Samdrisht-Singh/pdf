import {Columns3, Minus, Plus, Rows3, Trash2} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {
  addTableColumn,
  addTableRow,
  deleteTableColumn,
  deleteTableRow,
  updateTableCell,
} from '../engines/tablePasteEngine';
import type {StructuredTableData} from '../types/document';

interface EditableTableBlockProps {
  table: StructuredTableData;
  onChange: (next: StructuredTableData) => void;
  onDelete?: () => void;
  readOnly?: boolean;
  isDark?: boolean;
  inkColor?: string;
  paperColor?: string;
  borderColor?: string;
  headerBgColor?: string;
  fontSizePx?: number;
  compact?: boolean;
}

const AutoGrowCellInput: React.FC<{
  value: string;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  textColor?: string;
  fontSizePx: number;
  readOnly?: boolean;
  onChange: (val: string) => void;
  onFocusCell: () => void;
}> = ({
  value,
  bold,
  align = 'left',
  textColor,
  fontSizePx,
  readOnly,
  onChange,
  onFocusCell,
}) => {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(18, el.scrollHeight)}px`;
  }, [value, fontSizePx]);

  if (readOnly) {
    return (
      <div
        style={{
          fontSize: `${fontSizePx}px`,
          fontWeight: bold ? 600 : 400,
          textAlign: align,
          color: textColor,
          lineHeight: 1.38,
        }}
        className="whitespace-pre-wrap break-words min-h-[18px]"
      >
        {value}
      </div>
    );
  }

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onFocus={onFocusCell}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => {
        onChange(e.target.value);
        e.currentTarget.style.height = 'auto';
        e.currentTarget.style.height = `${Math.max(18, e.currentTarget.scrollHeight)}px`;
      }}
      style={{
        fontSize: `${fontSizePx}px`,
        fontWeight: bold ? 600 : 400,
        textAlign: align,
        color: textColor,
        lineHeight: 1.38,
      }}
      className="block w-full bg-transparent border-0 outline-none resize-none overflow-hidden whitespace-pre-wrap break-words p-0 m-0 focus:ring-0"
    />
  );
};

export const EditableTableBlock: React.FC<EditableTableBlockProps> = ({
  table,
  onChange,
  onDelete,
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
  const [focused, setFocused] = useState(false);

  const resolvedBorder =
    borderColor || table.borderColor || (isDark ? '#334155' : '#CBD5E1');
  const resolvedHeaderBg =
    headerBgColor ||
    table.headerBgColor ||
    (isDark ? 'rgba(51, 65, 85, 0.72)' : '#EFF4FB');
  const resolvedBodyBg = paperColor || (isDark ? '#18202F' : '#FFFFFF');
  const resolvedInk = inkColor || (isDark ? '#E2E8F0' : '#141B29');
  const padPx = compact ? 4 : table.cellPaddingPx ?? 6;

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
      {/* Calm contextual table micro-controls (visible on hover or focus) */}
      {!readOnly && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.preventDefault()}
          className={`flex flex-wrap items-center gap-1 mb-1 text-[10px] font-sans transition-opacity select-none ${
            focused
              ? 'opacity-100'
              : 'opacity-0 group-hover/tbl:opacity-100 focus-within:opacity-100'
          }`}
        >
          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[#5A6578] dark:text-slate-300 font-medium">
            Table {table.rows.length}×{table.rows[0]?.length ?? 0}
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
            title="Add row below"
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
                  activeCell
                    ? activeCell.c + 1
                    : (table.rows[0]?.length ?? 1)
                )
              );
            }}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] text-[#141B29] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            title="Add column to right"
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
          {(table.rows[0]?.length ?? 0) > 1 && activeCell && (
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
              <span>Delete</span>
            </button>
          )}
        </div>
      )}

      <div className="w-full overflow-x-auto rounded-md">
        <table
          style={{
            borderColor: resolvedBorder,
            backgroundColor: resolvedBodyBg,
            color: resolvedInk,
          }}
          className="w-full border-collapse table-fixed"
        >
          <tbody>
            {table.rows.map((row, rIdx) => {
              const isHeader = rIdx === 0 && table.hasHeaderRow;
              return (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => {
                    const CellTag = isHeader ? 'th' : 'td';
                    const isActive =
                      activeCell?.r === rIdx && activeCell?.c === cIdx;
                    return (
                      <CellTag
                        key={cIdx}
                        style={{
                          border: `1px solid ${resolvedBorder}`,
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
                          value={cell.text}
                          bold={isHeader || cell.bold}
                          align={cell.align}
                          textColor={cell.textColor || resolvedInk}
                          fontSizePx={fontSizePx}
                          readOnly={readOnly}
                          onFocusCell={() => setActiveCell({r: rIdx, c: cIdx})}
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
