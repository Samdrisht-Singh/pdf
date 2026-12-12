import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Highlighter,
  History,
  Italic,
  Paintbrush,
  Plus,
  Redo2,
  Replace,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Underline,
  Undo2,
  X,
} from 'lucide-react';
import React, {useState} from 'react';
import {
  TEXT_EDIT_FONTS,
} from '../engines/pdfTextEditEngine';
import type {
  TextEditFontFamily,
  TextEditFormatStyle,
  TextEditHistoryEntry,
} from '../types/document';

interface TextEditStudioBarProps {
  notebookMode: boolean;
  format: TextEditFormatStyle;
  hasSelectedBox: boolean;
  canResetLine: boolean;
  canUndo: boolean;
  canRedo: boolean;
  formatPainterActive: boolean;
  editHistory: TextEditHistoryEntry[];
  onPatchFormat: (patch: Partial<TextEditFormatStyle>) => void;
  onToggleFormatPainter: () => void;
  onAddTextAnywhere: () => void;
  onFindAndReplace: (query: string, replacement: string, caseSensitive: boolean) => void;
  onUndo: () => void;
  onRedo: () => void;
  onResetSelectedLine: () => void;
  onResetCurrentPage: () => void;
  onClose: () => void;
}

const TEXT_COLORS = [
  '#141b29',
  '#d93025',
  '#1d4ed8',
  '#15803d',
  '#7c3aed',
  '#b45309',
];

const HIGHLIGHT_BG_COLORS = [
  'transparent',
  '#fde047',
  '#bbf7d0',
  '#fbcfe8',
  '#bfdbfe',
];

export const TextEditStudioBar: React.FC<TextEditStudioBarProps> = ({
  notebookMode,
  format,
  hasSelectedBox,
  canResetLine,
  canUndo,
  canRedo,
  formatPainterActive,
  editHistory,
  onPatchFormat,
  onToggleFormatPainter,
  onAddTextAnywhere,
  onFindAndReplace,
  onUndo,
  onRedo,
  onResetSelectedLine,
  onResetCurrentPage,
  onClose,
}) => {
  const [popover, setPopover] = useState<'none' | 'spacing' | 'find' | 'history'>(
    'none'
  );
  const [findQuery, setFindQuery] = useState('');
  const [replaceValue, setReplaceValue] = useState('');
  const [matchCase, setMatchCase] = useState(false);

  return (
    <div
      data-text-edit-toolbar="true"
      className="fixed bottom-16 md:bottom-11 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 max-w-[calc(100vw-16px)] select-none"
      role="region"
      aria-label="Text Editing Toolbar"
    >
      {/* Contextual Popovers: Spacing / Find & Replace / Edit History */}
      {popover === 'spacing' && (
        <div className="w-72 rounded-2xl bg-white/95 dark:bg-[#151C28]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-3.5 space-y-3 text-xs text-[#141B29] dark:text-slate-100">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Line &amp; Letter Spacing</span>
            <button
              type="button"
              onClick={() => setPopover('none')}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <label className="block space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[#5A6578] dark:text-slate-400">Line spacing</span>
              <span className="font-mono tabular-nums">{format.lineHeight.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={1.0}
              max={2.2}
              step={0.05}
              value={format.lineHeight}
              onChange={(e) => onPatchFormat({lineHeight: Number(e.target.value)})}
              className="w-full accent-[#D93025] cursor-pointer"
            />
          </label>
          <label className="block space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[#5A6578] dark:text-slate-400">Letter spacing</span>
              <span className="font-mono tabular-nums">{format.letterSpacing.toFixed(1)}px</span>
            </div>
            <input
              type="range"
              min={-1}
              max={6}
              step={0.5}
              value={format.letterSpacing}
              onChange={(e) =>
                onPatchFormat({letterSpacing: Number(e.target.value)})
              }
              className="w-full accent-[#D93025] cursor-pointer"
            />
          </label>
        </div>
      )}

      {popover === 'find' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!findQuery) return;
            onFindAndReplace(findQuery, replaceValue, matchCase);
          }}
          className="w-80 rounded-2xl bg-white/95 dark:bg-[#151C28]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-3.5 space-y-2.5 text-xs text-[#141B29] dark:text-slate-100"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold">Find &amp; Replace (This Page)</span>
            <button
              type="button"
              onClick={() => setPopover('none')}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <input
            type="text"
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            placeholder="Find text…"
            className="w-full h-8 px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-xs"
          />
          <input
            type="text"
            value={replaceValue}
            onChange={(e) => setReplaceValue(e.target.value)}
            placeholder="Replace with…"
            className="w-full h-8 px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-xs"
          />
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#5A6578] dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={matchCase}
                onChange={(e) => setMatchCase(e.target.checked)}
                className="accent-[#D93025]"
              />
              <span>Match case</span>
            </label>
            <button
              type="submit"
              disabled={!findQuery}
              className="h-8 px-3 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              Replace All
            </button>
          </div>
        </form>
      )}

      {popover === 'history' && (
        <div className="w-80 max-h-60 flex flex-col rounded-2xl bg-white/95 dark:bg-[#151C28]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-xl overflow-hidden text-xs text-[#141B29] dark:text-slate-100">
          <div className="px-3.5 py-2.5 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between">
            <span className="font-semibold">
              Text Edit History ({editHistory.length})
            </span>
            <button
              type="button"
              onClick={() => setPopover('none')}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-[#243044] p-2">
            {editHistory.length === 0 ? (
              <div className="py-6 text-center text-[11px] text-[#5A6578] dark:text-slate-400">
                No text edits recorded yet.
              </div>
            ) : (
              editHistory.slice(0, 25).map((entry) => (
                <div key={entry.id} className="py-1.5 px-1.5 space-y-0.5">
                  <div className="flex items-center justify-between text-[11px] font-medium">
                    <span className="capitalize">
                      {entry.action.replace('-', ' ')} · p.{entry.pageNumber}
                    </span>
                    <span className="text-[10px] font-mono text-[#64748B]">
                      {new Date(entry.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  {entry.afterText && (
                    <div className="text-[11px] text-[#5A6578] dark:text-slate-400 truncate">
                      “{entry.afterText}”
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Subtle Visual Overlay Notice (Original PDF View only) */}
      {!notebookMode && (
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-white/90 dark:bg-[#151C28]/90 border border-[#E2E8F0] dark:border-[#243044] text-[11px] text-[#5A6578] dark:text-slate-400 shadow-xs">
          <ShieldAlert className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>Visual overlay — not secure redaction</span>
          {formatPainterActive && (
            <span className="text-[#D93025] font-medium">
              · Format painter active (click a text box)
            </span>
          )}
        </div>
      )}

      {/* Main Formatting Bar */}
      <div className="flex flex-wrap items-center justify-center gap-1 px-2.5 py-1.5 rounded-2xl bg-white/95 dark:bg-[#151C28]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-xl text-xs text-[#141B29] dark:text-slate-100">
        {/* Bundled Font Picker */}
        <select
          value={format.fontFamily}
          onChange={(e) =>
            onPatchFormat({fontFamily: e.target.value as TextEditFontFamily})
          }
          aria-label="Font family"
          className="h-8 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-xs cursor-pointer"
        >
          {TEXT_EDIT_FONTS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>

        {/* Font Size */}
        <select
          value={Math.round(format.fontSize)}
          onChange={(e) => onPatchFormat({fontSize: Number(e.target.value)})}
          aria-label="Font size"
          className="h-8 w-16 px-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-xs font-mono tabular-nums cursor-pointer"
        >
          {[8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 36, 44].map((sz) => (
            <option key={sz} value={sz}>
              {sz}pt
            </option>
          ))}
        </select>

        {/* B / I / U */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onPatchFormat({isBold: !format.isBold})}
            aria-pressed={format.isBold}
            title="Bold"
            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              format.isBold
                ? 'bg-[#D93025] text-white'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onPatchFormat({isItalic: !format.isItalic})}
            aria-pressed={format.isItalic}
            title="Italic"
            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              format.isItalic
                ? 'bg-[#D93025] text-white'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onPatchFormat({isUnderline: !format.isUnderline})}
            aria-pressed={format.isUnderline}
            title="Underline"
            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              format.isUnderline
                ? 'bg-[#D93025] text-white'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Underline className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="h-5 w-px bg-[#E2E8F0] dark:bg-[#243044] mx-0.5" />

        {/* Text Color Swatches + Custom */}
        <div className="flex items-center gap-1" title="Text colour">
          {TEXT_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => onPatchFormat({color: hex})}
              aria-label={`Text color ${hex}`}
              className={`w-4 h-4 rounded-full cursor-pointer ${
                format.color.toLowerCase() === hex
                  ? 'ring-2 ring-offset-1 ring-[#D93025]'
                  : ''
              }`}
              style={{backgroundColor: hex}}
            />
          ))}
          <input
            type="color"
            value={format.color}
            onChange={(e) => onPatchFormat({color: e.target.value})}
            aria-label="Custom text colour"
            className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
          />
        </div>

        {/* Highlight Background */}
        <div className="flex items-center gap-1 pl-1" title="Text highlight">
          <Highlighter className="w-3.5 h-3.5 text-[#5A6578] dark:text-slate-400" />
          {HIGHLIGHT_BG_COLORS.map((bg) => (
            <button
              key={bg}
              type="button"
              onClick={() => onPatchFormat({highlightBgColor: bg})}
              aria-label={bg === 'transparent' ? 'No highlight' : `Highlight ${bg}`}
              className={`w-4 h-4 rounded-xs border border-slate-300 dark:border-slate-600 cursor-pointer ${
                format.highlightBgColor === bg
                  ? 'ring-2 ring-offset-1 ring-[#D93025]'
                  : ''
              }`}
              style={{
                backgroundColor: bg === 'transparent' ? 'transparent' : bg,
                backgroundImage:
                  bg === 'transparent'
                    ? 'linear-gradient(135deg, transparent 45%, #dc2626 45%, #dc2626 55%, transparent 55%)'
                    : undefined,
              }}
            />
          ))}
        </div>

        <div className="h-5 w-px bg-[#E2E8F0] dark:bg-[#243044] mx-0.5" />

        {/* Alignment */}
        <div className="flex items-center gap-0.5">
          {(
            [
              {id: 'left', icon: AlignLeft, label: 'Align left'},
              {id: 'center', icon: AlignCenter, label: 'Align center'},
              {id: 'right', icon: AlignRight, label: 'Align right'},
              {id: 'justify', icon: AlignJustify, label: 'Justify'},
            ] as const
          ).map(({id, icon: Icon, label}) => (
            <button
              key={id}
              type="button"
              onClick={() => onPatchFormat({textAlign: id})}
              title={label}
              aria-label={label}
              className={`w-7 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
                format.textAlign === id
                  ? 'bg-[#D93025]/15 text-[#D93025]'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>

        {/* Spacing / Format Painter / Add Text / Find & Replace */}
        <button
          type="button"
          onClick={() =>
            setPopover((p) => (p === 'spacing' ? 'none' : 'spacing'))
          }
          title="Line & letter spacing"
          className={`h-8 px-2 rounded-lg text-[11px] font-medium cursor-pointer ${
            popover === 'spacing'
              ? 'bg-[#D93025]/15 text-[#D93025]'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Spacing
        </button>

        <button
          type="button"
          onClick={onToggleFormatPainter}
          disabled={!hasSelectedBox && !formatPainterActive}
          title="Format painter (copy style from selected text to next clicked text)"
          className={`w-8 h-8 rounded-lg inline-flex items-center justify-center disabled:opacity-35 cursor-pointer ${
            formatPainterActive
              ? 'bg-[#D93025] text-white'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Paintbrush className="w-3.5 h-3.5" />
        </button>

        {!notebookMode && (
          <button
            type="button"
            onClick={onAddTextAnywhere}
            title="Add new text box anywhere on this page"
            className="h-8 px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Add Text</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setPopover((p) => (p === 'find' ? 'none' : 'find'))}
          title="Find & Replace text on this page"
          className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
            popover === 'find'
              ? 'bg-[#D93025]/15 text-[#D93025]'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Replace className="w-3.5 h-3.5" />
        </button>

        <div className="h-5 w-px bg-[#E2E8F0] dark:bg-[#243044] mx-0.5" />

        {/* Undo / Redo / Reset Line / Reset Page / History */}
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo text edit"
          className="w-7 h-8 rounded-lg inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo text edit"
          className="w-7 h-8 rounded-lg inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        {canResetLine && (
          <button
            type="button"
            onClick={onResetSelectedLine}
            title="Reset selected line back to original PDF text"
            className="h-8 px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium text-[#5A6578] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Line</span>
          </button>
        )}

        <button
          type="button"
          onClick={onResetCurrentPage}
          title="Reset all text edits on this page"
          className="h-8 px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium text-[#5A6578] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer whitespace-nowrap"
        >
          <Trash2 className="w-3 h-3" />
          <span className="hidden lg:inline">Reset Page</span>
        </button>

        <button
          type="button"
          onClick={() =>
            setPopover((p) => (p === 'history' ? 'none' : 'history'))
          }
          title="Text Edit History"
          className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
            popover === 'history'
              ? 'bg-[#D93025]/15 text-[#D93025]'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <History className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onClose}
          title="Close text editing bar"
          aria-label="Close text editing bar"
          className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#5A6578] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
